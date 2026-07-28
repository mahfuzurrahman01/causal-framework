"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { AuditTrail } from "@/components/decisions/AuditTrail";
import { DecisionResult } from "@/components/decisions/DecisionResult";
import { ReviewActionPanel } from "@/components/reviews/ReviewActionPanel";
import { ReviewContextPanel } from "@/components/reviews/ReviewContextPanel";
import { ReviewHistory } from "@/components/reviews/ReviewHistory";
import { ReviewStatusBadge } from "@/components/reviews/ReviewStatusBadge";
import { api } from "@/lib/api";
import type { AuditItem, ReviewDetailResponse } from "@/lib/types";

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const { getDomainLabel, getFieldLabelMap } = useDomains();
  const [review, setReview] = useState<ReviewDetailResponse | null>(null);
  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!params?.id) {
      return;
    }

    let cancelled = false;

    async function run() {
      try {
        const [reviewResult, auditResult] = await Promise.all([
          api.reviews.get(params.id),
          api.audit.get(params.id),
        ]);
        if (cancelled) {
          return;
        }
        setReview(reviewResult);
        setAudit(auditResult);
        setError(null);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load review");
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [params, reloadKey]);

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <nav className="breadcrumb">
          <Link href="/reviews" className="breadcrumb-link">
            <ChevronLeft size={13} />
            Review Queue
          </Link>
        </nav>
        <div className="page-header-top">
          <div style={{ display: "grid", gap: "0.45rem" }}>
            <div className="page-kicker">
              {review ? `${getDomainLabel(review.decision.domain_key)} review` : "Review detail"}
            </div>
            <h1 className="page-title">{review ? review.decision.decision_id : "Loading review..."}</h1>
            {review ? (
              <p className="page-description">
                Model outcome {review.decision.outcome} with risk score{" "}
                {(review.decision.default_probability * 100).toFixed(1)}%.
              </p>
            ) : null}
          </div>
          <div className="page-actions" style={{ alignItems: "center" }}>
            {review ? <ReviewStatusBadge status={review.review_status} /> : null}
            {review ? (
              <Link className="btn secondary" href={`/decisions/${review.decision.db_id}`}>
                Open Decision
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {error ? <div className="panel" style={{ padding: "1rem", color: "var(--danger)" }}>{error}</div> : null}

      {review ? (
        <div className="review-grid">
          <div className="stack-grid">
            <DecisionResult decision={review.decision} />
            <ReviewContextPanel
              title="Raw Submission Context"
              context={review.raw_context}
              fieldLabels={getFieldLabelMap(review.decision.domain_key)}
            />
            <ReviewContextPanel
              title="Canonical Review Context"
              context={review.canonical_context}
              fieldLabels={getFieldLabelMap(review.decision.domain_key)}
            />
            <ReviewHistory items={audit} />
            <AuditTrail items={audit} />
          </div>

          <aside className="review-sidebar">
            <section className="panel" style={{ padding: "1rem" }}>
              <div style={{ fontSize: "0.85rem", color: "var(--muted)", marginBottom: "0.75rem" }}>
                Review Status
              </div>
              <div className="review-status-grid">
                <div className="review-status-row">
                  <span>Status</span>
                  <ReviewStatusBadge status={review.review_status} />
                </div>
                <div className="review-status-row">
                  <span>Human Outcome</span>
                  <strong>{review.review_outcome ?? "Pending"}</strong>
                </div>
                <div className="review-status-row">
                  <span>Reviewed At</span>
                  <strong>{review.reviewed_at ? new Date(review.reviewed_at).toLocaleString() : "Not yet"}</strong>
                </div>
              </div>
              {review.review_note ? (
                <div style={{ marginTop: "0.85rem" }}>
                  <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>Reviewer Note</div>
                  <div>{review.review_note}</div>
                </div>
              ) : null}
            </section>

            <ReviewActionPanel review={review} onResolved={() => setReloadKey((k) => k + 1)} />
          </aside>
        </div>
      ) : null}

      {!review && !error ? (
        <div className="panel loading-card">
          <div className="loading-spinner" />
          Loading review…
        </div>
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Clock } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { ReviewStatusBadge } from "@/components/reviews/ReviewStatusBadge";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type { ReviewQueueResponse } from "@/lib/types";

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 4 }).map((_, i) => (
        <tr key={i}>
          <td><div className="skeleton skeleton-text" style={{ width: "70%" }} /></td>
          <td><div className="skeleton skeleton-badge" /></td>
          <td><div className="skeleton skeleton-badge" /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "50%" }} /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "40%" }} /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
        </tr>
      ))}
    </>
  );
}

export default function ReviewsPage() {
  const { domains, getDomainLabel } = useDomains();
  const [data, setData]                   = useState<ReviewQueueResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("");
  const [status, setStatus]               = useState("pending_review");
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.reviews
      .list({ status, domain_key: selectedDomainKey || undefined })
      .then((d) => { if (!cancelled) { setData(d); setLoading(false); } })
      .catch((err) => { if (!cancelled) { setError(err instanceof Error ? err.message : "Failed to load reviews"); setLoading(false); } });
    return () => { cancelled = true; };
  }, [selectedDomainKey, status]);

  const items = data?.items ?? [];
  const pendingCount   = items.filter((i) => i.review_status === "pending_review").length;
  const flaggedCount   = items.filter((i) => i.verifier_flagged).length;
  const avgRisk        = items.length > 0
    ? items.reduce((s, i) => s + i.default_probability, 0) / items.length
    : 0;
  const domainOptions = [{ value: "", label: "All Domains" }, ...domains.map((d) => ({ value: d.key, label: d.label }))];
  const statusOptions = [
    { value: "pending_review", label: "Pending Review" },
    { value: "reviewed_approve", label: "Reviewed — Approve" },
    { value: "reviewed_deny", label: "Reviewed — Deny" },
    { value: "", label: "All States" },
  ];

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Human Review Workflow</div>
            <h1 className="page-title">Review Queue</h1>
            <p className="page-description">
              Resolve escalated cases with full access to causal reasoning, verifier signals, and canonical context.
            </p>
          </div>
          <div className="page-actions">
            <label className="field" style={{ minWidth: 200 }}>
              <span>Domain</span>
              <AppSelect value={selectedDomainKey} onChange={setSelectedDomainKey} options={domainOptions} />
            </label>
            <label className="field" style={{ minWidth: 200 }}>
              <span>Status</span>
              <AppSelect value={status} onChange={setStatus} options={statusOptions} />
            </label>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      {loading && (
        <div className="metrics-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="metric-card">
              <div className="skeleton skeleton-text" style={{ width: "55%", marginBottom: "0.5rem" }} />
              <div className="skeleton skeleton-title" style={{ width: "35%" }} />
            </div>
          ))}
        </div>
      )}
      {!loading && items.length > 0 && (
        <div className="metrics-grid">
          <div className="metric-card warning">
            <span>Pending Review</span>
            <strong>{pendingCount}</strong>
          </div>
          <div className={`metric-card ${flaggedCount > 0 ? "danger" : ""}`}>
            <span>Verifier Flagged</span>
            <strong>{flaggedCount}</strong>
          </div>
          <div className="metric-card">
            <span>Avg Risk Score</span>
            <strong>{(avgRisk * 100).toFixed(1)}%</strong>
          </div>
          <div className="metric-card">
            <span>Total Cases</span>
            <strong>{items.length}</strong>
          </div>
        </div>
      )}

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        {error && <div style={{ padding: "1rem" }}><div className="form-error">{error}</div></div>}

        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Entity ID</th>
                <th>Outcome</th>
                <th>Status</th>
                <th>Risk Score</th>
                <th>Confidence</th>
                <th>Domain</th>
                <th>Verifier</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {loading && <SkeletonRows />}

              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state">
                      <Clock className="empty-state-icon" />
                      <div className="empty-state-title">Queue is clear</div>
                      <div className="empty-state-desc">No review cases matched this filter.</div>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && items.map((item) => (
                <tr key={item.db_id}>
                  <td>
                    <Link href={`/reviews/${item.db_id}`} className="mono-link">
                      {item.entity_id}
                    </Link>
                  </td>
                  <td><span className={`badge ${item.outcome.toLowerCase()}`}>{item.outcome}</span></td>
                  <td><ReviewStatusBadge status={item.review_status} /></td>
                  <td>
                    <span className={`risk-score ${item.default_probability > 0.6 ? "high" : item.default_probability > 0.35 ? "medium" : "low"}`}>
                      {(item.default_probability * 100).toFixed(1)}%
                    </span>
                  </td>
                  <td className="table-num">
                    {(item.confidence * 100).toFixed(1)}%
                  </td>
                  <td className="table-muted">
                    {getDomainLabel(item.domain_key)}
                  </td>
                  <td>
                    {item.verifier_flagged ? (
                      <span className="verifier-chip flagged">
                        <AlertTriangle size={12} /> Flagged
                      </span>
                    ) : (
                      <span className="verifier-chip clear">
                        <CheckCircle size={12} /> Clear
                      </span>
                    )}
                  </td>
                  <td className="table-ts">
                    {new Date(item.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

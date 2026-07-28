"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PlusCircle, AlertTriangle, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type { DecisionListResponse } from "@/lib/types";

const PAGE_LIMIT = 20;

function OutcomeBadge({ outcome }: { outcome: string }) {
  const cls =
    outcome === "APPROVE" || outcome === "NON_ADVERSE"
      ? "approve"
      : outcome === "DENY" || outcome === "ADVERSE"
        ? "deny"
        : "escalate";
  return <span className={`badge ${cls}`}>{outcome}</span>;
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <tr key={i}>
          <td><div className="skeleton skeleton-text" style={{ width: "70%" }} /></td>
          <td><div className="skeleton skeleton-badge" /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "50%" }} /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "40%" }} /></td>
          <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
          <td><div className="skeleton skeleton-badge" /></td>
        </tr>
      ))}
    </>
  );
}

export default function DecisionsPage() {
  const { domains, getDomainLabel } = useDomains();
  const [data, setData]                   = useState<DecisionListResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("");
  const [flaggedFilter, setFlaggedFilter] = useState("");
  const [page, setPage]                   = useState(1);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.decisions
      .list({
        domain_key: selectedDomainKey || undefined,
        outcome: outcomeFilter || undefined,
        flagged: flaggedFilter === "flagged" ? true : flaggedFilter === "clear" ? false : undefined,
        page,
        limit: PAGE_LIMIT,
      })
      .then((d) => { if (!cancelled) { setData(d); setLoading(false); } })
      .catch((err) => { if (!cancelled) { setError(err instanceof Error ? err.message : "Failed to load decisions"); setLoading(false); } });
    return () => { cancelled = true; };
  }, [selectedDomainKey, outcomeFilter, flaggedFilter, page]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const domainOptions = [{ value: "", label: "All Domains" }, ...domains.map((d) => ({ value: d.key, label: d.label }))];
  const outcomeOptions = [
    { value: "", label: "All Outcomes" },
    { value: "APPROVE", label: "Approve" },
    { value: "NON_ADVERSE", label: "Non-Adverse" },
    { value: "DENY", label: "Deny" },
    { value: "ADVERSE", label: "Adverse" },
    { value: "ESCALATE", label: "Escalate" },
  ];
  const verifierOptions = [
    { value: "", label: "All" },
    { value: "flagged", label: "Flagged" },
    { value: "clear", label: "Clear" },
  ];

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Decision Ledger</div>
            <h1 className="page-title">All Decisions</h1>
            <p className="page-description page-description-wide">
              Inspect every decision across active domains with verifier state, risk scores, and audit drill-down.
            </p>
          </div>
        </div>
        <div className="filter-bar">
          <label className="field">
            <span>Domain</span>
            <AppSelect value={selectedDomainKey} onChange={(next) => { setSelectedDomainKey(next); setPage(1); }} options={domainOptions} />
          </label>
          <label className="field">
            <span>Outcome</span>
            <AppSelect value={outcomeFilter} onChange={(next) => { setOutcomeFilter(next); setPage(1); }} options={outcomeOptions} />
          </label>
          <label className="field">
            <span>Verifier</span>
            <AppSelect value={flaggedFilter} onChange={(next) => { setFlaggedFilter(next); setPage(1); }} options={verifierOptions} />
          </label>
          <Link className="btn filter-bar-action" href="/decisions/new">
            <PlusCircle size={14} />
            New Decision
          </Link>
        </div>
      </section>

      {!loading && total > 0 && (
        <div className="decision-summary-grid">
          <div className="metric-card accent">
            <span>Total Decisions</span>
            <strong>{total.toLocaleString()}</strong>
          </div>
          <div className="metric-card">
            <span>Page</span>
            <strong>{page} of {Math.ceil(total / PAGE_LIMIT)}</strong>
          </div>
          <div className="metric-card">
            <span>Showing</span>
            <strong>{Math.min((page - 1) * PAGE_LIMIT + 1, total)}–{Math.min(page * PAGE_LIMIT, total)}</strong>
          </div>
        </div>
      )}

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        {error && (
          <div style={{ padding: "1rem" }}>
            <div className="form-error">{error}</div>
          </div>
        )}

        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Entity ID</th>
                <th>Outcome</th>
                <th>Risk Score</th>
                <th>Domain</th>
                <th>Verifier</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {loading && <SkeletonRows />}

              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <div className="empty-state-title">No decisions found</div>
                      <div className="empty-state-desc">Try a different domain filter or run a new decision.</div>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && items.map((item) => (
                <tr key={item.db_id}>
                  <td>
                    <Link href={`/decisions/${item.db_id}`} className="mono-link">
                      {item.entity_id}
                    </Link>
                  </td>
                  <td><OutcomeBadge outcome={item.outcome} /></td>
                  <td>
                    <div className="risk-bar-cell">
                      <div className="metric-bar risk-bar-mini">
                        <div
                          className={`metric-bar-fill ${item.default_probability > 0.6 ? "danger" : item.default_probability > 0.35 ? "warning" : "success"}`}
                          style={{ width: `${(item.default_probability * 100).toFixed(0)}%` }}
                        />
                      </div>
                      <span className={`risk-score ${item.default_probability > 0.6 ? "high" : item.default_probability > 0.35 ? "medium" : "low"}`}>
                        {(item.default_probability * 100).toFixed(1)}%
                      </span>
                    </div>
                  </td>
                  <td className="table-muted">
                    {getDomainLabel(item.domain_key)}
                  </td>
                  <td>
                    {item.verifier_status === "flagged" ? (
                      <span className="verifier-chip flagged">
                        <AlertTriangle size={12} /> Flagged
                      </span>
                    ) : item.verifier_status === "disabled" ? (
                      <span className="verifier-chip warning">
                        <AlertTriangle size={12} /> Disabled
                      </span>
                    ) : item.verifier_status === "unavailable" ? (
                      <span className="verifier-chip warning">
                        <AlertTriangle size={12} /> Unavailable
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

        {!loading && total > 0 && (
          <div className="table-footer">
            <span className="table-footer-count">
              {Math.min((page - 1) * PAGE_LIMIT + 1, total)}–{Math.min(page * PAGE_LIMIT, total)} of {total}
            </span>
            <div className="pagination-bar">
              <button
                className="btn secondary sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <span className="pagination-page">Page {page} of {Math.ceil(total / PAGE_LIMIT)}</span>
              <button
                className="btn secondary sm"
                disabled={page * PAGE_LIMIT >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

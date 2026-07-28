"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { api } from "@/lib/api";
import type { DomainMetadata } from "@/lib/types";

export default function DomainsPage() {
  const { refreshDomains } = useDomains();
  const [details, setDetails] = useState<DomainMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.domains.list()
      .then((r) => { if (!cancelled) { setDetails(r.items); setLoading(false); } })
      .catch((err) => { if (!cancelled) { setError(err instanceof Error ? err.message : "Failed to load domains"); setLoading(false); } });
    return () => { cancelled = true; };
  }, []);

  async function handleDelete(domainKey: string) {
    if (confirmKey !== domainKey) {
      setConfirmKey(domainKey);
      return;
    }
    setDeleting(domainKey);
    setDeleteError(null);
    const label = details.find((d) => d.key === domainKey)?.label ?? domainKey;
    try {
      await api.domains.delete(domainKey);
      setDetails((prev) => prev.filter((d) => d.key !== domainKey));
      setConfirmKey(null);
      void refreshDomains();
      toast.success("Domain deleted", {
        description: `"${label}" has been removed from the registry.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Delete failed";
      setDeleteError(msg);
      toast.error("Delete failed", { description: msg });
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Setup</div>
            <h1 className="page-title">Domain Registry</h1>
            <p className="page-description">
              Active decision domains registered on this tenant. Deleting a domain removes its
              configuration and field definitions — decisions already recorded are retained.
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div className="panel" style={{ padding: "1rem" }}>
          <div className="form-error">{error}</div>
        </div>
      )}
      {deleteError && (
        <div className="panel" style={{ padding: "1rem" }}>
          <div className="form-error">{deleteError}</div>
        </div>
      )}

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Domain Key</th>
                <th>Label</th>
                <th>Regulatory Mode</th>
                <th>Fields</th>
                <th>Outcomes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 3 }).map((_, i) => (
                <tr key={i}>
                  <td><div className="skeleton skeleton-text" style={{ width: "60%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "70%" }} /></td>
                  <td><div className="skeleton skeleton-badge" /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "30%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "40%" }} /></td>
                  <td></td>
                </tr>
              ))}

              {!loading && details.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <div className="empty-state-title">No domains registered</div>
                      <div className="empty-state-desc">Use the Onboarding wizard to register your first domain.</div>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && details.map((domain) => (
                <tr key={domain.key}>
                  <td>
                    <code className="mono-code">{domain.key}</code>
                  </td>
                  <td className="table-bold">{domain.label}</td>
                  <td>
                    {domain.regulatory_mode_default ? (
                      <span className="badge info">{domain.regulatory_mode_default}</span>
                    ) : (
                      <span className="table-muted">—</span>
                    )}
                  </td>
                  <td className="table-num">{domain.fields.length}</td>
                  <td>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                      {(domain.outcome_labels ?? []).map((label) => (
                        <span key={label} className={`badge ${label.toLowerCase()}`}>{label}</span>
                      ))}
                    </div>
                  </td>
                  <td>
                    {confirmKey === domain.key ? (
                      <div className="domain-confirm-row">
                        <span className="domain-confirm-label">
                          <AlertTriangle size={12} /> Confirm?
                        </span>
                        <button
                          className="btn danger sm"
                          disabled={deleting === domain.key}
                          onClick={() => handleDelete(domain.key)}
                        >
                          {deleting === domain.key ? "Deleting…" : "Yes, delete"}
                        </button>
                        <button
                          className="btn secondary sm"
                          onClick={() => setConfirmKey(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn secondary sm"
                        onClick={() => handleDelete(domain.key)}
                        title={`Delete ${domain.label}`}
                      >
                        <Trash2 size={13} />
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && details.length > 0 && (
          <div className="table-footer">
            <span className="table-footer-count">{details.length} domain{details.length === 1 ? "" : "s"} registered</span>
            <span className="domain-footer-status">
              <CheckCircle2 size={12} /> All domains active
            </span>
          </div>
        )}
      </section>
    </div>
  );
}

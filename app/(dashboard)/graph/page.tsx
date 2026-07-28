"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronRight, GitCompare, X } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { CausalGraphCanvas } from "@/components/graph/CausalGraphCanvas";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type {
  GraphDiffSummary,
  GraphEdgeDelta,
  GraphSummary,
  GraphVersionListResponse,
} from "@/lib/types";

function edgeDeltaLabel(delta: GraphEdgeDelta) {
  const oldS = delta.old_strength !== null ? delta.old_strength.toFixed(2) : "—";
  const newS = delta.new_strength !== null ? delta.new_strength.toFixed(2) : "—";
  return `${delta.source} → ${delta.target} (${oldS} → ${newS})`;
}

export default function GraphPage() {
  const { domains } = useDomains();

  const [graph,             setGraph]             = useState<GraphSummary | null>(null);
  const [versions,          setVersions]          = useState<GraphVersionListResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [compareOpen,       setCompareOpen]       = useState(false);
  const [compareVersionId,  setCompareVersionId]  = useState<string>("");
  const [diff,              setDiff]              = useState<GraphDiffSummary | null>(null);
  const [error,             setError]             = useState<string | null>(null);

  const selectedVersion = useMemo(
    () => versions?.items.find((v) => v.id === selectedVersionId) ?? null,
    [selectedVersionId, versions],
  );
  const compareVersion = useMemo(
    () => versions?.items.find((v) => v.id === compareVersionId) ?? null,
    [compareVersionId, versions],
  );
  const domainOptions = domains.map((d) => ({ value: d.key, label: d.label }));
  const versionOptions = versions?.items.map((v) => ({
    value: v.id,
    label: `${v.version}${v.is_active ? " (active)" : ""}`,
  })) ?? [];
  const compareOptions = versions?.items
    .filter((v) => v.id !== selectedVersionId)
    .map((v) => ({ value: v.id, label: v.version })) ?? [];

  function handleDomainChange(key: string) {
    setSelectedDomainKey(key);
    setGraph(null);
    setVersions(null);
    setSelectedVersionId(null);
    setCompareVersionId("");
    setCompareOpen(false);
    setDiff(null);
    setError(null);
  }

  function handleVersionClick(id: string) {
    if (id === selectedVersionId) return;
    setSelectedVersionId(id);
    // Reset compare when switching primary version
    setCompareVersionId("");
    setDiff(null);
  }

  function handleClearCompare() {
    setCompareVersionId("");
    setCompareOpen(false);
    setDiff(null);
  }

  useEffect(() => {
    if (domains.length === 0) return;
    if (!selectedDomainKey || !domains.some((d) => d.key === selectedDomainKey)) {
      setSelectedDomainKey(domains[0].key);
    }
  }, [domains, selectedDomainKey]);

  // Load graph + versions on domain change
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [graphResult, versionResult] = await Promise.all([
          api.graph.get(selectedDomainKey),
          api.graph.listVersions(selectedDomainKey),
        ]);
        if (cancelled) return;
        setGraph(graphResult);
        setVersions(versionResult);
        setError(null);
        const active = versionResult.items.find((v) => v.is_active) ?? versionResult.items[0] ?? null;
        setSelectedVersionId(active?.id ?? null);
        // Never auto-select comparison — user must choose
        setCompareVersionId("");
        setDiff(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load graph");
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [selectedDomainKey]);

  // Load selected version graph
  useEffect(() => {
    if (!selectedVersionId || !versions?.items.some((v) => v.id === selectedVersionId)) return;
    const id = selectedVersionId;
    let cancelled = false;
    api.graph.getVersion(id).then((r) => {
      if (!cancelled) { setGraph(r); setError(null); }
    }).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load version");
    });
    return () => { cancelled = true; };
  }, [selectedVersionId]);

  // Load diff when compare is explicitly set
  useEffect(() => {
    if (!selectedVersionId || !compareVersionId || compareVersionId === selectedVersionId) {
      setDiff(null);
      return;
    }
    const selId = selectedVersionId;
    const cmpId = compareVersionId;
    let cancelled = false;
    api.graph.diff(cmpId, selId).then((r) => {
      if (!cancelled) { setDiff(r); setError(null); }
    }).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load diff");
    });
    return () => { cancelled = true; };
  }, [compareVersionId, selectedVersionId]);

  return (
    <div className="page-shell">

      {/* ── Header ───────────────────────────────────────────────────────────── */}
      <section className="panel page-header">
        <div className="page-header-top">
          <div style={{ display: "grid", gap: "0.35rem" }}>
            <div className="page-kicker">Graph governance</div>
            <h1 className="page-title">Causal structure</h1>
            <p className="page-description">
              Inspect the active causal graph, review historical versions, and compare
              structural changes before the model memory evolves.
            </p>
          </div>
          <div className="page-actions">
            <label className="field" style={{ margin: 0 }}>
              <span>Domain</span>
              <AppSelect value={selectedDomainKey} onChange={handleDomainChange} options={domainOptions} />
            </label>
            <Link className="btn secondary" href="/graph/proposals">Proposals</Link>
            <Link className="btn secondary" href="/graph/quality">Quality</Link>
          </div>
        </div>
      </section>

      {error ? (
        <div className="panel" style={{ padding: "0.85rem 1rem" }}>
          <div className="form-error">{error}</div>
        </div>
      ) : null}

      {/* ── Version toolbar ──────────────────────────────────────────────────── */}
      {versions && selectedVersion && (
        <div className="panel graph-version-toolbar">

          {/* Active version badge */}
          <div className="graph-active-version-badge">
            <CheckCircle2 size={12} style={{ color: "var(--success)", flexShrink: 0 }} />
            <span className="graph-active-version-tag" title={selectedVersion.version}>
              {selectedVersion.version}
            </span>
            <span className="graph-active-version-stats">
              {selectedVersion.node_count} nodes · {selectedVersion.edge_count} edges · {selectedVersion.decision_count} decisions
            </span>
          </div>

          <div style={{ display: "grid", gap: "0.08rem", minWidth: 0 }}>
            <div style={{ fontSize: "0.76rem", color: "var(--muted)" }}>
              Source {selectedVersion.source_type} · created {new Date(selectedVersion.created_at).toLocaleString()}
            </div>
            {selectedVersion.notes ? (
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {selectedVersion.notes}
              </div>
            ) : null}
          </div>

          {/* History dropdown — only if more than one version exists */}
          {versions.items.length > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.73rem", color: "var(--muted)", whiteSpace: "nowrap" }}>
                {versions.items.length - 1} older version{versions.items.length - 1 !== 1 ? "s" : ""}
              </span>
              <div style={{ minWidth: 220 }}>
                <AppSelect value={selectedVersionId ?? ""} onChange={handleVersionClick} options={versionOptions} />
              </div>
            </div>
          )}

          <div style={{ flex: 1 }} />

          {/* Compare control */}
          <div className="graph-version-toolbar-right">
            {!compareOpen ? (
              <button
                type="button"
                className="btn secondary"
                style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem", whiteSpace: "nowrap" }}
                onClick={() => setCompareOpen(true)}
                disabled={versions.items.length < 2}
              >
                <GitCompare size={13} />
                Compare
              </button>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--muted)", whiteSpace: "nowrap" }}>
                  vs.
                </span>
                <div style={{ minWidth: 220 }}>
                  <AppSelect
                    value={compareVersionId}
                    onChange={setCompareVersionId}
                    options={[{ value: "", label: "Choose version…" }, ...compareOptions]}
                  />
                </div>
                <button
                  type="button"
                  className="btn secondary"
                  style={{ padding: "0.4rem 0.55rem" }}
                  onClick={handleClearCompare}
                  title="Clear comparison"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Diff summary bar (only when compare is active) ───────────────────── */}
      {diff && compareVersion && selectedVersion && (
        <div className="panel graph-diff-bar">
          <div className="graph-diff-bar-heading">
            <span className="graph-diff-bar-from">{compareVersion.version}</span>
            <ChevronRight size={12} style={{ color: "var(--muted)" }} />
            <span className="graph-diff-bar-to">{selectedVersion.version}</span>
          </div>
          <div className="graph-diff-bar-groups">
            {[
              { label: "Added nodes",   items: diff.added_nodes,                       color: "var(--success)" },
              { label: "Removed nodes", items: diff.removed_nodes,                     color: "var(--danger)" },
              { label: "Added edges",   items: diff.added_edges.map(edgeDeltaLabel),   color: "var(--success)" },
              { label: "Removed edges", items: diff.removed_edges.map(edgeDeltaLabel), color: "var(--danger)" },
              { label: "Changed edges", items: diff.changed_edges.map(edgeDeltaLabel), color: "var(--warning)" },
            ].map(({ label, items, color }) =>
              items.length > 0 ? (
                <div key={label} className="graph-diff-bar-group">
                  <span className="graph-diff-bar-group-label" style={{ color }}>{label}</span>
                  <div className="graph-diff-bar-chips">
                    {items.map((item) => (
                      <span
                        key={item}
                        className="graph-diff-bar-chip"
                        style={{ borderColor: `color-mix(in srgb, ${color} 30%, var(--panel-border))`, color }}
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null
            )}
            {diff.added_nodes.length === 0 &&
              diff.removed_nodes.length === 0 &&
              diff.added_edges.length === 0 &&
              diff.removed_edges.length === 0 &&
              diff.changed_edges.length === 0 && (
                <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
                  No structural differences found.
                </span>
              )}
          </div>
        </div>
      )}

      {/* ── Canvas — full width ──────────────────────────────────────────────── */}
      {graph ? (
        <CausalGraphCanvas graph={graph} diff={diff ?? undefined} />
      ) : !error ? (
        <div className="panel loading-card">Loading graph…</div>
      ) : null}
    </div>
  );
}

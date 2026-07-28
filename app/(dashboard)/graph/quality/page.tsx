"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useDomains } from "@/components/domain/DomainProvider";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type { GraphQualityComparisonResponse, GraphQualitySummaryResponse } from "@/lib/types";

function formatPct(value: number | null) {
  if (value === null) {
    return "N/A";
  }
  return `${(value * 100).toFixed(1)}%`;
}

function humanizeBenchmarkSource(source: string) {
  if (source === "observed_outcome") {
    return "observed outcomes";
  }
  if (source === "review_outcome") {
    return "review labels";
  }
  return source.replaceAll("_", " ");
}

function formatBenchmarkSources(sources: Record<string, number>) {
  const entries = Object.entries(sources);
  if (entries.length === 0) {
    return "No benchmark source";
  }
  return entries.map(([source, count]) => `${humanizeBenchmarkSource(source)}: ${count}`).join(" · ");
}

function normalizeBenchmarkMode(mode: string | null | undefined) {
  if (!mode || mode === "none") {
    return "none";
  }
  return mode;
}

function benchmarkLabels(mode: string) {
  if (mode === "review_outcome") {
    return {
      coverage: "Label Coverage",
      negativeRate: "Negative Label Rate",
      deltaCoverage: "Label Coverage Delta",
      deltaNegative: "Negative Label Delta",
      description: "Version quality is benchmarked against reviewed labels for this domain.",
    };
  }
  if (mode === "mixed") {
    return {
      coverage: "Benchmark Coverage",
      negativeRate: "Negative Benchmark Rate",
      deltaCoverage: "Benchmark Coverage Delta",
      deltaNegative: "Negative Rate Delta",
      description: "Version quality combines multiple benchmark sources for this domain.",
    };
  }
  return {
    coverage: "Observed Rate",
    negativeRate: "Adverse Rate",
    deltaCoverage: "Observed Rate Delta",
    deltaNegative: "Adverse Rate Delta",
    description: "Version quality is benchmarked against observed downstream outcomes for this domain.",
  };
}

export default function GraphQualityPage() {
  const { domains, getDomain, getDomainLabel } = useDomains();
  const [summary, setSummary] = useState<GraphQualitySummaryResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("lending_sme");
  const [baselineVersionId, setBaselineVersionId] = useState("");
  const [candidateVersionId, setCandidateVersionId] = useState("");
  const [comparison, setComparison] = useState<GraphQualityComparisonResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const versionOptions = summary?.versions ?? [];
  const domainOptions = domains.map((domain) => ({ value: domain.key, label: domain.label }));
  const versionSelectOptions = versionOptions.map((item) => ({
    value: item.version_id,
    label: item.version_label,
  }));
  const selectedDomain = useMemo(() => getDomain(selectedDomainKey), [getDomain, selectedDomainKey]);
  const activeVersion = useMemo(
    () => summary?.versions.find((item) => item.is_active) ?? null,
    [summary],
  );
  const isBuiltInBaselineMode =
    (selectedDomain?.source_type === "built_in" || selectedDomain?.is_promoted === false) &&
    (summary?.total_versions ?? 0) === 0;
  const pageBenchmarkMode = useMemo(() => {
    const modes = new Set(
      (summary?.versions ?? [])
        .map((item) => normalizeBenchmarkMode(item.benchmark_mode))
        .filter((mode) => mode !== "none"),
    );
    if (modes.size === 0) {
      return "none";
    }
    if (modes.size === 1) {
      return Array.from(modes)[0] ?? "none";
    }
    return "mixed";
  }, [summary]);
  const labels = benchmarkLabels(pageBenchmarkMode);

  useEffect(() => {
    if (domains.length === 0) {
      return;
    }
    if (!domains.some((domain) => domain.key === selectedDomainKey)) {
      setSelectedDomainKey(domains[0].key);
    }
  }, [domains, selectedDomainKey]);

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const result = await api.graph.quality(selectedDomainKey);
        if (cancelled) {
          return;
        }
        setSummary(result);
        setError(null);
        const active = result.versions.find((item) => item.is_active) ?? result.versions[0] ?? null;
        const baseline = result.versions.find((item) => item.version_id !== active?.version_id) ?? null;
        setCandidateVersionId(active?.version_id ?? "");
        setBaselineVersionId(baseline?.version_id ?? "");
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load graph quality");
      }
    }

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [selectedDomainKey]);

  useEffect(() => {
    if (!baselineVersionId || !candidateVersionId || baselineVersionId === candidateVersionId) {
      setComparison(null);
      return;
    }
    let cancelled = false;

    async function loadComparison() {
      try {
        const result = await api.graph.qualityCompare(baselineVersionId, candidateVersionId);
        if (cancelled) {
          return;
        }
        setComparison(result);
        setError(null);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to compare graph quality");
      }
    }

    void loadComparison();
    return () => {
      cancelled = true;
    };
  }, [baselineVersionId, candidateVersionId]);

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div style={{ display: "grid", gap: "0.35rem" }}>
            <div className="page-kicker">Graph quality monitoring</div>
            <h1 className="page-title">Version impact</h1>
            <p className="page-description">
              Inspect how each graph version behaves across outcomes, overrides, disagreement, and calibration before trusting further promotions.
            </p>
          </div>
          <Link className="btn secondary" href="/graph">
            Back to Graph
          </Link>
        </div>
        <label className="field" style={{ maxWidth: 280 }}>
          <span>Domain</span>
          <AppSelect value={selectedDomainKey} onChange={setSelectedDomainKey} options={domainOptions} />
        </label>
      </section>

      {error ? <div className="panel" style={{ padding: "1rem" }}><div className="form-error">{error}</div></div> : null}

      {summary ? (
        <>
          <section className="metrics-grid">
            <div className="metric-card">
              <span>Total Versions</span>
              <strong>{summary.total_versions}</strong>
            </div>
            <div className="metric-card">
              <span>Active Version</span>
              <strong>{summary.active_version_label ?? (isBuiltInBaselineMode ? "Built-in baseline" : "None")}</strong>
            </div>
            <div className="metric-card">
              <span>Domain</span>
              <strong>{getDomainLabel(summary.domain_key)}</strong>
            </div>
            <div className="metric-card">
              <span>Active Decisions</span>
              <strong>{activeVersion?.decision_count ?? 0}</strong>
            </div>
          </section>

          <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.85rem" }}>
            <div className="page-kicker">Version quality table</div>
            <div style={{ color: "var(--muted)", fontSize: "0.94rem" }}>
              {isBuiltInBaselineMode
                ? "This tenant is still using the built-in baseline graph. Version benchmarking starts after the domain is promoted into a tenant-managed graph version."
                : labels.description}
            </div>
            {summary.versions.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">
                  {isBuiltInBaselineMode ? "Built-in baseline active" : "No graph versions yet"}
                </div>
                <div className="empty-state-desc">
                  {isBuiltInBaselineMode
                    ? "The domain is running from the built-in registry, so there are no tenant version records to compare yet. Promote a graph version when you want version-by-version quality tracking."
                    : "This tenant has not created any graph versions for the selected domain yet."}
                </div>
              </div>
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>Source</th>
                      <th>Graph Shape</th>
                      <th>Decisions</th>
                      <th>{labels.coverage}</th>
                      <th>{labels.negativeRate}</th>
                      <th>Override Rate</th>
                      <th>Disagreement Rate</th>
                      <th>Calibration Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.versions.map((item) => (
                      <tr key={item.version_id}>
                        <td>
                          <div style={{ display: "grid", gap: "0.2rem" }}>
                            <strong>{item.version_label}</strong>
                            <span style={{ color: "var(--muted)" }}>{item.is_active ? "active" : "history"}</span>
                            {item.promoted_from_version ? (
                              <span style={{ color: "var(--muted)" }}>from {item.promoted_from_version}</span>
                            ) : null}
                          </div>
                        </td>
                        <td>{item.source_type}</td>
                        <td>
                          <div style={{ display: "grid", gap: "0.2rem" }}>
                            <strong>
                              {item.edge_count} edges / {item.node_count} nodes
                            </strong>
                            <span style={{ color: item.edge_to_node_ratio >= 1.75 ? "var(--danger)" : "var(--muted)" }}>
                              ratio {item.edge_to_node_ratio.toFixed(2)}
                            </span>
                          </div>
                        </td>
                        <td>{item.decision_count}</td>
                        <td>
                          <div style={{ display: "grid", gap: "0.2rem" }}>
                            <strong>{formatPct(item.observed_rate)}</strong>
                            <span style={{ color: "var(--muted)" }}>{formatBenchmarkSources(item.benchmark_sources)}</span>
                          </div>
                        </td>
                        <td>{formatPct(item.observed_adverse_rate)}</td>
                        <td>{formatPct(item.review_override_rate)}</td>
                        <td>{formatPct(item.verifier_disagreement_rate)}</td>
                        <td>{formatPct(item.calibration_gap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.85rem" }}>
            <div className="page-kicker">Version comparison</div>
            {summary.versions.length < 2 ? (
              <div className="empty-state">
                <div className="empty-state-title">
                  {isBuiltInBaselineMode ? "No version comparison yet" : "Need at least two versions"}
                </div>
                <div className="empty-state-desc">
                  {isBuiltInBaselineMode
                    ? "Comparison becomes available after this tenant promotes graph versions beyond the built-in baseline."
                    : "Create or promote at least two graph versions before comparing version impact."}
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0.85rem" }}>
                  <label className="field">
                    <span>Baseline Version</span>
                    <AppSelect
                      value={baselineVersionId}
                      onChange={setBaselineVersionId}
                      options={[{ value: "", label: "Select baseline" }, ...versionSelectOptions]}
                    />
                  </label>
                  <label className="field">
                    <span>Candidate Version</span>
                    <AppSelect
                      value={candidateVersionId}
                      onChange={setCandidateVersionId}
                      options={[{ value: "", label: "Select candidate" }, ...versionSelectOptions]}
                    />
                  </label>
                </div>

                {!comparison ? (
                  <div className="empty-state">Choose two distinct graph versions to compare impact.</div>
                ) : (
                  <section className="metrics-grid">
                    <div className="metric-card">
                      <span>Decision Count Delta</span>
                      <strong>{comparison.decision_count_delta}</strong>
                    </div>
                    <div className="metric-card">
                      <span>{labels.deltaCoverage}</span>
                      <strong>{formatPct(comparison.observed_rate_delta)}</strong>
                    </div>
                    <div className="metric-card">
                      <span>{labels.deltaNegative}</span>
                      <strong>{formatPct(comparison.observed_adverse_rate_delta)}</strong>
                    </div>
                    <div className="metric-card">
                      <span>Override Rate Delta</span>
                      <strong>{formatPct(comparison.review_override_rate_delta)}</strong>
                    </div>
                    <div className="metric-card">
                      <span>Disagreement Rate Delta</span>
                      <strong>{formatPct(comparison.verifier_disagreement_rate_delta)}</strong>
                    </div>
                    <div className="metric-card">
                      <span>Calibration Gap Delta</span>
                      <strong>{formatPct(comparison.calibration_gap_delta)}</strong>
                    </div>
                  </section>
                )}
              </>
            )}
          </section>
        </>
      ) : !error ? (
        <div className="panel loading-card">Loading graph quality...</div>
      ) : null}
    </div>
  );
}

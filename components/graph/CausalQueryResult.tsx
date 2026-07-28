"use client";

import Link from "next/link";
import { ArrowLeft, FlaskConical, Orbit, Radar, Waypoints } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import type { CausalQueryResponse } from "@/lib/types";

function formatValue(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(4);
}

function formatDelta(value: number) {
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(4)}`;
}

function queryTypeLabel(queryType: CausalQueryResponse["query_type"]) {
  if (queryType === "observational") return "Observed-world estimate";
  if (queryType === "interventional") return "Effect under intervention";
  return "Entity-specific counterfactual";
}

export function CausalQueryResult({ result }: { result: CausalQueryResponse }) {
  const { getDomainLabel } = useDomains();
  const showObservedEvidence =
    result.query_type === "counterfactual" || Boolean(result.observed_evidence && Object.keys(result.observed_evidence).length > 0);

  return (
    <>
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">{getDomainLabel(result.domain_key)} · Causal Reasoning Query</div>
            <h1 className="page-title">{result.query_type} causal query</h1>
            <p className="page-description">
              {result.world_description || "Structured causal query result from the parallel enterprise query API."}
            </p>
            {result.query_text ? (
              <div
                className="panel"
                style={{
                  marginTop: "0.8rem",
                  padding: "0.85rem 1rem",
                  borderColor: "color-mix(in srgb, var(--accent) 18%, var(--panel-border))",
                  background: "color-mix(in srgb, var(--panel-strong) 82%, var(--accent-soft))",
                  maxWidth: "72ch",
                }}
              >
                <div className="derived-context-kicker">Original Query</div>
                <div style={{ marginTop: "0.3rem", lineHeight: 1.65 }}>{result.query_text}</div>
              </div>
            ) : null}
          </div>
          <div className="page-actions">
            <Link className="btn secondary" href="/graph/query">
              <ArrowLeft size={14} />
              New Causal Reasoning Query
            </Link>
          </div>
        </div>
      </section>

      <section className="metrics-grid">
        <div className="metric-card">
          <span>Query ID</span>
          <strong style={{ fontSize: "1rem" }}>{result.query_id}</strong>
        </div>
        {result.baseline_value !== undefined && result.baseline_value !== null ? (
          <div className="metric-card">
            <span>Baseline Value</span>
            <strong>{formatValue(result.baseline_value)}</strong>
          </div>
        ) : null}
        <div className="metric-card">
          <span>Target Value</span>
          <strong>{formatValue(result.value)}</strong>
        </div>
        {result.value_delta !== undefined && result.value_delta !== null ? (
          <div className={`metric-card ${result.value_delta <= 0 ? "success" : "warning"}`}>
            <span>Delta</span>
            <strong>{formatDelta(result.value_delta)}</strong>
          </div>
        ) : null}
        <div className="metric-card">
          <span>Outcome Label</span>
          <strong>{result.outcome_label ?? "N/A"}</strong>
        </div>
        <div className="metric-card">
          <span>Latency</span>
          <strong>{result.latency_ms} ms</strong>
        </div>
      </section>

      <section className="panel" style={{ padding: "1rem 1.1rem", display: "grid", gap: "0.45rem" }}>
        <div className="derived-context-kicker">Interpretation</div>
        <div style={{ fontWeight: 700 }}>{queryTypeLabel(result.query_type)}</div>
        <div style={{ color: "var(--muted)", lineHeight: 1.7 }}>
          {result.baseline_value !== undefined && result.baseline_value !== null && result.value_delta !== undefined && result.value_delta !== null
            ? `The target moved from ${formatValue(result.baseline_value)} to ${formatValue(result.value)} (${formatDelta(result.value_delta)}).`
            : `The returned target value is ${formatValue(result.value)} for ${result.target}.`}
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "1rem" }}>
        <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
            <FlaskConical size={16} />
            <strong>Query Summary</strong>
          </div>

          <div style={{ display: "grid", gap: "0.6rem", color: "var(--muted)" }}>
            <div><strong style={{ color: "var(--foreground)" }}>Graph version:</strong> {result.graph_version}</div>
            <div><strong style={{ color: "var(--foreground)" }}>Query type:</strong> {result.query_type}</div>
            <div><strong style={{ color: "var(--foreground)" }}>Target:</strong> {result.target}</div>
            <div><strong style={{ color: "var(--foreground)" }}>Estimand:</strong> {result.estimand_type}</div>
            <div><strong style={{ color: "var(--foreground)" }}>Identifiable:</strong> {result.identifiable ? "Yes" : "No"}</div>
            <div>
              <strong style={{ color: "var(--foreground)" }}>Adjustment set:</strong>{" "}
              {result.adjustment_set.length > 0 ? result.adjustment_set.join(", ") : "None"}
            </div>
            <div>
              <strong style={{ color: "var(--foreground)" }}>Intervention:</strong>{" "}
              {result.intervention ? Object.entries(result.intervention).map(([key, value]) => `${key}=${value}`).join(", ") : "None"}
            </div>
          </div>

          <div className="panel derived-context-card" style={{ padding: "1rem" }}>
            <div className="derived-context-kicker">World Description</div>
            <div className="derived-context-copy">{result.world_description || "No world description returned."}</div>
          </div>
        </section>

        {showObservedEvidence ? (
          <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "0.9rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
              <Orbit size={16} />
              <strong>Observed Evidence</strong>
            </div>

            {result.observed_evidence ? (
              <div style={{ display: "grid", gap: "0.5rem" }}>
                {Object.entries(result.observed_evidence).map(([key, value]) => (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.75rem",
                      padding: "0.6rem 0.75rem",
                      border: "1px solid var(--panel-border)",
                      borderRadius: "var(--radius-md)",
                    }}
                  >
                    <span style={{ color: "var(--muted)" }}>{key}</span>
                    <strong>{String(value)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state-title">No observed evidence returned</div>
                <div className="empty-state-desc">Observed evidence is only returned when the query payload includes it.</div>
              </div>
            )}
          </section>
        ) : null}
      </div>

      <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "0.9rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
          <Orbit size={16} />
          <strong>Submitted Context</strong>
        </div>

        {result.request_context && Object.keys(result.request_context).length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
            {Object.entries(result.request_context).map(([key, value]) => (
              <div
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.75rem",
                  padding: "0.7rem 0.8rem",
                  border: "1px solid var(--panel-border)",
                  borderRadius: "var(--radius-md)",
                  background: "var(--panel-strong)",
                }}
              >
                <span style={{ color: "var(--muted)" }}>{key}</span>
                <strong>{String(value)}</strong>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-title">No submitted context returned</div>
            <div className="empty-state-desc">This query did not include a returned canonical context payload.</div>
          </div>
        )}
      </section>

      {result.intervention ? (
        <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "0.8rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
            <Orbit size={16} />
            <strong>Intervention Snapshot</strong>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
            {Object.entries(result.intervention).map(([key, value]) => {
              const observed =
                result.observed_evidence && key in result.observed_evidence
                  ? result.observed_evidence[key]
                  : result.request_context && key in result.request_context
                    ? result.request_context[key]
                  : "N/A";
              return (
                <div key={key} className="panel" style={{ padding: "0.9rem", display: "grid", gap: "0.35rem" }}>
                  <strong>{key}</strong>
                  <div style={{ color: "var(--muted)" }}>Observed: <strong style={{ color: "var(--foreground)" }}>{String(observed)}</strong></div>
                  <div style={{ color: "var(--muted)" }}>Intervened: <strong style={{ color: "var(--foreground)" }}>{String(value)}</strong></div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "0.9rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
          <Waypoints size={16} />
          <strong>Reasoning Chain</strong>
        </div>

        {result.reasoning_chain.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No reasoning chain available</div>
            <div className="empty-state-desc">This query was returned without detailed reasoning steps.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {result.reasoning_chain.map((step) => (
              <div key={step.step_id} className="panel" style={{ padding: "0.9rem", display: "grid", gap: "0.4rem" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
                  <strong>{step.step_type}</strong>
                  <span className="badge escalate">{step.step_id}</span>
                </div>
                <div style={{ lineHeight: 1.65 }}>{step.statement}</div>
                {Object.keys(step.evidence ?? {}).length > 0 ? (
                  <pre
                    style={{
                      margin: 0,
                      padding: "0.75rem",
                      background: "var(--panel-strong)",
                      border: "1px solid var(--panel-border)",
                      borderRadius: "var(--radius-md)",
                      overflowX: "auto",
                      fontSize: "0.82rem",
                    }}
                  >
                    {JSON.stringify(step.evidence, null, 2)}
                  </pre>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" style={{ padding: "1.1rem", display: "grid", gap: "0.9rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
          <Radar size={16} />
          <strong>Counterfactual Results</strong>
        </div>

        {result.counterfactuals.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No counterfactual payload returned</div>
            <div className="empty-state-desc">This is expected for observational and interventional queries unless the response explicitly includes counterfactual scenarios.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "0.75rem" }}>
            {result.counterfactuals.map((item, index) => (
              <div key={`${item.variable}-${index}`} className="panel" style={{ padding: "0.95rem", display: "grid", gap: "0.5rem" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
                  <strong>{item.variable}</strong>
                  <span className="badge approve">{item.counterfactual_outcome ?? "Computed"}</span>
                </div>
                <div style={{ color: "var(--muted)" }}>
                  Original: <strong style={{ color: "var(--foreground)" }}>{formatValue(item.original_value)}</strong>{" "}
                  → Counterfactual: <strong style={{ color: "var(--foreground)" }}>{formatValue(item.counterfactual_value)}</strong>
                </div>
                {item.counterfactual_probability !== undefined && item.counterfactual_probability !== null ? (
                  <div style={{ color: "var(--muted)" }}>
                    Counterfactual probability:{" "}
                    <strong style={{ color: "var(--foreground)" }}>{item.counterfactual_probability.toFixed(4)}</strong>
                  </div>
                ) : null}
                {item.narrative ? <div style={{ lineHeight: 1.65 }}>{item.narrative}</div> : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  FileText,
  GitMerge,
  Compass,
  ShieldCheck,
  ClipboardList,
  Target,
  Clock,
  RotateCcw,
  ChevronLeft,
} from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { AuditTrail } from "@/components/decisions/AuditTrail";
import { BusinessInterpretationPanel } from "@/components/decisions/BusinessInterpretationPanel";
import { CausalActionGuidancePanel } from "@/components/decisions/CausalActionGuidancePanel";
import { CausalChain } from "@/components/decisions/CausalChain";
import { CounterfactualPanel } from "@/components/decisions/CounterfactualPanel";
import { DecisionResult } from "@/components/decisions/DecisionResult";
import { OutcomeRecordPanel } from "@/components/decisions/OutcomeRecordPanel";
import { VerifierBadge } from "@/components/decisions/VerifierBadge";
import { api } from "@/lib/api";
import type { AuditItem, DecisionResponse, ReplayResponse } from "@/lib/types";

type TabId = "overview" | "evidence" | "analysis" | "guidance" | "operational" | "verifier" | "outcome" | "audit";

const TABS: { id: TabId; label: string; Icon: React.ComponentType<{ size?: number }> }[] = [
  { id: "overview",  label: "Overview",        Icon: LayoutDashboard },
  { id: "evidence",  label: "Explanation",     Icon: FileText },
  { id: "analysis",  label: "Analysis",        Icon: GitMerge },
  { id: "guidance",  label: "Action Guidance", Icon: Compass },
  { id: "operational", label: "Operational Guidance", Icon: ClipboardList },
  { id: "verifier",  label: "Verifier",        Icon: ShieldCheck },
  { id: "outcome",   label: "Outcome",         Icon: Target },
  { id: "audit",     label: "Audit Trail",     Icon: Clock },
];

function titleize(v: string) { return v.replaceAll("_", " "); }
function fmtSigned(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}
function outcomeClass(outcome: string) {
  if (outcome === "APPROVE" || outcome === "NON_ADVERSE") return "approve";
  if (outcome === "DENY" || outcome === "ADVERSE") return "deny";
  return "escalate";
}

export default function DecisionDetailPage() {
  const params = useParams<{ id: string }>();
  const { getDomainLabel } = useDomains();
  const [decision, setDecision] = useState<DecisionResponse | null>(null);
  const [audit, setAudit]       = useState<AuditItem[]>([]);
  const [error, setError]       = useState<string | null>(null);
  const [tab, setTab]           = useState<TabId>("overview");

  const [reloadKey,     setReloadKey]     = useState(0);
  const [replayResult,  setReplayResult]  = useState<ReplayResponse | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError,   setReplayError]   = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const [d, a] = await Promise.all([
          api.decisions.get(params.id),
          api.audit.get(params.id),
        ]);
        if (cancelled) return;
        setDecision(d);
        setAudit(a);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load decision");
      }
    })();
    return () => { cancelled = true; };
  }, [params, reloadKey]);

  async function handleReplay() {
    if (!params?.id) return;
    setReplayLoading(true);
    setReplayError(null);
    setReplayResult(null);
    try {
      const result = await api.decisions.replay(params.id, { include_counterfactuals: true, skip_llm: true });
      setReplayResult(result);
    } catch (err) {
      setReplayError(err instanceof Error ? err.message : "Replay failed");
    } finally {
      setReplayLoading(false);
    }
  }

  if (!decision && !error) {
    return (
      <div className="page-shell">
        <div className="panel loading-card">
          <div style={{ display: "grid", gap: "0.6rem" }}>
            <div className="skeleton skeleton-title" style={{ width: "40%" }} />
            <div className="skeleton skeleton-text" style={{ width: "60%" }} />
            <div className="skeleton skeleton-text" style={{ width: "50%" }} />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <div className="panel" style={{ padding: "1.25rem" }}>
          <div className="form-error">{error}</div>
        </div>
      </div>
    );
  }

  const proof = decision!.explanation_proof;
  const factById = new Map(proof?.facts.map((f) => [f.fact_id, f]));
  const primaryFacts     = proof?.primary_fact_ids.map((id) => factById.get(id)).filter(Boolean) ?? [];
  const regulatoryFacts  = proof?.regulatory_fact_ids.map((id) => factById.get(id)).filter(Boolean) ?? [];

  return (
    <div className="page-shell">
      {/* Page Header */}
      <section className="panel page-header">
        <nav className="breadcrumb">
          <Link href="/decisions" className="breadcrumb-link">
            <ChevronLeft size={13} />
            All Decisions
          </Link>
        </nav>
        <div className="page-kicker">
          {getDomainLabel(decision!.domain_key)} · Decision Detail
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <h1 className="page-title" style={{ fontSize: "clamp(1.1rem, 2vw, 1.4rem)", fontFamily: "var(--font-sans), monospace" }}>
            {decision!.decision_id}
          </h1>
          <span className={`badge ${outcomeClass(decision!.outcome)}`}>{decision!.outcome}</span>
          {decision!.verifier_result?.flagged && (
            <span className="badge flagged">Verifier Flagged</span>
          )}
        </div>
      </section>

      {/* Tabbed content */}
      <div className="panel" style={{ overflow: "hidden" }}>
        <div className="tabs-bar">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={`tab-btn${tab === id ? " active" : ""}`}
              onClick={() => setTab(id)}
            >
              <Icon size={13} />
              {label}
              {id === "analysis" && decision!.counterfactuals.length > 0 && (
                <span className="tab-count">{decision!.counterfactuals.length}</span>
              )}
              {id === "guidance" && (decision!.causal_action_guidance?.candidates.length ?? 0) > 0 && (
                <span className="tab-count">{decision!.causal_action_guidance!.candidates.length}</span>
              )}
              {id === "operational" && (
                ((decision!.business_interpretation?.why_result.length ?? 0) > 0 ||
                  (decision!.business_interpretation?.business_counterfactuals.length ?? 0) > 0 ||
                  (decision!.business_interpretation?.recommended_actions.length ?? 0) > 0)
              ) && (
                <span className="tab-count">
                  {(decision!.business_interpretation?.why_result.length ?? 0) +
                    (decision!.business_interpretation?.business_counterfactuals.length ?? 0) +
                    (decision!.business_interpretation?.recommended_actions.length ?? 0)}
                </span>
              )}
              {id === "audit" && audit.length > 0 && (
                <span className="tab-count">{audit.length}</span>
              )}
            </button>
          ))}
        </div>

        <div className="tab-panel">
          {/* ── Overview ── */}
          {tab === "overview" && (
            <DecisionResult decision={decision!} />
          )}

          {/* ── Explanation / Evidence ── */}
          {tab === "evidence" && (
            <div style={{ display: "grid", gap: "1rem" }}>
              {proof ? (
                <section className="explanation-proof">
                  <div className="explanation-proof-header">
                    <div>
                      <div className="page-kicker" style={{ marginBottom: "0.3rem" }}>
                        Formal Explanation Proof
                      </div>
                      <div className="explanation-proof-copy">
                        Deterministic structured facts generated before any LLM paraphrase. Used as the structured audit layer.
                      </div>
                    </div>
                    <div className="explanation-proof-chip">{proof.schema_version}</div>
                  </div>

                  <div className="explanation-proof-grid">
                    <div className="explanation-proof-card">
                      <div className="explanation-proof-title">Primary Reasons</div>
                      {primaryFacts.length > 0 ? (
                        <div className="explanation-proof-list">
                          {primaryFacts.map((fact) => (
                            <div key={fact!.fact_id} className="explanation-proof-item">
                              <div style={{ fontSize: "0.875rem" }}>{fact!.statement}</div>
                              <div className="explanation-proof-meta">
                                {titleize(fact!.fact_type)}
                                {typeof fact!.evidence?.graph_strength === "number"
                                  ? ` · graph strength ${fmtSigned(Number(fact!.evidence.graph_strength))}`
                                  : ""}
                                {typeof fact!.evidence?.activation === "number"
                                  ? ` · case activation ${Number(fact!.evidence.activation).toFixed(2)}`
                                  : ""}
                                {` · importance ${fact!.importance.toFixed(2)}`}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="explanation-proof-empty">No primary proof facts recorded.</div>
                      )}
                    </div>

                    <div className="explanation-proof-card">
                      <div className="explanation-proof-title">Regulatory Facts</div>
                      {regulatoryFacts.length > 0 ? (
                        <div className="explanation-proof-list">
                          {regulatoryFacts.map((fact) => (
                            <div key={fact!.fact_id} className="explanation-proof-item">
                              <div style={{ fontSize: "0.875rem" }}>{fact!.statement}</div>
                              <div className="explanation-proof-meta">
                                {titleize(fact!.subject)} · {titleize(fact!.relation)}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="explanation-proof-empty">No regulatory proof facts recorded.</div>
                      )}
                    </div>
                  </div>

                  <div className="explanation-proof-card">
                    <div className="explanation-proof-title">Full Fact Ledger</div>
                    <div className="explanation-proof-facts">
                      {proof.facts.map((fact) => (
                        <div key={fact.fact_id} className="explanation-proof-fact">
                          <div className="explanation-proof-fact-top">
                            <span className="explanation-proof-fact-type">{titleize(fact.fact_type)}</span>
                            <span className="explanation-proof-fact-importance">importance {fact.importance.toFixed(2)}</span>
                          </div>
                          <div style={{ fontSize: "0.855rem" }}>{fact.statement}</div>
                          {(typeof fact.evidence?.graph_strength === "number" || typeof fact.evidence?.activation === "number") && (
                            <div className="explanation-proof-meta" style={{ marginTop: "0.25rem" }}>
                              {typeof fact.evidence?.graph_strength === "number"
                                ? `Graph strength ${fmtSigned(Number(fact.evidence.graph_strength))}`
                                : ""}
                              {typeof fact.evidence?.graph_strength === "number" && typeof fact.evidence?.activation === "number"
                                ? " · "
                                : ""}
                              {typeof fact.evidence?.activation === "number"
                                ? `Case activation ${Number(fact.evidence.activation).toFixed(2)}`
                                : ""}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ) : (
                <div className="empty-state">
                  <div className="empty-state-title">No formal proof available</div>
                  <div className="empty-state-desc">This decision predates the structured explanation layer.</div>
                </div>
              )}
            </div>
          )}

          {/* ── Analysis (Counterfactuals + Causal Chain) ── */}
          {tab === "analysis" && (
            <div className="analysis-tab-grid">
              <div className="analysis-tab-section">
                <div className="section-label">Counterfactual Interventions</div>
                <CounterfactualPanel items={decision!.counterfactuals} />
              </div>
              <div className="analysis-tab-section">
                <div className="section-label">Causal Chain</div>
                <CausalChain steps={decision!.causal_chain} />
              </div>
            </div>
          )}

          {/* ── Causal Action Guidance ── */}
          {tab === "guidance" && (
            <CausalActionGuidancePanel guidance={decision!.causal_action_guidance} />
          )}

          {/* ── Operational Guidance ── */}
          {tab === "operational" && (
            <BusinessInterpretationPanel interpretation={decision!.business_interpretation} />
          )}

          {/* ── Verifier ── */}
          {tab === "verifier" && (
            <VerifierBadge
              primaryVerifier={decision!.verifier_result}
              secondaryVerifier={decision!.secondary_verifier_result}
              primaryMode={decision!.primary_verifier_mode}
              disagreement={decision!.verifier_disagreement}
            />
          )}

          {/* ── Outcome & Replay ── */}
          {tab === "outcome" && (
            <div className="outcome-panel-grid">
              <OutcomeRecordPanel decision={decision!} onRecorded={() => setReloadKey((k) => k + 1)} />

              <div style={{ display: "grid", gap: "0.75rem", alignContent: "start" }}>
                <div className="panel-inset">
                  <div className="replay-header">
                    <div>
                      <div className="section-label">Replay & Drift Detection</div>
                      <div className="field-hint">
                        Re-runs the full pipeline using the exact graph version from decision time.
                      </div>
                    </div>
                    <button
                      className="btn secondary"
                      onClick={handleReplay}
                      disabled={replayLoading}
                      style={{ flexShrink: 0 }}
                    >
                      <RotateCcw size={14} />
                      {replayLoading ? "Replaying…" : "Replay"}
                    </button>
                  </div>
                  {replayError && <div className="form-error">{replayError}</div>}
                  {replayResult && <ReplayPanel result={replayResult} />}
                </div>
              </div>
            </div>
          )}

          {/* ── Audit Trail ── */}
          {tab === "audit" && (
            audit.length === 0
              ? <div className="empty-state"><div className="empty-state-title">No audit events recorded</div></div>
              : <AuditTrail items={audit} />
          )}
        </div>
      </div>
    </div>
  );
}

// ── Replay result panel ─────────────────────────────────────────────────────

function ReplayPanel({ result }: { result: ReplayResponse }) {
  const { drift_detected, drift_details: d } = result;

  return (
    <div className={`drift-result ${drift_detected ? "drifted" : "nodrift"}`}>
      <div className="drift-header">
        <span className={`drift-badge ${drift_detected ? "drifted" : "nodrift"}`}>
          {drift_detected ? "Drift Detected" : "No Drift"}
        </span>
        <span className="drift-meta">
          Graph: <strong>{d.graph_version_used}</strong>
          {!d.replay_graph_matches_original && (
            <span style={{ color: "var(--warning)", marginLeft: "0.4rem" }}>
              (historic version not found)
            </span>
          )}
        </span>
      </div>

      <div className="drift-cells">
        <DriftCell label="Original" value={d.original_outcome} highlight={d.outcome_changed} />
        <DriftCell label="Replayed" value={d.replayed_outcome} highlight={d.outcome_changed} />
        <DriftCell
          label="Prob Δ"
          value={`${d.probability_delta >= 0 ? "+" : ""}${(d.probability_delta * 100).toFixed(2)}%`}
          highlight={Math.abs(d.probability_delta) > 0.01}
        />
        <DriftCell
          label="Conf Δ"
          value={`${d.confidence_delta >= 0 ? "+" : ""}${(d.confidence_delta * 100).toFixed(2)}%`}
          highlight={false}
        />
      </div>

      {d.constraint_engine_note && (
        <div style={{ fontSize: "0.72rem", color: "var(--muted)", fontStyle: "italic" }}>
          {d.constraint_engine_note}
        </div>
      )}
    </div>
  );
}

function DriftCell({ label, value, highlight }: { label: string; value: string; highlight: boolean }) {
  return (
    <div className={`drift-cell${highlight ? " highlight" : ""}`}>
      <div className="drift-cell-label">{label}</div>
      <div className="drift-cell-value">{value}</div>
    </div>
  );
}

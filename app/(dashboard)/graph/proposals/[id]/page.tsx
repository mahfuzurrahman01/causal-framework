"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useDomains } from "@/components/domain/DomainProvider";
import { ProposalResolutionPanel } from "@/components/graph/ProposalResolutionPanel";
import { ProposalStatusBadge } from "@/components/graph/ProposalStatusBadge";
import { api } from "@/lib/api";
import { getSession } from "@/lib/auth";
import type { GraphProposalDetailResponse } from "@/lib/types";

function formatStrength(value: number | null) {
  return value === null ? "none" : value.toFixed(2);
}

function formatPercent(value: number | null) {
  return value === null ? "n/a" : `${(value * 100).toFixed(1)}%`;
}

function formatProposalKind(kind: string) {
  return kind === "outcome_feedback" ? "Outcome feedback proposal" : "Structure proposal";
}

function candidateMetadata(candidate: GraphProposalDetailResponse["candidates"][number]) {
  const metadata = candidate.metadata ?? {};
  return {
    sampleMeanDelta: typeof metadata.sample_mean_delta === "number" ? metadata.sample_mean_delta : null,
    sampleStdDelta: typeof metadata.sample_std_delta === "number" ? metadata.sample_std_delta : null,
    posteriorMeanDelta: typeof metadata.posterior_mean_delta === "number" ? metadata.posterior_mean_delta : null,
    posteriorStdDelta: typeof metadata.posterior_std_delta === "number" ? metadata.posterior_std_delta : null,
    posteriorLowerDelta: typeof metadata.posterior_lower_delta === "number" ? metadata.posterior_lower_delta : null,
    posteriorUpperDelta: typeof metadata.posterior_upper_delta === "number" ? metadata.posterior_upper_delta : null,
    posteriorDirectionProbability:
      typeof metadata.posterior_direction_probability === "number" ? metadata.posterior_direction_probability : null,
    priorDeltaStd: typeof metadata.prior_delta_std === "number" ? metadata.prior_delta_std : null,
    adverseObservationCount: typeof metadata.adverse_observation_count === "number" ? metadata.adverse_observation_count : null,
    nonAdverseObservationCount:
      typeof metadata.non_adverse_observation_count === "number" ? metadata.non_adverse_observation_count : null,
    observationCount: typeof metadata.observation_count === "number" ? metadata.observation_count : null,
    provenance: typeof metadata.provenance === "string" ? metadata.provenance : null,
    sourceAlgorithms: Array.isArray(metadata.source_algorithms) ? metadata.source_algorithms.map(String) : [],
    sourceFamilies: Array.isArray(metadata.source_families) ? metadata.source_families.map(String) : [],
    agreementBoost: typeof metadata.agreement_boost === "number" ? metadata.agreement_boost : null,
    benchmarkWeights:
      metadata.benchmark_precision_weights && typeof metadata.benchmark_precision_weights === "object"
        ? (metadata.benchmark_precision_weights as Record<string, number>)
        : null,
    familyScores:
      metadata.family_scores && typeof metadata.family_scores === "object"
        ? (metadata.family_scores as Record<string, number>)
        : null,
  };
}

function metricNumber(metrics: Record<string, unknown>, key: string) {
  const value = metrics[key];
  return typeof value === "number" ? value : null;
}

function metricString(metrics: Record<string, unknown>, key: string) {
  const value = metrics[key];
  return typeof value === "string" ? value : null;
}

export default function GraphProposalDetailPage() {
  const params = useParams<{ id: string }>();
  const { getDomainLabel } = useDomains();
  const [proposal, setProposal] = useState<GraphProposalDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  async function loadProposal() {
    if (!params?.id) {
      return;
    }
    const result = await api.graphProposals.get(params.id);
    setProposal(result);
    setError(null);
  }

  useEffect(() => {
    if (!params?.id) {
      return;
    }
    let cancelled = false;

    async function run() {
      try {
        const result = await api.graphProposals.get(params.id);
        if (cancelled) {
          return;
        }
        setProposal(result);
        setError(null);
      } catch (err) {
        if (cancelled) {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load graph proposal");
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    void getSession({ trackProgress: false }).then((session) => {
      if (!cancelled) {
        setIsAdmin(session?.user.role === "admin");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">
              {proposal ? `${getDomainLabel(proposal.domain_key)} · ${formatProposalKind(proposal.proposal_kind)}` : "Graph Proposal"}
            </div>
            <h1 className="page-title">{proposal ? proposal.algorithm_name : "Loading proposal..."}</h1>
          </div>
          <div className="page-actions" style={{ alignItems: "center" }}>
            {proposal ? <ProposalStatusBadge status={proposal.status} /> : null}
            <Link className="btn secondary" href="/graph/proposals">
              Back to Proposals
            </Link>
          </div>
        </div>
        {proposal ? (
          <div className="page-description">
            Source graph {proposal.source_graph_version ?? "unknown"} · {proposal.candidate_count} candidates · score{" "}
            {proposal.score !== null ? proposal.score.toFixed(2) : "n/a"}
          </div>
        ) : null}
      </section>

      {error ? <div className="panel" style={{ padding: "1rem" }}><div className="form-error">{error}</div></div> : null}

      {proposal ? (
        <div className="review-grid">
          <div className="stack-grid">
            <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.65rem" }}>
              <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Proposal Summary</div>
              <div className="graph-version-meta">
                <span>{formatProposalKind(proposal.proposal_kind)}</span>
                <span>{proposal.algorithm_name}</span>
                <span>{proposal.algorithm_version}</span>
                <span>{proposal.added_edge_count} add</span>
                <span>{proposal.updated_edge_count} update</span>
                {proposal.promoted_graph_version ? <span>promoted {proposal.promoted_graph_version}</span> : null}
                <span>{new Date(proposal.created_at).toLocaleString()}</span>
              </div>
              {proposal.notes ? <div style={{ color: "var(--muted)" }}>{proposal.notes}</div> : null}
              {proposal.proposal_kind === "outcome_feedback" ? (
                <div>
                  <div className="graph-kicker">Feedback Evidence</div>
                  <div className="graph-version-meta">
                    <span>{metricNumber(proposal.metrics, "observation_count") ?? 0} observations</span>
                    <span>{metricNumber(proposal.metrics, "adverse_observation_count") ?? 0} adverse</span>
                    <span>{metricNumber(proposal.metrics, "non_adverse_observation_count") ?? 0} non-adverse</span>
                    <span>{metricNumber(proposal.metrics, "raw_edge_count") ?? 0} edges assessed</span>
                    <span>{metricNumber(proposal.metrics, "candidate_edge_count") ?? 0} edges proposed</span>
                  </div>
                  <div className="graph-version-meta" style={{ marginTop: "0.35rem" }}>
                    <span>
                      min support {metricNumber(proposal.metrics, "min_support_threshold") ?? "n/a"}
                    </span>
                    <span>
                      min direction{" "}
                      {formatPercent(metricNumber(proposal.metrics, "min_direction_probability_threshold"))}
                    </span>
                    <span>
                      min posterior shift{" "}
                      {metricNumber(proposal.metrics, "min_absolute_posterior_delta_threshold")?.toFixed(4) ?? "n/a"}
                    </span>
                    <span>
                      mean posterior shift{" "}
                      {metricNumber(proposal.metrics, "mean_absolute_posterior_delta")?.toFixed(4) ?? "n/a"}
                    </span>
                    <span>
                      max posterior shift{" "}
                      {metricNumber(proposal.metrics, "max_absolute_posterior_delta")?.toFixed(4) ?? "n/a"}
                    </span>
                  </div>
                  <div style={{ color: "var(--muted)", marginTop: "0.45rem" }}>
                    Source graph {metricString(proposal.metrics, "source_graph_version") ?? proposal.source_graph_version ?? "unknown"}
                    {metricString(proposal.metrics, "current_active_graph_version")
                      ? ` · current active ${metricString(proposal.metrics, "current_active_graph_version")}`
                      : ""}
                  </div>
                </div>
              ) : null}
              {"benchmark_precision_weights" in proposal.metrics ? (
                <div>
                  <div className="graph-kicker">Merge Weighting</div>
                  <div className="diff-chip-list">
                    {Object.entries(
                      ((proposal.metrics.benchmark_precision_weights as Record<string, number> | undefined) ?? {}),
                    ).map(([family, weight]) => (
                      <span key={family} className="diff-chip">
                        {family} {weight.toFixed(2)}
                      </span>
                    ))}
                    {typeof proposal.metrics.agreement_boost === "number" ? (
                      <span className="diff-chip">agreement +{proposal.metrics.agreement_boost.toFixed(2)}</span>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <div>
                <div className="graph-kicker">Variables Used</div>
                <div className="diff-chip-list">
                  {proposal.variable_names.map((name) => (
                    <span key={name} className="diff-chip">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.75rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>LLM Review Explanation</div>
                {isAdmin ? (
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={explaining}
                    onClick={async () => {
                      if (!proposal) {
                        return;
                      }
                      try {
                        setExplaining(true);
                        await api.graphProposals.explain(proposal.id);
                        await loadProposal();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Failed to generate proposal explanation");
                      } finally {
                        setExplaining(false);
                      }
                    }}
                  >
                    {explaining ? "Generating..." : proposal.explanation_summary ? "Refresh Explanation" : "Generate Explanation"}
                  </button>
                ) : null}
              </div>
              {proposal.explanation_summary ? (
                <>
                  <div>{proposal.explanation_summary}</div>
                  <div>
                    <div className="graph-kicker">Reviewer Guidance</div>
                    <div style={{ color: "var(--muted)" }}>{proposal.reviewer_guidance}</div>
                  </div>
                  <div>
                    <div className="graph-kicker">Ambiguity Flags</div>
                    {proposal.ambiguity_flags.length === 0 ? (
                      <div style={{ color: "var(--muted)" }}>No ambiguity flags were returned.</div>
                    ) : (
                      <div className="diff-chip-list">
                        {proposal.ambiguity_flags.map((flag) => (
                          <span key={flag} className="diff-chip">
                            {flag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {proposal.explanation_generated_at ? (
                    <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      Generated {new Date(proposal.explanation_generated_at).toLocaleString()}
                    </div>
                  ) : null}
                </>
              ) : (
                <div style={{ color: "var(--muted)" }}>
                  No proposal explanation has been generated yet.
                </div>
              )}
            </section>

            <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.85rem" }}>
              <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Candidate Edges</div>
              {proposal.candidates.length === 0 ? (
                <div style={{ color: "var(--muted)" }}>No candidate edges were generated for this proposal.</div>
              ) : (
                proposal.candidates.map((candidate, index) => (
                  <div key={`${candidate.source}-${candidate.target}-${index}`} className="panel" style={{ padding: "0.9rem", display: "grid", gap: "0.4rem" }}>
                    {(() => {
                      const meta = candidateMetadata(candidate);
                      return (
                        <>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                      <strong>
                        {candidate.source} {"->"} {candidate.target}
                      </strong>
                      <div className="diff-chip-list">
                        <span className={`badge ${candidate.change_type === "add" ? "approve" : "neutral"}`}>
                          {candidate.change_type}
                        </span>
                        {meta.provenance ? <span className="diff-chip">{meta.provenance.replaceAll("_", " ")}</span> : null}
                      </div>
                    </div>
                    <div className="graph-version-meta">
                      <span>score {candidate.score.toFixed(2)}</span>
                      <span>support {candidate.support}</span>
                      <span>direction {formatPercent(candidate.direction_confidence)}</span>
                    </div>
                    <div style={{ color: "var(--muted)" }}>
                      strength {formatStrength(candidate.current_strength)} {"->"} {candidate.proposed_strength.toFixed(2)}
                    </div>
                    {(candidate.current_confidence !== null || candidate.proposed_confidence !== null) ? (
                      <div style={{ color: "var(--muted)" }}>
                        confidence {formatStrength(candidate.current_confidence)} {"->"} {formatStrength(candidate.proposed_confidence)}
                      </div>
                    ) : null}
                    <div style={{ color: "var(--muted)" }}>{candidate.rationale}</div>
                    {proposal.proposal_kind === "outcome_feedback" ? (
                      <div style={{ display: "grid", gap: "0.35rem" }}>
                        <div className="graph-kicker">Posterior Evidence</div>
                        <div className="graph-version-meta">
                          <span>
                            posterior shift{" "}
                            {meta.posteriorMeanDelta !== null ? meta.posteriorMeanDelta.toFixed(4) : "n/a"}
                          </span>
                          <span>
                            interval{" "}
                            {meta.posteriorLowerDelta !== null && meta.posteriorUpperDelta !== null
                              ? `[${meta.posteriorLowerDelta.toFixed(4)}, ${meta.posteriorUpperDelta.toFixed(4)}]`
                              : "n/a"}
                          </span>
                          <span>
                            std {meta.posteriorStdDelta !== null ? meta.posteriorStdDelta.toFixed(4) : "n/a"}
                          </span>
                          <span>
                            posterior direction{" "}
                            {formatPercent(meta.posteriorDirectionProbability ?? candidate.direction_confidence)}
                          </span>
                          <span>
                            edge support {candidate.support}
                          </span>
                        </div>
                        <div className="graph-version-meta">
                          <span>
                            sample mean {meta.sampleMeanDelta !== null ? meta.sampleMeanDelta.toFixed(4) : "n/a"}
                          </span>
                          <span>
                            sample std {meta.sampleStdDelta !== null ? meta.sampleStdDelta.toFixed(4) : "n/a"}
                          </span>
                          <span>
                            prior std {meta.priorDeltaStd !== null ? meta.priorDeltaStd.toFixed(4) : "n/a"}
                          </span>
                          <span>
                            batch {meta.observationCount ?? "n/a"}
                          </span>
                          <span>
                            adverse/non-adverse{" "}
                            {meta.adverseObservationCount !== null && meta.nonAdverseObservationCount !== null
                              ? `${meta.adverseObservationCount}/${meta.nonAdverseObservationCount}`
                              : "n/a"}
                          </span>
                        </div>
                      </div>
                    ) : null}
                    {meta.sourceAlgorithms.length > 0 ? (
                      <div className="diff-chip-list">
                        {meta.sourceAlgorithms.map((name) => (
                          <span key={name} className="diff-chip">
                            {name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {meta.familyScores ? (
                      <div className="graph-version-meta">
                        {Object.entries(meta.familyScores).map(([family, score]) => (
                          <span key={family}>
                            {family} score {score.toFixed(2)}
                          </span>
                        ))}
                        {meta.agreementBoost !== null ? <span>boost +{meta.agreementBoost.toFixed(2)}</span> : null}
                      </div>
                    ) : null}
                  </>
                      );
                    })()}
                  </div>
                ))
              )}
            </section>
          </div>

          <aside className="review-sidebar">
            <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.65rem" }}>
              <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Governance Status</div>
              <div className="review-status-grid">
                <div className="review-status-row">
                  <span>Status</span>
                  <ProposalStatusBadge status={proposal.status} />
                </div>
                <div className="review-status-row">
                  <span>Reviewed At</span>
                  <strong>{proposal.reviewed_at ? new Date(proposal.reviewed_at).toLocaleString() : "Not yet"}</strong>
                </div>
                <div className="review-status-row">
                  <span>Promoted Version</span>
                  <strong>{proposal.promoted_graph_version ?? "Not promoted"}</strong>
                </div>
              </div>
              {proposal.promoted_graph_version_id ? (
                <Link className="btn secondary" href={`/graph`}>
                  View Active Graph
                </Link>
              ) : null}
              {proposal.review_note ? (
                <div>
                  <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>Review Note</div>
                  <div>{proposal.review_note}</div>
                </div>
              ) : null}
            </section>

            {isAdmin ? (
              <ProposalResolutionPanel proposal={proposal} onResolved={loadProposal} />
            ) : null}
          </aside>
        </div>
      ) : null}

      {!proposal && !error ? <div className="panel loading-card">Loading proposal...</div> : null}
    </div>
  );
}

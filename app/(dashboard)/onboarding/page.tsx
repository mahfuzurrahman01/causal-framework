"use client";

import { type HTMLAttributes, type HTMLInputTypeAttribute, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Database,
  Filter,
  GitBranch,
  GitMerge,
  Loader2,
  Network,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

import { toast } from "sonner";

import { api } from "@/lib/api";
import { AppSelect } from "@/components/ui/AppSelect";
import { useDomains } from "@/components/domain/DomainProvider";
import type {
  DomainMetadata,
  OnboardingBundleResponse,
  OnboardingAIReviewResponse,
  OnboardingAIReviewHistoryItem,
  OnboardingAIReviewHistoryResponse,
  OnboardingAIReviewSuggestion,
  OnboardingAIReviewSuggestionGroup,
  OnboardingCanonicalFeature,
  OnboardingEngineReport,
  OnboardingFieldProfile,
  OnboardingGraphEdge,
  OnboardingGraphNode,
  OnboardingMergeDisposition,
  OnboardingObjective,
  OnboardingPipelineResponse,
  OnboardingPipelineRunRequest,
  OnboardingPromotionResponse,
  OnboardingProposalCandidate,
  OnboardingSession,
  OnboardingTargetCandidate,
  OnboardingUploadResponse,
} from "@/lib/types";

// ─── Steps ────────────────────────────────────────────────────────────────────

const STEPS = [
  { id: 1,  label: "Upload",         short: "Upload",   Icon: Upload      },
  { id: 2,  label: "Configure",      short: "Domain",   Icon: Settings2   },
  { id: 3,  label: "Template Seed",  short: "Template", Icon: GitBranch   },
  { id: 4,  label: "Proposals",      short: "Props",    Icon: Sparkles    },
  { id: 5,  label: "Compare",        short: "Compare",  Icon: Network     },
  { id: 6,  label: "Merge",          short: "Merge",    Icon: GitMerge    },
  { id: 7,  label: "Constraints",    short: "Filter",   Icon: Filter      },
  { id: 8,  label: "Stability Gate", short: "Gate",     Icon: ShieldCheck },
  { id: 9,  label: "Selected Graph", short: "Done",     Icon: CheckCircle2},
];

const DEFAULT_ENGINE_SELECTION: Required<OnboardingPipelineRunRequest> = {
  run_llm: true,
  run_pc: true,
  run_ges: true,
  run_fges: false,
  run_mmhc: false,
  run_rfci: false,
  run_gfci: false,
};

const ENGINE_REQUEST_FIELDS: Array<keyof OnboardingPipelineRunRequest> = [
  "run_llm",
  "run_pc",
  "run_ges",
  "run_fges",
  "run_mmhc",
  "run_rfci",
  "run_gfci",
];

const SESSION_LIST_RETRY_DELAYS_MS = [350, 800, 1500];
const SESSION_LIST_CACHE_TTL_MS = 60_000;
const ROUTE_READY_EVENT = "causalos:route-ready";

let onboardingSessionListCache: {
  sessions: OnboardingSession[];
  fetchedAt: number;
} | null = null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const ENGINE_META: Record<string, { short: string; label: string; description: string }> = {
  llm: {
    short: "LLM",
    label: "LLM proposal",
    description: "Semantic proposal based on the domain objective, node names, and template context.",
  },
  pc: {
    short: "PC",
    label: "PC proposal",
    description: "Constraint-based search from conditional independence structure in the training split.",
  },
  ges: {
    short: "GES",
    label: "GES proposal",
    description: "Score-based greedy equivalence search over the current tabular graph variables.",
  },
  fges: {
    short: "FGES",
    label: "FGES proposal",
    description: "Faster score-based search with candidate preselection for broader proposal coverage.",
  },
  mmhc: {
    short: "MMHC",
    label: "MMHC proposal",
    description: "Hybrid search: PC-style skeleton first, then constrained score-based hill climbing.",
  },
  rfci: {
    short: "RFCI",
    label: "RFCI proposal",
    description: "Latent-aware conservative orientation pass that only emits high-certainty directed edges.",
  },
  gfci: {
    short: "GFCI",
    label: "GFCI proposal",
    description: "Latent-aware hybrid search combining PC-style skeleton discovery with score-based refinement and conservative orientation support.",
  },
};

const THRESHOLD_OBJECTIVE_PACKS: Array<{
  key: "current_default" | "balanced_general" | "recall_priority" | "precision_guarded";
  label: string;
  description: string;
}> = [
  {
    key: "current_default",
    label: "Current Default",
    description: "Keeps the existing threshold-tuning behavior for backward-compatible comparisons.",
  },
  {
    key: "balanced_general",
    label: "Balanced General",
    description: "Optimizes for balanced accuracy, adverse-class F1, and direct accuracy for general business-risk domains.",
  },
  {
    key: "recall_priority",
    label: "Recall Priority",
    description: "Pushes recall higher and penalizes false negatives more strongly for safety or failure-sensitive domains.",
  },
  {
    key: "precision_guarded",
    label: "Precision Guarded",
    description: "Pushes precision higher and penalizes false positives more strongly for fraud, abuse, leakage, and anomaly domains.",
  },
];

const SCM_ENGINE_OPTIONS: Array<{
  key: "scm_v1" | "scm_v2";
  label: string;
  description: string;
}> = [
  {
    key: "scm_v1",
    label: "SCM v1",
    description: "Default and safest path. Use for stable onboarding runs and baseline comparisons.",
  },
  {
    key: "scm_v2",
    label: "SCM v2",
    description: "Newer engine path. Use when you explicitly want v2 graph execution semantics for this draft.",
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

function scoreColor(s: number) {
  if (s >= 0.65) return "var(--success)";
  if (s >= 0.4)  return "var(--warning)";
  return "var(--danger)";
}
function strengthColor(s: number) { return s >= 0 ? "var(--success)" : "var(--danger)"; }
function strengthLabel(s: number) { return `${s >= 0 ? "+" : ""}${s.toFixed(2)}`; }
function thresholdLabel(n: number | null) { return n === null ? "—" : n.toFixed(2); }
function engineMeta(engineKey: string) {
  return ENGINE_META[engineKey] ?? {
    short: engineKey.toUpperCase(),
    label: `${engineKey.toUpperCase()} proposal`,
    description: "Proposal engine result.",
  };
}
function thresholdObjectivePackMeta(pack: string) {
  return THRESHOLD_OBJECTIVE_PACKS.find((item) => item.key === pack) ?? THRESHOLD_OBJECTIVE_PACKS[0];
}
function scmEngineMeta(engine: string) {
  return SCM_ENGINE_OPTIONS.find((item) => item.key === engine) ?? SCM_ENGINE_OPTIONS[0];
}
function deriveEngineSelectionFromReports(
  reports: OnboardingEngineReport[] | null | undefined,
): Required<OnboardingPipelineRunRequest> {
  const next = { ...DEFAULT_ENGINE_SELECTION };
  for (const report of reports ?? []) {
    const field = `run_${report.engine_key}` as keyof OnboardingPipelineRunRequest;
    if (ENGINE_REQUEST_FIELDS.includes(field)) {
      next[field] = report.enabled;
    }
  }
  return next;
}

// ─── Step rail ────────────────────────────────────────────────────────────────

function StepRail({ current, maxReached, onGoTo }: {
  current: number;
  maxReached: number;
  onGoTo: (step: number) => void;
}) {
  return (
    <div className="ob-step-rail-outer">
      <div className="ob-step-rail">
        {STEPS.map((step, i) => {
          const done   = current > step.id;
          const active = current === step.id;
          const canNav = done && step.id <= maxReached;
          const { Icon } = step;
          return (
            <div key={step.id} style={{ display: "contents" }}>
              <div
                className={`ob-step-item${active ? " active" : ""}${done ? " done" : ""}`}
                onClick={canNav ? () => onGoTo(step.id) : undefined}
                title={canNav ? `Go back to ${step.label}` : step.label}
              >
                <div className="ob-step-circle">
                  {done ? <CheckCircle2 size={11} /> : <Icon size={11} />}
                </div>
                <span className="ob-step-label">{step.short}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`ob-step-connector${done ? " done" : ""}`} />
              )}
            </div>
          );
        })}
      </div>
      <span className="ob-step-counter">{current} / {STEPS.length}</span>
    </div>
  );
}

// ─── NavBar ───────────────────────────────────────────────────────────────────

function NavBar({ prev, next, nextLabel, onNext, onPrev, disabled, loading, loadingLabel }: {
  prev?: number;
  next?: number;
  nextLabel?: string;
  onNext?: () => void;
  onPrev?: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
}) {
  return (
    <div className="ob-nav-bar">
      {prev != null ? (
        <button type="button" className="btn secondary" onClick={onPrev}>
          Back
        </button>
      ) : <span />}
      {next != null && (
        <button
          type="button"
          className="btn"
          onClick={onNext}
          disabled={disabled || loading}
        >
          {loading && loadingLabel ? (
            <><Loader2 size={13} className="ob-spin" />{loadingLabel}</>
          ) : (
            <>{nextLabel ?? "Continue"}<ChevronRight size={13} /></>
          )}
        </button>
      )}
    </div>
  );
}

// ─── Collapsible section ──────────────────────────────────────────────────────

function CollapsibleSection({ title, children, defaultOpen = false }: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`ob-collapsible${open ? " open" : ""}`}>
      <button
        type="button"
        className="ob-section-toggle"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ob-section-label">{title}</span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>
      {open && children}
    </div>
  );
}

// ─── Data display components ──────────────────────────────────────────────────

function FieldTable({ fields }: { fields: OnboardingFieldProfile[] }) {
  return (
    <div className="ob-table-wrap ob-field-profile-table-wrap">
      <table className="ob-table ob-field-profile-table">
        <thead>
          <tr><th>Field</th><th>Type</th><th>Null%</th><th>Min</th><th>Max</th><th>Samples</th></tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.field_name}>
              <td className="ob-table-mono">{f.field_name}</td>
              <td><span className="ob-badge">{f.inferred_type}</span></td>
              <td>{pct(f.null_rate)}</td>
              <td>{f.min_value ?? "—"}</td>
              <td>{f.max_value ?? "—"}</td>
              <td className="ob-table-muted">{f.sample_values.slice(0, 3).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EdgeTable({ edges }: { edges: OnboardingGraphEdge[] }) {
  if (edges.length === 0) return <div className="ob-empty">No edges.</div>;
  return (
    <div className="ob-table-wrap">
      <table className="ob-table">
        <thead>
          <tr><th>Source</th><th></th><th>Target</th><th>Strength</th><th>Conf.</th><th>Origin</th></tr>
        </thead>
        <tbody>
          {edges.map((e, i) => (
            <tr key={i}>
              <td className="ob-table-mono">{e.source}</td>
              <td className="ob-arrow-cell">→</td>
              <td className="ob-table-mono">{e.target}</td>
              <td className="ob-strength-cell" style={{ color: strengthColor(e.strength) }}>{strengthLabel(e.strength)}</td>
              <td>{pct(e.confidence)}</td>
              <td><span className="ob-badge">{e.proposal_source}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NodePills({ nodes }: { nodes: OnboardingGraphNode[] }) {
  return (
    <div className="ob-node-pills">
      {nodes.map((n) => (
        <span
          key={n.name}
          className={`ob-badge${n.node_type === "target" ? " target" : ""}`}
          title={`${n.node_type} · ${n.node_role}`}
        >
          {n.name}
        </span>
      ))}
    </div>
  );
}

function CandidateTable({ candidates }: { candidates: OnboardingProposalCandidate[] }) {
  if (candidates.length === 0)
    return <div className="ob-empty">No edge candidates proposed.</div>;
  return (
    <div className="ob-table-wrap ob-candidate-table-wrap">
      <table className="ob-table ob-candidate-table">
        <thead>
          <tr><th>Source</th><th></th><th>Target</th><th>Strength</th><th>Dir. conf.</th><th>Score</th><th>Support</th></tr>
        </thead>
        <tbody>
          {candidates.map((c, i) => (
            <tr key={i}>
              <td className="ob-table-mono">{c.source}</td>
              <td className="ob-arrow-cell">→</td>
              <td className="ob-table-mono">{c.target}</td>
              <td className="ob-strength-cell" style={{ color: strengthColor(c.proposed_strength) }}>{strengthLabel(c.proposed_strength)}</td>
              <td>{pct(c.direction_confidence)}</td>
              <td className="ob-score-cell" style={{ color: scoreColor(c.score) }}>{c.score.toFixed(3)}</td>
              <td className="ob-table-muted">{c.support}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EngineSelectionPanel({
  selection,
  onChange,
}: {
  selection: Required<OnboardingPipelineRunRequest>;
  onChange: (next: Required<OnboardingPipelineRunRequest>) => void;
}) {
  return (
    <div className="ob-engine-panel">
      <div className="ob-section-label">Proposal engines</div>
      <div className="ob-engine-list">
        {ENGINE_REQUEST_FIELDS.map((field) => {
          const engineKey = field.replace("run_", "");
          const meta = engineMeta(engineKey);
          return (
            <label key={field} className="ob-edge-row ob-engine-row">
              <input
                type="checkbox"
                checked={selection[field]}
                onChange={(e) => onChange({ ...selection, [field]: e.target.checked })}
              />
              <div className="ob-engine-meta">
                <span className="ob-engine-short">{meta.short}</span>
                <div className="ob-table-muted ob-engine-desc">{meta.description}</div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function MergeDispositions({ dispositions }: { dispositions: OnboardingMergeDisposition[] }) {
  const accepted = dispositions.filter((d) => d.action !== "rejected");
  const rejected = dispositions.filter((d) => d.action === "rejected");
  return (
    <div className="ob-disposition-list">
      {accepted.map((d, i) => (
        <div key={i} className="ob-edge-row ob-disposition-row ob-disposition-accepted">
          <CheckCircle2 size={11} className="ob-disposition-icon-ok" />
          <span className="ob-table-mono ob-disposition-edge">{d.source} → {d.target}</span>
          <span className="ob-badge ob-disposition-status">{d.action.replace(/_/g, " ")}</span>
          <span className="ob-score-label ob-disposition-score" style={{ color: scoreColor(d.score) }}>{d.score.toFixed(3)}</span>
        </div>
      ))}
      {rejected.map((d, i) => (
        <div key={i} className="ob-edge-row ob-disposition-row ob-disposition-rejected">
          <AlertCircle size={11} className="ob-disposition-icon-muted" />
          <span className="ob-table-mono ob-disposition-edge">{d.source} → {d.target}</span>
          <span className="ob-table-muted ob-text-xs ob-disposition-reason">{d.reason}</span>
        </div>
      ))}
    </div>
  );
}

function AIReviewSuggestionList({
  review,
  loadingSuggestionId,
  onApproveSuggestion,
  onRejectSuggestion,
  onApproveGroup,
  onRejectGroup,
  approvalMode = "immediate",
  stagedSuggestionIds = new Set<string>(),
  stagedGroupIds = new Set<string>(),
  onStageSuggestion,
  onUnstageSuggestion,
  onStageGroup,
  onUnstageGroup,
}: {
  review: OnboardingAIReviewResponse;
  loadingSuggestionId: string | null;
  onApproveSuggestion: (suggestion: OnboardingAIReviewSuggestion) => void;
  onRejectSuggestion: (suggestion: OnboardingAIReviewSuggestion) => void;
  onApproveGroup: (group: OnboardingAIReviewSuggestionGroup) => void;
  onRejectGroup: (group: OnboardingAIReviewSuggestionGroup) => void;
  approvalMode?: "immediate" | "stage_structural";
  stagedSuggestionIds?: Set<string>;
  stagedGroupIds?: Set<string>;
  onStageSuggestion?: (suggestion: OnboardingAIReviewSuggestion) => void;
  onUnstageSuggestion?: (suggestion: OnboardingAIReviewSuggestion) => void;
  onStageGroup?: (group: OnboardingAIReviewSuggestionGroup) => void;
  onUnstageGroup?: (group: OnboardingAIReviewSuggestionGroup) => void;
}) {
  const groupedSuggestionIds = new Set(review.suggestion_groups.flatMap((group) => group.suggestion_ids));
  const singleSuggestions = review.suggestions.filter((suggestion) => !groupedSuggestionIds.has(suggestion.suggestion_id));
  const suggestionsById = new Map(review.suggestions.map((suggestion) => [suggestion.suggestion_id, suggestion] as const));
  const reviewCardCount = review.suggestion_groups.length + singleSuggestions.length;
  const advisoryCount = review.suggestion_groups.filter((group) => group.advisory_only).length
    + singleSuggestions.filter((suggestion) => suggestion.advisory_only).length;
  const rerunCount = review.suggestion_groups.filter((group) => group.requires_pipeline_rerun).length
    + singleSuggestions.filter((suggestion) => suggestion.requires_pipeline_rerun).length;
  const reviewSignature = `${review.review_pass}:${review.suggestion_groups.map((group) => group.group_id).join("|")}:${singleSuggestions.map((suggestion) => suggestion.suggestion_id).join("|")}:${review.notes.join("|")}`;
  const [expandedNotes, setExpandedNotes] = useState(review.notes.length > 0 && review.notes.length <= 2);
  const [expandedCardIds, setExpandedCardIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const nextExpanded = new Set<string>();
    review.suggestion_groups.forEach((group) => nextExpanded.add(group.group_id));
    if (reviewCardCount <= 4) {
      singleSuggestions.forEach((suggestion) => nextExpanded.add(suggestion.suggestion_id));
    } else {
      singleSuggestions.slice(0, 2).forEach((suggestion) => nextExpanded.add(suggestion.suggestion_id));
    }
    setExpandedCardIds(nextExpanded);
    setExpandedNotes(review.notes.length > 0 && review.notes.length <= 2);
  }, [review.notes.length, reviewCardCount, reviewSignature]);

  const toggleCard = (cardId: string) => {
    setExpandedCardIds((current) => {
      const next = new Set(current);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  };

  return (
    <div className="ob-editor-stack ob-ai-review-shell">
      <div className="ob-note ob-note-accent">
        AI review via {review.provider} · {review.model}
      </div>
      <div className="ob-ai-review-summary">
        <div className="ob-ai-review-stat">
          <span className="ob-ai-review-stat-value">{reviewCardCount}</span>
          <span className="ob-ai-review-stat-label">review items</span>
        </div>
        <div className="ob-ai-review-stat">
          <span className="ob-ai-review-stat-value">{review.suggestion_groups.length}</span>
          <span className="ob-ai-review-stat-label">change sets</span>
        </div>
        <div className="ob-ai-review-stat">
          <span className="ob-ai-review-stat-value">{advisoryCount}</span>
          <span className="ob-ai-review-stat-label">advisory</span>
        </div>
        <div className="ob-ai-review-stat">
          <span className="ob-ai-review-stat-value">{rerunCount}</span>
          <span className="ob-ai-review-stat-label">rerun required</span>
        </div>
      </div>
      {review.notes.length > 0 && (
        <div className={`ob-collapsible ob-ai-review-card${expandedNotes ? " open" : ""}`}>
          <button
            type="button"
            className="ob-section-toggle ob-ai-review-toggle"
            onClick={() => setExpandedNotes((current) => !current)}
            aria-expanded={expandedNotes}
          >
            <span className="ob-ai-review-toggle-main">
              <span className="ob-section-label">Reviewer notes</span>
              <span className="ob-ai-review-toggle-subtitle">Prompt-level guidance and backend normalization notes for this review run.</span>
            </span>
            <span className="ob-ai-review-toggle-side">
              <span className="ob-badge">{review.notes.length} note{review.notes.length === 1 ? "" : "s"}</span>
              {expandedNotes ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </button>
          {expandedNotes && (
            <div className="ob-ai-review-content">
              {review.notes.map((note, index) => (
                <div key={`${review.review_pass}-note-${index}`} className="ob-note">{note}</div>
              ))}
            </div>
          )}
        </div>
      )}
      {review.suggestions.length === 0 ? (
        <div className="ob-empty">No actionable AI suggestions were returned for this review.</div>
      ) : (
        <>
          {review.suggestion_groups.map((group) => {
            const busy = loadingSuggestionId === group.group_id;
            const staged = stagedGroupIds.has(group.group_id);
            const members = group.suggestion_ids
              .map((suggestionId) => suggestionsById.get(suggestionId))
              .filter((item): item is OnboardingAIReviewSuggestion => Boolean(item));
            const stageable = approvalMode === "stage_structural" && group.requires_pipeline_rerun && !group.advisory_only;
            const expanded = expandedCardIds.has(group.group_id);
            return (
              <div key={group.group_id} className={`ob-collapsible ob-ai-review-card${expanded ? " open" : ""}`}>
                <button
                  type="button"
                  className="ob-section-toggle ob-ai-review-toggle"
                  onClick={() => toggleCard(group.group_id)}
                  aria-expanded={expanded}
                >
                  <span className="ob-ai-review-toggle-main">
                    <span className="ob-section-label">{group.title}</span>
                    <span className="ob-ai-review-toggle-subtitle">{group.summary}</span>
                  </span>
                  <span className="ob-ai-review-toggle-side">
                    <span className={`ob-badge${group.requires_pipeline_rerun ? " target" : ""}`}>
                      change set
                    </span>
                    {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </span>
                </button>
                {expanded && (
                  <div className="ob-ai-review-content">
                    <div className="ob-table-muted">{group.rationale}</div>
                    <div className="ob-badge-row">
                      <span className="ob-badge">confidence {group.confidence.toFixed(2)}</span>
                      <span className="ob-badge">{members.length} linked edit{members.length === 1 ? "" : "s"}</span>
                      {group.advisory_only && <span className="ob-badge">advisory only</span>}
                      {group.requires_pipeline_rerun && <span className="ob-badge">rerun required</span>}
                      {staged && <span className="ob-badge ob-badge-success">staged</span>}
                    </div>
                    <div className="ob-ai-review-chip-list">
                      {members.map((member) => <span key={member.suggestion_id} className="ob-badge">{member.title}</span>)}
                    </div>
                    <div className="ob-action-row">
                      <button type="button" className="btn secondary sm" disabled={busy} onClick={() => onRejectGroup(group)}>
                        {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                        {group.advisory_only ? "Reject notes" : "Reject pack"}
                      </button>
                      {stageable ? (
                        <button
                          type="button"
                          className="btn sm"
                          disabled={busy}
                          onClick={() => staged ? onUnstageGroup?.(group) : onStageGroup?.(group)}
                        >
                          {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                          {staged ? "Unstage pack" : "Stage pack"}
                        </button>
                      ) : (
                        <button type="button" className="btn sm" disabled={busy} onClick={() => onApproveGroup(group)}>
                          {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                          {group.advisory_only ? "Approve notes" : "Approve pack"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {singleSuggestions.map((suggestion) => {
            const busy = loadingSuggestionId === suggestion.suggestion_id;
            const staged = stagedSuggestionIds.has(suggestion.suggestion_id);
            const stageable = approvalMode === "stage_structural" && suggestion.requires_pipeline_rerun && !suggestion.advisory_only;
            const expanded = expandedCardIds.has(suggestion.suggestion_id);
            return (
              <div key={suggestion.suggestion_id} className={`ob-collapsible ob-ai-review-card${expanded ? " open" : ""}`}>
                <button
                  type="button"
                  className="ob-section-toggle ob-ai-review-toggle"
                  onClick={() => toggleCard(suggestion.suggestion_id)}
                  aria-expanded={expanded}
                >
                  <span className="ob-ai-review-toggle-main">
                    <span className="ob-section-label">{suggestion.title}</span>
                    <span className="ob-ai-review-toggle-subtitle">{suggestion.summary}</span>
                  </span>
                  <span className="ob-ai-review-toggle-side">
                    <span className={`ob-badge${suggestion.requires_pipeline_rerun ? " target" : ""}`}>
                      {suggestion.suggestion_type.replace(/_/g, " ")}
                    </span>
                    {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </span>
                </button>
                {expanded && (
                  <div className="ob-ai-review-content">
                    <div className="ob-table-muted">{suggestion.rationale}</div>
                    <div className="ob-badge-row">
                      <span className="ob-badge">confidence {suggestion.confidence.toFixed(2)}</span>
                      <span className="ob-badge">{suggestion.severity}</span>
                      {suggestion.advisory_only && <span className="ob-badge">advisory only</span>}
                      {suggestion.requires_pipeline_rerun && <span className="ob-badge">rerun required</span>}
                      {staged && <span className="ob-badge ob-badge-success">staged</span>}
                    </div>
                    {suggestion.evidence_refs.length > 0 && (
                      <div className="ob-ai-review-chip-list">
                        {suggestion.evidence_refs.map((evidenceRef) => <span key={evidenceRef} className="ob-badge">{evidenceRef}</span>)}
                      </div>
                    )}
                    <div className="ob-action-row">
                      <button type="button" className="btn secondary sm" disabled={busy} onClick={() => onRejectSuggestion(suggestion)}>
                        {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                        {suggestion.advisory_only ? "Reject note" : "Reject"}
                      </button>
                      {stageable ? (
                        <button
                          type="button"
                          className="btn sm"
                          disabled={busy}
                          onClick={() => staged ? onUnstageSuggestion?.(suggestion) : onStageSuggestion?.(suggestion)}
                        >
                          {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                          {staged ? "Unstage" : "Stage"}
                        </button>
                      ) : (
                        <button type="button" className="btn sm" disabled={busy} onClick={() => onApproveSuggestion(suggestion)}>
                          {busy ? <Loader2 size={11} className="ob-spin" /> : null}
                          {suggestion.advisory_only ? "Approve note" : "Approve"}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

function AIReviewActivityPanel({
  history,
  loading,
  error,
  restoreLoading,
  onRestoreLast,
}: {
  history: OnboardingAIReviewHistoryResponse;
  loading: boolean;
  error: string | null;
  restoreLoading: boolean;
  onRestoreLast: () => void;
}) {
  const latestEvent = history.items[0] ?? null;
  const latestRestorable = history.items.find((item) => item.applied && item.event_kind !== "restore") ?? null;
  const eventTitleById = new Map(history.items.map((item) => [item.id, item.display_title] as const));
  const latestRestoreSourceTitle = latestEvent?.event_kind === "restore" && latestEvent.restored_from_event_id !== null
    ? eventTitleById.get(latestEvent.restored_from_event_id) ?? null
    : null;
  const canRestore = Boolean(latestRestorable) && latestEvent?.event_kind !== "restore";
  const historySignature = history.items.map((item) => `${item.id}:${item.decision}:${item.applied}`).join("|");
  const [expandedEventIds, setExpandedEventIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    setExpandedEventIds(new Set(history.items.slice(0, 2).map((item) => item.id)));
  }, [historySignature]);

  const toggleEvent = (eventId: number) => {
    setExpandedEventIds((current) => {
      const next = new Set(current);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  };

  const formatTimestamp = (raw: string) => {
    const value = new Date(raw);
    if (Number.isNaN(value.getTime())) return raw;
    return value.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <CollapsibleSection title={`AI Review Activity${history.items.length > 0 ? ` (${history.items.length})` : ""}`} defaultOpen={history.items.length > 0}>
      <div className="ob-editor-stack ob-ai-history-shell">
        {loading ? (
          <div className="ob-note">Loading AI review activity…</div>
        ) : error ? (
          <div className="ob-note ob-note-warning">{error}</div>
        ) : history.items.length === 0 ? (
          <div className="ob-empty">No AI review decisions have been recorded for this session yet.</div>
        ) : (
          <>
            <div className="ob-note ob-note-accent">
              {latestEvent?.event_kind === "restore"
                ? latestRestoreSourceTitle
                  ? `Current draft is already restored to the version from before "${latestRestoreSourceTitle}".`
                  : "Current draft is already restored to the previous AI-applied version."
                : latestRestorable
                  ? `Undo last AI change will restore the draft to the version from before "${latestRestorable.display_title}".`
                  : "No undoable AI-applied draft change is currently available."}
            </div>
            <div className="ob-action-row">
              <button type="button" className="btn secondary sm" disabled={!canRestore || restoreLoading || loading} onClick={onRestoreLast}>
                {restoreLoading ? <Loader2 size={11} className="ob-spin" /> : null}
                Undo last AI change
              </button>
            </div>
            <CollapsibleSection title={`View detailed AI review history (${history.items.length})`} defaultOpen={false}>
              <div className="ob-editor-stack">
                {history.items.map((item) => {
                  const expanded = expandedEventIds.has(item.id);
                  const actor = item.created_by_email ?? "unknown reviewer";
                  const subtitle = `${item.review_pass === "template_seed" ? "Template review" : "Final review"} · ${actor} · ${formatTimestamp(item.created_at)}`;
                  const restoreSourceTitle = item.event_kind === "restore" && item.restored_from_event_id !== null
                    ? eventTitleById.get(item.restored_from_event_id) ?? null
                    : null;
                  return (
                    <div key={item.id} className={`ob-collapsible ob-ai-review-card${expanded ? " open" : ""}`}>
                      <button
                        type="button"
                        className="ob-section-toggle ob-ai-review-toggle"
                        onClick={() => toggleEvent(item.id)}
                        aria-expanded={expanded}
                      >
                        <span className="ob-ai-review-toggle-main">
                          <span className="ob-section-label">{item.display_title}</span>
                          <span className="ob-ai-review-toggle-subtitle">{subtitle}</span>
                        </span>
                        <span className="ob-ai-review-toggle-side">
                          <span className="ob-badge">{item.event_kind === "restore" ? "undo" : item.applied ? "applied" : "recorded"}</span>
                          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </span>
                      </button>
                      {expanded && (
                        <div className="ob-ai-review-content">
                          {item.display_summary && <div className="ob-table-muted">{item.display_summary}</div>}
                          <div className="ob-badge-row">
                            <span className="ob-badge">{item.decision}</span>
                            {item.advisory_only && <span className="ob-badge">advisory</span>}
                            {item.requires_pipeline_rerun && <span className="ob-badge">rerun required</span>}
                            {item.event_kind === "restore" && item.restored_from_event_id !== null && restoreSourceTitle && (
                              <span className="ob-badge">restored before {restoreSourceTitle}</span>
                            )}
                          </div>
                          {item.decision_note && item.decision_note !== item.display_summary && (
                            <div className="ob-note">{item.decision_note}</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CollapsibleSection>
          </>
        )}
      </div>
    </CollapsibleSection>
  );
}

// ─── Editor sub-components ────────────────────────────────────────────────────

function EditorTextInput({
  value,
  onCommit,
  className,
  placeholder,
  type = "text",
  inputMode,
  step,
  min,
  max,
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  placeholder?: string;
  type?: HTMLInputTypeAttribute;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  step?: string;
  min?: string;
  max?: string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = useCallback(() => {
    if (draft !== value) onCommit(draft);
  }, [draft, onCommit, value]);

  return (
    <input
      type={type}
      value={draft}
      className={className}
      placeholder={placeholder}
      inputMode={inputMode}
      step={step}
      min={min}
      max={max}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
          (event.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function MappingEditor({ mappings, onChange }: {
  mappings: OnboardingBundleResponse["bundle"]["field_mappings"];
  onChange: (next: OnboardingBundleResponse["bundle"]["field_mappings"]) => void;
}) {
  const parseOptionalNumber = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = parseFloat(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  };

  return (
    <div className="ob-table-wrap ob-mapping-table-wrap">
      <table className="ob-table ob-mapping-table">
        <thead>
          <tr>
            <th>Source field</th>
            <th>Role</th>
            <th>Canonical name</th>
            <th>Runtime</th>
            <th title="Whether this variable appears in counterfactuals and action guidance">Actionable</th>
            <th title="Comma-separated specific values to test (e.g. 1,2,3,5). Leave blank for auto.">Intervention values</th>
            <th title="Lower bound for runtime intervention search. Leave blank for inferred default.">Min</th>
            <th title="Upper bound for runtime intervention search. Leave blank for inferred default.">Max</th>
            <th title="Preferred relative change budget before action guidance starts penalizing larger moves.">Recommended Δ</th>
            <th title="Hard relative change limit for runtime intervention search.">Max Δ</th>
          </tr>
        </thead>
        <tbody>
          {mappings.map((m, i) => {
            const isInput = m.role === "input";
            const actionable = m.actionable !== false;
            return (
              <tr key={`${m.source_field}-${i}`}>
                <td className="ob-table-mono">{m.source_field}</td>
                <td>
                  <AppSelect
                    value={m.role}
                    onChange={(next) => { const n = structuredClone(mappings); n[i].role = next; onChange(n); }}
                    options={[
                      { value: "input", label: "input" },
                      { value: "target", label: "target" },
                      { value: "metadata", label: "metadata" },
                      { value: "ignore", label: "ignore" },
                    ]}
                  />
                </td>
                <td>
                  <EditorTextInput
                    value={m.canonical_name ?? ""}
                    onCommit={(next) => {
                      const n = structuredClone(mappings);
                      n[i].canonical_name = next || null;
                      onChange(n);
                    }}
                  />
                </td>
                <td className="ob-td-center">
                  <input type="checkbox" checked={m.include_in_runtime_context} onChange={(e) => { const n = structuredClone(mappings); n[i].include_in_runtime_context = e.target.checked; onChange(n); }} />
                </td>
                <td className="ob-td-center">
                  {isInput ? (
                    <input
                      type="checkbox"
                      checked={actionable}
                      title={actionable ? "Included in counterfactuals & action guidance" : "Excluded — context only"}
                      onChange={(e) => { const n = structuredClone(mappings); n[i].actionable = e.target.checked; onChange(n); }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
                <td>
                  {isInput && actionable ? (
                    <EditorTextInput
                      placeholder="e.g. 1, 2, 5, 10"
                      value={(m.intervention_candidates ?? []).join(", ")}
                      className="ob-intervention-input"
                      onCommit={(raw) => {
                        const n = structuredClone(mappings);
                        const parsed = raw.split(",").map((s) => parseFloat(s.trim())).filter((v) => !isNaN(v));
                        n[i].intervention_candidates = parsed.length > 0 ? parsed : null;
                        onChange(n);
                      }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
                <td>
                  {isInput && actionable ? (
                    <EditorTextInput
                      value={m.intervention_min_value === null ? "" : String(m.intervention_min_value ?? "")}
                      className="ob-intervention-number-input"
                      type="number"
                      step="any"
                      placeholder="auto"
                      inputMode="decimal"
                      onCommit={(next) => {
                        const n = structuredClone(mappings);
                        n[i].intervention_min_value = parseOptionalNumber(next);
                        onChange(n);
                      }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
                <td>
                  {isInput && actionable ? (
                    <EditorTextInput
                      value={m.intervention_max_value === null ? "" : String(m.intervention_max_value ?? "")}
                      className="ob-intervention-number-input"
                      type="number"
                      step="any"
                      placeholder="auto"
                      inputMode="decimal"
                      onCommit={(next) => {
                        const n = structuredClone(mappings);
                        n[i].intervention_max_value = parseOptionalNumber(next);
                        onChange(n);
                      }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
                <td>
                  {isInput && actionable ? (
                    <EditorTextInput
                      value={m.max_recommended_relative_change === null ? "" : String(m.max_recommended_relative_change ?? "")}
                      className="ob-intervention-number-input"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="auto"
                      inputMode="decimal"
                      onCommit={(next) => {
                        const n = structuredClone(mappings);
                        n[i].max_recommended_relative_change = parseOptionalNumber(next);
                        onChange(n);
                      }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
                <td>
                  {isInput && actionable ? (
                    <EditorTextInput
                      value={m.max_allowed_relative_change === null ? "" : String(m.max_allowed_relative_change ?? "")}
                      className="ob-intervention-number-input"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="auto"
                      inputMode="decimal"
                      onCommit={(next) => {
                        const n = structuredClone(mappings);
                        n[i].max_allowed_relative_change = parseOptionalNumber(next);
                        onChange(n);
                      }}
                    />
                  ) : <span className="table-muted">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function FeatureEditor({ features, onChange }: {
  features: OnboardingCanonicalFeature[];
  onChange: (next: OnboardingCanonicalFeature[]) => void;
}) {
  return (
    <div className="ob-editor-stack">
      <div className="ob-table-wrap">
        <table className="ob-table">
          <thead><tr><th>Name</th><th>Type</th><th>Sources</th><th>Expression</th><th></th></tr></thead>
          <tbody>
            {features.map((f, i) => (
              <tr key={i}>
                <td>
                  <EditorTextInput
                    value={f.name}
                    onCommit={(next) => { const n = structuredClone(features); n[i].name = next; onChange(n); }}
                  />
                </td>
                <td>
                  <AppSelect
                    value={f.data_type}
                    onChange={(next) => { const n = structuredClone(features); n[i].data_type = next; onChange(n); }}
                    options={[
                      { value: "number", label: "number" },
                      { value: "boolean", label: "boolean" },
                      { value: "categorical", label: "categorical" },
                    ]}
                  />
                </td>
                <td>
                  <EditorTextInput
                    value={f.source_fields.join(", ")}
                    onCommit={(next) => {
                      const n = structuredClone(features);
                      n[i].source_fields = next.split(",").map((s) => s.trim()).filter(Boolean);
                      onChange(n);
                    }}
                  />
                </td>
                <td>
                  <EditorTextInput
                    value={f.expression ?? ""}
                    onCommit={(next) => { const n = structuredClone(features); n[i].expression = next || null; onChange(n); }}
                  />
                </td>
                <td><button type="button" className="btn secondary sm" onClick={() => onChange(features.filter((_, j) => j !== i))}><Trash2 size={11} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <button type="button" className="btn secondary sm" onClick={() => onChange([...features, { name: "", display_label: null, data_type: "number", source_fields: [], expression: null, description: null, required: false, min_value: null, max_value: null }])}>
          <Plus size={12} />Add feature
        </button>
      </div>
    </div>
  );
}

function NodeEditor({ nodes, onChange }: {
  nodes: OnboardingGraphNode[];
  onChange: (next: OnboardingGraphNode[]) => void;
}) {
  return (
    <div className="ob-editor-stack">
      <div className="ob-table-wrap">
        <table className="ob-table">
          <thead><tr><th>Name</th><th>Type</th><th>Role</th><th></th></tr></thead>
          <tbody>
            {nodes.map((node, i) => (
              <tr key={i}>
                <td>
                  <EditorTextInput
                    value={node.name}
                    onCommit={(next) => { const n = structuredClone(nodes); n[i].name = next; onChange(n); }}
                  />
                </td>
                <td>
                  <AppSelect
                    value={node.node_type}
                    onChange={(next) => { const n = structuredClone(nodes); n[i].node_type = next; onChange(n); }}
                    options={[
                      { value: "observed", label: "observed" },
                      { value: "derived", label: "derived" },
                      { value: "latent", label: "latent" },
                      { value: "target", label: "target" },
                    ]}
                  />
                </td>
                <td>
                  <AppSelect
                    value={node.node_role}
                    onChange={(next) => { const n = structuredClone(nodes); n[i].node_role = next; onChange(n); }}
                    options={[
                      { value: "baseline", label: "baseline" },
                      { value: "behavior", label: "behavior" },
                      { value: "state", label: "state" },
                      { value: "derived", label: "derived" },
                      { value: "latent", label: "latent" },
                      { value: "target", label: "target" },
                      { value: "generic", label: "generic" },
                    ]}
                  />
                </td>
                <td><button type="button" className="btn secondary sm" onClick={() => onChange(nodes.filter((_, j) => j !== i))}><Trash2 size={11} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <button type="button" className="btn secondary sm" onClick={() => onChange([...nodes, { name: "", node_type: "latent", node_role: "latent", unit: null, domain_min: 0, domain_max: 1, source_fields: [], description: null }])}>
          <Plus size={12} />Add node
        </button>
      </div>
    </div>
  );
}

function EdgeEditor({ edges, onChange }: {
  edges: OnboardingGraphEdge[];
  onChange: (next: OnboardingGraphEdge[]) => void;
}) {
  return (
    <div className="ob-editor-stack">
      <div className="ob-table-wrap">
        <table className="ob-table">
          <thead><tr><th>Source</th><th>Target</th><th>Strength</th><th>Conf.</th><th></th></tr></thead>
          <tbody>
            {edges.map((e, i) => (
              <tr key={i}>
                <td>
                  <EditorTextInput
                    value={e.source}
                    onCommit={(next) => { const n = structuredClone(edges); n[i].source = next; onChange(n); }}
                  />
                </td>
                <td>
                  <EditorTextInput
                    value={e.target}
                    onCommit={(next) => { const n = structuredClone(edges); n[i].target = next; onChange(n); }}
                  />
                </td>
                <td>
                  <EditorTextInput
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="-1"
                    max="1"
                    value={String(e.strength)}
                    onCommit={(next) => {
                      const parsed = Number(next);
                      if (!Number.isFinite(parsed)) return;
                      const n = structuredClone(edges);
                      n[i].strength = parsed;
                      onChange(n);
                    }}
                  />
                </td>
                <td>
                  <EditorTextInput
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    max="1"
                    value={String(e.confidence)}
                    onCommit={(next) => {
                      const parsed = Number(next);
                      if (!Number.isFinite(parsed)) return;
                      const n = structuredClone(edges);
                      n[i].confidence = parsed;
                      onChange(n);
                    }}
                  />
                </td>
                <td><button type="button" className="btn secondary sm" onClick={() => onChange(edges.filter((_, j) => j !== i))}><Trash2 size={11} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <button type="button" className="btn secondary sm" onClick={() => onChange([...edges, { source: "", target: "", strength: 0.3, confidence: 0.6, rationale: null, proposal_source: "manual" }])}>
          <Plus size={12} />Add edge
        </button>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const handoffSessionId = searchParams.get("session_id");
  const { domains, loading: domainsLoading, refreshDomains } = useDomains();
  const [step,         setStep]         = useState(1);
  const [maxReached,   setMaxReached]   = useState(1);
  const [sessionId,    setSessionId]    = useState<string | null>(null);
  const [existingSessions, setExistingSessions] = useState<OnboardingSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [upload,       setUpload]       = useState<OnboardingUploadResponse | null>(null);
  const [bundle,       setBundle]       = useState<OnboardingBundleResponse | null>(null);
  const [pipeline,     setPipeline]     = useState<OnboardingPipelineResponse | null>(null);
  const [promotion,    setPromotion]    = useState<OnboardingPromotionResponse | null>(null);
  const [loading,      setLoading]      = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("");
  const [error,        setError]        = useState<string | null>(null);
  const [savingBundle, setSavingBundle] = useState(false);
  const [templateReview, setTemplateReview] = useState<OnboardingAIReviewResponse | null>(null);
  const [finalReview, setFinalReview] = useState<OnboardingAIReviewResponse | null>(null);
  const [aiReviewLoading, setAIReviewLoading] = useState<"template_seed" | "selected_graph" | null>(null);
  const [aiDecisionLoadingId, setAIDecisionLoadingId] = useState<string | null>(null);
  const [aiReviewHistory, setAIReviewHistory] = useState<OnboardingAIReviewHistoryResponse>({ items: [] });
  const [aiReviewHistoryLoading, setAIReviewHistoryLoading] = useState(false);
  const [aiReviewHistoryError, setAIReviewHistoryError] = useState<string | null>(null);
  const [aiRestoreLoading, setAIRestoreLoading] = useState(false);
  const [stagedFinalSuggestionIds, setStagedFinalSuggestionIds] = useState<string[]>([]);
  const [stagedFinalGroupIds, setStagedFinalGroupIds] = useState<string[]>([]);
  const [importHoldout, setImportHoldout] = useState(true);
  const [promotionAction, setPromotionAction] = useState<"create" | "replace" | null>(null);
  const [engineSelection, setEngineSelection] = useState<Required<OnboardingPipelineRunRequest>>(DEFAULT_ENGINE_SELECTION);
  const [proposalTabKey, setProposalTabKey] = useState<string>("llm");
  const fileRef = useRef<HTMLInputElement>(null);
  const autoResumeRef = useRef<string | null>(null);

  // Domain form
  const [domainKey,      setDomainKey]      = useState("");
  const [domainLabel,    setDomainLabel]    = useState("");
  const [objectiveType,  setObjectiveType]  = useState<OnboardingObjective["objective_type"]>("approve_deny");
  const [decisionMode,   setDecisionMode]   = useState<"triage" | "binary">("triage");
  const [targetColumn,   setTargetColumn]   = useState("");
  const [adverseLabels,  setAdverseLabels]  = useState("");
  const [positiveLabels, setPositiveLabels] = useState("");
  const [bizDesc,        setBizDesc]        = useState("");

  const refreshSessions = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force === true;
    const cached = onboardingSessionListCache;
    const hasFreshCache = !force && cached !== null && Date.now() - cached.fetchedAt < SESSION_LIST_CACHE_TTL_MS;
    const canKeepCache = !force && cached !== null;

    if (hasFreshCache) {
      setExistingSessions(cached.sessions);
      setSessionsLoading(false);
      setSessionsError(null);
      return;
    }

    if (canKeepCache) {
      setExistingSessions(cached.sessions);
      setSessionsLoading(false);
      setSessionsError(null);
    } else {
      setSessionsLoading(true);
    }
    setSessionsError(null);
    let lastError: unknown = null;
    try {
      for (let attempt = 0; attempt <= SESSION_LIST_RETRY_DELAYS_MS.length; attempt += 1) {
        try {
          const result = await api.onboarding.listSessions();
          lastError = null;
          onboardingSessionListCache = {
            sessions: result.sessions,
            fetchedAt: Date.now(),
          };
          setExistingSessions(result.sessions);
          return;
        } catch (e) {
          lastError = e;
          if (attempt < SESSION_LIST_RETRY_DELAYS_MS.length) {
            await sleep(SESSION_LIST_RETRY_DELAYS_MS[attempt]);
            continue;
          }
        }
      }
    } finally {
      if (lastError !== null) {
        if (!canKeepCache) {
          setExistingSessions([]);
          setSessionsError(lastError instanceof Error ? lastError.message : "Failed to load saved sessions");
        }
      }
      setSessionsLoading(false);
    }
  }, []);

  const refreshAIReviewHistory = useCallback(async (targetSessionId?: string | null) => {
    const activeSessionId = targetSessionId ?? sessionId;
    if (!activeSessionId) {
      setAIReviewHistory({ items: [] });
      setAIReviewHistoryError(null);
      return;
    }
    setAIReviewHistoryLoading(true);
    setAIReviewHistoryError(null);
    try {
      const result = await api.onboarding.getAIReviewHistory(activeSessionId);
      setAIReviewHistory(result);
    } catch (e) {
      setAIReviewHistory({ items: [] });
      setAIReviewHistoryError(e instanceof Error ? e.message : "Failed to load AI review activity");
    } finally {
      setAIReviewHistoryLoading(false);
    }
  }, [sessionId]);

  const normalizedDomainKey = domainKey.trim().replace(/\s+/g, "_").toLowerCase();
  const hasAIReviewActivity = aiReviewHistoryLoading || aiReviewHistoryError !== null || aiReviewHistory.items.length > 0;
  const promotedDomains = domains.filter((item) => item.is_promoted);
  const existingPromotedDomain = normalizedDomainKey
    ? promotedDomains.find((item) => item.key === normalizedDomainKey) ?? null
    : null;

  function goToStep(s: number) {
    setStep(s);
    setMaxReached((prev) => Math.max(prev, s));
    setError(null);
  }

  const err = useCallback((msg: string) => {
    setError(msg);
    setLoading(false);
    setLoadingLabel("");
    setSavingBundle(false);
  }, []);

  const mutateBundleDraft = useCallback((mutator: (draft: NonNullable<OnboardingBundleResponse["bundle"]>) => void) => {
    setBundle((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      mutator(next.bundle);
      return next;
    });
  }, []);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionsLoading) return;
    window.dispatchEvent(new Event(ROUTE_READY_EVENT));
  }, [sessionsLoading]);

  useEffect(() => {
    if (!pipeline) return;
    setEngineSelection(deriveEngineSelectionFromReports(pipeline.engine_reports));
    if (pipeline.proposal_engines.length > 0) {
      setProposalTabKey((current) => (
        pipeline.proposal_engines.some((engine) => engine.engine_key === current)
          ? current
          : pipeline.proposal_engines[0].engine_key
      ));
    }
  }, [pipeline]);

  // ── Step 1: Upload ────────────────────────────────────────────────────────

  async function handleUpload(file: File) {
    setError(null);
    setLoading(true);
    setLoadingLabel("Creating session…");
    try {
      if (sessionId) {
        await api.onboarding.deleteSession(sessionId).catch(() => undefined);
      }
      const sess = await api.onboarding.createSession();
      setSessionId(sess.session_id);
      setAIReviewHistory({ items: [] });
      setAIReviewHistoryError(null);
      setLoadingLabel("Profiling schema…");
      const up = await api.onboarding.uploadCsv(sess.session_id, file);
      setUpload(up);
      setPromotion(null);
      setEngineSelection(DEFAULT_ENGINE_SELECTION);
      setProposalTabKey("llm");
      if (up.target_candidates.length > 0) setTargetColumn(up.target_candidates[0].field_name);
      toast.success("Dataset profiled", {
        description: `${up.row_count.toLocaleString()} rows · ${up.column_count} columns ready for configuration.`,
      });
      goToStep(2);
      await refreshSessions({ force: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      toast.error("Upload failed", { description: msg });
      err(msg);
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  // ── Step 2: Generate bundle ───────────────────────────────────────────────

  async function handleGenerateBundle() {
    if (!sessionId) return;
    if (!domainKey.trim() || !domainLabel.trim()) return err("Domain key and label are required");
    setError(null);
    setLoading(true);
    setLoadingLabel("Building domain bundle…");
    try {
      const result = await api.onboarding.generateBundle(sessionId, {
        domain_key: normalizedDomainKey,
        domain_label: domainLabel.trim(),
        objective: {
          objective_type: objectiveType,
          objective_label: domainLabel.trim(),
          target_column: targetColumn.trim() || null,
          adverse_labels: adverseLabels.split(",").map((s) => s.trim()).filter(Boolean),
          positive_labels: positiveLabels.split(",").map((s) => s.trim()).filter(Boolean),
          decision_mode: objectiveType === "approve_deny" ? decisionMode : "triage",
          business_description: bizDesc.trim() || null,
        },
      });
      setBundle(result);
      setPromotion(null);
      setTemplateReview(null);
      setFinalReview(null);
      setPromotionAction(null);
      setAIReviewHistory({ items: [] });
      setAIReviewHistoryError(null);
      toast.success("Domain bundle generated", {
        description: `${result.bundle.graph_seed.nodes.length} nodes · ${result.bundle.graph_seed.edges.length} edges in template seed.`,
      });
      goToStep(3);
      await refreshSessions({ force: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Bundle generation failed";
      toast.error("Bundle generation failed", { description: msg });
      err(msg);
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  async function handleSaveBundleEdits() {
    if (!sessionId || !bundle) return;
    setError(null);
    setSavingBundle(true);
    try {
      const result = await api.onboarding.updateBundle(sessionId, {
        session_state_hash: bundle.session_state_hash,
        field_mappings: bundle.bundle.field_mappings,
        canonical_features: bundle.bundle.canonical_features,
        graph_nodes: bundle.bundle.graph_seed.nodes,
        graph_edges: bundle.bundle.graph_seed.edges,
        thresholds: bundle.bundle.graph_seed.thresholds,
        graph_engine: bundle.bundle.graph_seed.scm_engine ?? "scm_v1",
      });
      setBundle(result);
      setPipeline(null);
      setTemplateReview(null);
      setFinalReview(null);
      toast.success("Bundle edits saved");
      await refreshSessions({ force: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Save failed";
      toast.error("Save failed", { description: msg });
      err(msg);
    } finally {
      setSavingBundle(false);
    }
  }

  async function handleSuggestTemplateReview() {
    if (!sessionId) return;
    setError(null);
    setAIReviewLoading("template_seed");
    try {
      const result = await api.onboarding.suggestTemplate(sessionId);
      setTemplateReview(result);
      toast.success("AI template review ready", {
        description: `${result.suggestions.length} suggestion${result.suggestions.length !== 1 ? "s" : ""} returned.`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "AI template review failed";
      toast.error("AI template review failed", { description: msg });
      err(msg);
    } finally {
      setAIReviewLoading(null);
    }
  }

  async function handleSuggestFinalReview() {
    if (!sessionId) return;
    setError(null);
    setAIReviewLoading("selected_graph");
    try {
      const result = await api.onboarding.suggestImprovements(sessionId);
      setFinalReview(result);
      setStagedFinalSuggestionIds([]);
      setStagedFinalGroupIds([]);
      toast.success("AI final-graph review ready", {
        description: `${result.suggestions.length} suggestion${result.suggestions.length !== 1 ? "s" : ""} returned.`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "AI final-graph review failed";
      toast.error("AI final-graph review failed", { description: msg });
      err(msg);
    } finally {
      setAIReviewLoading(null);
    }
  }

  function stageFinalSuggestion(suggestion: OnboardingAIReviewSuggestion) {
    setStagedFinalSuggestionIds((prev) => (prev.includes(suggestion.suggestion_id) ? prev : [...prev, suggestion.suggestion_id]));
  }

  function unstageFinalSuggestion(suggestion: OnboardingAIReviewSuggestion) {
    setStagedFinalSuggestionIds((prev) => prev.filter((item) => item !== suggestion.suggestion_id));
  }

  function stageFinalGroup(group: OnboardingAIReviewSuggestionGroup) {
    setStagedFinalGroupIds((prev) => (prev.includes(group.group_id) ? prev : [...prev, group.group_id]));
  }

  function unstageFinalGroup(group: OnboardingAIReviewSuggestionGroup) {
    setStagedFinalGroupIds((prev) => prev.filter((item) => item !== group.group_id));
  }

  async function handleApplyStagedFinalReview() {
    if (!finalReview) return;
    const stagedIds = new Set<string>(stagedFinalSuggestionIds);
    for (const group of finalReview.suggestion_groups) {
      if (!stagedFinalGroupIds.includes(group.group_id)) continue;
      for (const suggestionId of group.suggestion_ids) stagedIds.add(suggestionId);
    }
    const groupedSuggestions = finalReview.suggestions.filter((item) => stagedIds.has(item.suggestion_id));
    if (groupedSuggestions.length === 0) return;
    const syntheticGroup: OnboardingAIReviewSuggestionGroup = {
      group_id: `${finalReview.review_pass}-staged-batch`,
      review_pass: finalReview.review_pass,
      title: `Apply ${groupedSuggestions.length} staged final-graph change${groupedSuggestions.length === 1 ? "" : "s"}`,
      summary: "Apply the staged final-graph structural changes together, then rerun the pipeline once.",
      rationale: "These structural edits were staged from the same selected-graph review and should be applied before the next rerun.",
      confidence: Number(
        (groupedSuggestions.reduce((sum, item) => sum + item.confidence, 0) / groupedSuggestions.length).toFixed(4),
      ),
      advisory_only: false,
      requires_pipeline_rerun: true,
      suggestion_ids: groupedSuggestions.map((item) => item.suggestion_id),
    };
    await handleAIReviewDecision(finalReview, { kind: "group", group: syntheticGroup }, "approved");
  }

  async function handleRestoreLastAIVersion() {
    if (!sessionId) return;
    const latestRestorable = aiReviewHistory.items.find((item) => item.applied && item.event_kind !== "restore") ?? null;
    const ok = window.confirm(
      latestRestorable
        ? `Restore the draft to the version from before "${latestRestorable.display_title}"? This clears the current pipeline result and takes you back to the template stage for a rerun.`
        : "Restore the previous AI-applied onboarding draft? This clears the current pipeline result and takes you back to the template stage for a rerun.",
    );
    if (!ok) return;
    setError(null);
    setAIRestoreLoading(true);
    try {
      if (!bundle) {
        throw new Error("Load the current draft before restoring an AI-applied version.");
      }
      const result = await api.onboarding.restoreLastAIVersion(sessionId, {
        session_state_hash: bundle.session_state_hash,
      });
      setBundle({
        session_id: sessionId,
        bundle: result.bundle,
        validation: result.validation,
        session_state_hash: result.session_state_hash,
      });
      setPipeline(null);
      setTemplateReview(null);
      setFinalReview(null);
      setPromotion(null);
      setPromotionAction(null);
      setStagedFinalSuggestionIds([]);
      setStagedFinalGroupIds([]);
      setStep(3);
      setMaxReached(3);
      await refreshAIReviewHistory(sessionId);
      toast.success("Previous AI version restored", {
        description: latestRestorable
          ? `Restored the draft to the version from before "${latestRestorable.display_title}". Rerun the pipeline when ready.`
          : "Pipeline was cleared. Review the restored template and rerun the pipeline when ready.",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to restore previous AI version";
      toast.error("Restore failed", { description: msg });
      err(msg);
    } finally {
      setAIRestoreLoading(false);
    }
  }

  async function handleAIReviewDecision(
    review: OnboardingAIReviewResponse,
    payload:
      | { kind: "single"; suggestion: OnboardingAIReviewSuggestion }
      | { kind: "group"; group: OnboardingAIReviewSuggestionGroup },
    decision: "approved" | "rejected",
  ) {
    if (!sessionId) return;
    setError(null);
    const loadingId = payload.kind === "group" ? payload.group.group_id : payload.suggestion.suggestion_id;
    setAIDecisionLoadingId(loadingId);
    const suggestion = payload.kind === "single" ? payload.suggestion : null;
    const suggestionGroup = payload.kind === "group" ? payload.group : null;
    const advisoryOnly = suggestionGroup ? suggestionGroup.advisory_only : suggestion?.advisory_only ?? false;
    const groupedSuggestions = payload.kind === "group"
      ? review.suggestions.filter((item) => payload.group.suggestion_ids.includes(item.suggestion_id))
      : [];
    try {
      const result = await api.onboarding.decideAIReview(sessionId, {
        review_pass: review.review_pass,
        session_state_hash: review.session_state_hash,
        decision,
        suggestion,
        suggestion_group: suggestionGroup,
        grouped_suggestions: groupedSuggestions,
      });
      void refreshAIReviewHistory(sessionId);

      if (review.review_pass === "template_seed") {
        if (result.bundle && result.validation) {
          setBundle({
            session_id: sessionId,
            bundle: result.bundle,
            validation: result.validation,
            session_state_hash: result.session_state_hash,
          });
        }
        setTemplateReview((prev) => {
          if (!prev) return prev;
          const removedIds = new Set(
            result.applied_suggestion_ids.length > 0
              ? result.applied_suggestion_ids
              : suggestionGroup?.suggestion_ids ?? (suggestion ? [suggestion.suggestion_id] : []),
          );
          const remaining = prev.suggestions.filter((item) => !removedIds.has(item.suggestion_id));
          const nextNotes = result.applied
            ? [
                "Template updated. Remaining suggestions are still available against the refreshed draft state.",
                "If later suggestions start feeling off after several edits, rerun AI review to refresh the guidance.",
                ...prev.notes.filter(
                  (note) =>
                    note !== "Template updated. Remaining suggestions are still available against the refreshed draft state." &&
                    note !== "If later suggestions start feeling off after several edits, rerun AI review to refresh the guidance.",
                ),
              ]
            : prev.notes;
          return {
            ...prev,
            session_state_hash: result.session_state_hash,
            notes: nextNotes,
            suggestions: remaining,
            suggestion_groups: prev.suggestion_groups.filter((group) => group.group_id !== suggestionGroup?.group_id),
          };
        });
      } else {
        if (result.bundle_updated && result.bundle && result.validation) {
          setBundle({
            session_id: sessionId,
            bundle: result.bundle,
            validation: result.validation,
            session_state_hash: result.session_state_hash,
          });
        }
        if (result.pipeline_cleared) {
          setPipeline(null);
          setFinalReview(null);
          setStep(3);
          setMaxReached(3);
          toast.success("Bundle updated from AI review", {
            description: "Pipeline was cleared. Review the updated template and rerun the pipeline before promotion.",
          });
          return;
        }
        setFinalReview((prev) => {
          if (!prev) return prev;
          const removedIds = new Set(
            result.applied_suggestion_ids.length > 0
              ? result.applied_suggestion_ids
              : suggestionGroup?.suggestion_ids ?? (suggestion ? [suggestion.suggestion_id] : []),
          );
          return {
            ...prev,
            session_state_hash: result.session_state_hash,
            suggestions: prev.suggestions.filter((item) => !removedIds.has(item.suggestion_id)),
            suggestion_groups: prev.suggestion_groups.filter((group) => group.group_id !== suggestionGroup?.group_id),
          };
        });
        setStagedFinalSuggestionIds((prev) => {
          const removedIds = new Set(
            result.applied_suggestion_ids.length > 0
              ? result.applied_suggestion_ids
              : suggestionGroup?.suggestion_ids ?? (suggestion ? [suggestion.suggestion_id] : []),
          );
          return prev.filter((item) => !removedIds.has(item));
        });
        if (suggestionGroup) {
          setStagedFinalGroupIds((prev) => prev.filter((item) => item !== suggestionGroup.group_id));
        }
      }

      toast.success(
        advisoryOnly
          ? decision === "approved"
            ? suggestionGroup ? "AI notes approved" : "AI note approved"
            : suggestionGroup ? "AI notes rejected" : "AI note rejected"
          : decision === "approved"
            ? suggestionGroup ? "AI change set approved" : "AI suggestion approved"
            : suggestionGroup ? "AI change set rejected" : "AI suggestion rejected",
        {
          description: advisoryOnly
            ? decision === "approved"
              ? "This advisory review note was recorded. It does not change the draft."
              : "This advisory review note was dismissed. No draft changes were made."
            : result.applied
            ? review.review_pass === "template_seed"
              ? suggestionGroup
                ? "The grouped onboarding changes were applied safely. You can continue with the remaining suggestions."
                : "The onboarding template was updated safely. You can continue with the remaining suggestions."
              : "The onboarding template was updated safely."
            : "No draft changes were applied.",
        },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "AI review decision failed";
      toast.error("AI review decision failed", { description: msg });
      err(msg);
    } finally {
      setAIDecisionLoadingId(null);
    }
  }

  // ── Pipeline ──────────────────────────────────────────────────────────────

  async function handleRunPipeline() {
    if (!sessionId) return;
    const selectedEngineKeys = ENGINE_REQUEST_FIELDS
      .filter((field) => engineSelection[field])
      .map((field) => field.replace("run_", ""));
    if (selectedEngineKeys.length === 0) return err("Enable at least one proposal engine");
    setError(null);
    setLoading(true);
    const stages = [
      `Running proposal engines (${selectedEngineKeys.map((key) => engineMeta(key).short).join(", ")})…`,
      "Merging proposals…",
      "Applying constraint filter…",
      "Running stability gate…",
      "Running parameter learning…",
      "Calibrating thresholds…",
      "Selecting best variant…",
    ];
    let idx = 0;
    setLoadingLabel(stages[0]);
    const timer = setInterval(() => { idx = (idx + 1) % stages.length; setLoadingLabel(stages[idx]); }, 2800);
    try {
      if (bundle) {
        const saved = await api.onboarding.updateBundle(sessionId, {
          session_state_hash: bundle.session_state_hash,
          field_mappings: bundle.bundle.field_mappings,
          canonical_features: bundle.bundle.canonical_features,
          graph_nodes: bundle.bundle.graph_seed.nodes,
          graph_edges: bundle.bundle.graph_seed.edges,
          thresholds: bundle.bundle.graph_seed.thresholds,
          graph_engine: bundle.bundle.graph_seed.scm_engine ?? "scm_v1",
        });
        setBundle(saved);
      }
      const result = await api.onboarding.runPipeline(sessionId, engineSelection);
      clearInterval(timer);
      setPipeline(result);
      setTemplateReview(null);
      setFinalReview(null);
      setPromotion(null);
      setPromotionAction(null);
      toast.success("Pipeline completed", {
        description: `${result.selected_variant} selected — ${result.selected_edges.length} edges · ${pct(result.calibrated_final_accuracy ?? 0)} accuracy.`,
      });
      goToStep(4);
      await refreshSessions({ force: true });
    } catch (e) {
      clearInterval(timer);
      const msg = e instanceof Error ? e.message : "Pipeline failed";
      toast.error("Pipeline failed", { description: msg });
      err(msg);
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  // ── Restart ───────────────────────────────────────────────────────────────

  const handleRestart = useCallback(async () => {
    const prev = sessionId;
    setStep(1); setMaxReached(1); setSessionId(null);
    setUpload(null); setBundle(null); setPipeline(null); setPromotion(null);
    setTemplateReview(null); setFinalReview(null);
    setPromotionAction(null);
    setEngineSelection(DEFAULT_ENGINE_SELECTION);
    setProposalTabKey("llm");
    setError(null); setLoading(false); setLoadingLabel("");
    setDomainKey(""); setDomainLabel(""); setObjectiveType("approve_deny");
    setTargetColumn(""); setDecisionMode("triage"); setImportHoldout(true);
    setAdverseLabels(""); setPositiveLabels(""); setBizDesc("");
    if (prev) { try { await api.onboarding.deleteSession(prev); } catch { /* ignore */ } }
    await refreshSessions({ force: true });
  }, [refreshSessions, sessionId]);

  const loadSavedSession = useCallback(async (item: OnboardingSession) => {
    setError(null);
    setLoading(true);
    setLoadingLabel("Loading saved onboarding session…");
    setAIReviewHistoryError(null);
    try {
      setSessionId(item.session_id);
      const [profile, bundleResult, pipelineResult, historyResult] = await Promise.all([
        item.has_profile ? api.onboarding.getProfile(item.session_id) : Promise.resolve(null),
        item.has_bundle ? api.onboarding.getBundle(item.session_id) : Promise.resolve(null),
        item.has_pipeline ? api.onboarding.getPipeline(item.session_id) : Promise.resolve(null),
        api.onboarding.getAIReviewHistory(item.session_id).catch(() => ({ items: [] })),
      ]);

      setUpload(profile);
      setPipeline(pipelineResult);
      setAIReviewHistory(historyResult);
      setTemplateReview(null);
      setFinalReview(null);
      setPromotion(null);
      setPromotionAction(null);
      setEngineSelection(deriveEngineSelectionFromReports(pipelineResult?.engine_reports));
      setProposalTabKey(pipelineResult?.proposal_engines?.[0]?.engine_key ?? "llm");

      if (bundleResult) {
        setBundle(bundleResult);
        setDomainKey(item.domain_key ?? bundleResult.bundle.metadata.domain_key ?? "");
        setDomainLabel(item.domain_label ?? bundleResult.bundle.metadata.domain_label ?? "");
        setObjectiveType(bundleResult.bundle.metadata.objective.objective_type);
        setDecisionMode((bundleResult.bundle.metadata.objective.decision_mode as "triage" | "binary" | null) ?? "triage");
        setTargetColumn(bundleResult.bundle.metadata.objective.target_column ?? "");
        setAdverseLabels((bundleResult.bundle.metadata.objective.adverse_labels ?? []).join(", "));
        setPositiveLabels((bundleResult.bundle.metadata.objective.positive_labels ?? []).join(", "));
        setBizDesc(bundleResult.bundle.metadata.objective.business_description ?? "");
      } else {
        setBundle(null);
      }

      if (item.has_pipeline) {
        setStep(9);
        setMaxReached(9);
      } else if (item.has_bundle) {
        setStep(3);
        setMaxReached(3);
      } else if (item.has_profile) {
        setStep(2);
        setMaxReached(2);
      } else {
        setStep(1);
        setMaxReached(1);
      }
    } catch (e) {
      err(e instanceof Error ? e.message : "Failed to load saved session");
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }, [err]);

  async function handleResumeSession(item: OnboardingSession) {
    await loadSavedSession(item);
  }

  useEffect(() => {
    if (!handoffSessionId || autoResumeRef.current === handoffSessionId || sessionsLoading) {
      return;
    }
    autoResumeRef.current = handoffSessionId;
    void (async () => {
      try {
        const existing = existingSessions.find((item) => item.session_id === handoffSessionId);
        const session = existing ?? await api.onboarding.getSession(handoffSessionId);
        await loadSavedSession(session);
        router.replace("/onboarding");
      } catch (e) {
        autoResumeRef.current = null;
        err(e instanceof Error ? e.message : "Failed to open handed-off onboarding session");
      }
    })();
  }, [existingSessions, handoffSessionId, loadSavedSession, router, sessionsLoading, err]);

  async function handleDeleteSavedSession(savedSessionId: string) {
    try {
      await api.onboarding.deleteSession(savedSessionId);
      toast.success("Session deleted");
      if (savedSessionId === sessionId) {
        setSessionId(null);
        setUpload(null);
        setBundle(null);
        setPipeline(null);
        setAIReviewHistory({ items: [] });
        setAIReviewHistoryError(null);
        setPromotion(null);
        setStep(1);
        setMaxReached(1);
      }
      await refreshSessions({ force: true });
    } catch (e) {
      err(e instanceof Error ? e.message : "Failed to delete saved session");
    }
  }

  // ── Promote ───────────────────────────────────────────────────────────────

  async function handlePromoteDomain() {
    if (!sessionId || !pipeline) return;
    const willReplace = !!existingPromotedDomain;
    const ok = window.confirm(
      willReplace
        ? `Replace the live promoted domain '${existingPromotedDomain.key}' with this selected graph? This updates the active runtime definition under the same domain key and can also seed the held-out set.`
        : "Create a new live domain from this selected graph? This registers the domain, creates the active graph version, and optionally seeds the held-out set. Nothing goes live until you confirm.",
    );
    if (!ok) return;
    setError(null);
    setLoading(true);
    setLoadingLabel(willReplace ? "Replacing live domain…" : "Promoting selected graph…");
    try {
      const result = await api.onboarding.promote(sessionId, {
        confirmation: true,
        import_holdout_history: importHoldout,
        replace_existing: willReplace,
        selected_variant_override: pipeline.manual_selected_variant ?? undefined,
      });
      setPromotion(result);
      setPromotionAction(willReplace ? "replace" : "create");
      toast.success(willReplace ? "Live domain replaced" : "Live domain created", {
        description: `${result.domain_key} is active at graph version ${result.graph_version}.`,
      });
      await refreshSessions({ force: true });
      await refreshDomains();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Promotion failed";
      toast.error("Promotion failed", { description: msg });
      err(msg);
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  async function handleSelectVariant(variantName: string) {
    if (!sessionId || !pipeline) return;
    setError(null);
    setLoading(true);
    setLoadingLabel(`Selecting ${variantName}…`);
    try {
      const result = await api.onboarding.selectPipelineVariant(sessionId, { variant_name: variantName });
      setPipeline(result);
      setPromotion(null);
      setPromotionAction(null);
    } catch (e) {
      err(e instanceof Error ? e.message : "Variant selection failed");
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  async function handleDeleteLiveDomain(domain: DomainMetadata) {
    const ok = window.confirm(
      `Delete promoted live domain '${domain.key}'? This removes it from the active runtime registry and domain list. Historical decisions stay in the database, but new intake for this domain stops immediately.`,
    );
    if (!ok) return;
    setError(null);
    setLoading(true);
    setLoadingLabel("Deleting live domain…");
    try {
      await api.domains.delete(domain.key);
      if (promotion?.domain_key === domain.key) {
        setPromotion(null);
        setPromotionAction(null);
      }
      toast.success("Live domain deleted", {
        description: `"${domain.key}" removed from active runtime.`,
      });
      await refreshDomains();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to delete live domain";
      toast.error("Delete failed", { description: msg });
      err(msg);
    } finally {
      setLoading(false);
      setLoadingLabel("");
    }
  }

  const proposalEngines = pipeline?.proposal_engines ?? [];
  const activeEngineReports = pipeline?.engine_reports.filter((report) => report.enabled) ?? [];
  const activeProposalEngine =
    proposalEngines.find((engine) => engine.engine_key === proposalTabKey)
    ?? proposalEngines[0]
    ?? null;
  const enabledEngineCount = activeEngineReports.length;
  const successfulEngineCount = activeEngineReports.filter((report) => report.succeeded).length;
  const totalProposalCandidates = proposalEngines.reduce((sum, engine) => sum + engine.candidate_count, 0);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="page-shell">

      {/* Header */}
      <section className={`panel page-header${step === 1 ? " ob-start-header" : ""}`}>
        <div className="page-header-top">
          <div className="ob-header-grid">
            <div className="page-kicker">Domain setup</div>
            <h1 className="page-title">Create a decision domain</h1>
            <p className="page-description">
              Upload data, define the objective, review the generated graph, and promote the best
              version into the decision runtime.
            </p>
          </div>
          {step > 1 && (
            <div className="page-actions">
              <button type="button" className="btn secondary" onClick={handleRestart}>
                Start over
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Step rail */}
      <div className="panel ob-step-rail-panel">
        <StepRail current={step} maxReached={maxReached} onGoTo={(s) => { setStep(s); setError(null); }} />
      </div>

      {step === 1 && (sessionsLoading || existingSessions.length > 0 || Boolean(sessionsError)) && (
        <section className="panel ob-sessions-card ob-start-card">
          <div className="ob-header-grid">
            <div className="page-kicker">Resume saved work</div>
            <div className="page-description">Continue an existing onboarding draft without starting over.</div>
          </div>
          {sessionsError && (
            <div className="ob-issue-row ob-issue-error" style={{ marginBottom: "0.75rem", justifyContent: "space-between", gap: "0.75rem" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                <AlertCircle size={11} style={{ flexShrink: 0 }} />
                {sessionsError}
              </span>
              <button type="button" className="btn secondary sm" onClick={() => void refreshSessions({ force: true })}>
                Retry
              </button>
            </div>
          )}
          <div className="ob-session-list">
            {sessionsLoading ? (
              <>
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="ob-edge-row ob-session-row">
                    <div className="ob-session-row-info">
                      <div className="skeleton skeleton-text" style={{ width: "40%", marginBottom: "0.4rem" }} />
                      <div className="skeleton skeleton-text" style={{ width: "60%" }} />
                    </div>
                    <div className="ob-session-row-actions">
                      <div className="skeleton skeleton-badge" style={{ width: 64 }} />
                      <div className="skeleton skeleton-badge" style={{ width: 32 }} />
                    </div>
                  </div>
                ))}
              </>
            ) : existingSessions.length > 0 ? (
              existingSessions.map((item) => (
                <div key={item.session_id} className="ob-edge-row ob-session-row">
                  <div className="ob-session-row-info">
                    <div className="ob-session-row-title">{item.domain_label || item.domain_key || "Untitled onboarding session"}</div>
                    <div className="ob-table-muted ob-session-row-meta">
                      {item.status} · {item.row_count ?? 0} rows · {item.column_count ?? 0} cols
                    </div>
                  </div>
                  <div className="ob-session-row-actions">
                    <button type="button" className="btn secondary sm" onClick={() => void handleResumeSession(item)}>
                      Resume
                    </button>
                    <button type="button" className="btn secondary sm" onClick={() => void handleDeleteSavedSession(item.session_id)}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="ob-table-muted">No saved onboarding sessions found.</div>
            )}
          </div>
        </section>
      )}

      {step === 1 && (domainsLoading || promotedDomains.length > 0) && (
        <section className="panel ob-sessions-card ob-start-card">
          <div className="ob-header-grid">
            <div className="page-kicker">Live promoted domains</div>
            <div className="page-description">Runtime domains already available for live decisions.</div>
          </div>
          <div className="ob-session-list">
            {domainsLoading ? (
              <>
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="ob-edge-row ob-session-row">
                    <div className="ob-session-row-info">
                      <div className="skeleton skeleton-text" style={{ width: "35%", marginBottom: "0.4rem" }} />
                      <div className="skeleton skeleton-text" style={{ width: "55%" }} />
                    </div>
                    <div className="ob-session-row-actions">
                      <div className="skeleton skeleton-badge" style={{ width: 32 }} />
                    </div>
                  </div>
                ))}
              </>
            ) : (
              promotedDomains.map((item) => (
                <div key={item.key} className="ob-edge-row ob-session-row">
                  <div className="ob-session-row-info">
                    <div className="ob-session-row-title">{item.label}</div>
                    <div className="ob-table-muted ob-session-row-meta">
                      {item.key} · promoted runtime domain
                    </div>
                  </div>
                  <div className="ob-session-row-actions">
                    <button type="button" className="btn secondary sm" onClick={() => void handleDeleteLiveDomain(item)}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Error banner */}
      {error && (
        <div className="ob-error-banner panel">
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          {error}
        </div>
      )}

      {/* ══ Step 1: Upload ══════════════════════════════════════════════════ */}
      {step === 1 && (
        <section className="panel ob-card ob-start-card ob-upload-start">
          <div className="ob-card-heading"><Upload size={15} />Upload dataset</div>
          <p className="ob-card-desc">
            Drop a CSV export to profile fields, detect target candidates, and prepare the first graph draft.
          </p>
          <div
            className={`ob-dropzone${loading ? " loading" : ""}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void handleUpload(f); }}
            onClick={() => !loading && fileRef.current?.click()}
          >
            <input ref={fileRef} type="file" accept=".csv" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleUpload(f); }} />
            {loading ? (
              <div className="ob-dropzone-inner">
                <Loader2 size={32} className="ob-spin" style={{ color: "var(--accent)" }} />
                <span className="ob-dropzone-title">{loadingLabel || "Processing…"}</span>
              </div>
            ) : (
              <div className="ob-dropzone-inner">
                <Database size={32} style={{ color: "var(--accent)" }} />
                <span className="ob-dropzone-title">Drop CSV here or click to browse</span>
                <span className="ob-dropzone-sub">Standard comma-delimited CSV</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ══ Step 2: Configure Domain ════════════════════════════════════════ */}
      {step === 2 && upload && (
        <div className="ob-configure-stack">
          {/* Profile summary */}
          <section className="panel ob-card">
            <div className="ob-card-heading">
              <Database size={15} />Schema profile
              <span className="ob-badge ob-ml-auto">
                {upload.row_count.toLocaleString()} rows · {upload.column_count} cols
              </span>
            </div>
            {upload.target_candidates.length > 0 && (
              <>
                <div className="ob-section-label">Suggested target columns</div>
                <div className="ob-candidates">
                  {upload.target_candidates.slice(0, 4).map((c: OnboardingTargetCandidate) => (
                    <div
                      key={c.field_name}
                      className={`ob-candidate-row${targetColumn === c.field_name ? " selected" : ""}`}
                      onClick={() => setTargetColumn(c.field_name)}
                    >
                      <span className="ob-table-mono">{c.field_name}</span>
                      <span className="ob-badge" style={{ marginLeft: "auto" }}>score {c.score.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="ob-section-label">Fields</div>
            <FieldTable fields={upload.fields} />
            {upload.warnings.length > 0 && (
              <div className="ob-warn-list">
                {upload.warnings.map((w, i) => (
                  <div key={i} className="ob-warn-row"><AlertCircle size={12} style={{ flexShrink: 0 }} />{w}</div>
                ))}
              </div>
            )}
          </section>

          {/* Domain form */}
          <section className="panel ob-card">
            <div className="ob-card-heading"><Settings2 size={15} />Domain configuration</div>
            <div className="ob-form-grid">
              <label className="field">
                <span>Domain key <span className="ob-required">*</span></span>
                <input value={domainKey} onChange={(e) => setDomainKey(e.target.value)} placeholder="e.g. retail_credit" />
              </label>
              <label className="field">
                <span>Domain label <span className="ob-required">*</span></span>
                <input value={domainLabel} onChange={(e) => setDomainLabel(e.target.value)} placeholder="e.g. Retail Credit Risk" />
              </label>
              <label className="field">
                <span>Objective type</span>
                <AppSelect value={objectiveType} onChange={(next) => {
                  const v = next as OnboardingObjective["objective_type"];
                  setObjectiveType(v);
                  if (v !== "approve_deny") setDecisionMode("triage");
                }} options={[
                  { value: "approve_deny", label: "Approve / Deny" },
                  { value: "risk_prediction", label: "Risk prediction" },
                  { value: "escalation", label: "Escalation" },
                  { value: "custom", label: "Custom" },
                ]} />
              </label>
              {objectiveType === "approve_deny" && (
                <label className="field">
                  <span>Decision mode</span>
                  <AppSelect
                    value={decisionMode}
                    onChange={(next) => setDecisionMode(next as "triage" | "binary")}
                    options={[
                      { value: "triage", label: "Approve / Escalate / Deny" },
                      { value: "binary", label: "Approve / Deny only" },
                    ]}
                  />
                </label>
              )}
              <label className="field">
                <span>Target column</span>
                <input value={targetColumn} onChange={(e) => setTargetColumn(e.target.value)} placeholder="e.g. loan_status" list="ob-target-list" />
                <datalist id="ob-target-list">
                  {upload.target_candidates.map((c) => <option key={c.field_name} value={c.field_name} />)}
                </datalist>
              </label>
              <label className="field">
                <span>Adverse labels <span className="ob-hint">(comma-separated)</span></span>
                <input value={adverseLabels} onChange={(e) => setAdverseLabels(e.target.value)} placeholder="Default, Charged Off" />
              </label>
              <label className="field">
                <span>Positive labels <span className="ob-hint">(comma-separated)</span></span>
                <input value={positiveLabels} onChange={(e) => setPositiveLabels(e.target.value)} placeholder="Fully Paid, Current" />
              </label>
              <label className="field ob-full-col">
                <span>Business description</span>
                <textarea value={bizDesc} onChange={(e) => setBizDesc(e.target.value)} placeholder="Describe what this model decides…" rows={3} />
              </label>
            </div>
            <NavBar
              prev={1} next={3} nextLabel="Generate bundle"
              onPrev={() => { setStep(1); setError(null); }}
              onNext={handleGenerateBundle}
              disabled={!domainKey.trim() || !domainLabel.trim()}
              loading={loading} loadingLabel={loadingLabel}
            />
          </section>
        </div>
      )}

      {/* ══ Step 3: Template Seed ═══════════════════════════════════════════ */}
      {step === 3 && bundle && (
        <div className="ob-template-review-stack">
          {/* Graph seed preview */}
          <section className="panel ob-card">
            <div className="ob-card-heading">
              <GitBranch size={15} />Template seed
              <span className="ob-badge ob-ml-auto">
                {bundle.bundle.graph_seed.nodes.length} nodes · {bundle.bundle.graph_seed.edges.length} edges
              </span>
            </div>
            <p className="ob-card-desc">
              Auto-generated causal graph seed from domain objective and canonical features.
              This is the starting point for all proposal algorithms.
            </p>
            <div className="ob-section-label">Target node</div>
            <div className="ob-target-node">{bundle.bundle.graph_seed.target_node}</div>
            <div className="ob-section-label">Nodes</div>
            <NodePills nodes={bundle.bundle.graph_seed.nodes} />
            <div className="ob-section-label">Edges</div>
            <EdgeTable edges={bundle.bundle.graph_seed.edges} />
            {bundle.bundle.graph_seed.generation_notes.length > 0 && (
              <div className="ob-notes-list">
                {bundle.bundle.graph_seed.generation_notes.map((n, i) => <div key={i} className="ob-note">{n}</div>)}
              </div>
            )}
          </section>

          {/* Editors + pipeline trigger */}
          <section className="panel ob-card">
            <div className="ob-card-heading"><Settings2 size={15} />Review &amp; edit</div>

            <div className={`ob-validation-badge ${bundle.validation.valid ? "ok" : "fail"}`}>
              {bundle.validation.valid
                ? <><CheckCircle2 size={13} />Valid — {bundle.validation.warning_count} warning{bundle.validation.warning_count !== 1 ? "s" : ""}</>
                : <><AlertCircle size={13} />{bundle.validation.error_count} error{bundle.validation.error_count !== 1 ? "s" : ""}, {bundle.validation.warning_count} warning{bundle.validation.warning_count !== 1 ? "s" : ""}</>
              }
            </div>
            {bundle.validation.issues.slice(0, 6).map((issue, i) => (
              <div key={i} className={`ob-issue-row ob-issue-${issue.severity}`}>
                <AlertCircle size={11} style={{ flexShrink: 0 }} />{issue.message}
              </div>
            ))}

            <CollapsibleSection title="Field mappings" defaultOpen={false}>
              <MappingEditor mappings={bundle.bundle.field_mappings} onChange={(n) => mutateBundleDraft((d) => { d.field_mappings = n; })} />
            </CollapsibleSection>

            <CollapsibleSection title="Canonical features" defaultOpen={false}>
              <FeatureEditor features={bundle.bundle.canonical_features} onChange={(n) => mutateBundleDraft((d) => { d.canonical_features = n; })} />
            </CollapsibleSection>

            <CollapsibleSection title="Graph nodes" defaultOpen={false}>
              <NodeEditor nodes={bundle.bundle.graph_seed.nodes} onChange={(n) => mutateBundleDraft((d) => { d.graph_seed.nodes = n; })} />
            </CollapsibleSection>

            <CollapsibleSection title="Graph edges" defaultOpen={false}>
              <EdgeEditor edges={bundle.bundle.graph_seed.edges} onChange={(n) => mutateBundleDraft((d) => { d.graph_seed.edges = n; })} />
            </CollapsibleSection>

            <CollapsibleSection title="SCM engine" defaultOpen={false}>
              <div className="ob-form-grid">
                <label className="field ob-full-col">
                  <span>Execution engine</span>
                  <AppSelect
                    value={bundle.bundle.graph_seed.scm_engine ?? "scm_v1"}
                    onChange={(next) => mutateBundleDraft((d) => {
                      d.graph_seed.scm_engine = next as "scm_v1" | "scm_v2";
                    })}
                    options={SCM_ENGINE_OPTIONS.map((option) => ({ value: option.key, label: option.label }))}
                  />
                  <span className="ob-table-muted ob-text-xs">
                    {scmEngineMeta(bundle.bundle.graph_seed.scm_engine ?? "scm_v1").description}
                  </span>
                </label>
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Decision thresholds" defaultOpen={false}>
              <div className="ob-form-grid">
                <label className="field ob-full-col">
                  <span>Threshold tuning objective</span>
                  <AppSelect
                    value={bundle.bundle.graph_seed.thresholds.threshold_objective_pack}
                    onChange={(next) => mutateBundleDraft((d) => {
                      d.graph_seed.thresholds.threshold_objective_pack = next as "current_default" | "balanced_general" | "recall_priority" | "precision_guarded";
                    })}
                    options={THRESHOLD_OBJECTIVE_PACKS.map((pack) => ({ value: pack.key, label: pack.label }))}
                  />
                  <span className="ob-table-muted ob-text-xs">
                    {thresholdObjectivePackMeta(bundle.bundle.graph_seed.thresholds.threshold_objective_pack).description}
                  </span>
                </label>
                {objectiveType === "risk_prediction" ? (
                  <>
                    <label className="field">
                      <span>Risk threshold</span>
                      <input type="number" step="0.01" min="0" max="1" value={bundle.bundle.graph_seed.thresholds.risk_threshold ?? ""} onChange={(e) => mutateBundleDraft((d) => { d.graph_seed.thresholds.risk_threshold = e.target.value === "" ? null : Number(e.target.value); })} />
                    </label>
                  </>
                ) : decisionMode === "binary" ? (
                  <label className="field">
                    <span>Binary threshold</span>
                    <input type="number" step="0.01" min="0" max="1" value={bundle.bundle.graph_seed.thresholds.binary_threshold ?? ""} onChange={(e) => mutateBundleDraft((d) => { d.graph_seed.thresholds.binary_threshold = e.target.value === "" ? null : Number(e.target.value); d.graph_seed.thresholds.approve_below = null; d.graph_seed.thresholds.deny_above = null; d.graph_seed.thresholds.escalate_between = []; })} />
                  </label>
                ) : (
                  <>
                    <label className="field">
                      <span>Approve below</span>
                      <input type="number" step="0.01" min="0" max="1" value={bundle.bundle.graph_seed.thresholds.approve_below ?? ""} onChange={(e) => mutateBundleDraft((d) => { d.graph_seed.thresholds.approve_below = e.target.value === "" ? null : Number(e.target.value); })} />
                    </label>
                    <label className="field">
                      <span>Deny above</span>
                      <input type="number" step="0.01" min="0" max="1" value={bundle.bundle.graph_seed.thresholds.deny_above ?? ""} onChange={(e) => mutateBundleDraft((d) => { d.graph_seed.thresholds.deny_above = e.target.value === "" ? null : Number(e.target.value); })} />
                    </label>
                  </>
                )}
                <label className="ob-checkbox-label ob-full-col">
                  <input type="checkbox" checked={bundle.bundle.graph_seed.thresholds.manual_lock} onChange={(e) => mutateBundleDraft((d) => { d.graph_seed.thresholds.manual_lock = e.target.checked; })} />
                  Lock threshold (skip auto-calibration)
                </label>
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Proposal selection" defaultOpen={false}>
              <EngineSelectionPanel selection={engineSelection} onChange={setEngineSelection} />
            </CollapsibleSection>

            <div>
              <button type="button" className="btn secondary sm" onClick={handleSaveBundleEdits} disabled={savingBundle}>
                {savingBundle ? <Loader2 size={12} className="ob-spin" /> : <Save size={12} />}
                Save edits
              </button>
            </div>

            <div className="ob-pipeline-box">
              <div className="ob-pipeline-box-title">
                <Sparkles size={14} style={{ display: "inline", marginRight: "0.4rem", color: "var(--accent)", verticalAlign: "middle" }} />
                Optional AI template review
              </div>
              <p className="ob-pipeline-box-desc">
                Ask the existing onboarding LLM path to review the current template seed for compatible feature, node, edge, and threshold suggestions before the full pipeline runs.
              </p>
              <button
                type="button"
                className="btn secondary ob-btn-full"
                onClick={handleSuggestTemplateReview}
                disabled={aiReviewLoading !== null}
              >
                {aiReviewLoading === "template_seed" ? <Loader2 size={13} className="ob-spin" /> : <Sparkles size={13} />}
                Review template with AI
              </button>
              {(templateReview || (sessionId && hasAIReviewActivity)) && (
                <div style={{ marginTop: "0.85rem" }}>
                  <CollapsibleSection
                    title={`Template AI review workspace${templateReview ? ` (${templateReview.suggestions.length})` : ""}`}
                    defaultOpen={true}
                  >
                    <div className="ob-editor-stack">
                      {templateReview && (
                        <AIReviewSuggestionList
                          review={templateReview}
                          loadingSuggestionId={aiDecisionLoadingId}
                          onApproveSuggestion={(suggestion) => void handleAIReviewDecision(templateReview, { kind: "single", suggestion }, "approved")}
                          onRejectSuggestion={(suggestion) => void handleAIReviewDecision(templateReview, { kind: "single", suggestion }, "rejected")}
                          onApproveGroup={(group) => void handleAIReviewDecision(templateReview, { kind: "group", group }, "approved")}
                          onRejectGroup={(group) => void handleAIReviewDecision(templateReview, { kind: "group", group }, "rejected")}
                        />
                      )}
                      {sessionId && (
                        <AIReviewActivityPanel
                          history={aiReviewHistory}
                          loading={aiReviewHistoryLoading}
                          error={aiReviewHistoryError}
                          restoreLoading={aiRestoreLoading}
                          onRestoreLast={() => void handleRestoreLastAIVersion()}
                        />
                      )}
                    </div>
                  </CollapsibleSection>
                </div>
              )}
            </div>

            {/* Pipeline run box */}
            <div className="ob-pipeline-box">
              <div className="ob-pipeline-box-title">
                <Sparkles size={14} style={{ display: "inline", marginRight: "0.4rem", color: "var(--accent)", verticalAlign: "middle" }} />
                Ready to run full pipeline
              </div>
              <p className="ob-pipeline-box-desc">
                Runs the selected draft configuration, executes the chosen proposal engines, merges candidates,
                applies the constraint filter, calibrates the selected graph, and evaluates it on the held-out test split.
              </p>
              {loading ? (
                <div className="ob-loading-bar">
                  <Loader2 size={14} className="ob-spin" />
                  {loadingLabel}
                </div>
              ) : (
                <button type="button" className="btn ob-btn-full" onClick={handleRunPipeline}>
                  <Sparkles size={13} />
                  Run full pipeline
                </button>
              )}
            </div>

            <NavBar prev={2} onPrev={() => { setStep(2); setError(null); }} />
          </section>
        </div>
      )}

      {/* ══ Steps 4-6: Proposal engine review ═══════════════════════════════ */}
      {step === 4 && pipeline && (
        <section className="panel ob-card ob-stage-card">
          <div className="ob-card-heading">
            <Sparkles size={15} />Proposal engines
            <span className="ob-badge ob-ml-auto">
              {proposalEngines.length} engine{proposalEngines.length !== 1 ? "s" : ""}
            </span>
          </div>
          <p className="ob-card-desc">
            Review the proposal output from each enabled engine before the merge stage. This is the main UI surface for comparing engine behavior on the current domain.
          </p>
          <div className="ob-proposal-tabs">
            {proposalEngines.map((engine) => (
              <button
                key={engine.engine_key}
                type="button"
                className={`ob-proposal-tab${activeProposalEngine?.engine_key === engine.engine_key ? " active" : ""}`}
                onClick={() => setProposalTabKey(engine.engine_key)}
              >
                <span>{engineMeta(engine.engine_key).short}</span>
                <span className="ob-badge">{engine.candidate_count}</span>
              </button>
            ))}
          </div>
          {activeProposalEngine ? (
            <>
              <div className="ob-card-heading ob-subsection-heading">
                <Sparkles size={15} />
                {engineMeta(activeProposalEngine.engine_key).label}
              </div>
              <p className="ob-card-desc">
                {engineMeta(activeProposalEngine.engine_key).description}
              </p>
              <CandidateTable candidates={activeProposalEngine.candidates} />
              {activeProposalEngine.notes.length > 0 && (
                <div className="ob-notes-list">
                  {activeProposalEngine.notes.map((note, index) => <div key={index} className="ob-note">{note}</div>)}
                </div>
              )}
            </>
          ) : (
            <div className="ob-empty">No proposal engines returned payloads for this run.</div>
          )}
          <NavBar
            prev={3}
            next={5}
            nextLabel="View engine reports"
            onPrev={() => { setStep(3); setError(null); }}
            onNext={() => { setStep(5); setError(null); }}
          />
        </section>
      )}

      {step === 5 && pipeline && (
        <section className="panel ob-card ob-stage-card">
          <div className="ob-card-heading">
            <Network size={15} />Engine comparison
            <span className="ob-badge ob-ml-auto">
              {successfulEngineCount}/{enabledEngineCount} succeeded
            </span>
          </div>
          <p className="ob-card-desc">
            Compare the engines you ran on this domain before moving into merge. Disabled engines are omitted here so the view stays focused on the active run.
          </p>
          <div className="ob-table-wrap ob-engine-report-table-wrap">
            <table className="ob-table ob-engine-report-table">
              <thead>
                <tr><th>Engine</th><th>Description</th><th>Candidates</th><th>Status</th><th>Runtime</th><th>Error</th></tr>
              </thead>
              <tbody>
                {activeEngineReports.map((report) => {
                  const proposal = proposalEngines.find((engine) => engine.engine_key === report.engine_key);
                  const meta = engineMeta(report.engine_key);
                  return (
                    <tr key={report.engine_key}>
                      <td className="ob-table-mono">{meta.short}</td>
                      <td className="ob-table-muted">{meta.description}</td>
                      <td>{proposal?.candidate_count ?? report.candidate_count}</td>
                      <td><span className="ob-badge">{report.status}</span></td>
                      <td>{report.runtime_ms !== null ? `${report.runtime_ms} ms` : "—"}</td>
                      <td className="ob-table-muted">{report.error ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <NavBar
            prev={4}
            next={6}
            nextLabel="View merge"
            onPrev={() => { setStep(4); setError(null); }}
            onNext={() => { setStep(6); setError(null); }}
          />
        </section>
      )}

      {/* ══ Step 6: Merge ═══════════════════════════════════════════════════ */}
      {step === 6 && pipeline && (
        <div className="ob-two-col ob-merge-layout">
          <section className="panel ob-card ob-merge-card">
            <div className="ob-card-heading"><GitMerge size={15} />Merge report</div>
            <div className="ob-stats-row">
              {[
                { label: "Candidates", value: pipeline.merge_report.candidate_count,          color: undefined },
                { label: "Added",      value: pipeline.merge_report.accepted_add_count,        color: "var(--success)" },
                { label: "Updated",    value: pipeline.merge_report.accepted_update_count,     color: "var(--warning)" },
                { label: "Rejected",   value: pipeline.merge_report.rejected_count,            color: "var(--danger)"  },
              ].map(({ label, value, color }) => (
                <div key={label} className="ob-stat-pill">
                  <span className="ob-stat-value-lg" style={{ color: color ?? "var(--text)" }}>{value}</span>
                  <span className="ob-section-label">{label}</span>
                </div>
              ))}
            </div>
            <div className="ob-merge-scroll">
              <div className="ob-section-label">Dispositions</div>
              <MergeDispositions dispositions={pipeline.merge_report.dispositions} />
            </div>
          </section>
          <section className="panel ob-card ob-merge-card">
            <div className="ob-card-heading">
              <GitBranch size={15} />Merged graph
              <span className="ob-badge ob-ml-auto">{pipeline.merged_edge_count} edges</span>
            </div>
            <div className="ob-merge-scroll">
              <EdgeTable edges={pipeline.merged_edges} />
            </div>
          </section>
          <div className="ob-step-footer">
            <NavBar
              prev={5} next={7} nextLabel="View constraints"
              onPrev={() => { setStep(5); setError(null); }}
              onNext={() => { setStep(7); setError(null); }}
            />
          </div>
        </div>
      )}

      {/* ══ Step 7: Constraints ════════════════════════════════════════════ */}
      {step === 7 && pipeline && (
        <div className="ob-two-col ob-constraint-layout">
          <section className="panel ob-card ob-constraint-card">
            <div className="ob-card-heading"><Filter size={15} />Constraint filter</div>
            <div className="ob-constraint-scroll">
              <div className={`ob-validation-badge ${pipeline.constraint_report.valid ? "ok" : "fail"}`}>
                {pipeline.constraint_report.valid
                  ? <><CheckCircle2 size={13} />No violations</>
                  : <><AlertCircle size={13} />{pipeline.constraint_report.error_count} error{pipeline.constraint_report.error_count !== 1 ? "s" : ""}</>
                }
              </div>
              <div className="ob-stats-row ob-constraint-stats">
                {[
                  { label: "Retained edges", value: pipeline.constraint_report.retained_edge_count, color: "var(--success)" },
                  { label: "Removed edges",  value: pipeline.constraint_report.removed_edge_count,  color: "var(--danger)"  },
                  { label: "Warnings",       value: pipeline.constraint_report.warning_count,        color: "var(--warning)" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="ob-stat-pill">
                    <span className="ob-stat-value-lg" style={{ color }}>{value}</span>
                    <span className="ob-section-label">{label}</span>
                  </div>
                ))}
              </div>
              {pipeline.constraint_report.direct_target_parents.length > 0 && (
                <div className="ob-constraint-section">
                  <div className="ob-section-label">Direct target parents</div>
                  <div className="ob-badge-row ob-constraint-parent-row">
                    {pipeline.constraint_report.direct_target_parents.map((p) => (
                      <span key={p} className="ob-badge">{p}</span>
                    ))}
                  </div>
                </div>
              )}
              {pipeline.constraint_report.issues.length > 0 && (
                <div className="ob-issue-list">
                  {pipeline.constraint_report.issues.map((issue, i) => (
                    <div key={i} className={`ob-issue-row ob-issue-${issue.severity}`}>
                      <AlertCircle size={11} style={{ flexShrink: 0 }} />
                      {issue.source && issue.target ? `${issue.source} → ${issue.target}: ` : ""}
                      {issue.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
          <section className="panel ob-card ob-constraint-card">
            <div className="ob-card-heading">
              <GitBranch size={15} />Constrained graph
              <span className="ob-badge ob-ml-auto">{pipeline.constrained_edge_count} edges</span>
            </div>
            <div className="ob-constraint-scroll">
              <EdgeTable edges={pipeline.constrained_edges} />
            </div>
          </section>
          <div className="ob-step-footer">
            <NavBar
              prev={6} next={8} nextLabel="View stability gate"
              onPrev={() => { setStep(6); setError(null); }}
              onNext={() => { setStep(8); setError(null); }}
            />
          </div>
        </div>
      )}

      {/* ══ Step 8: Stability Gate ══════════════════════════════════════════ */}
      {step === 8 && pipeline && (
        <section className="panel ob-card ob-stage-card">
          <div className="ob-card-heading">
            <ShieldCheck size={15} />Stability gate
            <span className="ob-badge ob-ml-auto">
              {pipeline.variant_reports.length} variant{pipeline.variant_reports.length !== 1 ? "s" : ""} evaluated
            </span>
          </div>
          <p className="ob-card-desc">
            Each variant is evaluated on direct accuracy, benchmark coverage, escalation rate, calibration gap, cross-slice stability, and structural plausibility. The highest-scoring variant is selected.
          </p>
          <div className="ob-winner-banner">
            <CheckCircle2 size={20} style={{ color: "var(--success)", flexShrink: 0 }} />
            <div>
              <div className="ob-winner-title">Auto-selected: <strong>{pipeline.auto_selected_variant}</strong></div>
              <div className="ob-winner-reason">{pipeline.auto_selection_reason}</div>
            </div>
          </div>
          {pipeline.manual_selected_variant && (
            <div className="ob-note ob-note-warning">
              Manual override active: <strong>{pipeline.manual_selected_variant}</strong>. This variant is now used for the selected graph and promotion.
            </div>
          )}
          <div className="ob-table-wrap ob-variant-table-wrap">
            <table className="ob-table ob-variant-table">
              <thead>
                <tr>
                  <th>Variant</th><th>Score</th><th>Accuracy</th><th>Coverage</th>
                  <th>Escalation</th><th>Stability pen.</th><th>Plausibility pen.</th><th>Nodes</th><th>Edges</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {pipeline.variant_reports.map((r) => (
                  <tr key={r.variant_name} className={r.variant_name === pipeline.selected_variant ? "ob-row-selected" : ""}>
                    <td className="ob-table-mono ob-variant-cell">
                      {r.variant_name === pipeline.selected_variant && (
                        <CheckCircle2 size={11} className="ob-disposition-icon-ok" />
                      )}
                      {r.variant_name}
                      {r.variant_name === pipeline.auto_selected_variant && <span className="ob-badge">auto</span>}
                      {r.variant_name === pipeline.manual_selected_variant && <span className="ob-badge">manual</span>}
                    </td>
                    <td className="ob-score-cell" style={{ color: scoreColor(r.selection_score) }}>{r.selection_score.toFixed(3)}</td>
                    <td>{r.direct_accuracy !== null ? pct(r.direct_accuracy) : "—"}</td>
                    <td>{pct(r.benchmark_coverage_rate)}</td>
                    <td>{pct(r.escalation_rate)}</td>
                    <td>{r.stability_penalty.toFixed(3)}</td>
                    <td>{r.plausibility_penalty.toFixed(3)}</td>
                    <td>{r.node_count}</td>
                    <td>{r.edge_count}</td>
                    <td>
                      <button
                        type="button"
                        className="btn secondary sm"
                        disabled={loading || r.variant_name === pipeline.selected_variant}
                        onClick={() => void handleSelectVariant(r.variant_name)}
                      >
                        {r.variant_name === pipeline.selected_variant ? "Active" : "Use this"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <NavBar
            prev={7} next={9} nextLabel="View selected graph"
            onPrev={() => { setStep(7); setError(null); }}
            onNext={() => { setStep(9); setError(null); }}
          />
        </section>
      )}

      {/* ══ Step 9: Selected Graph ════════════════════════════════════════ */}
      {step === 9 && pipeline && (
        <div className="ob-final-review-stack">
          {/* Selected graph */}
          <section className="panel ob-card">
            <div className="ob-card-heading">
              <CheckCircle2 size={15} style={{ color: "var(--success)" }} />
              Selected draft graph
              <span className="ob-badge ob-badge-success ob-ml-auto">
                {pipeline.selected_variant}
              </span>
            </div>
            {pipeline.selection_mode === "manual" && (
              <div className="ob-note ob-note-warning">
                Manual override active. Auto-selected variant was <strong>{pipeline.auto_selected_variant}</strong>, but the active selected graph is <strong>{pipeline.selected_variant}</strong>.
              </div>
            )}
            <div className="ob-section-label">Target node</div>
            <div className="ob-target-node">{pipeline.selected_target_node}</div>
            <div className="ob-section-label">Nodes ({pipeline.selected_nodes.length})</div>
            <NodePills nodes={pipeline.selected_nodes} />
            <div className="ob-section-label">Edges ({pipeline.selected_edges.length})</div>
            <EdgeTable edges={pipeline.selected_edges} />
          </section>

          {/* Summary + promotion */}
          <section className="panel ob-card">
            <div className="ob-card-heading"><ShieldCheck size={15} />Pipeline summary</div>
            <div className="ob-evidence-grid">
              <div className="ob-evidence-block">
                <div className="ob-evidence-title">Dataset & engines</div>
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Records",        value: pipeline.record_count.toLocaleString() },
                    { label: "Benchmark rows", value: pipeline.benchmark_covered_count.toLocaleString() },
                    { label: "Engines on",     value: enabledEngineCount },
                    { label: "Engines ok",     value: successfulEngineCount },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="ob-evidence-block">
                <div className="ob-evidence-title">Graph path</div>
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Proposal cands", value: totalProposalCandidates },
                    { label: "After merge",    value: pipeline.merged_edge_count },
                    { label: "After filter",   value: pipeline.constrained_edge_count },
                    { label: "Final edges",    value: pipeline.selected_edges.length },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {pipeline.parameter_learning && (
              <>
                <div className="ob-section-label">Target-edge parameter learning</div>
                <div className={`ob-note ${pipeline.parameter_learning.accepted ? "ob-note-success" : "ob-note-warning"}`}>
                  {pipeline.parameter_learning.accepted ? "Accepted" : "Not accepted"} · {pipeline.parameter_learning.selection_reason}
                </div>
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Target node", value: pipeline.parameter_learning.target_node },
                    { label: "Parents fit", value: pipeline.parameter_learning.parent_count },
                    { label: "Train rows", value: pipeline.parameter_learning.training_row_count.toLocaleString() },
                    { label: "Validation rows", value: pipeline.parameter_learning.validation_row_count.toLocaleString() },
                    {
                      label: "Baseline score",
                      value: pipeline.parameter_learning.baseline_selection_score !== null
                        ? pipeline.parameter_learning.baseline_selection_score.toFixed(4)
                        : "—",
                    },
                    {
                      label: "Learned score",
                      value: pipeline.parameter_learning.learned_selection_score !== null
                        ? pipeline.parameter_learning.learned_selection_score.toFixed(4)
                        : "—",
                    },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="ob-section-label">Calibrated thresholds</div>
            <div className="ob-badge-row">
              <span className="ob-badge">
                pack = {thresholdObjectivePackMeta(pipeline.selected_thresholds.threshold_objective_pack).label}
              </span>
              {pipeline.selected_thresholds.risk_threshold !== null && (
                <span className="ob-badge">risk = {thresholdLabel(pipeline.selected_thresholds.risk_threshold)}</span>
              )}
              {pipeline.selected_thresholds.binary_threshold !== null && (
                <span className="ob-badge">binary = {thresholdLabel(pipeline.selected_thresholds.binary_threshold)}</span>
              )}
              {pipeline.selected_thresholds.approve_below !== null && (
                <span className="ob-badge">approve &lt; {thresholdLabel(pipeline.selected_thresholds.approve_below)}</span>
              )}
              {pipeline.selected_thresholds.deny_above !== null && (
                <span className="ob-badge">deny &gt; {thresholdLabel(pipeline.selected_thresholds.deny_above)}</span>
              )}
              {pipeline.selected_thresholds.escalate_between.length === 2 && (
                <span className="ob-badge">
                  escalate {thresholdLabel(pipeline.selected_thresholds.escalate_between[0])}–{thresholdLabel(pipeline.selected_thresholds.escalate_between[1])}
                </span>
              )}
              {pipeline.selected_thresholds.manual_lock && <span className="ob-badge">manual lock</span>}
            </div>

            {pipeline.threshold_calibration.selected_metrics && (
              <div className="ob-evidence-block">
                <div className="ob-evidence-title">Post-calibration metrics</div>
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Accuracy",     value: pct(pipeline.threshold_calibration.selected_metrics.direct_accuracy) },
                    { label: "Escalation",   value: pct(pipeline.threshold_calibration.selected_metrics.escalation_rate) },
                    { label: "False approve",value: pct(pipeline.threshold_calibration.selected_metrics.false_approve_rate) },
                    { label: "False deny",   value: pct(pipeline.threshold_calibration.selected_metrics.false_deny_rate) },
                    { label: "Recall",       value: pipeline.threshold_calibration.selected_metrics.recall !== null ? pct(pipeline.threshold_calibration.selected_metrics.recall) : "—" },
                    { label: "F1",           value: pipeline.threshold_calibration.selected_metrics.f1 !== null ? pipeline.threshold_calibration.selected_metrics.f1.toFixed(3) : "—" },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="ob-evidence-block">
              <div className="ob-evidence-title">Held-out test evaluation</div>
              <div className="ob-evidence-grid ob-evidence-grid-compact">
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Train split", value: `${pipeline.evaluation_splits.train_count} (${pct(pipeline.evaluation_splits.train_ratio)})` },
                    { label: "Validation",  value: `${pipeline.evaluation_splits.validation_count} (${pct(pipeline.evaluation_splits.validation_ratio)})` },
                    { label: "Held-out",    value: `${pipeline.evaluation_splits.test_count} (${pct(pipeline.evaluation_splits.test_ratio)})` },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
                <div className="ob-stats-row ob-evidence-stats">
                  {[
                    { label: "Dev accuracy",     value: pipeline.development_accuracy !== null ? pct(pipeline.development_accuracy) : "—" },
                    { label: "Final calibrated", value: pipeline.calibrated_final_accuracy !== null ? pct(pipeline.calibrated_final_accuracy) : "—" },
                    { label: "Held-out acc.",    value: pipeline.held_out_test_accuracy !== null ? pct(pipeline.held_out_test_accuracy) : "—" },
                    {
                      label: "Held-out balanced",
                      value: typeof pipeline.held_out_test_report.risk_metrics?.balanced_accuracy === "number"
                        ? pct(pipeline.held_out_test_report.risk_metrics.balanced_accuracy)
                        : "—",
                    },
                    {
                      label: "Held-out F1",
                      value: typeof pipeline.held_out_test_report.risk_metrics?.f1 === "number"
                        ? pipeline.held_out_test_report.risk_metrics.f1.toFixed(3)
                        : "—",
                    },
                  ].map(({ label, value }) => (
                    <div key={label} className="ob-stat-pill">
                      <span className="ob-stat-value">{value}</span>
                      <span className="ob-section-label">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="ob-note ob-note-accent">
              Strategy: {pipeline.threshold_calibration.strategy} — {pipeline.threshold_calibration.selection_reason}
            </div>

            <div className="ob-pipeline-box">
              <div className="ob-pipeline-box-title">
                <Sparkles size={14} style={{ display: "inline", marginRight: "0.4rem", color: "var(--accent)", verticalAlign: "middle" }} />
                Optional AI final-graph review
              </div>
              <p className="ob-pipeline-box-desc">
                Review the selected graph against merge, constraint, stability, parameter-learning, and held-out evidence before you promote anything live.
              </p>
              <button
                type="button"
                className="btn secondary ob-btn-full"
                onClick={handleSuggestFinalReview}
                disabled={aiReviewLoading !== null || loading || !pipeline}
              >
                {aiReviewLoading === "selected_graph" ? <Loader2 size={13} className="ob-spin" /> : <Sparkles size={13} />}
                Review final graph with AI
              </button>
              {(finalReview || (sessionId && hasAIReviewActivity)) && (
                <div style={{ marginTop: "0.85rem" }}>
                  <CollapsibleSection
                    title={`Final AI review workspace${finalReview ? ` (${finalReview.suggestions.length})` : ""}`}
                    defaultOpen={true}
                  >
                    <div className="ob-editor-stack">
                      {finalReview && (
                        <>
                          <AIReviewSuggestionList
                            review={finalReview}
                            loadingSuggestionId={aiDecisionLoadingId}
                            onApproveSuggestion={(suggestion) => void handleAIReviewDecision(finalReview, { kind: "single", suggestion }, "approved")}
                            onRejectSuggestion={(suggestion) => void handleAIReviewDecision(finalReview, { kind: "single", suggestion }, "rejected")}
                            onApproveGroup={(group) => void handleAIReviewDecision(finalReview, { kind: "group", group }, "approved")}
                            onRejectGroup={(group) => void handleAIReviewDecision(finalReview, { kind: "group", group }, "rejected")}
                            approvalMode="stage_structural"
                            stagedSuggestionIds={new Set(stagedFinalSuggestionIds)}
                            stagedGroupIds={new Set(stagedFinalGroupIds)}
                            onStageSuggestion={stageFinalSuggestion}
                            onUnstageSuggestion={unstageFinalSuggestion}
                            onStageGroup={stageFinalGroup}
                            onUnstageGroup={unstageFinalGroup}
                          />
                          {(stagedFinalSuggestionIds.length > 0 || stagedFinalGroupIds.length > 0) && (
                            <div className="ob-note ob-note-accent">
                              <div style={{ marginBottom: "0.55rem" }}>
                                {stagedFinalSuggestionIds.length + stagedFinalGroupIds.length} structural change selection{stagedFinalSuggestionIds.length + stagedFinalGroupIds.length === 1 ? "" : "s"} staged.
                                Apply them together when you are done reviewing the rest.
                              </div>
                              <div className="ob-action-row">
                                <button type="button" className="btn secondary sm" onClick={() => { setStagedFinalSuggestionIds([]); setStagedFinalGroupIds([]); }}>
                                  Clear staged
                                </button>
                                <button type="button" className="btn sm" onClick={() => void handleApplyStagedFinalReview()}>
                                  Apply staged changes
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      {sessionId && (
                        <AIReviewActivityPanel
                          history={aiReviewHistory}
                          loading={aiReviewHistoryLoading}
                          error={aiReviewHistoryError}
                          restoreLoading={aiRestoreLoading}
                          onRestoreLast={() => void handleRestoreLastAIVersion()}
                        />
                      )}
                    </div>
                  </CollapsibleSection>
                </div>
              )}
              </div>

            {/* Promotion */}
            {promotion ? (
              <div className="ob-winner-banner">
                <CheckCircle2 size={20} style={{ color: "var(--success)", flexShrink: 0 }} />
                <div>
                  <div className="ob-winner-title">
                    {promotionAction === "replace" ? "Live domain replaced" : "Live domain created"}: <strong>{promotion.domain_key}</strong>
                  </div>
                  <div className="ob-winner-reason">
                    Graph version {promotion.graph_version} is active. Holdout imported: {promotion.holdout_replay.imported_count}, reviewed: {promotion.holdout_replay.reviewed_count}, observed: {promotion.holdout_replay.observed_count}.
                  </div>
                </div>
              </div>
            ) : (
              <div className="ob-done-banner">
                <CheckCircle2 size={14} style={{ color: "var(--success)", flexShrink: 0 }} />
                The selected draft is ready for explicit promotion. Nothing live is created until you confirm below.
              </div>
            )}

            {!promotion && existingPromotedDomain && (
              <div className="ob-note ob-note-warning">
                A promoted live domain already exists for <strong>{existingPromotedDomain.key}</strong>. Confirming below will replace that runtime domain with this final onboarding graph.
              </div>
            )}

            <div className="ob-action-row ob-promotion-actions">
              <button type="button" className="btn secondary" onClick={handleRestart}>
                Onboard another
              </button>
              <div className="ob-promotion-primary">
                <label className="ob-checkbox-label ob-promotion-checkbox">
                  <input type="checkbox" checked={importHoldout} onChange={(e) => setImportHoldout(e.target.checked)} />
                  Seed the 40% held-out set into live history after promotion.
                </label>
                <button
                  type="button"
                  className="btn"
                  onClick={handlePromoteDomain}
                  disabled={loading || !!promotion}
                >
                  {loading && loadingLabel
                    ? <><Loader2 size={13} className="ob-spin" />{loadingLabel}</>
                    : existingPromotedDomain ? "Replace live domain" : "Create live domain"
                  }
                </button>
              </div>
            </div>

            <NavBar prev={8} onPrev={() => { setStep(8); setError(null); }} />
          </section>
        </div>
      )}
    </div>
  );
}

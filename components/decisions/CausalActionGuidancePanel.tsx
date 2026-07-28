import type { CausalActionGuidance } from "@/lib/types";

function formatPct(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatPts(value: number) {
  return `${(Math.abs(value) * 100).toFixed(1)} pts`;
}

function formatValue(value: number) {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(2);
}

function titleize(value: string) {
  return value.replaceAll("_", " ");
}

function isDiscreteCandidate(candidate: CausalActionGuidance["candidates"][number]) {
  return !!candidate.value_kind && candidate.value_kind !== "continuous";
}

function isCompoundCandidate(candidate: CausalActionGuidance["candidates"][number]) {
  return (candidate.intervention_set?.length ?? 0) > 1;
}

function isBinaryTransition(candidate: CausalActionGuidance["candidates"][number]) {
  if (candidate.value_kind !== "boolean") {
    return false;
  }
  const values = [candidate.current_value, candidate.suggested_value];
  return values.every((value) => Math.abs(value - Math.round(value)) < 1e-6 && (Math.round(value) === 0 || Math.round(value) === 1));
}

function getDisplayValue(
  value: number,
  displayValue?: string | null,
) {
  return displayValue || formatValue(value);
}

function getCandidateStatus(candidate: CausalActionGuidance["candidates"][number]) {
  const outcomeChanged = candidate.intervened_outcome !== candidate.baseline_outcome;
  if (outcomeChanged) {
    return {
      label: "Outcome-changing candidate",
      tone: "success" as const,
      description: `Modeled intervention changes the projected outcome from ${candidate.baseline_outcome} to ${candidate.intervened_outcome}.`,
    };
  }
  return {
    label: "Risk-reducing candidate",
    tone: "neutral" as const,
    description: `Modeled intervention reduces risk, but the projected outcome remains ${candidate.intervened_outcome}.`,
  };
}

function getActionabilityLabel(actionabilityClass?: string | null) {
  if (actionabilityClass === "direct_action") return "Direct action";
  if (actionabilityClass === "workflow_signal") return "Workflow lever";
  if (actionabilityClass === "context_signal") return "Routing signal";
  if (actionabilityClass === "historical_prior") return "History signal";
  if (actionabilityClass === "compound_action") return "Combined action";
  return "Operational signal";
}

export function CausalActionGuidancePanel({ guidance }: { guidance: CausalActionGuidance | null }) {
  if (!guidance || guidance.candidates.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-title">No causal action guidance available</div>
        <div className="empty-state-desc">
          This decision did not produce a stronger graph-surgery intervention than the observed baseline.
        </div>
      </div>
    );
  }

  const best = guidance.candidates[0];
  const bestStatus = getCandidateStatus(best);
  const bestIsBinary = isBinaryTransition(best);
  const bestIsDiscrete = isDiscreteCandidate(best);
  const bestIsCompound = isCompoundCandidate(best);
  const bestCurrentText = getDisplayValue(best.current_value, best.current_display_value);
  const bestSuggestedText = getDisplayValue(best.suggested_value, best.suggested_display_value);

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div
        className="panel-inset"
        style={{
          display: "grid",
          gap: "0.45rem",
          borderColor: "color-mix(in srgb, var(--accent) 20%, var(--line))",
          background: "color-mix(in srgb, var(--accent) 5%, var(--panel))",
        }}
      >
        <div className="page-kicker">How To Read This</div>
        <div style={{ fontSize: "0.9rem", lineHeight: 1.65 }}>
          Causal Action Guidance is advisory. It ranks modeled intervention scenarios using graph surgery and
          shows where risk is most sensitive. It does not replace the live decision or imply an immediate direct action.
        </div>
      </div>

      <div className="panel-inset" style={{ display: "grid", gap: "0.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
          <div>
            <div className="page-kicker" style={{ marginBottom: "0.25rem" }}>Highest-Impact Candidate</div>
            <div style={{ fontSize: "1.05rem", fontWeight: 700 }}>{best.variable_label || titleize(best.variable)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Modeled risk change</div>
            <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--success)" }}>
              {formatPts(best.probability_delta)}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <StatusPill label={bestStatus.label} tone={bestStatus.tone} />
          <StatusPill label={getActionabilityLabel(best.actionability_class)} tone="neutral" />
          <StatusPill label="Advisory only" tone="neutral" />
        </div>
        <div style={{ fontSize: "0.9rem", lineHeight: 1.6 }}>{guidance.best_lever_summary}</div>
        {best.operator_guidance && (
          <div style={{ fontSize: "0.82rem", color: "var(--foreground)", lineHeight: 1.6 }}>{best.operator_guidance}</div>
        )}
        <div style={{ fontSize: "0.82rem", color: "var(--muted)", lineHeight: 1.6 }}>{bestStatus.description}</div>
        {best.actionability_reason && (
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.55 }}>{best.actionability_reason}</div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.65rem" }}>
          <Metric label="Baseline risk" value={formatPct(guidance.baseline_probability)} />
          <Metric label="Projected risk under intervention" value={formatPct(best.intervened_probability)} />
          <Metric
            label={bestIsCompound ? "Modeled coordinated state" : bestIsDiscrete ? "Modeled state transition" : "Modeled target state"}
            value={bestIsDiscrete || bestIsCompound ? `${bestCurrentText} → ${bestSuggestedText}` : bestSuggestedText}
          />
          <Metric label="Projected outcome" value={best.intervened_outcome} />
          <Metric label="Method" value={humanizeMethod(guidance.method)} />
        </div>
      </div>

      <div style={{ display: "grid", gap: "0.8rem" }}>
        {guidance.candidates.map((candidate) => {
          const status = getCandidateStatus(candidate);
          const isBinary = isBinaryTransition(candidate);
          const isDiscrete = isDiscreteCandidate(candidate);
          const isCompound = isCompoundCandidate(candidate);
          const currentText = getDisplayValue(candidate.current_value, candidate.current_display_value);
          const suggestedText = getDisplayValue(candidate.suggested_value, candidate.suggested_display_value);
          return (
            <div key={`${candidate.variable}:${candidate.operational_priority_rank}`} className="panel-inset" style={{ display: "grid", gap: "0.65rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                <div>
                  <div className="page-kicker" style={{ marginBottom: "0.2rem" }}>
                    Priority {candidate.operational_priority_rank}
                  </div>
                  <div style={{ fontSize: "0.98rem", fontWeight: 700 }}>{candidate.variable_label || titleize(candidate.variable)}</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Modeled risk change</div>
                  <div style={{ fontWeight: 700, color: "var(--success)" }}>
                    {formatPts(candidate.probability_delta)}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <StatusPill label={status.label} tone={status.tone} />
                <StatusPill label={getActionabilityLabel(candidate.actionability_class)} tone="neutral" />
                <StatusPill label="Modeled scenario" tone="neutral" />
              </div>

              <div style={{ fontSize: "0.88rem", lineHeight: 1.6 }}>{candidate.summary}</div>
              {candidate.operator_guidance && (
                <div style={{ fontSize: "0.82rem", lineHeight: 1.6 }}>{candidate.operator_guidance}</div>
              )}
              <div style={{ fontSize: "0.82rem", color: "var(--muted)", lineHeight: 1.6 }}>{status.description}</div>
              {candidate.actionability_reason && (
                <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.55 }}>{candidate.actionability_reason}</div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.65rem" }}>
                <Metric label="Observed state" value={currentText} />
                <Metric
                  label={isCompound ? "Modeled coordinated state" : isDiscrete ? "Modeled state transition" : "Modeled target state"}
                  value={isDiscrete || isCompound ? `${currentText} → ${suggestedText}` : suggestedText}
                />
                <Metric
                  label={isCompound ? "Coordinated shift" : isBinary ? "State toggle" : isDiscrete ? "State transition" : "State shift"}
                  value={isCompound ? `${(candidate.relative_change * 100).toFixed(1)}% joint shift` : isBinary ? "Binary state change" : isDiscrete ? "Discrete state change" : `${(candidate.relative_change * 100).toFixed(1)}%`}
                />
                <Metric label="Projected outcome" value={candidate.intervened_outcome} />
              </div>

              {(candidate.adjustment_set.length > 0 || candidate.causal_paths.length > 0) && (
                <div style={{ display: "grid", gap: "0.45rem" }}>
                  {candidate.adjustment_set.length > 0 && (
                    <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>
                      Adjustment set: <strong style={{ color: "var(--foreground)" }}>{candidate.adjustment_set.join(", ")}</strong>
                    </div>
                  )}
                  {candidate.causal_paths.length > 0 && (
                    <div style={{ display: "grid", gap: "0.25rem" }}>
                      <div style={{ fontSize: "0.82rem", color: "var(--muted)" }}>Impacted causal paths</div>
                      {candidate.causal_paths.map((path) => (
                        <div key={path} style={{ fontSize: "0.82rem", color: "var(--foreground)" }}>{path}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function humanizeMethod(value: string) {
  if (value === "graph_surgery_interventional_scan.v1") {
    return "Graph surgery";
  }
  return titleize(value.replaceAll(".", " "));
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        padding: "0.7rem 0.8rem",
        border: "1px solid var(--line)",
        background: "var(--panel)",
        display: "grid",
        gap: "0.2rem",
      }}
    >
      <div style={{ fontSize: "0.74rem", color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: "0.92rem", fontWeight: 700 }}>{value}</div>
    </div>
  );
}

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "success" | "neutral";
}) {
  const styles =
    tone === "success"
      ? {
          color: "var(--success)",
          border: "1px solid color-mix(in srgb, var(--success) 24%, var(--line))",
          background: "color-mix(in srgb, var(--success) 10%, var(--panel))",
        }
      : {
          color: "var(--muted)",
          border: "1px solid var(--line)",
          background: "color-mix(in srgb, var(--panel-strong) 70%, transparent)",
        };
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "0.24rem 0.5rem",
        borderRadius: "999px",
        fontSize: "0.74rem",
        fontWeight: 700,
        letterSpacing: "0.01em",
        ...styles,
      }}
    >
      {label}
    </div>
  );
}

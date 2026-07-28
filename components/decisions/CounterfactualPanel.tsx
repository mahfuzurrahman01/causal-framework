import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { Counterfactual } from "@/lib/types";

const OUTCOME_RANK: Record<string, number> = {
  APPROVE: 0,
  NON_ADVERSE: 0,
  ESCALATE: 1,
  DENY: 2,
  ADVERSE: 2,
};

function getDirection(original: string, counterfactual: string): "improve" | "degrade" | "neutral" {
  const orig = OUTCOME_RANK[original.toUpperCase()] ?? 1;
  const cf   = OUTCOME_RANK[counterfactual.toUpperCase()] ?? 1;
  if (cf < orig) return "improve";
  if (cf > orig) return "degrade";
  return "neutral";
}

function formatVar(v: string) {
  return v.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function isDiscreteCounterfactual(item: Counterfactual) {
  return !!item.value_kind && item.value_kind !== "continuous";
}

function isCompoundCounterfactual(item: Counterfactual) {
  return (item.intervention_set?.length ?? 0) > 1;
}

function formatNum(n: number) {
  if (Math.abs(n) >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

interface CardProps { item: Counterfactual; index: number }

function CounterfactualCard({ item, index }: CardProps) {
  const dir = getDirection(item.original_outcome, item.counterfactual_outcome);
  const orig = item.original_value;
  const cfv  = item.counterfactual_value;
  const isDiscrete = isDiscreteCounterfactual(item);
  const isCompound = isCompoundCounterfactual(item);
  const variableLabel = item.variable_label || formatVar(item.variable);
  const originalText = item.original_display_value || formatNum(orig);
  const counterfactualText = item.counterfactual_display_value || formatNum(cfv);

  return (
    <div key={`${item.variable}-${index}`} className={`cf-card ${dir}`}>
      <div className="cf-card-header">
        <div className="cf-variable">{variableLabel}</div>
        <div className="cf-badges">
          {dir === "improve" && (
            <span className="badge-pill improve">
              <TrendingUp size={11} />
              Improvement
            </span>
          )}
          {dir === "degrade" && (
            <span className="badge-pill degrade">
              <TrendingDown size={11} />
              Risk escalation
            </span>
          )}
          {dir === "neutral" && (
            <span className="badge-pill neutral">
              <Minus size={11} />
              Lateral shift
            </span>
          )}
          <span className={`badge ${item.counterfactual_outcome.toLowerCase()}`}>
            → {item.counterfactual_outcome}
          </span>
        </div>
      </div>

      <div className="cf-value-row">
        <span className="cf-original">{originalText}</span>
        <span className="cf-arrow">→</span>
        <span className="cf-new">{counterfactualText}</span>
        {!isDiscrete && !isCompound && (
          <span className="cf-delta">
            ({cfv > orig ? "+" : ""}{formatNum(cfv - orig)})
          </span>
        )}
        {(isDiscrete || isCompound) && (
          <span className="cf-delta">
            {isCompound ? "(modeled coordinated change)" : "(modeled state change)"}
          </span>
        )}
      </div>

      {item.narrative && (
        <div className="cf-narrative">{item.narrative}</div>
      )}
    </div>
  );
}

interface Props { items: Counterfactual[] }

export function CounterfactualPanel({ items }: Props) {
  const flipItems = items.filter((item) => item.counterfactual_outcome !== item.original_outcome);
  const lateralItems = items.filter((item) => item.counterfactual_outcome === item.original_outcome);

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <svg className="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        </svg>
        <div className="empty-state-title">No counterfactuals</div>
        <div className="empty-state-desc">No minimal interventions could be found that flip this decision outcome.</div>
      </div>
    );
  }

  return (
    <div className="cf-panel-stack">
      {flipItems.length > 0 ? (
        <div className="cf-section">
          <div className="cf-section-header">
            <div className="section-label">Outcome-Flip Interventions</div>
            <div className="section-desc">
              These changes cross the active decision threshold and change the outcome.
            </div>
          </div>
          <div className="cf-grid">
            {flipItems.map((item, index) => <CounterfactualCard key={`${item.variable}-${index}`} item={item} index={index} />)}
          </div>
        </div>
      ) : null}

      {lateralItems.length > 0 ? (
        <div className="cf-section">
          <div className="cf-section-header">
            <div className="section-label">
              {flipItems.length > 0 ? "Non-Flipping Risk Shifts" : "No Outcome Flip Found Within Allowed Ranges"}
            </div>
            <div className="section-desc">
              {flipItems.length > 0
                ? "These changes move the score materially but still remain on the same side of the active threshold."
                : "The system did not find a true outcome flip within the allowed intervention ranges, so it is showing the strongest non-flipping score shifts instead."}
            </div>
          </div>
          <div className="cf-grid">
            {lateralItems.map((item, index) => <CounterfactualCard key={`${item.variable}-${flipItems.length + index}`} item={item} index={flipItems.length + index} />)}
          </div>
        </div>
      ) : null}
    </div>
  );
}

import { useDomains } from "@/components/domain/DomainProvider";
import type { DecisionResponse } from "@/lib/types";

function outcomeClass(outcome: string) {
  if (outcome === "APPROVE" || outcome === "NON_ADVERSE") return "approve";
  if (outcome === "DENY" || outcome === "ADVERSE") return "deny";
  return "escalate";
}

function primaryVerifierStatus(result: DecisionResponse["verifier_result"]) {
  if (result.mode === "disabled") return "Disabled";
  if (result.mode === "unavailable") return "Unavailable";
  return result.flagged ? "Flagged" : "Clear";
}

/**
 * Stats-only header displayed at the top of the decision detail page.
 * The full content (proof, chain, counterfactuals) is rendered in tabbed sections.
 */
export function DecisionResult({ decision }: { decision: DecisionResponse }) {
  const { getDomainLabel, getDomain } = useDomains();
  const domain = getDomain(decision.domain_key);
  const conf  = (decision.confidence * 100).toFixed(1);
  const risk  = (decision.default_probability * 100).toFixed(1);
  const cls   = outcomeClass(decision.outcome);
  const explanationHeading = domain?.regulatory_mode_default === "NONE" ? "Policy Explanation" : "Regulatory Explanation";
  const riskCls = parseFloat(risk) > 60 ? "high" : parseFloat(risk) > 35 ? "medium" : "low";

  return (
    <div className="decision-result-grid">
      {/* Hero outcome row */}
      <div className="decision-outcome-hero">
        <div className="decision-hero-row">
          <span className={`decision-outcome-badge-xl ${cls}`}>{decision.outcome}</span>
          <div>
            <div className="page-kicker page-kicker-inline">
              {getDomainLabel(decision.domain_key)} · {decision.graph_version}
            </div>
          </div>
        </div>

        <div className="decision-stats-grid decision-stats-full">
          <div className="stat-cell">
            <div className="stat-cell-label">Confidence</div>
            <div className="stat-cell-value">{conf}%</div>
            <div className="metric-bar">
              <div
                className={`metric-bar-fill ${parseFloat(conf) < 40 ? "warning" : "success"}`}
                style={{ width: `${conf}%` }}
              />
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">Risk Score</div>
            <div className={`stat-cell-value risk-stat-value ${riskCls}`}>{risk}%</div>
            <div className="metric-bar">
              <div
                className={`metric-bar-fill ${riskCls === "high" ? "danger" : riskCls === "medium" ? "warning" : "success"}`}
                style={{ width: `${risk}%` }}
              />
            </div>
          </div>
          <div className="stat-cell">
            <div className="stat-cell-label">Latency</div>
            <div className="stat-cell-value">
              {decision.latency_ms}<span className="unit-label">ms</span>
            </div>
          </div>
          {decision.verifier_result && (
            <div className={`stat-cell${decision.verifier_result.flagged ? " flagged" : ""}`}>
              <div className="stat-cell-label">Verifier</div>
              <div className={`stat-cell-value verifier-value ${
                decision.verifier_result.mode === "disabled" || decision.verifier_result.mode === "unavailable"
                  ? "warning"
                  : decision.verifier_result.flagged
                    ? "flagged"
                    : "clear"
              }`}>
                {primaryVerifierStatus(decision.verifier_result)}
              </div>
              <div className="stat-cell-sub">{(decision.verifier_result.score * 100).toFixed(0)}% score</div>
            </div>
          )}
        </div>
      </div>

      {/* Explanations */}
      <div className="explanation-stack">
        {decision.causal_explanation && (
          <div className="panel-inset">
            <div className="explanation-kicker">Causal Explanation</div>
            <div className="explanation-body">{decision.causal_explanation}</div>
          </div>
        )}
        {decision.regulatory_explanation && (
          <div className="panel-inset">
            <div className="explanation-kicker">{explanationHeading}</div>
            <div className="explanation-body">{decision.regulatory_explanation}</div>
          </div>
        )}
      </div>
    </div>
  );
}

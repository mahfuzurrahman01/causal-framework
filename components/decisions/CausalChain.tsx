import type { CausalChainStep } from "@/lib/types";

function formatNode(v: string) {
  return v.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function strengthClass(s: number) {
  return s >= 0 ? "positive" : "negative";
}

interface Props { steps: CausalChainStep[] }

export function CausalChain({ steps }: Props) {
  if (steps.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-title">No causal chain available</div>
      </div>
    );
  }

  const maxAbs = Math.max(...steps.map((s) => Math.abs(s.strength)), 0.01);

  return (
    <div className="causal-chain-list">
      {steps.map((step, index) => {
        const abs = Math.abs(step.strength);
        const pct = Math.round((abs / maxAbs) * 100);
        const cls = strengthClass(step.strength);

        return (
          <div key={`${step.cause}-${step.effect}-${index}`} className="causal-chain-row">
            <div className="causal-chain-path">
              <span className="causal-chain-node">{formatNode(step.cause)}</span>
              <span className="causal-chain-arrow">→</span>
              <span className="causal-chain-node">{formatNode(step.effect)}</span>
            </div>

            <span className={`strength-label ${cls}`}>
              {step.strength >= 0 ? "+" : ""}{step.strength.toFixed(2)}
            </span>

            <div className="causal-chain-meta">
              <div className="strength-bar-wrap">
                <div
                  className={`strength-bar-fill ${cls}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div style={{ fontSize: "0.72rem", color: "var(--muted)", marginTop: "0.18rem" }}>
                {step.mechanism}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

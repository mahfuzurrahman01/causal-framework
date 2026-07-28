import { AlertTriangle, CheckCircle, ShieldAlert, ShieldCheck } from "lucide-react";
import type { VerifierResult } from "@/lib/types";

function ScoreRing({ score, flagged }: { score: number; flagged: boolean }) {
  const cls = flagged ? "flagged" : "clear";
  return (
    <div className={`verifier-score-ring ${cls}`}>
      {(score * 100).toFixed(0)}
    </div>
  );
}

interface Props {
  primaryVerifier: VerifierResult;
  secondaryVerifier?: VerifierResult | null;
  primaryMode?: string | null;
  disagreement?: boolean;
}

function getNumericMetadata(result: VerifierResult | null | undefined, key: string) {
  const value = result?.metadata?.[key];
  return typeof value === "number" ? value : null;
}

function getStringMetadata(result: VerifierResult | null | undefined, key: string) {
  const value = result?.metadata?.[key];
  return typeof value === "string" ? value : null;
}

function formatShadowMetric(value: number) {
  const magnitude = Math.abs(value);
  if (magnitude === 0) return "0.0000";
  if (magnitude >= 0.01) return value.toFixed(2);
  if (magnitude >= 0.0001) return value.toFixed(4);
  return value.toFixed(6);
}

function getVerifierCardLabel(result: VerifierResult | null | undefined, fallbackMode?: string | null) {
  const mode = String(result?.mode ?? fallbackMode ?? "").toLowerCase();
  const modelType = String(result?.metadata?.model_type ?? "");
  const featureSpace = String(result?.metadata?.feature_space ?? "");
  const runtimeBackend = String(result?.metadata?.runtime_backend ?? "");
  if (mode === "heuristic") return "Heuristic Verifier";
  if (mode === "disabled") return "Disabled Verifier";
  if (mode === "unavailable") return "Unavailable Verifier";
  if (modelType === "energy_v2_multimodal") {
    return runtimeBackend === "energy_service" ? "Energy Multimodal (service)" : "Energy Multimodal";
  }
  if (modelType === "ebm_classifier" && featureSpace === "runtime_parity_v1") return "EBM Runtime Parity";
  if (modelType === "ebm_classifier") return "EBM Classifier";
  if (modelType === "linear_logistic") return "Linear Shadow Model";
  if (mode === "shadow") return "Shadow Verifier";
  return "Verifier";
}

function getVerifierStatus(result: VerifierResult) {
  if (result.mode === "disabled") return "Disabled";
  if (result.mode === "unavailable") return "Unavailable";
  return result.flagged ? "Flagged" : "Clear";
}

function cardTone(result: VerifierResult) {
  if (result.mode === "disabled" || result.mode === "unavailable") return "";
  return result.flagged ? "flagged" : "clear";
}

function renderMeta(result: VerifierResult) {
  const threshold = getNumericMetadata(result, "threshold");
  const energy = getNumericMetadata(result, "energy");
  const runtimeBackend = getStringMetadata(result, "runtime_backend");
  return (
    <>
      <div className="verifier-meta">
        Score: {formatShadowMetric(result.score)}
        {result.metadata?.model_version ? ` · ${String(result.metadata.model_version)}` : ""}
      </div>
      {(threshold !== null || energy !== null || runtimeBackend) && (
        <div className="verifier-meta">
          {runtimeBackend ? `Runtime: ${runtimeBackend}` : ""}
          {runtimeBackend && (threshold !== null || energy !== null) ? " · " : ""}
          {threshold !== null ? `Threshold: ${formatShadowMetric(threshold)}` : ""}
          {threshold !== null && energy !== null ? " · " : ""}
          {energy !== null ? `Raw energy: ${formatShadowMetric(energy)}` : ""}
        </div>
      )}
    </>
  );
}

function VerifierCard({ title, result }: { title: string; result: VerifierResult }) {
  const disabledLike = result.mode === "disabled" || result.mode === "unavailable";
  return (
    <div className={`verifier-card ${cardTone(result)}`}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.25rem" }}>
        {disabledLike ? (
          <AlertTriangle size={14} style={{ color: "var(--warning)" }} />
        ) : result.flagged ? (
          <ShieldAlert size={14} style={{ color: "var(--danger)" }} />
        ) : (
          <ShieldCheck size={14} style={{ color: "var(--success)" }} />
        )}
        <div className="verifier-name">{title}</div>
      </div>
      <div className="verifier-score-row">
        <ScoreRing score={result.score} flagged={result.flagged} />
        <div>
          <div className="verifier-status">{getVerifierStatus(result)}</div>
          {renderMeta(result)}
        </div>
      </div>
      {result.flag_reason && (
        <div className="verifier-meta" style={{ color: result.flagged ? "var(--danger)" : "var(--muted)" }}>
          {result.flag_reason}
        </div>
      )}
    </div>
  );
}

export function VerifierBadge({ primaryVerifier, secondaryVerifier, primaryMode, disagreement }: Props) {
  const primaryLabel = `Primary · ${getVerifierCardLabel(primaryVerifier, primaryMode)}`;
  const secondaryLabel = secondaryVerifier ? `Secondary · ${getVerifierCardLabel(secondaryVerifier)}` : null;

  return (
    <div style={{ display: "grid", gap: "0.65rem" }}>
      <div className="verifier-grid">
        <VerifierCard title={primaryLabel} result={primaryVerifier} />
        {secondaryVerifier ? (
          <VerifierCard title={secondaryLabel ?? "Secondary Verifier"} result={secondaryVerifier} />
        ) : null}
      </div>

      {secondaryVerifier && disagreement && primaryVerifier.mode !== "disabled" && primaryVerifier.mode !== "unavailable" && (
        <div className="verifier-agreement disagree">
          <AlertTriangle size={14} />
          Secondary verifier disagrees with the current primary verifier assessment.
        </div>
      )}
    </div>
  );
}

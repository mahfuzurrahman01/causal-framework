"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Loader,
  RefreshCw,
  XCircle,
} from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import { getSession } from "@/lib/auth";
import type {
  EnergyComparisonReportResponse,
  GraphQualitySummaryResponse,
  Job,
  VerifierArtifactItem,
  VerifierBenchmarkReportResponse,
} from "@/lib/types";

type VerifierModelFamily = "ebm_classifier" | "ebm_runtime_parity_v1" | "energy_v2_multimodal";
type ArtifactFamilyKey = "ebm_classifier" | "ebm_runtime_parity_v1" | "energy_v2_multimodal";

function splitVersionLabel(label: string): { head: string; tail: string } {
  const m = label.match(/^(v[\d]+(?:\.[\d]+)*)(.*)$/);
  if (!m) return { head: label, tail: "" };
  const head = m[1];
  const rest = m[2].replace(/^[-_.]/, "");
  const hashMatch = rest.match(/[a-f0-9]{6,}/i);
  const tail = hashMatch ? hashMatch[0].slice(0, 8) : rest.slice(0, 10);
  return { head, tail };
}

function fmt(value: number | null, digits = 4) {
  return value === null ? "n/a" : value.toFixed(digits);
}

function fmtPct(value: number | null, digits = 1) {
  return value === null ? "n/a" : `${(value * 100).toFixed(digits)}%`;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function metricRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function normalizePath(value: string | null | undefined): string {
  return (value ?? "").replaceAll("/", "\\").toLowerCase();
}

function artifactFamily(item: VerifierArtifactItem): ArtifactFamilyKey {
  if (item.model_type === "energy_v2_multimodal") {
    return "energy_v2_multimodal";
  }
  if (item.feature_space === "runtime_parity_v1") {
    return "ebm_runtime_parity_v1";
  }
  return "ebm_classifier";
}

function familyLabel(family: ArtifactFamilyKey): string {
  if (family === "energy_v2_multimodal") {
    return "Multimodal Energy";
  }
  if (family === "ebm_runtime_parity_v1") {
    return "Runtime Parity EBM";
  }
  return "EBM Classifier";
}

function familyDescription(family: ArtifactFamilyKey): string {
  if (family === "energy_v2_multimodal") {
    return "Multimodal shadow verifier using tabular + reasoning signals.";
  }
  if (family === "ebm_runtime_parity_v1") {
    return "Runtime input parity verifier trained against real observed benchmark rows.";
  }
  return "Legacy plausibility EBM trained from shadow feature space.";
}

function artifactDisplayName(item: VerifierArtifactItem) {
  return item.model_version ?? item.artifact_path.split("\\").at(-1) ?? item.artifact_path;
}

function familyOrder(family: ArtifactFamilyKey): number {
  if (family === "ebm_classifier") return 0;
  if (family === "ebm_runtime_parity_v1") return 1;
  return 2;
}

function artifactPrimaryMetrics(item: VerifierArtifactItem) {
  const metrics = item.metrics ?? {};
  const realBalanced = asNumber(metrics.real_test_balanced_accuracy);
  const realF1 = asNumber(metrics.real_test_f1);
  const realRocAuc = asNumber(metrics.real_test_roc_auc);
  const realThreshold =
    asNumber(metrics.real_threshold_threshold) ??
    asNumber(metrics.pair_threshold_threshold) ??
    asNumber(metrics.threshold_threshold);
  const pairAccuracy = asNumber(metrics.test_pair_accuracy);
  const finalTrainLoss = asNumber(metrics.final_train_loss);
  const validationBalanced = asNumber(metrics.real_validation_balanced_accuracy);
  const validationF1 = asNumber(metrics.real_validation_f1);
  const validationPositives = asNumber(metrics.real_validation_positive_rows);
  const testPositives = asNumber(metrics.real_test_positive_rows);
  const warnings = Array.isArray(metrics.warnings) ? metrics.warnings.filter((v): v is string => typeof v === "string") : [];

  return {
    realBalanced,
    realF1,
    realRocAuc,
    realThreshold,
    pairAccuracy,
    finalTrainLoss,
    validationBalanced,
    validationF1,
    validationPositives,
    testPositives,
    warnings,
  };
}

function latestArtifactForFamily(items: VerifierArtifactItem[], family: ArtifactFamilyKey): VerifierArtifactItem | null {
  const matches = items.filter((item) => artifactFamily(item) === family);
  return matches.find((item) => item.active) ?? matches[0] ?? null;
}

function readEnergyModelSummary(report: EnergyComparisonReportResponse) {
  const entries = Object.entries(report.models ?? {});
  if (entries.length === 0) {
    return null;
  }
  const preferred =
    entries.find(([name]) => name === "energy_v2_multimodal") ??
    entries.find(([name]) => name === "multimodal_energy") ??
    entries[0];
  return { name: preferred[0], model: preferred[1] };
}

function JobRow({ job, onDone }: { job: Job; onDone: (job: Job) => void }) {
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [live, setLive] = useState(job);

  useEffect(() => {
    if (live.status === "done" || live.status === "failed") return;
    pollRef.current = setInterval(async () => {
      try {
        const updated = await api.ops.getJob(live.id);
        setLive(updated);
        if (updated.status === "done" || updated.status === "failed") {
          clearInterval(pollRef.current!);
          onDone(updated);
        }
      } catch {
        clearInterval(pollRef.current!);
      }
    }, 2500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [live.id, live.status, onDone]);

  const iconCls =
    live.status === "done"
      ? "job-row-icon success"
      : live.status === "failed"
        ? "job-row-icon danger"
        : "job-row-icon accent spin";

  const Icon = live.status === "done" ? CheckCircle : live.status === "failed" ? XCircle : Loader;

  return (
    <div className="job-row">
      <Icon size={13} className={iconCls} />
      <span className="job-row-label">
        <strong>{live.job_type}</strong>
        {live.params?.domain_key ? ` · ${String(live.params.domain_key)}` : ""}
      </span>
      <span className="job-row-status">
        {live.status === "running" ? `${live.stage ?? ""} ${live.progress}%` : live.status}
      </span>
      {live.status === "failed" && live.error && <span className="job-row-error">{live.error.slice(0, 60)}</span>}
    </div>
  );
}

const VERIFIER_STAGES: Record<string, { label: string; step: number }> = {
  export_dataset: { label: "Export balanced dataset", step: 1 },
  train_ebm: { label: "Train EBM", step: 2 },
  train_energy: { label: "Train Energy", step: 2 },
  update_catalog: { label: "Update artifact catalog", step: 3 },
  complete: { label: "Done", step: 4 },
};

function PipelineSteps({ stage, status, modelFamily }: { stage: string | null; status: string; modelFamily: VerifierModelFamily }) {
  const usesEnergy = modelFamily === "energy_v2_multimodal";
  const steps = [
    { key: "export_dataset", label: "Export balanced dataset" },
    { key: usesEnergy ? "train_energy" : "train_ebm", label: usesEnergy ? "Train Energy" : "Train EBM" },
    { key: "update_catalog", label: "Update catalog" },
  ];
  const currentStep = stage ? (VERIFIER_STAGES[stage]?.step ?? 0) : 0;

  return (
    <div className="pipeline-steps">
      {steps.map((step, index) => {
        const stepNum = index + 1;
        const done = status === "done" || currentStep > stepNum;
        const active = status === "running" && currentStep === stepNum;
        const cls = done ? "done" : active ? "active" : "pending";
        return (
          <span key={step.key} className={`pipeline-step ${cls}`}>
            {stepNum}. {step.label}
          </span>
        );
      })}
    </div>
  );
}

export default function EvaluationPage() {
  const { domains, getDomainLabel } = useDomains();
  const [selectedDomainKey, setSelectedDomainKey] = useState("");

  const [graphSummary, setGraphSummary] = useState<GraphQualitySummaryResponse | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [verifierReport, setVerifierReport] = useState<VerifierBenchmarkReportResponse | null>(null);
  const [verifierReportError, setVerifierReportError] = useState<string | null>(null);
  const [energyReport, setEnergyReport] = useState<EnergyComparisonReportResponse | null>(null);
  const [energyReportError, setEnergyReportError] = useState<string | null>(null);

  const [vModelFamily, setVModelFamily] = useState<VerifierModelFamily>("ebm_classifier");
  const [vMaxRounds, setVMaxRounds] = useState(500);
  const [vEpochs, setVEpochs] = useState(12);
  const [vBatchSize, setVBatchSize] = useState(32);
  const [vReasoningBackend, setVReasoningBackend] = useState<"hashing_text_batch" | "transformer">("hashing_text_batch");
  const [vReasoningModelName, setVReasoningModelName] = useState("distilbert-base-uncased");
  const [activateOnSuccess, setActivateOnSuccess] = useState(false);
  const [vLaunching, setVLaunching] = useState(false);
  const [vError, setVError] = useState<string | null>(null);
  const [vJob, setVJob] = useState<Job | null>(null);
  const [vExpanded, setVExpanded] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [artifacts, setArtifacts] = useState<VerifierArtifactItem[]>([]);
  const [artifactsLoading, setArtifactsLoading] = useState(false);
  const [artifactError, setArtifactError] = useState<string | null>(null);
  const [selectedArtifactPath, setSelectedArtifactPath] = useState("");
  const [activatingArtifact, setActivatingArtifact] = useState(false);

  const [verifierEvalJobs, setVerifierEvalJobs] = useState<Job[]>([]);
  const [verifierEvalLaunching, setVerifierEvalLaunching] = useState(false);
  const [energyEvalJobs, setEnergyEvalJobs] = useState<Job[]>([]);
  const [energyEvalLaunching, setEnergyEvalLaunching] = useState(false);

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

  useEffect(() => {
    if (domains.length === 0) return;
    if (!selectedDomainKey || !domains.some((domain) => domain.key === selectedDomainKey)) {
      setSelectedDomainKey(domains[0].key);
    }
  }, [domains, selectedDomainKey]);

  const domainOptions = domains.map((domain) => ({ value: domain.key, label: domain.label }));
  const resolvedDomainKey = selectedDomainKey || domains[0]?.key || "";

  const loadGraphSummary = useCallback(async (domainKey: string) => {
    if (!domainKey) return;
    const result = await api.graph.quality(domainKey);
    setGraphSummary(result);
    setGraphError(null);
  }, []);

  const loadVerifierArtifacts = useCallback(async (domainKey: string) => {
    if (!domainKey) return;
    setArtifactsLoading(true);
    setArtifactError(null);
    try {
      const result = await api.evaluation.verifierArtifacts(domainKey);
      setArtifacts(result.items);
      const active = result.items.find((item) => item.active);
      setSelectedArtifactPath(active?.artifact_path || result.items[0]?.artifact_path || "");
    } catch (err) {
      setArtifacts([]);
      setSelectedArtifactPath("");
      setArtifactError(err instanceof Error ? err.message : "Failed to load verifier artifacts");
    } finally {
      setArtifactsLoading(false);
    }
  }, []);

  const loadVerifierReport = useCallback(async () => {
    const result = await api.evaluation.verifierReport();
    setVerifierReport(result);
    setVerifierReportError(null);
  }, []);

  const loadEnergyReport = useCallback(async (domainKey: string) => {
    if (!domainKey) return;
    const result = await api.evaluation.energyReport(domainKey);
    setEnergyReport(result);
    setEnergyReportError(null);
  }, []);

  useEffect(() => {
    if (!resolvedDomainKey) return;
    let cancelled = false;

    loadGraphSummary(resolvedDomainKey).catch((err) => {
      if (!cancelled) setGraphError(err instanceof Error ? err.message : "Failed to load graph quality");
    });
    loadVerifierArtifacts(resolvedDomainKey).catch(() => {
      /* handled in loader */
    });
    loadVerifierReport().catch((err) => {
      if (!cancelled) setVerifierReportError(err instanceof Error ? err.message : "No verifier evaluation report found");
    });
    loadEnergyReport(resolvedDomainKey).catch((err) => {
      if (!cancelled) setEnergyReportError(err instanceof Error ? err.message : "No energy evaluation report found");
      if (!cancelled) setEnergyReport(null);
    });

    return () => {
      cancelled = true;
    };
  }, [loadEnergyReport, loadGraphSummary, loadVerifierArtifacts, loadVerifierReport, resolvedDomainKey]);

  const activeGraphVersion = useMemo(
    () => graphSummary?.versions.find((item) => item.is_active) ?? graphSummary?.versions[0] ?? null,
    [graphSummary],
  );

  const selectedArtifact = useMemo(
    () => artifacts.find((item) => item.artifact_path === selectedArtifactPath) ?? null,
    [artifacts, selectedArtifactPath],
  );

  const groupedArtifacts = useMemo(() => {
    const groups = new Map<ArtifactFamilyKey, VerifierArtifactItem[]>();
    for (const item of artifacts) {
      const family = artifactFamily(item);
      const existing = groups.get(family) ?? [];
      existing.push(item);
      groups.set(family, existing);
    }
    return Array.from(groups.entries()).sort(([left], [right]) => familyOrder(left) - familyOrder(right));
  }, [artifacts]);

  const activeArtifact = useMemo(
    () => artifacts.find((item) => item.active) ?? null,
    [artifacts],
  );

  const selectedArtifactFamily = selectedArtifact ? artifactFamily(selectedArtifact) : null;
  const selectedArtifactMetrics = selectedArtifact ? artifactPrimaryMetrics(selectedArtifact) : null;

  const selectedVerifierDomainReport = useMemo(() => {
    if (!verifierReport || !resolvedDomainKey) return null;
    return verifierReport.per_domain.find((item) => item.domain_key === resolvedDomainKey) ?? null;
  }, [resolvedDomainKey, verifierReport]);

  const selectedVerifierReportMatchesArtifact = useMemo(() => {
    if (!selectedArtifact || !selectedVerifierDomainReport) return false;
    const reportArtifactPath =
      typeof selectedVerifierDomainReport.inputs.artifact_path === "string"
        ? selectedVerifierDomainReport.inputs.artifact_path
        : verifierReport?.artifact_path;
    return normalizePath(reportArtifactPath) === normalizePath(selectedArtifact.artifact_path);
  }, [selectedArtifact, selectedVerifierDomainReport, verifierReport]);

  const selectedEnergySummary = useMemo(() => (energyReport ? readEnergyModelSummary(energyReport) : null), [energyReport]);

  async function handleVerifierPipeline() {
    if (!resolvedDomainKey) return;
    if (vModelFamily === "energy_v2_multimodal" && vReasoningBackend === "transformer" && !vReasoningModelName.trim()) {
      setVError("Transformer backend requires a model name.");
      return;
    }
    setVLaunching(true);
    setVError(null);
    try {
      const requestBody =
        vModelFamily === "energy_v2_multimodal"
          ? {
              domain_key: resolvedDomainKey,
              model_family: vModelFamily,
              max_rounds: vMaxRounds,
              epochs: vEpochs,
              batch_size: vBatchSize,
              reasoning_backend: vReasoningBackend,
              reasoning_model_name: vReasoningBackend === "transformer" ? vReasoningModelName.trim() : null,
              activate_on_success: activateOnSuccess,
            }
          : {
              domain_key: resolvedDomainKey,
              model_family: vModelFamily,
              max_rounds: vMaxRounds,
              epochs: vEpochs,
              batch_size: vBatchSize,
              activate_on_success: activateOnSuccess,
            };
      const job = await api.ops.triggerVerifierPipeline(requestBody);
      setVJob(job);
    } catch (err) {
      setVError(err instanceof Error ? err.message : "Failed to start pipeline");
    } finally {
      setVLaunching(false);
    }
  }

  const handleVerifierJobDone = useCallback((updated: Job) => {
    setVJob(updated);
    if (updated.status === "done" && resolvedDomainKey) {
      void loadVerifierArtifacts(resolvedDomainKey);
      void loadVerifierReport().catch(() => {});
      void loadEnergyReport(resolvedDomainKey).catch(() => {});
    }
  }, [loadEnergyReport, loadVerifierArtifacts, loadVerifierReport, resolvedDomainKey]);

  async function handleActivateArtifact() {
    if (!resolvedDomainKey || !selectedArtifactPath) return;
    setActivatingArtifact(true);
    setArtifactError(null);
    try {
      await api.ops.activateVerifierArtifact({
        domain_key: resolvedDomainKey,
        artifact_path: selectedArtifactPath,
      });
      await loadVerifierArtifacts(resolvedDomainKey);
      await loadVerifierReport().catch(() => {});
      await loadEnergyReport(resolvedDomainKey).catch(() => {});
    } catch (err) {
      setArtifactError(err instanceof Error ? err.message : "Failed to activate verifier artifact");
    } finally {
      setActivatingArtifact(false);
    }
  }

  async function handleVerifierEvaluation() {
    if (!resolvedDomainKey) return;
    setVerifierEvalLaunching(true);
    try {
      const job = await api.ops.triggerVerifierBenchmark({
        domain_key: resolvedDomainKey,
        dataset_source: "latest_api_export",
      });
      setVerifierEvalJobs((prev) => [job, ...prev]);
    } finally {
      setVerifierEvalLaunching(false);
    }
  }

  async function handleEnergyEvaluation() {
    if (!resolvedDomainKey) return;
    setEnergyEvalLaunching(true);
    try {
      const job = await api.ops.triggerEnergyVerifierComparison({ domain_key: resolvedDomainKey });
      setEnergyEvalJobs((prev) => [job, ...prev]);
    } finally {
      setEnergyEvalLaunching(false);
    }
  }

  const handleVerifierEvalDone = useCallback((updated: Job) => {
    setVerifierEvalJobs((prev) => prev.map((job) => (job.id === updated.id ? updated : job)));
    if (updated.status === "done") {
      void loadVerifierReport().catch(() => {});
    }
  }, [loadVerifierReport]);

  const handleEnergyEvalDone = useCallback((updated: Job) => {
    setEnergyEvalJobs((prev) => prev.map((job) => (job.id === updated.id ? updated : job)));
    if (updated.status === "done" && resolvedDomainKey) {
      void loadEnergyReport(resolvedDomainKey).catch(() => {});
    }
  }, [loadEnergyReport, resolvedDomainKey]);

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div style={{ display: "grid", gap: "0.35rem", flex: "1 1 420px", minWidth: 0 }}>
            <div className="page-kicker">Model governance</div>
            <h1 className="page-title">Evaluation &amp; Training</h1>
            <p className="page-description">
              Evaluate the live graph and the three verifier model families for one domain at a time. This surface is now domain-first and artifact-first, not a legacy structure-learning benchmark console.
            </p>
          </div>
          <label className="field" style={{ width: 280, flex: "0 0 auto" }}>
            <span>Domain</span>
            <AppSelect value={resolvedDomainKey} onChange={setSelectedDomainKey} options={domainOptions} />
          </label>
        </div>
      </section>

      <section className="metrics-grid">
        <div className="metric-card">
          <span>Domain</span>
          <strong title={resolvedDomainKey ? getDomainLabel(resolvedDomainKey) : undefined}>
            {resolvedDomainKey ? getDomainLabel(resolvedDomainKey) : "No domain"}
          </strong>
        </div>
        <div className="metric-card">
          <span>Active Graph</span>
          {activeGraphVersion ? (() => {
            const { head, tail } = splitVersionLabel(activeGraphVersion.version_label);
            return (
              <>
                <strong title={activeGraphVersion.version_label}>{head}</strong>
                {tail ? <em className="metric-sub" title={activeGraphVersion.version_label}>{tail}</em> : null}
              </>
            );
          })() : (
            <strong>No version</strong>
          )}
        </div>
        <div className="metric-card">
          <span>Graph Decisions</span>
          <strong>{activeGraphVersion?.decision_count ?? 0}</strong>
        </div>
        <div className="metric-card">
          <span>Active Shadow Family</span>
          <strong title={activeArtifact ? familyLabel(artifactFamily(activeArtifact)) : undefined}>
            {activeArtifact ? familyLabel(artifactFamily(activeArtifact)) : "None"}
          </strong>
        </div>
        <div className="metric-card">
          <span>Artifacts</span>
          <strong>{artifacts.length}</strong>
        </div>
      </section>

      {isAdmin ? (
      <section className="panel" style={{ padding: "1rem" }}>
        <button
          type="button"
          onClick={() => setVExpanded((value) => !value)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            background: "none",
            border: "none",
            cursor: "pointer",
            color: "var(--text)",
            padding: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <FlaskConical size={15} style={{ color: "var(--accent)" }} />
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>Verifier Pipeline</span>
            <span className="badge-pill neutral" style={{ fontSize: "0.68rem" }}>3 steps</span>
          </div>
          {vExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {vExpanded && (
          <div style={{ marginTop: "0.85rem", display: "grid", gap: "0.85rem" }}>
            <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.65 }}>
              Train an <strong>EBM classifier</strong>, <strong>runtime-parity EBM</strong>, or <strong>multimodal energy verifier</strong> for the selected domain. New artifacts land in the catalog below and can be activated independently.
            </div>

            <PipelineSteps stage={vJob?.stage ?? null} status={vJob?.status ?? "idle"} modelFamily={vModelFamily} />

            <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <label className="field" style={{ flex: "1 1 180px" }}>
                <span>Domain</span>
                <input type="text" value={resolvedDomainKey} disabled />
              </label>
              <label className="field" style={{ flex: "1 1 180px" }}>
                <span>Model Family</span>
                <AppSelect
                  value={vModelFamily}
                  onChange={(next) => setVModelFamily(next as VerifierModelFamily)}
                  options={[
                    { value: "ebm_classifier", label: "EBM Classifier" },
                    { value: "ebm_runtime_parity_v1", label: "EBM Runtime Parity" },
                    { value: "energy_v2_multimodal", label: "Energy Multimodal" },
                  ]}
                />
              </label>
              <label className="field" style={{ flex: "0 1 150px" }}>
                <span>{vModelFamily === "energy_v2_multimodal" ? "Energy Epochs" : "Max EBM Rounds"}</span>
                <input
                  type="number"
                  min={vModelFamily === "energy_v2_multimodal" ? 1 : 50}
                  max={vModelFamily === "energy_v2_multimodal" ? 200 : 2000}
                  step={vModelFamily === "energy_v2_multimodal" ? 1 : 50}
                  value={vModelFamily === "energy_v2_multimodal" ? vEpochs : vMaxRounds}
                  onChange={(event) => {
                    const value = parseInt(event.target.value, 10) || (vModelFamily === "energy_v2_multimodal" ? 12 : 500);
                    if (vModelFamily === "energy_v2_multimodal") setVEpochs(value);
                    else setVMaxRounds(value);
                  }}
                />
              </label>
              {vModelFamily === "energy_v2_multimodal" && (
                <>
                  <label className="field" style={{ flex: "0 1 150px" }}>
                    <span>Batch Size</span>
                    <input
                      type="number"
                      min={4}
                      max={256}
                      step={4}
                      value={vBatchSize}
                      onChange={(event) => setVBatchSize(parseInt(event.target.value, 10) || 32)}
                    />
                  </label>
                  <label className="field" style={{ flex: "0 1 180px" }}>
                    <span>Reasoning Backend</span>
                    <AppSelect
                      value={vReasoningBackend}
                      onChange={(next) => setVReasoningBackend(next as "hashing_text_batch" | "transformer")}
                      options={[
                        { value: "hashing_text_batch", label: "Hashing Text Batch" },
                        { value: "transformer", label: "Transformer" },
                      ]}
                    />
                  </label>
                </>
              )}
              {vModelFamily === "energy_v2_multimodal" && vReasoningBackend === "transformer" && (
                <label className="field" style={{ flex: "1 1 240px" }}>
                  <span>Transformer Model</span>
                  <input
                    type="text"
                    value={vReasoningModelName}
                    onChange={(event) => setVReasoningModelName(event.target.value)}
                    placeholder="distilbert-base-uncased"
                  />
                </label>
              )}
              <label className="field" style={{ flex: "0 1 180px" }}>
                <span>Activation</span>
                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", minHeight: "42px", padding: "0 0.2rem" }}>
                  <input type="checkbox" checked={activateOnSuccess} onChange={(event) => setActivateOnSuccess(event.target.checked)} />
                  <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Activate new model after train</span>
                </label>
              </label>
              <button
                className="btn"
                onClick={handleVerifierPipeline}
                disabled={vLaunching || (!!vJob && (vJob.status === "pending" || vJob.status === "running"))}
                style={{ alignSelf: "flex-end" }}
                type="button"
              >
                {vLaunching || (vJob && (vJob.status === "pending" || vJob.status === "running")) ? (
                  <>
                    <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> Running…
                  </>
                ) : (
                  "Run Pipeline"
                )}
              </button>
            </div>

            {vError && <div className="form-error">{vError}</div>}

            {vJob && (
              <div
                className="panel-inset"
                style={{
                  borderLeft: `3px solid ${vJob.status === "done" ? "var(--success)" : vJob.status === "failed" ? "var(--danger)" : "var(--accent)"}`,
                  padding: "0.65rem 0.85rem",
                  display: "grid",
                  gap: "0.35rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", fontWeight: 700 }}>
                  {vJob.status === "done" ? (
                    <CheckCircle size={13} style={{ color: "var(--success)" }} />
                  ) : vJob.status === "failed" ? (
                    <XCircle size={13} style={{ color: "var(--danger)" }} />
                  ) : (
                    <Loader size={13} style={{ color: "var(--accent)", animation: "spin 1s linear infinite" }} />
                  )}
                  {vJob.status === "done" ? "Pipeline complete" : vJob.status === "failed" ? "Pipeline failed" : `${vJob.stage ?? "starting"}…`}
                  {vJob.status === "running" && <span style={{ color: "var(--muted)", fontWeight: 400 }}>{vJob.progress}%</span>}
                </div>

                {vJob.status === "failed" && <div style={{ fontSize: "0.78rem", color: "var(--danger)" }}>{vJob.error}</div>}

                {vJob.result && vJob.status === "done" && (() => {
                  const metrics = (vJob.result.metrics as Record<string, unknown> | undefined) ?? {};
                  return (
                    <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", color: "var(--muted)", fontSize: "0.78rem" }}>
                      <span>Val bal acc <strong style={{ color: "var(--text)" }}>{fmtPct(asNumber(metrics.real_validation_balanced_accuracy))}</strong></span>
                      <span>Test bal acc <strong style={{ color: "var(--text)" }}>{fmtPct(asNumber(metrics.real_test_balanced_accuracy))}</strong></span>
                      <span>Test F1 <strong style={{ color: "var(--text)" }}>{fmt(asNumber(metrics.real_test_f1))}</strong></span>
                      <span>Threshold <strong style={{ color: "var(--text)" }}>{fmt(asNumber(metrics.real_threshold_threshold) ?? asNumber(metrics.pair_threshold_threshold) ?? asNumber(metrics.threshold_threshold))}</strong></span>
                    </div>
                  );
                })()}
              </div>
            )}

            {vJob && (vJob.status === "pending" || vJob.status === "running") && <JobRow job={vJob} onDone={handleVerifierJobDone} />}
          </div>
        )}
      </section>
      ) : (
        <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.35rem" }}>
          <div className="graph-kicker">Read-only evaluation workspace</div>
          <div style={{ color: "var(--muted)", fontSize: "0.86rem", lineHeight: 1.6 }}>
            Operators can inspect graph quality, verifier artifacts, and evaluation reports. Training, activation,
            and benchmark job launches are restricted to tenant admins.
          </div>
        </section>
      )}

      <div className="stack-grid">
        <section className="panel evaluation-panel">
          <div className="evaluation-panel-header">
            <div>
              <div className="graph-kicker">Current graph quality</div>
              <h2>Live graph standing</h2>
            </div>
            {activeGraphVersion ? (
              <div className="diff-chip-list">
                <span className="diff-chip">{activeGraphVersion.version_label}</span>
                <span className="diff-chip">{activeGraphVersion.source_type}</span>
              </div>
            ) : null}
          </div>
          {graphError ? (
            <div className="form-error">{graphError}</div>
          ) : !graphSummary ? (
            <div className="loading-card">Loading graph quality…</div>
          ) : graphSummary.versions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-title">No tenant graph versions yet</div>
              <div className="empty-state-desc">Promote a graph version for this domain to start version-by-version graph evaluation.</div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "0.85rem" }}>
              {activeGraphVersion ? (
                <div className="evaluation-card-grid">
                  <article className="evaluation-card">
                    <div className="resource-card-top">
                      <strong>Active graph</strong>
                      <span className="evaluation-chip">graph</span>
                    </div>
                    <div className="evaluation-metric-grid">
                      <div><span>Observed rate</span><strong>{fmtPct(activeGraphVersion.observed_rate)}</strong></div>
                      <div><span>Adverse rate</span><strong>{fmtPct(activeGraphVersion.observed_adverse_rate)}</strong></div>
                      <div><span>Avg risk</span><strong>{fmtPct(activeGraphVersion.avg_risk_score)}</strong></div>
                      <div><span>Avg confidence</span><strong>{fmtPct(activeGraphVersion.avg_confidence)}</strong></div>
                      <div><span>Override rate</span><strong>{fmtPct(activeGraphVersion.review_override_rate)}</strong></div>
                      <div><span>Verifier disagreement</span><strong>{fmtPct(activeGraphVersion.verifier_disagreement_rate)}</strong></div>
                    </div>
                    <div className="graph-version-meta">
                      <span>{activeGraphVersion.node_count} nodes</span>
                      <span>{activeGraphVersion.edge_count} edges</span>
                      <span>{activeGraphVersion.decision_count} decisions</span>
                      <span>calibration gap {fmt(activeGraphVersion.calibration_gap)}</span>
                    </div>
                  </article>
                </div>
              ) : null}

              <div className="evaluation-table-wrap">
                <table className="evaluation-table">
                  <thead>
                    <tr>
                      <th>Version</th>
                      <th>Graph Shape</th>
                      <th>Decisions</th>
                      <th>Observed</th>
                      <th>Adverse</th>
                      <th>Override</th>
                      <th>Disagreement</th>
                      <th>Calibration Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graphSummary.versions.map((version) => (
                      <tr key={version.version_id}>
                        <td>
                          <div style={{ display: "grid", gap: "0.15rem" }}>
                            <strong>{version.version_label}</strong>
                            <span style={{ color: "var(--muted)", fontSize: "0.75rem" }}>
                              {version.is_active ? "active" : version.source_type}
                            </span>
                          </div>
                        </td>
                        <td>{version.node_count}n / {version.edge_count}e</td>
                        <td>{version.decision_count}</td>
                        <td>{fmtPct(version.observed_rate)}</td>
                        <td>{fmtPct(version.observed_adverse_rate)}</td>
                        <td>{fmtPct(version.review_override_rate)}</td>
                        <td>{fmtPct(version.verifier_disagreement_rate)}</td>
                        <td>{fmt(version.calibration_gap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section className="panel evaluation-panel">
          <div className="evaluation-panel-header">
            <div>
              <div className="graph-kicker">Shadow verifier catalog</div>
              <h2>Three model families</h2>
            </div>
            <div className="diff-chip-list">
              {groupedArtifacts.map(([family, items]) => (
                <span key={family} className="diff-chip">
                  {familyLabel(family)} · {items.length}
                </span>
              ))}
            </div>
          </div>

          {artifactError && <div className="form-error">{artifactError}</div>}

          {artifactsLoading ? (
            <div className="loading-card">Loading verifier artifacts…</div>
          ) : artifacts.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-title">No verifier artifacts</div>
              <div className="empty-state-desc">Train a verifier for this domain to populate the model catalog.</div>
            </div>
          ) : (
            <div className="evaluation-card-grid">
              {(["ebm_classifier", "ebm_runtime_parity_v1", "energy_v2_multimodal"] as ArtifactFamilyKey[]).map((family) => {
                const item = latestArtifactForFamily(artifacts, family);
                const metrics = item ? artifactPrimaryMetrics(item) : null;
                return (
                  <article key={family} className="evaluation-card">
                    <div className="resource-card-top">
                      <strong>{familyLabel(family)}</strong>
                      <span className="evaluation-chip">{item?.active ? "active" : item ? "candidate" : "missing"}</span>
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.55 }}>
                      {familyDescription(family)}
                    </div>
                    {!item ? (
                      <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>No trained artifact for this domain yet.</div>
                    ) : (
                      <>
                        <div className="evaluation-metric-grid">
                          <div><span>Val bal acc</span><strong>{fmtPct(metrics?.validationBalanced ?? null)}</strong></div>
                          <div><span>Test bal acc</span><strong>{fmtPct(metrics?.realBalanced ?? null)}</strong></div>
                          <div><span>Test F1</span><strong>{fmt(metrics?.realF1 ?? null)}</strong></div>
                          <div><span>ROC-AUC</span><strong>{fmt(metrics?.realRocAuc ?? null)}</strong></div>
                          <div><span>Threshold</span><strong>{fmt(metrics?.realThreshold ?? null)}</strong></div>
                          <div><span>Pair acc</span><strong>{fmtPct(metrics?.pairAccuracy ?? null)}</strong></div>
                        </div>
                        <div className="graph-version-meta">
                          <span>{artifactDisplayName(item)}</span>
                          <span>{item.feature_space ?? item.model_type ?? "artifact"}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button className="btn secondary" type="button" onClick={() => setSelectedArtifactPath(item.artifact_path)}>
                            Inspect
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="panel evaluation-panel">
        <div className="evaluation-panel-header">
          <div>
            <div className="graph-kicker">Artifact evaluation workspace</div>
            <h2>Selected model</h2>
          </div>
        </div>

        {!selectedArtifact ? (
          <div className="empty-state">
            <div className="empty-state-title">Select an artifact</div>
            <div className="empty-state-desc">Pick a trained artifact to inspect metrics, activate it, or run its domain evaluation path.</div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "1rem" }}>
            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <label className="field" style={{ flex: "1 1 420px" }}>
                <span>Artifact</span>
                <AppSelect
                  value={selectedArtifactPath}
                  onChange={setSelectedArtifactPath}
                  options={artifacts.map((item) => ({
                    value: item.artifact_path,
                    label: `${item.active ? "[active] " : ""}${familyLabel(artifactFamily(item))} · ${artifactDisplayName(item)}`,
                  }))}
                />
              </label>
              {isAdmin ? (
                <>
                  <button
                    className="btn secondary"
                    type="button"
                    onClick={handleActivateArtifact}
                    disabled={activatingArtifact || selectedArtifact.active}
                  >
                    {activatingArtifact ? "Activating…" : selectedArtifact.active ? "Already Active" : "Activate Artifact"}
                  </button>
                  {selectedArtifactFamily === "energy_v2_multimodal" ? (
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={handleEnergyEvaluation}
                      disabled={energyEvalLaunching || !selectedArtifact.active}
                    >
                      {energyEvalLaunching ? <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> : <RefreshCw size={13} />}
                      Run Energy Evaluation
                    </button>
                  ) : (
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={handleVerifierEvaluation}
                      disabled={verifierEvalLaunching || !selectedArtifact.active}
                    >
                      {verifierEvalLaunching ? <Loader size={13} style={{ animation: "spin 1s linear infinite" }} /> : <RefreshCw size={13} />}
                      Run Active Verifier Evaluation
                    </button>
                  )}
                </>
              ) : null}
            </div>

            {isAdmin && !selectedArtifact.active ? (
              <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                Activate the artifact first if you want the evaluation job to use it as the live shadow verifier.
              </div>
            ) : null}

            <div className="evaluation-card-grid">
              <article className="evaluation-card">
                <div className="resource-card-top">
                  <strong>{familyLabel(selectedArtifactFamily ?? "ebm_classifier")}</strong>
                  <span className="evaluation-chip">{selectedArtifact.active ? "active" : "candidate"}</span>
                </div>
                <div className="evaluation-metric-grid">
                  <div><span>Val bal acc</span><strong>{fmtPct(selectedArtifactMetrics?.validationBalanced ?? null)}</strong></div>
                  <div><span>Val F1</span><strong>{fmt(selectedArtifactMetrics?.validationF1 ?? null)}</strong></div>
                  <div><span>Test bal acc</span><strong>{fmtPct(selectedArtifactMetrics?.realBalanced ?? null)}</strong></div>
                  <div><span>Test F1</span><strong>{fmt(selectedArtifactMetrics?.realF1 ?? null)}</strong></div>
                  <div><span>ROC-AUC</span><strong>{fmt(selectedArtifactMetrics?.realRocAuc ?? null)}</strong></div>
                  <div><span>Threshold</span><strong>{fmt(selectedArtifactMetrics?.realThreshold ?? null)}</strong></div>
                  <div><span>Val positives</span><strong>{fmt(selectedArtifactMetrics?.validationPositives ?? null, 0)}</strong></div>
                  <div><span>Test positives</span><strong>{fmt(selectedArtifactMetrics?.testPositives ?? null, 0)}</strong></div>
                  <div><span>Pair acc</span><strong>{fmtPct(selectedArtifactMetrics?.pairAccuracy ?? null)}</strong></div>
                  <div><span>Train loss</span><strong>{fmt(selectedArtifactMetrics?.finalTrainLoss ?? null)}</strong></div>
                </div>
                <div className="graph-version-meta">
                  <span>{artifactDisplayName(selectedArtifact)}</span>
                  <span>{selectedArtifact.feature_space ?? selectedArtifact.model_type ?? "artifact"}</span>
                  <span>{String(selectedArtifact.metadata.reasoning_backend ?? "local")}</span>
                </div>
                {selectedArtifactMetrics?.warnings.length ? (
                  <div style={{ display: "grid", gap: "0.35rem", marginTop: "0.65rem" }}>
                    {selectedArtifactMetrics.warnings.map((warning) => (
                      <div key={warning} style={{ fontSize: "0.76rem", color: "var(--warning)" }}>
                        {warning}
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>

              {selectedArtifactFamily !== "energy_v2_multimodal" ? (
                <article className="evaluation-card">
                  <div className="resource-card-top">
                    <strong>Latest verifier evaluation</strong>
                    <span className="evaluation-chip">ebm</span>
                  </div>
                  {verifierReportError ? (
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{verifierReportError}</div>
                  ) : !selectedVerifierDomainReport ? (
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>No verifier evaluation report found for this domain yet.</div>
                  ) : (
                    <div style={{ display: "grid", gap: "0.75rem" }}>
                      <div className="evaluation-metric-grid">
                        <div><span>Accuracy</span><strong>{fmt(selectedVerifierDomainReport.metrics.accuracy)}</strong></div>
                        <div><span>Precision</span><strong>{fmt(selectedVerifierDomainReport.metrics.precision)}</strong></div>
                        <div><span>Recall</span><strong>{fmt(selectedVerifierDomainReport.metrics.recall)}</strong></div>
                        <div><span>F1</span><strong>{fmt(selectedVerifierDomainReport.metrics.f1)}</strong></div>
                        <div><span>ROC-AUC</span><strong>{fmt(selectedVerifierDomainReport.metrics.roc_auc)}</strong></div>
                        <div><span>Cal gap</span><strong>{fmt(selectedVerifierDomainReport.metrics.calibration_gap)}</strong></div>
                      </div>
                      <div className="graph-version-meta">
                        <span>{selectedVerifierDomainReport.algorithm_version}</span>
                        <span>{String(selectedVerifierDomainReport.inputs.feature_space ?? "feature space")}</span>
                        <span>{selectedVerifierDomainReport.metrics.sample_count} rows</span>
                      </div>
                      {!selectedVerifierReportMatchesArtifact ? (
                        <div style={{ fontSize: "0.76rem", color: "var(--warning)" }}>
                          Latest verifier report does not match the currently selected artifact. Activate and evaluate this artifact if you want exact alignment.
                        </div>
                      ) : null}
                    </div>
                  )}
                </article>
              ) : (
                <article className="evaluation-card">
                  <div className="resource-card-top">
                    <strong>Latest energy evaluation</strong>
                    <span className="evaluation-chip">energy</span>
                  </div>
                  {energyReportError ? (
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{energyReportError}</div>
                  ) : !energyReport || !selectedEnergySummary ? (
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>No energy evaluation report found for this domain yet.</div>
                  ) : (
                    <div style={{ display: "grid", gap: "0.75rem" }}>
                      <div className="evaluation-metric-grid">
                        <div><span>Train pairs</span><strong>{energyReport.train_pairs}</strong></div>
                        <div><span>Test pairs</span><strong>{energyReport.test_pairs}</strong></div>
                        <div><span>Status</span><strong>{String(energyReport.promotion_guidance.status ?? "hold")}</strong></div>
                        <div><span>Pair acc</span><strong>{fmtPct(asNumber(metricRecord(selectedEnergySummary.model.test_metrics).pair_accuracy))}</strong></div>
                        <div><span>Test bal acc</span><strong>{fmtPct(asNumber(metricRecord(selectedEnergySummary.model.test_metrics).real_test_balanced_accuracy))}</strong></div>
                        <div><span>Test F1</span><strong>{fmt(asNumber(metricRecord(selectedEnergySummary.model.test_metrics).real_test_f1))}</strong></div>
                      </div>
                      <div className="graph-version-meta">
                        <span>{selectedEnergySummary.name}</span>
                        <span>{String(selectedArtifact.metadata.reasoning_backend ?? "reasoning backend n/a")}</span>
                        <span>{String(energyReport.promotion_guidance.reason ?? "")}</span>
                      </div>
                    </div>
                  )}
                </article>
              )}
            </div>

            {isAdmin && verifierEvalJobs.length > 0 ? (
              <div style={{ borderTop: "1px solid var(--panel-border)", paddingTop: "0.75rem", display: "grid", gap: "0.35rem" }}>
                {verifierEvalJobs.slice(0, 5).map((job) => <JobRow key={job.id} job={job} onDone={handleVerifierEvalDone} />)}
              </div>
            ) : null}
            {isAdmin && energyEvalJobs.length > 0 ? (
              <div style={{ borderTop: "1px solid var(--panel-border)", paddingTop: "0.75rem", display: "grid", gap: "0.35rem" }}>
                {energyEvalJobs.slice(0, 5).map((job) => <JobRow key={job.id} job={job} onDone={handleEnergyEvalDone} />)}
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ChevronRight, ChevronLeft, Upload, Database, Loader2,
  CheckCircle, AlertTriangle, RotateCcw, Download,
  ChevronDown, ChevronUp, Sparkles,
} from "lucide-react";

import { api } from "@/lib/api";
import { AppSelect } from "@/components/ui/AppSelect";
import type {
  DBDatabaseSourceRequest,
  DBLocalFileSourceRequest,
  DatasetBuilderSession,
  DBBenchmarkApproval,
  DBColumnInfo,
  DBDerivedFeatureSpec,
  DBLLMProposal,
  DBObjectiveInput,
  DBPreviewResult,
  DBSchemaInfo,
  Job,
} from "@/lib/types";

// ─── Step rail ────────────────────────────────────────────────────────────────

const STEPS = [
  { n: 1, label: "Connect" },
  { n: 2, label: "Define" },
  { n: 3, label: "Review" },
  { n: 4, label: "Preview" },
  { n: 5, label: "Export" },
];

function StepRail({ current, max }: { current: number; max: number }) {
  return (
    <div className="db-step-rail">
      {STEPS.map((s, i) => {
        const done = s.n < current;
        const active = s.n === current;
        const locked = s.n > max;
        return (
          <div key={s.n} className="db-step-item">
            {i > 0 && <div className={`db-step-connector${done ? " done" : ""}`} />}
            <div className={`db-step-dot${active ? " active" : done ? " done" : locked ? " locked" : ""}`}>
              {done ? <CheckCircle size={13} /> : s.n}
            </div>
            <span className={`db-step-label${active ? " active" : done ? " done" : ""}`}>{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Schema explorer ──────────────────────────────────────────────────────────

function SchemaExplorer({ schema, selectedTable, onSelectTable }: {
  schema: DBSchemaInfo;
  selectedTable: string;
  onSelectTable: (t: string) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const table = schema.tables.find((t) => t.name === selectedTable);

  return (
    <div className="db-schema-explorer">
      <div className="db-schema-tree">
        <div className="db-schema-tree-header">Tables ({schema.tables.length})</div>
        {schema.tables.map((t) => (
          <div key={t.name}>
            <button
              type="button"
              className={`db-schema-table-row${selectedTable === t.name ? " selected" : ""}`}
              onClick={() => { onSelectTable(t.name); setExpanded((p) => ({ ...p, [t.name]: !p[t.name] })); }}
            >
              <Database size={12} />
              <span className="db-schema-table-name">{t.name}</span>
              <span className="db-schema-table-count">{t.row_count.toLocaleString()}</span>
              {expanded[t.name] ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            {expanded[t.name] && (
              <div className="db-schema-col-list">
                {t.columns.map((c) => (
                  <div key={c.name} className="db-schema-col-row">
                    <span className={`db-type-pill ${c.type}`}>{c.type[0].toUpperCase()}</span>
                    <span className="db-schema-col-name">{c.name}</span>
                    {c.null_rate > 0.3 && <span className="db-null-warn">null {Math.round(c.null_rate * 100)}%</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {table && (
        <div className="db-schema-detail">
          <div className="db-schema-detail-header">
            <span className="section-label">{table.name}</span>
            <span className="db-schema-table-count">{table.row_count.toLocaleString()} rows</span>
          </div>
          <div className="db-col-cards">
            {table.columns.map((c) => (
              <ColumnCard key={c.name} col={c} />
            ))}
          </div>
          {!!schema.relationships?.length && (
            <div className="panel-inset" style={{ marginTop: "1rem" }}>
              <div className="db-assumptions-label">Relationship candidates</div>
              <div className="db-assumptions-body">
                {schema.relationships
                  .filter((r) => r.from_table === table.name || r.to_table === table.name)
                  .slice(0, 6)
                  .map((r) => (
                    <div key={`${r.from_table}.${r.from_column}.${r.to_table}.${r.to_column}`}>
                      {r.from_table}.{r.from_column} → {r.to_table}.{r.to_column} ({r.confidence})
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ColumnCard({ col }: { col: DBColumnInfo }) {
  const samples = col.sample_values.slice(0, 3).map(String).join(", ");
  return (
    <div className="db-col-card">
      <div className="db-col-card-header">
        <span className={`db-type-pill ${col.type}`}>{col.type}</span>
        <span className="db-col-card-name">{col.name}</span>
      </div>
      <div className="db-col-card-meta">
        {col.unique_count.toLocaleString()} unique · null {Math.round(col.null_rate * 100)}%
      </div>
      {samples && <div className="db-col-card-samples">{samples}</div>}
    </div>
  );
}

// ─── Feature tag editor ───────────────────────────────────────────────────────

function FeatureSelector({ allColumns, selected, onChange }: {
  allColumns: string[];
  selected: string[];
  onChange: (cols: string[]) => void;
}) {
  const toggle = (col: string) => {
    onChange(selected.includes(col) ? selected.filter((c) => c !== col) : [...selected, col]);
  };
  return (
    <div className="db-feature-grid">
      {allColumns.map((col) => (
        <button
          key={col}
          type="button"
          className={`db-feature-chip${selected.includes(col) ? " selected" : ""}`}
          onClick={() => toggle(col)}
        >
          {col}
        </button>
      ))}
    </div>
  );
}

function DerivedFeatureEditor({ features, onRemove }: {
  features: DBDerivedFeatureSpec[];
  onRemove: (alias: string) => void;
}) {
  if (!features.length) return null;
  return (
    <div className="panel-inset db-assumptions">
      <div className="db-assumptions-label">Derived features</div>
      <div className="db-assumptions-body">
        {features.map((feature) => (
          <div key={feature.alias} style={{ marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", alignItems: "center" }}>
              <div>
                <strong>{feature.alias}</strong> ({feature.leakage_risk} risk)
              </div>
              <button
                type="button"
                className="btn secondary sm"
                onClick={() => onRemove(feature.alias)}
              >
                Remove
              </button>
            </div>
            <div>{feature.rationale}</div>
            <div className="db-col-card-samples">{feature.sql_expression}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Validation report ────────────────────────────────────────────────────────

function ValidationSummary({ v }: { v: DBPreviewResult["validation"] }) {
  return (
    <div className="db-validation-wrap">
      <div className="metrics-grid">
        <div className="metric-card accent">
          <span>Total Rows</span>
          <strong>{v.total_rows.toLocaleString()}</strong>
        </div>
        <div className={`metric-card ${v.adverse_rate > 0.5 ? "danger" : v.adverse_rate < 0.02 ? "warning" : "success"}`}>
          <span>Adverse Rate</span>
          <strong>{(v.adverse_rate * 100).toFixed(1)}%</strong>
          <div className="metric-bar">
            <div className={`metric-bar-fill ${v.adverse_rate > 0.5 ? "danger" : v.adverse_rate < 0.02 ? "warning" : "success"}`}
              style={{ width: `${Math.min(100, v.adverse_rate * 100)}%` }} />
          </div>
        </div>
        <div className="metric-card danger">
          <span>Adverse Cases</span>
          <strong>{v.adverse_count.toLocaleString()}</strong>
        </div>
        <div className="metric-card success">
          <span>Non-Adverse</span>
          <strong>{v.non_adverse_count.toLocaleString()}</strong>
        </div>
      </div>

      {v.errors.length > 0 && (
        <div className="db-alert db-alert-error">
          {v.errors.map((e, i) => (
            <div key={i} className="db-alert-row"><AlertTriangle size={13} />{e}</div>
          ))}
        </div>
      )}
      {v.warnings.length > 0 && (
        <div className="db-alert db-alert-warning">
          {v.warnings.map((w, i) => (
            <div key={i} className="db-alert-row"><AlertTriangle size={13} />{w}</div>
          ))}
        </div>
      )}
      {(v.benchmark_coverage < 1 || v.suspicious_feature_columns.length > 0 || v.timestamp_candidates.length > 0) && (
        <div className="panel-inset db-assumptions" style={{ marginTop: "1rem" }}>
          <div className="db-assumptions-label">Validation focus</div>
          <div className="db-assumptions-body">
            <div>Benchmark coverage: {(v.benchmark_coverage * 100).toFixed(1)}%</div>
            {v.timestamp_candidates.length > 0 && <div>Decision-time timestamp: {v.timestamp_candidates.join(", ")}</div>}
            {v.suspicious_feature_columns.length > 0 && (
              <div>Leakage-risk feature names: {v.suspicious_feature_columns.join(", ")}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Client-side SQL validation (mirrors extractor.py rules) ─────────────────

const _DANGEROUS = /\b(DROP|DELETE|INSERT|UPDATE|CREATE|ALTER|EXEC|EXECUTE)\b/i;
const _AGGREGATE_RE = /\b(SUM|COUNT|AVG|MIN|MAX|GROUP_CONCAT|STRING_AGG)\s*\(/i;
const _AND_OR_MIX_RE = /\bAND\b.*\bOR\b|\bOR\b.*\bAND\b/i;

function validateSqlConditionClient(condition: string): { type: "error" | "warning"; message: string } | null {
  if (!condition.trim()) return null;
  if (_DANGEROUS.test(condition))
    return { type: "error", message: "Unsafe keyword detected (DROP / DELETE / INSERT / UPDATE etc.)." };
  if (condition.includes(";"))
    return { type: "error", message: "Condition must not contain semicolons." };
  if (/\bEXTRACT\s*\(/i.test(condition))
    return { type: "warning", message: "EXTRACT() is not SQLite-compatible — use julianday() or strftime() instead." };
  // Strip correlated subqueries before checking aggregates / AND-OR mix
  const bare = condition.replace(/\(SELECT\b.*?\)/gis, "").replace(/\(.*?\)/gs, "");
  if (_AGGREGATE_RE.test(bare))
    return { type: "error", message: "Aggregate functions (SUM, COUNT, AVG…) are invalid in a WHERE clause outside a subquery. Use a correlated subquery: (SELECT COUNT(*) FROM \"Table\" WHERE \"fk\" = grain.\"id\") > n" };
  if (_AND_OR_MIX_RE.test(bare))
    return { type: "warning", message: "AND and OR are mixed without outer parentheses. SQL evaluates AND before OR — wrap each group: (condA AND condB) OR (condC AND condD)." };
  return null;
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

export default function DatasetBuilderPage() {
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [session, setSession] = useState<DatasetBuilderSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const [sourceMode, setSourceMode] = useState<"file" | "local_path" | "database">("file");
  const [localFilePath, setLocalFilePath] = useState("");
  const [databaseUrl, setDatabaseUrl] = useState("");
  const [sourceSchema, setSourceSchema] = useState("");
  const [includeTables, setIncludeTables] = useState("");
  const [chunkSize, setChunkSize] = useState("5000");

  // Schema / step 2
  const [selectedTable, setSelectedTable] = useState("");
  const [caseDesc, setCaseDesc] = useState("");
  const [decisionPoint, setDecisionPoint] = useState("");
  const [predTarget, setPredTarget] = useState("");
  const [hasGT, setHasGT] = useState(false);
  const [gtColumn, setGtColumn] = useState("");
  const [gtTable, setGtTable] = useState("");
  const [adverseVals, setAdverseVals] = useState("");
  const [decisionObject, setDecisionObject] = useState("");
  const [operatorAction, setOperatorAction] = useState("");
  const [preferredEntities, setPreferredEntities] = useState("");

  // Step 3 — editable proposal
  const [grainTable, setGrainTable] = useState("");
  const [entityKey, setEntityKey] = useState("");
  const [benchmarkDesc, setBenchmarkDesc] = useState("");
  const [benchmarkSql, setBenchmarkSql] = useState("");
  const [featureCols, setFeatureCols] = useState<string[]>([]);
  const [joinSql, setJoinSql] = useState("");
  const [derivedFeatures, setDerivedFeatures] = useState<DBDerivedFeatureSpec[]>([]);

  // Step 4
  const [preview, setPreview] = useState<DBPreviewResult | null>(null);

  const benchmarkSqlIssue = useMemo(() => validateSqlConditionClient(benchmarkSql), [benchmarkSql]);

  const schema: DBSchemaInfo | null = session?.schema_info ?? null;
  const proposal: DBLLMProposal | null = session?.llm_proposal ?? null;
  const grainTableColumns = schema?.tables.find((t) => t.name === grainTable)?.columns ?? [];
  const allColumns = grainTableColumns.map((c) => c.name);

  function go(s: number) {
    setStep(s);
    if (s > maxStep) setMaxStep(s);
    setError(null);
  }

  useEffect(() => {
    if (!schema || !grainTable) return;
    const validColumns = new Set((schema.tables.find((t) => t.name === grainTable)?.columns ?? []).map((c) => c.name));
    setFeatureCols((prev) => prev.filter((col) => validColumns.has(col)));
  }, [schema, grainTable]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ── Step 1: upload ──────────────────────────────────────────────────────────
  async function handleFile(file: File) {
    setBusy(true);
    setBusyLabel("Parsing schema…");
    setError(null);
    try {
      let sid = session?.session_id;
      if (!sid) {
        const s = await api.datasetBuilder.createSession();
        setSession(s);
        sid = s.session_id;
      }
      const result = await api.datasetBuilder.uploadSource(sid, file);
      setPreview(null);
      setSession((prev) => prev ? { ...prev, schema_info: result.schema, status: "source_loaded", validation: null, approved_config: null } : prev);
      setSelectedTable(result.schema.tables[0]?.name ?? "");
      if (result.parse_warnings.length > 0) {
        toast.warning(`Parsed with ${result.parse_warnings.length} skipped statement(s)`, {
          description: result.parse_warnings[0],
        });
      } else {
        toast.success("Schema loaded", {
          description: `${result.schema.tables.length} table(s) · ${result.schema.tables.reduce((s, t) => s + t.row_count, 0).toLocaleString()} total rows`,
        });
      }
      go(2);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      setError(msg);
      toast.error("Upload failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  async function handleDatabaseSource() {
    if (!databaseUrl.trim()) {
      setError("Database URL is required.");
      return;
    }
    setBusy(true);
    setBusyLabel("Starting database source import…");
    setError(null);
    try {
      let sid = session?.session_id;
      if (!sid) {
        const s = await api.datasetBuilder.createSession();
        setSession(s);
        sid = s.session_id;
      }
      const body: DBDatabaseSourceRequest = {
        database_url: databaseUrl.trim(),
        source_schema: sourceSchema.trim() || null,
        include_tables: includeTables
          ? includeTables.split(",").map((v) => v.trim()).filter(Boolean)
          : [],
        chunk_size: Math.max(100, Number.parseInt(chunkSize, 10) || 5000),
      };
      const job = await api.datasetBuilder.startDatabaseSourceLoad(sid, body);
      const result = await waitForDatabaseSourceJob(job, sid);
      setPreview(null);
      setSession((prev) => prev ? { ...prev, schema_info: result.schema, status: "source_loaded", validation: null, approved_config: null } : prev);
      setSelectedTable(result.schema.tables[0]?.name ?? "");
      if (result.parse_warnings.length > 0) {
        toast.warning(`Loaded with ${result.parse_warnings.length} warning(s)`, {
          description: result.parse_warnings[0],
        });
      } else {
        toast.success("Database source loaded", {
          description: `${result.schema.tables.length} table(s) materialized from direct source`,
        });
      }
      go(2);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Database source load failed";
      setError(msg);
      toast.error("Database source load failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  async function waitForDatabaseSourceJob(job: Job, sessionId: string) {
    let current = job;
    while (true) {
      if (current.status === "done") {
        const refreshed = await api.datasetBuilder.getSession(sessionId);
        const schema = refreshed.schema_info;
        if (!schema) {
          throw new Error("Database source load finished without schema metadata.");
        }
        const resultPayload = (current.result ?? {}) as { parse_warnings?: string[] };
        return {
          schema,
          parse_warnings: resultPayload.parse_warnings ?? [],
        };
      }
      if (current.status === "failed") {
        throw new Error(current.error || "Database source load failed.");
      }

      if (mountedRef.current) {
        setBusyLabel(describeDatabaseSourceJob(current));
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      current = await api.ops.getJob(current.id);
    }
  }

  async function handleLocalFileSource() {
    if (!localFilePath.trim()) {
      setError("Local file path is required.");
      return;
    }
    setBusy(true);
    setBusyLabel("Reading local source file directly on the server…");
    setError(null);
    try {
      let sid = session?.session_id;
      if (!sid) {
        const s = await api.datasetBuilder.createSession();
        setSession(s);
        sid = s.session_id;
      }
      const body: DBLocalFileSourceRequest = {
        file_path: localFilePath.trim(),
      };
      const result = await api.datasetBuilder.loadLocalFileSource(sid, body);
      setPreview(null);
      setSession((prev) => prev ? { ...prev, schema_info: result.schema, status: "source_loaded", validation: null, approved_config: null } : prev);
      setSelectedTable(result.schema.tables[0]?.name ?? "");
      if (result.parse_warnings.length > 0) {
        toast.warning(`Loaded with ${result.parse_warnings.length} warning(s)`, {
          description: result.parse_warnings[0],
        });
      } else {
        toast.success("Local source loaded", {
          description: `${result.schema.tables.length} table(s) loaded from local file path`,
        });
      }
      go(2);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Local file load failed";
      setError(msg);
      toast.error("Local file load failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  // ── Step 2: analyze ─────────────────────────────────────────────────────────
  async function handleAnalyze() {
    if (!session || !caseDesc.trim() || !decisionPoint.trim() || !predTarget.trim()) {
      setError("Fill in all three objective fields before analyzing.");
      return;
    }
    setBusy(true);
    setBusyLabel("Analyzing schema with AI… this may take up to 60 s");
    setError(null);
    const body: DBObjectiveInput = {
      case_description: caseDesc.trim(),
      decision_point: decisionPoint.trim(),
      prediction_target: predTarget.trim(),
      has_ground_truth: hasGT,
      ground_truth_column: hasGT && gtColumn ? gtColumn : null,
      ground_truth_table: hasGT && gtTable ? gtTable : null,
      adverse_values: hasGT && adverseVals ? adverseVals.split(",").map((v) => v.trim()).filter(Boolean) : [],
      operator_action: operatorAction.trim() || null,
      decision_object: decisionObject.trim() || null,
      preferred_entities: preferredEntities
        ? preferredEntities.split(",").map((v) => v.trim()).filter(Boolean)
        : [],
    };
    try {
      const result = await api.datasetBuilder.analyze(session.session_id, body);
      const p = result.proposal;
      setGrainTable(p.grain_table);
      setEntityKey(p.entity_key_column);
      setBenchmarkDesc(p.benchmark_rule_description);
      setBenchmarkSql(p.benchmark_sql_condition);
      setFeatureCols(p.feature_columns);
      setJoinSql(p.join_sql ?? "");
      setDerivedFeatures(p.derived_features ?? []);
      setPreview(null);
      setSession((prev) => prev ? { ...prev, llm_proposal: p, status: "llm_proposed", validation: null, approved_config: null } : prev);
      toast.success("Analysis complete", {
        description: `Confidence: ${p.confidence} · ${p.feature_columns.length} features proposed`,
      });
      go(3);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Analysis failed";
      setError(msg);
      toast.error("Analysis failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  // ── Step 3: approve ─────────────────────────────────────────────────────────
  async function handleApprove() {
    if (!session) return;
    if (!grainTable || !entityKey) { setError("Grain table and entity key are required."); return; }
    if (featureCols.length === 0) { setError("Select at least one feature column."); return; }
    if (!benchmarkSql.trim()) { setError("Benchmark SQL condition is required."); return; }

    setBusy(true);
    setBusyLabel("Saving configuration…");
    setError(null);
    const body: DBBenchmarkApproval = {
      grain_table: grainTable,
      entity_key_column: entityKey,
      timestamp_column: proposal?.timestamp_column ?? null,
      feature_columns: featureCols,
      benchmark_sql_condition: benchmarkSql.trim(),
      join_sql: joinSql.trim() || null,
      derived_features: derivedFeatures,
    };
    try {
      await api.datasetBuilder.approve(session.session_id, body);
      setPreview(null);
      setSession((prev) => prev ? { ...prev, approved_config: body, status: "benchmark_approved", validation: null } : prev);
      toast.success("Configuration approved");
      go(4);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Approval failed";
      setError(msg);
      toast.error("Approval failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  // ── Step 4: preview ─────────────────────────────────────────────────────────
  async function handlePreview() {
    if (!session) return;
    setBusy(true);
    setBusyLabel("Running preview query…");
    setError(null);
    try {
      const result = await api.datasetBuilder.preview(session.session_id);
      setPreview(result);
      setSession((prev) => prev ? { ...prev, validation: result.validation, status: "preview_ready" } : prev);
      if (result.validation.errors.length > 0) {
        toast.error("Validation errors found", { description: result.validation.errors[0] });
      } else {
        toast.success("Preview ready", {
          description: `${result.validation.total_rows.toLocaleString()} rows · ${(result.validation.adverse_rate * 100).toFixed(1)}% adverse`,
        });
        go(5);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Preview failed";
      setError(msg);
      toast.error("Preview failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  // ── Step 5: export ──────────────────────────────────────────────────────────
  async function handleExport() {
    if (!session) return;
    setBusy(true);
    setBusyLabel("Exporting CSV…");
    setError(null);
    try {
      const url = api.datasetBuilder.exportCsvUrl(session.session_id);
      const resp = await fetch(url, { method: "POST", credentials: "include" });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail ?? "Export failed");
      }
      const blob = await resp.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `dataset_${session.session_id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("CSV exported", { description: "Ready to upload to the onboarding wizard." });
      setSession((prev) => prev ? { ...prev, status: "exported" } : prev);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Export failed";
      setError(msg);
      toast.error("Export failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  async function handleSendToOnboarding() {
    if (!session) return;
    setBusy(true);
    setBusyLabel("Sending dataset to onboarding…");
    setError(null);
    try {
      const result = await api.datasetBuilder.handoffToOnboarding(session.session_id);
      toast.success("Dataset sent to onboarding", {
        description: `${result.row_count.toLocaleString()} rows · ${result.column_count} columns profiled in onboarding.`,
      });
      window.location.href = `/onboarding?session_id=${encodeURIComponent(result.onboarding_session.session_id)}`;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Onboarding handoff failed";
      setError(msg);
      toast.error("Onboarding handoff failed", { description: msg });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setSession(null);
    setStep(1);
    setMaxStep(1);
    setError(null);
    setPreview(null);
    setCaseDesc(""); setDecisionPoint(""); setPredTarget("");
    setHasGT(false); setGtColumn(""); setGtTable(""); setAdverseVals("");
    setDecisionObject(""); setOperatorAction(""); setPreferredEntities("");
    setGrainTable(""); setEntityKey(""); setBenchmarkDesc(""); setBenchmarkSql(""); setFeatureCols([]);
    setJoinSql(""); setDerivedFeatures([]);
    setSelectedTable("");
    setSourceMode("file");
    setLocalFilePath("");
    setDatabaseUrl("");
    setSourceSchema("");
    setIncludeTables("");
    setChunkSize("5000");
  }

  return (
    <div className="page-shell">
      {/* Header */}
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Pre-Onboarding</div>
            <h1 className="page-title">Dataset Builder</h1>
            <p className="page-description page-description-wide">
              Turn a raw database or SQL dump into a benchmark-labeled CSV ready for the onboarding wizard.
            </p>
          </div>
          {session && (
            <div className="page-actions">
              <button type="button" className="btn secondary sm" onClick={reset}>
                <RotateCcw size={13} /> Start over
              </button>
            </div>
          )}
        </div>
        <div className="db-step-rail-wrap">
          <StepRail current={step} max={maxStep} />
        </div>
      </section>

      {error && (
        <div className="panel" style={{ padding: "1rem" }}>
          <div className="form-error">{error}</div>
        </div>
      )}

      {/* ── Step 1: Upload ───────────────────────────────────────────────── */}
      {step === 1 && (
        <section className="panel db-step-panel">
          <div className="section-label">Step 1 — Connect your data source</div>
          <p className="page-description">
            Start from a SQL dump / SQLite file, or connect directly to a relational database and materialize a local snapshot for analysis.
          </p>

          <div className="db-nav-row" style={{ marginBottom: "1rem" }}>
            <button
              type="button"
              className={`btn ${sourceMode === "file" ? "" : "secondary"}`}
              onClick={() => setSourceMode("file")}
            >
              <Upload size={14} /> File upload
            </button>
            <button
              type="button"
              className={`btn ${sourceMode === "local_path" ? "" : "secondary"}`}
              onClick={() => setSourceMode("local_path")}
              style={{ display: "none" }}
            >
              <Database size={14} /> Local file path
            </button>
            <button
              type="button"
              className={`btn ${sourceMode === "database" ? "" : "secondary"}`}
              onClick={() => setSourceMode("database")}
            >
              <Database size={14} /> Direct database
            </button>
          </div>

          {sourceMode === "file" ? (
            <div
              className={`db-dropzone${busy ? " loading" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) void handleFile(f);
              }}
              onClick={() => !busy && fileRef.current?.click()}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".sql,.dump,.sqlite,.db"
                style={{ display: "none" }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }}
              />
              {busy ? (
                <>
                  <Loader2 size={36} className="db-spin" />
                  <div className="db-dropzone-label">{busyLabel}</div>
                </>
              ) : (
                <>
                  <Upload size={36} className="db-dropzone-icon" />
                  <div className="db-dropzone-label">Drop SQL dump or SQLite file here</div>
                  <div className="db-dropzone-sub">or click to browse · .sql .dump .sqlite .db · max 100 MB</div>
                </>
              )}
            </div>
          ) : sourceMode === "local_path" ? (
            <div className="panel-inset">
              <div className="field">
                <label>Local SQL / SQLite file path</label>
                <input
                  value={localFilePath}
                  onChange={(e) => setLocalFilePath(e.target.value)}
                  placeholder="e.g. C:\\Users\\atikd\\Desktop\\projects\\causal_os_mvp\\cafe_erp_data\\myapp202604211600.sql"
                />
              </div>
              <div className="db-field-hint" style={{ marginBottom: "1rem" }}>
                Best option for multi-GB dumps on the same machine. The backend reads the file directly from disk instead of uploading it through the browser.
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy || !localFilePath.trim()}
                onClick={() => void handleLocalFileSource()}
              >
                {busy ? (
                  <><Loader2 size={14} className="db-spin" />{busyLabel}</>
                ) : (
                  <><Database size={14} />Load local file</>
                )}
              </button>
            </div>
          ) : (
            <div className="panel-inset">
              <div className="field">
                <label>Database URL</label>
                <input
                  value={databaseUrl}
                  onChange={(e) => setDatabaseUrl(e.target.value)}
                  placeholder="e.g. postgresql+psycopg://user:pass@host:5432/dbname"
                />
              </div>
              <div className="field">
                <label>Source schema (optional)</label>
                <input
                  value={sourceSchema}
                  onChange={(e) => setSourceSchema(e.target.value)}
                  placeholder="e.g. public"
                />
              </div>
              <div className="field">
                <label>Restrict to specific tables (optional, comma-separated)</label>
                <input
                  value={includeTables}
                  onChange={(e) => setIncludeTables(e.target.value)}
                  placeholder="e.g. orders, order_items, customers"
                />
              </div>
              <div className="field">
                <label>Chunk size for snapshot copy</label>
                <input
                  value={chunkSize}
                  onChange={(e) => setChunkSize(e.target.value)}
                  placeholder="5000"
                />
              </div>
              <div className="db-field-hint" style={{ marginBottom: "1rem" }}>
                Supported through sync SQLAlchemy drivers. Use direct source loading for SQLite and sync PostgreSQL/MySQL/SQL Server URLs. The builder still materializes a local snapshot before analysis.
              </div>
              <button
                type="button"
                className="btn"
                disabled={busy || !databaseUrl.trim()}
                onClick={() => void handleDatabaseSource()}
              >
                {busy ? (
                  <><Loader2 size={14} className="db-spin" />{busyLabel}</>
                ) : (
                  <><Database size={14} />Connect and inspect</>
                )}
              </button>
            </div>
          )}
        </section>
      )}

      {/* ── Step 2: Define objective ─────────────────────────────────────── */}
      {step === 2 && schema && (
        <div className="db-two-col">
          <section className="panel db-step-panel">
            <div className="section-label">Schema Explorer</div>
            <SchemaExplorer schema={schema} selectedTable={selectedTable} onSelectTable={setSelectedTable} />
          </section>

          <section className="panel db-step-panel">
            <div className="section-label">Step 2 — Define the objective</div>
            <p className="page-description">
              Tell the AI what one case means and what you are trying to predict. Be specific.
            </p>

            <div className="field">
              <label>One case/row represents</label>
              <input
                value={caseDesc}
                onChange={(e) => setCaseDesc(e.target.value)}
                placeholder="e.g. one active purchase order before final receipt"
              />
            </div>
            <div className="field">
              <label>Decision is made at</label>
              <input
                value={decisionPoint}
                onChange={(e) => setDecisionPoint(e.target.value)}
                placeholder="e.g. before the order is closed or fulfilled"
              />
            </div>
            <div className="field">
              <label>We want to predict</label>
              <input
                value={predTarget}
                onChange={(e) => setPredTarget(e.target.value)}
                placeholder="e.g. partial receipt / late delivery / inventory discrepancy"
              />
            </div>
            <div className="field">
              <label>Decision object (optional)</label>
              <input
                value={decisionObject}
                onChange={(e) => setDecisionObject(e.target.value)}
                placeholder="e.g. shipment, order, claim, transaction"
              />
            </div>
            <div className="field">
              <label>Operator action after a flag (optional)</label>
              <input
                value={operatorAction}
                onChange={(e) => setOperatorAction(e.target.value)}
                placeholder="e.g. escalate for manual review before closure"
              />
            </div>
            <div className="field">
              <label>Preferred entity hints (optional, comma-separated)</label>
              <input
                value={preferredEntities}
                onChange={(e) => setPreferredEntities(e.target.value)}
                placeholder="e.g. shipment, route, branch"
              />
            </div>

            <div className="field">
              <label className="db-checkbox-label">
                <input
                  type="checkbox"
                  checked={hasGT}
                  onChange={(e) => setHasGT(e.target.checked)}
                />
                A ground-truth outcome column exists in the data
              </label>
            </div>

            {hasGT && (
              <>
                <div className="field">
                  <label>Ground-truth table</label>
                  <AppSelect
                    value={gtTable}
                    onChange={setGtTable}
                    options={[
                      { value: "", label: "— select table —" },
                      ...schema.tables.map((t) => ({ value: t.name, label: t.name })),
                    ]}
                  />
                </div>
                <div className="field">
                  <label>Ground-truth column</label>
                  <input
                    value={gtColumn}
                    onChange={(e) => setGtColumn(e.target.value)}
                    placeholder="e.g. final_outcome"
                  />
                </div>
                <div className="field">
                  <label>Values that mean ADVERSE (comma-separated)</label>
                  <input
                    value={adverseVals}
                    onChange={(e) => setAdverseVals(e.target.value)}
                    placeholder="e.g. FAILED, PARTIAL, REJECTED"
                  />
                </div>
              </>
            )}

            {error && <div className="form-error">{error}</div>}

            <button
              type="button"
              className="btn"
              disabled={busy || !caseDesc.trim() || !decisionPoint.trim() || !predTarget.trim()}
              onClick={() => void handleAnalyze()}
            >
              {busy ? (
                <><Loader2 size={14} className="db-spin" />{busyLabel}</>
              ) : (
                <><Sparkles size={14} />Analyze with AI</>
              )}
            </button>
          </section>
        </div>
      )}

      {/* ── Step 3: Review proposal ──────────────────────────────────────── */}
      {step === 3 && schema && (
        <div className="db-two-col">
          <section className="panel db-step-panel">
            <div className="section-label">Schema Explorer</div>
            <SchemaExplorer schema={schema} selectedTable={selectedTable} onSelectTable={setSelectedTable} />
          </section>

          <section className="panel db-step-panel">
            <div className="section-label">Step 3 — Review &amp; edit AI proposal</div>

            {proposal && (
              <div className={`db-confidence-banner ${proposal.confidence}`}>
                <Sparkles size={13} />
                AI confidence: <strong>{proposal.confidence}</strong>
                {proposal.confidence === "low" && " — review all fields carefully before continuing."}
              </div>
            )}

            <div className="field">
              <label>Grain table (one row = one case)</label>
              <AppSelect
                value={grainTable}
                onChange={setGrainTable}
                options={[
                  { value: "", label: "— select —" },
                  ...schema.tables.map((t) => ({
                    value: t.name,
                    label: `${t.name} (${t.row_count.toLocaleString()} rows)`,
                  })),
                ]}
              />
            </div>

            <div className="field">
              <label>Entity key column</label>
              <AppSelect
                value={entityKey}
                onChange={setEntityKey}
                options={[
                  { value: "", label: "— select —" },
                  ...(schema.tables.find((t) => t.name === grainTable)?.columns ?? []).map((c) => ({
                    value: c.name,
                    label: `${c.name} (${c.type})`,
                  })),
                ]}
              />
            </div>

            <div className="field">
              <label>Benchmark rule (plain English — for your reference)</label>
              <textarea
                rows={2}
                value={benchmarkDesc}
                onChange={(e) => setBenchmarkDesc(e.target.value)}
                placeholder="e.g. A case is adverse when the final receipt quantity is less than 90% of ordered"
              />
            </div>

            <div className="field">
              <label>Benchmark SQL condition (WHERE clause — cases matching this → ADVERSE)</label>
              <textarea
                rows={3}
                value={benchmarkSql}
                onChange={(e) => setBenchmarkSql(e.target.value)}
                placeholder="e.g. receipt_qty < order_qty * 0.9 OR status = 'PARTIAL'"
                className="db-sql-input"
              />
              <span className="db-field-hint">
                Only read-only conditions. No DROP / DELETE / INSERT / UPDATE allowed.
              </span>
              {benchmarkSqlIssue && (
                <div className={`db-alert db-alert-${benchmarkSqlIssue.type === "error" ? "error" : "warning"}`} style={{ marginTop: "0.5rem" }}>
                  <div className="db-alert-row">
                    <AlertTriangle size={13} />
                    {benchmarkSqlIssue.message}
                  </div>
                </div>
              )}
            </div>

            <div className="field">
              <label>Feature columns ({featureCols.length} selected)</label>
              <FeatureSelector
                allColumns={allColumns}
                selected={featureCols}
                onChange={setFeatureCols}
              />
            </div>

            {proposal?.assumptions && (
              <div className="panel-inset db-assumptions">
                <div className="db-assumptions-label">AI assumptions</div>
                <div className="db-assumptions-body">{proposal.assumptions}</div>
              </div>
            )}
            {!!proposal?.grain_candidates?.length && (
              <div className="panel-inset db-assumptions">
                <div className="db-assumptions-label">Candidate grain tables</div>
                <div className="db-assumptions-body">{proposal.grain_candidates.join(", ")}</div>
              </div>
            )}
            {!!proposal?.benchmark_candidates?.length && (
              <div className="panel-inset db-assumptions">
                <div className="db-assumptions-label">Benchmark candidates</div>
                <div className="db-assumptions-body">
                  {proposal.benchmark_candidates.map((candidate) => (
                    <div key={candidate.name} style={{ marginBottom: "0.75rem" }}>
                      <div>
                        <strong>{candidate.name}</strong> ({candidate.risk})
                      </div>
                      <div>{candidate.rationale}</div>
                      <button
                        type="button"
                        className="btn secondary sm"
                        style={{ marginTop: "0.4rem" }}
                        onClick={() => setBenchmarkSql(candidate.sql_condition)}
                      >
                        Use this condition
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <DerivedFeatureEditor
              features={derivedFeatures}
              onRemove={(alias) => setDerivedFeatures((prev) => prev.filter((feature) => feature.alias !== alias))}
            />
            {!!proposal?.validation_focus?.length && (
              <div className="panel-inset db-assumptions">
                <div className="db-assumptions-label">Validation focus</div>
                <div className="db-assumptions-body">
                  {proposal.validation_focus.map((item) => (
                    <div key={item}>{item}</div>
                  ))}
                </div>
              </div>
            )}
            {!!proposal?.unresolved_questions?.length && (
              <div className="panel-inset db-assumptions">
                <div className="db-assumptions-label">Unresolved questions</div>
                <div className="db-assumptions-body">
                  {proposal.unresolved_questions.map((item) => (
                    <div key={item.question} style={{ marginBottom: "0.6rem" }}>
                      <div>
                        <strong>{item.severity}</strong> — {item.question}
                      </div>
                      <div>{item.rationale}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="field">
              <label>Join SQL (optional, read-only joins only)</label>
              <textarea
                rows={2}
                value={joinSql}
                onChange={(e) => setJoinSql(e.target.value)}
                placeholder='e.g. LEFT JOIN "Route" ON "Route"."id" = "Shipment"."routeId"'
                className="db-sql-input"
              />
            </div>

            {error && <div className="form-error">{error}</div>}

            <div className="db-nav-row">
              <button type="button" className="btn secondary" onClick={() => go(2)}>
                <ChevronLeft size={14} /> Back
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || !grainTable || !entityKey || featureCols.length === 0 || !benchmarkSql.trim()}
                onClick={() => void handleApprove()}
              >
                {busy ? <><Loader2 size={14} className="db-spin" />{busyLabel}</> : <>Approve &amp; Preview <ChevronRight size={14} /></>}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* ── Step 4: Preview ──────────────────────────────────────────────── */}
      {step === 4 && (
        <section className="panel db-step-panel">
          <div className="section-label">Step 4 — Preview extraction (first 200 rows)</div>

          {busy ? (
            <div className="db-loading-row">
              <Loader2 size={18} className="db-spin" />
              <span>{busyLabel}</span>
            </div>
          ) : preview ? (
            <>
              <ValidationSummary v={preview.validation} />

              {preview.validation.errors.length === 0 && (
                <div className="db-nav-row" style={{ marginTop: "1rem" }}>
                  <button type="button" className="btn secondary" onClick={() => go(3)}>
                    <ChevronLeft size={14} /> Edit configuration
                  </button>
                  <button type="button" className="btn" onClick={() => go(5)}>
                    Looks good — Export <ChevronRight size={14} />
                  </button>
                </div>
              )}

              {preview.validation.errors.length > 0 && (
                <div className="db-nav-row" style={{ marginTop: "1rem" }}>
                  <button type="button" className="btn secondary" onClick={() => go(3)}>
                    <ChevronLeft size={14} /> Fix configuration
                  </button>
                </div>
              )}

              <div className="section-label" style={{ marginTop: "1.5rem" }}>Sample rows</div>
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      {preview.columns.map((col) => <th key={col}>{col}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 50).map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td key={j} className={preview.columns[j] === "benchmark"
                            ? `badge ${String(cell).toLowerCase()}` : "table-muted"}>
                            {cell === null ? <span className="db-null">null</span> : String(cell).slice(0, 60)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => void handlePreview()}>
              Run Preview
            </button>
          )}

          {!preview && !busy && (
            <button type="button" className="btn" onClick={() => void handlePreview()}>
              <ChevronRight size={14} /> Run Preview
            </button>
          )}
        </section>
      )}

      {/* trigger preview on enter step 4 */}
      {step === 4 && !preview && !busy && (() => { void handlePreview(); return null; })()}

      {/* ── Step 5: Export ───────────────────────────────────────────────── */}
      {step === 5 && (
        <section className="panel db-step-panel">
          <div className="section-label">Step 5 — Export CSV</div>

          {session?.validation && <ValidationSummary v={session.validation} />}

          <div className="db-export-card">
            <div className="db-export-icon"><CheckCircle size={40} /></div>
            <div className="db-export-title">Dataset is ready</div>
            <div className="db-export-desc">
              Your CSV will have one row per case with a <code>benchmark</code> column
              containing <code>adverse</code> / <code>non_adverse</code> labels —
              exactly what the onboarding wizard expects.
            </div>
            <div className="db-nav-row" style={{ marginTop: "1rem", justifyContent: "center" }}>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void handleSendToOnboarding()}
              >
                {busy && busyLabel.includes("onboarding")
                  ? <><Loader2 size={14} className="db-spin" />{busyLabel}</>
                  : <>Open in Onboarding <ChevronRight size={14} /></>}
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={busy}
                onClick={() => void handleExport()}
              >
                {busy && !busyLabel.includes("onboarding")
                  ? <><Loader2 size={14} className="db-spin" />{busyLabel}</>
                  : <><Download size={14} />Download CSV</>}
              </button>
            </div>
            {session?.status === "exported" && (
              <div className="db-export-next">
                <CheckCircle size={13} />
                CSV downloaded. Now go to{" "}
                <a href="/onboarding" className="mono-link">Onboarding</a>{" "}
                and upload this file to begin training.
              </div>
            )}
          </div>

          <div className="db-nav-row" style={{ marginTop: "1.5rem" }}>
            <button type="button" className="btn secondary" onClick={() => go(4)}>
              <ChevronLeft size={14} /> Back to preview
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function describeDatabaseSourceJob(job: Job): string {
  switch (job.stage) {
    case "connect_source":
      return "Connecting to source database…";
    case "materialize_snapshot":
      return "Building local snapshot from source tables…";
    case "introspect_snapshot":
      return "Inspecting imported schema…";
    case "complete":
      return "Database source loaded.";
    default:
      return `Loading database source… ${job.progress}%`;
  }
}

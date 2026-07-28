"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle, XCircle, Loader2, RefreshCw, Clock } from "lucide-react";

import { api } from "@/lib/api";
import type { Job, JobListResponse } from "@/lib/types";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  running: "Running",
  done:    "Done",
  failed:  "Failed",
};

const JOB_TYPE_LABEL: Record<string, string> = {
  graph_learn:               "Graph Learning",
  verifier_pipeline:         "Verifier Training",
  discovery_benchmark:       "Discovery Benchmark",
  verifier_benchmark:        "Verifier Benchmark",
  energy_verifier_comparison:"Energy Comparison",
};

function jobTypeLabel(t: string) {
  return JOB_TYPE_LABEL[t] ?? t.replaceAll("_", " ");
}

function elapsed(created: string, finished: string | null) {
  const start = new Date(created).getTime();
  const end = finished ? new Date(finished).getTime() : Date.now();
  const s = Math.round((end - start) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

function StatusChip({ status }: { status: string }) {
  const cls =
    status === "done"    ? "job-chip done" :
    status === "failed"  ? "job-chip failed" :
    status === "running" ? "job-chip running" :
    "job-chip pending";
  const Icon =
    status === "done"    ? CheckCircle :
    status === "failed"  ? XCircle :
    status === "running" ? Loader2 :
    Clock;
  return (
    <span className={cls}>
      <Icon size={11} className={status === "running" ? "spin" : undefined} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function ProgressBar({ progress, status }: { progress: number; status: string }) {
  if (status === "pending") return <span className="table-muted">—</span>;
  const cls = status === "done" ? "success" : status === "failed" ? "danger" : "";
  return (
    <div className="job-progress-cell">
      <div className="metric-bar job-progress-bar">
        <div className={`metric-bar-fill ${cls}`} style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
      <span className="table-num">{status === "done" ? "100" : progress}%</span>
    </div>
  );
}

export default function OpsPage() {
  const [data, setData]         = useState<JobListResponse | null>(null);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.ops.listJobs(100);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Auto-refresh when any job is running
  useEffect(() => {
    const hasRunning = data?.items.some((j) => j.status === "running" || j.status === "pending");
    if (hasRunning) {
      pollRef.current = setInterval(() => { void load(); }, 3000);
    } else {
      if (pollRef.current) clearInterval(pollRef.current);
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [data, load]);

  const items: Job[] = data?.items ?? [];
  const running  = items.filter((j) => j.status === "running").length;
  const pending  = items.filter((j) => j.status === "pending").length;
  const failed   = items.filter((j) => j.status === "failed").length;
  const done     = items.filter((j) => j.status === "done").length;

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Platform Operations</div>
            <h1 className="page-title">Job Monitor</h1>
            <p className="page-description">
              Track background jobs for graph learning, verifier training, and evaluation benchmarks.
              Running jobs refresh automatically every 3 seconds.
            </p>
          </div>
          <button
            className="btn secondary"
            onClick={() => { setLoading(true); void load(); }}
            disabled={loading}
            style={{ alignSelf: "flex-end" }}
          >
            <RefreshCw size={14} className={loading ? "spin" : undefined} />
            Refresh
          </button>
        </div>
      </section>

      {/* Stats strip */}
      {!loading && items.length > 0 && (
        <div className="metrics-grid">
          <div className={`metric-card ${running > 0 ? "accent" : ""}`}>
            <span>Running</span>
            <strong>{running}</strong>
          </div>
          <div className={`metric-card ${pending > 0 ? "warning" : ""}`}>
            <span>Pending</span>
            <strong>{pending}</strong>
          </div>
          <div className={`metric-card ${failed > 0 ? "danger" : ""}`}>
            <span>Failed</span>
            <strong>{failed}</strong>
          </div>
          <div className="metric-card success">
            <span>Completed</span>
            <strong>{done}</strong>
          </div>
        </div>
      )}

      {loading && (
        <div className="metrics-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="metric-card">
              <div className="skeleton skeleton-text" style={{ width: "55%", marginBottom: "0.5rem" }} />
              <div className="skeleton skeleton-title" style={{ width: "35%" }} />
            </div>
          ))}
        </div>
      )}

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        {error && (
          <div style={{ padding: "1rem" }}>
            <div className="form-error">{error}</div>
          </div>
        )}

        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Job Type</th>
                <th>Status</th>
                <th>Domain</th>
                <th>Stage</th>
                <th>Progress</th>
                <th>Elapsed</th>
                <th>Finished</th>
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  <td><div className="skeleton skeleton-text" style={{ width: "70%" }} /></td>
                  <td><div className="skeleton skeleton-badge" /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "50%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "45%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "60%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "35%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
                </tr>
              ))}

              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">
                      <Clock className="empty-state-icon" />
                      <div className="empty-state-title">No jobs yet</div>
                      <div className="empty-state-desc">
                        Trigger graph learning, verifier training, or evaluation benchmarks to see jobs here.
                      </div>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && items.map((job) => (
                <tr key={job.id}>
                  <td style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                    {jobTypeLabel(job.job_type)}
                  </td>
                  <td><StatusChip status={job.status} /></td>
                  <td className="table-muted">
                    {String(job.params?.domain_key ?? "—")}
                  </td>
                  <td className="table-muted">
                    {job.stage ? job.stage.replaceAll("_", " ") : "—"}
                  </td>
                  <td><ProgressBar progress={job.progress} status={job.status} /></td>
                  <td className="table-ts">
                    {elapsed(job.created_at, job.finished_at)}
                  </td>
                  <td className="table-ts">
                    {job.finished_at ? new Date(job.finished_at).toLocaleString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && items.length > 0 && (
          <div className="table-footer">
            <span className="table-footer-count">{items.length} job{items.length === 1 ? "" : "s"} total</span>
            {(running > 0 || pending > 0) && (
              <span className="job-live-indicator">
                <span className="job-live-dot" />
                Live — refreshing every 3s
              </span>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

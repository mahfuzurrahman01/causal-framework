"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GitMerge, Loader, CheckCircle, XCircle, RefreshCw } from "lucide-react";

import { useDomains } from "@/components/domain/DomainProvider";
import { ProposalStatusBadge } from "@/components/graph/ProposalStatusBadge";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import { getSession } from "@/lib/auth";
import type { GraphProposalListResponse, Job } from "@/lib/types";

function formatProposalKind(kind: string) {
  return kind === "outcome_feedback" ? "Outcome feedback" : "Structure learning";
}

// ── Job status pill ───────────────────────────────────────────────────────────

function JobPill({ job, onDone }: { job: Job; onDone: () => void }) {
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (job.status === "done" || job.status === "failed") return;
    pollRef.current = setInterval(async () => {
      try {
        const updated = await api.ops.getJob(job.id);
        if (updated.status === "done" || updated.status === "failed") {
          clearInterval(pollRef.current!);
          onDone();
        }
      } catch {
        clearInterval(pollRef.current!);
      }
    }, 2000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [job.id, job.status, onDone]);

  const icon =
    job.status === "done"    ? <CheckCircle size={12} style={{ color: "var(--success)" }} /> :
    job.status === "failed"  ? <XCircle size={12} style={{ color: "var(--danger)" }} /> :
    <Loader size={12} style={{ color: "var(--accent)", animation: "spin 1s linear infinite" }} />;

  const label =
    job.status === "done"   ? `Done — ${job.result?.algorithm ?? ""} ${job.params?.domain_key ?? ""}` :
    job.status === "failed" ? `Failed: ${job.error ?? "unknown"}` :
    `${job.stage ?? "pending"}… ${job.progress}%`;

  const labelCls =
    job.status === "failed" ? "job-pill-label danger" :
    job.status === "done"   ? "job-pill-label success" :
    "job-pill-label muted";

  return (
    <div className="panel-inset job-pill">
      {icon}
      <span className={labelCls}>{label}</span>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function GraphProposalsPage() {
  const { domains, getDomainLabel } = useDomains();
  const [data, setData]                   = useState<GraphProposalListResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("");
  const [status, setStatus]               = useState("pending_review");
  const [error, setError]                 = useState<string | null>(null);

  // Learn trigger state
  const [learnDomain, setLearnDomain]     = useState("");
  const [learnAlgo, setLearnAlgo]         = useState<"pc" | "ges">("pc");
  const [launching, setLaunching]         = useState(false);
  const [launchError, setLaunchError]     = useState<string | null>(null);
  const [activeJobs, setActiveJobs]       = useState<Job[]>([]);
  const [isAdmin, setIsAdmin]             = useState(false);
  const domainOptions = domains.map((d) => ({ value: d.key, label: d.label }));
  const filterDomainOptions = [{ value: "", label: "All Domains" }, ...domainOptions];
  const algoOptions = [
    { value: "pc", label: "PC (constraint)" },
    { value: "ges", label: "GES (score)" },
  ];
  const statusOptions = [
    { value: "pending_review", label: "Pending Review" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
    { value: "", label: "All Statuses" },
  ];

  function loadProposals() {
    let cancelled = false;
    api.graphProposals.list({
      domain_key: selectedDomainKey || undefined,
      status: status || undefined,
    }).then((result) => {
      if (!cancelled) { setData(result); setError(null); }
    }).catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load proposals");
    });
    return () => { cancelled = true; };
  }

  useEffect(loadProposals, [selectedDomainKey, status]);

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

  async function handleRunLearning() {
    const dk = learnDomain || domains[0]?.key;
    if (!dk) return;
    setLaunching(true);
    setLaunchError(null);
    try {
      const job = await api.ops.triggerGraphLearn({ domain_key: dk, algorithm: learnAlgo });
      setActiveJobs((prev) => [job, ...prev]);
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : "Failed to start learning job");
    } finally {
      setLaunching(false);
    }
  }

  function handleJobDone() {
    // Refresh the proposal list when a job finishes
    loadProposals();
  }

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
            <div>
              <div className="page-kicker">Graph governance</div>
            <h1 className="page-title">Graph proposals</h1>
            <p className="page-description">
              Review structure-learning and outcome-feedback graph changes before promoting them to the active graph.
            </p>
          </div>
        </div>

        {isAdmin ? (
          <div className="panel-inset" style={{ display: "grid", gap: "0.75rem" }}>
            <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Trigger Structure Learning
            </div>
            <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <label className="field" style={{ flex: "1 1 180px" }}>
                <span>Domain</span>
                <AppSelect value={learnDomain} onChange={setLearnDomain} options={domainOptions} />
              </label>
              <label className="field" style={{ flex: "0 1 140px" }}>
                <span>Algorithm</span>
                <AppSelect value={learnAlgo} onChange={(next) => setLearnAlgo(next as "pc" | "ges")} options={algoOptions} />
              </label>
              <button
                className="btn"
                onClick={handleRunLearning}
                disabled={launching || domains.length === 0}
                style={{ alignSelf: "flex-end" }}
                type="button"
              >
                <GitMerge size={13} />
                {launching ? "Starting…" : "Run Learning"}
              </button>
            </div>
            {launchError && <div className="form-error">{launchError}</div>}
            <div style={{ fontSize: "0.73rem", color: "var(--muted)" }}>
              Exports latest decisions → runs {learnAlgo.toUpperCase()} → creates a pending proposal for review below. Takes 10–60 s depending on dataset size.
            </div>

            {activeJobs.length > 0 && (
              <div style={{ display: "grid", gap: "0.35rem" }}>
                {activeJobs.map((job) => (
                  <JobPill key={job.id} job={job} onDone={handleJobDone} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="panel-inset" style={{ display: "grid", gap: "0.35rem" }}>
            <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Review-only access
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--muted)", lineHeight: 1.6 }}>
              Outcome feedback may create pending graph proposals automatically. Operators can inspect them; only admins can launch learning jobs or promote graph changes.
            </div>
          </div>
        )}

        {/* ── Filters ── */}
        <div className="filter-bar">
          <label className="field" style={{ minWidth: 220 }}>
            <span>Domain Filter</span>
            <AppSelect value={selectedDomainKey} onChange={setSelectedDomainKey} options={filterDomainOptions} />
          </label>
          <label className="field" style={{ minWidth: 180 }}>
            <span>Status Filter</span>
            <AppSelect value={status} onChange={setStatus} options={statusOptions} />
          </label>
          <button className="btn secondary sm" onClick={loadProposals} type="button" style={{ alignSelf: "flex-end" }}>
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </section>

      <section className="panel" style={{ padding: "1rem" }}>
        {error ? <div className="form-error">{error}</div> : null}
        {!data && !error ? <div className="empty-state">Loading proposals...</div> : null}
        {data && (
          <div className="resource-grid">
            {data.items.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">No proposals matched this filter</div>
                <div className="empty-state-desc">
                  {isAdmin
                    ? "Use Run Learning above to generate one from current decisions."
                    : "Outcome-feedback proposals will appear here after enough reviewed outcomes are observed."}
                </div>
              </div>
            ) : (
              data.items.map((item) => (
                <Link key={item.id} href={`/graph/proposals/${item.id}`} className="panel resource-card">
                  <div className="resource-card-top">
                    <strong>{item.algorithm_name}</strong>
                    <ProposalStatusBadge status={item.status} />
                  </div>
                  <div className="meta-row">
                    <span>{formatProposalKind(item.proposal_kind)}</span>
                    <span>{getDomainLabel(item.domain_key)}</span>
                    <span>{item.source_graph_version ?? "unknown version"}</span>
                    <span>{item.candidate_count} candidates</span>
                    <span>{item.added_edge_count} add</span>
                    <span>{item.updated_edge_count} update</span>
                    {item.promoted_graph_version ? <span>promoted {item.promoted_graph_version}</span> : null}
                    <span>{new Date(item.created_at).toLocaleString()}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

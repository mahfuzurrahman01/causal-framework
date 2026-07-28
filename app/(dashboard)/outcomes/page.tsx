"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ReferenceLine, ResponsiveContainer, Cell,
} from "recharts";

import { useDomains } from "@/components/domain/DomainProvider";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type { OutcomeSummaryResponse } from "@/lib/types";

type BucketDatum = {
  label: string;
  Total: number;
  Adverse: number;
  rate: number;
  midpoint: number;
};

type TooltipEntry = { dataKey?: string | number; value?: number | string | (number | string)[] };
function CalibrationTooltip({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) {
  if (!active || !payload?.length) return null;
  const total   = payload.find((p) => p.dataKey === "Total")?.value ?? 0;
  const adverse = payload.find((p) => p.dataKey === "Adverse")?.value ?? 0;
  const rate    = payload.find((p) => p.dataKey === "rate")?.value ?? 0;
  return (
    <div className="calib-tooltip">
      <div className="calib-tooltip-header">{label}</div>
      <div className="calib-tooltip-row">
        <span className="calib-tooltip-dot total" />
        <span>Total</span>
        <strong>{Number(total).toLocaleString()}</strong>
      </div>
      <div className="calib-tooltip-row">
        <span className="calib-tooltip-dot adverse" />
        <span>Adverse</span>
        <strong>{Number(adverse).toLocaleString()}</strong>
      </div>
      <div className="calib-tooltip-divider" />
      <div className="calib-tooltip-row">
        <span className="calib-tooltip-dot rate" />
        <span>Adverse Rate</span>
        <strong className={Number(rate) > 50 ? "calib-high" : Number(rate) > 20 ? "calib-mid" : "calib-low"}>
          {Number(rate).toFixed(1)}%
        </strong>
      </div>
    </div>
  );
}

function CalibrationChart({ buckets }: { buckets: OutcomeSummaryResponse["calibration_buckets"] }) {
  if (buckets.length === 0) return null;

  const data: BucketDatum[] = buckets.map((b) => ({
    label:    b.bucket_label,
    Total:    b.total,
    Adverse:  b.default_count,
    rate:     parseFloat((b.default_rate * 100).toFixed(1)),
    midpoint: parseFloat((((b.range_min + b.range_max) / 2) * 100).toFixed(1)),
  }));

  const maxCount = Math.max(...data.map((d) => d.Total));

  return (
    <div className="calib-chart-outer">
      <div className="calib-chart-legend">
        <span className="calib-legend-item"><span className="calib-legend-swatch total" />Volume</span>
        <span className="calib-legend-item"><span className="calib-legend-swatch adverse" />Adverse Count</span>
        <span className="calib-legend-item"><span className="calib-legend-swatch rate" />Adverse Rate %</span>
        <span className="calib-legend-item calib-legend-ref"><span className="calib-legend-swatch ref" />Perfect calibration</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 48, bottom: 8, left: 8 }} barGap={3}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(60,80,100,0.07)" vertical={false} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "var(--muted)", fontFamily: "inherit" }}
          />
          <YAxis
            yAxisId="left"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "var(--muted)", fontFamily: "inherit" }}
            allowDecimals={false}
            domain={[0, Math.ceil(maxCount * 1.15)]}
            width={48}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => `${v}%`}
            tick={{ fontSize: 11, fill: "var(--muted)", fontFamily: "inherit" }}
            domain={[0, 100]}
            width={40}
          />
          <Tooltip content={<CalibrationTooltip />} cursor={{ fill: "rgba(60,80,100,0.04)" }} />
          <Line
            yAxisId="right"
            type="linear"
            dataKey="midpoint"
            stroke="rgba(100,140,180,0.4)"
            strokeDasharray="4 3"
            strokeWidth={1.5}
            dot={false}
            activeDot={false}
            legendType="none"
          />
          <Bar yAxisId="left" dataKey="Total" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {data.map((d, i) => (
              <Cell key={i} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1} />
            ))}
          </Bar>
          <Bar yAxisId="left" dataKey="Adverse" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={d.rate > 50 ? "rgba(192,57,43,0.75)" : d.rate > 20 ? "rgba(180,83,9,0.65)" : "rgba(13,122,95,0.55)"}
                stroke={d.rate > 50 ? "#c0392b" : d.rate > 20 ? "#b45309" : "#0d7a5f"}
                strokeWidth={1}
              />
            ))}
          </Bar>
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="rate"
            stroke="#c0392b"
            strokeWidth={2.5}
            dot={(props: { cx?: number; cy?: number; payload?: BucketDatum }) => {
              const { cx = 0, cy = 0, payload: p } = props;
              const rate = p?.rate ?? 0;
              return (
                <circle
                  key={p?.label}
                  cx={cx}
                  cy={cy}
                  r={4}
                  fill={rate > 50 ? "#c0392b" : rate > 20 ? "#b45309" : "#0d7a5f"}
                  stroke="#fff"
                  strokeWidth={1.5}
                />
              );
            }}
            activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  variant,
  barPct,
}: {
  label: string;
  value: string;
  sub?: string;
  variant?: "success" | "danger" | "warning" | "accent" | "";
  barPct?: number;
}) {
  return (
    <div className={`metric-card ${variant ?? ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {sub && <div className="stat-card-sub">{sub}</div>}
      {barPct !== undefined && (
        <div className="metric-bar">
          <div
            className={`metric-bar-fill ${variant || ""}`}
            style={{ width: `${Math.max(2, Math.min(100, barPct))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default function OutcomesPage() {
  const { domains } = useDomains();
  const [summary, setSummary]             = useState<OutcomeSummaryResponse | null>(null);
  const [selectedDomainKey, setSelectedDomainKey] = useState("");
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.outcomes
      .summary(selectedDomainKey || undefined)
      .then((d) => { if (!cancelled) { setSummary(d); setError(null); setLoading(false); } })
      .catch((err) => { if (!cancelled) { setError(err instanceof Error ? err.message : "Failed to load outcomes"); setLoading(false); } });
    return () => { cancelled = true; };
  }, [selectedDomainKey]);

  const benchmarkMode = summary?.benchmark_mode ?? "none";
  const isReviewMode = benchmarkMode === "review_outcome";
  const isMixedMode = benchmarkMode === "mixed";
  const observedLabel = isReviewMode ? "Reviewed Labels" : isMixedMode ? "Benchmarks Used" : "Outcomes Observed";
  const adverseLabel = isReviewMode ? "Negative Labels" : isMixedMode ? "Negative Benchmarks" : "Adverse Outcomes";
  const nonAdverseLabel = isReviewMode ? "Positive Labels" : isMixedMode ? "Positive Benchmarks" : "Non-Adverse Outcomes";
  const adverseRateLabel = isReviewMode ? "Negative Rate" : isMixedMode ? "Negative Benchmark Rate" : "Adverse Rate";
  const adverseAvgLabel = isReviewMode ? "Avg Risk — Negative Label" : isMixedMode ? "Avg Risk — Negative Benchmark" : "Avg Risk — Adverse";
  const nonAdverseAvgLabel = isReviewMode ? "Avg Risk — Positive Label" : isMixedMode ? "Avg Risk — Positive Benchmark" : "Avg Risk — Non-Adverse";
  const observedOutcomeColumn = isReviewMode ? "Reviewed Label" : isMixedMode ? "Benchmark Value" : "Observed Outcome";
  const recentSectionTitle = isReviewMode ? "Recent Reviewed Labels" : isMixedMode ? "Recent Benchmarks" : "Recent Observations";
  const observedAtLabel = isReviewMode ? "Reviewed At" : isMixedMode ? "Recorded At" : "Observed At";
  const benchmarkCoverageSub = isReviewMode
    ? `${((summary?.observed_rate ?? 0) * 100).toFixed(1)}% label coverage`
    : isMixedMode
      ? `${((summary?.observed_rate ?? 0) * 100).toFixed(1)}% benchmark coverage`
      : `${((summary?.observed_rate ?? 0) * 100).toFixed(1)}% observation rate`;
  const benchmarkDescription = isReviewMode
    ? "Compare predicted risk with imported review labels."
    : isMixedMode
      ? "Compare predicted risk with mixed benchmark sources (observed outcomes and reviewed labels)."
      : "Compare predicted risk with observed outcomes.";
  const benchmarkSourceSummary = summary
    ? Object.entries(summary.benchmark_sources)
        .map(([source, count]) => `${source}: ${count}`)
        .join(" · ")
    : "";
  const domainOptions = [{ value: "", label: "All Domains" }, ...domains.map((d) => ({ value: d.key, label: d.label }))];

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Decision Memory</div>
            <h1 className="page-title">Outcome Analytics</h1>
            <p className="page-description">
              {benchmarkDescription} Across {domains.length} active domain{domains.length === 1 ? "" : "s"}.
              {benchmarkSourceSummary ? ` Sources: ${benchmarkSourceSummary}.` : ""}
            </p>
          </div>
          <label className="field" style={{ minWidth: 200, alignSelf: "flex-end" }}>
            <span>Domain</span>
            <AppSelect value={selectedDomainKey} onChange={setSelectedDomainKey} options={domainOptions} />
          </label>
        </div>
      </section>

      {error && <div className="panel" style={{ padding: "1rem" }}><div className="form-error">{error}</div></div>}

      {loading && (
        <div className="metrics-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="metric-card">
              <div className="skeleton skeleton-text" style={{ width: "60%", marginBottom: "0.5rem" }} />
              <div className="skeleton skeleton-title" style={{ width: "40%" }} />
            </div>
          ))}
        </div>
      )}

      {summary && (
        <>
          {/* Primary stats */}
          <div className="metrics-grid">
            <StatCard
              label="Total Decisions"
              value={summary.total_decisions.toLocaleString()}
              variant="accent"
            />
            <StatCard
              label={observedLabel}
              value={summary.observed_decisions.toLocaleString()}
              sub={benchmarkCoverageSub}
              barPct={summary.observed_rate * 100}
              variant="accent"
            />
            <StatCard
              label={adverseLabel}
              value={summary.observed_default_count.toLocaleString()}
              sub={summary.observed_decisions > 0 ? `${((summary.observed_default_count / summary.observed_decisions) * 100).toFixed(1)}% of observed` : ""}
              variant="danger"
              barPct={summary.observed_decisions > 0 ? (summary.observed_default_count / summary.observed_decisions) * 100 : 0}
            />
            <StatCard
              label="Avg Predicted Risk"
              value={`${(summary.avg_predicted_default_probability * 100).toFixed(1)}%`}
              variant={summary.avg_predicted_default_probability > 0.5 ? "danger" : summary.avg_predicted_default_probability > 0.3 ? "warning" : "success"}
              barPct={summary.avg_predicted_default_probability * 100}
            />
          </div>

          {/* Calibration summary */}
          <div className="metrics-grid">
            <StatCard
              label={nonAdverseLabel}
              value={summary.observed_non_default_count.toLocaleString()}
              variant="success"
            />
            <StatCard
              label={adverseAvgLabel}
              value={summary.avg_predicted_default_for_defaults !== null
                ? `${(summary.avg_predicted_default_for_defaults * 100).toFixed(1)}%`
                : "N/A"}
              sub={isReviewMode ? "Predicted before negative label" : isMixedMode ? "Predicted before negative benchmark" : "Predicted before adverse outcome"}
              variant="danger"
              barPct={summary.avg_predicted_default_for_defaults !== null ? summary.avg_predicted_default_for_defaults * 100 : undefined}
            />
            <StatCard
              label={nonAdverseAvgLabel}
              value={summary.avg_predicted_default_for_non_defaults !== null
                ? `${(summary.avg_predicted_default_for_non_defaults * 100).toFixed(1)}%`
                : "N/A"}
              sub={isReviewMode ? "Predicted before positive label" : isMixedMode ? "Predicted before positive benchmark" : "Predicted before clean outcome"}
              variant="success"
              barPct={summary.avg_predicted_default_for_non_defaults !== null ? summary.avg_predicted_default_for_non_defaults * 100 : undefined}
            />
            <div className="metric-card">
              <span>Observation Rate</span>
              <strong>{(summary.observed_rate * 100).toFixed(1)}%</strong>
              <div className="metric-bar">
                <div className="metric-bar-fill" style={{ width: `${summary.observed_rate * 100}%` }} />
              </div>
            </div>
          </div>

          {/* By model outcome */}
          <section className="panel panel-section">
            <div className="section-label">Outcomes by Model Decision</div>
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Model Outcome</th>
                    <th>Total</th>
                    <th>Observed</th>
                    <th>{adverseLabel}</th>
                    <th>{nonAdverseLabel}</th>
                    <th>{adverseRateLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.by_model_outcome.map((item) => {
                    const adverseRate = item.with_observed_outcome > 0
                      ? (item.observed_defaults / item.with_observed_outcome) * 100
                      : 0;
                    return (
                      <tr key={item.decision_outcome}>
                        <td><span className={`badge ${item.decision_outcome.toLowerCase()}`}>{item.decision_outcome}</span></td>
                        <td className="table-num">{item.total}</td>
                        <td className="table-num">{item.with_observed_outcome}</td>
                        <td className={`table-num${item.observed_defaults > 0 ? " text-danger" : ""}`}>{item.observed_defaults}</td>
                        <td className={`table-num${item.observed_non_defaults > 0 ? " text-success" : ""}`}>{item.observed_non_defaults}</td>
                        <td>
                          <div className="risk-bar-cell">
                            <div className="metric-bar risk-bar-mini">
                              <div
                                className={`metric-bar-fill ${adverseRate > 50 ? "danger" : adverseRate > 20 ? "warning" : "success"}`}
                                style={{ width: `${adverseRate}%` }}
                              />
                            </div>
                            <span className="table-num">{adverseRate.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Calibration buckets */}
          <section className="panel panel-section">
            <div className="section-label">Calibration — Predicted Risk vs Actual Adverse Rate</div>
            <CalibrationChart buckets={summary.calibration_buckets} />
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Risk Bucket</th>
                    <th>Total</th>
                    <th>Observed</th>
                    <th>{adverseLabel}</th>
                    <th>{adverseRateLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.calibration_buckets.map((bucket) => (
                    <tr key={bucket.bucket_label}>
                      <td className="table-bold">{bucket.bucket_label}</td>
                      <td className="table-num">{bucket.total}</td>
                      <td className="table-num">{bucket.observed_count}</td>
                      <td className="table-num">{bucket.default_count}</td>
                      <td>
                        <div className="risk-bar-cell">
                          <div className="metric-bar risk-bar-mini">
                            <div
                              className={`metric-bar-fill ${bucket.default_rate > 0.5 ? "danger" : bucket.default_rate > 0.2 ? "warning" : "success"}`}
                              style={{ width: `${bucket.default_rate * 100}%` }}
                            />
                          </div>
                          <span className="table-num">{(bucket.default_rate * 100).toFixed(1)}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Recent observations */}
          <section className="panel panel-section">
            <div className="section-label">{recentSectionTitle}</div>
            {summary.recent_observations.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-title">{isReviewMode ? "No reviewed labels yet" : isMixedMode ? "No benchmark rows yet" : "No recorded outcomes yet"}</div>
                <div className="empty-state-desc">
                  {isReviewMode
                    ? "Import or review loan-approval decisions to populate this view."
                    : isMixedMode
                      ? "Add observed outcomes or reviewed labels to populate this view."
                    : "Record outcomes from decision detail pages to populate this view."}
                </div>
              </div>
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Entity</th>
                      <th>Model Outcome</th>
                      <th>{observedOutcomeColumn}</th>
                      <th>Predicted Risk</th>
                      <th>{observedAtLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recent_observations.map((item) => (
                      <tr key={item.db_id}>
                        <td>
                          <Link href={`/decisions/${item.db_id}`} className="mono-link">
                            {item.entity_id}
                          </Link>
                        </td>
                        <td><span className={`badge ${item.model_outcome.toLowerCase()}`}>{item.model_outcome}</span></td>
                        <td className="table-num">{item.observed_outcome}</td>
                        <td>
                          <span className={`risk-score ${item.default_probability > 0.6 ? "high" : item.default_probability > 0.35 ? "medium" : "low"}`}>
                            {(item.default_probability * 100).toFixed(1)}%
                          </span>
                        </td>
                        <td className="table-ts">
                          {item.observed_at ? new Date(item.observed_at).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

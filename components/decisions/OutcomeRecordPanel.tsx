"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { useDomains } from "@/components/domain/DomainProvider";
import { AppSelect } from "@/components/ui/AppSelect";
import { api } from "@/lib/api";
import type { DecisionResponse } from "@/lib/types";

export function OutcomeRecordPanel({
  decision,
  onRecorded,
}: {
  decision: DecisionResponse;
  onRecorded: () => void | Promise<void>;
}) {
  const { getDomain } = useDomains();
  const domain = getDomain(decision.domain_key);
  const outcomeOptions = domain?.observed_outcome_options ?? [];
  const fallbackOutcome = outcomeOptions[0]?.value ?? "OBSERVED";
  const [observedOutcome, setObservedOutcome] = useState(decision.observed_outcome ?? fallbackOutcome);
  const [source, setSource] = useState(decision.observed_outcome_source ?? "manual");
  const [note, setNote] = useState(decision.observed_outcome_note ?? "");
  const [lossAmount, setLossAmount] = useState(
    decision.observed_loss_amount !== null ? String(decision.observed_loss_amount) : "",
  );
  const [daysToOutcome, setDaysToOutcome] = useState(
    decision.observed_days_to_outcome !== null ? String(decision.observed_days_to_outcome) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextObservedOutcome =
      decision.observed_outcome ??
      (outcomeOptions.some((option) => option.value === observedOutcome)
        ? observedOutcome
        : outcomeOptions[0]?.value ?? fallbackOutcome);
    setObservedOutcome(nextObservedOutcome);
    setSource(decision.observed_outcome_source ?? "manual");
    setNote(decision.observed_outcome_note ?? "");
    setLossAmount(decision.observed_loss_amount !== null ? String(decision.observed_loss_amount) : "");
    setDaysToOutcome(decision.observed_days_to_outcome !== null ? String(decision.observed_days_to_outcome) : "");
  }, [
    decision.db_id,
    decision.observed_days_to_outcome,
    decision.observed_loss_amount,
    decision.observed_outcome,
    decision.observed_outcome_note,
    decision.observed_outcome_source,
    fallbackOutcome,
    observedOutcome,
    outcomeOptions,
  ]);

  const existingSummary = useMemo(() => {
    if (!decision.observed_outcome) {
      return null;
    }
    return {
      outcome: decision.observed_outcome,
      source: decision.observed_outcome_source ?? "manual",
      observedAt: decision.observed_at,
      note: decision.observed_outcome_note,
      lossAmount: decision.observed_loss_amount,
      daysToOutcome: decision.observed_days_to_outcome,
    };
  }, [decision]);
  const observedOutcomeOptions = outcomeOptions.map((option) => ({ value: option.value, label: option.label }));
  const sourceOptions = [
    { value: "manual", label: "Manual" },
    { value: "import", label: "Imported" },
    { value: "reviewer", label: "Reviewer" },
  ];

  async function submit() {
    setSaving(true);
    setError(null);

    try {
      await api.decisions.recordOutcome(decision.db_id, {
        observed_outcome: observedOutcome,
        source,
        note,
        loss_amount: lossAmount.trim() === "" ? null : Number(lossAmount),
        days_to_outcome: daysToOutcome.trim() === "" ? null : Number(daysToOutcome),
      });
      toast.success(existingSummary ? "Outcome updated" : "Outcome recorded", {
        description: `${observedOutcome} recorded for case ${decision.decision_id}.`,
      });
      await onRecorded();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to record outcome";
      setError(msg);
      toast.error("Outcome recording failed", { description: msg });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel outcome-record-panel">
      <div className="section-label">Outcome Memory</div>

      {existingSummary ? (
        <div className="panel-inset outcome-summary-card">
          <div className="outcome-summary-row">
            <strong>{existingSummary.outcome}</strong>
            <span className="table-ts">
              {existingSummary.observedAt ? new Date(existingSummary.observedAt).toLocaleString() : "Recorded"}
            </span>
          </div>
          <div className="table-muted">Source: {existingSummary.source}</div>
          {existingSummary.daysToOutcome !== null ? <div className="table-muted">Days to outcome: {existingSummary.daysToOutcome}</div> : null}
          {existingSummary.lossAmount !== null ? <div className="table-muted">Loss amount: {existingSummary.lossAmount.toLocaleString()}</div> : null}
          {existingSummary.note ? <div className="section-desc">{existingSummary.note}</div> : null}
        </div>
      ) : (
        <div className="table-muted">No observed outcome has been recorded for this decision yet.</div>
      )}

      <div className="field">
        <label htmlFor="observed-outcome">Observed Outcome</label>
        <AppSelect id="observed-outcome" value={observedOutcome} onChange={setObservedOutcome} options={observedOutcomeOptions} />
      </div>

      <div className="field">
        <label htmlFor="outcome-source">Outcome Source</label>
        <AppSelect id="outcome-source" value={source} onChange={setSource} options={sourceOptions} />
      </div>

      <div className="field">
        <label htmlFor="days-to-outcome">Days To Outcome</label>
        <input
          id="days-to-outcome"
          inputMode="numeric"
          value={daysToOutcome}
          onChange={(event) => setDaysToOutcome(event.target.value)}
          placeholder="e.g. 120"
        />
      </div>

      <div className="field">
        <label htmlFor="loss-amount">Loss Amount</label>
        <input
          id="loss-amount"
          inputMode="decimal"
          value={lossAmount}
          onChange={(event) => setLossAmount(event.target.value)}
          placeholder="Leave blank if not applicable"
        />
      </div>

      <div className="field">
        <label htmlFor="outcome-note">Outcome Note</label>
        <textarea
          id="outcome-note"
          rows={4}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Capture evidence, operational context, exceptions, and any supporting outcome details."
        />
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <button className="btn" type="button" disabled={saving} onClick={() => void submit()}>
        {saving ? "Recording..." : existingSummary ? "Update Outcome" : "Record Outcome"}
      </button>
    </section>
  );
}

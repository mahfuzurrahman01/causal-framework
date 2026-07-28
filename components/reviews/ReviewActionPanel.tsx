"use client";

import { useState } from "react";
import { toast } from "sonner";

import { api } from "@/lib/api";
import { AppSelect } from "@/components/ui/AppSelect";
import type { ReviewDetailResponse } from "@/lib/types";

export function ReviewActionPanel({
  review,
  onResolved,
}: {
  review: ReviewDetailResponse;
  onResolved: () => void | Promise<void>;
}) {
  const [resolution, setResolution] = useState<"APPROVE" | "DENY">("APPROVE");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const resolutionOptions = [
    { value: "APPROVE", label: "Approve" },
    { value: "DENY", label: "Deny" },
  ];

  const isPending = review.review_status === "pending_review";

  async function submit() {
    if (!isPending || saving) {
      return;
    }

    if (note.trim().length < 3) {
      setError("Review note must be at least 3 characters.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await api.reviews.resolve(review.decision.db_id, { resolution, note: note.trim() });
      setNote("");
      toast.success(`Review resolved — ${resolution}`, {
        description: `Case ${review.decision.decision_id} marked as ${resolution.toLowerCase()}.`,
      });
      await onResolved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to resolve review";
      setError(msg);
      toast.error("Resolution failed", { description: msg });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="panel action-panel">
      <div className="section-label" style={{ marginBottom: "0.65rem" }}>Review Action</div>
      {!isPending ? (
        <div className="action-panel-resolved">This case has already been resolved.</div>
      ) : (
        <div className="review-form">
          <div className="field">
            <label htmlFor="review-resolution">Resolution</label>
            <AppSelect
              id="review-resolution"
              value={resolution}
              onChange={(next) => setResolution(next as "APPROVE" | "DENY")}
              options={resolutionOptions}
            />
          </div>

          <div className="field">
            <label htmlFor="review-note">Reviewer Note</label>
            <textarea
              id="review-note"
              rows={5}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="State the human rationale for this override or confirmation."
            />
          </div>

          {error ? <div className="form-error">{error}</div> : null}

          <button className="btn" type="button" disabled={saving} onClick={() => void submit()}>
            {saving ? "Saving…" : "Resolve Review"}
          </button>
        </div>
      )}
    </section>
  );
}

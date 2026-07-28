"use client";

import { startTransition, useState } from "react";

import { api } from "@/lib/api";
import type { GraphProposalDetailResponse } from "@/lib/types";

export function ProposalResolutionPanel({
  proposal,
  onResolved,
}: {
  proposal: GraphProposalDetailResponse;
  onResolved: () => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolve(resolution: "approve" | "reject") {
    if (proposal.status !== "pending_review" && proposal.status !== "draft") {
      return;
    }
    if (note.trim().length < 3) {
      setError("Add a short review note before resolving the proposal.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await api.graphProposals.resolve(proposal.id, { resolution, note: note.trim() });
      startTransition(() => {
        void onResolved();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve proposal");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.85rem" }}>
      <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>Proposal Review</div>
      <label className="field">
        <span>Review Note</span>
        <textarea
          rows={5}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Document why this proposal should be approved or rejected."
          disabled={busy || (proposal.status !== "pending_review" && proposal.status !== "draft")}
        />
      </label>
      {error ? <div style={{ color: "var(--danger)" }}>{error}</div> : null}
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn"
          onClick={() => void resolve("approve")}
          disabled={busy || (proposal.status !== "pending_review" && proposal.status !== "draft")}
        >
          {busy ? "Working..." : "Approve Proposal"}
        </button>
        <button
          type="button"
          className="btn secondary"
          onClick={() => void resolve("reject")}
          disabled={busy || (proposal.status !== "pending_review" && proposal.status !== "draft")}
        >
          Reject Proposal
        </button>
      </div>
    </section>
  );
}

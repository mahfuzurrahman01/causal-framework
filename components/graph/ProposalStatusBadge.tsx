"use client";

const LABELS: Record<string, { label: string; className: string }> = {
  pending_review: { label: "Pending", className: "neutral" },
  approved: { label: "Approved", className: "approve" },
  rejected: { label: "Rejected", className: "deny" },
  draft: { label: "Draft", className: "neutral" },
};

export function ProposalStatusBadge({ status }: { status: string }) {
  const entry = LABELS[status] ?? { label: status, className: "neutral" };
  return <span className={`badge ${entry.className}`}>{entry.label}</span>;
}

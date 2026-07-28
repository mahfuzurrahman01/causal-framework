import type { ReviewDetailResponse, ReviewQueueItem } from "@/lib/types";

type ReviewStatus = ReviewDetailResponse["review_status"] | ReviewQueueItem["review_status"];

function labelForStatus(status: ReviewStatus) {
  if (status === "pending_review") return "Pending Review";
  if (status === "reviewed_approve") return "Reviewed Approve";
  if (status === "reviewed_deny") return "Reviewed Deny";
  return "No Review Needed";
}

function classForStatus(status: ReviewStatus) {
  if (status === "pending_review") return "pending";
  if (status === "reviewed_approve") return "reviewed-approve";
  if (status === "reviewed_deny") return "reviewed-deny";
  return "neutral";
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return <span className={`badge ${classForStatus(status)}`}>{labelForStatus(status)}</span>;
}

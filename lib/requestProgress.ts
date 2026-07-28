export const API_PENDING_EVENT = "causalos:api-pending";

let pendingRequests = 0;

function emitPendingRequests() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<number>(API_PENDING_EVENT, {
      detail: pendingRequests,
    }),
  );
}

export function beginTrackedRequest() {
  pendingRequests += 1;
  emitPendingRequests();
}

export function endTrackedRequest() {
  pendingRequests = Math.max(0, pendingRequests - 1);
  emitPendingRequests();
}

export function getPendingRequestCount() {
  return pendingRequests;
}

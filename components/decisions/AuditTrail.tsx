import type { AuditItem } from "@/lib/types";

const EVENT_COLORS: Record<string, string> = {
  "decision.created": "var(--accent)",
  "decision.replayed": "var(--info)",
  "decision.outcome_recorded": "var(--success)",
  "review.resolved": "var(--warning)",
};

function dotClass(eventType: string) {
  if (eventType.includes("replay")) return "replay";
  if (eventType.includes("outcome")) return "outcome";
  return "";
}

export function AuditTrail({ items }: { items: AuditItem[] }) {
  if (items.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-title">No audit events recorded</div>
      </div>
    );
  }

  return (
    <div className="timeline">
      {items.map((item, index) => (
        <div key={item.id} className="timeline-item">
          <div className="timeline-left">
            <div className={`timeline-dot ${dotClass(item.event_type)}`} />
            {index < items.length - 1 && <div className="timeline-line" />}
          </div>

          <div className="timeline-content">
            <div className="timeline-header">
              <span
                className="timeline-event-type"
                style={{ color: EVENT_COLORS[item.event_type] ?? "var(--accent)" }}
              >
                {item.event_type}
              </span>
              <span className="timeline-date">
                {new Date(item.created_at).toLocaleString()}
              </span>
            </div>
            <pre className="timeline-code">
              {JSON.stringify(item.event_data, null, 2)}
            </pre>
          </div>
        </div>
      ))}
    </div>
  );
}

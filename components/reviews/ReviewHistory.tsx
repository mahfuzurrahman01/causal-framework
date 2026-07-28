import type { AuditItem } from "@/lib/types";

export function ReviewHistory({ items }: { items: AuditItem[] }) {
  const history = items.filter((item) => item.event_type.includes("review"));

  return (
    <section className="panel" style={{ padding: "1rem" }}>
      <div style={{ fontSize: "0.85rem", color: "var(--muted)", marginBottom: "0.75rem" }}>
        Resolution History
      </div>
      {history.length === 0 ? (
        <div style={{ color: "var(--muted)" }}>No review actions recorded yet.</div>
      ) : (
        <div className="review-history-list">
          {history.map((item) => (
            <div key={item.id} className="panel" style={{ padding: "0.85rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                <strong>{item.event_type}</strong>
                <span>{new Date(item.created_at).toLocaleString()}</span>
              </div>
              <pre
                style={{
                  margin: "0.6rem 0 0 0",
                  whiteSpace: "pre-wrap",
                  fontFamily: "Consolas, monospace",
                  fontSize: "0.85rem",
                }}
              >
                {JSON.stringify(item.event_data, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

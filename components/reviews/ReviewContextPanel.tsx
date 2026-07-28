export function ReviewContextPanel({
  title,
  context,
  fieldLabels = {},
}: {
  title: string;
  context: Record<string, number> | null;
  fieldLabels?: Record<string, string>;
}) {
  return (
    <section className="panel" style={{ padding: "1rem" }}>
      <div style={{ fontSize: "0.85rem", color: "var(--muted)", marginBottom: "0.75rem" }}>
        {title}
      </div>
      {!context ? (
        <div style={{ color: "var(--muted)" }}>No snapshot recorded.</div>
      ) : (
        <div className="review-context-grid">
          {Object.entries(context).map(([key, value]) => (
            <div key={key} className="review-context-card">
              <span>{fieldLabels[key] ?? key.replaceAll("_", " ")}</span>
              <strong>{Number.isFinite(value) ? value.toLocaleString() : String(value)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

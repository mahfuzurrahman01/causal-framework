import type { BusinessInterpretation } from "@/lib/types";

function Section({
  title,
  items,
  ordered = false,
}: {
  title: string;
  items: string[];
  ordered?: boolean;
}) {
  if (items.length === 0) return null;
  const ListTag = ordered ? "ol" : "ul";
  return (
    <div className="panel-inset" style={{ display: "grid", gap: "0.65rem" }}>
      <div className="page-kicker">{title}</div>
      <ListTag style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.5rem", lineHeight: 1.6 }}>
        {items.map((item) => (
          <li key={`${title}:${item}`} style={{ fontSize: "0.92rem" }}>
            {item}
          </li>
        ))}
      </ListTag>
    </div>
  );
}

export function BusinessInterpretationPanel({
  interpretation,
}: {
  interpretation: BusinessInterpretation | null;
}) {
  if (!interpretation) {
    return null;
  }

  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <Section title={interpretation.result_label || "Why This Result"} items={interpretation.why_result} />
      <Section title="Counterfactuals" items={interpretation.business_counterfactuals} />
      <Section title="Actions" items={interpretation.recommended_actions} ordered />
    </div>
  );
}

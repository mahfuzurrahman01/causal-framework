"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRightLeft, GitBranch, Workflow } from "lucide-react";

const items = [
  {
    href: "/decisions/new",
    label: "Current Decision Engine",
    description: "Runs the existing production decision pipeline with constraints, explanations, and verifiers.",
    Icon: Workflow,
  },
  {
    href: "/graph/query",
    label: "Causal Reasoning Query",
    description: "Runs the parallel causal-query path for observational, interventional, and counterfactual graph queries.",
    Icon: GitBranch,
  },
];

export function WorkflowSwitcher() {
  const pathname = usePathname();

  return (
    <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.9rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
        <ArrowRightLeft size={16} />
        <div>
          <div className="page-kicker" style={{ marginBottom: "0.15rem" }}>Workflow Switch</div>
          <div style={{ fontWeight: 700 }}>Choose which query engine you want to use</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.8rem" }}>
        {items.map(({ href, label, description, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className="panel"
              style={{
                padding: "0.95rem",
                display: "grid",
                gap: "0.45rem",
                borderColor: active ? "color-mix(in srgb, var(--accent) 45%, var(--panel-border-strong))" : undefined,
                background: active
                  ? "linear-gradient(180deg, color-mix(in srgb, var(--accent) 7%, var(--panel-strong)), var(--panel))"
                  : undefined,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", fontWeight: 700 }}>
                  <Icon size={16} />
                  <span>{label}</span>
                </div>
                <span className={`badge ${active ? "approve" : "escalate"}`}>{active ? "Active" : "Open"}</span>
              </div>
              <div style={{ color: "var(--muted)", fontSize: "0.88rem", lineHeight: 1.6 }}>
                {description}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

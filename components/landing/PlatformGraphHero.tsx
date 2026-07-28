"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type FlowKey = "runtime" | "governance" | "onboarding";

type NodeId =
  | "intake"
  | "constraints"
  | "causal_engine"
  | "counterfactuals"
  | "verifiers"
  | "reviews"
  | "outcomes"
  | "graph_memory"
  | "onboarding_profile"
  | "proposal_engines"
  | "stability_gate"
  | "promotion";

type HeroNode = {
  id: NodeId;
  label: string;
  short: string;
  short_locked?: string;
  x: number;
  y: number;
  flow: FlowKey;
  detail: string;
};

type HeroEdge = {
  from: NodeId;
  to: NodeId;
  flow: FlowKey;
};

type FocusNode = {
  id: string;
  label: string;
  short: string;
  flow: FlowKey;
  detail: string;
};

const NODES: HeroNode[] = [
  {
    id: "intake",
    label: "Decision intake",
    short: "Intake",
    x: 0.12,
    y: 0.22,
    flow: "runtime",
    detail: "Raw context enters the runtime and is normalized into canonical features before reasoning begins.",
  },
  {
    id: "constraints",
    label: "Constraint engine",
    short: "Rules",
    short_locked: "Rules",
    x: 0.28,
    y: 0.18,
    flow: "runtime",
    detail: "Hard and soft rules are applied before the causal engine finalizes the outcome path.",
  },
  {
    id: "causal_engine",
    label: "Causal engine",
    short: "SCM",
    x: 0.45,
    y: 0.25,
    flow: "runtime",
    detail: "Observational inference produces the main risk or decision result from the governed graph.",
  },
  {
    id: "counterfactuals",
    label: "Counterfactual search",
    short: "CF",
    x: 0.64,
    y: 0.2,
    flow: "runtime",
    detail: "The platform searches for outcome-flipping interventions while rebuilding canonical features during search.",
  },
  {
    id: "verifiers",
    label: "Verifier stack",
    short: "Verify",
    x: 0.8,
    y: 0.29,
    flow: "runtime",
    detail: "Heuristic, EBM, and energy shadow verifiers challenge the decision package without silently replacing it.",
  },
  {
    id: "reviews",
    label: "Reviews",
    short: "Review",
    x: 0.19,
    y: 0.62,
    flow: "governance",
    detail: "Operators resolve escalated or suspicious cases and preserve that reasoning in the system record.",
  },
  {
    id: "outcomes",
    label: "Observed outcomes",
    short: "Outcome",
    short_locked: "Outcome",
    x: 0.38,
    y: 0.72,
    flow: "governance",
    detail: "Later outcomes create the feedback loop that supports replay, analytics, and graph-strength adaptation.",
  },
  {
    id: "graph_memory",
    label: "Graph memory",
    short: "History",
    short_locked: "History",
    x: 0.62,
    y: 0.66,
    flow: "governance",
    detail: "Graph versions, proposals, diffs, quality metrics, and audit context keep changes reviewable over time.",
  },
  {
    id: "onboarding_profile",
    label: "Schema profile",
    short: "Profile",
    x: 0.14,
    y: 0.44,
    flow: "onboarding",
    detail: "Onboarding starts by profiling uploaded data and defining the target, mappings, and graph seed context.",
  },
  {
    id: "proposal_engines",
    label: "Proposal engines",
    short: "Propose",
    short_locked: "Propose",
    x: 0.35,
    y: 0.44,
    flow: "onboarding",
    detail: "LLM, PC, GES, FGES, MMHC, RFCI, and GFCI propose candidate graph structure under backend guardrails.",
  },
  {
    id: "stability_gate",
    label: "Stability gate",
    short: "Gate",
    x: 0.56,
    y: 0.46,
    flow: "onboarding",
    detail: "Merged and per-engine graph variants are scored, compared, and optionally overridden before promotion.",
  },
  {
    id: "promotion",
    label: "Promotion",
    short: "Go live",
    short_locked: "Go live",
    x: 0.79,
    y: 0.5,
    flow: "onboarding",
    detail: "Promotion creates the live runtime graph version and promoted domain artifact pack without bypassing review.",
  },
];

const EDGES: HeroEdge[] = [
  { from: "intake", to: "constraints", flow: "runtime" },
  { from: "constraints", to: "causal_engine", flow: "runtime" },
  { from: "causal_engine", to: "counterfactuals", flow: "runtime" },
  { from: "counterfactuals", to: "verifiers", flow: "runtime" },
  { from: "reviews", to: "outcomes", flow: "governance" },
  { from: "outcomes", to: "graph_memory", flow: "governance" },
  { from: "graph_memory", to: "reviews", flow: "governance" },
  { from: "onboarding_profile", to: "proposal_engines", flow: "onboarding" },
  { from: "proposal_engines", to: "stability_gate", flow: "onboarding" },
  { from: "stability_gate", to: "promotion", flow: "onboarding" },
  { from: "promotion", to: "graph_memory", flow: "onboarding" },
  { from: "graph_memory", to: "causal_engine", flow: "governance" },
];

const FLOW_COLORS: Record<FlowKey, string> = {
  runtime: "#0f6b65",
  governance: "#e8732f",
  onboarding: "#2563eb",
};

function distance(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function PlatformGraphHero({
  activeFlow,
  onFocusChange,
}: {
  activeFlow: FlowKey;
  onFocusChange?: (node: FocusNode) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const lockedNodeRef = useRef<NodeId | null>(null);
  const hoveredNodeRef = useRef<NodeId | null>(null);
  const animationRef = useRef<number>(0);
  const themeRef = useRef({
    nodeFill: "rgba(255,255,255,0.96)",
    nodeText: "#10233E",
    focusedText: "#ffffff",
    dimEdge: "rgba(120, 140, 160, 0.18)",
  });
  const [focusedNodeId, setFocusedNodeId] = useState<NodeId>("causal_engine");
  const [tooltip, setTooltip] = useState<{ x: number; y: number; node: HeroNode } | null>(null);
  const [lockedId, setLockedId] = useState<NodeId | null>(null);

  const nodesById = useMemo(
    () => Object.fromEntries(NODES.map((node) => [node.id, node])) as Record<NodeId, HeroNode>,
    [],
  );

  useEffect(() => {
    const preferred = NODES.find((node) => node.flow === activeFlow);
    if (!lockedNodeRef.current && preferred) {
      setFocusedNodeId(preferred.id);
      onFocusChange?.(preferred);
    }
  }, [activeFlow, onFocusChange]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const readTheme = () => {
      const styles = getComputedStyle(host);
      themeRef.current = {
        nodeFill:
          styles.getPropertyValue("--landing-graph-node-fill").trim() || "rgba(255,255,255,0.96)",
        nodeText: styles.getPropertyValue("--landing-graph-node-text").trim() || "#10233E",
        focusedText:
          styles.getPropertyValue("--landing-graph-node-focused-text").trim() || "#ffffff",
        dimEdge:
          styles.getPropertyValue("--landing-graph-dim-edge").trim() ||
          "rgba(120, 140, 160, 0.22)",
      };
    };

    const getNodeScreen = (node: HeroNode, time: number) => {
      const floatX = Math.sin(time / 900 + node.x * 8) * 4;
      const floatY = Math.cos(time / 1100 + node.y * 10) * 4;
      return {
        x: node.x * width + floatX,
        y: node.y * height + floatY,
      };
    };

    const render = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      const theme = themeRef.current;

      const drawNodeLabel = (
        text: string,
        x: number,
        y: number,
        radius: number,
        emphasized: boolean,
      ) => {
        const words = text.split(" ");
        ctx.fillStyle = theme.focusedText;
        ctx.strokeStyle = emphasized ? "rgba(7, 11, 20, 0.22)" : "rgba(7, 11, 20, 0.18)";
        ctx.lineWidth = emphasized ? 3.1 : 2.45;
        ctx.textAlign = "center";

        if (words.length === 2) {
          let size = emphasized ? 8.9 : 8.55;
          const maxWidth = radius * 1.55;
          ctx.font = `${emphasized ? 700 : 650} ${size}px Inter, system-ui, sans-serif`;
          while (
            size > 7.4 &&
            Math.max(ctx.measureText(words[0]).width, ctx.measureText(words[1]).width) > maxWidth
          ) {
            size -= 0.25;
            ctx.font = `${emphasized ? 700 : 650} ${size}px Inter, system-ui, sans-serif`;
          }
          const lineGap = size * 0.92;
          const firstY = y - lineGap * 0.42;
          const secondY = y + lineGap * 0.62;
          ctx.strokeText(words[0], x, firstY);
          ctx.fillText(words[0], x, firstY);
          ctx.strokeText(words[1], x, secondY);
          ctx.fillText(words[1], x, secondY);
          return;
        }

        let size = emphasized ? 11.2 : 10.95;
        const maxWidth = radius * 1.58;
        ctx.font = `${emphasized ? 700 : 650} ${size}px Inter, system-ui, sans-serif`;
        while (size > 8 && ctx.measureText(text).width > maxWidth) {
          size -= 0.25;
          ctx.font = `${emphasized ? 700 : 650} ${size}px Inter, system-ui, sans-serif`;
        }
        ctx.strokeText(text, x, y + size * 0.34);
        ctx.fillText(text, x, y + size * 0.34);
      };

      const positions = new Map<NodeId, { x: number; y: number }>();
      for (const node of NODES) {
        positions.set(node.id, getNodeScreen(node, time));
      }

      // ── 1. Flow-group halos — soft elliptical glows behind each cluster ──
      ctx.save();
      const flowGroups: Record<FlowKey, { cx: number; cy: number; n: number }> = {
        runtime: { cx: 0, cy: 0, n: 0 },
        governance: { cx: 0, cy: 0, n: 0 },
        onboarding: { cx: 0, cy: 0, n: 0 },
      };
      for (const node of NODES) {
        const pos = positions.get(node.id);
        if (!pos) continue;
        const g = flowGroups[node.flow];
        g.cx += pos.x;
        g.cy += pos.y;
        g.n += 1;
      }
      (Object.keys(flowGroups) as FlowKey[]).forEach((flow) => {
        const g = flowGroups[flow];
        if (g.n === 0) return;
        const cx = g.cx / g.n;
        const cy = g.cy / g.n;
        const isActive = flow === activeFlow;
        const r = Math.min(width, height) * (isActive ? 0.32 : 0.26);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        const col = FLOW_COLORS[flow];
        grad.addColorStop(0, `${col}${isActive ? "26" : "10"}`); // ~15% / 6% alpha
        grad.addColorStop(1, `${col}00`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // ── 2. Edges with arrowheads + smooth shimmer ──
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (const edge of EDGES) {
        const from = positions.get(edge.from);
        const to = positions.get(edge.to);
        if (!from || !to) continue;

        const active = edge.flow === activeFlow;
        const col = FLOW_COLORS[edge.flow];
        ctx.strokeStyle = active ? col : theme.dimEdge;
        ctx.lineWidth = active ? 2.2 : 1;
        ctx.globalAlpha = active ? 0.9 : 0.32;

        const ctrlX = (from.x + to.x) / 2;
        const ctrlY = (from.y + to.y) / 2 - (edge.flow === "governance" ? 20 : 10);

        // Curve path
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, to.x, to.y);
        ctx.stroke();

        // Arrowhead at the end — calculate tangent from control point
        // Place arrow slightly INSIDE the target node so the tip touches its edge
        const targetRadius = nodesById[edge.to].flow === activeFlow ? 13.5 : 11.5;
        // Approximate tangent at t=1 of quadratic Bezier: 2*(P2-P1)
        const tanX = 2 * (to.x - ctrlX);
        const tanY = 2 * (to.y - ctrlY);
        const tanLen = Math.sqrt(tanX * tanX + tanY * tanY) || 1;
        const ux = tanX / tanLen;
        const uy = tanY / tanLen;
        const tipX = to.x - ux * (targetRadius + 2);
        const tipY = to.y - uy * (targetRadius + 2);
        const arrowSize = active ? 7 : 5;
        const perpX = -uy;
        const perpY = ux;
        ctx.fillStyle = active ? col : theme.dimEdge;
        ctx.globalAlpha = active ? 0.95 : 0.4;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(
          tipX - ux * arrowSize + perpX * arrowSize * 0.55,
          tipY - uy * arrowSize + perpY * arrowSize * 0.55,
        );
        ctx.lineTo(
          tipX - ux * arrowSize - perpX * arrowSize * 0.55,
          tipY - uy * arrowSize - perpY * arrowSize * 0.55,
        );
        ctx.closePath();
        ctx.fill();

        // Soft moving shimmer along active edges — a short gradient line segment
        if (active) {
          const cycle = ((time / 1800 + from.x / 240 + to.y / 260) % 1);
          const tip = cycle;
          const tail = Math.max(0, cycle - 0.18);
          // Sample two points on the curve at t=tail and t=tip
          const pt = (t: number) => {
            const oneMt = 1 - t;
            const px = oneMt * oneMt * from.x + 2 * oneMt * t * ctrlX + t * t * to.x;
            const py = oneMt * oneMt * from.y + 2 * oneMt * t * ctrlY + t * t * to.y;
            return { x: px, y: py };
          };
          const a = pt(tail);
          const b = pt(tip);
          const sg = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
          sg.addColorStop(0, `${col}00`);
          sg.addColorStop(1, `${col}cc`);
          ctx.strokeStyle = sg;
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      ctx.restore();

      // ── 3. Nodes with stronger active/inactive contrast + pinned ring ──
      for (const node of NODES) {
        const pos = positions.get(node.id);
        if (!pos) continue;

        const focused = node.id === focusedNodeId;
        const hovered = node.id === hoveredNodeRef.current;
        const pinned = node.id === lockedNodeRef.current;
        const active = node.flow === activeFlow;
        const emphasized = focused || hovered || pinned;
        const radius = focused ? 19.25 : hovered ? (active ? 17.2 : 16.1) : active ? 15.75 : 14.5;
        const color = FLOW_COLORS[node.flow];

        ctx.save();
        // Default nodes should already feel fully on; focus adds only extra emphasis.
        ctx.globalAlpha = active ? 1 : 0.94;

        // Base halo so every node reads like the current clicked visual family.
        ctx.globalAlpha = active ? 0.22 : 0.17;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius + 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = active ? 1 : 0.94;

        // Hover and focus halos add emphasis without changing the rest of the graph.
        if (hovered && !focused) {
          ctx.globalAlpha = 0.2;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 13.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = active ? 1 : 0.94;
        }

        // Outer halo for focused
        if (focused) {
          ctx.globalAlpha = 0.3;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 15.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.18;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 23, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Pinned outer ring — visible "click locked" indicator
        if (pinned) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([3, 3]);
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, radius + 9.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = active ? 1 : 0.94;
        }

        // Body
        const fillGradient = ctx.createRadialGradient(
          pos.x - radius * 0.32,
          pos.y - radius * 0.34,
          radius * 0.15,
          pos.x,
          pos.y,
          radius * 1.05,
        );
        fillGradient.addColorStop(0, "rgba(255,255,255,0.18)");
        fillGradient.addColorStop(0.22, color);
        fillGradient.addColorStop(1, color);
        ctx.fillStyle = fillGradient;
        ctx.strokeStyle = focused
          ? "rgba(255, 255, 255, 0.95)"
          : active
            ? "rgba(255, 255, 255, 0.72)"
            : "rgba(255, 255, 255, 0.52)";
        ctx.lineWidth = focused ? 3.8 : active ? 2.3 : 1.95;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.globalAlpha = 1;
        drawNodeLabel(node.short_locked ?? node.short, pos.x, pos.y, radius, emphasized);
        ctx.restore();
      }

      animationRef.current = window.requestAnimationFrame(render);
    };

    readTheme();
    resize();
    animationRef.current = window.requestAnimationFrame(render);

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const themeObserver = new MutationObserver(readTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [activeFlow, focusedNodeId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const pickNode = (clientX: number, clientY: number) => {
      const rect = host.getBoundingClientRect();
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const time = performance.now();
      let best: HeroNode | null = null;
      let bestDistance = Infinity;

      for (const node of NODES) {
        const floatX = Math.sin(time / 900 + node.x * 8) * 4;
        const floatY = Math.cos(time / 1100 + node.y * 10) * 4;
        const x = node.x * rect.width + floatX;
        const y = node.y * rect.height + floatY;
        const d = distance(localX, localY, x, y);
        if (d < bestDistance) {
          bestDistance = d;
          best = node;
        }
      }

      const activeHoverId = hoveredNodeRef.current;
      const hoverRadius = best && best.id === activeHoverId ? 34 : 27;
      return bestDistance <= hoverRadius ? best : null;
    };

    const updateFocus = (node: HeroNode | null) => {
      const finalNode = node ?? NODES.find((item) => item.flow === activeFlow) ?? NODES[0];
      if (!finalNode) return;
      setFocusedNodeId((prev) => (prev === finalNode.id ? prev : finalNode.id));
      onFocusChange?.(finalNode);
    };

    const onMove = (event: PointerEvent) => {
      const picked = pickNode(event.clientX, event.clientY);
      hoveredNodeRef.current = picked?.id ?? null;
      host.style.cursor = picked ? "pointer" : "default";
      if (picked) {
        const rect = host.getBoundingClientRect();
        setTooltip({
          x: event.clientX - rect.left + 16,
          y: event.clientY - rect.top - 14,
          node: picked,
        });
      } else {
        setTooltip(null);
      }
    };

    const onLeave = () => {
      hoveredNodeRef.current = null;
      host.style.cursor = "default";
      setTooltip(null);
    };

    const onClick = (event: PointerEvent) => {
      const picked = pickNode(event.clientX, event.clientY);
      if (picked && lockedNodeRef.current === picked.id) {
        lockedNodeRef.current = null;
      } else {
        lockedNodeRef.current = picked?.id ?? null;
      }
      setLockedId(lockedNodeRef.current);
      updateFocus(nodesById[lockedNodeRef.current ?? hoveredNodeRef.current ?? (NODES.find((item) => item.flow === activeFlow)?.id ?? NODES[0].id)]);
    };

    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("click", onClick);

    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("click", onClick);
    };
  }, [activeFlow, nodesById, onFocusChange]);

  return (
    <div className="landing-graph-canvas-shell" ref={hostRef} style={{ position: "relative" }}>
      <canvas ref={canvasRef} className="landing-graph-canvas" />
      <div className="landing-graph-legend">
        <span><i style={{ background: FLOW_COLORS.runtime }} />Decision runtime</span>
        <span><i style={{ background: FLOW_COLORS.governance }} />Governance loop</span>
        <span><i style={{ background: FLOW_COLORS.onboarding }} />Onboarding</span>
      </div>
      {lockedId ? (
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            zIndex: 3,
            padding: "0.35rem 0.6rem",
            borderRadius: 999,
            background: "rgba(7, 11, 20, 0.76)",
            border: `1px solid ${FLOW_COLORS[nodesById[lockedId].flow]}`,
            color: "var(--text)",
            fontSize: "0.7rem",
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            backdropFilter: "blur(10px)",
          }}
        >
          Pinned · {nodesById[lockedId].label}
        </div>
      ) : null}
      {tooltip ? (
        <div
          style={{
            position: "absolute",
            left: Math.min(tooltip.x, (hostRef.current?.clientWidth ?? 0) - 220),
            top: Math.max(tooltip.y, 16),
            zIndex: 4,
            maxWidth: 220,
            padding: "0.7rem 0.8rem",
            borderRadius: 14,
            background: "rgba(7, 11, 20, 0.88)",
            border: `1px solid ${FLOW_COLORS[tooltip.node.flow]}55`,
            boxShadow: "0 18px 45px rgba(0, 0, 0, 0.28)",
            backdropFilter: "blur(12px)",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              fontSize: "0.66rem",
              fontWeight: 700,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: FLOW_COLORS[tooltip.node.flow],
              marginBottom: "0.35rem",
            }}
          >
            {tooltip.node.flow}
          </div>
          <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--text)", marginBottom: "0.3rem" }}>
            {tooltip.node.label}
          </div>
          <div style={{ fontSize: "0.76rem", lineHeight: 1.5, color: "var(--text-secondary)" }}>
            {tooltip.node.detail}
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import cytoscape from "cytoscape";
import {
  ZoomIn, ZoomOut, Maximize2, RefreshCw, X,
  Tag, GitMerge, Download, Search, Layers,
} from "lucide-react";
import {
  startTransition, useDeferredValue,
  useEffect, useRef, useState,
} from "react";

import { AppSelect } from "@/components/ui/AppSelect";
import type { GraphDiffSummary, GraphEdge, GraphNode, GraphSummary } from "@/lib/types";

// ── Types ─────────────────────────────────────────────────────────────────────
type LayoutMode = "breadthfirst" | "cose" | "concentric";
type NodeRole   = "input" | "driver" | "outcome";
type AppMode    = "explore" | "pathfinder";
type RoleVisual = {
  fill: string;
  border: string;
  chip: string;
};

type ThemeColors = {
  nodeText: string;
  nodeBorder: string;
  edgeLabel: string;
  edgeNeutral: string;
  edgePositive: string;
  edgeNegative: string;
  textBg: string;
  activeBorder: string;
};

interface Props {
  graph: GraphSummary;
  diff?: GraphDiffSummary | null;
}

// ── Constants ─────────────────────────────────────────────────────────────────
// ── Helpers ───────────────────────────────────────────────────────────────────
const eid = (e: GraphEdge) => `${e.source}->${e.target}`;

function role(node: GraphNode, edges: GraphEdge[]): NodeRole {
  if (node.type === "target") return "outcome";
  if (node.type === "latent" || node.type === "derived") return "driver";
  if (node.type === "observed") return "input";
  if (node.role === "outcome" || node.role === "target") return "outcome";
  if (node.role === "input" || node.role === "baseline" || node.role === "observed" || node.role === "metadata") return "input";
  if (node.role === "driver" || node.role === "intermediate" || node.role === "latent" || node.role === "state" || node.role === "behavior" || node.role === "derived") return "driver";
  const hasIn  = edges.some((e) => e.target === node.name);
  const hasOut = edges.some((e) => e.source === node.name);
  if (!hasOut) return "outcome";
  if (!hasIn) return "input";
  return "driver";
}

function roleForGraphNode(node: GraphNode, graph: GraphSummary): NodeRole {
  if ((graph.outcome_nodes ?? []).includes(node.name)) return "outcome";
  return role(node, graph.edges);
}

function buildNodeSearchText(node: GraphNode) {
  return [
    node.name,
    node.type,
    node.unit,
    node.role ?? "",
    node.aggregation ?? "",
    node.description ?? "",
    ...(node.source_fields ?? []),
  ].join(" ").toLowerCase();
}

function humanize(s: string) {
  return s.replaceAll("_", " ");
}

function confidenceTierLabel(value: number) {
  if (value >= 0.85) return "High";
  if (value >= 0.7) return "Medium";
  return "Low";
}

function formatThreshold(value: number | null | undefined) {
  if (typeof value !== "number") return "n/a";
  return value.toFixed(2);
}

function formatDomain(domain: [number, number]) {
  return `${domain[0]} to ${domain[1]}`;
}

function roleVisuals(dark: boolean): Record<NodeRole, RoleVisual> {
  return dark
    ? {
        input: { fill: "#16283b", border: "#6ea4df", chip: "#8dbcf0" },
        driver: { fill: "#342112", border: "#d9963d", chip: "#f0bc73" },
        outcome: { fill: "#202544", border: "#988cf7", chip: "#c0b8ff" },
      }
    : {
        input: { fill: "#e7f0fb", border: "#1f5ea8", chip: "#1f5ea8" },
        driver: { fill: "#fff0dc", border: "#a85b00", chip: "#a85b00" },
        outcome: { fill: "#eeebff", border: "#4932d3", chip: "#4932d3" },
      };
}

function themeColors(dark: boolean): ThemeColors {
  return {
    nodeText:    dark ? "#e8f2f9" : "#0f1d28",
    nodeBorder:  dark ? "#2b3a49" : "#cfdae4",
    edgeLabel:   dark ? "#9eb8c8" : "#738595",
    edgeNeutral: dark ? "#8aaabd" : "#6f8696",
    edgePositive: dark ? "#59c97f" : "#268b53",
    edgeNegative: dark ? "#ff6b6b" : "#d64545",
    textBg:      dark ? "#101b24" : "#ffffff",
    activeBorder:dark ? "#e8f2f9" : "#0f1d28",
  };
}

function makeLayout(mode: LayoutMode): cytoscape.LayoutOptions {
  if (mode === "cose") return { name: "cose", animate: true, fit: true, padding: 40, nodeRepulsion: 7200, idealEdgeLength: 155, edgeElasticity: 70 } as cytoscape.LayoutOptions;
  if (mode === "concentric") return { name: "concentric", animate: true, fit: true, padding: 48, concentric: (n: cytoscape.NodeSingular) => Number(n.data("deg") ?? 0), levelWidth: () => 1 } as cytoscape.LayoutOptions;
  return { name: "breadthfirst", animate: true, fit: true, directed: true, padding: 48, spacingFactor: 1.3, avoidOverlap: true } as cytoscape.LayoutOptions;
}

function autoLayout(g: GraphSummary): LayoutMode {
  return "breadthfirst";
}

// ── Strength bar ──────────────────────────────────────────────────────────────
function StrengthBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((Math.abs(value) / max) * 100) : 0;
  const cls = value >= 0 ? "positive" : "negative";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      <div className="strength-bar-wrap" style={{ flex: 1 }}>
        <div className={`strength-bar-fill ${cls}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`strength-label ${cls}`} style={{ fontSize: "0.72rem", minWidth: "3.2rem", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
        {value >= 0 ? "+" : ""}{value.toFixed(2)}
      </span>
    </div>
  );
}

// ── Edge list item ────────────────────────────────────────────────────────────
function EdgeItem({ edge, max, onClick }: { edge: GraphEdge; max: number; onClick: () => void }) {
  const confidenceTier = confidenceTierLabel(edge.confidence);
  return (
    <button className="graph-list-item" onClick={onClick} type="button" style={{ flexDirection: "column", alignItems: "stretch", gap: "0.3rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", fontSize: "0.8rem", fontWeight: 600 }}>
        <span>{humanize(edge.source)} → {humanize(edge.target)}</span>
        <span style={{ color: "var(--muted)", fontSize: "0.72rem", whiteSpace: "nowrap" }}>{confidenceTier}</span>
      </div>
      <StrengthBar value={edge.strength} max={max} />
      {(edge.mechanism || edge.proposal_source) && (
        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", color: "var(--muted)", fontSize: "0.72rem" }}>
          <span>{edge.mechanism ?? "linear"}</span>
          {edge.proposal_source ? <span>{edge.proposal_source}</span> : null}
        </div>
      )}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export function CausalGraphCanvas({ graph, diff }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef        = useRef<cytoscape.Core | null>(null);

  // Theme
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.dataset.theme === "dark" : false,
  );
  useEffect(() => {
    const obs = new MutationObserver(() => setIsDark(document.documentElement.dataset.theme === "dark"));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);

  // Layout & display
  const [layout,          setLayout]         = useState<LayoutMode>(() => autoLayout(graph));
  const [showEdgeLabels,  setShowEdgeLabels]  = useState(true);
  const [minStrength,     setMinStrength]     = useState(0);

  // Selection
  const [searchTerm,      setSearchTerm]      = useState("");
  const [selNode,         setSelNode]         = useState<string | null>(null);
  const [selEdge,         setSelEdge]         = useState<string | null>(null);

  // Path finder
  const [appMode,         setAppMode]         = useState<AppMode>("explore");
  const [pathA,           setPathA]           = useState<string | null>(null);
  const [pathB,           setPathB]           = useState<string | null>(null);
  const [pathFound,       setPathFound]       = useState<boolean | null>(null);
  const [pathHops,        setPathHops]        = useState(0);

  const deferred = useDeferredValue(searchTerm.trim().toLowerCase());
  const colors   = themeColors(isDark);
  const visuals  = roleVisuals(isDark);

  // Diff sets
  const diffAddedNodes   = new Set(diff?.added_nodes ?? []);
  const diffAddedEdges   = new Set((diff?.added_edges   ?? []).map((d) => `${d.source}->${d.target}`));
  const diffChangedEdges = new Set((diff?.changed_edges ?? []).map((d) => `${d.source}->${d.target}`));

  // Derived
  const maxAbs      = Math.max(...graph.edges.map((e) => Math.abs(e.strength)), 0.01);
  const roleCounts  = graph.nodes.reduce<Record<NodeRole, number>>(
    (acc, n) => { acc[roleForGraphNode(n, graph)] += 1; return acc; },
    { input: 0, driver: 0, outcome: 0 },
  );
  const topNodes = [...graph.nodes]
    .sort((a, b) => ((b.in_degree ?? 0) + (b.out_degree ?? 0)) - ((a.in_degree ?? 0) + (a.out_degree ?? 0)))
    .slice(0, 5);
  const proposalSources = graph.stats?.proposal_sources ?? [];
  const evidenceMix = `${graph.stats?.positive_edge_count ?? 0} positive · ${graph.stats?.negative_edge_count ?? 0} negative`;
  const avgConfidence = graph.stats?.avg_edge_confidence ?? 0;
  const selectedOutcomeNode = graph.outcome_nodes?.[0] ?? graph.nodes.find((n) => roleForGraphNode(n, graph) === "outcome")?.name ?? "unknown";
  const strongestEdges  = [...graph.edges].sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength)).slice(0, 6);
  const searchMatches   = deferred ? graph.nodes.filter((n) => buildNodeSearchText(n).includes(deferred)) : [];
  const selectedNode    = selNode ? graph.nodes.find((n) => n.name === selNode) ?? null : null;
  const selectedEdgeObj = selEdge ? graph.edges.find((e) => eid(e) === selEdge) ?? null : null;
  const inEdges         = selectedNode ? [...graph.edges].filter((e) => e.target === selectedNode.name).sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength)) : [];
  const outEdges        = selectedNode ? [...graph.edges].filter((e) => e.source === selectedNode.name).sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength)) : [];

  // ── Build Cytoscape ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;
    const c = colors;

    const elements: cytoscape.ElementDefinition[] = [
      ...graph.nodes.map((node) => {
        const deg = graph.edges.filter((e) => e.source === node.name || e.target === node.name).length;
        const r   = roleForGraphNode(node, graph);
        return {
          data: {
            id:   node.name,
            label: humanize(node.name),
            role: r,
            unit: node.unit,
            domain: `[${node.domain[0]}, ${node.domain[1]}]`,
            fill: visuals[r].fill,
            border: visuals[r].border,
            deg,
            searchText: buildNodeSearchText(node),
            diffAdded: diffAddedNodes.has(node.name) ? 1 : 0,
          },
        };
      }),
      ...graph.edges.map((edge) => ({
        data: {
          id:          eid(edge),
          source:      edge.source,
          target:      edge.target,
          label:       `${edge.strength >= 0 ? "+" : ""}${edge.strength.toFixed(2)}`,
          strength:    edge.strength,
          confidence:  edge.confidence,
          abs:         Math.abs(edge.strength),
          polarity:    edge.strength >= 0 ? "positive" : "negative",
          diffAdded:   diffAddedEdges.has(eid(edge))   ? 1 : 0,
          diffChanged: diffChangedEdges.has(eid(edge)) ? 1 : 0,
        },
      })),
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      layout: makeLayout(layout),
      wheelSensitivity: 0.15,
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "background-color": "data(fill)",
            color: c.nodeText as string,
            "font-size": 11,
            "font-weight": 600,
            "text-wrap": "wrap",
            "text-max-width": "96px",
            "text-valign": "bottom",
            "text-margin-y": 9,
            width:  "mapData(deg, 1, 6, 30, 52)",
            height: "mapData(deg, 1, 6, 30, 52)",
            "border-width": 2.75,
            "border-color": "data(border)",
            "overlay-opacity": 0,
            "transition-property": "opacity, border-color, border-width, width, height",
            "transition-duration": 150,
          },
        },
        { selector: "node[role = 'input']", style: { shape: "round-rectangle" } },
        { selector: "node[role = 'driver']", style: { shape: "cut-rectangle" } },
        { selector: "node[role = 'outcome']", style: { shape: "ellipse" } },
        {
          selector: "edge",
          style: {
            width: "mapData(abs, 0, 1, 1.5, 6)",
            "curve-style": "bezier",
            "target-arrow-shape": "triangle",
            "target-arrow-color": c.edgeNeutral,
            "line-color": c.edgeNeutral,
            opacity: 0.82,
            label: showEdgeLabels ? "data(label)" : "",
            color: c.edgeLabel,
            "font-size": 9,
            "text-background-color": c.textBg as string,
            "text-background-opacity": 0.92,
            "text-background-padding": "2px",
            "text-rotation": "autorotate",
            "overlay-opacity": 0,
            "transition-property": "opacity, line-color, width",
            "transition-duration": 150,
          },
        },
        { selector: "edge[polarity = 'positive']", style: { "line-color": c.edgePositive, "target-arrow-color": c.edgePositive } },
        { selector: "edge[polarity = 'negative']", style: { "line-color": c.edgeNegative, "target-arrow-color": c.edgeNegative } },
        // Diff overlays
        { selector: "node[diffAdded = 1]",   style: { "border-color": "#16a34a", "border-width": 4 } },
        { selector: "edge[diffAdded = 1]",   style: { "line-color": "#16a34a", "target-arrow-color": "#16a34a", opacity: 1 } },
        { selector: "edge[diffChanged = 1]", style: { "line-color": "#d97706", "target-arrow-color": "#d97706", opacity: 0.9 } },
        // Interactive
        { selector: ".dimmed",        style: { opacity: 0.07 } },
        { selector: ".search-hit",    style: { "border-color": "#f59e0b", "border-width": 4 } },
        { selector: ".active-node",   style: { "border-color": c.activeBorder as string, "border-width": 4, width: "mapData(deg, 1, 6, 38, 62)", height: "mapData(deg, 1, 6, 38, 62)", "z-compound-depth": "top" } },
        { selector: ".context-node",  style: { "border-color": "data(border)", "border-width": 3.5, opacity: 1 } },
        { selector: ".active-edge",   style: { opacity: 1, width: "mapData(abs, 0, 1, 3.5, 8.5)", "z-compound-depth": "top" } },
        { selector: ".context-edge",  style: { opacity: 0.96 } },
        { selector: ".path-node",     style: { "border-color": "#8b5cf6", "border-width": 4, "z-compound-depth": "top" } },
        { selector: ".path-edge",     style: { "line-color": "#8b5cf6", "target-arrow-color": "#8b5cf6", opacity: 1, width: "mapData(abs, 0, 1, 3, 8)" } },
        { selector: ".path-start",    style: { "background-color": "#8b5cf6", "border-color": c.activeBorder as string, "border-width": 4 } },
        { selector: ".path-end",      style: { "background-color": "#8b5cf6", "border-color": c.activeBorder as string, "border-width": 4 } },
      ],
    });

    // ── Event handlers ───────────────────────────────────────────────────────
    cy.on("tap", "node", (evt) => {
      const id = evt.target.id() as string;
      const currentMode = cy.data("__mode") as AppMode;

      if (currentMode === "pathfinder") {
        const a = cy.data("__pathA") as string | null;
        if (!a) {
          cy.data("__pathA", id);
          cy.getElementById(id).addClass("path-start");
          startTransition(() => setPathA(id));
          return;
        }
        if (a === id) return;
        // Run pathfinder
        const result = cy.elements().aStar({ root: cy.getElementById(a), goal: cy.getElementById(id), directed: true });
        cy.data("__pathA", null);
        cy.elements().removeClass("path-start path-end path-node path-edge dimmed");
        if (result.found) {
          cy.elements().addClass("dimmed");
          result.path.removeClass("dimmed").addClass("path-node");
          result.path.edges().removeClass("dimmed path-node").addClass("path-edge");
          cy.getElementById(a).addClass("path-start");
          cy.getElementById(id).addClass("path-end");
          const hops = result.path.edges().length;
          startTransition(() => { setPathB(id); setPathFound(true); setPathHops(hops); });
          cy.animate({ fit: { eles: result.path, padding: 80 }, duration: 280 });
        } else {
          startTransition(() => { setPathB(id); setPathFound(false); setPathHops(0); });
        }
        return;
      }

      startTransition(() => { setSelNode(id); setSelEdge(null); });
    });

    cy.on("tap", "edge", (evt) => {
      if ((cy.data("__mode") as AppMode) === "pathfinder") return;
      startTransition(() => { setSelEdge(evt.target.id() as string); setSelNode(null); });
    });

    cy.on("tap", (evt) => {
      if (evt.target !== cy) return;
      cy.elements().removeClass("dimmed search-hit active-node context-node active-edge context-edge path-start path-end path-node path-edge");
      cy.data("__pathA", null);
      startTransition(() => { setSelNode(null); setSelEdge(null); setPathA(null); setPathB(null); setPathFound(null); });
    });

    cyRef.current = cy;
    return () => { cy.destroy(); cyRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, diff, layout, isDark, showEdgeLabels]);

  // Sync mode to cy
  useEffect(() => {
    cyRef.current?.data("__mode", appMode);
    if (appMode === "explore") {
      cyRef.current?.data("__pathA", null);
      cyRef.current?.elements().removeClass("path-start path-end path-node path-edge");
      setPathA(null); setPathB(null); setPathFound(null);
    }
  }, [appMode]);

  // Strength filter
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.edges().forEach((e) => {
        if (Math.abs(e.data("strength") as number) >= minStrength) {
            e.style("display", "element");
          } else {
            e.style("display", "none");
          }
      });
    });
  }, [minStrength]);

  // Selection & search dimming
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || appMode === "pathfinder") return;
    cy.batch(() => {
      cy.elements().removeClass("dimmed search-hit active-node context-node active-edge context-edge");
      if (deferred) {
        const hits = cy.nodes().filter((n) => String(n.data("searchText") ?? "").includes(deferred));
        cy.elements().addClass("dimmed");
        hits.removeClass("dimmed").addClass("search-hit");
        hits.connectedEdges().removeClass("dimmed").addClass("context-edge");
        hits.connectedEdges().connectedNodes().removeClass("dimmed").addClass("context-node");
      }
      if (selNode) {
        const node = cy.getElementById(selNode);
        cy.elements().addClass("dimmed");
        node.removeClass("dimmed").addClass("active-node");
        node.connectedEdges().removeClass("dimmed").addClass("context-edge");
        node.connectedEdges().connectedNodes().removeClass("dimmed").addClass("context-node");
      }
      if (selEdge) {
        const edge = cy.getElementById(selEdge);
        cy.elements().addClass("dimmed");
        edge.removeClass("dimmed").addClass("active-edge");
        edge.connectedNodes().removeClass("dimmed").addClass("active-node");
      }
    });
  }, [deferred, selNode, selEdge, appMode]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(evt: KeyboardEvent) {
      if (evt.target instanceof HTMLInputElement || evt.target instanceof HTMLTextAreaElement) return;
      if (evt.key === "Escape") { clearLens(); setAppMode("explore"); }
      if ((evt.key === "=" || evt.key === "+") && !evt.ctrlKey) zoomBy(0.2);
      if (evt.key === "-" && !evt.ctrlKey) zoomBy(-0.2);
      if (evt.key === "f" || evt.key === "F") fitAll();
      if (evt.key === "p" || evt.key === "P") setAppMode((m) => m === "pathfinder" ? "explore" : "pathfinder");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Canvas actions ─────────────────────────────────────────────────────────
  function fitAll() { cyRef.current?.animate({ fit: { eles: cyRef.current.elements(), padding: 48 }, duration: 240 }); }
  function rerunLayout() { cyRef.current?.layout(makeLayout(layout)).run(); }
  function zoomBy(delta: number) {
    const cy = cyRef.current;
    if (!cy) return;
    cy.animate({ zoom: Math.min(3, Math.max(0.2, cy.zoom() + delta)), center: { eles: cy.elements() }, duration: 160 });
  }
  function focusOn(id: string, type: "node" | "edge") {
    const cy = cyRef.current;
    if (!cy) return;
    cy.animate({ fit: { eles: cy.getElementById(id).closedNeighborhood(), padding: 80 }, duration: 260 });
    if (type === "node") { setSelNode(id); setSelEdge(null); }
    else { setSelEdge(id); setSelNode(null); }
  }
  function clearLens() {
    setSearchTerm(""); setSelNode(null); setSelEdge(null);
    setPathA(null); setPathB(null); setPathFound(null);
    cyRef.current?.elements().removeClass("dimmed search-hit active-node context-node active-edge context-edge path-start path-end path-node path-edge");
    cyRef.current?.data("__pathA", null);
    fitAll();
  }
  function exportPng() {
    const cy = cyRef.current;
    if (!cy) return;
    const blob = cy.png({ output: "blob", full: true, scale: 2, bg: isDark ? "#101b24" : "#f4f8fb" });
    const url  = URL.createObjectURL(blob as Blob);
    const a    = Object.assign(document.createElement("a"), { href: url, download: `causal-graph-${graph.version}.png` });
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Overlay text ─────────────────────────────────────────────────────────
  function lensText(): { title: string; body: string } {
    if (appMode === "pathfinder") {
      if (!pathA)    return { title: "Path Finder", body: "Click the source node to start." };
      if (!pathB)    return { title: "Path Finder", body: `From: ${humanize(pathA)} — click a target node.` };
      if (pathFound) return { title: `Path found — ${pathHops} hop${pathHops !== 1 ? "s" : ""}`, body: `${humanize(pathA)} → … → ${humanize(pathB)}` };
      return { title: "No directed path", body: `${humanize(pathA)} cannot reach ${humanize(pathB)}.` };
    }
    if (selectedNode)    return { title: humanize(selectedNode.name), body: `${inEdges.length} in · ${outEdges.length} out · ${roleForGraphNode(selectedNode, graph)}` };
    if (selectedEdgeObj) return { title: `${humanize(selectedEdgeObj.source)} → ${humanize(selectedEdgeObj.target)}`, body: `strength ${selectedEdgeObj.strength >= 0 ? "+" : ""}${selectedEdgeObj.strength.toFixed(2)}` };
    return { title: "Explore the graph", body: "Click a node or edge, or use Path Finder." };
  }

  const lens      = lensText();
  const pathActive = appMode === "pathfinder";

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="graph-shell" style={{ alignItems: "stretch" }}>

      {/* ══ Canvas panel ══════════════════════════════════════════════════════ */}
      <section className="panel graph-stage" style={{ padding: "0.85rem", gap: "0.75rem" }}>

        {/* Row 1: stats + mode buttons */}
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <div className="graph-stat"><span>Version</span><strong>{graph.version}</strong></div>
          <div className="graph-stat"><span>Nodes</span><strong>{graph.node_count}</strong></div>
          <div className="graph-stat"><span>Edges</span><strong>{graph.edge_count}</strong></div>
          <div className="graph-stat"><span>Outcome</span><strong>{humanize(selectedOutcomeNode)}</strong></div>
          <div style={{ flex: 1 }} />
          <button
            className={`btn sm${pathActive ? "" : " secondary"}`}
            onClick={() => setAppMode(pathActive ? "explore" : "pathfinder")}
            title="Path Finder — trace causal route between two nodes (P)"
            type="button"
          >
            <GitMerge size={13} />
            {pathActive ? "Exit Path Finder" : "Path Finder"}
          </button>
          <button
            className={`btn sm${showEdgeLabels ? "" : " secondary"}`}
            onClick={() => setShowEdgeLabels(!showEdgeLabels)}
            title="Toggle strength labels on edges"
            type="button"
          >
            <Tag size={13} />
          </button>
          <button className="btn secondary sm" onClick={exportPng} title="Export as PNG" type="button">
            <Download size={13} />
          </button>
        </div>

        {/* Row 2: search + layout + strength filter + zoom */}
        <div style={{ display: "flex", gap: "0.55rem", alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="field" style={{ flex: "1 1 200px" }}>
            <span>Search variable</span>
            <div style={{ position: "relative" }}>
              <Search size={13} style={{ position: "absolute", left: "0.65rem", top: "50%", transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none" }} />
              <input
                placeholder="Type to highlight nodes…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: "2rem", paddingRight: searchTerm ? "2rem" : undefined }}
              />
              {searchTerm && (
                <button type="button" onClick={() => setSearchTerm("")}
                  style={{ position: "absolute", right: "0.5rem", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--muted)", padding: 0, lineHeight: 1 }}>
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="field" style={{ flex: "0 1 155px" }}>
            <span>Layout</span>
            <AppSelect
              value={layout}
              onChange={(next) => setLayout(next as LayoutMode)}
              options={[
                { value: "breadthfirst", label: "Causal Flow" },
                { value: "cose", label: "Network Cluster" },
                { value: "concentric", label: "Influence Rings" },
              ]}
            />
          </div>

          <div className="field" style={{ flex: "0 1 165px" }}>
            <span>Min strength: <strong style={{ color: "var(--accent)" }}>{minStrength.toFixed(2)}</strong></span>
            <input type="range" min={0} max={0.95} step={0.05} value={minStrength}
              onChange={(e) => setMinStrength(parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: "var(--accent)", cursor: "pointer", margin: 0 }}
            />
          </div>

          <div style={{ display: "flex", gap: "0.3rem" }}>
            <button className="btn secondary sm" onClick={() => zoomBy(0.2)}  title="Zoom in (+)" type="button"><ZoomIn size={13} /></button>
            <button className="btn secondary sm" onClick={() => zoomBy(-0.2)} title="Zoom out (−)" type="button"><ZoomOut size={13} /></button>
            <button className="btn secondary sm" onClick={fitAll}       title="Fit all (F)"      type="button"><Maximize2 size={13} /></button>
            <button className="btn secondary sm" onClick={rerunLayout}  title="Re-run layout"    type="button"><RefreshCw size={13} /></button>
            <button className="btn secondary sm" onClick={clearLens}    title="Clear / reset (Esc)" type="button"><X size={13} /></button>
          </div>
        </div>

        {/* Legend */}
        <div className="graph-legend" style={{ fontSize: "0.76rem" }}>
          {(Object.entries(visuals) as [NodeRole, RoleVisual][]).map(([r, visual]) => (
            <span key={r}>
              <i
                className={`graph-legend-shape ${r}`}
                style={{ background: visual.fill, border: `2px solid ${visual.border}` }}
              />
              {r}
            </span>
          ))}
          <span><i className="graph-legend-edge positive" style={{ background: colors.edgePositive }} />positive</span>
          <span><i className="graph-legend-edge negative" style={{ background: colors.edgeNegative }} />negative</span>
          <span className="graph-engine-badge">{graph.engine}</span>
          {diff && <><span><i className="graph-legend-edge" style={{ background: "#16a34a" }} />added</span><span><i className="graph-legend-edge" style={{ background: "#d97706" }} />changed</span></>}
          {pathActive && <span style={{ color: "#8b5cf6", fontWeight: 700, marginLeft: "auto" }}>■ PATH FINDER — click two nodes</span>}
        </div>

        {/* Canvas + overlay */}
        <div className="graph-canvas-wrap">
          <div className="graph-canvas-overlay">
            <div className="graph-overlay-card">
              <div className="graph-kicker" style={{ color: pathActive ? "#8b5cf6" : undefined }}>
                {pathActive ? "Path Finder" : "Active lens"}
              </div>
              <div className="graph-overlay-copy">
                <strong>{lens.title}</strong>
                <span>{lens.body}</span>
              </div>
            </div>
            <div className="graph-overlay-card compact">
              <div className="graph-kicker">Role split</div>
              <div className="graph-overlay-metrics">
                <span style={{ color: visuals.input.chip }}>In {roleCounts.input}</span>
                <span style={{ color: visuals.driver.chip }}>Dr {roleCounts.driver}</span>
                <span style={{ color: visuals.outcome.chip }}>Out {roleCounts.outcome}</span>
              </div>
            </div>
          </div>
          <div ref={containerRef} className="graph-canvas" />
        </div>

        {/* Keyboard hint strip */}
        <div style={{ fontSize: "0.68rem", color: "var(--muted)", display: "flex", gap: "0.85rem", flexWrap: "wrap" }}>
          {[["Esc","clear"], ["+/−","zoom"], ["F","fit"], ["P","path finder"]].map(([k, v]) => (
            <span key={k}>
              <kbd style={{ border: "1px solid var(--panel-border)", borderRadius: "3px", padding: "0 3px", fontSize: "0.65rem", fontFamily: "monospace" }}>{k}</kbd> {v}
            </span>
          ))}
          <span>scroll to zoom · drag canvas to pan</span>
        </div>
      </section>

      {/* ══ Sidebar ══════════════════════════════════════════════════════════ */}
      <aside className="graph-sidebar">

        {/* Graph Lens */}
        <section className="panel graph-panel">
          <div className="graph-panel-title" style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <Layers size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
            Graph Profile
          </div>
          <div className="graph-metrics">
            <div>
              <span>Engine</span>
              <strong>{graph.engine}</strong>
            </div>
            <div>
              <span>Avg confidence</span>
              <strong>{avgConfidence.toFixed(2)}</strong>
            </div>
            <div>
              <span>Thresholds</span>
              <strong>{formatThreshold(graph.thresholds?.approve_below)} / {formatThreshold(graph.thresholds?.deny_above)}</strong>
            </div>
            <div>
              <span>Risk gate</span>
              <strong>{formatThreshold(graph.thresholds?.risk_threshold)}</strong>
            </div>
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.6 }}>
            <strong style={{ color: "var(--text)" }}>Edge mix:</strong> {evidenceMix}
            {proposalSources.length > 0 ? ` · sources: ${proposalSources.join(", ")}` : ""}
          </div>
        </section>

        <section className="panel graph-panel">
          <div className="graph-panel-title" style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <Layers size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
            Graph Lens
          </div>

          {/* ── Path finder state ── */}
          {pathActive && pathFound !== null && (
            <div style={{
              padding: "0.75rem", borderRadius: "var(--radius-sm)", fontSize: "0.82rem",
              background: pathFound ? "var(--success-soft)" : "var(--danger-soft)",
              border: `1px solid ${pathFound ? "color-mix(in srgb, var(--success) 25%, transparent)" : "color-mix(in srgb, var(--danger) 25%, transparent)"}`,
            }}>
              {pathFound ? (
                <><strong style={{ color: "var(--success)" }}>Path found — {pathHops} hop{pathHops !== 1 ? "s" : ""}</strong><br /><span style={{ color: "var(--muted)" }}>{humanize(pathA!)} → … → {humanize(pathB!)}</span></>
              ) : (
                <><strong style={{ color: "var(--danger)" }}>No directed path</strong><br /><span style={{ color: "var(--muted)" }}>No causal route exists from {humanize(pathA!)} to {humanize(pathB!)}.</span></>
              )}
            </div>
          )}
          {pathActive && pathFound === null && (
            <div style={{ fontSize: "0.82rem", color: "var(--muted)", lineHeight: 1.65 }}>
              {pathA ? <><strong style={{ color: "#8b5cf6" }}>Source:</strong> {humanize(pathA)}<br />Now click the target node.</> : "Click the source node, then the destination. The shortest directed causal path will be highlighted."}
            </div>
          )}

          {/* ── Explore mode ── */}
          {!pathActive && (
            <>
              {/* Selected node */}
              {selectedNode && (
                <div style={{ display: "grid", gap: "0.85rem" }}>
                  <div>
                    <div className="graph-kicker">Selected node</div>
                    <div style={{ fontWeight: 700, fontSize: "1rem", margin: "0.2rem 0 0.3rem" }}>{humanize(selectedNode.name)}</div>
                    <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                      <span className="badge-pill neutral">{roleForGraphNode(selectedNode, graph)}</span>
                      <span className="badge-pill neutral">{selectedNode.type}</span>
                      {selectedNode.aggregation && <span className="badge-pill neutral">{selectedNode.aggregation}</span>}
                      {selectedNode.unit && <span className="badge-pill neutral">{selectedNode.unit}</span>}
                    </div>
                    <div style={{ fontSize: "0.73rem", color: "var(--muted)", marginTop: "0.35rem" }}>
                      Domain: {formatDomain(selectedNode.domain)}
                    </div>
                    {selectedNode.description ? (
                      <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.6, marginTop: "0.55rem" }}>
                        {selectedNode.description}
                      </div>
                    ) : null}
                    <div className="graph-metrics" style={{ marginTop: "0.7rem" }}>
                      <div>
                        <span>Incoming</span>
                        <strong>{(selectedNode.in_degree ?? inEdges.length).toString()}</strong>
                      </div>
                      <div>
                        <span>Outgoing</span>
                        <strong>{(selectedNode.out_degree ?? outEdges.length).toString()}</strong>
                      </div>
                    </div>
                    {selectedNode.source_fields && selectedNode.source_fields.length > 0 ? (
                      <div style={{ marginTop: "0.7rem", display: "grid", gap: "0.35rem" }}>
                        <div className="graph-kicker">Source fields</div>
                        <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                          {selectedNode.source_fields.map((field) => (
                            <span key={field} className="badge-pill neutral" style={{ fontFamily: "SF Mono, Consolas, monospace" }}>
                              {field}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  {inEdges.length > 0 && (
                    <div>
                      <div className="graph-kicker" style={{ marginBottom: "0.4rem" }}>Incoming causes ({inEdges.length})</div>
                      <div style={{ display: "grid", gap: "0.3rem" }}>
                        {inEdges.map((e) => <EdgeItem key={eid(e)} edge={e} max={maxAbs} onClick={() => focusOn(eid(e), "edge")} />)}
                      </div>
                    </div>
                  )}
                  {outEdges.length > 0 && (
                    <div>
                      <div className="graph-kicker" style={{ marginBottom: "0.4rem" }}>Outgoing effects ({outEdges.length})</div>
                      <div style={{ display: "grid", gap: "0.3rem" }}>
                        {outEdges.map((e) => <EdgeItem key={eid(e)} edge={e} max={maxAbs} onClick={() => focusOn(eid(e), "edge")} />)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Selected edge */}
              {selectedEdgeObj && !selectedNode && (
                <div style={{ display: "grid", gap: "0.85rem" }}>
                  <div>
                    <div className="graph-kicker">Selected edge</div>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem", margin: "0.2rem 0" }}>
                      {humanize(selectedEdgeObj.source)} → {humanize(selectedEdgeObj.target)}
                    </div>
                  </div>
                  <div className="graph-metrics">
                    <div>
                      <span>Strength</span>
                      <strong style={{ color: selectedEdgeObj.strength >= 0 ? "var(--success)" : "var(--danger)" }}>
                        {selectedEdgeObj.strength >= 0 ? "+" : ""}{selectedEdgeObj.strength.toFixed(3)}
                      </strong>
                    </div>
                    <div><span>Confidence</span><strong>{selectedEdgeObj.confidence.toFixed(3)}</strong></div>
                  </div>
                  <StrengthBar value={selectedEdgeObj.strength} max={maxAbs} />
                  <div style={{ fontSize: "0.8rem", color: "var(--muted)", lineHeight: 1.65 }}>
                    Changes in <strong>{humanize(selectedEdgeObj.source)}</strong>{" "}
                    {selectedEdgeObj.strength >= 0 ? "increase" : "decrease"}{" "}
                    <strong>{humanize(selectedEdgeObj.target)}</strong>. Force: {Math.abs(selectedEdgeObj.strength).toFixed(2)} / {maxAbs.toFixed(2)}.
                  </div>
                  {(selectedEdgeObj.mechanism || selectedEdgeObj.proposal_source || selectedEdgeObj.rationale) && (
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)", lineHeight: 1.65, display: "grid", gap: "0.25rem" }}>
                      {selectedEdgeObj.mechanism ? <div><strong style={{ color: "var(--text)" }}>Mechanism:</strong> {selectedEdgeObj.mechanism}</div> : null}
                      {selectedEdgeObj.proposal_source ? <div><strong style={{ color: "var(--text)" }}>Source:</strong> {selectedEdgeObj.proposal_source}</div> : null}
                      {selectedEdgeObj.rationale ? <div><strong style={{ color: "var(--text)" }}>Rationale:</strong> {selectedEdgeObj.rationale}</div> : null}
                    </div>
                  )}
                  {(diffChangedEdges.has(eid(selectedEdgeObj)) || diffAddedEdges.has(eid(selectedEdgeObj))) && (
                    <div style={{ padding: "0.5rem 0.7rem", borderRadius: "var(--radius-xs)", background: "var(--warning-soft)", fontSize: "0.78rem", color: "var(--warning)", fontWeight: 600 }}>
                      {diffAddedEdges.has(eid(selectedEdgeObj)) ? "Added in this version" : "Strength changed in this version"}
                    </div>
                  )}
                </div>
              )}

              {/* Search results */}
              {deferred && !selectedNode && !selectedEdgeObj && (
                <div style={{ display: "grid", gap: "0.6rem" }}>
                  <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                    {searchMatches.length} match{searchMatches.length !== 1 ? "es" : ""} for &ldquo;{searchTerm}&rdquo;
                  </div>
                  {searchMatches.map((n) => (
                    <button key={n.name} className="graph-list-item" onClick={() => focusOn(n.name, "node")} type="button">
                      <span style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem" }}>
                        <span style={{ width: "0.55rem", height: "0.55rem", borderRadius: "2px", background: visuals[roleForGraphNode(n, graph)].chip, display: "inline-block", flexShrink: 0 }} />
                        {humanize(n.name)}
                      </span>
                      <span style={{ color: visuals[roleForGraphNode(n, graph)].chip, fontSize: "0.72rem" }}>{roleForGraphNode(n, graph)}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Default: strongest edges */}
              {!selectedNode && !selectedEdgeObj && !deferred && (
                <div style={{ display: "grid", gap: "0.85rem" }}>
                  <div>
                    <div className="graph-kicker" style={{ marginBottom: "0.4rem" }}>Strongest relationships</div>
                    <div style={{ display: "grid", gap: "0.3rem" }}>
                      {strongestEdges.map((e) => <EdgeItem key={eid(e)} edge={e} max={maxAbs} onClick={() => focusOn(eid(e), "edge")} />)}
                    </div>
                  </div>
                  <div>
                    <div className="graph-kicker" style={{ marginBottom: "0.4rem" }}>Most connected nodes</div>
                    <div style={{ display: "grid", gap: "0.3rem" }}>
                      {topNodes.map((node) => {
                        const r = roleForGraphNode(node, graph);
                        return (
                          <button key={node.name} className="graph-list-item" onClick={() => focusOn(node.name, "node")} type="button">
                            <span style={{ display: "grid", gap: "0.12rem", minWidth: 0 }}>
                              <span style={{ display: "flex", alignItems: "center", gap: "0.38rem", fontSize: "0.8rem", minWidth: 0 }}>
                                <span style={{ width: "0.5rem", height: "0.5rem", borderRadius: "2px", background: visuals[r].chip, display: "inline-block", flexShrink: 0 }} />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{humanize(node.name)}</span>
                              </span>
                              <span style={{ color: "var(--muted)", fontSize: "0.72rem" }}>
                                {(node.in_degree ?? 0) + (node.out_degree ?? 0)} connections
                              </span>
                            </span>
                            <span style={{ color: visuals[r].chip, fontSize: "0.72rem" }}>{r}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div style={{ fontSize: "0.76rem", color: "var(--muted)", lineHeight: 1.6, borderTop: "1px solid var(--panel-border)", paddingTop: "0.6rem" }}>
                    Click nodes/edges to inspect. <strong>Path Finder</strong> traces directed causal routes. Drag the strength slider to filter weak edges.
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* Node Catalogue */}
        <section className="panel graph-panel">
          <div className="graph-panel-title" style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <Layers size={14} style={{ color: "var(--muted)", flexShrink: 0 }} />
            All Nodes
            <span className="tab-count" style={{ marginLeft: "auto" }}>{graph.node_count}</span>
          </div>
          <div style={{ display: "grid", gap: "0.28rem", maxHeight: 280, overflowY: "auto", paddingRight: 2 }}>
            {[...graph.nodes].sort((a, b) => a.name.localeCompare(b.name)).map((node) => {
              const r = roleForGraphNode(node, graph);
              return (
                <button key={node.name} className="graph-list-item" onClick={() => focusOn(node.name, "node")} type="button"
                  style={diffAddedNodes.has(node.name) ? { borderColor: "color-mix(in srgb, var(--success) 30%, transparent)" } : undefined}>
                  <span style={{ display: "grid", gap: "0.1rem", minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "0.38rem", fontSize: "0.8rem", minWidth: 0 }}>
                      <span style={{ width: "0.5rem", height: "0.5rem", borderRadius: "2px", background: visuals[r].chip, display: "inline-block", flexShrink: 0 }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{humanize(node.name)}</span>
                    </span>
                    <span style={{ color: "var(--muted)", fontSize: "0.72rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {node.type}{node.unit ? ` · ${node.unit}` : ""}{typeof node.in_degree === "number" || typeof node.out_degree === "number" ? ` · ${(node.in_degree ?? 0) + (node.out_degree ?? 0)} links` : ""}
                    </span>
                  </span>
                  <span style={{ color: visuals[r].chip, fontSize: "0.7rem" }}>{r}</span>
                </button>
              );
            })}
          </div>
        </section>

      </aside>
    </div>
  );
}

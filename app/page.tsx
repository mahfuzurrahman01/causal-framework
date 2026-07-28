"use client";

/**
 * Causal OS, Cinematic Scroll Landing Page
 *
 * Drop-in replacement for your existing page.tsx.
 * Uses your exact CSS variables from globals.css with no overrides.
 *
 * Install: npm install three @types/three
 * Add to layout.tsx <head>:
 *   <link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
 */

import { type CSSProperties, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity, ArrowRight, Banknote, Brain, CheckCircle2, Compass, Database,
  Lightbulb, ShieldCheck,
  Sparkles, Stethoscope, Truck, ChevronDown, Rocket,
} from "lucide-react";

import { PlatformGraphHero, type FlowKey } from "@/components/landing/PlatformGraphHero";
import { useTheme } from "@/components/theme/ThemeProvider";
import { getSession, primeSession } from "@/lib/auth";
import { homeRouteForSession } from "@/lib/routing";

// ─── data ────────────────────────────────────────────────────────────────────

const realStories = [
  {
    icon: Truck,
    name: "Omar",
    role: "Supply chain operations lead",
    when: "Thursday 4:12 PM · three release windows closing this hour",
    flag: "Outbound shipment held. Inventory variance plus a vendor reliability dip on this lane.",
    oldWay: "Old system: 'Hold for review.'",
    ourWay: "Causal OS: most likely cause is a transfer-out that wasn't logged before the count window closed. Suggested action: confirm the transfer entry, then release if vendor SLA stays above 92%. Confidence 84%.",
    domain: "Supply Chain Release",
  },
  {
    icon: Banknote,
    name: "Yusuf",
    role: "SME credit reviewer",
    when: "11:30 AM · borderline working-capital application",
    flag: "Small bakery. Borderline working-capital application. System recommends decline.",
    oldWay: "Old system: 'Decline. Risk score 0.42.'",
    ourWay: "Causal OS: declined because debt-to-income is 0.61. Smallest change that flips the outcome: DTI below 0.45 or eight more months of revenue history.",
    domain: "SME Lending",
  },
  {
    icon: Stethoscope,
    name: "Dr. Patel",
    role: "Primary-care physician",
    when: "New patient · diabetes risk reads 72%",
    flag: "Elevated risk score with no breakdown.",
    oldWay: "Old system: a number on the chart.",
    ourWay: "Causal OS: top driver is HbA1c at 7.2, above target by 0.7. If brought to 6.5, estimated risk drops to 45%. First action: review medication adherence.",
    domain: "Diabetes Risk",
  },
];

const valuePillars = [
  {
    icon: Lightbulb,
    title: "We tell you why",
    body: "Every decision comes with the reasoning behind it. Not a number, but a chain of cause and effect your team can read, your customers can hear, and your regulator can audit.",
  },
  {
    icon: Compass,
    title: "We tell you what to do",
    body: "For every flagged case, the platform suggests the most useful next action. Not 'investigate further', but a specific next step ranked with confidence.",
  },
  {
    icon: ShieldCheck,
    title: "We check our own work",
    body: "Independent verifiers score every decision in parallel. If they disagree with our reasoning, we surface it instead of pretending to be sure.",
  },
];

const bringOwnSteps = [
  {
    num: "01",
    icon: Database,
    title: "Bring your data",
    surface: "Dataset Builder",
    body: "SQL dump, spreadsheet, or live database. Point us at it. The Dataset Builder profiles your data, suggests the right grain, and proposes the signals that matter.",
  },
  {
    num: "02",
    icon: Brain,
    title: "Approve the cause-and-effect map",
    surface: "Onboarding",
      body: "The platform drafts the causal graph. You review the candidates, choose the variant, and set the thresholds before anything goes live.",
  },
  {
    num: "03",
    icon: Rocket,
    title: "Promote to runtime",
    surface: "Domain Registry",
      body: "Once approved, your domain joins the live workspace on the same decisioning engine as every built-in domain.",
  },
];

const systemViews = [
  { key: "runtime"    as FlowKey, label: "Daily operations", title: "Where your team works",                  body: "Every flagged case arrives with its reasoning and a suggested next step.",          tone: "var(--accent)"   },
  { key: "governance" as FlowKey, label: "Governed change",  title: "Nothing changes quietly",                body: "Graph updates are proposed, reviewed, and approved like a code review.",             tone: "var(--accent-2)" },
  { key: "onboarding" as FlowKey, label: "Bring your own",   title: "Your data. Your domain.",                body: "Profile your data, draft the model, approve the variant, promote when ready.",      tone: "var(--accent)"   },
];

const trustPoints = [
  "Every decision comes with an explanation compiled before any text is written.",
  "Independent verifiers run on every decision. If they disagree with our reasoning, we surface it.",
  "Nothing goes live without explicit operator approval. No silent model updates.",
  "Bringing your own domain uses the same runtime as our built-in ones. No second-class paths.",
];

// ─── hooks ───────────────────────────────────────────────────────────────────

function useScrollReveal() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            (e.target as HTMLElement).style.setProperty("--_r", "1");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -48px 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

function useLandingScroll(shellRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    let frame = 0, cH = 0, cD = 0, tH = 0, tD = 0;
    const tick = () => {
      cH += (tH - cH) * 0.14; cD += (tD - cD) * 0.12;
      shell.style.setProperty("--landing-hero-progress",  cH.toFixed(4));
      shell.style.setProperty("--landing-drift-progress", cD.toFixed(4));
      if (Math.abs(tH - cH) > 0.001 || Math.abs(tD - cD) > 0.001) frame = requestAnimationFrame(tick);
      else frame = 0;
    };
    const onScroll = () => {
      tH = Math.min(1, window.scrollY / 680);
      tD = Math.min(1, window.scrollY / 1600);
      if (!frame) frame = requestAnimationFrame(tick);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { if (frame) cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [shellRef]);
}

// Three.js particle field, dynamically imported so SSR never breaks
function useThreeBackground(canvasRef: React.RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    let animId = 0, renderer: any;
    let alive = true;

    (async () => {
      const mod = await import("three");
      const THREE = (mod as any).default ?? mod;
      if (!alive || !canvasRef.current) return;

      const canvas = canvasRef.current;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight);

      const scene  = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
      camera.position.z = 6;

      // ── Particles ──────────────────────────────────────
      const N = 1400;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i*3]   = (Math.random()-0.5)*28;
        pos[i*3+1] = (Math.random()-0.5)*16;
        pos[i*3+2] = (Math.random()-0.5)*12;
        // green (#3ecf8e) vs warm (#dfa88f), ESAP-KB accent palette
        const t = Math.random() > 0.55;
        col[i*3]   = t ? 0.243 : 0.875;
        col[i*3+1] = t ? 0.812 : 0.659;
        col[i*3+2] = t ? 0.557 : 0.561;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color",    new THREE.BufferAttribute(col, 3));
      const particles = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.032, vertexColors: true, transparent: true, opacity: 0.45, sizeAttenuation: true,
      }));
      scene.add(particles);

      // ── Torus wireframes (causal graph metaphor) ────────
      const addTorus = (r: number, t: number, hex: number, opacity: number, pos: [number,number,number]) => {
        const m = new THREE.Mesh(
          new THREE.TorusGeometry(r, t, 14, 72),
          new THREE.MeshBasicMaterial({ color: hex, wireframe: true, transparent: true, opacity })
        );
        m.position.set(...pos);
        scene.add(m);
        return m;
      };
      const t1 = addTorus(2.6, 0.5, 0x3ecf8e, 0.055, [ 4,  -1, -4]);
      const t2 = addTorus(1.7, 0.35,0xdfa88f, 0.065, [-4.5,1.5,-5]);
      const t3 = addTorus(1.1, 0.22,0x3ecf8e, 0.04,  [ 1,   3, -6]);

      // ── Mouse + scroll ──────────────────────────────────
      let mx = 0, my = 0, scrollY = 0;
      const onMouse = (e: MouseEvent) => { mx = (e.clientX/window.innerWidth-.5)*2; my = (e.clientY/window.innerHeight-.5)*2; };
      const onScroll = () => { scrollY = window.scrollY; };
      const onResize = () => { camera.aspect = window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth,window.innerHeight); };
      window.addEventListener("mousemove", onMouse);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);

      const clock = new THREE.Clock();
      const loop = () => {
        if (!alive) return;
        animId = requestAnimationFrame(loop);
        const t = clock.getElapsedTime();
        particles.rotation.y = t*0.016 + mx*0.035;
        particles.rotation.x = my*0.022;
        t1.rotation.x = t*0.08; t1.rotation.y = t*0.055;
        t2.rotation.x = -t*0.065; t2.rotation.z = t*0.04;
        t3.rotation.y = t*0.09; t3.rotation.z = -t*0.06;
        camera.position.y = -scrollY*0.0008;
        camera.position.x = mx*0.12;
        renderer.render(scene, camera);
      };
      loop();

      return () => { window.removeEventListener("mousemove", onMouse); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize); };
    })();

    return () => { alive = false; if (animId) cancelAnimationFrame(animId); renderer?.dispose(); };
  }, [canvasRef]);
}

function routeHref(loggedIn: boolean, href: string) {
  return loggedIn ? href : "/login";
}

// ─── shared reveal style ─────────────────────────────────────────────────────
// Uses CSS custom property --_r toggled by IntersectionObserver above.
// Attach data-reveal to the element and optionally style="--_delay:Xms"

const revealBase: React.CSSProperties = {
  opacity:    "calc(var(--_r, 0) * 1)" as any,
  transform:  "translateY(calc((1 - var(--_r, 0)) * 32px))" as any,
  transition: "opacity 0.65s cubic-bezier(.16,1,.3,1) var(--_delay, 0ms), transform 0.65s cubic-bezier(.16,1,.3,1) var(--_delay, 0ms)",
};

function reveal(delayMs = 0): React.CSSProperties {
  return { ...revealBase, "--_delay": `${delayMs}ms` } as React.CSSProperties;
}

// ─── Cinematic chapter divider ────────────────────────────────────────────────
function ChapterLine({ label, num }: { label: string; num: string }) {
  return (
    <div
      data-reveal
      style={{
        ...reveal(0),
        display: "flex",
        alignItems: "center",
        gap: "1rem",
        marginBottom: "2rem",
      }}
    >
      <span style={{
        fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
        fontSize: "0.62rem",
        fontWeight: 700,
        letterSpacing: "0.2em",
        textTransform: "uppercase",
        color: "var(--muted)",
      }}>
        {num}
      </span>
      <div style={{ flex: 1, height: "1px", background: "var(--panel-border)" }} />
      <span style={{
        fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
        fontSize: "0.62rem",
        fontWeight: 700,
        letterSpacing: "0.18em",
        textTransform: "uppercase",
        color: "var(--accent)",
      }}>
        {label}
      </span>
    </div>
  );
}

// ─── Full-screen cinematic scene wrapper ──────────────────────────────────────
function Scene({
  children,
  style,
  id,
  fullscreen = false,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  id?: string;
  fullscreen?: boolean;
}) {
  return (
    <section
      id={id}
      style={{
        minHeight: fullscreen ? "100vh" : "auto",
        display: "flex",
        flexDirection: "column",
        justifyContent: fullscreen ? "center" : "flex-start",
        padding: fullscreen
          ? "clamp(4.25rem, 8vh, 6.5rem) clamp(1.5rem, 5vw, 4rem)"
          : "clamp(2.75rem, 5vw, 4.5rem) clamp(1.5rem, 5vw, 4rem)",
        position: "relative",
        ...style,
      }}
    >
      {children}
    </section>
  );
}

// ─── main ─────────────────────────────────────────────────────────────────────

export default function HomePage() {
  const { setTheme } = useTheme();
  const [loggedIn, setLoggedIn]             = useState(false);
  const [workspaceHref, setWorkspaceHref]   = useState("/decisions");
  const shellRef  = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeView, setActiveView]             = useState<FlowKey>("runtime");
  const [focusedHeroNode, setFocusedHeroNode]   = useState<{ label: string; short: string; flow: FlowKey; detail: string } | null>(null);

  const currentView = systemViews.find(v => v.key === activeView) ?? systemViews[0]!;

  useEffect(() => {
    void getSession({ force: true }).then(s => { primeSession(s); setLoggedIn(Boolean(s)); setWorkspaceHref(homeRouteForSession(s)); });
  }, []);

  useEffect(() => {
    setTheme("dark");
  }, [setTheme]);

  useThreeBackground(canvasRef);
  useLandingScroll(shellRef);
  useScrollReveal();

  return (
    <>
      {/* Fixed Three.js canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: 0, pointerEvents: "none" }}
      />

      {/* Scroll progress bar */}
      <div
        aria-hidden
        style={{
          position: "fixed", top: 0, left: 0, height: "2px", zIndex: 300,
          width: "calc(var(--_sp, 0) * 100%)",
          background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
          transition: "width 0.1s linear",
        }}
        ref={el => {
          if (!el) return;
          const onScroll = () => {
            const max = document.body.scrollHeight - window.innerHeight;
            el.style.setProperty("--_sp", max > 0 ? (window.scrollY / max).toString() : "0");
          };
          window.addEventListener("scroll", onScroll, { passive: true });
        }}
      />

      <div ref={shellRef} className="landing-shell" style={{ position: "relative", zIndex: 1 }}>

        {/* ── NAV ── */}
        <nav className="landing-nav">
          <div className="landing-brand-lockup" aria-label="Causal OS" role="img">
            <img
              src="/causal-os-light.svg"
              alt=""
              aria-hidden="true"
              className="landing-brand-lockup-image landing-brand-lockup-light"
            />
            <img
              src="/causal-os-dark.svg"
              alt=""
              aria-hidden="true"
              className="landing-brand-lockup-image landing-brand-lockup-dark"
            />
          </div>
          <div className="landing-nav-actions">
            <a href="/how-it-works" className="landing-nav-link">
              How it works
            </a>
            <a href="/onboarding-workflow" className="landing-nav-link">
              Onboarding workflow
            </a>
            <Link className="landing-nav-cta" href={workspaceHref}>
              {loggedIn ? "Open workspace" : "Sign in"}
              <ArrowRight size={13} />
            </Link>
          </div>
        </nav>

        {/* ════════════════════════════════════════════════════════════
            SCENE 1 HERO (full-screen)
        ════════════════════════════════════════════════════════════ */}
        <Scene id="hero" fullscreen>
          {/* ambient orbs, using existing CSS vars */}
          <div className="landing-hero-orb landing-hero-orb-a" />
          <div className="landing-hero-orb landing-hero-orb-b" />

          <div className="landing-hero-grid" style={{ maxWidth: 1320, margin: "0 auto", width: "100%" }}>
            {/* copy */}
            <div className="landing-hero-copy">
              <div className="page-kicker" style={{ marginBottom: "0.65rem" }}>
                For teams running decisions that have to be defended.
              </div>

              <h1
                className="landing-headline landing-headline-left"
                style={{
                  fontSize: "clamp(2.3rem, 4.2vw, 3.7rem)",
                  lineHeight: 1.08,
                  marginBottom: "1.35rem",
                }}
              >
                Every decision explained, verified,
                <span className="landing-accent-line"> and ready to defend.</span>
              </h1>

              <div className="landing-highlight-row" style={{ marginBottom: "1.65rem" }}>
                {["Every decision explained","A next step your team can take","Audit-ready by default"].map(item => (
                  <div key={item} className="landing-chip">
                    <CheckCircle2 size={14} />
                    {item}
                  </div>
                ))}
              </div>

              <div className="landing-hero-actions">
                <Link className="btn" href={workspaceHref} style={{ padding: "0.78rem 1.55rem", fontSize: "0.95rem" }}>
                  {loggedIn ? "Open workspace" : "Sign in to explore"}
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            {/* visual panel */}
            <div className="landing-hero-visual panel">
              <div className="landing-visual-header">
                <h2 className="landing-visual-title" style={{ margin: 0 }}>Live platform architecture</h2>
                <span className="badge info">Live</span>
              </div>
              <div className="landing-visual-switcher">
                {systemViews.map(v => (
                  <button key={v.key} type="button" className={`landing-switch-chip ${activeView === v.key ? "active" : ""}`} onClick={() => setActiveView(v.key)}>
                    {v.label}
                  </button>
                ))}
              </div>
              <div className="landing-visual-stage landing-visual-stage-canvas">
                <PlatformGraphHero activeFlow={activeView} onFocusChange={n => setFocusedHeroNode(n)} />
              </div>
              <div className="landing-runtime-focus" key={currentView.key}>
                <div className="landing-runtime-focus-head">
                  <span className="landing-runtime-dot" style={{ background: currentView.tone }} />
                  <strong>{currentView.title}</strong>
                </div>
                <p>{currentView.body}</p>
                {focusedHeroNode && (
                  <div className="landing-runtime-node-focus">
                    <span className="landing-runtime-node-label">{focusedHeroNode.label}<em>{focusedHeroNode.flow}</em></span>
                    <p>{focusedHeroNode.detail}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Scroll cue */}
          <div style={{ position: "absolute", bottom: "2rem", left: "50%", transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4rem", color: "var(--muted)", animation: "landingFloatA 2.5s ease-in-out infinite" }}>
            <span style={{ fontSize: "0.68rem", fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace", letterSpacing: "0.12em", textTransform: "uppercase" }}>Scroll</span>
            <ChevronDown size={16} />
          </div>
        </Scene>

        {/* ════════════════════════════════════════════════════════════
            TRUST STRIP — sovereign deployment + governance posture
        ════════════════════════════════════════════════════════════ */}
        <section
          style={{
            padding: "2.5rem clamp(1.25rem, 4vw, 3rem)",
            borderTop: "1px solid var(--panel-border)",
            borderBottom: "1px solid var(--panel-border)",
            background: "color-mix(in srgb, var(--panel-strong) 70%, transparent)",
            position: "relative",
            zIndex: 2,
          }}
        >
          <div style={{ maxWidth: 1240, margin: "0 auto" }}>
            <div
              data-reveal
              style={{
                ...reveal(0),
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "1.25rem",
                alignItems: "stretch",
              }}
            >
              {[
                {
                  Icon: ShieldCheck,
                  label: "Causal reasoning, not black-box",
                  detail: "Every decision is traced through a cause-and-effect graph, not produced as a number from a probability score.",
                },
                {
                  Icon: Activity,
                  label: "Audit trail by default",
                  detail: "Every decision, explanation, override, and outcome is preserved with full replay context.",
                },
                {
                  Icon: Sparkles,
                  label: "Built for regulated decisions",
                  detail: "Banks, insurers, hospitals, logistics, public-sector. Anywhere a decision has to be defended.",
                },
                {
                  Icon: CheckCircle2,
                  label: "Operator-approved updates",
                  detail: "Model changes are proposed, reviewed, and promoted under explicit human control.",
                },
              ].map(({ Icon, label, detail }) => (
                <div
                  key={label}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto 1fr",
                    gap: "0.85rem",
                    alignItems: "start",
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      display: "grid",
                      placeItems: "center",
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={17} />
                  </div>
                  <div>
                    <strong style={{ display: "block", fontSize: "0.92rem", letterSpacing: "-0.01em", marginBottom: "0.25rem" }}>
                      {label}
                    </strong>
                    <p style={{ margin: 0, fontSize: "0.78rem", lineHeight: 1.55, color: "var(--text-secondary)" }}>
                      {detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════
            SCENE 2 ARCHITECTURE
        ════════════════════════════════════════════════════════════ */}
        <Scene id="how-it-works">
          <div style={{ maxWidth: 1240, margin: "0 auto", width: "100%" }}>
            <ChapterLine num="02" label="What we do" />
            <div data-reveal style={{ ...reveal(0), maxWidth: 720, marginBottom: "2.4rem" }}>
              <h2 className="landing-section-title">
                Three things every decision needs.<br />Three things every black-box AI skips.
              </h2>
            </div>
            <div className="landing-grid-3">
              {valuePillars.map(({ icon: Icon, title, body }, i) => (
                <div key={title} className="panel landing-pillar-card landing-pillar-rich" data-reveal style={reveal(i * 110)}>
                  <div className="landing-pillar-icon"><Icon size={20} /></div>
                  <div className="landing-pillar-copy">
                    <strong>{title}</strong>
                    <p>{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Scene>

        {/* ════════════════════════════════════════════════════════════
            SCENE 3 REAL STORIES
        ════════════════════════════════════════════════════════════ */}
        <Scene id="use-cases">
          <div style={{ maxWidth: 1240, margin: "0 auto", width: "100%" }}>
            <ChapterLine num="03" label="Real moments" />
            <div data-reveal style={{ ...reveal(0), maxWidth: 720, marginBottom: "2.4rem" }}>
              <h2 className="landing-section-title">
                Three operators. One ordinary day.<br />Three flags that need an answer.
              </h2>
            </div>

            <div className="landing-story-grid">
              {realStories.map(({ icon: Icon, name, role, when, flag, oldWay, ourWay, domain }, i) => (
                <div
                  key={name}
                  className="panel landing-story-panel"
                  data-reveal
                  style={{
                    ...reveal(i * 110),
                    "--landing-card-accent": i === 0 ? "var(--accent)" : i === 1 ? "var(--accent-2)" : "color-mix(in srgb, var(--accent) 54%, var(--accent-2))",
                    "--landing-card-accent-soft": i === 0 ? "var(--accent-soft)" : i === 1 ? "var(--accent-2-soft)" : "color-mix(in srgb, var(--accent) 10%, var(--accent-2-soft))",
                    padding: "1.65rem 1.55rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "1rem",
                    alignItems: "stretch",
                    height: "100%",
                  } as CSSProperties}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <div style={{
                      width: 44, height: 44, borderRadius: 12,
                      display: "grid", placeItems: "center",
                      background: "var(--landing-card-accent-soft)",
                      color: "var(--landing-card-accent)",
                    }}>
                      <Icon size={20} />
                    </div>
                    <div>
                      <strong style={{ display: "block", fontSize: "0.95rem", letterSpacing: "-0.01em" }}>{name}</strong>
                      <span style={{ fontSize: "0.76rem", color: "var(--muted)" }}>{role}</span>
                    </div>
                  </div>

                  <div style={{ fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace", fontSize: "0.7rem", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--muted)" }}>
                    {when}
                  </div>

                  <p style={{
                    margin: 0,
                    fontSize: "0.92rem",
                    fontWeight: 600,
                    lineHeight: 1.5,
                    color: "var(--text)",
                  }}>
                    {flag}
                  </p>

                  <div style={{ display: "grid", gap: "0.65rem", paddingTop: "0.4rem", borderTop: "1px solid var(--panel-border)", flex: 1 }}>
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
                      <span style={{ fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace", color: "var(--muted)", fontSize: "0.72rem", letterSpacing: "0.08em" }}>BEFORE · </span>
                      {oldWay}
                    </p>
                    <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text)", lineHeight: 1.6 }}>
                      <span style={{ fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace", color: "var(--landing-card-accent)", fontSize: "0.72rem", letterSpacing: "0.08em" }}>WITH CAUSAL OS · </span>
                      {ourWay}
                    </p>
                  </div>

                  <span
                    className="badge"
                    style={{
                      alignSelf: "start",
                      marginTop: "auto",
                      fontSize: "0.7rem",
                      color: "var(--landing-card-accent)",
                      background: "var(--landing-card-accent-soft)",
                      border: "none",
                    }}
                  >
                    {domain}
                  </span>
                </div>
              ))}
            </div>

            <div
              data-reveal
              style={{
                ...reveal(180),
                marginTop: "1.5rem",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1rem",
                padding: "1rem 1.15rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--panel-border)",
                background: "color-mix(in srgb, var(--panel-strong) 76%, transparent)",
              }}
            >
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.6, maxWidth: 760 }}>
                Want to see how one decision moves through the runtime? Follow the live decision flow from intake to explanation, verifier checks, and final outcome.
              </p>
              <Link
                className="btn secondary landing-runtime-cta"
                href="/how-it-works"
                style={{ padding: "0.78rem 1.45rem", fontSize: "0.92rem", whiteSpace: "nowrap" }}
              >
                View how it works <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </Scene>

        {/* ════════════════════════════════════════════════════════════
            SCENE 4 BRING YOUR OWN
        ════════════════════════════════════════════════════════════ */}
        <Scene>
          <div style={{ maxWidth: 1240, margin: "0 auto", width: "100%" }}>
            <ChapterLine num="04" label="Bring your own" />
            <div data-reveal style={{ ...reveal(0), display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "1.5rem", flexWrap: "wrap", marginBottom: "2.4rem" }}>
              <h2 className="landing-section-title" style={{ maxWidth: 720 }}>
                Your data. Your problem.<br />Your domain in three steps.
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.65, maxWidth: 380, margin: 0 }}>
                From a raw SQL dump or spreadsheet to a live governed domain in your workspace, with your team approving every step.
              </p>
            </div>

            <div className="landing-step-grid">
              {bringOwnSteps.map(({ num, icon: Icon, title, surface, body }, i) => (
                <div
                  key={num}
                  className="panel landing-step-card"
                  data-reveal
                  style={{
                    ...reveal(i * 110),
                    "--landing-card-accent": i === 0 ? "#3ecf8e" : i === 1 ? "#dfa88f" : "rgba(235, 234, 229, 0.45)",
                    "--landing-card-accent-soft": i === 0 ? "rgba(62, 207, 142, 0.12)" : i === 1 ? "rgba(223, 168, 143, 0.12)" : "rgba(235, 234, 229, 0.08)",
                    padding: "2rem 1.75rem",
                    display: "grid",
                    gap: "1.1rem",
                    alignContent: "start",
                  } as CSSProperties}
                >
                  <div className="landing-step-card-shell">
                    <div className="landing-step-card-index">
                      <span className="landing-step-card-marker">
                        Step {num}
                      </span>
                      <span className="landing-step-card-num">{num}</span>
                      <div className="landing-step-card-icon">
                        <Icon size={20} />
                      </div>
                      <span className="landing-step-card-surface">{surface}</span>
                    </div>
                    <div className="landing-step-card-copy">
                      <div className="landing-step-card-kicker">Workflow stage</div>
                      <h3 style={{
                        margin: 0,
                        fontFamily: "var(--font-display), Georgia, serif",
                        fontSize: "1.4rem",
                        letterSpacing: "-0.03em",
                        lineHeight: 1.1,
                      }}>{title}</h3>
                      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.88rem", lineHeight: 1.65 }}>{body}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              data-reveal
              style={{
                ...reveal(180),
                marginTop: "1.5rem",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1rem",
                padding: "1rem 1.15rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid var(--panel-border)",
                background: "color-mix(in srgb, var(--panel-strong) 76%, transparent)",
              }}
            >
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.6, maxWidth: 760 }}>
                Want to see that path more clearly? View the onboarding workflow page to watch how raw data becomes a live governed domain.
              </p>
              <Link
                className="btn secondary landing-onboarding-cta"
                href="/onboarding-workflow"
                style={{
                  padding: "0.78rem 1.45rem",
                  fontSize: "0.92rem",
                  whiteSpace: "nowrap",
                }}
              >
                View onboarding workflow <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </Scene>

        {/* ════════════════════════════════════════════════════════════
            SCENE 5 TRUST
        ════════════════════════════════════════════════════════════ */}
        <Scene>
          <div style={{ maxWidth: 1080, margin: "0 auto", width: "100%" }}>
            <ChapterLine num="05" label="What keeps this honest" />
            <div data-reveal style={{ ...reveal(0), textAlign: "center", marginBottom: "2.5rem" }}>
              <h2 className="landing-section-title" style={{ maxWidth: 760, margin: "0 auto" }}>
                What keeps this from becoming a black box.
              </h2>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "0.9rem", marginBottom: "2rem" }}>
              {trustPoints.map((item, i) => (
                <div
                  key={item}
                  className="panel"
                  data-reveal
                  style={{
                    ...reveal(i * 90),
                    padding: "1.2rem 1.35rem",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.75rem",
                  }}
                >
                  <Sparkles size={16} style={{ color: "var(--accent)", flexShrink: 0, marginTop: "0.15rem" }} />
                  <span style={{ fontSize: "0.92rem", lineHeight: 1.55, color: "var(--text)" }}>{item}</span>
                </div>
              ))}
            </div>

            <div data-reveal style={{
              ...reveal(200),
              display: "flex",
              gap: "0.75rem",
              alignItems: "center",
              justifyContent: "center",
              padding: "1rem 1.4rem",
              borderRadius: "var(--radius-md)",
              border: "1px solid color-mix(in srgb, var(--accent) 22%, var(--panel-border))",
              background: "color-mix(in srgb, var(--accent-soft) 40%, var(--panel-strong))",
              maxWidth: 760,
              margin: "0 auto",
            }}>
              <Activity size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />
              <span style={{ fontSize: "0.88rem", color: "var(--text)", textAlign: "center" }}>
                <strong>Live today.</strong> Decision workspace, dataset builder, onboarding, and graph governance are running product surfaces. They are not slides.
              </span>
            </div>
          </div>
        </Scene>

        {/* ════════════════════════════════════════════════════════════
            SCENE 6 CTA
        ════════════════════════════════════════════════════════════ */}
        <Scene style={{ minHeight: "70vh", alignItems: "center", textAlign: "center" }}>
          <div style={{ maxWidth: 780, margin: "0 auto" }}>
            <div data-reveal style={reveal(0)}>
              <div className="page-kicker" style={{ marginBottom: "0.6rem" }}>Ready when you are</div>
              <h2 className="landing-section-title" style={{ marginBottom: "1rem", fontSize: "clamp(2rem,4vw,3.5rem)" }}>
                Run a decision. See it explained.
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "1rem", lineHeight: 1.7, marginBottom: "2.5rem", maxWidth: 560, margin: "0 auto 2.5rem" }}>
                Sign in to walk through the workspace, or read how the platform turns raw data into a governed decision domain.
              </p>
            </div>
            <div data-reveal style={{ ...reveal(100), display: "flex", gap: "0.85rem", flexWrap: "wrap", justifyContent: "center" }}>
              <Link className="btn" href={workspaceHref} style={{ padding: "0.85rem 1.85rem", fontSize: "1rem" }}>
                {loggedIn ? "Open workspace" : "Sign in to explore"}
                <ArrowRight size={16} />
              </Link>
              <a className="btn secondary" href="/how-it-works" style={{ padding: "0.85rem 1.85rem", fontSize: "1rem" }}>
                See how it works
              </a>
            </div>
          </div>
        </Scene>

      </div>
    </>
  );
}

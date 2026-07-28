"use client";

/**
 * Causal OS — How a decision flows. (Live, enterprise polish.)
 *
 * Route: /how-it-works
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "@/components/theme/ThemeProvider";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Compass,
  FileSearch,
  Inbox,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

// ─── Examples ────────────────────────────────────────────────────────────────

type ExampleKey = "lending" | "diabetes";
type StageState = "waiting" | "processing" | "done";

type StageDef = {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number }>;
};

const STAGE_DEFS: StageDef[] = [
  { title: "Application arrives", subtitle: "Receive the request.", icon: Inbox },
  { title: "Read the signals", subtitle: "Pull out what matters.", icon: FileSearch },
  { title: "Reason through causes", subtitle: "Why might this go well or poorly?", icon: Brain },
  { title: "Cross-check", subtitle: "Get a second opinion.", icon: ShieldCheck },
  { title: "Explain in plain language", subtitle: "Write down the why.", icon: Compass },
];

type Example = {
  label: string;
  tagline: string;
  accent: string;
  outputs: string[];
  outcome: { headline: string; tone: "positive" | "warning"; body: string };
};

const EXAMPLES: Record<ExampleKey, Example> = {
  lending: {
    label: "SME Lending",
    tagline: "A small business asks for a loan.",
    accent: "#3ecf8e",
    outputs: [
      "Sarah applies for a $45,000 working-capital loan.",
      "Income $112k · credit 688 · existing debt $38k · 4.5 years in business.",
      "Credit is above the floor, debt-to-income is comfortable, tenure is stable.",
      "An independent check agrees with the reasoning.",
      "Approved. Debt-to-income sits at 34%, well under the 40% caution line.",
    ],
    outcome: {
      headline: "APPROVED",
      tone: "positive",
      body:
        "Sarah's loan is approved. The decision comes with the full reasoning and a recorded boundary: if existing debt rose past about $45k (40% of income), the case would shift to escalate for closer review.",
    },
  },
  diabetes: {
    label: "Diabetes Risk",
    tagline: "A doctor reviews a new patient.",
    accent: "#e8732f",
    outputs: [
      "Patient: 58 years old, BMI 31, has hypertension.",
      "HbA1c 8.1% · blood glucose 142 mg/dL · former smoker.",
      "HbA1c is well above target. Combined with weight and hypertension, risk is elevated.",
      "An independent check agrees the risk reasoning holds.",
      "High risk. If HbA1c reaches 6.5%, modeled risk drops below the 45% threshold.",
    ],
    outcome: {
      headline: "HIGH RISK · NEXT STEP RECOMMENDED",
      tone: "warning",
      body:
        "Risk score 72%. The biggest lever is HbA1c. First suggested action: review medication adherence — bringing HbA1c to 6.5% would move modeled risk to around 42%, just below the 45% high-risk threshold.",
    },
  },
};

// ─── Timing constants ────────────────────────────────────────────────────────

const STAGE_DWELL_MS = 1500;
const FINAL_REVEAL_DELAY_MS = 800;
const RESET_PAUSE_MS = 2600;
const STAGE_COUNT = STAGE_DEFS.length;
const STAGE_START_DELAY_MS = 220;

// ─── Three.js particle background (same ESAP-KB palette as home page) ────────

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

      const N = 900;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i*3]   = (Math.random()-0.5)*28;
        pos[i*3+1] = (Math.random()-0.5)*16;
        pos[i*3+2] = (Math.random()-0.5)*12;
        // ESAP-KB: green (#3ecf8e) vs warm (#dfa88f)
        const t = Math.random() > 0.55;
        col[i*3]   = t ? 0.243 : 0.875;
        col[i*3+1] = t ? 0.812 : 0.659;
        col[i*3+2] = t ? 0.557 : 0.561;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color",    new THREE.BufferAttribute(col, 3));
      const particles = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.028, vertexColors: true, transparent: true, opacity: 0.32, sizeAttenuation: true,
      }));
      scene.add(particles);

      const addTorus = (r: number, t: number, hex: number, opacity: number, p: [number,number,number]) => {
        const m = new THREE.Mesh(
          new THREE.TorusGeometry(r, t, 14, 72),
          new THREE.MeshBasicMaterial({ color: hex, wireframe: true, transparent: true, opacity })
        );
        m.position.set(...p);
        scene.add(m);
        return m;
      };
      const t1 = addTorus(2.2, 0.4, 0x3ecf8e, 0.04, [ 3.5, -1.5, -5]);
      const t2 = addTorus(1.4, 0.28, 0xdfa88f, 0.05, [-4, 2, -5]);

      let mx = 0, my = 0;
      const onMouse = (e: MouseEvent) => { mx = (e.clientX/window.innerWidth-.5)*2; my = (e.clientY/window.innerHeight-.5)*2; };
      const onResize = () => { camera.aspect = window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); };
      window.addEventListener("mousemove", onMouse);
      window.addEventListener("resize", onResize);

      const clock = new THREE.Clock();
      const loop = () => {
        if (!alive) return;
        animId = requestAnimationFrame(loop);
        const elapsed = clock.getElapsedTime();
        particles.rotation.y = elapsed*0.014 + mx*0.03;
        particles.rotation.x = my*0.018;
        t1.rotation.x = elapsed*0.07; t1.rotation.y = elapsed*0.05;
        t2.rotation.x = -elapsed*0.06; t2.rotation.z = elapsed*0.04;
        renderer.render(scene, camera);
      };
      loop();
    })();

    return () => { alive = false; if (animId) cancelAnimationFrame(animId); renderer?.dispose(); };
  }, [canvasRef]);
}

// ─── Page ──────────────────────────────────────────────────────────────────

export default function HowItWorksPage() {
  const { setTheme } = useTheme();
  const [exampleKey, setExampleKey] = useState<ExampleKey>("lending");
  const [playing, setPlaying] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);

  const example = EXAMPLES[exampleKey];
  const accent = example.accent;
  const accentDim = `color-mix(in srgb, ${accent} 22%, var(--panel-strong))`;
  const lastResumeAtRef = useRef<number>(Date.now());
  const pausedElapsedRef = useRef(0);
  const pipelineSectionRef = useRef<HTMLElement | null>(null);
  const outcomeRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const didAutoScrollIntroRef = useRef(false);
  const didAutoScrollOutcomeRef = useRef(false);

  // Cycle progress (0..1) for the top progress bar
  const cycleTotalMs =
    STAGE_START_DELAY_MS + STAGE_DWELL_MS * STAGE_COUNT + FINAL_REVEAL_DELAY_MS + RESET_PAUSE_MS;
  const revealAtMs =
    STAGE_START_DELAY_MS + STAGE_DWELL_MS * STAGE_COUNT + FINAL_REVEAL_DELAY_MS;

  useEffect(() => {
    setTheme("dark");
  }, [setTheme]);

  useThreeBackground(canvasRef);

  useEffect(() => {
    pausedElapsedRef.current = 0;
    lastResumeAtRef.current = Date.now();
    didAutoScrollIntroRef.current = false;
    didAutoScrollOutcomeRef.current = false;
    setElapsedMs(0);
    setPlaying(true);
  }, [exampleKey]);

  useEffect(() => {
    if (!playing) {
      pausedElapsedRef.current = elapsedMs;
      return;
    }

    lastResumeAtRef.current = Date.now();
    let raf = 0;
    const tick = () => {
      const nextElapsed = (pausedElapsedRef.current + (Date.now() - lastResumeAtRef.current)) % cycleTotalMs;
      setElapsedMs(nextElapsed);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [cycleTotalMs, playing]);

  const cycleProgress = elapsedMs / cycleTotalMs;
  const activeStage =
    elapsedMs < STAGE_START_DELAY_MS
      ? -1
      : Math.min(STAGE_COUNT - 1, Math.floor((elapsedMs - STAGE_START_DELAY_MS) / STAGE_DWELL_MS));
  const outcomeShown = elapsedMs >= revealAtMs;

  const scrollPipelineIntoView = (behavior: ScrollBehavior) => {
    if (!pipelineSectionRef.current) return;
    const viewportHeight = window.innerHeight || 0;
    const sectionTop = pipelineSectionRef.current.getBoundingClientRect().top;
    const targetY = Math.max(
      0,
      window.scrollY + sectionTop - Math.max(120, viewportHeight * 0.18),
    );
    window.scrollTo({ top: targetY, behavior });
  };

  useEffect(() => {
    if (didAutoScrollIntroRef.current || !pipelineSectionRef.current) {
      return;
    }

    didAutoScrollIntroRef.current = true;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(() => {
      scrollPipelineIntoView(prefersReducedMotion ? "auto" : "smooth");
    }, 320);

    return () => window.clearTimeout(timer);
  }, [exampleKey]);

  useEffect(() => {
    if (!outcomeShown || didAutoScrollOutcomeRef.current || !outcomeRef.current) {
      return;
    }

    didAutoScrollOutcomeRef.current = true;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(() => {
      const viewportHeight = window.innerHeight || 0;
      const outcomeTop = outcomeRef.current?.getBoundingClientRect().top ?? 0;
      const desiredTop = Math.max(160, viewportHeight * 0.42);
      const alignedY = window.scrollY + outcomeTop - desiredTop;
      const nudgedY = window.scrollY + Math.max(120, viewportHeight * 0.16);
      const targetY = Math.max(
        window.scrollY,
        Math.min(alignedY, nudgedY),
      );
      window.scrollTo({
        top: targetY,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }, 140);

    return () => window.clearTimeout(timer);
  }, [outcomeShown]);

  const stageStateFor = (i: number): StageState => {
    if (outcomeShown || activeStage > i) return "done";
    if (activeStage === i) return "processing";
    return "waiting";
  };

  const packetProgress = useMemo(() => {
    if (activeStage < 0) return 0;
    if (outcomeShown) return 1;
    return Math.min(1, (activeStage + 0.5) / STAGE_COUNT);
  }, [activeStage, outcomeShown]);

  const outcomeTone = accent;

  const onSwitch = (k: ExampleKey) => {
    if (k === exampleKey) return;
    setExampleKey(k);
  };

  return (
    <>
    {/* Three.js particle canvas — fixed behind everything */}
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: 0, pointerEvents: "none" }}
    />

    <div
      style={{
        background: "transparent",
        minHeight: "100vh",
        color: "var(--text)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Ambient accent halo — transitions with active example */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          background: `radial-gradient(ellipse 55% 45% at 50% 20%, color-mix(in srgb, ${accent} 10%, transparent), transparent 65%)`,
          transition: "background 0.9s ease",
        }}
      />
      

      {/* Top cycle progress bar */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          zIndex: 80,
          background: "color-mix(in srgb, var(--panel-border) 60%, transparent)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${cycleProgress * 100}%`,
            background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 60%, white))`,
            boxShadow: `0 0 12px ${accent}`,
            transition: "width 0.15s linear",
          }}
        />
      </div>

      {/* NAV */}
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0.85rem clamp(1rem, 4vw, 2.5rem)",
          background: "color-mix(in srgb, var(--bg-layer) 88%, transparent)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--panel-border)",
        }}
      >
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.55rem",
            textDecoration: "none",
            color: "var(--text)",
          }}
        >
          <ArrowLeft size={14} />
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Back to home</span>
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {/* Live indicator */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
              padding: "0.25rem 0.65rem",
              borderRadius: 999,
              background: "color-mix(in srgb, var(--success) 14%, var(--panel))",
              border: "1px solid color-mix(in srgb, var(--success) 30%, var(--panel-border))",
              color: "var(--success)",
              fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
              fontSize: "0.66rem",
              fontWeight: 700,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: 999,
                background: "var(--success)",
                animation: "hiwLivePulse 1.6s ease-in-out infinite",
              }}
            />
            Live walkthrough
          </span>
          <div className="public-brand-lockup" aria-label="Causal OS" role="img">
            <img
              src="/causal-os-light.svg"
              alt=""
              aria-hidden="true"
              className="public-brand-lockup-image public-brand-lockup-light"
            />
            <img
              src="/causal-os-dark.svg"
              alt=""
              aria-hidden="true"
              className="public-brand-lockup-image public-brand-lockup-dark"
            />
          </div>
        </div>
      </nav>

      {/* HEADER */}
      <section
        style={{
          position: "relative",
          zIndex: 1,
          padding: "clamp(2.5rem, 6vh, 5rem) clamp(1rem, 4vw, 2.5rem) 1.5rem",
          maxWidth: 1180,
          margin: "0 auto",
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
            fontSize: "0.72rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: accent,
            marginBottom: "0.9rem",
            transition: "color 0.6s ease",
          }}
        >
          How a decision flows
        </div>
        <h1
          style={{
            fontFamily: 'var(--font-display), "DM Serif Display", Georgia, serif',
            fontSize: "clamp(2rem, 4.2vw, 3.5rem)",
            lineHeight: 1.06,
            letterSpacing: "-0.035em",
            margin: 0,
            marginBottom: "0.9rem",
          }}
        >
          Watch one travel through the platform.
        </h1>
        <p
          style={{
            fontSize: "1.05rem",
            lineHeight: 1.65,
            color: "var(--text-secondary)",
            maxWidth: 660,
            margin: "0 auto 2rem",
          }}
        >
          A request enters on the left, runs through five stages, and lands as a decision your team can read.
        </p>

        {/* Example switcher */}
        <div
          style={{
            display: "inline-flex",
            background: "var(--panel)",
            border: "1px solid var(--panel-border)",
            borderRadius: 999,
            padding: "0.3rem",
            gap: "0.2rem",
            boxShadow: "var(--shadow-soft)",
          }}
        >
          {(Object.keys(EXAMPLES) as ExampleKey[]).map((k) => {
            const active = k === exampleKey;
            const m = EXAMPLES[k];
            return (
              <button
                key={k}
                type="button"
                onClick={() => onSwitch(k)}
                style={{
                  padding: "0.6rem 1.2rem",
                  borderRadius: 999,
                  background: active ? `color-mix(in srgb, ${m.accent} 18%, var(--panel-strong))` : "transparent",
                  border: active ? `1px solid ${m.accent}` : "1px solid transparent",
                  color: active ? m.accent : "var(--text-secondary)",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                  fontWeight: 600,
                  transition: "background 0.18s, color 0.18s, border-color 0.18s",
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
        <div
          key={`tag-${exampleKey}`}
          style={{
            marginTop: "0.85rem",
            color: "var(--muted)",
            fontSize: "0.88rem",
            fontStyle: "italic",
            animation: "hiwFadeUp 0.6s ease-out",
          }}
        >
          {example.tagline}
        </div>
      </section>

      {/* PIPELINE */}
      <section
        ref={pipelineSectionRef}
        style={{
          position: "relative",
          zIndex: 1,
          padding: "1rem clamp(1rem, 4vw, 2.5rem) 0",
          maxWidth: 1320,
          margin: "0 auto",
        }}
      >
        <div className="hiw-pipeline">
          {/* Step progress stepper — aligned with card columns */}
          <div
            className="hiw-stepper"
            aria-hidden
            style={{ "--hiw-accent": accent } as React.CSSProperties}
          >
            <div className="hiw-stepper-track" />
            <div
              className="hiw-stepper-fill"
              style={{ width: `${Math.max(0, activeStage) * 20}%` }}
            />
            {STAGE_DEFS.map((_, i) => {
              const state = stageStateFor(i);
              const isActive = state === "processing";
              return (
                <div key={`stepper-${i}`} className="hiw-stepper-col">
                  <div className="hiw-stepper-node" data-state={state}>
                    {isActive && <div className="hiw-stepper-pulse" />}
                  </div>
                  <span className="hiw-stepper-lbl" data-state={state}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
              );
            })}
          </div>

         

          {/* Packet trail — fading after-image dots */}
          {!outcomeShown && activeStage >= 0 && (
            <>
              {[0.18, 0.34, 0.52].map((offset, ti) => {
                const trailLeft = Math.max(0, packetProgress * (1 - 1 / STAGE_COUNT) * 100 - offset * 22);
                return (
                  <div
                    key={`trail-${ti}`}
                    aria-hidden
                    className="hiw-packet-trail"
                    style={{
                      left: `calc(${(0.5 / STAGE_COUNT) * 100}% + ${trailLeft}% - ${8 - ti * 1.5}px)`,
                      width: `${18 - ti * 4}px`,
                      height: `${18 - ti * 4}px`,
                      top: `calc(9.4rem - ${(18 - ti * 4) / 2}px)`,
                      background: accent,
                      opacity: 0.4 - ti * 0.12,
                      filter: `blur(${ti * 1.5}px)`,
                    }}
                  />
                );
              })}
            </>
          )}

         

          {/* Stage boxes */}
          <div className="hiw-stages">
            {STAGE_DEFS.map((stage, i) => {
              const state = stageStateFor(i);
              const Icon = stage.icon;
              const isActive = state === "processing";
              const isDone = state === "done";
              const output = example.outputs[i];

              return (
                <div key={`${exampleKey}-${i}`} className="hiw-stage" data-state={state}>
                  {/* Stage card */}
                  <div
                    className="hiw-stage-card"
                    style={{
                      borderColor: isActive ? accent : "var(--panel-border)",
                      background: isActive
                        ? `color-mix(in srgb, ${accent} 12%, var(--panel))`
                        : "var(--panel)",
                      boxShadow: isActive
                        ? `0 0 0 6px color-mix(in srgb, ${accent} 14%, transparent), 0 14px 40px -10px ${accent}`
                        : isDone
                          ? `0 0 0 2px color-mix(in srgb, ${accent} 22%, transparent), 0 8px 24px -8px color-mix(in srgb, ${accent} 28%, transparent)`
                          : "none",
                      transform: isActive ? "translateY(-6px)" : "translateY(0)",
                      opacity: state === "waiting" ? 0.48 : 1,
                    }}
                  >
                    {/* Scanning sweep when processing — gradient line moves top-to-bottom */}
                    {isActive && (
                      <div
                        aria-hidden
                        className="hiw-scan"
                        style={{
                          background: `linear-gradient(180deg, transparent, ${accent}88, transparent)`,
                        }}
                      />
                    )}

                    {/* Header: step number + status badge */}
                    <div className="hiw-stage-head">
                      <span
                        style={{
                          fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
                          fontSize: "0.6rem",
                          letterSpacing: "0.2em",
                          textTransform: "uppercase",
                          color: isActive ? accent : "var(--muted)",
                          fontWeight: 700,
                        }}
                      >
                        Step {String(i + 1).padStart(2, "0")}
                      </span>
                      <StatusBadge state={state} accent={accent} />
                    </div>

                    {/* Icon */}
                    <div
                      className="hiw-stage-icon"
                      style={{
                        color: isActive ? accent : isDone ? accent : "var(--muted)",
                        background: isActive
                          ? `color-mix(in srgb, ${accent} 18%, transparent)`
                          : isDone
                            ? accentDim
                            : "var(--panel-strong)",
                        borderColor: isActive ? accent : "transparent",
                      }}
                    >
                      <Icon size={20} />
                    </div>

                    {/* Title */}
                    <strong className="hiw-stage-title">{stage.title}</strong>
                    <span className="hiw-stage-subtitle">{stage.subtitle}</span>
                  </div>

                  {/* Output bubble (appears as packet arrives, word-by-word) */}
                  <div
                    className="hiw-stage-output"
                    data-revealed={isActive || isDone ? "true" : "false"}
                    style={{
                      opacity: isActive || isDone ? 1 : 0,
                      background: isActive || isDone
                        ? `color-mix(in srgb, ${accent} 6%, var(--panel))`
                        : "transparent",
                      borderColor: isActive || isDone
                        ? `color-mix(in srgb, ${accent} 22%, var(--panel-border))`
                        : "transparent",
                      borderTopColor: isActive || isDone ? accent : "transparent",
                    }}
                  >
                    {output.split(" ").map((word, wi) => (
                      <span
                        key={`${exampleKey}-${i}-${wi}`}
                        className="hiw-word"
                        style={{ animationDelay: `${wi * 40}ms` }}
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* OUTCOME CARD */}
        <div
          className="hiw-outcome-wrap"
          ref={outcomeRef}
          style={{
            transform: outcomeShown ? "translateY(0) scale(1)" : "translateY(24px) scale(0.96)",
            opacity: outcomeShown ? 1 : 0,
          }}
        >
          {/* Radial light burst behind outcome */}
          <div
            aria-hidden
            className="hiw-burst"
            style={{
              background: `radial-gradient(circle at center, color-mix(in srgb, ${outcomeTone} 50%, transparent), transparent 70%)`,
              opacity: outcomeShown ? 1 : 0,
            }}
          />

          {/* Concentric ripple rings — expand outward when outcome reveals */}
          {outcomeShown && (
            <>
              {[0, 1, 2].map((ri) => (
                <div
                  key={`ripple-${exampleKey}-${ri}`}
                  aria-hidden
                  className="hiw-ripple"
                  style={{
                    borderColor: outcomeTone,
                    animationDelay: `${ri * 0.55}s`,
                  }}
                />
              ))}
            </>
          )}
          <div
            className="panel hiw-outcome"
            style={{
              borderTop: `3px solid ${outcomeTone}`,
              boxShadow: outcomeShown
                ? `0 32px 80px -24px ${outcomeTone}, 0 8px 24px -8px ${outcomeTone}`
                : undefined,
            }}
          >
            <div className="hiw-outcome-head">
              <Sparkles size={14} style={{ color: outcomeTone }} />
              <span className="hiw-outcome-kicker">Final decision</span>
              <div
                className="hiw-outcome-badge"
                style={{
                  background: `color-mix(in srgb, ${outcomeTone} 18%, var(--panel-strong))`,
                  borderColor: `color-mix(in srgb, ${outcomeTone} 32%, var(--panel-border))`,
                  color: outcomeTone,
                }}
              >
                {example.outcome.headline}
              </div>
            </div>
            <p className="hiw-outcome-body">{example.outcome.body}</p>
          </div>

          {/* Controls */}
          <div className="hiw-controls">
            <button
              type="button"
              onClick={() => {
                if (playing) {
                  pausedElapsedRef.current = elapsedMs;
                  setPlaying(false);
                } else {
                  lastResumeAtRef.current = Date.now();
                  setPlaying(true);
                }
              }}
              className="hiw-control-btn"
              aria-label={playing ? "Pause animation" : "Play animation"}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => {
                didAutoScrollIntroRef.current = false;
                didAutoScrollOutcomeRef.current = false;
                pausedElapsedRef.current = 0;
                lastResumeAtRef.current = Date.now();
                setElapsedMs(0);
                setPlaying(true);
                const prefersReducedMotion =
                  typeof window !== "undefined" &&
                  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                window.setTimeout(() => {
                  scrollPipelineIntoView(prefersReducedMotion ? "auto" : "smooth");
                }, 120);
              }}
              className="hiw-control-btn"
              aria-label="Replay animation"
            >
              <RotateCcw size={13} />
              Replay
            </button>
          </div>
        </div>
      </section>

      {/* HONESTY CARD */}
      <section style={{ position: "relative", zIndex: 1, padding: "3rem clamp(1rem, 4vw, 2.5rem) 1rem", maxWidth: 880, margin: "0 auto" }}>
        <div
          className="panel"
          style={{
            padding: "1.25rem 1.55rem",
            display: "grid",
            gap: "0.55rem",
            textAlign: "center",
          }}
        >
          <div style={{ color: accent, fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace", fontSize: "0.7rem", letterSpacing: "0.18em", textTransform: "uppercase", transition: "color 0.6s ease" }}>
            What you just saw
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.6, color: "var(--text-secondary)" }}>
            A simplified animation of the real flow. Both domains exist in the platform. The numbers
            shown are illustrative — the platform behaves this way, the exact values vary by case.
          </p>
        </div>
      </section>

      <section style={{ position: "relative", zIndex: 1, padding: "1rem clamp(1rem, 4vw, 2.5rem) 0", maxWidth: 920, margin: "0 auto" }}>
        <div
          className="panel"
          style={{
            padding: "1.35rem 1.55rem",
            display: "grid",
            gap: "0.8rem",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
              fontSize: "0.7rem",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: accent,
              transition: "color 0.6s ease",
            }}
          >
            Runtime only
          </div>
          <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: 1.65, color: "var(--text-secondary)" }}>
            This page shows runtime decision flow. Want to see how a new domain is created from your data?
            View onboarding workflow.
          </p>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <Link className="btn secondary" href="/onboarding-workflow" style={{ padding: "0.76rem 1.45rem", fontSize: "0.92rem" }}>
              View onboarding workflow <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section
        style={{
          position: "relative",
          zIndex: 1,
          padding: "2.5rem clamp(1rem, 4vw, 2.5rem) 6rem",
          maxWidth: 720,
          margin: "0 auto",
          textAlign: "center",
        }}
      >
        <h2
          style={{
            margin: 0,
            marginBottom: "0.85rem",
            fontFamily: 'var(--font-display), "DM Serif Display", Georgia, serif',
            fontSize: "clamp(1.7rem, 3.2vw, 2.4rem)",
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
          }}
        >
          Want to walk through your own?
        </h2>
        <p style={{ margin: 0, marginBottom: "1.65rem", color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: 1.6 }}>
          Sign in to run a live decision against any built-in or promoted domain.
        </p>
        <div style={{ display: "flex", gap: "0.85rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link className="btn" href="/login" style={{ padding: "0.78rem 1.55rem", fontSize: "0.95rem" }}>
            Sign in to explore <ArrowRight size={15} />
          </Link>
          <Link className="btn secondary" href="/" style={{ padding: "0.78rem 1.55rem", fontSize: "0.95rem" }}>
            Back to home
          </Link>
        </div>
      </section>

      {/* Scoped styles */}
      <style jsx global>{`
        @keyframes hiwLivePulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.4); opacity: 0.6; }
        }
        @keyframes hiwFadeUp {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes hiwScan {
          0% { transform: translateY(-100%); }
          100% { transform: translateY(100%); }
        }
        @keyframes hiwDashSlide {
          from { background-position-x: 0; }
          to { background-position-x: 28px; }
        }
        @keyframes hiwPacketPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.35); }
        }
        @keyframes hiwWordIn {
          from { opacity: 0; transform: translateY(6px); filter: blur(2px); }
          to { opacity: 1; transform: translateY(0); filter: blur(0); }
        }
        @keyframes hiwRipple {
          0% { transform: translate(-50%, -50%) scale(0.4); opacity: 0.55; border-width: 2px; }
          100% { transform: translate(-50%, -50%) scale(2.6); opacity: 0; border-width: 0.5px; }
        }
        @keyframes hiwIconBounce {
          0% { transform: scale(1); }
          40% { transform: scale(1.18); }
          100% { transform: scale(1); }
        }

        .hiw-pipeline {
          position: relative;
          padding: 4rem 0 5rem;
        }

        /* ── Stepper ──────────────────────────────────────── */
        .hiw-stepper {
          position: relative;
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          margin-bottom: 2rem;
          z-index: 2;
        }
        .hiw-stepper-track {
          position: absolute;
          top: 9px;
          left: 10%;
          right: 10%;
          height: 1.5px;
          background: var(--panel-border-strong);
          border-radius: 2px;
        }
        .hiw-stepper-fill {
          position: absolute;
          top: 9px;
          left: 10%;
          height: 1.5px;
          background: linear-gradient(to right, var(--hiw-accent), color-mix(in srgb, var(--hiw-accent) 75%, transparent));
          border-radius: 2px;
          box-shadow: 0 0 8px color-mix(in srgb, var(--hiw-accent) 65%, transparent);
          transition: width 0.8s cubic-bezier(.4, 0, .2, 1);
        }
        .hiw-stepper-col {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.45rem;
          position: relative;
          z-index: 1;
        }
        .hiw-stepper-node {
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: var(--bg-layer);
          border: 1.5px solid var(--panel-border-strong);
          position: relative;
          transition: border-color 0.4s ease, background 0.4s ease, box-shadow 0.4s ease;
        }
        .hiw-stepper-node[data-state="done"] {
          background: var(--hiw-accent);
          border-color: var(--hiw-accent);
          box-shadow: 0 0 6px color-mix(in srgb, var(--hiw-accent) 55%, transparent);
        }
        .hiw-stepper-node[data-state="done"]::after {
          content: "";
          position: absolute;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 6px; height: 6px;
          border-radius: 50%;
          background: var(--bg);
        }
        .hiw-stepper-node[data-state="processing"] {
          background: color-mix(in srgb, var(--hiw-accent) 18%, var(--bg-layer));
          border-color: var(--hiw-accent);
          border-width: 2px;
          box-shadow: 0 0 12px var(--hiw-accent), 0 0 28px color-mix(in srgb, var(--hiw-accent) 40%, transparent);
        }
        .hiw-stepper-node[data-state="processing"]::after {
          content: "";
          position: absolute;
          top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          width: 7px; height: 7px;
          border-radius: 50%;
          background: var(--hiw-accent);
          animation: hiwLivePulse 1.6s ease-in-out infinite;
        }
        .hiw-stepper-pulse {
          position: absolute;
          inset: -6px;
          border-radius: 50%;
          border: 1px solid color-mix(in srgb, var(--hiw-accent) 45%, transparent);
          animation: hiwLivePulse 1.6s ease-in-out infinite;
          animation-delay: 0.2s;
        }
        .hiw-stepper-lbl {
          font-family: var(--font-mono), 'JetBrains Mono', monospace;
          font-size: 0.57rem;
          letter-spacing: 0.16em;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
          transition: color 0.4s ease;
          user-select: none;
        }
        .hiw-stepper-lbl[data-state="processing"] { color: var(--hiw-accent); }
        .hiw-stepper-lbl[data-state="done"] { color: var(--text-secondary); }

        .hiw-rail {
          position: absolute;
          top: 9.4rem;
          left: calc((0.5 / 5) * 100%);
          right: calc((0.5 / 5) * 100%);
          height: 2px;
          background: var(--panel-border);
          border-radius: 2px;
          z-index: 0;
          overflow: visible;
        }
        .hiw-rail-fill {
          position: absolute;
          inset: 0;
          height: 2px;
          border-radius: 2px;
          transition: width 0.7s cubic-bezier(.4, 0, .2, 1);
          z-index: 1;
        }
        .hiw-rail-dashes {
          position: absolute;
          inset: 0;
          height: 2px;
          opacity: 0.65;
          animation: hiwDashSlide 0.9s linear infinite;
          background-size: 28px 2px;
          transition: width 0.7s cubic-bezier(.4, 0, .2, 1);
          z-index: 2;
        }

        .hiw-packet {
          position: absolute;
          top: calc(9.4rem - 10px);
          width: 22px;
          height: 22px;
          border-radius: 999px;
          z-index: 4;
          transition: left 0.7s cubic-bezier(.4, 0, .2, 1), opacity 0.5s ease;
          animation: hiwPacketPulse 1.4s ease-in-out infinite;
        }

        .hiw-stages {
          position: relative;
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          grid-template-rows: auto auto;
          gap: 0;
          z-index: 3;
        }

        .hiw-stage {
          grid-row: span 2;
          display: grid;
          grid-template-rows: subgrid;
          align-items: start;
          padding: 0 0.5rem;
        }

        .hiw-stage-card {
          position: relative;
          width: 100%;
          max-width: 200px;
          min-height: 188px;
          padding: 1.1rem 1rem;
          border-radius: var(--radius-md);
          border: 1px solid var(--panel-border);
          background: var(--panel);
          display: grid;
          gap: 0.55rem;
          justify-items: center;
          align-content: start;
          text-align: center;
          overflow: hidden;
          transition: all 0.45s cubic-bezier(.4, 0, .2, 1);
        }
        .hiw-stage-card::before {
          content: "";
          position: absolute;
          inset: 0;
          background: radial-gradient(ellipse at top, color-mix(in srgb, currentColor 8%, transparent), transparent 60%);
          opacity: 0;
          transition: opacity 0.45s ease;
          pointer-events: none;
        }
        .hiw-stage[data-state="processing"] .hiw-stage-card::before {
          opacity: 1;
        }
        .hiw-stage[data-state="done"] .hiw-stage-card::before {
          opacity: 0.45;
        }
        .hiw-scan {
          position: absolute;
          inset: 0;
          height: 200%;
          pointer-events: none;
          animation: hiwScan 1.6s linear infinite;
          opacity: 0.5;
        }

        .hiw-stage-head {
          width: 100%;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.4rem;
        }

        .hiw-stage-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: grid;
          place-items: center;
          border: 1px solid;
          transition: all 0.3s ease;
        }
        .hiw-stage[data-state="processing"] .hiw-stage-icon {
          animation: hiwIconBounce 0.6s cubic-bezier(.34, 1.56, .64, 1);
        }
        .hiw-stage[data-state="done"] .hiw-stage-icon {
          animation: hiwIconBounce 0.5s cubic-bezier(.34, 1.56, .64, 1);
        }

        .hiw-stage-title {
          font-size: 0.92rem;
          font-weight: 700;
          letter-spacing: -0.01em;
          line-height: 1.2;
          color: var(--text);
        }

        .hiw-stage-subtitle {
          font-size: 0.74rem;
          color: var(--text-secondary);
          line-height: 1.4;
        }

        .hiw-stage-output {
          margin-top: 0.6rem;
          width: 100%;
          max-width: 200px;
          padding: 0.75rem 0.8rem;
          text-align: center;
          font-size: 0.78rem;
          line-height: 1.6;
          color: var(--text-secondary);
          font-weight: 500;
          border: 1px solid transparent;
          border-top: 2px solid transparent;
          border-radius: 0 0 var(--radius-md) var(--radius-md);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          transition: opacity 0.5s ease-out, background 0.5s ease, border-color 0.5s ease;
        }
        .hiw-stage[data-state="processing"] .hiw-stage-output {
          color: var(--text);
          font-weight: 600;
        }
        .hiw-word {
          display: inline-block;
          margin-right: 0.3em;
          opacity: 0;
          animation-name: hiwWordIn;
          animation-duration: 0.42s;
          animation-fill-mode: forwards;
          animation-timing-function: cubic-bezier(.16, 1, .3, 1);
        }
        .hiw-word:last-child {
          margin-right: 0;
        }
        .hiw-stage-output[data-revealed="false"] .hiw-word {
          animation: none;
          opacity: 0;
        }

        .hiw-packet-trail {
          position: absolute;
          border-radius: 999px;
          z-index: 3;
          transition: left 0.7s cubic-bezier(.4, 0, .2, 1);
          pointer-events: none;
        }

        .hiw-ripple {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 280px;
          height: 280px;
          border-radius: 999px;
          border: 2px solid;
          pointer-events: none;
          z-index: -1;
          animation: hiwRipple 1.8s cubic-bezier(.16, 1, .3, 1) forwards;
        }

        .hiw-outcome-wrap {
          position: relative;
          margin: 0 auto;
          max-width: 760px;
          transition: opacity 0.7s cubic-bezier(.4, 0, .2, 1), transform 0.7s cubic-bezier(.4, 0, .2, 1);
        }
        .hiw-burst {
          position: absolute;
          inset: -60px -60px -60px -60px;
          z-index: -1;
          filter: blur(40px);
          transition: opacity 0.9s ease;
          pointer-events: none;
        }

        .hiw-outcome {
          padding: 1.7rem 1.9rem;
          display: grid;
          gap: 0.85rem;
          text-align: left;
          position: relative;
        }
        .hiw-outcome-head {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          flex-wrap: wrap;
        }
        .hiw-outcome-kicker {
          font-family: var(--font-mono), 'JetBrains Mono', ui-monospace, monospace;
          font-size: 0.65rem;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          color: var(--muted);
        }
        .hiw-outcome-badge {
          padding: 0.32rem 0.78rem;
          border-radius: 999px;
          border: 1px solid;
          font-family: var(--font-mono), 'JetBrains Mono', ui-monospace, monospace;
          font-size: 0.74rem;
          letter-spacing: 0.16em;
          font-weight: 700;
        }
        .hiw-outcome-body {
          margin: 0;
          font-size: 1rem;
          line-height: 1.65;
          color: var(--text);
        }

        .hiw-controls {
          display: flex;
          gap: 0.65rem;
          justify-content: center;
          margin-top: 1.25rem;
        }
        .hiw-control-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.55rem 1.05rem;
          border-radius: 999px;
          background: var(--panel);
          border: 1px solid var(--panel-border);
          color: var(--text-secondary);
          cursor: pointer;
          font-size: 0.82rem;
          font-weight: 600;
          transition: border-color 0.18s, color 0.18s, background 0.18s;
        }
        .hiw-control-btn:hover {
          border-color: var(--accent);
          color: var(--accent);
        }

        /* Mobile responsive — stack stages vertically */
        @media (max-width: 880px) {
          .hiw-pipeline {
            padding: 2rem 0 3rem;
          }
          .hiw-stepper {
            display: none;
          }
          .hiw-rail,
          .hiw-rail-fill,
          .hiw-rail-dashes,
          .hiw-packet {
            display: none;
          }
          .hiw-stages {
            grid-template-columns: 1fr;
            grid-template-rows: none;
            gap: 1.5rem;
          }
          .hiw-stage {
            grid-row: auto;
            display: flex;
            flex-direction: column;
            align-items: center;
            padding: 0;
          }
          .hiw-stage-card {
            max-width: none;
          }
          .hiw-stage-output {
            margin-top: 0.8rem;
            max-width: none;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .hiw-packet, .hiw-scan, .hiw-rail-dashes {
            animation: none !important;
          }
        }
      `}</style>
    </div>
    </>
  );
}

// ─── Status badge component ───────────────────────────────────────────────────

function StatusBadge({ state, accent }: { state: StageState; accent: string }) {
  if (state === "waiting") {
    return (
      <span
        style={{
          fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
          fontSize: "0.58rem",
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: "var(--muted)",
          padding: "0.18rem 0.48rem",
          borderRadius: 999,
          background: "var(--panel-strong)",
          border: "1px solid var(--panel-border)",
          fontWeight: 700,
        }}
      >
        Waiting
      </span>
    );
  }
  if (state === "processing") {
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.3rem",
          fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
          fontSize: "0.58rem",
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: accent,
          padding: "0.18rem 0.48rem",
          borderRadius: 999,
          background: `color-mix(in srgb, ${accent} 18%, transparent)`,
          border: `1px solid ${accent}`,
          fontWeight: 700,
        }}
      >
        <Loader2 size={9} style={{ animation: "hiwScan 0.8s linear infinite" }} />
        Running
      </span>
    );
  }
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.3rem",
        fontFamily: "var(--font-mono), 'JetBrains Mono', ui-monospace, monospace",
        fontSize: "0.58rem",
        letterSpacing: "0.16em",
        textTransform: "uppercase",
        color: accent,
        padding: "0.18rem 0.48rem",
        borderRadius: 999,
        background: `color-mix(in srgb, ${accent} 14%, transparent)`,
        border: `1px solid color-mix(in srgb, ${accent} 36%, var(--panel-border))`,
        fontWeight: 700,
      }}
    >
      <Check size={9} />
      Done
    </span>
  );
}

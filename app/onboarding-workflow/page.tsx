"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "@/components/theme/ThemeProvider";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Database,
  FileSearch,
  Loader2,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type ExampleKey = "lending" | "diabetes";
type StageState = "waiting" | "processing" | "done";

type StageDef = {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ size?: number }>;
};

type StageScene = {
  title: string;
  caption: string;
  chips: string[];
  panelLabel: string;
};

type Example = {
  label: string;
  tagline: string;
  accent: string;
  sourceCards: string[];
  stages: StageScene[];
  outcome: {
    headline: string;
    body: string;
    tone: "positive" | "warning";
  };
};

const STAGES: StageDef[] = [
  { title: "Bring data", subtitle: "Start with real history", icon: Database },
  { title: "Define case", subtitle: "Choose what one row means", icon: FileSearch },
  { title: "Draft domain", subtitle: "Build the first working shape", icon: Brain },
  { title: "Review", subtitle: "Keep go-live under approval", icon: ShieldCheck },
  { title: "Promote", subtitle: "Publish into runtime", icon: Rocket },
];

const EXAMPLES: Record<ExampleKey, Example> = {
  lending: {
    label: "SME Lending",
    tagline: "Historical lending decisions become a live governed approval domain.",
    accent: "#3ecf8e",
    sourceCards: [
      "applications",
      "income + debt",
      "credit history",
    ],
    stages: [
      {
        title: "Bring in historical lending decisions",
        caption: "The platform profiles past applications, income, debt, credit, and outcome history without asking the team to rebuild the data first.",
        chips: ["tables detected", "preview created", "signals profiled"],
        panelLabel: "Source intake",
      },
      {
        title: "Set one case as one application",
        caption: "The team tells Causal OS that one case should mean one SME loan application before the final approval decision is made.",
        chips: ["1 case = 1 application", "decision point set", "target selected"],
        panelLabel: "Case design",
      },
      {
        title: "Draft the first approval domain",
        caption: "Causal OS proposes debt-to-income, tenure, credit history, and revenue stability as the first working signal set.",
        chips: ["features proposed", "benchmark drafted", "domain bundle prepared"],
        panelLabel: "Draft bundle",
      },
      {
        title: "Hold the promotion gate for review",
        caption: "Thresholds, review bands, and draft approval logic are checked before anything reaches live credit operators.",
        chips: ["threshold checked", "variant reviewed", "promotion blocked"],
        panelLabel: "Approval gate",
      },
      {
        title: "Publish it into live runtime",
        caption: "The approved domain joins the workspace and starts producing real lending decisions, explanations, and outcome history.",
        chips: ["domain registered", "runtime ready", "outcome memory active"],
        panelLabel: "Runtime handoff",
      },
    ],
    outcome: {
      headline: "LIVE DOMAIN · SME LENDING",
      body: "The team now has a governed live lending domain built from its own historical decisions.",
      tone: "positive",
    },
  },
  diabetes: {
    label: "Diabetes Risk",
    tagline: "Patient history becomes a governed clinical-risk support domain.",
    accent: "#e8732f",
    sourceCards: [
      "HbA1c + glucose",
      "BMI + hypertension",
      "assessment history",
    ],
    stages: [
      {
        title: "Bring in historical patient assessments",
        caption: "The platform profiles biomarkers, history, and assessment fields before any live clinical use.",
        chips: ["clinical fields typed", "risk columns found", "preview created"],
        panelLabel: "Source intake",
      },
      {
        title: "Define one case as one assessment",
        caption: "The care team sets the case as one patient assessment before the next-step clinical choice.",
        chips: ["1 case = 1 assessment", "decision point set", "target selected"],
        panelLabel: "Case design",
      },
      {
        title: "Draft the first risk domain",
        caption: "Causal OS proposes the first domain around HbA1c, glucose, BMI, and hypertension history.",
        chips: ["signals proposed", "benchmark drafted", "domain bundle prepared"],
        panelLabel: "Draft bundle",
      },
      {
        title: "Keep live guidance under review",
        caption: "Thresholds and draft logic are reviewed before anything is exposed to clinical workflow.",
        chips: ["threshold checked", "logic reviewed", "promotion blocked"],
        panelLabel: "Approval gate",
      },
      {
        title: "Promote into the live workspace",
        caption: "The domain becomes available for real assessments with explanation, review support, and outcome memory.",
        chips: ["domain registered", "runtime ready", "history preserved"],
        panelLabel: "Runtime handoff",
      },
    ],
    outcome: {
      headline: "LIVE DOMAIN · DIABETES RISK",
      body: "The care team now has a governed clinical-risk domain built from its own historical data.",
      tone: "warning",
    },
  },
};

const STAGE_DWELL_MS = 1750;
const FINAL_REVEAL_DELAY_MS = 900;
const RESET_PAUSE_MS = 2600;
const STAGE_COUNT = STAGES.length;
const STAGE_START_DELAY_MS = 220;
const INTRO_SCROLL_TARGET_Y = 283.2;

export default function OnboardingWorkflowPage() {
  const { theme, setTheme } = useTheme();
  const [exampleKey, setExampleKey] = useState<ExampleKey>("diabetes");
  const [playing, setPlaying] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [scrollCycle, setScrollCycle] = useState(0);

  const example = EXAMPLES[exampleKey];
  const accent = example.accent;

  useEffect(() => {
    const prev = theme;
    setTheme("dark");
    return () => { setTheme(prev); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lastResumeAtRef = useRef<number>(Date.now());
  const pausedElapsedRef = useRef(0);
  const workflowSectionRef = useRef<HTMLElement | null>(null);
  const outcomeRef = useRef<HTMLDivElement | null>(null);
  const didScrollIntroRef = useRef(false);
  const didScrollOutcomeRef = useRef(false);

  const cycleTotalMs = STAGE_START_DELAY_MS + STAGE_DWELL_MS * STAGE_COUNT + FINAL_REVEAL_DELAY_MS + RESET_PAUSE_MS;
  const revealAtMs = STAGE_START_DELAY_MS + STAGE_DWELL_MS * STAGE_COUNT + FINAL_REVEAL_DELAY_MS;

  useEffect(() => {
    pausedElapsedRef.current = 0;
    lastResumeAtRef.current = Date.now();
    didScrollIntroRef.current = false;
    didScrollOutcomeRef.current = false;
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
      setElapsedMs((previousElapsed) => {
        if (nextElapsed < previousElapsed) {
          didScrollIntroRef.current = false;
          didScrollOutcomeRef.current = false;
          setScrollCycle((current) => current + 1);
        }
        return nextElapsed;
      });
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

  const stageStateFor = useCallback(
    (index: number): StageState => {
      if (outcomeShown || activeStage > index) return "done";
      if (activeStage === index) return "processing";
      return "waiting";
    },
    [activeStage, outcomeShown],
  );

  const currentStageIndex = outcomeShown ? STAGE_COUNT - 1 : Math.max(activeStage, 0);
  const scene = example.stages[currentStageIndex];
  const completionPercent = outcomeShown ? 100 : Math.max(0, Math.round(((activeStage + 1) / STAGE_COUNT) * 100));
  const tone = accent;

  const phaseLabel = outcomeShown ? "Runtime ready" : STAGES[currentStageIndex].title;
  const pulseOffset = outcomeShown ? 100 : Math.max(0, (currentStageIndex / Math.max(STAGE_COUNT - 1, 1)) * 100);
  const currentStepNumber = outcomeShown ? STAGE_COUNT : Math.max(activeStage + 1, 1);
  const visualNodes = [
    { label: "Input", active: activeStage <= 1 && !outcomeShown, done: activeStage > 1 || outcomeShown },
    { label: "Draft", active: activeStage === 2, done: activeStage > 2 || outcomeShown },
    { label: "Review", active: activeStage === 3, done: activeStage > 3 || outcomeShown },
    { label: "Live", active: activeStage === 4 && !outcomeShown, done: outcomeShown },
  ];

  const jumpToStage = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, STAGE_COUNT - 1));
      const targetElapsed = STAGE_START_DELAY_MS + clamped * STAGE_DWELL_MS;
      pausedElapsedRef.current = targetElapsed;
      lastResumeAtRef.current = Date.now();
      setElapsedMs(targetElapsed);
    },
    [],
  );

  const scrollWorkflowIntoView = useCallback((behavior: ScrollBehavior) => {
    const maxScrollY = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const targetY = Math.max(0, Math.min(INTRO_SCROLL_TARGET_Y, maxScrollY));
    window.scrollTo({ top: targetY, behavior });
  }, []);

  useEffect(() => {
    if (didScrollIntroRef.current || !workflowSectionRef.current) return;
    didScrollIntroRef.current = true;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(() => {
      scrollWorkflowIntoView(prefersReducedMotion ? "auto" : "smooth");
    }, 320);

    return () => window.clearTimeout(timer);
  }, [exampleKey, scrollCycle, scrollWorkflowIntoView]);

  useEffect(() => {
    if (!outcomeShown || didScrollOutcomeRef.current || !outcomeRef.current) return;
    didScrollOutcomeRef.current = true;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const timer = window.setTimeout(() => {
      const viewportHeight = window.innerHeight || 0;
      const outcomeTop = outcomeRef.current?.getBoundingClientRect().top ?? 0;
      const desiredTop = Math.max(150, viewportHeight * 0.32);
      const alignedY = window.scrollY + outcomeTop - desiredTop;
      const nudgedY = window.scrollY + Math.max(105, viewportHeight * 0.11);
      const targetY = Math.max(window.scrollY, Math.min(alignedY, nudgedY));
      window.scrollTo({
        top: targetY,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [outcomeShown]);

  return (
    <div
      style={{
        background: "var(--bg)",
        minHeight: "100vh",
        color: "var(--text)",
        position: "relative",
        overflow: "hidden",
        "--owf-accent": accent,
      } as React.CSSProperties}
    >
      {/* Ambient accent halo — transitions with active example */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          background: `radial-gradient(ellipse 55% 45% at 50% 20%, color-mix(in srgb, ${accent} 10%, transparent), transparent 65%)`,
          transition: "background 0.9s ease",
        }}
      />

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

      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0.82rem clamp(1rem, 4vw, 2.5rem)",
          background: "color-mix(in srgb, var(--bg) 86%, transparent)",
          backdropFilter: "blur(14px)",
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
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
              padding: "0.24rem 0.62rem",
              borderRadius: 999,
              background: `color-mix(in srgb, ${accent} 14%, var(--panel))`,
              border: `1px solid color-mix(in srgb, ${accent} 30%, var(--panel-border))`,
              color: accent,
              fontFamily: "ui-monospace, monospace",
              fontSize: "0.64rem",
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
                background: accent,
                animation: "owfLivePulse 1.6s ease-in-out infinite",
              }}
            />
            Onboarding workflow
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

      <section
        style={{
          position: "relative",
          zIndex: 1,
          padding: "clamp(1.5rem, 4vh, 2.6rem) clamp(1rem, 4vw, 2.5rem) 1rem",
          maxWidth: 1220,
          margin: "0 auto",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "1rem",
            flexWrap: "wrap",
            marginBottom: "1rem",
          }}
        >
          <div style={{ maxWidth: 720 }}>
            <div
              style={{
                fontFamily: "ui-monospace, monospace",
                fontSize: "0.68rem",
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: accent,
                marginBottom: "0.75rem",
              }}
            >
              Build your own domain
            </div>
            <h1
              style={{
                fontFamily: 'var(--font-display), "DM Serif Display", Georgia, serif',
                fontSize: "clamp(1.9rem, 4vw, 3.2rem)",
                lineHeight: 1.02,
                letterSpacing: "-0.04em",
                margin: 0,
                marginBottom: "0.75rem",
              }}
            >
              Watch raw data turn into a live governed workflow.
            </h1>
            <p
              style={{
                margin: 0,
                color: "var(--text-secondary)",
                fontSize: "0.98rem",
                lineHeight: 1.6,
                maxWidth: 680,
              }}
            >
              This is the bring-your-own path: data comes in, one case is defined, the domain is drafted, reviewed, and promoted into runtime.
            </p>
          </div>

          <div
            style={{
              display: "inline-flex",
              background: "var(--panel)",
              border: "1px solid var(--panel-border)",
              borderRadius: 999,
              padding: "0.28rem",
              gap: "0.18rem",
              boxShadow: "var(--shadow-soft)",
            }}
          >
            {(Object.keys(EXAMPLES) as ExampleKey[]).map((key) => {
              const active = key === exampleKey;
              const item = EXAMPLES[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    if (key === exampleKey) return;
                    setExampleKey(key);
                    setPlaying(true);
                  }}
                  style={{
                    padding: "0.58rem 1rem",
                    borderRadius: 999,
                    background: active ? `color-mix(in srgb, ${item.accent} 18%, var(--panel-strong))` : "transparent",
                    border: active ? `1px solid ${item.accent}` : "1px solid transparent",
                    color: active ? item.accent : "var(--text-secondary)",
                    cursor: "pointer",
                    fontSize: "0.88rem",
                    fontWeight: 600,
                    transition: "background 0.18s, color 0.18s, border-color 0.18s",
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          style={{
            color: "var(--muted)",
            fontSize: "0.88rem",
            fontStyle: "italic",
            marginBottom: "0.95rem",
          }}
        >
          {example.tagline}
        </div>

        <div className="owf-stagebar">
          {STAGES.map((stage, index) => {
            const state = stageStateFor(index);
            const Icon = stage.icon;
            const active = state === "processing";
            const done = state === "done";
            return (
              <button
                key={stage.title}
                type="button"
                className="owf-stagechip"
                onClick={() => jumpToStage(index)}
                aria-label={`Jump to ${stage.title}`}
                style={{
                  borderColor: active ? accent : done ? accent : "var(--panel-border)",
                  background: active
                    ? `color-mix(in srgb, ${accent} 14%, var(--panel))`
                    : done
                      ? `color-mix(in srgb, ${accent} 8%, var(--panel))`
                      : "var(--panel)",
                  color: active || done ? "var(--text)" : "var(--text-secondary)",
                }}
              >
                <div
                  className="owf-stagechip-icon"
                  style={{
                    color: active || done ? accent : "var(--muted)",
                    background: active
                      ? `color-mix(in srgb, ${accent} 18%, transparent)`
                      : done
                        ? `color-mix(in srgb, ${accent} 12%, transparent)`
                        : "var(--panel-strong)",
                  }}
                >
                  <Icon size={15} />
                </div>
                <div>
                  <strong>{stage.title}</strong>
                  <span>{stage.subtitle}</span>
                </div>
              </button>
            );
          })}
        </div>
        <div className="owf-stageprogress">
          <div className="owf-stageprogress-track" />
          <div
            className="owf-stageprogress-fill"
            style={{
              width: `${outcomeShown ? 100 : Math.max(0, ((activeStage + 1) / STAGE_COUNT) * 100)}%`,
              background: `linear-gradient(90deg, color-mix(in srgb, ${accent} 25%, transparent), ${accent}, color-mix(in srgb, ${accent} 60%, white))`,
              boxShadow: `0 0 18px color-mix(in srgb, ${accent} 50%, transparent)`,
            }}
          />
          <div
            className="owf-stageprogress-pulse"
            style={{
              left: `${outcomeShown ? 100 : Math.max(0, ((activeStage + 1) / STAGE_COUNT) * 100)}%`,
              background: accent,
              boxShadow: `0 0 18px ${accent}, 0 0 38px color-mix(in srgb, ${accent} 55%, transparent)`,
            }}
          />
        </div>
        <div className="owf-stagehint">
          Click any stage to jump. Pause and resume holds the exact position.
        </div>
      </section>

      <section
        ref={workflowSectionRef}
        style={{
          position: "relative",
          zIndex: 1,
          padding: "0 clamp(1rem, 4vw, 2.5rem) 1.2rem",
          maxWidth: 1220,
          margin: "0 auto",
        }}
      >
        <div className="owf-frame">
          <div className="owf-left">
            <div className="panel owf-canvas">
              <div className="owf-canvas-top">
                <div>
                  <div className="owf-kicker" style={{ color: accent }}>
                    Live onboarding scene
                  </div>
                  <h2 className="owf-scene-title">{scene.title}</h2>
                  <div className="owf-scene-meta">
                    <span className={`owf-scene-status${playing ? " is-live" : ""}`}>
                      <span className="owf-scene-status-dot" style={{ background: accent }} />
                      {playing ? "Autoplay on" : "Paused"}
                    </span>
                    <span className="owf-scene-step">Step {currentStepNumber} / {STAGE_COUNT}</span>
                  </div>
                </div>
                <div className="owf-controls">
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
                    className="owf-control-btn"
                    aria-label={playing ? "Pause animation" : "Play animation"}
                  >
                    {playing ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      didScrollIntroRef.current = false;
                      didScrollOutcomeRef.current = false;
                      pausedElapsedRef.current = 0;
                      lastResumeAtRef.current = Date.now();
                      setElapsedMs(0);
                      setPlaying(true);
                      const prefersReducedMotion =
                        typeof window !== "undefined" &&
                        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                      window.setTimeout(() => {
                        scrollWorkflowIntoView(prefersReducedMotion ? "auto" : "smooth");
                      }, 120);
                    }}
                    className="owf-control-btn"
                    aria-label="Replay animation"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
              </div>

              <div className="owf-source-strip">
                {example.sourceCards.map((card, index) => (
                  <div
                    key={`${exampleKey}-${card}`}
                    className="owf-source-card"
                    style={{
                      borderColor: currentStageIndex >= 0 ? `color-mix(in srgb, ${accent} 26%, var(--panel-border))` : "var(--panel-border)",
                      transform: `translateY(${index % 2 === 0 ? "0px" : "8px"})`,
                      opacity: currentStageIndex <= 1 ? 1 : 0.52,
                    }}
                  >
                    {card}
                  </div>
                ))}
              </div>

              <div className="owf-cinema">
                <div
                  aria-hidden
                  className="owf-cinema-glow"
                  style={{
                    background: `radial-gradient(circle at ${pulseOffset}% 50%, color-mix(in srgb, ${accent} 34%, transparent), transparent 36%)`,
                  }}
                />
                {outcomeShown && (
                  <>
                    <div
                      aria-hidden
                      className="owf-promote-flash"
                      style={{
                        background: `radial-gradient(circle at center, color-mix(in srgb, ${accent} 34%, transparent), transparent 68%)`,
                      }}
                    />
                    {[0, 1, 2].map((index) => (
                      <div
                        key={`owf-ring-${index}`}
                        aria-hidden
                        className="owf-promote-ring"
                        style={{
                          borderColor: accent,
                          animationDelay: `${index * 0.35}s`,
                        }}
                      />
                    ))}
                  </>
                )}
                <div aria-hidden className="owf-cinema-sheen" />

                <div className="owf-visualrail" aria-hidden>
                  <div className="owf-visualnode-row">
                    {visualNodes.map((node) => (
                      <div
                        key={node.label}
                        className="owf-visualnode"
                        style={{
                          borderColor: node.active ? accent : node.done ? accent : "var(--panel-border)",
                          background: node.active
                            ? `color-mix(in srgb, ${accent} 16%, var(--panel))`
                            : node.done
                              ? `color-mix(in srgb, ${accent} 10%, var(--panel-strong))`
                              : "var(--panel)",
                          color: node.active || node.done ? "var(--text)" : "var(--text-secondary)",
                          boxShadow: node.active ? `0 12px 30px -18px ${accent}` : "none",
                        }}
                      >
                        <span className="owf-visualnode-dot" style={{ background: node.active || node.done ? accent : "var(--panel-border-strong)" }} />
                        {node.label}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="owf-cinema-main" key={`${exampleKey}-${currentStageIndex}-${outcomeShown ? "done" : "run"}`}>
                  <div className="owf-panel-label">{outcomeShown ? "Runtime ready" : scene.panelLabel}</div>
                  <p className="owf-cinema-copy">{scene.caption}</p>
                  <div className="owf-chiprow">
                    {(outcomeShown ? ["domain live", "governed", "ready for decisions"] : scene.chips).map((chip) => (
                      <span
                        key={chip}
                        className="owf-chip"
                        style={{
                          background: `color-mix(in srgb, ${accent} 14%, var(--panel-strong))`,
                          borderColor: `color-mix(in srgb, ${accent} 24%, var(--panel-border))`,
                        }}
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="owf-mini-ribbon">
                  <span>Build {completionPercent}%</span>
                  <span>{phaseLabel}</span>
                  <span>{outcomeShown ? "Live" : "In progress"}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="owf-right">
            <div className="panel owf-summary">
              <div className="owf-kicker" style={{ color: accent }}>
                Workspace status
              </div>
              {outcomeShown && (
                <div
                  className="owf-live-banner"
                  style={{
                    background: `linear-gradient(90deg, color-mix(in srgb, ${accent} 18%, var(--panel)), color-mix(in srgb, ${accent} 10%, var(--panel-strong)))`,
                    borderColor: `color-mix(in srgb, ${accent} 26%, var(--panel-border))`,
                    color: accent,
                  }}
                >
                  <span className="owf-live-dot" style={{ background: accent }} />
                  Domain published into runtime
                </div>
              )}

              <div className="owf-statuslist">
                <StatusRow
                  label="Dataset Builder"
                  value={activeStage >= 0 ? "Profiled" : "Waiting"}
                  accent={accent}
                  active={activeStage === 0}
                />
                <StatusRow
                  label="Case design"
                  value={activeStage >= 1 ? "Defined" : "Pending"}
                  accent={accent}
                  active={activeStage === 1}
                />
                <StatusRow
                  label="Draft domain"
                  value={activeStage >= 2 ? "Prepared" : "Pending"}
                  accent={accent}
                  active={activeStage === 2}
                />
                <StatusRow
                  label="Approval gate"
                  value={activeStage >= 3 ? (outcomeShown ? "Approved" : "Under review") : "Locked"}
                  accent={accent}
                  active={activeStage === 3}
                />
                <StatusRow
                  label="Runtime handoff"
                  value={outcomeShown ? "Published" : activeStage >= 4 ? "Preparing" : "Waiting"}
                  accent={accent}
                  active={activeStage === 4 && !outcomeShown}
                />
              </div>

              <div
                className="owf-outcome"
                ref={outcomeRef}
                style={{
                  borderColor: tone,
                  background: `linear-gradient(180deg, color-mix(in srgb, ${tone} 10%, var(--panel)), var(--panel))`,
                  boxShadow: outcomeShown ? `0 22px 60px -28px ${tone}` : "none",
                }}
              >
                <div className="owf-outcome-head">
                  <Sparkles size={14} style={{ color: tone }} />
                  <span className="owf-outcome-kicker">Final result</span>
                </div>
                <div
                  className="owf-outcome-badge"
                  style={{
                    background: `color-mix(in srgb, ${tone} 16%, var(--panel-strong))`,
                    borderColor: `color-mix(in srgb, ${tone} 30%, var(--panel-border))`,
                    color: tone,
                  }}
                >
                  {example.outcome.headline}
                </div>
                <p className="owf-outcome-body">{example.outcome.body}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        style={{
          position: "relative",
          zIndex: 1,
          padding: "0 clamp(1rem, 4vw, 2.5rem) 0.8rem",
          maxWidth: 880,
          margin: "0 auto",
          opacity: outcomeShown ? 1 : 0,
          transform: outcomeShown ? "translateY(0)" : "translateY(12px)",
          maxHeight: outcomeShown ? 220 : 0,
          overflow: "hidden",
          pointerEvents: outcomeShown ? "auto" : "none",
          transition: "opacity 0.35s ease, transform 0.35s ease, max-height 0.35s ease",
        }}
      >
        <div
          className="panel"
          style={{
            padding: "1rem 1.2rem",
            textAlign: "center",
            color: "var(--text-secondary)",
            fontSize: "0.88rem",
            lineHeight: 1.55,
          }}
        >
          Simplified view of the real onboarding path. The platform really does profile data, draft domains, route review, and promote approved domains into runtime.
        </div>
      </section>

      <section
        style={{
          position: "relative",
          zIndex: 1,
          padding: "1.4rem clamp(1rem, 4vw, 2.5rem) 4rem",
          maxWidth: 760,
          margin: "0 auto",
          textAlign: "center",
          opacity: outcomeShown ? 1 : 0,
          transform: outcomeShown ? "translateY(0)" : "translateY(16px)",
          maxHeight: outcomeShown ? 600 : 0,
          overflow: "hidden",
          pointerEvents: outcomeShown ? "auto" : "none",
          transition: "opacity 0.4s ease, transform 0.4s ease, max-height 0.4s ease",
        }}
      >
        <h2
          style={{
            margin: 0,
            marginBottom: "0.8rem",
            fontFamily: 'var(--font-display), "DM Serif Display", Georgia, serif',
            fontSize: "clamp(1.6rem, 3vw, 2.2rem)",
            letterSpacing: "-0.03em",
            lineHeight: 1.08,
          }}
        >
          Want to see the live decision side too?
        </h2>
        <p style={{ margin: 0, marginBottom: "1.4rem", color: "var(--text-secondary)", fontSize: "0.94rem", lineHeight: 1.58 }}>
          This page shows how a new domain is created from your data. To see what happens after go-live, view the runtime decision walkthrough.
        </p>
        <div style={{ display: "flex", gap: "0.85rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link className="btn" href="/how-it-works" style={{ padding: "0.76rem 1.45rem", fontSize: "0.94rem" }}>
            View runtime flow <ArrowRight size={15} />
          </Link>
          <Link className="btn secondary" href="/" style={{ padding: "0.76rem 1.45rem", fontSize: "0.94rem" }}>
            Back to home
          </Link>
        </div>
      </section>

      <style jsx global>{`
        @keyframes owfLivePulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.4); opacity: 0.6; }
        }
        @keyframes owfSpinner {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes owfSceneIn {
          from { opacity: 0; transform: translateY(10px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes owfFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        @keyframes owfBuildPulse {
          0% { transform: translate(-50%, -50%) scale(0.75); opacity: 0.25; }
          45% { opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1.5); opacity: 0; }
        }
        @keyframes owfPromoteRing {
          0% { transform: translate(-50%, -50%) scale(0.35); opacity: 0.55; }
          100% { transform: translate(-50%, -50%) scale(1.9); opacity: 0; }
        }
        @keyframes owfBannerGlow {
          0%, 100% { box-shadow: 0 0 0 rgba(0,0,0,0); }
          50% { box-shadow: 0 0 18px color-mix(in srgb, var(--owf-accent) 24%, transparent); }
        }

        .owf-stagebar {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 0.65rem;
        }

        .owf-stagechip {
          display: grid;
          grid-template-columns: 36px 1fr;
          gap: 0.6rem;
          align-items: center;
          padding: 0.72rem 0.78rem;
          border-radius: 16px;
          border: 1px solid var(--panel-border);
          transition: all 0.25s ease;
          text-align: left;
          cursor: pointer;
        }

        .owf-stagechip:hover {
          transform: translateY(-1px);
          border-color: color-mix(in srgb, var(--owf-accent) 24%, var(--panel-border));
          box-shadow: 0 12px 26px color-mix(in srgb, var(--owf-accent) 8%, transparent);
        }

        .owf-stagechip-icon {
          width: 36px;
          height: 36px;
          border-radius: 12px;
          display: grid;
          place-items: center;
        }

        .owf-stagechip strong {
          display: block;
          font-size: 0.84rem;
          line-height: 1.1;
          letter-spacing: -0.01em;
          margin-bottom: 0.14rem;
        }

        .owf-stagechip span {
          display: block;
          font-size: 0.72rem;
          line-height: 1.38;
          color: var(--text-secondary);
        }

        .owf-stageprogress {
          position: relative;
          height: 18px;
          margin-top: 0.65rem;
        }

        .owf-stagehint {
          margin-top: 0.45rem;
          font-size: 0.74rem;
          color: var(--muted);
          text-align: right;
        }

        .owf-stageprogress-track,
        .owf-stageprogress-fill {
          position: absolute;
          top: 8px;
          left: 0;
          height: 2px;
          border-radius: 999px;
        }

        .owf-stageprogress-track {
          right: 0;
          background: var(--panel-border);
        }

        .owf-stageprogress-fill {
          transition: width 0.45s cubic-bezier(.16,1,.3,1);
        }

        .owf-stageprogress-pulse {
          position: absolute;
          top: 9px;
          width: 10px;
          height: 10px;
          border-radius: 999px;
          transform: translate(-50%, -50%);
          transition: left 0.45s cubic-bezier(.16,1,.3,1);
          animation: owfBuildPulse 1.6s ease-out infinite;
        }

        .owf-frame {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(280px, 0.75fr);
          gap: 0.9rem;
          align-items: start;
        }

        .owf-canvas,
        .owf-summary {
          padding: 1rem;
          display: grid;
          gap: 0.85rem;
        }

        .owf-canvas-top,
        .owf-outcome-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.8rem;
        }

        .owf-kicker,
        .owf-panel-label,
        .owf-outcome-kicker {
          font-family: ui-monospace, monospace;
          font-size: 0.62rem;
          letter-spacing: 0.18em;
          text-transform: uppercase;
        }

        .owf-scene-title {
          margin: 0;
          font-size: 1.25rem;
          line-height: 1.12;
          letter-spacing: -0.03em;
        }

        .owf-scene-meta {
          display: flex;
          align-items: center;
          gap: 0.55rem;
          flex-wrap: wrap;
          margin-top: 0.45rem;
        }

        .owf-scene-status,
        .owf-scene-step {
          display: inline-flex;
          align-items: center;
          gap: 0.38rem;
          padding: 0.26rem 0.5rem;
          border-radius: 999px;
          border: 1px solid var(--panel-border);
          background: color-mix(in srgb, var(--panel) 86%, transparent);
          font-family: ui-monospace, monospace;
          font-size: 0.62rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: var(--text-secondary);
        }

        .owf-scene-status.is-live {
          border-color: color-mix(in srgb, var(--owf-accent) 24%, var(--panel-border));
          color: var(--text);
        }

        .owf-scene-status-dot {
          width: 6px;
          height: 6px;
          border-radius: 999px;
          flex-shrink: 0;
          animation: owfLivePulse 1.4s ease-in-out infinite;
        }

        .owf-controls {
          display: inline-flex;
          gap: 0.42rem;
        }

        .owf-control-btn {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          display: inline-grid;
          place-items: center;
          background: var(--panel);
          border: 1px solid var(--panel-border);
          color: var(--text-secondary);
          cursor: pointer;
          transition: border-color 0.18s, color 0.18s, transform 0.18s;
        }

        .owf-control-btn:hover {
          border-color: var(--owf-accent);
          color: var(--owf-accent);
          transform: translateY(-1px);
        }

        .owf-source-strip {
          display: flex;
          gap: 0.6rem;
          flex-wrap: wrap;
        }

        .owf-source-card {
          padding: 0.56rem 0.72rem;
          border-radius: 14px;
          border: 1px solid var(--panel-border);
          background: color-mix(in srgb, var(--panel-strong) 70%, transparent);
          color: var(--text-secondary);
          font-size: 0.8rem;
          animation: owfFloat 3.8s ease-in-out infinite;
        }

        .owf-cinema {
          position: relative;
          min-height: 290px;
          border-radius: calc(var(--radius-lg) + 2px);
          border: 1px solid var(--panel-border);
          background:
            linear-gradient(180deg, color-mix(in srgb, var(--panel-strong) 76%, transparent), var(--panel)),
            radial-gradient(circle at center, color-mix(in srgb, var(--text) 3%, transparent) 1px, transparent 1px);
          background-size: 100% 100%, 22px 22px;
          overflow: hidden;
          padding: 1rem;
          display: grid;
          grid-template-columns: minmax(0, 1fr) 170px;
          gap: 0.9rem;
        }

        .owf-cinema-glow {
          position: absolute;
          inset: 0;
          opacity: 0.95;
          pointer-events: none;
          transition: background 0.5s ease;
        }

        .owf-cinema-sheen {
          position: absolute;
          inset: 0;
          background: linear-gradient(115deg, transparent 22%, rgba(255, 255, 255, 0.06) 36%, transparent 52%);
          background-size: 220% 100%;
          animation: landingShimmer 5.5s linear infinite;
          opacity: 0.5;
          pointer-events: none;
        }

        .owf-promote-flash {
          position: absolute;
          inset: -20%;
          opacity: 0.8;
          pointer-events: none;
          animation: owfSceneIn 0.5s cubic-bezier(.16,1,.3,1);
        }

        .owf-promote-ring {
          position: absolute;
          top: 50%;
          left: 56%;
          width: 180px;
          height: 180px;
          border-radius: 999px;
          border: 1px solid;
          pointer-events: none;
          animation: owfPromoteRing 1.4s cubic-bezier(.16,1,.3,1) forwards;
        }

        .owf-cinema-main,
        .owf-mini-ribbon {
          position: relative;
          z-index: 1;
        }

        .owf-visualrail {
          position: relative;
          grid-column: 1 / -1;
          display: grid;
          gap: 0.7rem;
          margin-bottom: 0.2rem;
        }

        .owf-visualnode-row {
          position: relative;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.55rem;
        }

        .owf-visualnode {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.38rem;
          min-height: 2rem;
          padding: 0.38rem 0.5rem;
          border-radius: 999px;
          border: 1px solid var(--panel-border);
          font-family: ui-monospace, monospace;
          font-size: 0.64rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          background: color-mix(in srgb, var(--panel) 86%, transparent);
          transition: all 0.25s ease;
        }

        .owf-visualnode-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          flex-shrink: 0;
        }

        .owf-cinema-main {
          align-self: center;
          animation: owfSceneIn 0.45s cubic-bezier(.16,1,.3,1);
        }

        .owf-cinema-copy {
          margin: 0.5rem 0 0;
          font-size: 1rem;
          line-height: 1.62;
          color: var(--text);
          max-width: 520px;
        }

        .owf-chiprow {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          margin-top: 0.9rem;
        }

        .owf-chip {
          padding: 0.4rem 0.6rem;
          border-radius: 999px;
          border: 1px solid var(--panel-border);
          font-size: 0.76rem;
          color: var(--text-secondary);
          animation: owfSceneIn 0.45s cubic-bezier(.16,1,.3,1);
        }

        .owf-mini-ribbon {
          align-self: start;
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
          padding: 0.8rem 0.85rem;
          border-radius: 14px;
          border: 1px solid var(--panel-border);
          background: color-mix(in srgb, var(--panel) 84%, transparent);
          font-family: ui-monospace, monospace;
          font-size: 0.68rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: var(--text-secondary);
        }

        .owf-statuslist {
          display: grid;
          gap: 0.48rem;
        }

        .owf-live-banner {
          display: inline-flex;
          align-items: center;
          gap: 0.48rem;
          padding: 0.52rem 0.72rem;
          border-radius: 999px;
          border: 1px solid var(--panel-border);
          font-family: ui-monospace, monospace;
          font-size: 0.68rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          animation: owfBannerGlow 2s ease-in-out infinite;
        }

        .owf-live-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          flex-shrink: 0;
          animation: owfLivePulse 1.4s ease-in-out infinite;
        }

        .owf-statusrow {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.8rem;
          padding: 0.66rem 0.72rem;
          border-radius: 14px;
          border: 1px solid var(--panel-border);
          background: color-mix(in srgb, var(--panel-strong) 72%, transparent);
          transition: all 0.22s ease;
        }

        .owf-statusrow strong {
          display: block;
          font-size: 0.82rem;
          letter-spacing: -0.01em;
        }

        .owf-statusrow span {
          display: block;
          margin-top: 0.16rem;
          font-size: 0.72rem;
          color: var(--text-secondary);
        }

        .owf-statusbadge {
          padding: 0.28rem 0.52rem;
          border-radius: 999px;
          border: 1px solid var(--panel-border);
          font-family: ui-monospace, monospace;
          font-size: 0.62rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .owf-outcome {
          border-radius: 18px;
          border: 1px solid;
          padding: 0.9rem;
          margin-top: 0.1rem;
        }

        .owf-outcome-badge {
          display: inline-block;
          margin-top: 0.45rem;
          padding: 0.34rem 0.62rem;
          border-radius: 999px;
          border: 1px solid;
          font-family: ui-monospace, monospace;
          font-size: 0.68rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          font-weight: 700;
        }

        .owf-outcome-body {
          margin: 0.72rem 0 0;
          font-size: 0.9rem;
          line-height: 1.58;
          color: var(--text);
        }

        @media (max-width: 1080px) {
          .owf-stagebar {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .owf-frame {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 780px) {
          .owf-stagebar {
            grid-template-columns: 1fr;
          }

          .owf-cinema {
            grid-template-columns: 1fr;
            min-height: auto;
          }

          .owf-source-strip {
            gap: 0.45rem;
          }

          .owf-source-card {
            transform: none !important;
          }

          .owf-visualnode-row {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>
    </div>
  );
}

function StatusRow({
  label,
  value,
  accent,
  active,
}: {
  label: string;
  value: string;
  accent: string;
  active: boolean;
}) {
  return (
    <div
      className="owf-statusrow"
      style={{
        borderColor: active ? accent : "var(--panel-border)",
        boxShadow: active ? `0 0 0 5px color-mix(in srgb, ${accent} 12%, transparent)` : "none",
      }}
    >
      <div>
        <strong>{label}</strong>
        <span>{active ? "Running now" : "Workflow state"}</span>
      </div>
      <div
        className="owf-statusbadge"
        style={{
          color: active ? accent : "var(--text-secondary)",
          background: active ? `color-mix(in srgb, ${accent} 15%, transparent)` : "var(--panel)",
          borderColor: active ? accent : "var(--panel-border)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

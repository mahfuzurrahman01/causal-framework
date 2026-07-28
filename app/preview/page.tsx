"use client";

/**
 * Causal OS — Cinematic preview landing (v2).
 *
 * ROUTE: /preview
 *
 * Pattern: Apple/Claude-style pinned-canvas scroll cinematic.
 *   - One tall scroll wrapper (800vh)
 *   - Inside it, one viewport-pinned canvas
 *   - 8 chapters layered inside the canvas — each chapter has an image set
 *     piece and a copy block. Master scroll position drives a GSAP timeline
 *     that scrubs all layers in sync.
 *   - Three.js cosmic dust runs underneath the whole thing.
 *
 * Stack: existing deps only. Three.js 0.184, GSAP 3.15.0, no new packages.
 *
 * Assets: /landing/<slug>-{768,1280,2048}.{webp,avif} — already preprocessed.
 *   image 3 (particles) intentionally skipped; the Three.js layer covers it.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";

// ─── chapter data ────────────────────────────────────────────────────────────
//
// Each chapter occupies a slice of the 0-1 master scroll progress. Image,
// title, body, and any image-positioning hints live here. The runtime maps
// chapter progress (0 → 1 inside the chapter's scroll window) to layer state.

type Chapter = {
  key: string;
  slug: string;          // image slug under /landing/<slug>-*.webp
  kicker: string;
  title: string;         // can contain \n for line breaks
  body: string;
  scale: [number, number]; // [enter, exit] scale for the image
  /** Where the copy sits relative to the centered image. Reserved for future use. */
  copy?: "bottom" | "top";
  /** Image width as percent of viewport width. Defaults to 88. */
  imgVw?: number;
};

const chapters: Chapter[] = [
  {
    key: "hero",
    slug: "hero-bg",
    kicker: "Causal decisioning · Graph memory · Onboarding",
    title: "A decision platform that\nreasons, verifies, and explains.",
    body: "Every decision is traceable from input to result — through a governed pipeline, not a black box.",
    scale: [1.0, 1.18],
    imgVw: 95,
  },
  {
    key: "model",
    slug: "graph-orb",
    kicker: "Chapter 01",
    title: "Not one model.\nAn operating system for decisions.",
    body: "Causal OS reasons through a versioned causal graph — explicit, inspectable, and built to be argued with.",
    scale: [0.85, 1.08],
    imgVw: 70,
  },
  {
    key: "pipeline",
    slug: "pipeline",
    kicker: "Chapter 02",
    title: "Eight stages.\nEvery input governed.",
    body: "Feature build, constraints, causal scoring, what-if search, consistency, shadow check, proof compile, narration. In that order. Always.",
    scale: [0.8, 1.05],
    imgVw: 55,
  },
  {
    key: "verify",
    slug: "verifiers",
    kicker: "Chapter 03",
    title: "Three independent verifiers.\nNone of them override the engine.",
    body: "Consistency, shadow model, and energy verifier each score the case in their own lane. Disagreements are logged, not hidden.",
    scale: [0.85, 1.08],
    imgVw: 78,
  },
  {
    key: "domains",
    slug: "domains",
    kicker: "Chapter 04",
    title: "Seven governed domains.\nRunning today.",
    body: "Lending, loan approval, supply chain, teen depression risk, diabetes, delivery closure, inventory integrity. Each promoted through onboarding, each tested on held-out data.",
    scale: [0.85, 1.08],
    imgVw: 82,
  },
  {
    key: "loop",
    slug: "loop",
    kicker: "Chapter 05",
    title: "A platform that improves\nwithout losing control.",
    body: "Query, verify, review, observe. Real outcomes come back. Graphs evolve through proposals — always under explicit operator control.",
    scale: [0.85, 1.08],
    imgVw: 80,
  },
  {
    key: "arch",
    slug: "architecture",
    kicker: "Chapter 06",
    title: "One platform.\nOne governed architecture.",
    body: "Runtime, graph memory, onboarding, dataset builder, reviews, evaluation — connected by the same audit trail, the same proof structure.",
    scale: [0.9, 1.1],
    imgVw: 92,
  },
];

const CHAPTER_VH = 100; // each chapter consumes 100vh of scroll
const TOTAL_VH = CHAPTER_VH * chapters.length;
const NAVY_BG = "#070b14";

// Soft radial mask — fades image edges into the page bg so the rectangular
// boundary of the source PNG dissolves entirely.
const RADIAL_MASK =
  "radial-gradient(ellipse 62% 62% at center, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 92%)";

// ─── helpers ────────────────────────────────────────────────────────────────

function buildSrcSet(slug: string, ext: "avif" | "webp"): string {
  return [768, 1280, 2048]
    .map((w) => `/landing/${slug}-${w}.${ext} ${w}w`)
    .join(", ");
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(hi, Math.max(lo, v));
}

// Cubic ease-out
function easeOut(t: number): number {
  return 1 - Math.pow(1 - clamp(t), 3);
}

// Cubic ease-in
function easeIn(t: number): number {
  return Math.pow(clamp(t), 3);
}

// ─── Three.js cosmic dust backdrop ──────────────────────────────────────────

function useCosmicBackdrop(canvasRef: React.RefObject<HTMLCanvasElement | null>) {
  useEffect(() => {
    let alive = true;
    let animId = 0;
    let renderer: unknown;

    (async () => {
      const mod = await import("three");
      const THREE = (mod as unknown as { default?: typeof import("three") }).default ?? mod;
      if (!alive || !canvasRef.current) return;

      const canvas = canvasRef.current;
      const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
      r.setSize(window.innerWidth, window.innerHeight);
      renderer = r;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        60,
        window.innerWidth / window.innerHeight,
        0.1,
        200
      );
      camera.position.z = 7;

      // Sparse dust — teal + amber mix matching brand
      const N = 800;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 32;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 22;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
        const isTeal = Math.random() > 0.4;
        col[i * 3] = isTeal ? 0.23 : 0.96;
        col[i * 3 + 1] = isTeal ? 0.72 : 0.58;
        col[i * 3 + 2] = isTeal ? 0.69 : 0.35;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

      const particles = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          size: 0.035,
          vertexColors: true,
          transparent: true,
          opacity: 0.55,
          sizeAttenuation: true,
        })
      );
      scene.add(particles);

      let mx = 0,
        my = 0,
        scrollPct = 0;
      const onMouse = (e: MouseEvent) => {
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      const onScroll = () => {
        const max = document.body.scrollHeight - window.innerHeight;
        scrollPct = max > 0 ? window.scrollY / max : 0;
      };
      const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        r.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener("mousemove", onMouse);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);

      const clock = new THREE.Clock();
      const loop = () => {
        if (!alive) return;
        animId = requestAnimationFrame(loop);
        const t = clock.getElapsedTime();

        // Slow ambient rotation + subtle parallax from mouse
        particles.rotation.y = t * 0.018 + mx * 0.04;
        particles.rotation.x = my * 0.025;

        // Camera pushes forward as user scrolls — gives the "flight" feeling
        camera.position.z = 7 - scrollPct * 4.5;
        camera.position.x = mx * 0.15;

        r.render(scene, camera);
      };
      loop();

      // cleanup hook stored on the renderer
      const teardown = () => {
        window.removeEventListener("mousemove", onMouse);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onResize);
      };
      (r as unknown as { __teardown?: () => void }).__teardown = teardown;
    })();

    return () => {
      alive = false;
      if (animId) cancelAnimationFrame(animId);
      const teardown = (renderer as { __teardown?: () => void } | undefined)?.__teardown;
      teardown?.();
      (renderer as { dispose?: () => void } | undefined)?.dispose?.();
    };
  }, [canvasRef]);
}

// ─── chapter layer ──────────────────────────────────────────────────────────
//
// Each chapter renders ONE absolute-positioned div containing the image and
// the copy block. The layer's transform + opacity is driven by scroll
// position via CSS custom properties that the timeline updates.

interface LayerProps {
  chapter: Chapter;
  index: number;
  total: number;
}

function ChapterLayer({ chapter, index, total }: LayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const imgVw = chapter.imgVw ?? 88;
  const chapterNum = String(index + 1).padStart(2, "0");
  const totalNum = String(total).padStart(2, "0");
  // Alternating tilt direction per chapter so consecutive chapters fly in
  // from opposite sides — feels like a camera passing between viewpoints.
  const dir = index % 2 === 0 ? 1 : -1;

  return (
    <div
      ref={ref}
      data-chapter-layer={index}
      data-dir={dir}
      style={{
        position: "absolute",
        inset: 0,
        opacity: "var(--ch-opacity, 0)" as unknown as number,
        // 3D fly-in/out: rotateY for camera-like tilt, translateZ for depth push.
        transform:
          "perspective(1400px) translate3d(var(--ch-tx, 0px), var(--ch-ty, 60px), var(--ch-tz, -200px)) rotateY(var(--ch-ry, 0deg)) scale(var(--ch-scale, 0.95))",
        transformOrigin: "center",
        transformStyle: "preserve-3d",
        willChange: "transform, opacity",
        display: "grid",
        gridTemplateRows: "52vh auto",
        alignContent: "center",
        justifyItems: "center",
        gap: "3vh",
        padding: "6vh clamp(1.25rem, 4vw, 3rem) 9vh",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        textAlign: "center",
      }}
    >
      {/* TOP — image, capped at 52vh so it never reaches the text. Ambient pulse. */}
      <div
        style={{
          gridRow: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "52vh",
          animation: "previewImgPulse 6s ease-in-out infinite",
        }}
      >
        <picture
          style={{
            display: "block",
            width: `${imgVw}vw`,
            maxWidth: 1400,
            height: "100%",
            WebkitMaskImage: RADIAL_MASK,
            maskImage: RADIAL_MASK,
          }}
        >
          <source srcSet={buildSrcSet(chapter.slug, "avif")} type="image/avif" />
          <source srcSet={buildSrcSet(chapter.slug, "webp")} type="image/webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/landing/${chapter.slug}-2048.webp`}
            alt=""
            decoding="async"
            loading={index === 0 ? "eager" : "lazy"}
            sizes={`${imgVw}vw`}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
              mixBlendMode: "screen",
              filter:
                "saturate(1.2) contrast(1.08) drop-shadow(0 0 140px rgba(58, 184, 175, 0.28))",
            }}
          />
        </picture>
      </div>

      {/* BOTTOM — text. Always sits below image, never overlaps. Each piece
          reveals independently via --t1/--t2/--t3 progress vars for staggered cinematic feel. */}
      <div
        style={{
          gridRow: 2,
          color: "#e8f2f9",
          maxWidth: 820,
          width: "100%",
          padding: "0 1rem",
        }}
      >
        {/* Chapter index strip with hairlines (reveal first) */}
        <div
          data-text-line="0"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.85rem",
            marginBottom: "1.1rem",
            fontFamily: "ui-monospace, 'Cascadia Code', monospace",
            fontSize: "0.66rem",
            fontWeight: 600,
            letterSpacing: "0.28em",
            textTransform: "uppercase",
            opacity: "var(--t0, 0)" as unknown as number,
            transform: "translateY(var(--t0-ty, 18px))",
            willChange: "transform, opacity",
          }}
        >
          <span
            style={{
              display: "inline-block",
              width: "clamp(2rem, 6vw, 4.5rem)",
              height: 1,
              background: "linear-gradient(90deg, transparent, rgba(58, 184, 175, 0.7))",
            }}
          />
          <span style={{ display: "inline-flex", gap: "0.5rem", alignItems: "baseline" }}>
            <span style={{ color: "#f4faff" }}>{chapterNum}</span>
            <span style={{ color: "rgba(232, 242, 249, 0.32)" }}>/</span>
            <span style={{ color: "rgba(232, 242, 249, 0.55)" }}>{totalNum}</span>
            <span style={{ marginLeft: "0.7rem", color: "rgba(232, 242, 249, 0.58)" }}>
              {chapter.kicker}
            </span>
          </span>
          <span
            style={{
              display: "inline-block",
              width: "clamp(2rem, 6vw, 4.5rem)",
              height: 1,
              background: "linear-gradient(90deg, rgba(58, 184, 175, 0.7), transparent)",
            }}
          />
        </div>
        <h2
          data-text-line="1"
          style={{
            fontFamily: 'var(--font-display), "Crimson Pro", Georgia, serif',
            fontSize: "clamp(1.85rem, 4vw, 3.35rem)",
            lineHeight: 1.06,
            letterSpacing: "-0.035em",
            margin: 0,
            marginBottom: "1rem",
            color: "#f4faff",
            whiteSpace: "pre-line",
            opacity: "var(--t1, 0)" as unknown as number,
            transform: "translateY(var(--t1-ty, 22px))",
            willChange: "transform, opacity",
          }}
        >
          {chapter.title}
        </h2>
        <p
          data-text-line="2"
          style={{
            fontSize: "clamp(0.92rem, 1.15vw, 1.08rem)",
            lineHeight: 1.65,
            color: "rgba(232, 242, 249, 0.76)",
            margin: 0,
            maxWidth: 640,
            marginLeft: "auto",
            marginRight: "auto",
            opacity: "var(--t2, 0)" as unknown as number,
            transform: "translateY(var(--t2-ty, 18px))",
            willChange: "transform, opacity",
          }}
        >
          {chapter.body}
        </p>
      </div>
    </div>
  );
}

// ─── CTA card (renders after the cinematic) ────────────────────────────────

function CTASection({ loggedIn, workspaceHref }: { loggedIn: boolean; workspaceHref: string }) {
  return (
    <section
      style={{
        minHeight: "70vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(3rem, 8vw, 6rem) 1.5rem",
        position: "relative",
        zIndex: 5,
      }}
    >
      <div style={{ maxWidth: 780, margin: "0 auto", textAlign: "center", color: "#e8f2f9" }}>
        <div
          style={{
            fontFamily: "ui-monospace, monospace",
            fontSize: "0.72rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "#3ab8af",
            marginBottom: "1rem",
          }}
        >
          Ready when you are
        </div>
        <h2
          style={{
            fontFamily: 'var(--font-display), "Crimson Pro", Georgia, serif',
            fontSize: "clamp(2rem, 4.5vw, 3.5rem)",
            lineHeight: 1.05,
            letterSpacing: "-0.035em",
            margin: 0,
            marginBottom: "1.25rem",
            color: "#f4faff",
          }}
        >
          Open the runtime. Inspect the graph.
          <br />
          Bring your own domain.
        </h2>
        <p
          style={{
            color: "rgba(232, 242, 249, 0.78)",
            fontSize: "1.05rem",
            lineHeight: 1.65,
            marginBottom: "2.5rem",
          }}
        >
          Use the workspace to run live decisions, review graph logic, prep data,
          and onboard new domains — all in one governed system.
        </p>
        <div style={{ display: "flex", gap: "0.85rem", flexWrap: "wrap", justifyContent: "center" }}>
          <Link
            href={loggedIn ? workspaceHref : "/login"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.55rem",
              padding: "0.95rem 1.85rem",
              borderRadius: 12,
              fontSize: "1rem",
              fontWeight: 600,
              background: "linear-gradient(135deg, #3ab8af, #2a9389)",
              color: "#070b14",
              textDecoration: "none",
              boxShadow: "0 12px 40px -10px rgba(58, 184, 175, 0.55)",
            }}
          >
            {loggedIn ? "Open workspace" : "Sign in"}
            <ArrowRight size={16} />
          </Link>
          <Link
            href={loggedIn ? "/onboarding" : "/login"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.55rem",
              padding: "0.95rem 1.85rem",
              borderRadius: 12,
              fontSize: "1rem",
              fontWeight: 600,
              background: "rgba(232, 242, 249, 0.06)",
              color: "#e8f2f9",
              textDecoration: "none",
              border: "1px solid rgba(232, 242, 249, 0.14)",
            }}
          >
            Start onboarding
          </Link>
        </div>
      </div>
    </section>
  );
}

// ─── nav ───────────────────────────────────────────────────────────────────

function Nav({ loggedIn, workspaceHref }: { loggedIn: boolean; workspaceHref: string }) {
  return (
    <nav
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 200,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "1rem clamp(1.25rem, 4vw, 2.5rem)",
        background:
          "linear-gradient(to bottom, rgba(7, 11, 20, 0.85), rgba(7, 11, 20, 0.0))",
        pointerEvents: "auto",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <BrandLogo size={32} />
        <div style={{ display: "grid", gap: "0.05rem" }}>
          <span style={{ fontWeight: 700, color: "#f4faff", fontSize: "0.9rem", letterSpacing: "-0.01em" }}>
            Causal OS
          </span>
          <span style={{ fontSize: "0.66rem", color: "rgba(232, 242, 249, 0.55)", letterSpacing: "0.12em", textTransform: "uppercase" }}>
            Cinematic preview
          </span>
        </div>
      </div>
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "0.45rem 0.9rem",
            borderRadius: 8,
            fontSize: "0.82rem",
            fontWeight: 600,
            background: "rgba(232, 242, 249, 0.06)",
            color: "#e8f2f9",
            textDecoration: "none",
            border: "1px solid rgba(232, 242, 249, 0.14)",
          }}
        >
          ← Current landing
        </Link>
        <Link
          href={loggedIn ? workspaceHref : "/login"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            padding: "0.45rem 0.95rem",
            borderRadius: 8,
            fontSize: "0.82rem",
            fontWeight: 600,
            background: "linear-gradient(135deg, #3ab8af, #2a9389)",
            color: "#070b14",
            textDecoration: "none",
          }}
        >
          {loggedIn ? "Open workspace" : "Sign in"}
          <ArrowRight size={13} />
        </Link>
      </div>
    </nav>
  );
}

// ─── main ──────────────────────────────────────────────────────────────────

export default function PreviewPage() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  const [loggedIn, setLoggedIn] = useState(false);
  const [workspaceHref, setWorkspaceHref] = useState("/decisions");

  // Lazy session check — doesn't gate anything
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { getSession, primeSession } = await import("@/lib/auth");
        const { homeRouteForSession } = await import("@/lib/routing");
        const session = await getSession({ force: false });
        if (cancelled) return;
        primeSession(session);
        setLoggedIn(Boolean(session));
        setWorkspaceHref(homeRouteForSession(session));
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Three.js cosmic dust
  useCosmicBackdrop(canvasRef);

  // Pinned scroll-driven cinematic timeline
  useEffect(() => {
    const wrap = wrapRef.current;
    const stage = stageRef.current;
    if (!wrap || !stage) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        // Static fallback — show first chapter only
        const first = stage.querySelector<HTMLElement>('[data-chapter-layer="0"]');
        if (first) {
          first.style.setProperty("--ch-opacity", "1");
          first.style.setProperty("--ch-scale", "1");
          first.style.setProperty("--ch-ty", "0px");
        }
        return;
      }

      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      const layers = Array.from(
        stage.querySelectorAll<HTMLElement>("[data-chapter-layer]")
      );

      // Main pinned timeline — covers the whole 800vh wrapper
      const st = ScrollTrigger.create({
        trigger: wrap,
        start: "top top",
        end: () => `+=${TOTAL_VH * window.innerHeight / 100}`,
        pin: stage,
        scrub: 1,
        onUpdate: (self) => {
          const total = self.progress; // 0..1 across all chapters
          const perChapter = 1 / chapters.length;

          // Drive scroll progress bar
          if (progressRef.current) {
            progressRef.current.style.width = `${total * 100}%`;
          }

          // For each chapter, compute its local 0..1 window using a tight
          // cross-fade overlap with adjacent chapters.
          layers.forEach((el, i) => {
            const chapter = chapters[i];
            const start = i * perChapter;

            // Local progress 0..1 within this chapter's scroll window.
            const local = clamp((total - start) / perChapter, 0, 1);

            // HOLD-AND-PASS timing:
            //   0.00 - 0.22 : enter (fly in from depth + tilt)
            //   0.22 - 0.70 : hold (image steady, text fully visible)
            //   0.70 - 1.00 : exit (fly forward + opposite tilt)
            const dir = Number(el.dataset.dir) || 1;
            const enterT = clamp(local / 0.22, 0, 1);          // 0..1 during enter
            const exitT = clamp((local - 0.70) / 0.30, 0, 1);   // 0..1 during exit
            const enterEased = easeOut(enterT);
            const exitEased = easeIn(exitT);

            // Opacity: ramps up during enter, fully 1 during hold, ramps down during exit
            const opacity = enterEased * (1 - exitEased);

            // Scale: grow during enter, settle at 1.0, push past during exit
            const scale =
              chapter.scale[0] + (1 - chapter.scale[0]) * enterEased
              + (chapter.scale[1] - 1) * exitEased;

            // Z-depth: from far back (-420) to centered, then forward (+220) on exit
            const tz = -420 * (1 - enterEased) + 220 * exitEased;

            // Y-translate: down 70px on entry, centered at hold, up -45px on exit
            const ty = 70 * (1 - enterEased) - 45 * exitEased;

            // X-translate: side drift entering (alternating per chapter), opposite on exit
            const tx = 90 * dir * (1 - enterEased) + -70 * dir * exitEased;

            // Y-rotation: subtle camera-like tilt entering and exiting
            const ry = 14 * dir * (1 - enterEased) - 11 * dir * exitEased;

            el.style.setProperty("--ch-opacity", opacity.toFixed(3));
            el.style.setProperty("--ch-scale", scale.toFixed(3));
            el.style.setProperty("--ch-tx", `${tx.toFixed(1)}px`);
            el.style.setProperty("--ch-ty", `${ty.toFixed(1)}px`);
            el.style.setProperty("--ch-tz", `${tz.toFixed(0)}px`);
            el.style.setProperty("--ch-ry", `${ry.toFixed(2)}deg`);

            // Staggered text reveal during the HOLD window: kicker → title → body.
            // textWindow maps local 0.18..0.62 to a 0..1 stagger band.
            const textWindow = clamp((local - 0.18) / 0.44, 0, 1);
            const t0 = easeOut(clamp(textWindow / 0.35, 0, 1));        // kicker
            const t1 = easeOut(clamp((textWindow - 0.18) / 0.45, 0, 1)); // title
            const t2 = easeOut(clamp((textWindow - 0.34) / 0.55, 0, 1)); // body
            const textOpacityFade = 1 - exitEased;

            el.style.setProperty("--t0", (t0 * textOpacityFade).toFixed(3));
            el.style.setProperty("--t0-ty", `${(18 * (1 - t0)).toFixed(1)}px`);
            el.style.setProperty("--t1", (t1 * textOpacityFade).toFixed(3));
            el.style.setProperty("--t1-ty", `${(22 * (1 - t1)).toFixed(1)}px`);
            el.style.setProperty("--t2", (t2 * textOpacityFade).toFixed(3));
            el.style.setProperty("--t2-ty", `${(18 * (1 - t2)).toFixed(1)}px`);
          });
        },
      });

      cleanup = () => {
        st.kill();
        ScrollTrigger.refresh();
      };
    })().catch(() => {
      // If GSAP fails, leave layers at their CSS default (opacity 0) and
      // show the first one for accessibility.
      const first = stage.querySelector<HTMLElement>('[data-chapter-layer="0"]');
      if (first) {
        first.style.setProperty("--ch-opacity", "1");
        first.style.setProperty("--ch-scale", "1");
        first.style.setProperty("--ch-ty", "0px");
      }
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div
      style={{
        background: NAVY_BG,
        color: "#e8f2f9",
        minHeight: "100vh",
        fontFamily:
          '-apple-system, "Inter", "Segoe UI Variable", system-ui, sans-serif',
      }}
    >
      {/* Three.js canvas — fixed full-screen, sits behind everything */}
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          zIndex: 0,
          pointerEvents: "none",
        }}
      />

      {/* Top nav */}
      <Nav loggedIn={loggedIn} workspaceHref={workspaceHref} />

      {/* Scroll progress bar */}
      <div
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          height: 2,
          zIndex: 250,
          background: "linear-gradient(90deg, #3ab8af, #f59558)",
          pointerEvents: "none",
        }}
      >
        <div ref={progressRef} style={{ height: "100%", width: "0%", background: "transparent" }} />
      </div>

      {/* TALL WRAPPER — provides the scroll distance for the pinned cinematic */}
      <div
        ref={wrapRef}
        style={{
          position: "relative",
          height: `${TOTAL_VH}vh`,
          zIndex: 1,
        }}
      >
        {/* PINNED STAGE — fills the viewport during scroll, holds all chapter layers */}
        <div
          ref={stageRef}
          style={{
            position: "relative",
            width: "100%",
            height: "100vh",
            overflow: "hidden",
          }}
        >
          {/* Atmospheric vignette */}
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(ellipse at center, transparent 38%, rgba(0,0,0,0.6) 100%)",
              pointerEvents: "none",
              zIndex: 1,
            }}
          />

          {/* All chapter layers stacked */}
          {chapters.map((ch, i) => (
            <ChapterLayer key={ch.key} chapter={ch} index={i} total={chapters.length} />
          ))}

          {/* Scroll cue (only meaningful on first chapter) */}
          <div
            aria-hidden
            style={{
              position: "absolute",
              bottom: "2.5rem",
              left: "50%",
              transform: "translateX(-50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.4rem",
              color: "rgba(232, 242, 249, 0.55)",
              fontSize: "0.7rem",
              fontFamily: "ui-monospace, monospace",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              animation: "previewScrollCue 2.4s ease-in-out infinite",
              zIndex: 3,
            }}
          >
            <span>Scroll</span>
            <ChevronDown size={16} />
          </div>
        </div>
      </div>

      {/* CTA — appears AFTER the cinematic unpins */}
      <CTASection loggedIn={loggedIn} workspaceHref={workspaceHref} />

      {/* Footer space */}
      <div style={{ height: "10vh" }} />

      {/* Scoped keyframes */}
      <style jsx global>{`
        @keyframes previewScrollCue {
          0%, 100% { transform: translate(-50%, 0); opacity: 0.65; }
          50% { transform: translate(-50%, 8px); opacity: 0.95; }
        }
        @keyframes previewImgPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.015); }
        }
        @media (prefers-reduced-motion: reduce) {
          [data-chapter-layer] { transition: none !important; animation: none !important; }
        }
      `}</style>
    </div>
  );
}

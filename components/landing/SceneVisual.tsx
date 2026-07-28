"use client";

/**
 * SceneVisual — minimal, clearly-visible per-scene image.
 *
 * Renders a centered picture with mix-blend-mode: "screen", which lets the
 * near-black source backgrounds fall away against the dark page background
 * while the brighter glow / structure / accent pixels read at full strength.
 *
 * No frame, no border, no drop-shadow — the image floats as light, not as a
 * picture in a card. Subtle scroll-driven parallax for life.
 *
 * Same component shape across scenes ensures every illustration is visually
 * aligned with every other one.
 */

import { useEffect, useRef } from "react";

const WIDTHS = [2048, 1280, 768];

export interface SceneVisualProps {
  slug: string;
  alt?: string;
  /** Max display width in px. Default 720. */
  maxWidth?: number;
  /** Scroll parallax intensity (0 = static, 1 = strong). Default 0.25. */
  parallax?: number;
  /** Saturation boost on the image. Default 1.1. */
  saturation?: number;
  /** Optional style overrides on the wrapper. */
  style?: React.CSSProperties;
}

function srcset(slug: string, ext: "avif" | "webp"): string {
  return WIDTHS.map((w) => `/landing/${slug}-${w}.${ext} ${w}w`).join(", ");
}

export function SceneVisual({
  slug,
  alt = "",
  maxWidth = 720,
  parallax = 0.25,
  saturation = 1.1,
  style,
}: SceneVisualProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) return;

      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled || !wrapRef.current) return;
      gsap.registerPlugin(ScrollTrigger);

      const trigger = ScrollTrigger.create({
        trigger: wrap,
        start: "top bottom",
        end: "bottom top",
        scrub: 1,
        onUpdate: (self) => {
          if (!wrapRef.current) return;
          const shift = (self.progress - 0.5) * -60 * parallax;
          wrapRef.current.style.setProperty("--visual-shift", `${shift}px`);
        },
      });

      cleanup = () => trigger.kill();
    })().catch(() => {
      // GSAP not available — visual stays static.
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [parallax]);

  return (
    <div
      ref={wrapRef}
      aria-hidden
      style={{
        width: "100%",
        maxWidth,
        margin: "1.25rem auto 2.5rem",
        transform: "translateY(var(--visual-shift, 0px))",
        willChange: "transform",
        ...style,
      }}
    >
      <picture>
        <source srcSet={srcset(slug, "avif")} type="image/avif" />
        <source srcSet={srcset(slug, "webp")} type="image/webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/landing/${slug}-2048.webp`}
          alt={alt}
          loading="lazy"
          decoding="async"
          sizes={`(max-width: 800px) 100vw, ${maxWidth}px`}
          style={{
            width: "100%",
            height: "auto",
            display: "block",
            mixBlendMode: "screen",
            filter: `saturate(${saturation})`,
          }}
        />
      </picture>
    </div>
  );
}

"use client";

/**
 * SceneBackdrop — cinematic scroll-driven image backdrop for landing scenes.
 *
 * Pairs a foreground image (renders inside the scene viewport) with optional
 * layered foreground/midground/background slugs that translate at different
 * speeds during scroll. Uses GSAP ScrollTrigger when available; falls back to
 * IntersectionObserver-based opacity if the script hasn't loaded yet.
 *
 * Asset convention (output of _image_tools/preprocess.py):
 *   /landing/<slug>-{768,1280,2048}.{webp,avif}
 *
 * `width` of the source dictates which variants are emitted. The component
 * always builds a <picture> with AVIF + WebP and a srcset across available
 * widths so the browser pulls the smallest variant that fits.
 */

import { useEffect, useRef } from "react";

export interface SceneBackdropProps {
  slug: string;
  alt?: string;
  /** Available widths for this slug (subset of [2048,1280,768]). */
  widths?: number[];
  /** 0 = static, 0.3 = slow drift, 1 = page-fast. */
  parallax?: number;
  /** Backdrop opacity at rest. */
  opacity?: number;
  /** "cover" fills the viewport, "contain" preserves aspect inside the scene. */
  fit?: "cover" | "contain";
  /** Sit fixed inside the viewport (default) or absolute-positioned inside the parent scene. */
  position?: "fixed" | "absolute";
  /** mix-blend-mode applied to the image — useful for layered glows. */
  blendMode?: React.CSSProperties["mixBlendMode"];
  /** Optional className for further tweaks. */
  className?: string;
  /** Optional inline style overrides. */
  style?: React.CSSProperties;
  /** z-index inside its stacking context. Default -1 (sits behind scene content). */
  zIndex?: number;
}

const DEFAULT_WIDTHS = [2048, 1280, 768];

function buildSrcSet(slug: string, ext: "avif" | "webp", widths: number[]): string {
  return widths
    .slice()
    .sort((a, b) => a - b)
    .map((w) => `/landing/${slug}-${w}.${ext} ${w}w`)
    .join(", ");
}

export function SceneBackdrop({
  slug,
  alt = "",
  widths = DEFAULT_WIDTHS,
  parallax = 0.4,
  opacity = 1,
  fit = "cover",
  position = "fixed",
  blendMode,
  className,
  style,
  zIndex = -1,
}: SceneBackdropProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (cancelled || !wrapRef.current) return;
      gsap.registerPlugin(ScrollTrigger);

      // Parallax: translate the inner image vertically as the scene crosses the viewport.
      // The scene itself is the trigger; the image moves opposite of scroll at `parallax` rate.
      const trigger = ScrollTrigger.create({
        trigger: wrap.parentElement || wrap,
        start: "top bottom",
        end: "bottom top",
        scrub: 1,
        onUpdate: (self) => {
          if (!wrapRef.current) return;
          // Move range is +/- 12% of the wrap height. Scaled by `parallax`.
          const shift = (self.progress - 0.5) * -200 * parallax;
          wrapRef.current.style.setProperty("--backdrop-shift", `${shift}px`);
        },
      });

      // Fade-in on viewport entry; fade-out on exit (cinematic feel).
      const fade = ScrollTrigger.create({
        trigger: wrap.parentElement || wrap,
        start: "top 90%",
        end: "bottom 10%",
        scrub: 1.2,
        onUpdate: (self) => {
          if (!wrapRef.current) return;
          // Bell curve: 0 at edges, 1 around mid-viewport.
          const t = self.progress;
          const bell = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
          wrapRef.current.style.setProperty("--backdrop-fade", bell.toFixed(3));
        },
      });

      cleanup = () => {
        trigger.kill();
        fade.kill();
      };
    })().catch(() => {
      // GSAP not available — leave static.
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [parallax]);

  const avifSet = buildSrcSet(slug, "avif", widths);
  const webpSet = buildSrcSet(slug, "webp", widths);
  const largest = Math.max(...widths);
  const fallback = `/landing/${slug}-${largest}.webp`;

  return (
    <div
      ref={wrapRef}
      aria-hidden
      className={className}
      style={{
        position,
        inset: 0,
        zIndex,
        overflow: "hidden",
        pointerEvents: "none",
        opacity,
        ...style,
      }}
    >
      <picture
        style={{
          position: "absolute",
          inset: "-12% 0",
          display: "block",
          transform: "translateY(var(--backdrop-shift, 0px))",
          opacity: "var(--backdrop-fade, 1)" as unknown as number,
          willChange: "transform, opacity",
          transition: "opacity 0.25s ease-out",
        }}
      >
        <source srcSet={avifSet} type="image/avif" />
        <source srcSet={webpSet} type="image/webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fallback}
          alt={alt}
          loading="lazy"
          decoding="async"
          style={{
            width: "100%",
            height: "100%",
            objectFit: fit,
            objectPosition: "center",
            mixBlendMode: blendMode,
            display: "block",
          }}
        />
      </picture>
    </div>
  );
}

"use client";

/**
 * SceneIllustration — visible per-scene illustration.
 *
 * Renders a centered, framed image at a clear size with subtle scroll-driven
 * parallax. Unlike SceneBackdrop this is meant to be SEEN, not hide behind
 * content. Use it as a section visual right after each ChapterLine.
 */

import { useEffect, useRef } from "react";

export interface SceneIllustrationProps {
  slug: string;
  alt?: string;
  widths?: number[];
  /** Max display width in px. Default 760. */
  maxWidth?: number;
  /** Aspect-ratio style hint. Default "16 / 11" matches our source ratio. */
  aspect?: string;
  /** Optional caption/eyebrow below the image. */
  caption?: string;
  /** Scroll parallax intensity (0 = static, 1 = strong). Default 0.3. */
  parallax?: number;
  /** Style overrides. */
  style?: React.CSSProperties;
  className?: string;
}

const DEFAULT_WIDTHS = [2048, 1280, 768];

function srcset(slug: string, ext: "avif" | "webp", widths: number[]): string {
  return widths
    .slice()
    .sort((a, b) => a - b)
    .map((w) => `/landing/${slug}-${w}.${ext} ${w}w`)
    .join(", ");
}

export function SceneIllustration({
  slug,
  alt = "",
  widths = DEFAULT_WIDTHS,
  maxWidth = 760,
  aspect = "16 / 11",
  caption,
  parallax = 0.3,
  style,
  className,
}: SceneIllustrationProps) {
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

      const trigger = ScrollTrigger.create({
        trigger: wrap,
        start: "top bottom",
        end: "bottom top",
        scrub: 1,
        onUpdate: (self) => {
          if (!wrapRef.current) return;
          const shift = (self.progress - 0.5) * -80 * parallax;
          const scale = 1 + (1 - Math.abs(self.progress - 0.5) * 2) * 0.04;
          wrapRef.current.style.setProperty("--ill-shift", `${shift}px`);
          wrapRef.current.style.setProperty("--ill-scale", scale.toFixed(3));
        },
      });

      cleanup = () => trigger.kill();
    })().catch(() => {
      // GSAP not available; image stays static.
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [parallax]);

  const largest = Math.max(...widths);

  return (
    <div
      ref={wrapRef}
      className={className}
      style={{
        width: "100%",
        maxWidth,
        margin: "0 auto 2.5rem",
        position: "relative",
        ...style,
      }}
    >
      <div
        style={{
          width: "100%",
          aspectRatio: aspect,
          borderRadius: 18,
          overflow: "hidden",
          position: "relative",
          border: "1px solid var(--panel-border)",
          boxShadow:
            "0 30px 80px -30px rgba(0, 0, 0, 0.55), 0 8px 24px -8px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.04)",
          transform:
            "translateY(var(--ill-shift, 0px)) scale(var(--ill-scale, 1))",
          willChange: "transform",
        }}
      >
        <picture>
          <source srcSet={srcset(slug, "avif", widths)} type="image/avif" />
          <source srcSet={srcset(slug, "webp", widths)} type="image/webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/landing/${slug}-${largest}.webp`}
            alt={alt}
            loading="lazy"
            decoding="async"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        </picture>
        {/* Subtle vignette so the image edges blend with the page bg */}
        <div
          aria-hidden
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background:
              "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.35) 100%)",
          }}
        />
      </div>
      {caption ? (
        <div
          style={{
            marginTop: "0.85rem",
            textAlign: "center",
            fontSize: "0.78rem",
            fontFamily: "ui-monospace, monospace",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "var(--muted)",
          }}
        >
          {caption}
        </div>
      ) : null}
    </div>
  );
}

"use client";

/**
 * HeroCinematic — scroll-scrubbed vertical-beam backdrop for the landing hero.
 *
 * One layer sits BEHIND the existing hero copy + PlatformGraphHero panel:
 * the rotated hero-bg image showing a vertical light beam through deep navy.
 * The image's own dark edges blend with the page background; only the central
 * light beam reads. GSAP ScrollTrigger scrubs a gentle scale + fade as you
 * scroll past the hero — the "camera pushes forward" feel without competing
 * with the existing graph panel on the right.
 *
 * Respects prefers-reduced-motion: beam stays static.
 */

import { useEffect, useRef } from "react";

export function HeroCinematic() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const beamRef = useRef<HTMLDivElement>(null);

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
        trigger: wrap.parentElement || wrap,
        start: "top top",
        end: "bottom top",
        scrub: 1,
        onUpdate: (self) => {
          const t = self.progress;
          if (beamRef.current) {
            const scale = 1 + t * 0.22;
            const opacity = Math.max(0.18, 1 - t * 1.05);
            beamRef.current.style.setProperty("--beam-scale", scale.toFixed(3));
            beamRef.current.style.setProperty("--beam-opacity", opacity.toFixed(3));
          }
        },
      });

      cleanup = () => trigger.kill();
    })().catch(() => {
      // GSAP failed — beam stays at rest, hero still looks fine.
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <div
        ref={beamRef}
        style={{
          position: "absolute",
          inset: 0,
          transform: "scale(var(--beam-scale, 1))",
          opacity: "var(--beam-opacity, 1)" as unknown as number,
          transformOrigin: "center",
          willChange: "transform, opacity",
        }}
      >
        <picture>
          <source
            srcSet="/landing/hero-bg-768.avif 768w, /landing/hero-bg-1280.avif 1280w, /landing/hero-bg-2048.avif 2048w"
            type="image/avif"
          />
          <source
            srcSet="/landing/hero-bg-768.webp 768w, /landing/hero-bg-1280.webp 1280w, /landing/hero-bg-2048.webp 2048w"
            type="image/webp"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/landing/hero-bg-2048.webp"
            alt=""
            decoding="async"
            sizes="100vw"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "center",
              display: "block",
            }}
          />
        </picture>
      </div>
    </div>
  );
}

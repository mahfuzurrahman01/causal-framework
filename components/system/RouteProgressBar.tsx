"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { API_PENDING_EVENT, getPendingRequestCount } from "@/lib/requestProgress";

const PROGRESS_TICK_MS = 140;
const COMPLETE_HIDE_MS = 160;
const IDLE_COMPLETE_MS = 70;
const NAV_COMMIT_TIMEOUT_MS = 1800;
const MIN_VISIBLE_MS = 120;
const ROUTE_READY_EVENT = "causalos:route-ready";

function normalizeUrl(input: string | URL | null | undefined) {
  if (!input) return null;
  try {
    return new URL(String(input), window.location.href);
  } catch {
    return null;
  }
}

export function RouteProgressBar() {
  const pathname = usePathname();
  useSearchParams();
  const [active, setActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const settleTimerRef = useRef<number | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const navigationStartedAtRef = useRef(0);
  const routeCommittedRef = useRef(false);
  const inflightRequestsRef = useRef(0);
  const baselinePendingRef = useRef(0);
  const activeRef = useRef(false);
  const pendingPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const clearTimers = () => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  };

  const start = (targetPathname?: string | null) => {
    if (typeof window === "undefined") return;
    if (activeRef.current) return;
    clearTimers();
    navigationStartedAtRef.current = Date.now();
    routeCommittedRef.current = false;
    pendingPathnameRef.current = targetPathname ?? null;
    baselinePendingRef.current = getPendingRequestCount();
    inflightRequestsRef.current = 0;
    setActive(true);
    setProgress(12);
    tickTimerRef.current = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 88) return current;
        const remaining = 90 - current;
        return Math.min(88, current + Math.max(4, remaining * 0.18));
      });
    }, PROGRESS_TICK_MS);

    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (activeRef.current && !routeCommittedRef.current && inflightRequestsRef.current === 0) {
        complete();
      }
    }, NAV_COMMIT_TIMEOUT_MS);
  };

  const complete = () => {
    if (typeof window === "undefined") return;
    const elapsed = Date.now() - navigationStartedAtRef.current;
    if (elapsed < MIN_VISIBLE_MS) {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        complete();
      }, MIN_VISIBLE_MS - elapsed);
      return;
    }
    clearTimers();
    setProgress(100);
    settleTimerRef.current = window.setTimeout(() => {
      setActive(false);
      setProgress(0);
      settleTimerRef.current = null;
    }, COMPLETE_HIDE_MS);
  };

  const completeSoon = () => {
    if (!activeRef.current) return;
    if (!routeCommittedRef.current) return;
    if (inflightRequestsRef.current > 0) return;
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      if (activeRef.current && routeCommittedRef.current && inflightRequestsRef.current === 0) {
        complete();
      }
    }, IDLE_COMPLETE_MS);
  };

  useEffect(() => {
    if (!active) return;
    if (pendingPathnameRef.current && pendingPathnameRef.current !== pathname) return;
    routeCommittedRef.current = true;
    pendingPathnameRef.current = null;
    completeSoon();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, active]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const originalPushState = window.history.pushState.bind(window.history);
    const originalReplaceState = window.history.replaceState.bind(window.history);

    const handleApiPending = (event: Event) => {
      const custom = event as CustomEvent<number>;
      const totalPending = Math.max(0, Number(custom.detail ?? 0));
      inflightRequestsRef.current = Math.max(0, totalPending - baselinePendingRef.current);
      if (inflightRequestsRef.current === 0) {
        completeSoon();
      } else if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };

    const handleRouteReady = () => {
      if (!activeRef.current) return;
      if (!routeCommittedRef.current) return;
      complete();
    };

    const maybeStartForUrl = (target: string | URL | null | undefined) => {
      const nextUrl = normalizeUrl(target);
      if (!nextUrl) return;
      const currentUrl = new URL(window.location.href);
      if (nextUrl.origin !== currentUrl.origin) return;
      if (nextUrl.pathname === currentUrl.pathname) return;
      start(nextUrl.pathname);
    };

    window.history.pushState = function pushState(data, unused, url) {
      maybeStartForUrl(url);
      return originalPushState(data, unused, url);
    };

    window.history.replaceState = function replaceState(data, unused, url) {
      maybeStartForUrl(url);
      return originalReplaceState(data, unused, url);
    };

    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      maybeStartForUrl(anchor.href);
    };

    const handlePopState = () => start(window.location.pathname);

    document.addEventListener("click", handleClick, true);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener(API_PENDING_EVENT, handleApiPending as EventListener);
    window.addEventListener(ROUTE_READY_EVENT, handleRouteReady as EventListener);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener(API_PENDING_EVENT, handleApiPending as EventListener);
      window.removeEventListener(ROUTE_READY_EVENT, handleRouteReady as EventListener);
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div
      aria-hidden="true"
      className={`route-progress${active ? " active" : ""}`}
      style={{ transform: `scaleX(${progress / 100})` }}
    />
  );
}

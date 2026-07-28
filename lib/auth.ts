import type { AuthSessionResponse } from "./types";
import { beginTrackedRequest, endTrackedRequest } from "./requestProgress";

type SessionRequestOptions = {
  force?: boolean;
  trackProgress?: boolean;
};

function resolveApiBase(): string {
  if (typeof window !== "undefined") {
    const browserHost = window.location.hostname;
    const envBase = process.env.NEXT_PUBLIC_API_URL;
    if (envBase) {
      try {
        const parsed = new URL(envBase);
        if (isLoopbackHost(parsed.hostname) && isLoopbackHost(browserHost)) {
          parsed.hostname = browserHost;
          return parsed.toString().replace(/\/$/, "");
        }
        return envBase;
      } catch {
        return envBase;
      }
    }
    return `${window.location.protocol}//${browserHost}:8000`;
  }
  return process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

const BASE = resolveApiBase();
const NGROK_SKIP_WARNING_HEADER = "ngrok-skip-browser-warning";

let cachedSession: AuthSessionResponse | null | undefined;
let refreshPromise: Promise<boolean> | null = null;

function shouldBypassNgrokWarning(baseUrl: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    return hostname.endsWith(".ngrok-free.dev") || hostname.endsWith(".ngrok.app") || hostname.endsWith(".ngrok.dev");
  } catch {
    return false;
  }
}

function buildAuthHeaders(): Headers {
  const headers = new Headers();
  if (shouldBypassNgrokWarning(BASE)) {
    headers.set(NGROK_SKIP_WARNING_HEADER, "1");
  }
  return headers;
}

async function refreshSession(trackProgress = true): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }
  if (trackProgress) beginTrackedRequest();
  refreshPromise = fetch(`${BASE}/v1/auth/refresh`, {
    method: "POST",
    headers: buildAuthHeaders(),
    credentials: "include",
    cache: "no-store",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
      if (trackProgress) endTrackedRequest();
    });
  return refreshPromise;
}

export async function getSession(options?: SessionRequestOptions): Promise<AuthSessionResponse | null> {
  if (!options?.force && cachedSession !== undefined) {
    return cachedSession;
  }

  const trackProgress = options?.trackProgress ?? true;
  if (trackProgress) beginTrackedRequest();
  try {
    let response = await fetch(`${BASE}/v1/auth/session`, {
      method: "GET",
      headers: buildAuthHeaders(),
      credentials: "include",
      cache: "no-store",
    });
    if (response.status === 401) {
      const refreshed = await refreshSession(trackProgress);
      if (refreshed) {
        response = await fetch(`${BASE}/v1/auth/session`, {
          method: "GET",
          headers: buildAuthHeaders(),
          credentials: "include",
          cache: "no-store",
        });
      }
    }
    if (!response.ok) {
      cachedSession = null;
      return null;
    }
    cachedSession = (await response.json()) as AuthSessionResponse;
    return cachedSession;
  } finally {
    if (trackProgress) endTrackedRequest();
  }
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getSession()) !== null;
}

export function primeSession(session: AuthSessionResponse | null): void {
  cachedSession = session;
}

export function clearSession(): void {
  cachedSession = null;
}

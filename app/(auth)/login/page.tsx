"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Database, Eye, EyeOff, GitBranch, Shield } from "lucide-react";

import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { api } from "@/lib/api";
import { primeSession } from "@/lib/auth";
import { homeRouteForSession } from "@/lib/routing";

const brandFeatures = [
  {
    icon: Database,
    label: "Raw data to runtime",
    sub: "Build governed domains from CSVs, SQL dumps, SQLite files, or live databases.",
  },
  {
    icon: GitBranch,
    label: "Causal governance",
    sub: "Inspect graphs, review proposals, and query observational, interventional, and counterfactual paths.",
  },
  {
    icon: Shield,
    label: "Verifier-backed memory",
    sub: "Cross-check decisions and preserve review, outcome, graph, and audit history.",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canBootstrap, setCanBootstrap] = useState(false);

  useEffect(() => {
    void api.auth.bootstrapStatus().then((status) => setCanBootstrap(status.can_bootstrap)).catch(() => undefined);
  }, []);

  async function onSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await api.auth.login(email.trim(), password);
      primeSession(result);
      router.push(homeRouteForSession(result));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">

      {/* ── Brand panel (left) ─────────────────────────────────────────────── */}
      <div className="login-brand">
        <div className="login-brand-lockup" aria-label="Causal OS" role="img">
          <img
            src="/causal-os-light.svg"
            alt=""
            aria-hidden="true"
            className="login-brand-lockup-image login-brand-lockup-light"
          />
          <img
            src="/causal-os-dark.svg"
            alt=""
            aria-hidden="true"
            className="login-brand-lockup-image login-brand-lockup-dark"
          />
        </div>

        <div className="login-brand-body">
          <div className="page-kicker" style={{ marginBottom: "0.9rem", color: "var(--accent)" }}>
            Governed Causal Decision Platform
          </div>
          <h1 className="login-brand-headline">
            Turn enterprise data into<br />
            <span style={{ color: "var(--accent)" }}>explainable decisions.</span>
          </h1>
          <p className="login-brand-desc">
            Build domains from operational data, run causal decision workflows, inspect
            counterfactuals and graph proposals, and keep every decision reviewable,
            verifiable, and audit-ready.
          </p>

          <div style={{ display: "grid", gap: "0.85rem", marginTop: "0.5rem" }}>
            {brandFeatures.map(({ icon: Icon, label, sub }) => (
              <div key={label} style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
                <div className="login-feature-icon">
                  <Icon size={14} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", lineHeight: 1.3, marginBottom: "0.15rem" }}>
                    {label}
                  </div>
                  <div style={{ color: "var(--text-secondary)", fontSize: "0.81rem", lineHeight: 1.5 }}>
                    {sub}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ color: "var(--muted)", fontSize: "0.75rem", letterSpacing: "0.01em" }}>
          Causal Reasoning OS · Enterprise Edition
        </div>
      </div>

      {/* ── Form panel (right) ─────────────────────────────────────────────── */}
      <div className="login-form-panel">
        <div className="login-form-toggle">
          <ThemeToggle />
        </div>

        <div className="login-form-inner">
          <div className="login-mobile-lockup" aria-label="Causal OS" role="img">
            <img
              src="/causal-os-light.svg"
              alt=""
              aria-hidden="true"
              className="login-mobile-lockup-image login-mobile-lockup-light"
            />
            <img
              src="/causal-os-dark.svg"
              alt=""
              aria-hidden="true"
              className="login-mobile-lockup-image login-mobile-lockup-dark"
            />
          </div>

          <div style={{ marginBottom: "2rem" }}>
            <div className="page-kicker" style={{ marginBottom: "0.5rem" }}>Secure operator access</div>
            <h2 className="login-form-title">Sign in</h2>
            <p style={{ margin: "0.35rem 0 0", color: "var(--text-secondary)", fontSize: "0.88rem", lineHeight: 1.6 }}>
              Use your operator credentials to enter the workspace.
            </p>
            {canBootstrap ? (
              <p style={{ margin: "0.75rem 0 0", color: "var(--muted)", fontSize: "0.82rem" }}>
                No workspace admin exists yet.{" "}
                <a href="/register" style={{ color: "var(--accent)" }}>Create the first admin account</a>.
              </p>
            ) : null}
          </div>

          <form onSubmit={onSubmit} style={{ display: "grid", gap: "1.15rem" }}>
            <div className="field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                value={email}
                autoComplete="email"
                placeholder="operator@company.com"
                onChange={(e) => setEmail(e.target.value)}
                style={{ padding: "0.72rem 0.9rem", fontSize: "0.92rem" }}
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div style={{ position: "relative" }}>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ padding: "0.72rem 2.75rem 0.72rem 0.9rem", fontSize: "0.92rem" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                  style={{
                    position: "absolute",
                    right: "0.75rem",
                    top: "50%",
                    transform: "translateY(-50%)",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0,
                    border: "none",
                    background: "transparent",
                    color: "var(--muted)",
                    cursor: "pointer",
                    lineHeight: 1,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="form-error">{error}</div>
            ) : null}

            <button
              className="btn"
              disabled={loading || !email.trim() || !password}
              type="submit"
              style={{ padding: "0.72rem 1.25rem", justifyContent: "center", marginTop: "0.25rem" }}
            >
              {loading ? "Signing in…" : "Sign In"}
              {!loading && <ArrowRight size={14} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

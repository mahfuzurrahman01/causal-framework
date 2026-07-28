"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { api } from "@/lib/api";
import { primeSession } from "@/lib/auth";
import { homeRouteForSession } from "@/lib/routing";

export default function BootstrapAdminPage() {
  const router = useRouter();
  const [tenantName, setTenantName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api.auth.bootstrapStatus()
      .then((status) => setAllowed(status.can_bootstrap))
      .catch(() => setAllowed(false));
  }, []);

  async function onSubmit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await api.auth.bootstrapAdmin({
        tenant_name: tenantName,
        email,
        password,
      });
      primeSession(result);
      router.push(homeRouteForSession(result));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bootstrap failed");
    } finally {
      setLoading(false);
    }
  }

  if (allowed === false) {
    return (
      <main className="loading-shell">
        <div className="panel loading-card" style={{ maxWidth: 560, display: "grid", gap: "0.75rem" }}>
          <strong>Initial admin setup is not available.</strong>
          <span>An account already exists for this deployment. Sign in or ask an admin to create your account.</span>
          <Link className="btn secondary" href="/login">Back to Login</Link>
        </div>
      </main>
    );
  }

  return (
    <div className="login-shell">
      <div className="login-brand">
        <div className="login-brand-body">
          <div className="page-kicker" style={{ marginBottom: "0.9rem", color: "var(--accent)" }}>
            Bootstrap Workspace
          </div>
          <h1 className="login-brand-headline">Create the first admin account.</h1>
          <p className="login-brand-desc">
            This path is only available before any users exist. After bootstrap, account creation should happen through an authenticated admin flow.
          </p>
        </div>
      </div>

      <div className="login-form-panel">
        <div className="login-form-inner">
          <div style={{ marginBottom: "2rem" }}>
            <div className="page-kicker" style={{ marginBottom: "0.5rem" }}>Initial setup</div>
            <h2 className="login-form-title">Create workspace admin</h2>
          </div>

          <form onSubmit={onSubmit} style={{ display: "grid", gap: "1.15rem" }}>
            <div className="field">
              <label htmlFor="tenant_name">Workspace name</label>
              <input id="tenant_name" value={tenantName} onChange={(e) => setTenantName(e.target.value)} placeholder="Acme Risk Ops" />
            </div>
            <div className="field">
              <label htmlFor="email">Admin email</label>
              <input id="email" type="email" value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="confirm_password">Confirm password</label>
              <input id="confirm_password" type="password" value={confirmPassword} autoComplete="new-password" onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>
            {error ? <div className="form-error">{error}</div> : null}
            <button className="btn" disabled={loading} type="submit" style={{ justifyContent: "center" }}>
              {loading ? "Creating…" : "Create Admin"}
              {!loading && <ArrowRight size={14} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

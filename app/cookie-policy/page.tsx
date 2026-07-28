export default function CookiePolicyPage() {
  return (
    <main className="page-shell" style={{ maxWidth: "960px", margin: "0 auto", padding: "1.25rem" }}>
      <section className="page-header panel">
        <div>
          <div className="page-kicker">Trust & Privacy</div>
          <h1 className="page-title">Cookie Policy</h1>
          <p className="page-description">
            Causal Reasoning OS uses a minimal cookie set to maintain authentication, protect forms, and preserve
            workspace context across the platform.
          </p>
        </div>
      </section>

      <section className="panel" style={{ padding: "1.25rem", display: "grid", gap: "1rem" }}>
        <div>
          <h2 className="section-title">Essential cookies</h2>
          <p className="page-description">
            Essential cookies are required to keep your session secure, support CSRF protection, and remember active
            workspace or tenant context while you use the application.
          </p>
        </div>

        <div>
          <h2 className="section-title">Optional analytics</h2>
          <p className="page-description">
            Optional analytics help us understand anonymous platform usage patterns so we can improve navigation,
            performance, and stability. Analytics cookies are not required for core decisioning workflows.
          </p>
        </div>

        <div>
          <h2 className="section-title">What cookies do not store</h2>
          <p className="page-description">
            Database queries, reports, decision payloads, and credentials are not stored in cookies. Sensitive data is
            handled through authenticated application requests and encrypted transport.
          </p>
        </div>
      </section>
    </main>
  );
}

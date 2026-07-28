"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, CheckCircle2, RefreshCw, ShieldPlus, Users } from "lucide-react";

import { api } from "@/lib/api";
import type { PlatformTenantSummary } from "@/lib/types";

const MIN_PASSWORD_LENGTH = 8;

type AdminDraft = {
  email: string;
  password: string;
};

function isLegacyBackfillTenant(tenant: PlatformTenantSummary): boolean {
  return /^Tenant [0-9a-f]{8}$/i.test(tenant.name) && /^tenant-[0-9a-f]{8}$/i.test(tenant.slug);
}

function adminStatus(tenant: PlatformTenantSummary): { label: string; className: string } {
  if (tenant.user_count > 0) {
    return { label: "Admin Provisioned", className: "approve" };
  }
  return { label: "Needs Admin", className: "pending" };
}

export default function PlatformTenantsPage() {
  const [tenants, setTenants] = useState<PlatformTenantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tenantName, setTenantName] = useState("");
  const [creatingTenant, setCreatingTenant] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [adminDrafts, setAdminDrafts] = useState<Record<string, AdminDraft>>({});
  const [creatingAdminFor, setCreatingAdminFor] = useState<string | null>(null);

  async function loadTenants() {
    setLoading(true);
    setError(null);
    try {
      const response = await api.platform.listTenants();
      setTenants(response.items);
      setSelectedTenantId((current) => {
        if (current && response.items.some((tenant) => tenant.id === current)) {
          return current;
        }
        const nextEmpty = response.items.find((tenant) => tenant.user_count === 0);
        return nextEmpty?.id ?? response.items[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tenants");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTenants();
  }, []);

  async function handleCreateTenant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenantName.trim()) return;
    setCreatingTenant(true);
    try {
      const response = await api.platform.createTenant({ name: tenantName.trim() });
      setTenantName("");
      setTenants((prev) => [response.tenant, ...prev]);
      setSelectedTenantId(response.tenant.id);
      toast.success("Tenant created", {
        description: `"${response.tenant.name}" is ready for tenant-admin provisioning.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create tenant";
      setError(message);
      toast.error("Tenant create failed", { description: message });
    } finally {
      setCreatingTenant(false);
    }
  }

  async function handleCreateAdmin(tenantId: string, event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = adminDrafts[tenantId];
    if (!draft?.email?.trim() || draft.password.length < MIN_PASSWORD_LENGTH) {
      setError(`Tenant admin password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setCreatingAdminFor(tenantId);
    try {
      const result = await api.platform.createTenantAdmin(tenantId, {
        email: draft.email.trim(),
        password: draft.password,
      });
      setAdminDrafts((prev) => ({ ...prev, [tenantId]: { email: "", password: "" } }));
      setTenants((prev) =>
        prev.map((tenant) =>
          tenant.id === tenantId ? { ...tenant, user_count: tenant.user_count + 1 } : tenant,
        ),
      );
      toast.success("Tenant admin created", {
        description: `${result.email} can now log in and manage this tenant.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create tenant admin";
      setError(message);
      toast.error("Tenant admin create failed", { description: message });
    } finally {
      setCreatingAdminFor(null);
    }
  }

  const selectedTenant = useMemo(
    () => tenants.find((tenant) => tenant.id === selectedTenantId) ?? null,
    [selectedTenantId, tenants],
  );
  const selectedDraft = selectedTenant ? adminDrafts[selectedTenant.id] ?? { email: "", password: "" } : null;

  const totalUsers = useMemo(
    () => tenants.reduce((sum, tenant) => sum + tenant.user_count, 0),
    [tenants],
  );
  const emptyTenants = useMemo(
    () => tenants.filter((tenant) => tenant.user_count === 0).length,
    [tenants],
  );
  const legacyTenants = useMemo(
    () => tenants.filter((tenant) => isLegacyBackfillTenant(tenant)).length,
    [tenants],
  );

  return (
    <div className="page-shell">
      <div className="metrics-grid">
        <div className="metric-card accent">
          <span>Total tenants</span>
          <strong>{tenants.length}</strong>
        </div>
        <div className="metric-card">
          <span>Tenant users</span>
          <strong>{totalUsers}</strong>
        </div>
        <div className={`metric-card ${emptyTenants > 0 ? "warning" : "success"}`}>
          <span>Awaiting admin</span>
          <strong>{emptyTenants}</strong>
        </div>
        <div className={`metric-card ${legacyTenants > 0 ? "warning" : ""}`}>
          <span>Legacy labels</span>
          <strong>{legacyTenants}</strong>
        </div>
      </div>

      <div className="platform-admin-grid">
        <section className="panel platform-admin-card">
          <div className="platform-card-head">
            <div>
              <div className="page-kicker">Provisioning</div>
              <h2 className="page-title platform-card-title">Create tenant</h2>
              <p className="page-description" style={{ marginTop: "0.35rem", marginBottom: 0 }}>
                Create the tenant container. Tenant-admin provisioning happens after, on the right.
              </p>
            </div>
            <button
              className="btn secondary sm"
              type="button"
              onClick={() => void loadTenants()}
              disabled={loading}
              title="Refresh tenant list"
            >
              <RefreshCw size={13} className={loading ? "spin" : undefined} />
              Refresh
            </button>
          </div>

          <form onSubmit={handleCreateTenant} className="platform-create-form">
            <div className="field">
              <label htmlFor="platform-tenant-name">Tenant name</label>
              <input
                id="platform-tenant-name"
                value={tenantName}
                onChange={(event) => setTenantName(event.target.value)}
                placeholder="New customer tenant name"
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button className="btn" type="submit" disabled={creatingTenant || !tenantName.trim()}>
                <Building2 size={14} />
                {creatingTenant ? "Creating…" : "Create Tenant"}
              </button>
            </div>
          </form>

          <div className="panel-inset" style={{ marginTop: "auto" }}>
            <div className="page-kicker">Governance rule</div>
            <div className="table-muted" style={{ marginTop: "0.25rem", lineHeight: 1.55 }}>
              Platform admin stays separate — no UI path exists for creating additional platform-admin accounts.
            </div>
          </div>

          {error ? <div className="form-error">{error}</div> : null}
        </section>

        <section className="panel platform-admin-card">
          <div className="platform-card-head">
            <div style={{ minWidth: 0 }}>
              <div className="page-kicker">Selected tenant</div>
              <h2
                className="page-title platform-card-title"
                style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap", minWidth: 0 }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {selectedTenant ? selectedTenant.name : "No tenant selected"}
                </span>
                {selectedTenant ? (
                  <span className={`badge ${adminStatus(selectedTenant).className}`}>
                    {adminStatus(selectedTenant).label}
                  </span>
                ) : null}
                {selectedTenant && isLegacyBackfillTenant(selectedTenant) ? (
                  <span className="badge warning">Legacy</span>
                ) : null}
              </h2>
              {selectedTenant ? (
                <div
                  className="table-muted"
                  style={{
                    marginTop: "0.45rem",
                    display: "flex",
                    gap: "0.6rem",
                    flexWrap: "wrap",
                    alignItems: "center",
                    fontSize: "0.8rem",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <code className="mono-code">{selectedTenant.slug}</code>
                  <span style={{ opacity: 0.5 }}>·</span>
                  <span>{selectedTenant.user_count} {selectedTenant.user_count === 1 ? "user" : "users"}</span>
                  <span style={{ opacity: 0.5 }}>·</span>
                  <span>{selectedTenant.decision_count.toLocaleString()} decisions</span>
                </div>
              ) : null}
            </div>
          </div>

          {selectedTenant ? (
            <>
              {isLegacyBackfillTenant(selectedTenant) ? (
                <div className="panel-inset platform-warning-note">
                  <div className="page-kicker">Legacy tenant label</div>
                  <div className="table-muted" style={{ marginTop: "0.2rem" }}>
                    This tenant was backfilled from older tenant-scoped data. Rename support should be added before production handoff.
                  </div>
                </div>
              ) : null}

              <form
                onSubmit={(event) => void handleCreateAdmin(selectedTenant.id, event)}
                className="platform-admin-form"
              >
                <div
                  style={{
                    display: "grid",
                    gap: "0.85rem",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    alignItems: "end",
                  }}
                >
                  <div className="field">
                    <label htmlFor="platform-admin-email">Tenant admin email</label>
                    <input
                      id="platform-admin-email"
                      type="email"
                      value={selectedDraft?.email ?? ""}
                      onChange={(event) =>
                        setAdminDrafts((prev) => ({
                          ...prev,
                          [selectedTenant.id]: {
                            email: event.target.value,
                            password: selectedDraft?.password ?? "",
                          },
                        }))
                      }
                      placeholder="tenant-admin@company.com"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="platform-admin-password">Temporary password</label>
                    <input
                      id="platform-admin-password"
                      type="password"
                      value={selectedDraft?.password ?? ""}
                      onChange={(event) =>
                        setAdminDrafts((prev) => ({
                          ...prev,
                          [selectedTenant.id]: {
                            email: selectedDraft?.email ?? "",
                            password: event.target.value,
                          },
                        }))
                      }
                      placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`}
                      minLength={MIN_PASSWORD_LENGTH}
                    />
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                  }}
                >
                  <div className="table-muted" style={{ fontSize: "0.78rem" }}>
                    The new admin lands in the tenant dashboard and can create operators from there.
                  </div>
                  <button
                    className="btn"
                    type="submit"
                    disabled={
                      creatingAdminFor === selectedTenant.id ||
                      !(selectedDraft?.email?.trim()) ||
                      (selectedDraft?.password ?? "").length < MIN_PASSWORD_LENGTH
                    }
                  >
                    <ShieldPlus size={14} />
                    {creatingAdminFor === selectedTenant.id ? "Creating…" : "Create Tenant Admin"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="empty-state">
              <Users className="empty-state-icon" />
              <div className="empty-state-title">Select a tenant</div>
              <div className="empty-state-desc">Pick a row from the directory below to provision its first tenant-admin account.</div>
            </div>
          )}
        </section>
      </div>

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Status</th>
                <th>Slug</th>
                <th>Users</th>
                <th>Decisions</th>
                <th>Created</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 3 }).map((_, index) => (
                <tr key={index}>
                  <td><div className="skeleton skeleton-text" style={{ width: "65%" }} /></td>
                  <td><div className="skeleton skeleton-badge" /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "30%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "35%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "55%" }} /></td>
                </tr>
              ))}
              {!loading && tenants.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state">
                      <Building2 className="empty-state-icon" />
                      <div className="empty-state-title">No tenants yet</div>
                      <div className="empty-state-desc">Create the first customer tenant from the provisioning panel above.</div>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && tenants.map((tenant) => {
                const status = adminStatus(tenant);
                const selected = selectedTenantId === tenant.id;
                return (
                  <tr key={tenant.id}>
                    <td>
                      <div className="platform-tenant-cell">
                        <span className="table-bold">{tenant.name}</span>
                        {isLegacyBackfillTenant(tenant) ? <span className="badge warning">Legacy Label</span> : null}
                      </div>
                    </td>
                    <td><span className={`badge ${status.className}`}>{status.label}</span></td>
                    <td><code className="mono-code">{tenant.slug}</code></td>
                    <td className="table-num">{tenant.user_count}</td>
                    <td className="table-num">{tenant.decision_count.toLocaleString()}</td>
                    <td>{new Date(tenant.created_at).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className={`btn secondary sm${selected ? " active" : ""}`}
                        onClick={() => setSelectedTenantId(tenant.id)}
                      >
                        {selected ? <CheckCircle2 size={13} /> : <ShieldPlus size={13} />}
                        {selected ? "Selected" : "Manage"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

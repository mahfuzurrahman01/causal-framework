"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldPlus, UserPlus } from "lucide-react";

import { api } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { AppSelect } from "@/components/ui/AppSelect";
import type { AuthSessionUser, CreateUserRequest } from "@/lib/types";

const MIN_PASSWORD_LENGTH = 8;

export default function UsersPage() {
  const [viewerRole, setViewerRole] = useState<string | null>(null);
  const [users, setUsers] = useState<AuthSessionUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<CreateUserRequest>({
    email: "",
    password: "",
    role: "operator",
  });
  const [resetDrafts, setResetDrafts] = useState<Record<string, string>>({});
  const [resettingFor, setResettingFor] = useState<string | null>(null);
  const roleOptions = [
    { value: "operator", label: "Operator" },
    { value: "admin", label: "Tenant Admin" },
  ];

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const session = await getSession();
      setViewerRole(session?.user.role ?? null);
      const response = await api.auth.listUsers();
      setUsers(response.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!createForm.email.trim() || createForm.password.length < MIN_PASSWORD_LENGTH) {
      setError(`Temporary password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setCreating(true);
    try {
      const response = await api.auth.createUser({
        email: createForm.email.trim(),
        password: createForm.password,
        role: createForm.role,
      });
      setUsers((prev) => [response.user, ...prev]);
      setCreateForm({ email: "", password: "", role: "operator" });
      toast.success("Tenant user created", {
        description: `${response.user.email} can now sign in to this tenant.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create user";
      setError(message);
      toast.error("Create user failed", { description: message });
    } finally {
      setCreating(false);
    }
  }

  async function handleResetPassword(userId: string) {
    const newPassword = resetDrafts[userId];
    if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setResettingFor(userId);
    try {
      await api.auth.resetUserPassword(userId, { new_password: newPassword });
      setResetDrafts((prev) => ({ ...prev, [userId]: "" }));
      toast.success("Password reset", {
        description: "The user can sign in with the updated password.",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to reset password";
      setError(message);
      toast.error("Password reset failed", { description: message });
    } finally {
      setResettingFor(null);
    }
  }

  if (!loading && viewerRole !== "admin") {
    return (
      <div className="page-shell">
        <section className="panel page-header">
          <div className="page-header-top">
            <div>
              <div className="page-kicker">Setup</div>
              <h1 className="page-title">Tenant Users</h1>
              <p className="page-description">
                Tenant user management is limited to tenant administrators.
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-header-top">
          <div>
            <div className="page-kicker">Setup</div>
            <h1 className="page-title">Tenant Users</h1>
            <p className="page-description">
              Create operator access for this tenant and reset passwords without leaving the governed workspace.
            </p>
          </div>
        </div>
      </section>

      <section className="panel" style={{ display: "grid", gap: "0.85rem", padding: "1.25rem 1.5rem" }}>
        <div>
          <div className="page-kicker">Provision user</div>
          <h2 className="page-title" style={{ fontSize: "1.35rem", margin: 0 }}>Create tenant user</h2>
          <p className="page-description" style={{ marginTop: "0.35rem" }}>
            Add an operator or additional tenant admin. They&rsquo;ll sign in with the temporary password and can change it from their account.
          </p>
        </div>
        <form
          onSubmit={handleCreateUser}
          style={{
            display: "grid",
            gap: "0.85rem",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            alignItems: "end",
          }}
        >
          <div className="field">
            <label htmlFor="tenant-user-email">Email</label>
            <input
              id="tenant-user-email"
              type="email"
              value={createForm.email}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="operator@company.com"
            />
          </div>
          <div className="field">
            <label htmlFor="tenant-user-password">Temporary password</label>
            <input
              id="tenant-user-password"
              type="password"
              value={createForm.password}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, password: event.target.value }))}
              placeholder={`Min ${MIN_PASSWORD_LENGTH} characters`}
              minLength={MIN_PASSWORD_LENGTH}
            />
          </div>
          <div className="field">
            <label htmlFor="tenant-user-role">Role</label>
            <AppSelect
              value={createForm.role}
              onChange={(next) => setCreateForm((prev) => ({
                ...prev,
                role: next as CreateUserRequest["role"],
              }))}
              options={roleOptions}
              id="tenant-user-role"
            />
          </div>
          <button
            className="btn"
            type="submit"
            disabled={creating || !createForm.email.trim() || createForm.password.length < MIN_PASSWORD_LENGTH}
            style={{ height: "fit-content" }}
          >
            <UserPlus size={14} />
            {creating ? "Creating…" : "Create User"}
          </button>
        </form>
        {error ? <div className="form-error">{error}</div> : null}
      </section>

      <section className="panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="table-shell" style={{ borderRadius: 0, border: "none" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Tenant</th>
                <th>Password Reset</th>
              </tr>
            </thead>
            <tbody>
              {loading && Array.from({ length: 3 }).map((_, index) => (
                <tr key={index}>
                  <td><div className="skeleton skeleton-text" style={{ width: "65%" }} /></td>
                  <td><div className="skeleton skeleton-badge" /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "45%" }} /></td>
                  <td><div className="skeleton skeleton-text" style={{ width: "75%" }} /></td>
                </tr>
              ))}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty-state">
                      <div className="empty-state-title">No tenant users yet</div>
                      <div className="empty-state-desc">Create the first operator or additional tenant admin from the form above.</div>
                    </div>
                  </td>
                </tr>
              )}
              {!loading && users.map((user) => (
                <tr key={user.id}>
                  <td className="table-bold">{user.email}</td>
                  <td>
                    <span className={`badge ${user.role === "admin" ? "info" : ""}`}>
                      {user.role === "admin" ? "tenant_admin" : user.role}
                    </span>
                  </td>
                  <td>{user.tenant_name ?? "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                      <div className="field" style={{ minWidth: 220, flex: "1 1 220px" }}>
                        <label htmlFor={`reset-password-${user.id}`}>New password</label>
                        <input
                          id={`reset-password-${user.id}`}
                          type="password"
                           value={resetDrafts[user.id] ?? ""}
                           onChange={(event) => setResetDrafts((prev) => ({ ...prev, [user.id]: event.target.value }))}
                           placeholder="New password"
                           minLength={MIN_PASSWORD_LENGTH}
                         />
                         <div className="field-hint">Minimum {MIN_PASSWORD_LENGTH} characters.</div>
                       </div>
                       <button
                         type="button"
                         className="btn secondary sm"
                         disabled={resettingFor === user.id || (resetDrafts[user.id] ?? "").length < MIN_PASSWORD_LENGTH}
                         onClick={() => void handleResetPassword(user.id)}
                       >
                        <ShieldPlus size={13} />
                        {resettingFor === user.id ? "Resetting…" : "Reset Password"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

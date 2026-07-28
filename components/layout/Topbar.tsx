"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, User } from "lucide-react";
import { toast } from "sonner";

import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { api } from "@/lib/api";
import { clearSession, getSession } from "@/lib/auth";

export function Topbar() {
  const router = useRouter();
  const [userLabel, setUserLabel] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    void getSession({ trackProgress: false }).then((session) => {
      if (!session) {
        setUserLabel(null);
        setRole(null);
        return;
      }
      setUserLabel(session.user.email);
      setRole(session.user.role);
    });
  }, []);

  return (
    <header className="panel topbar-shell">
      <div className="topbar-left">
        <div className="topbar-brand" aria-label="Causal OS" role="img">
          <img
            src="/causal-os-light.svg"
            alt=""
            aria-hidden="true"
            className="topbar-brand-lockup topbar-brand-lockup-light"
          />
          <img
            src="/causal-os-dark.svg"
            alt=""
            aria-hidden="true"
            className="topbar-brand-lockup topbar-brand-lockup-dark"
          />
        </div>
      </div>

      <div className="topbar-actions">
        {userLabel && (
          <div className="topbar-user">
            <User size={13} className="topbar-user-icon" />
            <span className="topbar-user-email">{userLabel}</span>
            {role && <span className="topbar-user-role">{role}</span>}
          </div>
        )}
        <div className="topbar-divider" />
        <ThemeToggle />
        <button
          className="topbar-exit-btn"
          disabled={loggingOut}
          onClick={async () => {
            if (loggingOut) return;
            setLoggingOut(true);
            try {
              await api.auth.logout();
              clearSession();
              router.replace("/login");
            } catch (error) {
              const message = error instanceof Error ? error.message : "Logout failed";
              toast.error("Logout failed", {
                description: `${message}. Your session was not cleared. Please retry.`,
              });
            } finally {
              setLoggingOut(false);
            }
          }}
        >
          <LogOut size={14} />
          {loggingOut ? "Logging out..." : "Logout"}
        </button>
      </div>
    </header>
  );
}

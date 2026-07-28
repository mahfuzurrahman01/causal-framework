"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { Toaster } from "sonner";

import { Topbar } from "@/components/layout/Topbar";
import { getSession, primeSession } from "@/lib/auth";
import { homeRouteForSession } from "@/lib/routing";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getSession({ force: true, trackProgress: false }).then((session) => {
      if (cancelled) return;
      if (!session) {
        router.replace("/login");
        return;
      }
      if (session.user.role !== "platform_admin") {
        router.replace(homeRouteForSession(session));
        return;
      }
      primeSession(session);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  if (!ready) {
    return (
      <main className="loading-shell">
        <div className="panel loading-card">
          <div className="loading-spinner" aria-hidden="true" />
          <span>Verifying platform session…</span>
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell dashboard-shell">
      <Toaster position="bottom-right" richColors closeButton />
      <Topbar />
      <div className="page-shell">
        <section className="panel page-header">
          <div className="page-header-top">
            <div>
              <div className="page-kicker">Platform</div>
              <h1 className="page-title">Tenant Administration</h1>
              <p className="page-description">
                Platform-only workspace for tenant provisioning. This surface is separate from tenant runtime operations.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginTop: "1rem" }}>
            <Link className={`btn secondary${pathname === "/platform/tenants" ? " active" : ""}`} href="/platform/tenants">
              <Building2 size={14} />
              Tenant Directory
            </Link>
          </div>
        </section>
        <main>{children}</main>
      </div>
    </div>
  );
}

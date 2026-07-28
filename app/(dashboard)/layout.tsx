"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Toaster } from "sonner";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { DomainProvider, useDomains } from "@/components/domain/DomainProvider";
import { getSession, primeSession } from "@/lib/auth";
import { homeRouteForSession } from "@/lib/routing";

const ADMIN_ONLY_PREFIXES = ["/users", "/dataset-builder", "/onboarding", "/domains", "/ops"];

function isAdminOnlyPath(pathname: string) {
  return ADMIN_ONLY_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function DomainErrorBanner() {
  const { error } = useDomains();
  if (!error) return null;
  return (
    <div role="alert" className="domain-error-banner">
      <AlertTriangle size={14} className="domain-error-banner-icon" />
      Domain data unavailable: {error}. Some features may be limited.
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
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
      if (session.user.role === "platform_admin") {
        router.replace(homeRouteForSession(session));
        return;
      }
      if (session.user.role !== "admin" && isAdminOnlyPath(pathname)) {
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
          <span>Verifying session…</span>
        </div>
      </main>
    );
  }

  return (
    <DomainProvider>
      <Toaster position="bottom-right" richColors closeButton />
      <div className="app-shell dashboard-shell">
        <Topbar />
        <DomainErrorBanner />
        <div className="dashboard-grid">
          <Sidebar />
          <main className="dashboard-main">{children}</main>
        </div>
      </div>
    </DomainProvider>
  );
}

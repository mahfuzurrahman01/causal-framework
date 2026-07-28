"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ClipboardCheck,
  Database,
  FlaskConical,
  GitBranch,
  GitPullRequest,
  LayoutList,
  Orbit,
  PlusCircle,
  Sparkles,
  Layers,
  ListChecks,
  UserCog,
} from "lucide-react";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/brand/BrandLogo";
import { useDomains } from "@/components/domain/DomainProvider";
import { getSession } from "@/lib/auth";

const sections = [
  {
    label: "Decisions",
    roles: ["admin", "operator"],
    items: [
      { href: "/decisions",     label: "All Decisions", Icon: LayoutList },
      { href: "/decisions/new", label: "New Query",     Icon: PlusCircle },
      { href: "/reviews",       label: "Reviews",       Icon: ClipboardCheck },
    ],
  },
  {
    label: "Analytics",
    roles: ["admin", "operator"],
    items: [
      { href: "/outcomes",   label: "Outcomes",   Icon: BarChart3 },
      { href: "/evaluation", label: "Evaluation", Icon: FlaskConical },
    ],
  },
  {
    label: "Graph",
    roles: ["admin", "operator"],
    items: [
      { href: "/graph",           label: "Causal Graph",     Icon: GitBranch },
      { href: "/graph/query",     label: "Causal Query Lab", Icon: Orbit },
      { href: "/graph/proposals", label: "Proposals",        Icon: GitPullRequest },
      { href: "/graph/quality",   label: "Quality",          Icon: Activity },
    ],
  },
  {
    label: "Setup",
    roles: ["admin"],
    items: [
      { href: "/users",           label: "Users",           Icon: UserCog    },
      { href: "/dataset-builder", label: "Dataset Builder", Icon: Database   },
      { href: "/onboarding",      label: "Onboarding",      Icon: Sparkles   },
      { href: "/domains",         label: "Domain Registry", Icon: Layers     },
      { href: "/ops",             label: "Job Monitor",     Icon: ListChecks },
    ],
  },
];

const STORAGE_KEY = "causalos-sidebar-collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const { domains } = useDomains();
  const [collapsed, setCollapsed] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  // Persist collapse state
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "true") setCollapsed(true);
    } catch {}
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getSession({ trackProgress: false }).then((session) => {
      if (cancelled) return;
      setRole(session?.user.role ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
      return next;
    });
  }

  function isActive(href: string) {
    if (href === "/decisions") {
      // Active on list and detail pages, but NOT on /decisions/new
      return pathname === "/decisions" || (pathname.startsWith("/decisions/") && pathname !== "/decisions/new");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <aside
      className={`panel sidebar-shell${collapsed ? " collapsed" : ""}`}
      aria-label="Workspace navigation"
    >
      {/* Brand */}
      <div className="sidebar-brand">
        {!collapsed && (
          <>
            <div className="sidebar-kicker">Causal OS</div>
            <div className="sidebar-title">Workspace</div>
            <div className="sidebar-domain-count">
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <circle cx="5" cy="5" r="4" fill="currentColor" opacity="0.7" />
              </svg>
              {domains.length} domain{domains.length === 1 ? "" : "s"} active
            </div>
          </>
        )}
        {collapsed && (
          <BrandLogo size={28} className="sidebar-monogram" />
        )}
      </div>

      {/* Nav sections */}
      {sections
        .filter((section) => !role || section.roles.includes(role))
        .map((section) => (
        <div key={section.label} className="sidebar-section">
          {!collapsed && (
            <div className="sidebar-section-label">{section.label}</div>
          )}
          <nav className="sidebar-nav">
            {section.items.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`sidebar-link${active ? " active" : ""}${collapsed ? " icon-only" : ""}`}
                  title={collapsed ? label : undefined}
                >
                  <Icon
                    className="sidebar-link-icon"
                    size={15}
                    strokeWidth={2}
                  />
                  {!collapsed && label}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}

      {/* Collapse toggle — pinned to bottom */}
      <button
        type="button"
        className="sidebar-collapse-btn"
        onClick={toggle}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
      >
        <ChevronLeft
          size={14}
          className={`sidebar-collapse-icon${collapsed ? " rotated" : ""}`}
        />
        {!collapsed && <span>Collapse</span>}
      </button>
    </aside>
  );
}

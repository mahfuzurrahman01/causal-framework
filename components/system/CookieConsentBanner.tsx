"use client";

import Link from "next/link";
import { ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";

const CONSENT_STORAGE_KEY = "causalos-cookie-consent";

type CookieConsentChoice = "accepted" | "essential";

export function CookieConsentBanner() {
  const [choice, setChoice] = useState<CookieConsentChoice | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (stored === "accepted" || stored === "essential") {
        setChoice(stored);
        return;
      }
    } catch {}
    setOpen(true);
  }, []);

  function persistConsent(next: CookieConsentChoice) {
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, next);
    } catch {}
    setChoice(next);
    setOpen(false);
  }

  if (!open || choice) {
    return null;
  }

  return (
    <aside className="cookie-banner panel" role="dialog" aria-live="polite" aria-label="Cookie preferences">
      <div className="cookie-banner-head">
        <div className="cookie-banner-title-wrap">
          <span className="cookie-banner-kicker">Cookies on Causal Reasoning OS</span>
          <div className="cookie-banner-title">
            <ShieldCheck size={16} />
            Session and workspace preferences use cookies
          </div>
        </div>
        <button
          type="button"
          className="cookie-banner-dismiss"
          onClick={() => persistConsent("essential")}
          aria-label="Dismiss cookie notice"
        >
          <X size={14} />
        </button>
      </div>

      <p className="cookie-banner-copy">
        We use cookies to keep your session secure, preserve tenant and workspace context, and support optional
        anonymous analytics.
      </p>

      <div className="cookie-banner-list">
        <div className="cookie-banner-item">
          <span className="cookie-banner-check">✓</span>
          <div>
            <strong>Essential</strong> — sign-in, CSRF protection, tenant and workspace context. Required.
          </div>
        </div>
        <div className="cookie-banner-item">
          <span className="cookie-banner-radio">○</span>
          <div>
            <strong>Analytics</strong> — anonymous usage analytics. Optional.
          </div>
        </div>
      </div>

      <div className="cookie-banner-actions">
        <button type="button" className="btn" onClick={() => persistConsent("accepted")}>
          Accept
        </button>
        <button type="button" className="btn secondary" onClick={() => persistConsent("essential")}>
          Essential Only
        </button>
        <Link href="/cookie-policy" className="cookie-banner-policy">
          Cookie Policy
        </Link>
      </div>
    </aside>
  );
}

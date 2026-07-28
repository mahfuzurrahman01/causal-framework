"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

import { api } from "@/lib/api";
import type { DomainFieldMetadata, DomainMetadata } from "@/lib/types";

type DomainContextValue = {
  domains: DomainMetadata[];
  loading: boolean;
  error: string | null;
  refreshDomains: () => Promise<void>;
  getDomain: (domainKey: string | null | undefined) => DomainMetadata | null;
  getDomainLabel: (domainKey: string | null | undefined) => string;
  getFieldLabelMap: (domainKey: string | null | undefined) => Record<string, string>;
};

const DomainContext = createContext<DomainContextValue | null>(null);

function buildFieldLabelMap(fields: DomainFieldMetadata[]): Record<string, string> {
  return Object.fromEntries(fields.map((field) => [field.key, field.label]));
}

export function DomainProvider({ children }: { children: React.ReactNode }) {
  const [domains, setDomains] = useState<DomainMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadDomains(cancelled = false) {
    try {
      const result = await api.domains.list({ trackProgress: false });
      if (cancelled) return;
      setDomains(result.items);
      setError(null);
    } catch (err) {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : "Failed to load domains");
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;

    void loadDomains(cancelled);
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<DomainContextValue>(
    () => ({
      domains,
      loading,
      error,
      refreshDomains: async () => {
        setLoading(true);
        await loadDomains(false);
      },
      getDomain: (domainKey) => domains.find((domain) => domain.key === domainKey) ?? null,
      getDomainLabel: (domainKey) =>
        domains.find((domain) => domain.key === domainKey)?.label ?? domainKey ?? "Unknown Domain",
      getFieldLabelMap: (domainKey) => {
        const domain = domains.find((item) => item.key === domainKey);
        return domain ? buildFieldLabelMap(domain.fields) : {};
      },
    }),
    [domains, loading, error],
  );

  return <DomainContext.Provider value={value}>{children}</DomainContext.Provider>;
}

export function useDomains() {
  const value = useContext(DomainContext);
  if (!value) {
    throw new Error("useDomains must be used within DomainProvider");
  }
  return value;
}

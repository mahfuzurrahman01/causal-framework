"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/lib/api";
import { AppSelect } from "@/components/ui/AppSelect";
import type { DecisionInputContext, DomainMetadata } from "@/lib/types";

const DEFAULT_DOMAIN_KEY = "lending_sme";

function buildContextFromDomain(domain: DomainMetadata): DecisionInputContext {
  return Object.fromEntries(
    domain.fields.map((field) => {
      if (field.input_type === "number") {
        return [
          field.key,
          typeof field.default_value === "number"
            ? field.default_value
            : typeof field.min_value === "number"
              ? field.min_value
              : 0,
        ];
      }
      return [
        field.key,
        field.default_value ??
          field.options?.[0]?.value ??
          "",
      ];
    }),
  );
}

function buildEntityId(domainKey: string) {
  const normalized = domainKey.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").toLowerCase() || "entity";
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 6);
  return `${normalized}_${timestamp}_${random}`;
}

export function DecisionForm() {
  const router = useRouter();
  const [domains, setDomains] = useState<DomainMetadata[]>([]);
  const [selectedDomainKey, setSelectedDomainKey] = useState(DEFAULT_DOMAIN_KEY);
  const [entityId, setEntityId] = useState(() => buildEntityId(DEFAULT_DOMAIN_KEY));
  const [query, setQuery] = useState("");
  const [context, setContext] = useState<DecisionInputContext>({});
  const [loadingDomain, setLoadingDomain] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDomain = useMemo(
    () => domains.find((domain) => domain.key === selectedDomainKey) ?? null,
    [domains, selectedDomainKey],
  );
  const domainOptions = domains.map((domain) => ({ value: domain.key, label: domain.label }));

  useEffect(() => {
    let cancelled = false;

    async function loadDomains() {
      setLoadingDomain(true);
      try {
        const response = await api.domains.list();
        if (cancelled) return;
        setDomains(response.items);
        const initialDomain =
          response.items.find((domain) => domain.key === DEFAULT_DOMAIN_KEY) ?? response.items[0] ?? null;
        if (!initialDomain) {
          setError("No domains are registered");
          return;
        }
        setSelectedDomainKey(initialDomain.key);
        setEntityId(buildEntityId(initialDomain.key));
        setQuery(initialDomain.default_query);
        setContext(buildContextFromDomain(initialDomain));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load domains");
        }
      } finally {
        if (!cancelled) {
          setLoadingDomain(false);
        }
      }
    }

    loadDomains();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedDomain) return;
    setQuery((current) => (current.trim().length > 0 ? current : selectedDomain.default_query));
    setContext(buildContextFromDomain(selectedDomain));
  }, [selectedDomainKey, selectedDomain]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDomain) {
      setError("Select a domain before submitting");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.decisions.query({
        domain_key: selectedDomain.key,
        entity_id: entityId,
        context,
        query,
        options: {
          counterfactuals: true,
          explanation_depth: "full",
          regulatory_mode: selectedDomain.regulatory_mode_default,
        },
      });
      router.push(`/decisions/${result.db_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingDomain) {
    return (
      <div className="panel loading-card">
        Loading domain metadata...
      </div>
    );
  }

  if (!selectedDomain) {
    return (
      <div className="panel loading-card">
        <div className="form-error">{error ?? "No domain available"}</div>
      </div>
    );
  }

  return (
    <form className="panel" onSubmit={onSubmit} style={{ padding: "1.25rem", display: "grid", gap: "1rem" }}>
      <div className="field">
        <label htmlFor="domain_key">Domain</label>
        <AppSelect
          id="domain_key"
          value={selectedDomainKey}
          onChange={(nextDomainKey) => {
            const nextDomain = domains.find((domain) => domain.key === nextDomainKey);
            setSelectedDomainKey(nextDomainKey);
            if (nextDomain) {
              setEntityId(buildEntityId(nextDomain.key));
              setQuery(nextDomain.default_query);
              setContext(buildContextFromDomain(nextDomain));
            }
            setError(null);
          }}
          options={domainOptions}
        />
      </div>

      <div className="field">
        <label htmlFor="entity_id">Entity ID</label>
        <input id="entity_id" value={entityId} onChange={(event) => setEntityId(event.target.value)} />
      </div>

      <div className="field">
        <label htmlFor="query">Query</label>
        <textarea
          id="query"
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="form-fields-grid">
        {selectedDomain.fields.map((field) => (
          <div key={field.key} className="field">
            <label htmlFor={field.key}>{field.label}</label>
            {field.input_type === "select" ? (
              <AppSelect
                id={field.key}
                value={String(context[field.key] ?? field.default_value ?? "")}
                onChange={(nextValue) =>
                  setContext((current) => ({
                    ...current,
                    [field.key]: nextValue,
                  }))
                }
                options={(field.options ?? []).map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
              />
            ) : (
              <input
                id={field.key}
                type={field.input_type}
                min={field.min_value ?? undefined}
                max={field.max_value ?? undefined}
                step={field.input_type === "number" ? "any" : field.step ?? undefined}
                inputMode={field.input_type === "number" ? "decimal" : undefined}
                value={context[field.key] ?? ""}
                onChange={(event) =>
                  setContext((current) => ({
                    ...current,
                    [field.key]: Number(event.target.value),
                  }))
                }
              />
            )}
            <div className="field-hint">{field.hint}</div>
          </div>
        ))}
      </div>

      <div className="panel derived-context-card">
        <div className="derived-context-kicker">Derived by backend</div>
        <div className="derived-context-copy">
          Canonical variables for the selected domain are derived server-side from the raw inputs you enter here.
        </div>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <button className="btn" disabled={submitting} type="submit">
        {submitting ? "Submitting..." : "Run Decision"}
      </button>
    </form>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { api } from "@/lib/api";
import { AppSelect } from "@/components/ui/AppSelect";
import type { CausalQueryType, DecisionInputContext, DomainFieldMetadata, DomainMetadata } from "@/lib/types";

const DEFAULT_DOMAIN_KEY = "lending_sme";
type QueryPreset = {
  query: string;
  target: string;
  interventionVariable?: string;
  interventionValue?: number;
};

const QUERY_MODE_COPY: Record<CausalQueryType, { title: string; description: string; example: string }> = {
  observational: {
    title: "Observational",
    description: "Estimate what the active graph predicts from the observed context only.",
    example: "Example: What is the current default probability for this applicant?",
  },
  interventional: {
    title: "Interventional",
    description: "Apply do(X=x) and estimate the effect of changing one variable in the causal graph.",
    example: "Example: What happens to risk if existing debt is set to 5500?",
  },
  counterfactual: {
    title: "Counterfactual",
    description: "Ask what would have happened for this exact entity under a different intervention.",
    example: "Example: Given what we observed, what would risk have been if debt were 5500?",
  },
};

const LEGACY_DOMAIN_QUERY_PRESETS: Record<string, Record<CausalQueryType, QueryPreset>> = {
  lending_sme: {
    observational: {
      query: "What is the current default probability for this applicant?",
      target: "default_probability",
    },
    interventional: {
      query: "What happens to default probability if existing debt is set to 5500?",
      target: "default_probability",
      interventionVariable: "existing_debt",
      interventionValue: 5500,
    },
    counterfactual: {
      query: "For this applicant, what would have happened if existing debt had been 5500?",
      target: "default_probability",
      interventionVariable: "existing_debt",
      interventionValue: 5500,
    },
  },
  loan_approval: {
    observational: {
      query: "What is the current approval risk for this applicant?",
      target: "default_probability",
    },
    interventional: {
      query: "What happens to approval risk if cibil score is set to 720?",
      target: "default_probability",
      interventionVariable: "cibil_score",
      interventionValue: 720,
    },
    counterfactual: {
      query: "For this applicant, what would have happened if cibil score had been 720?",
      target: "default_probability",
      interventionVariable: "cibil_score",
      interventionValue: 720,
    },
  },
  supply_chain_release: {
    observational: {
      query: "What is the current order failure probability for this release?",
      target: "order_failure_probability",
    },
    interventional: {
      query: "What happens to order failure probability if inventory cover days is set to 20?",
      target: "order_failure_probability",
      interventionVariable: "inventory_cover_days",
      interventionValue: 20,
    },
    counterfactual: {
      query: "For this release, what would have happened if inventory cover days had been 20?",
      target: "order_failure_probability",
      interventionVariable: "inventory_cover_days",
      interventionValue: 20,
    },
  },
};

function defaultNumericValue(field: DomainFieldMetadata | undefined | null): number {
  if (!field) return 0;
  if (typeof field.default_value === "number") return field.default_value;
  if (typeof field.min_value === "number") return field.min_value;
  return 0;
}

function formatPresetValue(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)));
}

function inferQueryIntentFromText(queryText: string): CausalQueryType | null {
  const trimmed = queryText.trim();
  if (!trimmed) return null;
  if (/\bcounterfactual\b/i.test(trimmed) || /\bwould have happened\b/i.test(trimmed)) {
    return "counterfactual";
  }
  if (/\binterven/i.test(trimmed) || /\bdo\s*\(/i.test(trimmed)) {
    return "interventional";
  }
  return null;
}

function getQueryIntentWarning(queryType: CausalQueryType, queryText: string): string | null {
  const inferredIntent = inferQueryIntentFromText(queryText);
  if (!inferredIntent) return null;
  if (queryType === "observational" && (inferredIntent === "interventional" || inferredIntent === "counterfactual")) {
    return "Your query text asks for an intervention/counterfactual, but Query Type is still Observational.";
  }
  if (queryType === "interventional" && inferredIntent === "counterfactual") {
    return "Your query text reads like a counterfactual question, but Query Type is Interventional.";
  }
  return null;
}

function getQueryPreset(domain: DomainMetadata | null, queryType: CausalQueryType): QueryPreset {
  if (!domain) {
    return {
      query:
        queryType === "observational"
          ? "What is the current risk estimate for this entity?"
          : queryType === "interventional"
            ? "What happens to the risk target if we intervene on a key variable?"
            : "For this entity, what would have happened under a different intervention?",
      target: "",
    };
  }
  const legacyPresets = LEGACY_DOMAIN_QUERY_PRESETS[domain.key];
  if (legacyPresets?.[queryType]) {
    return legacyPresets[queryType];
  }

  const firstNumericField = domain.fields.find((field) => field.input_type === "number");
  const suggestedValue = defaultNumericValue(firstNumericField);
  const fieldLabel = firstNumericField?.label.toLowerCase() ?? "a key variable";
  const formattedValue = formatPresetValue(suggestedValue);

  if (queryType === "observational") {
    return {
      query: domain.default_query || "What is the current risk estimate for this entity?",
      target: "",
    };
  }

  if (queryType === "interventional") {
    return {
      query: `What happens to the outcome if ${fieldLabel} is set to ${formattedValue}?`,
      target: "",
      interventionVariable: firstNumericField?.key,
      interventionValue: suggestedValue,
    };
  }

  return {
    query: `For this entity, what would have happened if ${fieldLabel} had been ${formattedValue}?`,
    target: "",
    interventionVariable: firstNumericField?.key,
    interventionValue: suggestedValue,
  };
}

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

export function CausalQueryForm() {
  const router = useRouter();
  const [domains, setDomains] = useState<DomainMetadata[]>([]);
  const [selectedDomainKey, setSelectedDomainKey] = useState(DEFAULT_DOMAIN_KEY);
  const [entityId, setEntityId] = useState("causal_query_001");
  const [query, setQuery] = useState("");
  const [queryType, setQueryType] = useState<CausalQueryType>("observational");
  const [target, setTarget] = useState("");
  const [context, setContext] = useState<DecisionInputContext>({});
  const [interventionVariable, setInterventionVariable] = useState("");
  const [interventionValue, setInterventionValue] = useState<number>(0);
  const [loadingDomain, setLoadingDomain] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedDomain = useMemo(
    () => domains.find((domain) => domain.key === selectedDomainKey) ?? null,
    [domains, selectedDomainKey],
  );
  const domainOptions = domains.map((domain) => ({ value: domain.key, label: domain.label }));
  const knownPresetQueries = useMemo(
    () => new Set(domains.flatMap((domain) => (["observational", "interventional", "counterfactual"] as CausalQueryType[]).map((mode) => getQueryPreset(domain, mode).query.trim()).filter(Boolean))),
    [domains],
  );
  const knownPresetTargets = useMemo(
    () => new Set(domains.flatMap((domain) => (["observational", "interventional", "counterfactual"] as CausalQueryType[]).map((mode) => getQueryPreset(domain, mode).target.trim()).filter(Boolean))),
    [domains],
  );
  const queryTypeOptions = [
    { value: "observational", label: "Observational" },
    { value: "interventional", label: "Interventional" },
    { value: "counterfactual", label: "Counterfactual" },
  ];
  const modeCopy = QUERY_MODE_COPY[queryType];
  const queryIntentWarning = getQueryIntentWarning(queryType, query);

  const numericFields = selectedDomain?.fields.filter((field) => field.input_type === "number") ?? [];
  const selectedInterventionField = numericFields.find((field) => field.key === interventionVariable) ?? numericFields[0] ?? null;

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
        setContext(buildContextFromDomain(initialDomain));
        const preset = getQueryPreset(initialDomain, "observational");
        setQuery(preset.query);
        setTarget(preset.target);
        const firstField = initialDomain.fields.find((field) => field.input_type === "number");
        if (firstField) {
          setInterventionVariable(firstField.key);
          setInterventionValue(defaultNumericValue(firstField));
        }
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

    void loadDomains();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedDomain) return;
    const nextContext = buildContextFromDomain(selectedDomain);
    setContext(nextContext);
    const preset = getQueryPreset(selectedDomain, queryType);
    setTarget(preset.target);
    const firstField = selectedDomain.fields.find((field) => field.input_type === "number");
    if (firstField) {
      const defaultVariable = preset.interventionVariable ?? firstField.key;
      const nextField = selectedDomain.fields.find((field) => field.key === defaultVariable);
      setInterventionVariable(defaultVariable);
      setInterventionValue(
        typeof preset.interventionValue === "number"
          ? preset.interventionValue
          : typeof nextContext[defaultVariable] === "number"
            ? nextContext[defaultVariable]
            : defaultNumericValue(nextField),
      );
    }
    setQuery((current) => {
      if (!current.trim() || knownPresetQueries.has(current.trim())) {
        return preset.query;
      }
      return current;
    });
    setTarget((current) => {
      if (!current.trim() || knownPresetTargets.has(current.trim())) {
        return preset.target;
      }
      return current;
    });
    setError(null);
  }, [selectedDomain, queryType, knownPresetQueries, knownPresetTargets]);

  useEffect(() => {
    if (!selectedDomain) return;
    const preset = getQueryPreset(selectedDomain, queryType);
    setQuery((current) => {
      const normalized = current.trim();
      if (!normalized || knownPresetQueries.has(normalized)) {
        return preset.query;
      }
      return current;
    });
    setTarget((current) => {
      if (!current.trim() || knownPresetTargets.has(current.trim())) {
        return preset.target;
      }
      return current;
    });
    if (preset.interventionVariable) {
      setInterventionVariable(preset.interventionVariable);
    }
    if (typeof preset.interventionValue === "number") {
      setInterventionValue(preset.interventionValue);
    }
  }, [queryType, selectedDomain, knownPresetQueries, knownPresetTargets]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDomain) {
      setError("Select a domain before submitting");
      return;
    }
    if (queryIntentWarning) {
      setError(queryIntentWarning);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const result = await api.graph.query({
        domain_key: selectedDomain.key,
        entity_id: entityId,
        context,
        query,
        query_type: queryType,
        target: target.trim() || undefined,
        intervention:
          queryType === "interventional" || queryType === "counterfactual"
            ? { [interventionVariable]: interventionValue }
            : undefined,
        observed_evidence: queryType === "counterfactual" ? context : undefined,
        options: {
          explanation_depth: "full",
          include_reasoning_chain: true,
          include_counterfactuals: true,
        },
      });
      router.push(`/graph/query/${result.query_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Causal query failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingDomain) {
    return <div className="panel loading-card">Loading domain metadata...</div>;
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
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.9rem" }}>
        <div className="field">
          <label htmlFor="cq_domain_key">Domain</label>
          <AppSelect
            id="cq_domain_key"
            value={selectedDomainKey}
            onChange={setSelectedDomainKey}
            options={domainOptions}
          />
        </div>

        <div className="field">
          <label htmlFor="cq_entity_id">Entity ID</label>
          <input id="cq_entity_id" value={entityId} onChange={(event) => setEntityId(event.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="cq_query_type">Query Type</label>
          <AppSelect
            id="cq_query_type"
            value={queryType}
            onChange={(next) => setQueryType(next as CausalQueryType)}
            options={queryTypeOptions}
          />
        </div>

        <div className="field">
          <label htmlFor="cq_target">Target</label>
          <input
            id="cq_target"
            placeholder="Leave blank to use the domain risk node"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
          <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            Use a valid graph node name. Default risk target is prefilled for this domain.
          </div>
        </div>
      </div>

      <div className="field">
        <label htmlFor="cq_query_text">Natural-language query</label>
        <textarea
          id="cq_query_text"
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {queryIntentWarning ? (
          <div className="form-error" style={{ marginTop: "0.5rem" }}>
            {queryIntentWarning}
          </div>
        ) : null}
      </div>

      <section className="panel" style={{ padding: "1rem", display: "grid", gap: "0.65rem" }}>
        <div className="derived-context-kicker">Mode Guide</div>
        <div style={{ display: "grid", gap: "0.3rem" }}>
          <strong>{modeCopy.title}</strong>
          <div style={{ color: "var(--muted)", lineHeight: 1.65 }}>{modeCopy.description}</div>
          <div style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>{modeCopy.example}</div>
          <div style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Ready-to-run query: {getQueryPreset(selectedDomain, queryType).query}
          </div>
        </div>
      </section>

      {(queryType === "interventional" || queryType === "counterfactual") && (
        <section
          className="panel derived-context-card"
          style={{ display: "grid", gap: "0.8rem", padding: "1rem" }}
        >
          <div>
            <div className="derived-context-kicker">Intervention Setup</div>
            <div className="derived-context-copy">
              Choose the variable and runtime value to intervene on for the enterprise causal query path.
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.9rem" }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cq_intervention_variable">Intervention variable</label>
              <AppSelect
                id="cq_intervention_variable"
                value={interventionVariable}
                onChange={(nextVariable) => {
                  setInterventionVariable(nextVariable);
                  const nextField = numericFields.find((field) => field.key === nextVariable);
                  setInterventionValue(
                    typeof context[nextVariable] === "number" ? context[nextVariable] : defaultNumericValue(nextField),
                  );
                }}
                options={numericFields.map((field) => ({ value: field.key, label: field.label }))}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="cq_intervention_value">Intervention value</label>
              <input
                id="cq_intervention_value"
                type="number"
                min={selectedInterventionField?.min_value ?? undefined}
                max={selectedInterventionField?.max_value ?? undefined}
                step={selectedInterventionField?.step ?? "any"}
                value={Number.isFinite(interventionValue) ? interventionValue : 0}
                onChange={(event) => setInterventionValue(Number(event.target.value))}
              />
            </div>
          </div>
        </section>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "0.9rem",
        }}
      >
        {selectedDomain.fields.map((field) => (
          <div key={field.key} className="field">
            <label htmlFor={`cq_${field.key}`}>{field.label}</label>
            {field.input_type === "select" ? (
              <AppSelect
                id={`cq_${field.key}`}
                value={String(context[field.key] ?? field.default_value ?? "")}
                onChange={(nextValue) =>
                  setContext((current) => ({
                    ...current,
                    [field.key]: nextValue,
                  }))
                }
                options={(field.options ?? []).map((option) => ({ value: option.value, label: option.label }))}
              />
            ) : (
              <input
                id={`cq_${field.key}`}
                type={field.input_type}
                min={field.min_value ?? undefined}
                max={field.max_value ?? undefined}
                step={field.input_type === "number" ? field.step ?? "any" : field.step ?? undefined}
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
            <div style={{ color: "var(--muted)", fontSize: "0.85rem" }}>{field.hint}</div>
          </div>
        ))}
      </div>

      <section className="panel derived-context-card">
        <div className="derived-context-kicker">Causal Reasoning Query Path</div>
        <div className="derived-context-copy">
          This form uses the parallel causal reasoning query API. It does not replace the current decision engine.
        </div>
      </section>

      {error ? <div className="form-error">{error}</div> : null}

      <button className="btn" disabled={submitting || Boolean(queryIntentWarning)} type="submit">
        {submitting ? "Running query..." : "Run Causal Query"}
      </button>
    </form>
  );
}

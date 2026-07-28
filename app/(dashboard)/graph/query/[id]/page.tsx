"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { CausalQueryResult } from "@/components/graph/CausalQueryResult";
import { WorkflowSwitcher } from "@/components/query/WorkflowSwitcher";
import { api } from "@/lib/api";
import type { CausalQueryResponse } from "@/lib/types";

export default function CausalQueryDetailPage() {
  const params = useParams<{ id: string }>();
  const [query, setQuery] = useState<CausalQueryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadQuery() {
      setLoading(true);
      try {
        const response = await api.graph.getQuery(params.id);
        if (cancelled) return;
        setQuery(response);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load causal query");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadQuery();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading) {
    return (
      <div className="page-shell">
        <WorkflowSwitcher />
        <div className="panel loading-card">Loading causal query...</div>
      </div>
    );
  }

  if (!query) {
    return (
      <div className="page-shell">
        <WorkflowSwitcher />
        <div className="panel" style={{ padding: "1rem" }}>
          <div className="form-error">{error ?? "Causal query not found"}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <WorkflowSwitcher />
      <CausalQueryResult result={query} />
    </div>
  );
}


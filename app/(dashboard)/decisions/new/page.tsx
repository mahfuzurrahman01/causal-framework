import { DecisionForm } from "@/components/decisions/DecisionForm";
import { WorkflowSwitcher } from "@/components/query/WorkflowSwitcher";

export default function NewDecisionPage() {
  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-kicker">Domain-aware intake</div>
        <h1 className="page-title">Run new decision</h1>
        <p className="page-description">
          Select a domain, enter raw features, and let the backend derive canonical context before the causal pipeline runs.
        </p>
      </section>
      <WorkflowSwitcher />
      <DecisionForm />
    </div>
  );
}

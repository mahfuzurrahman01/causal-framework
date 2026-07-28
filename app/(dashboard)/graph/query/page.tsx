import { CausalQueryForm } from "@/components/graph/CausalQueryForm";
import { WorkflowSwitcher } from "@/components/query/WorkflowSwitcher";

export default function CausalQueryPage() {
  return (
    <div className="page-shell">
      <section className="panel page-header">
        <div className="page-kicker">Causal Reasoning Query</div>
        <h1 className="page-title">Causal Query Lab</h1>
        <p className="page-description">
          Run the parallel enterprise query path against the active graph using observational, interventional, or counterfactual modes.
        </p>
      </section>
      <WorkflowSwitcher />
      <CausalQueryForm />
    </div>
  );
}

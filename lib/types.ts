export interface AuthSessionUser {
  id: string;
  email: string;
  role: string;
  tenant_id: string;
  tenant_name?: string | null;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: AuthSessionUser;
}

export interface BootstrapStatusResponse {
  can_bootstrap: boolean;
  user_count: number;
}

export interface BootstrapAdminRequest {
  tenant_name: string;
  email: string;
  password: string;
}

export interface CreateUserRequest {
  email: string;
  password: string;
  role: "admin" | "operator";
}

export interface CreatedUserResponse {
  user: AuthSessionUser;
}

export interface UserListResponse {
  items: AuthSessionUser[];
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

export interface ResetPasswordRequest {
  new_password: string;
}

export interface PlatformTenantSummary {
  id: string;
  name: string;
  slug: string;
  user_count: number;
  decision_count: number;
  created_at: string;
}

export interface PlatformTenantListResponse {
  items: PlatformTenantSummary[];
}

export interface PlatformTenantCreateRequest {
  name: string;
}

export interface PlatformTenantCreateResponse {
  tenant: PlatformTenantSummary;
}

export interface PlatformTenantAdminCreateRequest {
  email: string;
  password: string;
}

export interface PlatformTenantAdminCreateResponse {
  user_id: string;
  tenant_id: string;
  email: string;
  role: string;
}

export interface DecisionOptions {
  counterfactuals?: boolean;
  explanation_depth?: "brief" | "full";
  regulatory_mode?: string | null;
}

export type DecisionInputContext = Record<string, number | string>;

export type CausalQueryType = "observational" | "interventional" | "counterfactual";

export interface CausalQueryOptions {
  explanation_depth?: "brief" | "full";
  include_reasoning_chain?: boolean;
  include_counterfactuals?: boolean;
}

export interface CausalReasoningStep {
  step_id: string;
  step_type: string;
  statement: string;
  evidence: Record<string, unknown>;
}

export interface CausalCounterfactualResult {
  variable: string;
  original_value: number;
  counterfactual_value: number;
  original_outcome?: string | null;
  counterfactual_outcome?: string | null;
  counterfactual_probability?: number | null;
  narrative: string;
}

export interface CausalQueryRequest {
  request_id?: string;
  domain_key?: string;
  entity_id: string;
  context: DecisionInputContext;
  query?: string;
  query_type?: CausalQueryType;
  target?: string | null;
  intervention?: Record<string, number> | null;
  observed_evidence?: DecisionInputContext | null;
  options?: CausalQueryOptions;
}

export interface CausalQueryResponse {
  query_id: string;
  request_id: string;
  domain_key: string;
  entity_id: string;
  graph_version: string;
  query_text?: string | null;
  query_type: CausalQueryType;
  target: string;
  request_context?: Record<string, number | string> | null;
  identifiable: boolean;
  estimand_type: string;
  adjustment_set: string[];
  intervention?: Record<string, number> | null;
  observed_evidence?: Record<string, number | string> | null;
  baseline_value?: number | null;
  value_delta?: number | null;
  value: number;
  outcome_label?: string | null;
  world_description: string;
  reasoning_chain: CausalReasoningStep[];
  counterfactuals: CausalCounterfactualResult[];
  latency_ms: number;
}

export interface CausalQueryEvaluationDomainReport {
  domain_key: string;
  total_queries: number;
  query_type_distribution: Record<string, number>;
  avg_latency_ms: number | null;
  identifiable_rate: number | null;
  counterfactual_result_rate: number | null;
  intervention_query_rate: number | null;
  avg_abs_value_delta: number | null;
}

export interface CausalQueryEvaluationOverallSummary {
  total_queries: number;
  domain_count: number;
  avg_latency_ms: number | null;
  identifiable_rate: number | null;
  counterfactual_result_rate: number | null;
  intervention_query_rate: number | null;
  avg_abs_value_delta: number | null;
  query_type_distribution: Record<string, number>;
}

export interface CausalQueryEvaluationReportResponse {
  report_type: string;
  created_at: string;
  domain_filter?: string | null;
  overall_summary: CausalQueryEvaluationOverallSummary;
  per_domain: CausalQueryEvaluationDomainReport[];
}

// Audited SCM comparison report (offline challenger model vs current SCM)
export interface AuditedSCMModelMetrics {
  mae: number;
  rmse: number;
}

export interface AuditedSCMSourceBlock {
  count: number;
  current_mae: number;
  current_rmse: number;
  audited_mae: number;
  audited_rmse: number;
  mean_abs_error_gain: number;
  rmse_gain: number;
  audited_win_rate: number;
}

export interface AuditedSCMReportResponse {
  report_type: string;
  created_at: string;
  domain_key: string;
  graph_version: string;
  risk_node: string;
  row_count: number;
  train_examples: number;
  test_examples: number;
  models: {
    current_scm: { family: string; test_metrics: AuditedSCMModelMetrics };
    audited_scm_v2: { family: string; test_metrics: AuditedSCMModelMetrics };
  };
  comparison: {
    mean_abs_error_gain: number;
    rmse_gain: number;
    audited_win_rate: number;
    by_supervision_source: Record<string, AuditedSCMSourceBlock>;
  };
  recommendation: { status: string; reason: string };
}

// CSML comparison report (CSML inference engine vs current SCM)
export interface CSMLReportResponse {
  report_type: string;
  created_at: string;
  domain_key: string;
  graph_version: string;
  risk_node: string;
  row_count: number;
  train_examples: number;
  test_examples: number;
  models: {
    current_scm: { family: string; test_metrics: AuditedSCMModelMetrics };
    csml_engine: { family: string; artifact_path: string; test_metrics: AuditedSCMModelMetrics };
  };
  comparison: {
    mean_abs_error_gain: number;
    rmse_gain: number;
    csml_win_rate: number;
    avg_uncertainty: number | null;
    by_supervision_source: Record<string, AuditedSCMSourceBlock>;
  };
  recommendation: { status: string; reason: string };
}

export interface DecisionRequest {
  request_id?: string;
  domain_key?: string;
  entity_id: string;
  context: DecisionInputContext;
  query?: string;
  options?: DecisionOptions;
}

export interface CausalChainStep {
  cause: string;
  effect: string;
  strength: number;
  mechanism: string;
}

export interface Counterfactual {
  variable: string;
  variable_label?: string | null;
  value_kind?: string;
  original_value: number;
  original_display_value?: string | null;
  counterfactual_value: number;
  counterfactual_display_value?: string | null;
  original_outcome: string;
  counterfactual_outcome: string;
  counterfactual_probability?: number | null;
  counterfactual_default_prob?: number | null;
  narrative: string;
  intervention_set?: InterventionComponent[];
}

export interface VerifierResult {
  score: number;
  flagged: boolean;
  flag_reason: string;
  mode: string;
  metadata?: Record<string, unknown> | null;
}

export interface ConstraintTraceItem {
  rule_id: string;
  type: "hard" | "soft";
  status: string;
  weight: number;
  message: string;
}

export interface ExplanationFact {
  fact_id: string;
  fact_type: string;
  subject: string;
  relation: string;
  value: string;
  statement: string;
  importance: number;
  evidence: Record<string, unknown>;
}

export interface ExplanationProof {
  schema_version: string;
  domain_key: string;
  outcome: string;
  confidence: number;
  facts: ExplanationFact[];
  primary_fact_ids: string[];
  regulatory_fact_ids: string[];
  deterministic_explanation: string;
  deterministic_regulatory_explanation: string;
}

export interface CausalActionCandidate {
  variable: string;
  variable_label?: string | null;
  value_kind?: string;
  actionability_class?: string | null;
  actionability_reason?: string;
  current_value: number;
  current_display_value?: string | null;
  suggested_value: number;
  suggested_display_value?: string | null;
  baseline_probability: number;
  intervened_probability: number;
  probability_delta: number;
  baseline_outcome: string;
  intervened_outcome: string;
  relative_change: number;
  operational_priority_rank: number;
  adjustment_set: string[];
  causal_paths: string[];
  operator_guidance?: string;
  summary: string;
  intervention_set?: InterventionComponent[];
}

export interface InterventionComponent {
  variable: string;
  variable_label?: string | null;
  value_kind?: string;
  original_value: number;
  original_display_value?: string | null;
  suggested_value: number;
  suggested_display_value?: string | null;
}

export interface CausalActionGuidance {
  schema_version: string;
  method: string;
  baseline_probability: number;
  baseline_outcome: string;
  best_lever: string | null;
  best_lever_summary: string;
  candidates: CausalActionCandidate[];
}

export interface BusinessInterpretation {
  schema_version: string;
  renderer_key: string;
  result_label: string;
  why_result: string[];
  business_counterfactuals: string[];
  recommended_actions: string[];
}

export interface DecisionResponse {
  decision_id: string;
  db_id: string;
  request_id: string;
  domain_key: string;
  outcome: string;
  confidence: number;
  default_probability: number;
  causal_explanation: string;
  regulatory_explanation: string;
  explanation_proof: ExplanationProof | null;
  causal_chain: CausalChainStep[];
  counterfactuals: Counterfactual[];
  constraint_trace: ConstraintTraceItem[];
  primary_verifier_mode: string;
  verifier_result: VerifierResult;
  heuristic_verifier_result: VerifierResult | null;
  shadow_verifier_result: VerifierResult | null;
  secondary_verifier_result: VerifierResult | null;
  verifier_disagreement: boolean;
  causal_action_guidance: CausalActionGuidance | null;
  business_interpretation: BusinessInterpretation | null;
  graph_version: string;
  latency_ms: number;
  observed_outcome: string | null;
  observed_outcome_note: string | null;
  observed_outcome_source: string | null;
  observed_loss_amount: number | null;
  observed_days_to_outcome: number | null;
  observed_at: string | null;
}

export interface DecisionListItem {
  db_id: string;
  decision_id: string;
  domain_key: string;
  entity_id: string;
  outcome: string;
  confidence: number;
  default_probability: number;
  verifier_flagged: boolean;
  verifier_status: string;
  primary_verifier_mode: string;
  created_at: string;
}

export interface DecisionListResponse {
  items: DecisionListItem[];
  total: number;
  page: number;
  limit: number;
}

export interface AuditItem {
  id: number;
  event_type: string;
  event_data: Record<string, unknown>;
  created_at: string;
}

export interface GraphNode {
  name: string;
  type: string;
  domain: [number, number];
  unit: string;
  role?: string;
  aggregation?: string;
  description?: string;
  source_fields?: string[];
  in_degree?: number;
  out_degree?: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  strength: number;
  confidence: number;
  mechanism?: string;
  proposal_source?: string;
  rationale?: string;
}

export interface GraphThresholdSummary {
  risk_threshold?: number | null;
  binary_threshold?: number | null;
  approve_below?: number | null;
  deny_above?: number | null;
  escalate_between: number[];
}

export interface GraphStatsSummary {
  role_counts: Record<string, number>;
  type_counts: Record<string, number>;
  positive_edge_count: number;
  negative_edge_count: number;
  avg_edge_confidence: number;
  strongest_edge_strength: number;
  proposal_sources: string[];
}

export interface GraphSummary {
  domain_key: string;
  version: string;
  node_count: number;
  edge_count: number;
  engine: string;
  outcome_nodes: string[];
  thresholds: GraphThresholdSummary;
  stats: GraphStatsSummary;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface IdentifiabilityQueryResult {
  treatment: string;
  outcome: string;
  identifiable: boolean;
  estimand_type: string;
  adjustment_set: string[];
}

export interface IdentifiabilityMeta {
  all_identifiable: boolean;
  dowhy_available: boolean;
  queries_checked: number;
  query_results: IdentifiabilityQueryResult[];
}

export interface GraphVersionItem {
  id: string;
  version: string;
  source_type: string;
  is_active: boolean;
  notes: string | null;
  node_count: number;
  edge_count: number;
  decision_count: number;
  created_at: string;
  metadata_snapshot?: {
    identifiability?: IdentifiabilityMeta;
    observations_actualized?: number;
    source_version?: string;
    [key: string]: unknown;
  } | null;
}

export interface GraphVersionListResponse {
  items: GraphVersionItem[];
}

export interface GraphEdgeDelta {
  source: string;
  target: string;
  old_strength: number | null;
  new_strength: number | null;
  old_confidence: number | null;
  new_confidence: number | null;
}

export interface GraphDiffSummary {
  from_version: string;
  to_version: string;
  added_nodes: string[];
  removed_nodes: string[];
  added_edges: GraphEdgeDelta[];
  removed_edges: GraphEdgeDelta[];
  changed_edges: GraphEdgeDelta[];
}

export interface GraphProposalCandidateItem {
  source: string;
  target: string;
  change_type: "add" | "update";
  score: number;
  support: number;
  proposed_strength: number;
  current_strength: number | null;
  proposed_confidence: number | null;
  current_confidence: number | null;
  direction_confidence: number;
  rationale: string;
  metadata: Record<string, unknown>;
}

export interface GraphProposalSummaryItem {
  id: string;
  domain_key: string;
  proposal_kind: string;
  source_graph_version: string | null;
  algorithm_name: string;
  algorithm_version: string;
  status: string;
  score: number | null;
  candidate_count: number;
  added_edge_count: number;
  updated_edge_count: number;
  created_at: string;
  reviewed_at: string | null;
  promoted_graph_version: string | null;
  promoted_at: string | null;
}

export interface GraphProposalListResponse {
  items: GraphProposalSummaryItem[];
  total: number;
}

export interface GraphProposalDetailResponse {
  id: string;
  domain_key: string;
  proposal_kind: string;
  source_graph_version: string | null;
  source_graph_version_id: string | null;
  algorithm_name: string;
  algorithm_version: string;
  status: string;
  score: number | null;
  candidate_count: number;
  added_edge_count: number;
  updated_edge_count: number;
  created_at: string;
  created_by: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  promoted_graph_version: string | null;
  promoted_graph_version_id: string | null;
  promoted_at: string | null;
  explanation_summary: string | null;
  reviewer_guidance: string | null;
  ambiguity_flags: string[];
  explanation_generated_at: string | null;
  notes: string | null;
  metrics: Record<string, unknown>;
  variable_names: string[];
  candidates: GraphProposalCandidateItem[];
}

export interface GraphProposalResolutionRequest {
  resolution: "approve" | "reject";
  note: string;
}

export interface GraphProposalResolutionResponse {
  status: string;
  review_note: string;
  promoted_graph_version: string | null;
}

export interface GraphProposalExplanationResponse {
  summary: string;
  reviewer_guidance: string;
  ambiguity_flags: string[];
  generated_at: string;
}

export interface GraphVersionQualityItem {
  version_id: string;
  version_label: string;
  source_type: string;
  is_active: boolean;
  node_count: number;
  edge_count: number;
  edge_to_node_ratio: number;
  decision_count: number;
  observed_count: number;
  observed_rate: number;
  benchmark_mode: string;
  benchmark_sources: Record<string, number>;
  observed_adverse_rate: number | null;
  avg_risk_score: number;
  avg_confidence: number;
  review_override_rate: number;
  verifier_disagreement_rate: number;
  calibration_gap: number | null;
  avg_days_to_outcome: number | null;
  promoted_from_version: string | null;
}

export interface GraphQualitySummaryResponse {
  domain_key: string;
  total_versions: number;
  active_version_id: string | null;
  active_version_label: string | null;
  versions: GraphVersionQualityItem[];
}

export interface GraphQualityComparisonResponse {
  baseline_version_id: string;
  candidate_version_id: string;
  baseline_version_label: string;
  candidate_version_label: string;
  decision_count_delta: number;
  observed_rate_delta: number;
  observed_adverse_rate_delta: number | null;
  review_override_rate_delta: number;
  verifier_disagreement_rate_delta: number;
  calibration_gap_delta: number | null;
}

export interface DiscoveryBenchmarkRow {
  algorithm_name: string;
  algorithm_version: string;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  direction_accuracy: number | null;
  shd: number | null;
  true_positive_count: number | null;
  false_positive_count: number | null;
  false_negative_count: number | null;
}

export interface DiscoveryBenchmarkSummary {
  benchmark_id: string;
  domain_key: string;
  rows: DiscoveryBenchmarkRow[];
  best_f1_algorithm: string;
  best_shd_algorithm: string;
}

export interface DiscoveryOverallSummaryRow {
  algorithm_name: string;
  benchmark_count: number;
  avg_precision: number | null;
  avg_recall: number | null;
  avg_f1: number | null;
  avg_direction_accuracy: number | null;
  avg_shd: number | null;
}

export interface DiscoveryBenchmarkReportResponse {
  report_type: string;
  created_at: string;
  algorithms: string[];
  benchmark_ids: string[];
  runtime_overrides: Record<string, unknown>;
  per_benchmark: DiscoveryBenchmarkSummary[];
  overall_summary: DiscoveryOverallSummaryRow[];
}

export interface VerifierCalibrationBucket {
  count: number;
  avg_score: number;
  positive_rate: number;
}

export interface VerifierDomainMetrics {
  sample_count: number;
  positive_rate: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  log_loss: number;
  brier_score: number;
  calibration_gap: number;
  roc_auc: number | null;
  pr_auc: number | null;
  heuristic_disagreement_rate: number | null;
  review_disagreement_rate: number | null;
  observed_outcome_disagreement_rate: number | null;
  false_positive_rate: number | null;
  false_negative_rate: number | null;
  false_flag_rate: number | null;
  missed_risk_rate: number | null;
}

export interface VerifierDomainReport {
  domain_key: string;
  algorithm_version: string;
  metrics: VerifierDomainMetrics;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  label_source_counts: Record<string, number>;
  calibration_buckets: VerifierCalibrationBucket[];
}

export interface VerifierOverallSummary {
  domain_count: number;
  avg_accuracy: number | null;
  avg_precision: number | null;
  avg_recall: number | null;
  avg_f1: number | null;
  avg_log_loss: number | null;
  avg_brier_score: number | null;
  avg_calibration_gap: number | null;
  avg_roc_auc: number | null;
  avg_pr_auc: number | null;
  avg_heuristic_disagreement_rate: number | null;
}

export interface VerifierBenchmarkReportResponse {
  report_type: string;
  created_at: string;
  artifact_path: string | null;
  artifact_catalog_path: string | null;
  dataset_source: string | null;
  dataset_manifest_path: string | null;
  feature_space: string;
  threshold_override: number | null;
  domains: string[];
  skipped_domains: string[];
  overall_summary: VerifierOverallSummary;
  per_domain: VerifierDomainReport[];
  runs: Record<string, unknown>[];
}

export interface VerifierArtifactItem {
  domain_key: string;
  artifact_path: string;
  active: boolean;
  model_type: string | null;
  model_version: string | null;
  feature_space: string | null;
  metrics: Record<string, unknown>;
  metadata: Record<string, unknown>;
}

export interface VerifierArtifactListResponse {
  domain_key: string;
  active_artifact_path: string | null;
  items: VerifierArtifactItem[];
}

export interface EnergyComparisonModelSummary {
  final_train_loss: number | null;
  test_metrics: Record<string, unknown>;
  threshold_calibration: Record<string, unknown>;
  real_validation?: Record<string, unknown>;
  real_test?: Record<string, unknown>;
  robustness_test_metrics?: Record<string, unknown>;
  selected_threshold?: Record<string, unknown>;
}

export interface EnergyComparisonReportResponse {
  report_type: string;
  created_at: string;
  domain_key: string | null;
  dataset_path: string;
  train_pairs: number;
  test_pairs: number;
  models: Record<string, EnergyComparisonModelSummary>;
  promotion_guidance: Record<string, unknown>;
}

export interface ReviewQueueItem {
  db_id: string;
  decision_id: string;
  domain_key: string;
  entity_id: string;
  outcome: string;
  confidence: number;
  default_probability: number;
  review_status: string;
  verifier_flagged: boolean;
  created_at: string;
}

export interface ReviewQueueResponse {
  items: ReviewQueueItem[];
  total: number;
  page: number;
  limit: number;
}

// ── Ops Jobs ──────────────────────────────────────────────────────────────────

export type JobStatus = "pending" | "running" | "done" | "failed";
export type JobType =
  | "graph_learn"
  | "verifier_pipeline"
  | "discovery_benchmark"
  | "verifier_benchmark"
  | "energy_verifier_comparison"
  | "dataset_builder_source_load";

export interface Job {
  id: string;
  job_type: JobType;
  status: JobStatus;
  stage: string | null;
  progress: number;
  params: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface JobListResponse {
  items: Job[];
  total: number;
}

export interface GraphLearnRequest {
  domain_key: string;
  algorithm: "pc" | "ges";
  alpha?: number;
  min_support?: number;
}

export interface VerifierPipelineRequest {
  domain_key: string;
  model_family?: "ebm_classifier" | "ebm_runtime_parity_v1" | "energy_v2_multimodal";
  feature_space?: string | null;
  threshold?: number;
  max_rounds?: number;
  interactions?: number;
  epochs?: number;
  batch_size?: number;
  reasoning_backend?: "hashing_text_batch" | "transformer";
  reasoning_model_name?: string | null;
  activate_on_success?: boolean;
}

export interface BenchmarkRequest {
  domain_key?: string;
  dataset_source?: "legacy_manifest" | "latest_api_export";
}

export interface ReviewDetailResponse {
  decision: DecisionResponse;
  review_status: string;
  review_outcome: "APPROVE" | "DENY" | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  raw_context: Record<string, number> | null;
  canonical_context: Record<string, number>;
}

export interface ReviewResolutionRequest {
  resolution: "APPROVE" | "DENY";
  note: string;
}

export interface ReviewResolutionResponse {
  status: string;
  review_status: string;
  review_outcome: "APPROVE" | "DENY";
}

export interface OutcomeRecordRequest {
  observed_outcome: string;
  note?: string;
  source?: string;
  loss_amount?: number | null;
  days_to_outcome?: number | null;
}

export interface OutcomeBreakdownItem {
  decision_outcome: string;
  total: number;
  with_observed_outcome: number;
  observed_defaults: number;
  observed_non_defaults: number;
}

export interface OutcomeCalibrationBucket {
  bucket_label: string;
  range_min: number;
  range_max: number;
  total: number;
  observed_count: number;
  default_count: number;
  default_rate: number;
}

export interface RecentObservationItem {
  db_id: string;
  decision_id: string;
  entity_id: string;
  model_outcome: string;
  observed_outcome: string;
  observed_at: string | null;
  default_probability: number;
  source: string | null;
}

// ---------------------------------------------------------------------------
// Replay
// ---------------------------------------------------------------------------

export interface ReplayRequest {
  include_counterfactuals?: boolean;
  skip_llm?: boolean;
}

export interface DriftDetails {
  outcome_changed: boolean;
  original_outcome: string;
  replayed_outcome: string;
  probability_delta: number;
  confidence_delta: number;
  graph_version_used: string;
  replay_graph_matches_original: boolean;
  constraint_engine_note: string;
}

export interface ReplayResponse {
  original: DecisionResponse;
  replayed: DecisionResponse;
  drift_detected: boolean;
  drift_details: DriftDetails;
}

export interface OutcomeSummaryResponse {
  total_decisions: number;
  observed_decisions: number;
  observed_rate: number;
  benchmark_mode: string;
  benchmark_sources: Record<string, number>;
  observed_default_count: number;
  observed_non_default_count: number;
  avg_predicted_default_probability: number;
  avg_predicted_default_for_defaults: number | null;
  avg_predicted_default_for_non_defaults: number | null;
  by_model_outcome: OutcomeBreakdownItem[];
  calibration_buckets: OutcomeCalibrationBucket[];
  recent_observations: RecentObservationItem[];
}

export interface DomainFieldMetadata {
  key: string;
  label: string;
  input_type: string;
  default_value: number | string | null;
  min_value: number | null;
  max_value: number | null;
  step: number | null;
  hint: string;
  options?: DomainOptionMetadata[];
}

export interface DomainOptionMetadata {
  value: string;
  label: string;
}

export interface DomainMetadata {
  key: string;
  label: string;
  source_type: string;
  is_promoted: boolean;
  can_delete: boolean;
  can_replace: boolean;
  default_query: string;
  regulatory_mode_default: string;
  decision_semantics: string;
  outcome_labels: string[];
  observed_outcome_options: DomainOptionMetadata[];
  explanation_policy: Record<string, string>;
  fields: DomainFieldMetadata[];
}

export interface DomainListResponse {
  items: DomainMetadata[];
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export type OnboardingSessionStatus =
  | "created"
  | "profiled"
  | "bundled"
  | "pipeline_done"
  | "promoted";

export interface OnboardingSession {
  session_id: string;
  status: OnboardingSessionStatus;
  has_profile: boolean;
  has_bundle: boolean;
  has_pipeline: boolean;
  domain_key: string | null;
  domain_label: string | null;
  row_count: number | null;
  column_count: number | null;
}

export interface OnboardingFieldProfile {
  field_name: string;
  inferred_type: string;
  null_rate: number;
  unique_count: number | null;
  min_value: number | null;
  max_value: number | null;
  sample_values: string[];
  distinct_values_preview: string[];
  warnings: string[];
}

export interface OnboardingTargetCandidate {
  field_name: string;
  score: number;
  reasons: string[];
  label_balance: Record<string, number>;
}

export interface OnboardingUploadResponse {
  session_id: string;
  row_count: number;
  column_count: number;
  fields: OnboardingFieldProfile[];
  target_candidates: OnboardingTargetCandidate[];
  warnings: string[];
}

export interface OnboardingObjective {
  objective_type: "approve_deny" | "risk_prediction" | "escalation" | "custom";
  objective_label: string;
  target_column: string | null;
  adverse_labels: string[];
  positive_labels: string[];
  decision_mode?: "triage" | "binary";
  business_description: string | null;
}

export interface OnboardingBundleRequest {
  domain_key: string;
  domain_label: string;
  objective: OnboardingObjective;
}

export interface OnboardingFieldMapping {
  source_field: string;
  role: string;
  canonical_name: string | null;
  display_label: string | null;
  include_in_runtime_context: boolean;
  actionable?: boolean;
  intervention_candidates?: number[] | null;
  max_recommended_relative_change?: number | null;
  max_allowed_relative_change?: number | null;
  intervention_min_value?: number | null;
  intervention_max_value?: number | null;
  notes?: string | null;
}

export interface OnboardingCanonicalFeature {
  name: string;
  display_label: string | null;
  data_type: string;
  source_fields: string[];
  expression: string | null;
  description: string | null;
  required?: boolean;
  min_value?: number | null;
  max_value?: number | null;
}

export interface OnboardingGraphNode {
  name: string;
  node_type: string;
  node_role: string;
  unit: string | null;
  domain_min: number | null;
  domain_max: number | null;
  source_fields?: string[];
  description: string | null;
}

export interface OnboardingGraphEdge {
  source: string;
  target: string;
  strength: number;
  confidence: number;
  rationale: string | null;
  proposal_source: string;
}

export interface OnboardingGraphSeed {
  target_node: string;
  scm_engine: "scm_v1" | "scm_v2";
  nodes: OnboardingGraphNode[];
  edges: OnboardingGraphEdge[];
  thresholds: OnboardingThresholdPolicy;
  proposal_sources: string[];
  generation_notes: string[];
}

export interface OnboardingValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  field_ref: string | null;
}

export interface OnboardingValidation {
  valid: boolean;
  issue_count: number;
  error_count: number;
  warning_count: number;
  issues: OnboardingValidationIssue[];
}

export interface OnboardingBundle {
  metadata: {
    domain_key: string;
    domain_label: string;
    status: string;
    created_at: string;
    notes: string | null;
    objective: OnboardingObjective;
  };
  raw_schema: OnboardingFieldProfile[];
  field_mappings: OnboardingFieldMapping[];
  canonical_features: OnboardingCanonicalFeature[];
  graph_seed: OnboardingGraphSeed;
}

export interface OnboardingBundleResponse {
  session_id: string;
  bundle: OnboardingBundle;
  validation: OnboardingValidation;
  session_state_hash: string;
}

export type OnboardingAIReviewPass = "template_seed" | "selected_graph";
export type OnboardingAIReviewSuggestionType =
  | "advisory_note"
  | "update_field_mapping"
  | "add_canonical_feature"
  | "update_canonical_feature"
  | "remove_canonical_feature"
  | "add_graph_node"
  | "update_graph_node"
  | "remove_graph_node"
  | "add_graph_edge"
  | "update_graph_edge"
  | "remove_graph_edge"
  | "update_thresholds";

export interface OnboardingAIReviewCanonicalFeaturePatch {
  name: string;
  display_label: string | null;
  data_type: "number" | "boolean" | "categorical";
  source_fields: string[];
  expression: string | null;
  description: string | null;
  required: boolean;
  min_value: number | null;
  max_value: number | null;
}

export interface OnboardingAIReviewGraphNodePatch {
  name: string;
  node_type: "observed" | "derived" | "latent" | "target";
  node_role: "baseline" | "behavior" | "state" | "derived" | "latent" | "target" | "generic";
  aggregation_mode: "mean" | "noisy_or" | "gate" | null;
  unit: string | null;
  domain_min: number | null;
  domain_max: number | null;
  source_fields: string[];
  description: string | null;
}

export interface OnboardingAIReviewGraphEdgePatch {
  source: string;
  target: string;
  strength: number;
  confidence: number;
  mechanism_type: "linear" | "sigmoid" | "threshold" | "interaction" | null;
  mechanism_params: Record<string, number>;
  rationale: string | null;
  proposal_source: string;
}

export interface OnboardingAIReviewThresholdPatch {
  risk_threshold: number | null;
  binary_threshold: number | null;
  approve_below: number | null;
  deny_above: number | null;
  escalate_between: number[];
  threshold_objective_pack: "current_default" | "balanced_general" | "recall_priority" | "precision_guarded" | null;
  manual_lock: boolean | null;
}

export interface OnboardingAIReviewFieldMappingPatch {
  source_field: string;
  role: "input" | "target" | "metadata" | "ignore";
  canonical_name: string | null;
  display_label: string | null;
  include_in_runtime_context: boolean;
  actionable: boolean;
  actionability_class: string | null;
  intervention_candidates: number[] | null;
  allowed_intervention_values: string[] | null;
  intervention_cost: number;
  max_recommended_relative_change: number | null;
  max_allowed_relative_change: number | null;
  intervention_min_value: number | null;
  intervention_max_value: number | null;
  allow_compound: boolean;
  notes: string | null;
}

export interface OnboardingAIReviewSuggestion {
  suggestion_id: string;
  review_pass: OnboardingAIReviewPass;
  suggestion_type: OnboardingAIReviewSuggestionType;
  severity: "info" | "warning" | "critical";
  title: string;
  summary: string;
  rationale: string;
  confidence: number;
  advisory_only: boolean;
  requires_pipeline_rerun: boolean;
  current_field_mapping_source_field: string | null;
  current_feature_name: string | null;
  current_node_name: string | null;
  current_edge: { source: string; target: string } | null;
  field_mapping_patch: OnboardingAIReviewFieldMappingPatch | null;
  feature_patch: OnboardingAIReviewCanonicalFeaturePatch | null;
  node_patch: OnboardingAIReviewGraphNodePatch | null;
  edge_patch: OnboardingAIReviewGraphEdgePatch | null;
  threshold_patch: OnboardingAIReviewThresholdPatch | null;
  evidence_refs: string[];
}

export interface OnboardingAIReviewSuggestionGroup {
  group_id: string;
  review_pass: OnboardingAIReviewPass;
  title: string;
  summary: string;
  rationale: string;
  confidence: number;
  advisory_only: boolean;
  requires_pipeline_rerun: boolean;
  suggestion_ids: string[];
}

export interface OnboardingAIReviewResponse {
  review_pass: OnboardingAIReviewPass;
  provider: string;
  model: string;
  session_state_hash: string;
  prompt_version: string;
  notes: string[];
  fallback_reason: string | null;
  suggestions: OnboardingAIReviewSuggestion[];
  suggestion_groups: OnboardingAIReviewSuggestionGroup[];
}

export interface OnboardingAIReviewDecisionRequest {
  review_pass: OnboardingAIReviewPass;
  session_state_hash: string;
  decision: "approved" | "rejected";
  suggestion?: OnboardingAIReviewSuggestion | null;
  suggestion_group?: OnboardingAIReviewSuggestionGroup | null;
  grouped_suggestions?: OnboardingAIReviewSuggestion[];
  decision_note?: string | null;
}

export interface OnboardingAIReviewDecisionResponse {
  session_id: string;
  review_pass: OnboardingAIReviewPass;
  decision: "approved" | "rejected";
  applied: boolean;
  requires_pipeline_rerun: boolean;
  bundle_updated: boolean;
  pipeline_cleared: boolean;
  session_state_hash: string;
  event_id: number;
  applied_suggestion_ids: string[];
  bundle: OnboardingBundle | null;
  validation: OnboardingValidation | null;
}

export interface OnboardingAIRestoreResponse {
  session_id: string;
  restored_from_event_id: number;
  bundle: OnboardingBundle;
  validation: OnboardingValidation;
  pipeline_cleared: boolean;
  session_state_hash: string;
}

export interface OnboardingAIReviewHistoryItem {
  id: number;
  review_pass: OnboardingAIReviewPass;
  suggestion_id: string;
  decision: "approved" | "rejected";
  applied: boolean;
  requires_pipeline_rerun: boolean;
  session_state_hash: string;
  event_kind: "suggestion" | "group" | "restore";
  display_title: string;
  display_summary: string | null;
  advisory_only: boolean;
  restored_from_event_id: number | null;
  suggestion: OnboardingAIReviewSuggestion | null;
  suggestion_group: OnboardingAIReviewSuggestionGroup | null;
  decision_note: string | null;
  created_by_email: string | null;
  created_at: string;
}

export interface OnboardingAIReviewHistoryResponse {
  items: OnboardingAIReviewHistoryItem[];
}

export interface OnboardingProposalCandidate {
  source: string;
  target: string;
  proposed_strength: number;
  direction_confidence: number;
  score: number;
  support: number;
  rationale: string;
}

export interface OnboardingPipelineRunRequest {
  run_llm?: boolean;
  run_pc?: boolean;
  run_ges?: boolean;
  run_fges?: boolean;
  run_mmhc?: boolean;
  run_rfci?: boolean;
  run_gfci?: boolean;
}

export interface OnboardingProposalEngineResult {
  engine_key: string;
  algorithm_name: string;
  candidate_count: number;
  candidates: OnboardingProposalCandidate[];
  notes: string[];
}

export interface OnboardingEngineReport {
  engine_key: string;
  algorithm_name: string;
  enabled: boolean;
  attempted: boolean;
  succeeded: boolean;
  status: string;
  candidate_count: number;
  runtime_ms: number | null;
  error: string | null;
  notes: string[];
}

export interface OnboardingMergeDisposition {
  source: string;
  target: string;
  action: "accepted_add" | "accepted_update" | "rejected";
  reason: string;
  score: number;
  support: number;
  direction_confidence: number;
}

export interface OnboardingMergeReport {
  candidate_count: number;
  accepted_add_count: number;
  accepted_update_count: number;
  rejected_count: number;
  dispositions: OnboardingMergeDisposition[];
}

export interface OnboardingConstraintIssue {
  severity: "warning" | "error";
  code: string;
  message: string;
  source: string | null;
  target: string | null;
}

export interface OnboardingConstraintReport {
  valid: boolean;
  removed_edge_count: number;
  removed_node_count: number;
  warning_count: number;
  error_count: number;
  retained_edge_count: number;
  retained_node_count: number;
  edge_to_node_ratio: number;
  direct_target_parents: string[];
  issues: OnboardingConstraintIssue[];
}

export interface OnboardingVariantReport {
  variant_name: string;
  selection_score: number;
  direct_accuracy: number | null;
  benchmark_coverage_rate: number;
  escalation_rate: number;
  stability_penalty: number;
  complexity_penalty: number;
  plausibility_penalty: number;
  node_count: number;
  edge_count: number;
}

export interface OnboardingThresholdPolicy {
  risk_threshold: number | null;
  binary_threshold: number | null;
  approve_below: number | null;
  deny_above: number | null;
  escalate_between: number[];
  threshold_objective_pack: "current_default" | "balanced_general" | "recall_priority" | "precision_guarded";
  manual_lock: boolean;
}

export interface OnboardingThresholdCalibrationCandidate {
  risk_threshold: number | null;
  binary_threshold: number | null;
  approve_below: number | null;
  deny_above: number | null;
  escalate_between: number[];
  threshold_objective_pack: "current_default" | "balanced_general" | "recall_priority" | "precision_guarded";
  manual_lock: boolean;
  selection_score: number;
  direct_accuracy: number;
  escalation_rate: number;
  false_approve_rate: number;
  false_deny_rate: number;
  precision: number | null;
  recall: number | null;
  specificity: number | null;
  balanced_accuracy: number | null;
  f1: number | null;
  adverse_prevalence: number | null;
  adverse_count: number;
  non_adverse_count: number;
  benchmark_covered_count: number;
}

export interface OnboardingThresholdCalibrationReport {
  applied: boolean;
  strategy: string;
  benchmark_covered_count: number;
  evaluated_candidate_count: number;
  selected_thresholds: OnboardingThresholdPolicy;
  selection_reason: string;
  selected_metrics: OnboardingThresholdCalibrationCandidate | null;
  top_candidates: OnboardingThresholdCalibrationCandidate[];
}

export interface OnboardingParameterLearningReport {
  applied: boolean;
  accepted: boolean;
  strategy: string;
  target_node: string;
  parent_count: number;
  training_row_count: number;
  validation_row_count: number;
  baseline_selection_score: number | null;
  learned_selection_score: number | null;
  selection_reason: string;
  original_target_strengths: Record<string, number>;
  learned_target_strengths: Record<string, number>;
}

export interface OnboardingRiskMetrics {
  threshold: number;
  accuracy: number;
  false_positive_count: number;
  false_negative_count: number;
  true_positive_count: number;
  true_negative_count: number;
  precision: number;
  recall: number;
  specificity: number;
  balanced_accuracy: number;
  f1: number;
  adverse_prevalence: number;
  adverse_count: number;
  non_adverse_count: number;
  avg_risk_score: number;
  avg_risk_for_adverse: number;
  avg_risk_for_non_adverse: number;
}

export interface OnboardingOfflineEvaluationReport {
  report_type: string;
  created_at: string;
  domain_key: string;
  domain_label: string;
  objective_type: string;
  dataset_path: string;
  row_count: number;
  benchmark_covered_count: number;
  benchmark_coverage_rate: number;
  benchmark_distribution: Record<string, number>;
  predicted_outcome_distribution: Record<string, number>;
  escalation_rate: number;
  direct_accuracy: number | null;
  confusion_by_benchmark: Record<string, Record<string, number>>;
  risk_metrics: OnboardingRiskMetrics;
  calibration_buckets: Record<string, unknown>[];
  graph_summary: Record<string, unknown>;
  validation: Record<string, unknown>;
}

export interface OnboardingPipelineResponse {
  session_id: string;
  record_count: number;
  benchmark_covered_count: number;
  // Proposals
  proposal_engines: OnboardingProposalEngineResult[];
  engine_reports: OnboardingEngineReport[];
  llm_candidate_count: number;
  pc_candidate_count: number;
  ges_candidate_count: number;
  llm_candidates: OnboardingProposalCandidate[];
  pc_candidates: OnboardingProposalCandidate[];
  ges_candidates: OnboardingProposalCandidate[];
  llm_notes: string[];
  pc_notes: string[];
  ges_notes: string[];
  // Merge
  merge_report: OnboardingMergeReport;
  merged_edge_count: number;
  merged_edges: OnboardingGraphEdge[];
  // Constraints
  constraint_report: OnboardingConstraintReport;
  constrained_edge_count: number;
  constrained_edges: OnboardingGraphEdge[];
  // Gate
  auto_selected_variant: string;
  auto_selection_reason: string;
  manual_selected_variant: string | null;
  selection_mode: string;
  selected_variant: string;
  selection_reason: string;
  variant_reports: OnboardingVariantReport[];
  parameter_learning?: OnboardingParameterLearningReport | null;
  threshold_calibration: OnboardingThresholdCalibrationReport;
  selected_thresholds: OnboardingThresholdPolicy;
  evaluation_splits: {
    total_count: number;
    train_count: number;
    validation_count: number;
    test_count: number;
    train_ratio: number;
    validation_ratio: number;
    test_ratio: number;
  };
  development_accuracy: number | null;
  calibrated_final_accuracy: number | null;
  held_out_test_accuracy: number | null;
  held_out_test_report: OnboardingOfflineEvaluationReport;
  // Selected graph
  selected_nodes: OnboardingGraphNode[];
  selected_edges: OnboardingGraphEdge[];
  selected_target_node: string;
}

export interface OnboardingPromotionReplay {
  imported_count: number;
  reviewed_count: number;
  observed_count: number;
  skipped_count: number;
}

export interface OnboardingPromotionResponse {
  session_id: string;
  domain_key: string;
  domain_label: string;
  graph_version: string;
  promoted_at: string;
  manifest_path: string;
  graph_path: string;
  holdout_replay: OnboardingPromotionReplay;
}

export interface OnboardingVariantSelectionRequest {
  variant_name: string;
}

export interface DomainDeleteResponse {
  domain_key: string;
  deleted: boolean;
}

// ─── Dataset Builder ──────────────────────────────────────────────────────────

export type DBSessionStatus =
  | "created"
  | "source_loaded"
  | "llm_proposed"
  | "benchmark_approved"
  | "preview_ready"
  | "exported";

export interface DBColumnInfo {
  name: string;
  type: "integer" | "real" | "text" | "blob" | "unknown";
  nullable: boolean;
  sample_values: (string | number | null)[];
  null_rate: number;
  unique_count: number;
}

export interface DBTableInfo {
  name: string;
  row_count: number;
  columns: DBColumnInfo[];
}

export interface DBSchemaInfo {
  tables: DBTableInfo[];
  source_type: string;
  parsed_at: string;
  relationships?: DBSchemaRelationship[];
  warnings?: string[];
}

export interface DBObjectiveInput {
  case_description: string;
  decision_point: string;
  prediction_target: string;
  has_ground_truth: boolean;
  ground_truth_column?: string | null;
  ground_truth_table?: string | null;
  adverse_values: string[];
  operator_action?: string | null;
  decision_object?: string | null;
  preferred_entities?: string[];
}

export interface DBDatabaseSourceRequest {
  database_url: string;
  include_tables?: string[];
  source_schema?: string | null;
  chunk_size?: number;
}

export interface DBLocalFileSourceRequest {
  file_path: string;
}

export interface DBSchemaRelationship {
  from_table: string;
  from_column: string;
  to_table: string;
  to_column: string;
  confidence: string;
  rationale: string;
}

export interface DBDerivedFeatureSpec {
  alias: string;
  sql_expression: string;
  source_columns: string[];
  rationale: string;
  feature_type: string;
  leakage_risk: string;
}

export interface DBBenchmarkCandidate {
  name: string;
  sql_condition: string;
  rationale: string;
  risk: string;
}

export interface DBMissingInfoPrompt {
  question: string;
  rationale: string;
  severity: string;
}

export interface DBLLMProposal {
  grain_table: string;
  entity_key_column: string;
  timestamp_column?: string | null;
  feature_columns: string[];
  join_sql?: string | null;
  derived_features?: DBDerivedFeatureSpec[];
  benchmark_rule_description: string;
  benchmark_sql_condition: string;
  benchmark_candidates?: DBBenchmarkCandidate[];
  grain_candidates?: string[];
  unresolved_questions?: DBMissingInfoPrompt[];
  validation_focus?: string[];
  assumptions: string;
  confidence: "high" | "medium" | "low";
}

export interface DBBenchmarkApproval {
  grain_table: string;
  entity_key_column: string;
  timestamp_column?: string | null;
  feature_columns: string[];
  benchmark_sql_condition: string;
  join_sql?: string | null;
  derived_features?: DBDerivedFeatureSpec[];
}

export interface DBValidationReport {
  total_rows: number;
  adverse_count: number;
  non_adverse_count: number;
  adverse_rate: number;
  duplicate_entity_ids: number;
  null_rates: Record<string, number>;
  warnings: string[];
  errors: string[];
  benchmark_coverage: number;
  suspicious_feature_columns: string[];
  timestamp_candidates: string[];
}

export interface DBPreviewResult {
  columns: string[];
  rows: (string | number | null)[][];
  validation: DBValidationReport;
}

export interface DatasetBuilderSession {
  session_id: string;
  status: DBSessionStatus;
  created_at: string;
  updated_at: string;
  created_by?: string;
  schema_info?: DBSchemaInfo | null;
  objective?: DBObjectiveInput | null;
  llm_proposal?: DBLLMProposal | null;
  approved_config?: DBBenchmarkApproval | null;
  validation?: DBValidationReport | null;
  export_row_count?: number | null;
}

export interface DBOnboardingHandoffResponse {
  onboarding_session: OnboardingSession;
  row_count: number;
  column_count: number;
}

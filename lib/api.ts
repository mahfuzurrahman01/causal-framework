import type {
  AuthSessionResponse,
  AuditedSCMReportResponse,
  AuditItem,
  BenchmarkRequest,
  BootstrapAdminRequest,
  BootstrapStatusResponse,
  CausalQueryEvaluationReportResponse,
  CSMLReportResponse,
  CausalQueryRequest,
  CausalQueryResponse,
  CreatedUserResponse,
  CreateUserRequest,
  DecisionListResponse,
  OutcomeRecordRequest,
  OutcomeSummaryResponse,
  DecisionRequest,
  DecisionResponse,
  DomainListResponse,
  DomainMetadata,
  GraphDiffSummary,
  GraphLearnRequest,
  DiscoveryBenchmarkReportResponse,
  EnergyComparisonReportResponse,
  VerifierArtifactListResponse,
  VerifierBenchmarkReportResponse,
  GraphQualityComparisonResponse,
  GraphQualitySummaryResponse,
  GraphProposalDetailResponse,
  GraphProposalExplanationResponse,
  GraphProposalListResponse,
  GraphProposalResolutionRequest,
  GraphProposalResolutionResponse,
  GraphSummary,
  GraphVersionListResponse,
  Job,
  JobListResponse,
  ChangePasswordRequest,
  OnboardingBundleRequest,
  OnboardingBundleResponse,
  OnboardingAIReviewDecisionRequest,
  OnboardingAIReviewDecisionResponse,
  OnboardingAIReviewHistoryResponse,
  OnboardingAIReviewResponse,
  OnboardingPipelineResponse,
  OnboardingPipelineRunRequest,
  OnboardingPromotionResponse,
  OnboardingVariantSelectionRequest,
  OnboardingSession,
  OnboardingUploadResponse,
  ReplayRequest,
  ReplayResponse,
  ReviewDetailResponse,
  ReviewQueueResponse,
  ReviewResolutionRequest,
  ReviewResolutionResponse,
  PlatformTenantAdminCreateRequest,
  PlatformTenantAdminCreateResponse,
  PlatformTenantCreateRequest,
  PlatformTenantCreateResponse,
  PlatformTenantListResponse,
  ResetPasswordRequest,
  UserListResponse,
  VerifierPipelineRequest,
  DatasetBuilderSession,
  DBObjectiveInput,
  DBDatabaseSourceRequest,
  DBLocalFileSourceRequest,
  DBBenchmarkApproval,
  DBPreviewResult,
  DBSchemaInfo,
  DBOnboardingHandoffResponse,
} from "./types";
import { beginTrackedRequest, endTrackedRequest } from "./requestProgress";

type RequestTrackingOptions = {
  trackProgress?: boolean;
};

function resolveApiBase(): string {
  if (typeof window !== "undefined") {
    const browserHost = window.location.hostname;
    const envBase = process.env.NEXT_PUBLIC_API_URL;
    if (envBase) {
      try {
        const parsed = new URL(envBase);
        if (isLoopbackHost(parsed.hostname) && isLoopbackHost(browserHost)) {
          parsed.hostname = browserHost;
          return parsed.toString().replace(/\/$/, "");
        }
        return envBase;
      } catch {
        return envBase;
      }
    }
    return `${window.location.protocol}//${browserHost}:8000`;
  }
  return process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

const BASE = resolveApiBase();
const NGROK_SKIP_WARNING_HEADER = "ngrok-skip-browser-warning";

let refreshPromise: Promise<boolean> | null = null;

function shouldBypassNgrokWarning(baseUrl: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    return hostname.endsWith(".ngrok-free.dev") || hostname.endsWith(".ngrok.app") || hostname.endsWith(".ngrok.dev");
  } catch {
    return false;
  }
}

function buildApiHeaders(initHeaders?: HeadersInit, hasJsonBody = false): Headers {
  const headers = new Headers(initHeaders ?? {});
  if (hasJsonBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (shouldBypassNgrokWarning(BASE) && !headers.has(NGROK_SKIP_WARNING_HEADER)) {
    headers.set(NGROK_SKIP_WARNING_HEADER, "1");
  }
  return headers;
}

function redirectToLogin() {
  if (typeof window !== "undefined") {
    window.location.href = "/login";
  }
}

async function refreshSession(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }
  beginTrackedRequest();
  refreshPromise = fetch(`${BASE}/v1/auth/refresh`, {
    method: "POST",
    headers: buildApiHeaders(),
    credentials: "include",
    cache: "no-store",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshPromise = null;
      endTrackedRequest();
    });
  return refreshPromise;
}

async function upload<T>(
  path: string,
  formData: FormData,
  allowRefresh = true,
  tracking: RequestTrackingOptions = {},
): Promise<T> {
  const trackProgress = tracking.trackProgress ?? true;
  if (trackProgress) beginTrackedRequest();
  try {
    const response = await fetch(`${BASE}/v1${path}`, {
      method: "POST",
      headers: buildApiHeaders(),
      credentials: "include",
      body: formData,
      cache: "no-store",
    });
    if (response.status === 401) {
      if (path === "/auth/login") {
        throw new Error("Email or password is incorrect. Please check your details and try again.");
      }
      if (allowRefresh && !path.startsWith("/auth/")) {
        const refreshed = await refreshSession();
        if (refreshed) {
          return upload<T>(path, formData, false, tracking);
        }
      }
      redirectToLogin();
      throw new Error("Unauthenticated");
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.detail ?? `HTTP ${response.status}`);
    }
    return response.json();
  } finally {
    if (trackProgress) endTrackedRequest();
  }
}

async function req<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
  tracking: RequestTrackingOptions = {},
): Promise<T> {
  const trackProgress = tracking.trackProgress ?? true;
  if (trackProgress) beginTrackedRequest();
  try {
    const headers = buildApiHeaders(init.headers, typeof init.body === "string");
    const response = await fetch(`${BASE}/v1${path}`, {
      ...init,
      headers,
      credentials: "include",
      cache: "no-store",
    });

    if (response.status === 401) {
      if (allowRefresh && !path.startsWith("/auth/")) {
        const refreshed = await refreshSession();
        if (refreshed) {
          return req<T>(path, init, false, tracking);
        }
      }
      redirectToLogin();
      throw new Error("Unauthenticated");
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.detail ?? `HTTP ${response.status}`);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  } finally {
    if (trackProgress) endTrackedRequest();
  }
}

export const api = {
  auth: {
    bootstrapStatus: () => req<BootstrapStatusResponse>("/auth/bootstrap-status", {}, false),
    bootstrapAdmin: (body: BootstrapAdminRequest) =>
      req<AuthSessionResponse>("/auth/bootstrap-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }, false),
    login: (email: string, password: string) =>
      req<AuthSessionResponse>("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      }, false),
    session: () => req<AuthSessionResponse>("/auth/session"),
    refresh: () => req<AuthSessionResponse>("/auth/refresh", { method: "POST" }, false),
    logout: () => req<{ status: string }>("/auth/logout", { method: "POST" }, false),
    createUser: (body: CreateUserRequest) =>
      req<CreatedUserResponse>("/auth/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    listUsers: () => req<UserListResponse>("/auth/users"),
    changePassword: (body: ChangePasswordRequest) =>
      req<{ status: string }>("/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    resetUserPassword: (userId: string, body: ResetPasswordRequest) =>
      req<{ status: string }>(`/auth/users/${encodeURIComponent(userId)}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
  },
  platform: {
    listTenants: () => req<PlatformTenantListResponse>("/platform/tenants"),
    createTenant: (body: PlatformTenantCreateRequest) =>
      req<PlatformTenantCreateResponse>("/platform/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    createTenantAdmin: (tenantId: string, body: PlatformTenantAdminCreateRequest) =>
      req<PlatformTenantAdminCreateResponse>(`/platform/tenants/${encodeURIComponent(tenantId)}/admins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
  },
  domains: {
    list: (tracking: RequestTrackingOptions = {}) => req<DomainListResponse>("/domains", {}, true, tracking),
    get: (domainKey: string) => req<DomainMetadata>(`/domains/${encodeURIComponent(domainKey)}`),
    delete: (domainKey: string) => req<import("./types").DomainDeleteResponse>(`/domains/${encodeURIComponent(domainKey)}`, {
      method: "DELETE",
    }),
  },
  decisions: {
    query: (body: DecisionRequest) =>
      req<DecisionResponse>("/decisions/query", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    list: (params?: { page?: number; limit?: number; domain_key?: string; outcome?: string; flagged?: boolean }) => {
      const qs = new URLSearchParams(
        Object.entries(params ?? {})
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [key, String(value)]),
      ).toString();
      return req<DecisionListResponse>(`/decisions${qs ? `?${qs}` : ""}`);
    },
    get: (dbId: string) => req<DecisionResponse>(`/decisions/${dbId}`),
    recordOutcome: (dbId: string, body: OutcomeRecordRequest) =>
      req<{ status: string }>(`/decisions/${dbId}/outcome`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    replay: (dbId: string, body: ReplayRequest = {}) =>
      req<ReplayResponse>(`/decisions/${dbId}/replay`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  },
  outcomes: {
    summary: (domainKey?: string) =>
      req<OutcomeSummaryResponse>(`/outcomes/summary${domainKey ? `?domain_key=${encodeURIComponent(domainKey)}` : ""}`),
  },
  graph: {
    get: (domainKey?: string) =>
      req<GraphSummary>(`/graph${domainKey ? `?domain_key=${encodeURIComponent(domainKey)}` : ""}`),
    query: (body: CausalQueryRequest) =>
      req<CausalQueryResponse>("/graph/query", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    getQuery: (queryId: string) => req<CausalQueryResponse>(`/graph/query/${queryId}`),
    listVersions: (domainKey?: string) =>
      req<GraphVersionListResponse>(`/graph/versions${domainKey ? `?domain_key=${encodeURIComponent(domainKey)}` : ""}`),
    getVersion: (versionId: string) => req<GraphSummary>(`/graph/versions/${versionId}`),
    diff: (fromVersionId: string, toVersionId: string) =>
      req<GraphDiffSummary>(
        `/graph/diff?from_version_id=${encodeURIComponent(fromVersionId)}&to_version_id=${encodeURIComponent(toVersionId)}`,
      ),
    quality: (domainKey?: string) =>
      req<GraphQualitySummaryResponse>(`/graph/quality${domainKey ? `?domain_key=${encodeURIComponent(domainKey)}` : ""}`),
    qualityCompare: (baselineVersionId: string, candidateVersionId: string) =>
      req<GraphQualityComparisonResponse>(
        `/graph/quality/compare?baseline_version_id=${encodeURIComponent(baselineVersionId)}&candidate_version_id=${encodeURIComponent(candidateVersionId)}`,
      ),
  },
  evaluation: {
    discoveryReport: () => req<DiscoveryBenchmarkReportResponse>("/evaluation/discovery-report"),
    verifierReport: () => req<VerifierBenchmarkReportResponse>("/evaluation/verifier-report"),
    energyReport: (domainKey: string) =>
      req<EnergyComparisonReportResponse>(`/evaluation/energy-report?domain_key=${encodeURIComponent(domainKey)}`),
    causalQueryReport: (domainKey?: string) =>
      req<CausalQueryEvaluationReportResponse>(`/evaluation/causal-query-report${domainKey ? `?domain_key=${encodeURIComponent(domainKey)}` : ""}`),
    verifierArtifacts: (domainKey: string) =>
      req<VerifierArtifactListResponse>(`/evaluation/verifier-artifacts?domain_key=${encodeURIComponent(domainKey)}`),
    auditedScmReport: (domainKey: string) =>
      req<AuditedSCMReportResponse>(`/evaluation/audited-scm-report?domain_key=${encodeURIComponent(domainKey)}`),
    csmlReport: (domainKey: string) =>
      req<CSMLReportResponse>(`/evaluation/csml-report?domain_key=${encodeURIComponent(domainKey)}`),
  },
  graphProposals: {
    list: (params?: { domain_key?: string; status?: string }) => {
      const qs = new URLSearchParams(
        Object.entries(params ?? {})
          .filter(([, value]) => value !== undefined && value !== "")
          .map(([key, value]) => [key, String(value)]),
      ).toString();
      return req<GraphProposalListResponse>(`/graph-proposals${qs ? `?${qs}` : ""}`);
    },
    get: (proposalId: string) => req<GraphProposalDetailResponse>(`/graph-proposals/${proposalId}`),
    resolve: (proposalId: string, body: GraphProposalResolutionRequest) =>
      req<GraphProposalResolutionResponse>(`/graph-proposals/${proposalId}/resolve`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    explain: (proposalId: string) =>
      req<GraphProposalExplanationResponse>(`/graph-proposals/${proposalId}/explain`, {
        method: "POST",
      }),
  },
  audit: {
    get: (dbId: string) => req<AuditItem[]>(`/audit/decisions/${dbId}`),
  },
  reviews: {
    list: (params?: { page?: number; limit?: number; domain_key?: string; status?: string }) => {
      const qs = new URLSearchParams(
        Object.entries(params ?? {})
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [key, String(value)]),
      ).toString();
      return req<ReviewQueueResponse>(`/reviews/queue${qs ? `?${qs}` : ""}`);
    },
    get: (dbId: string) => req<ReviewDetailResponse>(`/reviews/${dbId}`),
    resolve: (dbId: string, body: ReviewResolutionRequest) =>
      req<ReviewResolutionResponse>(`/reviews/${dbId}/resolve`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  },
  onboarding: {
    createSession: () =>
      req<OnboardingSession>("/onboarding/sessions", { method: "POST" }),
    listSessions: () =>
      req<{ sessions: OnboardingSession[] }>("/onboarding/sessions"),
    getSession: (sessionId: string) =>
      req<OnboardingSession>(`/onboarding/sessions/${sessionId}`),
    deleteSession: (sessionId: string) =>
      req<void>(`/onboarding/sessions/${sessionId}`, { method: "DELETE" }),
    uploadCsv: (sessionId: string, file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return upload<OnboardingUploadResponse>(`/onboarding/sessions/${sessionId}/upload`, fd);
    },
    getProfile: (sessionId: string) =>
      req<OnboardingUploadResponse>(`/onboarding/sessions/${sessionId}/profile`),
    generateBundle: (sessionId: string, body: OnboardingBundleRequest) =>
      req<OnboardingBundleResponse>(`/onboarding/sessions/${sessionId}/bundle`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    suggestTemplate: (sessionId: string) =>
      req<OnboardingAIReviewResponse>(`/onboarding/sessions/${sessionId}/ai/suggest-template`, {
        method: "POST",
      }),
    suggestImprovements: (sessionId: string) =>
      req<OnboardingAIReviewResponse>(`/onboarding/sessions/${sessionId}/ai/suggest-improvements`, {
        method: "POST",
      }),
    decideAIReview: (sessionId: string, body: OnboardingAIReviewDecisionRequest) =>
      req<OnboardingAIReviewDecisionResponse>(`/onboarding/sessions/${sessionId}/ai/decisions`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    getAIReviewHistory: (sessionId: string) =>
      req<OnboardingAIReviewHistoryResponse>(`/onboarding/sessions/${sessionId}/ai/history`),
    restoreLastAIVersion: (sessionId: string, body: { session_state_hash: string }) =>
      req<import("./types").OnboardingAIRestoreResponse>(`/onboarding/sessions/${sessionId}/ai/restore-last`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    updateBundle: (sessionId: string, body: Record<string, unknown>) =>
      req<OnboardingBundleResponse>(`/onboarding/sessions/${sessionId}/bundle`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    runPipeline: (sessionId: string, body: OnboardingPipelineRunRequest = {}) =>
      req<OnboardingPipelineResponse>(`/onboarding/sessions/${sessionId}/pipeline`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    selectPipelineVariant: (sessionId: string, body: OnboardingVariantSelectionRequest) =>
      req<OnboardingPipelineResponse>(`/onboarding/sessions/${sessionId}/pipeline/select-variant`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    promote: (sessionId: string, body: { confirmation: boolean; import_holdout_history: boolean; replace_existing?: boolean; selected_variant_override?: string }) =>
      req<OnboardingPromotionResponse>(`/onboarding/sessions/${sessionId}/promote`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    getBundle: (sessionId: string) =>
      req<OnboardingBundleResponse>(`/onboarding/sessions/${sessionId}/bundle`),
    getPipeline: (sessionId: string) =>
      req<OnboardingPipelineResponse>(`/onboarding/sessions/${sessionId}/pipeline`),
  },
  ops: {
    listJobs: (limit = 50) => req<JobListResponse>(`/ops/jobs?limit=${limit}`),
    getJob: (jobId: string) => req<Job>(`/ops/jobs/${jobId}`),
    triggerGraphLearn: (body: GraphLearnRequest) =>
      req<Job>("/ops/graph/learn", { method: "POST", body: JSON.stringify(body) }),
    triggerVerifierPipeline: (body: VerifierPipelineRequest) =>
      req<Job>("/ops/verifier/pipeline", { method: "POST", body: JSON.stringify(body) }),
    activateVerifierArtifact: (body: { domain_key: string; artifact_path: string }) =>
      req<Job>("/ops/verifier/activate", { method: "POST", body: JSON.stringify(body) }),
    triggerDiscoveryBenchmark: (body: BenchmarkRequest = {}) =>
      req<Job>("/ops/evaluation/discovery-benchmark", { method: "POST", body: JSON.stringify(body) }),
    triggerVerifierBenchmark: (body: BenchmarkRequest = {}) =>
      req<Job>("/ops/evaluation/verifier-benchmark", { method: "POST", body: JSON.stringify(body) }),
    triggerEnergyVerifierComparison: (body: BenchmarkRequest) =>
      req<Job>("/ops/evaluation/energy-comparison", { method: "POST", body: JSON.stringify(body) }),
    triggerCausalQueryEvaluation: (body: BenchmarkRequest = {}) =>
      req<Job>("/ops/evaluation/causal-query-evaluation", { method: "POST", body: JSON.stringify(body) }),
  },

  datasetBuilder: {
    createSession: () =>
      req<DatasetBuilderSession>("/dataset-builder/sessions", { method: "POST" }),
    listSessions: () =>
      req<{ sessions: DatasetBuilderSession[] }>("/dataset-builder/sessions"),
    getSession: (id: string) =>
      req<DatasetBuilderSession>(`/dataset-builder/sessions/${id}`),
    deleteSession: (id: string) =>
      req<{ deleted: boolean }>(`/dataset-builder/sessions/${id}`, { method: "DELETE" }),
    uploadSource: (id: string, file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return upload<{ schema: DBSchemaInfo; parse_warnings: string[] }>(
        `/dataset-builder/sessions/${id}/source`,
        fd,
      );
    },
    loadDatabaseSource: (id: string, body: DBDatabaseSourceRequest) =>
      req<{ schema: DBSchemaInfo; parse_warnings: string[] }>(
        `/dataset-builder/sessions/${id}/source/database-url`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    startDatabaseSourceLoad: (id: string, body: DBDatabaseSourceRequest) =>
      req<Job>(
        `/dataset-builder/sessions/${id}/source/database-url/start`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    loadLocalFileSource: (id: string, body: DBLocalFileSourceRequest) =>
      req<{ schema: DBSchemaInfo; parse_warnings: string[] }>(
        `/dataset-builder/sessions/${id}/source/local-path`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    analyze: (id: string, body: DBObjectiveInput) =>
      req<{ proposal: import("./types").DBLLMProposal }>(
        `/dataset-builder/sessions/${id}/analyze`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    approve: (id: string, body: DBBenchmarkApproval) =>
      req<{ approved: boolean }>(
        `/dataset-builder/sessions/${id}/approve`,
        { method: "POST", body: JSON.stringify(body) },
      ),
    preview: (id: string) =>
      req<DBPreviewResult>(`/dataset-builder/sessions/${id}/preview`),
    handoffToOnboarding: (id: string) =>
      req<DBOnboardingHandoffResponse>(`/dataset-builder/sessions/${id}/handoff/onboarding`, {
        method: "POST",
      }),
    exportCsvUrl: (id: string) =>
      `${resolveApiBase()}/v1/dataset-builder/sessions/${id}/export`,
  },
};

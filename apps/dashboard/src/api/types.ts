/**
 * TaskForge Engine REST + SSE API contract.
 *
 * These types mirror the core engine's domain types in `packages/core/src/types`
 * but are the shapes the HTTP API actually serves. The dashboard integrates
 * against *this* contract — never against local assumptions — so that the
 * integration cannot rot independently of the engine.
 *
 * Source of truth: `packages/core/src/types/index.ts` (commit 902cdec).
 */

// ---------------------------------------------------------------------------
// Agent definition (.agent.yml), served from the registry
// ---------------------------------------------------------------------------

export type ApiVersion = "taskforge.dev/v1";

export interface AgentMetadata {
  name: string;
  namespace?: string;
  version?: string;
  description?: string;
  labels?: Record<string, string>;
  author?: string;
}

export type TriggerEvent =
  | "pull_request"
  | "issue_comment"
  | "push"
  | "schedule"
  | "workflow_dispatch";

export interface Trigger {
  event: TriggerEvent;
  actions?: string[];
  paths?: string[];
  cron?: string;
}

export interface ToolSpec {
  name: string;
  config?: Record<string, unknown>;
}

export interface PromptSpec {
  system?: string;
  onEvent?: string;
  steps?: Record<string, string>;
}

export interface OutputSpec {
  type: "pr_comment" | "artifact" | "trace";
  name?: string;
  description?: string;
}

/** A step in the agent's execution graph (mirrors Step in core). */
export interface AgentStep {
  id: string;
  name?: string;
  run: { tool?: string; agent?: string; prompt?: string; with?: Record<string, unknown> };
  description?: string;
  dependsOn?: string[];
  env?: Record<string, string>;
  outputs?: Array<{ id: string; description?: string }>;
}

export interface AgentSpec {
  description?: string;
  model: string | { id: string; maxTokens?: number; temperature?: number };
  triggers?: Trigger[];
  prompts: PromptSpec;
  tools: ToolSpec[];
  steps?: AgentStep[];
  outputs?: OutputSpec[];
  timeout?: string;
  retry?: { maxAttempts?: number; backoff?: string };
}

export interface AgentFile {
  apiVersion: ApiVersion;
  kind: "Agent";
  metadata: AgentMetadata;
  spec: AgentSpec;
}

/** A short list entry of an agent, returned by the app registry. */
export interface AgentSummary {
  /** Stable identifier, e.g. the file path stem. */
  id: string;
  name: string;
  namespace?: string;
  description?: string;
  version?: string;
  apiVersion: ApiVersion;
  model: string;
  labels?: Record<string, string>;
  triggers?: Trigger[];
  /** Filesystem path of the .agent file. */
  path: string;
}

// ---------------------------------------------------------------------------
// Execution model (mirrors StepExecution / RunResult in core)
// ---------------------------------------------------------------------------

export type StepStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "skipped";

export interface StepTrace {
  id: string;
  name: string;
  description?: string;
  startedAt: string;
  endedAt?: string;
  status: "running" | "succeeded" | "failed" | "skipped";
  output?: string;
  error?: string;
}

export interface RunTrace {
  id: string;
  agentName: string;
  startedAt: string;
  endedAt?: string;
  status: "running" | "succeeded" | "failed" | "canceled";
  steps: StepTrace[];
  outputs?: Array<{ type: string; name?: string; trace?: boolean }>;
  summary?: string;
  error?: string;
}

/** Trace events emitted for real-time streaming (mirrors TraceEvent in core). */
export type TraceEventKind =
  | "run.started"
  | "run.completed"
  | "run.failed"
  | "run.cancelled"
  | "step.started"
  | "step.completed"
  | "step.failed"
  | "step.skipped"
  | "step.retried"
  | "tool.started"
  | "tool.completed"
  | "tool.failed"
  | "context.updated";

export interface TraceEvent {
  id: string;
  runId: string;
  stepId?: string;
  toolCallId?: string;
  kind: TraceEventKind;
  timestamp: string;
  message?: string;
  payload?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Paginated list envelope
// ---------------------------------------------------------------------------

export interface ListResponse<T> {
  items: T[];
  nextCursor?: string;
  total?: number;
}

// ---------------------------------------------------------------------------
// SSE envelope (used by the live run viewer)
// ---------------------------------------------------------------------------

export interface SseEvent {
  event: string;
  data: string;
  id?: string;
  retry?: number;
}

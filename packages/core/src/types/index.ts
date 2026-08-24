/**
 * Core type definitions for the TaskForge orchestration engine.
 * These types model the universal primitives that any execution backend
 * (GitHub App, CLI runner, self-hosted) can consume.
 */

// ---------------------------------------------------------------------------
// Agent definition (parsed from `.agent.yml`)
// ---------------------------------------------------------------------------

export interface AgentMetadata {
  name: string;
  namespace?: string;
}

export type TriggerAction = "opened" | "synchronize" | "closed" | "reopened";

export interface TriggerSpec {
  event: "pull_request" | "issue_comment" | "push" | "schedule" | "workflow_dispatch";
  /** Filter: only trigger on these actions (undefined = all actions). */
  actions?: TriggerAction[];
  /** Filter: only trigger when these paths changed (glob patterns). */
  paths?: string[];
}

export interface ToolSpec {
  name: string;
  config?: Record<string, unknown>;
}

export interface OutputSpec {
  type: "pr_comment" | "artifact" | "trace" | "env_file" | "log";
  name?: string;
  description?: string;
  /** If true, the full trace JSON is attached to the artifact. */
  trace?: boolean;
}

export interface PromptSpec {
  system?: string;
  onEvent?: string;
  /** Optional per-step prompt overrides keyed by step id. */
  steps?: Record<string, string>;
}

export interface AgentSpec {
  description?: string;
  model: string;
  triggers?: TriggerSpec[];
  prompts: PromptSpec;
  tools: ToolSpec[];
  outputs?: OutputSpec[];
  /** Environment variables injected into the run context. */
  env?: Record<string, string>;
  /** Ordered list of steps to execute. */
  steps: Step[];
  timeout?: string;
  retry?: {
    maxAttempts?: number;
    backoff?: string;
  };
}

export interface AgentFile {
  apiVersion: "taskforge.dev/v1";
  kind: "Agent";
  metadata: AgentMetadata;
  spec: AgentSpec;
}

// ---------------------------------------------------------------------------
// Step graph model
// ---------------------------------------------------------------------------

export type StepStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";
export type StepConcurrency = "serial" | "parallel";

export interface StepInput {
  /** JSONPath-like reference to another step's output, e.g. "stepA.outputs.diff". */
  from?: string;
  /** Literal value. */
  value?: unknown;
}

export interface StepOutput {
  id: string;
  description?: string;
}

export interface Step {
  id: string;
  name?: string;
  /** Description shown in UIs and trace output. */
  description?: string;
  /** The agent / tool that executes this step. */
  run: {
    agent?: string;
    tool?: string;
    /** Inline prompt for this step (templated against context). */
    prompt?: string;
    with?: Record<string, StepInput | unknown>;
  };
  /** Steps that must complete before this one starts. */
  dependsOn?: string[];
  /** Whether this step can run in parallel with siblings. */
  concurrency?: StepConcurrency;
  retry?: {
    maxAttempts?: number;
    backoff?: string;
  };
  timeout?: string;
  outputs?: StepOutput[];
}

// ---------------------------------------------------------------------------
// Context / state model
// ---------------------------------------------------------------------------

export interface ContextData {
  [key: string]: unknown;
}

export interface ContextSnapshot {
  id: string;
  /** The event that triggered this run (e.g. PR payload). */
  event: Record<string, unknown>;
  data: ContextData;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Tool call protocol (sandboxed, per-step)
// ---------------------------------------------------------------------------

export interface ToolCall {
  id: string;
  stepId: string;
  name: string;
  arguments: Record<string, unknown>;
  timeout?: string;
}

export interface ToolResult {
  id: string;
  callId: string;
  stepId: string;
  /** Whether the tool completed without error. */
  success: boolean;
  /** Structured output from the tool. */
  output: unknown;
  error?: string;
  /** ISO duration of execution. */
  duration: string;
}

export type ToolHandler = (call: ToolCall) => Promise<ToolResult>;

export interface ToolRegistry {
  register(name: string, handler: ToolHandler): void;
  has(name: string): boolean;
  execute(call: ToolCall): Promise<ToolResult>;
}

// ---------------------------------------------------------------------------
// Step graph execution result
// ---------------------------------------------------------------------------

export interface StepExecution {
  step: Step;
  status: StepStatus;
  toolCalls: ToolCall[];
  toolResults: ToolResult[];
  output: ContextData;
  error?: string;
  /** ISO timestamp when execution started. */
  startedAt?: string;
  /** ISO timestamp when execution finished. */
  endedAt?: string;
  /** Number of attempts (1 = first try). */
  attempt: number;
}

export interface RunResult {
  runId: string;
  agent: string;
  status: "succeeded" | "failed" | "cancelled";
  /** Ordered list of step executions keyed by step id. */
  steps: Record<string, StepExecution>;
  /** Final context snapshot at end of run. */
  finalContext: ContextData;
  /** Aggregated trace events in chronological order. */
  trace: TraceEvent[];
  error?: string;
  startedAt: string;
  endedAt?: string;
}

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
  /** Human-readable detail. */
  message?: string;
  /** Structured payload; shape depends on `kind`. */
  payload?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Events (for concurrent PR handling)
// ---------------------------------------------------------------------------

export interface RunEvents {
  onStepStarted: (event: { step: Step; runId: string }) => void;
  onStepCompleted: (event: { step: Step; runId: string; execution: StepExecution }) => void;
  onStepFailed: (event: { step: Step; runId: string; execution: StepExecution }) => void;
  onToolCalled: (event: { call: ToolCall }) => void;
  onToolCompleted: (event: { result: ToolResult }) => void;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class TaskForgeError extends Error {
  constructor(message: string, public readonly code: string, public readonly cause?: unknown) {
    super(message);
    this.name = "TaskForgeError";
  }
}

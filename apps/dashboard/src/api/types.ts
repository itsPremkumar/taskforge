/**
 * TaskForge Dashboard — type definitions.
 *
 * These interfaces mirror the TaskForge core engine REST API contract
 * and the `.agent` YAML schema defined in oss-mission.md. They are the
 * single source of truth consumed by the API client, components, and tests.
 */

// ---------------------------------------------------------------------------
// `.agent` file schema (apiVersion: taskforge.dev/v1, kind: Agent)
// ---------------------------------------------------------------------------

export interface AgentMetadata {
  name: string
  namespace?: string
  description?: string
  labels?: Record<string, string>
}

export type TriggerEvent = 'pull_request' | 'issue_comment' | 'push' | 'schedule'

export interface TriggerRule {
  event: TriggerEvent
  actions: string[]
}

export type ToolName = 'github' | 'shell' | 'http' | string

export interface ToolDef {
  name: ToolName
  config?: Record<string, unknown>
}

export type PromptRef = { text?: string } | string

export interface PromptsBlock {
  system?: string
  on_event?: string
  [key: string]: PromptRef | string | undefined
}

export type OutputType = 'pr_comment' | 'artifact' | 'trace'

export interface OutputDef {
  type: OutputType
  name?: string
  path?: string
}

export interface AgentSpec {
  description?: string
  model: string
  triggers?: TriggerRule[]
  prompts?: PromptsBlock
  tools?: ToolRef[]
  env?: EnvVar[]
  steps?: StepDef[]
  outputs?: OutputDef[]
}

// A tool can be a string name or a full object.
export type ToolRef = ToolName | ToolDef

export interface EnvVar {
  name: string
  value: string
}

export interface StepDef {
  id: string
  uses: ToolName
  config?: Record<string, unknown>
  prompts?: { input?: string; output?: string }
  next?: string
}

export interface AgentFile {
  apiVersion: string
  kind: string
  metadata: AgentMetadata
  spec: AgentSpec
}

/** Raw parsed YAML of a `.agent` file, before validation. */
export type AgentFileParsed = AgentFile

// ---------------------------------------------------------------------------
// Core engine domain types
// ---------------------------------------------------------------------------

export type RunStatus =
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'

export interface TraceEvent {
  type: string
  runId: string
  timestamp: string // ISO-8601
  payload: Record<string, unknown>
}

export interface LogLine {
  ts: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
}

export interface Run {
  id: string
  app: string
  agent: string
  agentFile: string
  status: RunStatus
  createdAt: string
  startedAt?: string
  finishedAt?: string
  durationMs?: number
  summary?: string
  trigger?: string
  /**
   * Lightweight trace pointer — full trace streamed via SSE on
   * GET /api/runs/:id/trace.
   */
  traceUrl?: string
}

export interface AgentRef {
  name: string
  path: string
  description?: string
}

export interface App {
  name: string
  repo: string
  defaultBranch: string
  agents: AgentRef[]
  installed: boolean
  lastRun?: Run
}

export interface ListResponse<T> {
  data: T[]
  total: number
}

export interface ErrorResponse {
  error: string
  code?: string
  details?: unknown
}

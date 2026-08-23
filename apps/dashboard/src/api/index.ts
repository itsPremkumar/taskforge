/**
 * Typed API modules for the TaskForge dashboard.
 *
 * Each endpoint mirrors the contract documented in the build plan. The modules
 * are pure functions over the shared `request()` client so they're trivial to
 * mock in tests.
 */
import type {
  AgentFile,
  AgentRef,
  App,
  ListResponse,
  Run,
  RunStatus,
} from './types'
import { request } from './client'

export { ApiError, getBaseURL, request } from './client'
export type { RequestOptions } from './client'
export type {
  AgentFile,
  AgentFileParsed,
  AgentMetadata,
  AgentRef,
  AgentSpec,
  App,
  EnvVar,
  ErrorResponse,
  ListResponse,
  LogLine,
  OutputDef,
  OutputType,
  PromptRef,
  PromptsBlock,
  Run,
  RunStatus,
  StepDef,
  ToolDef,
  ToolName,
  ToolRef,
  TraceEvent,
  TriggerEvent,
  TriggerRule,
} from './types'

export type QueryValue = string | number | boolean | undefined | null
export type QueryRecord = Record<string, QueryValue>

// ---- Apps -----------------------------------------------------------------

/** GET /api/apps — list all registered TaskForge apps (one per repo). */
export function listApps(params?: QueryRecord): Promise<App[]> {
  return request<ListResponse<App>>('/api/apps', { query: params }).then((r) => r.data)
}

/** GET /api/apps/:app — app detail. */
export function getApp(app: string): Promise<App> {
  return request<App>(`/api/apps/${encodeURIComponent(app)}`)
}

/** GET /api/apps/:app/agents — list `.agent` files in an app. */
export function listAppAgents(app: string): Promise<AgentRef[]> {
  return request<ListResponse<AgentRef>>(`/api/apps/${encodeURIComponent(app)}/agents`, {
    query: { limit: 100 },
  }).then((r) => r.data)
}

// ---- Agent files ----------------------------------------------------------

/** GET /api/apps/:app/agents/:name/agent — full parsed `.agent` file. */
export function getAgentFile(app: string, name: string): Promise<AgentFile> {
  return request<AgentFile>(
    `/api/apps/${encodeURIComponent(app)}/agents/${encodeURIComponent(name)}/agent`,
  )
}

/** PUT /api/apps/:app/agents/:name/agent — update a `.agent` file. */
export function updateAgentFile(app: string, name: string, file: AgentFile): Promise<AgentFile> {
  return request<AgentFile>(
    `/api/apps/${encodeURIComponent(app)}/agents/${encodeURIComponent(name)}/agent`,
    { method: 'PUT', body: file },
  )
}

// ---- Runs -----------------------------------------------------------------

export interface ListRunsParams extends QueryRecord {
  status?: RunStatus
}

/** GET /api/runs — past agent executions. */
export function listRuns(params?: ListRunsParams): Promise<Run[]> {
  return request<ListResponse<Run>>('/api/runs', { query: params }).then((r) => r.data)
}

/** GET /api/runs/:id — run detail. */
export function getRun(id: string): Promise<Run> {
  return request<Run>(`/api/runs/${encodeURIComponent(id)}`)
}

/**
 * POST /api/runs — start a new run.
 * The core engine may queue the run and return immediately.
 */
export function startRun(body: {
  agentFile: string
  on?: string
  app?: string
}): Promise<Run> {
  return request<Run>('/api/runs', { method: 'POST', body })
}

/**
 * GET /api/runs/:id/trace — server-sent events stream.
 *
 * Each event is a JSON string of type `TraceEvent`. Callers should use the
 * `subscribeToTrace` helper instead of managing the EventSource themselves.
 */
export function traceUrl(runId: string): string {
  return `/api/runs/${encodeURIComponent(runId)}/trace`
}

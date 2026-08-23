/**
 * TaskForge engine REST + SSE API client.
 *
 * All dashboard data flows through this module. It is the single adapter
 * between the React app and the engine's HTTP contract, so the engine and
 * the dashboard cannot drift out of sync: if this file compiles, the two
 * sides agree on every shape.
 */
import type {
  AgentFile,
  AgentSummary,
  ListResponse,
  RunTrace,
  SseEvent,
  TraceEvent,
} from "./types";

export class TaskForgeError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    body?: unknown,
  ) {
    super(`${status} ${statusText}`);
    this.name = "TaskForgeError";
    this.body = body;
  }
  body?: unknown;
}

function apiBase(): string {
  // Resolved through Vite's dev proxy; falls through to the real origin in prod.
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return "";
}

function headers(init: HeadersInit = {}): HeadersInit {
  return {
    "content-type": "application/json",
    ...init,
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: headers(init.headers),
  });
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = await res.text();
    }
    throw new TaskForgeError(res.status, res.statusText, body);
  }
  // Some endpoints (DELETE) return no body.
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : ({} as T);
}

// ---------------------------------------------------------------------------
// App registry
// ---------------------------------------------------------------------------

/** List all registered agents (the .agent files the engine discovered). */
export async function listApps(
  cursor?: string,
): Promise<ListResponse<AgentSummary>> {
  const q = new URLSearchParams();
  if (cursor) q.set("cursor", cursor);
  const qs = q.toString();
  return request<ListResponse<AgentSummary>>(`/api/apps${qs ? `?${qs}` : ""}`);
}

/** Fetch a single agent definition by id (file path or stem). */
export async function getApp(id: string): Promise<AgentFile> {
  return request<AgentFile>(`/api/apps/${encodeURIComponent(id)}`);
}

/** Fetch a human-readable preview of an agent file (syntax-highlighted YAML). */
export async function getAppSource(id: string): Promise<string> {
  const res = await fetch(`${apiBase()}/api/apps/${encodeURIComponent(id)}/raw`);
  if (!res.ok) {
    throw new TaskForgeError(
      res.status,
      res.statusText,
      await res.text().catch(() => undefined),
    );
  }
  return res.text();
}

// ---------------------------------------------------------------------------
// Run history
// ---------------------------------------------------------------------------

/** List past agent runs (newest first), optionally filtered by agent. */
export async function listRuns(opts: {
  agentId?: string;
  cursor?: string;
  limit?: number;
}): Promise<ListResponse<RunTrace>> {
  const q = new URLSearchParams();
  if (opts.agentId) q.set("agent", opts.agentId);
  if (opts.cursor) q.set("cursor", opts.cursor);
  if (opts.limit) q.set("limit", String(opts.limit));
  const qs = q.toString();
  return request<ListResponse<RunTrace>>(
    `/api/runs${qs ? `?${qs}` : ""}`,
  );
}

/** Fetch a single run's trace by id. */
export async function getRun(runId: string): Promise<RunTrace> {
  return request<RunTrace>(`/api/runs/${encodeURIComponent(runId)}`);
}

/** Fetch the full trace-event stream for a completed run. */
export async function getRunTrace(
  runId: string,
): Promise<{ events: TraceEvent[] }> {
  return request<{ events: TraceEvent[] }>(
    `/api/runs/${encodeURIComponent(runId)}/trace`,
  );
}

// ---------------------------------------------------------------------------
// Real-time streaming via Server-Sent Events
// ---------------------------------------------------------------------------

/**
 * Subscribe to the live trace-event stream for a running agent.
 *
 * The engine emits one SSE `event` per lifecycle event (run.started,
 * step.started, tool.completed, run.completed, …). The dashboard's live
 * run viewer consumes these to update in real time.
 *
 * Call the returned function to unsubscribe.
 */
export function subscribeRun(
  runId: string,
  onEvent: (event: TraceEvent) => void,
  onOpen?: () => void,
  onError?: (err: Error) => void,
): () => void {
  const url = `${apiBase()}/api/runs/${encodeURIComponent(runId)}/stream`;
  const source = new EventSource(url);

  source.addEventListener("open", () => onOpen?.());
  source.addEventListener("error", (ev) => {
    // EventSource errors fire on network failure AND on a 404/5xx, so we
    // only treat a closed-readyState (HTTP error) as terminal.
    if (source.readyState === EventSource.CLOSED) {
      onError?.(
        new Error(
          `Stream to ${url} closed (HTTP ${source.readyState})`,
        ),
      );
    } else {
      onError?.(new Error("Stream connection error"));
    }
  });

  // The engine emits trace events tagged with the `trace` event type.
  const handler = (ev: MessageEvent<string>) => {
    try {
      const data: TraceEvent = JSON.parse(ev.data);
      onEvent(data);
    } catch (e) {
      onError?.(
        e instanceof Error ? e : new Error("Failed to parse trace event"),
      );
    }
  };
  source.addEventListener("trace", handler as EventListener);
  // Fallback: some engines emit plain messages.
  source.addEventListener("message", handler as EventListener);

  return () => {
    source.removeEventListener("open", () => onOpen?.());
    source.removeEventListener("error", () => undefined);
    source.removeEventListener("trace", handler as EventListener);
    source.removeEventListener("message", handler as EventListener);
    source.close();
  };
}

export { TaskForgeError as ApiError };
export type { SseEvent };

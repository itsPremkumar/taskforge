import type { RunTrace, TraceEvent } from "@/api/types";

/**
 * Pure reducer that rebuilds a RunTrace from a stream of TraceEvents.
 *
 * Extracted from the live-run-viewer so it can be unit-tested without a DOM
 * or an EventSource. The engine contract defines the event kinds and the
 * RunTrace shape; this function is the bridge between them.
 */
export interface StreamState {
  trace: RunTrace | null;
  events: TraceEvent[];
}

export const INITIAL_STATE: StreamState = { trace: null, events: [] };

export function reduceStream(
  state: StreamState,
  event: TraceEvent,
): StreamState {
  const events = [...state.events, event];
  const runId = event.runId;
  const agentName =
    (event.payload?.agentName as string | undefined) ??
    state.trace?.agentName ??
    "agent";

  let startedAt = state.trace?.startedAt;
  let endedAt = state.trace?.endedAt;
  let status: RunTrace["status"] = state.trace?.status ?? "running";

  switch (event.kind) {
    case "run.started":
      startedAt = event.timestamp;
      status = "running";
      break;
    case "run.completed":
      endedAt = event.timestamp;
      status = "succeeded";
      break;
    case "run.failed":
      endedAt = event.timestamp;
      status = "failed";
      break;
    case "run.cancelled":
      endedAt = event.timestamp;
      status = "canceled";
      break;
  }

  const trace: RunTrace = {
    id: runId,
    agentName,
    startedAt: startedAt ?? new Date().toISOString(),
    endedAt,
    status,
    steps: state.trace?.steps ?? [],
    summary:
      typeof event.payload?.summary === "string"
        ? event.payload.summary
        : state.trace?.summary,
  };

  return { trace, events };
}

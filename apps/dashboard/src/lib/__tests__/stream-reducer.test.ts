import { describe, it, expect } from "vitest";
import { reduceStream, INITIAL_STATE } from "@/lib/stream-reducer";
import type { TraceEvent } from "@/api/types";

const ts = (s: string) => new Date(s).toISOString();

describe("stream-reducer: contract-faithful trace rebuild", () => {
  it("starts from an empty state", () => {
    expect(INITIAL_STATE.trace).toBeNull();
    expect(INITIAL_STATE.events).toEqual([]);
  });

  it("sets status to running on run.started", () => {
    const ev: TraceEvent = {
      id: "e1",
      runId: "run-1",
      kind: "run.started",
      timestamp: ts("2026-08-23T18:00:00"),
      payload: { agentName: "lint-and-fix" },
    };
    const next = reduceStream(INITIAL_STATE, ev);
    expect(next.trace?.status).toBe("running");
    expect(next.trace?.startedAt).toBe(ev.timestamp);
    expect(next.trace?.agentName).toBe("lint-and-fix");
    expect(next.events).toHaveLength(1);
  });

  it("transitions to succeeded on run.completed", () => {
    const started: TraceEvent = {
      id: "e1",
      runId: "run-1",
      kind: "run.started",
      timestamp: ts("2026-08-23T18:00:00"),
    };
    const completed: TraceEvent = {
      id: "e2",
      runId: "run-1",
      kind: "run.completed",
      timestamp: ts("2026-08-23T18:00:05"),
    };
    let s = reduceStream(INITIAL_STATE, started);
    s = reduceStream(s, completed);
    expect(s.trace?.status).toBe("succeeded");
    expect(s.trace?.endedAt).toBe(completed.timestamp);
  });

  it("transitions to failed on run.failed", () => {
    const started: TraceEvent = {
      id: "e1",
      runId: "run-1",
      kind: "run.started",
      timestamp: ts("2026-08-23T18:00:00"),
    };
    const failed: TraceEvent = {
      id: "e2",
      runId: "run-1",
      kind: "run.failed",
      timestamp: ts("2026-08-23T18:00:05"),
    };
    let s = reduceStream(INITIAL_STATE, started);
    s = reduceStream(s, failed);
    expect(s.trace?.status).toBe("failed");
    expect(s.trace?.endedAt).toBe(failed.timestamp);
  });

  it("handles cancelled runs", () => {
    const cancelled: TraceEvent = {
      id: "e1",
      runId: "run-1",
      kind: "run.cancelled",
      timestamp: ts("2026-08-23T18:00:05"),
    };
    const s = reduceStream(INITIAL_STATE, cancelled);
    expect(s.trace?.status).toBe("canceled");
    expect(s.trace?.endedAt).toBe(cancelled.timestamp);
  });

  it("preserves agentName across events", () => {
    const started: TraceEvent = {
      id: "e1",
      runId: "run-1",
      kind: "run.started",
      timestamp: ts("2026-08-23T18:00:00"),
      payload: { agentName: "code-reviewer" },
    };
    const completed: TraceEvent = {
      id: "e2",
      runId: "run-1",
      kind: "run.completed",
      timestamp: ts("2026-08-23T18:00:05"),
    };
    let s = reduceStream(INITIAL_STATE, started);
    expect(s.trace?.agentName).toBe("code-reviewer");
    s = reduceStream(s, completed);
    expect(s.trace?.agentName).toBe("code-reviewer");
  });

  it("accumulates events in order", () => {
    const e1: TraceEvent = {
      id: "a",
      runId: "run-1",
      kind: "run.started",
      timestamp: ts("2026-08-23T18:00:00"),
    };
    const e2: TraceEvent = {
      id: "b",
      runId: "run-1",
      kind: "step.started",
      timestamp: ts("2026-08-23T18:00:01"),
    };
    const e3: TraceEvent = {
      id: "c",
      runId: "run-1",
      kind: "run.completed",
      timestamp: ts("2026-08-23T18:00:02"),
    };
    let s = reduceStream(INITIAL_STATE, e1);
    s = reduceStream(s, e2);
    s = reduceStream(s, e3);
    expect(s.events.map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(s.trace?.status).toBe("succeeded");
  });
});

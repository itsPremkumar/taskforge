import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  listApps,
  getApp,
  listRuns,
  getRun,
  TaskForgeError,
} from "@/api/client";
import type { AgentSummary, RunTrace } from "@/api/types";

const baseHeaders = { "content-type": "application/json" };

const sampleAgentSummary: AgentSummary = {
  id: "lint-and-fix",
  name: "lint-and-fix",
  apiVersion: "taskforge.dev/v1",
  model: "anthropic/claude-3.5-sonnet",
  path: ".taskforge/agents/lint-and-fix.agent.yml",
};

const sampleRun: RunTrace = {
  id: "run-1",
  agentName: "lint-and-fix",
  startedAt: "2026-08-23T18:00:00.000Z",
  endedAt: "2026-08-23T18:00:05.000Z",
  status: "succeeded",
  steps: [],
  outputs: [],
  summary: "1 step(s) succeeded, 0 failed.",
};

describe("API client: contract shapes", () => {
  it("listApps returns a paginated AgentSummary list", async () => {
    const mock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items: [sampleAgentSummary] }),
      text: () => Promise.resolve(JSON.stringify({ items: [sampleAgentSummary] })),
    });
    vi.stubGlobal("fetch", mock);
    const res = await listApps();
    expect(res.items).toHaveLength(1);
    expect(res.items[0].apiVersion).toBe("taskforge.dev/v1");
    expect(res.items[0].model).toBeTypeOf("string");
    vi.restoreAllMocks();
  });

  it("getApp returns a full AgentFile", async () => {
    const agentFile = {
      apiVersion: "taskforge.dev/v1" as const,
      kind: "Agent",
      metadata: { name: "lint-and-fix", description: "lint" },
      spec: {
        description: "lint",
        model: "anthropic/claude-3.5-sonnet",
        prompts: { system: "you are", onEvent: "pr" },
        tools: [{ name: "shell" }],
        steps: [{ id: "lint", name: "lint", run: { tool: "shell" } }],
        outputs: [{ type: "pr_comment" }],
      },
    };
    const mock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(agentFile),
      text: () => Promise.resolve(JSON.stringify(agentFile)),
    });
    vi.stubGlobal("fetch", mock);
    const res = await getApp("lint-and-fix");
    expect(res.apiVersion).toBe("taskforge.dev/v1");
    expect(res.kind).toBe("Agent");
    expect(res.spec.steps).toHaveLength(1);
    vi.restoreAllMocks();
  });

  it("listRuns returns a paginated RunTrace list", async () => {
    const mock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items: [sampleRun] }),
      text: () => Promise.resolve(JSON.stringify({ items: [sampleRun] })),
    });
    vi.stubGlobal("fetch", mock);
    const res = await listRuns({ agentId: "lint-and-fix" });
    expect(res.items[0].status).toBe("succeeded");
    // The engine contract exposes `runId` on traces (see RunResult) — verify
    // the dashboard contract carries it in the payload.
    expect(res.items[0].id).toBe("run-1");
    vi.restoreAllMocks();
  });

  it("getRun returns a RunTrace with steps array", async () => {
    const mock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(sampleRun),
      text: () => Promise.resolve(JSON.stringify(sampleRun)),
    });
    vi.stubGlobal("fetch", mock);
    const res = await getRun("run-1");
    expect(res.status).toBe("succeeded");
    expect(Array.isArray(res.steps)).toBe(true);
    vi.restoreAllMocks();
  });

  it("surfaces non-2xx as TaskForgeError", async () => {
    const mock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
      text: () => Promise.resolve("not found"),
      json: () => Promise.reject(new Error("not json")),
    });
    vi.stubGlobal("fetch", mock);
    await expect(getRun("missing")).rejects.toThrow(TaskForgeError);
    await expect(getRun("missing")).rejects.toThrow("404");
    vi.restoreAllMocks();
  });
});

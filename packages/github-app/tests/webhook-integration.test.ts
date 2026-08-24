import { describe, it, expect } from "vitest";
import { parseAgent } from "@taskforge/core";
import { DefaultToolRegistry, type ToolCall, type ToolResult } from "@taskforge/core";
import { GitHubAppServer } from "@taskforge/github-app";
import { AgentDiscovery } from "@taskforge/github-app";
import { RunOrchestrator } from "@taskforge/github-app";
import { formatTrace } from "@taskforge/github-app";
import { SAMPLE_PR_EVENT, buildFileMap, SAMPLE_AGENT_YAML } from "@taskforge/test-fixtures";

/**
 * A no-op Octokit mock for tests that don't test API calls.
 */
const noopOctokit = {
  request: async () => ({ data: { html_url: "https://github.com/test" } }),
} as any;

describe("AgentParser", () => {
  it("parses a valid .agent.yml file", () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    expect(agent.apiVersion).toBe("taskforge.dev/v1");
    expect(agent.kind).toBe("Agent");
    expect(agent.metadata.name).toBe("code-reviewer");
    expect(agent.spec.model).toBe("anthropic/claude-3.5-sonnet");
    expect(agent.spec.triggers).toHaveLength(1);
    expect(agent.spec.triggers![0]!.event).toBe("pull_request");
    expect(agent.spec.tools).toHaveLength(2);
    expect(agent.spec.outputs).toHaveLength(2);
  });

  it("throws on invalid apiVersion", () => {
    const badYaml = SAMPLE_AGENT_YAML.replace("taskforge.dev/v1", "v0.0.0");
    expect(() => parseAgent(badYaml)).toThrow(/apiVersion/i);
  });

  it("throws on invalid kind", () => {
    const badYaml = SAMPLE_AGENT_YAML.replace("kind: Agent", "kind: NotAnAgent");
    expect(() => parseAgent(badYaml)).toThrow(/kind/i);
  });

  it("throws on missing spec.model", () => {
    const badYaml = SAMPLE_AGENT_YAML.replace(/model: .*/g, "");
    expect(() => parseAgent(badYaml)).toThrow(/model/i);
  });

  it("throws on malformed YAML", () => {
    expect(() => parseAgent("not: valid: yaml: [")).toThrow(/Invalid YAML/i);
  });
});

describe("GitHubAppServer — webhook signature verification", () => {
  const server = new GitHubAppServer({
    octokit: noopOctokit,
    appId: 123,
    webhookSecret: "test-secret",
  });

  it("rejects requests without a signature", async () => {
    const result = await server.handleWebhook(
      "",
      "pull_request",
      "opened",
      SAMPLE_PR_EVENT,
    );
    expect(result).toEqual({ ok: false, message: "Invalid webhook signature" });
  });

  it("rejects requests with wrong signature", async () => {
    const payload = JSON.stringify(SAMPLE_PR_EVENT);
    const result = await server.handleWebhook(
      "sha256=invalidsignature",
      "pull_request",
      "opened",
      payload,
    );
    expect(result).toEqual({ ok: false, message: "Invalid webhook signature" });
  });

  it("ignores non-PR events", async () => {
    const payload = JSON.stringify({ test: true });
    const crypto = await import("node:crypto");
    const sig = "sha256=" + crypto.createHmac("sha256", "test-secret").update(payload).digest("hex");

    const result = await server.handleWebhook(sig, "push", "opened", payload);
    expect(result).toEqual({ ok: true, message: "Ignoring event: push" });
  });

  it("ignores PR actions we don't watch", async () => {
    const closedEvent = { ...SAMPLE_PR_EVENT, action: "closed" };
    const payloadStr = JSON.stringify(closedEvent);
    const crypto = await import("node:crypto");
    const sigClosed =
      "sha256=" + crypto.createHmac("sha256", "test-secret").update(payloadStr).digest("hex");

    const result = await server.handleWebhook(sigClosed, "pull_request", "closed", closedEvent);
    expect(result).toEqual({ ok: true, message: "Ignoring action: closed" });
  });
});

describe("AgentDiscovery", () => {
  const discovery = new AgentDiscovery();

  it("discovers .agent.yml files from a file map", () => {
    const fileMap = buildFileMap();
    const all = discovery.discoverAll(fileMap);

    expect(all).toHaveLength(1);
    expect(all[0]!.agent.metadata.name).toBe("code-reviewer");
    expect(all[0]!.path).toBe(".taskforge/agents/code-reviewer.agent.yml");
  });

  it("discovers by name from canonical locations", () => {
    const fileMap = buildFileMap();
    const found = discovery.discoverByName(fileMap, "code-reviewer");
    expect(found).not.toBeNull();
    expect(found!.agent.spec.model).toBe("anthropic/claude-3.5-sonnet");
  });

  it("returns null when agent not found", () => {
    const fileMap = buildFileMap();
    const found = discovery.discoverByName(fileMap, "nonexistent-agent");
    expect(found).toBeNull();
  });

  it("filters agents by trigger match", () => {
    const fileMap = buildFileMap();
    const all = discovery.discoverAll(fileMap);

    const matchingOpen = discovery.matchTriggers(all, "pull_request", "opened");
    expect(matchingOpen).toHaveLength(1);

    const matchingClosed = discovery.matchTriggers(all, "pull_request", "closed");
    expect(matchingClosed).toHaveLength(0);

    const matchingPush = discovery.matchTriggers(all, "push", "push");
    expect(matchingPush).toHaveLength(0);
  });
});

describe("RunOrchestrator", () => {
  function makeRegistryWithTools(): DefaultToolRegistry {
    const registry = new DefaultToolRegistry();
    registry.register("github", async (call: ToolCall): Promise<ToolResult> => ({
      id: call.id, callId: call.id, stepId: call.stepId,
      success: true, output: { diff: "file changed" }, duration: "PT0.1S",
    }));
    registry.register("shell", async (call: ToolCall): Promise<ToolResult> => ({
      id: call.id, callId: call.id, stepId: call.stepId,
      success: true, output: { exitCode: 0, stdout: "All tests pass" }, duration: "PT0.2S",
    }));
    return registry;
  }

  it("runs an agent and returns a RunResult", async () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const registry = makeRegistryWithTools();
    const orchestrator = new RunOrchestrator(registry);
    const result = await orchestrator.runAgent(
      agent,
      SAMPLE_PR_EVENT,
      "itsPremkumar/taskforge",
      42,
    );

    expect(result.status).toBe("succeeded");
    expect(result.agent).toBe("code-reviewer");
    expect(result.runId).toBeTruthy();
    expect(result.trace).toContainEqual(
      expect.objectContaining({ kind: "run.started" }),
    );
    expect(result.trace).toContainEqual(
      expect.objectContaining({ kind: "run.completed" }),
    );
  });

  it("prevents duplicate concurrent runs for the same PR", async () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);

    // Slow registry so the first run is still in-flight when the second starts
    const slowRegistry = new DefaultToolRegistry();
    slowRegistry.register("github", async () => {
      await new Promise((r) => setTimeout(r, 200));
      return { id: "1", callId: "1", stepId: "s", success: true, output: {}, duration: "PT0.2S" } as ToolResult;
    });
    slowRegistry.register("shell", async () => {
      await new Promise((r) => setTimeout(r, 200));
      return { id: "2", callId: "2", stepId: "s", success: true, output: {}, duration: "PT0.2S" } as ToolResult;
    });

    const orchestrator = new RunOrchestrator(slowRegistry);

    const run1 = orchestrator.runAgent(agent, SAMPLE_PR_EVENT, "org/repo", 42);
    const run2 = await orchestrator.runAgent(agent, SAMPLE_PR_EVENT, "org/repo", 42);

    const result1 = await run1;
    expect(result1.status).toBe("succeeded");
    expect(run2.error).toContain("already in progress");
  });

  it("isolates concurrent runs for different PRs", async () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const registry = makeRegistryWithTools();
    const orchestrator = new RunOrchestrator(registry);

    const event1 = {
      ...SAMPLE_PR_EVENT,
      number: 1,
      pull_request: { ...SAMPLE_PR_EVENT.pull_request, number: 1 },
    };
    const event2 = {
      ...SAMPLE_PR_EVENT,
      number: 2,
      pull_request: { ...SAMPLE_PR_EVENT.pull_request, number: 2 },
    };

    const [r1, r2] = await Promise.all([
      orchestrator.runAgent(agent, event1, "org/repo", 1),
      orchestrator.runAgent(agent, event2, "org/repo", 2),
    ]);

    expect(r1.runId).not.toBe(r2.runId);
    expect(r1.status).toBe("succeeded");
    expect(r2.status).toBe("succeeded");
  });

  it("stores completed runs for later retrieval", async () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const registry = makeRegistryWithTools();
    const orchestrator = new RunOrchestrator(registry);

    const result = await orchestrator.runAgent(agent, SAMPLE_PR_EVENT, "org/repo", 99);

    const retrieved = orchestrator.getRun(result.runId);
    expect(retrieved).toBeDefined();
    expect(retrieved!.status).toBe("succeeded");
  });
});

describe("formatTrace", () => {
  it("formats a successful run result", () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const result = {
      runId: "test-run-1",
      agent: "code-reviewer",
      status: "succeeded" as const,
      steps: {} as Record<string, any>,
      finalContext: {},
      trace: [],
      startedAt: new Date().toISOString(),
    };

    const comment = formatTrace(result, agent);
    expect(comment).toContain("## TaskForge — code-reviewer");
    expect(comment).toContain("✅");
    expect(comment).toContain("succeeded");
  });

  it("formats a failed run result", () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const result = {
      runId: "test-run-2",
      agent: "code-reviewer",
      status: "failed" as const,
      steps: {} as Record<string, any>,
      finalContext: {},
      trace: [],
      error: "Tool execution failed",
      startedAt: new Date().toISOString(),
    };

    const comment = formatTrace(result, agent);
    expect(comment).toContain("❌");
    expect(comment).toContain("failed");
    expect(comment).toContain("Tool execution failed");
  });

  it("formats a null result (run error)", () => {
    const agent = parseAgent(SAMPLE_AGENT_YAML);
    const comment = formatTrace(null, agent);
    expect(comment).toContain("Run failed to start");
  });
});

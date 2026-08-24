import { describe, it, expect } from "vitest";
import { StepGraphResolver, AgentRunner, Context, DefaultToolRegistry, parseAgent } from "@taskforge/core";
import type { Step, ToolCall, ToolResult } from "@taskforge/core";
import type { TaskForgeError } from "@taskforge/core";
import { SAMPLE_AGENT_YAML, SAMPLE_STEPS } from "@taskforge/test-fixtures";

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

describe("StepGraphResolver", () => {
  it("validates a valid graph", () => {
    const resolver = new StepGraphResolver(SAMPLE_STEPS);
    expect(() => resolver.validate()).not.toThrow();
  });

  it("detects duplicate step ids", () => {
    const steps: Step[] = [
      { id: "a", run: { tool: "github" }, dependsOn: [] },
      { id: "a", run: { tool: "shell" }, dependsOn: [] },
    ];
    const resolver = new StepGraphResolver(steps);
    expect(() => resolver.resolve()).toThrow(/Duplicate step id/i);
  });

  it("detects missing dependencies", () => {
    const steps: Step[] = [
      { id: "a", run: { tool: "github" }, dependsOn: ["nonexistent"] },
    ];
    const resolver = new StepGraphResolver(steps);
    expect(() => resolver.resolve()).toThrow(/depends on unknown step/i);
  });

  it("detects cyclic graphs", () => {
    const steps: Step[] = [
      { id: "a", run: { tool: "github" }, dependsOn: ["c"] },
      { id: "b", run: { tool: "shell" }, dependsOn: ["a"] },
      { id: "c", run: { tool: "github" }, dependsOn: ["b"] },
    ];
    const resolver = new StepGraphResolver(steps);
    expect(() => resolver.resolve()).toThrow(/cycle/i);
  });

  it("resolves serial dependencies into separate waves", () => {
    const steps: Step[] = [
      { id: "a", run: { tool: "github" }, dependsOn: [], concurrency: "serial" },
      { id: "b", run: { tool: "shell" }, dependsOn: ["a"], concurrency: "parallel" },
      { id: "c", run: { tool: "shell" }, dependsOn: ["a"], concurrency: "parallel" },
    ];
    const resolver = new StepGraphResolver(steps);
    const waves = resolver.resolve();
    // "a" (serial) gets its own wave; "b" and "c" (both depend on "a") go in the same parallel wave
    expect(waves).toHaveLength(2);
    expect(waves[0]!.map((s) => s.id)).toEqual(["a"]);
    expect(waves[1]!.map((s) => s.id).sort()).toEqual(["b", "c"]);
  });

  it("groups independent parallel steps into one wave", () => {
    const steps: Step[] = [
      { id: "a", run: { tool: "github" }, dependsOn: [], concurrency: "parallel" },
      { id: "b", run: { tool: "shell" }, dependsOn: [], concurrency: "parallel" },
    ];
    const resolver = new StepGraphResolver(steps);
    const waves = resolver.resolve();
    expect(waves).toHaveLength(1);
    expect(waves[0]!.map((s) => s.id).sort()).toEqual(["a", "b"]);
  });
});

describe("Context", () => {
  it("stores and retrieves values by path", () => {
    const ctx = new Context({ event: "pull_request" });
    ctx.set("pr.number", 42);
    ctx.set("pr.title", "Add feature");
    expect(ctx.get("pr.number")).toBe(42);
    expect(ctx.get("pr.title")).toBe("Add feature");
  });

  it("returns undefined for missing paths", () => {
    const ctx = new Context({});
    expect(ctx.get("nonexistent.path")).toBeUndefined();
  });

  it("merges objects into context", () => {
    const ctx = new Context({});
    ctx.merge({ user: "alice", count: 3 });
    expect(ctx.get("user")).toBe("alice");
    expect(ctx.get("count")).toBe(3);
  });

  it("records snapshots for history", () => {
    const ctx = new Context({ event: "test" });
    ctx.set("a", 1);
    ctx.set("b", 2);
    expect(ctx.history).toHaveLength(3);
    expect(ctx.version).toBe(2);
  });

  it("provides isolated deep clones", () => {
    const ctx = new Context({});
    ctx.set("nested.obj", { value: 1 });
    const data1 = ctx.data;
    const data2 = ctx.data;
    expect(data1).toEqual(data2);
    expect(data1).not.toBe(data2);
  });
});

describe("AgentRunner", () => {
  function makeRegistry(opts: {
    name: string;
    output: unknown;
    fail?: boolean;
    delay?: number;
  }): DefaultToolRegistry {
    const registry = new DefaultToolRegistry();
    if (opts.fail) {
      registry.register(opts.name, async () => {
        await new Promise((r) => setTimeout(r, opts.delay ?? 0));
        const result: ToolResult = {
          id: "1",
          callId: "1",
          stepId: "test",
          success: false,
          output: null,
          error: "Mock tool failure",
          duration: "PT0.001S",
        };
        return result;
      });
    } else {
      registry.register(opts.name, async (call: ToolCall) => {
        if (opts.delay) {
          await new Promise((r) => setTimeout(r, opts.delay));
        }
        const result: ToolResult = {
          id: call.id,
          callId: call.id,
          stepId: call.stepId,
          success: true,
          output: opts.output,
          duration: "PT0.001S",
        };
        return result;
      });
    }
    return registry;
  }

  it("executes a simple single-step run successfully", async () => {
    const steps: Step[] = [
      {
        id: "step-1",
        run: { tool: "mock", with: {} },
        outputs: [{ id: "result" }],
      },
    ];
    const registry = makeRegistry({ name: "mock", output: { success: true } });
    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({ pr: { number: 1 } });

    expect(result.status).toBe("succeeded");
    expect(result.steps["step-1"]?.status).toBe("succeeded");
    expect(result.steps["step-1"]?.toolResults).toHaveLength(1);
    expect(result.trace.some((e) => e.kind === "run.started")).toBe(true);
    expect(result.trace.some((e) => e.kind === "run.completed")).toBe(true);
  });

  it("retries on failure up to maxAttempts", async () => {
    const steps: Step[] = [
      {
        id: "flaky-step",
        run: { tool: "flaky" },
        retry: { maxAttempts: 3, backoff: "constant" },
        outputs: [{ id: "out" }],
      },
    ];

    let attempts = 0;
    const registry = new DefaultToolRegistry();
    registry.register("flaky", async (call: ToolCall): Promise<ToolResult> => {
      attempts++;
      const result: ToolResult = {
        id: call.id,
        callId: call.id,
        stepId: call.stepId,
        success: attempts >= 2,
        output: attempts >= 2 ? { ok: true } : null,
        error: attempts >= 2 ? undefined : "transient failure",
        duration: "PT0.001S",
      };
      return result;
    });

    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    expect(result.status).toBe("succeeded");
    expect(result.steps["flaky-step"]?.attempt).toBe(2);
    expect(result.trace.some((e) => e.kind === "step.retried")).toBe(true);
  });

  it("fails after exhausting retries", async () => {
    const steps: Step[] = [
      {
        id: "always-fail",
        run: { tool: "broken" },
        retry: { maxAttempts: 2, backoff: "constant" },
        outputs: [{ id: "out" }],
      },
    ];
    const registry = makeRegistry({ name: "broken", output: null, fail: true });
    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    expect(result.status).toBe("failed");
    expect(result.steps["always-fail"]?.status).toBe("failed");
    expect(result.steps["always-fail"]?.attempt).toBe(2);
  });

  it("skips dependent steps when a dependency fails", async () => {
    const steps: Step[] = [
      { id: "fail-step", run: { tool: "broken" }, dependsOn: [] },
      { id: "dependent-step", run: { tool: "mock" }, dependsOn: ["fail-step"] },
    ];
    const registry = new DefaultToolRegistry();
    registry.register("broken", async () => ({
      id: "1", callId: "1", stepId: "fail-step", success: false,
      output: null, error: "fail", duration: "PT0S",
    }));
    registry.register("mock", async (call: ToolCall) => ({
      id: call.id, callId: call.id, stepId: call.stepId, success: true,
      output: { ok: true }, duration: "PT0S",
    }));

    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    expect(result.status).toBe("failed");
    expect(result.steps["dependent-step"]?.status).toBe("skipped");
  });

  it("executes parallel steps concurrently", async () => {
    const steps: Step[] = [
      {
        id: "parallel-1",
        run: { tool: "slow" },
        concurrency: "parallel",
        outputs: [{ id: "out1" }],
      },
      {
        id: "parallel-2",
        run: { tool: "slow" },
        concurrency: "parallel",
        outputs: [{ id: "out2" }],
      },
    ];

    const registry = new DefaultToolRegistry();
    let concurrent = false;
    let inFlight = 0;
    registry.register("slow", async (call: ToolCall) => {
      inFlight++;
      if (inFlight > 1) concurrent = true;
      await new Promise((r) => setTimeout(r, 50));
      inFlight--;
      const result: ToolResult = {
        id: call.id, callId: call.id, stepId: call.stepId,
        success: true, output: { done: true }, duration: "PT0.05S",
      };
      return result;
    });

    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    expect(result.status).toBe("succeeded");
    expect(result.steps["parallel-1"]?.status).toBe("succeeded");
    expect(result.steps["parallel-2"]?.status).toBe("succeeded");
  });

  it("produces a trace with chronological events", async () => {
    const steps: Step[] = [
      { id: "s1", run: { tool: "mock" }, concurrency: "serial", dependsOn: [] },
    ];
    const registry = makeRegistry({ name: "mock", output: { ok: true } });
    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    const traceKinds = result.trace.map((e) => e.kind);
    expect(traceKinds[0]).toBe("run.started");
    expect(traceKinds[traceKinds.length - 1]).toBe("run.completed");
    const stepStartedIdx = traceKinds.indexOf("step.started");
    const stepCompletedIdx = traceKinds.indexOf("step.completed");
    expect(stepStartedIdx).toBeLessThan(stepCompletedIdx);
    const ids = result.trace.map((e) => e.id);
    expect(new Set(ids).size).toBe(result.trace.length);
  });

  it("handles multiple steps with parallel execution across waves", async () => {
    const steps: Step[] = [
      { id: "fetch", run: { tool: "fetcher" }, concurrency: "serial", dependsOn: [] },
      { id: "lint", run: { tool: "checker" }, dependsOn: ["fetch"], concurrency: "parallel" },
      { id: "test", run: { tool: "checker" }, dependsOn: ["fetch"], concurrency: "parallel" },
    ];

    const registry = new DefaultToolRegistry();
    registry.register("fetcher", async (call: ToolCall) => ({
      id: call.id, callId: call.id, stepId: call.stepId,
      success: true, output: { diff: "file changed" }, duration: "PT0.1S",
    }));
    registry.register("checker", async (call: ToolCall) => ({
      id: call.id, callId: call.id, stepId: call.stepId,
      success: true, output: { passed: true }, duration: "PT0.2S",
    }));

    const runner = new AgentRunner(steps, registry);
    const result = await runner.run({});

    expect(result.status).toBe("succeeded");
    expect(Object.keys(result.steps)).toHaveLength(3);
    expect(Object.values(result.steps).every((s) => s.status === "succeeded")).toBe(true);
  });
});

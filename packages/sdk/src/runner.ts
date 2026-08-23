import { AGENT_API_VERSION, AgentSpec, RunTrace, Step, StepTrace, ToolCall } from "./types.js";
import { ToolRegistry, ToolContext, toToolCall, toolConfigToInput } from "./tools.js";
import { ExecutionError } from "./errors.js";

export { RunTrace, Step, StepTrace, ToolCall } from "./types.js";
export type { AgentSpec } from "./types.js";
export { ToolRegistry, ToolContext } from "./tools.js";

/** Event hook callbacks a caller can attach to a run. */
export interface EventHooks {
  /** Fired after each step's status transitions. */
  onStep?: (event: { trace: RunTrace; step: StepTrace }) => void;
  /** Fired once when the overall run completes (success or failure). */
  onComplete?: (event: { trace: RunTrace }) => void;
  /** Fired when a step or tool throws an unrecoverable error. */
  onError?: (event: { trace: RunTrace; error: Error }) => void;
}

/** Options for {@link TaskForge.run}. */
export interface RunOptions {
  /** Working directory for tool invocations (defaults to process.cwd()). */
  cwd?: string;
  /** Extra env vars merged into the step environment. */
  env?: Record<string, string>;
  /** Event hooks. */
  hooks?: EventHooks;
  /** Optional pre-built tool registry; defaults to the built-in set. */
  tools?: ToolRegistry;
  /** Event payload substituted into prompts (PR title/diff, push info, etc.). */
  event?: Record<string, unknown>;
  /** If true, abort on the first failing step (default false: continue best-effort). */
  failFast?: boolean;
  /** Optional timeout in ms; defaults to 60s. */
  timeoutMs?: number;
}

/** A handle to a running agent execution — lets callers cancel + inspect. */
export interface RunningAgent extends Promise<RunTrace> {
  /** The live trace record (mutated in place). */
  trace: RunTrace;
  cancel(): void;
}

const DEFAULT_TIMEOUT = 60_000;

/**
 * TaskForge SDK core. Loads `.agent` files and executes their steps against a
 * registry of tools, emitting structured trace events + hooks.
 *
 * The runner is deliberately deterministic and dependency-free at runtime so
 * that `.agent` examples run anywhere (locally, in CI, or in the GitHub App).
 */
export class TaskForge {
  /** SDK version string — mirrors package.json at build time. */
  static readonly version = "0.1.0";
  static readonly apiVersion = AGENT_API_VERSION;

  readonly tools: ToolRegistry;

  constructor(opts: { tools?: ToolRegistry } = {}) {
    this.tools = opts.tools ?? ToolRegistry.default();
  }

  /** Load + validate an `.agent` file from disk. */
  async loadAgent(filePath: string) {
    const { loadAgentFile } = await import("./parser.js");
    return loadAgentFile(filePath);
  }

  /**
   * Execute an already-parsed agent spec.
   *
   * Steps are scheduled respecting `dependsOn`, run in parallel where the
   * dependency graph allows, and each step's `run` field is dispatched to the
   * matching tool (by name) or executed as a shell command if no tool matches.
   *
   * @param spec the validated {@link AgentSpec}
   * @param opts run options (cwd, env, hooks, event payload)
   * @returns a {@link RunningAgent} (a Promise that resolves to the trace).
   */
  run(spec: AgentSpec, opts: RunOptions = {}): RunningAgent {
    const cwd = opts.cwd ?? process.cwd();
    const env = { ...(opts.env ?? {}), ...(spec.spec.env ?? {}) };
    const hooks = opts.hooks ?? {};
    const failFast = opts.failFast ?? false;
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT;
    const toolCtx: ToolContext = { cwd, env, event: opts.event };

    const runId = `${spec.metadata.name}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const trace: RunTrace = {
      id: runId,
      agentName: spec.metadata.name,
      startedAt: new Date().toISOString(),
      status: "running",
      steps: spec.spec.steps.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        startedAt: new Date().toISOString(),
        status: "running",
        toolCalls: [],
      })),
      outputs: spec.spec.outputs ?? [],
    };

    let canceled = false;
    const failed = new Set<string>();
    const dispatched = new Set<string>();
    let remaining = spec.spec.steps.length;

    const self = this;

    // eslint-disable-next-line no-async-promise-executor
    const promise = new Promise<RunTrace>((resolve) => {
      const timer = setTimeout(() => {
        if (trace.status === "running") {
          trace.error = "Agent run timed out";
          if (hooks.onError) hooks.onError({ trace, error: new ExecutionError("Agent run timed out", { timeoutMs }) });
          finalize("failed");
        }
      }, timeoutMs);

      const schedule = () => {
        if (canceled) return;
        let progressed = false;
        for (const s of spec.spec.steps) {
          if (dispatched.has(s.id)) continue;
          const deps = s.dependsOn ?? [];
          if (deps.some((d) => failed.has(d))) {
            dispatched.add(s.id);
            progressed = true;
            markStep(s, "skipped", "skipped due to failed dependency");
            remaining -= 1;
            if (hooks.onStep) hooks.onStep({ trace, step: findStep(s.id) });
            if (failFast) { clearTimeout(timer); finalize("failed"); return; }
            continue;
          }
          if (deps.length > 0 && deps.some((d) => !dispatched.has(d))) continue;
          // all deps dispatched
          dispatched.add(s.id);
          progressed = true;
          self.executeStep(s, toolCtx, trace)
            .then((out) => {
              markStep(s, "succeeded", out);
              remaining -= 1;
              if (hooks.onStep) hooks.onStep({ trace, step: findStep(s.id) });
              maybeFinish(timer);
            })
            .catch((e: Error) => {
              failed.add(s.id);
              markStep(s, "failed", e.message);
              remaining -= 1;
              if (hooks.onStep) hooks.onStep({ trace, step: findStep(s.id) });
              if (hooks.onError) hooks.onError({ trace, error: e });
              if (failFast) { clearTimeout(timer); finalize("failed"); return; }
              maybeFinish(timer);
            });
        }
        if (progressed && remaining > 0 && !canceled) {
          queueMicrotask(schedule);
        }
      };

      const maybeFinish = (tm: NodeJS.Timeout) => {
        if (canceled) {
          finalize("canceled");
          return;
        }
        if (remaining > 0) {
          queueMicrotask(schedule);
          return;
        }
        clearTimeout(tm);
        finalize(failed.size > 0 ? "failed" : "succeeded");
      };

      function markStep(s: Step, status: StepTrace["status"], output: string) {
        const st = trace.steps.find((x) => x.id === s.id)!;
        st.status = status;
        st.output = output;
        st.endedAt = new Date().toISOString();
      }

      function findStep(id: string): StepTrace {
        return trace.steps.find((x) => x.id === id)!;
      }

      function finalize(status: RunTrace["status"]) {
        trace.status = status;
        trace.endedAt = new Date().toISOString();
        trace.summary = summarize(spec, trace);
        clearTimeout(timer);
        if (hooks.onComplete) hooks.onComplete({ trace });
        resolve(trace);
      }

      if (remaining === 0) {
        finalize("succeeded");
      } else {
        schedule();
      }
    }) as RunningAgent;

    promise.trace = trace;
    promise.cancel = () => {
      canceled = true;
      trace.status = "canceled";
      trace.error = "run was canceled by caller";
      trace.endedAt = new Date().toISOString();
    };

    return promise;
  }

  /** Execute a single step against the matching tool. */
  private async executeStep(s: Step, ctx: ToolContext, trace: RunTrace): Promise<string> {
    const tool = this.tools.get(s.run);
    if (tool) {
      const input = toolConfigToInput({ name: s.run });
      const stepCtx: ToolContext = { ...ctx, env: { ...ctx.env, ...(s.env ?? {}) } };
      const result = await tool.invoke(stepCtx, input);
      const tc: ToolCall = toToolCall(tool, input, result);
      const stepTrace = trace.steps.find((x) => x.id === s.id);
      if (stepTrace) stepTrace.toolCalls = [tc];
      return JSON.stringify(tc.output);
    }
    // No matching tool: treat `run` as a shell command.
    const shell = this.tools.get("shell");
    if (!shell) throw new ExecutionError(`No shell tool registered for step '${s.id}'`);
    const stepCtx: ToolContext = { ...ctx, env: { ...ctx.env, ...(s.env ?? {}) } };
    const result = await shell.invoke(stepCtx, { run: s.run });
    const tc: ToolCall = {
      name: "shell",
      input: { run: s.run },
      output: typeof result === "object" && result !== null ? (result as { output?: unknown }).output : undefined,
      ok: typeof result === "object" && result !== null && (result as { ok?: boolean }).ok !== false,
      at: new Date().toISOString(),
    };
    const stepTrace = trace.steps.find((x) => x.id === s.id);
    if (stepTrace) stepTrace.toolCalls = [tc];
    return JSON.stringify(tc.output);
  }
}

function summarize(spec: AgentSpec, t: RunTrace): string {
  const ok = t.steps.filter((s) => s.status === "succeeded").length;
  const failed = t.steps.filter((s) => s.status === "failed").length;
  return `${spec.metadata.name}: ${ok} step(s) succeeded, ${failed} failed. Status: ${t.status}.`;
}

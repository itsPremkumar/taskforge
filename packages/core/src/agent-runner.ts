import type {
  ContextData,
  RunResult,
  Step,
  StepExecution,
  StepStatus,
  TraceEvent,
  TraceEventKind,
  ToolCall,
  ToolResult,
  ToolRegistry,
} from "./types";
import { Context } from "./context";
import { StepGraphResolver } from "./step-graph-resolver";
import { renderTemplate } from "./template";
import { v4 as uuidv4 } from "uuid";
import { EventEmitter } from "node:events";

/**
 * The agent execution runner.
 *
 * Orchestrates the execution of an agent's step graph:
 *   - Resolves the topological wave ordering via `StepGraphResolver`.
 *   - Executes each wave, running parallel steps concurrently.
 *   - For each step, invokes registered tools (sandboxed via `ToolRegistry`).
 *   - Records trace events and accumulates step outputs into `Context`.
 *
 * Concurrent PR runs are isolated because each `agentRunner.run()` creates its
 * own `Context` and its own trace. The runner is safe to call concurrently from
 * different async contexts.
 */
export class AgentRunner extends EventEmitter {
  constructor(
    private readonly steps: Step[],
    private readonly tools: ToolRegistry,
    private readonly agentName: string = "taskforge-agent",
  ) {
    super();
  }

  /**
   * Execute the agent's step graph.
   * Returns a full `RunResult` with trace, step executions, and final context.
   */
  async run(event: Record<string, unknown>): Promise<RunResult> {
    const runId = uuidv4();
    const context = new Context(event);
    const trace: TraceEvent[] = [];
    const executions: Record<string, StepExecution> = {};

    const resolver = new StepGraphResolver(this.steps);
    const waves = resolver.resolve();

    trace.push(this.makeTraceEvent(runId, "run.started", {
      runId,
      waveCount: waves.length,
      stepCount: this.steps.length,
    }));

    let runFailed = false;
    let runError: string | undefined;

    for (const wave of waves) {
      // Execute all steps in this wave concurrently.
      const waveResults = await Promise.all(
        wave.map((step) => this.executeStep(step, runId, context, trace)),
      );

      for (const exec of waveResults) {
        executions[exec.step.id] = exec;
        context.merge(exec.output);

        if (exec.status === "failed") {
          runFailed = true;
          runError = exec.error;
          // Cancel remaining steps by skipping them.
          trace.push(this.makeTraceEvent(runId, "run.failed", {
            stepId: exec.step.id,
            error: exec.error,
          }));
          // Skip all remaining steps.
          for (const remaining of this.steps) {
            if (!executions[remaining.id]) {
              executions[remaining.id] = this.skipStep(remaining, runId, trace);
            }
          }
          break;
        }
      }

      if (runFailed) break;
    }

    const finalStatus = runFailed ? "failed" as const : "succeeded" as const;

    trace.push(this.makeTraceEvent(runId, "run.completed", {
      runId,
      status: finalStatus,
    }));

    const finalResult: RunResult = {
      runId,
      agent: this.agentName,
      status: finalStatus,
      steps: executions,
      finalContext: context.data,
      trace,
      error: runError,
      startedAt: trace[0]?.timestamp ?? new Date().toISOString(),
      endedAt: trace[trace.length - 1]?.timestamp,
    };

    if (finalStatus === "succeeded") {
      this.emit("complete", { trace: finalResult });
    } else if (this.listenerCount("error") > 0) {
      this.emit("error", { error: new Error(runError ?? "run failed") });
    }

    return finalResult;
  }

  /**
   * Execute a single step: resolve its tool calls, run them, collect outputs.
   */
  private async executeStep(
    step: Step,
    runId: string,
    context: Context,
    trace: TraceEvent[],
  ): Promise<StepExecution> {
    const startedAt = new Date().toISOString();

    trace.push(this.makeTraceEvent(runId, "step.started", {
      runId,
      stepId: step.id,
      stepName: step.name ?? step.id,
    }));

    const retryConfig = step.retry ?? { maxAttempts: 3, backoff: "exponential" };
    const maxAttempts = retryConfig.maxAttempts ?? 3;
    const backoff = retryConfig.backoff ?? "exponential";

    let attempt = 0;
    let lastError: string | undefined;
    let output: ContextData = {};
    let toolCalls: ToolCall[] = [];
    let toolResults: ToolResult[] = [];
    let status: StepStatus = "pending";

    while (attempt < maxAttempts) {
      attempt++;
      status = "running";

      if (attempt > 1) {
        trace.push(this.makeTraceEvent(runId, "step.retried", {
          stepId: step.id,
          attempt,
        }));
      }

      toolCalls = this.buildToolCalls(step, runId, context);
      toolResults = [];

      const results = await Promise.all(
        toolCalls.map((call) => this.executeToolCall(call, step, runId, trace)),
      );
      toolResults = results;

      // A step fails if any tool call fails.
      const failed = results.find((r) => !r.success);
      if (failed) {
        lastError = failed.error;
        output = {};
        if (attempt < maxAttempts) {
          await this.sleep(this.backoffMs(attempt, backoff));
          continue;
        }
        status = "failed";
        break;
      }

      // Collect successful outputs into step output.
      output = this.collectOutputs(step, results);
      lastError = undefined;
      status = "succeeded";
      break;
    }

    const endedAt = new Date().toISOString();

    trace.push(this.makeTraceEvent(runId, status === "succeeded" ? "step.completed" : "step.failed", {
      runId,
      stepId: step.id,
      status,
      attempt,
      ...(lastError ? { error: lastError } : {}),
    }));

    const execution: StepExecution = {
      step,
      status,
      toolCalls,
      toolResults,
      output,
      error: lastError,
      startedAt,
      endedAt,
      attempt,
    };

    this.emit("step", { step: execution });

    return execution;
  }

  /** Build tool calls for a step, resolving `with` params against context.
   *  String params are rendered as Go-style templates (`{{.Field.Path}}`)
   *  against the event + context data. */
  private buildToolCalls(step: Step, runId: string, context: Context): ToolCall[] {
    const calls: ToolCall[] = [];
    const toolName = step.run.tool;
    if (!toolName) return calls;

    if (!this.tools.has(toolName)) {
      // Treat unregistered tool as a single failed call.
      calls.push({
        id: uuidv4(),
        stepId: step.id,
        name: toolName,
        arguments: {},
      });
      return calls;
    }

    const templateData = { ...context.eventData, ...context.data };
    const withParams = step.run.with ?? {};
    const resolvedArgs: Record<string, unknown> = {};

    for (const [key, param] of Object.entries(withParams)) {
      if (param !== null && typeof param === "object" && !Array.isArray(param) && "from" in param) {
        const ref = (param as { from: string }).from;
        resolvedArgs[key] = context.get(ref);
      } else if (typeof param === "string") {
        // Render string params as templates against the context
        resolvedArgs[key] = renderTemplate(param, templateData);
      } else {
        resolvedArgs[key] = param;
      }
    }

    calls.push({
      id: uuidv4(),
      stepId: step.id,
      name: toolName,
      arguments: resolvedArgs,
    });

    return calls;
  }

  /** Execute a single tool call, recording trace events. */
  private async executeToolCall(
    call: ToolCall,
    step: Step,
    runId: string,
    trace: TraceEvent[],
  ): Promise<ToolResult> {
    trace.push(this.makeTraceEvent(runId, "tool.started", {
      runId,
      stepId: step.id,
      toolCallId: call.name,
      toolName: call.name,
    }));

    const result = await this.tools.execute(call);

    trace.push(this.makeTraceEvent(runId, result.success ? "tool.completed" : "tool.failed", {
      runId,
      stepId: step.id,
      toolCallId: call.name,
      success: result.success,
      ...(result.error ? { error: result.error } : {}),
    }));

    return result;
  }

  /** Collect successful tool outputs into the step's output context. */
  private collectOutputs(step: Step, results: ToolResult[]): ContextData {
    const output: ContextData = {};
    if (!step.outputs) return output;

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const outSpec = step.outputs[i];
      if (result.success && outSpec) {
        output[outSpec.id] = result.output;
      }
    }

    return output;
  }

  /** Create a skipped step execution (used when a prior step failed). */
  private skipStep(step: Step, runId: string, trace: TraceEvent[]): StepExecution {
    trace.push(this.makeTraceEvent(runId, "step.skipped", {
      stepId: step.id,
    }));

    return {
      step,
      status: "skipped",
      toolCalls: [],
      toolResults: [],
      output: {},
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      attempt: 0,
    };
  }

  private makeTraceEvent(
    runId: string,
    kind: TraceEventKind,
    payload: Record<string, unknown> = {},
  ): TraceEvent {
    return {
      id: uuidv4(),
      runId,
      stepId: payload.stepId as string | undefined,
      toolCallId: payload.toolCallId as string | undefined,
      kind,
      timestamp: new Date().toISOString(),
      message: payload.message as string | undefined,
      payload,
    };
  }

  private backoffMs(attempt: number, strategy: string): number {
    switch (strategy) {
      case "constant":
        return 500;
      case "linear":
        return attempt * 1000;
      case "exponential":
      default:
        return Math.pow(2, attempt) * 500;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

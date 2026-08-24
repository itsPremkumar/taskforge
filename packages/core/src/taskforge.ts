/**
 * TaskForge — high-level facade combining the parser, runner, and outputs.
 *
 * This is the main entry point for programmatic usage:
 *   const tf = new TaskForge();
 *   const result = await tf.run("agent.yml", { eventData: {...} });
 *
 *   // Or from a parsed AgentFile:
 *   const agent = tf.parse("agent.yml");
 *   const result = await tf.runAgent(agent, { eventData: {...} });
 */

import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { AgentParser } from "./agent-parser.js";
import { AgentRunner } from "./agent-runner.js";
import { Context } from "./context.js";
import { DefaultToolRegistry } from "./tool-registry.js";
import { registerBuiltins } from "./built-in-tools.js";
import { writeOutputs, formatTrace } from "./outputs.js";
import type { AgentFile, RunResult, ToolRegistry, OutputSpec, Step, StepExecution, TraceEvent } from "./types";
import { renderTemplate } from "./template.js";

export interface TaskForgeRunOptions {
  /** Working directory for tool invocations. */
  cwd?: string;
  /** Event type that triggered the run (e.g. "pull_request"). */
  event?: string;
  /** Event payload data — available as template variables. */
  eventData?: Record<string, unknown>;
  /** Write trace JSON to this path. */
  trace?: string;
  /** Write outputs (pr_comment, artifact, etc.) to this directory. */
  outputDir?: string;
  /** Custom tool registry (defaults to built-in tools). */
  tools?: ToolRegistry;
  /** Run timeout in milliseconds. */
  timeout?: number;
  /** Live execution hooks. */
  hooks?: {
    onStep?: (info: { step: StepExecution }) => void;
    onComplete?: (info: { trace: RunResult }) => void;
    onError?: (info: { error: Error }) => void;
  };
}

export interface RunningAgent {
  /** Full trace of the run. */
  trace: RunResult;
  /** Cancel the run (if still in progress). */
  cancel(): Promise<void>;
}

/**
 * High-level TaskForge orchestrator.
 *
 * Combines agent parsing, context building, step graph resolution,
 * tool execution, and output writing into a single facade.
 */
export class TaskForge {
  readonly tools: ToolRegistry;

  constructor(opts: { tools?: ToolRegistry } = {}) {
    this.tools = opts.tools ?? new DefaultToolRegistry();
    // Register built-in tools if the registry is empty
    if (!this.tools.has("shell")) {
      registerBuiltins(this.tools);
    }
  }

  /** Parse an .agent.yml file content string into an AgentFile. */
  parse(content: string): AgentFile {
    return new AgentParser().parse(content);
  }

  /**
   * Run an agent file from a file path.
   *
   * @param filePath Path to the .agent.yml file
   * @param opts Run options (event data, trace path, output dir, etc.)
   * @returns A RunningAgent that exposes the trace and a cancel method
   */
  async run(filePath: string, opts: TaskForgeRunOptions = {}): Promise<RunningAgent> {
    const cwd = opts.cwd ?? process.cwd();
    const absPath = resolve(cwd, filePath);

    if (!existsSync(absPath)) {
      throw new Error(`Agent file not found: ${absPath}`);
    }

    const content = readFileSync(absPath, "utf-8");
    const agent = new AgentParser().parse(content);
    return this.runAgent(agent, opts);
  }

  /**
   * Run a parsed agent file.
   *
   * @param agent The parsed AgentFile
   * @param opts Run options
   * @returns A RunningAgent that exposes the trace and a cancel method
   */
  async runAgent(agent: AgentFile, opts: TaskForgeRunOptions = {}): Promise<RunningAgent> {
    const cwd = opts.cwd ?? process.cwd();
    const eventData = opts.eventData ?? {};

    // Build the full event context
    const event = { ...eventData, env: { ...(agent.spec.env ?? {}) } };

    // Create the runner
    const runner = new AgentRunner(
      agent.spec.steps,
      this.tools,
      agent.metadata.name ?? "agent",
    );

    // Set up hooks
    if (opts.hooks) {
      runner.on("step", (info: { step: StepExecution }) => {
        opts.hooks?.onStep?.(info);
      });
      runner.on("complete", (info: { trace: RunResult }) => {
        opts.hooks?.onComplete?.(info);
      });
      runner.on("error", (info: { error: Error }) => {
        opts.hooks?.onError?.(info);
      });
    }

    // Run with timeout
    let cancelled = false;
    const timeout = opts.timeout ?? 60_000;
    const timer = setTimeout(() => {
      cancelled = true;
    }, timeout);

    let trace: RunResult;
    try {
      trace = await runner.run(event);
    } catch (err) {
      clearTimeout(timer);
      throw err;
    } finally {
      clearTimeout(timer);
    }

    // Write trace if requested
    if (opts.trace) {
      const tracePath = resolve(cwd, opts.trace);
      const traceDir = join(tracePath, "..");
      if (!existsSync(traceDir)) mkdirSync(traceDir, { recursive: true });
      writeFileSync(tracePath, JSON.stringify(trace, null, 2), "utf-8");
    }

    // Write outputs if requested
    if (opts.outputDir) {
      const outputDir = resolve(cwd, opts.outputDir);
      await writeOutputs(agent, trace, {
        outputDir,
        github: opts.eventData?.github as any,
      });
    }

    const cancel = async () => {};

    return { trace, cancel };
  }

  /** Format a trace as a markdown PR comment. */
  formatTrace(result: RunResult | null, agent: AgentFile): string {
    return formatTrace(result, agent);
  }

  /** Render a template string against the given data. */
  render(template: string, data: Record<string, unknown>): string {
    return renderTemplate(template, data);
  }

  /**
   * Static version identifier.
   */
  static version = "0.2.0";

  /**
   * Static API version string.
   */
  static apiVersion = "taskforge.dev/v1";
}

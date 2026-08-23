/**
 * Core domain types for the TaskForge .agent file format.
 *
 * The `.agent` file format is a YAML document describing a single agentic
 * development task: the model to use, the instructions to follow, the tools
 * it may invoke, environment variables, and an ordered list of steps the
 * runner executes. This module is the single source of truth for that schema
 * in TypeScript.
 */

/** Schema version. Bump when the on-disk format changes in a backward-incompatible way. */
export const AGENT_API_VERSION = "taskforge.dev/v1";

/** A trigger event that causes the agent to run. */
export type TriggerEvent =
  | "pull_request"
  | "issue_comment"
  | "push"
  | "schedule"
  | "workflow_dispatch";

/** Actions within a trigger event that the agent responds to. */
export type TriggerAction =
  | "opened"
  | "synchronize"
  | "closed"
  | "reopened"
  | "edited"
  | "labeled"
  | "unlabeled"
  | "created"
  | "deleted";

/** A single trigger rule: run the agent when this event + action fires. */
export interface Trigger {
  /** The GitHub event that starts the agent. */
  event: TriggerEvent;
  /** One or more actions within the event that qualify (defaults to all). */
  actions?: TriggerAction[];
  /** Optional path filter; agent only runs when matching files change. */
  paths?: string[];
}

/** A tool the agent may invoke during a step. */
export type ToolName =
  | "github"
  | "shell"
  | "fs"
  | "git"
  | "http"
  | "grep"
  | string;

/** Configuration for a tool. Shape is tool-specific — recorded as a record. */
export interface ToolConfig {
  name: ToolName;
  /** Free-form tool-specific configuration. */
  config?: Record<string, unknown>;
}

/** A single executable step in the agent's plan. */
export interface Step {
  /** Unique identifier used for refs and tracing. */
  id: string;
  /** Human-readable label printed in traces. */
  name: string;
  /** The action / tool call to perform. */
  run: string;
  /** Optional shell image / env override specific to this step. */
  env?: Record<string, string>;
  /** Optional dependency list — steps run once their deps complete. */
  dependsOn?: string[];
  /** Optional human description of the expected outcome. */
  description?: string;
}

/** Where an agent's output is written. */
export type OutputType =
  | "pr_comment"
  | "artifact"
  | "env_file"
  | "log";

/** A single output sink for an agent run. */
export interface Output {
  type: OutputType;
  /** Name for artifact / env_file outputs. */
  name?: string;
  /** For artifacts: the trace record to emit. */
  trace?: boolean;
}

/** Model reference, e.g. "anthropic/claude-3.5-sonnet". */
export interface ModelRef {
  /** Provider/model string. */
  id: string;
  /** Optional max tokens ceiling. */
  maxTokens?: number;
  /** Optional temperature. */
  temperature?: number;
}

/**
 * The full `.agent` definition — what gets loaded from a `.agent.yml` file.
 * Mirrors the JSON Schema in `spec/agent.schema.json`.
 */
export interface AgentSpec {
  /** `apiVersion` — must be `taskforge.dev/v1`. */
  apiVersion: string;
  /** `kind` — always `Agent`. */
  kind: "Agent";
  metadata: {
    /** Agent name — used for `taskforge run <name>`. */
    name: string;
    /** Semantic version of this agent definition. */
    version?: string;
    /** Short, one-line description. */
    description?: string;
    /** Free-form labels for filtering / grouping. */
    labels?: Record<string, string>;
    /** Author contact. */
    author?: string;
  };
  spec: {
    /** Human-facing description (shown in dashboards / `tf examples`). */
    description: string;
    /** LLM model to drive the agent. */
    model: string | ModelRef;
    /** Event triggers (PR / push / schedule). */
    triggers?: Trigger[];
    /** System + event prompt templates (templated on PR metadata). */
    prompts: {
      system: string;
      onEvent: string;
      /** Optional per-step prompt overrides. */
      steps?: Record<string, string>;
    };
    /** Tool inventory the agent may call. */
    tools: ToolConfig[];
    /** Ordered list of steps the runner executes. */
    steps: Step[];
    /** Output sinks written back after the run. */
    outputs: Output[];
    /** Environment variables available to all steps. */
    env?: Record<string, string>;
  };
}

/** Result of parsing + validating an `.agent` file. */
export interface ParsedAgent {
  /** The normalized, validated spec. */
  spec: AgentSpec;
  /** Absolute path the file was loaded from. */
  sourcePath: string;
  /** JSON Schema validation diagnostics (empty when valid). */
  errors: string[];
}

/** A single step as observed by event hooks. */
export interface StepTrace {
  id: string;
  name: string;
  description?: string;
  /** ISO timestamp when the step started. */
  startedAt: string;
  /** ISO timestamp when the step finished (set on completion). */
  endedAt?: string;
  /** `"running" | "succeeded" | "failed" | "skipped"` */
  status: "running" | "succeeded" | "failed" | "skipped";
  /** Output captured from the step. */
  output?: string;
  /** Tool calls made during the step. */
  toolCalls?: ToolCall[];
}

/** A single tool call made by the agent. */
export interface ToolCall {
  name: ToolName;
  input: Record<string, unknown>;
  /** Result returned by the tool. */
  output?: unknown;
  /** Whether the call succeeded. */
  ok: boolean;
  /** ISO timestamp. */
  at: string;
}

/** A full execution trace for an agent run. */
export interface RunTrace {
  id: string;
  agentName: string;
  startedAt: string;
  endedAt?: string;
  status: "running" | "succeeded" | "failed" | "canceled";
  steps: StepTrace[];
  /** Aggregated output sinks this run produced. */
  outputs: Output[];
  /** Final LLM summary, if any. */
  summary?: string;
  error?: string;
}

/** Event payloads delivered to `TaskForge` event hooks. */
export interface StepEvent {
  trace: RunTrace;
  step: StepTrace;
}

export interface CompleteEvent {
  trace: RunTrace;
}

export interface ErrorEvent {
  trace: RunTrace;
  error: Error;
}

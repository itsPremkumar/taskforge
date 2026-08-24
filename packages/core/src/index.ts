/**
 * TaskForge Core — Orchestration Engine
 *
 * The universal primitives that power TaskForge. Any execution backend
 * (GitHub App, CLI runner, self-hosted) can import these:
 *
 *   - `AgentParser` — parse `.agent.yml` definitions
 *   - `Context` — per-run context/state manager with snapshot history
 *   - `StepGraphResolver` — resolve step dependencies into parallel waves
 *   - `AgentRunner` — execute a step graph against a ToolRegistry
 *   - `DefaultToolRegistry` — in-memory tool registry (extension point)
 *
 * @packageDocumentation
 */

export * from "./types";
export { Context } from "./context";
export { StepGraphResolver } from "./step-graph-resolver";
export { AgentRunner } from "./agent-runner";
export { DefaultToolRegistry, durationSince } from "./tool-registry";
export { AgentParser, parseAgent, parseAgentSync, loadAgentFile } from "./agent-parser";
export {
  shellTool,
  fsTool,
  gitTool,
  githubTool,
  httpTool,
  grepTool,
  registerBuiltins,
} from "./built-in-tools";
export { TaskForge } from "./taskforge";
export type { TaskForgeRunOptions, RunningAgent } from "./taskforge";
export { renderTemplate, renderSystemPrompt, renderEventPrompt } from "./template";
export type { TemplateData } from "./template";
export { writeOutputs, formatTrace } from "./outputs";
export type { OutputContext, OutputResult } from "./outputs";

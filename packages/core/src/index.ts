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
export { AgentParser, parseAgent, parseAgentSync } from "./agent-parser";

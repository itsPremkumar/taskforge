/**
 * Typed errors for the TaskForge core engine.
 *
 * The core engine builds on the SDK's error hierarchy
 * (`@taskforge/sdk`). These errors extend that hierarchy with
 * engine-specific failure modes: graph cycles, circuit-breaker
 * open state, context resolution failures, and service dispatch errors.
 */

import {
  TaskForgeError,
  ExecutionError,
  ToolError,
} from "@taskforge/sdk";

/** Core engine error codes, extending the SDK's codes. */
export type CoreErrorCode =
  | "TF_INVALID_FILE"
  | "TF_PARSE_ERROR"
  | "TF_SCHEMA_ERROR"
  | "TF_EXECUTION_ERROR"
  | "TF_TOOL_ERROR"
  | "TF_TIMEOUT"
  | "TF_GRAPH_ERROR"
  | "TF_CIRCUIT_OPEN"
  | "TF_RETRY_EXHAUSTED"
  | "TF_CONTEXT_ERROR"
  | "TF_SERVICE_ERROR";

/** Base error for all core engine failures. */
export class CoreError extends TaskForgeError {
  constructor(
    code: CoreErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    // The SDK's TaskForgeError expects TaskForgeErrorCode; we widen via cast
    // since our CoreErrorCode is a superset.
    super({ code: code as "TF_INVALID_FILE" | "TF_PARSE_ERROR" | "TF_SCHEMA_ERROR" | "TF_EXECUTION_ERROR" | "TF_TOOL_ERROR" | "TF_TIMEOUT", message, details });
    this.name = "CoreError";
    // Store the full code (including core-specific) on the instance.
    Object.defineProperty(this, "code", { value: code, writable: false, enumerable: true });
  }
}

/** Raised when the step dependency graph has a cycle or invalid dependency. */
export class GraphError extends CoreError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("TF_GRAPH_ERROR", message, details);
    this.name = "GraphError";
  }
}

/** Raised when the circuit breaker is open and blocks execution. */
export class CircuitOpenError extends CoreError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("TF_CIRCUIT_OPEN", message, details);
    this.name = "CircuitOpenError";
  }
}

/** Raised when all retry attempts for a step are exhausted. */
export class RetryExhaustedError extends CoreError {
  readonly stepId: string;
  readonly attempts: number;

  constructor(stepId: string, attempts: number, message: string) {
    super("TF_RETRY_EXHAUSTED", message, { stepId, attempts });
    this.stepId = stepId;
    this.attempts = attempts;
    this.name = "RetryExhaustedError";
  }
}

/** Raised when a context store lookup or mutation fails. */
export class ContextError extends CoreError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("TF_CONTEXT_ERROR", message, details);
    this.name = "ContextError";
  }
}

/** Raised when a service (web/api/worker/cron) dispatch fails. */
export class ServiceError extends CoreError {
  readonly service: string;

  constructor(service: string, detail: string) {
    super("TF_SERVICE_ERROR", `Service '${service}' failed: ${detail}`, {
      service,
      detail,
    });
    this.service = service;
    this.name = "ServiceError";
  }
}

/** Re-export SDK error types for convenience. */
export { TaskForgeError, ExecutionError, ToolError };
export type { TaskForgeErrorCode } from "@taskforge/sdk";

// Re-export commonly used SDK types.
export type {
  AgentSpec,
  Step,
  StepTrace,
  RunTrace,
  ToolCall,
  ToolContext,
  ToolConfig,
  ParsedAgent,
} from "@taskforge/sdk";

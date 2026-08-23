/**
 * Typed errors for the TaskForge SDK. Each error carries a `code` so callers
 * can switch on known failure modes (parse, validation, execution) instead
 * of string-matching messages.
 */

export type TaskForgeErrorCode =
  | "TF_INVALID_FILE"
  | "TF_PARSE_ERROR"
  | "TF_SCHEMA_ERROR"
  | "TF_EXECUTION_ERROR"
  | "TF_TOOL_ERROR"
  | "TF_TIMEOUT";

export interface TaskForgeErrorOptions {
  code: TaskForgeErrorCode;
  message: string;
  cause?: unknown;
  details?: Record<string, unknown>;
}

/** Base error class for all TaskForge SDK errors. */
export class TaskForgeError extends Error {
  public readonly code: TaskForgeErrorCode;
  public readonly details?: Record<string, unknown>;
  public readonly cause?: unknown;

  constructor(opts: TaskForgeErrorOptions) {
    super(opts.message);
    this.name = "TaskForgeError";
    this.code = opts.code;
    this.details = opts.details;
    this.cause = opts.cause;
    // Restore prototype chain when targeting ES5 (TS strict-mode fix-up).
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Raised when an `.agent` file cannot be read / is not valid YAML. */
export class FileParseError extends TaskForgeError {
  constructor(message: string, cause?: unknown) {
    super({ code: "TF_PARSE_ERROR", message, cause });
    this.name = "FileParseError";
  }
}

/** Raised when an `.agent` file parses but fails schema validation. */
export class SchemaError extends TaskForgeError {
  constructor(message: string, details?: Record<string, unknown>) {
    super({ code: "TF_SCHEMA_ERROR", message, details });
    this.name = "SchemaError";
  }
}

/** Raised when a step/tool fails during execution. */
export class ExecutionError extends TaskForgeError {
  constructor(message: string, details?: Record<string, unknown>) {
    super({ code: "TF_EXECUTION_ERROR", message, details });
    this.name = "ExecutionError";
  }
}

/** Raised when a tool returns an error response. */
export class ToolError extends TaskForgeError {
  constructor(tool: string, detail: string) {
    super({
      code: "TF_TOOL_ERROR",
      message: `Tool '${tool}' failed: ${detail}`,
      details: { tool, detail },
    });
    this.name = "ToolError";
  }
}

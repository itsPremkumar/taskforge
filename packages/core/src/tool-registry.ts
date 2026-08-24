import type { ToolCall, ToolHandler, ToolResult, ToolRegistry } from "./types";

export {
  type ToolCall,
  type ToolHandler,
  type ToolResult,
  type ToolRegistry,
};

/**
 * In-memory tool registry. Handlers execute tool calls synchronously per-step.
 *
 * This registry is the extension point for any sandboxed tool: a `shell` tool
 * would run commands in a containerized worker, a `github` tool would call the
 * GitHub API, etc. Each handler is responsible for its own timeout isolation.
 */
export class DefaultToolRegistry implements ToolRegistry {
  private readonly handlers = new Map<string, ToolHandler>();

  register(name: string, handler: ToolHandler): void {
    if (this.handlers.has(name)) {
      throw new Error(`Tool "${name}" is already registered`);
    }
    this.handlers.set(name, handler);
  }

  has(name: string): boolean {
    return this.handlers.has(name);
  }

  async execute(call: ToolCall): Promise<ToolResult> {
    const handler = this.handlers.get(call.name);
    if (!handler) {
      return {
        id: call.id,
        callId: call.id,
        stepId: call.stepId,
        success: false,
        output: null,
        error: `Tool "${call.name}" is not registered`,
        duration: "PT0S",
      };
    }

    const started = Date.now();
    try {
      const result = await handler(call);
      return result;
    } catch (err) {
      return {
        id: call.id,
        callId: call.id,
        stepId: call.stepId,
        success: false,
        output: null,
        error: err instanceof Error ? err.message : String(err),
        duration: durationSince(started),
      };
    }
  }
}

export function durationSince(startedMs: number): string {
  const ms = Date.now() - startedMs;
  return `PT${Number((ms / 1000).toFixed(3))}S`;
}

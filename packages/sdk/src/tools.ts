import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { ToolConfig, ToolCall } from "./types.js";

/** Context the runner passes to every tool invocation. */
export interface ToolContext {
  /** Working directory for the step (defaults to the agent's repo root). */
  cwd: string;
  /** Environment variables available to the step. */
  env: Record<string, string>;
  /** Event payload the agent was triggered with (templated into prompts). */
  event?: Record<string, unknown>;
}

/** A tool implementation: turns a tool call into a structured result. */
export interface Tool {
  readonly name: string;
  readonly description: string;
  invoke(ctx: ToolContext, input: Record<string, unknown>): Promise<unknown> | unknown;
}

/** Registry of built-in tools the runner ships with. */
export class ToolRegistry {
  private tools = new Map<string, Tool>();

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  list(): Tool[] {
    return Array.from(this.tools.values());
  }

  /** Build a registry pre-populated with the built-in tools. */
  static default(): ToolRegistry {
    const reg = new ToolRegistry();
    reg.register(ShellTool);
    reg.register(FsTool);
    reg.register(GitTool);
    reg.register(HttpTool);
    reg.register(GrepTool);
    return reg;
  }
}

/** Built-in shell tool. Runs a command in a working directory. */
export const ShellTool: Tool = {
  name: "shell",
  description: "Run a shell command in the agent's working directory.",
  invoke(ctx: ToolContext, input: Record<string, unknown>): unknown {
    const cmd = String(input.run ?? input.command ?? "");
    if (!cmd) return { ok: false, error: "no 'run' or 'command' provided" };
    const timeout = input.timeout ? Number(input.timeout) : 30_000;
    try {
      const out = execSync(cmd, {
        cwd: ctx.cwd,
        env: { ...process.env, ...ctx.env },
        timeout,
        encoding: "utf-8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      return { ok: true, output: out };
    } catch (e: any) {
      return { ok: false, error: e.message ?? String(e), output: e.stdout ?? "" };
    }
  },
};

/** Built-in filesystem tool: read/write/list/stat. */
export const FsTool: Tool = {
  name: "fs",
  description: "Read, write, list, and inspect files in the working directory.",
  invoke(ctx: ToolContext, input: Record<string, unknown>): unknown {
    const op = String(input.op ?? "read");
    const path = String(input.path ?? input.file ?? "");
    const abs = isAbsolute(path) ? path : resolve(ctx.cwd, path);
    try {
      switch (op) {
        case "read":
          return { ok: true, output: readFileSync(abs, "utf-8") };
        case "write": {
          const dir = join(abs, "..");
          if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
          writeFileSync(abs, String(input.content ?? ""), "utf-8");
          return { ok: true, output: `wrote ${abs}` };
        }
        case "stat": {
          const s = statSync(abs);
          return { ok: true, output: { size: s.size, isDirectory: s.isDirectory(), isFile: s.isFile() } };
        }
        case "list": {
          const entries = readdirSync(abs, { withFileTypes: true });
          return { ok: true, output: entries.map((e) => e.name) };
        }
        default:
          return { ok: false, error: `unknown fs op: ${op}` };
      }
    } catch (e: any) {
      return { ok: false, error: e.message ?? String(e) };
    }
  },
};

/** Built-in git tool: status / diff / log. */
export const GitTool: Tool = {
  name: "git",
  description: "Read git state: status, diff, recent log.",
  invoke(ctx: ToolContext, input: Record<string, unknown>): unknown {
    const op = String(input.op ?? "status");
    const cmd = `git -C ${ctx.cwd} ${op}`;
    try {
      const out = execSync(cmd, { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] }).trim();
      return { ok: true, output: out };
    } catch (e: any) {
      return { ok: false, error: e.message ?? String(e) };
    }
  },
};

/** Built-in HTTP tool (GET by default). */
export const HttpTool: Tool = {
  name: "http",
  description: "Issue an HTTP request and return status + body.",
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  invoke(_ctx: ToolContext, input: Record<string, unknown>): unknown {
    const method = String(input.method ?? "GET").toUpperCase();
    const url = String(input.url ?? "");
    if (!url) return { ok: false, error: "no 'url' provided" };
    try {
      // Native fetch is available in Node 18+, no dependency needed.
      const res = fetch(url, { method, headers: input.headers as Record<string, string> });
      return res.then(
        (r) => r.text().then((body) => ({ ok: true, output: { status: r.status, body } })),
        (e: any) => ({ ok: false, error: e.message ?? String(e) }),
      );
    } catch (e: any) {
      return { ok: false, error: e.message ?? String(e) };
    }
  },
};

/** Built-in grep tool (cross-platform, pure stdlib). */
export const GrepTool: Tool = {
  name: "grep",
  description: "Search file contents for a pattern (case-insensitive).",
  invoke(ctx: ToolContext, input: Record<string, unknown>): unknown {
    const pattern = String(input.pattern ?? input.query ?? "");
    const file = input.path ? String(input.path) : ".";
    const abs = isAbsolute(file) ? file : resolve(ctx.cwd, file);
    if (!existsSync(abs)) return { ok: false, error: `path not found: ${abs}` };
    const regex = new RegExp(pattern, String(input.flags ?? "i"));
    const matches: string[] = [];
    try {
      const s = statSync(abs);
      if (s.isDirectory()) {
        const entries = readdirSync(abs, { withFileTypes: true });
        for (const e of entries) {
          const child = join(abs, e.name);
          if (e.isDirectory()) {
            // recurse one level
            const sub = readdirSync(child, { withFileTypes: true });
            for (const se of sub) {
              if (!se.isFile()) continue;
              const fp = join(child, se.name);
              const content = readFileSync(fp, "utf-8");
              const lines = content.split(/\r?\n/);
              lines.forEach((ln, i) => {
                if (regex.test(ln)) matches.push(`${relative(ctx.cwd, fp)}:${i + 1}: ${ln}`);
              });
            }
          } else if (e.isFile()) {
            const content = readFileSync(child, "utf-8");
            const lines = content.split(/\r?\n/);
            lines.forEach((ln, i) => {
              if (regex.test(ln)) matches.push(`${relative(ctx.cwd, child)}:${i + 1}: ${ln}`);
            });
          }
        }
      } else {
        const content = readFileSync(abs, "utf-8");
        const lines = content.split(/\r?\n/);
        lines.forEach((ln, i) => {
          if (regex.test(ln)) matches.push(`${relative(ctx.cwd, abs)}:${i + 1}: ${ln}`);
        });
      }
    } catch (e: any) {
      return { ok: false, error: e.message ?? String(e) };
    }
    return { ok: true, output: matches, count: matches.length };
  },
};

/** Turn a tool result into a {@link ToolCall} record for tracing. */
export function toToolCall(tool: Tool, input: Record<string, unknown>, result: unknown): ToolCall {
  const ok = result !== null && typeof result === "object" && (result as { ok?: boolean }).ok !== false;
  return {
    name: tool.name as ToolCall["name"],
    input,
    output: typeof result === "object" && result !== null
      ? (result as { output?: unknown }).output
      : String(result),
    ok,
    at: new Date().toISOString(),
  };
}

/** Resolve a tool config's `config` field into the input map a tool expects. */
export function toolConfigToInput(tc: ToolConfig): Record<string, unknown> {
  return tc.config ?? {};
}

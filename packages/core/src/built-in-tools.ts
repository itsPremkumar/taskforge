/**
 * Built-in tool handlers for the TaskForge orchestration engine.
 *
 * Each tool implements the `ToolHandler` interface:
 *   (call: ToolCall) => Promise<ToolResult>
 *
 * The registry registers these via `DefaultToolRegistry`.
 */

import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import type { ToolCall, ToolResult } from "./types";
import { durationSince } from "./tool-registry";

/** Create a successful tool result. */
function ok(call: ToolCall, output: unknown): ToolResult {
  return {
    id: call.id,
    callId: call.id,
    stepId: call.stepId,
    success: true,
    output,
    duration: "PT0.001S",
  };
}

/** Create a failed tool result. */
function fail(call: ToolCall, error: string): ToolResult {
  return {
    id: call.id,
    callId: call.id,
    stepId: call.stepId,
    success: false,
    output: null,
    error,
    duration: "PT0.001S",
  };
}

/** Shell tool — runs a command in the working directory. */
export const shellTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const cmd = String(args.run ?? args.command ?? "");
  if (!cmd) return fail(call, "no 'run' or 'command' provided");
  const timeout = args.timeout ? Number(args.timeout) : 30_000;
  const cwd = typeof args.cwd === "string" ? args.cwd : process.cwd();

  const started = Date.now();
  try {
    const out = execSync(cmd, {
      cwd,
      timeout,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: out, duration: durationSince(started) };
  } catch (e: any) {
    return {
      id: call.id,
      callId: call.id,
      stepId: call.stepId,
      success: false,
      output: e.stdout ?? "",
      error: e.message ?? String(e),
      duration: durationSince(started),
    };
  }
};

/** Filesystem tool: read, write, list, stat. */
export const fsTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const op = String(args.op ?? "read");
  const path = String(args.path ?? args.file ?? "");
  const cwd = typeof args.cwd === "string" ? args.cwd : process.cwd();
  const abs = isAbsolute(path) ? path : resolve(cwd, path);
  const started = Date.now();

  try {
    switch (op) {
      case "read":
        return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: readFileSync(abs, "utf-8"), duration: durationSince(started) };
      case "write": {
        const dir = join(abs, "..");
        if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
        writeFileSync(abs, String(args.content ?? ""), "utf-8");
        return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: `wrote ${abs}`, duration: durationSince(started) };
      }
      case "stat": {
        const s = statSync(abs);
        return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: { size: s.size, isDirectory: s.isDirectory(), isFile: s.isFile() }, duration: durationSince(started) };
      }
      case "list": {
        const entries = readdirSync(abs, { withFileTypes: true });
        return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: entries.map((e) => e.name), duration: durationSince(started) };
      }
      default:
        return fail(call, `unknown fs op: ${op}`);
    }
  } catch (e: any) {
    return fail(call, e.message ?? String(e));
  }
};

/** Git tool: status, diff, log. */
export const gitTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const op = String(args.op ?? "status");
  const cwd = typeof args.cwd === "string" ? args.cwd : process.cwd();
  const started = Date.now();
  try {
    const out = execSync(`git -C ${cwd} ${op}`, {
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
    return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: out, duration: durationSince(started) };
  } catch (e: any) {
    return fail(call, e.message ?? String(e));
  }
};

/**
 * GitHub tool — interact with the GitHub API.
 *
 * Operations: `pr` (get PR metadata), `comment` (post PR comment),
 * `status` (set commit status), `files` (list PR files).
 */
export const githubTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const started = Date.now();
  const token = String(args.token ?? process.env.GITHUB_TOKEN ?? "");
  if (!token) return fail(call, "no 'token' provided and GITHUB_TOKEN not set");

  const op = String(args.op ?? "comment");
  const owner = String(args.owner ?? "");
  const repo = String(args.repo ?? "");
  const pr = args.pr ? Number(args.pr) : undefined;

  if (!owner || !repo) return fail(call, "owner and repo are required");

  const baseUrl = args.baseUrl ? String(args.baseUrl) : "https://api.github.com";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "taskforge-core",
  };

  try {
    let res: Response;
    switch (op) {
      case "comment": {
        if (!pr) return fail(call, "pr number required for comment op");
        const body = String(args.body ?? "");
        if (!body) return fail(call, "body is required for comment op");
        res = await fetch(`${baseUrl}/repos/${owner}/${repo}/issues/${pr}/comments`, {
          method: "POST",
          headers,
          body: JSON.stringify({ body }),
        });
        const data = await res.json().catch(() => ({}));
        return { id: call.id, callId: call.id, stepId: call.stepId, success: res.ok, output: data, duration: durationSince(started) };
      }
      case "pr": {
        if (!pr) return fail(call, "pr number required for pr op");
        res = await fetch(`${baseUrl}/repos/${owner}/${repo}/pulls/${pr}`, {
          method: "GET",
          headers,
        });
        const data = await res.json().catch(() => ({}));
        return { id: call.id, callId: call.id, stepId: call.stepId, success: res.ok, output: data, duration: durationSince(started) };
      }
      case "status": {
        const sha = String(args.sha ?? "");
        if (!sha) return fail(call, "sha required for status op");
        const state = String(args.state ?? "success");
        res = await fetch(`${baseUrl}/repos/${owner}/${repo}/Statuses/${encodeURIComponent(sha)}`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            state,
            target_url: args.targetUrl,
            description: args.description,
            context: args.context ?? "taskforge/agent",
          }),
        });
        const data = await res.json().catch(() => ({}));
        return { id: call.id, callId: call.id, stepId: call.stepId, success: res.ok, output: data, duration: durationSince(started) };
      }
      case "files": {
        if (!pr) return fail(call, "pr number required for files op");
        res = await fetch(`${baseUrl}/repos/${owner}/${repo}/pulls/${pr}/files`, {
          method: "GET",
          headers,
        });
        const data = await res.json().catch(() => ({}));
        return { id: call.id, callId: call.id, stepId: call.stepId, success: res.ok, output: data, duration: durationSince(started) };
      }
      default:
        return fail(call, `unknown github op: ${op}`);
    }
  } catch (e: any) {
    return fail(call, e.message ?? String(e));
  }
};

/** HTTP tool — issue GET/POST requests. */
export const httpTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const started = Date.now();
  const method = String(args.method ?? "GET").toUpperCase();
  const url = String(args.url ?? "");
  if (!url) return fail(call, "no 'url' provided");
  try {
    const res = await fetch(url, {
      method,
      headers: args.headers as Record<string, string>,
      body: args.body ? JSON.stringify(args.body) : undefined,
    });
    const body = await res.text();
    return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: { status: res.status, body }, duration: durationSince(started) };
  } catch (e: any) {
    return fail(call, e.message ?? String(e));
  }
};

/** Grep tool — search file contents for a pattern. */
export const grepTool = async (call: ToolCall): Promise<ToolResult> => {
  const args = call.arguments;
  const pattern = String(args.pattern ?? args.query ?? "");
  const file = args.path ? String(args.path) : ".";
  const cwd = typeof args.cwd === "string" ? args.cwd : process.cwd();
  const abs = isAbsolute(file) ? file : resolve(cwd, file);
  const started = Date.now();
  if (!existsSync(abs)) return fail(call, `path not found: ${abs}`);

  const regex = new RegExp(pattern, String(args.flags ?? "i"));
  const matches: string[] = [];
  try {
    const s = statSync(abs);
    if (s.isDirectory()) {
      const entries = readdirSync(abs, { withFileTypes: true });
      for (const e of entries) {
        if (!e.isFile()) continue;
        const fp = join(abs, e.name);
        const content = readFileSync(fp, "utf-8");
        const lines = content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (regex.test(lines[i]!)) matches.push(`${relative(cwd, fp)}:${i + 1}: ${lines[i]}`);
        }
      }
    } else {
      const content = readFileSync(abs, "utf-8");
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (regex.test(lines[i]!)) matches.push(`${relative(cwd, abs)}:${i + 1}: ${lines[i]}`);
      }
    }
    return { id: call.id, callId: call.id, stepId: call.stepId, success: true, output: matches, duration: durationSince(started) };
  } catch (e: any) {
    return fail(call, e.message ?? String(e));
  }
};

/**
 * Register all built-in tools into a DefaultToolRegistry.
 * Returns the registry for chaining.
 */
export function registerBuiltins(registry: { register(name: string, handler: (call: ToolCall) => Promise<ToolResult>): void }): void {
  registry.register("shell", shellTool);
  registry.register("fs", fsTool);
  registry.register("git", gitTool);
  registry.register("github", githubTool);
  registry.register("http", httpTool);
  registry.register("grep", grepTool);
}

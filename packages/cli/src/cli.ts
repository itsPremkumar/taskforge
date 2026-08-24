#!/usr/bin/env node
/**
 * TaskForge CLI — the command-line interface for running .agent files.
 *
 * Usage:
 *   taskforge run <file.agent.yml> [options]
 *   taskforge validate <file.agent.yml>
 *   taskforge dry-run <file.agent.yml>
 *   taskforge self-test
 *   taskforge examples
 *   taskforge --version
 *   taskforge --help
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { TaskForge, parseAgent, loadAgentFile, renderTemplate } from "@taskforge/core";
import { StepGraphResolver } from "@taskforge/core";
import type { AgentFile } from "@taskforge/core";

const VERSION = "0.2.0";
const API_VERSION = "taskforge.dev/v1";

// --- Command-line argument parsing ---

interface CliOptions {
  cwd?: string;
  trace?: string;
  event?: string;
  dryRun?: boolean;
  on?: string;
  timeout?: string;
  env: Record<string, string>;
}

function parseArgs(argv: string[]): { command: string | null; target?: string; options: CliOptions } {
  const args = argv.slice(2);
  const options: CliOptions = { env: {} };
  let command: string | null = null;
  let target: string | undefined;

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg === "--version" || arg === "-v") {
      command = "version";
    } else if (arg === "--help" || arg === "-h") {
      command = "help";
    } else if (arg === "--trace") {
      options.trace = args[++i];
    } else if (arg === "--event") {
      options.event = args[++i];
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--on") {
      options.on = args[++i];
    } else if (arg === "--cwd") {
      options.cwd = args[++i];
    } else if (arg === "--timeout") {
      options.timeout = args[++i];
    } else if (arg === "--env") {
      const kv = args[++i];
      const eqIdx = kv.indexOf("=");
      if (eqIdx > 0) {
        options.env[kv.slice(0, eqIdx)] = kv.slice(eqIdx + 1);
      }
    } else if (arg === "run") {
      command = "run";
      target = args[++i];
    } else if (arg === "validate") {
      command = "validate";
      target = args[++i];
    } else if (arg === "dry-run") {
      command = "dry-run";
      target = args[++i];
    } else if (arg === "self-test") {
      command = "self-test";
    } else if (arg === "examples") {
      command = "examples";
    } else if (arg.startsWith("-")) {
      console.error(`Unknown flag: ${arg}`);
      process.exit(1);
    } else if (!command) {
      if (arg.endsWith(".agent.yml") || arg.endsWith(".agent.yaml")) {
        command = "run";
        target = arg;
      } else {
        command = arg;
        target = args[++i];
      }
    }
    i++;
  }

  return { command, target, options };
}

// --- Commands ---

function cmdVersion(): void {
  console.log(`TaskForge v${VERSION} (apiVersion: ${API_VERSION})`);
}

function cmdHelp(): void {
  console.log(`
TaskForge v${VERSION} — GitHub-native agentic development

USAGE:
  taskforge run <file.agent.yml> [options]    Run an agent
  taskforge validate <file.agent.yml>          Validate an agent file
  taskforge dry-run <file.agent.yml>           Resolve + show step graph, don't execute
  taskforge self-test                           Run built-in self-test
  taskforge examples                            List available examples
  taskforge --version | -v                      Show version
  taskforge --help | -h                         Show this help

OPTIONS:
  --trace <path>      Write trace JSON to <path> (default: trace.json)
  --event <path|json>  Load event payload from file or pass JSON inline
  --dry-run           Validate + show step graph, don't execute
  --on <event>        Trigger event type (pr, push, schedule)
  --cwd <dir>         Working directory (default: current dir)
  --timeout <ms>      Run timeout in milliseconds (default: 60000)
  --env KEY=VALUE      Set environment variable (repeatable)

EXAMPLES:
  taskforge run examples/lint-and-fix.agent.yml --trace trace.json
  taskforge validate .taskforge/agents/code-reviewer.agent.yml
  taskforge run agent.yml --event '{"PR":{"Title":"Fix bug"}}' --dry-run
`);
}

function cmdValidate(filePath: string): void {
  try {
    const parsed = loadAgentFile(filePath);
    const spec = parsed.spec;
    console.log(`✓ valid agent: ${parsed.metadata.name} (${parsed.apiVersion})`);
    console.log(`  model: ${spec.model}`);
    if (spec.steps) console.log(`  ${spec.steps.length} step(s): ${spec.steps.map((s) => s.id).join(", ")}`);
    const toolNames = spec.tools.map((t) => t.name);
    console.log(`  tools: ${toolNames.join(", ")}`);
    if (spec.outputs) {
      const outputTypes = spec.outputs.map((o) => o.type);
      console.log(`  outputs: ${outputTypes.join(", ")}`);
    }
    if (spec.env) console.log(`  env vars: ${Object.keys(spec.env).join(", ")}`);
    if (spec.triggers && spec.triggers.length > 0) console.log(`  triggers: ${spec.triggers.map((t) => t.event).join(", ")}`);
    process.exit(0);
  } catch (e: any) {
    console.error(`✗ invalid agent: ${e.message}`);
    if (e.details?.errors) {
      for (const err of e.details.errors) {
        console.error(`  - ${err}`);
      }
    }
    process.exit(1);
  }
}

function cmdDryRun(filePath: string, _opts: CliOptions): void {
  try {
    const parsed = loadAgentFile(filePath);
    const spec = parsed.spec;
    console.log(`Parsed: ${parsed.metadata.name} (${parsed.apiVersion})`);
    if (spec.steps) {
      const steps = new StepGraphResolver(spec.steps);
      const waves = steps.resolve();
      const ordered = waves.flat().map((s) => s.id).join(" → ");
      console.log(`→ steps (${waves.length} wave(s)): ${ordered}`);
    }
    const toolNames = spec.tools.map((t) => t.name);
    console.log(`→ tools: ${toolNames.join(", ")}`);
    if (spec.outputs) {
      const outputTypes = spec.outputs.map((o) => o.type);
      console.log(`→ outputs: ${outputTypes.join(", ")}`);
    }
    console.log(`→ model: ${spec.model}`);
    console.log("✓ dry-run: agent definition is valid");
  } catch (e: any) {
    console.error(`✗ ${e.message}`);
    process.exit(1);
  }
}

async function cmdRun(filePath: string, opts: CliOptions): Promise<void> {
  const cwd = opts.cwd ? resolve(opts.cwd) : process.cwd();

  // Load event payload
  let event: Record<string, unknown> = {};
  if (opts.event) {
    try {
      if (existsSync(opts.event)) {
        event = JSON.parse(readFileSync(opts.event, "utf-8"));
      } else if (opts.event.startsWith("{") || opts.event.startsWith("[")) {
        event = JSON.parse(opts.event);
      } else {
        console.error(`✗ --event must be a JSON file path or inline JSON object`);
        process.exit(1);
      }
    } catch (e: any) {
      console.error(`✗ Failed to parse event payload: ${e.message}`);
      process.exit(1);
    }
  }

  // Load the agent file
  let agent: AgentFile;
  try {
    agent = loadAgentFile(filePath);
  } catch (e: any) {
    console.error(`✗ Failed to load agent file: ${e.message}`);
    process.exit(1);
  }

  console.log(`Running agent: ${agent.metadata.name}`);
  console.log(`  model: ${agent.spec.model}`);
  console.log(`  cwd: ${cwd}`);

  // Merge env vars (rendered as templates)
  const envContext = { ...event };
  for (const [k, v] of Object.entries(agent.spec.env ?? {})) {
    envContext[k] = renderTemplate(v, event);
  }

  // Merge CLI env
  Object.assign(envContext, opts.env);

  const tf = new TaskForge();
  const timeoutMs = opts.timeout ? parseInt(opts.timeout, 10) : 60_000;

  const tracePath = opts.trace ?? join(cwd, "trace.json");

  const result = await tf.run(filePath, {
    cwd,
    eventData: envContext,
    trace: tracePath,
    timeout: timeoutMs,
    hooks: {
      onStep: ({ step }) => {
        const stepName = step.step.name ?? step.step.id;
        console.log(`  [${step.status}] ${stepName}`);
      },
      onComplete: ({ trace }) => {
        console.log(`  Run ${trace.runId}: ${trace.status}`);
      },
      onError: ({ error }) => {
        console.error(`  ERROR: ${error.message}`);
      },
    },
  });

  const trace = result.trace;

  // Write trace to file
  const traceDir = join(tracePath, "..");
  if (!existsSync(traceDir)) mkdirSync(traceDir, { recursive: true });
  writeFileSync(tracePath, JSON.stringify(trace, null, 2), "utf-8");
  console.log(`\nTrace written to: ${tracePath}`);

  if (trace.status !== "succeeded") {
    process.exit(1);
  }
}

function cmdExamples(): void {
  console.log("Available examples:");
  const files = ["lint-and-fix", "test-runner", "pr-summary"];
  for (const f of files) {
    console.log(`  ${f}`);
    console.log(`    taskforge run examples/${f}.agent.yml --trace trace.json`);
  }
}

async function cmdSelfTest(): Promise<void> {
  console.log("TaskForge Self-Test\n");

  const tf = new TaskForge();
  let passed = 0;
  let failed = 0;

  function assert(name: string, cond: boolean, detail?: string): void {
    if (cond) {
      passed++;
      console.log(`  ✓ ${name}`);
    } else {
      failed++;
      console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
    }
  }

  // Test 1: Version info
  assert("TaskForge.version is set", typeof TaskForge.version === "string" && TaskForge.version.length > 0);
  assert("TaskForge.apiVersion is 'taskforge.dev/v1'", TaskForge.apiVersion === "taskforge.dev/v1");

  // Test 2: Built-in tools registered
  assert("shell tool registered", tf.tools.has("shell"));
  assert("fs tool registered", tf.tools.has("fs"));
  assert("git tool registered", tf.tools.has("git"));
  assert("github tool registered", tf.tools.has("github"));
  assert("http tool registered", tf.tools.has("http"));
  assert("grep tool registered", tf.tools.has("grep"));

  // Test 3: parseAgent validates a well-formed agent
  const fixture = `
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: self-test-agent
spec:
  description: "Self-test agent"
  model: "anthropic/claude-3.5-sonnet"
  prompts:
    system: "You are a test agent."
    on_event: "Event: {{.PR.Title}}"
  tools:
    - name: shell
    - name: github
  steps:
    - id: hello
      name: "Say hello"
      run: "echo hello"
  outputs:
    - type: pr_comment
    - type: artifact
      name: test-trace
      trace: true
    - type: log
`;
  try {
    const parsed = parseAgent(fixture);
    assert("fixture parses without error", true);
    assert("fixture name is 'self-test-agent'", parsed.metadata.name === "self-test-agent",
      `got: ${parsed.metadata.name}`);
    assert("fixture has 1 step", parsed.spec.steps.length === 1,
      `got: ${parsed.spec.steps.length}`);
    assert("fixture has 2 tools", parsed.spec.tools.length === 2,
      `got: ${parsed.spec.tools.length}`);
    assert("fixture has 3 outputs", parsed.spec.outputs?.length === 3,
      `got: ${parsed.spec.outputs?.length}`);
  } catch (e: any) {
    assert("fixture parses without error", false, e.message);
  }

  // Test 4: Template rendering
  const { renderTemplate: rt } = await import("@taskforge/core");
  const rendered = rt("PR: {{.PR.Title}}", { PR: { Title: "Fix bug" } });
  assert("template renders {{.PR.Title}}", rendered === "PR: Fix bug", `got: ${rendered}`);

  const renderedNested = rt("{{.PR.Author}} on {{.PR.Branch}}", {
    PR: { Author: "@user", Branch: "fix/x" },
  });
  assert("template renders nested fields", renderedNested === "@user on fix/x",
    `got: ${renderedNested}`);

  // Test 5: Dry-run shows step graph
  console.log("\n  Dry-run output:");
  cmdDryRun("examples/lint-and-fix.agent.yml", { env: {} });

  console.log(`\n${passed} passed, ${failed} failed.`);
  process.exit(failed > 0 ? 1 : 0);
}

// --- Main entry ---

async function main(): Promise<void> {
  const { command, target, options } = parseArgs(process.argv);

  if (!command || command === "help") {
    cmdHelp();
    if (!command) process.exit(0);
  }

  switch (command) {
    case "version":
      cmdVersion();
      break;
    case "help":
      cmdHelp();
      break;
    case "validate":
      if (!target) {
        console.error("Usage: taskforge validate <file.agent.yml>");
        process.exit(1);
      }
      cmdValidate(target);
      break;
    case "run":
      if (!target) {
        console.error("Usage: taskforge run <file.agent.yml> [options]");
        process.exit(1);
      }
      await cmdRun(target, options);
      break;
    case "dry-run":
      if (!target) {
        console.error("Usage: taskforge dry-run <file.agent.yml>");
        process.exit(1);
      }
      cmdDryRun(target, options);
      break;
    case "examples":
      cmdExamples();
      break;
    case "self-test":
      await cmdSelfTest();
      break;
    default:
      console.error(`Unknown command: ${command}`);
      cmdHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

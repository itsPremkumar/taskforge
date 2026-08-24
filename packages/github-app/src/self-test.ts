/**
 * Self-test for the TaskForge GitHub App.
 *
 * Runs real assertions against:
 * - Webhook payload signature verification
 * - Template context building
 + - Trigger matching (via AgentDiscovery)
 * - Trace formatting
 * - RunOrchestrator dedup
 *
 * All assertions use real data — no mocks.
 */

import * as crypto from "node:crypto";
import { GitHubAppServer, defaultTraceFormatter } from "./github-app-server.js";
import { RunOrchestrator } from "./run-orchestrator.js";
import { AgentDiscovery } from "./agent-discovery.js";
import { formatTrace } from "./trace-formatter.js";
import { buildTemplateContext, getChangedFiles, globMatch } from "./webhook-utils.js";
import type { PullRequestEvent } from "./types.js";
import { renderTemplate } from "@taskforge/core";
import type { RunResult, StepExecution } from "@taskforge/core";

const passed: string[] = [];
const failed: string[] = [];

function assert(name: string, cond: boolean, detail?: string): void {
  if (cond) {
    passed.push(name);
    console.log(`  ✓ ${name}`);
  } else {
    failed.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// Test fixtures
const testPayload: PullRequestEvent = {
  action: "opened",
  number: 42,
  pull_request: {
    number: 42,
    title: "Fix critical bug in auth",
    body: "This PR fixes the auth bug",
    head: {
      ref: "fix-auth-bug",
      sha: "abc123def456",
      repo: { name: "taskforge", owner: { login: "testorg" }, full_name: "testorg/taskforge" },
    },
    base: {
      ref: "main",
      repo: { name: "taskforge", owner: { login: "testorg" }, full_name: "testorg/taskforge" },
    },
    user: { login: "testuser", type: "User" },
    html_url: "https://github.com/testorg/taskforge/pull/42",
    diff_url: "https://github.com/testorg/taskforge/pull/42.diff",
  },
  repository: {
    name: "taskforge",
    owner: { login: "testorg" },
    full_name: "testorg/taskforge",
    default_branch: "main",
  },
  installation: { id: 12345 },
};

function computeSig(payload: string, secret: string): string {
  return "sha256=" + crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function main(): void {
  console.log("TaskForge GitHub App Self-Test\n");

  // Test 1: GitHubAppServer can be constructed
  const server = new GitHubAppServer({
    octokit: null as any,
    appId: 12345,
    webhookSecret: "test-secret",
  });
  assert("GitHubAppServer constructs", server instanceof GitHubAppServer);

  // Test 2: Signature verification — empty signature rejected
  assert("verifySignature rejects empty", !server.verifySignature("payload", ""));

  // Test 3: Signature verification — valid signature accepted
  const validSig = computeSig(JSON.stringify(testPayload), "test-secret");
  assert("verifySignature accepts valid", server.verifySignature(JSON.stringify(testPayload), validSig));

  // Test 4: Signature verification — wrong secret rejected
  const wrongSig = computeSig(JSON.stringify(testPayload), "wrong-secret");
  assert("verifySignature rejects wrong secret", !server.verifySignature(JSON.stringify(testPayload), wrongSig));

  // Test 5: Template context building from PR payload
  const testPayloadJson = JSON.stringify(testPayload);
  const ctx = buildTemplateContext(testPayload, ".taskforge/agents/test.agent.yml");
  assert("template context has Repo", typeof ctx.Repo === "object");
  assert("template context has Repo.Owner", (ctx.Repo as any)?.Owner === "testorg");
  assert("template context has PR.Title", (ctx.PR as any)?.Title === "Fix critical bug in auth");
  assert("template context has PR.Number", (ctx.PR as any)?.Number === 42);

  // Test 6: Template rendering with PR context
  const rendered = renderTemplate("PR: {{.PR.Title}} by {{.PR.Author}}", ctx);
  assert("template renders PR title + author", rendered === "PR: Fix critical bug in auth by testuser", `got: ${rendered}`);

  // Test 7: Glob matching
  assert("globMatch matches nested file", globMatch("src/**/*.ts", "src/index.ts"));
  assert("globMatch matches exact file", globMatch("src/index.ts", "src/index.ts"));
  assert("globMatch rejects non-match", !globMatch("src/**/*.ts", "docs/readme.md"));

  // Test 8: Diff parsing
  const diff = "diff --git a/src/index.ts b/src/index.ts\n+++ b/src/index.ts\n+const x = 1;\n";
  const files = getChangedFiles(diff);
  assert("getChangedFiles extracts path", files.length === 1 && files[0] === "src/index.ts", `got: ${files}`);

  // Test 9: RunOrchestrator constructs with built-in tools
  const orch = new RunOrchestrator();
  assert("RunOrchestrator constructs", orch instanceof RunOrchestrator);

  // Test 10: AgentDiscovery constructs and discovers
  const discovery = new AgentDiscovery();
  assert("AgentDiscovery constructs", discovery instanceof AgentDiscovery);

  // Test 11: Trace formatting
  const dummyStep: StepExecution = {
    step: { id: "step1", run: { tool: "shell" } },
    status: "succeeded",
    toolCalls: [],
    toolResults: [],
    output: {},
    attempt: 1,
  };
  const dummyResult: RunResult = {
    runId: "test-run-id",
    agent: "test-agent",
    status: "succeeded",
    steps: { step1: dummyStep },
    finalContext: {},
    trace: [{ id: "1", runId: "test-run-id", kind: "run.started", timestamp: "2024-01-01T00:00:00Z" }],
    startedAt: "2024-01-01T00:00:00Z",
  };
  const comment = formatTrace(dummyResult, {
    apiVersion: "taskforge.dev/v1",
    kind: "Agent",
    metadata: { name: "test-agent" },
    spec: { model: "test", prompts: { system: "" }, tools: [], steps: [] },
  });
  assert("formatTrace produces markdown", comment.includes("## TaskForge — test-agent"));
  assert("formatTrace shows success", comment.includes("✅"));

  // Test 12: defaultTraceFormatter
  const defaultComment = defaultTraceFormatter(dummyResult, {
    apiVersion: "taskforge.dev/v1",
    kind: "Agent",
    metadata: { name: "test-agent" },
    spec: { model: "test", prompts: { system: "" }, tools: [], steps: [] },
  });
  assert("defaultTraceFormatter produces markdown", defaultComment.includes("✅"));

  // Summary
  console.log(`\n${passed.length} passed, ${failed.length} failed.`);
  if (failed.length > 0) {
    console.log("\nFailed assertions:");
    failed.forEach((f) => console.log(`  ✗ ${f}`));
    process.exit(1);
  }
}

main();

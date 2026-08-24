import type { AgentFile, Step } from "@taskforge/core";

/**
 * Shared test fixtures for TaskForge tests.
 * These are pure data — no I/O, no network.
 */

export const SAMPLE_AGENT_YAML = `apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: code-reviewer
spec:
  description: "Reviews PRs for security + test coverage"
  model: "anthropic/claude-3.5-sonnet"
  triggers:
    - event: pull_request
      actions: [opened, synchronize]
  prompts:
    system: |
      You are a senior reviewer. Flag security issues and missing tests.
    on_event: |
      PR title: {{.PR.Title}}
      Diff: {{.PR.Diff}}
  tools:
    - name: github
      config:
        repo: "test-org/test-repo"
    - name: shell
      config: { image: "node:20", timeout: "300s" }
  outputs:
    - type: pr_comment
    - type: artifact
      name: review-report
`;

export const PARSED_SAMPLE_AGENT: AgentFile = {
  apiVersion: "taskforge.dev/v1",
  kind: "Agent",
  metadata: { name: "code-reviewer" },
  spec: {
    description: "Reviews PRs for security + test coverage",
    model: "anthropic/claude-3.5-sonnet",
    triggers: [
      { event: "pull_request", actions: ["opened", "synchronize"] },
    ],
    prompts: {
      system: "You are a senior reviewer. Flag security issues and missing tests.",
      onEvent: "PR title: {{.PR.Title}}\nDiff: {{.PR.Diff}}",
    },
    tools: [
      { name: "github", config: { repo: "test-org/test-repo" } },
      { name: "shell", config: { image: "node:20", timeout: "300s" } },
    ],
    outputs: [
      { type: "pr_comment" },
      { type: "artifact", name: "review-report" },
    ],
  },
};

export const SAMPLE_STEPS: Step[] = [
  {
    id: "review-diff",
    name: "Review code diff",
    run: {
      tool: "github",
      with: {
        repo: { from: "pr.repo.fullName" },
        owner: { from: "pr.repo.owner" },
        pullNumber: { from: "pr.number" },
      },
    },
    dependsOn: [],
    concurrency: "serial",
    outputs: [{ id: "review", description: "code review comments" }],
  },
  {
    id: "lint-check",
    name: "Run lint check",
    run: {
      tool: "shell",
      with: {
        command: "npm run lint",
      },
    },
    dependsOn: ["review-diff"],
    concurrency: "parallel",
    outputs: [{ id: "lintOutput" }],
  },
  {
    id: "test-check",
    name: "Run tests",
    run: {
      tool: "shell",
      with: {
        command: "npm test",
      },
    },
    dependsOn: ["review-diff"],
    concurrency: "parallel",
    outputs: [{ id: "testOutput" }],
  },
];

export const SAMPLE_PR_EVENT = {
  action: "opened",
  number: 42,
  pull_request: {
    number: 42,
    title: "Add new authentication feature",
    body: "This PR adds JWT-based auth...",
    head: {
      ref: "feature/auth",
      sha: "abc123def456",
      repo: {
        name: "taskforge",
        owner: { login: "itsPremkumar" },
        full_name: "itsPremkumar/taskforge",
      },
    },
    base: {
      ref: "main",
      repo: {
        name: "taskforge",
        owner: { login: "itsPremkumar" },
        full_name: "itsPremkumar/taskforge",
      },
    },
    user: { login: "contributor", type: "User" },
    html_url: "https://github.com/itsPremkumar/taskforge/pull/42",
    diff_url: "https://github.com/itsPremkumar/taskforge/pull/42.diff",
  },
  repository: {
    name: "taskforge",
    owner: { login: "itsPremkumar" },
    full_name: "itsPremkumar/taskforge",
    default_branch: "main",
  },
  installation: { id: 12345678 },
};

/** Agent file map for discovery tests: path -> YAML content */
export function buildFileMap(): Map<string, string> {
  return new Map([
    [".taskforge/agents/code-reviewer.agent.yml", SAMPLE_AGENT_YAML],
    ["other-file.md", "# Some markdown"],
    ["not-an-agent.txt", "random text"],
  ]);
}

export { SAMPLE_STEPS as STUB_STEPS };

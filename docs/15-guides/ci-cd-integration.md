# Guide: CI/CD Integration

TaskForge agents can run in any CI as a single command — no daemon, no
webhooks required. This guide covers the two recommended integrations: the
official GitHub Action (simplest) and a raw `taskforge run` step (most control).

---

## Option A: GitHub Action (recommended)

Add `.taskforge.yml` to your repo and enable the action:

```yaml
# .github/workflows/taskforge.yml
name: TaskForge
on:
  pull_request:
    paths:
      - ".taskforge/agents/**"
      - "src/**"

jobs:
  taskforge:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: itsPremkumar/taskforge-action@v1
        with:
          token: ${{ secrets.GITHUB_TOKEN }}
          agents-dir: .taskforge/agents
```

The action discovers all `.agent.yml` files under `agents-dir`, runs each
against the triggering PR, and posts results as PR comments + trace
artifacts.

### Action inputs

| Input          | Default             | Description                          |
|----------------|---------------------|--------------------------------------|
| `token`        | `GITHUB_TOKEN`      | GitHub token with PR write access.   |
| `agents-dir`   | `.taskforge/agents` | Directory to scan for `.agent.yml`.  |
| `fail-on-error`| `false`             | Set to `true` to fail the job on agent failure. |
| `trace-name`   | `taskforge-trace`   | Name of the uploaded trace artifact.|

## Option B: Raw `taskforge run` step

For environments outside GitHub Actions, run the CLI directly:

```yaml
# any CI with a shell
- name: "Install TaskForge"
  run: |
    curl -sfL https://taskforge.dev/install | sh
- name: "Run code-reviewer"
  run: |
    taskforge run .taskforge/agents/code-reviewer.agent.yml \
      --event '{"PR": {"Title": "x"}}' \
      --trace trace.json
```

## Option C: SDK in a custom job

Use the SDK inside any Node.js script:

```ts
import { TaskForge } from "@taskforge/sdk";

const tf = new TaskForge();
const { spec } = await tf.loadAgent(".taskforge/agents/code-reviewer.agent.yml");
const trace = await tf.run(spec, {
  cwd: process.env.GITHUB_WORKSPACE,
  event: { PR: { Title: "...", Diff: "..." } },
  hooks: { onComplete: ({ trace }) => console.log(trace.status) },
});
await import("node:fs").then((fs) => fs.writeFileSync("trace.json", JSON.stringify(trace, null, 2)));
```

Then upload `trace.json` as an artifact in your CI.

---

## Self-hosted runners

TaskForge agents that use the `shell` tool run on the same runner you
configure. For agents that need network isolation or specific toolchains,
point the GitHub Action at a self-hosted runner:

```yaml
jobs:
  taskforge:
    runs-on: [self-hosted, "gpu", "docker"]  # your label
```

Ensure the runner image has:

- Node.js 18+ (for the CLI + SDK).
- Any CLIs your `.agent` files call (`tsc`, `eslint`, `cargo`, etc.).
- Network egress to your LLM provider of choice.

## Trace artifact policy

By default, each CI run uploads `trace.json` from the workspace root. To
customize the name, set the `trace-name` action input or pass
`--trace <path>` to the CLI. Traces are JSON — treat them like any other build
artifact (retention, access log, etc.).

## Gating on agent results

To fail a PR merge if an agent reports issues, set `fail-on-error: true` and
have your agent's final step exit non-zero on a failing condition:

```yaml
steps:
  - id: security-check
    run: "node scripts/security-check.js"   # exits 1 on findings
    depends_on: [fetch]
```

With `fail-on-error: true`, the CI job fails and the PR is blocked.

## Local `.taskforge/config.yaml`

For self-hosted / non-GitHub CI, a config file resolves models + tool
settings without secrets on the command line:

```yaml
# .taskforge/config.yaml
models:
  default: "anthropic/claude-3.5-sonnet"
  mirrors:
    "anthropic/claude-3.5-sonnet": "http://ollama:11434/v1/chat/completions"
tools:
  shell:
    timeout: "300s"
```

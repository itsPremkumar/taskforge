# TaskForge

**[Tracks 1-4: Core engine + GitHub App + CLI + Examples]**
GitHub-native agentic development — declare an agent as a single `.agent.yml`
file in your repo, and it runs automatically on pull requests, leaving
auditable, reviewable traces. Think "GitHub Actions for LLM agents", except the
agent definition lives *in your repo*, ships in your diff, and gets code-reviewed
like everything else.

---

[![CI](https://github.com/itsPremkumar/taskforge/actions/workflows/ci.yml/badge.svg)](https://github.com/itsPremkumar/taskforge/actions/workflows/ci.yml/actions/workflows/ci.yml)
[![npm version](https://badge.fury.io/js/@taskforge%2Fcore.svg)](https://www.npmjs.com/package/@taskforge/core)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://www.apache.org/licenses/LICENSE-2.0)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/itsPremkumar/taskforge/blob/main/CONTRIBUTING.md)

---

## Why TaskForge?

Today's agentic dev tools are **SaaS-first**, **separate products**, and
**black-box**. You push your code, diff, and context to someone else's server,
then hunt for results in a UI you can't link to or merge.

TaskForge flips that. Your agent **is a file in your repo**. It runs in the
same environment GitHub Actions already runs in. Its trace comes back as a PR
comment and an artifact you can `@link` in other issues.

| Problem today | TaskForge solution |
|---|---|
| Login to a new dashboard | Agent lives in your repo — no separate account |
| Black-box traces | Full JSON trace, code-reviewed like code |
| Vendor lock-in | `.agent.yml` is just YAML — yours forever |
| No CI integration | Drop-in GitHub App — works in 60s |
| No SDK | `@taskforge/core` — programmatic execution + hooks |

---

## Quick start (30 seconds)

```bash
# 1. Add an agent to your repo
cat > .taskforge/agents/code-reviewer.agent.yml <<'EOF'
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: code-reviewer
spec:
  description: "Reviews PRs for security + test coverage"
  model: "anthropic/claude-3.5-sonnet"
  prompts:
    system: |
      You are a senior reviewer. Flag security issues and missing tests.
    on_event: |
      PR: {{.PR.Title}}
      {{.PR.Diff}}
  tools:
    - name: github
    - name: shell
  steps:
    - id: review
      name: "Review PR"
      run: "github"
  outputs:
    - type: pr_comment
EOF

# 2. Run it locally
npx taskforge run .taskforge/agents/code-reviewer.agent.yml --trace trace.json

# 3. (Or) install the GitHub App and it auto-runs on every PR.
```

That's it. No login, no dashboard, no vendor lock-in.

---

## The `.agent` format

A `.agent.yml` is a small, human-readable YAML document. Here's a complete,
copy-pasteable example:

```yaml
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: lint-and-fix
  description: "Runs eslint + prettier, auto-fixing what it can"
  version: 0.1.0
spec:
  description: "Lints, auto-fixes, and re-checks TypeScript"
  model: "anthropic/claude-3.5-sonnet"
  triggers:
    - event: pull_request
      actions: [opened, synchronize]
      paths: ["src/**/*.ts"]
  prompts:
    system: |
      You are a CI helper that fixes lint issues.
    on_event: |
      PR: {{.PR.Title}}
  tools:
    - name: shell
    - name: git
  env:
    NODE_ENV: "test"
  steps:
    - id: lint
      name: "Run eslint"
      run: "npx eslint src/ --fix"
    - id: format
      name: "Run prettier"
      run: "npx prettier --write 'src/**/*.ts'"
      depends_on: [lint]
    - id: recheck
      name: "Re-check"
      run: "npx eslint src/"
      depends_on: [format]
  outputs:
    - type: pr_comment
    - type: artifact
      name: lint-report
      trace: true
    - type: log
```

See the [full `.agent` reference](docs/10-agent-file-reference.md) and the
[JSON schema](spec/agent.schema.json) for every field.

---

## Programmatic API (SDK)

The `@taskforge/core` package lets you load, execute, and observe agents from any
Node.js/TypeScript project — no CLI required.

```bash
npm install @taskforge/core
```

```ts
import { TaskForge, parseAgent } from "@taskforge/core";
import { readFileSync } from "node:fs";

// Load a .agent.yml file from disk
const content = readFileSync(".taskforge/agents/code-reviewer.agent.yml", "utf-8");
const agent = parseAgent(content);

// Execute with event hooks
const tf = new TaskForge();
const result = await tf.run(".taskforge/agents/code-reviewer.agent.yml", {
  cwd: "/path/to/repo",
  eventData: { PR: { Title: "Fix login bug", Author: "@dev" } },
  hooks: {
    onStep: ({ step }) => console.log(`[${step.status}] ${step.step.name ?? step.step.id}`),
    onComplete: ({ trace }) => console.log(`Done: ${trace.status}`),
    onError: ({ error }) => console.error(error.message),
  },
});

// result.trace is a structured JSON record — write it, ship it, inspect it
console.log(JSON.stringify(result.trace.steps, null, 2));
```

The `@taskforge/core` package ships with built-in tools (`shell`, `fs`, `git`,
`github`, `http`, `grep`) and a pluggable `ToolRegistry` for custom tools.

### API surface

| Function / Class | Description |
|---|---|
| `parseAgent(yaml)` | Parse + validate a `.agent.yml` content string. |
| `loadAgentFile(path)` | Load + parse a `.agent.yml` file from disk. |
| `TaskForge.run(path, opts)` | Run an agent file with hooks, timeout, trace output. |
| `TaskForge.runAgent(agent, opts)` | Run a pre-parsed AgentFile. |
| `tf.tools` | The tool registry (pre-populated with built-ins). |
| `ToolRegistry.default()` | Static accessor for a default-built tool registry. |
| `renderTemplate(str, data)` | Render a Go-style template string against data. |

---

## Architecture

```
                    ┌──────────────────────────┐
                    │        .agent.yml        │  ← agent = file in repo
                    └──────────┬───────────────┘
                               │ 1. parse + validate
                               ▼
                    ┌──────────────────────────┐
                    │   @taskforge/core        │  ← packages/core/
                    │  - AgentParser           │     Parse + normalize .agent.yml
                    │  - StepGraphResolver     │     Topological wave ordering
                    │  - AgentRunner           │     Execute steps → tools
                    │  - Context               │     Per-run state + snapshots
                    │  - DefaultToolRegistry   │     Tool handler registry
                    │  - renderTemplate        │     {{.PR.Title}} rendering
                    │  - writeOutputs          │     Output sinks
                    └──────────┬───────────────┘
                               │
                    ┌──────────┴───────────────┐
                    │  Consumers:               │
                    │  - @taskforge/cli         │  CLI wrapper
                    │  - @taskforge/github-app  │  GitHub App server
                    └──────────────────────────┘
```

### Package layout

| Package | Description |
|---|---|
| `packages/core/` | The orchestration engine. Parses `.agent` files, resolves the step dependency graph, runs steps against a `ToolRegistry`, and emits structured traces + event hooks. Ships built-in tools and the `TaskForge` facade. |
| `packages/cli/` | Command-line interface (`taskforge run`, `validate`, `dry-run`, `self-test`). |
| `packages/github-app/` | GitHub App server. Receives PR webhooks, discovers `.agent.yml` files, dispatches to the core engine, and posts trace results as PR comments. |

### The `@taskforge/core` engine

The core engine provides these primitives:

- **`AgentParser`** — parses `.agent.yml` into a validated `AgentFile`. Supports both snake_case (SDK-style `depends_on`, `run: "shell"`) and camelCase (`dependsOn`, `run: { tool: "shell" }`) YAML formats.
- **`StepGraphResolver`** — resolves step dependencies into parallel waves with cycle/dedup/missing-dep detection.
- **`AgentRunner`** — executes the step graph concurrently within each wave, with retry logic, template rendering, and EventEmitter hooks (`step`, `complete`, `error`).
- **`Context`** — per-run state with dotted-path get/set and snapshot history.
- **`DefaultToolRegistry`** — in-memory tool handler registry.
- **`renderTemplate`** — Go-style `{{.Field.Path}}` template engine for prompt variables.
- **`writeOutputs`** — writes trace results to `pr_comment`, `artifact`, `env_file`, `log` sinks.

---

## Built-in tools

| Tool | Description |
|---|---|
| `shell` | Run a shell command in the working directory. |
| `fs` | Read/write/list/stat files. |
| `git` | git status / diff / log. |
| `github` | Post PR comments, statuses, read PR metadata. |
| `http` | Issue HTTP GET/POST requests. |
| `grep` | Regex search across files. |

Custom tools can be registered via the `ToolRegistry` and invoked by name in a
step's `run` field. Any `run` value that doesn't match a registered tool is
executed as a shell command — so an agent always has a fallback.

---

## Contributing

We'd love your help. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started —
it covers the build/test/lint workflow and our contributor ladder.

Quick local setup:

```bash
git clone https://github.com/itsPremkumar/taskforge
cd taskforge
npm install
npm run build
npm test                          # Core + GitHub App tests
node scripts/verify-examples.mjs  # verify all examples parse
npx taskforge self-test           # CLI self-test
```

## License

Apache 2.0 — see [LICENSE](LICENSE).

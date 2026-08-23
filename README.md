# TaskForge

**[Track 4 of 4 — SDK + Docs + Examples]**
GitHub-native agentic development — declare an agent as a single `.agent.yml`
file in your repo, and it runs automatically on pull requests, leaving
auditable, reviewable traces. Think "GitHub Actions for LLM agents", except the
agent definition lives *in your repo*, ships in your diff, and gets code-reviewed
like everything else.

---

[![CI](https://github.com/itsPremkumar/taskforge/actions/workflows/ci.yml/badge.svg)](https://github.com/itsPremkumar/taskforge/actions/workflows/ci.yml)
[![npm version](https://badge.fury.io/js/@taskforge%2Fsdk.svg)](https://www.npmjs.com/package/@taskforge/sdk)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://www.apache.org/licenses/LICENSE-2.0)
[![npm downloads](https://img.shields.io/npm/dm/@taskforge/sdk)](https://www.npmjs.com/package/@taskforge/sdk)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](https://github.com/itsPremkumar/taskforge/blob/main/CONTRIBUTING.md)
[![Discord](https://img.shields.io/badge/community-discord-7289da)](https://discord.gg/taskforge)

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
| No CI integration | Drop-in GitHub Action — works in 60s |
| No SDK | `@taskforge/sdk` — programmatic execution + hooks |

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
      run: github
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
  prompts:
    system: |
      You are a CI helper that fixes lint issues.
    on_event: |
      PR: {{.PR.Title}}
  tools:
    - name: shell
    - name: git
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
```

See the [full `.agent` reference](docs/10-agent-file-reference.md) and the
[JSON schema](spec/agent.schema.json) for every field.

---

## Programmatic API (SDK)

The `@taskforge/sdk` package lets you load, execute, and observe agents from any
Node.js/TypeScript project — no CLI required.

```bash
npm install @taskforge/sdk
```

```ts
import { TaskForge, loadAgent } from "@taskforge/sdk";

// Load a .agent.yml file from disk
const agent = await loadAgent(".taskforge/agents/code-reviewer.agent.yml");

// Execute with event hooks
const trace = await agent.run({
  cwd: "/path/to/repo",
  event: { PR: { Title: "Fix login bug" } },
  hooks: {
    onStep: ({ step }) => console.log(`[${step.status}] ${step.name}`),
    onComplete: ({ trace }) => console.log(`Done: ${trace.summary}`),
    onError: ({ error }) => console.error(error.message),
  },
});

// trace is a structured JSON record — write it, ship it, inspect it
console.log(JSON.stringify(trace.steps, null, 2));
```

The SDK ships with built-in tools (`shell`, `fs`, `git`, `github`, `http`,
`grep`) and a pluggable `ToolRegistry` for custom tools.

### API surface

| Function / Class | Description |
|---|---|
| `loadAgent(path)` | Load + validate a `.agent.yml` file, returns a `ConfiguredAgent`. |
| `createAgent(yaml, opts)` | Create an agent from an in-memory YAML string or spec. |
| `TaskForge.run(spec, opts)` | Execute a spec with hooks, timeout, cancel handle. |
| `TaskForge.loadAgent(path)` | Instance method to load an agent file lazily. |
| `parseAgentSource(yaml)` | Parse + validate YAML from a string. |
| `ToolRegistry.default()` | Pre-populated with all built-in tools. |

---

## Architecture

```
                       ┌──────────────────────────┐
                       │        .agent.yml        │  ← agent = file in repo
                       └──────────┬───────────────┘
                                  │ 1. parse + validate
                                  ▼
                       ┌──────────────────────────┐
                       │   TaskForge runner       │  ← packages/sdk/runner.ts
                       │  - resolve step graph     │
                       │  - execute steps → tools │
                       │  - emit trace + hooks    │
                       └──────────┬───────────────┘
                                  │ 2. trace
                                  ▼
                       ┌──────────────────────────┐
                       │  outputs: pr_comment      │
                       │           artifact        │
                       └──────────────────────────┘
```

- **`packages/sdk/`** — The execution engine + TypeScript SDK. Parses `.agent`
  files, resolves the step dependency graph, runs steps against a `ToolRegistry`,
  and emits structured traces + event hooks (`onStep`, `onComplete`, `onError`).
  Zero required runtime dependencies beyond `yaml`.
- **`spec/agent.schema.json`** — JSON Schema for the `.agent.yml` format.
  Validated on every load; `taskforge validate` checks it standalone.
- **`examples/`** — Three working, copy-pasteable agent definitions
  (`lint-and-fix`, `test-runner`, `pr-summary`). Each is verified to parse and
  execute end-to-end by `scripts/verify-examples.mjs`.
- **`docs/`** — Conceptual docs, the `.agent` file reference, and hands-on guides
  (patterns, debugging, CI/CD).

---

## Project layout

```
taskforge/
├── .taskforge/agents/          # reference .agent files
├── packages/
│   └── sdk/                    # TypeScript SDK (parser + runner + tools)
│       ├── src/
│       │   ├── types.ts        # .agent schema types
│       │   ├── parser.ts       # YAML loader + validator
│       │   ├── runner.ts       # execution engine + hooks
│       │   ├── tools.ts        # built-in tool registry
│       │   ├── taskforge.ts    # high-level facade
│       │   └── index.test.ts   # SDK smoke tests (vitest)
│       ├── dist/               # compiled output
│       ├── package.json
│       ├── tsconfig.json
│       └── vitest.config.ts
├── spec/
│   └── agent.schema.json       # JSON Schema for .agent files
├── docs/
│   ├── 01-getting-started.md
│   ├── 05-concepts.md
│   ├── 10-agent-file-reference.md
│   ├── 15-guides/
│   │   ├── debugging.md
│   │   ├── patterns.md
│   │   └── ci-cd-integration.md
│   └── index.md
├── examples/
│   ├── lint-and-fix.agent.yml
│   ├── test-runner.agent.yml
│   ├── pr-summary.agent.yml
│   └── README.md
├── scripts/
│   └── verify-examples.mjs     # verifies all examples parse + run
├── oss-mission.md              # flagship spec + stack justification
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── LICENSE
└── README.md
```

---

## Ecosystem

TaskForge is built to be **free-stack** and **self-hostable** by default. The
core runtime is a small, dependency-light TypeScript module that runs anywhere
Node 18+ runs — locally, in CI, or in the GitHub App. The open-core wedge is
the hosted runner fleet, private `.agent` registries, and enterprise policy
control.

| Component | Status |
|---|---|
| `.agent` file format | ✅ Stable (`taskforge.dev/v1`) |
| TypeScript SDK | ✅ `packages/sdk/` |
| GitHub App | ✅ (runs examples end-to-end) |
| JSON Schema | ✅ `spec/agent.schema.json` |
| Trace format | ✅ JSON, language-neutral |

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
npm test                          # SDK smoke tests
node scripts/verify-examples.mjs  # verify all examples run
```

## License

Apache 2.0 — see [LICENSE](LICENSE).

# Concepts

This document explains the core abstractions in TaskForge. If these click, the
`.agent` file format will feel natural.

---

## The big idea: agents as files

In most agentic tools, your agent's behaviour lives in a dashboard, a config
UI, or a hosted service. In TaskForge, **an agent is a single declarative file
checked into your repo**:

```
my-repo/
├── .taskforge/
│   └── agents/
│       ├── code-reviewer.agent.yml
│       ├── lint-and-fix.agent.yml
│       └── pr-summary.agent.yml
└── ...your code...
```

Because `.agent` files are plain YAML, they get the full Git treatment: code
review, branching, history, blame, pull requests. Reviewers don't have to trust
a black-box SaaS — they see exactly what the agent will do, line by line, before
it ships.

---

## Core abstractions

### Agent

An **agent** is a named, versioned definition of a goal-oriented task. It has:

- a `model` (the LLM that drives it),
- `prompts` (system + event templates),
- `tools` (what it can reach for),
- `steps` (the structured plan it follows),
- `outputs` (where results land),
- `triggers` (when it auto-runs).

### Step

A **step** is one unit of work in the agent's plan. Each step names a `run` —
either a built-in tool (e.g. `shell`, `fs`, `git`, `github`, `http`, `grep`) or
a literal shell command — plus optional dependencies on other steps.

```yaml
steps:
  - id: lint          # unique id, used for depends_on
    name: "Run eslint"
    run: shell        # dispatches to the 'shell' tool
    depends_on: []    # nothing waits on this
  - id: fix
    name: "Auto-fix"
    run: "prettier --write src/**/*.ts"   # literal shell command
    depends_on: [lint]                   # only runs once `lint` is done
```

The runner resolves the dependency graph and executes steps in order (or in
parallel when the graph allows). Each step's tool calls are recorded in the
trace.

### Service

A **service** is any external system an agent integrates with. In the `.agent`
file these appear as entries in the `tools` list — each tool is a named entry
point to a service:

| Tool     | Service            | What it reaches                  |
|----------|--------------------|----------------------------------|
| `github` | GitHub API         | PR comments, statuses, issues    |
| `shell`  | Local shell        | `npm`, `cargo`, `git`, any CLI   |
| `fs`     | Local filesystem   | Read/write/list files            |
| `git`    | Git CLI            | status, diff, log                |
| `http`   | Any HTTP endpoint  | Webhooks, REST APIs              |
| `grep`   | Local search       | Regex search across files        |

> **Custom tools.** Your own tool can be packaged as `toolforge-<name>` and
> resolved by the `name` field. The runner treats any `run` value that
> doesn't match a registered tool as a shell command, so custom tools always
> fall back to a literal command.

### Context

**Context** is everything the agent needs to do its job beyond static
instructions:

- `prompts.on_event` — a template populated with the triggering event's
  metadata (`{{.PR.Title}}`, `{{.PR.Diff}}`, `{{.Push.SHA}}`, etc.).
- `env` — environment variables available to every step.
- `steps[].env` — per-step env overrides.
- The **trace** object itself, which carries step outputs forward so later
  steps can read earlier results (via the SDK's `trace` handle).

### Trigger

A **trigger** describes the GitHub event(s) that cause the agent to run
automatically:

```yaml
triggers:
  - event: pull_request
    actions: [opened, synchronize]
    paths: ["src/**/*.go", "*.ts"]   # optional path filter
```

If no `triggers` are present, the agent is **manual-only** — it only runs when
you invoke it explicitly (`taskforge run ...` or the SDK).

### Output

An **output** is where the agent's result lands after a run completes. Each run
can write to multiple sinks:

- `pr_comment` — posts the summary as a PR review comment.
- `artifact` — persists a named artifact (often the trace JSON itself, with
  `trace: true`).
- `env_file` — exports vars to a `$GITHUB_ENV`-style file for downstream jobs.
- `log` — appends to the run's log stream.

### Trace

A **trace** is the structured, deterministic record of an agent run. Every run
produces exactly one trace — a JSON document with the run id, status, step list
(each with tool calls, output, and timestamps), and output sinks. Traces are:

- written to disk by default (`--trace trace.json`),
- attached as a PR artifact by the GitHub App,
- emitted to any observer via the SDK's `onStep` / `onComplete` hooks.

---

## The execution model

```
                         ┌─────────────────────┐
  GitHub event ─────────▶ │ GitHub App / webhook │
                          └──────────┬─────────┘
                                     │ discovers .agent files
                                     ▼
                    ┌──────────────────────────┐
                    │ TaskForge runner        │
                    │ 1. parse + validate     │
                    │ 2. resolve step graph   │
                    │ 3. execute steps ← tools│
                    └──────────┬──────────────┘
                               │ produces trace
                               ▼
                    ┌──────────────────────────┐
                    │ outputs: pr_comment      │
                    │           artifact       │
                    └──────────────────────────┘
```

1. **Parse.** The `.agent` file is loaded and validated against the
   [JSON Schema](../spec/agent.schema.json). This is fast and offline.
2. **Resolve.** The step list is topologically sorted by `dependsOn`. Steps
   with no unmet dependencies become eligible.
3. **Execute.** Each eligible step's `run` field is dispatched to its tool.
   The built-in `shell` tool runs the command in an isolated working
   directory; `github` calls the GitHub GraphQL/REST API.
4. **Trace.** Every tool call, output, and status transition is recorded in
   the run trace. Hooks (`onStep`, `onComplete`, `onError`) let observers
   react live.
5. **Output.** After all steps finish, output sinks are written (PR comment,
   artifact, env file).

---

## The model field

The `model` field identifies which LLM drives the agent. It accepts either a
string shorthand or a structured object:

```yaml
# shorthand
model: "anthropic/claude-3.5-sonnet"

# structured
model:
  id: "openai/gpt-4o"
  maxTokens: 4096
  temperature: 0.2
```

The provider prefix (`anthropic/`, `openai/`) is resolved against TaskForge's
model registry, which maps provider/model pairs to the right API client. You
can configure additional registries in `.taskforge/models.yaml`.

---

## Where state lives

| Concern            | Scope     | Location                            |
|--------------------|-----------|-------------------------------------|
| Agent definitions  | repo      | `.taskforge/agents/*.agent.yml`     |
| JSON schema        | repo      | `spec/agent.schema.json`            |
| Runner config      | repo/local| `.taskforge/config.yaml`            |
| Run traces         | ephemeral | `trace.json`, then PR artifacts     |
| Model registry     | repo/local| `.taskforge/models.yaml`            |

---

## Naming conventions

- File: `<name>.agent.yml` (the `.agent.yml` suffix is required by convention).
- `metadata.name`: kebab-case, matches the filename stem.
- `step.id`: snake_case or kebab-case, unique within the agent.

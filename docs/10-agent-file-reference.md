# `.agent` File Reference

The `.agent.yml` file is the declarative definition of a TaskForge agent. It is
YAML, validated against the JSON Schema at `spec/agent.schema.json`, and
identified by `apiVersion: taskforge.dev/v1`.

---

## Top-level structure

```yaml
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: my-agent
spec:
  # ...
```

| Field        | Type     | Required | Description                    |
|--------------|----------|----------|--------------------------------|
| `apiVersion` | string   | yes      | Must be `taskforge.dev/v1`.    |
| `kind`       | string   | yes      | Must be `Agent`.               |
| `metadata`   | object   | yes      | Agent identity & labels.       |
| `spec`       | object   | yes      | The agent's behavior.          |

---

## `metadata`

| Field         | Type     | Required | Description                              |
|---------------|----------|----------|------------------------------------------|
| `name`        | string   | yes      | Unique agent name. Matches filename stem.|
| `version`     | string   | no       | SemVer of this definition.               |
| `description` | string   | no       | One-line summary shown in dashboards.     |
| `labels`      | map      | no       | `key: value` labels for filtering.       |
| `author`      | string   | no       | Author handle or email.                  |

---

## `spec`

| Field        | Type     | Required | Description                          |
|--------------|----------|----------|--------------------------------------|
| `description`| string   | yes      | Human-facing purpose.                |
| `model`      | string\|object | yes | LLM driver (see below).             |
| `triggers`   | list     | no       | GitHub events that auto-run the agent.|
| `prompts`    | object   | yes      | System + event prompt templates.     |
| `tools`      | list     | yes      | Tool inventory the agent may use.    |
| `steps`      | list     | yes      | Ordered execution plan (≥1).         |
| `outputs`    | list     | yes      | Where results land.                  |
| `env`        | map      | no       | Env vars for all steps.              |

### `model`

Either a string shorthand or a structured object:

```yaml
model: "anthropic/claude-3.5-sonnet"
```

```yaml
model:
  id: "openai/gpt-4o"
  maxTokens: 4096
  temperature: 0.2
```

### `triggers`

A list of event rules. Omit `triggers` for a manual-only agent.

```yaml
triggers:
  - event: pull_request
    actions: [opened, synchronize]   # defaults to all
    paths: ["src/**/*.ts"]            # optional path filter
  - event: schedule
    cron: "0 9 * * 1"                 # weekly
```

| Field    | Type     | Required | Description                         |
|----------|----------|----------|-------------------------------------|
| `event`  | enum     | yes      | `pull_request`, `issue_comment`, `push`, `schedule`, `workflow_dispatch`. |
| `actions`| list     | no       | Actions within the event.           |
| `paths`  | list     | no       | Glob filters; agent runs only on match. |
| `cron`   | string   | no       | Cron expression (for `schedule`).   |

### `prompts`

| Field      | Type   | Required | Description                              |
|------------|--------|----------|------------------------------------------|
| `system`   | string | yes      | System prompt (constant). Supports `{{template}}`. |
| `on_event` | string | yes      | Per-event prompt. Use `{{.PR.Title}}`, `{{.PR.Diff}}`, etc. |
| `steps`    | map    | no       | Per-step prompt overrides (keyed by step id). |

> Both `on_event` (snake_case) and `onEvent` (camelCase) are accepted.

Template variables available in `on_event`:

| Variable          | Example                   | Description                      |
|--------------------|---------------------------|----------------------------------|
| `{{.PR.Title}}`    | `Fix login bug`           | PR title.                        |
| `{{.PR.Author}}`   | `@octocat`                | PR author.                       |
| `{{.PR.Body}}`     | PR description            | Full PR body.                    |
| `{{.PR.Diff}}`     | `diff --git ...`          | The PR diff.                     |
| `{{.PR.Number}}`   | `42`                      | PR number.                       |
| `{{.PR.Branch}}`   | `fix/login`               | Source branch.                   |
| `{{.Push.SHA}}`    | `a1b2c3d...`              | Push commit SHA (push events).   |
| `{{.Repo.Owner}}`  | `itsPremkumar`            | Repo owner.                      |
| `{{.Repo.Name}}`   | `taskforge`               | Repo name.                       |

### `tools`

A list of tool entries the agent may invoke. Each tool has a `name` (the tool
to dispatch to) and an optional `config` block.

```yaml
tools:
  - name: shell
  - name: github
    config:
      token: ${{ secrets.GITHUB_TOKEN }}
  - name: http
    config:
      baseUrl: "https://api.example.com"
```

Built-in tools: `github`, `shell`, `fs`, `git`, `http`, `grep`. Custom tools
are resolved by `name` and fall back to a shell command if unregistered.

### `steps`

The ordered execution plan. The runner resolves `depends_on` into a topological
ordering and runs eligible steps; steps with no dependency relationship may run
in parallel.

| Field       | Type     | Required | Description                            |
|-------------|----------|----------|----------------------------------------|
| `id`        | string   | yes      | Unique step identifier.                |
| `name`      | string   | yes      | Human-readable label (shown in traces).|
| `run`       | string   | yes      | Tool name OR a literal shell command.  |
| `description`| string  | no       | Outcome expectation.                   |
| `env`       | map      | no       | Per-step env vars (merged over spec.env). |
| `depends_on`| list    | no       | Step ids that must complete first.     |

> Both `depends_on` (snake_case) and `dependsOn` (camelCase) are accepted.

```yaml
steps:
  - id: fetch
    name: "Fetch latest changes"
    run: git
    depends_on: []
  - id: check
    name: "Run type check"
    run: "tsc --noEmit"
    depends_on: [fetch]
  - id: report
    name: "Post results"
    run: github
    depends_on: [check]
```

When `run` matches a registered tool name, the tool is invoked with its
`config` from the `tools` list. When `run` does not match a tool, it is
executed as a shell command in the agent's working directory.

### `outputs`

Where the run's results are written. Every run produces a trace; outputs control
additional sinks:

| Type         | Description                                      | Optional fields          |
|--------------|--------------------------------------------------|--------------------------|
| `pr_comment` | Posts the run summary as a PR comment.           | —                        |
| `artifact`   | Persists a named artifact (e.g. the trace).      | `name`, `trace: true`     |
| `env_file`   | Writes `KEY=VALUE` pairs to a file for downstream jobs. | `name`            |
| `log`        | Appends to the run's log stream.                 | —                        |

```yaml
outputs:
  - type: pr_comment
  - type: artifact
    name: lint-report
    trace: true
  - type: env_file
    name: taskforge.env
```

---

## Validation rules

The parser enforces:

1. `apiVersion` must be `taskforge.dev/v1`.
2. `kind` must be `Agent`.
3. `metadata.name` must be a non-empty string.
4. `spec.description`, `spec.prompts.system` must be non-empty.
5. `spec.steps` must contain at least one step.
6. All `step.id` values must be unique within the agent.
7. Every `depends_on` reference must point to a declared step id.

Run `taskforge validate <file>` to check a file against these rules without
executing it.

---

## A complete reference example

```yaml
# .taskforge/agents/code-reviewer.agent.yml
apiVersion: taskforge.dev/v1
kind: Agent
metadata:
  name: code-reviewer
  description: Reviews PRs for security + test coverage
  version: 0.2.0
  labels:
    team: platform
  author: "@platform-team"

spec:
  description: "Reviews PRs for security + test coverage gaps."
  model:
    id: "anthropic/claude-3.5-sonnet"
    maxTokens: 8192
    temperature: 0.3

  triggers:
    - event: pull_request
      actions: [opened, synchronize]
      paths: ["src/**/*.ts", "pkg/**/*.go"]

  prompts:
    system: |
      You are a senior security reviewer. Flag:
      1. Hardcoded secrets or credentials.
      2. Missing unit tests for changed code.
      3. Untested new dependencies.
    on_event: |
      PR: {{.PR.Title}} (@{{.PR.Author}})
      ---
      {{.PR.Body}}
      ---
      Diff:
      {{.PR.Diff}}

  tools:
    - name: github
    - name: fs
    - name: shell

  env:
    REVIEW_THRESHOLD: "2"

  steps:
    - id: list_changed
      name: "List changed files"
      run: git
      description: Returns files changed in the PR.
    - id: read_files
      name: "Read changed files"
      run: fs
      depends_on: [list_changed]
    - id: review
      name: "Produce review"
      run: shell
      description: Runs the review harness; emits findings.
      depends_on: [read_files]
      env:
        FOCUS: "security, tests"

  outputs:
    - type: pr_comment
    - type: artifact
      name: review-report
      trace: true
```

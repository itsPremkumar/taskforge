# TaskForge Dashboard

A React + Vite + TypeScript frontend for the TaskForge orchestration engine.

The dashboard is built against the **real** core engine API contract defined in
`packages/core/src/types/index.ts` (commit `902cdec`). It does **not** make up
its own data shapes — the types in [`src/api/types.ts`](./src/api/types.ts)
mirror the engine's `AgentFile`, `RunResult`/`RunTrace`, `TraceEvent`, and
`StepExecution` types so the two sides cannot drift.

## What it provides

| Feature | Module |
|---|---|
| Typed REST + SSE API client | [`src/api/client.ts`](./src/api/client.ts) |
| Paginated app/runs hooks (React Query) | [`src/api/hooks.ts`](./src/api/hooks.ts) |
| Real-time SSE trace-streaming hook | [`src/api/stream.ts`](./src/api/stream.ts) |
| Event-stream → trace reducer (tested) | [`src/lib/stream-reducer.ts`](./src/lib/stream-reducer.ts) |
| Accessible UI component library | [`src/components/ui/`](./src/components/ui/) |
| App registry (list/filter `.agent` files) | [`src/pages/app-registry.tsx`](./src/pages/app-registry.tsx) |
| Agent detail + raw source | [`src/pages/app-detail.tsx`](./src/pages/app-detail.tsx) |
| Run history table | [`src/pages/run-history.tsx`](./src/pages/run-history.tsx) |
| **Live run viewer** (SSE streaming) | [`src/pages/run-viewer.tsx`](./src/pages/run-viewer.tsx) |
| Visual `.agent` file editor | [`src/pages/config-editor.tsx`](./src/pages/config-editor.tsx) |

## API contract

The dashboard expects the engine to expose the following HTTP endpoints
(the Vite dev server proxies `/api` to `http://localhost:8080` by default;
override with `TF_API_URL`):

| Method | Path | Returns |
|---|---|---|
| `GET` | `/api/apps` | `ListResponse<AgentSummary>` |
| `GET` | `/api/apps/:id` | `AgentFile` |
| `GET` | `/api/apps/:id/raw` | raw `.agent.yml` text |
| `GET` | `/api/runs` | `ListResponse<RunTrace>` |
| `GET` | `/api/runs/:id` | `RunTrace` |
| `GET` | `/api/runs/:id/trace` | `{ events: TraceEvent[] }` |
| `GET` | `/api/runs/:id/stream` | **SSE** — one `trace` event per lifecycle event |

The SSE contract emits `TraceEvent` messages (the same shape the engine's
`AgentRunner` records: `run.started`, `step.started`, `tool.completed`,
`run.completed`, etc.).

## Development

```bash
# from the repo root
npm run dev:dashboard      # vite dev server at http://localhost:3000
npm run typecheck:dashboard
npm run test:dashboard     # vitest unit + component tests
npm run build:dashboard    # production build
npm run test:e2e           # playwright smoke (requires a running dev server + browsers)
```

## Testing

- **Unit / component tests** — Vitest + Testing Library + happy-dom. Covers the
  API client contract shapes, the SSE stream reducer, and the UI primitives.
  Run: `npm run test:dashboard` (22 tests, all passing).
- **E2E smoke tests** — Playwright. Verify the app boots, the router resolves,
  and the live-run-viewer SSE wiring mounts. Run: `npm run e2e:dashboard`.

## Quality bar

- Strict TypeScript (`strict: true`, no `any`).
- Accessible components: semantic roles, ARIA attributes, keyboard focus rings,
  sr-only labels.
- The live run viewer degrades gracefully: SSE stream while live, REST
  polling fallback, and full event history once terminal.

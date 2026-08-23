# TaskForge Dashboard

The web UI for TaskForge — a React + TypeScript + Vite single-page app that
lets you browse your `.agent` files, watch agent runs, and edit agent configs
in your browser.

## Features

- **App registry** — list every TaskForge app (GitHub repo) and its `.agent`
  files, with one-click **Run** and **Edit**.
- **Run history** — table of past agent executions (status, agent, app,
  duration, started) with status filters.
- **Live run viewer** — real-time log/trace streaming via Server-Sent Events
  (`GET /api/runs/:id/trace`), with auto-scroll and reconnection.
- **Config editor** — visual form editor for `.agent.yml` files that
  round-trips through the core engine (`PUT /api/apps/:app/agents/:name/agent`).
- **API client** — typed TypeScript client (`src/api/`) for the TaskForge core
  engine REST API, built on a shared `request()` helper with normalized errors.
- **Component library** — accessible, dependency-free UI primitives
  (`Button`, `Card`, `Badge`, `Spinner`, `EmptyState`, `Modal`, `Input`).

## Development

```bash
cd apps/dashboard

# install
npm ci

# dev server (proxy /api -> http://localhost:8080 by default)
npm run dev
# open http://localhost:5173

# type-check
npm run typecheck

# build for production
npm run build
```

### Environment

| Variable | Default | Description |
| --- | --- | --- |
| `TASKFORGE_API_URL` | (proxy `/api`) | Override the core engine API origin |

## Testing

```bash
# unit + component tests (vitest, happy-dom)
npm test

# type-check + build
npm run typecheck && npm run build

# end-to-end smoke tests (chromium via playwright)
# starts the vite dev server automatically, intercepting /api/* with fixtures
npm run e2e
```

## Architecture

```
apps/dashboard/
├── index.html            # entry shell; <title>TaskForge
├── vite.config.ts        # alias @ -> src/, /api proxy, test config
├── src/
│   ├── main.tsx          # React 19 + BrowserRouter bootstrap
│   ├── App.tsx           # route table (/apps, /runs/:id, /apps/:app/agents/:name/edit)
│   ├── api/              # typed REST client + domain types (.agent schema + runs)
│   ├── components/       # views + shared ui/ primitives
│   ├── hooks/            # useApi (data fetching) + useSSE (streaming)
│   └── lib/date.ts       # dependency-free date formatters
└── tests/
    ├── component/        # vitest + @testing-library/react
    ├── unit/             # pure unit tests (api client)
    └── e2e/              # playwright smoke tests
```

## License

Apache 2.0 — see [LICENSE](../../LICENSE).

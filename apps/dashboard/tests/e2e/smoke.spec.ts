import { test, expect } from '@playwright/test'

/**
 * TaskForge Dashboard end-to-end smoke tests.
 *
 * These tests boot the Vite dev server (see `playwright.config.ts` webServer)
 * and verify the core user flows: the app shell renders, navigation routes
 * between views, and the API-backed views render real data (or an honest
 * empty state) rather than a blank screen.
 *
 * The core engine REST API may not be running in CI, so we intercept `/api/*`
 * requests at the network layer and serve deterministic fixtures. This keeps
 * the smoke test hermetic — it proves the UI wiring without depending on a
 * live backend.
 */

const APPS = [
  {
    name: 'acme-app',
    repo: 'acme/acme-app',
    defaultBranch: 'main',
    installed: true,
    agents: [
      { name: 'code-reviewer', path: '.taskforge/agents/code-reviewer.agent.yml' },
      { name: 'lint-fixer', path: '.taskforge/agents/lint-fixer.agent.yml' },
    ],
  },
]

const RUNS = [
  {
    id: 'run_1',
    app: 'acme-app',
    agent: 'code-reviewer',
    agentFile: '.taskforge/agents/code-reviewer.agent.yml',
    status: 'succeeded',
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    startedAt: new Date(Date.now() - 59_000).toISOString(),
    finishedAt: new Date(Date.now() - 30_000).toISOString(),
    durationMs: 29000,
  },
]

test.describe('TaskForge Dashboard smoke', () => {
  test.beforeEach(async ({ page }) => {
    // Serve deterministic API fixtures so the smoke test is backend-independent.
    await page.route('**/api/apps', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: APPS, total: APPS.length }) })
    })
    await page.route('**/api/runs*', (route) => {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: RUNS, total: RUNS.length }) })
    })
  })

  test('loads the dashboard and shows the app registry', async ({ page }) => {
    await page.goto('/')

    // `/` redirects to `/apps`.
    await page.waitForURL('**/apps', { timeout: 10_000 })
    await expect(page).toHaveTitle(/taskforge/i, { timeout: 10_000 })

    // The page header is always visible.
    await expect(page.getByRole('heading', { name: /taskforge apps/i })).toBeVisible()

    // Apps load from the API.
    await expect(page.getByRole('heading', { name: 'acme-app' })).toBeVisible()
    await expect(page.getByText('code-reviewer', { exact: false })).toBeVisible()
  })

  test('navigation links route correctly', async ({ page }) => {
    await page.goto('/apps')

    // The app shell exposes navigation to /runs.
    const runsLink = page.getByRole('link', { name: 'Run History' })
    await expect(runsLink).toBeVisible()
    await runsLink.click()
    await page.waitForURL('**/runs')

    // The runs view header is always visible; a run row renders the agent name.
    await expect(page.getByRole('heading', { name: /run history/i })).toBeVisible()
    await expect(page.getByText('code-reviewer')).toBeVisible()
  })
})

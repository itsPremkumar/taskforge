import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { BrowserRouter } from 'react-router-dom'
import { AppRegistry } from '@/components/AppRegistry'

// Mock the API module. AppRegistry imports from '../api' which resolves to src/api/index.ts.
vi.mock('@/api', () => ({
  listApps: vi.fn(() => Promise.resolve([])),
  startRun: vi.fn(),
  getAgentFile: vi.fn(),
  updateAgentFile: vi.fn(),
  listRuns: vi.fn(),
  getRun: vi.fn(),
  traceUrl: vi.fn(() => ''),
  ApiError: class ApiError extends Error {
    status = 0
    body: unknown
    constructor(m: string, s = 0, b: unknown) {
      super(m)
      this.status = s
      this.body = b
    }
  },
  getBaseURL: () => '',
  request: vi.fn(),
}))

// Import after mock so we get the mocked version.
import { listApps, startRun } from '@/api'

const renderWithRouter = (ui: React.ReactElement) =>
  render(<BrowserRouter>{ui}</BrowserRouter>)

describe('AppRegistry', () => {
  let alertFn: ReturnType<typeof vi.fn>
  beforeEach(() => {
    ;(listApps as any).mockReset()
    ;(listApps as any).mockResolvedValue([])
    ;(startRun as any).mockReset()
    // happy-dom doesn't implement window.alert, so stub it with a tracked fn.
    alertFn = vi.fn()
    vi.stubGlobal('alert', alertFn)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders loading state then the app list', async () => {
    ;(listApps as any).mockResolvedValue([])

    renderWithRouter(<AppRegistry />)

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('No apps installed')).toBeInTheDocument()
    })
  })

  it('renders an app card for each app', async () => {
    ;(listApps as any).mockResolvedValue([
      {
        name: 'my-app',
        repo: 'owner/my-app',
        defaultBranch: 'main',
        installed: true,
        agents: [
          { name: 'code-reviewer', path: '.taskforge/agents/code-reviewer.agent.yml' },
          { name: 'lint-fixer', path: '.taskforge/agents/lint-fixer.agent.yml' },
        ],
      },
    ])

    renderWithRouter(<AppRegistry />)

    await waitFor(() => {
      expect(screen.getByText('my-app')).toBeInTheDocument()
      expect(screen.getByText('code-reviewer')).toBeInTheDocument()
      expect(screen.getByText('lint-fixer')).toBeInTheDocument()
    })
  })

  it('shows an error and retry button on failure', async () => {
    ;(listApps as any).mockRejectedValue(new Error('boom'))

    renderWithRouter(<AppRegistry />)

    await waitFor(() => {
      expect(screen.getByText("Couldn't load apps")).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    })
  })

  it('starts a run when the Run button is clicked', async () => {
    ;(listApps as any).mockResolvedValue([
      {
        name: 'my-app',
        repo: 'owner/my-app',
        defaultBranch: 'main',
        installed: true,
        agents: [{ name: 'code-reviewer', path: '.taskforge/agents/code-reviewer.agent.yml' }],
      },
    ])
    ;(startRun as any).mockResolvedValue({
      id: 'run_123',
      app: 'my-app',
      agent: 'code-reviewer',
      agentFile: '',
      status: 'pending',
      createdAt: new Date().toISOString(),
    })

    renderWithRouter(<AppRegistry />)

    await waitFor(() => screen.getByText('my-app'))
    fireEvent.click(screen.getByRole('button', { name: /Run code-reviewer/i }))

    await waitFor(() => {
      expect(startRun).toHaveBeenCalledWith({ agentFile: 'code-reviewer', app: 'my-app' })
      expect(alertFn).toHaveBeenCalledWith(expect.stringContaining('run_123'))
    })
  })
})

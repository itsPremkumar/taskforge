import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppRegistry } from '@/components/AppRegistry'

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

describe('AppRegistry debug', () => {
  it('renders without StrictMode', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    let renderError: unknown = null
    try {
      root.render(
        <BrowserRouter>
          <AppRegistry />
        </BrowserRouter>,
      )
      await waitFor(() => {
        expect(screen.getByText('No apps installed')).toBeInTheDocument()
      })
    } catch (e) {
      renderError = e
      console.error('RENDER ERROR:', e)
    }
    expect(renderError).toBeNull()
    root.unmount()
    container.remove()
  })
})

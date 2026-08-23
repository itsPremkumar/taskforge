import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { RunStatusBadge, STATUS_LABELS, STATUS_VARIANT } from '@/components/RunStatusBadge'

describe('RunStatusBadge', () => {
  it('renders the correct label for each status', () => {
    const statuses = ['pending', 'running', 'succeeded', 'failed', 'cancelled'] as const
    statuses.forEach((s) => {
      const { unmount } = render(<RunStatusBadge status={s} />)
      expect(screen.getByText(STATUS_LABELS[s])).toBeInTheDocument()
      unmount()
    })
  })

  it('maps each status to a valid badge variant', () => {
    Object.keys(STATUS_VARIANT).forEach((k) => {
      expect(['default', 'success', 'warning', 'error', 'info']).toContain(STATUS_VARIANT[k as keyof typeof STATUS_VARIANT])
    })
  })
})

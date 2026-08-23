import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { Button, Badge, Spinner, EmptyState } from '@/components/ui'

describe('Button', () => {
  it('renders children and forwards props', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Click me</Button>)
    const btn = screen.getByRole('button', { name: 'Click me' })
    expect(btn).toBeInTheDocument()
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('applies aria-label and disabled state', () => {
    render(<Button aria-label="close" disabled>
      X
    </Button>)
    const btn = screen.getByRole('button', { name: 'close' })
    expect(btn).toBeDisabled()
  })
})

describe('Badge', () => {
  it('renders variant text', () => {
    render(<Badge variant="success">ok</Badge>)
    expect(screen.getByText('ok')).toBeInTheDocument()
  })
})

describe('Spinner', () => {
  it('has the loading role and label', () => {
    render(<Spinner />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })
})

describe('EmptyState', () => {
  it('renders title, description, and action', () => {
    render(
      <EmptyState title="Nothing" description="empty">
        <button>Do something</button>
      </EmptyState>,
    )
    expect(screen.getByText('Nothing')).toBeInTheDocument()
    expect(screen.getByText('empty')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Do something' })).toBeInTheDocument()
  })
})

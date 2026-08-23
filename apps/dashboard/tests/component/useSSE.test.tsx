import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useSSE } from '@/hooks/useSSE'

class MockEventSource {
  url: string
  onopen: ((ev: Event) => void) | null = null
  onmessage: ((ev: MessageEvent) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  closed = false

  constructor(url: string) {
    this.url = url
    MockEventSource.instances.push(this)
  }
  addEventListener() {}
  removeEventListener() {}
  close() {
    this.closed = true
  }
  // Test helpers.
  emitOpen() {
    this.onopen?.(new Event('open'))
  }
  emitMessage(data: string) {
    this.onmessage?.({ data } as MessageEvent)
  }
  static instances: MockEventSource[] = []
}

describe('useSSE', () => {
  const originalEventSource = (globalThis as any).EventSource

  beforeEach(() => {
    ;(globalThis as any).EventSource = MockEventSource
    MockEventSource.instances = []
  })

  afterEach(() => {
    ;(globalThis as any).EventSource = originalEventSource
  })

  it('is idle with no data when url is null', () => {
    const { result } = renderHook(() => useSSE(null))
    expect(result.current.status).toBe('idle')
    expect(result.current.data).toEqual([])
  })

  it('connects and collects parsed JSON events', async () => {
    const { result, unmount } = renderHook(() => useSSE('/api/runs/1/trace'))

    // The hook should have created an EventSource.
    expect(MockEventSource.instances).toHaveLength(1)
    const es = MockEventSource.instances[0]
    expect(es.closed).toBe(false)

    // Server opens the connection.
    await act(async () => {
      es.emitOpen()
    })
    expect(result.current.status).toBe('open')
    expect(result.current.data).toHaveLength(0)

    // Two JSON events arrive.
    await act(async () => {
      es.emitMessage(JSON.stringify({ type: 'log.info', runId: '1', payload: { message: 'hi' } }))
      es.emitMessage(JSON.stringify({ type: 'log.info', runId: '1', payload: { message: 'there' } }))
    })

    expect(result.current.data).toHaveLength(2)
    expect((result.current.data[0] as any).payload.message).toBe('hi')
    expect((result.current.data[1] as any).payload.message).toBe('there')

    // Cleanup closes the connection on unmount.
    unmount()
    expect(es.closed).toBe(true)
  })
})

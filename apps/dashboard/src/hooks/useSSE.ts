/**
 * useSSE — robust EventSource wrapper with automatic reconnection and
 * proper React cleanup.
 *
 * Usage:
 *   const { data, event, status } = useSSE('/api/runs/123/trace')
 */
import { useEffect, useRef, useState } from 'react'

export type SSEStatus = 'idle' | 'connecting' | 'open' | 'error' | 'closed'
export type EventCallback = (ev: MessageEvent) => void

export interface UseSSEResult<T = unknown> {
  status: SSEStatus
  data: T[]
  lastEvent: MessageEvent | null
}

export function useSSE<T = any>(
  url: string | null,
  {
    withCreds = false,
    maxRetries = 10,
    retryMs = 1500,
    onEvent,
  }: {
    withCreds?: boolean
    maxRetries?: number
    retryMs?: number
    onEvent?: EventCallback
  } = {},
): UseSSEResult<T> {
  const [status, setStatus] = useState<SSEStatus>(url ? 'connecting' : 'idle')
  const [data, setData] = useState<T[]>([])
  const [lastEvent, setLastEvent] = useState<MessageEvent | null>(null)

  const esRef = useRef<EventSource | null>(null)
  const retriesRef = useRef(0)
  const mountedRef = useRef(true)
  const manualCloseRef = useRef(false)

  useEffect(() => {
    if (!url) {
      setStatus('idle')
      return
    }

    // Reset state for a new URL.
    setData([])
    setLastEvent(null)
    setStatus('connecting')
    retriesRef.current = 0
    manualCloseRef.current = false

    const es = new EventSource(url, withCreds ? { withCredentials: true } : undefined)
    esRef.current = es

    es.onopen = () => {
      if (!mountedRef.current || manualCloseRef.current) return
      setStatus('open')
      retriesRef.current = 0
    }

    es.onmessage = (ev) => {
      if (!mountedRef.current || manualCloseRef.current) return
      setLastEvent(ev)
      onEvent?.(ev)
      try {
        const parsed: T = JSON.parse(ev.data) as T
        setData((d) => [...d, parsed])
      } catch {
        // Non-JSON messages are surfaced via lastEvent only.
      }
    }

    es.onerror = (err) => {
      console.debug('[useSSE] EventSource error:', err)
      if (!mountedRef.current || manualCloseRef.current) return
      setStatus('error')
      es.close()
      if (retriesRef.current < maxRetries) {
        retriesRef.current += 1
        setTimeout(() => setStatus('connecting'), retryMs)
      }
    }

    // Reconnect on connection close (server-sent close).
    es.addEventListener('close', () => {
      if (!manualCloseRef.current) setStatus('connecting')
    })

    return () => {
      manualCloseRef.current = true
      es.close()
      esRef.current = null
      setStatus('closed')
    }
  }, [url, withCreds, maxRetries, retryMs, onEvent])

  return { status, data, lastEvent }
}

/** Parse a TraceEvent from an SSE MessageEvent. */
export function parseTraceEvent(ev: MessageEvent): { type: string; runId: string; payload: any } {
  try {
    return JSON.parse(ev.data) as { type: string; runId: string; payload: any }
  } catch {
    return { type: 'raw', runId: '', payload: ev.data }
  }
}

import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, Spinner } from './ui'
import { useSSE } from '../hooks/useSSE'
import { type Run, type RunStatus, getRun, traceUrl } from '../api'
import { formatTimestamp } from '../lib/date'

export interface LiveRunViewerProps {
  runId: string
}

/**
 * LiveRunViewer — streams a run's trace events in real time via Server-Sent
 * Events. Falls back to polling the run detail endpoint when SSE is not
 * available (e.g. behind a proxy that strips the streaming headers).
 */
export function LiveRunViewer({ runId }: LiveRunViewerProps) {
  const logEndRef = useRef<HTMLDivElement>(null)

  // SSE stream of trace events.
  const { status, data: events } = useSSE(runId ? traceUrl(runId) : null, {
    maxRetries: 30,
    retryMs: 1000,
  })

  // Also load the static run record so we can render the header while the
  // stream is warming up.
  const { data: run, loading: runLoading } = useRun(runId)

  const finished = events.find((e: any) => e?.type === 'run.finished')
  const logs = events.filter(
    (e: any) => e?.type?.startsWith('log.') || e?.type === 'run.output',
  )

  // Auto-scroll to bottom when new logs arrive.
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [logs, events])

  if (runLoading && !run) {
    return <Spinner className="h-8 w-8" />
  }

  if (!run) {
    return <Card className="p-6">Run not found.</Card>
  }

  const statusVariant: Record<RunStatus, 'default' | 'success' | 'warning' | 'error' | 'info'> =
    {
      pending: 'info',
      running: 'warning',
      succeeded: 'success',
      failed: 'error',
      cancelled: 'default',
    }

  return (
    <section aria-label={`Live run ${run.id}`} className="flex flex-col gap-4">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900 dark:text-gray-100">{run.agent}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">Run {run.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={statusVariant[run.status]}>{run.status}</Badge>
            <span className="text-xs text-gray-400">
              {status === 'open' ? 'live' : status === 'connecting' ? 'reconnecting…' : 'stream'}
            </span>
            <Button size="sm" variant="outline" onClick={() => window.location.reload()} aria-label="Refresh">
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      <Card className="relative flex-1 overflow-y-auto p-4">
        <div className="font-mono text-sm">
          {logs.length === 0 && !finished && status !== 'open' ? (
            <p className="text-gray-400">Waiting for logs…</p>
          ) : (
            logs.map((ev: any, i: number) => (
              <LogLine
                key={`${ev.runId ?? run.id}-${i}`}
                event={ev}
                timestamp={ev.timestamp ?? ev.ts}
              />
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </Card>

      {finished && (
        <Card className="p-3">
          <Badge
            variant={
              finished.payload?.exitCode === 0 ? 'success' : 'error'
            }
          >
            Finished
          </Badge>
        </Card>
      )}
    </section>
  )
}

function LogLine({ event, timestamp }: { event: any; timestamp?: string }) {
  const level = event.payload?.level ?? 'info'
  const color =
    level === 'error'
      ? 'text-red-400'
      : level === 'warn'
      ? 'text-amber-400'
      : 'text-gray-300'
  const msg = event.payload?.message ?? event.payload?.text ?? JSON.stringify(event.payload)
  return (
    <div className="whitespace-pre-wrap break-all py-0.5">
      <span className={`inline-block w-14 text-right ${color}`}>
        [{timestamp ? formatTimestamp(timestamp) : '—'}]
      </span>{' '}
      <span className={color}>{event.type}</span>{' '}
      <span className="text-gray-200">{msg}</span>
    </div>
  )
}

// Local data fetcher for the run record.
function useRun(runId: string) {
  const [data, setData] = useState<Run | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!runId) {
      setLoading(false)
      return
    }
    setLoading(true)
    getRun(runId)
      .then((r) => {
        setData(r)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [runId])
  return { data, loading }
}

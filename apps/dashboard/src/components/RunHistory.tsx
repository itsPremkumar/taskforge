import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, EmptyState, Spinner } from './ui'
import { RunStatusBadge } from './RunStatusBadge'
import { useApi } from '../hooks/useApi'
import { listRuns, type Run, type ListRunsParams } from '../api'
import { formatDistanceToNow, formatDuration } from '../lib/date'

export function RunHistory() {
  const navigate = useNavigate()
  const [params, setParams] = useState<ListRunsParams>({ limit: 50 })
  const { data: runs, loading, error } = useApi(
    () => listRuns(params),
    [JSON.stringify(params)],
  )

  const recent = useMemo(() => {
    const list = runs ?? []
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }, [runs])

  return (
    <section aria-label="Run history">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Run history</h1>
        <div className="flex gap-2">
          <select
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
            value={params.status ?? ''}
            onChange={(e) =>
              setParams((p) => ({ ...p, status: (e.target.value as ListRunsParams['status']) || undefined }))
            }
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="running">Running</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load runs" description={error.message}>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </EmptyState>
      ) : recent.length === 0 ? (
        <EmptyState title="No runs yet" description="Run an agent from the App Registry to see executions here." />
      ) : (
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700 text-left">
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400">Status</th>
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400">Agent</th>
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400">App</th>
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400">Duration</th>
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400">Started</th>
              <th className="pb-3 font-medium text-gray-500 dark:text-gray-400 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {recent.map((run: Run) => (
              <tr key={run.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/50">
                <td className="py-3 align-top">
                  <RunStatusBadge status={run.status} />
                </td>
                <td className="py-3 font-mono font-medium">{run.agent}</td>
                <td className="py-3 text-gray-500 dark:text-gray-400">{run.app}</td>
                <td className="py-3">{formatDuration(run.durationMs)}</td>
                <td className="py-3 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                  {formatDistanceToNow(run.createdAt)}
                </td>
                <td className="py-3 text-right">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/runs/${run.id}`)}>
                    View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

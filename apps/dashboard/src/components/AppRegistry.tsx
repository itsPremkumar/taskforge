import { useMemo } from 'react'
import { AppCard, Button, EmptyState, Spinner } from '../components'
import { useApi } from '../hooks/useApi'
import { listApps, type App, startRun } from '../api'

export function AppRegistry() {
  const { data: apps, loading, error } = useApi(() => listApps(), [])
  const handleRunAgent = async (app: App, agent: string) => {
    try {
      const run = await startRun({ agentFile: agent, app: app.name })
      // A real implementation would navigate to the LiveRunViewer for `run.id`.
      // For now we surface the run ID in an alert so the flow is observable.
      alert(`Started run ${run.id} for agent '${agent}' in app '${app.name}'`)
    } catch (e: unknown) {
      alert(`Failed to start run: ${(e as Error)?.message ?? 'unknown error'}`)
    }
  }

  const handleEditAgent = (app: App, agent: string) => {
    // A real implementation would navigate to the editor route.
    alert(`Edit agent '${agent}' in app '${app.name}' (opens config editor)`)
  }

  // `sorted` MUST be computed before the early returns below — React's Rules of
  // Hooks require every hook (incl. useMemo) to run on every render. If we
  // placed this after `if (loading) return`, the loading render would call
  // fewer hooks than the data render and React would (rightly) throw
  // "Rendered fewer hooks than during the previous render."
  const sorted = useMemo(() => {
    const list = apps ?? []
    return [...list].sort((a, b) => a.name.localeCompare(b.name))
  }, [apps])

  // The page header is always rendered so the page title + primary affordance
  // stay visible during loading, error, and empty states. This keeps the UI
  // anchored for users (and the e2e smoke test) regardless of backend state.
  return (
    <section aria-label="App registry">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          TaskForge Apps
        </h1>
        <Button
          variant="outline"
          onClick={() => alert('Install a TaskForge app from the GitHub App marketplace')}
          aria-label="Install a new TaskForge app"
        >
          Install app
        </Button>
      </header>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      ) : error ? (
        <EmptyState
          title="Couldn't load apps"
          description={error.message}
          action={<Button onClick={() => window.location.reload()}>Retry</Button>}
        />
      ) : sorted.length === 0 ? (
        <EmptyState
          title="No apps installed"
          description="Connect a GitHub repository to see its .agent files here."
          action={<Button>Connect repository</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sorted.map((app) => (
            <AppCard
              key={app.name}
              app={app}
              onRunAgent={handleRunAgent}
              onEditAgent={handleEditAgent}
            />
          ))}
        </div>
      )}
    </section>
  )
}

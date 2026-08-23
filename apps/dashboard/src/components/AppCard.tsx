import { Card, CardContent, CardHeader, Button } from './ui'
import { RunStatusBadge } from './RunStatusBadge'
import type { App } from '../api'
import { formatDistanceToNow } from '../lib/date'

export interface AgentCardProps {
  app: App
  onRunAgent?: (app: App, agent: string) => void
  onEditAgent?: (app: App, agent: string) => void
}

export function AppCard({ app, onRunAgent, onEditAgent }: AgentCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{app.name}</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">{app.repo}</p>
          </div>
          {app.lastRun && <RunStatusBadge status={app.lastRun.status} />}
        </div>
      </CardHeader>

      <CardContent>
        <div className="space-y-3">
          {app.agents.length > 0 ? (
            <ul className="divide-y divide-gray-200 dark:divide-gray-700">
              {app.agents.map((agent) => (
                <li key={agent.name} className="py-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <code className="text-sm font-mono text-blue-600 dark:text-blue-400">
                        {agent.name}
                      </code>
                      {agent.description && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">{agent.description}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {onEditAgent && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onEditAgent(app, agent.name)}
                          aria-label={`Edit ${agent.name} agent`}
                        >
                          Edit
                        </Button>
                      )}
                      {onRunAgent && (
                        <Button
                          size="sm"
                          onClick={() => onRunAgent(app, agent.name)}
                          aria-label={`Run ${agent.name} agent`}
                        >
                          Run
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No agents found. Add a `.agent.yml` file to get started.
            </p>
          )}

          {app.lastRun && (
            <div className="pt-2 text-xs text-gray-500 dark:text-gray-400">
              Last run: {formatDistanceToNow(app.lastRun.createdAt)} ago
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

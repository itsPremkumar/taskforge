import { useState, useEffect } from 'react'
import { Button, Card, Input, Spinner } from './ui'
import { useApi } from '../hooks/useApi'
import { type AgentFile, getAgentFile, updateAgentFile } from '../api'

export interface ConfigEditorProps {
  app: string
  agent: string
}

/**
 * ConfigEditor — a visual editor for `.agent` files.
 *
 * Renders the parsed YAML as structured form fields (description, model,
 * tools, env, prompts) while preserving the ability to save round-trip.
 */
export function ConfigEditor({ app, agent }: ConfigEditorProps) {
  const { data: original, loading, error } = useApi(
    () => getAgentFile(app, agent),
    [app, agent],
  )
  const [draft, setDraft] = useState<AgentFile | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (original) setDraft(JSON.parse(JSON.stringify(original)))
  }, [original])

  if (loading || !draft) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner className="h-8 w-8" />
      </div>
    )
  }

  if (error) {
    return <Card className="p-6">Failed to load agent file: {(error as Error).message}</Card>
  }

  const updateMetadata = (field: 'name' | 'description', value: string) => {
    setDraft({
      ...draft,
      metadata: { ...draft.metadata, [field]: value },
    })
  }

  const updateSpec = (field: keyof AgentFile['spec'], value: any) => {
    setDraft({
      ...draft,
      spec: { ...draft.spec, [field]: value },
    })
  }

  const updatePrompts = (field: 'system' | 'on_event', value: string) => {
    setDraft({
      ...draft,
      spec: {
        ...draft.spec,
        prompts: { ...draft.spec.prompts, [field]: value },
      },
    })
  }

  const toggleTool = (name: string) => {
    const tools = draft.spec.tools ?? []
    const exists = tools.some((t) => (typeof t === 'string' ? t === name : t.name === name))
    const newTools = exists
      ? tools.filter((t) => (typeof t === 'string' ? t !== name : t.name !== name))
      : [...tools, name]
    updateSpec('tools', newTools)
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError(null)
    setSaved(false)
    try {
      await updateAgentFile(app, agent, draft)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setSaveError((e as Error)?.message ?? 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-label={`Edit agent ${agent}`} className="space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
          Edit agent: {agent}
        </h1>
        <div className="flex gap-2">
          {saved && <span className="text-sm text-green-600">Saved!</span>}
          <Button onClick={handleSave} disabled={saving} aria-label="Save agent file">
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </header>

      {saveError && <p className="text-sm text-red-500">{saveError}</p>}

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Metadata</h2>
        <div>
          <label htmlFor="agent-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Name
          </label>
          <Input
            id="agent-name"
            value={draft.metadata.name}
            onChange={(e) => updateMetadata('name', e.target.value)}
            aria-label="Agent name"
          />
        </div>
        <div>
          <label htmlFor="agent-description" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Description
          </label>
          <Input
            id="agent-description"
            value={draft.metadata.description ?? ''}
            onChange={(e) => updateMetadata('description', e.target.value)}
            aria-label="Agent description"
          />
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Spec</h2>
        <div>
          <label htmlFor="agent-model" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Model
          </label>
          <Input
            id="agent-model"
            value={draft.spec.model}
            onChange={(e) => updateSpec('model', e.target.value)}
            placeholder="e.g. anthropic/claude-3.5-sonnet"
            aria-label="Model"
          />
        </div>

        <div>
          <label htmlFor="agent-description-spec" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Spec description
          </label>
          <Input
            id="agent-description-spec"
            value={draft.spec.description ?? ''}
            onChange={(e) => updateSpec('description', e.target.value)}
            aria-label="Spec description"
          />
        </div>

        <div>
          <fieldset className="space-y-2">
            <legend className="block text-sm font-medium text-gray-700 dark:text-gray-300">Tools</legend>
            {['github', 'shell', 'http'].map((tool) => {
              const selected = (draft.spec.tools ?? []).some(
                (t) => (typeof t === 'string' ? t === tool : t.name === tool),
              )
              return (
                <label key={tool} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleTool(tool)}
                    aria-label={`Toggle ${tool} tool`}
                  />
                  <code>{tool}</code>
                </label>
              )
            })}
          </fieldset>
        </div>
      </Card>

      <Card className="p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Prompts</h2>
        <div>
          <label htmlFor="prompt-system" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            System prompt
          </label>
          <textarea
            id="prompt-system"
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
            rows={6}
            value={draft.spec.prompts?.system ?? ''}
            onChange={(e) => updatePrompts('system', e.target.value)}
            aria-label="System prompt"
          />
        </div>
        <div>
          <label htmlFor="prompt-on-event" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            On-event prompt
          </label>
          <textarea
            id="prompt-on-event"
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
            rows={6}
            value={draft.spec.prompts?.on_event ?? ''}
            onChange={(e) => updatePrompts('on_event', e.target.value)}
            aria-label="On-event prompt"
          />
        </div>
      </Card>
    </section>
  )
}

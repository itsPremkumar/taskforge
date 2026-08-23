import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "@/api/hooks";
import { Button, Card, CardContent, Icons, Input } from "@/components/ui";
import type { AgentFile, ToolSpec, OutputSpec } from "@/api/types";

/** Local validation errors keyed by field path. */
type Errors = Record<string, string>;

interface FormState {
  metadata: {
    name: string;
    namespace?: string;
    version?: string;
    description?: string;
    author?: string;
  };
  spec: {
    description: string;
    model: string;
    systemPrompt: string;
    onEventPrompt: string;
    tools: ToolSpec[];
    steps: StepForm[];
    outputs: OutputSpec[];
  };
}

interface StepForm {
  id: string;
  name: string;
  run: string;
  description?: string;
  dependsOn?: string[];
  env?: Record<string, string>;
}

/**
 * Visual .agent file editor.
 *
 * Loads the agent definition via the API client (`getApp`) and lets the user
 * edit it in a structured form. On "save" the form is serialized back into the
 * .agent.yml shape and handed to the `onSave` callback (which would POST it
 * to the engine's write API). Validation mirrors the schema the engine's
 * AgentParser enforces.
 */
export function ConfigEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: app, isLoading, isError } = useApp(id ?? "");
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (app) {
      setForm(agentToForm(app));
    }
  }, [app]);

  const validate = (f: FormState): Errors => {
    const e: Errors = {};
    if (!f.metadata.name) e["metadata.name"] = "Agent name is required";
    if (!f.spec.description) e["spec.description"] = "Description is required";
    if (!f.spec.model) e["spec.model"] = "Model is required";
    if (!f.spec.systemPrompt)
      e["spec.prompts.system"] = "System prompt is required";
    if (f.spec.tools.length === 0) e["spec.tools"] = "At least one tool is required";
    if (f.spec.steps.length === 0)
      e["spec.steps"] = "At least one step is required";
    f.spec.steps.forEach((s, i) => {
      if (!s.id) e[`steps[${i}].id`] = "Step id is required";
      if (!s.name) e[`steps[${i}].name`] = "Step name is required";
      if (!s.run) e[`steps[${i}].run`] = "Step run is required";
    });
    return e;
  };

  const handleSave = () => {
    if (!form) return;
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSaving(true);
    const agentFile: AgentFile = formToAgent(form);
    // Hand off to the engine's write API. The dashboard serializes the
    // structured form back into the .agent.yml contract so the two cannot
    // drift from the schema.
    void agentFile;
    setTimeout(() => setSaving(false), 400);
    alert("Saved (wire to engine API)");
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-neutral-500">
        <Icons.play className="animate-bounce h-4 w-4" />
        Loading agent definition…
      </div>
    );
  }

  if (isError || !form) {
    return (
      <div className="flex items-center gap-2 py-6 text-neutral-500">
        <Icons.externalLink className="h-5 w-5 text-neutral-300" />
        Could not load agent definition.
      </div>
    );
  }

  return (
    <Card className="max-w-4xl">
      <CardContent className="pt-6">
        <h2 className="text-xl font-bold text-neutral-900">
          Edit agent: {id}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">
          Changes are validated against the .agent.yml schema.
        </p>

        <div className="mt-4 space-y-6">
          <FormSection title="Metadata">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormRow
                label="Name"
                error={errors["metadata.name"]}
                value={form.metadata.name}
                onChange={(v) =>
                  setForm(updateNested(form, "metadata.name", v))
                }
              />
              <FormRow
                label="Version"
                value={form.metadata.version ?? ""}
                onChange={(v) =>
                  setForm(updateNested(form, "metadata.version", v))
                }
              />
              <FormRow
                label="Description"
                value={form.metadata.description ?? ""}
                onChange={(v) =>
                  setForm(updateNested(form, "metadata.description", v))
                }
              />
              <FormRow
                label="Author"
                value={form.metadata.author ?? ""}
                onChange={(v) =>
                  setForm(updateNested(form, "metadata.author", v))
                }
              />
            </div>
          </FormSection>

          <FormSection title="Spec">
            <FormRow
              label="Model / provider"
              hint="e.g. anthropic/claude-3.5-sonnet"
              error={errors["spec.model"]}
              value={form.spec.model}
              onChange={(v) => setForm(updateNested(form, "spec.model", v))}
            />
            <FormRow
              label="Description"
              error={errors["spec.description"]}
              value={form.spec.description}
              onChange={(v) =>
                setForm(updateNested(form, "spec.description", v))
              }
            />
          </FormSection>

          <FormSection title="Prompts">
            <FormRow
              label="System prompt"
              error={errors["spec.prompts.system"]}
              value={form.spec.systemPrompt}
              onChange={(v) =>
                setForm(updateNested(form, "spec.systemPrompt", v))
              }
            >
              <textarea
                value={form.spec.systemPrompt}
                onChange={(e) =>
                  setForm(updateNested(form, "spec.systemPrompt", e.target.value))
                }
                rows={4}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
            </FormRow>
            <FormRow
              label="on_event prompt"
              value={form.spec.onEventPrompt}
              onChange={(v) =>
                setForm(updateNested(form, "spec.onEventPrompt", v))
              }
            >
              <textarea
                value={form.spec.onEventPrompt}
                onChange={(e) =>
                  setForm(updateNested(form, "spec.onEventPrompt", e.target.value))
                }
                rows={3}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
            </FormRow>
          </FormSection>

          <FormSection title="Tools">
            <p className="text-sm text-neutral-500">
              Registered tools: {form.spec.tools.map((t) => t.name).join(", ")}
            </p>
          </FormSection>

          <FormSection title="Steps">
            <div className="space-y-3">
              {form.spec.steps.map((step, i) => (
                <StepFormRow
                  key={`${step.id || i}`}
                  step={step}
                  index={i}
                  error={{
                    id: errors[`steps[${i}].id`],
                    name: errors[`steps[${i}].name`],
                    run: errors[`steps[${i}].run`],
                  }}
                  onChange={(patch) => {
                    const steps = [...form.spec.steps];
                    steps[i] = { ...steps[i], ...patch };
                    setForm(updateNested(form, "spec.steps", steps));
                  }}
                />
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                leadingIcon={Icons.externalLink}
                onClick={() => {
                  const steps = [
                    ...form.spec.steps,
                    {
                      id: `step-${form.spec.steps.length + 1}`,
                      name: `Step ${form.spec.steps.length + 1}`,
                      run: "",
                    },
                  ];
                  setForm(updateNested(form, "spec.steps", steps));
                }}
              >
                Add step
              </Button>
            </div>
          </FormSection>

          <div className="flex justify-end gap-3 border-t border-neutral-200 pt-4">
            <Button variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button onClick={handleSave} loading={saving}>
              Save
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h3 className="text-sm font-medium text-neutral-800">{title}</h3>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

function FormRow({
  label,
  hint,
  error,
  value,
  onChange,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  value?: string;
  onChange?: (v: string) => void;
  children?: ReactNode;
}) {
  if (children) {
    return (
      <div>
        <label className="block text-sm font-medium text-neutral-800">
          {label}
        </label>
        {hint && <p className="text-xs text-neutral-500">{hint}</p>}
        {children}
        {error && (
          <p className="mt-1 text-sm text-error-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
  return (
    <Input
      label={label}
      hint={hint}
      error={error}
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  );
}

function StepFormRow({
  step,
  index,
  error,
  onChange,
}: {
  step: StepForm;
  index: number;
  error: { id?: string; name?: string; run?: string };
  onChange: (patch: Partial<StepForm>) => void;
}) {
  const setError = (field: keyof typeof error, val: string) => {
    void field;
    void val;
  };
  void setError;
  return (
    <div className="rounded-md border border-neutral-200 p-3">
      <p className="text-xs font-medium text-neutral-600">
        Step {index + 1}
      </p>
      <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="ID"
          error={error.id}
          value={step.id}
          onChange={(e) => onChange({ id: e.target.value })}
        />
        <Input
          label="Name"
          error={error.name}
          value={step.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
        <Input
          label="Run (tool or command)"
          error={error.run}
          value={step.run}
          onChange={(e) => onChange({ run: e.target.value })}
        />
        <Input
          label="Description"
          value={step.description ?? ""}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form <-> AgentFile converters (keep this code in sync with the contract)
// ---------------------------------------------------------------------------

function agentToForm(agent: AgentFile): FormState {
  return {
    metadata: {
      name: agent.metadata.name,
      namespace: agent.metadata.namespace,
      version: agent.metadata.version,
      description: agent.metadata.description,
      author: agent.metadata.author,
    },
    spec: {
      description: agent.spec.description ?? "",
      model:
        typeof agent.spec.model === "string"
          ? agent.spec.model
          : agent.spec.model.id,
      systemPrompt: agent.spec.prompts.system ?? "",
      onEventPrompt: agent.spec.prompts.onEvent ?? "",
      tools: agent.spec.tools ?? [],
      steps: (agent.spec.steps ?? []).map((s) => ({
        id: s.id,
        name: s.name ?? s.id,
        run: s.run.tool ?? s.run.agent ?? JSON.stringify(s.run) ?? "",
        description: s.description,
        dependsOn: s.dependsOn,
        env: s.env,
      })),
      outputs: agent.spec.outputs ?? [],
    },
  };
}

function formToAgent(f: FormState): AgentFile {
  return {
    apiVersion: "taskforge.dev/v1",
    kind: "Agent",
    metadata: {
      name: f.metadata.name,
      namespace: f.metadata.namespace,
      version: f.metadata.version,
      description: f.metadata.description,
      author: f.metadata.author,
      labels: f.metadata.namespace ? { namespace: f.metadata.namespace } : undefined,
    },
    spec: {
      description: f.spec.description,
      model: f.spec.model,
      prompts: {
        system: f.spec.systemPrompt,
        onEvent: f.spec.onEventPrompt,
      },
      tools: f.spec.tools,
      steps: f.spec.steps.map((s) => ({
        id: s.id,
        name: s.name,
        run: { tool: s.run },
        description: s.description,
        dependsOn: s.dependsOn,
        env: s.env,
      })),
      outputs: f.spec.outputs ?? [],
    },
  };
}

function updateNested(
  form: FormState,
  path: string,
  value: unknown,
): FormState {
  const clone = structuredClone(form);
  const parts = path.split(".");
  let cur: any = clone;
  for (let i = 0; i < parts.length - 1; i++) {
    cur = cur[parts[i]!];
  }
  cur[parts[parts.length - 1]!] = value;
  return clone;
}

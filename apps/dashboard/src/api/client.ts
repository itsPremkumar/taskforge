/**
 * Base HTTP client for the TaskForge core engine REST API.
 *
 * All other API modules build on top of the shared `request()` helper so
 * that auth, error normalization, and JSON handling stay consistent.
 */
import type { ErrorResponse } from './types'

export class ApiError extends Error {
  public readonly status: number
  public readonly body: unknown

  constructor(message: string, status: number, body: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

/** Resolve the API base URL from the browser env, falling back to the proxy. */
export function getBaseURL(): string {
  // import.meta.env is replaced at build time by Vite. We default to '' so the
  // calls are relative and pick up the dev-server proxy.
  const env = import.meta.env as Record<string, string | undefined> | undefined
  const override = env?.TASKFORGE_API_URL
  if (override) return override.replace(/\/+$/, '')
  return ''
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  /** Query params serialized into the URL. */
  query?: Record<string, string | number | boolean | undefined | null>
}

function toQuery(q: RequestOptions['query']): URLSearchParams {
  const p = new URLSearchParams()
  if (!q) return p
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null) continue
    p.set(k, String(v))
  }
  return p
}

/**
 * Typed fetch wrapper. Throws `ApiError` for non-2xx, otherwise returns the
 * parsed JSON payload (which may be undefined for void responses).
 */
export async function request<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const base = getBaseURL()
  const qs = toQuery(opts.query)
  const url = qs.toString() ? `${base}${path}?${qs.toString()}` : `${base}${path}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...opts.headers,
  }

  const res = await fetch(url, {
    method: opts.method ?? 'GET',
    headers,
    signal: opts.signal,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    const json: unknown = text ? JSON.parse(text) : undefined
    const errBody = (json as { error?: string; code?: string } | undefined) ?? {}
    const err: ErrorResponse = {
      error: errBody.error ?? res.statusText,
      code: errBody.code,
      details: json,
    }
    throw new ApiError(err.error, res.status, err)
  }

  const empty = ['204', '205'].includes(res.status.toString()) || !res.headers.get('content-length')
  if (empty) return undefined as T
  return (await res.json()) as T
}

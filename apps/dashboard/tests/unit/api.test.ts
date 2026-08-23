import { describe, it, expect, vi, afterEach } from 'vitest'
import { request, ApiError } from '@/api/client'

function mockResponse(body: string | object, status = 200) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: { get: () => text.length.toString() },
    json: () => Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body),
    text: () => Promise.resolve(text),
  } as any
}

describe('request()', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('calls fetch with query params serialized', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse({ data: 'ok' }))

    await request<{ data: string }>('/test', { query: { q: 'hi', n: 3, skip: undefined, nullVal: null } })

    expect(global.fetch).toHaveBeenCalledWith('/test?q=hi&n=3', expect.objectContaining({ method: 'GET' }))
  })

  it('throws ApiError with status for non-2xx responses', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse({ error: 'server boom', code: 'E_SERVER' }, 500))

    await expect(request('/boom')).rejects.toThrow(ApiError)
    await expect(request('/boom')).rejects.toThrow('server boom')
  })

  it('serializes the body for POST', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse({ id: 1 }))

    await request('/runs', { method: 'POST', body: { agentFile: 'x.agent' } })

    const [, init] = (global.fetch as any).mock.calls[0]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ agentFile: 'x.agent' })
  })

  it('returns undefined for 204 No Content', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockResponse('', 204))

    const res = await request('/delete/:id')
    expect(res).toBeUndefined()
  })
})

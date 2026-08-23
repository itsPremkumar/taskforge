import { useEffect, useState } from 'react'

export interface UseApiState<T> {
  data: T | null
  loading: boolean
  error: Error | null
}

/**
 * Generic data-fetching hook. Pass it an async function (typically an API
 * module call) and it tracks loading/error/data for you.
 *
 * The `loading` flag is initialized to `true` by default so the first render
 * already reports a loading state. This avoids a throwaway false→true loading
 * transition inside `useEffect`, which under React 19 + testing-library can
 * surface as a "Rendered fewer hooks than expected" error on the re-render.
 */
export function useApi<T>(
  fn: () => Promise<T>,
  deps: unknown[] = [],
  { initialValue }: { initialValue?: T } = {},
): UseApiState<T> {
  const [data, setData] = useState<T | null>(initialValue ?? null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    let cancelled = false
    setError(null)
    fn()
      .then((res) => {
        if (!cancelled) {
          setData(res)
          setLoading(false)
        }
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setError(e)
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error }
}

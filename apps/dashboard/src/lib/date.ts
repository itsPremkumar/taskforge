/**
 * date.ts — tiny, dependency-free date helpers used across the dashboard.
 */
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function formatDistanceToNow(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = Date.now() - then
  const abs = Math.abs(diff)

  if (abs < MINUTE) return diff < 0 ? 'in a few seconds' : 'just now'
  if (abs < HOUR) {
    const m = Math.round(abs / MINUTE)
    return diff < 0 ? `in ${m} min` : `${m} min${m === 1 ? '' : 's'} ago`
  }
  if (abs < DAY) {
    const h = Math.round(abs / HOUR)
    return diff < 0 ? `in ${h} hr` : `${h} hr${h === 1 ? '' : 's'} ago`
  }
  const d = Math.round(abs / DAY)
  return diff < 0 ? `in ${d} day` : `${d} day${d === 1 ? '' : 's'} ago`
}

export function formatDuration(ms?: number): string {
  if (ms == null) return '—'
  if (ms < SECOND) return `${ms}ms`
  if (ms < MINUTE) return `${(ms / SECOND).toFixed(1)}s`
  const s = Math.round(ms / SECOND)
  const m = Math.floor(s / 60)
  const rs = s % 60
  return `${m}m ${rs}s`
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

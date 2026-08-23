import { Badge } from './ui'
import type { RunStatus } from '../api'

const STATUS_LABELS: Record<RunStatus, string> = {
  pending: 'Pending',
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

const STATUS_VARIANT: Record<RunStatus, 'default' | 'success' | 'warning' | 'error' | 'info'> =
  {
    pending: 'info',
    running: 'warning',
    succeeded: 'success',
    failed: 'error',
    cancelled: 'default',
  }

export { STATUS_LABELS, STATUS_VARIANT }

export function RunStatusBadge({ status }: { status: RunStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABELS[status]}</Badge>
}

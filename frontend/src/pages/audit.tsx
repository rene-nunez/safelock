import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronDown, ChevronRight, Search } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EventTime } from '@/components/ui/event-time'
import { InlineNotice } from '@/components/ui/inline-notice'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { TableSkeleton } from '@/components/ui/skeleton'
import {
  ApiError,
  isBackendUnavailable,
  listAuditLogs,
  type AuditLog,
} from '@/lib/api'

type AuditChange = {
  key: string
  before: unknown
  after: unknown
}

type AuditDiff = {
  label: 'Added' | 'Removed' | 'Updated'
  changes: AuditChange[]
}

function displayValue(value: unknown): string {
  if (value === null) return 'null'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function diffAuditEntry(entry: AuditLog): AuditDiff {
  const { before, after } = entry

  if (before === null) {
    return {
      label: 'Added',
      changes: Object.entries(after ?? {}).map(([key, value]) => ({
        key,
        before: null,
        after: value,
      })),
    }
  }

  if (after === null) {
    return {
      label: 'Removed',
      changes: Object.entries(before).map(([key, value]) => ({
        key,
        before: value,
        after: null,
      })),
    }
  }

  const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }))

  return { label: 'Updated', changes }
}

function errorMessage(error: unknown): string | null {
  if (isBackendUnavailable(error)) return null
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong. Try again.'
}

export function AuditPage() {
  const [limit, setLimit] = useState(50)
  const [offset, setOffset] = useState(0)
  const [action, setAction] = useState('')
  const [draftAction, setDraftAction] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const auditQuery = useQuery({
    queryKey: ['audit-logs', { limit, offset, action }],
    queryFn: () => listAuditLogs({ limit, offset, action }),
  })

  const total = auditQuery.data?.total ?? 0
  const items = auditQuery.data?.items ?? []
  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))

  function applyFilter() {
    setOffset(0)
    setAction(draftAction.trim())
    setExpandedId(null)
  }

  return (
    <Card>
      <CardContent className="flex flex-col">
        <div className="flex items-baseline gap-2 pb-3">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          <span className="text-xs text-muted-foreground">entries</span>
        </div>

        <form
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            applyFilter()
          }}
        >
          <div className="grid gap-2 sm:w-56">
            <Label htmlFor="audit-action">Action</Label>
            <Input
              id="audit-action"
              placeholder="device.create"
              value={draftAction}
              onChange={(event) => setDraftAction(event.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-2 sm:contents">
            <Button type="submit" variant="outline">
              <Search className="size-4" />
              Filter
            </Button>
            {action ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraftAction('')
                  setAction('')
                  setOffset(0)
                  setExpandedId(null)
                }}
              >
                Clear
              </Button>
            ) : null}
            <div className="grid w-24 shrink-0 gap-2 sm:ml-auto sm:w-28">
              <Label htmlFor="audit-limit">Per page</Label>
              <Select
                id="audit-limit"
                value={limit}
                onChange={(event) => {
                  setLimit(Number(event.target.value))
                  setOffset(0)
                }}
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </Select>
            </div>
          </div>
        </form>

        {auditQuery.isPending ? (
          <TableSkeleton columns={6} />
        ) : auditQuery.isError && auditQuery.data === undefined ? (
          <InlineNotice
            message={errorMessage(auditQuery.error)}
            className="my-4"
          />
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No audit entries match this filter.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-y border-border text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-3 py-2 font-medium">Target</th>
                  <th className="px-3 py-2 font-medium">IP</th>
                  <th className="py-2 pl-3 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => {
                  const open = expandedId === entry.id
                  const diff = open ? diffAuditEntry(entry) : null

                  return (
                    <Fragment key={entry.id}>
                      <tr className="border-b border-border/60 last:border-0">
                        <td className="py-3 pr-3 whitespace-nowrap text-muted-foreground">
                          <EventTime value={entry.ts} />
                        </td>
                        <td className="px-3 py-3 font-mono text-xs">
                          {entry.actor_id ? `${entry.actor_id.slice(-8)}` : 'CLI'}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant="secondary">{entry.action}</Badge>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs">
                          {entry.target}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground">
                          {entry.ip ?? '—'}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`audit-detail-${entry.id}`}
                            onClick={() => setExpandedId(open ? null : entry.id)}
                            className="inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60"
                          >
                            {open ? 'Hide' : 'View'}
                            {open ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {open && diff ? (
                        <tr
                          id={`audit-detail-${entry.id}`}
                          className="border-b border-border/60 bg-secondary/10 last:border-0"
                        >
                          <td colSpan={6} className="px-3 py-3">
                            <div className="flex flex-col gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-muted-foreground">
                                  Changes
                                </span>
                                <Badge variant="muted">{diff.label}</Badge>
                              </div>
                              {diff.changes.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                  No field changes recorded.
                                </p>
                              ) : (
                                <dl className="grid gap-2 sm:grid-cols-2">
                                  {diff.changes.map((change) => (
                                    <div
                                      key={change.key}
                                      className="rounded-lg border border-border bg-background/40 px-3 py-2"
                                    >
                                      <dt className="text-xs font-medium">
                                        {change.key}
                                      </dt>
                                      <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px]">
                                        {diff.label === 'Updated' ? (
                                          <>
                                            <span className="text-muted-foreground line-through">
                                              {displayValue(change.before)}
                                            </span>
                                            <ArrowRight className="size-3 text-muted-foreground" />
                                            <span>{displayValue(change.after)}</span>
                                          </>
                                        ) : diff.label === 'Added' ? (
                                          <span className="text-success">
                                            + {displayValue(change.after)}
                                          </span>
                                        ) : (
                                          <span className="text-destructive">
                                            − {displayValue(change.before)}
                                          </span>
                                        )}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
          <span className="tabular-nums text-muted-foreground">
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offset + limit >= total}
              onClick={() => setOffset(offset + limit)}
            >
              Next
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

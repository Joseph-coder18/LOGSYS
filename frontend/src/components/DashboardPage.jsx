import { useEffect, useMemo, useState } from 'react'
import { IconArrowUpRight, IconPlus, IconRefresh, IconSearch, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getDashboard } from '@/services/api'

const decisionBadge = {
  supported: {
    label: 'Supported',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  },
  insufficient_evidence: {
    label: 'Insufficient',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
  ambiguous: {
    label: 'Ambiguous',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
}

export default function DashboardPage({ sidebarCollapsed = false, onOpenSession, onNewIncident, onDeleteSession }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await getDashboard()
      setData(res)
    } catch {
      setError('Could not load dashboard metrics. Check backend connection.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const filteredIncidents = useMemo(() => {
    const list = data?.incidents || []
    const q = query.trim().toLowerCase()
    return list.filter((item) => {
      if (filter === 'unverified' && item.decision) return false
      if (filter !== 'all' && filter !== 'unverified' && item.decision !== filter) return false
      if (!q) return true
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.suspected_origin || '').toLowerCase().includes(q)
      )
    })
  }, [data, filter, query])

  const avgConfPct = Math.round((data?.avg_confidence_score || 0) * 100)
  const verifiedRate = data?.total_incidents
    ? Math.round((data.supported_count / data.total_incidents) * 100)
    : 0
  const openCount = (data?.insufficient_count || 0) + (data?.unverified_count || 0)

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className={sidebarCollapsed ? 'pl-10' : ''}>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Incident Dashboard
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Cross-incident verification status, root-cause origins, and confidence metrics.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-8 gap-1.5 text-xs">
              <IconRefresh className="size-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={onNewIncident} className="h-8 gap-1.5 text-xs">
              <IconPlus className="size-3.5" /> New Incident
            </Button>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}

        {loading && !data ? (
          <Skeleton className="h-24 w-full rounded-xl" />
        ) : (
          <div className="space-y-6">
            {/* Unified 4-Column KPI Strip */}
            <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Total Incidents</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                  {data?.total_incidents || 0}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">Tracked sessions</div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Supported Root Causes</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-emerald-500">
                  {data?.supported_count || 0}
                </div>
                <div className="tabular-nums mt-1 text-[11px] text-muted-foreground">{verifiedRate}% verified rate</div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Average Confidence</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                  {avgConfPct}%
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">Across verified cases</div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Needs Verification</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-amber-500">
                  {openCount}
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">Insufficient or unverified</div>
              </div>
            </div>

            {/* Top Origin Services */}
            {data?.top_origins?.length > 0 && (
              <Card className="space-y-3 p-4 shadow-[var(--surface-shadow)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Frequent Root-Cause Origins
                  </h2>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Top {data.top_origins.length} services
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {data.top_origins.map((item) => {
                    const pct = data.total_incidents ? Math.round((item.count / data.total_incidents) * 100) : 0
                    return (
                      <div key={item.service} className="space-y-2 rounded-lg border border-border bg-[var(--bg-canvas)] p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-medium text-foreground">{item.service}</span>
                          <span className="tabular-nums font-mono text-[11px] text-muted-foreground">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            )}

            {/* Incident Matrix Table */}
            <Card className="overflow-hidden shadow-[var(--surface-shadow)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    All Incidents
                  </h2>
                  <span className="tabular-nums rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {filteredIncidents.length}
                  </span>
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <div className="relative w-full sm:w-52">
                    <IconSearch className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter incidents or origin…"
                      className="h-7 w-full rounded-lg border border-border bg-[var(--bg-canvas)] pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </div>
                  <div className="inline-flex rounded-lg border border-border bg-[var(--bg-canvas)] p-0.5">
                    {[
                      ['all', 'All'],
                      ['supported', 'Supported'],
                      ['insufficient_evidence', 'Insufficient'],
                      ['unverified', 'Unverified'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFilter(key)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          filter === key
                            ? 'bg-[var(--bg-muted)] text-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredIncidents.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted-foreground">
                  No incidents match this filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] font-medium text-muted-foreground">
                        <th className="px-4 py-2.5 font-medium">Incident</th>
                        <th className="px-4 py-2.5 font-medium">Verdict</th>
                        <th className="px-4 py-2.5 font-medium">Confidence</th>
                        <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Files</th>
                        <th className="hidden px-4 py-2.5 font-medium md:table-cell">Created</th>
                        <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredIncidents.map((item) => {
                        const badge = item.decision ? decisionBadge[item.decision] : null
                        const conf = Number.isFinite(item.confidence_score) && item.confidence_score > 0
                          ? `${Math.round(item.confidence_score * 100)}%`
                          : '—'
                        return (
                          <tr
                            key={item.id}
                            className="group transition-colors hover:bg-[var(--bg-elevated)]/60"
                          >
                            <td className="px-4 py-2.5 font-medium">
                              <button
                                type="button"
                                onClick={() => onOpenSession(item.id)}
                                className="text-left text-foreground hover:underline"
                              >
                                {item.name}
                              </button>
                              {item.suspected_origin && (
                                <span className="ml-2 rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] font-normal text-muted-foreground">
                                  {item.suspected_origin}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              {badge ? (
                                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.pill}`}>
                                  {badge.label}
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md border border-border bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                  Unverified
                                </span>
                              )}
                            </td>
                            <td className="tabular-nums px-4 py-2.5 font-mono text-muted-foreground">{conf}</td>
                            <td className="tabular-nums hidden px-4 py-2.5 font-mono text-muted-foreground sm:table-cell">{item.file_count}</td>
                            <td className="tabular-nums hidden px-4 py-2.5 font-mono text-muted-foreground md:table-cell">
                              {(item.created_at || '').slice(0, 10)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => onOpenSession(item.id)}
                                  className="h-7 gap-1 px-2 text-xs"
                                >
                                  Open <IconArrowUpRight className="size-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => onDeleteSession(item)}
                                  aria-label={`Delete ${item.name}`}
                                  className="size-7 text-muted-foreground hover:text-destructive"
                                >
                                  <IconTrash className="size-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}

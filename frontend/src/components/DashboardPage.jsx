import { useEffect, useMemo, useState } from 'react'
import { Badge as ChakraBadge, Progress, SimpleGrid, Stat, Table } from '@chakra-ui/react'
import { IconArrowUpRight, IconPlus, IconRefresh, IconShieldCheck, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getDashboard } from '@/services/api'
import BlurText from './BlurText'
import CountUp from './CountUp'
import FadeContent from './FadeContent'
import SpotlightCard from './SpotlightCard'

const decisionBadge = {
  supported: { label: 'Supported', colorPalette: 'green' },
  insufficient_evidence: { label: 'Insufficient', colorPalette: 'orange' },
  ambiguous: { label: 'Ambiguous', colorPalette: 'yellow' },
}

export default function DashboardPage({ theme = 'dark', onOpenSession, onNewIncident, onDeleteSession }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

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
    if (filter === 'all') return list
    if (filter === 'unverified') return list.filter((i) => !i.decision)
    return list.filter((i) => i.decision === filter)
  }, [data, filter])

  const avgConfPct = Math.round((data?.avg_confidence_score || 0) * 100)
  const verifiedRate = data?.total_incidents
    ? Math.round((data.supported_count / data.total_incidents) * 100)
    : 0

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="Incident Dashboard"
              trigger="load"
              delay={60}
              className="text-2xl font-semibold tracking-tight"
            />
            <p className="mt-1 text-sm text-muted-foreground">
              Cross-incident verification status, root-cause origins, and confidence metrics.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-1.5 text-xs">
              <IconRefresh className="size-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={onNewIncident} className="gap-1.5 text-xs">
              <IconPlus className="size-3.5" /> New Incident
            </Button>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}

        {loading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}
          </div>
        ) : (
          <FadeContent trigger="mount" duration={0.35} y={8}>
            <div className="space-y-6">
              {/* 4 KPI SpotlightCards */}
              <SimpleGrid columns={{ base: 1, sm: 2, lg: 4 }} gap={4}>
                <SpotlightCard theme={theme} spotlightColor="rgba(56, 189, 248, 0.2)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Total Incidents</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold">
                      <CountUp from={0} to={data?.total_incidents || 0} duration={0.6} trigger="load" />
                    </Stat.ValueText>
                  </Stat.Root>
                </SpotlightCard>

                <SpotlightCard theme={theme} spotlightColor="rgba(16, 185, 129, 0.2)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Supported Root Causes</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-emerald-400">
                      <CountUp from={0} to={data?.supported_count || 0} duration={0.6} trigger="load" />
                    </Stat.ValueText>
                    <Stat.HelpText className="text-[11px] text-muted-foreground">{verifiedRate}% verified rate</Stat.HelpText>
                  </Stat.Root>
                </SpotlightCard>

                <SpotlightCard theme={theme} spotlightColor="rgba(16, 185, 129, 0.2)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Average Confidence</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-sky-400">
                      <CountUp from={0} to={avgConfPct} duration={0.6} trigger="load" suffix="%" />
                    </Stat.ValueText>
                  </Stat.Root>
                </SpotlightCard>

                <SpotlightCard theme={theme} spotlightColor="rgba(245, 158, 11, 0.2)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Insufficient / Unverified</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-amber-400">
                      <CountUp from={0} to={(data?.insufficient_count || 0) + (data?.unverified_count || 0)} duration={0.6} trigger="load" />
                    </Stat.ValueText>
                  </Stat.Root>
                </SpotlightCard>
              </SimpleGrid>

              {/* Top Origin Services */}
              {data?.top_origins?.length > 0 && (
                <Card className="space-y-3 p-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <IconShieldCheck className="size-4 text-emerald-400" />
                    Most Frequent Root-Cause Origins
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {data.top_origins.map((item) => {
                      const pct = data.total_incidents ? Math.round((item.count / data.total_incidents) * 100) : 0
                      return (
                        <div key={item.service} className="space-y-1.5 rounded-xl border border-border bg-[var(--bg-canvas)] p-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-medium">{item.service}</span>
                            <span className="text-muted-foreground">{item.count} incident{item.count > 1 ? 's' : ''}</span>
                          </div>
                          <Progress.Root value={pct} size="xs" colorPalette="green">
                            <Progress.Track><Progress.Range /></Progress.Track>
                          </Progress.Root>
                        </div>
                      )
                    })}
                  </div>
                </Card>
              )}

              {/* Incident Matrix Table */}
              <Card className="overflow-hidden p-4">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">All Incidents ({filteredIncidents.length})</h2>
                  <div className="flex flex-wrap gap-1">
                    {[
                      ['all', 'All'],
                      ['supported', 'Supported'],
                      ['insufficient_evidence', 'Insufficient'],
                      ['unverified', 'Unverified'],
                    ].map(([key, label]) => (
                      <Button
                        key={key}
                        size="sm"
                        variant={filter === key ? 'default' : 'ghost'}
                        onClick={() => setFilter(key)}
                        className="h-7 rounded-lg px-2.5 text-xs"
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>

                {filteredIncidents.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">No incidents match this filter.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table.Root size="sm" variant="line" bg="transparent" color="var(--fg-primary)">
                      <Table.Header bg="transparent">
                        <Table.Row bg="transparent" borderColor="var(--border-subtle)">
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)">Incident</Table.ColumnHeader>
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)">Verdict</Table.ColumnHeader>
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)">Confidence</Table.ColumnHeader>
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)">Files</Table.ColumnHeader>
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)">Created</Table.ColumnHeader>
                          <Table.ColumnHeader bg="transparent" color="var(--fg-muted)" borderColor="var(--border-subtle)" textAlign="end">Actions</Table.ColumnHeader>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body bg="transparent">
                        {filteredIncidents.map((item) => {
                          const badge = item.decision ? decisionBadge[item.decision] : null
                          const conf = Number.isFinite(item.confidence_score) && item.confidence_score > 0
                            ? `${Math.round(item.confidence_score * 100)}%`
                            : '—'
                          return (
                            <Table.Row key={item.id} bg="transparent" borderColor="var(--border-subtle)" _hover={{ bg: 'var(--bg-elevated)' }}>
                              <Table.Cell borderColor="var(--border-subtle)" className="font-medium">
                                <button
                                  type="button"
                                  onClick={() => onOpenSession(item.id)}
                                  className="text-left hover:text-sky-400 hover:underline"
                                >
                                  {item.name}
                                </button>
                                {item.suspected_origin && (
                                  <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                                    ({item.suspected_origin})
                                  </span>
                                )}
                              </Table.Cell>
                              <Table.Cell borderColor="var(--border-subtle)">
                                {badge ? (
                                  <ChakraBadge size="sm" colorPalette={badge.colorPalette}>{badge.label}</ChakraBadge>
                                ) : (
                                  <ChakraBadge size="sm" colorPalette="gray">Unverified</ChakraBadge>
                                )}
                              </Table.Cell>
                              <Table.Cell borderColor="var(--border-subtle)" className="font-mono text-xs">{conf}</Table.Cell>
                              <Table.Cell borderColor="var(--border-subtle)" className="font-mono text-xs">{item.file_count}</Table.Cell>
                              <Table.Cell borderColor="var(--border-subtle)" className="font-mono text-xs text-muted-foreground">
                                {(item.created_at || '').slice(0, 10)}
                              </Table.Cell>
                              <Table.Cell borderColor="var(--border-subtle)" textAlign="end">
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
                              </Table.Cell>
                            </Table.Row>
                          )
                        })}
                      </Table.Body>
                    </Table.Root>
                  </div>
                )}
              </Card>
            </div>
          </FadeContent>
        )}
      </div>
    </div>
  )
}


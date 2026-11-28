import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Badge as ChakraBadge,
  DataList,
  EmptyState,
  Progress,
  SimpleGrid,
  Stat,
} from '@chakra-ui/react'
import {
  IconArrowLeft,
  IconChartLine,
  IconClock,
  IconFileText,
  IconGitFork,
  IconLayoutSidebarRightCollapse,
  IconLayoutSidebarRightExpand,
  IconListCheck,
  IconNetwork,
  IconShieldCheck,
  IconTool,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, Skeleton } from '@/components/ui/surfaces'
import { suggestRemediation } from '@/services/api'
import AnimatedContent from './AnimatedContent'
import CountUp from './CountUp'
import FadeContent from './FadeContent'
import HypothesisList from './HypothesisList'
import InvestigationTrace from './InvestigationTrace'
import MetricSparklines from './MetricSparklines'
import TelemetryTimeline from './TelemetryTimeline'
import TimelineFilters from './TimelineFilters'

const InvestigationGraph = lazy(() => import('./InvestigationGraph'))

function SidebarEmpty({ icon: Icon, title, description, action }) {
  return (
    <EmptyState.Root size="sm" className="rounded-xl border border-dashed border-border bg-[var(--bg-surface)] py-6">
      <EmptyState.Content>
        <EmptyState.Indicator className="text-muted-foreground">
          <Icon className="size-6" stroke={1.5} />
        </EmptyState.Indicator>
        <div className="space-y-1 text-center">
          <EmptyState.Title className="text-xs font-semibold text-foreground">{title}</EmptyState.Title>
          <EmptyState.Description className="text-[11px] text-muted-foreground">{description}</EmptyState.Description>
        </div>
        {action}
      </EmptyState.Content>
    </EmptyState.Root>
  )
}

function TelemetryKpiStrip({ overview, filesCount }) {
  const counts = overview?.counts || {}
  const stats = [
    { label: 'Events', value: counts.all ?? filesCount, accent: 'text-foreground' },
    { label: 'Anomalies', value: counts.anomalies ?? 0, accent: 'text-amber-400' },
    { label: 'Errors', value: counts.errors ?? 0, accent: 'text-rose-400' },
    { label: 'Services', value: overview?.services?.length ?? 0, accent: 'text-sky-400' },
  ]
  return (
    <SimpleGrid columns={4} gap={2} className="mb-3">
      {stats.map((item) => (
        <Stat.Root
          key={item.label}
          className="rounded-lg border border-border bg-[var(--bg-surface)] px-2.5 py-2"
        >
          <Stat.Label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {item.label}
          </Stat.Label>
          <Stat.ValueText className={`mt-0.5 font-mono text-base font-semibold ${item.accent}`}>
            {item.value}
          </Stat.ValueText>
        </Stat.Root>
      ))}
    </SimpleGrid>
  )
}

export function InspectorPanel({
  activeTab,
  onTabChange,
  onClose,
  incident,
  session,
}) {
  const [remediation, setRemediation] = useState(null)
  const [remediating, setRemediating] = useState(false)

  useEffect(() => {
    setRemediation(null)
  }, [incident.id])
  const {
    sourceSheet,
    setSourceSheet,
    openCitation,
    graph,
    overview,
    timeline,
    timelineFilter,
    setTimelineFilter,
    loadTimeline,
    result,
    causalCandidates,
    files,
    sample,
  } = session

  async function runRemediation(service) {
    if (sample || !service) return
    setRemediating(true)
    try {
      const data = await suggestRemediation(incident.id, service)
      setRemediation(data)
    } catch {
      setRemediation(null)
    } finally {
      setRemediating(false)
    }
  }

  const evidenceCount = result?.evidence?.length || 0
  const checksCount = result?.hypotheses?.length || 0
  const rankingCount = causalCandidates.length

  return (
    <div>
      <TelemetryKpiStrip overview={overview} filesCount={files.length} />

      <Tabs value={activeTab} onValueChange={onTabChange}>
        <TabsList className="mb-3">
          <TabsTrigger value="source">
            <IconFileText stroke={1.75} />
            <span>Sources</span>
            {evidenceCount > 0 && <span className="font-mono text-[10px] opacity-70">{evidenceCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="graph">
            <IconGitFork stroke={1.75} />
            <span>Graph</span>
          </TabsTrigger>
          <TabsTrigger value="metrics">
            <IconChartLine stroke={1.75} />
            <span>Metrics</span>
          </TabsTrigger>
          <TabsTrigger value="timeline">
            <IconClock stroke={1.75} />
            <span>Timeline</span>
          </TabsTrigger>
          <TabsTrigger value="hypotheses">
            <IconShieldCheck stroke={1.75} />
            <span>Checks</span>
            {checksCount > 0 && <span className="font-mono text-[10px] opacity-70">{checksCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="causal">
            <IconNetwork stroke={1.75} />
            <span>Ranking</span>
            {rankingCount > 0 && <span className="font-mono text-[10px] opacity-70">{rankingCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="trace">
            <IconListCheck stroke={1.75} />
            <span>Trace</span>
          </TabsTrigger>
        </TabsList>

        {/* Sources & Evidence Tab */}
        <TabsContent value="source" className="space-y-4">
          {sourceSheet.loading && <Skeleton className="h-32 w-full" />}
          {sourceSheet.error && <p className="text-xs text-rose-400">{sourceSheet.error}</p>}
          {sourceSheet.observation && (
            <Card className="space-y-3 border-sky-500/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <ChakraBadge size="sm" colorPalette="blue">{sourceSheet.observation.modality}</ChakraBadge>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSourceSheet((prev) => ({ ...prev, observation: null, citation: null }))}
                  className="h-6 gap-1 px-2 text-[11px]"
                >
                  <IconArrowLeft className="size-3" /> All sources
                </Button>
              </div>
              <DataList.Root orientation="horizontal" size="sm" className="text-xs">
                <DataList.Item>
                  <DataList.ItemLabel className="text-muted-foreground">Service</DataList.ItemLabel>
                  <DataList.ItemValue className="font-mono">{sourceSheet.observation.service || 'unknown'}</DataList.ItemValue>
                </DataList.Item>
                <DataList.Item>
                  <DataList.ItemLabel className="text-muted-foreground">Source</DataList.ItemLabel>
                  <DataList.ItemValue className="font-mono">{sourceSheet.observation.source_file}</DataList.ItemValue>
                </DataList.Item>
                {sourceSheet.observation.timestamp && (
                  <DataList.Item>
                    <DataList.ItemLabel className="text-muted-foreground">Timestamp</DataList.ItemLabel>
                    <DataList.ItemValue className="font-mono">{sourceSheet.observation.timestamp}</DataList.ItemValue>
                  </DataList.Item>
                )}
              </DataList.Root>
              <p className="text-sm font-medium">{sourceSheet.observation.summary}</p>
              {sourceSheet.observation.excerpt && (
                <pre className="max-h-64 overflow-auto rounded-lg bg-[var(--bg-canvas)] p-2.5 font-mono text-xs leading-relaxed">
                  {sourceSheet.observation.excerpt}
                </pre>
              )}
            </Card>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Uploaded Files ({files.length})
            </h3>
            {files.length === 0 ? (
              <SidebarEmpty
                icon={IconFileText}
                title="No telemetry uploaded"
                description="Drop logs, JSON/CSV metrics, or screenshots into the chat to ingest sources."
              />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {files.map((file) => (
                  <span
                    key={file}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px]"
                  >
                    <IconFileText className="size-3 text-sky-400" />
                    {file}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Verified Evidence ({evidenceCount})
            </h3>
            {!evidenceCount ? (
              <SidebarEmpty
                icon={IconShieldCheck}
                title="No verified evidence yet"
                description="Run verification to link causal observations across modalities."
                action={
                  !sample && files.length > 0 && (
                    <Button size="sm" onClick={session.runVerification} disabled={session.verifying}>
                      {session.verifying ? 'Verifying…' : 'Run verification'}
                    </Button>
                  )
                }
              />
            ) : (
              <div className="space-y-2">
                {result.evidence.map((ev, idx) => (
                  <Card key={ev.observation_id || idx} className="space-y-1.5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <ChakraBadge size="sm" colorPalette="purple">{ev.type}</ChakraBadge>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {ev.source}{ev.source_position ? ` · #${ev.source_position}` : ''}
                      </span>
                    </div>
                    {ev.why && <p className="text-xs text-muted-foreground">{ev.why}</p>}
                    <pre className="whitespace-pre-wrap rounded bg-[var(--bg-canvas)] p-2 font-mono text-[11px]">
                      {ev.snippet}
                    </pre>
                    {ev.observation_id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[11px] text-sky-400"
                        onClick={() => openCitation({ observation_id: ev.observation_id, label: ev.source })}
                      >
                        Inspect full record
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* Interactive Knowledge Graph Tab */}
        <TabsContent value="graph">
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <InvestigationGraph
              graph={graph}
              sessionId={sample ? null : incident.id}
              evidenceRevision={result?.evidence_revision}
              suspectedOrigin={result?.suspected_origin}
              affectedServices={result?.affected_services}
              onObservation={(obsId) => {
                openCitation({ observation_id: obsId, label: 'Graph record' })
                onTabChange('source')
              }}
            />
          </Suspense>
        </TabsContent>

        {/* Metric Sparklines Tab */}
        <TabsContent value="metrics">
          <AnimatedContent trigger="mount" distance={16} duration={0.3}>
            <MetricSparklines observations={timeline.observations || []} />
          </AnimatedContent>
        </TabsContent>

        {/* Timeline Tab */}
        <TabsContent value="timeline" className="space-y-3">
          <TimelineFilters
            filters={timelineFilter}
            services={timeline.services || []}
            counts={timeline.counts || { all: 0, anomalies: 0, changes: 0, errors: 0 }}
            disabled={session.timelineLoading || sample}
            onChange={(next) => {
              setTimelineFilter(next)
              loadTimeline(next, 0, false)
            }}
          />
          {session.timelineError && (
            <p className="text-xs text-rose-400">{session.timelineError}</p>
          )}
          {timeline.observations?.length ? (
            <>
              <TelemetryTimeline observations={timeline.observations} />
              {timeline.next_offset !== null && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={session.timelineLoading}
                  onClick={() => loadTimeline(timelineFilter, timeline.next_offset, true)}
                  className="w-full text-xs"
                >
                  {session.timelineLoading ? 'Loading…' : 'Load more'}
                </Button>
              )}
            </>
          ) : (
            <SidebarEmpty
              icon={IconClock}
              title={session.timelineLoading ? 'Loading timeline…' : 'No timeline events'}
              description="Upload timestamped logs/metrics or adjust the filter above."
            />
          )}
        </TabsContent>

        {/* Hypotheses & 4-Point Verification Checks */}
        <TabsContent value="hypotheses" className="space-y-3">
          {checksCount ? (
            <HypothesisList
              hypotheses={result.hypotheses}
              onObservation={(obsId) => {
                openCitation({ observation_id: obsId, label: 'Check source' })
                onTabChange('source')
              }}
            />
          ) : (
            <SidebarEmpty
              icon={IconShieldCheck}
              title="No verification checks yet"
              description="Run verification to evaluate pool, CPU, memory, queue, and 5xx hypotheses."
              action={
                !sample && files.length > 0 && (
                  <Button size="sm" onClick={session.runVerification} disabled={session.verifying}>
                    {session.verifying ? 'Verifying…' : 'Run verification now'}
                  </Button>
                )
              }
            />
          )}
        </TabsContent>

        {/* Unsupervised Causal Ranking + Counterfactual Remediation */}
        <TabsContent value="causal" className="space-y-3">
          {rankingCount === 0 ? (
            <SidebarEmpty
              icon={IconNetwork}
              title="No causal candidates yet"
              description="Upload service telemetry to score candidate origins by temporal onset and graph topology."
            />
          ) : (
            causalCandidates.map((cand, index) => (
              <FadeContent key={cand.service} trigger="mount" duration={0.3} delay={index * 0.05} y={6}>
                <Card className="space-y-2.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{index + 1}</span>
                      <span className="text-sm font-semibold">{cand.service}</span>
                    </div>
                    <ChakraBadge size="sm" colorPalette={index === 0 ? 'green' : 'gray'}>
                      Score <CountUp key={cand.score} from={0} to={Math.round(cand.score * 100)} duration={0.6} trigger="load" suffix="%" />
                    </ChakraBadge>
                  </div>
                  <Progress.Root value={Math.round(cand.score * 100)} size="xs" colorPalette={index === 0 ? 'green' : 'blue'}>
                    <Progress.Track>
                      <Progress.Range />
                    </Progress.Track>
                  </Progress.Root>
                  <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>Temporal: {cand.temporal_score.toFixed(2)}</span>
                    <span>Upstream: {cand.upstream_score.toFixed(2)}</span>
                    <span>Modal: {cand.modal_score.toFixed(2)}</span>
                  </div>
                  {cand.downstream_affected?.length > 0 && (
                    <div className="text-xs text-muted-foreground">
                      Blast radius: <span className="text-foreground">{cand.downstream_affected.join(', ')}</span>
                    </div>
                  )}
                  {!sample && index === 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runRemediation(cand.service)}
                      disabled={remediating}
                      className="h-7 gap-1.5 text-xs"
                    >
                      <IconTool className="size-3" />
                      {remediating ? 'Simulating…' : 'Simulate counterfactual fix'}
                    </Button>
                  )}
                </Card>
              </FadeContent>
            ))
          )}

          {remediation && (
            <Card className="space-y-2.5 border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-emerald-400">
                  Simulated Remediation ({remediation.causal_node_id})
                </span>
                <ChakraBadge size="sm" colorPalette="green">
                  Symptoms: {remediation.symptom_before ?? 0} → {remediation.symptom_after ?? 0}
                </ChakraBadge>
              </div>
              {!remediation.actions?.length ? (
                <p className="text-muted-foreground">No simulated actions returned for this node.</p>
              ) : (
                <div className="space-y-2">
                  {remediation.actions.map((act, i) => (
                    <div key={act.id || i} className="space-y-1 rounded-md border border-border bg-[var(--bg-surface)] p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ChakraBadge size="sm" colorPalette="blue">{act.action_type}</ChakraBadge>
                        {act.reversible && <ChakraBadge size="sm" colorPalette="green">Reversible</ChakraBadge>}
                        <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                          {Math.round((act.confidence || 0) * 100)}% impact
                        </span>
                      </div>
                      <p className="font-medium text-foreground">{act.description}</p>
                      {act.expected_signal_change && (
                        <p className="text-[11px] text-emerald-400">Expected: {act.expected_signal_change}</p>
                      )}
                      {act.rollback_plan && (
                        <p className="text-[11px] text-muted-foreground">Rollback: {act.rollback_plan}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </TabsContent>

        {/* Agent Trace */}
        <TabsContent value="trace">
          {result?.agent_trace?.length ? (
            <InvestigationTrace
              trace={result.agent_trace}
              answerMode={result?.answer_mode}
              sample={sample}
              hasEvidence={Boolean(evidenceCount)}
              onNavigate={(tab) => {
                if (tab === 'chat') onClose?.()
                else onTabChange(tab === 'evidence' ? 'source' : tab)
              }}
            />
          ) : (
            <SidebarEmpty
              icon={IconListCheck}
              title="No agent trace yet"
              description="Run verification or ask a question to inspect retrieval and verification steps."
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function DockedInspector({
  activeTab,
  onTabChange,
  onUndock,
  onClose,
  incident,
  session,
}) {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem('logmind-inspector-width'))
    return Number.isFinite(saved) && saved >= 380 && saved <= 680 ? saved : 460
  })

  useEffect(() => {
    localStorage.setItem('logmind-inspector-width', String(width))
  }, [width])

  function startResize(event) {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    function onMove(moveEvent) {
      const next = Math.min(680, Math.max(380, startWidth + (startX - moveEvent.clientX)))
      setWidth(next)
    }
    function onUp() {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <aside
      style={{ width: `${width}px` }}
      className="relative hidden h-full shrink-0 flex-col border-l border-border bg-[var(--bg-sidebar)] lg:flex"
    >
      {/* Drag-resize handle on left edge */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize inspector"
        onMouseDown={startResize}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-sky-500/30"
      />
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">Canvas Inspector</h2>
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            {incident.name} · {session.files.length} files
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onUndock}
            title="Switch to overlay drawer"
            aria-label="Undock inspector"
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <IconLayoutSidebarRightCollapse className="size-4" stroke={1.75} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close inspector"
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <IconX className="size-4" stroke={1.75} />
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <InspectorPanel
          activeTab={activeTab}
          onTabChange={onTabChange}
          onClose={onClose}
          incident={incident}
          session={session}
        />
      </div>
    </aside>
  )
}

export default function InspectorDrawer({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  onDock,
  incident,
  session,
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Investigation Inspector"
        subtitle={`${incident.name} · ${session.files.length} files`}
      >
        <div className="mb-3 hidden justify-end lg:flex">
          <Button
            variant="ghost"
            size="sm"
            onClick={onDock}
            className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <IconLayoutSidebarRightExpand className="size-3.5" stroke={1.75} />
            Dock side-by-side
          </Button>
        </div>
        <InspectorPanel
          activeTab={activeTab}
          onTabChange={onTabChange}
          onClose={() => onOpenChange(false)}
          incident={incident}
          session={session}
        />
      </SheetContent>
    </Sheet>
  )
}

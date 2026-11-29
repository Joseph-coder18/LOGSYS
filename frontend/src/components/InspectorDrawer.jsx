import { lazy, Suspense, useEffect, useState } from 'react'
import {
  IconArrowLeft,
  IconChartLine,
  IconCheck,
  IconClock,
  IconCopy,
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
import HypothesisList from './HypothesisList'
import InvestigationTrace from './InvestigationTrace'
import MetricSparklines from './MetricSparklines'
import TelemetryTimeline from './TelemetryTimeline'
import TimelineFilters from './TimelineFilters'

const InvestigationGraph = lazy(() => import('./InvestigationGraph'))

function SidebarEmpty({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-[var(--bg-surface)] px-4 py-7 text-center">
      <Icon className="size-5 text-muted-foreground" stroke={1.5} />
      <div className="space-y-0.5">
        <div className="text-xs font-semibold text-foreground">{title}</div>
        <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  )
}

function TelemetryKpiStrip({ overview, filesCount }) {
  const counts = overview?.counts || {}
  const stats = [
    { label: 'Events', value: counts.all ?? filesCount, accent: 'text-foreground' },
    { label: 'Anomalies', value: counts.anomalies ?? 0, accent: 'text-amber-500' },
    { label: 'Errors', value: counts.errors ?? 0, accent: 'text-rose-500' },
    { label: 'Services', value: overview?.services?.length ?? 0, accent: 'text-sky-500' },
  ]
  return (
    <div className="mb-3 grid grid-cols-4 divide-x divide-border overflow-hidden rounded-lg border border-border bg-[var(--bg-surface)] shadow-[var(--surface-shadow)]">
      {stats.map((item) => (
        <div key={item.label} className="px-2.5 py-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {item.label}
          </div>
          <div className={`tabular-nums mt-0.5 font-mono text-sm font-semibold ${item.accent}`}>
            {item.value}
          </div>
        </div>
      ))}
    </div>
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
  const [copiedExcerpt, setCopiedExcerpt] = useState(false)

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

  async function copyExcerpt(text) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedExcerpt(true)
      setTimeout(() => setCopiedExcerpt(false), 1600)
    } catch {
      // ignore clipboard restrictions
    }
  }

  const evidenceCount = result?.evidence?.length || 0
  const checksCount = result?.hypotheses?.length || 0
  const rankingCount = causalCandidates.length

  return (
    <div className="min-w-0">
      <TelemetryKpiStrip overview={overview} filesCount={files.length} />

      <Tabs value={activeTab} onValueChange={onTabChange}>
        <TabsList className="mb-3">
          <TabsTrigger value="source">
            <IconFileText stroke={1.75} />
            <span>Sources</span>
            {evidenceCount > 0 && <span className="tabular-nums font-mono text-[10px] opacity-65">{evidenceCount}</span>}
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
            {checksCount > 0 && <span className="tabular-nums font-mono text-[10px] opacity-65">{checksCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="causal">
            <IconNetwork stroke={1.75} />
            <span>Ranking</span>
            {rankingCount > 0 && <span className="tabular-nums font-mono text-[10px] opacity-65">{rankingCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="trace">
            <IconListCheck stroke={1.75} />
            <span>Trace</span>
          </TabsTrigger>
        </TabsList>

        {/* Sources & Evidence Tab */}
        <TabsContent value="source" className="space-y-4">
          {sourceSheet.loading && <Skeleton className="h-32 w-full rounded-xl" />}
          {sourceSheet.error && <p className="text-xs text-rose-500">{sourceSheet.error}</p>}
          {sourceSheet.observation && (
            <Card className="space-y-3 border-sky-500/30 p-3.5 shadow-[var(--surface-shadow)]">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-sky-500">
                  {sourceSheet.observation.modality}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSourceSheet((prev) => ({ ...prev, observation: null, citation: null }))}
                  className="h-6 gap-1 px-2 text-[11px]"
                >
                  <IconArrowLeft className="size-3" /> All sources
                </Button>
              </div>
              <dl className="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1.5 text-xs">
                <dt className="text-muted-foreground">Service</dt>
                <dd className="min-w-0 truncate font-mono text-foreground">{sourceSheet.observation.service || 'unknown'}</dd>
                <dt className="text-muted-foreground">Source</dt>
                <dd className="min-w-0 break-all font-mono text-foreground">{sourceSheet.observation.source_file}</dd>
                {sourceSheet.observation.timestamp && (
                  <>
                    <dt className="text-muted-foreground">Timestamp</dt>
                    <dd className="tabular-nums min-w-0 truncate font-mono text-foreground">{sourceSheet.observation.timestamp}</dd>
                  </>
                )}
              </dl>
              <p className="text-xs font-medium leading-relaxed text-foreground">{sourceSheet.observation.summary}</p>
              {sourceSheet.observation.excerpt && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => copyExcerpt(sourceSheet.observation.excerpt)}
                    className="absolute top-2 right-2 inline-flex items-center gap-1 rounded border border-border bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    {copiedExcerpt ? <IconCheck className="size-3 text-emerald-500" /> : <IconCopy className="size-3" />}
                    {copiedExcerpt ? 'Copied' : 'Copy'}
                  </button>
                  <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-[var(--bg-canvas)] p-2.5 pr-16 font-mono text-[11px] leading-relaxed text-foreground">
                    {sourceSheet.observation.excerpt}
                  </pre>
                </div>
              )}
            </Card>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Uploaded Files
              </h3>
              <span className="tabular-nums font-mono text-[10px] text-muted-foreground">{files.length}</span>
            </div>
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
                    className="inline-flex max-w-full items-center gap-1.5 truncate rounded-md border border-border bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-foreground"
                  >
                    <IconFileText className="size-3 shrink-0 text-muted-foreground" />
                    <span className="truncate">{file}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Verified Evidence
              </h3>
              <span className="tabular-nums font-mono text-[10px] text-muted-foreground">{evidenceCount}</span>
            </div>
            {!evidenceCount ? (
              <SidebarEmpty
                icon={IconShieldCheck}
                title="No verified evidence yet"
                description="Run verification to link causal observations across modalities."
                action={
                  !sample && files.length > 0 && (
                    <Button size="sm" onClick={session.runVerification} disabled={session.verifying} className="h-7 text-xs">
                      {session.verifying ? 'Verifying…' : 'Run verification'}
                    </Button>
                  )
                }
              />
            ) : (
              <div className="space-y-2">
                {result.evidence.map((ev, idx) => (
                  <Card key={ev.observation_id || idx} className="space-y-1.5 p-3 shadow-[var(--surface-shadow)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-foreground">
                        {ev.type}
                      </span>
                      <span className="truncate font-mono text-[11px] text-muted-foreground">
                        {ev.source}{ev.source_position ? ` · #${ev.source_position}` : ''}
                      </span>
                    </div>
                    {ev.why && <p className="text-xs text-muted-foreground">{ev.why}</p>}
                    <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-[var(--bg-canvas)] p-2 font-mono text-[11px]">
                      {ev.snippet}
                    </pre>
                    {ev.observation_id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1.5 text-[11px] text-sky-500"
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
          <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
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
          <MetricSparklines observations={timeline.observations || []} />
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
            <p className="text-xs text-rose-500">{session.timelineError}</p>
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
                  <Button size="sm" onClick={session.runVerification} disabled={session.verifying} className="h-7 text-xs">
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
            causalCandidates.map((cand, index) => {
              const scorePct = Math.round((cand.score || 0) * 100)
              return (
                <Card key={cand.service} className="space-y-2.5 p-3.5 shadow-[var(--surface-shadow)]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="tabular-nums rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                        #{index + 1}
                      </span>
                      <span className="truncate font-mono text-xs font-semibold text-foreground">{cand.service}</span>
                    </div>
                    <span className={`tabular-nums shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                      index === 0
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                        : 'border-border bg-[var(--bg-canvas)] text-muted-foreground'
                    }`}>
                      {scorePct}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div
                      className={`h-full rounded-full ${index === 0 ? 'bg-emerald-500' : 'bg-sky-500'}`}
                      style={{ width: `${scorePct}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-[var(--bg-canvas)] text-center font-mono text-[10px]">
                    <div className="px-1.5 py-1">
                      <div className="text-muted-foreground">Temporal</div>
                      <div className="tabular-nums font-semibold text-foreground">{cand.temporal_score.toFixed(2)}</div>
                    </div>
                    <div className="px-1.5 py-1">
                      <div className="text-muted-foreground">Upstream</div>
                      <div className="tabular-nums font-semibold text-foreground">{cand.upstream_score.toFixed(2)}</div>
                    </div>
                    <div className="px-1.5 py-1">
                      <div className="text-muted-foreground">Modal</div>
                      <div className="tabular-nums font-semibold text-foreground">{cand.modal_score.toFixed(2)}</div>
                    </div>
                  </div>

                  {cand.downstream_affected?.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                      <span>Blast radius:</span>
                      {cand.downstream_affected.map((svc) => (
                        <span key={svc} className="rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                          {svc}
                        </span>
                      ))}
                    </div>
                  )}

                  {!sample && index === 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runRemediation(cand.service)}
                      disabled={remediating}
                      className="h-7 w-full gap-1.5 text-xs"
                    >
                      <IconTool className="size-3.5" />
                      {remediating ? 'Simulating…' : 'Simulate counterfactual fix'}
                    </Button>
                  )}
                </Card>
              )
            })
          )}

          {remediation && (
            <Card className="space-y-2.5 border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs shadow-[var(--surface-shadow)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-emerald-500">
                  Simulated Remediation ({remediation.causal_node_id})
                </span>
                <span className="tabular-nums rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-500">
                  Symptoms: {remediation.symptom_before ?? 0} → {remediation.symptom_after ?? 0}
                </span>
              </div>
              {!remediation.actions?.length ? (
                <p className="text-muted-foreground">No simulated actions returned for this node.</p>
              ) : (
                <div className="space-y-2">
                  {remediation.actions.map((act, i) => (
                    <div key={act.id || i} className="space-y-1 rounded-lg border border-border bg-[var(--bg-surface)] p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-500">
                          {act.action_type}
                        </span>
                        {act.reversible && (
                          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500">
                            Reversible
                          </span>
                        )}
                        <span className="tabular-nums ml-auto font-mono text-[10px] text-muted-foreground">
                          {Math.round((act.confidence || 0) * 100)}% impact
                        </span>
                      </div>
                      <p className="font-medium text-foreground">{act.description}</p>
                      {act.expected_signal_change && (
                        <p className="text-[11px] text-emerald-500">Expected: {act.expected_signal_change}</p>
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
    return Number.isFinite(saved) && saved >= 360 && saved <= 640 ? saved : 440
  })

  useEffect(() => {
    localStorage.setItem('logmind-inspector-width', String(width))
  }, [width])

  function startResize(event) {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    const maxAllowed = Math.min(640, Math.floor(window.innerWidth * 0.44))
    function onMove(moveEvent) {
      const next = Math.min(maxAllowed, Math.max(360, startWidth + (startX - moveEvent.clientX)))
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
      style={{ width: `${width}px`, maxWidth: '44vw' }}
      className="relative hidden h-full shrink-0 flex-col border-l border-border bg-[var(--bg-sidebar)] lg:flex"
    >
      {/* Drag-resize handle on left edge (double-click to reset) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize inspector"
        title="Drag to resize · Double-click to reset"
        onMouseDown={startResize}
        onDoubleClick={() => setWidth(440)}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-sky-500/30"
      />
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <div className="min-w-0">
          <h2 className="truncate text-[13px] font-semibold tracking-tight">Inspector</h2>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {incident.name} · {session.files.length} files
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onUndock}
            title="Switch to overlay drawer"
            aria-label="Undock inspector"
            className="size-7 text-muted-foreground hover:text-foreground"
          >
            <IconLayoutSidebarRightCollapse className="size-4" stroke={1.75} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close inspector"
            className="size-7 text-muted-foreground hover:text-foreground"
          >
            <IconX className="size-4" stroke={1.75} />
          </Button>
        </div>
      </div>
      <div className="subtle-scroll flex-1 overflow-x-hidden overflow-y-auto p-4">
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
        title="Inspector"
        subtitle={`${incident.name} · ${session.files.length} files`}
        headerActions={
          <Button
            variant="ghost"
            size="icon"
            onClick={onDock}
            title="Dock side-by-side"
            aria-label="Dock side-by-side"
            className="hidden size-7 text-muted-foreground hover:text-foreground lg:inline-flex"
          >
            <IconLayoutSidebarRightExpand className="size-4" stroke={1.75} />
          </Button>
        }
      >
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

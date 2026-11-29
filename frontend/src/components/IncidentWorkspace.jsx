import { useEffect, useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { Spinner } from '@chakra-ui/react'
import {
  IconActivity as Activity,
  IconAlertTriangle as AlertTriangle,
  IconArrowRight as ArrowRight,
  IconArrowUp as ArrowUp,
  IconCheck as Check,
  IconCopy as Copy,
  IconDownload as Download,
  IconGitFork as GitFork,
  IconLayoutColumns as LayoutColumns,
  IconPaperclip as Paperclip,
  IconSearch as Search,
  IconShieldExclamation as ShieldAlert,
  IconShieldCheck as ShieldCheck,
  IconTerminal2 as Terminal,
  IconUpload as Upload,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/surfaces'
import { useIncidentSession } from '@/hooks/useIncidentSession'
import { downloadPostmortem } from '@/lib/postmortem'
import { samplePrompts } from '@/sample-incident'
import InspectorDrawer, { DockedInspector } from './InspectorDrawer'
import RichMessageText from './RichMessageText'

const verdictStyles = {
  supported: {
    label: 'Supported',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  },
  ambiguous: {
    label: 'Ambiguous',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
  insufficient_evidence: {
    label: 'Insufficient evidence',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
}

const modeLabels = {
  extractive: 'Source-backed',
  generated: 'Model + Verified',
  local: 'Local Synthesis',
}

function AssistantMessage({ content, onOpenCitation }) {
  const [copied, setCopied] = useState(false)
  const claims = Array.isArray(content?.claims) && content.claims.length
    ? content.claims
    : content?.answer
      ? [{ text: content.answer, citations: [], audit_status: 'verified', audit_warnings: [] }]
      : []

  const allCitations = []
  const seenIds = new Set()
  for (const claim of claims) {
    for (const cit of claim.citations || []) {
      if (!seenIds.has(cit.observation_id)) {
        seenIds.add(cit.observation_id)
        allCitations.push(cit)
      }
    }
  }
  const indexById = new Map(allCitations.map((c, i) => [c.observation_id, i + 1]))

  const confPct = Number.isFinite(content?.confidence_score) && content.confidence_score > 0
    ? Math.round(content.confidence_score * 100)
    : null
  const auditScore = content?.audit_score
  const flaggedWarnings = claims.flatMap((c) => c.audit_warnings || [])

  async function handleCopy() {
    const text = claims.map((c) => c.text).join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="group flex gap-3.5 py-2">
      <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border border-border bg-[var(--bg-surface)] text-foreground">
        <Activity className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-2.5 text-[14px] leading-7 text-[var(--fg-primary)]">
          {claims.map((claim, idx) => {
            const citationsNode = (claim.citations || []).length > 0 ? (
              <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                {claim.citations.map((cit) => (
                  <button
                    key={cit.observation_id}
                    type="button"
                    onClick={() => onOpenCitation(cit)}
                    title={cit.label}
                    className="inline-flex h-5 items-center rounded border border-border bg-[var(--bg-surface)] px-1.5 font-mono text-[11px] font-medium text-sky-500 transition-colors hover:border-sky-500/50 hover:bg-sky-500/10"
                  >
                    [{indexById.get(cit.observation_id)}]
                  </button>
                ))}
              </span>
            ) : null
            return <RichMessageText key={idx} text={claim.text} citations={citationsNode} />
          })}
        </div>

        {flaggedWarnings.length > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
            <div className="mb-1 flex items-center gap-1.5 font-medium">
              <ShieldAlert className="size-3.5" />
              Claim Auditor flagged {flaggedWarnings.length} potential mismatch{flaggedWarnings.length > 1 ? 'es' : ''}:
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] opacity-90">
              {flaggedWarnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
          {confPct !== null && (
            <span className={`tabular-nums rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
              confPct >= 80
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : confPct >= 50
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
            }`}>
              {confPct}% confidence
            </span>
          )}
          {typeof auditScore === 'number' && (
            <span className={`tabular-nums inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
              auditScore === 1
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-500'
            }`}>
              {auditScore === 1 ? (
                <><ShieldCheck className="size-3" />Audit 100%</>
              ) : (
                <><ShieldAlert className="size-3" />Audit {Math.round(auditScore * 100)}%</>
              )}
            </span>
          )}
          {content?.answer_mode && (
            <span className="rounded-md border border-border bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]">
              {modeLabels[content.answer_mode] || content.answer_mode}
            </span>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground opacity-75 transition hover:bg-muted hover:text-foreground group-hover:opacity-100"
          >
            {copied ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function IncidentWorkspace({
  incident,
  connected,
  sidebarCollapsed,
  onSessionsChange,
  onOpenPalette,
  actionsRef,
}) {
  const session = useIncidentSession(incident, connected, onSessionsChange)
  const [draft, setDraft] = useState('')
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [inspectorTab, setInspectorTab] = useState('graph')
  const [inspectorDocked, setInspectorDocked] = useState(() => localStorage.getItem('logmind-split') === 'true')
  const fileInputRef = useRef(null)
  const bottomRef = useRef(null)

  useEffect(() => {
    localStorage.setItem('logmind-split', String(inspectorDocked))
  }, [inspectorDocked])

  if (actionsRef) {
    actionsRef.current = {
      openTab: (tab) => {
        setInspectorTab(tab)
        setInspectorOpen(true)
      },
      toggleSplit: () => {
        setInspectorDocked((d) => {
          const next = !d
          if (next) setInspectorOpen(true)
          return next
        })
      },
      verify: () => session.runVerification(),
      exportReport: () =>
        downloadPostmortem({
          incident,
          result: session.result,
          causalCandidates: session.causalCandidates,
          files: session.files,
        }),
      clearChat: () => session.resetChat(),
    }
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => {
      if (accepted.length) session.uploadFiles(accepted)
    },
    noClick: false,
    disabled: session.sample || session.uploading,
  })

  const {
    getRootProps: getGlobalDropProps,
    getInputProps: getGlobalInputProps,
    isDragActive: isGlobalDrag,
  } = useDropzone({
    onDrop: (accepted) => {
      if (accepted.length) session.uploadFiles(accepted)
    },
    noClick: true,
    noKeyboard: true,
    disabled: session.sample || session.uploading,
  })

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [session.messages.length, session.asking])

  function handleOpenCitation(cit) {
    session.openCitation(cit)
    setInspectorTab('source')
    setInspectorOpen(true)
  }

  function openInspector(tab) {
    setInspectorTab(tab)
    setInspectorOpen(true)
  }

  async function handleSubmit(event) {
    event?.preventDefault()
    if (!draft.trim() || session.asking) return
    const text = draft
    setDraft('')
    await session.sendQuestion(text)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSubmit()
    }
  }

  const verdict = session.result?.decision ? verdictStyles[session.result.decision] : null
  const confPct = Number.isFinite(session.result?.confidence_score) && session.result.confidence_score > 0
    ? Math.round(session.result.confidence_score * 100)
    : null

  return (
    <div {...getGlobalDropProps()} className="relative flex h-full min-h-0 flex-row">
      <div className="relative flex min-w-0 flex-1 flex-col">
      <input {...getGlobalInputProps()} />
      {isGlobalDrag && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-emerald-400 bg-[var(--bg-surface)] px-8 py-6 text-center shadow-2xl">
            <Upload className="size-7 text-emerald-400" />
            <p className="text-sm font-semibold text-foreground">Drop telemetry files anywhere</p>
            <p className="text-xs text-muted-foreground">Logs (.log, .txt), metrics (.json, .csv), or screenshots (.png, .jpg)</p>
          </div>
        </div>
      )}
      {/* Top Minimal Context Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-[var(--bg-canvas)]/95 px-4 backdrop-blur">
        <div className={`flex min-w-0 items-center gap-2.5 ${sidebarCollapsed ? 'pl-9' : ''}`}>
          <h1 className="truncate text-[13px] font-semibold tracking-tight">{incident.name}</h1>
          {verdict && (
            <div className="flex items-center gap-1.5">
              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${verdict.pill}`}>
                {verdict.label}
                {session.result?.suspected_origin ? ` · ${session.result.suspected_origin}` : ''}
              </span>
              {confPct !== null && (
                <span className="tabular-nums rounded-md border border-border bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                  {confPct}%
                </span>
              )}
            </div>
          )}
          {session.files.length > 0 && (
            <span className="tabular-nums hidden font-mono text-[11px] text-muted-foreground sm:inline">
              {session.files.length} file{session.files.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!session.sample && (
            <Button
              variant="ghost"
              size="sm"
              onClick={session.runVerification}
              disabled={session.verifying || session.files.length === 0}
              className="h-7 gap-1.5 text-xs"
            >
              {session.verifying ? <Spinner size="xs" /> : <ShieldCheck className="size-3.5 text-emerald-500" />}
              <span className="hidden sm:inline">{session.verifying ? 'Verifying…' : 'Verify'}</span>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              downloadPostmortem({
                incident,
                result: session.result,
                causalCandidates: session.causalCandidates,
                files: session.files,
              })
            }
            title="Export Markdown Postmortem"
            className="h-8 gap-1.5 text-xs"
          >
            <Download className="size-3.5" />
            <span className="hidden md:inline">Export</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenPalette}
            title="Command Palette (Ctrl+K)"
            className="hidden h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground sm:inline-flex"
          >
            <Search className="size-3.5" />
            <kbd className="rounded border border-border bg-[var(--bg-elevated)] px-1 py-0.5 font-mono text-[10px]">Ctrl K</kbd>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setInspectorDocked((d) => {
                const next = !d
                if (next) setInspectorOpen(true)
                return next
              })
            }}
            title="Toggle Split-Pane Canvas"
            className={`hidden h-8 gap-1.5 text-xs lg:inline-flex ${inspectorOpen && inspectorDocked ? 'bg-muted text-foreground' : ''}`}
          >
            <LayoutColumns className="size-3.5" />
            <span>Split</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openInspector('graph')}
            className="h-8 gap-1.5 border-border bg-[var(--bg-elevated)] text-xs"
          >
            <GitFork className="size-3.5" />
            <span>Inspect</span>
          </Button>
        </div>
      </header>

      {/* Scrollable Chat Stream */}
      <div className="flex-1 overflow-y-auto px-4">
        <div className="mx-auto flex w-full max-w-3xl flex-col py-6">
          {session.error && <Alert className="mb-4">{session.error}</Alert>}

          {session.uploadReport && (
            <div className="mb-4 rounded-xl border border-border bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-muted-foreground">
              Uploaded <strong className="text-foreground">{session.uploadReport.files_processed}</strong> file(s) ·{' '}
              {session.uploadReport.observations_added} observations ·{' '}
              {session.uploadReport.graph_nodes} graph nodes.
              {session.uploadReport.errors?.length > 0 && (
                <span className="ml-2 text-rose-400">{session.uploadReport.errors.join(' ')}</span>
              )}
            </div>
          )}

          {/* Empty State — Structured Incident Intake */}
          {session.messages.length === 0 ? (
            <div className="mx-auto flex w-full max-w-xl flex-col py-12">
              <div className="mb-6 flex items-start gap-3.5">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-[var(--bg-surface)] text-foreground shadow-[var(--surface-shadow)]">
                  <Terminal className="size-4" stroke={1.75} />
                </div>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    {session.sample ? 'Sample DB Pool Incident' : 'Investigate an Incident'}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {session.files.length === 0
                      ? 'Drop logs, JSON/CSV metrics, dependency manifests, or dashboard screenshots below to begin root cause analysis.'
                      : 'Telemetry indexed. Ask about root causes, timelines, service dependencies, or anomalous signals.'}
                  </p>
                </div>
              </div>

              {/* Inline Dropzone when no files yet */}
              {!session.sample && session.files.length === 0 && (
                <div
                  {...getRootProps()}
                  className={`w-full cursor-pointer rounded-xl border border-dashed p-7 text-center transition-colors ${
                    isDragActive
                      ? 'border-emerald-500/60 bg-emerald-500/5'
                      : 'border-border bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/50'
                  }`}
                >
                  <input {...getInputProps()} />
                  <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
                    {session.uploading ? <Spinner size="sm" /> : <Upload className="size-5 text-muted-foreground" />}
                    <span className="font-medium text-foreground">
                      {session.uploading ? 'Ingesting telemetry…' : 'Drop telemetry files here, or click to browse'}
                    </span>
                    <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                      {['.log', '.txt', '.json', '.csv', '.png', '.jpg'].map((ext) => (
                        <span
                          key={ext}
                          className="rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                        >
                          {ext}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Starter Prompt Grid */}
              {(session.files.length > 0 || session.sample) && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(session.sample
                    ? samplePrompts
                    : [
                        { topic: 'Root cause', label: 'What caused the latency spike?' },
                        { topic: 'Origin', label: 'Which service is the suspected origin?' },
                        { topic: 'Timeline', label: 'Show the chronological event sequence.' },
                        { topic: 'Verification', label: 'Are there any contradicting signals?' },
                      ]
                  ).slice(0, 4).map((prompt) => (
                    <button
                      key={prompt.label}
                      type="button"
                      onClick={() => session.sendQuestion(prompt.label)}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-[var(--bg-surface)] px-3.5 py-3 text-left shadow-[var(--surface-shadow)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/70"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                          {prompt.topic}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-foreground">{prompt.label}</div>
                      </div>
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {session.messages.map((turn, idx) => {
                if (turn.role === 'user') {
                  return (
                    <div key={idx} className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl bg-[var(--user-bubble)] px-4 py-2.5 text-[14px] leading-relaxed text-[var(--fg-primary)]">
                        {turn.content}
                      </div>
                    </div>
                  )
                }
                return (
                  <AssistantMessage
                    key={idx}
                    content={turn.content}
                    onOpenCitation={handleOpenCitation}
                  />
                )
              })}

              {!session.asking && session.messages[session.messages.length - 1]?.role === 'assistant' && (
                <div className="flex flex-wrap items-center gap-1.5 pl-0 pt-1 sm:pl-10">
                  {(session.result?.decision === 'supported'
                    ? [
                        { label: 'Which services were affected?', run: () => session.sendQuestion('Which services were affected?') },
                        { label: 'Draft an incident handoff', run: () => session.sendQuestion('Draft an incident handoff.') },
                        { label: 'Open Causal Ranking', run: () => openInspector('causal') },
                      ]
                    : [
                        { label: 'What telemetry is missing?', run: () => session.sendQuestion('What telemetry is missing to confirm the root cause?') },
                        { label: 'Inspect Hypothesis Checks', run: () => openInspector('hypotheses') },
                        { label: 'Open Causal Ranking', run: () => openInspector('causal') },
                      ]
                  ).map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={chip.run}
                      className="rounded-full border border-border bg-[var(--bg-surface)] px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}

              {session.asking && (
                <div className="flex items-center gap-3 py-2 text-xs text-muted-foreground">
                  <div className="grid size-7 place-items-center rounded-full border border-border bg-[var(--bg-elevated)]">
                    <Spinner size="xs" />
                  </div>
                  <span>Verifying observations &amp; synthesizing reply…</span>
                </div>
              )}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Missing Telemetry Guidance Banner */}
      {!session.sample && session.result?.decision === 'insufficient_evidence' && session.result?.next_check && (
        <div className="mx-auto mb-2 w-full max-w-3xl px-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-amber-400" />
              <span className="truncate">{session.result.next_check.instruction}</span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openInspector('hypotheses')}
              className="h-6 shrink-0 px-2 text-[11px] text-amber-200 hover:bg-amber-500/20"
            >
              Details
            </Button>
          </div>
        </div>
      )}

      {/* Bottom Composer */}
      <div className="shrink-0 px-4 pb-4 pt-1">
        <div className="mx-auto w-full max-w-3xl">
          <div className="rounded-xl border border-border bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] transition-colors focus-within:border-[var(--border-strong)]">
            <form onSubmit={handleSubmit} className="flex w-full items-end gap-2 px-2.5 py-2">
              {!session.sample && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const list = Array.from(e.target.files || [])
                      if (list.length) session.uploadFiles(list)
                      e.target.value = ''
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={session.uploading}
                    title="Attach telemetry files"
                    aria-label="Attach telemetry files"
                    className="size-8 shrink-0 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    {session.uploading ? <Spinner size="xs" /> : <Paperclip className="size-4" />}
                  </Button>
                </>
              )}

              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={session.sample ? 'Ask a question about the sample incident…' : 'Ask LogMind about root causes, timelines, or services…'}
                className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />

              <div className="ml-auto flex shrink-0 items-center gap-2">
                <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">Enter ↵</span>
                <Button
                  type="submit"
                  size="icon"
                  disabled={!draft.trim() || session.asking}
                  aria-label="Send message"
                  className="size-8 rounded-lg bg-foreground text-background hover:opacity-90 disabled:opacity-30"
                >
                  <ArrowUp className="size-4" />
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>

      </div>

      {/* Slide-over Overlay Drawer (when not docked side-by-side) */}
      {!(inspectorOpen && inspectorDocked) && (
        <InspectorDrawer
          open={inspectorOpen}
          onOpenChange={setInspectorOpen}
          activeTab={inspectorTab}
          onTabChange={setInspectorTab}
          onDock={() => setInspectorDocked(true)}
          incident={incident}
          session={session}
        />
      )}

      {/* Docked Side-by-Side Split-Pane Canvas (lg+) */}
      {inspectorOpen && inspectorDocked && (
        <DockedInspector
          activeTab={inspectorTab}
          onTabChange={setInspectorTab}
          onUndock={() => setInspectorDocked(false)}
          onClose={() => setInspectorOpen(false)}
          incident={incident}
          session={session}
        />
      )}
    </div>
  )
}


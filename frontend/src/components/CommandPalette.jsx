import { useEffect, useMemo, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import {
  IconChartBar,
  IconChartLine,
  IconClock,
  IconDownload,
  IconFileText,
  IconFlask,
  IconGitFork,
  IconLayoutColumns,
  IconLayoutDashboard,
  IconListCheck,
  IconMessage,
  IconMoon,
  IconNetwork,
  IconPlus,
  IconRotate,
  IconSearch,
  IconSettings,
  IconShieldCheck,
  IconSun,
} from '@tabler/icons-react'
import AnimatedContent from './AnimatedContent'

export default function CommandPalette({
  open,
  onOpenChange,
  sessions = [],
  sampleId,
  theme,
  onSelectSession,
  onNewIncident,
  onToggleTheme,
  onOpenInspectorTab,
  onToggleSplit,
  onVerify,
  onExport,
  onClearChat,
  onOpenView,
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const commands = useMemo(() => {
    const items = [
      { id: 'view-dashboard', group: 'Pages', label: 'Open Dashboard', icon: IconLayoutDashboard, run: () => onOpenView?.('dashboard') },
      { id: 'view-benchmarks', group: 'Pages', label: 'Open Benchmarks & Novelty Lab', icon: IconChartBar, run: () => onOpenView?.('benchmarks') },
      { id: 'view-settings', group: 'Pages', label: 'Open Settings', icon: IconSettings, run: () => onOpenView?.('settings') },
      { id: 'new-incident', group: 'Actions', label: 'Create new incident', icon: IconPlus, run: onNewIncident },
      { id: 'verify', group: 'Actions', label: 'Verify root cause', icon: IconShieldCheck, run: onVerify },
      { id: 'export', group: 'Actions', label: 'Export Markdown postmortem', icon: IconDownload, run: onExport },
      { id: 'split', group: 'Actions', label: 'Toggle split-pane canvas view', icon: IconLayoutColumns, run: onToggleSplit },
      {
        id: 'theme',
        group: 'Actions',
        label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`,
        icon: theme === 'dark' ? IconSun : IconMoon,
        run: onToggleTheme,
      },
      { id: 'clear', group: 'Actions', label: 'Clear current chat', icon: IconRotate, run: onClearChat },
      { id: 'tab-source', group: 'Inspector', label: 'Open Sources & Evidence', icon: IconFileText, run: () => onOpenInspectorTab('source') },
      { id: 'tab-graph', group: 'Inspector', label: 'Open Knowledge Graph', icon: IconGitFork, run: () => onOpenInspectorTab('graph') },
      { id: 'tab-metrics', group: 'Inspector', label: 'Open Metric Sparklines', icon: IconChartLine, run: () => onOpenInspectorTab('metrics') },
      { id: 'tab-timeline', group: 'Inspector', label: 'Open Event Timeline', icon: IconClock, run: () => onOpenInspectorTab('timeline') },
      { id: 'tab-checks', group: 'Inspector', label: 'Open Hypothesis Checks', icon: IconShieldCheck, run: () => onOpenInspectorTab('hypotheses') },
      { id: 'tab-causal', group: 'Inspector', label: 'Open Unsupervised Causal Ranking', icon: IconNetwork, run: () => onOpenInspectorTab('causal') },
      { id: 'tab-trace', group: 'Inspector', label: 'Open Agent Trace', icon: IconListCheck, run: () => onOpenInspectorTab('trace') },
      { id: 'sample', group: 'Incidents', label: 'Open Sample DB Incident', icon: IconFlask, run: () => onSelectSession(sampleId) },
      ...sessions.map((s) => ({
        id: `session-${s.id}`,
        group: 'Incidents',
        label: s.name,
        icon: IconMessage,
        run: () => onSelectSession(s.id),
      })),
    ]
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q),
    )
  }, [
    query,
    sessions,
    sampleId,
    theme,
    onNewIncident,
    onVerify,
    onExport,
    onToggleSplit,
    onToggleTheme,
    onClearChat,
    onOpenInspectorTab,
    onSelectSession,
    onOpenView,
  ])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  function execute(item) {
    if (!item) return
    onOpenChange(false)
    item.run?.()
  }

  function handleKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (commands.length ? (i + 1) % commands.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0))
    } else if (e.key === 'Enter' && commands[activeIndex]) {
      e.preventDefault()
      execute(commands[activeIndex])
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Popup
          onKeyDown={handleKeyDown}
          className="fixed top-[14%] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 outline-none"
        >
          <AnimatedContent trigger="mount" distance={12} duration={0.2}>
            <div className="overflow-hidden rounded-2xl border border-border bg-[var(--bg-sidebar)] text-foreground shadow-2xl">
              <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
                <IconSearch className="size-4 text-muted-foreground" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Type a command or search incidents…"
                  className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                />
                <kbd className="rounded border border-border bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ESC
                </kbd>
              </div>
              <div className="max-h-80 overflow-y-auto p-1.5">
                {commands.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">No matching commands.</p>
                ) : (
                  commands.map((item, idx) => {
                    const Icon = item.icon
                    const selected = idx === activeIndex
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => execute(item)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          selected ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon className="size-3.5 shrink-0 opacity-80" stroke={1.75} />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] opacity-60">{item.group}</span>
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </AnimatedContent>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}


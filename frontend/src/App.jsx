import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  IconActivity,
  IconChartBar,
  IconCheck,
  IconFlask,
  IconLayoutDashboard,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconMessage,
  IconMoon,
  IconPencil,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSun,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Alert } from '@/components/ui/surfaces'
import { checkHealth, createSession, deleteSession, listSessions, renameSession } from '@/services/api'
import { SAMPLE_ID, sampleIncident } from './sample-incident'
import BenchmarksPage from '@/components/BenchmarksPage'
import CommandPalette from '@/components/CommandPalette'
import DashboardPage from '@/components/DashboardPage'
import IncidentWorkspace from '@/components/IncidentWorkspace'
import SettingsPage from '@/components/SettingsPage'

function readInitialState() {
  const params = new URLSearchParams(window.location.search)
  const view = params.get('view')
  return {
    view: ['dashboard', 'benchmarks', 'settings'].includes(view) ? view : 'chat',
    session: params.get('session') || SAMPLE_ID,
  }
}

function groupByDate(items) {
  const now = new Date()
  const todayKey = now.toISOString().slice(0, 10)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = yesterday.toISOString().slice(0, 10)

  const groups = { Today: [], Yesterday: [], Earlier: [] }
  for (const item of items) {
    const day = (item.created_at || '').slice(0, 10)
    if (day === todayKey) groups.Today.push(item)
    else if (day === yesterdayKey) groups.Yesterday.push(item)
    else groups.Earlier.push(item)
  }
  return Object.entries(groups).filter(([, list]) => list.length > 0)
}

export default function App() {
  const [status, setStatus] = useState('checking')
  const [sessions, setSessions] = useState([])
  const [initial] = useState(readInitialState)
  const [activeView, setActiveView] = useState(initial.view)
  const [selected, setSelected] = useState(initial.session)
  const [sidebarOpen, setSidebarOpen] = useState(() => (typeof window === 'undefined' ? true : window.innerWidth >= 768))
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingName, setEditingName] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('logmind-theme') || 'dark')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [error, setError] = useState('')
  const sessionRequest = useRef(0)
  const workspaceActionsRef = useRef(null)
  const connected = status === 'online'

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light') {
      root.classList.add('light')
      root.classList.remove('dark')
    } else {
      root.classList.remove('light')
      root.classList.add('dark')
    }
    localStorage.setItem('logmind-theme', theme)
  }, [theme])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (activeView === 'chat') {
      url.searchParams.delete('view')
    } else {
      url.searchParams.set('view', activeView)
    }
    if (selected === SAMPLE_ID) {
      url.searchParams.delete('session')
    } else {
      url.searchParams.set('session', selected)
    }
    window.history.replaceState({}, '', url)
  }, [selected, activeView])

  const refreshSessions = useCallback(async () => {
    const request = ++sessionRequest.current
    const response = await listSessions()
    if (request === sessionRequest.current) {
      setSessions(response.sessions || [])
    }
  }, [])

  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const result = await checkHealth()
        if (!active) return
        setStatus(result.status === 'ok' ? 'online' : 'offline')
        if (result.status === 'ok') {
          await refreshSessions().catch(() => {
            if (active) setError('Could not load incidents.')
          })
        }
      } catch {
        if (active) setStatus('offline')
      }
    }
    refresh()
    const interval = setInterval(refresh, 30_000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [refreshSessions])

  function select(id) {
    setSelected(id)
    setActiveView('chat')
    setError('')
    if (window.innerWidth < 768) setSidebarOpen(false)
  }

  function openView(view) {
    setActiveView(view)
    setError('')
    if (window.innerWidth < 768) setSidebarOpen(false)
  }

  async function newIncident() {
    setCreating(true)
    setError('')
    try {
      const incident = await createSession()
      ++sessionRequest.current
      setSessions((prev) => [incident, ...prev.filter((item) => item.id !== incident.id)])
      select(incident.id)
    } catch {
      setError('Could not create an incident. Ensure the backend is running.')
    } finally {
      setCreating(false)
    }
  }

  async function saveRename(id) {
    const trimmed = editingName.trim()
    setEditingId(null)
    if (!trimmed) return
    try {
      const updated = await renameSession(id, trimmed)
      setSessions((prev) => prev.map((item) => (item.id === id ? { ...item, name: updated.name } : item)))
    } catch {
      setError('Could not rename the incident.')
    }
  }

  async function removeIncident() {
    if (!pendingDelete) return
    setDeleting(true)
    try {
      await deleteSession(pendingDelete.id)
      ++sessionRequest.current
      setSessions((prev) => prev.filter((item) => item.id !== pendingDelete.id))
      setSelected((prev) => (prev === pendingDelete.id ? SAMPLE_ID : prev))
      setPendingDelete(null)
    } catch {
      setPendingDelete(null)
      setError('Could not delete the incident.')
    } finally {
      setDeleting(false)
    }
  }

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return sessions
    return sessions.filter((s) => (s.name || '').toLowerCase().includes(q))
  }, [sessions, search])

  const groupedSessions = useMemo(() => groupByDate(filteredSessions), [filteredSessions])

  const incident =
    selected === SAMPLE_ID
      ? sampleIncident
      : sessions.find((item) => item.id === selected) || (sessions.length === 0 ? sampleIncident : null)

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--fg-primary)]">
      {/* Collapsible Left Sidebar (overlay drawer on < md, static column on md+) */}
      {sidebarOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] md:hidden"
          />
          <aside
            aria-label="Incidents"
            className="fixed inset-y-0 left-0 z-50 flex h-full w-[264px] shrink-0 flex-col border-r border-border bg-[var(--bg-sidebar)] shadow-2xl md:static md:z-auto md:w-[260px] md:shadow-none"
          >
          <div className="flex h-12 items-center justify-between border-b border-border px-3">
            <div className="flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-md bg-foreground text-background">
                <IconActivity className="size-3.5" stroke={2} />
              </span>
              <span className="text-[13px] font-semibold tracking-tight text-foreground">
                LogMind
              </span>
              <span className="rounded border border-border bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                SRE
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(false)}
              aria-label="Collapse sidebar"
              className="size-7 text-muted-foreground hover:text-foreground"
            >
              <IconLayoutSidebarLeftCollapse className="size-4" stroke={1.75} />
            </Button>
          </div>

          <div className="space-y-2 border-b border-border p-2.5">
            <Button
              onClick={newIncident}
              disabled={!connected || creating}
              size="sm"
              className="h-8 w-full justify-start gap-2 rounded-lg text-xs font-medium shadow-none"
            >
              <IconPlus className="size-3.5" stroke={2} />
              <span>{creating ? 'Creating…' : 'New incident'}</span>
            </Button>

            <nav aria-label="Workspace navigation" className="space-y-0.5 pt-0.5">
              {[
                { id: 'dashboard', label: 'Dashboard', icon: IconLayoutDashboard },
                { id: 'benchmarks', label: 'Benchmarks Lab', icon: IconChartBar },
                { id: 'settings', label: 'Settings', icon: IconSettings },
              ].map((nav) => {
                const Icon = nav.icon
                const active = activeView === nav.id
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => openView(nav.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[var(--bg-muted)] font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-[var(--bg-muted)]/60 hover:text-foreground'
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0 opacity-75" stroke={1.75} />
                    <span className="truncate">{nav.label}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          <div className="flex flex-1 flex-col overflow-hidden">
            {sessions.length > 0 && (
              <div className="px-2.5 pt-2.5 pb-1">
                <div className="relative">
                  <IconSearch className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter incidents…"
                    className="h-7 w-full rounded-lg border border-border bg-[var(--bg-surface)] pl-7 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="subtle-scroll flex-1 overflow-y-auto px-2 py-2">
              {groupedSessions.length === 0 ? (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  {search ? 'No matching incidents.' : 'No live incidents yet.'}
                </p>
              ) : (
                groupedSessions.map(([groupLabel, items]) => (
                  <div key={groupLabel} className="mb-3">
                    <div className="mb-1 px-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      {groupLabel}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const active = activeView === 'chat' && selected === item.id
                        const isEditing = editingId === item.id
                        return (
                          <div
                            key={item.id}
                            className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm transition-colors ${
                              active ? 'bg-[var(--bg-muted)] font-medium text-foreground' : 'text-muted-foreground hover:bg-[var(--bg-muted)]/60 hover:text-foreground'
                            }`}
                          >
                            {isEditing ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault()
                                  saveRename(item.id)
                                }}
                                className="flex min-w-0 flex-1 items-center gap-1"
                              >
                                <input
                                  autoFocus
                                  value={editingName}
                                  onChange={(e) => setEditingName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') setEditingId(null)
                                  }}
                                  className="min-w-0 flex-1 rounded border border-border bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs text-foreground focus:outline-none"
                                />
                                <button type="submit" aria-label="Save name" className="p-0.5 text-emerald-500">
                                  <IconCheck className="size-3.5" />
                                </button>
                                <button type="button" onClick={() => setEditingId(null)} aria-label="Cancel rename" className="p-0.5 text-muted-foreground">
                                  <IconX className="size-3.5" />
                                </button>
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => select(item.id)}
                                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                  <IconMessage className="size-3.5 shrink-0 opacity-60" stroke={1.75} />
                                  <span className="truncate text-xs">{item.name}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(item.id)
                                    setEditingName(item.name)
                                  }}
                                  aria-label={`Rename ${item.name}`}
                                  className="hidden rounded p-1 text-muted-foreground hover:text-foreground group-hover:inline-flex"
                                >
                                  <IconPencil className="size-3" stroke={1.75} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDelete(item)}
                                  aria-label={`Delete ${item.name}`}
                                  className="hidden rounded p-1 text-muted-foreground hover:text-destructive group-hover:inline-flex"
                                >
                                  <IconTrash className="size-3" stroke={1.75} />
                                </button>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}

              <div className="mt-4 mb-1 px-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Demo
              </div>
              <button
                type="button"
                onClick={() => select(SAMPLE_ID)}
                className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                  activeView === 'chat' && selected === SAMPLE_ID ? 'bg-[var(--bg-muted)] font-medium text-foreground' : 'text-muted-foreground hover:bg-[var(--bg-muted)]/60 hover:text-foreground'
                }`}
              >
                <IconFlask className="size-3.5 shrink-0 opacity-75" stroke={1.75} />
                <span className="truncate">Sample DB Incident</span>
              </button>
            </div>
          </div>

          {/* Sidebar Footer: Status + Shortcut + Theme */}
          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span
                className={`size-1.5 rounded-full ${
                  connected ? 'bg-emerald-500' : status === 'checking' ? 'bg-amber-400' : 'bg-rose-500'
                }`}
              />
              <span className="text-[11px] font-medium">
                {connected ? 'API Online' : status === 'checking' ? 'Connecting…' : 'Offline'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                title="Command Palette (Ctrl+K)"
                className="rounded border border-border bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
              >
                ⌘K
              </button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                aria-label="Toggle theme"
                className="size-7"
              >
                {theme === 'dark' ? <IconSun className="size-3.5" stroke={1.75} /> : <IconMoon className="size-3.5" stroke={1.75} />}
              </Button>
            </div>
          </div>
        </aside>
        </>
      )}

      {/* Main Conversational Canvas */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {!sidebarOpen && (
          <div className="absolute top-2.5 left-3 z-20">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="size-8 border border-border bg-[var(--bg-sidebar)]"
            >
              <IconLayoutSidebarLeftExpand className="size-4" stroke={1.75} />
            </Button>
          </div>
        )}

        {error && (
          <div className="mx-auto mt-3 w-full max-w-3xl px-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {activeView === 'dashboard' ? (
          <DashboardPage
            sidebarCollapsed={!sidebarOpen}
            onOpenSession={select}
            onNewIncident={newIncident}
            onDeleteSession={(item) => setPendingDelete(item)}
          />
        ) : activeView === 'benchmarks' ? (
          <BenchmarksPage sidebarCollapsed={!sidebarOpen} />
        ) : activeView === 'settings' ? (
          <SettingsPage
            sidebarCollapsed={!sidebarOpen}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          />
        ) : incident ? (
          <IncidentWorkspace
            key={incident.id}
            incident={incident}
            connected={connected}
            sidebarCollapsed={!sidebarOpen}
            onSessionsChange={refreshSessions}
            onOpenPalette={() => setPaletteOpen(true)}
            actionsRef={workspaceActionsRef}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            This incident is unavailable. Select another incident or open the Sample Preview.
          </div>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        sessions={sessions}
        sampleId={SAMPLE_ID}
        theme={theme}
        onSelectSession={select}
        onNewIncident={newIncident}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenInspectorTab={(tab) => {
          setActiveView('chat')
          setTimeout(() => workspaceActionsRef.current?.openTab?.(tab), 0)
        }}
        onToggleSplit={() => workspaceActionsRef.current?.toggleSplit?.()}
        onVerify={() => workspaceActionsRef.current?.verify?.()}
        onExport={() => workspaceActionsRef.current?.exportReport?.()}
        onClearChat={() => workspaceActionsRef.current?.clearChat?.()}
        onOpenView={openView}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null)
        }}
        title="Delete this incident?"
        description={`This removes ${pendingDelete?.name || 'the incident'} and its investigation history.`}
        onConfirm={removeIncident}
        busy={deleting}
      />
    </div>
  )
}

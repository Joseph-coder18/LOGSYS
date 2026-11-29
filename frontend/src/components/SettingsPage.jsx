import { useEffect, useState } from 'react'
import { Switch } from '@chakra-ui/react'
import { IconCheck, IconPlugConnected } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getSettings, testProviderConnections, updateThresholds } from '@/services/api'

const DEFAULT_THRESHOLDS = {
  cpu_percent: 80,
  memory_percent: 85,
  queue_depth: 100,
  error_rate: 0.05,
}

export default function SettingsPage({ sidebarCollapsed = false, theme, onToggleTheme }) {
  const [settings, setSettings] = useState(null)
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS)
  const [splitDefault, setSplitDefault] = useState(() => localStorage.getItem('logmind-split') === 'true')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResults, setTestResults] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getSettings()
      .then((res) => {
        if (!active) return
        setSettings(res)
        if (res.thresholds) setThresholds(res.thresholds)
      })
      .catch(() => {
        if (active) setError('Could not load backend settings.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function saveThresholdValues(values) {
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const res = await updateThresholds({
        cpu_percent: Number(values.cpu_percent),
        memory_percent: Number(values.memory_percent),
        queue_depth: Number(values.queue_depth),
        error_rate: Number(values.error_rate),
      })
      setThresholds(res.thresholds)
      setMessage('Verification thresholds saved.')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to save thresholds.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveThresholds(e) {
    e.preventDefault()
    await saveThresholdValues(thresholds)
  }

  async function handleTestConnections() {
    setTesting(true)
    setError('')
    try {
      const res = await testProviderConnections()
      setTestResults(res)
    } catch {
      setError('Connection test request failed.')
    } finally {
      setTesting(false)
    }
  }

  const providers = settings?.providers || {}

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-7">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className={`border-b border-border pb-4 ${sidebarCollapsed ? 'pl-10' : ''}`}>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Settings
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Manage workspace appearance, verify Groq &amp; Pinecone connectivity, and tune anomaly thresholds.
          </p>
        </div>

        {error && <Alert>{error}</Alert>}
        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
            <IconCheck className="size-4" />
            <span>{message}</span>
          </div>
        )}

        {loading && !settings ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : (
          <div className="space-y-8">
            {/* Section 1: Workspace Preferences */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Workspace</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Customize theme polarity and default inspector layout.
                </p>
              </div>
              <Card className="divide-y divide-border p-0 shadow-[var(--surface-shadow)] md:col-span-2">
                <div className="flex items-center justify-between gap-4 p-4 text-xs">
                  <div>
                    <div className="font-medium text-foreground">Light Mode</div>
                    <div className="mt-0.5 text-muted-foreground">Switch between dark developer canvas and light mode.</div>
                  </div>
                  <Switch.Root checked={theme === 'light'} onCheckedChange={onToggleTheme} colorPalette="blue">
                    <Switch.HiddenInput />
                    <Switch.Control><Switch.Thumb /></Switch.Control>
                  </Switch.Root>
                </div>

                <div className="flex items-center justify-between gap-4 p-4 text-xs">
                  <div>
                    <div className="font-medium text-foreground">Default Split-Pane Canvas</div>
                    <div className="mt-0.5 text-muted-foreground">Dock the Right Inspector side-by-side on wide screens.</div>
                  </div>
                  <Switch.Root
                    checked={splitDefault}
                    onCheckedChange={(details) => {
                      setSplitDefault(details.checked)
                      localStorage.setItem('logmind-split', String(details.checked))
                    }}
                    colorPalette="green"
                  >
                    <Switch.HiddenInput />
                    <Switch.Control><Switch.Thumb /></Switch.Control>
                  </Switch.Root>
                </div>
              </Card>
            </section>

            {/* Section 2: AI & Vector Providers */}
            <section className="grid grid-cols-1 gap-4 border-t border-border pt-6 md:grid-cols-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Providers</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Configured inference model and vector index connectivity.
                </p>
              </div>
              <Card className="space-y-4 p-4 shadow-[var(--surface-shadow)] md:col-span-2">
                <div className="divide-y divide-border text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <span className="text-muted-foreground">Text LLM</span>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono">
                      <span className="break-all text-foreground">{providers.llm_provider} · {providers.llm_model}</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${providers.groq_configured
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                          : 'border-border bg-[var(--bg-canvas)] text-muted-foreground'
                        }`}>
                        {providers.groq_configured ? 'Ready' : 'Not Configured'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                    <span className="text-muted-foreground">Embeddings &amp; Index</span>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono">
                      <span className="break-all text-foreground">{providers.embedding_model} ({providers.embedding_dim}-dim) · {providers.pinecone_index}</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${providers.pinecone_configured
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                          : 'border-border bg-[var(--bg-canvas)] text-muted-foreground'
                        }`}>
                        {providers.pinecone_configured ? 'Ready' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                </div>

                {testResults && (
                  <div className="grid grid-cols-1 gap-2.5 border-t border-border pt-3 sm:grid-cols-2">
                    {['llm', 'pinecone'].map((key) => {
                      const item = testResults[key]
                      if (!item) return null
                      return (
                        <div key={key} className="rounded-lg border border-border bg-[var(--bg-canvas)] p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-semibold uppercase text-foreground">{key}</span>
                            <span className={`tabular-nums rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${item.ok
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                              }`}>
                              {item.ok ? `OK · ${item.latency_ms} ms` : 'Failed'}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-muted-foreground">{item.detail}</p>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="flex justify-end border-t border-border pt-3">
                  <Button size="sm" variant="outline" onClick={handleTestConnections} disabled={testing} className="h-8 gap-1.5 text-xs">
                    <IconPlugConnected className="size-3.5" />
                    {testing ? 'Testing…' : 'Test Connections'}
                  </Button>
                </div>
              </Card>
            </section>

            {/* Section 3: Verification Playbook Thresholds */}
            <section className="grid grid-cols-1 gap-4 border-t border-border pt-6 md:grid-cols-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Playbook Thresholds</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Deterministic anomaly cutoffs applied during metric ingestion and hypothesis verification.
                </p>
              </div>
              <Card className="p-4 shadow-[var(--surface-shadow)] md:col-span-2">
                <form onSubmit={handleSaveThresholds} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {[
                      { key: 'cpu_percent', label: 'CPU Pressure', unit: '%', step: '1' },
                      { key: 'memory_percent', label: 'Memory / OOM', unit: '%', step: '1' },
                      { key: 'queue_depth', label: 'Queue Depth Saturation', unit: 'msgs', step: '1' },
                      { key: 'error_rate', label: 'Error Rate', unit: '0.0–1.0', step: '0.01' },
                    ].map((field) => (
                      <label key={field.key} className="block space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-foreground">{field.label}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{field.unit}</span>
                        </div>
                        <input
                          type="number"
                          step={field.step}
                          value={thresholds[field.key] ?? ''}
                          onChange={(e) => setThresholds((prev) => ({ ...prev, [field.key]: e.target.value }))}
                          className="tabular-nums w-full rounded-lg border border-border bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-foreground focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => saveThresholdValues(DEFAULT_THRESHOLDS)}
                      className="h-8 text-xs text-muted-foreground"
                    >
                      Reset Defaults
                    </Button>
                    <Button type="submit" size="sm" disabled={saving} className="h-8 text-xs">
                      {saving ? 'Saving…' : 'Save Thresholds'}
                    </Button>
                  </div>
                </form>
              </Card>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Badge as ChakraBadge, DataList, SimpleGrid, Switch } from '@chakra-ui/react'
import { IconAdjustmentsHorizontal, IconCheck, IconPlugConnected, IconServer } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getSettings, testProviderConnections, updateThresholds } from '@/services/api'
import AnimatedContent from './AnimatedContent'
import BlurText from './BlurText'
import ClickSpark from './ClickSpark'

export default function SettingsPage({ theme, onToggleTheme }) {
  const [settings, setSettings] = useState(null)
  const [thresholds, setThresholds] = useState({ cpu_percent: 80, memory_percent: 85, queue_depth: 100, error_rate: 0.05 })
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

  async function handleSaveThresholds(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const res = await updateThresholds({
        cpu_percent: Number(thresholds.cpu_percent),
        memory_percent: Number(thresholds.memory_percent),
        queue_depth: Number(thresholds.queue_depth),
        error_rate: Number(thresholds.error_rate),
      })
      setThresholds(res.thresholds)
      setMessage('Verification thresholds saved.')
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to save thresholds.')
    } finally {
      setSaving(false)
    }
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
    <div className="flex-1 overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <BlurText
            text="Workspace & Provider Settings"
            trigger="load"
            delay={60}
            className="text-2xl font-semibold tracking-tight"
          />
          <p className="mt-1 text-sm text-muted-foreground">
            Manage appearance preferences, verify Groq & Pinecone connectivity, and tune deterministic playbook thresholds.
          </p>
        </div>

        {error && <Alert>{error}</Alert>}
        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
            <IconCheck className="size-4" />
            <span>{message}</span>
          </div>
        )}

        {loading && !settings ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : (
          <AnimatedContent trigger="mount" distance={14} duration={0.3}>
            <div className="space-y-5">
              {/* Workspace Preferences */}
              <Card className="space-y-4 p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <IconAdjustmentsHorizontal className="size-4 text-sky-400" />
                  Workspace Preferences
                </h2>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-foreground">Light Mode</div>
                      <div className="text-muted-foreground">Switch between dark developer canvas and light mode.</div>
                    </div>
                    <Switch.Root checked={theme === 'light'} onCheckedChange={onToggleTheme} colorPalette="blue">
                      <Switch.HiddenInput />
                      <Switch.Control><Switch.Thumb /></Switch.Control>
                    </Switch.Root>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
                    <div>
                      <div className="font-medium text-foreground">Default Split-Pane Canvas</div>
                      <div className="text-muted-foreground">Dock the Right Inspector side-by-side on wide screens.</div>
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
                </div>
              </Card>

              {/* AI & Vector Providers */}
              <Card className="space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <IconServer className="size-4 text-emerald-400" />
                    AI & Vector Providers
                  </h2>
                  <ClickSpark sparkColor="#34d399" sparkCount={8} sparkRadius={16}>
                    <Button size="sm" variant="outline" onClick={handleTestConnections} disabled={testing} className="gap-1.5 text-xs">
                      <IconPlugConnected className="size-3.5" />
                      {testing ? 'Testing…' : 'Test Connections'}
                    </Button>
                  </ClickSpark>
                </div>

                <DataList.Root orientation="horizontal" size="sm" className="text-xs">
                  <DataList.Item>
                    <DataList.ItemLabel className="text-muted-foreground">Text LLM</DataList.ItemLabel>
                    <DataList.ItemValue className="flex items-center gap-2 font-mono">
                      <span>{providers.llm_provider} · {providers.llm_model}</span>
                      <ChakraBadge size="sm" colorPalette={providers.groq_configured ? 'green' : 'gray'}>
                        {providers.groq_configured ? 'Groq Ready' : 'Not Configured'}
                      </ChakraBadge>
                    </DataList.ItemValue>
                  </DataList.Item>
                  <DataList.Item>
                    <DataList.ItemLabel className="text-muted-foreground">Embeddings & Index</DataList.ItemLabel>
                    <DataList.ItemValue className="flex items-center gap-2 font-mono">
                      <span>{providers.embedding_model} ({providers.embedding_dim}-dim) · {providers.pinecone_index}</span>
                      <ChakraBadge size="sm" colorPalette={providers.pinecone_configured ? 'green' : 'gray'}>
                        {providers.pinecone_configured ? 'Pinecone Ready' : 'Disabled'}
                      </ChakraBadge>
                    </DataList.ItemValue>
                  </DataList.Item>
                </DataList.Root>

                {testResults && (
                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} className="pt-2">
                    {['llm', 'pinecone'].map((key) => {
                      const item = testResults[key]
                      if (!item) return null
                      return (
                        <div key={key} className="rounded-xl border border-border bg-[var(--bg-canvas)] p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold uppercase">{key}</span>
                            <ChakraBadge size="sm" colorPalette={item.ok ? 'green' : 'red'}>
                              {item.ok ? `OK · ${item.latency_ms} ms` : 'Failed'}
                            </ChakraBadge>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-muted-foreground">{item.detail}</p>
                        </div>
                      )
                    })}
                  </SimpleGrid>
                )}
              </Card>

              {/* Verification Playbook Thresholds */}
              <Card className="p-5">
                <form onSubmit={handleSaveThresholds} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Verification Playbook Thresholds</h2>
                    <ClickSpark sparkColor="#38bdf8" sparkCount={6} sparkRadius={14}>
                      <Button type="submit" size="sm" disabled={saving} className="text-xs">
                        {saving ? 'Saving…' : 'Save Thresholds'}
                      </Button>
                    </ClickSpark>
                  </div>
                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap={4}>
                    {[
                      { key: 'cpu_percent', label: 'CPU Pressure (%)', step: '1' },
                      { key: 'memory_percent', label: 'Memory / OOM (%)', step: '1' },
                      { key: 'queue_depth', label: 'Queue Depth Saturation', step: '1' },
                      { key: 'error_rate', label: 'Error Rate (0.0 – 1.0)', step: '0.01' },
                    ].map((field) => (
                      <label key={field.key} className="block space-y-1.5 text-xs">
                        <span className="text-muted-foreground">{field.label}</span>
                        <input
                          type="number"
                          step={field.step}
                          value={thresholds[field.key] ?? ''}
                          onChange={(e) => setThresholds((prev) => ({ ...prev, [field.key]: e.target.value }))}
                          className="w-full rounded-lg border border-border bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-foreground focus:border-[var(--border-strong)] focus:outline-none"
                        />
                      </label>
                    ))}
                  </SimpleGrid>
                </form>
              </Card>
            </div>
          </AnimatedContent>
        )}
      </div>
    </div>
  )
}


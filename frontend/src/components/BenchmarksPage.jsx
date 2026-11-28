import { useEffect, useState } from 'react'
import { Badge as ChakraBadge, Progress, SimpleGrid, Stat } from '@chakra-ui/react'
import { IconCpu, IconGraph, IconRefresh, IconShieldCheck } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getBenchmarks } from '@/services/api'
import AnimatedContent from './AnimatedContent'
import BlurText from './BlurText'
import CountUp from './CountUp'
import SpotlightCard from './SpotlightCard'

export default function BenchmarksPage({ theme = 'dark' }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await getBenchmarks()
      setData(res)
    } catch {
      setError('Could not load evaluation_results.json. Run backend/evaluate.py to generate it.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const kw = data?.retrieval?.keyword_only || {}
  const kg = data?.retrieval?.keyword_plus_graph || {}
  const verifier = data?.verifier || {}
  const cases = verifier.cases || []
  const auditor = data?.audit_and_ranking?.claim_auditor || {}
  const ranker = data?.audit_and_ranking?.unsupervised_causal_ranker || {}

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <BlurText
              text="Benchmarks & Novelty Lab"
              trigger="load"
              delay={60}
              className="text-2xl font-semibold tracking-tight"
            />
            <p className="mt-1 text-sm text-muted-foreground">
              Reproducible ablation metrics from <code className="font-mono text-xs">evaluation_results.json</code>
              {data?.run?.at ? ` · Last run ${data.run.at.slice(0, 19).replace('T', ' ')} UTC` : ''}.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-1.5 text-xs">
            <IconRefresh className="size-3.5" /> Refresh
          </Button>
        </div>

        {error && <Alert>{error}</Alert>}

        {loading && !data ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full rounded-2xl" />)}
          </div>
        ) : data && (
          <AnimatedContent trigger="mount" distance={16} duration={0.35}>
            <div className="space-y-6">
              {/* Top Ablation Highlights */}
              <SimpleGrid columns={{ base: 1, sm: 3 }} gap={4}>
                <SpotlightCard theme={theme} spotlightColor="rgba(56, 189, 248, 0.22)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Graph Retrieval Top-1</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-sky-400">
                      <CountUp from={0} to={Math.round((kg.top_1 || 0) * 100)} duration={0.6} trigger="load" suffix="%" />
                    </Stat.ValueText>
                    <Stat.HelpText className="text-[11px] text-muted-foreground">
                      Up from {Math.round((kw.top_1 || 0) * 100)}% keyword-only
                    </Stat.HelpText>
                  </Stat.Root>
                </SpotlightCard>

                <SpotlightCard theme={theme} spotlightColor="rgba(16, 185, 129, 0.22)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Verifier Decision Match</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-emerald-400">
                      <CountUp from={0} to={verifier.matched || 0} duration={0.6} trigger="load" suffix={` / ${verifier.total || 0}`} />
                    </Stat.ValueText>
                    <Stat.HelpText className="text-[11px] text-muted-foreground">
                      {verifier.false_supported ?? 0} false supported decisions
                    </Stat.HelpText>
                  </Stat.Root>
                </SpotlightCard>

                <SpotlightCard theme={theme} spotlightColor="rgba(192, 132, 252, 0.22)" className="rounded-2xl border border-border bg-[var(--bg-surface)] p-4">
                  <Stat.Root>
                    <Stat.Label className="text-xs text-muted-foreground">Unsupervised Causal Ranker</Stat.Label>
                    <Stat.ValueText className="mt-1 font-mono text-3xl font-semibold text-purple-400">
                      <CountUp from={0} to={Math.round((ranker.top_score || 0) * 100)} duration={0.6} trigger="load" suffix="%" />
                    </Stat.ValueText>
                    <Stat.HelpText className="text-[11px] text-muted-foreground">
                      Top-1 origin: {ranker.predicted_origin || '—'} ({ranker.top1_match ? 'Match' : 'Miss'})
                    </Stat.HelpText>
                  </Stat.Root>
                </SpotlightCard>
              </SimpleGrid>

              {/* Retrieval Comparison Bars */}
              <Card className="space-y-4 p-4">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <IconGraph className="size-4 text-sky-400" />
                  Retrieval Ablation: Keyword Only vs. Keyword + Dependency Graph
                </h2>
                <div className="space-y-4">
                  {[
                    { label: 'Top-1 Accuracy', base: kw.top_1 || 0, graph: kg.top_1 || 0 },
                    { label: 'Recall@5', base: kw.recall_at_5 || 0, graph: kg.recall_at_5 || 0 },
                    { label: 'Mean Reciprocal Rank (MRR)', base: kw.mrr || 0, graph: kg.mrr || 0 },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{row.label}</span>
                        <span className="font-mono text-muted-foreground">
                          {row.base.toFixed(2)} → <strong className="text-emerald-400">{row.graph.toFixed(2)}</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Progress.Root value={Math.round(row.base * 100)} size="xs" colorPalette="gray">
                          <Progress.Track><Progress.Range /></Progress.Track>
                        </Progress.Root>
                        <Progress.Root value={Math.round(row.graph * 100)} size="xs" colorPalette="green">
                          <Progress.Track><Progress.Range /></Progress.Track>
                        </Progress.Root>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Verifier Missing-Telemetry Matrix + Novelty Pillars */}
              <SimpleGrid columns={{ base: 1, lg: 2 }} gap={4}>
                <Card className="space-y-3 p-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <IconShieldCheck className="size-4 text-emerald-400" />
                    Deterministic Gate ({cases.length} Variants)
                  </h2>
                  <div className="space-y-2">
                    {cases.map((c) => (
                      <div key={c.name} className="flex items-center justify-between rounded-lg border border-border bg-[var(--bg-canvas)] px-3 py-2 text-xs">
                        <div>
                          <div className="font-medium">{c.name}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">Expected: {c.expected_decision}</div>
                        </div>
                        <ChakraBadge size="sm" colorPalette={c.matched ? 'green' : 'red'}>
                          {c.actual_decision}
                        </ChakraBadge>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="space-y-3 p-4">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <IconCpu className="size-4 text-purple-400" />
                    Novelty Guardrails
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    <div className="rounded-lg border border-border bg-[var(--bg-canvas)] p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Post-Generation Claim Auditor</span>
                        <ChakraBadge size="sm" colorPalette={auditor.hallucination_flagged ? 'green' : 'red'}>
                          {auditor.hallucination_flagged ? 'Hallucination Caught' : 'Not Triggered'}
                        </ChakraBadge>
                      </div>
                      <p className="mt-1.5 text-muted-foreground">
                        Exact citation score: <strong className="font-mono text-foreground">{auditor.exact_match_score ?? '—'}</strong> · Perturbed (30,002 ms vs 30,045 ms) score:{' '}
                        <strong className="font-mono text-amber-400">{auditor.perturbed_hallucination_score ?? '—'}</strong>
                      </p>
                    </div>

                    <div className="rounded-lg border border-border bg-[var(--bg-canvas)] p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Unsupervised Temporal-Causal Ranker</span>
                        <ChakraBadge size="sm" colorPalette={ranker.top1_match ? 'green' : 'red'}>
                          {ranker.top1_match ? 'Top-1 Localized' : 'Missed'}
                        </ChakraBadge>
                      </div>
                      <p className="mt-1.5 text-muted-foreground">
                        Unseen DNS stall chain: predicted <code className="font-mono text-foreground">{ranker.predicted_origin || '—'}</code> with score{' '}
                        <strong className="font-mono text-purple-400">{ranker.top_score ?? '—'}</strong>.
                      </p>
                    </div>
                  </div>
                </Card>
              </SimpleGrid>
            </div>
          </AnimatedContent>
        )}
      </div>
    </div>
  )
}


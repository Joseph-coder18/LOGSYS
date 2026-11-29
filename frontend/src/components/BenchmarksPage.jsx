import { useEffect, useState } from 'react'
import { IconCheck, IconRefresh, IconX } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Alert, Card, Skeleton } from '@/components/ui/surfaces'
import { getBenchmarks } from '@/services/api'

export default function BenchmarksPage({ sidebarCollapsed = false }) {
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
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className={sidebarCollapsed ? 'pl-10' : ''}>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Benchmarks &amp; Novelty Lab
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Reproducible ablation metrics from <code className="font-mono">evaluation_results.json</code>
              {data?.run?.at ? ` · Last run ${data.run.at.slice(0, 19).replace('T', ' ')} UTC` : ''}.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-8 gap-1.5 text-xs">
            <IconRefresh className="size-3.5" /> Refresh
          </Button>
        </div>

        {error && <Alert>{error}</Alert>}

        {loading && !data ? (
          <Skeleton className="h-28 w-full rounded-xl" />
        ) : data && (
          <div className="space-y-6">
            {/* Unified 3-Column Eval Summary Strip */}
            <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-[var(--bg-surface)] shadow-[var(--surface-shadow)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Graph Retrieval Top-1</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                  {Math.round((kg.top_1 || 0) * 100)}%
                </div>
                <div className="tabular-nums mt-1 text-[11px] text-muted-foreground">
                  Up from {Math.round((kw.top_1 || 0) * 100)}% keyword-only
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Verifier Decision Match</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-emerald-500">
                  {verifier.matched || 0} / {verifier.total || 0}
                </div>
                <div className="tabular-nums mt-1 text-[11px] text-muted-foreground">
                  {verifier.false_supported ?? 0} false supported decisions
                </div>
              </div>

              <div className="p-4">
                <div className="text-[11px] font-medium text-muted-foreground">Unsupervised Causal Ranker</div>
                <div className="tabular-nums mt-1.5 font-mono text-2xl font-semibold tracking-tight text-foreground">
                  {Math.round((ranker.top_score || 0) * 100)}%
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Origin: <span className="font-mono text-foreground">{ranker.predicted_origin || '—'}</span> ({ranker.top1_match ? 'Match' : 'Miss'})
                </div>
              </div>
            </div>

            {/* Retrieval Ablation */}
            <Card className="space-y-4 p-4 shadow-[var(--surface-shadow)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Retrieval Ablation: Keyword Only vs. Keyword + Dependency Graph
                </h2>
                <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-zinc-500" /> Keyword Only
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-emerald-500" /> Keyword + Graph
                  </span>
                </div>
              </div>

              <div className="divide-y divide-border">
                {[
                  { label: 'Top-1 Accuracy', base: kw.top_1 || 0, graph: kg.top_1 || 0 },
                  { label: 'Recall@5', base: kw.recall_at_5 || 0, graph: kg.recall_at_5 || 0 },
                  { label: 'Mean Reciprocal Rank (MRR)', base: kw.mrr || 0, graph: kg.mrr || 0 },
                ].map((row) => {
                  const delta = Math.round((row.graph - row.base) * 100)
                  return (
                    <div key={row.label} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{row.label}</span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="tabular-nums text-muted-foreground">
                            {row.base.toFixed(2)} → <strong className="text-foreground">{row.graph.toFixed(2)}</strong>
                          </span>
                          {delta !== 0 && (
                            <span className={`tabular-nums rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              delta > 0
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                                : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                            }`}>
                              {delta > 0 ? `+${delta}%` : `${delta}%`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div className="h-full rounded-full bg-zinc-500" style={{ width: `${Math.round(row.base * 100)}%` }} />
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round(row.graph * 100)}%` }} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            {/* Verifier Matrix & Novelty Guardrails */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="overflow-hidden shadow-[var(--surface-shadow)]">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Deterministic Gate
                  </h2>
                  <span className="tabular-nums font-mono text-[11px] text-muted-foreground">
                    {cases.length} variants
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {cases.map((c) => (
                    <div key={c.name} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {c.matched ? (
                          <IconCheck className="size-3.5 shrink-0 text-emerald-500" />
                        ) : (
                          <IconX className="size-3.5 shrink-0 text-rose-500" />
                        )}
                        <div className="min-w-0">
                          <div className="truncate font-medium text-foreground">{c.name}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            Expected: {c.expected_decision}
                          </div>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${
                        c.matched
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                      }`}>
                        {c.actual_decision}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="overflow-hidden shadow-[var(--surface-shadow)]">
                <div className="border-b border-border px-4 py-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Novelty Guardrails
                  </h2>
                </div>
                <div className="divide-y divide-border text-xs">
                  <div className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">Post-Generation Claim Auditor</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                        auditor.hallucination_flagged
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                      }`}>
                        {auditor.hallucination_flagged ? 'Hallucination Caught' : 'Not Triggered'}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      Exact citation score:{' '}
                      <strong className="tabular-nums font-mono text-foreground">{auditor.exact_match_score ?? '—'}</strong> ·
                      Perturbed (30,002 ms vs 30,045 ms) score:{' '}
                      <strong className="tabular-nums font-mono text-amber-500">{auditor.perturbed_hallucination_score ?? '—'}</strong>
                    </p>
                  </div>

                  <div className="space-y-1.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">Unsupervised Temporal-Causal Ranker</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${
                        ranker.top1_match
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
                      }`}>
                        {ranker.top1_match ? 'Top-1 Localized' : 'Missed'}
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      Unseen DNS stall chain: predicted{' '}
                      <code className="font-mono text-foreground">{ranker.predicted_origin || '—'}</code> with score{' '}
                      <strong className="tabular-nums font-mono text-foreground">{ranker.top_score ?? '—'}</strong>.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

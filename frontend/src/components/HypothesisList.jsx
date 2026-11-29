import { Accordion } from '@base-ui/react/accordion'
import { IconArrowUpRight, IconChevronDown } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/surfaces'

const outcomes = {
  supports: {
    label: 'Supports',
    points: '+1',
    pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  },
  contradicts: {
    label: 'Contradicts',
    points: '−1',
    pill: 'border-rose-500/30 bg-rose-500/10 text-rose-500',
  },
  missing: {
    label: 'Missing',
    points: '0',
    pill: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
}

export default function HypothesisList({ hypotheses, onObservation }) {
  if (!hypotheses?.length) return null
  return (
    <Card className="p-3.5 shadow-[var(--surface-shadow)]">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Ranked Hypotheses
        </h2>
        <span className="tabular-nums font-mono text-[11px] text-muted-foreground">
          {hypotheses.length} evaluated
        </span>
      </div>
      <Accordion.Root defaultValue={[0]} className="grid gap-2">
        {hypotheses.map((hypothesis, index) => (
          <Accordion.Item key={index} value={index} className="overflow-hidden rounded-lg border border-border bg-[var(--bg-canvas)]">
            <Accordion.Header>
              <Accordion.Trigger className="group flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold transition-colors hover:bg-[var(--bg-elevated)]/60">
                <span className="min-w-0 flex-1 break-words text-foreground">
                  {hypothesis.label}
                  {hypothesis.service && (
                    <span className="ml-1.5 font-mono text-[11px] font-normal text-muted-foreground">
                      {hypothesis.service}
                    </span>
                  )}
                </span>
                <span className="tabular-nums shrink-0 rounded border border-border bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                  {hypothesis.score} {hypothesis.score === 1 ? 'pt' : 'pts'}
                </span>
                <IconChevronDown size={14} className="shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180" aria-hidden="true" />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel className="border-t border-border px-3 py-2">
              <ul className="divide-y divide-border">
                {hypothesis.checks.map((check) => {
                  const { label, points, pill } = outcomes[check.outcome] || outcomes.missing
                  return (
                    <li key={check.criterion} className="py-2 first:pt-0.5 last:pb-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`tabular-nums inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${pill}`}>
                          {label} {points}
                        </span>
                        <span className="text-xs font-medium text-foreground">{check.criterion}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{check.detail}</p>
                      {check.observation_id && onObservation && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="mt-1 h-6 gap-1 px-1.5 text-[11px] text-sky-500"
                          onClick={() => onObservation(check.observation_id)}
                        >
                          <IconArrowUpRight size={13} /> Open source
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </Card>
  )
}

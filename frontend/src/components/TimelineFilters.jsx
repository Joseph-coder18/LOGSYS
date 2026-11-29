import { useState } from 'react'
import { IconClock } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'

const categories = [
  ['all', 'All'],
  ['anomalies', 'Anomalies'],
  ['changes', 'Changes'],
  ['errors', 'Errors'],
]

function TimeRange({ start, end, disabled, onChange }) {
  const [from, setFrom] = useState(start ? new Date(start).toISOString().slice(0, 19) : '')
  const [until, setUntil] = useState(end ? new Date(end).toISOString().slice(0, 19) : '')
  const invalid = !!(from && until && new Date(from + 'Z') >= new Date(until + 'Z'))
  const inputClass =
    'w-full min-w-0 rounded-lg border border-border bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-[11px] text-foreground focus:border-[var(--border-strong)] focus:outline-none'

  return (
    <form
      className="mb-3 space-y-2.5 rounded-lg border border-border bg-[var(--bg-surface)] p-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (!invalid) {
          onChange(
            from ? new Date(from + 'Z').toISOString() : '',
            until ? new Date(until + 'Z').toISOString() : '',
          )
        }
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-[11px] text-muted-foreground">
          From (UTC)
          <input
            className={inputClass}
            type="datetime-local"
            step="1"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            disabled={disabled}
          />
        </label>
        <label className="grid gap-1 text-[11px] text-muted-foreground">
          Until (UTC)
          <input
            className={inputClass}
            type="datetime-local"
            step="1"
            value={until}
            onChange={(event) => setUntil(event.target.value)}
            disabled={disabled}
          />
        </label>
      </div>
      {invalid && (
        <p className="text-[11px] text-rose-500" role="status">
          End time must be after start time.
        </p>
      )}
      <div className="flex items-center justify-end gap-1.5">
        {(start || end || from || until) && (
          <Button
            size="sm"
            variant="ghost"
            type="button"
            disabled={disabled}
            onClick={() => {
              setFrom('')
              setUntil('')
              if (start || end) onChange('', '')
            }}
            className="h-7 px-2 text-[11px]"
          >
            Clear
          </Button>
        )}
        <Button size="sm" variant="outline" type="submit" disabled={disabled || invalid} className="h-7 px-2.5 text-[11px]">
          Apply range
        </Button>
      </div>
    </form>
  )
}

export default function TimelineFilters({ counts, services, filters, disabled, onChange }) {
  const [rangeOpen, setRangeOpen] = useState(Boolean(filters.start || filters.end))

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex flex-wrap rounded-lg border border-border bg-[var(--bg-surface)] p-0.5"
          role="group"
          aria-label="Event type"
        >
          {categories.map(([category, label]) => {
            const active = filters.category === category
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onChange({ ...filters, category })}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                  active ? 'bg-[var(--bg-muted)] text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span>{label}</span>
                <span className="tabular-nums font-mono text-[10px] opacity-70">{counts[category] ?? 0}</span>
              </button>
            )
          })}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {services.length > 0 && (
            <select
              aria-label="Filter by service"
              className="h-7 max-w-[140px] rounded-lg border border-border bg-[var(--bg-surface)] px-2 text-[11px] text-foreground focus:border-[var(--border-strong)] focus:outline-none"
              value={filters.service}
              disabled={disabled}
              onChange={(event) => onChange({ ...filters, service: event.target.value })}
            >
              <option value="">All services</option>
              {services.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
          )}
          <Button
            type="button"
            size="sm"
            variant={rangeOpen || filters.start || filters.end ? 'secondary' : 'outline'}
            onClick={() => setRangeOpen((v) => !v)}
            className="h-7 gap-1 px-2 text-[11px]"
          >
            <IconClock className="size-3" />
            <span>Range</span>
          </Button>
        </div>
      </div>

      {rangeOpen && (
        <TimeRange
          key={`${filters.start}/${filters.end}`}
          start={filters.start}
          end={filters.end}
          disabled={disabled}
          onChange={(start, end) => onChange({ ...filters, start, end })}
        />
      )}
    </div>
  )
}

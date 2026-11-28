import { Fragment, useState } from 'react'
import { IconCheck, IconCopy } from '@tabler/icons-react'

const INLINE_RE = /(`[^`]+`|\*\*[^*]+\*\*|\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?\b|\b\d{2}:\d{2}:\d{2}\s*(?:UTC|Z)?\b)/g

function renderInline(text) {
  const parts = String(text).split(INLINE_RE)
  return parts.map((part, idx) => {
    if (!part) return null
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[13px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={idx} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>
    }
    if (/^\d{4}-\d{2}-\d{2}|^\d{2}:\d{2}:\d{2}/.test(part)) {
      return (
        <span
          key={idx}
          className="inline-block rounded bg-sky-500/10 px-1.5 py-0.2 font-mono text-[13px] text-sky-400"
        >
          {part}
        </span>
      )
    }
    return <Fragment key={idx}>{part}</Fragment>
  })
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false)
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }
  return (
    <div className="my-2 overflow-hidden rounded-xl border border-border bg-[var(--bg-sidebar)]">
      <div className="flex items-center justify-between border-b border-border px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono uppercase">{lang || 'log'}</span>
        <button
          type="button"
          onClick={copyCode}
          className="inline-flex items-center gap-1 hover:text-foreground"
        >
          {copied ? <IconCheck className="size-3 text-emerald-400" /> : <IconCopy className="size-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--fg-secondary)]">
        {code}
      </pre>
    </div>
  )
}

function renderBlocks(segment, citationsNode) {
  const lines = segment.split('\n')
  const elements = []
  let listItems = []
  let listOrdered = false

  function flushList(attachCitations = false) {
    if (!listItems.length) return
    const Tag = listOrdered ? 'ol' : 'ul'
    elements.push(
      <Tag
        key={`list-${elements.length}`}
        className={`my-1.5 space-y-1 pl-5 ${listOrdered ? 'list-decimal' : 'list-disc'}`}
      >
        {listItems.map((item, i) => (
          <li key={i}>
            {renderInline(item)}
            {attachCitations && i === listItems.length - 1 ? citationsNode : null}
          </li>
        ))}
      </Tag>,
    )
    listItems = []
  }

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd()
    const trimmed = line.trim()
    const isLastLine = idx === lines.length - 1

    if (!trimmed) {
      flushList(false)
      return
    }
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      flushList(false)
      const level = headingMatch[1].length
      const cls = level === 1 ? 'text-base font-semibold mt-2' : level === 2 ? 'text-[15px] font-semibold mt-2' : 'text-sm font-semibold mt-1.5'
      elements.push(
        <div key={`h-${idx}`} className={cls}>
          {renderInline(headingMatch[2])}
          {isLastLine ? citationsNode : null}
        </div>,
      )
      return
    }
    const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/)
    if (ulMatch) {
      if (listItems.length && listOrdered) flushList(false)
      listOrdered = false
      listItems.push(ulMatch[1])
      if (isLastLine) flushList(true)
      return
    }
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/)
    if (olMatch) {
      if (listItems.length && !listOrdered) flushList(false)
      listOrdered = true
      listItems.push(olMatch[1])
      if (isLastLine) flushList(true)
      return
    }

    flushList(false)
    elements.push(
      <p key={`p-${idx}`} className="whitespace-pre-wrap break-words">
        {renderInline(trimmed)}
        {isLastLine ? citationsNode : null}
      </p>,
    )
  })
  flushList(Boolean(citationsNode))
  return elements
}

export default function RichMessageText({ text, citations }) {
  const raw = String(text || '')
  const segments = raw.split(/(```[\w-]*\n[\s\S]*?```)/g)

  return (
    <div className="space-y-1.5">
      {segments.map((seg, idx) => {
        const isLast = idx === segments.length - 1
        const codeMatch = seg.match(/^```([\w-]*)\n([\s\S]*?)```$/)
        if (codeMatch) {
          return (
            <Fragment key={idx}>
              <CodeBlock lang={codeMatch[1]} code={codeMatch[2].trimEnd()} />
              {isLast && citations ? <div className="pt-1">{citations}</div> : null}
            </Fragment>
          )
        }
        if (!seg.trim()) return null
        return <Fragment key={idx}>{renderBlocks(seg, isLast ? citations : null)}</Fragment>
      })}
    </div>
  )
}


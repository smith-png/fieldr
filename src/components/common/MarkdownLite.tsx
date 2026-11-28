import React from 'react'

/**
 * Tiny markdown renderer used only while the full renderer (MarkdownContent)
 * is still downloading. It covers the everyday syntax (headings, lists, bold,
 * italic, code, links, quotes, rules) with the same spacing and type as the full
 * renderer, so the swap does not move the page. React nodes only, no raw HTML.
 */

const H_CLASS: Record<number, string> = {
  1: 'font-syne font-bold text-2xl sm:text-3xl text-text mt-8 mb-4 tracking-tight first:mt-0',
  2: 'font-syne font-bold text-xl sm:text-2xl text-text mt-6 mb-3 tracking-tight first:mt-0',
  3: 'font-syne font-bold text-lg sm:text-xl text-text mt-5 mb-2.5 tracking-tight first:mt-0',
  4: 'font-syne font-bold text-base sm:text-lg text-text mt-4 mb-2 tracking-tight first:mt-0',
  5: 'font-syne font-bold text-sm sm:text-base text-text mt-3 mb-1.5 tracking-tight first:mt-0',
  6: 'font-syne font-bold text-xs sm:text-sm text-text uppercase tracking-wider mt-3 mb-1.5 first:mt-0'
}

const LINK_CLASS =
  'text-accent-bright underline decoration-accent-bright/50 underline-offset-4 font-normal break-words'
const CODE_CLASS =
  'font-mono text-xs px-1.5 py-0.5 rounded bg-surface-2 border border-border text-accent-bright'

// Same idea as the full renderer: only web, mail, phone, relative and hash links.
const SAFE_HREF = /^(https?:|mailto:|tel:|\/|#)/i

const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g

function renderInline(text: string, keyBase: string): React.ReactNode[] {
  const parts = text.split(INLINE)
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`
    if (!part) return null
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      return <strong key={key}>{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={key} className={CODE_CLASS}>
          {part.slice(1, -1)}
        </code>
      )
    }
    if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) {
      if (part.length > 2) return <em key={key}>{part.slice(1, -1)}</em>
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link && SAFE_HREF.test(link[2])) {
      return (
        <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          {link[1]}
        </a>
      )
    }
    return <React.Fragment key={key}>{part}</React.Fragment>
  })
}

function withBreaks(lines: string[], keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  lines.forEach((line, i) => {
    if (i > 0) out.push(<br key={`${keyBase}-br-${i}`} />)
    out.push(...renderInline(line, `${keyBase}-l${i}`))
  })
  return out
}

export const MarkdownLite: React.FC<{ content: string; className?: string }> = ({
  content,
  className = ''
}) => {
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let para: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  let quote: string[] = []
  let n = 0

  const flushPara = () => {
    if (para.length === 0) return
    blocks.push(
      <p
        key={`b${n++}`}
        className="font-sans font-light mb-4 last:mb-0 leading-relaxed text-text/85 break-words"
      >
        {withBreaks(para, `p${n}`)}
      </p>
    )
    para = []
  }
  const flushList = () => {
    if (!list) return
    const Tag = list.ordered ? 'ol' : 'ul'
    blocks.push(
      <Tag
        key={`b${n++}`}
        className={`${list.ordered ? 'list-decimal' : 'list-disc'} pl-6 mb-4 space-y-1.5 font-sans font-light text-text/85`}
      >
        {list.items.map((item, i) => (
          <li key={i} className="leading-relaxed break-words">
            {renderInline(item, `li${n}-${i}`)}
          </li>
        ))}
      </Tag>
    )
    list = null
  }
  const flushQuote = () => {
    if (quote.length === 0) return
    blocks.push(
      <blockquote
        key={`b${n++}`}
        className="border-l-2 border-accent-bright/60 pl-4 py-1 my-4 italic text-muted font-sans font-light bg-surface-2/40 rounded-r-lg"
      >
        {withBreaks(quote, `q${n}`)}
      </blockquote>
    )
    quote = []
  }
  const flushAll = () => {
    flushPara()
    flushList()
    flushQuote()
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    if (line.trim() === '') {
      flushAll()
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flushAll()
      const level = heading[1].length
      const Tag = `h${level}` as 'h1'
      blocks.push(
        <Tag key={`b${n++}`} className={H_CLASS[level]}>
          {renderInline(heading[2], `h${n}`)}
        </Tag>
      )
      continue
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushAll()
      blocks.push(<hr key={`b${n++}`} className="border-border my-6" />)
      continue
    }
    const quoteLine = /^>\s?(.*)$/.exec(line)
    if (quoteLine) {
      flushPara()
      flushList()
      quote.push(quoteLine[1])
      continue
    }
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line)
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      flushPara()
      flushQuote()
      const ordered = Boolean(numbered)
      if (list && list.ordered !== ordered) flushList()
      if (!list) list = { ordered, items: [] }
      list.items.push((bullet ?? numbered)![1])
      continue
    }
    flushList()
    flushQuote()
    para.push(line)
  }
  flushAll()

  return (
    <div className={`text-base text-text/85 leading-relaxed font-sans ${className}`}>{blocks}</div>
  )
}

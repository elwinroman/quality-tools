import { Maximize2 } from 'lucide-react'
import { useState } from 'react'
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter'
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql'

import { CopyCode } from '@/components/editor-option/CopyCode'
import { Badge, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui'
import { cn } from '@/lib/utils'

import type { ObjectQueryPerformance } from '../models/sql-diagnostics.models'
import { formatNumber } from '../utilities/window.util'

SyntaxHighlighter.registerLanguage('sql', sql)

function createSqlSyntaxStyle(baseColor: string, fontSize: string, lineHeight: string): Record<string, React.CSSProperties> {
  return {
    'code[class*="language-"]': {
      color: baseColor,
      background: 'transparent',
      fontFamily: 'var(--font-fira), ui-monospace, monospace',
      fontSize,
      lineHeight,
      fontWeight: 400,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    },
    'pre[class*="language-"]': {
      margin: 0,
      padding: 0,
      background: 'transparent',
      overflow: 'visible',
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
    },
    comment: { color: 'var(--sql-comment)', fontStyle: 'italic' },
    keyword: { color: 'var(--sql-keyword)', fontWeight: 500 },
    boolean: { color: 'var(--sql-keyword)', fontWeight: 500 },
    number: { color: 'var(--sql-number)' },
    string: { color: 'var(--sql-string)' },
    operator: { color: 'var(--muted)' },
    punctuation: { color: 'var(--muted)' },
    function: { color: baseColor, fontWeight: 400 },
    parameter: { color: 'var(--sql-number)' },
  }
}

const SQL_PREVIEW_SYNTAX_STYLE = createSqlSyntaxStyle('var(--secondary)', '10px', '1.35')
const SQL_MODAL_SYNTAX_STYLE = createSqlSyntaxStyle('var(--primary)', '11px', '1.5')

const SQL_PRE_STYLE: React.CSSProperties = {
  margin: 0,
  padding: 0,
  background: 'transparent',
  fontFamily: 'var(--font-fira), ui-monospace, monospace',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
}

interface Props {
  query: ObjectQueryPerformance
}

/**
 * Celda de sentencia SQL: preview compacto con resaltado y modal con el SQL
 * completo (resaltado, con scroll y copia al portapapeles).
 */
export function SqlSentenceCell({ query }: Props) {
  const [open, setOpen] = useState(false)
  const sqlText = query.querySqlText.trim()

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group block w-[320px] max-w-[320px] text-left"
        title="Ver sentencia SQL completa"
      >
        <div className="border-border bg-background-paper group-hover:border-primary/40 relative h-8 overflow-hidden rounded-sm border px-2 py-0.5 transition-colors">
          <SyntaxHighlighter language="sql" style={SQL_PREVIEW_SYNTAX_STYLE} customStyle={SQL_PRE_STYLE} PreTag="div" wrapLongLines>
            {sqlText}
          </SyntaxHighlighter>
          <div className="from-background-paper pointer-events-none absolute inset-x-0 bottom-0 h-2 bg-gradient-to-t to-transparent" />
        </div>

        <div className="text-secondary mt-1 flex items-center justify-between gap-2 text-[10px]">
          <span className="truncate font-mono">
            query_text_id {query.queryTextId} · {query.queryHash}
          </span>
          <span className="text-primary/70 group-hover:text-primary flex shrink-0 items-center gap-1">
            <Maximize2 size={10} />
            Ver SQL
          </span>
        </div>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] w-[min(900px,calc(100vw-2rem))] sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Sentencia SQL
              <Badge variant="outline" size="sm">
                T-SQL
              </Badge>
            </DialogTitle>
            <DialogDescription className="font-mono text-[11px]">
              query_text_id {query.queryTextId} · {query.queryHash}
            </DialogDescription>
          </DialogHeader>

          <div className="border-border bg-background-paper max-h-[62vh] overflow-auto rounded-sm border p-3">
            <SyntaxHighlighter language="sql" style={SQL_MODAL_SYNTAX_STYLE} customStyle={SQL_PRE_STYLE} PreTag="div" wrapLongLines>
              {sqlText}
            </SyntaxHighlighter>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-secondary text-[11px]">{formatNumber(query.executionCount)} ejecuciones</span>
            <CopyCode text={sqlText} className={cn('bg-action-hover/60')} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

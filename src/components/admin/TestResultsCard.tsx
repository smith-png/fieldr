import { useEffect, useMemo, useState } from 'react'
import { CaretDown, CheckCircle, MinusCircle, TestTube, XCircle } from '@phosphor-icons/react'
import type { TestCaseStatus, TestFileResult, TestReport } from '../../lib/testReport'
import {
  ADMIN_CARD,
  ADMIN_CARD_HEADER,
  ADMIN_CARD_TITLE,
  ADMIN_COUNT_PILL,
  ADMIN_TABLE_SHELL,
  ADMIN_WELL
} from './adminStyles'

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; report: TestReport }

function formatRunTime(iso: string | null): string {
  if (!iso) return 'Unknown'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown'
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function formatAge(iso: string | null): string {
  if (!iso) return ''
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 0) return ''
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 60) return `${Math.max(minutes, 1)} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.floor(hours / 24)} days ago`
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

function StatusIcon({ status }: { status: TestCaseStatus }) {
  if (status === 'passed') {
    return <CheckCircle size={16} weight="fill" className="text-accent-bright shrink-0" aria-hidden="true" />
  }
  if (status === 'failed') {
    return <XCircle size={16} weight="fill" className="text-error shrink-0" aria-hidden="true" />
  }
  return <MinusCircle size={16} weight="regular" className="text-muted shrink-0" aria-hidden="true" />
}

const STATUS_LABEL: Record<TestCaseStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  skipped: 'Skipped'
}

function TestFileRow({ file }: { file: TestFileResult }) {
  const failed = file.tests.filter((t) => t.status === 'failed').length
  const passed = file.tests.filter((t) => t.status === 'passed').length
  const [open, setOpen] = useState(failed > 0)
  const shortName = file.file.replace(/^src\//, '')

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[48px] flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer hover:bg-surface-2/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {failed > 0 ? (
            <XCircle size={18} weight="fill" className="text-error shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle size={18} weight="fill" className="text-accent-bright shrink-0" aria-hidden="true" />
          )}
          <span className="text-sm font-medium text-text truncate">{shortName}</span>
        </span>
        <span className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums text-muted">
            {failed > 0 ? `${failed} failed, ` : ''}
            {passed} passed
          </span>
          <CaretDown
            size={14}
            weight="bold"
            aria-hidden="true"
            className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {open && (
        <ul className="px-4 pb-3 space-y-1">
          {file.tests.map((test, index) => (
            <li key={`${test.name}-${index}`} className="py-1.5">
              <div className="flex items-start gap-2.5">
                <StatusIcon status={test.status} />
                <span className="text-sm text-text flex-1 min-w-0 break-words">{test.name}</span>
                <span className="text-xs text-muted shrink-0">{STATUS_LABEL[test.status]}</span>
                <span className="text-xs font-mono tabular-nums text-muted shrink-0 w-12 text-right">
                  {test.durationMs} ms
                </span>
              </div>
              {test.status === 'failed' && test.error && (
                <pre className="mt-2 ml-6 p-3 rounded-xl bg-error/10 border border-border text-xs font-mono text-error whitespace-pre-wrap break-words">
                  {test.error}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TestResultsCard() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })

  useEffect(() => {
    let cancelled = false
    import('../../generated/testResults')
      .then((m) => {
        if (!cancelled) setState({ kind: 'ready', report: m.testReport })
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [])

  const report = state.kind === 'ready' ? state.report : null
  const hasResults = report !== null && report.status === 'ok' && report.total > 0
  const allPassing = hasResults && report.failed === 0

  const badge = useMemo(() => {
    if (!hasResults || !report) return { text: 'No results', tone: 'text-muted' }
    if (report.failed > 0) return { text: `${report.failed} failing`, tone: 'text-error' }
    return { text: 'All passing', tone: 'text-accent-bright' }
  }, [hasResults, report])

  return (
    <section className={ADMIN_CARD} aria-labelledby="test-results-title">
      <div className={ADMIN_CARD_HEADER}>
        <div className="flex items-center gap-2.5">
          <TestTube size={22} weight="regular" className="text-muted" aria-hidden="true" />
          <h2 id="test-results-title" className={ADMIN_CARD_TITLE}>
            Automated tests
          </h2>
        </div>
        {state.kind === 'ready' && (
          <span
            className={`inline-flex items-center gap-1.5 self-start sm:self-auto px-3 h-7 rounded-full bg-surface-2 border border-border text-xs font-medium ${badge.tone}`}
          >
            {allPassing ? (
              <CheckCircle size={14} weight="fill" aria-hidden="true" />
            ) : hasResults ? (
              <XCircle size={14} weight="fill" aria-hidden="true" />
            ) : (
              <MinusCircle size={14} weight="regular" aria-hidden="true" />
            )}
            {badge.text}
          </span>
        )}
      </div>

      {state.kind === 'loading' && <p className="text-sm text-muted">Loading test results...</p>}

      {state.kind === 'error' && (
        <p className="text-sm text-muted">Could not load the test results. Try reloading the page.</p>
      )}

      {report && !hasResults && (
        <p className="text-sm text-muted">
          {report.note ?? 'No test results are available for this build.'}
        </p>
      )}

      {report && hasResults && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Passed', value: report.passed },
              { label: 'Failed', value: report.failed },
              { label: 'Skipped', value: report.skipped },
              { label: 'Run time', value: formatSeconds(report.durationMs) }
            ].map((item) => (
              <div key={item.label} className={`${ADMIN_WELL} px-4 py-3`}>
                <div className="text-xs text-muted">{item.label}</div>
                <div className="text-xl font-semibold tabular-nums text-text">{item.value}</div>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Last run {formatRunTime(report.generatedAt)}
            {formatAge(report.generatedAt) ? ` (${formatAge(report.generatedAt)})` : ''}
            {report.commit ? `, commit ${report.commit}` : ''}. These results are recorded during each
            deploy and are not a live check. The SQL tests for the auction functions are run manually in
            Supabase.
          </p>

          <div className={ADMIN_TABLE_SHELL}>
            {report.files.map((file) => (
              <TestFileRow key={file.file} file={file} />
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted">
            <span className={ADMIN_COUNT_PILL}>{report.files.length}</span>
            test files, {report.total} tests
          </div>
        </>
      )}
    </section>
  )
}

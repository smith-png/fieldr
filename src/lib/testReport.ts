export type TestCaseStatus = 'passed' | 'failed' | 'skipped'

export interface TestCaseResult {
  name: string
  status: TestCaseStatus
  durationMs: number
  error?: string
}

export interface TestFileResult {
  file: string
  tests: TestCaseResult[]
}

export interface TestReport {
  status: 'ok' | 'unavailable'
  generatedAt: string | null
  commit: string | null
  durationMs: number
  total: number
  passed: number
  failed: number
  skipped: number
  files: TestFileResult[]
  note?: string
}

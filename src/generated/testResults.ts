// Placeholder. The build step (scripts/generate-test-report.mjs) overwrites this file
// with the latest automated test results before every `vite build`.
import type { TestReport } from '../lib/testReport'

export const testReport: TestReport = {
  status: 'unavailable',
  generatedAt: null,
  commit: null,
  durationMs: 0,
  total: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  files: [],
  note: 'No test run has been recorded yet.'
}

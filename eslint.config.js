// typescript-eslint does not support TypeScript 7 yet (it needs the TS 6 JS API),
// while the project builds with TypeScript 7. Until typescript-eslint supports
// TS 7, point only this ESLint process at @typescript/typescript6.
// This does not change the typescript version used by tsc or vite.
import { createRequire } from 'node:module'

const nodeRequire = createRequire(import.meta.url)
const Module = nodeRequire('node:module')
const originalResolve = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
  if (request === 'typescript') {
    return originalResolve.call(this, '@typescript/typescript6', ...rest)
  }
  return originalResolve.call(this, request, ...rest)
}

const { default: js } = await import('@eslint/js')
const { default: reactHooks } = await import('eslint-plugin-react-hooks')
const { defineConfig, globalIgnores } = await import('eslint/config')
const { default: tseslint } = await import('typescript-eslint')

export default defineConfig([
  globalIgnores(['dist', 'node_modules', 'coverage']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn'
    }
  }
])

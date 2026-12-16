// Post-build script: generates static route HTML files (dist/<route>/index.html)
// from dist/index.html using the shared route SEO config in src/lib/seoRoutes.ts.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(rootDir, 'dist')
const distIndexPath = path.join(distDir, 'index.html')

const { module: seoModule } = await runnerImport(
  path.join(rootDir, 'src', 'lib', 'seoRoutes.ts')
)

const { FIXED_SEO_ROUTES, applySeoToHtml, getCanonicalUrl } = seoModule
const baseHtml = readFileSync(distIndexPath, 'utf8')

const generated = []

for (const route of FIXED_SEO_ROUTES) {
  const html = applySeoToHtml(baseHtml, {
    title: route.title,
    description: route.description,
    icon: route.icon,
    url: getCanonicalUrl(route.path),
    noindex: route.noindex
  })

  if (route.path === '/') {
    writeFileSync(distIndexPath, html, 'utf8')
    generated.push({ file: 'dist/index.html', title: route.title })
  } else {
    const cleanRel = route.path.replace(/^\/+/, '').replace(/\/+$/, '')
    const routeDir = path.join(distDir, cleanRel)
    mkdirSync(routeDir, { recursive: true })
    const outPath = path.join(routeDir, 'index.html')
    writeFileSync(outPath, html, 'utf8')
    generated.push({ file: `dist/${cleanRel}/index.html`, title: route.title })
  }
}

console.log(`[og-pages] generated ${generated.length} HTML files:`)
for (const entry of generated) {
  console.log(`  - ${entry.file} -> ${entry.title}`)
}

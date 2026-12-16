// Generates 600x600 OpenGraph square PNG icons in public/images/og/ from SVGs.
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Resvg } from '@resvg/resvg-js'
import {
  ClipboardText,
  Cube,
  FilmReel,
  GridFour,
  Info,
  Trophy,
  User,
  UserPlus,
  UsersThree
} from '@phosphor-icons/react'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(rootDir, 'public', 'images', 'og')

const BG_COLOR = '#395F3D'
const FG_COLOR = '#F0F2EE'
const SIZE = 600
const ICON_BOX = 312
const ICON_OFFSET = (SIZE - ICON_BOX) / 2
const FIELDR_MARK_PATH = 'M19 16H46V23.5H28.5V29.5H41V36.5H28.5V48H19V16Z'

function buildHomeSvg() {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`,
    `  <rect width="${SIZE}" height="${SIZE}" fill="${BG_COLOR}" />`,
    `  <g transform="translate(-25, -20) scale(10)">`,
    `    <path d="${FIELDR_MARK_PATH}" fill="${FG_COLOR}" />`,
    '  </g>',
    '</svg>'
  ].join('\n')
}

function buildPhosphorSvg(IconComponent) {
  const iconSvg = renderToStaticMarkup(
    React.createElement(IconComponent, {
      size: ICON_BOX,
      weight: 'bold',
      color: FG_COLOR
    })
  )
  const positioned = iconSvg.replace(
    '<svg ',
    `<svg x="${ICON_OFFSET}" y="${ICON_OFFSET}" `
  )

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`,
    `  <rect width="${SIZE}" height="${SIZE}" fill="${BG_COLOR}" />`,
    `  ${positioned}`,
    '</svg>'
  ].join('\n')
}

const ICONS = [
  ['home', () => buildHomeSvg()],
  ['teams', () => buildPhosphorSvg(UsersThree)],
  ['results', () => buildPhosphorSvg(Trophy)],
  ['rosters', () => buildPhosphorSvg(ClipboardText)],
  ['players', () => buildPhosphorSvg(User)],
  ['register', () => buildPhosphorSvg(UserPlus)],
  ['reels', () => buildPhosphorSvg(FilmReel)],
  ['cube', () => buildPhosphorSvg(Cube)],
  ['1024', () => buildPhosphorSvg(GridFour)],
  ['info', () => buildPhosphorSvg(Info)]
]

mkdirSync(outDir, { recursive: true })

for (const [name, makeSvg] of ICONS) {
  const svg = makeSvg()
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: SIZE }
  })
  const pngBuffer = resvg.render().asPng()
  const outPath = path.join(outDir, `${name}.png`)
  writeFileSync(outPath, pngBuffer)
  const bytes = statSync(outPath).size
  if (bytes > 100 * 1024) {
    throw new Error(`${name}.png exceeded 100 KB (${bytes} bytes)`)
  }
  console.log(`[og-icons] wrote public/images/og/${name}.png (${bytes} bytes)`)
}

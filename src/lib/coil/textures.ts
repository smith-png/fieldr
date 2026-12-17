import * as THREE from 'three'
import type { SnakePalette } from './types'

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D | null
} {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d') }
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = Math.max(1, anisotropy)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

export function createGrassTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512
  const { canvas, ctx } = makeCanvas(size, size)
  if (ctx) {
    ctx.fillStyle = '#5D7F44'
    ctx.fillRect(0, 0, size, size)

    // Subtle wide lawn stripes
    ctx.fillStyle = 'rgba(116, 150, 82, 0.14)'
    for (let x = 0; x < size; x += 64) {
      ctx.fillRect(x, 0, 32, size)
    }

    // Dappled afternoon grass blades & clover speckles
    let seed = 1337
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let i = 0; i < 4200; i += 1) {
      const x = rand() * size
      const y = rand() * size
      const w = 1.5 + rand() * 3.5
      const h = 4 + rand() * 8
      const tone = rand()
      if (tone < 0.35) {
        ctx.fillStyle = 'rgba(72, 102, 50, 0.35)'
      } else if (tone < 0.72) {
        ctx.fillStyle = 'rgba(126, 159, 86, 0.28)'
      } else {
        ctx.fillStyle = 'rgba(155, 178, 104, 0.18)'
      }
      ctx.fillRect(x, y, w, h)
    }

    // Soft sun-warmed variation patches
    for (let i = 0; i < 24; i += 1) {
      const x = rand() * size
      const y = rand() * size
      const r = 28 + rand() * 56
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, 'rgba(182, 194, 114, 0.12)')
      grad.addColorStop(1, 'rgba(182, 194, 114, 0)')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return finalizeTexture(canvas, 18, 18, anisotropy, true)
}

export function createStoneTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256
  const { canvas, ctx } = makeCanvas(size, size)
  if (ctx) {
    ctx.fillStyle = '#D5CCB9'
    ctx.fillRect(0, 0, size, size)

    let seed = 4242
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let i = 0; i < 2000; i += 1) {
      const x = rand() * size
      const y = rand() * size
      const s = 1 + rand() * 3
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(255, 249, 236, 0.16)' : 'rgba(130, 118, 96, 0.14)'
      ctx.fillRect(x, y, s, s)
    }

    // Subtle stone bevel border
    ctx.strokeStyle = 'rgba(110, 99, 82, 0.25)'
    ctx.lineWidth = 4
    ctx.strokeRect(2, 2, size - 4, size - 4)
  }
  return finalizeTexture(canvas, 1, 1, anisotropy, true)
}

export function createWallMasonryTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512
  const h = 256
  const { canvas, ctx } = makeCanvas(w, h)
  if (ctx) {
    ctx.fillStyle = '#BFB5A0'
    ctx.fillRect(0, 0, w, h)

    const rows = 4
    const rowH = h / rows
    const cols = 6
    const colW = w / cols

    let seed = 9191
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }

    for (let r = 0; r < rows; r += 1) {
      const offset = (r % 2) * (colW * 0.5)
      for (let c = -1; c <= cols; c += 1) {
        const bx = c * colW + offset
        const by = r * rowH
        const shade = Math.round((rand() - 0.5) * 18)
        const baseR = 207 + shade
        const baseG = 197 + shade
        const baseB = 176 + shade
        ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`
        ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4)

        // Subtle highlight edge on top of block
        ctx.fillStyle = 'rgba(255, 250, 240, 0.16)'
        ctx.fillRect(bx + 2, by + 2, colW - 4, 3)
      }
    }

    // Fine stone grain
    for (let i = 0; i < 2400; i += 1) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(92, 82, 66, 0.12)' : 'rgba(250, 245, 232, 0.1)'
      ctx.fillRect(rand() * w, rand() * h, 2, 2)
    }
  }
  return finalizeTexture(canvas, 28, 1, anisotropy, true)
}

export function createWaterTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256
  const { canvas, ctx } = makeCanvas(size, size)
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      10,
      size * 0.5,
      size * 0.5,
      size * 0.5
    )
    grad.addColorStop(0, '#6CA29F')
    grad.addColorStop(0.55, '#4F8787')
    grad.addColorStop(1, '#3D6F72')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)

    ctx.strokeStyle = 'rgba(220, 242, 240, 0.18)'
    ctx.lineWidth = 1.5
    for (let r = 24; r < size * 0.48; r += 22) {
      ctx.beginPath()
      ctx.arc(size * 0.5, size * 0.5, r, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  return finalizeTexture(canvas, 1, 1, anisotropy, true)
}

export function createSnakeScaleTexture(
  palette: SnakePalette,
  anisotropy: number
): THREE.CanvasTexture {
  const w = 256
  const h = 256
  const { canvas, ctx } = makeCanvas(w, h)
  if (ctx) {
    // v (vertical in canvas) wraps around cross-section:
    // y=0 & y=h are ventral belly, y=h/2 is dorsal spine
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, palette.bellyHex)
    grad.addColorStop(0.2, palette.bodyHex)
    grad.addColorStop(0.5, palette.bodyHex)
    grad.addColorStop(0.8, palette.bodyHex)
    grad.addColorStop(1, palette.bellyHex)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // Subtle dorsal saddle bands across the back (middle band of v)
    ctx.fillStyle = palette.patternHex
    ctx.globalAlpha = 0.55
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath()
      ctx.ellipse(x + 32, h * 0.5, 16, h * 0.22, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    // Crisp overlapping diamond scales across the body
    const cols = 12
    const rows = 12
    const cellW = w / cols
    const cellH = h / rows

    for (let r = -1; r <= rows; r += 1) {
      const yCenter = (r + 0.5) * cellH
      const normDorsal = Math.abs(yCenter / h - 0.5) * 2
      if (normDorsal > 0.78) continue
      const rowOffset = (r % 2) * (cellW * 0.5)
      for (let c = -1; c <= cols; c += 1) {
        const cx = c * cellW + rowOffset
        const cy = yCenter
        ctx.globalAlpha = 0.22
        ctx.strokeStyle = palette.patternHex
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(cx, cy - cellH * 0.52)
        ctx.lineTo(cx + cellW * 0.52, cy)
        ctx.lineTo(cx, cy + cellH * 0.52)
        ctx.lineTo(cx - cellW * 0.52, cy)
        ctx.closePath()
        ctx.stroke()

        // Subtle warm highlight at front edge of each scale
        ctx.globalAlpha = 0.14
        ctx.fillStyle = '#FFFDF5'
        ctx.beginPath()
        ctx.arc(cx + cellW * 0.14, cy, cellW * 0.12, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Ventral belly scutes (horizontal bars along y=0 and y=h)
    ctx.globalAlpha = 0.2
    ctx.fillStyle = palette.patternHex
    for (let x = 0; x < w; x += 24) {
      ctx.fillRect(x, 0, 2, h * 0.15)
      ctx.fillRect(x, h * 0.85, 2, h * 0.15)
    }
    ctx.globalAlpha = 1
  }
  return finalizeTexture(canvas, 1, 1, anisotropy, true)
}

export function createNameLabelTexture(
  name: string,
  accentHex: string
): { texture: THREE.CanvasTexture; aspect: number } {
  const height = 64
  const probe = makeCanvas(16, 16)
  let textW = 120
  if (probe.ctx) {
    probe.ctx.font = '600 28px "DM Sans", system-ui, sans-serif'
    textW = Math.ceil(probe.ctx.measureText(name).width)
  }
  const width = Math.max(128, Math.min(360, textW + 56))
  const { canvas, ctx } = makeCanvas(width, height)

  if (ctx) {
    const r = 14
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = 'rgba(20, 24, 19, 0.78)'
    ctx.beginPath()
    ctx.roundRect(4, 8, width - 8, height - 16, r)
    ctx.fill()

    ctx.strokeStyle = 'rgba(244, 242, 232, 0.22)'
    ctx.lineWidth = 2
    ctx.stroke()

    // Color marker dot
    ctx.fillStyle = accentHex
    ctx.beginPath()
    ctx.arc(24, height * 0.5, 6.5, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#F7F5EE'
    ctx.font = '600 26px "DM Sans", system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(name, 38, height * 0.5 + 1, width - 52)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return { texture, aspect: width / height }
}

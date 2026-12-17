import { useEffect, useRef } from 'react'
import {
  ARENA_RADIUS,
  FOUNTAIN_RADIUS,
  SNAKE_PALETTES,
  type FruitItem,
  type SnakeRenderPose
} from '../../lib/coil/types'

interface CoilMinimapProps {
  poses: readonly SnakeRenderPose[]
  fruits: readonly FruitItem[]
  localPlayerId: string
}

export function CoilMinimap({
  poses,
  fruits,
  localPlayerId
}: CoilMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cssSize = canvas.clientWidth || 120
    const pxSize = Math.round(cssSize * dpr)
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize
      canvas.height = pxSize
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssSize, cssSize)

    const cx = cssSize * 0.5
    const cy = cssSize * 0.5
    const mapR = cssSize * 0.46
    const scale = mapR / ARENA_RADIUS

    // Courtyard turf circle
    ctx.fillStyle = 'rgba(26, 36, 24, 0.86)'
    ctx.beginPath()
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2)
    ctx.fill()

    // Subtle stone cross-paths
    ctx.strokeStyle = 'rgba(227, 218, 200, 0.14)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(cx - mapR, cy)
    ctx.lineTo(cx + mapR, cy)
    ctx.moveTo(cx, cy - mapR)
    ctx.lineTo(cx, cy + mapR)
    ctx.stroke()

    // Courtyard stone wall ring
    ctx.strokeStyle = 'rgba(227, 218, 200, 0.48)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2)
    ctx.stroke()

    // Central fountain obstacle
    const fR = FOUNTAIN_RADIUS * scale
    ctx.fillStyle = 'rgba(130, 178, 176, 0.42)'
    ctx.beginPath()
    ctx.arc(cx, cy, fR, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(227, 218, 200, 0.65)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // Fruit dots (subtle warm specks)
    for (let i = 0; i < fruits.length; i += 1) {
      const f = fruits[i]
      const fx = cx + f.x * scale
      const fy = cy + f.z * scale
      ctx.fillStyle = f.isDrop
        ? 'rgba(243, 198, 108, 0.8)'
        : 'rgba(235, 224, 198, 0.36)'
      ctx.fillRect(fx - 1, fy - 1, f.isDrop ? 2.4 : 1.6, f.isDrop ? 2.4 : 1.6)
    }

    // Remote / bot snakes
    for (let i = 0; i < poses.length; i += 1) {
      const p = poses[i]
      if (!p.alive || p.id === localPlayerId) continue
      const pal = SNAKE_PALETTES[p.colorIndex % SNAKE_PALETTES.length]
      const sx = cx + p.headX * scale
      const sy = cy + p.headZ * scale
      ctx.fillStyle = pal.hudHex
      ctx.beginPath()
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }

    // Local player dot + direction indicator
    const local = poses.find((p) => p.id === localPlayerId)
    if (local && local.alive) {
      const pal = SNAKE_PALETTES[local.colorIndex % SNAKE_PALETTES.length]
      const px = cx + local.headX * scale
      const py = cy + local.headZ * scale

      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(local.angle)
      ctx.fillStyle = '#FFFFFF'
      ctx.beginPath()
      ctx.moveTo(6.2, 0)
      ctx.lineTo(-3.6, -3.6)
      ctx.lineTo(-2.1, 0)
      ctx.lineTo(-3.6, 3.6)
      ctx.closePath()
      ctx.fill()

      ctx.fillStyle = pal.hudHex
      ctx.beginPath()
      ctx.arc(-0.5, 0, 2.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }, [poses, fruits, localPlayerId])

  return (
    <div className="rounded-2xl bg-[#161B15]/88 p-1.5 shadow-lg border border-[#EAE4D3]/15">
      <canvas
        ref={canvasRef}
        aria-label="Courtyard minimap"
        className="block h-[104px] w-[104px] sm:h-[126px] sm:w-[126px]"
      />
    </div>
  )
}

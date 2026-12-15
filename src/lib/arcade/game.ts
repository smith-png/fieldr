import * as T from 'three'

export type ArcadeMode = 'toss' | 'nets' | 'rally'
export type CoinSide = 'Heads' | 'Tails'
type Say = (title: string, detail?: string) => void

const store = (key: string, value?: number): number => {
  try {
    if (value === undefined) return Number(localStorage.getItem(key)) || 0
    localStorage.setItem(key, String(value))
  } catch {
    // storage unavailable: best scores are not kept
  }
  return value ?? 0
}

interface Delivery {
  t: number
  dur: number
  line: number
  done: boolean
  swung?: boolean
  bowled?: boolean
  after: number
  v?: T.Vector3
}

export function createArcade(host: HTMLElement, mode: ArcadeMode, say: Say) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.domElement.style.display = 'block'
  host.appendChild(renderer.domElement)

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene = new T.Scene()
  scene.background = new T.Color(0x121212)
  scene.fog = new T.Fog(0x121212, 14, 30)
  const cam = new T.PerspectiveCamera(50, 1, 0.1, 60)
  scene.add(new T.HemisphereLight(0xf0f2ee, 0x1d2b1e, 1.3))
  const sun = new T.DirectionalLight(0xfff1d0, 2.2)
  sun.position.set(3, 9, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 10, bottom: -10 })
  scene.add(sun)

  const owned: { dispose(): void }[] = []
  const own = <O extends { dispose(): void }>(o: O) => {
    owned.push(o)
    return o
  }
  const mat = (color: number, extra: T.MeshStandardMaterialParameters = {}) =>
    own(new T.MeshStandardMaterial({ color, roughness: 0.55, ...extra }))
  const mesh = (
    g: T.BufferGeometry,
    m: T.Material | T.Material[],
    x = 0,
    y = 0,
    z = 0,
    parent: T.Object3D = scene
  ) => {
    const o = new T.Mesh(own(g), m)
    o.position.set(x, y, z)
    o.castShadow = true
    parent.add(o)
    return o
  }
  const tex = (draw: (x: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    draw(c.getContext('2d')!)
    const t = own(new T.CanvasTexture(c))
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    return t
  }

  const floor = mesh(new T.PlaneGeometry(60, 60), mat(0x223524, { roughness: 0.95 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  floor.castShadow = false

  const bits: { m: T.Mesh; v: T.Vector3; life: number }[] = []
  const bitGeo = own(new T.PlaneGeometry(0.12, 0.18))
  const bitMats = [0xc88b0f, 0x047554, 0xf0f2ee, 0xb91c1c].map((color) =>
    own(new T.MeshBasicMaterial({ color, side: T.DoubleSide }))
  )
  const burst = (y: number, z: number, n = 70) => {
    if (still) return
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(bitGeo, bitMats[i % 4])
      m.position.set(0, y, z)
      scene.add(m)
      const v = new T.Vector3(Math.random() * 6 - 3, Math.random() * 6 + 1, Math.random() * 4 - 2)
      bits.push({ m, v, life: 1.6 })
    }
  }

  let shake = 0
  let wait = 0
  let play = false
  const want = new T.Vector3()
  const aim = new T.Vector3()
  let update: (dt: number) => void
  let tap: (e?: PointerEvent) => void
  let onResize = () => {}
  let call: CoinSide = 'Heads'

  if (mode === 'toss') {
    want.set(0, 7, 6.5)
    aim.set(0, 1, 0)
    const face = (bg: string, ring: string, letter: string, word: string) =>
      tex((x) => {
        x.fillStyle = bg
        x.fillRect(0, 0, 512, 512)
        x.strokeStyle = ring
        x.lineWidth = 22
        x.beginPath()
        x.arc(256, 256, 215, 0, 7)
        x.stroke()
        x.fillStyle = '#121212'
        x.textAlign = 'center'
        x.font = "700 220px 'Syne', sans-serif"
        x.fillText(letter, 256, 310)
        x.font = "700 58px 'Syne', sans-serif"
        x.fillText(word, 256, 400)
      })
    const geo = new T.CylinderGeometry(1.25, 1.25, 0.22, 64)
    geo.rotateY(Math.PI / 2)
    const metal = { metalness: 0.55, roughness: 0.35 }
    const coin = mesh(
      geo,
      [
        mat(0x9a6c0b, metal),
        mat(0xffffff, { ...metal, map: face('#d99a18', '#8f6408', 'F', 'Heads') }),
        mat(0xffffff, { ...metal, map: face('#CBD1CB', '#395F3D', 'T', 'Tails') })
      ],
      0,
      0.11,
      0
    )
    let flight: { t: number; tails: number; from: number } | null = null
    say('Call it', 'Pick a side, then tap to flip.')
    tap = () => {
      if (flight) return
      const tails = crypto.getRandomValues(new Uint8Array(1))[0] & 1
      flight = { t: 0, tails, from: coin.rotation.x % (Math.PI * 2) }
      say('In the air')
    }
    update = (dt) => {
      if (!flight) return
      flight.t += dt / (still ? 0.2 : 2)
      const t = Math.min(1, flight.t)
      const end = Math.PI * (14 + flight.tails)
      coin.rotation.x = flight.from + (end - flight.from) * (1 - (1 - t) ** 2)
      const bounce = t > 0.85 ? Math.abs(Math.sin((t - 0.85) * 40)) * (1 - t) * 2 : 0
      coin.position.y = 0.11 + Math.sin(Math.PI * t) * 4 + bounce
      if (t === 1) {
        const side: CoinSide = flight.tails ? 'Tails' : 'Heads'
        say(side, side === call ? 'The call wins.' : 'The call loses.')
        burst(0.5, 0, 50)
        shake = 0.12
        flight = null
      }
    }
  } else if (mode === 'nets') {
    want.set(0, 3.2, 11)
    aim.set(0, 0.9, 0)
    const wood = mat(0xe8d9ad)
    const pitch = mesh(new T.BoxGeometry(2.6, 0.02, 15), mat(0x9a7f55, { roughness: 1 }), 0, 0.01, -2)
    pitch.receiveShadow = true
    mesh(new T.BoxGeometry(2.4, 0.02, 0.08), mat(0xffffff), 0, 0.03, 4)
    const stumpGeo = new T.CylinderGeometry(0.045, 0.045, 1.1, 12)
    const stumps = [-0.2, 0, 0.2].map((x) => mesh(stumpGeo, wood, x, 0.55, 4.9))
    const bails = mesh(new T.BoxGeometry(0.5, 0.06, 0.06), wood, 0, 1.13, 4.9)
    const bat = new T.Group()
    bat.position.set(0.75, 1.45, 4.2)
    scene.add(bat)
    mesh(new T.BoxGeometry(0.26, 1, 0.11), mat(0xc88b0f), 0, -0.8, 0, bat)
    mesh(new T.CylinderGeometry(0.045, 0.045, 0.4, 10), mat(0x222222), 0, -0.1, 0, bat)
    const ball = mesh(new T.SphereGeometry(0.13, 24, 16), mat(0xb91c1c, { roughness: 0.3 }))
    ball.visible = false

    let runs = 0
    let balls = 0
    let swing = 0
    let d: Delivery | null = null
    const stand = () => {
      stumps.forEach((s, i) => {
        s.position.set((i - 1) * 0.2, 0.55, 4.9)
        s.rotation.set(0, 0, 0)
      })
      bails.position.set(0, 1.13, 4.9)
      bails.rotation.set(0, 0, 0)
    }
    const result = (text: string, r: number | 'W') => {
      d!.done = true
      d!.bowled = text === 'Bowled'
      balls++
      if (r !== 'W') runs += r
      wait = 1.5
      if (r === 6) {
        burst(3, 1)
        shake = 0.15
      }
      if (r === 'W' || balls === 6) {
        play = false
        const best = store('fieldr-nets-best')
        if (runs > best) {
          store('fieldr-nets-best', runs)
          burst(3, 2)
        }
        say(text, `${runs} from ${balls}. Best ${Math.max(best, runs)}. Tap to bat again.`)
      } else say(text, `${runs} runs, ${6 - balls} balls left`)
    }
    say('Six balls', 'Tap to start. Swing as the ball reaches the line.')
    tap = () => {
      if (!play) {
        if (wait > 0) return
        play = true
        runs = balls = 0
        d = null
        wait = 0.8
        stand()
        say('Watch the ball')
        return
      }
      swing = swing || 0.001
      if (!d || d.done || d.swung || d.t < 0.35) return
      d.swung = true
      const err = (d.t - 1) * d.dur
      const a = Math.abs(err)
      const r = a < 0.04 ? 6 : a < 0.07 ? 4 : a < 0.11 ? 2 : a < 0.16 ? 1 : null
      if (r === null) {
        if (a < 0.23 && Math.random() < 0.5) {
          d.v = new T.Vector3(err < 0 ? -2 : 2, 6, -3)
          result('Caught', 'W')
        }
        return
      }
      d.v = new T.Vector3((err < 0 ? -1 : 1) * (1 + a * 30), 2 + r, -6 - r * 1.6)
      result(r === 6 ? 'Six' : r === 4 ? 'Four' : `${r} ${r === 1 ? 'run' : 'runs'}`, r)
    }
    update = (dt) => {
      if (swing) {
        swing += dt * 3.5
        if (swing >= 1) swing = 0
      }
      const s = Math.sin(swing * Math.PI)
      bat.rotation.set(-s * 1.9, 0, 0.25 + s * 0.5)
      if (play && wait <= 0 && (!d || d.done)) {
        stand()
        const dur = Math.random() < 0.25 ? 1.4 : 0.85 + Math.random() * 0.25
        d = { t: 0, dur, line: Math.random() * 2 - 1, done: false, after: 0 }
        say('', `${runs} runs, ${6 - balls} balls left`)
      }
      if (!d) return
      if (!d.done) {
        d.t += dt / d.dur
        const t = d.t
        const y = t < 0.65 ? 2.3 * (1 - (t / 0.65) ** 2) + 0.13 : 0.13 + Math.sin((t - 0.65) * 2.2) * 1.1
        ball.visible = true
        ball.position.set(d.line * 0.3, Math.max(0.13, y), -8 + 12 * t)
        if (t > 1.09) {
          const out = Math.abs(d.line) < 0.5
          result(out ? 'Bowled' : 'Dot ball', out ? 'W' : 0)
        }
        return
      }
      d.after += dt
      if (d.v) {
        d.v.y -= 9.8 * dt
        ball.position.addScaledVector(d.v, dt)
        if (ball.position.y < 0.13) {
          ball.position.y = 0.13
          d.v.y *= -0.5
        }
      } else if (d.bowled && d.after < 0.8) {
        stumps.forEach((st, i) => {
          st.rotation.x += dt * (1 + i * 0.4)
          st.rotation.z += dt * (1 - i) * 2
          st.position.y = Math.max(0.1, st.position.y - dt * 0.5)
        })
        bails.position.y += dt * (2 - d.after * 6)
        bails.rotation.z += dt * 9
        ball.position.z += dt * 2
      }
    }
  } else {
    want.set(0, 3, 9)
    aim.set(0, 2.4, 0)
    const cord = mat(0xcbd1cb)
    const long = new T.BoxGeometry(14, 0.015, 0.015)
    const short = new T.BoxGeometry(0.015, 1.05, 0.015)
    for (let i = 0; i < 8; i++) mesh(long, cord, 0, 1.4 + i * 0.15, -3)
    for (let i = -35; i <= 35; i++) mesh(short, cord, i * 0.2, 1.92, -3)
    const skin = tex((x) => {
      x.fillStyle = '#F0F2EE'
      x.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 6; i++) {
        x.strokeStyle = i % 2 ? '#395F3D' : '#C88B0F'
        x.lineWidth = 30
        x.beginPath()
        x.moveTo(i * 90, 0)
        x.bezierCurveTo(i * 90 + 150, 170, i * 90 - 90, 340, i * 90 + 60, 512)
        x.stroke()
      }
    })
    const ball = mesh(new T.SphereGeometry(0.55, 48, 32), mat(0xffffff, { map: skin }), 0, 2, 0)
    let score = 0
    let vx = 0
    let vy = 0
    let halfW = 2
    onResize = () => {
      halfW = Math.max(0.8, 4.2 * cam.aspect - 0.55)
    }
    say('Rally', `Tap the ball to serve. Best ${store('fieldr-rally-best')}`)
    tap = (e) => {
      if (wait > 0) return
      const box = renderer.domElement.getBoundingClientRect()
      const p = ball.position.clone().project(cam)
      const dx = e ? e.clientX - (box.left + ((p.x + 1) / 2) * box.width) : 0
      const dy = e ? e.clientY - (box.top + ((1 - p.y) / 2) * box.height) : 0
      if (Math.hypot(dx, dy) > box.height * 0.11 || (play && vy > 0)) return
      if (!play) {
        play = true
        score = 0
      }
      const off = Math.max(-1, Math.min(1, dx / (box.height * 0.07)))
      vy = Math.sqrt(2 * 9.8 * Math.max(0.8, Math.min(3, 5 - ball.position.y)))
      vx = -off * 2.2 + (Math.random() - 0.5)
      score++
      if (score % 10 === 0) burst(4, 0, 40)
      say(String(score), Math.abs(off) < 0.25 ? 'Clean touch' : '')
    }
    update = (dt) => {
      if (!play) {
        if (wait <= 0 && ball.position.y < 1) ball.position.set(0, 2, 0)
        return
      }
      const s = dt * (1 + Math.min(score, 60) * 0.012)
      vy -= 9.8 * s
      ball.position.x += vx * s
      ball.position.y += vy * s
      ball.rotation.z -= vx * s * 1.6
      ball.rotation.x += s * 2
      if (Math.abs(ball.position.x) > halfW) {
        ball.position.x = Math.sign(ball.position.x) * halfW
        vx *= -1
      }
      if (ball.position.y < 0.55) {
        ball.position.y = 0.55
        play = false
        wait = 1
        const best = store('fieldr-rally-best')
        if (score > best) {
          store('fieldr-rally-best', score)
          burst(3, 1)
        }
        say(
          `${score} ${score === 1 ? 'touch' : 'touches'}`,
          `Best ${Math.max(best, score)}. Tap the ball to serve.`
        )
      }
    }
  }

  const size = () => {
    const w = host.clientWidth
    const h = host.clientHeight
    renderer.setSize(w, h)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    onResize()
  }
  const onPointer = (e: PointerEvent) => tap(e)
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || e.target instanceof HTMLButtonElement) return
    e.preventDefault()
    if (!e.repeat) tap()
  }
  addEventListener('resize', size)
  addEventListener('keydown', onKey)
  renderer.domElement.addEventListener('pointerdown', onPointer)
  size()
  cam.position.copy(want)

  let last = performance.now()
  let frame = 0
  const loop = (now: number) => {
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.033))
    last = now
    wait -= dt
    update(dt)
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]
      b.life -= dt
      b.v.y -= 7 * dt
      b.m.position.addScaledVector(b.v, dt)
      b.m.rotation.x += dt * 7
      b.m.rotation.y += dt * 5
      if (b.life < 0) {
        scene.remove(b.m)
        bits.splice(i, 1)
      }
    }
    cam.position.copy(want)
    if (shake > 0.01 && !still) {
      cam.position.x += (Math.random() - 0.5) * shake
      shake *= 0.85
    }
    cam.lookAt(aim)
    renderer.render(scene, cam)
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)

  return {
    setCall(side: CoinSide) {
      call = side
    },
    dispose() {
      cancelAnimationFrame(frame)
      removeEventListener('resize', size)
      removeEventListener('keydown', onKey)
      renderer.domElement.removeEventListener('pointerdown', onPointer)
      owned.forEach((o) => o.dispose())
      sun.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}

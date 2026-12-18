import * as THREE from 'three'
import {
  createCharacterAnimationController,
  updateCharacterAnimation,
  type CharacterAnimationController,
} from './animation'
import {
  createThirdPersonCamera,
  rotateThirdPersonCamera,
  snapCameraToTarget,
  updateThirdPersonCamera,
  type ThirdPersonCameraState,
} from './camera'
import {
  loadRiggedStudentCharacter,
  type LoadedStudentCharacter,
} from './character'
import { CampusControls } from './controls'
import {
  GROUND_SIZE,
  PLAYER_BOUNDARY,
  type CampusLoadState,
  type CampusTelemetry,
} from './types'

const SKY_HORIZON_HEX = 0xdcebf6
const SKY_ZENITH_HEX = 0x4f8fd6
const START_X = 1.8
const START_Z = 0
const START_YAW = Math.PI

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return true
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    const gpu = String(gl.getParameter(param))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)
  } catch {
    return false
  }
}

function createGroundGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.fillStyle = '#B7C6AF'
    ctx.fillRect(0, 0, size, size)

    // Subtle tonal micro-variation across 1m cells
    const step = size / 5
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
    for (let gx = 0; gx < 5; gx++) {
      for (let gy = 0; gy < 5; gy++) {
        if ((gx + gy) % 2 === 0) {
          ctx.fillRect(gx * step, gy * step, step, step)
        }
      }
    }

    // 1m minor grid lines
    ctx.strokeStyle = 'rgba(42, 66, 46, 0.13)'
    ctx.lineWidth = 2
    for (let i = 1; i < 5; i++) {
      const p = i * step
      ctx.beginPath()
      ctx.moveTo(p, 0)
      ctx.lineTo(p, size)
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(0, p)
      ctx.lineTo(size, p)
      ctx.stroke()
    }

    // 5m major grid border lines
    ctx.strokeStyle = 'rgba(34, 56, 38, 0.25)'
    ctx.lineWidth = 3
    ctx.strokeRect(0, 0, size, size)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(GROUND_SIZE / 5, GROUND_SIZE / 5)
  tex.anisotropy = maxAnisotropy
  tex.needsUpdate = true
  return tex
}

function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512
  const height = 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  if (ctx) {
    // Tar asphalt base
    ctx.fillStyle = '#333840'
    ctx.fillRect(0, 0, width, height)

    // Subtle deterministic tar grain
    for (let i = 0; i < 900; i++) {
      const x = (i * 197) % width
      const y = (i * 313) % height
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)'
      ctx.fillRect(x, y, 3, 3)
    }

    // Curb / shoulder edge strips
    ctx.fillStyle = '#9BA49A'
    ctx.fillRect(0, 0, 18, height)
    ctx.fillRect(width - 18, 0, 18, height)

    ctx.fillStyle = '#E6E9E2'
    ctx.fillRect(24, 0, 8, height)
    ctx.fillRect(width - 32, 0, 8, height)

    // Dashed centerline
    ctx.fillStyle = '#ECEEE8'
    ctx.fillRect(width / 2 - 7, 48, 14, 210)
    ctx.fillRect(width / 2 - 7, 304, 14, 160)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1, GROUND_SIZE / 8)
  tex.anisotropy = maxAnisotropy
  tex.needsUpdate = true
  return tex
}

function createBlobShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, size, size)
    const half = size / 2
    const grad = ctx.createRadialGradient(
      half,
      half,
      size * 0.08,
      half,
      half,
      size * 0.48,
    )
    grad.addColorStop(0, 'rgba(15, 22, 18, 0.50)')
    grad.addColorStop(0.55, 'rgba(15, 22, 18, 0.24)')
    grad.addColorStop(1, 'rgba(15, 22, 18, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createSkyDome(): { mesh: THREE.Mesh; dispose: () => void } {
  const geo = new THREE.SphereGeometry(180, 32, 20)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(SKY_HORIZON_HEX) },
      uZenith: { value: new THREE.Color(SKY_ZENITH_HEX) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uHorizon;
      uniform vec3 uZenith;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.name = 'sky-dome'
  return {
    mesh,
    dispose: () => {
      geo.dispose()
      mat.dispose()
    },
  }
}

export interface CampusSceneOptions {
  onTelemetry?: (telemetry: CampusTelemetry) => void
  onPauseChange?: (paused: boolean) => void
  onLoadStateChange?: (state: CampusLoadState) => void
}

export class CampusScene {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cameraState: ThirdPersonCameraState
  private playerRoot = new THREE.Group()
  private character: LoadedStudentCharacter | null = null
  private animController: CharacterAnimationController | null = null
  private loadAttemptId = 0
  private controls = new CampusControls()
  private blobShadow: THREE.Mesh
  private skyDome: { mesh: THREE.Mesh; dispose: () => void }

  private disposables: Array<{ dispose: () => void }> = []
  private ro: ResizeObserver
  private isSoftwareGl: boolean
  private rafId = 0
  private timeoutId = 0
  private lastTime = performance.now()
  private disposed = false
  private hiddenPaused = false
  private contextLost = false

  private lastReportedMode: CampusTelemetry['mode'] = 'idle'
  private lastReportedSpeed = -1
  private options: CampusSceneOptions

  constructor(container: HTMLElement, options: CampusSceneOptions = {}) {
    this.container = container
    this.options = options
    this.isSoftwareGl = detectSoftwareGl()

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.04
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    )
    this.renderer.shadowMap.enabled = false

    const width = Math.max(container.clientWidth, 1)
    const height = Math.max(container.clientHeight, 1)
    this.renderer.setSize(width, height)

    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color(SKY_HORIZON_HEX)
    this.scene.fog = new THREE.Fog(SKY_HORIZON_HEX, 30, 95)

    this.skyDome = createSkyDome()
    this.scene.add(this.skyDome.mesh)

    // Lighting: balanced sun key, opposite sky fill, and soft hemisphere bounce
    // so the white lab coat reads bright from every angle without washing out the ground
    const sunLight = new THREE.DirectionalLight(0xfff6e8, 1.35)
    sunLight.position.set(22, 34, 22)
    this.scene.add(sunLight)

    const fillLight = new THREE.DirectionalLight(0xe4f0ff, 0.9)
    fillLight.position.set(-22, 16, -24)
    this.scene.add(fillLight)

    const hemiLight = new THREE.HemisphereLight(0xecf6ff, 0xb2bfa9, 1.05)
    this.scene.add(hemiLight)

    // 80 x 80 m test ground with procedural grid
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy()
    const groundTex = createGroundGridTexture(maxAniso)
    const groundGeo = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE)
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.96,
      metalness: 0.0,
    })
    const ground = new THREE.Mesh(groundGeo, groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.name = 'test-ground'
    this.scene.add(ground)
    this.disposables.push(groundTex, groundGeo, groundMat)

    // One straight tar road for scale
    const roadTex = createRoadTexture(maxAniso)
    const roadGeo = new THREE.PlaneGeometry(5.6, GROUND_SIZE)
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    const road = new THREE.Mesh(roadGeo, roadMat)
    road.rotation.x = -Math.PI / 2
    road.position.y = 0.015
    road.name = 'tar-road'
    this.scene.add(road)
    this.disposables.push(roadTex, roadGeo, roadMat)

    // Player anchor group (exists immediately for camera follow while models load)
    this.playerRoot.name = 'campus-player-anchor'
    this.playerRoot.position.set(START_X, 0, START_Z)
    this.playerRoot.rotation.y = START_YAW
    this.scene.add(this.playerRoot)

    // Blob shadow beneath student (hidden until model finishes loading)
    const shadowTex = createBlobShadowTexture()
    const shadowGeo = new THREE.PlaneGeometry(0.84, 0.84)
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    this.blobShadow = new THREE.Mesh(shadowGeo, shadowMat)
    this.blobShadow.rotation.x = -Math.PI / 2
    this.blobShadow.position.set(START_X, 0.024, START_Z)
    this.blobShadow.visible = false
    this.scene.add(this.blobShadow)
    this.disposables.push(shadowTex, shadowGeo, shadowMat)

    // Third-person camera (~6m behind, 3m up, FOV 60)
    this.cameraState = createThirdPersonCamera(width / height, 0)
    snapCameraToTarget(this.cameraState, START_X, START_Z)

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.cameraState.camera)
    }

    this.controls.attach(this.renderer.domElement)

    this.ro = new ResizeObserver(() => this.handleResize())
    this.ro.observe(container)

    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLost,
    )
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    )

    void this.loadCharacter()

    this.hiddenPaused = document.hidden
    this.lastTime = performance.now()
    if (!this.hiddenPaused) {
      this.scheduleNextFrame()
    }
  }

  private async loadCharacter(): Promise<void> {
    const attemptId = ++this.loadAttemptId
    this.options.onLoadStateChange?.('loading')

    try {
      const loaded = await loadRiggedStudentCharacter()
      if (this.disposed || attemptId !== this.loadAttemptId) {
        loaded.dispose()
        return
      }

      this.clearLoadedCharacter()
      this.character = loaded
      this.playerRoot.add(loaded.root)
      this.animController = createCharacterAnimationController(
        loaded.animationTarget,
        loaded.clips,
        loaded.modelScale,
        this.playerRoot.rotation.y,
      )
      this.blobShadow.visible = true

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.cameraState.camera)
      }
      this.options.onLoadStateChange?.('ready')
    } catch {
      if (this.disposed || attemptId !== this.loadAttemptId) return
      this.options.onLoadStateChange?.('error')
    }
  }

  private clearLoadedCharacter(): void {
    if (this.animController) {
      this.animController.dispose()
      this.animController = null
    }
    if (this.character) {
      this.character.root.removeFromParent()
      this.character.dispose()
      this.character = null
    }
    this.blobShadow.visible = false
  }

  retryLoad(): void {
    if (this.disposed) return
    void this.loadCharacter()
  }

  setTouchJoystick(x: number, y: number, active: boolean): void {
    this.controls.setJoystick(x, y, active)
  }

  resetPosition(): void {
    this.playerRoot.position.set(START_X, 0, START_Z)
    this.playerRoot.rotation.y = START_YAW
    if (this.animController) {
      this.animController.currentSpeed = 0
      this.animController.facingYaw = START_YAW
      this.animController.activeMode = 'idle'
    }
    this.blobShadow.position.set(START_X, 0.024, START_Z)
    this.cameraState.yaw = 0
    snapCameraToTarget(this.cameraState, START_X, START_Z)
  }

  private handleResize(): void {
    if (this.disposed) return
    const width = Math.max(this.container.clientWidth, 1)
    const height = Math.max(this.container.clientHeight, 1)
    this.cameraState.camera.aspect = width / height
    this.cameraState.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    )
    this.renderer.setSize(width, height)
  }

  private onVisibilityChange = () => {
    if (this.disposed) return
    const hidden = document.hidden
    this.hiddenPaused = hidden
    this.options.onPauseChange?.(hidden)
    if (hidden) {
      this.cancelScheduledFrame()
      this.controls.clearInputs()
    } else {
      this.lastTime = performance.now()
      this.scheduleNextFrame()
    }
  }

  private onContextLost = (e: Event) => {
    e.preventDefault()
    this.contextLost = true
    this.cancelScheduledFrame()
  }

  private onContextRestored = () => {
    this.contextLost = false
    if (!this.disposed && !this.hiddenPaused) {
      this.lastTime = performance.now()
      this.scheduleNextFrame()
    }
  }

  private cancelScheduledFrame(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId)
      this.rafId = 0
    }
    if (this.timeoutId) {
      clearTimeout(this.timeoutId)
      this.timeoutId = 0
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.hiddenPaused || this.contextLost) return
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.rafId = requestAnimationFrame(this.tick)
      })
    } else {
      this.rafId = requestAnimationFrame(this.tick)
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80)
      return
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    const poll = () => {
      if (this.disposed || this.hiddenPaused) {
        if (sync) gl.deleteSync(sync)
        return
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS)
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5)
      } else {
        if (sync) gl.deleteSync(sync)
        this.timeoutId = window.setTimeout(cb, 80)
      }
    }
    this.timeoutId = window.setTimeout(poll, 5)
  }

  private tick = () => {
    if (this.disposed || this.hiddenPaused || this.contextLost) return

    const now = performance.now()
    const rawDt = (now - this.lastTime) / 1000
    this.lastTime = now
    const dt = Math.max(0, Math.min(rawDt, 0.05))

    // 1. Camera look rotation
    const { deltaYaw, deltaPitch } = this.controls.consumeCameraDelta()
    if (deltaYaw !== 0 || deltaPitch !== 0) {
      rotateThirdPersonCamera(this.cameraState, deltaYaw, deltaPitch)
    }

    // 2. Camera-relative movement intent
    const intent = this.controls.getMovementIntent(this.cameraState.yaw)

    // 3. Rigged AnimationMixer & code-driven movement (once model is loaded)
    const rootPos = this.playerRoot.position
    let nextMode: CampusTelemetry['mode'] = 'idle'
    let nextSpeed = 0

    if (this.animController) {
      const step = updateCharacterAnimation(
        this.playerRoot,
        this.animController,
        intent.dirX,
        intent.dirZ,
        intent.speed,
        dt,
      )
      nextMode = step.mode
      nextSpeed = step.speedMps

      if (step.speedMps > 0.001) {
        const moveX =
          intent.speed > 0
            ? intent.dirX
            : Math.sin(this.animController.facingYaw)
        const moveZ =
          intent.speed > 0
            ? intent.dirZ
            : Math.cos(this.animController.facingYaw)
        rootPos.x = THREE.MathUtils.clamp(
          rootPos.x + moveX * step.speedMps * dt,
          -PLAYER_BOUNDARY,
          PLAYER_BOUNDARY,
        )
        rootPos.z = THREE.MathUtils.clamp(
          rootPos.z + moveZ * step.speedMps * dt,
          -PLAYER_BOUNDARY,
          PLAYER_BOUNDARY,
        )
      }

      // 4. Update blob shadow
      this.blobShadow.position.set(rootPos.x, 0.024, rootPos.z)
    }

    // 5. Smooth third-person camera follow
    updateThirdPersonCamera(this.cameraState, rootPos.x, rootPos.z, dt)

    // 6. Render
    this.renderer.render(this.scene, this.cameraState.camera)

    // Emit telemetry only when rounded speed or mode changes to avoid unnecessary React re-renders
    const roundedSpeed = Math.round(nextSpeed * 10) / 10
    if (
      nextMode !== this.lastReportedMode ||
      roundedSpeed !== this.lastReportedSpeed
    ) {
      this.lastReportedMode = nextMode
      this.lastReportedSpeed = roundedSpeed
      this.options.onTelemetry?.({ mode: nextMode, speedMps: nextSpeed })
    }

    this.scheduleNextFrame()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.loadAttemptId++

    this.cancelScheduledFrame()
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLost,
    )
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.onContextRestored,
    )
    this.ro.disconnect()
    this.controls.detach()

    this.clearLoadedCharacter()
    this.skyDome.dispose()
    for (const item of this.disposables) {
      item.dispose()
    }
    this.disposables = []

    this.scene.clear()
    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}

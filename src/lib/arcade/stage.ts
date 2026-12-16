import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type ArcadeMode = 'toss' | 'nets' | 'rally';
export type CoinSide = 'Heads' | 'Tails';
export type NetsBallResult = 0 | 1 | 2 | 4 | 6 | 'W';

export interface ArcadeSnapshot {
  mode: ArcadeMode;
  display: string;
  hint: string;
  sub: string;
  busy: boolean;
  canAct: boolean;
  actionLabel: string;
  call: CoinSide;
  history: CoinSide[];
  balls: NetsBallResult[];
  runs: number;
  overActive: boolean;
  score: number;
  best: number;
}

export interface ArcadeController {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ArcadeSnapshot;
  act: () => void;
  reset: () => void;
  setCall: (side: CoinSide) => void;
  zoomBy: (factor: number) => void;
  resetView: () => void;
  dispose: () => void;
}

export interface StageHooks {
  update: (dt: number, now: number) => void;
  onPointerDown?: (e: PointerEvent) => void;
  onResize?: (w: number, h: number, aspect: number) => void;
  onResetView?: () => void;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export function fitDistance(radius: number, fovDeg: number, aspect: number, pad = 1.55): number {
  const vf = THREE.MathUtils.degToRad(fovDeg);
  const hf = 2 * Math.atan(Math.tan(vf / 2) * Math.max(0.25, aspect));
  return (radius * pad) / Math.sin(Math.min(vf, hf) / 2);
}

export function readBest(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

export function writeBest(key: string, value: number): number {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // storage unavailable
  }
  return value;
}

export class ArcadeStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  readonly camWant = new THREE.Vector3(0, 4, 10);
  readonly camAim = new THREE.Vector3(0, 0, 0);

  zoom = 1;
  targetZoom = 1;
  shake = 0;
  reduced = false;
  width = 1;
  height = 1;
  aspect = 1;

  private container: HTMLElement;
  private envTex: THREE.Texture;
  private owned: { dispose(): void }[] = [];
  private ro: ResizeObserver;
  private raf = 0;
  private lastFrame = performance.now();
  private disposed = false;
  private hooks: StageHooks | null = null;
  private mq: MediaQueryList | null = null;
  private camCur = new THREE.Vector3(0, 4, 10);
  private aimCur = new THREE.Vector3(0, 0, 0);
  private camOffset = new THREE.Vector3();
  private camInitialized = false;
  private onMq = () => {
    this.reduced = !!this.mq?.matches;
  };

  constructor(container: HTMLElement, fov = 36) {
    this.container = container;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 140);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;';
    container.appendChild(this.canvas);

    // Match /cube RoomEnvironment + 3-point lighting exactly
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.55;

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 8, 9);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xdff2e6, 0.5);
    rim.position.set(-7, 2, -6);
    this.scene.add(rim);

    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reduced = !!this.mq?.matches;
    this.mq?.addEventListener?.('change', this.onMq);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
  }

  own<T extends { dispose(): void }>(resource: T): T {
    this.owned.push(resource);
    return resource;
  }

  makeTexture(
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    isColor = true,
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d')!;
    draw(ctx, width, height);
    const tex = this.own(new THREE.CanvasTexture(c));
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  makeContactShadow(radius: number, maxOpacity = 0.55): THREE.Mesh {
    const tex = this.makeTexture(
      128,
      128,
      (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        g.addColorStop(0, `rgba(0,0,0,${maxOpacity})`);
        g.addColorStop(0.5, `rgba(0,0,0,${maxOpacity * 0.45})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      true,
    );
    const geo = this.own(new THREE.PlaneGeometry(radius * 2, radius * 2));
    const mat = this.own(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 1;
    return mesh;
  }

  zoomBy(factor: number) {
    this.targetZoom = clamp(this.targetZoom * factor, 0.65, 1.55);
  }

  resetView() {
    this.targetZoom = 1;
    this.hooks?.onResetView?.();
  }

  snapCamera() {
    this.zoom = this.targetZoom;
    this.camOffset.copy(this.camWant).sub(this.camAim).multiplyScalar(this.zoom);
    this.camCur.copy(this.camAim).add(this.camOffset);
    this.aimCur.copy(this.camAim);
    this.camera.position.copy(this.camCur);
    this.camera.lookAt(this.aimCur);
    this.camInitialized = true;
  }

  start(hooks: StageHooks) {
    this.hooks = hooks;
    this.resize();
    this.snapCamera();
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private resize() {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.aspect = this.width / this.height;
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.hooks?.onResize?.(this.width, this.height, this.aspect);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.hooks?.onPointerDown?.(e);
  };

  private handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomBy(Math.exp(e.deltaY * 0.001));
  };

  private handleContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.max(0, Math.min((now - this.lastFrame) / 1000, 0.033));
    this.lastFrame = now;

    this.hooks?.update(dt, now);

    const k = this.reduced ? 1 : Math.min(1, dt * 8);
    this.zoom += (this.targetZoom - this.zoom) * k;

    this.camOffset.copy(this.camWant).sub(this.camAim).multiplyScalar(this.zoom);
    if (!this.camInitialized) {
      this.camCur.copy(this.camAim).add(this.camOffset);
      this.aimCur.copy(this.camAim);
      this.camInitialized = true;
    } else {
      const targetPosX = this.camAim.x + this.camOffset.x;
      const targetPosY = this.camAim.y + this.camOffset.y;
      const targetPosZ = this.camAim.z + this.camOffset.z;
      this.camCur.x += (targetPosX - this.camCur.x) * k;
      this.camCur.y += (targetPosY - this.camCur.y) * k;
      this.camCur.z += (targetPosZ - this.camCur.z) * k;
      this.aimCur.lerp(this.camAim, k);
    }

    this.camera.position.copy(this.camCur);
    if (this.shake > 0.008 && !this.reduced) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.6;
      this.shake *= Math.pow(0.02, dt);
    } else {
      this.shake = 0;
    }
    this.camera.lookAt(this.aimCur);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.mq?.removeEventListener?.('change', this.onMq);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    for (const o of this.owned) o.dispose();
    this.owned = [];
    this.envTex.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}

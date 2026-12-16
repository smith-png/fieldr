import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Board, Dir, Tile } from './engine';

export const GAME1024_FONT_FAMILY = "'Syne', sans-serif";

const DARK_COLOURS: Record<number, [string, string]> = {
  2: ['#1C241E', '#F0F2EE'],
  4: ['#243328', '#F0F2EE'],
  8: ['#2E4532', '#F0F2EE'],
  16: ['#395F3D', '#FFFFFF'],
  32: ['#2F6B48', '#FFFFFF'],
  64: ['#047554', '#FFFFFF'],
  128: ['#7A5A14', '#FFFFFF'],
  256: ['#9C700F', '#FFFFFF'],
  512: ['#C88B0F', '#111111'],
  1024: ['#F0F2EE', '#0B0B0B'],
  2048: ['#FFD36B', '#111111'],
  4096: ['#E8833A', '#111111'],
  8192: ['#B91C1C', '#FFFFFF'],
  16384: ['#8E2457', '#FFFFFF'],
  32768: ['#5B2A86', '#FFFFFF'],
  65536: ['#2A3F9D', '#FFFFFF'],
  131072: ['#0E7C86', '#FFFFFF'],
};

const LIGHT_COLOURS: Record<number, [string, string]> = {
  ...DARK_COLOURS,
  2: ['#FFFFFF', '#111111'],
  4: ['#DDE4DC', '#111111'],
  8: ['#BBCDB9', '#111111'],
  1024: ['#111111', '#F4F5F1'],
};

export function tileColors(v: number, dark: boolean): [string, string] {
  const table = dark ? DARK_COLOURS : LIGHT_COLOURS;
  return table[v] ?? table[131072];
}

export function tileHeight(v: number): number {
  const level = Math.max(1, Math.round(Math.log2(Math.max(2, v))));
  return 0.22 + (level - 1) * 0.013;
}

const HALF = Math.PI / 2;
const HOME_YAW = 0;
const HOME_PITCH = 0.36;
const MAX_YAW = 0.36;
const MIN_PITCH = 0.06;
const MAX_PITCH = 0.62;
const MIN_ZOOM = 0.68;
const MAX_ZOOM = 1.55;

const SLAB_SPAN = 4.44;
const TILE_SIZE = 0.84;
const TILE_BASE_Y = -0.018;

const GLIDE_MS = 115;
const POP_MS = 195;
const SPAWN_MS = 165;
const SWIPE_THRESHOLD_PX = 24;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const cellX = (c: number) => c - 1.5;
const cellZ = (r: number) => r - 1.5;

type Tween = {
  id: number;
  start: number;
  dur: number;
  step: (raw: number) => void;
  done: () => void;
};

type TileEntry = {
  id: number;
  v: number;
  r: number;
  c: number;
  h: number;
  group: THREE.Group;
  body: THREE.Mesh;
  sticker: THREE.Mesh;
  hopY: number;
  spawnY: number;
};

type CachedSticker = {
  v: number;
  dark: boolean;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshStandardMaterial;
  drawnText: boolean;
};

type PointerState =
  | { mode: 'swipe'; pointerId: number; startX: number; startY: number }
  | { mode: 'orbit'; pointerId: number; lastX: number; lastY: number }
  | { mode: 'done'; pointerId: number };

export interface Game1024SceneOptions {
  dark: boolean;
  onMove: (dir: Dir) => void;
}

export interface SyncOptions {
  ghosts?: Tile[];
  mergedIds?: number[];
  mode?: 'snap' | 'move' | 'reset';
}

export class Game1024Scene {
  private container: HTMLElement;
  private onMove: (dir: Dir) => void;
  private dark: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private canvas: HTMLCanvasElement;

  private yawGroup = new THREE.Group();
  private tiltGroup = new THREE.Group();
  private boardHitGroup = new THREE.Group();
  private tileContainer = new THREE.Group();

  private envTex: THREE.Texture;
  private slabGeo: THREE.BufferGeometry;
  private bezelGeo: THREE.BufferGeometry;
  private stickerGeo: THREE.BufferGeometry;
  private tileGeos = new Map<number, THREE.BufferGeometry>();

  private slabMat: THREE.MeshStandardMaterial;
  private bezelMat: THREE.MeshStandardMaterial;
  private bodyMat: THREE.MeshStandardMaterial;
  private stickerCache = new Map<string, CachedSticker>();

  private liveTiles = new Map<number, TileEntry>();
  private ghostEntries = new Set<TileEntry>();

  private tweens: Tween[] = [];
  private nextTweenId = 1;
  private winTweenId: number | null = null;
  private winCallback: (() => void) | null = null;

  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private pointer: PointerState | null = null;

  private yaw = HOME_YAW;
  private targetYaw = HOME_YAW;
  private pitch = HOME_PITCH;
  private targetPitch = HOME_PITCH;
  private zoom = 1;
  private targetZoom = 1;
  private dist = 14;
  private targetDist = 14;

  private ro: ResizeObserver;
  private raf = 0;
  private lastFrame = performance.now();
  private viewW = 1;
  private viewH = 1;

  private reduced = false;
  private mq: MediaQueryList | null = null;
  private onMq = () => {
    this.reduced = !!this.mq?.matches;
  };

  private fontsReady = false;
  private maxAnisotropy = 1;
  private disposed = false;

  constructor(container: HTMLElement, options: Game1024SceneOptions) {
    this.container = container;
    this.dark = options.dark;
    this.onMove = options.onMove;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;';
    container.appendChild(this.canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.55;

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 8, 9);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xdff2e6, 0.5);
    rim.position.set(-7, 2, -6);
    this.scene.add(rim);

    this.slabMat = new THREE.MeshStandardMaterial({ color: 0x0a0c0b, roughness: 0.62, metalness: 0.12 });
    this.bezelMat = new THREE.MeshStandardMaterial({ color: 0x111412, roughness: 0.5, metalness: 0.15 });
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f1110, roughness: 0.55, metalness: 0.15 });

    this.slabGeo = new RoundedBoxGeometry(SLAB_SPAN, 0.36, SLAB_SPAN, 4, 0.16);
    this.bezelGeo = makeBezelGeometry();
    this.stickerGeo = makeStickerGeometry();

    const slabMesh = new THREE.Mesh(this.slabGeo, this.slabMat);
    slabMesh.position.y = -0.2;
    this.boardHitGroup.add(slabMesh);

    const bezelMesh = new THREE.Mesh(this.bezelGeo, this.bezelMat);
    bezelMesh.rotation.x = -HALF;
    bezelMesh.position.y = -0.022;
    this.boardHitGroup.add(bezelMesh);

    this.boardHitGroup.add(this.tileContainer);
    this.tiltGroup.add(this.boardHitGroup);
    this.yawGroup.add(this.tiltGroup);
    this.scene.add(this.yawGroup);

    this.applyOrientation();

    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reduced = !!this.mq?.matches;
    this.mq?.addEventListener?.('change', this.onMq);

    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onCancel);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize(true);

    void this.ensureFontsLoaded();
    this.requestRender();
  }

  // ---- public API ----------------------------------------------------------

  setTheme(dark: boolean) {
    if (this.dark === dark) return;
    this.dark = dark;
    for (const entry of this.liveTiles.values()) {
      entry.sticker.material = this.getStickerMaterial(entry.v, dark);
    }
    for (const entry of this.ghostEntries) {
      entry.sticker.material = this.getStickerMaterial(entry.v, dark);
    }
    this.requestRender();
  }

  zoomBy(factor: number) {
    this.targetZoom = clamp(this.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (this.reduced) {
      this.zoom = this.targetZoom;
      this.dist = this.targetDist * this.zoom;
      this.applyCamera();
    }
    this.requestRender();
  }

  straighten() {
    this.targetYaw = HOME_YAW;
    this.targetPitch = HOME_PITCH;
    this.targetZoom = 1;
    if (this.reduced) {
      this.yaw = HOME_YAW;
      this.pitch = HOME_PITCH;
      this.zoom = 1;
      this.dist = this.targetDist;
      this.applyOrientation();
      this.applyCamera();
    }
    this.requestRender();
  }

  syncState(board: Board, options: SyncOptions = {}) {
    const { ghosts = [], mergedIds = [], mode = 'move' } = options;
    const now = performance.now();
    const immediate = mode === 'snap' || this.reduced;
    const isReset = mode === 'reset' && !this.reduced;

    // Cancel any previous movement/merge/spawn tweens and flush old ghosts.
    this.clearTileTweens();
    this.flushGhosts();

    const mergedSet = new Set(mergedIds);
    const nextIds = new Set(board.tiles.map((t) => t.id));
    const ghostIds = new Set(ghosts.map((g) => g.id));

    // Convert live tiles that merged away into gliding ghosts, and remove obsolete tiles.
    for (const [id, entry] of this.liveTiles) {
      if (ghostIds.has(id)) {
        this.liveTiles.delete(id);
        this.ghostEntries.add(entry);
      } else if (!nextIds.has(id)) {
        this.tileContainer.remove(entry.group);
        this.liveTiles.delete(id);
      }
    }

    // Animate surviving ghosts gliding into their merge cell, then clean up.
    for (const g of ghosts) {
      const entry = [...this.ghostEntries].find((item) => item.id === g.id);
      if (!entry) continue;
      if (immediate) {
        this.tileContainer.remove(entry.group);
        this.ghostEntries.delete(entry);
        continue;
      }
      const fromX = entry.group.position.x;
      const fromZ = entry.group.position.z;
      const toX = cellX(g.c);
      const toZ = cellZ(g.r);
      entry.hopY = 0;
      entry.spawnY = 0;
      entry.group.position.y = TILE_BASE_Y;
      entry.group.scale.set(1, 1, 1);

      this.addTween(now, GLIDE_MS, (raw) => {
        const k = easeOutCubic(raw);
        entry.group.position.x = fromX + (toX - fromX) * k;
        entry.group.position.z = fromZ + (toZ - fromZ) * k;
      }, () => {
        this.tileContainer.remove(entry.group);
        this.ghostEntries.delete(entry);
      });
    }

    // Update existing tiles and create new tiles (merged or spawned).
    for (const t of board.tiles) {
      const existing = this.liveTiles.get(t.id);
      const toX = cellX(t.c);
      const toZ = cellZ(t.r);

      if (existing) {
        if (existing.v !== t.v) {
          this.updateEntryValue(existing, t.v);
        }
        const fromX = existing.group.position.x;
        const fromZ = existing.group.position.z;
        existing.r = t.r;
        existing.c = t.c;
        existing.hopY = 0;
        existing.spawnY = 0;
        existing.group.scale.set(1, 1, 1);
        existing.group.position.y = TILE_BASE_Y;

        if (immediate || (Math.abs(fromX - toX) < 1e-4 && Math.abs(fromZ - toZ) < 1e-4)) {
          existing.group.position.set(toX, TILE_BASE_Y, toZ);
        } else {
          this.addTween(now, GLIDE_MS, (raw) => {
            const k = easeOutCubic(raw);
            existing.group.position.x = fromX + (toX - fromX) * k;
            existing.group.position.z = fromZ + (toZ - fromZ) * k;
          }, () => {
            existing.group.position.set(toX, TILE_BASE_Y, toZ);
          });
        }
        continue;
      }

      const entry = this.createTileEntry(t);
      this.tileContainer.add(entry.group);
      this.liveTiles.set(t.id, entry);

      const isMerged = mergedSet.has(t.id);
      if (immediate) {
        entry.group.position.set(toX, TILE_BASE_Y, toZ);
        entry.group.scale.set(1, 1, 1);
        continue;
      }

      if (isMerged) {
        const delay = GLIDE_MS * 0.65;
        entry.group.position.set(toX, TILE_BASE_Y, toZ);
        entry.group.scale.setScalar(0.001);
        entry.group.visible = false;
        this.addTween(now + delay, POP_MS, (raw) => {
          entry.group.visible = true;
          if (raw < 0.42) {
            const p = raw / 0.42;
            const s = 0.25 + 0.87 * easeOutCubic(p);
            const sy = 0.25 + 0.61 * easeOutCubic(p);
            entry.group.scale.set(s, sy, s);
          } else if (raw < 0.76) {
            const p = (raw - 0.42) / 0.34;
            const k = easeInOut(p);
            const xz = 1.12 - 0.18 * k;
            const sy = 0.86 + 0.31 * k;
            entry.group.scale.set(xz, sy, xz);
          } else {
            const p = (raw - 0.76) / 0.24;
            const k = easeOutCubic(p);
            const xz = 0.94 + 0.06 * k;
            const sy = 1.17 - 0.17 * k;
            entry.group.scale.set(xz, sy, xz);
          }
        }, () => {
          entry.group.visible = true;
          entry.group.scale.set(1, 1, 1);
        });
      } else {
        const delay = isReset ? 0 : GLIDE_MS * 0.65;
        entry.spawnY = -0.1;
        entry.group.position.set(toX, TILE_BASE_Y + entry.spawnY, toZ);
        entry.group.scale.setScalar(0.35);
        entry.group.visible = delay === 0;
        this.addTween(now + delay, SPAWN_MS, (raw) => {
          entry.group.visible = true;
          const k = easeOutCubic(raw);
          entry.spawnY = -0.1 * (1 - k);
          entry.group.position.y = TILE_BASE_Y + entry.hopY + entry.spawnY;
          entry.group.scale.setScalar(0.35 + 0.65 * k);
        }, () => {
          entry.group.visible = true;
          entry.spawnY = 0;
          entry.group.position.y = TILE_BASE_Y + entry.hopY;
          entry.group.scale.set(1, 1, 1);
        });
      }
    }

    this.requestRender();
  }

  playWinWave(onDone: () => void) {
    this.cancelWinWave();
    if (this.reduced) {
      onDone();
      return;
    }

    const entries = [...this.liveTiles.values()].map((entry) => ({
      entry,
      delay: (entry.r + entry.c) * 72,
    }));
    const hopDur = 360;
    const maxDelay = entries.reduce((m, item) => Math.max(m, item.delay), 0);
    const total = maxDelay + hopDur;
    const start = performance.now();

    this.winCallback = onDone;
    this.winTweenId = this.addTween(start, total, (raw) => {
      const elapsed = raw * total;
      for (const { entry, delay } of entries) {
        if (!this.liveTiles.has(entry.id)) continue;
        const local = clamp((elapsed - delay) / hopDur, 0, 1);
        entry.hopY = local > 0 && local < 1 ? 0.34 * Math.sin(Math.PI * local) : 0;
        entry.group.position.y = TILE_BASE_Y + entry.hopY + entry.spawnY;
      }
    }, () => {
      for (const { entry } of entries) {
        entry.hopY = 0;
        if (this.liveTiles.has(entry.id)) {
          entry.group.position.y = TILE_BASE_Y + entry.spawnY;
        }
      }
      this.winTweenId = null;
      const cb = this.winCallback;
      this.winCallback = null;
      cb?.();
    });

    this.requestRender();
  }

  cancelWinWave() {
    this.winCallback = null;
    if (this.winTweenId !== null) {
      this.tweens = this.tweens.filter((t) => t.id !== this.winTweenId);
      this.winTweenId = null;
    }
    for (const entry of this.liveTiles.values()) {
      entry.hopY = 0;
      entry.group.position.y = TILE_BASE_Y + entry.spawnY;
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.cancelWinWave();
    this.tweens = [];
    this.ro.disconnect();
    this.mq?.removeEventListener?.('change', this.onMq);

    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);

    this.slabGeo.dispose();
    this.bezelGeo.dispose();
    this.stickerGeo.dispose();
    for (const geo of this.tileGeos.values()) geo.dispose();
    this.tileGeos.clear();

    this.slabMat.dispose();
    this.bezelMat.dispose();
    this.bodyMat.dispose();

    for (const item of this.stickerCache.values()) {
      item.tex.dispose();
      item.mat.dispose();
    }
    this.stickerCache.clear();

    this.envTex.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ---- internal scene management -----------------------------------------

  private async ensureFontsLoaded() {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts) {
      try {
        await Promise.race([
          Promise.all([
            fonts.load('400 128px "Syne"'),
            fonts.load('500 64px "Syne"'),
          ]),
          new Promise((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      } catch {
        // Proceed if font API rejects in restricted environments.
      }
    }
    if (this.disposed) return;
    this.fontsReady = true;
    let changed = false;
    for (const cached of this.stickerCache.values()) {
      if (!cached.drawnText) {
        drawStickerCanvas(cached.canvas, cached.v, cached.dark, true);
        cached.tex.needsUpdate = true;
        cached.drawnText = true;
        changed = true;
      }
    }
    if (changed) this.requestRender();
  }

  private getTileGeometry(h: number): THREE.BufferGeometry {
    const key = Math.round(h * 1000);
    let geo = this.tileGeos.get(key);
    if (!geo) {
      geo = new RoundedBoxGeometry(TILE_SIZE, h, TILE_SIZE, 3, 0.085);
      this.tileGeos.set(key, geo);
    }
    return geo;
  }

  private getStickerMaterial(v: number, dark: boolean): THREE.MeshStandardMaterial {
    const key = `${v}:${dark ? 'd' : 'l'}`;
    let cached = this.stickerCache.get(key);
    if (!cached) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const drawText = this.fontsReady;
      drawStickerCanvas(canvas, v, dark, drawText);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.maxAnisotropy;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;

      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0,
      });

      cached = { v, dark, canvas, tex, mat, drawnText: drawText };
      this.stickerCache.set(key, cached);
    }
    return cached.mat;
  }

  private createTileEntry(t: Tile): TileEntry {
    const h = tileHeight(t.v);
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.getTileGeometry(h), this.bodyMat);
    body.position.y = h / 2;
    group.add(body);

    const sticker = new THREE.Mesh(this.stickerGeo, this.getStickerMaterial(t.v, this.dark));
    sticker.rotation.x = -HALF;
    sticker.position.y = h - 0.002;
    group.add(sticker);

    return {
      id: t.id,
      v: t.v,
      r: t.r,
      c: t.c,
      h,
      group,
      body,
      sticker,
      hopY: 0,
      spawnY: 0,
    };
  }

  private updateEntryValue(entry: TileEntry, v: number) {
    const h = tileHeight(v);
    entry.v = v;
    entry.h = h;
    entry.body.geometry = this.getTileGeometry(h);
    entry.body.position.y = h / 2;
    entry.sticker.position.y = h - 0.002;
    entry.sticker.material = this.getStickerMaterial(v, this.dark);
  }

  private clearTileTweens() {
    this.tweens = this.tweens.filter((t) => t.id === this.winTweenId);
  }

  private flushGhosts() {
    for (const entry of this.ghostEntries) {
      this.tileContainer.remove(entry.group);
    }
    this.ghostEntries.clear();
  }

  private addTween(start: number, dur: number, step: Tween['step'], done: Tween['done']): number {
    const id = this.nextTweenId++;
    this.tweens.push({ id, start, dur: Math.max(1, dur), step, done });
    return id;
  }

  // ---- input handling ----------------------------------------------------

  private hitsBoard(clientX: number, clientY: number): boolean {
    const r = this.canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.intersectObject(this.boardHitGroup, true).length > 0;
  }

  private commitSwipe(dx: number, dy: number) {
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    this.onMove(dir);
  }

  private onDown = (e: PointerEvent) => {
    if (this.pointer) return;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
    if (this.hitsBoard(e.clientX, e.clientY)) {
      this.pointer = { mode: 'swipe', pointerId: e.pointerId, startX: e.clientX, startY: e.clientY };
    } else {
      this.pointer = { mode: 'orbit', pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const p = this.pointer;
    if (!p || p.pointerId !== e.pointerId) return;

    if (p.mode === 'swipe') {
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_THRESHOLD_PX) {
        this.pointer = { mode: 'done', pointerId: e.pointerId };
        this.commitSwipe(dx, dy);
      }
      return;
    }

    if (p.mode === 'orbit') {
      const dx = e.clientX - p.lastX;
      const dy = e.clientY - p.lastY;
      p.lastX = e.clientX;
      p.lastY = e.clientY;
      this.targetYaw = clamp(this.targetYaw + dx * 0.0045, -MAX_YAW, MAX_YAW);
      this.targetPitch = clamp(this.targetPitch - dy * 0.0045, MIN_PITCH, MAX_PITCH);
      if (this.reduced) {
        this.yaw = this.targetYaw;
        this.pitch = this.targetPitch;
        this.applyOrientation();
      }
      this.requestRender();
    }
  };

  private finishPointer(e: PointerEvent, cancelled: boolean) {
    const p = this.pointer;
    if (!p || p.pointerId !== e.pointerId) return;
    this.pointer = null;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Already released
    }
    if (!cancelled && p.mode === 'swipe') {
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= SWIPE_THRESHOLD_PX) {
        this.commitSwipe(dx, dy);
      }
    }
  }

  private onUp = (e: PointerEvent) => this.finishPointer(e, false);
  private onCancel = (e: PointerEvent) => this.finishPointer(e, true);

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomBy(Math.exp(e.deltaY * 0.001));
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  // ---- sizing & demand-driven render loop --------------------------------

  private resize(immediate = false) {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.viewW = w;
    this.viewH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.targetDist = this.fitDistance();
    if (immediate || this.reduced) {
      this.dist = this.targetDist * this.zoom;
      this.applyCamera();
    }
    this.requestRender();
  }

  private fitDistance(): number {
    const w = this.viewW;
    const h = this.viewH;
    const vf = THREE.MathUtils.degToRad(this.camera.fov);
    const halfTanV = Math.tan(vf / 2);
    const halfTanH = halfTanV * Math.max(0.25, this.camera.aspect);

    // Account for top action bar and bottom DotDisplay HUD so the board never overlaps controls.
    const hudVerticalPx = h < 520 ? 148 : 164;
    const usableH = Math.max(120, h - hudVerticalPx);
    const vScale = h / usableH;

    const hudSidePx = w >= 640 ? 120 : 20;
    const usableW = Math.max(160, w - hudSidePx);
    const hScale = w / usableW;

    const halfBoard = SLAB_SPAN / 2;
    const distV = (halfBoard * 1.14 * vScale) / halfTanV;
    const distH = (halfBoard * 1.15 * hScale) / halfTanH;
    return Math.max(distV, distH);
  }

  private applyOrientation() {
    this.yawGroup.rotation.y = this.yaw;
    this.tiltGroup.rotation.x = HALF - this.pitch;
  }

  private applyCamera() {
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, -0.06, 0);
  }

  private requestRender() {
    if (this.disposed || this.raf) return;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    // Advance active tweens (step may complete and drop from list).
    const active = this.tweens;
    this.tweens = [];
    for (const t of active) {
      if (now < t.start) {
        this.tweens.push(t);
        continue;
      }
      const raw = clamp((now - t.start) / t.dur, 0, 1);
      t.step(raw);
      if (raw >= 1) t.done();
      else this.tweens.push(t);
    }

    const damp = this.reduced ? 1 : Math.min(1, dt * 11);
    const desiredDist = this.targetDist * this.targetZoom;

    this.yaw += (this.targetYaw - this.yaw) * damp;
    this.pitch += (this.targetPitch - this.pitch) * damp;
    this.zoom += (this.targetZoom - this.zoom) * damp;
    this.dist += (desiredDist - this.dist) * damp;

    const movingView =
      Math.abs(this.targetYaw - this.yaw) > 1e-4 ||
      Math.abs(this.targetPitch - this.pitch) > 1e-4 ||
      Math.abs(this.targetZoom - this.zoom) > 1e-4 ||
      Math.abs(desiredDist - this.dist) > 1e-4;

    if (!movingView) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.zoom = this.targetZoom;
      this.dist = desiredDist;
    }

    this.applyOrientation();
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);

    if (this.tweens.length > 0 || movingView) {
      this.raf = requestAnimationFrame(this.tick);
    }
  };
}

function drawStickerCanvas(canvas: HTMLCanvasElement, v: number, dark: boolean, drawText: boolean) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [bg, fg] = tileColors(v, dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  if (!drawText) return;

  const label = String(v);
  const baseSizes = [212, 184, 146, 114, 90, 74];
  let px = baseSizes[Math.min(label.length - 1, baseSizes.length - 1)];

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${px}px "Syne", sans-serif`;

  const maxW = size * 0.72;
  const measured = ctx.measureText(label);
  if (measured.width > maxW && measured.width > 0) {
    px = Math.floor(px * (maxW / measured.width));
    ctx.font = `400 ${px}px "Syne", sans-serif`;
  }

  const m = ctx.measureText(label);
  const yOff =
    m.actualBoundingBoxAscent !== undefined && m.actualBoundingBoxDescent !== undefined
      ? (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
      : px * 0.34;

  ctx.fillText(label, size / 2, size / 2 + yOff);
}

function makeBezelGeometry(): THREE.BufferGeometry {
  const s = SLAB_SPAN / 2;
  const r = 0.16;
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.absarc(s - r, -s + r, r, -HALF, 0, false);
  shape.lineTo(s, s - r);
  shape.absarc(s - r, s - r, r, 0, HALF, false);
  shape.lineTo(-s + r, s);
  shape.absarc(-s + r, s - r, r, HALF, Math.PI, false);
  shape.lineTo(-s, -s + r);
  shape.absarc(-s + r, -s + r, r, Math.PI, Math.PI * 1.5, false);

  const hs = 0.455;
  const hr = 0.095;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const cx = cellX(col);
      const cy = -cellZ(row);
      const hole = new THREE.Path();
      hole.moveTo(cx - hs + hr, cy - hs);
      hole.absarc(cx - hs + hr, cy - hs + hr, hr, -HALF, -Math.PI, true);
      hole.lineTo(cx - hs, cy + hs - hr);
      hole.absarc(cx - hs + hr, cy + hs - hr, hr, Math.PI, HALF, true);
      hole.lineTo(cx + hs - hr, cy + hs);
      hole.absarc(cx + hs - hr, cy + hs - hr, hr, HALF, 0, true);
      hole.lineTo(cx + hs, cy - hs + hr);
      hole.absarc(cx + hs - hr, cy - hs + hr, hr, 0, -HALF, true);
      shape.holes.push(hole);
    }
  }

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 4,
  });
}

function makeStickerGeometry(): THREE.BufferGeometry {
  const s = 0.355;
  const r = 0.09;
  const bevelSize = 0.008;
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.absarc(s - r, -s + r, r, -HALF, 0, false);
  shape.lineTo(s, s - r);
  shape.absarc(s - r, s - r, r, 0, HALF, false);
  shape.lineTo(-s + r, s);
  shape.absarc(-s + r, s - r, r, HALF, Math.PI, false);
  shape.lineTo(-s, -s + r);
  shape.absarc(-s + r, -s + r, r, Math.PI, Math.PI * 1.5, false);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 6,
  });

  // Normalize planar UVs from shape space [-extent, +extent] to [0, 1] so CanvasTexture fills the sticker.
  const extent = s + bevelSize;
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + extent) / (2 * extent), (y + extent) / (2 * extent));
  }
  uv.needsUpdate = true;
  return geo;
}

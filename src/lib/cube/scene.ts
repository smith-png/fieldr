import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AXES, PALETTES, Cube, axisIndex, isSliceLayer, type Axis, type Dir, type Move } from './engine';

export interface SceneEvents {
  /** A drag was released past the turn threshold. Fires before the snap animation. */
  onUserTurn(move: Move, t: number): void;
  /** A turn finished and the model is up to date. */
  onTurnDone(move: Move, source: 'user' | 'queue', t: number): void;
  /** Any pointer interaction began. */
  onInteract?(): void;
}

type Tween = {
  start: number;
  dur: number;
  ease: (t: number) => number;
  step: (k: number) => void;
  done: () => void;
};

const HALF = Math.PI / 2;
const HINT_ARC_RAD = THREE.MathUtils.degToRad(110);
const HINT_SLIDE_RAD = THREE.MathUtils.degToRad(25);
const HINT_LOOP_MS = 1100;
const HINT_ARC_BASE = Math.PI / 4 - HINT_ARC_RAD / 2;
const noopRaycast = () => {};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c1 = 1.05;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const AX_X = new THREE.Vector3(1, 0, 0);
const AX_Y = new THREE.Vector3(0, 1, 0);

/** The 24 axis-aligned orientations of a cube (signed permutation matrices with determinant +1). */
const AXIS_ALIGNED: THREE.Quaternion[] = (() => {
  const out: THREE.Quaternion[] = [];
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) {
    for (let sx = -1; sx <= 1; sx += 2) {
      for (let sy = -1; sy <= 1; sy += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          const e = new Array(9).fill(0);
          const signs = [sx, sy, sz];
          for (let r = 0; r < 3; r++) e[r * 3 + p[r]] = signs[r];
          const m = new THREE.Matrix4().set(e[0], e[1], e[2], 0, e[3], e[4], e[5], 0, e[6], e[7], e[8], 0, 0, 0, 0, 1);
          if (m.determinant() > 0) out.push(new THREE.Quaternion().setFromRotationMatrix(m));
        }
      }
    }
  }
  return out;
})();
const unit = (axis: Axis, sign: number) => {
  const v = new THREE.Vector3();
  v.setComponent(axisIndex(axis), sign);
  return v;
};

interface DragTurn {
  mode: 'turn';
  axis: Axis; // rotation axis (cube-local)
  dirSign: 1 | -1; // rotation about +axis equals dirSign * (angle about a)
  layer: number;
  isSlice: boolean;
  startRootQ: THREE.Quaternion;
  pivot: THREE.Group;
  objs: THREE.Object3D[];
  startX: number;
  startY: number;
  sx: number; // unit screen vector of the drag direction
  sy: number;
  pxPerUnit: number;
  radius: number;
  sign: 1 | -1;
  angle: number; // current rotation about +axis
  vProj: number; // smoothed px/ms along the drag direction
  lastProj: number;
  lastT: number;
}
interface Hit {
  point: THREE.Vector3; // world
  local: THREE.Vector3; // cube-local
  id: number;
  axis: Axis; // cube-local face axis
  sign: 1 | -1;
}
type Drag =
  | { mode: 'pending'; startX: number; startY: number; hit: Hit }
  | { mode: 'orbit'; lastX: number; lastY: number; lastT: number }
  | { mode: 'none' }
  | DragTurn;

export class CubeScene {
  cube: Cube;
  inputLocked = false;

  private container: HTMLElement;
  private events: SceneEvents;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private canvas: HTMLCanvasElement;
  private cubeRoot = new THREE.Group();
  private objs = new Map<number, THREE.Group>();
  private mats: THREE.MeshStandardMaterial[] = [];
  private bodyMat: THREE.MeshStandardMaterial;
  private bodyGeo: THREE.BufferGeometry;
  private stickerGeo: THREE.BufferGeometry;
  private envTex: THREE.Texture;
  private ro: ResizeObserver;
  private raf = 0;
  private lastFrame = performance.now();
  private tweens: Tween[] = [];
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private drags = new Map<number, Drag>();
  private turning = false;
  private intro = false;
  private idleDrift = true;
  private lastInteract = performance.now();
  private reduced = false;
  private mq: MediaQueryList | null = null;
  private onMq = () => {
    this.reduced = !!this.mq?.matches;
  };

  // View: the camera is fixed and the whole cube is rotated freely by a quaternion.
  private readonly qHome = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.49, 0.62, 0, 'XYZ'));
  private velYaw = 0; // rad/s about the world Y axis
  private velPitch = 0; // rad/s about the world X axis
  private lastOrbitMove = 0;
  private dist = 14;
  private zoom = 1;
  private disposed = false;
  private tmpQa = new THREE.Quaternion();
  private tmpQb = new THREE.Quaternion();
  private hintMove: Move | null = null;
  private hintAnimStart = 0;
  private hintGroup: THREE.Group | null = null;
  private hintArrowDir: THREE.Group | null = null;
  private hintArrowSpin: THREE.Group | null = null;
  private hintBandMat: THREE.MeshBasicMaterial;
  private hintEdgesMat: THREE.LineBasicMaterial;
  private hintArrowMat: THREE.MeshBasicMaterial;
  private hintGeos: THREE.BufferGeometry[] = [];

  constructor(container: HTMLElement, size: number, events: SceneEvents) {
    this.container = container;
    this.events = events;
    this.cube = new Cube(size);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;';
    container.appendChild(this.canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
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

    this.mats = PALETTES.classic.map((hex) => {
      const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.42, metalness: 0 });
      m.emissive = new THREE.Color(hex);
      m.emissiveIntensity = 0;
      return m;
    });
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f1110, roughness: 0.55, metalness: 0.15 });
    this.bodyGeo = new RoundedBoxGeometry(0.94, 0.94, 0.94, 3, 0.09);
    this.stickerGeo = makeStickerGeometry();

    this.hintBandMat = new THREE.MeshBasicMaterial({
      color: 0xf0f2ee,
      opacity: 0.16,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    this.hintEdgesMat = new THREE.LineBasicMaterial({
      color: 0xf0f2ee,
      opacity: 0.9,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    this.hintArrowMat = new THREE.MeshBasicMaterial({
      color: 0xd99a1f,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });

    this.cubeRoot.quaternion.copy(this.qHome);
    this.scene.add(this.cubeRoot);

    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reduced = !!this.mq?.matches;
    this.mq?.addEventListener?.('change', this.onMq);

    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onCancel);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();

    this.build(true);
    this.dist = this.fitDistance() * 1.5;
    this.loop();
  }

  // ---- public API ----------------------------------------------------------

  get busy(): boolean {
    return this.turning || this.intro || this.hasDrag('turn');
  }

  get size(): number {
    return this.cube.n;
  }

  setIdleDrift(on: boolean) {
    this.idleDrift = on;
  }

  setHint(m: Move | null) {
    const prev = this.hintMove;
    const same =
      (prev === null && m === null) ||
      (prev !== null && m !== null && prev.axis === m.axis && prev.layer === m.layer && prev.dir === m.dir);
    if (same) return;
    this.hintMove = m ? { ...m } : null;
    this.hintAnimStart = performance.now();
    this.applyHintTransform();
  }

  /** Darkens the guide band on the light background so it stays visible. */
  setLight(light: boolean) {
    const ink = light ? 0x111111 : 0xf0f2ee;
    this.hintBandMat.color.set(ink);
    this.hintEdgesMat.color.set(ink);
  }

  setPalette(hexes: string[]) {
    this.mats.forEach((m, i) => {
      m.color.set(hexes[i]);
      m.emissive.set(hexes[i]);
    });
  }

  zoomBy(factor: number) {
    this.zoom = clamp(this.zoom * factor, 0.55, 1.7);
    this.lastInteract = performance.now();
  }

  /** Glide back to the default angle and zoom. */
  resetView() {
    if (this.busy) return;
    this.velYaw = 0;
    this.velPitch = 0;
    this.lastInteract = performance.now();
    const from = this.cubeRoot.quaternion.clone();
    const z0 = this.zoom;
    if (this.reduced) {
      this.cubeRoot.quaternion.copy(this.qHome);
      this.zoom = 1;
      return;
    }
    this.addTween(800, easeInOut, (k) => {
      this.cubeRoot.quaternion.slerpQuaternions(from, this.qHome, k);
      this.zoom = z0 + (1 - z0) * k;
    }, () => {
      this.cubeRoot.quaternion.copy(this.qHome);
      this.zoom = 1;
    });
  }

  /** Snap to the nearest straight, face-on orientation (a flat, upright view of one face). */
  straighten() {
    if (this.busy) return;
    this.velYaw = 0;
    this.velPitch = 0;
    this.lastInteract = performance.now();
    const from = this.cubeRoot.quaternion.clone();
    let best = AXIS_ALIGNED[0];
    let bestDot = -1;
    for (const q of AXIS_ALIGNED) {
      const d = Math.abs(from.dot(q));
      if (d > bestDot) {
        bestDot = d;
        best = q;
      }
    }
    const target = best.clone();
    if (from.dot(target) < 0) {
      target.set(-target.x, -target.y, -target.z, -target.w); // same rotation, shortest path
    }
    if (this.reduced) {
      this.cubeRoot.quaternion.copy(target);
      return;
    }
    this.addTween(450, easeInOut, (k) => {
      this.cubeRoot.quaternion.slerpQuaternions(from, target, k);
    }, () => {
      this.cubeRoot.quaternion.copy(target);
    });
  }

  /** Break the current cube apart, then build the new size. */
  async setSize(n: number): Promise<void> {
    if (!this.reduced && this.objs.size > 0) {
      await this.explode(0.12);
      if (this.disposed) return;
    }
    this.cube = new Cube(n);
    this.build(true);
  }

  /** Back to a solved cube of the same size: the pieces break apart, then fly back together. */
  async resetSolved(animated: boolean): Promise<void> {
    if (!animated || this.reduced || this.objs.size === 0) {
      this.cube.reset();
      this.build(false);
      return;
    }
    const items = await this.explode(0.6);
    if (this.disposed) return;
    await new Promise<void>((r) => setTimeout(r, 180));
    if (this.disposed) return;
    this.cube.reset(); // same ids, same stickers: the existing meshes can be reused
    const flights = items.map((it, i, arr) => {
      const h = this.homeOf(it.g.userData.id);
      return { ...it, home: h, delay: (i / arr.length) * 0.4 + Math.random() * 0.12 };
    });
    await new Promise<void>((resolve) => {
      this.intro = true;
      const total = 1500;
      const each = 0.8;
      this.addTween(total, (t) => t, (k) => {
        const sec = (k * total) / 1000;
        for (const f of flights) {
          const lk = easeOutCubic(clamp((sec - f.delay) / each, 0, 1));
          f.g.position.lerpVectors(f.to, f.home.pos, lk);
          f.g.quaternion.slerpQuaternions(f.toQ, f.home.quat, lk);
          f.g.scale.setScalar(f.endScale + (1 - f.endScale) * lk);
        }
      }, () => {
        this.syncAll();
        this.intro = false;
        resolve();
      });
    });
  }

  async playMoves(moves: Move[], msPerMove: number): Promise<void> {
    for (const m of moves) {
      if (this.disposed) return;
      await this.turnMove(m, this.reduced ? 1 : msPerMove);
    }
  }

  celebrate() {
    if (this.reduced) return;
    const total = 1500;
    this.addTween(total, (t) => t, (k) => {
      const ms = k * total;
      this.mats.forEach((m, i) => {
        const local = clamp((ms - i * 90) / 700, 0, 1);
        m.emissiveIntensity = 0.55 * Math.sin(Math.PI * local);
      });
      const pop = 1 + 0.05 * Math.sin(Math.PI * clamp(k * 1.6, 0, 1));
      this.cubeRoot.scale.setScalar(pop);
    }, () => {
      this.mats.forEach((m) => (m.emissiveIntensity = 0));
      this.cubeRoot.scale.setScalar(1);
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.mq?.removeEventListener?.('change', this.onMq);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.disposeHintGeometry();
    this.hintBandMat.dispose();
    this.hintEdgesMat.dispose();
    this.hintArrowMat.dispose();
    this.bodyGeo.dispose();
    this.stickerGeo.dispose();
    this.bodyMat.dispose();
    this.mats.forEach((m) => m.dispose());
    this.envTex.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ---- building ------------------------------------------------------------

  private hasDrag(mode: Drag['mode']): boolean {
    for (const d of this.drags.values()) if (d.mode === mode) return true;
    return false;
  }

  private clearCubies() {
    for (const g of this.objs.values()) this.cubeRoot.remove(g);
    this.objs.clear();
    this.tweens = [];
    this.turning = false;
    for (const d of this.drags.values()) if (d.mode === 'turn') this.cubeRoot.remove(d.pivot);
    this.drags.clear();
  }

  private build(animate: boolean) {
    this.clearCubies();
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (const c of this.cube.cubies) {
      const g = new THREE.Group();
      g.userData.id = c.id;
      g.add(new THREE.Mesh(this.bodyGeo, this.bodyMat));
      for (const s of c.stickers) {
        const m = new THREE.Mesh(this.stickerGeo, this.mats[s.color]);
        const n = new THREE.Vector3(...s.n);
        m.quaternion.setFromUnitVectors(zAxis, n);
        m.position.copy(n).multiplyScalar(0.47);
        m.userData.n0 = n;
        g.add(m);
      }
      this.cubeRoot.add(g);
      this.objs.set(c.id, g);
    }
    this.syncAll();
    this.buildHintGeometry();

    if (!animate || this.reduced) {
      this.intro = false;
      return;
    }
    this.intro = true;
    const items = this.cube.cubies.map((c, i, arr) => {
      const g = this.objs.get(c.id)!;
      const home = g.position.clone();
      const homeQ = g.quaternion.clone();
      const dir = home.clone().normalize();
      if (dir.lengthSq() === 0) dir.set(0, 1, 0);
      const from = home.clone().add(dir.multiplyScalar(2.2 + Math.random() * 1.6)).add(
        new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2),
      );
      const fromQ = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      );
      return { g, home, homeQ, from, fromQ, delay: (i / arr.length) * 0.45 + Math.random() * 0.12 };
    });
    const total = 1500;
    const each = 0.75;
    this.addTween(total, (t) => t, (k) => {
      const sec = (k * total) / 1000;
      for (const it of items) {
        const lk = easeOutCubic(clamp((sec - it.delay) / each, 0, 1));
        it.g.position.lerpVectors(it.from, it.home, lk);
        it.g.quaternion.slerpQuaternions(it.fromQ, it.homeQ, lk);
        it.g.scale.setScalar(0.2 + 0.8 * lk);
      }
    }, () => {
      this.syncAll();
      this.intro = false;
    });
  }

  /** Burst every piece outward with a spin. Resolves with where each one ended up. */
  private explode(endScale: number) {
    type Item = { g: THREE.Group; to: THREE.Vector3; toQ: THREE.Quaternion; endScale: number };
    return new Promise<Item[]>((resolve) => {
      this.intro = true;
      const rnd = () => (Math.random() - 0.5) * 2;
      const items = [...this.objs.values()].map((g) => {
        const from = g.position.clone();
        const fromQ = g.quaternion.clone();
        const dir = from.clone();
        if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
        dir.normalize();
        const to = from.clone().add(dir.multiplyScalar(2.6 + Math.random() * 2.6)).add(
          new THREE.Vector3(rnd() * 1.4, rnd() * 1.4, rnd() * 1.4),
        );
        const toQ = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(Math.random() * 7, Math.random() * 7, Math.random() * 7),
        );
        return { g, from, fromQ, to, toQ, endScale, delay: Math.random() * 0.18 };
      });
      const total = 950;
      const each = 0.7;
      this.addTween(total, (t) => t, (k) => {
        const sec = (k * total) / 1000;
        for (const it of items) {
          const lk = easeOutCubic(clamp((sec - it.delay) / each, 0, 1));
          it.g.position.lerpVectors(it.from, it.to, lk);
          it.g.quaternion.slerpQuaternions(it.fromQ, it.toQ, lk);
          it.g.scale.setScalar(1 + (endScale - 1) * lk);
        }
        const flash = Math.sin(Math.PI * clamp(k * 3.2, 0, 1));
        this.mats.forEach((m) => (m.emissiveIntensity = 0.4 * flash));
      }, () => {
        this.mats.forEach((m) => (m.emissiveIntensity = 0));
        resolve(items);
      });
    });
  }

  private homeOf(id: number) {
    const c = this.cube.byId(id)!;
    const pos = new THREE.Vector3(c.p[0] / 2, c.p[1] / 2, c.p[2] / 2);
    const r = c.r;
    const m4 = new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1);
    const quat = new THREE.Quaternion().setFromRotationMatrix(m4);
    return { pos, quat };
  }

  private syncCubie(id: number) {
    const g = this.objs.get(id);
    if (!g || !this.cube.byId(id)) return;
    const h = this.homeOf(id);
    g.position.copy(h.pos);
    g.quaternion.copy(h.quat);
    g.scale.setScalar(1);
  }

  private syncAll() {
    for (const c of this.cube.cubies) this.syncCubie(c.id);
  }

  private disposeHintGeometry() {
    if (this.hintGroup) {
      this.cubeRoot.remove(this.hintGroup);
      this.hintGroup = null;
    }
    this.hintArrowDir = null;
    this.hintArrowSpin = null;
    for (const g of this.hintGeos) g.dispose();
    this.hintGeos = [];
  }

  private buildHintGeometry() {
    this.disposeHintGeometry();
    const n = this.cube.n;
    const span = n + 0.16;
    const bandGeo = new THREE.BoxGeometry(span, span, 1);
    const edgesGeo = new THREE.EdgesGeometry(bandGeo);

    const radius = 0.71 * n + 0.35;
    const tube = 0.055 + n * 0.008;
    const arcGeo = new THREE.TorusGeometry(radius, tube, 12, 36, HINT_ARC_RAD);
    const coneR = tube * 2.7;
    const coneH = tube * 5.2;
    const coneGeo = new THREE.ConeGeometry(coneR, coneH, 14);
    this.hintGeos.push(bandGeo, edgesGeo, arcGeo, coneGeo);

    const group = new THREE.Group();
    group.visible = false;

    const band = new THREE.Mesh(bandGeo, this.hintBandMat);
    band.renderOrder = 10;
    band.raycast = noopRaycast;
    group.add(band);

    const outline = new THREE.LineSegments(edgesGeo, this.hintEdgesMat);
    outline.renderOrder = 11;
    outline.raycast = noopRaycast;
    group.add(outline);

    const arrowDir = new THREE.Group();
    const arrowSpin = new THREE.Group();

    const arcMesh = new THREE.Mesh(arcGeo, this.hintArrowMat);
    arcMesh.renderOrder = 12;
    arcMesh.raycast = noopRaycast;
    arrowSpin.add(arcMesh);

    const coneMesh = new THREE.Mesh(coneGeo, this.hintArrowMat);
    const cosA = Math.cos(HINT_ARC_RAD);
    const sinA = Math.sin(HINT_ARC_RAD);
    coneMesh.position.set(
      radius * cosA - sinA * (coneH * 0.25),
      radius * sinA + cosA * (coneH * 0.25),
      0,
    );
    coneMesh.rotation.z = HINT_ARC_RAD;
    coneMesh.renderOrder = 12;
    coneMesh.raycast = noopRaycast;
    arrowSpin.add(coneMesh);

    arrowDir.add(arrowSpin);
    group.add(arrowDir);

    this.cubeRoot.add(group);
    this.hintGroup = group;
    this.hintArrowDir = arrowDir;
    this.hintArrowSpin = arrowSpin;
    this.applyHintTransform();
  }

  private applyHintTransform() {
    const m = this.hintMove;
    if (!this.hintGroup || !this.hintArrowDir || !m) return;
    const cubies = this.cube.layerCubies(m.axis, m.layer);
    if (cubies.length === 0) return;
    const axIdx = axisIndex(m.axis);
    let sum = 0;
    for (const c of cubies) sum += c.p[axIdx] / 2;
    const coord = sum / cubies.length;

    this.hintGroup.position.set(0, 0, 0);
    this.hintGroup.position.setComponent(axIdx, coord);
    if (m.axis === 'x') this.hintGroup.rotation.set(0, HALF, 0);
    else if (m.axis === 'y') this.hintGroup.rotation.set(-HALF, 0, 0);
    else this.hintGroup.rotation.set(0, 0, 0);

    // Local +Z matches +axis; rotating 180 deg about X reverses the arc and cone for dir -1.
    this.hintArrowDir.rotation.set(m.dir === 1 ? 0 : Math.PI, 0, 0);
  }

  // ---- turning -------------------------------------------------------------

  private beginPivot(axis: Axis, layer: number, isSlice: boolean) {
    const pivot = new THREE.Group();
    this.cubeRoot.add(pivot);
    const objs: THREE.Object3D[] = [];
    const list = isSlice
      ? this.cube.cubies.filter((c) => this.cube.index(c, axis) !== layer)
      : this.cube.layerCubies(axis, layer);
    for (const c of list) {
      const g = this.objs.get(c.id)!;
      pivot.attach(g);
      objs.push(g);
    }
    return { pivot, objs };
  }

  /** Put the cubies back on the cube root and snap them to the model. */
  private endPivot(pivot: THREE.Group, objs: THREE.Object3D[], move: Move | null, startRootQ?: THREE.Quaternion) {
    for (const o of objs) this.cubeRoot.attach(o);
    this.cubeRoot.remove(pivot);
    if (move) {
      this.cube.apply(move);
      if (startRootQ && isSliceLayer(this.cube.n, move.layer)) {
        this.tmpQa.setFromAxisAngle(unit(move.axis, 1), move.dir * HALF);
        this.cubeRoot.quaternion.copy(startRootQ).multiply(this.tmpQa).normalize();
      }
    } else if (startRootQ) {
      this.cubeRoot.quaternion.copy(startRootQ);
    }
    for (const o of objs) this.syncCubie(o.userData.id);
  }

  private turnMove(m: Move, ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.turning = true;
      const isSlice = isSliceLayer(this.cube.n, m.layer);
      const startRootQ = this.cubeRoot.quaternion.clone();
      const { pivot, objs } = this.beginPivot(m.axis, m.layer, isSlice);
      const target = m.dir * HALF;
      const axVec = unit(m.axis, 1);
      this.addTween(ms, easeInOut, (k) => {
        const ang = target * k;
        if (isSlice) {
          pivot.rotation[m.axis] = -ang;
          this.tmpQa.setFromAxisAngle(axVec, ang);
          this.cubeRoot.quaternion.copy(startRootQ).multiply(this.tmpQa);
        } else {
          pivot.rotation[m.axis] = ang;
        }
      }, () => {
        this.endPivot(pivot, objs, m, startRootQ);
        this.turning = false;
        this.events.onTurnDone(m, 'queue', performance.now());
        resolve();
      });
    });
  }

  private finishDrag(d: DragTurn) {
    const thr = 0.28 * HALF;
    let commit = 0; // -1, 0, 1 about +axis
    if (Math.abs(d.angle) > thr) commit = Math.sign(d.angle);
    else if (Math.abs(d.vProj) > 0.5 && Math.abs(d.angle) > 0.05) commit = d.dirSign * Math.sign(d.vProj);
    const move: Move | null = commit ? { axis: d.axis, layer: d.layer, dir: commit as Dir } : null;
    if (move) this.events.onUserTurn(move, performance.now());
    const target = commit * HALF;
    const from = d.angle;
    const dur = this.reduced ? 1 : 110 + 110 * (Math.abs(target - from) / HALF);
    const axVec = unit(d.axis, 1);
    this.turning = true;
    this.addTween(dur, easeOutBack, (k) => {
      const ang = from + (target - from) * k;
      if (d.isSlice) {
        d.pivot.rotation[d.axis] = -ang;
        this.tmpQa.setFromAxisAngle(axVec, ang);
        this.cubeRoot.quaternion.copy(d.startRootQ).multiply(this.tmpQa);
      } else {
        d.pivot.rotation[d.axis] = ang;
      }
    }, () => {
      this.endPivot(d.pivot, d.objs, move, d.startRootQ);
      this.turning = false;
      if (move) this.events.onTurnDone(move, 'user', performance.now());
    });
  }

  // ---- input ---------------------------------------------------------------

  private pick(clientX: number, clientY: number): Hit | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hit = this.ray.intersectObjects(this.cubeRoot.children, true)[0];
    if (!hit) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o && o.userData.id === undefined) o = o.parent;
    if (!o) return null;
    const nrm = new THREE.Vector3();
    if (hit.object.userData.n0) nrm.copy(hit.object.userData.n0);
    else if (hit.face) nrm.copy(hit.face.normal);
    else return null;
    nrm.transformDirection(o.matrix); // into cube-local space, whatever the cube's current orientation
    let axis: Axis = 'x';
    let best = -1;
    for (const a of AXES) {
      const v = Math.abs(nrm.getComponent(axisIndex(a)));
      if (v > best) {
        best = v;
        axis = a;
      }
    }
    return {
      point: hit.point.clone(),
      local: this.cubeRoot.worldToLocal(hit.point.clone()),
      id: o.userData.id,
      axis,
      sign: nrm.getComponent(axisIndex(axis)) >= 0 ? 1 : -1,
    };
  }

  private toPx(p: THREE.Vector3) {
    const r = this.canvas.getBoundingClientRect();
    const v = p.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height };
  }

  private startTurn(h: Hit, dx: number, dy: number, startX: number, startY: number): DragTurn | null {
    const p0 = this.toPx(h.point);
    let best: { t: Axis; sx: number; sy: number; len: number; score: number } | null = null;
    for (const t of AXES) {
      if (t === h.axis) continue;
      const tw = unit(t, 1).applyQuaternion(this.cubeRoot.quaternion); // tangent in world space
      const p1 = this.toPx(h.point.clone().add(tw));
      const sx = p1.x - p0.x;
      const sy = p1.y - p0.y;
      const len = Math.hypot(sx, sy) || 1e-6;
      const score = Math.abs((dx * sx + dy * sy) / len);
      if (!best || score > best.score) best = { t, sx, sy, len, score };
    }
    if (!best) return null;
    const along = dx * best.sx + dy * best.sy;
    const sign: 1 | -1 = along >= 0 ? 1 : -1;
    const nv = unit(h.axis, h.sign);
    const v = unit(best.t, sign);
    const a = nv.clone().cross(v); // axis-aligned in cube space, signed
    let axis: Axis = 'x';
    for (const ax of AXES) if (Math.abs(a.getComponent(axisIndex(ax))) > 0.5) axis = ax;
    const dirSign: 1 | -1 = a.getComponent(axisIndex(axis)) >= 0 ? 1 : -1;
    const cubie = this.cube.byId(h.id);
    if (!cubie) return null;
    const layer = this.cube.index(cubie, axis);
    const isSlice = isSliceLayer(this.cube.n, layer);
    const startRootQ = this.cubeRoot.quaternion.clone();
    this.velYaw = 0;
    this.velPitch = 0;
    const rel = h.local.clone();
    rel.setComponent(axisIndex(axis), 0);
    const radius = Math.max(0.9, rel.length());
    const { pivot, objs } = this.beginPivot(axis, layer, isSlice);
    return {
      mode: 'turn',
      axis,
      dirSign,
      layer,
      isSlice,
      startRootQ,
      pivot,
      objs,
      startX,
      startY,
      sx: best.sx / best.len,
      sy: best.sy / best.len,
      pxPerUnit: best.len,
      radius,
      sign,
      angle: 0,
      vProj: 0,
      lastProj: 0,
      lastT: performance.now(),
    };
  }

  /** Rotate the whole cube about the fixed screen axes: yaw about vertical, pitch about horizontal. */
  private spin(yaw: number, pitch: number) {
    this.tmpQa.setFromAxisAngle(AX_Y, yaw);
    this.tmpQb.setFromAxisAngle(AX_X, pitch);
    this.cubeRoot.quaternion.premultiply(this.tmpQb).premultiply(this.tmpQa).normalize();
  }

  private onDown = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.lastInteract = performance.now();
    this.events.onInteract?.();
    const locked = this.inputLocked || this.turning || this.intro;
    const turnTaken = this.hasDrag('turn') || this.hasDrag('pending');
    const orbitTaken = this.hasDrag('orbit');
    const hit = this.pick(e.clientX, e.clientY);
    if (hit && !locked && !turnTaken) {
      this.drags.set(e.pointerId, { mode: 'pending', startX: e.clientX, startY: e.clientY, hit });
    } else if (hit && turnTaken) {
      this.drags.set(e.pointerId, { mode: 'none' }); // a second finger on the cube does nothing
    } else if (!orbitTaken) {
      this.drags.set(e.pointerId, { mode: 'orbit', lastX: e.clientX, lastY: e.clientY, lastT: performance.now() });
      this.velYaw = 0;
      this.velPitch = 0;
    } else {
      this.drags.set(e.pointerId, { mode: 'none' }); // a second finger on empty space does nothing
    }
  };

  private onMove = (e: PointerEvent) => {
    const d = this.drags.get(e.pointerId);
    if (!d) return;
    this.lastInteract = performance.now();
    if (d.mode === 'orbit') {
      const now = performance.now();
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      const dt = Math.max(8, now - d.lastT) / 1000;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = now;
      const yaw = dx * 0.0075;
      const pitch = dy * 0.0075;
      this.spin(yaw, pitch);
      this.velYaw = clamp(this.velYaw * 0.5 + (yaw / dt) * 0.5, -12, 12);
      this.velPitch = clamp(this.velPitch * 0.5 + (pitch / dt) * 0.5, -12, 12);
      this.lastOrbitMove = now;
    } else if (d.mode === 'pending') {
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (Math.hypot(dx, dy) > 9) {
        const t = this.startTurn(d.hit, dx, dy, d.startX, d.startY);
        if (t) {
          this.drags.set(e.pointerId, t);
          this.updateTurn(t, e.clientX, e.clientY);
        } else {
          this.drags.set(e.pointerId, { mode: 'none' });
        }
      }
    } else if (d.mode === 'turn') {
      this.updateTurn(d, e.clientX, e.clientY);
    }
  };

  private updateTurn(d: DragTurn, x: number, y: number) {
    const proj = ((x - d.startX) * d.sx + (y - d.startY) * d.sy) * d.sign; // px along the drag direction
    const aboutA = proj / d.pxPerUnit / d.radius;
    d.angle = clamp(d.dirSign * aboutA, -HALF * 1.12, HALF * 1.12);
    if (d.isSlice) {
      d.pivot.rotation[d.axis] = -d.angle;
      this.tmpQa.setFromAxisAngle(unit(d.axis, 1), d.angle);
      this.cubeRoot.quaternion.copy(d.startRootQ).multiply(this.tmpQa);
    } else {
      d.pivot.rotation[d.axis] = d.angle;
    }
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.vProj = d.vProj * 0.6 + ((proj - d.lastProj) / dt) * 0.4;
    d.lastProj = proj;
    d.lastT = now;
  }

  private release(e: PointerEvent, cancelled: boolean) {
    const d = this.drags.get(e.pointerId);
    this.drags.delete(e.pointerId);
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    this.lastInteract = performance.now();
    if (!d) return;
    if (d.mode === 'turn') {
      if (cancelled) this.endPivot(d.pivot, d.objs, null, d.startRootQ);
      else this.finishDrag(d);
    } else if (d.mode === 'orbit') {
      // A finger that was holding still must not make the cube coast on release.
      if (cancelled || performance.now() - this.lastOrbitMove > 90) {
        this.velYaw = 0;
        this.velPitch = 0;
      }
    }
  }

  private onUp = (e: PointerEvent) => this.release(e, false);
  private onCancel = (e: PointerEvent) => this.release(e, true);

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomBy(Math.exp(e.deltaY * 0.001));
  };

  // ---- frame loop ----------------------------------------------------------

  private addTween(dur: number, ease: (t: number) => number, step: Tween['step'], done: Tween['done']) {
    this.tweens.push({ start: performance.now(), dur: Math.max(1, dur), ease, step, done });
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private fitDistance(): number {
    const r = this.cube.n * 0.866;
    const vf = THREE.MathUtils.degToRad(this.camera.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * this.camera.aspect);
    return (r * 1.55) / Math.sin(Math.min(vf, hf) / 2);
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;

    // tweens (iterate over a copy; steps may add new tweens)
    const live = this.tweens.slice();
    this.tweens = [];
    for (const t of live) {
      const k = clamp((now - t.start) / t.dur, 0, 1);
      t.step(t.ease(k));
      if (k >= 1) t.done();
      else this.tweens.push(t);
    }

    // coasting after a flick, then idle drift. Neither runs while any finger is down.
    if (this.drags.size === 0) {
      if (Math.abs(this.velYaw) + Math.abs(this.velPitch) > 0.03) {
        this.spin(this.velYaw * dt, this.velPitch * dt);
        const decay = Math.pow(0.03, dt);
        this.velYaw *= decay;
        this.velPitch *= decay;
      } else {
        this.velYaw = 0;
        this.velPitch = 0;
        if (this.idleDrift && !this.reduced && !this.busy && now - this.lastInteract > 2500) {
          this.spin(-dt * 0.14, 0);
        }
      }
    }

    const target = this.fitDistance() * this.zoom;
    this.dist += (target - this.dist) * Math.min(1, dt * 6);
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, 0, 0);

    const drifting = this.idleDrift && !this.reduced && !this.busy;
    this.cubeRoot.position.y = drifting ? Math.sin(now / 1500) * 0.05 : 0;

    if (this.hintGroup) {
      const showHint = this.hintMove != null && !this.busy;
      this.hintGroup.visible = showHint;
      if (showHint && this.hintArrowSpin) {
        if (this.reduced) {
          this.hintArrowSpin.rotation.z = HINT_ARC_BASE;
          this.hintArrowMat.opacity = 1;
        } else {
          const t = ((now - this.hintAnimStart) % HINT_LOOP_MS) / HINT_LOOP_MS;
          this.hintArrowSpin.rotation.z = HINT_ARC_BASE + easeInOut(t) * HINT_SLIDE_RAD;
          const fadeIn = clamp(t / 0.14, 0, 1);
          const fadeOut = clamp((1 - t) / 0.18, 0, 1);
          this.hintArrowMat.opacity = Math.min(fadeIn, fadeOut);
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  };
}

function makeStickerGeometry(): THREE.BufferGeometry {
  const s = 0.4;
  const r = 0.12;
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
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 6,
  });
}

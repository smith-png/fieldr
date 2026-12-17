import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createPieceGeometrySet, piecePartsForType, type PieceGeometrySet } from './pieces';
import type { BoardPiece, ChessMoveRecord, LegalTarget, PieceColor, PieceSymbol, Square } from './types';

const IVORY_HEX = 0xf0f2ee;
const CHARCOAL_HEX = 0x1a1a1a;
const AMBER_HEX = 0xc88b0f;
const EMERALD_HEX = 0x047554;
const LEGAL_BLUE_HEX = 0x2f6fdb;
const LEGAL_BLUE_DARK_HEX = 0x1e4fa8;
const CHECK_RED_HEX = 0xb91c1c;

const HOME_POLAR = 0.74;
const HOME_ZOOM = 1.0;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function squareToCoords(square: Square): { file: number; rank: number; x: number; z: number } {
  const file = square.charCodeAt(0) - 97; // 0..7 (a..h)
  const rank = square.charCodeAt(1) - 49; // 0..7 (1..8)
  return {
    file,
    rank,
    x: file - 3.5,
    z: 3.5 - rank,
  };
}

export function isLightSquare(file: number, rank: number): boolean {
  return (file + rank) % 2 === 1;
}

interface PieceMeshEntry {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  square: Square;
  color: PieceColor;
  type: PieceSymbol;
}

interface ActiveTween {
  kind: 'piece' | 'camera';
  start: number;
  dur: number;
  step: (k: number) => void;
  done?: () => void;
}

export interface ChessSceneEvents {
  onSquareTap(square: Square): void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function makeCoordinateLabelTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.fillStyle = color;
    ctx.font = '500 28px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 32, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBoardShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, size * 0.14, half, half, size * 0.49);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    grad.addColorStop(0.58, 'rgba(0, 0, 0, 0.24)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePieceShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half - 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.20)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCastleBadgeTexture(label: 'O-O' | 'O-O-O'): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const padX = label === 'O-O-O' ? 14 : 36;
    const padY = 20;
    const rw = w - padX * 2;
    const rh = h - padY * 2;
    const r = rh / 2;

    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + rw - r, padY);
    ctx.arcTo(padX + rw, padY, padX + rw, padY + r, r);
    ctx.lineTo(padX + rw, padY + rh - r);
    ctx.arcTo(padX + rw, padY + rh, padX + rw - r, padY + rh, r);
    ctx.lineTo(padX + r, padY + rh);
    ctx.arcTo(padX, padY + rh, padX, padY + rh - r, r);
    ctx.lineTo(padX, padY + r);
    ctx.arcTo(padX, padY, padX + r, padY, r);
    ctx.closePath();

    ctx.fillStyle = '#141414';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#2F6FDB';
    ctx.stroke();

    ctx.fillStyle = '#F0F2EE';
    ctx.font = '500 50px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Merges an inner hairline border ring and an outer hairline border ring
 * into a single shared XZ-plane BufferGeometry around [rIn, rOut].
 */
export function makeDoubleOutlineRingGeometry(
  rIn: number,
  rOut: number,
  hairlineWidth: number,
  segments = 64,
): THREE.BufferGeometry {
  const innerRing = new THREE.RingGeometry(Math.max(0.001, rIn - hairlineWidth), rIn + 0.001, segments);
  const outerRing = new THREE.RingGeometry(rOut - 0.001, rOut + hairlineWidth, segments);
  innerRing.rotateX(-Math.PI / 2);
  outerRing.rotateX(-Math.PI / 2);

  const posA = innerRing.attributes.position.array as Float32Array;
  const posB = outerRing.attributes.position.array as Float32Array;
  const normA = innerRing.attributes.normal.array as Float32Array;
  const normB = outerRing.attributes.normal.array as Float32Array;
  const idxA = innerRing.index!.array;
  const idxB = outerRing.index!.array;

  const vertCountA = posA.length / 3;
  const pos = new Float32Array(posA.length + posB.length);
  pos.set(posA, 0);
  pos.set(posB, posA.length);

  const norm = new Float32Array(normA.length + normB.length);
  norm.set(normA, 0);
  norm.set(normB, normA.length);

  const idx = new Uint16Array(idxA.length + idxB.length);
  idx.set(idxA, 0);
  for (let i = 0; i < idxB.length; i++) {
    idx[idxA.length + i] = idxB[i] + vertCountA;
  }

  innerRing.dispose();
  outerRing.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(new THREE.BufferAttribute(idx, 1));
  return merged;
}

/**
 * Builds a crisp hollow square border mesh on the XZ plane inside [-halfOuter, +halfOuter].
 */
export function makeSquareBorderGeometry(
  halfOuter: number,
  halfInner: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfOuter, -halfOuter);
  shape.lineTo(halfOuter, -halfOuter);
  shape.lineTo(halfOuter, halfOuter);
  shape.lineTo(-halfOuter, halfOuter);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-halfInner, -halfInner);
  hole.lineTo(-halfInner, halfInner);
  hole.lineTo(halfInner, halfInner);
  hole.lineTo(halfInner, -halfInner);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class ChessBoardScene {
  private container: HTMLElement;
  private events: ChessSceneEvents;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140);
  private envTex: THREE.Texture;

  private boardRoot = new THREE.Group();
  private squaresGroup = new THREE.Group();
  private highlightsGroup = new THREE.Group();
  private piecesGroup = new THREE.Group();
  private effectsGroup = new THREE.Group();
  private labelsGroup = new THREE.Group();

  private pieceGeos: PieceGeometrySet;
  private whiteMat: THREE.MeshStandardMaterial;
  private blackMat: THREE.MeshPhysicalMaterial;
  private whiteEdgeMat: THREE.LineBasicMaterial;
  private blackEdgeMat: THREE.LineBasicMaterial;
  private whiteHullMat: THREE.MeshBasicMaterial;
  private blackHullMat: THREE.MeshBasicMaterial;
  private lightSqMat: THREE.MeshStandardMaterial;
  private darkSqMat: THREE.MeshStandardMaterial;
  private frameMat: THREE.MeshStandardMaterial;
  private hairlineMat: THREE.LineBasicMaterial;
  private boardShadowMat: THREE.MeshBasicMaterial;
  private pieceShadowMat: THREE.MeshBasicMaterial;
  private pieceShadowGeo: THREE.BufferGeometry;

  private lastMoveFromMat: THREE.MeshBasicMaterial;
  private lastMoveToMat: THREE.MeshBasicMaterial;
  private selectedFillMat: THREE.MeshBasicMaterial;
  private selectedBorderMat: THREE.MeshBasicMaterial;
  private legalBlueMat: THREE.MeshBasicMaterial;
  private legalBlueOutlineMat: THREE.MeshBasicMaterial;
  private checkMat: THREE.MeshBasicMaterial;

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  private squareMeshes = new Map<Square, THREE.Mesh>();
  private pieceEntries = new Map<Square, PieceMeshEntry>();
  private raycastTargets: THREE.Object3D[] = [];

  private selectedFillMesh: THREE.Mesh;
  private selectedBorderMesh: THREE.Mesh;
  private lastMoveFromMesh: THREE.Mesh;
  private lastMoveToMesh: THREE.Mesh;
  private checkMesh: THREE.Mesh;
  private legalDotGeo: THREE.BufferGeometry;
  private legalDotOutlineGeo: THREE.BufferGeometry;
  private legalCaptureGeo: THREE.BufferGeometry;
  private legalCaptureOutlineGeo: THREE.BufferGeometry;
  private legalSpecialInnerGeo: THREE.BufferGeometry;
  private legalSpecialInnerOutlineGeo: THREE.BufferGeometry;
  private legalCastleBadgeGeo: THREE.BufferGeometry;
  private castleShortMat: THREE.MeshBasicMaterial;
  private castleLongMat: THREE.MeshBasicMaterial;
  private legalIndicatorPool: Array<{
    dot: THREE.Mesh;
    dotOutline: THREE.Mesh;
    cap: THREE.Mesh;
    capOutline: THREE.Mesh;
    innerRing: THREE.Mesh;
    innerRingOutline: THREE.Mesh;
    castleBadge: THREE.Mesh;
  }> = [];

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  // Spherical orbit camera state
  private playerOrientation: PieceColor = 'w';
  private azimuth = 0;
  private targetAzimuth = 0;
  private polar = HOME_POLAR;
  private targetPolar = HOME_POLAR;
  private zoomFactor = HOME_ZOOM;
  private targetZoomFactor = HOME_ZOOM;
  private viewDirty = false;

  // Pointer & pinch tracking
  private activePointers = new Map<number, { x: number; y: number }>();
  private primaryPointer: {
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startedOnBoard: boolean;
    orbiting: boolean;
    movedPx: number;
  } | null = null;
  private lastPinchDist: number | null = null;

  // On-demand render + animation state
  private tweens: ActiveTween[] = [];
  private animatingPieces = new Set<THREE.Group>();
  private rafId = 0;
  private timeoutId = 0;
  private renderScheduled = false;
  private renderBusy = false;
  private renderQueued = false;
  private lastAnimTick = 0;
  private paused = false;
  private disposed = false;

  private reducedMotion = false;
  private mq: MediaQueryList | null = null;
  private ro: ResizeObserver;

  private onMqChange = () => {
    this.reducedMotion = !!this.mq?.matches;
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onContextRestored = () => {
    this.requestRender();
  };

  constructor(container: HTMLElement, events: ChessSceneEvents) {
    this.container = container;
    this.events = events;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;filter:none;';
    container.appendChild(this.canvas);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored);

    // Studio environment reflections (reduced ~39% for matte studio finish)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.34;

    // Balanced monochrome 3-point + hemisphere studio rig (lowered ~1/3 to avoid white blowout & glare)
    const hemi = new THREE.HemisphereLight(0xf8f9f7, 0x222222, 0.50);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.0);
    keyLight.position.set(5.5, 11.5, 7.5);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -5.5;
      keyLight.shadow.camera.right = 5.5;
      keyLight.shadow.camera.top = 5.5;
      keyLight.shadow.camera.bottom = -5.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Faint neutral rim light so opaque #111111 black pieces separate softly from dark ground
    const rimLight = new THREE.DirectionalLight(0xf0f2ee, 0.58);
    rimLight.position.set(-7.5, 6.2, -7.0);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe4e7e2, 0.24);
    fillLight.position.set(6.5, 4.0, -6.5);
    this.scene.add(fillLight);

    // Piece materials: matte ivory (no clearcoat) & opaque near-black #111111 with faint rim sheen only
    this.whiteMat = new THREE.MeshStandardMaterial({
      color: IVORY_HEX,
      roughness: 0.64,
      metalness: 0.02,
    });
    this.blackMat = new THREE.MeshPhysicalMaterial({
      color: 0x111111,
      roughness: 0.62,
      metalness: 0.03,
      sheen: 0.20,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xbac0b8),
    });

    // Contrasting piece hairlines & thin inverted silhouette hulls (unlit, never blow out under lights)
    this.whiteEdgeMat = new THREE.LineBasicMaterial({
      color: 0x111111,
      transparent: true,
      opacity: 0.70,
      depthWrite: false,
      toneMapped: false,
    });
    this.blackEdgeMat = new THREE.LineBasicMaterial({
      color: IVORY_HEX,
      transparent: true,
      opacity: 0.60,
      depthWrite: false,
      toneMapped: false,
    });
    this.whiteHullMat = new THREE.MeshBasicMaterial({
      color: 0x111111,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.70,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
      toneMapped: false,
    });
    this.blackHullMat = new THREE.MeshBasicMaterial({
      color: IVORY_HEX,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.60,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
      toneMapped: false,
    });

    // Board materials: matte ivory #F0F2EE & charcoal #1A1A1A, slim matte black bevelled frame
    this.lightSqMat = new THREE.MeshStandardMaterial({
      color: IVORY_HEX,
      roughness: 0.74,
      metalness: 0.0,
    });
    this.darkSqMat = new THREE.MeshStandardMaterial({
      color: CHARCOAL_HEX,
      roughness: 0.68,
      metalness: 0.02,
    });
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x0f0f0f,
      roughness: 0.66,
      metalness: 0.04,
    });
    this.hairlineMat = new THREE.LineBasicMaterial({
      color: 0x565955,
      transparent: true,
      opacity: 0.72,
    });

    const boardShadowTex = makeBoardShadowTexture();
    this.boardShadowMat = new THREE.MeshBasicMaterial({
      map: boardShadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    const pieceShadowTex = makePieceShadowTexture();
    this.pieceShadowMat = new THREE.MeshBasicMaterial({
      map: pieceShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.pieceShadowGeo = new THREE.PlaneGeometry(0.76, 0.76);
    this.pieceShadowGeo.rotateX(-Math.PI / 2);

    // Crisp geometry-based highlights (unlit & tone-mapping exempt), layered bottom-to-top:
    // 1. Last move (#C88B0F amber tint: 35% from, 50% to)
    // 2. Selected square (#047554 emerald 45% tint + solid border)
    // 3. King in check (#B91C1C red strictly for check)
    // 4. Legal indicators (#2F6FDB blue dot/ring/castle badge with #1E4FA8 hairline edges)
    this.lastMoveFromMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.lastMoveToMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.50,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.selectedFillMat = new THREE.MeshBasicMaterial({
      color: EMERALD_HEX,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.selectedBorderMat = new THREE.MeshBasicMaterial({
      color: EMERALD_HEX,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.checkMat = new THREE.MeshBasicMaterial({
      color: CHECK_RED_HEX,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.legalBlueOutlineMat = new THREE.MeshBasicMaterial({
      color: LEGAL_BLUE_DARK_HEX,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    });
    this.legalBlueMat = new THREE.MeshBasicMaterial({
      color: LEGAL_BLUE_HEX,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });

    this.disposableTexs.push(boardShadowTex, pieceShadowTex);
    this.disposableGeos.push(this.pieceShadowGeo);
    this.disposableMats.push(
      this.whiteMat,
      this.blackMat,
      this.whiteEdgeMat,
      this.blackEdgeMat,
      this.whiteHullMat,
      this.blackHullMat,
      this.lightSqMat,
      this.darkSqMat,
      this.frameMat,
      this.hairlineMat,
      this.boardShadowMat,
      this.pieceShadowMat,
      this.lastMoveFromMat,
      this.lastMoveToMat,
      this.selectedFillMat,
      this.selectedBorderMat,
      this.legalBlueMat,
      this.legalBlueOutlineMat,
      this.checkMat,
    );

    this.pieceGeos = createPieceGeometrySet();

    this.scene.add(this.boardRoot);
    this.boardRoot.add(this.squaresGroup, this.highlightsGroup, this.piecesGroup, this.effectsGroup, this.labelsGroup);

    this.buildBoardFrameAndSquares();

    // Shared real-geometry highlight shapes (>= 48 segments for crisp curves at all zoom levels)
    const squareTintGeo = new THREE.PlaneGeometry(0.992, 0.992);
    squareTintGeo.rotateX(-Math.PI / 2);

    const selectedBorderGeo = makeSquareBorderGeometry(0.496, 0.458);

    this.legalDotGeo = new THREE.CircleGeometry(0.15, 56);
    this.legalDotGeo.rotateX(-Math.PI / 2);
    this.legalDotOutlineGeo = new THREE.RingGeometry(0.148, 0.163, 56);
    this.legalDotOutlineGeo.rotateX(-Math.PI / 2);

    this.legalCaptureGeo = new THREE.RingGeometry(0.380, 0.428, 64);
    this.legalCaptureGeo.rotateX(-Math.PI / 2);
    this.legalCaptureOutlineGeo = makeDoubleOutlineRingGeometry(0.380, 0.428, 0.012, 64);

    this.legalSpecialInnerGeo = new THREE.RingGeometry(0.246, 0.278, 64);
    this.legalSpecialInnerGeo.rotateX(-Math.PI / 2);
    this.legalSpecialInnerOutlineGeo = makeDoubleOutlineRingGeometry(0.246, 0.278, 0.009, 64);

    this.legalCastleBadgeGeo = new THREE.PlaneGeometry(0.52, 0.26);
    this.legalCastleBadgeGeo.rotateX(-Math.PI / 2);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const castleShortTex = makeCastleBadgeTexture('O-O');
    castleShortTex.anisotropy = maxAniso;
    const castleLongTex = makeCastleBadgeTexture('O-O-O');
    castleLongTex.anisotropy = maxAniso;

    this.castleShortMat = new THREE.MeshBasicMaterial({
      map: castleShortTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -7,
      polygonOffsetUnits: -7,
    });
    this.castleLongMat = new THREE.MeshBasicMaterial({
      map: castleLongTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -7,
      polygonOffsetUnits: -7,
    });

    this.disposableTexs.push(castleShortTex, castleLongTex);
    this.disposableMats.push(this.castleShortMat, this.castleLongMat);
    this.disposableGeos.push(
      squareTintGeo,
      selectedBorderGeo,
      this.legalDotGeo,
      this.legalDotOutlineGeo,
      this.legalCaptureGeo,
      this.legalCaptureOutlineGeo,
      this.legalSpecialInnerGeo,
      this.legalSpecialInnerOutlineGeo,
      this.legalCastleBadgeGeo,
    );

    this.lastMoveFromMesh = new THREE.Mesh(squareTintGeo, this.lastMoveFromMat);
    this.lastMoveFromMesh.position.y = 0.0011;
    this.lastMoveFromMesh.renderOrder = 1;
    this.lastMoveFromMesh.visible = false;

    this.lastMoveToMesh = new THREE.Mesh(squareTintGeo, this.lastMoveToMat);
    this.lastMoveToMesh.position.y = 0.0011;
    this.lastMoveToMesh.renderOrder = 1;
    this.lastMoveToMesh.visible = false;

    this.selectedFillMesh = new THREE.Mesh(squareTintGeo, this.selectedFillMat);
    this.selectedFillMesh.position.y = 0.0015;
    this.selectedFillMesh.renderOrder = 2;
    this.selectedFillMesh.visible = false;

    this.selectedBorderMesh = new THREE.Mesh(selectedBorderGeo, this.selectedBorderMat);
    this.selectedBorderMesh.position.y = 0.0017;
    this.selectedBorderMesh.renderOrder = 2;
    this.selectedBorderMesh.visible = false;

    this.checkMesh = new THREE.Mesh(squareTintGeo, this.checkMat);
    this.checkMesh.position.y = 0.0020;
    this.checkMesh.renderOrder = 3;
    this.checkMesh.visible = false;

    this.highlightsGroup.add(
      this.lastMoveFromMesh,
      this.lastMoveToMesh,
      this.selectedFillMesh,
      this.selectedBorderMesh,
      this.checkMesh,
    );

    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = !!this.mq?.matches;
    this.mq?.addEventListener?.('change', this.onMqChange);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);

    this.ro = new ResizeObserver(() => this.handleResize());
    this.ro.observe(container);
    this.handleResize();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.updateCameraTransform();
    this.requestRender();
  }

  private buildBoardFrameAndSquares() {
    // Soft contact shadow grounded under the plinth (zero glow)
    const contactPlaneGeo = new THREE.PlaneGeometry(11.4, 11.4);
    contactPlaneGeo.rotateX(-Math.PI / 2);
    const contactShadow = new THREE.Mesh(contactPlaneGeo, this.boardShadowMat);
    contactShadow.position.y = -0.22;
    this.squaresGroup.add(contactShadow);
    this.disposableGeos.push(contactPlaneGeo);

    // Slim black bevelled frame around the 8x8 playing surface
    const outerHalf = 4.44;
    const cornerR = 0.14;
    const frameShape = new THREE.Shape();
    frameShape.moveTo(-outerHalf + cornerR, -outerHalf);
    frameShape.lineTo(outerHalf - cornerR, -outerHalf);
    frameShape.quadraticCurveTo(outerHalf, -outerHalf, outerHalf, -outerHalf + cornerR);
    frameShape.lineTo(outerHalf, outerHalf - cornerR);
    frameShape.quadraticCurveTo(outerHalf, outerHalf, outerHalf - cornerR, outerHalf);
    frameShape.lineTo(-outerHalf + cornerR, outerHalf);
    frameShape.quadraticCurveTo(-outerHalf, outerHalf, -outerHalf, outerHalf - cornerR);
    frameShape.lineTo(-outerHalf, -outerHalf + cornerR);
    frameShape.quadraticCurveTo(-outerHalf, -outerHalf, -outerHalf + cornerR, -outerHalf);

    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 2,
      curveSegments: 6,
    });
    frameGeo.rotateX(-Math.PI / 2);
    frameGeo.translate(0, -0.208, 0);
    frameGeo.computeVertexNormals();
    const frameMesh = new THREE.Mesh(frameGeo, this.frameMat);
    frameMesh.receiveShadow = !this.isSoftwareGl;
    this.squaresGroup.add(frameMesh);
    this.disposableGeos.push(frameGeo);

    // Thin hairline edge framing the 64 squares cleanly
    const h = 4.015;
    const hy = 0.002;
    const hairlinePts = new Float32Array([
      -h, hy, -h,   h, hy, -h,
       h, hy, -h,   h, hy,  h,
       h, hy,  h,  -h, hy,  h,
      -h, hy,  h,  -h, hy, -h,
    ]);
    const hairlineGeo = new THREE.BufferGeometry();
    hairlineGeo.setAttribute('position', new THREE.BufferAttribute(hairlinePts, 3));
    const hairlineLoop = new THREE.LineSegments(hairlineGeo, this.hairlineMat);
    this.squaresGroup.add(hairlineLoop);
    this.disposableGeos.push(hairlineGeo);

    // 64 squares: ivory #F0F2EE and charcoal #1A1A1A
    const sqGeo = new THREE.BoxGeometry(0.996, 0.04, 0.996);
    sqGeo.translate(0, -0.02, 0);
    this.disposableGeos.push(sqGeo);

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const sqName = `${FILES[file]}${rank + 1}` as Square;
        const light = isLightSquare(file, rank);
        const mesh = new THREE.Mesh(sqGeo, light ? this.lightSqMat : this.darkSqMat);
        mesh.position.set(file - 3.5, 0, 3.5 - rank);
        mesh.receiveShadow = !this.isSoftwareGl;
        mesh.userData.square = sqName;
        this.squaresGroup.add(mesh);
        this.squareMeshes.set(sqName, mesh);
        this.raycastTargets.push(mesh);
      }
    }

    this.buildCoordinateLabels();
  }

  private buildCoordinateLabels() {
    const labelGeo = new THREE.PlaneGeometry(0.28, 0.28);
    labelGeo.rotateX(-Math.PI / 2);
    this.disposableGeos.push(labelGeo);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const addLabel = (text: string, x: number, z: number, rotY = 0) => {
      const tex = makeCoordinateLabelTexture(text, 'rgba(240, 242, 238, 0.44)');
      tex.anisotropy = maxAniso;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      this.disposableTexs.push(tex);
      this.disposableMats.push(mat);

      const mesh = new THREE.Mesh(labelGeo, mat);
      mesh.position.set(x, -0.001, z);
      mesh.rotation.y = rotY;
      this.labelsGroup.add(mesh);
    };

    for (let i = 0; i < 8; i++) {
      const fileChar = FILES[i];
      addLabel(fileChar, i - 3.5, 4.24, 0);
      addLabel(fileChar, i - 3.5, -4.24, Math.PI);

      const rankChar = String(i + 1);
      addLabel(rankChar, -4.24, 3.5 - i, 0);
      addLabel(rankChar, 4.24, 3.5 - i, Math.PI);
    }
  }

  private createPieceGroup(type: PieceSymbol, color: PieceColor, square: Square): PieceMeshEntry {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const parts = piecePartsForType(this.pieceGeos, type);
    const mat = color === 'w' ? this.whiteMat : this.blackMat;
    const edgeMat = color === 'w' ? this.whiteEdgeMat : this.blackEdgeMat;
    const hullMat = color === 'w' ? this.whiteHullMat : this.blackHullMat;

    for (const part of parts) {
      const mesh = new THREE.Mesh(part.meshGeo, mat);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      mesh.userData.square = square;
      bodyGroup.add(mesh);

      if (part.hullScale !== null) {
        const s = part.hullScale;
        const hull = new THREE.Mesh(part.meshGeo, hullMat);
        hull.castShadow = false;
        hull.receiveShadow = false;
        hull.userData.isOutlineHull = true;
        hull.scale.setScalar(s);
        hull.position.set(
          part.center.x * (1 - s),
          part.center.y * (1 - s),
          part.center.z * (1 - s),
        );
        hull.raycast = () => {};
        bodyGroup.add(hull);
      }

      if (part.edgeGeo.attributes.position && part.edgeGeo.attributes.position.count > 0) {
        const edges = new THREE.LineSegments(part.edgeGeo, edgeMat);
        const es = 1.0015;
        edges.scale.setScalar(es);
        edges.position.set(
          part.center.x * (1 - es),
          part.center.y * (1 - es),
          part.center.z * (1 - es),
        );
        edges.userData.isEdgeLine = true;
        edges.raycast = () => {};
        bodyGroup.add(edges);
      }
    }

    // Knights face forward toward opponent (-Z for White, +Z for Black)
    if (type === 'n') {
      bodyGroup.rotation.y = color === 'w' ? 0 : Math.PI;
    }

    const shadowMesh = new THREE.Mesh(this.pieceShadowGeo, this.pieceShadowMat);
    shadowMesh.position.y = 0.0023;
    shadowMesh.renderOrder = 4;

    group.add(shadowMesh, bodyGroup);
    group.userData.square = square;
    bodyGroup.userData.square = square;

    return { group, bodyGroup, shadowMesh, square, color, type };
  }

  /**
   * Syncs the 3D pieces to match the authoritative board state.
   * When `move` is provided and reduced motion is off, slides/fades smoothly.
   */
  syncBoard(pieces: BoardPiece[], move?: ChessMoveRecord | null) {
    const remainingTweens: ActiveTween[] = [];
    for (const tw of this.tweens) {
      if (tw.kind === 'piece') {
        tw.step(1);
        tw.done?.();
      } else {
        remainingTweens.push(tw);
      }
    }
    this.tweens = remainingTweens;
    this.animatingPieces.clear();

    if (!move || this.reducedMotion || this.paused) {
      this.rebuildAllPieces(pieces);
      this.requestRender();
      return;
    }

    const movingEntry = this.pieceEntries.get(move.from);
    if (!movingEntry) {
      this.rebuildAllPieces(pieces);
      this.requestRender();
      return;
    }

    // Short fade on capture
    const capSq = move.capturedSquare;
    if (capSq) {
      const captured = this.pieceEntries.get(capSq);
      if (captured) {
        this.pieceEntries.delete(capSq);
        this.effectsGroup.add(captured.group);
        this.animateCaptureFade(captured);
      }
    }

    this.pieceEntries.delete(move.from);

    let finalEntry = movingEntry;
    if (move.promotion && move.promotion !== movingEntry.type) {
      this.piecesGroup.remove(movingEntry.group);
      finalEntry = this.createPieceGroup(move.promotion, movingEntry.color, move.to);
      const startPos = squareToCoords(move.from);
      finalEntry.group.position.set(startPos.x, 0, startPos.z);
      this.piecesGroup.add(finalEntry.group);
    } else {
      finalEntry.square = move.to;
      finalEntry.group.userData.square = move.to;
      finalEntry.bodyGroup.userData.square = move.to;
      finalEntry.bodyGroup.traverse((obj) => {
        obj.userData.square = move.to;
      });
    }

    this.pieceEntries.set(move.to, finalEntry);

    const fromPos = squareToCoords(move.from);
    const toPos = squareToCoords(move.to);
    const isKnight = movingEntry.type === 'n';
    this.animatePieceMove(
      finalEntry,
      fromPos.x,
      fromPos.z,
      toPos.x,
      toPos.z,
      isKnight ? 0.36 : 0.015,
    );

    if (move.castleRook) {
      const rookEntry = this.pieceEntries.get(move.castleRook.from);
      if (rookEntry) {
        this.pieceEntries.delete(move.castleRook.from);
        rookEntry.square = move.castleRook.to;
        rookEntry.group.userData.square = move.castleRook.to;
        rookEntry.bodyGroup.userData.square = move.castleRook.to;
        rookEntry.bodyGroup.traverse((obj) => {
          obj.userData.square = move.castleRook!.to;
        });
        this.pieceEntries.set(move.castleRook.to, rookEntry);
        const rFrom = squareToCoords(move.castleRook.from);
        const rTo = squareToCoords(move.castleRook.to);
        this.animatePieceMove(rookEntry, rFrom.x, rFrom.z, rTo.x, rTo.z, 0.015);
      }
    }

    this.refreshRaycastTargets();
    this.requestRender();
  }

  private rebuildAllPieces(pieces: BoardPiece[]) {
    this.animatingPieces.clear();
    for (const entry of this.pieceEntries.values()) {
      this.piecesGroup.remove(entry.group);
    }
    this.pieceEntries.clear();

    while (this.effectsGroup.children.length > 0) {
      this.effectsGroup.remove(this.effectsGroup.children[0]);
    }

    for (const p of pieces) {
      const entry = this.createPieceGroup(p.type, p.color, p.square);
      const pos = squareToCoords(p.square);
      entry.group.position.set(pos.x, 0, pos.z);
      this.piecesGroup.add(entry.group);
      this.pieceEntries.set(p.square, entry);
    }

    this.refreshRaycastTargets();
  }

  private refreshRaycastTargets() {
    this.raycastTargets = [];
    for (const sqMesh of this.squareMeshes.values()) {
      this.raycastTargets.push(sqMesh);
    }
    for (const entry of this.pieceEntries.values()) {
      this.raycastTargets.push(entry.bodyGroup);
    }
  }

  private animatePieceMove(
    entry: PieceMeshEntry,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    arcHeight: number,
  ) {
    this.animatingPieces.add(entry.group);
    this.addTween('piece', 200, (k) => {
      const e = easeOutCubic(k);
      entry.group.position.x = x0 + (x1 - x0) * e;
      entry.group.position.z = z0 + (z1 - z0) * e;
      entry.bodyGroup.position.y = Math.sin(k * Math.PI) * arcHeight;
      const liftRatio = Math.sin(k * Math.PI);
      entry.shadowMesh.scale.setScalar(1 - liftRatio * 0.16);
    }, () => {
      this.animatingPieces.delete(entry.group);
      entry.group.position.set(x1, 0, z1);
      entry.bodyGroup.position.y = 0;
      entry.shadowMesh.scale.setScalar(1);
    });
  }

  private animateCaptureFade(entry: PieceMeshEntry) {
    const fadeMat = (entry.color === 'w' ? this.whiteMat : this.blackMat).clone();
    fadeMat.transparent = true;
    fadeMat.opacity = 1;
    fadeMat.depthWrite = false;

    const baseLineOpacity = entry.color === 'w' ? 0.70 : 0.60;
    const fadeEdgeMat = (entry.color === 'w' ? this.whiteEdgeMat : this.blackEdgeMat).clone();
    const fadeHullMat = (entry.color === 'w' ? this.whiteHullMat : this.blackHullMat).clone();

    const fadeShadowMat = this.pieceShadowMat.clone();
    fadeShadowMat.opacity = 0.42;

    entry.bodyGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.material = obj.userData.isOutlineHull ? fadeHullMat : fadeMat;
        obj.castShadow = false;
      } else if (obj instanceof THREE.LineSegments) {
        obj.material = fadeEdgeMat;
      }
    });
    entry.shadowMesh.material = fadeShadowMat;

    this.addTween('piece', 180, (k) => {
      const e = easeOutCubic(k);
      const rem = Math.max(0, 1 - e);
      fadeMat.opacity = rem;
      fadeEdgeMat.opacity = baseLineOpacity * rem;
      fadeHullMat.opacity = baseLineOpacity * rem;
      fadeShadowMat.opacity = 0.42 * rem;
      entry.bodyGroup.scale.setScalar(1 - e * 0.14);
      entry.bodyGroup.position.y = e * 0.12;
    }, () => {
      this.effectsGroup.remove(entry.group);
      fadeMat.dispose();
      fadeEdgeMat.dispose();
      fadeHullMat.dispose();
      fadeShadowMat.dispose();
    });
  }

  setHighlights(params: {
    selectedSquare: Square | null;
    legalTargets: LegalTarget[];
    lastMove: { from: Square; to: Square } | null;
    checkedKingSquare: Square | null;
  }) {
    const { selectedSquare, legalTargets, lastMove, checkedKingSquare } = params;

    // Gentle lift when selected while shadow remains grounded
    for (const [sq, entry] of this.pieceEntries.entries()) {
      if (this.animatingPieces.has(entry.group)) continue;
      const shouldLift = sq === selectedSquare && !this.reducedMotion;
      entry.bodyGroup.position.y = shouldLift ? 0.095 : 0;
      entry.shadowMesh.scale.setScalar(shouldLift ? 0.92 : 1);
    }

    if (lastMove) {
      const f = squareToCoords(lastMove.from);
      const t = squareToCoords(lastMove.to);
      this.lastMoveFromMesh.position.set(f.x, 0.0011, f.z);
      this.lastMoveToMesh.position.set(t.x, 0.0011, t.z);
      this.lastMoveFromMesh.visible = true;
      this.lastMoveToMesh.visible = true;
    } else {
      this.lastMoveFromMesh.visible = false;
      this.lastMoveToMesh.visible = false;
    }

    if (selectedSquare) {
      const s = squareToCoords(selectedSquare);
      this.selectedFillMesh.position.set(s.x, 0.0015, s.z);
      this.selectedBorderMesh.position.set(s.x, 0.0017, s.z);
      this.selectedFillMesh.visible = true;
      this.selectedBorderMesh.visible = true;
    } else {
      this.selectedFillMesh.visible = false;
      this.selectedBorderMesh.visible = false;
    }

    if (checkedKingSquare) {
      const c = squareToCoords(checkedKingSquare);
      this.checkMesh.position.set(c.x, 0.0020, c.z);
      this.checkMesh.visible = true;
    } else {
      this.checkMesh.visible = false;
    }

    // Ensure indicator pool is large enough and hide unused slots (zero per-move allocations)
    while (this.legalIndicatorPool.length < legalTargets.length) {
      const dotOutline = new THREE.Mesh(this.legalDotOutlineGeo, this.legalBlueOutlineMat);
      dotOutline.renderOrder = 5;
      dotOutline.visible = false;
      const dot = new THREE.Mesh(this.legalDotGeo, this.legalBlueMat);
      dot.renderOrder = 6;
      dot.visible = false;
      const capOutline = new THREE.Mesh(this.legalCaptureOutlineGeo, this.legalBlueOutlineMat);
      capOutline.renderOrder = 5;
      capOutline.visible = false;
      const cap = new THREE.Mesh(this.legalCaptureGeo, this.legalBlueMat);
      cap.renderOrder = 6;
      cap.visible = false;
      const innerRingOutline = new THREE.Mesh(this.legalSpecialInnerOutlineGeo, this.legalBlueOutlineMat);
      innerRingOutline.renderOrder = 5;
      innerRingOutline.visible = false;
      const innerRing = new THREE.Mesh(this.legalSpecialInnerGeo, this.legalBlueMat);
      innerRing.renderOrder = 6;
      innerRing.visible = false;
      const castleBadge = new THREE.Mesh(this.legalCastleBadgeGeo, this.castleShortMat);
      castleBadge.renderOrder = 7;
      castleBadge.visible = false;
      this.highlightsGroup.add(
        dotOutline,
        dot,
        capOutline,
        cap,
        innerRingOutline,
        innerRing,
        castleBadge,
      );
      this.legalIndicatorPool.push({
        dot,
        dotOutline,
        cap,
        capOutline,
        innerRing,
        innerRingOutline,
        castleBadge,
      });
    }

    const badgeRotY = this.playerOrientation === 'b' ? Math.PI : 0;

    for (let i = 0; i < this.legalIndicatorPool.length; i++) {
      const slot = this.legalIndicatorPool[i];
      if (i >= legalTargets.length) {
        slot.dot.visible = false;
        slot.dotOutline.visible = false;
        slot.cap.visible = false;
        slot.capOutline.visible = false;
        slot.innerRing.visible = false;
        slot.innerRingOutline.visible = false;
        slot.castleBadge.visible = false;
        continue;
      }
      const target = legalTargets[i];
      const pos = squareToCoords(target.to);
      if (target.isCastle) {
        slot.dot.visible = false;
        slot.dotOutline.visible = false;
        slot.capOutline.position.set(pos.x, 0.0032, pos.z);
        slot.cap.position.set(pos.x, 0.0035, pos.z);
        slot.innerRingOutline.position.set(pos.x, 0.0032, pos.z);
        slot.innerRing.position.set(pos.x, 0.0035, pos.z);
        const isLongCastle = target.castleSide === 'q' || target.to[0] === 'c';
        slot.castleBadge.material = isLongCastle ? this.castleLongMat : this.castleShortMat;
        slot.castleBadge.position.set(pos.x, 0.0040, pos.z);
        slot.castleBadge.rotation.y = badgeRotY;
        slot.capOutline.visible = true;
        slot.cap.visible = true;
        slot.innerRingOutline.visible = true;
        slot.innerRing.visible = true;
        slot.castleBadge.visible = true;
      } else if (target.isEnPassant) {
        slot.dot.visible = false;
        slot.dotOutline.visible = false;
        slot.castleBadge.visible = false;
        slot.capOutline.position.set(pos.x, 0.0032, pos.z);
        slot.cap.position.set(pos.x, 0.0035, pos.z);
        slot.innerRingOutline.position.set(pos.x, 0.0032, pos.z);
        slot.innerRing.position.set(pos.x, 0.0035, pos.z);
        slot.capOutline.visible = true;
        slot.cap.visible = true;
        slot.innerRingOutline.visible = true;
        slot.innerRing.visible = true;
      } else if (target.isCapture) {
        slot.dot.visible = false;
        slot.dotOutline.visible = false;
        slot.innerRing.visible = false;
        slot.innerRingOutline.visible = false;
        slot.castleBadge.visible = false;
        slot.capOutline.position.set(pos.x, 0.0032, pos.z);
        slot.cap.position.set(pos.x, 0.0035, pos.z);
        slot.capOutline.visible = true;
        slot.cap.visible = true;
      } else {
        slot.cap.visible = false;
        slot.capOutline.visible = false;
        slot.innerRing.visible = false;
        slot.innerRingOutline.visible = false;
        slot.castleBadge.visible = false;
        slot.dotOutline.position.set(pos.x, 0.0032, pos.z);
        slot.dot.position.set(pos.x, 0.0035, pos.z);
        slot.dotOutline.visible = true;
        slot.dot.visible = true;
      }
    }

    this.requestRender();
  }

  setLight(light: boolean) {
    // Keep exact ivory #F0F2EE & charcoal #1A1A1A squares; gently tune frame & shadow opacity
    this.lightSqMat.color.setHex(IVORY_HEX);
    this.darkSqMat.color.setHex(CHARCOAL_HEX);
    this.frameMat.color.setHex(light ? 0x161616 : 0x0e0e0e);
    this.boardShadowMat.opacity = light ? 0.36 : 0.72;
    this.requestRender();
  }

  setOrientation(color: PieceColor, animate = false) {
    if (this.playerOrientation === color && !animate) return;
    this.playerOrientation = color;
    const homeAz = color === 'w' ? 0 : Math.PI;
    if (!animate || this.reducedMotion) {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = HOME_POLAR;
      this.targetPolar = HOME_POLAR;
      this.zoomFactor = HOME_ZOOM;
      this.targetZoomFactor = HOME_ZOOM;
      this.updateCameraTransform();
      this.requestRender();
      return;
    }
    this.resetView();
  }

  zoomBy(multiplier: number) {
    this.targetZoomFactor = clamp(this.targetZoomFactor * multiplier, 0.62, 1.65);
    this.viewDirty = true;
    if (this.reducedMotion) {
      this.zoomFactor = this.targetZoomFactor;
      this.viewDirty = false;
      this.updateCameraTransform();
    }
    this.requestRender();
  }

  resetView() {
    const homeAz = this.playerOrientation === 'w' ? 0 : Math.PI;

    if (this.reducedMotion) {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = HOME_POLAR;
      this.targetPolar = HOME_POLAR;
      this.zoomFactor = HOME_ZOOM;
      this.targetZoomFactor = HOME_ZOOM;
      this.viewDirty = false;
      this.updateCameraTransform();
      this.requestRender();
      return;
    }

    const startAz = this.azimuth;
    let deltaAz = ((homeAz - startAz + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (deltaAz < -Math.PI) deltaAz += Math.PI * 2;
    const startPolar = this.polar;
    const startZoom = this.zoomFactor;
    this.viewDirty = false;

    this.tweens = this.tweens.filter((t) => t.kind !== 'camera');
    this.addTween('camera', 460, (k) => {
      const e = easeInOutCubic(k);
      this.azimuth = startAz + deltaAz * e;
      this.targetAzimuth = this.azimuth;
      this.polar = startPolar + (HOME_POLAR - startPolar) * e;
      this.targetPolar = this.polar;
      this.zoomFactor = startZoom + (HOME_ZOOM - startZoom) * e;
      this.targetZoomFactor = this.zoomFactor;
      this.updateCameraTransform();
    }, () => {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = HOME_POLAR;
      this.targetPolar = HOME_POLAR;
      this.zoomFactor = HOME_ZOOM;
      this.targetZoomFactor = HOME_ZOOM;
      this.updateCameraTransform();
    });
    this.requestRender();
  }

  private fitDistance(): number {
    const aspect = Math.max(0.35, this.camera.aspect);
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const tanV = Math.tan(vFov / 2);
    const tanH = tanV * aspect;

    // Conservative half-extent covering slim frame (+/-4.48) plus subtle breathing margin
    const halfBoard = 4.65;
    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);

    // Ensure front edge corners never clip horizontally on tablet portrait or phones
    const needH = halfBoard / tanH + halfBoard * sinP;
    // Ensure top king finials and front edge clear top/bottom HUD comfortably
    const needV = (halfBoard * cosP + 0.9) / tanV + halfBoard * sinP;
    const pad = aspect < 1 ? 1.09 : 1.07;
    return Math.max(needH, needV) * pad;
  }

  private updateCameraTransform() {
    const dist = clamp(this.fitDistance() * this.zoomFactor, 5.8, 62);
    const sinP = Math.sin(this.polar);
    const cosP = Math.cos(this.polar);
    this.camera.position.set(
      dist * sinP * Math.sin(this.azimuth),
      dist * cosP,
      dist * sinP * Math.cos(this.azimuth),
    );
    this.camera.lookAt(0, 0, 0);
  }

  // ---- Input Handling -----------------------------------------------------

  private pickSquare(clientX: number, clientY: number): Square | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.userData.square) obj = obj.parent;
      if (obj?.userData.square) {
        return obj.userData.square as Square;
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    if (this.activePointers.size === 1) {
      const hitSquare = this.pickSquare(e.clientX, e.clientY);
      this.primaryPointer = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startedOnBoard: hitSquare !== null,
        orbiting: hitSquare === null,
        movedPx: 0,
      };
      this.lastPinchDist = null;
    } else if (this.activePointers.size >= 2) {
      this.primaryPointer = null;
      this.lastPinchDist = this.computePinchDist();
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.activePointers.has(e.pointerId)) return;
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.activePointers.size >= 2) {
      const dist = this.computePinchDist();
      if (dist !== null && this.lastPinchDist !== null && dist > 1) {
        const scale = this.lastPinchDist / dist;
        this.targetZoomFactor = clamp(this.targetZoomFactor * scale, 0.62, 1.65);
        this.viewDirty = true;
        if (this.reducedMotion) {
          this.zoomFactor = this.targetZoomFactor;
          this.viewDirty = false;
          this.updateCameraTransform();
        }
        this.requestRender();
      }
      this.lastPinchDist = dist;
      return;
    }

    const p = this.primaryPointer;
    if (!p || p.id !== e.pointerId) return;

    const dx = e.clientX - p.lastX;
    const dy = e.clientY - p.lastY;
    p.lastX = e.clientX;
    p.lastY = e.clientY;
    p.movedPx = Math.hypot(e.clientX - p.startX, e.clientY - p.startY);

    if (!p.orbiting && p.movedPx > 12) {
      p.orbiting = true;
    }

    if (p.orbiting) {
      this.targetAzimuth -= dx * 0.0075;
      this.targetPolar = clamp(
        this.targetPolar - dy * 0.0065,
        THREE.MathUtils.degToRad(16),
        THREE.MathUtils.degToRad(74),
      );
      this.viewDirty = true;
      if (this.reducedMotion) {
        this.azimuth = this.targetAzimuth;
        this.polar = this.targetPolar;
        this.viewDirty = false;
        this.updateCameraTransform();
      }
      this.requestRender();
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    this.releasePointer(e.pointerId, false, e.clientX, e.clientY);
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.releasePointer(e.pointerId, true, e.clientX, e.clientY);
  };

  private releasePointer(pointerId: number, cancelled: boolean, clientX: number, clientY: number) {
    this.activePointers.delete(pointerId);
    try {
      if (this.canvas.hasPointerCapture?.(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      /* ignore */
    }

    if (this.activePointers.size < 2) {
      this.lastPinchDist = null;
    }

    const p = this.primaryPointer;
    if (p && p.id === pointerId) {
      this.primaryPointer = null;
      if (!cancelled && !p.orbiting && p.movedPx <= 12) {
        const sq = this.pickSquare(clientX, clientY);
        if (sq) {
          this.events.onSquareTap(sq);
        }
      }
    }
  }

  private computePinchDist(): number | null {
    if (this.activePointers.size < 2) return null;
    let first: { x: number; y: number } | null = null;
    for (const pt of this.activePointers.values()) {
      if (!first) {
        first = pt;
      } else {
        return Math.hypot(first.x - pt.x, first.y - pt.y);
      }
    }
    return null;
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.zoomBy(Math.exp(e.deltaY * 0.001));
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  // ---- On-Demand Rendering & Tweens --------------------------------------

  private addTween(kind: 'piece' | 'camera', dur: number, step: (k: number) => void, done?: () => void) {
    this.tweens.push({ kind, start: performance.now(), dur: Math.max(1, dur), step, done });
    this.requestRender();
  }

  private handleResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateCameraTransform();
    this.requestRender();
  }

  setPaused(paused: boolean) {
    if (this.disposed || this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      cancelAnimationFrame(this.rafId);
      window.clearTimeout(this.timeoutId);
      this.renderScheduled = false;
      this.renderBusy = false;
      this.renderQueued = false;
      this.lastAnimTick = 0;
      for (const tw of this.tweens) {
        tw.step(1);
        tw.done?.();
      }
      this.tweens = [];
      this.animatingPieces.clear();
    } else {
      this.handleResize();
      this.requestRender();
    }
  }

  private requestRender() {
    if (this.disposed || this.paused) return;
    if (this.renderBusy) {
      this.renderQueued = true;
      return;
    }
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    this.rafId = requestAnimationFrame(this.drawFrame);
  }

  private drawFrame = (now: number) => {
    this.renderScheduled = false;
    if (this.disposed || this.paused) return;
    this.renderBusy = true;

    const dt = this.lastAnimTick > 0 ? Math.min(0.05, (now - this.lastAnimTick) / 1000) : 1 / 60;
    this.lastAnimTick = now;

    // Advance tweens in-place without allocating replacement arrays
    let hasMoreWork = false;
    if (this.tweens.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.tweens.length; i++) {
        const tw = this.tweens[i];
        const k = clamp((now - tw.start) / tw.dur, 0, 1);
        tw.step(k);
        if (k >= 1) {
          tw.done?.();
        } else {
          this.tweens[writeIdx++] = tw;
        }
      }
      this.tweens.length = writeIdx;
      if (writeIdx > 0) hasMoreWork = true;
    }

    if (this.viewDirty) {
      const alpha = this.isSoftwareGl ? 1 : 1 - Math.exp(-16 * dt);
      this.azimuth += (this.targetAzimuth - this.azimuth) * alpha;
      this.polar += (this.targetPolar - this.polar) * alpha;
      this.zoomFactor += (this.targetZoomFactor - this.zoomFactor) * alpha;
      this.updateCameraTransform();

      const remaining =
        Math.abs(this.targetAzimuth - this.azimuth) +
        Math.abs(this.targetPolar - this.polar) +
        Math.abs(this.targetZoomFactor - this.zoomFactor);

      if (remaining < 1e-4) {
        this.azimuth = this.targetAzimuth;
        this.polar = this.targetPolar;
        this.zoomFactor = this.targetZoomFactor;
        this.updateCameraTransform();
        this.viewDirty = false;
      } else {
        hasMoreWork = true;
      }
    }

    this.renderer.render(this.scene, this.camera);

    const finishFrame = () => {
      this.renderBusy = false;
      if (this.disposed) return;
      if (hasMoreWork || this.renderQueued) {
        this.renderQueued = false;
        this.requestRender();
      } else {
        this.lastAnimTick = 0;
      }
    };

    if (this.isSoftwareGl) {
      this.afterSoftwareDraw(finishFrame);
    } else {
      finishFrame();
    }
  };

  private afterSoftwareDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        this.timeoutId = window.setTimeout(cb, 30);
        return;
      }
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.timeoutId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.timeoutId = window.setTimeout(cb, 60);
        }
      };
      this.timeoutId = window.setTimeout(poll, 5);
    } catch {
      this.timeoutId = window.setTimeout(cb, 60);
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    this.ro.disconnect();
    this.mq?.removeEventListener?.('change', this.onMqChange);

    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);

    for (const tw of this.tweens) {
      if (tw.kind === 'piece') {
        tw.done?.();
      }
    }
    this.tweens = [];
    this.animatingPieces.clear();
    this.legalIndicatorPool = [];

    this.pieceGeos.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTexs) t.dispose();
    this.envTex.dispose();

    this.renderer.dispose();
    this.canvas.remove();
  }
}

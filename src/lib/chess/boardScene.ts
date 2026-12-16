import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createPieceGeometrySet, geometriesForPiece, type PieceGeometrySet } from './pieces';
import type { BoardPiece, ChessMoveRecord, LegalTarget, PieceColor, PieceSymbol, Square } from './types';

const AMBER_HEX = 0xc88b0f;
const CHECK_RED_HEX = 0xdc2626;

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
    ctx.font = '600 32px Syne, "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 32, 34);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class ChessBoardScene {
  private container: HTMLElement;
  private events: ChessSceneEvents;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  private envTex: THREE.Texture;

  private boardRoot = new THREE.Group();
  private squaresGroup = new THREE.Group();
  private highlightsGroup = new THREE.Group();
  private piecesGroup = new THREE.Group();
  private effectsGroup = new THREE.Group();
  private labelsGroup = new THREE.Group();

  private pieceGeos: PieceGeometrySet;
  private whiteMat: THREE.MeshStandardMaterial;
  private whiteBaseMat: THREE.MeshStandardMaterial;
  private blackMat: THREE.MeshStandardMaterial;
  private blackBaseMat: THREE.MeshStandardMaterial;
  private lightSqMat: THREE.MeshStandardMaterial;
  private darkSqMat: THREE.MeshStandardMaterial;
  private frameMat: THREE.MeshStandardMaterial;
  private trimMat: THREE.MeshStandardMaterial;

  private selectedFillMat: THREE.MeshBasicMaterial;
  private selectedRingMat: THREE.MeshBasicMaterial;
  private lastMoveMat: THREE.MeshBasicMaterial;
  private legalDotMat: THREE.MeshBasicMaterial;
  private legalCaptureMat: THREE.MeshBasicMaterial;
  private checkMat: THREE.MeshBasicMaterial;

  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];
  private disposableTexs: THREE.Texture[] = [];

  private squareMeshes = new Map<Square, THREE.Mesh>();
  private pieceEntries = new Map<Square, PieceMeshEntry>();
  private raycastTargets: THREE.Object3D[] = [];

  private selectedFillMesh: THREE.Mesh;
  private selectedRingMesh: THREE.Mesh;
  private lastMoveFromMesh: THREE.Mesh;
  private lastMoveToMesh: THREE.Mesh;
  private checkMesh: THREE.Mesh;
  private legalMeshes: THREE.Mesh[] = [];
  private legalGeoDot: THREE.BufferGeometry;
  private legalGeoRing: THREE.BufferGeometry;

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  // Spherical orbit camera state
  private playerOrientation: PieceColor = 'w';
  private azimuth = 0;
  private targetAzimuth = 0;
  private polar = 0.78;
  private targetPolar = 0.78;
  private zoomFactor = 1.0;
  private targetZoomFactor = 1.0;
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
  private disposed = false;

  private reducedMotion = false;
  private mq: MediaQueryList | null = null;
  private ro: ResizeObserver;

  private onMqChange = () => {
    this.reducedMotion = !!this.mq?.matches;
  };

  constructor(container: HTMLElement, events: ChessSceneEvents) {
    this.container = container;
    this.events = events;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.canvas = this.renderer.domElement;
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;';
    container.appendChild(this.canvas);

    // Studio environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.5;

    // Balanced 3-point + hemisphere studio rig
    const hemi = new THREE.HemisphereLight(0xf6f8f4, 0x263229, 0.65);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.55);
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

    const rimLight = new THREE.DirectionalLight(0xd2ead9, 0.55);
    rimLight.position.set(-7, 6, -7);
    this.scene.add(rimLight);

    // Materials: cream & sage
    this.whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf4efe0,
      roughness: 0.34,
      metalness: 0.04,
    });
    this.whiteBaseMat = new THREE.MeshStandardMaterial({
      color: 0xd6ceb6,
      roughness: 0.72,
      metalness: 0.02,
    });
    this.blackMat = new THREE.MeshStandardMaterial({
      color: 0x234734,
      roughness: 0.34,
      metalness: 0.06,
    });
    this.blackBaseMat = new THREE.MeshStandardMaterial({
      color: 0x3b6c51,
      roughness: 0.68,
      metalness: 0.04,
    });
    this.lightSqMat = new THREE.MeshStandardMaterial({
      color: 0xe8e2d1,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.darkSqMat = new THREE.MeshStandardMaterial({
      color: 0x5d8267,
      roughness: 0.62,
      metalness: 0.02,
    });
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x1a201c,
      roughness: 0.58,
      metalness: 0.08,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x45634e,
      roughness: 0.45,
      metalness: 0.14,
    });

    this.selectedFillMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.selectedRingMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.lastMoveMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.legalDotMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.legalCaptureMat = new THREE.MeshBasicMaterial({
      color: AMBER_HEX,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.checkMat = new THREE.MeshBasicMaterial({
      color: CHECK_RED_HEX,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.disposableMats.push(
      this.whiteMat,
      this.whiteBaseMat,
      this.blackMat,
      this.blackBaseMat,
      this.lightSqMat,
      this.darkSqMat,
      this.frameMat,
      this.trimMat,
      this.selectedFillMat,
      this.selectedRingMat,
      this.lastMoveMat,
      this.legalDotMat,
      this.legalCaptureMat,
      this.checkMat,
    );

    this.pieceGeos = createPieceGeometrySet();

    this.scene.add(this.boardRoot);
    this.boardRoot.add(this.squaresGroup, this.highlightsGroup, this.piecesGroup, this.effectsGroup, this.labelsGroup);

    this.buildBoardFrameAndSquares();

    // Shared highlight meshes
    const fillGeo = new THREE.PlaneGeometry(0.96, 0.96);
    fillGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(0.39, 0.46, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const checkGeo = new THREE.RingGeometry(0.34, 0.47, 36);
    checkGeo.rotateX(-Math.PI / 2);
    this.legalGeoDot = new THREE.CircleGeometry(0.155, 24);
    this.legalGeoDot.rotateX(-Math.PI / 2);
    this.legalGeoRing = new THREE.RingGeometry(0.36, 0.45, 32);
    this.legalGeoRing.rotateX(-Math.PI / 2);

    this.disposableGeos.push(fillGeo, ringGeo, checkGeo, this.legalGeoDot, this.legalGeoRing);

    this.lastMoveFromMesh = new THREE.Mesh(fillGeo, this.lastMoveMat);
    this.lastMoveFromMesh.position.y = 0.004;
    this.lastMoveFromMesh.visible = false;

    this.lastMoveToMesh = new THREE.Mesh(fillGeo, this.lastMoveMat);
    this.lastMoveToMesh.position.y = 0.004;
    this.lastMoveToMesh.visible = false;

    this.selectedFillMesh = new THREE.Mesh(fillGeo, this.selectedFillMat);
    this.selectedFillMesh.position.y = 0.006;
    this.selectedFillMesh.visible = false;

    this.selectedRingMesh = new THREE.Mesh(ringGeo, this.selectedRingMat);
    this.selectedRingMesh.position.y = 0.008;
    this.selectedRingMesh.visible = false;

    this.checkMesh = new THREE.Mesh(checkGeo, this.checkMat);
    this.checkMesh.position.y = 0.009;
    this.checkMesh.visible = false;

    this.highlightsGroup.add(
      this.lastMoveFromMesh,
      this.lastMoveToMesh,
      this.selectedFillMesh,
      this.selectedRingMesh,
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
    // Outer plinth & inner sage trim
    const plinthGeo = new THREE.BoxGeometry(9.05, 0.36, 9.05);
    plinthGeo.translate(0, -0.2, 0);
    const plinth = new THREE.Mesh(plinthGeo, this.frameMat);
    plinth.receiveShadow = !this.isSoftwareGl;
    this.squaresGroup.add(plinth);
    this.disposableGeos.push(plinthGeo);

    const trimGeo = new THREE.BoxGeometry(8.2, 0.08, 8.2);
    trimGeo.translate(0, -0.045, 0);
    const trim = new THREE.Mesh(trimGeo, this.trimMat);
    trim.receiveShadow = !this.isSoftwareGl;
    this.squaresGroup.add(trim);
    this.disposableGeos.push(trimGeo);

    // 64 squares
    const sqGeo = new THREE.BoxGeometry(0.992, 0.06, 0.992);
    sqGeo.translate(0, -0.03, 0);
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
    const labelGeo = new THREE.PlaneGeometry(0.32, 0.32);
    labelGeo.rotateX(-Math.PI / 2);
    this.disposableGeos.push(labelGeo);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const addLabel = (text: string, x: number, z: number, rotY = 0) => {
      const tex = makeCoordinateLabelTexture(text, '#C8C5B8');
      tex.anisotropy = maxAniso;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      this.disposableTexs.push(tex);
      this.disposableMats.push(mat);

      const mesh = new THREE.Mesh(labelGeo, mat);
      mesh.position.set(x, -0.015, z);
      mesh.rotation.y = rotY;
      this.labelsGroup.add(mesh);
    };

    for (let i = 0; i < 8; i++) {
      const fileChar = FILES[i].toUpperCase();
      addLabel(fileChar, i - 3.5, 4.30, 0);
      addLabel(fileChar, i - 3.5, -4.30, Math.PI);

      const rankChar = String(i + 1);
      addLabel(rankChar, -4.30, 3.5 - i, 0);
      addLabel(rankChar, 4.30, 3.5 - i, Math.PI);
    }
  }

  private createPieceGroup(type: PieceSymbol, color: PieceColor, square: Square): THREE.Group {
    const group = new THREE.Group();
    const geos = geometriesForPiece(this.pieceGeos, type);
    const bodyMat = color === 'w' ? this.whiteMat : this.blackMat;
    const accentMat = color === 'w' ? this.whiteBaseMat : this.blackBaseMat;

    geos.forEach((geo, idx) => {
      const mat = idx === 1 && (type === 'b' || type === 'k') ? accentMat : bodyMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      mesh.userData.square = square;
      group.add(mesh);
    });

    // Subtle grounding base disc
    if (type !== 'k' && type !== 'b') {
      // already grounded via lathe profile at y=0
    }

    // Knights face forward toward opponent (-Z for White, +Z for Black)
    if (type === 'n') {
      group.rotation.y = color === 'w' ? 0 : Math.PI;
    }

    group.userData.square = square;
    return group;
  }

  /**
   * Syncs the 3D pieces to match the authoritative board state.
   * When `move` is provided and reduced motion is off, animates the move & any capture.
   */
  syncBoard(pieces: BoardPiece[], move?: ChessMoveRecord | null) {
    // Finalize any in-flight piece tweens cleanly so piece positions match pre-move state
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

    if (!move || this.reducedMotion) {
      this.rebuildAllPieces(pieces);
      this.requestRender();
      return;
    }

    // Check if our current pieceEntries accurately represent the pre-move state
    const movingEntry = this.pieceEntries.get(move.from);
    if (!movingEntry) {
      this.rebuildAllPieces(pieces);
      this.requestRender();
      return;
    }

    // Handle captured piece shrink/fade animation
    const capSq = move.capturedSquare;
    if (capSq) {
      const captured = this.pieceEntries.get(capSq);
      if (captured) {
        this.pieceEntries.delete(capSq);
        this.effectsGroup.add(captured.group);
        this.animateCapture(captured.group);
      }
    }

    // Move entry in map
    this.pieceEntries.delete(move.from);

    // Handle promotion by swapping geometry cleanly
    let finalGroup = movingEntry.group;
    let finalType = movingEntry.type;
    if (move.promotion && move.promotion !== movingEntry.type) {
      this.piecesGroup.remove(movingEntry.group);
      finalGroup = this.createPieceGroup(move.promotion, movingEntry.color, move.to);
      const startPos = squareToCoords(move.from);
      finalGroup.position.set(startPos.x, 0, startPos.z);
      this.piecesGroup.add(finalGroup);
      finalType = move.promotion;
    } else {
      finalGroup.userData.square = move.to;
      finalGroup.traverse((obj) => {
        obj.userData.square = move.to;
      });
    }

    this.pieceEntries.set(move.to, {
      group: finalGroup,
      square: move.to,
      color: movingEntry.color,
      type: finalType,
    });

    const fromPos = squareToCoords(move.from);
    const toPos = squareToCoords(move.to);
    const isKnight = movingEntry.type === 'n';
    this.animatePieceMove(finalGroup, fromPos.x, fromPos.z, toPos.x, toPos.z, isKnight ? 0.55 : 0.2);

    // Handle castling rook animation
    if (move.castleRook) {
      const rookEntry = this.pieceEntries.get(move.castleRook.from);
      if (rookEntry) {
        this.pieceEntries.delete(move.castleRook.from);
        rookEntry.square = move.castleRook.to;
        rookEntry.group.userData.square = move.castleRook.to;
        rookEntry.group.traverse((obj) => {
          obj.userData.square = move.castleRook!.to;
        });
        this.pieceEntries.set(move.castleRook.to, rookEntry);
        const rFrom = squareToCoords(move.castleRook.from);
        const rTo = squareToCoords(move.castleRook.to);
        this.animatePieceMove(rookEntry.group, rFrom.x, rFrom.z, rTo.x, rTo.z, 0.22);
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

    // Also clear any leftover capture effects
    while (this.effectsGroup.children.length > 0) {
      this.effectsGroup.remove(this.effectsGroup.children[0]);
    }

    for (const p of pieces) {
      const group = this.createPieceGroup(p.type, p.color, p.square);
      const pos = squareToCoords(p.square);
      group.position.set(pos.x, 0, pos.z);
      this.piecesGroup.add(group);
      this.pieceEntries.set(p.square, {
        group,
        square: p.square,
        color: p.color,
        type: p.type,
      });
    }

    this.refreshRaycastTargets();
  }

  private refreshRaycastTargets() {
    this.raycastTargets = [];
    for (const sqMesh of this.squareMeshes.values()) {
      this.raycastTargets.push(sqMesh);
    }
    for (const entry of this.pieceEntries.values()) {
      this.raycastTargets.push(entry.group);
    }
  }

  private animatePieceMove(
    group: THREE.Group,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    arcHeight: number,
  ) {
    this.animatingPieces.add(group);
    this.addTween('piece', 210, (k) => {
      const e = easeOutCubic(k);
      group.position.x = x0 + (x1 - x0) * e;
      group.position.z = z0 + (z1 - z0) * e;
      group.position.y = Math.sin(k * Math.PI) * arcHeight;
    }, () => {
      this.animatingPieces.delete(group);
      group.position.set(x1, 0, z1);
    });
  }

  private animateCapture(group: THREE.Group) {
    this.addTween('piece', 180, (k) => {
      const e = easeOutCubic(k);
      const s = Math.max(0.01, 1 - e);
      group.scale.setScalar(s);
      group.position.y = e * 0.25;
    }, () => {
      this.effectsGroup.remove(group);
    });
  }

  setHighlights(params: {
    selectedSquare: Square | null;
    legalTargets: LegalTarget[];
    lastMove: { from: Square; to: Square } | null;
    checkedKingSquare: Square | null;
  }) {
    const { selectedSquare, legalTargets, lastMove, checkedKingSquare } = params;

    // Reset piece lift on non-selected pieces (without disturbing active move tweens)
    for (const [sq, entry] of this.pieceEntries.entries()) {
      if (this.animatingPieces.has(entry.group)) continue;
      const shouldLift = sq === selectedSquare && !this.reducedMotion;
      entry.group.position.y = shouldLift ? 0.08 : 0;
    }

    if (lastMove) {
      const f = squareToCoords(lastMove.from);
      const t = squareToCoords(lastMove.to);
      this.lastMoveFromMesh.position.set(f.x, 0.004, f.z);
      this.lastMoveToMesh.position.set(t.x, 0.004, t.z);
      this.lastMoveFromMesh.visible = true;
      this.lastMoveToMesh.visible = true;
    } else {
      this.lastMoveFromMesh.visible = false;
      this.lastMoveToMesh.visible = false;
    }

    if (selectedSquare) {
      const s = squareToCoords(selectedSquare);
      this.selectedFillMesh.position.set(s.x, 0.006, s.z);
      this.selectedRingMesh.position.set(s.x, 0.008, s.z);
      this.selectedFillMesh.visible = true;
      this.selectedRingMesh.visible = true;
    } else {
      this.selectedFillMesh.visible = false;
      this.selectedRingMesh.visible = false;
    }

    if (checkedKingSquare) {
      const c = squareToCoords(checkedKingSquare);
      this.checkMesh.position.set(c.x, 0.009, c.z);
      this.checkMesh.visible = true;
    } else {
      this.checkMesh.visible = false;
    }

    // Rebuild legal move markers
    for (const m of this.legalMeshes) {
      this.highlightsGroup.remove(m);
    }
    this.legalMeshes = [];

    for (const target of legalTargets) {
      const pos = squareToCoords(target.to);
      const mesh = new THREE.Mesh(
        target.isCapture ? this.legalGeoRing : this.legalGeoDot,
        target.isCapture ? this.legalCaptureMat : this.legalDotMat,
      );
      mesh.position.set(pos.x, 0.011, pos.z);
      this.highlightsGroup.add(mesh);
      this.legalMeshes.push(mesh);
    }

    this.requestRender();
  }

  setLight(light: boolean) {
    if (light) {
      this.frameMat.color.setHex(0x28332c);
      this.trimMat.color.setHex(0x4b6c54);
      this.lightSqMat.color.setHex(0xede7d6);
      this.darkSqMat.color.setHex(0x63896d);
    } else {
      this.frameMat.color.setHex(0x161a17);
      this.trimMat.color.setHex(0x3a5843);
      this.lightSqMat.color.setHex(0xe5decb);
      this.darkSqMat.color.setHex(0x557a5f);
    }
    this.requestRender();
  }

  setOrientation(color: PieceColor, animate = false) {
    if (this.playerOrientation === color && !animate) return;
    this.playerOrientation = color;
    const homeAz = color === 'w' ? 0 : Math.PI;
    if (!animate || this.reducedMotion) {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = 0.78;
      this.targetPolar = 0.78;
      this.zoomFactor = 1.0;
      this.targetZoomFactor = 1.0;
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
    const homePolar = 0.78;
    const homeZoom = 1.0;

    if (this.reducedMotion) {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = homePolar;
      this.targetPolar = homePolar;
      this.zoomFactor = homeZoom;
      this.targetZoomFactor = homeZoom;
      this.viewDirty = false;
      this.updateCameraTransform();
      this.requestRender();
      return;
    }

    const startAz = this.azimuth;
    // Shortest angular delta
    let deltaAz = ((homeAz - startAz + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (deltaAz < -Math.PI) deltaAz += Math.PI * 2;
    const startPolar = this.polar;
    const startZoom = this.zoomFactor;
    this.viewDirty = false;

    this.tweens = this.tweens.filter((t) => t.kind !== 'camera');
    this.addTween('camera', 480, (k) => {
      const e = easeInOutCubic(k);
      this.azimuth = startAz + deltaAz * e;
      this.targetAzimuth = this.azimuth;
      this.polar = startPolar + (homePolar - startPolar) * e;
      this.targetPolar = this.polar;
      this.zoomFactor = startZoom + (homeZoom - startZoom) * e;
      this.targetZoomFactor = this.zoomFactor;
      this.updateCameraTransform();
    }, () => {
      this.azimuth = homeAz;
      this.targetAzimuth = homeAz;
      this.polar = homePolar;
      this.targetPolar = homePolar;
      this.zoomFactor = homeZoom;
      this.targetZoomFactor = homeZoom;
      this.updateCameraTransform();
    });
    this.requestRender();
  }

  private fitDistance(): number {
    const aspect = Math.max(0.35, this.camera.aspect);
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    // Board outer radius ~ 5.5 units
    const radius = 5.45;
    const distV = radius / Math.sin(vFov / 2);
    const distH = radius / Math.sin(hFov / 2);
    // Give slightly extra breathing room on narrow portrait screens so top/bottom controls never overlap
    const pad = aspect < 1 ? 1.12 : 1.04;
    return Math.max(distV, distH) * pad;
  }

  private updateCameraTransform() {
    const dist = clamp(this.fitDistance() * this.zoomFactor, 6.2, 26);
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
        orbiting: hitSquare === null, // Empty space starts orbiting immediately
        movedPx: 0,
      };
      this.lastPinchDist = null;
    } else if (this.activePointers.size >= 2) {
      // Switch to pinch zoom; cancel any tap candidate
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
      // Deliberate drag across the board transitions cleanly into orbit without triggering a tap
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
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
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

  private requestRender() {
    if (this.disposed) return;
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
    if (this.disposed) return;
    this.renderBusy = true;

    const dt = this.lastAnimTick > 0 ? Math.min(0.05, (now - this.lastAnimTick) / 1000) : 1 / 60;
    this.lastAnimTick = now;

    // Advance tweens
    let hasMoreWork = false;
    if (this.tweens.length > 0) {
      const active = this.tweens;
      this.tweens = [];
      for (const tw of active) {
        const k = clamp((now - tw.start) / tw.dur, 0, 1);
        tw.step(k);
        if (k >= 1) {
          tw.done?.();
        } else {
          this.tweens.push(tw);
        }
      }
      if (this.tweens.length > 0) hasMoreWork = true;
    }

    // Smooth camera orbit/zoom damping (stops cleanly once settled)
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

    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);

    this.pieceGeos.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    for (const t of this.disposableTexs) t.dispose();
    this.envTex.dispose();

    this.renderer.dispose();
    this.canvas.remove();
  }
}

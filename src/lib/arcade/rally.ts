import * as THREE from 'three';
import {
  ArcadeStage,
  clamp,
  readBest,
  writeBest,
  type ArcadeController,
  type ArcadeSnapshot,
} from './stage';

const BEST_KEY = 'fieldr-rally-best';
const BALL_R = 0.56;
const GRAVITY = 9.8;
const TRAIL_LEN = 11;

export interface RallyFraming {
  camY: number;
  camZ: number;
  aimY: number;
  visHalfW: number;
  visHalfH: number;
  halfW: number;
  maxY: number;
  postX: number;
}

/**
 * Computes exact camera distance and play-area bounds at z = 0 so the volleyball
 * stays fully inside the visible viewport (with HUD clearance) at every aspect ratio.
 */
export function computeRallyFraming(aspect: number, fovDeg = 42, zoom = 1): RallyFraming {
  const safeAspect = Math.max(0.32, aspect);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));

  // Ensure both comfortable vertical room (>= 4.05 half-height) and lateral room (>= 2.75 half-width on portrait)
  const baseVisHalfH = Math.max(4.05, 2.75 / safeAspect);
  const camZ = baseVisHalfH / tanHalf;
  const aimY = safeAspect < 0.75 ? 1.65 : 1.95;
  const camY = aimY + 0.65;

  // Effective visible half-extents at z = 0 accounting for current zoom
  const effZ = camZ * zoom;
  const visHalfH = effZ * tanHalf;
  const visHalfW = visHalfH * safeAspect;

  // Keep the entire ball radius plus a clean edge margin inside the visible frustum
  const marginX = safeAspect < 0.75 ? 0.24 : 0.42;
  const halfW = clamp(visHalfW - BALL_R - marginX, 0.95, 4.35);

  // Keep ball apex cleanly below the top navigation pill bar (~14% top margin)
  const topVisibleY = aimY + visHalfH * 0.74;
  const maxY = clamp(topVisibleY - BALL_R, 3.2, 5.15);

  // Frame posts neatly outside the play width without getting cropped on wide screens
  const postX = clamp(Math.max(halfW + 0.85, 3.8), 3.6, 5.1);

  return { camY, camZ, aimY, visHalfW, visHalfH, halfW, maxY, postX };
}

function makeVolleyballTextures(stage: ArcadeStage) {
  const w = 512;
  const h = 256;

  // Pure spherical-cube 18-panel projection so panels curve realistically with zero pole distortion
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(w, h);

  const palette: [number, number, number][] = [
    [241, 243, 238], // crisp off-white leather
    [4, 117, 84], // Fieldr forest emerald
    [217, 161, 54], // warm championship gold
  ];

  const invPi4 = 4 / Math.PI;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const phi = v * Math.PI; // 0 (north) .. pi (south)
    const sinPhi = Math.sin(phi);
    const ny = Math.cos(phi);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const theta = u * Math.PI * 2;
      const nx = sinPhi * Math.cos(theta);
      const nz = sinPhi * Math.sin(theta);

      const ax = Math.abs(nx);
      const ay = Math.abs(ny);
      const az = Math.abs(nz);

      let face: number;
      let fa: number;
      let fb: number;

      if (ax >= ay && ax >= az) {
        face = nx > 0 ? 0 : 1;
        fa = Math.atan2(ny, ax) * invPi4;
        fb = Math.atan2(nz, ax) * invPi4;
      } else if (ay >= ax && ay >= az) {
        face = ny > 0 ? 2 : 3;
        fa = Math.atan2(nz, ay) * invPi4;
        fb = Math.atan2(nx, ay) * invPi4;
      } else {
        face = nz > 0 ? 4 : 5;
        fa = Math.atan2(nx, az) * invPi4;
        fb = Math.atan2(ny, az) * invPi4;
      }

      // 3 parallel curved panels per cube face (6 x 3 = 18 panels)
      const stripRaw = (fa + 1) * 1.5; // 0 .. 3
      const stripIdx = Math.min(2, Math.max(0, Math.floor(stripRaw)));
      const stripFrac = stripRaw - stripIdx;

      // Distance to nearest panel seam (cube face border or strip boundary)
      const dFaceBorder = Math.min(1 - Math.abs(fa), 1 - Math.abs(fb));
      const dStripBorder = Math.min(stripFrac, 1 - stripFrac) * (2 / 3);
      const seamDist = Math.min(dFaceBorder, dStripBorder);

      // Balanced color assignment so adjacent faces interlock cleanly
      const colorIdx = (stripIdx + (face % 3)) % 3;
      const base = palette[colorIdx];

      // Subtle panel pillow bevel shading + crisp leather dimple micro-texture
      const dimple = Math.sin(fa * 54) * Math.sin(fb * 54) * 0.5 + 0.5;
      const seamMask = clamp((seamDist - 0.012) / 0.035, 0, 1);
      const pillow = 0.88 + 0.12 * Math.pow(seamMask, 0.45);
      const grain = 0.97 + dimple * 0.03;

      const idx = (py * w + px) * 4;
      if (seamDist < 0.013) {
        // Dark stitched recessed groove
        cImg.data[idx] = 22;
        cImg.data[idx + 1] = 26;
        cImg.data[idx + 2] = 24;
        cImg.data[idx + 3] = 255;

        bImg.data[idx] = 24;
        bImg.data[idx + 1] = 24;
        bImg.data[idx + 2] = 24;
        bImg.data[idx + 3] = 255;
      } else {
        const shade = pillow * grain;
        cImg.data[idx] = Math.round(clamp(base[0] * shade, 0, 255));
        cImg.data[idx + 1] = Math.round(clamp(base[1] * shade, 0, 255));
        cImg.data[idx + 2] = Math.round(clamp(base[2] * shade, 0, 255));
        cImg.data[idx + 3] = 255;

        const bVal = Math.round(clamp((0.45 + 0.42 * seamMask + dimple * 0.13) * 255, 0, 255));
        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const color = stage.own(new THREE.CanvasTexture(colorCanvas));
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = Math.min(4, stage.renderer.capabilities.getMaxAnisotropy());

  const bump = stage.own(new THREE.CanvasTexture(bumpCanvas));
  bump.anisotropy = Math.min(4, stage.renderer.capabilities.getMaxAnisotropy());

  return { color, bump };
}

function makeCourtTexture(stage: ArcadeStage) {
  return stage.makeTexture(
    1024,
    512,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      // Dark matte indoor sports court surface
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 40, w * 0.5, h * 0.5, w * 0.52);
      bg.addColorStop(0, 'rgba(30, 44, 37, 0.92)');
      bg.addColorStop(0.55, 'rgba(18, 26, 22, 0.82)');
      bg.addColorStop(1, 'rgba(11, 11, 11, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle court wood-grain / synthetic floor sheen lines
      ctx.strokeStyle = 'rgba(240, 242, 238, 0.035)';
      ctx.lineWidth = 1.5;
      for (let y = 24; y < h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Crisp painted court boundary lines
      ctx.strokeStyle = 'rgba(240, 242, 238, 0.82)';
      ctx.lineWidth = 5;
      ctx.strokeRect(w * 0.14, h * 0.18, w * 0.72, h * 0.64);

      // Attack lines & center line
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(240, 242, 238, 0.58)';
      ctx.beginPath();
      // Center line under net
      ctx.moveTo(w * 0.14, h * 0.5);
      ctx.lineTo(w * 0.86, h * 0.5);
      // Attack lines
      ctx.moveTo(w * 0.14, h * 0.34);
      ctx.lineTo(w * 0.86, h * 0.34);
      ctx.moveTo(w * 0.14, h * 0.66);
      ctx.lineTo(w * 0.86, h * 0.66);
      ctx.stroke();

      // Subtle emerald center court accents
      ctx.strokeStyle = 'rgba(165, 207, 142, 0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.16, h * 0.21, w * 0.68, h * 0.58);

      // Radial edge fade so court melts seamlessly into #0B0B0B
      ctx.globalCompositeOperation = 'destination-in';
      const mask = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.5);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(0.72, 'rgba(0,0,0,0.9)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, w, h);
    },
    true,
  );
}

function makeNetTexture(stage: ArcadeStage) {
  return stage.makeTexture(
    1024,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      // Fine dark nylon woven mesh grid
      const cell = 20;
      ctx.strokeStyle = 'rgba(220, 230, 224, 0.42)';
      ctx.lineWidth = 2.2;
      for (let x = 0; x <= w; x += cell) {
        ctx.beginPath();
        ctx.moveTo(x, 18);
        ctx.lineTo(x, h - 14);
        ctx.stroke();
      }
      for (let y = 18; y <= h - 14; y += cell) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Knot highlights at mesh intersections
      ctx.fillStyle = 'rgba(240, 242, 238, 0.35)';
      for (let x = 0; x <= w; x += cell) {
        for (let y = 18; y <= h - 14; y += cell) {
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
      }

      // Crisp white top canvas tape with stitched emerald trim
      ctx.fillStyle = '#F0F2EE';
      ctx.fillRect(0, 0, w, 20);
      ctx.fillStyle = '#047554';
      ctx.fillRect(0, 18, w, 4);

      // Bottom tension tape
      ctx.fillStyle = '#DCE2DC';
      ctx.fillRect(0, h - 12, w, 12);
    },
    true,
  );
}

export function createRally(host: HTMLElement, onCelebrate: () => void): ArcadeController {
  const stage = new ArcadeStage(host, 42);
  const listeners = new Set<() => void>();

  // Court surface with painted lines fading into darkness
  const courtTex = makeCourtTexture(stage);
  const courtMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: courtTex,
      transparent: true,
      roughness: 0.78,
      metalness: 0.06,
      depthWrite: false,
    }),
  );
  const court = new THREE.Mesh(stage.own(new THREE.PlaneGeometry(14.5, 9.2)), courtMat);
  court.rotation.x = -Math.PI / 2;
  court.position.set(0, 0, -0.5);
  stage.scene.add(court);

  // Metallic posts & fine woven net situated just behind play plane (z = -1.35)
  const netZ = -1.35;
  const postMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0x3b4240,
      metalness: 0.85,
      roughness: 0.25,
    }),
  );
  const collarMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0x047554,
      metalness: 0.4,
      roughness: 0.3,
    }),
  );

  const postGeo = stage.own(new THREE.CylinderGeometry(0.055, 0.062, 2.7, 20));
  const capGeo = stage.own(new THREE.SphereGeometry(0.058, 16, 12));
  const flangeGeo = stage.own(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 20));
  const collarGeo = stage.own(new THREE.CylinderGeometry(0.064, 0.064, 0.12, 20));

  const buildPost = () => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(postGeo, postMat);
    pole.position.y = 1.35;
    g.add(pole);

    const cap = new THREE.Mesh(capGeo, postMat);
    cap.position.y = 2.7;
    g.add(cap);

    const flange = new THREE.Mesh(flangeGeo, postMat);
    flange.position.y = 0.035;
    g.add(flange);

    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 2.42;
    g.add(collar);

    const postShadow = stage.makeContactShadow(0.32, 0.5);
    postShadow.position.y = 0.004;
    g.add(postShadow);
    return g;
  };

  const leftPost = buildPost();
  const rightPost = buildPost();
  leftPost.position.set(-4.6, 0, netZ);
  rightPost.position.set(4.6, 0, netZ);
  stage.scene.add(leftPost, rightPost);

  // Fine mesh net plane with top & bottom tension cables
  const netTex = makeNetTexture(stage);
  const netMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      side: THREE.DoubleSide,
      roughness: 0.62,
      metalness: 0.08,
      depthWrite: false,
    }),
  );
  const netMesh = new THREE.Mesh(stage.own(new THREE.PlaneGeometry(1, 1.05)), netMat);
  netMesh.position.set(0, 1.98, netZ);
  stage.scene.add(netMesh);

  // Volleyball with 18 curved panels + bump map
  const ballTex = makeVolleyballTextures(stage);
  const ballMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: ballTex.color,
      bumpMap: ballTex.bump,
      bumpScale: 0.018,
      roughness: 0.28,
      metalness: 0.08,
    }),
  );
  const ball = new THREE.Mesh(stage.own(new THREE.SphereGeometry(BALL_R, 56, 42)), ballMat);
  stage.scene.add(ball);

  // Contact shadow shrinking and fading with height
  const ballShadow = stage.makeContactShadow(0.76, 0.58);
  ballShadow.position.y = 0.006;
  stage.scene.add(ballShadow);

  // Pre-allocated soft ball trail
  const trailGeo = stage.own(new THREE.SphereGeometry(BALL_R * 0.48, 12, 10));
  const trailMeshes: THREE.Mesh[] = [];
  const trailPos: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_LEN; i++) {
    const tMat = stage.own(
      new THREE.MeshBasicMaterial({
        color: 0xa5cf8e,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    const m = new THREE.Mesh(trailGeo, tMat);
    m.visible = false;
    stage.scene.add(m);
    trailMeshes.push(m);
    trailPos.push(new THREE.Vector3());
  }
  let trailCount = 0;

  const clearTrail = () => {
    trailCount = 0;
    for (const m of trailMeshes) m.visible = false;
  };

  const pushTrail = (pos: THREE.Vector3) => {
    for (let i = TRAIL_LEN - 1; i > 0; i--) {
      trailPos[i].copy(trailPos[i - 1]);
    }
    trailPos[0].copy(pos);
    trailCount = Math.min(TRAIL_LEN, trailCount + 1);
    for (let i = 0; i < TRAIL_LEN; i++) {
      const m = trailMeshes[i];
      if (i >= trailCount) {
        m.visible = false;
        continue;
      }
      const frac = 1 - i / TRAIL_LEN;
      m.visible = true;
      m.position.copy(trailPos[i]);
      m.scale.setScalar(0.28 + frac * 0.65);
      (m.material as THREE.MeshBasicMaterial).opacity = frac * 0.24;
    }
  };

  // Touch ring ripple (especially vivid on clean center touches)
  interface Ripple {
    mesh: THREE.Mesh;
    age: number;
    life: number;
    clean: boolean;
  }
  const rippleGeo = stage.own(new THREE.RingGeometry(0.42, 0.56, 48));
  const ripples: Ripple[] = [];
  for (let i = 0; i < 3; i++) {
    const mat = stage.own(
      new THREE.MeshBasicMaterial({
        color: 0xa5cf8e,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(rippleGeo, mat);
    mesh.visible = false;
    stage.scene.add(mesh);
    ripples.push({ mesh, age: 1, life: 0.48, clean: false });
  }
  let rippleCursor = 0;

  const spawnRipple = (x: number, y: number, clean: boolean) => {
    if (stage.reduced) return;
    const r = ripples[rippleCursor % ripples.length];
    rippleCursor++;
    r.age = 0;
    r.life = clean ? 0.52 : 0.34;
    r.clean = clean;
    r.mesh.position.set(x, y, 0.08);
    r.mesh.scale.setScalar(0.75);
    r.mesh.visible = true;
    const mat = r.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(clean ? 0xa5cf8e : 0xf0f2ee);
    mat.opacity = clean ? 0.92 : 0.45;
  };

  // Layout framing
  let framing = computeRallyFraming(1, stage.camera.fov, 1);

  const applyFraming = (aspect: number) => {
    framing = computeRallyFraming(aspect, stage.camera.fov, stage.zoom);
    stage.camWant.set(0, framing.camY, framing.camZ);
    stage.camAim.set(0, framing.aimY, 0);

    leftPost.position.x = -framing.postX;
    rightPost.position.x = framing.postX;
    netMesh.scale.x = framing.postX * 2;
  };

  // Physics & game state
  let best = readBest(BEST_KEY);
  let active = false;
  let dropped = false;
  let score = 0;
  let x = 0;
  let y = 2.0;
  let vx = 0;
  let vy = 0;
  let spinX = 0;
  let spinZ = 0;
  let squash = 0;
  let squashPhase = 0;
  let idleTime = 0;

  let display = '0';
  let hint = 'Tap the ball or press Space to keep it in the air.';
  let sub = best > 0 ? `Best rally: ${best}` : '';

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const playPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const planeHit = new THREE.Vector3();

  let snapshot: ArcadeSnapshot = {
    mode: 'rally',
    display,
    hint,
    sub,
    busy: false,
    canAct: true,
    actionLabel: 'Serve',
    call: 'Heads',
    history: [],
    balls: [],
    runs: 0,
    overActive: false,
    score,
    best,
  };

  const emit = () => {
    snapshot = {
      mode: 'rally',
      display,
      hint,
      sub,
      busy: false,
      canAct: true,
      actionLabel: active ? 'Bump' : dropped ? 'Play again' : 'Serve',
      call: 'Heads',
      history: [],
      balls: [],
      runs: 0,
      overActive: false,
      score,
      best,
    };
    listeners.forEach((l) => l());
  };

  const touchBall = (hitX: number) => {
    const off = clamp((hitX - x) / 0.72, -1, 1);
    const clean = Math.abs(off) < 0.25;

    // Keep original Rally physics feel, safely clamped below top HUD ceiling
    const desiredApex = Math.min(framing.maxY, 3.6 + Math.random() * 1.1);
    const rise = clamp(desiredApex - y, 0.8, 3.0);
    vy = Math.sqrt(2 * GRAVITY * rise);
    vx = -off * 2.2 + (Math.random() - 0.5) * 1.0;

    spinZ = -vx * 1.8;
    spinX = 3.2 + Math.random() * 2.4;
    squash = clean ? 0.3 : 0.22;
    squashPhase = 0;

    active = true;
    dropped = false;
    score += 1;
    display = String(score);

    let celebrate = false;
    if (score > best) {
      best = writeBest(BEST_KEY, score);
      if (score >= 5) celebrate = true;
    }
    if (score % 10 === 0) celebrate = true;

    hint = clean ? 'Clean touch.' : 'Keep it up.';
    sub = best > 0 ? `Best rally: ${best}` : '';

    spawnRipple(x, y - BALL_R * 0.25, clean);
    if (clean) stage.shake = 0.055;
    if (celebrate) onCelebrate();
    emit();
  };

  const serveOrBump = () => {
    if (!active) {
      score = 0;
      x = 0;
      y = 2.0;
      vx = 0;
      vy = 0;
      clearTrail();
      touchBall(0);
      return;
    }
    // Keyboard Space / Action button bumps when ball is descending or in hitting zone
    if (y < framing.maxY - 0.15) {
      touchBall(x + (Math.random() - 0.5) * 0.24);
    }
  };

  const reset = () => {
    active = false;
    dropped = false;
    score = 0;
    x = 0;
    y = 2.0;
    vx = 0;
    vy = 0;
    spinX = 0;
    spinZ = 0;
    squash = 0;
    clearTrail();
    ball.position.set(0, 2.0, 0);
    ball.scale.set(1, 1, 1);
    display = '0';
    hint = 'Tap the ball or press Space to keep it in the air.';
    sub = best > 0 ? `Best rally: ${best}` : '';
    emit();
  };

  const handlePointer = (e: PointerEvent) => {
    const rect = stage.canvas.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, stage.camera);

    if (!raycaster.ray.intersectPlane(playPlane, planeHit)) return;

    if (!active) {
      // Allow tapping anywhere to start / restart cleanly
      score = 0;
      x = clamp(planeHit.x * 0.35, -framing.halfW * 0.5, framing.halfW * 0.5);
      y = 1.95;
      clearTrail();
      touchBall(x);
      return;
    }

    const dx = planeHit.x - x;
    const dy = planeHit.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.38 && y < framing.maxY + 0.1) {
      touchBall(planeHit.x);
    }
  };

  stage.start({
    onResize: (_w, _h, aspect) => {
      applyFraming(aspect);
      x = clamp(x, -framing.halfW, framing.halfW);
      y = clamp(y, BALL_R, framing.maxY);
    },
    onPointerDown: handlePointer,
    onResetView: () => {
      applyFraming(stage.aspect);
    },
    update: (dt) => {
      idleTime += dt;

      // Recompute live bounds if zoom changed so the ball stays strictly inside the viewport
      const liveBounds = computeRallyFraming(stage.aspect, stage.camera.fov, stage.zoom);
      const halfW = liveBounds.halfW;
      const maxY = liveBounds.maxY;

      if (active) {
        // Exact existing Rally speed curve
        const s = dt * (1 + Math.min(score, 60) * 0.012);
        vy -= GRAVITY * s;
        x += vx * s;
        y += vy * s;

        // Soft invisible side bounds guaranteed inside visible screen at every aspect ratio
        if (x < -halfW) {
          x = -halfW;
          vx = Math.abs(vx) * 0.85;
          spinZ = -vx * 1.5;
        } else if (x > halfW) {
          x = halfW;
          vx = -Math.abs(vx) * 0.85;
          spinZ = -vx * 1.5;
        }

        // Ceiling clamp below top HUD
        if (y > maxY) {
          y = maxY;
          if (vy > 0) vy = -Math.min(vy * 0.35, 1.2);
        }

        ball.rotation.x += spinX * dt;
        ball.rotation.z += spinZ * dt;
        pushTrail(ball.position);

        if (y <= BALL_R) {
          y = BALL_R;
          active = false;
          dropped = true;
          vy = 0;
          vx = 0;
          squash = 0.24;
          squashPhase = 0;
          stage.shake = 0.16;
          clearTrail();
          display = String(score);
          hint = `Rally ended at ${score}. Tap or press Space to serve again.`;
          sub = best > 0 ? `Best rally: ${best}` : '';
          emit();
        }
      } else if (!dropped) {
        // Gentle hovering serve preview before first tap
        const bob = stage.reduced ? 0 : Math.sin(idleTime * 2.2) * 0.14;
        y = 2.0 + bob;
        x = 0;
        if (!stage.reduced) {
          ball.rotation.y += dt * 0.45;
          ball.rotation.x = Math.sin(idleTime * 1.1) * 0.15;
        }
      } else {
        // Resting on court after drop
        y = BALL_R;
      }

      ball.position.set(x, y, 0);

      // Springy squash & stretch on contact
      if (squash > 0.002 && !stage.reduced) {
        squashPhase += dt * 26;
        squash *= Math.pow(0.015, dt);
        const deform = Math.cos(squashPhase) * squash;
        const sy = clamp(1 - deform, 0.72, 1.28);
        const sxz = 1 / Math.sqrt(sy);
        ball.scale.set(sxz, sy, sxz);
      } else {
        squash = 0;
        ball.scale.set(1, 1, 1);
      }

      // Contact shadow shrinks and softens with ball height
      ballShadow.position.set(x, 0.006, 0);
      const hNorm = clamp((y - BALL_R) / 4.2, 0, 1);
      const shScale = clamp(1 - hNorm * 0.58, 0.32, 1.05);
      ballShadow.scale.set(shScale, shScale, 1);
      (ballShadow.material as THREE.MeshBasicMaterial).opacity = clamp(1 - hNorm * 0.74, 0.12, 1);

      // Update expanding touch ripples
      for (const r of ripples) {
        if (!r.mesh.visible) continue;
        r.age += dt;
        const u = r.age / r.life;
        if (u >= 1) {
          r.mesh.visible = false;
          continue;
        }
        const scale = 0.75 + u * (r.clean ? 2.4 : 1.55);
        r.mesh.scale.setScalar(scale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * (1 - u) * (r.clean ? 0.85 : 0.42);
      }
    },
  });

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    act: serveOrBump,
    reset,
    setCall: () => {},
    zoomBy: (factor) => stage.zoomBy(factor),
    resetView: () => stage.resetView(),
    dispose: () => {
      listeners.clear();
      stage.dispose();
    },
  };
}

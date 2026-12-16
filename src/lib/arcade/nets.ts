import * as THREE from 'three';
import {
  ArcadeStage,
  clamp,
  easeInOut,
  readBest,
  writeBest,
  type ArcadeController,
  type ArcadeSnapshot,
  type NetsBallResult,
} from './stage';

const BEST_KEY = 'fieldr-nets-best';
const BALL_R = 0.145;
const TRAIL_LEN = 12;

function makePitchTexture(stage: ArcadeStage) {
  return stage.makeTexture(
    512,
    1024,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);

      // Rolled turf-edge / clay pitch strip
      const turfGrad = ctx.createLinearGradient(0, 0, w, 0);
      turfGrad.addColorStop(0, 'rgba(19, 32, 24, 0)');
      turfGrad.addColorStop(0.14, 'rgba(24, 44, 33, 0.78)');
      turfGrad.addColorStop(0.22, 'rgba(54, 48, 38, 0.92)');
      turfGrad.addColorStop(0.5, 'rgba(92, 80, 62, 0.98)');
      turfGrad.addColorStop(0.78, 'rgba(54, 48, 38, 0.92)');
      turfGrad.addColorStop(0.86, 'rgba(24, 44, 33, 0.78)');
      turfGrad.addColorStop(1, 'rgba(19, 32, 24, 0)');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle rolled pitch grain & dry wear lines
      for (let i = 0; i < 480; i++) {
        const x = w * (0.2 + Math.random() * 0.6);
        const y = Math.random() * h;
        const len = 8 + Math.random() * 44;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(245, 232, 206, 0.045)' : 'rgba(24, 20, 14, 0.07)';
        ctx.fillRect(x, y, 2.2, len);
      }

      // Good-length wear patch where deliveries pitch
      const wear = ctx.createRadialGradient(w * 0.5, h * 0.65, 8, w * 0.5, h * 0.65, 95);
      wear.addColorStop(0, 'rgba(138, 122, 96, 0.28)');
      wear.addColorStop(1, 'rgba(138, 122, 96, 0)');
      ctx.fillStyle = wear;
      ctx.fillRect(0, 0, w, h);

      // Soft stadium floodlight pools along the strip
      for (const py of [h * 0.25, h * 0.58, h * 0.84]) {
        const pool = ctx.createRadialGradient(w * 0.5, py, 10, w * 0.5, py, w * 0.44);
        pool.addColorStop(0, 'rgba(232, 245, 236, 0.16)');
        pool.addColorStop(0.55, 'rgba(165, 207, 142, 0.06)');
        pool.addColorStop(1, 'rgba(165, 207, 142, 0)');
        ctx.fillStyle = pool;
        ctx.fillRect(0, 0, w, h);
      }

      // Crisp chalk creases (batter end near bottom, bowler end near top)
      ctx.strokeStyle = 'rgba(242, 245, 240, 0.9)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'square';

      const drawEndCreases = (popY: number, bowlY: number, dir: number) => {
        // Popping crease
        ctx.beginPath();
        ctx.moveTo(w * 0.16, popY);
        ctx.lineTo(w * 0.84, popY);
        ctx.stroke();

        // Bowling crease
        ctx.beginPath();
        ctx.moveTo(w * 0.25, bowlY);
        ctx.lineTo(w * 0.75, bowlY);
        ctx.stroke();

        // Return creases
        const retEnd = bowlY + dir * 72;
        ctx.beginPath();
        ctx.moveTo(w * 0.25, popY);
        ctx.lineTo(w * 0.25, retEnd);
        ctx.moveTo(w * 0.75, popY);
        ctx.lineTo(w * 0.75, retEnd);
        ctx.stroke();
      };

      // Batter's end (world z ~ +5.4 -> near bottom of texture)
      drawEndCreases(h * 0.81, h * 0.865, 1);
      // Bowler's end (world z ~ -9.2 -> near top of texture)
      drawEndCreases(h * 0.19, h * 0.135, -1);

      // Subtle fade into complete transparency at both ends and edges
      ctx.globalCompositeOperation = 'destination-in';
      const vMask = ctx.createLinearGradient(0, 0, 0, h);
      vMask.addColorStop(0, 'rgba(0,0,0,0)');
      vMask.addColorStop(0.11, 'rgba(0,0,0,0.85)');
      vMask.addColorStop(0.22, 'rgba(0,0,0,1)');
      vMask.addColorStop(0.86, 'rgba(0,0,0,1)');
      vMask.addColorStop(0.95, 'rgba(0,0,0,0.65)');
      vMask.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = vMask;
      ctx.fillRect(0, 0, w, h);
    },
    true,
  );
}

function makeBallTextures(stage: ArcadeStage) {
  const color = stage.makeTexture(
    512,
    256,
    (ctx, w, h) => {
      // Glossy cherry-crimson leather gradient
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#7B111C');
      g.addColorStop(0.45, '#B71C2B');
      g.addColorStop(0.55, '#B71C2B');
      g.addColorStop(1, '#7B111C');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Slight leather sheen mottling
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,210,200,0.04)' : 'rgba(30,0,5,0.06)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Equatorial primary stitched seam band
      const mid = h / 2;
      ctx.fillStyle = '#520B13';
      ctx.fillRect(0, mid - 12, w, 24);

      // Four rows of crisp off-white linen stitches
      ctx.strokeStyle = '#F2EFE6';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      for (const dy of [-8, -3, 3, 8]) {
        ctx.beginPath();
        ctx.moveTo(0, mid + dy);
        ctx.lineTo(w, mid + dy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    },
    true,
  );

  const bump = stage.makeTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      const mid = h / 2;
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, mid - 12, w, 24);
      ctx.strokeStyle = '#F2F2F2';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([7, 6]);
      for (const dy of [-8, -3, 3, 8]) {
        ctx.beginPath();
        ctx.moveTo(0, mid + dy);
        ctx.lineTo(w, mid + dy);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    },
    false,
  );

  return { color, bump };
}

function makeWillowTexture(stage: ArcadeStage) {
  return stage.makeTexture(
    256,
    512,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#D2B384');
      g.addColorStop(0.5, '#EAD2A6');
      g.addColorStop(1, '#CCA977');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Fine vertical willow wood grains
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * w + (Math.random() - 0.5) * 3;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(130, 92, 46, 0.18)' : 'rgba(255, 245, 224, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 2, h * 0.33, x - 2, h * 0.66, x, h);
        ctx.stroke();
      }

      // Fieldr emerald chevron band decal across mid-blade
      ctx.fillStyle = '#047554';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.34);
      ctx.lineTo(w, h * 0.34);
      ctx.lineTo(w, h * 0.43);
      ctx.lineTo(w * 0.5, h * 0.49);
      ctx.lineTo(0, h * 0.43);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#A5CF8E';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.445);
      ctx.lineTo(w * 0.5, h * 0.505);
      ctx.lineTo(w, h * 0.445);
      ctx.lineTo(w, h * 0.47);
      ctx.lineTo(w * 0.5, h * 0.53);
      ctx.lineTo(0, h * 0.47);
      ctx.closePath();
      ctx.fill();
    },
    true,
  );
}

function buildCricketBat(stage: ArcadeStage): THREE.Group {
  const bat = new THREE.Group();

  // Bevelled blade silhouette using ExtrudeGeometry
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.115, 0.04);
  bladeShape.lineTo(0.115, 0.04);
  bladeShape.lineTo(0.108, -0.78);
  bladeShape.quadraticCurveTo(0.105, -0.92, 0, -0.94);
  bladeShape.quadraticCurveTo(-0.105, -0.92, -0.108, -0.78);
  bladeShape.closePath();

  const bladeGeo = stage.own(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.016,
      bevelSegments: 4,
      curveSegments: 16,
    }),
  );
  bladeGeo.translate(0, 0, -0.028);

  const willowTex = makeWillowTexture(stage);
  const willowMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: willowTex,
      roughness: 0.42,
      metalness: 0.05,
    }),
  );

  const blade = new THREE.Mesh(bladeGeo, willowMat);
  bat.add(blade);

  // Subtle raised spine ridge along the back of the bat for authentic profile
  const spineGeo = stage.own(new THREE.BoxGeometry(0.068, 0.86, 0.042));
  const spine = new THREE.Mesh(spineGeo, willowMat);
  spine.position.set(0, -0.42, 0.036);
  bat.add(spine);

  // Tapered willow shoulder splice
  const shoulder = new THREE.Mesh(
    stage.own(new THREE.CylinderGeometry(0.032, 0.075, 0.14, 20)),
    willowMat,
  );
  shoulder.position.y = 0.09;
  bat.add(shoulder);

  // Emerald grip collar
  const collarMat = stage.own(
    new THREE.MeshStandardMaterial({ color: 0x047554, roughness: 0.35, metalness: 0.18 }),
  );
  const collar = new THREE.Mesh(
    stage.own(new THREE.CylinderGeometry(0.035, 0.036, 0.05, 20)),
    collarMat,
  );
  collar.position.y = 0.16;
  bat.add(collar);

  // Rubber-gripped handle with subtle spiral grip rings
  const gripMat = stage.own(
    new THREE.MeshStandardMaterial({ color: 0x161918, roughness: 0.68, metalness: 0.08 }),
  );
  const handle = new THREE.Mesh(
    stage.own(new THREE.CylinderGeometry(0.03, 0.033, 0.42, 20)),
    gripMat,
  );
  handle.position.y = 0.38;
  bat.add(handle);

  const ringGeo = stage.own(new THREE.TorusGeometry(0.0315, 0.0045, 8, 20));
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(ringGeo, i === 7 ? collarMat : gripMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.21 + i * 0.048;
    bat.add(ring);
  }

  // Rounded pommel cap
  const pommel = new THREE.Mesh(stage.own(new THREE.SphereGeometry(0.032, 16, 12)), collarMat);
  pommel.position.y = 0.595;
  bat.add(pommel);

  // Shift so pivot sits comfortably near the hands/handle
  bat.children.forEach((c) => {
    c.position.y -= 0.45;
  });

  return bat;
}

interface TumblePiece {
  mesh: THREE.Object3D;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  vel: THREE.Vector3;
  ang: THREE.Vector3;
  active: boolean;
}

function buildStumpsAndBails(stage: ArcadeStage, zPos: number): { group: THREE.Group; pieces: TumblePiece[] } {
  const group = new THREE.Group();
  const pieces: TumblePiece[] = [];

  const woodMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0xe6cf9b,
      roughness: 0.36,
      metalness: 0.06,
    }),
  );
  const bailMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0xf4e3bb,
      roughness: 0.28,
      metalness: 0.08,
    }),
  );
  const stripeMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0x047554,
      roughness: 0.34,
      metalness: 0.14,
    }),
  );

  const stumpH = 1.05;
  const stumpR = 0.042;
  const bodyGeo = stage.own(new THREE.CylinderGeometry(stumpR, stumpR * 1.06, stumpH, 20));
  const capGeo = stage.own(new THREE.SphereGeometry(stumpR, 18, 12));
  const bandGeo = stage.own(new THREE.CylinderGeometry(stumpR * 1.03, stumpR * 1.03, 0.08, 20));

  for (const x of [-0.26, 0, 0.26]) {
    const stump = new THREE.Group();
    const cyl = new THREE.Mesh(bodyGeo, woodMat);
    stump.add(cyl);
    const cap = new THREE.Mesh(capGeo, woodMat);
    cap.position.y = stumpH / 2;
    stump.add(cap);
    const band = new THREE.Mesh(bandGeo, stripeMat);
    band.position.y = 0.22;
    stump.add(band);

    const restPos = new THREE.Vector3(x, stumpH / 2, zPos);
    const restRot = new THREE.Euler(0, 0, 0);
    stump.position.copy(restPos);
    group.add(stump);
    pieces.push({
      mesh: stump,
      restPos,
      restRot,
      vel: new THREE.Vector3(),
      ang: new THREE.Vector3(),
      active: false,
    });
  }

  // Sculpted bails with rounded spigot ends
  const bailBodyGeo = stage.own(new THREE.CylinderGeometry(0.022, 0.022, 0.23, 14));
  bailBodyGeo.rotateZ(Math.PI / 2);
  const bailEndGeo = stage.own(new THREE.SphereGeometry(0.022, 12, 10));

  for (const x of [-0.13, 0.13]) {
    const bail = new THREE.Group();
    bail.add(new THREE.Mesh(bailBodyGeo, bailMat));
    const endL = new THREE.Mesh(bailEndGeo, bailMat);
    endL.position.x = -0.115;
    bail.add(endL);
    const endR = new THREE.Mesh(bailEndGeo, bailMat);
    endR.position.x = 0.115;
    bail.add(endR);

    const restPos = new THREE.Vector3(x, stumpH + 0.03, zPos);
    const restRot = new THREE.Euler(0, 0, 0);
    bail.position.copy(restPos);
    group.add(bail);
    pieces.push({
      mesh: bail,
      restPos,
      restRot,
      vel: new THREE.Vector3(),
      ang: new THREE.Vector3(),
      active: false,
    });
  }

  return { group, pieces };
}

export function createNets(host: HTMLElement, onCelebrate: () => void): ArcadeController {
  const stage = new ArcadeStage(host, 40);
  const listeners = new Set<() => void>();

  // Pitch strip with chalk creases & floodlight pools fading cleanly into #0B0B0B
  const pitchTex = makePitchTexture(stage);
  const pitchMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: pitchTex,
      transparent: true,
      roughness: 0.88,
      metalness: 0.04,
      depthWrite: false,
    }),
  );
  const pitch = new THREE.Mesh(stage.own(new THREE.PlaneGeometry(4.4, 21.5)), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.set(0, 0, -1.6);
  stage.scene.add(pitch);

  // Subtle warm stadium overhead spot accent onto the crease
  const floodAccent = new THREE.PointLight(0xeef6ef, 2.2, 16, 1.5);
  floodAccent.position.set(0, 5.2, 2.4);
  stage.scene.add(floodAccent);

  // Stumps & bails at batter's crease (z = 5.65)
  const { group: stumpsGroup, pieces: stumpPieces } = buildStumpsAndBails(stage, 5.65);
  stage.scene.add(stumpsGroup);

  const stumpsShadow = stage.makeContactShadow(0.75, 0.55);
  stumpsShadow.position.set(0, 0.004, 5.65);
  stage.scene.add(stumpsShadow);

  // Cricket bat positioned just ahead of stumps on the off-side
  const batPivot = new THREE.Group();
  const batMesh = buildCricketBat(stage);
  batPivot.add(batMesh);
  const batHomePos = new THREE.Vector3(0.68, 1.15, 4.9);
  batPivot.position.copy(batHomePos);
  batPivot.rotation.set(0.28, -0.22, -0.25);
  stage.scene.add(batPivot);

  const batShadow = stage.makeContactShadow(0.45, 0.4);
  batShadow.position.set(0.68, 0.004, 4.9);
  stage.scene.add(batShadow);

  // Cricket ball with spinning stitched seam
  const ballTex = makeBallTextures(stage);
  const ballMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: ballTex.color,
      bumpMap: ballTex.bump,
      bumpScale: 0.015,
      roughness: 0.22,
      metalness: 0.14,
    }),
  );
  const ball = new THREE.Mesh(stage.own(new THREE.SphereGeometry(BALL_R, 32, 24)), ballMat);
  ball.visible = false;
  stage.scene.add(ball);

  const ballShadow = stage.makeContactShadow(0.26, 0.55);
  ballShadow.visible = false;
  stage.scene.add(ballShadow);

  // Pre-allocated short ball trail
  const trailGeo = stage.own(new THREE.SphereGeometry(BALL_R * 0.72, 12, 10));
  const trailMeshes: THREE.Mesh[] = [];
  const trailPos: THREE.Vector3[] = [];
  for (let i = 0; i < TRAIL_LEN; i++) {
    const tMat = stage.own(
      new THREE.MeshBasicMaterial({
        color: 0xe64850,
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

  const pushTrail = (pos: THREE.Vector3, isSix: boolean) => {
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
      const sc = 0.25 + frac * 0.65;
      m.scale.setScalar(sc);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isSix ? 0xa5cf8e : 0xd9434b);
      mat.opacity = frac * (isSix ? 0.52 : 0.34);
    }
  };

  const resetStumps = () => {
    for (const p of stumpPieces) {
      p.active = false;
      p.mesh.position.copy(p.restPos);
      p.mesh.rotation.copy(p.restRot);
      p.vel.set(0, 0, 0);
      p.ang.set(0, 0, 0);
    }
  };

  const scatterStumps = (lineX: number) => {
    stumpPieces.forEach((p, idx) => {
      p.active = true;
      const isBail = idx >= 3;
      const sideBias = p.restPos.x - lineX;
      p.vel.set(
        sideBias * 4.5 + (Math.random() - 0.5) * 1.8,
        isBail ? 3.8 + Math.random() * 1.6 : 1.7 + Math.random() * 1.2,
        isBail ? 2.6 + Math.random() * 2.0 : 2.0 + Math.random() * 1.8,
      );
      p.ang.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 14,
      );
    });
  };

  // Responsive camera framing for portrait (390x780) and landscape (1280x800)
  const baseCamPos = new THREE.Vector3(0.45, 2.55, 8.75);
  const baseCamAim = new THREE.Vector3(0, 0.72, -1.8);

  const updateBaseCamera = (aspect: number) => {
    if (aspect < 0.75) {
      // Portrait phone: step slightly further back and higher so pitch, stumps, and bat all fit nicely above bottom HUD
      baseCamPos.set(0.32, 3.15, 9.75);
      baseCamAim.set(0, 0.42, -1.2);
    } else if (aspect < 1.15) {
      baseCamPos.set(0.42, 2.75, 9.15);
      baseCamAim.set(0, 0.58, -1.6);
    } else {
      // Landscape tablet & desktop: dramatic broadcast behind-stumps nets angle
      baseCamPos.set(0.48, 2.45, 8.55);
      baseCamAim.set(0, 0.68, -2.0);
    }
    if (!sixFollowTimer) {
      stage.camWant.copy(baseCamPos);
      stage.camAim.copy(baseCamAim);
    }
  };

  // Game state
  let best = readBest(BEST_KEY);
  let balls: NetsBallResult[] = [];
  let runs = 0;
  let overActive = false;
  let display = '0';
  let hint = 'Press Start or Space to face a six-ball over.';
  let sub = best > 0 ? `Best over: ${best}` : '';

  interface Delivery {
    t: number;
    dur: number;
    line: number;
    bounce: number;
    swung: boolean;
    hit: {
      vel: THREE.Vector3;
      t: number;
      isSix: boolean;
    } | null;
  }

  let delivery: Delivery | null = null;
  let nextDeliveryTimer = 0;
  let swingAnim = 0;
  let sixFollowTimer = 0;
  let idleTime = 0;

  let snapshot: ArcadeSnapshot = {
    mode: 'nets',
    display,
    hint,
    sub,
    busy: false,
    canAct: true,
    actionLabel: 'Start over',
    call: 'Heads',
    history: [],
    balls,
    runs,
    overActive,
    score: runs,
    best,
  };

  const emit = () => {
    snapshot = {
      mode: 'nets',
      display,
      hint,
      sub,
      busy: false,
      canAct: true,
      actionLabel: overActive ? 'Swing' : balls.length > 0 ? 'New over' : 'Start over',
      call: 'Heads',
      history: [],
      balls,
      runs,
      overActive,
      score: runs,
      best,
    };
    listeners.forEach((l) => l());
  };

  const spawnDelivery = () => {
    clearTrail();
    resetStumps();
    sixFollowTimer = 0;
    stage.camWant.copy(baseCamPos);
    stage.camAim.copy(baseCamAim);
    delivery = {
      t: 0,
      dur: 1.05 + Math.random() * 0.45,
      line: (Math.random() - 0.5) * 1.15,
      bounce: 0.62 + Math.random() * 0.18,
      swung: false,
      hit: null,
    };
    ball.visible = true;
    ballShadow.visible = true;
    hint = `Ball ${balls.length + 1} of 6 — tap or press Space to swing.`;
    emit();
  };

  const finishBall = (res: NetsBallResult, label: string, detail: string) => {
    balls = [...balls, res];
    if (typeof res === 'number') runs += res;
    display = label;
    hint = detail;

    if (balls.length >= 6) {
      overActive = false;
      let isNewBest = false;
      if (runs > best) {
        best = writeBest(BEST_KEY, runs);
        isNewBest = true;
      }
      display = String(runs);
      hint = isNewBest
        ? `Over complete — new best of ${runs}. Tap or press Space to play again.`
        : `Over complete — ${runs} ${runs === 1 ? 'run' : 'runs'}. Tap or press Space for a new over.`;
      sub = best > 0 ? `Best over: ${best}` : '';
      if (isNewBest) onCelebrate();
    } else {
      sub = `Runs: ${runs}${best > 0 ? ` · Best: ${best}` : ''}`;
      nextDeliveryTimer = 1.08;
    }
    emit();
  };

  const startOver = () => {
    balls = [];
    runs = 0;
    overActive = true;
    delivery = null;
    nextDeliveryTimer = 0;
    swingAnim = 0;
    sixFollowTimer = 0;
    clearTrail();
    resetStumps();
    display = '0';
    sub = best > 0 ? `Best over: ${best}` : '';
    spawnDelivery();
  };

  const swing = () => {
    if (!overActive) {
      startOver();
      return;
    }
    const d = delivery;
    // Exact existing one-swing-per-ball rule
    if (!d || d.swung || d.t < 0.35) return;
    d.swung = true;
    swingAnim = 0.46;

    const a = Math.abs(d.t - 1);
    const launch = (vx: number, vy: number, vz: number, isSix = false) => {
      d.hit = { vel: new THREE.Vector3(vx, vy, vz), t: 0, isSix };
    };

    // Exact existing timing windows
    if (a < 0.04) {
      launch((Math.random() - 0.5) * 4.5, 13.5, -24, true);
      stage.shake = 0.22;
      sixFollowTimer = 1.05;
      onCelebrate();
      finishBall(6, 'SIX', 'Clean strike straight over the ropes.');
    } else if (a < 0.07) {
      launch((Math.random() - 0.5) * 8, 5.2, -20);
      stage.shake = 0.12;
      finishBall(4, 'FOUR', 'Driven hard along the turf.');
    } else if (a < 0.11) {
      launch((Math.random() - 0.5) * 10, 4.2, -13);
      finishBall(2, 'TWO', 'Placed into the gap for two.');
    } else if (a < 0.16) {
      launch((Math.random() - 0.5) * 9, 3.0, -9);
      finishBall(1, 'ONE', 'Nudged away for a quick single.');
    } else if (a < 0.23 && Math.random() < 0.5) {
      launch((Math.random() - 0.5) * 4, 8.8, -5.5);
      stage.shake = 0.14;
      finishBall('W', 'CAUGHT', 'Top edge — taken cleanly.');
    } else {
      hint = d.t < 1 ? 'Early swing.' : 'Late swing.';
      emit();
    }
  };

  const reset = () => {
    balls = [];
    runs = 0;
    overActive = false;
    delivery = null;
    nextDeliveryTimer = 0;
    swingAnim = 0;
    sixFollowTimer = 0;
    ball.visible = false;
    ballShadow.visible = false;
    clearTrail();
    resetStumps();
    display = '0';
    hint = 'Press Start or Space to face a six-ball over.';
    sub = best > 0 ? `Best over: ${best}` : '';
    stage.camWant.copy(baseCamPos);
    stage.camAim.copy(baseCamAim);
    emit();
  };

  stage.start({
    onResize: (_w, _h, aspect) => {
      updateBaseCamera(aspect);
    },
    onPointerDown: () => {
      swing();
    },
    onResetView: () => {
      updateBaseCamera(stage.aspect);
    },
    update: (dt) => {
      idleTime += dt;

      // Smooth bat animation: idle ready stance -> backlift -> whip through -> follow-through
      if (swingAnim > 0) {
        swingAnim = Math.max(0, swingAnim - dt);
        const p = 1 - swingAnim / 0.46; // 0 -> 1
        let rotX: number;
        let rotY = -0.22;
        let rotZ: number;
        let posX = batHomePos.x;
        let posZ: number;

        if (p < 0.18) {
          // Quick backlift anticipation
          const u = easeInOut(p / 0.18);
          rotX = THREE.MathUtils.lerp(0.28, 0.72, u);
          rotZ = THREE.MathUtils.lerp(-0.25, -0.45, u);
          posZ = batHomePos.z + u * 0.12;
        } else if (p < 0.54) {
          // Explosive downswing & whip across crease
          const u = easeInOut((p - 0.18) / 0.36);
          rotX = THREE.MathUtils.lerp(0.72, -1.55, u);
          rotY = THREE.MathUtils.lerp(-0.22, 0.58, u);
          rotZ = THREE.MathUtils.lerp(-0.45, 0.32, u);
          posX = THREE.MathUtils.lerp(batHomePos.x, 0.16, u);
          posZ = THREE.MathUtils.lerp(batHomePos.z + 0.12, batHomePos.z - 0.32, u);
        } else {
          // Graceful follow-through settling back to stance
          const u = easeInOut((p - 0.54) / 0.46);
          rotX = THREE.MathUtils.lerp(-1.55, 0.28, u);
          rotY = THREE.MathUtils.lerp(0.58, -0.22, u);
          rotZ = THREE.MathUtils.lerp(0.32, -0.25, u);
          posX = THREE.MathUtils.lerp(0.16, batHomePos.x, u);
          posZ = THREE.MathUtils.lerp(batHomePos.z - 0.32, batHomePos.z, u);
        }
        batPivot.rotation.set(rotX, rotY, rotZ);
        batPivot.position.set(posX, batHomePos.y, posZ);
      } else {
        // Subtle alive batter stance tap when waiting
        const tap = stage.reduced ? 0 : Math.sin(idleTime * 2.6) * 0.035;
        batPivot.rotation.set(0.28 + tap, -0.22, -0.25 + tap * 0.5);
        batPivot.position.copy(batHomePos);
      }
      batShadow.position.set(batPivot.position.x, 0.004, batPivot.position.z);

      // Update tumbling stumps & bails physics
      for (const p of stumpPieces) {
        if (!p.active) continue;
        p.vel.y -= 14.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.ang.x * dt;
        p.mesh.rotation.y += p.ang.y * dt;
        p.mesh.rotation.z += p.ang.z * dt;
        if (p.mesh.position.y < 0.06) {
          p.mesh.position.y = 0.06;
          p.vel.y = Math.abs(p.vel.y) * 0.32;
          p.vel.x *= 0.72;
          p.vel.z *= 0.72;
          p.ang.multiplyScalar(0.68);
          if (Math.abs(p.vel.y) < 0.12 && p.vel.lengthSq() < 0.06) {
            p.active = false;
          }
        }
      }

      // Queue next delivery between balls
      if (nextDeliveryTimer > 0) {
        nextDeliveryTimer -= dt;
        if (nextDeliveryTimer <= 0 && overActive) {
          spawnDelivery();
        }
      }

      // Update active delivery
      if (delivery) {
        if (delivery.hit) {
          delivery.hit.t += dt;
          delivery.hit.vel.y -= 13.2 * dt;
          ball.position.addScaledVector(delivery.hit.vel, dt);
          ball.rotation.x -= dt * 24;
          ball.rotation.z += dt * 9;
          if (ball.position.y < BALL_R) {
            ball.position.y = BALL_R;
            delivery.hit.vel.y = Math.abs(delivery.hit.vel.y) * 0.42;
            delivery.hit.vel.multiplyScalar(0.84);
          }
          pushTrail(ball.position, delivery.hit.isSix);

          // Brief dramatic camera follow on a Six
          if (delivery.hit.isSix && sixFollowTimer > 0 && !stage.reduced) {
            sixFollowTimer = Math.max(0, sixFollowTimer - dt);
            stage.camWant.set(
              baseCamPos.x + clamp(ball.position.x * 0.14, -1.2, 1.2),
              baseCamPos.y + 0.45,
              baseCamPos.z + 0.6,
            );
            stage.camAim.set(
              clamp(ball.position.x * 0.35, -3, 3),
              clamp(ball.position.y * 0.48, 0.7, 5.2),
              clamp(ball.position.z * 0.35, -10, 0),
            );
          } else {
            sixFollowTimer = 0;
            stage.camWant.copy(baseCamPos);
            stage.camAim.copy(baseCamAim);
          }

          if (delivery.hit.t > 1.25) {
            delivery = null;
            ball.visible = false;
            ballShadow.visible = false;
            clearTrail();
            sixFollowTimer = 0;
            stage.camWant.copy(baseCamPos);
            stage.camAim.copy(baseCamAim);
          }
        } else {
          delivery.t += dt / delivery.dur;
          const u = delivery.t;
          const z = -9.6 + u * 14.6;
          let y: number;
          if (u < delivery.bounce) {
            const p = u / delivery.bounce;
            y = BALL_R + (1 - p * p) * 1.95;
          } else {
            const p = (u - delivery.bounce) / (1 - delivery.bounce);
            y = BALL_R + Math.sin(Math.min(p, 1.25) * Math.PI * 0.78) * 1.12;
          }
          const x = delivery.line * clamp(u, 0, 1.15);
          ball.position.set(x, Math.max(BALL_R, y), z);
          // Prominent forward seam spin + subtle off-cutter angle
          ball.rotation.x += dt * 30;
          ball.rotation.z = delivery.line * 0.28;
          pushTrail(ball.position, false);

          if (u > 1.09) {
            const bowled = Math.abs(delivery.line) < 0.5;
            if (bowled) {
              scatterStumps(delivery.line);
              stage.shake = 0.24;
            }
            delivery = null;
            ball.visible = false;
            ballShadow.visible = false;
            clearTrail();
            finishBall(
              bowled ? 'W' : 0,
              bowled ? 'BOWLED' : 'DOT',
              bowled ? 'Through the gate — timber.' : 'Past the outside edge.',
            );
          }
        }

        if (ball.visible) {
          ballShadow.position.set(ball.position.x, 0.006, ball.position.z);
          const hNorm = clamp((ball.position.y - BALL_R) / 3.5, 0, 1);
          const s = 1 - hNorm * 0.52;
          ballShadow.scale.set(s, s, 1);
          (ballShadow.material as THREE.MeshBasicMaterial).opacity = clamp(1 - hNorm * 0.72, 0.14, 1);
        }
      } else if (sixFollowTimer <= 0) {
        stage.camWant.copy(baseCamPos);
        stage.camAim.copy(baseCamAim);
      }
    },
  });

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    act: swing,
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

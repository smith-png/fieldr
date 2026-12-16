import * as THREE from 'three';
import {
  ArcadeStage,
  clamp,
  easeOutCubic,
  fitDistance,
  type ArcadeController,
  type ArcadeSnapshot,
  type CoinSide,
} from './stage';

const COIN_RADIUS = 1.35;
const COIN_HALF_H = 0.092;

function drawDenticles(ctx: CanvasRenderingContext2D, cx: number, cy: number, rOuter: number, rInner: number, count: number, color: string, width: number) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rInner, cy + Math.sin(a) * rInner);
    ctx.lineTo(cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeadsEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string) {
  // Clean Fieldr geometric "F" monogram built with crisp bevelled bars (no font race)
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(cx, cy - 10);

  // Vertical stem
  ctx.beginPath();
  ctx.roundRect(-78, -112, 42, 224, 6);
  ctx.fill();

  // Top bar with subtle angled cut on the right
  ctx.beginPath();
  ctx.moveTo(-78, -112);
  ctx.lineTo(86, -112);
  ctx.lineTo(74, -70);
  ctx.lineTo(-78, -70);
  ctx.closePath();
  ctx.fill();

  // Middle bar
  ctx.beginPath();
  ctx.moveTo(-78, -18);
  ctx.lineTo(54, -18);
  ctx.lineTo(42, 24);
  ctx.lineTo(-78, 24);
  ctx.closePath();
  ctx.fill();

  // Small accent diamond beneath the top overhang
  ctx.beginPath();
  ctx.moveTo(56, 62);
  ctx.lineTo(74, 80);
  ctx.lineTo(56, 98);
  ctx.lineTo(38, 80);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawTailsEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, primary: string, accent: string) {
  ctx.save();
  ctx.translate(cx, cy - 8);

  // Sculpted athletic shield outline
  ctx.strokeStyle = primary;
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -112);
  ctx.lineTo(88, -76);
  ctx.quadraticCurveTo(88, 36, 0, 110);
  ctx.quadraticCurveTo(-88, 36, -88, -76);
  ctx.closePath();
  ctx.stroke();

  // Inner shield highlight ring
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -90);
  ctx.lineTo(66, -62);
  ctx.quadraticCurveTo(66, 24, 0, 84);
  ctx.quadraticCurveTo(-66, 24, -66, -62);
  ctx.closePath();
  ctx.stroke();

  // Three rising sport chevrons inside shield
  ctx.strokeStyle = primary;
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  for (const offsetY of [-28, 6, 40]) {
    const span = offsetY === 40 ? 28 : 40;
    ctx.beginPath();
    ctx.moveTo(-span, offsetY + 12);
    ctx.lineTo(0, offsetY - 12);
    ctx.lineTo(span, offsetY + 12);
    ctx.stroke();
  }

  // Symmetric laurel pips flanking the shield
  ctx.fillStyle = primary;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = -0.55 + i * 0.36;
      const x = side * (112 + Math.cos(a) * 10);
      const y = Math.sin(a) * 86;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(side * (0.45 - i * 0.22));
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function makeHeadsTextures(stage: ArcadeStage) {
  const color = stage.makeTexture(
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;

      // Brushed champagne gold base
      const bg = ctx.createRadialGradient(cx - 60, cy - 70, 20, cx, cy, w * 0.54);
      bg.addColorStop(0, '#F5D47A');
      bg.addColorStop(0.55, '#DFAD45');
      bg.addColorStop(1, '#B38122');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Fine radial brushing
      ctx.save();
      ctx.globalAlpha = 0.09;
      for (let i = 0; i < 180; i++) {
        const a = (i / 180) * Math.PI * 2;
        ctx.strokeStyle = i % 2 === 0 ? '#FFF7D6' : '#6A4708';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * w * 0.5, cy + Math.sin(a) * h * 0.5);
        ctx.stroke();
      }
      ctx.restore();

      // Recessed inner disc
      const field = ctx.createRadialGradient(cx - 30, cy - 40, 10, cx, cy, 204);
      field.addColorStop(0, '#E9BE58');
      field.addColorStop(1, '#C5902A');
      ctx.fillStyle = field;
      ctx.beginPath();
      ctx.arc(cx, cy, 204, 0, Math.PI * 2);
      ctx.fill();

      // Double milled rings
      ctx.strokeStyle = '#F7DC8C';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 204, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#8C6214';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 194, 0, Math.PI * 2);
      ctx.stroke();

      drawDenticles(ctx, cx, cy, 238, 220, 72, '#8F6413', 3);

      // Subtle engraved shadow under F
      ctx.save();
      ctx.translate(4, 6);
      drawHeadsEmblem(ctx, cx, cy, 'rgba(92, 61, 8, 0.45)');
      ctx.restore();
      drawHeadsEmblem(ctx, cx, cy, '#FCE49C');

      // Micro engraving "HEADS"
      ctx.fillStyle = '#7E560F';
      ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H E A D S', cx, cy + 150);
    },
    true,
  );

  const bump = stage.makeTexture(
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, w, h);

      // Recessed center field
      ctx.fillStyle = '#626262';
      ctx.beginPath();
      ctx.arc(cx, cy, 204, 0, Math.PI * 2);
      ctx.fill();

      // Raised ring & denticles
      ctx.strokeStyle = '#DCDCDC';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 204, 0, Math.PI * 2);
      ctx.stroke();
      drawDenticles(ctx, cx, cy, 238, 220, 72, '#D8D8D8', 3.5);

      // Raised F emblem
      drawHeadsEmblem(ctx, cx, cy, '#F2F2F2');

      ctx.fillStyle = '#CCCCCC';
      ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H E A D S', cx, cy + 150);
    },
    false,
  );

  return { color, bump };
}

function makeTailsTextures(stage: ArcadeStage) {
  const color = stage.makeTexture(
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;

      // Brushed platinum silver outer plate
      const bg = ctx.createRadialGradient(cx - 50, cy - 60, 20, cx, cy, w * 0.54);
      bg.addColorStop(0, '#EAEFE9');
      bg.addColorStop(0.55, '#C8D0C7');
      bg.addColorStop(1, '#9BA49A');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Emerald inlaid enamel band
      ctx.strokeStyle = '#047554';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 202, 0, Math.PI * 2);
      ctx.stroke();

      // Inner brushed silver field
      const field = ctx.createRadialGradient(cx - 25, cy - 35, 10, cx, cy, 190);
      field.addColorStop(0, '#E3E9E2');
      field.addColorStop(1, '#B4BEB3');
      ctx.fillStyle = field;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F3F7F2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, 0, Math.PI * 2);
      ctx.stroke();

      drawDenticles(ctx, cx, cy, 240, 224, 72, '#6E786E', 3);

      // Shadow then embossed shield emblem
      ctx.save();
      ctx.translate(3, 5);
      drawTailsEmblem(ctx, cx, cy, 'rgba(30, 44, 36, 0.35)', 'rgba(4, 117, 84, 0.35)');
      ctx.restore();
      drawTailsEmblem(ctx, cx, cy, '#F4F7F3', '#047554');

      // Micro engraving "TAILS"
      ctx.fillStyle = '#4E5B52';
      ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('T A I L S', cx, cy + 150);
    },
    true,
  );

  const bump = stage.makeTexture(
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#7A7A7A';
      ctx.fillRect(0, 0, w, h);

      // Recessed enamel ring
      ctx.strokeStyle = '#4A4A4A';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(cx, cy, 202, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#686868';
      ctx.beginPath();
      ctx.arc(cx, cy, 188, 0, Math.PI * 2);
      ctx.fill();

      drawDenticles(ctx, cx, cy, 240, 224, 72, '#DCDCDC', 3.5);
      drawTailsEmblem(ctx, cx, cy, '#F0F0F0', '#B0B0B0');

      ctx.fillStyle = '#CCCCCC';
      ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('T A I L S', cx, cy + 150);
    },
    false,
  );

  return { color, bump };
}

function makeReededEdgeTextures(stage: ArcadeStage) {
  const color = stage.makeTexture(
    512,
    64,
    (ctx, w, h) => {
      const flutes = 128;
      const step = w / flutes;
      for (let i = 0; i < flutes; i++) {
        const g = ctx.createLinearGradient(i * step, 0, (i + 1) * step, 0);
        g.addColorStop(0, '#9E7322');
        g.addColorStop(0.35, '#F3CA67');
        g.addColorStop(0.65, '#D8A23C');
        g.addColorStop(1, '#8C6216');
        ctx.fillStyle = g;
        ctx.fillRect(i * step, 0, Math.ceil(step), h);
      }
    },
    true,
  );
  color.wrapS = THREE.RepeatWrapping;

  const bump = stage.makeTexture(
    512,
    64,
    (ctx, w, h) => {
      const flutes = 128;
      const step = w / flutes;
      for (let i = 0; i < flutes; i++) {
        const g = ctx.createLinearGradient(i * step, 0, (i + 1) * step, 0);
        g.addColorStop(0, '#222222');
        g.addColorStop(0.5, '#FFFFFF');
        g.addColorStop(1, '#222222');
        ctx.fillStyle = g;
        ctx.fillRect(i * step, 0, Math.ceil(step), h);
      }
    },
    false,
  );
  bump.wrapS = THREE.RepeatWrapping;

  return { color, bump };
}

export function createToss(host: HTMLElement, onCelebrate: () => void): ArcadeController {
  const stage = new ArcadeStage(host, 36);
  const listeners = new Set<() => void>();

  // Coin assembly
  const coin = new THREE.Group();
  const headsTex = makeHeadsTextures(stage);
  const tailsTex = makeTailsTextures(stage);
  const edgeTex = makeReededEdgeTextures(stage);

  const goldRimMat = stage.own(
    new THREE.MeshStandardMaterial({
      color: 0xe9ba52,
      metalness: 0.88,
      roughness: 0.2,
    }),
  );

  const edgeMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: edgeTex.color,
      bumpMap: edgeTex.bump,
      bumpScale: 0.035,
      metalness: 0.86,
      roughness: 0.24,
    }),
  );

  const headsMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: headsTex.color,
      bumpMap: headsTex.bump,
      bumpScale: 0.036,
      metalness: 0.82,
      roughness: 0.25,
    }),
  );

  const tailsMat = stage.own(
    new THREE.MeshStandardMaterial({
      map: tailsTex.color,
      bumpMap: tailsTex.bump,
      bumpScale: 0.036,
      metalness: 0.78,
      roughness: 0.25,
    }),
  );

  // Reeded outer cylinder wall
  const edgeMesh = new THREE.Mesh(
    stage.own(new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_HALF_H * 1.68, 96, 1, true)),
    edgeMat,
  );
  coin.add(edgeMesh);

  // Inner core body (seals gaps under rims)
  const coreMesh = new THREE.Mesh(
    stage.own(new THREE.CylinderGeometry(COIN_RADIUS - 0.02, COIN_RADIUS - 0.02, COIN_HALF_H * 1.6, 64)),
    goldRimMat,
  );
  coin.add(coreMesh);

  // Raised bevelled upper and lower rims
  const rimGeo = stage.own(new THREE.TorusGeometry(COIN_RADIUS - 0.035, 0.052, 24, 96));
  const topRim = new THREE.Mesh(rimGeo, goldRimMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = COIN_HALF_H - 0.024;
  coin.add(topRim);

  const botRim = new THREE.Mesh(rimGeo, goldRimMat);
  botRim.rotation.x = Math.PI / 2;
  botRim.position.y = -(COIN_HALF_H - 0.024);
  coin.add(botRim);

  // Inner step bevel rings for metallic catchlight
  const stepGeo = stage.own(new THREE.TorusGeometry(COIN_RADIUS - 0.09, 0.018, 16, 80));
  const topStep = new THREE.Mesh(stepGeo, goldRimMat);
  topStep.rotation.x = Math.PI / 2;
  topStep.position.y = COIN_HALF_H - 0.008;
  coin.add(topStep);

  const botStep = new THREE.Mesh(stepGeo, goldRimMat);
  botStep.rotation.x = Math.PI / 2;
  botStep.position.y = -(COIN_HALF_H - 0.008);
  coin.add(botStep);

  // Embossed Heads (+Y) and Tails (-Y) discs
  const faceGeo = stage.own(new THREE.CircleGeometry(COIN_RADIUS - 0.075, 72));
  const headsDisc = new THREE.Mesh(faceGeo, headsMat);
  headsDisc.position.y = COIN_HALF_H - 0.008;
  headsDisc.rotation.x = -Math.PI / 2;
  coin.add(headsDisc);

  const tailsDisc = new THREE.Mesh(faceGeo, tailsMat);
  tailsDisc.position.y = -(COIN_HALF_H - 0.008);
  tailsDisc.rotation.x = Math.PI / 2;
  coin.add(tailsDisc);

  coin.position.y = COIN_HALF_H;
  stage.scene.add(coin);

  // Soft contact shadow directly under coin
  const shadow = stage.makeContactShadow(1.65, 0.58);
  shadow.position.y = 0.002;
  stage.scene.add(shadow);

  // Base camera framing computed on resize
  let baseCamY = 4.9;
  let baseCamZ = 6.2;
  let baseAimY = -0.25;

  const updateBaseCamera = (aspect: number) => {
    const pad = aspect < 0.75 ? 1.52 : 1.72;
    const dist = fitDistance(COIN_RADIUS * 1.12, stage.camera.fov, aspect, pad);
    // Elevated 3/4 view so face artwork and thick reeded rim both read clearly
    const elev = aspect < 0.75 ? 0.84 : 0.78;
    baseCamY = dist * Math.sin(elev);
    baseCamZ = dist * Math.cos(elev);
    // Shift aim slightly downward in world Y so the coin sits cleanly above bottom HUD
    baseAimY = aspect < 0.75 ? -0.45 : -0.35;
    if (!flip) {
      stage.camWant.set(0, baseCamY, baseCamZ);
      stage.camAim.set(0, baseAimY, 0);
    }
  };

  // Game state
  let call: CoinSide = 'Heads';
  let history: CoinSide[] = [];
  let display = 'CALL IT';
  let hint = 'Choose Heads or Tails, then flip.';
  let sub = '';
  let landedSide: CoinSide = 'Heads';
  let hasFlipped = false;

  interface FlipAnim {
    elapsed: number;
    reduced: boolean;
    startX: number;
    targetX: number;
    result: CoinSide;
    peakHeight: number;
    tumbleDir: number;
    wobblePhase: number;
    impacted: boolean;
  }

  let flip: FlipAnim | null = null;
  let idleTime = 0;

  let snapshot: ArcadeSnapshot = {
    mode: 'toss',
    display,
    hint,
    sub,
    busy: false,
    canAct: true,
    actionLabel: 'Flip',
    call,
    history,
    balls: [],
    runs: 0,
    overActive: false,
    score: 0,
    best: 0,
  };

  const emit = () => {
    snapshot = {
      mode: 'toss',
      display,
      hint,
      sub,
      busy: !!flip,
      canAct: !flip,
      actionLabel: hasFlipped ? 'Flip again' : 'Flip',
      call,
      history,
      balls: [],
      runs: 0,
      overActive: false,
      score: 0,
      best: 0,
    };
    listeners.forEach((l) => l());
  };

  const startFlip = () => {
    if (flip) return;
    const buf = new Uint8Array(1);
    crypto.getRandomValues(buf);
    const tails = (buf[0] & 1) === 1;
    const result: CoinSide = tails ? 'Tails' : 'Heads';

    const startX = landedSide === 'Tails' ? Math.PI : 0;
    const extraTurns = stage.reduced ? 1 : 6 + (buf[0] % 2);
    const targetMod = tails ? Math.PI : 0;
    const currentMod = startX % (Math.PI * 2);
    const deltaMod = targetMod - currentMod;
    const targetX = startX + extraTurns * Math.PI * 2 + deltaMod;

    flip = {
      elapsed: 0,
      reduced: stage.reduced,
      startX,
      targetX,
      result,
      peakHeight: stage.reduced ? 0.8 : 4.4,
      tumbleDir: (buf[0] & 2) === 0 ? 1 : -1,
      wobblePhase: (buf[0] / 255) * Math.PI * 2,
      impacted: false,
    };

    display = 'IN AIR';
    hint = `Called ${call}`;
    emit();
  };

  const finishFlip = (f: FlipAnim) => {
    const finalX = f.result === 'Tails' ? Math.PI : 0;
    coin.rotation.set(finalX, 0, 0);
    coin.position.set(0, COIN_HALF_H, 0);
    shadow.scale.set(1, 1, 1);
    (shadow.material as THREE.MeshBasicMaterial).opacity = 1;

    landedSide = f.result;
    hasFlipped = true;
    flip = null;
    history = [f.result, ...history].slice(0, 5);

    const won = f.result === call;
    display = f.result.toUpperCase();
    hint = won ? `You called ${f.result}. Tap or press Space to flip again.` : `${f.result} landed. Tap or press Space to flip again.`;
    sub = history.length > 0 ? `Last ${history.length}: ${history.map((s) => s[0]).join(' ')}` : '';
    stage.camWant.set(0, baseCamY, baseCamZ);
    stage.camAim.set(0, baseAimY, 0);

    if (won) onCelebrate();
    emit();
  };

  const reset = () => {
    flip = null;
    landedSide = 'Heads';
    hasFlipped = false;
    history = [];
    display = 'CALL IT';
    hint = 'Choose Heads or Tails, then flip.';
    sub = '';
    coin.rotation.set(0, 0, 0);
    coin.position.set(0, COIN_HALF_H, 0);
    shadow.scale.set(1, 1, 1);
    (shadow.material as THREE.MeshBasicMaterial).opacity = 1;
    stage.camWant.set(0, baseCamY, baseCamZ);
    stage.camAim.set(0, baseAimY, 0);
    emit();
  };

  stage.start({
    onResize: (_w, _h, aspect) => {
      updateBaseCamera(aspect);
    },
    onPointerDown: () => {
      startFlip();
    },
    onResetView: () => {
      updateBaseCamera(stage.aspect);
    },
    update: (dt) => {
      idleTime += dt;

      if (!flip) {
        const baseRotX = landedSide === 'Tails' ? Math.PI : 0;
        if (!hasFlipped && !stage.reduced) {
          // Subtle showroom hover gleam before first flip
          coin.position.y = COIN_HALF_H + 0.04 + Math.sin(idleTime * 1.9) * 0.03;
          coin.rotation.x = baseRotX + Math.sin(idleTime * 1.3) * 0.055;
          coin.rotation.z = Math.cos(idleTime * 1.05) * 0.045;
          coin.rotation.y = Math.sin(idleTime * 0.7) * 0.08;
        } else {
          coin.position.y = COIN_HALF_H;
          coin.rotation.set(baseRotX, 0, 0);
        }
        const hRatio = clamp((coin.position.y - COIN_HALF_H) / 4.4, 0, 1);
        const s = 1 + hRatio * 0.5;
        shadow.scale.set(s, s, 1);
        (shadow.material as THREE.MeshBasicMaterial).opacity = clamp(1 - hRatio * 0.7, 0.2, 1);
        stage.camWant.set(0, baseCamY, baseCamZ);
        stage.camAim.set(0, baseAimY, 0);
        return;
      }

      flip.elapsed += dt;

      if (flip.reduced) {
        const dur = 0.28;
        const u = clamp(flip.elapsed / dur, 0, 1);
        const e = easeOutCubic(u);
        coin.position.y = COIN_HALF_H + Math.sin(u * Math.PI) * flip.peakHeight;
        coin.rotation.set(THREE.MathUtils.lerp(flip.startX, flip.targetX, e), 0, 0);
        if (u >= 1) finishFlip(flip);
        return;
      }

      // Phase 1: short thumb press-down anticipation (0 .. 0.11s)
      const pressDur = 0.11;
      // Phase 2: high launch + two-axis tumble (0.11 .. 1.46s)
      const airDur = 1.35;
      // Phase 3: rim settling wobble (1.46 .. 2.08s)
      const settleDur = 0.62;

      const t = flip.elapsed;

      if (t < pressDur) {
        const u = t / pressDur;
        const dip = Math.sin(u * Math.PI);
        coin.position.y = COIN_HALF_H - dip * 0.036;
        coin.rotation.set(flip.startX - dip * 0.18, 0, dip * 0.05 * flip.tumbleDir);
        stage.camWant.set(0, baseCamY, baseCamZ);
        stage.camAim.set(0, baseAimY, 0);
      } else if (t < pressDur + airDur) {
        const u = (t - pressDur) / airDur;
        // Parabolic launch trajectory
        const height = 4 * u * (1 - u) * flip.peakHeight;
        coin.position.y = COIN_HALF_H + height;

        // Primary flip rotation + secondary axis tumble that smoothly resolves to 0 at landing
        const spinProgress = easeOutCubic(u * 0.85) / easeOutCubic(0.85);
        const rotX = THREE.MathUtils.lerp(flip.startX, flip.targetX, Math.min(1, u < 0.85 ? spinProgress * 0.96 : 0.96 + ((u - 0.85) / 0.15) * 0.04));
        const envelope = Math.sin(u * Math.PI);
        const rotZ = envelope * 0.58 * Math.sin(u * Math.PI * 3.0) * flip.tumbleDir;
        const rotY = envelope * 0.42 * Math.sin(u * Math.PI * 2.0 + 0.5) * flip.tumbleDir;
        coin.rotation.set(rotX, rotY, rotZ);

        // Camera smoothly follows coin up and back down
        stage.camWant.set(0, baseCamY + height * 0.46, baseCamZ + height * 0.18);
        stage.camAim.set(0, baseAimY + height * 0.56, 0);
      } else if (t < pressDur + airDur + settleDur) {
        if (!flip.impacted) {
          flip.impacted = true;
          stage.shake = 0.055;
        }
        const wt = t - (pressDur + airDur);
        const u = wt / settleDur;
        const decay = Math.exp(-wt * 6.2) * (1 - u);

        // Micro touchdown bounce + precessing rim wobble
        const bounce = Math.abs(Math.sin(wt * 17)) * 0.11 * Math.exp(-wt * 9.5);
        const tiltAmp = 0.26 * decay;
        const azim = flip.wobblePhase + wt * 28;
        const baseFinalX = flip.result === 'Tails' ? Math.PI : 0;

        // Keep rim above ground as coin tilts
        const rimLift = Math.sin(tiltAmp) * COIN_RADIUS * 0.32;
        coin.position.y = COIN_HALF_H + bounce + rimLift;
        coin.rotation.set(
          baseFinalX + Math.cos(azim) * tiltAmp,
          0,
          Math.sin(azim) * tiltAmp,
        );

        stage.camWant.set(0, baseCamY, baseCamZ);
        stage.camAim.set(0, baseAimY, 0);
      } else {
        finishFlip(flip);
        return;
      }

      // Dynamic shadow shrinks/spreads & softens with coin height
      const h = Math.max(0, coin.position.y - COIN_HALF_H);
      const hNorm = clamp(h / flip.peakHeight, 0, 1);
      const scale = 1 + hNorm * 0.55;
      shadow.scale.set(scale, scale, 1);
      (shadow.material as THREE.MeshBasicMaterial).opacity = clamp(1 - hNorm * 0.72, 0.14, 1);
    },
  });

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    act: startFlip,
    reset,
    setCall: (side) => {
      if (flip) return;
      call = side;
      if (!hasFlipped) hint = `Called ${call}. Tap or press Space to flip.`;
      emit();
    },
    zoomBy: (factor) => stage.zoomBy(factor),
    resetView: () => stage.resetView(),
    dispose: () => {
      listeners.clear();
      stage.dispose();
    },
  };
}

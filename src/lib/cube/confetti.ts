// Small canvas paper-confetti burst in the Fieldr greens and white.

const PALETTE = ['#F0F2EE', '#F0F2EE', '#047554', '#395F3D', '#A5CF8E', '#CBD1CB'];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  flip: number;
  vf: number;
  color: string;
  life: number;
}

export function fireConfetti(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  // Near-white paper would vanish on the light background, so it turns amber there.
  const light = document.documentElement.getAttribute('data-theme') === 'light';
  const pick = (c: string) => (light && c === '#F0F2EE' ? '#C88B0F' : c);

  const pieces: Piece[] = [];
  const count = Math.round(Math.min(170, 90 + W / 10));
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    const angle = (fromLeft ? -0.95 : -(Math.PI - 0.95)) + (Math.random() - 0.5) * 0.7;
    const speed = 9 + Math.random() * 9;
    pieces.push({
      x: fromLeft ? W * 0.1 : W * 0.9,
      y: H * 0.78,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.3,
      flip: Math.random() * Math.PI * 2,
      vf: 0.12 + Math.random() * 0.18,
      color: pick(PALETTE[Math.floor(Math.random() * PALETTE.length)]),
      life: 0,
    });
  }

  let last = performance.now();
  const total = 3800;
  const t0 = last;
  const frame = (now: number) => {
    const dt = Math.min(2, (now - last) / 16.67);
    last = now;
    const elapsed = now - t0;
    ctx.clearRect(0, 0, W, H);
    for (const p of pieces) {
      p.vx *= Math.pow(0.985, dt);
      p.vy = p.vy * Math.pow(0.985, dt) + 0.28 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      const fade = elapsed > total - 900 ? Math.max(0, (total - elapsed) / 900) : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.flip));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (elapsed < total) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(frame);
}

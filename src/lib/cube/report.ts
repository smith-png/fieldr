import type { jsPDF } from 'jspdf';
import { moveFace, moveNotation, type Move } from './engine';
import { formatTime, layoutDots } from './dotmatrix';
import {
  attemptTps,
  computeSizeStats,
  longestPauseMs,
  type Attempt,
  type SizeStats,
} from './session';

export interface ReportInput {
  sessionStartedAt: number;
  exportedAt: number;
  attempts: Attempt[];
  /** Six n x n colour grids in U D F B R L order, or null. */
  net: number[][][] | null;
  netSize: number;
  /** Six hex colours in U D F B R L order. */
  palette: string[];
}

/** Returns raw TTF bytes for a font file name. Overridable so tests can read from disk. */
export type FontLoader = (file: string) => Promise<Uint8Array>;

const FONT_FILES: [string, string, string][] = [
  ['Syne-SemiBold.ttf', 'Syne', 'normal'],
  ['DMSans-Regular.ttf', 'DMSans', 'normal'],
];

/** A font request that has not answered by now is treated as failed and the report falls back to the built-in font. */
const FONT_TIMEOUT_MS = 6000;

async function fetchFont(file: string): Promise<Uint8Array> {
  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FONT_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}fonts/cube/${file}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Font ${file} failed to load`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    // A TrueType file starts with 00 01 00 00 or "true". Anything else (for example the app's index.html served by a rewrite) is not a font.
    const magic = bytes.length > 4 ? String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) : '';
    if (magic !== '\u0000\u0001\u0000\u0000' && magic !== 'true') throw new Error(`Font ${file} is not a TrueType file`);
    return bytes;
  } finally {
    clearTimeout(timer);
  }
}

// The two font files are downloaded once per visit and reused by every export.
const fontCache = new Map<string, Promise<Uint8Array>>();
const defaultLoader: FontLoader = (file) => {
  let hit = fontCache.get(file);
  if (!hit) {
    hit = fetchFont(file);
    fontCache.set(file, hit);
    hit.catch(() => fontCache.delete(file));
  }
  return hit;
};

/** Starts downloading the PDF library and the fonts in the background so the first export does not wait for them. */
export function warmReport(loader: FontLoader = defaultLoader): void {
  void import('jspdf').catch(() => undefined);
  for (const [file] of FONT_FILES) loader(file).catch(() => undefined);
}

const INK = '#0B0B0B';
const MUTED = '#5C645C';
const SAGE = '#395F3D';
const GREEN = '#047554';
const PAPER = '#F0F2EE';
const RULE = '#CBD1CB';
const TRACK = '#E3E7E1';

const W = 210;
const H = 297;
const M = 16;
const CW = W - M * 2;
const BOTTOM = H - 18;

export async function buildReport(input: ReportInput, loader: FontLoader = defaultLoader): Promise<jsPDF> {
  const [{ jsPDF }, fontBytes] = await Promise.all([import('jspdf'), fetchFonts(loader)]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: 'Session Report' });
  const fonts = fontBytes ? registerFonts(doc, fontBytes) : false;
  const syne = fonts ? 'Syne' : 'helvetica';
  const sans = fonts ? 'DMSans' : 'helvetica';

  const f = {
    title: (size: number) => { doc.setFont(syne, 'normal'); doc.setFontSize(size); },
    head: (size: number) => { doc.setFont(syne, 'normal'); doc.setFontSize(size); },
    body: (size: number) => { doc.setFont(sans, 'normal'); doc.setFontSize(size); },
    strong: (size: number) => { doc.setFont(sans, 'normal'); doc.setFontSize(size); },
  };
  const color = (hex: string) => doc.setTextColor(hex);

  const attempts = input.attempts;
  const sizes = [3, 4, 5].filter((n) => attempts.some((a) => a.size === n));
  const stats = new Map<number, SizeStats>(sizes.map((n) => [n, computeSizeStats(attempts, n)]));
  const solved = attempts.filter((a) => a.result === 'solved' && !a.assisted);
  const assisted = attempts.filter((a) => a.result === 'solved' && a.assisted);
  const abandoned = attempts.filter((a) => a.result === 'abandoned');
  const allMoves = attempts.reduce((s, a) => s + a.moves.length, 0);
  const undos = attempts.reduce((s, a) => s + a.moves.filter((m) => m.undo).length, 0);
  const playMs = attempts.reduce((s, a) => s + a.durationMs, 0);

  let y = M;
  const ensure = (h: number) => {
    if (y + h > BOTTOM) {
      doc.addPage();
      y = M;
    }
  };

  const section = (label: string, need = 24) => {
    ensure(need + 11);
    y += 4;
    f.head(13);
    color(INK);
    doc.text(label, M, y + 4);
    doc.setDrawColor(RULE);
    doc.setLineWidth(0.25);
    doc.line(M, y + 6.5, W - M, y + 6.5);
    y += 11;
  };

  const dots = (text: string, x: number, top: number, cell: number, lit: string, unlit: string) => {
    const { dots: d } = layoutDots(text);
    const r = cell * 0.4;
    for (const p of d) {
      doc.setFillColor(p.on ? lit : unlit);
      doc.circle(x + p.col * cell + cell / 2, top + p.row * cell + cell / 2, p.on ? r : r * 0.55, 'F');
    }
    return layoutDots(text).cols * cell;
  };
  const dotsWidth = (text: string, cell: number) => layoutDots(text).cols * cell;

  // ---- header ----------------------------------------------------------------
  f.title(24);
  color(INK);
  doc.text('Session Report', M, y + 8);
  f.body(9);
  color(MUTED);
  doc.text(`${fmtDate(input.sessionStartedAt)}  to  ${fmtDate(input.exportedAt)}`, M, y + 14.5);
  doc.setDrawColor(GREEN);
  doc.setLineWidth(0.8);
  doc.line(M, y + 18, M + 22, y + 18);
  y += 24;

  // ---- summary ---------------------------------------------------------------
  const summary: [string, string][] = [
    ['Session length', formatDur(input.exportedAt - input.sessionStartedAt)],
    ['Active solving time', formatDur(playMs)],
    ['Attempts', String(attempts.length)],
    ['Solved', String(solved.length)],
    ['Assisted', String(assisted.length)],
    ['Abandoned', String(abandoned.length)],
    ['Moves made', String(allMoves)],
    ['Undos used', String(undos)],
    ['Cube sizes played', sizes.map((n) => `${n}x${n}`).join(', ') || 'none'],
  ];
  const colW = CW / 3;
  const cellH = 16;
  summary.forEach(([k, v], i) => {
    const cx = M + (i % 3) * colW;
    const cy = y + Math.floor(i / 3) * cellH;
    f.body(8);
    color(MUTED);
    doc.text(k, cx, cy + 3);
    f.title(13);
    color(INK);
    doc.text(v, cx, cy + 10);
  });
  y += cellH * 3 + 2;

  // ---- best times in dots ----------------------------------------------------
  if (sizes.length) {
    section('Best times', 34);
    const boxW = (CW - 8) / 3;
    sizes.forEach((n, i) => {
      const s = stats.get(n)!;
      const bx = M + i * (boxW + 4);
      doc.setFillColor(PAPER);
      doc.roundedRect(bx, y, boxW, 30, 3, 3, 'F');
      f.head(10);
      color(SAGE);
      doc.text(`${n}x${n}`, bx + 5, y + 8);
      const txt = formatTime(s.best);
      const cell = Math.min(1.6, (boxW - 10) / (layoutDots(txt).cols || 1));
      const tw = dotsWidth(txt, cell);
      dots(txt, bx + (boxW - tw) / 2, y + 12.5, cell, INK, '#DADFD8');
      f.body(7.5);
      color(MUTED);
      doc.text(`${s.solved} solved of ${s.attempts}`, bx + 5, y + 27);
    });
    y += 34;
  }

  // ---- results by size -------------------------------------------------------
  if (sizes.length) {
    section('Results by size', 90);
    const rows: [string, (s: SizeStats) => string][] = [
      ['Attempts', (s) => String(s.attempts)],
      ['Solved', (s) => String(s.solved)],
      ['Assisted solves', (s) => String(s.assisted)],
      ['Abandoned', (s) => String(s.abandoned)],
      ['Best', (s) => formatTime(s.best)],
      ['Mean of solves', (s) => formatTime(s.mean)],
      ['Slowest', (s) => formatTime(s.worst)],
      ['Best average of 5', (s) => formatTime(s.bestAo5)],
      ['Current average of 5', (s) => formatTime(s.currentAo5)],
      ['Best average of 12', (s) => formatTime(s.bestAo12)],
      ['Current average of 12', (s) => formatTime(s.currentAo12)],
      ['Average moves per solve', (s) => (s.avgMoves == null ? '--' : s.avgMoves.toFixed(0))],
      ['Average turns per second', (s) => (s.avgTps == null ? '--' : s.avgTps.toFixed(2))],
      ['Average inspection time', (s) => (s.avgInspection == null ? '--' : `${(s.avgInspection / 1000).toFixed(1)} s`)],
    ];
    const labelW = CW - sizes.length * 36;
    ensure(8 + rows.length * 6.2);
    doc.setFillColor(PAPER);
    doc.rect(M, y, CW, 7, 'F');
    f.strong(8.5);
    color(INK);
    doc.text('Measure', M + 2, y + 4.8);
    sizes.forEach((n, i) => doc.text(`${n}x${n}`, M + labelW + i * 36 + 34, y + 4.8, { align: 'right' }));
    y += 7;
    rows.forEach(([label, fn], r) => {
      f.body(8.5);
      color(MUTED);
      doc.text(label, M + 2, y + 4.4);
      color(INK);
      sizes.forEach((n, i) => doc.text(fn(stats.get(n)!), M + labelW + i * 36 + 34, y + 4.4, { align: 'right' }));
      doc.setDrawColor(TRACK);
      doc.setLineWidth(0.15);
      doc.line(M, y + 6.2, W - M, y + 6.2);
      y += 6.2;
      void r;
    });
    y += 2;
  }

  // ---- trend charts ----------------------------------------------------------
  const chartSizes = sizes.filter((n) => attempts.some((a) => a.size === n && a.result === 'solved' && !a.assisted));
  if (chartSizes.length) {
    section('Solve times', 52);
    for (const n of chartSizes) {
      const mine = attempts.filter((a) => a.size === n);
      const h = 44;
      ensure(h + 8);
      f.strong(9);
      color(INK);
      doc.text(`${n}x${n}`, M, y + 3);
      f.body(7.5);
      color(MUTED);
      doc.text('Unassisted solves only, in the order played. Ring marks the best time.', M + 12, y + 3);
      lineChart(doc, f, color, mine, M, y + 6, CW, h - 6);
      y += h + 4;
    }
  }

  // ---- move analysis ---------------------------------------------------------
  if (attempts.some((a) => a.moves.length)) {
    section('Move analysis', 56);
    const labels = ['U', 'D', 'L', 'R', 'F', 'B', 'Inner layers'];
    const counts = new Map<string, number>(labels.map((l) => [l, 0]));
    for (const a of attempts) {
      for (const mr of a.moves) {
        const fc = moveFace(a.size, mr.m);
        const key = fc.depth > 1 ? 'Inner layers' : fc.letter;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const max = Math.max(1, ...counts.values());
    ensure(labels.length * 6 + 6);
    labels.forEach((l) => {
      const v = counts.get(l) ?? 0;
      f.body(8.5);
      color(MUTED);
      doc.text(l, M, y + 4);
      const bx = M + 28;
      const bw = CW - 28 - 14;
      doc.setFillColor(TRACK);
      doc.roundedRect(bx, y + 0.8, bw, 4, 2, 2, 'F');
      if (v > 0) {
        doc.setFillColor(GREEN);
        doc.roundedRect(bx, y + 0.8, Math.max(4, (v / max) * bw), 4, 2, 2, 'F');
      }
      color(INK);
      doc.text(String(v), W - M, y + 4, { align: 'right' });
      y += 6;
    });
    y += 2;
    f.body(8.5);
    color(MUTED);
    const pauses = attempts.map(longestPauseMs);
    const longest = Math.max(0, ...pauses);
    const avgInsp = attempts.length ? attempts.reduce((s, a) => s + a.inspectionMs, 0) / attempts.length : 0;
    doc.text(
      `Longest pause between two moves: ${(longest / 1000).toFixed(1)} s.   Average inspection before the first move: ${(avgInsp / 1000).toFixed(1)} s.`,
      M,
      y + 3,
      { maxWidth: CW },
    );
    y += 9;
  }

  // ---- solve log -------------------------------------------------------------
  if (attempts.length) {
    section('Solve log', 30);
    const cols = [
      { l: '#', w: 10, a: 'left' as const },
      { l: 'Size', w: 16, a: 'left' as const },
      { l: 'Result', w: 26, a: 'left' as const },
      { l: 'Time', w: 30, a: 'left' as const },
      { l: 'Moves', w: 18, a: 'right' as const },
      { l: 'Turns/s', w: 20, a: 'right' as const },
      { l: 'Longest pause', w: 28, a: 'right' as const },
      { l: 'Inspection', w: 26, a: 'right' as const },
    ];
    const used = cols.reduce((s, c) => s + c.w, 0);
    const drawHead = () => {
      doc.setFillColor(PAPER);
      doc.rect(M, y, CW, 7, 'F');
      f.strong(8);
      color(INK);
      let x = M + 2;
      cols.forEach((c) => {
        doc.text(c.l, c.a === 'right' ? x + c.w - 3 : x, y + 4.8, { align: c.a });
        x += c.w;
      });
      y += 7;
    };
    ensure(24);
    drawHead();
    attempts.forEach((a, i) => {
      const tokens = a.scramble.map((m: Move) => moveNotation(a.size, m)).join(' ');
      f.body(7);
      const lines = doc.splitTextToSize(`Scramble: ${tokens}`, CW - 4) as string[];
      const rowH = 6.2 + lines.length * 3.1;
      if (y + rowH > BOTTOM) {
        doc.addPage();
        y = M;
        drawHead();
      }
      const tps = attemptTps(a);
      const cells = [
        String(i + 1),
        `${a.size}x${a.size}`,
        a.result === 'solved' ? (a.assisted ? 'Assisted' : 'Solved') : 'Abandoned',
        formatTime(a.durationMs),
        String(a.moves.length),
        tps == null ? '--' : tps.toFixed(2),
        `${(longestPauseMs(a) / 1000).toFixed(1)} s`,
        `${(a.inspectionMs / 1000).toFixed(1)} s`,
      ];
      f.body(8.5);
      color(a.result === 'solved' && !a.assisted ? INK : MUTED);
      let x = M + 2;
      cols.forEach((c, k) => {
        doc.text(cells[k], c.a === 'right' ? x + c.w - 3 : x, y + 4.4, { align: c.a });
        x += c.w;
      });
      f.body(7);
      color(MUTED);
      doc.text(lines, M + 2, y + 8.6);
      doc.setDrawColor(TRACK);
      doc.setLineWidth(0.15);
      doc.line(M, y + rowH, W - M, y + rowH);
      y += rowH;
    });
    void used;
    y += 3;
  }

  // ---- final state -----------------------------------------------------------
  if (input.net) {
    const n = input.netSize;
    const cell = Math.min(7, CW / (4 * n + 1.5));
    const faceW = n * cell;
    const netH = faceW * 3 + 4;
    section('Cube at export', netH + 8);
    f.body(8);
    color(MUTED);
    doc.text(`${n}x${n} cube, unfolded. Up face on top, then left, front, right and back in a row, down face below.`, M, y + 3);
    const ox = M + (CW - (faceW * 4 + 3)) / 2;
    const oy = y + 7;
    const place = (face: number, gx: number, gy: number) => drawFace(doc, input.net![face], ox + gx * (faceW + 1), oy + gy * (faceW + 1), cell, input.palette);
    place(0, 1, 0); // U
    place(5, 0, 1); // L
    place(2, 1, 1); // F
    place(4, 2, 1); // R
    place(3, 3, 1); // B
    place(1, 1, 2); // D
    y += netH + 6;
  }

  // ---- footer on every page --------------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    f.body(7.5);
    color(MUTED);
    doc.text('Built on this device. Nothing was sent or stored.', M, H - 9);
    doc.text(`Page ${p} of ${pages}`, W - M, H - 9, { align: 'right' });
  }
  return doc;
}

export function reportFileName(at: number): string {
  const d = new Date(at);
  const p = (v: number) => String(v).padStart(2, '0');
  return `session-report-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.pdf`;
}

// ---- helpers -------------------------------------------------------------------

/** Downloads the bundled fonts at once. Returns null if any fails, so the report uses the built-in font. */
async function fetchFonts(loader: FontLoader): Promise<Uint8Array[] | null> {
  try {
    return await Promise.all(FONT_FILES.map(([file]) => loader(file)));
  } catch (err) {
    console.warn('Cube report: bundled fonts failed to load, using the built-in font.', err);
    return null;
  }
}

function registerFonts(doc: jsPDF, bytes: Uint8Array[]): boolean {
  try {
    FONT_FILES.forEach(([file, family, style], i) => {
      const data = bytes[i];
      let bin = '';
      for (let k = 0; k < data.length; k += 0x8000) bin += String.fromCharCode(...data.subarray(k, k + 0x8000));
      doc.addFileToVFS(file, btoa(bin));
      doc.addFont(file, family, style);
    });
    return true;
  } catch (err) {
    console.warn('Cube report: bundled fonts could not be registered, using the built-in font.', err);
    return false;
  }
}

function fmtDate(ms: number): string {
  const d = new Date(ms);
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]} ${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatDur(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min ${sec} s`;
  return `${sec} s`;
}

function drawFace(doc: jsPDF, grid: number[][], x: number, y: number, cell: number, palette: string[]) {
  doc.setLineWidth(0.15);
  doc.setDrawColor(RULE);
  const gap = 0.35;
  grid.forEach((row, r) =>
    row.forEach((c, k) => {
      doc.setFillColor(palette[c] ?? '#888888');
      doc.roundedRect(x + k * cell + gap / 2, y + r * cell + gap / 2, cell - gap, cell - gap, 0.8, 0.8, 'FD');
    }),
  );
}

type Fonts = { body: (s: number) => void; strong: (s: number) => void };

function lineChart(
  doc: jsPDF,
  f: Fonts,
  color: (hex: string) => unknown,
  mine: Attempt[],
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const pts = mine
    .map((a, i) => ({ i, t: a.durationMs, ok: a.result === 'solved' && !a.assisted }))
    .filter((p) => p.ok);
  const maxT = Math.max(...pts.map((p) => p.t));
  const minT = Math.min(...pts.map((p) => p.t));
  const top = Math.ceil((maxT * 1.1) / 1000) * 1000 || 1000;
  const left = x + 14;
  const pw = w - 18;
  const ph = h - 8;
  doc.setLineWidth(0.15);
  doc.setDrawColor(TRACK);
  f.body(7);
  for (let g = 0; g <= 3; g++) {
    const gy = y + ph - (g / 3) * ph;
    doc.line(left, gy, left + pw, gy);
    color('#5C645C');
    doc.text(formatTime((top * g) / 3).slice(0, -3), left - 2, gy + 1, { align: 'right' });
  }
  const px = (i: number) => left + (mine.length <= 1 ? pw / 2 : (i / (mine.length - 1)) * pw);
  const py = (t: number) => y + ph - (t / top) * ph;
  doc.setDrawColor(GREEN);
  doc.setLineWidth(0.5);
  for (let k = 1; k < pts.length; k++) doc.line(px(pts[k - 1].i), py(pts[k - 1].t), px(pts[k].i), py(pts[k].t));
  pts.forEach((p) => {
    doc.setFillColor(GREEN);
    doc.circle(px(p.i), py(p.t), 0.9, 'F');
    if (p.t === minT) {
      doc.setLineWidth(0.4);
      doc.setDrawColor(INK);
      doc.circle(px(p.i), py(p.t), 2.1, 'S');
      color(INK);
      f.strong(7.5);
      doc.text(formatTime(p.t), px(p.i), py(p.t) - 3.4, { align: 'center' });
    }
  });
  f.body(7);
  color('#5C645C');
  const step = Math.max(1, Math.ceil(mine.length / 12));
  mine.forEach((_, i) => {
    if (i % step === 0) doc.text(String(i + 1), px(i), y + ph + 4.5, { align: 'center' });
  });
  doc.text('Attempt', left + pw, y + ph + 7.5, { align: 'right' });
}

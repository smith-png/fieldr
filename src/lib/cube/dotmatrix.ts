// 7-row dot-matrix glyphs, shared by the on-screen display and the PDF report
// so both draw the same dots without needing a font file.

const G: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['0', '1', '1', '0', '1', '1', '0'],
  '.': ['0', '0', '0', '0', '0', '1', '1'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

export interface Dot {
  col: number;
  row: number;
  on: boolean;
}

export const DOT_ROWS = 7;

/** Lay a string out on a dot grid. Returns every dot (lit or unlit) and the grid width. */
export function layoutDots(text: string): { cols: number; dots: Dot[] } {
  const dots: Dot[] = [];
  let x = 0;
  for (const ch of text) {
    const glyph = G[ch] ?? G[' '];
    const w = glyph[0].length;
    for (let r = 0; r < DOT_ROWS; r++) {
      for (let c = 0; c < w; c++) {
        dots.push({ col: x + c, row: r, on: glyph[r][c] === '1' });
      }
    }
    x += w + 1;
  }
  return { cols: Math.max(0, x - 1), dots };
}

/** mm:ss.cc, or h:mm:ss.cc past an hour. */
export function formatTime(ms: number | null | undefined): string {
  if (ms == null || !isFinite(ms)) return '--:--.--';
  const total = Math.max(0, Math.floor(ms / 10));
  const cs = total % 100;
  const s = Math.floor(total / 100) % 60;
  const m = Math.floor(total / 6000) % 60;
  const h = Math.floor(total / 360000);
  const p = (v: number) => String(v).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}.${p(cs)}` : `${p(m)}:${p(s)}.${p(cs)}`;
}

export function formatMoveNotation(san?: string, flags?: string): string | undefined {
  if (!san) return undefined;
  if (flags?.includes('e') && !san.includes('e.p.')) {
    return `${san} e.p.`;
  }
  return san;
}

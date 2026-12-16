import type React from 'react';
import { motion } from 'motion/react';
import { DOT_ROWS, layoutDots } from '../../lib/cube/dotmatrix';

export const STAGE_SANS = "'DM Sans', system-ui, sans-serif";
export const STAGE_DISPLAY = "'Syne', 'DM Sans', system-ui, sans-serif";
export const STAGE_BACKGROUND =
  'radial-gradient(ellipse at 50% 46%, rgba(4,117,84,0.10) 0%, transparent 62%), var(--st-bg)';

export function DotDisplay({ text, cell, className }: { text: string; cell: number; className?: string }) {
  const { cols, dots } = layoutDots(text);
  return (
    <svg
      role="img"
      aria-label={text}
      className={className}
      width={cols * cell}
      height={DOT_ROWS * cell}
      viewBox={`0 0 ${cols} ${DOT_ROWS}`}
      style={{ display: 'block', maxWidth: '100%' }}
    >
      {dots.map((d, i) => (
        <circle
          key={i}
          cx={d.col + 0.5}
          cy={d.row + 0.5}
          r={d.on ? 0.38 : 0.2}
          style={{ fill: d.on ? 'var(--st-ink)' : 'color-mix(in srgb, var(--st-ink) 9%, transparent)' }}
        />
      ))}
    </svg>
  );
}

export const StageIcon = {
  sun: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
    </svg>
  ),
  moon: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2Z" />
    </svg>
  ),
  shuffle: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h3.5c1.6 0 2.6.7 3.5 2l1.5 2.5c.9 1.3 1.9 2 3.5 2H17M3 14h3.5c1.6 0 2.6-.7 3.5-2M13.5 5H17M17 5l-2-2M17 5l-2 2M17 14.5l-2-2M17 14.5l-2 2" />
    </svg>
  ),
  undo: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 5 3.5 9l4 4M4 9h8a4 4 0 0 1 0 8H8" />
    </svg>
  ),
  bulb: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7.5 14h5M8.2 16.5h3.6M10 3a4.8 4.8 0 0 0-3 8.5c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2A4.8 4.8 0 0 0 10 3Z" />
    </svg>
  ),
  reset: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 10a6 6 0 1 1-1.9-4.4M16 3.5v3.2h-3.2" />
    </svg>
  ),
  palette: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 3a7 7 0 1 0 0 14c1.2 0 1.7-.8 1.4-1.7-.3-.9.2-1.8 1.2-1.8H14a3 3 0 0 0 3-3C17 5.8 13.9 3 10 3Z" />
      <circle cx="6.6" cy="9.4" r=".9" fill="currentColor" stroke="none" />
      <circle cx="9.2" cy="6.3" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12.8" cy="7" r=".9" fill="currentColor" stroke="none" />
    </svg>
  ),
  view: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7V4h3M16 7V4h-3M4 13v3h3M16 13v3h-3" />
      <circle cx="10" cy="10" r="2" />
    </svg>
  ),
  straight: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="4.5" width="11" height="11" rx="1.5" />
      <path d="M4.5 10h11M10 4.5v11" />
    </svg>
  ),
  plus: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M10 4.5v11M4.5 10h11" />
    </svg>
  ),
  minus: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4.5 10h11" />
    </svg>
  ),
  download: (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 15.5h12" />
    </svg>
  ),
};

export function StageBtn({
  label,
  icon,
  onClick,
  disabled,
  primary,
  active,
  title,
  alwaysShowLabel,
  fontFamily,
  fontWeight,
  tone,
}: {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  active?: boolean;
  title?: string;
  alwaysShowLabel?: boolean;
  fontFamily?: string;
  fontWeight?: number;
  tone?: 'amber' | 'sage';
}) {
  const toneClass =
    tone === 'amber'
      ? 'bg-[#C88B0F] text-[#111111] enabled:hover:bg-[#b57d0d]'
      : tone === 'sage'
        ? 'bg-[#047554] text-[#FFFFFF] enabled:hover:bg-[#056b4e]'
        : primary
          ? 'bg-[#047554] text-[#F0F2EE] enabled:hover:bg-[#056b4e]'
          : active
            ? 'bg-[var(--st-ink)] text-[var(--st-bg)]'
            : 'border border-[var(--st-ink)]/15 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={active}
      whileTap={disabled ? undefined : { scale: 0.95 }}
      className={[
        'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm transition-colors',
        fontWeight == null ? 'font-medium' : '',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        toneClass,
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
      style={{
        fontFamily: fontFamily ?? STAGE_SANS,
        ...(fontWeight != null ? { fontWeight } : {}),
      }}
    >
      {icon}
      <span className={alwaysShowLabel || !icon ? '' : 'hidden sm:inline'}>{label}</span>
    </motion.button>
  );
}

export function StageIconBtn({
  label,
  icon,
  onClick,
  active,
  disabled,
  tone,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  tone?: 'sage';
}) {
  const toneClass =
    tone === 'sage'
      ? active
        ? 'border-[#047554] bg-[#047554] text-[#FFFFFF]'
        : 'border-[#047554] text-[var(--st-ink)] enabled:hover:bg-[#047554]/14 enabled:active:bg-[#047554] enabled:active:text-[#FFFFFF]'
      : active
        ? 'border-[var(--st-ink)]/40 bg-[var(--st-ink)]/12 text-[var(--st-ink)]'
        : 'border-[var(--st-ink)]/15 text-[var(--st-ink)] enabled:hover:bg-[var(--st-ink)]/8';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      className={[
        'inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
        toneClass,
        disabled ? 'cursor-not-allowed opacity-35' : '',
      ].join(' ')}
    >
      {icon}
    </motion.button>
  );
}

export function stagePillClass(active: boolean, dimmed = false): string {
  return [
    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3.5 text-sm font-medium transition-colors',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A5CF8E]',
    active ? 'bg-[var(--st-ink)] text-[var(--st-bg)]' : 'border border-[var(--st-ink)]/15 text-[var(--st-ink)] hover:bg-[var(--st-ink)]/8',
    dimmed ? 'opacity-40' : '',
  ].join(' ');
}

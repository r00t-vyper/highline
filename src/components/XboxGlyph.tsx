import React from 'react';

export type XboxGlyphId =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'LB'
  | 'RB'
  | 'LT'
  | 'RT'
  | 'L3'
  | 'R3'
  | 'START'
  | 'BACK'
  | 'DPAD'
  | 'DPAD_UP'
  | 'DPAD_DOWN'
  | 'DPAD_LEFT'
  | 'DPAD_RIGHT'
  | 'LS'
  | 'RS';

const FACE_COLORS: Partial<Record<XboxGlyphId, string>> = {
  A: '#54c468',
  B: '#e05248',
  X: '#4ea3f0',
  Y: '#e8b941',
};

export const XboxGlyph: React.FC<{ glyph: XboxGlyphId; size?: number; className?: string }> = ({
  glyph,
  size = 16,
  className = '',
}) => {
  const faceColor = FACE_COLORS[glyph];
  if (faceColor) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        className={`inline-block shrink-0 align-middle ${className}`}
        aria-label={`Xbox ${glyph}`}
      >
        <circle cx="10" cy="10" r="9" fill="#12161a" stroke={faceColor} strokeWidth="2" />
        <text
          x="10"
          y="13.8"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="ui-monospace, monospace"
          fill={faceColor}
        >
          {glyph}
        </text>
      </svg>
    );
  }

  if (glyph.startsWith('DPAD')) {
    const hiUp = glyph === 'DPAD_UP';
    const hiDown = glyph === 'DPAD_DOWN';
    const hiLeft = glyph === 'DPAD_LEFT';
    const hiRight = glyph === 'DPAD_RIGHT';
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        className={`inline-block shrink-0 align-middle ${className}`}
        aria-label={glyph}
      >
        <rect x="7" y="1.5" width="6" height="6" rx="1" fill={hiUp ? '#e5b567' : '#263038'} stroke="#7a8894" strokeWidth="1" />
        <rect x="7" y="12.5" width="6" height="6" rx="1" fill={hiDown ? '#e5b567' : '#263038'} stroke="#7a8894" strokeWidth="1" />
        <rect x="1.5" y="7" width="6" height="6" rx="1" fill={hiLeft ? '#e5b567' : '#263038'} stroke="#7a8894" strokeWidth="1" />
        <rect x="12.5" y="7" width="6" height="6" rx="1" fill={hiRight ? '#e5b567' : '#263038'} stroke="#7a8894" strokeWidth="1" />
        <rect x="7" y="7" width="6" height="6" fill="#192026" />
      </svg>
    );
  }

  if (glyph === 'START' || glyph === 'BACK') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        className={`inline-block shrink-0 align-middle ${className}`}
        aria-label={glyph}
      >
        <circle cx="10" cy="10" r="9" fill="#14191e" stroke="#9aa6b0" strokeWidth="1.5" />
        {glyph === 'START' ? (
          <>
            <line x1="6" y1="7" x2="14" y2="7" stroke="#e4edf2" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="6" y1="10" x2="14" y2="10" stroke="#e4edf2" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="6" y1="13" x2="14" y2="13" stroke="#e4edf2" strokeWidth="1.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <rect x="5.5" y="6.5" width="5.5" height="5" fill="none" stroke="#e4edf2" strokeWidth="1.3" />
            <rect x="9" y="8.8" width="5.5" height="5" fill="#14191e" stroke="#e4edf2" strokeWidth="1.3" />
          </>
        )}
      </svg>
    );
  }

  // Bumper / Trigger / Stick pill badge (LB, RB, LT, RT, L3, R3, LS, RS)
  const w = Math.max(size + 6, 22);
  return (
    <svg
      width={w}
      height={size}
      viewBox="0 0 28 18"
      className={`inline-block shrink-0 align-middle ${className}`}
      aria-label={glyph}
    >
      <rect
        x="1"
        y="1.5"
        width="26"
        height="15"
        rx={glyph.startsWith('L') && glyph.length === 2 ? 4 : glyph === 'R3' || glyph === 'L3' ? 7 : 3}
        fill="#161d24"
        stroke="#b4c0ca"
        strokeWidth="1.4"
      />
      <text
        x="14"
        y="12.6"
        textAnchor="middle"
        fontSize="9.2"
        fontWeight="800"
        fontFamily="ui-monospace, monospace"
        fill="#f0e7d6"
      >
        {glyph}
      </text>
    </svg>
  );
};

export interface LegendItem {
  glyph: XboxGlyphId;
  label: string;
}

export const ControllerLegendBar: React.FC<{ items: LegendItem[]; className?: string }> = ({
  items,
  className = '',
}) => (
  <div
    className={`pointer-events-none flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 border border-[#3a434b]/80 bg-[#0c1015]/88 px-3 py-1 font-mono text-[10px] uppercase tracking-wide text-[#d4cfc3] ${className}`}
  >
    {items.map((it) => (
      <span key={`${it.glyph}-${it.label}`} className="inline-flex items-center gap-1">
        <XboxGlyph glyph={it.glyph} size={14} />
        <span>{it.label}</span>
      </span>
    ))}
  </div>
);

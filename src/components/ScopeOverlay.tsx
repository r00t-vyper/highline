import React from 'react';
import { ScopeType } from '../sim/catalog';

interface ScopeOverlayProps {
  scopeType: ScopeType;
  isAiming: boolean;
  swayFactor?: number;
}

/**
 * Tactical Scoped Aiming Overlay (Hunting 4x Mil-Dot, Scout 3x Duplex, Red Dot Reflex)
 * Pure SVG with crisp edge darkening — zero backdrop-blur over WebGL.
 */
export const ScopeOverlay: React.FC<ScopeOverlayProps> = ({ scopeType, isAiming, swayFactor = 1 }) => {
  if (!isAiming || scopeType === 'iron') return null;

  if (scopeType === 'red_dot') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        <svg width="240" height="240" viewBox="0 0 240 240" className="opacity-95">
          <circle cx="120" cy="120" r="88" fill="none" stroke="#161b1f" strokeWidth="6" opacity="0.72" />
          <circle cx="120" cy="120" r="84" fill="none" stroke="#3c464d" strokeWidth="1.5" opacity="0.6" />
          <circle cx="120" cy="120" r="24" fill="none" stroke="#ff3b30" strokeWidth="1.2" opacity="0.55" />
          <line x1="120" y1="88" x2="120" y2="98" stroke="#ff3b30" strokeWidth="1.2" opacity="0.75" />
          <line x1="120" y1="142" x2="120" y2="152" stroke="#ff3b30" strokeWidth="1.2" opacity="0.75" />
          <line x1="88" y1="120" x2="98" y2="120" stroke="#ff3b30" strokeWidth="1.2" opacity="0.75" />
          <line x1="142" y1="120" x2="152" y2="120" stroke="#ff3b30" strokeWidth="1.2" opacity="0.75" />
          <circle cx="120" cy="120" r="2.6" fill="#ff3b30" />
        </svg>
      </div>
    );
  }

  const isHunting = scopeType === 'hunting_4x';
  const zoomLabel = isHunting ? '4.0× HIGHLINE OPTIC' : '3.0× SCOUT DUPLEX';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <mask id="scope-aperture">
            <rect width="1600" height="900" fill="white" />
            <circle cx="800" cy="450" r={isHunting ? 355 : 330} fill="black" />
          </mask>
          <radialGradient id="scope-lens-edge" cx="50%" cy="50%" r="50%">
            <stop offset="82%" stopColor="rgba(0,0,0,0)" />
            <stop offset="96%" stopColor="rgba(6,8,10,0.52)" />
            <stop offset="100%" stopColor="rgba(4,6,8,0.96)" />
          </radialGradient>
        </defs>

        {/* Outer scope housing */}
        <rect width="1600" height="900" fill="#06080a" mask="url(#scope-aperture)" opacity="0.96" />

        {/* Subtle inner optical tube rim */}
        <circle
          cx="800"
          cy="450"
          r={isHunting ? 355 : 330}
          fill="url(#scope-lens-edge)"
          stroke="#1b2228"
          strokeWidth="6"
        />

        {/* Thick outer duplex stadia posts */}
        <line x1="445" y1="450" x2="660" y2="450" stroke="#080a0c" strokeWidth="4.2" />
        <line x1="940" y1="450" x2="1155" y2="450" stroke="#080a0c" strokeWidth="4.2" />
        <line x1="800" y1="95" x2="800" y2="310" stroke="#080a0c" strokeWidth="4.2" />
        <line x1="800" y1="590" x2="800" y2="805" stroke="#080a0c" strokeWidth="4.2" />

        {/* Fine center hairlines */}
        <line x1="660" y1="450" x2="940" y2="450" stroke="#0c1013" strokeWidth="1.25" />
        <line x1="800" y1="310" x2="800" y2="590" stroke="#0c1013" strokeWidth="1.25" />

        {/* Mil-dot / BDC range ticks */}
        {isHunting &&
          [-110, -75, -40, 40, 75, 110].map((offset) => (
            <g key={`x-${offset}`}>
              <circle cx={800 + offset} cy="450" r="2.2" fill="#0b0e11" />
              <line
                x1="794"
                y1={450 + offset}
                x2="806"
                y2={450 + offset}
                stroke="#0b0e11"
                strokeWidth="1.5"
              />
            </g>
          ))}

        {/* Faint amber illuminated center dot */}
        <circle cx="800" cy="450" r="2.1" fill="#e55a3e" opacity="0.88" />
      </svg>

      {/* Bottom scope elevation readout */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 border border-[#2d353c] bg-[#0b0e11]/90 px-3 py-1 font-mono text-[10px] tracking-[0.18em] text-[#a9b3ba]">
        <span>{zoomLabel}</span>
        <span className="text-[#5e6a72]">|</span>
        <span>SWAY {(swayFactor * 100).toFixed(0)}%</span>
        <span className="text-[#5e6a72]">|</span>
        <span className="text-[#d4a259]">HOLD RMB</span>
      </div>
    </div>
  );
};

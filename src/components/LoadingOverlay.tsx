import React from 'react';
import type { LoadingProgress } from '../sim/uiTypes';

interface LoadingOverlayProps {
  loading: LoadingProgress;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ loading }) => {
  return (
    <div
      data-testid="loading-overlay"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1014] transition-opacity duration-500 ${
        loading.done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-md px-8">
        <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#9aa6b0]">
          Highline Valley · Survival Engine
        </div>
        <h1 className="mb-6 font-display text-4xl font-bold tracking-wide text-[#ebe4d4]">
          HIGHLINE
        </h1>

        <div className="mb-2 flex items-baseline justify-between gap-4 font-mono text-[11px]">
          <span className="font-bold uppercase tracking-wider text-[#e3b469]">{loading.stage}</span>
          <span className="tabular-nums text-[#cfd6dc]">{Math.round(loading.progress)}%</span>
        </div>

        <div className="h-2 w-full overflow-hidden border border-[#3a434b] bg-[#161c22]">
          <div
            className="h-full bg-[#d4a259] transition-[width] duration-150 ease-out"
            style={{ width: `${Math.max(2, Math.min(100, loading.progress))}%` }}
          />
        </div>

        <div className="mt-2 font-mono text-[10px] text-[#7c8894]">{loading.detail}</div>
      </div>
    </div>
  );
};

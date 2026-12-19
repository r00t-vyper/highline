import React from 'react';
import type { PerfStats } from '../sim/uiTypes';

interface PerfOverlayProps {
  stats: PerfStats | null;
}

export const PerfOverlay: React.FC<PerfOverlayProps> = ({ stats }) => {
  if (!stats || stats.fps < 0) return null;

  const fpsColor =
    stats.fps >= 55 ? 'text-[#89d67f]' : stats.fps >= 30 ? 'text-[#e3b469]' : 'text-[#e57368]';

  return (
    <div
      data-testid="perf-overlay"
      className="pointer-events-none fixed top-24 left-3 z-40 border border-[#3a434b] bg-[#0b1014]/88 px-3 py-2 font-mono text-[10px] leading-relaxed text-[#cfd6dc]"
    >
      <div className="mb-1 flex items-center justify-between gap-6 border-b border-[#2b343c] pb-0.5 text-[9px] font-bold uppercase tracking-widest text-[#8d98a1]">
        <span>Perf [F3]</span>
        <span className="text-[#d4a259]">{stats.preset.toUpperCase()}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 tabular-nums">
        <span className="text-[#8d98a1]">FPS</span>
        <span className={`text-right font-bold ${fpsColor}`}>{stats.fps}</span>
        <span className="text-[#8d98a1]">Frame</span>
        <span className="text-right">{stats.frameMs.toFixed(1)} ms</span>
        <span className="text-[#8d98a1]">Draws</span>
        <span className="text-right">{stats.drawCalls}</span>
        <span className="text-[#8d98a1]">Tris</span>
        <span className="text-right">{(stats.triangles / 1000).toFixed(1)}k</span>
        <span className="text-[#8d98a1]">Rebuilds</span>
        <span className="text-right">{stats.chunkRebuilds}/f</span>
        <span className="text-[#8d98a1]">Chunks</span>
        <span className="text-right">
          {stats.loadedChunks} ({stats.dirtyChunks} dirty)
        </span>
        <span className="text-[#8d98a1]">Lights</span>
        <span className="text-right">{stats.activeLights}</span>
        {typeof stats.pingMs === 'number' && stats.pingMs >= 0 && (
          <>
            <span className="text-[#8d98a1]">Ping</span>
            <span
              className={`text-right font-bold ${
                stats.pingMs < 70
                  ? 'text-[#89d67f]'
                  : stats.pingMs < 150
                    ? 'text-[#e3b469]'
                    : 'text-[#e57368]'
              }`}
            >
              {stats.pingMs} ms
            </span>
          </>
        )}
      </div>
    </div>
  );
};

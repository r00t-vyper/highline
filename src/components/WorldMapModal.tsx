import React, { useMemo } from 'react';
import { Compass, MapPin, Navigation, X, Trash2 } from 'lucide-react';
import { WorldMapSnapshot } from '../sim/uiTypes';

interface WorldMapModalProps {
  map: WorldMapSnapshot;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onClearWaypoint: () => void;
  onFastTravel: (poiId: string) => void;
  onClose: () => void;
}

const MAP_WORLD_HALF_SPAN = 220; // +/- 220m centered on player/origin window
const SVG_SIZE = 540;

const POI_COLORS: Record<string, string> = {
  crash: '#e06d44',
  town: '#e6b85c',
  watchtower: '#8cc2d4',
  weed_farm: '#79b864',
  vault: '#b87ce0',
  ambulance: '#e05858',
  silo: '#c9a679',
  campsite: '#d99852',
  trailer_park: '#a89f8d',
  suburb: '#b5a88f',
  mine: '#7ee072',
  ranch: '#c98e5b',
  farm: '#b8965a',
  checkpoint: '#8c99a6',
};

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  map,
  onSetWaypoint,
  onClearWaypoint,
  onFastTravel,
  onClose,
}) => {
  // Center map around player rounded to 32m steps so panning feels steady
  const centerX = Math.round(map.playerX / 32) * 32;
  const centerZ = Math.round(map.playerZ / 32) * 32;

  const toSvg = (wx: number, wz: number) => ({
    sx: ((wx - (centerX - MAP_WORLD_HALF_SPAN)) / (MAP_WORLD_HALF_SPAN * 2)) * SVG_SIZE,
    sy: ((wz - (centerZ - MAP_WORLD_HALF_SPAN)) / (MAP_WORLD_HALF_SPAN * 2)) * SVG_SIZE,
  });

  const discoveredRects = useMemo(() => {
    const cellMeters = 16;
    const cellPx = (cellMeters / (MAP_WORLD_HALF_SPAN * 2)) * SVG_SIZE;
    const rects: Array<{ key: string; x: number; y: number; size: number }> = [];
    for (const key of map.discoveredCells) {
      const [cxStr, czStr] = key.split(',');
      const wx = Number(cxStr) * cellMeters;
      const wz = Number(czStr) * cellMeters;
      const { sx, sy } = toSvg(wx, wz);
      if (sx + cellPx < 0 || sx > SVG_SIZE || sy + cellPx < 0 || sy > SVG_SIZE) continue;
      rects.push({ key, x: sx, y: sy, size: cellPx + 0.8 });
    }
    return rects;
  }, [map.discoveredCells, centerX, centerZ]);

  const discoveredPois = map.pois.filter((p) => p.discovered);
  const fastTravelTowns = discoveredPois.filter((p) => p.canFastTravel);
  const playerSvg = toSvg(map.playerX, map.playerZ);
  const waypointSvg = map.waypoint ? toSvg(map.waypoint.x, map.waypoint.z) : null;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = centerX - MAP_WORLD_HALF_SPAN + nx * MAP_WORLD_HALF_SPAN * 2;
    const wz = centerZ - MAP_WORLD_HALF_SPAN + ny * MAP_WORLD_HALF_SPAN * 2;
    onSetWaypoint(Math.round(wx), Math.round(wz), `WP (${Math.round(wx)}, ${Math.round(wz)})`);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/84 p-4">
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col border border-[#49535c] bg-[#11161b] text-[#e7e4dc] shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-[#2b333a] bg-[#0c1014] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-[#d4a259]" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-[0.18em] text-[#f1ece2]">
                Highline Valley Survey Map
              </h2>
              <p className="font-mono text-[10px] text-[#8d98a1]">
                Fog-of-War reveals as you explore • Left-click map to place Waypoint • Fast-travel to discovered Towns
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {map.waypoint && (
              <button
                type="button"
                onClick={onClearWaypoint}
                className="flex items-center gap-1 border border-[#6e463a] bg-[#2a1a16] px-2.5 py-1 font-mono text-[10px] uppercase text-[#e8b4a6] hover:bg-[#3a241e]"
              >
                <Trash2 className="h-3 w-3" />
                Clear Waypoint
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1 border border-[#444f58] bg-[#192026] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-[#d5dce2] hover:border-[#d4a259]"
            >
              <X className="h-3.5 w-3.5" />
              Close [M]
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1fr_280px]">
          {/* Interactive Fog-of-War Map Canvas */}
          <div className="flex flex-col items-center justify-center border border-[#2d363e] bg-[#0a0e12] p-2">
            <svg
              viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
              onClick={handleSvgClick}
              className="aspect-square w-full max-w-[540px] cursor-crosshair border border-[#2b333a] bg-[#0e1318]"
            >
              {/* Unexplored fog grid lines */}
              {[1, 2, 3, 4, 5, 6, 7].map((i) => {
                const pos = (i / 8) * SVG_SIZE;
                return (
                  <g key={i}>
                    <line x1={pos} y1={0} x2={pos} y2={SVG_SIZE} stroke="#192128" strokeWidth="1" />
                    <line x1={0} y1={pos} x2={SVG_SIZE} y2={pos} stroke="#192128" strokeWidth="1" />
                  </g>
                );
              })}

              {/* Explored terrain cells */}
              {discoveredRects.map((r) => (
                <rect
                  key={r.key}
                  x={r.x}
                  y={r.y}
                  width={r.size}
                  height={r.size}
                  fill="#29362b"
                  opacity="0.9"
                />
              ))}

              {/* Discovered POIs */}
              {discoveredPois.map((poi) => {
                const { sx, sy } = toSvg(poi.x, poi.z);
                if (sx < 6 || sx > SVG_SIZE - 6 || sy < 6 || sy > SVG_SIZE - 6) return null;
                const col = POI_COLORS[poi.kind] ?? '#d4a259';
                return (
                  <g key={poi.id}>
                    <circle cx={sx} cy={sy} r="5" fill={col} stroke="#0a0d10" strokeWidth="1.5" />
                    <text
                      x={sx + 8}
                      y={sy + 3}
                      fill="#e7e1d5"
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {poi.name}
                    </text>
                  </g>
                );
              })}

              {/* NPCs inside discovered areas */}
              {map.npcs.map((npc) => {
                const { sx, sy } = toSvg(npc.x, npc.z);
                if (sx < 6 || sx > SVG_SIZE - 6 || sy < 6 || sy > SVG_SIZE - 6) return null;
                return (
                  <g key={npc.id}>
                    <rect
                      x={sx - 3}
                      y={sy - 3}
                      width="6"
                      height="6"
                      fill={npc.hasQuest ? '#f0c451' : '#8cb6cf'}
                      stroke="#0b0f12"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}

              {/* Waypoint marker */}
              {waypointSvg && (
                <g>
                  <line
                    x1={playerSvg.sx}
                    y1={playerSvg.sy}
                    x2={waypointSvg.sx}
                    y2={waypointSvg.sy}
                    stroke="#e8b85a"
                    strokeWidth="1.2"
                    strokeDasharray="4 4"
                    opacity="0.7"
                  />
                  <circle
                    cx={waypointSvg.sx}
                    cy={waypointSvg.sy}
                    r="6"
                    fill="none"
                    stroke="#f2c464"
                    strokeWidth="2"
                  />
                  <circle cx={waypointSvg.sx} cy={waypointSvg.sy} r="2.2" fill="#f2c464" />
                </g>
              )}

              {/* Player directional arrow */}
              <g
                transform={`translate(${playerSvg.sx}, ${playerSvg.sy}) rotate(${
                  ((-map.playerYaw * 180) / Math.PI) % 360
                })`}
              >
                <polygon
                  points="0,-9 6,6 0,3 -6,6"
                  fill="#ffffff"
                  stroke="#0b0e11"
                  strokeWidth="1.5"
                />
              </g>

              {/* Cardinal labels */}
              <text x={SVG_SIZE / 2 - 4} y="14" fill="#9ba6b0" fontSize="11" fontFamily="monospace" fontWeight="bold">
                N
              </text>
              <text x={SVG_SIZE / 2 - 4} y={SVG_SIZE - 6} fill="#76818a" fontSize="10" fontFamily="monospace">
                S
              </text>
              <text x="8" y={SVG_SIZE / 2 + 4} fill="#76818a" fontSize="10" fontFamily="monospace">
                W
              </text>
              <text x={SVG_SIZE - 16} y={SVG_SIZE / 2 + 4} fill="#76818a" fontSize="10" fontFamily="monospace">
                E
              </text>
            </svg>
            <div className="mt-2 flex w-full max-w-[540px] items-center justify-between font-mono text-[10px] text-[#8d98a1]">
              <span>
                POS: {Math.round(map.playerX)}E, {Math.round(map.playerZ)}S
              </span>
              <span>EXPLORED CELLS: {map.discoveredCells.length}</span>
            </div>
          </div>

          {/* Right Sidebar: Discovered Landmarks & Fast Travel */}
          <div className="flex flex-col gap-3">
            <div className="border border-[#2c343b] bg-[#0c1014] p-3">
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#e6b85c]">
                <Navigation className="h-3.5 w-3.5" />
                Town Fast Travel
              </div>
              {fastTravelTowns.length === 0 ? (
                <p className="font-mono text-[10px] text-[#7b8690]">
                  Discover a Frontier Town on foot to unlock fast travel between towns.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {fastTravelTowns.map((town) => (
                    <button
                      key={town.id}
                      type="button"
                      onClick={() => onFastTravel(town.id)}
                      className="flex w-full items-center justify-between border border-[#4c5b48] bg-[#1a261b] px-2.5 py-2 text-left font-mono text-[11px] text-[#dff0d9] hover:border-[#d4a259] hover:bg-[#233325]"
                    >
                      <span className="font-bold">{town.name}</span>
                      <span className="text-[9px] uppercase text-[#a8c49f]">Travel</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto border border-[#2c343b] bg-[#0c1014] p-3">
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#cfd6dc]">
                <MapPin className="h-3.5 w-3.5 text-[#8cc2d4]" />
                Discovered Sites ({discoveredPois.length})
              </div>
              <div className="space-y-1.5">
                {discoveredPois.map((poi) => (
                  <button
                    key={poi.id}
                    type="button"
                    onClick={() => onSetWaypoint(Math.round(poi.x), Math.round(poi.z), poi.name)}
                    className="flex w-full items-center justify-between border border-[#242c33] bg-[#13191f] px-2.5 py-1.5 text-left hover:border-[#d4a259]"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#ece7dd]">
                        <span
                          className="inline-block h-2 w-2"
                          style={{ backgroundColor: POI_COLORS[poi.kind] ?? '#d4a259' }}
                        />
                        {poi.name}
                      </div>
                      <div className="font-mono text-[9px] text-[#7e8a94]">{poi.role}</div>
                    </div>
                    <span className="font-mono text-[9px] text-[#96a2ac]">
                      {Math.round(Math.hypot(poi.x - map.playerX, poi.z - map.playerZ))}m
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

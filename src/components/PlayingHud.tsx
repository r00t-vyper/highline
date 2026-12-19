import React from 'react';
import {
  Map,
  BookOpen,
  Backpack,
  Grid2x2,
  Flashlight,
  Maximize2,
  Volume2,
  VolumeX,
  Pause,
  Watch,
  Wind,
  Thermometer,
  Droplets,
  AlertTriangle,
} from 'lucide-react';
import { GameSettings, HudSnapshot } from '../sim/uiTypes';
import { getOverallHealthPercent } from '../sim/character';
import { getItemIconUrl } from '../sim/itemIcons';
import { HANDHELD_LIGHTS } from '../sim/progression';
import { ControllerLegendBar, XboxGlyph } from './XboxGlyph';

interface PlayingHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  muted: boolean;
  tilePreviews: string[];
  onToggleMap: () => void;
  onToggleNotepad: () => void;
  onToggleDrawer: () => void;
  onToggleBlockPicker: () => void;
  onToggleLight: () => void;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectHotbarIndex: (index: number) => void;
  chatOpen?: boolean;
  chatDraft?: string;
  onOpenChat?: () => void;
  onCloseChat?: () => void;
  onChatDraftChange?: (val: string) => void;
  onSubmitChat?: () => void;
}

const COMPASS_LABELS: Array<{ deg: number; label: string }> = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function zoneColor(hpPct: number, bleeding: boolean): string {
  if (bleeding) return '#e04f46';
  if (hpPct < 0.35) return '#d95848';
  if (hpPct < 0.72) return '#d99e48';
  return '#74a86e';
}

export const PlayingHud: React.FC<PlayingHudProps> = React.memo(({
  hud,
  settings,
  muted,
  tilePreviews,
  onToggleMap,
  onToggleNotepad,
  onToggleDrawer,
  onToggleBlockPicker,
  onToggleLight,
  onToggleFullscreen,
  onToggleMute,
  onPause,
  onSelectHotbarIndex,
  chatOpen = false,
  chatDraft = '',
  onOpenChat,
  onCloseChat,
  onChatDraftChange,
  onSubmitChat,
}) => {
  const { bio, equipables, moonPhase, hotbar, activeHotbarIndex } = hud;
  const activeSlot = hotbar[activeHotbarIndex];
  const vitalPct = Math.round(getOverallHealthPercent(bio));
  const staminaPct = Math.round(bio.stamina);
  const showOxygen = hud.isUnderwater || hud.oxygenPct < 99;
  const lightDef = HANDHELD_LIGHTS[equipables.activeLight];

  // Compact sliding window of hotbar slots centered on activeHotbarIndex
  const visibleCount = Math.min(hotbar.length, 7);
  const half = Math.floor(visibleCount / 2);
  const startIdx = Math.max(0, Math.min(hotbar.length - visibleCount, activeHotbarIndex - half));
  const visibleHotbar = hotbar.slice(startIdx, startIdx + visibleCount);

  // Compass bearing math
  const degDiff = (targetDeg: number) => {
    let d = ((targetDeg - hud.compassDeg + 540) % 360) - 180;
    return d;
  };

  const z = bio.zones;
  const hudScale = Math.max(0.8, Math.min(1.25, settings.hudScale ?? 1));
  const hudOpacity = Math.max(0.35, Math.min(1, settings.hudOpacity ?? 0.92));
  const anyZoneDamaged = Object.values(z).some((zn) => zn.hp < 98 || zn.bleeding > 0 || zn.fractured);
  const vitalsCalm =
    Boolean(settings.autoHideVitals) &&
    vitalPct >= 99 &&
    staminaPct >= 96 &&
    !showOxygen &&
    !anyZoneDamaged &&
    hud.damageFlashTimer <= 0.01 &&
    !hud.psilocybinActive &&
    bio.radiationMsv < 1 &&
    !hud.isSprinting &&
    !hud.onBicycle;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none overflow-hidden text-[#efeae0]">
      {hud.hudMinimalF1 && (
        <div className="fixed bottom-3 right-3 border border-[#3a434b]/75 bg-[#0e1318]/80 px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider text-[#9aa6b0]">
          [F1] Restore HUD
        </div>
      )}
      {/* Subtle Normal Depth-of-Field peripheral focus framing (zero backdrop-blur) */}
      {settings.normalDofEnabled && !hud.psilocybinActive && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 62%, rgba(8,11,14,0.22) 88%, rgba(6,8,10,0.44) 100%)',
          }}
        />
      )}

      {/* Psilocybin Pushed DOF & Subtle Warm-Violet Peripheral Focus Ring */}
      {hud.psilocybinActive && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 44%, rgba(62,28,96,0.16) 76%, rgba(16,10,28,0.52) 100%)',
          }}
        />
      )}

      {/* Damage Flash Vignette */}
      {hud.damageFlashTimer > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background: `radial-gradient(circle at center, rgba(0,0,0,0) 48%, rgba(175,32,26,${Math.min(
              0.55,
              hud.damageFlashTimer * 0.7,
            )}) 100%)`,
          }}
        />
      )}

      {/* TOP-LEFT: Biome, Watch-Gated Clock & Moon Phase, Environment */}
      {!hud.hudMinimalF1 && (
      <div
        className="fixed left-3.5 top-3 flex max-w-[calc(50vw-165px)] flex-col gap-1.5"
        style={{
          opacity: hudOpacity,
          transform: `scale(${hudScale})`,
          transformOrigin: 'top left',
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5 border border-[#3a434b]/85 bg-[#0e1318]/86 px-3 py-1.5 font-mono text-[11px]">
          <span className="truncate font-bold uppercase tracking-wider text-[#e5b567]">
            {hud.biomeLabel}
          </span>
          <span className="text-[#4a545d]">|</span>
          {equipables.watchEquipped ? (
            <span className="flex shrink-0 items-center gap-1.5 text-[#edf2f5]">
              <Watch className="h-3.5 w-3.5 text-[#d4a259]" />
              <span>
                DAY {hud.dayCount} · {hud.timeOfDayStr}
              </span>
              <span
                className={`border px-1 text-[9px] font-bold uppercase ${
                  moonPhase.isFullMoon
                    ? 'border-[#e08c5c] bg-[#361d14] text-[#ffd4a6]'
                    : 'border-[#3a454f] bg-[#161e26] text-[#a9bac7]'
                }`}
              >
                {moonPhase.name}
              </span>
            </span>
          ) : (
            <span className="flex shrink-0 items-center gap-1 text-[#8d99a3]" title="Find a Field Wristwatch to unlock Frontier Time & Moon Phase">
              <Watch className="h-3 w-3 opacity-60" />
              NO WATCH
            </span>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-2.5 border border-[#2c343b]/80 bg-[#0d1116]/78 px-3 py-1 font-mono text-[10px] text-[#b4bfc7]">
          <span className="flex shrink-0 items-center gap-1">
            <Thermometer className="h-3 w-3 text-[#7fb2cf]" />
            {hud.ambientTempC.toFixed(0)}°C
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <Wind className="h-3 w-3 text-[#9eb5a8]" />
            {hud.windSpeedMs.toFixed(0)} m/s · {hud.weatherLabel}
          </span>
          {hud.nearestPoi && (
            <span className="truncate text-[#d4a259]">{hud.nearestPoi}</span>
          )}
          <span className="ml-auto shrink-0 uppercase text-[#88949e]">{hud.difficulty}</span>
        </div>

        {hud.mpConnected && (
          <div className="flex items-center gap-2 border border-[#3a4d3c]/85 bg-[#101812]/84 px-3 py-1 font-mono text-[10px] text-[#cfe3cd]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#7ed175]" />
            <span className="font-bold uppercase tracking-wider">CO-OP {hud.mpPlayerCount ?? 1}P</span>
            <span className="text-[#4c614d]">|</span>
            <span className="tabular-nums text-[#e3b469]">{hud.mpPingMs ?? 0}ms</span>
            {hud.mpSleepStatus && hud.mpSleepStatus.sleeping > 0 && (
              <>
                <span className="text-[#4c614d]">|</span>
                <span className="font-bold text-[#f3d492]">
                  {hud.mpSleepStatus.sleeping}/{hud.mpSleepStatus.total} players sleeping
                </span>
              </>
            )}
          </div>
        )}
      </div>
      )}

      {/* TOP-CENTER: Compass Ribbon + Waypoint & Teammate Pips + Raider Detection Meter */}
      {!hud.hudMinimalF1 && (
      <div
        className="fixed left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-1.5"
        style={{
          opacity: hudOpacity,
          transform: `translateX(-50%) scale(${hudScale})`,
          transformOrigin: 'top center',
        }}
      >
        <div className="relative h-7 w-72 overflow-hidden border border-[#3a434b]/80 bg-[#0e1318]/84">
          {/* Center tick */}
          <div className="absolute left-1/2 top-0 h-2 w-[2px] -translate-x-1/2 bg-[#e2b368]" />

          {COMPASS_LABELS.map((c) => {
            const d = degDiff(c.deg);
            if (Math.abs(d) > 78) return null;
            const leftPct = 50 + (d / 75) * 48;
            return (
              <span
                key={c.label}
                className={`absolute top-1.5 -translate-x-1/2 font-mono text-[10px] font-bold ${
                  c.label === 'N' ? 'text-[#e87c5d]' : 'text-[#c2ccd4]'
                }`}
                style={{ left: `${leftPct}%` }}
              >
                {c.label}
              </span>
            );
          })}

          {hud.compassTeammates?.map((tm) => {
            const d = degDiff(tm.bearingDeg);
            const clamped = Math.max(-72, Math.min(72, d));
            const leftPct = 50 + (clamped / 75) * 48;
            return (
              <span
                key={tm.id}
                title={`${tm.name} (${tm.distM}m)`}
                className="absolute bottom-0.5 -translate-x-1/2 font-mono text-[8px] font-bold"
                style={{ left: `${leftPct}%`, color: tm.colorCss }}
              >
                ● {tm.distM}m
              </span>
            );
          })}

          {hud.waypointBearingDeg !== null && (
            (() => {
              const d = degDiff(hud.waypointBearingDeg);
              const clamped = Math.max(-72, Math.min(72, d));
              const leftPct = 50 + (clamped / 75) * 48;
              return (
                <div
                  className="absolute bottom-0.5 -translate-x-1/2 font-mono text-[9px] font-black text-[#f5c767]"
                  style={{ left: `${leftPct}%` }}
                >
                  ◆ {hud.waypointDistM}m
                </div>
              );
            })()
          )}
        </div>

        {/* Raider Stealth Detection Meter */}
        {hud.raiderDetection > 0.04 && (
          <div className="flex w-64 items-center gap-2 border border-[#a85546] bg-[#1e100e]/92 px-2.5 py-1">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#f0836c]" />
            <div className="flex-1">
              <div className="mb-0.5 flex justify-between font-mono text-[9px] font-bold uppercase tracking-wider text-[#f2b5a8]">
                <span>{hud.raiderAlerted ? 'RAIDER HOSTILE' : 'RAIDER SPOTTING'}</span>
                <span>{Math.round(hud.raiderDetection * 100)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden bg-[#361c19]">
                <div
                  className="h-full origin-left bg-[#e85f48] transition-transform"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.raiderDetection))})` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Active Banner Notification */}
        {hud.activeBanner && (
          <div className="max-w-md border border-[#d4a259]/80 bg-[#18140e]/92 px-3 py-1 text-center font-mono text-[10px] font-semibold tracking-wider text-[#f5e3be]">
            {hud.activeBanner}
          </div>
        )}
      </div>
      )}

      {/* TOP-RIGHT: Compact Icon Action Bar */}
      {!hud.hudMinimalF1 && (
      <div
        className="pointer-events-auto fixed right-3.5 top-3 flex items-center gap-1.5"
        style={{
          opacity: hudOpacity,
          transform: `scale(${hudScale})`,
          transformOrigin: 'top right',
        }}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMap();
          }}
          title="Frontier Map [M]"
          aria-label="Frontier Map"
          className="flex items-center gap-1 border border-[#3a434b] bg-[#0e1318]/88 px-2 py-1.5 font-mono text-[10px] text-[#dbe2e8] hover:border-[#d4a259] cursor-pointer"
        >
          <Map className="h-3.5 w-3.5 text-[#d4a259]" />
          <span className="hidden sm:inline">M</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleNotepad();
          }}
          title="Quest & Plant Notepad [J]"
          aria-label="Quest and Plant Notepad"
          className="flex items-center gap-1 border border-[#3a434b] bg-[#0e1318]/88 px-2 py-1.5 font-mono text-[10px] text-[#dbe2e8] hover:border-[#d4a259] cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#c7b385]" />
          <span className="hidden sm:inline">J</span>
          {hud.activeQuestsCount > 0 && (
            <span className="bg-[#c98b3e] px-1 text-[9px] font-bold text-[#101417]">
              {hud.activeQuestsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDrawer();
          }}
          title="Equipment, Armor & Backpack [Tab / I]"
          aria-label="Equipment and Backpack"
          className="flex items-center gap-1 border border-[#3a434b] bg-[#0e1318]/88 px-2 py-1.5 font-mono text-[10px] text-[#dbe2e8] hover:border-[#d4a259] cursor-pointer"
        >
          <Backpack className="h-3.5 w-3.5 text-[#8bb883]" />
          <span className="hidden sm:inline">TAB</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleBlockPicker();
          }}
          title="Block Palette [B]"
          aria-label="Block Palette"
          className="flex items-center gap-1 border border-[#3a434b] bg-[#0e1318]/88 px-2 py-1.5 font-mono text-[10px] text-[#dbe2e8] hover:border-[#d4a259] cursor-pointer"
        >
          <Grid2x2 className="h-3.5 w-3.5 text-[#9eb5c4]" />
          <span className="hidden sm:inline">B</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleLight();
          }}
          title="Cycle / Toggle Handheld Light [L]"
          aria-label="Toggle Handheld Light"
          className={`flex items-center gap-1 border px-2 py-1.5 font-mono text-[10px] cursor-pointer ${
            equipables.lightOn
              ? 'border-[#e3b568] bg-[#2c2214]/92 text-[#fae4b4]'
              : 'border-[#3a434b] bg-[#0e1318]/88 text-[#9da8b1] hover:border-[#d4a259]'
          }`}
        >
          <Flashlight className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">L</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleFullscreen();
          }}
          title="Toggle Fullscreen [F11]"
          aria-label="Toggle Fullscreen"
          className={`border p-1.5 cursor-pointer ${
            hud.isFullscreen
              ? 'border-[#d4a259] bg-[#2a2216] text-[#f2d89e]'
              : 'border-[#3a434b] bg-[#0e1318]/88 text-[#cdd5dc] hover:border-[#d4a259]'
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          title="Mute / Unmute Audio"
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          className="border border-[#3a434b] bg-[#0e1318]/88 p-1.5 text-[#cdd5dc] hover:border-[#d4a259] cursor-pointer"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-[#d97066]" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          title="Pause & Settings [Esc]"
          aria-label="Pause Expedition"
          className="border border-[#3a434b] bg-[#0e1318]/88 p-1.5 text-[#cdd5dc] hover:border-[#d4a259] cursor-pointer"
        >
          <Pause className="h-3.5 w-3.5" />
        </button>
      </div>
      )}

      {/* CENTER: Far Cry-style Directional Raider Detection Arcs */}
      {hud.detectionArcs && hud.detectionArcs.length > 0 && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
          <svg width="256" height="256" viewBox="-128 -128 256 256" className="h-full w-full overflow-visible">
            {hud.detectionArcs.map((arc) => {
              const alpha = Math.max(0.2, Math.min(1, arc.intensity));
              const fillLen = 28 + arc.intensity * 48;
              const strokeCol = arc.alerted ? '#f04b3c' : '#f2c15e';
              const deg = (arc.bearingRad * 180) / Math.PI;
              return (
                <g key={arc.id} transform={`rotate(${deg})`}>
                  <path
                    d={`M ${-fillLen * 0.5} ${-92} A 92 92 0 0 1 ${fillLen * 0.5} ${-92}`}
                    fill="none"
                    stroke="rgba(14,18,22,0.55)"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${-fillLen * 0.5} ${-92} A 92 92 0 0 1 ${fillLen * 0.5} ${-92}`}
                    fill="none"
                    stroke={strokeCol}
                    strokeOpacity={alpha}
                    strokeWidth={arc.alerted ? 5 : 4}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* CENTER: Subtle Directional Incoming Attack Arrows (hit = red-amber, bullet whiz near-miss = pale amber) */}
      {hud.attackIndicators && hud.attackIndicators.length > 0 && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2">
          <svg width="224" height="224" viewBox="-112 -112 224 224" className="h-full w-full overflow-visible">
            {hud.attackIndicators.map((ind) => {
              const strokeCol = ind.isNearMiss ? '#e8d49c' : '#e05344';
              return (
                <g key={ind.id} transform={`rotate(${ind.bearingDeg})`} opacity={ind.alpha}>
                  <path
                    d="M -7 -70 L 0 -80 L 7 -70"
                    fill="none"
                    stroke="rgba(10,12,15,0.45)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M -7 -70 L 0 -80 L 7 -70"
                    fill="none"
                    stroke={strokeCol}
                    strokeWidth={ind.isNearMiss ? 1.8 : 2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* CENTER: Dynamic Crosshair (fades out on ALL aiming: iron sights & optics) */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {!hud.isAiming && (
          <div className="relative h-0 w-0">
            {/* Center dot */}
            <div className="absolute -left-[1.5px] -top-[1.5px] h-[3px] w-[3px] bg-[#f5f1e8]/95 shadow-[0_0_2px_#000]" />
            {/* Dynamic 4-prong crosshair expanding with post-sprint bloom */}
            <div
              className="absolute -left-[1px] h-2 w-[2px] bg-[#f5f1e8]/90 shadow-[0_0_2px_#000]"
              style={{ top: -(hud.accuracyBloomPx + 10) }}
            />
            <div
              className="absolute -left-[1px] h-2 w-[2px] bg-[#f5f1e8]/90 shadow-[0_0_2px_#000]"
              style={{ top: hud.accuracyBloomPx + 2 }}
            />
            <div
              className="absolute -top-[1px] h-[2px] w-2 bg-[#f5f1e8]/90 shadow-[0_0_2px_#000]"
              style={{ left: -(hud.accuracyBloomPx + 10) }}
            />
            <div
              className="absolute -top-[1px] h-[2px] w-2 bg-[#f5f1e8]/90 shadow-[0_0_2px_#000]"
              style={{ left: hud.accuracyBloomPx + 2 }}
            />
          </div>
        )}

        {/* Hitmarker */}
        {hud.hitMarkerTimer > 0.01 && (
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <line x1="5" y1="5" x2="10" y2="10" stroke="#f05a46" strokeWidth="2.2" />
            <line x1="23" y1="5" x2="18" y2="10" stroke="#f05a46" strokeWidth="2.2" />
            <line x1="5" y1="23" x2="10" y2="18" stroke="#f05a46" strokeWidth="2.2" />
            <line x1="23" y1="23" x2="18" y2="18" stroke="#f05a46" strokeWidth="2.2" />
          </svg>
        )}

        {/* Timed Container / Vehicle Search Wait Bar (positioned well above crosshair to stay clear of [F] prompt) */}
        {hud.searchLabel && (hud.searchProgress ?? 0) > 0.005 && (
          <div className="pointer-events-none absolute -top-24 left-1/2 w-56 -translate-x-1/2 border border-[#d4a259]/90 bg-[#0e1217]/95 px-2.5 py-1.5 shadow-lg">
            <div className="mb-1 flex justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-[#f3dfb6]">
              <span className="truncate">SEARCHING {hud.searchLabel}</span>
              <span>{Math.round((hud.searchProgress ?? 0) * 100)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden bg-[#242c33]">
              <div
                className="h-full origin-left bg-[#e3b25d] transition-transform duration-75"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.searchProgress ?? 0))})` }}
              />
            </div>
            <div className="mt-1 text-center font-mono text-[8px] uppercase tracking-widest text-[#9aa6b0]">
              HOLD POSITION · [ESC] CANCEL
            </div>
          </div>
        )}

        {/* Progressive Block Mining Bar */}
        {hud.miningProgress > 0.01 && !(hud.searchLabel && (hud.searchProgress ?? 0) > 0.005) && (
          <div className="pointer-events-none absolute -top-14 left-1/2 w-40 -translate-x-1/2 border border-[#3d464f] bg-[#0e1318]/92 px-2 py-1">
            <div className="mb-0.5 flex justify-between font-mono text-[9px] text-[#dce2e7]">
              <span className="truncate">{hud.miningBlockName ?? 'Breaking'}</span>
              <span>{Math.round(hud.miningProgress * 100)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden bg-[#242c33]">
              <div
                className="h-full origin-left bg-[#d9a452]"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.miningProgress))})` }}
              />
            </div>
          </div>
        )}

        {/* Bow Draw or Charged Melee Cleave Bar */}
        {(hud.bowDrawPct > 0.02 || hud.chargeCleavePct > 0.05) && hud.miningProgress <= 0.01 && (
          <div className="pointer-events-none absolute left-1/2 top-7 w-32 -translate-x-1/2 border border-[#3d464f] bg-[#0e1318]/88 px-2 py-1">
            <div className="h-1.5 w-full overflow-hidden bg-[#242c33]">
              <div
                className="h-full origin-left bg-[#87c27c]"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, Math.max(hud.bowDrawPct, hud.chargeCleavePct)))})`,
                }}
              />
            </div>
          </div>
        )}

        {/* Reload Bar */}
        {hud.reloadProgress > 0.01 && (
          <div className="absolute left-1/2 top-11 w-32 -translate-x-1/2 border border-[#4a4234] bg-[#14120e]/90 px-2 py-0.5 text-center font-mono text-[9px] text-[#e5be78]">
            RELOADING {Math.round(hud.reloadProgress * 100)}%
          </div>
        )}

        {/* STRICT CROSSHAIR-ONLY [F] INTERACT PROMPT */}
        {hud.interactPrompt && (
          <div className="absolute left-1/2 top-14 -translate-x-1/2 whitespace-nowrap border border-[#d4a259]/80 bg-[#0d1115]/92 px-3 py-1 font-mono text-[11px] font-semibold tracking-wide text-[#f7eedc] shadow-lg">
            {hud.interactPrompt}
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Compact 9-Zone Doll, Vitals, Stamina, Underwater Oxygen & Active Buff Chips */}
      {!hud.hudMinimalF1 && (
      <div
        className="fixed bottom-3.5 left-3.5 flex flex-col gap-1.5 transition-opacity duration-500"
        style={{
          opacity: vitalsCalm ? Math.min(hudOpacity, 0.34) : hudOpacity,
          transform: `scale(${hudScale})`,
          transformOrigin: 'bottom left',
        }}
      >
        {/* Active Status Chips (Light / Psilocybin / CBD / Painkillers / Calm / Ladder) */}
        <div className="flex flex-wrap gap-1">
          {equipables.lightOn && equipables.activeLight !== 'none' && (
            <span className="border border-[#d9a85a]/80 bg-[#241c11]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#fae2b0]">
              {lightDef.name}
            </span>
          )}
          {hud.playMode === 'creative' && (
            <span
              className={`border px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                hud.creativeFlying
                  ? 'border-[#6ec4e8] bg-[#102633]/92 text-[#d4f2ff]'
                  : 'border-[#5a7585] bg-[#131d24]/90 text-[#b4cddb]'
              }`}
            >
              {hud.creativeFlying ? 'CREATIVE NOCLIP FLIGHT [V]' : 'CREATIVE GODMODE · [V] FLY'}
            </span>
          )}
          {hud.onLadder && (
            <span className="border border-[#7aa2bd] bg-[#13202a]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#cde5f5]">
              LADDER [W/S]
            </span>
          )}
          {hud.onBicycle && (
            <span className="border border-[#d4a259] bg-[#241c11]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#f5dcb3]">
              TRAIL BIKE · LOOK L/R · [F] DISMOUNT
            </span>
          )}
          {hud.inCave && (
            <span className="border border-[#6a8194] bg-[#13191f]/90 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#b8cbd9]">
              LIMESTONE CAVE
            </span>
          )}
          {hud.psilocybinActive && (
            <span className="border border-[#a87cd8] bg-[#251733]/92 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#e6d0ff]">
              FOCUS +PERC ({Math.ceil(hud.psilocybinSec)}s)
            </span>
          )}
          {hud.cbdHealSec > 0.5 && (
            <span className="border border-[#6ea86a] bg-[#162617]/92 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#d2f0cf]">
              CBD HEAL ({Math.ceil(hud.cbdHealSec)}s)
            </span>
          )}
          {hud.painkillerSec > 0.5 && (
            <span className="border border-[#d49d56] bg-[#2a1f12]/92 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#f5dcb3]">
              PAINKILLER ({Math.ceil(hud.painkillerSec)}s)
            </span>
          )}
          {hud.hempCalmSec > 0.5 && (
            <span className="border border-[#7da260] bg-[#182414]/92 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#d5ebc4]">
              CALM ({Math.ceil(hud.hempCalmSec)}s)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 border border-[#3a434b]/85 bg-[#0e1318]/88 px-3 py-2">
          {/* 9-Zone Anatomical Silhouette */}
          <svg width="34" height="54" viewBox="0 0 34 54" className="shrink-0">
            <circle cx="17" cy="7" r="5" fill={zoneColor(z.head.hp / 100, z.head.bleeding > 0)} />
            <rect x="12" y="13" width="10" height="11" rx="1" fill={zoneColor(z.thorax.hp / 100, z.thorax.bleeding > 0)} />
            <rect x="13" y="25" width="8" height="8" rx="1" fill={zoneColor(z.abdomen.hp / 100, z.abdomen.bleeding > 0)} />
            <rect x="6" y="14" width="4.5" height="15" rx="1" fill={zoneColor(z.leftArm.hp / 100, z.leftArm.bleeding > 0)} />
            <rect x="23.5" y="14" width="4.5" height="15" rx="1" fill={zoneColor(z.rightArm.hp / 100, z.rightArm.bleeding > 0)} />
            <rect x="11.5" y="34" width="4.5" height="17" rx="1" fill={zoneColor(z.leftLeg.hp / 100, z.leftLeg.bleeding > 0)} />
            <rect x="18" y="34" width="4.5" height="17" rx="1" fill={zoneColor(z.rightLeg.hp / 100, z.rightLeg.bleeding > 0)} />
          </svg>

          <div className="flex w-52 flex-col gap-1 font-mono">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold tabular-nums text-[#f2ede3]">VITAL {vitalPct}%</span>
              <span className="text-[10px] text-[#9aa6b0]">
                END Lv.{hud.skills.endurance.level} · {hud.stealthLabel}
              </span>
            </div>

            {/* Health bar */}
            <div className="h-2 w-full overflow-hidden bg-[#222930]">
              <div
                className={`h-full origin-left ${vitalPct < 35 ? 'bg-[#d95044]' : 'bg-[#6ba864]'}`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, vitalPct / 100))})` }}
              />
            </div>

            {/* Stamina bar */}
            <div className="flex items-center gap-1.5">
              <span className="w-7 text-[9px] text-[#95a2ac]">STM</span>
              <div className="h-1.5 flex-1 overflow-hidden bg-[#222930]">
                <div
                  className="h-full origin-left bg-[#d4a259]"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, staminaPct / 100))})` }}
                />
              </div>
            </div>

            {/* Underwater Oxygen Bar */}
            {showOxygen && (
              <div className="flex items-center gap-1.5">
                <Droplets className="h-3 w-3 text-[#5cb8e6]" />
                <div className="h-1.5 flex-1 overflow-hidden bg-[#162733]">
                  <div
                    className={`h-full origin-left ${hud.oxygenPct < 25 ? 'bg-[#e3564b]' : 'bg-[#54b4e3]'}`}
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.oxygenPct / 100))})` }}
                  />
                </div>
                <span className="text-[9px] text-[#8fd3f5]">{Math.round(hud.oxygenPct)}%</span>
              </div>
            )}

            {/* Compact Nutrition / Temp / Rad */}
            <div className="flex items-center justify-between text-[9px] text-[#9ba7b0]">
              <span>H2O {Math.round(bio.hydration)}%</span>
              <span>{bio.coreTempC.toFixed(1)}°C</span>
              <span className={bio.radiationMsv > 4 ? 'font-bold text-[#89e66c]' : ''}>
                RAD {bio.radiationMsv.toFixed(0)}mSv
              </span>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* BOTTOM-RIGHT: Active Equipment Card + Smooth Mouse-Wheel Sliding Hotbar Strip */}
      {!hud.hudMinimalF1 && (
      <div
        className="pointer-events-auto fixed bottom-3.5 right-3.5 flex flex-col items-end gap-1.5"
        style={{
          opacity: hudOpacity,
          transform: `scale(${hudScale})`,
          transformOrigin: 'bottom right',
        }}
      >
        {/* Active Weapon / Tool / Block Detail */}
        <div className="flex items-center gap-3 border border-[#3a434b]/85 bg-[#0e1318]/90 px-3.5 py-2 font-mono">
          <div className="text-right">
            <div className="text-xs font-bold uppercase tracking-wider text-[#f3eee4]">
              {activeSlot?.label ?? hud.weaponName}
            </div>
            <div className="text-[10px] text-[#9ba7b0]">
              {activeSlot?.kind === 'weapon'
                ? hud.weaponCode === 'wpn_hunting_bow'
                  ? `DRAW BOW [LMB] · ARROWS ${hud.ammoReserve}`
                  : `MAG ${hud.ammoInMag}/${hud.magCapacity} · RES ${hud.ammoReserve} · [R]`
                : activeSlot?.kind === 'block'
                  ? `STOCK ×${activeSlot.count ?? 0} · [RMB] PLACE · [B] PALETTE`
                  : activeSlot?.kind === 'empty_hand'
                    ? 'BARE HANDS · FAST SPRINT · [F] INTERACT'
                    : 'MELEE / TOOL · HOLD [LMB] CLEAVE OR MINE'}
            </div>
          </div>
          {activeSlot?.kind === 'weapon' && (
            <div className="border-l border-[#2c343b] pl-3 text-right">
              <div className="text-xl font-black leading-none text-[#e6b868]">
                {hud.weaponCode === 'wpn_hunting_bow' ? hud.ammoReserve : hud.ammoInMag}
              </div>
              <div className="text-[9px] text-[#8d98a1]">
                /{hud.weaponCode === 'wpn_hunting_bow' ? 'ARW' : hud.ammoReserve}
              </div>
            </div>
          )}
        </div>

        {/* Smooth Sliding Weapon/Tool/Block Wheel Strip */}
        <div className="flex items-center gap-1 border border-[#323b43]/85 bg-[#0c1014]/88 p-1">
          {visibleHotbar.map((slot, i) => {
            const realIndex = startIdx + i;
            const isActive = realIndex === activeHotbarIndex;
            const blockImg =
              slot.kind === 'block' && typeof slot.wytexTileId === 'number'
                ? tilePreviews[slot.wytexTileId]
                : undefined;

            const hasDur =
              typeof slot.durability === 'number' &&
              typeof slot.maxDurability === 'number' &&
              slot.maxDurability > 0;
            const durRatio = hasDur ? Math.max(0, Math.min(1, slot.durability! / slot.maxDurability!)) : 1;

            return (
              <button
                key={slot.id}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectHotbarIndex(realIndex);
                }}
                title={`${slot.label} (Mouse Wheel or ${realIndex + 1})`}
                className={`relative flex h-12 w-12 flex-col items-center justify-center border transition-transform duration-150 cursor-pointer ${
                  isActive
                    ? 'scale-105 border-[#e6b767] bg-[#2a2216] text-[#fff6e5]'
                    : 'border-[#272f36] bg-[#13181d] text-[#9aa5ae] opacity-80 hover:opacity-100'
                }`}
              >
                <span className="absolute left-1 top-0.5 font-mono text-[8px] text-[#7a8690]">
                  {realIndex + 1}
                </span>
                {blockImg ? (
                  <img
                    src={blockImg}
                    alt={slot.label}
                    className="h-6 w-6 border border-[#2c343b] object-cover"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <img
                    src={getItemIconUrl(slot)}
                    alt={slot.label}
                    className="h-7 w-7 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                )}
                {typeof slot.count === 'number' && slot.kind === 'block' && (
                  <span className="absolute bottom-0.5 right-1 font-mono text-[8px] font-bold text-[#e6b767]">
                    {slot.count}
                  </span>
                )}
                {hasDur && (
                  <span className="absolute bottom-0.5 left-1 right-1 h-[2px] overflow-hidden bg-[#1a2026]">
                    <span
                      className={`block h-full origin-left ${durRatio < 0.25 ? 'bg-[#e05248]' : 'bg-[#73b06b]'}`}
                      style={{ transform: `scaleX(${durRatio})` }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Directional Raider Chatter Subtitles */}
      {!hud.hudMinimalF1 && hud.chatterLines && hud.chatterLines.length > 0 && (
        <div className="fixed bottom-32 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1">
          {hud.chatterLines.slice(0, 2).map((line) => {
            const dir = line.bearingDeg < -30 ? '← ' : line.bearingDeg > 30 ? ' →' : '';
            return (
              <div
                key={line.id}
                className="border border-[#8c5244]/80 bg-[#17110f]/90 px-3 py-1 font-mono text-[11px] text-[#f5d5c6]"
                style={{ opacity: Math.max(0.15, Math.min(1, line.alpha)) }}
              >
                <span className="font-bold uppercase text-[#e87f64]">{line.speaker}:</span>{' '}
                “{line.text}” <span className="text-[9px] text-[#b8978a]">({Math.round(line.distanceM)}m{dir})</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Left-Side Chat Box (supports Singleplayer + Multiplayer typing & World Messages toggle) */}
      {!hud.hudMinimalF1 && (() => {
        const showWorld = settings.showWorldMessages !== false;
        const entries = (hud.chatLog ?? []).filter((e) => e.kind === 'chat' || showWorld).slice(-6);
        const showPanel = chatOpen || entries.length > 0;
        if (!showPanel && !onOpenChat) return null;
        return (
          <div
            className="fixed bottom-[126px] left-3.5 flex w-80 max-w-[42vw] flex-col gap-1"
            style={{ opacity: chatOpen ? 1 : hudOpacity * 0.92 }}
          >
            {entries.length > 0 && (
              <div className="flex flex-col gap-0.5 border border-[#2d363e]/75 bg-[#0c1116]/72 px-2 py-1.5 font-mono text-[10px] leading-snug">
                {entries.map((entry) => (
                  <div key={entry.id} className="break-words">
                    {entry.kind === 'chat' ? (
                      <>
                        <span className="font-bold text-[#e5b567]">{entry.sender ?? 'You'}:</span>{' '}
                        <span className="text-[#f3efe6]">{entry.text}</span>
                      </>
                    ) : (
                      <span className="text-[#b8c1c8]">{entry.text}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {chatOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSubmitChat?.();
                }}
                className="pointer-events-auto flex items-center gap-1 border border-[#d4a259]/85 bg-[#0c1116]/94 px-2 py-1"
              >
                <input
                  type="text"
                  autoFocus
                  maxLength={140}
                  value={chatDraft}
                  placeholder={hud.mpConnected ? 'Message co-op chat…' : 'Type local chat…'}
                  onChange={(e) => onChatDraftChange?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      onCloseChat?.();
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-[#f3efe6] outline-none placeholder:text-[#6f7b85]"
                />
                <button
                  type="submit"
                  className="border border-[#8c6b35] bg-[#2a2114] px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-[#f3dca8] hover:border-[#d4a259] cursor-pointer"
                >
                  Send
                </button>
              </form>
            )}
            {!chatOpen && onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                className="pointer-events-auto self-start border border-[#2c353d]/70 bg-[#0d1217]/60 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#8f9ca6] hover:border-[#6e7b86] hover:text-[#dce4ea] cursor-pointer"
              >
                [T] Chat
              </button>
            )}
          </div>
        );
      })()}

      {/* Minimal Tactical Lean Indicator */}
      {!hud.hudMinimalF1 && hud.leanSide !== undefined && hud.leanSide !== 0 && (
        <div className="fixed left-1/2 top-[56%] -translate-x-1/2 border border-[#d4a259]/75 bg-[#0d1217]/75 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-[#f3dca8]">
          {hud.leanSide < 0 ? '◄ LEAN L' : 'LEAN R ►'}
        </div>
      )}

      {/* Controller-Only Subtle Bottom Action Legend Bar */}
      {!hud.hudMinimalF1 && hud.activeInputMode === 'controller' && (
        <div className="fixed bottom-1 left-1/2 -translate-x-1/2">
          <ControllerLegendBar
            items={[
              { glyph: 'LS', label: 'Move' },
              { glyph: 'A', label: 'Jump' },
              { glyph: 'X', label: 'Interact/Reload' },
              { glyph: 'Y', label: 'Inventory' },
              { glyph: 'LT', label: hud.isAiming ? 'ADS' : 'Aim/Place' },
              { glyph: 'RT', label: 'Fire/Mine' },
              { glyph: 'LB', label: 'Slot' },
              { glyph: 'RB', label: 'Slot' },
              ...(hud.isAiming
                ? [
                    { glyph: 'L3' as const, label: 'Lean L' },
                    { glyph: 'R3' as const, label: 'Lean R' },
                  ]
                : []),
              { glyph: 'START', label: 'Pause' },
            ]}
          />
        </div>
      )}

      {/* Active Controller Badge Top-Center Helper */}
      {!hud.hudMinimalF1 && hud.activeInputMode === 'controller' && (
        <div className="fixed right-3.5 bottom-[112px] flex items-center gap-1 border border-[#3a434b]/75 bg-[#0e1318]/80 px-2 py-0.5 font-mono text-[9px] text-[#9eb1bf]">
          <XboxGlyph glyph="DPAD_LEFT" size={12} /> Craft
          <span className="text-[#4a545d]">|</span>
          <XboxGlyph glyph="DPAD_RIGHT" size={12} /> Map
          <span className="text-[#4a545d]">|</span>
          <XboxGlyph glyph="DPAD_UP" size={12} /> Light
        </div>
      )}

      {/* Bed Sleep Fade-to-Black Overlay */}
      {hud.sleepFadeAlpha !== undefined && hud.sleepFadeAlpha > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#06080b]"
          style={{ opacity: Math.max(0, Math.min(1, hud.sleepFadeAlpha)) }}
        >
          <span className="font-mono text-sm uppercase tracking-[0.35em] text-[#e6d7bd]">
            RESTING UNTIL MORNING…
          </span>
        </div>
      )}
    </div>
  );
});

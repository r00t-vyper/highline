import React, { useEffect, useState } from 'react';
import {
  Play,
  Users,
  Settings,
  Power,
  ChevronLeft,
  Trash2,
  Maximize2,
  Volume2,
  Eye,
  Shield,
  Compass,
  CloudSun,
  User,
  Globe,
  Server,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  AlertCircle,
} from 'lucide-react';
import { BIOME_LABELS, BiomeId, WeatherPreset } from '../sim/worldGen';
import { SavedCharacterProfile, SavedWorldSlot } from '../sim/saves';
import { DifficultyMode, GameSettings, PlayMode } from '../sim/uiTypes';
import { PLAYER_OUTFIT_COLORS } from '../sim/netProtocol';
import {
  loadMpProfile,
  pushRecentAddress,
  saveMpProfile,
  type MpConnectionStatus,
} from '../engine/mpClient';

export interface MultiplayerConnectRequest {
  address: string;
  playerName: string;
  outfitHex: number;
  playMode: PlayMode;
  joinLabel?: string;
}

export interface StartDeploymentConfig {
  playMode: PlayMode;
  difficulty: DifficultyMode;
  weatherPreset: WeatherPreset;
  startingBiome: BiomeId;
  characterProfileId: string | null; // null = New Crash Survivor
  worldSlotId: string | null; // null = New Valley
  characterName: string;
  worldName: string;
  outfitHex?: number;
}

interface TitleScreenProps {
  settings: GameSettings;
  savedCharacters: SavedCharacterProfile[];
  savedWorlds: SavedWorldSlot[];
  mpStatus: MpConnectionStatus;
  mpStatusDetail: string;
  mpJoinAddress: string;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
  onDeleteCharacter: (id: string) => void;
  onDeleteWorld: (id: string) => void;
  onStartGame: (config: StartDeploymentConfig) => void;
  onConnectMultiplayer: (req: MultiplayerConnectRequest) => void;
  onCancelMultiplayer: () => void;
}

type MenuView = 'main' | 'singleplayer' | 'multiplayer' | 'settings' | 'quit';

const CLIMATE_OPTIONS: Array<{ value: WeatherPreset; label: string }> = [
  { value: 'clear', label: 'Clear Afternoon — Warm Valley Sun (14:30)' },
  { value: 'dawn', label: 'Alpine Dawn — Cold Morning Mist' },
  { value: 'noon', label: 'High Noon — Bright Mountain Sun' },
  { value: 'fog', label: 'Valley Fog — Heavy Timber Haze' },
  { value: 'chinook', label: 'Chinook Gale — High Wind Gusts' },
  { value: 'squall', label: 'Rain Squall — Gritty Stormfront' },
  { value: 'blizzard', label: 'Highline Blizzard — Whiteout Snow' },
  { value: 'night', label: 'Starlit Night — Predator Danger' },
  { value: 'full_moon', label: 'Full Moon Night — 1.5× Infected & Wolves' },
];

const BIOME_OPTIONS: Array<{ value: BiomeId; label: string }> = [
  { value: 'conifer_forest', label: BIOME_LABELS.conifer_forest },
  { value: 'sage_plains', label: BIOME_LABELS.sage_plains },
  { value: 'river_meadow', label: BIOME_LABELS.river_meadow },
  { value: 'red_badlands', label: BIOME_LABELS.red_badlands },
  { value: 'alpine_ridge', label: BIOME_LABELS.alpine_ridge },
  { value: 'frontier_town', label: BIOME_LABELS.frontier_town },
  { value: 'scorched_timber_burn', label: BIOME_LABELS.scorched_timber_burn },
  { value: 'alkali_salt_flats', label: BIOME_LABELS.alkali_salt_flats },
  { value: 'peat_bog_mire', label: BIOME_LABELS.peat_bog_mire },
  { value: 'alpine_talus_ridge', label: BIOME_LABELS.alpine_talus_ridge },
  { value: 'ashfall_exclusion_zone', label: BIOME_LABELS.ashfall_exclusion_zone },
  { value: 'flooded_quarry_flats', label: BIOME_LABELS.flooded_quarry_flats },
];

/**
 * Centered Terraria-Style Frontier Start Menu
 * - Sits cleanly in the middle over the high-altitude orbital Highline panorama.
 * - Singleplayer, Multiplayer (placeholder), Settings, Quit (in-app exit screen).
 * - Separate Character Save/Load & World Save/Load, Game Mode, Climate/Time & Biome dropdowns.
 */
export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  savedCharacters,
  savedWorlds,
  mpStatus,
  mpStatusDetail,
  mpJoinAddress,
  onUpdateSettings,
  onToggleFullscreen,
  onDeleteCharacter,
  onDeleteWorld,
  onStartGame,
  onConnectMultiplayer,
  onCancelMultiplayer,
}) => {
  const [view, setView] = useState<MenuView>('main');
  const [playMode, setPlayMode] = useState<PlayMode>('survival');
  const [difficulty, setDifficulty] = useState<DifficultyMode>('frontier');
  const [weatherPreset, setWeatherPreset] = useState<WeatherPreset>('clear');
  const [startingBiome, setStartingBiome] = useState<BiomeId>('conifer_forest');
  const [characterProfileId, setCharacterProfileId] = useState<string | null>(null);
  const [worldSlotId, setWorldSlotId] = useState<string | null>(null);
  const [characterName, setCharacterName] = useState('Bush Pilot');
  const [worldName, setWorldName] = useState('Highline Basin');
  const [soloOutfitHex, setSoloOutfitHex] = useState<number>(PLAYER_OUTFIT_COLORS[0].hex);

  // Multiplayer Lobby State (persisted profile + recent addresses)
  const [mpProfile, setMpProfile] = useState(() => loadMpProfile());
  const [mpAddress, setMpAddress] = useState(() => {
    const prof = loadMpProfile();
    return prof.recentAddresses[0] ?? `${window.location.hostname || 'localhost'}:3000`;
  });
  const [mpHostStarting, setMpHostStarting] = useState(false);
  const [mpHostError, setMpHostError] = useState('');
  const [mpHostedJoin, setMpHostedJoin] = useState('');
  const [mpCopied, setMpCopied] = useState(false);
  const [mpTab, setMpTab] = useState<'connect' | 'host'>('connect');

  const updateMpName = (name: string) => {
    const next = { ...mpProfile, playerName: name };
    setMpProfile(next);
    saveMpProfile(next);
  };

  const updateMpOutfit = (hex: number) => {
    const next = { ...mpProfile, outfitHex: hex };
    setMpProfile(next);
    saveMpProfile(next);
  };

  const handleCopyAddress = (text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      setMpCopied(true);
      window.setTimeout(() => setMpCopied(false), 1800);
    }).catch(() => {
      // Clipboard API unavailable in restricted iframe
    });
  };

  const handleConnectMp = (overrideAddress?: string, overrideJoinLabel?: string) => {
    setMpHostError('');
    const target = (overrideAddress ?? mpAddress).trim();
    const updated = pushRecentAddress(mpProfile, overrideJoinLabel || target);
    setMpProfile(updated);
    setMpAddress(target);
    onConnectMultiplayer({
      address: target,
      playerName: mpProfile.playerName.trim() || 'Survivor',
      outfitHex: mpProfile.outfitHex,
      playMode,
      joinLabel: overrideJoinLabel || target,
    });
  };

  const handleStartHostServer = async () => {
    setMpHostError('');
    setMpHostStarting(true);
    try {
      const res = await fetch('/api/mp/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worldName: worldName.trim() || 'Highline Basin',
          startingBiome,
          weatherPreset,
          playMode,
          difficulty,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setMpHostError(
          'Dedicated hosting requires the local Node server. Run `npm run server` in your terminal, then click Start Server again or Connect to localhost:3000.',
        );
        return;
      }
      const data = (await res.json()) as {
        available?: boolean;
        wsUrl?: string;
        joinAddress?: string;
        lanAddress?: string;
        port?: number;
        error?: string;
      };
      if (!data.available) {
        setMpHostError(
          data.error ||
            'Dedicated hosting is unavailable in this static browser preview. Run `npm run server` locally to host.',
        );
        return;
      }
      const joinLabel = data.lanAddress || data.joinAddress || `localhost:${data.port ?? 3000}`;
      setMpHostedJoin(joinLabel);
      const wsTarget = data.wsUrl || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;
      handleConnectMp(wsTarget, joinLabel);
    } catch {
      setMpHostError(
        'No local multiplayer server detected. Run `npm run server` in your terminal, then click Start Server & Host or Connect to localhost:3000.',
      );
    } finally {
      setMpHostStarting(false);
    }
  };

  const handleDeploy = () => {
    onStartGame({
      playMode,
      difficulty,
      weatherPreset,
      startingBiome,
      characterProfileId,
      worldSlotId,
      characterName: characterName.trim() || 'Bush Pilot',
      worldName: worldName.trim() || 'Highline Basin',
      outfitHex: soloOutfitHex,
    });
  };

  useEffect(() => {
    if (view !== 'main') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleDeploy();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, playMode, difficulty, weatherPreset, startingBiome, characterProfileId, worldSlotId, characterName, worldName, soloOutfitHex]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center p-4 select-none">
      {/* Subtle dark vignette around edges so center stays crystal-clear over live 3D valley */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(10,13,16,0.22) 0%, rgba(8,10,13,0.68) 100%)',
        }}
      />

      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
        {/* Centered Title Crest */}
        <div className="mb-6 text-center">
          <div className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.38em] text-[#d9a65a]">
            FRONTIER BACKCOUNTRY SURVIVAL
          </div>
          <h1
            className="font-display text-6xl font-black uppercase tracking-[0.22em] text-[#f4eee3] sm:text-7xl"
            style={{
              textShadow: '0 4px 18px rgba(0,0,0,0.85), 0 1px 0 rgba(0,0,0,0.95)',
            }}
          >
            HIGHLINE
          </h1>
          <div className="mx-auto mt-2 h-[2px] w-48 bg-gradient-to-r from-transparent via-[#d4a259] to-transparent" />
        </div>

        {/* MAIN TERRARIA-STYLE CENTERED MENU */}
        {view === 'main' && (
          <div className="flex w-full max-w-xs flex-col gap-2.5 border border-[#49525a]/85 bg-[#101418]/92 p-5 shadow-2xl">
            <button
              type="button"
              data-start="true"
              onClick={handleDeploy}
              className="group flex items-center justify-center gap-2.5 border border-[#e3b469] bg-[#c88c3e] px-5 py-3.5 font-mono text-sm font-black uppercase tracking-[0.2em] text-[#111518] transition-colors hover:bg-[#dba150] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current transition-transform group-hover:translate-x-0.5" />
              Deploy Survival
            </button>

            <button
              type="button"
              onClick={() => setView('singleplayer')}
              className="flex items-center justify-center gap-2.5 border border-[#d4a259]/75 bg-[#2a2115] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#f8eedc] transition-colors hover:bg-[#3c2f1d] cursor-pointer"
            >
              Custom Expedition
            </button>

            <button
              type="button"
              onClick={() => setView('multiplayer')}
              className="flex items-center justify-center gap-2.5 border border-[#3a434b] bg-[#161c22] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#b4bec6] transition-colors hover:border-[#6a7782] hover:text-[#ece7dd] cursor-pointer"
            >
              <Users className="h-4 w-4 text-[#7c8c99]" />
              Multiplayer
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setView('settings')}
                className="flex items-center justify-center gap-1.5 border border-[#3a434b] bg-[#161c22] px-3 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#d5dce2] transition-colors hover:border-[#d4a259] hover:text-white cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5 text-[#c29755]" />
                Settings
              </button>

              <button
                type="button"
                onClick={() => setView('quit')}
                className="flex items-center justify-center gap-1.5 border border-[#4a3230] bg-[#1d1414] px-3 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#d4a49f] transition-colors hover:border-[#a8554d] hover:bg-[#2a1b1a] hover:text-[#f5d0cc] cursor-pointer"
              >
                <Power className="h-3.5 w-3.5" />
                Quit
              </button>
            </div>
          </div>
        )}

        {/* SINGLEPLAYER DEPLOYMENT PANEL (Separate Character & World Saves + Climate/Biome Dropdowns) */}
        {view === 'singleplayer' && (
          <div className="w-full max-w-xl border border-[#4a545d] bg-[#101419]/95 p-5 text-[#ece7dd] shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#2a3239] pb-2.5">
              <button
                type="button"
                onClick={() => setView('main')}
                className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[#9ba6b0] hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <span className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-[#e2b368]">
                Singleplayer Expedition
              </span>
              <span className="font-mono text-[10px] text-[#7c8790]">INFINITE VALLEY</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Character Save/Load */}
              <div className="border border-[#2b333b] bg-[#141a20] p-3">
                <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#d9a95f]">
                  <User className="h-3.5 w-3.5" />
                  Character Save / Load
                </div>
                <select
                  aria-label="Character Save"
                  value={characterProfileId ?? '__new__'}
                  onChange={(e) =>
                    setCharacterProfileId(e.target.value === '__new__' ? null : e.target.value)
                  }
                  className="w-full border border-[#3c464f] bg-[#0d1115] px-2.5 py-2 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                >
                  <option value="__new__">+ New Plane-Crash Survivor</option>
                  {savedCharacters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (END Lv.{c.skills.endurance.level})
                    </option>
                  ))}
                </select>
                {characterProfileId === null ? (
                  <input
                    type="text"
                    value={characterName}
                    onChange={(e) => setCharacterName(e.target.value)}
                    maxLength={24}
                    placeholder="Survivor Name"
                    className="mt-2 w-full border border-[#343d45] bg-[#0c1014] px-2.5 py-1.5 font-mono text-[11px] text-[#e6e1d7] focus:border-[#d4a259] focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCharacter(characterProfileId);
                      setCharacterProfileId(null);
                    }}
                    className="mt-2 flex items-center gap-1 font-mono text-[10px] text-[#cf7f77] hover:text-[#f0a59e] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete Selected Character
                  </button>
                )}
              </div>

              {/* World Save/Load */}
              <div className="border border-[#2b333b] bg-[#141a20] p-3">
                <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#8cb888]">
                  <Globe className="h-3.5 w-3.5" />
                  World Save / Load
                </div>
                <select
                  aria-label="World Save"
                  value={worldSlotId ?? '__new__'}
                  onChange={(e) =>
                    setWorldSlotId(e.target.value === '__new__' ? null : e.target.value)
                  }
                  className="w-full border border-[#3c464f] bg-[#0d1115] px-2.5 py-2 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                >
                  <option value="__new__">+ Generate New Frontier Valley</option>
                  {savedWorlds.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (Day {w.dayCount})
                    </option>
                  ))}
                </select>
                {worldSlotId === null ? (
                  <input
                    type="text"
                    value={worldName}
                    onChange={(e) => setWorldName(e.target.value)}
                    maxLength={28}
                    placeholder="World Name"
                    className="mt-2 w-full border border-[#343d45] bg-[#0c1014] px-2.5 py-1.5 font-mono text-[11px] text-[#e6e1d7] focus:border-[#d4a259] focus:outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteWorld(worldSlotId);
                      setWorldSlotId(null);
                    }}
                    className="mt-2 flex items-center gap-1 font-mono text-[10px] text-[#cf7f77] hover:text-[#f0a59e] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete Selected World
                  </button>
                )}
              </div>
            </div>

            {/* Game Mode + Starting Climate/Time & Biome Dropdowns */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                  <Shield className="h-3 w-3 text-[#d4a259]" />
                  Game Mode
                </label>
                <div className="grid grid-cols-2 border border-[#3a434c]">
                  <button
                    type="button"
                    onClick={() => setPlayMode('survival')}
                    className={`py-2 font-mono text-[11px] font-bold uppercase cursor-pointer ${
                      playMode === 'survival'
                        ? 'bg-[#c68b3e] text-[#111417]'
                        : 'bg-[#12171c] text-[#9faab3] hover:text-white'
                    }`}
                  >
                    Survival
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayMode('creative')}
                    className={`py-2 font-mono text-[11px] font-bold uppercase cursor-pointer ${
                      playMode === 'creative'
                        ? 'bg-[#c68b3e] text-[#111417]'
                        : 'bg-[#12171c] text-[#9faab3] hover:text-white'
                    }`}
                  >
                    Creative
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="start-climate-select"
                  className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]"
                >
                  <CloudSun className="h-3 w-3 text-[#8bb6d4]" />
                  Starting Climate & Time
                </label>
                <select
                  id="start-climate-select"
                  value={weatherPreset}
                  onChange={(e) => setWeatherPreset(e.target.value as WeatherPreset)}
                  className="w-full border border-[#3c464f] bg-[#0d1115] px-2 py-2 font-mono text-[11px] text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                >
                  {CLIMATE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="start-biome-select"
                  className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]"
                >
                  <Compass className="h-3 w-3 text-[#87b57d]" />
                  Starting Biome
                </label>
                <select
                  id="start-biome-select"
                  value={startingBiome}
                  onChange={(e) => setStartingBiome(e.target.value as BiomeId)}
                  className="w-full border border-[#3c464f] bg-[#0d1115] px-2 py-2 font-mono text-[11px] text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                >
                  {BIOME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Difficulty Selector */}
            <div className="mt-3">
              <label className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                <Shield className="h-3 w-3 text-[#d97c62]" />
                Frontier Difficulty
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'scavenger', title: 'Scavenger', sub: '-28% Dmg · Mild AI' },
                    { id: 'frontier', title: 'Frontier', sub: 'Balanced Survival' },
                    { id: 'hardcore', title: 'Hardcore', sub: '+45% Dmg · Sharp AI' },
                  ] as const
                ).map((d) => {
                  const active = difficulty === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`border px-2.5 py-2 text-left font-mono transition-colors cursor-pointer ${
                        active
                          ? 'border-[#e0a858] bg-[#2a2115] text-[#f8ecd6]'
                          : 'border-[#333c45] bg-[#12171c] text-[#98a4ad] hover:border-[#66737e] hover:text-white'
                      }`}
                    >
                      <div className="text-[11px] font-bold uppercase">{d.title}</div>
                      <div className="text-[9px] opacity-80">{d.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Outfit Dye Selector */}
            <div className="mt-3 flex items-center justify-between gap-3 border border-[#2b333b] bg-[#141a20] px-3 py-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                Survivor Shirt Color
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PLAYER_OUTFIT_COLORS.map((c) => {
                  const active = soloOutfitHex === c.hex;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      aria-label={`Survivor outfit ${c.label}`}
                      onClick={() => setSoloOutfitHex(c.hex)}
                      className={`h-5 w-5 border cursor-pointer ${
                        active
                          ? 'scale-110 border-[#f4e4bf] ring-1 ring-[#d4a259]'
                          : 'border-[#252c33] hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.css }}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={handleDeploy}
              className="mt-4 flex w-full items-center justify-center gap-2 border border-[#e3b469] bg-[#c88c3e] py-3 font-mono text-sm font-black uppercase tracking-[0.22em] text-[#111518] transition-colors hover:bg-[#dba050] cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              {characterProfileId || worldSlotId ? 'Resume Frontier Save' : 'Survive The Crash'}
            </button>
          </div>
        )}

        {/* MULTIPLAYER CO-OP & DEDICATED SERVER LOBBY */}
        {view === 'multiplayer' && (
          <div className="w-full max-w-xl border border-[#4a545d] bg-[#101419]/95 p-5 text-[#ece7dd] shadow-2xl">
            <div className="mb-3.5 flex items-center justify-between border-b border-[#2a3239] pb-2.5">
              <button
                type="button"
                onClick={() => {
                  onCancelMultiplayer();
                  setView('main');
                }}
                className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[#9ba6b0] hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <span className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-[#e2b368]">
                Frontier Multiplayer
              </span>
              <span className="font-mono text-[10px] text-[#7fb888]">20 Hz CO-OP</span>
            </div>

            {/* Player Identity: Callsign + 8-Color Frontier Outfit Picker */}
            <div className="mb-3.5 grid grid-cols-1 gap-3 border border-[#2b333b] bg-[#141a20] p-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="mp-player-name"
                  className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#d9a95f]"
                >
                  <User className="h-3.5 w-3.5" />
                  Survivor Name
                </label>
                <input
                  id="mp-player-name"
                  type="text"
                  maxLength={20}
                  value={mpProfile.playerName}
                  onChange={(e) => updateMpName(e.target.value)}
                  placeholder="Callsign"
                  className="w-full border border-[#3c464f] bg-[#0d1115] px-2.5 py-1.5 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#9ba6b0]">
                  Jacket &amp; Helmet Color
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PLAYER_OUTFIT_COLORS.map((c) => {
                    const active = mpProfile.outfitHex === c.hex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        title={c.label}
                        aria-label={c.label}
                        onClick={() => updateMpOutfit(c.hex)}
                        className={`h-6 w-6 border transition-transform cursor-pointer ${
                          active
                            ? 'scale-110 border-[#f4e4bf] ring-1 ring-[#d4a259]'
                            : 'border-[#252c33] hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.css }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Mode Tabs: Connect to Server / Start Server (Host) */}
            <div className="mb-3 grid grid-cols-2 border border-[#3a434c]">
              <button
                type="button"
                onClick={() => setMpTab('connect')}
                className={`flex items-center justify-center gap-1.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                  mpTab === 'connect'
                    ? 'bg-[#c68b3e] text-[#111417]'
                    : 'bg-[#12171c] text-[#9faab3] hover:text-white'
                }`}
              >
                <Wifi className="h-3.5 w-3.5" />
                Connect to Server
              </button>
              <button
                type="button"
                onClick={() => setMpTab('host')}
                className={`flex items-center justify-center gap-1.5 py-2 font-mono text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                  mpTab === 'host'
                    ? 'bg-[#c68b3e] text-[#111417]'
                    : 'bg-[#12171c] text-[#9faab3] hover:text-white'
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                Start Server (Host)
              </button>
            </div>

            {mpTab === 'connect' ? (
              <div className="space-y-3 border border-[#2b333b] bg-[#141a20] p-3.5">
                <div>
                  <label
                    htmlFor="mp-server-addr"
                    className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]"
                  >
                    Server Address (host:port or ws://...)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="mp-server-addr"
                      type="text"
                      value={mpAddress}
                      onChange={(e) => setMpAddress(e.target.value)}
                      placeholder="localhost:3000"
                      className="flex-1 border border-[#3c464f] bg-[#0d1115] px-2.5 py-2 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={mpStatus === 'connecting'}
                      onClick={() => handleConnectMp()}
                      className="border border-[#e3b469] bg-[#c88c3e] px-4 py-2 font-mono text-xs font-black uppercase tracking-wider text-[#111518] hover:bg-[#dba050] disabled:opacity-60 cursor-pointer"
                    >
                      {mpStatus === 'connecting' ? 'Joining...' : 'Connect'}
                    </button>
                  </div>
                </div>

                {mpProfile.recentAddresses.length > 0 && (
                  <div>
                    <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-[#7f8c97]">
                      Recent Servers
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {mpProfile.recentAddresses.map((addr) => (
                        <button
                          key={addr}
                          type="button"
                          onClick={() => setMpAddress(addr)}
                          className="border border-[#36414b] bg-[#0f1419] px-2 py-1 font-mono text-[10px] text-[#c7d1d9] hover:border-[#d4a259] hover:text-white cursor-pointer"
                        >
                          {addr}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 border border-[#2b333b] bg-[#141a20] p-3.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                      World Name
                    </label>
                    <input
                      type="text"
                      maxLength={28}
                      value={worldName}
                      onChange={(e) => setWorldName(e.target.value)}
                      className="w-full border border-[#3c464f] bg-[#0d1115] px-2.5 py-1.5 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                      Starting Biome
                    </label>
                    <select
                      value={startingBiome}
                      onChange={(e) => setStartingBiome(e.target.value as BiomeId)}
                      className="w-full border border-[#3c464f] bg-[#0d1115] px-2 py-1.5 font-mono text-xs text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                    >
                      {BIOME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                      Starting Weather
                    </label>
                    <select
                      value={weatherPreset}
                      onChange={(e) => setWeatherPreset(e.target.value as WeatherPreset)}
                      className="w-full border border-[#3c464f] bg-[#0d1115] px-2 py-1.5 font-mono text-[11px] text-[#f0ece3] focus:border-[#d4a259] focus:outline-none"
                    >
                      {CLIMATE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9ba6b0]">
                      Mode
                    </label>
                    <div className="grid grid-cols-2 border border-[#3a434c]">
                      <button
                        type="button"
                        onClick={() => setPlayMode('survival')}
                        className={`py-1.5 font-mono text-[10px] font-bold uppercase cursor-pointer ${
                          playMode === 'survival' ? 'bg-[#c68b3e] text-[#111417]' : 'bg-[#0d1115] text-[#9faab3]'
                        }`}
                      >
                        Survival
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlayMode('creative')}
                        className={`py-1.5 font-mono text-[10px] font-bold uppercase cursor-pointer ${
                          playMode === 'creative' ? 'bg-[#c68b3e] text-[#111417]' : 'bg-[#0d1115] text-[#9faab3]'
                        }`}
                      >
                        Creative
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={mpHostStarting || mpStatus === 'connecting'}
                  onClick={handleStartHostServer}
                  className="flex w-full items-center justify-center gap-2 border border-[#e3b469] bg-[#c88c3e] py-2.5 font-mono text-xs font-black uppercase tracking-[0.18em] text-[#111518] hover:bg-[#dba050] disabled:opacity-60 cursor-pointer"
                >
                  <Server className="h-4 w-4" />
                  {mpHostStarting ? 'Starting Server...' : 'Start Server & Host'}
                </button>

                {(mpHostedJoin || mpJoinAddress) && (
                  <div className="flex items-center justify-between border border-[#3b5240] bg-[#142117] px-3 py-2 font-mono text-[11px] text-[#bfe5c3]">
                    <span>Join Address: {mpHostedJoin || mpJoinAddress}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyAddress(mpHostedJoin || mpJoinAddress)}
                      className="flex items-center gap-1 border border-[#4e6f54] bg-[#1d3021] px-2 py-0.5 text-[10px] uppercase text-[#e4f7e6] hover:bg-[#27402c] cursor-pointer"
                    >
                      {mpCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {mpCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}

                {mpHostError && (
                  <div className="flex items-start gap-2 border border-[#7c403a] bg-[#241414] px-3 py-2 font-mono text-[11px] leading-relaxed text-[#f0b4ae]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e07065]" />
                    <span>{mpHostError}</span>
                  </div>
                )}

                <div className="font-mono text-[10px] text-[#7f8c97]">
                  Local server command: <span className="text-[#d9a95f]">npm run server</span> (default port 3000).
                </div>
              </div>
            )}

            {/* Live Connection Status Banner + Retry/Back */}
            {(mpStatus !== 'idle' || mpStatusDetail) && (
              <div
                className={`mt-3 flex items-center justify-between gap-2 border px-3 py-2 font-mono text-[11px] ${
                  mpStatus === 'connected'
                    ? 'border-[#4e7a55] bg-[#142417] text-[#c8eccb]'
                    : mpStatus === 'error' || mpStatus === 'disconnected'
                      ? 'border-[#7c403a] bg-[#241414] text-[#f0b4ae]'
                      : 'border-[#5a4e36] bg-[#1f1a11] text-[#edd39b]'
                }`}
              >
                <span className="truncate">{mpStatusDetail || mpStatus}</span>
                {(mpStatus === 'error' || mpStatus === 'disconnected') && (
                  <button
                    type="button"
                    onClick={() => handleConnectMp()}
                    className="flex shrink-0 items-center gap-1 border border-[#a85f56] bg-[#361d1b] px-2.5 py-1 text-[10px] font-bold uppercase text-[#fae0dd] hover:bg-[#492724] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS PANEL */}
        {view === 'settings' && (
          <div className="w-full max-w-md border border-[#444e57] bg-[#101419]/95 p-5 text-[#ece7dd] shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#2b333a] pb-2">
              <button
                type="button"
                onClick={() => setView('main')}
                className="flex items-center gap-1 font-mono text-[11px] uppercase text-[#9ba6b0] hover:text-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Back
              </button>
              <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#e2b368]">
                Settings
              </span>
              <span className="w-10" />
            </div>

            <div className="space-y-4 font-mono text-xs">
              {/* Fullscreen */}
              <div className="flex items-center justify-between border border-[#2a3239] bg-[#141a20] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Maximize2 className="h-4 w-4 text-[#d4a259]" />
                  <span>Browser Fullscreen [F11]</span>
                </div>
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="border border-[#d4a259]/70 bg-[#2a2216] px-3 py-1 text-[10px] font-bold uppercase text-[#f1d9a4] hover:bg-[#3a2f1e] cursor-pointer"
                >
                  {settings.fullscreen ? 'Exit' : 'Enter'}
                </button>
              </div>

              {/* FOV */}
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-[#a8b3bc]">Field of View</span>
                  <span className="text-[#e2b368]">{settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={105}
                  step={1}
                  value={settings.fov}
                  onChange={(e) => onUpdateSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-[#d4a259]"
                />
              </div>

              {/* Chunk Render Distance */}
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-[#a8b3bc]">Chunk Render Distance</span>
                  <span className="text-[#e2b368]">{settings.renderDistanceChunks ?? 6} chunks ({(settings.renderDistanceChunks ?? 6) * 8}m + 5-Tier LOD)</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={10}
                  step={1}
                  value={settings.renderDistanceChunks ?? 6}
                  onChange={(e) => onUpdateSettings({ renderDistanceChunks: Number(e.target.value) })}
                  className="w-full accent-[#d4a259]"
                />
              </div>

              {/* Mouse Sensitivity */}
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-[#a8b3bc]">Mouse Sensitivity (Raw Input)</span>
                  <span className="text-[#e2b368]">{settings.mouseSensitivity.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={2.4}
                  step={0.05}
                  value={settings.mouseSensitivity}
                  onChange={(e) => onUpdateSettings({ mouseSensitivity: Number(e.target.value) })}
                  className="w-full accent-[#d4a259]"
                />
              </div>

              {/* Master Volume */}
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-[#a8b3bc]">
                    <Volume2 className="h-3.5 w-3.5" />
                    Master Audio Volume
                  </span>
                  <span className="text-[#e2b368]">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => onUpdateSettings({ masterVolume: Number(e.target.value) })}
                  className="w-full accent-[#d4a259]"
                />
              </div>

              {/* Graphics Preset */}
              <div>
                <div className="mb-1 text-[11px] text-[#a8b3bc]">Graphics Preset</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateSettings({ graphicsPreset: preset })}
                      className={`border py-1.5 text-[10px] font-bold uppercase cursor-pointer ${
                        (settings.graphicsPreset ?? 'high') === preset
                          ? 'border-[#d4a259] bg-[#2a2216] text-[#f3dca8]'
                          : 'border-[#39424b] bg-[#141a20] text-[#8d98a1] hover:border-[#626d77]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* HUD Scale & Opacity */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-[#a8b3bc]">HUD Scale</span>
                    <span className="text-[#e2b368]">{Math.round((settings.hudScale ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.05}
                    value={settings.hudScale ?? 1}
                    onChange={(e) => onUpdateSettings({ hudScale: Number(e.target.value) })}
                    className="w-full accent-[#d4a259]"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-[#a8b3bc]">HUD Opacity</span>
                    <span className="text-[#e2b368]">{Math.round((settings.hudOpacity ?? 0.92) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.0}
                    step={0.05}
                    value={settings.hudOpacity ?? 0.92}
                    onChange={(e) => onUpdateSettings({ hudOpacity: Number(e.target.value) })}
                    className="w-full accent-[#d4a259]"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shadowsEnabled: !settings.shadowsEnabled })}
                  className={`border px-2 py-2 text-[10px] font-bold uppercase cursor-pointer ${
                    settings.shadowsEnabled
                      ? 'border-[#7ba372] bg-[#1e2d1f] text-[#daf0d6]'
                      : 'border-[#39424b] bg-[#141a20] text-[#8d98a1]'
                  }`}
                >
                  Shadows: {settings.shadowsEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ normalDofEnabled: !settings.normalDofEnabled })}
                  className={`flex items-center justify-center gap-1 border px-2 py-2 text-[10px] font-bold uppercase cursor-pointer ${
                    settings.normalDofEnabled
                      ? 'border-[#d4a259] bg-[#2a2216] text-[#f4dfb0]'
                      : 'border-[#39424b] bg-[#141a20] text-[#8d98a1]'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  DOF: {settings.normalDofEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ autoHideVitals: !settings.autoHideVitals })}
                  className={`border px-2 py-2 text-[10px] font-bold uppercase cursor-pointer ${
                    settings.autoHideVitals
                      ? 'border-[#d4a259] bg-[#2a2216] text-[#f4dfb0]'
                      : 'border-[#39424b] bg-[#141a20] text-[#8d98a1]'
                  }`}
                >
                  Auto Vitals: {settings.autoHideVitals ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QUIT IN-APP SCREEN (No window.close) */}
        {view === 'quit' && (
          <div className="w-full max-w-sm border border-[#54403e] bg-[#121011]/95 p-6 text-center text-[#ece7dd] shadow-2xl">
            <h2 className="font-mono text-sm font-bold uppercase tracking-[0.22em] text-[#e0988e]">
              Campfire Banked
            </h2>
            <p className="mt-2 font-mono text-xs text-[#a19a95]">
              Your local character profiles and frontier valley saves remain safely stored in this browser.
            </p>
            <button
              type="button"
              onClick={() => setView('main')}
              className="mt-5 border border-[#d4a259] bg-[#2a2115] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#f5e7cc] hover:bg-[#3c2f1d] cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.18em] text-[#b4bec6]/80 hud-text-shadow">
        WASD Move · Space Jump · Tab Kit · F1 HUD · F3 Stats · Enter Deploy
      </div>
    </div>
  );
};

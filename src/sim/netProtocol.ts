/**
 * Shared Multiplayer Protocol, Input Validators, Delta Helpers, Sleep Consensus & Container Locks
 *
 * Used identically by both the authoritative Express/WebSocket server (`server/mpServer.ts`)
 * and the browser client (`src/engine/mpClient.ts`). Zero Node or Three.js dependencies so
 * unit tests, server, and Vite client all share a single source of truth.
 */

import type { NetGearSignature } from './gearRegistry';
import type { InventorySlotItem } from './inventory';
import type { BiomeId, WeatherPreset } from './worldGen';
import type { PlayMode, DifficultyMode } from './uiTypes';

export const MP_PROTOCOL_VERSION = 1;
export const MP_TICK_HZ = 20;
export const MP_MAX_MESSAGE_BYTES = 16384;
export const MP_MAX_PLAYERS_DEFAULT = 12;
export const MP_INTEREST_RADIUS_PLAYERS = 110;
export const MP_INTEREST_RADIUS_AI = 96;
export const MP_HEARTBEAT_TIMEOUT_MS = 12000;
export const MP_PING_INTERVAL_MS = 2000;

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'crouch'
  | 'aim'
  | 'swing'
  | 'hurt'
  | 'dead'
  | 'sleep';

export interface PlayerOutfitPreset {
  id: string;
  label: string;
  hex: number;
  css: string;
  accentHex: number;
}

export const PLAYER_OUTFIT_COLORS: readonly PlayerOutfitPreset[] = [
  { id: 'olive', label: 'Ranger Olive', hex: 0x4f6343, css: '#4f6343', accentHex: 0x35442d },
  { id: 'amber', label: 'Timber Amber', hex: 0xb87a38, css: '#b87a38', accentHex: 0x7a4d20 },
  { id: 'cobalt', label: 'Denim Cobalt', hex: 0x3c5f87, css: '#3c5f87', accentHex: 0x263f5b },
  { id: 'rust', label: 'Signal Rust', hex: 0x9b4638, css: '#9b4638', accentHex: 0x672c22 },
  { id: 'slate', label: 'Ash Slate', hex: 0x56626c, css: '#56626c', accentHex: 0x363e45 },
  { id: 'sage', label: 'Pine Sage', hex: 0x527a66, css: '#527a66', accentHex: 0x324d40 },
  { id: 'tan', label: 'Ochre Tan', hex: 0x9e8860, css: '#9e8860', accentHex: 0x6d5c3e },
  { id: 'oxblood', label: 'Oxblood Red', hex: 0x753238, css: '#753238', accentHex: 0x4d1e23 },
];

export const DEFAULT_OUTFIT_HEX = PLAYER_OUTFIT_COLORS[0].hex;

export interface NetVoxelDelta {
  vx: number;
  vy: number;
  vz: number;
  blockId: number;
}

export interface NetPlayerState {
  id: string;
  name: string;
  outfitHex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  stance: 'stand' | 'crouch' | 'prone';
  anim: PlayerAnimState;
  heldItem: string; // weaponCode, meleeId, block:<id>, or 'empty_hand'
  hp: number;
  alive: boolean;
  sleeping: boolean;
  playMode: PlayMode;
  gear?: NetGearSignature;
  lastSeq: number;
  pingMs: number;
}

export interface NetAiSnapshot {
  id: number | string;
  kind: 'infected' | 'raider' | 'wildlife' | 'npc';
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  alive: boolean;
  state: string;
  species?: string;
  hordeId?: number;
}

export interface NetProjectileEvent {
  ownerId: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  weaponCode: string;
  suppressed: boolean;
}

export interface NetSleepStatus {
  sleeping: number;
  total: number;
  fastForwarding: boolean;
}

export interface NetDoorState {
  vx: number;
  vy: number;
  vz: number;
  open: boolean;
}

export interface NetCollapseEvent {
  sourceVx: number;
  sourceVy: number;
  sourceVz: number;
  removedVoxels: Array<{ vx: number; vy: number; vz: number }>;
}

export interface NetWorldConfig {
  seed: number;
  weatherPreset: WeatherPreset;
  startingBiome: BiomeId;
  playMode: PlayMode;
  difficulty: DifficultyMode;
  worldName: string;
  maxPlayers: number;
}

// ============================================================================
// Client -> Server Messages
// ============================================================================

export type ClientNetMessage =
  | {
      type: 'hello';
      protocolVersion: number;
      name: string;
      outfitHex: number;
      playMode?: PlayMode;
      gear?: NetGearSignature;
    }
  | {
      type: 'input';
      seq: number;
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      yaw: number;
      pitch: number;
      stance: 'stand' | 'crouch' | 'prone';
      anim: PlayerAnimState;
      heldItem: string;
      hp: number;
      alive: boolean;
      gear?: NetGearSignature;
    }
  | { type: 'ping'; clientTimeMs: number }
  | { type: 'voxel_edit'; vx: number; vy: number; vz: number; blockId: number }
  | { type: 'door_toggle'; vx: number; vy: number; vz: number; open: boolean }
  | { type: 'container_open'; containerId: string }
  | { type: 'container_close'; containerId: string }
  | {
      type: 'container_transfer';
      containerId: string;
      slotIndex: number;
      nextSlot: InventorySlotItem | null;
      requestId: string;
    }
  | {
      type: 'container_sync';
      containerId: string;
      slots: Array<InventorySlotItem | null>;
    }
  | { type: 'loot_pickup'; lootId: string }
  | { type: 'projectile_fire'; proj: NetProjectileEvent }
  | { type: 'player_hit'; targetId: string; damage: number; zone: string }
  | { type: 'ai_damage'; kind: 'infected' | 'raider'; id: number; damage: number }
  | { type: 'sleep_set'; sleeping: boolean }
  | { type: 'respawn' }
  | { type: 'chat'; text: string };

// ============================================================================
// Server -> Client Messages
// ============================================================================

export type ServerNetMessage =
  | {
      type: 'welcome';
      playerId: string;
      serverTimeMs: number;
      tickHz: number;
      config: NetWorldConfig;
      timeOfDayHours: number;
      dayCount: number;
      weatherPreset: WeatherPreset;
      spawn: { x: number; y: number; z: number; yaw: number };
      players: NetPlayerState[];
      voxelDeltas: NetVoxelDelta[];
      doors: NetDoorState[];
      pickedLootIds: string[];
      containerStates: Array<{ containerId: string; slots: Array<InventorySlotItem | null> }>;
      lockedContainers: Array<{ containerId: string; byPlayerId: string }>;
      sleepStatus: NetSleepStatus;
    }
  | {
      type: 'snapshot';
      tick: number;
      serverTimeMs: number;
      timeOfDayHours: number;
      dayCount: number;
      weatherPreset: WeatherPreset;
      players: NetPlayerState[];
      removedPlayerIds: string[];
      ai: NetAiSnapshot[];
      sleepStatus: NetSleepStatus;
      localAckSeq: number;
    }
  | { type: 'pong'; clientTimeMs: number; serverTimeMs: number }
  | { type: 'player_join'; player: NetPlayerState }
  | { type: 'player_leave'; playerId: string; name: string }
  | { type: 'voxel_delta'; delta: NetVoxelDelta; byPlayerId: string }
  | { type: 'collapse'; event: NetCollapseEvent }
  | { type: 'door_toggle'; door: NetDoorState; byPlayerId: string }
  | { type: 'container_lock'; containerId: string; byPlayerId: string | null; denied?: boolean }
  | {
      type: 'container_update';
      containerId: string;
      slots: Array<InventorySlotItem | null>;
      requestId?: string;
    }
  | { type: 'loot_picked'; lootId: string; byPlayerId: string; accepted: boolean }
  | { type: 'projectile'; proj: NetProjectileEvent }
  | { type: 'player_damage'; targetId: string; attackerId: string; damage: number; hp: number; zone: string }
  | { type: 'sleep_state'; status: NetSleepStatus; wakeupHours?: number }
  | { type: 'player_respawn'; playerId: string; x: number; y: number; z: number; yaw: number; hp: number }
  | { type: 'chat'; speaker: string; text: string; colorHex: number }
  | { type: 'error'; code: string; message: string };

// ============================================================================
// Pure Validation, Quantization & Consensus Helpers
// ============================================================================

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function clampFinite(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function sanitizePlayerName(raw: unknown, fallback = 'Survivor'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeOutfitHex(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const masked = Math.floor(raw) & 0xffffff;
    if (PLAYER_OUTFIT_COLORS.some((c) => c.hex === masked)) return masked;
  }
  return DEFAULT_OUTFIT_HEX;
}

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 140);
}

export function sanitizeNetGearSignature(raw: unknown): NetGearSignature | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: NetGearSignature = {};
  const keys: Array<keyof NetGearSignature> = [
    'head',
    'face',
    'vest',
    'jacket',
    'pants',
    'boots',
    'backpack',
    'watch',
  ];
  let any = false;
  for (const k of keys) {
    const v = src[k];
    if (typeof v === 'string' && v.length > 0 && v.length <= 36) {
      out[k] = v.replace(/[^a-zA-Z0-9_]/g, '');
      any = true;
    }
  }
  return any ? out : undefined;
}

export function normalizeServerUrl(raw: string): string {
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) {
    trimmed = `ws://${trimmed.slice('http://'.length)}`;
  } else if (trimmed.startsWith('https://')) {
    trimmed = `wss://${trimmed.slice('https://'.length)}`;
  } else if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
    const isSecurePage =
      typeof window !== 'undefined' && window.location?.protocol === 'https:';
    trimmed = `${isSecurePage ? 'wss' : 'ws'}://${trimmed}`;
  }
  // Ensure default /ws path if none provided
  try {
    const parsed = new URL(trimmed);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = '/ws';
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function computeSleepConsensus(
  players: ReadonlyArray<{ alive: boolean; sleeping: boolean }>,
): NetSleepStatus {
  let total = 0;
  let sleeping = 0;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive) continue;
    total++;
    if (p.sleeping) sleeping++;
  }
  return {
    sleeping,
    total,
    fastForwarding: total > 0 && sleeping === total,
  };
}

export function filterByRadius<T extends { x: number; z: number }>(
  items: ReadonlyArray<T>,
  cx: number,
  cz: number,
  radius: number,
): T[] {
  const rSq = radius * radius;
  const out: T[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const dx = it.x - cx;
    const dz = it.z - cz;
    if (dx * dx + dz * dz <= rSq) out.push(it);
  }
  return out;
}

export function selectNearestPlayerTarget<
  T extends { x: number; y: number; z: number; bio: { alive: boolean }; stealthVisibility?: number },
>(
  originX: number,
  originZ: number,
  players: ReadonlyArray<T>,
  maxRange: number,
  noiseBonusFn?: (p: T) => number,
): { target: T; dist: number } | null {
  let best: T | null = null;
  let bestScore = Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.bio.alive) continue;
    const dist = Math.hypot(p.x - originX, p.z - originZ);
    if (dist > maxRange) continue;
    const stealth = p.stealthVisibility ?? 1.0;
    const noiseBonus = noiseBonusFn ? noiseBonusFn(p) : 0;
    const effectiveScore = dist / Math.max(0.35, stealth) - noiseBonus;
    if (effectiveScore < bestScore) {
      bestScore = effectiveScore;
      bestDist = dist;
      best = p;
    }
  }
  return best ? { target: best, dist: bestDist } : null;
}

/**
 * Atomic container lock manager ensuring two players can never mutate or duplicate items
 * from the same crate/corpse simultaneously, and disconnected players never leave stuck locks.
 */
export class ContainerLockManager {
  private readonly locks = new Map<string, string>(); // containerId -> playerId

  tryLock(containerId: string, playerId: string): boolean {
    if (!containerId || !playerId) return false;
    const holder = this.locks.get(containerId);
    if (holder && holder !== playerId) return false;
    this.locks.set(containerId, playerId);
    return true;
  }

  isLockedBy(containerId: string, playerId: string): boolean {
    return this.locks.get(containerId) === playerId;
  }

  getHolder(containerId: string): string | null {
    return this.locks.get(containerId) ?? null;
  }

  release(containerId: string, playerId: string): boolean {
    if (this.locks.get(containerId) !== playerId) return false;
    this.locks.delete(containerId);
    return true;
  }

  releaseAllForPlayer(playerId: string): string[] {
    const released: string[] = [];
    for (const [cid, holder] of this.locks.entries()) {
      if (holder === playerId) {
        this.locks.delete(cid);
        released.push(cid);
      }
    }
    return released;
  }

  entries(): Array<{ containerId: string; byPlayerId: string }> {
    const out: Array<{ containerId: string; byPlayerId: string }> = [];
    for (const [containerId, byPlayerId] of this.locks.entries()) {
      out.push({ containerId, byPlayerId });
    }
    return out;
  }
}

export function validateClientMessage(raw: string): ClientNetMessage | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MP_MAX_MESSAGE_BYTES) {
    return null;
  }
  let obj: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }

  const type = obj.type;
  if (typeof type !== 'string') return null;

  switch (type) {
    case 'hello':
      return {
        type: 'hello',
        protocolVersion: clampFinite(obj.protocolVersion, 0, 999, 0),
        name: sanitizePlayerName(obj.name),
        outfitHex: sanitizeOutfitHex(obj.outfitHex),
        playMode: obj.playMode === 'creative' ? 'creative' : 'survival',
        gear: sanitizeNetGearSignature(obj.gear),
      };
    case 'ping':
      return {
        type: 'ping',
        clientTimeMs: clampFinite(obj.clientTimeMs, 0, Number.MAX_SAFE_INTEGER, 0),
      };
    case 'input': {
      const stanceRaw = obj.stance;
      const stance: 'stand' | 'crouch' | 'prone' =
        stanceRaw === 'crouch' ? 'crouch' : stanceRaw === 'prone' ? 'prone' : 'stand';
      const animRaw = obj.anim;
      const validAnims: PlayerAnimState[] = [
        'idle', 'walk', 'sprint', 'crouch', 'aim', 'swing', 'hurt', 'dead', 'sleep',
      ];
      const anim: PlayerAnimState = validAnims.includes(animRaw as PlayerAnimState)
        ? (animRaw as PlayerAnimState)
        : 'idle';
      return {
        type: 'input',
        seq: Math.floor(clampFinite(obj.seq, 0, 1e9, 0)),
        x: clampFinite(obj.x, -50000, 50000, 0),
        y: clampFinite(obj.y, -20, 260, 24),
        z: clampFinite(obj.z, -50000, 50000, 0),
        vx: clampFinite(obj.vx, -60, 60, 0),
        vy: clampFinite(obj.vy, -80, 80, 0),
        vz: clampFinite(obj.vz, -60, 60, 0),
        yaw: clampFinite(obj.yaw, -Math.PI * 100, Math.PI * 100, 0),
        pitch: clampFinite(obj.pitch, -Math.PI * 0.55, Math.PI * 0.55, 0),
        stance,
        anim,
        heldItem: typeof obj.heldItem === 'string' ? obj.heldItem.slice(0, 40) : 'empty_hand',
        hp: clampFinite(obj.hp, 0, 100, 100),
        alive: Boolean(obj.alive),
        gear: sanitizeNetGearSignature(obj.gear),
      };
    }
    case 'voxel_edit':
      return {
        type: 'voxel_edit',
        vx: Math.floor(clampFinite(obj.vx, -100000, 100000, 0)),
        vy: Math.floor(clampFinite(obj.vy, 0, 255, 0)),
        vz: Math.floor(clampFinite(obj.vz, -100000, 100000, 0)),
        blockId: Math.floor(clampFinite(obj.blockId, 0, 511, 0)),
      };
    case 'door_toggle':
      return {
        type: 'door_toggle',
        vx: Math.floor(clampFinite(obj.vx, -100000, 100000, 0)),
        vy: Math.floor(clampFinite(obj.vy, 0, 255, 0)),
        vz: Math.floor(clampFinite(obj.vz, -100000, 100000, 0)),
        open: Boolean(obj.open),
      };
    case 'container_open':
      if (typeof obj.containerId !== 'string' || obj.containerId.length > 80) return null;
      return { type: 'container_open', containerId: obj.containerId };
    case 'container_close':
      if (typeof obj.containerId !== 'string' || obj.containerId.length > 80) return null;
      return { type: 'container_close', containerId: obj.containerId };
    case 'container_transfer':
      if (
        typeof obj.containerId !== 'string' ||
        obj.containerId.length > 80 ||
        typeof obj.requestId !== 'string' ||
        obj.requestId.length > 48
      ) {
        return null;
      }
      return {
        type: 'container_transfer',
        containerId: obj.containerId,
        slotIndex: Math.floor(clampFinite(obj.slotIndex, 0, 63, 0)),
        nextSlot: (obj.nextSlot as InventorySlotItem | null) ?? null,
        requestId: obj.requestId,
      };
    case 'container_sync':
      if (typeof obj.containerId !== 'string' || obj.containerId.length > 80 || !Array.isArray(obj.slots)) {
        return null;
      }
      return {
        type: 'container_sync',
        containerId: obj.containerId,
        slots: obj.slots.slice(0, 64) as Array<InventorySlotItem | null>,
      };
    case 'loot_pickup':
      if (typeof obj.lootId !== 'string' || obj.lootId.length > 80) return null;
      return { type: 'loot_pickup', lootId: obj.lootId };
    case 'projectile_fire': {
      const p = obj.proj as Record<string, unknown> | undefined;
      if (!p || typeof p !== 'object') return null;
      return {
        type: 'projectile_fire',
        proj: {
          ownerId: typeof p.ownerId === 'string' ? p.ownerId.slice(0, 48) : '',
          x: clampFinite(p.x, -50000, 50000, 0),
          y: clampFinite(p.y, -20, 260, 24),
          z: clampFinite(p.z, -50000, 50000, 0),
          dx: clampFinite(p.dx, -2, 2, 0),
          dy: clampFinite(p.dy, -2, 2, 0),
          dz: clampFinite(p.dz, -2, 2, 1),
          weaponCode: typeof p.weaponCode === 'string' ? p.weaponCode.slice(0, 40) : 'wpn_9mm_pistol',
          suppressed: Boolean(p.suppressed),
        },
      };
    }
    case 'player_hit':
      if (typeof obj.targetId !== 'string' || obj.targetId.length > 48) return null;
      return {
        type: 'player_hit',
        targetId: obj.targetId,
        damage: clampFinite(obj.damage, 0, 120, 0),
        zone: typeof obj.zone === 'string' ? obj.zone.slice(0, 24) : 'torso',
      };
    case 'ai_damage':
      if (obj.kind !== 'infected' && obj.kind !== 'raider') return null;
      return {
        type: 'ai_damage',
        kind: obj.kind,
        id: Math.floor(clampFinite(obj.id, 0, 1e9, 0)),
        damage: clampFinite(obj.damage, 0, 500, 0),
      };
    case 'sleep_set':
      return { type: 'sleep_set', sleeping: Boolean(obj.sleeping) };
    case 'respawn':
      return { type: 'respawn' };
    case 'chat': {
      const text = sanitizeChatText(obj.text);
      if (!text) return null;
      return { type: 'chat', text };
    }
    default:
      return null;
  }
}

export function quantizePlayerState(p: NetPlayerState): NetPlayerState {
  return {
    id: p.id,
    name: p.name,
    outfitHex: p.outfitHex,
    x: round2(p.x),
    y: round2(p.y),
    z: round2(p.z),
    vx: round2(p.vx),
    vy: round2(p.vy),
    vz: round2(p.vz),
    yaw: round3(p.yaw),
    pitch: round3(p.pitch),
    stance: p.stance,
    anim: p.anim,
    heldItem: p.heldItem,
    hp: Math.round(p.hp),
    alive: p.alive,
    sleeping: p.sleeping,
    playMode: p.playMode,
    ...(p.gear ? { gear: p.gear } : {}),
    lastSeq: p.lastSeq,
    pingMs: Math.round(p.pingMs),
  };
}

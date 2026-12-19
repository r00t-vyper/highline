/**
 * Browser WebSocket Client for Highline Multiplayer
 *
 * - Cleanly connects to any ws:// / wss:// server with 6s timeout & Retry/Back states.
 * - Tracks RTT ping (every 2s), recent server addresses, player name & outfit color in localStorage.
 * - Tracks client-side prediction sequence numbers (`seq`) for smooth reconciliation.
 * - Dispatches strict typed events to HighlineGameEngine with zero uncaught errors.
 */

import {
  DEFAULT_OUTFIT_HEX,
  MP_PING_INTERVAL_MS,
  MP_PROTOCOL_VERSION,
  normalizeServerUrl,
  sanitizeOutfitHex,
  sanitizePlayerName,
  type ClientNetMessage,
  type NetDoorState,
  type NetPlayerState,
  type NetProjectileEvent,
  type NetSleepStatus,
  type NetVoxelDelta,
  type ServerNetMessage,
} from '../sim/netProtocol';
import type { NetGearSignature } from '../sim/gearRegistry';
import type { InventorySlotItem } from '../sim/inventory';
import type { PlayMode } from '../sim/uiTypes';

export type MpConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'disconnected';

export interface MpSavedProfile {
  playerName: string;
  outfitHex: number;
  recentAddresses: string[];
}

const MP_PROFILE_KEY = 'highline_mp_profile_v1';

export function loadMpProfile(): MpSavedProfile {
  try {
    const raw = localStorage.getItem(MP_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MpSavedProfile>;
      const recent = Array.isArray(parsed.recentAddresses)
        ? parsed.recentAddresses.filter((s): s is string => typeof s === 'string').slice(0, 6)
        : [];
      return {
        playerName: sanitizePlayerName(parsed.playerName, 'Survivor'),
        outfitHex: sanitizeOutfitHex(parsed.outfitHex ?? DEFAULT_OUTFIT_HEX),
        recentAddresses: recent,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    playerName: 'Survivor',
    outfitHex: DEFAULT_OUTFIT_HEX,
    recentAddresses: [],
  };
}

export function saveMpProfile(profile: MpSavedProfile): void {
  try {
    localStorage.setItem(
      MP_PROFILE_KEY,
      JSON.stringify({
        playerName: sanitizePlayerName(profile.playerName, 'Survivor'),
        outfitHex: sanitizeOutfitHex(profile.outfitHex),
        recentAddresses: Array.from(new Set(profile.recentAddresses)).slice(0, 6),
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export function pushRecentAddress(profile: MpSavedProfile, address: string): MpSavedProfile {
  const cleaned = address.trim();
  if (!cleaned) return profile;
  const next: MpSavedProfile = {
    ...profile,
    recentAddresses: [cleaned, ...profile.recentAddresses.filter((a) => a !== cleaned)].slice(0, 6),
  };
  saveMpProfile(next);
  return next;
}

export interface MpClientCallbacks {
  onStatus?: (status: MpConnectionStatus, detail?: string) => void;
  onWelcome?: (msg: Extract<ServerNetMessage, { type: 'welcome' }>) => void;
  onSnapshot?: (msg: Extract<ServerNetMessage, { type: 'snapshot' }>) => void;
  onPlayerJoin?: (player: NetPlayerState) => void;
  onPlayerLeave?: (playerId: string, name: string) => void;
  onVoxelDelta?: (delta: NetVoxelDelta, byPlayerId: string) => void;
  onCollapse?: (msg: Extract<ServerNetMessage, { type: 'collapse' }>) => void;
  onDoorToggle?: (door: NetDoorState, byPlayerId: string) => void;
  onContainerLock?: (containerId: string, byPlayerId: string | null, denied?: boolean) => void;
  onContainerUpdate?: (containerId: string, slots: Array<InventorySlotItem | null>, requestId?: string) => void;
  onLootPicked?: (lootId: string, byPlayerId: string, accepted: boolean) => void;
  onProjectile?: (proj: NetProjectileEvent) => void;
  onPlayerDamage?: (msg: Extract<ServerNetMessage, { type: 'player_damage' }>) => void;
  onSleepState?: (status: NetSleepStatus, wakeupHours?: number) => void;
  onPlayerRespawn?: (msg: Extract<ServerNetMessage, { type: 'player_respawn' }>) => void;
  onChat?: (speaker: string, text: string, colorHex: number) => void;
}

export class HighlineMpClient {
  private ws: WebSocket | null = null;
  private status: MpConnectionStatus = 'idle';
  private connectTimer = 0;
  private pingTimer = 0;
  private seq = 0;
  private pingMs = 0;
  private playerId: string | null = null;
  private serverUrl = '';
  private joinAddressLabel = '';
  private readonly callbacks: MpClientCallbacks;
  private readonly remotePlayers = new Map<string, NetPlayerState>();
  private readonly lockedContainers = new Map<string, string>();
  private readonly pendingInputs: Array<{ seq: number; x: number; y: number; z: number }> = [];
  private sleepStatus: NetSleepStatus | null = null;

  constructor(callbacks: MpClientCallbacks) {
    this.callbacks = callbacks;
  }

  getStatus(): MpConnectionStatus {
    return this.status;
  }

  getPlayerId(): string | null {
    return this.playerId;
  }

  getPingMs(): number {
    return Math.round(this.pingMs);
  }

  getServerUrl(): string {
    return this.serverUrl;
  }

  getJoinLabel(): string {
    return this.joinAddressLabel;
  }

  getRemotePlayers(): NetPlayerState[] {
    return Array.from(this.remotePlayers.values());
  }

  getPlayerCount(): number {
    return this.remotePlayers.size + (this.status === 'connected' ? 1 : 0);
  }

  getSleepStatus(): NetSleepStatus | null {
    return this.sleepStatus;
  }

  isContainerLockedByOther(containerId: string): boolean {
    const holder = this.lockedContainers.get(containerId);
    return Boolean(holder && holder !== this.playerId);
  }

  private setStatus(next: MpConnectionStatus, detail?: string): void {
    this.status = next;
    this.callbacks.onStatus?.(next, detail);
  }

  connect(opts: {
    address: string;
    playerName: string;
    outfitHex: number;
    playMode?: PlayMode;
    gear?: NetGearSignature;
    joinLabel?: string;
    timeoutMs?: number;
  }): void {
    this.disconnect(false);
    const url = normalizeServerUrl(opts.address);
    if (!url) {
      this.setStatus('error', 'Enter a valid server address (host:port or ws://...).');
      return;
    }

    this.serverUrl = url;
    this.joinAddressLabel = opts.joinLabel || opts.address.trim();
    this.setStatus('connecting', `Connecting to ${this.joinAddressLabel}...`);

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      const timeoutMs = opts.timeoutMs ?? 6000;
      this.connectTimer = window.setTimeout(() => {
        if (this.ws === ws && this.status === 'connecting') {
          this.setStatus('error', `Connection timed out (${Math.round(timeoutMs / 1000)}s).`);
          try {
            ws.close();
          } catch {
            // ignore
          }
          this.ws = null;
        }
      }, timeoutMs);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.send({
          type: 'hello',
          protocolVersion: MP_PROTOCOL_VERSION,
          name: sanitizePlayerName(opts.playerName),
          outfitHex: sanitizeOutfitHex(opts.outfitHex),
          playMode: opts.playMode ?? 'survival',
          ...(opts.gear ? { gear: opts.gear } : {}),
        });
      };

      ws.onmessage = (evt) => {
        if (this.ws !== ws) return;
        this.handleRawMessage(String(evt.data));
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        window.clearTimeout(this.connectTimer);
        if (this.status !== 'error') {
          this.setStatus('error', `Unable to reach ${this.joinAddressLabel}. Is the server running?`);
        }
      };

      ws.onclose = () => {
        window.clearTimeout(this.connectTimer);
        window.clearInterval(this.pingTimer);
        if (this.ws === ws) {
          this.ws = null;
          if (this.status === 'connected') {
            this.setStatus('disconnected', 'Disconnected from server.');
          } else if (this.status === 'connecting') {
            this.setStatus('error', `Server refused or closed connection (${this.joinAddressLabel}).`);
          }
        }
      };
    } catch (err) {
      this.setStatus('error', err instanceof Error ? err.message : 'Invalid server address.');
    }
  }

  private handleRawMessage(raw: string): void {
    let msg: ServerNetMessage;
    try {
      msg = JSON.parse(raw) as ServerNetMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'welcome': {
        window.clearTimeout(this.connectTimer);
        this.playerId = msg.playerId;
        this.remotePlayers.clear();
        for (const p of msg.players) {
          if (p.id !== msg.playerId) this.remotePlayers.set(p.id, p);
        }
        this.lockedContainers.clear();
        for (const lk of msg.lockedContainers) {
          this.lockedContainers.set(lk.containerId, lk.byPlayerId);
        }
        this.sleepStatus = msg.sleepStatus;
        this.setStatus('connected', `Joined ${msg.config.worldName}`);
        window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping', clientTimeMs: performance.now() });
        }, MP_PING_INTERVAL_MS);
        this.send({ type: 'ping', clientTimeMs: performance.now() });
        this.callbacks.onWelcome?.(msg);
        break;
      }

      case 'pong': {
        const rtt = performance.now() - msg.clientTimeMs;
        if (Number.isFinite(rtt) && rtt >= 0 && rtt < 5000) {
          this.pingMs = this.pingMs === 0 ? rtt : this.pingMs * 0.7 + rtt * 0.3;
        }
        break;
      }

      case 'snapshot': {
        // Reconcile pending local inputs up to server ack
        while (this.pendingInputs.length > 0 && this.pendingInputs[0].seq <= msg.localAckSeq) {
          this.pendingInputs.shift();
        }
        const seen = new Set<string>();
        for (const p of msg.players) {
          if (p.id === this.playerId) continue;
          seen.add(p.id);
          this.remotePlayers.set(p.id, p);
        }
        for (const rid of msg.removedPlayerIds) {
          this.remotePlayers.delete(rid);
        }
        this.sleepStatus = msg.sleepStatus;
        this.callbacks.onSnapshot?.(msg);
        break;
      }

      case 'player_join':
        if (msg.player.id !== this.playerId) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.callbacks.onPlayerJoin?.(msg.player);
        }
        break;

      case 'player_leave':
        this.remotePlayers.delete(msg.playerId);
        this.callbacks.onPlayerLeave?.(msg.playerId, msg.name);
        break;

      case 'voxel_delta':
        this.callbacks.onVoxelDelta?.(msg.delta, msg.byPlayerId);
        break;

      case 'collapse':
        this.callbacks.onCollapse?.(msg);
        break;

      case 'door_toggle':
        this.callbacks.onDoorToggle?.(msg.door, msg.byPlayerId);
        break;

      case 'container_lock':
        if (msg.byPlayerId) {
          this.lockedContainers.set(msg.containerId, msg.byPlayerId);
        } else {
          this.lockedContainers.delete(msg.containerId);
        }
        this.callbacks.onContainerLock?.(msg.containerId, msg.byPlayerId, msg.denied);
        break;

      case 'container_update':
        this.callbacks.onContainerUpdate?.(msg.containerId, msg.slots, msg.requestId);
        break;

      case 'loot_picked':
        this.callbacks.onLootPicked?.(msg.lootId, msg.byPlayerId, msg.accepted);
        break;

      case 'projectile':
        this.callbacks.onProjectile?.(msg.proj);
        break;

      case 'player_damage':
        this.callbacks.onPlayerDamage?.(msg);
        break;

      case 'sleep_state':
        this.sleepStatus = msg.status;
        this.callbacks.onSleepState?.(msg.status, msg.wakeupHours);
        break;

      case 'player_respawn':
        this.callbacks.onPlayerRespawn?.(msg);
        break;

      case 'chat':
        this.callbacks.onChat?.(msg.speaker, msg.text, msg.colorHex);
        break;

      case 'error':
        this.setStatus('error', msg.message);
        break;
    }
  }

  send(msg: ClientNetMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket race
    }
  }

  sendInput(state: Omit<Extract<ClientNetMessage, { type: 'input' }>, 'type' | 'seq'>): void {
    if (this.status !== 'connected') return;
    this.seq++;
    this.pendingInputs.push({ seq: this.seq, x: state.x, y: state.y, z: state.z });
    if (this.pendingInputs.length > 60) this.pendingInputs.shift();
    this.send({ type: 'input', seq: this.seq, ...state });
  }

  disconnect(emitStatus = true): void {
    window.clearTimeout(this.connectTimer);
    window.clearInterval(this.pingTimer);
    const prev = this.ws;
    this.ws = null;
    if (prev) {
      try {
        prev.close();
      } catch {
        // ignore
      }
    }
    this.playerId = null;
    this.remotePlayers.clear();
    this.lockedContainers.clear();
    this.pendingInputs.length = 0;
    this.sleepStatus = null;
    this.pingMs = 0;
    if (emitStatus) this.setStatus('idle');
  }
}

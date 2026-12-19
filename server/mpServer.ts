/**
 * Authoritative Crash-Proof Express + WebSocket Multiplayer Server
 *
 * - Runs a fixed 20 Hz simulation tick on top of the shared headless `src/sim/` engine.
 * - Authoritative seed, voxel deltas, structural collapses, doors, atomic container locks & loot,
 *   pickups, projectiles/ballistics, weather, day/time, sleep consensus, and multi-player AI.
 * - Strict input validation, message byte cap, per-client rate limiting, heartbeat timeout cleanup,
 *   interest-radius snapshot filtering, and zero uncaught crash paths.
 */

import type { IncomingMessage, Server as HttpServer } from 'node:http';
import os from 'node:os';
import type { Express, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { BLOCK_IDS } from '../src/sim/catalog';
import { createInitialCharacter, type CharacterState } from '../src/sim/character';
import { VOXEL_SIZE } from '../src/sim/voxelWorld';
import {
  spawnWyomingInfected,
  stepInfectedAI,
  type InfectedEntity,
} from '../src/sim/infected';
import type { InventorySlotItem } from '../src/sim/inventory';
import {
  ContainerLockManager,
  MP_HEARTBEAT_TIMEOUT_MS,
  MP_INTEREST_RADIUS_AI,
  MP_INTEREST_RADIUS_PLAYERS,
  MP_MAX_MESSAGE_BYTES,
  MP_MAX_PLAYERS_DEFAULT,
  MP_PROTOCOL_VERSION,
  MP_TICK_HZ,
  PLAYER_OUTFIT_COLORS,
  clampFinite,
  computeSleepConsensus,
  quantizePlayerState,
  round2,
  round3,
  sanitizeOutfitHex,
  sanitizePlayerName,
  validateClientMessage,
  type NetAiSnapshot,
  type NetDoorState,
  type NetPlayerState,
  type NetVoxelDelta,
  type NetWorldConfig,
  type ServerNetMessage,
} from '../src/sim/netProtocol';
import { spawnRaidersAtCamps, stepRaidersAI, type RaiderEntity } from '../src/sim/raiders';
import { solveStructuralCollapse } from '../src/sim/structuralPhysics';
import {
  generateWyomingWorld,
  stepClimate,
  type BiomeId,
  type ClimateState,
  type GeneratedWyomingWorld,
  type WeatherPreset,
} from '../src/sim/worldGen';

interface ServerClient {
  id: string;
  ws: WebSocket;
  joined: boolean;
  lastHeartbeatMs: number;
  msgWindowStartMs: number;
  msgCountInWindow: number;
  state: NetPlayerState;
  simChar: CharacterState;
  lastSentPlayersSig: Map<string, string>;
}

const VALID_BIOMES: ReadonlySet<BiomeId> = new Set([
  'conifer_forest',
  'sage_plains',
  'river_meadow',
  'red_badlands',
  'alpine_ridge',
  'frontier_town',
]);

const VALID_WEATHER: ReadonlySet<WeatherPreset> = new Set([
  'clear',
  'dawn',
  'noon',
  'fog',
  'chinook',
  'squall',
  'blizzard',
  'night',
  'full_moon',
]);

function getLanJoinAddresses(port: number): string[] {
  const out: string[] = [`localhost:${port}`];
  try {
    const nets = os.networkInterfaces();
    for (const ifList of Object.values(nets)) {
      if (!ifList) continue;
      for (const info of ifList) {
        if (info.family === 'IPv4' && !info.internal && info.address) {
          out.push(`${info.address}:${port}`);
        }
      }
    }
  } catch {
    // ignore network interface read errors
  }
  return Array.from(new Set(out));
}

function sendJson(ws: WebSocket, msg: ServerNetMessage): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // never crash server on broken pipe
  }
}

export interface HighlineMpServerHandle {
  wss: WebSocketServer;
  getStatus: () => {
    available: true;
    port: number;
    wsPath: string;
    playerCount: number;
    maxPlayers: number;
    seed: number;
    worldName: string;
    weatherPreset: WeatherPreset;
    startingBiome: BiomeId;
    uptimeSec: number;
    joinAddresses: string[];
  };
  configureWorld: (opts: Partial<NetWorldConfig>) => void;
  close: () => void;
}

export function attachMultiplayerServer(
  app: Express,
  httpServer: HttpServer,
  port: number,
  initialConfig?: Partial<NetWorldConfig>,
): HighlineMpServerHandle {
  const startedAtMs = Date.now();
  const wsPath = '/ws';

  let config: NetWorldConfig = {
    seed: initialConfig?.seed ?? 430720,
    weatherPreset: initialConfig?.weatherPreset ?? 'clear',
    startingBiome: initialConfig?.startingBiome ?? 'sage_plains',
    playMode: initialConfig?.playMode ?? 'survival',
    difficulty: initialConfig?.difficulty ?? 'frontier',
    worldName: (initialConfig?.worldName ?? 'Highline Valley').slice(0, 32),
    maxPlayers: Math.max(2, Math.min(32, initialConfig?.maxPlayers ?? MP_MAX_PLAYERS_DEFAULT)),
  };

  let genWorld!: GeneratedWyomingWorld;
  let climate!: ClimateState;
  let infected: InfectedEntity[] = [];
  let raiders: RaiderEntity[] = [];
  const voxelDeltas = new Map<string, NetVoxelDelta>();
  const doors = new Map<string, NetDoorState>();
  const pickedLootIds = new Set<string>();
  const containerStates = new Map<string, Array<InventorySlotItem | null>>();
  const lockManager = new ContainerLockManager();
  const clients = new Map<string, ServerClient>();
  let nextPlayerNum = 1;
  let tick = 0;
  let sleepFastForwarding = false;

  const initWorld = (nextCfg: NetWorldConfig) => {
    config = nextCfg;
    genWorld = generateWyomingWorld(config.seed, config.weatherPreset, config.startingBiome);
    climate = genWorld.climate;
    voxelDeltas.clear();
    doors.clear();
    pickedLootIds.clear();
    containerStates.clear();
    for (const c of genWorld.containers) {
      if (c.slots) {
        containerStates.set(c.id, c.slots.map((s) => (s ? { ...s } : null)));
      }
    }
    const diffHpMult =
      config.difficulty === 'scavenger' ? 0.8 : config.difficulty === 'hardcore' ? 1.25 : 1.0;
    infected = spawnWyomingInfected(
      genWorld.world,
      genWorld.spawn.x,
      genWorld.spawn.z,
      config.seed,
      diffHpMult,
    );
    const safeCamps = genWorld.raiderCamps
      .filter((c) => Math.hypot(c.x - genWorld.spawn.x, c.z - genWorld.spawn.z) >= 65)
      .map((c) => ({ x: c.x, z: c.z, count: 2 }));
    raiders = spawnRaidersAtCamps(genWorld.world, safeCamps, diffHpMult);
    sleepFastForwarding = false;
  };

  initWorld(config);

  const broadcast = (msg: ServerNetMessage, excludeId?: string) => {
    const encoded = JSON.stringify(msg);
    for (const client of clients.values()) {
      if (!client.joined || client.id === excludeId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(encoded);
        } catch {
          // ignore single client send failure
        }
      }
    }
  };

  const getSleepStatus = () => {
    const list = Array.from(clients.values())
      .filter((c) => c.joined)
      .map((c) => c.state);
    return computeSleepConsensus(list);
  };

  const disconnectClient = (client: ServerClient, reason = 'left') => {
    if (!clients.has(client.id)) return;
    clients.delete(client.id);
    const released = lockManager.releaseAllForPlayer(client.id);
    for (const cid of released) {
      broadcast({ type: 'container_lock', containerId: cid, byPlayerId: null });
    }
    if (client.joined) {
      broadcast({ type: 'player_leave', playerId: client.id, name: client.state.name });
      const status = getSleepStatus();
      sleepFastForwarding = status.fastForwarding;
      broadcast({ type: 'sleep_state', status });
      broadcast({
        type: 'chat',
        speaker: 'SERVER',
        text: `${client.state.name} ${reason}.`,
        colorHex: 0x9aa6b0,
      });
    }
    try {
      client.ws.terminate();
    } catch {
      // ignore
    }
  };

  const wss = new WebSocketServer({
    server: httpServer,
    path: wsPath,
    maxPayload: MP_MAX_MESSAGE_BYTES,
  });

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => {
    const joinedCount = Array.from(clients.values()).filter((c) => c.joined).length;
    if (joinedCount >= config.maxPlayers) {
      sendJson(ws, { type: 'error', code: 'server_full', message: 'Server is full.' });
      ws.close();
      return;
    }

    const id = `p_${nextPlayerNum++}_${Date.now().toString(36).slice(-4)}`;
    const defaultOutfit = PLAYER_OUTFIT_COLORS[(nextPlayerNum - 1) % PLAYER_OUTFIT_COLORS.length].hex;
    const sp = genWorld.spawn;
    const client: ServerClient = {
      id,
      ws,
      joined: false,
      lastHeartbeatMs: Date.now(),
      msgWindowStartMs: Date.now(),
      msgCountInWindow: 0,
      simChar: createInitialCharacter(sp.x, sp.y, sp.z, sp.yaw),
      state: {
        id,
        name: `Survivor ${nextPlayerNum - 1}`,
        outfitHex: defaultOutfit,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: sp.yaw,
        pitch: 0,
        stance: 'stand',
        anim: 'idle',
        heldItem: 'empty_hand',
        hp: 100,
        alive: true,
        sleeping: false,
        playMode: config.playMode,
        lastSeq: 0,
        pingMs: 0,
      },
      lastSentPlayersSig: new Map(),
    };
    clients.set(id, client);

    ws.on('pong', () => {
      client.lastHeartbeatMs = Date.now();
    });

    ws.on('message', (data: string | Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const now = Date.now();
        client.lastHeartbeatMs = now;
        if (now - client.msgWindowStartMs >= 1000) {
          client.msgWindowStartMs = now;
          client.msgCountInWindow = 0;
        }
        client.msgCountInWindow++;
        if (client.msgCountInWindow > 180) {
          return; // drop flood frames cleanly
        }

        const raw = typeof data === 'string' ? data : data.toString('utf8');
        const msg = validateClientMessage(raw);
        if (!msg) return;

        if (msg.type === 'ping') {
          sendJson(ws, { type: 'pong', clientTimeMs: msg.clientTimeMs, serverTimeMs: now });
          return;
        }

        if (msg.type === 'hello') {
          if (msg.protocolVersion !== MP_PROTOCOL_VERSION) {
            sendJson(ws, {
              type: 'error',
              code: 'version_mismatch',
              message: `Protocol mismatch (expected v${MP_PROTOCOL_VERSION}).`,
            });
            ws.close();
            return;
          }
          client.state.name = sanitizePlayerName(msg.name);
          client.state.outfitHex = sanitizeOutfitHex(msg.outfitHex);
          client.state.playMode = msg.playMode === 'creative' ? 'creative' : config.playMode;
          if (msg.gear) client.state.gear = msg.gear;
          client.joined = true;

          // Slight radial spawn offset so joining players don't stack inside each other
          const offsetAng = ((nextPlayerNum - 2) % 8) * (Math.PI / 4);
          const ox = sp.x + Math.cos(offsetAng) * (clients.size > 1 ? 1.8 : 0);
          const oz = sp.z + Math.sin(offsetAng) * (clients.size > 1 ? 1.8 : 0);
          const oy = genWorld.world.getGroundHeightAt(ox, oz) || sp.y;
          client.state.x = ox;
          client.state.y = oy;
          client.state.z = oz;
          client.simChar.x = ox;
          client.simChar.y = oy;
          client.simChar.z = oz;

          const containerStateList = Array.from(containerStates.entries()).map(([containerId, slots]) => ({
            containerId,
            slots,
          }));

          sendJson(ws, {
            type: 'welcome',
            playerId: id,
            serverTimeMs: now,
            tickHz: MP_TICK_HZ,
            config,
            timeOfDayHours: climate.timeOfDayHours,
            dayCount: climate.dayCount,
            weatherPreset: climate.preset,
            spawn: { x: ox, y: oy, z: oz, yaw: sp.yaw },
            players: Array.from(clients.values())
              .filter((c) => c.joined)
              .map((c) => quantizePlayerState(c.state)),
            voxelDeltas: Array.from(voxelDeltas.values()).slice(-4000),
            doors: Array.from(doors.values()),
            pickedLootIds: Array.from(pickedLootIds),
            containerStates: containerStateList,
            lockedContainers: lockManager.entries(),
            sleepStatus: getSleepStatus(),
          });

          broadcast(
            { type: 'player_join', player: quantizePlayerState(client.state) },
            id,
          );
          broadcast({
            type: 'chat',
            speaker: 'SERVER',
            text: `${client.state.name} joined the valley.`,
            colorHex: 0xd4a259,
          });
          return;
        }

        if (!client.joined) return;

        switch (msg.type) {
          case 'input': {
            // Sanity-clamp max step delta to reject teleport cheats while tolerating minor lag bursts
            const maxStep = client.state.playMode === 'creative' ? 28 : 14;
            const dStep = Math.hypot(msg.x - client.state.x, msg.z - client.state.z);
            if (dStep <= maxStep || !client.state.alive) {
              client.state.x = msg.x;
              client.state.y = msg.y;
              client.state.z = msg.z;
            }
            client.state.vx = msg.vx;
            client.state.vy = msg.vy;
            client.state.vz = msg.vz;
            client.state.yaw = msg.yaw;
            client.state.pitch = msg.pitch;
            client.state.stance = msg.stance;
            client.state.anim = client.state.sleeping ? 'sleep' : msg.alive ? msg.anim : 'dead';
            client.state.heldItem = msg.heldItem;
            client.state.hp = msg.hp;
            client.state.alive = msg.alive;
            if (msg.gear) client.state.gear = msg.gear;
            client.state.lastSeq = msg.seq;

            // Mirror into headless simulation CharacterState for multi-player AI
            client.simChar.x = client.state.x;
            client.simChar.y = client.state.y;
            client.simChar.z = client.state.z;
            client.simChar.yaw = client.state.yaw;
            client.simChar.stance = client.state.stance;
            client.simChar.bio.alive = client.state.alive;
            client.simChar.stealthVisibility =
              client.state.stance === 'prone' ? 0.38 : client.state.stance === 'crouch' ? 0.65 : 1.0;

            if (!client.state.alive && client.state.sleeping) {
              client.state.sleeping = false;
              const status = getSleepStatus();
              sleepFastForwarding = status.fastForwarding;
              broadcast({ type: 'sleep_state', status });
            }
            break;
          }

          case 'voxel_edit': {
            const d = Math.hypot(
              msg.vx * 0.5 - client.state.x,
              msg.vz * 0.5 - client.state.z,
            );
            if (d > 24) return; // reach check
            const key = `${msg.vx},${msg.vy},${msg.vz}`;
            const delta: NetVoxelDelta = {
              vx: msg.vx,
              vy: msg.vy,
              vz: msg.vz,
              blockId: msg.blockId,
            };
            genWorld.world.ensureColumn(Math.floor(msg.vx / 16), Math.floor(msg.vz / 16));
            genWorld.world.setBlock(msg.vx, msg.vy, msg.vz, msg.blockId, false);
            voxelDeltas.set(key, delta);
            broadcast({ type: 'voxel_delta', delta, byPlayerId: id });

            if (msg.blockId === BLOCK_IDS.AIR) {
              const collapse = solveStructuralCollapse(genWorld.world, [
                { vx: msg.vx, vy: msg.vy, vz: msg.vz },
              ]);
              const removedVoxels: Array<{ vx: number; vy: number; vz: number }> = [];
              for (const body of collapse.detachedBodies) {
                for (const cell of body.cells) {
                  const rv = {
                    vx: Math.floor((body.cx + cell.rx) / VOXEL_SIZE),
                    vy: Math.floor((body.cy + cell.ry) / VOXEL_SIZE),
                    vz: Math.floor((body.cz + cell.rz) / VOXEL_SIZE),
                  };
                  removedVoxels.push(rv);
                  voxelDeltas.set(`${rv.vx},${rv.vy},${rv.vz}`, {
                    vx: rv.vx,
                    vy: rv.vy,
                    vz: rv.vz,
                    blockId: BLOCK_IDS.AIR,
                  });
                }
              }
              if (removedVoxels.length > 0) {
                broadcast({
                  type: 'collapse',
                  event: {
                    sourceVx: msg.vx,
                    sourceVy: msg.vy,
                    sourceVz: msg.vz,
                    removedVoxels,
                  },
                });
              }
            }
            break;
          }

          case 'door_toggle': {
            const key = `${msg.vx},${msg.vy},${msg.vz}`;
            const door: NetDoorState = { vx: msg.vx, vy: msg.vy, vz: msg.vz, open: msg.open };
            doors.set(key, door);
            broadcast({ type: 'door_toggle', door, byPlayerId: id });
            break;
          }

          case 'container_open': {
            if (lockManager.tryLock(msg.containerId, id)) {
              broadcast({
                type: 'container_lock',
                containerId: msg.containerId,
                byPlayerId: id,
              });
              const curSlots = containerStates.get(msg.containerId);
              if (curSlots) {
                sendJson(ws, {
                  type: 'container_update',
                  containerId: msg.containerId,
                  slots: curSlots,
                });
              }
            } else {
              sendJson(ws, {
                type: 'container_lock',
                containerId: msg.containerId,
                byPlayerId: lockManager.getHolder(msg.containerId),
                denied: true,
              });
            }
            break;
          }

          case 'container_close': {
            if (lockManager.release(msg.containerId, id)) {
              broadcast({
                type: 'container_lock',
                containerId: msg.containerId,
                byPlayerId: null,
              });
            }
            break;
          }

          case 'container_transfer': {
            if (!lockManager.isLockedBy(msg.containerId, id)) return;
            const cur = containerStates.get(msg.containerId) ?? [];
            const next = [...cur];
            while (next.length <= msg.slotIndex) next.push(null);
            next[msg.slotIndex] = msg.nextSlot;
            containerStates.set(msg.containerId, next);
            broadcast({
              type: 'container_update',
              containerId: msg.containerId,
              slots: next,
              requestId: msg.requestId,
            });
            break;
          }

          case 'container_sync': {
            if (!lockManager.isLockedBy(msg.containerId, id)) return;
            containerStates.set(msg.containerId, [...msg.slots]);
            broadcast({
              type: 'container_update',
              containerId: msg.containerId,
              slots: msg.slots,
            });
            break;
          }

          case 'loot_pickup': {
            if (pickedLootIds.has(msg.lootId)) {
              sendJson(ws, {
                type: 'loot_picked',
                lootId: msg.lootId,
                byPlayerId: id,
                accepted: false,
              });
              return;
            }
            pickedLootIds.add(msg.lootId);
            broadcast({
              type: 'loot_picked',
              lootId: msg.lootId,
              byPlayerId: id,
              accepted: true,
            });
            break;
          }

          case 'projectile_fire': {
            const p = { ...msg.proj, ownerId: id };
            broadcast({ type: 'projectile', proj: p }, id);
            break;
          }

          case 'player_hit': {
            const target = clients.get(msg.targetId);
            if (!target || !target.joined || !target.state.alive || target.state.playMode === 'creative') {
              return;
            }
            const nextHp = Math.max(0, target.state.hp - msg.damage);
            target.state.hp = nextHp;
            if (nextHp <= 0) {
              target.state.alive = false;
              target.state.anim = 'dead';
              target.state.sleeping = false;
            }
            broadcast({
              type: 'player_damage',
              targetId: target.id,
              attackerId: id,
              damage: msg.damage,
              hp: nextHp,
              zone: msg.zone,
            });
            break;
          }

          case 'ai_damage': {
            if (msg.kind === 'infected') {
              const target = infected.find((inf) => inf.id === msg.id);
              if (target && target.alive) {
                target.hp = Math.max(0, target.hp - msg.damage);
                if (target.hp <= 0) target.alive = false;
              }
            } else {
              const target = raiders.find((r) => r.id === msg.id);
              if (target && target.alive) {
                target.hp = Math.max(0, target.hp - msg.damage);
                if (target.hp <= 0) target.alive = false;
              }
            }
            break;
          }

          case 'sleep_set': {
            client.state.sleeping = msg.sleeping && client.state.alive;
            client.state.anim = client.state.sleeping ? 'sleep' : 'idle';
            const status = getSleepStatus();
            sleepFastForwarding = status.fastForwarding;
            if (sleepFastForwarding) {
              // Advance morning to 06:30 immediately when ALL active living players sleep
              const nextDay = climate.timeOfDayHours >= 6.5 ? climate.dayCount + 1 : climate.dayCount;
              climate.dayCount = nextDay;
              climate.timeOfDayHours = 6.5;
              sleepFastForwarding = false;
              for (const c of clients.values()) {
                if (c.joined) {
                  c.state.sleeping = false;
                  if (c.state.alive) c.state.anim = 'idle';
                }
              }
              broadcast({
                type: 'sleep_state',
                status: getSleepStatus(),
                wakeupHours: 6.5,
              });
            } else {
              broadcast({ type: 'sleep_state', status });
            }
            break;
          }

          case 'respawn': {
            const ox = genWorld.spawn.x + (Math.random() - 0.5) * 3;
            const oz = genWorld.spawn.z + (Math.random() - 0.5) * 3;
            const oy = genWorld.world.getGroundHeightAt(ox, oz) || genWorld.spawn.y;
            client.state.x = ox;
            client.state.y = oy;
            client.state.z = oz;
            client.state.vx = 0;
            client.state.vy = 0;
            client.state.vz = 0;
            client.state.hp = 100;
            client.state.alive = true;
            client.state.sleeping = false;
            client.state.anim = 'idle';
            broadcast({
              type: 'player_respawn',
              playerId: id,
              x: ox,
              y: oy,
              z: oz,
              yaw: genWorld.spawn.yaw,
              hp: 100,
            });
            break;
          }

          case 'chat': {
            broadcast({
              type: 'chat',
              speaker: client.state.name,
              text: msg.text,
              colorHex: client.state.outfitHex,
            });
            break;
          }
        }
      } catch {
        // Crash-proof message guard: ignore malformed packet without tearing down server
      }
    });

    ws.on('close', () => {
      disconnectClient(client, 'disconnected');
    });

    ws.on('error', () => {
      disconnectClient(client, 'lost connection');
    });
  });

  // Fixed 20 Hz Authoritative Simulation & Snapshot Loop
  const tickIntervalMs = Math.round(1000 / MP_TICK_HZ);
  const dt = 1 / MP_TICK_HZ;
  const simTimer = setInterval(() => {
    try {
      tick++;
      const now = Date.now();

      // Heartbeat timeout sweep
      for (const c of Array.from(clients.values())) {
        if (now - c.lastHeartbeatMs > MP_HEARTBEAT_TIMEOUT_MS) {
          disconnectClient(c, 'timed out');
        } else if (tick % 40 === 0 && c.ws.readyState === WebSocket.OPEN) {
          try {
            c.ws.ping();
          } catch {
            // ignore
          }
        }
      }

      const activeClients = Array.from(clients.values()).filter((c) => c.joined);
      if (activeClients.length === 0) return;

      stepClimate(climate, dt * (sleepFastForwarding ? 20 : 1));

      // Multi-player AI targeting (evaluates all alive vulnerable players)
      const primary = activeClients.find((c) => c.state.alive)?.simChar ?? activeClients[0].simChar;
      const extras = activeClients
        .filter((c) => c.simChar !== primary && c.state.alive && c.state.playMode !== 'creative')
        .map((c) => c.simChar);

      stepInfectedAI(
        infected,
        primary,
        genWorld.world,
        climate,
        [],
        [],
        dt,
        activeClients.some((c) => c.state.alive && c.state.playMode !== 'creative'),
        1.0,
        raiders,
        [],
        extras,
      );

      stepRaidersAI(
        raiders,
        primary,
        genWorld.world,
        dt,
        activeClients.some((c) => c.state.alive && c.state.playMode !== 'creative'),
        0,
        infected,
        [],
        1.0,
        1.0,
        extras,
      );

      const sleepStatus = getSleepStatus();

      // Build compact interest-filtered snapshots per connected player
      for (const recipient of activeClients) {
        if (recipient.ws.readyState !== WebSocket.OPEN) continue;
        const rx = recipient.state.x;
        const rz = recipient.state.z;
        const rSq = MP_INTEREST_RADIUS_PLAYERS * MP_INTEREST_RADIUS_PLAYERS;
        const aiRSq = MP_INTEREST_RADIUS_AI * MP_INTEREST_RADIUS_AI;

        const playersOut: NetPlayerState[] = [];
        for (const p of activeClients) {
          if (p.id === recipient.id) continue;
          const dx = p.state.x - rx;
          const dz = p.state.z - rz;
          if (dx * dx + dz * dz <= rSq) {
            playersOut.push(quantizePlayerState(p.state));
          }
        }

        const aiOut: NetAiSnapshot[] = [];
        for (let i = 0; i < infected.length; i++) {
          const inf = infected[i];
          const dx = inf.x - rx;
          const dz = inf.z - rz;
          if (dx * dx + dz * dz <= aiRSq) {
            aiOut.push({
              id: inf.id,
              kind: 'infected',
              x: round2(inf.x),
              y: round2(inf.y),
              z: round2(inf.z),
              yaw: round3(inf.yaw),
              hp: Math.round(inf.hp),
              alive: inf.alive,
              state: inf.state,
            });
          }
        }
        for (let i = 0; i < raiders.length; i++) {
          const r = raiders[i];
          const dx = r.x - rx;
          const dz = r.z - rz;
          if (dx * dx + dz * dz <= aiRSq) {
            aiOut.push({
              id: r.id,
              kind: 'raider',
              x: round2(r.x),
              y: round2(r.y),
              z: round2(r.z),
              yaw: round3(r.yaw),
              hp: Math.round(r.hp),
              alive: r.alive,
              state: r.state,
            });
          }
        }

        sendJson(recipient.ws, {
          type: 'snapshot',
          tick,
          serverTimeMs: now,
          timeOfDayHours: round3(climate.timeOfDayHours),
          dayCount: climate.dayCount,
          weatherPreset: climate.preset,
          players: playersOut,
          removedPlayerIds: [],
          ai: aiOut,
          sleepStatus,
          localAckSeq: recipient.state.lastSeq,
        });
      }
    } catch {
      // Never allow a single bad tick to kill the multiplayer server
    }
  }, tickIntervalMs);

  const getStatus = () => ({
    available: true as const,
    port,
    wsPath,
    playerCount: Array.from(clients.values()).filter((c) => c.joined).length,
    maxPlayers: config.maxPlayers,
    seed: config.seed,
    worldName: config.worldName,
    weatherPreset: climate.preset,
    startingBiome: config.startingBiome,
    uptimeSec: Math.round((Date.now() - startedAtMs) / 1000),
    joinAddresses: getLanJoinAddresses(port),
  });

  const configureWorld = (opts: Partial<NetWorldConfig>) => {
    const nextCfg: NetWorldConfig = {
      seed:
        typeof opts.seed === 'number' && Number.isFinite(opts.seed)
          ? Math.floor(clampFinite(opts.seed, 1, 99999999, config.seed))
          : config.seed,
      weatherPreset: opts.weatherPreset && VALID_WEATHER.has(opts.weatherPreset)
        ? opts.weatherPreset
        : config.weatherPreset,
      startingBiome: opts.startingBiome && VALID_BIOMES.has(opts.startingBiome)
        ? opts.startingBiome
        : config.startingBiome,
      playMode: opts.playMode === 'creative' ? 'creative' : 'survival',
      difficulty:
        opts.difficulty === 'scavenger' || opts.difficulty === 'hardcore'
          ? opts.difficulty
          : 'frontier',
      worldName:
        typeof opts.worldName === 'string' && opts.worldName.trim()
          ? opts.worldName.trim().slice(0, 32)
          : config.worldName,
      maxPlayers: Math.max(2, Math.min(32, Math.floor(clampFinite(opts.maxPlayers, 2, 32, config.maxPlayers)))),
    };
    // Only reset world when zero players are actively joined (or explicit fresh host)
    const activeJoined = Array.from(clients.values()).filter((c) => c.joined);
    if (activeJoined.length === 0) {
      initWorld(nextCfg);
    } else {
      config.maxPlayers = nextCfg.maxPlayers;
      config.worldName = nextCfg.worldName;
    }
  };

  // HTTP management routes (strictly validated JSON payloads)
  app.get('/api/mp/status', (_req: Request, res: Response) => {
    res.json(getStatus());
  });

  app.post('/api/mp/host', (req: Request, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Partial<NetWorldConfig>;
    configureWorld(body);
    res.json(getStatus());
  });

  return {
    wss,
    getStatus,
    configureWorld,
    close: () => {
      clearInterval(simTimer);
      for (const c of Array.from(clients.values())) {
        try {
          c.ws.close();
        } catch {
          // ignore
        }
      }
      clients.clear();
      wss.close();
    },
  };
}

import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COMBO_DECAY_SECONDS,
  MAX_COMBO,
  VALID_SKIN_IDS,
  buildWavePlan,
  calculateKillScore,
  clampToArena,
  computePlayerStats,
  createDynamicDifficultyState,
  createInitialUpgrades,
  getDifficultyDef,
  getDynamicDifficultyMultipliers,
  getLevelById,
  getLevelForWave,
  getSkinById,
  pickEnemyArchetype,
  pickUpgradeChoices,
  segmentCircleIntersect,
  updateDynamicDifficulty,
  type DynamicDifficultyState,
  type WavePlan,
} from '../game/rules.ts';
import type {
  Difficulty,
  EnemyKind,
  LevelId,
  MultiplayerSnapshot,
  NetEnemyState,
  NetEvent,
  NetNodeState,
  NetPickupState,
  NetPilotState,
  NetProjectileState,
  OpenRoomSummary,
  PilotInputPayload,
  PlayerStats,
  RoomChatMessage,
  RoomLobbyPlayer,
  RoomLobbyState,
  RunSummary,
  SkinId,
  SquadStanding,
  UpgradeDef,
  UpgradeId,
} from '../game/types.ts';

const PILOT_COLORS = ['#f59e0b', '#38bdf8', '#34d399', '#fb7185'] as const;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 4;
const MAX_ROOMS = 200;
const TICK_RATE = 30;
const FIXED_DT = 1 / TICK_RATE;
const MAX_ATTACK_TOKENS = 5;

const VALID_DIFFICULTIES = new Set<Difficulty>(['cadet', 'standard', 'ace', 'overdrive', 'dynamic']);
const VALID_LEVELS = new Set<LevelId>([1, 2, 3]);

function isBossKind(kind: EnemyKind): boolean {
  return kind === 'titan' || kind === 'empress' || kind === 'dreadnought';
}

function getEnemyDisplayName(kind: EnemyKind): string {
  switch (kind) {
    case 'skirmisher':
      return 'Crimson Skirmisher';
    case 'lancer':
      return 'Sky Lancer';
    case 'bastion':
      return 'Aegis Bastion';
    case 'weaver':
      return 'Prism Weaver';
    case 'sniper':
      return 'Phantom Sniper';
    case 'bomber':
      return 'Volatile Bomber';
    case 'warden':
      return 'Support Warden';
    case 'titan':
      return 'Solar Titan';
    case 'empress':
      return 'Prism Empress';
    case 'dreadnought':
      return 'Void Dreadnought';
  }
}

function sanitizeCallsign(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 20);
  return clean.length >= 2 ? clean : fallback;
}

function clampFinite(val: unknown, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

interface ServerWingman {
  x: number;
  y: number;
  angle: number;
  fireCooldown: number;
  orbitOffset: number;
}

function sanitizeSkinId(raw: unknown): SkinId {
  return typeof raw === 'string' && VALID_SKIN_IDS.has(raw as SkinId) ? (raw as SkinId) : 'solar_default';
}

interface ServerPilot {
  id: string;
  token: string;
  slot: number;
  name: string;
  color: string;
  skin: SkinId;
  ready: boolean;
  connected: boolean;
  ws: WebSocket | null;

  // Input state
  ix: number;
  iy: number;
  angle: number;
  firing: boolean;
  dashBuffer: number;
  novaBuffer: number;

  // Simulation state
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  invulnTimer: number;
  fireCooldown: number;
  dashCooldownTimer: number;
  dashActiveTimer: number;
  dashDirX: number;
  dashDirY: number;
  novaCharge: number;
  boostTimer: number;
  alive: boolean;
  reviveProgress: number;

  upgrades: Record<UpgradeId, number>;
  stats: PlayerStats;
  wingmen: ServerWingman[];
  pendingChoices: UpgradeDef[];
  selectedUpgrade: UpgradeId | null;

  score: number;
  combo: number;
  comboTimer: number;
  kills: number;
  reflected: number;
  closeCalls: number;
  closeCallCooldown: number;
  damageTaken: number;
  waveDamageTaken: number;
}

interface ServerEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  scoreValue: number;
  hitFlash: number;
  state: 'chase' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  cooldown: number;
  hasToken: boolean;
  aimX: number;
  aimY: number;
  koDuration: number;
  phaseOffset: number;
  shieldAngle: number;
  healTargetId: number | null;
}

interface ServerProjectile {
  id: number;
  fromPlayer: boolean;
  ownerId: string | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  pierce: number;
  reflected: boolean;
  grazedBy?: Set<string>;
}

interface ServerPickup {
  id: number;
  kind: 'orb' | 'repair';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface ServerArenaNode {
  x: number;
  y: number;
  radius: number;
  cooldown: number;
}

interface RoomInstance {
  code: string;
  phase: 'lobby' | 'playing' | 'upgrade' | 'gameover';
  difficulty: Difficulty;
  levelId: LevelId;
  activeLevelId: LevelId;
  targetVictoryWave: number;
  hostId: string;
  isPrivate: boolean;
  chatMessages: RoomChatMessage[];
  players: Map<string, ServerPilot>;
  createdAt: number;
  lastActivityAt: number;

  tick: number;
  tickTimer: NodeJS.Timeout | null;
  upgradeTimeout: NodeJS.Timeout | null;

  wave: number;
  wavePlan: WavePlan;
  waveSpawnRemaining: number;
  waveSpawnTimer: number;
  bossSpawnedForWave: boolean;
  waveClearDelay: number;
  runElapsed: number;
  lastDamageSource: string;
  botScore: number;
  dynamicState: DynamicDifficultyState;

  enemies: ServerEnemy[];
  projectiles: ServerProjectile[];
  pickups: ServerPickup[];
  nodes: ServerArenaNode[];
  events: NetEvent[];

  nextEnemyId: number;
  nextProjId: number;
  nextPickupId: number;
}

export interface MultiplayerCoordinatorOptions {
  verifyAuthToken?: (token: string) => { uid: string; username: string } | null;
  areFriends?: (aUsername: string, bUsername: string) => boolean;
}

export class MultiplayerCoordinator {
  private rooms = new Map<string, RoomInstance>();
  private socketMeta = new WeakMap<WebSocket, { roomCode: string | null; pilotId: string | null }>();
  private presenceSockets = new Map<string, Set<WebSocket>>();
  private socketUsername = new WeakMap<WebSocket, string>();
  private verifyAuthToken?: (token: string) => { uid: string; username: string } | null;
  private areFriends?: (aUsername: string, bUsername: string) => boolean;
  private wss: WebSocketServer;
  private cleanupTimer: NodeJS.Timeout;

  constructor(options: MultiplayerCoordinatorOptions = {}) {
    this.verifyAuthToken = options.verifyAuthToken;
    this.areFriends = options.areFriends;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
    this.wss.on('connection', (ws) => this.handleConnection(ws));
    this.cleanupTimer = setInterval(() => this.pruneIdleRooms(), 30_000);
    this.cleanupTimer.unref?.();
  }

  getPilotPresence(username: string): { online: boolean; inRoomCode: string | null } {
    const key = username.trim().toLowerCase();
    if (!key) return { online: false, inRoomCode: null };
    const sockets = this.presenceSockets.get(key);
    let online = false;
    let inRoomCode: string | null = null;
    if (sockets) {
      for (const s of sockets) {
        if (s.readyState === WebSocket.OPEN) {
          online = true;
          const meta = this.socketMeta.get(s);
          if (meta?.roomCode && !inRoomCode) {
            const room = this.rooms.get(meta.roomCode);
            if (room && room.phase === 'lobby' && room.players.size < MAX_PLAYERS) {
              inRoomCode = room.code;
            }
          }
        }
      }
    }
    if (!inRoomCode) {
      for (const room of this.rooms.values()) {
        if (room.phase !== 'lobby' || room.players.size >= MAX_PLAYERS) continue;
        for (const p of room.players.values()) {
          if (p.connected && p.name.trim().toLowerCase() === key) {
            online = true;
            inRoomCode = room.code;
            break;
          }
        }
        if (inRoomCode) break;
      }
    }
    return { online, inRoomCode };
  }

  private unregisterPresence(ws: WebSocket): void {
    const prev = this.socketUsername.get(ws);
    if (prev) {
      const key = prev.toLowerCase();
      const set = this.presenceSockets.get(key);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          this.presenceSockets.delete(key);
        }
      }
      this.socketUsername.delete(ws);
    }
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = req.url || '';
    if (!url.startsWith('/ws')) {
      socket.destroy();
      return;
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.wss.emit('connection', ws, req);
    });
  }

  listOpenRooms(): OpenRoomSummary[] {
    const list: OpenRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
      if (room.phase === 'lobby' && connectedPlayers.length > 0 && connectedPlayers.length < MAX_PLAYERS) {
        const host = room.players.get(room.hostId);
        list.push({
          code: room.code,
          hostName: host?.name || connectedPlayers[0].name,
          playerCount: connectedPlayers.length,
          maxPlayers: MAX_PLAYERS,
          difficulty: room.difficulty,
          levelId: room.levelId,
        });
      }
    }
    return list.slice(0, 12);
  }

  getRoomSummary(codeRaw: string): OpenRoomSummary | null {
    const code = codeRaw.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return null;
    const host = room.players.get(room.hostId);
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    return {
      code: room.code,
      hostName: host?.name || 'Host Pilot',
      playerCount: connectedCount,
      maxPlayers: MAX_PLAYERS,
      difficulty: room.difficulty,
      levelId: room.levelId,
    };
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  }

  private handleConnection(ws: WebSocket): void {
    this.socketMeta.set(ws, { roomCode: null, pilotId: null });
    let msgCount = 0;
    let windowStart = Date.now();

    ws.on('message', (raw) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        msgCount = 0;
      }
      msgCount += 1;
      if (msgCount > 90) {
        return; // Rate-limit spam
      }

      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(raw.toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return;
        msg = parsed as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      this.routeMessage(ws, type, msg);
    });

    ws.on('close', () => {
      this.handleDisconnect(ws);
    });

    ws.on('error', () => {
      this.handleDisconnect(ws);
    });
  }

  private send(ws: WebSocket | null, payload: unknown): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket error
    }
  }

  private routeMessage(ws: WebSocket, type: string, msg: Record<string, unknown>): void {
    if (type === 'ping') {
      this.send(ws, { type: 'pong', t: Date.now() });
      return;
    }

    if (type === 'presence:register') {
      const token = typeof msg.authToken === 'string' ? msg.authToken.trim() : '';
      const verified = token && this.verifyAuthToken ? this.verifyAuthToken(token) : null;
      if (verified?.username) {
        this.unregisterPresence(ws);
        this.socketUsername.set(ws, verified.username);
        const key = verified.username.toLowerCase();
        let set = this.presenceSockets.get(key);
        if (!set) {
          set = new Set();
          this.presenceSockets.set(key, set);
        }
        set.add(ws);
        this.send(ws, { type: 'presence:registered', username: verified.username });
      }
      return;
    }

    if (type === 'presence:unregister') {
      this.unregisterPresence(ws);
      return;
    }

    if (type === 'room:create') {
      this.handleCreateRoom(ws, msg);
      return;
    }

    if (type === 'room:join') {
      this.handleJoinRoom(ws, msg);
      return;
    }

    const meta = this.socketMeta.get(ws);
    if (!meta || !meta.roomCode || !meta.pilotId) {
      if (type !== 'room:leave') {
        this.send(ws, { type: 'room:error', error: 'Not currently in a squadron room.' });
      }
      return;
    }

    const room = this.rooms.get(meta.roomCode);
    if (!room) {
      this.send(ws, { type: 'room:error', error: 'Room session expired.' });
      return;
    }
    const pilot = room.players.get(meta.pilotId);
    if (!pilot) return;

    room.lastActivityAt = Date.now();

    switch (type) {
      case 'room:leave':
        this.removePilotFromRoom(room, pilot.id);
        this.socketMeta.set(ws, { roomCode: null, pilotId: null });
        this.send(ws, { type: 'room:left' });
        break;
      case 'room:ready':
        if (room.phase === 'lobby') {
          pilot.ready = typeof msg.ready === 'boolean' ? msg.ready : !pilot.ready;
          this.broadcastLobby(room);
        }
        break;
      case 'room:skin':
        pilot.skin = sanitizeSkinId(msg.skin);
        pilot.stats = computePlayerStats(pilot.upgrades, room.difficulty, pilot.skin);
        if (room.phase === 'lobby') {
          this.broadcastLobby(room);
        }
        break;
      case 'room:settings':
        if (room.phase === 'lobby' && room.hostId === pilot.id) {
          if (typeof msg.difficulty === 'string' && VALID_DIFFICULTIES.has(msg.difficulty as Difficulty)) {
            room.difficulty = msg.difficulty as Difficulty;
          }
          if (VALID_LEVELS.has(msg.levelId as LevelId)) {
            room.levelId = msg.levelId as LevelId;
          }
          if (typeof msg.isPrivate === 'boolean') {
            room.isPrivate = msg.isPrivate;
          }
          this.broadcastLobby(room);
        }
        break;
      case 'room:chat': {
        const rawText = typeof msg.text === 'string' ? msg.text : '';
        const cleanText = rawText.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
        if (!cleanText) break;
        room.chatMessages.push({
          id: crypto.randomUUID(),
          sender: pilot.name,
          text: cleanText,
          sentAt: new Date().toISOString(),
        });
        if (room.chatMessages.length > 30) {
          room.chatMessages = room.chatMessages.slice(-30);
        }
        this.broadcastLobby(room);
        break;
      }
      case 'friend:invite': {
        const targetRaw = typeof msg.targetUsername === 'string' ? msg.targetUsername.trim() : '';
        const senderVerified = this.socketUsername.get(ws);
        if (!targetRaw || !senderVerified) {
          this.send(ws, {
            type: 'friend:invite_result',
            ok: false,
            targetUsername: targetRaw,
            error: 'Sign in with a pilot account to send direct friend invites.',
          });
          break;
        }
        if (this.areFriends && !this.areFriends(senderVerified, targetRaw)) {
          this.send(ws, {
            type: 'friend:invite_result',
            ok: false,
            targetUsername: targetRaw,
            error: 'You can only send direct invites to accepted friends.',
          });
          break;
        }
        const sockets = this.presenceSockets.get(targetRaw.toLowerCase());
        let delivered = 0;
        if (sockets) {
          const invitePayload = {
            type: 'friend:invited',
            invite: {
              fromUsername: senderVerified,
              roomCode: room.code,
              levelId: room.levelId,
              difficulty: room.difficulty,
              receivedAt: new Date().toISOString(),
            },
          };
          for (const targetWs of sockets) {
            if (targetWs.readyState === WebSocket.OPEN) {
              this.send(targetWs, invitePayload);
              delivered++;
            }
          }
        }
        this.send(ws, {
          type: 'friend:invite_result',
          ok: delivered > 0,
          targetUsername: targetRaw,
          error: delivered > 0 ? undefined : `${targetRaw} is not currently online in Solar Wing.`,
        });
        break;
      }
      case 'room:start':
        if (room.hostId === pilot.id && (room.phase === 'lobby' || room.phase === 'gameover')) {
          this.startMatch(room);
        }
        break;
      case 'room:return_lobby':
        if (room.hostId === pilot.id) {
          this.stopSimulation(room);
          room.phase = 'lobby';
          for (const p of room.players.values()) {
            p.ready = p.id === room.hostId;
          }
          this.broadcastLobby(room);
        }
        break;
      case 'pilot:input':
        if (room.phase === 'playing' && pilot.alive) {
          this.applyPilotInput(pilot, msg.input as PilotInputPayload | undefined);
        }
        break;
      case 'pilot:upgrade':
        if (room.phase === 'upgrade' && typeof msg.upgradeId === 'string') {
          this.applyUpgradeSelection(room, pilot, msg.upgradeId as UpgradeId);
        }
        break;
      default:
        break;
    }
  }

  private handleCreateRoom(ws: WebSocket, msg: Record<string, unknown>): void {
    this.detachCurrentSocket(ws);
    if (this.rooms.size >= MAX_ROOMS) {
      this.pruneIdleRooms();
      if (this.rooms.size >= MAX_ROOMS) {
        this.send(ws, { type: 'room:error', error: 'Server room capacity reached. Try again shortly.' });
        return;
      }
    }

    const difficulty: Difficulty =
      typeof msg.difficulty === 'string' && VALID_DIFFICULTIES.has(msg.difficulty as Difficulty)
        ? (msg.difficulty as Difficulty)
        : 'standard';
    const levelId: LevelId = VALID_LEVELS.has(msg.levelId as LevelId) ? (msg.levelId as LevelId) : 1;
    const callsign = sanitizeCallsign(msg.callsign, 'Solar Lead');
    const skin = sanitizeSkinId(msg.skin);
    const isPrivate = Boolean(msg.isPrivate);

    const code = this.generateRoomCode();
    const pilotId = crypto.randomUUID();
    const pilotToken = crypto.randomBytes(16).toString('hex');
    const levelDef = getLevelById(levelId);

    const pilot = this.createServerPilot(pilotId, pilotToken, 0, callsign, skin, difficulty, ws, true);
    const players = new Map<string, ServerPilot>();
    players.set(pilotId, pilot);

    const room: RoomInstance = {
      code,
      phase: 'lobby',
      difficulty,
      levelId,
      activeLevelId: levelId,
      targetVictoryWave: levelDef.endWave,
      hostId: pilotId,
      isPrivate,
      chatMessages: [],
      players,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      tick: 0,
      tickTimer: null,
      upgradeTimeout: null,
      wave: levelDef.startWave,
      wavePlan: buildWavePlan(levelDef.startWave, difficulty),
      waveSpawnRemaining: 0,
      waveSpawnTimer: 0,
      bossSpawnedForWave: false,
      waveClearDelay: 0,
      runElapsed: 0,
      lastDamageSource: getEnemyDisplayName(levelDef.bossKind),
      botScore: 150,
      dynamicState: createDynamicDifficultyState(),
      enemies: [],
      projectiles: [],
      pickups: [],
      nodes: [],
      events: [],
      nextEnemyId: 1,
      nextProjId: 1,
      nextPickupId: 1,
    };

    this.rooms.set(code, room);
    this.socketMeta.set(ws, { roomCode: code, pilotId });
    this.send(ws, {
      type: 'room:joined',
      pilotId,
      pilotToken,
      lobby: this.serializeLobby(room),
    });
  }

  private handleJoinRoom(ws: WebSocket, msg: Record<string, unknown>): void {
    const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
    if (!code || code.length < 4 || code.length > 8) {
      this.send(ws, { type: 'room:error', error: 'Enter a valid 5-character room code.' });
      return;
    }

    const room = this.rooms.get(code);
    if (!room) {
      this.send(ws, { type: 'room:error', error: `Room "${code}" was not found.` });
      return;
    }

    // Check reconnect token first
    const token = typeof msg.pilotToken === 'string' ? msg.pilotToken : '';
    if (token) {
      for (const existing of room.players.values()) {
        if (existing.token === token) {
          this.detachCurrentSocket(ws);
          existing.ws = ws;
          existing.connected = true;
          room.lastActivityAt = Date.now();
          this.socketMeta.set(ws, { roomCode: room.code, pilotId: existing.id });
          this.send(ws, {
            type: 'room:joined',
            pilotId: existing.id,
            pilotToken: existing.token,
            lobby: this.serializeLobby(room),
            snapshot: room.phase === 'playing' || room.phase === 'upgrade' ? this.buildSnapshot(room) : undefined,
          });
          if (room.phase === 'upgrade' && existing.pendingChoices.length > 0 && !existing.selectedUpgrade) {
            this.send(ws, {
              type: 'game:upgrade',
              wave: room.wave,
              choices: existing.pendingChoices,
              upgrades: existing.upgrades,
            });
          }
          this.broadcastLobby(room);
          return;
        }
      }
    }

    if (room.phase !== 'lobby') {
      this.send(ws, { type: 'room:error', error: 'That squadron is already mid-flight.' });
      return;
    }

    if (room.players.size >= MAX_PLAYERS) {
      this.send(ws, { type: 'room:error', error: 'Squadron room is full (4/4 pilots).' });
      return;
    }

    this.detachCurrentSocket(ws);

    const usedSlots = new Set(Array.from(room.players.values()).map((p) => p.slot));
    let slot = 0;
    while (usedSlots.has(slot) && slot < MAX_PLAYERS) slot++;
    if (slot >= MAX_PLAYERS) {
      this.send(ws, { type: 'room:error', error: 'No pilot slots available.' });
      return;
    }

    const callsign = sanitizeCallsign(msg.callsign, `Wing ${slot + 1}`);
    const skin = sanitizeSkinId(msg.skin);
    const pilotId = crypto.randomUUID();
    const pilotToken = crypto.randomBytes(16).toString('hex');
    const pilot = this.createServerPilot(pilotId, pilotToken, slot, callsign, skin, room.difficulty, ws, false);
    room.players.set(pilotId, pilot);
    room.lastActivityAt = Date.now();
    this.socketMeta.set(ws, { roomCode: room.code, pilotId });

    this.send(ws, {
      type: 'room:joined',
      pilotId,
      pilotToken,
      lobby: this.serializeLobby(room),
    });
    this.broadcastLobby(room);
  }

  private detachCurrentSocket(ws: WebSocket): void {
    const meta = this.socketMeta.get(ws);
    if (meta && meta.roomCode && meta.pilotId) {
      const room = this.rooms.get(meta.roomCode);
      if (room) {
        this.removePilotFromRoom(room, meta.pilotId);
      }
      this.socketMeta.set(ws, { roomCode: null, pilotId: null });
    }
  }

  private handleDisconnect(ws: WebSocket): void {
    this.unregisterPresence(ws);
    const meta = this.socketMeta.get(ws);
    if (!meta || !meta.roomCode || !meta.pilotId) return;
    const room = this.rooms.get(meta.roomCode);
    this.socketMeta.set(ws, { roomCode: null, pilotId: null });
    if (!room) return;
    const pilot = room.players.get(meta.pilotId);
    if (!pilot) return;

    pilot.ws = null;
    pilot.connected = false;
    pilot.ix = 0;
    pilot.iy = 0;
    pilot.firing = false;

    if (room.phase === 'lobby') {
      this.removePilotFromRoom(room, pilot.id);
      return;
    }

    // During active flight, allow reconnection unless everyone is disconnected
    const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
    if (!anyConnected) {
      this.stopSimulation(room);
      this.rooms.delete(room.code);
      return;
    }

    if (room.hostId === pilot.id) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected);
      if (nextHost) room.hostId = nextHost.id;
    }

    // Check if all remaining connected pilots are down
    const anyAliveConnected = Array.from(room.players.values()).some((p) => p.connected && p.alive);
    if (!anyAliveConnected && room.phase === 'playing') {
      this.finalizeMatch(room, 'defeat');
      return;
    }

    this.broadcastLobby(room);
  }

  private removePilotFromRoom(room: RoomInstance, pilotId: string): void {
    room.players.delete(pilotId);
    if (room.players.size === 0) {
      this.stopSimulation(room);
      this.rooms.delete(room.code);
      return;
    }
    if (room.hostId === pilotId) {
      const nextHost = Array.from(room.players.values()).find((p) => p.connected) || Array.from(room.players.values())[0];
      if (nextHost) {
        room.hostId = nextHost.id;
        nextHost.ready = true;
      }
    }
    this.broadcastLobby(room);
  }

  private createServerPilot(
    id: string,
    token: string,
    slot: number,
    name: string,
    skin: SkinId,
    difficulty: Difficulty,
    ws: WebSocket,
    ready: boolean
  ): ServerPilot {
    const upgrades = createInitialUpgrades();
    const stats = computePlayerStats(upgrades, difficulty, skin);
    return {
      id,
      token,
      slot,
      name,
      color: PILOT_COLORS[slot % PILOT_COLORS.length],
      skin,
      ready,
      connected: true,
      ws,
      ix: 0,
      iy: 0,
      angle: 0,
      firing: false,
      dashBuffer: 0,
      novaBuffer: 0,
      x: (slot - 1.5) * 65,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 16,
      hp: stats.maxHp,
      invulnTimer: 1.8 + stats.invulnBonus,
      fireCooldown: 0,
      dashCooldownTimer: 0,
      dashActiveTimer: 0,
      dashDirX: 1,
      dashDirY: 0,
      novaCharge: stats.startingNovaCharge,
      boostTimer: 0,
      alive: true,
      reviveProgress: 0,
      upgrades,
      stats,
      wingmen: [],
      pendingChoices: [],
      selectedUpgrade: null,
      score: 0,
      combo: 1,
      comboTimer: 0,
      kills: 0,
      reflected: 0,
      closeCalls: 0,
      closeCallCooldown: 0,
      damageTaken: 0,
      waveDamageTaken: 0,
    };
  }

  private serializeLobby(room: RoomInstance): RoomLobbyState {
    const players: RoomLobbyPlayer[] = Array.from(room.players.values())
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        skin: p.skin,
        ready: p.ready,
        isHost: p.id === room.hostId,
        connected: p.connected,
      }));
    return {
      code: room.code,
      phase: room.phase,
      difficulty: room.difficulty,
      levelId: room.levelId,
      hostId: room.hostId,
      players,
      maxPlayers: MAX_PLAYERS,
      isPrivate: room.isPrivate,
      chatMessages: room.chatMessages.slice(-30),
    };
  }

  private broadcastLobby(room: RoomInstance): void {
    const lobby = this.serializeLobby(room);
    for (const p of room.players.values()) {
      this.send(p.ws, { type: 'room:state', lobby });
    }
  }

  private applyPilotInput(pilot: ServerPilot, input?: PilotInputPayload): void {
    if (!input || typeof input !== 'object') return;
    let ix = clampFinite(input.ix, -1, 1, 0);
    let iy = clampFinite(input.iy, -1, 1, 0);
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    pilot.ix = ix;
    pilot.iy = iy;
    pilot.angle = clampFinite(input.angle, -Math.PI * 2, Math.PI * 2, pilot.angle);
    pilot.firing = Boolean(input.fire);
    if (input.dash) pilot.dashBuffer = 0.16;
    if (input.nova) pilot.novaBuffer = 0.16;
  }

  private stopSimulation(room: RoomInstance): void {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
    if (room.upgradeTimeout) {
      clearTimeout(room.upgradeTimeout);
      room.upgradeTimeout = null;
    }
  }

  private syncPilotWingmen(pilot: ServerPilot): void {
    const target = pilot.stats.wingmanCount;
    while (pilot.wingmen.length < target) {
      const idx = pilot.wingmen.length;
      pilot.wingmen.push({
        x: pilot.x + (idx === 0 ? -36 : 36),
        y: pilot.y + 20,
        angle: pilot.angle,
        fireCooldown: 0.2 * idx,
        orbitOffset: (idx * Math.PI * 2) / Math.max(1, target),
      });
    }
    if (pilot.wingmen.length > target) {
      pilot.wingmen.length = target;
    }
  }

  private setupNodes(room: RoomInstance, levelId: LevelId): void {
    if (levelId === 1) {
      room.nodes = [];
      return;
    }
    const r = levelId === 2 ? 36 : 24;
    room.nodes = [
      { x: -520, y: -290, radius: r, cooldown: 0 },
      { x: 520, y: -290, radius: r, cooldown: 0 },
      { x: -520, y: 290, radius: r, cooldown: 0 },
      { x: 520, y: 290, radius: r, cooldown: 0 },
    ];
  }

  private startMatch(room: RoomInstance): void {
    this.stopSimulation(room);
    const levelDef = getLevelById(room.levelId);
    room.phase = 'playing';
    room.activeLevelId = levelDef.id;
    room.targetVictoryWave = levelDef.endWave;
    room.tick = 0;
    room.runElapsed = 0;
    room.enemies = [];
    room.projectiles = [];
    room.pickups = [];
    room.events = [];
    room.nextEnemyId = 1;
    room.nextProjId = 1;
    room.nextPickupId = 1;
    room.lastDamageSource = getEnemyDisplayName(levelDef.bossKind);
    room.botScore = 150;
    room.dynamicState = createDynamicDifficultyState();

    // Reset all connected pilots
    const pilots = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
    pilots.forEach((p, idx) => {
      if (!p.connected) {
        room.players.delete(p.id);
        return;
      }
      p.upgrades = createInitialUpgrades();
      p.stats = computePlayerStats(p.upgrades, room.difficulty, p.skin);
      p.x = (idx - (pilots.length - 1) * 0.5) * 90;
      p.y = 0;
      p.vx = 0;
      p.vy = 0;
      p.hp = p.stats.maxHp;
      p.invulnTimer = 2.0 + p.stats.invulnBonus;
      p.fireCooldown = 0;
      p.dashCooldownTimer = 0;
      p.dashActiveTimer = 0;
      p.novaCharge = p.stats.startingNovaCharge;
      p.boostTimer = 0;
      p.alive = true;
      p.reviveProgress = 0;
      p.score = 0;
      p.combo = 1;
      p.comboTimer = 0;
      p.kills = 0;
      p.reflected = 0;
      p.damageTaken = 0;
      p.waveDamageTaken = 0;
      p.pendingChoices = [];
      p.selectedUpgrade = null;
      p.wingmen = [];
      this.syncPilotWingmen(p);
    });

    this.setupNodes(room, levelDef.id);
    this.startWave(room, levelDef.startWave);

    const lobby = this.serializeLobby(room);
    const initialSnapshot = this.buildSnapshot(room);
    for (const p of room.players.values()) {
      this.send(p.ws, {
        type: 'game:started',
        lobby,
        snapshot: initialSnapshot,
      });
    }

    room.tickTimer = setInterval(() => this.stepRoom(room), 1000 / TICK_RATE);
  }

  private startWave(room: RoomInstance, waveNum: number): void {
    room.wave = waveNum;
    const waveLevel = getLevelForWave(waveNum);
    if (waveLevel.id !== room.activeLevelId) {
      room.activeLevelId = waveLevel.id;
      this.setupNodes(room, waveLevel.id);
    }

    const connectedCount = Math.max(1, Array.from(room.players.values()).filter((p) => p.connected).length);
    room.wavePlan = buildWavePlan(waveNum, room.difficulty);
    room.waveSpawnRemaining = Math.round(room.wavePlan.spawnBudget * (1 + 0.45 * (connectedCount - 1)));
    room.waveSpawnTimer = waveNum === 1 ? 1.4 : 0.8;
    room.bossSpawnedForWave = false;
    room.waveClearDelay = 0;
    room.botScore += 180 * waveNum;

    for (const p of room.players.values()) {
      p.waveDamageTaken = 0;
      if (waveNum > 1 && p.alive && p.stats.hullRegenPerWave > 0 && p.hp < p.stats.maxHp) {
        p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.hullRegenPerWave);
      }
      if (!p.alive && p.connected) {
        p.alive = true;
        p.hp = Math.min(p.stats.maxHp, 2);
        p.invulnTimer = 2.0;
        p.reviveProgress = 0;
        room.events.push({ type: 'revive', x: p.x, y: p.y, playerId: p.id, text: `${p.name} RECOVERED` });
      }
    }

    room.events.push({
      type: 'callout',
      x: 0,
      y: -70,
      color: waveLevel.accent,
      text: `${waveLevel.name.toUpperCase()} · WAVE ${waveNum}`,
    });
  }

  private stepRoom(room: RoomInstance): void {
    if (room.phase !== 'playing') return;
    const dt = FIXED_DT;
    room.tick += 1;
    room.runElapsed += dt;

    this.updatePilots(room, dt);
    if (room.difficulty === 'dynamic') {
      const prevTier = room.dynamicState.tier;
      const aliveCombos = Array.from(room.players.values())
        .filter((pl) => pl.connected && pl.alive)
        .map((pl) => pl.combo);
      const peakCombo = aliveCombos.length > 0 ? Math.max(...aliveCombos) : 1;
      const dynRes = updateDynamicDifficulty(room.dynamicState, peakCombo, dt);
      room.dynamicState = dynRes.state;
      if (dynRes.escalated) {
        const prevMult = getDynamicDifficultyMultipliers(prevTier);
        const nextMult = getDynamicDifficultyMultipliers(room.dynamicState.tier);
        const ratio = nextMult.hpMultiplier / Math.max(1, prevMult.hpMultiplier);
        for (const en of room.enemies) {
          if (en.state === 'ko') continue;
          en.maxHp *= ratio;
          en.hp *= ratio;
        }
        room.events.push({
          type: 'callout',
          x: 0,
          y: -40,
          color: '#10b981',
          text: `DYNAMIC SURGE · TIER ${room.dynamicState.tier}`,
        });
      } else if (dynRes.eased) {
        room.events.push({
          type: 'callout',
          x: 0,
          y: -40,
          color: '#94a3b8',
          text: `PRESSURE EASED · TIER ${room.dynamicState.tier}`,
        });
      }
    }
    this.updateWingmen(room, dt);
    this.updateNodes(room, dt);
    this.updateWaves(room, dt);
    if (room.phase !== 'playing') return;
    this.updateEnemies(room, dt);
    if (room.phase !== 'playing') return;
    this.updateProjectiles(room, dt);
    if (room.phase !== 'playing') return;
    this.updatePickups(room, dt);

    const snapshot = this.buildSnapshot(room);
    room.events = [];

    for (const p of room.players.values()) {
      if (p.connected) {
        this.send(p.ws, { type: 'game:snapshot', snapshot });
      }
    }
  }

  private updatePilots(room: RoomInstance, dt: number): void {
    const pilots = Array.from(room.players.values());

    for (const p of pilots) {
      if (!p.connected) continue;

      if (!p.alive) {
        // Check if an alive teammate is hovering nearby to revive
        let healerNearby = false;
        for (const other of pilots) {
          if (other.id === p.id || !other.alive || !other.connected) continue;
          if (Math.hypot(other.x - p.x, other.y - p.y) <= 58) {
            healerNearby = true;
            break;
          }
        }
        if (healerNearby) {
          p.reviveProgress += dt / 1.15;
          if (p.reviveProgress >= 1) {
            p.alive = true;
            p.hp = Math.min(p.stats.maxHp, 2);
            p.invulnTimer = 2.2;
            p.reviveProgress = 0;
            room.events.push({ type: 'revive', x: p.x, y: p.y, playerId: p.id, color: p.color, text: `${p.name} REVIVED` });
          }
        } else {
          p.reviveProgress = Math.max(0, p.reviveProgress - dt * 0.4);
        }
        continue;
      }

      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.fireCooldown = Math.max(0, p.fireCooldown - dt);
      p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
      p.closeCallCooldown = Math.max(0, p.closeCallCooldown - dt);
      p.boostTimer = Math.max(0, p.boostTimer - dt);
      p.dashBuffer = Math.max(0, p.dashBuffer - dt);
      p.novaBuffer = Math.max(0, p.novaBuffer - dt);

      if (p.combo > 1) {
        p.comboTimer -= dt;
        if (p.comboTimer <= 0) {
          p.combo = 1;
          p.comboTimer = 0;
        }
      }

      // Dash trigger
      if (p.dashBuffer > 0 && p.dashCooldownTimer <= 0 && p.dashActiveTimer <= 0) {
        p.dashBuffer = 0;
        p.dashActiveTimer = 0.21;
        p.dashCooldownTimer = p.stats.dashCooldown;
        p.invulnTimer = Math.max(p.invulnTimer, 0.28);
        const moveLen = Math.hypot(p.ix, p.iy);
        if (moveLen > 0.1) {
          p.dashDirX = p.ix / moveLen;
          p.dashDirY = p.iy / moveLen;
        } else {
          p.dashDirX = Math.cos(p.angle);
          p.dashDirY = Math.sin(p.angle);
        }
        room.events.push({ type: 'dash', x: p.x, y: p.y, playerId: p.id, color: p.color });

        if (p.closeCallCooldown <= 0 && this.countImmediateThreats(room, p.x, p.y) >= 3) {
          this.triggerCloseCall(room, p);
        }
      }

      // Nova trigger
      if (p.novaBuffer > 0 && p.novaCharge >= 100) {
        p.novaBuffer = 0;
        this.triggerNova(room, p);
      }

      const prevX = p.x;
      const prevY = p.y;

      if (p.dashActiveTimer > 0) {
        p.dashActiveTimer -= dt;
        p.vx = p.dashDirX * 1040;
        p.vy = p.dashDirY * 1040;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        this.processDashSweep(room, p, prevX, prevY, p.x, p.y);
      } else {
        const boostFactor = p.boostTimer > 0 ? 1.32 : 1.0;
        const targetVx = p.ix * p.stats.moveSpeed * boostFactor;
        const targetVy = p.iy * p.stats.moveSpeed * boostFactor;
        const accel = Math.hypot(p.ix, p.iy) > 0.05 ? 13 : 8.5;
        const alpha = 1 - Math.exp(-accel * dt);
        p.vx += (targetVx - p.vx) * alpha;
        p.vy += (targetVy - p.vy) * alpha;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      const clamped = clampToArena(p.x, p.y, p.radius + 8);
      p.x = clamped.x;
      p.y = clamped.y;

      if (p.firing && p.fireCooldown <= 0 && p.dashActiveTimer <= 0) {
        p.fireCooldown = 1 / p.stats.fireRate;
        this.firePilotCannon(room, p);
      }
    }
  }

  private firePilotCannon(room: RoomInstance, p: ServerPilot): void {
    const count = p.stats.projectileCount;
    const spreadStep = 0.095;
    const muzzleDist = 20;
    const skinDef = getSkinById(p.skin);
    const boltColor = p.skin !== 'solar_default' ? skinDef.boltColor : p.slot === 0 ? '#f8fafc' : p.color;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) * 0.5) * spreadStep;
      const a = p.angle + offset;
      room.projectiles.push({
        id: room.nextProjId++,
        fromPlayer: true,
        ownerId: p.id,
        x: p.x + Math.cos(a) * muzzleDist,
        y: p.y + Math.sin(a) * muzzleDist,
        vx: Math.cos(a) * 880,
        vy: Math.sin(a) * 880,
        radius: 5.5,
        damage: p.stats.projectileDamage,
        life: 1.15,
        color: boltColor,
        pierce: p.stats.boltPierce,
        reflected: false,
      });
    }
    room.events.push({ type: 'shot', x: p.x, y: p.y, playerId: p.id });
  }

  private processDashSweep(
    room: RoomInstance,
    p: ServerPilot,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): void {
    const reflectRadius = 36 + p.stats.reflectSweepBonus;
    for (const pr of room.projectiles) {
      if (pr.fromPlayer || pr.life <= 0) continue;
      if (segmentCircleIntersect(x1, y1, x2, y2, pr.x, pr.y, pr.radius + reflectRadius)) {
        pr.fromPlayer = true;
        pr.ownerId = p.id;
        pr.reflected = true;
        pr.color = '#fbbf24';
        pr.damage = Math.round(p.stats.projectileDamage * p.stats.reflectMultiplier);
        pr.radius = 8;
        pr.life = 1.6;
        pr.pierce = 1;

        const target = this.findNearestEnemy(room, pr.x, pr.y);
        const spd = Math.max(820, Math.hypot(pr.vx, pr.vy) * 1.8);
        if (target) {
          const a = Math.atan2(target.y - pr.y, target.x - pr.x);
          pr.vx = Math.cos(a) * spd;
          pr.vy = Math.sin(a) * spd;
        } else {
          pr.vx *= -1.8;
          pr.vy *= -1.8;
        }
        p.reflected += 1;
        p.novaCharge = Math.min(100, p.novaCharge + 6 * p.stats.novaChargeGain);
        room.events.push({ type: 'reflect', x: pr.x, y: pr.y, playerId: p.id, color: '#fbbf24', text: 'REFLECT' });
      }
    }

    for (const e of room.enemies) {
      if (e.state === 'ko' || e.hitFlash > 0.08) continue;
      if (segmentCircleIntersect(x1, y1, x2, y2, e.x, e.y, e.radius + 26)) {
        const killed = this.damageEnemy(room, e, p, p.stats.dashDamage, p.dashDirX * 360, p.dashDirY * 360, true);
        if (killed) {
          p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - p.stats.dashCooldown * 0.55);
        }
      }
    }
  }

  private triggerNova(room: RoomInstance, p: ServerPilot): void {
    p.novaCharge = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.45);
    room.events.push({ type: 'nova', x: p.x, y: p.y, playerId: p.id, color: p.color });

    for (const pr of room.projectiles) {
      if (pr.fromPlayer || pr.life <= 0) continue;
      if (Math.hypot(pr.x - p.x, pr.y - p.y) <= 460) {
        pr.life = 0;
        room.pickups.push({
          id: room.nextPickupId++,
          kind: 'orb',
          x: pr.x,
          y: pr.y,
          vx: (Math.random() - 0.5) * 80,
          vy: (Math.random() - 0.5) * 80,
          life: 16,
        });
      }
    }

    for (const e of room.enemies) {
      if (e.state === 'ko') continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 460) {
        const nx = dist > 1 ? dx / dist : 1;
        const ny = dist > 1 ? dy / dist : 0;
        this.damageEnemy(room, e, p, 75 + room.wave * 10, nx * 420, ny * 420, true);
      }
    }
  }

  private updateWingmen(room: RoomInstance, dt: number): void {
    const followAlpha = 1 - Math.exp(-9 * dt);
    for (const p of room.players.values()) {
      if (!p.alive || !p.connected || p.wingmen.length === 0) continue;
      for (const w of p.wingmen) {
        const orbitAngle = room.runElapsed * 1.9 + w.orbitOffset;
        const tx = p.x + Math.cos(orbitAngle) * 54;
        const ty = p.y + Math.sin(orbitAngle) * 54;
        w.x += (tx - w.x) * followAlpha;
        w.y += (ty - w.y) * followAlpha;
        w.fireCooldown = Math.max(0, w.fireCooldown - dt);

        const target = this.findNearestEnemy(room, w.x, w.y);
        if (target) {
          const dist = Math.hypot(target.x - w.x, target.y - w.y);
          w.angle = Math.atan2(target.y - w.y, target.x - w.x);
          if (dist <= 680 && w.fireCooldown <= 0) {
            w.fireCooldown = 0.44;
            room.projectiles.push({
              id: room.nextProjId++,
              fromPlayer: true,
              ownerId: p.id,
              x: w.x + Math.cos(w.angle) * 12,
              y: w.y + Math.sin(w.angle) * 12,
              vx: Math.cos(w.angle) * 780,
              vy: Math.sin(w.angle) * 780,
              radius: 4.2,
              damage: Math.max(10, Math.round(p.stats.projectileDamage * 0.65)),
              life: 1.0,
              color: p.color,
              pierce: 0,
              reflected: false,
            });
          }
        }
      }
    }
  }

  private updateNodes(room: RoomInstance, dt: number): void {
    if (room.nodes.length === 0) return;
    for (const node of room.nodes) {
      node.cooldown = Math.max(0, node.cooldown - dt);
      if (node.cooldown > 0) continue;

      for (const p of room.players.values()) {
        if (!p.alive || !p.connected) continue;
        const dist = Math.hypot(p.x - node.x, p.y - node.y);
        if (room.activeLevelId === 2 && dist <= node.radius + p.radius) {
          node.cooldown = 4.2;
          p.boostTimer = 1.8;
          p.novaCharge = Math.min(100, p.novaCharge + 14 * p.stats.novaChargeGain);
          room.events.push({ type: 'pickup', x: node.x, y: node.y, playerId: p.id, color: '#f97316', text: 'THERMAL SURGE' });
          break;
        }
        if (room.activeLevelId === 3 && p.dashActiveTimer > 0 && dist <= node.radius + 54) {
          const target = this.findNearestEnemy(room, node.x, node.y);
          if (target) {
            node.cooldown = 3.5;
            const a = Math.atan2(target.y - node.y, target.x - node.x);
            room.projectiles.push({
              id: room.nextProjId++,
              fromPlayer: true,
              ownerId: p.id,
              x: node.x,
              y: node.y,
              vx: Math.cos(a) * 860,
              vy: Math.sin(a) * 860,
              radius: 7,
              damage: Math.round(p.stats.projectileDamage * 2.1),
              life: 1.4,
              color: '#38bdf8',
              pierce: 1,
              reflected: true,
            });
            room.events.push({ type: 'reflect', x: node.x, y: node.y, playerId: p.id, color: '#38bdf8', text: 'RELAY ARC' });
            break;
          }
        }
      }
    }
  }

  private updateWaves(room: RoomInstance, dt: number): void {
    const aliveCount = room.enemies.filter((e) => e.state !== 'ko').length;

    if (room.wavePlan.hasBoss && !room.bossSpawnedForWave && room.waveSpawnRemaining <= Math.floor(room.wavePlan.spawnBudget * 0.5)) {
      room.bossSpawnedForWave = true;
      this.spawnEnemy(room, room.wavePlan.bossKind);
    }

    const dynMult = room.difficulty === 'dynamic' ? getDynamicDifficultyMultipliers(room.dynamicState.tier) : null;

    if (room.waveSpawnRemaining > 0 && aliveCount < room.wavePlan.maxConcurrent + 2) {
      room.waveSpawnTimer -= dt * (dynMult ? dynMult.aggressionMultiplier : 1);
      if (room.waveSpawnTimer <= 0) {
        room.waveSpawnTimer = room.wavePlan.spawnInterval;
        this.spawnEnemy(room, pickEnemyArchetype(room.wavePlan));
        room.waveSpawnRemaining -= 1;
      }
    }

    if (room.waveSpawnRemaining <= 0 && aliveCount === 0 && (!room.wavePlan.hasBoss || room.bossSpawnedForWave)) {
      room.waveClearDelay += dt;
      if (room.waveClearDelay >= 0.75) {
        room.waveClearDelay = 0;
        if (room.wave >= room.targetVictoryWave) {
          this.finalizeMatch(room, 'victory');
          return;
        }
        this.enterUpgradePhase(room);
      }
    }
  }

  private enterUpgradePhase(room: RoomInstance): void {
    room.phase = 'upgrade';
    let anyNeedsChoice = false;
    for (const p of room.players.values()) {
      if (!p.connected) continue;
      p.selectedUpgrade = null;
      p.pendingChoices = pickUpgradeChoices(p.upgrades);
      if (p.pendingChoices.length > 0) {
        anyNeedsChoice = true;
        this.send(p.ws, {
          type: 'game:upgrade',
          wave: room.wave,
          choices: p.pendingChoices,
          upgrades: p.upgrades,
        });
      }
    }
    this.broadcastLobby(room);

    if (!anyNeedsChoice) {
      room.phase = 'playing';
      this.startWave(room, room.wave + 1);
      return;
    }

    room.upgradeTimeout = setTimeout(() => {
      if (room.phase !== 'upgrade') return;
      for (const p of room.players.values()) {
        if (p.connected && p.pendingChoices.length > 0 && !p.selectedUpgrade) {
          this.applyUpgradeToPilot(room, p, p.pendingChoices[0].id);
        }
      }
      this.resumeAfterUpgrades(room);
    }, 12_000);
  }

  private applyUpgradeSelection(room: RoomInstance, pilot: ServerPilot, id: UpgradeId): void {
    if (pilot.selectedUpgrade) return;
    const valid = pilot.pendingChoices.some((c) => c.id === id);
    if (!valid) return;
    this.applyUpgradeToPilot(room, pilot, id);

    const allChosen = Array.from(room.players.values())
      .filter((p) => p.connected && p.pendingChoices.length > 0)
      .every((p) => Boolean(p.selectedUpgrade));

    if (allChosen) {
      if (room.upgradeTimeout) {
        clearTimeout(room.upgradeTimeout);
        room.upgradeTimeout = null;
      }
      this.resumeAfterUpgrades(room);
    }
  }

  private applyUpgradeToPilot(room: RoomInstance, p: ServerPilot, id: UpgradeId): void {
    p.selectedUpgrade = id;
    p.upgrades[id] = (p.upgrades[id] || 0) + 1;
    const prevMaxHp = p.stats.maxHp;
    p.stats = computePlayerStats(p.upgrades, room.difficulty, p.skin);
    this.syncPilotWingmen(p);
    if (id === 'hull_plating') {
      const gained = p.stats.maxHp - prevMaxHp;
      p.hp = Math.min(p.stats.maxHp, p.hp + gained + 2);
    }
    p.pendingChoices = [];
  }

  private resumeAfterUpgrades(room: RoomInstance): void {
    if (room.phase !== 'upgrade') return;
    room.phase = 'playing';
    this.startWave(room, room.wave + 1);
    const lobby = this.serializeLobby(room);
    const snapshot = this.buildSnapshot(room);
    for (const p of room.players.values()) {
      if (p.connected) {
        this.send(p.ws, { type: 'game:resumed', lobby, snapshot });
      }
    }
  }

  private findNearestAlivePilot(room: RoomInstance, x: number, y: number): ServerPilot | null {
    let best: ServerPilot | null = null;
    let bestD2 = Infinity;
    for (const p of room.players.values()) {
      if (!p.alive || !p.connected) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return best;
  }

  private findNearestEnemy(room: RoomInstance, x: number, y: number): ServerEnemy | null {
    let best: ServerEnemy | null = null;
    let bestD2 = Infinity;
    for (const e of room.enemies) {
      if (e.state === 'ko') continue;
      const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  private spawnEnemy(room: RoomInstance, kind: EnemyKind, nearX?: number, nearY?: number): void {
    const targetPilot = this.findNearestAlivePilot(room, 0, 0);
    const anchorX = targetPilot?.x || 0;
    const anchorY = targetPilot?.y || 0;
    let rawX = 0;
    let rawY = 0;
    if (typeof nearX === 'number' && typeof nearY === 'number') {
      const a = Math.random() * Math.PI * 2;
      rawX = nearX + Math.cos(a) * 95;
      rawY = nearY + Math.sin(a) * 95;
    } else {
      const a = Math.random() * Math.PI * 2;
      const d = 560 + Math.random() * 160;
      rawX = anchorX + Math.cos(a) * d;
      rawY = anchorY + Math.sin(a) * d;
    }
    const clamped = clampToArena(rawX, rawY, 60);
    const dynMult = room.difficulty === 'dynamic' ? getDynamicDifficultyMultipliers(room.dynamicState.tier) : null;
    const aggSpeedBoost = dynMult ? 1 + (dynMult.aggressionMultiplier - 1) * 0.55 : 1;
    const dynHpScale = dynMult ? dynMult.hpMultiplier : 1;
    const sMult = room.wavePlan.speedMultiplier * aggSpeedBoost;
    const diff = getDifficultyDef(room.difficulty);
    const squadCount = Math.max(1, Array.from(room.players.values()).filter((p) => p.connected).length);
    const hpMult =
      (1 + (room.wave - 1) * 0.13) *
      (room.difficulty === 'overdrive' ? 1.18 : room.difficulty === 'cadet' ? 0.85 : 1.0) *
      (1 + 0.25 * (squadCount - 1)) *
      dynHpScale;

    let radius = 16;
    let hp = 32 * hpMult;
    let speed = 195 * sMult;
    let scoreValue = 100;

    if (kind === 'lancer') { radius = 18; hp = 46 * hpMult; speed = 175 * sMult; scoreValue = 160; }
    else if (kind === 'bastion') { radius = 25; hp = 92 * hpMult; speed = 110 * sMult; scoreValue = 240; }
    else if (kind === 'weaver') { radius = 19; hp = 54 * hpMult; speed = 148 * sMult; scoreValue = 200; }
    else if (kind === 'sniper') { radius = 17; hp = 42 * hpMult; speed = 152 * sMult; scoreValue = 220; }
    else if (kind === 'bomber') { radius = 21; hp = 68 * hpMult; speed = 162 * sMult; scoreValue = 210; }
    else if (kind === 'warden') { radius = 20; hp = 64 * hpMult; speed = 140 * sMult; scoreValue = 230; }
    else if (kind === 'titan') {
      radius = 48; hp = (480 + room.wave * 100) * diff.spawnMultiplier * (1 + 0.38 * (squadCount - 1)) * dynHpScale; speed = 92 * sMult; scoreValue = 1500;
      room.events.push({ type: 'telegraph', x: clamped.x, y: clamped.y, color: '#f43f5e', text: 'SOLAR TITAN' });
    } else if (kind === 'empress') {
      radius = 46; hp = (560 + room.wave * 100) * diff.spawnMultiplier * (1 + 0.38 * (squadCount - 1)) * dynHpScale; speed = 108 * sMult; scoreValue = 2000;
      room.events.push({ type: 'telegraph', x: clamped.x, y: clamped.y, color: '#f97316', text: 'PRISM EMPRESS' });
    } else if (kind === 'dreadnought') {
      radius = 54; hp = (660 + room.wave * 110) * diff.spawnMultiplier * (1 + 0.38 * (squadCount - 1)) * dynHpScale; speed = 86 * sMult; scoreValue = 2600;
      room.events.push({ type: 'telegraph', x: clamped.x, y: clamped.y, color: '#38bdf8', text: 'VOID DREADNOUGHT' });
    }

    room.enemies.push({
      id: room.nextEnemyId++,
      kind,
      x: clamped.x,
      y: clamped.y,
      vx: 0,
      vy: 0,
      angle: Math.atan2(anchorY - clamped.y, anchorX - clamped.x),
      radius,
      hp,
      maxHp: hp,
      speed,
      scoreValue,
      hitFlash: 0,
      state: 'chase',
      stateTimer: 0,
      cooldown: 0.7 + Math.random() * 1.1,
      hasToken: false,
      aimX: anchorX,
      aimY: anchorY,
      koDuration: isBossKind(kind) ? 0.65 : 0.28,
      phaseOffset: Math.random() * Math.PI * 2,
      shieldAngle: 0,
      healTargetId: null,
    });
  }

  private countActiveTokens(room: RoomInstance): number {
    let n = 0;
    for (const e of room.enemies) if (e.hasToken) n++;
    return n;
  }

  private updateEnemies(room: RoomInstance, dt: number): void {
    const aggScale =
      room.difficulty === 'dynamic'
        ? getDynamicDifficultyMultipliers(room.dynamicState.tier).aggressionMultiplier
        : 1;
    for (let i = room.enemies.length - 1; i >= 0; i--) {
      const e = room.enemies[i];
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.state === 'ko') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.pow(0.92, dt * 60);
        e.vy *= Math.pow(0.92, dt * 60);
        e.angle += dt * 11;
        if (e.stateTimer <= 0) {
          room.enemies.splice(i, 1);
        }
        continue;
      }

      const target = this.findNearestAlivePilot(room, e.x, e.y);
      if (!target) continue;

      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / dist;
      const ny = dy / dist;
      e.cooldown = Math.max(0, e.cooldown - dt * aggScale);

      // Soft separation
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < room.enemies.length; j++) {
        if (j === i) continue;
        const other = room.enemies[j];
        if (other.state === 'ko') continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sdist = Math.hypot(sdx, sdy);
        const minD = e.radius + other.radius + 8;
        if (sdist > 0.1 && sdist < minD) {
          const push = (minD - sdist) / minD;
          sepX += (sdx / sdist) * push * 220;
          sepY += (sdy / sdist) * push * 220;
        }
      }

      if (e.kind === 'skirmisher') {
        const flankSign = e.id % 2 === 0 ? 1 : -1;
        const weave = Math.sin(room.runElapsed * 3.2 + e.phaseOffset) * 0.55;
        const a = 1 - Math.exp(-6 * dt);
        e.vx += ((nx * 0.82 - ny * flankSign * (0.45 + weave)) * e.speed + sepX - e.vx) * a;
        e.vy += ((ny * 0.82 + nx * flankSign * (0.45 + weave)) * e.speed + sepY - e.vy) * a;
        e.angle = Math.atan2(e.vy, e.vx);
      } else if (e.kind === 'lancer') {
        if (e.state === 'chase') {
          const a = 1 - Math.exp(-5 * dt);
          e.vx += (nx * e.speed + sepX - e.vx) * a;
          e.vy += (ny * e.speed + sepY - e.vy) * a;
          e.angle = Math.atan2(dy, dx);
          if (dist < 430 && e.cooldown <= 0 && this.countActiveTokens(room) < MAX_ATTACK_TOKENS) {
            e.state = 'windup';
            e.stateTimer = 0.58;
            e.hasToken = true;
            e.aimX = target.x;
            e.aimY = target.y;
            room.events.push({ type: 'telegraph', x: e.x, y: e.y });
          }
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx *= 0.88;
          e.vy *= 0.88;
          e.angle = Math.atan2(e.aimY - e.y, e.aimX - e.x);
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.36;
            const dashSpd = 820 * room.wavePlan.speedMultiplier * (1 + (aggScale - 1) * 0.35);
            e.vx = Math.cos(e.angle) * dashSpd;
            e.vy = Math.sin(e.angle) * dashSpd;
          }
        } else if (e.state === 'attack') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.hasToken = false;
            e.state = 'recover';
            e.stateTimer = 0.55;
            e.cooldown = 2.0;
          }
        } else {
          e.stateTimer -= dt;
          e.vx *= 0.9;
          e.vy *= 0.9;
          if (e.stateTimer <= 0) e.state = 'chase';
        }
      } else if (e.kind === 'bastion') {
        const push = dist > 350 ? 0.7 : dist < 270 ? -0.6 : 0;
        const orbitDir = e.id % 2 === 0 ? 1 : -1;
        const a = 1 - Math.exp(-4 * dt);
        e.vx += ((nx * push - ny * orbitDir * 0.75) * e.speed + sepX - e.vx) * a;
        e.vy += ((ny * push + nx * orbitDir * 0.75) * e.speed + sepY - e.vy) * a;
        const targetAngle = Math.atan2(dy, dx);
        let diff = targetAngle - e.shieldAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.shieldAngle += diff * (1 - Math.exp(-2.2 * dt));
        e.angle = e.shieldAngle;
        if (e.state === 'chase' && e.cooldown <= 0 && dist < 560 && this.countActiveTokens(room) < MAX_ATTACK_TOKENS) {
          e.state = 'windup';
          e.stateTimer = 0.48;
          e.hasToken = true;
          room.events.push({ type: 'telegraph', x: e.x, y: e.y });
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.hasToken = false;
            e.state = 'chase';
            e.cooldown = 2.4;
            const aim = Math.atan2(dy, dx);
            for (let s = -1; s <= 1; s++) {
              const ba = aim + s * 0.22;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 24, y: e.y + Math.sin(ba) * 24,
                vx: Math.cos(ba) * 340, vy: Math.sin(ba) * 340,
                radius: 6.5, damage: 1, life: 3.0, color: '#fb7185', pierce: 0, reflected: false,
              });
            }
          }
        }
      } else if (e.kind === 'weaver') {
        const push = dist < 290 ? -1 : dist > 440 ? 0.85 : 0;
        const strafe = Math.sin(room.runElapsed * 1.8 + e.phaseOffset);
        const a = 1 - Math.exp(-4.5 * dt);
        e.vx += ((nx * push - ny * strafe * 0.7) * e.speed + sepX - e.vx) * a;
        e.vy += ((ny * push + nx * strafe * 0.7) * e.speed + sepY - e.vy) * a;
        e.angle += dt * 1.6;
        if (e.state === 'chase' && e.cooldown <= 0 && dist < 640 && this.countActiveTokens(room) < MAX_ATTACK_TOKENS) {
          e.state = 'windup';
          e.stateTimer = 0.56;
          e.hasToken = true;
          room.events.push({ type: 'telegraph', x: e.x, y: e.y });
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx *= 0.85;
          e.vy *= 0.85;
          if (e.stateTimer <= 0) {
            e.hasToken = false;
            e.state = 'chase';
            e.cooldown = 2.6;
            for (let b = 0; b < 6; b++) {
              const ba = e.angle + (b / 6) * Math.PI * 2;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 20, y: e.y + Math.sin(ba) * 20,
                vx: Math.cos(ba) * 290, vy: Math.sin(ba) * 290,
                radius: 6, damage: 1, life: 3.2, color: '#f43f5e', pierce: 0, reflected: false,
              });
            }
          }
        }
      } else if (e.kind === 'sniper') {
        const push = dist < 410 ? -0.95 : dist > 580 ? 0.85 : 0;
        const strafe = Math.cos(room.runElapsed * 1.4 + e.phaseOffset);
        const a = 1 - Math.exp(-5 * dt);
        e.vx += ((nx * push - ny * strafe * 0.55) * e.speed + sepX - e.vx) * a;
        e.vy += ((ny * push + nx * strafe * 0.55) * e.speed + sepY - e.vy) * a;
        if (e.state === 'chase') {
          e.angle = Math.atan2(dy, dx);
          if (e.cooldown <= 0 && dist < 760 && this.countActiveTokens(room) < MAX_ATTACK_TOKENS) {
            e.state = 'windup';
            e.stateTimer = 0.72;
            e.hasToken = true;
            e.aimX = target.x;
            e.aimY = target.y;
            room.events.push({ type: 'telegraph', x: e.x, y: e.y });
          }
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx *= 0.84;
          e.vy *= 0.84;
          if (e.stateTimer > 0.25) {
            e.aimX = target.x;
            e.aimY = target.y;
          }
          e.angle = Math.atan2(e.aimY - e.y, e.aimX - e.x);
          if (e.stateTimer <= 0) {
            e.hasToken = false;
            e.state = 'chase';
            e.cooldown = 2.8;
            room.projectiles.push({
              id: room.nextProjId++, fromPlayer: false, ownerId: null,
              x: e.x + Math.cos(e.angle) * 20, y: e.y + Math.sin(e.angle) * 20,
              vx: Math.cos(e.angle) * 740, vy: Math.sin(e.angle) * 740,
              radius: 6.5, damage: 1, life: 2.6, color: '#38bdf8', pierce: 0, reflected: false,
            });
          }
        }
      } else if (e.kind === 'bomber') {
        if (e.state === 'chase') {
          const a = 1 - Math.exp(-4.8 * dt);
          e.vx += (nx * e.speed + sepX - e.vx) * a;
          e.vy += (ny * e.speed + sepY - e.vy) * a;
          e.angle = Math.atan2(dy, dx);
          if (dist < 130 && e.cooldown <= 0) {
            e.state = 'windup';
            e.stateTimer = 0.52;
            e.hasToken = true;
            room.events.push({ type: 'telegraph', x: e.x, y: e.y });
          }
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          e.vx *= 0.86;
          e.vy *= 0.86;
          if (e.stateTimer <= 0) {
            e.hasToken = false;
            this.detonateBomber(room, e, null);
            continue;
          }
        }
      } else if (e.kind === 'warden') {
        e.healTargetId = null;
        let hurtAlly: ServerEnemy | null = null;
        let lowest = 0.99;
        for (const ally of room.enemies) {
          if (ally.id === e.id || ally.state === 'ko') continue;
          const ratio = ally.hp / ally.maxHp;
          if (ratio < lowest && Math.hypot(ally.x - e.x, ally.y - e.y) < 420) {
            lowest = ratio;
            hurtAlly = ally;
          }
        }
        if (hurtAlly) {
          e.healTargetId = hurtAlly.id;
          hurtAlly.hp = Math.min(hurtAlly.maxHp, hurtAlly.hp + 7 * dt);
        }
        const ax = hurtAlly ? hurtAlly.x : target.x;
        const ay = hurtAlly ? hurtAlly.y : target.y;
        const adx = ax - e.x;
        const ady = ay - e.y;
        const adist = Math.max(1, Math.hypot(adx, ady));
        const push = adist > (hurtAlly ? 180 : 380) ? 0.75 : adist < (hurtAlly ? 100 : 300) ? -0.6 : 0;
        const strafe = e.id % 2 === 0 ? 1 : -1;
        const a = 1 - Math.exp(-4.2 * dt);
        e.vx += (((adx / adist) * push - (ady / adist) * strafe * 0.65) * e.speed + sepX - e.vx) * a;
        e.vy += (((ady / adist) * push + (adx / adist) * strafe * 0.65) * e.speed + sepY - e.vy) * a;
        e.angle += dt * 1.4;
        if (e.cooldown <= 0 && dist < 500 && this.countActiveTokens(room) < MAX_ATTACK_TOKENS) {
          e.cooldown = 3.1;
          const aim = Math.atan2(dy, dx);
          for (let s = -1; s <= 1; s += 2) {
            const ba = aim + s * 0.16;
            room.projectiles.push({
              id: room.nextProjId++, fromPlayer: false, ownerId: null,
              x: e.x, y: e.y, vx: Math.cos(ba) * 300, vy: Math.sin(ba) * 300,
              radius: 6, damage: 1, life: 3.0, color: '#34d399', pierce: 0, reflected: false,
            });
          }
        }
      } else if (e.kind === 'titan') {
        const a = 1 - Math.exp(-2.5 * dt);
        e.vx += (nx * e.speed + sepX * 0.3 - e.vx) * a;
        e.vy += (ny * e.speed + sepY * 0.3 - e.vy) * a;
        e.angle = Math.atan2(dy, dx);
        if (e.state === 'chase' && e.cooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = 0.65;
          room.events.push({ type: 'telegraph', x: e.x, y: e.y });
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'chase';
            e.cooldown = 1.85;
            for (let b = 0; b < 12; b++) {
              const ba = e.angle + (b / 12) * Math.PI * 2;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 42, y: e.y + Math.sin(ba) * 42,
                vx: Math.cos(ba) * 320, vy: Math.sin(ba) * 320,
                radius: 7.5, damage: 1, life: 3.4, color: '#f43f5e', pierce: 0, reflected: false,
              });
            }
          }
        }
      } else if (e.kind === 'empress') {
        const orbit = dist > 360 ? 0.75 : dist < 240 ? -0.65 : 0;
        const strafeDir = Math.sin(room.runElapsed * 1.1) >= 0 ? 1 : -1;
        const a = 1 - Math.exp(-3.2 * dt);
        e.vx += ((nx * orbit - ny * strafeDir * 0.85) * e.speed + sepX * 0.25 - e.vx) * a;
        e.vy += ((ny * orbit + nx * strafeDir * 0.85) * e.speed + sepY * 0.25 - e.vy) * a;
        e.angle += dt * 1.8;
        if (e.state === 'chase' && e.cooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = 0.58;
          room.events.push({ type: 'telegraph', x: e.x, y: e.y });
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'chase';
            e.cooldown = 1.45;
            const aim = Math.atan2(dy, dx);
            for (let s = -2; s <= 2; s++) {
              const ba = aim + s * 0.22;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 38, y: e.y + Math.sin(ba) * 38,
                vx: Math.cos(ba) * 370, vy: Math.sin(ba) * 370,
                radius: 7, damage: 1, life: 3.2, color: '#f97316', pierce: 0, reflected: false,
              });
            }
            for (let b = 0; b < 6; b++) {
              const ba = e.angle + (b / 6) * Math.PI * 2;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 34, y: e.y + Math.sin(ba) * 34,
                vx: Math.cos(ba) * 260, vy: Math.sin(ba) * 260,
                radius: 6.5, damage: 1, life: 3.6, color: '#fb7185', pierce: 0, reflected: false,
              });
            }
          }
        }
      } else if (e.kind === 'dreadnought') {
        const a = 1 - Math.exp(-2.2 * dt);
        e.vx += (nx * e.speed + sepX * 0.2 - e.vx) * a;
        e.vy += (ny * e.speed + sepY * 0.2 - e.vy) * a;
        e.shieldAngle += dt * 1.3;
        e.angle = Math.atan2(dy, dx);
        if (e.state === 'chase' && e.cooldown <= 0) {
          e.state = 'windup';
          e.stateTimer = 0.65;
          room.events.push({ type: 'telegraph', x: e.x, y: e.y });
        } else if (e.state === 'windup') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.state = 'chase';
            e.cooldown = 1.7;
            for (let b = 0; b < 14; b++) {
              const ba = e.shieldAngle + (b / 14) * Math.PI * 2;
              room.projectiles.push({
                id: room.nextProjId++, fromPlayer: false, ownerId: null,
                x: e.x + Math.cos(ba) * 48, y: e.y + Math.sin(ba) * 48,
                vx: Math.cos(ba) * 340, vy: Math.sin(ba) * 340,
                radius: 7.5, damage: 1, life: 3.5, color: '#38bdf8', pierce: 0, reflected: false,
              });
            }
          }
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const clamped = clampToArena(e.x, e.y, e.radius + 10);
      e.x = clamped.x;
      e.y = clamped.y;

      for (const p of room.players.values()) {
        if (!p.alive || !p.connected || p.invulnTimer > 0 || p.dashActiveTimer > 0) continue;
        const pdx = p.x - e.x;
        const pdy = p.y - e.y;
        const hitR = Math.max(8, e.radius + p.radius - 3 - p.stats.hitboxReduction);
        if (pdx * pdx + pdy * pdy <= hitR * hitR) {
          this.hurtPilot(room, p, e.x, e.y, getEnemyDisplayName(e.kind));
        }
      }
    }
  }

  private detonateBomber(room: RoomInstance, e: ServerEnemy, killer: ServerPilot | null): void {
    e.state = 'ko';
    e.stateTimer = e.koDuration;
    room.events.push({ type: 'nova', x: e.x, y: e.y, color: killer ? '#fbbf24' : '#f97316' });
    if (killer) {
      for (const other of room.enemies) {
        if (other.id === e.id || other.state === 'ko') continue;
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 185) {
          this.damageEnemy(room, other, killer, 65, 0, 0, true);
        }
      }
    } else {
      for (let b = 0; b < 8; b++) {
        const a = (b / 8) * Math.PI * 2;
        room.projectiles.push({
          id: room.nextProjId++, fromPlayer: false, ownerId: null,
          x: e.x, y: e.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280,
          radius: 6.5, damage: 1, life: 2.2, color: '#f97316', pierce: 0, reflected: false,
        });
      }
      for (const p of room.players.values()) {
        if (
          p.alive &&
          p.connected &&
          p.invulnTimer <= 0 &&
          p.dashActiveTimer <= 0 &&
          Math.hypot(p.x - e.x, p.y - e.y) <= Math.max(80, 135 - p.stats.hitboxReduction * 4)
        ) {
          this.hurtPilot(room, p, e.x, e.y, 'Volatile Bomber');
        }
      }
    }
  }

  private updateProjectiles(room: RoomInstance, dt: number): void {
    const halfW = ARENA_WIDTH * 0.5;
    const halfH = ARENA_HEIGHT * 0.5;

    for (let i = room.projectiles.length - 1; i >= 0; i--) {
      const pr = room.projectiles[i];
      pr.life -= dt;
      if (pr.life <= 0) {
        room.projectiles.splice(i, 1);
        continue;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < -halfW || pr.x > halfW || pr.y < -halfH || pr.y > halfH) {
        room.projectiles.splice(i, 1);
        continue;
      }

      if (pr.fromPlayer) {
        let hit = false;
        for (const e of room.enemies) {
          if (e.state === 'ko') continue;
          const dx = pr.x - e.x;
          const dy = pr.y - e.y;
          const hitR = pr.radius + e.radius;
          if (dx * dx + dy * dy <= hitR * hitR) {
            let dmg = pr.damage;
            if ((e.kind === 'bastion' || e.kind === 'dreadnought') && !pr.reflected) {
              const incomingAngle = Math.atan2(pr.y - e.y, pr.x - e.x);
              let diff = incomingAngle - e.shieldAngle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) < 1.05) {
                dmg = Math.max(3, Math.round(dmg * 0.25));
              }
            }
            const owner = pr.ownerId ? room.players.get(pr.ownerId) || null : null;
            this.damageEnemy(room, e, owner, dmg, pr.vx * 0.1, pr.vy * 0.1, pr.reflected);
            hit = true;
            if (pr.pierce > 0) {
              pr.pierce -= 1;
            } else {
              room.projectiles.splice(i, 1);
            }
            break;
          }
        }
        if (hit) continue;
      } else {
        // Astral Relay Pylons absorb enemy shots in Level 3
        if (room.activeLevelId === 3 && room.nodes.length > 0) {
          let absorbed = false;
          for (const node of room.nodes) {
            if (Math.hypot(pr.x - node.x, pr.y - node.y) <= node.radius + pr.radius) {
              absorbed = true;
              break;
            }
          }
          if (absorbed) {
            room.projectiles.splice(i, 1);
            continue;
          }
        }

        for (const p of room.players.values()) {
          if (!p.alive || !p.connected) continue;
          const dx = pr.x - p.x;
          const dy = pr.y - p.y;
          const distSq = dx * dx + dy * dy;
          const hitR = Math.max(8, pr.radius + p.radius - 4 - p.stats.hitboxReduction);
          const grazeR = pr.radius + p.radius + 20;

          if (p.invulnTimer <= 0 && p.dashActiveTimer <= 0 && distSq <= hitR * hitR) {
            const nearest = this.findNearestEnemy(room, pr.x, pr.y);
            const srcName = nearest ? getEnemyDisplayName(nearest.kind) : getEnemyDisplayName(room.wavePlan.bossKind);
            room.projectiles.splice(i, 1);
            this.hurtPilot(room, p, pr.x, pr.y, srcName);
            break;
          } else if (distSq <= grazeR * grazeR && distSq > hitR * hitR) {
            if (!pr.grazedBy) pr.grazedBy = new Set();
            if (!pr.grazedBy.has(p.id)) {
              pr.grazedBy.add(p.id);
              if (p.closeCallCooldown <= 0) {
                const spd = Math.hypot(pr.vx, pr.vy);
                const harsh =
                  p.hp <= 2 ||
                  p.dashActiveTimer > 0 ||
                  spd >= 340 ||
                  this.countImmediateThreats(room, p.x, p.y) >= 2;
                if (harsh) {
                  this.triggerCloseCall(room, p);
                }
              }
            }
          }
        }
      }
    }
  }

  private countImmediateThreats(room: RoomInstance, x: number, y: number): number {
    let threats = 0;
    for (const pr of room.projectiles) {
      if (pr.fromPlayer) continue;
      const dx = pr.x - x;
      const dy = pr.y - y;
      if (dx * dx + dy * dy <= 165 * 165) {
        threats += 1;
        if (threats >= 3) return threats;
      }
    }
    for (const e of room.enemies) {
      if (e.state === 'ko') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const limit = e.state === 'windup' ? 240 : 125;
      if (dx * dx + dy * dy <= limit * limit) {
        threats += 1;
        if (threats >= 3) return threats;
      }
    }
    return threats;
  }

  private triggerCloseCall(room: RoomInstance, p: ServerPilot): void {
    p.closeCallCooldown = 0.78;
    p.closeCalls += 1;
    const mult =
      room.difficulty === 'dynamic'
        ? getDynamicDifficultyMultipliers(room.dynamicState.tier).scoreMultiplier
        : getDifficultyDef(room.difficulty).scoreMultiplier;
    const bonus = Math.round((150 + p.combo * 25) * mult);
    p.score += bonus;
    p.novaCharge = Math.min(100, p.novaCharge + 12 * p.stats.novaChargeGain);
    room.events.push({
      type: 'close_call',
      x: p.x,
      y: p.y,
      playerId: p.id,
      color: '#38bdf8',
      text: `CLOSE CALL +${bonus}`,
    });
  }

  private damageEnemy(
    room: RoomInstance,
    e: ServerEnemy,
    attacker: ServerPilot | null,
    amount: number,
    knockX: number,
    knockY: number,
    heavy: boolean
  ): boolean {
    e.hp -= amount;
    e.hitFlash = 0.06;
    e.vx += knockX;
    e.vy += knockY;

    if (e.hp <= 0) {
      if (e.kind === 'bomber' && heavy) {
        this.detonateBomber(room, e, attacker);
      } else {
        e.state = 'ko';
        e.stateTimer = e.koDuration;
      }
      e.hasToken = false;

      const isBoss = isBossKind(e.kind);
      const killer = attacker || this.findNearestAlivePilot(room, e.x, e.y);
      let gained = e.scoreValue;
      if (killer) {
        killer.kills += 1;
        killer.combo = Math.min(MAX_COMBO, killer.combo + 1);
        killer.comboTimer = COMBO_DECAY_SECONDS;
        gained = calculateKillScore(
          e.scoreValue,
          killer.combo,
          room.difficulty,
          room.difficulty === 'dynamic' ? room.dynamicState.tier : 0
        );
        killer.score += gained;
        killer.novaCharge = Math.min(100, killer.novaCharge + (isBoss ? 40 : 8) * killer.stats.novaChargeGain);
      }

      room.events.push({
        type: 'kill',
        x: e.x,
        y: e.y,
        boss: isBoss,
        heavy,
        playerId: killer?.id,
        color: killer?.color || '#fbbf24',
        text: `+${gained}`,
      });

      const orbCount = isBoss ? 12 : e.kind === 'bastion' ? 3 : 2;
      for (let o = 0; o < orbCount; o++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 110;
        room.pickups.push({
          id: room.nextPickupId++,
          kind: 'orb',
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 16,
        });
      }

      const anyHurt = Array.from(room.players.values()).some((pl) => pl.connected && pl.alive && pl.hp < pl.stats.maxHp);
      if (anyHurt && (isBoss || ((e.kind === 'warden' || e.kind === 'bastion') && Math.random() < 0.3))) {
        room.pickups.push({
          id: room.nextPickupId++,
          kind: 'repair',
          x: e.x,
          y: e.y,
          vx: (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.5) * 90,
          life: 15,
        });
      }
      return true;
    } else {
      room.events.push({ type: 'hit', x: e.x, y: e.y, heavy });
      return false;
    }
  }

  private hurtPilot(room: RoomInstance, p: ServerPilot, sx: number, sy: number, sourceName: string): void {
    p.hp = Math.max(0, p.hp - 1);
    p.damageTaken += 1;
    p.waveDamageTaken += 1;
    room.lastDamageSource = sourceName;
    const scoreMult =
      room.difficulty === 'dynamic'
        ? getDynamicDifficultyMultipliers(room.dynamicState.tier).scoreMultiplier
        : getDifficultyDef(room.difficulty).scoreMultiplier;
    room.botScore += Math.round(350 * scoreMult);
    p.invulnTimer = 1.05 + p.stats.invulnBonus;
    p.combo = 1;
    p.comboTimer = 0;

    if (p.stats.emergencyAegis && p.hp > 0) {
      for (let idx = room.projectiles.length - 1; idx >= 0; idx--) {
        const pr = room.projectiles[idx];
        if (!pr.fromPlayer && Math.hypot(pr.x - p.x, pr.y - p.y) <= 260) {
          room.projectiles.splice(idx, 1);
        }
      }
      room.events.push({ type: 'nova', x: p.x, y: p.y, playerId: p.id, color: '#fbbf24' });
    }

    const dx = p.x - sx;
    const dy = p.y - sy;
    const dist = Math.max(1, Math.hypot(dx, dy));
    p.vx += (dx / dist) * 340;
    p.vy += (dy / dist) * 340;

    room.events.push({ type: 'hurt', x: p.x, y: p.y, playerId: p.id, color: '#f43f5e' });

    if (p.hp <= 0) {
      p.alive = false;
      p.reviveProgress = 0;
      room.events.push({ type: 'callout', x: p.x, y: p.y - 26, color: '#fb7185', text: `${p.name} DOWN` });
      const anyAlive = Array.from(room.players.values()).some((pl) => pl.connected && pl.alive);
      if (!anyAlive) {
        this.finalizeMatch(room, 'defeat');
      }
    }
  }

  private updatePickups(room: RoomInstance, dt: number): void {
    const damp = Math.pow(0.94, dt * 60);
    for (let i = room.pickups.length - 1; i >= 0; i--) {
      const pk = room.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        room.pickups.splice(i, 1);
        continue;
      }

      let nearest: ServerPilot | null = null;
      let nearestDist = Infinity;
      for (const p of room.players.values()) {
        if (!p.alive || !p.connected) continue;
        const d = Math.hypot(p.x - pk.x, p.y - pk.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = p;
        }
      }

      if (nearest && nearestDist < nearest.stats.magnetRadius && nearestDist > 0.1) {
        const dx = nearest.x - pk.x;
        const dy = nearest.y - pk.y;
        const pull = 580 * (1 - nearestDist / nearest.stats.magnetRadius) + 180;
        const oa = 1 - Math.exp(-9 * dt);
        pk.vx += ((dx / nearestDist) * pull - pk.vx) * oa;
        pk.vy += ((dy / nearestDist) * pull - pk.vy) * oa;
      } else {
        pk.vx *= damp;
        pk.vy *= damp;
      }

      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;

      if (nearest && nearestDist <= nearest.radius + 18) {
        room.pickups.splice(i, 1);
        if (pk.kind === 'repair') {
          if (nearest.hp < nearest.stats.maxHp) {
            nearest.hp = Math.min(nearest.stats.maxHp, nearest.hp + 1);
            room.events.push({ type: 'pickup', x: nearest.x, y: nearest.y, playerId: nearest.id, color: '#34d399', text: 'HULL +1' });
          } else {
            nearest.score += 150;
            room.events.push({ type: 'pickup', x: nearest.x, y: nearest.y, playerId: nearest.id, color: '#34d399', text: '+150' });
          }
        } else {
          nearest.score += 25 * nearest.combo;
          nearest.novaCharge = Math.min(100, nearest.novaCharge + 5 * nearest.stats.novaChargeGain);
          room.events.push({ type: 'pickup', x: nearest.x, y: nearest.y, playerId: nearest.id });
        }
      }
    }
  }

  private finalizeMatch(room: RoomInstance, outcome: 'victory' | 'defeat'): void {
    this.stopSimulation(room);
    room.phase = 'gameover';

    const boss = room.enemies.find((e) => isBossKind(e.kind) && e.state !== 'ko');
    const bossHpRemainingPct = boss ? Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) : 0;
    const levelDef = getLevelById(room.activeLevelId);

    const standings: SquadStanding[] = Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        score: Math.round(p.score),
        kills: p.kills,
        alive: p.alive,
      }))
      .sort((a, b) => b.score - a.score);

    const mvp = standings[0];
    const lobby = this.serializeLobby(room);
    const finalSnapshot = this.buildSnapshot(room);

    for (const p of room.players.values()) {
      if (!p.connected) continue;
      const summary: RunSummary = {
        outcome,
        mode: 'coop',
        roomCode: room.code,
        mvpName: mvp?.name || p.name,
        squadStandings: standings,
        score: Math.round(p.score),
        bestScore: Math.round(p.score),
        waveReached: room.wave,
        levelId: levelDef.id,
        levelName: levelDef.name,
        enemiesDefeated: p.kills,
        shotsReflected: p.reflected,
        closeCalls: p.closeCalls,
        pointsEarned: Math.round(p.score),
        clearTimeSeconds: Math.round(room.runElapsed),
        damageTaken: p.damageTaken,
        bossHpRemainingPct,
        difficulty: room.difficulty,
        skinId: p.skin,
        challengeId: null,
        challengeBonusPoints: 0,
        eliminatedBy: outcome === 'defeat' ? room.lastDamageSource : null,
        botScore: room.botScore,
        hasNextLevel: false,
      };
      this.send(p.ws, {
        type: 'game:over',
        lobby,
        snapshot: finalSnapshot,
        summary,
      });
    }
  }

  private buildSnapshot(room: RoomInstance): MultiplayerSnapshot {
    const boss = room.enemies.find((e) => isBossKind(e.kind) && e.state !== 'ko');
    const enemiesRemaining = room.waveSpawnRemaining + room.enemies.filter((e) => e.state !== 'ko').length;

    const players: NetPilotState[] = Array.from(room.players.values())
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        slot: p.slot,
        name: p.name,
        color: p.color,
        skin: p.skin,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        angle: Math.round(p.angle * 1000) / 1000,
        hp: p.hp,
        maxHp: p.stats.maxHp,
        invuln: Math.round(p.invulnTimer * 100) / 100,
        dash: Math.round(p.dashActiveTimer * 100) / 100,
        dashReady: Math.round((1 - Math.min(1, p.dashCooldownTimer / p.stats.dashCooldown)) * 100) / 100,
        nova: Math.round(p.novaCharge),
        score: Math.round(p.score),
        combo: p.combo,
        kills: p.kills,
        reflected: p.reflected,
        closeCalls: p.closeCalls,
        alive: p.alive,
        connected: p.connected,
        wingmen: p.wingmen.length,
        boost: Math.round(p.boostTimer * 10) / 10,
        reviveProgress: Math.round(p.reviveProgress * 100) / 100,
      }));

    const enemies: NetEnemyState[] = room.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      x: Math.round(e.x * 10) / 10,
      y: Math.round(e.y * 10) / 10,
      vx: Math.round(e.vx),
      vy: Math.round(e.vy),
      angle: Math.round(e.angle * 1000) / 1000,
      radius: e.radius,
      hp: Math.round(e.hp),
      maxHp: Math.round(e.maxHp),
      state: e.state,
      stateTimer: Math.round(e.stateTimer * 100) / 100,
      shieldAngle: Math.round(e.shieldAngle * 1000) / 1000,
      healTargetId: e.healTargetId,
      hitFlash: Math.round(e.hitFlash * 100) / 100,
    }));

    const projectiles: NetProjectileState[] = room.projectiles.map((pr) => ({
      id: pr.id,
      fromPlayer: pr.fromPlayer,
      x: Math.round(pr.x * 10) / 10,
      y: Math.round(pr.y * 10) / 10,
      vx: Math.round(pr.vx),
      vy: Math.round(pr.vy),
      radius: pr.radius,
      color: pr.color,
      reflected: pr.reflected,
    }));

    const pickups: NetPickupState[] = room.pickups.map((pk) => ({
      id: pk.id,
      kind: pk.kind,
      x: Math.round(pk.x * 10) / 10,
      y: Math.round(pk.y * 10) / 10,
    }));

    const nodes: NetNodeState[] = room.nodes.map((n) => ({
      x: n.x,
      y: n.y,
      radius: n.radius,
      cooldown: Math.round(n.cooldown * 10) / 10,
    }));

    return {
      tick: room.tick,
      wave: room.wave,
      levelId: room.activeLevelId,
      targetVictoryWave: room.targetVictoryWave,
      enemiesRemaining,
      bossName: boss ? getEnemyDisplayName(boss.kind).toUpperCase() : null,
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? Math.round(boss.maxHp) : 0,
      players,
      enemies,
      projectiles,
      pickups,
      nodes,
      events: room.events,
      dynamicTier: room.dynamicState.tier,
      dynamicStreakSeconds: Math.round(room.dynamicState.streakSeconds * 10) / 10,
    };
  }

  private pruneIdleRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
      const idleMs = now - room.lastActivityAt;
      if ((!anyConnected && idleMs > 60_000) || idleMs > 30 * 60_000) {
        this.stopSimulation(room);
        this.rooms.delete(code);
      }
    }
  }
}

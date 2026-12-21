import type { Server as HttpServer } from 'http';
import crypto from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BlockId,
  ChatMessage,
  ClientMessage,
  DropState,
  MobState,
  RemotePlayer,
  ServerMessage,
  TerrainType,
  WorldConfig,
} from '../src/game/types.ts';

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  player: RemotePlayer;
  lastMoveSent: number;
  lastChatSent: number;
}

interface GameRoom {
  code: string;
  hostId: string;
  worldConfig: WorldConfig;
  blockDeltas: Map<string, BlockId>;
  timeOfDay: number;
  dayCount: number;
  clients: Map<string, ConnectedClient>;
  drops: Map<string, DropState>;
  mobs: MobState[];
  chat: ChatMessage[];
  createdAt: number;
  lastActivity: number;
}

const PLAYER_COLORS = [
  '#3b82f6',
  '#ef4444',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
];

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_HISTORY = 50;
const MAX_DELTAS_PER_ROOM = 100000;
const MAX_DROPS_PER_ROOM = 120;
const MAX_MESSAGE_BYTES = 128 * 1024;
const ROOM_IDLE_TTL_MS = 1000 * 60 * 60; // 1 hour
const VALID_TERRAINS: TerrainType[] = [
  'normal',
  'flat',
  'desert',
  'arctic',
  'antarctic',
  'mountain',
  'mixed',
];

function sanitizeText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen) || fallback;
}

function finiteNumber(value: unknown, fallback = 0, min = -1e6, max = 1e6): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function generateRoomCode(existing: Map<string, GameRoom>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[bytes[i] % ROOM_CODE_CHARS.length];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
}

function sendJson(ws: WebSocket, payload: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export class MultiplayerServer {
  private readonly wss: WebSocketServer;
  private readonly rooms = new Map<string, GameRoom>();
  private readonly clients = new Map<string, ConnectedClient>();
  private readonly cleanupInterval: NodeJS.Timeout;

  constructor(httpServer: HttpServer) {
    this.wss = new WebSocketServer({
      server: httpServer,
      path: '/ws',
      maxPayload: MAX_MESSAGE_BYTES,
    });

    this.wss.on('connection', (ws) => this.handleConnection(ws));

    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [code, room] of this.rooms.entries()) {
        if (room.clients.size === 0 && now - room.lastActivity > ROOM_IDLE_TTL_MS) {
          this.rooms.delete(code);
        }
      }
    }, 60_000);
  }

  public getActiveRoomsSummary() {
    return Array.from(this.rooms.values()).map((room) => ({
      code: room.code,
      worldName: room.worldConfig.name,
      mode: room.worldConfig.mode,
      terrain: room.worldConfig.terrain,
      difficulty: room.worldConfig.difficulty,
      playerCount: room.clients.size,
      createdAt: room.createdAt,
    }));
  }

  public close(): void {
    clearInterval(this.cleanupInterval);
    this.wss.close();
  }

  private broadcast(room: GameRoom, payload: ServerMessage, excludeClientId?: string): void {
    const serialized = JSON.stringify(payload);
    for (const client of room.clients.values()) {
      if (excludeClientId && client.id === excludeClientId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(serialized);
      }
    }
  }

  private addSystemChat(room: GameRoom, text: string): void {
    const msg: ChatMessage = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: '시스템',
      text,
      system: true,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT_HISTORY) room.chat.shift();
    this.broadcast(room, { type: 'chat:message', message: msg });
  }

  private leaveCurrentRoom(client: ConnectedClient): void {
    if (!client.roomCode) return;
    const room = this.rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;

    room.clients.delete(client.id);
    room.lastActivity = Date.now();
    this.broadcast(room, { type: 'player:left', playerId: client.id });
    this.addSystemChat(room, `${client.player.name}님이 퇴장했습니다.`);

    if (room.hostId === client.id && room.clients.size > 0) {
      const nextHost = room.clients.values().next().value as ConnectedClient;
      room.hostId = nextHost.id;
      this.addSystemChat(room, `${nextHost.player.name}님이 방장이 되었습니다.`);
    }
    if (room.clients.size === 0) {
      this.rooms.delete(room.code);
    }
  }

  private handleConnection(ws: WebSocket): void {
    const id = `p_${crypto.randomBytes(6).toString('hex')}`;
    const color = PLAYER_COLORS[this.clients.size % PLAYER_COLORS.length];

    const client: ConnectedClient = {
      id,
      ws,
      roomCode: null,
      player: {
        id,
        name: 'Player',
        color,
        x: 0.5,
        y: 20,
        z: 0.5,
        yaw: 0,
        pitch: 0,
        flying: false,
        heldItem: null,
        swingSeq: 0,
        hp: 20,
        mode: 'creative',
        sleeping: false,
      },
      lastMoveSent: 0,
      lastChatSent: 0,
    };

    this.clients.set(id, client);

    ws.on('message', (raw) => {
      try {
        const text = typeof raw === 'string' ? raw : raw.toString('utf8');
        const msg = JSON.parse(text) as ClientMessage;
        if (!msg || typeof msg.type !== 'string') return;
        this.handleMessage(client, msg);
      } catch {
        // Ignore malformed packets safely
      }
    });

    ws.on('close', () => {
      this.leaveCurrentRoom(client);
      this.clients.delete(id);
    });

    ws.on('error', () => {
      this.leaveCurrentRoom(client);
      this.clients.delete(id);
    });
  }

  private handleMessage(client: ConnectedClient, msg: ClientMessage): void {
    const now = Date.now();

    if (msg.type === 'room:create') {
      this.leaveCurrentRoom(client);
      const playerName = sanitizeText(msg.playerName, 16, 'Host');
      const code = generateRoomCode(this.rooms);
      const cfg = msg.worldConfig;
      if (!cfg || typeof cfg !== 'object') {
        sendJson(client.ws, { type: 'room:error', message: '유효하지 않은 월드 설정입니다.' });
        return;
      }

      const mode = cfg.mode === 'survival' ? 'survival' : 'creative';
      const terrain: TerrainType = VALID_TERRAINS.includes(cfg.terrain as TerrainType)
        ? (cfg.terrain as TerrainType)
        : 'normal';
      const validDiff = ['peaceful', 'easy', 'normal', 'hard'].includes(cfg.difficulty)
        ? cfg.difficulty
        : 'normal';

      const worldConfig: WorldConfig = {
        id: sanitizeText(cfg.id, 64, `room_${code}`),
        name: sanitizeText(cfg.name, 32, 'Block World'),
        seed: sanitizeText(cfg.seed, 32, 'block-world'),
        mode,
        terrain,
        difficulty: validDiff,
        multiplayer: true,
        createdAt: now,
        updatedAt: now,
      };

      const blockDeltas = new Map<string, BlockId>();
      if (Array.isArray(msg.blockDeltas)) {
        for (const entry of msg.blockDeltas.slice(0, MAX_DELTAS_PER_ROOM)) {
          if (
            Array.isArray(entry) &&
            typeof entry[0] === 'string' &&
            /^-?\d+,-?\d+,-?\d+$/.test(entry[0]) &&
            typeof entry[1] === 'number' &&
            entry[1] >= 0 &&
            entry[1] <= 128
          ) {
            blockDeltas.set(entry[0], Math.floor(entry[1]) as BlockId);
          }
        }
      }

      client.player.name = playerName;
      client.player.mode = mode;

      const room: GameRoom = {
        code,
        hostId: client.id,
        worldConfig,
        blockDeltas,
        timeOfDay: finiteNumber(msg.timeOfDay, 0.2, 0, 1),
        dayCount: 1,
        clients: new Map([[client.id, client]]),
        drops: new Map(),
        mobs: [],
        chat: [],
        createdAt: now,
        lastActivity: now,
      };

      this.rooms.set(code, room);
      client.roomCode = code;

      sendJson(client.ws, {
        type: 'room:joined',
        roomCode: code,
        playerId: client.id,
        isHost: true,
        worldConfig,
        blockDeltas: Array.from(blockDeltas.entries()),
        timeOfDay: room.timeOfDay,
        dayCount: room.dayCount,
        players: [client.player],
        drops: [],
        mobs: [],
        chat: room.chat,
      });

      this.addSystemChat(room, `${playerName}님이 방(${code})을 생성했습니다.`);
      return;
    }

    if (msg.type === 'room:join') {
      const code = sanitizeText(msg.roomCode, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const room = this.rooms.get(code);
      if (!room) {
        sendJson(client.ws, {
          type: 'room:error',
          message: `방 코드 "${code}"를 찾을 수 없습니다.`,
        });
        return;
      }

      this.leaveCurrentRoom(client);
      const playerName = sanitizeText(msg.playerName, 16, 'Guest');
      client.player.name = playerName;
      client.player.mode = room.worldConfig.mode;
      client.roomCode = code;
      room.clients.set(client.id, client);
      room.lastActivity = now;

      sendJson(client.ws, {
        type: 'room:joined',
        roomCode: code,
        playerId: client.id,
        isHost: false,
        worldConfig: room.worldConfig,
        blockDeltas: Array.from(room.blockDeltas.entries()),
        timeOfDay: room.timeOfDay,
        dayCount: room.dayCount,
        players: Array.from(room.clients.values()).map((c) => c.player),
        drops: Array.from(room.drops.values()),
        mobs: room.mobs,
        chat: room.chat,
      });

      this.broadcast(room, { type: 'player:joined', player: client.player }, client.id);
      this.addSystemChat(room, `${playerName}님이 월드에 참여했습니다.`);
      return;
    }

    if (msg.type === 'room:leave') {
      this.leaveCurrentRoom(client);
      return;
    }

    const room = client.roomCode ? this.rooms.get(client.roomCode) : undefined;
    if (!room) return;
    room.lastActivity = now;

    switch (msg.type) {
      case 'player:move': {
        if (now - client.lastMoveSent < 25) return; // cap ~40Hz per player
        client.lastMoveSent = now;
        client.player.x = finiteNumber(msg.x, client.player.x, -4000, 4000);
        client.player.y = finiteNumber(msg.y, client.player.y, -10, 128);
        client.player.z = finiteNumber(msg.z, client.player.z, -4000, 4000);
        client.player.yaw = finiteNumber(msg.yaw, client.player.yaw, -100, 100);
        client.player.pitch = finiteNumber(msg.pitch, client.player.pitch, -2, 2);
        client.player.flying = Boolean(msg.flying);
        client.player.heldItem =
          typeof msg.heldItem === 'number' && msg.heldItem >= 0 && msg.heldItem <= 500
            ? (Math.floor(msg.heldItem) as RemotePlayer['heldItem'])
            : null;
        client.player.hp = finiteNumber(msg.hp, client.player.hp, 0, 20);
        if (typeof msg.sleeping === 'boolean') client.player.sleeping = msg.sleeping;

        this.broadcast(room, { type: 'player:state', player: client.player }, client.id);
        break;
      }

      case 'player:swing': {
        client.player.swingSeq += 1;
        this.broadcast(room, { type: 'player:swing', playerId: client.id }, client.id);
        break;
      }

      case 'block:set': {
        const bx = Math.floor(finiteNumber(msg.x, 0, -4000, 4000));
        const by = Math.floor(finiteNumber(msg.y, 0, 0, 63));
        const bz = Math.floor(finiteNumber(msg.z, 0, -4000, 4000));
        const blockId = Math.floor(finiteNumber(msg.blockId, 0, 0, 128)) as BlockId;
        const key = `${bx},${by},${bz}`;
        if (room.blockDeltas.size < MAX_DELTAS_PER_ROOM || room.blockDeltas.has(key)) {
          room.blockDeltas.set(key, blockId);
        }
        this.broadcast(room, {
          type: 'block:update',
          x: bx,
          y: by,
          z: bz,
          blockId,
          byPlayerId: client.id,
        });
        break;
      }

      case 'drop:spawn': {
        if (!msg.drop || typeof msg.drop.id !== 'string') return;
        if (room.drops.size >= MAX_DROPS_PER_ROOM) {
          const oldest = room.drops.keys().next().value;
          if (oldest) room.drops.delete(oldest);
        }
        const safeDrop: DropState = {
          id: sanitizeText(msg.drop.id, 64),
          itemId: Math.floor(finiteNumber(msg.drop.itemId, 1, 1, 500)) as DropState['itemId'],
          count: Math.floor(finiteNumber(msg.drop.count, 1, 1, 64)),
          x: finiteNumber(msg.drop.x, 0, -4000, 4000),
          y: finiteNumber(msg.drop.y, 15, 0, 128),
          z: finiteNumber(msg.drop.z, 0, -4000, 4000),
          vx: finiteNumber(msg.drop.vx, 0, -20, 20),
          vy: finiteNumber(msg.drop.vy, 0, -20, 20),
          vz: finiteNumber(msg.drop.vz, 0, -20, 20),
          age: 0,
        };
        if (!safeDrop.id) return;
        room.drops.set(safeDrop.id, safeDrop);
        this.broadcast(room, { type: 'drop:added', drop: safeDrop }, client.id);
        break;
      }

      case 'drop:pickup': {
        const dropId = sanitizeText(msg.dropId, 64);
        if (!dropId || !room.drops.has(dropId)) return;
        room.drops.delete(dropId);
        this.broadcast(room, { type: 'drop:removed', dropId });
        break;
      }

      case 'mob:sync': {
        // Only host publishes authoritative mob list
        if (client.id !== room.hostId) return;
        if (!Array.isArray(msg.mobs)) return;
        room.mobs = msg.mobs.slice(0, 64);
        this.broadcast(room, { type: 'mob:updated', mobs: room.mobs }, client.id);
        break;
      }

      case 'mob:damage': {
        const mobId = sanitizeText(msg.mobId, 64);
        if (!mobId) return;
        this.broadcast(room, {
          type: 'mob:damaged',
          mobId,
          damage: finiteNumber(msg.damage, 1, 0, 40),
          knockX: finiteNumber(msg.knockX, 0, -20, 20),
          knockZ: finiteNumber(msg.knockZ, 0, -20, 20),
          byPlayerId: client.id,
        });
        break;
      }

      case 'chat:send': {
        if (now - client.lastChatSent < 250) return;
        client.lastChatSent = now;
        const text = sanitizeText(msg.text, 220);
        if (!text) return;
        const chatMsg: ChatMessage = {
          id: `msg_${now}_${Math.random().toString(36).slice(2, 6)}`,
          sender: client.player.name,
          senderColor: client.player.color,
          text,
          timestamp: now,
        };
        room.chat.push(chatMsg);
        if (room.chat.length > MAX_CHAT_HISTORY) room.chat.shift();
        this.broadcast(room, { type: 'chat:message', message: chatMsg });
        break;
      }

      case 'world:sleep': {
        room.timeOfDay = 0.06; // Sunrise
        room.dayCount += 1;
        this.broadcast(room, {
          type: 'world:time',
          timeOfDay: room.timeOfDay,
          dayCount: room.dayCount,
          slept: true,
        });
        this.addSystemChat(
          room,
          `${client.player.name}님이 침대에서 잠들어 아침(${room.dayCount}일차)이 되었습니다.`,
        );
        break;
      }

      case 'mode:set': {
        if (client.id !== room.hostId) return;
        const mode = msg.mode === 'survival' ? 'survival' : 'creative';
        room.worldConfig.mode = mode;
        for (const c of room.clients.values()) {
          c.player.mode = mode;
        }
        this.broadcast(room, { type: 'world:mode', mode });
        this.addSystemChat(
          room,
          `게임 모드가 ${mode === 'creative' ? '크리에이티브' : '서바이벌'}로 변경되었습니다.`,
        );
        break;
      }
    }
  }
}

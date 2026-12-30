import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ClientMessage,
  FIGHTER_MAP,
  FighterId,
  LobbyRoomSummary,
  MAX_ROUNDS,
  NetFightEvent,
  NetFighterState,
  NetRoomSnapshot,
  PUNCH_CONFIG,
  PunchType,
  RING_HALF_SIZE,
  ROUND_DURATION_SEC,
  ServerMessage,
  getFighterById,
} from './src/shared/fighters.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  name: string;
  fighterId: FighterId;
  roomCode: string | null;
}

interface ActivePunch {
  attackerId: string;
  punch: PunchType;
  hitTime: number;
  resolved: boolean;
}

interface ServerFighterRuntime extends NetFighterState {
  clientId: string;
  punchCooldown: number;
  recoveryProgress: number;
  lastMoveAt: number;
}

interface ServerRoom {
  code: string;
  phase: NetRoomSnapshot['phase'];
  round: number;
  roundTime: number;
  countdown: number;
  breakTimer: number;
  knockdownTargetId: string | null;
  knockdownCount: number;
  knockdownTimer: number;
  winnerId: string | null;
  method: NetRoomSnapshot['method'];
  slots: [ServerFighterRuntime | null, ServerFighterRuntime | null];
  pendingPunches: ActivePunch[];
  lastBroadcastAt: number;
  createdAt: number;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, ServerRoom>();
let clientCounter = 1;

function safeSend(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().replace(/[<>]/g, '') : '';
  return (s || 'Contender').slice(0, 24);
}

function sanitizeFighterId(raw: unknown): FighterId {
  if (typeof raw === 'string' && raw in FIGHTER_MAP) {
    return raw as FighterId;
  }
  return 'marcus_cole';
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function createFighterRuntime(client: ConnectedClient, slot: 0 | 1): ServerFighterRuntime {
  const profile = getFighterById(client.fighterId);
  const maxHp = Math.round(90 + profile.stats.chin * 0.45);
  return {
    clientId: client.id,
    id: client.id,
    name: client.name,
    fighterId: profile.id,
    x: 0,
    z: slot === 0 ? 1.05 : -1.05,
    yaw: slot === 0 ? 0 : Math.PI,
    hp: maxHp,
    maxHp,
    stamina: 100,
    specialCharge: 25,
    specialBuffTimer: 0,
    guarding: false,
    slip: 0,
    knockdowns: 0,
    downTimer: 0,
    stunTimer: 0,
    score: 0,
    landed: 0,
    thrown: 0,
    punchCooldown: 0,
    recoveryProgress: 0,
    lastMoveAt: Date.now(),
  };
}

function toSnapshot(room: ServerRoom): NetRoomSnapshot {
  const strip = (f: ServerFighterRuntime | null): NetFighterState | null => {
    if (!f) return null;
    return {
      id: f.id,
      name: f.name,
      fighterId: f.fighterId,
      x: Number(f.x.toFixed(3)),
      z: Number(f.z.toFixed(3)),
      yaw: Number(f.yaw.toFixed(3)),
      hp: Number(f.hp.toFixed(1)),
      maxHp: f.maxHp,
      stamina: Number(f.stamina.toFixed(1)),
      specialCharge: Number(f.specialCharge.toFixed(0)),
      specialBuffTimer: Number(f.specialBuffTimer.toFixed(2)),
      guarding: f.guarding,
      slip: f.slip,
      knockdowns: f.knockdowns,
      downTimer: Number(f.downTimer.toFixed(2)),
      stunTimer: Number(f.stunTimer.toFixed(2)),
      score: f.score,
      landed: f.landed,
      thrown: f.thrown,
    };
  };
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    roundTime: Number(room.roundTime.toFixed(1)),
    countdown: Number(room.countdown.toFixed(1)),
    knockdownTargetId: room.knockdownTargetId,
    knockdownCount: room.knockdownCount,
    winnerId: room.winnerId,
    method: room.method,
    fighters: [strip(room.slots[0])!, strip(room.slots[1])],
  };
}

function broadcastRoom(room: ServerRoom, msg: ServerMessage): void {
  for (const f of room.slots) {
    if (!f) continue;
    const c = clients.get(f.clientId);
    if (c) safeSend(c.ws, msg);
  }
}

function getLobbySummaries(): LobbyRoomSummary[] {
  const list: LobbyRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.phase === 'ended') continue;
    const host = room.slots[0];
    if (!host) continue;
    list.push({
      code: room.code,
      hostName: host.name,
      hostFighterId: host.fighterId,
      players: room.slots[1] ? 2 : 1,
      status: room.slots[1] ? 'fighting' : 'waiting',
    });
  }
  return list.slice(0, 20);
}

function broadcastLobby(): void {
  const payload: ServerMessage = {
    type: 'lobby_update',
    onlineCount: clients.size,
    rooms: getLobbySummaries(),
  };
  for (const c of clients.values()) {
    if (!c.roomCode) {
      safeSend(c.ws, payload);
    }
  }
}

function leaveRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const slotIdx = room.slots[0]?.clientId === client.id ? 0 : room.slots[1]?.clientId === client.id ? 1 : -1;
  if (slotIdx === -1) return;

  const other = room.slots[slotIdx === 0 ? 1 : 0];
  if (room.phase !== 'ended' && room.phase !== 'waiting' && other) {
    room.phase = 'ended';
    room.winnerId = other.id;
    room.method = 'FORFEIT';
    const ev: NetFightEvent = {
      type: 'ko',
      winnerId: other.id,
      method: 'FORFEIT',
      round: room.round,
    };
    broadcastRoom(room, { type: 'fight_event', event: ev });
    broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
  }

  room.slots[slotIdx] = null;
  if (!room.slots[0] && !room.slots[1]) {
    rooms.delete(room.code);
  }
  broadcastLobby();
}

function startCountdown(room: ServerRoom): void {
  room.phase = 'countdown';
  room.countdown = 3.0;
  room.round = 1;
  room.roundTime = ROUND_DURATION_SEC;
  room.winnerId = null;
  room.method = null;
  room.pendingPunches = [];
  if (room.slots[0]) {
    room.slots[0].x = 0;
    room.slots[0].z = 1.05;
    room.slots[0].yaw = 0;
  }
  if (room.slots[1]) {
    room.slots[1].x = 0;
    room.slots[1].z = -1.05;
    room.slots[1].yaw = Math.PI;
  }
}

function createRoomWithHost(client: ConnectedClient): ServerRoom {
  leaveRoom(client);
  const code = generateRoomCode();
  const room: ServerRoom = {
    code,
    phase: 'waiting',
    round: 1,
    roundTime: ROUND_DURATION_SEC,
    countdown: 3.0,
    breakTimer: 0,
    knockdownTargetId: null,
    knockdownCount: 0,
    knockdownTimer: 0,
    winnerId: null,
    method: null,
    slots: [createFighterRuntime(client, 0), null],
    pendingPunches: [],
    lastBroadcastAt: 0,
    createdAt: Date.now(),
  };
  rooms.set(code, room);
  client.roomCode = code;
  safeSend(client.ws, {
    type: 'room_joined',
    code,
    slot: 0,
    snapshot: toSnapshot(room),
  });
  broadcastLobby();
  return room;
}

function joinExistingRoom(client: ConnectedClient, room: ServerRoom): void {
  if (room.slots[1] || room.phase !== 'waiting') {
    safeSend(client.ws, { type: 'error', message: 'Room is already full or in progress.' });
    return;
  }
  leaveRoom(client);
  room.slots[1] = createFighterRuntime(client, 1);
  client.roomCode = room.code;
  startCountdown(room);
  safeSend(client.ws, {
    type: 'room_joined',
    code: room.code,
    slot: 1,
    snapshot: toSnapshot(room),
  });
  broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
  broadcastLobby();
}

function triggerKnockdownCheck(room: ServerRoom, attacker: ServerFighterRuntime, defender: ServerFighterRuntime): void {
  if (defender.hp > 0) return;
  defender.knockdowns += 1;
  defender.downTimer = 10;
  defender.recoveryProgress = 0;
  room.knockdownTargetId = defender.id;
  room.knockdownCount = 0;
  room.knockdownTimer = 0;

  if (defender.knockdowns >= 3) {
    room.phase = 'ended';
    room.winnerId = attacker.id;
    room.method = 'TKO';
    broadcastRoom(room, {
      type: 'fight_event',
      event: { type: 'ko', winnerId: attacker.id, targetId: defender.id, method: 'TKO', round: room.round },
    });
  } else {
    room.phase = 'knockdown';
    broadcastRoom(room, {
      type: 'fight_event',
      event: { type: 'knockdown', attackerId: attacker.id, targetId: defender.id, round: room.round },
    });
  }
  broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
}

function resolvePunch(room: ServerRoom, punchEvt: ActivePunch): void {
  const f0 = room.slots[0];
  const f1 = room.slots[1];
  if (!f0 || !f1) return;

  const attacker = f0.id === punchEvt.attackerId ? f0 : f1;
  const defender = attacker === f0 ? f1 : f0;
  if (attacker.downTimer > 0 || defender.downTimer > 0) return;

  const cfg = PUNCH_CONFIG[punchEvt.punch];
  const atkProfile = getFighterById(attacker.fighterId);
  const defProfile = getFighterById(defender.fighterId);

  const dx = defender.x - attacker.x;
  const dz = defender.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  const reachBonus = (atkProfile.stats.reach - 70) * 0.008;
  const effectiveRange = cfg.range + reachBonus;

  if (dist > effectiveRange) {
    return;
  }

  // Slip evasion check
  if (
    (punchEvt.punch === 'jab' || punchEvt.punch === 'cross') &&
    (defender.slip === -1 || defender.slip === 1)
  ) {
    defender.specialCharge = Math.min(100, defender.specialCharge + 14);
    broadcastRoom(room, {
      type: 'fight_event',
      event: { type: 'slip', attackerId: attacker.id, targetId: defender.id, punch: punchEvt.punch },
    });
    return;
  }
  if (
    (punchEvt.punch === 'left_hook' || punchEvt.punch === 'right_hook') &&
    defender.slip === 2
  ) {
    defender.specialCharge = Math.min(100, defender.specialCharge + 16);
    broadcastRoom(room, {
      type: 'fight_event',
      event: { type: 'slip', attackerId: attacker.id, targetId: defender.id, punch: punchEvt.punch },
    });
    return;
  }

  const powerMult = (0.8 + atkProfile.stats.power / 160) * (attacker.specialBuffTimer > 0 && atkProfile.special.type === 'reign' ? 1.4 : 1.0);
  const chinResist = 1 - (defProfile.stats.chin - 65) * 0.004;
  const armorMult = defender.specialBuffTimer > 0 && defProfile.special.type === 'armor' ? 0.4 : 1.0;
  const staminaFactor = 0.72 + (attacker.stamina / 100) * 0.28;
  let dmg = cfg.damage * powerMult * chinResist * armorMult * staminaFactor;

  // Counter-punch window when defender is mid-punch or low stamina
  const isCounter = defender.punchCooldown > 0.08 && !defender.guarding;
  if (isCounter) {
    dmg *= 1.42;
  }

  const attackerIgnoresBlock = attacker.specialBuffTimer > 0 && atkProfile.special.type === 'armor';
  if (defender.guarding && punchEvt.punch !== 'uppercut' && !attackerIgnoresBlock) {
    const blockedDmg = dmg * (1 - 0.72 + cfg.guardBreak * 0.16);
    defender.hp = Math.max(1, defender.hp - blockedDmg);
    defender.stamina = Math.max(0, defender.stamina - cfg.staminaCost * 0.55);
    defender.specialCharge = Math.min(100, defender.specialCharge + 7);
    attacker.specialCharge = Math.min(100, attacker.specialCharge + 5);
    broadcastRoom(room, {
      type: 'fight_event',
      event: {
        type: 'block',
        attackerId: attacker.id,
        targetId: defender.id,
        punch: punchEvt.punch,
        damage: Number(blockedDmg.toFixed(1)),
      },
    });
    return;
  }

  if (defender.guarding && punchEvt.punch === 'uppercut') {
    dmg *= 0.62;
  }

  defender.hp = Math.max(0, defender.hp - dmg);
  defender.stunTimer = Math.max(defender.stunTimer, isCounter ? 0.34 : cfg.isHeavy ? 0.22 : 0.12);
  attacker.landed += 1;
  attacker.score += Math.round(dmg * (isCounter ? 2.2 : 1.4));
  attacker.specialCharge = Math.min(100, attacker.specialCharge + (isCounter ? 20 : cfg.isHeavy ? 14 : 9));
  defender.specialCharge = Math.min(100, defender.specialCharge + 6);

  broadcastRoom(room, {
    type: 'fight_event',
    event: {
      type: isCounter ? 'counter' : 'hit',
      attackerId: attacker.id,
      targetId: defender.id,
      punch: punchEvt.punch,
      damage: Number(dmg.toFixed(1)),
      isCounter,
    },
  });

  triggerKnockdownCheck(room, attacker, defender);
}

// Fixed 30Hz authoritative tick
const TICK_MS = 33;
setInterval(() => {
  const now = Date.now();
  const dt = TICK_MS / 1000;

  for (const room of rooms.values()) {
    const f0 = room.slots[0];
    const f1 = room.slots[1];
    if (!f0 || !f1) continue;

    if (room.phase === 'countdown') {
      room.countdown -= dt;
      if (room.countdown <= 0) {
        room.phase = 'fighting';
        room.countdown = 0;
        broadcastRoom(room, { type: 'fight_event', event: { type: 'bell', round: room.round } });
      }
    } else if (room.phase === 'fighting') {
      room.roundTime -= dt;

      for (const f of [f0, f1]) {
        const profile = getFighterById(f.fighterId);
        const regen = (11 + profile.stats.stamina * 0.08) * (f.guarding ? 0.45 : 1.0);
        f.stamina = Math.min(100, f.stamina + regen * dt);
        f.punchCooldown = Math.max(0, f.punchCooldown - dt);
        f.stunTimer = Math.max(0, f.stunTimer - dt);
        f.specialBuffTimer = Math.max(0, f.specialBuffTimer - dt);
        f.specialCharge = Math.min(100, f.specialCharge + 2.4 * dt);
      }

      // Enforce fighter separation so they never pass through one another
      const dx = f1.x - f0.x;
      const dz = f1.z - f0.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const minDist = 1.05;
      if (dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        f0.x = clamp(f0.x - nx * push, -RING_HALF_SIZE, RING_HALF_SIZE);
        f0.z = clamp(f0.z - nz * push, -RING_HALF_SIZE, RING_HALF_SIZE);
        f1.x = clamp(f1.x + nx * push, -RING_HALF_SIZE, RING_HALF_SIZE);
        f1.z = clamp(f1.z + nz * push, -RING_HALF_SIZE, RING_HALF_SIZE);
      }

      // Resolve scheduled punches
      for (const p of room.pendingPunches) {
        if (!p.resolved && now >= p.hitTime) {
          p.resolved = true;
          resolvePunch(room, p);
        }
      }
      room.pendingPunches = room.pendingPunches.filter((p) => !p.resolved);

      if (room.roundTime <= 0 && room.phase === 'fighting') {
        room.roundTime = 0;
        broadcastRoom(room, { type: 'fight_event', event: { type: 'bell', round: room.round } });
        if (room.round >= MAX_ROUNDS) {
          room.phase = 'ended';
          room.method = 'DEC';
          room.winnerId = f0.score >= f1.score ? f0.id : f1.id;
          broadcastRoom(room, {
            type: 'fight_event',
            event: { type: 'ko', winnerId: room.winnerId, method: 'DEC', round: room.round },
          });
        } else {
          room.phase = 'round_break';
          room.breakTimer = 4.0;
        }
      }
    } else if (room.phase === 'round_break') {
      room.breakTimer -= dt;
      if (room.breakTimer <= 0) {
        room.round += 1;
        room.roundTime = ROUND_DURATION_SEC;
        room.phase = 'fighting';
        f0.stamina = Math.min(100, f0.stamina + 45);
        f1.stamina = Math.min(100, f1.stamina + 45);
        f0.hp = Math.min(f0.maxHp, f0.hp + f0.maxHp * 0.14);
        f1.hp = Math.min(f1.maxHp, f1.hp + f1.maxHp * 0.14);
        f0.x = 0;
        f0.z = 1.05;
        f1.x = 0;
        f1.z = -1.05;
        broadcastRoom(room, { type: 'fight_event', event: { type: 'bell', round: room.round } });
      }
    } else if (room.phase === 'knockdown') {
      const target = room.slots.find((s) => s?.id === room.knockdownTargetId);
      const other = room.slots.find((s) => s && s.id !== room.knockdownTargetId);
      if (!target || !other) {
        room.phase = 'ended';
      } else {
        room.knockdownTimer += dt;
        const nextCount = Math.min(10, Math.floor(room.knockdownTimer / 0.85) + 1);
        if (nextCount > room.knockdownCount) {
          room.knockdownCount = nextCount;
        }
        if (room.knockdownCount >= 10) {
          room.phase = 'ended';
          room.winnerId = other.id;
          room.method = 'KO';
          broadcastRoom(room, {
            type: 'fight_event',
            event: { type: 'ko', winnerId: other.id, targetId: target.id, method: 'KO', round: room.round },
          });
        }
      }
    }

    if (now - room.lastBroadcastAt >= 33) {
      room.lastBroadcastAt = now;
      broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
    }
  }
}, TICK_MS);

function handleClientMessage(client: ConnectedClient, msg: ClientMessage): void {
  switch (msg.type) {
    case 'hello': {
      client.name = sanitizeName(msg.name);
      client.fighterId = sanitizeFighterId(msg.fighterId);
      broadcastLobby();
      break;
    }
    case 'list_rooms': {
      safeSend(client.ws, {
        type: 'lobby_update',
        onlineCount: clients.size,
        rooms: getLobbySummaries(),
      });
      break;
    }
    case 'quick_match': {
      client.name = sanitizeName(msg.name);
      client.fighterId = sanitizeFighterId(msg.fighterId);
      for (const room of rooms.values()) {
        if (room.phase === 'waiting' && room.slots[0] && !room.slots[1] && room.slots[0].clientId !== client.id) {
          joinExistingRoom(client, room);
          return;
        }
      }
      createRoomWithHost(client);
      break;
    }
    case 'create_room': {
      client.name = sanitizeName(msg.name);
      client.fighterId = sanitizeFighterId(msg.fighterId);
      createRoomWithHost(client);
      break;
    }
    case 'join_room': {
      client.name = sanitizeName(msg.name);
      client.fighterId = sanitizeFighterId(msg.fighterId);
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) {
        safeSend(client.ws, { type: 'error', message: `Room ${code} not found.` });
        return;
      }
      joinExistingRoom(client, room);
      break;
    }
    case 'leave_room': {
      leaveRoom(client);
      break;
    }
    case 'input_move': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.phase === 'ended') return;
      const f = room.slots.find((s) => s?.clientId === client.id);
      if (!f || f.downTimer > 0) return;
      f.x = clamp(Number(msg.x) || 0, -RING_HALF_SIZE, RING_HALF_SIZE);
      f.z = clamp(Number(msg.z) || 0, -RING_HALF_SIZE, RING_HALF_SIZE);
      f.yaw = Number(msg.yaw) || 0;
      f.guarding = Boolean(msg.guarding);
      f.slip = msg.slip === -1 || msg.slip === 1 || msg.slip === 2 ? msg.slip : 0;
      f.lastMoveAt = Date.now();
      break;
    }
    case 'input_punch': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.phase !== 'fighting') return;
      const f = room.slots.find((s) => s?.clientId === client.id);
      if (!f || f.downTimer > 0 || f.stunTimer > 0 || f.punchCooldown > 0) return;
      if (!(msg.punch in PUNCH_CONFIG)) return;
      const cfg = PUNCH_CONFIG[msg.punch];
      if (f.stamina < cfg.staminaCost * 0.5) return;

      const profile = getFighterById(f.fighterId);
      const speedMult = (1 - (profile.stats.speed - 65) * 0.0055) * (f.specialBuffTimer > 0 && profile.special.type === 'reign' ? 0.78 : 1.0);
      f.stamina = Math.max(0, f.stamina - cfg.staminaCost);
      f.punchCooldown = (cfg.windupSec + cfg.activeSec + cfg.recoverySec) * speedMult;
      f.thrown += 1;

      room.pendingPunches.push({
        attackerId: f.id,
        punch: msg.punch,
        hitTime: Date.now() + cfg.windupSec * speedMult * 1000,
        resolved: false,
      });

      broadcastRoom(room, {
        type: 'fight_event',
        event: { type: 'punch', attackerId: f.id, punch: msg.punch },
      });
      break;
    }
    case 'input_special': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.phase !== 'fighting') return;
      const f = room.slots.find((s) => s?.clientId === client.id);
      const other = room.slots.find((s) => s && s.clientId !== client.id);
      if (!f || !other || f.downTimer > 0 || f.specialCharge < 100) return;

      const profile = getFighterById(f.fighterId);
      f.specialCharge = 0;
      const sp = profile.special;

      broadcastRoom(room, {
        type: 'fight_event',
        event: {
          type: 'special',
          attackerId: f.id,
          targetId: other.id,
          specialName: sp.name,
          specialType: sp.type,
        },
      });

      const dist = Math.hypot(other.x - f.x, other.z - f.z);
      if (sp.type === 'flurry') {
        // 3 rapid guaranteed-cadence strikes
        const now = Date.now();
        f.punchCooldown = 0.52;
        f.thrown += 3;
        room.pendingPunches.push(
          { attackerId: f.id, punch: 'jab', hitTime: now + 90, resolved: false },
          { attackerId: f.id, punch: 'cross', hitTime: now + 220, resolved: false },
          { attackerId: f.id, punch: 'jab', hitTime: now + 360, resolved: false },
        );
      } else if (sp.type === 'armor') {
        f.specialBuffTimer = sp.durationSec;
        f.hp = Math.min(f.maxHp, f.hp + 12);
      } else if (sp.type === 'reign') {
        f.specialBuffTimer = sp.durationSec;
        f.hp = Math.min(f.maxHp, f.hp + 10);
        f.stamina = Math.min(100, f.stamina + 32);
      } else if (sp.type === 'counter' && dist <= 2.95) {
        const dmg = 26;
        other.hp = Math.max(0, other.hp - dmg);
        other.stunTimer = 0.45;
        f.landed += 1;
        f.thrown += 1;
        f.score += 55;
        broadcastRoom(room, {
          type: 'fight_event',
          event: { type: 'counter', attackerId: f.id, targetId: other.id, punch: 'left_hook', damage: dmg, isCounter: true },
        });
        triggerKnockdownCheck(room, f, other);
      } else if (sp.type === 'dash_strike' && dist <= 3.55) {
        const dmg = 24;
        other.hp = Math.max(0, other.hp - dmg);
        other.stunTimer = 0.32;
        f.landed += 1;
        f.thrown += 1;
        f.score += 48;
        broadcastRoom(room, {
          type: 'fight_event',
          event: { type: 'hit', attackerId: f.id, targetId: other.id, punch: 'cross', damage: dmg, isCounter: true },
        });
        triggerKnockdownCheck(room, f, other);
      } else if (sp.type === 'haymaker' && dist <= 2.85) {
        const dmg = 34;
        other.hp = Math.max(0, other.hp - dmg);
        other.stunTimer = 0.55;
        f.landed += 1;
        f.thrown += 1;
        f.score += 72;
        broadcastRoom(room, {
          type: 'fight_event',
          event: { type: 'counter', attackerId: f.id, targetId: other.id, punch: 'right_hook', damage: dmg, isCounter: true },
        });
        triggerKnockdownCheck(room, f, other);
      }
      broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
      break;
    }
    case 'input_recover': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room || room.phase !== 'knockdown') return;
      const f = room.slots.find((s) => s?.clientId === client.id && s.id === room.knockdownTargetId);
      if (!f) return;
      f.recoveryProgress += 1;
      const needed = 6 + f.knockdowns * 3;
      if (f.recoveryProgress >= needed) {
        f.downTimer = 0;
        f.hp = Math.round(f.maxHp * (f.knockdowns === 1 ? 0.55 : 0.36));
        f.stamina = 65;
        room.phase = 'fighting';
        room.knockdownTargetId = null;
        broadcastRoom(room, {
          type: 'fight_event',
          event: { type: 'getup', targetId: f.id },
        });
        broadcastRoom(room, { type: 'room_state', snapshot: toSnapshot(room) });
      }
      break;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: clients.size,
      activeRooms: rooms.size,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    perMessageDeflate: false,
  });

  wss.on('connection', (ws) => {
    const id = `p_${clientCounter++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ConnectedClient = {
      id,
      ws,
      name: 'Contender',
      fighterId: 'marcus_cole',
      roomCode: null,
    };
    clients.set(id, client);

    safeSend(ws, { type: 'welcome', playerId: id, onlineCount: clients.size });
    safeSend(ws, { type: 'lobby_update', onlineCount: clients.size, rooms: getLobbySummaries() });
    broadcastLobby();

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as ClientMessage;
        if (parsed && typeof parsed.type === 'string') {
          handleClientMessage(client, parsed);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      leaveRoom(client);
      clients.delete(id);
      broadcastLobby();
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = fs.existsSync(path.join(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ringside server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

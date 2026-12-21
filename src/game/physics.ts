import { isSolidBlock } from './items';
import { BlockId, type GameMode } from './types';

export const PLAYER_RADIUS = 0.3;
export const PLAYER_HEIGHT = 1.78;
export const PLAYER_EYE_HEIGHT = 1.62;
export const GRAVITY = 24.5;
export const JUMP_SPEED = 8.4;
export const WALK_SPEED = 5.0;
export const SPRINT_SPEED = 7.6;
export const FLY_SPEED = 10.5;
export const WATER_SPEED = 3.2;
export const BREAK_REACH = 6;
export const DEFAULT_PLACE_REACH = 15;
export const PLACE_DISTANCE_OPTIONS = [0, 5, 10, 15, 20] as const;

export function resolvePlaceReach(mode: GameMode, settingValue?: number | null): number {
  if (settingValue === 5 || settingValue === 10 || settingValue === 15 || settingValue === 20) {
    return settingValue;
  }
  return mode === 'creative' ? 20 : 10;
}

export interface BodyState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  onGround: boolean;
  flying: boolean;
  inWater: boolean;
  inLava: boolean;
  coyoteTimer: number;
  fallPeakY: number;
}

export interface MoveInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  descendHeld: boolean;
  sprintHeld: boolean;
  yaw: number;
}

export function overlapsSolid(
  getBlock: (x: number, y: number, z: number) => BlockId,
  x: number,
  y: number,
  z: number,
  radius = PLAYER_RADIUS,
  height = PLAYER_HEIGHT,
): boolean {
  const minX = Math.floor(x - radius);
  const maxX = Math.floor(x + radius);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + height - 0.01);
  const minZ = Math.floor(z - radius);
  const maxZ = Math.floor(z + radius);

  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        if (isSolidBlock(getBlock(bx, by, bz))) {
          return true;
        }
      }
    }
  }
  return false;
}

export function stepPlayerPhysics(
  body: BodyState,
  input: MoveInput,
  dt: number,
  mode: GameMode,
  getBlock: (x: number, y: number, z: number) => BlockId,
): { fallDamage: number; landed: boolean; distanceMoved: number } {
  const feetBlock = getBlock(Math.floor(body.x), Math.floor(body.y + 0.1), Math.floor(body.z));
  const midBlock = getBlock(Math.floor(body.x), Math.floor(body.y + 0.9), Math.floor(body.z));
  body.inWater = feetBlock === BlockId.Water || midBlock === BlockId.Water;
  body.inLava = feetBlock === BlockId.Lava || midBlock === BlockId.Lava;

  // Forward direction in Three.js (-Z when yaw=0)
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);
  const fx = -sinY;
  const fz = -cosY;
  const rx = cosY;
  const rz = -sinY;

  let moveX = fx * input.forward + rx * input.strafe;
  let moveZ = fz * input.forward + rz * input.strafe;
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 1e-4) {
    moveX /= moveLen;
    moveZ /= moveLen;
  }

  let speed = WALK_SPEED;
  if (body.flying && mode === 'creative') {
    speed = input.sprintHeld ? FLY_SPEED * 1.45 : FLY_SPEED;
  } else if (body.inWater || body.inLava) {
    speed = WATER_SPEED;
  } else if (input.sprintHeld && input.forward > 0) {
    speed = SPRINT_SPEED;
  }

  const targetVx = moveX * speed;
  const targetVz = moveZ * speed;
  const accel = body.onGround || body.flying ? 14 : 7;
  const blend = 1 - Math.exp(-accel * dt);
  body.vx += (targetVx - body.vx) * blend;
  body.vz += (targetVz - body.vz) * blend;

  // Vertical motion
  if (body.flying && mode === 'creative') {
    let targetVy = 0;
    if (input.jumpHeld) targetVy = 7.8;
    else if (input.descendHeld) targetVy = -7.8;
    body.vy += (targetVy - body.vy) * (1 - Math.exp(-12 * dt));
    body.fallPeakY = body.y;
  } else if (body.inWater || body.inLava) {
    body.vy -= GRAVITY * 0.25 * dt;
    body.vy *= Math.exp(-4 * dt);
    if (input.jumpHeld) body.vy = Math.min(4.6, body.vy + 16 * dt);
    body.fallPeakY = body.y;
  } else {
    if (body.onGround) body.coyoteTimer = 0.1;
    else body.coyoteTimer = Math.max(0, body.coyoteTimer - dt);

    if ((input.jumpPressed || (input.jumpHeld && body.onGround)) && body.coyoteTimer > 0) {
      body.vy = JUMP_SPEED;
      body.onGround = false;
      body.coyoteTimer = 0;
    }

    body.vy -= GRAVITY * dt;
    if (body.vy < -32) body.vy = -32;
  }

  const prevX = body.x;
  const prevZ = body.z;
  const wasOnGround = body.onGround;

  // Resolve X
  const nextX = body.x + body.vx * dt;
  if (!overlapsSolid(getBlock, nextX, body.y, body.z)) {
    body.x = nextX;
  } else {
    body.vx = 0;
  }

  // Resolve Z
  const nextZ = body.z + body.vz * dt;
  if (!overlapsSolid(getBlock, body.x, body.y, nextZ)) {
    body.z = nextZ;
  } else {
    body.vz = 0;
  }

  // Resolve Y
  const nextY = body.y + body.vy * dt;
  let fallDamage = 0;
  let landed = false;

  if (!overlapsSolid(getBlock, body.x, nextY, body.z)) {
    body.y = nextY;
    body.onGround = false;
    if (body.y > body.fallPeakY) body.fallPeakY = body.y;
  } else {
    if (body.vy < 0) {
      // Snap neatly onto top of block
      const snappedY = Math.floor(body.y + 0.001);
      body.y = Math.max(snappedY, nextY);
      while (overlapsSolid(getBlock, body.x, body.y, body.z)) {
        body.y += 0.01;
      }
      if (!wasOnGround && !body.flying && !body.inWater) {
        landed = true;
        const fallen = body.fallPeakY - body.y;
        if (mode === 'survival' && fallen > 3.6) {
          fallDamage = Math.floor(fallen - 3);
        }
      }
      body.onGround = true;
      body.fallPeakY = body.y;
    }
    body.vy = 0;
  }

  // Prevent falling into endless void below bedrock
  if (body.y < 1) {
    body.y = 1;
    body.vy = 0;
    body.onGround = true;
  }

  const distanceMoved = Math.hypot(body.x - prevX, body.z - prevZ);
  return { fallDamage, landed, distanceMoved };
}

export function blockOverlapsPlayer(
  bx: number,
  by: number,
  bz: number,
  px: number,
  py: number,
  pz: number,
): boolean {
  const minX = px - PLAYER_RADIUS;
  const maxX = px + PLAYER_RADIUS;
  const minY = py;
  const maxY = py + PLAYER_HEIGHT;
  const minZ = pz - PLAYER_RADIUS;
  const maxZ = pz + PLAYER_RADIUS;

  return (
    bx < maxX &&
    bx + 1 > minX &&
    by < maxY &&
    by + 1 > minY &&
    bz < maxZ &&
    bz + 1 > minZ
  );
}

export function isNightTime(timeOfDay: number): boolean {
  // 0.0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight
  return timeOfDay >= 0.54 && timeOfDay <= 0.96;
}

export function formatTimeLabel(timeOfDay: number): string {
  // Map 0.0 -> 06:00, 0.25 -> 12:00, 0.5 -> 18:00, 0.75 -> 00:00
  const totalHours = (timeOfDay * 24 + 6) % 24;
  const h = Math.floor(totalHours);
  const m = Math.floor((totalHours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

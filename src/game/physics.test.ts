import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BREAK_REACH,
  DEFAULT_PLACE_REACH,
  blockOverlapsPlayer,
  formatTimeLabel,
  isNightTime,
  resolvePlaceReach,
  stepPlayerPhysics,
  type BodyState,
} from './physics';
import { BlockId } from './types';
import { FLAT_HEIGHT, VoxelWorldData } from './worldGen';

test('gravity drops player onto ground and prevents falling through solid blocks', () => {
  const world = new VoxelWorldData('phys-test', 'flat');
  const body: BodyState = {
    x: 0.5,
    y: FLAT_HEIGHT + 5,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    flying: false,
    inWater: false,
    inLava: false,
    coyoteTimer: 0,
    fallPeakY: FLAT_HEIGHT + 5,
  };

  let totalFallDamage = 0;
  for (let i = 0; i < 60; i++) {
    const res = stepPlayerPhysics(
      body,
      {
        forward: 0,
        strafe: 0,
        jumpHeld: false,
        jumpPressed: false,
        descendHeld: false,
        sprintHeld: false,
        yaw: 0,
      },
      0.03,
      'survival',
      (x, y, z) => world.getBlock(x, y, z),
    );
    totalFallDamage += res.fallDamage;
  }

  assert.equal(body.onGround, true);
  assert.ok(Math.abs(body.y - (FLAT_HEIGHT + 1)) < 0.05);
  assert.ok(totalFallDamage >= 1);
});

test('creative flight ascends on jump and descends on shift without gravity drop', () => {
  const world = new VoxelWorldData('fly-test', 'flat');
  const body: BodyState = {
    x: 0.5,
    y: FLAT_HEIGHT + 4,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    flying: true,
    inWater: false,
    inLava: false,
    coyoteTimer: 0,
    fallPeakY: FLAT_HEIGHT + 4,
  };

  const startY = body.y;
  for (let i = 0; i < 20; i++) {
    stepPlayerPhysics(
      body,
      {
        forward: 0,
        strafe: 0,
        jumpHeld: true,
        jumpPressed: false,
        descendHeld: false,
        sprintHeld: false,
        yaw: 0,
      },
      0.04,
      'creative',
      (x, y, z) => world.getBlock(x, y, z),
    );
  }
  assert.ok(body.y > startY + 2);

  const highY = body.y;
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(
      body,
      {
        forward: 0,
        strafe: 0,
        jumpHeld: false,
        jumpPressed: false,
        descendHeld: true,
        sprintHeld: false,
        yaw: 0,
      },
      0.04,
      'creative',
      (x, y, z) => world.getBlock(x, y, z),
    );
  }
  assert.ok(body.y < highY - 1.5);
});

test('day/night helpers classify noon vs midnight correctly', () => {
  assert.equal(isNightTime(0.25), false);
  assert.equal(formatTimeLabel(0.25), '12:00');
  assert.equal(isNightTime(0.75), true);
  assert.equal(formatTimeLabel(0.75), '00:00');
  // Ensure liquid flag check compiles cleanly
  assert.equal(BlockId.Water, 14);
});

test('break reach stays 6 while placement reach adapts by mode and setting', () => {
  assert.equal(BREAK_REACH, 6);
  assert.equal(DEFAULT_PLACE_REACH, 15);
  assert.equal(resolvePlaceReach('creative', 0), 20);
  assert.equal(resolvePlaceReach('survival', 0), 10);
  assert.equal(resolvePlaceReach('creative', 5), 5);
  assert.equal(resolvePlaceReach('survival', 15), 15);
  assert.equal(resolvePlaceReach('survival', 20), 20);
  assert.equal(blockOverlapsPlayer(0, FLAT_HEIGHT + 1, 0, 0.5, FLAT_HEIGHT + 1, 0.5), true);
  assert.equal(blockOverlapsPlayer(0, FLAT_HEIGHT + 1, -10, 0.5, FLAT_HEIGHT + 1, 0.5), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAT_HEIGHT,
  WATER_LEVEL,
  WORLD_HEIGHT,
  VoxelWorldData,
  buildVillagePlan,
  computePlacementTarget,
  findEmptyVillageSiteNearPlayer,
  getBiome,
  getSurfaceHeight,
  getVillagesNearWorldBox,
  hashSeed,
  raycastVoxel,
} from './worldGen';
import { executeVillagerTrade, getTradesForVillager } from './villagerTrades';
import { BlockId, ItemConst, type InventorySlot } from './types';

test('hashSeed is deterministic for the same string', () => {
  assert.equal(hashSeed('block-world'), hashSeed('block-world'));
  assert.notEqual(hashSeed('seed-a'), hashSeed('seed-b'));
});

test('flat terrain produces consistent surface height and grass top layer', () => {
  const world = new VoxelWorldData('flat-test', 'flat');
  assert.equal(getSurfaceHeight(10, -25, world.seedNum, 'flat'), FLAT_HEIGHT);
  assert.equal(getBiome(10, -25, world.seedNum, 'flat'), 'plains');
  assert.equal(world.getBlock(0, 0, 0), BlockId.Bedrock);
  assert.equal(world.getBlock(0, FLAT_HEIGHT, 0), BlockId.Grass);
  assert.equal(world.getBlock(0, FLAT_HEIGHT + 1, 0), BlockId.Air);
});

test('normal terrain generates bedrock, solid spawn ground, and persists block deltas', () => {
  const world = new VoxelWorldData('normal-seed-42', 'normal');
  const spawn = world.findSpawnPoint();
  assert.ok(spawn.y >= 2);
  assert.equal(world.getBlock(0, 0, 0), BlockId.Bedrock);

  world.setBlock(3, 18, -4, BlockId.DiamondOre);
  assert.equal(world.getBlock(3, 18, -4), BlockId.DiamondOre);
  const deltas = world.exportDeltas();
  assert.ok(deltas.some(([k, id]) => k === '3,18,-4' && id === BlockId.DiamondOre));

  const reloaded = new VoxelWorldData('normal-seed-42', 'normal');
  reloaded.loadDeltas(deltas);
  assert.equal(reloaded.getBlock(3, 18, -4), BlockId.DiamondOre);
});

test('WORLD_HEIGHT is 64 and supports high-altitude placement and raycasting', () => {
  assert.equal(WORLD_HEIGHT, 64);
  const world = new VoxelWorldData('height-test', 'flat');
  assert.equal(world.setBlock(0, 58, -5, BlockId.Snow), true);
  assert.equal(world.getBlock(0, 58, -5), BlockId.Snow);
  assert.equal(world.setBlock(0, 64, -5, BlockId.Snow), false);

  const hit = raycastVoxel(
    (x, y, z) => world.getBlock(x, y, z),
    0.5,
    58.5,
    0.5,
    0,
    0,
    -1,
    10,
  );
  assert.ok(hit);
  assert.equal(hit.y, 58);
  assert.equal(hit.blockId, BlockId.Snow);
});

test('all 7 terrain presets generate expected biomes and characteristic surface blocks', () => {
  const desertWorld = new VoxelWorldData('desert-seed', 'desert');
  assert.equal(getBiome(12, 12, desertWorld.seedNum, 'desert'), 'desert');
  const dSurf = getSurfaceHeight(12, 12, desertWorld.seedNum, 'desert');
  const dTop = desertWorld.getBlock(12, dSurf, 12);
  assert.ok(dTop === BlockId.Sand || dTop === BlockId.Sandstone);

  const arcticWorld = new VoxelWorldData('arctic-seed', 'arctic');
  assert.equal(getBiome(12, 12, arcticWorld.seedNum, 'arctic'), 'arctic');
  const aSurf = getSurfaceHeight(12, 12, arcticWorld.seedNum, 'arctic');
  const aTop = arcticWorld.getBlock(12, aSurf, 12);
  assert.ok(aTop === BlockId.Snow || aTop === BlockId.PackedIce || aTop === BlockId.Ice);

  const antarcticWorld = new VoxelWorldData('antarctic-seed', 'antarctic');
  assert.equal(getBiome(12, 12, antarcticWorld.seedNum, 'antarctic'), 'antarctic');
  let foundPolarIce = false;
  for (let x = -128; x <= 128 && !foundPolarIce; x += 8) {
    for (let z = -128; z <= 128 && !foundPolarIce; z += 8) {
      const h = getSurfaceHeight(x, z, antarcticWorld.seedNum, 'antarctic');
      const surfBlock = antarcticWorld.getBlock(x, h, z);
      const seaBlock = antarcticWorld.getBlock(x, WATER_LEVEL, z);
      if (surfBlock === BlockId.PackedIce || seaBlock === BlockId.Ice || seaBlock === BlockId.PackedIce) {
        foundPolarIce = true;
      }
    }
  }
  assert.ok(foundPolarIce, 'antarctic ocean/glaciers should contain ice blocks');

  const mountainWorld = new VoxelWorldData('mountain-seed', 'mountain');
  assert.equal(getBiome(12, 12, mountainWorld.seedNum, 'mountain'), 'mountains');
  let maxPeak = 0;
  for (let x = -48; x <= 48; x += 4) {
    for (let z = -48; z <= 48; z += 4) {
      maxPeak = Math.max(maxPeak, getSurfaceHeight(x, z, mountainWorld.seedNum, 'mountain'));
    }
  }
  assert.ok(maxPeak >= 30, `mountain world should reach high peaks, got ${maxPeak}`);

  const mixedWorld = new VoxelWorldData('mixed-seed', 'mixed');
  const seenBiomes = new Set<string>();
  for (let x = -180; x <= 180; x += 45) {
    for (let z = -180; z <= 180; z += 45) {
      seenBiomes.add(getBiome(x, z, mixedWorld.seedNum, 'mixed'));
    }
  }
  assert.ok(seenBiomes.size >= 3, `mixed terrain should contain multiple biomes, got ${seenBiomes.size}`);
});

test('biome villages generate deterministically with solid foundations and respect player deltas', () => {
  for (const terrain of ['desert', 'arctic', 'antarctic', 'mountain'] as const) {
    const world = new VoxelWorldData(`village-${terrain}`, terrain);
    const villages = getVillagesNearWorldBox(-64, 64, -64, 64, world.seedNum, terrain);
    assert.ok(villages.length >= 1, `${terrain} should generate at least one starter village`);

    const expectedStyle = terrain === 'mountain' ? 'mountain' : terrain;
    assert.equal(villages[0].style, expectedStyle);

    const plan = buildVillagePlan(
      villages[0].id,
      villages[0].style,
      villages[0].cx,
      villages[0].cz,
      world.seedNum,
      terrain,
    );
    assert.ok(plan.blocks.length > 200);
    assert.equal(plan.spawnPoints.villagers.length, 3);
    assert.equal(plan.spawnPoints.golems.length, 1);

    // Ensure foundation extends smoothly downward from plazaY (no floating plaza center)
    const cx = villages[0].cx;
    const cz = villages[0].cz;
    const cy = villages[0].cy;
    assert.notEqual(world.getBlock(cx, cy, cz), BlockId.Air);
    assert.notEqual(world.getBlock(cx, cy - 1, cz), BlockId.Air);
  }

  // Test dynamic empty-site village addition preserving player deltas
  const existingWorld = new VoxelWorldData('legacy-save', 'normal');
  existingWorld.setBlock(34, 20, 0, BlockId.Brick);
  const site = findEmptyVillageSiteNearPlayer(
    0,
    0,
    existingWorld.seedNum,
    existingWorld.terrain,
    existingWorld.deltas,
    existingWorld.addedVillages,
  );
  assert.ok(site, 'should find an empty nearby site without overlapping player deltas');
  const plan = buildVillagePlan(
    'added_test',
    site.style,
    site.cx,
    site.cz,
    existingWorld.seedNum,
    existingWorld.terrain,
  );
  existingWorld.stampVillageIntoWorld(plan);
  assert.equal(existingWorld.addedVillages.length, 1);
  // Original player delta block must remain untouched
  assert.equal(existingWorld.getBlock(34, 20, 0), BlockId.Brick);
});

test('villager trades enforce survival inventory costs and allow free creative trades', () => {
  const offers = getTradesForVillager('farmer', 'desert');
  const sellWheat = offers.find((o) => o.id === 'f_sell_wheat');
  const desertSpecial = offers.find((o) => o.id === 'bio_desert_sandstone');
  assert.ok(sellWheat);
  assert.ok(desertSpecial);

  const emptyInv: (InventorySlot | null)[] = Array(36).fill(null);
  const failed = executeVillagerTrade(emptyInv, sellWheat, 'survival');
  assert.equal(failed.ok, false);

  const creativeOk = executeVillagerTrade(emptyInv, desertSpecial, 'creative');
  assert.equal(creativeOk.ok, true);
  assert.equal(creativeOk.nextInventory[0]?.itemId, BlockId.CutSandstone);
  assert.equal(creativeOk.nextInventory[0]?.count, 12);

  const survivalInv: (InventorySlot | null)[] = Array(36).fill(null);
  survivalInv[0] = { itemId: ItemConst.Wheat, count: 10 };
  const survivalOk = executeVillagerTrade(survivalInv, sellWheat, 'survival');
  assert.equal(survivalOk.ok, true);
  assert.equal(survivalOk.nextInventory[0]?.itemId, ItemConst.Wheat);
  assert.equal(survivalOk.nextInventory[0]?.count, 4);
  assert.equal(survivalOk.nextInventory[1]?.itemId, ItemConst.Emerald);
  assert.equal(survivalOk.nextInventory[1]?.count, 1);
});

test('raycastVoxel hits solid block and returns outward face normal', () => {
  const world = new VoxelWorldData('ray-test', 'flat');
  world.setBlock(0, FLAT_HEIGHT + 2, -4, BlockId.Stone);
  const hit = raycastVoxel(
    (x, y, z) => world.getBlock(x, y, z),
    0.5,
    FLAT_HEIGHT + 2.5,
    0.5,
    0,
    0,
    -1,
    8,
  );
  assert.ok(hit);
  assert.equal(hit.x, 0);
  assert.equal(hit.y, FLAT_HEIGHT + 2);
  assert.equal(hit.z, -4);
  assert.equal(hit.nz, 1);
  assert.equal(hit.blockId, BlockId.Stone);
});

test('raycastVoxel reaches distant 15-20 block targets and computes adjacent placement coordinates', () => {
  const world = new VoxelWorldData('far-ray-test', 'flat');
  // Target block 18 blocks away along -Z
  world.setBlock(0, FLAT_HEIGHT + 3, -18, BlockId.OakPlanks);

  // Default maxDist (15) should NOT reach 18 blocks away
  const missAt15 = raycastVoxel(
    (x, y, z) => world.getBlock(x, y, z),
    0.5,
    FLAT_HEIGHT + 3.5,
    0.5,
    0,
    0,
    -1,
  );
  assert.equal(missAt15, null);

  // Creative maxDist (20) hits at ~18.5 blocks and places at z = -17
  const hitAt20 = raycastVoxel(
    (x, y, z) => world.getBlock(x, y, z),
    0.5,
    FLAT_HEIGHT + 3.5,
    0.5,
    0,
    0,
    -1,
    20,
  );
  assert.ok(hitAt20);
  assert.equal(hitAt20.x, 0);
  assert.equal(hitAt20.y, FLAT_HEIGHT + 3);
  assert.equal(hitAt20.z, -18);
  assert.ok(hitAt20.distance > 15 && hitAt20.distance <= 20);

  const placePos = computePlacementTarget(hitAt20);
  assert.deepEqual(placePos, { x: 0, y: FLAT_HEIGHT + 3, z: -17 });

  // Diagonal distant block (~17.3 blocks away)
  world.setBlock(10, FLAT_HEIGHT + 11, -10, BlockId.Brick);
  const diagHit = raycastVoxel(
    (x, y, z) => world.getBlock(x, y, z),
    0.5,
    FLAT_HEIGHT + 1.5,
    0.5,
    10,
    10,
    -10,
    20,
  );
  assert.ok(diagHit);
  assert.equal(diagHit.x, 10);
  assert.equal(diagHit.y, FLAT_HEIGHT + 11);
  assert.equal(diagHit.z, -10);
});

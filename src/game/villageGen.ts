import {
  WATER_LEVEL,
  WORLD_HEIGHT,
  biomeToVillageStyle,
  getBiome,
  getSurfaceHeight,
  hash2D,
} from './terrainMath';
import { BlockId, type BiomeType, type TerrainType, type VillageRecord, type VillageStyle } from './types';

export const VILLAGE_SECTOR_SIZE = 96;
export const VILLAGE_RADIUS = 19;

export interface VillageBlueprintBlock {
  x: number;
  y: number;
  z: number;
  blockId: BlockId;
}

export interface VillagePlan {
  record: VillageRecord;
  blocks: VillageBlueprintBlock[];
  spawnPoints: {
    villagers: { x: number; y: number; z: number; homeX: number; homeY: number; homeZ: number; workX: number; workZ: number }[];
    golems: { x: number; y: number; z: number }[];
  };
}

interface BuildingFootprint {
  x0: number;
  z0: number;
  w: number;
  d: number;
  h: number;
  doorSide: 'north' | 'south' | 'east' | 'west';
}

function getTerrainBlockGroundY(x: number, z: number, seedNum: number, terrain: TerrainType): number {
  return Math.max(WATER_LEVEL, getSurfaceHeight(x, z, seedNum, terrain));
}

function computeAvgFloorY(
  x0: number,
  z0: number,
  w: number,
  d: number,
  seedNum: number,
  terrain: TerrainType,
): number {
  const samples = [
    getSurfaceHeight(x0, z0, seedNum, terrain),
    getSurfaceHeight(x0 + w - 1, z0, seedNum, terrain),
    getSurfaceHeight(x0, z0 + d - 1, seedNum, terrain),
    getSurfaceHeight(x0 + w - 1, z0 + d - 1, seedNum, terrain),
    getSurfaceHeight(x0 + Math.floor(w / 2), z0 + Math.floor(d / 2), seedNum, terrain),
  ];
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  return Math.max(WATER_LEVEL + 1, Math.min(WORLD_HEIGHT - 12, Math.round(avg)));
}

function createBlockCollector() {
  const map = new Map<string, VillageBlueprintBlock>();
  const set = (x: number, y: number, z: number, blockId: BlockId) => {
    if (y < 1 || y >= WORLD_HEIGHT - 1) return;
    map.set(`${x},${y},${z}`, { x, y, z, blockId });
  };
  const fillFoundation = (
    x: number,
    floorY: number,
    z: number,
    foundationBlock: BlockId,
    seedNum: number,
    terrain: TerrainType,
  ) => {
    const groundY = getSurfaceHeight(x, z, seedNum, terrain);
    const minDown = Math.max(2, Math.min(groundY, floorY - 12));
    for (let y = floorY - 1; y >= minDown; y--) {
      set(x, y, z, foundationBlock);
    }
  };
  return { set, fillFoundation, toArray: () => Array.from(map.values()) };
}

function buildStandardHouse(
  col: ReturnType<typeof createBlockCollector>,
  fp: BuildingFootprint,
  floorY: number,
  seedNum: number,
  terrain: TerrainType,
  opts: {
    foundation: BlockId;
    floor: BlockId;
    pillar: BlockId;
    wall: BlockId;
    roof: BlockId;
    windowBlock: BlockId;
    lanternBlock: BlockId;
    roofSnow?: boolean;
    flatRoof?: boolean;
    iglooDome?: boolean;
    researchPod?: boolean;
  },
): { interiorX: number; interiorY: number; interiorZ: number } {
  const { x0, z0, w, d, h, doorSide } = fp;

  // Clear interior air & lay solid foundation down to terrain so nothing floats
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      const wx = x0 + dx;
      const wz = z0 + dz;
      col.fillFoundation(wx, floorY, wz, opts.foundation, seedNum, terrain);
      col.set(wx, floorY, wz, opts.floor);
      for (let dy = 1; dy <= h + 4; dy++) {
        col.set(wx, floorY + dy, wz, BlockId.Air);
      }
    }
  }

  if (opts.iglooDome) {
    // Curved snow & ice-brick igloo dome with cozy entrance
    const cx = x0 + Math.floor(w / 2);
    const cz = z0 + Math.floor(d / 2);
    const r = Math.min(w, d) * 0.5 - 0.2;
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        for (let dy = 1; dy <= 4; dy++) {
          const dist = Math.hypot(x0 + dx - cx, z0 + dz - cz, dy * 0.85);
          if (dist <= r + 0.35 && dist >= r - 1.05) {
            col.set(
              x0 + dx,
              floorY + dy,
              z0 + dz,
              dy === 1 ? BlockId.IceBrick : BlockId.Snow,
            );
          }
        }
      }
    }
    // Ice window on side + doorway
    col.set(cx, floorY + 2, cz + Math.round(r), BlockId.Ice);
    col.set(cx, floorY + 1, z0, BlockId.Air);
    col.set(cx, floorY + 2, z0, BlockId.Air);
    col.set(cx - 1, floorY + 1, z0 - 1, BlockId.IceBrick);
    col.set(cx + 1, floorY + 1, z0 - 1, BlockId.IceBrick);
    col.set(cx, floorY + 3, z0 - 1, BlockId.Snow);
    col.set(cx, floorY + 1, cz + 1, BlockId.Bed);
    col.set(cx - 1, floorY + 1, cz, BlockId.CraftingTable);
    col.set(cx + 1, floorY + 2, cz - 1, opts.lanternBlock);
    return { interiorX: cx + 0.5, interiorY: floorY + 1, interiorZ: cz + 0.5 };
  }

  // Standard 4-wall + pillar house (also handles desert flat roofs & antarctic metal research pods)
  for (let dy = 1; dy <= h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        const isEdgeX = dx === 0 || dx === w - 1;
        const isEdgeZ = dz === 0 || dz === d - 1;
        if (!isEdgeX && !isEdgeZ) continue;
        const isCorner = isEdgeX && isEdgeZ;
        const wx = x0 + dx;
        const wz = z0 + dz;

        if (isCorner) {
          col.set(wx, floorY + dy, wz, opts.pillar);
        } else if (dy === 2 && ((dx === Math.floor(w / 2) && isEdgeZ) || (dz === Math.floor(d / 2) && isEdgeX))) {
          col.set(wx, floorY + dy, wz, opts.windowBlock);
        } else {
          col.set(wx, floorY + dy, wz, opts.wall);
        }
      }
    }
  }

  // Roof
  if (opts.flatRoof) {
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        const isEdge = dx === 0 || dx === w - 1 || dz === 0 || dz === d - 1;
        col.set(x0 + dx, floorY + h + 1, z0 + dz, isEdge ? opts.pillar : opts.roof);
        if (isEdge && (dx + dz) % 2 === 0 && !opts.researchPod) {
          col.set(x0 + dx, floorY + h + 2, z0 + dz, opts.wall);
        }
      }
    }
    if (opts.researchPod) {
      // Skylight + antenna beacon
      const cx = x0 + Math.floor(w / 2);
      const cz = z0 + Math.floor(d / 2);
      col.set(cx, floorY + h + 1, cz, BlockId.Glass);
      col.set(x0 + 1, floorY + h + 2, z0 + 1, BlockId.WoodFence);
      col.set(x0 + 1, floorY + h + 3, z0 + 1, opts.lanternBlock);
    }
  } else {
    // Gabled voxel roof
    const maxStep = Math.floor(Math.min(w, d) / 2);
    for (let step = 0; step <= maxStep; step++) {
      const ry = floorY + h + 1 + step;
      for (let dx = step - 1; dx <= w - step; dx++) {
        for (let dz = step - 1; dz <= d - step; dz++) {
          if (dx < 0 || dx >= w || dz < 0 || dz >= d) continue;
          const onRim = dx === step || dx === w - 1 - step || dz === step || dz === d - 1 - step;
          if (onRim || step === maxStep) {
            col.set(x0 + dx, ry, z0 + dz, opts.roof);
            if (opts.roofSnow && ry + 1 < WORLD_HEIGHT - 1) {
              col.set(x0 + dx, ry + 1, z0 + dz, BlockId.Snow);
            }
          }
        }
      }
    }
  }

  // Doorway & step
  let doorX = x0 + Math.floor(w / 2);
  let doorZ = z0;
  let stepX = doorX;
  let stepZ = z0 - 1;
  if (doorSide === 'south') {
    doorZ = z0 + d - 1;
    stepZ = z0 + d;
  } else if (doorSide === 'west') {
    doorX = x0;
    doorZ = z0 + Math.floor(d / 2);
    stepX = x0 - 1;
    stepZ = doorZ;
  } else if (doorSide === 'east') {
    doorX = x0 + w - 1;
    doorZ = z0 + Math.floor(d / 2);
    stepX = x0 + w;
    stepZ = doorZ;
  }
  col.set(doorX, floorY + 1, doorZ, BlockId.Air);
  col.set(doorX, floorY + 2, doorZ, BlockId.Air);
  col.set(doorX, floorY + 3, doorZ + (doorSide === 'north' ? -1 : doorSide === 'south' ? 1 : 0), opts.lanternBlock);
  col.fillFoundation(stepX, floorY, stepZ, opts.foundation, seedNum, terrain);
  col.set(stepX, floorY, stepZ, opts.foundation);
  col.set(stepX, floorY + 1, stepZ, BlockId.Air);
  col.set(stepX, floorY + 2, stepZ, BlockId.Air);

  // Cozy interior furniture
  const ix = x0 + Math.floor(w / 2);
  const iz = z0 + Math.floor(d / 2);
  col.set(x0 + 1, floorY + 1, z0 + 1, BlockId.Bed);
  col.set(x0 + w - 2, floorY + 1, z0 + d - 2, BlockId.CraftingTable);
  col.set(x0 + 1, floorY + 1, z0 + d - 2, BlockId.Chest);
  col.set(x0 + w - 2, floorY + 1, z0 + 1, BlockId.Bookshelf);
  col.set(ix, floorY + 3, iz, opts.lanternBlock);

  return { interiorX: ix + 0.5, interiorY: floorY + 1, interiorZ: iz + 0.5 };
}

function buildFarm(
  col: ReturnType<typeof createBlockCollector>,
  x0: number,
  z0: number,
  seedNum: number,
  terrain: TerrainType,
  borderBlock: BlockId,
  warmLight: BlockId,
  glassGreenhouse = false,
): { workX: number; workZ: number } {
  const w = 7;
  const d = 5;
  const fy = computeAvgFloorY(x0, z0, w, d, seedNum, terrain);
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      const wx = x0 + dx;
      const wz = z0 + dz;
      col.fillFoundation(wx, fy, wz, borderBlock, seedNum, terrain);
      for (let dy = 1; dy <= 4; dy++) col.set(wx, fy + dy, wz, BlockId.Air);

      const isRim = dx === 0 || dx === w - 1 || dz === 0 || dz === d - 1;
      if (isRim) {
        col.set(wx, fy, wz, borderBlock);
        if (glassGreenhouse) {
          col.set(wx, fy + 1, wz, BlockId.Glass);
          col.set(wx, fy + 2, wz, BlockId.Glass);
        } else if ((dx === 0 || dx === w - 1) && (dz === 0 || dz === d - 1)) {
          col.set(wx, fy + 1, wz, warmLight);
        }
      } else if (dx === 3) {
        col.set(wx, fy, wz, BlockId.Water);
      } else {
        col.set(wx, fy, wz, BlockId.Dirt);
        col.set(wx, fy + 1, wz, BlockId.WheatCrop);
      }
    }
  }
  if (glassGreenhouse) {
    // Hydroponic greenhouse glass roof + side entry
    for (let dx = 0; dx < w; dx++) {
      for (let dz = 0; dz < d; dz++) {
        col.set(x0 + dx, fy + 3, z0 + dz, BlockId.Glass);
      }
    }
    col.set(x0 + 3, fy + 1, z0, BlockId.Air);
    col.set(x0 + 3, fy + 2, z0, BlockId.Air);
    col.set(x0 + 3, fy + 3, z0 + 2, BlockId.Glowstone);
  }
  return { workX: x0 + 2.5, workZ: z0 + 2.5 };
}

function buildWell(
  col: ReturnType<typeof createBlockCollector>,
  cx: number,
  cz: number,
  baseY: number,
  rimBlock: BlockId,
  roofBlock: BlockId,
  seedNum: number,
  terrain: TerrainType,
) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const wx = cx + dx;
      const wz = cz + dz;
      col.fillFoundation(wx, baseY, wz, rimBlock, seedNum, terrain);
      for (let dy = 1; dy <= 5; dy++) col.set(wx, baseY + dy, wz, BlockId.Air);

      if (dx === 0 && dz === 0) {
        col.set(wx, baseY - 1, wz, rimBlock);
        col.set(wx, baseY, wz, BlockId.Water);
      } else {
        col.set(wx, baseY, wz, rimBlock);
        col.set(wx, baseY + 1, wz, rimBlock);
      }
      if (Math.abs(dx) === 1 && Math.abs(dz) === 1) {
        col.set(wx, baseY + 2, wz, BlockId.WoodFence);
        col.set(wx, baseY + 3, wz, BlockId.WoodFence);
      }
      col.set(wx, baseY + 4, wz, roofBlock);
    }
  }
}

function buildTradingStall(
  col: ReturnType<typeof createBlockCollector>,
  x0: number,
  z0: number,
  seedNum: number,
  terrain: TerrainType,
  postBlock: BlockId,
  counterBlock: BlockId,
  awningA: BlockId,
  awningB: BlockId,
): { workX: number; workZ: number } {
  const w = 5;
  const d = 4;
  const fy = computeAvgFloorY(x0, z0, w, d, seedNum, terrain);
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      const wx = x0 + dx;
      const wz = z0 + dz;
      col.fillFoundation(wx, fy, wz, counterBlock, seedNum, terrain);
      col.set(wx, fy, wz, counterBlock);
      for (let dy = 1; dy <= 4; dy++) col.set(wx, fy + dy, wz, BlockId.Air);
      col.set(wx, fy + 3, wz, (dx + dz) % 2 === 0 ? awningA : awningB);
    }
  }
  col.set(x0, fy + 1, z0, postBlock);
  col.set(x0, fy + 2, z0, postBlock);
  col.set(x0 + w - 1, fy + 1, z0, postBlock);
  col.set(x0 + w - 1, fy + 2, z0, postBlock);
  col.set(x0, fy + 1, z0 + d - 1, postBlock);
  col.set(x0, fy + 2, z0 + d - 1, postBlock);
  col.set(x0 + w - 1, fy + 1, z0 + d - 1, postBlock);
  col.set(x0 + w - 1, fy + 2, z0 + d - 1, postBlock);

  col.set(x0 + 1, fy + 1, z0 + 2, counterBlock);
  col.set(x0 + 2, fy + 1, z0 + 2, BlockId.Chest);
  col.set(x0 + 3, fy + 1, z0 + 2, BlockId.CraftingTable);
  col.set(x0 + 2, fy + 4, z0 + 1, BlockId.Lantern);
  return { workX: x0 + 2.5, workZ: z0 + 1.5 };
}

function buildMountainExtras(
  col: ReturnType<typeof createBlockCollector>,
  cx: number,
  cz: number,
  plazaY: number,
  seedNum: number,
  terrain: TerrainType,
) {
  // 1. Stone Lookout Tower overlooking valley (+12, -8)
  const tx = cx + 11;
  const tz = cz - 9;
  const ty = computeAvgFloorY(tx, tz, 4, 4, seedNum, terrain);
  for (let dx = 0; dx < 4; dx++) {
    for (let dz = 0; dz < 4; dz++) {
      col.fillFoundation(tx + dx, ty, tz + dz, BlockId.StoneBrick, seedNum, terrain);
      for (let dy = 0; dy <= 7; dy++) {
        const edge = dx === 0 || dx === 3 || dz === 0 || dz === 3;
        if (dy === 0 || dy === 6) {
          col.set(tx + dx, ty + dy, tz + dz, BlockId.StoneBrick);
        } else if (dy < 6) {
          col.set(tx + dx, ty + dy, tz + dz, edge ? BlockId.Cobblestone : BlockId.Air);
        } else if (edge && (dx + dz) % 2 === 0) {
          col.set(tx + dx, ty + 7, tz + dz, BlockId.StoneBrick);
        }
      }
    }
  }
  col.set(tx + 1, ty + 1, tz + 3, BlockId.Air);
  col.set(tx + 1, ty + 2, tz + 3, BlockId.Air);
  col.set(tx + 1, ty + 7, tz + 1, BlockId.Lantern);

  // 2. Valley Suspension Bridge extending south from village
  const bx0 = cx - 1;
  const bz0 = cz + 6;
  const by = plazaY + 1;
  for (let step = 0; step < 12; step++) {
    const bz = bz0 + step;
    for (let w = 0; w <= 2; w++) {
      const wx = bx0 + w;
      col.set(wx, by, bz, BlockId.OakPlanks);
      col.set(wx, by + 1, bz, BlockId.Air);
      col.set(wx, by + 2, bz, BlockId.Air);
      if (w === 0 || w === 2) {
        col.set(wx, by + 1, bz, BlockId.WoodFence);
      }
      if (step === 0 || step === 5 || step === 11) {
        col.fillFoundation(wx, by, bz, BlockId.PineLog, seedNum, terrain);
      }
    }
  }

  // 3. Mountain Mine Entrance (-13, -3)
  const mx = cx - 13;
  const mz = cz - 3;
  const my = computeAvgFloorY(mx, mz, 3, 4, seedNum, terrain);
  for (let depth = 0; depth < 6; depth++) {
    for (let w = -1; w <= 1; w++) {
      const wx = mx - depth;
      const wz = mz + w;
      col.fillFoundation(wx, my, wz, BlockId.Stone, seedNum, terrain);
      col.set(wx, my, wz, BlockId.Cobblestone);
      col.set(wx, my + 1, wz, BlockId.Air);
      col.set(wx, my + 2, wz, BlockId.Air);
      col.set(wx, my + 3, wz, depth % 2 === 0 ? BlockId.PineLog : BlockId.Stone);
      if (depth === 5) {
        col.set(wx - 1, my + 1, wz, w === 0 ? BlockId.EmeraldOre : BlockId.IronOre);
        col.set(wx - 1, my + 2, wz, BlockId.CoalOre);
      }
    }
    if (depth % 2 === 0) {
      col.set(mx - depth, my + 1, mz - 1, BlockId.PineLog);
      col.set(mx - depth, my + 2, mz - 1, BlockId.PineLog);
      col.set(mx - depth, my + 1, mz + 1, BlockId.PineLog);
      col.set(mx - depth, my + 2, mz + 1, BlockId.PineLog);
      col.set(mx - depth, my + 2, mz, BlockId.Torch);
    }
  }
}

export function buildVillagePlan(
  id: string,
  style: VillageStyle,
  cx: number,
  cz: number,
  seedNum: number,
  terrain: TerrainType,
): VillagePlan {
  const col = createBlockCollector();
  const plazaY = computeAvgFloorY(cx - 4, cz - 4, 9, 9, seedNum, terrain);

  const pathBlock =
    style === 'desert'
      ? BlockId.CutSandstone
      : style === 'arctic'
        ? BlockId.IceBrick
        : style === 'antarctic'
          ? BlockId.MetalPanel
          : style === 'mountain'
            ? BlockId.Cobblestone
            : BlockId.PathBlock;

  const foundationBlock =
    style === 'desert'
      ? BlockId.Sandstone
      : style === 'arctic'
        ? BlockId.PackedIce
        : style === 'antarctic'
          ? BlockId.StoneBrick
          : BlockId.Cobblestone;

  // Central plaza + radiating pathways
  for (let dx = -4; dx <= 4; dx++) {
    for (let dz = -4; dz <= 4; dz++) {
      const wx = cx + dx;
      const wz = cz + dz;
      col.fillFoundation(wx, plazaY, wz, foundationBlock, seedNum, terrain);
      col.set(wx, plazaY, wz, pathBlock);
      for (let dy = 1; dy <= 5; dy++) col.set(wx, plazaY + dy, wz, BlockId.Air);
    }
  }

  // Radiating pathways up to +-12 blocks
  for (let i = -11; i <= 11; i++) {
    for (const [px, pz] of [
      [cx + i, cz],
      [cx, cz + i],
    ]) {
      if (Math.abs(px - cx) <= 4 && Math.abs(pz - cz) <= 4) continue;
      const py = getTerrainBlockGroundY(px, pz, seedNum, terrain);
      col.set(px, py, pz, pathBlock);
      col.set(px, py + 1, pz, BlockId.Air);
      col.set(px, py + 2, pz, BlockId.Air);
    }
  }

  // Plaza landmark (Well / Beacon / Campfire)
  if (style === 'antarctic') {
    col.set(cx, plazaY + 1, cz, BlockId.MetalPanel);
    col.set(cx, plazaY + 2, cz, BlockId.WoodFence);
    col.set(cx, plazaY + 3, cz, BlockId.Lantern);
    for (const [lx, lz] of [
      [cx - 3, cz - 3],
      [cx + 3, cz - 3],
      [cx - 3, cz + 3],
      [cx + 3, cz + 3],
    ]) {
      col.set(lx, plazaY + 1, lz, BlockId.MetalPanel);
      col.set(lx, plazaY + 2, lz, BlockId.Lantern);
    }
  } else {
    buildWell(
      col,
      cx,
      cz,
      plazaY,
      style === 'desert' ? BlockId.Sandstone : style === 'arctic' ? BlockId.IceBrick : BlockId.Cobblestone,
      style === 'desert' ? BlockId.CutSandstone : style === 'arctic' ? BlockId.Snow : BlockId.OakPlanks,
      seedNum,
      terrain,
    );
    col.set(cx - 3, plazaY + 1, cz - 3, BlockId.WoodFence);
    col.set(cx - 3, plazaY + 2, cz - 3, BlockId.Lantern);
    col.set(cx + 3, plazaY + 1, cz + 3, BlockId.WoodFence);
    col.set(cx + 3, plazaY + 2, cz + 3, BlockId.Lantern);
  }

  const houseConfigs = {
    desert: {
      foundation: BlockId.Sandstone,
      floor: BlockId.CutSandstone,
      pillar: BlockId.CutSandstone,
      wall: BlockId.Sandstone,
      roof: BlockId.CutSandstone,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Torch,
      flatRoof: true,
    },
    arctic: {
      foundation: BlockId.PackedIce,
      floor: BlockId.OakPlanks,
      pillar: BlockId.PineLog,
      wall: BlockId.Snow,
      roof: BlockId.IceBrick,
      windowBlock: BlockId.Ice,
      lanternBlock: BlockId.Lantern,
      iglooDome: true,
    },
    antarctic: {
      foundation: BlockId.StoneBrick,
      floor: BlockId.MetalPanel,
      pillar: BlockId.StoneBrick,
      wall: BlockId.MetalPanel,
      roof: BlockId.MetalPanel,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Lantern,
      flatRoof: true,
      researchPod: true,
    },
    mountain: {
      foundation: BlockId.StoneBrick,
      floor: BlockId.OakPlanks,
      pillar: BlockId.PineLog,
      wall: BlockId.OakPlanks,
      roof: BlockId.Cobblestone,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Lantern,
      roofSnow: true,
    },
    forest: {
      foundation: BlockId.Cobblestone,
      floor: BlockId.OakPlanks,
      pillar: BlockId.BirchLog,
      wall: BlockId.OakPlanks,
      roof: BlockId.OakLog,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Torch,
    },
    meadow: {
      foundation: BlockId.Cobblestone,
      floor: BlockId.OakPlanks,
      pillar: BlockId.OakLog,
      wall: BlockId.WoolWhite,
      roof: BlockId.Brick,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Lantern,
    },
    plains: {
      foundation: BlockId.Cobblestone,
      floor: BlockId.OakPlanks,
      pillar: BlockId.OakLog,
      wall: BlockId.OakPlanks,
      roof: BlockId.OakLog,
      windowBlock: BlockId.Glass,
      lanternBlock: BlockId.Torch,
    },
  }[style];

  // Build 3 distinct village homes around the plaza
  const houseSpecs: BuildingFootprint[] = [
    { x0: cx - 12, z0: cz - 11, w: 6, d: 6, h: 3, doorSide: 'south' },
    { x0: cx + 6, z0: cz - 11, w: 6, d: 6, h: 3, doorSide: 'south' },
    { x0: cx - 12, z0: cz + 5, w: 6, d: 6, h: 3, doorSide: 'east' },
  ];

  const homes = houseSpecs.map((spec, idx) => {
    const fy = computeAvgFloorY(spec.x0, spec.z0, spec.w, spec.d, seedNum, terrain);
    const cfg =
      style === 'arctic' && idx === 1
        ? { ...houseConfigs, iglooDome: false, roofSnow: true, wall: BlockId.OakPlanks, roof: BlockId.PineLog }
        : houseConfigs;
    return buildStandardHouse(col, spec, fy, seedNum, terrain, cfg);
  });

  // Build village farm
  const farmPos = buildFarm(
    col,
    cx + 5,
    cz + 5,
    seedNum,
    terrain,
    style === 'desert'
      ? BlockId.Sandstone
      : style === 'arctic'
        ? BlockId.IceBrick
        : style === 'antarctic'
          ? BlockId.MetalPanel
          : BlockId.PineLog,
    BlockId.Lantern,
    style === 'antarctic',
  );

  // Build trading post
  const stallPos = buildTradingStall(
    col,
    cx - 2,
    cz - 12,
    seedNum,
    terrain,
    style === 'desert'
      ? BlockId.CutSandstone
      : style === 'antarctic'
        ? BlockId.MetalPanel
        : BlockId.OakLog,
    style === 'desert' ? BlockId.Sandstone : BlockId.OakPlanks,
    style === 'desert'
      ? BlockId.WoolYellow
      : style === 'arctic' || style === 'antarctic'
        ? BlockId.WoolBlue
        : BlockId.WoolRed,
    BlockId.WoolWhite,
  );

  // Mountain extras (bridge, lookout tower, terraced mine entrance)
  if (style === 'mountain') {
    buildMountainExtras(col, cx, cz, plazaY, seedNum, terrain);
  }

  return {
    record: {
      id,
      style,
      cx,
      cy: plazaY,
      cz,
      radius: VILLAGE_RADIUS,
    },
    blocks: col.toArray(),
    spawnPoints: {
      villagers: [
        {
          x: farmPos.workX,
          y: plazaY + 1,
          z: farmPos.workZ,
          homeX: homes[0].interiorX,
          homeY: homes[0].interiorY,
          homeZ: homes[0].interiorZ,
          workX: farmPos.workX,
          workZ: farmPos.workZ,
        },
        {
          x: stallPos.workX,
          y: plazaY + 1,
          z: stallPos.workZ,
          homeX: homes[1].interiorX,
          homeY: homes[1].interiorY,
          homeZ: homes[1].interiorZ,
          workX: stallPos.workX,
          workZ: stallPos.workZ,
        },
        {
          x: cx + 2.5,
          y: plazaY + 1,
          z: cz + 2.5,
          homeX: homes[2].interiorX,
          homeY: homes[2].interiorY,
          homeZ: homes[2].interiorZ,
          workX: cx + 2.5,
          workZ: cz + 2.5,
        },
      ],
      golems: [{ x: cx - 2.5, y: plazaY + 1, z: cz + 2.5 }],
    },
  };
}

export function getSectorVillageRecord(
  sx: number,
  sz: number,
  seedNum: number,
  terrain: TerrainType,
): VillageRecord | null {
  if (terrain === 'flat') return null;

  // Guarantee a welcoming starter village near spawn in sector (0,0) across all non-flat worlds
  const isStarterSector = sx === 0 && sz === 0;
  const chance = hash2D(sx, sz, seedNum + 881);
  if (!isStarterSector && chance < 0.42) return null;

  let cx: number;
  let cz: number;
  if (isStarterSector) {
    // Place starter village 38..54 blocks away from spawn so player spawns in clean vista and can reach it easily
    const angle = hash2D(11, 29, seedNum + 773) * Math.PI * 2;
    const dist = 42;
    cx = Math.round(Math.cos(angle) * dist);
    cz = Math.round(Math.sin(angle) * dist);
  } else {
    const pad = VILLAGE_RADIUS + 8;
    const span = VILLAGE_SECTOR_SIZE - pad * 2;
    cx = sx * VILLAGE_SECTOR_SIZE + pad + Math.floor(hash2D(sx, sz, seedNum + 419) * span);
    cz = sz * VILLAGE_SECTOR_SIZE + pad + Math.floor(hash2D(sx, sz, seedNum + 613) * span);
  }

  // Verify ground is not deep open water
  const centerH = getSurfaceHeight(cx, cz, seedNum, terrain);
  if (centerH < WATER_LEVEL - 1 && terrain !== 'arctic' && terrain !== 'antarctic') {
    return null;
  }

  const biome: BiomeType = getBiome(cx, cz, seedNum, terrain);
  const style = biomeToVillageStyle(biome);
  return {
    id: `vil_${sx}_${sz}_${seedNum}`,
    style,
    cx,
    cy: Math.max(WATER_LEVEL + 1, centerH),
    cz,
    radius: VILLAGE_RADIUS,
  };
}

export function getVillagesNearWorldBox(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  seedNum: number,
  terrain: TerrainType,
): VillageRecord[] {
  if (terrain === 'flat') return [];
  const minSx = Math.floor((minX - VILLAGE_RADIUS - 6) / VILLAGE_SECTOR_SIZE);
  const maxSx = Math.floor((maxX + VILLAGE_RADIUS + 6) / VILLAGE_SECTOR_SIZE);
  const minSz = Math.floor((minZ - VILLAGE_RADIUS - 6) / VILLAGE_SECTOR_SIZE);
  const maxSz = Math.floor((maxZ + VILLAGE_RADIUS + 6) / VILLAGE_SECTOR_SIZE);

  const out: VillageRecord[] = [];
  for (let sx = minSx; sx <= maxSx; sx++) {
    for (let sz = minSz; sz <= maxSz; sz++) {
      const rec = getSectorVillageRecord(sx, sz, seedNum, terrain);
      if (rec) out.push(rec);
    }
  }
  return out;
}

export function findEmptyVillageSiteNearPlayer(
  px: number,
  pz: number,
  seedNum: number,
  terrain: TerrainType,
  deltas: Map<string, BlockId>,
  existingVillages: VillageRecord[],
): { cx: number; cz: number; style: VillageStyle } | null {
  // Parse delta XZ footprint once so we never overwrite player-built blocks
  const deltaCoords: [number, number][] = [];
  for (const key of deltas.keys()) {
    const parts = key.split(',');
    const dx = Number(parts[0]);
    const dz = Number(parts[2]);
    if (Number.isFinite(dx) && Number.isFinite(dz)) {
      deltaCoords.push([dx, dz]);
    }
  }

  for (const dist of [34, 48, 64]) {
    for (let step = 0; step < 12; step++) {
      const ang = (step / 12) * Math.PI * 2;
      const cx = Math.round(px + Math.cos(ang) * dist);
      const cz = Math.round(pz + Math.sin(ang) * dist);

      // Keep clear of player's immediate position
      if (Math.hypot(cx - px, cz - pz) < 22) continue;

      // Avoid overlapping any deterministic or manually added village
      const nearbyDeterministic = getVillagesNearWorldBox(
        cx - VILLAGE_RADIUS * 2,
        cx + VILLAGE_RADIUS * 2,
        cz - VILLAGE_RADIUS * 2,
        cz + VILLAGE_RADIUS * 2,
        seedNum,
        terrain,
      );
      const allKnown = [...nearbyDeterministic, ...existingVillages];
      if (allKnown.some((v) => Math.hypot(v.cx - cx, v.cz - cz) < VILLAGE_RADIUS * 2 + 6)) {
        continue;
      }

      // Avoid overwriting any player-modified deltas inside village footprint
      const safeRadius = VILLAGE_RADIUS + 3;
      if (deltaCoords.some(([dx, dz]) => Math.abs(dx - cx) <= safeRadius && Math.abs(dz - cz) <= safeRadius)) {
        continue;
      }

      const h = getSurfaceHeight(cx, cz, seedNum, terrain);
      if (h < WATER_LEVEL && terrain !== 'flat') continue;

      const biome = getBiome(cx, cz, seedNum, terrain);
      return { cx, cz, style: biomeToVillageStyle(biome) };
    }
  }

  return null;
}

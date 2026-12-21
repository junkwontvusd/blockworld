import { isLiquidBlock, isSolidBlock } from './items';
import {
  CHUNK_SIZE,
  FLAT_HEIGHT,
  WATER_LEVEL,
  WORLD_HEIGHT,
  blockKey,
  chunkIndex,
  fbm2D,
  getBiome,
  getSurfaceHeight,
  hash2D,
  hash3D,
  noise3D,
  parseBlockKey,
  worldToChunk,
} from './terrainMath';
import { BlockId, type TerrainType, type VillageRecord } from './types';
import {
  VILLAGE_RADIUS,
  buildVillagePlan,
  getVillagesNearWorldBox,
  type VillagePlan,
} from './villageGen';

export * from './terrainMath';
export { VILLAGE_RADIUS, buildVillagePlan, findEmptyVillageSiteNearPlayer, getVillagesNearWorldBox } from './villageGen';

export class VoxelWorldData {
  public readonly seedNum: number;
  public readonly terrain: TerrainType;
  public readonly chunks = new Map<string, Uint8Array>();
  public readonly deltas = new Map<string, BlockId>();
  public readonly addedVillages: VillageRecord[] = [];
  private readonly villagePlanCache = new Map<string, VillagePlan>();

  constructor(seed: string, terrain: TerrainType) {
    // Dynamically import hashSeed value via re-exported import
    let h = 2166136261 >>> 0;
    const s = seed || 'block-world';
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    this.seedNum = h >>> 0;
    this.terrain = terrain;
  }

  static chunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  loadDeltas(entries: [string, number][], addedVillages?: VillageRecord[]): void {
    this.deltas.clear();
    for (const [k, id] of entries) {
      this.deltas.set(k, id as BlockId);
    }
    this.addedVillages.length = 0;
    if (Array.isArray(addedVillages)) {
      this.addedVillages.push(...addedVillages);
    }
    this.chunks.clear();
  }

  exportDeltas(): [string, number][] {
    const out: [string, number][] = [];
    for (const [k, id] of this.deltas.entries()) {
      out.push([k, id]);
    }
    return out;
  }

  private getOrBuildVillagePlan(rec: VillageRecord): VillagePlan {
    const cached = this.villagePlanCache.get(rec.id);
    if (cached) return cached;
    const plan = buildVillagePlan(rec.id, rec.style, rec.cx, rec.cz, this.seedNum, this.terrain);
    this.villagePlanCache.set(rec.id, plan);
    return plan;
  }

  public getVillagePlansInRange(px: number, pz: number, range = 96): VillagePlan[] {
    const det = getVillagesNearWorldBox(
      px - range,
      px + range,
      pz - range,
      pz + range,
      this.seedNum,
      this.terrain,
    );
    const all = [...det];
    for (const v of this.addedVillages) {
      if (Math.hypot(v.cx - px, v.cz - pz) <= range + VILLAGE_RADIUS) {
        if (!all.some((d) => d.id === v.id)) all.push(v);
      }
    }
    return all.map((r) => this.getOrBuildVillagePlan(r));
  }

  public stampVillageIntoWorld(plan: VillagePlan): void {
    if (!this.addedVillages.some((v) => v.id === plan.record.id)) {
      this.addedVillages.push(plan.record);
    }
    this.villagePlanCache.set(plan.record.id, plan);
    for (const b of plan.blocks) {
      const k = blockKey(b.x, b.y, b.z);
      // Never overwrite blocks already modified by player
      if (this.deltas.has(k)) continue;
      this.setBlock(b.x, b.y, b.z, b.blockId);
    }
  }

  ensureChunk(cx: number, cz: number): Uint8Array {
    const ck = VoxelWorldData.chunkKey(cx, cz);
    const existing = this.chunks.get(ck);
    if (existing) return existing;

    const data = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
    this.generateChunkTerrain(cx, cz, data);
    // Apply saved/multiplayer deltas inside this chunk (preserving player edits!)
    for (const [k, id] of this.deltas.entries()) {
      const [bx, by, bz] = parseBlockKey(k);
      if (by < 0 || by >= WORLD_HEIGHT) continue;
      if (worldToChunk(bx) === cx && worldToChunk(bz) === cz) {
        const lx = bx - cx * CHUNK_SIZE;
        const lz = bz - cz * CHUNK_SIZE;
        data[chunkIndex(lx, by, lz)] = id;
      }
    }
    this.chunks.set(ck, data);
    return data;
  }

  private generateChunkTerrain(cx: number, cz: number, data: Uint8Array): void {
    const wx0 = cx * CHUNK_SIZE;
    const wz0 = cz * CHUNK_SIZE;

    const setLocal = (lx: number, y: number, lz: number, id: BlockId) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
        return;
      }
      data[chunkIndex(lx, y, lz)] = id;
    };

    const getLocal = (lx: number, y: number, lz: number): BlockId => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
        return BlockId.Air;
      }
      return data[chunkIndex(lx, y, lz)] as BlockId;
    };

    const heights: number[][] = [];
    const biomes: ReturnType<typeof getBiome>[][] = [];

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      heights[lx] = [];
      biomes[lx] = [];
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = wx0 + lx;
        const wz = wz0 + lz;
        const biome = getBiome(wx, wz, this.seedNum, this.terrain);
        const surfH = getSurfaceHeight(wx, wz, this.seedNum, this.terrain);
        heights[lx][lz] = surfH;
        biomes[lx][lz] = biome;

        for (let y = 0; y < WORLD_HEIGHT; y++) {
          if (y === 0) {
            setLocal(lx, y, lz, BlockId.Bedrock);
            continue;
          }

          if (y <= surfH) {
            if (this.terrain === 'flat') {
              if (y === surfH) setLocal(lx, y, lz, BlockId.Grass);
              else if (y >= surfH - 3) setLocal(lx, y, lz, BlockId.Dirt);
              else setLocal(lx, y, lz, BlockId.Stone);
              continue;
            }

            // Underground caves & Ice caves
            const distOrigin = Math.hypot(wx, wz);
            const caveSafe = y < surfH - 3 || (distOrigin > 14 && y < surfH - 1);
            if (y > 1 && caveSafe) {
              const cave = noise3D(wx * 0.085, y * 0.11, wz * 0.085, this.seedNum + 701);
              const caveThresh = biome === 'mountains' || biome === 'arctic' || biome === 'antarctic' ? 0.69 : 0.72;
              if (cave > caveThresh) {
                if (y <= 4) {
                  setLocal(lx, y, lz, biome === 'arctic' || biome === 'antarctic' ? BlockId.PackedIce : BlockId.Lava);
                } else {
                  setLocal(lx, y, lz, BlockId.Air);
                }
                continue;
              }
            }

            // Surface block by biome
            if (y === surfH) {
              if (surfH < WATER_LEVEL) {
                setLocal(lx, y, lz, biome === 'arctic' || biome === 'antarctic' ? BlockId.PackedIce : BlockId.Sand);
              } else if (biome === 'desert') {
                setLocal(lx, y, lz, surfH >= 24 ? BlockId.Sandstone : BlockId.Sand);
              } else if (biome === 'arctic') {
                setLocal(lx, y, lz, surfH >= 27 ? BlockId.PackedIce : BlockId.Snow);
              } else if (biome === 'antarctic') {
                setLocal(lx, y, lz, surfH >= 24 || hash2D(wx, wz, this.seedNum + 91) > 0.72 ? BlockId.PackedIce : BlockId.Snow);
              } else if (biome === 'mountains') {
                if (surfH >= 32) setLocal(lx, y, lz, BlockId.Snow);
                else if (surfH >= 23) setLocal(lx, y, lz, BlockId.Stone);
                else setLocal(lx, y, lz, BlockId.Grass);
              } else {
                setLocal(lx, y, lz, BlockId.Grass);
              }
            } else if (y >= surfH - 3) {
              if (biome === 'desert') {
                setLocal(lx, y, lz, y <= surfH - 2 ? BlockId.Sandstone : BlockId.Sand);
              } else if (biome === 'arctic' || biome === 'antarctic') {
                setLocal(lx, y, lz, y <= surfH - 2 ? BlockId.PackedIce : BlockId.Snow);
              } else if (surfH < WATER_LEVEL) {
                setLocal(lx, y, lz, BlockId.Sand);
              } else if (biome === 'mountains' && surfH >= 23) {
                setLocal(lx, y, lz, BlockId.Stone);
              } else {
                setLocal(lx, y, lz, BlockId.Dirt);
              }
            } else {
              // Deep rock + biome-rich ores + ice cave walls
              if ((biome === 'arctic' || biome === 'antarctic') && y >= surfH - 10) {
                setLocal(lx, y, lz, BlockId.PackedIce);
              } else {
                const oreR = hash3D(wx, y, wz, this.seedNum + 999);
                const isMountain = biome === 'mountains';
                if (y <= 11 && oreR > 0.991) {
                  setLocal(lx, y, lz, BlockId.DiamondOre);
                } else if (isMountain && y >= 14 && oreR > 0.988) {
                  setLocal(lx, y, lz, BlockId.EmeraldOre);
                } else if (y <= (isMountain ? 26 : 14) && oreR > 0.985) {
                  setLocal(lx, y, lz, BlockId.GoldOre);
                } else if (y <= (isMountain ? 34 : 22) && oreR > 0.965) {
                  setLocal(lx, y, lz, BlockId.IronOre);
                } else if (oreR > 0.945) {
                  setLocal(lx, y, lz, BlockId.CoalOre);
                } else if (y <= 12 && oreR < 0.015) {
                  setLocal(lx, y, lz, BlockId.Gravel);
                } else if (y <= WATER_LEVEL && oreR < 0.025) {
                  setLocal(lx, y, lz, BlockId.Clay);
                } else {
                  setLocal(lx, y, lz, BlockId.Stone);
                }
              }
            }
          } else if (y <= WATER_LEVEL && this.terrain !== 'desert' && this.terrain !== 'flat') {
            // Frozen sea cap in polar biomes
            if ((biome === 'arctic' || biome === 'antarctic') && y === WATER_LEVEL) {
              setLocal(lx, y, lz, BlockId.Ice);
            } else {
              setLocal(lx, y, lz, BlockId.Water);
            }
          }
        }

        // Polar Icebergs rising out of frozen sea
        if ((biome === 'arctic' || biome === 'antarctic') && surfH < WATER_LEVEL) {
          const bergNoise = fbm2D(wx * 0.055 + 11, wz * 0.055 - 19, this.seedNum + 857, 2);
          if (bergNoise > (biome === 'antarctic' ? 0.61 : 0.67)) {
            const bergTop = WATER_LEVEL + Math.min(18, Math.round((bergNoise - 0.6) * 58));
            for (let y = WATER_LEVEL; y <= bergTop && y < WORLD_HEIGHT - 2; y++) {
              setLocal(lx, y, lz, y >= bergTop - 1 ? BlockId.Snow : y % 3 === 0 ? BlockId.Ice : BlockId.PackedIce);
            }
          }
        }
      }
    }

    if (this.terrain === 'flat') return;

    // Biome special landmarks (Desert Well, Desert Pyramid Temple, Mountain Waterfalls)
    this.generateBiomeLandmarks(cx, cz, wx0, wz0, setLocal, getLocal);

    // Deterministic biome villages overlapping this chunk
    const villages = getVillagesNearWorldBox(
      wx0,
      wx0 + CHUNK_SIZE - 1,
      wz0,
      wz0 + CHUNK_SIZE - 1,
      this.seedNum,
      this.terrain,
    );
    for (const vRec of villages) {
      const plan = this.getOrBuildVillagePlan(vRec);
      for (const b of plan.blocks) {
        const lx = b.x - wx0;
        const lz = b.z - wz0;
        if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
          setLocal(lx, b.y, lz, b.blockId);
        }
      }
    }

    // Flora (trees, snow pines, cacti, dead bushes, meadow flowers) avoiding village pads
    for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        const wx = wx0 + lx;
        const wz = wz0 + lz;
        if (Math.hypot(wx, wz) < 5.5) continue;
        if (villages.some((v) => Math.hypot(wx - v.cx, wz - v.cz) <= v.radius + 1)) continue;

        const surfH = heights[lx][lz];
        if (surfH <= WATER_LEVEL) continue;
        const biome = biomes[lx][lz];
        const ground = getLocal(lx, surfH, lz);
        const r = hash2D(wx, wz, this.seedNum + 313);

        if (biome === 'desert' && ground === BlockId.Sand) {
          if (r > 0.981 && surfH + 4 < WORLD_HEIGHT) {
            const h = 2 + (hash2D(wx, wz, this.seedNum + 555) > 0.5 ? 1 : 0);
            for (let i = 1; i <= h; i++) setLocal(lx, surfH + i, lz, BlockId.Cactus);
          } else if (r < 0.025 && getLocal(lx, surfH + 1, lz) === BlockId.Air) {
            setLocal(lx, surfH + 1, lz, BlockId.DeadBush);
          }
          continue;
        }

        // Snowy conifer pines in Arctic & high Mountains
        if ((biome === 'arctic' || (biome === 'mountains' && surfH >= 28)) && ground === BlockId.Snow) {
          const chance = biome === 'arctic' ? 0.976 : 0.985;
          if (r > chance && surfH + 8 < WORLD_HEIGHT) {
            const trunkH = 5;
            for (let i = 1; i <= trunkH; i++) setLocal(lx, surfH + i, lz, BlockId.PineLog);
            for (let dy = 2; dy <= trunkH + 2; dy++) {
              const rad = dy >= trunkH + 1 ? 0 : dy >= trunkH - 1 ? 1 : 2;
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (dx === 0 && dz === 0 && dy <= trunkH) continue;
                  if (Math.abs(dx) + Math.abs(dz) > rad + 1) continue;
                  if (getLocal(lx + dx, surfH + dy, lz + dz) === BlockId.Air) {
                    setLocal(lx + dx, surfH + dy, lz + dz, BlockId.SnowPineLeaves);
                  }
                }
              }
            }
          }
          continue;
        }

        if (ground !== BlockId.Grass) continue;

        const treeChance =
          biome === 'forest'
            ? 0.935
            : biome === 'meadow'
              ? 0.992
              : biome === 'plains'
                ? 0.988
                : 0.974;
        if (r > treeChance && surfH + 7 < WORLD_HEIGHT) {
          const variantR = hash2D(wx, wz, this.seedNum + 444);
          const logId =
            biome === 'mountains'
              ? BlockId.PineLog
              : variantR > 0.65
                ? BlockId.BirchLog
                : BlockId.OakLog;
          const leafId =
            logId === BlockId.PineLog
              ? BlockId.PineLeaves
              : logId === BlockId.BirchLog
                ? BlockId.BirchLeaves
                : BlockId.OakLeaves;
          const trunkH = logId === BlockId.PineLog ? 5 : 4 + (variantR > 0.4 ? 1 : 0);

          for (let i = 1; i <= trunkH; i++) {
            setLocal(lx, surfH + i, lz, logId);
          }

          if (logId === BlockId.PineLog) {
            for (let dy = 2; dy <= trunkH + 1; dy++) {
              const rad = dy === trunkH + 1 ? 0 : dy >= trunkH - 1 ? 1 : 2;
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (dx === 0 && dz === 0 && dy <= trunkH) continue;
                  if (Math.abs(dx) + Math.abs(dz) > rad + 1) continue;
                  if (getLocal(lx + dx, surfH + dy, lz + dz) === BlockId.Air) {
                    setLocal(lx + dx, surfH + dy, lz + dz, leafId);
                  }
                }
              }
            }
          } else {
            const top = surfH + trunkH;
            for (let dy = -2; dy <= 1; dy++) {
              const rad = dy === 1 ? 1 : 2;
              for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                  if (dx === 0 && dz === 0 && dy <= 0) continue;
                  if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === -2) continue;
                  if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && dy === 0) continue;
                  if (getLocal(lx + dx, top + dy, lz + dz) === BlockId.Air) {
                    setLocal(lx + dx, top + dy, lz + dz, leafId);
                  }
                }
              }
            }
          }
        } else {
          const grassThresh = biome === 'meadow' ? 0.16 : 0.08;
          if (r < grassThresh && surfH + 1 < WORLD_HEIGHT && getLocal(lx, surfH + 1, lz) === BlockId.Air) {
            if (r < grassThresh * 0.25) setLocal(lx, surfH + 1, lz, BlockId.FlowerRed);
            else if (r < grassThresh * 0.5) setLocal(lx, surfH + 1, lz, BlockId.FlowerYellow);
            else setLocal(lx, surfH + 1, lz, BlockId.TallGrass);
          }
        }
      }
    }
  }

  private generateBiomeLandmarks(
    cx: number,
    cz: number,
    wx0: number,
    wz0: number,
    setLocal: (lx: number, y: number, lz: number, id: BlockId) => void,
    getLocal: (lx: number, y: number, lz: number) => BlockId,
  ) {
    const landmarkRoll = hash2D(cx, cz, this.seedNum + 1237);
    const midX = wx0 + 8;
    const midZ = wz0 + 8;
    if (Math.hypot(midX, midZ) < 20) return;

    const biome = getBiome(midX, midZ, this.seedNum, this.terrain);
    const villages = getVillagesNearWorldBox(
      wx0,
      wx0 + CHUNK_SIZE - 1,
      wz0,
      wz0 + CHUNK_SIZE - 1,
      this.seedNum,
      this.terrain,
    );
    if (villages.some((v) => Math.hypot(midX - v.cx, midZ - v.cz) <= v.radius + 8)) return;

    if (biome === 'desert') {
      const baseH = getSurfaceHeight(midX, midZ, this.seedNum, this.terrain);
      if (landmarkRoll > 0.945 && baseH + 10 < WORLD_HEIGHT) {
        // Desert Pyramid Temple (9x9 stepped sandstone pyramid with interior chamber & treasure chest)
        const base = Math.max(WATER_LEVEL + 1, baseH - 1);
        for (let tier = 0; tier <= 4; tier++) {
          const r = 4 - tier;
          for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
              const lx = 8 + dx;
              const lz = 8 + dz;
              if (tier === 0) {
                for (let fillY = base - 4; fillY < base; fillY++) {
                  setLocal(lx, fillY, lz, BlockId.Sandstone);
                }
              }
              const isShell = Math.abs(dx) === r || Math.abs(dz) === r || tier === 4;
              if (isShell) {
                setLocal(
                  lx,
                  base + tier,
                  lz,
                  (dx + dz) % 3 === 0 ? BlockId.CutSandstone : BlockId.Sandstone,
                );
              } else {
                setLocal(lx, base + tier, lz, BlockId.Air);
              }
            }
          }
        }
        // Entrance & treasure chest inside
        setLocal(8, base + 1, 4, BlockId.Air);
        setLocal(8, base + 2, 4, BlockId.Air);
        setLocal(8, base + 1, 8, BlockId.Chest);
        setLocal(7, base + 1, 8, BlockId.GoldOre);
        setLocal(9, base + 1, 8, BlockId.Lantern);
      } else if (landmarkRoll < 0.045 && baseH + 5 < WORLD_HEIGHT) {
        // Desert Well
        const base = Math.max(WATER_LEVEL + 1, baseH);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const lx = 8 + dx;
            const lz = 8 + dz;
            setLocal(lx, base - 1, lz, BlockId.Sandstone);
            setLocal(lx, base, lz, dx === 0 && dz === 0 ? BlockId.Water : BlockId.Sandstone);
            if (Math.abs(dx) === 1 && Math.abs(dz) === 1) {
              setLocal(lx, base + 1, lz, BlockId.CutSandstone);
              setLocal(lx, base + 2, lz, BlockId.CutSandstone);
            }
            setLocal(lx, base + 3, lz, BlockId.Sandstone);
          }
        }
      }
    } else if (biome === 'mountains' && landmarkRoll > 0.91) {
      // Mountain cliff waterfall into alpine pool
      const hCenter = getSurfaceHeight(midX, midZ, this.seedNum, this.terrain);
      const hNeighbor = getSurfaceHeight(midX + 3, midZ, this.seedNum, this.terrain);
      if (hCenter - hNeighbor >= 5 && hCenter >= 24) {
        for (let y = hNeighbor; y <= hCenter; y++) {
          setLocal(9, y, 8, BlockId.Water);
          setLocal(9, y, 9, BlockId.Water);
        }
        // Small stone pool at waterfall base
        for (let dx = 10; dx <= 12; dx++) {
          for (let dz = 7; dz <= 10; dz++) {
            if (getLocal(dx, hNeighbor, dz) !== BlockId.Air) {
              setLocal(dx, hNeighbor, dz, BlockId.Water);
            }
          }
        }
      }
    }
  }

  getBlock(x: number, y: number, z: number): BlockId {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (by < 0 || by >= WORLD_HEIGHT) return BlockId.Air;
    const cx = worldToChunk(bx);
    const cz = worldToChunk(bz);
    const chunk = this.ensureChunk(cx, cz);
    const lx = bx - cx * CHUNK_SIZE;
    const lz = bz - cz * CHUNK_SIZE;
    return chunk[chunkIndex(lx, by, lz)] as BlockId;
  }

  getBlockIfLoaded(x: number, y: number, z: number): BlockId {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (by < 0 || by >= WORLD_HEIGHT) return BlockId.Air;
    const cx = worldToChunk(bx);
    const cz = worldToChunk(bz);
    const chunk = this.chunks.get(VoxelWorldData.chunkKey(cx, cz));
    if (!chunk) return BlockId.Air;
    const lx = bx - cx * CHUNK_SIZE;
    const lz = bz - cz * CHUNK_SIZE;
    return chunk[chunkIndex(lx, by, lz)] as BlockId;
  }

  setBlock(x: number, y: number, z: number, blockId: BlockId): boolean {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (by < 0 || by >= WORLD_HEIGHT) return false;
    const cx = worldToChunk(bx);
    const cz = worldToChunk(bz);
    const chunk = this.ensureChunk(cx, cz);
    const lx = bx - cx * CHUNK_SIZE;
    const lz = bz - cz * CHUNK_SIZE;
    chunk[chunkIndex(lx, by, lz)] = blockId;
    this.deltas.set(blockKey(bx, by, bz), blockId);
    return true;
  }

  findSpawnPoint(): { x: number; y: number; z: number } {
    const x = 0;
    const z = 0;
    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    this.ensureChunk(cx, cz);
    for (let y = WORLD_HEIGHT - 2; y >= 1; y--) {
      const id = this.getBlock(x, y, z);
      if (isSolidBlock(id) && !isLiquidBlock(id)) {
        return { x: x + 0.5, y: y + 1.05, z: z + 0.5 };
      }
    }
    return { x: 0.5, y: FLAT_HEIGHT + 6, z: 0.5 };
  }
}

export interface VoxelHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: BlockId;
  distance: number;
}

export function computePlacementTarget(
  hit: VoxelHit,
): { x: number; y: number; z: number } | null {
  if (hit.nx === 0 && hit.ny === 0 && hit.nz === 0) return null;
  return {
    x: hit.x + hit.nx,
    y: hit.y + hit.ny,
    z: hit.z + hit.nz,
  };
}

// Fast exact DDA voxel raycast
export function raycastVoxel(
  getBlock: (x: number, y: number, z: number) => BlockId,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist = 15,
): VoxelHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6 || maxDist <= 0) return null;
  dx /= len;
  dy /= len;
  dz /= len;

  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);

  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tDeltaX) : Infinity;
  let tMaxY = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tDeltaY) : Infinity;
  let tMaxZ = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tDeltaZ) : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let dist = 0;

  const maxSteps = Math.max(64, Math.ceil(maxDist * 4) + 16);

  for (let i = 0; i < maxSteps && dist <= maxDist; i++) {
    const id = getBlock(x, y, z);
    if (id !== BlockId.Air && !isLiquidBlock(id)) {
      return { x, y, z, nx, ny, nz, blockId: id, distance: dist };
    }
    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
  }
  return null;
}

import * as THREE from 'three';
import { isCrossMeshBlock, isLiquidBlock, isSolidBlock, isTransparentBlock } from '../game/items';
import { BlockId } from '../game/types';
import { CHUNK_SIZE, WORLD_HEIGHT, type VoxelWorldData } from '../game/worldGen';
import { getBlockFaceTiles, getTileUVBounds } from './textures';

interface FaceDef {
  dir: [number, number, number];
  corners: [number, number, number][];
  uvOrder: [number, number][];
  face: 'top' | 'bottom' | 'side' | 'front';
  shade: number;
}

// CCW winding outward faces
const FACES: FaceDef[] = [
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'top',
    shade: 1.0,
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'bottom',
    shade: 0.58,
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'front',
    shade: 0.86,
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'side',
    shade: 0.86,
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'side',
    shade: 0.78,
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    face: 'side',
    shade: 0.78,
  },
];

interface MeshBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBuffers(): MeshBuffers {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function toGeometry(buf: MeshBuffers): THREE.BufferGeometry | null {
  if (buf.positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geo.setIndex(buf.indices);
  geo.computeBoundingSphere();
  return geo;
}

function vertexAO(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return 0.54;
  const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
  if (occ === 0) return 1.0;
  if (occ === 1) return 0.84;
  return 0.68;
}

function pushCrossQuad(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  tileIdx: number,
  scale = 1,
) {
  const [u0, v0, u1, v1] = getTileUVBounds(tileIdx);
  const inset = (1 - scale) * 0.5;
  const a = inset;
  const b = 1 - inset;
  const h = scale;
  const quads: [number, number, number][][] = [
    [
      [x + a, y, z + a],
      [x + b, y, z + b],
      [x + b, y + h, z + b],
      [x + a, y + h, z + a],
    ],
    [
      [x + b, y, z + a],
      [x + a, y, z + b],
      [x + a, y + h, z + b],
      [x + b, y + h, z + a],
    ],
  ];
  for (const q of quads) {
    const base = buf.positions.length / 3;
    for (let i = 0; i < 4; i++) {
      buf.positions.push(q[i][0], q[i][1], q[i][2]);
      buf.normals.push(0, 1, 0);
      buf.colors.push(0.95, 0.95, 0.95);
    }
    buf.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export interface ChunkGeometries {
  opaque: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
  ice: THREE.BufferGeometry | null;
  lava: THREE.BufferGeometry | null;
}

export function buildChunkGeometries(
  world: VoxelWorldData,
  cx: number,
  cz: number,
): ChunkGeometries {
  world.ensureChunk(cx, cz);
  const opaque = createBuffers();
  const cutout = createBuffers();
  const water = createBuffers();
  const ice = createBuffers();
  const lava = createBuffers();

  const wx0 = cx * CHUNK_SIZE;
  const wz0 = cz * CHUNK_SIZE;

  const isOccluder = (bx: number, by: number, bz: number) => {
    const id = world.getBlockIfLoaded(bx, by, bz);
    return isSolidBlock(id) && !isTransparentBlock(id);
  };

  for (let lx = 0; lx < CHUNK_SIZE; lx++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wx = wx0 + lx;
      const wz = wz0 + lz;
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        const blockId = world.getBlock(wx, y, wz);
        if (blockId === BlockId.Air) continue;

        const faces = getBlockFaceTiles(blockId);

        if (isCrossMeshBlock(blockId)) {
          pushCrossQuad(
            cutout,
            lx,
            y,
            lz,
            faces.side,
            blockId === BlockId.Torch ? 0.85 : 0.92,
          );
          continue;
        }

        const isWater = blockId === BlockId.Water;
        const isLava = blockId === BlockId.Lava;
        const isIce = blockId === BlockId.Ice;
        const isLeaf =
          blockId === BlockId.OakLeaves ||
          blockId === BlockId.BirchLeaves ||
          blockId === BlockId.PineLeaves ||
          blockId === BlockId.SnowPineLeaves;
        const isGlass = blockId === BlockId.Glass;
        const isBed = blockId === BlockId.Bed;
        const target = isWater
          ? water
          : isIce
            ? ice
            : isLava
              ? lava
              : isLeaf || isGlass
                ? cutout
                : opaque;

        for (const f of FACES) {
          const nx = wx + f.dir[0];
          const ny = y + f.dir[1];
          const nz = wz + f.dir[2];
          const neighbor = world.getBlockIfLoaded(nx, ny, nz);

          if (isWater || isLava || isIce) {
            if (neighbor === blockId) continue;
            if (isIce && neighbor === BlockId.PackedIce) continue;
            if (!isTransparentBlock(neighbor) && isSolidBlock(neighbor)) continue;
          } else if (isGlass) {
            if (neighbor === BlockId.Glass) continue;
            if (!isTransparentBlock(neighbor) && isSolidBlock(neighbor)) continue;
          } else if (isLeaf) {
            if (!isTransparentBlock(neighbor) && isSolidBlock(neighbor)) continue;
          } else {
            if (neighbor !== BlockId.Air && !isTransparentBlock(neighbor) && !isLiquidBlock(neighbor)) {
              continue;
            }
          }

          const tileIdx =
            f.face === 'top'
              ? faces.top
              : f.face === 'bottom'
                ? faces.bottom
                : f.face === 'front' && faces.front !== undefined
                  ? faces.front
                  : faces.side;

          const [u0, v0, u1, v1] = getTileUVBounds(tileIdx);
          const base = target.positions.length / 3;
          const aos: number[] = [];

          for (let i = 0; i < 4; i++) {
            const c = f.corners[i];
            let cy = c[1];
            if ((isWater || isLava) && f.face === 'top' && neighbor === BlockId.Air) {
              cy = 0.88;
            } else if ((isWater || isLava) && c[1] === 1 && world.getBlockIfLoaded(wx, y + 1, wz) === BlockId.Air) {
              cy = 0.88;
            } else if (isBed && c[1] === 1) {
              cy = 0.56;
            }
            target.positions.push(lx + c[0], y + cy, lz + c[2]);
            target.normals.push(f.dir[0], f.dir[1], f.dir[2]);

            const [ou, ov] = f.uvOrder[i];
            target.uvs.push(ou === 0 ? u0 : u1, ov === 0 ? v0 : v1);

            // Ambient occlusion on solid opaque blocks
            let ao = 1.0;
            if (!isWater && !isLava && !isGlass && !isIce) {
              const cxOff = c[0] === 1 ? 1 : -1;
              const cyOff = c[1] === 1 ? 1 : -1;
              const czOff = c[2] === 1 ? 1 : -1;
              if (f.dir[1] !== 0) {
                ao = vertexAO(
                  isOccluder(nx + cxOff, ny, nz),
                  isOccluder(nx, ny, nz + czOff),
                  isOccluder(nx + cxOff, ny, nz + czOff),
                );
              } else if (f.dir[0] !== 0) {
                ao = vertexAO(
                  isOccluder(nx, ny + cyOff, nz),
                  isOccluder(nx, ny, nz + czOff),
                  isOccluder(nx, ny + cyOff, nz + czOff),
                );
              } else {
                ao = vertexAO(
                  isOccluder(nx + cxOff, ny, nz),
                  isOccluder(nx, ny + cyOff, nz),
                  isOccluder(nx + cxOff, ny + cyOff, nz),
                );
              }
            }
            aos.push(ao);
            const lit = f.shade * ao;
            target.colors.push(lit, lit, lit);
          }

          // Flip quad diagonal to avoid AO interpolation artifacts
          if (aos[0] + aos[2] > aos[1] + aos[3]) {
            target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          } else {
            target.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          }
        }
      }
    }
  }

  return {
    opaque: toGeometry(opaque),
    cutout: toGeometry(cutout),
    water: toGeometry(water),
    ice: toGeometry(ice),
    lava: toGeometry(lava),
  };
}

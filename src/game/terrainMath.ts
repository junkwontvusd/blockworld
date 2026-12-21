import type { BiomeType, TerrainType, VillageStyle } from './types';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64;
export const WATER_LEVEL = 14;
export const FLAT_HEIGHT = 12;

export const BIOME_LABELS: Record<BiomeType, string> = {
  plains: '평원',
  forest: '숲',
  meadow: '초원',
  desert: '사막',
  arctic: '북극',
  antarctic: '남극',
  mountains: '산악',
};

export const TERRAIN_LABELS: Record<TerrainType, string> = {
  normal: '일반 월드',
  flat: '평지',
  desert: '사막 월드',
  arctic: '북극 월드',
  antarctic: '남극 월드',
  mountain: '산악 월드',
  mixed: '다양한 바이옴 월드',
};

export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hash2D(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function hash3D(x: number, y: number, z: number, seed: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 2147483647) ^
    Math.imul(z, 668265263) ^
    Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function noise2D(x: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smoothstep(x - xi);
  const zf = smoothstep(z - zi);

  const n00 = hash2D(xi, zi, seed);
  const n10 = hash2D(xi + 1, zi, seed);
  const n01 = hash2D(xi, zi + 1, seed);
  const n11 = hash2D(xi + 1, zi + 1, seed);

  return lerp(lerp(n00, n10, xf), lerp(n01, n11, xf), zf);
}

export function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * freq, z * freq, seed + i * 131) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function noise3D(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smoothstep(x - xi);
  const yf = smoothstep(y - yi);
  const zf = smoothstep(z - zi);

  const c000 = hash3D(xi, yi, zi, seed);
  const c100 = hash3D(xi + 1, yi, zi, seed);
  const c010 = hash3D(xi, yi + 1, zi, seed);
  const c110 = hash3D(xi + 1, yi + 1, zi, seed);
  const c001 = hash3D(xi, yi, zi + 1, seed);
  const c101 = hash3D(xi + 1, yi, zi + 1, seed);
  const c011 = hash3D(xi, yi + 1, zi + 1, seed);
  const c111 = hash3D(xi + 1, yi + 1, zi + 1, seed);

  const x00 = lerp(c000, c100, xf);
  const x10 = lerp(c010, c110, xf);
  const x01 = lerp(c001, c101, xf);
  const x11 = lerp(c011, c111, xf);
  const y0 = lerp(x00, x10, yf);
  const y1 = lerp(x01, x11, yf);
  return lerp(y0, y1, zf);
}

export function getBiome(x: number, z: number, seedNum: number, terrain: TerrainType): BiomeType {
  if (terrain === 'flat') return 'plains';
  if (terrain === 'desert') return 'desert';
  if (terrain === 'arctic') return 'arctic';
  if (terrain === 'antarctic') return 'antarctic';
  if (terrain === 'mountain') return 'mountains';

  if (terrain === 'mixed') {
    // Rich multi-biome patches within ~65-140 block exploration radius, calm meadow/plains at spawn
    if (Math.hypot(x, z) < 26) return 'plains';
    const temp = fbm2D(x * 0.011 + 31.7, z * 0.011 - 14.3, seedNum + 23, 3);
    const moisture = fbm2D(x * 0.011 - 19.2, z * 0.011 + 41.1, seedNum + 67, 3);
    const ridge = fbm2D(x * 0.013 + 7.4, z * 0.013 + 12.9, seedNum + 109, 3);
    const poleBias = fbm2D(x * 0.008 - 44.1, z * 0.008 + 9.5, seedNum + 193, 2);

    if (ridge > 0.64) return 'mountains';
    if (temp < 0.37) {
      return poleBias > 0.5 ? 'antarctic' : 'arctic';
    }
    if (temp > 0.61 && moisture < 0.52) return 'desert';
    if (moisture > 0.58) return 'forest';
    if (moisture > 0.45 && temp >= 0.44) return 'meadow';
    return 'plains';
  }

  // Classic 'normal' terrain with lush plains, forest, meadow, desert, and mountains
  const temp = fbm2D(x * 0.0085 + 17.3, z * 0.0085 - 9.1, seedNum + 19, 3);
  const moisture = fbm2D(x * 0.009 - 11.4, z * 0.009 + 23.7, seedNum + 53, 3);
  const hill = fbm2D(x * 0.012 + 4.2, z * 0.012 + 8.6, seedNum + 97, 3);

  if (hill > 0.68) return 'mountains';
  if (temp > 0.60 && moisture < 0.48) return 'desert';
  if (moisture > 0.55) return 'forest';
  if (moisture > 0.46) return 'meadow';
  return 'plains';
}

export function biomeToVillageStyle(biome: BiomeType): VillageStyle {
  if (biome === 'mountains') return 'mountain';
  return biome;
}

export function getSurfaceHeight(
  x: number,
  z: number,
  seedNum: number,
  terrain: TerrainType,
): number {
  if (terrain === 'flat') return FLAT_HEIGHT;

  const distFromOrigin = Math.hypot(x, z);
  const spawnFlatten = Math.min(1, Math.max(0, (distFromOrigin - 8) / 22));

  const baseNoise = fbm2D(x * 0.018, z * 0.018, seedNum, 4);
  const detailNoise = fbm2D(x * 0.045 - 12, z * 0.045 + 18, seedNum + 313, 2);
  const ridgeRaw = fbm2D(x * 0.011 + 50, z * 0.011 - 30, seedNum + 211, 3);
  const ridge = Math.pow(ridgeRaw, 2);
  const biome = getBiome(x, z, seedNum, terrain);

  let h = 12 + (baseNoise - 0.38) * 14;

  if (biome === 'desert') {
    // Wind-carved dunes + gentle desert plains + sandstone plateaus
    const dune = Math.sin(x * 0.065 + detailNoise * 4.5) * 0.5 + 0.5;
    h = 15.5 + (baseNoise - 0.38) * 10 + dune * 4.5 + (ridgeRaw > 0.66 ? (ridgeRaw - 0.66) * 26 : 0);
  } else if (biome === 'arctic') {
    // Snow plains, frozen coastal basins, icebergs, and ice mountains
    const sea = fbm2D(x * 0.014 - 22, z * 0.014 + 34, seedNum + 409, 3);
    if (sea < 0.41) {
      // Frozen ocean basin
      h = 9 + sea * 10;
    } else if (ridgeRaw > 0.65) {
      // Ice mountains
      h = 20 + (ridgeRaw - 0.65) * 48;
    } else {
      h = 15.5 + (baseNoise - 0.4) * 9;
    }
  } else if (biome === 'antarctic') {
    // Vast ice shelf plains, coastal sea ice, towering glacier ridges
    const glacier = fbm2D(x * 0.012 + 41, z * 0.012 - 17, seedNum + 503, 3);
    if (glacier < 0.36) {
      h = 9.5 + glacier * 9;
    } else if (glacier > 0.7) {
      h = 22 + (glacier - 0.7) * 52;
    } else {
      h = 16.5 + (baseNoise - 0.42) * 7;
    }
  } else if (biome === 'mountains') {
    // Dramatic alpine peaks, deep valleys, steep cliffs
    const alpineNoise = fbm2D(x * 0.016 - 9, z * 0.016 + 21, seedNum + 617, 4);
    const valleyNoise = fbm2D(x * 0.022 + 15, z * 0.022 - 15, seedNum + 733, 2);
    if (terrain === 'mountain') {
      const peakFactor = Math.max(0, alpineNoise - 0.34);
      h = 15 + peakFactor * 66 + ridge * 18;
      if (valleyNoise < 0.32 && distFromOrigin > 16) {
        // Deep mountain lake valley
        h = 10 + valleyNoise * 10;
      }
    } else {
      h = 17 + ridge * 36 + (alpineNoise - 0.4) * 18;
    }
  } else if (biome === 'forest') {
    h += ridge * 9 + 2;
  } else if (biome === 'meadow') {
    h = 15.5 + (baseNoise - 0.4) * 6 + detailNoise * 2;
  } else {
    // plains
    h += (baseNoise - 0.4) * 5 + 2;
  }

  const spawnTarget =
    terrain === 'mountain' ? 24 : terrain === 'arctic' || terrain === 'antarctic' ? 17 : WATER_LEVEL + 2.6;
  const blended = lerp(spawnTarget, h, spawnFlatten);
  return Math.max(3, Math.min(WORLD_HEIGHT - 8, Math.round(blended)));
}

export function chunkIndex(lx: number, y: number, lz: number): number {
  return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
}

export function worldToChunk(coord: number): number {
  return Math.floor(coord / CHUNK_SIZE);
}

export function blockKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function parseBlockKey(key: string): [number, number, number] {
  const [x, y, z] = key.split(',').map(Number);
  return [x, y, z];
}

import * as THREE from 'three';
import { BlockId, ItemConst, type ItemId } from '../game/types';

export const TILE_SIZE = 16;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 10;

// Tile indices inside the 8x10 atlas
export const Tile = {
  GrassTop: 0,
  GrassSide: 1,
  Dirt: 2,
  Stone: 3,
  Cobble: 4,
  Sand: 5,
  SandstoneSide: 6,
  SandstoneTop: 7,

  OakLogSide: 8,
  OakLogTop: 9,
  OakPlanks: 10,
  OakLeaves: 11,
  BirchLogSide: 12,
  BirchLogTop: 13,
  BirchLeaves: 14,
  PineLogSide: 15,

  PineLeaves: 16,
  Water: 17,
  Lava: 18,
  Bedrock: 19,
  CoalOre: 20,
  IronOre: 21,
  GoldOre: 22,
  DiamondOre: 23,

  Glass: 24,
  Brick: 25,
  StoneBrick: 26,
  CraftingTop: 27,
  CraftingSide: 28,
  FurnaceSide: 29,
  FurnaceFront: 30,
  ChestFront: 31,

  ChestSide: 32,
  BedTop: 33,
  BedSide: 34,
  Torch: 35,
  CactusSide: 36,
  CactusTop: 37,
  Snow: 38,
  Gravel: 39,

  Clay: 40,
  Obsidian: 41,
  Bookshelf: 42,
  TNTSide: 43,
  TNTTop: 44,
  WoolWhite: 45,
  WoolRed: 46,
  WoolBlue: 47,

  WoolYellow: 48,
  WoolGreen: 49,
  FlowerRed: 50,
  FlowerYellow: 51,
  TallGrass: 52,
  Glowstone: 53,
  MossyCobble: 54,
  CrackOverlay: 55,

  Ice: 56,
  PackedIce: 57,
  IceBrick: 58,
  SnowPineLeaves: 59,
  DeadBush: 60,
  WheatCrop: 61,
  EmeraldOre: 62,
  PathTop: 63,

  PathSide: 64,
  MetalPanel: 65,
  Lantern: 66,
  WoodFence: 67,
  CutSandstone: 68,
} as const;

type FaceSet = { top: number; bottom: number; side: number; front?: number };

export function getBlockFaceTiles(blockId: BlockId): FaceSet {
  switch (blockId) {
    case BlockId.Grass:
      return { top: Tile.GrassTop, bottom: Tile.Dirt, side: Tile.GrassSide };
    case BlockId.Dirt:
      return { top: Tile.Dirt, bottom: Tile.Dirt, side: Tile.Dirt };
    case BlockId.Stone:
      return { top: Tile.Stone, bottom: Tile.Stone, side: Tile.Stone };
    case BlockId.Cobblestone:
      return { top: Tile.Cobble, bottom: Tile.Cobble, side: Tile.Cobble };
    case BlockId.MossyCobble:
      return { top: Tile.MossyCobble, bottom: Tile.MossyCobble, side: Tile.MossyCobble };
    case BlockId.Sand:
      return { top: Tile.Sand, bottom: Tile.Sand, side: Tile.Sand };
    case BlockId.Sandstone:
      return { top: Tile.SandstoneTop, bottom: Tile.SandstoneTop, side: Tile.SandstoneSide };
    case BlockId.OakLog:
      return { top: Tile.OakLogTop, bottom: Tile.OakLogTop, side: Tile.OakLogSide };
    case BlockId.OakPlanks:
      return { top: Tile.OakPlanks, bottom: Tile.OakPlanks, side: Tile.OakPlanks };
    case BlockId.OakLeaves:
      return { top: Tile.OakLeaves, bottom: Tile.OakLeaves, side: Tile.OakLeaves };
    case BlockId.BirchLog:
      return { top: Tile.BirchLogTop, bottom: Tile.BirchLogTop, side: Tile.BirchLogSide };
    case BlockId.BirchLeaves:
      return { top: Tile.BirchLeaves, bottom: Tile.BirchLeaves, side: Tile.BirchLeaves };
    case BlockId.PineLog:
      return { top: Tile.OakLogTop, bottom: Tile.OakLogTop, side: Tile.PineLogSide };
    case BlockId.PineLeaves:
      return { top: Tile.PineLeaves, bottom: Tile.PineLeaves, side: Tile.PineLeaves };
    case BlockId.Water:
      return { top: Tile.Water, bottom: Tile.Water, side: Tile.Water };
    case BlockId.Lava:
      return { top: Tile.Lava, bottom: Tile.Lava, side: Tile.Lava };
    case BlockId.Bedrock:
      return { top: Tile.Bedrock, bottom: Tile.Bedrock, side: Tile.Bedrock };
    case BlockId.CoalOre:
      return { top: Tile.CoalOre, bottom: Tile.CoalOre, side: Tile.CoalOre };
    case BlockId.IronOre:
      return { top: Tile.IronOre, bottom: Tile.IronOre, side: Tile.IronOre };
    case BlockId.GoldOre:
      return { top: Tile.GoldOre, bottom: Tile.GoldOre, side: Tile.GoldOre };
    case BlockId.DiamondOre:
      return { top: Tile.DiamondOre, bottom: Tile.DiamondOre, side: Tile.DiamondOre };
    case BlockId.Glass:
      return { top: Tile.Glass, bottom: Tile.Glass, side: Tile.Glass };
    case BlockId.Brick:
      return { top: Tile.Brick, bottom: Tile.Brick, side: Tile.Brick };
    case BlockId.StoneBrick:
      return { top: Tile.StoneBrick, bottom: Tile.StoneBrick, side: Tile.StoneBrick };
    case BlockId.CraftingTable:
      return { top: Tile.CraftingTop, bottom: Tile.OakPlanks, side: Tile.CraftingSide };
    case BlockId.Furnace:
      return { top: Tile.Stone, bottom: Tile.Stone, side: Tile.FurnaceSide, front: Tile.FurnaceFront };
    case BlockId.Chest:
      return { top: Tile.ChestSide, bottom: Tile.ChestSide, side: Tile.ChestSide, front: Tile.ChestFront };
    case BlockId.Bed:
      return { top: Tile.BedTop, bottom: Tile.OakPlanks, side: Tile.BedSide };
    case BlockId.Torch:
      return { top: Tile.Torch, bottom: Tile.Torch, side: Tile.Torch };
    case BlockId.Cactus:
      return { top: Tile.CactusTop, bottom: Tile.CactusTop, side: Tile.CactusSide };
    case BlockId.Snow:
      return { top: Tile.Snow, bottom: Tile.Snow, side: Tile.Snow };
    case BlockId.Gravel:
      return { top: Tile.Gravel, bottom: Tile.Gravel, side: Tile.Gravel };
    case BlockId.Clay:
      return { top: Tile.Clay, bottom: Tile.Clay, side: Tile.Clay };
    case BlockId.Obsidian:
      return { top: Tile.Obsidian, bottom: Tile.Obsidian, side: Tile.Obsidian };
    case BlockId.Bookshelf:
      return { top: Tile.OakPlanks, bottom: Tile.OakPlanks, side: Tile.Bookshelf };
    case BlockId.TNT:
      return { top: Tile.TNTTop, bottom: Tile.TNTTop, side: Tile.TNTSide };
    case BlockId.WoolWhite:
      return { top: Tile.WoolWhite, bottom: Tile.WoolWhite, side: Tile.WoolWhite };
    case BlockId.WoolRed:
      return { top: Tile.WoolRed, bottom: Tile.WoolRed, side: Tile.WoolRed };
    case BlockId.WoolBlue:
      return { top: Tile.WoolBlue, bottom: Tile.WoolBlue, side: Tile.WoolBlue };
    case BlockId.WoolYellow:
      return { top: Tile.WoolYellow, bottom: Tile.WoolYellow, side: Tile.WoolYellow };
    case BlockId.WoolGreen:
      return { top: Tile.WoolGreen, bottom: Tile.WoolGreen, side: Tile.WoolGreen };
    case BlockId.FlowerRed:
      return { top: Tile.FlowerRed, bottom: Tile.FlowerRed, side: Tile.FlowerRed };
    case BlockId.FlowerYellow:
      return { top: Tile.FlowerYellow, bottom: Tile.FlowerYellow, side: Tile.FlowerYellow };
    case BlockId.TallGrass:
      return { top: Tile.TallGrass, bottom: Tile.TallGrass, side: Tile.TallGrass };
    case BlockId.Glowstone:
      return { top: Tile.Glowstone, bottom: Tile.Glowstone, side: Tile.Glowstone };
    case BlockId.Ice:
      return { top: Tile.Ice, bottom: Tile.Ice, side: Tile.Ice };
    case BlockId.PackedIce:
      return { top: Tile.PackedIce, bottom: Tile.PackedIce, side: Tile.PackedIce };
    case BlockId.IceBrick:
      return { top: Tile.IceBrick, bottom: Tile.IceBrick, side: Tile.IceBrick };
    case BlockId.SnowPineLeaves:
      return { top: Tile.Snow, bottom: Tile.PineLeaves, side: Tile.SnowPineLeaves };
    case BlockId.DeadBush:
      return { top: Tile.DeadBush, bottom: Tile.DeadBush, side: Tile.DeadBush };
    case BlockId.WheatCrop:
      return { top: Tile.WheatCrop, bottom: Tile.WheatCrop, side: Tile.WheatCrop };
    case BlockId.EmeraldOre:
      return { top: Tile.EmeraldOre, bottom: Tile.EmeraldOre, side: Tile.EmeraldOre };
    case BlockId.PathBlock:
      return { top: Tile.PathTop, bottom: Tile.Dirt, side: Tile.PathSide };
    case BlockId.MetalPanel:
      return { top: Tile.MetalPanel, bottom: Tile.MetalPanel, side: Tile.MetalPanel };
    case BlockId.Lantern:
      return { top: Tile.Lantern, bottom: Tile.Lantern, side: Tile.Lantern };
    case BlockId.WoodFence:
      return { top: Tile.WoodFence, bottom: Tile.WoodFence, side: Tile.WoodFence };
    case BlockId.CutSandstone:
      return { top: Tile.SandstoneTop, bottom: Tile.SandstoneTop, side: Tile.CutSandstone };
    default:
      return { top: Tile.Stone, bottom: Tile.Stone, side: Tile.Stone };
  }
}

// Deterministic pixel PRNG per tile
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fillNoisyTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  palette: string[],
  seed: number,
  alpha = 1,
) {
  const rng = makeRng(seed);
  ctx.globalAlpha = alpha;
  for (let py = 0; py < TILE_SIZE; py++) {
    for (let px = 0; px < TILE_SIZE; px++) {
      ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
      ctx.fillRect(ox + px, oy + py, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

function drawTile(ctx: CanvasRenderingContext2D, idx: number) {
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  const ox = col * TILE_SIZE;
  const oy = row * TILE_SIZE;
  const rng = makeRng(idx * 97 + 13);

  ctx.clearRect(ox, oy, TILE_SIZE, TILE_SIZE);

  switch (idx) {
    case Tile.GrassTop:
      fillNoisyTile(ctx, ox, oy, ['#4f8f30', '#46822a', '#599c38', '#3f7825'], 1);
      break;
    case Tile.Dirt:
      fillNoisyTile(ctx, ox, oy, ['#805636', '#704a2e', '#8f6240', '#654226'], 2);
      break;
    case Tile.GrassSide:
      fillNoisyTile(ctx, ox, oy, ['#805636', '#704a2e', '#8f6240', '#654226'], 2);
      for (let x = 0; x < 16; x++) {
        const drop = 3 + Math.floor(rng() * 3);
        for (let y = 0; y < drop; y++) {
          ctx.fillStyle = y === drop - 1 ? '#3f7825' : rng() > 0.4 ? '#529434' : '#46822a';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
      break;
    case Tile.Stone:
      fillNoisyTile(ctx, ox, oy, ['#82868c', '#797d83', '#8c9096', '#72757b'], 3);
      break;
    case Tile.Cobble:
      fillNoisyTile(ctx, ox, oy, ['#787b80', '#63666b', '#8d9096', '#56595e'], 4);
      ctx.fillStyle = '#4e5055';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(ox, oy + i * 4, 16, 1);
        ctx.fillRect(ox + ((i * 5 + 3) % 15), oy + i * 4, 1, 4);
      }
      break;
    case Tile.MossyCobble:
      fillNoisyTile(ctx, ox, oy, ['#787b80', '#63666b', '#507d3f', '#608c48', '#86898e'], 54);
      break;
    case Tile.Sand:
      fillNoisyTile(ctx, ox, oy, ['#e3d49c', '#dac88e', '#ebdeaa', '#cfbd83'], 5);
      break;
    case Tile.SandstoneSide:
      fillNoisyTile(ctx, ox, oy, ['#dbc990', '#d1bd83', '#e2d29c'], 6);
      ctx.fillStyle = '#c4ae72';
      ctx.fillRect(ox, oy + 4, 16, 1);
      ctx.fillRect(ox, oy + 11, 16, 1);
      break;
    case Tile.SandstoneTop:
      fillNoisyTile(ctx, ox, oy, ['#e1d19a', '#d7c58c', '#ebdcb0'], 7);
      ctx.strokeStyle = '#c4b179';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
      break;
    case Tile.OakLogSide:
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          ctx.fillStyle = x % 4 === 0 ? '#5c3f26' : rng() > 0.5 ? '#755336' : '#69482e';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
      break;
    case Tile.OakLogTop:
    case Tile.BirchLogTop:
      ctx.fillStyle = idx === Tile.OakLogTop ? '#6c4d31' : '#dcd4c4';
      ctx.fillRect(ox, oy, 16, 16);
      ctx.fillStyle = idx === Tile.OakLogTop ? '#be9866' : '#c8b08a';
      ctx.fillRect(ox + 2, oy + 2, 12, 12);
      ctx.fillStyle = idx === Tile.OakLogTop ? '#9e774a' : '#ad936c';
      ctx.fillRect(ox + 4, oy + 4, 8, 8);
      ctx.fillStyle = idx === Tile.OakLogTop ? '#be9866' : '#c8b08a';
      ctx.fillRect(ox + 6, oy + 6, 4, 4);
      break;
    case Tile.OakPlanks:
      fillNoisyTile(ctx, ox, oy, ['#b9905a', '#ae8550', '#c49b65', '#a67d49'], 10);
      ctx.fillStyle = '#7d5a34';
      for (const y of [0, 4, 8, 12]) ctx.fillRect(ox, oy + y, 16, 1);
      ctx.fillRect(ox + 7, oy, 1, 4);
      ctx.fillRect(ox + 13, oy + 4, 1, 4);
      ctx.fillRect(ox + 3, oy + 8, 1, 4);
      ctx.fillRect(ox + 10, oy + 12, 1, 4);
      break;
    case Tile.OakLeaves:
    case Tile.BirchLeaves:
    case Tile.PineLeaves: {
      const palette =
        idx === Tile.OakLeaves
          ? ['#3f8c2f', '#347826', '#4da138', '#2a631f']
          : idx === Tile.BirchLeaves
            ? ['#6da646', '#5c913a', '#7eb856', '#4f7f31']
            : ['#2b5c37', '#234c2d', '#356f42', '#1d4026'];
      for (let py = 0; py < 16; py++) {
        for (let px = 0; px < 16; px++) {
          if (rng() > 0.16) {
            ctx.fillStyle = palette[Math.floor(rng() * palette.length)];
            ctx.fillRect(ox + px, oy + py, 1, 1);
          }
        }
      }
      break;
    }
    case Tile.BirchLogSide:
      fillNoisyTile(ctx, ox, oy, ['#e8e3d6', '#dbd4c5', '#f0ece1'], 12);
      ctx.fillStyle = '#3f3d39';
      for (const [x, y, w] of [
        [2, 2, 4],
        [9, 5, 5],
        [1, 9, 5],
        [10, 12, 4],
        [5, 14, 3],
      ]) {
        ctx.fillRect(ox + x, oy + y, w, 1);
      }
      break;
    case Tile.PineLogSide:
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          ctx.fillStyle = x % 3 === 0 ? '#3a2719' : rng() > 0.5 ? '#4f3622' : '#46301e';
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
      break;
    case Tile.Water:
      fillNoisyTile(ctx, ox, oy, ['#2d74c7', '#357fd6', '#2567b5', '#428de0'], 17, 0.82);
      ctx.fillStyle = 'rgba(200,235,255,0.45)';
      ctx.fillRect(ox + 2, oy + 4, 5, 1);
      ctx.fillRect(ox + 9, oy + 11, 5, 1);
      break;
    case Tile.Lava:
      fillNoisyTile(ctx, ox, oy, ['#eb5a14', '#ff7b1c', '#d4420e', '#ffba2e'], 18);
      break;
    case Tile.Bedrock:
      fillNoisyTile(ctx, ox, oy, ['#262629', '#4a4a4f', '#38383c', '#18181b', '#5e5e63'], 19);
      break;
    case Tile.CoalOre:
    case Tile.IronOre:
    case Tile.GoldOre:
    case Tile.DiamondOre: {
      fillNoisyTile(ctx, ox, oy, ['#82868c', '#797d83', '#8c9096', '#72757b'], 3);
      const oreColor =
        idx === Tile.CoalOre
          ? '#202124'
          : idx === Tile.IronOre
            ? '#dab89b'
            : idx === Tile.GoldOre
              ? '#fad13c'
              : '#4beaf5';
      const hiColor =
        idx === Tile.CoalOre
          ? '#3b3d42'
          : idx === Tile.IronOre
            ? '#f0d8c0'
            : idx === Tile.GoldOre
              ? '#fff1a8'
              : '#c4fdff';
      const spots = [
        [2, 3],
        [3, 3],
        [3, 4],
        [9, 2],
        [10, 2],
        [11, 3],
        [5, 8],
        [6, 9],
        [11, 10],
        [12, 10],
        [12, 11],
        [3, 12],
        [4, 13],
      ];
      for (const [sx, sy] of spots) {
        ctx.fillStyle = (sx + sy) % 3 === 0 ? hiColor : oreColor;
        ctx.fillRect(ox + sx, oy + sy, 2, 2);
      }
      break;
    }
    case Tile.Glass:
      ctx.fillStyle = 'rgba(180,228,248,0.22)';
      ctx.fillRect(ox, oy, 16, 16);
      ctx.fillStyle = '#c8ecf9';
      ctx.fillRect(ox, oy, 16, 1);
      ctx.fillRect(ox, oy + 15, 16, 1);
      ctx.fillRect(ox, oy, 1, 16);
      ctx.fillRect(ox + 15, oy, 1, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(ox + 3, oy + 3, 2, 1);
      ctx.fillRect(ox + 2, oy + 4, 1, 2);
      ctx.fillRect(ox + 10, oy + 11, 2, 1);
      ctx.fillRect(ox + 11, oy + 10, 1, 2);
      break;
    case Tile.Brick:
      fillNoisyTile(ctx, ox, oy, ['#b05343', '#9e4637', '#bc5d4c', '#944032'], 25);
      ctx.fillStyle = '#cbc6be';
      for (const y of [0, 4, 8, 12]) ctx.fillRect(ox, oy + y, 16, 1);
      for (let rowIdx = 0; rowIdx < 4; rowIdx++) {
        const offset = rowIdx % 2 === 0 ? 0 : 4;
        for (let x = offset; x < 16; x += 8) {
          ctx.fillRect(ox + x, oy + rowIdx * 4, 1, 4);
        }
      }
      break;
    case Tile.StoneBrick:
      fillNoisyTile(ctx, ox, oy, ['#8c9096', '#80848a', '#969aa0'], 26);
      ctx.fillStyle = '#5c6066';
      ctx.fillRect(ox, oy + 7, 16, 1);
      ctx.fillRect(ox, oy + 15, 16, 1);
      ctx.fillRect(ox + 7, oy, 1, 8);
      ctx.fillRect(ox + 15, oy + 8, 1, 8);
      break;
    case Tile.CraftingTop:
      fillNoisyTile(ctx, ox, oy, ['#b08350', '#9f7342', '#bd905b'], 27);
      ctx.fillStyle = '#5e4024';
      ctx.fillRect(ox + 1, oy + 1, 14, 1);
      ctx.fillRect(ox + 1, oy + 14, 14, 1);
      ctx.fillRect(ox + 1, oy + 1, 1, 14);
      ctx.fillRect(ox + 14, oy + 1, 1, 14);
      ctx.fillRect(ox + 5, oy + 1, 1, 14);
      ctx.fillRect(ox + 10, oy + 1, 1, 14);
      ctx.fillRect(ox + 1, oy + 5, 14, 1);
      ctx.fillRect(ox + 1, oy + 10, 14, 1);
      break;
    case Tile.CraftingSide:
      fillNoisyTile(ctx, ox, oy, ['#a37544', '#94673a', '#b3834f'], 28);
      ctx.fillStyle = '#5e4024';
      ctx.fillRect(ox, oy, 16, 2);
      ctx.fillRect(ox + 3, oy + 5, 3, 6);
      ctx.fillRect(ox + 10, oy + 5, 3, 7);
      ctx.fillStyle = '#8b939c';
      ctx.fillRect(ox + 3, oy + 5, 3, 2);
      ctx.fillRect(ox + 10, oy + 5, 3, 2);
      break;
    case Tile.FurnaceSide:
      fillNoisyTile(ctx, ox, oy, ['#787c82', '#6c7076', '#85898f'], 29);
      ctx.fillStyle = '#4f5257';
      ctx.fillRect(ox, oy, 16, 1);
      ctx.fillRect(ox, oy + 15, 16, 1);
      break;
    case Tile.FurnaceFront:
      fillNoisyTile(ctx, ox, oy, ['#787c82', '#6c7076', '#85898f'], 30);
      ctx.fillStyle = '#252629';
      ctx.fillRect(ox + 4, oy + 3, 8, 4);
      ctx.fillRect(ox + 4, oy + 9, 8, 5);
      ctx.fillStyle = '#ff9824';
      ctx.fillRect(ox + 6, oy + 11, 4, 2);
      break;
    case Tile.ChestSide:
      fillNoisyTile(ctx, ox, oy, ['#b07a3c', '#9e6c33', '#bf8847'], 32);
      ctx.fillStyle = '#382a1a';
      ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
      ctx.fillRect(ox, oy + 5, 16, 1);
      break;
    case Tile.ChestFront:
      fillNoisyTile(ctx, ox, oy, ['#b07a3c', '#9e6c33', '#bf8847'], 31);
      ctx.fillStyle = '#382a1a';
      ctx.fillRect(ox, oy + 5, 16, 1);
      ctx.fillStyle = '#dce0e6';
      ctx.fillRect(ox + 6, oy + 4, 4, 4);
      ctx.fillStyle = '#6c7075';
      ctx.fillRect(ox + 7, oy + 6, 2, 1);
      break;
    case Tile.BedTop:
      ctx.fillStyle = '#f0ece1';
      ctx.fillRect(ox, oy, 16, 6);
      ctx.fillStyle = '#dfd8c8';
      ctx.fillRect(ox, oy + 5, 16, 1);
      ctx.fillStyle = '#c93832';
      ctx.fillRect(ox, oy + 6, 16, 10);
      ctx.fillStyle = '#b02c26';
      ctx.fillRect(ox, oy + 12, 16, 4);
      break;
    case Tile.BedSide:
      ctx.fillStyle = '#a37544';
      ctx.fillRect(ox, oy + 9, 16, 7);
      ctx.fillStyle = '#c93832';
      ctx.fillRect(ox, oy + 3, 16, 6);
      ctx.fillStyle = '#f0ece1';
      ctx.fillRect(ox, oy + 3, 6, 3);
      break;
    case Tile.Torch:
      ctx.fillStyle = '#7a5233';
      ctx.fillRect(ox + 7, oy + 6, 2, 10);
      ctx.fillStyle = '#a3713c';
      ctx.fillRect(ox + 7, oy + 7, 1, 8);
      ctx.fillStyle = '#ff981a';
      ctx.fillRect(ox + 6, oy + 3, 4, 4);
      ctx.fillStyle = '#ffe14f';
      ctx.fillRect(ox + 7, oy + 2, 2, 3);
      break;
    case Tile.CactusSide:
      fillNoisyTile(ctx, ox, oy, ['#4d8c37', '#437c2f', '#5a9c41'], 36);
      ctx.fillStyle = '#2d571e';
      for (const x of [0, 7, 15]) ctx.fillRect(ox + x, oy, 1, 16);
      ctx.fillStyle = '#dce0b8';
      ctx.fillRect(ox + 3, oy + 4, 1, 1);
      ctx.fillRect(ox + 12, oy + 10, 1, 1);
      break;
    case Tile.CactusTop:
      fillNoisyTile(ctx, ox, oy, ['#55943c', '#4a8533', '#60a344'], 37);
      ctx.fillStyle = '#336123';
      ctx.fillRect(ox + 6, oy + 6, 4, 4);
      break;
    case Tile.Snow:
      fillNoisyTile(ctx, ox, oy, ['#f4f8fc', '#e9f0f7', '#ffffff', '#dde7f0'], 38);
      break;
    case Tile.Gravel:
      fillNoisyTile(ctx, ox, oy, ['#918b85', '#7e7872', '#a6a09a', '#6b6661'], 39);
      break;
    case Tile.Clay:
      fillNoisyTile(ctx, ox, oy, ['#9ba6b5', '#8e99a8', '#a8b3c2'], 40);
      break;
    case Tile.Obsidian:
      fillNoisyTile(ctx, ox, oy, ['#1f172b', '#2b1e3d', '#140f1c', '#3c2a54'], 41);
      break;
    case Tile.Bookshelf:
      fillNoisyTile(ctx, ox, oy, ['#a87d4c', '#996e3f'], 42);
      ctx.fillStyle = '#2a221b';
      ctx.fillRect(ox, oy + 2, 16, 5);
      ctx.fillRect(ox, oy + 9, 16, 5);
      {
        const books = ['#b83b3b', '#3b6db8', '#3c8c4a', '#cfa438', '#7e4ea3', '#d46c35'];
        for (let bx = 0; bx < 16; bx += 2) {
          ctx.fillStyle = books[(bx + 1) % books.length];
          ctx.fillRect(ox + bx, oy + 2 + (bx % 3 === 0 ? 1 : 0), 2, 4);
          ctx.fillStyle = books[(bx + 4) % books.length];
          ctx.fillRect(ox + bx, oy + 9 + (bx % 4 === 0 ? 1 : 0), 2, 4);
        }
      }
      break;
    case Tile.TNTSide:
      ctx.fillStyle = '#d4372c';
      ctx.fillRect(ox, oy, 16, 16);
      ctx.fillStyle = '#b5281f';
      for (let x = 0; x < 16; x += 2) ctx.fillRect(ox + x, oy, 1, 16);
      ctx.fillStyle = '#f2efe6';
      ctx.fillRect(ox, oy + 5, 16, 6);
      ctx.fillStyle = '#1f1f1f';
      // Tiny pixel TNT lettering
      ctx.fillRect(ox + 2, oy + 6, 3, 1);
      ctx.fillRect(ox + 3, oy + 7, 1, 3);
      ctx.fillRect(ox + 6, oy + 6, 1, 4);
      ctx.fillRect(ox + 7, oy + 7, 1, 1);
      ctx.fillRect(ox + 8, oy + 8, 1, 1);
      ctx.fillRect(ox + 9, oy + 6, 1, 4);
      ctx.fillRect(ox + 11, oy + 6, 3, 1);
      ctx.fillRect(ox + 12, oy + 7, 1, 3);
      break;
    case Tile.TNTTop:
      ctx.fillStyle = '#d4372c';
      ctx.fillRect(ox, oy, 16, 16);
      ctx.fillStyle = '#b5281f';
      ctx.fillRect(ox + 2, oy + 2, 12, 12);
      ctx.fillStyle = '#333333';
      ctx.fillRect(ox + 7, oy + 7, 2, 2);
      break;
    case Tile.WoolWhite:
      fillNoisyTile(ctx, ox, oy, ['#f0efe9', '#e6e4dd', '#f7f6f2'], 45);
      break;
    case Tile.WoolRed:
      fillNoisyTile(ctx, ox, oy, ['#c93b32', '#b8322a', '#d6483e'], 46);
      break;
    case Tile.WoolBlue:
      fillNoisyTile(ctx, ox, oy, ['#315cb8', '#294fa3', '#3b68c9'], 47);
      break;
    case Tile.WoolYellow:
      fillNoisyTile(ctx, ox, oy, ['#e8c42c', '#dbb723', '#f2d03d'], 48);
      break;
    case Tile.WoolGreen:
      fillNoisyTile(ctx, ox, oy, ['#518f2b', '#467e24', '#5ca132'], 49);
      break;
    case Tile.FlowerRed:
      ctx.fillStyle = '#3e852c';
      ctx.fillRect(ox + 7, oy + 8, 2, 8);
      ctx.fillRect(ox + 5, oy + 11, 2, 2);
      ctx.fillRect(ox + 9, oy + 12, 2, 2);
      ctx.fillStyle = '#d9322c';
      ctx.fillRect(ox + 5, oy + 4, 6, 4);
      ctx.fillStyle = '#f25750';
      ctx.fillRect(ox + 6, oy + 3, 4, 2);
      ctx.fillStyle = '#2e2222';
      ctx.fillRect(ox + 7, oy + 5, 2, 2);
      break;
    case Tile.FlowerYellow:
      ctx.fillStyle = '#3e852c';
      ctx.fillRect(ox + 7, oy + 8, 2, 8);
      ctx.fillRect(ox + 9, oy + 11, 2, 2);
      ctx.fillStyle = '#f2ca30';
      ctx.fillRect(ox + 5, oy + 4, 6, 4);
      ctx.fillStyle = '#ffe666';
      ctx.fillRect(ox + 6, oy + 3, 4, 2);
      break;
    case Tile.TallGrass:
      ctx.fillStyle = '#4f9634';
      for (const [x, h] of [
        [2, 6],
        [4, 9],
        [6, 7],
        [8, 11],
        [10, 8],
        [12, 10],
        [14, 6],
      ]) {
        ctx.fillStyle = x % 4 === 0 ? '#65b044' : '#4a8e30';
        ctx.fillRect(ox + x, oy + 16 - h, 1, h);
      }
      break;
    case Tile.Glowstone:
      fillNoisyTile(ctx, ox, oy, ['#f5cb5c', '#e6b143', '#ffe994', '#c98e32'], 53);
      break;
    case Tile.CrackOverlay:
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox + 8, oy + 2);
      ctx.lineTo(ox + 7, oy + 7);
      ctx.lineTo(ox + 3, oy + 11);
      ctx.moveTo(ox + 7, oy + 7);
      ctx.lineTo(ox + 12, oy + 10);
      ctx.moveTo(ox + 8, oy + 7);
      ctx.lineTo(ox + 11, oy + 4);
      ctx.stroke();
      break;
    case Tile.Ice:
      fillNoisyTile(ctx, ox, oy, ['#9ad7fc', '#87caf7', '#b3e3ff', '#7ec0f0'], 56, 0.85);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(ox + 2, oy + 3, 5, 1);
      ctx.fillRect(ox + 4, oy + 4, 2, 1);
      ctx.fillRect(ox + 10, oy + 10, 4, 1);
      break;
    case Tile.PackedIce:
      fillNoisyTile(ctx, ox, oy, ['#78b8ec', '#69aadf', '#89c7f5', '#5f9ed4'], 57);
      ctx.fillStyle = '#a8dcff';
      ctx.fillRect(ox + 2, oy + 2, 4, 1);
      ctx.fillRect(ox + 9, oy + 11, 5, 1);
      break;
    case Tile.IceBrick:
      fillNoisyTile(ctx, ox, oy, ['#9fd1f5', '#8fc4eb', '#b0dcfb'], 58);
      ctx.fillStyle = '#6ba3cf';
      ctx.fillRect(ox, oy + 7, 16, 1);
      ctx.fillRect(ox, oy + 15, 16, 1);
      ctx.fillRect(ox + 7, oy, 1, 8);
      ctx.fillRect(ox + 15, oy + 8, 1, 8);
      break;
    case Tile.SnowPineLeaves:
      for (let py = 0; py < 16; py++) {
        for (let px = 0; px < 16; px++) {
          if (py < 6) {
            ctx.fillStyle = rng() > 0.3 ? '#f0f6fc' : '#dbe8f4';
            ctx.fillRect(ox + px, oy + py, 1, 1);
          } else if (rng() > 0.14) {
            ctx.fillStyle = py < 8 && rng() > 0.5 ? '#e4eff8' : rng() > 0.5 ? '#2b5c37' : '#214a2b';
            ctx.fillRect(ox + px, oy + py, 1, 1);
          }
        }
      }
      break;
    case Tile.DeadBush:
      ctx.fillStyle = '#755331';
      ctx.fillRect(ox + 7, oy + 9, 2, 7);
      ctx.fillStyle = '#946d43';
      ctx.fillRect(ox + 4, oy + 6, 3, 2);
      ctx.fillRect(ox + 3, oy + 4, 2, 3);
      ctx.fillRect(ox + 9, oy + 5, 3, 2);
      ctx.fillRect(ox + 11, oy + 3, 2, 3);
      ctx.fillRect(ox + 6, oy + 4, 2, 5);
      break;
    case Tile.WheatCrop:
      for (const sx of [3, 6, 9, 12]) {
        ctx.fillStyle = '#5c9134';
        ctx.fillRect(ox + sx, oy + 8, 2, 8);
        ctx.fillStyle = '#dec049';
        ctx.fillRect(ox + sx, oy + 3, 2, 6);
        ctx.fillStyle = '#f5dc6e';
        ctx.fillRect(ox + sx, oy + 2, 1, 3);
      }
      break;
    case Tile.EmeraldOre: {
      fillNoisyTile(ctx, ox, oy, ['#82868c', '#797d83', '#8c9096', '#72757b'], 3);
      const emSpots = [
        [3, 3],
        [10, 2],
        [5, 8],
        [11, 9],
        [3, 12],
        [9, 13],
      ];
      for (const [sx, sy] of emSpots) {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(ox + sx, oy + sy, 2, 2);
        ctx.fillStyle = '#86efac';
        ctx.fillRect(ox + sx, oy + sy, 1, 1);
      }
      break;
    }
    case Tile.PathTop:
      fillNoisyTile(ctx, ox, oy, ['#c29c63', '#b38c52', '#ceb078', '#a37c46'], 63);
      break;
    case Tile.PathSide:
      fillNoisyTile(ctx, ox, oy, ['#805636', '#704a2e', '#8f6240'], 2);
      ctx.fillStyle = '#c29c63';
      ctx.fillRect(ox, oy, 16, 3);
      ctx.fillStyle = '#a37c46';
      ctx.fillRect(ox, oy + 3, 16, 1);
      break;
    case Tile.MetalPanel:
      fillNoisyTile(ctx, ox, oy, ['#d5dde6', '#c6d0db', '#dfe6ee'], 65);
      ctx.fillStyle = '#536273';
      ctx.strokeRect(ox + 0.5, oy + 0.5, 15, 15);
      ctx.fillStyle = '#ea7828';
      ctx.fillRect(ox + 1, oy + 12, 14, 2);
      ctx.fillStyle = '#8b99a8';
      ctx.fillRect(ox + 2, oy + 2, 2, 2);
      ctx.fillRect(ox + 12, oy + 2, 2, 2);
      break;
    case Tile.Lantern:
      ctx.fillStyle = '#2e3540';
      ctx.fillRect(ox + 2, oy + 2, 12, 12);
      ctx.fillStyle = '#ffcb47';
      ctx.fillRect(ox + 4, oy + 4, 8, 8);
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(ox + 5, oy + 5, 6, 6);
      ctx.fillStyle = '#2e3540';
      ctx.fillRect(ox + 7, oy + 4, 2, 8);
      ctx.fillRect(ox + 4, oy + 7, 8, 2);
      break;
    case Tile.WoodFence:
      fillNoisyTile(ctx, ox, oy, ['#b48a54', '#9e7644', '#c29860'], 67);
      ctx.fillStyle = '#6f4e2a';
      ctx.fillRect(ox, oy + 4, 16, 2);
      ctx.fillRect(ox, oy + 11, 16, 2);
      ctx.fillRect(ox + 5, oy, 6, 16);
      ctx.fillStyle = '#c49b65';
      ctx.fillRect(ox + 6, oy + 1, 4, 14);
      break;
    case Tile.CutSandstone:
      fillNoisyTile(ctx, ox, oy, ['#e5d59c', '#dac68b', '#efe1ae'], 68);
      ctx.fillStyle = '#bfa86c';
      ctx.strokeRect(ox + 1.5, oy + 1.5, 13, 13);
      ctx.fillRect(ox + 5, oy + 5, 6, 6);
      ctx.fillStyle = '#f3e7bd';
      ctx.fillRect(ox + 6, oy + 6, 4, 4);
      break;
  }
}

export interface AtlasBundle {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  opaqueMaterial: THREE.MeshLambertMaterial;
  cutoutMaterial: THREE.MeshLambertMaterial;
  waterMaterial: THREE.MeshLambertMaterial;
  iceMaterial: THREE.MeshLambertMaterial;
  lavaMaterial: THREE.MeshBasicMaterial;
}

let cachedAtlasCanvas: HTMLCanvasElement | null = null;

export function getAtlasCanvas(): HTMLCanvasElement {
  if (cachedAtlasCanvas) return cachedAtlasCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_SIZE;
  canvas.height = ATLAS_ROWS * TILE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i <= Tile.CutSandstone; i++) {
    drawTile(ctx, i);
  }
  cachedAtlasCanvas = canvas;
  return canvas;
}

export function createVoxelMaterials(renderer: THREE.WebGLRenderer): AtlasBundle {
  const canvas = getAtlasCanvas();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;

  const opaqueMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
  });

  const cutoutMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });

  const waterMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const iceMaterial = new THREE.MeshLambertMaterial({
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: true,
  });

  const lavaMaterial = new THREE.MeshBasicMaterial({
    map: texture,
    vertexColors: false,
    side: THREE.DoubleSide,
  });

  return {
    canvas,
    texture,
    opaqueMaterial,
    cutoutMaterial,
    waterMaterial,
    iceMaterial,
    lavaMaterial,
  };
}

export function getTileUVBounds(tileIdx: number): [number, number, number, number] {
  const col = tileIdx % ATLAS_COLS;
  const row = Math.floor(tileIdx / ATLAS_COLS);
  const pad = 0.002;
  const u0 = col / ATLAS_COLS + pad;
  const u1 = (col + 1) / ATLAS_COLS - pad;
  // Flip Y because CanvasTexture origin is top-left while GL UV origin is bottom-left
  const v1 = 1 - row / ATLAS_ROWS - pad;
  const v0 = 1 - (row + 1) / ATLAS_ROWS + pad;
  return [u0, v0, u1, v1];
}

// Item icon data URL cache for crisp pixel art icons inside Hotbar, Inventory & Crafting UI
const iconUrlCache = new Map<number, string>();

function drawToolIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'pickaxe' | 'axe' | 'shovel' | 'sword',
  headColor: string,
  handleColor = '#7d5632',
) {
  // Handle diagonal
  ctx.fillStyle = handleColor;
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(3 + i, 12 - i, 2, 2);
  }
  ctx.fillStyle = headColor;
  if (kind === 'pickaxe') {
    ctx.fillRect(5, 2, 7, 2);
    ctx.fillRect(10, 3, 3, 2);
    ctx.fillRect(12, 5, 2, 5);
    ctx.fillRect(4, 3, 2, 2);
  } else if (kind === 'axe') {
    ctx.fillRect(8, 2, 5, 6);
    ctx.fillRect(7, 3, 2, 4);
    ctx.fillRect(12, 4, 2, 4);
  } else if (kind === 'shovel') {
    ctx.fillRect(10, 2, 4, 4);
    ctx.fillRect(9, 3, 2, 3);
  } else if (kind === 'sword') {
    ctx.fillStyle = handleColor;
    ctx.fillRect(2, 12, 3, 3);
    ctx.fillStyle = '#5c4024';
    ctx.fillRect(4, 9, 4, 1);
    ctx.fillRect(6, 9, 1, 4);
    ctx.fillStyle = headColor;
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(6 + i, 9 - i, 2, 2);
    }
    ctx.fillRect(12, 1, 3, 3);
  }
}

function drawArmorIcon(
  ctx: CanvasRenderingContext2D,
  slot: 'helmet' | 'chest' | 'legs' | 'boots',
  color: string,
) {
  ctx.fillStyle = color;
  if (slot === 'helmet') {
    ctx.fillRect(4, 3, 8, 3);
    ctx.fillRect(3, 5, 10, 5);
    ctx.clearRect(5, 8, 6, 3);
    ctx.fillStyle = color;
    ctx.fillRect(3, 9, 2, 3);
    ctx.fillRect(11, 9, 2, 3);
  } else if (slot === 'chest') {
    ctx.fillRect(3, 3, 10, 4);
    ctx.fillRect(1, 3, 3, 5);
    ctx.fillRect(12, 3, 3, 5);
    ctx.fillRect(4, 6, 8, 7);
    ctx.clearRect(6, 3, 4, 2);
  } else if (slot === 'legs') {
    ctx.fillRect(4, 2, 8, 4);
    ctx.fillRect(4, 6, 3, 8);
    ctx.fillRect(9, 6, 3, 8);
  } else {
    ctx.fillRect(3, 8, 4, 5);
    ctx.fillRect(2, 11, 5, 3);
    ctx.fillRect(9, 8, 4, 5);
    ctx.fillRect(9, 11, 5, 3);
  }
}

export function getItemIconUrl(itemId: ItemId): string {
  const cached = iconUrlCache.get(itemId);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (itemId > 0 && itemId < 100) {
    const atlas = getAtlasCanvas();
    const faces = getBlockFaceTiles(itemId as BlockId);
    const tileIdx = faces.front ?? faces.side;
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    ctx.drawImage(atlas, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE, 0, 0, 16, 16);
  } else {
    // Draw pixel-art non-block items
    switch (itemId) {
      case ItemConst.Stick:
        ctx.fillStyle = '#8c6239';
        for (let i = 0; i < 10; i++) ctx.fillRect(3 + i, 12 - i, 2, 2);
        break;
      case ItemConst.Coal:
        ctx.fillStyle = '#252629';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#43464c';
        ctx.fillRect(5, 5, 3, 3);
        break;
      case ItemConst.IronIngot:
        ctx.fillStyle = '#c9cdd4';
        ctx.fillRect(3, 6, 10, 5);
        ctx.fillStyle = '#edf0f5';
        ctx.fillRect(4, 5, 8, 2);
        break;
      case ItemConst.GoldIngot:
        ctx.fillStyle = '#d9a421';
        ctx.fillRect(3, 6, 10, 5);
        ctx.fillStyle = '#ffe169';
        ctx.fillRect(4, 5, 8, 2);
        break;
      case ItemConst.Diamond:
        ctx.fillStyle = '#2dc7d6';
        ctx.fillRect(5, 3, 6, 10);
        ctx.fillRect(3, 5, 10, 6);
        ctx.fillStyle = '#b3fbff';
        ctx.fillRect(5, 5, 3, 3);
        break;
      case ItemConst.Bone:
        ctx.fillStyle = '#ebe6d8';
        ctx.fillRect(4, 10, 8, 2);
        ctx.fillRect(3, 9, 2, 4);
        ctx.fillRect(11, 9, 2, 4);
        ctx.fillRect(6, 4, 2, 6);
        break;
      case ItemConst.Gunpowder:
        fillNoisyTile(ctx, 3, 4, ['#4f5154', '#6d7075', '#3a3b3d'], 107);
        break;
      case ItemConst.String:
        ctx.fillStyle = '#dce0e6';
        ctx.fillRect(4, 3, 2, 10);
        ctx.fillRect(6, 5, 4, 2);
        ctx.fillRect(10, 7, 2, 6);
        break;
      case ItemConst.Arrow:
        ctx.fillStyle = '#8c6239';
        for (let i = 0; i < 9; i++) ctx.fillRect(3 + i, 12 - i, 1, 2);
        ctx.fillStyle = '#dce0e6';
        ctx.fillRect(11, 2, 3, 3);
        ctx.fillStyle = '#f2f0eb';
        ctx.fillRect(2, 11, 3, 3);
        break;
      case ItemConst.Wheat:
        ctx.fillStyle = '#d6b042';
        ctx.fillRect(4, 6, 2, 8);
        ctx.fillRect(7, 4, 2, 10);
        ctx.fillRect(10, 6, 2, 8);
        ctx.fillStyle = '#f2d36b';
        ctx.fillRect(7, 2, 2, 4);
        break;
      case ItemConst.Apple:
        ctx.fillStyle = '#d9322c';
        ctx.fillRect(4, 5, 8, 8);
        ctx.fillRect(3, 6, 10, 6);
        ctx.fillStyle = '#735334';
        ctx.fillRect(7, 2, 2, 3);
        ctx.fillStyle = '#4da138';
        ctx.fillRect(9, 2, 3, 2);
        break;
      case ItemConst.Bread:
        ctx.fillStyle = '#c48337';
        ctx.fillRect(2, 7, 12, 5);
        ctx.fillRect(3, 6, 10, 6);
        ctx.fillStyle = '#dfa252';
        ctx.fillRect(4, 7, 8, 2);
        break;
      case ItemConst.RawPorkchop:
        ctx.fillStyle = '#e08984';
        ctx.fillRect(3, 5, 10, 6);
        ctx.fillStyle = '#f7d5d2';
        ctx.fillRect(5, 6, 6, 3);
        break;
      case ItemConst.CookedPorkchop:
        ctx.fillStyle = '#8c4b2b';
        ctx.fillRect(3, 5, 10, 6);
        ctx.fillStyle = '#b56e45';
        ctx.fillRect(5, 6, 6, 3);
        break;
      case ItemConst.RottenFlesh:
        ctx.fillStyle = '#68783e';
        ctx.fillRect(3, 5, 10, 6);
        ctx.fillStyle = '#8a483f';
        ctx.fillRect(6, 7, 4, 2);
        break;
      case ItemConst.Emerald:
        ctx.fillStyle = '#18a84a';
        ctx.fillRect(5, 2, 6, 12);
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#6ef29b';
        ctx.fillRect(5, 4, 3, 4);
        break;
      case ItemConst.Snowball:
        ctx.fillStyle = '#c8dff5';
        ctx.fillRect(4, 4, 8, 8);
        ctx.fillStyle = '#f5faff';
        ctx.fillRect(5, 3, 6, 8);
        ctx.fillRect(3, 5, 8, 6);
        break;
      case ItemConst.Fish:
        ctx.fillStyle = '#4c99bd';
        ctx.fillRect(3, 6, 9, 4);
        ctx.fillRect(5, 5, 5, 6);
        ctx.fillStyle = '#8cd3ed';
        ctx.fillRect(11, 5, 3, 2);
        ctx.fillRect(11, 9, 3, 2);
        ctx.fillStyle = '#1c2b33';
        ctx.fillRect(5, 7, 1, 1);
        break;

      // Tools
      case ItemConst.WoodPickaxe:
        drawToolIcon(ctx, 'pickaxe', '#b78e59');
        break;
      case ItemConst.StonePickaxe:
        drawToolIcon(ctx, 'pickaxe', '#989ca3');
        break;
      case ItemConst.IronPickaxe:
        drawToolIcon(ctx, 'pickaxe', '#e1e5eb');
        break;
      case ItemConst.DiamondPickaxe:
        drawToolIcon(ctx, 'pickaxe', '#47e4ed');
        break;
      case ItemConst.WoodAxe:
        drawToolIcon(ctx, 'axe', '#b78e59');
        break;
      case ItemConst.StoneAxe:
        drawToolIcon(ctx, 'axe', '#989ca3');
        break;
      case ItemConst.IronAxe:
        drawToolIcon(ctx, 'axe', '#e1e5eb');
        break;
      case ItemConst.DiamondAxe:
        drawToolIcon(ctx, 'axe', '#47e4ed');
        break;
      case ItemConst.WoodShovel:
        drawToolIcon(ctx, 'shovel', '#b78e59');
        break;
      case ItemConst.StoneShovel:
        drawToolIcon(ctx, 'shovel', '#989ca3');
        break;
      case ItemConst.IronShovel:
        drawToolIcon(ctx, 'shovel', '#e1e5eb');
        break;
      case ItemConst.DiamondShovel:
        drawToolIcon(ctx, 'shovel', '#47e4ed');
        break;
      case ItemConst.WoodSword:
        drawToolIcon(ctx, 'sword', '#b78e59');
        break;
      case ItemConst.StoneSword:
        drawToolIcon(ctx, 'sword', '#989ca3');
        break;
      case ItemConst.IronSword:
        drawToolIcon(ctx, 'sword', '#e1e5eb');
        break;
      case ItemConst.DiamondSword:
        drawToolIcon(ctx, 'sword', '#47e4ed');
        break;

      // Armor
      case ItemConst.IronHelmet:
        drawArmorIcon(ctx, 'helmet', '#d5dae3');
        break;
      case ItemConst.IronChestplate:
        drawArmorIcon(ctx, 'chest', '#d5dae3');
        break;
      case ItemConst.IronLeggings:
        drawArmorIcon(ctx, 'legs', '#d5dae3');
        break;
      case ItemConst.IronBoots:
        drawArmorIcon(ctx, 'boots', '#d5dae3');
        break;
      case ItemConst.DiamondHelmet:
        drawArmorIcon(ctx, 'helmet', '#47e4ed');
        break;
      case ItemConst.DiamondChestplate:
        drawArmorIcon(ctx, 'chest', '#47e4ed');
        break;
      case ItemConst.DiamondLeggings:
        drawArmorIcon(ctx, 'legs', '#47e4ed');
        break;
      case ItemConst.DiamondBoots:
        drawArmorIcon(ctx, 'boots', '#47e4ed');
        break;
    }
  }

  const url = c.toDataURL();
  iconUrlCache.set(itemId, url);
  return url;
}

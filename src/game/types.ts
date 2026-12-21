export type GameMode = 'creative' | 'survival';
export type TerrainType =
  | 'normal'
  | 'flat'
  | 'desert'
  | 'arctic'
  | 'antarctic'
  | 'mountain'
  | 'mixed';
export type Difficulty = 'peaceful' | 'easy' | 'normal' | 'hard';
export type ScreenState =
  | 'title'
  | 'playing'
  | 'paused'
  | 'inventory'
  | 'crafting'
  | 'trading'
  | 'dead';

export enum BlockId {
  Air = 0,
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  Cobblestone = 4,
  Sand = 5,
  Sandstone = 6,
  OakLog = 7,
  OakPlanks = 8,
  OakLeaves = 9,
  BirchLog = 10,
  BirchLeaves = 11,
  PineLog = 12,
  PineLeaves = 13,
  Water = 14,
  Lava = 15,
  Bedrock = 16,
  CoalOre = 17,
  IronOre = 18,
  GoldOre = 19,
  DiamondOre = 20,
  Glass = 21,
  Brick = 22,
  StoneBrick = 23,
  CraftingTable = 24,
  Furnace = 25,
  Chest = 26,
  Bed = 27,
  Torch = 28,
  Cactus = 29,
  Snow = 30,
  Gravel = 31,
  Clay = 32,
  Obsidian = 33,
  Bookshelf = 34,
  TNT = 35,
  WoolWhite = 36,
  WoolRed = 37,
  WoolBlue = 38,
  WoolYellow = 39,
  WoolGreen = 40,
  FlowerRed = 41,
  FlowerYellow = 42,
  TallGrass = 43,
  Glowstone = 44,
  MossyCobble = 45,
  Ice = 46,
  PackedIce = 47,
  IceBrick = 48,
  SnowPineLeaves = 49,
  DeadBush = 50,
  WheatCrop = 51,
  EmeraldOre = 52,
  PathBlock = 53,
  MetalPanel = 54,
  Lantern = 55,
  WoodFence = 56,
  CutSandstone = 57,
}

export type ItemCategory =
  | 'all'
  | 'building'
  | 'nature'
  | 'ores'
  | 'utility'
  | 'tools'
  | 'combat'
  | 'food';

export type ToolKind = 'none' | 'pickaxe' | 'axe' | 'shovel' | 'sword';
export type ToolTier = 'none' | 'wood' | 'stone' | 'iron' | 'diamond';
export type ArmorSlot = 'helmet' | 'chestplate' | 'leggings' | 'boots';

export type ItemId =
  // Blocks mirror BlockId numeric values (1..57)
  | BlockId
  // Non-placeable materials & items (100+)
  | 101 // Stick
  | 102 // Coal
  | 103 // Iron Ingot
  | 104 // Gold Ingot
  | 105 // Diamond
  | 106 // Bone
  | 107 // Gunpowder
  | 108 // Rotten Flesh
  | 109 // String
  | 110 // Arrow
  | 111 // Wheat
  | 112 // Raw Porkchop
  | 113 // Cooked Porkchop
  | 114 // Apple
  | 115 // Bread
  | 116 // Emerald
  | 117 // Snowball
  | 118 // Fish
  // Tools & weapons (200+)
  | 201 // Wood Pickaxe
  | 202 // Stone Pickaxe
  | 203 // Iron Pickaxe
  | 204 // Diamond Pickaxe
  | 211 // Wood Axe
  | 212 // Stone Axe
  | 213 // Iron Axe
  | 214 // Diamond Axe
  | 221 // Wood Shovel
  | 222 // Stone Shovel
  | 223 // Iron Shovel
  | 224 // Diamond Shovel
  | 231 // Wood Sword
  | 232 // Stone Sword
  | 233 // Iron Sword
  | 234 // Diamond Sword
  // Armor (300+)
  | 301 // Iron Helmet
  | 302 // Iron Chestplate
  | 303 // Iron Leggings
  | 304 // Iron Boots
  | 311 // Diamond Helmet
  | 312 // Diamond Chestplate
  | 313 // Diamond Leggings
  | 314 // Diamond Boots;

export const ItemConst = {
  Stick: 101 as ItemId,
  Coal: 102 as ItemId,
  IronIngot: 103 as ItemId,
  GoldIngot: 104 as ItemId,
  Diamond: 105 as ItemId,
  Bone: 106 as ItemId,
  Gunpowder: 107 as ItemId,
  RottenFlesh: 108 as ItemId,
  String: 109 as ItemId,
  Arrow: 110 as ItemId,
  Wheat: 111 as ItemId,
  RawPorkchop: 112 as ItemId,
  CookedPorkchop: 113 as ItemId,
  Apple: 114 as ItemId,
  Bread: 115 as ItemId,
  Emerald: 116 as ItemId,
  Snowball: 117 as ItemId,
  Fish: 118 as ItemId,

  WoodPickaxe: 201 as ItemId,
  StonePickaxe: 202 as ItemId,
  IronPickaxe: 203 as ItemId,
  DiamondPickaxe: 204 as ItemId,

  WoodAxe: 211 as ItemId,
  StoneAxe: 212 as ItemId,
  IronAxe: 213 as ItemId,
  DiamondAxe: 214 as ItemId,

  WoodShovel: 221 as ItemId,
  StoneShovel: 222 as ItemId,
  IronShovel: 223 as ItemId,
  DiamondShovel: 224 as ItemId,

  WoodSword: 231 as ItemId,
  StoneSword: 232 as ItemId,
  IronSword: 233 as ItemId,
  DiamondSword: 234 as ItemId,

  IronHelmet: 301 as ItemId,
  IronChestplate: 302 as ItemId,
  IronLeggings: 303 as ItemId,
  IronBoots: 304 as ItemId,

  DiamondHelmet: 311 as ItemId,
  DiamondChestplate: 312 as ItemId,
  DiamondLeggings: 313 as ItemId,
  DiamondBoots: 314 as ItemId,
} as const;

export interface ItemDef {
  id: ItemId;
  name: string;
  englishName: string;
  category: Exclude<ItemCategory, 'all'>;
  maxStack: number;
  placeableBlock?: BlockId;
  color: string;
  accentColor?: string;
  hardness?: number; // seconds to break by hand
  preferredTool?: ToolKind;
  minToolTier?: ToolTier;
  dropItem?: ItemId;
  dropCount?: number;
  toolKind?: ToolKind;
  toolTier?: ToolTier;
  attackDamage?: number;
  miningSpeed?: number;
  armorSlot?: ArmorSlot;
  defense?: number;
  nutrition?: number; // hunger points restored
  heal?: number; // optional instant HP boost
  transparent?: boolean;
  liquid?: boolean;
  crossMesh?: boolean;
  lightLevel?: number;
  solid?: boolean;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
}

export interface EquippedArmor {
  helmet: ItemId | null;
  chestplate: ItemId | null;
  leggings: ItemId | null;
  boots: ItemId | null;
}

export type BiomeType =
  | 'plains'
  | 'forest'
  | 'meadow'
  | 'desert'
  | 'arctic'
  | 'antarctic'
  | 'mountains';

export type VillageStyle =
  | 'plains'
  | 'forest'
  | 'meadow'
  | 'desert'
  | 'arctic'
  | 'antarctic'
  | 'mountain';

export type VillagerProfession =
  | 'farmer'
  | 'merchant'
  | 'blacksmith'
  | 'librarian'
  | 'researcher';

export interface VillageRecord {
  id: string;
  style: VillageStyle;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
}

export interface WorldConfig {
  id: string;
  name: string;
  seed: string;
  mode: GameMode;
  terrain: TerrainType;
  difficulty: Difficulty;
  multiplayer: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SavedWorld {
  config: WorldConfig;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    hp: number;
    hunger: number;
    flying: boolean;
    spawnX: number;
    spawnY: number;
    spawnZ: number;
    selectedSlot: number;
    inventory: (InventorySlot | null)[];
    armor: EquippedArmor;
  };
  timeOfDay: number; // 0..1 (0.25 = noon, 0.75 = midnight)
  dayCount: number;
  blockDeltas: [string, number][]; // [ "x,y,z", BlockId ]
  addedVillages?: VillageRecord[];
}

export type PlaceDistanceSetting = 0 | 5 | 10 | 15 | 20;

export interface GameSettings {
  playerName: string;
  mouseSensitivity: number;
  renderDistance: number; // chunks radius (2..5)
  volume: number; // 0..1 (SFX)
  musicEnabled: boolean;
  musicVolume: number; // 0..1 (BGM)
  musicMuted: boolean;
  fov: number; // 65..95
  shadows: boolean;
  showCoords: boolean;
  placeDistance: PlaceDistanceSetting; // 0 = mode default (Creative 20, Survival 10)
}

export type MobType =
  | 'zombie'
  | 'skeleton'
  | 'creeper'
  | 'pig'
  | 'sheep'
  | 'villager'
  | 'polar_bear'
  | 'penguin'
  | 'iron_golem'
  | 'snow_golem'
  | 'desert_golem'
  | 'ice_golem'
  | 'mountain_golem';

export interface MobState {
  id: string;
  type: MobType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hostile: boolean;
  targetPlayerId?: string | null;
  attackCooldown: number;
  fuseTimer: number; // creeper hiss/swell
  hitFlash: number;
  wanderTimer: number;
  wanderYaw: number;
  deadTimer: number; // KO animation
  profession?: VillagerProfession;
  biomeStyle?: VillageStyle;
  villageId?: string;
  homeX?: number;
  homeY?: number;
  homeZ?: number;
  workX?: number;
  workZ?: number;
  attackAnim?: number;
  specialCooldown?: number;
  provokedByPlayer?: boolean;
  slowTimer?: number;
}

export interface VillagerTradeOffer {
  id: string;
  giveItemId: ItemId;
  giveCount: number;
  receiveItemId: ItemId;
  receiveCount: number;
  label?: string;
}

export interface DropState {
  id: string;
  itemId: ItemId;
  count: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
}

export interface RemotePlayer {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flying: boolean;
  heldItem: ItemId | null;
  swingSeq: number;
  hp: number;
  mode: GameMode;
  sleeping: boolean;
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderColor?: string;
  text: string;
  system?: boolean;
  timestamp: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  hunger: number;
  maxHunger: number;
  armorDefense: number;
  flying: boolean;
  inWater: boolean;
  inLava: boolean;
  mode: GameMode;
  timeOfDay: number;
  dayCount: number;
  x: number;
  y: number;
  z: number;
  fps: number;
  selectedSlot: number;
  targetBlockName: string | null;
  targetBlockIsTable: boolean;
  targetBlockIsBed: boolean;
  targetBlockIsChest: boolean;
  miningProgress: number; // 0..1
  pointerLocked: boolean;
  damageFlash: number; // 0..1
  roomCode: string | null;
  mpStatus: 'offline' | 'connecting' | 'connected' | 'error';
  players: RemotePlayer[];
  sleepingCount: number;
  toast: string | null;
  isNight: boolean;
  currentBiome: BiomeType;
  targetVillagerId: string | null;
  targetVillagerLabel: string | null;
  snowing: boolean;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  result: ItemId;
  count: number;
  requiresTable: boolean;
  ingredients: { itemId: ItemId; count: number }[];
  // Optional exact pattern (2x2 or 3x3) for visual grid display
  gridSize?: 2 | 3;
  pattern?: (ItemId | null)[];
}

// Client <-> Server WebSocket messages
export type ClientMessage =
  | {
      type: 'room:create';
      playerName: string;
      worldConfig: WorldConfig;
      blockDeltas?: [string, number][];
      timeOfDay?: number;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      flying: boolean;
      heldItem: ItemId | null;
      hp: number;
      sleeping?: boolean;
    }
  | {
      type: 'player:swing';
    }
  | {
      type: 'block:set';
      x: number;
      y: number;
      z: number;
      blockId: BlockId;
    }
  | {
      type: 'drop:spawn';
      drop: DropState;
    }
  | {
      type: 'drop:pickup';
      dropId: string;
    }
  | {
      type: 'mob:damage';
      mobId: string;
      damage: number;
      knockX: number;
      knockZ: number;
    }
  | {
      type: 'mob:sync';
      mobs: MobState[];
    }
  | {
      type: 'chat:send';
      text: string;
    }
  | {
      type: 'world:sleep';
    }
  | {
      type: 'mode:set';
      mode: GameMode;
    };

export type ServerMessage =
  | {
      type: 'room:joined';
      roomCode: string;
      playerId: string;
      isHost: boolean;
      worldConfig: WorldConfig;
      blockDeltas: [string, number][];
      timeOfDay: number;
      dayCount: number;
      players: RemotePlayer[];
      drops: DropState[];
      mobs: MobState[];
      chat: ChatMessage[];
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'player:joined';
      player: RemotePlayer;
    }
  | {
      type: 'player:left';
      playerId: string;
    }
  | {
      type: 'player:state';
      player: RemotePlayer;
    }
  | {
      type: 'player:swing';
      playerId: string;
    }
  | {
      type: 'block:update';
      x: number;
      y: number;
      z: number;
      blockId: BlockId;
      byPlayerId: string;
    }
  | {
      type: 'drop:added';
      drop: DropState;
    }
  | {
      type: 'drop:removed';
      dropId: string;
    }
  | {
      type: 'mob:updated';
      mobs: MobState[];
    }
  | {
      type: 'mob:damaged';
      mobId: string;
      damage: number;
      knockX: number;
      knockZ: number;
      byPlayerId: string;
    }
  | {
      type: 'world:time';
      timeOfDay: number;
      dayCount: number;
      slept?: boolean;
    }
  | {
      type: 'world:mode';
      mode: GameMode;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    };

import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { DEFAULT_SETTINGS } from './storage';
import type {
  Difficulty,
  EquippedArmor,
  GameMode,
  GameSettings,
  InventorySlot,
  ItemId,
  PlaceDistanceSetting,
  SavedWorld,
  TerrainType,
} from './types';

const MAX_CLOUD_WORLDS = 30;
const MAX_CLOUD_DELTAS = 10000;
const MAX_INVENTORY_SLOTS = 36;
const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

interface CloudDeltaEntry {
  k: string;
  b: number;
}

export function sanitizeWorldId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  if (cleaned && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `world_${Date.now()}`;
}

export function sanitizeSettingsForCloud(settings: GameSettings): GameSettings {
  const cleanName = settings.playerName.trim().slice(0, 16) || DEFAULT_SETTINGS.playerName;
  return {
    playerName: cleanName,
    mouseSensitivity: Math.max(0.3, Math.min(2.5, Number(settings.mouseSensitivity) || 1.0)),
    renderDistance: Math.max(2, Math.min(5, Math.round(settings.renderDistance || 3))),
    volume: Math.max(0, Math.min(1, Number(settings.volume) || 0)),
    musicEnabled: Boolean(settings.musicEnabled),
    musicVolume: Math.max(0, Math.min(1, Number(settings.musicVolume) || 0)),
    musicMuted: Boolean(settings.musicMuted),
    fov: Math.max(60, Math.min(100, Math.round(settings.fov || 75))),
    shadows: Boolean(settings.shadows),
    showCoords: Boolean(settings.showCoords),
    placeDistance: ([0, 5, 10, 15, 20].includes(settings.placeDistance)
      ? settings.placeDistance
      : 0) as PlaceDistanceSetting,
  };
}

function sanitizeItemId(val: unknown): ItemId | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  const n = Math.round(val);
  if (n < 1 || n > 1000) return null;
  return n as ItemId;
}

function sanitizeInventorySlot(slot: InventorySlot | null | undefined): InventorySlot | null {
  if (!slot) return null;
  const itemId = sanitizeItemId(slot.itemId);
  if (itemId === null) return null;
  const count = Math.max(1, Math.min(64, Math.round(slot.count || 1)));
  return {
    itemId,
    count,
  };
}

function sanitizeArmor(armor: EquippedArmor | undefined): EquippedArmor {
  return {
    helmet: sanitizeItemId(armor?.helmet),
    chestplate: sanitizeItemId(armor?.chestplate),
    leggings: sanitizeItemId(armor?.leggings),
    boots: sanitizeItemId(armor?.boots),
  };
}

function sanitizeMode(mode: string): GameMode {
  return mode === 'survival' ? 'survival' : 'creative';
}

const VALID_TERRAINS: TerrainType[] = [
  'normal',
  'flat',
  'desert',
  'arctic',
  'antarctic',
  'mountain',
  'mixed',
];

function sanitizeTerrain(terrain: string): TerrainType {
  return VALID_TERRAINS.includes(terrain as TerrainType) ? (terrain as TerrainType) : 'normal';
}

function sanitizeDifficulty(diff: string): Difficulty {
  if (diff === 'peaceful' || diff === 'easy' || diff === 'hard') return diff;
  return 'normal';
}

export function sanitizeWorldForCloud(world: SavedWorld, ownerId: string) {
  const worldId = sanitizeWorldId(world.config.id);
  const name = (world.config.name || 'Block World').trim().slice(0, 32) || 'Block World';
  const seed = (world.config.seed || 'block-world').trim().slice(0, 32) || 'block-world';
  const inv = (world.player.inventory || [])
    .slice(0, MAX_INVENTORY_SLOTS)
    .map((slot) => sanitizeInventorySlot(slot));
  while (inv.length < MAX_INVENTORY_SLOTS) {
    inv.push(null);
  }

  const deltas: CloudDeltaEntry[] = [];
  for (const entry of world.blockDeltas || []) {
    if (deltas.length >= MAX_CLOUD_DELTAS) break;
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const key = String(entry[0]).slice(0, 32);
    if (key.length < 5) continue;
    const blockId = Math.max(0, Math.min(255, Math.round(Number(entry[1]) || 0)));
    deltas.push({ k: key, b: blockId });
  }

  return {
    id: worldId,
    ownerId,
    name,
    seed,
    mode: sanitizeMode(world.config.mode),
    terrain: sanitizeTerrain(world.config.terrain),
    difficulty: sanitizeDifficulty(world.config.difficulty),
    multiplayer: Boolean(world.config.multiplayer),
    timeOfDay: Math.max(0, Math.min(1, Number(world.timeOfDay) || 0.22)),
    dayCount: Math.max(1, Math.min(1000000, Math.round(Number(world.dayCount) || 1))),
    player: {
      x: Number.isFinite(world.player.x) ? world.player.x : 0,
      y: Number.isFinite(world.player.y) ? world.player.y : 18,
      z: Number.isFinite(world.player.z) ? world.player.z : 0,
      yaw: Number.isFinite(world.player.yaw) ? world.player.yaw : 0,
      pitch: Number.isFinite(world.player.pitch) ? world.player.pitch : 0,
      hp: Math.max(0, Math.min(20, Number(world.player.hp ?? 20))),
      hunger: Math.max(0, Math.min(20, Number(world.player.hunger ?? 20))),
      flying: Boolean(world.player.flying),
      spawnX: Number.isFinite(world.player.spawnX) ? world.player.spawnX : 0,
      spawnY: Number.isFinite(world.player.spawnY) ? world.player.spawnY : 18,
      spawnZ: Number.isFinite(world.player.spawnZ) ? world.player.spawnZ : 0,
      selectedSlot: Math.max(0, Math.min(8, Math.round(world.player.selectedSlot || 0))),
      inventory: inv,
      armor: sanitizeArmor(world.player.armor),
    },
    blockDeltas: deltas,
  };
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export async function ensureUserProfile(
  user: User,
  localSettings: GameSettings,
): Promise<GameSettings> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    const data = snap.data();
    if (data && typeof data.settings === 'object' && data.settings !== null) {
      return sanitizeSettingsForCloud({
        ...DEFAULT_SETTINGS,
        ...localSettings,
        ...(data.settings as Partial<GameSettings>),
      });
    }
    return sanitizeSettingsForCloud(localSettings);
  }

  const cleanSettings = sanitizeSettingsForCloud({
    ...localSettings,
    playerName:
      localSettings.playerName === DEFAULT_SETTINGS.playerName && user.displayName
        ? user.displayName.trim().slice(0, 16)
        : localSettings.playerName,
  });

  try {
    await setDoc(userRef, {
      uid: user.uid,
      playerName: cleanSettings.playerName,
      settings: cleanSettings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return cleanSettings;
}

export async function saveUserSettingsToCloud(user: User, settings: GameSettings): Promise<void> {
  const cleanSettings = sanitizeSettingsForCloud(settings);
  await ensureUserProfile(user, cleanSettings);

  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  try {
    await updateDoc(userRef, {
      playerName: cleanSettings.playerName,
      settings: cleanSettings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadCloudWorlds(user: User): Promise<SavedWorld[]> {
  const path = `users/${user.uid}/worlds`;
  const worldsRef = collection(db, 'users', user.uid, 'worlds');
  const q = query(worldsRef, where('ownerId', '==', user.uid), limit(MAX_CLOUD_WORLDS));

  let snapshot;
  try {
    snapshot = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  const worlds: SavedWorld[] = snapshot.docs.map((docSnap) => {
    const d = docSnap.data();
    const rawDeltas = Array.isArray(d.blockDeltas) ? (d.blockDeltas as CloudDeltaEntry[]) : [];
    const blockDeltas: [string, number][] = rawDeltas
      .filter((item) => item && typeof item.k === 'string' && typeof item.b === 'number')
      .map((item) => [item.k, item.b]);

    return {
      config: {
        id: String(d.id || docSnap.id),
        name: String(d.name || 'Block World'),
        seed: String(d.seed || 'block-world'),
        mode: sanitizeMode(String(d.mode || 'creative')),
        terrain: sanitizeTerrain(String(d.terrain || 'normal')),
        difficulty: sanitizeDifficulty(String(d.difficulty || 'normal')),
        multiplayer: Boolean(d.multiplayer),
        createdAt: toMs(d.createdAt),
        updatedAt: toMs(d.updatedAt),
      },
      player: {
        x: Number(d.player?.x ?? 0),
        y: Number(d.player?.y ?? 18),
        z: Number(d.player?.z ?? 0),
        yaw: Number(d.player?.yaw ?? 0),
        pitch: Number(d.player?.pitch ?? 0),
        hp: Number(d.player?.hp ?? 20),
        hunger: Number(d.player?.hunger ?? 20),
        flying: Boolean(d.player?.flying),
        spawnX: Number(d.player?.spawnX ?? 0),
        spawnY: Number(d.player?.spawnY ?? 18),
        spawnZ: Number(d.player?.spawnZ ?? 0),
        selectedSlot: Number(d.player?.selectedSlot ?? 0),
        inventory: Array.isArray(d.player?.inventory)
          ? (d.player.inventory as (InventorySlot | null)[])
          : [],
        armor: sanitizeArmor(d.player?.armor) as EquippedArmor,
      },
      timeOfDay: Number(d.timeOfDay ?? 0.22),
      dayCount: Number(d.dayCount ?? 1),
      blockDeltas,
    };
  });

  return worlds.sort((a, b) => b.config.updatedAt - a.config.updatedAt);
}

export async function saveCloudWorld(
  user: User,
  world: SavedWorld,
  settings: GameSettings,
): Promise<SavedWorld> {
  await ensureUserProfile(user, settings);

  const payload = sanitizeWorldForCloud(world, user.uid);
  const path = `users/${user.uid}/worlds/${payload.id}`;
  const worldRef = doc(db, 'users', user.uid, 'worlds', payload.id);

  let existingSnap;
  try {
    existingSnap = await getDoc(worldRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    try {
      await updateDoc(worldRef, {
        name: payload.name,
        mode: payload.mode,
        difficulty: payload.difficulty,
        multiplayer: payload.multiplayer,
        timeOfDay: payload.timeOfDay,
        dayCount: payload.dayCount,
        player: payload.player,
        blockDeltas: payload.blockDeltas,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(worldRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  return {
    ...world,
    config: {
      ...world.config,
      id: payload.id,
      name: payload.name,
      seed: payload.seed,
      updatedAt: Date.now(),
    },
  };
}

export async function deleteCloudWorld(user: User, rawWorldId: string): Promise<void> {
  const worldId = sanitizeWorldId(rawWorldId);
  const path = `users/${user.uid}/worlds/${worldId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'worlds', worldId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

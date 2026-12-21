import type { GameSettings, PlaceDistanceSetting, SavedWorld } from './types';

const WORLDS_KEY = 'block_world_saves_v1';
const SETTINGS_KEY = 'block_world_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  playerName: 'Player',
  mouseSensitivity: 1.0,
  renderDistance: 3,
  volume: 0.65,
  musicEnabled: true,
  musicVolume: 0.45,
  musicMuted: false,
  fov: 75,
  shadows: true,
  showCoords: true,
  placeDistance: 0,
};

export function loadSavedWorlds(): SavedWorld[] {
  try {
    const raw = localStorage.getItem(WORLDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.config?.updatedAt ?? 0) - (a.config?.updatedAt ?? 0));
  } catch {
    return [];
  }
}

export function saveWorldLocally(world: SavedWorld): boolean {
  try {
    const existing = loadSavedWorlds().filter((w) => w.config.id !== world.config.id);
    const updated: SavedWorld = {
      ...world,
      config: { ...world.config, updatedAt: Date.now() },
    };
    localStorage.setItem(WORLDS_KEY, JSON.stringify([updated, ...existing]));
    return true;
  } catch {
    return false;
  }
}

export function deleteWorldLocally(worldId: string): void {
  try {
    const filtered = loadSavedWorlds().filter((w) => w.config.id !== worldId);
    localStorage.setItem(WORLDS_KEY, JSON.stringify(filtered));
  } catch {
    // ignore storage errors
  }
}

export function exportWorldJson(world: SavedWorld): string {
  return JSON.stringify(world, null, 2);
}

export function parseImportedWorld(jsonText: string): SavedWorld | null {
  try {
    const parsed = JSON.parse(jsonText);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.config ||
      typeof parsed.config.name !== 'string' ||
      typeof parsed.config.seed !== 'string' ||
      !parsed.player ||
      !Array.isArray(parsed.blockDeltas)
    ) {
      return null;
    }
    return {
      ...parsed,
      config: {
        ...parsed.config,
        id: `world_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: Date.now(),
      },
    } as SavedWorld;
  } catch {
    return null;
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 16)
          : DEFAULT_SETTINGS.playerName,
      mouseSensitivity:
        typeof parsed.mouseSensitivity === 'number'
          ? Math.max(0.3, Math.min(2.5, parsed.mouseSensitivity))
          : DEFAULT_SETTINGS.mouseSensitivity,
      renderDistance:
        typeof parsed.renderDistance === 'number'
          ? Math.max(2, Math.min(5, Math.round(parsed.renderDistance)))
          : DEFAULT_SETTINGS.renderDistance,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_SETTINGS.volume,
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_SETTINGS.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_SETTINGS.musicVolume,
      musicMuted:
        typeof parsed.musicMuted === 'boolean'
          ? parsed.musicMuted
          : DEFAULT_SETTINGS.musicMuted,
      fov:
        typeof parsed.fov === 'number'
          ? Math.max(60, Math.min(100, Math.round(parsed.fov)))
          : DEFAULT_SETTINGS.fov,
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : DEFAULT_SETTINGS.shadows,
      showCoords:
        typeof parsed.showCoords === 'boolean' ? parsed.showCoords : DEFAULT_SETTINGS.showCoords,
      placeDistance: ([0, 5, 10, 15, 20].includes(parsed.placeDistance)
        ? parsed.placeDistance
        : DEFAULT_SETTINGS.placeDistance) as PlaceDistanceSetting,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

import { TOTAL_LEVELS } from './constants';
import type { GameSettings, LevelProgressRecord, SaveData } from './types';

const STORAGE_KEY = 'glitchbound_save_v1';
const SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    audio: {
      master: 0.78,
      music: 0.55,
      sfx: 0.85,
      muted: false,
    },
    quality: 'auto',
    touchMode: 'auto',
    touchSize: 'normal',
    touchOffset: 'low',
    difficulty: 'normal',
  };
}

export function createEmptyLevelRecord(): LevelProgressRecord {
  return {
    completed: false,
    bestTime: null,
    bestDeaths: null,
    bestDifficulty: null,
    fragmentsCollected: [],
    checkpointId: null,
  };
}

export function createDefaultSave(): SaveData {
  const levels: Record<number, LevelProgressRecord> = {};
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    levels[i] = createEmptyLevelRecord();
  }
  return {
    version: SAVE_VERSION,
    unlockedLevel: 1,
    lastPlayedLevel: 1,
    totalDeaths: 0,
    achievements: [],
    levels,
    settings: createDefaultSettings(),
  };
}

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;

  const obj = raw as Partial<SaveData>;

  const unlockedLevel =
    typeof obj.unlockedLevel === 'number' && Number.isFinite(obj.unlockedLevel)
      ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(obj.unlockedLevel)))
      : 1;

  const lastPlayedLevel =
    typeof obj.lastPlayedLevel === 'number' && Number.isFinite(obj.lastPlayedLevel)
      ? Math.max(1, Math.min(unlockedLevel, Math.floor(obj.lastPlayedLevel)))
      : 1;

  const levels: Record<number, LevelProgressRecord> = {};
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    const rec = obj.levels?.[i];
    if (rec && typeof rec === 'object') {
      levels[i] = {
        completed: Boolean(rec.completed),
        bestTime:
          typeof rec.bestTime === 'number' && Number.isFinite(rec.bestTime) && rec.bestTime > 0
            ? rec.bestTime
            : null,
        bestDeaths:
          typeof rec.bestDeaths === 'number' && Number.isFinite(rec.bestDeaths) && rec.bestDeaths >= 0
            ? Math.floor(rec.bestDeaths)
            : null,
        bestDifficulty:
          rec.bestDifficulty === 'normal' ||
          rec.bestDifficulty === 'hard' ||
          rec.bestDifficulty === 'nightmare'
            ? rec.bestDifficulty
            : null,
        fragmentsCollected: Array.isArray(rec.fragmentsCollected)
          ? Array.from(new Set(rec.fragmentsCollected.filter((x): x is string => typeof x === 'string')))
          : [],
        checkpointId: typeof rec.checkpointId === 'string' ? rec.checkpointId : null,
      };
    } else {
      levels[i] = createEmptyLevelRecord();
    }
  }

  const rawSettings = obj.settings;
  const quality =
    rawSettings?.quality === 'high' ||
    rawSettings?.quality === 'performance' ||
    rawSettings?.quality === 'auto'
      ? rawSettings.quality
      : 'auto';

  const touchMode =
    rawSettings?.touchMode === 'on' ||
    rawSettings?.touchMode === 'off' ||
    rawSettings?.touchMode === 'auto'
      ? rawSettings.touchMode
      : 'auto';

  const touchSize =
    rawSettings?.touchSize === 'compact' ||
    rawSettings?.touchSize === 'normal' ||
    rawSettings?.touchSize === 'large'
      ? rawSettings.touchSize
      : 'normal';

  const touchOffset =
    rawSettings?.touchOffset === 'low' ||
    rawSettings?.touchOffset === 'raised'
      ? rawSettings.touchOffset
      : 'low';

  const difficulty =
    rawSettings?.difficulty === 'normal' ||
    rawSettings?.difficulty === 'hard' ||
    rawSettings?.difficulty === 'nightmare'
      ? rawSettings.difficulty
      : 'normal';

  const settings: GameSettings = {
    audio: {
      master: clamp01(rawSettings?.audio?.master, def.settings.audio.master),
      music: clamp01(rawSettings?.audio?.music, def.settings.audio.music),
      sfx: clamp01(rawSettings?.audio?.sfx, def.settings.audio.sfx),
      muted: Boolean(rawSettings?.audio?.muted),
    },
    quality,
    touchMode,
    touchSize,
    touchOffset,
    difficulty,
  };

  return {
    version: SAVE_VERSION,
    unlockedLevel,
    lastPlayedLevel,
    totalDeaths:
      typeof obj.totalDeaths === 'number' && Number.isFinite(obj.totalDeaths) && obj.totalDeaths >= 0
        ? Math.floor(obj.totalDeaths)
        : 0,
    achievements: Array.isArray(obj.achievements)
      ? Array.from(new Set(obj.achievements.filter((x): x is string => typeof x === 'string')))
      : [],
    levels,
    settings,
  };
}

export function loadSaveData(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSaveData(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors gracefully
  }
}

export function clearSaveData(): SaveData {
  const existingSettings = loadSaveData().settings;
  const fresh = createDefaultSave();
  fresh.settings = existingSettings;
  persistSaveData(fresh);
  return fresh;
}

export function hasProgress(save: SaveData): boolean {
  if (save.unlockedLevel > 1) return true;
  return Object.values(save.levels).some(
    (lvl) => lvl.completed || lvl.fragmentsCollected.length > 0 || lvl.checkpointId !== null
  );
}

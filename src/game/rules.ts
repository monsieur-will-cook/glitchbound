import { ABILITY_CONFIG } from './constants';
import type { AbilityId, Dimension, GravityAxis, LevelDef, SaveData, WorldSnapshot } from './types';

/**
 * Bounded history buffer for Time Rewind.
 * Stores immutable world snapshots at fixed intervals and pops them on rewind.
 */
export class RewindBuffer {
  private readonly capacity: number;
  private items: WorldSnapshot[] = [];

  constructor(maxSeconds: number = ABILITY_CONFIG.rewind.maxDuration, interval: number = ABILITY_CONFIG.rewind.snapshotInterval) {
    this.capacity = Math.max(4, Math.round(maxSeconds / interval));
  }

  public push(snapshot: WorldSnapshot): void {
    if (this.items.length >= this.capacity) {
      this.items.shift();
    }
    this.items.push(snapshot);
  }

  public pop(): WorldSnapshot | null {
    if (this.items.length === 0) return null;
    return this.items.pop() ?? null;
  }

  public clear(): void {
    this.items.length = 0;
  }

  public get size(): number {
    return this.items.length;
  }

  public get fillRatio(): number {
    return Math.min(1, this.items.length / this.capacity);
  }
}

export function toggleDimension(current: Dimension): Dimension {
  return current === 'A' ? 'B' : 'A';
}

export function isAbilityUnlocked(level: LevelDef, id: AbilityId): boolean {
  return level.abilities.includes(id);
}

export function canActivateGravityShift(
  level: LevelDef,
  inGravityZone: boolean,
  cooldownRemaining: number
): boolean {
  if (!isAbilityUnlocked(level, 'gravity')) return false;
  if (cooldownRemaining > 0) return false;
  return Boolean(level.freeGravity) || inGravityZone;
}

export function canActivateExit(
  level: LevelDef,
  activeSwitches: ReadonlySet<string>,
  bossDefeated = true
): boolean {
  if (level.exit.requiresBossDefeat && !bossDefeated) return false;
  const req = level.exit.requiredSwitches;
  if (!req || req.length === 0) return true;
  return req.every((id) => activeSwitches.has(id));
}

export function cycleGravityAxis(current: GravityAxis, allowSideways: boolean): GravityAxis {
  if (!allowSideways) {
    return current === 'down' ? 'up' : 'down';
  }
  const order: GravityAxis[] = ['down', 'right', 'up', 'left'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}

export function gravityAxisToVec(axis: GravityAxis): { x: number; y: number } {
  switch (axis) {
    case 'up':
      return { x: 0, y: -1 };
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'down':
    default:
      return { x: 0, y: 1 };
  }
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function isLevelUnlocked(save: SaveData, levelId: number): boolean {
  return levelId >= 1 && levelId <= save.unlockedLevel;
}

const DIFFICULTY_RANK_WEIGHT: Record<'normal' | 'hard' | 'nightmare', number> = {
  normal: 1,
  hard: 2,
  nightmare: 3,
};

export function computeCompletionRank(
  clearTime: number,
  deaths: number,
  collected: number,
  total: number,
  difficulty: 'normal' | 'hard' | 'nightmare'
): 'S' | 'A' | 'B' | 'C' {
  let score = 0;
  if (deaths === 0) score += 3;
  else if (deaths <= 2) score += 2;
  else if (deaths <= 5) score += 1;
  if (clearTime <= 45) score += 2;
  else if (clearTime <= 75) score += 1;
  if (total > 0 && collected >= total) score += 2;
  if (difficulty === 'nightmare') score += 2;
  else if (difficulty === 'hard') score += 1;

  if (score >= 7) return 'S';
  if (score >= 5) return 'A';
  if (score >= 3) return 'B';
  return 'C';
}

export function computeCompletionUpdate(
  save: SaveData,
  levelId: number,
  clearTime: number,
  fragmentsCollected: string[],
  totalLevels: number,
  deaths = 0,
  difficulty: 'normal' | 'hard' | 'nightmare' = save.settings.difficulty,
  fragmentsTotal = 0,
  bossDefeated = false,
  wallJumpCount = 0
): {
  nextSave: SaveData;
  isNewBest: boolean;
  bestTime: number;
  rank: 'S' | 'A' | 'B' | 'C';
  newAchievements: string[];
} {
  const existing = save.levels[levelId] ?? {
    completed: false,
    bestTime: null,
    bestDeaths: null,
    bestDifficulty: null,
    fragmentsCollected: [],
    checkpointId: null,
  };
  const isNewBest = existing.bestTime === null || clearTime < existing.bestTime;
  const bestTime = isNewBest ? clearTime : existing.bestTime!;
  const bestDeaths =
    existing.bestDeaths === null ? deaths : Math.min(existing.bestDeaths, deaths);
  const bestDifficulty =
    !existing.bestDifficulty ||
    DIFFICULTY_RANK_WEIGHT[difficulty] > DIFFICULTY_RANK_WEIGHT[existing.bestDifficulty]
      ? difficulty
      : existing.bestDifficulty;

  const mergedFragments = Array.from(new Set([...existing.fragmentsCollected, ...fragmentsCollected]));
  const nextUnlocked = Math.min(totalLevels, Math.max(save.unlockedLevel, levelId + 1));

  const earned: string[] = [];
  const tryUnlock = (id: string) => {
    if (!save.achievements.includes(id) && !earned.includes(id)) earned.push(id);
  };
  tryUnlock('FIRST_BREACH');
  if (deaths === 0) tryUnlock('UNTOUCHABLE');
  if (clearTime <= 45) tryUnlock('SPEEDRUNNER');
  if (fragmentsTotal > 0 && mergedFragments.length >= fragmentsTotal) tryUnlock('ARCHIVIST');
  if (bossDefeated) tryUnlock('OBSERVER_SLAYER');
  if (difficulty === 'hard' || difficulty === 'nightmare') tryUnlock('HARD_CLEAR');
  if (difficulty === 'nightmare') tryUnlock('NIGHTMARE_WALKER');
  if (wallJumpCount >= 3) tryUnlock('WALL_DANCER');

  const rank = computeCompletionRank(clearTime, deaths, fragmentsCollected.length, fragmentsTotal, difficulty);

  const nextSave: SaveData = {
    ...save,
    unlockedLevel: nextUnlocked,
    lastPlayedLevel: Math.min(totalLevels, Math.max(levelId, nextUnlocked === levelId + 1 ? levelId + 1 : levelId)),
    achievements: [...save.achievements, ...earned],
    levels: {
      ...save.levels,
      [levelId]: {
        completed: true,
        bestTime,
        bestDeaths,
        bestDifficulty,
        fragmentsCollected: mergedFragments,
        checkpointId: null,
      },
    },
  };

  return { nextSave, isNewBest, bestTime, rank, newAchievements: earned };
}

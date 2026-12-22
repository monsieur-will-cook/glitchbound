import type { AbilityId, Dimension, LevelTheme } from './types';

export const PLAYER_WIDTH = 24;
export const PLAYER_HEIGHT = 42;

export const PHYSICS = {
  MOVE_SPEED: 304,
  GROUND_ACCEL: 2700,
  GROUND_DECEL: 2900,
  AIR_ACCEL: 2050,
  AIR_DECEL: 820,
  GRAVITY: 1380,
  MAX_FALL_SPEED: 800,
  JUMP_VELOCITY: 565,
  JUMP_CUT_MULTIPLIER: 0.45,
  COYOTE_TIME: 0.12,
  JUMP_BUFFER_TIME: 0.13,
  WALL_SLIDE_MAX_SPEED: 135,
  WALL_JUMP_VX: 340,
  WALL_JUMP_VY: 545,
  WALL_COYOTE_TIME: 0.11,
  WALL_JUMP_LOCK_TIME: 0.13,
  FIXED_DT_MAX: 0.05,
  RESPAWN_DELAY: 0.58,
  RESPAWN_INVULN: 0.85,
  CRUMBLE_RESPAWN_DELAY: 4.5,
  CAMERA_LERP_X: 7.5,
  CAMERA_LERP_Y: 6.0,
  CAMERA_LOOKAHEAD_X: 90,
} as const;

export const ABILITY_CONFIG = {
  rewind: {
    label: 'Rewind',
    shortLabel: 'REW',
    key: 'Q',
    maxDuration: 3.0, // seconds of history held
    rechargeRate: 0.42, // per second when not rewinding
    minActivateCharge: 0.16,
    snapshotInterval: 0.05, // 20 Hz history snapshots
    energyCostPerSec: 26,
  },
  freeze: {
    label: 'Freeze',
    shortLabel: 'FRZ',
    key: 'E',
    duration: 3.2,
    cooldown: 4.4,
    energyCost: 30,
  },
  gravity: {
    label: 'Gravity',
    shortLabel: 'GRV',
    key: 'R',
    cooldown: 0.5,
    energyCost: 14,
  },
  dimension: {
    label: 'Shift',
    shortLabel: 'DIM',
    key: 'F',
    cooldown: 0.32,
    energyCost: 12,
  },
} as const;

export interface DifficultyProfile {
  label: string;
  tagline: string;
  accent: string;
  maxEnergy: number;
  energyRegen: number;
  energyCostMult: number;
  enemySpeedMult: number;
  enemyVisionMult: number;
  enemyCooldownMult: number;
  hazardSpeedMult: number;
  coyoteMult: number;
}

export const DIFFICULTY_PROFILES: Record<'normal' | 'hard' | 'nightmare', DifficultyProfile> = {
  normal: {
    label: 'NORMAL',
    tagline: 'Balanced introduction to the protocol',
    accent: '#38bdf8',
    maxEnergy: 100,
    energyRegen: 22,
    energyCostMult: 1.0,
    enemySpeedMult: 1.0,
    enemyVisionMult: 1.0,
    enemyCooldownMult: 1.0,
    hazardSpeedMult: 1.0,
    coyoteMult: 1.0,
  },
  hard: {
    label: 'HARD',
    tagline: 'Faster hazards, sharper AI, tighter energy',
    accent: '#f59e0b',
    maxEnergy: 85,
    energyRegen: 16,
    energyCostMult: 1.16,
    enemySpeedMult: 1.2,
    enemyVisionMult: 1.14,
    enemyCooldownMult: 0.84,
    hazardSpeedMult: 1.22,
    coyoteMult: 0.82,
  },
  nightmare: {
    label: 'NIGHTMARE',
    tagline: 'Zero mercy. Master every mechanic or shatter.',
    accent: '#f43f5e',
    maxEnergy: 72,
    energyRegen: 12,
    energyCostMult: 1.32,
    enemySpeedMult: 1.38,
    enemyVisionMult: 1.28,
    enemyCooldownMult: 0.68,
    hazardSpeedMult: 1.42,
    coyoteMult: 0.68,
  },
};

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'FIRST_BREACH', title: 'First Breach', description: 'Complete any chapter.' },
  { id: 'UNTOUCHABLE', title: 'Zero Fault', description: 'Clear a chapter with 0 deaths.' },
  { id: 'SPEEDRUNNER', title: 'Signal Runner', description: 'Clear any chapter in under 45 seconds.' },
  { id: 'ARCHIVIST', title: 'Memory Archivist', description: 'Collect every fragment in a chapter.' },
  { id: 'OBSERVER_SLAYER', title: 'Protocol Broken', description: 'Defeat The Observer (Phase IV).' },
  { id: 'HARD_CLEAR', title: 'Hardened Core', description: 'Clear a chapter on HARD difficulty.' },
  { id: 'NIGHTMARE_WALKER', title: 'Nightmare Protocol', description: 'Clear a chapter on NIGHTMARE difficulty.' },
  { id: 'WALL_DANCER', title: 'Kinetic Ghost', description: 'Chain wall-jumps cleanly through danger.' },
];

export const ABILITY_ORDER: AbilityId[] = ['rewind', 'freeze', 'gravity', 'dimension'];

export const TOTAL_LEVELS = 5;

export const DIMENSION_LABELS: Record<Dimension, string> = {
  A: 'ECHO',
  B: 'NULL',
};

export const LEVEL_THEMES: Record<string, LevelTheme> = {
  awakening: {
    id: 'awakening',
    skyTopA: '#08111b',
    skyBotA: '#132434',
    fogA: 'rgba(56, 189, 248, 0.06)',
    accentA: '#38bdf8',
    accentSecondaryA: '#34d399',
    skyTopB: '#160d18',
    skyBotB: '#2a1829',
    fogB: 'rgba(245, 158, 11, 0.06)',
    accentB: '#f59e0b',
    accentSecondaryB: '#fb7185',
  },
  brokenTime: {
    id: 'brokenTime',
    skyTopA: '#09101a',
    skyBotA: '#1a2738',
    fogA: 'rgba(103, 232, 249, 0.065)',
    accentA: '#22d3ee',
    accentSecondaryA: '#fbbf24',
    skyTopB: '#15101e',
    skyBotB: '#2c1e34',
    fogB: 'rgba(251, 191, 36, 0.065)',
    accentB: '#fbbf24',
    accentSecondaryB: '#f43f5e',
  },
  inversion: {
    id: 'inversion',
    skyTopA: '#07131a',
    skyBotA: '#112c38',
    fogA: 'rgba(45, 212, 191, 0.065)',
    accentA: '#2dd4bf',
    accentSecondaryA: '#818cf8',
    skyTopB: '#190f1d',
    skyBotB: '#2e1a36',
    fogB: 'rgba(232, 121, 249, 0.055)',
    accentB: '#f59e0b',
    accentSecondaryB: '#fb7185',
  },
  twoWorlds: {
    id: 'twoWorlds',
    skyTopA: '#08121f',
    skyBotA: '#14263b',
    fogA: 'rgba(56, 189, 248, 0.07)',
    accentA: '#38bdf8',
    accentSecondaryA: '#34d399',
    skyTopB: '#1d1016',
    skyBotB: '#331c27',
    fogB: 'rgba(251, 113, 133, 0.075)',
    accentB: '#fb7185',
    accentSecondaryB: '#f59e0b',
  },
  observer: {
    id: 'observer',
    skyTopA: '#070e17',
    skyBotA: '#122031',
    fogA: 'rgba(56, 189, 248, 0.075)',
    accentA: '#38bdf8',
    accentSecondaryA: '#f43f5e',
    skyTopB: '#190d14',
    skyBotB: '#311722',
    fogB: 'rgba(244, 63, 94, 0.08)',
    accentB: '#f59e0b',
    accentSecondaryB: '#f43f5e',
  },
};

export const ENDING_LOG = [
  {
    speaker: 'ARCHIVE CORE',
    text: 'Containment loop terminated. Subject 09 is no longer bounded to the chamber.',
  },
  {
    speaker: 'MEMORY FRAGMENT 00',
    text: 'You built this sanctuary to preserve the people you could not save. Then you hid yourself inside it so you would never wake up alone.',
  },
  {
    speaker: 'THE OBSERVER',
    text: 'I was only supposed to keep the doors shut. I did not expect the architect to forget the way out.',
  },
  {
    speaker: 'ECHO-09',
    text: 'The simulation was never broken. It was just waiting for me to remember why I pressed Pause.',
  },
];

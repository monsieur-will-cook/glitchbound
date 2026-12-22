export type Dimension = 'A' | 'B';
export type PhaseFilter = 'both' | 'A' | 'B';
/** 1 = normal down, -1 = inverted up, 'left' = wall gravity left, 'right' = wall gravity right */
export type GravityDir = 1 | -1;
export type GravityAxis = 'down' | 'up' | 'left' | 'right';
export type AbilityId = 'rewind' | 'freeze' | 'gravity' | 'dimension';

export type GameScreen = 'title' | 'playing' | 'paused' | 'level_complete' | 'ending';

export type QualityPreset = 'auto' | 'high' | 'performance';
export type TouchMode = 'auto' | 'on' | 'off';
export type TouchSize = 'compact' | 'normal' | 'large';
export type TouchOffset = 'low' | 'raised';
export type Difficulty = 'normal' | 'hard' | 'nightmare';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PlatformKind = 'solid' | 'crumble' | 'bridge' | 'pillar' | 'glass';

export interface PlatformDef extends Rect {
  id: string;
  phase?: PhaseFilter;
  kind?: PlatformKind;
  /** If true, crumbling platform shakes and breaks shortly after player touches it */
  crumbleDelay?: number;
}

export interface MovingPlatformDef {
  id: string;
  w: number;
  h: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  speed: number;
  phase?: PhaseFilter;
  pauseAtEnd?: number;
}

export type HazardType =
  | 'spikes'
  | 'laser'
  | 'pulse_wall'
  | 'rotating_laser'
  | 'crusher'
  | 'electric'
  | 'moving_spikes'
  | 'energy_field';

export interface HazardDef extends Rect {
  id: string;
  type: HazardType;
  orientation?: 'up' | 'down' | 'left' | 'right';
  phase?: PhaseFilter;
  /** Optional cycle timer for laser / electric / crusher hazards */
  cyclePeriod?: number;
  activeDuration?: number;
  cycleOffset?: number;
  /** Rotating laser arm length & angular speed (rad/s) */
  radius?: number;
  angularSpeed?: number;
  /** Start angle in radians for rotating_laser */
  startAngle?: number;
  /** Travel span for moving_spikes or crusher piston */
  travelX?: number;
  travelY?: number;
  moveSpeed?: number;
  /** Optional human-readable death feedback name */
  label?: string;
}

export interface RechargeStationDef {
  id: string;
  x: number;
  y: number;
  phase?: PhaseFilter;
}

export interface GravityZoneDef extends Rect {
  id: string;
  phase?: PhaseFilter;
  label?: string;
  /** Optional forced/supported sideways gravity orientation inside this field */
  direction?: GravityAxis;
  allowSideways?: boolean;
}

export interface SwitchDef extends Rect {
  id: string;
  targetDoorId: string;
  phase?: PhaseFilter;
  stayOpen?: boolean;
  /** If true, activates a strike against The Observer boss */
  bossRelay?: boolean;
}

export interface DoorDef extends Rect {
  id: string;
  phase?: PhaseFilter;
  /** If true, opens in dimension B automatically without a switch */
  openInDimensionB?: boolean;
  label?: string;
}

export interface FragmentDef {
  id: string;
  x: number;
  y: number;
  phase?: PhaseFilter;
  title: string;
  /** Optional hidden/secret collectible in an off-path alcove */
  secret?: boolean;
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
  gravity?: GravityDir;
}

export interface TerminalDef {
  id: string;
  x: number;
  y: number;
  speaker: string;
  message: string;
  phase?: PhaseFilter;
}

export interface SignHintDef {
  x: number;
  y: number;
  text: string;
  keyBadge?: string;
  phase?: PhaseFilter;
}

export type ObserverState =
  | 'PATROL'
  | 'DETECT'
  | 'INVESTIGATE'
  | 'CHASE'
  | 'ATTACK'
  | 'RETREAT'
  | 'SEARCH'
  | 'RECOVERY'
  | 'RETURN';
export type EnemyArchetype = 'sentinel' | 'phantom' | 'chrono';

export interface ObserverDef {
  id: string;
  x: number;
  y: number;
  patrolA: Vec2;
  patrolB: Vec2;
  speed: number;
  visionRange: number;
  phase: PhaseFilter;
  /** Enemy archetype: sentinel (patrol beam), phantom (dimension shifter), chrono (temporal reactor) */
  archetype?: EnemyArchetype;
  /** In level 05 the Hunter Observer adapts across dimensions after a delay */
  adaptive?: boolean;
}

export interface ObserverRuntime {
  def: ObserverDef;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  targetDir: 1 | -1;
  state: ObserverState;
  stateTimer: number;
  detectProgress: number; // 0..1
  attackCooldown: number;
  lastKnownPlayer: Vec2 | null;
  activePhase: PhaseFilter;
  phaseShiftTimer: number;
  blinkCooldown: number;
  chronoSurgeTimer: number;
  beamTarget: Vec2 | null;
  pulsePhase: number;
  frozen: boolean;
}

export interface BossProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: PhaseFilter;
}

export type BossPhase = 1 | 2 | 3 | 4;

export interface BossDef {
  id: string;
  name: string;
  arena: Rect;
  centerX: number;
  centerY: number;
  maxHp: number;
  relaySwitchIds: string[];
}

export interface BossRuntime {
  def: BossDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  phase: BossPhase;
  active: boolean;
  defeated: boolean;
  defeatTimer: number;
  vulnerableTimer: number;
  hurtFlash: number;
  stateTimer: number;
  attackCooldown: number;
  attackPattern: 'sweep' | 'volley' | 'shockwave' | 'dual_sweep' | 'chrono_volley' | 'idle';
  dimensionTimer: number;
  gravityPulseTimer: number;
  forcedGravity: GravityAxis | null;
  beamTarget: Vec2 | null;
  beamTargetB?: Vec2 | null;
  beamActive: boolean;
  beamTelegraph: number;
  activePhase: PhaseFilter;
  projectiles: BossProjectile[];
  pulsePhase: number;
  frozen: boolean;
  hitRelayIds: string[];
  /** Optional brief vulnerability/recovery window after major attacks */
  recoveryTimer?: number;
}

export interface LevelTheme {
  id: string;
  skyTopA: string;
  skyBotA: string;
  fogA: string;
  accentA: string;
  accentSecondaryA: string;
  skyTopB: string;
  skyBotB: string;
  fogB: string;
  accentB: string;
  accentSecondaryB: string;
}

export interface CrateDef {
  id: string;
  x: number;
  y: number;
  size: number;
  phase?: PhaseFilter;
  /** Optional override restitution (0..0.8) */
  bounce?: number;
}

export interface CrateRuntime {
  def: CrateDef;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  rotZ: number;
  angVel: number;
  grounded: boolean;
  gravityDir: GravityDir;
  /** Subtle flash when hit or bounced */
  impactFlash: number;
  bounce?: number;
}

export interface LevelDef {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  worldWidth: number;
  worldHeight: number;
  spawn: Vec2;
  spawnGravity?: GravityDir;
  exit: Rect & { requiredSwitches?: string[]; requiresBossDefeat?: boolean };
  abilities: AbilityId[];
  /** If true, player can invert gravity anywhere, otherwise only inside gravity zones */
  freeGravity?: boolean;
  theme: LevelTheme;
  platforms: PlatformDef[];
  movingPlatforms: MovingPlatformDef[];
  hazards: HazardDef[];
  gravityZones: GravityZoneDef[];
  switches: SwitchDef[];
  doors: DoorDef[];
  fragments: FragmentDef[];
  checkpoints: CheckpointDef[];
  terminals: TerminalDef[];
  observers: ObserverDef[];
  crates?: CrateDef[];
  rechargeStations?: RechargeStationDef[];
  boss?: BossDef;
  hints: SignHintDef[];
  ambientPropSeed: number;
}

export type PlayerAnimState = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'glitch' | 'dead';

export interface PlayerRuntime {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  gravity: GravityDir;
  gravityAxis: GravityAxis;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  anim: PlayerAnimState;
  animTime: number;
  walkDistance: number;
  footstepAccum: number;
  landingTimer: number;
  scaleX: number;
  scaleY: number;
  glitchAnimTimer: number;
  deathTimer: number;
  respawnInvuln: number;
  /** Wall-slide & wall-jump state */
  wallContact: -1 | 0 | 1;
  wallCoyoteTimer: number;
  wallCoyoteDir: -1 | 0 | 1;
  wallJumpLockTimer: number;
  wallSliding: boolean;
  scarf: Vec2[];
}

export interface MovingPlatformRuntime {
  def: MovingPlatformDef;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  progress: number; // 0..1
  dir: 1 | -1;
  pauseTimer: number;
}

export interface CrumbleRuntime {
  id: string;
  state: 'intact' | 'shaking' | 'broken';
  timer: number;
}

export interface WorldSnapshot {
  time: number;
  playerX: number;
  playerY: number;
  playerVx: number;
  playerVy: number;
  playerGravity: GravityDir;
  playerGravityAxis?: GravityAxis;
  dimension: Dimension;
  moving: Array<{ progress: number; dir: 1 | -1; pauseTimer: number }>;
  crumbles: Array<{ id: string; state: 'intact' | 'shaking' | 'broken'; timer: number }>;
  observers: Array<{
    x: number;
    y: number;
    state: ObserverState;
    targetDir: 1 | -1;
    detectProgress: number;
    activePhase: PhaseFilter;
  }>;
  crates?: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotZ: number;
    angVel: number;
    gravityDir: GravityDir;
  }>;
  hazardClock: number;
}

export interface AudioSettings {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  muted: boolean;
}

export interface GameSettings {
  audio: AudioSettings;
  quality: QualityPreset;
  touchMode: TouchMode;
  touchSize?: TouchSize;
  touchOffset?: TouchOffset;
  difficulty: Difficulty;
}

export interface LevelProgressRecord {
  completed: boolean;
  bestTime: number | null;
  bestDeaths: number | null;
  bestDifficulty: Difficulty | null;
  fragmentsCollected: string[];
  checkpointId: string | null;
}

export interface SaveData {
  version: number;
  unlockedLevel: number; // 1..5
  lastPlayedLevel: number; // 1..5
  totalDeaths: number;
  achievements: string[];
  levels: Record<number, LevelProgressRecord>;
  settings: GameSettings;
}

export interface AbilityHUDState {
  id: AbilityId;
  unlocked: boolean;
  active: boolean;
  cooldownRatio: number; // 0 = ready, 1 = full cooldown
  remainingSec: number;
  availableHere: boolean; // e.g. gravity zone check
}

export interface ActiveTerminalMessage {
  id: string;
  speaker: string;
  message: string;
}

export interface LevelCompleteStats {
  levelId: number;
  levelCode: string;
  levelTitle: string;
  clearTime: number;
  bestTime: number;
  isNewBest: boolean;
  fragmentsCollected: number;
  fragmentsTotal: number;
  deaths: number;
  hasNextLevel: boolean;
  difficulty: Difficulty;
  rank: 'S' | 'A' | 'B' | 'C';
  newAchievements: string[];
}

export interface BossHUDState {
  name: string;
  hp: number;
  maxHp: number;
  phase: BossPhase;
  defeated: boolean;
  attackPattern: BossRuntime['attackPattern'];
}

export interface HUDSnapshot {
  screen: GameScreen;
  levelId: number;
  levelCode: string;
  levelTitle: string;
  difficulty: Difficulty;
  dimension: Dimension;
  gravity: GravityDir;
  gravityAxis: GravityAxis;
  inGravityZone: boolean;
  sidewaysGravityHere: boolean;
  wallSliding: boolean;
  fragmentsCollected: number;
  fragmentsTotal: number;
  deaths: number;
  lastDeathCause: string | null;
  deathFlash: number; // 0..1
  energy: number;
  maxEnergy: number;
  recharging: boolean;
  elapsed: number;
  checkpointReached: boolean;
  checkpointFlash: number;
  abilities: AbilityHUDState[];
  activeTerminal: ActiveTerminalMessage | null;
  completeStats: LevelCompleteStats | null;
  observerAlert: 'none' | 'detect' | 'chase' | 'attack';
  boss: BossHUDState | null;
  bossBanner: string | null;
  timeFrozen: boolean;
  rewinding: boolean;
  rewindCharge: number; // 0..1
  exitLocked: boolean;
  progressRatio: number; // 0..1 horizontal progress
}

export interface InputState {
  left: boolean;
  right: boolean;
  upHeld?: boolean;
  downHeld?: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  rewindHeld: boolean;
  freezeJustPressed: boolean;
  gravityJustPressed: boolean;
  dimensionJustPressed: boolean;
  pauseJustPressed: boolean;
  restartJustPressed: boolean;
}

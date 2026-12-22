import { createObserverRuntime, stepObserverAI } from './ai';
import { AudioManager } from './audio';
import { createBossRuntime, damageBossByRelay, stepBossAI } from './boss';
import {
  ABILITY_CONFIG,
  ABILITY_ORDER,
  DIFFICULTY_PROFILES,
  PHYSICS,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  TOTAL_LEVELS,
} from './constants';
import { getLevelById } from './levels';
import { ParticlePool } from './particles';
import {
  computeHorizontalVelocity,
  detectWallContact,
  getHazardDisplayName,
  getMovingHazardRect,
  getRotatingLaserSegment,
  isHazardActive,
  isPhaseActive,
  nudgeOutOfSolids,
  pointInRect,
  rectsOverlap,
  resolvePlayerCratePush,
  resolvePlayerMotion4Way,
  segmentIntersectsRect,
  stepCratePhysics,
} from './physics';
import { GlitchboundRenderer3D } from './renderer3d';
import {
  canActivateExit,
  canActivateGravityShift,
  computeCompletionUpdate,
  cycleGravityAxis,
  isAbilityUnlocked,
  RewindBuffer,
  toggleDimension,
} from './rules';
import { loadSaveData, persistSaveData } from './save';
import type {
  AbilityHUDState,
  AbilityId,
  ActiveTerminalMessage,
  BossRuntime,
  CrateRuntime,
  CrumbleRuntime,
  Dimension,
  GameScreen,
  GameSettings,
  GravityDir,
  HUDSnapshot,
  InputState,
  LevelCompleteStats,
  LevelDef,
  MovingPlatformRuntime,
  ObserverRuntime,
  PlatformDef,
  PlayerRuntime,
  Rect,
  SaveData,
  WorldSnapshot,
} from './types';

function createInitialScarf(x: number, y: number): Array<{ x: number; y: number }> {
  return Array.from({ length: 5 }, (_, i) => ({ x: x - i * 5, y }));
}

function isLowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency;
  if (typeof mem === 'number' && mem <= 3.5) return true;
  if (typeof cores === 'number' && cores <= 4) return true;
  return false;
}

export class GlitchboundEngine {
  private container: HTMLElement;
  private renderer3d: GlitchboundRenderer3D;
  private particles = new ParticlePool(180);
  private rewindBuffer = new RewindBuffer();
  private audio: AudioManager;

  private rafId: number | null = null;
  private timeoutId: number | null = null;
  private disposed = false;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private snapshotAccum = 0;
  private physicsAccum = 0;
  private rewindPopAccum = 0;
  private rewindAudioAccum = 0;
  private resizeObserver: ResizeObserver | null = null;
  private qualityPerf = false;

  private save: SaveData;
  private screen: GameScreen = 'title';
  private level: LevelDef;
  private player: PlayerRuntime;
  private dimension: Dimension = 'A';
  private movingPlatforms: MovingPlatformRuntime[] = [];
  private crumbles: CrumbleRuntime[] = [];
  private observers: ObserverRuntime[] = [];
  private crates: CrateRuntime[] = [];
  private platformById = new Map<string, PlatformDef>();
  private crumbleMapCache = new Map<string, CrumbleRuntime>();
  private worldSolidsCache: Rect[] = [];
  private playerSolidsCache: Rect[] = [];
  private crateOtherSolidsCache: Rect[] = [];
  private movingRectCache: Rect[] = [];
  private boss: BossRuntime | null = null;
  private bossBanner: string | null = null;
  private bossBannerTimer = 0;
  private collectedFragments = new Set<string>();
  private activeSwitches = new Set<string>();
  private activatedCheckpoints = new Set<string>();
  private checkpointPos: { x: number; y: number; gravity: GravityDir } = { x: 100, y: 540, gravity: 1 };

  private hazardClock = 0;
  private worldTime = 0;
  private elapsed = 0;
  private deaths = 0;
  private lastDeathCause: string | null = null;
  private deathFlash = 0;
  private wallJumpCount = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private glitchIntensity = 0;
  private dimShiftPulse = 0;
  private freezeFlash = 0;
  private checkpointFlash = 0;

  // Resource management (energy system scaled by difficulty)
  private energy = 100;
  private maxEnergy = 100;
  private recharging = false;

  // Ability timers
  private freezeRemaining = 0;
  private freezeCooldown = 0;
  private gravityCooldown = 0;
  private dimensionCooldown = 0;
  private rewinding = false;

  // Terminal message state
  private activeTerminal: ActiveTerminalMessage | null = null;
  private dismissedTerminalIds = new Set<string>();
  private lastShownTerminalId: string | null = null;

  private completeStats: LevelCompleteStats | null = null;

  // Input tracking
  private heldKeys = new Set<string>();
  private touchHeld = {
    left: false,
    right: false,
    jump: false,
    rewind: false,
  };
  private queuedJumpPress = false;
  private queuedJumpRelease = false;
  private queuedFreeze = false;
  private queuedGravity = false;
  private queuedDimension = false;
  private queuedPause = false;
  private queuedRestart = false;

  private onHUDUpdate: (hud: HUDSnapshot) => void;
  private onSaveUpdate: (save: SaveData) => void;

  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;
  private handleVisibilityBound: () => void;
  private handleFirstPointerBound: () => void;

  constructor(
    container: HTMLElement,
    onHUDUpdate: (hud: HUDSnapshot) => void,
    onSaveUpdate: (save: SaveData) => void
  ) {
    this.container = container;
    this.onHUDUpdate = onHUDUpdate;
    this.onSaveUpdate = onSaveUpdate;

    this.save = loadSaveData();
    this.audio = new AudioManager(this.save.settings.audio);
    this.renderer3d = new GlitchboundRenderer3D(container);
    this.applyQualitySetting();

    this.level = getLevelById(1);
    this.player = this.makePlayer(this.level.spawn.x, this.level.spawn.y, this.level.spawnGravity ?? 1);
    this.loadLevel(1, false);

    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleBlurBound = this.clearHeldInputs.bind(this);
    this.handleVisibilityBound = () => {
      if (document.hidden) {
        this.clearHeldInputs();
      } else {
        this.lastTimestamp = performance.now();
        this.physicsAccum = 0;
      }
    };
    this.handleFirstPointerBound = () => {
      this.audio.unlock();
    };

    window.addEventListener('keydown', this.handleKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);
    window.addEventListener('pointerdown', this.handleFirstPointerBound, { once: true });

    this.resizeObserver = new ResizeObserver(() => this.renderer3d.resize());
    this.resizeObserver.observe(this.container);

    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const lvlParam = Number(params.get('level'));
        const startId = Number.isFinite(lvlParam) && lvlParam >= 1 && lvlParam <= TOTAL_LEVELS ? lvlParam : 1;
        this.startLevel(startId, false, false);
      } else {
        this.syncBodyDataset();
        this.emitHUD();
      }
    } catch {
      this.syncBodyDataset();
      this.emitHUD();
    }

    this.startLoop();
  }

  public destroy(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);
    window.removeEventListener('pointerdown', this.handleFirstPointerBound);
    this.resizeObserver?.disconnect();
    this.renderer3d.dispose();
    this.audio.dispose();
  }

  private applyQualitySetting(): void {
    const q = this.save.settings.quality;
    this.qualityPerf = q === 'performance' ? true : q === 'high' ? false : isLowEndDevice();
    this.particles.setPerformanceMode(this.qualityPerf);
  }

  private makePlayer(x: number, y: number, gravity: GravityDir): PlayerRuntime {
    return {
      x,
      y,
      w: PLAYER_WIDTH,
      h: PLAYER_HEIGHT,
      vx: 0,
      vy: 0,
      facing: 1,
      gravity,
      gravityAxis: gravity === -1 ? 'up' : 'down',
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      anim: 'idle',
      animTime: 0,
      walkDistance: 0,
      footstepAccum: 0,
      landingTimer: 0,
      scaleX: 1,
      scaleY: 1,
      glitchAnimTimer: 0,
      deathTimer: 0,
      respawnInvuln: 0,
      wallContact: 0,
      wallCoyoteTimer: 0,
      wallCoyoteDir: 0,
      wallJumpLockTimer: 0,
      wallSliding: false,
      scarf: createInitialScarf(x + PLAYER_WIDTH * 0.5, y + 14),
    };
  }

  private getDifficultyProfile() {
    return DIFFICULTY_PROFILES[this.save.settings.difficulty ?? 'normal'];
  }

  private loadLevel(levelId: number, resumeCheckpoint: boolean): void {
    this.level = getLevelById(levelId);
    const diff = this.getDifficultyProfile();
    this.maxEnergy = diff.maxEnergy;
    this.energy = diff.maxEnergy;
    this.recharging = false;
    this.lastDeathCause = null;
    this.deathFlash = 0;
    this.wallJumpCount = 0;
    this.dimension = 'A';
    this.hazardClock = 0;
    this.elapsed = 0;
    this.deaths = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.glitchIntensity = 0.25;
    this.dimShiftPulse = 0;
    this.freezeFlash = 0;
    this.freezeRemaining = 0;
    this.freezeCooldown = 0;
    this.gravityCooldown = 0;
    this.dimensionCooldown = 0;
    this.rewinding = false;
    this.checkpointFlash = 0;
    this.activeTerminal = null;
    this.lastShownTerminalId = null;
    this.dismissedTerminalIds.clear();
    this.completeStats = null;
    this.rewindBuffer.clear();
    this.particles.clear();

    this.collectedFragments.clear();
    this.activeSwitches.clear();
    this.activatedCheckpoints.clear();

    const savedRec = this.save.levels[levelId];
    let spawnX = this.level.spawn.x;
    let spawnY = this.level.spawn.y;
    let spawnGrav: GravityDir = this.level.spawnGravity ?? 1;

    if (resumeCheckpoint && savedRec?.checkpointId) {
      const cp = this.level.checkpoints.find((c) => c.id === savedRec.checkpointId);
      if (cp) {
        spawnX = cp.x - PLAYER_WIDTH * 0.5;
        spawnY = cp.y - PLAYER_HEIGHT;
        spawnGrav = cp.gravity ?? 1;
        this.activatedCheckpoints.add(cp.id);
      }
    } else {
      const footX = spawnX + PLAYER_WIDTH * 0.5;
      let nearestFloorY: number | null = null;
      for (const p of this.level.platforms) {
        if (!isPhaseActive(p.phase, 'A')) continue;
        if (footX >= p.x && footX <= p.x + p.w && p.y >= spawnY && p.y <= spawnY + 120) {
          if (nearestFloorY === null || p.y < nearestFloorY) nearestFloorY = p.y;
        }
      }
      if (nearestFloorY !== null) {
        spawnY = nearestFloorY - PLAYER_HEIGHT;
      }
    }

    this.checkpointPos = { x: spawnX, y: spawnY, gravity: spawnGrav };
    this.player = this.makePlayer(spawnX, spawnY, spawnGrav);

    this.platformById.clear();
    for (const p of this.level.platforms) {
      this.platformById.set(p.id, p);
    }

    this.movingPlatforms = this.level.movingPlatforms.map((def) => ({
      def,
      x: def.ax,
      y: def.ay,
      prevX: def.ax,
      prevY: def.ay,
      progress: 0,
      dir: 1,
      pauseTimer: 0,
    }));
    this.movingRectCache = this.movingPlatforms.map((mp) => ({
      x: mp.x,
      y: mp.y,
      w: mp.def.w,
      h: mp.def.h,
    }));

    this.crumbles = this.level.platforms
      .filter((p) => p.kind === 'crumble')
      .map((p) => ({ id: p.id, state: 'intact', timer: 0 }));

    this.observers = this.level.observers.map((def) => createObserverRuntime(def));
    this.boss = this.level.boss ? createBossRuntime(this.level.boss) : null;
    this.bossBanner = null;
    this.bossBannerTimer = 0;

    this.crates = (this.level.crates ?? []).map((def) => ({
      def,
      x: def.x,
      y: def.y,
      w: def.size,
      h: def.size,
      vx: 0,
      vy: 0,
      rotZ: 0,
      angVel: 0,
      grounded: false,
      gravityDir: 1,
      impactFlash: 0,
      bounce: def.bounce ?? 0.32,
    }));

    this.audio.setBossMode(false, 1);
    this.audio.setWorldState(this.dimension, false);
  }

  // =========================================================================
  // PUBLIC API
  // =========================================================================

  public startNewGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.startLevel(1, false);
  }

  public continueGame(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    const targetId = Math.max(1, Math.min(TOTAL_LEVELS, this.save.lastPlayedLevel || this.save.unlockedLevel));
    this.startLevel(targetId, true);
  }

  public startLevel(levelId: number, resumeCheckpoint = false, unlockAudio = true): void {
    if (unlockAudio) this.audio.unlock();
    this.clearHeldInputs();
    this.loadLevel(levelId, resumeCheckpoint);
    this.save = {
      ...this.save,
      lastPlayedLevel: Math.max(1, Math.min(TOTAL_LEVELS, levelId)),
    };
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.screen = 'playing';
    this.syncBodyDataset();
    this.emitHUD();
  }

  public restartLevel(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.clearHeldInputs();
    this.loadLevel(this.level.id, false);
    this.screen = 'playing';
    this.syncBodyDataset();
    this.emitHUD();
  }

  public nextLevel(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    if (this.level.id < TOTAL_LEVELS) {
      this.startLevel(this.level.id + 1, false);
    } else {
      this.screen = 'ending';
      this.syncBodyDataset();
      this.emitHUD();
    }
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.audio.playUiClick();
      this.clearHeldInputs();
      this.screen = 'paused';
      this.syncBodyDataset();
      this.emitHUD();
    } else if (this.screen === 'paused') {
      this.audio.playUiClick();
      this.clearHeldInputs();
      this.screen = 'playing';
      this.syncBodyDataset();
      this.emitHUD();
    }
  }

  public returnToTitle(): void {
    this.audio.playUiClick();
    this.clearHeldInputs();
    this.loadLevel(1, false);
    this.screen = 'title';
    this.syncBodyDataset();
    this.emitHUD();
  }

  public dismissTerminal(): void {
    if (this.activeTerminal) {
      this.dismissedTerminalIds.add(this.activeTerminal.id);
      this.activeTerminal = null;
      this.emitHUD();
    }
  }

  public updateSettings(nextSettings: GameSettings): void {
    this.save = {
      ...this.save,
      settings: nextSettings,
    };
    persistSaveData(this.save);
    this.audio.updateSettings(nextSettings.audio);
    this.applyQualitySetting();
    this.onSaveUpdate(this.save);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const nextAudio = { ...this.save.settings.audio, muted: !this.save.settings.audio.muted };
    this.updateSettings({ ...this.save.settings, audio: nextAudio });
  }

  public replaceSave(nextSave: SaveData): void {
    this.save = nextSave;
    this.audio.updateSettings(nextSave.settings.audio);
    this.applyQualitySetting();
    this.onSaveUpdate(this.save);
  }

  public getSave(): SaveData {
    return this.save;
  }

  public setTouchLeft(active: boolean): void {
    this.audio.unlock();
    this.touchHeld.left = active;
  }

  public setTouchRight(active: boolean): void {
    this.audio.unlock();
    this.touchHeld.right = active;
  }

  public setTouchJump(active: boolean): void {
    this.audio.unlock();
    if (active && !this.touchHeld.jump) this.queuedJumpPress = true;
    if (!active && this.touchHeld.jump) this.queuedJumpRelease = true;
    this.touchHeld.jump = active;
  }

  public setTouchRewind(active: boolean): void {
    this.audio.unlock();
    this.touchHeld.rewind = active;
  }

  public triggerAbility(id: AbilityId): void {
    this.audio.unlock();
    if (this.screen !== 'playing') return;
    if (id === 'freeze') this.queuedFreeze = true;
    if (id === 'gravity') this.queuedGravity = true;
    if (id === 'dimension') this.queuedDimension = true;
  }

  // =========================================================================
  // INPUT HANDLING
  // =========================================================================

  private clearHeldInputs(): void {
    this.heldKeys.clear();
    this.touchHeld.left = false;
    this.touchHeld.right = false;
    this.touchHeld.jump = false;
    this.touchHeld.rewind = false;
    this.queuedJumpPress = false;
    this.queuedJumpRelease = false;
    this.queuedFreeze = false;
    this.queuedGravity = false;
    this.queuedDimension = false;
    this.queuedPause = false;
    this.queuedRestart = false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const gameKeys = [
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Space',
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyQ',
      'KeyE',
      'KeyR',
      'KeyF',
      'KeyP',
      'KeyM',
      'Escape',
      'Enter',
    ];
    if (gameKeys.includes(code)) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startNewGame();
      }
      return;
    }

    if (e.repeat) return;

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      this.queuedPause = true;
      return;
    }

    if (this.screen !== 'playing') return;

    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      if (!this.heldKeys.has(code)) this.queuedJumpPress = true;
    } else if (code === 'KeyE') {
      this.queuedFreeze = true;
    } else if (code === 'KeyR') {
      this.queuedGravity = true;
    } else if (code === 'KeyF') {
      this.queuedDimension = true;
    }

    this.heldKeys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      this.queuedJumpRelease = true;
    }
    this.heldKeys.delete(code);
  }

  private readInput(): InputState {
    const left =
      this.touchHeld.left || this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA');
    const right =
      this.touchHeld.right || this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD');
    const jumpHeld =
      this.touchHeld.jump ||
      this.heldKeys.has('Space') ||
      this.heldKeys.has('ArrowUp') ||
      this.heldKeys.has('KeyW');
    const rewindHeld = this.touchHeld.rewind || this.heldKeys.has('KeyQ');

    const input: InputState = {
      left,
      right,
      jumpHeld,
      jumpJustPressed: this.queuedJumpPress,
      jumpJustReleased: this.queuedJumpRelease,
      rewindHeld,
      freezeJustPressed: this.queuedFreeze,
      gravityJustPressed: this.queuedGravity,
      dimensionJustPressed: this.queuedDimension,
      pauseJustPressed: this.queuedPause,
      restartJustPressed: this.queuedRestart,
    };

    this.queuedJumpPress = false;
    this.queuedJumpRelease = false;
    this.queuedFreeze = false;
    this.queuedGravity = false;
    this.queuedDimension = false;
    this.queuedPause = false;
    this.queuedRestart = false;

    return input;
  }

  // =========================================================================
  // GAME LOOP (with software-WebGL afterDraw pacing!)
  // =========================================================================

  private startLoop(): void {
    const FIXED_STEP = 1 / 60;
    this.lastTimestamp = performance.now();
    const tick = () => {
      if (this.disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.lastTimestamp = performance.now();
        if (this.renderer3d.isSoftwareGl) {
          this.timeoutId = window.setTimeout(tick, 120);
        } else {
          this.rafId = requestAnimationFrame(tick);
        }
        return;
      }
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const frameDt = Math.min(Math.max(rawDt, 0), PHYSICS.FIXED_DT_MAX);

      if (this.renderer3d.isSoftwareGl) {
        this.update(frameDt);
        this.render(frameDt);
        this.timeoutId = this.renderer3d.afterDraw(tick);
      } else {
        // Fixed-timestep accumulator keeps jumps, physics & camera buttery-smooth on 60/90/120 Hz
        this.physicsAccum = Math.min(this.physicsAccum + frameDt, FIXED_STEP * 3);
        while (this.physicsAccum >= FIXED_STEP) {
          this.update(FIXED_STEP);
          this.physicsAccum -= FIXED_STEP;
        }
        this.render(frameDt);
        this.rafId = requestAnimationFrame(tick);
      }
    };

    if (this.renderer3d.isSoftwareGl) {
      this.timeoutId = window.setTimeout(tick, 16);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number): void {
    this.worldTime += dt;

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.glitchIntensity = Math.max(0, this.glitchIntensity - dt * 2.5);
    this.dimShiftPulse = Math.max(0, this.dimShiftPulse - dt * 2.1);
    this.freezeFlash = Math.max(0, this.freezeFlash - dt * 2.4);
    this.checkpointFlash = Math.max(0, this.checkpointFlash - dt * 0.9);

    const input = this.readInput();

    if (input.pauseJustPressed && (this.screen === 'playing' || this.screen === 'paused')) {
      this.togglePause();
      return;
    }

    if (this.screen === 'title') {
      this.player.anim = 'idle';
      this.player.animTime += dt;
      this.updateScarf(dt);
      this.particles.update(dt);
      // Settle title screen crates gently onto floor
      const titleSolids = this.collectSolidRects(false, this.worldSolidsCache);
      for (const c of this.crates) {
        stepCratePhysics(c as CrateRuntime & { bounce: number }, dt, titleSolids);
      }
      return;
    }

    if (this.screen !== 'playing') {
      this.particles.update(dt * 0.4);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.particles.update(dt * 0.3);
      return;
    }

    this.elapsed += dt;
    this.particles.update(dt);

    this.freezeCooldown = Math.max(0, this.freezeCooldown - dt);
    this.gravityCooldown = Math.max(0, this.gravityCooldown - dt);
    this.dimensionCooldown = Math.max(0, this.dimensionCooldown - dt);
    if (this.freezeRemaining > 0) {
      this.freezeRemaining = Math.max(0, this.freezeRemaining - dt);
      if (this.freezeRemaining === 0) {
        this.audio.setWorldState(this.dimension, false);
      }
    }

    if (this.player.anim === 'dead') {
      this.player.deathTimer += dt;
      if (this.player.deathTimer >= PHYSICS.RESPAWN_DELAY) {
        this.respawnPlayer();
      }
      this.emitHUDThrottled(dt);
      return;
    }

    const diff = this.getDifficultyProfile();
    if (this.deathFlash > 0) this.deathFlash = Math.max(0, this.deathFlash - dt * 1.45);

    // Recharge Station check & passive energy regeneration (softlock-free!)
    this.recharging = false;
    const pCenterX = this.player.x + this.player.w * 0.5;
    const pCenterY = this.player.y + this.player.h * 0.5;
    for (const rc of this.level.rechargeStations ?? []) {
      if (!isPhaseActive(rc.phase, this.dimension)) continue;
      if (Math.hypot(pCenterX - rc.x, pCenterY - (rc.y - 26)) < 58) {
        this.recharging = true;
        this.energy = Math.min(this.maxEnergy, this.energy + 95 * dt);
        break;
      }
    }
    if (!this.rewinding && !this.recharging) {
      this.energy = Math.min(this.maxEnergy, this.energy + diff.energyRegen * dt);
    }

    // TIME REWIND [Q] — consumes energy per second while reversing time!
    const rewindDrain = ABILITY_CONFIG.rewind.energyCostPerSec * diff.energyCostMult;
    const canRewind =
      isAbilityUnlocked(this.level, 'rewind') &&
      input.rewindHeld &&
      this.energy > (this.rewinding ? 0.5 : 8) &&
      (this.rewinding
        ? this.rewindBuffer.size > 0
        : this.rewindBuffer.fillRatio >= ABILITY_CONFIG.rewind.minActivateCharge);

    if (canRewind) {
      this.rewinding = true;
      this.energy = Math.max(0, this.energy - rewindDrain * dt);
      this.player.glitchAnimTimer = 0.14;
      this.glitchIntensity = Math.max(this.glitchIntensity, 0.18);
      this.rewindPopAccum += dt;
      this.rewindAudioAccum += dt;
      if (this.rewindAudioAccum >= 0.085) {
        this.rewindAudioAccum = 0;
        this.audio.playRewindTick();
      }
      const interval = ABILITY_CONFIG.rewind.snapshotInterval;
      while (this.rewindPopAccum >= interval) {
        this.rewindPopAccum -= interval;
        const snap = this.rewindBuffer.pop();
        if (snap) {
          this.applySnapshot(snap);
        } else {
          this.rewinding = false;
          break;
        }
      }
      this.updateScarf(dt);
      this.emitHUDThrottled(dt);
      return;
    } else {
      this.rewinding = false;
      this.rewindPopAccum = 0;
    }

    // TIME FREEZE [E] — energy gated
    const freezeCost = ABILITY_CONFIG.freeze.energyCost * diff.energyCostMult;
    if (
      input.freezeJustPressed &&
      isAbilityUnlocked(this.level, 'freeze') &&
      this.freezeCooldown <= 0 &&
      this.energy >= freezeCost
    ) {
      this.energy = Math.max(0, this.energy - freezeCost);
      this.freezeRemaining = ABILITY_CONFIG.freeze.duration;
      this.freezeCooldown = ABILITY_CONFIG.freeze.cooldown;
      this.freezeFlash = 0.85;
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.player.glitchAnimTimer = 0.24;
      this.audio.playFreeze();
      this.audio.setWorldState(this.dimension, true);
      this.particles.burst(
        this.player.x + this.player.w * 0.5,
        this.player.y + this.player.h * 0.5,
        18,
        '#67e8f9',
        60,
        240,
        0,
        'circle'
      );
      this.emitHUD();
    }

    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
      if (this.bossBannerTimer === 0) this.bossBanner = null;
    }

    // GRAVITY SHIFT [R] — supports normal, inverted, and sideways wall gravity in 4-way zones!
    const inGravZone = this.isPlayerInGravityZone();
    const allowSideways = this.isSidewaysGravityAllowed();
    const gravCost = ABILITY_CONFIG.gravity.energyCost * diff.energyCostMult;
    if (
      input.gravityJustPressed &&
      canActivateGravityShift(this.level, inGravZone, this.gravityCooldown) &&
      this.energy >= gravCost
    ) {
      this.energy = Math.max(0, this.energy - gravCost);
      const nextAxis = cycleGravityAxis(this.player.gravityAxis, allowSideways);
      this.player.gravityAxis = nextAxis;
      const nextGrav: GravityDir = nextAxis === 'up' ? -1 : 1;
      this.player.gravity = nextGrav;
      this.player.grounded = false;
      if (nextAxis === 'down' || nextAxis === 'up') {
        this.player.vy = nextGrav * 165;
      } else {
        this.player.vx = (nextAxis === 'right' ? 1 : -1) * 185;
      }
      this.player.scaleX = 0.82;
      this.player.scaleY = 1.2;
      this.player.glitchAnimTimer = 0.22;
      this.gravityCooldown = ABILITY_CONFIG.gravity.cooldown;
      this.trauma = Math.min(1, this.trauma + 0.22);

      // Invert gravity on nearby active crates for dramatic 3D physics reactions
      if (nextAxis === 'down' || nextAxis === 'up') {
        for (const c of this.crates) {
          if (!isPhaseActive(c.def.phase, this.dimension)) continue;
          c.gravityDir = nextGrav;
          c.grounded = false;
          c.vy = nextGrav * 110;
          c.angVel += (Math.random() - 0.5) * 4;
        }
      }

      this.audio.playGravityShift(nextGrav);
      this.particles.burst(
        this.player.x + this.player.w * 0.5,
        this.player.y + this.player.h * 0.5,
        14,
        '#2dd4bf',
        50,
        190,
        0,
        'line'
      );
      this.emitHUD();
    }

    // Safely return from sideways gravity when stepping outside a 4-way gravity field
    if ((this.player.gravityAxis === 'left' || this.player.gravityAxis === 'right') && !allowSideways) {
      this.player.gravityAxis = 'down';
      this.player.gravity = 1;
    }

    // DIMENSION SHIFT [F] with safe anti-crush pushout!
    const dimCost = ABILITY_CONFIG.dimension.energyCost * diff.energyCostMult;
    if (
      input.dimensionJustPressed &&
      isAbilityUnlocked(this.level, 'dimension') &&
      this.dimensionCooldown <= 0 &&
      this.energy >= dimCost
    ) {
      this.energy = Math.max(0, this.energy - dimCost);
      this.dimension = toggleDimension(this.dimension);
      this.dimensionCooldown = ABILITY_CONFIG.dimension.cooldown;
      this.glitchIntensity = 0.72;
      this.dimShiftPulse = 1.0;
      this.trauma = Math.min(1, this.trauma + 0.3);
      this.player.glitchAnimTimer = 0.25;

      // Prevent getting trapped inside newly materialized phase geometry
      const postShiftSolids = this.collectSolidRects(false);
      const nudged = nudgeOutOfSolids(this.player, postShiftSolids, 44);
      if (!nudged.stuck) {
        this.player.x = nudged.x;
        this.player.y = nudged.y;
      }

      this.audio.playDimensionShift(this.dimension);
      this.audio.setWorldState(this.dimension, this.freezeRemaining > 0);
      this.particles.burst(
        this.player.x + this.player.w * 0.5,
        this.player.y + this.player.h * 0.5,
        20,
        this.dimension === 'B' ? '#fb7185' : '#38bdf8',
        80,
        260,
        0.05,
        'square'
      );
      this.emitHUD();
    }

    const timeFrozen = this.freezeRemaining > 0;

    if (!timeFrozen) {
      this.hazardClock += dt * diff.hazardSpeedMult;
      this.updateMovingPlatforms(dt);
      this.updateCrumbles(dt);
    }

    // Static world solids (without crates, zero heap allocations!)
    const worldSolids = this.collectSolidRects(false, this.worldSolidsCache);

    // Step dynamic physics crates when not frozen
    if (!timeFrozen) {
      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        if (!isPhaseActive(c.def.phase, this.dimension)) continue;
        // Include other active crates for stacking using pooled array
        const otherSolids = this.crateOtherSolidsCache;
        otherSolids.length = 0;
        for (let s = 0; s < worldSolids.length; s++) otherSolids.push(worldSolids[s]);
        for (let j = 0; j < this.crates.length; j++) {
          if (i === j) continue;
          const other = this.crates[j];
          if (!isPhaseActive(other.def.phase, this.dimension)) continue;
          otherSolids.push(other);
        }
        const impact = stepCratePhysics(c as CrateRuntime & { bounce: number }, dt, otherSolids);
        if (impact > 0.25) {
          this.audio.playLand(impact * 0.7);
          this.particles.burst(
            c.x + c.w * 0.5,
            c.y + c.h,
            5,
            c.def.phase === 'B' ? '#fb7185' : '#f59e0b',
            30,
            110,
            0.25
          );
        }
        // Reset crate if knocked into the abyss
        if (c.y > this.level.worldHeight + 180 || c.y < -220) {
          c.x = c.def.x;
          c.y = c.def.y;
          c.vx = 0;
          c.vy = 0;
          c.rotZ = 0;
          c.angVel = 0;
          c.gravityDir = 1;
        }
      }
    }

    // Collect solids including active crates so player can stand/jump on crates!
    const playerSolids = this.collectSolidRects(true, this.playerSolidsCache);

    // Update player & push impulses against crates
    this.updatePlayer(dt, input, playerSolids, timeFrozen);

    this.checkWorldInteractions();
    this.updateObservers(dt, worldSolids, timeFrozen);

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= ABILITY_CONFIG.rewind.snapshotInterval) {
      this.snapshotAccum -= ABILITY_CONFIG.rewind.snapshotInterval;
      this.rewindBuffer.push(this.captureSnapshot());
    }

    this.updateScarf(dt);
    this.emitHUDThrottled(dt);
  }

  private collectSolidRects(includeCrates: boolean, target?: Rect[]): Rect[] {
    const solids = target ?? [];
    solids.length = 0;
    this.crumbleMapCache.clear();
    for (let i = 0; i < this.crumbles.length; i++) {
      const c = this.crumbles[i];
      this.crumbleMapCache.set(c.id, c);
    }

    for (let i = 0; i < this.level.platforms.length; i++) {
      const p = this.level.platforms[i];
      if (!isPhaseActive(p.phase, this.dimension)) continue;
      const c = this.crumbleMapCache.get(p.id);
      if (c && c.state === 'broken') continue;
      solids.push(p);
    }

    for (let i = 0; i < this.movingPlatforms.length; i++) {
      const mp = this.movingPlatforms[i];
      if (!isPhaseActive(mp.def.phase, this.dimension)) continue;
      const rect = this.movingRectCache[i];
      rect.x = mp.x;
      rect.y = mp.y;
      solids.push(rect);
    }

    for (let i = 0; i < this.level.doors.length; i++) {
      const d = this.level.doors[i];
      if (d.openInDimensionB && this.dimension === 'B') continue;
      let isOpen = false;
      for (let j = 0; j < this.level.switches.length; j++) {
        const s = this.level.switches[j];
        if (s.targetDoorId === d.id && this.activeSwitches.has(s.id)) {
          isOpen = true;
          break;
        }
      }
      if (!isOpen) solids.push(d);
    }

    if (includeCrates) {
      for (let i = 0; i < this.crates.length; i++) {
        const c = this.crates[i];
        if (!isPhaseActive(c.def.phase, this.dimension)) continue;
        solids.push(c);
      }
    }

    return solids;
  }

  private updateMovingPlatforms(dt: number): void {
    for (const mp of this.movingPlatforms) {
      mp.prevX = mp.x;
      mp.prevY = mp.y;
      if (mp.pauseTimer > 0) {
        mp.pauseTimer = Math.max(0, mp.pauseTimer - dt);
        continue;
      }
      const segLen = Math.max(1, Math.hypot(mp.def.bx - mp.def.ax, mp.def.by - mp.def.ay));
      const dProg = (mp.def.speed / segLen) * dt * mp.dir;
      mp.progress += dProg;
      if (mp.progress >= 1) {
        mp.progress = 1;
        mp.dir = -1;
        mp.pauseTimer = mp.def.pauseAtEnd ?? 0;
      } else if (mp.progress <= 0) {
        mp.progress = 0;
        mp.dir = 1;
        mp.pauseTimer = mp.def.pauseAtEnd ?? 0;
      }
      const t = mp.progress;
      const ease = t * t * (3 - 2 * t);
      mp.x = mp.def.ax + (mp.def.bx - mp.def.ax) * ease;
      mp.y = mp.def.ay + (mp.def.by - mp.def.ay) * ease;
    }
  }

  private updateCrumbles(dt: number): void {
    for (const c of this.crumbles) {
      if (c.state === 'shaking') {
        c.timer += dt;
        const p = this.platformById.get(c.id);
        const delay = p?.crumbleDelay ?? 0.65;
        if (c.timer >= delay) {
          c.state = 'broken';
          c.timer = 0;
          if (p) {
            this.particles.burst(p.x + p.w * 0.5, p.y + p.h * 0.5, 16, '#f59e0b', 40, 140, 0.55);
          }
        }
      } else if (c.state === 'broken') {
        c.timer += dt;
        if (c.timer >= PHYSICS.CRUMBLE_RESPAWN_DELAY) {
          c.state = 'intact';
          c.timer = 0;
        }
      }
    }
  }

  private updatePlayer(dt: number, input: InputState, solids: Rect[], timeFrozen: boolean): void {
    const p = this.player;
    p.animTime += dt;
    if (p.respawnInvuln > 0) p.respawnInvuln = Math.max(0, p.respawnInvuln - dt);
    if (p.glitchAnimTimer > 0) p.glitchAnimTimer = Math.max(0, p.glitchAnimTimer - dt);

    if (p.grounded) {
      const footCheck: Rect = {
        x: p.x + 2,
        y: p.gravity === 1 ? p.y + p.h : p.y - 4,
        w: p.w - 4,
        h: 4,
      };
      for (const mp of this.movingPlatforms) {
        if (!isPhaseActive(mp.def.phase, this.dimension)) continue;
        if (rectsOverlap(footCheck, { x: mp.x, y: mp.y, w: mp.def.w, h: mp.def.h })) {
          p.x += mp.x - mp.prevX;
          p.y += mp.y - mp.prevY;
          break;
        }
      }
    }

    if (p.landingTimer > 0) p.landingTimer = Math.max(0, p.landingTimer - dt);

    const axis = p.gravityAxis;
    const isSideways = axis === 'left' || axis === 'right';
    const moveDir: -1 | 0 | 1 = input.left === input.right ? 0 : input.left ? -1 : 1;
    if (moveDir !== 0) p.facing = moveDir;

    const diff = this.getDifficultyProfile();
    const effCoyote = PHYSICS.COYOTE_TIME * diff.coyoteMult;
    if (p.wallJumpLockTimer > 0) p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
    p.wallSliding = false;

    if (isSideways) {
      const gravSign = axis === 'right' ? 1 : -1;
      // Tangent movement along wall (up/down via Right/Left or W/S)
      p.vy = computeHorizontalVelocity(p.vy, moveDir === 0 ? 0 : (moveDir * -1 as -1 | 1), p.grounded, dt);
      if (p.grounded) p.coyoteTimer = effCoyote;
      else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

      if (input.jumpJustPressed) p.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vx = -PHYSICS.JUMP_VELOCITY * gravSign;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        this.audio.playJump();
      }
      p.vx += PHYSICS.GRAVITY * gravSign * dt;
      if (Math.abs(p.vx) > PHYSICS.MAX_FALL_SPEED) p.vx = Math.sign(p.vx) * PHYSICS.MAX_FALL_SPEED;
    } else {
      const effMoveDir = p.wallJumpLockTimer > 0 ? 0 : moveDir;
      p.vx = computeHorizontalVelocity(p.vx, effMoveDir, p.grounded, dt);

      if (p.grounded) {
        p.coyoteTimer = effCoyote;
        p.wallCoyoteTimer = 0;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
        p.wallContact = detectWallContact(p, solids, 3);
        if (p.wallContact !== 0) {
          p.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;
          p.wallCoyoteDir = p.wallContact;
        } else {
          p.wallCoyoteTimer = Math.max(0, p.wallCoyoteTimer - dt);
        }
      }

      if (input.jumpJustPressed) {
        p.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      } else {
        p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
      }

      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = -PHYSICS.JUMP_VELOCITY * p.gravity;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.scaleX = 0.82;
        p.scaleY = 1.2;
        this.audio.playJump();
        this.particles.burst(
          p.x + p.w * 0.5,
          p.gravity === 1 ? p.y + p.h : p.y,
          6,
          this.dimension === 'B' ? '#f43f5e' : '#38bdf8',
          25,
          95,
          0.1
        );
      } else if (p.jumpBufferTimer > 0 && !p.grounded && p.wallCoyoteTimer > 0 && p.wallCoyoteDir !== 0) {
        // Crisp Wall Jump launching diagonally off the wall face!
        p.vx = -p.wallCoyoteDir * PHYSICS.WALL_JUMP_VX;
        p.vy = -PHYSICS.WALL_JUMP_VY * p.gravity;
        p.facing = (-p.wallCoyoteDir) as 1 | -1;
        p.wallCoyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.wallJumpLockTimer = PHYSICS.WALL_JUMP_LOCK_TIME;
        p.scaleX = 0.78;
        p.scaleY = 1.22;
        this.wallJumpCount += 1;
        this.audio.playJump();
        this.particles.burst(
          p.wallCoyoteDir === 1 ? p.x + p.w : p.x,
          p.y + p.h * 0.5,
          9,
          '#67e8f9',
          40,
          150,
          0.08
        );
      }

      if (input.jumpJustReleased && p.vy * p.gravity < -80) {
        p.vy *= PHYSICS.JUMP_CUT_MULTIPLIER;
      }

      p.vy += PHYSICS.GRAVITY * p.gravity * dt;

      // Wall Slide: pressing toward a wall while descending slows fall cleanly with sparks
      const pressingIntoWall = p.wallContact !== 0 && moveDir === p.wallContact;
      if (!p.grounded && pressingIntoWall && p.vy * p.gravity > 0) {
        p.wallSliding = true;
        if (p.gravity === 1 && p.vy > PHYSICS.WALL_SLIDE_MAX_SPEED) {
          p.vy = PHYSICS.WALL_SLIDE_MAX_SPEED;
        } else if (p.gravity === -1 && p.vy < -PHYSICS.WALL_SLIDE_MAX_SPEED) {
          p.vy = -PHYSICS.WALL_SLIDE_MAX_SPEED;
        }
        if (Math.random() < 0.35) {
          this.particles.burst(
            p.wallContact === 1 ? p.x + p.w : p.x,
            p.y + p.h * 0.6,
            1,
            '#93c5fd',
            10,
            45,
            0.05
          );
        }
      }

      if (p.gravity === 1 && p.vy > PHYSICS.MAX_FALL_SPEED) p.vy = PHYSICS.MAX_FALL_SPEED;
      if (p.gravity === -1 && p.vy < -PHYSICS.MAX_FALL_SPEED) p.vy = -PHYSICS.MAX_FALL_SPEED;
    }

    // Apply push impulse to crates before resolving solid player block
    if (!timeFrozen && !isSideways) {
      const probe: Rect & { vx: number } = {
        x: p.x + p.vx * dt,
        y: p.y,
        w: p.w,
        h: p.h,
        vx: p.vx,
      };
      for (const c of this.crates) {
        if (!isPhaseActive(c.def.phase, this.dimension)) continue;
        resolvePlayerCratePush(probe, Object.assign(c, { bounce: c.def.bounce ?? 0.32 }), dt);
      }
    }

    const result = resolvePlayerMotion4Way(p, p.vx, p.vy, dt, axis, solids, p.grounded);
    p.x = result.x;
    p.y = result.y;
    p.vx = result.vx;
    p.vy = result.vy;
    p.grounded = result.grounded;

    if (result.landedImpact > 0.1) {
      p.scaleX = 1 + result.landedImpact * 0.24;
      p.scaleY = 1 - result.landedImpact * 0.22;
      p.landingTimer = 0.12;
      if (result.landedImpact > 0.65) {
        this.trauma = Math.min(1, this.trauma + 0.18);
      }
      this.audio.playLand(result.landedImpact);
      this.particles.burst(
        p.x + p.w * 0.5,
        p.gravity === 1 ? p.y + p.h : p.y,
        Math.round(3 + result.landedImpact * 6),
        '#cbd5e1',
        25,
        90,
        0.15
      );
    }

    if (p.grounded) {
      const footBox: Rect = {
        x: p.x + 2,
        y: p.gravity === 1 ? p.y + p.h : p.y - 4,
        w: p.w - 4,
        h: 5,
      };
      for (const c of this.crumbles) {
        if (c.state !== 'intact') continue;
        const pl = this.level.platforms.find((x) => x.id === c.id);
        if (pl && rectsOverlap(footBox, pl)) {
          c.state = 'shaking';
          c.timer = 0;
        }
      }
    }

    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);

    const speedAlongGround = isSideways ? Math.abs(p.vy) : Math.abs(p.vx);
    if (p.landingTimer > 0 && p.grounded) {
      p.anim = 'land';
    } else if (p.grounded && speedAlongGround > 20) {
      p.walkDistance += speedAlongGround * dt;
      p.footstepAccum += speedAlongGround * dt;
      if (p.footstepAccum >= 48) {
        p.footstepAccum = 0;
        this.audio.playFootstep();
      }
      p.anim = 'run';
    } else if (!p.grounded) {
      p.anim = (isSideways ? p.vx * (axis === 'right' ? 1 : -1) : p.vy * p.gravity) < 0 ? 'jump' : 'fall';
    } else {
      p.anim = 'idle';
    }

    if (p.y > this.level.worldHeight + 130 || p.y < -180) {
      this.killPlayer();
    }
  }

  private checkWorldInteractions(): void {
    const p = this.player;
    const pRect: Rect = { x: p.x, y: p.y, w: p.w, h: p.h };
    const px = p.x + p.w * 0.5;
    const py = p.y + p.h * 0.5;

    for (const f of this.level.fragments) {
      if (this.collectedFragments.has(f.id)) continue;
      if (!isPhaseActive(f.phase, this.dimension)) continue;
      if (Math.hypot(px - f.x, py - f.y) < 32) {
        this.collectedFragments.add(f.id);
        this.audio.playCollect();
        this.particles.burst(f.x, f.y, 16, '#38bdf8', 50, 180, -0.05, 'circle');
      }
    }

    for (const cp of this.level.checkpoints) {
      if (this.activatedCheckpoints.has(cp.id)) continue;
      if (Math.abs(px - cp.x) < 34 && Math.abs(p.y + p.h - cp.y) < 60) {
        this.activatedCheckpoints.add(cp.id);
        this.checkpointPos = {
          x: cp.x - PLAYER_WIDTH * 0.5,
          y: cp.y - PLAYER_HEIGHT,
          gravity: cp.gravity ?? 1,
        };
        this.checkpointFlash = 1.0;
        this.audio.playCheckpoint();
        this.particles.burst(cp.x, cp.y - 32, 16, '#34d399', 50, 170, -0.1);

        const rec = this.save.levels[this.level.id] ?? {
          completed: false,
          bestTime: null,
          bestDeaths: null,
          bestDifficulty: null,
          fragmentsCollected: [],
          checkpointId: null,
        };
        this.save = {
          ...this.save,
          levels: {
            ...this.save.levels,
            [this.level.id]: { ...rec, checkpointId: cp.id },
          },
        };
        persistSaveData(this.save);
        this.onSaveUpdate(this.save);
      }
    }

    // Switches can be pressed by the player OR by pushed physics crates!
    for (const s of this.level.switches) {
      if (!isPhaseActive(s.phase, this.dimension)) continue;
      const expandedSwitch: Rect = { x: s.x - 4, y: s.y - 10, w: s.w + 8, h: s.h + 14 };
      const playerHit = rectsOverlap(pRect, expandedSwitch);
      const crateHit = this.crates.some(
        (c) => isPhaseActive(c.def.phase, this.dimension) && rectsOverlap(c, expandedSwitch)
      );
      if (playerHit || crateHit) {
        if (!this.activeSwitches.has(s.id)) {
          this.activeSwitches.add(s.id);
          this.audio.playSwitch();
          this.trauma = Math.min(1, this.trauma + 0.14);
          this.particles.burst(s.x + s.w * 0.5, s.y, 12, '#34d399', 45, 160, 0.1);

          // Damage THE OBSERVER boss when activating a boss relay switch!
          if (s.bossRelay && this.boss && !this.boss.defeated) {
            const hit = damageBossByRelay(this.boss, s.id);
            if (hit.damaged) {
              this.hitstopTimer = 0.08;
              this.trauma = 0.85;
              this.glitchIntensity = 0.8;
              if (hit.defeated) {
                this.audio.playBossDefeat();
                this.audio.setBossMode(false, 1);
                this.bossBanner = 'CONTAINMENT BROKEN';
                this.bossBannerTimer = 3.2;
                this.particles.burst(this.boss.x, this.boss.y, 40, '#f43f5e', 120, 320, 0.15, 'square');
              } else {
                this.audio.playBossHit();
                this.audio.setBossMode(true, this.boss.phase);
                this.bossBanner =
                  hit.newPhase === 2
                    ? 'PHASE II — TEMPORAL FRACTURE'
                    : hit.newPhase === 3
                      ? 'PHASE III — DUALITY RIFT'
                      : 'PHASE IV — NIGHTMARE PROTOCOL';
                this.bossBannerTimer = 2.8;
                this.particles.burst(this.boss.x, this.boss.y, 26, '#fbbf24', 90, 260, 0.1, 'circle');
              }
            }
          }
        }
      }
    }

    let foundTerm: string | null = null;
    for (const t of this.level.terminals) {
      if (!isPhaseActive(t.phase, this.dimension)) continue;
      if (Math.abs(px - t.x) < 62 && Math.abs(py - (t.y - 26)) < 68) {
        foundTerm = t.id;
        if (this.lastShownTerminalId !== t.id && !this.dismissedTerminalIds.has(t.id)) {
          this.lastShownTerminalId = t.id;
          this.activeTerminal = {
            id: t.id,
            speaker: t.speaker,
            message: t.message,
          };
          this.audio.playTerminal();
        }
        break;
      }
    }
    if (!foundTerm && this.activeTerminal && !this.dismissedTerminalIds.has(this.activeTerminal.id)) {
      const tDef = this.level.terminals.find((x) => x.id === this.activeTerminal?.id);
      if (tDef && Math.abs(px - tDef.x) > 190) {
        this.activeTerminal = null;
      }
    }

    if (p.respawnInvuln <= 0) {
      const hurtBox: Rect = { x: p.x + 4, y: p.y + 4, w: p.w - 8, h: p.h - 8 };
      for (const h of this.level.hazards) {
        if (!isPhaseActive(h.phase, this.dimension)) continue;
        if (h.type === 'rotating_laser') {
          const seg = getRotatingLaserSegment(h, this.hazardClock);
          if (segmentIntersectsRect({ x: seg.cx, y: seg.cy }, { x: seg.tx, y: seg.ty }, hurtBox)) {
            this.killPlayer(getHazardDisplayName(h));
            return;
          }
          continue;
        }
        if (h.type === 'crusher' || h.type === 'moving_spikes') {
          const mRect = getMovingHazardRect(h, this.hazardClock);
          if (rectsOverlap(hurtBox, mRect)) {
            this.killPlayer(getHazardDisplayName(h));
            return;
          }
          continue;
        }
        if (!isHazardActive(h, this.hazardClock, this.dimension)) continue;
        if (rectsOverlap(hurtBox, h)) {
          this.killPlayer(getHazardDisplayName(h));
          return;
        }
      }
    }

    const bossCleared = !this.boss || this.boss.defeated;
    if (canActivateExit(this.level, this.activeSwitches, bossCleared) && rectsOverlap(pRect, this.level.exit)) {
      this.completeLevel();
    }
  }

  private updateObservers(dt: number, solids: Rect[], timeFrozen: boolean): void {
    const pRect: Rect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };
    const alive = this.player.anim !== 'dead' && this.player.respawnInvuln <= 0;
    const diff = this.getDifficultyProfile();

    for (const obs of this.observers) {
      const res = stepObserverAI(
        obs,
        dt,
        pRect,
        alive,
        this.dimension,
        solids,
        timeFrozen,
        this.rewinding,
        {
          speed: diff.enemySpeedMult,
          vision: diff.enemyVisionMult,
          cooldown: diff.enemyCooldownMult,
        }
      );
      if (res.enteredDetect) this.audio.playObserverDetect();
      if (res.firedAttack) {
        this.audio.playObserverAttack();
        this.trauma = Math.min(1, this.trauma + 0.28);
      }
      if (res.phaseAdapted || res.phantomBlinked) {
        if (obs.archetype === 'phantom') this.audio.playPhantomBlink();
        else this.audio.playDimensionShift(obs.activePhase === 'B' ? 'B' : 'A');
        this.particles.burst(obs.x, obs.y, 14, obs.archetype === 'phantom' ? '#e879f9' : '#f59e0b', 60, 180, 0);
      }
      if (res.chronoSurged) {
        this.particles.burst(obs.x, obs.y, 4, '#fbbf24', 20, 80, 0);
      }
      if (res.hitPlayer && alive) {
        const label =
          obs.archetype === 'phantom'
            ? 'PHANTOM AMBUSH'
            : obs.archetype === 'chrono'
              ? 'CHRONO STALKER'
              : 'SENTINEL BEAM';
        this.killPlayer(label);
        return;
      }
    }

    // Step THE OBSERVER multi-phase boss encounter
    if (this.boss) {
      const bRes = stepBossAI(this.boss, dt, pRect, alive, this.dimension, timeFrozen);
      if (bRes.enteredArena) {
        this.audio.setBossMode(true, 1);
        this.bossBanner = 'THE OBSERVER AWAKENS';
        this.bossBannerTimer = 2.8;
      }
      if (bRes.firedAttack) {
        this.audio.playObserverAttack();
        this.trauma = Math.min(1, this.trauma + 0.25);
      }
      if (bRes.shiftArenaDimension) {
        this.dimension = bRes.shiftArenaDimension;
        this.dimShiftPulse = 1.0;
        this.glitchIntensity = 0.6;
        this.audio.playDimensionShift(this.dimension);
        this.audio.setWorldState(this.dimension, timeFrozen);
        const nudged = nudgeOutOfSolids(this.player, this.collectSolidRects(false), 44);
        if (!nudged.stuck) {
          this.player.x = nudged.x;
          this.player.y = nudged.y;
        }
      }
      if (bRes.triggerGravityPulse) {
        const gAxis = bRes.triggerGravityPulse;
        this.player.gravityAxis = gAxis;
        this.player.gravity = gAxis === 'up' ? -1 : 1;
        this.player.grounded = false;
        this.audio.playGravityShift(this.player.gravity);
        this.trauma = Math.min(1, this.trauma + 0.28);
      }
      if (bRes.hitPlayer && alive) {
        this.killPlayer('THE OBSERVER');
      }
    }
  }

  private killPlayer(cause = 'VOID FALL'): void {
    if (this.player.anim === 'dead') return;
    this.deaths += 1;
    this.lastDeathCause = cause;
    this.deathFlash = 1.0;
    this.save = {
      ...this.save,
      totalDeaths: (this.save.totalDeaths ?? 0) + 1,
    };
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);
    this.player.anim = 'dead';
    this.player.deathTimer = 0;
    this.hitstopTimer = 0.055;
    this.trauma = 0.85;
    this.glitchIntensity = 0.95;
    this.audio.playDeath();
    this.particles.burst(
      this.player.x + this.player.w * 0.5,
      this.player.y + this.player.h * 0.5,
      24,
      '#fb7185',
      90,
      280,
      0.25,
      'square'
    );
    this.emitHUD();
  }

  private respawnPlayer(): void {
    this.dimension = 'A';
    this.freezeRemaining = 0;
    this.rewinding = false;
    this.rewindBuffer.clear();
    this.player = this.makePlayer(
      this.checkpointPos.x,
      this.checkpointPos.y,
      this.checkpointPos.gravity
    );
    this.player.respawnInvuln = PHYSICS.RESPAWN_INVULN;
    this.glitchIntensity = 0.45;
    this.audio.setBossMode(false, 1);
    this.audio.setWorldState('A', false);
    this.observers = this.level.observers.map((def) => createObserverRuntime(def));
    if (this.level.boss && this.boss && !this.boss.defeated) {
      this.boss = createBossRuntime(this.level.boss);
      for (const swId of this.level.boss.relaySwitchIds) {
        this.activeSwitches.delete(swId);
      }
    }
    this.crumbles.forEach((c) => {
      c.state = 'intact';
      c.timer = 0;
    });
  }

  private completeLevel(): void {
    this.audio.playLevelComplete();
    this.clearHeldInputs();

    const fragIds = Array.from(this.collectedFragments);
    const difficulty = this.save.settings.difficulty ?? 'normal';
    const bossDefeated = Boolean(this.boss?.defeated);
    const { nextSave, isNewBest, bestTime, rank, newAchievements } = computeCompletionUpdate(
      this.save,
      this.level.id,
      this.elapsed,
      fragIds,
      TOTAL_LEVELS,
      this.deaths,
      difficulty,
      this.level.fragments.length,
      bossDefeated,
      this.wallJumpCount
    );
    this.save = nextSave;
    persistSaveData(this.save);
    this.onSaveUpdate(this.save);

    this.completeStats = {
      levelId: this.level.id,
      levelCode: this.level.code,
      levelTitle: this.level.title,
      clearTime: this.elapsed,
      bestTime,
      isNewBest,
      fragmentsCollected: fragIds.length,
      fragmentsTotal: this.level.fragments.length,
      deaths: this.deaths,
      hasNextLevel: this.level.id < TOTAL_LEVELS,
      difficulty,
      rank,
      newAchievements,
    };

    this.screen = 'level_complete';
    this.syncBodyDataset();
    this.emitHUD();
  }

  private isPlayerInGravityZone(): boolean {
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + this.player.h * 0.5;
    for (const z of this.level.gravityZones) {
      if (!isPhaseActive(z.phase, this.dimension)) continue;
      if (pointInRect(cx, cy, z)) return true;
    }
    return false;
  }

  private isSidewaysGravityAllowed(): boolean {
    const cx = this.player.x + this.player.w * 0.5;
    const cy = this.player.y + this.player.h * 0.5;
    for (const z of this.level.gravityZones) {
      if (!isPhaseActive(z.phase, this.dimension)) continue;
      if (z.allowSideways && pointInRect(cx, cy, z)) return true;
    }
    return false;
  }

  private updateScarf(dt: number): void {
    const p = this.player;
    const anchorX = p.x + p.w * 0.5 - p.facing * 5;
    const anchorY = p.gravity === 1 ? p.y + 14 : p.y + p.h - 14;
    if (p.scarf.length === 0) return;

    p.scarf[0].x = anchorX;
    p.scarf[0].y = anchorY;
    const segLen = 5.5;

    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x -= p.facing * 45 * dt;
      cur.y += Math.sin(this.worldTime * 8 + i * 0.9) * 18 * dt + p.gravity * 24 * dt;

      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy);
      if (d > segLen) {
        cur.x = prev.x + (dx / d) * segLen;
        cur.y = prev.y + (dy / d) * segLen;
      }
    }
  }

  private captureSnapshot(): WorldSnapshot {
    return {
      time: this.elapsed,
      playerX: this.player.x,
      playerY: this.player.y,
      playerVx: this.player.vx,
      playerVy: this.player.vy,
      playerGravity: this.player.gravity,
      playerGravityAxis: this.player.gravityAxis,
      dimension: this.dimension,
      hazardClock: this.hazardClock,
      moving: this.movingPlatforms.map((m) => ({
        progress: m.progress,
        dir: m.dir,
        pauseTimer: m.pauseTimer,
      })),
      crumbles: this.crumbles.map((c) => ({ ...c })),
      observers: this.observers.map((o) => ({
        x: o.x,
        y: o.y,
        state: o.state,
        targetDir: o.targetDir,
        detectProgress: o.detectProgress,
        activePhase: o.activePhase,
      })),
      crates: this.crates.map((c) => ({
        x: c.x,
        y: c.y,
        vx: c.vx,
        vy: c.vy,
        rotZ: c.rotZ,
        angVel: c.angVel,
        gravityDir: c.gravityDir,
      })),
    };
  }

  private applySnapshot(s: WorldSnapshot): void {
    this.player.x = s.playerX;
    this.player.y = s.playerY;
    this.player.vx = s.playerVx;
    this.player.vy = s.playerVy;
    this.player.gravity = s.playerGravity;
    this.player.gravityAxis = s.playerGravityAxis ?? (s.playerGravity === -1 ? 'up' : 'down');
    this.dimension = s.dimension;
    this.hazardClock = s.hazardClock;

    s.moving.forEach((m, idx) => {
      const mp = this.movingPlatforms[idx];
      if (!mp) return;
      mp.progress = m.progress;
      mp.dir = m.dir;
      mp.pauseTimer = m.pauseTimer;
      const t = mp.progress;
      const ease = t * t * (3 - 2 * t);
      mp.x = mp.def.ax + (mp.def.bx - mp.def.ax) * ease;
      mp.y = mp.def.ay + (mp.def.by - mp.def.ay) * ease;
    });

    for (let i = 0; i < s.crumbles.length; i++) {
      const c = s.crumbles[i];
      const byIdx = this.crumbles[i];
      const target = byIdx && byIdx.id === c.id ? byIdx : this.crumbles.find((x) => x.id === c.id);
      if (target) {
        target.state = c.state;
        target.timer = c.timer;
      }
    }

    s.observers.forEach((o, idx) => {
      const obs = this.observers[idx];
      if (!obs) return;
      obs.x = o.x;
      obs.y = o.y;
      obs.state = o.state;
      obs.targetDir = o.targetDir;
      obs.detectProgress = o.detectProgress;
      obs.activePhase = o.activePhase;
    });

    s.crates?.forEach((cs, idx) => {
      const c = this.crates[idx];
      if (!c) return;
      c.x = cs.x;
      c.y = cs.y;
      c.vx = cs.vx;
      c.vy = cs.vy;
      c.rotZ = cs.rotZ;
      c.angVel = cs.angVel;
      c.gravityDir = cs.gravityDir;
    });
  }

  private render(dt: number): void {
    const bossCleared = !this.boss || this.boss.defeated;
    this.renderer3d.render(
      {
        level: this.level,
        player: this.player,
        dimension: this.dimension,
        movingPlatforms: this.movingPlatforms,
        crumbles: this.crumbles,
        observers: this.observers,
        crates: this.crates,
        boss: this.boss,
        collectedFragments: this.collectedFragments,
        activeSwitches: this.activeSwitches,
        activatedCheckpoints: this.activatedCheckpoints,
        exitUnlocked: canActivateExit(this.level, this.activeSwitches, bossCleared),
        hazardClock: this.hazardClock,
        worldTime: this.worldTime,
        timeFrozen: this.freezeRemaining > 0,
        freezeFlash: this.freezeFlash,
        rewinding: this.rewinding,
        glitchIntensity: this.glitchIntensity,
        dimShiftPulse: this.dimShiftPulse,
        trauma: this.trauma,
        particles: this.particles,
        isTitleScreen: this.screen === 'title',
        qualityPerf: this.qualityPerf,
      },
      dt
    );
  }

  private syncBodyDataset(): void {
    if (typeof document === 'undefined') return;
    const stateAttr =
      this.screen === 'title'
        ? 'title'
        : this.screen === 'playing'
          ? 'playing'
          : this.screen === 'paused'
            ? 'paused'
            : 'gameover';
    document.body.dataset.state = stateAttr;
    document.body.dataset.level = String(this.level.id);
    document.body.dataset.dimension = this.dimension;
  }

  private emitHUDThrottled(dt: number): void {
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHUD();
    }
  }

  private emitHUD(): void {
    const inGravZone = this.isPlayerInGravityZone();
    const abilities: AbilityHUDState[] = ABILITY_ORDER.map((id) => {
      const unlocked = isAbilityUnlocked(this.level, id);
      if (id === 'rewind') {
        return {
          id,
          unlocked,
          active: this.rewinding,
          cooldownRatio: 1 - this.rewindBuffer.fillRatio,
          remainingSec: this.rewindBuffer.fillRatio * ABILITY_CONFIG.rewind.maxDuration,
          availableHere: unlocked && this.rewindBuffer.fillRatio >= ABILITY_CONFIG.rewind.minActivateCharge,
        };
      }
      if (id === 'freeze') {
        return {
          id,
          unlocked,
          active: this.freezeRemaining > 0,
          cooldownRatio: this.freezeCooldown / ABILITY_CONFIG.freeze.cooldown,
          remainingSec: this.freezeRemaining > 0 ? this.freezeRemaining : this.freezeCooldown,
          availableHere: unlocked && this.freezeCooldown <= 0,
        };
      }
      if (id === 'gravity') {
        return {
          id,
          unlocked,
          active: this.player.gravity === -1,
          cooldownRatio: this.gravityCooldown / ABILITY_CONFIG.gravity.cooldown,
          remainingSec: this.gravityCooldown,
          availableHere: unlocked && (Boolean(this.level.freeGravity) || inGravZone),
        };
      }
      return {
        id,
        unlocked,
        active: this.dimension === 'B',
        cooldownRatio: this.dimensionCooldown / ABILITY_CONFIG.dimension.cooldown,
        remainingSec: this.dimensionCooldown,
        availableHere: unlocked && this.dimensionCooldown <= 0,
      };
    });

    let observerAlert: HUDSnapshot['observerAlert'] = 'none';
    for (const o of this.observers) {
      if (o.state === 'ATTACK') {
        observerAlert = 'attack';
        break;
      }
      if (o.state === 'CHASE') observerAlert = 'chase';
      else if (o.state === 'DETECT' && observerAlert === 'none') observerAlert = 'detect';
    }

    const progressRatio = Math.max(
      0,
      Math.min(1, this.player.x / Math.max(1, this.level.exit.x))
    );

    this.audio.setIntensity(
      progressRatio,
      observerAlert === 'chase' || observerAlert === 'attack',
      this.rewinding,
      this.screen === 'paused',
      this.screen === 'title'
    );

    if (typeof document !== 'undefined') {
      document.body.dataset.dimension = this.dimension;
    }

    const bossCleared = !this.boss || this.boss.defeated;
    this.onHUDUpdate({
      screen: this.screen,
      levelId: this.level.id,
      levelCode: this.level.code,
      levelTitle: this.level.title,
      difficulty: this.save.settings.difficulty ?? 'normal',
      dimension: this.dimension,
      gravity: this.player.gravity,
      gravityAxis: this.player.gravityAxis,
      inGravityZone: inGravZone,
      sidewaysGravityHere: this.isSidewaysGravityAllowed(),
      wallSliding: this.player.wallSliding,
      fragmentsCollected: this.collectedFragments.size,
      fragmentsTotal: this.level.fragments.length,
      deaths: this.deaths,
      lastDeathCause: this.lastDeathCause,
      deathFlash: this.deathFlash,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      recharging: this.recharging,
      elapsed: this.elapsed,
      checkpointReached: this.activatedCheckpoints.size > 0,
      checkpointFlash: this.checkpointFlash,
      abilities,
      activeTerminal: this.activeTerminal,
      completeStats: this.completeStats,
      observerAlert,
      boss:
        this.boss && (this.boss.active || this.boss.defeated)
          ? {
              name: this.boss.def.name,
              hp: this.boss.hp,
              maxHp: this.boss.maxHp,
              phase: this.boss.phase,
              defeated: this.boss.defeated,
              attackPattern: this.boss.attackPattern,
            }
          : null,
      bossBanner: this.bossBanner,
      timeFrozen: this.freezeRemaining > 0,
      rewinding: this.rewinding,
      rewindCharge: this.rewindBuffer.fillRatio,
      exitLocked: !canActivateExit(this.level, this.activeSwitches, bossCleared),
      progressRatio,
    });
  }
}

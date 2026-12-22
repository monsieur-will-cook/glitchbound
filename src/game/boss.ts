import { isPhaseActive, pointInRect, rectsOverlap, segmentIntersectsRect } from './physics';
import type {
  BossDef,
  BossPhase,
  BossRuntime,
  Dimension,
  GravityAxis,
  Rect,
  Vec2,
} from './types';

let nextProjId = 1;

export interface BossStepResult {
  enteredArena: boolean;
  hitPlayer: boolean;
  firedAttack: boolean;
  phaseChanged: BossPhase | null;
  shiftArenaDimension: Dimension | null;
  triggerGravityPulse: GravityAxis | null;
  defeatedJustNow: boolean;
  bossDamaged: boolean;
}

export function createBossRuntime(def: BossDef): BossRuntime {
  return {
    def,
    x: def.centerX,
    y: def.centerY,
    hp: def.maxHp,
    maxHp: def.maxHp,
    phase: 1,
    active: false,
    defeated: false,
    defeatTimer: 0,
    vulnerableTimer: 0,
    hurtFlash: 0,
    stateTimer: 0,
    attackCooldown: 1.4,
    attackPattern: 'idle',
    dimensionTimer: 9.0,
    gravityPulseTimer: 7.5,
    forcedGravity: null,
    beamTarget: null,
    beamActive: false,
    beamTelegraph: 0,
    activePhase: 'both',
    projectiles: [],
    pulsePhase: 0,
    frozen: false,
    hitRelayIds: [],
  };
}

/**
 * Triggers a containment relay strike against The Observer boss.
 * Returns true if the boss took damage.
 */
export function damageBossByRelay(boss: BossRuntime, relayId: string): { damaged: boolean; newPhase: BossPhase | null; defeated: boolean } {
  if (boss.defeated || boss.hitRelayIds.includes(relayId)) {
    return { damaged: false, newPhase: null, defeated: false };
  }
  boss.hitRelayIds.push(relayId);
  boss.hp = Math.max(0, boss.hp - 1);
  boss.hurtFlash = 1.0;
  boss.vulnerableTimer = 0.8;
  boss.projectiles = [];
  boss.beamActive = false;
  boss.beamTelegraph = 0;

  if (boss.hp <= 0) {
    boss.defeated = true;
    boss.defeatTimer = 0;
    boss.attackPattern = 'idle';
    boss.forcedGravity = null;
    return { damaged: true, newPhase: null, defeated: true };
  }

  const nextPhase: BossPhase =
    boss.maxHp >= 4
      ? ((Math.min(4, Math.max(1, boss.maxHp - boss.hp + 1))) as BossPhase)
      : boss.hp === 2
        ? 2
        : 3;
  const changed = nextPhase !== boss.phase;
  boss.phase = nextPhase;
  boss.attackCooldown = 1.15;
  boss.stateTimer = 0;
  boss.beamTargetB = null;
  boss.recoveryTimer = 0.85;
  return { damaged: true, newPhase: changed ? nextPhase : null, defeated: false };
}

/**
 * Pure simulation step for THE OBSERVER multi-phase boss encounter.
 * Phase 1 (3 HP): Targeted laser sweep + aimed orb bursts.
 * Phase 2 (2 HP): Arena dimension shifting between ECHO & NULL + twin volley fans.
 * Phase 3 (1 HP): Arena gravity inversion pulses + sweeping beam + rapid radial shockwave orbs.
 */
export function stepBossAI(
  boss: BossRuntime,
  dt: number,
  playerRect: Rect,
  playerAlive: boolean,
  dimension: Dimension,
  frozen: boolean
): BossStepResult {
  const result: BossStepResult = {
    enteredArena: false,
    hitPlayer: false,
    firedAttack: false,
    phaseChanged: null,
    shiftArenaDimension: null,
    triggerGravityPulse: null,
    defeatedJustNow: false,
    bossDamaged: false,
  };

  boss.hurtFlash = Math.max(0, boss.hurtFlash - dt * 2.8);
  boss.vulnerableTimer = Math.max(0, boss.vulnerableTimer - dt);
  boss.frozen = frozen;

  if (boss.defeated) {
    boss.defeatTimer += dt;
    boss.projectiles = [];
    boss.beamActive = false;
    return result;
  }

  const playerCenter: Vec2 = {
    x: playerRect.x + playerRect.w * 0.5,
    y: playerRect.y + playerRect.h * 0.5,
  };

  // Activate boss once the player enters the vault arena
  if (!boss.active) {
    if (playerAlive && pointInRect(playerCenter.x, playerCenter.y, boss.def.arena)) {
      boss.active = true;
      boss.attackCooldown = 1.25;
      result.enteredArena = true;
    } else {
      boss.pulsePhase += dt * 1.8;
      boss.y = boss.def.centerY + Math.sin(boss.pulsePhase) * 14;
      return result;
    }
  }

  // Time Freeze stalls boss projectiles and attacks cleanly!
  if (frozen) {
    return result;
  }

  boss.pulsePhase += dt * (1.8 + boss.phase * 0.85);
  boss.stateTimer += dt;

  // Dynamic figure-eight hover across the vault ceiling space
  const hoverSpanX = boss.phase === 1 ? 185 : boss.phase === 2 ? 235 : boss.phase === 3 ? 275 : 310;
  const hoverSpanY = boss.phase >= 3 ? 52 : 34;
  const targetX = boss.def.centerX + Math.sin(boss.pulsePhase * 0.62) * hoverSpanX;
  const targetY = boss.def.centerY + Math.cos(boss.pulsePhase * 1.15) * hoverSpanY;
  boss.x += (targetX - boss.x) * Math.min(1, dt * (2.3 + boss.phase * 0.45));
  boss.y += (targetY - boss.y) * Math.min(1, dt * 3.0);

  // Brief post-hit vulnerability pause before resuming full aggression
  if (boss.recoveryTimer && boss.recoveryTimer > 0) {
    boss.recoveryTimer = Math.max(0, boss.recoveryTimer - dt);
  }

  // Phase 3+: Periodically shift arena dimension ECHO <-> NULL
  if (boss.phase >= 3) {
    boss.dimensionTimer -= dt;
    if (boss.dimensionTimer <= 0) {
      boss.dimensionTimer = boss.phase === 3 ? 7.6 : 5.8;
      result.shiftArenaDimension = dimension === 'A' ? 'B' : 'A';
    }
  }

  // Phase 4 (Nightmare Finale): Periodically pulse gravity inversion across the vault
  if (boss.phase >= 4) {
    boss.gravityPulseTimer -= dt;
    if (boss.gravityPulseTimer <= 0) {
      boss.gravityPulseTimer = 6.8;
      const nextG: GravityAxis = boss.forcedGravity === 'up' ? 'down' : 'up';
      boss.forcedGravity = nextG;
      result.triggerGravityPulse = nextG;
    }
  }

  // Update active projectiles
  for (let i = boss.projectiles.length - 1; i >= 0; i--) {
    const p = boss.projectiles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life >= p.maxLife || !pointInRect(p.x, p.y, {
      x: boss.def.arena.x - 100,
      y: boss.def.arena.y - 80,
      w: boss.def.arena.w + 200,
      h: boss.def.arena.h + 160,
    })) {
      boss.projectiles.splice(i, 1);
      continue;
    }
    if (playerAlive && isPhaseActive(p.phase, dimension)) {
      const pBox: Rect = {
        x: p.x - p.radius,
        y: p.y - p.radius,
        w: p.radius * 2,
        h: p.radius * 2,
      };
      if (rectsOverlap(pBox, playerRect)) {
        result.hitPlayer = true;
      }
    }
  }

  // Attack pattern cycling
  if (boss.attackPattern === 'idle') {
    boss.attackCooldown -= dt;
    if (boss.attackCooldown <= 0 && playerAlive && (!boss.recoveryTimer || boss.recoveryTimer <= 0)) {
      boss.stateTimer = 0;
      const roll = Math.random();
      if (boss.phase === 1) {
        boss.attackPattern = roll < 0.55 ? 'volley' : 'sweep';
      } else if (boss.phase === 2) {
        boss.attackPattern = roll < 0.45 ? 'chrono_volley' : roll < 0.8 ? 'sweep' : 'volley';
      } else if (boss.phase === 3) {
        boss.attackPattern = roll < 0.4 ? 'shockwave' : roll < 0.72 ? 'chrono_volley' : 'sweep';
      } else {
        boss.attackPattern =
          roll < 0.34 ? 'dual_sweep' : roll < 0.65 ? 'shockwave' : 'chrono_volley';
      }
      boss.beamTarget = { ...playerCenter };
      boss.beamTargetB = null;
      boss.beamActive = false;
      boss.beamTelegraph = 0;
    }
    return result;
  }

  if (boss.attackPattern === 'volley') {
    const burstCount = boss.phase === 1 ? 3 : boss.phase === 2 ? 5 : 6;
    if (boss.stateTimer >= 0.35 && boss.stateTimer - dt < 0.35) {
      const baseAngle = Math.atan2(playerCenter.y - boss.y, playerCenter.x - boss.x);
      const spread = 0.22;
      const spd = boss.phase === 1 ? 260 : boss.phase === 2 ? 300 : 340;
      for (let i = 0; i < burstCount; i++) {
        const ang = baseAngle + (i - (burstCount - 1) * 0.5) * spread;
        boss.projectiles.push({
          id: nextProjId++,
          x: boss.x,
          y: boss.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 10,
          life: 0,
          maxLife: 4.2,
          phase: 'both',
        });
      }
      result.firedAttack = true;
    }
    if (boss.stateTimer >= 1.1) {
      boss.attackPattern = 'idle';
      boss.attackCooldown = boss.phase === 1 ? 2.1 : boss.phase === 2 ? 1.55 : 1.15;
    }
  } else if (boss.attackPattern === 'sweep') {
    // 0..0.65s telegraph lock-on, 0.65..1.05s active lethal beam!
    if (boss.stateTimer < 0.52) {
      boss.beamTelegraph = Math.min(1, boss.stateTimer / 0.52);
      boss.beamTarget = { ...playerCenter };
      boss.beamActive = false;
    } else if (boss.stateTimer < 0.98) {
      if (!boss.beamActive) result.firedAttack = true;
      boss.beamActive = true;
      boss.beamTelegraph = 1;
      if (
        playerAlive &&
        boss.beamTarget &&
        segmentIntersectsRect({ x: boss.x, y: boss.y }, boss.beamTarget, playerRect)
      ) {
        result.hitPlayer = true;
      }
    } else {
      boss.beamActive = false;
      boss.beamTelegraph = 0;
      boss.beamTarget = null;
      boss.attackPattern = 'idle';
      boss.attackCooldown = boss.phase === 1 ? 2.2 : boss.phase === 2 ? 1.65 : 1.25;
    }
  } else if (boss.attackPattern === 'chrono_volley') {
    // Double staggered temporal arc volleys — rewards Time Freeze or crisp dash jumps
    const fireFirst = boss.stateTimer >= 0.32 && boss.stateTimer - dt < 0.32;
    const fireSecond = boss.stateTimer >= 0.78 && boss.stateTimer - dt < 0.78;
    if (fireFirst || fireSecond) {
      const baseAngle = Math.atan2(playerCenter.y - boss.y, playerCenter.x - boss.x);
      const count = boss.phase >= 4 ? 5 : 4;
      const spread = fireFirst ? 0.24 : 0.18;
      const spd = fireFirst ? 280 : 345;
      for (let i = 0; i < count; i++) {
        const ang = baseAngle + (i - (count - 1) * 0.5) * spread + (fireSecond ? 0.08 : 0);
        boss.projectiles.push({
          id: nextProjId++,
          x: boss.x,
          y: boss.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 9.5,
          life: 0,
          maxLife: 4.0,
          phase: 'both',
        });
      }
      result.firedAttack = true;
    }
    if (boss.stateTimer >= 1.35) {
      boss.attackPattern = 'idle';
      boss.attackCooldown = boss.phase >= 4 ? 1.1 : 1.55;
    }
  } else if (boss.attackPattern === 'dual_sweep') {
    // Phase 4 Finale: Twin crossing beams flanking the player
    if (boss.stateTimer < 0.58) {
      boss.beamTelegraph = Math.min(1, boss.stateTimer / 0.58);
      boss.beamTarget = { x: playerCenter.x - 90, y: playerCenter.y };
      boss.beamTargetB = { x: playerCenter.x + 90, y: playerCenter.y };
      boss.beamActive = false;
    } else if (boss.stateTimer < 1.05) {
      if (!boss.beamActive) result.firedAttack = true;
      boss.beamActive = true;
      boss.beamTelegraph = 1;
      if (playerAlive) {
        if (
          (boss.beamTarget && segmentIntersectsRect({ x: boss.x, y: boss.y }, boss.beamTarget, playerRect)) ||
          (boss.beamTargetB && segmentIntersectsRect({ x: boss.x, y: boss.y }, boss.beamTargetB, playerRect))
        ) {
          result.hitPlayer = true;
        }
      }
    } else {
      boss.beamActive = false;
      boss.beamTelegraph = 0;
      boss.beamTarget = null;
      boss.beamTargetB = null;
      boss.attackPattern = 'idle';
      boss.attackCooldown = 1.2;
    }
  } else if (boss.attackPattern === 'shockwave') {
    // Radial plasma ring burst
    if (boss.stateTimer >= 0.4 && boss.stateTimer - dt < 0.4) {
      const count = boss.phase >= 4 ? 12 : 9;
      const spd = boss.phase >= 4 ? 265 : 230;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + boss.pulsePhase * 0.25;
        boss.projectiles.push({
          id: nextProjId++,
          x: boss.x,
          y: boss.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 11,
          life: 0,
          maxLife: 4.5,
          phase: 'both',
        });
      }
      result.firedAttack = true;
    }
    if (boss.stateTimer >= 1.2) {
      boss.attackPattern = 'idle';
      boss.attackCooldown = boss.phase >= 4 ? 1.15 : 1.65;
    }
  }

  return result;
}

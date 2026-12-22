import { distanceBetween, hasLineOfSight, isPhaseActive, segmentIntersectsRect } from './physics';
import type { Dimension, ObserverDef, ObserverRuntime, Rect, Vec2 } from './types';

export interface ObserverStepResult {
  hitPlayer: boolean;
  enteredDetect: boolean;
  firedAttack: boolean;
  phaseAdapted: boolean;
  phantomBlinked: boolean;
  chronoSurged: boolean;
}

export function createObserverRuntime(def: ObserverDef): ObserverRuntime {
  return {
    def,
    archetype: def.archetype ?? 'sentinel',
    x: def.x,
    y: def.y,
    vx: 0,
    vy: 0,
    facingX: def.patrolB.x >= def.patrolA.x ? 1 : -1,
    facingY: 0,
    targetDir: 1,
    state: 'PATROL',
    stateTimer: 0,
    detectProgress: 0,
    attackCooldown: 0,
    lastKnownPlayer: null,
    activePhase: def.phase,
    phaseShiftTimer: 0,
    blinkCooldown: 2.6,
    chronoSurgeTimer: 0,
    beamTarget: null,
    pulsePhase: Math.random() * Math.PI * 2,
    frozen: false,
  };
}

function moveObserverToward(obs: ObserverRuntime, tx: number, ty: number, speed: number, dt: number): number {
  const dx = tx - obs.x;
  const dy = ty - obs.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-3) {
    obs.vx = 0;
    obs.vy = 0;
    return 0;
  }
  const step = Math.min(dist, speed * dt);
  obs.vx = (dx / dist) * (step / Math.max(dt, 1e-4));
  obs.vy = (dy / dist) * (step / Math.max(dt, 1e-4));
  obs.x += (dx / dist) * step;
  obs.y += (dy / dist) * step;
  obs.facingX = dx / dist;
  obs.facingY = dy / dist;
  return dist - step;
}

/**
 * Finite State Machine for all three enemy archetypes:
 * - SENTINEL: Patrols, locks on with telegraph beam, respects Time Freeze & Dimension Shift.
 * - PHANTOM: Moves between ECHO and NULL dimensions autonomously and blinks toward prey.
 * - CHRONO STALKER: Reacts to player temporal abilities (drifts slowly during Time Freeze
 *   and surges when the player rewinds or exits Time Freeze).
 */
export function stepObserverAI(
  obs: ObserverRuntime,
  dt: number,
  playerRect: Rect,
  playerAlive: boolean,
  dimension: Dimension,
  solids: Rect[],
  frozen: boolean,
  playerRewinding = false,
  difficultyMult: { speed?: number; vision?: number; cooldown?: number } = {}
): ObserverStepResult {
  const spdMult = difficultyMult.speed ?? 1;
  const visMult = difficultyMult.vision ?? 1;
  const cdMult = difficultyMult.cooldown ?? 1;
  const result: ObserverStepResult = {
    hitPlayer: false,
    enteredDetect: false,
    firedAttack: false,
    phaseAdapted: false,
    phantomBlinked: false,
    chronoSurged: false,
  };

  obs.frozen = frozen;
  let effectiveDt = dt;

  // CHRONO STALKER reacts to temporal anomalies!
  if (obs.archetype === 'chrono') {
    if (frozen) {
      // Drifts eerily at 32% speed instead of stopping completely
      effectiveDt = dt * 0.32;
      obs.chronoSurgeTimer = 1.6;
    } else if (playerRewinding) {
      effectiveDt = dt * 1.35;
      obs.chronoSurgeTimer = Math.max(obs.chronoSurgeTimer, 0.9);
      result.chronoSurged = true;
    } else if (obs.chronoSurgeTimer > 0) {
      obs.chronoSurgeTimer = Math.max(0, obs.chronoSurgeTimer - dt);
      effectiveDt = dt * 1.28;
    }
  } else if (frozen) {
    obs.vx = 0;
    obs.vy = 0;
    return result;
  }

  obs.pulsePhase += effectiveDt * (obs.archetype === 'chrono' ? 4.4 : obs.archetype === 'phantom' ? 3.8 : 3.2);
  if (obs.attackCooldown > 0) obs.attackCooldown = Math.max(0, obs.attackCooldown - effectiveDt);
  if (obs.blinkCooldown > 0) obs.blinkCooldown = Math.max(0, obs.blinkCooldown - effectiveDt);

  const playerCenter: Vec2 = {
    x: playerRect.x + playerRect.w * 0.5,
    y: playerRect.y + playerRect.h * 0.5,
  };
  const obsPos: Vec2 = { x: obs.x, y: obs.y };

  // PHANTOM: Periodically shifts between ECHO and NULL dimensions (even if patrolling!)
  if (obs.archetype === 'phantom' && !frozen) {
    const shiftThreshold = !isPhaseActive(obs.activePhase, dimension) ? 2.4 : 4.6;
    obs.phaseShiftTimer += effectiveDt;
    if (obs.phaseShiftTimer >= shiftThreshold) {
      obs.activePhase = obs.activePhase === 'A' ? 'B' : 'A';
      obs.phaseShiftTimer = 0;
      result.phaseAdapted = true;
    }
  } else if (obs.def.adaptive && playerAlive && !isPhaseActive(obs.activePhase, dimension)) {
    // Adaptive Hunter Sentinel shifts phase to pursue the player
    obs.phaseShiftTimer += effectiveDt;
    if (obs.phaseShiftTimer >= 2.2) {
      obs.activePhase = dimension;
      obs.phaseShiftTimer = 0;
      result.phaseAdapted = true;
    }
  } else {
    obs.phaseShiftTimer = 0;
  }

  const sameDimension = isPhaseActive(obs.activePhase, dimension);
  const distToPlayer = distanceBetween(obsPos, playerCenter);
  const effVision = obs.def.visionRange * visMult;
  const canSee =
    playerAlive &&
    sameDimension &&
    distToPlayer <= effVision &&
    hasLineOfSight(obsPos, playerCenter, solids);

  // Direct contact collision hurts player if in same dimension
  if (playerAlive && sameDimension && distToPlayer < 26) {
    result.hitPlayer = true;
  }

  // PHANTOM short-range flank blink while chasing
  if (
    obs.archetype === 'phantom' &&
    obs.state === 'CHASE' &&
    canSee &&
    obs.blinkCooldown <= 0 &&
    distToPlayer > 140 &&
    distToPlayer < obs.def.visionRange * 1.1
  ) {
    const dirX = Math.sign(playerCenter.x - obs.x) || 1;
    const targetX = playerCenter.x - dirX * 92;
    const clampedX = Math.max(
      Math.min(obs.def.patrolA.x, obs.def.patrolB.x) - 60,
      Math.min(Math.max(obs.def.patrolA.x, obs.def.patrolB.x) + 60, targetX)
    );
    obs.x = clampedX;
    obs.y = Math.max(180, playerCenter.y - 36);
    obs.blinkCooldown = 4.2;
    result.phantomBlinked = true;
  }

  // Use effectiveDt inside the state machine below
  dt = effectiveDt;

  switch (obs.state) {
    case 'PATROL': {
      obs.beamTarget = null;
      obs.detectProgress = Math.max(0, obs.detectProgress - dt * 1.4);
      const target = obs.targetDir === 1 ? obs.def.patrolB : obs.def.patrolA;
      const rem = moveObserverToward(obs, target.x, target.y, obs.def.speed * spdMult, dt);
      if (rem <= 2) {
        obs.stateTimer += dt;
        if (obs.stateTimer >= 0.65) {
          obs.targetDir = obs.targetDir === 1 ? -1 : 1;
          obs.stateTimer = 0;
        }
      }
      if (canSee) {
        obs.state = 'DETECT';
        obs.stateTimer = 0;
        obs.detectProgress = 0.18;
        obs.lastKnownPlayer = { ...playerCenter };
        result.enteredDetect = true;
      } else if (
        playerAlive &&
        sameDimension &&
        distToPlayer <= effVision * 1.25 &&
        playerRewinding
      ) {
        // Suspicious temporal disturbance triggers investigation
        obs.state = 'INVESTIGATE';
        obs.stateTimer = 0;
        obs.lastKnownPlayer = { ...playerCenter };
      }
      break;
    }

    case 'INVESTIGATE': {
      obs.beamTarget = null;
      obs.stateTimer += dt;
      if (obs.lastKnownPlayer) {
        moveObserverToward(obs, obs.lastKnownPlayer.x, obs.lastKnownPlayer.y - 26, obs.def.speed * 1.15 * spdMult, dt);
      }
      if (canSee) {
        obs.state = 'DETECT';
        obs.detectProgress = 0.4;
        obs.stateTimer = 0;
        result.enteredDetect = true;
      } else if (obs.stateTimer >= 2.2) {
        obs.state = 'SEARCH';
        obs.stateTimer = 0;
      }
      break;
    }

    case 'DETECT': {
      obs.beamTarget = null;
      obs.vx = 0;
      obs.vy = 0;
      if (canSee) {
        obs.facingX = (playerCenter.x - obs.x) / Math.max(1, distToPlayer);
        obs.facingY = (playerCenter.y - obs.y) / Math.max(1, distToPlayer);
        obs.lastKnownPlayer = { ...playerCenter };
        obs.detectProgress += dt * (1.85 * spdMult);
        if (obs.detectProgress >= 1) {
          obs.detectProgress = 1;
          obs.state = 'CHASE';
          obs.stateTimer = 0;
        }
      } else {
        obs.detectProgress -= dt * 1.15;
        if (obs.detectProgress <= 0) {
          obs.detectProgress = 0;
          obs.state = 'SEARCH';
          obs.stateTimer = 0;
        }
      }
      break;
    }

    case 'CHASE': {
      obs.beamTarget = null;
      if (canSee) {
        obs.lastKnownPlayer = { ...playerCenter };
        const chaseSpeed = obs.def.speed * 1.62 * spdMult;
        if (distToPlayer > 110) {
          moveObserverToward(obs, playerCenter.x, playerCenter.y - 28, chaseSpeed, dt);
        } else {
          obs.vx = 0;
          obs.vy = 0;
          obs.facingX = (playerCenter.x - obs.x) / Math.max(1, distToPlayer);
          obs.facingY = (playerCenter.y - obs.y) / Math.max(1, distToPlayer);
        }
        if (obs.attackCooldown <= 0 && distToPlayer <= effVision * 0.94) {
          obs.state = 'ATTACK';
          obs.stateTimer = 0;
          obs.beamTarget = { ...playerCenter };
        }
      } else {
        obs.state = 'SEARCH';
        obs.stateTimer = 0;
      }
      break;
    }

    case 'ATTACK': {
      obs.vx = 0;
      obs.vy = 0;
      obs.stateTimer += dt;
      // 0..0.36s telegraph tracking lock (dodgeable!)
      if (obs.stateTimer < 0.36 && canSee) {
        obs.beamTarget = { ...playerCenter };
        obs.lastKnownPlayer = { ...playerCenter };
      }
      // 0.48..0.68s lethal beam pulse
      if (obs.stateTimer >= 0.48 && obs.stateTimer < 0.68) {
        if (obs.stateTimer - dt < 0.48) {
          result.firedAttack = true;
        }
        if (
          playerAlive &&
          sameDimension &&
          obs.beamTarget &&
          segmentIntersectsRect(obsPos, obs.beamTarget, playerRect)
        ) {
          result.hitPlayer = true;
        }
      }
      if (obs.stateTimer >= 0.86) {
        obs.attackCooldown = 1.45 * cdMult;
        obs.beamTarget = null;
        // Phantom retreats to flank again; Sentinel/Chrono enter readable recovery window
        obs.state = obs.archetype === 'phantom' ? 'RETREAT' : 'RECOVERY';
        obs.stateTimer = 0;
      }
      break;
    }

    case 'RETREAT': {
      obs.beamTarget = null;
      obs.stateTimer += dt;
      const awayX = obs.x + Math.sign(obs.x - playerCenter.x || 1) * 140;
      moveObserverToward(obs, awayX, Math.max(180, obs.y - 34), obs.def.speed * 1.4 * spdMult, dt);
      if (obs.stateTimer >= 0.72) {
        obs.state = canSee ? 'CHASE' : 'SEARCH';
        obs.stateTimer = 0;
      }
      break;
    }

    case 'RECOVERY': {
      obs.beamTarget = null;
      obs.vx = 0;
      obs.vy = 0;
      obs.stateTimer += dt;
      // Clear vulnerability window after firing (scales shorter on Nightmare)
      if (obs.stateTimer >= 0.52 * cdMult) {
        obs.state = canSee ? 'CHASE' : 'SEARCH';
        obs.stateTimer = 0;
      }
      break;
    }

    case 'SEARCH': {
      obs.beamTarget = null;
      obs.detectProgress = Math.max(0.25, obs.detectProgress - dt * 0.4);
      if (obs.lastKnownPlayer) {
        const rem = moveObserverToward(obs, obs.lastKnownPlayer.x, obs.lastKnownPlayer.y - 24, obs.def.speed * 1.1, dt);
        if (rem <= 10) {
          obs.stateTimer += dt;
          // Sweep gaze left and right
          obs.facingX = Math.sin(obs.stateTimer * 3.4);
          obs.facingY = 0.18;
        }
      } else {
        obs.stateTimer += dt;
      }

      if (canSee) {
        obs.state = 'DETECT';
        obs.detectProgress = 0.45;
        obs.stateTimer = 0;
        result.enteredDetect = true;
      } else if (obs.stateTimer >= 2.8) {
        obs.state = 'RETURN';
        obs.stateTimer = 0;
        obs.lastKnownPlayer = null;
      }
      break;
    }

    case 'RETURN': {
      obs.beamTarget = null;
      obs.detectProgress = Math.max(0, obs.detectProgress - dt * 1.1);
      const target = obs.targetDir === 1 ? obs.def.patrolB : obs.def.patrolA;
      const rem = moveObserverToward(obs, target.x, target.y, obs.def.speed * 0.95, dt);
      if (canSee) {
        obs.state = 'DETECT';
        obs.detectProgress = 0.2;
        obs.stateTimer = 0;
        obs.lastKnownPlayer = { ...playerCenter };
        result.enteredDetect = true;
      } else if (rem <= 4) {
        obs.state = 'PATROL';
        obs.stateTimer = 0;
      }
      break;
    }
  }

  return result;
}

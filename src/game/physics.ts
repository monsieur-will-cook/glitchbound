import { PHYSICS } from './constants';
import type {
  Dimension,
  GravityAxis,
  GravityDir,
  HazardDef,
  PhaseFilter,
  Rect,
  Vec2,
} from './types';

export function isPhaseActive(phase: PhaseFilter | undefined, dimension: Dimension): boolean {
  if (!phase || phase === 'both') return true;
  return phase === dimension;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function isHazardActive(hazard: HazardDef, hazardClock: number, dimension: Dimension): boolean {
  if (!isPhaseActive(hazard.phase, dimension)) return false;
  if (!hazard.cyclePeriod || hazard.cyclePeriod <= 0) return true;
  const activeDur = hazard.activeDuration ?? hazard.cyclePeriod * 0.5;
  const offset = hazard.cycleOffset ?? 0;
  const t = ((hazardClock + offset) % hazard.cyclePeriod + hazard.cyclePeriod) % hazard.cyclePeriod;
  return t < activeDur;
}

export function getHazardCycleWarning(hazard: HazardDef, hazardClock: number): number {
  if (!hazard.cyclePeriod || hazard.cyclePeriod <= 0) return 0;
  const activeDur = hazard.activeDuration ?? hazard.cyclePeriod * 0.5;
  const offset = hazard.cycleOffset ?? 0;
  const t = ((hazardClock + offset) % hazard.cyclePeriod + hazard.cyclePeriod) % hazard.cyclePeriod;
  if (t < activeDur) return 1; // currently active
  const timeToOn = hazard.cyclePeriod - t;
  if (timeToOn < 0.55) {
    return 1 - timeToOn / 0.55; // warning ramp 0..1
  }
  return 0;
}

export function getHazardDisplayName(hazard: HazardDef): string {
  if (hazard.label) return hazard.label;
  switch (hazard.type) {
    case 'laser':
      return 'LASER BARRIER';
    case 'rotating_laser':
      return 'ROTATING EMITTER';
    case 'crusher':
      return 'CRUSHING PRESS';
    case 'electric':
      return 'ELECTRIFIED DECK';
    case 'moving_spikes':
      return 'SPIKE SHUTTLE';
    case 'energy_field':
      return 'ENERGY FIELD';
    case 'pulse_wall':
      return 'PULSE WALL';
    case 'spikes':
    default:
      return 'HAZARD SPIKES';
  }
}

export function getRotatingLaserSegment(
  hazard: HazardDef,
  hazardClock: number
): { cx: number; cy: number; tx: number; ty: number; angle: number } {
  const cx = hazard.x + hazard.w * 0.5;
  const cy = hazard.y + hazard.h * 0.5;
  const radius = hazard.radius ?? 110;
  const omega = hazard.angularSpeed ?? 1.45;
  const start = hazard.startAngle ?? 0;
  const angle = start + hazardClock * omega;
  return {
    cx,
    cy,
    tx: cx + Math.cos(angle) * radius,
    ty: cy + Math.sin(angle) * radius,
    angle,
  };
}

/**
 * Deterministic position for moving_spikes and crusher hazards.
 * Crushers pause at the top with a warning tremble, slam fast, hold, and retract.
 */
export function getMovingHazardRect(hazard: HazardDef, hazardClock: number): Rect {
  if (hazard.type === 'crusher') {
    const period = hazard.cyclePeriod ?? 2.6;
    const offset = hazard.cycleOffset ?? 0;
    const t = (((hazardClock + offset) % period) + period) % period;
    const p = t / period; // 0..1
    let k = 0;
    if (p < 0.35) {
      k = 0; // retracted / telegraph at top
    } else if (p < 0.48) {
      const f = (p - 0.35) / 0.13;
      k = f * f; // fast slam down!
    } else if (p < 0.65) {
      k = 1; // pinned at bottom
    } else {
      k = 1 - (p - 0.65) / 0.35; // smooth hydraulic retract
    }
    return {
      x: hazard.x + (hazard.travelX ?? 0) * k,
      y: hazard.y + (hazard.travelY ?? 96) * k,
      w: hazard.w,
      h: hazard.h,
    };
  }

  if (hazard.type === 'moving_spikes') {
    const spd = hazard.moveSpeed ?? 1.4;
    const offset = hazard.cycleOffset ?? 0;
    const k = 0.5 + 0.5 * Math.sin((hazardClock + offset) * spd);
    return {
      x: hazard.x + (hazard.travelX ?? 120) * k,
      y: hazard.y + (hazard.travelY ?? 0) * k,
      w: hazard.w,
      h: hazard.h,
    };
  }

  return { x: hazard.x, y: hazard.y, w: hazard.w, h: hazard.h };
}

/**
 * Detects whether the player is brushing against a vertical wall solid
 * while airborne so wall-sliding and wall-jumping feel ultra-responsive.
 */
export function detectWallContact(rect: Rect, solids: Rect[], pad = 3): -1 | 0 | 1 {
  const leftProbe: Rect = { x: rect.x - pad, y: rect.y + 6, w: pad + 2, h: Math.max(8, rect.h - 12) };
  for (let i = 0; i < solids.length; i++) {
    if (rectsOverlap(leftProbe, solids[i])) return -1;
  }
  const rightProbe: Rect = { x: rect.x + rect.w - 2, y: rect.y + 6, w: pad + 2, h: Math.max(8, rect.h - 12) };
  for (let i = 0; i < solids.length; i++) {
    if (rectsOverlap(rightProbe, solids[i])) return 1;
  }
  return 0;
}

export interface MoveResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  hitCeiling: boolean;
  hitWall: boolean;
  landedImpact: number; // 0 if did not land, else 0..1
}

/**
 * Resolves axis-separated AABB movement for the player with full support
 * for normal (1) and inverted (-1) gravity.
 */
export function resolvePlayerMotion(
  rect: Rect,
  vx: number,
  vy: number,
  dt: number,
  gravityDir: GravityDir,
  solids: Rect[],
  wasGrounded: boolean
): MoveResult {
  let x = rect.x + vx * dt;
  let y = rect.y;
  let nextVx = vx;
  let nextVy = vy;
  let hitWall = false;

  // Horizontal pass
  const hRect: Rect = { x, y, w: rect.w, h: rect.h };
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(hRect, s)) continue;
    if (vx > 0) {
      x = s.x - rect.w;
      hRect.x = x;
      nextVx = 0;
      hitWall = true;
    } else if (vx < 0) {
      x = s.x + s.w;
      hRect.x = x;
      nextVx = 0;
      hitWall = true;
    }
  }

  // Vertical pass
  const preVy = nextVy;
  y += nextVy * dt;
  let grounded = false;
  let hitCeiling = false;

  const vRect: Rect = { x, y, w: rect.w, h: rect.h };
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(vRect, s)) continue;
    if (nextVy > 0) {
      y = s.y - rect.h;
      vRect.y = y;
      if (gravityDir === 1) {
        grounded = true;
      } else {
        hitCeiling = true;
      }
      nextVy = 0;
    } else if (nextVy < 0) {
      y = s.y + s.h;
      vRect.y = y;
      if (gravityDir === -1) {
        grounded = true;
      } else {
        hitCeiling = true;
      }
      nextVy = 0;
    }
  }

  const landedImpact =
    !wasGrounded && grounded ? Math.min(1, Math.abs(preVy) / PHYSICS.MAX_FALL_SPEED) : 0;

  return {
    x,
    y,
    vx: nextVx,
    vy: nextVy,
    grounded,
    hitCeiling,
    hitWall,
    landedImpact,
  };
}

/**
 * Full 4-directional gravity motion solver supporting normal (down),
 * inverted (up), and sideways wall-walking (left / right).
 */
export function resolvePlayerMotion4Way(
  rect: Rect,
  vx: number,
  vy: number,
  dt: number,
  axis: GravityAxis,
  solids: Rect[],
  wasGrounded: boolean
): MoveResult {
  if (axis === 'down' || axis === 'up') {
    return resolvePlayerMotion(rect, vx, vy, dt, axis === 'down' ? 1 : -1, solids, wasGrounded);
  }

  // Sideways gravity: player walks vertically along the wall; jumps push horizontally away from the wall
  const gravSign = axis === 'right' ? 1 : -1;
  let x = rect.x;
  let y = rect.y + vy * dt;
  let nextVx = vx;
  let nextVy = vy;
  let hitWall = false;

  // Tangent (vertical) pass
  const vRect: Rect = { x, y, w: rect.w, h: rect.h };
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(vRect, s)) continue;
    if (vy > 0) {
      y = s.y - rect.h;
      vRect.y = y;
      nextVy = 0;
      hitWall = true;
    } else if (vy < 0) {
      y = s.y + s.h;
      vRect.y = y;
      nextVy = 0;
      hitWall = true;
    }
  }

  // Gravity-normal (horizontal) pass
  const preVx = nextVx;
  x += nextVx * dt;
  let grounded = false;
  let hitCeiling = false;

  const hRect: Rect = { x, y, w: rect.w, h: rect.h };
  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(hRect, s)) continue;
    if (nextVx > 0) {
      x = s.x - rect.w;
      hRect.x = x;
      if (gravSign === 1) grounded = true;
      else hitCeiling = true;
      nextVx = 0;
    } else if (nextVx < 0) {
      x = s.x + s.w;
      hRect.x = x;
      if (gravSign === -1) grounded = true;
      else hitCeiling = true;
      nextVx = 0;
    }
  }

  const landedImpact =
    !wasGrounded && grounded ? Math.min(1, Math.abs(preVx) / PHYSICS.MAX_FALL_SPEED) : 0;

  return {
    x,
    y,
    vx: nextVx,
    vy: nextVy,
    grounded,
    hitCeiling,
    hitWall,
    landedImpact,
  };
}

/**
 * Safely nudges the player out of newly materialized geometry after a dimension shift
 * to prevent getting stuck or softlocked inside phase slabs.
 */
export function nudgeOutOfSolids(rect: Rect, solids: Rect[], maxDist = 44): { x: number; y: number; stuck: boolean } {
  if (!solids.some((s) => rectsOverlap(rect, s))) {
    return { x: rect.x, y: rect.y, stuck: false };
  }
  const step = 4;
  for (let d = step; d <= maxDist; d += step) {
    const candidates: Vec2[] = [
      { x: 0, y: -d },
      { x: 0, y: d },
      { x: -d, y: 0 },
      { x: d, y: 0 },
      { x: -d, y: -d },
      { x: d, y: -d },
    ];
    for (const c of candidates) {
      const test: Rect = { x: rect.x + c.x, y: rect.y + c.y, w: rect.w, h: rect.h };
      if (!solids.some((s) => rectsOverlap(test, s))) {
        return { x: test.x, y: test.y, stuck: false };
      }
    }
  }
  return { x: rect.x, y: rect.y, stuck: true };
}

/**
 * Segment vs AABB intersection using slab method for Observer line-of-sight checks.
 */
export function segmentIntersectsRect(a: Vec2, b: Vec2, r: Rect): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-6) {
    if (a.x < r.x || a.x > r.x + r.w) return false;
  } else {
    const invDx = 1 / dx;
    let t1 = (r.x - a.x) * invDx;
    let t2 = (r.x + r.w - a.x) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (a.y < r.y || a.y > r.y + r.h) return false;
  } else {
    const invDy = 1 / dy;
    let t1 = (r.y - a.y) * invDy;
    let t2 = (r.y + r.h - a.y) * invDy;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return true;
}

export function hasLineOfSight(a: Vec2, b: Vec2, solids: Rect[]): boolean {
  for (let i = 0; i < solids.length; i++) {
    if (segmentIntersectsRect(a, b, solids[i])) {
      return false;
    }
  }
  return true;
}

export function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

export function computeHorizontalVelocity(
  vx: number,
  inputDir: -1 | 0 | 1,
  grounded: boolean,
  dt: number
): number {
  if (inputDir !== 0) {
    const accel = grounded ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
    return moveToward(vx, inputDir * PHYSICS.MOVE_SPEED, accel * dt);
  }
  const decel = grounded ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
  return moveToward(vx, 0, decel * dt);
}

export function distanceBetween(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

/**
 * Pure dynamic physics for interactive 3D containment crates:
 * gravity, restitution bounce, floor/wall friction, tumbling spin,
 * and player push impulses.
 */
export interface CratePhysicsTarget {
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
  impactFlash: number;
  bounce: number;
}

export function stepCratePhysics(
  crate: CratePhysicsTarget,
  dt: number,
  solids: Rect[]
): number {
  // Decay flash
  crate.impactFlash = Math.max(0, crate.impactFlash - dt * 4);

  // Gravity & air drag
  crate.vy += PHYSICS.GRAVITY * crate.gravityDir * dt;
  const maxSpd = PHYSICS.MAX_FALL_SPEED;
  if (crate.vy > maxSpd) crate.vy = maxSpd;
  if (crate.vy < -maxSpd) crate.vy = -maxSpd;

  // Horizontal friction (strong on ground, light in air)
  const drag = crate.grounded ? 6.5 : 0.8;
  crate.vx *= Math.max(0, 1 - drag * dt);
  if (Math.abs(crate.vx) < 2) crate.vx = 0;

  // Horizontal move + solid collision
  crate.x += crate.vx * dt;
  const hRect: Rect = { x: crate.x, y: crate.y, w: crate.w, h: crate.h };
  let impact = 0;

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(hRect, s)) continue;
    if (crate.vx > 0) {
      crate.x = s.x - crate.w;
      hRect.x = crate.x;
      if (Math.abs(crate.vx) > 45) impact = Math.max(impact, Math.min(1, Math.abs(crate.vx) / 360));
      crate.vx = -crate.vx * crate.bounce * 0.65;
    } else if (crate.vx < 0) {
      crate.x = s.x + s.w;
      hRect.x = crate.x;
      if (Math.abs(crate.vx) > 45) impact = Math.max(impact, Math.min(1, Math.abs(crate.vx) / 360));
      crate.vx = -crate.vx * crate.bounce * 0.65;
    }
  }

  // Vertical move + bounce collision
  const preVy = crate.vy;
  crate.y += crate.vy * dt;
  crate.grounded = false;
  const vRect: Rect = { x: crate.x, y: crate.y, w: crate.w, h: crate.h };

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (!rectsOverlap(vRect, s)) continue;
    if (crate.vy > 0) {
      crate.y = s.y - crate.h;
      vRect.y = crate.y;
      if (crate.gravityDir === 1) crate.grounded = true;
      if (Math.abs(preVy) > 130) {
        crate.vy = -preVy * crate.bounce;
        impact = Math.max(impact, Math.min(1, Math.abs(preVy) / 520));
        if (Math.abs(preVy) > 180) crate.grounded = false;
      } else {
        crate.vy = 0;
      }
    } else if (crate.vy < 0) {
      crate.y = s.y + s.h;
      vRect.y = crate.y;
      if (crate.gravityDir === -1) crate.grounded = true;
      if (Math.abs(preVy) > 130) {
        crate.vy = -preVy * crate.bounce;
        impact = Math.max(impact, Math.min(1, Math.abs(preVy) / 520));
        if (Math.abs(preVy) > 180) crate.grounded = false;
      } else {
        crate.vy = 0;
      }
    }
  }

  // Tumble visually while airborne or sliding hard, settle cleanly to 0 when grounded
  if (!crate.grounded) {
    crate.angVel += (crate.vx * 0.012 - crate.angVel) * Math.min(1, dt * 3);
    crate.rotZ += crate.angVel * dt;
  } else {
    crate.angVel *= Math.max(0, 1 - dt * 10);
    // Settle tilt smoothly back to nearest right angle (0 mod PI/2)
    const snapTarget = Math.round(crate.rotZ / (Math.PI * 0.5)) * (Math.PI * 0.5);
    crate.rotZ += (snapTarget - crate.rotZ) * Math.min(1, dt * 12);
  }

  if (impact > 0.15) {
    crate.impactFlash = Math.min(1, impact);
  }

  return impact;
}

/**
 * Resolves pushing contact between player and a physics crate horizontally.
 * Returns push strength if player imparted velocity to the crate.
 */
export function resolvePlayerCratePush(
  player: Rect & { vx: number },
  crate: CratePhysicsTarget,
  dt: number
): number {
  if (!rectsOverlap(player, crate)) return 0;

  const pCenterY = player.y + player.h * 0.5;
  const cCenterY = crate.y + crate.h * 0.5;
  // Don't horizontally shove a crate if standing on top of it or beneath it
  if (Math.abs(pCenterY - cCenterY) > crate.h * 0.65) return 0;

  const pCenterX = player.x + player.w * 0.5;
  const cCenterX = crate.x + crate.w * 0.5;
  const dir = pCenterX <= cCenterX ? 1 : -1;

  if (dir * player.vx > 0 || Math.abs(player.vx) > 20) {
    const pushSpeed = Math.max(155, Math.abs(player.vx) * 0.92);
    crate.vx = dir * pushSpeed;
    crate.angVel += dir * 1.4 * dt;
    // Slight nudge to prevent deep overlap
    const overlapX =
      dir === 1
        ? player.x + player.w - crate.x
        : crate.x + crate.w - player.x;
    if (overlapX > 0) {
      crate.x += dir * Math.min(overlapX, 240 * dt);
    }
    return 1;
  }
  return 0;
}


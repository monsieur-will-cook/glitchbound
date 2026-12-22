import test from 'node:test';
import assert from 'node:assert/strict';
import { createObserverRuntime, stepObserverAI } from './ai';
import { createBossRuntime, damageBossByRelay, stepBossAI } from './boss';
import { DIFFICULTY_PROFILES, PLAYER_HEIGHT, PLAYER_WIDTH, TOTAL_LEVELS } from './constants';
import { LEVELS } from './levels';
import {
  computeHorizontalVelocity,
  detectWallContact,
  getMovingHazardRect,
  getRotatingLaserSegment,
  hasLineOfSight,
  isHazardActive,
  isPhaseActive,
  nudgeOutOfSolids,
  resolvePlayerCratePush,
  resolvePlayerMotion,
  resolvePlayerMotion4Way,
  segmentIntersectsRect,
  stepCratePhysics,
} from './physics';
import {
  canActivateExit,
  canActivateGravityShift,
  computeCompletionRank,
  computeCompletionUpdate,
  cycleGravityAxis,
  formatTime,
  RewindBuffer,
  toggleDimension,
} from './rules';
import { createDefaultSave, sanitizeSaveData } from './save';
import type { Rect, WorldSnapshot } from './types';

test('resolvePlayerMotion lands cleanly on floor with normal gravity', () => {
  const floor: Rect = { x: 0, y: 100, w: 300, h: 40 };
  const player: Rect = { x: 50, y: 50, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const res = resolvePlayerMotion(player, 0, 300, 0.05, 1, [floor], false);
  assert.equal(res.grounded, true);
  assert.equal(res.y, 100 - PLAYER_HEIGHT);
  assert.equal(res.vy, 0);
  assert.ok(res.landedImpact > 0);
});

test('resolvePlayerMotion lands cleanly on ceiling with inverted gravity', () => {
  const ceil: Rect = { x: 0, y: 0, w: 300, h: 40 };
  const player: Rect = { x: 50, y: 46, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const res = resolvePlayerMotion(player, 0, -300, 0.05, -1, [ceil], false);
  assert.equal(res.grounded, true);
  assert.equal(res.y, 40);
  assert.equal(res.vy, 0);
});

test('horizontal movement accelerates and decelerates smoothly', () => {
  const accelerated = computeHorizontalVelocity(0, 1, true, 0.05);
  assert.ok(accelerated > 0);
  const stopped = computeHorizontalVelocity(accelerated, 0, true, 0.1);
  assert.equal(stopped, 0);
});

test('dimension phase filtering and toggle work accurately', () => {
  assert.equal(toggleDimension('A'), 'B');
  assert.equal(toggleDimension('B'), 'A');
  assert.equal(isPhaseActive('both', 'A'), true);
  assert.equal(isPhaseActive('both', 'B'), true);
  assert.equal(isPhaseActive('A', 'A'), true);
  assert.equal(isPhaseActive('A', 'B'), false);
  assert.equal(isPhaseActive('B', 'B'), true);
  assert.equal(isPhaseActive('B', 'A'), false);
});

test('line of sight detects intervening wall solids', () => {
  const wall: Rect = { x: 100, y: 0, w: 20, h: 200 };
  assert.equal(segmentIntersectsRect({ x: 0, y: 50 }, { x: 200, y: 50 }, wall), true);
  assert.equal(hasLineOfSight({ x: 0, y: 50 }, { x: 200, y: 50 }, [wall]), false);
  assert.equal(hasLineOfSight({ x: 0, y: 50 }, { x: 80, y: 50 }, [wall]), true);
});

test('cycling laser hazard toggles active state according to period', () => {
  const laser = {
    id: 'las',
    x: 0,
    y: 0,
    w: 10,
    h: 100,
    type: 'laser' as const,
    cyclePeriod: 2.0,
    activeDuration: 1.0,
    cycleOffset: 0,
  };
  assert.equal(isHazardActive(laser, 0.4, 'A'), true);
  assert.equal(isHazardActive(laser, 1.5, 'A'), false);
  assert.equal(isHazardActive(laser, 2.2, 'A'), true);
});

test('Observer AI transitions PATROL -> DETECT -> CHASE and respects Time Freeze & Dimension Shift', () => {
  const obs = createObserverRuntime({
    id: 'test_obs',
    x: 100,
    y: 100,
    patrolA: { x: 100, y: 100 },
    patrolB: { x: 200, y: 100 },
    speed: 90,
    visionRange: 250,
    phase: 'A',
  });
  const player: Rect = { x: 180, y: 80, w: 24, h: 42 };

  // Detect trigger in matching dimension
  const r1 = stepObserverAI(obs, 0.05, player, true, 'A', [], false);
  assert.equal(r1.enteredDetect, true);
  assert.equal(obs.state, 'DETECT');

  // Time freeze stops all progress
  const frozenX = obs.x;
  const frozenProg = obs.detectProgress;
  stepObserverAI(obs, 0.5, player, true, 'A', [], true);
  assert.equal(obs.x, frozenX);
  assert.equal(obs.detectProgress, frozenProg);

  // Finish detect lock-on -> CHASE
  for (let i = 0; i < 20; i++) {
    stepObserverAI(obs, 0.05, player, true, 'A', [], false);
  }
  const postDetectState: string = obs.state;
  assert.ok(postDetectState === 'CHASE' || postDetectState === 'ATTACK', `Expected CHASE or ATTACK, got ${postDetectState}`);

  // Shift to Dimension B blinds observer and moves it into RECOVERY or SEARCH
  stepObserverAI(obs, 0.05, player, true, 'B', [], false);
  for (let i = 0; i < 30 && (obs.state as string) !== 'SEARCH'; i++) {
    stepObserverAI(obs, 0.1, player, true, 'B', [], false);
  }
  assert.equal(obs.state, 'SEARCH');
});

test('RewindBuffer respects capacity and pops LIFO snapshots', () => {
  const buf = new RewindBuffer(0.2, 0.05); // capacity 4
  const makeSnap = (t: number): WorldSnapshot => ({
    time: t,
    playerX: t * 10,
    playerY: 0,
    playerVx: 0,
    playerVy: 0,
    playerGravity: 1,
    dimension: 'A',
    moving: [],
    crumbles: [],
    observers: [],
    hazardClock: t,
  });
  for (let i = 1; i <= 6; i++) buf.push(makeSnap(i));
  assert.equal(buf.size, 4);
  assert.equal(buf.pop()?.time, 6);
  assert.equal(buf.pop()?.time, 5);
  assert.equal(buf.fillRatio, 0.5);
});

test('save sanitization safely recovers from corrupted or partial objects', () => {
  const bad = sanitizeSaveData({ unlockedLevel: 999, settings: { audio: { master: -5, sfx: 'nope' } } });
  assert.equal(bad.unlockedLevel, TOTAL_LEVELS);
  assert.equal(bad.settings.audio.master, 0);
  assert.ok(bad.settings.audio.sfx > 0);
  assert.equal(bad.levels[1].completed, false);

  const nullRecovered = sanitizeSaveData(null);
  assert.equal(nullRecovered.unlockedLevel, 1);
});

test('level completion updates unlock progression and best times cleanly', () => {
  const base = createDefaultSave();
  const res1 = computeCompletionUpdate(base, 1, 42.5, ['l1_f1'], TOTAL_LEVELS);
  assert.equal(res1.isNewBest, true);
  assert.equal(res1.nextSave.unlockedLevel, 2);
  assert.equal(res1.nextSave.levels[1].completed, true);
  assert.deepEqual(res1.nextSave.levels[1].fragmentsCollected, ['l1_f1']);

  const res2 = computeCompletionUpdate(res1.nextSave, 1, 50.0, ['l1_f2'], TOTAL_LEVELS);
  assert.equal(res2.isNewBest, false);
  assert.equal(res2.bestTime, 42.5);
  assert.deepEqual(res2.nextSave.levels[1].fragmentsCollected, ['l1_f1', 'l1_f2']);
});

test('all 5 levels satisfy structural invariants and exit/switch parity', () => {
  assert.equal(LEVELS.length, 5);
  for (const lvl of LEVELS) {
    assert.ok(lvl.platforms.length >= 4, `Level ${lvl.id} needs platforms`);
    assert.ok(lvl.fragments.length >= 3, `Level ${lvl.id} should have at least 3 fragments`);
    assert.ok(
      lvl.fragments.some((f) => f.secret),
      `Level ${lvl.id} should include a hidden secret fragment`
    );
    assert.ok(lvl.terminals.length >= 2, `Level ${lvl.id} should have storytelling terminals`);
    assert.ok(lvl.spawn.x >= 0 && lvl.spawn.x < lvl.worldWidth);
    assert.ok(lvl.exit.x > lvl.spawn.x && lvl.exit.x < lvl.worldWidth);

    // Every required switch exists in the level definition
    if (lvl.exit.requiredSwitches) {
      for (const swId of lvl.exit.requiredSwitches) {
        assert.ok(
          lvl.switches.some((s) => s.id === swId),
          `Level ${lvl.id} missing required switch ${swId}`
        );
      }
      assert.equal(canActivateExit(lvl, new Set()), false);
      assert.equal(
        canActivateExit(lvl, new Set(lvl.exit.requiredSwitches), true),
        true
      );
      if (lvl.exit.requiresBossDefeat) {
        assert.equal(canActivateExit(lvl, new Set(lvl.exit.requiredSwitches), false), false);
      }
    }

    // Spawn rests safely above a solid platform without colliding inside it
    const spawnRect: Rect = { x: lvl.spawn.x, y: lvl.spawn.y, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
    const overlappingSolid = lvl.platforms.some(
      (p) =>
        isPhaseActive(p.phase, 'A') &&
        spawnRect.x < p.x + p.w &&
        spawnRect.x + spawnRect.w > p.x &&
        spawnRect.y < p.y + p.h &&
        spawnRect.y + spawnRect.h > p.y
    );
    assert.equal(overlappingSolid, false, `Level ${lvl.id} spawn overlaps solid geometry`);

    // Gravity ability gating
    if (lvl.id === 3) {
      assert.equal(canActivateGravityShift(lvl, false, 0), false);
      assert.equal(canActivateGravityShift(lvl, true, 0), true);
    }
    if (lvl.id >= 4) {
      assert.equal(canActivateGravityShift(lvl, false, 0), true);
    }
  }
  assert.equal(formatTime(75.4), '01:15.4');
});

test('stepCratePhysics drops under gravity, collides with floor, and bounces with restitution', () => {
  const floor: Rect = { x: 0, y: 120, w: 400, h: 40 };
  const crate = {
    x: 100,
    y: 40,
    w: 36,
    h: 36,
    vx: 0,
    vy: 260,
    rotZ: 0,
    angVel: 0,
    grounded: false,
    gravityDir: 1 as const,
    impactFlash: 0,
    bounce: 0.4,
  };
  let maxImpact = 0;
  let bouncedUp = false;
  for (let i = 0; i < 20; i++) {
    const impact = stepCratePhysics(crate, 0.02, [floor]);
    if (impact > maxImpact) maxImpact = impact;
    if (crate.vy < 0) bouncedUp = true;
  }
  assert.ok(maxImpact > 0.2, `Expected noticeable landing impact, got ${maxImpact}`);
  assert.equal(bouncedUp, true, 'Expected crate velocity to rebound upward on impact');
  assert.ok(crate.y + crate.h <= floor.y + 0.01, 'Crate must not tunnel through floor');
});

test('stepCratePhysics lifts crate to ceiling when gravity is inverted', () => {
  const ceiling: Rect = { x: 0, y: 0, w: 400, h: 40 };
  const crate = {
    x: 100,
    y: 120,
    w: 36,
    h: 36,
    vx: 0,
    vy: 0,
    rotZ: 0,
    angVel: 0,
    grounded: false,
    gravityDir: -1 as const,
    impactFlash: 0,
    bounce: 0.25,
  };
  for (let i = 0; i < 60; i++) {
    stepCratePhysics(crate, 0.02, [ceiling]);
  }
  assert.ok(Math.abs(crate.y - 40) < 1.5, `Expected crate resting under ceiling at y=40, got ${crate.y}`);
  assert.equal(crate.grounded, true);
});

test('resolvePlayerCratePush transfers horizontal impulse when pushing from the side and ignores standing on top', () => {
  const crate = {
    x: 100,
    y: 100,
    w: 36,
    h: 36,
    vx: 0,
    vy: 0,
    rotZ: 0,
    angVel: 0,
    grounded: true,
    gravityDir: 1 as const,
    impactFlash: 0,
    bounce: 0.3,
  };

  // Player standing cleanly on top of crate should not push it sideways
  const onTop = { x: 102, y: 58, w: PLAYER_WIDTH, h: PLAYER_HEIGHT, vx: 180 };
  resolvePlayerCratePush(onTop, crate, 0.016);
  assert.equal(crate.vx, 0);

  // Player pushing into the left side of the crate should impart rightward velocity
  const sidePush = { x: 78, y: 94, w: PLAYER_WIDTH, h: PLAYER_HEIGHT, vx: 220 };
  resolvePlayerCratePush(sidePush, crate, 0.016);
  assert.ok(crate.vx > 0, `Expected crate to slide right when pushed, got vx=${crate.vx}`);
});

test('cycleGravityAxis cycles 2-way vs 4-way gravity fields correctly', () => {
  assert.equal(cycleGravityAxis('down', false), 'up');
  assert.equal(cycleGravityAxis('up', false), 'down');
  assert.equal(cycleGravityAxis('left', false), 'down');

  assert.equal(cycleGravityAxis('down', true), 'right');
  assert.equal(cycleGravityAxis('right', true), 'up');
  assert.equal(cycleGravityAxis('up', true), 'left');
  assert.equal(cycleGravityAxis('left', true), 'down');
});

test('resolvePlayerMotion4Way supports right and left wall-walking', () => {
  const rightWall: Rect = { x: 200, y: 0, w: 40, h: 400 };
  const playerR: Rect = { x: 170, y: 120, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const resR = resolvePlayerMotion4Way(playerR, 260, 0, 0.05, 'right', [rightWall], false);
  assert.equal(resR.grounded, true);
  assert.equal(resR.x, 200 - PLAYER_WIDTH);
  assert.equal(resR.vx, 0);

  const leftWall: Rect = { x: 0, y: 0, w: 40, h: 400 };
  const playerL: Rect = { x: 44, y: 120, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const resL = resolvePlayerMotion4Way(playerL, -260, 0, 0.05, 'left', [leftWall], false);
  assert.equal(resL.grounded, true);
  assert.equal(resL.x, 40);
  assert.equal(resL.vx, 0);
});

test('nudgeOutOfSolids pushes overlapping player clear of materialized platform', () => {
  const solid: Rect = { x: 100, y: 100, w: 120, h: 28 };
  const stuck: Rect = { x: 120, y: 90, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const safe = nudgeOutOfSolids(stuck, [solid]);
  const overlaps =
    safe.x < solid.x + solid.w &&
    safe.x + stuck.w > solid.x &&
    safe.y < solid.y + solid.h &&
    safe.y + stuck.h > solid.y;
  assert.equal(overlaps, false, 'Expected player to be nudged clear of solid');
});

test('Phantom shifts dimensions autonomously and Chrono Stalker resists Time Freeze & surges on Rewind', () => {
  const phantom = createObserverRuntime({
    id: 'ph1',
    x: 100,
    y: 100,
    patrolA: { x: 100, y: 100 },
    patrolB: { x: 260, y: 100 },
    speed: 100,
    visionRange: 260,
    phase: 'A',
    archetype: 'phantom',
  });
  const player: Rect = { x: 500, y: 100, w: PLAYER_WIDTH, h: PLAYER_HEIGHT };
  const startPhase = phantom.activePhase;
  for (let i = 0; i < 40; i++) {
    stepObserverAI(phantom, 0.15, player, true, 'A', [], false);
    if (phantom.activePhase !== startPhase) break;
  }
  assert.notEqual(phantom.activePhase, startPhase, 'Expected Phantom to autonomously shift dimension');

  const chrono = createObserverRuntime({
    id: 'ch1',
    x: 100,
    y: 100,
    patrolA: { x: 100, y: 100 },
    patrolB: { x: 300, y: 100 },
    speed: 120,
    visionRange: 260,
    phase: 'both',
    archetype: 'chrono',
  });
  const beforeFreezeX = chrono.x;
  stepObserverAI(chrono, 0.4, player, true, 'A', [], true, false);
  assert.notEqual(chrono.x, beforeFreezeX, 'Expected Chrono Stalker to slowly drift during Time Freeze');

  const surgeRes = stepObserverAI(chrono, 0.1, player, true, 'A', [], false, true);
  assert.equal(surgeRes.chronoSurged, true, 'Expected Chrono Stalker to surge when player rewinds');
});

test('The Observer boss progresses through phases 1 -> 2 -> 3 -> 4 -> defeated on unique relay hits', () => {
  const bossLevel = LEVELS.find((l) => l.boss != null);
  assert.ok(bossLevel && bossLevel.boss, 'Expected Level 05 to define The Observer boss');
  const boss = createBossRuntime(bossLevel.boss);
  assert.equal(boss.hp, 4);
  assert.equal(boss.phase, 1);

  const playerInArena: Rect = {
    x: boss.def.arena.x + 120,
    y: boss.def.arena.y + boss.def.arena.h - 100,
    w: PLAYER_WIDTH,
    h: PLAYER_HEIGHT,
  };
  const enterRes = stepBossAI(boss, 0.05, playerInArena, true, 'A', false);
  assert.equal(enterRes.enteredArena, true);
  assert.equal(boss.active, true);

  const r1 = damageBossByRelay(boss, 's5_a');
  assert.equal(r1.damaged, true);
  assert.equal(r1.newPhase, 2);
  assert.equal(boss.hp, 3);

  // Duplicate relay should be ignored
  const dup = damageBossByRelay(boss, 's5_a');
  assert.equal(dup.damaged, false);
  assert.equal(boss.hp, 3);

  const r2 = damageBossByRelay(boss, 's5_b');
  assert.equal(r2.newPhase, 3);
  assert.equal(boss.hp, 2);

  const r3 = damageBossByRelay(boss, 's5_c');
  assert.equal(r3.newPhase, 4);
  assert.equal(boss.hp, 1);

  const r4 = damageBossByRelay(boss, 's5_d');
  assert.equal(r4.defeated, true);
  assert.equal(boss.defeated, true);
  const allRelays = new Set(['s5_a', 's5_b', 's5_c', 's5_d']);
  assert.equal(canActivateExit(bossLevel, allRelays, false), false);
  assert.equal(canActivateExit(bossLevel, allRelays, true), true);
});

test('rotating laser and moving hazard helpers produce deterministic geometry', () => {
  const rot = {
    id: 'rl',
    x: 100,
    y: 100,
    w: 20,
    h: 20,
    type: 'rotating_laser' as const,
    radius: 100,
    angularSpeed: Math.PI / 2,
    startAngle: 0,
  };
  const s0 = getRotatingLaserSegment(rot, 0);
  assert.equal(Math.round(s0.tx), 210);
  assert.equal(Math.round(s0.ty), 110);
  const s1 = getRotatingLaserSegment(rot, 1);
  assert.equal(Math.round(s1.tx), 110);
  assert.equal(Math.round(s1.ty), 210);

  const crusher = {
    id: 'cr',
    x: 50,
    y: 50,
    w: 60,
    h: 40,
    type: 'crusher' as const,
    cyclePeriod: 2.0,
    travelY: 100,
    cycleOffset: 0,
  };
  const topRect = getMovingHazardRect(crusher, 0.1);
  const slamRect = getMovingHazardRect(crusher, 1.1);
  assert.equal(topRect.y, 50);
  assert.equal(slamRect.y, 150);

  const spikeShuttle = {
    id: 'ms',
    x: 0,
    y: 200,
    w: 40,
    h: 16,
    type: 'moving_spikes' as const,
    travelX: 120,
    moveSpeed: 1,
    cycleOffset: 0,
  };
  const p0 = getMovingHazardRect(spikeShuttle, 0);
  const pPeak = getMovingHazardRect(spikeShuttle, Math.PI / 2);
  assert.ok(pPeak.x > p0.x, 'Expected moving spike shuttle to advance along travelX');
});

test('detectWallContact identifies left and right vertical walls accurately', () => {
  const leftWall: Rect = { x: 0, y: 0, w: 30, h: 300 };
  const rightWall: Rect = { x: 200, y: 0, w: 30, h: 300 };
  assert.equal(
    detectWallContact({ x: 31, y: 100, w: PLAYER_WIDTH, h: PLAYER_HEIGHT }, [leftWall, rightWall]),
    -1
  );
  assert.equal(
    detectWallContact({ x: 175, y: 100, w: PLAYER_WIDTH, h: PLAYER_HEIGHT }, [leftWall, rightWall]),
    1
  );
  assert.equal(
    detectWallContact({ x: 100, y: 100, w: PLAYER_WIDTH, h: PLAYER_HEIGHT }, [leftWall, rightWall]),
    0
  );
});

test('completion ranks, achievements, and difficulty profiles scale cleanly', () => {
  assert.ok(DIFFICULTY_PROFILES.nightmare.energyCostMult > DIFFICULTY_PROFILES.hard.energyCostMult);
  assert.ok(DIFFICULTY_PROFILES.hard.enemySpeedMult > DIFFICULTY_PROFILES.normal.enemySpeedMult);
  assert.equal(computeCompletionRank(30, 0, 4, 4, 'nightmare'), 'S');
  assert.equal(computeCompletionRank(120, 12, 0, 4, 'normal'), 'C');

  const base = createDefaultSave();
  const res = computeCompletionUpdate(
    base,
    5,
    38,
    ['l5_f1', 'l5_f2', 'l5_f3', 'l5_f4'],
    TOTAL_LEVELS,
    0,
    'nightmare',
    4,
    true,
    4
  );
  assert.equal(res.rank, 'S');
  assert.equal(res.nextSave.levels[5].bestDifficulty, 'nightmare');
  assert.equal(res.nextSave.levels[5].bestDeaths, 0);
  assert.ok(res.newAchievements.includes('FIRST_BREACH'));
  assert.ok(res.newAchievements.includes('UNTOUCHABLE'));
  assert.ok(res.newAchievements.includes('SPEEDRUNNER'));
  assert.ok(res.newAchievements.includes('ARCHIVIST'));
  assert.ok(res.newAchievements.includes('OBSERVER_SLAYER'));
  assert.ok(res.newAchievements.includes('NIGHTMARE_WALKER'));
  assert.ok(res.newAchievements.includes('WALL_DANCER'));

  const sanitized = sanitizeSaveData({
    settings: { difficulty: 'nightmare' },
    totalDeaths: 17,
    achievements: ['FIRST_BREACH'],
  });
  assert.equal(sanitized.settings.difficulty, 'nightmare');
  assert.equal(sanitized.totalDeaths, 17);
  assert.deepEqual(sanitized.achievements, ['FIRST_BREACH']);
});

test('every level provides recharge stations to prevent energy softlocks', () => {
  for (const lvl of LEVELS) {
    assert.ok(
      lvl.rechargeStations && lvl.rechargeStations.length >= 1,
      `Level ${lvl.id} should include at least one recharge station`
    );
  }
});




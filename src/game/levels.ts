import { LEVEL_THEMES } from './constants';
import type { LevelDef } from './types';

export const LEVELS: LevelDef[] = [
  // =========================================================================
  // LEVEL 01 — AWAKENING
  // Introduces movement, jumping, moving platforms, switch/door, terminals
  // =========================================================================
  {
    id: 1,
    code: '01',
    title: 'Awakening',
    subtitle: 'Memory Chamber A',
    worldWidth: 2660,
    worldHeight: 780,
    spawn: { x: 110, y: 540 },
    exit: { x: 2470, y: 326, w: 58, h: 94 },
    abilities: [],
    theme: LEVEL_THEMES.awakening,
    ambientPropSeed: 101,
    platforms: [
      // Left boundary wall
      { id: 'l1_wall_l', x: -40, y: 0, w: 40, h: 780, kind: 'solid' },
      // Opening atrium
      { id: 'l1_p1', x: 0, y: 600, w: 460, h: 200, kind: 'solid' },
      // Ceiling arch in atrium for depth framing
      { id: 'l1_c1', x: 0, y: 0, w: 360, h: 120, kind: 'pillar' },
      // Ledge after first gap (gap = 110px)
      { id: 'l1_p2', x: 570, y: 560, w: 200, h: 240, kind: 'solid' },
      // Elevated terrace (gap = 55px, dy = 60px)
      { id: 'l1_p3', x: 825, y: 500, w: 185, h: 300, kind: 'solid' },
      // Spike pit floor below moving platform
      { id: 'l1_pit', x: 1010, y: 650, w: 350, h: 150, kind: 'solid' },
      // Checkpoint landing
      { id: 'l1_p4', x: 1360, y: 520, w: 780, h: 280, kind: 'solid' },
      // Upper switch terrace (dy = 80px)
      { id: 'l1_p5', x: 1570, y: 440, w: 260, h: 24, kind: 'bridge' },
      // Door housing ceiling overhang
      { id: 'l1_over', x: 1965, y: 0, w: 62, h: 380, kind: 'pillar' },
      // Final stepping platform (gap = 85px, dy = 50px)
      { id: 'l1_p6', x: 2225, y: 470, w: 120, h: 330, kind: 'solid' },
      // Exit terrace (gap = 55px, dy = 50px)
      { id: 'l1_p7', x: 2400, y: 420, w: 260, h: 380, kind: 'solid' },
      // Right boundary wall
      { id: 'l1_wall_r', x: 2660, y: 0, w: 40, h: 780, kind: 'solid' },
    ],
    movingPlatforms: [
      {
        id: 'l1_mp1',
        w: 118,
        h: 22,
        ax: 1030,
        ay: 505,
        bx: 1225,
        by: 505,
        speed: 92,
        pauseAtEnd: 0.45,
      },
    ],
    hazards: [
      { id: 'l1_sp1', x: 1020, y: 626, w: 330, h: 24, type: 'spikes', orientation: 'up' },
      { id: 'l1_ms1', x: 1475, y: 498, w: 54, h: 22, type: 'moving_spikes', travelX: 110, travelY: 0, moveSpeed: 1.5, label: 'SPIKE SHUTTLE' },
      { id: 'l1_el1', x: 2110, y: 510, w: 120, h: 14, type: 'electric', cyclePeriod: 2.8, activeDuration: 1.15, cycleOffset: 0.4, label: 'ELECTRIFIED DECK' },
    ],
    rechargeStations: [
      { id: 'l1_rc1', x: 1405, y: 520 },
    ],
    gravityZones: [],
    switches: [
      { id: 's1_door', x: 1730, y: 424, w: 36, h: 16, targetDoorId: 'l1_d1', stayOpen: true },
    ],
    doors: [
      { id: 'l1_d1', x: 1980, y: 380, w: 28, h: 140, label: 'LOCK 01' },
    ],
    fragments: [
      { id: 'l1_f1', x: 670, y: 495, title: 'Echo Trace I' },
      { id: 'l1_f2', x: 1625, y: 375, title: 'Quiet Corridor' },
      { id: 'l1_f3', x: 2285, y: 395, title: 'Pulse Signature' },
      { id: 'l1_s1', x: 145, y: 445, title: 'Hidden Atrium Cache', secret: true },
    ],
    checkpoints: [
      { id: 'l1_cp1', x: 1445, y: 520 },
    ],
    terminals: [
      {
        id: 'l1_t1',
        x: 255,
        y: 600,
        speaker: 'UNKNOWN SIGNAL',
        message: 'You are not supposed to be awake. Stay quiet. Keep moving right.',
      },
      {
        id: 'l1_t2',
        x: 915,
        y: 500,
        speaker: 'CHAMBER LOG 01',
        message: 'Memory sector integrity at 14%. Residual subject walking between archived frames.',
      },
      {
        id: 'l1_t3',
        x: 2070,
        y: 520,
        speaker: 'SYSTEM ANOMALY',
        message: 'Unrecognized input signature detected. This terminal remembers your hands.',
      },
    ],
    observers: [],
    crates: [
      { id: 'l1_cr1', x: 345, y: 556, size: 38, bounce: 0.34 },
      { id: 'l1_cr2', x: 1650, y: 396, size: 36, bounce: 0.32 },
    ],
    hints: [
      { x: 185, y: 505, text: 'MOVE', keyBadge: 'A / D' },
      { x: 430, y: 510, text: 'JUMP', keyBadge: 'SPACE' },
      { x: 1748, y: 380, text: 'PRESSURE LOCK' },
    ],
  },

  // =========================================================================
  // LEVEL 02 — BROKEN TIME
  // Introduces TIME REWIND [Q] and TIME FREEZE [E]
  // =========================================================================
  {
    id: 2,
    code: '02',
    title: 'Broken Time',
    subtitle: 'Chrono Conduit B',
    worldWidth: 2940,
    worldHeight: 820,
    spawn: { x: 100, y: 540 },
    exit: { x: 2770, y: 316, w: 58, h: 94 },
    abilities: ['rewind', 'freeze'],
    theme: LEVEL_THEMES.brokenTime,
    ambientPropSeed: 202,
    platforms: [
      { id: 'l2_wall_l', x: -40, y: 0, w: 40, h: 820, kind: 'solid' },
      { id: 'l2_p1', x: 0, y: 600, w: 430, h: 240, kind: 'solid' },
      // Crumble bridges showcasing Time Rewind
      { id: 'l2_cb1', x: 495, y: 560, w: 140, h: 24, kind: 'crumble', crumbleDelay: 0.65 },
      { id: 'l2_cb2', x: 700, y: 530, w: 140, h: 24, kind: 'crumble', crumbleDelay: 0.65 },
      // Safe landing before laser corridor
      { id: 'l2_p2', x: 910, y: 560, w: 870, h: 280, kind: 'solid' },
      // Laser corridor ceiling
      { id: 'l2_c1', x: 1120, y: 0, w: 620, h: 320, kind: 'solid' },
      // High exit shaft landing
      { id: 'l2_p3', x: 2170, y: 410, w: 250, h: 430, kind: 'solid' },
      // Final crumble sprint
      { id: 'l2_cb3', x: 2485, y: 410, w: 120, h: 24, kind: 'crumble', crumbleDelay: 0.7 },
      // Exit terrace
      { id: 'l2_p4', x: 2665, y: 410, w: 275, h: 430, kind: 'solid' },
      { id: 'l2_wall_r', x: 2940, y: 0, w: 40, h: 820, kind: 'solid' },
    ],
    movingPlatforms: [
      {
        id: 'l2_mp1',
        w: 126,
        h: 22,
        ax: 1835,
        ay: 550,
        bx: 2010,
        by: 410,
        speed: 122,
        pauseAtEnd: 0.35,
      },
    ],
    hazards: [
      // Three cycling lasers in the corridor — best crossed with Time Freeze [E]
      {
        id: 'l2_las1',
        x: 1245,
        y: 320,
        w: 14,
        h: 240,
        type: 'laser',
        cyclePeriod: 2.4,
        activeDuration: 1.55,
        cycleOffset: 0,
      },
      {
        id: 'l2_las2',
        x: 1425,
        y: 320,
        w: 14,
        h: 240,
        type: 'laser',
        cyclePeriod: 2.4,
        activeDuration: 1.55,
        cycleOffset: 0.8,
      },
      {
        id: 'l2_las3',
        x: 1605,
        y: 320,
        w: 14,
        h: 240,
        type: 'laser',
        cyclePeriod: 2.4,
        activeDuration: 1.55,
        cycleOffset: 1.6,
      },
      // Mid-shaft cycling laser
      {
        id: 'l2_las4',
        x: 1965,
        y: 160,
        w: 14,
        h: 205,
        type: 'laser',
        cyclePeriod: 2.2,
        activeDuration: 1.35,
        cycleOffset: 0.4,
      },
      // Crushing hydraulic press over corridor entrance
      {
        id: 'l2_cr1',
        x: 1125,
        y: 350,
        w: 68,
        h: 44,
        type: 'crusher',
        travelY: 166,
        cyclePeriod: 2.9,
        cycleOffset: 0.2,
        label: 'CRUSHING PRESS',
      },
      // Rotating security emitter sweeping the late shaft
      {
        id: 'l2_rot1',
        x: 2350,
        y: 390,
        w: 22,
        h: 22,
        type: 'rotating_laser',
        radius: 108,
        angularSpeed: 1.35,
        startAngle: 0.4,
        label: 'ROTATING EMITTER',
      },
    ],
    rechargeStations: [
      { id: 'l2_rc1', x: 1055, y: 560 },
      { id: 'l2_rc2', x: 1790, y: 560 },
    ],
    gravityZones: [],
    switches: [],
    doors: [],
    fragments: [
      { id: 'l2_f1', x: 770, y: 455, title: 'Fractured Clock' },
      { id: 'l2_f2', x: 1432, y: 420, title: 'Stopped Breath' },
      { id: 'l2_f3', x: 2545, y: 335, title: 'Second Hand' },
      { id: 'l2_s1', x: 2255, y: 265, title: 'Chrono Anomaly', secret: true },
    ],
    checkpoints: [
      { id: 'l2_cp1', x: 1010, y: 560 },
      { id: 'l2_cp2', x: 1730, y: 560 },
    ],
    terminals: [
      {
        id: 'l2_t1',
        x: 235,
        y: 600,
        speaker: 'GLITCH PROTOCOL',
        message: 'Temporal buffer unlocked. Hold [Q] to rewind fractured bridges and mistakes. Press [E] to freeze hazards.',
      },
      {
        id: 'l2_t2',
        x: 2260,
        y: 410,
        speaker: 'ARCHIVED VOICE',
        message: 'The world is not broken stone. It is a memory loop running out of frames to play.',
      },
    ],
    observers: [
      {
        id: 'l2_chrono1',
        x: 1520,
        y: 450,
        patrolA: { x: 1310, y: 450 },
        patrolB: { x: 1690, y: 450 },
        speed: 90,
        visionRange: 235,
        phase: 'both',
        archetype: 'chrono',
      },
    ],
    crates: [
      { id: 'l2_cr1', x: 315, y: 556, size: 38, bounce: 0.36 },
      { id: 'l2_cr2', x: 1090, y: 516, size: 36, bounce: 0.34 },
    ],
    hints: [
      { x: 565, y: 495, text: 'REWIND BRIDGE', keyBadge: 'Q' },
      { x: 1185, y: 470, text: 'FREEZE LASERS', keyBadge: 'E' },
    ],
  },

  // =========================================================================
  // LEVEL 03 — THE INVERSION
  // Introduces GRAVITY SHIFT [R] and first patrolling OBSERVER cameo
  // =========================================================================
  {
    id: 3,
    code: '03',
    title: 'The Inversion',
    subtitle: 'Vertical Spire C',
    worldWidth: 3020,
    worldHeight: 860,
    spawn: { x: 100, y: 580 },
    exit: { x: 2825, y: 506, w: 58, h: 94 },
    abilities: ['rewind', 'freeze', 'gravity'],
    freeGravity: false,
    theme: LEVEL_THEMES.inversion,
    ambientPropSeed: 303,
    platforms: [
      { id: 'l3_wall_l', x: -40, y: 0, w: 40, h: 860, kind: 'solid' },
      // Opening floor
      { id: 'l3_p1', x: 0, y: 640, w: 1090, h: 240, kind: 'solid' },
      // Zone 1 ceiling track
      { id: 'l3_c1', x: 430, y: 120, w: 660, h: 48, kind: 'solid' },
      // Mid-hall checkpoint platform
      { id: 'l3_p2', x: 1090, y: 600, w: 990, h: 280, kind: 'solid' },
      // Zone 2 ceiling track
      { id: 'l3_c2', x: 1340, y: 130, w: 740, h: 48, kind: 'solid' },
      // Final Observer hall
      { id: 'l3_p3', x: 2080, y: 600, w: 940, h: 280, kind: 'solid' },
      { id: 'l3_c3', x: 2080, y: 130, w: 940, h: 48, kind: 'solid' },
      // Stealth cover pillar mid-floor
      { id: 'l3_cover1', x: 2380, y: 450, w: 36, h: 150, kind: 'pillar' },
      // High alcove shelf under ceiling for Fragment 3
      { id: 'l3_shelf', x: 2520, y: 310, w: 120, h: 22, kind: 'bridge' },
      { id: 'l3_wall_r', x: 3020, y: 0, w: 40, h: 860, kind: 'solid' },
    ],
    movingPlatforms: [
      {
        id: 'l3_mp1',
        w: 112,
        h: 22,
        ax: 1860,
        ay: 260,
        bx: 1860,
        by: 520,
        speed: 98,
        pauseAtEnd: 0.4,
      },
    ],
    hazards: [
      // Zone 1 floor spikes (walk on ceiling above them!)
      { id: 'l3_sp1', x: 540, y: 616, w: 430, h: 24, type: 'spikes', orientation: 'up' },
      // Zone 2 ceiling spikes first half, floor spikes second half
      { id: 'l3_sp2', x: 1410, y: 178, w: 165, h: 24, type: 'spikes', orientation: 'down' },
      { id: 'l3_sp3', x: 1560, y: 576, w: 280, h: 24, type: 'spikes', orientation: 'up' },
      // Gentle floor laser at end of Zone 2
      {
        id: 'l3_las1',
        x: 1995,
        y: 350,
        w: 14,
        h: 250,
        type: 'laser',
        cyclePeriod: 2.8,
        activeDuration: 1.5,
        cycleOffset: 0.2,
      },
      // Rotating emitter inside 4-way gravity field
      {
        id: 'l3_rot1',
        x: 1700,
        y: 385,
        w: 22,
        h: 22,
        type: 'rotating_laser',
        radius: 112,
        angularSpeed: -1.4,
        startAngle: 1.1,
        label: 'ROTATING EMITTER',
      },
      // Electrified ceiling section forcing mid-air inversion timing
      {
        id: 'l3_el1',
        x: 840,
        y: 168,
        w: 130,
        h: 14,
        type: 'electric',
        cyclePeriod: 2.6,
        activeDuration: 1.1,
        cycleOffset: 0.7,
        label: 'ELECTRIFIED CEILING',
      },
    ],
    rechargeStations: [
      { id: 'l3_rc1', x: 1225, y: 600 },
      { id: 'l3_rc2', x: 2175, y: 600 },
    ],
    gravityZones: [
      { id: 'l3_gz1', x: 430, y: 168, w: 660, h: 472, label: 'GRAV FIELD' },
      { id: 'l3_gz2', x: 1340, y: 178, w: 740, h: 422, label: '4-WAY FIELD', allowSideways: true },
      { id: 'l3_gz3', x: 2150, y: 178, w: 580, h: 422, label: 'GRAV FIELD' },
    ],
    switches: [],
    doors: [],
    fragments: [
      { id: 'l3_f1', x: 755, y: 218, title: 'Inverted Horizon' },
      { id: 'l3_f2', x: 1700, y: 225, title: 'Zero Weight' },
      { id: 'l3_f3', x: 2580, y: 265, title: 'The Watchtower' },
      { id: 'l3_s1', x: 1990, y: 220, title: 'Wall-Walk Shard', secret: true },
    ],
    checkpoints: [
      { id: 'l3_cp1', x: 1185, y: 600 },
      { id: 'l3_cp2', x: 2135, y: 600 },
    ],
    terminals: [
      {
        id: 'l3_t1',
        x: 235,
        y: 640,
        speaker: 'GRAVITY MODULE',
        message: 'Up and down are only parameters. Inside blue fields press [R] to flip gravity — mid-chamber fields even unlock sideways wall gravity.',
      },
      {
        id: 'l3_t2',
        x: 2210,
        y: 600,
        speaker: 'SURVEILLANCE NODE',
        message: 'A Sentinel patrols ahead. Flip to the ceiling or freeze it with [E] to pass unseen.',
      },
    ],
    observers: [
      {
        id: 'l3_obs1',
        x: 2490,
        y: 410,
        patrolA: { x: 2320, y: 410 },
        patrolB: { x: 2660, y: 410 },
        speed: 82,
        visionRange: 255,
        phase: 'A',
        archetype: 'sentinel',
      },
    ],
    crates: [
      { id: 'l3_cr1', x: 330, y: 596, size: 38, bounce: 0.34 },
      { id: 'l3_cr2', x: 1280, y: 556, size: 38, bounce: 0.34 },
    ],
    hints: [
      { x: 485, y: 545, text: 'INVERT GRAVITY', keyBadge: 'R' },
      { x: 1480, y: 480, text: '4-WAY GRAVITY', keyBadge: 'R' },
      { x: 2295, y: 510, text: 'EVADE SENTINEL' },
    ],
  },

  // =========================================================================
  // LEVEL 04 — TWO WORLDS
  // Introduces DIMENSION SHIFT [F] between ECHO (A) and NULL (B)
  // =========================================================================
  {
    id: 4,
    code: '04',
    title: 'Two Worlds',
    subtitle: 'Fractured Archive D',
    worldWidth: 3320,
    worldHeight: 840,
    spawn: { x: 100, y: 540 },
    exit: { x: 3155, y: 366, w: 58, h: 94 },
    abilities: ['rewind', 'freeze', 'gravity', 'dimension'],
    freeGravity: true,
    theme: LEVEL_THEMES.twoWorlds,
    ambientPropSeed: 404,
    platforms: [
      { id: 'l4_wall_l', x: -40, y: 0, w: 40, h: 840, kind: 'solid' },
      // Spawn slab (both dimensions)
      { id: 'l4_p1', x: 0, y: 600, w: 440, h: 260, kind: 'solid', phase: 'both' },
      // Phase-alternating stepping stones (gaps <= 95px)
      { id: 'l4_a1', x: 505, y: 560, w: 150, h: 26, kind: 'glass', phase: 'A' },
      { id: 'l4_b1', x: 715, y: 525, w: 150, h: 26, kind: 'glass', phase: 'B' },
      { id: 'l4_a2', x: 925, y: 525, w: 150, h: 26, kind: 'glass', phase: 'A' },
      // Solid checkpoint hub
      { id: 'l4_p2', x: 1135, y: 520, w: 740, h: 340, kind: 'solid', phase: 'both' },
      // Overhang housing phase door
      { id: 'l4_over', x: 1380, y: 0, w: 56, h: 360, kind: 'pillar', phase: 'both' },
      // Dual-phase stealth hall
      { id: 'l4_p3', x: 1875, y: 560, w: 325, h: 300, kind: 'solid', phase: 'both' },
      { id: 'l4_c1', x: 1875, y: 150, w: 860, h: 42, kind: 'solid', phase: 'both' },
      { id: 'l4_b2', x: 2265, y: 495, w: 175, h: 26, kind: 'glass', phase: 'B' },
      { id: 'l4_a3', x: 2495, y: 465, w: 175, h: 26, kind: 'glass', phase: 'A' },
      // Checkpoint 2 slab
      { id: 'l4_p4', x: 2720, y: 520, w: 180, h: 340, kind: 'solid', phase: 'both' },
      // Final Null jump
      { id: 'l4_b3', x: 2950, y: 485, w: 110, h: 26, kind: 'glass', phase: 'B' },
      // Exit slab
      { id: 'l4_p5', x: 3095, y: 460, w: 225, h: 400, kind: 'solid', phase: 'both' },
      { id: 'l4_wall_r', x: 3320, y: 0, w: 40, h: 840, kind: 'solid' },
    ],
    movingPlatforms: [],
    hazards: [
      // Phase-exclusive floor spikes inside corridor
      { id: 'l4_sp1', x: 1505, y: 496, w: 95, h: 24, type: 'spikes', orientation: 'up', phase: 'B' },
      { id: 'l4_sp2', x: 1655, y: 496, w: 95, h: 24, type: 'spikes', orientation: 'up', phase: 'A' },
      // Crushing press inside phase swap chamber
      { id: 'l4_cr1', x: 1980, y: 310, w: 72, h: 42, type: 'crusher', travelY: 168, cyclePeriod: 2.7, cycleOffset: 0.5, label: 'CRUSHING PRESS' },
      // Phase-shifted energy barrier forcing ECHO/NULL anticipation
      { id: 'l4_ef1', x: 2440, y: 335, w: 22, h: 165, type: 'energy_field', phase: 'A', label: 'ECHO ENERGY FIELD' },
      // Moving spike shuttle along late corridor
      { id: 'l4_ms1', x: 2560, y: 496, w: 58, h: 22, type: 'moving_spikes', travelX: 120, travelY: 0, moveSpeed: 1.85, label: 'SPIKE SHUTTLE' },
    ],
    rechargeStations: [
      { id: 'l4_rc1', x: 1290, y: 520 },
      { id: 'l4_rc2', x: 2835, y: 520 },
    ],
    gravityZones: [],
    switches: [],
    doors: [
      // Solid in A, automatically open in Dimension B!
      {
        id: 'l4_d1',
        x: 1394,
        y: 360,
        w: 28,
        h: 160,
        openInDimensionB: true,
        label: 'ECHO SEAL',
      },
    ],
    fragments: [
      { id: 'l4_f1', x: 790, y: 455, phase: 'B', title: 'Deleted Copy' },
      { id: 'l4_f2', x: 2352, y: 425, phase: 'B', title: 'Ghost Architecture' },
      { id: 'l4_f3', x: 2582, y: 245, phase: 'A', title: 'The Other Name' },
      { id: 'l4_s1', x: 1320, y: 270, phase: 'B', title: 'NULL Vault Relic', secret: true },
    ],
    checkpoints: [
      { id: 'l4_cp1', x: 1245, y: 520 },
      { id: 'l4_cp2', x: 2790, y: 520 },
    ],
    terminals: [
      {
        id: 'l4_t1',
        x: 240,
        y: 600,
        speaker: 'PHASE RELAY',
        message: 'Two versions of this archive exist at once. Press [F] to shift between ECHO and NULL.',
      },
      {
        id: 'l4_t2',
        x: 1810,
        y: 520,
        speaker: 'FRAGMENT 04-B',
        message: 'NULL was meant to store erased memories. Instead, it preserved everyone you wanted to remember.',
      },
      {
        id: 'l4_t3',
        x: 2835,
        y: 520,
        speaker: 'ACCESS OVERRIDE',
        message: 'Wait. Your designation is not Subject 09. It is overwritten with the word: ARCHITECT.',
      },
    ],
    observers: [
      {
        id: 'l4_phantom1',
        x: 2360,
        y: 360,
        patrolA: { x: 2150, y: 360 },
        patrolB: { x: 2600, y: 360 },
        speed: 96,
        visionRange: 275,
        phase: 'A',
        archetype: 'phantom',
      },
    ],
    crates: [
      { id: 'l4_cr1', x: 325, y: 556, size: 38, bounce: 0.32 },
      { id: 'l4_cr2', x: 1960, y: 516, size: 38, bounce: 0.34, phase: 'B' },
    ],
    hints: [
      { x: 680, y: 470, text: 'SHIFT DIMENSION', keyBadge: 'F' },
      { x: 1345, y: 420, text: 'PASS IN NULL', keyBadge: 'F' },
    ],
  },

  // =========================================================================
  // LEVEL 05 — THE OBSERVER
  // Finale: All abilities united + Adaptive Hunter Observer + 2-Switch Core
  // =========================================================================
  {
    id: 5,
    code: '05',
    title: 'The Observer',
    subtitle: 'Core Nexus E',
    worldWidth: 3640,
    worldHeight: 880,
    spawn: { x: 100, y: 600 },
    exit: {
      x: 3440,
      y: 546,
      w: 62,
      h: 94,
      requiredSwitches: ['s5_a', 's5_b', 's5_c', 's5_d'],
      requiresBossDefeat: true,
    },
    abilities: ['rewind', 'freeze', 'gravity', 'dimension'],
    freeGravity: true,
    theme: LEVEL_THEMES.observer,
    ambientPropSeed: 505,
    platforms: [
      { id: 'l5_wall_l', x: -40, y: 0, w: 40, h: 880, kind: 'solid' },
      // Act I — Fractured Time & Dimension approach
      { id: 'l5_p1', x: 0, y: 660, w: 420, h: 240, kind: 'solid' },
      { id: 'l5_cb1', x: 485, y: 620, w: 130, h: 24, kind: 'crumble', crumbleDelay: 0.65 },
      { id: 'l5_a1', x: 675, y: 580, w: 135, h: 26, kind: 'glass', phase: 'A' },
      { id: 'l5_b1', x: 870, y: 545, w: 135, h: 26, kind: 'glass', phase: 'B' },
      // Checkpoint 1 hub
      { id: 'l5_p2', x: 1065, y: 560, w: 300, h: 340, kind: 'solid' },
      // Act II — Inverted Sentinel Shaft
      { id: 'l5_p3', x: 1365, y: 640, w: 740, h: 260, kind: 'solid' },
      { id: 'l5_c2', x: 1365, y: 150, w: 740, h: 44, kind: 'solid' },
      // Checkpoint 2 landing
      { id: 'l5_p4', x: 2105, y: 560, w: 265, h: 340, kind: 'solid' },
      // Act III — The Observer's Boss Vault
      { id: 'l5_vault_floor', x: 2370, y: 640, w: 1270, h: 260, kind: 'solid' },
      { id: 'l5_vault_ceil', x: 2370, y: 140, w: 1270, h: 44, kind: 'solid' },
      // Cover pillars inside the vault
      { id: 'l5_pil1', x: 2595, y: 490, w: 34, h: 150, kind: 'pillar' },
      { id: 'l5_pil2', x: 2920, y: 470, w: 34, h: 170, kind: 'pillar' },
      { id: 'l5_pil3', x: 3240, y: 490, w: 34, h: 150, kind: 'pillar' },
      // Vault aerial ledges to reach the three Boss Relay Locks
      { id: 'l5_vp1', x: 2480, y: 490, w: 115, h: 22, kind: 'glass', phase: 'A' },
      { id: 'l5_vp2', x: 2705, y: 410, w: 165, h: 24, kind: 'glass', phase: 'B' },
      { id: 'l5_vp3', x: 3020, y: 410, w: 165, h: 24, kind: 'glass', phase: 'A' },
      { id: 'l5_vp_top', x: 2875, y: 315, w: 130, h: 22, kind: 'bridge', phase: 'both' },
      { id: 'l5_vp4', x: 3274, y: 500, w: 110, h: 22, kind: 'glass', phase: 'B' },
      { id: 'l5_wall_r', x: 3640, y: 0, w: 40, h: 880, kind: 'solid' },
    ],
    movingPlatforms: [
      {
        id: 'l5_mp1',
        w: 124,
        h: 22,
        ax: 1500,
        ay: 460,
        bx: 1860,
        by: 460,
        speed: 112,
        pauseAtEnd: 0.3,
      },
    ],
    hazards: [
      // Laser over Phase B ledge in Act I
      {
        id: 'l5_las1',
        x: 932,
        y: 360,
        w: 14,
        h: 185,
        type: 'laser',
        cyclePeriod: 2.3,
        activeDuration: 1.4,
        cycleOffset: 0.3,
        phase: 'both',
      },
      // Spike trench in Act II
      { id: 'l5_sp1', x: 1445, y: 616, w: 575, h: 24, type: 'spikes', orientation: 'up' },
      // Vault cycling floor laser between pillars
      {
        id: 'l5_las2',
        x: 2785,
        y: 434,
        w: 14,
        h: 206,
        type: 'laser',
        cyclePeriod: 2.6,
        activeDuration: 1.3,
        cycleOffset: 0.9,
        phase: 'A',
      },
      // Rotating emitter inside Act II gravity shaft
      {
        id: 'l5_rot1',
        x: 1715,
        y: 405,
        w: 22,
        h: 22,
        type: 'rotating_laser',
        radius: 105,
        angularSpeed: 1.55,
        startAngle: 0,
        label: 'ROTATING EMITTER',
      },
      // Electrified floor pulse inside Boss Vault
      {
        id: 'l5_el1',
        x: 3005,
        y: 626,
        w: 155,
        h: 14,
        type: 'electric',
        cyclePeriod: 3.1,
        activeDuration: 1.15,
        cycleOffset: 1.2,
        label: 'ELECTRIFIED VAULT',
      },
    ],
    rechargeStations: [
      { id: 'l5_rc1', x: 1225, y: 560 },
      { id: 'l5_rc2', x: 2275, y: 560 },
      { id: 'l5_rc3', x: 2665, y: 640 },
    ],
    gravityZones: [
      { id: 'l5_gz1', x: 1365, y: 194, w: 740, h: 446, label: 'CORE GRAV', allowSideways: true },
    ],
    switches: [
      { id: 's5_a', x: 2770, y: 394, w: 38, h: 16, targetDoorId: 'core_exit', phase: 'B', stayOpen: true, bossRelay: true },
      { id: 's5_b', x: 3085, y: 394, w: 38, h: 16, targetDoorId: 'core_exit', phase: 'A', stayOpen: true, bossRelay: true },
      { id: 's5_c', x: 2920, y: 299, w: 38, h: 16, targetDoorId: 'core_exit', phase: 'both', stayOpen: true, bossRelay: true },
      { id: 's5_d', x: 3308, y: 484, w: 38, h: 16, targetDoorId: 'core_exit', phase: 'B', stayOpen: true, bossRelay: true },
    ],
    doors: [],
    fragments: [
      { id: 'l5_f1', x: 740, y: 505, phase: 'A', title: 'Shattered Lens' },
      { id: 'l5_f2', x: 1735, y: 240, title: 'Upside Sanctuary' },
      { id: 'l5_f3', x: 2937, y: 245, title: 'Architect Key' },
      { id: 'l5_s1', x: 1120, y: 400, title: 'Hidden Nexus Core', secret: true },
    ],
    checkpoints: [
      { id: 'l5_cp1', x: 1185, y: 560 },
      { id: 'l5_cp2', x: 2230, y: 560 },
    ],
    terminals: [
      {
        id: 'l5_t1',
        x: 235,
        y: 660,
        speaker: 'CORE NEXUS',
        message: 'Three relay locks power THE OBSERVER shield inside the vault. Overload all three across both dimensions to break its core.',
      },
      {
        id: 'l5_t2',
        x: 2445,
        y: 640,
        speaker: 'FINAL LOG',
        message: 'Trigger NULL, ECHO, and OVERLOAD relays to shatter The Observer. Use [E] Freeze and cover pillars to survive its phases.',
      },
    ],
    observers: [
      // Act II Chrono Stalker patrolling the inverted shaft
      {
        id: 'l5_chrono1',
        x: 1710,
        y: 325,
        patrolA: { x: 1520, y: 325 },
        patrolB: { x: 1920, y: 325 },
        speed: 96,
        visionRange: 255,
        phase: 'B',
        archetype: 'chrono',
      },
    ],
    boss: {
      id: 'boss_observer',
      name: 'THE OBSERVER',
      arena: { x: 2370, y: 184, w: 1270, h: 456 },
      centerX: 2935,
      centerY: 280,
      maxHp: 4,
      relaySwitchIds: ['s5_a', 's5_b', 's5_c', 's5_d'],
    },
    crates: [
      { id: 'l5_cr1', x: 300, y: 616, size: 38, bounce: 0.35 },
      { id: 'l5_cr2', x: 2515, y: 596, size: 38, bounce: 0.32 },
      { id: 'l5_cr3', x: 3060, y: 596, size: 38, bounce: 0.32 },
    ],
    hints: [
      { x: 2789, y: 350, text: 'RELAY I (NULL)', phase: 'B' },
      { x: 3104, y: 350, text: 'RELAY II (ECHO)', phase: 'A' },
      { x: 2939, y: 265, text: 'OVERLOAD RELAY' },
    ],
  },
];

export function getLevelById(id: number): LevelDef {
  return LEVELS.find((lvl) => lvl.id === id) ?? LEVELS[0];
}

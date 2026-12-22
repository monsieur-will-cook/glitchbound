import { getHazardCycleWarning, isHazardActive, isPhaseActive } from './physics';
import type { ParticlePool } from './particles';
import type {
  CrumbleRuntime,
  Dimension,
  LevelDef,
  MovingPlatformRuntime,
  ObserverRuntime,
  PhaseFilter,
  PlayerRuntime,
} from './types';

export interface RenderState {
  level: LevelDef;
  player: PlayerRuntime;
  dimension: Dimension;
  movingPlatforms: MovingPlatformRuntime[];
  crumbles: CrumbleRuntime[];
  observers: ObserverRuntime[];
  collectedFragments: ReadonlySet<string>;
  activeSwitches: ReadonlySet<string>;
  activatedCheckpoints: ReadonlySet<string>;
  exitUnlocked: boolean;
  hazardClock: number;
  worldTime: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  timeFrozen: boolean;
  freezeFlash: number;
  rewinding: boolean;
  glitchIntensity: number; // 0..1 screen transition glitch
  dimensionBlend: number; // 0 = A, 1 = B
  dimShiftPulse: number; // 0..1 expanding ring from player
  particles: ParticlePool;
  qualityPerf: boolean;
  nearTerminalId: string | null;
  isTitleScreen: boolean;
}

interface BGMonolith {
  x: number;
  w: number;
  h: number;
  layer: 0 | 1;
  offsetY: number;
  hasLight: boolean;
  lightRatio: number;
}

export class GameRenderer {
  private cachedLevelId = -1;
  private monoliths: BGMonolith[] = [];
  private dustSeeds: Array<{ x: number; y: number; s: number; spd: number; phase: number }> = [];

  constructor() {
    for (let i = 0; i < 42; i++) {
      this.dustSeeds.push({
        x: Math.random(),
        y: Math.random(),
        s: 1.2 + Math.random() * 2.2,
        spd: 0.008 + Math.random() * 0.018,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private ensureBackground(level: LevelDef): void {
    if (this.cachedLevelId === level.id) return;
    this.cachedLevelId = level.id;
    this.monoliths = [];
    let seed = level.ambientPropSeed * 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Far skyline monoliths
    let x0 = -120;
    for (let i = 0; i < 24; i++) {
      const w = 90 + rand() * 140;
      const h = 220 + rand() * 340;
      this.monoliths.push({
        x: x0,
        w,
        h,
        layer: 0,
        offsetY: rand() * 30,
        hasLight: rand() > 0.45,
        lightRatio: 0.25 + rand() * 0.5,
      });
      x0 += w + 24 + rand() * 75;
    }

    // Midground architectural pillars & brutalist arches
    let x1 = -80;
    for (let i = 0; i < 22; i++) {
      const w = 54 + rand() * 88;
      const h = 340 + rand() * 320;
      this.monoliths.push({
        x: x1,
        w,
        h,
        layer: 1,
        offsetY: rand() * 60,
        hasLight: rand() > 0.5,
        lightRatio: 0.15 + rand() * 0.7,
      });
      x1 += w + 140 + rand() * 180;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    state: RenderState
  ): void {
    this.ensureBackground(state.level);
    const isB = state.dimension === 'B';
    const theme = state.level.theme;
    const accent = isB ? theme.accentB : theme.accentA;
    const accent2 = isB ? theme.accentSecondaryB : theme.accentSecondaryA;

    // 1. Sky gradient backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, isB ? theme.skyTopB : theme.skyTopA);
    sky.addColorStop(1, isB ? theme.skyBotB : theme.skyBotA);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    // 2. Subtle volumetric atmospheric glow in distance
    if (!state.qualityPerf) {
      const glowX = viewW * 0.62 - (state.cameraX * 0.04) % (viewW * 0.4);
      const glowY = viewH * 0.24;
      const rad = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, viewH * 0.75);
      rad.addColorStop(0, isB ? 'rgba(245, 158, 11, 0.11)' : 'rgba(56, 189, 248, 0.10)');
      rad.addColorStop(0.5, isB ? 'rgba(251, 113, 133, 0.035)' : 'rgba(52, 211, 153, 0.03)');
      rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // 3. Distant horizon grid lines (gives strong sci-fi architectural depth)
    ctx.strokeStyle = isB ? 'rgba(245, 158, 11, 0.045)' : 'rgba(56, 189, 248, 0.045)';
    ctx.lineWidth = 1;
    const gridSpacing = 84;
    const gxOff = -((state.cameraX * 0.1) % gridSpacing);
    const gyOff = -((state.cameraY * 0.08) % gridSpacing);
    ctx.beginPath();
    for (let x = gxOff; x < viewW; x += gridSpacing) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, viewH);
    }
    for (let y = gyOff; y < viewH; y += gridSpacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y);
    }
    ctx.stroke();

    // 4. Multi-layer parallax megastructures
    this.renderParallaxLayer(ctx, viewW, viewH, state.cameraX, 0.12, 0, isB, accent, state.worldTime);
    this.renderLightShafts(ctx, viewW, viewH, state.cameraX, isB, state.qualityPerf);
    this.renderParallaxLayer(ctx, viewW, viewH, state.cameraX, 0.28, 1, isB, accent2, state.worldTime);

    // 5. Ambient floating memory motes
    this.renderAmbientDust(ctx, viewW, viewH, state.worldTime, state.cameraX, accent, state.qualityPerf);

    // 6. World-space camera transform
    ctx.save();
    const camX = Math.round(state.cameraX + state.shakeX);
    const camY = Math.round(state.cameraY + state.shakeY);
    ctx.translate(-camX, -camY);

    // 6a. Gravity zones (behind geometry)
    this.renderGravityZones(ctx, state, accent);

    // 6b. Sign hints painted diegetically on the background wall (hidden on title screen)
    if (!state.isTitleScreen) {
      this.renderHints(ctx, state, accent);
    }

    // 6c. Exit Portal
    this.renderExitPortal(ctx, state, accent, accent2);

    // 6d. Checkpoints
    this.renderCheckpoints(ctx, state, accent2);

    // 6e. Terminals
    this.renderTerminals(ctx, state, accent);

    // 6f. Static & Crumble platforms
    this.renderPlatforms(ctx, state, accent, accent2, isB);

    // 6g. Moving platforms
    this.renderMovingPlatforms(ctx, state, accent, isB);

    // 6h. Doors & Switches
    this.renderSwitches(ctx, state, accent, accent2);
    this.renderDoors(ctx, state, accent, accent2);

    // 6i. Hazards (spikes & lasers)
    this.renderHazards(ctx, state, accent, accent2);

    // 6j. Memory Fragments
    this.renderFragments(ctx, state, accent, accent2);

    // 6k. Dimension Shift expanding pulse ring
    if (state.dimShiftPulse > 0) {
      const p = state.player;
      const radius = (1 - state.dimShiftPulse) * 420 + 24;
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.globalAlpha = state.dimShiftPulse * 0.55;
      ctx.lineWidth = 3 * state.dimShiftPulse + 1;
      ctx.beginPath();
      ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.5, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6l. Observers (Enemy AI)
    this.renderObservers(ctx, state, accent, accent2);

    // 6m. Protagonist (ECHO-09)
    this.renderPlayer(ctx, state, accent, isB);

    // 6n. Pooled Particles
    this.renderParticles(ctx, state.particles);

    ctx.restore();

    // 7. Atmospheric fog gradient near bottom edge
    const bottomFog = ctx.createLinearGradient(0, viewH * 0.72, 0, viewH);
    bottomFog.addColorStop(0, 'rgba(0,0,0,0)');
    bottomFog.addColorStop(1, isB ? 'rgba(22, 10, 18, 0.55)' : 'rgba(6, 13, 22, 0.55)');
    ctx.fillStyle = bottomFog;
    ctx.fillRect(0, viewH * 0.72, viewW, viewH * 0.28);

    // 8. Time Freeze / Rewind / Glitch screen FX
    if (state.timeFrozen) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, viewW - 6, viewH - 6);
    }

    if (state.rewinding) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.075)';
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      const lineGap = 18;
      const shift = (state.worldTime * 190) % lineGap;
      for (let y = shift; y < viewH; y += lineGap) {
        ctx.fillRect(0, y, viewW, 1.5);
      }
    }

    if (state.freezeFlash > 0) {
      ctx.fillStyle = `rgba(165, 243, 252, ${state.freezeFlash * 0.26})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (state.glitchIntensity > 0.02) {
      this.renderGlitchOverlay(ctx, viewW, viewH, state.glitchIntensity, accent, accent2);
    }

    // 9. Subtle vignette (stronger when Observer is actively chasing/attacking)
    const alertObs = state.observers.some(
      (o) => o.state === 'CHASE' || o.state === 'ATTACK'
    );
    const vig = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.5,
      Math.min(viewW, viewH) * 0.32,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(
      1,
      alertObs ? 'rgba(136, 19, 55, 0.42)' : 'rgba(2, 6, 12, 0.42)'
    );
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  private renderParallaxLayer(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    cameraX: number,
    factor: number,
    layer: 0 | 1,
    isB: boolean,
    accent: string,
    worldTime: number
  ): void {
    const baseFill =
      layer === 0
        ? isB
          ? 'rgba(30, 17, 30, 0.65)'
          : 'rgba(14, 27, 42, 0.62)'
        : isB
          ? 'rgba(22, 13, 22, 0.72)'
          : 'rgba(10, 20, 32, 0.72)';

    const edgeColor =
      layer === 0
        ? isB
          ? 'rgba(245, 158, 11, 0.12)'
          : 'rgba(56, 189, 248, 0.11)'
        : isB
          ? 'rgba(251, 113, 133, 0.14)'
          : 'rgba(56, 189, 248, 0.12)';

    ctx.fillStyle = baseFill;
    for (let i = 0; i < this.monoliths.length; i++) {
      const m = this.monoliths[i];
      if (m.layer !== layer) continue;
      const sx = m.x - cameraX * factor;
      if (sx + m.w < -40 || sx > viewW + 40) continue;
      const sy = viewH - m.h + m.offsetY;
      ctx.fillStyle = baseFill;
      ctx.fillRect(sx, sy, m.w, m.h + 40);

      // Clean architectural edge highlight
      ctx.fillStyle = edgeColor;
      ctx.fillRect(sx, sy, m.w, 2);
      ctx.fillRect(sx, sy, 1.5, m.h);

      // Quiet vertical beacon strips on select buildings
      if (m.hasLight) {
        const pulse = 0.25 + 0.2 * Math.sin(worldTime * 1.4 + i);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = accent;
        const bx = sx + m.w * m.lightRatio;
        ctx.fillRect(bx, sy + 24, 2, Math.min(180, m.h * 0.45));
        ctx.globalAlpha = 1;
      }
    }
  }

  private renderLightShafts(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    cameraX: number,
    isB: boolean,
    perf: boolean
  ): void {
    if (perf) return;
    ctx.save();
    const color = isB ? 'rgba(251, 191, 36, 0.032)' : 'rgba(125, 211, 252, 0.032)';
    ctx.fillStyle = color;
    for (let i = 0; i < 4; i++) {
      const x = ((i * 440 - cameraX * 0.18) % (viewW + 500) + (viewW + 500)) % (viewW + 500) - 220;
      const w = 110 + (i % 2) * 55;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w, 0);
      ctx.lineTo(x + w + 180, viewH);
      ctx.lineTo(x + 180, viewH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private renderAmbientDust(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    t: number,
    cameraX: number,
    accent: string,
    perf: boolean
  ): void {
    const count = perf ? 18 : this.dustSeeds.length;
    ctx.fillStyle = accent;
    for (let i = 0; i < count; i++) {
      const d = this.dustSeeds[i];
      const px = ((d.x * viewW - cameraX * 0.22 + Math.sin(t * 0.6 + d.phase) * 24) % viewW + viewW) % viewW;
      const py = ((d.y * viewH - t * d.spd * viewH) % viewH + viewH) % viewH;
      ctx.globalAlpha = 0.12 + 0.12 * Math.sin(t * 1.5 + d.phase);
      ctx.fillRect(px, py, d.s, d.s);
    }
    ctx.globalAlpha = 1;
  }

  private renderGravityZones(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string
  ): void {
    const t = state.worldTime;
    for (const z of state.level.gravityZones) {
      if (!isPhaseActive(z.phase, state.dimension)) continue;
      ctx.fillStyle = 'rgba(45, 212, 191, 0.065)';
      ctx.fillRect(z.x, z.y, z.w, z.h);

      ctx.strokeStyle = 'rgba(45, 212, 191, 0.26)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.strokeRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2);
      ctx.setLineDash([]);

      // Rising / falling chevrons inside zone
      const dir = state.player.gravity;
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1.5;
      const colSpacing = 120;
      const rowSpacing = 90;
      const yShift = ((t * 48 * -dir) % rowSpacing + rowSpacing) % rowSpacing;
      ctx.beginPath();
      for (let x = z.x + 56; x < z.x + z.w - 30; x += colSpacing) {
        for (let y = z.y + yShift; y < z.y + z.h - 20; y += rowSpacing) {
          ctx.moveTo(x - 8, y + 6 * dir);
          ctx.lineTo(x, y - 4 * dir);
          ctx.lineTo(x + 8, y + 6 * dir);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private renderHints(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string
  ): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const h of state.level.hints) {
      if (!isPhaseActive(h.phase, state.dimension)) continue;
      if (h.keyBadge) {
        ctx.font = '600 12px "JetBrains Mono", monospace';
        const bw = Math.max(28, ctx.measureText(h.keyBadge).width + 16);
        ctx.fillStyle = 'rgba(11, 19, 29, 0.72)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.25;
        ctx.fillRect(h.x - bw * 0.5, h.y - 26, bw, 22);
        ctx.strokeRect(h.x - bw * 0.5, h.y - 26, bw, 22);
        ctx.fillStyle = '#eef5fc';
        ctx.fillText(h.keyBadge, h.x, h.y - 15);
      }
      ctx.font = '600 11px "Chakra Petch", sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.62)';
      ctx.fillText(h.text, h.x, h.y + 4);
    }
    ctx.textAlign = 'left';
  }

  private renderPlatforms(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    accent2: string,
    isB: boolean
  ): void {
    const crumbleMap = new Map<string, CrumbleRuntime>();
    for (const c of state.crumbles) crumbleMap.set(c.id, c);

    for (const p of state.level.platforms) {
      const phase = p.phase ?? 'both';
      const active = isPhaseActive(phase, state.dimension);
      const crumble = crumbleMap.get(p.id);

      // Broken crumble bridge draws as faint dashed rewind ghost
      if (crumble && crumble.state === 'broken') {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 6]);
        ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      if (!active) {
        // Inactive dimension ghost blueprint
        const ghostColor = phase === 'A' ? 'rgba(56, 189, 248, 0.28)' : 'rgba(251, 113, 133, 0.30)';
        ctx.save();
        ctx.strokeStyle = ghostColor;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
        ctx.setLineDash([]);
        ctx.fillStyle = phase === 'A' ? 'rgba(56, 189, 248, 0.04)' : 'rgba(251, 113, 133, 0.04)';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.restore();
        continue;
      }

      let ox = 0;
      let oy = 0;
      if (crumble && crumble.state === 'shaking') {
        ox = Math.sin(state.worldTime * 68) * 3;
        oy = Math.cos(state.worldTime * 52) * 2;
      }

      const x = p.x + ox;
      const y = p.y + oy;

      // Body surface color tuned for high figure-ground contrast
      if (p.kind === 'glass' || phase === 'A' || phase === 'B') {
        const isPhaseA = phase === 'A';
        ctx.fillStyle = isPhaseA ? 'rgba(19, 46, 68, 0.88)' : 'rgba(58, 22, 36, 0.88)';
        ctx.fillRect(x, y, p.w, p.h);

        ctx.strokeStyle = isPhaseA ? '#38bdf8' : '#fb7185';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, p.w - 2, p.h - 2);

        // Diagonal blueprint hatching inside phase platform
        ctx.strokeStyle = isPhaseA ? 'rgba(56, 189, 248, 0.16)' : 'rgba(251, 113, 133, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let hx = x + 10; hx < x + p.w; hx += 18) {
          ctx.moveTo(hx, y + p.h - 2);
          ctx.lineTo(Math.min(x + p.w - 2, hx + 12), y + 2);
        }
        ctx.stroke();
      } else if (p.kind === 'crumble') {
        ctx.fillStyle = crumble?.state === 'shaking' ? '#4a2e1a' : '#262b38';
        ctx.fillRect(x, y, p.w, p.h);
        ctx.fillStyle = crumble?.state === 'shaking' ? '#f59e0b' : '#d97706';
        ctx.fillRect(x, y, p.w, 3);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(x + 0.5, y + 0.5, p.w - 1, p.h - 1);
        // Crack lines
        ctx.beginPath();
        ctx.moveTo(x + p.w * 0.32, y);
        ctx.lineTo(x + p.w * 0.37, y + p.h * 0.55);
        ctx.lineTo(x + p.w * 0.3, y + p.h);
        ctx.moveTo(x + p.w * 0.68, y);
        ctx.lineTo(x + p.w * 0.63, y + p.h * 0.6);
        ctx.lineTo(x + p.w * 0.72, y + p.h);
        ctx.stroke();
      } else {
        // Brutalist sci-fi solid architecture
        ctx.fillStyle = isB ? '#1d1421' : '#101d2b';
        ctx.fillRect(x, y, p.w, p.h);

        // Recessed inner panel detail
        if (p.h >= 60 && p.w >= 80) {
          ctx.fillStyle = isB ? 'rgba(255,255,255,0.025)' : 'rgba(148, 197, 240, 0.03)';
          ctx.fillRect(x + 10, y + 12, p.w - 20, p.h - 24);
        }

        // Crisp illuminated top walkable trim
        ctx.fillStyle = isB ? '#3e273e' : '#243a51';
        ctx.fillRect(x, y, p.w, Math.min(8, p.h));
        ctx.fillStyle = p.kind === 'bridge' ? accent2 : accent;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, y, p.w, 2.5);
        ctx.globalAlpha = 1;

        // Subtle vertical structural seams
        if (p.w >= 140 && p.h >= 40) {
          ctx.fillStyle = isB ? 'rgba(0,0,0,0.28)' : 'rgba(2, 8, 16, 0.34)';
          for (let sx = x + 96; sx < x + p.w - 24; sx += 96) {
            ctx.fillRect(sx, y + 8, 2, p.h - 8);
          }
        }
      }
    }
  }

  private renderMovingPlatforms(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    isB: boolean
  ): void {
    for (const mp of state.movingPlatforms) {
      const def = mp.def;
      if (!isPhaseActive(def.phase, state.dimension)) continue;

      // Subtle guide rail between A and B
      ctx.strokeStyle = state.timeFrozen
        ? 'rgba(103, 232, 249, 0.45)'
        : 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(def.ax + def.w * 0.5, def.ay + def.h * 0.5);
      ctx.lineTo(def.bx + def.w * 0.5, def.by + def.h * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Platform slab
      ctx.fillStyle = state.timeFrozen ? '#12364a' : isB ? '#2c1e34' : '#182b3e';
      ctx.fillRect(mp.x, mp.y, def.w, def.h);
      ctx.fillStyle = state.timeFrozen ? '#67e8f9' : accent;
      ctx.fillRect(mp.x, mp.y, def.w, 3);
      ctx.strokeStyle = state.timeFrozen ? '#a5f3fc' : 'rgba(226, 232, 240, 0.3)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(mp.x + 0.5, mp.y + 0.5, def.w - 1, def.h - 1);

      // Thruster underside pips
      ctx.fillStyle = state.timeFrozen ? '#67e8f9' : '#34d399';
      ctx.fillRect(mp.x + 14, mp.y + def.h - 3, 14, 2);
      ctx.fillRect(mp.x + def.w - 28, mp.y + def.h - 3, 14, 2);
    }
  }

  private renderSwitches(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    accent2: string
  ): void {
    for (const s of state.level.switches) {
      if (!isPhaseActive(s.phase, state.dimension)) continue;
      const on = state.activeSwitches.has(s.id);
      const color = on ? '#34d399' : s.phase === 'B' ? '#fb7185' : accent2;
      ctx.fillStyle = '#0f1b28';
      ctx.fillRect(s.x - 4, s.y + 4, s.w + 8, s.h - 4);
      ctx.fillStyle = color;
      ctx.fillRect(s.x, on ? s.y + 9 : s.y, s.w, on ? 6 : 10);

      if (!state.qualityPerf) {
        const g = ctx.createRadialGradient(
          s.x + s.w * 0.5,
          s.y + 6,
          2,
          s.x + s.w * 0.5,
          s.y + 6,
          36
        );
        g.addColorStop(0, on ? 'rgba(52, 211, 153, 0.35)' : 'rgba(251, 191, 36, 0.25)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(s.x - 32, s.y - 30, s.w + 64, 68);
      }

      // Small diamond indicator above switch
      const cx = s.x + s.w * 0.5;
      const cy = s.y - 12 + Math.sin(state.worldTime * 3.5) * 2.5;
      ctx.strokeStyle = on ? '#34d399' : accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  private renderDoors(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    accent2: string
  ): void {
    for (const d of state.level.doors) {
      let open = false;
      if (d.openInDimensionB && state.dimension === 'B') open = true;
      for (const s of state.level.switches) {
        if (s.targetDoorId === d.id && state.activeSwitches.has(s.id)) open = true;
      }

      if (open) {
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.32)';
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(d.x + 2, d.y + 2, d.w - 4, d.h - 4);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      ctx.fillStyle = d.openInDimensionB ? '#14334b' : '#261a2e';
      ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.strokeStyle = d.openInDimensionB ? accent : accent2;
      ctx.lineWidth = 2;
      ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, d.h - 2);

      // Energy slats inside door
      ctx.fillStyle = d.openInDimensionB ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 113, 133, 0.65)';
      for (let ly = d.y + 14; ly < d.y + d.h - 10; ly += 18) {
        ctx.fillRect(d.x + 6, ly, d.w - 12, 4);
      }
    }
  }

  private renderHazards(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    _accent: string,
    _accent2: string
  ): void {
    for (const h of state.level.hazards) {
      const phaseActive = isPhaseActive(h.phase, state.dimension);
      if (!phaseActive) {
        ctx.save();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.22)';
        ctx.setLineDash([4, 5]);
        ctx.strokeRect(h.x, h.y, h.w, h.h);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      if (h.type === 'spikes') {
        const up = (h.orientation ?? 'up') === 'up';
        const spikeW = 16;
        const count = Math.max(1, Math.floor(h.w / spikeW));
        const actualW = h.w / count;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const sx = h.x + i * actualW;
          if (up) {
            ctx.moveTo(sx, h.y + h.h);
            ctx.lineTo(sx + actualW * 0.5, h.y + 2);
            ctx.lineTo(sx + actualW, h.y + h.h);
          } else {
            ctx.moveTo(sx, h.y);
            ctx.lineTo(sx + actualW * 0.5, h.y + h.h - 2);
            ctx.lineTo(sx + actualW, h.y);
          }
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#881337';
        if (up) {
          ctx.fillRect(h.x, h.y + h.h - 5, h.w, 5);
        } else {
          ctx.fillRect(h.x, h.y, h.w, 5);
        }
      } else if (h.type === 'laser') {
        const active = isHazardActive(h, state.hazardClock, state.dimension);
        const warn = getHazardCycleWarning(h, state.hazardClock);

        // Emitters top & bottom
        ctx.fillStyle = '#334155';
        ctx.fillRect(h.x - 7, h.y - 4, h.w + 14, 10);
        ctx.fillRect(h.x - 7, h.y + h.h - 6, h.w + 14, 10);

        if (active) {
          const color = state.timeFrozen ? '#67e8f9' : '#fb7185';
          ctx.fillStyle = state.timeFrozen ? 'rgba(103, 232, 249, 0.25)' : 'rgba(244, 63, 94, 0.26)';
          ctx.fillRect(h.x - 5, h.y, h.w + 10, h.h);
          ctx.fillStyle = color;
          ctx.fillRect(h.x + 2, h.y, h.w - 4, h.h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(h.x + h.w * 0.5 - 1.5, h.y, 3, h.h);
        } else if (warn > 0.05) {
          ctx.fillStyle = `rgba(251, 191, 36, ${0.15 + warn * 0.45})`;
          ctx.fillRect(h.x + h.w * 0.5 - 1, h.y, 2, h.h);
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.fillRect(h.x + h.w * 0.5 - 0.5, h.y, 1, h.h);
        }
      }
    }
  }

  private renderFragments(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    accent2: string
  ): void {
    const t = state.worldTime;
    for (const f of state.level.fragments) {
      if (state.collectedFragments.has(f.id)) continue;
      const active = isPhaseActive(f.phase, state.dimension);
      const bob = Math.sin(t * 2.8 + f.x * 0.02) * 5;
      const cx = f.x;
      const cy = f.y + bob;
      const col = f.phase === 'B' ? '#fb7185' : f.phase === 'A' ? '#38bdf8' : accent2;

      ctx.save();
      ctx.globalAlpha = active ? 1 : 0.28;
      if (active && !state.qualityPerf) {
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
        g.addColorStop(0, f.phase === 'B' ? 'rgba(251, 113, 133, 0.45)' : 'rgba(56, 189, 248, 0.42)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer rotating ring
      ctx.translate(cx, cy);
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-11, -11, 22, 22);

      // Core crystal diamond
      ctx.rotate(-t * 2.2);
      ctx.fillStyle = '#eef5fc';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.globalAlpha = active ? 0.55 : 0.15;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private renderCheckpoints(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    _accent2: string
  ): void {
    for (const cp of state.level.checkpoints) {
      const lit = state.activatedCheckpoints.has(cp.id);
      const x = cp.x;
      const y = cp.y;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x - 6, y - 58, 12, 58);
      ctx.fillStyle = lit ? '#34d399' : '#64748b';
      ctx.fillRect(x - 2, y - 52, 4, 44);
      if (lit) {
        const pulse = 0.7 + 0.3 * Math.sin(state.worldTime * 4);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(x, y - 70);
        ctx.lineTo(x + 7, y - 62);
        ctx.lineTo(x, y - 54);
        ctx.lineTo(x - 7, y - 62);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  private renderTerminals(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string
  ): void {
    for (const term of state.level.terminals) {
      if (!isPhaseActive(term.phase, state.dimension)) continue;
      const x = term.x;
      const y = term.y;
      const near = state.nearTerminalId === term.id;

      // Pedestal body
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 16, y - 48, 32, 48);
      ctx.strokeStyle = near ? '#eef5fc' : accent;
      ctx.lineWidth = near ? 2 : 1.25;
      ctx.strokeRect(x - 16, y - 48, 32, 48);

      // Screen face
      ctx.fillStyle = near ? accent : 'rgba(56, 189, 248, 0.45)';
      ctx.fillRect(x - 10, y - 40, 20, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(x - 8, y - 36, 11, 2);
      ctx.fillRect(x - 8, y - 32, 7, 2);

      // Antenna beacon
      const blink = 0.4 + 0.6 * Math.abs(Math.sin(state.worldTime * 2.4));
      ctx.fillStyle = accent;
      ctx.globalAlpha = blink;
      ctx.fillRect(x - 2, y - 58, 4, 8);
      ctx.globalAlpha = 1;

      if (!state.qualityPerf) {
        const g = ctx.createRadialGradient(x, y - 34, 4, x, y - 34, near ? 64 : 40);
        g.addColorStop(0, near ? 'rgba(56, 189, 248, 0.35)' : 'rgba(56, 189, 248, 0.16)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 64, y - 98, 128, 128);
      }
    }
  }

  private renderExitPortal(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    _accent2: string
  ): void {
    const ex = state.level.exit;
    const cx = ex.x + ex.w * 0.5;
    const cy = ex.y + ex.h * 0.5;
    const open = state.exitUnlocked;
    const t = state.worldTime;

    // Frame
    ctx.fillStyle = '#0c1623';
    ctx.fillRect(ex.x - 8, ex.y - 10, ex.w + 16, ex.h + 10);
    ctx.strokeStyle = open ? '#34d399' : '#64748b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ex.x - 8, ex.y - 10, ex.w + 16, ex.h + 10);

    // Portal vortex field
    if (open) {
      const grad = ctx.createLinearGradient(ex.x, ex.y, ex.x, ex.y + ex.h);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0.18)');
      grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.55)');
      grad.addColorStop(1, 'rgba(52, 211, 153, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(ex.x, ex.y, ex.w, ex.h);

      // Animated rising rings inside portal
      ctx.strokeStyle = '#eef5fc';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.8 + i / 3) % 1;
        ctx.globalAlpha = (1 - p) * 0.65;
        ctx.beginPath();
        ctx.ellipse(cx, cy, (ex.w * 0.42) * p + 4, (ex.h * 0.42) * p + 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (!state.qualityPerf) {
        const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 96);
        g.addColorStop(0, 'rgba(52, 211, 153, 0.34)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 96, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
      ctx.fillRect(ex.x, ex.y, ex.w, ex.h);
      // Lock bars
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex.x, ex.y + ex.h * 0.33);
      ctx.lineTo(ex.x + ex.w, ex.y + ex.h * 0.33);
      ctx.moveTo(ex.x, ex.y + ex.h * 0.66);
      ctx.lineTo(ex.x + ex.w, ex.y + ex.h * 0.66);
      ctx.stroke();
    }

    // Lock status pips above portal (Level 05 Alpha & Omega nodes)
    const req = ex.requiredSwitches;
    if (req && req.length > 0) {
      const gap = 18;
      const startX = cx - ((req.length - 1) * gap) * 0.5;
      req.forEach((swId, idx) => {
        const active = state.activeSwitches.has(swId);
        ctx.fillStyle = active ? '#34d399' : '#334155';
        ctx.strokeStyle = active ? '#eef5fc' : accent;
        ctx.lineWidth = 1.5;
        ctx.fillRect(startX + idx * gap - 5, ex.y - 26, 10, 10);
        ctx.strokeRect(startX + idx * gap - 5, ex.y - 26, 10, 10);
      });
    }
  }

  private renderObservers(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    _accent: string,
    _accent2: string
  ): void {
    for (const obs of state.observers) {
      const sameDim = isPhaseActive(obs.activePhase, state.dimension);
      const isAlert = obs.state === 'CHASE' || obs.state === 'ATTACK';
      const isDetect = obs.state === 'DETECT' || obs.state === 'SEARCH';
      const eyeColor = obs.frozen
        ? '#67e8f9'
        : isAlert
          ? '#f43f5e'
          : isDetect
            ? '#f59e0b'
            : obs.activePhase === 'B'
              ? '#fb7185'
              : '#38bdf8';

      ctx.save();
      ctx.globalAlpha = sameDim ? 1 : 0.25;

      // Vision cone (pointing along facing vector)
      if (sameDim && !obs.frozen) {
        const ang = Math.atan2(obs.facingY, obs.facingX);
        const halfSpread = isAlert ? 0.36 : 0.48;
        const range = obs.def.visionRange * 0.85;
        const coneGrad = ctx.createRadialGradient(obs.x, obs.y, 12, obs.x, obs.y, range);
        coneGrad.addColorStop(
          0,
          isAlert
            ? 'rgba(244, 63, 94, 0.26)'
            : isDetect
              ? 'rgba(245, 158, 11, 0.22)'
              : 'rgba(56, 189, 248, 0.14)'
        );
        coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(obs.x, obs.y);
        ctx.arc(obs.x, obs.y, range, ang - halfSpread, ang + halfSpread);
        ctx.closePath();
        ctx.fill();
      }

      // Attack windup telegraph sightline & active lethal beam
      if (obs.state === 'ATTACK' && obs.beamTarget && sameDim) {
        if (obs.stateTimer < 0.48) {
          // Telegraph charge line
          const p = obs.stateTimer / 0.48;
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.35 + p * 0.6})`;
          ctx.lineWidth = 1.5 + p * 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y);
          ctx.lineTo(obs.beamTarget.x, obs.beamTarget.y);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (obs.stateTimer < 0.68) {
          // Active beam
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y);
          ctx.lineTo(obs.beamTarget.x, obs.beamTarget.y);
          ctx.stroke();
          ctx.strokeStyle = '#fff1f2';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y);
          ctx.lineTo(obs.beamTarget.x, obs.beamTarget.y);
          ctx.stroke();
        }
      }

      // Rotating outer containment rings
      ctx.translate(obs.x, obs.y + Math.sin(obs.pulsePhase) * 4);

      if (obs.detectProgress > 0.05 && sameDim) {
        ctx.strokeStyle = eyeColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * obs.detectProgress);
        ctx.stroke();
      }

      // Phase adaptation progress ring (Level 05 Hunter)
      if (obs.def.adaptive && !sameDim && obs.phaseShiftTimer > 0) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, 34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (obs.phaseShiftTimer / 2.2));
        ctx.stroke();
        ctx.globalAlpha = 0.25;
      }

      ctx.save();
      ctx.rotate(obs.pulsePhase * (obs.frozen ? 0 : 0.35));
      ctx.strokeStyle = eyeColor;
      ctx.lineWidth = 1.75;
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();

      // Core diamond chassis
      ctx.fillStyle = '#0a0f18';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(24, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Expressive iris tracking facing vector
      const px = obs.facingX * 6;
      const py = obs.facingY * 5;
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(px, py, isAlert ? 9 : 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#05080f';
      ctx.beginPath();
      ctx.arc(px, py, isAlert ? 3 : 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderPlayer(
    ctx: CanvasRenderingContext2D,
    state: RenderState,
    accent: string,
    _isB: boolean
  ): void {
    const p = state.player;
    if (p.anim === 'dead') {
      // Glitch-slice dissolve burst on death
      const progress = Math.max(0, 1 - p.deathTimer / 0.55);
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const sy = p.y + i * (p.h / 6);
        const shift = Math.sin(state.worldTime * 45 + i * 2) * progress * 24;
        ctx.fillStyle = i % 2 === 0 ? accent : '#fb7185';
        ctx.globalAlpha = Math.max(0, 1 - progress);
        ctx.fillRect(p.x + shift, sy, p.w, 4);
      }
      ctx.restore();
      return;
    }

    // Soft player light pool
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    if (!state.qualityPerf) {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
      g.addColorStop(0, state.dimension === 'B' ? 'rgba(245, 158, 11, 0.20)' : 'rgba(56, 189, 248, 0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 58, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing scarf ribbon (simulated world-space points)
    if (p.scarf.length >= 2) {
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(p.scarf[0].x, p.scarf[0].y);
      for (let i = 1; i < p.scarf.length; i++) {
        ctx.lineTo(p.scarf[i].x, p.scarf[i].y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#eef5fc';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.7;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    // Anchor at feet (or head when inverted gravity) for natural squash-and-stretch
    const footY = p.gravity === 1 ? p.y + p.h : p.y;
    ctx.translate(cx, footY);
    ctx.scale(p.facing * p.scaleX, p.gravity * p.scaleY);

    // Respawn flicker
    if (p.respawnInvuln > 0 && Math.floor(p.respawnInvuln * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const idleBob = p.anim === 'idle' ? Math.sin(p.animTime * 3.2) * 1.4 : 0;
    const runSwing = p.anim === 'run' ? Math.sin(p.walkDistance * 0.14) : 0;

    // Reality manipulation aura ring
    if (p.glitchAnimTimer > 0) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.min(1, p.glitchAnimTimer * 4);
      ctx.beginPath();
      ctx.ellipse(0, -21, 18 + (0.25 - p.glitchAnimTimer) * 40, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Back leg
    ctx.fillStyle = '#142234';
    ctx.save();
    ctx.translate(-2, -14);
    ctx.rotate(p.anim === 'run' ? -runSwing * 0.68 : p.anim === 'jump' ? 0.35 : 0);
    ctx.fillRect(-3, 0, 6.5, 13);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(-3, 11.5, 7.5, 2);
    ctx.restore();

    // Front leg
    ctx.fillStyle = '#243a51';
    ctx.save();
    ctx.translate(2, -14);
    ctx.rotate(p.anim === 'run' ? runSwing * 0.68 : p.anim === 'fall' ? -0.25 : 0);
    ctx.fillRect(-3, 0, 6.5, 13);
    ctx.fillStyle = '#eef5fc';
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-3, 11.5, 7.5, 2);
    ctx.restore();

    // Torso coat / sleek sci-fi silhouette
    ctx.fillStyle = '#162231';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-9, -12 + idleBob);
    ctx.lineTo(-7, -29 + idleBob);
    ctx.lineTo(8, -29 + idleBob);
    ctx.lineTo(10, -12 + idleBob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shoulder trim
    ctx.fillStyle = '#eef5fc';
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-5, -26 + idleBob, 10, 2.5);
    ctx.globalAlpha = 1;

    // Helmet / Head
    ctx.fillStyle = '#0f1a28';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-8.5, -42 + idleBob, 17, 14, 4);
    ctx.fill();
    ctx.stroke();

    // Glowing optical visor slit
    ctx.fillStyle = '#eef5fc';
    ctx.fillRect(0.5, -37 + idleBob, 7.5, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(2, -36 + idleBob, 5.5, 2);

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
    const items = pool.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if (!p.active) continue;
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'line') {
        ctx.fillRect(p.x, p.y, p.size * 2.2, 2);
      } else {
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderGlitchOverlay(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    intensity: number,
    accent: string,
    accent2: string
  ): void {
    const slices = Math.floor(4 + intensity * 8);
    ctx.save();
    for (let i = 0; i < slices; i++) {
      const y = Math.random() * viewH;
      const h = 2 + Math.random() * (14 * intensity);
      const w = viewW * (0.18 + Math.random() * 0.5);
      const x = Math.random() * viewW - w * 0.25;
      ctx.fillStyle = i % 2 === 0 ? accent : accent2;
      ctx.globalAlpha = intensity * (0.15 + Math.random() * 0.28);
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }
}

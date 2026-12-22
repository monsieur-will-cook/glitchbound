import { useEffect, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  History,
  Snowflake,
  ArrowUpDown,
  Layers,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ABILITY_CONFIG, DIFFICULTY_PROFILES, DIMENSION_LABELS } from '../game/constants';
import { formatTime } from '../game/rules';
import type { AbilityId, HUDSnapshot, TouchMode, TouchOffset, TouchSize } from '../game/types';

interface GameHUDProps {
  hud: HUDSnapshot;
  muted: boolean;
  touchMode: TouchMode;
  touchSize?: TouchSize;
  touchOffset?: TouchOffset;
  onPause: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onDismissTerminal: () => void;
  onTouchLeft: (active: boolean) => void;
  onTouchRight: (active: boolean) => void;
  onTouchJump: (active: boolean) => void;
  onTouchRewind: (active: boolean) => void;
  onTriggerAbility: (id: AbilityId) => void;
}

const ABILITY_META: Record<
  AbilityId,
  { icon: typeof History; label: string; keyLabel: string; activeColor: string }
> = {
  rewind: {
    icon: History,
    label: ABILITY_CONFIG.rewind.label,
    keyLabel: ABILITY_CONFIG.rewind.key,
    activeColor: '#f59e0b',
  },
  freeze: {
    icon: Snowflake,
    label: ABILITY_CONFIG.freeze.label,
    keyLabel: ABILITY_CONFIG.freeze.key,
    activeColor: '#67e8f9',
  },
  gravity: {
    icon: ArrowUpDown,
    label: ABILITY_CONFIG.gravity.label,
    keyLabel: ABILITY_CONFIG.gravity.key,
    activeColor: '#2dd4bf',
  },
  dimension: {
    icon: Layers,
    label: ABILITY_CONFIG.dimension.label,
    keyLabel: ABILITY_CONFIG.dimension.key,
    activeColor: '#f43f5e',
  },
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

const TOUCH_SIZE_CLASSES: Record<
  TouchSize,
  { dpad: string; jump: string; mobileAbility: string; tabletAbility: string; icon: string }
> = {
  compact: {
    dpad: 'w-14 h-14 sm:w-[60px] sm:h-[60px]',
    jump: 'w-16 h-16 sm:w-[68px] sm:h-[68px]',
    mobileAbility: 'w-10 h-10',
    tabletAbility: 'w-12 h-12',
    icon: 'w-6 h-6',
  },
  normal: {
    dpad: 'w-16 h-16 sm:w-[70px] sm:h-[70px]',
    jump: 'w-[74px] h-[74px] sm:w-20 sm:h-20',
    mobileAbility: 'w-12 h-12',
    tabletAbility: 'w-14 h-14',
    icon: 'w-7 h-7',
  },
  large: {
    dpad: 'w-[72px] h-[72px] sm:w-20 sm:h-20',
    jump: 'w-[84px] h-[84px] sm:w-[92px] sm:h-[92px]',
    mobileAbility: 'w-[54px] h-[54px]',
    tabletAbility: 'w-16 h-16',
    icon: 'w-8 h-8',
  },
};

const GRAVITY_AXIS_LABELS: Record<HUDSnapshot['gravityAxis'], string> = {
  down: 'GRAV ↓',
  up: 'GRAV ↑',
  left: 'GRAV ←',
  right: 'GRAV →',
};

const PHASE_ROMAN: Record<1 | 2 | 3 | 4, string> = {
  1: 'PHASE I',
  2: 'PHASE II',
  3: 'PHASE III',
  4: 'PHASE IV',
};

export function GameHUD({
  hud,
  muted,
  touchMode,
  touchSize = 'normal',
  touchOffset = 'low',
  onPause,
  onRestart,
  onToggleMute,
  onDismissTerminal,
  onTouchLeft,
  onTouchRight,
  onTouchJump,
  onTouchRewind,
  onTriggerAbility,
}: GameHUDProps) {
  const [isTouchViewport, setIsTouchViewport] = useState(() => detectTouchDevice());

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const update = () => setIsTouchViewport(detectTouchDevice() || window.innerWidth <= 900);
    update();
    mq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const showTouchControls =
    touchMode === 'on' || (touchMode === 'auto' && isTouchViewport);

  const unlockedAbilities = hud.abilities.filter((a) => a.unlocked);
  const dimAccent = hud.dimension === 'B' ? '#f43f5e' : '#38bdf8';
  const dimBg = hud.dimension === 'B' ? 'rgba(20, 5, 11, 0.80)' : 'rgba(5, 12, 22, 0.78)';
  const touchCls = TOUCH_SIZE_CLASSES[touchSize] ?? TOUCH_SIZE_CLASSES.normal;
  const bottomPadCls = showTouchControls && touchOffset === 'raised' ? 'pb-6 sm:pb-8' : 'pb-1';
  const showGravityBadge = hud.gravityAxis !== 'down' || hud.sidewaysGravityHere;
  const bossAccent =
    hud.boss?.phase === 4
      ? '#ff2a5f'
      : hud.boss?.phase === 3
        ? '#f59e0b'
        : hud.boss?.phase === 2
          ? '#c084fc'
          : '#f43f5e';
  const diffMeta = DIFFICULTY_PROFILES[hud.difficulty ?? 'normal'];
  const energyRatio = hud.maxEnergy > 0 ? Math.max(0, Math.min(1, hud.energy / hud.maxEnergy)) : 1;
  const energyColor = hud.recharging
    ? '#34d399'
    : energyRatio < 0.25
      ? '#f43f5e'
      : dimAccent;

  return (
    <div className="fixed inset-0 pointer-events-none flex flex-col justify-between pt-safe pb-safe px-safe">
      {/* Top Perimeter Bar — two compact corner clusters leaving center clear */}
      <div className="flex items-start justify-between gap-4 px-3 sm:px-5 pt-1">
        {/* Top-left cluster: Sector + Progress + Fragments */}
        <div
          className="gb-hud-frame gb-chamfer-sm flex flex-col gap-1.5 border border-slate-400/24 px-3.5 py-2 transition-colors duration-200"
          style={
            {
              backgroundColor: dimBg,
              '--gb-accent': dimAccent,
            } as CSSProperties
          }
        >
          <div className="flex items-center gap-2">
            <span
              className="w-1.5 h-1.5 shrink-0"
              style={{ backgroundColor: dimAccent, boxShadow: `0 0 8px ${dimAccent}` }}
              aria-hidden="true"
            />
            <span className="font-mono text-[11px] font-semibold tracking-[0.16em]" style={{ color: dimAccent }}>
              {hud.levelCode}
            </span>
            <span className="font-display font-semibold text-sm sm:text-[15px] tracking-[0.04em] text-slate-100 whitespace-nowrap uppercase">
              {hud.levelTitle}
            </span>
            <span className="h-3 w-px bg-slate-500/40" aria-hidden="true" />
            <span
              className="font-mono text-[10px] font-semibold tracking-[0.16em] uppercase whitespace-nowrap"
              style={{ color: dimAccent }}
            >
              {DIMENSION_LABELS[hud.dimension]}
            </span>
            <span className="h-3 w-px bg-slate-500/40" aria-hidden="true" />
            <span
              className="font-mono text-[9px] font-bold tracking-[0.16em] uppercase whitespace-nowrap"
              style={{ color: diffMeta.accent }}
            >
              {diffMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[10px] font-mono tracking-[0.1em] tabular-nums text-slate-300/90">
            <span>
              DATA <strong className="text-slate-100">{hud.fragmentsCollected}/{hud.fragmentsTotal}</strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span>
              ERR <strong className="text-slate-100">{hud.deaths}</strong>
            </span>
            <span className="text-slate-600" aria-hidden="true">|</span>
            <span>{formatTime(hud.elapsed)}</span>
            {hud.wallSliding && (
              <>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span className="font-semibold uppercase tracking-wider text-[#38bdf8] whitespace-nowrap">
                  WALL
                </span>
              </>
            )}
            {showGravityBadge && (
              <>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span className="font-semibold uppercase tracking-wider text-[#2dd4bf] whitespace-nowrap">
                  {hud.gravityAxis !== 'down'
                    ? GRAVITY_AXIS_LABELS[hud.gravityAxis]
                    : '4-WAY FIELD'}
                </span>
              </>
            )}
            {hud.observerAlert !== 'none' && (
              <>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span
                  className="font-semibold uppercase tracking-wider"
                  style={{
                    color:
                      hud.observerAlert === 'attack' || hud.observerAlert === 'chase'
                        ? '#f43f5e'
                        : '#fbbf24',
                  }}
                >
                  {hud.observerAlert === 'attack'
                    ? 'LOCKED'
                    : hud.observerAlert === 'chase'
                      ? 'PURSUIT'
                      : 'SPOTTED'}
                </span>
              </>
            )}
          </div>

          {/* Segmented Ability Energy Bar */}
          <div className="flex items-center gap-2 mt-0.5">
            <span
              className="font-mono text-[9px] font-semibold tracking-[0.16em] uppercase shrink-0"
              style={{ color: hud.recharging ? '#34d399' : energyRatio < 0.25 ? '#fb7185' : '#94a3b8' }}
            >
              {hud.recharging ? 'CHG' : 'NRG'}
            </span>
            <div className="flex-1 h-[6px] bg-slate-900/90 border border-slate-600/40 overflow-hidden gb-seg-mask">
              <div
                className="h-full transition-transform duration-100 origin-left"
                style={{
                  backgroundColor: energyColor,
                  transform: `scaleX(${Math.max(0, energyRatio)})`,
                }}
              />
            </div>
            <span className="font-mono text-[9px] font-semibold tabular-nums text-slate-200 w-7 text-right shrink-0">
              {Math.round(hud.energy)}
            </span>
          </div>

          {/* Slim horizontal level progress hairline */}
          <div className="w-full h-[2px] bg-slate-700/50 overflow-hidden">
            <div
              className="h-full transition-transform duration-150 origin-left"
              style={{
                backgroundColor: dimAccent,
                transform: `scaleX(${Math.max(0.02, hud.progressRatio)})`,
              }}
            />
          </div>
        </div>

        {/* Top-center Boss Health Bar (visible on desktop/tablet inside bar during boss fight) */}
        {hud.boss && (
          <div
            className="gb-hud-frame gb-chamfer hidden md:flex flex-col items-center gap-1.5 border border-[#f43f5e]/45 px-6 py-2.5 min-w-[300px] max-w-sm shadow-[0_0_24px_rgba(244,63,94,0.16)]"
            style={
              {
                backgroundColor: 'rgba(12, 4, 10, 0.90)',
                '--gb-accent': bossAccent,
              } as CSSProperties
            }
          >
            <div className="w-full flex items-center justify-between gap-4">
              <span className="font-display text-[13px] font-bold tracking-[0.22em] text-slate-50 uppercase">
                {hud.boss.name}
              </span>
              <span
                className="font-mono text-[10px] font-bold tracking-[0.16em] uppercase"
                style={{ color: hud.boss.defeated ? '#34d399' : bossAccent }}
              >
                {hud.boss.defeated ? 'DEFEATED' : PHASE_ROMAN[hud.boss.phase]}
              </span>
            </div>
            <div className="w-full grid gap-1.5" style={{ gridTemplateColumns: `repeat(${hud.boss.maxHp}, minmax(0, 1fr))` }}>
              {Array.from({ length: hud.boss.maxHp }).map((_, idx) => {
                const filled = idx < hud.boss!.hp;
                return (
                  <div
                    key={idx}
                    className="h-2.5 border transition-colors duration-200"
                    style={{
                      backgroundColor: filled ? bossAccent : 'rgba(30, 41, 59, 0.8)',
                      borderColor: filled ? 'rgba(255,255,255,0.34)' : 'rgba(100,116,139,0.35)',
                      boxShadow: filled ? `0 0 10px ${bossAccent}66` : 'none',
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Top-right utility icon buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="gb-chamfer-sm w-10 h-10 flex items-center justify-center hover:bg-white/10 active:scale-95 border border-slate-400/26 text-slate-100 transition-all cursor-pointer"
            style={{ backgroundColor: dimBg }}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart level"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="gb-chamfer-sm w-10 h-10 flex items-center justify-center hover:bg-white/10 active:scale-95 border border-slate-400/26 text-slate-100 transition-all cursor-pointer"
            style={{ backgroundColor: dimBg }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="gb-chamfer-sm w-10 h-10 flex items-center justify-center hover:bg-white/10 active:scale-95 border border-slate-400/26 text-slate-100 transition-all cursor-pointer"
            style={{ backgroundColor: dimBg }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient center-top Boss Bar (mobile), Boss Banner, Checkpoint, or Terminal Toast */}
      <div className="flex flex-col items-center gap-2 px-4 pointer-events-none mb-auto mt-3">
        {hud.boss && (
          <div className="gb-hud-frame flex md:hidden flex-col items-center gap-1 bg-[#0e050b]/88 border border-[#f43f5e]/45 px-4 py-1.5 w-full max-w-[260px]" style={{ '--gb-accent': bossAccent } as CSSProperties}>
            <div className="w-full flex items-center justify-between gap-2">
              <span className="font-display text-[11px] font-bold tracking-[0.16em] text-slate-100 uppercase">
                {hud.boss.name}
              </span>
              <span
                className="font-mono text-[10px] font-semibold tracking-[0.12em] uppercase"
                style={{ color: hud.boss.defeated ? '#34d399' : bossAccent }}
              >
                {hud.boss.defeated ? 'DEFEATED' : PHASE_ROMAN[hud.boss.phase]}
              </span>
            </div>
            <div className="w-full grid gap-1" style={{ gridTemplateColumns: `repeat(${hud.boss.maxHp}, minmax(0, 1fr))` }}>
              {Array.from({ length: hud.boss.maxHp }).map((_, idx) => {
                const filled = idx < hud.boss!.hp;
                return (
                  <div
                    key={idx}
                    className="h-1.5 border"
                    style={{
                      backgroundColor: filled ? bossAccent : 'rgba(30, 41, 59, 0.75)',
                      borderColor: filled ? 'rgba(255,255,255,0.28)' : 'rgba(100,116,139,0.35)',
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {hud.bossBanner && (
          <div
            className="gb-chamfer px-6 py-2 bg-[#0c0d16]/95 border font-display text-sm sm:text-base font-bold tracking-[0.26em] uppercase shadow-xl gb-modal-enter"
            style={{
              borderColor: hud.boss?.defeated ? '#34d399' : bossAccent,
              color: hud.boss?.defeated ? '#34d399' : '#f8fafc',
              boxShadow: `0 0 24px ${hud.boss?.defeated ? '#34d39933' : `${bossAccent}33`}`,
            }}
          >
            {hud.bossBanner}
          </div>
        )}

        {hud.deathFlash > 0.1 && hud.lastDeathCause && (
          <div
            className="gb-chamfer px-6 py-2.5 bg-[#1c070f]/95 border border-[#f43f5e]/65 text-center shadow-xl gb-modal-enter"
            style={{ opacity: Math.min(1, hud.deathFlash * 1.4) }}
          >
            <div className="font-display text-xs sm:text-sm font-bold tracking-[0.22em] text-[#fb7185] uppercase">
              TERMINATED // {hud.lastDeathCause}
            </div>
            <div className="font-mono text-[10px] tracking-[0.16em] text-slate-300/90 uppercase mt-0.5">
              Respawning at checkpoint
            </div>
          </div>
        )}

        {hud.checkpointFlash > 0.15 && (
          <div
            className="gb-chamfer-sm px-4 py-1.5 bg-[#071c1a]/92 border border-[#34d399]/55 font-mono text-[11px] font-semibold tracking-[0.2em] text-[#34d399] uppercase"
            style={{ opacity: Math.min(1, hud.checkpointFlash * 1.3) }}
          >
            Checkpoint Saved
          </div>
        )}

        {hud.activeTerminal && (
          <div className="pointer-events-auto gb-chamfer max-w-lg w-full bg-[#07121e]/94 border border-[#38bdf8]/45 px-4 py-3 flex items-start gap-3 shadow-lg gb-modal-enter">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 pb-1.5 mb-1.5 border-b border-slate-600/35">
                <span className="h-[2px] w-3 bg-[#38bdf8]" aria-hidden="true" />
                <span className="font-mono text-[10px] font-semibold tracking-[0.2em] text-[#7dd3fc] uppercase">
                  {hud.activeTerminal.speaker}
                </span>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">
                {hud.activeTerminal.message}
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss terminal message"
              onClick={onDismissTerminal}
              className="p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Area: Ability Dock (desktop) + Ergonomic Touch Controls (mobile/tablet) */}
      <div className={`flex flex-col gap-2.5 px-3 sm:px-5 ${bottomPadCls}`}>
        {/* Narrow portrait ability strip above D-pad & Jump */}
        {showTouchControls && unlockedAbilities.length > 0 && (
          <div className="flex items-center justify-end gap-2 sm:hidden pointer-events-auto">
            {unlockedAbilities.map((ab) => {
              const meta = ABILITY_META[ab.id];
              const Icon = meta.icon;
              const fillPct = Math.max(0, Math.min(1, 1 - ab.cooldownRatio));
              return (
                <button
                  key={ab.id}
                  type="button"
                  aria-label={meta.label}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    if (ab.id === 'rewind') onTouchRewind(true);
                    else onTriggerAbility(ab.id);
                  }}
                  onPointerUp={() => {
                    if (ab.id === 'rewind') onTouchRewind(false);
                  }}
                  onPointerCancel={() => {
                    if (ab.id === 'rewind') onTouchRewind(false);
                  }}
                  className={`gb-chamfer-sm relative ${touchCls.mobileAbility} flex flex-col items-center justify-center bg-[#081320]/90 active:scale-95 border overflow-hidden touch-none select-none cursor-pointer transition-transform`}
                  style={{
                    borderColor: ab.active ? meta.activeColor : 'rgba(148, 163, 184, 0.38)',
                    opacity: ab.availableHere || ab.active ? 1 : 0.48,
                    boxShadow: ab.active ? `0 0 12px ${meta.activeColor}55` : 'none',
                  }}
                >
                  <div
                    className="absolute inset-x-0 bottom-0 opacity-24 pointer-events-none"
                    style={{
                      height: `${Math.round(fillPct * 100)}%`,
                      backgroundColor: meta.activeColor,
                    }}
                  />
                  <Icon className="w-4 h-4 relative z-10" style={{ color: meta.activeColor }} />
                  <span className="font-mono text-[9px] text-slate-200 relative z-10 mt-0.5">
                    {ABILITY_CONFIG[ab.id].shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-end justify-between gap-3">
          {/* Left Touch D-Pad */}
          {showTouchControls ? (
            <div className="flex items-center gap-2.5 pointer-events-auto">
              <button
                type="button"
                aria-label="Move left"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchLeft(true);
                }}
                onPointerUp={() => onTouchLeft(false)}
                onPointerCancel={() => onTouchLeft(false)}
                onPointerLeave={() => onTouchLeft(false)}
                className={`gb-chamfer-sm ${touchCls.dpad} flex items-center justify-center bg-[#081320]/86 active:bg-[#38bdf8]/35 active:scale-95 border border-slate-400/40 text-slate-100 touch-none select-none cursor-pointer transition-transform`}
              >
                <ArrowLeft className={touchCls.icon} />
              </button>
              <button
                type="button"
                aria-label="Move right"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchRight(true);
                }}
                onPointerUp={() => onTouchRight(false)}
                onPointerCancel={() => onTouchRight(false)}
                onPointerLeave={() => onTouchRight(false)}
                className={`gb-chamfer-sm ${touchCls.dpad} flex items-center justify-center bg-[#081320]/86 active:bg-[#38bdf8]/35 active:scale-95 border border-slate-400/40 text-slate-100 touch-none select-none cursor-pointer transition-transform`}
              >
                <ArrowRight className={touchCls.icon} />
              </button>
            </div>
          ) : (
            <div className="w-10" aria-hidden="true" />
          )}

          {/* Ability Dock — desktop viewports */}
          {unlockedAbilities.length > 0 && !showTouchControls && (
            <div
              className="gb-hud-frame gb-chamfer-sm flex items-center gap-1.5 border border-slate-400/24 px-2 py-1.5 pointer-events-auto transition-colors duration-200"
              style={
                {
                  backgroundColor: dimBg,
                  '--gb-accent': dimAccent,
                } as CSSProperties
              }
            >
              {unlockedAbilities.map((ab) => {
                const meta = ABILITY_META[ab.id];
                const Icon = meta.icon;
                const isReady = ab.cooldownRatio <= 0.01 && ab.availableHere;
                const fillPct = Math.max(0, Math.min(1, 1 - ab.cooldownRatio));
                return (
                  <button
                    key={ab.id}
                    type="button"
                    tabIndex={-1}
                    aria-label={`${meta.label} (${meta.keyLabel})`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (ab.id === 'rewind') onTouchRewind(true);
                      else onTriggerAbility(ab.id);
                    }}
                    onPointerUp={() => {
                      if (ab.id === 'rewind') onTouchRewind(false);
                    }}
                    onPointerLeave={() => {
                      if (ab.id === 'rewind') onTouchRewind(false);
                    }}
                    onClick={(e) => e.currentTarget.blur()}
                    className="gb-chamfer-sm relative w-[68px] h-[56px] flex flex-col items-center justify-center border transition-all overflow-hidden cursor-pointer select-none active:scale-95"
                    style={{
                      borderColor: ab.active
                        ? meta.activeColor
                        : isReady
                          ? 'rgba(148, 163, 184, 0.34)'
                          : 'rgba(71, 85, 105, 0.32)',
                      backgroundColor: ab.active
                        ? 'rgba(22, 32, 46, 0.96)'
                        : 'rgba(6, 12, 22, 0.84)',
                      opacity: ab.availableHere || ab.active ? 1 : 0.44,
                      boxShadow: ab.active ? `inset 0 0 14px ${meta.activeColor}33` : 'none',
                    }}
                  >
                    <div
                      className="absolute inset-x-0 bottom-0 opacity-24 pointer-events-none transition-all duration-100"
                      style={{
                        height: `${Math.round(fillPct * 100)}%`,
                        backgroundColor: meta.activeColor,
                      }}
                    />
                    <div
                      className="absolute inset-x-0 top-0 h-[2px] pointer-events-none"
                      style={{
                        backgroundColor: ab.active || isReady ? meta.activeColor : 'transparent',
                        opacity: ab.active ? 1 : 0.65,
                      }}
                    />
                    <Icon
                      className="w-4 h-4 mb-0.5 relative z-10"
                      style={{ color: ab.active || isReady ? meta.activeColor : '#64748b' }}
                    />
                    <span className="font-mono text-[9px] font-bold tracking-[0.16em] text-slate-100 relative z-10">
                      {ABILITY_CONFIG[ab.id].shortLabel}
                    </span>
                    <span className="absolute top-1 left-1.5 font-mono text-[8px] font-semibold text-slate-300/85">
                      {meta.keyLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Right Touch Cluster: Tablet Abilities + Jump */}
          {showTouchControls ? (
            <div className="flex items-end gap-3 pointer-events-auto">
              {unlockedAbilities.length > 0 && (
                <div className="hidden sm:grid grid-cols-2 gap-2 mr-1">
                  {unlockedAbilities.map((ab) => {
                    const meta = ABILITY_META[ab.id];
                    const Icon = meta.icon;
                    const fillPct = Math.max(0, Math.min(1, 1 - ab.cooldownRatio));
                    return (
                      <button
                        key={ab.id}
                        type="button"
                        aria-label={meta.label}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.currentTarget.setPointerCapture(e.pointerId);
                          if (ab.id === 'rewind') onTouchRewind(true);
                          else onTriggerAbility(ab.id);
                        }}
                        onPointerUp={() => {
                          if (ab.id === 'rewind') onTouchRewind(false);
                        }}
                        onPointerCancel={() => {
                          if (ab.id === 'rewind') onTouchRewind(false);
                        }}
                        className={`gb-chamfer-sm relative ${touchCls.tabletAbility} flex flex-col items-center justify-center bg-[#081320]/88 active:scale-95 border overflow-hidden touch-none select-none cursor-pointer transition-transform`}
                        style={{
                          borderColor: ab.active ? meta.activeColor : 'rgba(148, 163, 184, 0.35)',
                          opacity: ab.availableHere || ab.active ? 1 : 0.48,
                          boxShadow: ab.active ? `0 0 12px ${meta.activeColor}55` : 'none',
                        }}
                      >
                        <div
                          className="absolute inset-x-0 bottom-0 opacity-22 pointer-events-none"
                          style={{
                            height: `${Math.round(fillPct * 100)}%`,
                            backgroundColor: meta.activeColor,
                          }}
                        />
                        <Icon className="w-4 h-4 relative z-10" style={{ color: meta.activeColor }} />
                        <span className="font-mono text-[9px] font-semibold text-slate-100 relative z-10 mt-0.5">
                          {ABILITY_CONFIG[ab.id].shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onTouchJump(true);
                }}
                onPointerUp={() => onTouchJump(false)}
                onPointerCancel={() => onTouchJump(false)}
                onPointerLeave={() => onTouchJump(false)}
                className={`gb-chamfer ${touchCls.jump} flex flex-col items-center justify-center bg-[#38bdf8]/24 active:bg-[#38bdf8]/50 active:scale-95 border border-[#38bdf8]/70 text-slate-50 touch-none select-none cursor-pointer transition-transform shadow-[0_0_16px_rgba(56,189,248,0.18)]`}
              >
                <ArrowUp className={touchCls.icon} />
                <span className="font-mono text-[9px] font-semibold tracking-[0.14em] uppercase">Jump</span>
              </button>
            </div>
          ) : (
            <div className="w-10" aria-hidden="true" />
          )}
        </div>
      </div>
    </div>
  );
}

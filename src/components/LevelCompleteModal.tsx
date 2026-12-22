import type { CSSProperties } from 'react';
import { ArrowRight, RotateCcw, Home, Award } from 'lucide-react';
import { ACHIEVEMENTS, DIFFICULTY_PROFILES } from '../game/constants';
import { formatTime } from '../game/rules';
import type { LevelCompleteStats } from '../game/types';

interface LevelCompleteModalProps {
  stats: LevelCompleteStats;
  onNext: () => void;
  onReplay: () => void;
  onMainMenu: () => void;
}

const RANK_COLORS: Record<LevelCompleteStats['rank'], string> = {
  S: '#fbbf24',
  A: '#34d399',
  B: '#38bdf8',
  C: '#94a3b8',
};

export function LevelCompleteModal({
  stats,
  onNext,
  onReplay,
  onMainMenu,
}: LevelCompleteModalProps) {
  const diffMeta = DIFFICULTY_PROFILES[stats.difficulty ?? 'normal'];
  const rankColor = RANK_COLORS[stats.rank ?? 'C'];
  const unlockedDefs = (stats.newAchievements ?? [])
    .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#03070e]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Level Complete"
    >
      <div
        className="gb-hud-frame gb-chamfer w-full max-w-md bg-[#09121e]/96 border border-slate-400/22 shadow-[0_28px_80px_rgba(0,0,0,0.75)] gb-modal-enter overflow-hidden"
        style={{ '--gb-accent': rankColor } as CSSProperties}
      >
        <div
          className="h-[2px] w-full"
          style={{
            background: `linear-gradient(90deg, ${rankColor} 0%, ${rankColor}55 55%, transparent 100%)`,
          }}
        />

        <div className="p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] uppercase mb-1">
                <span className="text-[#34d399]">Sector {stats.levelCode} Cleared</span>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span style={{ color: diffMeta.accent }}>{diffMeta.label}</span>
              </div>
              <h2 className="font-display font-bold text-3xl text-slate-100 leading-tight">
                {stats.levelTitle}
              </h2>
            </div>

            <div
              className="gb-chamfer-sm w-16 h-16 border-2 flex flex-col items-center justify-center shrink-0 bg-[#050c15]"
              style={{
                borderColor: rankColor,
                boxShadow: `0 0 22px ${rankColor}33`,
              }}
            >
              <span className="font-mono text-[9px] tracking-[0.18em] text-slate-400 uppercase leading-none">
                RANK
              </span>
              <span
                className="font-display font-bold text-3xl leading-none mt-0.5"
                style={{ color: rankColor }}
              >
                {stats.rank}
              </span>
            </div>
          </div>

          {/* Mastery metrics */}
          <div className="grid grid-cols-3 gap-2.5 bg-[#060d17] border border-slate-700/50 p-3.5 mb-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Time
              </div>
              <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
                {formatTime(stats.clearTime)}
              </div>
              {stats.isNewBest && (
                <div className="font-mono text-[9px] tracking-[0.14em] text-[#34d399] uppercase">
                  New Best
                </div>
              )}
            </div>
            <div className="border-l border-slate-700/50 pl-2.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Fragments
              </div>
              <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
                {stats.fragmentsCollected}/{stats.fragmentsTotal}
              </div>
            </div>
            <div className="border-l border-slate-700/50 pl-2.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Errors
              </div>
              <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
                {stats.deaths}
              </div>
            </div>
          </div>

          {unlockedDefs.length > 0 && (
            <div className="gb-chamfer-sm mb-5 space-y-1.5 border border-[#fbbf24]/35 bg-[#1b1408]/80 p-3.5">
              <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] text-[#fbbf24] uppercase">
                <Award className="w-3.5 h-3.5" />
                Achievements Unlocked
              </div>
              {unlockedDefs.map((ach) => (
                <div key={ach.id} className="text-xs text-slate-100 flex items-center justify-between gap-2">
                  <span className="font-display font-semibold">{ach.title}</span>
                  <span className="text-[11px] text-slate-400 truncate">{ach.description}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onNext}
              className="gb-chamfer-sm gb-cta-sheen w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#34d399] hover:bg-[#6ee7b7] text-[#041812] font-display font-bold text-sm tracking-[0.14em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2"
            >
              {stats.hasNextLevel ? 'Next Sector' : 'View Ending'}
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onReplay}
                className="gb-chamfer-sm min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#101e30] hover:bg-[#172b44] border border-slate-500/35 hover:border-slate-300/60 text-slate-200 font-display font-semibold text-xs tracking-[0.12em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="gb-chamfer-sm min-h-[44px] inline-flex items-center justify-center gap-1.5 bg-[#101e30] hover:bg-[#172b44] border border-slate-500/35 hover:border-slate-300/60 text-slate-200 font-display font-semibold text-xs tracking-[0.12em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
              >
                <Home className="w-3.5 h-3.5" />
                Menu
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/76 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Level Complete"
    >
      <div className="w-full max-w-md bg-[#0c1623] border border-[#34d399]/40 p-6 sm:p-8 shadow-2xl gb-modal-enter">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs tracking-[0.18em] uppercase mb-1">
              <span className="text-[#34d399]">Sector {stats.levelCode} Cleared</span>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <span style={{ color: diffMeta.accent }}>{diffMeta.label}</span>
            </div>
            <h2 className="font-display font-bold text-3xl text-slate-100">
              {stats.levelTitle}
            </h2>
          </div>
          <div
            className="w-14 h-14 border-2 flex flex-col items-center justify-center shrink-0 bg-[#07111d]"
            style={{ borderColor: rankColor }}
          >
            <span className="font-mono text-[8px] tracking-[0.16em] text-slate-400 uppercase leading-none">
              RANK
            </span>
            <span
              className="font-display font-bold text-2xl leading-none mt-0.5"
              style={{ color: rankColor }}
            >
              {stats.rank}
            </span>
          </div>
        </div>

        {/* Mastery metrics */}
        <div className="grid grid-cols-3 gap-3 border-y border-slate-700/60 py-4 mb-5">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Time
            </div>
            <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
              {formatTime(stats.clearTime)}
            </div>
            {stats.isNewBest && (
              <div className="font-mono text-[10px] text-[#34d399] uppercase">Best</div>
            )}
          </div>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Fragments
            </div>
            <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
              {stats.fragmentsCollected}/{stats.fragmentsTotal}
            </div>
          </div>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              Deaths
            </div>
            <div className="font-mono font-semibold text-lg tabular-nums text-slate-100 mt-0.5">
              {stats.deaths}
            </div>
          </div>
        </div>

        {unlockedDefs.length > 0 && (
          <div className="mb-5 space-y-1.5 border border-[#fbbf24]/35 bg-[#1b1508]/75 p-3">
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
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#34d399] hover:bg-[#6ee7b7] text-[#051b14] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors cursor-pointer"
          >
            {stats.hasNextLevel ? 'Next Sector' : 'View Ending'}
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[#122031] hover:bg-[#1a2e46] border border-slate-500/35 text-slate-200 font-display text-xs tracking-[0.1em] uppercase transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[#122031] hover:bg-[#1a2e46] border border-slate-500/35 text-slate-200 font-display text-xs tracking-[0.1em] uppercase transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

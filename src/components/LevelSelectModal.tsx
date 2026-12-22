import { Lock, Check, X } from 'lucide-react';
import { ACHIEVEMENTS, DIFFICULTY_PROFILES } from '../game/constants';
import { LEVELS } from '../game/levels';
import { formatTime, isLevelUnlocked } from '../game/rules';
import type { SaveData } from '../game/types';

interface LevelSelectModalProps {
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onClose: () => void;
}

export function LevelSelectModal({ save, onSelectLevel, onClose }: LevelSelectModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/78 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Level Selection"
    >
      <div className="w-full max-w-2xl bg-[#0c1623] border border-slate-400/25 p-6 sm:p-8 shadow-2xl gb-modal-enter max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-4 mb-6">
          <div>
            <h2 className="font-display font-bold text-2xl tracking-wide text-slate-100">
              Level Selection
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-1">
              {save.unlockedLevel} of {LEVELS.length} sectors · {save.achievements?.length ?? 0}/{ACHIEVEMENTS.length} achievements · {save.totalDeaths ?? 0} total deaths
            </p>
          </div>
          <button
            type="button"
            aria-label="Close level selection"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {LEVELS.map((lvl) => {
            const unlocked = isLevelUnlocked(save, lvl.id);
            const rec = save.levels[lvl.id];
            const completed = Boolean(rec?.completed);
            const frags = rec?.fragmentsCollected.length ?? 0;

            return (
              <button
                key={lvl.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectLevel(lvl.id)}
                className={`text-left p-4 border transition-colors ${
                  unlocked
                    ? 'bg-[#101e2f] hover:bg-[#172b42] border-slate-500/30 hover:border-[#38bdf8] cursor-pointer'
                    : 'bg-[#0a121c] border-slate-800/80 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-xs tracking-[0.15em] text-[#38bdf8]">
                    SECTOR {lvl.code}
                  </span>
                  {!unlocked ? (
                    <Lock className="w-3.5 h-3.5 text-slate-500" aria-label="Locked" />
                  ) : completed ? (
                    <Check className="w-4 h-4 text-[#34d399]" aria-label="Completed" />
                  ) : null}
                </div>

                <div className="font-display font-semibold text-lg text-slate-100">
                  {lvl.title}
                </div>
                <div className="text-xs text-slate-400 mt-0.5 mb-3">
                  {lvl.subtitle}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono tabular-nums text-slate-400">
                  <span>
                    FRAG {frags}/{lvl.fragments.length}
                  </span>
                  {rec?.bestTime != null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-200">{formatTime(rec.bestTime)}</span>
                    </>
                  )}
                  {rec?.bestDeaths != null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{rec.bestDeaths} ERR</span>
                    </>
                  )}
                  {rec?.bestDifficulty && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className="uppercase font-semibold"
                        style={{ color: DIFFICULTY_PROFILES[rec.bestDifficulty].accent }}
                      >
                        {DIFFICULTY_PROFILES[rec.bestDifficulty].label}
                      </span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { Lock, Check, X } from 'lucide-react';
import { ACHIEVEMENTS, DIFFICULTY_PROFILES } from '../game/constants';
import { LEVELS } from '../game/levels';
import { formatTime, isLevelUnlocked } from '../game/rules';
import { getLevelVisualTheme } from '../game/themes';
import type { SaveData } from '../game/types';

interface LevelSelectModalProps {
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onClose: () => void;
}

export function LevelSelectModal({ save, onSelectLevel, onClose }: LevelSelectModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#03070e]/82 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Level Selection"
    >
      <div className="gb-hud-frame gb-chamfer w-full max-w-3xl bg-[#09121e]/96 border border-slate-400/20 shadow-[0_28px_80px_rgba(0,0,0,0.72)] gb-modal-enter max-h-[90vh] flex flex-col overflow-hidden">
        {/* Top accent hairline */}
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(56,189,248,0.85) 0%, rgba(56,189,248,0.25) 55%, rgba(56,189,248,0) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/55 px-5 sm:px-7 py-4 shrink-0">
          <div>
            <div className="font-mono text-[10px] tracking-[0.22em] text-[#38bdf8] uppercase mb-0.5">
              Campaign Sectors
            </div>
            <h2 className="font-display font-bold text-2xl tracking-wide text-slate-100 leading-tight">
              Level Selection
            </h2>
            <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-1">
              {save.unlockedLevel}/{LEVELS.length} sectors unlocked · {save.achievements?.length ?? 0}/{ACHIEVEMENTS.length} achievements · {save.totalDeaths ?? 0} total errors
            </p>
          </div>
          <button
            type="button"
            aria-label="Close level selection"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center border border-slate-600/35 bg-[#0e1a2b] text-slate-300 hover:text-white hover:border-[#38bdf8]/70 hover:bg-[#14253d] focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 transition-colors cursor-pointer gb-chamfer-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sector card grid */}
        <div className="p-4 sm:p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LEVELS.map((lvl) => {
            const unlocked = isLevelUnlocked(save, lvl.id);
            const rec = save.levels[lvl.id];
            const completed = Boolean(rec?.completed);
            const frags = rec?.fragmentsCollected.length ?? 0;
            const theme = getLevelVisualTheme(lvl.id);

            return (
              <button
                key={lvl.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectLevel(lvl.id)}
                className={`group text-left border transition-colors gb-chamfer-sm overflow-hidden flex flex-col focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 ${
                  unlocked
                    ? 'bg-[#0d1827] hover:bg-[#132338] border-slate-500/25 hover:border-slate-300/60 cursor-pointer'
                    : 'bg-[#08101a] border-slate-800/75 opacity-60 cursor-not-allowed'
                } ${lvl.id === 5 ? 'sm:col-span-2 lg:col-span-2' : ''}`}
                style={{
                  borderTopColor: unlocked ? theme.accentCss : undefined,
                  borderTopWidth: unlocked ? '2px' : undefined,
                }}
              >
                {/* Painted biome banner */}
                <div
                  className="relative w-full h-24 sm:h-28 overflow-hidden shrink-0"
                  style={{ background: theme.cardGradient }}
                >
                  <img
                    src={theme.backdropUrl}
                    alt={`${lvl.title} — ${theme.biomeLabel}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className={`w-full h-full object-cover object-center transition-transform duration-500 ease-out ${
                      unlocked ? 'group-hover:brightness-110' : 'grayscale-[0.55] brightness-75'
                    }`}
                    style={{
                      transform: `scale(${theme.cardScale})`,
                    }}
                  />
                  {/* Bottom scrim for crisp text legibility */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(6,12,22,0.18) 0%, rgba(6,12,22,0.12) 40%, rgba(9,18,30,0.94) 100%)',
                    }}
                  />

                  {/* Top overlay row */}
                  <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                    <span
                      className="font-mono text-[10px] tracking-[0.18em] uppercase font-semibold drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                      style={{ color: unlocked ? theme.accentCss : '#94a3b8' }}
                    >
                      SECTOR {lvl.code}
                    </span>
                    {!unlocked ? (
                      <span className="w-6 h-6 flex items-center justify-center bg-[#060c16]/85 border border-slate-700/80">
                        <Lock className="w-3.5 h-3.5 text-slate-400" aria-label="Locked" />
                      </span>
                    ) : completed ? (
                      <span className="w-6 h-6 flex items-center justify-center bg-[#06241b]/90 border border-[#34d399]/60">
                        <Check className="w-3.5 h-3.5 text-[#34d399]" aria-label="Completed" />
                      </span>
                    ) : null}
                  </div>

                  {/* Biome tag on bottom-left of image */}
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
                    <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-300/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] truncate">
                      {theme.biomeLabel}
                    </span>
                    {rec?.bestDifficulty && (
                      <span
                        className="font-mono text-[9px] tracking-[0.14em] uppercase font-semibold px-1.5 py-0.5 bg-[#050b14]/80 border border-slate-700/60"
                        style={{ color: DIFFICULTY_PROFILES[rec.bestDifficulty].accent }}
                      >
                        {DIFFICULTY_PROFILES[rec.bestDifficulty].label}
                      </span>
                    )}
                  </div>
                </div>

                {/* Card body */}
                <div className="p-3.5 sm:p-4 flex flex-col flex-1 justify-between">
                  <div>
                    <div className="font-display font-bold text-lg text-slate-100 leading-tight group-hover:text-white transition-colors">
                      {lvl.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                      {lvl.subtitle}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-mono tabular-nums text-slate-400 mt-3 pt-2.5 border-t border-slate-700/45">
                    <span className={frags > 0 ? 'text-slate-200' : ''}>
                      FRAG {frags}/{lvl.fragments.length}
                    </span>
                    {rec?.bestTime != null && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-100">{formatTime(rec.bestTime)}</span>
                      </>
                    )}
                    {rec?.bestDeaths != null && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span>{rec.bestDeaths} ERR</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

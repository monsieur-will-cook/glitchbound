import { Play, RotateCw, Grid2X2, Settings, Info } from 'lucide-react';
import { DIFFICULTY_PROFILES } from '../game/constants';
import { hasProgress } from '../game/save';
import type { Difficulty, SaveData } from '../game/types';

interface TitleOverlayProps {
  save: SaveData;
  onStartGame: () => void;
  onContinue: () => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export function TitleOverlay({
  save,
  onStartGame,
  onContinue,
  onChangeDifficulty,
  onOpenLevels,
  onOpenSettings,
  onOpenCredits,
}: TitleOverlayProps) {
  const currentDiff: Difficulty = save.settings.difficulty ?? 'normal';
  const canContinue = hasProgress(save);

  return (
    <div className="fixed inset-0 flex flex-col justify-between p-6 sm:p-10 md:px-14 md:py-10 pointer-events-none gb-title-scrim">
      {/* Main Focal Lockup positioned cleanly in the calm left negative space */}
      <div className="mt-4 sm:mt-8 md:mt-11 max-w-xl pointer-events-auto">
        {/* Crisp architectural micro-header hairline */}
        <div className="gb-stagger-1 flex items-center gap-3 mb-2">
          <span className="h-[2px] w-7 bg-[#38bdf8]" aria-hidden="true" />
          <span className="font-mono text-[10px] tracking-[0.28em] uppercase text-slate-300/80">
            Sector 01 — Breach Ready
          </span>
        </div>

        <div className="gb-stagger-1 mb-3">
          {/* Custom inline SVG Title Emblem with subtle chromatic slice glitch */}
          <svg
            viewBox="0 0 640 112"
            className="w-full max-w-[512px] h-auto overflow-visible"
            role="img"
            aria-label="GLITCHBOUND"
          >
            <g className="gb-glitch-layer-a" aria-hidden="true">
              <text
                x="2"
                y="82"
                fill="#fb7185"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="82"
                letterSpacing="6"
                clipPath="inset(12% 0 48% 0)"
              >
                GLITCHBOUND
              </text>
            </g>
            <g className="gb-glitch-layer-b" aria-hidden="true">
              <text
                x="-2"
                y="82"
                fill="#38bdf8"
                fontFamily="Chakra Petch, sans-serif"
                fontWeight="700"
                fontSize="82"
                letterSpacing="6"
                clipPath="inset(55% 0 8% 0)"
              >
                GLITCHBOUND
              </text>
            </g>
            <text
              x="0"
              y="82"
              fill="#f1f7fd"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="82"
              letterSpacing="6"
            >
              GLITCHBOUND
            </text>
            {/* Architectural hairline bar & fracture cut */}
            <rect x="0" y="96" width="232" height="2.5" fill="#38bdf8" />
            <rect x="240" y="96" width="18" height="2.5" fill="#f59e0b" />
            <rect x="266" y="96" width="150" height="1" fill="rgba(226, 232, 240, 0.32)" />
            <rect x="0" y="104" width="64" height="1" fill="rgba(56, 189, 248, 0.45)" />
          </svg>
        </div>

        <p className="gb-stagger-2 text-base sm:text-[19px] text-slate-200/95 tracking-[0.03em] mb-7 font-light">
          Reality is broken. <span className="text-[#7dd3fc] font-medium">You are the bug.</span>
        </p>

        {/* Primary & Secondary Menu Actions */}
        <div className="gb-stagger-2 flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
          {canContinue ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onContinue}
                className="gb-chamfer gb-cta-sheen inline-flex items-center justify-center gap-2.5 min-h-[50px] px-8 py-3 bg-[#38bdf8] hover:bg-[#7dd3fc] active:scale-[0.98] text-[#040d17] font-display font-bold text-sm tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8] shadow-[0_0_24px_rgba(56,189,248,0.28)]"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
                Continue
              </button>
              <button
                type="button"
                onClick={onStartGame}
                className="gb-chamfer inline-flex items-center justify-center gap-2 min-h-[50px] px-6 py-3 bg-[#091524]/90 hover:bg-[#12263d] border border-slate-400/35 hover:border-[#38bdf8]/60 text-slate-100 font-display font-semibold text-sm tracking-[0.14em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
              >
                <Play className="w-4 h-4 text-[#7dd3fc]" aria-hidden="true" />
                New Game
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartGame}
              className="gb-chamfer gb-cta-sheen inline-flex items-center justify-center gap-2.5 min-h-[50px] px-9 py-3 bg-[#38bdf8] hover:bg-[#7dd3fc] active:scale-[0.98] text-[#040d17] font-display font-bold text-sm tracking-[0.16em] uppercase transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8] shadow-[0_0_24px_rgba(56,189,248,0.28)]"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Start Game
            </button>
          )}
        </div>

        {/* Difficulty Protocol Selector */}
        <div className="gb-stagger-3 mb-6 max-w-[360px]">
          <div className="font-mono text-[9px] tracking-[0.22em] uppercase text-slate-400/90 mb-1.5">
            Protocol Difficulty
          </div>
          <div className="gb-chamfer-sm grid grid-cols-3 border border-slate-400/25 bg-[#060f1c]/90 p-1 gap-1">
            {(['normal', 'hard', 'nightmare'] as Difficulty[]).map((d) => {
              const meta = DIFFICULTY_PROFILES[d];
              const active = currentDiff === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDifficulty(d)}
                  className="relative py-2 px-2 font-mono text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: meta.accent, color: '#050e19' }
                      : { color: '#94a3b8' }
                  }
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
          <p
            className="mt-2 border-l-2 pl-2.5 py-0.5 font-mono text-[11px] tracking-[0.06em] text-slate-200/90"
            style={{
              borderColor: DIFFICULTY_PROFILES[currentDiff].accent,
            }}
          >
            {DIFFICULTY_PROFILES[currentDiff].tagline}
          </p>
        </div>

        <nav className="gb-stagger-4 flex flex-wrap items-center gap-x-7 gap-y-2 text-sm text-slate-200/90" aria-label="Game menu">
          <button
            type="button"
            onClick={onOpenLevels}
            className="gb-nav-link inline-flex items-center gap-2 py-2 hover:text-[#7dd3fc] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Grid2X2 className="w-4 h-4 text-[#38bdf8]/80" aria-hidden="true" />
            Level Selection
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="gb-nav-link inline-flex items-center gap-2 py-2 hover:text-[#7dd3fc] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Settings className="w-4 h-4 text-[#38bdf8]/80" aria-hidden="true" />
            Settings
          </button>
          <button
            type="button"
            onClick={onOpenCredits}
            className="gb-nav-link inline-flex items-center gap-2 py-2 hover:text-[#7dd3fc] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Info className="w-4 h-4 text-[#38bdf8]/80" aria-hidden="true" />
            Credits
          </button>
        </nav>
      </div>

      {/* Crisp inline control bar in bottom safe margin */}
      <div className="gb-stagger-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-500/20 pt-3 text-[11px] text-slate-300/80 font-mono tracking-[0.08em]">
        <span>A/D Move · Space Jump · Q Rewind · E Freeze · R Gravity · F Shift · Esc Pause</span>
      </div>
    </div>
  );
}

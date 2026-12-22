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
    <div className="fixed inset-0 flex flex-col justify-between p-6 sm:p-10 md:px-14 md:py-10 pointer-events-none">
      {/* Main Focal Lockup positioned in the calm upper negative space above the chamber */}
      <div className="mt-2 sm:mt-6 md:mt-8 max-w-xl pointer-events-auto">
        <div className="mb-2.5">
          {/* Custom inline SVG Title Emblem with subtle chromatic slice glitch */}
          <svg
            viewBox="0 0 640 108"
            className="w-full max-w-[500px] h-auto overflow-visible"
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
              fill="#eef5fc"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="82"
              letterSpacing="6"
            >
              GLITCHBOUND
            </text>
            {/* Architectural hairline bar & fracture cut */}
            <rect x="0" y="96" width="220" height="2" fill="#38bdf8" />
            <rect x="228" y="96" width="16" height="2" fill="#f59e0b" />
            <rect x="252" y="96" width="110" height="1" fill="rgba(226, 232, 240, 0.35)" />
          </svg>
        </div>

        <p className="text-base sm:text-lg text-slate-300 tracking-wide mb-6">
          Reality is broken. You are the bug.
        </p>

        {/* Primary & Secondary Menu Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
          {canContinue ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onContinue}
                className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 bg-[#38bdf8] hover:bg-[#7dd3fc] active:scale-[0.98] text-[#07111c] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
              >
                <RotateCw className="w-4 h-4" aria-hidden="true" />
                Continue
              </button>
              <button
                type="button"
                onClick={onStartGame}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 bg-[#0e1b29]/90 hover:bg-[#172a3e] border border-slate-500/40 text-slate-100 font-display font-semibold text-sm tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                New Game
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartGame}
              className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-8 py-3 bg-[#38bdf8] hover:bg-[#7dd3fc] active:scale-[0.98] text-[#07111c] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Start Game
            </button>
          )}
        </div>

        {/* Difficulty Protocol Selector */}
        <div className="mb-5 max-w-sm">
          <div className="grid grid-cols-3 border border-slate-500/35 bg-[#07111e]/82 p-1 gap-1">
            {(['normal', 'hard', 'nightmare'] as Difficulty[]).map((d) => {
              const meta = DIFFICULTY_PROFILES[d];
              const active = currentDiff === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDifficulty(d)}
                  className="py-1.5 px-2 font-mono text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer"
                  style={
                    active
                      ? { backgroundColor: meta.accent, color: '#06101b' }
                      : { color: '#94a3b8' }
                  }
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
          <p
            className="inline-block bg-[#060f1c]/86 border-l-2 px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] mt-1.5"
            style={{
              color: DIFFICULTY_PROFILES[currentDiff].accent,
              borderColor: DIFFICULTY_PROFILES[currentDiff].accent,
            }}
          >
            {DIFFICULTY_PROFILES[currentDiff].tagline}
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300" aria-label="Game menu">
          <button
            type="button"
            onClick={onOpenLevels}
            className="inline-flex items-center gap-2 py-2 hover:text-[#38bdf8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Grid2X2 className="w-4 h-4 opacity-75" aria-hidden="true" />
            Level Selection
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 py-2 hover:text-[#38bdf8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Settings className="w-4 h-4 opacity-75" aria-hidden="true" />
            Settings
          </button>
          <button
            type="button"
            onClick={onOpenCredits}
            className="inline-flex items-center gap-2 py-2 hover:text-[#38bdf8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <Info className="w-4 h-4 opacity-75" aria-hidden="true" />
            Credits
          </button>
        </nav>
      </div>

      {/* Flat borderless inline control hint in bottom safe margin */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400/90 font-mono tracking-wide">
        <span>A/D or Arrows Move · Space Jump · Q Rewind · E Freeze · R Gravity · F Shift · Esc Pause</span>
      </div>
    </div>
  );
}

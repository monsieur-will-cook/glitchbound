import { useState } from 'react';
import { ArrowRight, Home, Grid2X2 } from 'lucide-react';
import { ENDING_LOG } from '../game/constants';
import { getLevelVisualTheme } from '../game/themes';

interface EndingModalProps {
  totalFragments: number;
  maxFragments: number;
  onMainMenu: () => void;
  onLevelSelect: () => void;
}

export function EndingModal({
  totalFragments,
  maxFragments,
  onMainMenu,
  onLevelSelect,
}: EndingModalProps) {
  const [step, setStep] = useState(0);
  const finished = step >= ENDING_LOG.length - 1;
  const current = ENDING_LOG[Math.min(step, ENDING_LOG.length - 1)];
  const nexusTheme = getLevelVisualTheme(5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02060c]/92 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Ending"
    >
      <div className="gb-hud-frame gb-chamfer w-full max-w-xl bg-[#09121e]/98 border border-[#38bdf8]/35 shadow-[0_32px_96px_rgba(0,0,0,0.85)] gb-modal-enter overflow-hidden">
        {/* Cinematic Core Citadel banner */}
        <div
          className="relative h-32 sm:h-40 w-full overflow-hidden"
          style={{ background: nexusTheme.cardGradient }}
        >
          <img
            src={nexusTheme.backdropUrl}
            alt="Core Citadel after the simulation breach"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
            style={{ transform: `scale(${nexusTheme.cardScale})` }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,9,18,0.22) 0%, rgba(4,9,18,0.45) 55%, rgba(9,18,30,1) 100%)',
            }}
          />
          <div className="absolute bottom-3 left-6 right-6 sm:left-8 sm:right-8">
            <div className="font-mono text-[10px] tracking-[0.22em] text-[#34d399] uppercase mb-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              Simulation Ended · Fragments {totalFragments}/{maxFragments}
            </div>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-100 tracking-wide leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              The Architect Awakens
            </h2>
          </div>
        </div>

        <div className="px-6 sm:px-8 pb-7 pt-4">
          <div className="min-h-[126px] border-y border-slate-700/55 py-5 mb-6 flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-2">
              <span className="h-[1px] w-4 bg-[#38bdf8]" aria-hidden="true" />
              <span className="font-mono text-xs tracking-[0.18em] text-[#38bdf8] uppercase">
                {current.speaker}
              </span>
            </div>
            <p className="text-base sm:text-lg text-slate-100 leading-relaxed">
              “{current.text}”
            </p>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="font-mono text-xs text-slate-500 tabular-nums tracking-wider">
              {Math.min(step + 1, ENDING_LOG.length)} / {ENDING_LOG.length}
            </div>

            {!finished ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(ENDING_LOG.length - 1, s + 1))}
                className="gb-chamfer-sm gb-cta-sheen min-h-[46px] px-6 inline-flex items-center gap-2 bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#05101b] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onLevelSelect}
                  className="gb-chamfer-sm min-h-[46px] px-5 inline-flex items-center gap-2 bg-[#101e30] hover:bg-[#172b44] border border-slate-500/35 hover:border-[#38bdf8]/60 text-slate-100 font-display font-semibold text-xs tracking-[0.1em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
                >
                  <Grid2X2 className="w-4 h-4" />
                  Sectors
                </button>
                <button
                  type="button"
                  onClick={onMainMenu}
                  className="gb-chamfer-sm gb-cta-sheen min-h-[46px] px-5 inline-flex items-center gap-2 bg-[#34d399] hover:bg-[#6ee7b7] text-[#041812] font-display font-bold text-xs tracking-[0.12em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2"
                >
                  <Home className="w-4 h-4" />
                  Title
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

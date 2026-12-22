import { useState } from 'react';
import { ArrowRight, Home, Grid2X2 } from 'lucide-react';
import { ENDING_LOG } from '../game/constants';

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04080e]/92 p-5 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Ending"
    >
      <div className="w-full max-w-xl bg-[#0c1623] border border-[#38bdf8]/40 p-7 sm:p-10 shadow-2xl gb-modal-enter">
        <div className="font-mono text-xs tracking-[0.2em] text-[#34d399] uppercase mb-2">
          Simulation Ended · Fragments {totalFragments}/{maxFragments}
        </div>
        <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-100 mb-6 tracking-wide">
          The Architect Awakens
        </h2>

        <div className="min-h-[120px] border-y border-slate-700/60 py-5 mb-6 flex flex-col justify-center">
          <div className="font-mono text-xs tracking-[0.16em] text-[#38bdf8] uppercase mb-2">
            {current.speaker}
          </div>
          <p className="text-base sm:text-lg text-slate-100 leading-relaxed">
            “{current.text}”
          </p>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="font-mono text-xs text-slate-500 tabular-nums">
            {step + 1} / {ENDING_LOG.length}
          </div>

          {!finished ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[46px] px-6 inline-flex items-center gap-2 bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#07111c] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors cursor-pointer"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onLevelSelect}
                className="min-h-[46px] px-5 inline-flex items-center gap-2 bg-[#122031] hover:bg-[#1a2e46] border border-slate-500/35 text-slate-100 font-display font-semibold text-xs tracking-[0.1em] uppercase transition-colors cursor-pointer"
              >
                <Grid2X2 className="w-4 h-4" />
                Sectors
              </button>
              <button
                type="button"
                onClick={onMainMenu}
                className="min-h-[46px] px-5 inline-flex items-center gap-2 bg-[#34d399] hover:bg-[#6ee7b7] text-[#051b14] font-display font-bold text-xs tracking-[0.12em] uppercase transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Title
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

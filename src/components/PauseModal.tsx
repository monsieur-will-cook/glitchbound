import { Play, RotateCcw, Settings, Home } from 'lucide-react';

interface PauseModalProps {
  levelCode: string;
  levelTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export function PauseModal({
  levelCode,
  levelTitle,
  onResume,
  onRestart,
  onOpenSettings,
  onMainMenu,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#04080e]/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-sm bg-[#0c1623] border border-slate-400/25 p-6 sm:p-7 shadow-2xl gb-modal-enter">
        <div className="font-mono text-xs tracking-[0.18em] text-[#38bdf8] uppercase mb-1">
          Sector {levelCode}
        </div>
        <h2 className="font-display font-bold text-2xl text-slate-100 mb-6">
          Paused · {levelTitle}
        </h2>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#07111c] font-display font-bold text-sm tracking-[0.12em] uppercase transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#122031] hover:bg-[#1a2e46] border border-slate-500/35 text-slate-100 font-display font-semibold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Level
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#122031] hover:bg-[#1a2e46] border border-slate-500/35 text-slate-100 font-display font-semibold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            Settings
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 text-slate-400 hover:text-slate-100 text-xs font-mono tracking-widest uppercase transition-colors mt-1 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

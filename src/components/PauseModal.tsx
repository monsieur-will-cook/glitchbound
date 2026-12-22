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
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#03070e]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="gb-hud-frame gb-chamfer w-full max-w-sm bg-[#09121e]/96 border border-slate-400/22 shadow-[0_28px_80px_rgba(0,0,0,0.72)] gb-modal-enter overflow-hidden">
        <div
          className="h-[2px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(56,189,248,0.9) 0%, rgba(56,189,248,0.22) 65%, rgba(56,189,248,0) 100%)',
          }}
        />
        <div className="p-6 sm:p-7">
          <div className="font-mono text-[10px] tracking-[0.22em] text-[#38bdf8] uppercase mb-1">
            Sector {levelCode} · Suspended
          </div>
          <h2 className="font-display font-bold text-2xl tracking-wide text-slate-100 mb-6">
            {levelTitle}
          </h2>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="gb-chamfer-sm gb-cta-sheen w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-[#38bdf8] hover:bg-[#7dd3fc] text-[#05101b] font-display font-bold text-sm tracking-[0.14em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="gb-chamfer-sm w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#101e30] hover:bg-[#172b44] border border-slate-500/35 hover:border-[#38bdf8]/60 text-slate-100 font-display font-semibold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Sector
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="gb-chamfer-sm w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#101e30] hover:bg-[#172b44] border border-slate-500/35 hover:border-[#38bdf8]/60 text-slate-100 font-display font-semibold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 text-slate-400 hover:text-slate-100 text-xs font-mono tracking-[0.16em] uppercase transition-colors mt-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2"
            >
              <Home className="w-3.5 h-3.5" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

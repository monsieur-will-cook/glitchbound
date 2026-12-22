import { X } from 'lucide-react';

interface CreditsModalProps {
  onClose: () => void;
}

export function CreditsModal({ onClose }: CreditsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04080e]/78 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Credits"
    >
      <div className="w-full max-w-md bg-[#0c1623] border border-slate-400/25 p-6 sm:p-7 shadow-2xl gb-modal-enter">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-3.5 mb-5">
          <h2 className="font-display font-bold text-xl tracking-wide text-slate-100">
            Credits
          </h2>
          <button
            type="button"
            aria-label="Close credits"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-300">
          <div>
            <div className="font-display font-bold text-2xl tracking-[0.12em] text-slate-100">
              GLITCHBOUND
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Reality is broken. You are the bug.
            </p>
          </div>

          <div className="space-y-2.5 border-t border-slate-700/50 pt-4 text-xs">
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Game Design & Direction</span>
              <span className="text-slate-100">Independent Studio Build</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Rendering & Physics</span>
              <span className="text-slate-100">HTML5 Canvas 2D Engine</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Audio Synthesis</span>
              <span className="text-slate-100">Procedural Web Audio API</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Persistence</span>
              <span className="text-slate-100">Local Browser Storage</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 pt-2">
            Crafted with zero external images, zero audio downloads, and responsive touch support for tablets and desktop browsers.
          </p>
        </div>
      </div>
    </div>
  );
}

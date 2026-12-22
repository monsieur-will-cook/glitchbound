import { X } from 'lucide-react';

interface CreditsModalProps {
  onClose: () => void;
}

export function CreditsModal({ onClose }: CreditsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03070e]/82 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Credits"
    >
      <div className="gb-hud-frame gb-chamfer w-full max-w-md bg-[#09121e]/96 border border-slate-400/22 shadow-[0_28px_80px_rgba(0,0,0,0.72)] gb-modal-enter overflow-hidden">
        <div
          className="h-[2px] w-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(56,189,248,0.85) 0%, rgba(56,189,248,0.2) 60%, rgba(56,189,248,0) 100%)',
          }}
        />

        <div className="flex items-center justify-between border-b border-slate-700/55 px-6 py-4">
          <div>
            <div className="font-mono text-[10px] tracking-[0.22em] text-[#38bdf8] uppercase mb-0.5">
              Production Log
            </div>
            <h2 className="font-display font-bold text-xl tracking-wide text-slate-100 leading-tight">
              Credits
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close credits"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center border border-slate-600/35 bg-[#0e1a2b] text-slate-300 hover:text-white hover:border-[#38bdf8]/70 hover:bg-[#14253d] focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 transition-colors cursor-pointer gb-chamfer-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 text-sm text-slate-300">
          <div>
            <div className="font-display font-bold text-2xl tracking-[0.14em] text-slate-100">
              GLITCHBOUND
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Reality is broken. You are the bug.
            </p>
          </div>

          <div className="space-y-2.5 text-xs bg-[#060d17] border border-slate-700/50 p-3.5">
            <div className="flex justify-between gap-4">
              <span className="text-slate-400 font-mono uppercase tracking-wider text-[10px]">Direction</span>
              <span className="text-slate-100">Independent Studio Build</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400 font-mono uppercase tracking-wider text-[10px]">Rendering</span>
              <span className="text-slate-100">Three.js WebGL 2.5D Engine</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400 font-mono uppercase tracking-wider text-[10px]">Environments</span>
              <span className="text-slate-100">Biome Matte Art &amp; PBR Meshes</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400 font-mono uppercase tracking-wider text-[10px]">Audio</span>
              <span className="text-slate-100">Procedural Web Audio API</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400 font-mono uppercase tracking-wider text-[10px]">Persistence</span>
              <span className="text-slate-100">Local Browser Storage</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Built with bundled panoramic biome artwork, procedural WebGL shaders, synthesized rain and music, and responsive touch controls for desktop and mobile browsers.
          </p>
        </div>
      </div>
    </div>
  );
}

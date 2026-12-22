import { useState } from 'react';
import { X, Volume2, VolumeX, Trash2 } from 'lucide-react';
import { DIFFICULTY_PROFILES } from '../game/constants';
import type { Difficulty, GameSettings, QualityPreset, TouchMode, TouchOffset, TouchSize } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onChange,
  onResetProgress,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const updateAudio = (patch: Partial<GameSettings['audio']>) => {
    onChange({
      ...settings,
      audio: { ...settings.audio, ...patch },
    });
  };

  const setQuality = (quality: QualityPreset) => {
    onChange({ ...settings, quality });
  };

  const setDifficulty = (difficulty: Difficulty) => {
    onChange({ ...settings, difficulty });
  };

  const setTouchMode = (touchMode: TouchMode) => {
    onChange({ ...settings, touchMode });
  };

  const setTouchSize = (touchSize: TouchSize) => {
    onChange({ ...settings, touchSize });
  };

  const setTouchOffset = (touchOffset: TouchOffset) => {
    onChange({ ...settings, touchOffset });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03070e]/82 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="gb-hud-frame gb-chamfer w-full max-w-md bg-[#09121e]/96 border border-slate-400/20 shadow-[0_28px_80px_rgba(0,0,0,0.72)] gb-modal-enter max-h-[90vh] flex flex-col overflow-hidden">
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(56,189,248,0.85) 0%, rgba(56,189,248,0.2) 60%, rgba(56,189,248,0) 100%)',
          }}
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-700/55 px-6 py-4 shrink-0">
          <div>
            <div className="font-mono text-[10px] tracking-[0.22em] text-[#38bdf8] uppercase mb-0.5">
              System Config
            </div>
            <h2 className="font-display font-bold text-xl tracking-wide text-slate-100 leading-tight">
              Settings
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center border border-slate-600/35 bg-[#0e1a2b] text-slate-300 hover:text-white hover:border-[#38bdf8]/70 hover:bg-[#14253d] focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 transition-colors cursor-pointer gb-chamfer-sm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 overflow-y-auto space-y-3.5">
          {/* Audio controls */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] tracking-[0.16em] uppercase text-slate-300">
                Audio Output
              </span>
              <button
                type="button"
                onClick={() => updateAudio({ muted: !settings.audio.muted })}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 border text-[11px] font-mono uppercase tracking-wider cursor-pointer transition-colors gb-chamfer-sm focus-visible:outline-2 focus-visible:outline-[#38bdf8] focus-visible:outline-offset-2 ${
                  settings.audio.muted
                    ? 'border-[#fb7185]/60 bg-[#231019] text-[#fecdd3]'
                    : 'border-[#38bdf8]/45 bg-[#0d1c2e] text-slate-100 hover:border-[#38bdf8]'
                }`}
              >
                {settings.audio.muted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[#fb7185]" />
                    Muted
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#38bdf8]" />
                    Active
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2 bg-[#060d17] border border-slate-700/45 p-3">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Master Volume</span>
                  <span className="font-mono tabular-nums text-[#38bdf8]">{Math.round(settings.audio.master * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.master}
                  onChange={(e) => updateAudio({ master: Number(e.target.value) })}
                  className="gb-slider"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Music</span>
                  <span className="font-mono tabular-nums text-[#38bdf8]">{Math.round(settings.audio.music * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.music}
                  onChange={(e) => updateAudio({ music: Number(e.target.value) })}
                  className="gb-slider"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Sound Effects</span>
                  <span className="font-mono tabular-nums text-[#38bdf8]">{Math.round(settings.audio.sfx * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.sfx}
                  onChange={(e) => updateAudio({ sfx: Number(e.target.value) })}
                  className="gb-slider"
                />
              </label>
            </div>
          </div>

          <div className="h-px bg-slate-700/45" />

          {/* Difficulty Protocol */}
          <div>
            <div className="font-mono text-[11px] tracking-[0.16em] uppercase text-slate-300 mb-2">
              Protocol Difficulty
            </div>
            <div className="grid grid-cols-3 gap-1 bg-[#060d17] p-1 border border-slate-700/55">
              {(['normal', 'hard', 'nightmare'] as Difficulty[]).map((d) => {
                const meta = DIFFICULTY_PROFILES[d];
                const active = (settings.difficulty ?? 'normal') === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className="min-h-[38px] text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer font-semibold focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
                    style={
                      active
                        ? { backgroundColor: meta.accent, color: '#06101a' }
                        : { color: '#cbd5e1' }
                    }
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Performance Quality */}
          <div>
            <div className="font-mono text-[11px] tracking-[0.16em] uppercase text-slate-300 mb-2">
              Visual Quality
            </div>
            <div className="grid grid-cols-3 gap-1 bg-[#060d17] p-1 border border-slate-700/55">
              {(['auto', 'high', 'performance'] as QualityPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuality(preset)}
                  className={`min-h-[38px] text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
                    settings.quality === preset
                      ? 'bg-[#38bdf8] text-[#06101a] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset === 'performance' ? 'Perf' : preset}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls */}
          <div className="space-y-2.5">
            <div>
              <div className="font-mono text-[11px] tracking-[0.16em] uppercase text-slate-300 mb-1.5">
                Touch Controls
              </div>
              <div className="grid grid-cols-3 gap-1 bg-[#060d17] p-1 border border-slate-700/55">
                {(['auto', 'on', 'off'] as TouchMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTouchMode(mode)}
                    className={`min-h-[34px] text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
                      settings.touchMode === mode
                        ? 'bg-[#38bdf8] text-[#06101a] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400 mb-1.5">
                  Button Size
                </div>
                <div className="grid grid-cols-3 gap-1 bg-[#060d17] p-1 border border-slate-700/55">
                  {(['compact', 'normal', 'large'] as TouchSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTouchSize(sz)}
                      className={`min-h-[34px] text-[10px] font-mono uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
                        (settings.touchSize ?? 'normal') === sz
                          ? 'bg-[#38bdf8] text-[#06101a] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {sz === 'compact' ? 'S' : sz === 'normal' ? 'M' : 'L'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-slate-400 mb-1.5">
                  Position
                </div>
                <div className="grid grid-cols-2 gap-1 bg-[#060d17] p-1 border border-slate-700/55">
                  {(['low', 'raised'] as TouchOffset[]).map((off) => (
                    <button
                      key={off}
                      type="button"
                      onClick={() => setTouchOffset(off)}
                      className={`min-h-[34px] text-[10px] font-mono uppercase transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#38bdf8] ${
                        (settings.touchOffset ?? 'low') === off
                          ? 'bg-[#38bdf8] text-[#06101a] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {off}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Save Reset */}
          <div className="border-t border-slate-700/50 pt-4">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 min-h-[36px] text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-[#fb7185] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fb7185] focus-visible:outline-offset-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Saved Progress
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-[#231019] border border-[#fb7185]/45 px-3.5 py-2.5 gb-chamfer-sm">
                <span className="text-xs text-[#fecdd3] font-medium">Clear all progress?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[32px] px-2.5 text-xs font-mono uppercase text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                    }}
                    className="min-h-[32px] px-3 text-xs font-mono uppercase bg-[#fb7185] hover:bg-[#fda4af] text-[#1a050b] font-bold cursor-pointer gb-chamfer-sm"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

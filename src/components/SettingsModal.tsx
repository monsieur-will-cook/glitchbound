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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04080e]/78 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="w-full max-w-md bg-[#0c1623] border border-slate-400/25 p-6 sm:p-7 shadow-2xl gb-modal-enter max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/60 pb-3.5 mb-5">
          <h2 className="font-display font-bold text-xl tracking-wide text-slate-100">
            Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audio controls */}
        <div className="space-y-4 mb-6">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm tracking-wider uppercase text-slate-300">
              Audio
            </span>
            <button
              type="button"
              onClick={() => updateAudio({ muted: !settings.audio.muted })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-600/60 hover:border-[#38bdf8] text-xs font-mono text-slate-200 cursor-pointer"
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

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Master Volume</span>
              <span className="font-mono tabular-nums">{Math.round(settings.audio.master * 100)}%</span>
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
              <span className="font-mono tabular-nums">{Math.round(settings.audio.music * 100)}%</span>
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
              <span className="font-mono tabular-nums">{Math.round(settings.audio.sfx * 100)}%</span>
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

        {/* Difficulty Protocol */}
        <div className="mb-5">
          <div className="font-display text-sm tracking-wider uppercase text-slate-300 mb-2">
            Difficulty
          </div>
          <div className="grid grid-cols-3 gap-1.5 bg-[#080f18] p-1 border border-slate-700/60">
            {(['normal', 'hard', 'nightmare'] as Difficulty[]).map((d) => {
              const meta = DIFFICULTY_PROFILES[d];
              const active = (settings.difficulty ?? 'normal') === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className="py-2 text-xs font-mono uppercase transition-colors cursor-pointer font-semibold"
                  style={
                    active
                      ? { backgroundColor: meta.accent, color: '#07111c' }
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
        <div className="mb-5">
          <div className="font-display text-sm tracking-wider uppercase text-slate-300 mb-2">
            Visual Quality
          </div>
          <div className="grid grid-cols-3 gap-1.5 bg-[#080f18] p-1 border border-slate-700/60">
            {(['auto', 'high', 'performance'] as QualityPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setQuality(preset)}
                className={`py-2 text-xs font-mono uppercase transition-colors cursor-pointer ${
                  settings.quality === preset
                    ? 'bg-[#38bdf8] text-[#07111c] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {preset === 'performance' ? 'Perf' : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Touch Controls */}
        <div className="mb-6 space-y-3">
          <div>
            <div className="font-display text-sm tracking-wider uppercase text-slate-300 mb-2">
              Touch Controls
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#080f18] p-1 border border-slate-700/60">
              {(['auto', 'on', 'off'] as TouchMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTouchMode(mode)}
                  className={`py-2 text-xs font-mono uppercase transition-colors cursor-pointer ${
                    settings.touchMode === mode
                      ? 'bg-[#38bdf8] text-[#07111c] font-semibold'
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
              <div className="font-mono text-[10px] tracking-wider uppercase text-slate-400 mb-1.5">
                Button Size
              </div>
              <div className="grid grid-cols-3 gap-1 bg-[#080f18] p-1 border border-slate-700/60">
                {(['compact', 'normal', 'large'] as TouchSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTouchSize(sz)}
                    className={`py-1.5 text-[10px] font-mono uppercase transition-colors cursor-pointer ${
                      (settings.touchSize ?? 'normal') === sz
                        ? 'bg-[#38bdf8] text-[#07111c] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {sz === 'compact' ? 'S' : sz === 'normal' ? 'M' : 'L'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] tracking-wider uppercase text-slate-400 mb-1.5">
                Position
              </div>
              <div className="grid grid-cols-2 gap-1 bg-[#080f18] p-1 border border-slate-700/60">
                {(['low', 'raised'] as TouchOffset[]).map((off) => (
                  <button
                    key={off}
                    type="button"
                    onClick={() => setTouchOffset(off)}
                    className={`py-1.5 text-[10px] font-mono uppercase transition-colors cursor-pointer ${
                      (settings.touchOffset ?? 'low') === off
                        ? 'bg-[#38bdf8] text-[#07111c] font-semibold'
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
        <div className="border-t border-slate-700/60 pt-4">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-[#fb7185] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Saved Progress
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 bg-[#231019] border border-[#fb7185]/40 px-3 py-2">
              <span className="text-xs text-[#fecdd3]">Clear all progress?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1 text-xs bg-[#fb7185] text-[#1a050b] font-semibold cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

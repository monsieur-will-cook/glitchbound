import { useEffect, useMemo, useRef, useState } from 'react';
import { CreditsModal } from './components/CreditsModal';
import { EndingModal } from './components/EndingModal';
import { GameHUD } from './components/GameHUD';
import { LevelCompleteModal } from './components/LevelCompleteModal';
import { LevelSelectModal } from './components/LevelSelectModal';
import { PauseModal } from './components/PauseModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { GlitchboundEngine } from './game/engine';
import { LEVELS } from './game/levels';
import { clearSaveData, loadSaveData } from './game/save';
import type { HUDSnapshot, SaveData } from './game/types';

const MAX_FRAGMENTS = LEVELS.reduce((sum, lvl) => sum + lvl.fragments.length, 0);

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GlitchboundEngine | null>(null);

  const [hud, setHud] = useState<HUDSnapshot | null>(null);
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [overlay, setOverlay] = useState<'none' | 'levels' | 'settings' | 'credits'>('none');

  // Mount Three.js WebGL engine inside isolated empty container once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new GlitchboundEngine(
      container,
      (nextHud) => setHud(nextHud),
      (nextSave) => setSave(nextSave)
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const totalCollectedFragments = useMemo(
    () =>
      LEVELS.reduce(
        (sum, lvl) => sum + (save.levels[lvl.id]?.fragmentsCollected.length ?? 0),
        0
      ),
    [save]
  );
  const maxFragments = MAX_FRAGMENTS;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#060e1a]">
      {/* Isolated full-viewport Three.js WebGL mount container */}
      <div ref={mountRef} className="w-full h-full absolute inset-0" />

      {/* Lightweight zero-blur cinematic vignette & reality distortion overlays */}
      <div
        className={`fixed inset-0 pointer-events-none transition-opacity duration-300 ${
          hud?.dimension === 'B' ? 'gb-vignette-null' : 'gb-vignette'
        }`}
        aria-hidden="true"
      />
      {hud?.screen === 'playing' && hud?.dimension === 'B' && (
        <>
          <div
            className="fixed inset-0 pointer-events-none gb-chromatic-null gb-scanlines"
            aria-hidden="true"
          />
          <div
            className="fixed inset-x-0 top-0 pointer-events-none gb-scan-band-null"
            aria-hidden="true"
          />
        </>
      )}
      {hud?.timeFrozen && (
        <>
          <div
            className="fixed inset-0 pointer-events-none gb-chromatic-frz gb-scanlines gb-rim-pulse"
            aria-hidden="true"
          />
          <div
            className="fixed inset-x-0 top-0 pointer-events-none gb-scan-band"
            aria-hidden="true"
          />
        </>
      )}
      {hud?.rewinding && (
        <div
          className="fixed inset-0 pointer-events-none gb-chromatic-rew gb-scanlines gb-rim-pulse"
          aria-hidden="true"
        />
      )}

      {/* Title Screen */}
      {hud?.screen === 'title' && overlay === 'none' && (
        <TitleOverlay
          save={save}
          onStartGame={() => engineRef.current?.startNewGame()}
          onContinue={() => engineRef.current?.continueGame()}
          onChangeDifficulty={(difficulty) =>
            engineRef.current?.updateSettings({ ...save.settings, difficulty })
          }
          onOpenLevels={() => setOverlay('levels')}
          onOpenSettings={() => setOverlay('settings')}
          onOpenCredits={() => setOverlay('credits')}
        />
      )}

      {/* Active Gameplay HUD & Responsive Touch Controls */}
      {hud?.screen === 'playing' && (
        <GameHUD
          hud={hud}
          muted={save.settings.audio.muted}
          touchMode={save.settings.touchMode}
          touchSize={save.settings.touchSize}
          touchOffset={save.settings.touchOffset}
          onPause={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartLevel()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onDismissTerminal={() => engineRef.current?.dismissTerminal()}
          onTouchLeft={(a) => engineRef.current?.setTouchLeft(a)}
          onTouchRight={(a) => engineRef.current?.setTouchRight(a)}
          onTouchJump={(a) => engineRef.current?.setTouchJump(a)}
          onTouchRewind={(a) => engineRef.current?.setTouchRewind(a)}
          onTriggerAbility={(id) => engineRef.current?.triggerAbility(id)}
        />
      )}

      {/* Pause Modal */}
      {hud?.screen === 'paused' && overlay === 'none' && (
        <PauseModal
          levelCode={hud.levelCode}
          levelTitle={hud.levelTitle}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartLevel()}
          onOpenSettings={() => setOverlay('settings')}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Level Complete Modal */}
      {hud?.screen === 'level_complete' && hud.completeStats && (
        <LevelCompleteModal
          stats={hud.completeStats}
          onNext={() => engineRef.current?.nextLevel()}
          onReplay={() => engineRef.current?.restartLevel()}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Story Conclusion Sequence after Level 05 */}
      {hud?.screen === 'ending' && overlay === 'none' && (
        <EndingModal
          totalFragments={totalCollectedFragments}
          maxFragments={maxFragments}
          onMainMenu={() => engineRef.current?.returnToTitle()}
          onLevelSelect={() => {
            engineRef.current?.returnToTitle();
            setOverlay('levels');
          }}
        />
      )}

      {/* Shared Modals */}
      {overlay === 'levels' && (
        <LevelSelectModal
          save={save}
          onSelectLevel={(id) => {
            setOverlay('none');
            engineRef.current?.startLevel(id, false);
          }}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onChange={(nextSettings) => engineRef.current?.updateSettings(nextSettings)}
          onResetProgress={() => {
            const fresh = clearSaveData();
            engineRef.current?.replaceSave(fresh);
          }}
          onClose={() => setOverlay('none')}
        />
      )}

      {overlay === 'credits' && <CreditsModal onClose={() => setOverlay('none')} />}
    </main>
  );
}

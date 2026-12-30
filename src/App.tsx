import { useCallback, useEffect, useRef, useState } from 'react';
import { GarageModal } from './components/GarageModal';
import { PauseModal } from './components/PauseModal';
import { PlayingHud } from './components/PlayingHud';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/GameEngine';
import { loadProfile, saveProfile } from './game/storage';
import {
  AudioSettings,
  GameScreen,
  HudSnapshot,
  PLOW_SKINS,
  PersistedProfile,
  PlayMode,
  TimePreset,
  UPGRADE_DEFS,
  UpgradeKey,
  getUpgradeCost,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  coins: 120,
  p1Score: 0,
  p2Score: 0,
  combo: 1,
  comboProgress: 0,
  roadClearedPct: 0,
  weather: 'flurry',
  weatherLabel: 'Gentle Flurries',
  timeOfDay: 0.22,
  timeLabel: 'Winter Day',
  shiftNumber: 1,
  p1Boost: 1,
  p2Boost: 1,
  zones: [],
  nearFireplace: false,
  recentBanner: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [profile, setProfile] = useState<PersistedProfile>(() => loadProfile());
  const profileRef = useRef<PersistedProfile>(profile);

  const [screen, setScreen] = useState<GameScreen>('title');
  const [returnScreenAfterGarage, setReturnScreenAfterGarage] = useState<GameScreen>('title');
  const [playMode, setPlayMode] = useState<PlayMode>('solo');
  const [timePreset, setTimePreset] = useState<TimePreset>('auto');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    coins: profile.coins,
  }));

  // Keep profileRef and localStorage synced
  const updateProfile = useCallback((updater: (prev: PersistedProfile) => PersistedProfile) => {
    setProfile((prev) => {
      const next = updater(prev);
      profileRef.current = next;
      saveProfile(next);
      engineRef.current?.applyProfile(next);
      return next;
    });
  }, []);

  // Mount Three.js GameEngine once in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, profileRef.current, {
      onHudUpdate: (snapshot) => {
        setHud({
          ...snapshot,
          coins: profileRef.current.coins,
        });
        if (snapshot.score > profileRef.current.bestScore) {
          updateProfile((prev) => ({
            ...prev,
            bestScore: Math.max(prev.bestScore, snapshot.score),
          }));
        }
      },
      onShiftCoinsEarned: (deltaCoins, totalSnowPoints) => {
        updateProfile((prev) => ({
          ...prev,
          coins: prev.coins + deltaCoins,
          totalSnowCleared: prev.totalSnowCleared + totalSnowPoints,
        }));
      },
      onPauseRequested: () => {
        engine.setPlaying(false);
        setScreen('paused');
      },
    });

    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [updateProfile]);

  // Keyboard shortcuts for Title Screen (Enter/Space to start) & Dock Toggle (H)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.startGame(playMode, true);
        setScreen('playing');
      } else if (screen === 'playing' && e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      } else if (screen === 'paused' && e.code === 'Escape') {
        engineRef.current?.setPlaying(true);
        setScreen('playing');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, playMode]);

  const handleStart = () => {
    engineRef.current?.audio.unlockAndStart();
    engineRef.current?.audio.playUiClick(true);
    engineRef.current?.startGame(playMode, true);
    setScreen('playing');
  };

  const handleOpenGarage = (from: GameScreen) => {
    engineRef.current?.audio.unlockAndStart();
    engineRef.current?.audio.playUiClick(true);
    engineRef.current?.setPlaying(false);
    setReturnScreenAfterGarage(from);
    setScreen('garage');
  };

  const handleCloseGarage = () => {
    engineRef.current?.audio.playUiClick(false);
    setScreen(returnScreenAfterGarage);
    if (returnScreenAfterGarage === 'playing') {
      engineRef.current?.setPlaying(true);
    }
  };

  const handleBuyUpgrade = (key: UpgradeKey) => {
    const def = UPGRADE_DEFS.find((d) => d.key === key);
    if (!def) return;
    const currentLevel = profileRef.current.upgrades[key];
    if (currentLevel >= def.maxLevel) return;
    const cost = getUpgradeCost(def, currentLevel);
    if (profileRef.current.coins < cost) return;

    engineRef.current?.audio.playZoneCleared();
    updateProfile((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      upgrades: {
        ...prev.upgrades,
        [key]: prev.upgrades[key] + 1,
      },
    }));
  };

  const handleUnlockSkin = (skinId: string) => {
    const skin = PLOW_SKINS.find((s) => s.id === skinId);
    if (!skin) return;
    if (profileRef.current.unlockedSkins.includes(skinId)) return;
    if (profileRef.current.coins < skin.cost) return;

    engineRef.current?.audio.playZoneCleared();
    updateProfile((prev) => ({
      ...prev,
      coins: prev.coins - skin.cost,
      unlockedSkins: [...prev.unlockedSkins, skinId],
      p1SkinId: skinId,
    }));
  };

  const handleEquipSkin = (player: 1 | 2, skinId: string) => {
    if (!profileRef.current.unlockedSkins.includes(skinId)) return;
    engineRef.current?.audio.playUiClick(true);
    updateProfile((prev) => ({
      ...prev,
      p1SkinId: player === 1 ? skinId : prev.p1SkinId,
      p2SkinId: player === 2 ? skinId : prev.p2SkinId,
    }));
  };

  const handleUpdateAudio = (audio: AudioSettings) => {
    updateProfile((prev) => ({ ...prev, audio }));
  };

  const handleToggleMute = () => {
    engineRef.current?.audio.unlockAndStart();
    updateProfile((prev) => ({
      ...prev,
      audio: { ...prev.audio, muted: !prev.audio.muted },
    }));
  };

  const handleSelectTimePreset = (preset: TimePreset) => {
    engineRef.current?.audio.playUiClick(true);
    setTimePreset(preset);
    engineRef.current?.setTimePreset(preset);
  };

  const handleToggleCoop = () => {
    const next: PlayMode = playMode === 'solo' ? 'coop' : 'solo';
    engineRef.current?.audio.playUiClick(true);
    setPlayMode(next);
    engineRef.current?.setPlayMode(next);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1726]">
      {/* Isolated WebGL Canvas Mount — React state updates never re-create the canvas */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {screen === 'title' && (
        <TitleScreen
          playMode={playMode}
          bestScore={profile.bestScore}
          coins={profile.coins}
          muted={profile.audio.muted}
          onSelectMode={(mode) => {
            engineRef.current?.audio.unlockAndStart();
            engineRef.current?.audio.playUiClick(true);
            setPlayMode(mode);
          }}
          onStart={handleStart}
          onOpenGarage={() => handleOpenGarage('title')}
          onToggleMute={handleToggleMute}
        />
      )}

      {screen === 'playing' && (
        <PlayingHud
          hud={{ ...hud, coins: profile.coins }}
          playMode={playMode}
          timePreset={timePreset}
          dockCollapsed={dockCollapsed}
          muted={profile.audio.muted}
          onToggleDock={() => setDockCollapsed((prev) => !prev)}
          onOpenGarage={() => handleOpenGarage('playing')}
          onTogglePause={() => {
            engineRef.current?.setPlaying(false);
            setScreen('paused');
          }}
          onToggleMute={handleToggleMute}
          onSelectTimePreset={handleSelectTimePreset}
          onToggleCoop={handleToggleCoop}
          onNextShift={() => engineRef.current?.triggerNextShift()}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          hud={{ ...hud, coins: profile.coins }}
          playMode={playMode}
          onResume={() => {
            engineRef.current?.audio.playUiClick(true);
            engineRef.current?.setPlaying(true);
            setScreen('playing');
          }}
          onRestartShift={() => {
            engineRef.current?.audio.playUiClick(true);
            engineRef.current?.startGame(playMode, true);
            setScreen('playing');
          }}
          onOpenGarage={() => handleOpenGarage('paused')}
          onReturnTitle={() => {
            engineRef.current?.audio.playUiClick(false);
            engineRef.current?.setPlaying(false);
            setScreen('title');
          }}
        />
      )}

      {screen === 'garage' && (
        <GarageModal
          profile={profile}
          playMode={playMode}
          onClose={handleCloseGarage}
          onBuyUpgrade={handleBuyUpgrade}
          onUnlockSkin={handleUnlockSkin}
          onEquipSkin={handleEquipSkin}
          onUpdateAudio={handleUpdateAudio}
        />
      )}
    </div>
  );
}

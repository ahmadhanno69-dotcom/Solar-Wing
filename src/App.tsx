import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AchievementToastBanner, AchievementsOverlay } from './components/AchievementsOverlay';
import { BackgroundMusicDock } from './components/BackgroundMusicDock';
import { ControlsModal } from './components/ControlsModal';
import { DailyMissionsModal, MissionToastBanner } from './components/DailyMissionsModal';
import { GameModals } from './components/GameModals';
import { HudOverlay } from './components/HudOverlay';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { MusicModal } from './components/MusicModal';
import { OfflineIndicator } from './components/PWAControls';
import { SkinsModal } from './components/SkinsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControlsOverlay } from './components/TouchControlsOverlay';
import { ACHIEVEMENT_CATALOG, getWholeGameCompletion } from './game/achievements';
import {
  detectTouchCapableDevice,
  type KeyBindings,
  type TouchControlsMode,
} from './game/controls';
import { SolarWingEngine } from './game/engine';
import type { BackdropPreference } from './game/cosmicEnvironments';
import { getTodayDateKey, sanitizeDailyMissionState } from './game/missions';
import type { AudioPrefs } from './game/musicCatalog';
import { TARGET_VICTORY_WAVE, createInitialUpgrades, getSpendablePoints } from './game/rules';
import type {
  AchievementDef,
  ConnectionStatus,
  DailyMissionDef,
  Difficulty,
  HudSnapshot,
  LevelId,
  RoomInviteNotification,
  RoomLobbyState,
  RunSummary,
  SkinId,
  UpgradeId,
} from './game/types';
import { multiplayerClient } from './services/multiplayerClient';
import { progressService } from './services/progressService';
import { spotifyService } from './services/spotifyService';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: null,
  mode: 'solo',
  roomCode: null,
  localAlive: true,
  waitingForSquadUpgrade: false,
  squadPilots: [],
  hp: 5,
  maxHp: 5,
  ghostHp: 5,
  score: 0,
  bestScore: 0,
  combo: 1,
  comboTimerRatio: 0,
  wave: 1,
  levelId: 1,
  levelName: 'Sky Bastion',
  targetVictoryWave: TARGET_VICTORY_WAVE,
  enemiesRemaining: 0,
  dashReadyRatio: 1,
  novaCharge: 40,
  bossName: null,
  bossHpRatio: 0,
  bossHpText: null,
  upgradeChoices: [],
  activeUpgrades: createInitialUpgrades(),
  isMuted: false,
  autoFire: false,
  wingmanCount: 0,
  difficulty: 'standard',
  dynamicTier: 0,
  dynamicStreakSeconds: 0,
  dynamicHpBonusPct: 0,
  dynamicAggressionBonusPct: 0,
  equippedSkin: 'solar_default',
  challengeId: null,
  closeCalls: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SolarWingEngine | null>(null);
  const dashBarRef = useRef<HTMLDivElement | null>(null);
  const novaBarRef = useRef<HTMLDivElement | null>(null);

  const initialPrefs = progressService.getPrefs();
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [difficulty, setDifficulty] = useState<Difficulty>(initialPrefs.difficulty);
  const [levelId, setLevelId] = useState<LevelId>(initialPrefs.levelId);
  const [backdropPref, setBackdropPref] = useState<BackdropPreference>(initialPrefs.backdrop);
  const [keybindings, setKeybindings] = useState<KeyBindings>(initialPrefs.keybindings);
  const [touchMode, setTouchMode] = useState<TouchControlsMode>(initialPrefs.touchMode);
  const [hideJoystick, setHideJoystick] = useState<boolean>(initialPrefs.hideJoystick);
  const [audioPrefs, setAudioPrefs] = useState<AudioPrefs>(initialPrefs.audio);
  const [spotifyState, setSpotifyState] = useState(() => spotifyService.getState());
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => detectTouchCapableDevice());
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [challengeActive, setChallengeActive] = useState(false);

  const [progress, setProgress] = useState(() => progressService.getProgress());
  const [currentUser, setCurrentUser] = useState(() => progressService.getUser());
  const [promptDismissed, setPromptDismissed] = useState(() => progressService.isPromptDismissed());
  const [showAchievements, setShowAchievements] = useState(false);
  const [showControlsModal, setShowControlsModal] = useState(false);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [showSkinsModal, setShowSkinsModal] = useState(false);
  const [showMissionsModal, setShowMissionsModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showMultiplayerModal, setShowMultiplayerModal] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [coopLobby, setCoopLobby] = useState<RoomLobbyState | null>(null);
  const [coopPilotId, setCoopPilotId] = useState<string | null>(null);
  const [coopError, setCoopError] = useState<string | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<RoomInviteNotification | null>(null);
  const [inviteRoomCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase() || '';
  });

  const [recentToast, setRecentToast] = useState<AchievementDef | null>(null);
  const [recentMissionToast, setRecentMissionToast] = useState<DailyMissionDef | null>(null);
  const pausedByAchievementsRef = useRef(false);
  const pausedByMusicRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const missionToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onFirstTouch = () => setIsTouchDevice(true);
    const onPointerTouch = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setIsTouchDevice(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });
    window.addEventListener('pointerdown', onPointerTouch, { passive: true });
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('pointerdown', onPointerTouch);
    };
  }, []);

  useEffect(() => {
    if (inviteRoomCode && isOnline) {
      setShowMultiplayerModal(true);
    }
  }, [inviteRoomCode, isOnline]);

  useEffect(() => {
    const unsubProgress = progressService.subscribe(() => {
      const next = progressService.getProgress();
      setProgress(next);
      setCurrentUser(progressService.getUser());
      setPromptDismissed(progressService.isPromptDismissed());
      engineRef.current?.setBestScore(next.stats.bestScore);
      engineRef.current?.setEquippedSkin(next.equippedSkin || 'solar_default');
    });

    const unsubUnlock = progressService.onUnlock((def) => {
      setRecentToast(def);
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setRecentToast(null);
      }, 3200);
    });

    const unsubMission = progressService.onMissionComplete((def) => {
      setRecentMissionToast(def);
      if (missionToastTimerRef.current) {
        window.clearTimeout(missionToastTimerRef.current);
      }
      missionToastTimerRef.current = window.setTimeout(() => {
        setRecentMissionToast(null);
      }, 3600);
    });

    return () => {
      unsubProgress();
      unsubUnlock();
      unsubMission();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (missionToastTimerRef.current) {
        window.clearTimeout(missionToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncExternalAudio = () => {
      setSpotifyState(spotifyService.getState());
      engineRef.current?.setExternalMusicPlaying(spotifyService.isExternalAudioPlaying());
    };
    const unsubSpotify = spotifyService.subscribe(syncExternalAudio);
    syncExternalAudio();
    return () => unsubSpotify();
  }, []);

  useEffect(() => {
    spotifyService.setVolume(audioPrefs.musicVolume, hud.isMuted || !audioPrefs.musicEnabled);
    engineRef.current?.setExternalMusicPlaying(spotifyService.isExternalAudioPlaying());
  }, [audioPrefs.musicVolume, audioPrefs.musicEnabled, hud.isMuted]);

  const handleToggleMusicModal = useCallback((forceOpen?: boolean) => {
    setShowMusicModal((prev) => {
      const next = typeof forceOpen === 'boolean' ? forceOpen : !prev;
      const eng = engineRef.current;
      if (next && eng) {
        if (document.body.dataset.state === 'playing' && !document.body.dataset.substate) {
          pausedByMusicRef.current = true;
          eng.pauseGame();
        }
      } else if (!next && eng && pausedByMusicRef.current) {
        pausedByMusicRef.current = false;
        eng.resumeGame();
      }
      return next;
    });
  }, []);

  const handleToggleAchievements = useCallback(() => {
    setShowAchievements((prev) => {
      const next = !prev;
      const eng = engineRef.current;
      if (next && eng) {
        if (document.body.dataset.state === 'playing' && !document.body.dataset.substate) {
          pausedByAchievementsRef.current = true;
          eng.pauseGame();
        }
      } else if (!next && eng && pausedByAchievementsRef.current) {
        pausedByAchievementsRef.current = false;
        eng.resumeGame();
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (isOnline) {
      multiplayerClient.setPresenceAuth(progressService.getAuthToken());
    }
  }, [currentUser, isOnline]);

  useEffect(() => {
    multiplayerClient.setHandlers({
      onStatusChange: (status) => {
        setConnStatus(status);
      },
      onLobbyChange: (lobby, pilotId) => {
        setCoopLobby(lobby);
        setCoopPilotId(pilotId);
        if (lobby?.players) {
          for (const pl of lobby.players) {
            if (pl.id !== pilotId) {
              progressService.recordRecentWingmate(pl.name);
            }
          }
        }
        if (lobby && lobby.phase === 'lobby' && document.body.dataset.state !== 'title') {
          setRunSummary(null);
          engineRef.current?.returnToTitle();
          setShowMultiplayerModal(true);
        }
      },
      onGameStarted: (lobby, snapshot) => {
        const pid = multiplayerClient.getPilotId();
        if (!pid) return;
        setChallengeActive(false);
        setCoopLobby(lobby);
        setCoopPilotId(pid);
        setRunSummary(null);
        setShowMultiplayerModal(false);
        engineRef.current?.startMultiplayerMatch(pid, lobby.code, lobby.difficulty, lobby.levelId, snapshot);
      },
      onSnapshot: (snapshot) => {
        engineRef.current?.applyMultiplayerSnapshot(snapshot);
      },
      onUpgradePrompt: (wave, choices, upgrades) => {
        engineRef.current?.showMultiplayerUpgrade(wave, choices, upgrades);
      },
      onGameResumed: (lobby, snapshot) => {
        const pid = multiplayerClient.getPilotId();
        setCoopLobby(lobby);
        if (pid) setCoopPilotId(pid);
        setShowMultiplayerModal(false);
        if (document.body.dataset.state === 'title' && pid) {
          engineRef.current?.startMultiplayerMatch(pid, lobby.code, lobby.difficulty, lobby.levelId, snapshot);
        } else {
          engineRef.current?.resumeMultiplayerMatch(snapshot);
        }
      },
      onGameOver: (lobby, snapshot, summary) => {
        setCoopLobby(lobby);
        engineRef.current?.applyMultiplayerSnapshot(snapshot);
        engineRef.current?.finishMultiplayerMatch(summary);
      },
      onFriendInvite: (invite) => {
        setIncomingInvite(invite);
      },
      onInviteResult: (result) => {
        setInviteFeedback(
          result.ok
            ? `Squadron invite sent to ${result.targetUsername}!`
            : result.error || `Could not invite ${result.targetUsername}.`
        );
      },
      onError: (err) => {
        setCoopError(err);
      },
    });

    return () => {
      multiplayerClient.setHandlers(null);
      multiplayerClient.disconnect();
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SolarWingEngine(container, {
      onHudChange: (snapshot) => {
        setHud(snapshot);
      },
      onRunEnd: (summary) => {
        setRunSummary(summary);
        progressService.recordRunEnd(summary);
      },
      onEnemyDefeated: (isBoss, combo, score) => {
        progressService.recordEnemyKill(isBoss, combo, score);
      },
      onShotReflected: (score) => {
        progressService.recordShotReflected(score);
      },
      onCloseCall: (_bonus, score) => {
        progressService.recordCloseCall(score);
      },
      onPointsEarned: (delta, syncNow) => {
        progressService.recordPoints(delta, syncNow);
      },
      onWaveCleared: (wave, perfect, score) => {
        progressService.recordWaveCleared(wave, perfect, score);
      },
      onToggleAchievements: handleToggleAchievements,
      onSendInput: (input) => {
        multiplayerClient.sendInput(input);
      },
      onSelectCoopUpgrade: (id) => {
        multiplayerClient.sendUpgradeChoice(id);
      },
    });

    const savedPrefs = progressService.getPrefs();
    const initialProgress = progressService.getProgress();
    engine.setDifficulty(savedPrefs.difficulty);
    engine.setLevel(savedPrefs.levelId);
    engine.setBackdropPreference(savedPrefs.backdrop, true);
    engine.setKeybindings(savedPrefs.keybindings);
    engine.setAudioPrefs(savedPrefs.audio);
    engine.setExternalMusicPlaying(spotifyService.isExternalAudioPlaying());
    engine.setBestScore(initialProgress.stats.bestScore);
    engine.setEquippedSkin(initialProgress.equippedSkin || 'solar_default');
    engineRef.current = engine;
    engine.attachBarRefs(dashBarRef.current, novaBarRef.current);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewRun(savedPrefs.difficulty, savedPrefs.levelId);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [handleToggleAchievements]);

  useEffect(() => {
    engineRef.current?.attachBarRefs(dashBarRef.current, novaBarRef.current);
  }, [hud.phase]);

  useEffect(() => {
    const anyModal =
      showAchievements ||
      showControlsModal ||
      showMusicModal ||
      showSkinsModal ||
      showMissionsModal ||
      showLeaderboardModal ||
      showAccountModal ||
      showMultiplayerModal;
    engineRef.current?.setModalOpen(anyModal);
  }, [
    showAchievements,
    showControlsModal,
    showMusicModal,
    showSkinsModal,
    showMissionsModal,
    showLeaderboardModal,
    showAccountModal,
    showMultiplayerModal,
  ]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (showMusicModal) {
          handleToggleMusicModal(false);
        } else if (showControlsModal) {
          setShowControlsModal(false);
        } else if (showAchievements) {
          handleToggleAchievements();
        } else if (showMissionsModal) {
          setShowMissionsModal(false);
        } else if (showLeaderboardModal) {
          setShowLeaderboardModal(false);
        } else if (showSkinsModal) {
          setShowSkinsModal(false);
        } else if (showAccountModal) {
          setShowAccountModal(false);
        } else if (showMultiplayerModal && !coopLobby) {
          setShowMultiplayerModal(false);
        }
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [
    showMusicModal,
    showControlsModal,
    showAchievements,
    showMissionsModal,
    showLeaderboardModal,
    showSkinsModal,
    showAccountModal,
    showMultiplayerModal,
    coopLobby,
    handleToggleAchievements,
    handleToggleMusicModal,
  ]);

  const handleUpdateKeybindings = useCallback((next: KeyBindings) => {
    const saved = progressService.setKeybindingsPref(next);
    setKeybindings(saved);
    engineRef.current?.setKeybindings(saved);
  }, []);

  const handleResetKeybindings = useCallback(() => {
    const saved = progressService.resetKeybindingsPref();
    setKeybindings(saved);
    engineRef.current?.setKeybindings(saved);
  }, []);

  const handleUpdateTouchMode = useCallback((mode: TouchControlsMode) => {
    const saved = progressService.setTouchModePref(mode);
    setTouchMode(saved);
  }, []);

  const handleUpdateHideJoystick = useCallback(
    (hide: boolean) => {
      if (!isTouchDevice) return;
      const saved = progressService.setHideJoystickPref(hide);
      setHideJoystick(saved);
    },
    [isTouchDevice]
  );

  const handleUpdateAudioPrefs = useCallback((next: AudioPrefs) => {
    const saved = progressService.setAudioPrefs(next);
    setAudioPrefs(saved);
    engineRef.current?.setAudioPrefs(saved);
    spotifyService.setVolume(saved.musicVolume, hud.isMuted || !saved.musicEnabled);
  }, [hud.isMuted]);

  const handlePreviewSfx = useCallback(
    (kind: 'shot' | 'dash' | 'reflect' | 'nova' | 'boss' | 'upgrade') => {
      engineRef.current?.previewSfx(kind);
    },
    []
  );

  const handleTouchMove = useCallback((ix: number, iy: number) => {
    engineRef.current?.setTouchMovement(ix, iy);
  }, []);

  const handleTouchShootChange = useCallback((firing: boolean) => {
    engineRef.current?.setTouchFiring(firing);
  }, []);

  const handleTouchDash = useCallback(() => {
    engineRef.current?.triggerTouchDash();
  }, []);

  const handleTouchNova = useCallback(() => {
    engineRef.current?.triggerTouchNova();
  }, []);

  const handleSelectDifficulty = useCallback((diff: Difficulty) => {
    setDifficulty(diff);
    progressService.setDifficultyPref(diff);
    engineRef.current?.setDifficulty(diff);
  }, []);

  const handleSelectLevel = useCallback((lvl: LevelId) => {
    setLevelId(lvl);
    progressService.setLevelPref(lvl);
    engineRef.current?.setLevel(lvl);
  }, []);

  const handleSelectBackdrop = useCallback((pref: BackdropPreference) => {
    setBackdropPref(pref);
    progressService.setBackdropPref(pref);
    engineRef.current?.setBackdropPreference(pref, false);
  }, []);

  const handleStart = useCallback(() => {
    setChallengeActive(false);
    setRunSummary(null);
    multiplayerClient.leaveRoom();
    engineRef.current?.startNewRun(difficulty, levelId, { challenge: false });
  }, [difficulty, levelId]);

  const handleStartChallenge = useCallback(() => {
    setChallengeActive(true);
    setRunSummary(null);
    multiplayerClient.leaveRoom();
    engineRef.current?.startNewRun('overdrive', levelId, { challenge: true });
  }, [levelId]);

  const handleToggleAutoFire = useCallback(() => {
    engineRef.current?.toggleAutoFire();
  }, []);

  const handleToggleMute = useCallback(() => {
    const muted = engineRef.current?.toggleMute() ?? false;
    spotifyService.setVolume(audioPrefs.musicVolume, muted || !audioPrefs.musicEnabled);
  }, [audioPrefs.musicVolume, audioPrefs.musicEnabled]);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleRestart = useCallback(() => {
    setRunSummary(null);
    engineRef.current?.startNewRun(challengeActive ? 'overdrive' : difficulty, levelId, {
      challenge: challengeActive,
    });
  }, [challengeActive, difficulty, levelId]);

  const handleAdvanceLevel = useCallback(() => {
    setRunSummary(null);
    const nextLvl = Math.min(3, levelId + 1) as LevelId;
    setLevelId(nextLvl);
    progressService.setLevelPref(nextLvl);
    engineRef.current?.advanceToNextLevel();
  }, [levelId]);

  const handleTitle = useCallback(() => {
    setChallengeActive(false);
    setRunSummary(null);
    if (hud.mode === 'coop' || coopLobby) {
      multiplayerClient.leaveRoom();
    }
    engineRef.current?.returnToTitle();
    engineRef.current?.setDifficulty(difficulty);
  }, [hud.mode, coopLobby, difficulty]);

  const handleReturnToLobby = useCallback(() => {
    multiplayerClient.returnToLobby();
  }, []);

  const handleSelectUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.selectUpgrade(id);
  }, []);

  const handleContinueEndless = useCallback(() => {
    setRunSummary(null);
    engineRef.current?.continueEndless();
  }, []);

  const handleBuySkin = useCallback((skinId: SkinId) => {
    const res = progressService.buySkin(skinId);
    if (res.ok) {
      engineRef.current?.setEquippedSkin(skinId);
      multiplayerClient.updateSkin(skinId);
    }
    return res;
  }, []);

  const handleEquipSkin = useCallback((skinId: SkinId) => {
    if (progressService.equipSkin(skinId)) {
      engineRef.current?.setEquippedSkin(skinId);
      multiplayerClient.updateSkin(skinId);
    }
  }, []);

  const unlockedCount = ACHIEVEMENT_CATALOG.filter((a) => Boolean(progress.unlocked[a.id])).length;
  const wholeGameProgress = getWholeGameCompletion(progress);
  const missionState = sanitizeDailyMissionState(progress.dailyMissions, getTodayDateKey());
  const dailyMissionDone = missionState.missions.filter((m) => m.completed).length;
  const dailyMissionTotal = missionState.missions.length;
  const spendablePoints = getSpendablePoints(progress);
  const equippedSkin = progress.equippedSkin || 'solar_default';
  const effectiveBestScore = Math.max(hud.bestScore, progress.stats.bestScore);
  const isCoopHost = Boolean(coopLobby && coopPilotId && coopLobby.hostId === coopPilotId);
  const showTouchControls =
    hud.phase === 'playing' &&
    !showAchievements &&
    !showControlsModal &&
    !showMusicModal &&
    !showSkinsModal &&
    !showMissionsModal &&
    !showLeaderboardModal &&
    !showAccountModal &&
    !showMultiplayerModal &&
    (touchMode === 'always' || (touchMode === 'auto' && isTouchDevice));
  // Hidden joystick still allows touch steering on phone/tablet only — never on laptop/desktop
  const effectiveHideJoystick = isTouchDevice && hideJoystick;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b111e]">
      {/* Isolated 60-120fps Canvas Container */}
      <div
        ref={mountRef}
        className={`w-full h-full ${hud.phase === 'playing' ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {hud.phase === 'title' && (
        <TitleOverlay
          difficulty={difficulty}
          levelId={levelId}
          backdropPref={backdropPref}
          clearedLevels={progress.stats.clearedLevels}
          challengeAttempts={progress.stats.stockNightmareAttempts || 0}
          challengeVictories={progress.stats.stockNightmareVictories || 0}
          challengeBestScore={progress.stats.stockNightmareBestScore || 0}
          challengeClearedLevels={progress.stats.stockNightmareClearedLevels || []}
          bestScore={effectiveBestScore}
          spendablePoints={spendablePoints}
          equippedSkin={equippedSkin}
          unlockedCount={unlockedCount}
          wholeGameProgress={wholeGameProgress}
          dailyMissionDone={dailyMissionDone}
          dailyMissionTotal={dailyMissionTotal}
          matchHistory={progress.matchHistory}
          currentUser={currentUser}
          promptDismissed={promptDismissed}
          isOnline={isOnline}
          keybindings={keybindings}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectLevel={handleSelectLevel}
          onSelectBackdrop={handleSelectBackdrop}
          onStart={handleStart}
          onStartChallenge={handleStartChallenge}
          onOpenMultiplayer={() => {
            setCoopError(null);
            setShowMultiplayerModal(true);
          }}
          onOpenSkins={() => setShowSkinsModal(true)}
          onOpenMissions={() => setShowMissionsModal(true)}
          onOpenLeaderboard={() => setShowLeaderboardModal(true)}
          onOpenAchievements={() => setShowAchievements(true)}
          onOpenControls={() => setShowControlsModal(true)}
          onOpenMusic={() => handleToggleMusicModal(true)}
          onOpenAccount={() => setShowAccountModal(true)}
          onDismissPrompt={() => progressService.dismissPrompt()}
        />
      )}

      {hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          keybindings={keybindings}
          unlockedCount={unlockedCount}
          touchControlsVisible={showTouchControls}
          dashBarRef={dashBarRef}
          novaBarRef={novaBarRef}
          onOpenAchievements={handleToggleAchievements}
          onOpenMusic={() => handleToggleMusicModal(true)}
          onToggleAutoFire={handleToggleAutoFire}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleRestart}
        />
      )}

      {showTouchControls && (
        <TouchControlsOverlay
          autoFire={hud.autoFire}
          dashReadyRatio={hud.dashReadyRatio}
          novaCharge={hud.novaCharge}
          hideJoystick={effectiveHideJoystick}
          onMove={handleTouchMove}
          onShootChange={handleTouchShootChange}
          onToggleAutoFire={handleToggleAutoFire}
          onDash={handleTouchDash}
          onNova={handleTouchNova}
        />
      )}

      <GameModals
        phase={hud.phase}
        mode={hud.mode}
        challengeId={hud.challengeId}
        waitingForSquadUpgrade={hud.waitingForSquadUpgrade}
        isCoopHost={isCoopHost}
        score={hud.score}
        wave={hud.wave}
        upgradeChoices={hud.upgradeChoices}
        activeUpgrades={hud.activeUpgrades}
        summary={
          runSummary
            ? { ...runSummary, bestScore: Math.max(runSummary.bestScore, progress.stats.bestScore) }
            : null
        }
        showSyncPrompt={!currentUser && !promptDismissed}
        onResume={handleResume}
        onRestart={handleRestart}
        onAdvanceLevel={handleAdvanceLevel}
        onReturnToLobby={handleReturnToLobby}
        onTitle={handleTitle}
        onSelectUpgrade={handleSelectUpgrade}
        onContinueEndless={handleContinueEndless}
        onOpenControls={() => setShowControlsModal(true)}
        onOpenAchievements={handleToggleAchievements}
        onOpenAccount={() => setShowAccountModal(true)}
      />

      {showMultiplayerModal && (
        <MultiplayerModal
          isOnline={isOnline}
          connectionStatus={connStatus}
          lobby={coopLobby}
          localPilotId={coopPilotId}
          currentUser={currentUser}
          defaultCallsign={currentUser?.username || progressService.getLastUsername() || 'Solar Pilot'}
          initialRoomCode={inviteRoomCode}
          difficulty={difficulty}
          levelId={levelId}
          error={coopError}
          inviteFeedback={inviteFeedback}
          onClearError={() => {
            setCoopError(null);
            setInviteFeedback(null);
          }}
          onFetchRooms={() => multiplayerClient.fetchOpenRooms()}
          onCreateRoom={(callsign, diff, lvl, isPrivate) =>
            multiplayerClient.createRoom(callsign, diff, lvl, equippedSkin, isPrivate)
          }
          onJoinRoom={(code, callsign) => multiplayerClient.joinRoom(code, callsign, equippedSkin)}
          onLeaveRoom={() => multiplayerClient.leaveRoom()}
          onToggleReady={(ready) => multiplayerClient.toggleReady(ready)}
          onUpdateSettings={(diff, lvl, isPrivate) => multiplayerClient.updateSettings(diff, lvl, isPrivate)}
          onSendRoomChat={(text) => multiplayerClient.sendRoomChat(text)}
          onInviteFriend={(username) => multiplayerClient.sendFriendInvite(username)}
          onOpenAccount={() => {
            setShowMultiplayerModal(false);
            setShowAccountModal(true);
          }}
          onStartMatch={() => multiplayerClient.startMatch()}
          onClose={() => setShowMultiplayerModal(false)}
        />
      )}

      {showSkinsModal && (
        <SkinsModal
          progress={progress}
          onBuySkin={handleBuySkin}
          onEquipSkin={handleEquipSkin}
          onClose={() => setShowSkinsModal(false)}
        />
      )}

      {showAchievements && (
        <AchievementsOverlay
          progress={progress}
          pilotUsername={currentUser?.username || null}
          onClose={handleToggleAchievements}
        />
      )}

      {showMissionsModal && (
        <DailyMissionsModal
          progress={progress}
          pilotUsername={currentUser?.username || null}
          onClose={() => setShowMissionsModal(false)}
        />
      )}

      {showLeaderboardModal && (
        <LeaderboardModal
          currentUser={currentUser}
          isOnline={isOnline}
          onOpenAccount={() => setShowAccountModal(true)}
          onClose={() => setShowLeaderboardModal(false)}
        />
      )}

      {showAccountModal && (
        <AccountModal
          currentUser={currentUser}
          lastUsername={progressService.getLastUsername()}
          onLogin={(u, p) => progressService.loginPilot(u, p)}
          onRegister={(u, p) => progressService.registerPilot(u, p)}
          onLogout={() => progressService.logoutPilot()}
          onSkipLocal={() => progressService.dismissPrompt()}
          onClose={() => setShowAccountModal(false)}
        />
      )}

      {showControlsModal && (
        <ControlsModal
          keybindings={keybindings}
          touchMode={touchMode}
          hideJoystick={hideJoystick}
          isTouchDevice={isTouchDevice}
          onChange={handleUpdateKeybindings}
          onChangeTouchMode={handleUpdateTouchMode}
          onChangeHideJoystick={handleUpdateHideJoystick}
          onReset={handleResetKeybindings}
          onClose={() => setShowControlsModal(false)}
        />
      )}

      {showMusicModal && (
        <MusicModal
          audioPrefs={audioPrefs}
          isOnline={isOnline}
          isMuted={hud.isMuted}
          spotifyState={spotifyState}
          onUpdateAudioPrefs={handleUpdateAudioPrefs}
          onToggleMute={handleToggleMute}
          onPreviewSfx={handlePreviewSfx}
          onClose={() => handleToggleMusicModal(false)}
        />
      )}

      {incomingInvite && (
        <div
          data-testid="friend-invite-banner"
          className="fixed top-4 right-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-lg bg-[#0f172a] border border-sky-400/60 p-3.5 shadow-2xl space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                Squadron Invite
              </div>
              <div className="text-xs font-bold text-white mt-0.5">
                {incomingInvite.fromUsername} invited you to Room{' '}
                <span className="font-mono-tabular text-amber-300">{incomingInvite.roomCode}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                Sector 0{incomingInvite.levelId} · {incomingInvite.difficulty}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const code = incomingInvite.roomCode;
                const name = currentUser?.username || progressService.getLastUsername() || 'Solar Pilot';
                setIncomingInvite(null);
                setShowMultiplayerModal(true);
                multiplayerClient.joinRoom(code, name, equippedSkin);
              }}
              className="flex-1 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 cursor-pointer"
            >
              Join Friend
            </button>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <BackgroundMusicDock
        spotifyState={spotifyState}
        hudPhase={hud.phase}
        touchControlsVisible={showTouchControls}
        isOnline={isOnline}
        onOpenMusicModal={() => handleToggleMusicModal(true)}
      />

      <MissionToastBanner mission={recentMissionToast} />
      <AchievementToastBanner toast={recentToast} />
      <OfflineIndicator />
    </main>
  );
}

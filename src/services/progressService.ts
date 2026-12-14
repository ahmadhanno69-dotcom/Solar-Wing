import {
  MAX_MATCH_HISTORY,
  createEmptyProgress,
  evaluateAchievements,
  mergeMatchHistory,
  mergePlayerProgress,
  sanitizeMatchHistory,
  sanitizeProgress,
} from '../game/achievements';
import {
  COSMIC_ENVIRONMENTS,
  type BackdropPreference,
  type CosmicEnvironmentId,
} from '../game/cosmicEnvironments';
import {
  advanceDailyMissions,
  getTodayDateKey,
  sanitizeDailyMissionState,
  type MissionProgressEvent,
} from '../game/missions';
import { getSkinById, getSpendablePoints } from '../game/rules';
import {
  DEFAULT_KEYBINDINGS,
  sanitizeKeybindings,
  sanitizeTouchMode,
  type KeyBindings,
  type TouchControlsMode,
} from '../game/controls';
import {
  DEFAULT_AUDIO_PREFS,
  sanitizeAudioPrefs,
  type AudioPrefs,
} from '../game/musicCatalog';
import type {
  AchievementDef,
  CareerStats,
  DailyMissionDef,
  DailyMissionState,
  Difficulty,
  FriendsSnapshot,
  GlobalLeaderboardEntry,
  LevelId,
  MatchWinnerEntry,
  PlayerProgress,
  RunSummary,
  SkinId,
} from '../game/types';

const PROFILE_STORAGE_KEY = 'solar_wing_profile_v2';
const MATCH_HISTORY_STORAGE_KEY = 'solar_wing_match_history_v1';
const LEGACY_BEST_SCORE_KEY = 'solar_wing_best_score_v1';
const AUTH_DISMISSED_KEY = 'solar_wing_auth_dismissed_v1';
const LAST_USERNAME_KEY = 'solar_wing_last_user_v1';
const PREFS_STORAGE_KEY = 'solar_wing_prefs_v1';
const RECENT_FRIENDS_KEY = 'solar_wing_recent_friends_v1';

export interface AuthUser {
  id: string;
  username: string;
}

export interface PlayerPrefs {
  difficulty: Difficulty;
  levelId: LevelId;
  backdrop: BackdropPreference;
  keybindings: KeyBindings;
  touchMode: TouchControlsMode;
  hideJoystick: boolean;
  audio: AudioPrefs;
}

const VALID_DIFFICULTIES = new Set<Difficulty>(['cadet', 'standard', 'ace', 'overdrive', 'dynamic']);
const VALID_BACKDROPS = new Set<CosmicEnvironmentId>(COSMIC_ENVIRONMENTS.map((e) => e.id));

class ProgressService {
  private progress: PlayerProgress;
  private prefs: PlayerPrefs;
  private authToken: string | null = null; // Held strictly in memory (restored from HttpOnly cookie on reload)
  private currentUser: AuthUser | null = null;
  private lastUsername: string | null = null;
  private promptDismissed = false;
  private pendingSync = false;
  private syncing = false;
  private sessionEpoch = 0;
  private restoringSession = false;
  private restoreEpoch = -1;
  private restorePromise: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private unlockListeners = new Set<(def: AchievementDef) => void>();
  private missionListeners = new Set<(def: DailyMissionDef) => void>();

  constructor() {
    this.progress = this.loadLocalProgress();
    this.prefs = this.loadPrefs();
    this.promptDismissed = this.loadBool(AUTH_DISMISSED_KEY);
    this.lastUsername = this.loadString(LAST_USERNAME_KEY);

    if (typeof window !== 'undefined') {
      this.restoringSession = true;
      void this.restoreSession();
      window.addEventListener('online', () => {
        if (!this.currentUser) {
          void this.restoreSession().then(() => {
            if (this.pendingSync && (this.authToken || this.currentUser)) {
              void this.syncWithServer();
            }
          });
        } else if (this.pendingSync && (this.authToken || this.currentUser)) {
          void this.syncWithServer();
        }
      });
    }
  }

  private loadString(key: string): string | null {
    try {
      const val = localStorage.getItem(key);
      return val && val.trim().length > 0 ? val.trim() : null;
    } catch {
      return null;
    }
  }

  private loadBool(key: string): boolean {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }

  private loadPrefs(): PlayerPrefs {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
        const difficulty: Difficulty =
          parsed.difficulty && VALID_DIFFICULTIES.has(parsed.difficulty)
            ? parsed.difficulty
            : 'standard';
        const levelId: LevelId =
          parsed.levelId === 1 || parsed.levelId === 2 || parsed.levelId === 3
            ? parsed.levelId
            : 1;
        const backdrop: BackdropPreference =
          parsed.backdrop === 'auto' ||
          (typeof parsed.backdrop === 'string' && VALID_BACKDROPS.has(parsed.backdrop as CosmicEnvironmentId))
            ? (parsed.backdrop as BackdropPreference)
            : 'auto';
        const keybindings = sanitizeKeybindings(parsed.keybindings);
        const touchMode = sanitizeTouchMode(parsed.touchMode);
        const hideJoystick = Boolean(parsed.hideJoystick);
        const audio = sanitizeAudioPrefs(parsed.audio);
        return { difficulty, levelId, backdrop, keybindings, touchMode, hideJoystick, audio };
      }
    } catch {
      // ignore storage errors
    }
    return {
      difficulty: 'standard',
      levelId: 1,
      backdrop: 'auto',
      keybindings: { ...DEFAULT_KEYBINDINGS },
      touchMode: 'auto',
      hideJoystick: false,
      audio: { ...DEFAULT_AUDIO_PREFS },
    };
  }

  private savePrefs(): void {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore
    }
  }

  private loadLocalProgress(): PlayerProgress {
    let base = createEmptyProgress();
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        base = sanitizeProgress(JSON.parse(raw));
      } else {
        const legacyBest = localStorage.getItem(LEGACY_BEST_SCORE_KEY);
        if (legacyBest) {
          base.stats.bestScore = Math.max(0, parseInt(legacyBest, 10) || 0);
          base = evaluateAchievements(base).progress;
        }
      }

      const rawHistory = localStorage.getItem(MATCH_HISTORY_STORAGE_KEY);
      if (rawHistory) {
        const parsedHistory = sanitizeMatchHistory(JSON.parse(rawHistory));
        base = {
          ...base,
          matchHistory: mergeMatchHistory(base.matchHistory, parsedHistory),
        };
      }
    } catch {
      // ignore storage failures
    }
    return base;
  }

  private saveLocalProgress(): void {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.progress));
      localStorage.setItem(
        MATCH_HISTORY_STORAGE_KEY,
        JSON.stringify(this.progress.matchHistory.slice(0, MAX_MATCH_HISTORY))
      );
      localStorage.setItem(LEGACY_BEST_SCORE_KEY, String(this.progress.stats.bestScore));
    } catch {
      // ignore storage failures
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onUnlock(listener: (def: AchievementDef) => void): () => void {
    this.unlockListeners.add(listener);
    return () => this.unlockListeners.delete(listener);
  }

  onMissionComplete(listener: (def: DailyMissionDef) => void): () => void {
    this.missionListeners.add(listener);
    return () => this.missionListeners.delete(listener);
  }

  private notify(): void {
    for (const l of this.listeners) l();
  }

  getProgress(): PlayerProgress {
    return this.progress;
  }

  getDailyMissions(): DailyMissionState {
    const today = getTodayDateKey();
    const clean = sanitizeDailyMissionState(this.progress.dailyMissions, today);
    if (this.progress.dailyMissions?.dateKey !== today) {
      this.progress = {
        ...this.progress,
        dailyMissions: clean,
      };
      this.saveLocalProgress();
    }
    return clean;
  }

  getSpendablePoints(): number {
    return getSpendablePoints(this.progress);
  }

  getEquippedSkin(): SkinId {
    return this.progress.equippedSkin || 'solar_default';
  }

  getMatchHistory(): MatchWinnerEntry[] {
    return this.progress.matchHistory;
  }

  getPrefs(): PlayerPrefs {
    return this.prefs;
  }

  setDifficultyPref(difficulty: Difficulty): void {
    this.prefs = { ...this.prefs, difficulty };
    this.savePrefs();
    this.notify();
  }

  setLevelPref(levelId: LevelId): void {
    this.prefs = { ...this.prefs, levelId };
    this.savePrefs();
    this.notify();
  }

  setBackdropPref(backdrop: BackdropPreference): void {
    this.prefs = { ...this.prefs, backdrop };
    this.savePrefs();
    this.notify();
  }

  setKeybindingsPref(keybindings: KeyBindings): KeyBindings {
    const clean = sanitizeKeybindings(keybindings);
    this.prefs = { ...this.prefs, keybindings: clean };
    this.savePrefs();
    this.notify();
    return clean;
  }

  resetKeybindingsPref(): KeyBindings {
    const clean = { ...DEFAULT_KEYBINDINGS };
    this.prefs = { ...this.prefs, keybindings: clean };
    this.savePrefs();
    this.notify();
    return clean;
  }

  setTouchModePref(mode: TouchControlsMode): TouchControlsMode {
    const clean = sanitizeTouchMode(mode);
    this.prefs = { ...this.prefs, touchMode: clean };
    this.savePrefs();
    this.notify();
    return clean;
  }

  setHideJoystickPref(hide: boolean): boolean {
    const clean = Boolean(hide);
    this.prefs = { ...this.prefs, hideJoystick: clean };
    this.savePrefs();
    this.notify();
    return clean;
  }

  setAudioPrefs(next: AudioPrefs): AudioPrefs {
    const clean = sanitizeAudioPrefs(next);
    this.prefs = { ...this.prefs, audio: clean };
    this.savePrefs();
    this.notify();
    return clean;
  }

  getUser(): AuthUser | null {
    return this.currentUser;
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  getLastUsername(): string | null {
    return this.lastUsername;
  }

  getRecentWingmates(): string[] {
    try {
      const raw = localStorage.getItem(RECENT_FRIENDS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2).slice(0, 12);
    } catch {
      return [];
    }
  }

  recordRecentWingmate(name: string): void {
    const clean = name.trim().slice(0, 24);
    if (clean.length < 2) return;
    if (this.currentUser && clean.toLowerCase() === this.currentUser.username.toLowerCase()) return;
    try {
      const prev = this.getRecentWingmates().filter((x) => x.toLowerCase() !== clean.toLowerCase());
      localStorage.setItem(RECENT_FRIENDS_KEY, JSON.stringify([clean, ...prev].slice(0, 12)));
    } catch {
      // ignore
    }
  }

  isPromptDismissed(): boolean {
    return this.promptDismissed;
  }

  dismissPrompt(): void {
    this.promptDismissed = true;
    try {
      localStorage.setItem(AUTH_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
    this.notify();
  }

  private applyStatsAndMissions(
    mutator: (stats: CareerStats, history: MatchWinnerEntry[]) => MatchWinnerEntry[] | void,
    missionEvents: MissionProgressEvent[] = [],
    syncNow = false
  ): void {
    const nextStats: CareerStats = {
      ...this.progress.stats,
      clearedLevels: [...this.progress.stats.clearedLevels],
      stockNightmareClearedLevels: [...(this.progress.stats.stockNightmareClearedLevels || [])],
    };
    const maybeHistory = mutator(nextStats, [...this.progress.matchHistory]);
    const nextHistory = Array.isArray(maybeHistory)
      ? maybeHistory.slice(0, MAX_MATCH_HISTORY)
      : this.progress.matchHistory;

    const todayKey = getTodayDateKey();
    let nextMissions = sanitizeDailyMissionState(this.progress.dailyMissions, todayKey);
    const completedMissions: DailyMissionDef[] = [];
    let missionBonus = 0;

    for (const evt of missionEvents) {
      const advanced = advanceDailyMissions(nextMissions, evt, todayKey);
      nextMissions = advanced.state;
      if (advanced.bonusPointsAwarded > 0) {
        missionBonus += advanced.bonusPointsAwarded;
      }
      if (advanced.newlyCompleted.length > 0) {
        completedMissions.push(...advanced.newlyCompleted);
      }
    }

    if (missionBonus > 0) {
      nextStats.lifetimePoints = Math.min(1_000_000_000, (nextStats.lifetimePoints || 0) + missionBonus);
    }

    const { progress: evaluated, newlyUnlocked } = evaluateAchievements({
      ...this.progress,
      stats: nextStats,
      matchHistory: nextHistory,
      dailyMissions: nextMissions,
      updatedAt: new Date().toISOString(),
    });
    this.progress = evaluated;
    this.pendingSync = true;
    this.saveLocalProgress();

    for (const def of newlyUnlocked) {
      for (const listener of this.unlockListeners) {
        listener(def);
      }
    }

    for (const missionDef of completedMissions) {
      for (const listener of this.missionListeners) {
        listener(missionDef);
      }
    }

    this.notify();

    if (
      (syncNow || newlyUnlocked.length > 0 || completedMissions.length > 0) &&
      this.authToken &&
      navigator.onLine
    ) {
      void this.syncWithServer();
    }
  }

  recordEnemyKill(isBoss: boolean, combo: number, score: number): void {
    const missionEvents: MissionProgressEvent[] = [
      { kind: 'kills', amount: 1 },
      { kind: 'peak_combo', value: combo },
    ];
    if (combo >= 4) {
      missionEvents.push({ kind: 'combo_kills', amount: 1 });
    }
    if (isBoss) {
      missionEvents.push({ kind: 'bosses', amount: 1 });
    }

    this.applyStatsAndMissions(
      (s) => {
        s.totalEnemiesDefeated += 1;
        if (isBoss) s.titansDefeated += 1;
        if (combo > s.highestCombo) s.highestCombo = Math.min(8, combo);
        if (score > s.bestScore) s.bestScore = score;
      },
      missionEvents
    );
  }

  recordShotReflected(score: number): void {
    this.applyStatsAndMissions(
      (s) => {
        s.totalShotsReflected += 1;
        if (score > s.bestScore) s.bestScore = score;
      },
      [{ kind: 'reflections', amount: 1 }]
    );
  }

  recordCloseCall(score: number): void {
    this.applyStatsAndMissions(
      (s) => {
        s.closeCalls += 1;
        if (score > s.bestScore) s.bestScore = score;
      },
      [{ kind: 'close_calls', amount: 1 }]
    );
  }

  recordPoints(delta: number, syncNow = false): void {
    const add = Math.max(0, Math.floor(delta));
    if (add <= 0) return;
    this.applyStatsAndMissions(
      (s) => {
        s.lifetimePoints = Math.min(1_000_000_000, (s.lifetimePoints || 0) + add);
      },
      [],
      syncNow
    );
  }

  buySkin(skinId: SkinId): { ok: true } | { ok: false; error: string } {
    const def = getSkinById(skinId);
    if (def.id !== skinId) {
      return { ok: false, error: 'Unknown skin.' };
    }
    if (this.progress.ownedSkins.includes(skinId)) {
      this.equipSkin(skinId);
      return { ok: true };
    }
    const available = this.getSpendablePoints();
    if (available < def.cost) {
      return {
        ok: false,
        error: `Need ${(def.cost - available).toLocaleString()} more points.`,
      };
    }

    const nextOwned = [...this.progress.ownedSkins, skinId];
    this.progress = {
      ...this.progress,
      ownedSkins: nextOwned,
      equippedSkin: skinId,
      updatedAt: new Date().toISOString(),
    };
    this.pendingSync = true;
    this.saveLocalProgress();
    this.notify();
    if (this.authToken && navigator.onLine) {
      void this.syncWithServer();
    }
    return { ok: true };
  }

  equipSkin(skinId: SkinId): boolean {
    if (!this.progress.ownedSkins.includes(skinId)) return false;
    if (this.progress.equippedSkin === skinId) return true;
    this.progress = {
      ...this.progress,
      equippedSkin: skinId,
      updatedAt: new Date().toISOString(),
    };
    this.pendingSync = true;
    this.saveLocalProgress();
    this.notify();
    if (this.authToken && navigator.onLine) {
      void this.syncWithServer();
    }
    return true;
  }

  recordWaveCleared(wave: number, perfect: boolean, score: number): void {
    const missionEvents: MissionProgressEvent[] = perfect ? [{ kind: 'perfect_waves', amount: 1 }] : [];
    this.applyStatsAndMissions(
      (s) => {
        if (wave > s.highestWave) s.highestWave = wave;
        if (perfect) s.perfectWaveClears += 1;
        if (score > s.bestScore) s.bestScore = score;
      },
      missionEvents,
      true
    );
  }

  recordScore(score: number): void {
    if (score <= this.progress.stats.bestScore) return;
    this.applyStatsAndMissions((s) => {
      if (score > s.bestScore) s.bestScore = score;
    });
  }

  recordRunEnd(summary: RunSummary): void {
    const nowIso = new Date().toISOString();
    const isPilotWin = summary.outcome === 'victory';
    const topStanding = summary.squadStandings?.[0];
    const winnerName = isPilotWin
      ? (summary.mode === 'coop' ? summary.mvpName || topStanding?.name : null) ||
        this.currentUser?.username ||
        'Solar Pilot'
      : summary.eliminatedBy || 'Crimson Wing';
    const winnerScore = isPilotWin
      ? summary.mode === 'coop' && topStanding
        ? Math.max(summary.score, topStanding.score)
        : summary.score
      : summary.botScore;

    const entry: MatchWinnerEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      winner: winnerName,
      winnerType: isPilotWin ? 'pilot' : 'bot',
      score: Math.max(0, Math.round(winnerScore)),
      difficulty: summary.difficulty,
      ...(summary.challengeId === 'stock_nightmare' ? { challengeId: 'stock_nightmare' } : {}),
      levelId: summary.levelId,
      levelName: summary.levelName,
      wave: summary.waveReached,
      outcome: summary.outcome,
      recordedAt: nowIso,
    };

    const missionEvents: MissionProgressEvent[] = isPilotWin ? [{ kind: 'victories', amount: 1 }] : [];

    this.applyStatsAndMissions(
      (s, existingHistory) => {
        s.runsPlayed += 1;
        if (summary.score > s.bestScore) s.bestScore = summary.score;
        if (summary.waveReached > s.highestWave) s.highestWave = summary.waveReached;
        const isChallenge = summary.challengeId === 'stock_nightmare';
        const qualifiesStockNightmare =
          isChallenge || (summary.difficulty === 'overdrive' && summary.skinId === 'solar_default');
        if (qualifiesStockNightmare) {
          s.stockNightmareAttempts = (s.stockNightmareAttempts || 0) + 1;
          if (summary.score > (s.stockNightmareBestScore || 0)) {
            s.stockNightmareBestScore = summary.score;
          }
        }
        if (summary.outcome === 'victory') {
          s.victories += 1;
          if (summary.difficulty === 'ace') s.aceVictories += 1;
          if (summary.difficulty === 'overdrive') s.overdriveVictories += 1;
          if (!s.clearedLevels.includes(summary.levelId)) {
            s.clearedLevels = [...s.clearedLevels, summary.levelId].sort((a, b) => a - b);
          }
          if (qualifiesStockNightmare) {
            s.stockNightmareVictories = (s.stockNightmareVictories || 0) + 1;
            const prevChallengeLevels = s.stockNightmareClearedLevels || [];
            if (!prevChallengeLevels.includes(summary.levelId)) {
              s.stockNightmareClearedLevels = [...prevChallengeLevels, summary.levelId].sort((a, b) => a - b);
            }
            const bonus = Math.max(0, Math.floor(summary.challengeBonusPoints || 0));
            if (bonus > 0) {
              s.lifetimePoints = Math.min(1_000_000_000, (s.lifetimePoints || 0) + bonus);
            }
          }
        }
        return [entry, ...existingHistory].slice(0, MAX_MATCH_HISTORY);
      },
      missionEvents,
      true
    );
  }

  async fetchGlobalLeaderboard(): Promise<{ entries: GlobalLeaderboardEntry[]; error?: string }> {
    try {
      const res = await fetch('/api/leaderboard');
      if (!res.ok) {
        return { entries: [], error: 'Unable to reach leaderboard server.' };
      }
      const data = (await res.json()) as { entries?: unknown };
      if (!Array.isArray(data.entries)) {
        return { entries: [], error: 'Malformed leaderboard response.' };
      }
      return { entries: data.entries as GlobalLeaderboardEntry[] };
    } catch {
      return { entries: [], error: 'Offline or server unreachable.' };
    }
  }

  async checkUsernameAvailable(username: string): Promise<{ available: boolean; valid: boolean } | null> {
    try {
      const res = await fetch(`/api/auth/username-available?username=${encodeURIComponent(username.trim())}`);
      if (!res.ok) return null;
      return (await res.json()) as { available: boolean; valid: boolean };
    } catch {
      return null;
    }
  }

  async restoreSession(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.restoringSession = false;
      return;
    }
    if (this.restorePromise && this.restoreEpoch === this.sessionEpoch) {
      return this.restorePromise;
    }
    const reqEpoch = this.sessionEpoch;
    this.restoreEpoch = reqEpoch;
    this.restoringSession = true;

    const task = (async () => {
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!res.ok || reqEpoch !== this.sessionEpoch) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          token?: string | null;
          user?: AuthUser | null;
          progress?: unknown;
        };
        if (reqEpoch !== this.sessionEpoch) return;
        if (data.authenticated && data.token && data.user) {
          this.authToken = data.token;
          this.currentUser = data.user;
          this.lastUsername = data.user.username;
          this.promptDismissed = true;
          try {
            localStorage.setItem(LAST_USERNAME_KEY, data.user.username);
            localStorage.setItem(AUTH_DISMISSED_KEY, '1');
          } catch {
            // ignore
          }
          let needsUpload = false;
          if (data.progress) {
            const serverProg = sanitizeProgress(data.progress);
            const merged = mergePlayerProgress(this.progress, serverProg);
            needsUpload = JSON.stringify(merged) !== JSON.stringify(serverProg);
            this.progress = merged;
            this.saveLocalProgress();
          }
          this.pendingSync = needsUpload;
          this.notify();
          if (needsUpload) {
            void this.syncWithServer();
          }
        }
      } catch {
        // Offline or server unreachable; local progress stays intact
      } finally {
        if (reqEpoch === this.sessionEpoch) {
          this.restoringSession = false;
          this.restorePromise = null;
        }
      }
    })();

    this.restorePromise = task;
    return task;
  }

  async registerPilot(
    username: string,
    passcode: string
  ): Promise<{ ok: true } | { ok: false; error: string; code?: string }> {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SolarWing',
        },
        body: JSON.stringify({ username, passcode, progress: this.progress }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthUser;
        progress?: unknown;
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return {
          ok: false,
          code: data.code || (res.status === 409 ? 'USERNAME_TAKEN' : undefined),
          error:
            data.error ||
            (res.status === 409
              ? 'That username is already taken by another pilot. Please choose a different username to sign up.'
              : 'Could not create pilot account.'),
        };
      }
      this.sessionEpoch += 1;
      this.restoringSession = false;
      this.restorePromise = null;
      this.authToken = data.token;
      this.currentUser = data.user;
      this.lastUsername = data.user.username;
      this.promptDismissed = true;
      try {
        localStorage.setItem(LAST_USERNAME_KEY, data.user.username);
        localStorage.setItem(AUTH_DISMISSED_KEY, '1');
      } catch {
        // ignore
      }
      if (data.progress) {
        this.progress = mergePlayerProgress(this.progress, sanitizeProgress(data.progress));
        this.saveLocalProgress();
      }
      this.pendingSync = false;
      this.notify();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Offline or server unreachable. Your progress remains saved locally.' };
    }
  }

  async loginPilot(username: string, passcode: string): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SolarWing',
        },
        body: JSON.stringify({ username, passcode, progress: this.progress }),
      });
      const data = (await res.json()) as { token?: string; user?: AuthUser; progress?: unknown; error?: string };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'Invalid username or passcode.' };
      }
      this.sessionEpoch += 1;
      this.restoringSession = false;
      this.restorePromise = null;
      this.authToken = data.token;
      this.currentUser = data.user;
      this.lastUsername = data.user.username;
      this.promptDismissed = true;
      try {
        localStorage.setItem(LAST_USERNAME_KEY, data.user.username);
        localStorage.setItem(AUTH_DISMISSED_KEY, '1');
      } catch {
        // ignore
      }
      if (data.progress) {
        this.progress = mergePlayerProgress(this.progress, sanitizeProgress(data.progress));
        this.saveLocalProgress();
      }
      this.pendingSync = false;
      this.notify();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Offline or server unreachable. Local progress is safe.' };
    }
  }

  logoutPilot(): void {
    this.sessionEpoch += 1;
    this.restoringSession = false;
    this.restorePromise = null;
    this.authToken = null;
    this.currentUser = null;
    this.notify();
    if (typeof window !== 'undefined') {
      void fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'X-Requested-With': 'SolarWing' },
      }).catch(() => {});
    }
  }

  async syncWithServer(): Promise<void> {
    if ((!this.authToken && !this.currentUser) || this.syncing || !navigator.onLine) return;
    this.syncing = true;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SolarWing',
      };
      if (this.authToken) {
        headers.Authorization = `Bearer ${this.authToken}`;
      }
      const res = await fetch('/api/progress', {
        method: 'PUT',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ progress: this.progress }),
      });
      if (res.ok) {
        const data = (await res.json()) as { progress?: unknown };
        if (data.progress) {
          this.progress = mergePlayerProgress(this.progress, sanitizeProgress(data.progress));
          this.saveLocalProgress();
        }
        this.pendingSync = false;
        this.notify();
      } else if (res.status === 401) {
        this.sessionEpoch += 1;
        this.authToken = null;
        this.currentUser = null;
        this.notify();
      }
    } catch {
      // Stay offline-resilient; pendingSync remains true
    } finally {
      this.syncing = false;
    }
  }

  async fetchFriends(): Promise<{ ok: true; data: FriendsSnapshot } | { ok: false; error: string }> {
    if (this.restoringSession) {
      await this.restoreSession();
    }
    if (!this.authToken && !this.currentUser) {
      return { ok: false, error: 'Sign in with a pilot account to view online friends.' };
    }
    try {
      const headers: Record<string, string> = {};
      if (this.authToken) {
        headers.Authorization = `Bearer ${this.authToken}`;
      }
      const res = await fetch('/api/friends', {
        credentials: 'same-origin',
        headers,
      });
      const data = (await res.json()) as FriendsSnapshot & { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          this.sessionEpoch += 1;
          this.authToken = null;
          this.currentUser = null;
          this.notify();
        }
        return { ok: false, error: data.error || 'Could not load friends list.' };
      }
      return {
        ok: true,
        data: {
          friends: Array.isArray(data.friends) ? data.friends : [],
          incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : [],
          outgoingRequests: Array.isArray(data.outgoingRequests) ? data.outgoingRequests : [],
        },
      };
    } catch {
      return { ok: false, error: 'Offline or server unreachable.' };
    }
  }

  async sendFriendRequest(
    username: string
  ): Promise<{ ok: true; data: FriendsSnapshot } | { ok: false; error: string }> {
    return this.mutateFriends('/api/friends/request', username);
  }

  async acceptFriendRequest(
    username: string
  ): Promise<{ ok: true; data: FriendsSnapshot } | { ok: false; error: string }> {
    return this.mutateFriends('/api/friends/accept', username);
  }

  async removeFriend(
    username: string
  ): Promise<{ ok: true; data: FriendsSnapshot } | { ok: false; error: string }> {
    return this.mutateFriends('/api/friends/remove', username);
  }

  private async mutateFriends(
    endpoint: string,
    username: string
  ): Promise<{ ok: true; data: FriendsSnapshot } | { ok: false; error: string }> {
    if (this.restoringSession) {
      await this.restoreSession();
    }
    if (!this.authToken && !this.currentUser) {
      return { ok: false, error: 'Sign in with a pilot account first.' };
    }
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SolarWing',
      };
      if (this.authToken) {
        headers.Authorization = `Bearer ${this.authToken}`;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ username: username.trim() }),
      });
      const data = (await res.json()) as FriendsSnapshot & { error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          this.sessionEpoch += 1;
          this.authToken = null;
          this.currentUser = null;
          this.notify();
        }
        return { ok: false, error: data.error || 'Friend request failed.' };
      }
      return {
        ok: true,
        data: {
          friends: Array.isArray(data.friends) ? data.friends : [],
          incomingRequests: Array.isArray(data.incomingRequests) ? data.incomingRequests : [],
          outgoingRequests: Array.isArray(data.outgoingRequests) ? data.outgoingRequests : [],
        },
      };
    } catch {
      return { ok: false, error: 'Offline or server unreachable.' };
    }
  }
}

export const progressService = new ProgressService();

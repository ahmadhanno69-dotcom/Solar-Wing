import type {
  AchievementDef,
  AchievementId,
  CareerStats,
  ChallengeId,
  Difficulty,
  LevelId,
  MatchWinnerEntry,
  PlayerProgress,
  SkinId,
} from './types.ts';
import { VALID_SKIN_IDS } from './rules.ts';
import {
  createDailyMissionState,
  mergeDailyMissionStates,
  sanitizeDailyMissionState,
} from './missions.ts';

export const MAX_MATCH_HISTORY = 3;

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  // Combat Eliminations (8)
  {
    id: 'first_blood',
    title: 'First Contact',
    description: 'Defeat 10 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 10,
    accent: '#f59e0b',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'skirmish_veteran',
    title: 'Squadron Hunter',
    description: 'Defeat 50 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 50,
    accent: '#fbbf24',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'century_ace',
    title: 'Wing Commander',
    description: 'Defeat 100 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 100,
    accent: '#fbbf24',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'sky_legend',
    title: 'Sky Legend',
    description: 'Defeat 350 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 350,
    accent: '#f97316',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'horizon_reaper',
    title: 'Horizon Reaper',
    description: 'Defeat 750 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 750,
    accent: '#fb7185',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'star_scourge',
    title: 'Star Scourge',
    description: 'Defeat 1,500 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 1500,
    accent: '#f43f5e',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'galactic_bane',
    title: 'Galactic Bane',
    description: 'Defeat 4,000 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 4000,
    accent: '#c084fc',
    getValue: (s) => s.totalEnemiesDefeated,
  },
  {
    id: 'void_annihilator',
    title: 'Void Annihilator',
    description: 'Defeat 10,000 hostiles across all flights.',
    metricLabel: 'Enemies Defeated',
    target: 10000,
    accent: '#a855f7',
    getValue: (s) => s.totalEnemiesDefeated,
  },

  // Perfect Wave Clears (6)
  {
    id: 'perfect_wave_1',
    title: 'Untouchable',
    description: 'Complete a wave without taking hull damage.',
    metricLabel: 'Perfect Wave Clears',
    target: 1,
    accent: '#38bdf8',
    getValue: (s) => s.perfectWaveClears,
  },
  {
    id: 'perfect_wave_5',
    title: 'Iron Discipline',
    description: 'Complete 5 Perfect Wave Clears.',
    metricLabel: 'Perfect Wave Clears',
    target: 5,
    accent: '#34d399',
    getValue: (s) => s.perfectWaveClears,
  },
  {
    id: 'perfect_wave_15',
    title: 'Ghost Airframe',
    description: 'Complete 15 Perfect Wave Clears.',
    metricLabel: 'Perfect Wave Clears',
    target: 15,
    accent: '#38bdf8',
    getValue: (s) => s.perfectWaveClears,
  },
  {
    id: 'perfect_wave_30',
    title: 'Mirrored Reflex',
    description: 'Complete 30 Perfect Wave Clears.',
    metricLabel: 'Perfect Wave Clears',
    target: 30,
    accent: '#2dd4bf',
    getValue: (s) => s.perfectWaveClears,
  },
  {
    id: 'perfect_wave_60',
    title: 'Seraphic Evasion',
    description: 'Complete 60 Perfect Wave Clears.',
    metricLabel: 'Perfect Wave Clears',
    target: 60,
    accent: '#6ee7b7',
    getValue: (s) => s.perfectWaveClears,
  },
  {
    id: 'perfect_wave_120',
    title: 'Untarnished Wing',
    description: 'Complete 120 Perfect Wave Clears.',
    metricLabel: 'Perfect Wave Clears',
    target: 120,
    accent: '#a7f3d0',
    getValue: (s) => s.perfectWaveClears,
  },

  // Deflections (6)
  {
    id: 'reflect_1',
    title: 'Spark Redirect',
    description: 'Deflect your first hostile shot using Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 1,
    accent: '#fb7185',
    getValue: (s) => s.totalShotsReflected,
  },
  {
    id: 'reflect_10',
    title: 'Blade Parry',
    description: 'Deflect 10 enemy projectiles with Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 10,
    accent: '#fb7185',
    getValue: (s) => s.totalShotsReflected,
  },
  {
    id: 'reflect_25',
    title: 'Mirror Blade',
    description: 'Deflect 25 enemy projectiles with Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 25,
    accent: '#fb7185',
    getValue: (s) => s.totalShotsReflected,
  },
  {
    id: 'reflect_75',
    title: 'Prism Vanguard',
    description: 'Deflect 75 enemy projectiles with Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 75,
    accent: '#f43f5e',
    getValue: (s) => s.totalShotsReflected,
  },
  {
    id: 'reflect_200',
    title: 'Aegis Tempest',
    description: 'Deflect 200 enemy projectiles with Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 200,
    accent: '#e11d48',
    getValue: (s) => s.totalShotsReflected,
  },
  {
    id: 'reflect_500',
    title: 'Photon Sovereign',
    description: 'Deflect 500 enemy projectiles with Solar Dash.',
    metricLabel: 'Shots Reflected',
    target: 500,
    accent: '#fda4af',
    getValue: (s) => s.totalShotsReflected,
  },

  // Close Calls (6)
  {
    id: 'close_call_1',
    title: 'Razor Margin',
    description: 'Pull off your first harsh-situation Close Call dodge.',
    metricLabel: 'Close Calls',
    target: 1,
    accent: '#38bdf8',
    getValue: (s) => s.closeCalls,
  },
  {
    id: 'close_call_10',
    title: 'Nerve of Steel',
    description: 'Trigger 10 Close Call dodges under heavy fire.',
    metricLabel: 'Close Calls',
    target: 10,
    accent: '#38bdf8',
    getValue: (s) => s.closeCalls,
  },
  {
    id: 'close_call_30',
    title: 'Thread the Needle',
    description: 'Trigger 30 Close Call dodges.',
    metricLabel: 'Close Calls',
    target: 30,
    accent: '#7dd3fc',
    getValue: (s) => s.closeCalls,
  },
  {
    id: 'close_call_75',
    title: 'Bullet Dancer',
    description: 'Trigger 75 Close Call dodges.',
    metricLabel: 'Close Calls',
    target: 75,
    accent: '#22d3ee',
    getValue: (s) => s.closeCalls,
  },
  {
    id: 'close_call_150',
    title: 'Apex Instinct',
    description: 'Trigger 150 Close Call dodges.',
    metricLabel: 'Close Calls',
    target: 150,
    accent: '#06b6d4',
    getValue: (s) => s.closeCalls,
  },
  {
    id: 'close_call_400',
    title: 'Phantom Pulse',
    description: 'Trigger 400 Close Call dodges.',
    metricLabel: 'Close Calls',
    target: 400,
    accent: '#a5f3fc',
    getValue: (s) => s.closeCalls,
  },

  // Boss & Titan Slaying (5)
  {
    id: 'titan_slayer',
    title: 'Titan Slayer',
    description: 'Destroy a Sector Dreadnought Boss.',
    metricLabel: 'Bosses Defeated',
    target: 1,
    accent: '#f43f5e',
    getValue: (s) => s.titansDefeated,
  },
  {
    id: 'boss_hunter_5',
    title: 'Flagship Breaker',
    description: 'Destroy 5 Sector Bosses across your career.',
    metricLabel: 'Bosses Defeated',
    target: 5,
    accent: '#f97316',
    getValue: (s) => s.titansDefeated,
  },
  {
    id: 'boss_hunter_15',
    title: 'Dreadnought Bane',
    description: 'Destroy 15 Sector Bosses across your career.',
    metricLabel: 'Bosses Defeated',
    target: 15,
    accent: '#fb7185',
    getValue: (s) => s.titansDefeated,
  },
  {
    id: 'boss_hunter_40',
    title: 'Leviathan Ruin',
    description: 'Destroy 40 Sector Bosses across your career.',
    metricLabel: 'Bosses Defeated',
    target: 40,
    accent: '#f43f5e',
    getValue: (s) => s.titansDefeated,
  },
  {
    id: 'boss_hunter_100',
    title: 'Citadel Demolisher',
    description: 'Destroy 100 Sector Bosses across your career.',
    metricLabel: 'Bosses Defeated',
    target: 100,
    accent: '#fbbf24',
    getValue: (s) => s.titansDefeated,
  },

  // Combo & Wave Endurance (6)
  {
    id: 'combo_4',
    title: 'Hot Streak',
    description: 'Reach a x4 combat kill combo.',
    metricLabel: 'Peak Combo',
    target: 4,
    accent: '#fbbf24',
    getValue: (s) => s.highestCombo,
  },
  {
    id: 'combo_8',
    title: 'Solar Overdrive',
    description: 'Reach the maximum x8 kill combo.',
    metricLabel: 'Peak Combo',
    target: 8,
    accent: '#f59e0b',
    getValue: (s) => s.highestCombo,
  },
  {
    id: 'wave_5',
    title: 'Foundry Breacher',
    description: 'Reach Wave 5 in any flight.',
    metricLabel: 'Highest Wave',
    target: 5,
    accent: '#f97316',
    getValue: (s) => s.highestWave,
  },
  {
    id: 'wave_9',
    title: 'Citadel Stormer',
    description: 'Reach Wave 9 in Void Citadel.',
    metricLabel: 'Highest Wave',
    target: 9,
    accent: '#38bdf8',
    getValue: (s) => s.highestWave,
  },
  {
    id: 'wave_15',
    title: 'Endless Vanguard',
    description: 'Survive into Endless Wave 15.',
    metricLabel: 'Highest Wave',
    target: 15,
    accent: '#818cf8',
    getValue: (s) => s.highestWave,
  },
  {
    id: 'wave_25',
    title: 'Deep Orbit Survivor',
    description: 'Reach Endless Wave 25.',
    metricLabel: 'Highest Wave',
    target: 25,
    accent: '#c084fc',
    getValue: (s) => s.highestWave,
  },

  // Single-Run Best Score (5)
  {
    id: 'score_10k',
    title: 'Rising Ace',
    description: 'Score 10,000 points in a single flight.',
    metricLabel: 'Best Score',
    target: 10000,
    accent: '#f59e0b',
    getValue: (s) => s.bestScore,
  },
  {
    id: 'score_50k',
    title: 'Solar Ace',
    description: 'Score 50,000 points in a single flight.',
    metricLabel: 'Best Score',
    target: 50000,
    accent: '#fbbf24',
    getValue: (s) => s.bestScore,
  },
  {
    id: 'score_150k',
    title: 'Apex Striker',
    description: 'Score 150,000 points in a single flight.',
    metricLabel: 'Best Score',
    target: 150000,
    accent: '#f97316',
    getValue: (s) => s.bestScore,
  },
  {
    id: 'score_400k',
    title: 'Radiant Legend',
    description: 'Score 400,000 points in a single flight.',
    metricLabel: 'Best Score',
    target: 400000,
    accent: '#fb7185',
    getValue: (s) => s.bestScore,
  },
  {
    id: 'score_1m',
    title: 'Millionaire Pilot',
    description: 'Score 1,000,000 points in a single flight.',
    metricLabel: 'Best Score',
    target: 1000000,
    accent: '#fde047',
    getValue: (s) => s.bestScore,
  },

  // Campaign, Difficulties & Career Sorties (7)
  {
    id: 'campaign_clear',
    title: 'Bastion Victor',
    description: 'Clear any sector on any difficulty.',
    metricLabel: 'Sector Victories',
    target: 1,
    accent: '#fbbf24',
    getValue: (s) => s.victories,
  },
  {
    id: 'sector_triumph',
    title: 'Grand Conqueror',
    description: 'Clear all 3 sectors: Sky Bastion, Ember Foundry, and Void Citadel.',
    metricLabel: 'Sectors Cleared',
    target: 3,
    accent: '#38bdf8',
    getValue: (s) => s.clearedLevels.length,
  },
  {
    id: 'veteran_sorties_10',
    title: 'Wing Veteran',
    description: 'Complete 10 flights across any sector.',
    metricLabel: 'Flights Flown',
    target: 10,
    accent: '#94a3b8',
    getValue: (s) => s.runsPlayed,
  },
  {
    id: 'veteran_sorties_50',
    title: 'Career Aviator',
    description: 'Complete 50 flights across any sector.',
    metricLabel: 'Flights Flown',
    target: 50,
    accent: '#e2e8f0',
    getValue: (s) => s.runsPlayed,
  },
  {
    id: 'ace_clear',
    title: 'Ace of the Sun',
    description: 'Clear a sector on Ace Pilot or Nightmare difficulty.',
    metricLabel: 'Ace+ Clears',
    target: 1,
    accent: '#e2e8f0',
    getValue: (s) => s.aceVictories + s.overdriveVictories,
  },
  {
    id: 'nightmare_ace',
    title: 'Solar Nightmare',
    description: 'Clear a sector on Nightmare difficulty.',
    metricLabel: 'Nightmare Clears',
    target: 1,
    accent: '#c084fc',
    getValue: (s) => s.overdriveVictories,
  },
  {
    id: 'stock_nightmare_challenge',
    title: 'Stock Nightmare',
    description:
      'Challenge: Clear a sector on Nightmare (hardest difficulty) using only the basic Solar Delta (Default) skin.',
    metricLabel: 'Default Skin Nightmare Clears',
    target: 1,
    accent: '#c084fc',
    challenge: true,
    getValue: (s) => s.stockNightmareVictories,
  },
  {
    id: 'sovereign_treasury',
    title: 'Celestial Collector',
    description: 'Accumulate 1,000,000 lifetime points to rival the Celestial Sovereign.',
    metricLabel: 'Lifetime Points',
    target: 1000000,
    accent: '#fbbf24',
    getValue: (s) => s.lifetimePoints,
  },

  // #51: Almost Impossible Pinnacle Achievement (1)
  {
    id: 'impossible_nightmare_100',
    title: 'Eternal Paradox',
    description: 'Clear 100 full sectors on Nightmare difficulty (3 Hull · Swarm Surge). Almost impossible.',
    metricLabel: 'Nightmare Clears',
    target: 100,
    accent: '#f43f5e',
    mythic: true,
    getValue: (s) => s.overdriveVictories,
  },

  // #52: Full Game Completion Achievement
  {
    id: 'youve_didi_it',
    title: 'Youve Didi It',
    description:
      'Finish the whole game by unlocking all 51 other flight milestones across every sector and challenge.',
    metricLabel: 'Whole Game Completion',
    target: 51,
    accent: '#fbbf24',
    platinum: true,
    getValue: (_s, progress) => {
      if (!progress) return 0;
      let count = 0;
      for (const ach of ACHIEVEMENT_CATALOG) {
        if (ach.id !== 'youve_didi_it' && Boolean(progress.unlocked[ach.id])) {
          count += 1;
        }
      }
      return count;
    },
  },
];

export interface WholeGameCompletion {
  current: number;
  target: number;
  ratio: number;
  percent: number;
  unlocked: boolean;
}

export function getWholeGameCompletion(progress: PlayerProgress): WholeGameCompletion {
  const otherAchievements = ACHIEVEMENT_CATALOG.filter((a) => a.id !== 'youve_didi_it');
  const target = otherAchievements.length;
  let current = 0;
  for (const ach of otherAchievements) {
    if (progress.unlocked[ach.id]) {
      current += 1;
    }
  }
  const ratio = target > 0 ? Math.min(1, current / target) : 0;
  const percent = Math.floor(ratio * 100);
  return {
    current,
    target,
    ratio,
    percent,
    unlocked: Boolean(progress.unlocked.youve_didi_it),
  };
}

export function createInitialCareerStats(): CareerStats {
  return {
    totalEnemiesDefeated: 0,
    perfectWaveClears: 0,
    totalShotsReflected: 0,
    titansDefeated: 0,
    highestCombo: 1,
    highestWave: 1,
    bestScore: 0,
    lifetimePoints: 0,
    closeCalls: 0,
    victories: 0,
    aceVictories: 0,
    overdriveVictories: 0,
    clearedLevels: [],
    runsPlayed: 0,
    stockNightmareAttempts: 0,
    stockNightmareVictories: 0,
    stockNightmareBestScore: 0,
    stockNightmareClearedLevels: [],
  };
}

export function createEmptyProgress(): PlayerProgress {
  return {
    stats: createInitialCareerStats(),
    unlocked: {},
    matchHistory: [],
    ownedSkins: ['solar_default'],
    equippedSkin: 'solar_default',
    dailyMissions: createDailyMissionState(),
    updatedAt: new Date(0).toISOString(),
  };
}

const VALID_DIFFICULTIES = new Set<Difficulty>(['cadet', 'standard', 'ace', 'overdrive', 'dynamic']);
const VALID_LEVELS = new Set<LevelId>([1, 2, 3]);

function sanitizeText(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeClearedLevels(raw: unknown): LevelId[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<LevelId>();
  for (const item of raw) {
    if (item === 1 || item === 2 || item === 3) {
      set.add(item);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function sanitizeMatchHistory(raw: unknown): MatchWinnerEntry[] {
  if (!Array.isArray(raw)) return [];
  const list: MatchWinnerEntry[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = sanitizeText(r.id, 48, '');
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const winner = sanitizeText(r.winner, 28, 'Solar Pilot');
    const winnerType = r.winnerType === 'bot' ? 'bot' : 'pilot';
    const score =
      typeof r.score === 'number' && Number.isFinite(r.score)
        ? Math.max(0, Math.min(100_000_000, Math.floor(r.score)))
        : 0;
    const difficulty: Difficulty =
      typeof r.difficulty === 'string' && VALID_DIFFICULTIES.has(r.difficulty as Difficulty)
        ? (r.difficulty as Difficulty)
        : 'standard';
    const levelId: LevelId = VALID_LEVELS.has(r.levelId as LevelId) ? (r.levelId as LevelId) : 1;
    const levelName = sanitizeText(r.levelName, 28, 'Sky Bastion');
    const wave =
      typeof r.wave === 'number' && Number.isFinite(r.wave)
        ? Math.max(1, Math.min(9999, Math.floor(r.wave)))
        : 1;
    const challengeId: ChallengeId | undefined =
      r.challengeId === 'stock_nightmare' ? 'stock_nightmare' : undefined;
    const outcome = r.outcome === 'defeat' ? 'defeat' : 'victory';
    const recordedAt = sanitizeText(r.recordedAt, 40, new Date(0).toISOString());

    list.push({
      id,
      winner,
      winnerType,
      score,
      difficulty,
      ...(challengeId ? { challengeId } : {}),
      levelId,
      levelName,
      wave,
      outcome,
      recordedAt,
    });
  }

  list.sort((a, b) => (a.recordedAt < b.recordedAt ? 1 : a.recordedAt > b.recordedAt ? -1 : 0));
  return list.slice(0, MAX_MATCH_HISTORY);
}

export function mergeMatchHistory(
  a: MatchWinnerEntry[],
  b: MatchWinnerEntry[]
): MatchWinnerEntry[] {
  const byId = new Map<string, MatchWinnerEntry>();
  for (const entry of [...a, ...b]) {
    if (!byId.has(entry.id)) {
      byId.set(entry.id, entry);
    }
  }
  return Array.from(byId.values())
    .sort((x, y) => (x.recordedAt < y.recordedAt ? 1 : x.recordedAt > y.recordedAt ? -1 : 0))
    .slice(0, MAX_MATCH_HISTORY);
}

export function sanitizeOwnedSkins(raw: unknown): SkinId[] {
  const owned = new Set<SkinId>(['solar_default']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_SKIN_IDS.has(item as SkinId)) {
        owned.add(item as SkinId);
      }
    }
  }
  return Array.from(owned);
}

export function sanitizeCareerStats(raw: unknown): CareerStats {
  const base = createInitialCareerStats();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const clampInt = (val: unknown, min = 0, max = 1_000_000_000) => {
    const n = typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : min;
    return Math.max(min, Math.min(max, n));
  };

  return {
    totalEnemiesDefeated: clampInt(r.totalEnemiesDefeated),
    perfectWaveClears: clampInt(r.perfectWaveClears),
    totalShotsReflected: clampInt(r.totalShotsReflected),
    titansDefeated: clampInt(r.titansDefeated),
    highestCombo: clampInt(r.highestCombo, 1, 8),
    highestWave: clampInt(r.highestWave, 1, 9999),
    bestScore: clampInt(r.bestScore),
    lifetimePoints: clampInt(r.lifetimePoints),
    closeCalls: clampInt(r.closeCalls),
    victories: clampInt(r.victories),
    aceVictories: clampInt(r.aceVictories),
    overdriveVictories: clampInt(r.overdriveVictories),
    clearedLevels: sanitizeClearedLevels(r.clearedLevels),
    runsPlayed: clampInt(r.runsPlayed),
    stockNightmareAttempts: clampInt(r.stockNightmareAttempts),
    stockNightmareVictories: clampInt(r.stockNightmareVictories),
    stockNightmareBestScore: clampInt(r.stockNightmareBestScore),
    stockNightmareClearedLevels: sanitizeClearedLevels(r.stockNightmareClearedLevels),
  };
}

export function sanitizeProgress(raw: unknown): PlayerProgress {
  const empty = createEmptyProgress();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Record<string, unknown>;
  const stats = sanitizeCareerStats(r.stats);
  const unlocked: Partial<Record<AchievementId, string>> = {};
  if (r.unlocked && typeof r.unlocked === 'object') {
    const u = r.unlocked as Record<string, unknown>;
    for (const def of ACHIEVEMENT_CATALOG) {
      const val = u[def.id];
      if (typeof val === 'string' && val.length > 0 && val.length <= 40) {
        unlocked[def.id] = val;
      }
    }
  }
  const matchHistory = sanitizeMatchHistory(r.matchHistory);
  const ownedSkins = sanitizeOwnedSkins(r.ownedSkins);
  const rawEquipped = typeof r.equippedSkin === 'string' ? (r.equippedSkin as SkinId) : 'solar_default';
  const equippedSkin: SkinId = ownedSkins.includes(rawEquipped) ? rawEquipped : 'solar_default';
  const dailyMissions = sanitizeDailyMissionState(r.dailyMissions);
  const updatedAt =
    typeof r.updatedAt === 'string' && r.updatedAt.length > 0 && r.updatedAt.length <= 40
      ? r.updatedAt
      : new Date().toISOString();

  return evaluateAchievements({
    stats,
    unlocked,
    matchHistory,
    ownedSkins,
    equippedSkin,
    dailyMissions,
    updatedAt,
  }).progress;
}

export function evaluateAchievements(
  progress: PlayerProgress,
  nowIso: string = new Date().toISOString()
): { progress: PlayerProgress; newlyUnlocked: AchievementDef[] } {
  const nextUnlocked: Partial<Record<AchievementId, string>> = { ...progress.unlocked };
  const newlyUnlocked: AchievementDef[] = [];

  for (const def of ACHIEVEMENT_CATALOG) {
    if (def.id === 'youve_didi_it') continue;
    if (!nextUnlocked[def.id] && def.getValue(progress.stats, progress) >= def.target) {
      nextUnlocked[def.id] = nowIso;
      newlyUnlocked.push(def);
    }
  }

  const intermediateProgress: PlayerProgress = {
    ...progress,
    unlocked: nextUnlocked,
  };
  const wholeGameDef = ACHIEVEMENT_CATALOG.find((a) => a.id === 'youve_didi_it');
  if (
    wholeGameDef &&
    !nextUnlocked[wholeGameDef.id] &&
    wholeGameDef.getValue(progress.stats, intermediateProgress) >= wholeGameDef.target
  ) {
    nextUnlocked[wholeGameDef.id] = nowIso;
    newlyUnlocked.push(wholeGameDef);
  }

  const ownedSkins = sanitizeOwnedSkins(progress.ownedSkins);
  const equippedSkin: SkinId = ownedSkins.includes(progress.equippedSkin)
    ? progress.equippedSkin
    : 'solar_default';
  const dailyMissions = sanitizeDailyMissionState(progress.dailyMissions);

  return {
    progress: {
      stats: {
        ...progress.stats,
        clearedLevels: [...progress.stats.clearedLevels],
        stockNightmareClearedLevels: [...(progress.stats.stockNightmareClearedLevels || [])],
      },
      unlocked: nextUnlocked,
      matchHistory: [...(progress.matchHistory || [])].slice(0, MAX_MATCH_HISTORY),
      ownedSkins,
      equippedSkin,
      dailyMissions,
      updatedAt: newlyUnlocked.length > 0 ? nowIso : progress.updatedAt,
    },
    newlyUnlocked,
  };
}

export function mergePlayerProgress(a: PlayerProgress, b: PlayerProgress): PlayerProgress {
  const clearedSet = new Set<LevelId>([
    ...(a.stats.clearedLevels || []),
    ...(b.stats.clearedLevels || []),
  ]);

  const challengeClearedSet = new Set<LevelId>([
    ...(a.stats.stockNightmareClearedLevels || []),
    ...(b.stats.stockNightmareClearedLevels || []),
  ]);

  const stats: CareerStats = {
    totalEnemiesDefeated: Math.max(a.stats.totalEnemiesDefeated, b.stats.totalEnemiesDefeated),
    perfectWaveClears: Math.max(a.stats.perfectWaveClears, b.stats.perfectWaveClears),
    totalShotsReflected: Math.max(a.stats.totalShotsReflected, b.stats.totalShotsReflected),
    titansDefeated: Math.max(a.stats.titansDefeated, b.stats.titansDefeated),
    highestCombo: Math.max(a.stats.highestCombo, b.stats.highestCombo),
    highestWave: Math.max(a.stats.highestWave, b.stats.highestWave),
    bestScore: Math.max(a.stats.bestScore, b.stats.bestScore),
    lifetimePoints: Math.max(a.stats.lifetimePoints || 0, b.stats.lifetimePoints || 0),
    closeCalls: Math.max(a.stats.closeCalls || 0, b.stats.closeCalls || 0),
    victories: Math.max(a.stats.victories, b.stats.victories),
    aceVictories: Math.max(a.stats.aceVictories, b.stats.aceVictories),
    overdriveVictories: Math.max(a.stats.overdriveVictories || 0, b.stats.overdriveVictories || 0),
    clearedLevels: Array.from(clearedSet).sort((x, y) => x - y),
    runsPlayed: Math.max(a.stats.runsPlayed, b.stats.runsPlayed),
    stockNightmareAttempts: Math.max(a.stats.stockNightmareAttempts || 0, b.stats.stockNightmareAttempts || 0),
    stockNightmareVictories: Math.max(a.stats.stockNightmareVictories || 0, b.stats.stockNightmareVictories || 0),
    stockNightmareBestScore: Math.max(a.stats.stockNightmareBestScore || 0, b.stats.stockNightmareBestScore || 0),
    stockNightmareClearedLevels: Array.from(challengeClearedSet).sort((x, y) => x - y),
  };

  const unlocked: Partial<Record<AchievementId, string>> = {};
  for (const def of ACHIEVEMENT_CATALOG) {
    const tA = a.unlocked[def.id];
    const tB = b.unlocked[def.id];
    if (tA && tB) {
      unlocked[def.id] = tA < tB ? tA : tB;
    } else if (tA || tB) {
      unlocked[def.id] = tA || tB;
    }
  }

  const ownedSkins = sanitizeOwnedSkins([...(a.ownedSkins || []), ...(b.ownedSkins || [])]);
  const preferredEquipped = a.updatedAt >= b.updatedAt ? a.equippedSkin : b.equippedSkin;
  const equippedSkin: SkinId = ownedSkins.includes(preferredEquipped) ? preferredEquipped : 'solar_default';
  const matchHistory = mergeMatchHistory(a.matchHistory || [], b.matchHistory || []);
  const dailyMissions = mergeDailyMissionStates(a.dailyMissions, b.dailyMissions);
  const updatedAt = a.updatedAt > b.updatedAt ? a.updatedAt : b.updatedAt;
  return evaluateAchievements({
    stats,
    unlocked,
    matchHistory,
    ownedSkins,
    equippedSkin,
    dailyMissions,
    updatedAt,
  }).progress;
}


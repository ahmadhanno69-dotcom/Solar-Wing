import type {
  DailyMissionDef,
  DailyMissionEntry,
  DailyMissionState,
  DailyMissionTaskType,
} from './types.ts';

const SLOT_A_MISSIONS: DailyMissionDef[] = [
  {
    id: 'daily_kills_20',
    title: 'Airspace Sweep',
    description: 'Destroy 20 hostile fighters across any flight.',
    taskType: 'kills',
    target: 20,
    rewardPoints: 1_500,
    accent: '#f59e0b',
  },
  {
    id: 'daily_kills_45',
    title: 'Squadron Purge',
    description: 'Destroy 45 hostile fighters across any sector.',
    taskType: 'kills',
    target: 45,
    rewardPoints: 2_800,
    accent: '#f97316',
  },
  {
    id: 'daily_kills_80',
    title: 'Sector Blitz',
    description: 'Destroy 80 hostile fighters in today’s sorties.',
    taskType: 'kills',
    target: 80,
    rewardPoints: 4_500,
    accent: '#fb7185',
  },
  {
    id: 'daily_boss_1',
    title: 'Titan Takedown',
    description: 'Destroy 1 Sector Boss (Solar Titan, Prism Empress, or Dreadnought).',
    taskType: 'bosses',
    target: 1,
    rewardPoints: 3_200,
    accent: '#f43f5e',
  },
];

const SLOT_B_MISSIONS: DailyMissionDef[] = [
  {
    id: 'daily_combo_kills_10',
    title: 'Combo Specialist',
    description: 'Destroy 10 hostiles while holding a x4+ combat combo.',
    taskType: 'combo_kills',
    target: 10,
    rewardPoints: 2_400,
    accent: '#fbbf24',
  },
  {
    id: 'daily_combo_kills_20',
    title: 'Overdrive Chain',
    description: 'Destroy 20 hostiles while holding a x4+ combat combo.',
    taskType: 'combo_kills',
    target: 20,
    rewardPoints: 3_800,
    accent: '#f59e0b',
  },
  {
    id: 'daily_peak_combo_6',
    title: 'Solar Surge',
    description: 'Reach a x6 combo streak during combat.',
    taskType: 'peak_combo',
    target: 6,
    rewardPoints: 2_200,
    accent: '#38bdf8',
  },
  {
    id: 'daily_peak_combo_8',
    title: 'Maximum Burn',
    description: 'Reach the maximum x8 kill combo streak.',
    taskType: 'peak_combo',
    target: 8,
    rewardPoints: 3_200,
    accent: '#c084fc',
  },
];

const SLOT_C_MISSIONS: DailyMissionDef[] = [
  {
    id: 'daily_close_calls_4',
    title: 'Razor Margins',
    description: 'Trigger 4 harsh-situation Close Call dodges.',
    taskType: 'close_calls',
    target: 4,
    rewardPoints: 2_200,
    accent: '#38bdf8',
  },
  {
    id: 'daily_reflect_8',
    title: 'Prism Deflector',
    description: 'Deflect 8 hostile shots back with Solar Dash.',
    taskType: 'reflections',
    target: 8,
    rewardPoints: 2_400,
    accent: '#fb7185',
  },
  {
    id: 'daily_perfect_wave_2',
    title: 'Clean Airspace',
    description: 'Clear 2 waves without taking any hull damage.',
    taskType: 'perfect_waves',
    target: 2,
    rewardPoints: 2_800,
    accent: '#34d399',
  },
  {
    id: 'daily_victory_1',
    title: 'Sector Conqueror',
    description: 'Complete 1 full sector victory on any difficulty.',
    taskType: 'victories',
    target: 1,
    rewardPoints: 3_500,
    accent: '#fde047',
  },
];

export const DAILY_MISSION_POOL: DailyMissionDef[] = [
  ...SLOT_A_MISSIONS,
  ...SLOT_B_MISSIONS,
  ...SLOT_C_MISSIONS,
];

const MISSION_BY_ID = new Map<string, DailyMissionDef>(
  DAILY_MISSION_POOL.map((m) => [m.id, m])
);

export function getMissionDefById(id: string): DailyMissionDef | undefined {
  return MISSION_BY_ID.get(id);
}

export function getTodayDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyMissionsForDate(dateKey: string): DailyMissionDef[] {
  const h = hashDateKey(dateKey || getTodayDateKey());
  const a = SLOT_A_MISSIONS[h % SLOT_A_MISSIONS.length];
  const b = SLOT_B_MISSIONS[((h >>> 8) + 1) % SLOT_B_MISSIONS.length];
  const c = SLOT_C_MISSIONS[((h >>> 16) + 2) % SLOT_C_MISSIONS.length];
  return [a, b, c];
}

export function createDailyMissionState(dateKey: string = getTodayDateKey()): DailyMissionState {
  const defs = getDailyMissionsForDate(dateKey);
  return {
    dateKey,
    missions: defs.map((d) => ({
      id: d.id,
      progress: 0,
      completed: false,
      rewarded: false,
    })),
  };
}

export function sanitizeDailyMissionState(
  raw: unknown,
  todayKey: string = getTodayDateKey()
): DailyMissionState {
  const fresh = createDailyMissionState(todayKey);
  if (!raw || typeof raw !== 'object') return fresh;
  const r = raw as Record<string, unknown>;
  if (r.dateKey !== todayKey || !Array.isArray(r.missions)) {
    return fresh;
  }

  const rawById = new Map<string, Record<string, unknown>>();
  for (const item of r.missions) {
    if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string') {
      rawById.set((item as Record<string, unknown>).id as string, item as Record<string, unknown>);
    }
  }

  return {
    dateKey: todayKey,
    missions: fresh.missions.map((slot) => {
      const def = getMissionDefById(slot.id);
      const match = rawById.get(slot.id);
      if (!def || !match) return slot;
      const rawProg =
        typeof match.progress === 'number' && Number.isFinite(match.progress)
          ? Math.floor(match.progress)
          : 0;
      const progress = Math.max(0, Math.min(def.target, rawProg));
      const completed = Boolean(match.completed) || progress >= def.target;
      const rewarded = completed && Boolean(match.rewarded);
      return {
        id: slot.id,
        progress: completed ? def.target : progress,
        completed,
        rewarded,
      };
    }),
  };
}

export function mergeDailyMissionStates(
  a: DailyMissionState | undefined,
  b: DailyMissionState | undefined,
  todayKey: string = getTodayDateKey()
): DailyMissionState {
  const cleanA = sanitizeDailyMissionState(a, todayKey);
  const cleanB = sanitizeDailyMissionState(b, todayKey);

  const bById = new Map<string, DailyMissionEntry>(cleanB.missions.map((m) => [m.id, m]));
  return {
    dateKey: todayKey,
    missions: cleanA.missions.map((mA) => {
      const mB = bById.get(mA.id);
      if (!mB) return mA;
      const def = getMissionDefById(mA.id);
      const target = def?.target ?? Math.max(mA.progress, mB.progress);
      const progress = Math.min(target, Math.max(mA.progress, mB.progress));
      const completed = mA.completed || mB.completed || progress >= target;
      const rewarded = completed && (mA.rewarded || mB.rewarded);
      return {
        id: mA.id,
        progress: completed ? target : progress,
        completed,
        rewarded,
      };
    }),
  };
}

export interface MissionProgressEvent {
  kind: DailyMissionTaskType;
  amount?: number;
  value?: number;
}

export function advanceDailyMissions(
  state: DailyMissionState | undefined,
  event: MissionProgressEvent,
  todayKey: string = getTodayDateKey()
): {
  state: DailyMissionState;
  newlyCompleted: DailyMissionDef[];
  bonusPointsAwarded: number;
} {
  const current = sanitizeDailyMissionState(state, todayKey);
  const newlyCompleted: DailyMissionDef[] = [];
  let bonusPointsAwarded = 0;

  const nextMissions: DailyMissionEntry[] = current.missions.map((entry) => {
    const def = getMissionDefById(entry.id);
    if (!def || def.taskType !== event.kind) {
      return entry;
    }

    const nextProgress =
      event.kind === 'peak_combo'
        ? Math.min(def.target, Math.max(entry.progress, Math.floor(event.value ?? 1)))
        : Math.min(def.target, entry.progress + Math.max(0, Math.floor(event.amount ?? 1)));

    const nowCompleted = entry.completed || nextProgress >= def.target;
    let rewarded = entry.rewarded;

    if (nowCompleted && !rewarded) {
      rewarded = true;
      bonusPointsAwarded += def.rewardPoints;
      newlyCompleted.push(def);
    }

    return {
      id: entry.id,
      progress: nowCompleted ? def.target : nextProgress,
      completed: nowCompleted,
      rewarded,
    };
  });

  return {
    state: {
      dateKey: todayKey,
      missions: nextMissions,
    },
    newlyCompleted,
    bonusPointsAwarded,
  };
}

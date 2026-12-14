import type {
  ChallengeId,
  Difficulty,
  DifficultyDef,
  EnemyKind,
  LevelDef,
  LevelId,
  PlayerProgress,
  PlayerStats,
  SkinDef,
  SkinId,
  UpgradeDef,
  UpgradeId,
} from './types.ts';

export const ARENA_WIDTH = 2200;
export const ARENA_HEIGHT = 1400;
export const TARGET_VICTORY_WAVE = 3; // Waves per level (Level 1: 1-3, Level 2: 4-6, Level 3: 7-9)
export const COMBO_DECAY_SECONDS = 3.6;
export const MAX_COMBO = 8;

export const DIFFICULTY_CATALOG: DifficultyDef[] = [
  {
    id: 'cadet',
    label: 'Cadet',
    summary: '6 Hull · Wingman Escort · Relaxed Pace',
    baseHp: 6,
    spawnMultiplier: 0.82,
    speedMultiplier: 0.88,
    scoreMultiplier: 0.85,
    fireRateBonus: 1.12,
    accent: '#38bdf8',
  },
  {
    id: 'standard',
    label: 'Standard',
    summary: '5 Hull · Balanced Arena Combat',
    baseHp: 5,
    spawnMultiplier: 1.0,
    speedMultiplier: 1.0,
    scoreMultiplier: 1.0,
    fireRateBonus: 1.0,
    accent: '#f59e0b',
  },
  {
    id: 'ace',
    label: 'Ace Pilot',
    summary: '4 Hull · Faster Bots · +35% Score',
    baseHp: 4,
    spawnMultiplier: 1.22,
    speedMultiplier: 1.12,
    scoreMultiplier: 1.35,
    fireRateBonus: 1.0,
    accent: '#fb7185',
  },
  {
    id: 'overdrive',
    label: 'Nightmare',
    summary: '3 Hull · Swarm Surge · +75% Score',
    baseHp: 3,
    spawnMultiplier: 1.42,
    speedMultiplier: 1.24,
    scoreMultiplier: 1.75,
    fireRateBonus: 1.04,
    accent: '#c084fc',
  },
  {
    id: 'dynamic',
    label: 'Dynamic',
    summary: '5 Hull · Scales Enemy HP & Aggression on 30s+ High Combo',
    baseHp: 5,
    spawnMultiplier: 1.0,
    speedMultiplier: 1.0,
    scoreMultiplier: 1.0,
    fireRateBonus: 1.0,
    accent: '#10b981',
  },
];

export const DYNAMIC_HIGH_COMBO_THRESHOLD = 4;
export const DYNAMIC_STREAK_TRIGGER_SECONDS = 30;
export const DYNAMIC_ESCALATION_STEP_SECONDS = 15;
export const DYNAMIC_MAX_TIER = 4;

export interface DynamicDifficultyState {
  streakSeconds: number;
  tier: number;
  peakTier: number;
}

export interface DynamicDifficultyMultipliers {
  hpMultiplier: number;
  aggressionMultiplier: number;
  scoreMultiplier: number;
  hpBonusPct: number;
  aggressionBonusPct: number;
}

const DYNAMIC_TIER_TABLE: DynamicDifficultyMultipliers[] = [
  { hpMultiplier: 1.0, aggressionMultiplier: 1.0, scoreMultiplier: 1.0, hpBonusPct: 0, aggressionBonusPct: 0 },
  { hpMultiplier: 1.2, aggressionMultiplier: 1.18, scoreMultiplier: 1.25, hpBonusPct: 20, aggressionBonusPct: 18 },
  { hpMultiplier: 1.42, aggressionMultiplier: 1.36, scoreMultiplier: 1.5, hpBonusPct: 42, aggressionBonusPct: 36 },
  { hpMultiplier: 1.68, aggressionMultiplier: 1.54, scoreMultiplier: 1.75, hpBonusPct: 68, aggressionBonusPct: 54 },
  { hpMultiplier: 1.95, aggressionMultiplier: 1.72, scoreMultiplier: 2.0, hpBonusPct: 95, aggressionBonusPct: 72 },
];

export function createDynamicDifficultyState(): DynamicDifficultyState {
  return {
    streakSeconds: 0,
    tier: 0,
    peakTier: 0,
  };
}

export function getDynamicDifficultyMultipliers(tier: number): DynamicDifficultyMultipliers {
  const safeTier = Number.isFinite(tier)
    ? Math.max(0, Math.min(DYNAMIC_MAX_TIER, Math.floor(tier)))
    : 0;
  return DYNAMIC_TIER_TABLE[safeTier] || DYNAMIC_TIER_TABLE[0];
}

export function updateDynamicDifficulty(
  state: DynamicDifficultyState,
  combo: number,
  dt: number
): { state: DynamicDifficultyState; escalated: boolean; eased: boolean } {
  const clampedDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  if (combo >= DYNAMIC_HIGH_COMBO_THRESHOLD) {
    const nextStreak = state.streakSeconds + clampedDt;
    const computedTier =
      nextStreak > DYNAMIC_STREAK_TRIGGER_SECONDS
        ? Math.min(
            DYNAMIC_MAX_TIER,
            1 + Math.floor((nextStreak - DYNAMIC_STREAK_TRIGGER_SECONDS) / DYNAMIC_ESCALATION_STEP_SECONDS)
          )
        : state.tier;
    const nextTier = Math.max(state.tier, computedTier);
    const escalated = nextTier > state.tier;
    return {
      state: {
        streakSeconds: nextStreak,
        tier: nextTier,
        peakTier: Math.max(state.peakTier, nextTier),
      },
      escalated,
      eased: false,
    };
  }

  if (state.streakSeconds > 0 || state.tier > 0) {
    const nextTier = Math.max(0, state.tier - 1);
    return {
      state: {
        streakSeconds: 0,
        tier: nextTier,
        peakTier: state.peakTier,
      },
      escalated: false,
      eased: nextTier < state.tier,
    };
  }

  return { state, escalated: false, eased: false };
}

export function getDifficultyDef(difficulty: Difficulty): DifficultyDef {
  return DIFFICULTY_CATALOG.find((d) => d.id === difficulty) || DIFFICULTY_CATALOG[1];
}

export const DEFAULT_SKIN_CHALLENGE_ID: ChallengeId = 'stock_nightmare';
export const CHALLENGE_SKIN_ID: SkinId = 'solar_default';
export const CHALLENGE_DIFFICULTY: Difficulty = 'overdrive';
export const CHALLENGE_CLEAR_BONUS_POINTS = 5_000;

export interface FlightRunConfig {
  challengeId: ChallengeId | null;
  difficulty: Difficulty;
  skinId: SkinId;
}

export function getHardestDifficulty(): DifficultyDef {
  return getDifficultyDef(CHALLENGE_DIFFICULTY);
}

export function resolveFlightRunConfig(params: {
  challengeActive: boolean;
  difficulty: Difficulty;
  equippedSkin: SkinId;
}): FlightRunConfig {
  if (params.challengeActive) {
    return {
      challengeId: DEFAULT_SKIN_CHALLENGE_ID,
      difficulty: CHALLENGE_DIFFICULTY,
      skinId: CHALLENGE_SKIN_ID,
    };
  }
  return {
    challengeId: null,
    difficulty: params.difficulty,
    skinId: params.equippedSkin,
  };
}

export const LEVEL_CATALOG: LevelDef[] = [
  {
    id: 1,
    name: 'Sky Bastion',
    subtitle: 'Waves 1–3 · Solar Titan',
    startWave: 1,
    endWave: 3,
    bossKind: 'titan',
    bossName: 'SOLAR TITAN',
    accent: '#f59e0b',
    bgColor: '#0b111e',
    horizonColor: 'rgba(30, 41, 68, 0.48)',
    gridColor: 'rgba(148, 163, 184, 0.065)',
    mechanicLabel: 'Open Sky Arena',
  },
  {
    id: 2,
    name: 'Ember Foundry',
    subtitle: 'Waves 4–6 · Prism Empress',
    startWave: 4,
    endWave: 6,
    bossKind: 'empress',
    bossName: 'PRISM EMPRESS',
    accent: '#f97316',
    bgColor: '#130c14',
    horizonColor: 'rgba(92, 34, 24, 0.42)',
    gridColor: 'rgba(251, 146, 60, 0.075)',
    mechanicLabel: 'Thermal Boost Rings',
  },
  {
    id: 3,
    name: 'Void Citadel',
    subtitle: 'Waves 7–9 · Void Dreadnought',
    startWave: 7,
    endWave: 9,
    bossKind: 'dreadnought',
    bossName: 'VOID DREADNOUGHT',
    accent: '#38bdf8',
    bgColor: '#070c1a',
    horizonColor: 'rgba(24, 58, 96, 0.46)',
    gridColor: 'rgba(56, 189, 248, 0.075)',
    mechanicLabel: 'Astral Relay Pylons',
  },
];

export function getLevelById(levelId: LevelId): LevelDef {
  return LEVEL_CATALOG.find((l) => l.id === levelId) || LEVEL_CATALOG[0];
}

export function getLevelForWave(wave: number): LevelDef {
  if (wave >= 7) return LEVEL_CATALOG[2];
  if (wave >= 4) return LEVEL_CATALOG[1];
  return LEVEL_CATALOG[0];
}

export const UPGRADE_CATALOG: UpgradeDef[] = [
  {
    id: 'twin_cannon',
    name: 'Split Barrels',
    role: 'Primary Fire',
    effect: '+1 forward pulse bolt and +15% fire cadence',
    maxStacks: 3,
    accent: '#f59e0b',
  },
  {
    id: 'chain_dash',
    name: 'Razor Thruster',
    role: 'Solar Dash',
    effect: '-22% dash cooldown and +18 blade strike damage',
    maxStacks: 3,
    accent: '#38bdf8',
  },
  {
    id: 'reflect_aegis',
    name: 'Prism Foil',
    role: 'Deflection',
    effect: 'Dash reflections gain +50% speed & bonus damage',
    maxStacks: 3,
    accent: '#fb7185',
  },
  {
    id: 'overclock_wings',
    name: 'Swept Airfoil',
    role: 'Mobility',
    effect: '+14% flight speed and tighter banking response',
    maxStacks: 3,
    accent: '#34d399',
  },
  {
    id: 'solar_magnet',
    name: 'Gravity Scoop',
    role: 'Harvest',
    effect: '+75% shard pull range and +20% Nova charge gain',
    maxStacks: 3,
    accent: '#fbbf24',
  },
  {
    id: 'nova_capacitor',
    name: 'Flux Capacitor',
    role: 'Nova Burst',
    effect: '+25% bolt power and faster Nova recharge',
    maxStacks: 3,
    accent: '#f97316',
  },
  {
    id: 'hull_plating',
    name: 'Gilded Armor',
    role: 'Vitality',
    effect: '+1 max hull socket and repairs 2 hull sockets',
    maxStacks: 3,
    accent: '#e2e8f0',
  },
  {
    id: 'wingman_drone',
    name: 'Solar Wingman',
    role: 'Escort Bot',
    effect: 'Deploys an autonomous wingman fighter that targets hostiles',
    maxStacks: 2,
    accent: '#38bdf8',
  },
];

export function createInitialUpgrades(): Record<UpgradeId, number> {
  return {
    twin_cannon: 0,
    chain_dash: 0,
    reflect_aegis: 0,
    overclock_wings: 0,
    solar_magnet: 0,
    nova_capacitor: 0,
    hull_plating: 0,
    wingman_drone: 0,
  };
}

export function computePlayerStats(
  upgrades: Record<UpgradeId, number>,
  difficulty: Difficulty,
  skinId: SkinId = 'solar_default'
): PlayerStats {
  const diff = getDifficultyDef(difficulty);
  const skinPerks = getSkinById(skinId).perks;
  const cadetWingman = difficulty === 'cadet' ? 1 : 0;
  return {
    maxHp: diff.baseHp + upgrades.hull_plating + skinPerks.bonusHp,
    moveSpeed:
      395 * Math.pow(1.14, upgrades.overclock_wings) * skinPerks.moveSpeedMultiplier,
    fireRate:
      7.5 *
      diff.fireRateBonus *
      Math.pow(1.15, upgrades.twin_cannon) *
      skinPerks.fireRateMultiplier,
    projectileCount: 1 + upgrades.twin_cannon + skinPerks.bonusProjectiles,
    projectileDamage: Math.round(
      18 * Math.pow(1.25, upgrades.nova_capacitor) * skinPerks.damageMultiplier
    ),
    boltPierce: skinPerks.boltPierce,
    dashCooldown: Math.max(
      0.32,
      1.15 * Math.pow(0.78, upgrades.chain_dash) * skinPerks.dashCooldownMultiplier
    ),
    dashDamage: Math.round((48 + upgrades.chain_dash * 18) * skinPerks.dashDamageMultiplier),
    reflectMultiplier: 2.0 + upgrades.reflect_aegis * 0.6 + skinPerks.reflectBonus,
    reflectSweepBonus: skinPerks.reflectSweepBonus,
    magnetRadius:
      145 * Math.pow(1.75, upgrades.solar_magnet) * skinPerks.magnetMultiplier,
    novaChargeGain:
      1.0 +
      upgrades.solar_magnet * 0.2 +
      upgrades.nova_capacitor * 0.15 +
      skinPerks.novaChargeGainBonus,
    startingNovaCharge: skinPerks.startingNovaCharge,
    wingmanCount: Math.min(4, cadetWingman + upgrades.wingman_drone + skinPerks.bonusWingmen),
    hullRegenPerWave: skinPerks.hullRegenPerWave,
    invulnBonus: skinPerks.invulnBonus,
    hitboxReduction: skinPerks.hitboxReduction,
    homingStrength: skinPerks.homingStrength,
    threatHalo: skinPerks.threatHalo,
    aimSightline: skinPerks.aimSightline,
    emergencyAegis: skinPerks.emergencyAegis,
  };
}

export function pickUpgradeChoices(
  upgrades: Record<UpgradeId, number>,
  rng: () => number = Math.random
): UpgradeDef[] {
  const available = UPGRADE_CATALOG.filter((u) => upgrades[u.id] < u.maxStacks);
  const pool = [...available];
  const selected: UpgradeDef[] = [];
  while (selected.length < 3 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    selected.push(pool.splice(idx, 1)[0]);
  }
  return selected;
}

export type StandardEnemyKind = Exclude<EnemyKind, 'titan' | 'empress' | 'dreadnought'>;

export interface WavePlan {
  wave: number;
  levelId: LevelId;
  spawnBudget: number;
  spawnInterval: number;
  speedMultiplier: number;
  maxConcurrent: number;
  hasBoss: boolean;
  bossKind: 'titan' | 'empress' | 'dreadnought';
  weights: Record<StandardEnemyKind, number>;
}

export function buildWavePlan(wave: number, difficulty: Difficulty): WavePlan {
  const diff = getDifficultyDef(difficulty);
  const level = getLevelForWave(wave);
  const hasBoss = wave > 0 && wave % 3 === 0;
  const spawnBudget = Math.round((8 + wave * 3.8) * diff.spawnMultiplier);
  const intervalScale = difficulty === 'overdrive' ? 1.2 : difficulty === 'ace' ? 1.12 : difficulty === 'cadet' ? 0.9 : 1.0;
  const spawnInterval = Math.max(0.28, 1.12 - wave * 0.07) / intervalScale;
  const speedMultiplier = (1 + (wave - 1) * 0.055) * diff.speedMultiplier;
  const maxConcurrent = Math.min(26, Math.round((7 + wave * 2.0) * diff.spawnMultiplier));

  const weights: Record<StandardEnemyKind, number> = {
    skirmisher: Math.max(0.2, 0.72 - wave * 0.055),
    lancer: wave >= 2 ? Math.min(0.24, 0.14 + (wave - 1) * 0.025) : 0,
    bastion: wave >= 2 ? Math.min(0.2, 0.1 + (wave - 1) * 0.022) : 0,
    bomber: wave >= 2 ? Math.min(0.18, 0.08 + (wave - 1) * 0.02) : 0,
    weaver: wave >= 3 ? Math.min(0.2, 0.09 + (wave - 2) * 0.022) : 0,
    sniper: wave >= 3 ? Math.min(0.18, 0.08 + (wave - 2) * 0.02) : 0,
    warden: wave >= 4 ? Math.min(0.14, 0.06 + (wave - 3) * 0.018) : 0,
  };

  return {
    wave,
    levelId: level.id,
    spawnBudget,
    spawnInterval,
    speedMultiplier,
    maxConcurrent,
    hasBoss,
    bossKind: level.bossKind,
    weights,
  };
}

export function pickEnemyArchetype(
  plan: WavePlan,
  rng: () => number = Math.random
): StandardEnemyKind {
  const entries = Object.entries(plan.weights) as [StandardEnemyKind, number][];
  let total = 0;
  for (let i = 0; i < entries.length; i++) {
    total += entries[i][1];
  }
  let roll = rng() * total;
  for (let i = 0; i < entries.length; i++) {
    roll -= entries[i][1];
    if (roll <= 0) {
      return entries[i][0];
    }
  }
  return 'skirmisher';
}

export function calculateKillScore(
  basePoints: number,
  combo: number,
  difficulty: Difficulty = 'standard',
  dynamicTier = 0
): number {
  const clampedCombo = Math.max(1, Math.min(MAX_COMBO, Math.floor(combo)));
  const mult =
    difficulty === 'dynamic'
      ? getDynamicDifficultyMultipliers(dynamicTier).scoreMultiplier
      : getDifficultyDef(difficulty).scoreMultiplier;
  return Math.round(basePoints * clampedCombo * mult);
}

export function segmentCircleIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    const px = cx - x1;
    const py = cy - y1;
    return px * px + py * py <= r * r;
  }
  let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;
  const distX = cx - closestX;
  const distY = cy - closestY;
  return distX * distX + distY * distY <= r * r;
}

export function clampToArena(
  x: number,
  y: number,
  margin: number,
  arenaW = ARENA_WIDTH,
  arenaH = ARENA_HEIGHT
): { x: number; y: number; hitBoundary: boolean } {
  const halfW = arenaW * 0.5 - margin;
  const halfH = arenaH * 0.5 - margin;
  let nx = x;
  let ny = y;
  let hitBoundary = false;

  if (nx < -halfW) {
    nx = -halfW;
    hitBoundary = true;
  } else if (nx > halfW) {
    nx = halfW;
    hitBoundary = true;
  }

  if (ny < -halfH) {
    ny = -halfH;
    hitBoundary = true;
  } else if (ny > halfH) {
    ny = halfH;
    hitBoundary = true;
  }

  return { x: nx, y: ny, hitBoundary };
}

export const SKIN_CATALOG: SkinDef[] = [
  {
    id: 'solar_default',
    name: 'Solar Delta',
    tierLabel: 'Tier 1 · Standard Issue',
    cost: 0,
    description: 'Balanced delta interceptor in pearl hull and amber canopy trim.',
    primaryColor: '#f8fafc',
    accentColor: '#f59e0b',
    trailColor: '#38bdf8',
    boltColor: '#f8fafc',
    perks: {
      abilities: ['Standard Pulse Cannon & Thrusters'],
      accessibilities: ['Baseline Tactical HUD & Shard Pull'],
      bonusHp: 0,
      moveSpeedMultiplier: 1.0,
      fireRateMultiplier: 1.0,
      damageMultiplier: 1.0,
      bonusProjectiles: 0,
      boltPierce: 0,
      dashCooldownMultiplier: 1.0,
      dashDamageMultiplier: 1.0,
      reflectBonus: 0,
      magnetMultiplier: 1.0,
      novaChargeGainBonus: 0,
      startingNovaCharge: 40,
      bonusWingmen: 0,
      hullRegenPerWave: 0,
      invulnBonus: 0,
      reflectSweepBonus: 0,
      hitboxReduction: 0,
      homingStrength: 0,
      threatHalo: false,
      aimSightline: false,
      emergencyAegis: false,
    },
  },
  {
    id: 'cobalt_interceptor',
    name: 'Cobalt Lance',
    tierLabel: 'Tier 2 · MK-II Interceptor',
    cost: 2_500,
    description: 'Forward-swept twin-prong striker forged in frost slate and sky ion.',
    primaryColor: '#e0f2fe',
    accentColor: '#38bdf8',
    trailColor: '#38bdf8',
    boltColor: '#7dd3fc',
    perks: {
      abilities: [
        'Cryo Thrusters (+8% Flight Speed & +10% Fire Rate)',
        'Quick-Cycle Dash (-10% Dash Cooldown)',
      ],
      accessibilities: [
        'Extended Shard Magnet (+20% Pull Range)',
        'Grace Buffer (+0.10s Post-Hit Invulnerability)',
      ],
      bonusHp: 0,
      moveSpeedMultiplier: 1.08,
      fireRateMultiplier: 1.1,
      damageMultiplier: 1.04,
      bonusProjectiles: 0,
      boltPierce: 0,
      dashCooldownMultiplier: 0.9,
      dashDamageMultiplier: 1.08,
      reflectBonus: 0.15,
      magnetMultiplier: 1.2,
      novaChargeGainBonus: 0.08,
      startingNovaCharge: 45,
      bonusWingmen: 0,
      hullRegenPerWave: 0,
      invulnBonus: 0.1,
      reflectSweepBonus: 6,
      hitboxReduction: 0,
      homingStrength: 0,
      threatHalo: false,
      aimSightline: false,
      emergencyAegis: false,
    },
  },
  {
    id: 'crimson_viper',
    name: 'Crimson Viper',
    tierLabel: 'Tier 3 · MK-III Assault',
    cost: 12_000,
    description: 'Split-wing razor stiletto with twin afterburners and crimson fangs.',
    primaryColor: '#ffe4e6',
    accentColor: '#f43f5e',
    trailColor: '#fb7185',
    boltColor: '#fda4af',
    perks: {
      abilities: [
        'Crimson Fangs (+14% Bolt Damage & +15% Fire Rate)',
        'Razor Dash Strike (+18% Dash Damage & -14% Cooldown)',
        'Pre-Charged Reactor (Starts Flights at 55% Nova)',
      ],
      accessibilities: [
        'Light Aim Guidance (Bolts Gently Track Targets)',
        'Wide Parry Sweep (+12px Dash Reflect Arc)',
        'Magnetic Pull (+35% Radius) & +0.16s Grace Frames',
      ],
      bonusHp: 0,
      moveSpeedMultiplier: 1.11,
      fireRateMultiplier: 1.15,
      damageMultiplier: 1.14,
      bonusProjectiles: 0,
      boltPierce: 0,
      dashCooldownMultiplier: 0.86,
      dashDamageMultiplier: 1.18,
      reflectBonus: 0.3,
      magnetMultiplier: 1.35,
      novaChargeGainBonus: 0.15,
      startingNovaCharge: 55,
      bonusWingmen: 0,
      hullRegenPerWave: 0,
      invulnBonus: 0.16,
      reflectSweepBonus: 12,
      hitboxReduction: 1,
      homingStrength: 1.5,
      threatHalo: false,
      aimSightline: false,
      emergencyAegis: false,
    },
  },
  {
    id: 'emerald_warden',
    name: 'Jade Bastion',
    tierLabel: 'Tier 4 · MK-IV Heavy',
    cost: 45_000,
    description: 'Armored hexagonal gunship clad in obsidian emerald and gilded ribs.',
    primaryColor: '#ecfdf5',
    accentColor: '#10b981',
    trailColor: '#34d399',
    boltColor: '#6ee7b7',
    perks: {
      abilities: [
        'Bastion Plating (+1 Max Hull & +18% Bolt Damage)',
        'Wave Auto-Mender (+1 Hull Repaired Every Wave Clear)',
        'Counter-Foil (+0.5x Reflect Multiplier & +25% Nova Gain)',
        'Overcharged Reactor (Starts Flights at 65% Nova)',
      ],
      accessibilities: [
        'Precision Aim Sightline (Forward Targeting Guide)',
        'Moderate Homing Guidance on All Bolts',
        'Sanctuary Magnet (+55% Pull) & +18px Parry Sweep',
        'Forgiving Armor (-1.5px Hitbox & +0.24s Grace Frames)',
      ],
      bonusHp: 1,
      moveSpeedMultiplier: 1.14,
      fireRateMultiplier: 1.18,
      damageMultiplier: 1.18,
      bonusProjectiles: 0,
      boltPierce: 0,
      dashCooldownMultiplier: 0.82,
      dashDamageMultiplier: 1.25,
      reflectBonus: 0.5,
      magnetMultiplier: 1.55,
      novaChargeGainBonus: 0.25,
      startingNovaCharge: 65,
      bonusWingmen: 0,
      hullRegenPerWave: 1,
      invulnBonus: 0.24,
      reflectSweepBonus: 18,
      hitboxReduction: 1.5,
      homingStrength: 2.3,
      threatHalo: false,
      aimSightline: true,
      emergencyAegis: false,
    },
  },
  {
    id: 'void_phantom',
    name: 'Astral Wraith',
    tierLabel: 'Tier 5 · MK-V Stealth',
    cost: 180_000,
    description: 'Crescent stealth scythe wing with phase-violet plasma emitters.',
    primaryColor: '#f3e8ff',
    accentColor: '#a855f7',
    trailColor: '#c084fc',
    boltColor: '#d8b4fe',
    perks: {
      abilities: [
        'Phase-Piercing Bolts (Pierce +1 · +26% Damage & +24% Rate)',
        'Astral Escort (+1 Autonomous Wingman Drone from Wave 1)',
        'Blink Thrusters (+18% Speed · -24% Dash CD · +40% Dash Strike)',
        'Void Capacitor (Starts at 80% Nova · +40% Charge Gain)',
        'Wraith Plating (+1 Max Hull & +1 Hull Repair per Wave)',
      ],
      accessibilities: [
        'Strong Smart-Tracking Guidance on Pulse Bolts',
        'Threat Proximity Halo (Alerts Close-Range Dangers)',
        'Laser Sightline Guide for Crisp Aim Alignment',
        'Wide-Field Shard Magnet (+85% Pull) & +26px Parry Sweep',
        'Phantom Evade (-2px Hitbox & +0.32s Grace Frames)',
      ],
      bonusHp: 1,
      moveSpeedMultiplier: 1.18,
      fireRateMultiplier: 1.24,
      damageMultiplier: 1.26,
      bonusProjectiles: 0,
      boltPierce: 1,
      dashCooldownMultiplier: 0.76,
      dashDamageMultiplier: 1.4,
      reflectBonus: 0.8,
      magnetMultiplier: 1.85,
      novaChargeGainBonus: 0.4,
      startingNovaCharge: 80,
      bonusWingmen: 1,
      hullRegenPerWave: 1,
      invulnBonus: 0.32,
      reflectSweepBonus: 26,
      hitboxReduction: 2,
      homingStrength: 3.4,
      threatHalo: true,
      aimSightline: true,
      emergencyAegis: false,
    },
  },
  {
    id: 'celestial_sovereign',
    name: 'Celestial Sovereign',
    tierLabel: 'Tier 6 · 1M Apex Masterwork',
    cost: 1_000_000,
    description:
      'Imperial seraph chassis with articulated floating golden wingblades, rotating solar halo, and starlight core.',
    primaryColor: '#fffbeb',
    accentColor: '#fbbf24',
    trailColor: '#fbbf24',
    boltColor: '#fef08a',
    perks: {
      abilities: [
        'Dual Seraph Escort (+2 Autonomous Wingmen from Wave 1)',
        'Imperial Twin-Core Cannon (+1 Extra Bolt · Pierce +2 · +40% Damage)',
        'Solar Halo Overdrive (+32% Fire Rate · +24% Flight Speed)',
        'Zero-Lag Sun Dash (-35% Cooldown · +65% Strike · +1.2x Reflect)',
        'Full Nova Ignition (Launches at 100% Ready · +65% Nova Gain)',
        'Sovereign Vitality (+2 Max Hull & +2 Hull Repaired Every Wave)',
      ],
      accessibilities: [
        'Solar Aegis Shockwave (Clears Nearby Hostile Fire on Hit)',
        'Imperial Smart-Lock Homing on All Fired Bolts',
        '2.5x Arena Shard & Repair Vacuum Magnet',
        'Ultra-Forgiving Margin (-3px Hitbox & +0.45s Grace Frames)',
        'Massive +38px Solar Dash Deflection Aura',
        'High-Contrast Aim Sightline & 360° Threat Proximity Halo',
      ],
      bonusHp: 2,
      moveSpeedMultiplier: 1.24,
      fireRateMultiplier: 1.32,
      damageMultiplier: 1.4,
      bonusProjectiles: 1,
      boltPierce: 2,
      dashCooldownMultiplier: 0.65,
      dashDamageMultiplier: 1.65,
      reflectBonus: 1.2,
      magnetMultiplier: 2.5,
      novaChargeGainBonus: 0.65,
      startingNovaCharge: 100,
      bonusWingmen: 2,
      hullRegenPerWave: 2,
      invulnBonus: 0.45,
      reflectSweepBonus: 38,
      hitboxReduction: 3,
      homingStrength: 5.0,
      threatHalo: true,
      aimSightline: true,
      emergencyAegis: true,
    },
  },
];

export const VALID_SKIN_IDS = new Set<SkinId>(SKIN_CATALOG.map((s) => s.id));

export function getSkinById(skinId: SkinId | string | undefined | null): SkinDef {
  return SKIN_CATALOG.find((s) => s.id === skinId) || SKIN_CATALOG[0];
}

export function getSpendablePoints(progress: PlayerProgress): number {
  const uniqueOwned = new Set<SkinId>(progress.ownedSkins || ['solar_default']);
  let spent = 0;
  for (const id of uniqueOwned) {
    spent += getSkinById(id).cost;
  }
  return Math.max(0, Math.floor(progress.stats.lifetimePoints || 0) - spent);
}


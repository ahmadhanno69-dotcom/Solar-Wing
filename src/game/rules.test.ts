import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  CHALLENGE_CLEAR_BONUS_POINTS,
  CHALLENGE_DIFFICULTY,
  CHALLENGE_SKIN_ID,
  DEFAULT_SKIN_CHALLENGE_ID,
  DIFFICULTY_CATALOG,
  DYNAMIC_MAX_TIER,
  SKIN_CATALOG,
  buildWavePlan,
  calculateKillScore,
  clampToArena,
  computePlayerStats,
  createDynamicDifficultyState,
  createInitialUpgrades,
  getDynamicDifficultyMultipliers,
  getHardestDifficulty,
  getLevelForWave,
  getSkinById,
  getSpendablePoints,
  pickEnemyArchetype,
  pickUpgradeChoices,
  resolveFlightRunConfig,
  segmentCircleIntersect,
  updateDynamicDifficulty,
} from './rules';
import { ParticlePool, ProjectilePool, SpatialGrid } from './pools';
import {
  ACHIEVEMENT_CATALOG,
  createEmptyProgress,
  evaluateAchievements,
  getWholeGameCompletion,
  mergePlayerProgress,
  sanitizeMatchHistory,
  sanitizeProgress,
} from './achievements';
import {
  COSMIC_ENVIRONMENTS,
  CosmicEnvironmentSelector,
  selectCosmicEnvironment,
  selectEnvironmentForWave,
} from './cosmicEnvironments';
import {
  advanceDailyMissions,
  createDailyMissionState,
  getDailyMissionsForDate,
  getMissionDefById,
  mergeDailyMissionStates,
  sanitizeDailyMissionState,
} from './missions';
import {
  DEFAULT_KEYBINDINGS,
  assignKeybinding,
  formatKeyCodeLabel,
  formatMovementSummary,
  formatShortHudKey,
  sanitizeKeybindings,
} from './controls';
import {
  BUILT_IN_TRACKS,
  DEFAULT_AUDIO_PREFS,
  DEFAULT_DOCK_EXPANDED_HEIGHT,
  DEFAULT_DOCK_WIDTH,
  DEFAULT_MUSIC_DOCK_PREFS,
  MAX_DOCK_WIDTH,
  MIN_DOCK_WIDTH,
  clampDockGeometry,
  formatDurationMs,
  getMusicTrackForState,
  mergeSavedSpotifyPlaylists,
  parseMusicPlaylistInput,
  parseSpotifyPlaylistInput,
  parseYouTubeMusicInput,
  sanitizeAudioPrefs,
  sanitizeMusicDockPrefs,
  sanitizeOfflineTrackMeta,
  sanitizeSavedSpotifyPlaylist,
  stepPlaylistTrackIndex,
} from './musicCatalog';
import crypto from 'node:crypto';
import {
  PILOT_SESSION_COOKIE,
  buildClearedPartitionedCookie,
  buildPartitionedSessionCookie,
  parseCookieHeader,
  signPilotToken,
  verifyMutationOriginOrHeader,
  verifyPilotToken,
} from '../server/authHelpers';

test('evaluateAchievements unlocks milestones including sector and nightmare tiers', () => {
  const prog = createEmptyProgress();
  prog.stats.totalEnemiesDefeated = 10;
  prog.stats.perfectWaveClears = 1;
  prog.stats.clearedLevels = [1, 2, 3];
  prog.stats.overdriveVictories = 1;
  const res = evaluateAchievements(prog, '2026-11-25T10:00:00.000Z');
  assert.ok(res.progress.unlocked.first_blood);
  assert.ok(res.progress.unlocked.perfect_wave_1);
  assert.ok(res.progress.unlocked.sector_triumph);
  assert.ok(res.progress.unlocked.nightmare_ace);
  assert.equal(res.progress.unlocked.century_ace, undefined);
});

test('mergePlayerProgress monotonically preserves max stats, cleared levels, unlocks, and top 3 match winners', () => {
  const local = createEmptyProgress();
  local.stats.totalEnemiesDefeated = 18;
  local.stats.bestScore = 2400;
  local.stats.perfectWaveClears = 2;
  local.stats.clearedLevels = [1];
  local.matchHistory = [
    {
      id: 'm1',
      winner: 'PilotOne',
      winnerType: 'pilot',
      score: 2400,
      difficulty: 'standard',
      levelId: 1,
      levelName: 'Sky Bastion',
      wave: 3,
      outcome: 'victory',
      recordedAt: '2026-11-25T09:00:00.000Z',
    },
    {
      id: 'm2',
      winner: 'Solar Titan',
      winnerType: 'bot',
      score: 1200,
      difficulty: 'ace',
      levelId: 1,
      levelName: 'Sky Bastion',
      wave: 3,
      outcome: 'defeat',
      recordedAt: '2026-11-25T08:00:00.000Z',
    },
  ];

  const remote = createEmptyProgress();
  remote.stats.totalEnemiesDefeated = 12;
  remote.stats.bestScore = 4100;
  remote.stats.totalShotsReflected = 30;
  remote.stats.clearedLevels = [2];
  remote.matchHistory = [
    {
      id: 'm3',
      winner: 'PilotOne',
      winnerType: 'pilot',
      score: 4100,
      difficulty: 'ace',
      levelId: 2,
      levelName: 'Ember Foundry',
      wave: 6,
      outcome: 'victory',
      recordedAt: '2026-11-25T10:00:00.000Z',
    },
    {
      id: 'm4',
      winner: 'PilotOne',
      winnerType: 'pilot',
      score: 1900,
      difficulty: 'cadet',
      levelId: 1,
      levelName: 'Sky Bastion',
      wave: 3,
      outcome: 'victory',
      recordedAt: '2026-11-25T07:00:00.000Z',
    },
  ];

  const merged = mergePlayerProgress(
    evaluateAchievements(local, '2026-11-25T09:00:00.000Z').progress,
    evaluateAchievements(remote, '2026-11-25T10:00:00.000Z').progress
  );

  assert.equal(merged.stats.totalEnemiesDefeated, 18);
  assert.equal(merged.stats.bestScore, 4100);
  assert.equal(merged.stats.perfectWaveClears, 2);
  assert.equal(merged.stats.totalShotsReflected, 30);
  assert.deepEqual(merged.stats.clearedLevels, [1, 2]);
  assert.equal(merged.matchHistory.length, 3);
  assert.equal(merged.matchHistory[0].id, 'm3');
  assert.equal(merged.matchHistory[1].id, 'm1');
  assert.equal(merged.matchHistory[2].id, 'm2');
  assert.ok(merged.unlocked.first_blood);
  assert.ok(merged.unlocked.perfect_wave_1);
  assert.ok(merged.unlocked.reflect_25);
});

test('sanitizeProgress and sanitizeMatchHistory clamp malformed values and keep max 3 winners', () => {
  const clean = sanitizeProgress({
    stats: { totalEnemiesDefeated: -50, highestCombo: 99, bestScore: 'bad', clearedLevels: [1, 9, 3] },
    unlocked: { fake_id: 'nope', first_blood: '2026-11-25T10:00:00.000Z' },
    matchHistory: [
      { id: 'a', winner: 'Ace\u0007', score: 900, difficulty: 'overdrive', levelId: 3, recordedAt: '2026-11-25T01:00:00Z' },
      { id: 'b', winner: 'Bob', score: -20, difficulty: 'invalid', levelId: 99, recordedAt: '2026-11-25T02:00:00Z' },
      { id: 'c', winner: 'Cara', score: 1500, difficulty: 'cadet', levelId: 1, recordedAt: '2026-11-25T03:00:00Z' },
      { id: 'd', winner: 'Dan', score: 2500, difficulty: 'ace', levelId: 2, recordedAt: '2026-11-25T04:00:00Z' },
    ],
  });
  assert.equal(clean.stats.totalEnemiesDefeated, 0);
  assert.equal(clean.stats.highestCombo, 8);
  assert.equal(clean.stats.bestScore, 0);
  assert.deepEqual(clean.stats.clearedLevels, [1, 3]);
  assert.ok(clean.unlocked.first_blood);
  assert.equal((clean.unlocked as Record<string, unknown>).fake_id, undefined);
  assert.equal(clean.matchHistory.length, 3);
  assert.equal(clean.matchHistory[0].id, 'd');
  assert.equal(sanitizeMatchHistory('bad').length, 0);
});

test('calculateKillScore multiplies base points by clamped combo and difficulty multiplier', () => {
  assert.equal(calculateKillScore(100, 1, 'standard'), 100);
  assert.equal(calculateKillScore(100, 4, 'standard'), 400);
  assert.equal(calculateKillScore(100, 15, 'standard'), 800); // clamped to MAX_COMBO=8
  assert.equal(calculateKillScore(50, 0, 'standard'), 50); // minimum combo 1
  assert.ok(calculateKillScore(100, 2, 'overdrive') > calculateKillScore(100, 2, 'ace'));
});

test('computePlayerStats scales 4 difficulties and wingman_drone upgrade cleanly', () => {
  const upgrades = createInitialUpgrades();
  const cadet = computePlayerStats(upgrades, 'cadet');
  const standard = computePlayerStats(upgrades, 'standard');
  const overdrive = computePlayerStats(upgrades, 'overdrive');

  assert.equal(cadet.maxHp, 6);
  assert.equal(cadet.wingmanCount, 1);
  assert.equal(standard.maxHp, 5);
  assert.equal(standard.wingmanCount, 0);
  assert.equal(overdrive.maxHp, 3);

  upgrades.twin_cannon = 2;
  upgrades.chain_dash = 3;
  upgrades.hull_plating = 2;
  upgrades.wingman_drone = 2;
  const upgraded = computePlayerStats(upgrades, 'ace');
  assert.equal(upgraded.maxHp, 4 + 2);
  assert.equal(upgraded.projectileCount, 3);
  assert.equal(upgraded.wingmanCount, 2);
  assert.ok(upgraded.dashCooldown >= 0.42);
  assert.ok(upgraded.dashDamage > standard.dashDamage);
});

test('pickUpgradeChoices returns up to 3 unique un-maxed upgrades', () => {
  const upgrades = createInitialUpgrades();
  const choices = pickUpgradeChoices(upgrades, () => 0.25);
  assert.equal(choices.length, 3);
  const ids = new Set(choices.map((c) => c.id));
  assert.equal(ids.size, 3);
});

test('buildWavePlan maps 3 levels, distinct bosses, 4 difficulties, and new enemy bots', () => {
  const w1 = buildWavePlan(1, 'standard');
  const w3 = buildWavePlan(3, 'standard');
  const w6 = buildWavePlan(6, 'ace');
  const w9 = buildWavePlan(9, 'overdrive');

  assert.equal(w1.hasBoss, false);
  assert.equal(w3.hasBoss, true);
  assert.equal(w3.bossKind, 'titan');
  assert.equal(w6.bossKind, 'empress');
  assert.equal(w9.bossKind, 'dreadnought');
  assert.equal(getLevelForWave(1).id, 1);
  assert.equal(getLevelForWave(5).id, 2);
  assert.equal(getLevelForWave(8).id, 3);
  assert.ok(w9.weights.warden > 0);
  assert.ok(w6.weights.sniper > 0);
  assert.ok(w6.weights.bomber > 0);
  assert.ok(w9.spawnBudget > w6.spawnBudget);

  const kind = pickEnemyArchetype(w1, () => 0.1);
  assert.equal(kind, 'skirmisher');
});

test('segmentCircleIntersect detects dash blade hits accurately', () => {
  assert.equal(segmentCircleIntersect(0, 0, 100, 0, 50, 10, 15), true);
  assert.equal(segmentCircleIntersect(0, 0, 100, 0, 50, 40, 15), false);
  assert.equal(segmentCircleIntersect(10, 10, 10, 10, 12, 12, 5), true);
});

test('clampToArena keeps entities inside bounds and flags boundary hits', () => {
  const inside = clampToArena(0, 0, 20);
  assert.equal(inside.hitBoundary, false);
  assert.equal(inside.x, 0);

  const outside = clampToArena(ARENA_WIDTH, -ARENA_HEIGHT, 20);
  assert.equal(outside.hitBoundary, true);
  assert.equal(outside.x, ARENA_WIDTH * 0.5 - 20);
  assert.equal(outside.y, -(ARENA_HEIGHT * 0.5 - 20));
});

test('ParticlePool and ProjectilePool wrap cleanly at capacity without leaking', () => {
  const particles = new ParticlePool(4);
  for (let i = 0; i < 6; i++) {
    particles.spawn(i, i, 1, 1, 1, 2, 0, '#fff');
  }
  assert.equal(particles.items.filter((p) => p.active).length, 4);
  assert.equal(particles.items[0].x, 4);

  const projectiles = new ProjectilePool(3);
  projectiles.spawn(true, 1, 0, 0, 0, 5, 10, 1, '#fff');
  projectiles.spawn(true, 2, 0, 0, 0, 5, 10, 1, '#fff');
  projectiles.spawn(true, 3, 0, 0, 0, 5, 10, 1, '#fff');
  projectiles.items[1].active = false;
  projectiles.spawn(true, 99, 0, 0, 0, 5, 10, 1, '#fff');
  assert.equal(projectiles.items[1].x, 99);
});

test('SpatialGrid returns nearby entity indices accurately', () => {
  const grid = new SpatialGrid(1000, 1000, 100);
  grid.insert(0, -10, -10);
  grid.insert(1, 20, 20);
  grid.insert(2, 400, 400);

  const found: number[] = [];
  grid.queryRadius(0, 0, 60, found);
  assert.ok(found.includes(0));
  assert.ok(found.includes(1));
  assert.ok(!found.includes(2));
});

test('SKIN_CATALOG places Celestial Sovereign as final 1,000,000-point skin and spendable points track cleanly', () => {
  const finalSkin = SKIN_CATALOG[SKIN_CATALOG.length - 1];
  assert.equal(finalSkin.id, 'celestial_sovereign');
  assert.equal(finalSkin.cost, 1_000_000);
  assert.equal(getSkinById('celestial_sovereign').cost, 1_000_000);

  const prog = createEmptyProgress();
  prog.stats.lifetimePoints = 15_000;
  assert.equal(getSpendablePoints(prog), 15_000);

  prog.ownedSkins = ['solar_default', 'cobalt_interceptor'];
  assert.equal(getSpendablePoints(prog), 12_500);

  const other = createEmptyProgress();
  other.stats.lifetimePoints = 1_020_000;
  other.ownedSkins = ['solar_default', 'celestial_sovereign'];
  other.equippedSkin = 'celestial_sovereign';
  other.updatedAt = '2026-11-28T01:00:00.000Z';

  const merged = mergePlayerProgress(prog, other);
  assert.ok(merged.ownedSkins.includes('cobalt_interceptor'));
  assert.ok(merged.ownedSkins.includes('celestial_sovereign'));
  assert.equal(merged.equippedSkin, 'celestial_sovereign');
  assert.equal(getSpendablePoints(merged), 1_020_000 - 2_500 - 1_000_000);

  const sanitized = sanitizeProgress({
    stats: { lifetimePoints: 500, closeCalls: 4 },
    ownedSkins: ['solar_default', 'fake_skin'],
    equippedSkin: 'celestial_sovereign', // not owned -> fallback
  });
  assert.deepEqual(sanitized.ownedSkins, ['solar_default']);
  assert.equal(sanitized.equippedSkin, 'solar_default');
  assert.equal(sanitized.stats.closeCalls, 4);
});

test('CosmicEnvironmentSelector provides 8 distinct cosmic backgrounds and cycles by level ID and waves', () => {
  assert.equal(COSMIC_ENVIRONMENTS.length, 8);
  const ids = new Set(COSMIC_ENVIRONMENTS.map((e) => e.id));
  const landmarks = new Set(COSMIC_ENVIRONMENTS.map((e) => e.celestialKind));
  assert.equal(ids.size, 8);
  assert.equal(landmarks.size, 8);

  assert.equal(selectCosmicEnvironment(1).id, 'solar_corona');
  assert.equal(selectCosmicEnvironment(2).id, 'crimson_nebula');
  assert.equal(selectCosmicEnvironment(3).id, 'astral_rift');
  assert.equal(selectCosmicEnvironment(4).id, 'emerald_aurora');
  assert.equal(selectCosmicEnvironment(5).id, 'supernova_remnant');
  assert.equal(selectCosmicEnvironment(6).id, 'amethyst_quasar');
  assert.equal(selectCosmicEnvironment(7).id, 'binary_eclipse');
  assert.equal(selectCosmicEnvironment(8).id, 'glacial_void');
  // Wraps cleanly back to solar_corona at level 9
  assert.equal(selectCosmicEnvironment(9).id, 'solar_corona');

  assert.equal(selectEnvironmentForWave(1).id, 'solar_corona');
  assert.equal(selectEnvironmentForWave(4).id, 'crimson_nebula');
  assert.equal(selectEnvironmentForWave(8).id, 'astral_rift');
  assert.equal(selectEnvironmentForWave(10).id, 'emerald_aurora');
  assert.equal(selectEnvironmentForWave(13).id, 'supernova_remnant');
  assert.equal(selectEnvironmentForWave(25).id, 'solar_corona');

  const selector = new CosmicEnvironmentSelector(1);
  assert.equal(selector.getActiveEnvironment().id, 'solar_corona');
  selector.setLevel(2, false);
  assert.equal(selector.getActiveEnvironment().id, 'crimson_nebula');
  selector.setEnvironment('amethyst_quasar', true);
  assert.equal(selector.getActiveEnvironment().id, 'amethyst_quasar');
  selector.cycleNext(true);
  assert.equal(selector.getActiveEnvironment().id, 'binary_eclipse');
  selector.cycleNext(true);
  assert.equal(selector.getActiveEnvironment().id, 'glacial_void');
  selector.cycleNext(true);
  assert.equal(selector.getActiveEnvironment().id, 'solar_corona');
});

test('ACHIEVEMENT_CATALOG defines 51 core milestones (including Stock Nightmare challenge & almost-impossible) plus Youve Didi It whole-game finale', () => {
  assert.equal(ACHIEVEMENT_CATALOG.length, 52);
  const ids = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
  assert.equal(ids.size, 52);

  const mythicOnes = ACHIEVEMENT_CATALOG.filter((a) => a.mythic);
  assert.equal(mythicOnes.length, 1);
  assert.equal(mythicOnes[0].id, 'impossible_nightmare_100');
  assert.equal(mythicOnes[0].target, 100);

  const challengeAch = ACHIEVEMENT_CATALOG.find((a) => a.id === 'stock_nightmare_challenge');
  assert.ok(challengeAch);
  assert.equal(challengeAch.title, 'Stock Nightmare');
  assert.equal(challengeAch.challenge, true);
  assert.equal(challengeAch.target, 1);

  const youveDef = ACHIEVEMENT_CATALOG.find((a) => a.id === 'youve_didi_it');
  assert.ok(youveDef);
  assert.equal(youveDef.title, 'Youve Didi It');
  assert.equal(youveDef.target, 51);

  const p99 = createEmptyProgress();
  p99.stats.overdriveVictories = 99;
  p99.stats.stockNightmareVictories = 1;
  const r99 = evaluateAchievements(p99, '2026-11-30T00:00:00.000Z');
  assert.equal(Boolean(r99.progress.unlocked.impossible_nightmare_100), false);
  assert.equal(Boolean(r99.progress.unlocked.nightmare_ace), true);
  assert.equal(Boolean(r99.progress.unlocked.stock_nightmare_challenge), true);
  assert.equal(Boolean(r99.progress.unlocked.youve_didi_it), false);

  const partialCompletion = getWholeGameCompletion(r99.progress);
  assert.equal(partialCompletion.target, 51);
  assert.ok(partialCompletion.current > 0 && partialCompletion.current < 51);
  assert.equal(partialCompletion.unlocked, false);

  // Unlocking 50 of 51 must NOT unlock Youve Didi It yet
  const p50 = createEmptyProgress();
  const others = ACHIEVEMENT_CATALOG.filter((a) => a.id !== 'youve_didi_it');
  assert.equal(others.length, 51);
  for (const a of others.slice(0, 50)) {
    p50.unlocked[a.id] = '2026-11-30T00:00:00.000Z';
  }
  const r50 = evaluateAchievements(p50, '2026-11-30T00:00:00.000Z');
  assert.equal(Boolean(r50.progress.unlocked.youve_didi_it), false);
  assert.equal(getWholeGameCompletion(r50.progress).percent, 98);

  // Unlocking all 51 other achievements unlocks Youve Didi It
  const p51 = createEmptyProgress();
  for (const a of others) {
    p51.unlocked[a.id] = '2026-11-30T00:00:00.000Z';
  }
  const r51 = evaluateAchievements(p51, '2026-11-30T00:00:00.000Z');
  assert.equal(Boolean(r51.progress.unlocked.youve_didi_it), true);
  assert.equal(getWholeGameCompletion(r51.progress).percent, 100);
  assert.equal(getWholeGameCompletion(r51.progress).unlocked, true);

  const p100 = createEmptyProgress();
  p100.stats.overdriveVictories = 100;
  const r100 = evaluateAchievements(p100, '2026-11-30T00:00:00.000Z');
  assert.equal(Boolean(r100.progress.unlocked.impossible_nightmare_100), true);
});

test('Daily mission system deterministically generates 3 tasks per UTC day, tracks progress, awards bonus once, and rolls over', () => {
  const dateKey = '2026-11-30';
  const defs = getDailyMissionsForDate(dateKey);
  assert.equal(defs.length, 3);
  assert.deepEqual(
    defs.map((d) => d.id),
    getDailyMissionsForDate(dateKey).map((d) => d.id)
  );

  let state = createDailyMissionState(dateKey);
  assert.equal(state.missions.length, 3);

  // Advance every matching task type to completion
  let totalBonus = 0;
  for (const def of defs) {
    const step1 = advanceDailyMissions(
      state,
      def.taskType === 'peak_combo'
        ? { kind: 'peak_combo', value: def.target }
        : { kind: def.taskType, amount: def.target },
      dateKey
    );
    state = step1.state;
    totalBonus += step1.bonusPointsAwarded;
    assert.equal(step1.newlyCompleted.some((d) => d.id === def.id), true);

    // Repeating event must not award bonus points twice
    const repeat = advanceDailyMissions(
      state,
      def.taskType === 'peak_combo'
        ? { kind: 'peak_combo', value: def.target }
        : { kind: def.taskType, amount: 5 },
      dateKey
    );
    assert.equal(repeat.bonusPointsAwarded, 0);
    assert.equal(repeat.newlyCompleted.length, 0);
  }

  const expectedBonus = defs.reduce((sum, d) => sum + d.rewardPoints, 0);
  assert.equal(totalBonus, expectedBonus);

  // Merge preserves higher progress and rewarded flag for same day
  const partial = createDailyMissionState(dateKey);
  partial.missions[0].progress = 1;
  const merged = mergeDailyMissionStates(partial, state, dateKey);
  assert.equal(merged.missions[0].completed, true);
  assert.equal(merged.missions[0].rewarded, true);

  // Rolling to next day resets missions cleanly
  const rolled = sanitizeDailyMissionState(state, '2026-12-01');
  assert.equal(rolled.dateKey, '2026-12-01');
  assert.equal(rolled.missions.every((m) => m.progress === 0 && !m.completed && !m.rewarded), true);
  assert.ok(getMissionDefById(rolled.missions[0].id));
});

test('Dynamic Difficulty escalates enemy HP and aggression after >30s of high combo and eases when combo drops', () => {
  const dynamicDef = DIFFICULTY_CATALOG.find((d) => d.id === 'dynamic');
  assert.ok(dynamicDef);
  assert.equal(dynamicDef.label, 'Dynamic');

  let state = createDynamicDifficultyState();
  assert.equal(state.tier, 0);

  // Just under 30s with high combo (x4+) must remain at Tier 0
  const before30 = updateDynamicDifficulty(state, 4, 29.5);
  state = before30.state;
  assert.equal(state.tier, 0);
  assert.equal(before30.escalated, false);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).hpMultiplier, 1.0);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).aggressionMultiplier, 1.0);

  // Crossing >30s escalates to Tier 1 (+20% HP, +18% Aggression)
  const at31 = updateDynamicDifficulty(state, 4, 1.5);
  state = at31.state;
  assert.equal(at31.escalated, true);
  assert.equal(state.tier, 1);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).hpMultiplier, 1.2);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).aggressionMultiplier, 1.18);
  assert.equal(calculateKillScore(100, 4, 'dynamic', 0), 400);
  assert.equal(calculateKillScore(100, 4, 'dynamic', 1), 500);

  // Sustaining past 45s escalates to Tier 2 (+42% HP, +36% Aggression)
  const at46 = updateDynamicDifficulty(state, 5, 15);
  state = at46.state;
  assert.equal(at46.escalated, true);
  assert.equal(state.tier, 2);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).hpMultiplier, 1.42);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).aggressionMultiplier, 1.36);

  // Sustaining long enough caps cleanly at DYNAMIC_MAX_TIER (4)
  state = updateDynamicDifficulty(state, 6, 45).state;
  assert.equal(state.tier, DYNAMIC_MAX_TIER);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).hpMultiplier, 1.95);
  assert.equal(getDynamicDifficultyMultipliers(state.tier).aggressionMultiplier, 1.72);

  // Dropping combo resets streak timer and eases difficulty down one tier
  const dropped = updateDynamicDifficulty(state, 1, 0.1);
  state = dropped.state;
  assert.equal(dropped.eased, true);
  assert.equal(state.streakSeconds, 0);
  assert.equal(state.tier, DYNAMIC_MAX_TIER - 1);
});

test('Keybinding controls allow editing movement, Space dash, and Q nova with conflict swapping and formatting', () => {
  const base = { ...DEFAULT_KEYBINDINGS };
  assert.equal(formatMovementSummary(base), 'WASD');
  assert.equal(formatShortHudKey(base.dash), 'SPC');
  assert.equal(formatShortHudKey(base.nova), 'Q');

  // Rebind Dash (Space) to ShiftLeft
  const dashEdit = assignKeybinding(base, 'dash', 'ShiftLeft');
  assert.equal(dashEdit.error, undefined);
  assert.equal(dashEdit.swappedWith, null);
  assert.equal(dashEdit.bindings.dash, 'ShiftLeft');
  assert.equal(formatShortHudKey(dashEdit.bindings.dash), 'SHF');

  // Rebind Nova (Q) to Space (no conflict since Dash moved to ShiftLeft)
  const novaEdit = assignKeybinding(dashEdit.bindings, 'nova', 'Space');
  assert.equal(novaEdit.bindings.nova, 'Space');
  assert.equal(formatKeyCodeLabel(novaEdit.bindings.nova), 'Space');

  // Assigning Move Up to a key already bound to Nova swaps them cleanly instead of duplicating
  const swapRes = assignKeybinding(novaEdit.bindings, 'moveUp', 'Space');
  assert.equal(swapRes.swappedWith, 'nova');
  assert.equal(swapRes.bindings.moveUp, 'Space');
  assert.equal(swapRes.bindings.nova, 'KeyW');

  // Reserved keys (Escape) are rejected cleanly
  const reservedRes = assignKeybinding(base, 'moveUp', 'Escape');
  assert.ok(reservedRes.error);
  assert.equal(reservedRes.bindings.moveUp, 'KeyW');

  // Sanitize rejects invalid/duplicate/reserved inputs
  const cleaned = sanitizeKeybindings({
    moveUp: 'ArrowUp',
    moveDown: 'ArrowUp', // collision should resolve to unique key
    dash: 'Escape', // reserved -> fallback
    nova: 'KeyE',
  });
  assert.equal(cleaned.moveUp, 'ArrowUp');
  assert.notEqual(cleaned.moveDown, 'ArrowUp');
  assert.equal(cleaned.dash, 'Space');
  assert.equal(cleaned.nova, 'KeyE');
  assert.equal(new Set(Object.values(cleaned)).size, 6);
});

test('SKIN_CATALOG grants progressive abilities and accessibilities starting from least up to 1M Celestial Sovereign', async () => {
  const { sanitizeTouchMode } = await import('./controls');
  assert.equal(sanitizeTouchMode('auto'), 'auto');
  assert.equal(sanitizeTouchMode('always'), 'always');
  assert.equal(sanitizeTouchMode('off'), 'off');
  assert.equal(sanitizeTouchMode('invalid'), 'auto');

  const upgrades = createInitialUpgrades();
  let prevAbilities = 0;
  let prevAccess = 0;
  let prevPowerScore = 0;

  for (const skin of SKIN_CATALOG) {
    assert.ok(skin.perks.abilities.length >= prevAbilities, `${skin.id} abilities count must progress`);
    assert.ok(skin.perks.accessibilities.length >= prevAccess, `${skin.id} accessibilities count must progress`);
    assert.ok(skin.perks.abilities.length > prevAbilities, `${skin.id} must add more abilities than prior tier`);
    assert.ok(skin.perks.accessibilities.length > prevAccess, `${skin.id} must add more accessibilities than prior tier`);
    prevAbilities = skin.perks.abilities.length;
    prevAccess = skin.perks.accessibilities.length;

    const stats = computePlayerStats(upgrades, 'standard', skin.id);
    const powerScore =
      stats.maxHp * 100 +
      stats.moveSpeed +
      stats.fireRate * 30 +
      stats.projectileDamage * 10 +
      stats.projectileCount * 120 +
      stats.boltPierce * 80 +
      stats.wingmanCount * 150 +
      stats.startingNovaCharge * 2 +
      stats.magnetRadius * 0.5 +
      stats.homingStrength * 25 +
      stats.invulnBonus * 100 +
      stats.reflectSweepBonus * 3;
    assert.ok(Number.isFinite(powerScore), `${skin.id} powerScore must be finite`);
    assert.ok(powerScore >= prevPowerScore, `${skin.id} computed stats must not regress`);
    prevPowerScore = powerScore;
  }

  const baseStats = computePlayerStats(upgrades, 'standard', 'solar_default');
  assert.equal(baseStats.maxHp, 5);
  assert.equal(baseStats.projectileCount, 1);
  assert.equal(baseStats.boltPierce, 0);
  assert.equal(baseStats.startingNovaCharge, 40);
  assert.equal(baseStats.emergencyAegis, false);

  const apexStats = computePlayerStats(upgrades, 'standard', 'celestial_sovereign');
  assert.equal(apexStats.maxHp, 7);
  assert.equal(apexStats.projectileCount, 2);
  assert.equal(apexStats.boltPierce, 2);
  assert.equal(apexStats.wingmanCount, 2);
  assert.equal(apexStats.startingNovaCharge, 100);
  assert.equal(apexStats.hullRegenPerWave, 2);
  assert.equal(apexStats.aimSightline, true);
  assert.equal(apexStats.threatHalo, true);
  assert.equal(apexStats.emergencyAegis, true);
  assert.ok(apexStats.homingStrength >= 5);
  assert.ok(apexStats.magnetRadius > baseStats.magnetRadius * 2.4);
  assert.ok(apexStats.dashCooldown < baseStats.dashCooldown * 0.7);
});

test('Music catalog adapts soundtrack by sector/boss, clamps audio preferences, and sanitizes offline tracks', () => {
  assert.equal(BUILT_IN_TRACKS.length, 4);

  assert.equal(getMusicTrackForState('auto', 'title', 1).id, 'celestial_drift');
  assert.equal(getMusicTrackForState('auto', 'combat', 1).id, 'solar_horizon');
  assert.equal(getMusicTrackForState('auto', 'combat', 3).id, 'void_pulse');
  assert.equal(getMusicTrackForState('auto', 'boss', 1).id, 'apex_overdrive');
  assert.equal(getMusicTrackForState('solar_horizon', 'boss', 3).id, 'solar_horizon');

  const cleanPrefs = sanitizeAudioPrefs({
    musicEnabled: false,
    sfxEnabled: 'yes',
    musicVolume: 4.5,
    sfxVolume: -1,
    builtInTrack: 'non_existent',
    activeSource: 'spotify',
  });
  assert.equal(cleanPrefs.musicEnabled, false);
  assert.equal(cleanPrefs.sfxEnabled, DEFAULT_AUDIO_PREFS.sfxEnabled);
  assert.equal(cleanPrefs.musicVolume, 1);
  assert.equal(cleanPrefs.sfxVolume, 0);
  assert.equal(cleanPrefs.builtInTrack, 'auto');
  assert.equal(cleanPrefs.activeSource, 'spotify');

  assert.equal(formatDurationMs(185_000), '3:05');
  assert.equal(formatDurationMs(-5), '0:00');

  assert.equal(sanitizeOfflineTrackMeta({ id: '', name: 'Bad' }), null);
  const meta = sanitizeOfflineTrackMeta({
    id: 'local_1',
    name: '  Space Jam  ',
    artist: '',
    durationMs: 92_400,
    source: 'spotify_preview',
    albumArt: 'javascript:alert(1)', // rejected non-https
  });
  assert.ok(meta);
  assert.equal(meta.name, 'Space Jam');
  assert.equal(meta.artist, 'Unknown Artist');
  assert.equal(meta.source, 'spotify_preview');
  assert.equal(meta.albumArt, null);
});

test('Spotify saved playlist parser, sanitizer, and merger persist playlists & tracks even when unlinked', () => {
  const fromUrl = parseSpotifyPlaylistInput(
    'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc123'
  );
  assert.deepEqual(fromUrl, {
    id: '37i9dQZF1DXcBWIGoYBM5M',
    uri: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
  });

  const fromIntlUrl = parseSpotifyPlaylistInput(
    'https://open.spotify.com/intl-es/playlist/37i9dQZF1DX4dyzvuaRJ0n'
  );
  assert.equal(fromIntlUrl?.id, '37i9dQZF1DX4dyzvuaRJ0n');

  const fromUri = parseSpotifyPlaylistInput('spotify:playlist:1234567890abcdef');
  assert.equal(fromUri?.id, '1234567890abcdef');

  assert.equal(parseSpotifyPlaylistInput('https://example.com/not-spotify'), null);

  const linkPlaylist = sanitizeSavedSpotifyPlaylist({
    id: '37i9dQZF1DXcBWIGoYBM5M',
    name: 'Today Top Hits',
    source: 'link',
    trackCount: 2,
    tracks: [
      {
        id: 'trk1',
        name: 'Starlight Run',
        artist: 'Neon',
        album: 'Arcade',
        durationMs: 210_000,
        previewUrl: 'https://p.scdn.co/mp3-preview/test1',
      },
    ],
  });
  assert.ok(linkPlaylist);
  assert.equal(linkPlaylist.source, 'link');
  assert.equal(linkPlaylist.tracks.length, 1);

  // Incoming linked refresh with empty tracks must preserve existing cached tracks & 'link' source
  const linkedRefresh = sanitizeSavedSpotifyPlaylist({
    id: '37i9dQZF1DXcBWIGoYBM5M',
    name: "Today's Top Hits",
    source: 'linked',
    trackCount: 50,
    tracks: [],
  });
  assert.ok(linkedRefresh);

  const merged = mergeSavedSpotifyPlaylists([linkPlaylist], [linkedRefresh]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, "Today's Top Hits");
  assert.equal(merged[0].trackCount, 50);
  assert.equal(merged[0].tracks.length, 1);
  assert.equal(merged[0].source, 'link');
});

test('YouTube Music playlist & track links parse cleanly and coexist with Spotify saved playlists', () => {
  const ytmPlaylist = parseYouTubeMusicInput(
    'https://music.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'
  );
  assert.ok(ytmPlaylist);
  assert.equal(ytmPlaylist.provider, 'ytmusic');
  assert.equal(ytmPlaylist.id, 'ytm_PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI');
  assert.equal(ytmPlaylist.listId, 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI');
  assert.equal(ytmPlaylist.kind, 'playlist');

  const ytmTrack = parseYouTubeMusicInput('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.ok(ytmTrack);
  assert.equal(ytmTrack.provider, 'ytmusic');
  assert.equal(ytmTrack.id, 'ytv_dQw4w9WgXcQ');
  assert.equal(ytmTrack.videoId, 'dQw4w9WgXcQ');
  assert.equal(ytmTrack.kind, 'track');

  const ytmWatchInList = parseMusicPlaylistInput(
    'https://www.youtube.com/watch?v=5qap5aO4i9A&list=OLAK5uy_n9abc123XYZ_456'
  );
  assert.ok(ytmWatchInList);
  assert.equal(ytmWatchInList.provider, 'ytmusic');
  assert.equal(ytmWatchInList.id, 'ytm_OLAK5uy_n9abc123XYZ_456');

  const spUnified = parseMusicPlaylistInput('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(spUnified?.provider, 'spotify');

  const savedYt = sanitizeSavedSpotifyPlaylist({
    id: 'ytm_PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
    provider: 'ytmusic',
    name: 'Lofi Beats',
    source: 'link',
    listId: 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
    imageUrl: 'javascript:alert(1)', // rejected non-https
    tracks: [
      {
        id: 'ytv_5qap5aO4i9A',
        provider: 'ytmusic',
        videoId: '5qap5aO4i9A',
        name: 'Lofi Chill',
        artist: 'ChilledCow',
      },
    ],
  });
  assert.ok(savedYt);
  assert.equal(savedYt.provider, 'ytmusic');
  assert.equal(savedYt.imageUrl, null);
  assert.equal(savedYt.tracks.length, 1);
  assert.equal(savedYt.tracks[0].videoId, '5qap5aO4i9A');
});

test('Stock Craft Challenge enforces solar_default skin on hardest Nightmare difficulty and persists challenge stats monotonically', () => {
  const hardest = getHardestDifficulty();
  assert.equal(hardest.id, 'overdrive');
  assert.equal(hardest.label, 'Nightmare');
  assert.equal(CHALLENGE_DIFFICULTY, 'overdrive');
  assert.equal(CHALLENGE_SKIN_ID, 'solar_default');
  assert.ok(CHALLENGE_CLEAR_BONUS_POINTS >= 5000);

  // Even when a player owns & equips Celestial Sovereign and selects Cadet, Challenge enforces Solar Delta + Nightmare
  const challengeRun = resolveFlightRunConfig({
    challengeActive: true,
    difficulty: 'cadet',
    equippedSkin: 'celestial_sovereign',
  });
  assert.equal(challengeRun.challengeId, DEFAULT_SKIN_CHALLENGE_ID);
  assert.equal(challengeRun.difficulty, 'overdrive');
  assert.equal(challengeRun.skinId, 'solar_default');

  const normalRun = resolveFlightRunConfig({
    challengeActive: false,
    difficulty: 'cadet',
    equippedSkin: 'celestial_sovereign',
  });
  assert.equal(normalRun.challengeId, null);
  assert.equal(normalRun.difficulty, 'cadet');
  assert.equal(normalRun.skinId, 'celestial_sovereign');

  // Verify stats computed under Challenge have zero higher-skin perks and 3 Nightmare hull
  const challengeStats = computePlayerStats(
    createInitialUpgrades(),
    challengeRun.difficulty,
    challengeRun.skinId
  );
  assert.equal(challengeStats.maxHp, 3);
  assert.equal(challengeStats.projectileCount, 1);
  assert.equal(challengeStats.wingmanCount, 0);
  assert.equal(challengeStats.startingNovaCharge, 40);
  assert.equal(challengeStats.emergencyAegis, false);
  assert.equal(challengeStats.aimSightline, false);

  // Sanitization & monotonic merge preserve Challenge victories, attempts, best score, and cleared sectors
  const a = sanitizeProgress({
    stats: {
      stockNightmareAttempts: 4,
      stockNightmareVictories: 1,
      stockNightmareBestScore: 18_500,
      stockNightmareClearedLevels: [1, 99],
    },
    matchHistory: [
      {
        id: 'ch-1',
        winner: 'Pilot',
        winnerType: 'pilot',
        score: 18_500,
        difficulty: 'overdrive',
        challengeId: 'stock_nightmare',
        levelId: 1,
        levelName: 'Sky Bastion',
        wave: 3,
        outcome: 'victory',
        recordedAt: '2026-12-04T03:00:00.000Z',
      },
    ],
  });
  assert.equal(a.stats.stockNightmareAttempts, 4);
  assert.equal(a.stats.stockNightmareVictories, 1);
  assert.equal(a.stats.stockNightmareBestScore, 18_500);
  assert.deepEqual(a.stats.stockNightmareClearedLevels, [1]);
  assert.equal(a.matchHistory[0].challengeId, 'stock_nightmare');

  const b = sanitizeProgress({
    stats: {
      stockNightmareAttempts: 2,
      stockNightmareVictories: 2,
      stockNightmareBestScore: 24_200,
      stockNightmareClearedLevels: [2],
    },
  });
  const merged = mergePlayerProgress(a, b);
  assert.equal(merged.stats.stockNightmareAttempts, 4);
  assert.equal(merged.stats.stockNightmareVictories, 2);
  assert.equal(merged.stats.stockNightmareBestScore, 24_200);
  assert.deepEqual(merged.stats.stockNightmareClearedLevels, [1, 2]);
});

test('Minimized music dock prefs sanitize dimensions, clamp movable viewport geometry, and wrap track stepping cleanly', () => {
  assert.deepEqual(sanitizeMusicDockPrefs(null), DEFAULT_MUSIC_DOCK_PREFS);

  const sanitized = sanitizeMusicDockPrefs({
    x: 420.6,
    y: -15,
    width: 9999,
    expandedHeight: 20,
  });
  assert.equal(sanitized.x, 421);
  assert.equal(sanitized.y, 0);
  assert.equal(sanitized.width, MAX_DOCK_WIDTH);
  assert.equal(sanitized.expandedHeight >= 112, true);

  // Partial coordinate resets cleanly to anchored default
  const partialCoords = sanitizeMusicDockPrefs({ x: 100, y: 'bad', width: 'nope' });
  assert.equal(partialCoords.x, null);
  assert.equal(partialCoords.y, null);
  assert.equal(partialCoords.width, DEFAULT_DOCK_WIDTH);
  assert.equal(partialCoords.expandedHeight, DEFAULT_DOCK_EXPANDED_HEIGHT);

  // Viewport clamping on narrow mobile screen (390x844) keeps dock inside bounds
  const clampedMobile = clampDockGeometry(
    { x: 500, y: 900, width: 460, expandedHeight: 280 },
    90,
    390,
    844
  );
  assert.equal(clampedMobile.width, 390 - 16);
  assert.equal(clampedMobile.x, 8);
  assert.equal(clampedMobile.y, 844 - 90 - 8);

  // Viewport clamping on desktop respects min/max width and preserves custom coords
  const clampedDesktop = clampDockGeometry(
    { x: 240, y: 180, width: 120, expandedHeight: 160 },
    80,
    1440,
    900
  );
  assert.equal(clampedDesktop.width, MIN_DOCK_WIDTH);
  assert.equal(clampedDesktop.x, 240);
  assert.equal(clampedDesktop.y, 180);

  // Playlist track stepping wraps forward and backward across multi-track and empty lists
  assert.equal(stepPlaylistTrackIndex(0, 4, 1), 1);
  assert.equal(stepPlaylistTrackIndex(3, 4, 1), 0);
  assert.equal(stepPlaylistTrackIndex(0, 4, -1), 3);
  assert.equal(stepPlaylistTrackIndex(2, 4, -1), 1);
  assert.equal(stepPlaylistTrackIndex(0, 0, 1), 0);
});

test('Pilot persistent session tokens, partitioned HttpOnly cookies, and mutation origin guards behave securely', () => {
  const secret = crypto.randomBytes(32);
  const now = 1_700_000_000_000;
  const payload = { uid: 'pilot-123', username: 'NovaWing', exp: now + 60_000 };

  const token = signPilotToken(payload, secret);
  const verified = verifyPilotToken(token, secret, now + 1000);
  assert.deepEqual(verified, payload);

  // Expired, tampered, or wrong-secret tokens must fail
  assert.equal(verifyPilotToken(token, secret, now + 60_001), null);
  assert.equal(verifyPilotToken(`${token}tampered`, secret, now + 1000), null);
  assert.equal(verifyPilotToken(token, crypto.randomBytes(32), now + 1000), null);

  // Set & clear partitioned HttpOnly cookies preserve mandatory iframe cookie attributes
  const setHeader = buildPartitionedSessionCookie(PILOT_SESSION_COOKIE, token, 1209600);
  assert.ok(setHeader.includes(`${PILOT_SESSION_COOKIE}=`));
  assert.ok(setHeader.includes('HttpOnly'));
  assert.ok(setHeader.includes('Secure'));
  assert.ok(setHeader.includes('SameSite=None'));
  assert.ok(setHeader.includes('Partitioned'));
  assert.ok(setHeader.includes('Max-Age=1209600'));

  const clearHeader = buildClearedPartitionedCookie(PILOT_SESSION_COOKIE);
  assert.ok(clearHeader.includes(`${PILOT_SESSION_COOKIE}=;`));
  assert.ok(clearHeader.includes('Max-Age=0'));
  assert.ok(clearHeader.includes('HttpOnly'));
  assert.ok(clearHeader.includes('Partitioned'));

  // Cookie parser extracts pilot session cleanly alongside other cookies
  const rawVal = setHeader.split(';')[0].split('=')[1];
  const parsedCookies = parseCookieHeader(`other=abc; ${PILOT_SESSION_COOKIE}=${rawVal}`);
  assert.equal(parsedCookies[PILOT_SESSION_COOKIE], token);
  assert.equal(parsedCookies.other, 'abc');

  // Cookie mutation guard allows SolarWing custom header or matching Origin host, rejects cross-site origins
  assert.equal(verifyMutationOriginOrHeader({ xRequestedWith: 'SolarWing' }), true);
  assert.equal(
    verifyMutationOriginOrHeader({
      origin: 'https://ais-dev-example.run.app',
      xForwardedHost: 'ais-dev-example.run.app',
    }),
    true
  );
  assert.equal(
    verifyMutationOriginOrHeader({
      origin: 'https://evil.example.com',
      host: 'ais-dev-example.run.app',
    }),
    false
  );
  assert.equal(verifyMutationOriginOrHeader({}), false);
});


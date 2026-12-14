export type GamePhase = 'title' | 'playing' | 'paused' | 'upgrade' | 'gameover';

export type Difficulty = 'cadet' | 'standard' | 'ace' | 'overdrive' | 'dynamic';

export type ChallengeId = 'stock_nightmare';

export type LevelId = 1 | 2 | 3;

export type EnemyKind =
  | 'skirmisher'
  | 'lancer'
  | 'bastion'
  | 'weaver'
  | 'sniper'
  | 'bomber'
  | 'warden'
  | 'titan'
  | 'empress'
  | 'dreadnought';

export type BossKind = 'titan' | 'empress' | 'dreadnought';

export interface LevelDef {
  id: LevelId;
  name: string;
  subtitle: string;
  startWave: number;
  endWave: number;
  bossKind: BossKind;
  bossName: string;
  accent: string;
  bgColor: string;
  horizonColor: string;
  gridColor: string;
  mechanicLabel: string;
}

export interface DifficultyDef {
  id: Difficulty;
  label: string;
  summary: string;
  baseHp: number;
  spawnMultiplier: number;
  speedMultiplier: number;
  scoreMultiplier: number;
  fireRateBonus: number;
  accent: string;
}

export type UpgradeId =
  | 'twin_cannon'
  | 'chain_dash'
  | 'reflect_aegis'
  | 'overclock_wings'
  | 'solar_magnet'
  | 'nova_capacitor'
  | 'hull_plating'
  | 'wingman_drone';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  role: string;
  effect: string;
  maxStacks: number;
  accent: string;
}

export interface PlayerStats {
  maxHp: number;
  moveSpeed: number;
  fireRate: number; // shots per second
  projectileCount: number;
  projectileDamage: number;
  boltPierce: number;
  dashCooldown: number;
  dashDamage: number;
  reflectMultiplier: number;
  reflectSweepBonus: number;
  magnetRadius: number;
  novaChargeGain: number;
  startingNovaCharge: number;
  wingmanCount: number;
  hullRegenPerWave: number;
  invulnBonus: number;
  hitboxReduction: number;
  homingStrength: number;
  threatHalo: boolean;
  aimSightline: boolean;
  emergencyAegis: boolean;
}

export type AchievementId =
  | 'first_blood'
  | 'skirmish_veteran'
  | 'century_ace'
  | 'sky_legend'
  | 'horizon_reaper'
  | 'star_scourge'
  | 'galactic_bane'
  | 'void_annihilator'
  | 'perfect_wave_1'
  | 'perfect_wave_5'
  | 'perfect_wave_15'
  | 'perfect_wave_30'
  | 'perfect_wave_60'
  | 'perfect_wave_120'
  | 'reflect_1'
  | 'reflect_10'
  | 'reflect_25'
  | 'reflect_75'
  | 'reflect_200'
  | 'reflect_500'
  | 'close_call_1'
  | 'close_call_10'
  | 'close_call_30'
  | 'close_call_75'
  | 'close_call_150'
  | 'close_call_400'
  | 'titan_slayer'
  | 'boss_hunter_5'
  | 'boss_hunter_15'
  | 'boss_hunter_40'
  | 'boss_hunter_100'
  | 'combo_4'
  | 'combo_8'
  | 'wave_5'
  | 'wave_9'
  | 'wave_15'
  | 'wave_25'
  | 'score_10k'
  | 'score_50k'
  | 'score_150k'
  | 'score_400k'
  | 'score_1m'
  | 'campaign_clear'
  | 'sector_triumph'
  | 'veteran_sorties_10'
  | 'veteran_sorties_50'
  | 'ace_clear'
  | 'nightmare_ace'
  | 'stock_nightmare_challenge'
  | 'sovereign_treasury'
  | 'impossible_nightmare_100'
  | 'youve_didi_it';

export interface MatchWinnerEntry {
  id: string;
  winner: string;
  winnerType: 'pilot' | 'bot';
  score: number;
  difficulty: Difficulty;
  challengeId?: ChallengeId | null;
  levelId: LevelId;
  levelName: string;
  wave: number;
  outcome: 'victory' | 'defeat';
  recordedAt: string;
}

export type SkinId =
  | 'solar_default'
  | 'cobalt_interceptor'
  | 'crimson_viper'
  | 'emerald_warden'
  | 'void_phantom'
  | 'celestial_sovereign';

export interface SkinPerks {
  abilities: string[];
  accessibilities: string[];
  bonusHp: number;
  moveSpeedMultiplier: number;
  fireRateMultiplier: number;
  damageMultiplier: number;
  bonusProjectiles: number;
  boltPierce: number;
  dashCooldownMultiplier: number;
  dashDamageMultiplier: number;
  reflectBonus: number;
  magnetMultiplier: number;
  novaChargeGainBonus: number;
  startingNovaCharge: number;
  bonusWingmen: number;
  hullRegenPerWave: number;
  invulnBonus: number;
  reflectSweepBonus: number;
  hitboxReduction: number;
  homingStrength: number;
  threatHalo: boolean;
  aimSightline: boolean;
  emergencyAegis: boolean;
}

export interface SkinDef {
  id: SkinId;
  name: string;
  tierLabel: string;
  cost: number;
  description: string;
  primaryColor: string;
  accentColor: string;
  trailColor: string;
  boltColor: string;
  perks: SkinPerks;
}

export interface CareerStats {
  totalEnemiesDefeated: number;
  perfectWaveClears: number;
  totalShotsReflected: number;
  titansDefeated: number;
  highestCombo: number;
  highestWave: number;
  bestScore: number;
  lifetimePoints: number;
  closeCalls: number;
  victories: number;
  aceVictories: number;
  overdriveVictories: number;
  clearedLevels: LevelId[];
  runsPlayed: number;
  stockNightmareAttempts: number;
  stockNightmareVictories: number;
  stockNightmareBestScore: number;
  stockNightmareClearedLevels: LevelId[];
}

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  metricLabel: string;
  target: number;
  accent: string;
  challenge?: boolean;
  mythic?: boolean;
  platinum?: boolean;
  getValue: (stats: CareerStats, progress?: PlayerProgress) => number;
}

export type DailyMissionTaskType =
  | 'kills'
  | 'combo_kills'
  | 'peak_combo'
  | 'close_calls'
  | 'reflections'
  | 'perfect_waves'
  | 'bosses'
  | 'victories';

export interface DailyMissionDef {
  id: string;
  title: string;
  description: string;
  taskType: DailyMissionTaskType;
  target: number;
  rewardPoints: number;
  accent: string;
}

export interface DailyMissionEntry {
  id: string;
  progress: number;
  completed: boolean;
  rewarded: boolean;
}

export interface DailyMissionState {
  dateKey: string;
  missions: DailyMissionEntry[];
}

export interface GlobalLeaderboardEntry {
  rank: number;
  username: string;
  equippedSkin: SkinId;
  bestScore: number;
  highestWave: number;
  victories: number;
  totalEnemiesDefeated: number;
  updatedAt: string;
}

export interface PlayerProgress {
  stats: CareerStats;
  unlocked: Partial<Record<AchievementId, string>>;
  matchHistory: MatchWinnerEntry[];
  ownedSkins: SkinId[];
  equippedSkin: SkinId;
  dailyMissions?: DailyMissionState;
  updatedAt: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: 'victory' | 'defeat' | null;
  mode: GameMode;
  roomCode: string | null;
  localAlive: boolean;
  waitingForSquadUpgrade: boolean;
  squadPilots: NetPilotState[];
  hp: number;
  maxHp: number;
  ghostHp: number;
  score: number;
  bestScore: number;
  combo: number;
  comboTimerRatio: number; // 0..1
  wave: number;
  levelId: LevelId;
  levelName: string;
  targetVictoryWave: number;
  enemiesRemaining: number;
  dashReadyRatio: number; // 0..1
  novaCharge: number; // 0..100
  bossName: string | null;
  bossHpRatio: number; // 0..1
  bossHpText: string | null;
  upgradeChoices: UpgradeDef[];
  activeUpgrades: Record<UpgradeId, number>;
  isMuted: boolean;
  autoFire: boolean;
  wingmanCount: number;
  difficulty: Difficulty;
  dynamicTier?: number;
  dynamicStreakSeconds?: number;
  dynamicHpBonusPct?: number;
  dynamicAggressionBonusPct?: number;
  equippedSkin: SkinId;
  challengeId: ChallengeId | null;
  closeCalls: number;
}

export interface SquadStanding {
  id: string;
  name: string;
  color: string;
  score: number;
  kills: number;
  alive: boolean;
}

export interface RunSummary {
  outcome: 'victory' | 'defeat';
  mode: GameMode;
  roomCode: string | null;
  mvpName: string | null;
  squadStandings: SquadStanding[];
  score: number;
  bestScore: number;
  waveReached: number;
  levelId: LevelId;
  levelName: string;
  enemiesDefeated: number;
  shotsReflected: number;
  closeCalls: number;
  pointsEarned: number;
  clearTimeSeconds: number;
  damageTaken: number;
  bossHpRemainingPct: number;
  difficulty: Difficulty;
  skinId?: SkinId;
  challengeId: ChallengeId | null;
  challengeBonusPoints: number;
  eliminatedBy: string | null;
  botScore: number;
  hasNextLevel: boolean;
}

export type GameMode = 'solo' | 'coop';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface RoomLobbyPlayer {
  id: string;
  slot: number;
  name: string;
  color: string;
  skin: SkinId;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface RoomChatMessage {
  id: string;
  sender: string;
  text: string;
  sentAt: string;
}

export interface RoomLobbyState {
  code: string;
  phase: 'lobby' | 'playing' | 'upgrade' | 'gameover';
  difficulty: Difficulty;
  levelId: LevelId;
  hostId: string;
  players: RoomLobbyPlayer[];
  maxPlayers: number;
  isPrivate?: boolean;
  chatMessages?: RoomChatMessage[];
}

export interface OpenRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  difficulty: Difficulty;
  levelId: LevelId;
}

export interface FriendSummary {
  username: string;
  equippedSkin: SkinId;
  bestScore: number;
  online: boolean;
  inRoomCode: string | null;
}

export interface FriendsSnapshot {
  friends: FriendSummary[];
  incomingRequests: string[];
  outgoingRequests: string[];
}

export interface RoomInviteNotification {
  fromUsername: string;
  roomCode: string;
  levelId: LevelId;
  difficulty: Difficulty;
  receivedAt: string;
}

export interface NetPilotState {
  id: string;
  slot: number;
  name: string;
  color: string;
  skin: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  invuln: number;
  dash: number;
  dashReady: number;
  nova: number;
  score: number;
  combo: number;
  kills: number;
  reflected: number;
  closeCalls: number;
  alive: boolean;
  connected: boolean;
  wingmen: number;
  boost: number;
  reviveProgress: number;
}

export interface NetEnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: 'chase' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  shieldAngle: number;
  healTargetId: number | null;
  hitFlash: number;
}

export interface NetProjectileState {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  reflected: boolean;
}

export interface NetPickupState {
  id: number;
  kind: 'orb' | 'repair';
  x: number;
  y: number;
}

export interface NetNodeState {
  x: number;
  y: number;
  radius: number;
  cooldown: number;
}

export interface NetEvent {
  type:
    | 'shot'
    | 'hit'
    | 'kill'
    | 'hurt'
    | 'dash'
    | 'nova'
    | 'reflect'
    | 'close_call'
    | 'pickup'
    | 'revive'
    | 'telegraph'
    | 'callout';
  x: number;
  y: number;
  color?: string;
  text?: string;
  heavy?: boolean;
  boss?: boolean;
  playerId?: string;
}

export interface MultiplayerSnapshot {
  tick: number;
  wave: number;
  levelId: LevelId;
  targetVictoryWave: number;
  enemiesRemaining: number;
  dynamicTier?: number;
  dynamicStreakSeconds?: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  players: NetPilotState[];
  enemies: NetEnemyState[];
  projectiles: NetProjectileState[];
  pickups: NetPickupState[];
  nodes: NetNodeState[];
  events: NetEvent[];
}

export interface PilotInputPayload {
  ix: number;
  iy: number;
  angle: number;
  fire: boolean;
  dash: boolean;
  nova: boolean;
}

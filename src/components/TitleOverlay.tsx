import React from 'react';
import { ACHIEVEMENT_CATALOG, type WholeGameCompletion } from '../game/achievements';
import {
  COSMIC_ENVIRONMENTS,
  getCosmicEnvironmentById,
  selectCosmicEnvironment,
  type BackdropPreference,
} from '../game/cosmicEnvironments';
import {
  CHALLENGE_CLEAR_BONUS_POINTS,
  DIFFICULTY_CATALOG,
  LEVEL_CATALOG,
  getDifficultyDef,
  getSkinById,
} from '../game/rules';
import {
  formatKeyCodeLabel,
  formatMovementSummary,
  type KeyBindings,
} from '../game/controls';
import type { Difficulty, LevelId, MatchWinnerEntry, SkinId } from '../game/types';
import type { AuthUser } from '../services/progressService';
import {
  ControlsIcon,
  HangarIcon,
  LeaderboardIcon,
  MissionIcon,
  MusicIcon,
  PilotIcon,
  SolarWingEmblem,
  TrophyIcon,
} from './GameIcons';
import { PWAInstallButton } from './PWAControls';

interface TitleOverlayProps {
  difficulty: Difficulty;
  levelId: LevelId;
  backdropPref: BackdropPreference;
  clearedLevels: LevelId[];
  challengeAttempts: number;
  challengeVictories: number;
  challengeBestScore: number;
  challengeClearedLevels: LevelId[];
  bestScore: number;
  spendablePoints: number;
  equippedSkin: SkinId;
  unlockedCount: number;
  wholeGameProgress: WholeGameCompletion;
  dailyMissionDone: number;
  dailyMissionTotal: number;
  matchHistory: MatchWinnerEntry[];
  currentUser: AuthUser | null;
  promptDismissed: boolean;
  isOnline: boolean;
  keybindings: KeyBindings;
  onSelectDifficulty: (diff: Difficulty) => void;
  onSelectLevel: (levelId: LevelId) => void;
  onSelectBackdrop: (backdrop: BackdropPreference) => void;
  onStart: () => void;
  onStartChallenge: () => void;
  onOpenMultiplayer: () => void;
  onOpenSkins: () => void;
  onOpenMissions: () => void;
  onOpenLeaderboard: () => void;
  onOpenAchievements: () => void;
  onOpenControls: () => void;
  onOpenMusic: () => void;
  onOpenAccount: () => void;
  onDismissPrompt: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  difficulty,
  levelId,
  backdropPref,
  clearedLevels,
  challengeAttempts,
  challengeVictories,
  challengeBestScore,
  challengeClearedLevels,
  bestScore,
  spendablePoints,
  equippedSkin,
  unlockedCount,
  wholeGameProgress,
  dailyMissionDone,
  dailyMissionTotal,
  matchHistory,
  currentUser,
  promptDismissed,
  isOnline,
  keybindings,
  onSelectDifficulty,
  onSelectLevel,
  onSelectBackdrop,
  onStart,
  onStartChallenge,
  onOpenMultiplayer,
  onOpenSkins,
  onOpenMissions,
  onOpenLeaderboard,
  onOpenAchievements,
  onOpenControls,
  onOpenMusic,
  onOpenAccount,
  onDismissPrompt,
}) => {
  const activeDiff = getDifficultyDef(difficulty);
  const skinDef = getSkinById(equippedSkin);
  const activeBackdropDef =
    backdropPref === 'auto'
      ? selectCosmicEnvironment(levelId)
      : getCosmicEnvironmentById(backdropPref);

  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between px-5 pt-6 pb-20 sm:px-12 sm:py-10 overflow-y-auto pointer-events-none">
      {/* Top Bar: Best Score + Points / Skins Hangar / Achievements / Pilot Account / Install */}
      <div className="flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex flex-wrap items-center gap-5">
          {bestScore > 0 && (
            <div className="text-xs font-medium tracking-wider uppercase text-slate-400 hud-stroke">
              Best Score{' '}
              <span className="ml-1.5 font-mono-tabular text-sm font-bold text-amber-400">
                {bestScore.toLocaleString()}
              </span>
            </div>
          )}
          <div className="text-xs font-medium tracking-wider uppercase text-slate-400 hud-stroke">
            Points{' '}
            <span
              data-testid="title-points-balance"
              className="ml-1.5 font-mono-tabular text-sm font-bold text-sky-300"
            >
              {spendablePoints.toLocaleString()}
            </span>
          </div>
          <div className="hidden sm:block text-xs font-medium tracking-wider uppercase text-slate-400 hud-stroke">
            Craft{' '}
            <span className="ml-1.5 font-semibold text-slate-100">{skinDef.name}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <button
            type="button"
            data-testid="open-missions-btn"
            onClick={onOpenMissions}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-sky-500/50 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MissionIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>Missions</span>
            <span className="font-mono-tabular text-sky-300">
              {dailyMissionDone}/{dailyMissionTotal}
            </span>
          </button>

          <button
            type="button"
            data-testid="open-leaderboard-btn"
            onClick={onOpenLeaderboard}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LeaderboardIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>Leaderboard</span>
          </button>

          <button
            type="button"
            data-testid="open-skins-btn"
            onClick={onOpenSkins}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-amber-500/50 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HangarIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>Skins</span>
            <span className="font-mono-tabular text-amber-400">
              {spendablePoints.toLocaleString()} pts
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAchievements}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <TrophyIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>Achievements</span>
            <span className="font-mono-tabular text-amber-400">
              {unlockedCount}/{ACHIEVEMENT_CATALOG.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="open-controls-btn"
            onClick={onOpenControls}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ControlsIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>Controls</span>
          </button>

          <button
            type="button"
            data-testid="open-music-btn"
            onClick={onOpenMusic}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/50 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MusicIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span>Music</span>
          </button>

          <button
            type="button"
            onClick={onOpenAccount}
            className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PilotIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>{currentUser ? currentUser.username : 'Pilot Sign In'}</span>
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Main Content Split: Left Setup Lockup + Right Match History */}
      <div className="my-auto py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
        {/* Left/Center Setup & Start Lockup */}
        <div className="max-w-lg pointer-events-auto">
          <SolarWingEmblem />

          <div className="mt-6 flex flex-col gap-4 items-start">
            {/* Level / Sector Selector */}
            <div className="w-full">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 hud-stroke">
                Sector Level
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-md bg-slate-900/90 border border-slate-700/70">
                {LEVEL_CATALOG.map((lvl) => {
                  const active = levelId === lvl.id;
                  const cleared = clearedLevels.includes(lvl.id);
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => onSelectLevel(lvl.id)}
                      className={`px-3 py-1.5 text-xs font-semibold tracking-wide rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                        active
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="font-mono-tabular opacity-75">0{lvl.id}</span>
                      <span>{lvl.name}</span>
                      {cleared && (
                        <span
                          aria-label="Cleared"
                          className={active ? 'text-emerald-700 font-bold' : 'text-emerald-400 font-bold'}
                        >
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Difficulty Selector (5 Tiers) */}
            <div className="w-full">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 hud-stroke">
                Difficulty
              </div>
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-slate-900/90 border border-slate-700/70">
                {DIFFICULTY_CATALOG.map((diff) => {
                  const active = difficulty === diff.id;
                  const activeStyle =
                    diff.id === 'cadet'
                      ? 'bg-sky-500 text-slate-950'
                      : diff.id === 'standard'
                        ? 'bg-amber-500 text-slate-950'
                        : diff.id === 'ace'
                          ? 'bg-rose-500 text-white'
                          : diff.id === 'dynamic'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-purple-500 text-white';
                  return (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => onSelectDifficulty(diff.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold tracking-wide rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active ? activeStyle : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {diff.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 text-xs text-slate-300 hud-stroke">{activeDiff.summary}</div>
            </div>

            {/* Cosmic Backdrop Selector (Auto + 8 Environments) */}
            <div className="w-full">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 hud-stroke">
                  Cosmic Backdrop
                </span>
                <span
                  data-testid="active-backdrop-label"
                  className="text-[11px] font-semibold text-sky-300 hud-stroke truncate"
                >
                  {backdropPref === 'auto'
                    ? `Auto · ${activeBackdropDef.name}`
                    : activeBackdropDef.name}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-slate-900/90 border border-slate-700/70">
                <button
                  type="button"
                  data-testid="backdrop-auto-btn"
                  onClick={() => onSelectBackdrop('auto')}
                  className={`px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    backdropPref === 'auto'
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  Auto
                </button>
                {COSMIC_ENVIRONMENTS.map((env) => {
                  const active = backdropPref === env.id;
                  return (
                    <button
                      key={env.id}
                      type="button"
                      data-testid={`backdrop-btn-${env.id}`}
                      aria-label={env.name}
                      title={env.name}
                      aria-pressed={active}
                      onClick={() => onSelectBackdrop(env.id)}
                      className={`h-7 w-7 rounded flex items-center justify-center border transition-transform cursor-pointer shrink-0 ${
                        active
                          ? 'border-white scale-105 bg-slate-800'
                          : 'border-slate-700/80 hover:border-slate-400 bg-slate-950/60'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-xs border border-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${env.baseColor} 20%, ${env.celestialPrimary} 80%)`,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="px-8 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display text-2xl font-extrabold tracking-wider uppercase transition-transform cursor-pointer shadow-lg shadow-amber-950/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
              >
                Start Flight
              </button>
              <button
                type="button"
                data-testid="open-multiplayer-btn"
                disabled={!isOnline}
                onClick={onOpenMultiplayer}
                className="px-6 py-3.5 rounded-md bg-slate-900/95 hover:bg-slate-800 border border-sky-500/60 hover:border-sky-400 disabled:opacity-50 text-sky-300 font-display text-xl font-bold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isOnline ? 'Multiplayer Co-Op' : 'Co-Op (Online Only)'}
              </button>
            </div>
            <div className="text-[11px] text-slate-400 hud-stroke">
              Solo Flight runs online or offline at 60–120fps · Co-Op Squadrons support up to 4 pilots online
            </div>
            <div
              data-testid="desktop-recommendation-note"
              className="text-[11px] text-sky-300/95 font-medium hud-stroke"
            >
              For better performance and gameplay, play on a laptop, desktop, or PC. On phone &amp; tablet, you can hide the joystick in Controls and still steer while it is not shown (not for laptop).
            </div>
          </div>
        </div>

        {/* Right Column: Basic Craft Challenge + Match History (Last 3 Winners) + Cross-Browser Prompt */}
        <div className="w-full lg:w-96 flex flex-col gap-3 pointer-events-auto shrink-0">
          <section
            aria-label="Stock Delta Nightmare Challenge"
            data-testid="challenge-card"
            className="rounded-md bg-[#111a2c]/95 border border-purple-500/45 p-4 shadow-xl"
          >
            <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-slate-800">
              <h2 className="font-display text-xl font-extrabold tracking-wide uppercase text-purple-300">
                Stock Craft Challenge
              </h2>
              <span className="font-mono-tabular text-[11px] font-semibold text-amber-400 whitespace-nowrap">
                +{CHALLENGE_CLEAR_BONUS_POINTS.toLocaleString()} Bonus Pts
              </span>
            </div>

            <div className="mt-2 text-xs text-slate-300 leading-relaxed">
              Basic Default Skin (Solar Delta) · Nightmare Difficulty (3 Hull) ·{' '}
              <span className={challengeVictories > 0 ? 'text-emerald-300 font-semibold' : 'text-purple-200 font-semibold'}>
                {challengeVictories > 0 ? 'Stock Nightmare Achievement Unlocked' : 'Unlocks Stock Nightmare Achievement'}
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-3 text-[11px] text-slate-400">
              <div className="flex items-center gap-3 font-mono-tabular">
                <span>
                  Clears <strong className="text-slate-100">{challengeVictories}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Best <strong className="text-amber-400">{challengeBestScore.toLocaleString()}</strong>
                </span>
                {challengeAttempts > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Runs <strong className="text-slate-200">{challengeAttempts}</strong>
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5 font-mono-tabular">
                {LEVEL_CATALOG.map((lvl) => {
                  const done = challengeClearedLevels.includes(lvl.id);
                  return (
                    <span
                      key={lvl.id}
                      title={`${lvl.name} ${done ? 'cleared in Stock Challenge' : 'not cleared yet'}`}
                      className={done ? 'text-emerald-400 font-bold' : 'text-slate-500'}
                    >
                      0{lvl.id}
                      {done ? '✓' : ''}
                    </span>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              data-testid="start-challenge-btn"
              onClick={onStartChallenge}
              className="mt-3 w-full py-2.5 px-4 rounded-md bg-purple-600 hover:bg-purple-500 active:scale-[0.99] text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Start Challenge · Sector 0{levelId}
            </button>
          </section>

          <section
            aria-label="Match History"
            data-testid="match-history"
            className="rounded-md bg-[#111a2c]/95 border border-slate-700/80 p-4 shadow-xl"
          >
            <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-slate-800">
              <h2 className="font-display text-xl font-extrabold tracking-wide uppercase text-white">
                Match History
              </h2>
              <span className="text-[11px] font-medium text-slate-400">Last 3 Winners</span>
            </div>

            {matchHistory.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                No completed matches yet. Finish a sector flight to record the winner and final score locally.
              </p>
            ) : (
              <ol className="mt-2.5 divide-y divide-slate-800/80">
                {matchHistory.slice(0, 3).map((entry, idx) => {
                  const diffLabel = getDifficultyDef(entry.difficulty).label;
                  const isPilot = entry.winnerType === 'pilot';
                  return (
                    <li key={entry.id} className="py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono-tabular text-[11px] font-bold text-slate-500">
                            0{idx + 1}.
                          </span>
                          <span
                            className={`text-sm font-bold truncate ${
                              isPilot ? 'text-white' : 'text-rose-300'
                            }`}
                          >
                            {entry.winner}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 truncate">
                          {isPilot ? 'Pilot Victory' : 'Hostile Victory'} · {diffLabel} · {entry.levelName}
                          {entry.challengeId === 'stock_nightmare' ? ' · Stock Challenge' : ''}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono-tabular text-sm font-bold ${
                            isPilot ? 'text-amber-400' : 'text-slate-200'
                          }`}
                        >
                          {entry.score.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono-tabular">
                          Wave {entry.wave}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section
            aria-label="Whole Game Completion Progress"
            data-testid="title-whole-game-progress"
            className="rounded-md bg-[#111a2c]/95 border border-slate-700/80 p-3.5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Youve Didi It
              </div>
              <div className="font-mono-tabular text-xs font-bold text-slate-200">
                <span className="text-amber-400">{wholeGameProgress.percent}%</span>
                <span className="text-slate-400 ml-1.5">
                  {wholeGameProgress.current}/{wholeGameProgress.target}
                </span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label="Youve Didi It game completion"
              aria-valuenow={wholeGameProgress.current}
              aria-valuemin={0}
              aria-valuemax={wholeGameProgress.target}
              className="mt-2 w-full h-2 rounded-sm bg-slate-950 border border-slate-800 overflow-hidden"
            >
              <div
                className="h-full origin-left transition-transform duration-200"
                style={{
                  transform: `scaleX(${wholeGameProgress.ratio})`,
                  backgroundColor: wholeGameProgress.unlocked ? '#34d399' : '#fbbf24',
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                {wholeGameProgress.unlocked
                  ? 'Whole game completed!'
                  : `Finish all ${wholeGameProgress.target} other milestones`}
              </span>
              <button
                type="button"
                onClick={onOpenAchievements}
                className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer whitespace-nowrap"
              >
                Milestones
              </button>
            </div>
          </section>

          {!currentUser && !promptDismissed && (
            <div className="rounded-md bg-[#111a2c]/95 border border-slate-700/80 p-3.5 shadow-xl">
              <div className="text-xs font-bold text-white">Save Across Browsers</div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                Create a callsign &amp; passcode so your achievements and match history carry over anywhere, or keep saving locally.
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={onDismissPrompt}
                  className="px-2.5 py-1.5 rounded text-slate-400 hover:text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                >
                  No thanks
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Flat Control Hint */}
      <div className="flex flex-wrap items-end justify-between gap-4 shrink-0">
        <div
          data-testid="title-controls-hint"
          className="text-xs sm:text-sm text-slate-400 tracking-wide hud-stroke"
        >
          {formatMovementSummary(keybindings)} Move · Mouse Aim &amp; Fire · F Auto-Fire ·{' '}
          {formatKeyCodeLabel(keybindings.dash)} Dash · {formatKeyCodeLabel(keybindings.nova)} Nova · T Achievements · Esc Pause
        </div>
      </div>
    </div>
  );
};

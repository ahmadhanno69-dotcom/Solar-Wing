import React from 'react';
import { getDifficultyDef, getLevelById } from '../game/rules';
import type { ChallengeId, GameMode, GamePhase, LevelId, RunSummary, UpgradeDef, UpgradeId } from '../game/types';
import { UpgradeIcon } from './GameIcons';

interface PauseModalProps {
  mode: GameMode;
  challengeId: ChallengeId | null;
  score: number;
  wave: number;
  onResume: () => void;
  onRestart: () => void;
  onOpenControls: () => void;
  onOpenAchievements: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  mode,
  challengeId,
  score,
  wave,
  onResume,
  onRestart,
  onOpenControls,
  onOpenAchievements,
  onTitle,
}) => (
  <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#070b14]/75 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'coop' ? 'Squadron Menu' : 'Flight Paused'}
      className="w-full max-w-sm rounded-lg bg-[#111a2c] border border-slate-700/80 p-7 shadow-2xl"
    >
      <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-white">
        {mode === 'coop' ? 'Squadron Menu' : 'Flight Paused'}
      </h2>
      {challengeId === 'stock_nightmare' && (
        <p className="mt-1 text-xs font-semibold text-purple-300">
          Challenge Mode · Solar Delta vs Nightmare
        </p>
      )}
      {mode === 'coop' && (
        <p className="mt-1 text-xs text-slate-300">
          Co-op combat continues live in the arena while this menu is open.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Wave</div>
          <div className="font-mono-tabular text-xl font-bold text-slate-100">{wave}</div>
        </div>
        <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Score</div>
          <div className="font-mono-tabular text-xl font-bold text-amber-400">{score.toLocaleString()}</div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
        >
          Resume Flight
        </button>
        <button
          type="button"
          data-testid="pause-controls-btn"
          onClick={onOpenControls}
          className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
        >
          Controls
        </button>
        <button
          type="button"
          onClick={onOpenAchievements}
          className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
        >
          Flight Milestones
        </button>
        {mode === 'solo' && (
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
          >
            Restart
          </button>
        )}
        <button
          type="button"
          onClick={onTitle}
          className="w-full py-2.5 px-4 rounded-md bg-transparent hover:bg-slate-800/70 text-slate-300 font-medium text-sm transition-colors cursor-pointer"
        >
          {mode === 'coop' ? 'Leave Squadron' : 'Return to Title'}
        </button>
      </div>
    </div>
  </div>
);

interface UpgradeModalProps {
  wave: number;
  waitingForSquad: boolean;
  choices: UpgradeDef[];
  activeUpgrades: Record<UpgradeId, number>;
  onSelect: (id: UpgradeId) => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  wave,
  waitingForSquad,
  choices,
  activeUpgrades,
  onSelect,
}) => (
  <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#070b14]/75 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Wave Clear Flight Module Selection"
      className="w-full max-w-2xl rounded-lg bg-[#111a2c] border border-slate-700/80 p-7 shadow-2xl"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-amber-400">
          Wave {wave} Cleared
        </h2>
        <span className="text-xs font-medium text-slate-400">
          {waitingForSquad ? 'Module locked in — waiting for squadmates...' : 'Select 1 Flight Module [1–3]'}
        </span>
      </div>

      {waitingForSquad ? (
        <div className="mt-5 rounded-md bg-slate-900/90 border border-slate-800 p-6 text-center text-sm text-slate-300">
          Your wing upgrade is ready. Next wave launches as soon as all connected pilots choose or the countdown finishes.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {choices.map((u, idx) => {
            const rank = activeUpgrades[u.id] || 0;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelect(u.id)}
                className="text-left rounded-md bg-slate-900/95 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-400/70 p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <UpgradeIcon id={u.id} color={u.accent} />
                    <span className="font-mono-tabular text-xs font-bold text-slate-400 group-hover:text-amber-300">
                      [{idx + 1}] Lv {rank + 1}/{u.maxStacks}
                    </span>
                  </div>
                  <div className="mt-3 text-base font-bold text-white">{u.name}</div>
                  <div className="text-xs font-medium text-slate-400 mt-0.5">{u.role}</div>
                </div>
                <p className="text-xs leading-relaxed text-slate-200">{u.effect}</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  </div>
);

interface GameOverModalProps {
  summary: RunSummary;
  isCoopHost: boolean;
  showSyncPrompt: boolean;
  onRestart: () => void;
  onAdvanceLevel: () => void;
  onContinueEndless: () => void;
  onReturnToLobby: () => void;
  onOpenAccount: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  isCoopHost,
  showSyncPrompt,
  onRestart,
  onAdvanceLevel,
  onContinueEndless,
  onReturnToLobby,
  onOpenAccount,
  onTitle,
}) => {
  const isVictory = summary.outcome === 'victory';
  const isCoop = summary.mode === 'coop';
  const diffLabel = getDifficultyDef(summary.difficulty).label;
  const nextLevel = !isCoop && summary.hasNextLevel ? getLevelById((summary.levelId + 1) as LevelId) : null;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#070b14]/78 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isVictory ? 'Victory Summary' : 'Game Over Summary'}
        className="w-full max-w-md rounded-lg bg-[#111a2c] border border-slate-700/80 p-7 shadow-2xl my-auto"
      >
        <h2
          className={`font-display text-4xl font-extrabold tracking-wide uppercase ${
            isVictory ? 'text-amber-400' : 'text-rose-400'
          }`}
        >
          {isVictory ? `${summary.levelName} Cleared` : isCoop ? 'Squadron Down' : 'Aircraft Down'}
        </h2>
        <p className="mt-1 text-sm text-slate-300">
          {isVictory
            ? summary.challengeId === 'stock_nightmare'
              ? `Challenge Cleared in Solar Delta on ${diffLabel}${
                  summary.challengeBonusPoints > 0
                    ? ` · +${summary.challengeBonusPoints.toLocaleString()} Challenge Bonus`
                    : ''
                }`
              : isCoop && summary.mvpName
                ? `Cleared on ${diffLabel} · MVP: ${summary.mvpName}`
                : `Cleared on ${diffLabel} difficulty · Recorded in Match History.`
            : `${
                summary.challengeId === 'stock_nightmare' ? 'Solar Delta (Challenge) downed' : 'Downed'
              } by ${summary.eliminatedBy || 'Hostile Wing'} at Wave ${summary.waveReached} (${summary.levelName} · ${diffLabel}).`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Your Score</div>
            <div className="font-mono-tabular text-2xl font-bold text-amber-400">
              {summary.score.toLocaleString()}
            </div>
          </div>
          <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Points Earned</div>
            <div className="font-mono-tabular text-2xl font-bold text-sky-300">
              +{summary.pointsEarned.toLocaleString()}
            </div>
          </div>
          <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {isVictory ? 'Clear Time' : 'Hostiles Defeated'}
            </div>
            <div className="font-mono-tabular text-xl font-bold text-slate-100">
              {isVictory ? `${summary.clearTimeSeconds}s` : summary.enemiesDefeated}
            </div>
          </div>
          <div className="rounded bg-slate-900/90 border border-slate-800 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Close Calls
            </div>
            <div className="font-mono-tabular text-xl font-bold text-sky-400">
              {summary.closeCalls}
            </div>
          </div>
        </div>

        {isCoop && summary.squadStandings.length > 0 && (
          <div className="mt-4 rounded bg-slate-900/90 border border-slate-800 p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Squadron Standings
            </div>
            <ul className="divide-y divide-slate-800/80">
              {summary.squadStandings.map((pilot, idx) => (
                <li key={pilot.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-slate-500">0{idx + 1}.</span>
                    <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: pilot.color }} />
                    <span className="font-bold text-slate-100 truncate">{pilot.name}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono-tabular">
                    <span className="text-slate-400">{pilot.kills} kills</span>
                    <span className="font-bold text-amber-400">{pilot.score.toLocaleString()}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {!isCoop && isVictory && nextLevel && (
            <button
              type="button"
              onClick={onAdvanceLevel}
              className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              Advance to {nextLevel.name}
            </button>
          )}
          {!isCoop && isVictory && (
            <button
              type="button"
              onClick={onContinueEndless}
              className={`w-full py-2.5 px-4 rounded-md font-semibold text-sm transition-colors cursor-pointer ${
                nextLevel
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              Continue Endless Waves
            </button>
          )}
          {isCoop ? (
            isCoopHost && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                Return Squadron to Lobby
              </button>
            )
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className={`w-full py-2.5 px-4 rounded-md font-semibold text-sm transition-colors cursor-pointer ${
                isVictory
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {isVictory ? 'Play Again' : 'Try Again'}
            </button>
          )}
          {showSyncPrompt && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="w-full py-2 px-4 rounded-md bg-slate-800/80 hover:bg-slate-700 text-sky-300 font-medium text-xs transition-colors cursor-pointer"
            >
              Save Progress to a Pilot Callsign
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 px-4 rounded-md bg-transparent hover:bg-slate-800/70 text-slate-300 font-medium text-sm transition-colors cursor-pointer"
          >
            {isCoop ? 'Leave Squadron' : 'Return to Title'}
          </button>
        </div>
      </div>
    </div>
  );
};

export interface ModalRouterProps {
  phase: GamePhase;
  mode: GameMode;
  challengeId: ChallengeId | null;
  waitingForSquadUpgrade: boolean;
  isCoopHost: boolean;
  score: number;
  wave: number;
  upgradeChoices: UpgradeDef[];
  activeUpgrades: Record<UpgradeId, number>;
  summary: RunSummary | null;
  showSyncPrompt: boolean;
  onResume: () => void;
  onRestart: () => void;
  onAdvanceLevel: () => void;
  onReturnToLobby: () => void;
  onTitle: () => void;
  onSelectUpgrade: (id: UpgradeId) => void;
  onContinueEndless: () => void;
  onOpenControls: () => void;
  onOpenAchievements: () => void;
  onOpenAccount: () => void;
}

export const GameModals: React.FC<ModalRouterProps> = ({
  phase,
  mode,
  challengeId,
  waitingForSquadUpgrade,
  isCoopHost,
  score,
  wave,
  upgradeChoices,
  activeUpgrades,
  summary,
  showSyncPrompt,
  onResume,
  onRestart,
  onAdvanceLevel,
  onReturnToLobby,
  onTitle,
  onSelectUpgrade,
  onContinueEndless,
  onOpenControls,
  onOpenAchievements,
  onOpenAccount,
}) => {
  if (phase === 'paused') {
    return (
      <PauseModal
        mode={mode}
        challengeId={challengeId}
        score={score}
        wave={wave}
        onResume={onResume}
        onRestart={onRestart}
        onOpenControls={onOpenControls}
        onOpenAchievements={onOpenAchievements}
        onTitle={onTitle}
      />
    );
  }

  if (phase === 'upgrade' && (upgradeChoices.length > 0 || waitingForSquadUpgrade)) {
    return (
      <UpgradeModal
        wave={wave}
        waitingForSquad={waitingForSquadUpgrade}
        choices={upgradeChoices}
        activeUpgrades={activeUpgrades}
        onSelect={onSelectUpgrade}
      />
    );
  }

  if (phase === 'gameover' && summary) {
    return (
      <GameOverModal
        summary={summary}
        isCoopHost={isCoopHost}
        showSyncPrompt={showSyncPrompt}
        onRestart={onRestart}
        onAdvanceLevel={onAdvanceLevel}
        onContinueEndless={onContinueEndless}
        onReturnToLobby={onReturnToLobby}
        onOpenAccount={onOpenAccount}
        onTitle={onTitle}
      />
    );
  }

  return null;
};

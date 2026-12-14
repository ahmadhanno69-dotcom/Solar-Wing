import React, { useCallback, useEffect, useState } from 'react';
import { getSkinById } from '../game/rules';
import type { GlobalLeaderboardEntry } from '../game/types';
import { progressService, type AuthUser } from '../services/progressService';
import { LeaderboardIcon } from './GameIcons';

interface LeaderboardModalProps {
  currentUser: AuthUser | null;
  isOnline: boolean;
  onOpenAccount: () => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  currentUser,
  isOnline,
  onOpenAccount,
  onClose,
}) => {
  const [entries, setEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      setError('You are offline. Reconnect to view live global pilot standings.');
      return;
    }
    setLoading(true);
    setError(null);
    const result = await progressService.fetchGlobalLeaderboard();
    setEntries(result.entries);
    setError(result.error || null);
    setLoading(false);
  }, [isOnline]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/82 p-4 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Leaderboard"
        data-testid="leaderboard-dialog"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-lg bg-[#111a2c] border border-slate-700/80 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <LeaderboardIcon className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-white leading-none">
                Global Leaderboard
              </h2>
              <div className="mt-1 text-xs text-slate-400">
                Real rankings of signed-in Solar Wing pilots · Unsigned guests are excluded
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              disabled={loading || !isOnline}
              className="px-3.5 py-2 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-sky-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
            >
              Close [Esc]
            </button>
          </div>
        </div>

        {/* Sign-in Notice for Guests */}
        {!currentUser && (
          <div
            data-testid="leaderboard-guest-notice"
            className="mx-6 mt-4 rounded-md bg-amber-950/35 border border-amber-500/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="text-xs text-amber-100 leading-relaxed">
              You are flying as an unsigned local guest, so your scores are not listed globally. Sign in or create a pilot account to rank on the leaderboard.
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAccount();
              }}
              className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pilot Sign In
            </button>
          </div>
        )}

        {/* Standings Body */}
        <div className="p-6 overflow-y-auto">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Loading signed-in pilot standings...
            </div>
          ) : error ? (
            <div className="rounded-md bg-rose-950/40 border border-rose-500/40 px-4 py-6 text-center text-xs text-rose-200">
              {error}
            </div>
          ) : entries.length === 0 ? (
            <div
              data-testid="leaderboard-empty"
              className="rounded-md bg-slate-900/70 border border-slate-800 px-4 py-10 text-center"
            >
              <div className="text-sm font-bold text-white">No Signed-In Pilots Ranked Yet</div>
              <p className="mt-1.5 text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Only pilots who have signed in with an account appear on the Global Leaderboard. Sign in and complete a flight to claim #1.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-800 bg-slate-950/45">
              <table className="w-full text-left border-collapse" data-testid="leaderboard-table">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4">Rank</th>
                    <th className="py-3 px-4">Pilot</th>
                    <th className="py-3 px-4 hidden sm:table-cell">Craft</th>
                    <th className="py-3 px-4 text-right">Best Score</th>
                    <th className="py-3 px-4 text-right">Wave</th>
                    <th className="py-3 px-4 text-right hidden sm:table-cell">Clears</th>
                    <th className="py-3 px-4 text-right hidden md:table-cell">Kills</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {entries.map((entry) => {
                    const isMe = Boolean(
                      currentUser &&
                        currentUser.username.toLowerCase() === entry.username.toLowerCase()
                    );
                    const skin = getSkinById(entry.equippedSkin);

                    return (
                      <tr
                        key={entry.username}
                        data-testid={`leaderboard-row-${entry.username}`}
                        className={isMe ? 'bg-sky-950/35' : 'hover:bg-slate-900/60'}
                      >
                        <td className="py-3 px-4 font-mono-tabular font-bold">
                          <span
                            className={
                              entry.rank === 1
                                ? 'text-amber-400'
                                : entry.rank === 2
                                  ? 'text-slate-200'
                                  : entry.rank === 3
                                    ? 'text-orange-400'
                                    : 'text-slate-500'
                            }
                          >
                            #{entry.rank}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">{entry.username}</span>
                            {isMe && (
                              <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 border border-sky-500/45 bg-sky-950/60 px-1.5 py-0.5 rounded-sm">
                                You
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 hidden sm:table-cell">
                          <span className="inline-flex items-center gap-1.5 text-slate-300">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: skin.primaryColor }}
                            />
                            <span>{skin.name}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold text-amber-400">
                          {entry.bestScore.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                          {entry.highestWave}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-emerald-400 hidden sm:table-cell">
                          {entry.victories.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-slate-300 hidden md:table-cell">
                          {entry.totalEnemiesDefeated.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

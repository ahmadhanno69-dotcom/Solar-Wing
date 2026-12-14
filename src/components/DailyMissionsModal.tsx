import React from 'react';
import { getMissionDefById, getTodayDateKey, sanitizeDailyMissionState } from '../game/missions';
import { getSpendablePoints } from '../game/rules';
import type { DailyMissionDef, PlayerProgress } from '../game/types';
import { MissionIcon } from './GameIcons';

interface DailyMissionsModalProps {
  progress: PlayerProgress;
  pilotUsername: string | null;
  onClose: () => void;
}

export const DailyMissionsModal: React.FC<DailyMissionsModalProps> = ({
  progress,
  pilotUsername,
  onClose,
}) => {
  const todayKey = getTodayDateKey();
  const missionState = sanitizeDailyMissionState(progress.dailyMissions, todayKey);
  const completedCount = missionState.missions.filter((m) => m.completed).length;
  const pointsEarnedToday = missionState.missions.reduce((sum, entry) => {
    if (!entry.rewarded) return sum;
    const def = getMissionDefById(entry.id);
    return sum + (def?.rewardPoints ?? 0);
  }, 0);
  const spendablePoints = getSpendablePoints(progress);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/82 p-4 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Daily Missions"
        data-testid="daily-missions-dialog"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-lg bg-[#111a2c] border border-slate-700/80 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <MissionIcon className="w-6 h-6 text-sky-400 shrink-0" />
            <div>
              <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-white leading-none">
                Daily Missions
              </h2>
              <div className="mt-1 text-xs text-slate-400">
                Rotation {missionState.dateKey} (UTC) ·{' '}
                <span className="font-mono-tabular text-sky-300 font-semibold">
                  {completedCount} / {missionState.missions.length} Completed
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Close [Esc]
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 gap-3 px-6 py-4 bg-slate-950/50 border-b border-slate-800">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Pilot Callsign
            </div>
            <div className="text-sm font-bold text-white mt-0.5 truncate">
              {pilotUsername || 'Local Pilot'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Bonus Earned Today
            </div>
            <div className="font-mono-tabular text-lg font-bold text-emerald-400 mt-0.5">
              +{pointsEarnedToday.toLocaleString()} pts
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Available Points
            </div>
            <div className="font-mono-tabular text-lg font-bold text-amber-400 mt-0.5">
              {spendablePoints.toLocaleString()} pts
            </div>
          </div>
        </div>

        {/* Mission Cards */}
        <div className="p-6 overflow-y-auto flex flex-col gap-3.5">
          {missionState.missions.map((entry, idx) => {
            const def = getMissionDefById(entry.id);
            if (!def) return null;
            const current = Math.min(def.target, entry.progress);
            const ratio = Math.min(1, current / def.target);

            return (
              <div
                key={entry.id}
                data-testid={`daily-mission-card-${entry.id}`}
                className={`rounded-md p-4 border transition-colors ${
                  entry.completed
                    ? 'bg-emerald-950/25 border-emerald-500/55'
                    : 'bg-slate-900/80 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[11px] font-bold text-slate-500">
                        0{idx + 1}
                      </span>
                      <h3 className="text-base font-bold text-white">{def.title}</h3>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-sm border ${
                          entry.completed
                            ? 'text-emerald-300 border-emerald-500/50 bg-emerald-950/60'
                            : 'text-sky-300 border-sky-500/40 bg-sky-950/40'
                        }`}
                      >
                        {entry.completed ? 'Completed · Rewarded' : 'In Progress'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300 leading-relaxed">{def.description}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Reward
                    </div>
                    <div className="font-mono-tabular text-base font-bold text-amber-400">
                      +{def.rewardPoints.toLocaleString()} pts
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>Mission Objective</span>
                    <span className="font-mono-tabular font-semibold text-slate-200">
                      {current.toLocaleString()} / {def.target.toLocaleString()}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-sm bg-slate-950 overflow-hidden">
                    <div
                      className="h-full origin-left transition-transform duration-150"
                      style={{
                        transform: `scaleX(${ratio})`,
                        backgroundColor: entry.completed ? '#34d399' : def.accent,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
            Mission bonus points are automatically credited to your spendable hangar balance as soon as each objective reaches 100%, and rotate daily at 00:00 UTC.
          </p>
        </div>
      </div>
    </div>
  );
};

export const MissionToastBanner: React.FC<{
  mission: DailyMissionDef | null;
}> = ({ mission }) => {
  if (!mission) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="mission-complete-toast"
      className="fixed bottom-5 left-5 z-20 pointer-events-none flex items-center gap-3 rounded-md bg-[#111a2c] border border-emerald-400/70 px-4 py-3 shadow-xl max-w-xs"
    >
      <MissionIcon className="w-6 h-6 text-emerald-400 shrink-0" />
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
          Daily Mission Complete · +{mission.rewardPoints.toLocaleString()} pts
        </div>
        <div className="text-sm font-bold text-white">{mission.title}</div>
      </div>
    </div>
  );
};

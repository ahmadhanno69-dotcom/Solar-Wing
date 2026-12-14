import React from 'react';
import { ACHIEVEMENT_CATALOG } from '../game/achievements';
import { formatShortHudKey, type KeyBindings } from '../game/controls';
import type { HudSnapshot } from '../game/types';
import {
  DashIcon,
  MusicIcon,
  MuteIcon,
  NovaIcon,
  PauseIcon,
  RestartIcon,
  TrophyIcon,
  VitalitySocketIcon,
} from './GameIcons';

interface HudOverlayProps {
  hud: HudSnapshot;
  keybindings: KeyBindings;
  unlockedCount: number;
  touchControlsVisible?: boolean;
  dashBarRef: React.RefObject<HTMLDivElement | null>;
  novaBarRef: React.RefObject<HTMLDivElement | null>;
  onOpenAchievements: () => void;
  onOpenMusic: () => void;
  onToggleAutoFire: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  keybindings,
  unlockedCount,
  touchControlsVisible = false,
  dashBarRef,
  novaBarRef,
  onOpenAchievements,
  onOpenMusic,
  onToggleAutoFire,
  onToggleMute,
  onPause,
  onRestart,
}) => {
  const novaReady = hud.novaCharge >= 100;
  const dashShort = formatShortHudKey(keybindings.dash);
  const novaShort = formatShortHudKey(keybindings.nova);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none p-4 sm:p-6 flex flex-col justify-between">
      {/* Top Perimeter Row */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        {/* Top-Left Cluster: Vitality Pips + Dash & Nova Meters */}
        <div className="flex flex-col gap-2 min-w-0 max-w-full">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400 hud-stroke">
              Hull
            </span>
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-slate-100 hud-stroke">
              {hud.hp}/{hud.maxHp}
            </span>
            <div className="flex items-center gap-1 ml-0.5 sm:ml-1">
              {Array.from({ length: hud.maxHp }).map((_, idx) => {
                let state: 'full' | 'damaged' | 'empty' = 'empty';
                if (idx < hud.hp) {
                  state = 'full';
                } else if (idx < Math.ceil(hud.ghostHp)) {
                  state = 'damaged';
                }
                return <VitalitySocketIcon key={idx} state={state} />;
              })}
            </div>
          </div>

          {/* Dash & Nova Charge Bars (mutated directly at 60-120fps via refs) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:gap-4">
            <div className="flex items-center gap-1.5">
              <DashIcon />
              <div className="w-14 sm:w-20 h-2 rounded-sm bg-slate-900/90 border border-slate-700/80 overflow-hidden">
                <div
                  ref={dashBarRef}
                  className="h-full w-full bg-sky-400 origin-left transition-none"
                  style={{ transform: `scaleX(${hud.dashReadyRatio})` }}
                />
              </div>
              <span
                data-testid="hud-dash-key"
                className="text-[10px] font-mono-tabular text-slate-400 hud-stroke whitespace-nowrap"
              >
                {dashShort}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <NovaIcon ready={novaReady} />
              <div className="w-16 sm:w-24 h-2 rounded-sm bg-slate-900/90 border border-slate-700/80 overflow-hidden">
                <div
                  ref={novaBarRef}
                  className={`h-full w-full origin-left transition-none ${
                    novaReady ? 'bg-amber-400' : 'bg-amber-500/80'
                  }`}
                  style={{ transform: `scaleX(${hud.novaCharge / 100})` }}
                />
              </div>
              <span
                data-testid="hud-nova-key"
                className={`text-[10px] font-mono-tabular font-bold hud-stroke whitespace-nowrap ${
                  novaReady ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                {novaReady ? `${novaShort} READY` : `${hud.novaCharge}% · ${novaShort}`}
              </span>
            </div>
          </div>

          {hud.challengeId === 'stock_nightmare' && (
            <div
              data-testid="hud-challenge-status"
              className="inline-flex items-center gap-2 self-start rounded bg-slate-900/90 border border-purple-400/50 px-2.5 py-1 text-[11px] font-semibold text-purple-200 whitespace-nowrap"
            >
              <span>Challenge: Solar Delta</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300">Nightmare</span>
            </div>
          )}

          {hud.difficulty === 'dynamic' && (
            <div
              data-testid="hud-dynamic-status"
              className="inline-flex items-center gap-2 self-start rounded bg-slate-900/85 border border-emerald-500/45 px-2.5 py-1 text-[11px] font-mono-tabular"
            >
              <span
                className={`font-bold uppercase tracking-wider ${
                  (hud.dynamicTier || 0) > 0
                    ? 'text-emerald-300'
                    : hud.combo >= 4
                      ? 'text-amber-300'
                      : 'text-slate-300'
                }`}
              >
                DYN T{hud.dynamicTier || 0}
              </span>
              {(hud.dynamicTier || 0) > 0 ? (
                <span className="text-emerald-200 font-semibold">
                  +{hud.dynamicHpBonusPct || 0}% HP · +{hud.dynamicAggressionBonusPct || 0}% AGG
                </span>
              ) : (
                <span className="text-slate-300">
                  {hud.combo >= 4
                    ? `x4+ ${Math.min(30, Math.floor(hud.dynamicStreakSeconds || 0))}s/30s`
                    : 'Hold x4+ 30s'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Center Cluster: Boss HP (Active Only During Boss Waves) */}
        {hud.bossName && (
          <div className="hidden sm:flex flex-col items-center gap-1 w-72 pt-0.5">
            <div className="flex items-center justify-between w-full text-xs font-bold tracking-wider uppercase hud-stroke">
              <span className="text-rose-400">{hud.bossName}</span>
              <span className="font-mono-tabular text-slate-200">{hud.bossHpText}</span>
            </div>
            <div className="w-full h-2.5 rounded-sm bg-slate-900/95 border border-rose-500/50 overflow-hidden">
              <div
                className="h-full bg-rose-500 origin-left transition-transform duration-100"
                style={{ transform: `scaleX(${hud.bossHpRatio})` }}
              />
            </div>
          </div>
        )}

        {/* Top-Right Cluster: Wave, Score, Combo & Utility Controls */}
        <div className="flex flex-wrap items-center justify-end gap-3 sm:gap-5 ml-auto">
          <div className="flex items-baseline gap-3 sm:gap-5 text-right">
            <div>
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-400 hud-stroke whitespace-nowrap">
                {hud.levelName}
              </div>
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-none text-slate-100 tabular-nums hud-stroke whitespace-nowrap">
                Wave {hud.wave}
                {hud.wave <= hud.targetVictoryWave && (
                  <span className="text-xs sm:text-sm font-semibold text-slate-400">
                    /{hud.targetVictoryWave}
                  </span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-400 hud-stroke">
                Score
              </div>
              <div
                data-testid="hud-score"
                className="font-display text-2xl sm:text-3xl font-extrabold leading-none text-amber-400 tabular-nums hud-stroke"
              >
                {hud.score.toLocaleString()}
              </div>
            </div>

            {hud.combo > 1 && (
              <div>
                <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-amber-300 hud-stroke">
                  Combo
                </div>
                <div className="font-display text-xl sm:text-2xl font-extrabold leading-none text-white tabular-nums hud-stroke">
                  x{hud.combo}
                </div>
              </div>
            )}
          </div>

          {/* Utility Buttons */}
          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Auto-Fire ${hud.autoFire ? 'On' : 'Off'}`}
              title="Toggle Auto-Fire [F]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutoFire();
              }}
              className={`h-8 sm:h-9 px-2 sm:px-2.5 rounded-md border text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                hud.autoFire
                  ? 'bg-amber-500 border-amber-400 text-slate-950'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/80 text-slate-300'
              }`}
            >
              <span>Auto [F]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Achievements (${unlockedCount} of ${ACHIEVEMENT_CATALOG.length})`}
              title="Achievements [T]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenAchievements();
              }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <TrophyIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
              <span className="font-mono-tabular text-[11px] sm:text-xs font-bold text-amber-400">
                {unlockedCount}/{ACHIEVEMENT_CATALOG.length}
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-music-btn"
              aria-label="Open Music & Spotify"
              title="Music & Spotify"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMusic();
              }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/45 text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <MusicIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline text-xs font-semibold text-slate-200">Music</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.isMuted ? 'Unmute audio' : 'Mute audio'}
              title="Mute [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <MuteIcon muted={hud.isMuted} />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              title="Pause [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <PauseIcon />
            </button>
            {hud.mode === 'solo' && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart flight"
                title="Restart [R]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
              >
                <RestartIcon />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Hostiles Remaining + Co-Op Squadron Strip */}
      <div
        className={`flex flex-wrap items-end justify-between gap-4 ${
          touchControlsVisible ? 'pb-36 sm:pb-44' : ''
        }`}
      >
        <div className="flex flex-col gap-2">
          {hud.mode === 'coop' && hud.squadPilots.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {hud.squadPilots.map((pilot) => (
                <div
                  key={pilot.id}
                  className="rounded bg-[#111a2c]/90 border border-slate-700/80 px-2.5 py-1.5 flex items-center gap-2 text-xs"
                >
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: pilot.color }}
                  />
                  <span className="font-semibold text-slate-100 max-w-[104px] truncate">
                    {pilot.name}
                  </span>
                  <span
                    className={`font-mono-tabular font-bold ${
                      pilot.alive ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {pilot.alive ? `${pilot.hp}/${pilot.maxHp}` : 'DOWN'}
                  </span>
                  <span className="font-mono-tabular text-amber-300">
                    {pilot.score.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-4 text-xs font-medium text-slate-400 tabular-nums hud-stroke">
            <span>
              Hostiles Remaining{' '}
              <span className="ml-1.5 font-mono-tabular font-bold text-slate-200">
                {hud.enemiesRemaining}
              </span>
            </span>
            {hud.closeCalls > 0 && (
              <span>
                Close Calls{' '}
                <span className="ml-1 font-mono-tabular font-bold text-sky-400">{hud.closeCalls}</span>
              </span>
            )}
            {hud.mode === 'coop' && hud.roomCode && (
              <span>
                Squadron Room{' '}
                <span className="ml-1 font-mono-tabular font-bold text-sky-300">{hud.roomCode}</span>
              </span>
            )}
          </div>
        </div>

        {hud.mode === 'coop' && !hud.localAlive && (
          <div className="rounded bg-rose-950/85 border border-rose-500/60 px-3.5 py-2 text-xs font-semibold text-rose-200">
            Aircraft Down — A wingman flying nearby can revive your craft
          </div>
        )}
      </div>
    </div>
  );
};

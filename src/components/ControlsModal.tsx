import React, { useEffect, useState } from 'react';
import {
  ARROW_PRESET_KEYBINDINGS,
  CONTROL_ACTION_DEFS,
  DEFAULT_KEYBINDINGS,
  ESDF_PRESET_KEYBINDINGS,
  assignKeybinding,
  formatKeyCodeLabel,
  type ControlAction,
  type KeyBindings,
  type TouchControlsMode,
} from '../game/controls';

interface ControlsModalProps {
  keybindings: KeyBindings;
  touchMode: TouchControlsMode;
  hideJoystick: boolean;
  isTouchDevice: boolean;
  onChange: (next: KeyBindings) => void;
  onChangeTouchMode: (mode: TouchControlsMode) => void;
  onChangeHideJoystick: (hide: boolean) => void;
  onReset: () => void;
  onClose: () => void;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({
  keybindings,
  touchMode,
  hideJoystick,
  isTouchDevice,
  onChange,
  onChangeTouchMode,
  onChangeHideJoystick,
  onReset,
  onClose,
}) => {
  const [listeningAction, setListeningAction] = useState<ControlAction | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  useEffect(() => {
    if (!listeningAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setListeningAction(null);
        setStatusMessage({ text: 'Rebinding cancelled.', tone: 'info' });
        return;
      }

      const res = assignKeybinding(keybindings, listeningAction, e.code);
      if (res.error) {
        setStatusMessage({ text: res.error, tone: 'error' });
        return;
      }

      onChange(res.bindings);
      const targetDef = CONTROL_ACTION_DEFS.find((d) => d.id === listeningAction);
      if (res.swappedWith) {
        const swappedDef = CONTROL_ACTION_DEFS.find((d) => d.id === res.swappedWith);
        setStatusMessage({
          text: `Bound ${targetDef?.label || listeningAction} to ${formatKeyCodeLabel(e.code)} (swapped with ${swappedDef?.label || res.swappedWith}).`,
          tone: 'info',
        });
      } else {
        setStatusMessage({
          text: `${targetDef?.label || listeningAction} set to ${formatKeyCodeLabel(e.code)}.`,
          tone: 'info',
        });
      }
      setListeningAction(null);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [listeningAction, keybindings, onChange]);

  const movementActions = CONTROL_ACTION_DEFS.filter((d) => d.group === 'movement');
  const abilityActions = CONTROL_ACTION_DEFS.filter((d) => d.group === 'ability');

  const applyPreset = (preset: KeyBindings, name: string) => {
    setListeningAction(null);
    onChange(preset);
    setStatusMessage({ text: `Applied ${name} layout.`, tone: 'info' });
  };

  const isPresetActive = (preset: KeyBindings) =>
    CONTROL_ACTION_DEFS.every((d) => keybindings[d.id] === preset[d.id]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/82 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Flight Controls"
        data-testid="controls-modal"
        className="w-full max-w-lg rounded-lg bg-[#111a2c] border border-slate-700/80 p-6 shadow-2xl my-auto"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide uppercase text-white">
              Flight Controls
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Click any binding below, then press a keyboard key to customize Movement, Dash, or Nova.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        {/* Quick Presets */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Layouts
          </span>
          <div className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-900 border border-slate-800">
            <button
              type="button"
              data-testid="preset-wasd-btn"
              onClick={() => applyPreset(DEFAULT_KEYBINDINGS, 'WASD + Space / Q')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isPresetActive(DEFAULT_KEYBINDINGS)
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              WASD Default
            </button>
            <button
              type="button"
              data-testid="preset-arrows-btn"
              onClick={() => applyPreset(ARROW_PRESET_KEYBINDINGS, 'Arrow Keys')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isPresetActive(ARROW_PRESET_KEYBINDINGS)
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Arrows
            </button>
            <button
              type="button"
              data-testid="preset-esdf-btn"
              onClick={() => applyPreset(ESDF_PRESET_KEYBINDINGS, 'ESDF')}
              className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isPresetActive(ESDF_PRESET_KEYBINDINGS)
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              ESDF
            </button>
          </div>
        </div>

        {/* Movement Keys */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Movement Thrusters
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {movementActions.map((def) => {
              const isListening = listeningAction === def.id;
              const code = keybindings[def.id];
              return (
                <div
                  key={def.id}
                  className="rounded-md bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{def.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{def.description}</div>
                  </div>
                  <button
                    type="button"
                    data-testid={`rebind-${def.id}`}
                    onClick={() => {
                      setStatusMessage(null);
                      setListeningAction(isListening ? null : def.id);
                    }}
                    className={`min-w-[82px] px-3 py-1.5 rounded border font-mono-tabular text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isListening
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-100'
                    }`}
                  >
                    {isListening ? 'Press Key...' : formatKeyCodeLabel(code)}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ability Keys (Space Dash & Q Nova) */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Dash &amp; Nova Abilities
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {abilityActions.map((def) => {
              const isListening = listeningAction === def.id;
              const code = keybindings[def.id];
              return (
                <div
                  key={def.id}
                  className="rounded-md bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">{def.label}</div>
                    <div className="text-[11px] text-slate-400 truncate">{def.description}</div>
                  </div>
                  <button
                    type="button"
                    data-testid={`rebind-${def.id}`}
                    onClick={() => {
                      setStatusMessage(null);
                      setListeningAction(isListening ? null : def.id);
                    }}
                    className={`min-w-[82px] px-3 py-1.5 rounded border font-mono-tabular text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isListening
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-sky-300'
                    }`}
                  >
                    {isListening ? 'Press Key...' : formatKeyCodeLabel(code)}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {statusMessage && (
          <div
            data-testid="controls-status-msg"
            className={`mt-4 rounded px-3 py-2 text-xs font-medium border ${
              statusMessage.tone === 'error'
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                : 'bg-slate-900 border-slate-700/80 text-sky-300'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Touch Controls Mode (Phone & Tablet) */}
        <div className="mt-4 pt-3.5 border-t border-slate-800/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                Phone &amp; Tablet Touch Pad
              </div>
              <div className="text-[11px] text-slate-400">
                Virtual joystick, Shoot, Auto-Fire, Dash &amp; Nova · For better performance and gameplay, play on a laptop, desktop, or PC.
              </div>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-900 border border-slate-800">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'always', label: 'Always On' },
                  { id: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`touch-mode-${opt.id}`}
                  onClick={() => {
                    onChangeTouchMode(opt.id);
                    setStatusMessage({
                      text: `Touch joystick & Shoot/Auto pad set to ${opt.label}.`,
                      tone: 'info',
                    });
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    touchMode === opt.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div
            data-testid="hide-joystick-row"
            className="rounded-md bg-slate-900/90 border border-slate-800 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="max-w-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                Hide Joystick (Phone &amp; Tablet Only)
              </div>
              <div className="text-[11px] text-slate-400">
                {isTouchDevice
                  ? 'If you hide the joystick, you can still touch & drag that area to steer while it is not shown (not for laptop/PC).'
                  : 'Phone & tablet only — not available on laptop/desktop/PC (use Keyboard + Mouse on laptop).'}
              </div>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-950 border border-slate-800">
              <button
                type="button"
                data-testid="joystick-show-btn"
                disabled={!isTouchDevice}
                onClick={() => {
                  onChangeHideJoystick(false);
                  setStatusMessage({
                    text: 'Joystick shown on phone/tablet touch pad.',
                    tone: 'info',
                  });
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isTouchDevice
                    ? 'text-slate-500 cursor-not-allowed'
                    : !hideJoystick
                      ? 'bg-emerald-500 text-slate-950 cursor-pointer'
                      : 'text-slate-300 hover:text-white cursor-pointer'
                }`}
              >
                Show
              </button>
              <button
                type="button"
                data-testid="joystick-hide-btn"
                disabled={!isTouchDevice}
                onClick={() => {
                  onChangeHideJoystick(true);
                  setStatusMessage({
                    text: 'Joystick hidden visually — touch & drag the left pad to keep steering while hidden.',
                    tone: 'info',
                  });
                }}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isTouchDevice
                    ? 'text-slate-500 cursor-not-allowed'
                    : hideJoystick
                      ? 'bg-amber-500 text-slate-950 cursor-pointer'
                      : 'text-slate-300 hover:text-white cursor-pointer'
                }`}
              >
                {isTouchDevice ? 'Hide (Still Active)' : 'Not for Laptop'}
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 text-[11px] text-slate-400">
          Mouse aims &amp; fires · F toggles Auto-Fire · Esc cancels rebinding or pauses flight.
        </div>

        <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="reset-controls-btn"
            onClick={() => {
              setListeningAction(null);
              onReset();
              setStatusMessage({ text: 'Restored default controls (WASD · Space · Q).', tone: 'info' });
            }}
            className="px-3.5 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            data-testid="save-controls-btn"
            onClick={onClose}
            className="px-5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold uppercase tracking-wider cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

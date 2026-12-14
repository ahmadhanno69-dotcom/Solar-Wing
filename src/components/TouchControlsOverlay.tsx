import React, { useCallback, useRef, useState } from 'react';

interface TouchControlsOverlayProps {
  autoFire: boolean;
  dashReadyRatio: number;
  novaCharge: number;
  hideJoystick?: boolean;
  onMove: (ix: number, iy: number) => void;
  onShootChange: (firing: boolean) => void;
  onToggleAutoFire: () => void;
  onDash: () => void;
  onNova: () => void;
}

const MAX_KNOB_PX = 42;

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  autoFire,
  dashReadyRatio,
  novaCharge,
  hideJoystick = false,
  onMove,
  onShootChange,
  onToggleAutoFire,
  onDash,
  onNova,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const shootPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [shootPressed, setShootPressed] = useState(false);

  const updateJoystickFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const maxR = Math.max(MAX_KNOB_PX, rect.width * 0.36);

      if (dist <= 0.01) {
        setKnobOffset({ x: 0, y: 0 });
        onMove(0, 0);
        return;
      }

      const clampedDist = Math.min(maxR, dist);
      const nx = dx / dist;
      const ny = dy / dist;
      const mag = clampedDist / maxR;

      setKnobOffset({ x: nx * clampedDist, y: ny * clampedDist });
      onMove(nx * mag, ny * mag);
    },
    [onMove]
  );

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/non-active pointer capture failures
    }
    setJoyActive(true);
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    joyPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures on inactive pointers
    }
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleShootDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (shootPointerIdRef.current !== null) return;
    shootPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/non-active pointer capture failures
    }
    setShootPressed(true);
    onShootChange(true);
  };

  const handleShootUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (shootPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    shootPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release failures on inactive pointers
    }
    setShootPressed(false);
    onShootChange(false);
  };

  const dashReady = dashReadyRatio >= 0.99;
  const novaReady = novaCharge >= 100;

  return (
    <div
      data-testid="touch-controls-overlay"
      className="fixed inset-x-0 bottom-0 z-10 pointer-events-none px-4 pb-5 sm:px-8 sm:pb-8 flex items-end justify-between gap-4 select-none touch-none"
    >
      {/* Left: Virtual Movement Joystick (Phone & Tablet; invisible when hideJoystick is enabled yet still playable) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1.5">
        <div
          ref={baseRef}
          role="application"
          aria-label={
            hideJoystick
              ? 'Hidden Virtual Flight Joystick (touch & drag to steer)'
              : 'Virtual Flight Joystick'
          }
          data-testid="touch-joystick"
          data-joystick-hidden={hideJoystick ? 'true' : 'false'}
          onPointerDown={handleJoyDown}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyUp}
          onPointerCancel={handleJoyUp}
          className={`relative rounded-full border-2 flex items-center justify-center touch-none transition-colors ${
            hideJoystick
              ? 'w-36 h-36 sm:w-44 sm:h-44 opacity-0'
              : `w-28 h-28 sm:w-36 sm:h-36 ${
                  joyActive
                    ? 'bg-slate-900/70 border-amber-400/80'
                    : 'bg-slate-950/55 border-slate-500/50'
                }`
          }`}
        >
          {/* Subtle crosshair ticks inside joystick base */}
          <div className="absolute inset-3 rounded-full border border-slate-600/35 pointer-events-none" />
          <div className="absolute w-px h-3 top-2 bg-slate-500/45 pointer-events-none" />
          <div className="absolute w-px h-3 bottom-2 bg-slate-500/45 pointer-events-none" />
          <div className="absolute h-px w-3 left-2 bg-slate-500/45 pointer-events-none" />
          <div className="absolute h-px w-3 right-2 bg-slate-500/45 pointer-events-none" />

          {/* Movable Thumbstick Puck */}
          <div
            data-testid="touch-joystick-knob"
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 shadow-lg pointer-events-none transition-colors ${
              joyActive
                ? 'bg-amber-400/90 border-white'
                : 'bg-slate-800/90 border-slate-300/70'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
            }}
          />
        </div>
        {!hideJoystick && (
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300/80 hud-stroke">
            Move
          </span>
        )}
      </div>

      {/* Right: Auto, Dash, Nova & Primary Shoot Buttons */}
      <div className="pointer-events-auto flex items-end gap-2.5 sm:gap-3.5">
        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            data-testid="touch-auto-btn"
            aria-pressed={autoFire}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleAutoFire();
            }}
            className={`px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-md border text-xs sm:text-sm font-bold uppercase tracking-wider touch-none cursor-pointer transition-colors ${
              autoFire
                ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-lg shadow-amber-950/40'
                : 'bg-slate-900/85 border-slate-600/80 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {autoFire ? 'Auto: On' : 'Auto: Off'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="touch-dash-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDash();
              }}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center text-[11px] font-bold uppercase tracking-wider touch-none cursor-pointer transition-colors ${
                dashReady
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200 active:bg-sky-400 active:text-slate-950'
                  : 'bg-slate-950/70 border-slate-700 text-slate-400'
              }`}
            >
              <span>Dash</span>
              <span className="font-mono-tabular text-[9px] opacity-80">
                {Math.round(dashReadyRatio * 100)}%
              </span>
            </button>

            <button
              type="button"
              data-testid="touch-nova-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onNova();
              }}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center text-[11px] font-bold uppercase tracking-wider touch-none cursor-pointer transition-colors ${
                novaReady
                  ? 'bg-amber-500/35 border-amber-300 text-amber-200 active:bg-amber-400 active:text-slate-950'
                  : 'bg-slate-950/70 border-slate-700 text-slate-400'
              }`}
            >
              <span>Nova</span>
              <span className="font-mono-tabular text-[9px] opacity-80">
                {novaReady ? 'READY' : `${Math.round(novaCharge)}%`}
              </span>
            </button>
          </div>
        </div>

        <button
          type="button"
          data-testid="touch-shoot-btn"
          aria-pressed={shootPressed}
          onPointerDown={handleShootDown}
          onPointerUp={handleShootUp}
          onPointerCancel={handleShootUp}
          className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 flex flex-col items-center justify-center font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider touch-none cursor-pointer shadow-xl transition-transform ${
            shootPressed
              ? 'bg-amber-400 border-white text-slate-950 scale-95'
              : 'bg-rose-600/80 border-rose-300/80 text-white hover:bg-rose-500/85'
          }`}
        >
          Shoot
        </button>
      </div>
    </div>
  );
};

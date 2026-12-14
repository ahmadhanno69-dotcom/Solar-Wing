import React, { useEffect, useRef, useState } from 'react';
import { progressService, type AuthUser } from '../services/progressService';
import { PilotIcon } from './GameIcons';

interface AccountModalProps {
  currentUser: AuthUser | null;
  lastUsername: string | null;
  onLogin: (username: string, passcode: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  onRegister: (
    username: string,
    passcode: string
  ) => Promise<{ ok: true } | { ok: false; error: string; code?: string }>;
  onLogout: () => void;
  onSkipLocal: () => void;
  onClose: () => void;
}

const USERNAME_RE = /^[A-Za-z0-9_-]{3,24}$/;

export const AccountModal: React.FC<AccountModalProps> = ({
  currentUser,
  lastUsername,
  onLogin,
  onRegister,
  onLogout,
  onSkipLocal,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(lastUsername ? 'login' : 'register');
  const [username, setUsername] = useState(lastUsername || '');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (mode !== 'register' || currentUser) {
      setUsernameStatus('idle');
      return;
    }
    const trimmed = username.trim();
    if (!USERNAME_RE.test(trimmed)) {
      setUsernameStatus('idle');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      const res = await progressService.checkUsernameAvailable(trimmed);
      if (cancelled || !res || !res.valid) {
        if (!cancelled) setUsernameStatus('idle');
        return;
      }
      setUsernameStatus(res.available ? 'available' : 'taken');
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, username, currentUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUsername = username.trim();

    if (mode === 'register' && usernameStatus === 'taken') {
      setError('That username is already taken by another pilot. Please change your username to sign up.');
      usernameInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    if (mode === 'login') {
      const res = await onLogin(trimmedUsername, passcode);
      setSubmitting(false);
      if (!res.ok) {
        setError('error' in res ? res.error : 'Authentication failed');
        return;
      }
      onClose();
      return;
    }

    const res = await onRegister(trimmedUsername, passcode);
    setSubmitting(false);
    if (!res.ok) {
      if ('code' in res && res.code === 'USERNAME_TAKEN') {
        setUsernameStatus('taken');
        usernameInputRef.current?.focus();
      }
      setError('error' in res ? res.error : 'Sign up failed');
      return;
    }
    onClose();
  };

  const isTakenWarning = mode === 'register' && usernameStatus === 'taken';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/82 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilot Account Sign In"
        className="w-full max-w-md rounded-lg bg-[#111a2c] border border-slate-700/80 p-7 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <PilotIcon className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase text-white">
              Pilot Account
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>

        {currentUser ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Active Cross-Browser Sync
              </div>
              <div className="mt-1 text-lg font-bold text-amber-400">{currentUser.username}</div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                Your achievements, wave clears, and best scores are saved both in this browser and under your pilot callsign.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
              >
                Sign Out (Keep Local Save)
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Sign in or sign up with a unique username and passcode to carry your progress across browsers, or play locally without an account.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-md bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setUsernameStatus('idle');
                }}
                className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="pilot-username" className="block text-xs font-semibold text-slate-300">
                    Username
                  </label>
                  {mode === 'register' && usernameStatus === 'available' && (
                    <span className="text-[11px] font-semibold text-emerald-400">Username available</span>
                  )}
                  {mode === 'register' && usernameStatus === 'taken' && (
                    <span className="text-[11px] font-semibold text-rose-400">Already taken</span>
                  )}
                </div>
                <input
                  ref={usernameInputRef}
                  id="pilot-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Letters, numbers, _ or -"
                  className={`w-full rounded-md bg-slate-950 border px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                    isTakenWarning
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-amber-400'
                  }`}
                />
                {isTakenWarning && !error && (
                  <div role="alert" className="mt-1.5 text-xs font-medium text-rose-400">
                    That username is already taken by another pilot. Please change it to sign up.
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="pilot-passcode" className="block text-xs font-semibold text-slate-300 mb-1">
                  Passcode
                </label>
                <input
                  id="pilot-passcode"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={4}
                  maxLength={32}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="4–32 characters"
                  className="w-full rounded-md bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded bg-rose-950/60 border border-rose-500/50 px-3 py-2 text-xs font-medium text-rose-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || isTakenWarning}
                className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Connecting...'
                  : mode === 'login'
                    ? 'Sign In & Sync Progress'
                    : 'Sign Up & Save Progress'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                onSkipLocal();
                onClose();
              }}
              className="mt-3 w-full py-2 px-4 rounded-md bg-transparent hover:bg-slate-800/70 text-slate-300 font-medium text-xs transition-colors cursor-pointer"
            >
              No thanks, continue saving locally
            </button>
          </>
        )}
      </div>
    </div>
  );
};

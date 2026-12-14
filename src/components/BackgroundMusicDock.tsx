import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MUSIC_DOCK_PREFS,
  DOCK_WIDTH_STEP,
  MAX_DOCK_EXPANDED_HEIGHT,
  MAX_DOCK_WIDTH,
  MIN_DOCK_EXPANDED_HEIGHT,
  MIN_DOCK_WIDTH,
  clampDockGeometry,
  sanitizeMusicDockPrefs,
  type MusicDockPrefs,
} from '../game/musicCatalog';
import type { GamePhase } from '../game/types';
import { spotifyService, type SpotifyServiceState } from '../services/spotifyService';
import { MusicIcon } from './GameIcons';

const MUSIC_DOCK_PREFS_KEY = 'solar_wing_music_dock_prefs_v1';

interface BackgroundMusicDockProps {
  spotifyState: SpotifyServiceState;
  hudPhase: GamePhase;
  touchControlsVisible?: boolean;
  isOnline: boolean;
  onOpenMusicModal: () => void;
}

function loadMusicDockPrefs(): MusicDockPrefs {
  try {
    const raw = localStorage.getItem(MUSIC_DOCK_PREFS_KEY);
    if (!raw) return { ...DEFAULT_MUSIC_DOCK_PREFS };
    return sanitizeMusicDockPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MUSIC_DOCK_PREFS };
  }
}

function saveMusicDockPrefs(prefs: MusicDockPrefs): void {
  try {
    localStorage.setItem(MUSIC_DOCK_PREFS_KEY, JSON.stringify(sanitizeMusicDockPrefs(prefs)));
  } catch {
    // ignore storage quota issues
  }
}

function buildYouTubeEmbedUrl(
  listId: string | undefined,
  videoId: string | null | undefined
): string | null {
  const originParam =
    typeof window !== 'undefined' && window.location?.origin
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  if (videoId && listId) {
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?list=${encodeURIComponent(listId)}&autoplay=1&enablejsapi=1&playsinline=1&rel=0${originParam}`;
  }
  if (listId) {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&autoplay=1&enablejsapi=1&playsinline=1&rel=0${originParam}`;
  }
  if (videoId) {
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&enablejsapi=1&playsinline=1&rel=0&loop=1&playlist=${encodeURIComponent(videoId)}${originParam}`;
  }
  return null;
}

function buildSpotifyEmbedUrl(playlistId: string, trackUri: string | null | undefined): string {
  const trackMatch = trackUri ? /^spotify:track:([A-Za-z0-9]{1,64})$/.exec(trackUri) : null;
  if (trackMatch?.[1]) {
    return `https://open.spotify.com/embed/track/${encodeURIComponent(trackMatch[1])}?utm_source=solarwing&theme=0&autoplay=1`;
  }
  return `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}?utm_source=solarwing&theme=0&autoplay=1`;
}

export const BackgroundMusicDock: React.FC<BackgroundMusicDockProps> = ({
  spotifyState,
  hudPhase,
  touchControlsVisible = false,
  isOnline,
  onOpenMusicModal,
}) => {
  const {
    activeEmbedPlaylist,
    activeEmbedTrackUri,
    activeYtVideoId,
    embedMinimized,
    nowPlaying,
    isPlaying,
  } = spotifyState;

  const dockRef = useRef<HTMLElement | null>(null);
  const [dockPrefs, setDockPrefs] = useState<MusicDockPrefs>(() => loadMusicDockPrefs());
  const dockPrefsRef = useRef<MusicDockPrefs>(dockPrefs);
  dockPrefsRef.current = dockPrefs;

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [measuredHeight, setMeasuredHeight] = useState<number>(84);
  const [isInteracting, setIsInteracting] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      const nextVp = { w: window.innerWidth, h: window.innerHeight };
      setViewport(nextVp);
      const h = dockRef.current?.offsetHeight || 84;
      setMeasuredHeight(h);
      setDockPrefs((prev) => {
        if (prev.x === null || prev.y === null) return prev;
        const clamped = clampDockGeometry(prev, h, nextVp.w, nextVp.h);
        const next: MusicDockPrefs = { ...prev, ...clamped };
        saveMusicDockPrefs(next);
        return next;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!dockRef.current) return;
    const h = dockRef.current.offsetHeight;
    if (h > 0 && h !== measuredHeight) {
      setMeasuredHeight(h);
    }
  }, [embedMinimized, dockPrefs.width, dockPrefs.expandedHeight, activeEmbedPlaylist, nowPlaying, measuredHeight]);

  const commitDockPrefs = useCallback((next: MusicDockPrefs) => {
    const clean = sanitizeMusicDockPrefs(next);
    dockPrefsRef.current = clean;
    setDockPrefs(clean);
    saveMusicDockPrefs(clean);
  }, []);

  const handleDragPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();

      const el = dockRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startLeft = rect.left;
      const startTop = rect.top;
      const currentHeight = Math.max(52, rect.height);
      const currentPrefs = dockPrefsRef.current;

      setIsInteracting(true);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        const clamped = clampDockGeometry(
          {
            ...dockPrefsRef.current,
            x: startLeft + dx,
            y: startTop + dy,
          },
          currentHeight,
          window.innerWidth,
          window.innerHeight
        );
        const next: MusicDockPrefs = {
          ...currentPrefs,
          ...dockPrefsRef.current,
          x: clamped.x,
          y: clamped.y,
        };
        dockPrefsRef.current = next;
        setDockPrefs(next);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setIsInteracting(false);
        commitDockPrefs(dockPrefsRef.current);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [commitDockPrefs]
  );

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();

      const el = dockRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startWidth = rect.width;
      const startExpandedHeight = dockPrefsRef.current.expandedHeight;
      const anchoredRight = dockPrefsRef.current.x === null;
      const currentHeight = Math.max(52, rect.height);

      setIsInteracting(true);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        const rawWidth = startWidth + dx;
        const rawExpandedHeight = embedMinimized ? startExpandedHeight : startExpandedHeight + dy;

        let candidateX = dockPrefsRef.current.x;
        let candidateY = dockPrefsRef.current.y;
        // If user widened while pinned near right edge, shift x left inside viewport so growth stays smooth
        if (!anchoredRight && candidateX !== null && rawWidth > startWidth) {
          const overflow = candidateX + rawWidth - (window.innerWidth - 8);
          if (overflow > 0) {
            candidateX = Math.max(8, candidateX - overflow);
          }
        }
        if (anchoredRight && rect.right >= window.innerWidth - 20 && dx < 0) {
          // Dragging inward from bottom-right shrinks from startWidth cleanly
        } else if (anchoredRight && dx > 0 && rect.right + dx > window.innerWidth - 8) {
          // Convert to explicit coordinates when pulling beyond right viewport edge
          candidateX = Math.max(8, rect.left - dx);
          candidateY = rect.top;
        }

        const clamped = clampDockGeometry(
          {
            x: candidateX,
            y: candidateY,
            width: rawWidth,
            expandedHeight: rawExpandedHeight,
          },
          currentHeight,
          window.innerWidth,
          window.innerHeight
        );
        const next: MusicDockPrefs = {
          x: clamped.x,
          y: clamped.y,
          width: clamped.width,
          expandedHeight: clamped.expandedHeight,
        };
        dockPrefsRef.current = next;
        setDockPrefs(next);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setIsInteracting(false);
        commitDockPrefs(dockPrefsRef.current);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [commitDockPrefs, embedMinimized]
  );

  const handleStepSize = useCallback(
    (delta: number) => {
      const nextWidth = Math.max(MIN_DOCK_WIDTH, Math.min(MAX_DOCK_WIDTH, dockPrefs.width + delta * DOCK_WIDTH_STEP));
      const nextExpandedH = Math.max(
        MIN_DOCK_EXPANDED_HEIGHT,
        Math.min(MAX_DOCK_EXPANDED_HEIGHT, dockPrefs.expandedHeight + delta * 28)
      );
      const currentH = dockRef.current?.offsetHeight || measuredHeight;
      const clamped = clampDockGeometry(
        {
          ...dockPrefs,
          width: nextWidth,
          expandedHeight: nextExpandedH,
        },
        currentH,
        window.innerWidth,
        window.innerHeight
      );
      commitDockPrefs(clamped);
    },
    [commitDockPrefs, dockPrefs, measuredHeight]
  );

  const handleResetPosition = useCallback(() => {
    commitDockPrefs({
      ...dockPrefs,
      x: null,
      y: null,
    });
  }, [commitDockPrefs, dockPrefs]);

  if (!activeEmbedPlaylist && !nowPlaying) {
    return null;
  }

  const isYtMusic =
    activeEmbedPlaylist?.provider === 'ytmusic' ||
    Boolean(activeEmbedPlaylist?.id.startsWith('ytm_')) ||
    Boolean(activeEmbedPlaylist?.id.startsWith('ytv_')) ||
    nowPlaying?.source === 'ytmusic_embed';

  const ytEmbedUrl =
    isYtMusic && activeEmbedPlaylist
      ? buildYouTubeEmbedUrl(
          activeEmbedPlaylist.listId ||
            (activeEmbedPlaylist.id.startsWith('ytm_') ? activeEmbedPlaylist.id.slice(4) : undefined),
          activeYtVideoId || activeEmbedPlaylist.videoId || null
        )
      : null;

  const spotifyEmbedUrl =
    !isYtMusic && activeEmbedPlaylist
      ? buildSpotifyEmbedUrl(activeEmbedPlaylist.id, activeEmbedTrackUri)
      : null;

  const title = nowPlaying?.title || activeEmbedPlaylist?.name || (isYtMusic ? 'YT Music Deck' : 'Spotify Deck');
  const subtitle =
    nowPlaying?.source === 'offline'
      ? `Offline · ${nowPlaying.artist}`
      : nowPlaying?.source === 'spotify_sdk'
        ? `Web Player · ${nowPlaying.artist}`
        : nowPlaying?.source === 'spotify_connect'
          ? `Connect · ${nowPlaying.artist}`
          : nowPlaying?.source === 'spotify_preview'
            ? `Preview · ${nowPlaying.artist}`
            : isYtMusic
              ? `YT Music · ${nowPlaying?.artist || activeEmbedPlaylist?.ownerName || 'Saved Playlist'}`
              : `Spotify · ${nowPlaying?.artist || activeEmbedPlaylist?.ownerName || 'Saved Playlist'}`;

  const sourceTag = isYtMusic ? 'YT Music' : nowPlaying?.source === 'offline' ? 'Offline' : 'Spotify';

  const geometry = clampDockGeometry(dockPrefs, measuredHeight, viewport.w, viewport.h);
  const hasCustomPos = geometry.x !== null && geometry.y !== null;
  const maxWidthAllowed = Math.min(MAX_DOCK_WIDTH, Math.max(200, viewport.w - 16));
  const minWidthAllowed = Math.min(MIN_DOCK_WIDTH, maxWidthAllowed);
  const canShrink = geometry.width > minWidthAllowed + 4;
  const canGrow = geometry.width < maxWidthAllowed - 4;
  const showArtwork = geometry.width >= 276;

  const defaultAnchorClass =
    hudPhase === 'playing' && touchControlsVisible
      ? 'fixed bottom-2 left-1/2 -translate-x-1/2 z-20'
      : 'fixed bottom-3 right-3 z-20';

  const positionClass = hasCustomPos ? 'fixed z-20' : defaultAnchorClass;
  const inlineBoxStyle: React.CSSProperties = hasCustomPos
    ? { left: `${geometry.x}px`, top: `${geometry.y}px`, width: `${geometry.width}px` }
    : { width: `${geometry.width}px` };

  const canControlPlayback = Boolean(nowPlaying || activeEmbedPlaylist);
  const playToggleLabel = isPlaying ? 'Pause' : nowPlaying ? 'Resume' : 'Play';

  const accentBorder = isYtMusic
    ? 'border-rose-500/45'
    : nowPlaying?.source === 'offline'
      ? 'border-sky-500/45'
      : 'border-emerald-500/45';
  const accentText = isYtMusic
    ? 'text-rose-300/90'
    : nowPlaying?.source === 'offline'
      ? 'text-sky-300/90'
      : 'text-emerald-300/90';
  const accentBadge = isYtMusic
    ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
    : nowPlaying?.source === 'offline'
      ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
      : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300';
  const accentBtn = isYtMusic
    ? 'bg-rose-500 hover:bg-rose-400 text-slate-950'
    : nowPlaying?.source === 'offline'
      ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950';

  return (
    <aside
      ref={dockRef}
      aria-label="Background Music Dock"
      data-testid="background-music-dock"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      style={inlineBoxStyle}
      className={`${positionClass} rounded-lg bg-[#0b1324]/95 border ${accentBorder} shadow-2xl overflow-hidden backdrop-blur-md select-none`}
    >
      {/* Persistent Spotify or YT Music Embed iframe — stays mounted even when minimized */}
      {activeEmbedPlaylist && isOnline && (
        <div
          style={embedMinimized ? undefined : { height: `${geometry.expandedHeight}px` }}
          className={
            embedMinimized
              ? 'h-px w-full overflow-hidden opacity-0 pointer-events-none'
              : 'w-full border-b border-slate-800 bg-black relative'
          }
        >
          {ytEmbedUrl ? (
            <iframe
              ref={(el) => spotifyService.attachYouTubeIframe(el)}
              title={`YouTube Music Player: ${activeEmbedPlaylist.name}`}
              data-testid="ytmusic-embed-iframe"
              src={ytEmbedUrl}
              width="100%"
              height={geometry.expandedHeight}
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              loading="eager"
              className={`block border-0 w-full h-full ${isInteracting ? 'pointer-events-none' : ''}`}
            />
          ) : spotifyEmbedUrl ? (
            isPlaying ? (
              <iframe
                ref={(el) => spotifyService.attachSpotifyIframe(el)}
                title={`Spotify Player: ${activeEmbedPlaylist.name}`}
                data-testid="spotify-embed-iframe"
                src={spotifyEmbedUrl}
                width="100%"
                height={geometry.expandedHeight}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="eager"
                className={`block border-0 w-full h-full ${isInteracting ? 'pointer-events-none' : ''}`}
              />
            ) : (
              <div
                data-testid="spotify-embed-paused-panel"
                className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center bg-slate-950"
              >
                <div className="text-xs font-bold text-white truncate max-w-full">{title}</div>
                <div className="text-[11px] text-slate-400">Playback paused</div>
                <button
                  type="button"
                  onClick={() => void spotifyService.togglePlayPause()}
                  className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 cursor-pointer"
                >
                  Resume Spotify
                </button>
              </div>
            )
          ) : null}
        </div>
      )}

      {/* Top Movable Drag Grip & Window Sizing Strip */}
      <div className="px-2 py-1 border-b border-slate-800/80 bg-slate-950/70 flex items-center justify-between gap-1.5">
        <div
          role="button"
          tabIndex={0}
          aria-label="Drag to move minimized music player"
          data-testid="dock-drag-handle"
          title="Drag anywhere on screen to move"
          onPointerDown={handleDragPointerDown}
          className="flex items-center gap-1.5 min-w-0 flex-1 py-0.5 cursor-grab active:cursor-grabbing touch-none text-slate-400 hover:text-white"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className="w-3 h-3 shrink-0 text-slate-400"
            fill="currentColor"
          >
            <circle cx="3" cy="2.5" r="1.1" />
            <circle cx="8" cy="2.5" r="1.1" />
            <circle cx="3" cy="6" r="1.1" />
            <circle cx="8" cy="6" r="1.1" />
            <circle cx="3" cy="9.5" r="1.1" />
            <circle cx="8" cy="9.5" r="1.1" />
          </svg>
          <span className="text-[10px] font-bold uppercase tracking-wider truncate">
            {sourceTag}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasCustomPos && (
            <button
              type="button"
              data-testid="dock-reset-position-btn"
              title="Snap dock back to default corner"
              onClick={handleResetPosition}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              Dock
            </button>
          )}
          <button
            type="button"
            data-testid="dock-size-down-btn"
            aria-label="Make music dock smaller"
            title="Smaller dock"
            disabled={!canShrink}
            onClick={() => handleStepSize(-1)}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            &minus;
          </button>
          <button
            type="button"
            data-testid="dock-size-up-btn"
            aria-label="Make music dock larger"
            title="Larger dock"
            disabled={!canGrow}
            onClick={() => handleStepSize(1)}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-bold text-slate-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            +
          </button>
          {activeEmbedPlaylist && (
            <button
              type="button"
              data-testid="dock-minimize-toggle-btn"
              onClick={() => spotifyService.setEmbedMinimized(!embedMinimized)}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              {embedMinimized ? 'Expand' : 'Min'}
            </button>
          )}
          <button
            type="button"
            data-testid="dock-open-music-btn"
            onClick={onOpenMusicModal}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            Music
          </button>
          <button
            type="button"
            aria-label="Stop music deck"
            onClick={() => {
              spotifyService.dismissEmbed();
              spotifyService.stopPlayback();
            }}
            className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-rose-900/60 text-[10px] font-semibold text-slate-400 hover:text-rose-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            &#10005;
          </button>
        </div>
      </div>

      {/* Playback Control Row */}
      <div className="px-2.5 py-2 pr-4 flex items-center justify-between gap-2 relative">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {showArtwork &&
            (nowPlaying?.albumArt || activeEmbedPlaylist?.imageUrl ? (
              <img
                src={nowPlaying?.albumArt || activeEmbedPlaylist?.imageUrl || ''}
                alt=""
                className="w-7 h-7 rounded object-cover shrink-0 border border-slate-700"
              />
            ) : (
              <div className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 ${accentBadge}`}>
                <MusicIcon className="w-3.5 h-3.5" />
              </div>
            ))}
          <div className="min-w-0 flex-1">
            <div data-testid="dock-track-title" className="text-xs font-bold text-white truncate">
              {title}
            </div>
            <div className={`text-[10px] truncate ${accentText}`}>{subtitle}</div>
          </div>
        </div>

        {canControlPlayback && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="dock-prev-btn"
              title="Previous song"
              aria-label="Previous song"
              onClick={() => void spotifyService.prevTrack()}
              className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Prev
            </button>
            <button
              type="button"
              data-testid="dock-toggle-play-btn"
              onClick={() => void spotifyService.togglePlayPause()}
              className={`px-2 py-1 rounded text-[10px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${accentBtn}`}
            >
              {playToggleLabel}
            </button>
            <button
              type="button"
              data-testid="dock-next-btn"
              title="Skip to next song"
              aria-label="Skip to next song"
              onClick={() => void spotifyService.nextTrack()}
              className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              Next
            </button>
          </div>
        )}

        {/* Corner Drag-to-Resize Handle */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Drag to resize music dock"
          data-testid="dock-resize-handle"
          title="Drag corner to resize music dock"
          onPointerDown={handleResizePointerDown}
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize touch-none flex items-end justify-end p-0.5 text-slate-500 hover:text-sky-300"
        >
          <svg aria-hidden="true" viewBox="0 0 10 10" className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="1.3">
            <line x1="9" y1="3" x2="3" y2="9" />
            <line x1="9" y1="6.5" x2="6.5" y2="9" />
          </svg>
        </div>
      </div>
    </aside>
  );
};

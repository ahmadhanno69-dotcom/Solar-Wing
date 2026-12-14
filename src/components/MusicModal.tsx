import React, { useRef, useState } from 'react';
import {
  BUILT_IN_TRACKS,
  formatDurationMs,
  type AudioPrefs,
  type BuiltInTrackId,
  type SavedSpotifyPlaylist,
  type SpotifyPlaylistSummary,
  type SpotifyTrackSummary,
} from '../game/musicCatalog';
import { spotifyService, type SpotifyServiceState } from '../services/spotifyService';
import { MusicIcon } from './GameIcons';

interface MusicModalProps {
  audioPrefs: AudioPrefs;
  isOnline: boolean;
  isMuted: boolean;
  spotifyState: SpotifyServiceState;
  onUpdateAudioPrefs: (next: AudioPrefs) => void;
  onToggleMute: () => void;
  onPreviewSfx: (kind: 'shot' | 'dash' | 'reflect' | 'nova' | 'boss' | 'upgrade') => void;
  onClose: () => void;
}

type MainTab = 'synth' | 'spotify';
type LibraryTab = 'saved' | 'playlists' | 'top' | 'search';

const SFX_BUTTONS: Array<{
  kind: 'shot' | 'dash' | 'reflect' | 'nova' | 'boss' | 'upgrade';
  label: string;
}> = [
  { kind: 'shot', label: 'Laser Shot' },
  { kind: 'dash', label: 'Dash Surge' },
  { kind: 'reflect', label: 'Aegis Reflect' },
  { kind: 'nova', label: 'Solar Nova' },
  { kind: 'boss', label: 'Boss Siren' },
  { kind: 'upgrade', label: 'Upgrade Chime' },
];

export const MusicModal: React.FC<MusicModalProps> = ({
  audioPrefs,
  isOnline,
  isMuted,
  spotifyState,
  onUpdateAudioPrefs,
  onToggleMute,
  onPreviewSfx,
  onClose,
}) => {
  const [mainTab, setMainTab] = useState<MainTab>('synth');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('saved');
  const [playlistInput, setPlaylistInput] = useState('');
  const [playlistCustomName, setPlaylistCustomName] = useState('');
  const [addingPlaylist, setAddingPlaylist] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SpotifyTrackSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState<SpotifyPlaylistSummary | null>(null);
  const [selectedSavedPlaylist, setSelectedSavedPlaylist] = useState<SavedSpotifyPlaylist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<SpotifyTrackSummary[]>([]);
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [cachingPlaylistId, setCachingPlaylistId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectBuiltInTrack = (trackId: BuiltInTrackId) => {
    spotifyService.stopPlayback();
    onUpdateAudioPrefs({
      ...audioPrefs,
      musicEnabled: true,
      builtInTrack: trackId,
      activeSource: 'builtin',
    });
  };

  const handleSavePlaylistUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistInput.trim() || addingPlaylist) return;
    setAddingPlaylist(true);
    const res = await spotifyService.savePlaylistFromInput(playlistInput, playlistCustomName);
    setAddingPlaylist(false);
    if (res.ok) {
      setPlaylistInput('');
      setPlaylistCustomName('');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !isOnline || !spotifyState.connected) return;
    setSearching(true);
    const tracks = await spotifyService.searchTracks(searchQuery);
    setSearchResults(tracks);
    setSearching(false);
  };

  const handleOpenPlaylist = async (pl: SpotifyPlaylistSummary) => {
    setSelectedPlaylist(pl);
    setLoadingPlaylist(true);
    const tracks = await spotifyService.loadPlaylistTracks(pl.id);
    setPlaylistTracks(tracks);
    setLoadingPlaylist(false);
  };

  const handleOpenSavedPlaylist = async (pl: SavedSpotifyPlaylist) => {
    setSelectedSavedPlaylist(pl);
    if (isOnline && pl.tracks.length === 0) {
      setLoadingPlaylist(true);
      const updated = await spotifyService.syncPlaylist(pl.id, true);
      setLoadingPlaylist(false);
      if (updated) setSelectedSavedPlaylist(updated);
    }
  };

  const handleSaveOffline = async (track: SpotifyTrackSummary) => {
    setSavingTrackId(track.id);
    await spotifyService.saveSpotifyTrackOffline(track);
    setSavingTrackId(null);
  };

  const handleCacheSavedPlaylist = async (pl: SavedSpotifyPlaylist) => {
    setCachingPlaylistId(pl.id);
    let tracks = pl.tracks;
    if (tracks.length === 0 && isOnline) {
      const synced = await spotifyService.syncPlaylist(pl.id, true);
      if (synced) tracks = synced.tracks;
    }
    await spotifyService.savePlaylistTracksOffline(tracks);
    setCachingPlaylistId(null);
  };

  const offlineIds = new Set(spotifyState.offlineTracks.map((t) => t.id));
  const nowPlaying = spotifyState.nowPlaying;

  const sourceLabel = (src: NonNullable<typeof nowPlaying>['source']): string => {
    if (src === 'offline') return 'Offline Vault';
    if (src === 'spotify_sdk') return 'Spotify Web Player';
    if (src === 'spotify_connect') return 'Spotify Connect';
    if (src === 'spotify_embed') return 'Spotify Mini-Player';
    if (src === 'ytmusic_embed') return 'YT Music Mini-Player';
    return 'Spotify Preview';
  };

  const renderSpotifyTrackList = (
    tracks: SpotifyTrackSummary[],
    emptyText: string,
    ytParentPlaylist?: SavedSpotifyPlaylist
  ) => {
    if (tracks.length === 0) {
      return <p className="text-xs text-slate-400 py-3">{emptyText}</p>;
    }
    return (
      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
        {tracks.map((track) => {
          const isYtTrack = track.provider === 'ytmusic' || Boolean(track.videoId);
          const savedOffline = !isYtTrack && offlineIds.has(`sp_${track.id}`);
          const isThisPlaying =
            nowPlaying?.id === track.id && spotifyState.isPlaying;
          return (
            <div
              key={track.id}
              className="flex items-center justify-between gap-2.5 rounded-md bg-slate-950/75 border border-slate-800 px-3 py-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {track.albumArt ? (
                  <img
                    src={track.albumArt}
                    alt=""
                    className="w-8 h-8 rounded object-cover shrink-0 border border-slate-700"
                  />
                ) : (
                  <div
                    className={`w-8 h-8 rounded bg-slate-800 flex items-center justify-center shrink-0 ${
                      isYtTrack ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    <MusicIcon className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{track.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {track.artist}
                    {track.durationMs > 0 ? ` · ${formatDurationMs(track.durationMs)}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {track.previewUrl && !savedOffline && isOnline && !isYtTrack && (
                  <button
                    type="button"
                    disabled={savingTrackId === track.id}
                    onClick={() => void handleSaveOffline(track)}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-sky-300 cursor-pointer whitespace-nowrap"
                  >
                    {savingTrackId === track.id ? 'Saving...' : 'Save Offline'}
                  </button>
                )}
                {savedOffline && (
                  <span className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider text-emerald-300 whitespace-nowrap">
                    Offline Ready
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isYtTrack && ytParentPlaylist) {
                      onUpdateAudioPrefs({ ...audioPrefs, musicEnabled: true, activeSource: 'ytmusic' });
                      void spotifyService.playYtMusicTrack(ytParentPlaylist, track);
                      return;
                    }
                    onUpdateAudioPrefs({ ...audioPrefs, musicEnabled: true, activeSource: 'spotify' });
                    if (isThisPlaying) {
                      void spotifyService.togglePlayPause();
                    } else {
                      void spotifyService.playSpotifyTrack(track, tracks);
                    }
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer whitespace-nowrap text-slate-950 ${
                    isYtTrack
                      ? 'bg-rose-500 hover:bg-rose-400'
                      : isThisPlaying
                        ? 'bg-emerald-400'
                        : 'bg-emerald-500 hover:bg-emerald-400'
                  }`}
                >
                  {isThisPlaying ? 'Pause' : 'Play'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const activeSavedDetail = selectedSavedPlaylist
    ? spotifyState.savedPlaylists.find((p) => p.id === selectedSavedPlaylist.id) || selectedSavedPlaylist
    : null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b14]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Music, SFX & Spotify"
      data-testid="music-modal"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-md bg-[#0f172a] border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <MusicIcon className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white leading-none">
                Music, SFX, Spotify &amp; YT Music
              </h2>
              <p className="text-[11px] text-slate-400 mt-1">
                Built-in offline synthwave, combat SFX, and persistent Spotify or YouTube Music playlists that keep playing even when minimized
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-music-btn"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
          >
            Close [Esc]
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-slate-950/60 border-b border-slate-800 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="music-tab-synth"
              onClick={() => setMainTab('synth')}
              className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                mainTab === 'synth'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-700/70'
              }`}
            >
              Soundtrack &amp; SFX
            </button>
            <button
              type="button"
              data-testid="music-tab-spotify"
              onClick={() => setMainTab('spotify')}
              className={`px-3.5 py-1.5 rounded text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1.5 ${
                mainTab === 'spotify'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-700/70'
              }`}
            >
              <span>Spotify, YT Music &amp; Vault</span>
              {(spotifyState.savedPlaylists.length > 0 || spotifyState.offlineTracks.length > 0) && (
                <span className="font-mono-tabular text-[10px] opacity-80">
                  ({spotifyState.savedPlaylists.length}P · {spotifyState.offlineTracks.length}T)
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                isOnline
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
              }`}
            >
              {isOnline ? 'Online Mode' : 'Offline Mode · Saved & Vault Active'}
            </span>
            <button
              type="button"
              data-testid="modal-mute-btn"
              onClick={onToggleMute}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                isMuted
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {isMuted ? 'Unmute All' : 'Mute All'}
            </button>
          </div>
        </div>

        {/* Now Playing Persistent Deck */}
        {nowPlaying && (
          <div
            data-testid="external-now-playing"
            className="mx-5 mt-3 rounded-md bg-slate-950/90 border border-emerald-500/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-center gap-3 min-w-0">
              {nowPlaying.albumArt ? (
                <img
                  src={nowPlaying.albumArt}
                  alt=""
                  className="w-10 h-10 rounded object-cover shrink-0 border border-slate-700"
                />
              ) : (
                <div className="w-10 h-10 rounded bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0 text-emerald-300">
                  <MusicIcon className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{nowPlaying.title}</div>
                <div className="text-[11px] text-slate-400 truncate">
                  {nowPlaying.artist} ·{' '}
                  <span className="text-emerald-400 font-semibold">{sourceLabel(nowPlaying.source)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void spotifyService.prevTrack()}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                data-testid="deck-toggle-play-btn"
                onClick={() => void spotifyService.togglePlayPause()}
                className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 cursor-pointer"
              >
                {spotifyState.isPlaying ? 'Pause' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={() => void spotifyService.nextTrack()}
                className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Next
              </button>
              {spotifyState.activeEmbedPlaylist && (
                <button
                  type="button"
                  onClick={() => spotifyService.setEmbedMinimized(!spotifyState.embedMinimized)}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-300 cursor-pointer"
                >
                  {spotifyState.embedMinimized ? 'Show Mini Player' : 'Minimize'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  spotifyService.stopPlayback();
                  onUpdateAudioPrefs({ ...audioPrefs, activeSource: 'builtin' });
                }}
                className="px-2.5 py-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-300 cursor-pointer"
              >
                Switch to Synth
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {mainTab === 'synth' ? (
            <>
              {/* Master Controls & Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">Music Volume</div>
                      <div className="text-[11px] text-slate-400">
                        Controls built-in soundtrack &amp; external deck
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-music-enabled-btn"
                      onClick={() =>
                        onUpdateAudioPrefs({
                          ...audioPrefs,
                          musicEnabled: !audioPrefs.musicEnabled,
                        })
                      }
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        audioPrefs.musicEnabled
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {audioPrefs.musicEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label="Music Volume"
                      data-testid="music-volume-slider"
                      min={0}
                      max={100}
                      value={Math.round(audioPrefs.musicVolume * 100)}
                      onChange={(e) =>
                        onUpdateAudioPrefs({
                          ...audioPrefs,
                          musicVolume: Number(e.target.value) / 100,
                        })
                      }
                      className="flex-1 accent-amber-400 cursor-pointer"
                    />
                    <span className="font-mono-tabular text-xs font-bold text-amber-300 w-10 text-right">
                      {Math.round(audioPrefs.musicVolume * 100)}%
                    </span>
                  </div>
                </div>

                <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">Combat SFX Volume</div>
                      <div className="text-[11px] text-slate-400">
                        Blasters, dash blades, reflections &amp; alarms
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-sfx-enabled-btn"
                      onClick={() =>
                        onUpdateAudioPrefs({
                          ...audioPrefs,
                          sfxEnabled: !audioPrefs.sfxEnabled,
                        })
                      }
                      className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                        audioPrefs.sfxEnabled
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {audioPrefs.sfxEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label="SFX Volume"
                      data-testid="sfx-volume-slider"
                      min={0}
                      max={100}
                      value={Math.round(audioPrefs.sfxVolume * 100)}
                      onChange={(e) =>
                        onUpdateAudioPrefs({
                          ...audioPrefs,
                          sfxVolume: Number(e.target.value) / 100,
                        })
                      }
                      className="flex-1 accent-sky-400 cursor-pointer"
                    />
                    <span className="font-mono-tabular text-xs font-bold text-sky-300 w-10 text-right">
                      {Math.round(audioPrefs.sfxVolume * 100)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Built-In Offline Synthwave Soundtrack */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Built-In Synthwave Soundtrack (Works 100% Offline)
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Automatically ducks when Spotify or Offline Vault is playing
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="track-btn-auto"
                    onClick={() => selectBuiltInTrack('auto')}
                    className={`text-left rounded-md p-3 border transition-colors cursor-pointer sm:col-span-2 ${
                      audioPrefs.builtInTrack === 'auto' && audioPrefs.activeSource === 'builtin'
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">Auto · Adaptive Sector Soundtrack</span>
                      <span className="font-mono-tabular text-[11px] text-amber-300">98–138 BPM</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Shifts seamlessly between Hangar Drift, Combat Synthwave, and Apex Boss Surge.
                    </p>
                  </button>

                  {BUILT_IN_TRACKS.map((track) => {
                    const active =
                      audioPrefs.builtInTrack === track.id && audioPrefs.activeSource === 'builtin';
                    return (
                      <button
                        key={track.id}
                        type="button"
                        data-testid={`track-btn-${track.id}`}
                        onClick={() => selectBuiltInTrack(track.id)}
                        className={`text-left rounded-md p-3 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-400 text-white'
                            : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: track.accent }}
                            />
                            {track.name}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-slate-400">
                            {track.bpm} BPM
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">{track.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SFX Soundboard */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Test Combat Sound Effects
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SFX_BUTTONS.map((btn) => (
                    <button
                      key={btn.kind}
                      type="button"
                      data-testid={`sfx-preview-${btn.kind}`}
                      onClick={() => onPreviewSfx(btn.kind)}
                      className="px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 cursor-pointer text-left flex items-center justify-between"
                    >
                      <span>{btn.label}</span>
                      <span className="text-[10px] uppercase tracking-wider text-sky-400">Test</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Feedback Banner */}
              {(spotifyState.error || spotifyState.infoMessage) && (
                <div
                  className={`rounded-md px-3.5 py-2.5 text-xs border flex items-center justify-between gap-2 ${
                    spotifyState.error
                      ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                      : 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                  }`}
                >
                  <span>{spotifyState.error || spotifyState.infoMessage}</span>
                  <button
                    type="button"
                    onClick={() => spotifyService.clearMessages()}
                    className="text-[11px] font-bold underline cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Always-Visible Saved Spotify & YT Music Playlists (Works Without Account & Minimized) */}
              <div
                data-testid="saved-spotify-playlists"
                className="rounded-md bg-slate-900/95 border border-emerald-500/35 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                      <span>Saved Spotify &amp; YT Music Playlists</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Always Saved · Unlinked &amp; YT Music Ready
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Paste any Spotify or YouTube Music playlist/song URL. No Spotify account required for YT Music or Spotify links — playlists auto-sync online and keep playing when minimized.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="toggle-autosync-btn"
                      onClick={() => spotifyService.setAutoSyncEnabled(!spotifyState.autoSyncEnabled)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                        spotifyState.autoSyncEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Auto-Sync: {spotifyState.autoSyncEnabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      data-testid="sync-all-playlists-btn"
                      disabled={!isOnline || spotifyState.syncingPlaylists || spotifyState.savedPlaylists.length === 0}
                      onClick={() => void spotifyService.syncAllSavedPlaylists(false)}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[11px] font-semibold text-sky-300 cursor-pointer"
                    >
                      {spotifyState.syncingPlaylists ? 'Syncing...' : 'Sync All'}
                    </button>
                  </div>
                </div>

                {/* Add Playlist by URL / URI form */}
                <form
                  onSubmit={(e) => void handleSavePlaylistUrl(e)}
                  className="grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto] gap-2"
                >
                  <input
                    type="text"
                    data-testid="save-spotify-playlist-input"
                    value={playlistInput}
                    onChange={(e) => setPlaylistInput(e.target.value)}
                    placeholder="Paste Spotify or YT Music link (music.youtube.com/playlist?list=... or open.spotify.com/playlist/...)"
                    className="rounded bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={playlistCustomName}
                    onChange={(e) => setPlaylistCustomName(e.target.value)}
                    placeholder="Custom label (optional)"
                    maxLength={60}
                    className="rounded bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    data-testid="save-spotify-playlist-btn"
                    disabled={!playlistInput.trim() || addingPlaylist}
                    className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-xs font-extrabold uppercase tracking-wider text-slate-950 cursor-pointer whitespace-nowrap"
                  >
                    {addingPlaylist ? 'Saving...' : 'Save Playlist'}
                  </button>
                </form>

                {/* Saved Playlist List or Detail View */}
                {activeSavedDetail ? (
                  <div className="space-y-2.5 pt-1 border-t border-slate-800">
                    {(() => {
                      const isDetailYt =
                        activeSavedDetail.provider === 'ytmusic' ||
                        activeSavedDetail.id.startsWith('ytm_') ||
                        activeSavedDetail.id.startsWith('ytv_');
                      return (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSavedPlaylist(null)}
                              className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                              &larr; Back to Saved Playlists
                            </button>
                            <div className="flex items-center gap-1.5">
                              {isOnline && (
                                <button
                                  type="button"
                                  onClick={() => void spotifyService.syncPlaylist(activeSavedDetail.id)}
                                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                                >
                                  Sync Now
                                </button>
                              )}
                              {isOnline && !isDetailYt && (
                                <button
                                  type="button"
                                  disabled={cachingPlaylistId === activeSavedDetail.id}
                                  onClick={() => void handleCacheSavedPlaylist(activeSavedDetail)}
                                  className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-[11px] font-semibold text-sky-200 cursor-pointer"
                                >
                                  {cachingPlaylistId === activeSavedDetail.id ? 'Caching...' : 'Save Previews Offline'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateAudioPrefs({
                                    ...audioPrefs,
                                    musicEnabled: true,
                                    activeSource: isDetailYt ? 'ytmusic' : 'spotify',
                                  });
                                  void spotifyService.playSavedPlaylist(activeSavedDetail);
                                }}
                                className={`px-3 py-1 rounded text-xs font-bold text-slate-950 cursor-pointer ${
                                  isDetailYt
                                    ? 'bg-rose-500 hover:bg-rose-400'
                                    : 'bg-emerald-500 hover:bg-emerald-400'
                                }`}
                              >
                                {isDetailYt ? 'Play YT Music' : 'Play Saved Playlist'}
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            {activeSavedDetail.imageUrl && (
                              <img
                                src={activeSavedDetail.imageUrl}
                                alt=""
                                className="w-9 h-9 rounded object-cover border border-slate-700"
                              />
                            )}
                            <div>
                              <div className="text-sm font-bold text-white flex items-center gap-2">
                                <span>{activeSavedDetail.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${
                                    isDetailYt
                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                  }`}
                                >
                                  {isDetailYt ? 'YT Music' : 'Spotify'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {activeSavedDetail.ownerName} · {activeSavedDetail.trackCount} tracks ·{' '}
                                {activeSavedDetail.tracks.length} synced items
                              </div>
                            </div>
                          </div>
                          {loadingPlaylist ? (
                            <p className="text-xs text-slate-400">Syncing playlist tracks...</p>
                          ) : (
                            renderSpotifyTrackList(
                              activeSavedDetail.tracks,
                              isDetailYt
                                ? 'Press "Play YT Music" above to stream this playlist or mix in the persistent YT Music Mini-Player (works minimized with no Spotify needed).'
                                : 'Press "Play Saved Playlist" above to stream in the persistent Spotify Mini-Player (works even unlinked & minimized).',
                              isDetailYt ? activeSavedDetail : undefined
                            )
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : spotifyState.savedPlaylists.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No saved playlists yet. Paste a Spotify or YouTube Music URL above — playlists stay saved permanently even without Spotify.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {spotifyState.savedPlaylists.map((pl) => {
                      const isYt =
                        pl.provider === 'ytmusic' || pl.id.startsWith('ytm_') || pl.id.startsWith('ytv_');
                      const cachedCount = isYt
                        ? 0
                        : pl.tracks.filter((t) => offlineIds.has(`sp_${t.id}`)).length;
                      return (
                        <div
                          key={pl.id}
                          data-testid={`saved-playlist-card-${pl.id}`}
                          className="flex flex-col justify-between gap-2 rounded-md bg-slate-950/80 border border-slate-800 p-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {pl.imageUrl ? (
                              <img
                                src={pl.imageUrl}
                                alt=""
                                className="w-9 h-9 rounded object-cover shrink-0 border border-slate-700"
                              />
                            ) : (
                              <div
                                className={`w-9 h-9 rounded border flex items-center justify-center shrink-0 ${
                                  isYt
                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                }`}
                              >
                                <MusicIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                                <span className="truncate">{pl.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border shrink-0 ${
                                    isYt
                                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                  }`}
                                >
                                  {isYt ? 'YT Music' : 'Spotify'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {pl.trackCount > 0 ? `${pl.trackCount} tracks · ` : ''}
                                {isYt
                                  ? 'YT Music Link'
                                  : pl.source === 'link'
                                    ? 'Saved Link'
                                    : 'Linked Copy'}
                                {cachedCount > 0 ? ` · ${cachedCount} Offline` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {isOnline && (
                              <button
                                type="button"
                                onClick={() => void spotifyService.syncPlaylist(pl.id)}
                                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer"
                              >
                                Sync
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleOpenSavedPlaylist(pl)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateAudioPrefs({
                                  ...audioPrefs,
                                  musicEnabled: true,
                                  activeSource: isYt ? 'ytmusic' : 'spotify',
                                });
                                void spotifyService.playSavedPlaylist(pl);
                              }}
                              className={`px-2.5 py-1 rounded text-[10px] font-bold text-slate-950 cursor-pointer ${
                                isYt
                                  ? 'bg-rose-500 hover:bg-rose-400'
                                  : 'bg-emerald-500 hover:bg-emerald-400'
                              }`}
                            >
                              Play
                            </button>
                            <button
                              type="button"
                              onClick={() => spotifyService.removeSavedPlaylist(pl.id)}
                              className="px-2 py-1 rounded bg-slate-900 hover:bg-rose-900/60 text-[10px] font-semibold text-slate-400 hover:text-rose-200 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Spotify Account Section */}
              <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Spotify Account Link (Optional)</span>
                      {spotifyState.connected && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          Stay Linked
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {spotifyState.connected && spotifyState.user
                        ? `Signed in as ${spotifyState.user.displayName} (${
                            spotifyState.user.product === 'premium'
                              ? 'Spotify Premium Web Player'
                              : 'Spotify Connect & Previews'
                          }) — stays linked automatically across reloads.`
                        : "Don't have Spotify? Paste any YouTube Music link in Saved Playlists above (no login needed), or link Spotify once."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {spotifyState.connected ? (
                      <>
                        <button
                          type="button"
                          disabled={!isOnline || spotifyState.loadingLibrary}
                          onClick={() => void spotifyService.refreshLibrary()}
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          {spotifyState.loadingLibrary ? 'Syncing...' : 'Refresh'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void spotifyService.disconnectSpotify()}
                          className="px-3 py-1.5 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold text-rose-200 cursor-pointer"
                        >
                          Unlink
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        data-testid="spotify-connect-btn"
                        disabled={!isOnline || spotifyState.connecting}
                        onClick={() => void spotifyService.connectSpotify()}
                        className="px-4 py-2 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-xs font-extrabold uppercase tracking-wider text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        {!isOnline
                          ? 'Spotify Sign-In (Online Only)'
                          : spotifyState.connecting
                            ? 'Opening Spotify...'
                            : 'Connect Spotify'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Active Spotify Connect Devices */}
                {spotifyState.connected && spotifyState.devices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800">
                    <span className="text-[11px] text-slate-400 mr-1">Devices:</span>
                    {spotifyState.devices.map((dev) => (
                      <button
                        key={dev.id || dev.name}
                        type="button"
                        disabled={!dev.id}
                        onClick={() => dev.id && void spotifyService.transferPlaybackDevice(dev.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                          dev.isActive
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {dev.name} {dev.isActive ? '· Active' : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Spotify Library Browser (connected online or cached offline) */}
              {(spotifyState.connected ||
                spotifyState.savedTracks.length > 0 ||
                spotifyState.playlists.length > 0) && (
                <div className="rounded-md bg-slate-900/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ['saved', 'Liked Songs'],
                          ['playlists', 'Account Playlists'],
                          ['top', 'Top Tracks'],
                          ['search', 'Search'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setLibraryTab(id);
                            setSelectedPlaylist(null);
                          }}
                          className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                            libraryTab === id
                              ? 'bg-emerald-500 text-slate-950 font-bold'
                              : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {libraryTab === 'saved' &&
                    renderSpotifyTrackList(
                      spotifyState.savedTracks,
                      'No liked Spotify tracks loaded yet.'
                    )}

                  {libraryTab === 'top' &&
                    renderSpotifyTrackList(
                      spotifyState.topTracks,
                      'No top Spotify tracks loaded yet.'
                    )}

                  {libraryTab === 'search' && (
                    <div className="space-y-3">
                      <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search Spotify songs, artists, or anime/game OSTs..."
                          className="flex-1 rounded bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                        />
                        <button
                          type="submit"
                          disabled={!isOnline || !spotifyState.connected || searching}
                          className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-xs font-bold text-slate-950 cursor-pointer"
                        >
                          {searching ? 'Searching...' : 'Search'}
                        </button>
                      </form>
                      {renderSpotifyTrackList(
                        searchResults,
                        'Search your favorite tracks on Spotify to play or cache offline.'
                      )}
                    </div>
                  )}

                  {libraryTab === 'playlists' && (
                    <div className="space-y-3">
                      {selectedPlaylist ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedPlaylist(null)}
                              className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                              &larr; Back to Account Playlists
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateAudioPrefs({ ...audioPrefs, musicEnabled: true, activeSource: 'spotify' });
                                void spotifyService.playSpotifyPlaylist(selectedPlaylist);
                              }}
                              className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 cursor-pointer"
                            >
                              Play Entire Playlist
                            </button>
                          </div>
                          <div className="text-sm font-bold text-white">{selectedPlaylist.name}</div>
                          {loadingPlaylist ? (
                            <p className="text-xs text-slate-400">Loading playlist tracks...</p>
                          ) : (
                            renderSpotifyTrackList(playlistTracks, 'No playable tracks found in playlist.')
                          )}
                        </div>
                      ) : spotifyState.playlists.length === 0 ? (
                        <p className="text-xs text-slate-400">No playlists loaded yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                          {spotifyState.playlists.map((pl) => (
                            <div
                              key={pl.id}
                              className="flex items-center justify-between gap-2 rounded-md bg-slate-950/75 border border-slate-800 p-2.5"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{pl.name}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {pl.trackCount} tracks · {pl.ownerName}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenPlaylist(pl)}
                                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                                >
                                  Open
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateAudioPrefs({ ...audioPrefs, musicEnabled: true, activeSource: 'spotify' });
                                    void spotifyService.playSpotifyPlaylist(pl);
                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-[11px] font-bold text-slate-950 cursor-pointer"
                                >
                                  Play
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Offline & Personal Music Vault */}
              <div
                data-testid="offline-music-vault"
                className="rounded-md bg-slate-900/90 border border-slate-800 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Offline &amp; Personal Music Vault
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Add your favorite MP3, WAV, OGG, M4A, or FLAC files — stored locally in your browser so you can turn them on anytime, online, offline, or minimized.
                    </p>
                  </div>

                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void spotifyService.importLocalFiles(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      data-testid="add-offline-music-btn"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-xs font-extrabold uppercase tracking-wider text-slate-950 cursor-pointer whitespace-nowrap"
                    >
                      + Add Offline Music
                    </button>
                  </div>
                </div>

                {spotifyState.offlineTracks.length === 0 ? (
                  <div className="rounded bg-slate-950/75 border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                    No tracks in your Offline Vault yet. Click &ldquo;+ Add Offline Music&rdquo; to load audio files or save Spotify track previews while online.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {spotifyState.offlineTracks.map((tr) => {
                      const isThisPlaying =
                        nowPlaying?.id === tr.id &&
                        nowPlaying.source === 'offline' &&
                        spotifyState.isPlaying;
                      return (
                        <div
                          key={tr.id}
                          className="flex items-center justify-between gap-2.5 rounded-md bg-slate-950/80 border border-slate-800 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{tr.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {tr.artist} · {tr.source === 'spotify_preview' ? 'Spotify Cache' : 'Local Audio'}{' '}
                              {tr.durationMs > 0 ? `· ${formatDurationMs(tr.durationMs)}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateAudioPrefs({ ...audioPrefs, musicEnabled: true, activeSource: 'offline' });
                                if (isThisPlaying) {
                                  void spotifyService.togglePlayPause();
                                } else {
                                  void spotifyService.playOfflineTrack(tr.id);
                                }
                              }}
                              className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                                isThisPlaying
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                              }`}
                            >
                              {isThisPlaying ? 'Pause' : 'Play'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void spotifyService.removeOfflineTrack(tr.id)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-900/60 text-[11px] font-semibold text-slate-300 hover:text-rose-200 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

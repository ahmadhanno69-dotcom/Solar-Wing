import {
  formatDurationMs,
  mergeSavedSpotifyPlaylists,
  parseMusicPlaylistInput,
  sanitizeOfflineTrackMeta,
  sanitizeSavedSpotifyPlaylist,
  sanitizeSpotifyTrack,
  stepPlaylistTrackIndex,
  type OfflineSavedTrack,
  type SavedSpotifyPlaylist,
  type SpotifyPlaylistSummary,
  type SpotifyTrackSummary,
} from '../game/musicCatalog';

const OFFLINE_TRACKS_META_KEY = 'solar_wing_offline_tracks_v1';
const SPOTIFY_CACHE_KEY = 'solar_wing_spotify_cache_v1';
const SAVED_PLAYLISTS_KEY = 'solar_wing_saved_playlists_v1';
const MUSIC_RESUME_KEY = 'solar_wing_music_resume_v1';
const IDB_NAME = 'solar_wing_offline_audio_v1';
const IDB_STORE = 'audio_blobs';

export interface SpotifyUserSummary {
  id: string;
  displayName: string;
  product: 'premium' | 'free' | 'open' | 'unknown';
  avatarUrl: string | null;
}

export interface SpotifyDeviceSummary {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
}

export interface NowPlayingInfo {
  id: string;
  title: string;
  artist: string;
  albumArt: string | null;
  source: 'offline' | 'spotify_sdk' | 'spotify_connect' | 'spotify_preview' | 'spotify_embed' | 'ytmusic_embed';
  uri?: string;
  durationMs: number;
}

export interface MusicResumeState {
  source: 'offline' | 'spotify_playlist' | 'none';
  trackId?: string;
  playlistId?: string;
  embedMinimized?: boolean;
  autoSyncEnabled: boolean;
  lastSyncedAt?: string;
}

export interface SpotifyServiceState {
  configured: boolean;
  clientIdValidFormat: boolean;
  configIssue: string | null;
  callbackUrl: string;
  connected: boolean;
  loadingStatus: boolean;
  loadingLibrary: boolean;
  syncingPlaylists: boolean;
  connecting: boolean;
  user: SpotifyUserSummary | null;
  savedTracks: SpotifyTrackSummary[];
  topTracks: SpotifyTrackSummary[];
  playlists: SpotifyPlaylistSummary[];
  savedPlaylists: SavedSpotifyPlaylist[];
  devices: SpotifyDeviceSummary[];
  webPlayerDeviceId: string | null;
  webPlayerReady: boolean;
  offlineTracks: OfflineSavedTrack[];
  offlineQueue: OfflineSavedTrack[];
  activeEmbedPlaylist: SavedSpotifyPlaylist | null;
  activeEmbedTrackUri: string | null;
  activeTrackIndex: number;
  activeYtVideoId: string | null;
  embedMinimized: boolean;
  autoSyncEnabled: boolean;
  lastSyncedAt: string | null;
  nowPlaying: NowPlayingInfo | null;
  isPlaying: boolean;
  error: string | null;
  infoMessage: string | null;
}

interface StoredAudioRecord {
  id: string;
  blob: Blob;
  mimeType: string;
}

interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (payload: unknown) => void) => void;
  setVolume: (vol: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  nextTrack: () => Promise<void>;
  previousTrack: () => Promise<void>;
  activateElement?: () => Promise<void>;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (opts: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayerInstance;
    };
  }
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline audio store'));
  });
}

async function putAudioBlob(record: StoredAudioRecord): Promise<void> {
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed saving offline audio'));
  });
}

async function getAudioBlob(id: string): Promise<StoredAudioRecord | null> {
  const db = await openAudioDb();
  return await new Promise<StoredAudioRecord | null>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve((req.result as StoredAudioRecord | undefined) || null);
    req.onerror = () => reject(req.error || new Error('Failed reading offline audio'));
  });
}

async function deleteAudioBlob(id: string): Promise<void> {
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed deleting offline audio'));
  });
}

function isTrustedOAuthOrigin(origin: string): boolean {
  if (!origin) return false;
  if (typeof window !== 'undefined' && origin === window.location.origin) return true;
  return (
    /^https:\/\/[a-z0-9.-]+\.run\.app$/i.test(origin) ||
    /^http:\/\/localhost(:\d+)?$/i.test(origin)
  );
}

class SpotifyMusicService {
  // Held strictly in memory (browser persistence uses encrypted HttpOnly cookie on server)
  private sessionToken: string | null = null;
  private listeners = new Set<() => void>();
  private audioEl: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private sdkPlayer: SpotifyPlayerInstance | null = null;
  private sdkLoadingPromise: Promise<void> | null = null;
  private popupWindow: Window | null = null;
  private ytIframe: HTMLIFrameElement | null = null;
  private spotifyIframe: HTMLIFrameElement | null = null;
  private volume = 0.6;
  private muted = false;
  private previewQueue: SpotifyTrackSummary[] = [];
  private activeOfflineQueueIds: string[] | null = null;
  private lastAutoSyncAtMs = 0;

  private state: SpotifyServiceState = {
    configured: false,
    clientIdValidFormat: true,
    configIssue: null,
    callbackUrl:
      typeof window !== 'undefined' ? `${window.location.origin}/api/spotify/callback` : '/api/spotify/callback',
    connected: false,
    loadingStatus: true,
    loadingLibrary: false,
    syncingPlaylists: false,
    connecting: false,
    user: null,
    savedTracks: [],
    topTracks: [],
    playlists: [],
    savedPlaylists: [],
    devices: [],
    webPlayerDeviceId: null,
    webPlayerReady: false,
    offlineTracks: [],
    offlineQueue: [],
    activeEmbedPlaylist: null,
    activeEmbedTrackUri: null,
    activeTrackIndex: 0,
    activeYtVideoId: null,
    embedMinimized: true,
    autoSyncEnabled: true,
    lastSyncedAt: null,
    nowPlaying: null,
    isPlaying: false,
    error: null,
    infoMessage: null,
  };

  constructor() {
    this.loadCachedMetadata();
    if (typeof window !== 'undefined') {
      this.setupMediaSessionHandlers();
      window.addEventListener('message', this.handleOAuthMessage);
      window.addEventListener('online', () => {
        void this.refreshStatus().then(() => {
          if (this.state.autoSyncEnabled) {
            void this.syncAllSavedPlaylists(true);
          }
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (
          document.visibilityState === 'visible' &&
          navigator.onLine &&
          this.state.autoSyncEnabled &&
          Date.now() - this.lastAutoSyncAtMs > 120_000
        ) {
          void this.syncAllSavedPlaylists(true);
        }
      });
      void this.refreshStatus().then(() => {
        if (navigator.onLine && this.state.autoSyncEnabled && this.state.savedPlaylists.length > 0) {
          void this.syncAllSavedPlaylists(true);
        }
      });
    }
  }

  private loadCachedMetadata(): void {
    try {
      const rawOffline = localStorage.getItem(OFFLINE_TRACKS_META_KEY);
      if (rawOffline) {
        const parsed = JSON.parse(rawOffline);
        if (Array.isArray(parsed)) {
          this.state.offlineTracks = parsed
            .map((item) => sanitizeOfflineTrackMeta(item))
            .filter((item): item is OfflineSavedTrack => Boolean(item));
          this.state.offlineQueue = [...this.state.offlineTracks];
        }
      }
      const rawSpotify = localStorage.getItem(SPOTIFY_CACHE_KEY);
      if (rawSpotify) {
        const parsed = JSON.parse(rawSpotify) as {
          savedTracks?: SpotifyTrackSummary[];
          topTracks?: SpotifyTrackSummary[];
          playlists?: SpotifyPlaylistSummary[];
        };
        if (Array.isArray(parsed.savedTracks)) {
          this.state.savedTracks = parsed.savedTracks
            .map((t) => sanitizeSpotifyTrack(t))
            .filter((t): t is SpotifyTrackSummary => Boolean(t));
        }
        if (Array.isArray(parsed.topTracks)) {
          this.state.topTracks = parsed.topTracks
            .map((t) => sanitizeSpotifyTrack(t))
            .filter((t): t is SpotifyTrackSummary => Boolean(t));
        }
        if (Array.isArray(parsed.playlists)) {
          this.state.playlists = parsed.playlists;
        }
      }
      const rawSavedPlaylists = localStorage.getItem(SAVED_PLAYLISTS_KEY);
      if (rawSavedPlaylists) {
        const parsed = JSON.parse(rawSavedPlaylists);
        if (Array.isArray(parsed)) {
          this.state.savedPlaylists = parsed
            .map((p) => sanitizeSavedSpotifyPlaylist(p))
            .filter((p): p is SavedSpotifyPlaylist => Boolean(p));
        }
      }
      const rawResume = localStorage.getItem(MUSIC_RESUME_KEY);
      if (rawResume) {
        const resume = JSON.parse(rawResume) as Partial<MusicResumeState>;
        if (typeof resume.autoSyncEnabled === 'boolean') {
          this.state.autoSyncEnabled = resume.autoSyncEnabled;
        }
        if (typeof resume.embedMinimized === 'boolean') {
          this.state.embedMinimized = resume.embedMinimized;
        }
        if (typeof resume.lastSyncedAt === 'string') {
          this.state.lastSyncedAt = resume.lastSyncedAt;
        }
        if (resume.source === 'spotify_playlist' && typeof resume.playlistId === 'string') {
          const pl = this.state.savedPlaylists.find((p) => p.id === resume.playlistId);
          if (pl) {
            this.state.activeEmbedPlaylist = pl;
            if (pl.provider === 'ytmusic') {
              this.state.activeYtVideoId = pl.videoId || pl.tracks[0]?.videoId || null;
            }
          }
        }
      }
    } catch {
      // ignore local cache parse issues
    }
  }

  private saveOfflineMeta(): void {
    try {
      localStorage.setItem(OFFLINE_TRACKS_META_KEY, JSON.stringify(this.state.offlineTracks));
    } catch {
      // ignore quota errors
    }
  }

  private saveSpotifyCache(): void {
    try {
      localStorage.setItem(
        SPOTIFY_CACHE_KEY,
        JSON.stringify({
          savedTracks: this.state.savedTracks.slice(0, 30),
          topTracks: this.state.topTracks.slice(0, 20),
          playlists: this.state.playlists.slice(0, 20),
        })
      );
    } catch {
      // ignore
    }
  }

  private saveSavedPlaylistsCache(): void {
    try {
      localStorage.setItem(SAVED_PLAYLISTS_KEY, JSON.stringify(this.state.savedPlaylists.slice(0, 30)));
    } catch {
      // ignore quota errors
    }
  }

  private saveResumeMeta(partial?: Partial<MusicResumeState>): void {
    try {
      const existingRaw = localStorage.getItem(MUSIC_RESUME_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Partial<MusicResumeState>) : {};
      const next: MusicResumeState = {
        source: existing.source || 'none',
        trackId: existing.trackId,
        playlistId: existing.playlistId,
        embedMinimized: this.state.embedMinimized,
        autoSyncEnabled: this.state.autoSyncEnabled,
        lastSyncedAt: this.state.lastSyncedAt || existing.lastSyncedAt,
        ...partial,
      };
      localStorage.setItem(MUSIC_RESUME_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  private setupMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.setActionHandler('play', () => {
        if (!this.state.isPlaying) void this.togglePlayPause();
      });
      ms.setActionHandler('pause', () => {
        if (this.state.isPlaying) void this.togglePlayPause();
      });
      ms.setActionHandler('previoustrack', () => {
        void this.prevTrack();
      });
      ms.setActionHandler('nexttrack', () => {
        void this.nextTrack();
      });
    } catch {
      // ignore unsupported mediaSession actions
    }
  }

  private updateMediaSessionState(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const np = this.state.nowPlaying;
    try {
      if (np && typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: np.title,
          artist: np.artist,
          album: 'Solar Wing Audio',
          artwork: np.albumArt ? [{ src: np.albumArt, sizes: '300x300', type: 'image/jpeg' }] : [],
        });
      }
      ms.playbackState = np ? (this.state.isPlaying ? 'playing' : 'paused') : 'none';
    } catch {
      // ignore
    }
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  private patchState(partial: Partial<SpotifyServiceState>): void {
    this.state = { ...this.state, ...partial };
    this.updateMediaSessionState();
    this.notify();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): SpotifyServiceState {
    return this.state;
  }

  isExternalAudioPlaying(): boolean {
    return this.state.isPlaying && Boolean(this.state.nowPlaying);
  }

  setVolume(vol: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    const effective = this.muted ? 0 : this.volume;
    if (this.audioEl) {
      this.audioEl.volume = effective;
    }
    if (this.sdkPlayer) {
      void this.sdkPlayer.setVolume(effective).catch(() => {});
    }
    this.sendYouTubeCommand(muted ? 'mute' : 'unMute');
    this.sendYouTubeCommand('setVolume', [Math.round(this.volume * 100)]);
  }

  attachYouTubeIframe(iframe: HTMLIFrameElement | null): void {
    this.ytIframe = iframe;
    if (iframe) {
      this.sendYouTubeCommand(this.muted ? 'mute' : 'unMute');
      this.sendYouTubeCommand('setVolume', [Math.round(this.volume * 100)]);
    }
  }

  attachSpotifyIframe(iframe: HTMLIFrameElement | null): void {
    this.spotifyIframe = iframe;
  }

  private sendYouTubeCommand(func: string, args: unknown[] = []): void {
    try {
      const win = this.ytIframe?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    } catch {
      // ignore cross-origin postMessage errors before iframe loads
    }
  }

  private sendSpotifyEmbedCommand(command: 'toggle' | 'pause' | 'play'): void {
    try {
      const win = this.spotifyIframe?.contentWindow;
      if (!win) return;
      win.postMessage({ command }, 'https://open.spotify.com');
    } catch {
      // ignore cross-origin postMessage errors
    }
  }

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audioEl) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.volume = this.muted ? 0 : this.volume;
      audio.addEventListener('ended', () => {
        void this.nextTrack();
      });
      audio.addEventListener('pause', () => {
        if (
          this.state.nowPlaying &&
          (this.state.nowPlaying.source === 'offline' ||
            this.state.nowPlaying.source === 'spotify_preview')
        ) {
          this.patchState({ isPlaying: false });
        }
      });
      audio.addEventListener('play', () => {
        if (
          this.state.nowPlaying &&
          (this.state.nowPlaying.source === 'offline' ||
            this.state.nowPlaying.source === 'spotify_preview')
        ) {
          this.patchState({ isPlaying: true, error: null });
        }
      });
      audio.addEventListener('error', () => {
        this.patchState({
          isPlaying: false,
          error: 'Could not play selected audio stream.',
        });
      });
      this.audioEl = audio;
    }
    return this.audioEl;
  }

  private revokeObjectUrl(): void {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  private authHeaders(): HeadersInit {
    return this.sessionToken ? { Authorization: `Bearer ${this.sessionToken}` } : {};
  }

  private mutationHeaders(): HeadersInit {
    return {
      ...this.authHeaders(),
      'Content-Type': 'application/json',
      'X-Requested-With': 'SolarWing',
    };
  }

  async refreshStatus(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.patchState({ loadingStatus: false });
      return;
    }
    this.patchState({ loadingStatus: true });
    try {
      const resp = await fetch('/api/spotify/status', {
        credentials: 'same-origin',
        headers: this.authHeaders(),
      });
      if (!resp.ok) {
        this.patchState({ loadingStatus: false });
        return;
      }
      const data = (await resp.json()) as {
        configured?: boolean;
        clientIdValidFormat?: boolean;
        configIssue?: string | null;
        callbackUrl?: string;
        connected?: boolean;
        sessionToken?: string | null;
        user?: SpotifyUserSummary | null;
      };
      if (data.sessionToken && !this.sessionToken) {
        this.sessionToken = data.sessionToken;
      }
      this.patchState({
        configured: Boolean(data.configured),
        clientIdValidFormat: data.clientIdValidFormat !== false,
        configIssue: data.configIssue || null,
        callbackUrl: data.callbackUrl || this.state.callbackUrl,
        connected: Boolean(data.connected),
        user: data.user || null,
        loadingStatus: false,
      });
      if (data.connected && this.sessionToken) {
        await this.refreshLibrary();
        if (data.user?.product === 'premium') {
          void this.initWebPlaybackSDK();
        }
      }
    } catch {
      this.patchState({ loadingStatus: false });
    }
  }

  private handleOAuthMessage = (event: MessageEvent): void => {
    if (!isTrustedOAuthOrigin(event.origin)) return;
    const payload = event.data as {
      type?: string;
      sessionToken?: string;
      user?: SpotifyUserSummary;
      error?: string;
    } | null;
    if (!payload || typeof payload !== 'object') return;

    if (payload.type === 'SPOTIFY_AUTH_SUCCESS' && typeof payload.sessionToken === 'string') {
      this.sessionToken = payload.sessionToken;
      try {
        this.popupWindow?.close();
      } catch {
        // ignore
      }
      this.popupWindow = null;
      this.patchState({
        connecting: false,
        connected: true,
        user: payload.user || null,
        error: null,
        infoMessage: `Connected to Spotify as ${payload.user?.displayName || 'Listener'}. Your playlists are saved automatically.`,
      });
      void this.refreshLibrary();
      if (payload.user?.product === 'premium') {
        void this.initWebPlaybackSDK();
      }
    } else if (payload.type === 'SPOTIFY_AUTH_ERROR') {
      this.patchState({
        connecting: false,
        error: payload.error || 'Spotify authorization failed.',
      });
    }
  };

  async connectSpotify(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.patchState({
        error: 'You are currently offline. Play tracks from your Saved Playlists, Offline Vault, or Built-In Synthwave until back online.',
      });
      return;
    }

    this.patchState({ connecting: true, error: null, infoMessage: null });
    try {
      const resp = await fetch('/api/spotify/auth/url', { credentials: 'same-origin' });
      const data = (await resp.json()) as { url?: string; error?: string; callbackUrl?: string };
      if (!resp.ok || !data.url) {
        this.patchState({
          connecting: false,
          callbackUrl: data.callbackUrl || this.state.callbackUrl,
          error:
            data.error ||
            'Spotify OAuth is not configured on the server yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET.',
        });
        return;
      }

      const w = 540;
      const h = 720;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
      const popup = window.open(
        data.url,
        'spotify_oauth_popup',
        `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,status=no`
      );
      if (!popup) {
        this.patchState({
          connecting: false,
          error: 'Popup was blocked by your browser. Allow popups for Solar Wing to sign in with Spotify.',
        });
        return;
      }
      this.popupWindow = popup;
      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          if (this.state.connecting) {
            this.patchState({ connecting: false });
          }
        }
      }, 500);
    } catch {
      this.patchState({
        connecting: false,
        error: 'Unable to start Spotify sign-in right now.',
      });
    }
  }

  async disconnectSpotify(): Promise<void> {
    const token = this.sessionToken;
    this.sessionToken = null;
    if (this.sdkPlayer) {
      try {
        this.sdkPlayer.disconnect();
      } catch {
        // ignore
      }
      this.sdkPlayer = null;
    }
    if (navigator.onLine) {
      await fetch('/api/spotify/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'X-Requested-With': 'SolarWing',
        },
      }).catch(() => {});
    }
    if (
      this.state.nowPlaying &&
      (this.state.nowPlaying.source === 'spotify_sdk' ||
        this.state.nowPlaying.source === 'spotify_connect' ||
        this.state.nowPlaying.source === 'spotify_preview')
    ) {
      this.stopLocalDeck();
    }
    // Keep savedPlaylists, cached tracks, and offlineTracks intact when unlinked!
    this.patchState({
      connected: false,
      user: null,
      webPlayerReady: false,
      webPlayerDeviceId: null,
      infoMessage: 'Spotify unlinked. Your Saved Spotify Playlists and Offline Vault remain saved.',
    });
  }

  async refreshLibrary(): Promise<void> {
    if ((!this.sessionToken && !this.state.connected) || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    this.patchState({ loadingLibrary: true, error: null });
    try {
      const resp = await fetch('/api/spotify/library', {
        credentials: 'same-origin',
        headers: this.authHeaders(),
      });
      if (!resp.ok) {
        this.patchState({ loadingLibrary: false });
        return;
      }
      const data = (await resp.json()) as {
        savedTracks?: SpotifyTrackSummary[];
        topTracks?: SpotifyTrackSummary[];
        playlists?: SpotifyPlaylistSummary[];
        devices?: SpotifyDeviceSummary[];
        playback?: { isPlaying?: boolean; track?: SpotifyTrackSummary | null } | null;
      };
      const incomingPlaylists = Array.isArray(data.playlists) ? data.playlists : [];
      const syncedSaved = mergeSavedSpotifyPlaylists(
        this.state.savedPlaylists,
        incomingPlaylists.map((pl) => ({
          ...pl,
          savedAt: new Date().toISOString(),
          source: 'linked' as const,
          tracks: [],
        }))
      );
      const nowIso = new Date().toISOString();
      this.patchState({
        savedTracks: Array.isArray(data.savedTracks) ? data.savedTracks : [],
        topTracks: Array.isArray(data.topTracks) ? data.topTracks : [],
        playlists: incomingPlaylists,
        savedPlaylists: syncedSaved,
        devices: Array.isArray(data.devices) ? data.devices : [],
        lastSyncedAt: nowIso,
        loadingLibrary: false,
      });
      this.saveSpotifyCache();
      this.saveSavedPlaylistsCache();
      this.saveResumeMeta({ lastSyncedAt: nowIso });
    } catch {
      this.patchState({ loadingLibrary: false });
    }
  }

  private isYtMusicPlaylist(pl: Pick<SavedSpotifyPlaylist, 'id' | 'provider'>): boolean {
    return pl.provider === 'ytmusic' || pl.id.startsWith('ytm_') || pl.id.startsWith('ytv_');
  }

  private buildYtQuery(playlistId: string, saved?: SavedSpotifyPlaylist): string {
    const listId = saved?.listId || (playlistId.startsWith('ytm_') ? playlistId.slice(4) : '');
    const videoId = saved?.videoId || (playlistId.startsWith('ytv_') ? playlistId.slice(4) : '');
    const params = new URLSearchParams();
    if (listId) params.set('listId', listId);
    if (videoId) params.set('videoId', videoId);
    return `/api/ytmusic/playlist?${params.toString()}`;
  }

  async loadPlaylistTracks(playlistId: string): Promise<SpotifyTrackSummary[]> {
    const saved = this.state.savedPlaylists.find((p) => p.id === playlistId);

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      if (playlistId.startsWith('ytm_') || playlistId.startsWith('ytv_') || saved?.provider === 'ytmusic') {
        const ytResp = await fetch(this.buildYtQuery(playlistId, saved), {
          credentials: 'same-origin',
        }).catch(() => null);
        if (ytResp?.ok) {
          const data = (await ytResp.json()) as {
            playlist?: SpotifyPlaylistSummary;
            tracks?: SpotifyTrackSummary[];
          };
          const tracks = Array.isArray(data.tracks) ? data.tracks : [];
          if (saved && (tracks.length > 0 || data.playlist)) {
            this.upsertSavedPlaylist({
              ...saved,
              ...(data.playlist || {}),
              provider: 'ytmusic',
              tracks: tracks.length > 0 ? tracks : saved.tracks,
              trackCount: Math.max(saved.trackCount, data.playlist?.trackCount || 0, tracks.length),
            });
          }
          if (tracks.length > 0) return tracks;
        }
        return saved?.tracks || [];
      }

      if (this.sessionToken || this.state.connected) {
        const resp = await fetch(`/api/spotify/playlist/${encodeURIComponent(playlistId)}`, {
          credentials: 'same-origin',
          headers: this.authHeaders(),
        }).catch(() => null);
        if (resp?.ok) {
          const data = (await resp.json()) as { tracks?: SpotifyTrackSummary[] };
          const tracks = Array.isArray(data.tracks) ? data.tracks : [];
          if (tracks.length > 0 && saved) {
            this.upsertSavedPlaylist({ ...saved, tracks, trackCount: Math.max(saved.trackCount, tracks.length) });
          }
          if (tracks.length > 0) return tracks;
        }
      }

      // Public playlist fallback when unlinked
      const pubResp = await fetch(`/api/spotify/public-playlist/${encodeURIComponent(playlistId)}`, {
        credentials: 'same-origin',
      }).catch(() => null);
      if (pubResp?.ok) {
        const data = (await pubResp.json()) as {
          playlist?: SpotifyPlaylistSummary;
          tracks?: SpotifyTrackSummary[];
        };
        const tracks = Array.isArray(data.tracks) ? data.tracks : [];
        if (saved && (tracks.length > 0 || data.playlist)) {
          this.upsertSavedPlaylist({
            ...saved,
            ...(data.playlist || {}),
            tracks: tracks.length > 0 ? tracks : saved.tracks,
            trackCount: Math.max(saved.trackCount, data.playlist?.trackCount || 0, tracks.length),
          });
        }
        if (tracks.length > 0) return tracks;
      }
    }

    return saved?.tracks || [];
  }

  private upsertSavedPlaylist(pl: SavedSpotifyPlaylist): void {
    const next = mergeSavedSpotifyPlaylists(this.state.savedPlaylists, [pl]);
    this.patchState({ savedPlaylists: next });
    this.saveSavedPlaylistsCache();
  }

  async savePlaylistFromInput(
    rawInput: string,
    customName?: string
  ): Promise<{ ok: boolean; playlist?: SavedSpotifyPlaylist; error?: string }> {
    const parsed = parseMusicPlaylistInput(rawInput);
    if (!parsed) {
      const msg =
        'Paste a valid Spotify playlist URL/URI (open.spotify.com/playlist/...) or YouTube Music link (music.youtube.com/playlist?list=... or watch?v=...).';
      this.patchState({ error: msg });
      return { ok: false, error: msg };
    }

    const nowIso = new Date().toISOString();
    const cleanName = (customName || '').trim().slice(0, 120);

    if (parsed.provider === 'ytmusic') {
      let resolved: SavedSpotifyPlaylist = {
        id: parsed.id,
        uri: parsed.uri,
        name:
          cleanName ||
          (parsed.listId
            ? `YT Music Playlist (${parsed.listId.slice(0, 8)})`
            : `YT Music Track (${parsed.videoId || 'Link'})`),
        trackCount: 0,
        imageUrl: parsed.videoId ? `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg` : null,
        ownerName: 'YouTube Music',
        provider: 'ytmusic',
        listId: parsed.listId,
        videoId: parsed.videoId,
        savedAt: nowIso,
        source: 'link',
        tracks: [],
      };

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const params = new URLSearchParams();
          if (parsed.listId) params.set('listId', parsed.listId);
          if (parsed.videoId) params.set('videoId', parsed.videoId);
          const ytResp = await fetch(`/api/ytmusic/playlist?${params.toString()}`, {
            credentials: 'same-origin',
          });
          if (ytResp.ok) {
            const data = (await ytResp.json()) as {
              playlist?: SpotifyPlaylistSummary;
              tracks?: SpotifyTrackSummary[];
            };
            const tracks = Array.isArray(data.tracks) ? data.tracks : [];
            if (data.playlist) {
              resolved = {
                ...resolved,
                ...data.playlist,
                provider: 'ytmusic',
                name: cleanName || data.playlist.name || resolved.name,
                listId: parsed.listId || data.playlist.listId,
                videoId: parsed.videoId || data.playlist.videoId,
                tracks,
                trackCount: Math.max(data.playlist.trackCount || 0, tracks.length),
              };
            }
          }
        } catch {
          // Offline / fetch fallback keeps resolved placeholder
        }
      }

      const next = mergeSavedSpotifyPlaylists(this.state.savedPlaylists, [resolved]);
      const savedItem = next.find((p) => p.id === resolved.id) || resolved;
      this.patchState({
        savedPlaylists: next,
        lastSyncedAt: navigator.onLine ? nowIso : this.state.lastSyncedAt,
        error: null,
        infoMessage: `Saved YT Music "${savedItem.name}" — works without Spotify, stays saved, and plays minimized.`,
      });
      this.saveSavedPlaylistsCache();
      return { ok: true, playlist: savedItem };
    }

    let resolved: SavedSpotifyPlaylist = {
      id: parsed.id,
      uri: parsed.uri,
      name: cleanName || `Spotify Playlist (${parsed.id.slice(0, 6)})`,
      trackCount: 0,
      imageUrl: null,
      ownerName: 'Spotify',
      provider: 'spotify',
      savedAt: nowIso,
      source: 'link',
      tracks: [],
    };

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const pubResp = await fetch(`/api/spotify/public-playlist/${encodeURIComponent(parsed.id)}`, {
          credentials: 'same-origin',
        });
        if (pubResp.ok) {
          const data = (await pubResp.json()) as {
            playlist?: SpotifyPlaylistSummary;
            tracks?: SpotifyTrackSummary[];
          };
          const tracks = Array.isArray(data.tracks) ? data.tracks : [];
          if (data.playlist) {
            resolved = {
              ...resolved,
              ...data.playlist,
              provider: 'spotify',
              name: cleanName || data.playlist.name || resolved.name,
              tracks,
              trackCount: Math.max(data.playlist.trackCount || 0, tracks.length),
            };
          }
        }
        // If user also has a linked Spotify session and public tracks were empty, try user OAuth endpoint
        if (resolved.tracks.length === 0 && (this.sessionToken || this.state.connected)) {
          const authTracks = await this.loadPlaylistTracks(parsed.id);
          if (authTracks.length > 0) {
            resolved.tracks = authTracks;
            resolved.trackCount = Math.max(resolved.trackCount, authTracks.length);
          }
        }
      } catch {
        // Offline / fetch fallback keeps resolved placeholder
      }
    }

    const next = mergeSavedSpotifyPlaylists(this.state.savedPlaylists, [resolved]);
    const savedItem = next.find((p) => p.id === resolved.id) || resolved;
    this.patchState({
      savedPlaylists: next,
      lastSyncedAt: navigator.onLine ? nowIso : this.state.lastSyncedAt,
      error: null,
      infoMessage: `Saved playlist "${savedItem.name}" — stays saved even when unlinked or offline.`,
    });
    this.saveSavedPlaylistsCache();
    return { ok: true, playlist: savedItem };
  }

  async syncPlaylist(playlistId: string, silent = false): Promise<SavedSpotifyPlaylist | null> {
    const existing = this.state.savedPlaylists.find((p) => p.id === playlistId);
    if (!existing) return null;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!silent) {
        this.patchState({ infoMessage: 'Offline mode active — saved playlist tracks remain cached locally.' });
      }
      return existing;
    }

    if (!silent) {
      this.patchState({ syncingPlaylists: true, error: null });
    }

    try {
      let updated: SavedSpotifyPlaylist = { ...existing };

      if (this.isYtMusicPlaylist(existing)) {
        const ytResp = await fetch(this.buildYtQuery(playlistId, existing), {
          credentials: 'same-origin',
        }).catch(() => null);
        if (ytResp?.ok) {
          const data = (await ytResp.json()) as {
            playlist?: SpotifyPlaylistSummary;
            tracks?: SpotifyTrackSummary[];
          };
          const tracks = Array.isArray(data.tracks) ? data.tracks : [];
          if (data.playlist) {
            updated = {
              ...updated,
              ...data.playlist,
              provider: 'ytmusic',
              tracks: tracks.length > 0 ? tracks : updated.tracks,
              trackCount: Math.max(data.playlist.trackCount || 0, tracks.length, updated.tracks.length),
            };
          }
        }
      } else {
        const pubResp = await fetch(`/api/spotify/public-playlist/${encodeURIComponent(playlistId)}`, {
          credentials: 'same-origin',
        }).catch(() => null);
        if (pubResp?.ok) {
          const data = (await pubResp.json()) as {
            playlist?: SpotifyPlaylistSummary;
            tracks?: SpotifyTrackSummary[];
          };
          const tracks = Array.isArray(data.tracks) ? data.tracks : [];
          if (data.playlist) {
            updated = {
              ...updated,
              ...data.playlist,
              provider: 'spotify',
              tracks: tracks.length > 0 ? tracks : updated.tracks,
              trackCount: Math.max(data.playlist.trackCount || 0, tracks.length, updated.tracks.length),
            };
          }
        }

        if ((this.sessionToken || this.state.connected) && updated.tracks.length === 0) {
          const resp = await fetch(`/api/spotify/playlist/${encodeURIComponent(playlistId)}`, {
            credentials: 'same-origin',
            headers: this.authHeaders(),
          }).catch(() => null);
          if (resp?.ok) {
            const data = (await resp.json()) as { tracks?: SpotifyTrackSummary[] };
            const tracks = Array.isArray(data.tracks) ? data.tracks : [];
            if (tracks.length > 0) {
              updated.tracks = tracks;
              updated.trackCount = Math.max(updated.trackCount, tracks.length);
            }
          }
        }
      }

      const next = mergeSavedSpotifyPlaylists(this.state.savedPlaylists, [updated]);
      const nowIso = new Date().toISOString();
      this.patchState({
        savedPlaylists: next,
        syncingPlaylists: false,
        lastSyncedAt: nowIso,
        infoMessage: silent ? this.state.infoMessage : `Synced playlist "${updated.name}".`,
      });
      this.saveSavedPlaylistsCache();
      this.saveResumeMeta({ lastSyncedAt: nowIso });
      return next.find((p) => p.id === playlistId) || updated;
    } catch {
      if (!silent) {
        this.patchState({ syncingPlaylists: false, error: 'Could not sync playlist right now.' });
      }
      return existing;
    }
  }

  async syncAllSavedPlaylists(silent = false): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (this.state.savedPlaylists.length === 0 && !this.state.connected) return;
    this.lastAutoSyncAtMs = Date.now();
    this.patchState({ syncingPlaylists: true });
    try {
      if (this.state.connected || this.sessionToken) {
        await this.refreshLibrary();
      }
      for (const pl of this.state.savedPlaylists.slice(0, 10)) {
        await this.syncPlaylist(pl.id, true);
      }
      const nowIso = new Date().toISOString();
      this.patchState({
        syncingPlaylists: false,
        lastSyncedAt: nowIso,
        infoMessage: silent ? this.state.infoMessage : 'All saved playlists synced.',
      });
      this.saveResumeMeta({ lastSyncedAt: nowIso });
    } catch {
      this.patchState({ syncingPlaylists: false });
    }
  }

  removeSavedPlaylist(playlistId: string): void {
    const next = this.state.savedPlaylists.filter((p) => p.id !== playlistId);
    const clearActive = this.state.activeEmbedPlaylist?.id === playlistId;
    const wasEmbed =
      this.state.nowPlaying?.source === 'spotify_embed' ||
      this.state.nowPlaying?.source === 'ytmusic_embed';
    if (clearActive && this.state.nowPlaying?.source === 'ytmusic_embed') {
      this.sendYouTubeCommand('pauseVideo');
    }
    this.patchState({
      savedPlaylists: next,
      activeEmbedPlaylist: clearActive ? null : this.state.activeEmbedPlaylist,
      activeEmbedTrackUri: clearActive ? null : this.state.activeEmbedTrackUri,
      activeTrackIndex: clearActive ? 0 : this.state.activeTrackIndex,
      activeYtVideoId: clearActive ? null : this.state.activeYtVideoId,
      nowPlaying: clearActive && wasEmbed ? null : this.state.nowPlaying,
      isPlaying: clearActive && wasEmbed ? false : this.state.isPlaying,
    });
    this.saveSavedPlaylistsCache();
    if (clearActive) {
      this.saveResumeMeta({ source: 'none', playlistId: undefined });
    }
  }

  setAutoSyncEnabled(enabled: boolean): void {
    this.patchState({ autoSyncEnabled: enabled });
    this.saveResumeMeta({ autoSyncEnabled: enabled });
  }

  setEmbedMinimized(minimized: boolean): void {
    this.patchState({ embedMinimized: minimized });
    this.saveResumeMeta({ embedMinimized: minimized });
  }

  dismissEmbed(): void {
    const wasEmbed =
      this.state.nowPlaying?.source === 'spotify_embed' ||
      this.state.nowPlaying?.source === 'ytmusic_embed';
    if (this.state.nowPlaying?.source === 'ytmusic_embed') {
      this.sendYouTubeCommand('pauseVideo');
    }
    if (this.state.nowPlaying?.source === 'spotify_embed') {
      this.sendSpotifyEmbedCommand('pause');
    }
    this.patchState({
      activeEmbedPlaylist: null,
      activeEmbedTrackUri: null,
      activeTrackIndex: 0,
      activeYtVideoId: null,
      nowPlaying: wasEmbed ? null : this.state.nowPlaying,
      isPlaying: wasEmbed ? false : this.state.isPlaying,
    });
    this.saveResumeMeta({ source: 'none', playlistId: undefined });
  }

  async searchTracks(query: string): Promise<SpotifyTrackSummary[]> {
    if ((!this.sessionToken && !this.state.connected) || !navigator.onLine || !query.trim()) return [];
    const resp = await fetch(`/api/spotify/search?q=${encodeURIComponent(query.trim())}`, {
      credentials: 'same-origin',
      headers: this.authHeaders(),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as { tracks?: SpotifyTrackSummary[] };
    return Array.isArray(data.tracks) ? data.tracks : [];
  }

  private async initWebPlaybackSDK(): Promise<void> {
    if (this.sdkPlayer || !this.sessionToken || typeof window === 'undefined') return;
    if (this.sdkLoadingPromise) return this.sdkLoadingPromise;

    this.sdkLoadingPromise = new Promise<void>((resolve) => {
      const setupPlayer = () => {
        if (!window.Spotify || !this.sessionToken || this.sdkPlayer) {
          resolve();
          return;
        }
        const player = new window.Spotify.Player({
          name: 'Solar Wing Arena',
          getOAuthToken: (cb) => {
            void (async () => {
              try {
                if (!this.sessionToken) return;
                const resp = await fetch('/api/spotify/token', { headers: this.authHeaders() });
                if (!resp.ok) return;
                const d = (await resp.json()) as { accessToken?: string };
                if (d.accessToken) cb(d.accessToken);
              } catch {
                // ignore
              }
            })();
          },
          volume: this.muted ? 0 : this.volume,
        });

        player.addListener('ready', (payload) => {
          const d = payload as { device_id?: string };
          this.patchState({
            webPlayerReady: true,
            webPlayerDeviceId: d.device_id || null,
          });
          void this.refreshLibrary();
        });

        player.addListener('not_ready', () => {
          this.patchState({ webPlayerReady: false });
        });

        player.addListener('player_state_changed', (payload) => {
          const st = payload as {
            paused?: boolean;
            track_window?: {
              current_track?: {
                id?: string;
                uri?: string;
                name?: string;
                duration_ms?: number;
                artists?: Array<{ name?: string }>;
                album?: { images?: Array<{ url?: string }> };
              };
            };
          } | null;
          if (!st?.track_window?.current_track) return;
          const tr = st.track_window.current_track;
          this.patchState({
            isPlaying: !st.paused,
            nowPlaying: {
              id: tr.id || tr.uri || 'spotify-sdk',
              title: tr.name || 'Spotify Track',
              artist: (tr.artists || []).map((a) => a.name).filter(Boolean).join(', ') || 'Spotify',
              albumArt: tr.album?.images?.[0]?.url || null,
              source: 'spotify_sdk',
              uri: tr.uri,
              durationMs: tr.duration_ms || 0,
            },
          });
        });

        void player.connect().finally(() => resolve());
        this.sdkPlayer = player;
      };

      if (window.Spotify) {
        setupPlayer();
        return;
      }

      window.onSpotifyWebPlaybackSDKReady = setupPlayer;
      if (!document.getElementById('spotify-web-playback-sdk')) {
        const script = document.createElement('script');
        script.id = 'spotify-web-playback-sdk';
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        script.onerror = () => resolve();
        document.body.appendChild(script);
      }
    });

    await this.sdkLoadingPromise;
  }

  private stopLocalDeck(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
    }
    this.revokeObjectUrl();
    this.patchState({ isPlaying: false, nowPlaying: null });
  }

  async playOfflineTrack(trackId: string): Promise<void> {
    const meta = this.state.offlineTracks.find((t) => t.id === trackId);
    if (!meta) {
      this.patchState({ error: 'Offline track not found.' });
      return;
    }
    if (this.sdkPlayer && this.state.nowPlaying?.source === 'spotify_sdk') {
      void this.sdkPlayer.pause().catch(() => {});
    }

    try {
      const record = await getAudioBlob(trackId);
      if (!record) {
        this.patchState({ error: 'Offline audio file is missing from browser storage.' });
        return;
      }
      const audio = this.ensureAudioElement();
      this.revokeObjectUrl();
      const objUrl = URL.createObjectURL(record.blob);
      this.activeObjectUrl = objUrl;
      audio.src = objUrl;
      audio.volume = this.muted ? 0 : this.volume;
      await audio.play();
      const queueIds = this.activeOfflineQueueIds;
      const queueList = queueIds
        ? this.state.offlineTracks.filter((t) => queueIds.includes(t.id))
        : [...this.state.offlineTracks];
      this.patchState({
        isPlaying: true,
        error: null,
        offlineQueue: queueList.length > 0 ? queueList : [...this.state.offlineTracks],
        nowPlaying: {
          id: meta.id,
          title: meta.name,
          artist: meta.artist,
          albumArt: meta.albumArt || null,
          source: 'offline',
          uri: meta.uri,
          durationMs: meta.durationMs,
        },
      });
      this.saveResumeMeta({ source: 'offline', trackId: meta.id });
    } catch {
      this.patchState({
        isPlaying: false,
        error: 'Browser blocked audio playback. Click Play again to start your track.',
      });
    }
  }

  async playSpotifyTrack(
    track: SpotifyTrackSummary,
    queue: SpotifyTrackSummary[] = []
  ): Promise<void> {
    if (queue.length > 0) {
      this.previewQueue = queue;
    }

    // If cached offline already AND we are offline, play directly from IndexedDB!
    const offlineCopy = this.state.offlineTracks.find((t) => t.id === `sp_${track.id}`);
    if (offlineCopy && (typeof navigator === 'undefined' || !navigator.onLine)) {
      await this.playOfflineTrack(offlineCopy.id);
      return;
    }

    if (!this.sessionToken || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      if (offlineCopy) {
        await this.playOfflineTrack(offlineCopy.id);
        return;
      }
      this.patchState({
        error: 'Offline right now — save tracks to your Offline Vault or add local MP3/WAV/OGG files to play offline.',
      });
      return;
    }

    // Stop local HTMLAudio if running
    if (this.audioEl) {
      this.audioEl.pause();
    }

    const activeDeviceId =
      this.state.webPlayerDeviceId ||
      this.state.devices.find((d) => d.isActive)?.id ||
      this.state.devices[0]?.id;

    if (this.sdkPlayer && typeof this.sdkPlayer.activateElement === 'function') {
      await this.sdkPlayer.activateElement().catch(() => {});
    }

    // Try Spotify Connect / Web Playback SDK when user has Premium or an active Spotify Connect device
    if (this.state.user?.product === 'premium' || activeDeviceId) {
      try {
        const resp = await fetch('/api/spotify/player/command', {
          method: 'POST',
          credentials: 'same-origin',
          headers: this.mutationHeaders(),
          body: JSON.stringify({
            action: 'play',
            uri: track.uri,
            deviceId: activeDeviceId,
          }),
        });
        if (resp.ok) {
          this.patchState({
            isPlaying: true,
            error: null,
            nowPlaying: {
              id: track.id,
              title: track.name,
              artist: track.artist,
              albumArt: track.albumArt,
              source: this.state.webPlayerDeviceId === activeDeviceId ? 'spotify_sdk' : 'spotify_connect',
              uri: track.uri,
              durationMs: track.durationMs,
            },
          });
          return;
        }
      } catch {
        // Fall through to preview playback if available
      }
    }

    // Fallback: Play official Spotify preview stream in built-in audio deck (works on Free Spotify accounts!)
    if (track.previewUrl) {
      try {
        const audio = this.ensureAudioElement();
        this.revokeObjectUrl();
        audio.src = `/api/spotify/preview-proxy?url=${encodeURIComponent(track.previewUrl)}`;
        audio.volume = this.muted ? 0 : this.volume;
        await audio.play();
        this.patchState({
          isPlaying: true,
          error: null,
          nowPlaying: {
            id: track.id,
            title: track.name,
            artist: track.artist,
            albumArt: track.albumArt,
            source: 'spotify_preview',
            uri: track.uri,
            durationMs: 30_000,
          },
        });
        return;
      } catch {
        // handled below
      }
    }

    this.patchState({
      error:
        'Open Spotify on any device (desktop/mobile) to stream full tracks via Spotify Connect, or save/import tracks in Offline Vault.',
    });
  }

  async playSavedPlaylist(
    playlist: SavedSpotifyPlaylist,
    startVideoId?: string,
    startTrackIndex?: number
  ): Promise<void> {
    this.activeOfflineQueueIds = null;
    const isOnlineNow = typeof navigator === 'undefined' ? true : navigator.onLine;
    const isYtMusic = this.isYtMusicPlaylist(playlist);

    // 1) If offline, check cached offline tracks belonging to this playlist (or fallback to offline vault)
    if (!isOnlineNow) {
      const playlistTrackIds = new Set(playlist.tracks.map((t) => `sp_${t.id}`));
      const cachedForPlaylist = this.state.offlineTracks.filter((ot) => playlistTrackIds.has(ot.id));
      if (cachedForPlaylist.length > 0) {
        this.activeOfflineQueueIds = cachedForPlaylist.map((t) => t.id);
        await this.playOfflineTrack(cachedForPlaylist[0].id);
        return;
      }
      if (this.state.offlineTracks.length > 0) {
        await this.playOfflineTrack(this.state.offlineTracks[0].id);
        return;
      }
      this.patchState({
        error: isYtMusic
          ? 'Offline right now — YT Music streams need internet, or add MP3/WAV/OGG files to your Offline Vault.'
          : 'Offline right now and no tracks from this playlist are cached yet. Save Previews Offline or add local audio while online.',
      });
      return;
    }

    // 2) YouTube Music playlist/track -> stream via persistent YouTube Mini-Player (works minimized & without Spotify!)
    if (isYtMusic) {
      if (this.audioEl) this.audioEl.pause();
      if (this.sdkPlayer && this.state.isPlaying) {
        void this.sdkPlayer.pause().catch(() => {});
      }
      let resolvedIdx = typeof startTrackIndex === 'number' ? startTrackIndex : 0;
      if (startVideoId && playlist.tracks.length > 0) {
        const foundIdx = playlist.tracks.findIndex((t) => t.videoId === startVideoId);
        if (foundIdx >= 0) resolvedIdx = foundIdx;
      }
      const indexedTrack = playlist.tracks[resolvedIdx];
      const targetVideoId = startVideoId || indexedTrack?.videoId || playlist.videoId || playlist.tracks[0]?.videoId || null;
      const trackMatch =
        indexedTrack ||
        (targetVideoId ? playlist.tracks.find((t) => t.videoId === targetVideoId) : undefined);
      this.patchState({
        activeEmbedPlaylist: playlist,
        activeEmbedTrackUri: null,
        activeTrackIndex: resolvedIdx,
        activeYtVideoId: targetVideoId,
        isPlaying: true,
        error: null,
        infoMessage: `Loaded "${playlist.name}" in persistent YT Music Mini-Player (stays active even when closed or minimized).`,
        nowPlaying: {
          id: trackMatch?.id || playlist.id,
          title: trackMatch ? trackMatch.name : playlist.name,
          artist: trackMatch ? `${trackMatch.artist} · YT Music` : `${playlist.ownerName} · YT Music`,
          albumArt: trackMatch?.albumArt || playlist.imageUrl,
          source: 'ytmusic_embed',
          uri: trackMatch?.uri || playlist.uri,
          durationMs: trackMatch?.durationMs || 0,
        },
      });
      this.saveResumeMeta({ source: 'spotify_playlist', playlistId: playlist.id });
      return;
    }

    // 3) If Spotify account is connected with Premium Web Player or active device, stream full playlist
    if (this.state.connected && (this.state.user?.product === 'premium' || this.state.devices.length > 0)) {
      const started = await this.tryLinkedPlaylistPlay(playlist);
      if (started) return;
    }

    // 4) Unlinked Spotify or no active device online: mount persistent Spotify Embed deck (works even minimized!)
    if (this.audioEl) this.audioEl.pause();
    const resolvedIdx =
      playlist.tracks.length > 0 && typeof startTrackIndex === 'number'
        ? stepPlaylistTrackIndex(startTrackIndex, playlist.tracks.length, 1) === 0 && startTrackIndex === 0
          ? 0
          : ((startTrackIndex % playlist.tracks.length) + playlist.tracks.length) % playlist.tracks.length
        : 0;
    const selectedTrack = playlist.tracks[resolvedIdx];
    const embedTrackUri =
      typeof startTrackIndex === 'number' && selectedTrack?.uri ? selectedTrack.uri : null;
    this.patchState({
      activeEmbedPlaylist: playlist,
      activeEmbedTrackUri: embedTrackUri,
      activeTrackIndex: resolvedIdx,
      activeYtVideoId: null,
      isPlaying: true,
      error: null,
      infoMessage: `Loaded "${playlist.name}" in persistent Spotify Mini-Player (stays active even when closed or minimized).`,
      nowPlaying: {
        id: selectedTrack?.id || playlist.id,
        title: selectedTrack ? selectedTrack.name : playlist.name,
        artist: selectedTrack
          ? `${selectedTrack.artist} · ${playlist.name}`
          : `${playlist.ownerName} · Spotify Embed`,
        albumArt: selectedTrack?.albumArt || playlist.imageUrl,
        source: 'spotify_embed',
        uri: selectedTrack?.uri || playlist.uri,
        durationMs: selectedTrack?.durationMs || 0,
      },
    });
    this.saveResumeMeta({ source: 'spotify_playlist', playlistId: playlist.id });
  }

  async playYtMusicTrack(playlist: SavedSpotifyPlaylist, track: SpotifyTrackSummary): Promise<void> {
    await this.playSavedPlaylist(playlist, track.videoId);
  }

  private async tryLinkedPlaylistPlay(playlist: SpotifyPlaylistSummary): Promise<boolean> {
    const activeDeviceId =
      this.state.webPlayerDeviceId ||
      this.state.devices.find((d) => d.isActive)?.id ||
      this.state.devices[0]?.id;

    if (this.sdkPlayer && typeof this.sdkPlayer.activateElement === 'function') {
      await this.sdkPlayer.activateElement().catch(() => {});
    }

    if (this.state.user?.product === 'premium' || activeDeviceId) {
      const resp = await fetch('/api/spotify/player/command', {
        method: 'POST',
        credentials: 'same-origin',
        headers: this.mutationHeaders(),
        body: JSON.stringify({
          action: 'play',
          uri: playlist.uri,
          deviceId: activeDeviceId,
        }),
      }).catch(() => null);
      if (resp?.ok) {
        if (this.audioEl) this.audioEl.pause();
        this.patchState({
          activeEmbedPlaylist: null,
          activeEmbedTrackUri: null,
          activeTrackIndex: 0,
          isPlaying: true,
          error: null,
          nowPlaying: {
            id: playlist.id,
            title: playlist.name,
            artist: `${playlist.ownerName} · Playlist`,
            albumArt: playlist.imageUrl,
            source: this.state.webPlayerDeviceId === activeDeviceId ? 'spotify_sdk' : 'spotify_connect',
            uri: playlist.uri,
            durationMs: 0,
          },
        });
        this.saveResumeMeta({ source: 'spotify_playlist', playlistId: playlist.id });
        return true;
      }
    }
    return false;
  }

  async playSpotifyPlaylist(playlist: SpotifyPlaylistSummary): Promise<void> {
    const saved: SavedSpotifyPlaylist = this.state.savedPlaylists.find((p) => p.id === playlist.id) || {
      ...playlist,
      savedAt: new Date().toISOString(),
      source: 'linked',
      tracks: [],
    };
    this.upsertSavedPlaylist(saved);
    await this.playSavedPlaylist(saved);
  }

  async transferPlaybackDevice(deviceId: string): Promise<void> {
    if ((!this.sessionToken && !this.state.connected) || !navigator.onLine) return;
    const resp = await fetch('/api/spotify/player/command', {
      method: 'POST',
      credentials: 'same-origin',
      headers: this.mutationHeaders(),
      body: JSON.stringify({ action: 'transfer', deviceId }),
    });
    if (resp.ok) {
      await this.refreshLibrary();
      this.patchState({ error: null, infoMessage: 'Switched Spotify playback device.' });
    } else {
      this.patchState({ error: 'Could not transfer Spotify playback to that device.' });
    }
  }

  async togglePlayPause(): Promise<void> {
    const np = this.state.nowPlaying;
    if (!np) {
      if (this.state.activeEmbedPlaylist) {
        await this.playSavedPlaylist(this.state.activeEmbedPlaylist, this.state.activeYtVideoId || undefined);
        return;
      }
      if (this.state.offlineTracks.length > 0) {
        await this.playOfflineTrack(this.state.offlineTracks[0].id);
        return;
      }
      if (this.state.savedPlaylists.length > 0) {
        await this.playSavedPlaylist(this.state.savedPlaylists[0]);
      }
      return;
    }

    if (np.source === 'offline' || np.source === 'spotify_preview') {
      const audio = this.ensureAudioElement();
      if (this.state.isPlaying) {
        audio.pause();
        this.patchState({ isPlaying: false });
      } else {
        try {
          await audio.play();
          this.patchState({ isPlaying: true, error: null });
        } catch {
          this.patchState({ error: 'Tap Play again to resume audio.' });
        }
      }
      return;
    }

    if (np.source === 'spotify_sdk' && this.sdkPlayer) {
      if (this.state.isPlaying) {
        await this.sdkPlayer.pause().catch(() => {});
        this.patchState({ isPlaying: false });
      } else {
        await this.sdkPlayer.resume().catch(() => {});
        this.patchState({ isPlaying: true });
      }
      return;
    }

    if (np.source === 'spotify_connect' && (this.sessionToken || this.state.connected) && navigator.onLine) {
      await fetch('/api/spotify/player/command', {
        method: 'POST',
        credentials: 'same-origin',
        headers: this.mutationHeaders(),
        body: JSON.stringify({ action: this.state.isPlaying ? 'pause' : 'play' }),
      }).catch(() => {});
      this.patchState({ isPlaying: !this.state.isPlaying });
    } else if (np.source === 'ytmusic_embed') {
      if (this.state.isPlaying) {
        this.sendYouTubeCommand('pauseVideo');
        this.patchState({ isPlaying: false });
      } else {
        this.sendYouTubeCommand('playVideo');
        this.patchState({ isPlaying: true });
      }
    } else if (np.source === 'spotify_embed') {
      const nextPlaying = !this.state.isPlaying;
      this.sendSpotifyEmbedCommand('toggle');
      this.patchState({ isPlaying: nextPlaying });
    }
  }

  private async stepEmbedPlaylist(direction: 1 | -1): Promise<void> {
    const active = this.state.activeEmbedPlaylist;
    if (!active) {
      if (this.state.savedPlaylists.length > 0) {
        const idx = direction === 1 ? 0 : this.state.savedPlaylists.length - 1;
        await this.playSavedPlaylist(this.state.savedPlaylists[idx]);
      } else if (this.state.offlineTracks.length > 0) {
        await this.playOfflineTrack(this.state.offlineTracks[0].id);
      }
      return;
    }

    const isYtMusic = this.isYtMusicPlaylist(active);
    if (active.tracks.length > 1) {
      const currentIdx =
        active.tracks.findIndex((t) =>
          isYtMusic && this.state.activeYtVideoId
            ? t.videoId === this.state.activeYtVideoId
            : this.state.nowPlaying?.id === t.id
        );
      const baseIdx = currentIdx >= 0 ? currentIdx : this.state.activeTrackIndex;
      const nextIdx = stepPlaylistTrackIndex(baseIdx, active.tracks.length, direction);
      const nextTrack = active.tracks[nextIdx];
      if (nextTrack) {
        if (isYtMusic) {
          this.patchState({
            activeTrackIndex: nextIdx,
            activeYtVideoId: nextTrack.videoId || this.state.activeYtVideoId,
            isPlaying: true,
            nowPlaying: {
              id: nextTrack.id,
              title: nextTrack.name,
              artist: `${nextTrack.artist} · YT Music`,
              albumArt: nextTrack.albumArt || active.imageUrl,
              source: 'ytmusic_embed',
              uri: nextTrack.uri,
              durationMs: nextTrack.durationMs,
            },
          });
          if (!nextTrack.videoId && active.listId) {
            this.sendYouTubeCommand(direction === 1 ? 'nextVideo' : 'previousVideo');
          }
        } else {
          this.patchState({
            activeTrackIndex: nextIdx,
            activeEmbedTrackUri: nextTrack.uri,
            isPlaying: true,
            nowPlaying: {
              id: nextTrack.id,
              title: nextTrack.name,
              artist: `${nextTrack.artist} · ${active.name}`,
              albumArt: nextTrack.albumArt || active.imageUrl,
              source: 'spotify_embed',
              uri: nextTrack.uri,
              durationMs: nextTrack.durationMs,
            },
          });
        }
        return;
      }
    }

    if (isYtMusic && active.listId) {
      this.sendYouTubeCommand(direction === 1 ? 'nextVideo' : 'previousVideo');
      this.patchState({ isPlaying: true });
      return;
    }

    if (this.state.savedPlaylists.length > 1) {
      const plIdx = this.state.savedPlaylists.findIndex((p) => p.id === active.id);
      const nextPlIdx = stepPlaylistTrackIndex(plIdx >= 0 ? plIdx : 0, this.state.savedPlaylists.length, direction);
      const nextPl = this.state.savedPlaylists[nextPlIdx];
      if (nextPl) {
        await this.playSavedPlaylist(nextPl);
        return;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine && active.tracks.length === 0) {
      const fetched = await this.loadPlaylistTracks(active.id);
      if (fetched.length > 1) {
        const refreshed = this.state.savedPlaylists.find((p) => p.id === active.id) || {
          ...active,
          tracks: fetched,
        };
        await this.playSavedPlaylist(refreshed, undefined, direction === 1 ? 1 : fetched.length - 1);
      }
    }
  }

  async nextTrack(): Promise<void> {
    const np = this.state.nowPlaying;
    if (!np) {
      await this.stepEmbedPlaylist(1);
      return;
    }

    if (np.source === 'offline') {
      const list = this.state.offlineQueue.length > 0 ? this.state.offlineQueue : this.state.offlineTracks;
      if (list.length === 0) return;
      const idx = list.findIndex((t) => t.id === np.id);
      const next = list[stepPlaylistTrackIndex(idx >= 0 ? idx : 0, list.length, 1)];
      await this.playOfflineTrack(next.id);
      return;
    }

    if (np.source === 'spotify_preview' && this.previewQueue.length > 0) {
      const idx = this.previewQueue.findIndex((t) => t.id === np.id);
      const safeIdx = idx >= 0 ? idx : 0;
      const candidates = [...this.previewQueue.slice(safeIdx + 1), ...this.previewQueue.slice(0, safeIdx)];
      const next = candidates.find((t) => Boolean(t.previewUrl));
      if (next) {
        await this.playSpotifyTrack(next, this.previewQueue);
      }
      return;
    }

    if (np.source === 'spotify_sdk' && this.sdkPlayer) {
      await this.sdkPlayer.nextTrack().catch(() => {});
      return;
    }

    if (np.source === 'spotify_connect' && (this.sessionToken || this.state.connected) && navigator.onLine) {
      await fetch('/api/spotify/player/command', {
        method: 'POST',
        credentials: 'same-origin',
        headers: this.mutationHeaders(),
        body: JSON.stringify({ action: 'next' }),
      }).catch(() => {});
      return;
    }

    if (np.source === 'ytmusic_embed' || np.source === 'spotify_embed') {
      await this.stepEmbedPlaylist(1);
    }
  }

  async prevTrack(): Promise<void> {
    const np = this.state.nowPlaying;
    if (!np) {
      await this.stepEmbedPlaylist(-1);
      return;
    }

    if (np.source === 'offline') {
      const list = this.state.offlineQueue.length > 0 ? this.state.offlineQueue : this.state.offlineTracks;
      if (list.length === 0) return;
      const idx = list.findIndex((t) => t.id === np.id);
      const prev = list[stepPlaylistTrackIndex(idx >= 0 ? idx : 0, list.length, -1)];
      await this.playOfflineTrack(prev.id);
      return;
    }

    if (np.source === 'spotify_preview' && this.previewQueue.length > 0) {
      const idx = this.previewQueue.findIndex((t) => t.id === np.id);
      const safeIdx = idx >= 0 ? idx : 0;
      const candidates = [
        ...this.previewQueue.slice(0, safeIdx).reverse(),
        ...this.previewQueue.slice(safeIdx + 1).reverse(),
      ];
      const prev = candidates.find((t) => Boolean(t.previewUrl));
      if (prev) {
        await this.playSpotifyTrack(prev, this.previewQueue);
      }
      return;
    }

    if (np.source === 'spotify_sdk' && this.sdkPlayer) {
      await this.sdkPlayer.previousTrack().catch(() => {});
      return;
    }

    if (np.source === 'spotify_connect' && (this.sessionToken || this.state.connected) && navigator.onLine) {
      await fetch('/api/spotify/player/command', {
        method: 'POST',
        credentials: 'same-origin',
        headers: this.mutationHeaders(),
        body: JSON.stringify({ action: 'previous' }),
      }).catch(() => {});
      return;
    }

    if (np.source === 'ytmusic_embed' || np.source === 'spotify_embed') {
      await this.stepEmbedPlaylist(-1);
    }
  }

  stopPlayback(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.sdkPlayer && this.state.isPlaying) {
      void this.sdkPlayer.pause().catch(() => {});
    }
    if (this.state.nowPlaying?.source === 'ytmusic_embed') {
      this.sendYouTubeCommand('pauseVideo');
    }
    if (this.state.nowPlaying?.source === 'spotify_embed') {
      this.sendSpotifyEmbedCommand('pause');
    }
    this.patchState({
      isPlaying: false,
      activeEmbedPlaylist: null,
      activeEmbedTrackUri: null,
      activeTrackIndex: 0,
      activeYtVideoId: null,
    });
  }

  async saveSpotifyTrackOffline(track: SpotifyTrackSummary, silent = false): Promise<boolean> {
    if (!track.previewUrl) {
      if (!silent) {
        this.patchState({
          error: 'Spotify did not provide a downloadable preview for this track. Add local audio files for offline playback.',
        });
      }
      return false;
    }
    const offlineId = `sp_${track.id}`;
    try {
      const resp = await fetch(`/api/spotify/preview-proxy?url=${encodeURIComponent(track.previewUrl)}`);
      if (!resp.ok) {
        if (!silent) {
          this.patchState({ error: 'Could not download Spotify track preview for offline caching.' });
        }
        return false;
      }
      const blob = await resp.blob();
      await putAudioBlob({ id: offlineId, blob, mimeType: blob.type || 'audio/mpeg' });
      const meta: OfflineSavedTrack = {
        id: offlineId,
        name: track.name,
        artist: track.artist,
        album: track.album,
        durationMs: 30_000,
        source: 'spotify_preview',
        uri: track.uri,
        albumArt: track.albumArt,
        addedAt: new Date().toISOString(),
      };
      const filtered = this.state.offlineTracks.filter((t) => t.id !== offlineId);
      const next = [meta, ...filtered];
      this.patchState({
        offlineTracks: next,
        offlineQueue: next,
        error: null,
        infoMessage: silent ? this.state.infoMessage : `Saved "${track.name}" to Offline Music Vault.`,
      });
      this.saveOfflineMeta();
      return true;
    } catch {
      if (!silent) {
        this.patchState({ error: 'Unable to save track offline.' });
      }
      return false;
    }
  }

  async savePlaylistTracksOffline(tracks: SpotifyTrackSummary[]): Promise<number> {
    const candidates = tracks.filter((t) => Boolean(t.previewUrl));
    if (candidates.length === 0) {
      this.patchState({
        error: 'Spotify did not provide downloadable MP3 previews for tracks in this playlist. Add local audio files for full offline playback.',
      });
      return 0;
    }
    let savedCount = 0;
    for (const tr of candidates.slice(0, 20)) {
      const ok = await this.saveSpotifyTrackOffline(tr, true);
      if (ok) savedCount++;
    }
    this.patchState({
      error: null,
      infoMessage:
        savedCount > 0
          ? `Cached ${savedCount} playlist track preview${savedCount > 1 ? 's' : ''} to Offline Vault.`
          : 'No downloadable previews available from Spotify for these tracks.',
    });
    return savedCount;
  }

  async importLocalFiles(files: FileList | File[]): Promise<number> {
    const fileArr = Array.from(files);
    let imported = 0;
    const nextTracks = [...this.state.offlineTracks];

    for (const file of fileArr) {
      if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.name)) {
        continue;
      }
      const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = await new Promise<number>((resolve) => {
        const probe = new Audio();
        const url = URL.createObjectURL(file);
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => {
          const ms = Number.isFinite(probe.duration) ? Math.round(probe.duration * 1000) : 0;
          URL.revokeObjectURL(url);
          resolve(ms);
        };
        probe.onerror = () => {
          URL.revokeObjectURL(url);
          resolve(0);
        };
        probe.src = url;
      });

      await putAudioBlob({ id, blob: file, mimeType: file.type || 'audio/mpeg' });
      const cleanName = file.name.replace(/\.[^/.]+$/, '').trim() || 'Local Track';
      const meta: OfflineSavedTrack = {
        id,
        name: cleanName,
        artist: 'My Music Library',
        album: 'Offline File',
        durationMs,
        source: 'local_file',
        albumArt: null,
        addedAt: new Date().toISOString(),
      };
      nextTracks.unshift(meta);
      imported++;
    }

    if (imported > 0) {
      this.patchState({
        offlineTracks: nextTracks,
        offlineQueue: nextTracks,
        error: null,
        infoMessage: `Added ${imported} track${imported > 1 ? 's' : ''} for offline & online playback (${formatDurationMs(nextTracks[0].durationMs)}).`,
      });
      this.saveOfflineMeta();
    } else {
      this.patchState({ error: 'Select MP3, WAV, OGG, M4A, FLAC, AAC, or WEBM audio files.' });
    }
    return imported;
  }

  async removeOfflineTrack(trackId: string): Promise<void> {
    if (this.state.nowPlaying?.id === trackId && this.state.nowPlaying.source === 'offline') {
      this.stopLocalDeck();
    }
    await deleteAudioBlob(trackId).catch(() => {});
    const next = this.state.offlineTracks.filter((t) => t.id !== trackId);
    this.patchState({
      offlineTracks: next,
      offlineQueue: next,
    });
    this.saveOfflineMeta();
  }

  clearMessages(): void {
    this.patchState({ error: null, infoMessage: null });
  }
}

export const spotifyService = new SpotifyMusicService();

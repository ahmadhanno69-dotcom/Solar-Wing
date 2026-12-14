export type BuiltInTrackId =
  | 'auto'
  | 'solar_horizon'
  | 'void_pulse'
  | 'celestial_drift'
  | 'apex_overdrive';

export type ConcreteTrackId = Exclude<BuiltInTrackId, 'auto'>;

export type MusicIntensity = 'title' | 'combat' | 'boss';

export type MusicSourceMode = 'builtin' | 'spotify' | 'ytmusic' | 'offline';

export type MusicProvider = 'spotify' | 'ytmusic';

export interface BuiltInTrackDef {
  id: ConcreteTrackId;
  name: string;
  subtitle: string;
  bpm: number;
  accent: string;
}

export interface AudioPrefs {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  builtInTrack: BuiltInTrackId;
  activeSource: MusicSourceMode;
}

export interface SpotifyTrackSummary {
  id: string;
  uri: string;
  name: string;
  artist: string;
  album: string;
  albumArt: string | null;
  durationMs: number;
  previewUrl: string | null;
  provider?: MusicProvider;
  videoId?: string;
}

export interface SpotifyPlaylistSummary {
  id: string;
  uri: string;
  name: string;
  trackCount: number;
  imageUrl: string | null;
  ownerName: string;
  provider?: MusicProvider;
  listId?: string;
  videoId?: string;
}

export interface OfflineSavedTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  durationMs: number;
  source: 'spotify_preview' | 'local_file';
  uri?: string;
  albumArt?: string | null;
  addedAt: string;
}

export const BUILT_IN_TRACKS: BuiltInTrackDef[] = [
  {
    id: 'solar_horizon',
    name: 'Solar Horizon',
    subtitle: 'Uplifting Cosmic Synthwave · Combat Theme',
    bpm: 118,
    accent: '#f59e0b',
  },
  {
    id: 'void_pulse',
    name: 'Void Pulse',
    subtitle: 'Driving Neon Bassline · Deep Sector Theme',
    bpm: 128,
    accent: '#38bdf8',
  },
  {
    id: 'celestial_drift',
    name: 'Celestial Drift',
    subtitle: 'Warm Orbital Arpeggios · Hangar & Patrol',
    bpm: 98,
    accent: '#a855f7',
  },
  {
    id: 'apex_overdrive',
    name: 'Apex Overdrive',
    subtitle: 'High-Tempo Boss Rush · Nightmare Surge',
    bpm: 138,
    accent: '#f43f5e',
  },
];

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.6,
  sfxVolume: 0.85,
  builtInTrack: 'auto',
  activeSource: 'builtin',
};

const VALID_TRACK_IDS = new Set<BuiltInTrackId>([
  'auto',
  'solar_horizon',
  'void_pulse',
  'celestial_drift',
  'apex_overdrive',
]);

const VALID_SOURCES = new Set<MusicSourceMode>(['builtin', 'spotify', 'ytmusic', 'offline']);

export function sanitizeAudioPrefs(raw: unknown): AudioPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUDIO_PREFS };
  }
  const input = raw as Partial<Record<keyof AudioPrefs, unknown>>;
  const clampUnit = (val: unknown, fallback: number): number => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
  };
  return {
    musicEnabled: typeof input.musicEnabled === 'boolean' ? input.musicEnabled : DEFAULT_AUDIO_PREFS.musicEnabled,
    sfxEnabled: typeof input.sfxEnabled === 'boolean' ? input.sfxEnabled : DEFAULT_AUDIO_PREFS.sfxEnabled,
    musicVolume: clampUnit(input.musicVolume, DEFAULT_AUDIO_PREFS.musicVolume),
    sfxVolume: clampUnit(input.sfxVolume, DEFAULT_AUDIO_PREFS.sfxVolume),
    builtInTrack:
      typeof input.builtInTrack === 'string' && VALID_TRACK_IDS.has(input.builtInTrack as BuiltInTrackId)
        ? (input.builtInTrack as BuiltInTrackId)
        : DEFAULT_AUDIO_PREFS.builtInTrack,
    activeSource:
      typeof input.activeSource === 'string' && VALID_SOURCES.has(input.activeSource as MusicSourceMode)
        ? (input.activeSource as MusicSourceMode)
        : DEFAULT_AUDIO_PREFS.activeSource,
  };
}

export function getMusicTrackForState(
  selected: BuiltInTrackId,
  intensity: MusicIntensity,
  levelId = 1
): BuiltInTrackDef {
  if (selected !== 'auto') {
    return BUILT_IN_TRACKS.find((t) => t.id === selected) || BUILT_IN_TRACKS[0];
  }
  if (intensity === 'boss') {
    return BUILT_IN_TRACKS[3]; // apex_overdrive
  }
  if (intensity === 'title') {
    return BUILT_IN_TRACKS[2]; // celestial_drift
  }
  return levelId >= 2 ? BUILT_IN_TRACKS[1] : BUILT_IN_TRACKS[0];
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function sanitizeOfflineTrackMeta(raw: unknown): OfflineSavedTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.trim().slice(0, 120) : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 140) : '';
  if (!id || !name) return null;
  const artist = typeof r.artist === 'string' && r.artist.trim() ? r.artist.trim().slice(0, 140) : 'Unknown Artist';
  const album = typeof r.album === 'string' && r.album.trim() ? r.album.trim().slice(0, 140) : 'Offline Library';
  const durationMs = typeof r.durationMs === 'number' && Number.isFinite(r.durationMs) && r.durationMs >= 0
    ? Math.floor(r.durationMs)
    : 0;
  const source = r.source === 'spotify_preview' ? 'spotify_preview' : 'local_file';
  const uri = typeof r.uri === 'string' ? r.uri.slice(0, 200) : undefined;
  const albumArt =
    typeof r.albumArt === 'string' && /^https:\/\//i.test(r.albumArt) ? r.albumArt.slice(0, 400) : null;
  const addedAt = typeof r.addedAt === 'string' ? r.addedAt.slice(0, 40) : new Date().toISOString();
  return {
    id,
    name,
    artist,
    album,
    durationMs,
    source,
    uri,
    albumArt,
    addedAt,
  };
}

export interface SavedSpotifyPlaylist extends SpotifyPlaylistSummary {
  provider?: MusicProvider;
  savedAt: string;
  source: 'linked' | 'link';
  tracks: SpotifyTrackSummary[];
}

export type SavedMusicPlaylist = SavedSpotifyPlaylist;

const SPOTIFY_PLAYLIST_URL_RE =
  /(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]{1,64})(?:[/?#]|$)/i;
const SPOTIFY_PLAYLIST_URI_RE = /^spotify:playlist:([A-Za-z0-9]{1,64})$/i;
const SPOTIFY_BARE_ID_RE = /^[A-Za-z0-9]{16,32}$/;

const YT_LIST_ID_RE = /^[A-Za-z0-9_-]{6,80}$/;
const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export interface ParsedYouTubeMusicInput {
  provider: 'ytmusic';
  id: string;
  uri: string;
  listId?: string;
  videoId?: string;
  kind: 'playlist' | 'track';
}

export type ParsedMusicPlaylistInput =
  | {
      provider: 'spotify';
      id: string;
      uri: string;
    }
  | ParsedYouTubeMusicInput;

export function parseSpotifyPlaylistInput(raw: string): { id: string; uri: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const urlMatch = SPOTIFY_PLAYLIST_URL_RE.exec(trimmed);
  if (urlMatch?.[1]) {
    const id = urlMatch[1];
    return { id, uri: `spotify:playlist:${id}` };
  }
  const uriMatch = SPOTIFY_PLAYLIST_URI_RE.exec(trimmed);
  if (uriMatch?.[1]) {
    const id = uriMatch[1];
    return { id, uri: `spotify:playlist:${id}` };
  }
  if (SPOTIFY_BARE_ID_RE.test(trimmed)) {
    return { id: trimmed, uri: `spotify:playlist:${trimmed}` };
  }
  return null;
}

export function parseYouTubeMusicInput(raw: string): ParsedYouTubeMusicInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^(music\.youtube\.com|www\.youtube\.com|youtube\.com|m\.youtube\.com|youtu\.be)\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let url: URL | null = null;
  if (/^https?:\/\//i.test(candidate)) {
    try {
      url = new URL(candidate);
    } catch {
      return null;
    }
  }

  if (url) {
    const host = url.hostname.toLowerCase();
    const isYouTubeHost =
      host === 'music.youtube.com' ||
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com';
    const isShortHost = host === 'youtu.be';
    if (!isYouTubeHost && !isShortHost) {
      return null;
    }

    const rawList = (url.searchParams.get('list') || '').trim();
    const listId = YT_LIST_ID_RE.test(rawList) ? rawList : undefined;

    let rawVideo = (url.searchParams.get('v') || '').trim();
    if (!rawVideo && isShortHost) {
      rawVideo = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
    }
    if (!rawVideo && isYouTubeHost) {
      const embedMatch = /^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(url.pathname);
      if (embedMatch?.[1]) rawVideo = embedMatch[1];
    }
    const videoId = YT_VIDEO_ID_RE.test(rawVideo) ? rawVideo : undefined;

    if (listId) {
      const canonicalUri = `https://music.youtube.com/playlist?list=${encodeURIComponent(listId)}`;
      return {
        provider: 'ytmusic',
        id: `ytm_${listId}`,
        uri: canonicalUri,
        listId,
        videoId,
        kind: 'playlist',
      };
    }

    if (videoId) {
      return {
        provider: 'ytmusic',
        id: `ytv_${videoId}`,
        uri: `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
        videoId,
        kind: 'track',
      };
    }
    return null;
  }

  // Also support bare standard YouTube playlist IDs (PL..., OLAK5uy_..., RDCLAK5uy_...)
  if (/^(?:PL|OLAK5uy_|RDCLAK5uy_|UU|LL|FL)[A-Za-z0-9_-]{6,70}$/.test(trimmed)) {
    return {
      provider: 'ytmusic',
      id: `ytm_${trimmed}`,
      uri: `https://music.youtube.com/playlist?list=${encodeURIComponent(trimmed)}`,
      listId: trimmed,
      kind: 'playlist',
    };
  }

  return null;
}

export function parseMusicPlaylistInput(raw: string): ParsedMusicPlaylistInput | null {
  const sp = parseSpotifyPlaylistInput(raw);
  if (sp) {
    return { provider: 'spotify', id: sp.id, uri: sp.uri };
  }
  return parseYouTubeMusicInput(raw);
}

export function sanitizeSpotifyTrack(raw: unknown): SpotifyTrackSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.trim().slice(0, 96) : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 160) : '';
  if (!id || !name) return null;

  const videoId =
    typeof r.videoId === 'string' && YT_VIDEO_ID_RE.test(r.videoId.trim()) ? r.videoId.trim() : undefined;
  const provider: MusicProvider =
    r.provider === 'ytmusic' || Boolean(videoId) || id.startsWith('ytv_') ? 'ytmusic' : 'spotify';

  let uri = `spotify:track:${id}`;
  if (provider === 'ytmusic') {
    const vid = videoId || (YT_VIDEO_ID_RE.test(id.replace(/^ytv_/, '')) ? id.replace(/^ytv_/, '') : '');
    uri =
      typeof r.uri === 'string' && /^https:\/\/(?:music\.youtube\.com|www\.youtube\.com)\//i.test(r.uri)
        ? r.uri.slice(0, 300)
        : vid
          ? `https://music.youtube.com/watch?v=${vid}`
          : 'https://music.youtube.com/';
  } else if (typeof r.uri === 'string' && /^spotify:track:[A-Za-z0-9]{1,64}$/.test(r.uri)) {
    uri = r.uri;
  }

  const artist =
    typeof r.artist === 'string' && r.artist.trim() ? r.artist.trim().slice(0, 140) : 'Unknown Artist';
  const album =
    typeof r.album === 'string' && r.album.trim()
      ? r.album.trim().slice(0, 140)
      : provider === 'ytmusic'
        ? 'YouTube Music'
        : 'Spotify';
  const albumArt =
    typeof r.albumArt === 'string' && /^https:\/\//i.test(r.albumArt) ? r.albumArt.slice(0, 400) : null;
  const durationMs =
    typeof r.durationMs === 'number' && Number.isFinite(r.durationMs) && r.durationMs >= 0
      ? Math.floor(r.durationMs)
      : 0;
  const previewUrl =
    typeof r.previewUrl === 'string' && /^https:\/\//i.test(r.previewUrl)
      ? r.previewUrl.slice(0, 500)
      : null;

  return {
    id,
    uri,
    name,
    artist,
    album,
    albumArt,
    durationMs,
    previewUrl,
    ...(provider === 'ytmusic' ? { provider: 'ytmusic' as const } : {}),
    ...(videoId ? { videoId } : {}),
  };
}

export function sanitizeSavedSpotifyPlaylist(raw: unknown): SavedSpotifyPlaylist | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const rawId = typeof r.id === 'string' ? r.id.trim() : '';
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 160) : '';
  if (!rawId || !name) return null;

  const looksYtMusic =
    r.provider === 'ytmusic' || rawId.startsWith('ytm_') || rawId.startsWith('ytv_');
  const provider: MusicProvider = looksYtMusic ? 'ytmusic' : 'spotify';

  if (provider === 'spotify' && !/^[A-Za-z0-9]{1,64}$/.test(rawId)) return null;
  if (provider === 'ytmusic' && !/^yt[mv]_[A-Za-z0-9_-]{4,88}$/.test(rawId)) return null;

  const listId =
    typeof r.listId === 'string' && YT_LIST_ID_RE.test(r.listId.trim())
      ? r.listId.trim()
      : rawId.startsWith('ytm_') && YT_LIST_ID_RE.test(rawId.slice(4))
        ? rawId.slice(4)
        : undefined;
  const videoId =
    typeof r.videoId === 'string' && YT_VIDEO_ID_RE.test(r.videoId.trim())
      ? r.videoId.trim()
      : rawId.startsWith('ytv_') && YT_VIDEO_ID_RE.test(rawId.slice(4))
        ? rawId.slice(4)
        : undefined;

  let uri = `spotify:playlist:${rawId}`;
  if (provider === 'ytmusic') {
    if (
      typeof r.uri === 'string' &&
      /^https:\/\/(?:music\.youtube\.com|www\.youtube\.com)\//i.test(r.uri)
    ) {
      uri = r.uri.slice(0, 300);
    } else if (listId) {
      uri = `https://music.youtube.com/playlist?list=${encodeURIComponent(listId)}`;
    } else if (videoId) {
      uri = `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    } else {
      return null;
    }
  } else if (typeof r.uri === 'string' && /^spotify:playlist:[A-Za-z0-9]{1,64}$/.test(r.uri)) {
    uri = r.uri;
  }

  const imageUrl =
    typeof r.imageUrl === 'string' && /^https:\/\//i.test(r.imageUrl) ? r.imageUrl.slice(0, 400) : null;
  const ownerName =
    typeof r.ownerName === 'string' && r.ownerName.trim()
      ? r.ownerName.trim().slice(0, 120)
      : provider === 'ytmusic'
        ? 'YouTube Music'
        : 'Spotify';
  const tracks = Array.isArray(r.tracks)
    ? r.tracks.map((t) => sanitizeSpotifyTrack(t)).filter((t): t is SpotifyTrackSummary => Boolean(t)).slice(0, 50)
    : [];
  const rawTrackCount =
    typeof r.trackCount === 'number' && Number.isFinite(r.trackCount) && r.trackCount >= 0
      ? Math.floor(r.trackCount)
      : 0;
  const trackCount = Math.max(rawTrackCount, tracks.length);
  const source: 'linked' | 'link' = r.source === 'link' ? 'link' : 'linked';
  const savedAt = typeof r.savedAt === 'string' ? r.savedAt.slice(0, 40) : new Date().toISOString();

  return {
    id: rawId,
    uri,
    name,
    trackCount,
    imageUrl,
    ownerName,
    provider,
    ...(listId ? { listId } : {}),
    ...(videoId ? { videoId } : {}),
    savedAt,
    source,
    tracks,
  };
}

export function mergeSavedSpotifyPlaylists(
  existing: SavedSpotifyPlaylist[],
  incoming: SavedSpotifyPlaylist[]
): SavedSpotifyPlaylist[] {
  const byId = new Map<string, SavedSpotifyPlaylist>();
  for (const item of existing) {
    const clean = sanitizeSavedSpotifyPlaylist(item);
    if (clean) byId.set(clean.id, clean);
  }
  for (const item of incoming) {
    const clean = sanitizeSavedSpotifyPlaylist(item);
    if (!clean) continue;
    const prev = byId.get(clean.id);
    if (!prev) {
      byId.set(clean.id, clean);
    } else {
      const mergedTracks = clean.tracks.length > 0 ? clean.tracks : prev.tracks;
      byId.set(clean.id, {
        ...prev,
        ...clean,
        tracks: mergedTracks,
        trackCount: Math.max(clean.trackCount, mergedTracks.length),
        imageUrl: clean.imageUrl || prev.imageUrl,
        videoId: clean.videoId || prev.videoId,
        listId: clean.listId || prev.listId,
        source: prev.source === 'link' ? 'link' : clean.source,
        savedAt: prev.savedAt || clean.savedAt,
      });
    }
  }
  return Array.from(byId.values()).slice(0, 30);
}

export interface MusicDockPrefs {
  x: number | null;
  y: number | null;
  width: number;
  expandedHeight: number;
}

export const MIN_DOCK_WIDTH = 240;
export const MAX_DOCK_WIDTH = 560;
export const DEFAULT_DOCK_WIDTH = 352;
export const DOCK_WIDTH_STEP = 52;

export const MIN_DOCK_EXPANDED_HEIGHT = 112;
export const MAX_DOCK_EXPANDED_HEIGHT = 320;
export const DEFAULT_DOCK_EXPANDED_HEIGHT = 160;

export const DEFAULT_MUSIC_DOCK_PREFS: MusicDockPrefs = {
  x: null,
  y: null,
  width: DEFAULT_DOCK_WIDTH,
  expandedHeight: DEFAULT_DOCK_EXPANDED_HEIGHT,
};

function clampNumber(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function sanitizeMusicDockPrefs(raw: unknown): MusicDockPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MUSIC_DOCK_PREFS };
  }
  const r = raw as Record<string, unknown>;
  const width =
    typeof r.width === 'number' && Number.isFinite(r.width)
      ? Math.round(clampNumber(r.width, MIN_DOCK_WIDTH, MAX_DOCK_WIDTH))
      : DEFAULT_DOCK_WIDTH;
  const expandedHeight =
    typeof r.expandedHeight === 'number' && Number.isFinite(r.expandedHeight)
      ? Math.round(clampNumber(r.expandedHeight, MIN_DOCK_EXPANDED_HEIGHT, MAX_DOCK_EXPANDED_HEIGHT))
      : DEFAULT_DOCK_EXPANDED_HEIGHT;
  const hasCoords =
    typeof r.x === 'number' &&
    Number.isFinite(r.x) &&
    typeof r.y === 'number' &&
    Number.isFinite(r.y);
  return {
    x: hasCoords ? Math.round(clampNumber(r.x as number, 0, 10_000)) : null,
    y: hasCoords ? Math.round(clampNumber(r.y as number, 0, 10_000)) : null,
    width,
    expandedHeight,
  };
}

export interface ClampedDockGeometry {
  x: number | null;
  y: number | null;
  width: number;
  expandedHeight: number;
}

export function clampDockGeometry(
  prefs: MusicDockPrefs,
  dockHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8
): ClampedDockGeometry {
  const safeVpW = Math.max(240, Number.isFinite(viewportWidth) ? viewportWidth : 1024);
  const safeVpH = Math.max(200, Number.isFinite(viewportHeight) ? viewportHeight : 768);
  const maxAllowedW = Math.max(200, safeVpW - margin * 2);
  const effectiveMinW = Math.min(MIN_DOCK_WIDTH, maxAllowedW);
  const width = Math.round(clampNumber(prefs.width, effectiveMinW, Math.min(MAX_DOCK_WIDTH, maxAllowedW)));

  const maxAllowedExpandedH = Math.max(96, safeVpH - 120);
  const effectiveMinH = Math.min(MIN_DOCK_EXPANDED_HEIGHT, maxAllowedExpandedH);
  const expandedHeight = Math.round(
    clampNumber(prefs.expandedHeight, effectiveMinH, Math.min(MAX_DOCK_EXPANDED_HEIGHT, maxAllowedExpandedH))
  );

  if (prefs.x === null || prefs.y === null) {
    return { x: null, y: null, width, expandedHeight };
  }

  const safeDockH = Math.max(48, Math.min(safeVpH - margin * 2, Number.isFinite(dockHeight) ? dockHeight : 76));
  const maxX = Math.max(margin, safeVpW - width - margin);
  const maxY = Math.max(margin, safeVpH - safeDockH - margin);
  return {
    x: Math.round(clampNumber(prefs.x, margin, maxX)),
    y: Math.round(clampNumber(prefs.y, margin, maxY)),
    width,
    expandedHeight,
  };
}

export function stepPlaylistTrackIndex(currentIndex: number, totalCount: number, direction: 1 | -1): number {
  if (!Number.isFinite(totalCount) || totalCount <= 0) return 0;
  const safeCount = Math.floor(totalCount);
  const safeIdx = Number.isFinite(currentIndex)
    ? ((Math.floor(currentIndex) % safeCount) + safeCount) % safeCount
    : 0;
  return (safeIdx + direction + safeCount) % safeCount;
}


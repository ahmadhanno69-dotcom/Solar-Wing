import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type {
  SpotifyPlaylistSummary,
  SpotifyTrackSummary,
} from '../game/musicCatalog.ts';

interface SpotifyUserProfile {
  id: string;
  displayName: string;
  product: 'premium' | 'free' | 'open' | 'unknown';
  avatarUrl: string | null;
}

interface SpotifySessionRecord {
  sid: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  user: SpotifyUserProfile;
  createdAt: number;
}

interface SpotifyRequest extends Request {
  spotifySession?: SpotifySessionRecord;
}

class SpotifyTokenRevokedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SpotifyTokenRevokedError';
  }
}

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

const SPOTIFY_SCOPES = [
  'user-read-private',
  'user-read-email',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
  'user-top-read',
  'user-read-playback-state',
  'user-modify-playback-state',
  'streaming',
  'user-read-recently-played',
].join(' ');

const SPOTIFY_SESSION_COOKIE = 'solar_wing_sp_session';
const SPOTIFY_SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const SPOTIFY_COOKIE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SPOTIFY_CLIENT_ID_HEX_RE = /^[a-fA-F0-9]{32}$/;

const SPOTIFY_ID_RE = /^[A-Za-z0-9]{1,64}$/;
const SPOTIFY_URI_RE = /^spotify:(track|playlist|album|artist):[A-Za-z0-9]{1,64}$/;

interface PersistedSpotifyCookiePayload {
  refreshToken: string;
  user: SpotifyUserProfile;
  exp: number;
}

export function registerSpotifyRoutes(
  app: Express,
  sessionSecret: Buffer,
  port: number
): void {
  const sessions = new Map<string, SpotifySessionRecord>();
  const encKey = crypto.createHash('sha256').update(sessionSecret).update(':spotify-cookie-v1').digest();

  const cleanEnv = (val: string | undefined): string =>
    (val || '').trim().replace(/^["']|["']$/g, '').trim();

  const getClientId = (): string => cleanEnv(process.env.SPOTIFY_CLIENT_ID);
  const getClientSecret = (): string => cleanEnv(process.env.SPOTIFY_CLIENT_SECRET);
  const getConfigDiagnostics = (): { configured: boolean; clientIdValidFormat: boolean; configIssue: string | null } => {
    const cid = getClientId();
    const sec = getClientSecret();
    if (!cid || !sec) {
      return {
        configured: false,
        clientIdValidFormat: false,
        configIssue: 'SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are not set in your server Secrets yet.',
      };
    }
    if (/MY_SPOTIFY|YOUR_CLIENT|REPLACE_ME|example/i.test(cid) || !SPOTIFY_CLIENT_ID_HEX_RE.test(cid)) {
      return {
        configured: false,
        clientIdValidFormat: false,
        configIssue:
          'SPOTIFY_CLIENT_ID looks invalid (Spotify Client IDs are 32 hex characters with no quotes or spaces). Copy the exact Client ID from Spotify Developer Dashboard -> Settings.',
      };
    }
    if (/MY_SPOTIFY|YOUR_SECRET|REPLACE_ME|example/i.test(sec) || sec.length < 16) {
      return {
        configured: false,
        clientIdValidFormat: true,
        configIssue: 'SPOTIFY_CLIENT_SECRET appears incomplete or placeholder text.',
      };
    }
    return {
      configured: true,
      clientIdValidFormat: true,
      configIssue: null,
    };
  };
  const isConfigured = (): boolean => getConfigDiagnostics().configured;

  const getAppBaseUrl = (): string => {
    const raw = (process.env.APP_URL || '').trim();
    if (raw && raw !== 'MY_APP_URL' && /^https?:\/\//i.test(raw)) {
      return raw.replace(/\/+$/, '');
    }
    return `http://localhost:${port}`;
  };

  const getRedirectUri = (): string => `${getAppBaseUrl()}/api/spotify/callback`;

  const signPayload = (obj: object): string => {
    const body = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', sessionSecret).update(body).digest('base64url');
    return `${body}.${sig}`;
  };

  const verifySignedPayload = <T>(token: string): T | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', sessionSecret).update(body).digest();
    let provided: Buffer;
    try {
      provided = Buffer.from(sig, 'base64url');
    } catch {
      return null;
    }
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    try {
      return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    } catch {
      return null;
    }
  };

  const encryptCookieValue = (payload: PersistedSpotifyCookiePayload): string => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
  };

  const decryptCookieValue = (rawCookie: string): PersistedSpotifyCookiePayload | null => {
    const parts = rawCookie.split('.');
    if (parts.length !== 3) return null;
    try {
      const iv = Buffer.from(parts[0], 'base64url');
      const tag = Buffer.from(parts[1], 'base64url');
      const ciphertext = Buffer.from(parts[2], 'base64url');
      const decipher = crypto.createDecipheriv('aes-256-gcm', encKey, iv);
      decipher.setAuthTag(tag);
      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      const parsed = JSON.parse(plaintext) as PersistedSpotifyCookiePayload;
      if (!parsed || typeof parsed.refreshToken !== 'string' || !parsed.refreshToken || Date.now() > parsed.exp) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const parseCookies = (req: Request): Record<string, string> => {
    const header = req.header('cookie') || '';
    const out: Record<string, string> = {};
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) {
        try {
          out[k] = decodeURIComponent(v);
        } catch {
          out[k] = v;
        }
      }
    }
    return out;
  };

  const setPersistentSpotifyCookie = (res: Response, payload: PersistedSpotifyCookiePayload): void => {
    const val = encryptCookieValue(payload);
    const maxAgeSec = Math.floor(SPOTIFY_COOKIE_MAX_AGE_MS / 1000);
    res.append(
      'Set-Cookie',
      `${SPOTIFY_SESSION_COOKIE}=${encodeURIComponent(val)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  };

  const clearPersistentSpotifyCookie = (res: Response): void => {
    res.append(
      'Set-Cookie',
      `${SPOTIFY_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  };

  const verifyMutationOriginOrHeader = (req: Request): boolean => {
    if (req.header('x-requested-with') === 'SolarWing') return true;
    const origin = req.header('origin');
    const host = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
    if (!origin || !host) return false;
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  };

  const resolveSession = async (req: Request, res?: Response): Promise<{ session: SpotifySessionRecord; mintedBearer?: string } | null> => {
    const auth = req.header('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match) {
      const parsed = verifySignedPayload<{ sid?: string; exp?: number }>(match[1]);
      if (parsed && typeof parsed.sid === 'string' && typeof parsed.exp === 'number') {
        if (Date.now() <= parsed.exp) {
          const existing = sessions.get(parsed.sid);
          if (existing) {
            return { session: existing };
          }
        } else {
          sessions.delete(parsed.sid);
        }
      }
    }

    // Fallback: transparently restore session from encrypted HttpOnly cookie across page reloads & server restarts
    const cookies = parseCookies(req);
    const cookieRaw = cookies[SPOTIFY_SESSION_COOKIE];
    if (!cookieRaw) return null;
    const restored = decryptCookieValue(cookieRaw);
    if (!restored) {
      if (res) clearPersistentSpotifyCookie(res);
      return null;
    }

    const sid = crypto.randomUUID();
    const record: SpotifySessionRecord = {
      sid,
      accessToken: '',
      refreshToken: restored.refreshToken,
      expiresAt: 0,
      user: restored.user,
      createdAt: Date.now(),
    };
    try {
      await ensureFreshAccessToken(record, res);
      sessions.set(sid, record);
      const mintedBearer = signPayload({ sid, exp: Date.now() + SPOTIFY_SESSION_TTL_MS });
      return { session: record, mintedBearer };
    } catch (err) {
      if (err instanceof SpotifyTokenRevokedError && res) {
        clearPersistentSpotifyCookie(res);
      }
      return null;
    }
  };

  const requireSpotifySession = (req: SpotifyRequest, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' && !verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    void resolveSession(req, res).then((resolved) => {
      if (!resolved) {
        res.status(401).json({ error: 'Spotify session missing or expired. Please reconnect Spotify.' });
        return;
      }
      req.spotifySession = resolved.session;
      next();
    });
  };

  const ensureFreshAccessToken = async (
    session: SpotifySessionRecord,
    res?: Response
  ): Promise<string> => {
    if (Date.now() < session.expiresAt - 60_000) {
      return session.accessToken;
    }
    const clientId = getClientId();
    const clientSecret = getClientSecret();
    if (!clientId || !clientSecret || !session.refreshToken) {
      throw new SpotifyTokenRevokedError('Cannot refresh Spotify token');
    }
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
    });
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    if (!resp.ok) {
      if (resp.status === 400 || resp.status === 401) {
        throw new SpotifyTokenRevokedError(`Spotify token revoked (${resp.status})`);
      }
      throw new Error(`Spotify token refresh temporary failure (${resp.status})`);
    }
    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) {
      throw new Error('Spotify refresh response missing access_token');
    }
    session.accessToken = data.access_token;
    if (data.refresh_token) {
      session.refreshToken = data.refresh_token;
      if (res) {
        setPersistentSpotifyCookie(res, {
          refreshToken: data.refresh_token,
          user: session.user,
          exp: Date.now() + SPOTIFY_COOKIE_MAX_AGE_MS,
        });
      }
    }
    session.expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
    return session.accessToken;
  };

  const spotifyFetch = async <T>(session: SpotifySessionRecord, endpoint: string, init?: RequestInit): Promise<T> => {
    const token = await ensureFreshAccessToken(session);
    const resp = await fetch(`${SPOTIFY_API_BASE}${endpoint}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.headers || {}),
      },
    });
    if (resp.status === 204) {
      return {} as T;
    }
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Spotify API ${resp.status}: ${text.slice(0, 180)}`);
    }
    return (await resp.json()) as T;
  };

  const mapTrack = (raw: unknown): SpotifyTrackSummary | null => {
    if (!raw || typeof raw !== 'object') return null;
    const t = raw as {
      id?: string;
      uri?: string;
      name?: string;
      duration_ms?: number;
      preview_url?: string | null;
      artists?: Array<{ name?: string }>;
      album?: { name?: string; images?: Array<{ url?: string }> };
    };
    if (!t.id || !t.uri || !t.name) return null;
    return {
      id: t.id,
      uri: t.uri,
      name: t.name,
      artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
      album: t.album?.name || 'Spotify',
      albumArt: t.album?.images?.[0]?.url || null,
      durationMs: Math.max(0, Number(t.duration_ms) || 0),
      previewUrl: typeof t.preview_url === 'string' && /^https:\/\//i.test(t.preview_url) ? t.preview_url : null,
    };
  };

  // Status endpoint (works even without Spotify credentials configured)
  app.get('/api/spotify/status', async (req: Request, res: Response) => {
    const diag = getConfigDiagnostics();
    const resolved = diag.configured ? await resolveSession(req, res) : null;
    res.json({
      configured: diag.configured,
      clientIdValidFormat: diag.clientIdValidFormat,
      configIssue: diag.configIssue,
      callbackUrl: getRedirectUri(),
      connected: Boolean(resolved),
      sessionToken: resolved?.mintedBearer || null,
      user: resolved?.session.user || null,
    });
  });

  // Construct Spotify Authorization URL for popup OAuth
  app.get('/api/spotify/auth/url', (_req: Request, res: Response) => {
    const diag = getConfigDiagnostics();
    if (!diag.configured) {
      res.status(400).json({
        code: 'SPOTIFY_NOT_CONFIGURED',
        callbackUrl: getRedirectUri(),
        error: diag.configIssue || 'Spotify Client ID and Client Secret are not configured on the server yet.',
      });
      return;
    }

    const state = signPayload({
      nonce: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: getClientId(),
      response_type: 'code',
      redirect_uri: getRedirectUri(),
      scope: SPOTIFY_SCOPES,
      state,
      show_dialog: 'true',
    });

    res.json({
      url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}`,
      callbackUrl: getRedirectUri(),
    });
  });

  const handleCallback = async (req: Request, res: Response) => {
    const renderPopupPage = (payload: Record<string, unknown>, message: string, isError = false) => {
      const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
      const safeMsg = message.replace(/[<>&"']/g, '');
      res.status(isError ? 400 : 200).send(`<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Solar Wing · Spotify</title></head>
  <body style="background:#0b111e;color:#f8fafc;font-family:system-ui,sans-serif;padding:24px;text-align:center;">
    <p>${safeMsg}</p>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, 180);
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`);
    };

    const errParam = typeof req.query.error === 'string' ? req.query.error : '';
    if (errParam) {
      renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify authorization was cancelled.' }, 'Spotify sign-in was cancelled. You can close this window.', true);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const parsedState = verifySignedPayload<{ nonce?: string; exp?: number }>(state);
    if (!code || !parsedState || typeof parsedState.exp !== 'number' || Date.now() > parsedState.exp) {
      renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Invalid or expired Spotify authorization state.' }, 'Invalid or expired Spotify state. Please try connecting again.', true);
      return;
    }

    if (!isConfigured()) {
      renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify server credentials are missing.' }, 'Spotify credentials are missing on the server.', true);
      return;
    }

    try {
      const basic = Buffer.from(`${getClientId()}:${getClientSecret()}`).toString('base64');
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri(),
      });
      const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: tokenBody.toString(),
      });

      if (!tokenResp.ok) {
        renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Could not exchange Spotify authorization code.' }, 'Spotify token exchange failed. Verify your Callback URL and Secret.', true);
        return;
      }

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
      };
      if (!tokenData.access_token) {
        renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Spotify token missing.' }, 'Spotify did not return an access token.', true);
        return;
      }

      const meResp = await fetch(`${SPOTIFY_API_BASE}/me`, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!meResp.ok) {
        renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Could not load Spotify profile.' }, 'Could not load Spotify user profile.', true);
        return;
      }
      const me = (await meResp.json()) as {
        id?: string;
        display_name?: string;
        product?: string;
        images?: Array<{ url?: string }>;
      };

      const sid = crypto.randomUUID();
      const user: SpotifyUserProfile = {
        id: me.id || 'spotify-user',
        displayName: me.display_name || me.id || 'Spotify Listener',
        product:
          me.product === 'premium' || me.product === 'free' || me.product === 'open'
            ? me.product
            : 'unknown',
        avatarUrl: me.images?.[0]?.url || null,
      };

      sessions.set(sid, {
        sid,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        user,
        createdAt: Date.now(),
      });

      const sessionToken = signPayload({
        sid,
        exp: Date.now() + SPOTIFY_SESSION_TTL_MS,
      });

      if (tokenData.refresh_token) {
        setPersistentSpotifyCookie(res, {
          refreshToken: tokenData.refresh_token,
          user,
          exp: Date.now() + SPOTIFY_COOKIE_MAX_AGE_MS,
        });
      }

      renderPopupPage(
        {
          type: 'SPOTIFY_AUTH_SUCCESS',
          sessionToken,
          user,
        },
        'Connected to Spotify! Returning to Solar Wing...'
      );
    } catch {
      renderPopupPage({ type: 'SPOTIFY_AUTH_ERROR', error: 'Unexpected Spotify connection error.' }, 'Spotify connection failed. Please try again.', true);
    }
  };

  app.get(['/api/spotify/callback', '/api/spotify/callback/'], handleCallback);

  app.post('/api/spotify/logout', (req: SpotifyRequest, res: Response) => {
    if (!verifyMutationOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    void resolveSession(req, res).then((resolved) => {
      if (resolved) {
        sessions.delete(resolved.session.sid);
      }
      clearPersistentSpotifyCookie(res);
      res.json({ ok: true });
    });
  });

  app.get('/api/spotify/token', requireSpotifySession, async (req: SpotifyRequest, res: Response) => {
    try {
      const session = req.spotifySession!;
      const accessToken = await ensureFreshAccessToken(session);
      res.json({
        accessToken,
        expiresAt: session.expiresAt,
        product: session.user.product,
      });
    } catch {
      res.status(401).json({ error: 'Spotify session expired. Please reconnect.' });
    }
  });

  app.get('/api/spotify/library', requireSpotifySession, async (req: SpotifyRequest, res: Response) => {
    const session = req.spotifySession!;
    try {
      const [savedResp, playlistsResp, topResp, devicesResp, playbackResp] = await Promise.allSettled([
        spotifyFetch<{ items?: Array<{ track?: unknown }> }>(session, '/me/tracks?limit=30'),
        spotifyFetch<{ items?: Array<Record<string, unknown>> }>(session, '/me/playlists?limit=20'),
        spotifyFetch<{ items?: unknown[] }>(session, '/me/top/tracks?limit=20&time_range=short_term'),
        spotifyFetch<{ devices?: Array<{ id?: string; name?: string; type?: string; is_active?: boolean }> }>(
          session,
          '/me/player/devices'
        ),
        spotifyFetch<{ is_playing?: boolean; item?: unknown; device?: { id?: string; name?: string } }>(
          session,
          '/me/player'
        ),
      ]);

      const savedTracks: SpotifyTrackSummary[] =
        savedResp.status === 'fulfilled' && Array.isArray(savedResp.value.items)
          ? savedResp.value.items.map((it) => mapTrack(it.track)).filter((t): t is SpotifyTrackSummary => Boolean(t))
          : [];

      const topTracks: SpotifyTrackSummary[] =
        topResp.status === 'fulfilled' && Array.isArray(topResp.value.items)
          ? topResp.value.items.map((it) => mapTrack(it)).filter((t): t is SpotifyTrackSummary => Boolean(t))
          : [];

      const playlists: SpotifyPlaylistSummary[] =
        playlistsResp.status === 'fulfilled' && Array.isArray(playlistsResp.value.items)
          ? playlistsResp.value.items
              .map((pl): SpotifyPlaylistSummary | null => {
                const id = typeof pl.id === 'string' ? pl.id : '';
                const uri = typeof pl.uri === 'string' ? pl.uri : '';
                const name = typeof pl.name === 'string' ? pl.name : '';
                if (!id || !uri || !name) return null;
                const tracksObj = pl.tracks as { total?: number } | undefined;
                const ownerObj = pl.owner as { display_name?: string } | undefined;
                const imgs = pl.images as Array<{ url?: string }> | undefined;
                return {
                  id,
                  uri,
                  name,
                  trackCount: Math.max(0, Number(tracksObj?.total) || 0),
                  imageUrl: imgs?.[0]?.url || null,
                  ownerName: ownerObj?.display_name || 'Spotify',
                };
              })
              .filter((p): p is SpotifyPlaylistSummary => Boolean(p))
          : [];

      const devices =
        devicesResp.status === 'fulfilled' && Array.isArray(devicesResp.value.devices)
          ? devicesResp.value.devices.map((d) => ({
              id: d.id || '',
              name: d.name || 'Spotify Device',
              type: d.type || 'Device',
              isActive: Boolean(d.is_active),
            }))
          : [];

      const playback =
        playbackResp.status === 'fulfilled'
          ? {
              isPlaying: Boolean(playbackResp.value.is_playing),
              track: mapTrack(playbackResp.value.item),
              deviceName: playbackResp.value.device?.name || null,
            }
          : null;

      res.json({
        savedTracks,
        topTracks,
        playlists,
        devices,
        playback,
      });
    } catch {
      res.status(502).json({ error: 'Unable to fetch Spotify library.' });
    }
  });

  app.get('/api/spotify/playlist/:id', requireSpotifySession, async (req: SpotifyRequest, res: Response) => {
    const playlistId = String(req.params.id || '').trim();
    if (!SPOTIFY_ID_RE.test(playlistId)) {
      res.status(400).json({ error: 'Invalid playlist ID' });
      return;
    }
    try {
      const data = await spotifyFetch<{ items?: Array<{ track?: unknown }> }>(
        req.spotifySession!,
        `/playlists/${playlistId}/tracks?limit=40`
      );
      const tracks = (data.items || [])
        .map((it) => mapTrack(it.track))
        .filter((t): t is SpotifyTrackSummary => Boolean(t));
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Could not load playlist tracks.' });
    }
  });

  let appClientToken: { token: string; expiresAt: number } | null = null;
  const getAppClientToken = async (): Promise<string | null> => {
    if (!isConfigured()) return null;
    if (appClientToken && Date.now() < appClientToken.expiresAt - 30_000) {
      return appClientToken.token;
    }
    try {
      const basic = Buffer.from(`${getClientId()}:${getClientSecret()}`).toString('base64');
      const resp = await fetch(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { access_token?: string; expires_in?: number };
      if (!data.access_token) return null;
      appClientToken = {
        token: data.access_token,
        expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
      };
      return appClientToken.token;
    } catch {
      return null;
    }
  };

  // Resolves public Spotify playlist metadata & tracks even when user Spotify account is unlinked
  app.get('/api/spotify/public-playlist/:id', async (req: Request, res: Response) => {
    const playlistId = String(req.params.id || '').trim();
    if (!SPOTIFY_ID_RE.test(playlistId)) {
      res.status(400).json({ error: 'Invalid Spotify playlist ID' });
      return;
    }

    const fallbackPlaylist: SpotifyPlaylistSummary = {
      id: playlistId,
      uri: `spotify:playlist:${playlistId}`,
      name: `Spotify Playlist (${playlistId.slice(0, 6)})`,
      trackCount: 0,
      imageUrl: null,
      ownerName: 'Spotify',
    };

    try {
      const appToken = await getAppClientToken();
      if (appToken) {
        const apiResp = await fetch(`${SPOTIFY_API_BASE}/playlists/${playlistId}`, {
          headers: { Authorization: `Bearer ${appToken}` },
        });
        if (apiResp.ok) {
          const pl = (await apiResp.json()) as {
            id?: string;
            uri?: string;
            name?: string;
            owner?: { display_name?: string };
            images?: Array<{ url?: string }>;
            tracks?: { total?: number; items?: Array<{ track?: unknown }> };
          };
          const tracks = (pl.tracks?.items || [])
            .map((it) => mapTrack(it.track))
            .filter((t): t is SpotifyTrackSummary => Boolean(t));
          res.json({
            playlist: {
              id: pl.id || playlistId,
              uri: pl.uri || `spotify:playlist:${playlistId}`,
              name: pl.name || fallbackPlaylist.name,
              trackCount: Math.max(Number(pl.tracks?.total) || 0, tracks.length),
              imageUrl: pl.images?.[0]?.url || null,
              ownerName: pl.owner?.display_name || 'Spotify',
            } satisfies SpotifyPlaylistSummary,
            tracks,
          });
          return;
        }
      }

      // Unauthenticated public oEmbed fallback (returns real playlist title & cover art without API secrets)
      const oembedResp = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/playlist/${playlistId}`)}`
      );
      if (oembedResp.ok) {
        const meta = (await oembedResp.json()) as { title?: string; thumbnail_url?: string };
        res.json({
          playlist: {
            ...fallbackPlaylist,
            name: (meta.title || '').trim() || fallbackPlaylist.name,
            imageUrl:
              typeof meta.thumbnail_url === 'string' && /^https:\/\//i.test(meta.thumbnail_url)
                ? meta.thumbnail_url
                : null,
          } satisfies SpotifyPlaylistSummary,
          tracks: [],
        });
        return;
      }
    } catch {
      // Return safe fallback below
    }

    res.json({ playlist: fallbackPlaylist, tracks: [] });
  });

  app.get('/api/spotify/search', requireSpotifySession, async (req: SpotifyRequest, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (!q) {
      res.json({ tracks: [] });
      return;
    }
    try {
      const data = await spotifyFetch<{ tracks?: { items?: unknown[] } }>(
        req.spotifySession!,
        `/search?type=track&limit=25&q=${encodeURIComponent(q)}`
      );
      const tracks = (data.tracks?.items || [])
        .map((it) => mapTrack(it))
        .filter((t): t is SpotifyTrackSummary => Boolean(t));
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Spotify search failed.' });
    }
  });

  app.post('/api/spotify/player/command', requireSpotifySession, async (req: SpotifyRequest, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid command payload' });
      return;
    }
    const action = typeof body.action === 'string' ? body.action : '';
    const deviceId =
      typeof body.deviceId === 'string' && SPOTIFY_ID_RE.test(body.deviceId) ? body.deviceId : undefined;
    const querySuffix = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';

    try {
      if (action === 'play') {
        const uri = typeof body.uri === 'string' && SPOTIFY_URI_RE.test(body.uri) ? body.uri : undefined;
        const payload: Record<string, unknown> = {};
        if (uri) {
          if (uri.startsWith('spotify:track:')) {
            payload.uris = [uri];
          } else {
            payload.context_uri = uri;
          }
        }
        await spotifyFetch(req.spotifySession!, `/me/player/play${querySuffix}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: Object.keys(payload).length > 0 ? JSON.stringify(payload) : undefined,
        });
      } else if (action === 'pause') {
        await spotifyFetch(req.spotifySession!, `/me/player/pause${querySuffix}`, { method: 'PUT' });
      } else if (action === 'next') {
        await spotifyFetch(req.spotifySession!, `/me/player/next${querySuffix}`, { method: 'POST' });
      } else if (action === 'previous') {
        await spotifyFetch(req.spotifySession!, `/me/player/previous${querySuffix}`, { method: 'POST' });
      } else if (action === 'transfer' && deviceId) {
        await spotifyFetch(req.spotifySession!, '/me/player', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_ids: [deviceId], play: true }),
        });
      } else {
        res.status(400).json({ error: 'Unsupported player action' });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Spotify playback failed';
      res.status(502).json({ error: msg.includes('404') ? 'No active Spotify device found. Open Spotify or use the Offline/Preview Deck.' : msg });
    }
  });

  // Strict SSRF-safe proxy for caching Spotify CDN preview MP3 streams offline
  app.get('/api/spotify/preview-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Invalid preview URL' });
      return;
    }
    const host = parsed.hostname.toLowerCase();
    const allowedHost =
      host === 'p.scdn.co' ||
      host.endsWith('.scdn.co') ||
      host.endsWith('.spotifycdn.com');
    if (parsed.protocol !== 'https:' || !allowedHost) {
      res.status(403).json({ error: 'Forbidden audio host' });
      return;
    }

    try {
      const upstream = await fetch(parsed.toString());
      if (!upstream.ok) {
        res.status(502).json({ error: 'Failed to fetch audio preview' });
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Could not proxy audio preview' });
    }
  });
}

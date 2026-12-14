import 'dotenv/config';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  createEmptyProgress,
  mergePlayerProgress,
  sanitizeProgress,
} from './src/game/achievements.ts';
import type { FriendsSnapshot, GlobalLeaderboardEntry, PlayerProgress } from './src/game/types.ts';
import { MultiplayerCoordinator } from './src/server/multiplayer.ts';
import {
  PILOT_SESSION_COOKIE,
  PILOT_TOKEN_TTL_MS,
  buildClearedPartitionedCookie,
  buildPartitionedSessionCookie,
  parseCookieHeader,
  signPilotToken,
  verifyMutationOriginOrHeader,
  verifyPilotToken,
  type PilotTokenPayload,
} from './src/server/authHelpers.ts';
import { registerSpotifyRoutes } from './src/server/spotify.ts';
import { registerYtMusicRoutes } from './src/server/ytmusic.ts';

interface StoredUser {
  id: string;
  username: string;
  usernameKey: string;
  salt: string;
  passcodeHash: string;
  progress: PlayerProgress;
  friends?: string[];
  friendRequestsIn?: string[];
  friendRequestsOut?: string[];
  createdAt: string;
  updatedAt: string;
}

interface ProfileStore {
  users: Record<string, StoredUser>;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const PROFILES_PATH = path.resolve(DATA_DIR, 'profiles.json');
if (!PROFILES_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid profile store path');
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
    : crypto.randomBytes(32);

const USERNAME_RE = /^[A-Za-z0-9_-]{3,24}$/;
const TOKEN_TTL_MS = PILOT_TOKEN_TTL_MS;

let storeCache: ProfileStore | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function loadStore(): ProfileStore {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(PROFILES_PATH)) {
      const raw = fs.readFileSync(PROFILES_PATH, 'utf8');
      const parsed = JSON.parse(raw) as ProfileStore;
      if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
        storeCache = parsed;
        return storeCache;
      }
    }
  } catch {
    // Fallback to clean store if file unreadable
  }
  storeCache = { users: {} };
  return storeCache;
}

async function saveStore(store: ProfileStore): Promise<void> {
  storeCache = store;
  writeQueue = writeQueue.then(async () => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpPath = path.resolve(DATA_DIR, `profiles.${process.pid}.${Date.now()}.tmp`);
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid temp store path');
    }
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, PROFILES_PATH);
  });
  return writeQueue;
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyPasscode(passcode: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(passcode, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(payload: PilotTokenPayload): string {
  return signPilotToken(payload, SESSION_SECRET);
}

function verifyToken(token: string): PilotTokenPayload | null {
  return verifyPilotToken(token, SESSION_SECRET);
}

function setPilotSessionCookie(res: Response, token: string): void {
  res.append(
    'Set-Cookie',
    buildPartitionedSessionCookie(PILOT_SESSION_COOKIE, token, Math.floor(TOKEN_TTL_MS / 1000))
  );
}

function clearPilotSessionCookie(res: Response): void {
  res.append('Set-Cookie', buildClearedPartitionedCookie(PILOT_SESSION_COOKIE));
}

function checkRequestOriginOrHeader(req: Request): boolean {
  return verifyMutationOriginOrHeader({
    origin: req.header('origin'),
    host: req.header('host'),
    xForwardedHost: req.header('x-forwarded-host'),
    xRequestedWith: req.header('x-requested-with'),
  });
}

// Simple sliding-window auth attempt limiter
const authFailures = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authFailures.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 15;
}

function recordAuthFailure(key: string): void {
  const now = Date.now();
  const entry = authFailures.get(key);
  if (!entry || now > entry.resetAt) {
    authFailures.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearAuthFailure(key: string): void {
  authFailures.delete(key);
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function resolvePilotAuth(req: Request): {
  user: StoredUser | null;
  viaCookie: boolean;
  hadInvalidCookie: boolean;
} {
  const store = loadStore();
  const header = req.header('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (match) {
    const payload = verifyToken(match[1]);
    if (payload) {
      const bearerUser = store.users[payload.uid];
      if (bearerUser) {
        return { user: bearerUser, viaCookie: false, hadInvalidCookie: false };
      }
    }
  }

  const cookies = parseCookieHeader(req.header('cookie'));
  const cookieToken = cookies[PILOT_SESSION_COOKIE];
  if (!cookieToken) {
    return { user: null, viaCookie: false, hadInvalidCookie: false };
  }

  const cookiePayload = verifyToken(cookieToken);
  if (!cookiePayload) {
    return { user: null, viaCookie: false, hadInvalidCookie: true };
  }

  const cookieUser = store.users[cookiePayload.uid];
  if (!cookieUser) {
    return { user: null, viaCookie: false, hadInvalidCookie: true };
  }

  return { user: cookieUser, viaCookie: true, hadInvalidCookie: false };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const resolved = resolvePilotAuth(req);
  if (!resolved.user) {
    if (resolved.hadInvalidCookie) {
      clearPilotSessionCookie(res);
    }
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (resolved.viaCookie && req.method !== 'GET' && !checkRequestOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  req.authUser = resolved.user;
  next();
}

function validateCredentials(body: unknown): { username: string; passcode: string } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Invalid request body' };
  }
  const b = body as Record<string, unknown>;
  const rawUsername = typeof b.username === 'string' ? b.username.trim() : '';
  const rawPasscode = typeof b.passcode === 'string' ? b.passcode : '';

  if (!USERNAME_RE.test(rawUsername)) {
    return { error: 'Username must be 3–24 characters using letters, numbers, _ or -.' };
  }
  if (rawPasscode.length < 4 || rawPasscode.length > 32) {
    return { error: 'Passcode must be between 4 and 32 characters.' };
  }
  return { username: rawUsername, passcode: rawPasscode };
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const areFriends = (aUsername: string, bUsername: string): boolean => {
    const store = loadStore();
    const aKey = aUsername.trim().toLowerCase();
    const bKey = bUsername.trim().toLowerCase();
    const aUser = Object.values(store.users).find((u) => u.usernameKey === aKey);
    if (!aUser || !Array.isArray(aUser.friends)) return false;
    return aUser.friends.includes(bKey);
  };
  const multiplayer = new MultiplayerCoordinator({
    verifyAuthToken: (token) => {
      const payload = verifyToken(token);
      return payload ? { uid: payload.uid, username: payload.username } : null;
    },
    areFriends,
  });

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  server.on('upgrade', (req, socket, head) => {
    if (req.url && req.url.startsWith('/ws')) {
      multiplayer.handleUpgrade(req, socket, head);
    } else if (req.url && req.url.startsWith('/__vite_hmr')) {
      // Handled by Vite dev WebSocket listener attached to the same HTTP server
      return;
    } else {
      socket.destroy();
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  registerSpotifyRoutes(app, SESSION_SECRET, PORT);
  registerYtMusicRoutes(app);

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: multiplayer.listOpenRooms() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
    if (!code) {
      res.status(400).json({ error: 'Invalid room code' });
      return;
    }
    const room = multiplayer.getRoomSummary(code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json({ room });
  });

  app.get('/api/leaderboard', (_req: Request, res: Response) => {
    const store = loadStore();
    const signedInUsers = Object.values(store.users).filter(
      (u) => u && typeof u.username === 'string' && u.username.length > 0 && u.progress?.stats
    );

    signedInUsers.sort((a, b) => {
      const scoreDiff = (b.progress.stats.bestScore || 0) - (a.progress.stats.bestScore || 0);
      if (scoreDiff !== 0) return scoreDiff;
      const winDiff = (b.progress.stats.victories || 0) - (a.progress.stats.victories || 0);
      if (winDiff !== 0) return winDiff;
      const killDiff =
        (b.progress.stats.totalEnemiesDefeated || 0) - (a.progress.stats.totalEnemiesDefeated || 0);
      if (killDiff !== 0) return killDiff;
      return a.updatedAt.localeCompare(b.updatedAt);
    });

    const entries: GlobalLeaderboardEntry[] = signedInUsers.slice(0, 50).map((u, idx) => ({
      rank: idx + 1,
      username: u.username,
      equippedSkin: u.progress.equippedSkin || 'solar_default',
      bestScore: Math.max(0, Math.floor(u.progress.stats.bestScore || 0)),
      highestWave: Math.max(1, Math.floor(u.progress.stats.highestWave || 1)),
      victories: Math.max(0, Math.floor(u.progress.stats.victories || 0)),
      totalEnemiesDefeated: Math.max(0, Math.floor(u.progress.stats.totalEnemiesDefeated || 0)),
      updatedAt: u.updatedAt,
    }));

    res.json({ entries });
  });

  app.get('/api/auth/username-available', (req: Request, res: Response) => {
    const rawUsername = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    if (!USERNAME_RE.test(rawUsername)) {
      res.json({ available: false, valid: false });
      return;
    }
    const probeKey = `${req.ip || 'local'}:probe`;
    const now = Date.now();
    const probeEntry = authFailures.get(probeKey);
    if (probeEntry && now <= probeEntry.resetAt && probeEntry.count >= 60) {
      res.status(429).json({ error: 'Too many username checks. Please wait a moment.' });
      return;
    }
    if (!probeEntry || now > probeEntry.resetAt) {
      authFailures.set(probeKey, { count: 1, resetAt: now + 60 * 1000 });
    } else {
      probeEntry.count += 1;
    }

    const store = loadStore();
    const key = rawUsername.toLowerCase();
    const existing = Object.values(store.users).find((u) => u.usernameKey === key);
    res.json({ available: !existing, valid: true });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const creds = validateCredentials(req.body);
    if ('error' in creds) {
      res.status(400).json({ error: creds.error });
      return;
    }

    const rateKey = `${req.ip || 'local'}:signup`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }

    const store = loadStore();
    const key = creds.username.toLowerCase();
    const existing = Object.values(store.users).find((u) => u.usernameKey === key);
    if (existing) {
      recordAuthFailure(rateKey);
      res.status(409).json({
        code: 'USERNAME_TAKEN',
        error: 'That username is already taken by another pilot. Please choose a different username to sign up.',
      });
      return;
    }

    const now = new Date().toISOString();
    const salt = crypto.randomBytes(16).toString('hex');
    const id = crypto.randomUUID();
    const initialBody = req.body as { progress?: unknown };
    const initialProgress = initialBody.progress ? sanitizeProgress(initialBody.progress) : createEmptyProgress();

    const user: StoredUser = {
      id,
      username: creds.username,
      usernameKey: key,
      salt,
      passcodeHash: hashPasscode(creds.passcode, salt),
      progress: initialProgress,
      createdAt: now,
      updatedAt: now,
    };

    store.users[id] = user;
    await saveStore(store);

    const token = signToken({ uid: id, username: user.username, exp: Date.now() + TOKEN_TTL_MS });
    setPilotSessionCookie(res, token);
    res.status(201).json({
      token,
      user: { id: user.id, username: user.username },
      progress: user.progress,
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const creds = validateCredentials(req.body);
    if ('error' in creds) {
      res.status(400).json({ error: creds.error });
      return;
    }

    const rateKey = `${req.ip || 'local'}:${creds.username.toLowerCase()}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Too many failed passcode attempts. Try again shortly.' });
      return;
    }

    const store = loadStore();
    const key = creds.username.toLowerCase();
    const user = Object.values(store.users).find((u) => u.usernameKey === key);
    if (!user || !verifyPasscode(creds.passcode, user.salt, user.passcodeHash)) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: 'Invalid username or passcode.' });
      return;
    }

    clearAuthFailure(rateKey);

    const body = req.body as { progress?: unknown };
    if (body.progress) {
      const localProgress = sanitizeProgress(body.progress);
      user.progress = mergePlayerProgress(user.progress, localProgress);
      user.updatedAt = new Date().toISOString();
      await saveStore(store);
    }

    const token = signToken({ uid: user.id, username: user.username, exp: Date.now() + TOKEN_TTL_MS });
    setPilotSessionCookie(res, token);
    res.json({
      token,
      user: { id: user.id, username: user.username },
      progress: user.progress,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!checkRequestOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    clearPilotSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req: Request, res: Response) => {
    const resolved = resolvePilotAuth(req);
    if (!resolved.user) {
      if (resolved.hadInvalidCookie) {
        clearPilotSessionCookie(res);
      }
      res.json({
        authenticated: false,
        token: null,
        user: null,
        progress: null,
      });
      return;
    }
    const user = resolved.user;
    const freshToken = signToken({ uid: user.id, username: user.username, exp: Date.now() + TOKEN_TTL_MS });
    setPilotSessionCookie(res, freshToken);
    res.json({
      authenticated: true,
      token: freshToken,
      user: { id: user.id, username: user.username },
      progress: user.progress,
    });
  });

  app.get('/api/progress', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    res.json({ progress: user.progress });
  });

  app.put('/api/progress', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const body = req.body as { progress?: unknown };
    if (!body || !body.progress) {
      res.status(400).json({ error: 'Missing progress payload' });
      return;
    }
    const incoming = sanitizeProgress(body.progress);
    const merged = mergePlayerProgress(user.progress, incoming);
    user.progress = merged;
    user.updatedAt = new Date().toISOString();

    const store = loadStore();
    store.users[user.id] = user;
    await saveStore(store);

    res.json({ progress: merged });
  });

  const findUserByUsername = (store: ProfileStore, username: string): StoredUser | undefined => {
    const key = username.trim().toLowerCase();
    return Object.values(store.users).find((u) => u.usernameKey === key);
  };

  const buildFriendsSnapshot = (store: ProfileStore, user: StoredUser): FriendsSnapshot => {
    const byKey = new Map<string, StoredUser>();
    for (const u of Object.values(store.users)) {
      byKey.set(u.usernameKey, u);
    }
    const friends = (user.friends || [])
      .map((k) => byKey.get(k))
      .filter((u): u is StoredUser => Boolean(u))
      .map((f) => {
        const presence = multiplayer.getPilotPresence(f.username);
        return {
          username: f.username,
          equippedSkin: f.progress?.equippedSkin || 'solar_default',
          bestScore: Math.max(0, Math.floor(f.progress?.stats?.bestScore || 0)),
          online: presence.online,
          inRoomCode: presence.inRoomCode,
        };
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));

    const incomingRequests = (user.friendRequestsIn || [])
      .map((k) => byKey.get(k)?.username)
      .filter((n): n is string => Boolean(n));
    const outgoingRequests = (user.friendRequestsOut || [])
      .map((k) => byKey.get(k)?.username)
      .filter((n): n is string => Boolean(n));

    return { friends, incomingRequests, outgoingRequests };
  };

  app.get('/api/friends', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const me = store.users[req.authUser!.id];
    if (!me) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    res.json(buildFriendsSnapshot(store, me));
  });

  app.post('/api/friends/request', requireAuth, async (req: AuthedRequest, res: Response) => {
    const targetRaw =
      req.body && typeof (req.body as { username?: unknown }).username === 'string'
        ? (req.body as { username: string }).username.trim()
        : '';
    if (!USERNAME_RE.test(targetRaw)) {
      res.status(400).json({ error: 'Enter a valid 3–24 character pilot username.' });
      return;
    }

    const store = loadStore();
    const me = store.users[req.authUser!.id];
    const target = findUserByUsername(store, targetRaw);
    if (!me) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    if (!target) {
      res.status(404).json({ error: `No registered pilot found named "${targetRaw}".` });
      return;
    }
    if (target.id === me.id) {
      res.status(400).json({ error: 'You cannot add yourself as a friend.' });
      return;
    }

    me.friends = me.friends || [];
    me.friendRequestsIn = me.friendRequestsIn || [];
    me.friendRequestsOut = me.friendRequestsOut || [];
    target.friends = target.friends || [];
    target.friendRequestsIn = target.friendRequestsIn || [];
    target.friendRequestsOut = target.friendRequestsOut || [];

    if (me.friends.includes(target.usernameKey)) {
      res.json(buildFriendsSnapshot(store, me));
      return;
    }

    // Mutual friend request auto-accepts immediately
    if (me.friendRequestsIn.includes(target.usernameKey)) {
      me.friendRequestsIn = me.friendRequestsIn.filter((k) => k !== target.usernameKey);
      target.friendRequestsOut = target.friendRequestsOut.filter((k) => k !== me.usernameKey);
      if (!me.friends.includes(target.usernameKey)) me.friends.push(target.usernameKey);
      if (!target.friends.includes(me.usernameKey)) target.friends.push(me.usernameKey);
    } else {
      if (me.friends.length + me.friendRequestsOut.length >= 60) {
        res.status(400).json({ error: 'Friends list limit reached.' });
        return;
      }
      if (!me.friendRequestsOut.includes(target.usernameKey)) {
        me.friendRequestsOut.push(target.usernameKey);
      }
      if (!target.friendRequestsIn.includes(me.usernameKey)) {
        target.friendRequestsIn.push(me.usernameKey);
      }
    }

    await saveStore(store);
    res.json(buildFriendsSnapshot(store, me));
  });

  app.post('/api/friends/accept', requireAuth, async (req: AuthedRequest, res: Response) => {
    const targetRaw =
      req.body && typeof (req.body as { username?: unknown }).username === 'string'
        ? (req.body as { username: string }).username.trim()
        : '';
    if (!USERNAME_RE.test(targetRaw)) {
      res.status(400).json({ error: 'Invalid pilot username.' });
      return;
    }

    const store = loadStore();
    const me = store.users[req.authUser!.id];
    const target = findUserByUsername(store, targetRaw);
    if (!me || !target) {
      res.status(404).json({ error: 'Pilot not found.' });
      return;
    }

    me.friends = me.friends || [];
    me.friendRequestsIn = (me.friendRequestsIn || []).filter((k) => k !== target.usernameKey);
    me.friendRequestsOut = (me.friendRequestsOut || []).filter((k) => k !== target.usernameKey);
    target.friends = target.friends || [];
    target.friendRequestsIn = (target.friendRequestsIn || []).filter((k) => k !== me.usernameKey);
    target.friendRequestsOut = (target.friendRequestsOut || []).filter((k) => k !== me.usernameKey);

    if (!me.friends.includes(target.usernameKey)) me.friends.push(target.usernameKey);
    if (!target.friends.includes(me.usernameKey)) target.friends.push(me.usernameKey);

    await saveStore(store);
    res.json(buildFriendsSnapshot(store, me));
  });

  app.post('/api/friends/remove', requireAuth, async (req: AuthedRequest, res: Response) => {
    const targetRaw =
      req.body && typeof (req.body as { username?: unknown }).username === 'string'
        ? (req.body as { username: string }).username.trim()
        : '';
    const targetKey = targetRaw.toLowerCase();
    const store = loadStore();
    const me = store.users[req.authUser!.id];
    if (!me) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }

    me.friends = (me.friends || []).filter((k) => k !== targetKey);
    me.friendRequestsIn = (me.friendRequestsIn || []).filter((k) => k !== targetKey);
    me.friendRequestsOut = (me.friendRequestsOut || []).filter((k) => k !== targetKey);

    const target = findUserByUsername(store, targetRaw);
    if (target) {
      target.friends = (target.friends || []).filter((k) => k !== me.usernameKey);
      target.friendRequestsIn = (target.friendRequestsIn || []).filter((k) => k !== me.usernameKey);
      target.friendRequestsOut = (target.friendRequestsOut || []).filter((k) => k !== me.usernameKey);
    }

    await saveStore(store);
    res.json(buildFriendsSnapshot(store, me));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server, path: '/__vite_hmr' },
        ws: { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Solar Wing server listening on http://localhost:${PORT}`);
  });
}

startServer();

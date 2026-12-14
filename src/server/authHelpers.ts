import crypto from 'node:crypto';

export const PILOT_SESSION_COOKIE = 'solar_wing_pilot_session';
export const PILOT_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface PilotTokenPayload {
  uid: string;
  username: string;
  exp: number;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function buildPartitionedSessionCookie(
  name: string,
  value: string,
  maxAgeSeconds: number
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${safeMaxAge}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearedPartitionedCookie(name: string): string {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function verifyMutationOriginOrHeader(headers: {
  origin?: string;
  host?: string;
  xForwardedHost?: string;
  xRequestedWith?: string;
}): boolean {
  if (headers.xRequestedWith === 'SolarWing') return true;
  const origin = headers.origin;
  const host = (headers.xForwardedHost || headers.host || '').split(',')[0].trim();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function signPilotToken(payload: PilotTokenPayload, secret: Buffer): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyPilotToken(
  token: string,
  secret: Buffer,
  nowMs: number = Date.now()
): PilotTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (expectedSig.length !== providedSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PilotTokenPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.username !== 'string' ||
      !parsed.username ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (nowMs > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

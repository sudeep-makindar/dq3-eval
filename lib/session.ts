import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'dq3_eval';
const MAX_AGE = 60 * 60 * 18; // one event day

export type Session = { name: string; panel: string; iat: number };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not set');
  return s || 'dev-only-secret';
}

const sign = (data: string) => crypto.createHmac('sha256', secret()).update(data).digest('base64url');

export function encodeSession(s: Session) {
  const data = Buffer.from(JSON.stringify(s)).toString('base64url');
  return `${data}.${sign(data)}`;
}

export function decodeSession(token: string | undefined): Session | null {
  if (!token) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = sign(data);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(data, 'base64url').toString()) as Session;
    return Date.now() / 1000 - s.iat < MAX_AGE ? s : null;
  } catch {
    return null;
  }
}

export async function getSession() {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value);
}

export async function setSession(s: Session) {
  (await cookies()).set(SESSION_COOKIE, encodeSession(s), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Constant-time password check. */
export function passwordMatches(given: string, expected: string) {
  const a = Buffer.from(given.trim());
  const b = Buffer.from(expected.trim());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- admin ----------
export const ADMIN_COOKIE = 'dq3_admin';

export async function isAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  const [data, sig] = token.split('.');
  if (!data || !sig) return false;
  const expected = sign(data);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const iat = Number(Buffer.from(data, 'base64url').toString().replace('admin:', ''));
  return Date.now() / 1000 - iat < MAX_AGE;
}

export async function setAdmin() {
  const data = Buffer.from(`admin:${Math.floor(Date.now() / 1000)}`).toString('base64url');
  (await cookies()).set(ADMIN_COOKIE, `${data}.${sign(data)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  });
}

export async function clearAdmin() {
  (await cookies()).delete(ADMIN_COOKIE);
}

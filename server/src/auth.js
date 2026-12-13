import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { HttpError, ser } from './util.js';
import { col } from './db.js';
import { isExpired } from './session.js';

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET must be set to a random string of at least 32 characters');
  return s;
};
export const checkAuthConfig = () => { secret(); };

// ---- passwords ----
// passwordHash === null means "never changed": the password is still the user's Badge ID (the documented first password).
// Changing or resetting a password sets / clears it. Real passwords are stored as scrypt hashes.
const scrypt = (pw, salt) => new Promise((resolve, reject) => crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? reject(e) : resolve(k))));
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(pw), salt);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(user, pw) {
  const p = String(pw ?? '');
  if (!user.passwordHash) return same(p, user.badgeId);
  const [alg, salt, hash] = String(user.passwordHash).split('$');
  if (alg !== 'scrypt') return false;
  const key = await scrypt(p, Buffer.from(salt, 'hex'));
  return crypto.timingSafeEqual(key, Buffer.from(hash, 'hex'));
}

// ---- tokens ----
export const signToken = (user) => jwt.sign({ sub: user.id, tv: user.tokenVersion || 0 }, secret(), { expiresIn: '30d' });

// Loads the logged-in user for a request, or throws 401
export async function authenticate(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!m) throw new HttpError(401, 'Please log in');
  let claims;
  try { claims = jwt.verify(m[1], secret()); } catch { throw new HttpError(401, 'Your session has expired. Please log in again.'); }
  const user = ser(await col('users').findOne({ _id: claims.sub }));
  if (!user || (user.tokenVersion || 0) !== (claims.tv || 0)) throw new HttpError(401, 'Your session has expired. Please log in again.');
  if (user.active === false) throw new HttpError(401, 'This account is disabled');
  if (isExpired(user)) throw new HttpError(401, 'This temporary login has expired');
  return user;
}

// ---- brute-force guard: 8 wrong passwords per login id + IP per 15 minutes ----
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX = 8;
export const loginGuard = {
  check(key) {
    const f = fails.get(key);
    if (f && f.reset > Date.now() && f.n >= MAX) throw new HttpError(429, 'Too many attempts. Wait a few minutes and try again.');
  },
  fail(key) {
    const f = fails.get(key);
    if (!f || f.reset <= Date.now()) fails.set(key, { n: 1, reset: Date.now() + WINDOW });
    else f.n += 1;
    if (fails.size > 5000) for (const [k, v] of fails) if (v.reset <= Date.now()) fails.delete(k);
  },
  ok(key) { fails.delete(key); },
};

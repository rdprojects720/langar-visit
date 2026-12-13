import { col, newId } from './db.js';
import { HttpError, isEmail, normBadge, now, required, str } from './util.js';
import { MODULES } from './session.js';

export function cleanProfile(body) {
  const badgeId = required(body.badgeId, 'Badge ID');
  const name = required(body.name, 'Name');
  const email = str(body.email);
  const phone = str(body.phone);
  if (!email && !phone) throw new HttpError(400, 'Email or contact number is required');
  if (email && !isEmail(email)) throw new HttpError(400, 'Email is not valid');
  if (phone && !/^[0-9+\-\s]{8,15}$/.test(phone)) throw new HttpError(400, 'Contact number is not valid');
  return { badgeId, badgeKey: normBadge(badgeId), name, email, emailKey: email.toLowerCase(), phone };
}

export function cleanPermissions(p = {}) {
  const out = {};
  for (const m of MODULES) out[m] = ['none', 'view', 'entry'].includes(p[m]) ? p[m] : 'none';
  return out;
}

// Badge ID and e-mail can both be used to log in, so each must belong to one account only
export async function assertUnique(profile, exceptId, opts) {
  const b = await col('users').findOne({ badgeKey: profile.badgeKey }, { projection: { _id: 1 }, ...opts });
  if (b && b._id !== exceptId) throw new HttpError(409, `Badge ID ${profile.badgeId} is already in use`);
  if (profile.emailKey) {
    const e = await col('users').findOne({ emailKey: profile.emailKey }, { projection: { _id: 1 }, ...opts });
    if (e && e._id !== exceptId) throw new HttpError(409, `Email ${profile.email} is already used by another user. Each user needs a different email (it can be used to log in).`);
  }
}

// First password = Badge ID (passwordHash null), and the user must choose their own at first login.
export async function createUser({ id, profile, role, centerId, permissions, validUntil, createdBy, session }) {
  const opts = session ? { session } : undefined;
  await assertUnique(profile, undefined, opts);
  const doc = {
    _id: id || newId(), ...profile, role, centerId: centerId || null,
    permissions: role === 'sewadar' ? cleanPermissions(permissions) : {},
    validUntil: validUntil || null, active: true, passwordHash: null, tokenVersion: 0, mustChangePassword: true,
    createdAt: now(), createdBy: createdBy || null,
  };
  try {
    await col('users').insertOne(doc, opts);
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, `Badge ID ${profile.badgeId} or its email is already in use`);
    throw e;
  }
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

// Admin / Incharge reset: the password goes back to the Badge ID and every old session is signed out
export const resetPasswordUpdate = () => ({ $set: { passwordHash: null, mustChangePassword: true }, $inc: { tokenVersion: 1 } });

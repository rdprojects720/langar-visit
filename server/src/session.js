import { findOne, getOne } from './db.js';

// Modules a sewadar can be granted. Level: none < view < entry
export const MODULES = ['atta', 'parsada', 'kadhav', 'boiler', 'dispatch', 'dept', 'dashboard', 'reports'];
const RANK = { none: 0, view: 1, entry: 2 };

export function can(user, module, level = 'view') {
  if (!user || user.role === 'admin') return false; // admin manages setup, doesn't run entries
  if (user.role === 'incharge') return true;
  return RANK[(user.permissions && user.permissions[module]) || 'none'] >= RANK[level];
}

export function isExpired(u) {
  if (!u.validUntil) return false;
  return new Date(`${u.validUntil}T23:59:59+05:30`).getTime() < Date.now();
}

export function publicUser(u) {
  if (!u) return null;
  // eslint-disable-next-line no-unused-vars
  const { passwordHash, badgeKey, emailKey, tokenVersion, ...rest } = u;
  return rest;
}

export const centerProgramme = (centerId, opts) => findOne('programmes', { centerId, isCurrent: true }, opts);

// The programme a user works in. Only an Incharge can have a personal override.
export async function effectiveProgramme(user, centerId, opts) {
  const center = await centerProgramme(centerId, opts);
  if (user && user.role === 'incharge' && user.programmeOverrideId) {
    const p = await getOne('programmes', user.programmeOverrideId, opts);
    if (p && p.centerId === centerId) return { programme: p, personal: true, center };
  }
  return { programme: center, personal: false, center };
}

export async function sessionOf(user) {
  let center = null; let programme = null; let personal = false; let cp = null;
  if (user.centerId) {
    const [c, e] = await Promise.all([getOne('centers', user.centerId), effectiveProgramme(user, user.centerId)]);
    center = c; programme = e.programme; personal = e.personal; cp = e.center;
  }
  return { user: publicUser(user), center, programme, personal, centerProgramme: cp };
}

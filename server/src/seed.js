import { col, newId } from './db.js';
import { hashPassword } from './auth.js';
import { now, normBadge } from './util.js';

// Creates the first Admin the first time the server starts (only if no admin exists yet)
export async function seedAdmin() {
  if (await col('users').findOne({ role: 'admin' }, { projection: { _id: 1 } })) return;
  const badgeId = (process.env.ADMIN_BADGE_ID || 'ADMIN001').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim();
  const pw = process.env.ADMIN_PASSWORD || '';
  await col('users').insertOne({
    _id: newId(), badgeId, badgeKey: normBadge(badgeId), name: (process.env.ADMIN_NAME || 'Head Admin').trim(),
    email, emailKey: email.toLowerCase(), phone: '', role: 'admin', centerId: null, permissions: {}, validUntil: null,
    active: true, passwordHash: pw ? await hashPassword(pw) : null, tokenVersion: 0, mustChangePassword: true, createdAt: now(), createdBy: null,
  });
  console.log(`First admin created: Badge ID "${badgeId}" (${pw ? 'password from ADMIN_PASSWORD' : 'password = Badge ID'}). You must change it at first login.`);
}

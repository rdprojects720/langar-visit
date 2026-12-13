import { col, getOne, list } from '../db.js';
import { HttpError, now, str } from '../util.js';
import { MODULES, publicUser } from '../session.js';
import { assertUnique, cleanPermissions, cleanProfile, createUser, resetPasswordUpdate } from '../users.js';

function cleanValidity(b) {
  if (b.type === 'temporary') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str(b.validUntil))) throw new HttpError(400, 'Pick the date this login is valid till');
    return b.validUntil;
  }
  return null; // permanent
}

const guard = (fn) => async (req) => {
  if (req.user.role !== 'incharge') throw new HttpError(403, 'Not allowed');
  if (!req.centerId) throw new HttpError(400, 'No center selected');
  return fn(req);
};
const mine = async (req) => {
  const u = await getOne('users', req.params.id);
  if (!u || u.centerId !== req.centerId || u.role !== 'sewadar') throw new HttpError(404, 'Sewadar not found');
  return u;
};

export const routes = [
  // Excel import: columns Badge ID, Name, Email, Contact no, Valid till (blank = permanent) and one column per section
  ['POST', '/sewadars/import', guard(async ({ body, centerId, user }) => {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (!rows.length) throw new HttpError(400, 'The file has no rows to import');
    if (rows.length > 200) throw new HttpError(400, 'Import up to 200 sewadars at a time');
    const level = (v) => {
      const x = str(v).toLowerCase();
      if (['entry', 'edit', 'yes', 'y', 'e'].includes(x)) return 'entry';
      if (['view', 'read', 'v'].includes(x)) return 'view';
      return 'none';
    };
    const errors = []; let created = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        const profile = cleanProfile(row);
        const validUntil = str(row.validUntil) || null;
        if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) throw new HttpError(400, 'Valid till must be a date');
        const permissions = Object.fromEntries(MODULES.map((m) => [m, level(row[m])]));
        await createUser({ profile, role: 'sewadar', centerId, permissions, validUntil, createdBy: user.id });
        created += 1;
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        errors.push({ row: i + 2, message: e.message, skipped: e.status === 409 });
      }
    }
    return { created, skipped: errors.filter((e) => e.skipped).length, failed: errors.filter((e) => !e.skipped).length, errors };
  })],

  ['GET', '/sewadars', guard(async ({ centerId }) => {
    const l = await list('users', { centerId, role: 'sewadar' });
    return l.map(publicUser).sort((a, b) => a.name.localeCompare(b.name));
  })],

  ['POST', '/sewadars', guard(async ({ body, centerId, user }) => {
    const profile = cleanProfile(body);
    const u = await createUser({ profile, role: 'sewadar', centerId, permissions: body.permissions, validUntil: cleanValidity(body), createdBy: user.id });
    return publicUser(u);
  })],

  ['PUT', '/sewadars/:id', guard(async (req) => {
    const u = await mine(req);
    const { body } = req;
    const patch = { updatedAt: now() };
    if (body.badgeId !== undefined || body.name !== undefined) {
      const p = cleanProfile({ ...u, ...body });
      await assertUnique(p, u.id);
      Object.assign(patch, p);
    }
    if (body.permissions) patch.permissions = cleanPermissions(body.permissions);
    if (body.type) patch.validUntil = cleanValidity(body);
    if (body.active !== undefined) patch.active = !!body.active;
    try {
      await col('users').updateOne({ _id: u.id }, { $set: patch });
    } catch (e) {
      if (e.code === 11000) throw new HttpError(409, 'That Badge ID or email is already in use');
      throw e;
    }
    return { ok: true };
  })],

  // The server can set any password, so no e-mail is needed: back to the Badge ID, change forced at next login
  ['POST', '/sewadars/:id/reset-password', guard(async (req) => {
    const u = await mine(req);
    await col('users').updateOne({ _id: u.id }, resetPasswordUpdate());
    return { ok: true, message: `Password reset. ${u.name} can log in with the Badge ID ${u.badgeId} as the password and will be asked to choose a new one.` };
  })],

  ['DELETE', '/sewadars/:id', guard(async (req) => {
    const u = await mine(req);
    await col('users').deleteOne({ _id: u.id });
    return { ok: true };
  })],
];

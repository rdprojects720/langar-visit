import { col, getOne, list, newId, withTx } from '../db.js';
import { HttpError, cached, now, required, str } from '../util.js';
import { publicUser, effectiveProgramme } from '../session.js';
import { metrics } from '../metrics.js';
import { assertUnique, cleanProfile, createUser, resetPasswordUpdate } from '../users.js';

const adminOnly = (req) => { if (req.user.role !== 'admin') throw new HttpError(403, 'Not allowed'); };
const guard = (fn) => async (req) => { adminOnly(req); return fn(req); };
const dupName = (all, name, exceptId) => all.some((d) => d.id !== exceptId && String(d.name).toLowerCase() === name.toLowerCase());

export const routes = [
  ['GET', '/admin/centers', guard(async () => {
    const [cs, us] = await Promise.all([list('centers'), list('users', { role: 'incharge' })]);
    const incharges = us.map(publicUser);
    return cs.map((c) => ({ ...c, incharge: incharges.find((u) => u.id === c.inchargeId) || null }));
  })],

  ['POST', '/admin/centers', guard(async ({ user, body }) => {
    const name = required(body.name, 'Center name');
    const profile = cleanProfile(body.incharge || {});
    const centerId = newId();
    const inchargeId = newId();
    // the center and its Incharge are saved together or not at all
    return withTx(async (session) => {
      const incharge = await createUser({ id: inchargeId, profile, role: 'incharge', centerId, createdBy: user.id, session });
      await col('centers').insertOne({ _id: centerId, name, address: str(body.address), active: true, inchargeId, createdAt: now() }, { session });
      return { id: centerId, name, incharge: publicUser(incharge) };
    });
  })],

  ['PUT', '/admin/centers/:id', guard(async ({ params, body }) => {
    const c = await getOne('centers', params.id);
    if (!c) throw new HttpError(404, 'Center not found');
    const patch = { updatedAt: now() };
    if (body.name !== undefined) patch.name = required(body.name, 'Center name');
    if (body.address !== undefined) patch.address = str(body.address);
    if (body.active !== undefined) patch.active = !!body.active;
    const userPatch = {};
    if (body.active !== undefined) userPatch.active = !!body.active;
    if (body.incharge) {
      const profile = cleanProfile(body.incharge);
      await assertUnique(profile, c.inchargeId);
      Object.assign(userPatch, profile);
    }
    await withTx(async (session) => {
      await col('centers').updateOne({ _id: c.id }, { $set: patch }, { session });
      if (Object.keys(userPatch).length) await col('users').updateOne({ _id: c.inchargeId }, { $set: userPatch }, { session });
    });
    return { ok: true };
  })],

  ['POST', '/admin/centers/:id/reset-incharge-password', guard(async ({ params }) => {
    const c = await getOne('centers', params.id);
    if (!c) throw new HttpError(404, 'Center not found');
    const u = await getOne('users', c.inchargeId);
    if (!u) throw new HttpError(404, 'Incharge not found');
    await col('users').updateOne({ _id: u.id }, resetPasswordUpdate());
    return { ok: true, message: `Password reset. ${u.name} can log in with the Badge ID ${u.badgeId} as the password and will be asked to choose a new one.` };
  })],

  // ---- Departments (other than Langar) ----
  ['POST', '/admin/departments', guard(async ({ body }) => {
    const name = required(body.name, 'Department name');
    if (name.toLowerCase() === 'langar') throw new HttpError(400, 'Langar is the default department');
    if (dupName(await list('departments'), name)) throw new HttpError(409, 'Department already exists');
    const _id = newId();
    await col('departments').insertOne({ _id, name, active: true, createdAt: now() });
    return { id: _id, name, active: true };
  })],

  ['POST', '/admin/departments/import', guard(async ({ body }) => {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (!rows.length) throw new HttpError(400, 'The file has no rows to import');
    if (rows.length > 500) throw new HttpError(400, 'Import up to 500 rows at a time');
    const seen = new Set((await list('departments')).map((d) => d.name.toLowerCase()));
    const errors = []; const fresh = [];
    rows.forEach((row, i) => {
      const name = str(row.name);
      if (!name) { errors.push({ row: i + 2, message: 'Department name is empty' }); return; }
      if (name.toLowerCase() === 'langar') { errors.push({ row: i + 2, message: 'Langar is the default department', skipped: true }); return; }
      if (seen.has(name.toLowerCase())) { errors.push({ row: i + 2, message: `${name} already exists`, skipped: true }); return; }
      seen.add(name.toLowerCase()); fresh.push(name);
    });
    if (fresh.length) await col('departments').insertMany(fresh.map((name) => ({ _id: newId(), name, active: true, createdAt: now() })));
    return { created: fresh.length, skipped: errors.filter((e) => e.skipped).length, failed: errors.filter((e) => !e.skipped).length, errors };
  })],

  ['PUT', '/admin/departments/:id', guard(async ({ params, body }) => {
    const patch = {};
    if (body.name !== undefined) {
      patch.name = required(body.name, 'Department name');
      if (dupName(await list('departments'), patch.name, params.id)) throw new HttpError(409, 'Department already exists');
    }
    if (body.active !== undefined) patch.active = !!body.active;
    const r = await col('departments').updateOne({ _id: params.id }, { $set: patch });
    if (!r.matchedCount) throw new HttpError(404, 'Department not found');
    return { ok: true };
  })],

  ['DELETE', '/admin/departments/:id', guard(async ({ params }) => {
    await col('departments').deleteOne({ _id: params.id });
    return { ok: true };
  })],

  // ---- Cross-center overview for the Admin home ----
  ['GET', '/admin/overview', guard(() => cached('admin:overview', 60000, async () => {
    const cs = await list('centers');
    return Promise.all(cs.map(async (c) => {
      const programme = (await effectiveProgramme(null, c.id)).programme;
      let m = null;
      if (programme) {
        const es = await col('entries').find({ centerId: c.id, programmeId: programme.id, voided: { $ne: true } }, { projection: { type: 1, data: 1, mealType: 1 } }).toArray();
        m = metrics(es);
      }
      return { id: c.id, name: c.name, active: c.active, programme: programme && programme.name, totals: m && m.totals };
    }));
  }))],

  // Departments are readable by everyone logged in (Admin manages them)
  ['GET', '/departments', async ({ user }) => {
    const l = (await list('departments')).sort((a, b) => a.name.localeCompare(b.name));
    return user.role === 'admin' ? l : l.filter((d) => d.active !== false);
  }],
];

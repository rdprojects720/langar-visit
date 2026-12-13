import { col, getOne, list, newId, withTx } from '../db.js';
import { HttpError, isIsoDate, natural, now, posInt, posNum, required, str } from '../util.js';
import { effectiveProgramme } from '../session.js';

// dal rehri are counted in whole or half rehri only (2, 2.5, 3 ...)
const halfRehri = (v) => { const n = Number(v); if (!(n > 0) || (n * 2) % 1 !== 0) throw new HttpError(400, 'Maximum Dal Rehri must be a whole or half number (e.g. 2 or 2.5)'); return n; };
const blank = (v) => v === '' || v == null || Number(v) === 0;

const RESOURCES = {
  kadhavs: { col: 'kadhavs', unique: 'kadhavNo', clean: (b) => ({ kadhavNo: required(b.kadhavNo, 'Kadhav No'), capacityKg: posNum(b.capacityKg, 'Capacity (Kg)') }) },
  plots: {
    col: 'plots', unique: 'plotNo',
    clean: (b) => ({
      plotNo: required(b.plotNo, 'Plot No'), capacity: posInt(b.capacity, 'Sangat capacity'),
      maxParsada: blank(b.maxParsada) ? null : posInt(b.maxParsada, 'Maximum Parsada'),
      maxDalRehri: blank(b.maxDalRehri) ? null : halfRehri(b.maxDalRehri),
    }),
  },
  boilers: { col: 'boilers', unique: 'boilerNo', clean: (b) => ({ boilerNo: required(b.boilerNo, 'Boiler No'), capacityKg: posNum(b.capacityKg, 'Capacity (Kg)') }) },
  programmes: {
    col: 'programmes', unique: 'name',
    clean: (b) => {
      const startDate = str(b.startDate); const endDate = str(b.endDate);
      if (!isIsoDate(startDate) || !isIsoDate(endDate)) throw new HttpError(400, 'Pick the start date and end date of the programme');
      if (endDate < startDate) throw new HttpError(400, 'End date must be on or after the start date');
      return { name: required(b.name, 'Programme name'), startDate, endDate };
    },
  },
};
const BULK = ['parsadaBox', 'parsadaTrolley', 'riceTrolley', 'boiler'];

const needCenter = (req) => { if (!req.centerId) throw new HttpError(400, 'No center selected'); };
const incharge = (req) => { if (req.user.role !== 'incharge') throw new HttpError(403, 'Not allowed'); };
const cfgOf = (name) => { const c = Object.hasOwn(RESOURCES, name) && RESOURCES[name]; if (!c) throw new HttpError(404, 'Unknown resource'); return c; };
const wrapC = (fn, { write } = {}) => async (req) => { needCenter(req); if (write) incharge(req); return fn(req); };
const dupKey = (e, what) => { if (e.code === 11000) throw new HttpError(409, `${what} already exists`); throw e; };

// ---------- clear a programme's entries (master data is never touched) ----------
const CLEAR_TYPES = {
  atta: ['atta_receive', 'atta_to_ghan', 'ghan_made'],
  parsada: ['box_packed'],
  kadhav: ['kadhav_cook', 'kadhav_transfer'],
  boiler: ['boiler_cook', 'rice_transfer'],
  dispatch: ['dispatch', 'plot_transfer', 'container_close', 'container_return'],
  dept: ['dept_transfer'],
};
const CLEAR_KINDS = { parsada: ['parsada_box', 'parsada_trolley'], kadhav: ['dal_rehri', 'sabji_container'], boiler: ['rice_trolley'] };
const PRODUCERS = ['parsada', 'kadhav', 'boiler'];

async function clearScan(centerId, programmeId, modules) {
  let mods = modules.includes('all') ? Object.keys(CLEAR_TYPES) : modules.filter((m) => CLEAR_TYPES[m]);
  if (!mods.length) throw new HttpError(400, 'Select what to clear');
  // containers made by Parsada / Kadhav / Boiler go with them, so dispatch records for them must go too
  if (mods.some((m) => PRODUCERS.includes(m)) && !mods.includes('dispatch')) mods = [...mods, 'dispatch'];
  const f = { centerId, programmeId };
  const [es, cs, bs] = await Promise.all([list('entries', f, { projection: { type: 1, 'data.label': 1 } }), list('containers', f), list('cookBatches', f)]);
  const typeMod = {};
  Object.entries(CLEAR_TYPES).forEach(([m, ts]) => ts.forEach((t) => { typeMod[t] = m; }));
  const entries = es.filter((x) => {
    const m = typeMod[x.type] || (x.type === 'cook_done' || x.type === 'batch_close' ? (String(x.data?.label || '').startsWith('Boiler') ? 'boiler' : 'kadhav') : null);
    return m && mods.includes(m);
  });
  const kinds = mods.flatMap((m) => CLEAR_KINDS[m] || []);
  const delContainers = cs.filter((c) => kinds.includes(c.kind));
  const resetContainers = mods.includes('dispatch') ? cs.filter((c) => !kinds.includes(c.kind) && c.status !== 'ready') : [];
  const delBatches = bs.filter((b) => mods.includes(b.source));
  return { mods, kinds, entries, delContainers, resetContainers, delBatches };
}

// Boilers are set up as "how many" + "Kg each": Boiler 1..N are created/updated to match
async function syncBoilers(centerId, count, capacityKg) {
  const have = await list('boilers', { centerId });
  const byNo = new Map(have.map((b) => [String(b.boilerNo), b]));
  const extra = have.filter((b) => !(/^\d+$/.test(String(b.boilerNo)) && Number(b.boilerNo) >= 1 && Number(b.boilerNo) <= count));
  if (extra.length) {
    const busy = await col('cookBatches').distinct('sourceId', { centerId, sourceId: { $in: extra.map((b) => b.id) }, status: { $in: ['cooking', 'done'] } });
    if (busy.length) throw new HttpError(400, `Boiler ${extra.filter((b) => busy.includes(b.id)).map((b) => b.boilerNo).join(', ')} is still in use, so the number cannot go below it yet`);
  }
  const ops = [];
  for (let n = 1; n <= count; n++) {
    const cur = byNo.get(String(n));
    if (cur) { if (cur.capacityKg !== capacityKg) ops.push({ updateOne: { filter: { _id: cur.id }, update: { $set: { capacityKg } } } }); }
    else ops.push({ insertOne: { document: { _id: newId(), centerId, boilerNo: String(n), capacityKg, createdAt: now() } } });
  }
  extra.forEach((x) => ops.push({ deleteOne: { filter: { _id: x.id } } }));
  if (ops.length) await col('boilers').bulkWrite(ops);
}

export const routes = [
  ['GET', '/master/bulk', wrapC(async ({ centerId }) => {
    const docs = await list('bulkAssets', { centerId });
    const out = {};
    for (const t of BULK) {
      const d = docs.find((x) => x.type === t);
      out[t] = d ? { count: d.count, capacity: d.capacity } : { count: 0, capacity: t === 'parsadaBox' ? 600 : 0 };
    }
    // boilers set up one by one earlier: show them as a count + capacity until saved here
    if (!docs.some((x) => x.type === 'boiler')) {
      const old = await list('boilers', { centerId });
      if (old.length) out.boiler = { count: old.length, capacity: Math.max(...old.map((b) => Number(b.capacityKg) || 0)) };
    }
    return out;
  })],

  ['PUT', '/master/bulk/:type', wrapC(async ({ params, body, centerId }) => {
    if (!BULK.includes(params.type)) throw new HttpError(404, 'Unknown asset type');
    const count = Number(body.count);
    if (!Number.isInteger(count) || count < 0) throw new HttpError(400, 'Number available must be 0 or more');
    const isKg = params.type === 'riceTrolley' || params.type === 'boiler';
    const capacity = params.type === 'boiler' ? posNum(body.capacity, 'Capacity of one boiler (Kg)') : isKg ? posNum(body.capacity, 'Capacity of one trolley (Kg)') : posInt(body.capacity, 'Capacity (number of parsada)');
    if (params.type === 'boiler') await syncBoilers(centerId, count, capacity);
    await col('bulkAssets').replaceOne({ _id: `${centerId}_${params.type}` }, { centerId, type: params.type, count, capacity, updatedAt: now() }, { upsert: true });
    return { count, capacity };
  }, { write: true })],

  ['GET', '/master/current-programme', wrapC(async ({ user, centerId }) => {
    const e = await effectiveProgramme(user, centerId);
    return { programme: e.programme, personal: e.personal, centerProgramme: e.center };
  })],

  // how much would be cleared (shown before the Incharge confirms)
  ['GET', '/master/programmes/:id/clear-preview', wrapC(async ({ params, query: q, centerId }) => {
    const r = await clearScan(centerId, params.id, String(q.modules || 'all').split(','));
    return { modules: r.mods, entries: r.entries.length, containers: r.delContainers.length, batches: r.delBatches.length, reset: r.resetContainers.length };
  }, { write: true })],

  ['POST', '/master/programmes/:id/clear', wrapC(async ({ params, body, centerId }) => {
    const p = await getOne('programmes', params.id);
    if (!p || p.centerId !== centerId) throw new HttpError(404, 'Programme not found');
    const r = await clearScan(centerId, params.id, Array.isArray(body.modules) ? body.modules : ['all']);
    const ids = (l) => l.map((d) => d.id);
    await withTx(async (session) => {
      if (r.resetContainers.length) {
        await col('containers').updateMany({ _id: { $in: ids(r.resetContainers) } }, { $set: { status: 'ready', plotId: null, plotNo: null, mealType: null, dispatchDate: null, dispatchedAt: null, returnedAt: null, closedAt: null, history: [] } }, { session });
      }
      if (r.entries.length) await col('entries').deleteMany({ _id: { $in: ids(r.entries) } }, { session });
      if (r.delContainers.length) await col('containers').deleteMany({ _id: { $in: ids(r.delContainers) } }, { session });
      if (r.delBatches.length) {
        await col('cookBatches').deleteMany({ _id: { $in: ids(r.delBatches) } }, { session });
        await col('locks').deleteMany({ centerId, batchId: { $in: ids(r.delBatches) } }, { session });
      }
      // numbering (#1, #2 ...) starts again for the kinds that were cleared
      if (r.kinds.length) await col('counters').deleteMany({ _id: { $in: r.kinds.map((k) => `${centerId}:${params.id}:${k}`) } }, { session });
    });
    return { ok: true, entries: r.entries.length, modules: r.mods };
  }, { write: true })],

  // Incharge: change the programme FOR EVERYONE (also clears own personal override)
  ['POST', '/master/programmes/:id/current', wrapC(async ({ params, user, centerId }) => {
    const p = await getOne('programmes', params.id);
    if (!p || p.centerId !== centerId) throw new HttpError(404, 'Programme not found');
    await withTx(async (session) => {
      await col('programmes').updateMany({ centerId, _id: { $ne: p.id } }, { $set: { isCurrent: false } }, { session });
      await col('programmes').updateOne({ _id: p.id }, { $set: { isCurrent: true } }, { session });
      await col('users').updateOne({ _id: user.id }, { $set: { programmeOverrideId: null } }, { session });
    });
    return { ok: true, scope: 'center' };
  }, { write: true })],

  // Incharge: change the programme FOR MYSELF ONLY (null = back to the center programme)
  ['POST', '/master/my-programme', wrapC(async ({ body, user, centerId }) => {
    const id = body.programmeId || null;
    if (id) {
      const p = await getOne('programmes', String(id));
      if (!p || p.centerId !== centerId) throw new HttpError(404, 'Programme not found');
    }
    await col('users').updateOne({ _id: user.id }, { $set: { programmeOverrideId: id ? String(id) : null } });
    return { ok: true, scope: 'me' };
  }, { write: true })],

  ['POST', '/master/:resource/import', wrapC(async ({ params, body, centerId }) => {
    const cfg = cfgOf(params.resource);
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (!rows.length) throw new HttpError(400, 'The file has no rows to import');
    if (rows.length > 500) throw new HttpError(400, 'Import up to 500 rows at a time');
    const seen = new Set((await list(cfg.col, { centerId })).map((d) => String(d[cfg.unique]).toLowerCase()));
    const errors = []; const fresh = [];
    rows.forEach((row, i) => {
      try {
        const data = cfg.clean(row);
        const key = String(data[cfg.unique]).toLowerCase();
        if (seen.has(key)) { errors.push({ row: i + 2, message: `${data[cfg.unique]} already exists`, skipped: true }); return; }
        seen.add(key); fresh.push(data);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        errors.push({ row: i + 2, message: e.message });
      }
    });
    if (fresh.length) {
      await col(cfg.col).insertMany(fresh.map((data) => ({ _id: newId(), ...data, centerId, createdAt: now(), ...(cfg.col === 'programmes' ? { isCurrent: false } : {}) })));
    }
    return { created: fresh.length, skipped: errors.filter((e) => e.skipped).length, failed: errors.filter((e) => !e.skipped).length, errors };
  }, { write: true })],

  ['GET', '/master/:resource', wrapC(async ({ params, centerId }) => {
    const cfg = cfgOf(params.resource);
    const l = await list(cfg.col, { centerId });
    l.sort(cfg.col === 'programmes' ? (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') : (a, b) => natural(a, b, cfg.unique));
    return l;
  })],

  ['POST', '/master/:resource', wrapC(async ({ params, body, centerId }) => {
    const cfg = cfgOf(params.resource);
    const data = cfg.clean(body);
    if (await col(cfg.col).findOne({ centerId, [cfg.unique]: data[cfg.unique] }, { projection: { _id: 1 } })) throw new HttpError(409, `${data[cfg.unique]} already exists`);
    const d = { _id: newId(), ...data, centerId, createdAt: now(), ...(cfg.col === 'programmes' ? { isCurrent: false } : {}) };
    try { await col(cfg.col).insertOne(d); } catch (e) { dupKey(e, data[cfg.unique]); }
    const { _id, ...rest } = d;
    return { id: _id, ...rest };
  }, { write: true })],

  ['PUT', '/master/:resource/:id', wrapC(async ({ params, body, centerId }) => {
    const cfg = cfgOf(params.resource);
    const cur = await getOne(cfg.col, params.id);
    if (!cur || cur.centerId !== centerId) throw new HttpError(404, 'Not found');
    const data = cfg.clean({ ...cur, ...body });
    const dup = await col(cfg.col).findOne({ centerId, [cfg.unique]: data[cfg.unique], _id: { $ne: params.id } }, { projection: { _id: 1 } });
    if (dup) throw new HttpError(409, `${data[cfg.unique]} already exists`);
    try { await col(cfg.col).updateOne({ _id: params.id }, { $set: { ...data, updatedAt: now() } }); } catch (e) { dupKey(e, data[cfg.unique]); }
    return { ...cur, ...data };
  }, { write: true })],

  ['DELETE', '/master/:resource/:id', wrapC(async ({ params, user, centerId }) => {
    const cfg = cfgOf(params.resource);
    const cur = await getOne(cfg.col, params.id);
    if (!cur || cur.centerId !== centerId) throw new HttpError(404, 'Not found');
    if (cfg.col === 'programmes') {
      if (cur.isCurrent) throw new HttpError(400, 'Cannot delete the current programme');
      if (user.programmeOverrideId === params.id) throw new HttpError(400, 'You are currently working in this programme. Switch first.');
      if (await col('entries').findOne({ centerId, programmeId: params.id }, { projection: { _id: 1 } })) throw new HttpError(400, 'This programme already has entries and cannot be deleted');
    }
    await col(cfg.col).deleteOne({ _id: params.id });
    return { ok: true };
  }, { write: true })],
];

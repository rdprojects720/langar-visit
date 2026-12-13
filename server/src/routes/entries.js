// Entry creation + undo. Every create/undo runs inside one MongoDB transaction, so stock, containers and the
// entry itself are saved together or not at all, and two people tapping at once cannot corrupt each other's work.
import { col, getOne, list, newId, withTx } from '../db.js';
import { HttpError, MEALS, isIsoDate, now, posInt, posNum, r2, ser, serAll, str, todayIST } from '../util.js';
import { can, effectiveProgramme } from '../session.js';

const KIND_LABEL = { parsada_box: 'Parsada Box', parsada_trolley: 'Parsada Trolley', dal_rehri: 'Dal Rehri', sabji_container: 'Sabji Container', rice_trolley: 'Rice Trolley' };
// Which module controls each entry type (null = decided inside the handler)
export const TYPE_MODULE = {
  atta_receive: 'atta', atta_to_ghan: 'atta', ghan_made: 'atta', box_packed: 'parsada',
  kadhav_cook: 'kadhav', kadhav_transfer: 'kadhav', boiler_cook: 'boiler', rice_transfer: 'boiler',
  cook_done: null, batch_close: null,
  dispatch: 'dispatch', plot_transfer: 'dispatch', container_close: 'dispatch', container_return: 'dispatch',
  dept_transfer: 'dept',
};
const DISPATCH_BLOCK = ['dispatch', 'plot_transfer', 'container_close', 'container_return'];
const ACTIVE = ['ready', 'at_plot'];

// ---------- helpers (s = the transaction session) ----------
const activeCount = (s, centerId, kind) => col('containers').countDocuments({ centerId, kind, status: { $in: ACTIVE } }, { session: s });
// Container numbers (#1, #2 ...) come from a counter, so they never repeat, even after an undo
async function takeSeq(s, centerId, programmeId, kind, count) {
  const r = await col('counters').findOneAndUpdate({ _id: `${centerId}:${programmeId}:${kind}` }, { $inc: { n: count } }, { upsert: true, returnDocument: 'after', session: s });
  return r.n - count;
}
async function getOwned(s, colName, id, ctx, label) {
  if (!id) throw new HttpError(400, `Select ${label}`);
  const d = ser(await col(colName).findOne({ _id: String(id), centerId: ctx.centerId }, { session: s }));
  if (!d) throw new HttpError(404, `${label} not found`);
  return d;
}
async function getOwnedMany(s, colName, ids, ctx, label) {
  if (!Array.isArray(ids) || !ids.length) throw new HttpError(400, `Select at least one ${label}`);
  const uniq = [...new Set(ids.map(String))];
  if (uniq.length > 60) throw new HttpError(400, 'Too many items in one go (max 60)');
  const found = serAll(await col(colName).find({ _id: { $in: uniq }, centerId: ctx.centerId }, { session: s }).toArray());
  if (found.length !== uniq.length) throw new HttpError(404, `${label} not found`);
  return found;
}
const containerDoc = (ctx, entryId, kind, qty, unit, label, extra = {}) => ({
  _id: newId(), centerId: ctx.centerId, programmeId: ctx.programmeId, entryId, kind, label, qty, unit,
  mealType: null, status: 'ready', plotId: null, plotNo: null, history: [],
  createdAt: now(), createdBy: ctx.user.id, ...extra,
});
const slim = (c) => ({ id: c.id, label: c.label, kind: c.kind, qty: c.qty, unit: c.unit });

// A kadhav / boiler is busy while its batch is cooking or done (not yet fully transferred / closed)
const isBusy = async (s, ctx, unitId) => (await col('cookBatches').countDocuments({ centerId: ctx.centerId, sourceId: unitId, status: { $in: ['cooking', 'done'] } }, { session: s })) > 0;

async function cook(s, ctx, source) {
  const { body } = ctx;
  const isK = source === 'kadhav';
  const unit = await getOwned(s, isK ? 'kadhavs' : 'boilers', isK ? body.kadhavId : body.boilerId, ctx, isK ? 'Kadhav' : 'Boiler');
  const item = isK ? body.item : 'rice';
  if (isK && !['dal', 'sabji'].includes(item)) throw new HttpError(400, 'Select Dal or Sukhi Sabji');
  const qtyKg = posNum(isK ? body.qtyKg : body.riceKg, isK ? 'Quantity (Kg)' : 'Rice (Kg)');
  const no = isK ? unit.kadhavNo : unit.boilerNo;
  if (qtyKg > unit.capacityKg) throw new HttpError(400, `${isK ? 'Kadhav' : 'Boiler'} ${no} holds max ${unit.capacityKg} Kg`);
  // Touching the unit's lock first makes two people starting the same Kadhav / Boiler at once conflict, so the second one is retried and sees it is busy
  const batchId = newId();
  await col('locks').updateOne({ _id: unit.id }, { $set: { centerId: ctx.centerId, batchId } }, { upsert: true, session: s });
  if (await isBusy(s, ctx, unit.id)) throw new HttpError(400, `${isK ? 'Kadhav' : 'Boiler'} ${no} is still in use`);
  const label = isK ? `Kadhav ${no}` : `Boiler ${no}`;
  return {
    data: { batchId, source, sourceId: unit.id, label, item, qtyKg },
    async apply(entryId) {
      await col('cookBatches').insertOne({
        _id: batchId, centerId: ctx.centerId, programmeId: ctx.programmeId, source, sourceId: unit.id, label, item, qtyKg,
        remainingKg: qtyKg, status: 'cooking', mealType: ctx.mealType, entryId, createdAt: now(), createdBy: ctx.user.id,
      }, { session: s });
    },
  };
}

// ---------- handlers: (s, ctx) => { data, apply(entryId) } ----------
const HANDLERS = {
  async atta_receive(s, { body }) { return { data: { kg: posNum(body.kg, 'Atta (Kg)'), note: str(body.note) } }; },
  async atta_to_ghan(s, { body }) { return { data: { kg: posNum(body.kg, 'Atta (Kg)') } }; },
  async ghan_made(s, { body }) {
    const size = Number(body.size);
    if (![25, 50, 75, 100].includes(size)) throw new HttpError(400, 'Ghan size must be 25, 50, 75 or 100 Kg');
    const count = posInt(body.count, 'Number of ghan');
    const totalKg = size * count;
    const attaKg = body.attaKg === undefined || body.attaKg === '' ? totalKg : posNum(body.attaKg, 'Atta (Kg)');
    return { data: { size, count, totalKg, attaKg } };
  },
  async box_packed(s, ctx) {
    const { body } = ctx;
    const assetType = body.container === 'trolley' ? 'parsadaTrolley' : 'parsadaBox';
    const kind = assetType === 'parsadaBox' ? 'parsada_box' : 'parsada_trolley';
    const count = posInt(body.count, 'Number');
    const bulk = await col('bulkAssets').findOne({ _id: `${ctx.centerId}_${assetType}` }, { session: s });
    const inUse = await activeCount(s, ctx.centerId, kind);
    const cap = bulk ? bulk.capacity : assetType === 'parsadaBox' ? 600 : 0;
    const total = bulk ? bulk.count : 0;
    if (!cap) throw new HttpError(400, 'Incharge must set the Parsada Trolley capacity in Setup first');
    if (total > 0 && inUse + count > total) throw new HttpError(400, `Only ${Math.max(total - inUse, 0)} ${KIND_LABEL[kind]}(s) free`);
    const seq = await takeSeq(s, ctx.centerId, ctx.programmeId, kind, count);
    return {
      data: { container: kind, count, qtyEach: cap, totalQty: cap * count, capacity: cap },
      async apply(entryId) {
        const docs = Array.from({ length: count }, (_, i) => containerDoc(ctx, entryId, kind, cap, 'parsada', `${KIND_LABEL[kind]} #${seq + i + 1}`));
        await col('containers').insertMany(docs, { session: s });
      },
    };
  },

  async kadhav_cook(s, ctx) { return cook(s, ctx, 'kadhav'); },
  async boiler_cook(s, ctx) { return cook(s, ctx, 'boiler'); },

  async cook_done(s, ctx) {
    const batch = await getOwned(s, 'cookBatches', ctx.body.batchId, ctx, 'Cooking batch');
    ctx.assertCan(batch.source);
    if (batch.status !== 'cooking') throw new HttpError(400, 'This batch is not cooking');
    return { data: { batchId: batch.id, label: batch.label, item: batch.item, qtyKg: batch.qtyKg }, async apply() { await col('cookBatches').updateOne({ _id: batch.id }, { $set: { status: 'done', doneAt: now() } }, { session: s }); } };
  },
  async batch_close(s, ctx) {
    const batch = await getOwned(s, 'cookBatches', ctx.body.batchId, ctx, 'Cooking batch');
    ctx.assertCan(batch.source);
    if (batch.status !== 'done') throw new HttpError(400, 'Only a finished batch can be closed');
    return { data: { batchId: batch.id, label: batch.label, item: batch.item, leftoverKg: batch.remainingKg }, async apply() { await col('cookBatches').updateOne({ _id: batch.id }, { $set: { status: 'closed', closedAt: now() } }, { session: s }); } };
  },

  async kadhav_transfer(s, ctx) {
    const { body } = ctx;
    const batch = await getOwned(s, 'cookBatches', body.batchId, ctx, 'Cooking batch');
    if (batch.source !== 'kadhav') throw new HttpError(400, 'Not a kadhav batch');
    if (batch.status !== 'done') throw new HttpError(400, 'Mark cooking as done first');
    const count = posInt(body.count, 'Number of containers');
    const kgEach = posNum(body.kgEach, 'Kg per container');
    const sangatEach = body.sangatEach ? posInt(body.sangatEach, 'Sangat per container') : null;
    const totalKg = r2(count * kgEach);
    if (totalKg > batch.remainingKg + 0.01) throw new HttpError(400, `Only ${batch.remainingKg} Kg is left in ${batch.label}`);
    const kind = batch.item === 'dal' ? 'dal_rehri' : 'sabji_container';
    const seq = await takeSeq(s, ctx.centerId, ctx.programmeId, kind, count);
    const left = r2(batch.remainingKg - totalKg);
    return {
      data: { batchId: batch.id, batchLabel: batch.label, item: batch.item, kind, count, kgEach, totalKg, sangatEach },
      async apply(entryId) {
        await col('cookBatches').updateOne({ _id: batch.id }, { $set: { remainingKg: Math.max(left, 0), status: left <= 0.01 ? 'transferred' : 'done' } }, { session: s });
        const docs = Array.from({ length: count }, (_, i) => containerDoc(ctx, entryId, kind, kgEach, 'kg', `${KIND_LABEL[kind]} #${seq + i + 1}`, { sangat: sangatEach, item: batch.item }));
        await col('containers').insertMany(docs, { session: s });
      },
    };
  },

  async rice_transfer(s, ctx) {
    const { body } = ctx;
    const batch = await getOwned(s, 'cookBatches', body.batchId, ctx, 'Cooking batch');
    if (batch.source !== 'boiler') throw new HttpError(400, 'Not a boiler batch');
    if (batch.status !== 'done') throw new HttpError(400, 'Mark cooking as done first');
    const count = posInt(body.count, 'Number of trolleys');
    const kgEach = posNum(body.kgEach, 'Kg per trolley');
    const bulk = await col('bulkAssets').findOne({ _id: `${ctx.centerId}_riceTrolley` }, { session: s });
    const inUse = await activeCount(s, ctx.centerId, 'rice_trolley');
    const cap = bulk ? bulk.capacity : 0;
    const total = bulk ? bulk.count : 0;
    if (cap && kgEach > cap) throw new HttpError(400, `A rice trolley holds max ${cap} Kg`);
    if (total > 0 && inUse + count > total) throw new HttpError(400, `Only ${Math.max(total - inUse, 0)} rice trolley(s) free`);
    const totalKg = r2(count * kgEach);
    if (totalKg > batch.remainingKg + 0.01) throw new HttpError(400, `Only ${batch.remainingKg} Kg is left in ${batch.label}`);
    const left = r2(batch.remainingKg - totalKg);
    const seq = await takeSeq(s, ctx.centerId, ctx.programmeId, 'rice_trolley', count);
    return {
      data: { batchId: batch.id, batchLabel: batch.label, item: 'rice', count, kgEach, totalKg },
      async apply(entryId) {
        await col('cookBatches').updateOne({ _id: batch.id }, { $set: { remainingKg: Math.max(left, 0), status: left <= 0.01 ? 'transferred' : 'done' } }, { session: s });
        const docs = Array.from({ length: count }, (_, i) => containerDoc(ctx, entryId, 'rice_trolley', kgEach, 'kg', `Rice Trolley #${seq + i + 1}`));
        await col('containers').insertMany(docs, { session: s });
      },
    };
  },

  async dispatch(s, ctx) {
    const plot = await getOwned(s, 'plots', ctx.body.plotId, ctx, 'Plot');
    const cs = await getOwnedMany(s, 'containers', ctx.body.containerIds, ctx, 'container');
    const bad = cs.find((c) => c.status !== 'ready');
    if (bad) throw new HttpError(400, `${bad.label} is not ready to send`);
    return {
      data: { plotId: plot.id, plotNo: plot.plotNo, containers: cs.map(slim) },
      async apply() {
        await col('containers').updateMany({ _id: { $in: cs.map((c) => c.id) } }, {
          $set: { status: 'at_plot', plotId: plot.id, plotNo: plot.plotNo, mealType: ctx.mealType, dispatchDate: ctx.entryDate, dispatchedAt: now() },
          $push: { history: { at: now(), action: 'dispatch', plotNo: plot.plotNo, meal: ctx.mealType, by: ctx.user.name } },
        }, { session: s });
      },
    };
  },
  async plot_transfer(s, ctx) {
    const to = await getOwned(s, 'plots', ctx.body.toPlotId, ctx, 'Plot');
    const cs = await getOwnedMany(s, 'containers', ctx.body.containerIds, ctx, 'container');
    for (const c of cs) {
      if (c.status !== 'at_plot') throw new HttpError(400, `${c.label} is not at a plot`);
      if (c.plotId === to.id) throw new HttpError(400, `${c.label} is already at Plot ${to.plotNo}`);
    }
    return {
      data: { toPlotId: to.id, toPlotNo: to.plotNo, moves: cs.map((c) => ({ ...slim(c), fromPlotId: c.plotId, fromPlotNo: c.plotNo })) },
      async apply() {
        await col('containers').bulkWrite(cs.map((c) => ({ updateOne: { filter: { _id: c.id }, update: { $set: { plotId: to.id, plotNo: to.plotNo }, $push: { history: { at: now(), action: 'transfer', from: c.plotNo, plotNo: to.plotNo, by: ctx.user.name } } } } })), { session: s });
      },
    };
  },
  async container_return(s, ctx) {
    const cs = await getOwnedMany(s, 'containers', ctx.body.containerIds, ctx, 'container');
    for (const c of cs) if (c.status !== 'at_plot') throw new HttpError(400, `${c.label} is not at a plot`);
    const condition = ctx.body.condition === 'with_food' ? 'with_food' : 'empty';
    return {
      data: { condition, containers: cs.map((c) => ({ ...slim(c), plotId: c.plotId, plotNo: c.plotNo, mealType: c.mealType || null, dispatchDate: c.dispatchDate || null })) },
      async apply() {
        await col('containers').bulkWrite(cs.map((c) => {
          const history = { at: now(), action: 'return', condition, from: c.plotNo, by: ctx.user.name };
          const $set = condition === 'with_food' ? { status: 'ready', plotId: null, plotNo: null, mealType: null, dispatchDate: null } : { status: 'returned', returnedAt: now() };
          return { updateOne: { filter: { _id: c.id }, update: { $set, $push: { history } } } };
        }), { session: s });
      },
    };
  },
  async container_close(s, ctx) {
    const cs = await getOwnedMany(s, 'containers', ctx.body.containerIds, ctx, 'container');
    for (const c of cs) if (c.status !== 'at_plot') throw new HttpError(400, `${c.label} is not at a plot`);
    return {
      data: { containers: cs.map((c) => ({ ...slim(c), plotId: c.plotId, plotNo: c.plotNo })) },
      async apply() { await col('containers').updateMany({ _id: { $in: cs.map((c) => c.id) } }, { $set: { status: 'closed', closedAt: now() } }, { session: s }); },
    };
  },
  async dept_transfer(s, ctx) {
    const d = ser(await col('departments').findOne({ _id: String(ctx.body.departmentId || 'x') }, { session: s }));
    if (!d || d.active === false) throw new HttpError(400, 'Select a department');
    return { data: { departmentId: d.id, departmentName: d.name, sangatCount: posInt(ctx.body.sangatCount, 'Sangat count') } };
  },
};

// ---------- create ----------
async function createEntry(req) {
  const { user, centerId, body } = req;
  const type = req.params.type;
  const handler = Object.hasOwn(HANDLERS, type) && HANDLERS[type];
  if (!handler) throw new HttpError(404, 'Unknown entry type');
  if (!centerId) throw new HttpError(400, 'No center selected');
  if (user.role === 'admin') throw new HttpError(403, 'Admins do not make entries');
  const assertCan = (m) => { if (!can(user, m, 'entry')) throw new HttpError(403, 'You do not have entry access to this section'); };
  if (TYPE_MODULE[type]) assertCan(TYPE_MODULE[type]);
  let mealType = null;
  if (type === 'dispatch') {
    mealType = str(body.mealType).toLowerCase();
    if (!MEALS.includes(mealType)) throw new HttpError(400, 'Select Breakfast, Lunch or Dinner for this dispatch');
  }
  const programme = (await effectiveProgramme(user, centerId)).programme;
  if (!programme) throw new HttpError(400, 'No current programme is set. Ask your Incharge to set one.');

  let entryDate = todayIST();
  if (DISPATCH_BLOCK.includes(type)) {
    entryDate = str(body.entryDate) || entryDate;
    if (!isIsoDate(entryDate)) throw new HttpError(400, 'Pick a valid entry date');
  }
  if (programme.startDate && programme.endDate && (entryDate < programme.startDate || entryDate > programme.endDate)) {
    throw new HttpError(400, DISPATCH_BLOCK.includes(type)
      ? `${entryDate} is outside this programme (${programme.startDate} to ${programme.endDate}). Change the entry date.`
      : `This programme runs from ${programme.startDate} to ${programme.endDate}, so entries can't be made today. Ask your Incharge to update the programme dates.`);
  }

  // Idempotency: the entry id is derived from requestId, so a retry after a bad network finds the first one
  const requestId = str(body.requestId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  const entryId = requestId ? `${centerId}_${requestId}` : newId();

  return withTx(async (s) => {
    const dup = await col('entries').findOne({ _id: entryId }, { session: s });
    if (dup) return { ...ser(dup), duplicate: true };
    const ctx = { centerId, programmeId: programme.id, mealType, entryDate, user, body, assertCan };
    const { data, apply } = await handler(s, ctx);
    const e = {
      centerId, programmeId: programme.id, programmeName: programme.name, type, mealType, entryDate, data,
      requestId: requestId || null, createdBy: user.id, createdByName: user.name, createdAt: now(), voided: false,
    };
    await col('entries').insertOne({ _id: entryId, ...e }, { session: s });
    if (apply) await apply(entryId);
    return { id: entryId, ...e };
  });
}

function visibleTypes(user) {
  const all = can(user, 'reports', 'view');
  return Object.keys(TYPE_MODULE).filter((t) => {
    if (all) return true;
    const m = TYPE_MODULE[t];
    return m ? can(user, m, 'view') : can(user, 'kadhav', 'view') || can(user, 'boiler', 'view');
  });
}

async function listEntries({ user, centerId, query: q }) {
  if (!centerId) throw new HttpError(400, 'No center selected');
  const f = { centerId };
  let pid = q.programmeId;
  if (pid !== 'all') {
    if (!pid) pid = (await effectiveProgramme(user, centerId)).programme?.id;
    if (!pid) return [];
    f.programmeId = pid;
  }
  const allowed = visibleTypes(user);
  const wanted = q.type ? String(q.type).split(',') : allowed;
  const types = wanted.filter((t) => allowed.includes(t));
  if (!types.length) return [];
  f.type = { $in: types };
  if (q.mealType) f.mealType = q.mealType;
  if (q.mine === '1') f.createdBy = user.id;
  if (q.includeVoided !== '1') f.voided = { $ne: true };
  const lim = Math.min(Number(q.limit) || 100, 1000);
  return serAll(await col('entries').find(f).sort({ createdAt: -1 }).limit(lim).toArray());
}

// ---------- undo (void) an entry, reversing its effects when safe ----------
const SIMPLE = ['atta_receive', 'atta_to_ghan', 'ghan_made', 'dept_transfer'];

// Checks that the entry can be undone and returns the function that does it
async function voider(s, e, id) {
  const d = e.data;
  if (SIMPLE.includes(e.type)) return async () => {};
  if (e.type === 'batch_close') throw new HttpError(400, 'Closing a batch cannot be undone');

  if (['box_packed', 'kadhav_transfer', 'rice_transfer'].includes(e.type)) {
    const cs = serAll(await col('containers').find({ centerId: e.centerId, entryId: id }, { session: s }).toArray());
    if (cs.some((c) => c.status !== 'ready')) throw new HttpError(400, 'Some of these were already sent. Undo the dispatch first.');
    let batch = null;
    if (d.batchId) {
      batch = ser(await col('cookBatches').findOne({ _id: d.batchId }, { session: s }));
      if (batch && batch.status === 'closed') throw new HttpError(400, 'The batch was already closed');
    }
    return async () => {
      if (cs.length) await col('containers').updateMany({ _id: { $in: cs.map((c) => c.id) } }, { $set: { status: 'voided' } }, { session: s });
      if (batch) await col('cookBatches').updateOne({ _id: batch.id }, { $set: { remainingKg: r2(batch.remainingKg + d.totalKg), status: 'done' } }, { session: s });
    };
  }
  if (e.type === 'kadhav_cook' || e.type === 'boiler_cook') {
    const b = await col('cookBatches').findOne({ _id: d.batchId }, { session: s });
    if (!b || b.status !== 'cooking') throw new HttpError(400, 'Cooking was already marked done. Undo that first.');
    return async () => { await col('cookBatches').updateOne({ _id: b._id }, { $set: { status: 'voided' } }, { session: s }); };
  }
  if (e.type === 'cook_done') {
    const b = await col('cookBatches').findOne({ _id: d.batchId }, { session: s });
    if (!b || b.status !== 'done' || b.remainingKg !== b.qtyKg) throw new HttpError(400, 'Items were already transferred from this batch');
    return async () => { await col('cookBatches').updateOne({ _id: b._id }, { $set: { status: 'cooking' } }, { session: s }); };
  }

  const ids = (d.containers || d.moves || []).map((c) => c.id);
  const cs = serAll(await col('containers').find({ _id: { $in: ids } }, { session: s }).toArray());
  const setMany = (set) => col('containers').updateMany({ _id: { $in: cs.map((c) => c.id) } }, { $set: set }, { session: s });
  if (e.type === 'dispatch') {
    if (cs.length !== ids.length || cs.some((c) => c.status !== 'at_plot' || c.plotId !== d.plotId)) throw new HttpError(400, 'Some containers have moved since. Undo those first.');
    return async () => { await setMany({ status: 'ready', plotId: null, plotNo: null, mealType: null, dispatchDate: null }); };
  }
  if (e.type === 'plot_transfer') {
    if (cs.length !== ids.length || cs.some((c) => c.status !== 'at_plot' || c.plotId !== d.toPlotId)) throw new HttpError(400, 'Some containers have moved since. Undo those first.');
    return async () => { await col('containers').bulkWrite(d.moves.map((m) => ({ updateOne: { filter: { _id: m.id }, update: { $set: { plotId: m.fromPlotId, plotNo: m.fromPlotNo } } } })), { session: s }); };
  }
  if (e.type === 'container_close') {
    if (cs.length !== ids.length || cs.some((c) => c.status !== 'closed')) throw new HttpError(400, 'Cannot undo');
    return async () => { await setMany({ status: 'at_plot' }); };
  }
  if (e.type === 'container_return') {
    const expected = d.condition === 'with_food' ? 'ready' : 'returned';
    if (cs.length !== ids.length || cs.some((c) => c.status !== expected || (expected === 'ready' && c.plotId))) throw new HttpError(400, 'Some of these were sent out again. Undo that first.');
    return async () => { await col('containers').bulkWrite(d.containers.map((c) => ({ updateOne: { filter: { _id: c.id }, update: { $set: { status: 'at_plot', plotId: c.plotId, plotNo: c.plotNo, mealType: c.mealType, dispatchDate: c.dispatchDate } } } })), { session: s }); };
  }
  throw new HttpError(400, 'Cannot undo this entry');
}

async function undoEntry({ params, user, centerId }) {
  if (!centerId) throw new HttpError(400, 'No center selected');
  await withTx(async (s) => {
    const e = ser(await col('entries').findOne({ _id: params.id, centerId }, { session: s }));
    if (!e) throw new HttpError(404, 'Entry not found');
    if (e.voided) throw new HttpError(400, 'Already undone');
    if (user.role !== 'incharge') {
      const m = TYPE_MODULE[e.type];
      const okPerm = m ? can(user, m, 'entry') : can(user, 'kadhav', 'entry') || can(user, 'boiler', 'entry');
      if (!okPerm || e.createdBy !== user.id) throw new HttpError(403, 'You can only undo your own entries');
      if (Date.now() - new Date(e.createdAt).getTime() > 30 * 60 * 1000) throw new HttpError(403, 'Entries can be undone by you for 30 minutes. Ask your Incharge.');
    }
    const apply = await voider(s, e, e.id);
    await apply();
    await col('entries').updateOne({ _id: e.id }, { $set: { voided: true, voidedAt: now(), voidedBy: user.id, voidedByName: user.name } }, { session: s });
  });
  return { ok: true };
}

export const routes = [
  ['POST', '/entries/:type', createEntry],
  ['GET', '/entries', listEntries],
  ['DELETE', '/entries/:id', undoEntry],
];

import { col, getOne } from '../db.js';
import { HttpError, cached, serAll } from '../util.js';
import { can, effectiveProgramme } from '../session.js';
import { byDay, metrics } from '../metrics.js';

async function programmeFor(user, centerId, id) {
  if (id && id !== 'all') {
    const p = await getOne('programmes', id);
    return p && p.centerId === centerId ? p : null;
  }
  return (await effectiveProgramme(user, centerId)).programme;
}
const countBy = (list, key) => list.reduce((a, c) => ((a[c[key]] = (a[c[key]] || 0) + 1), a), {});
const needCenter = (req) => { if (!req.centerId) throw new HttpError(400, req.user.role === 'admin' ? 'Select a center' : 'No center selected'); };
const plotSort = (a, b) => String(a.plotNo).localeCompare(String(b.plotNo), undefined, { numeric: true });
const METRIC_FIELDS = { type: 1, data: 1, mealType: 1, entryDate: 1, createdAt: 1 };
const find = async (name, filter, projection) => serAll(await col(name).find(filter, projection ? { projection } : {}).toArray());

export const routes = [
  // Live dashboard for the current programme; each section appears only if the user may view it
  ['GET', '/dashboard', async (req) => {
    needCenter(req);
    const { user, centerId } = req;
    const programme = await programmeFor(user, centerId, req.query.programmeId);
    if (!programme) return { programme: null, sections: {} };
    const see = (m) => can(user, m, 'view') || can(user, 'dashboard', 'view');

    // ask for one block at a time (?section=atta) so each dashboard block loads on its own; no section = everything
    const sel = req.query.section ? String(req.query.section).split(',') : null;
    const want = (k) => !sel || sel.includes(k);
    const visible = ['atta', 'parsada', 'kadhav', 'boiler', 'dispatch', 'dept'].filter(see);
    if (can(user, 'dashboard', 'view') || user.role === 'incharge') visible.push('byMeal');
    if (sel && sel.length === 1 && sel[0] === 'head') return { programme: { id: programme.id, name: programme.name }, visible, sections: {} };

    // blocks load in parallel and share the same reads (cached for a few seconds; any write clears the cache)
    const TTL = req.query.fresh === '1' ? 0 : 8000;
    const K = (n) => `dash:${n}:${centerId}:${programme.id}`;
    const getEntries = () => cached(K('entries'), TTL, () => find('entries', { centerId, programmeId: programme.id, voided: { $ne: true } }, METRIC_FIELDS));
    const getMetrics = () => cached(K('metrics'), TTL, async () => metrics(await getEntries()));
    const getContainers = () => cached(K('containers'), TTL, () => find('containers', { centerId, status: { $in: ['ready', 'at_plot'] } }));
    const getBatches = () => cached(K('batches'), TTL, () => find('cookBatches', { centerId, status: { $in: ['cooking', 'done'] } }));
    const getPlots = () => cached(K('plots'), TTL, () => find('plots', { centerId }));
    const getBulk = () => cached(K('bulk'), TTL, () => find('bulkAssets', { centerId }));
    const sections = {};

    if (want('atta') && see('atta')) {
      const T = (await getMetrics()).totals;
      sections.atta = {
        receivedKg: T.attaReceivedKg, toGhanKg: T.attaToGhanKg, ghanMadeKg: T.ghanMadeKg, ghanBySize: T.ghanBySize,
        inRoomKg: Math.round((T.attaReceivedKg - T.attaToGhanKg) * 100) / 100,
        ghanPendingKg: Math.round((T.attaToGhanKg - T.ghanMadeKg) * 100) / 100,
      };
    }
    if (want('parsada') && see('parsada')) {
      const [{ totals: T }, containers, bulkDocs] = await Promise.all([getMetrics(), getContainers(), getBulk()]);
      const bulk = Object.fromEntries(bulkDocs.map((b) => [b.type, { count: b.count, capacity: b.capacity }]));
      sections.parsada = {
        packedQty: T.parsadaPacked, packedContainers: T.parsadaContainers,
        readyBy: countBy(containers.filter((c) => c.kind.startsWith('parsada') && c.status === 'ready'), 'kind'),
        atPlotsBy: countBy(containers.filter((c) => c.kind.startsWith('parsada') && c.status === 'at_plot'), 'kind'),
        readyBoxes: containers.filter((c) => c.kind.startsWith('parsada') && c.status === 'ready').length,
        atPlots: containers.filter((c) => c.kind.startsWith('parsada') && c.status === 'at_plot').length,
        bulk,
      };
    }
    if (want('kadhav') && see('kadhav')) {
      const [{ totals: T }, containers, batches] = await Promise.all([getMetrics(), getContainers(), getBatches()]);
      sections.kadhav = {
        dalKg: T.dalKg, sabjiKg: T.sabjiKg,
        cooking: batches.filter((b) => b.source === 'kadhav' && b.status === 'cooking'),
        readyToTransfer: batches.filter((b) => b.source === 'kadhav' && b.status === 'done'),
        readyBy: countBy(containers.filter((c) => ['dal_rehri', 'sabji_container'].includes(c.kind) && c.status === 'ready'), 'kind'),
        readyContainers: containers.filter((c) => ['dal_rehri', 'sabji_container'].includes(c.kind) && c.status === 'ready').length,
      };
    }
    if (want('boiler') && see('boiler')) {
      const [{ totals: T }, containers, batches, bulkDocs] = await Promise.all([getMetrics(), getContainers(), getBatches(), getBulk()]);
      const b = bulkDocs.find((x) => x.type === 'riceTrolley');
      sections.boiler = {
        riceKg: T.riceKg,
        cooking: batches.filter((x) => x.source === 'boiler' && x.status === 'cooking'),
        readyToTransfer: batches.filter((x) => x.source === 'boiler' && x.status === 'done'),
        readyContainers: containers.filter((c) => c.kind === 'rice_trolley' && c.status === 'ready').length,
        trolleys: { total: b ? b.count : 0, capacity: b ? b.capacity : 0, inUse: containers.filter((c) => c.kind === 'rice_trolley').length },
      };
    }
    if (want('dispatch') && see('dispatch')) {
      const [{ totals: T, byMeal }, containers, bulkDocs, plotDocs] = await Promise.all([getMetrics(), getContainers(), getBulk(), getPlots()]);
      const boxDoc = bulkDocs.find((b) => b.type === 'parsadaBox');
      const boxCap = boxDoc?.capacity || 600; // parsada in one box (Setup > Master)
      const boxTotal = boxDoc?.count || 0; // boxes the centre owns (Setup > Master)
      const SANGAT_PER_REHRI = 3000; // one full dal rehri serves 3000 sangat
      const plots = plotDocs.map((p) => {
        const here = containers.filter((c) => c.plotId === p.id && c.status === 'at_plot');
        const parsada = here.filter((c) => c.kind.startsWith('parsada'));
        const dal = here.filter((c) => c.kind === 'dal_rehri');
        return {
          id: p.id, plotNo: p.plotNo, capacity: p.capacity, items: countBy(here, 'kind'), total: here.length,
          parsadaQty: parsada.reduce((a, c) => a + (c.qty || 0), 0), maxParsada: p.maxParsada ?? null,
          dalRehri: dal.length, dalKg: dal.reduce((a, c) => a + (c.qty || 0), 0), maxDalRehri: p.maxDalRehri ?? null,
          sangat: here.reduce((a, c) => a + (c.sangat || 0), 0),
          boxCapacity: boxCap,
          // max boxes the plot can take = its max parsada / parsada per box
          maxParsadaBoxes: p.maxParsada ? Math.ceil(p.maxParsada / boxCap) : null,
          parsadaBoxesHere: Math.ceil(parsada.reduce((a, c) => a + (c.qty || 0), 0) / boxCap),
          // max rehri: the value typed in Setup, else sangat capacity / 3000 rounded UP to a whole or half rehri (7200 -> 2.4 -> 2.5)
          maxDalRehriCalc: p.maxDalRehri ?? (p.capacity ? Math.ceil((p.capacity / SANGAT_PER_REHRI) * 2) / 2 : null),
          dalRehriFromSangat: p.maxDalRehri == null && !!p.capacity,
        };
      }).sort(plotSort);
      sections.dispatch = {
        ready: countBy(containers.filter((c) => c.status === 'ready'), 'kind'),
        boxTotal, boxCapacity: boxCap, dispatches: T.dispatches, returns: T.returns, dispatchedByKind: T.containersDispatched, returnedByKind: T.containersReturned, byMeal, plots,
      };
    }
    if (want('dept') && see('dept')) {
      const [entries, { totals: T }] = await Promise.all([getEntries(), getMetrics()]);
      const by = {};
      entries.filter((e) => e.type === 'dept_transfer').forEach((e) => { by[e.data.departmentName] = (by[e.data.departmentName] || 0) + e.data.sangatCount; });
      sections.dept = { totalSangat: T.deptSangat, byDept: Object.entries(by).map(([name, count]) => ({ name, count })) };
    }
    if (want('byMeal') && visible.includes('byMeal')) sections.byMeal = (await getMetrics()).byMeal;
    return { programme: { id: programme.id, name: programme.name }, visible, sections };
  }],

  // Reports: totals by meal, by day, by plot and by department
  ['GET', '/reports', async (req) => {
    needCenter(req);
    const { user, centerId, query: q } = req;
    if (!can(user, 'reports', 'view')) throw new HttpError(403, 'You do not have access to this section');
    const all = q.programmeId === 'all';
    const programme = all ? null : await programmeFor(user, centerId, q.programmeId);
    if (!programme && !all) return { programme: null };
    const f = { centerId, voided: { $ne: true } };
    if (programme) f.programmeId = programme.id;
    let entries = await find('entries', f);
    const dayOf = (e) => e.entryDate || new Date(new Date(e.createdAt).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    if (q.from) entries = entries.filter((e) => dayOf(e) >= q.from);
    if (q.to) entries = entries.filter((e) => dayOf(e) <= q.to);

    const m = metrics(entries);
    const cooked = { kadhav: {}, boiler: {} };
    const parsada = { box: { containers: 0, qty: 0 }, trolley: { containers: 0, qty: 0 } };
    const plots = {}; const depts = {};
    for (const e of entries) {
      if (e.type === 'dispatch') {
        const p = (plots[e.data.plotNo] = plots[e.data.plotNo] || { plotNo: e.data.plotNo, total: 0, returned: 0, byKind: {}, byMeal: {} });
        for (const c of e.data.containers) {
          p.total += 1;
          p.byKind[c.kind] = (p.byKind[c.kind] || 0) + 1;
          p.byMeal[e.mealType] = (p.byMeal[e.mealType] || 0) + 1;
          if (c.kind.startsWith('parsada')) p.parsadaQty = (p.parsadaQty || 0) + (c.qty || 0);
          if (c.kind === 'dal_rehri') { p.dalRehri = (p.dalRehri || 0) + 1; p.dalKg = (p.dalKg || 0) + (c.qty || 0); }
        }
      }
      if (e.type === 'container_return') {
        for (const c of e.data.containers) {
          const p = (plots[c.plotNo] = plots[c.plotNo] || { plotNo: c.plotNo, total: 0, returned: 0, byKind: {}, byMeal: {} });
          p.returned += 1;
        }
      }
      if (e.type === 'kadhav_cook' || e.type === 'boiler_cook') {
        const src = e.type === 'kadhav_cook' ? 'kadhav' : 'boiler';
        const c = (cooked[src][e.data.label] = cooked[src][e.data.label] || { label: e.data.label, batches: 0, dalKg: 0, sabjiKg: 0, riceKg: 0 });
        c.batches += 1;
        c[e.data.item === 'dal' ? 'dalKg' : e.data.item === 'sabji' ? 'sabjiKg' : 'riceKg'] += e.data.qtyKg || 0;
      }
      if (e.type === 'box_packed') {
        const k = e.data.container === 'parsada_trolley' ? 'trolley' : 'box';
        parsada[k].containers += e.data.count; parsada[k].qty += e.data.totalQty;
      }
      if (e.type === 'dept_transfer') {
        const d = (depts[e.data.departmentName] = depts[e.data.departmentName] || { name: e.data.departmentName, total: 0 });
        d.total += e.data.sangatCount;
      }
    }
    // what is at each plot right now, against its maximums (not date-filtered: it is a live check)
    const [ps, cs] = await Promise.all([find('plots', { centerId }), find('containers', { centerId, status: 'at_plot', ...(programme ? { programmeId: programme.id } : {}) })]);
    const plotsNow = ps.map((p) => {
      const here = cs.filter((c) => c.plotId === p.id);
      const par = here.filter((c) => c.kind.startsWith('parsada'));
      const dal = here.filter((c) => c.kind === 'dal_rehri');
      return {
        id: p.id, plotNo: p.plotNo, capacity: p.capacity, total: here.length, items: countBy(here, 'kind'),
        parsadaQty: par.reduce((a, c) => a + (c.qty || 0), 0), maxParsada: p.maxParsada ?? null,
        dalRehri: dal.length, dalKg: dal.reduce((a, c) => a + (c.qty || 0), 0), maxDalRehri: p.maxDalRehri ?? null,
      };
    }).sort(plotSort);
    const byLabel = (a, b) => String(a.label).localeCompare(String(b.label), undefined, { numeric: true });
    return {
      programme: programme ? { id: programme.id, name: programme.name, startDate: programme.startDate || null, endDate: programme.endDate || null } : { id: 'all', name: 'All programmes' },
      entryCount: entries.length, totals: m.totals, byMeal: m.byMeal, byDay: byDay(entries),
      byPlot: Object.values(plots).sort(plotSort),
      byDept: Object.values(depts).sort((a, b) => b.total - a.total),
      plotsNow, byKadhav: Object.values(cooked.kadhav).sort(byLabel), byBoiler: Object.values(cooked.boiler).sort(byLabel), parsada,
    };
  }],
];

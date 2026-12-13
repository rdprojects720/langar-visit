// End-to-end API test (128 checks). Needs a running API on a FRESH database, e.g.:
//   MONGODB_DB=langar_test node src/index.js   then   node test/e2e.mjs
// First admin must be ADMIN001 with the default password. Never run this against your real database.
const B = (process.env.API_URL || 'http://localhost:8099') + '/api';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
async function call(tok, method, path, body, query) {
  const qs = query ? '?' + new URLSearchParams(query) : '';
  const r = await fetch(B + path + qs, { method, headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
}
const G = (t, p, q) => call(t, 'GET', p, null, q), P = (t, p, b) => call(t, 'POST', p, b), U = (t, p, b) => call(t, 'PUT', p, b), D = (t, p) => call(t, 'DELETE', p);

// ---- admin
let r = await P(null, '/auth/login', { login: 'admin001', password: 'wrong' }); ok(r.s === 401, 'wrong pw 401');
r = await P(null, '/auth/login', { login: 'admin001', password: 'ADMIN001' }); ok(r.s === 200 && r.j.token && r.j.user.mustChangePassword, 'admin login');
let admin = r.j.token; ok(!r.j.user.passwordHash && !r.j.user.badgeKey, 'no secrets leaked');
r = await G(null, '/auth/me'); ok(r.s === 401, 'me requires auth');
r = await P(admin, '/auth/change-password', { oldPassword: 'ADMIN001', newPassword: 'ADMIN001' }); ok(r.s === 400, 'cannot reuse badge id');
r = await P(admin, '/auth/change-password', { oldPassword: 'ADMIN001', newPassword: 'Secret123' }); ok(r.s === 200 && r.j.token, 'change pw');
const oldAdmin = admin; admin = r.j.token;
r = await G(oldAdmin, '/auth/me'); ok(r.s === 401, 'old token revoked');
r = await G(admin, '/auth/me'); ok(r.s === 200 && r.j.user.mustChangePassword === false, 'new token works');
r = await P(null, '/auth/login', { login: 'ADMIN001', password: 'ADMIN001' }); ok(r.s === 401, 'old password dead');

r = await P(admin, '/admin/departments', { name: 'Medical' }); ok(r.s === 200, 'dept create');
r = await P(admin, '/admin/departments', { name: 'medical' }); ok(r.s === 409, 'dept dup');
r = await P(admin, '/admin/departments/import', { rows: [{ name: 'Canteen' }, { name: 'Medical' }, { name: '' }] }); ok(r.j.created === 1 && r.j.skipped === 1 && r.j.failed === 1, 'dept import');
r = await P(admin, '/admin/centers', { name: 'Jaipur', address: 'x', incharge: { badgeId: 'INC1', name: 'Incharge One', phone: '9999999999' } }); ok(r.s === 200 && r.j.id, 'center create ' + JSON.stringify(r.j));
const centerId = r.j.id;
r = await P(admin, '/admin/centers', { name: 'Dup', incharge: { badgeId: 'inc1', name: 'x', phone: '9999999999' } }); ok(r.s === 409, 'dup badge blocked');
r = await G(admin, '/admin/centers'); ok(r.j.length === 1 && r.j[0].incharge.badgeId === 'INC1' && !r.j[0].incharge.passwordHash, 'centers list (and the failed create left no orphan)');

// ---- incharge
r = await P(null, '/auth/login', { login: 'inc1', password: 'INC1' }); ok(r.s === 200 && r.j.center.name === 'Jaipur', 'incharge login');
let inc = r.j.token;
r = await P(inc, '/auth/change-password', { oldPassword: 'INC1', newPassword: 'incpass1' }); inc = r.j.token; ok(r.s === 200, 'inc change pw');
r = await G(inc, '/admin/centers'); ok(r.s === 403, 'incharge not admin');
r = await G(inc, '/dashboard'); ok(r.s === 200 && r.j.programme === null, 'no programme yet');
r = await P(inc, '/entries/atta_receive', { kg: 100 }); ok(r.s === 400 && /programme/i.test(r.j.error), 'needs programme');

const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
r = await P(inc, '/master/programmes', { name: 'Feb Visit', startDate: today, endDate: today }); ok(r.s === 200, 'prog create'); const prog = r.j.id;
r = await P(inc, '/master/programmes', { name: 'Feb Visit', startDate: today, endDate: today }); ok(r.s === 409, 'prog dup');
r = await P(inc, `/master/programmes/${prog}/current`); ok(r.s === 200, 'set current');
r = await G(inc, '/auth/me'); ok(r.j.programme?.id === prog, 'session has programme');
r = await P(inc, '/master/kadhavs', { kadhavNo: 'K1', capacityKg: 100 }); const kad = r.j.id; ok(r.s === 200, 'kadhav');
r = await P(inc, '/master/kadhavs', { kadhavNo: 'K1', capacityKg: 100 }); ok(r.s === 409, 'kadhav dup');
r = await U(inc, `/master/kadhavs/${kad}`, { capacityKg: 120 }); ok(r.s === 200 && r.j.capacityKg === 120, 'kadhav update');
r = await P(inc, '/master/plots', { plotNo: 'P1', capacity: 3000, maxParsada: 1200, maxDalRehri: 2.5 }); const plot1 = r.j.id; ok(r.s === 200, 'plot1');
r = await P(inc, '/master/plots', { plotNo: 'P2', capacity: 1000 }); const plot2 = r.j.id; ok(r.s === 200 && r.j.maxParsada === null, 'plot2');
r = await P(inc, '/master/plots/import', { rows: [{ plotNo: 'P3', capacity: 500 }, { plotNo: 'P1', capacity: 5 }, { plotNo: 'P4' }] }); ok(r.j.created === 1 && r.j.skipped === 1 && r.j.failed === 1, 'plot import');
r = await G(inc, '/master/plots'); ok(r.j.map((p) => p.plotNo).join() === 'P1,P2,P3', 'plots sorted');
r = await PUT_bulk(inc, 'boiler', { count: 2, capacity: 100 }); ok(r.s === 200, 'boiler bulk');
function PUT_bulk(t, type, b) { return U(t, '/master/bulk/' + type, b); }
r = await G(inc, '/master/boilers'); ok(r.j.length === 2, 'boilers synced: ' + r.j.length); const boiler1 = r.j.find((b) => b.boilerNo === '1').id;
r = await PUT_bulk(inc, 'riceTrolley', { count: 3, capacity: 50 }); ok(r.s === 200, 'rice trolley bulk');
r = await PUT_bulk(inc, 'parsadaBox', { count: 4, capacity: 600 }); ok(r.s === 200, 'box bulk');
r = await G(inc, '/master/bulk'); ok(r.j.parsadaBox.count === 4 && r.j.boiler.count === 2, 'bulk read');

// ---- sewadars
r = await P(inc, '/sewadars', { badgeId: 'S1', name: 'Sewa One', phone: '9999999990', permissions: { atta: 'entry', dispatch: 'view' } }); ok(r.s === 200 && r.j.permissions.atta === 'entry', 'sewadar create'); const sew = r.j.id;
r = await P(inc, '/sewadars/import', { rows: [{ badgeId: 'S2', name: 'Two', email: 'two@x.com', atta: 'entry' }, { badgeId: 's1', name: 'dup', phone: '9999999990' }, { badgeId: 'S3', name: 'NoContact' }] }); ok(r.j.created === 1 && r.j.skipped === 1 && r.j.failed === 1, 'sewadar import ' + JSON.stringify(r.j));
r = await P(null, '/auth/login', { login: 'two@x.com', password: 'S2' }); ok(r.s === 200, 'login by email');
r = await P(null, '/auth/login', { login: 's1', password: 'S1' }); let sewTok = r.j.token; ok(r.s === 200, 'sewadar login');
r = await P(sewTok, '/entries/atta_receive', { kg: 40 }); ok(r.s === 200, 'sewadar atta entry');
r = await P(sewTok, '/entries/box_packed', { count: 1 }); ok(r.s === 403, 'sewadar blocked from parsada');
r = await G(sewTok, '/dashboard', { section: 'kadhav' }); ok(r.s === 200 && !r.j.sections.kadhav, 'sewadar cannot see kadhav section');
r = await G(sewTok, '/sewadars'); ok(r.s === 403, 'sewadar cannot list sewadars');
r = await U(inc, `/sewadars/${sew}`, { active: false }); r = await G(sewTok, '/auth/me'); ok(r.s === 401, 'disabled sewadar locked out');
r = await U(inc, `/sewadars/${sew}`, { active: true });
r = await P(inc, `/sewadars/${sew}/reset-password`); ok(r.s === 200, 'reset pw');
r = await G(sewTok, '/auth/me'); ok(r.s === 401, 'reset signs out old session');
r = await P(null, '/auth/login', { login: 's1', password: 'S1' }); sewTok = r.j.token; ok(r.s === 200 && r.j.user.mustChangePassword, 'login after reset');
// temporary expired
r = await P(inc, '/sewadars', { badgeId: 'T1', name: 'Temp', phone: '9999999991', type: 'temporary', validUntil: '2020-01-01' });
r = await P(null, '/auth/login', { login: 'T1', password: 'T1' }); ok(r.s === 403, 'expired temp login blocked');

// ---- entries
r = await P(inc, '/entries/atta_receive', { kg: 500, requestId: 'r1' }); ok(r.s === 200 && r.j.type === 'atta_receive', 'atta receive');
const dupA = await P(inc, '/entries/atta_receive', { kg: 500, requestId: 'r1' }); ok(dupA.j.duplicate === true && dupA.j.id === r.j.id, 'idempotent retry');
const par = await Promise.all([1, 2, 3, 4, 5].map(() => P(inc, '/entries/atta_receive', { kg: 1, requestId: 'same' })));
ok(par.every((x) => x.s === 200) && new Set(par.map((x) => x.j.id)).size === 1, 'concurrent same requestId -> one entry');
r = await P(inc, '/entries/atta_to_ghan', { kg: 100 }); ok(r.s === 200, 'atta to ghan');
r = await P(inc, '/entries/ghan_made', { size: 50, count: 2, attaKg: 100 }); ok(r.s === 200 && r.j.data.totalKg === 100, 'ghan made');
r = await P(inc, '/entries/ghan_made', { size: 60, count: 2 }); ok(r.s === 400, 'bad ghan size');
r = await P(inc, '/entries/dept_transfer', { departmentId: (await G(inc, '/departments')).j[0].id, sangatCount: 50 }); ok(r.s === 200, 'dept transfer');

// parsada: 4 boxes available; concurrent packing 3+3 must not exceed 4
const pk = await Promise.all([P(inc, '/entries/box_packed', { count: 3 }), P(inc, '/entries/box_packed', { count: 3 })]);
ok(pk.filter((x) => x.s === 200).length === 1 && pk.filter((x) => x.s === 400).length === 1, 'box capacity enforced under concurrency: ' + pk.map((x) => x.s));
const packed = pk.find((x) => x.s === 200).j;
r = await G(inc, '/kitchen/containers', { current: '1' }); ok(r.j.length === 3 && r.j.map((c) => c.label).join() === 'Parsada Box #1,Parsada Box #2,Parsada Box #3', 'box labels: ' + r.j.map((c) => c.label));
const boxIds = r.j.map((c) => c.id);

// kadhav: concurrent cook on same kadhav -> only one wins
const ck = await Promise.all([1, 2, 3].map(() => P(inc, '/entries/kadhav_cook', { kadhavId: kad, item: 'dal', qtyKg: 100 })));
ok(ck.filter((x) => x.s === 200).length === 1, 'kadhav single winner under concurrency: ' + ck.map((x) => x.s + (x.j.error || '')));
const cook = ck.find((x) => x.s === 200).j; const batchId = cook.data.batchId;
r = await P(inc, '/entries/kadhav_cook', { kadhavId: kad, item: 'dal', qtyKg: 10 }); ok(r.s === 400 && /in use/.test(r.j.error), 'busy kadhav');
r = await P(inc, '/entries/kadhav_transfer', { batchId, count: 2, kgEach: 10 }); ok(r.s === 400, 'transfer before done blocked');
r = await G(inc, '/kitchen/batches', { current: '1' }); ok(r.j.length === 1 && r.j[0].status === 'cooking', 'batches list');
r = await P(inc, '/entries/cook_done', { batchId }); ok(r.s === 200, 'cook done'); const doneEntry = r.j.id;
r = await P(inc, '/entries/kadhav_transfer', { batchId, count: 4, kgEach: 20, sangatEach: 3000 }); ok(r.s === 200, 'kadhav transfer'); const xferEntry = r.j.id;
r = await P(inc, '/entries/kadhav_transfer', { batchId, count: 5, kgEach: 20 }); ok(r.s === 400 && /left/.test(r.j.error), 'overdraw blocked'); // 100-80=20 left, 100 requested
r = await G(inc, '/kitchen/containers', { current: '1', kind: 'dal_rehri' }); ok(r.j.length === 4 && r.j[0].label === 'Dal Rehri #1', 'dal containers');
const dalIds = r.j.map((c) => c.id);
r = await P(inc, '/entries/cook_done', { batchId }); ok(r.s === 400, 'cook_done twice blocked');
r = await D(inc, `/entries/${doneEntry}`); ok(r.s === 400, 'undo cook_done blocked after transfers');

// boiler & rice
r = await P(inc, '/entries/boiler_cook', { boilerId: boiler1, riceKg: 80 }); ok(r.s === 200, 'boiler cook'); const bb = r.j.data.batchId;
r = await P(inc, '/entries/cook_done', { batchId: bb }); ok(r.s === 200, 'boiler done');
r = await P(inc, '/entries/rice_transfer', { batchId: bb, count: 2, kgEach: 40 }); ok(r.s === 200, 'rice transfer');
r = await P(inc, '/entries/rice_transfer', { batchId: bb, count: 2, kgEach: 60 }); ok(r.s === 400, 'trolley capacity (50) enforced');
r = await G(inc, '/kitchen/batches', { current: '1', status: 'transferred' }); ok(r.j.some((b) => b.id === bb), 'rice batch transferred');
const rice = (await G(inc, '/kitchen/containers', { current: '1', kind: 'rice_trolley' })).j; ok(rice.length === 2, 'rice containers');

// dispatch
r = await P(inc, '/entries/dispatch', { plotId: plot1, containerIds: [...boxIds.slice(0, 2), dalIds[0]], mealType: 'lunch', entryDate: today }); ok(r.s === 200, 'dispatch ' + JSON.stringify(r.j)); const dispEntry = r.j.id;
r = await P(inc, '/entries/dispatch', { plotId: plot1, containerIds: [boxIds[0]], mealType: 'lunch', entryDate: today }); ok(r.s === 400, 'cannot dispatch twice');
r = await P(inc, '/entries/dispatch', { plotId: plot1, containerIds: [boxIds[2]], mealType: 'lunch', entryDate: '2000-01-01' }); ok(r.s === 400 && /outside/.test(r.j.error), 'date outside programme');
r = await P(inc, '/entries/dispatch', { plotId: plot1, containerIds: [boxIds[2]] }); ok(r.s === 400, 'meal required');
r = await P(inc, `/entries/dispatch`, { plotId: 'nope', containerIds: [boxIds[2]], mealType: 'lunch', entryDate: today }); ok(r.s === 404, 'plot 404');
const race = await Promise.all([1, 2].map(() => P(inc, '/entries/dispatch', { plotId: plot2, containerIds: [dalIds[1]], mealType: 'dinner', entryDate: today })));
ok(race.filter((x) => x.s === 200).length === 1, 'same container dispatched once under concurrency: ' + race.map((x) => x.s));
r = await G(inc, '/kitchen/containers', { current: '1', status: 'at_plot', plotId: plot1 }); ok(r.j.length === 3, 'at_plot filter ' + r.j.length);
r = await P(inc, '/entries/plot_transfer', { toPlotId: plot2, containerIds: [boxIds[0]], entryDate: today }); ok(r.s === 200, 'plot transfer'); const trEntry = r.j.id;
r = await P(inc, '/entries/plot_transfer', { toPlotId: plot2, containerIds: [boxIds[0]], entryDate: today }); ok(r.s === 400, 'already there');
r = await D(inc, `/entries/${dispEntry}`); ok(r.s === 400, 'undo dispatch blocked after move');
r = await D(inc, `/entries/${trEntry}`); ok(r.s === 200, 'undo transfer');
r = await P(inc, '/entries/container_return', { containerIds: [dalIds[0]], condition: 'with_food', entryDate: today }); ok(r.s === 200, 'return with food'); const retE = r.j.id;
r = await G(inc, '/kitchen/containers', { current: '1', status: 'ready', kind: 'dal_rehri' }); ok(r.j.some((c) => c.id === dalIds[0]), 'back to ready');
r = await D(inc, `/entries/${retE}`); ok(r.s === 200, 'undo return');
r = await P(inc, '/entries/container_close', { containerIds: [boxIds[1]], entryDate: today }); ok(r.s === 200, 'close at plot');
r = await P(inc, '/entries/container_return', { containerIds: [dalIds[0]], condition: 'empty', entryDate: today }); ok(r.s === 200, 'return empty');
r = await D(inc, `/entries/${dispEntry}`); ok(r.s === 400, 'undo dispatch blocked (containers returned/closed)');

// undo parsada not yet sent: pack then undo
const pk2 = await P(inc, '/entries/box_packed', { count: 1 }); ok(pk2.s === 200, 'pack 1 more'); // 4 total: 3 active... 3 + 1 = 4 ok
const pk2b = await P(inc, '/entries/box_packed', { count: 1 }); ok(pk2b.s === 200, 'fourth box fits (closed ones do not count)');
const pk2c = await P(inc, '/entries/box_packed', { count: 1 }); ok(pk2c.s === 400 && /free/.test(pk2c.j.error), 'box limit reached');
await D(inc, `/entries/${pk2b.j.id}`);
r = await D(inc, `/entries/${pk2.j.id}`); ok(r.s === 200, 'undo pack');
r = await D(inc, `/entries/${pk2.j.id}`); ok(r.s === 400, 'undo twice blocked');
const pk3 = await P(inc, '/entries/box_packed', { count: 1 }); ok(pk3.s === 200, 'pack again after undo');
r = await G(inc, '/kitchen/containers', { current: '1', kind: 'parsada_box', status: 'ready' }); ok(new Set(r.j.map((c) => c.label)).size === r.j.length, 'no duplicate box labels: ' + r.j.map((c) => c.label));
// sewadar undo window/ownership
const mine = await P(sewTok, '/auth/change-password', { oldPassword: 'S1', newPassword: 'sewpass1' }); sewTok = mine.j.token;
const se = await P(sewTok, '/entries/atta_receive', { kg: 5 });
r = await D(sewTok, `/entries/${se.j.id}`); ok(r.s === 200, 'sewadar undo own');
const ie = await P(inc, '/entries/atta_receive', { kg: 5 }); r = await D(sewTok, `/entries/${ie.j.id}`); ok(r.s === 403, 'sewadar cannot undo others');

// lists
r = await G(inc, '/entries', { type: 'dispatch,plot_transfer', limit: '5' }); ok(r.s === 200 && r.j.every((e) => ['dispatch', 'plot_transfer'].includes(e.type)) && !r.j.some((e) => e.voided), 'entries list filtered');
r = await G(inc, '/entries', { includeVoided: '1' }); ok(r.j.some((e) => e.voided), 'includeVoided');
r = await G(inc, '/entries', { mine: '1', type: 'atta_receive' }); ok(r.j.length > 0, 'mine');
r = await G(sewTok, '/entries'); ok(r.s === 200 && r.j.every((e) => e.type.startsWith('atta') || ['ghan_made','dispatch','plot_transfer','container_close','container_return'].includes(e.type)) && !r.j.some((e) => ['box_packed','kadhav_cook','dept_transfer'].includes(e.type)), 'sewadar sees only their sections: ' + [...new Set(r.j.map((e) => e.type))]);

// dashboard + reports
r = await G(inc, '/dashboard'); ok(r.s === 200 && r.j.sections.atta && r.j.sections.dispatch && r.j.sections.byMeal, 'dashboard full');
ok(r.j.sections.atta.receivedKg > 0 && r.j.sections.kadhav.dalKg === 80 && r.j.sections.boiler.riceKg === 80, 'dashboard numbers ' + JSON.stringify([r.j.sections.atta.receivedKg, r.j.sections.kadhav.dalKg, r.j.sections.boiler.riceKg]));
ok(Array.isArray(r.j.sections.dispatch.plots) && r.j.sections.dispatch.plots[0].id && r.j.sections.kadhav.readyToTransfer.every((b) => b.id), 'dashboard shapes');
r = await G(inc, '/reports'); ok(r.s === 200 && r.j.entryCount > 0 && r.j.byPlot.length && r.j.plotsNow.length === 3, 'reports ' + JSON.stringify(Object.keys(r.j)));
r = await G(inc, '/reports', { programmeId: 'all', from: today, to: today }); ok(r.s === 200 && r.j.programme.id === 'all', 'reports all');
r = await G(sewTok, '/reports'); ok(r.s === 403, 'sewadar reports blocked');
r = await G(admin, '/admin/overview'); ok(r.s === 200 && r.j[0].totals && r.j[0].totals.dalKg === 80, 'admin overview');

// programme override + clear
r = await P(inc, '/master/programmes', { name: 'Second', startDate: today, endDate: today }); const prog2 = r.j.id;
r = await P(inc, '/master/my-programme', { programmeId: prog2 }); ok(r.s === 200, 'personal programme');
r = await G(inc, '/auth/me'); ok(r.j.personal === true && r.j.programme.id === prog2 && r.j.centerProgramme.id === prog, 'override in session');
r = await P(inc, '/master/my-programme', { programmeId: null }); r = await G(inc, '/auth/me'); ok(r.j.personal === false, 'override cleared');
r = await D(inc, `/master/programmes/${prog}`); ok(r.s === 400, 'cannot delete current programme');
r = await D(inc, `/master/programmes/${prog2}`); ok(r.s === 200, 'delete empty programme');
r = await G(inc, `/master/programmes/${prog}/clear-preview`, { modules: 'all' }); ok(r.s === 200 && r.j.entries > 0, 'clear preview');
r = await G(inc, `/master/programmes/${prog}/clear-preview`, { modules: 'bogus' }); ok(r.s === 400, 'clear preview bad module');
r = await P(inc, `/master/programmes/${prog}/clear`, { modules: ['all'] }); ok(r.s === 200, 'clear all');
r = await G(inc, '/entries'); ok(r.j.length === 0, 'entries gone');
r = await G(inc, '/kitchen/containers', { status: 'ready,at_plot,returned,closed' }); ok(r.j.length === 0, 'containers gone');
r = await P(inc, '/entries/box_packed', { count: 1 }); r = await G(inc, '/kitchen/containers', { current: '1' }); ok(r.j[0]?.label === 'Parsada Box #1', 'numbering restarts after clear: ' + r.j[0]?.label);
r = await P(inc, '/entries/kadhav_cook', { kadhavId: kad, item: 'sabji', qtyKg: 10 }); ok(r.s === 200, 'kadhav free again after clear');

// unknowns / validation / security
r = await G(inc, '/master/__proto__'); ok(r.s === 404, 'proto resource 404');
r = await P(inc, '/entries/constructor', {}); ok(r.s === 404, 'proto entry type 404');
r = await G(inc, '/nope'); ok(r.s === 404, 'unknown route');
r = await fetch(B + '/auth/me', { headers: { Authorization: 'Bearer abc.def.ghi' } }); ok(r.status === 401, 'garbage token');
for (let i = 0; i < 9; i++) r = await P(null, '/auth/login', { login: 'brute', password: 'x' + i }); ok(r.s === 429, 'login rate limit');
console.log(`\n${pass} passed, ${fail} failed`);

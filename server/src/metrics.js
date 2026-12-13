// Aggregates non-voided entries into totals. Shared by dashboard, reports and admin overview.
import { r2 } from './util.js';

const KINDS = ['parsada_box', 'parsada_trolley', 'dal_rehri', 'sabji_container', 'rice_trolley'];
const kindMap = () => Object.fromEntries(KINDS.map((k) => [k, 0]));
export const empty = () => ({
  attaReceivedKg: 0, attaToGhanKg: 0, ghanMadeKg: 0, ghanBySize: { 25: 0, 50: 0, 75: 0, 100: 0 },
  parsadaPacked: 0, parsadaContainers: 0, dalKg: 0, sabjiKg: 0, riceKg: 0, dispatches: 0, returns: 0,
  containersDispatched: kindMap(), containersReturned: kindMap(), deptSangat: 0,
});
const emptyMeal = () => ({ dispatches: 0, containers: 0, byKind: kindMap() });

function add(t, e) {
  const d = e.data || {};
  switch (e.type) {
    case 'atta_receive': t.attaReceivedKg += d.kg; break;
    case 'atta_to_ghan': t.attaToGhanKg += d.kg; break;
    case 'ghan_made': t.attaToGhanKg += d.attaKg || 0; t.ghanMadeKg += d.totalKg; t.ghanBySize[d.size] = (t.ghanBySize[d.size] || 0) + d.count; break;
    case 'box_packed': t.parsadaPacked += d.totalQty; t.parsadaContainers += d.count; break;
    case 'kadhav_transfer': if (d.item === 'dal') t.dalKg += d.totalKg; else t.sabjiKg += d.totalKg; break;
    case 'rice_transfer': t.riceKg += d.totalKg; break;
    case 'dispatch':
      t.dispatches += 1;
      for (const c of d.containers || []) t.containersDispatched[c.kind] = (t.containersDispatched[c.kind] || 0) + 1;
      break;
    case 'container_return':
      t.returns += 1;
      for (const c of d.containers || []) t.containersReturned[c.kind] = (t.containersReturned[c.kind] || 0) + 1;
      break;
    case 'dept_transfer': t.deptSangat += d.sangatCount; break;
    default:
  }
}
function round(t) {
  for (const k of ['attaReceivedKg', 'attaToGhanKg', 'ghanMadeKg', 'dalKg', 'sabjiKg', 'riceKg']) t[k] = r2(t[k]);
  return t;
}
function addMeal(m, e) {
  m.dispatches += 1;
  for (const c of e.data.containers || []) { m.containers += 1; m.byKind[c.kind] = (m.byKind[c.kind] || 0) + 1; }
}
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner'];

export function metrics(entries) {
  const totals = empty();
  const byMeal = Object.fromEntries(MEAL_KEYS.map((m) => [m, emptyMeal()]));
  for (const e of entries) {
    add(totals, e);
    if (e.type === 'dispatch' && byMeal[e.mealType]) addMeal(byMeal[e.mealType], e);
  }
  round(totals);
  return { totals, byMeal };
}

export function byDay(entries) {
  const days = {};
  for (const e of entries) {
    const day = e.entryDate || new Date(new Date(e.createdAt).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    days[day] = days[day] || { totals: empty(), meals: Object.fromEntries(MEAL_KEYS.map((m) => [m, emptyMeal()])) };
    add(days[day].totals, e);
    if (e.type === 'dispatch' && days[day].meals[e.mealType]) addMeal(days[day].meals[e.mealType], e);
  }
  for (const d of Object.values(days)) round(d.totals);
  return days;
}

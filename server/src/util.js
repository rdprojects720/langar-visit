export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// MongoDB documents use _id; the API (and the React app) use id
export const ser = (d) => {
  if (!d) return d;
  const { _id, ...rest } = d;
  return { id: _id, ...rest };
};
export const serAll = (list) => list.map(ser);

export const now = () => new Date().toISOString();
export const normBadge = (b) => String(b || '').trim().toLowerCase();
export const str = (v) => (v === undefined || v === null ? '' : String(v).trim());

export const MEALS = ['breakfast', 'lunch', 'dinner'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = (s) => ISO_DATE.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
export const r2 = (n) => Math.round(n * 100) / 100;

export function posNum(v, label = 'Value') {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, `${label} must be a number greater than 0`);
  return Math.round(n * 100) / 100;
}
export function posInt(v, label = 'Value') {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${label} must be a whole number greater than 0`);
  return n;
}
export function required(v, label) {
  const s = str(v);
  if (!s) throw new HttpError(400, `${label} is required`);
  return s;
}
export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const natural = (a, b, k) => String(a[k]).localeCompare(String(b[k]), undefined, { numeric: true });

// Small in-memory cache (the free tier runs a single instance). Any write clears it.
const store = new Map();
export function cached(key, ttl, fn) {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const p = Promise.resolve().then(fn).catch((e) => { store.delete(key); throw e; });
  store.set(key, { at: Date.now(), p });
  return p;
}
export const clearCache = () => store.clear();

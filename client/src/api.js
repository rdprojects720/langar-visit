// api('/entries/dispatch', { method: 'POST', body }) -> JSON from the Langar API (Express + MongoDB).
// The login token is kept in localStorage and sent with every request.
import { HttpError } from './lib/util.js';

const BASE = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const TOKEN_KEY = 'langar_token';

export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
export const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);
export const logoutLocal = () => setToken(null);

// Free hosting puts the server to sleep when idle. Waking it while the login page is open hides most of that wait.
export const warmUp = () => { if (BASE) fetch(`${BASE}/health`, { cache: 'no-store' }).catch(() => {}); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OFFLINE = 'Cannot reach the server. Check your internet connection and try again.';

async function send(url, init) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 70000); // a sleeping free server can take about a minute to wake
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function api(path, { method = 'GET', body, query } = {}) {
  if (!BASE) throw new HttpError(500, 'VITE_API_URL is not set. Add the server address to client/.env and rebuild.');
  const qs = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v]) => [k, String(v)])).toString();
  const url = `${BASE}/api${path}${qs ? `?${qs}` : ''}`;
  const token = getToken();
  const init = {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  };

  let res;
  try {
    res = await send(url, init);
  } catch {
    // A request that never reached the server is safe to repeat once (entries carry a requestId, so a repeat can never double-save)
    await sleep(1500);
    try { res = await send(url, init); } catch { throw new HttpError(0, OFFLINE); }
  }

  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') { setToken(null); onUnauthorized(); }
    throw new HttpError(res.status, (data && data.error) || (res.status >= 500 ? 'Something went wrong. Please try again.' : 'Request failed'));
  }
  if (data && typeof data.token === 'string' && path.startsWith('/auth/')) setToken(data.token);
  return data;
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

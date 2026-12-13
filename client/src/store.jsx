import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, logoutLocal, setUnauthorizedHandler } from './api.js';
import { applyTheme, DEFAULT_THEME, isHex } from './theme.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const RANK = { none: 0, view: 1, entry: 2 };
export function can(user, module, level = 'view') {
  if (!user || user.role === 'admin') return false;
  if (user.role === 'incharge') return true;
  return RANK[(user.permissions || {})[module] || 'none'] >= RANK[level];
}

const THEME_KEY = 'langar_theme';
const loadLocalTheme = () => { try { const t = JSON.parse(localStorage.getItem(THEME_KEY)); return t && isHex(t.c1) && isHex(t.c2) ? t : null; } catch { return null; } };
applyTheme(loadLocalTheme() || DEFAULT_THEME); // theme is applied before first paint, even on the login page

// Entry date for the Dispatch block: picked once, then kept for every entry until the user changes it.
// Remembered per programme and always kept inside the programme's date range.
const todayLocal = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
const clampDate = (d, p) => (!p || !p.startDate || !p.endDate ? d : d < p.startDate ? p.startDate : d > p.endDate ? p.endDate : d);
const dateKey = (id) => `langar_entry_date_${id}`;
const readDate = (id) => { try { return localStorage.getItem(dateKey(id)); } catch { return null; } };
const writeDate = (id, d) => { try { localStorage.setItem(dateKey(id), d); } catch { /* ignore */ } };

const defaultMeal = () => {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner';
};

export function Provider({ children }) {
  const [state, setState] = useState({ user: null, center: null, programme: null, personal: false, centerProgramme: null, loading: true });
  const [, bump] = useState(0);
  const [meal, setMealState] = useState(localStorage.getItem('langar_meal') || defaultMeal());
  const [toast, setToast] = useState(null);
  const [theme, setThemeState] = useState(loadLocalTheme() || DEFAULT_THEME);

  // Changing theme applies instantly, is remembered on this device and saved to the user's account
  const setTheme = async (th) => {
    setThemeState(th);
    applyTheme(th);
    try { localStorage.setItem(THEME_KEY, JSON.stringify(th)); } catch { /* ignore */ }
    if (getToken()) await api('/auth/theme', { method: 'POST', body: th }).catch(() => {});
  };
  const adoptUserTheme = (u) => {
    if (u && u.theme && isHex(u.theme.c1) && isHex(u.theme.c2)) {
      setThemeState(u.theme);
      applyTheme(u.theme);
      try { localStorage.setItem(THEME_KEY, JSON.stringify(u.theme)); } catch { /* ignore */ }
    }
  };

  const setEntryDate = (d) => { if (state.programme) { writeDate(state.programme.id, clampDate(d, state.programme)); bump((n) => n + 1); } };
  // freeze the default the first time, so the date never drifts on its own
  useEffect(() => {
    const p = state.programme;
    if (p && !readDate(p.id)) { writeDate(p.id, clampDate(todayLocal(), p)); bump((n) => n + 1); }
  }, [state.programme?.id]); // eslint-disable-line
  const entryDate = state.programme ? clampDate(readDate(state.programme.id) || todayLocal(), state.programme) : todayLocal();
  const setMeal = (m) => { localStorage.setItem('langar_meal', m); setMealState(m); };
  const notify = useCallback((message, kind = 'ok') => {
    setToast({ message, kind, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2900 ? null : t)), 3000);
  }, []);

  const logout = useCallback(() => { logoutLocal(); setState({ user: null, center: null, programme: null, personal: false, centerProgramme: null, loading: false }); }, []);
  const refresh = useCallback(async () => {
    const s = await api('/auth/me');
    adoptUserTheme(s.user);
    setState({ user: s.user, center: s.center, programme: s.programme, personal: !!s.personal, centerProgramme: s.centerProgramme || null, loading: false });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    // A saved login token means we only need to load the profile; no token means show the login page
    if (getToken()) refresh().catch((e) => { if (e.status === 401 || e.status === 403) logout(); else setState((s) => ({ ...s, user: null, loading: false })); });
    else setState((s) => ({ ...s, user: null, loading: false }));
  }, [logout, refresh]);

  const login = async (loginId, password) => {
    const s = await api('/auth/login', { method: 'POST', body: { login: loginId, password } }); // api() keeps the token
    adoptUserTheme(s.user);
    setState({ user: s.user, center: s.center, programme: s.programme, personal: !!s.personal, centerProgramme: s.centerProgramme || null, loading: false });
  };

  return (
    <Ctx.Provider value={{ ...state, theme, setTheme, meal, setMeal, entryDate, setEntryDate, login, logout, refresh, notify, toast, can: (m, l) => can(state.user, m, l) }}>
      {children}
    </Ctx.Provider>
  );
}

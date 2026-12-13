// Theme engine: a theme is just two colours (gradient start / end). Everything else is derived.
export const PRESETS = [
  { id: 'saffron', name: 'Saffron', c1: '#ea580c', c2: '#fbab1d' },
  { id: 'ocean', name: 'Ocean', c1: '#1d4ed8', c2: '#06b6d4' },
  { id: 'emerald', name: 'Emerald', c1: '#047857', c2: '#34d399' },
  { id: 'royal', name: 'Royal', c1: '#6d28d9', c2: '#ec4899' },
  { id: 'rose', name: 'Rose', c1: '#be123c', c2: '#fb7185' },
  { id: 'sunset', name: 'Sunset', c1: '#dc2626', c2: '#f59e0b' },
  { id: 'teal', name: 'Teal', c1: '#0f766e', c2: '#2dd4bf' },
  { id: 'indigo', name: 'Indigo', c1: '#4338ca', c2: '#818cf8' },
  { id: 'forest', name: 'Forest', c1: '#166534', c2: '#a3e635' },
  { id: 'midnight', name: 'Midnight', c1: '#1e293b', c2: '#64748b' },
];
export const DEFAULT_THEME = PRESETS[0];

const HEX = /^#[0-9a-fA-F]{6}$/;
export const isHex = (s) => HEX.test(String(s || ''));

const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = toRgb(a); const y = toRgb(b); return toHex(x.map((v, i) => v * (1 - t) + y[i] * t)); };
const lum = (h) => { const [r, g, b] = toRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// keep gradient colours dark enough for white text
const deepen = (h, maxL) => { let c = h; for (let i = 0; i < 12 && lum(c) > maxL; i++) c = mix(c, '#000000', 0.12); return c; };

export function buildVars(theme) {
  const t = theme && isHex(theme.c1) && isHex(theme.c2) ? theme : DEFAULT_THEME;
  const c1 = deepen(t.c1, 0.3);
  const c2 = deepen(t.c2, 0.45);
  const midc = mix(c1, c2, 0.5);
  return {
    '--brand': c1,
    '--brand-2': c2,
    '--brand-dark': mix(c1, '#000000', 0.25),
    '--brand-soft': mix(c1, '#ffffff', 0.9),
    '--grad': `linear-gradient(135deg, ${c1} 0%, ${midc} 55%, ${c2} 100%)`,
    '--bg': mix(c1, '#ffffff', 0.965),
    '--bg-accent': mix(c2, '#ffffff', 0.8),
    '--line': mix(c1, '#ffffff', 0.86),
    '--seg': mix(c1, '#ffffff', 0.89),
    '--press': mix(c1, '#ffffff', 0.78),
    '--glow': toRgb(c1).join(','),
    meta: c1,
  };
}

export function applyTheme(theme) {
  const vars = buildVars(theme);
  const root = document.documentElement;
  Object.entries(vars).forEach(([k, v]) => { if (k.startsWith('--')) root.style.setProperty(k, v); });
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', vars.meta);
}

export const sameTheme = (a, b) => a && b && a.c1?.toLowerCase() === b.c1?.toLowerCase() && a.c2?.toLowerCase() === b.c2?.toLowerCase();
export const gradientCss = (t) => `linear-gradient(135deg, ${t.c1}, ${t.c2})`;

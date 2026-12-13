import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { num } from './ui.jsx';

// Fixed colours per container type (never re-assigned by rank). Checked for colour-blind separation;
// every chart also prints its numbers (legend / labels), so colour is never the only signal.
export const KIND_COLOR = {
  parsada_box: '#2a78d6', parsada_trolley: '#eb6834', dal_rehri: '#1baf7a', sabji_container: '#eda100', rice_trolley: '#e87ba4',
};
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const OTHER = '#9a9a94';

// Donut / pie. data: [{ label, value, color }]. Slices are separated by a small gap; the centre shows the total.
export function Donut({ data, size = 150, thickness = 26, center, sub, title }) {
  const items = data.filter((d) => d.value > 0);
  const total = items.reduce((a, d) => a + d.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = items.length > 1 ? 3 : 0;
  const reduce = useReducedMotion();
  let offset = 0;
  return (
    <svg className="donut" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title || 'Chart'}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line, #eee)" strokeWidth={thickness} opacity={total ? 0 : 1} />
      {items.map((d) => {
        const len = Math.max((d.value / total) * c - gap, 0.5);
        const el = (
          <motion.circle key={d.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color} strokeWidth={thickness}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            initial={reduce ? false : { strokeDasharray: `0 ${c}`, strokeDashoffset: -offset }}
            animate={{ strokeDasharray: `${len} ${c - len}`, strokeDashoffset: -offset }}
            transition={{ duration: reduce ? 0 : 0.9, ease: 'easeOut' }}>
            <title>{`${d.label}: ${num(d.value)} (${Math.round((d.value / total) * 100)}%)`}</title>
          </motion.circle>
        );
        offset += (d.value / total) * c;
        return el;
      })}
      <text x="50%" y={sub ? '47%' : '52%'} textAnchor="middle" className="donut-n">{center ?? num(total)}</text>
      {sub && <text x="50%" y="63%" textAnchor="middle" className="donut-s">{sub}</text>}
    </svg>
  );
}

// Legend that also prints the value and share, so the chart can be read without colour
export function Legend({ data, unit = '' }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <ul className="legend">
      {data.map((d) => (
        <li key={d.label}>
          <span className="sw" style={{ background: d.color }} />
          <span className="grow">{d.label}</span>
          <b>{num(d.value)}{unit}</b>
          <span className="muted pct">{total ? Math.round((d.value / total) * 100) : 0}%</span>
        </li>
      ))}
    </ul>
  );
}

// Donut + legend side by side (stacked on a narrow phone)
export function DonutBlock({ data, center, sub, unit, title, size }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return <div className="muted center" style={{ padding: 12 }}>Nothing yet</div>;
  return (
    <div className="donutblock">
      <Donut data={data} center={center} sub={sub} title={title} size={size} />
      <Legend data={data} unit={unit} />
    </div>
  );
}

// Progress bar against a maximum. Turns red with a warning icon and text when it goes over.
export function Meter({ label, value, max, unit = '', color = 'var(--brand)' }) {
  const reduce = useReducedMotion();
  const has = max > 0;
  const pct = has ? Math.min((value / max) * 100, 100) : 0;
  const over = has && value > max;
  return (
    <div className="meter">
      <div className="row between">
        <span>{label}</span>
        <b className={over ? 'over' : ''}>{num(value)}{unit}{has ? <span className="muted"> / {num(max)}{unit}</span> : <span className="muted"> · no limit set</span>}</b>
      </div>
      <div className="track" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={has ? max : undefined}>
        <motion.span className="fill" style={{ background: over ? '#d03b3b' : color }} initial={reduce ? false : { width: 0 }} animate={{ width: `${has ? pct : 0}%` }} transition={{ duration: reduce ? 0 : 0.8, ease: 'easeOut' }} />
      </div>
      {over && <motion.div className="overmsg" initial={reduce ? false : { x: -6, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 12 }}><AlertTriangle size={14} /> Over the maximum by {num(value - max)}{unit}</motion.div>}
      {has && !over && <div className="muted small">{Math.round((value / max) * 100)}% full</div>}
      <div className="mrow">
        <span>Max <b>{has ? num(max) : '-'}</b></span>
        <span>Actual <b>{num(value)}</b></span>
        <span className={over ? 'over' : ''}>{over ? 'Extra' : 'Left'} <b>{has ? num(Math.round(Math.abs(max - value) * 100) / 100) : '-'}</b></span>
      </div>
    </div>
  );
}

// Horizontal bars (one series): [{ label, value }]
export function Bars({ data, unit = '', color = 'var(--brand)' }) {
  const reduce = useReducedMotion();
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="hbars">
      {data.map((d) => (
        <div className="hbar" key={d.label}>
          <span className="lbl">{d.label}</span>
          <span className="bar"><motion.span style={{ background: color }} initial={reduce ? false : { width: 0 }} animate={{ width: `${(d.value / max) * 100}%` }} transition={{ duration: reduce ? 0 : 0.7, ease: 'easeOut' }} /></span>
          <b>{num(d.value)}{unit}</b>
        </div>
      ))}
    </div>
  );
}

export const plotSlices = (plots) => {
  const withItems = plots.filter((p) => p.total > 0);
  const top = withItems.slice(0, 7).map((p, i) => ({ label: `Plot ${p.plotNo}`, value: p.total, color: SERIES[i] }));
  const rest = withItems.slice(7).reduce((a, p) => a + p.total, 0);
  return rest ? [...top, { label: 'Other plots', value: rest, color: OTHER }] : top;
};

// ---------- more chart types ----------
const fmtShort = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : num(n));

// Vertical columns. data: [{ label, value, color?, max? }]. If max is given a tick marks the limit and a column over it turns red.
export function Columns({ data, unit = '', color = 'var(--brand)', height = 190 }) {
  const reduce = useReducedMotion();
  if (!data.length) return null;
  const top = Math.max(...data.map((d) => Math.max(d.value, d.max || 0)), 1);
  const W = Math.max(data.length * 56, 280);
  const pad = { l: 8, r: 8, t: 22, b: 36 };
  const bw = Math.min(34, (W - pad.l - pad.r) / data.length - 10);
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - v / top);
  return (
    <div className="chartscroll">
      <svg width="100%" style={{ minWidth: W }} viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Column chart">
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="var(--line, #ddd)" />
        {data.map((d, i) => {
          const cx = pad.l + ((W - pad.l - pad.r) / data.length) * (i + 0.5);
          const over = d.max > 0 && d.value > d.max;
          const h = Math.max(y(0) - y(d.value), d.value > 0 ? 2 : 0);
          return (
            <g key={d.label}>
              <motion.rect x={cx - bw / 2} width={bw} rx={5} fill={over ? '#d03b3b' : d.color || color}
                initial={reduce ? false : { y: y(0), height: 0 }} animate={{ y: y(0) - h, height: h }} transition={{ duration: reduce ? 0 : 0.7, ease: 'easeOut' }}><title>{`${d.label}: ${num(d.value)}${unit}${d.max ? ` (limit ${num(d.max)}${unit})` : ''}`}</title></motion.rect>
              {d.max > 0 && <line x1={cx - bw / 2 - 4} x2={cx + bw / 2 + 4} y1={y(d.max)} y2={y(d.max)} stroke="#222" strokeWidth="2.5" strokeDasharray="4 2" />}
              <text x={cx} y={y(d.value) - 5} textAnchor="middle" className="ch-val" fill={over ? '#d03b3b' : undefined}>{fmtShort(d.value)}</text>
              <text x={cx} y={height - 18} textAnchor="middle" className="ch-lbl">{String(d.label).length > 9 ? `${String(d.label).slice(0, 8)}…` : d.label}</text>
            </g>
          );
        })}
      </svg>
      {data.some((d) => d.max > 0) && <div className="muted small">Dashed line = maximum set for that plot. Red = over the maximum.</div>}
    </div>
  );
}

// Max parsada boxes and max dal rehri each plot can take (solid = max, dark fill = at the plot now)
export function PlotMaxChart({ plots, height = 220 }) {
  const reduce = useReducedMotion();
  const series = [
    { key: 'box', name: 'Max parsada boxes', max: (p) => p.maxParsadaBoxes, now: (p) => p.parsadaBoxesHere, color: KIND_COLOR.parsada_box },
    { key: 'rehri', name: 'Max dal rehri', max: (p) => p.maxDalRehriCalc, now: (p) => p.dalRehri, color: KIND_COLOR.dal_rehri },
  ];
  const top = Math.max(...plots.flatMap((p) => series.map((s) => Math.max(s.max(p) || 0, s.now(p) || 0))), 1);
  const slot = 92, W = Math.max(plots.length * slot, 280);
  const pad = { t: 24, b: 36, l: 8, r: 8 };
  const bw = 28;
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - v / top);
  return (
    <div className="chartscroll">
      <div className="row" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 4 }}>
        {series.map((s) => <span key={s.key} className="small"><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: s.color, opacity: 0.35, marginRight: 5 }} />{s.name}</span>)}
        <span className="small muted">Dark fill = at the plot now</span>
      </div>
      <svg width="100%" style={{ minWidth: W }} viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Maximum parsada boxes and dal rehri per plot">
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="var(--line, #ddd)" />
        {plots.map((p, i) => {
          const cx = pad.l + slot * i + slot / 2;
          return (
            <g key={p.id}>
              {series.map((s, j) => {
                const mx = s.max(p), now = s.now(p) || 0;
                const x = cx + (j ? 3 : -bw - 3);
                const hm = mx ? y(0) - y(mx) : 0, hn = y(0) - y(Math.min(now, mx || now));
                return (
                  <g key={s.key}>
                    {mx ? <motion.rect x={x} width={bw} rx={5} fill={s.color} opacity={0.35} initial={reduce ? false : { y: y(0), height: 0 }} animate={{ y: y(0) - hm, height: hm }} transition={{ duration: reduce ? 0 : 0.7, ease: 'easeOut' }}><title>{`Plot ${p.plotNo} · ${s.name}: ${num(mx)} (now ${num(now)})`}</title></motion.rect> : null}
                    {hn > 0 && <rect x={x} width={bw} rx={5} y={y(0) - hn} height={hn} fill={s.color} />}
                    <text x={x + bw / 2} y={(mx ? y(mx) : y(0)) - 5} textAnchor="middle" className="ch-val">{mx ? num(mx) : '-'}</text>
                  </g>
                );
              })}
              <text x={cx} y={height - 16} textAnchor="middle" className="ch-lbl">Plot {String(p.plotNo).length > 6 ? `${String(p.plotNo).slice(0, 5)}…` : p.plotNo}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Line / area trend. labels: [x labels]; series: [{ name, color, values }]
export function LineChart({ labels, series, unit = '', height = 200 }) {
  const reduce = useReducedMotion();
  if (!labels.length) return null;
  const top = Math.max(...series.flatMap((s) => s.values), 1);
  const W = Math.max(labels.length * 52, 300);
  const pad = { l: 34, r: 12, t: 16, b: 34 };
  const x = (i) => pad.l + (labels.length === 1 ? (W - pad.l - pad.r) / 2 : ((W - pad.l - pad.r) * i) / (labels.length - 1));
  const y = (v) => pad.t + (height - pad.t - pad.b) * (1 - v / top);
  const ticks = [0, top / 2, top];
  return (
    <div className="chartscroll">
      <svg width="100%" style={{ minWidth: W }} viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Line chart">
        {ticks.map((t) => (
          <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line, #e5e5e5)" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="ch-lbl">{fmtShort(Math.round(t))}</text></g>
        ))}
        {series.map((s) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
          return (
            <g key={s.name}>
              <polygon points={`${x(0)},${y(0)} ${pts} ${x(labels.length - 1)},${y(0)}`} fill={s.color} opacity="0.12" />
              <motion.polyline points={pts} fill="none" stroke={s.color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : 1 }} />
              {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="4" fill="#fff" stroke={s.color} strokeWidth="2.5"><title>{`${s.name} · ${labels[i]}: ${num(v)}${unit}`}</title></circle>)}
            </g>
          );
        })}
        {labels.map((l, i) => <text key={i} x={x(i)} y={height - 12} textAnchor="middle" className="ch-lbl">{l}</text>)}
      </svg>
      {series.length > 1 && <ul className="legend inline">{series.map((s) => <li key={s.name}><span className="sw" style={{ background: s.color }} />{s.name}</li>)}</ul>}
    </div>
  );
}

// Horizontal stacked bars. rows: [{ label, parts: [{ label, value, color }] }]
export function StackedBars({ rows, unit = '' }) {
  const reduce = useReducedMotion();
  const max = Math.max(...rows.map((r) => r.parts.reduce((a, p) => a + p.value, 0)), 1);
  const keys = [...new Map(rows.flatMap((r) => r.parts).map((p) => [p.label, p.color])).entries()];
  return (
    <div>
      <div className="hbars">
        {rows.map((r) => {
          const total = r.parts.reduce((a, p) => a + p.value, 0);
          return (
            <div className="hbar" key={r.label}>
              <span className="lbl">{r.label}</span>
              <span className="bar stack">
                {r.parts.filter((p) => p.value > 0).map((p) => (
                  <motion.span key={p.label} style={{ background: p.color }} title={`${p.label}: ${num(p.value)}${unit}`} initial={reduce ? false : { width: 0 }} animate={{ width: `${(p.value / max) * 100}%` }} transition={{ duration: reduce ? 0 : 0.7, ease: 'easeOut' }} />
                ))}
              </span>
              <b>{num(total)}{unit}</b>
            </div>
          );
        })}
      </div>
      <ul className="legend inline">{keys.map(([l, c]) => <li key={l}><span className="sw" style={{ background: c }} />{l}</li>)}</ul>
    </div>
  );
}

// ---------- plot limit check (shared by Dashboard and Reports) ----------
// 'over' = above a maximum, 'near' = 90% or more of one, 'ok', 'none' = no maximum set
export function plotCheck(p) {
  const checks = [
    p.maxParsadaBoxes != null
      ? { key: 'parsada', label: 'Parsada boxes', unit: 'boxes', value: p.parsadaBoxesHere || 0, max: p.maxParsadaBoxes }
      : { key: 'parsada', label: 'Parsada', unit: 'parsada', value: p.parsadaQty || 0, max: p.maxParsada },
    { key: 'dal', label: 'Dal Rehri', unit: 'rehri', value: p.dalRehri || 0, max: p.maxDalRehriCalc ?? p.maxDalRehri },
  ];
  const limited = checks.filter((c) => c.max > 0);
  const over = limited.filter((c) => c.value > c.max).map((c) => ({ ...c, by: c.value - c.max }));
  const near = limited.filter((c) => c.value <= c.max && c.value >= c.max * 0.9);
  const level = over.length ? 'over' : near.length ? 'near' : limited.length ? 'ok' : 'none';
  return { checks, over, near, level };
}
export const LEVEL_TEXT = { over: 'OVER LIMIT', near: 'Almost full', ok: 'Within limit', none: 'No limit set' };

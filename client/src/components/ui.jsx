import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Minus, Plus, Sun, Sunrise, Moon, X, Undo2, Clock, Wheat, Flame, CookingPot, Truck, Building2, ArrowLeftRight, PackageOpen, PackageCheck, Layers, CheckCircle2, Archive, ChevronRight, ChevronLeft, RotateCcw, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../store.jsx';
import { api } from '../api.js';
import { CountUp } from './motion.jsx';

export const MEALS = [
  { value: 'breakfast', label: 'Breakfast', icon: <Sunrise size={20} /> },
  { value: 'lunch', label: 'Lunch', icon: <Sun size={20} /> },
  { value: 'dinner', label: 'Dinner', icon: <Moon size={20} /> },
];

export const KIND = {
  parsada_box: 'Parsada Box',
  parsada_trolley: 'Parsada Trolley',
  dal_rehri: 'Dal Rehri',
  sabji_container: 'Sabji Container',
  rice_trolley: 'Rice Trolley',
};
export const fmtDate = (iso, withYear) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }) : '');
export const fmtRange = (p) => (p && p.startDate && p.endDate ? `${fmtDate(p.startDate)} – ${fmtDate(p.endDate, true)}` : '');
export const todayStr = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the device's time zone
// containers are never added together across types: "2 Parsada Box · 3 Dal Rehri"
export const countsByKind = (list) => list.reduce((a, c) => ((a[c.kind] = (a[c.kind] || 0) + 1), a), {});
export const kindText = (counts, empty = 'none') => Object.entries(KIND).filter(([k]) => counts?.[k] > 0).map(([k, l]) => `${counts[k]} ${l}`).join(' · ') || empty;

export const num = (n) => (n === undefined || n === null ? '0' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 }));

export function Spinner() {
  return <div className="empty"><Loader2 className="spin" /></div>;
}

export function Chips({ options, value, onChange, cols, multi, row }) {
  const isOn = (v) => (multi ? (value || []).includes(v) : value === v);
  const click = (v) => {
    if (!multi) return onChange(v);
    const cur = value || [];
    onChange(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  };
  return (
    <div className={`chips ${cols ? 'c' + cols : ''} ${row ? 'row-scroll' : ''}`}>
      {options.map((o) => (
        <button key={o.value} type="button" disabled={o.disabled} className={`chip ${isOn(o.value) ? 'on' : ''}`} onClick={() => click(o.value)}>
          {o.icon}
          <span>{o.label}</span>
          {o.sub && <small>{o.sub}</small>}
        </button>
      ))}
    </div>
  );
}

// Tabs: one swipeable row. The selected tab is scrolled into view, and a fade shows when more tabs are off-screen
export function Segmented({ options, value, onChange }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = () => {
    const el = ref.current;
    if (el) setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = ref.current;
    const on = el?.querySelector('button.on');
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
    measure();
  }, [value, options.length]);
  useEffect(() => { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }, []);
  return (
    <div className={`segwrap ${edge.l ? 'fade-l' : ''} ${edge.r ? 'fade-r' : ''}`}>
      <div className="seg" ref={ref} onScroll={measure}>
        {options.map((o) => (
          <button key={o.value} type="button" className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
            {o.icon}{o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// Big +/- number entry with quick-pick presets (less typing)
export function Stepper({ label, value, onChange, step = 1, min = 0, max, unit, presets, hint }) {
  const v = value === '' || value === undefined ? 0 : Number(value);
  const clamp = (n) => Math.max(min, max !== undefined ? Math.min(max, n) : n);
  const set = (n) => onChange(Math.round(clamp(n) * 100) / 100);
  return (
    <div className="field">
      {label && <span className="lbl">{label}{unit ? ` (${unit})` : ''}</span>}
      <div className="stepper">
        <button type="button" className="pm" onClick={() => set(v - step)} aria-label="less"><Minus /></button>
        <input className="num" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value === '' ? '' : e.target.value.replace(/[^0-9.]/g, ''))} />
        <button type="button" className="pm" onClick={() => set(v + step)} aria-label="more"><Plus /></button>
      </div>
      {presets && (
        <div className="presets">
          {presets.map((p) => (
            <button type="button" key={p} className={Number(value) === p ? 'on' : ''} onClick={() => set(p)}>{p}</button>
          ))}
        </div>
      )}
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      {label && <span className="lbl">{label}</span>}
      {children}
      {hint && <div className="hint">{hint}</div>}
    </label>
  );
}
export const TextInput = (p) => <input className="input" {...p} />;
export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="pwbox">
      <input className="input" {...props} type={show ? 'text' : 'password'} />
      <button type="button" className="pweye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} tabIndex={-1}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
    </div>
  );
}

export function Btn({ busy, children, kind = '', block = true, ...rest }) {
  return (
    <button type="button" className={`btn ${kind} ${block ? 'block' : ''}`} disabled={busy || rest.disabled} {...rest}>
      {busy ? <Loader2 className="spin" size={20} /> : children}
    </button>
  );
}

export function Card({ title, icon, children, right }) {
  return (
    <section className="card">
      {(title || right) && (
        <h2 style={{ justifyContent: 'space-between' }}>
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{icon && <span className="hico">{icon}</span>}{title}</span>{right}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="head">
          <button type="button" className="backbtn" onClick={onClose}><ArrowLeft size={20} /> Back</button>
          <h2>{title}</h2>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return <div className={`toast ${toast.kind === 'err' ? 'err' : ''}`}>{toast.kind === 'err' ? <X size={18} /> : <Check size={18} />}{toast.message}</div>;
}

export const Stat = ({ label, value, unit, neg }) => (
  <div className={`stat ${neg ? 'neg' : ''}`}><b>{typeof value === 'number' ? <CountUp value={value} /> : num(value)}{unit ? <small style={{ fontSize: '0.8rem', fontWeight: 400 }}> {unit}</small> : null}</b><span>{label}</span></div>
);

export const Empty = ({ children }) => <div className="empty">{children}</div>;

// Meal selector: used on the Dispatch screen only
export function MealBar() {
  const { meal, setMeal } = useApp();
  return (
    <div className="mealbar">
      <Segmented options={MEALS} value={meal} onChange={setMeal} />
    </div>
  );
}

// Generic entry submitter. Meal type and entry date are sent only where they apply (Dispatch block).
export function useSubmit(type, onDone, opts = {}) {
  const { meal, entryDate, notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [rid, setRid] = useState(() => crypto.randomUUID?.() || String(Math.random()));
  const submit = async (body, okMsg = 'Saved') => {
    setBusy(true);
    try {
      const e = await api(`/entries/${type}`, { method: 'POST', body: { ...body, ...(opts.meal ? { mealType: meal } : {}), ...(opts.date ? { entryDate } : {}), requestId: rid } });
      setRid(crypto.randomUUID?.() || String(Math.random()));
      notify(okMsg);
      onDone && onDone(e);
      return e;
    } catch (err) {
      notify(err.message, 'err');
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { submit, busy };
}

const TYPE_TEXT = {
  atta_receive: (d) => `Atta received ${num(d.kg)} Kg`,
  atta_to_ghan: (d) => `Atta sent for ghan ${num(d.kg)} Kg`,
  ghan_made: (d) => `Ghan made ${d.count} × ${d.size} Kg${d.attaKg ? ` (atta ${num(d.attaKg)} Kg)` : ''}`,
  box_packed: (d) => `${d.count} ${KIND[d.container]} packed (${num(d.totalQty)} parsada)`,
  kadhav_cook: (d) => `${d.label}: cooking ${d.item === 'dal' ? 'Dal' : 'Sabji'} ${num(d.qtyKg)} Kg`,
  boiler_cook: (d) => `${d.label}: cooking rice ${num(d.qtyKg)} Kg`,
  cook_done: (d) => `${d.label}: cooking done`,
  batch_close: (d) => `${d.label}: closed (${num(d.leftoverKg)} Kg left over)`,
  kadhav_transfer: (d) => `${d.count} ${KIND[d.kind]} filled (${num(d.totalKg)} Kg) from ${d.batchLabel}`,
  rice_transfer: (d) => (d.trolleys ? `Rice to ${d.trolleys.length} trolley(s) (${num(d.totalKg)} Kg)` : `${d.count} Rice Trolley × ${num(d.kgEach)} Kg (${num(d.totalKg)} Kg) from ${d.batchLabel}`),
  dispatch: (d, e) => `${d.containers.length} sent to Plot ${d.plotNo}${e.mealType ? ` · ${e.mealType.charAt(0).toUpperCase()}${e.mealType.slice(1)}` : ''}`,
  plot_transfer: (d) => `${d.moves.length} moved to Plot ${d.toPlotNo}`,
  container_close: (d) => `${d.containers.length} marked empty`,
  container_return: (d) => `${d.containers.length} returned from ${[...new Set(d.containers.map((c) => `Plot ${c.plotNo}`))].join(', ')} (${d.condition === 'with_food' ? 'still has food' : 'empty'})`,
  dept_transfer: (d) => `${num(d.sangatCount)} sangat meals to ${d.departmentName}`,
};
export const entryText = (e) => (TYPE_TEXT[e.type] ? TYPE_TEXT[e.type](e.data, e) : e.type);
const DISPATCH_BLOCK = ['dispatch', 'plot_transfer', 'container_close', 'container_return'];

export const TYPE_META = {
  atta_receive: { icon: Wheat, tone: 'amber' }, atta_to_ghan: { icon: Wheat, tone: 'amber' }, ghan_made: { icon: Layers, tone: 'amber' }, box_packed: { icon: PackageCheck, tone: 'amber' },
  kadhav_cook: { icon: Flame, tone: 'red' }, kadhav_transfer: { icon: Flame, tone: 'red' },
  boiler_cook: { icon: CookingPot, tone: 'teal' }, rice_transfer: { icon: CookingPot, tone: 'teal' },
  cook_done: { icon: CheckCircle2, tone: 'green' }, batch_close: { icon: Archive, tone: 'slate' },
  dispatch: { icon: Truck, tone: 'blue' }, plot_transfer: { icon: ArrowLeftRight, tone: 'blue' }, container_close: { icon: PackageOpen, tone: 'blue' }, container_return: { icon: RotateCcw, tone: 'blue' },
  dept_transfer: { icon: Building2, tone: 'purple' },
};
export const TONE_VARS = {
  amber: ['#d97706', '#fef3c7'], red: ['#dc2626', '#fee2e2'], teal: ['#0d9488', '#ccfbf1'], blue: ['#2563eb', '#dbeafe'],
  purple: ['#7c3aed', '#ede9fe'], green: ['#16a34a', '#dcfce7'], slate: ['#475569', '#e2e8f0'],
};

export function EntryRow({ e, onUndo, canUndo }) {
  const m = TYPE_META[e.type] || { icon: Clock, tone: 'slate' };
  const Icon = m.icon;
  const [t, ts] = TONE_VARS[m.tone];
  return (
    <div className="item">
      <span className="dot" style={{ '--t': t, '--ts': ts }}><Icon size={20} /></span>
      <div className="grow">
        <b>{entryText(e)}</b>
        <span className="muted">{DISPATCH_BLOCK.includes(e.type) && e.entryDate ? `${fmtDate(e.entryDate)} · ` : ''}{e.mealType ? `${e.mealType} · ` : ''}{new Date(e.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {e.createdByName}</span>
      </div>
      {canUndo && <button className="link" onClick={() => onUndo(e)} aria-label="undo"><Undo2 size={20} /></button>}
    </div>
  );
}

// Recent entries (current programme) with undo and a link to the full listing
export function RecentEntries({ types, refreshKey, onChange, module }) {
  const { notify, user } = useApp();
  const [list, setList] = useState(null);
  const load = () => api('/entries', { query: { type: types.join(','), limit: 8 } }).then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, [refreshKey]); // eslint-disable-line
  const undo = async (e) => {
    if (!window.confirm('Undo this entry?')) return;
    try {
      await api(`/entries/${e.id}`, { method: 'DELETE' });
      notify('Entry undone');
      load();
      onChange && onChange();
    } catch (err) { notify(err.message, 'err'); }
  };
  if (!list) return null;
  return (
    <Card title="Recent entries" icon={<Clock size={18} />}
      right={module ? <Link className="link" to={`/records?module=${module}`}>View all <ChevronRight size={16} /></Link> : null}>
      {!list.length ? <Empty>No entries yet in this programme</Empty> : (
        <div className="list">
          {list.map((e) => <EntryRow key={e.id} e={e} onUndo={undo} canUndo={user.role === 'incharge' || e.createdBy === user.id} />)}
        </div>
      )}
    </Card>
  );
}

export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const reload = () => fn().then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message));
  useEffect(() => { reload(); }, deps); // eslint-disable-line
  return { data, err, reload, setData };
}

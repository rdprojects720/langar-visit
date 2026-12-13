import React, { useState } from 'react';
import { CalendarCheck, Flame, MapPin, CookingPot, ShoppingCart, Package, Users, Plus, Pencil, Trash2, UserPlus, KeyRound, CheckCircle2, Ban, FileSpreadsheet, Eraser, AlertCircle } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import ProgrammePicker from '../components/ProgrammePicker.jsx';
import ImportModal from '../components/ImportModal.jsx';
import { Btn, Card, Empty, Field, Modal, Segmented, Spinner, Stepper, TextInput, useLoad, num, Chips, fmtRange } from '../components/ui.jsx';

const SECTIONS = [
  { value: 'programmes', label: 'Programmes', icon: <CalendarCheck size={18} /> },
  { value: 'kadhavs', label: 'Kadhavs', icon: <Flame size={18} /> },
  { value: 'plots', label: 'Plots', icon: <MapPin size={18} /> },
  { value: 'bulk', label: 'Boxes, Trolleys & Boilers', icon: <Package size={18} /> },
  { value: 'sewadars', label: 'Sewadars', icon: <Users size={18} /> },
];

const RESOURCES = {
  programmes: {
    noun: 'Visit Programme',
    fields: [{ key: 'name', label: 'Programme name', type: 'text' }, { key: 'startDate', label: 'Data entry from', type: 'date' }, { key: 'endDate', label: 'Data entry till', type: 'date' }],
    title: (i) => i.name, sub: (i) => (i.startDate ? fmtRange(i) : 'No dates set. Edit to add the date range'),
    importCols: [
      { key: 'name', label: 'Programme name', required: true, example: ['Diwali Visit', 'Winter Visit'], aliases: ['name', 'programme', 'visit'] },
      { key: 'startDate', label: 'From date', required: true, example: ['2026-11-01', '2026-12-20'], aliases: ['from', 'start', 'startdate', 'dataentryfrom'] },
      { key: 'endDate', label: 'To date', required: true, example: ['2026-11-05', '2026-12-25'], aliases: ['to', 'end', 'enddate', 'till', 'dataentrytill'] },
    ],
    notes: 'Dates can be real Excel dates or written like 01/11/2026 (day/month/year).',
  },
  kadhavs: { noun: 'Kadhav', fields: [{ key: 'kadhavNo', label: 'Kadhav No', type: 'text' }, { key: 'capacityKg', label: 'Capacity', unit: 'Kg', type: 'num', step: 10, presets: [50, 100, 150, 200, 300] }], title: (i) => `Kadhav ${i.kadhavNo}`, sub: (i) => `${num(i.capacityKg)} Kg`,
    importCols: [{ key: 'kadhavNo', label: 'Kadhav No', required: true, example: ['1', '2'], aliases: ['no', 'number', 'kadhav'] }, { key: 'capacityKg', label: 'Capacity (Kg)', required: true, example: [100, 150], aliases: ['capacity', 'kg'] }] },
  plots: { noun: 'Plot', fields: [{ key: 'plotNo', label: 'Plot No', type: 'text' }, { key: 'capacity', label: 'Sangat capacity', type: 'num', step: 100, presets: [500, 1000, 2000, 3000, 5000] },
      { key: 'maxParsada', label: 'Maximum Parsada the plot can take', hint: '0 = no limit', type: 'num', step: 100, presets: [1000, 2000, 3000, 5000] },
      { key: 'maxDalRehri', label: 'Maximum Dal Rehri the plot can take', hint: '0 = no limit. Blank = sangat capacity ÷ 3,000, rounded up to a whole or half rehri', type: 'num', step: 0.5, presets: [2, 2.5, 4, 6, 8, 10] }],
    title: (i) => `Plot ${i.plotNo}`, sub: (i) => `${num(i.capacity)} sangat${i.maxParsada ? ` · max ${num(i.maxParsada)} parsada` : ''}${i.maxDalRehri ? ` · max ${i.maxDalRehri} dal rehri` : ''}`,
    importCols: [{ key: 'plotNo', label: 'Plot No', required: true, example: ['A', 'B'], aliases: ['no', 'number', 'plot'] }, { key: 'capacity', label: 'Sangat capacity', required: true, example: [1000, 2000], aliases: ['capacity', 'sangat'] }, { key: 'maxParsada', label: 'Max Parsada', example: [3000, 2000], aliases: ['maximumparsada', 'parsada'] }, { key: 'maxDalRehri', label: 'Max Dal Rehri', example: [6, 4], aliases: ['maximumdalrehri', 'dalrehri'] }] },
  boilers: { noun: 'Boiler', fields: [{ key: 'boilerNo', label: 'Boiler No', type: 'text' }, { key: 'capacityKg', label: 'Capacity', unit: 'Kg', type: 'num', step: 10, presets: [50, 100, 150, 200] }], title: (i) => `Boiler ${i.boilerNo}`, sub: (i) => `${num(i.capacityKg)} Kg`,
    importCols: [{ key: 'boilerNo', label: 'Boiler No', required: true, example: ['1', '2'], aliases: ['no', 'number', 'boiler'] }, { key: 'capacityKg', label: 'Capacity (Kg)', required: true, example: [80, 100], aliases: ['capacity', 'kg'] }] },
};

export default function Setup() {
  const [tab, setTab] = useState('programmes');
  return (
    <div className="stack">
      <Segmented value={tab} onChange={setTab} options={SECTIONS} />
      {RESOURCES[tab] && <Manager key={tab} resource={tab} cfg={RESOURCES[tab]} />}
      {tab === 'bulk' && <Bulk />}
      {tab === 'sewadars' && <Sewadars />}
    </div>
  );
}

function Manager({ resource, cfg }) {
  const { notify, refresh } = useApp();
  const { data, reload } = useLoad(() => api(`/master/${resource}`), [resource]);
  const [edit, setEdit] = useState(null); // {} for new
  const [pick, setPick] = useState(null); // programme chosen for switching
  const [imp, setImp] = useState(false);
  const [clr, setClr] = useState(null); // programme whose entries are being cleared
  const isProg = resource === 'programmes';

  const remove = async (i) => {
    if (!window.confirm(`Delete ${cfg.title(i)}?`)) return;
    try { await api(`/master/${resource}/${i.id}`, { method: 'DELETE' }); reload(); } catch (e) { notify(e.message, 'err'); }
  };
  return (
    <Card title={isProg ? 'Visit Programmes' : `${cfg.noun}s`} right={<span className="row"><button className="btn sm ghost" onClick={() => setImp(true)}><FileSpreadsheet size={18} /> Import</button><button className="btn sm" onClick={() => setEdit({})}><Plus size={18} /> Add</button></span>}>
      {isProg && <p className="muted" style={{ marginTop: -4 }}>Entries are saved under the <b>current</b> programme. Tap <b>Use</b> to switch it for yourself or for everyone.</p>}
      {!data ? <Spinner /> : !data.length ? <Empty>Nothing added yet</Empty> : (
        <div className="list">
          {data.map((i) => (
            <div className="item" key={i.id}>
              <div className="grow"><b>{cfg.title(i)}</b>{cfg.sub && <span className="muted">{cfg.sub(i)}</span>}{isProg && i.isCurrent && <span className="pill ok">Current</span>}</div>
              {isProg && !i.isCurrent && <button className="btn sm ghost" onClick={() => setPick(i.id)}><CheckCircle2 size={16} /> Use</button>}
              {isProg && <button className="link" onClick={() => setClr(i)} aria-label="Clear entries" title="Clear entries"><Eraser size={18} /></button>}
              <button className="link" onClick={() => setEdit(i)} aria-label="Edit"><Pencil size={18} /></button>
              <button className="link" onClick={() => remove(i)} aria-label="Delete"><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {imp && <ImportModal title={isProg ? 'Programmes' : `${cfg.noun}s`} endpoint={`/master/${resource}/import`} columns={cfg.importCols} notes={cfg.notes} onClose={() => setImp(false)} onDone={reload} />}
      {pick && <ProgrammePicker initialId={pick} onClose={() => { setPick(null); reload(); }} />}
      {clr && <ClearModal programme={clr} onClose={() => setClr(null)} />}
      {edit && <ResourceForm resource={resource} cfg={cfg} item={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Card>
  );
}

const CLEAR_OPTS = [
  ['all', 'Everything', 'All entries of this programme'],
  ['atta', 'Atta Room & Ghan', 'Atta received, ghan making'],
  ['parsada', 'Parsada Packing', 'Boxes & trolleys (also clears Dispatch)'],
  ['kadhav', 'Kadhav', 'Dal / Sabji cooking & containers (also clears Dispatch)'],
  ['boiler', 'Boiler', 'Rice cooking & trolleys (also clears Dispatch)'],
  ['dispatch', 'Dispatch', 'Send, move, return — food goes back to Ready'],
  ['dept', 'Department', 'Food given to other departments'],
];
function ClearModal({ programme, onClose }) {
  const { notify, refresh } = useApp();
  const [sel, setSel] = useState([]);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState(null);
  const toggle = (k) => { setInfo(null); setSel((s) => (k === 'all' ? (s.includes('all') ? [] : ['all']) : s.includes(k) ? s.filter((x) => x !== k) : [...s.filter((x) => x !== 'all'), k])); };
  const preview = async () => {
    setBusy(true);
    try { setInfo(await api(`/master/programmes/${programme.id}/clear-preview`, { query: { modules: sel.join(',') } })); } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  const go = async () => {
    if (!window.confirm(`Permanently delete ${info.entries} entries of "${programme.name}"? This cannot be undone. Master data (kadhavs, plots, sewadars...) is kept.`)) return;
    setBusy(true);
    try { await api(`/master/programmes/${programme.id}/clear`, { method: 'POST', body: { modules: sel } }); notify('Entries cleared'); refresh?.(); onClose(); } catch (e) { notify(e.message, 'err'); setBusy(false); }
  };
  return (
    <Modal title={`Clear entries: ${programme.name}`} onClose={onClose}>
      <div className="stack">
        <div className="banner warn"><AlertCircle /><div>Deletes the entries only. Kadhavs, plots, boilers, sewadars and other master data are not touched. This cannot be undone.</div></div>
        {CLEAR_OPTS.map(([k, t, sub]) => (
          <label key={k} className={`pick ${sel.includes(k) ? 'on' : ''}`} style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={sel.includes(k)} onChange={() => toggle(k)} style={{ width: 20, height: 20 }} />
            <span className="grow"><b>{t}</b><span className="muted">{sub}</span></span>
          </label>
        ))}
        {info && <div className="banner info"><div>Will delete <b>{info.entries}</b> entries{info.containers ? `, ${info.containers} containers` : ''}{info.batches ? `, ${info.batches} cooking batches` : ''}{info.reset ? `; ${info.reset} containers go back to Ready` : ''}.</div></div>}
        {!info
          ? <Btn busy={busy} disabled={!sel.length} onClick={preview}>Review</Btn>
          : <Btn busy={busy} kind="bad" disabled={!info.entries && !info.containers && !info.batches && !info.reset} onClick={go}><Eraser /> Clear now</Btn>}
      </div>
    </Modal>
  );
}

function ResourceForm({ resource, cfg, item, onClose, onSaved }) {
  const { notify } = useApp();
  const [f, setF] = useState(() => Object.fromEntries(cfg.fields.map((x) => [x.key, item[x.key] ?? ''])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(item.id ? `/master/${resource}/${item.id}` : `/master/${resource}`, { method: item.id ? 'PUT' : 'POST', body: f });
      onSaved();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${item.id ? 'Edit' : 'Add'} ${cfg.noun}`} onClose={onClose}>
      <div className="stack">
        {cfg.fields.map((x) => x.type === 'date'
          ? <Field key={x.key} label={x.label}><TextInput type="date" value={f[x.key]} min={x.key === 'endDate' ? f.startDate || undefined : undefined} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} /></Field>
          : x.type === 'num'
          ? <Stepper key={x.key} label={x.label} unit={x.unit} value={f[x.key]} onChange={(v) => setF({ ...f, [x.key]: v })} step={x.step} presets={x.presets} hint={x.hint} />
          : <Field key={x.key} label={x.label}><TextInput value={f[x.key]} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} autoFocus={x.key === 'name' || !x.key.endsWith('Date')} /></Field>)}
        <Btn busy={busy} onClick={save}>Save</Btn>
      </div>
    </Modal>
  );
}

function Bulk() {
  const { notify } = useApp();
  const { data, reload } = useLoad(() => api('/master/bulk'), []);
  if (!data) return <Spinner />;
  return (
    <>
      <div className="banner info">Parsada boxes, parsada trolleys, boilers and rice trolleys are not created one by one. Just enter how many you have and what one can hold.</div>
      <BulkCard type="parsadaBox" title="Parsada Box" icon={<Package size={20} />} value={data.parsadaBox} notify={notify} reload={reload} presets={[300, 600]} />
      <BulkCard type="parsadaTrolley" title="Parsada Trolley" icon={<ShoppingCart size={20} />} value={data.parsadaTrolley} notify={notify} reload={reload} presets={[1000, 2000, 3000]} />
      <BulkCard type="boiler" title="Boiler" icon={<CookingPot size={20} />} value={data.boiler} notify={notify} reload={reload} presets={[50, 100, 150, 200]} capLabel="Capacity of one boiler (Kg of rice)" step={5} />
      <BulkCard type="riceTrolley" title="Rice Trolley" icon={<ShoppingCart size={20} />} value={data.riceTrolley} notify={notify} reload={reload} presets={[40, 50, 60, 100]} capLabel="Capacity of one (Kg of rice)" step={5} />
    </>
  );
}
function BulkCard({ type, title, icon, value, notify, reload, presets, capLabel = 'Capacity of one (parsada)', step = 50 }) {
  const [count, setCount] = useState(value.count);
  const [capacity, setCapacity] = useState(value.capacity || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api(`/master/bulk/${type}`, { method: 'PUT', body: { count: Number(count), capacity: Number(capacity) } }); notify('Saved'); reload(); } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Card title={title} icon={icon}>
      <div className="stack">
        <Stepper label="Number available" value={count} onChange={setCount} />
        <Stepper label={capLabel} value={capacity} onChange={setCapacity} step={step} presets={presets} />
        <Btn busy={busy} onClick={save}>Save</Btn>
      </div>
    </Card>
  );
}

// ---------- Sewadars ----------
const PERM_MODULES = [
  ['atta', 'Atta & Ghan'], ['parsada', 'Parsada Packing'], ['kadhav', 'Kadhav'], ['boiler', 'Boiler'], ['dispatch', 'Dispatch & Transfer'],
  ['dept', 'Department Transfer'], ['dashboard', 'Full Dashboard'], ['reports', 'Reports'],
];
const SEWADAR_COLS = [
  { key: 'badgeId', label: 'Badge ID', required: true, example: ['SEW101', 'SEW102'], aliases: ['badge', 'id'] },
  { key: 'name', label: 'Name', required: true, example: ['Gurpreet Singh', 'Amrit Kaur'] },
  { key: 'email', label: 'Email', example: ['gurpreet@example.com', ''] },
  { key: 'phone', label: 'Contact no', example: ['9876543210', '9876543211'], aliases: ['phone', 'mobile', 'contact'] },
  { key: 'validUntil', label: 'Valid till', example: ['', '2026-12-31'], aliases: ['validtill', 'validuntil', 'till'] },
  ...PERM_MODULES.map(([k, label]) => ({ key: k, label, example: [k === 'atta' ? 'Entry' : '', k === 'dispatch' ? 'View' : ''], aliases: [k] })),
];
const emptyPerms = () => Object.fromEntries(PERM_MODULES.map(([k]) => [k, 'none']));

function Sewadars() {
  const { notify } = useApp();
  const [imp, setImp] = useState(false);
  const { data, reload } = useLoad(() => api('/sewadars'), []);
  const [edit, setEdit] = useState(null);
  const act = async (fn, msg) => { try { await fn(); if (msg) notify(msg); reload(); } catch (e) { notify(e.message, 'err'); } };
  return (
    <Card title="Sewadars" right={<span className="row"><button className="btn sm ghost" onClick={() => setImp(true)}><FileSpreadsheet size={18} /> Import</button><button className="btn sm" onClick={() => setEdit({})}><UserPlus size={18} /> Add</button></span>}>
      {!data ? <Spinner /> : !data.length ? <Empty>No sewadars yet</Empty> : (
        <div className="list">
          {data.map((u) => (
            <div className="item" key={u.id} style={{ flexWrap: 'wrap' }}>
              <div className="grow">
                <b>{u.name} <span className="muted">· {u.badgeId}</span></b>
                <span className="muted">{u.validUntil ? `Temporary till ${u.validUntil}` : 'Permanent'}{u.active === false ? ' · Disabled' : ''}</span>
              </div>
              <button className="link" onClick={() => setEdit(u)} aria-label="Edit"><Pencil size={18} /></button>
              <button className="link" title="Reset password to Badge ID" onClick={() => window.confirm(`Reset the password of ${u.name} back to their Badge ID? They will be asked to choose a new one at next login.`) && act(() => api(`/sewadars/${u.id}/reset-password`, { method: 'POST' }), 'Password reset to the Badge ID')}><KeyRound size={18} /></button>
              <button className="link" title={u.active === false ? 'Enable' : 'Disable'} onClick={() => act(() => api(`/sewadars/${u.id}`, { method: 'PUT', body: { active: u.active === false } }))}>{u.active === false ? <CheckCircle2 size={18} /> : <Ban size={18} />}</button>
              <button className="link" onClick={() => window.confirm(`Delete ${u.name}?`) && act(() => api(`/sewadars/${u.id}`, { method: 'DELETE' }))}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
      {imp && <ImportModal title="Sewadars" endpoint="/sewadars/import" columns={SEWADAR_COLS} notes={<>Leave <b>Valid till</b> empty for a permanent login. For each section type <b>Entry</b>, <b>View</b> or leave it empty. Default password is the Badge ID; email must be different for every person.</>} onClose={() => setImp(false)} onDone={reload} />}
      {edit && <SewadarForm item={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Card>
  );
}

function SewadarForm({ item, onClose, onSaved }) {
  const { notify } = useApp();
  const [f, setF] = useState({
    badgeId: item.badgeId || '', name: item.name || '', email: item.email || '', phone: item.phone || '',
    type: item.validUntil ? 'temporary' : 'permanent', validUntil: item.validUntil || '',
    permissions: { ...emptyPerms(), ...(item.permissions || {}) },
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      await api(item.id ? `/sewadars/${item.id}` : '/sewadars', { method: item.id ? 'PUT' : 'POST', body: f });
      if (!item.id) notify('Sewadar added. Default password is the Badge ID.');
      onSaved();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={item.id ? 'Edit Sewadar' : 'Add Sewadar'} onClose={onClose}>
      <div className="stack">
        <Field label="Badge ID" hint={item.id ? '' : 'This is also the first password'}><TextInput value={f.badgeId} onChange={(e) => set('badgeId', e.target.value)} /></Field>
        <Field label="Name"><TextInput value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Email"><TextInput type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Contact no"><TextInput type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Login type">
          <Chips cols={2} value={f.type} onChange={(v) => set('type', v)} options={[{ value: 'permanent', label: 'Permanent' }, { value: 'temporary', label: 'Temporary', sub: 'till a date' }]} />
        </Field>
        {f.type === 'temporary' && <Field label="Valid till"><TextInput type="date" value={f.validUntil} onChange={(e) => set('validUntil', e.target.value)} /></Field>}
        <div>
          <b>Access</b>
          <p className="muted" style={{ margin: '2px 0 6px' }}>View = can see. Entry = can also add entries.</p>
          {PERM_MODULES.map(([k, label]) => (
            <div className="perm" key={k}>
              <span>{label}</span>
              <Segmented value={f.permissions[k]} onChange={(v) => set('permissions', { ...f.permissions, [k]: v })}
                options={k === 'dashboard' || k === 'reports' ? [{ value: 'none', label: 'No' }, { value: 'view', label: 'View' }] : [{ value: 'none', label: 'No' }, { value: 'view', label: 'View' }, { value: 'entry', label: 'Entry' }]} />
            </div>
          ))}
        </div>
        <Btn busy={busy} onClick={save}>Save</Btn>
      </div>
    </Modal>
  );
}

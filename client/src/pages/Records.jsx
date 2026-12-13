import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ClipboardList, Boxes } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Card, Chips, Empty, EntryRow, KIND, MEALS, Segmented, Spinner, useLoad, num, fmtRange, kindText, countsByKind } from '../components/ui.jsx';

const MODULES = [
  { value: 'all', label: 'All' },
  { value: 'atta', label: 'Atta & Ghan', types: 'atta_receive,atta_to_ghan,ghan_made' },
  { value: 'parsada', label: 'Parsada', types: 'box_packed' },
  { value: 'kadhav', label: 'Kadhav', types: 'kadhav_cook,cook_done,kadhav_transfer,batch_close' },
  { value: 'boiler', label: 'Boiler', types: 'boiler_cook,cook_done,rice_transfer,batch_close' },
  { value: 'dispatch', label: 'Dispatch', types: 'dispatch,plot_transfer,container_return,container_close' },
  { value: 'dept', label: 'Department', types: 'dept_transfer' },
];
const STATUS = { ready: ['Ready to send', 'ok'], at_plot: ['At plot', 'warn'], closed: ['Emptied', ''], returned: ['Returned', ''], voided: ['Undone', 'bad'] };
const dayLabel = (iso) => (iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso)).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const dayOf = (e) => e.entryDate || e.createdAt; // the date the entry belongs to

export default function Records() {
  const { programme, user, can, notify } = useApp();
  const [sp, setSp] = useSearchParams();
  const module = sp.get('module') || 'all';
  const [view, setView] = useState('entries');
  const [meal, setMeal] = useState('');
  const [status, setStatus] = useState('ready,at_plot');
  const [tick, setTick] = useState(0);

  const mods = MODULES.filter((m) => m.value === 'all' || can(m.value, 'view'));
  const types = MODULES.find((m) => m.value === module)?.types;

  const entries = useLoad(() => (view === 'entries' ? api('/entries', { query: { type: types, mealType: module === 'dispatch' ? meal : '', limit: 1000 } }) : Promise.resolve([])), [module, meal, view, tick]);
  const containers = useLoad(() => (view === 'containers' ? api('/kitchen/containers', { query: { status, current: 1 } }).catch(() => []) : Promise.resolve([])), [view, status, tick]);

  const undo = async (e) => {
    if (!window.confirm('Undo this entry?')) return;
    try { await api(`/entries/${e.id}`, { method: 'DELETE' }); notify('Entry undone'); setTick((t) => t + 1); } catch (err) { notify(err.message, 'err'); }
  };

  const grouped = useMemo(() => {
    const g = {};
    (entries.data || []).forEach((e) => { (g[dayLabel(dayOf(e))] = g[dayLabel(dayOf(e))] || []).push(e); });
    return Object.entries(g);
  }, [entries.data]);
  const cs = (containers.data || []).filter((c) => !meal || c.mealType === meal);
  const canContainers = ['atta', 'parsada', 'kadhav', 'boiler', 'dispatch'].some((m) => can(m, 'view'));

  if (!programme) return <Empty>No current programme. Records are listed per programme.</Empty>;
  return (
    <div className="stack">
      <div className="banner info"><ClipboardList /> <div><b>{programme.name}</b><div className="muted" style={{ color: 'inherit' }}>{programme.startDate ? fmtRange(programme) : 'Showing records of the current programme'}</div></div></div>
      <Segmented value={view} onChange={setView} options={[
        { value: 'entries', label: 'Entries', icon: <ClipboardList size={18} /> },
        ...(canContainers ? [{ value: 'containers', label: 'Containers', icon: <Boxes size={18} /> }] : []),
      ]} />
      {view === 'entries' && <Chips row value={module} onChange={(v) => setSp(v === 'all' ? {} : { module: v })} options={mods.map((m) => ({ value: m.value, label: m.label }))} />}
      {view === 'containers' && (
        <Segmented value={status} onChange={setStatus} options={[
          { value: 'ready,at_plot', label: 'Active' }, { value: 'ready', label: 'Ready' }, { value: 'at_plot', label: 'At plots' }, { value: 'closed', label: 'Emptied' }, { value: 'returned', label: 'Returned' },
        ]} />
      )}
      {((view === 'entries' && module === 'dispatch') || view === 'containers') && <Segmented value={meal} onChange={setMeal} options={[{ value: '', label: 'All meals' }, ...MEALS.map((m) => ({ value: m.value, label: m.label }))]} />}

      {view === 'entries' && (!entries.data ? <Spinner /> : !grouped.length ? <Empty>No entries found</Empty> : (
        grouped.map(([day, list]) => (
          <Card key={day} title={day} right={<span className="pill">{list.length}</span>}>
            <div className="list">{list.map((e) => <EntryRow key={e.id} e={e} onUndo={undo} canUndo={user.role === 'incharge' || e.createdBy === user.id} />)}</div>
          </Card>
        ))
      ))}

      {view === 'containers' && (!containers.data ? <Spinner /> : !cs.length ? <Empty>No containers found</Empty> : (
        <Card title={kindText(countsByKind(cs))}>
          <div className="list">
            {cs.map((c) => (
              <div className="item" key={c.id}>
                <div className="grow"><b>{c.label}</b><span className="muted">{KIND[c.kind]} · {num(c.qty)} {c.unit}{c.mealType ? ` · ${c.mealType}` : ''}{c.plotNo ? ` · Plot ${c.plotNo}` : ''}</span></div>
                <span className={`pill ${STATUS[c.status]?.[1] || ''}`}>{STATUS[c.status]?.[0] || c.status}</span>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

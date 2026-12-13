import React, { useState } from 'react';
import { CookingPot, CheckCircle2, ShoppingCart, Archive, ArrowLeft, AlertCircle } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, Empty, RecentEntries, Segmented, Spinner, Stepper, useLoad, useSubmit, num } from '../components/ui.jsx';

export default function Boiler() {
  const { can } = useApp();
  const [tab, setTab] = useState('cook');
  const [tick, setTick] = useState(0);
  const done = () => setTick((t) => t + 1);
  const boilers = useLoad(() => api('/master/boilers'), []);
  const bulk = useLoad(() => api('/master/bulk'), []);
  const batches = useLoad(() => api('/kitchen/batches', { query: { source: 'boiler' } }), [tick]);
  const inUse = useLoad(() => api('/kitchen/containers', { query: { kind: 'rice_trolley' } }).catch(() => []), [tick]);
  const entry = can('boiler', 'entry');
  const ready = !boilers.data || !batches.data || !bulk.data || !inUse.data;
  const active = batches.data || [];
  const trolley = bulk.data?.riceTrolley || { count: 0, capacity: 0 };
  // Rice trolleys are tracked as a count (set by the Incharge in Setup): free = total - ready/at plots
  const free = trolley.count > 0 ? Math.max(trolley.count - (inUse.data || []).length, 0) : null;

  return (
    <div className="stack">
      {entry && (
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'cook', label: 'Cook rice', icon: <CookingPot size={18} /> },
          { value: 'transfer', label: `In progress${active.length ? ` (${active.length})` : ''}`, icon: <ShoppingCart size={18} /> },
        ]} />
      )}
      {ready ? <Spinner /> : (
        <>
          {tab === 'cook' && entry && <CookForm boilers={boilers.data} batches={active} onDone={done} />}
          {(tab === 'transfer' || !entry) && (!active.length ? <Empty>No rice cooking right now</Empty> :
            active.map((b) => <Batch key={b.id} b={b} entry={entry} onDone={done} trolley={trolley} free={free} />))}
        </>
      )}
      <RecentEntries module="boiler" types={['boiler_cook', 'cook_done', 'rice_transfer', 'batch_close']} refreshKey={tick} onChange={done} />
    </div>
  );
}

function CookForm({ boilers, batches, onDone }) {
  const [boilerId, setBoilerId] = useState('');
  const [kg, setKg] = useState('');
  const { submit, busy } = useSubmit('boiler_cook', () => { setBoilerId(''); setKg(''); onDone(); });
  const busyIds = new Set(batches.map((b) => b.sourceId));
  const b = boilers.find((x) => x.id === boilerId);
  if (!boilers.length) return <Empty>No boilers yet. Incharge can add them in Setup.</Empty>;
  return (
    <Card title="Cook rice in boiler" icon={<CookingPot size={18} />}>
      <div className="stack">
        <Chips value={boilerId} onChange={(id) => { setBoilerId(id); setKg(boilers.find((x) => x.id === id).capacityKg); }}
          options={boilers.map((x) => ({ value: x.id, label: `Boiler ${x.boilerNo}`, sub: busyIds.has(x.id) ? 'in use' : `${num(x.capacityKg)} Kg`, disabled: busyIds.has(x.id), icon: <CookingPot size={20} /> }))} />
        <Stepper label="Rice quantity" unit="Kg" value={kg} onChange={setKg} step={5} max={b?.capacityKg} hint={b ? `Boiler holds up to ${num(b.capacityKg)} Kg` : 'Select a boiler'} />
        <Btn busy={busy} disabled={!boilerId || !Number(kg)} onClick={() => submit({ boilerId, riceKg: Number(kg) }, 'Cooking started')}>Start cooking</Btn>
      </div>
    </Card>
  );
}

function Batch({ b, entry, onDone, trolley, free }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [kgEach, setKgEach] = useState(trolley.capacity || 40);
  const markDone = useSubmit('cook_done', onDone);
  const transfer = useSubmit('rice_transfer', () => { setOpen(false); setCount(1); onDone(); });
  const close = useSubmit('batch_close', onDone);
  const total = Number(count || 0) * Number(kgEach || 0);
  const tooMany = free !== null && Number(count) > free;

  return (
    <Card title={`${b.label} · Rice`} icon={<CookingPot size={18} />} right={<span className={`pill ${b.status === 'done' ? 'ok' : 'warn'}`}>{b.status === 'done' ? 'Cooked' : 'Cooking'}</span>}>
      <div className="stack">
        <div className="row between"><span>Quantity</span><b>{num(b.qtyKg)} Kg</b></div>
        {b.status === 'done' && <div className="row between"><span>Left to fill</span><b>{num(b.remainingKg)} Kg</b></div>}
        {entry && b.status === 'cooking' && <Btn kind="ok" busy={markDone.busy} onClick={() => markDone.submit({ batchId: b.id }, 'Cooking done')}><CheckCircle2 /> Cooking done</Btn>}
        {entry && b.status === 'done' && !open && (
          <div className="row">
            <div className="grow"><Btn onClick={() => { setKgEach(Math.min(trolley.capacity || 40, b.remainingKg)); setOpen(true); }}><ShoppingCart /> Fill rice trolley</Btn></div>
            <Btn block={false} kind="line" busy={close.busy} onClick={() => window.confirm(`Close ${b.label} with ${num(b.remainingKg)} Kg left over?`) && close.submit({ batchId: b.id }, 'Batch closed')}><Archive size={18} /> Close</Btn>
          </div>
        )}
        {open && (
          <div className="stack">
            <Stepper label="Number of rice trolleys" value={count} onChange={setCount} min={1} presets={[1, 2, 3, 4, 5, 6]}
              hint={free !== null ? `${free} of ${trolley.count} trolleys free` : 'Incharge can set the number of trolleys in Setup'} />
            <Stepper label="Kg in each trolley" unit="Kg" value={kgEach} onChange={setKgEach} step={5} max={trolley.capacity || undefined}
              presets={trolley.capacity ? [Math.round(trolley.capacity / 2), trolley.capacity] : [20, 40, 50, 60]}
              hint={`Total ${num(total)} Kg of ${num(b.remainingKg)} Kg left${trolley.capacity ? ` · one trolley holds ${num(trolley.capacity)} Kg` : ''}`} />
            {tooMany && <div className="banner warn"><AlertCircle /> Only {free} rice trolley(s) are free right now.</div>}
            <div className="row">
              <Btn block={false} kind="line" onClick={() => setOpen(false)}><ArrowLeft size={18} /> Back</Btn>
              <div className="grow"><Btn busy={transfer.busy} disabled={!total || total > b.remainingKg + 0.01 || tooMany}
                onClick={() => transfer.submit({ batchId: b.id, count: Number(count), kgEach: Number(kgEach) }, 'Filled. Ready to Send')}>Fill &amp; mark Ready</Btn></div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

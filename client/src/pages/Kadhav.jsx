import React, { useState } from 'react';
import { Flame, CheckCircle2, Soup, Salad, Archive , ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, Empty, RecentEntries, Segmented, Spinner, Stepper, useLoad, useSubmit, num } from '../components/ui.jsx';

export default function Kadhav() {
  const { can } = useApp();
  const [tab, setTab] = useState('cook');
  const [tick, setTick] = useState(0);
  const done = () => setTick((t) => t + 1);
  const kadhavs = useLoad(() => api('/master/kadhavs'), []);
  const batches = useLoad(() => api('/kitchen/batches', { query: { source: 'kadhav' } }), [tick]);
  const entry = can('kadhav', 'entry');
  const active = (batches.data || []);
  const doneCount = active.filter((b) => b.status === 'done').length;

  return (
    <div className="stack">
      {entry && (
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'cook', label: 'Cook', icon: <Flame size={18} /> },
          { value: 'transfer', label: `In progress${active.length ? ` (${active.length})` : ''}`, icon: <Soup size={18} /> },
        ]} />
      )}
      {!kadhavs.data || !batches.data ? <Spinner /> : (
        <>
          {tab === 'cook' && entry && <CookForm kadhavs={kadhavs.data} batches={active} onDone={() => { done(); }} />}
          {(tab === 'transfer' || !entry) && <Batches batches={active} onDone={done} entry={entry} />}
          {doneCount > 0 && tab === 'cook' && <div className="banner info">{doneCount} batch(es) cooked and waiting to be filled into rehri / containers.</div>}
        </>
      )}
      <RecentEntries module="kadhav" types={['kadhav_cook', 'cook_done', 'kadhav_transfer', 'batch_close']} refreshKey={tick} onChange={done} />
    </div>
  );
}

function CookForm({ kadhavs, batches, onDone }) {
  const [kadhavId, setKadhavId] = useState('');
  const [item, setItem] = useState('dal');
  const [qty, setQty] = useState('');
  const { submit, busy } = useSubmit('kadhav_cook', () => { setKadhavId(''); setQty(''); onDone(); });
  const busyIds = new Set(batches.map((b) => b.sourceId));
  const k = kadhavs.find((x) => x.id === kadhavId);
  if (!kadhavs.length) return <Empty>No kadhavs yet. Incharge can add them in Setup.</Empty>;
  return (
    <Card title="Start cooking" icon={<Flame size={20} />}>
      <div className="stack">
        <Chips value={kadhavId} onChange={(id) => { setKadhavId(id); setQty(kadhavs.find((x) => x.id === id).capacityKg); }}
          options={kadhavs.map((x) => ({ value: x.id, label: `Kadhav ${x.kadhavNo}`, sub: busyIds.has(x.id) ? 'in use' : `${num(x.capacityKg)} Kg`, disabled: busyIds.has(x.id), icon: <Flame size={20} /> }))} />
        <Chips cols={2} value={item} onChange={setItem} options={[
          { value: 'dal', label: 'Dal', icon: <Soup /> },
          { value: 'sabji', label: 'Sukhi Sabji', icon: <Salad /> },
        ]} />
        <Stepper label="Quantity" unit="Kg" value={qty} onChange={setQty} step={5} max={k?.capacityKg} hint={k ? `Kadhav holds up to ${num(k.capacityKg)} Kg` : 'Select a kadhav'} />
        <Btn busy={busy} disabled={!kadhavId || !Number(qty)} onClick={() => submit({ kadhavId, item, qtyKg: Number(qty) }, 'Cooking started')}>Start cooking</Btn>
      </div>
    </Card>
  );
}

function Batches({ batches, onDone, entry }) {
  if (!batches.length) return <Empty>Nothing cooking right now</Empty>;
  return <>{batches.map((b) => <Batch key={b.id} b={b} onDone={onDone} entry={entry} />)}</>;
}

function Batch({ b, onDone, entry }) {
  const { notify } = useApp();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(1);
  const [kgEach, setKgEach] = useState(25);
  const [sangat, setSangat] = useState('');
  const markDone = useSubmit('cook_done', onDone);
  const transfer = useSubmit('kadhav_transfer', () => { setOpen(false); onDone(); });
  const close = useSubmit('batch_close', onDone);
  const name = b.item === 'dal' ? 'Dal' : 'Sukhi Sabji';
  const container = b.item === 'dal' ? 'Rehri' : 'container';
  const total = Number(count || 0) * Number(kgEach || 0);

  return (
    <Card title={`${b.label} · ${name}`} icon={<Flame size={20} />} right={<span className={`pill ${b.status === 'done' ? 'ok' : 'warn'}`}>{b.status === 'done' ? 'Cooked' : 'Cooking'}</span>}>
      <div className="stack">
        <div className="row between"><span>Quantity</span><b>{num(b.qtyKg)} Kg</b></div>
        {b.status === 'done' && <div className="row between"><span>Left to fill</span><b>{num(b.remainingKg)} Kg</b></div>}
        {entry && b.status === 'cooking' && <Btn kind="ok" busy={markDone.busy} onClick={() => markDone.submit({ batchId: b.id }, 'Cooking done')}><CheckCircle2 /> Cooking done</Btn>}
        {entry && b.status === 'done' && !open && (
          <div className="row">
            <div className="grow"><Btn onClick={() => { setKgEach(Math.min(25, b.remainingKg)); setOpen(true); }}>Fill {container}</Btn></div>
            <Btn block={false} kind="line" busy={close.busy} onClick={() => window.confirm(`Close ${b.label} with ${num(b.remainingKg)} Kg left over?`) && close.submit({ batchId: b.id }, 'Batch closed')}><Archive size={18} /> Close</Btn>
          </div>
        )}
        {open && (
          <div className="stack">
            <Stepper label={`Number of ${container}s`} value={count} onChange={setCount} min={1} presets={[1, 2, 3, 4, 5, 6]} />
            <Stepper label={`Kg in each ${container}`} unit="Kg" value={kgEach} onChange={setKgEach} step={5} presets={[10, 15, 20, 25, 30, 40]} hint={`Total ${num(total)} Kg of ${num(b.remainingKg)} Kg left`} />
            <Stepper label="Sangat served per container (optional)" value={sangat} onChange={setSangat} step={50} min={0} presets={[100, 200, 300, 500]} />
            <div className="row">
              <Btn block={false} kind="line" onClick={() => setOpen(false)}><ArrowLeft size={18} /> Back</Btn>
              <div className="grow"><Btn busy={transfer.busy} disabled={!total || total > b.remainingKg + 0.01} onClick={() => transfer.submit({ batchId: b.id, count: Number(count), kgEach: Number(kgEach), sangatEach: Number(sangat) || undefined }, 'Filled. Ready to Send').then((e) => e && notify(`${e.data.count} ${container}(s) ready to send`))}>Fill &amp; mark Ready</Btn></div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

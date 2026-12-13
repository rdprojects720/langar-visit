import React, { useState } from 'react';
import { PackageCheck, Package, ShoppingCart } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, RecentEntries, Stat, Stepper, Spinner, useLoad, useSubmit, num } from '../components/ui.jsx';

// Parsada packing is its own block (separate from the Atta Room). Each packed box / trolley becomes a Ready to Send container.
export default function Parsada() {
  const { can } = useApp();
  const [tick, setTick] = useState(0);
  const sum = useLoad(() => api('/dashboard'), [tick]);
  const bulk = useLoad(() => api('/master/bulk'), []);
  const done = () => setTick((t) => t + 1);
  const p = sum.data?.sections?.parsada;

  return (
    <div className="stack">
      {!sum.data ? <Spinner /> : p && (
        <div className="stats">
          <Stat label="Parsada packed" value={p.packedQty} unit="parsada" />
          <Stat label="Parsada Box ready" value={p.readyBy?.parsada_box || 0} unit="boxes" />
          <Stat label="Parsada Trolley ready" value={p.readyBy?.parsada_trolley || 0} unit="trolleys" />
          <Stat label="Parsada Box at plots" value={p.atPlotsBy?.parsada_box || 0} unit="boxes" />
          <Stat label="Parsada Trolley at plots" value={p.atPlotsBy?.parsada_trolley || 0} unit="trolleys" />
          <Stat label="Boxes available" value={p.bulk?.parsadaBox?.count} unit="boxes" />
        </div>
      )}
      {can('parsada', 'entry') && <PackForm bulk={bulk.data} onDone={done} ready={p?.readyBoxes} />}
      <RecentEntries module="parsada" types={['box_packed']} refreshKey={tick} onChange={done} />
    </div>
  );
}

function PackForm({ bulk, onDone, ready }) {
  const [container, setContainer] = useState('box');
  const [count, setCount] = useState(1);
  const { submit, busy } = useSubmit('box_packed', () => { setCount(1); onDone(); });
  const cfg = bulk ? (container === 'box' ? bulk.parsadaBox : bulk.parsadaTrolley) : null;
  const cap = cfg?.capacity || 0;
  return (
    <Card title="Pack Parsada" icon={<PackageCheck size={20} />}>
      <div className="stack">
        <Chips cols={2} value={container} onChange={setContainer} options={[
          { value: 'box', label: 'Parsada Box', icon: <Package />, sub: `holds ${bulk?.parsadaBox?.capacity || 600}` },
          { value: 'trolley', label: 'Parsada Trolley', icon: <ShoppingCart />, sub: bulk?.parsadaTrolley?.capacity ? `holds ${bulk.parsadaTrolley.capacity}` : 'set in Setup' },
        ]} />
        <Stepper label="Number packed" value={count} onChange={setCount} min={1} presets={[1, 2, 3, 5, 10]} hint={cap ? `Total: ${num(cap * Number(count || 0))} parsada` : ''} />
        <Btn busy={busy} kind="ok" onClick={() => submit({ container, count: Number(count) }, 'Packed. Ready to send')} disabled={!Number(count) || !cap}>Pack &amp; mark Ready to Send</Btn>
        {ready !== undefined && <p className="muted center">{ready} parsada box/trolley waiting in the Ready queue</p>}
      </div>
    </Card>
  );
}

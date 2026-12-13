import React, { useState } from 'react';
import { Wheat, Layers, AlertCircle } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, RecentEntries, Segmented, Stat, Stepper, Spinner, useLoad, useSubmit, num } from '../components/ui.jsx';

// Atta Room: receive atta, and make ghan (atta used + ghan made are taken in one form)
export default function Atta() {
  const { can } = useApp();
  const [tab, setTab] = useState('receive');
  const [tick, setTick] = useState(0);
  const sum = useLoad(() => api('/dashboard'), [tick]);
  const done = () => setTick((t) => t + 1);
  const entry = can('atta', 'entry');
  const a = sum.data?.sections?.atta;

  return (
    <div className="stack">
      {!sum.data ? <Spinner /> : a && (
        <div className="stats">
          <Stat label="Atta received" value={a.receivedKg} unit="Kg" />
          <Stat label="Atta in room" value={a.inRoomKg} unit="Kg" neg={a.inRoomKg < 0} />
          <Stat label="Ghan made" value={a.ghanMadeKg} unit="Kg" />
          <Stat label="Atta not yet made into ghan" value={a.ghanPendingKg} unit="Kg" neg={a.ghanPendingKg < 0} />
        </div>
      )}
      {entry && (
        <>
          <Segmented value={tab} onChange={setTab} options={[
            { value: 'receive', label: 'Atta Receiving', icon: <Wheat size={18} /> },
            { value: 'ghan', label: 'Ghan Making', icon: <Layers size={18} /> },
          ]} />
          {tab === 'receive' && <ReceiveForm onDone={done} />}
          {tab === 'ghan' && <GhanForm onDone={done} inRoom={a?.inRoomKg} />}
        </>
      )}
      <RecentEntries module="atta" types={['atta_receive', 'atta_to_ghan', 'ghan_made']} refreshKey={tick} onChange={done} />
    </div>
  );
}

function ReceiveForm({ onDone }) {
  const [kg, setKg] = useState(100);
  const { submit, busy } = useSubmit('atta_receive', onDone);
  return (
    <Card title="Atta received in Atta Room" icon={<Wheat size={20} />}>
      <div className="stack">
        <Stepper label="Atta Qty" unit="Kg" value={kg} onChange={setKg} step={25} presets={[50, 100, 250, 500, 1000]} />
        <Btn busy={busy} onClick={() => submit({ kg: Number(kg) })} disabled={!Number(kg)}>Save</Btn>
      </div>
    </Card>
  );
}

// Atta sent for ghan + ghan made, in one form. Atta used and ghan weight are separate numbers (they can differ).
function GhanForm({ onDone, inRoom }) {
  const [size, setSize] = useState(25);
  const [count, setCount] = useState(1);
  const [atta, setAtta] = useState(25);
  const { submit, busy } = useSubmit('ghan_made', () => { setCount(1); onDone(); });
  const ghanKg = size * Number(count || 0);
  const short = inRoom !== undefined && Number(atta) > inRoom;
  return (
    <Card title="Atta for Ghan & Ghan made" icon={<Layers size={20} />}>
      <div className="stack">
        <Stepper label="Atta Qty used for ghan" unit="Kg" value={atta} step={25} presets={[25, 50, 100, 200, 500]} onChange={setAtta}
          hint={inRoom !== undefined ? `In Atta Room: ${num(inRoom)} Kg` : undefined} />
        <div>
          <div className="muted" style={{ marginBottom: 6, fontWeight: 700 }}>Ghan size</div>
          <Chips cols={4} value={size} onChange={setSize} options={[25, 50, 75, 100].map((s) => ({ value: s, label: `${s} Kg` }))} />
        </div>
        <Stepper label="Ghan Qty (how many ghan)" value={count} onChange={setCount} min={1} presets={[1, 2, 3, 4, 5, 10]} hint={`Ghan weight made: ${num(ghanKg)} Kg`} />
        {short && <div className="banner warn"><AlertCircle /> More than the atta recorded in the room. You can still save it.</div>}
        <Btn busy={busy} onClick={() => submit({ size, count: Number(count), attaKg: Number(atta) }, 'Ghan saved')} disabled={!Number(count) || !Number(atta)}>Save</Btn>
      </div>
    </Card>
  );
}

import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, Empty, RecentEntries, Spinner, Stepper, useLoad, useSubmit, num } from '../components/ui.jsx';

export default function Dept() {
  const { can } = useApp();
  const [deptId, setDeptId] = useState('');
  const [count, setCount] = useState(100);
  const [tick, setTick] = useState(0);
  const depts = useLoad(() => api('/departments'), []);
  const { submit, busy } = useSubmit('dept_transfer', () => { setTick((t) => t + 1); });

  if (!depts.data) return <Spinner />;
  return (
    <div className="stack">
      {can('dept', 'entry') && (
        <Card title="Send food to department" icon={<Building2 size={20} />}>
          {!depts.data.length ? <Empty>No departments yet. Admin can add them.</Empty> : (
            <div className="stack">
              <Chips value={deptId} onChange={setDeptId} options={depts.data.map((d) => ({ value: d.id, label: d.name, icon: <Building2 size={20} /> }))} />
              <Stepper label="Sangat count" value={count} onChange={setCount} min={1} step={10} presets={[25, 50, 100, 200, 300, 500]} hint={`Meals for ${num(count)} sangat`} />
              <Btn busy={busy} disabled={!deptId || !Number(count)} onClick={() => submit({ departmentId: deptId, sangatCount: Number(count) }, 'Sent to department')}>Send</Btn>
            </div>
          )}
        </Card>
      )}
      <RecentEntries module="dept" types={['dept_transfer']} refreshKey={tick} onChange={() => setTick((t) => t + 1)} />
    </div>
  );
}

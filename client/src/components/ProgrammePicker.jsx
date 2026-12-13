import React, { useState } from 'react';
import { CalendarCheck, Check, User, Users, Undo2 } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Chips, Empty, Modal, Spinner, useLoad, fmtRange } from './ui.jsx';

// Incharge-only: change the programme for myself, or for everyone in the center
export default function ProgrammePicker({ onClose, initialId }) {
  const { programme, centerProgramme, personal, refresh, notify } = useApp();
  const list = useLoad(() => api('/master/programmes'), []);
  const [sel, setSel] = useState(initialId || programme?.id || '');
  const [scope, setScope] = useState(personal ? 'me' : 'all');
  const [busy, setBusy] = useState(false);

  const run = async (fn, msg) => {
    setBusy(true);
    try { await fn(); await refresh(); notify(msg); onClose(); } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  const chosen = (list.data || []).find((p) => p.id === sel);
  const apply = () => {
    if (scope === 'me') return run(() => api('/master/my-programme', { method: 'POST', body: { programmeId: sel } }), `Now working in ${chosen.name} (only you)`);
    if (!window.confirm(`Switch everyone in this center to "${chosen.name}"? All sewadars will make new entries under it.`)) return;
    run(() => api(`/master/programmes/${sel}/current`, { method: 'POST' }), `${chosen.name} is now the programme for everyone`);
  };

  return (
    <Modal title="Change programme" onClose={onClose}>
      <div className="stack">
        {personal && (
          <div className="banner warn">
            <User />
            <div className="grow">You are viewing <b>{programme?.name}</b> only for yourself. The center is on <b>{centerProgramme?.name || 'no programme'}</b>.</div>
          </div>
        )}
        {!list.data ? <Spinner /> : !list.data.length ? <Empty>No programmes yet. Add one in Setup → Programmes.</Empty> : (
          <div>
            <b>Choose programme</b>
            {list.data.map((p) => (
              <button key={p.id} type="button" className={`pick ${sel === p.id ? 'on' : ''}`} onClick={() => setSel(p.id)}>
                <span className="box">{sel === p.id && <Check size={16} />}</span>
                <span className="grow"><b>{p.name}</b>{p.startDate && <span className="muted">{fmtRange(p)}</span>}</span>
                {p.isCurrent && <span className="pill ok">Center</span>}
                {programme?.id === p.id && personal && <span className="pill warn">Your view</span>}
              </button>
            ))}
          </div>
        )}
        <div>
          <b>Apply to</b>
          <div style={{ marginTop: 8 }}>
            <Chips cols={2} value={scope} onChange={setScope} options={[
              { value: 'me', label: 'Only me', sub: 'Others stay unchanged', icon: <User size={22} /> },
              { value: 'all', label: 'Everyone', sub: 'Whole center switches', icon: <Users size={22} /> },
            ]} />
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            {scope === 'me'
              ? 'Your entries, records, dashboard and reports follow this programme. Sewadars keep using the center programme.'
              : 'This becomes the center programme. Every sewadar logs new entries under it from now on.'}
          </p>
        </div>
        <Btn busy={busy} disabled={!sel || !chosen || (scope === 'me' ? personal && programme?.id === sel : !personal && programme?.id === sel)} onClick={apply}>
          <CalendarCheck /> {scope === 'me' ? 'Use for me' : 'Set for everyone'}
        </Btn>
        {personal && (
          <Btn kind="line" busy={busy} onClick={() => run(() => api('/master/my-programme', { method: 'POST', body: { programmeId: null } }), 'Back on the center programme')}>
            <Undo2 size={18} /> Return to center programme
          </Btn>
        )}
      </div>
    </Modal>
  );
}

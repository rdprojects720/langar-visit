import React, { useState } from 'react';
import { Building2, Landmark, LayoutDashboard, Plus, Pencil, Trash2, KeyRound, Ban, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import ImportModal from '../components/ImportModal.jsx';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Empty, Field, Modal, Segmented, Spinner, TextInput, useLoad, num } from '../components/ui.jsx';

export default function Admin() {
  const [tab, setTab] = useState('centers');
  return (
    <div className="stack">
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'centers', label: 'Satsang Centers', icon: <Landmark size={18} /> },
        { value: 'depts', label: 'Departments', icon: <Building2 size={18} /> },
        { value: 'overview', label: 'Overview', icon: <LayoutDashboard size={18} /> },
      ]} />
      {tab === 'centers' && <Centers />}
      {tab === 'depts' && <Departments />}
      {tab === 'overview' && <Overview />}
    </div>
  );
}

function Centers() {
  const { notify } = useApp();
  const { data, reload } = useLoad(() => api('/admin/centers'), []);
  const [edit, setEdit] = useState(null);
  const act = async (fn, msg) => { try { await fn(); if (msg) notify(msg); reload(); } catch (e) { notify(e.message, 'err'); } };
  return (
    <Card title="Satsang Centers" right={<button className="btn sm" onClick={() => setEdit({})}><Plus size={18} /> New center</button>}>
      {!data ? <Spinner /> : !data.length ? <Empty>No centers yet. Create the first one.</Empty> : (
        <div className="list">
          {data.map((c) => (
            <div className="item" key={c.id} style={{ flexWrap: 'wrap' }}>
              <div className="grow">
                <b>{c.name}{c.active === false && <span className="pill bad" style={{ marginLeft: 8 }}>Disabled</span>}</b>
                <span className="muted">{c.address}</span>
                {c.incharge && <span className="muted">Incharge: {c.incharge.name} · {c.incharge.badgeId} · {c.incharge.phone || c.incharge.email}</span>}
              </div>
              <button className="link" onClick={() => setEdit(c)} aria-label="Edit"><Pencil size={18} /></button>
              <button className="link" title="Reset the Incharge password to their Badge ID" onClick={() => window.confirm('Reset this Incharge\'s password back to their Badge ID? They will be asked to choose a new one at next login.') && act(() => api(`/admin/centers/${c.id}/reset-incharge-password`, { method: 'POST' }), 'Password reset to the Badge ID')}><KeyRound size={18} /></button>
              <button className="link" title={c.active === false ? 'Enable' : 'Disable'} onClick={() => act(() => api(`/admin/centers/${c.id}`, { method: 'PUT', body: { active: c.active === false } }))}>{c.active === false ? <CheckCircle2 size={18} /> : <Ban size={18} />}</button>
            </div>
          ))}
        </div>
      )}
      {edit && <CenterForm item={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </Card>
  );
}

function CenterForm({ item, onClose, onSaved }) {
  const { notify } = useApp();
  const inc = item.incharge || {};
  const [f, setF] = useState({ name: item.name || '', address: item.address || '', badgeId: inc.badgeId || '', iname: inc.name || '', email: inc.email || '', phone: inc.phone || '' });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const save = async () => {
    setBusy(true);
    const body = { name: f.name, address: f.address, incharge: { badgeId: f.badgeId, name: f.iname, email: f.email, phone: f.phone } };
    try {
      await api(item.id ? `/admin/centers/${item.id}` : '/admin/centers', { method: item.id ? 'PUT' : 'POST', body });
      if (!item.id) notify('Center created. Incharge password = Badge ID');
      onSaved();
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={item.id ? 'Edit center' : 'New Satsang Center'} onClose={onClose}>
      <div className="stack">
        <Field label="Center name"><TextInput value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
        <Field label="Address / city"><TextInput value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <h3>Incharge login</h3>
        <Field label="Badge ID" hint={item.id ? '' : 'Used to log in. Also the default password.'}><TextInput value={f.badgeId} onChange={(e) => set('badgeId', e.target.value)} /></Field>
        <Field label="Name"><TextInput value={f.iname} onChange={(e) => set('iname', e.target.value)} /></Field>
        <Field label="Email"><TextInput type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Contact no"><TextInput type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Btn busy={busy} onClick={save}>Save</Btn>
      </div>
    </Modal>
  );
}

function Departments() {
  const { notify } = useApp();
  const { data, reload } = useLoad(() => api('/departments'), []);
  const [name, setName] = useState('');
  const [imp, setImp] = useState(false);
  const act = async (fn) => { try { await fn(); reload(); } catch (e) { notify(e.message, 'err'); } };
  return (
    <Card title="Departments (other than Langar)" right={<button className="btn sm ghost" onClick={() => setImp(true)}><FileSpreadsheet size={18} /> Import</button>}>
      {imp && <ImportModal title="Departments" endpoint="/admin/departments/import" columns={[{ key: 'name', label: 'Name', required: true, example: ['Medical', 'Sewa Samiti'], aliases: ['department', 'departmentname'] }]} onClose={() => setImp(false)} onDone={reload} />}
      <div className="row" style={{ marginBottom: 10 }}>
        <div className="grow"><TextInput placeholder="Department name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <button className="btn" disabled={!name.trim()} onClick={() => act(async () => { await api('/admin/departments', { method: 'POST', body: { name } }); setName(''); })}><Plus /> Add</button>
      </div>
      {!data ? <Spinner /> : !data.length ? <Empty>No departments yet</Empty> : (
        <div className="list">
          {data.map((d) => (
            <div className="item" key={d.id}>
              <div className="grow"><b>{d.name}</b>{d.active === false && <span className="pill bad">Hidden</span>}</div>
              <button className="link" onClick={() => { const n = window.prompt('Rename department', d.name); if (n && n.trim()) act(() => api(`/admin/departments/${d.id}`, { method: 'PUT', body: { name: n } })); }}><Pencil size={18} /></button>
              <button className="link" onClick={() => act(() => api(`/admin/departments/${d.id}`, { method: 'PUT', body: { active: d.active === false } }))}>{d.active === false ? <CheckCircle2 size={18} /> : <Ban size={18} />}</button>
              <button className="link" onClick={() => window.confirm(`Delete ${d.name}?`) && act(() => api(`/admin/departments/${d.id}`, { method: 'DELETE' }))}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function Overview() {
  const { data, reload } = useLoad(() => api('/admin/overview'), []);
  if (!data) return <Spinner />;
  if (!data.length) return <Empty>No centers yet</Empty>;
  return (
    <div className="stack">
      <div className="row between"><span className="muted">Current programme of each center</span><button className="link" onClick={reload}>Refresh</button></div>
      {data.map((c) => (
        <Card key={c.id} title={c.name} right={<span className={`pill ${c.programme ? 'ok' : 'warn'}`}>{c.programme || 'No programme'}</span>}>
          {c.totals ? (
            <div className="tablewrap"><table className="t"><tbody>
              <tr><td>Atta received</td><td className="n">{num(c.totals.attaReceivedKg)} Kg</td><td>Parsada packed</td><td className="n">{num(c.totals.parsadaPacked)}</td></tr>
              <tr><td>Dal</td><td className="n">{num(c.totals.dalKg)} Kg</td><td>Sabji</td><td className="n">{num(c.totals.sabjiKg)} Kg</td></tr>
              <tr><td>Rice</td><td className="n">{num(c.totals.riceKg)} Kg</td><td>Dept sangat</td><td className="n">{num(c.totals.deptSangat)}</td></tr>
            </tbody></table></div>
          ) : <Empty>No data yet</Empty>}
        </Card>
      ))}
    </div>
  );
}

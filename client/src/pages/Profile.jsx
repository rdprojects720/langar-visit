import React from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Palette } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Card } from '../components/ui.jsx';

const ROLE = { admin: 'Admin', incharge: 'Incharge', sewadar: 'Sewadar' };
const MODULES = [['atta', 'Atta & Ghan'], ['parsada', 'Parsada Packing'], ['kadhav', 'Kadhav'], ['boiler', 'Boiler'], ['dispatch', 'Dispatch & Transfer'], ['dept', 'Department Transfer'], ['dashboard', 'Full Dashboard'], ['reports', 'Reports']];
const LEVEL = { none: ['No access', ''], view: ['View', 'warn'], entry: ['Entry', 'ok'] };
const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');

export default function Profile() {
  const { user, center, programme, personal } = useApp();
  const row = (label, value) => <div key={label}><span>{label}</span><b>{value || '-'}</b></div>;
  return (
    <div className="stack">
      <div className="card center">
        <div className="avatar big">{(user.name || '?').trim().charAt(0).toUpperCase()}</div>
        <h1>{user.name}</h1>
        <div style={{ marginTop: 6 }}><span className="pill">{ROLE[user.role] || user.role}</span></div>
      </div>

      <Card title="Details">
        <div className="kv">
          {row('Badge ID', user.badgeId)}
          {row('Role', ROLE[user.role])}
          {user.role !== 'admin' && row('Satsang Center', center?.name)}
          {user.role !== 'admin' && row('Programme', programme ? `${programme.name}${personal ? ' (only you)' : ''}` : 'Not set')}
          {row('Email', user.email)}
          {row('Contact no', user.phone)}
          {user.role === 'sewadar' && row('Login type', user.validUntil ? `Temporary, valid till ${fmt(user.validUntil)}` : 'Permanent')}
          {row('Account created', fmt(user.createdAt))}
        </div>
      </Card>

      {user.role === 'incharge' && <div className="banner info">You are the Incharge: full access to everything in {center?.name || 'your center'}.</div>}
      {user.role === 'admin' && <div className="banner info">You are the Admin: you manage centers and departments.</div>}
      {user.role === 'sewadar' && (
        <Card title="My access">
          <div className="list">
            {MODULES.map(([k, label]) => {
              const [text, tone] = LEVEL[(user.permissions || {})[k] || 'none'];
              return <div className="item" key={k}><span className="grow">{label}</span><span className={`pill ${tone}`}>{text}</span></div>;
            })}
          </div>
          <p className="muted" style={{ marginTop: 10 }}>Need more access? Ask your Incharge.</p>
        </Card>
      )}

      <div className="row">
        <Link className="btn ghost grow" to="/password"><KeyRound size={18} /> Change password</Link>
        <Link className="btn ghost grow" to="/settings"><Palette size={18} /> Settings</Link>
      </div>
      <p className="muted center">To change your name, email or contact number, ask {user.role === 'incharge' ? 'the Admin' : 'your Incharge'}.</p>
    </div>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wheat, Flame, CookingPot, Truck, Building2, LayoutDashboard, BarChart3, Settings, AlertCircle, ClipboardList, CalendarCheck, PackageCheck } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { useLoad, fmtRange, KIND } from '../components/ui.jsx';
import ProgrammePicker from '../components/ProgrammePicker.jsx';

const TILES = [
  { to: '/atta', module: 'atta', icon: Wheat, title: 'Atta & Ghan', sub: 'Atta room, ghan making', tone: 'amber' },
  { to: '/parsada', module: 'parsada', icon: PackageCheck, title: 'Parsada Packing', sub: 'Boxes & trolleys', tone: 'amber' },
  { to: '/kadhav', module: 'kadhav', icon: Flame, title: 'Kadhav', sub: 'Dal / Sabji cooking', tone: 'red' },
  { to: '/boiler', module: 'boiler', icon: CookingPot, title: 'Boiler', sub: 'Rice cooking', tone: 'teal' },
  { to: '/dispatch', module: 'dispatch', icon: Truck, title: 'Dispatch', sub: 'Send, move, return', tone: 'blue' },
  { to: '/dept', module: 'dept', icon: Building2, title: 'Department', sub: 'Food to other depts', tone: 'purple' },
  { to: '/records', module: null, icon: ClipboardList, title: 'Records', sub: 'Listings of this programme', tone: 'pink' },
  { to: '/dashboard', module: null, icon: LayoutDashboard, title: 'Dashboard', sub: 'Live status', tone: 'green' },
  { to: '/reports', module: 'reports', icon: BarChart3, title: 'Reports', sub: 'Analysis', tone: 'indigo' },
];

export default function Home() {
  const { user, programme, can, personal } = useApp();
  const [picker, setPicker] = useState(false);
  const tiles = TILES.filter((t) => !t.module || can(t.module, 'view'));
  const live = useLoad(() => api('/kitchen/containers', { query: { current: 1 } }).catch(() => null), []);
  const tally = (st) => (live.data ? Object.entries(KIND).map(([k, l]) => [l, live.data.filter((c) => c.status === st && c.kind === k).length]).filter(([, n]) => n > 0) : null);
  const ready = tally('ready');
  const atPlots = tally('at_plot');

  return (
    <div className="stack">
      {programme ? (
        <div className="hero">
          <div className="row between" style={{ position: 'relative', zIndex: 1 }}>
            <small><CalendarCheck size={14} style={{ verticalAlign: -2 }} /> {personal ? 'Your programme (only you)' : 'Current programme'}</small>
            {user.role === 'incharge' && <button className="btn sm" style={{ background: 'rgba(255,255,255,0.25)' }} onClick={() => setPicker(true)}>Change</button>}
          </div>
          <h2>{programme.name}</h2>
          {programme.startDate && <div style={{ position: 'relative', zIndex: 1, opacity: 0.9, fontSize: 14 }}><CalendarCheck size={14} style={{ verticalAlign: -2 }} /> {fmtRange(programme)}</div>}
          {ready !== null && (
            <div className="hstats">
              {ready.map(([l, n]) => <div className="hstat" key={`r${l}`}><b>{n}</b><span>{l} ready to send</span></div>)}
              {atPlots.map(([l, n]) => <div className="hstat" key={`a${l}`}><b>{n}</b><span>{l} at plots</span></div>)}
              {!ready.length && !atPlots.length && <div className="hstat"><b>0</b><span>Containers ready or at plots</span></div>}
            </div>
          )}
        </div>
      ) : (
        <div className="banner warn">
          <AlertCircle />
          <div>
            <b>No current programme</b>
            <div>{user.role === 'incharge' ? 'Create a Visit Programme in Setup and set it as current to start entries.' : 'Ask your Incharge to set the current Visit Programme.'}</div>
          </div>
        </div>
      )}
      <div className="tiles">
        {tiles.map(({ to, icon: Icon, title, sub, tone }) => (
          <Link className={`tile tone-${tone}`} to={to} key={to}>
            <span className="ico"><Icon size={30} /></span>
            <b>{title}</b>
            <small>{sub}</small>
          </Link>
        ))}
        {user.role === 'incharge' && (
          <Link className="tile tone-slate" to="/setup">
            <span className="ico"><Settings size={30} /></span>
            <b>Setup</b>
            <small>Kadhavs, plots, sewadars</small>
          </Link>
        )}
      </div>
      {picker && <ProgrammePicker onClose={() => setPicker(false)} />}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate, useLocation, Link } from 'react-router-dom';
import { CalendarCheck, BarChart3, Home as HomeIcon, KeyRound, LayoutDashboard, LogOut, Settings, ArrowLeft, ClipboardList, Soup, UserCircle, SlidersHorizontal } from 'lucide-react';
import { useApp } from './store.jsx';
import { Spinner, Toast } from './components/ui.jsx';
import Login, { ChangePassword } from './pages/Login.jsx';
import Admin from './pages/Admin.jsx';
import Home from './pages/Home.jsx';
import Setup from './pages/Setup.jsx';
import Atta from './pages/Atta.jsx';
import Parsada from './pages/Parsada.jsx';
import Kadhav from './pages/Kadhav.jsx';
import Boiler from './pages/Boiler.jsx';
import Dispatch from './pages/Dispatch.jsx';
import Dept from './pages/Dept.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Reports from './pages/Reports.jsx';
import Records from './pages/Records.jsx';
import ProgrammePicker from './components/ProgrammePicker.jsx';
import Profile from './pages/Profile.jsx';
import SettingsPage from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';
import { useRouteMeta } from './meta.js';
import ErrorBoundary from './components/ErrorBoundary.jsx';

function Shell({ children, title }) {
  const { user, center, programme, logout, can, personal, centerProgramme } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [loc.pathname]);
  const isAdmin = user.role === 'admin';
  const goBack = () => (window.history.state && window.history.state.idx > 0 ? nav(-1) : nav('/'));
  return (
    <>
      <header className="topbar">
        <span className="brandmark"><Soup size={22} /></span>
        <div className="title">
          <b>{isAdmin ? 'Langar Visit · Admin' : center?.name || 'Langar Visit'}</b>
          <small>{isAdmin ? user.name : `${programme ? programme.name : 'No programme set'} · ${user.name}`}</small>
        </div>
        {user.role === 'incharge' && <button className="icon-btn" onClick={() => setPicker(true)} aria-label="Change programme"><CalendarCheck size={20} /></button>}
        <div className="menu-wrap">
          <button className="avatar" onClick={() => setMenu((m) => !m)} aria-label="Profile menu" aria-expanded={menu}>{(user.name || '?').trim().charAt(0).toUpperCase()}</button>
          {menu && (
            <>
              <div className="menu-bg" onClick={() => setMenu(false)} />
              <div className="menu" role="menu">
                <div className="who"><b>{user.name}</b><span>{user.badgeId} · {user.role}</span></div>
                <Link to="/profile" onClick={() => setMenu(false)}><UserCircle size={20} /> My profile</Link>
                <Link to="/settings" onClick={() => setMenu(false)}><SlidersHorizontal size={20} /> Settings</Link>
                <Link to="/password" onClick={() => setMenu(false)}><KeyRound size={20} /> Change password</Link>
                <button className="danger" onClick={() => { setMenu(false); logout(); }}><LogOut size={20} /> Log out</button>
              </div>
            </>
          )}
        </div>
      </header>
      <main className="container">
        {personal && (
          <div className="banner warn" style={{ marginBottom: 12 }}>
            <CalendarCheck />
            <div className="grow"><b>{programme?.name}</b> · only for you<div className="muted" style={{ color: 'inherit' }}>Center is on {centerProgramme?.name || 'no programme'}</div></div>
            <button className="btn sm ghost" onClick={() => setPicker(true)}>Change</button>
          </div>
        )}
        {title && (
          <div className="pagehead" style={{ marginBottom: 12 }}>
            <button className="backbtn" onClick={goBack}><ArrowLeft size={20} /> Back</button>
            <h1>{title}</h1>
          </div>
        )}
        <ErrorBoundary resetKey={loc.pathname}>{children}</ErrorBoundary>
      </main>
      {!isAdmin && (
        <nav className="bottomnav">
          <NavLink to="/" end><HomeIcon size={22} />Home</NavLink>
          <NavLink to="/records"><ClipboardList size={22} />Records</NavLink>
          <NavLink to="/dashboard"><LayoutDashboard size={22} />Dashboard</NavLink>
          {can('reports', 'view') && <NavLink to="/reports"><BarChart3 size={22} />Reports</NavLink>}
          {user.role === 'incharge' && <NavLink to="/setup"><Settings size={22} />Setup</NavLink>}
        </nav>
      )}
      {picker && <ProgrammePicker onClose={() => setPicker(false)} />}
      <Toast />
    </>
  );
}

export default function App() {
  const { user, loading, programme } = useApp();
  const loc = useLocation();
  useRouteMeta(loc.pathname, user, !loading);
  if (loading) return <Spinner />;
  if (!user) {
    const known = ['/', '/login', '/records', '/dashboard', '/reports', '/setup', '/atta', '/parsada', '/kadhav', '/boiler', '/dispatch', '/dept', '/profile', '/settings', '/password'];
    return (<><Routes>{known.map((p) => <Route key={p} path={p} element={<Login />} />)}<Route path="/reports/:id" element={<Login />} /><Route path="*" element={<NotFound loggedIn={false} />} /></Routes><Toast /></>);
  }
  if (user.mustChangePassword) return <><ChangePassword forced /><Toast /></>;

  if (user.role === 'admin') {
    return (
      <Shell title={{ '/password': 'Change password', '/profile': 'My profile', '/settings': 'Settings' }[loc.pathname]}>
        <Routes>
          <Route path="/" element={<Admin />} />
          <Route path="/password" element={<ChangePassword />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    );
  }
  const page = (el, title) => <Shell title={title}>{el}</Shell>;
  return (
    <Routes key={user.role + (programme?.id || 'none')}>
      <Route path="/" element={page(<Home />)} />
      <Route path="/atta" element={page(<Atta />, 'Atta & Ghan')} />
      <Route path="/parsada" element={page(<Parsada />, 'Parsada Packing')} />
      <Route path="/kadhav" element={page(<Kadhav />, 'Kadhav')} />
      <Route path="/boiler" element={page(<Boiler />, 'Boiler')} />
      <Route path="/dispatch" element={page(<Dispatch />, 'Dispatch & Transfer')} />
      <Route path="/dept" element={page(<Dept />, 'Department Transfer')} />
      <Route path="/records" element={page(<Records />, 'Records')} />
      <Route path="/dashboard" element={page(<Dashboard />, 'Dashboard')} />
      <Route path="/reports" element={page(<Reports />, 'Reports')} />
      <Route path="/reports/:id" element={page(<Reports />, 'Reports')} />
      <Route path="/setup" element={user.role === 'incharge' ? page(<Setup />, 'Setup') : <Navigate to="/" />} />
      <Route path="/password" element={page(<ChangePassword />, 'Change password')} />
      <Route path="/profile" element={page(<Profile />, 'My profile')} />
      <Route path="/settings" element={page(<SettingsPage />, 'Settings')} />
      <Route path="*" element={page(<NotFound />)} />
    </Routes>
  );
}

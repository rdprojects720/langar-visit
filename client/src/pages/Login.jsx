import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Soup, LogIn, KeyRound, ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Field, TextInput, PasswordInput, Card } from '../components/ui.jsx';

export default function Login() {
  const { login, notify } = useApp();
  const [mode, setMode] = useState('login'); // login | forgot
  const [badgeId, setBadgeId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    const t = setTimeout(() => setSlow(true), 5000);
    try { await fn(); } catch (e) { notify(e.message, 'err'); } finally { clearTimeout(t); setSlow(false); setBusy(false); }
  };

  return (
    <div className="login stack">
      <div className="center">
        <div className="logo"><Soup size={40} /></div>
        <h1>Langar Visit Management</h1>
        <p className="muted">Sign in with your Badge ID or Email</p>
      </div>
      <Card>
        <form className="stack" onSubmit={(e) => e.preventDefault()}>
          <Field label="Badge ID or Email"><TextInput value={badgeId} onChange={(e) => setBadgeId(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" /></Field>
          {mode === 'login' && (
            <>
              <Field label="Password"><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
              <Btn busy={busy} type="submit" onClick={() => run(() => login(badgeId, password))}><LogIn /> Log in</Btn>
              <button type="button" className="link" onClick={() => setMode('forgot')}>Forgot password?</button>
            </>
          )}
          {mode === 'forgot' && (
            <>
              <p className="muted">Ask your Incharge (or the Admin, if you are an Incharge) to reset your password. After the reset your password is your Badge ID again, and you will be asked to choose a new one when you log in.</p>
              <button type="button" className="btn line block" onClick={() => setMode('login')}><ArrowLeft size={18} /> Back to login</button>
            </>
          )}
        </form>
      </Card>
      {slow && <div className="banner info">The server was asleep and is waking up. This can take up to a minute the first time. Please wait…</div>}
      <p className="muted center">First login? Your password is your Badge ID (you can log in with your Badge ID or your email).</p>
    </div>
  );
}

export function ChangePassword({ forced }) {
  const { user, refresh, notify, logout } = useApp();
  const nav = useNavigate();
  const [oldPassword, setOld] = useState(forced ? user.badgeId : '');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (n1 !== n2) return notify('Passwords do not match', 'err');
    setBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { oldPassword, newPassword: n1 } });
      notify('Password changed');
      await refresh();
      if (!forced) nav('/');
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };

  const body = (
    <Card title="Change password" icon={<KeyRound size={20} />}>
      <div className="stack">
        {forced && <div className="banner info">Welcome {user.name}! Please set your own password to continue.</div>}
        {!forced && <Field label="Current password"><PasswordInput value={oldPassword} onChange={(e) => setOld(e.target.value)} /></Field>}
        <Field label="New password" hint="At least 6 characters"><PasswordInput value={n1} onChange={(e) => setN1(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Confirm new password"><PasswordInput value={n2} onChange={(e) => setN2(e.target.value)} autoComplete="new-password" /></Field>
        <Btn busy={busy} onClick={save}>Save password</Btn>
        {forced && <button type="button" className="btn line block" onClick={logout}><ArrowLeft size={18} /> Back to login</button>}
      </div>
    </Card>
  );
  return forced ? <div className="login">{body}</div> : body;
}

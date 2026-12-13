import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home, SearchX } from 'lucide-react';

// Shown for any address that does not exist in the app. `loggedIn` decides where the buttons lead.
export default function NotFound({ loggedIn = true }) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const back = () => (window.history.state && window.history.state.idx > 0 ? nav(-1) : nav('/'));
  return (
    <div className="nf">
      <div className="nf-ico"><SearchX size={44} /></div>
      <div className="nf-code">404</div>
      <h1>Page not found</h1>
      <p className="muted">We could not find <b className="nf-path">{pathname}</b>. The link may be wrong or the page may have moved.</p>
      <div className="nf-actions">
        <Link className="btn" to="/"><Home size={20} /> {loggedIn ? 'Go to Home' : 'Go to Login'}</Link>
        {loggedIn && <button type="button" className="btn line" onClick={back}><ArrowLeft size={20} /> Go back</button>}
      </div>
    </div>
  );
}

import React from 'react';
import { Home, RefreshCw, TriangleAlert } from 'lucide-react';

// If any screen crashes, show this page instead of a blank white screen
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('Screen crashed:', error); }
  componentDidUpdate(prev) { if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false }); } // leaving the page clears the error
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="nf">
        <div className="nf-ico"><TriangleAlert size={44} /></div>
        <h1>Something went wrong</h1>
        <p className="muted">This page could not be shown. Your saved entries are safe. Please try again.</p>
        <div className="nf-actions">
          <button type="button" className="btn" onClick={() => window.location.reload()}><RefreshCw size={20} /> Reload page</button>
          <a className="btn line" href="/"><Home size={20} /> Go to Home</a>
        </div>
      </div>
    );
  }
}

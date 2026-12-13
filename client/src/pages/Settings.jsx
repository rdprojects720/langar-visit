import React, { useState } from 'react';
import { Check, Palette, RotateCcw } from 'lucide-react';
import { useApp } from '../store.jsx';
import { Btn, Card } from '../components/ui.jsx';
import { DEFAULT_THEME, PRESETS, gradientCss, sameTheme } from '../theme.js';

export default function Settings() {
  const { theme, setTheme, notify } = useApp();
  const preset = PRESETS.find((p) => sameTheme(p, theme));
  const [c1, setC1] = useState(theme.c1);
  const [c2, setC2] = useState(theme.c2);

  const pick = async (t) => { setC1(t.c1); setC2(t.c2); await setTheme({ c1: t.c1, c2: t.c2, name: t.name }); notify(`${t.name} theme applied`); };

  return (
    <div className="stack">
      <Card title="Theme colour" icon={<Palette size={18} />}>
        <p className="muted" style={{ marginTop: -4 }}>Pick the colours you like. It applies only to your login and is remembered on every device.</p>
        <div className="themes">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className={`theme ${preset?.id === p.id ? 'on' : ''}`} onClick={() => pick(p)}>
              <div className="sw" style={{ background: gradientCss(p) }} />
              {preset?.id === p.id && <span className="tick"><Check size={16} /></span>}
              {p.name}
            </button>
          ))}
        </div>
      </Card>

      <Card title="Make your own">
        <div className="stack">
          <div className="row">
            <label className="colorpick"><input type="color" value={c1} onChange={(e) => setC1(e.target.value)} /><span><b>Start</b><div className="muted">{c1}</div></span></label>
            <label className="colorpick"><input type="color" value={c2} onChange={(e) => setC2(e.target.value)} /><span><b>End</b><div className="muted">{c2}</div></span></label>
          </div>
          <div className="sw" style={{ height: 56, borderRadius: 16, background: gradientCss({ c1, c2 }) }} />
          <p className="muted">Very light colours are automatically deepened so white text stays readable.</p>
          <Btn onClick={async () => { await setTheme({ c1, c2, name: 'Custom' }); notify('Custom theme applied'); }}>Apply custom colours</Btn>
        </div>
      </Card>

      <div className="preview">
        <b>Preview</b>
        <div style={{ opacity: 0.92 }}>This is how headers, buttons and highlights will look.</div>
      </div>

      <Btn kind="line" onClick={() => pick(DEFAULT_THEME)}><RotateCcw size={18} /> Reset to Saffron</Btn>
    </div>
  );
}

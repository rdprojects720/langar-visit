import React, { useMemo, useState } from 'react';
import { Truck, ArrowLeftRight, RotateCcw, Check, Package, ShoppingCart, Soup, Salad, MapPin, CalendarDays, AlertCircle, ChevronLeft, ChevronRight, Utensils, PackageOpen } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Chips, Empty, Field, KIND, MEALS, RecentEntries, Segmented, Spinner, fmtDate, fmtRange, useLoad, useSubmit, num, kindText, countsByKind } from '../components/ui.jsx';

const KIND_ICON = {
  parsada_box: <Package size={20} />, parsada_trolley: <ShoppingCart size={20} />,
  dal_rehri: <Soup size={20} />, sabji_container: <Salad size={20} />, rice_trolley: <ShoppingCart size={20} />,
};
const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : '');

export default function Dispatch() {
  const { can } = useApp();
  const entry = can('dispatch', 'entry');
  const [tab, setTab] = useState('send');
  const [tick, setTick] = useState(0);
  const done = () => setTick((t) => t + 1);
  const plots = useLoad(() => api('/master/plots'), []);
  const containers = useLoad(() => api('/kitchen/containers'), [tick]);
  if (!plots.data || !containers.data) return <Spinner />;
  const ready = containers.data.filter((c) => c.status === 'ready');
  const atPlot = containers.data.filter((c) => c.status === 'at_plot');

  return (
    <div className="stack">
      {entry && <DispatchSettings />}
      {entry && (
        <Segmented value={tab} onChange={setTab} options={[
          { value: 'send', label: `Send (${ready.length} ready)`, icon: <Truck size={18} /> },
          { value: 'move', label: 'Move', icon: <ArrowLeftRight size={18} /> },
          { value: 'return', label: `Return${atPlot.length ? ` (${atPlot.length} at plots)` : ''}`, icon: <RotateCcw size={18} /> },
        ]} />
      )}
      {!plots.data.length && <Empty>No plots yet. Incharge can add plots in Setup.</Empty>}
      {entry && tab === 'send' && <Send plots={plots.data} ready={ready} atPlot={atPlot} onDone={done} />}
      {entry && tab === 'move' && <Move plots={plots.data} atPlot={atPlot} onDone={done} />}
      {entry && tab === 'return' && <Return plots={plots.data} atPlot={atPlot} onDone={done} />}
      {!entry && <PlotOverview plots={plots.data} atPlot={atPlot} />}
      <RecentEntries module="dispatch" types={['dispatch', 'plot_transfer', 'container_return', 'container_close']} refreshKey={tick} onChange={done} />
    </div>
  );
}

// The two things a dispatcher sets once and which then apply to every entry here until changed:
// the entry date (inside the programme's date range) and the meal being served
function DispatchSettings() {
  const { meal, setMeal, entryDate, setEntryDate, programme } = useApp();
  const min = programme?.startDate;
  const max = programme?.endDate;
  const shift = (n) => {
    const d = new Date(`${entryDate}T00:00:00`);
    d.setDate(d.getDate() + n);
    setEntryDate(d.toLocaleDateString('en-CA'));
  };
  return (
    <Card title="Dispatch settings" icon={<CalendarDays size={18} />}>
      <div className="stack">
        <Field label="Entry date" hint={`${min ? `Programme: ${fmtRange(programme)}. ` : ''}Every entry here uses this date until you change it.`}>
          <div className="datebox">
            <button type="button" onClick={() => shift(-1)} disabled={!!min && entryDate <= min} aria-label="Previous day"><ChevronLeft /></button>
            <input type="date" className="input" value={entryDate} min={min} max={max} onChange={(e) => e.target.value && setEntryDate(e.target.value)} />
            <button type="button" onClick={() => shift(1)} disabled={!!max && entryDate >= max} aria-label="Next day"><ChevronRight /></button>
          </div>
        </Field>
        <Field label="Meal being served">
          <Segmented value={meal} onChange={setMeal} options={MEALS} />
        </Field>
      </div>
    </Card>
  );
}

const plotChips = (plots, atPlot, exclude) => plots.filter((p) => p.id !== exclude).map((p) => ({
  value: p.id, label: `Plot ${p.plotNo}`, icon: <MapPin size={20} />,
  sub: `${kindText(countsByKind(atPlot.filter((c) => c.plotId === p.id)), 'nothing here')} · ${num(p.capacity)} sangat`,
}));
const plotsWithItems = (plots, atPlot) => plotChips(plots, atPlot).filter((o) => atPlot.some((c) => c.plotId === o.value));

function ContainerPicker({ list, sel, setSel }) {
  const kinds = useMemo(() => [...new Set(list.map((c) => c.kind))], [list]);
  if (!list.length) return <Empty>Nothing in this queue</Empty>;
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  return (
    <div className="stack">
      {kinds.map((k) => {
        const items = list.filter((c) => c.kind === k);
        const allOn = items.every((c) => sel.includes(c.id));
        return (
          <div key={k}>
            <div className="row between">
              <b style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{KIND_ICON[k]} {KIND[k]} ({items.length})</b>
              <button className="link" onClick={() => setSel(allOn ? sel.filter((id) => !items.some((c) => c.id === id)) : [...new Set([...sel, ...items.map((c) => c.id)])])}>{allOn ? 'Clear' : 'Select all'}</button>
            </div>
            {items.map((c) => (
              <button key={c.id} type="button" className={`pick ${sel.includes(c.id) ? 'on' : ''}`} onClick={() => toggle(c.id)}>
                <span className="box">{sel.includes(c.id) && <Check size={16} />}</span>
                <span className="grow"><b>{c.label}</b><span className="muted">{num(c.qty)} {c.unit}{c.sangat ? ` · ${c.sangat} sangat` : ''}{c.plotNo ? ` · Plot ${c.plotNo}` : ''}{c.mealType ? ` · ${cap(c.mealType)}` : ''}{c.dispatchDate ? ` · ${fmtDate(c.dispatchDate)}` : ''}</span></span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function Send({ plots, ready, atPlot, onDone }) {
  const { meal, entryDate } = useApp();
  const [plotId, setPlotId] = useState('');
  const [sel, setSel] = useState([]);
  const { submit, busy } = useSubmit('dispatch', () => { setSel([]); onDone(); }, { meal: true, date: true });
  // warn (never block) when this send would take the plot past its maximum
  const plot = plots.find((p) => p.id === plotId);
  const picked = ready.filter((c) => sel.includes(c.id));
  const nowHere = atPlot.filter((c) => c.plotId === plotId);
  const parsadaAfter = [...nowHere, ...picked].filter((c) => c.kind.startsWith('parsada')).reduce((a, c) => a + (c.qty || 0), 0);
  const dalAfter = [...nowHere, ...picked].filter((c) => c.kind === 'dal_rehri').length;
  const warns = [];
  if (plot?.maxParsada && parsadaAfter > plot.maxParsada) warns.push(`Parsada at Plot ${plot.plotNo} would be ${num(parsadaAfter)}; its maximum is ${num(plot.maxParsada)}.`);
  if (plot?.maxDalRehri && dalAfter > plot.maxDalRehri) warns.push(`Dal Rehri at Plot ${plot.plotNo} would be ${dalAfter}; its maximum is ${plot.maxDalRehri}.`);
  return (
    <>
      <Card title="1. Choose plot" icon={<MapPin size={18} />}>
        <Chips value={plotId} onChange={setPlotId} options={plotChips(plots, atPlot)} />
      </Card>
      <Card title={`2. Ready to send (${kindText(countsByKind(ready), 'nothing ready')})`} icon={<Truck size={18} />}>
        <ContainerPicker list={ready} sel={sel} setSel={setSel} />
      </Card>
      {warns.map((w) => <div className="banner warn" key={w}><AlertCircle /> {w} You can still send.</div>)}
      <Btn busy={busy} disabled={!plotId || !sel.length} onClick={() => submit({ plotId, containerIds: sel }, 'Sent to plot')}>
        <Truck /> Send {sel.length ? kindText(countsByKind(ready.filter((c) => sel.includes(c.id)))) : ''} to {plotId ? `Plot ${plots.find((p) => p.id === plotId)?.plotNo}` : 'plot'}
      </Btn>
      <p className="muted center"><Utensils size={14} style={{ verticalAlign: -2 }} /> {cap(meal)} · {fmtDate(entryDate, true)}</p>
    </>
  );
}

function Move({ plots, atPlot, onDone }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sel, setSel] = useState([]);
  const { submit, busy } = useSubmit('plot_transfer', () => { setSel([]); onDone(); }, { date: true });
  const here = atPlot.filter((c) => c.plotId === from);
  return (
    <>
      <Card title="1. Move from" icon={<MapPin size={18} />}>
        <Chips value={from} onChange={(v) => { setFrom(v); setSel([]); if (to === v) setTo(''); }} options={plotsWithItems(plots, atPlot)} />
        {!atPlot.length && <Empty>Nothing is at any plot yet</Empty>}
      </Card>
      {from && <Card title="2. Pick containers" icon={<ArrowLeftRight size={18} />}><ContainerPicker list={here} sel={sel} setSel={setSel} /></Card>}
      {sel.length > 0 && <Card title="3. Move to" icon={<MapPin size={18} />}><Chips value={to} onChange={setTo} options={plotChips(plots, atPlot, from)} /></Card>}
      <Btn busy={busy} disabled={!to || !sel.length} onClick={() => submit({ toPlotId: to, containerIds: sel }, 'Moved')}>
        <ArrowLeftRight /> Move {sel.length ? kindText(countsByKind(here.filter((c) => sel.includes(c.id)))) : ''}
      </Btn>
    </>
  );
}

// Return back of things from a plot: empty (used up) or still carrying food (goes back to the Ready queue)
function Return({ plots, atPlot, onDone }) {
  const [plotId, setPlotId] = useState('');
  const [sel, setSel] = useState([]);
  const [condition, setCondition] = useState('empty');
  const { submit, busy } = useSubmit('container_return', () => { setSel([]); onDone(); }, { date: true });
  return (
    <>
      <div className="banner info"><RotateCcw /> <div>Bring containers back from a plot. <b>Empty</b> ones are free to use again. Ones <b>still with food</b> return to the Ready queue so you can send them to another plot.</div></div>
      <Card title="1. Return from" icon={<MapPin size={18} />}>
        <Chips value={plotId} onChange={(v) => { setPlotId(v); setSel([]); }} options={plotsWithItems(plots, atPlot)} />
        {!atPlot.length && <Empty>Nothing is at any plot yet</Empty>}
      </Card>
      {plotId && <Card title="2. Pick containers" icon={<PackageOpen size={18} />}><ContainerPicker list={atPlot.filter((c) => c.plotId === plotId)} sel={sel} setSel={setSel} /></Card>}
      {sel.length > 0 && (
        <Card title="3. Condition" icon={<RotateCcw size={18} />}>
          <Chips cols={2} value={condition} onChange={setCondition} options={[
            { value: 'empty', label: 'Empty', sub: 'Used up', icon: <PackageOpen size={22} /> },
            { value: 'with_food', label: 'Still has food', sub: 'Back to Ready', icon: <Utensils size={22} /> },
          ]} />
        </Card>
      )}
      <Btn busy={busy} kind="ok" disabled={!sel.length} onClick={() => submit({ containerIds: sel, condition }, 'Returned')}>
        <RotateCcw /> Return {sel.length ? kindText(countsByKind(atPlot.filter((c) => sel.includes(c.id)))) : ''}
      </Btn>
    </>
  );
}

function PlotOverview({ plots, atPlot }) {
  return (
    <Card title="At plots" icon={<MapPin size={18} />}>
      <div className="list">
        {plots.map((p) => {
          const items = atPlot.filter((c) => c.plotId === p.id);
          return <div className="item" key={p.id}><div className="grow"><b>Plot {p.plotNo}</b><span className="muted">{items.map((c) => c.label).join(', ') || 'Nothing yet'}</span></div><span className="pill">{items.length} {items.length === 1 ? 'container' : 'containers'}</span></div>;
        })}
      </div>
    </Card>
  );
}

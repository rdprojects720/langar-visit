import React, { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarDays, ClipboardList, Download, Flame, CookingPot, Layers, PackageCheck, Printer, Truck, Utensils, Building2, MapPin, ChevronRight, ShieldAlert } from 'lucide-react';
import { api } from '../api.js';
import { useApp } from '../store.jsx';
import { Btn, Card, Empty, KIND, MEALS, Spinner, Stat, entryText, fmtDate, useLoad, num } from '../components/ui.jsx';
import { Bars, Columns, DonutBlock, LineChart, StackedBars, KIND_COLOR, SERIES, plotCheck, LEVEL_TEXT } from '../components/charts.jsx';
import NotFound from './NotFound.jsx';

const KINDS = Object.entries(KIND); // [key, label]
const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);
const days = (r) => Object.entries(r.byDay).sort(([a], [b]) => a.localeCompare(b)); // oldest first
const istDay = (iso) => new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------
// Each report: id, title, icon, blurb, and build(r) -> { stats?, charts?, tables: [{ title, head, rows, total? }] }
// (r = the /reports answer for the chosen programme and dates). The Entry log is special (needs the entries).
// ---------------------------------------------------------------------------------------------
const REPORTS = [
  {
    id: 'summary', title: 'Programme summary', icon: BarChart3, tone: 'indigo', blurb: 'All the main totals in one place',
    build: (r) => {
      const t = r.totals;
      return {
        stats: [['Atta received', t.attaReceivedKg, ' Kg'], ['Ghan made', t.ghanMadeKg, ' Kg'], ['Parsada packed', t.parsadaPacked], ['Dal filled', t.dalKg, ' Kg'], ['Sabji filled', t.sabjiKg, ' Kg'], ['Rice filled', t.riceKg, ' Kg'], ['Sent to plots (dispatches)', t.dispatches], ...KINDS.map(([k, l]) => [`${l} returned`, t.containersReturned[k] || 0]), ['Dept sangat', t.deptSangat]],
        tables: [{ title: 'Containers sent and returned', head: ['Type', 'Sent (containers)', 'Returned (containers)'], rows: KINDS.map(([k, l]) => [l, t.containersDispatched[k] || 0, t.containersReturned[k] || 0]) }],
        stacked: { title: 'Sent vs returned, by container type', rows: KINDS.map(([k, l]) => ({ label: l, parts: [{ label: 'Sent', value: t.containersDispatched[k] || 0, color: '#2a78d6' }, { label: 'Returned', value: t.containersReturned[k] || 0, color: '#eda100' }] })) },
        line: { title: 'Day by day', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Dispatches', color: '#2a78d6', values: days(r).map(([, x]) => x.totals.dispatches) }, { name: 'Containers returned', color: '#eb6834', values: days(r).map(([, x]) => x.totals.returns) }] },
      };
    },
  },
  {
    id: 'daywise', title: 'Day-wise report', icon: CalendarDays, tone: 'amber', blurb: 'Every figure for each date',
    build: (r) => ({
      tables: [{
        title: 'By date',
        head: ['Date', 'Atta Kg', 'Ghan Kg', 'Parsada', 'Dal Kg', 'Sabji Kg', 'Rice Kg', 'Dispatches', 'Returns', 'Dept sangat'],
        rows: days(r).map(([d, x]) => [fmtDate(d, true), x.totals.attaReceivedKg, x.totals.ghanMadeKg, x.totals.parsadaPacked, x.totals.dalKg, x.totals.sabjiKg, x.totals.riceKg, x.totals.dispatches, x.totals.returns, x.totals.deptSangat]),
        total: true,
      }],
      charts: [{ title: 'Dispatches per day', bars: days(r).map(([d, x]) => ({ label: fmtDate(d), value: x.totals.dispatches })) }],
      line: { title: 'Food filled per day (Kg)', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Dal', color: KIND_COLOR.dal_rehri, values: days(r).map(([, x]) => x.totals.dalKg) }, { name: 'Sabji', color: KIND_COLOR.sabji_container, values: days(r).map(([, x]) => x.totals.sabjiKg) }, { name: 'Rice', color: KIND_COLOR.rice_trolley, values: days(r).map(([, x]) => x.totals.riceKg) }] },
    }),
  },
  {
    id: 'atta', title: 'Atta & Ghan', icon: Layers, tone: 'amber', blurb: 'Atta received, ghan made, stock in room',
    build: (r) => {
      const t = r.totals;
      return {
        stats: [['Atta received', t.attaReceivedKg, ' Kg'], ['Atta used for ghan', t.attaToGhanKg, ' Kg'], ['Atta in room', Math.round((t.attaReceivedKg - t.attaToGhanKg) * 100) / 100, ' Kg'], ['Ghan made', t.ghanMadeKg, ' Kg']],
        tables: [
          { title: 'Ghan by size', head: ['Size', 'Number of ghan', 'Weight (Kg)'], rows: [25, 50, 75, 100].map((s) => [`${s} Kg`, t.ghanBySize[s] || 0, (t.ghanBySize[s] || 0) * s]), total: true },
          { title: 'By date', head: ['Date', 'Atta received Kg', 'Ghan made Kg'], rows: days(r).map(([d, x]) => [fmtDate(d, true), x.totals.attaReceivedKg, x.totals.ghanMadeKg]), total: true },
        ],
        columns: { title: 'Ghan made per size (number of ghan)', data: [25, 50, 75, 100].map((s, i) => ({ label: `${s} Kg`, value: t.ghanBySize[s] || 0, color: SERIES[i] })) },
        line: { title: 'Atta received vs ghan made (Kg)', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Atta received', color: '#eda100', values: days(r).map(([, x]) => x.totals.attaReceivedKg) }, { name: 'Ghan made', color: '#2a78d6', values: days(r).map(([, x]) => x.totals.ghanMadeKg) }] },
      };
    },
  },
  {
    id: 'parsada', title: 'Parsada packing', icon: PackageCheck, tone: 'orange', blurb: 'Boxes and trolleys packed, parsada count',
    build: (r) => ({
      stats: [['Parsada packed', r.totals.parsadaPacked], ['Boxes / trolleys packed', r.totals.parsadaContainers]],
      tables: [
        { title: 'By container', head: ['Container', 'Packed', 'Parsada'], rows: [['Parsada Box', r.parsada.box.containers, r.parsada.box.qty], ['Parsada Trolley', r.parsada.trolley.containers, r.parsada.trolley.qty]], total: true },
        { title: 'By date', head: ['Date', 'Boxes / trolleys', 'Parsada'], rows: days(r).map(([d, x]) => [fmtDate(d, true), x.totals.parsadaContainers, x.totals.parsadaPacked]), total: true },
      ],
      line: { title: 'Parsada packed per day (parsada)', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Parsada', color: KIND_COLOR.parsada_box, values: days(r).map(([, x]) => x.totals.parsadaPacked) }] },
      donut: { title: 'Parsada by container', data: [{ label: 'Box', value: r.parsada.box.qty, color: KIND_COLOR.parsada_box }, { label: 'Trolley', value: r.parsada.trolley.qty, color: KIND_COLOR.parsada_trolley }] },
    }),
  },
  {
    id: 'kadhav', title: 'Kadhav (Dal & Sabji)', icon: Flame, tone: 'red', blurb: 'Cooking per kadhav, containers filled',
    build: (r) => ({
      stats: [['Dal filled', r.totals.dalKg, ' Kg'], ['Sabji filled', r.totals.sabjiKg, ' Kg']],
      tables: [
        { title: 'Cooked in each kadhav', head: ['Kadhav', 'Batches', 'Dal Kg', 'Sabji Kg'], rows: r.byKadhav.map((k) => [k.label, k.batches, k.dalKg, k.sabjiKg]), total: true },
        { title: 'Filled into containers, by date', head: ['Date', 'Dal Kg', 'Sabji Kg'], rows: days(r).map(([d, x]) => [fmtDate(d, true), x.totals.dalKg, x.totals.sabjiKg]), total: true },
      ],
      stacked: { title: 'Cooked in each kadhav (Kg)', rows: r.byKadhav.map((k) => ({ label: k.label, parts: [{ label: 'Dal', value: k.dalKg, color: KIND_COLOR.dal_rehri }, { label: 'Sabji', value: k.sabjiKg, color: KIND_COLOR.sabji_container }] })) },
      line: { title: 'Dal and sabji filled per day (Kg)', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Dal', color: KIND_COLOR.dal_rehri, values: days(r).map(([, x]) => x.totals.dalKg) }, { name: 'Sabji', color: KIND_COLOR.sabji_container, values: days(r).map(([, x]) => x.totals.sabjiKg) }] },
    }),
  },
  {
    id: 'rice', title: 'Boiler (Rice)', icon: CookingPot, tone: 'teal', blurb: 'Rice cooked per boiler, trolleys filled',
    build: (r) => ({
      stats: [['Rice filled', r.totals.riceKg, ' Kg']],
      tables: [
        { title: 'Cooked in each boiler', head: ['Boiler', 'Batches', 'Rice Kg'], rows: r.byBoiler.map((b) => [b.label, b.batches, b.riceKg]), total: true },
        { title: 'Filled into rice trolleys, by date', head: ['Date', 'Rice Kg'], rows: days(r).map(([d, x]) => [fmtDate(d, true), x.totals.riceKg]), total: true },
      ],
      columns: { title: 'Rice cooked in each boiler (Kg)', data: r.byBoiler.map((b) => ({ label: b.label, value: b.riceKg, color: KIND_COLOR.rice_trolley })) },
      line: { title: 'Rice filled per day (Kg)', labels: days(r).map(([d]) => fmtDate(d)), series: [{ name: 'Rice', color: KIND_COLOR.rice_trolley, values: days(r).map(([, x]) => x.totals.riceKg) }] },
    }),
  },
  {
    id: 'plots', title: 'Dispatch by plot', icon: MapPin, tone: 'blue', blurb: 'What each plot received and returned',
    build: (r) => ({
      stats: [['Dispatches', r.totals.dispatches], ...KINDS.map(([k, l]) => [`${l} sent`, r.totals.containersDispatched[k] || 0]), ...KINDS.map(([k, l]) => [`${l} returned`, r.totals.containersReturned[k] || 0])],
      tables: [{
        title: 'By plot (all figures are containers except Parsada = parsada count)', head: ['Plot', ...KINDS.map(([, l]) => l), 'Parsada', 'Dal rehri', 'Returned'],
        rows: r.byPlot.map((p) => [p.plotNo, ...KINDS.map(([k]) => p.byKind[k] || 0), p.parsadaQty || 0, p.dalRehri || 0, p.returned || 0]), total: true,
      }],
      stacked: { title: 'Sent per plot, by container type', rows: r.byPlot.map((p) => ({ label: `Plot ${p.plotNo}`, parts: KINDS.map(([k, l]) => ({ label: l, value: p.byKind[k] || 0, color: KIND_COLOR[k] })) })) },
      donut: { title: 'Sent, by container type', data: KINDS.map(([k, l]) => ({ label: l, value: r.totals.containersDispatched[k] || 0, color: KIND_COLOR[k] })) },
    }),
  },
  {
    id: 'meals', title: 'Dispatch by meal', icon: Utensils, tone: 'pink', blurb: 'Breakfast, lunch and dinner dispatches',
    build: (r) => ({
      tables: [
        { title: 'By meal', head: ['Meal', 'Dispatches', ...KINDS.map(([, l]) => l)], rows: MEALS.map((m) => { const x = r.byMeal[m.value]; return [m.label, x.dispatches, ...KINDS.map(([k]) => x.byKind[k] || 0)]; }), total: true },
        { title: 'By date and meal', head: ['Date', 'Meal', 'Dispatches', ...KINDS.map(([, l]) => l)], rows: days(r).flatMap(([d, x]) => MEALS.map((m) => [fmtDate(d, true), m.label, x.meals[m.value].dispatches, ...KINDS.map(([k]) => x.meals[m.value].byKind[k] || 0)]).filter((row) => row[2] > 0)) },
      ],
      stacked: { title: 'Containers by meal, by type', rows: MEALS.map((m) => ({ label: m.label, parts: KINDS.map(([k, l]) => ({ label: l, value: r.byMeal[m.value].byKind[k] || 0, color: KIND_COLOR[k] })) })) },
    }),
  },
  {
    id: 'departments', title: 'Departments', icon: Building2, tone: 'purple', blurb: 'Sangat served to each department',
    build: (r) => ({
      stats: [['Dept sangat', r.totals.deptSangat]],
      tables: [{ title: 'By department', head: ['Department', 'Sangat served'], rows: r.byDept.map((d) => [d.name, d.total]), total: true }],
      charts: [{ title: 'Sangat served', bars: r.byDept.map((d) => ({ label: d.name, value: d.total })) }],
      donut: { title: 'Share of sangat by department', data: r.byDept.slice(0, 8).map((d, i) => ({ label: d.name, value: d.total, color: SERIES[i] })) },
    }),
  },
  {
    id: 'limits', title: 'Plot limits check', icon: ShieldAlert, tone: 'red', blurb: 'Which plots are over or near their maximum',
    build: (r) => {
      const rows = (r.plotsNow || []).map((p) => ({ p, c: plotCheck(p) }));
      const n = (l) => rows.filter((x) => x.c.level === l).length;
      return {
        stats: [['Over the limit (plots)', n('over')], ['Almost full (plots)', n('near')], ['Within limits (plots)', n('ok')], ['No limit set (plots)', n('none')]],
        note: 'Live check of what is at each plot right now, against the maximums set in Setup > Plots. Dates above do not change it.',
        tables: [{
          title: 'Every plot against its limits',
          head: ['Plot', 'Parsada now', 'Max parsada', 'Extra parsada', 'Dal rehri now', 'Max dal rehri', 'Extra dal rehri', ...KINDS.map(([, l]) => `${l} here`), 'Status'],
          rows: rows.map(({ p, c }) => [p.plotNo, p.parsadaQty, p.maxParsada || '-', Math.max(p.parsadaQty - (p.maxParsada || Infinity), 0) || 0, p.dalRehri, p.maxDalRehri || '-', Math.max(p.dalRehri - (p.maxDalRehri || Infinity), 0) || 0, ...KINDS.map(([k]) => (p.items || {})[k] || 0), LEVEL_TEXT[c.level]]),
        }],
        columns: { title: 'Parsada at each plot, against its maximum', data: rows.filter(({ p }) => p.parsadaQty > 0 || p.maxParsada).map(({ p }) => ({ label: `Plot ${p.plotNo}`, value: p.parsadaQty, max: p.maxParsada || 0, color: KIND_COLOR.parsada_box })) },
        columns2: { title: 'Dal Rehri at each plot, against its maximum', data: rows.filter(({ p }) => p.dalRehri > 0 || p.maxDalRehri).map(({ p }) => ({ label: `Plot ${p.plotNo}`, value: p.dalRehri, max: p.maxDalRehri || 0, color: KIND_COLOR.dal_rehri })) },
      };
    },
  },
  { id: 'log', title: 'Entry log', icon: ClipboardList, tone: 'slate', blurb: 'Every entry, with who made it and when', log: true },
];

// ---------------------------------------------------------------------------------------------
export default function Reports() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const rep = REPORTS.find((x) => x.id === id);
  if (id && !rep) return <NotFound />; // unknown report address
  return rep ? <ReportPage rep={rep} sp={sp} /> : <Hub sp={sp} />;
}

function Hub({ sp }) {
  const { programme } = useApp();
  const qs = sp.toString() ? `?${sp.toString()}` : '';
  return (
    <div className="stack">
      <div className="banner info"><BarChart3 /> <div><b>{programme ? programme.name : 'Reports'}</b><div className="muted" style={{ color: 'inherit' }}>Pick a report. You can choose the programme and dates inside each one.</div></div></div>
      <div className="list">
        {REPORTS.map(({ id, title, icon: Icon, blurb, tone }) => (
          <Link className="item linkrow" key={id} to={`/reports/${id}${qs}`}>
            <span className={`dot tone-${tone}`}><Icon size={22} /></span>
            <div className="grow"><b>{title}</b><span className="muted">{blurb}</span></div>
            <ChevronRight size={20} />
          </Link>
        ))}
      </div>
    </div>
  );
}

function ReportPage({ rep, sp }) {
  const { programme, notify } = useApp();
  const pid = sp.get('p') || programme?.id || 'all';
  const from = sp.get('from') || '';
  const to = sp.get('to') || '';
  const [, setSp] = useSearchParams();
  const set = (k, v) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const progs = useLoad(() => api('/master/programmes'), []);
  const data = useLoad(() => (rep.log
    ? api('/entries', { query: { programmeId: pid, limit: 1000 } }).then((list) => ({ log: list.filter((e) => { const d = e.entryDate || istDay(e.createdAt); return (!from || d >= from) && (!to || d <= to); }) }))
    : api('/reports', { query: { programmeId: pid, from, to } })), [rep.id, pid, from, to]);

  const r = data.data;
  const built = useMemo(() => {
    if (!r || rep.log || !r.programme) return null;
    try { return rep.build(r); } catch (e) { console.error(e); return { error: true }; }
  }, [r, rep]);
  const logRows = r?.log ? r.log.map((e) => [fmtDate(e.entryDate || istDay(e.createdAt), true), new Date(e.createdAt).toLocaleTimeString('en-IN'), e.mealType || '', entryText(e), e.createdByName]) : null;
  const logHead = ['Date', 'Time', 'Meal', 'Details', 'Entered by'];

  const exportCsv = () => {
    const parts = [];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const add = (title, head, rows) => { if (title) parts.push(esc(title)); parts.push(head.map(esc).join(',')); rows.forEach((x) => parts.push(x.map(esc).join(','))); parts.push(''); };
    if (rep.log) add(rep.title, logHead, logRows);
    else (built?.tables || []).forEach((t) => add(t.title, t.head, withTotal(t)));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([parts.join('\n')], { type: 'text/csv' }));
    a.download = `langar-${rep.id}-${Date.now()}.csv`;
    a.click();
    notify('Report downloaded');
  };

  return (
    <div className="stack">
      <Card title="Filters">
        <div className="stack noprint">
          <select className="input" value={pid} onChange={(e) => set('p', e.target.value)} aria-label="Programme">
            <option value="all">All programmes</option>
            {(progs.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.isCurrent ? ' (current)' : ''}</option>)}
          </select>
          <div className="row">
            <input className="input grow" type="date" value={from} onChange={(e) => set('from', e.target.value)} aria-label="From date" />
            <input className="input grow" type="date" value={to} onChange={(e) => set('to', e.target.value)} aria-label="To date" />
          </div>
          <div className="row">
            <div className="grow"><Btn kind="ghost" onClick={exportCsv} disabled={!r}><Download size={18} /> Export CSV</Btn></div>
            <div className="grow"><Btn kind="ghost" onClick={() => window.print()}><Printer size={18} /> Print</Btn></div>
          </div>
        </div>
      </Card>

      {data.err && <div className="banner bad">{data.err}</div>}
      {!r ? <Spinner /> : rep.log ? (
        <Card title={`${rep.title} · ${r.log.length} entries`}>
          {!r.log.length ? <Empty>No entries for these dates</Empty> : <Table head={logHead} rows={logRows} numeric={false} />}
        </Card>
      ) : !r.programme ? <Empty>No programme found</Empty> : built?.error ? <div className="banner bad">This report could not be built. Please refresh and try again.</div> : (
        <>
          <div className="banner info"><rep.icon /><div><b>{rep.title}</b><div className="muted" style={{ color: 'inherit' }}>{r.programme.name}{from || to ? ` · ${from ? fmtDate(from, true) : 'start'} to ${to ? fmtDate(to, true) : 'today'}` : ''} · {r.entryCount} entries</div></div></div>
          {built.note && <div className="banner info">{built.note}</div>}
          {built.stats && <div className="stats">{built.stats.map(([l, v, u]) => <Stat key={l} label={l} value={v} unit={u?.trim()} />)}</div>}
          {built.donut && built.donut.data.some((d) => d.value > 0) && <Card title={built.donut.title}><DonutBlock data={built.donut.data} title={built.donut.title} /></Card>}
          {built.line && built.line.labels.length > 0 && built.line.series.some((x) => x.values.some((v) => v > 0)) && <Card title={built.line.title}><LineChart labels={built.line.labels} series={built.line.series} /></Card>}
          {[built.columns, built.columns2].filter((c) => c && c.data.length && c.data.some((d) => d.value > 0)).map((c) => <Card key={c.title} title={c.title}><Columns data={c.data} /></Card>)}
          {built.stacked && built.stacked.rows.some((x) => x.parts.some((q) => q.value > 0)) && <Card title={built.stacked.title}><StackedBars rows={built.stacked.rows} /></Card>}
          {(built.charts || []).filter((c) => c.bars.some((b) => b.value > 0)).map((c) => <Card key={c.title} title={c.title}><Bars data={c.bars} /></Card>)}
          {built.tables.map((t) => (
            <Card key={t.title} title={t.title}>{!t.rows.length ? <Empty>No data</Empty> : <Table head={t.head} rows={withTotal(t)} boldLast={t.total} />}</Card>
          ))}
        </>
      )}
    </div>
  );
}

function withTotal(t) {
  if (!t.total || !t.rows.length) return t.rows;
  return [...t.rows, ['Total', ...t.head.slice(1).map((_, i) => (t.rows.every((row) => typeof row[i + 1] === 'number') ? Math.round(sum(t.rows, (row) => row[i + 1]) * 100) / 100 : ''))]];
}

function Table({ head, rows, numeric = true, boldLast }) {
  return (
    <div className="tablewrap">
      <table className="t">
        <thead><tr>{head.map((h, i) => <th key={h} className={numeric && i ? 'n' : ''}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => (
          <tr key={i} className={row[row.length - 1] === 'OVER LIMIT' ? 'row-over' : row[row.length - 1] === 'Almost full' ? 'row-near' : ''} style={boldLast && i === rows.length - 1 ? { fontWeight: 800 } : undefined}>{row.map((c, j) => <td key={j} className={numeric && j ? 'n' : ''}>{numeric && j && typeof c === 'number' ? num(c) : c}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

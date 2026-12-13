import React, { useEffect, useState } from 'react';
import { RefreshCw, Wheat, Flame, CookingPot, Truck, Building2, PackageCheck, MapPin, AlertTriangle, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { Card as UiCard, Empty, KIND, Spinner, Stat, useLoad, num, MEALS, kindText } from '../components/ui.jsx';
import { motion } from 'framer-motion';
import { Stagger, Rise, LiveDot } from '../components/motion.jsx';
import { DonutBlock, Meter, KIND_COLOR, plotSlices, Columns, StackedBars, PlotMaxChart, plotCheck, LEVEL_TEXT } from '../components/charts.jsx';

const POLL_MS = 120000; // dashboard auto-refresh interval

// every dashboard card slides up in turn when the page opens
const Card = (p) => <Rise><UiCard {...p} /></Rise>;

// Each block asks for its own data and shows a placeholder until it arrives, so the page never waits for the slowest part
function Block({ name, tick, h = 120, children }) {
  const { data, err, reload } = useLoad(() => api('/dashboard', { query: { section: name, fresh: tick ? 1 : undefined } }), []);
  useEffect(() => { if (tick) reload(); }, [tick]); // eslint-disable-line
  // Live refresh every 2 minutes, and only while this tab is actually visible.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') reload(); }, POLL_MS);
    return () => clearInterval(t);
  }, []); // eslint-disable-line
  if (err && !data) return <div className="banner bad">{err}</div>;
  if (!data) return <div className="skeleton" style={{ height: h }} aria-busy="true" aria-label="Loading" />;
  const v = data.sections?.[name];
  return v ? children(v) : null;
}

export default function Dashboard() {
  const { data, err, reload } = useLoad(() => api('/dashboard', { query: { section: 'head' } }), []);
  const [tick, setTick] = useState(0);
  if (err) return <div className="banner bad">{err}</div>;
  if (!data) return <div className="stack"><div className="skeleton" style={{ height: 48 }} /><div className="skeleton" style={{ height: 120 }} /><div className="skeleton" style={{ height: 120 }} /></div>;
  if (!data.programme) return <Empty>No current programme. Ask your Incharge to set one.</Empty>;
  const vis = new Set(data.visible || []);
  const none = !vis.size;

  return (
    <Stagger className="stack">
      <Rise className="row between">
        <div><h2>{data.programme.name}</h2><span className="muted livetag"><LiveDot /> Live · refreshes every 2 min · tap ↻ for now</span></div>
        <motion.button className="icon-btn" style={{ background: 'var(--brand-soft)', color: 'var(--brand-dark)' }} onClick={() => { reload(); setTick((t) => t + 1); }} aria-label="Refresh" whileTap={{ rotate: 360, scale: 0.9 }} transition={{ duration: 0.5 }}><RefreshCw size={20} /></motion.button>
      </Rise>
      {none && <Empty>You do not have access to any dashboard sections.</Empty>}

      {vis.has('atta') && (
        <Block name="atta" tick={tick} h={110}>{(v) => (
        <Card title="Atta & Ghan" icon={<Wheat size={20} />}>
          <div className="stats">
            <Stat label="Atta received" value={v.receivedKg} unit="Kg" />
            <Stat label="In Atta Room" value={v.inRoomKg} unit="Kg" neg={v.inRoomKg < 0} />
            <Stat label="Ghan made" value={v.ghanMadeKg} unit="Kg" />
            <Stat label="Pending ghan" value={v.ghanPendingKg} unit="Kg" neg={v.ghanPendingKg < 0} />
          </div>
        </Card>
        )}</Block>
      )}

      {vis.has('parsada') && (
        <Block name="parsada" tick={tick} h={110}>{(v) => (
        <Card title="Parsada Packing" icon={<PackageCheck size={20} />}>
          <div className="stats">
            <Stat label="Parsada packed" value={v.packedQty} unit="parsada" />
            <Stat label="Parsada Box ready" value={v.readyBy?.parsada_box || 0} unit="boxes" />
            <Stat label="Parsada Trolley ready" value={v.readyBy?.parsada_trolley || 0} unit="trolleys" />
            <Stat label="Parsada Box at plots" value={v.atPlotsBy?.parsada_box || 0} unit="boxes" />
            <Stat label="Parsada Trolley at plots" value={v.atPlotsBy?.parsada_trolley || 0} unit="trolleys" />
            <Stat label="Boxes available" value={v.bulk?.parsadaBox?.count} unit="boxes" />
          </div>
        </Card>
        )}</Block>
      )}

      {vis.has('kadhav') && (
        <Block name="kadhav" tick={tick} h={150}>{(v) => (
        <Card title="Kadhav" icon={<Flame size={20} />}>
          <div className="stats">
            <Stat label="Dal filled" value={v.dalKg} unit="Kg" />
            <Stat label="Sabji filled" value={v.sabjiKg} unit="Kg" />
            <Stat label="Cooking now" value={v.cooking.length} unit="kadhavs" />
            <Stat label="Dal Rehri ready" value={v.readyBy?.dal_rehri || 0} unit="rehri" />
            <Stat label="Sabji Container ready" value={v.readyBy?.sabji_container || 0} unit="containers" />
          </div>
          <Batches list={[...v.cooking, ...v.readyToTransfer]} />
        </Card>
        )}</Block>
      )}

      {vis.has('boiler') && (
        <Block name="boiler" tick={tick} h={150}>{(v) => (
        <Card title="Boiler" icon={<CookingPot size={20} />}>
          <div className="stats">
            <Stat label="Rice filled" value={v.riceKg} unit="Kg" />
            <Stat label="Cooking now" value={v.cooking.length} unit="boilers" />
            <Stat label="Ready to send" value={v.readyContainers} unit="trolleys" />
            {v.trolleys?.total > 0 && <Stat label="Trolleys free" value={Math.max(v.trolleys.total - v.trolleys.inUse, 0)} unit="trolleys" />}
          </div>
          <Batches list={[...v.cooking, ...v.readyToTransfer]} />
        </Card>
        )}</Block>
      )}

      {vis.has('dispatch') && (
        <Block name="dispatch" tick={tick} h={320}>{(v) => (
        <>
          <OverBanner plots={v.plots} />
              <Card title="Dispatch" icon={<Truck size={20} />}>
          <div className="stats">
            {Object.entries(KIND).map(([k, l]) => <Stat key={k} label={`${l} ready`} value={v.ready[k] || 0} unit={k === 'dal_rehri' ? 'rehri' : 'nos'} />)}
            <Stat label="Sent to plots" value={v.dispatches} unit="dispatches" />
            {Object.entries(KIND).map(([k, l]) => <Stat key={k} label={`${l} returned`} value={v.returnedByKind?.[k] || 0} unit="nos" />)}
          </div>
          <h3 style={{ margin: '14px 0 6px' }}>Plots</h3>
          {!v.plots.length ? <Empty>No plots</Empty> : (
            <div className="tablewrap"><table className="t"><thead><tr><th>Plot</th><th className="n">Capacity</th>{Object.values(KIND).map((l) => <th className="n" key={l}>{l}</th>)}</tr></thead>
              <tbody>{v.plots.map((p) => (
                <tr key={p.id}><td><b>{p.plotNo}</b></td><td className="n">{num(p.capacity)}</td>{Object.keys(KIND).map((k) => <td className="n" key={k}>{p.items[k] || '-'}</td>)}</tr>
              ))}</tbody></table></div>
          )}
        </Card>

      <PlotCapacity d={v} />
      <PlotAnalysis d={v} />
      <PlotTracking d={v} />
        </>
        )}</Block>
      )}

      {vis.has('dept') && (
        <Block name="dept" tick={tick} h={110}>{(v) => (
        <Card title="Departments" icon={<Building2 size={20} />}>
          <Stat label="Sangat served" value={v.totalSangat} unit="sangat" />
          <div className="list" style={{ marginTop: 10 }}>{v.byDept.map((d) => <div className="item" key={d.name}><span className="grow">{d.name}</span><b>{num(d.count)}</b></div>)}</div>
        </Card>
        )}</Block>
      )}

      {vis.has('byMeal') && (
        <Block name="byMeal" tick={tick} h={160}>{(v) => (
        <Card title="Dispatches by meal" icon={<Truck size={20} />}>
          <div className="tablewrap"><table className="t"><thead><tr><th>Meal</th><th className="n">Dispatches</th>{Object.values(KIND).map((l) => <th className="n" key={l}>{l}</th>)}</tr></thead>
            <tbody>{MEALS.map((m) => { const t = v[m.value]; return <tr key={m.value}><td>{m.label}</td><td className="n">{num(t.dispatches)}</td>{Object.keys(KIND).map((k) => <td className="n" key={k}>{num(t.byKind[k] || 0)}</td>)}</tr>; })}</tbody></table></div>
        </Card>
        )}</Block>
      )}
    </Stagger>
  );
}

function Batches({ list }) {
  if (!list.length) return null;
  return (
    <div className="list" style={{ marginTop: 10 }}>
      {list.map((b) => (
        <div className="item" key={b.id}>
          <div className="grow"><b>{b.label} · {b.item === 'dal' ? 'Dal' : b.item === 'sabji' ? 'Sabji' : 'Rice'}</b><span className="muted">{num(b.qtyKg)} Kg{b.status === 'done' ? ` · ${num(b.remainingKg)} Kg left to fill` : ''}</span></div>
          <span className={`pill ${b.status === 'done' ? 'ok' : 'warn'}`}>{b.status === 'done' ? 'Cooked' : 'Cooking'}</span>
        </div>
      ))}
    </div>
  );
}

// Live view of what is at each plot right now, against the maximums set in Setup > Plots
function PlotTracking({ d }) {
  const kindSlices = Object.entries(KIND).map(([k, label]) => ({ label, value: d.plots.reduce((a, p) => a + (p.items[k] || 0), 0), color: KIND_COLOR[k] }));
  const atPlots = kindSlices.reduce((a, x) => a + x.value, 0);
  const ready = Object.values(d.ready || {}).reduce((a, n) => a + n, 0);
  return (
    <Card title="Live plot tracking" icon={<MapPin size={20} />}>
      <div className="stack">
        <div className="stats">
          {Object.entries(KIND).map(([k, l]) => <Stat key={k} label={l} value={kindSlices.find((x) => x.label === l)?.value || 0} unit={`at plots · ${d.ready?.[k] || 0} ready`} />)}
          <Stat label="Sent so far" value={d.dispatches} unit="dispatches" />
          {Object.entries(KIND).map(([k, l]) => <Stat key={k} label={`${l} returned`} value={d.returnedByKind?.[k] || 0} unit="nos" />)}
        </div>
        {!d.plots.length ? <Empty>No plots yet. Add plots in Setup.</Empty> : (
          <>
            <div className="plotgrid">
              <Rise className="plotcard">
                <b>What is at the plots</b>
                <DonutBlock data={kindSlices} center={atPlots} sub="containers" title="Containers at plots by type" />
              </Rise>
              <Rise className="plotcard">
                <b>Share by plot</b>
                <DonutBlock data={plotSlices(d.plots)} center={atPlots} sub="containers" title="Containers by plot" />
              </Rise>
            </div>
            <h3 style={{ margin: '4px 0 0' }}>Each plot</h3>
            <div className="plotgrid">
              {d.plots.map((p) => {
                const over = plotCheck(p).level === 'over';
                const slices = Object.entries(KIND).map(([k, label]) => ({ label, value: p.items[k] || 0, color: KIND_COLOR[k] })).filter((x) => x.value > 0);
                return (
                  <motion.div className={`plotcard ${over ? 'is-over' : ''}`} key={p.id} layout initial={{ opacity: 0, scale: 0.95 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: '0px 0px -30px 0px' }} transition={{ duration: 0.4, ease: 'easeOut' }} whileHover={{ y: -3 }}>
                    <div className="row between"><b>Plot {p.plotNo} <span className={`lvl ${plotCheck(p).level}`}>{LEVEL_TEXT[plotCheck(p).level]}</span></b><span className="pill">{kindText(p.items, 'Nothing here')} · {num(p.capacity)} sangat</span></div>
                    <Meter label="Parsada boxes" unit=" boxes" value={p.parsadaBoxesHere ?? 0} max={p.maxParsadaBoxes ?? p.maxParsada} color={KIND_COLOR.parsada_box} />
                    <Meter label="Dal Rehri" unit=" rehri" value={p.dalRehri} max={p.maxDalRehriCalc ?? p.maxDalRehri} color={KIND_COLOR.dal_rehri} />
                    {slices.length ? <DonutBlock data={slices} center={p.total} sub="containers" size={120} title={`Plot ${p.plotNo} containers by type`} /> : <div className="muted center">Nothing at this plot yet</div>}
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

// One line at the very top: red when any plot is over a maximum
function OverBanner({ plots }) {
  const bad = plots.map((p) => ({ p, c: plotCheck(p) })).filter((x) => x.c.level === 'over');
  if (!bad.length) return null;
  return (
    <div className="banner bad"><AlertTriangle /><div><b>{bad.length} {bad.length === 1 ? 'plot is' : 'plots are'} over the maximum</b>
      <div>{bad.map(({ p, c }) => `Plot ${p.plotNo}: ${c.over.map((o) => `${o.label} +${num(o.by)} ${o.unit}`).join(', ')}`).join(' · ')}</div></div></div>
  );
}

// Max parsada boxes and max dal rehri each plot can take
function PlotCapacity({ d }) {
  if (!d.plots.length) return null;
  const boxCap = d.plots[0].boxCapacity;
  const boxTotal = d.boxTotal || 0;
  const needBoxes = d.plots.reduce((a, p) => a + (p.maxParsadaBoxes || 0), 0);
  const inPlots = d.plots.reduce((a, p) => a + (p.parsadaBoxesHere || 0), 0);
  return (
    <Card title="What each plot can take" icon={<MapPin size={20} />}>
      <div className="stack">
        <div className="stats">
          <Stat label="Parsada boxes you have" value={boxTotal} unit={`boxes × ${num(boxCap)}`} />
          <Stat label="All plots can take" value={needBoxes} unit="boxes" neg={boxTotal > 0 && needBoxes > boxTotal} />
          <Stat label="At plots now" value={inPlots} unit="boxes" />
          <Stat label="Boxes left" value={Math.max(boxTotal - inPlots, 0)} unit="boxes" />
        </div>
        {boxTotal > 0 && needBoxes > boxTotal && <div className="banner warn"><AlertTriangle /><div>Plot maximums add up to {num(needBoxes)} boxes but you only have {num(boxTotal)}.</div></div>}
        <PlotMaxChart plots={d.plots} />
        <div className="muted small">Parsada boxes = plot's max parsada ÷ {num(boxCap)} parsada per box (box count and size come from Setup). Dal rehri = the max set in Setup, or sangat capacity ÷ 3,000 (one full rehri serves 3,000 sangat) when none is set.</div>
        <div className="tablewrap"><table className="t">
          <thead><tr><th>Plot</th><th className="n">Sangat</th><th className="n">Max parsada</th><th className="n">Max boxes</th><th className="n">Max dal rehri</th></tr></thead>
          <tbody>{d.plots.map((p) => (
            <tr key={p.id}><td><b>{p.plotNo}</b></td><td className="n">{num(p.capacity)}</td>
              <td className="n">{p.maxParsada ? num(p.maxParsada) : '-'}</td><td className="n"><b>{p.maxParsadaBoxes ? num(p.maxParsadaBoxes) : '-'}</b></td>
              <td className="n"><b>{p.maxDalRehriCalc ?? '-'}</b>{p.dalRehriFromSangat ? <span className="muted small"> (from sangat)</span> : null}</td></tr>
          ))}</tbody></table></div>
      </div>
    </Card>
  );
}

// Full picture of every plot against its limits: what is extra, what is nearly full, what has no limit
function PlotAnalysis({ d }) {
  if (!d.plots.length) return null;
  const rows = d.plots.map((p) => ({ p, c: plotCheck(p) }));
  const count = (l) => rows.filter((r) => r.c.level === l).length;
  const over = rows.filter((r) => r.c.level === 'over');
  const near = rows.filter((r) => r.c.level === 'near');
  const withParsada = d.plots.filter((p) => p.parsadaQty > 0 || p.maxParsadaBoxes);
  const withDal = d.plots.filter((p) => p.dalRehri > 0 || p.maxDalRehriCalc);
  return (
    <Card title="Plot limits & analysis" icon={<ShieldCheck size={20} />}>
      <div className="stack">
        <div className="stats">
          <Stat label="Over the limit" value={count('over')} unit="plots" neg={count('over') > 0} />
          <Stat label="Almost full (90%+)" value={count('near')} unit="plots" />
          <Stat label="Within limits" value={count('ok')} unit="plots" />
          <Stat label="No limit set" value={count('none')} unit="plots" />
        </div>
        {over.length || near.length ? (
          <div className="alertlist">
            {over.map(({ p, c }) => (
              <div className="alertitem" key={p.id}><AlertTriangle size={20} /><div><b>Plot {p.plotNo} is over the limit</b>
                {c.over.map((o) => <div key={o.key}>{o.label}: <b>{num(o.value)} {o.unit}</b> against a maximum of {num(o.max)} — <b>{num(o.by)} extra</b></div>)}</div></div>
            ))}
            {near.map(({ p, c }) => (
              <div className="banner warn" key={p.id}><AlertTriangle /><div><b>Plot {p.plotNo} is almost full</b>{c.near.map((o) => <div key={o.key}>{o.label}: {num(o.value)} of {num(o.max)} {o.unit} ({Math.round((o.value / o.max) * 100)}%)</div>)}</div></div>
            ))}
          </div>
        ) : <div className="banner ok"><ShieldCheck /><div>Every plot is within its limits.</div></div>}

        {withParsada.length > 0 && <div><h3 style={{ margin: '0 0 6px' }}>Parsada boxes at each plot</h3><Columns data={withParsada.map((p) => ({ label: `Plot ${p.plotNo}`, value: p.parsadaBoxesHere || 0, max: p.maxParsadaBoxes || 0, color: KIND_COLOR.parsada_box }))} /></div>}
        {withDal.length > 0 && <div><h3 style={{ margin: '0 0 6px' }}>Dal Rehri at each plot (rehri)</h3><Columns data={withDal.map((p) => ({ label: `Plot ${p.plotNo}`, value: p.dalRehri, max: p.maxDalRehriCalc || 0, color: KIND_COLOR.dal_rehri }))} /></div>}
        {d.plots.some((p) => p.total > 0) && (
          <div><h3 style={{ margin: '0 0 6px' }}>Containers at each plot, by type</h3>
            <StackedBars unit="" rows={d.plots.filter((p) => p.total > 0).map((p) => ({ label: `Plot ${p.plotNo}`, parts: Object.entries(KIND).map(([k, l]) => ({ label: l, value: p.items[k] || 0, color: KIND_COLOR[k] })) }))} /></div>
        )}

        <div className="tablewrap"><table className="t">
          <thead><tr><th>Plot</th><th className="n">Sangat</th><th className="n">Parsada boxes (actual)</th><th className="n">Max boxes</th><th className="n">Difference</th><th className="n">Dal rehri (actual)</th><th className="n">Max rehri</th><th className="n">Difference</th><th className="n">Dal Kg</th><th>Status</th></tr></thead>
          <tbody>{rows.map(({ p, c }) => (
            <tr key={p.id} className={`row-${c.level}`}>
              <td><b>{p.plotNo}</b></td><td className="n">{num(p.capacity)}</td>
              <td className="n"><b>{num(p.parsadaBoxesHere ?? 0)}</b></td><td className="n">{p.maxParsadaBoxes ? num(p.maxParsadaBoxes) : '-'}</td>
              <Diff max={p.maxParsadaBoxes} value={p.parsadaBoxesHere ?? 0} />
              <td className="n"><b>{num(p.dalRehri)}</b></td><td className="n">{p.maxDalRehriCalc ? num(p.maxDalRehriCalc) : '-'}</td>
              <Diff max={p.maxDalRehriCalc} value={p.dalRehri} />
              <td className="n">{num(p.dalKg)}</td>
              <td><span className={`lvl ${c.level}`}>{LEVEL_TEXT[c.level]}</span>{c.over.map((o) => <div key={o.key} className="muted small">+{num(o.by)} {o.unit}</div>)}</td>
            </tr>
          ))}</tbody></table></div>
      </div>
    </Card>
  );
}

// max minus actual: "left" while there is room, "extra" (red) once over
function Diff({ max, value }) {
  if (!(max > 0)) return <td className="n">-</td>;
  const d = Math.round((max - value) * 100) / 100;
  return <td className={`n ${d < 0 ? 'diff-over' : ''}`}>{d < 0 ? `${num(-d)} extra` : `${num(d)} left`}</td>;
}

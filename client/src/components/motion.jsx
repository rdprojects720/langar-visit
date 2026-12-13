import React, { useEffect, useRef } from 'react';
import { animate, motion, useReducedMotion, useInView } from 'framer-motion';

const fmt = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });

// Number that counts up to its value (and re-counts smoothly when the value changes, e.g. on live refresh)
export function CountUp({ value, duration = 0.8 }) {
  const ref = useRef(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reduce) { el.textContent = fmt(value); from.current = value; return undefined; }
    const c = animate(from.current, value, { duration, ease: 'easeOut', onUpdate: (v) => { el.textContent = fmt(Math.round(v * 100) / 100); } });
    from.current = value;
    return () => c.stop();
  }, [value, duration, reduce]);
  return <span ref={ref}>{fmt(0)}</span>;
}

// Container that reveals its children one after another
const list = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };
const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } } };
export function Stagger({ children, className, style }) {
  const reduce = useReducedMotion();
  return <motion.div className={className} style={style} variants={list} initial={reduce ? 'show' : 'hidden'} animate="show">{children}</motion.div>;
}
export function Rise({ children, className, style, layout }) {
  return <motion.div className={className} style={style} variants={item} layout={layout}>{children}</motion.div>;
}

// Fades/slides in when scrolled into view (long dashboards)
export function Reveal({ children, className, delay = 0 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -40px 0px' });
  const reduce = useReducedMotion();
  return (
    <motion.div ref={ref} className={className} initial={reduce ? false : { opacity: 0, y: 24 }} animate={inView || reduce ? { opacity: 1, y: 0 } : undefined} transition={{ duration: 0.45, ease: 'easeOut', delay }}>
      {children}
    </motion.div>
  );
}

// Soft pulsing dot used for the "Live" indicator
export function LiveDot() {
  const reduce = useReducedMotion();
  return (
    <span className="livedot" aria-hidden="true">
      {!reduce && <motion.i animate={{ scale: [1, 2.4], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} />}
      <b />
    </span>
  );
}

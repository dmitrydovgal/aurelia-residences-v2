import React, { useEffect, useRef, useState } from 'react';
import { BRAND } from '../data.js';

/** logo and a counter while the tower is being built; the counter creeps on between the steps, so it never seems to stand still */
export default function Preloader({ progress, done, onGone }) {
  const [pct, setPct] = useState(0), [out, setOut] = useState(false), [gone, setGone] = useState(false), bar = useRef(null), goal = useRef(0), ready = useRef(false); goal.current = progress; ready.current = done;
  useEffect(() => {
    let raf = 0, shown = 0, last = performance.now(), end = false; const t0 = last;
    const tick = (now) => {
      raf = requestAnimationFrame(tick); const dt = Math.min(0.25, (now - last) / 1000); last = now; const cap = Math.min(1, (now - t0) / 1800), g = Math.min(cap, ready.current ? 1 : Math.min(0.985, goal.current + 0.06));
      shown += Math.max(0, g - shown) * (1 - Math.exp(-dt * (ready.current ? 9 : 1.6))); if (ready.current && g - shown < 0.004) shown = g; const v = Math.round(shown * 100); setPct((p) => (p === v ? p : v)); bar.current?.style.setProperty('--p', shown.toFixed(4));
      if (!end && ready.current && shown >= 1) { end = true; cancelAnimationFrame(raf); onGone(); setTimeout(() => setOut(true), 260); setTimeout(() => setGone(true), 1400); }
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (gone) return null;
  return (
    <div className={`preloader${out ? ' is-out' : ''}`} role="status" aria-label={`Loading ${pct}%`}>
      <div className="preloader__inner">
        <div className="preloader__logo"><b>{BRAND.name}</b><span>{BRAND.sub}</span></div>
        <div className="preloader__bar" ref={bar}><i /></div>
        <div className="preloader__pct" aria-hidden="true">{String(pct).padStart(3, '0')}<small>%</small></div>
      </div>
    </div>
  );
}

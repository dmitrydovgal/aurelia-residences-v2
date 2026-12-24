import React, { useEffect, useRef } from 'react';
import { NOTE, RESIDENCES, residence } from '../data.js';
import { floorY } from '../world/plan.js';
import { TYPES } from '../apartment/homes.js';

const TOP = [...RESIDENCES].reverse(), GROUPS = Object.values(TYPES).map((t) => { const f = RESIDENCES.filter((q) => q.home === t).map((q) => q.floor); return { ...t, lo: f[0], hi: f[f.length - 1] }; });

/** the tower as a lift panel: numbers stand next to their floors, a card explains the one under the pointer */
export default function Residences({ exp, state, on }) {
  const root = useRef(null), card = useRef(null), list = useRef([]), marks = useRef([]), k = state.hover, r = k === null ? null : residence(k), last = useRef(null); if (r) last.current = r; const s = last.current;
  useEffect(() => { exp.holdHover = (x, y, p, onTower) => {
    const b = card.current?.firstElementChild?.getBoundingClientRect(); if (!b) return false; if (!onTower && x > b.left - 90 && x < b.right + 20 && y > b.top - 40 && y < b.bottom + 40) return true;
    const dx = x - p.x, w = b.left - p.x; if (dx <= 0 || w <= 0) return false; const at = p.y + (y - p.y) / dx * w; return at > b.top - 30 && at < b.bottom + 30; // the pointer is heading for the card
  }; return () => { exp.holdHover = null; }; }, [exp]);
  useEffect(() => exp.onFrame((e) => {
    const el = root.current; if (!el || !el.classList.contains('is-on')) return; const w = e.engine.css[0], a = {}, small = w < 821;
    TOP.forEach((q, i) => { const b = list.current[i]; if (!b) return; e.project(-13.9, floorY(q.floor) + 1.25, 5, a); b.style.transform = `translate3d(${Math.max(small ? 62 : 0, a.x).toFixed(1)}px, ${a.y.toFixed(1)}px, 0)`; });
    GROUPS.forEach((q, i) => { const b = marks.current[i]; if (!b) return; e.project(-13.9, floorY(q.hi) + 1.25, 5, a); const top = a.y, x = a.x; e.project(-13.9, floorY(q.lo) + 1.25, 5, a); b.style.transform = `translate3d(${Math.min(x, a.x).toFixed(1)}px, ${top.toFixed(1)}px, 0)`; b.style.height = `${(a.y - top).toFixed(1)}px`; });
    // the whole card stays on the screen, its line still points at the floor
    const h = e.state.hover; if (h !== null && card.current && !small) { e.project(13.6, floorY(h) + 1.25, 5, a); const box = card.current.firstElementChild, y = Math.min(e.engine.css[1] - 24 - (box ? box.offsetTop + box.offsetHeight : 300), Math.max(120, a.y)); card.current.style.transform = `translate3d(${a.x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`; card.current.style.setProperty('--dy', `${(a.y - y).toFixed(1)}px`); } else if (small && card.current) card.current.style.transform = '';
  }), [exp]);
  return (
    <div ref={root} className={`floors${on ? ' is-on' : ''}${k !== null ? ' has-floor' : ''}`} aria-hidden={!on} inert={!on || undefined}>
      <div className="floors__types" aria-hidden="true">{GROUPS.map((q, i) => <p key={q.id} ref={(n) => { marks.current[i] = n; }} className={r?.home.id === q.id ? 'is-hot' : ''}><span>{q.name}</span></p>)}</div>
      <div className="floors__ruler" role="group" aria-label="Floors">
        {TOP.map((q, i) => <button key={q.floor} data-ui ref={(n) => { list.current[i] = n; }} style={{ '--i': i }} className={`floors__n${k === q.floor ? ' is-hot' : ''}`} onPointerEnter={(e) => e.pointerType !== 'touch' && exp.hover(q.floor)} onFocus={() => exp.hover(q.floor)} onClick={() => exp.enter(q.floor)} aria-label={`Floor ${q.floor}, ${q.home.name}, ${q.area} square metres, enter`}><span>{q.floor}</span><i /></button>)}
      </div>
      <div ref={card} className={`fcard${r ? ' is-on' : ''}`} aria-live="polite">
        {s && <div data-ui className="fcard__in">
          <p className="fcard__top"><span className="label">{s.home.name}</span><b>{s.floor}</b></p>
          <p className="fcard__line">{s.home.line}</p>
          <dl><div><dt>Residence</dt><dd>{s.area} m²</dd></div><div><dt>Terrace</dt><dd>{s.terrace} m²</dd></div><div><dt>{s.home.id === 'penthouse' ? 'Pool' : 'Rooms'}</dt><dd>{s.home.id === 'penthouse' ? '11.4 × 2.5 m' : 5}</dd></div><div><dt>Above the river</dt><dd>{s.height} m</dd></div></dl>
          <button className="fcard__go" onClick={() => exp.enter(s.floor)}>Step inside<i aria-hidden="true" /></button>
        </div>}
      </div>
      <p className="floors__note">{NOTE}</p>
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { residence } from '../data.js';
import { HOMES } from '../world/plan.js';
import { homeOf } from '../apartment/homes.js';
import { HOURS } from '../experience/meta.js';

const path = (P) => `M${P.map((q) => `${(-q[0]).toFixed(2)} ${(-q[1]).toFixed(2)}`).join('L')}Z`;
function Plan({ exp, state }) {
  const me = useRef(null), k = state.floor, { plan, rooms } = homeOf(k), { map } = plan;
  const shape = useMemo(() => { return { edge: path(exp.nav.edge.filter((q) => q[1] > map.clip)), flat: path(map.flat), things: exp.nav.blocks.filter((b) => b.p.length === 4 && (b.x1 - b.x0) * (b.z1 - b.z0) < 7 && b.x1 - b.x0 > 0.25).map((b) => path(b.p)).join('') }; }, [exp, k, map]);
  useEffect(() => exp.onFrame((e) => { const w = e.walker; if (me.current) me.current.setAttribute('transform', `translate(${(-w.p.x).toFixed(3)} ${(-w.p.z).toFixed(3)}) rotate(${(-w.yaw * 180 / Math.PI).toFixed(1)})`); }), [exp]);
  const wall = (x0, z0, x1, z1) => <rect x={-x1} y={-z1} width={x1 - x0} height={z1 - z0} />;
  return (
    <svg className="plan" viewBox={map.view.join(' ')} role="group" aria-label="Floor plan">
      <path className="plan__terrace" d={shape.edge} onClick={() => exp.goRoom('terrace')} />
      <path className="plan__flat" d={shape.flat} />
      {map.water?.map(([x0, z0, x1, z1]) => <rect key="pool" className="plan__water" x={-x1} y={-z1} width={x1 - x0} height={z1 - z0} rx={0.2} />)}
      {Object.entries(map.areas).map(([id, [x0, x1, z0, z1]]) => <rect key={id} className={`plan__room${state.room === id ? ' is-here' : ''}`} x={-x1} y={-z1} width={x1 - x0} height={z1 - z0} rx={map.round.includes(id) ? 1.6 : 0} onClick={() => exp.goRoom(id)} />)}
      <path className="plan__things" d={shape.things} />
      <g className="plan__walls">{map.walls.map((w) => <React.Fragment key={w.join()}>{wall(...w)}</React.Fragment>)}{map.back && <path d={map.back} />}</g>
      {Object.keys(rooms).map((id) => <text key={id} x={-map.label[id][0]} y={-map.label[id][1]} className={state.room === id ? 'is-here' : ''}>{id === 'bath' ? 'Bath' : id === 'terrace' ? 'Terrace' : id === 'bedroom' ? 'Bedroom' : rooms[id].name.split(' ')[0]}</text>)}
      <g ref={me} className="plan__me"><path d="M0 0L-2.1 -3.4A4 4 0 0 1 2.1 -3.4Z" /><circle r="0.42" /></g>
    </svg>
  );
}

/** what one sees while walking: where one is, where one can go, which hour it is */
export default function Walk({ exp, state }) {
  const walk = state.mode === 'walk', r = residence(state.floor), home = homeOf(state.floor), { rooms } = home, room = rooms[state.room] || rooms.living, [hint, setHint] = useState(true), [plan, setPlan] = useState(true), touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  useEffect(() => { if (!walk) return undefined; const off = () => setHint(false), t = setTimeout(off, 9000), p = { ...exp.walker.p }, yaw = exp.walker.yaw, un = exp.onFrame((e) => { if (Math.hypot(e.walker.p.x - p.x, e.walker.p.z - p.z) > 0.8 || Math.abs(e.walker.yaw - yaw) > 0.6) off(); }); return () => { clearTimeout(t); un(); }; }, [walk, exp]);
  const at = HOMES.indexOf(state.floor), step = (d) => { const f = HOMES[at + d]; if (f !== undefined) exp.changeFloor(f); };
  return (
    <div className={`walk${walk ? ' is-on' : ''}${state.mode === 'flight' && state.room ? ' is-flying' : ''}`}>
      {!walk && state.room && <div className="walk__fly"><span className="label">{home.name}</span><b>{state.floor}</b><span className="walk__skip">Click to arrive sooner</span></div>}
      <div className="walk__shade" />
      <div data-ui className="walk__side">
        <div className="stepper" role="group" aria-label="Floor"><button onClick={() => step(1)} disabled={at >= HOMES.length - 1} aria-label="One floor up"><i className="chev chev--up" /></button><b>{state.floor}</b><button onClick={() => step(-1)} disabled={at <= 0} aria-label="One floor down"><i className="chev" /></button></div>
        <div className="hours" role="radiogroup" aria-label="Time of day">{HOURS.map((h, i) => <button key={h.id} role="radio" aria-checked={state.hour === i} className={state.hour === i ? 'is-on' : ''} onClick={() => exp.setHour(i)}><i className={`hours__i hours__i--${h.id}`} aria-hidden="true" /><span>{h.name}</span></button>)}</div>
      </div>
      <nav data-ui className="rooms" aria-label="Rooms">{Object.keys(rooms).map((id) => <button key={id} className={`${(state.aim || state.room) === id ? 'is-on' : ''}${state.visited.includes(id) ? ' is-seen' : ''}`} onClick={() => exp.goRoom(id)} aria-current={state.room === id || undefined}>{rooms[id].name}</button>)}</nav>
      <div className="walk__left">
        <div className="walk__title" key={state.room} aria-live="polite"><h2>{room.name}</h2><p>{home.name}, floor {state.floor}<i />{state.room === 'terrace' ? r?.terrace : room.area.toFixed(0)} m²</p></div>
        <div data-ui className={`walk__plan${plan ? ' is-open' : ''}`}>{plan && <Plan exp={exp} state={state} />}<button className="walk__planbtn" onClick={() => setPlan(!plan)} aria-expanded={plan}>{plan ? 'Hide plan' : 'Show plan'}</button></div>
      </div>
      <p className={`walk__hint${hint && walk ? ' is-on' : ''}`}>{touch ? 'Drag to look around. Tap the floor to walk there.' : 'Drag to look around. Click the floor to walk there, or use W A S D.'}</p>
    </div>
  );
}

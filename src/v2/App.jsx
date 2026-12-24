import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { prefersReducedMotion } from '../util.js';
import { BLOCKS, HOLD } from './experience/meta.js';
import Preloader from './ui/Preloader.jsx';
import Header from './ui/Header.jsx';
import Menu from './ui/Menu.jsx';
import Story from './ui/Story.jsx';
import Residences from './ui/Residences.jsx';
import Walk from './ui/Walk.jsx';
import Fallback from './ui/Fallback.jsx';
import { assembleFlats } from './apartment/build.js';

const EMPTY = { mode: 'load', block: 0, picking: false, hover: null, floor: null, room: null, hour: 1, visited: [], gliding: false };
const none = () => () => {};

/** scroll offset ↔ position in the story (blocks are the sections of the track) */
const sections = () => [...document.querySelectorAll('.track__sec')];
const toU = (y) => { const s = sections(); for (let i = 0; i < s.length; i++) if (y < s[i].offsetTop + s[i].offsetHeight || i === s.length - 1) return i + Math.min(1, Math.max(0, (y - s[i].offsetTop) / s[i].offsetHeight)); return 0; };
const toY = (u) => { const s = sections(), i = Math.min(s.length - 1, Math.floor(u)); return s[i].offsetTop + (u - i) * s[i].offsetHeight; };
const smooth = (t) => t * t * t * (t * (6 * t - 15) + 10);

export default function App() {
  const canvas = useRef(null), [exp, setExp] = useState(null), [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [menu, setMenu] = useState(false);
  const state = useSyncExternalStore(exp?.subscribe ?? none, exp?.snapshot ?? (() => EMPTY)), travel = useRef(null), drift = useRef(null);

  // the world is built once, behind the preloader
  useEffect(() => {
    let dead = false; const el = canvas.current; if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; window.scrollTo(0, 0);
    (async () => { try { const flat = window.WebGL2RenderingContext ? assembleFlats() : null, { boot } = await import('./boot.js'); setProgress(0.06); const e = await boot(el, { flat, reduced: prefersReducedMotion(), onStep: (p) => setProgress(0.06 + p * 0.94) }); if (dead) return; setExp(e); setProgress(1); } catch (err) { console.error(err); if (!dead) setFailed(true); } })();
    return () => { dead = true; };
  }, []);

  // scroll, size, pointer and keys go to the director
  useEffect(() => {
    if (!exp || !ready) return undefined; const { engine } = exp; engine.start();
    const stopDrift = () => { if (!drift.current) return; const u = drift.current.u; drift.current = null; window.scrollTo(0, toY(u)); }, cancel = () => { stopDrift(); if (travel.current) { cancelAnimationFrame(travel.current); travel.current = null; } };
    const onScroll = () => { if (!drift.current && exp.state.mode === 'story') exp.scroll(toU(window.scrollY)); }, onSize = () => { engine.resize(innerWidth, innerHeight); onScroll(); };
    const down = (e) => { cancel(); exp.pointerDown(e); }, move = (e) => exp.pointerMove(e), up = (e) => exp.pointerUp(e), click = (e) => exp.click(e), kd = (e) => { if (/Arrow|Page|Space|Home|End/.test(e.code)) cancel(); exp.key(e, true); }, ku = (e) => exp.key(e, false), blur = () => exp.blur();
    const L = [['scroll', onScroll, { passive: true }], ['resize', onSize], ['wheel', cancel, { passive: true }], ['touchstart', cancel, { passive: true }], ['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', blur], ['click', click], ['keydown', kd], ['keyup', ku], ['blur', blur]]; L.forEach((l) => window.addEventListener(...l)); onSize();
    if (window.scrollY < 4 && !prefersReducedMotion()) { // the opening shot moves on its own until the visitor takes over
      drift.current = { u: 0, t: 0 }; let last = performance.now(); const tick = (now) => { const d = drift.current; if (!d) return; d.t += Math.min(0.05, (now - last) / 1000); last = now; const k = Math.min(1, d.t / 22); d.u = 0.27 * (k < 0.12 ? k * k / 0.24 : (k - 0.06)) / 0.94; exp.scroll(d.u); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    }
    return () => { drift.current = null; L.forEach((l) => window.removeEventListener(l[0], l[1], l[2])); engine.stop(); };
  }, [exp, ready]);

  // the page scrolls only while the story plays; locking must never move it
  const locked = !ready || menu || (state.mode !== 'story' && state.mode !== 'load');
  useEffect(() => { const root = document.documentElement, y = window.scrollY; root.classList.toggle('is-locked', locked); if (window.scrollY !== y) window.scrollTo(0, y); }, [locked]);
  useEffect(() => { if (exp && state.mode === 'flight' && state.floor !== null) { const y = toY(HOLD); if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); } }, [exp, state.mode, state.floor]);
  useEffect(() => { document.body.style.cursor = state.mode === 'story' && state.hover !== null ? 'pointer' : state.mode === 'walk' ? 'grab' : ''; }, [state.mode, state.hover]);

  /** ride along the story to a place in it */
  const go = useCallback((u) => {
    setMenu(false); if (!exp) return; if (exp.state.mode === 'walk') exp.leave(); if (travel.current) cancelAnimationFrame(travel.current); const a = drift.current ? drift.current.u : toU(window.scrollY); drift.current = null; const T = prefersReducedMotion() ? 1 : Math.min(4200, 1500 + Math.abs(u - a) * 900), t0 = performance.now();
    const step = (now) => { const t = Math.min(1, (now - t0) / T); if (exp.state.mode === 'story') { const v = a + (u - a) * smooth(t); window.scrollTo(0, toY(v)); exp.scroll(v); } travel.current = t < 1 ? requestAnimationFrame(step) : null; }; travel.current = requestAnimationFrame(step);
  }, [exp]);

  if (failed) return <Fallback />;
  return (
    <>
      <canvas ref={canvas} className="stage" aria-label="Real-time view of the tower" role="img" />
      <main className="track" aria-hidden="true">{BLOCKS.map((b) => <section key={b.id} className="track__sec" style={{ '--h': b.vh }} />)}<div className="track__end" /></main>
      {exp && <Story exp={exp} state={state} on={ready} onGo={go} />}
      {exp && <Residences exp={exp} state={state} on={ready && state.mode === 'story' && state.picking} />}
      {exp && (state.mode === 'walk' || state.mode === 'flight') && <Walk exp={exp} state={state} />}
      <Header mode={state.mode} picking={state.picking} menuOpen={menu} onMenu={() => setMenu(true)} onHome={() => go(0)} onResidences={() => go(HOLD)} onLeave={() => exp?.leave()} />
      <Menu open={menu} block={state.block} onClose={() => setMenu(false)} onGo={go} />
      <Preloader progress={progress} done={!!exp} onGone={() => setReady(true)} />
    </>
  );
}

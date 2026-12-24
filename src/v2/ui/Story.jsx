import React, { useEffect, useRef } from 'react';
import { BRAND, CHAPTERS, CONTACT } from '../data.js';
import { HOLD, NOTES, WINDOWS, presence } from '../experience/meta.js';

const STOPS = [0, 1.62, 2.62, HOLD, 5];

/** chapter texts, notes pinned to the building, the scroll cue and the progress line. Everything that follows the scroll is written straight to the DOM */
export default function Story({ exp, state, on, onGo }) {
  const root = useRef(null);
  useEffect(() => {
    const el = root.current, texts = [...el.querySelectorAll('[data-chapter]')].map((n) => ({ n, w: WINDOWS[n.dataset.chapter], v: -1 })), notes = [...el.querySelectorAll('[data-note]')].map((n) => ({ n, d: NOTES.find((q) => q.id === n.dataset.note), v: -1 })), line = el.querySelector('.progress__line i'), cue = el.querySelector('.cue'), p = {};
    return exp.onFrame((e) => {
      const show = e.state.mode === 'story' ? 1 : 0, u = e.u;
      for (const t of texts) { const v = presence(t.w, u) * show; if (Math.abs(v - t.v) < 0.002 && (v === 0 || v === 1) && t.v === v) continue; t.v = v; t.n.style.setProperty('--v', v.toFixed(3)); t.n.style.visibility = v > 0.004 ? 'visible' : 'hidden'; t.n.inert = v < 0.5; }
      for (const t of notes) { const v = presence(t.d.show, u) * show; if (v === 0 && t.v === 0) continue; t.v = v; t.n.style.visibility = v > 0.004 ? 'visible' : 'hidden'; if (v > 0) { e.project(...t.d.at, p); t.n.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`; t.n.style.setProperty('--v', v.toFixed(3)); } }
      line.style.setProperty('--p', Math.min(1, u / 5).toFixed(4)); cue.classList.toggle('is-on', show && u < 0.36);
    });
  }, [exp]);
  const hidden = !on || state.mode !== 'story';
  return (
    <div ref={root} className={`story${on ? ' is-on' : ''}${hidden ? ' is-hidden' : ''}`}>
      <div className="story__shade" />
      {CHAPTERS.map((c) => (
        <section key={c.id} data-chapter={c.id} className={`chapter chapter--${c.align}`} aria-label={c.title}>
          <p className="chapter__eyebrow"><span>{c.index}</span><i /><span>{c.title}</span></p>
          {c.id === 'arrival' ? <h1>{c.headline}</h1> : <h2>{c.headline.split('\n').map((l, i) => <React.Fragment key={l}>{i > 0 && <> <br /></>}{l}</React.Fragment>)}</h2>}
          <p className="chapter__text">{c.text}</p>
          {c.final && <address data-ui className="chapter__contact"><span className="chapter__lead">{CONTACT.lead}</span><a href={`tel:${CONTACT.phone.replace(/[^+\d]/g, '')}`}>{CONTACT.phone}</a><a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a><span>{CONTACT.address}</span><button className="link-btn chapter__again" onClick={() => onGo(HOLD)}>Choose a floor</button></address>}
        </section>
      ))}
      {NOTES.map((n) => <aside key={n.id} data-note={n.id} className={`note note--${n.side}`}><i className="note__dot" /><i className="note__line" /><div className="note__card"><span className="label">{n.label}</span><b>{n.title}</b><p>{n.text}</p></div></aside>)}
      <div className="cue"><span className="label">Scroll to explore</span><i /></div>
      <nav data-ui className="progress" aria-label="Chapters"><div className="progress__line"><i /></div>
        {CHAPTERS.map((c, i) => <button key={c.id} style={{ '--at': STOPS[i] / 5 }} className={`progress__item${state.block === i ? ' is-current' : ''}`} onClick={() => onGo(STOPS[i])} aria-label={`${c.index} ${c.title}`}><span className="progress__t">{c.title}</span><span className="progress__n">{c.index}</span></button>)}
      </nav>
      <p className="sr-only">{BRAND.name} {BRAND.sub}</p>
    </div>
  );
}

import React, { useEffect, useRef } from 'react';
import { BRAND, CHAPTERS } from '../data.js';
import { HOLD } from '../experience/meta.js';

const PLACE = { arrival: 0, architecture: 1.62, skyline: 2.62, residences: HOLD, evening: 5 };

export default function Menu({ open, block, onClose, onGo }) {
  const close = useRef(null);
  useEffect(() => { if (!open) return undefined; const prev = document.activeElement; close.current?.focus(); const key = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key); prev?.focus?.(); }; }, [open, onClose]);
  return (
    <div data-ui className={`menu${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label="Navigation" aria-hidden={!open} inert={!open || undefined}>
      <div className="menu__bg" />
      <button className="menu__close" ref={close} onClick={onClose} aria-label="Close menu"><span>Close</span><i aria-hidden="true" /></button>
      <nav className="menu__nav"><ol>{CHAPTERS.map((c, i) => (
        <li key={c.id} style={{ '--i': i }}><button className={`menu__item${block === i ? ' is-current' : ''}`} onClick={() => onGo(PLACE[c.id])}><span className="menu__n">{c.index}</span><span className="menu__t">{c.title}</span></button></li>
      ))}</ol></nav>
      <p className="menu__foot label"><span>{BRAND.name} {BRAND.sub}</span><a href={import.meta.env.BASE_URL}>The film version</a></p>
    </div>
  );
}

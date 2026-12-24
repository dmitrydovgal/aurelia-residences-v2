import React from 'react';
import { BRAND } from '../data.js';

export default function Header({ mode, picking, menuOpen, onMenu, onHome, onResidences, onLeave }) {
  const walk = mode === 'walk';
  return (
    <header data-ui className={`header is-compact${menuOpen ? ' is-menu' : ''}${mode === 'load' ? ' is-idle' : ''}`}>
      <button className="brand" onClick={onHome} aria-label={`${BRAND.name} ${BRAND.sub}, to the start`}><b>{BRAND.name}</b><span>{BRAND.sub}</span></button>
      <div className="header__right">
        {walk
          ? <button className="link-btn header__cta" onClick={onLeave} aria-label="Back to the tower"><span className="header__arrow" aria-hidden="true" /><span>Back<span className="header__more"> to the tower</span></span></button>
          : <button className={`link-btn header__cta${mode === 'story' && !picking ? '' : ' is-off'}`} onClick={onResidences} tabIndex={mode === 'story' && !picking ? 0 : -1}>Choose a floor</button>}
        <button className="menu-btn" onClick={onMenu} aria-expanded={menuOpen} aria-haspopup="dialog" aria-label="Open menu"><span className="menu-btn__label">Menu</span><span className="menu-btn__icon" aria-hidden="true"><i /><i /></span></button>
      </div>
    </header>
  );
}

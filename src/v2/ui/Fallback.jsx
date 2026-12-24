import React from 'react';
import { BRAND, CONTACT } from '../data.js';

const B = import.meta.env.BASE_URL;
/** no WebGL 2, or the world could not be built: a still picture and the way to the film version */
export default function Fallback() {
  return (
    <div className="fallback" style={{ backgroundImage: `url(${B}posters/02.jpg)` }}>
      <div className="brand"><b>{BRAND.name}</b><span>{BRAND.sub}</span></div>
      <div className="fallback__text"><h1>THE TOWER NEEDS A LITTLE MORE LIGHT</h1><p>This page draws the building in real time and your browser or graphics driver does not allow it (WebGL 2). The film version shows the same residence.</p><a className="link-btn" href={B}>Watch the film version</a></div>
      <p className="label">{CONTACT.phone}</p>
    </div>
  );
}

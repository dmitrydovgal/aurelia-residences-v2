/* Starts the workers that assemble the three residences, one each, and one that paints the pictures. No three.js in here, so that it can run before anything else is loaded. */
const run = (name, onData) => new Promise((ok, no) => { const w = new Worker(new URL('./build.worker.js', import.meta.url), { type: 'module', name }); w.onmessage = (e) => { if (onData(e.data)) { w.terminate(); ok(); } }; w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'worker failed')); }; });

/** resolves to { classic, signature, penthouse: { hash, blocks, size, parts }, pictures }, or to null when workers are not available */
export async function assembleFlats() {
  const out = { pictures: [] };
  try { await Promise.all([...['classic', 'signature', 'penthouse'].map((id) => run(id, (d) => { out[id] = d; return true; })), run('pictures', (d) => { out.pictures[d.i] = d.b; return out.pictures.filter(Boolean).length === d.n; })]); return out; } catch (e) { console.warn('the flats are assembled on the main thread', e); return null; }
}

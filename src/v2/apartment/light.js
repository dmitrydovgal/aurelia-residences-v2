/* Baked light of each residence: two lightmaps (day, lamps) and packed vertex light. Written by src/v2/bake, read here. */
const FILES = (base) => ({ meta: `${base}.json`, bin: `${base}.bin`, a: `${base}-day.webp`, b: `${base}-lamps.webp` });
export const base = () => `${import.meta.env.BASE_URL}v2-data/`;

const image = async (url) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

/** channels are stored one after another as differences: smooth light compresses to a fraction of its size */
export function pack(rgbaA, rgbaB) { const n = rgbaA.length / 4, out = new Uint8Array(n * 6); let o = 0; for (const s of [rgbaA, rgbaB]) for (let c = 0; c < 3; c++) { let p = 0; for (let i = 0; i < n; i++) { const v = s[i * 4 + c]; out[o++] = (v - p) & 255; p = v; } } return out; }
export function unpack(d) { const n = d.length / 6, A = new Uint8Array(n * 4), B = new Uint8Array(n * 4); let o = 0; for (const s of [A, B]) for (let c = 0; c < 3; c++) { let p = 0; for (let i = 0; i < n; i++) { p = (p + d[o++]) & 255; s[i * 4 + c] = p; } } return [A, B]; }

/** id: classic, signature or penthouse */
export async function loadLight(id) {
  const f = FILES(base() + id);
  try {
    const res = await fetch(f.meta); if (!res.ok || !/json/.test(res.headers.get('content-type') || '')) return null;
    const meta = await res.json(), v = `?v=${meta.stamp}`, [mapA, mapB, bin] = await Promise.all([image(f.a + v), image(f.b + v), fetch(f.bin + v).then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);
    const [vertexA, vertexB] = unpack(new Uint8Array(bin)); return { ...meta, mapA, mapB, vertexA, vertexB };
  } catch (e) { console.warn(`light of the ${id} residence could not be loaded`, e); return null; }
}

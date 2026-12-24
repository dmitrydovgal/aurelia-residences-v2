import { buildSignature } from './rooms.js';
import { buildClassic } from './classic.js';
import { buildPenthouse } from './penthouse.js';
import { paint, ART } from './pictures.js';

/* Models a residence (the name of the worker says which) or paints the pictures away from the main thread. Every mesh goes over as bare arrays, without copying. */
if (self.name === 'pictures') for (const i of ART) createImageBitmap(paint(i), { imageOrientation: 'flipY' }).then((b) => postMessage({ i, b, n: ART.length }, [b]));
else {
  const { parts, hash, blocks, size } = { classic: buildClassic, signature: buildSignature, penthouse: buildPenthouse }[self.name](), move = [], give = (a) => { move.push(a.buffer); return a; };
  postMessage({ hash, blocks, size, parts: parts.map(({ geo, ...p }) => ({ ...p, index: give(geo.index.array), ball: [...geo.boundingSphere.center, geo.boundingSphere.radius], box: [...geo.boundingBox.min, ...geo.boundingBox.max], attributes: Object.entries(geo.attributes).map(([n, a]) => [n, give(a.array), a.itemSize, a.normalized]) })) }, move);
}

import * as THREE from 'three';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from '../engine/glsl.js';
import { U, COMMON_DEFINES } from '../engine/uniforms.js';
import { SHADOW_LAYER } from '../engine/shadows.js';
import { LINES } from './materials.js';

/*
 * All houses of the city are two instanced draws. A house is a box with a real parapet and cornice; its windows, sills, fire escapes
 * and shop fronts are worked out in the fragment shader, with the openings set back into the wall by parallax.
 */
export const HOUSE_VERT = /* glsl */ `
attribute vec4 aPart;                 // part, a, b, unused
attribute vec4 aPos;                  // x, z, width, depth
attribute vec4 aDim;                  // height, seed, cornice, type
attribute vec4 aTint;                 // rgb, blank sides (bits)
attribute vec4 aFlag;                 // shop, escape, –, –
const float PAR = .95;
vec3 housePoint(out vec3 n, out vec3 t){
  float H = aDim.x, part = aPart.x; vec2 hs = aPos.zw * .5; float inset = 0., y = 0.; n = normal;
  if (part < .5) y = position.y > .5 ? H + PAR : 0.;
  else if (part < 1.5) { inset = aPart.y * .32; y = H + PAR; }
  else if (part < 2.5) { inset = .32; y = position.y > .5 ? H + PAR : H; }
  else if (part < 3.5) { inset = .32; y = H; }
  else { float e = .46 * aDim.z, k = aPart.y; inset = k < .5 ? -.02 : k < 1.5 ? -e : k < 2.5 ? -e : .06; y = H + PAR + (k < .5 ? -.95 : k < 1.5 ? -.42 : k < 2.5 ? .03 : .05); if (aDim.z < .05) { y = 0.; inset = 0.; } }
  t = vec3(normal.z, 0., -normal.x);
  return vec3(position.x * (hs.x - inset), y, position.z * (hs.y - inset));
}`;

function houseGeometry(detail) {
  const pos = [], nor = [], part = [], idx = []; let n = 0;
  const quad = (v, N, P) => { v.forEach((q, i) => { pos.push(...q); nor.push(...N); part.push(...P[i]); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [x, z] of sides) {
    const N = [x, 0, z], tx = z, tz = -x; // tangent: to the right seen from outside
    const L = [x - tx, z - tz].map((v) => Math.sign(v)), R = [x + tx, z + tz].map((v) => Math.sign(v));
    quad([[L[0], 0, L[1]], [R[0], 0, R[1]], [R[0], 1, R[1]], [L[0], 1, L[1]]], N, Array(4).fill([0, 0, 0, 0]));
    if (!detail) continue;
    quad([[L[0], 1, L[1]], [R[0], 1, R[1]], [R[0], 1, R[1]], [L[0], 1, L[1]]], [0, 1, 0], [[1, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 0, 0]]);
    quad([[R[0], 0, R[1]], [L[0], 0, L[1]], [L[0], 1, L[1]], [R[0], 1, R[1]]], [-x, 0, -z], Array(4).fill([2, 0, 0, 0]));
    const s = 0.75, c = 0.66;
    quad([[L[0], 1, L[1]], [R[0], 1, R[1]], [R[0], 1, R[1]], [L[0], 1, L[1]]], [x * s, -c, z * s], [[4, 0, 0, 0], [4, 0, 0, 0], [4, 1, 0, 0], [4, 1, 0, 0]]);
    quad([[L[0], 1, L[1]], [R[0], 1, R[1]], [R[0], 1, R[1]], [L[0], 1, L[1]]], N, [[4, 1, 0, 0], [4, 1, 0, 0], [4, 2, 0, 0], [4, 2, 0, 0]]);
    quad([[L[0], 1, L[1]], [R[0], 1, R[1]], [R[0], 1, R[1]], [L[0], 1, L[1]]], [0, 1, 0], [[4, 2, 0, 0], [4, 2, 0, 0], [4, 3, 0, 0], [4, 3, 0, 0]]);
  }
  quad([[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [0, 1, 0], Array(4).fill([3, 0, 0, 0]));
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4)); g.setIndex(idx);
  return g;
}

function fill(g, list) {
  const n = list.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4), f = new Float32Array(n * 4);
  list.forEach((q, i) => { a.set([q.x, q.z, q.w, q.d], i * 4); b.set([q.h, q.seed, q.cornice, q.type], i * 4); c.set([...q.tint, q.blank], i * 4); f.set([q.shop, q.escape, 0, 0], i * 4); });
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aDim', new THREE.InstancedBufferAttribute(b, 4));
  g.setAttribute('aTint', new THREE.InstancedBufferAttribute(c, 4)); g.setAttribute('aFlag', new THREE.InstancedBufferAttribute(f, 4)); g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -900), 9000);
  return g;
}

const FRAG = /* glsl */ `
varying vec3 vWp; varying vec3 vL; flat varying vec3 vN; flat varying vec3 vT; flat varying vec4 vDim; flat varying vec4 vTint; flat varying vec4 vPos; flat varying vec4 vFlag; varying float vPart;
uniform sampler2D uBrickM, uBrickN, uStoneM, uRoofM, uAo; uniform vec4 uAoFrame; uniform vec3 uBounce, uWarm;
float cov(float d, float aa){ return clamp(d / aa + .5, 0., 1.); }

void main(){
  vec3 V = normalize(cameraPosition - vWp), N = vN, T = vT; float dist = length(cameraPosition - vWp);
  float seed = vDim.y, typ = vDim.w, H = vDim.x, rgh = .85; vec3 alb, emi = vec3(0.), refl = vec3(0.); float F = 0., ao = 1., glassK = 0., recSh = 1.;
  vec2 aoUv = (vWp.xz + N.xz * 1.6 - uAoFrame.xy) / uAoFrame.zw + .5; vec2 A = all(lessThan(abs(aoUv - .5), vec2(.5))) ? texture(uAo, aoUv).rg : vec2(.8, 14.);
  float open_ = mix(A.x, 1., clamp(vWp.y / max(A.y * 1.15, 1.), 0., 1.)); open_ = max(open_ * open_ * .55 + open_ * .45, .05);
  float night = smoothstep(.15, .9, uNight); vec3 tint = vTint.rgb;
  if (vPart > 1.5 || N.y > .5) {
    // ---- roof and the inside of the parapet
    if (N.y > .5 && vPart > 2.5 && vPart < 3.5) {
      vec4 a = texture(uRoofM, vWp.xz * .125 + seed * 7.); float k = hash11(seed * 531.); vec3 t = k < .46 ? vec3(.80, .81, .83) : k < .70 ? vec3(.60, .55, .47) : k < .88 ? vec3(.36, .36, .37) : vec3(.15, .15, .155);
      alb = a.rgb * t; vec2 e = vPos.zw * .5 - abs(vL.xz) - .32; float ed = min(e.x, e.y); ao = mix(.55, 1., smoothstep(.0, 1.3, ed)); alb *= .90 + .1 * smoothstep(.2, 2.5, ed); open_ = max(open_, .82);
    } else { alb = mix(tint * .40, vec3(.34, .325, .30), step(.5, hash11(seed * 77.)) * .7); if (vPart > 3.5) alb = mix(tint * .46, vec3(.33, .295, .24), .65); ao = vPart < 2.6 && vPart > 1.5 ? .8 : 1.; }
  } else {
    // ---- walls
    float W = abs(N.x) > .5 ? vPos.w : vPos.z, u = dot(vL, T) + W * .5, v = vL.y; vec2 p = vec2(u, v), aa = max(fwidth(p), vec2(1e-4)); float px = max(aa.x, aa.y);
    float side = N.x > .5 ? 1. : N.x < -.5 ? 2. : N.z > .5 ? 4. : 8.; bool blank = mod(floor(vTint.w / side), 2.) > .5;
    float fh = typ < .5 ? 3.05 : typ < 1.5 ? 3.35 : typ < 2.5 ? 2.95 : typ < 3.5 ? 3.6 : 3.75, gh = typ > 2.5 && typ < 3.5 ? 4.6 : 4.3;
    vec4 L = typ < .5 ? vec4(2.15, .98, 1.72, .70) : typ < 1.5 ? vec4(2.60, 1.20, 1.80, .76) : typ < 2.5 ? vec4(3.30, 2.10, 1.55, .85) : typ < 3.5 ? vec4(1.50, 1.40, 2.75, .45) : vec4(3.60, 2.75, 2.35, .72);
    L.x *= .92 + .22 * hash11(seed * 91.); bool pair = typ > .5 && typ < 1.5 && hash11(seed * 37.) > .45; if (pair) L.x *= 1.22;
    vec3 stoneC = mix(vec3(.40, .35, .285), tint * .58, typ < .5 ? .15 : .4);
    // masonry
    if (typ < .5 || typ > 3.5 || (typ < 1.5 && tint.r - tint.b > .16 && tint.r < .62) || (typ > 1.5 && typ < 2.5 && hash11(seed * 13.) > .4)) { vec4 b = texture(uBrickM, p * .41); alb = b.rgb * tint * .80; vec3 n = texture(uBrickN, p * .41).xyz; N = normalize(N + (T * (n.x * 2. - 1.) + vec3(0., 1., 0.) * (n.y * 2. - 1.)) * .8 * (1. - smoothstep(.004, .03, px))); }
    else { alb = texture(uStoneM, p * vec2(.32, .32) + seed * 5.).rgb * tint * .98; vec2 g = vec2(u + step(.5, fract(v / 1.2)) * .7, v); float j = max(lineCov(gridDist(g.x, 1.4), .014, aa.x), lineCov(gridDist(v, .6), .014, aa.y)); alb *= 1. - .30 * j * (1. - smoothstep(.02, .10, px)); }
    float grime = vnoise(vec2(u * .55 + seed * 40., v * .11)) * .6 + vnoise(vec2(u * 2.3, v * .4 + seed * 9.)) * .4; alb *= .84 + .30 * grime;
    float m = .55, n = max(1., floor((W - 2. * m) / L.x)), B = (W - 2. * m) / n, nf = floor((H - gh - .30) / fh);
    bool glassy = typ > 2.5 && typ < 3.5; float back = 0.;
    if (blank) { // party wall: patched brick, now and then a small bathroom window
      alb *= .92 + .16 * hash12(floor(p / vec2(5.3, 4.1)) + seed * 50.); n = max(1., floor(W / 6.)); B = (W - 2. * m) / n; L = vec4(6., .8, 1.2, 1.1); }
    bool ground = v < gh && !blank; float iy = floor((v - gh) / fh), ix = floor((u - m) / B), fx = u - m - (ix + .5) * B, fy = v - gh - iy * fh;
    bool okBay = ix >= 0. && ix < n && iy >= 0. && iy < nf; if (blank) okBay = okBay && hash12(vec2(ix + seed * 71., floor(v / 1e3))) > .62;
    vec3 Vt = vec3(dot(V, T), V.y, max(.10, dot(V, vN))); // tangent-space view
    float farK = smoothstep(.10, .42, aa.x / L.y), rec = glassy ? .05 : typ > 3.5 ? .24 : .17;
    float ww = L.y, wh = L.z; if (pair) { fx = abs(fx) - ww * .56; }
    vec2 c = vec2(fx, fy - L.w - wh * .5), hs = vec2(ww, wh) * .5, q = abs(c) - hs;
    if (okBay && !ground) {
      if (!glassy && !blank) { // lintel, sill, and the shade they throw
        float li = cov(hs.x + .10 - abs(c.x), aa.x) * cov(.11 - abs(c.y - hs.y - .11), aa.y), si = cov(hs.x + .07 - abs(c.x), aa.x) * cov(.055 - abs(c.y + hs.y + .055), aa.y);
        float k = typ > 1.5 && typ < 2.5 ? .25 : .9; alb = mix(alb, stoneC * (.92 + .1 * grime), max(li * (typ < 4.5 ? 1. : 0.), si) * k * (1. - farK));
        alb *= 1. - .30 * cov(hs.x + .02 - abs(c.x), aa.x) * cov(.16 - abs(c.y + hs.y + .27), aa.y) * (1. - farK) * k; }
      float hole = cov(-max(q.x, q.y), px);
      if (glassy) hole = cov(-q.x, aa.x) * cov(-q.y, aa.y);
      vec2 off = -Vt.xy / Vt.z * rec; if (pair) off.x *= sign(u - m - (ix + .5) * B); vec2 c2 = c + off, q2 = abs(c2) - hs; float inner = cov(-max(q2.x, q2.y), px);
      vec2 cell = vec2(ix + (pair ? step(0., u - m - (ix + .5) * B) * 53. : 0.), iy) + vec2(seed * 97., side * 13.); float h1 = hash12(cell + 1.), h2 = hash12(cell + 7.), h3 = hash12(cell + 23.);
      // sash
      float fr = 1. - cov(-max(q2.x, q2.y) - .055, px); if (typ < 1.5 || blank) fr = max(fr, cov(.030 - abs(c2.y), aa.y)); else if (typ > 3.5) fr = max(fr, max(cov(.022 - abs(abs(c2.x) - hs.x * .34), aa.x), max(cov(.022 - abs(c2.y - hs.y * .30), aa.y), cov(.022 - abs(c2.y + hs.y * .35), aa.y)))); else if (!glassy) fr = max(fr, cov(.028 - abs(c2.x + hs.x * .25), aa.x));
      vec3 frC = hash11(seed * 211.) > .55 ? vec3(.055, .052, .050) : hash11(seed * 211.) > .2 ? vec3(.60, .58, .54) : vec3(.16, .11, .08); if (glassy) frC = vec3(.05);
      // blind, room
      float dr = h1 < .55 ? .15 + .75 * h2 : 0., bl = cov(c2.y - (hs.y - dr * wh), aa.y) * step(.01, dr); vec3 room = mix(vec3(.018, .017, .016), vec3(.05, .042, .034), h3); room = mix(room, vec3(.42, .395, .35), bl);
      float on = step(h3, glassy ? .42 : .34) * night; vec3 lampC = mix(vec3(1., .56, .23), vec3(1., .78, .50), h2) * (.35 + 1.0 * h1);
      vec3 inside = room * .5; emi += on * lampC * mix(1., .55, bl) * (.55 + .45 * smoothstep(-hs.y, hs.y, c2.y)) * .42 * hole * inner * (1. - fr);
      float g = inner * (1. - fr); vec3 pane = mix(frC, inside, 1. - fr), rev = alb * .42; vec3 win = mix(rev, pane, inner);
      if (glassy) { float sp = cov(.55 - abs(fy - .1), aa.y); }
      vec3 avgW = mix(vec3(.05, .05, .052), frC, .25);
      alb = mix(alb, mix(win, avgW, farK), hole); glassK = hole * mix(g, .72, farK); ao *= mix(1., mix(.62, 1., inner), hole * (1. - farK));
      // the opening shades its own glass and frame
      vec3 Lt = vec3(dot(uSunDir, T), uSunDir.y, dot(uSunDir, vN)); if (Lt.z > .02) { vec2 c3 = c2 + Lt.xy / Lt.z * rec * (pair ? vec2(sign(u - m - (ix + .5) * B), 1.) : vec2(1.)); recSh = mix(1., cov(-max(abs(c3.x) - hs.x, abs(c3.y) - hs.y), px + .02), hole * inner * (1. - farK)); }
      vec3 nw = normalize(vN + T * (h1 - .5) * .035 + vec3(0., 1., 0.) * (h2 - .5) * .03); float nv = max(dot(nw, V), .02); F = (.055 + .945 * pow(1. - nv, 5.)) * 1.35; vec3 R = reflect(-V, nw); refl = envAt(R, .6) * mix(1., .30, smoothstep(.25, .0, R.y) * (1. - open_ * .6));
      refl += uSunCol * D_GGX(.0016, max(dot(nw, normalize(uSunDir + V)), 0.)) * .010 * step(0., dot(vN, uSunDir));
    } else if (glassy && !ground && !blank) { alb = vec3(.055, .057, .060); glassK = .55; F = .10; refl = envAt(reflect(-V, vN), 1.5); }
    // horizontal courses
    if (!glassy && !blank) { float bnd = cov(.16 - abs(v - gh - .02), aa.y) + (typ < 1.5 ? cov(.09 - abs(v - (gh + nf * fh) + .02), aa.y) : 0.); alb = mix(alb, stoneC, clamp(bnd, 0., 1.) * .85 * (1. - farK * .6)); ao *= 1. - .25 * cov(.22 - abs(v - gh + .32), aa.y); }
    if (ground) {
      float sh = vFlag.x; float bw = sh > .5 ? 3.9 : 2.8; float k = max(1., floor((W - .8) / bw)); bw = (W - .8) / k; float bi = floor((u - .4) / bw), x = u - .4 - (bi + .5) * bw, hb = hash12(vec2(bi + seed * 61., side)); 
      if (sh > .5) { // shop fronts with awnings
        vec3 cA = hb < .25 ? vec3(.035, .10, .06) : hb < .45 ? vec3(.20, .03, .025) : hb < .7 ? vec3(.045, .045, .05) : hb < .85 ? vec3(.50, .46, .38) : vec3(.05, .07, .16);
        float gl = cov(bw * .5 - .22 - abs(x), aa.x) * cov(1.30 - abs(v - 1.85), aa.y), aw = cov(bw * .5 - .08 - abs(x), aa.x) * cov(.36 - abs(v - 3.48), aa.y), mul = cov(.03 - abs(abs(x) - bw * .17), aa.x);
        alb = mix(alb * .8, vec3(.035, .032, .03), gl); alb = mix(alb, cA, aw); alb = mix(alb, vec3(.06), mul * gl); glassK = gl * (1. - mul); F = .10; refl = envAt(reflect(-V, vN), 2.2) * .35;
        vec3 lampC = mix(vec3(1., .62, .30), vec3(1., .82, .58), hb * hb);
        // looking in: a back wall with shelves of goods 2.6 m behind the glass, a lit ceiling, a dim floor
        vec2 q = vec2(u, v) - Vt.xy / max(.16, Vt.z) * 2.6; vec2 cell = vec2(.36 + .3 * hb, .52), ci = floor(q / cell), cf = fract(q / cell); float h5 = hash12(ci + seed * 17.), fine = 1. - smoothstep(.05, .22, px);
        float item = step(.16, h5) * step(abs(cf.x - .5), .30 + .16 * h5) * step(cf.y, .35 + .5 * h5); vec3 goods = mix(vec3(.62, .50, .36), vec3(.30 + .5 * h5, .28 + .3 * fract(h5 * 7.), .22 + .35 * fract(h5 * 13.)), .7);
        vec3 back = mix(vec3(.30, .24, .17), mix(vec3(.24, .185, .125) * step(.07, cf.y), goods * goods * 1.5, item), fine) * smoothstep(-.2, 1.1, q.y); back = mix(back, vec3(1.3, 1.1, .85), smoothstep(2.55, 2.75, q.y) * .6); back *= .35 + .9 * vnoise(vec2(q.x * .8, hb * 40.));
        emi += gl * (1. - mul) * lampC * back * step(.24, hash11(hb * 31.)) * (.10 + 1.1 * night) * .46; ao *= mix(1., .55, cov(.4 - abs(v - 2.95), .2) * (1. - aw));
      } else { float ru = lineCov(gridDist(v, .62), .03, aa.y); alb = mix(alb, stoneC * .92, .8) * (1. - .4 * ru * (1. - farK)); float dr = cov(.62 - abs(x), aa.x) * cov(1.25 - abs(v - (bi == floor(k * .5) ? 1.25 : 2.05)), aa.y); alb = mix(alb, vec3(.045, .04, .038), dr); glassK = dr * .7; F = .08; refl = envAt(reflect(-V, vN), 2.5) * .3; emi += dr * night * step(.7, hb) * vec3(1., .6, .28) * .35; }
    }
    // ---- fire escape: iron platforms and stairs 0.9 m in front of the wall
    if (vFlag.y > .5 && !blank && side > 3.) {
      vec2 e = p + Vt.xy / Vt.z * .55; float cx = W > 12. ? W * .30 : W * .5; float ex = e.x - cx; if (W > 12. && abs(e.x - W * .70) < abs(ex)) ex = e.x - W * .70; float ey = e.y - gh, k = floor(ey / fh), y = ey - k * fh, hw = 1.75;
      if (abs(ex) < hw + .1 && k >= 0. && k < nf) { float dir = mod(k, 2.) < .5 ? 1. : -1.; float w = .022, ax = max(aa.x, .012), ay = max(aa.y, .012);
        float plat = cov(.05 - abs(y - .04), ay), rail = (cov(w - abs(y - .98), ay) + cov(w * .7 - abs(y - .55), ay)) , bars = cov(.010 - gridDist(ex, .16), ax) * step(y, .98); float post = cov(.02 - abs(abs(ex) - hw), ax) * step(y, 1.);
        float st = abs((y - .05) - (ex * dir + 1.25) * (fh / 2.5)) * .63; float stair = cov(.035 - abs(st - .11), px) * step(abs(ex), 1.25); float a = clamp(plat + rail + bars * .8 + post + stair, 0., 1.) * (1. - smoothstep(.10, .45, px));
        a = max(a, .16 * smoothstep(.06, .3, px)) * step(abs(ex), hw + .02); alb = mix(alb, vec3(.028, .027, .027), a); glassK *= 1. - a; emi *= 1. - a; }
      vec3 Lt = vec3(dot(uSunDir, T), uSunDir.y, max(.05, dot(uSunDir, vN))); vec2 s = p - (-Lt.xy / Lt.z) * .55; }
    ao *= mix(.72, 1., smoothstep(0., 1.6, v));
  }
  // ---- light
  float nl = dot(N, uSunDir), sh = nl > 0. ? sunShadow(vWp, vN) * recSh : 0.;
  vec3 irr = envAt(N, ENV_MAX_LOD) * open_ + (uSunCol * vec3(.26, .20, .15) + envAt(vec3(0., 1., 0.), ENV_MAX_LOD) * .10) * (1. - open_) * .30 * (1. - .5 * max(N.y, 0.));
  // lamps of the street
  float sl = night * exp(-max(vWp.y - 1., 0.) * .16) * (N.y > .5 ? 0. : 1.); irr += vec3(1., .62, .30) * sl * .16 * (.5 + .9 * vnoise(vWp.xz * .07));
  vec3 col = alb * (1. - glassK) * (irr * ao + uSunCol * max(nl, 0.) * sh) + alb * glassK * irr * .5;
  col += refl * F * glassK * mix(1., .5 + .5 * open_, .6) + emi;
  float nv = max(dot(N, V), .0); col += (1. - glassK) * envAt(reflect(-V, N), 4.) * .04 * pow(1. - nv, 4.) * open_;
  gl_FragColor = finalize(col, vWp, 1.);
}`;

export function buildHouses(engine, buildings) {
  const { tex } = engine, brick = tex.get('brick'), stone = tex.get('limestone'), roof = tex.get('roofing');
  const near = buildings.filter((b) => Math.hypot(b.x, b.z) < 780), far = buildings.filter((b) => Math.hypot(b.x, b.z) >= 780);
  const ao = { value: null }, frame = { value: new THREE.Vector4(0, 0, 1, 1) };
  const vs = `${HOUSE_VERT} varying vec3 vWp; varying vec3 vL; flat varying vec3 vN; flat varying vec3 vT; flat varying vec4 vDim; flat varying vec4 vTint; flat varying vec4 vPos; flat varying vec4 vFlag; varying float vPart;
    void main(){ vec3 n, t; vec3 q = housePoint(n, t); vL = q; vN = n; vT = t; vDim = aDim; vTint = aTint; vPos = aPos; vFlag = aFlag; vPart = aPart.x; vec4 wp = vec4(q.x + aPos.x, q.y, q.z + aPos.y, 1.); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
  const mat = new THREE.ShaderMaterial({
    name: 'houses', defines: { ...COMMON_DEFINES }, vertexShader: vs, fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}${LINES}${FRAG}`,
    uniforms: { ...U, uBrickM: { value: brick.map }, uBrickN: { value: brick.nrm }, uStoneM: { value: stone.map }, uRoofM: { value: roof.map }, uAo: ao, uAoFrame: frame },
  });
  const flat = (frag, extra = {}) => new THREE.ShaderMaterial({ vertexShader: `${HOUSE_VERT} varying float vY; void main(){ vec3 n, t; vec3 q = housePoint(n, t); vec4 wp = vec4(q.x + aPos.x, q.y, q.z + aPos.y, 1.); vY = wp.y; gl_Position = projectionMatrix * viewMatrix * wp; }`, fragmentShader: `varying float vY; void main(){ gl_FragColor = ${frag}; }`, side: THREE.DoubleSide, ...extra });
  const depth = flat('vec4(1.)'), height = flat('vec4(vY, 0., 0., 1.)');
  const make = (list, detail) => { const m = new THREE.Mesh(fill(houseGeometry(detail), list), mat); m.frustumCulled = false; m.userData.depthMaterial = depth; m.userData.heightMaterial = height; return m; };
  const a = make(near, true), b = make(far, false); a.name = 'houses-near'; b.name = 'houses-far'; a.layers.enable(SHADOW_LAYER); b.layers.enable(SHADOW_LAYER);
  return { meshes: [a, b], material: mat, ao, frame };
}

/**
 * Sky visibility of the ground from the height field of the city: R = share of the sky seen at street level, G = how high the walls around stand.
 * Walls reuse it: they brighten as they rise above their neighbours.
 */
export function bakeCityAO(engine, houses, { size = 2048, centre = [0, -420], extent = 1700 } = {}) {
  const r = engine.renderer, cam = new THREE.OrthographicCamera(-extent / 2, extent / 2, extent / 2, -extent / 2, 1, 900);
  cam.position.set(centre[0], 600, centre[1]); cam.up.set(0, 0, -1); cam.lookAt(centre[0], 0, centre[1]); cam.updateMatrixWorld(true);
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const hm = new THREE.WebGLRenderTarget(size, size, { ...opt, depthBuffer: true }), out = new THREE.WebGLRenderTarget(size / 2, size / 2, { ...opt, depthBuffer: false });
  const scene = new THREE.Scene(), parents = houses.meshes.map((m) => m.parent);
  houses.meshes.forEach((m) => { m.userData.keep = m.material; m.material = m.userData.heightMaterial; scene.add(m); });
  const box = new THREE.Mesh(new THREE.BoxGeometry(29, 80, 31).translate(0, 40, 0), new THREE.ShaderMaterial({ vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4(vY, 0., 0., 1.); }' })); scene.add(box);
  const old = r.getRenderTarget(), auto = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.autoClear = true; r.setClearColor(0, 1);
  r.setRenderTarget(hm); r.render(scene, cam);
  houses.meshes.forEach((m, i) => { m.material = m.userData.keep; parents[i]?.add(m); });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: hm.texture }, uE: { value: extent } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float uE;
      void main(){ float h0 = texture2D(t, vUv).r, vis = 0., wall = 0., ws = 0.; const int N = 16; 
        for (int i = 0; i < N; i++) { float a = (float(i) + .5) / float(N) * 6.2831853; vec2 d = vec2(cos(a), sin(a)); float best = 0., hb = 0.; float s = 1.6; for (int k = 0; k < 14; k++) { float h = texture2D(t, vUv + d * s / uE).r; if (h > h0 + 200.) h = 0.; float e = h / s; if (e > best) { best = e; hb = h; } s *= 1.30; } float si = best / sqrt(1. + best * best); vis += 1. - si; wall += hb * si; ws += si; }
        gl_FragColor = vec4(vis / float(N), ws > 0. ? wall / ws : 0., h0, 1.); }` }));
  r.setRenderTarget(out); r.render(q, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); r.setRenderTarget(old); r.autoClear = auto; r.setClearColor(cc, ca);
  hm.dispose(); q.geometry.dispose(); q.material.dispose(); box.geometry.dispose();
  houses.ao.value = out.texture; houses.frame.value.set(centre[0], centre[1], extent, -extent);
  return out.texture;
}

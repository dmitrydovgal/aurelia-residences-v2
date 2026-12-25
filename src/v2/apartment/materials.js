import * as THREE from 'three';
import { pbr } from '../engine/pbr.js';
import { LINES } from '../world/materials.js';

/*
 * One table for the whole apartment. `bake` is what the light tracer sees: average albedo, `thin` for cloth lit from both sides, `skip` for things that cast nothing.
 * `o(tex)` builds the options of the real material.
 */
const tiles = (w, h, j, { offset = 0, vary = 0.10, dark = 0.45 } = {}) => `
  { vec2 g = vUv, aa = fwidth(vUv) + 1e-5; float row = floor(g.y / ${h.toFixed(3)}); g.x += mod(row, 2.) * ${offset.toFixed(3)}; vec2 J = vec2(${w.toFixed(3)}, ${h.toFixed(3)}), id = floor(g / J); float q = hash12(id + 3.);
    vec2 s2 = st + vec2(q * 5.7, hash12(id + 9.) * 4.1); if (q > .5) s2.x = -s2.x; vec4 a = texture(uMap, s2), n = texture(uNrm, s2); alb = uColor * vTint.rgb * a.rgb * (1. + (q - .5) * ${vary.toFixed(2)}); tn.xy = (n.xy * 2. - 1.) * uPbr.z; if (q > .5) tn.x = -tn.x; rgh = uPbr.x * n.z * 2.; ao = n.w;
    float jt = max(lineCov(gridDist(g.x, J.x), ${j.toFixed(4)}, aa.x), lineCov(gridDist(g.y, J.y), ${j.toFixed(4)}, aa.y)); alb *= mix(1., ${dark.toFixed(2)}, jt); rgh = mix(rgh, .8, jt); }`;

/** long boards: random lengths, each cut from another part of the trunk, tiny bevels between them */
const planks = (w, L, { bevel = 1 } = {}) => `
  { vec2 g = vUv, aa = fwidth(vUv) + 1e-5; float col = floor(g.x / ${w.toFixed(3)}); g.y += hash11(col + 5.) * ${L.toFixed(2)}; float row = floor(g.y / ${L.toFixed(2)}); float q = hash12(vec2(col, row) + 1.), k = hash12(vec2(row, col) + 7.);
    vec2 s2 = vec2(g.x, g.y) * uTile + vec2(q * 9.3, k * 7.1); vec4 a = texture(uMap, s2), n = texture(uNrm, s2); alb = uColor * vTint.rgb * a.rgb * mix(vec3(.80, .78, .76), vec3(1.16, 1.14, 1.10), q); tn.xy = (n.xy * 2. - 1.) * uPbr.z; rgh = uPbr.x * n.z * 2.; ao = n.w;
    float dx = gridDist(g.x, ${w.toFixed(3)}), jt = max(lineCov(dx, .0022, aa.x), lineCov(gridDist(g.y, ${L.toFixed(2)}), .0022, aa.y)); alb *= mix(1., .35, jt); rgh = mix(rgh, .8, jt); }`;

/** a gap of four millimetres is thinner than a pixel from across the room: there it is drawn as shade along the edge, instead of breaking up into dots */
const JOINT = 'vec2 d = (1. - abs(vPan)) / (fwidth(vPan) + 1e-6); float c = .0045 / (length(fwidth(vWp)) * .7 + 1e-6), j = (1. - smoothstep(.2, 1.3, min(d.x, d.y))) * smoothstep(2., 1., c) * min(.86, c * 1.5); alb *= 1. - j; ao *= 1. - j;';

export const MATS = {
  /* shell, lit by the lightmap */
  floor: { bake: { a: [0.50, 0.455, 0.392] }, o: (t) => ({ map: t('floorstone'), rough: 0.150, bump: 0.6, f0: 0.045, mirror: true, pars: LINES, surface: tiles(1.2, 1.2, 0.0032, { vary: 0.07, dark: 0.42 }) }) },
  oakfloor: { bake: { a: [0.30, 0.205, 0.125] }, o: (t) => ({ map: t('oak'), color: [0.86, 0.80, 0.72], rough: 0.36, bump: 0.8, pars: LINES, surface: planks(0.22, 2.3) }) },
  marblefloor: { bake: { a: [0.70, 0.69, 0.67] }, o: (t) => ({ map: t('calacatta'), color: [0.88, 0.875, 0.86], rough: 0.13, bump: 0.2, f0: 0.05, pars: LINES, surface: tiles(1.2, 0.6, 0.0026, { vary: 0.05, dark: 0.6 }) }) },
  marblewall: { bake: { a: [0.72, 0.71, 0.69] }, o: (t) => ({ map: t('calacatta'), color: [0.90, 0.895, 0.88], rough: 0.16, bump: 0.2, f0: 0.05, pars: LINES, surface: tiles(1.4, 2.8, 0.0024, { vary: 0.03, dark: 0.6 }) }) },
  plaster: { bake: { a: [0.72, 0.685, 0.632] }, o: (t) => ({ map: t('plaster'), color: [0.93, 0.925, 0.915], rough: 0.88, bump: 1.1 }) },
  ceiling: { bake: { a: [0.80, 0.775, 0.735] }, o: (t) => ({ map: t('plaster'), color: [1.03, 1.03, 1.03], rough: 0.92, bump: 0.6 }) },
  slab: { bake: { a: [0.47, 0.42, 0.352] }, o: (t) => ({ map: t('sandstone'), color: [1.02, 1.0, 0.98], rough: 0.78, bump: 1.5, pars: LINES, surface: tiles(3.2, 1.24, 0.0035, { vary: 0.10, dark: 0.35, offset: 1.1 }) }) },
  band: { bake: { a: [0.105, 0.055, 0.029] }, o: (t) => ({ map: t('walnut'), color: [1.12, 1.06, 1.0], rough: 0.34, bump: 0.7, pars: LINES, surface: planks(0.62, 3.1) }) },
  /* wood */
  panel: { bake: { a: [0.105, 0.055, 0.029] }, o: (t) => ({ map: t('walnut'), color: [1.18, 1.10, 1.02], rough: 0.36, bump: 0.8, vpars: 'attribute vec2 uv1; varying vec2 vPan;', vertex: 'vPan = uv1;', pars: 'varying vec2 vPan;',
    surface: `{ float k = vTint.a; vec4 a = texture(uMap, st + vec2(k * 11.3, k * 5.1)); alb = uColor * vTint.rgb * a.rgb * (.9 + .24 * k);
      ${JOINT} }` }) },
  ashpanel: { bake: { a: [0.44, 0.335, 0.235] }, o: (t) => ({ map: t('oak'), color: [1.34, 1.49, 1.68], rough: 0.48, bump: 0.7, vpars: 'attribute vec2 uv1; varying vec2 vPan;', vertex: 'vPan = uv1;', pars: 'varying vec2 vPan;', surface: `{ float k = vTint.a; vec4 a = texture(uMap, st + vec2(k * 7.3, k * 5.1)); alb = mix(vec3(.45, .345, .245), uColor * a.rgb, .42) * vTint.rgb * (.93 + .14 * k); ${JOINT} }` }) },
  champagne: { bake: { a: [0.42, 0.36, 0.28] }, o: (t) => ({ map: t('brushed'), color: [0.62, 0.53, 0.415], rough: 0.42, metal: 0.85, bump: 0.6, vpars: 'attribute vec2 uv1; varying vec2 vPan;', vertex: 'vPan = uv1;', pars: 'varying vec2 vPan;', surface: `{ ${JOINT} }` }) },
  bronze: { bake: { a: [0.21, 0.155, 0.10] }, o: (t) => ({ map: t('brushed'), color: [0.375, 0.285, 0.185], rough: 0.36, metal: 1, bump: 0.7, vpars: 'attribute vec2 uv1; varying vec2 vPan;', vertex: 'vPan = uv1;', pars: 'varying vec2 vPan;', surface: `{ alb *= .9 + .2 * vTint.a; ${JOINT} }` }) },
  walnut: { bake: { a: [0.105, 0.055, 0.029] }, o: (t) => ({ map: t('walnut'), color: [1.10, 1.04, 0.98], rough: 0.32, bump: 0.8, surface: '{ float k = vTint.a; vec4 a = texture(uMap, st + vec2(k * 11.3, k * 5.1)); alb = uColor * vTint.rgb * a.rgb; }' }) },
  oak: { bake: { a: [0.33, 0.225, 0.14] }, o: (t) => ({ map: t('oak'), rough: 0.42, bump: 0.8 }) },
  /* stone */
  marble: { bake: { a: [0.72, 0.71, 0.69] }, o: (t) => ({ map: t('calacatta'), color: [0.93, 0.925, 0.91], rough: 0.12, bump: 0.2, f0: 0.05 }) },
  nero: { bake: { a: [0.03, 0.028, 0.026] }, o: (t) => ({ map: t('nero'), rough: 0.11, bump: 0.2, f0: 0.05 }) },
  stone: { bake: { a: [0.52, 0.475, 0.41] }, o: (t) => ({ map: t('limestone'), color: [0.90, 0.88, 0.86], rough: 0.62, bump: 0.8 }) },
  concrete: { bake: { a: [0.35, 0.33, 0.30] }, o: (t) => ({ map: t('concrete'), color: [1.12, 1.10, 1.06], rough: 0.66, bump: 1.0 }) },
  /* cloth and hide */
  linen: { bake: { a: [0.56, 0.515, 0.45] }, o: (t) => ({ map: t('linen'), color: [1.02, 0.99, 0.95], rough: 0.86, bump: 0.9, sheen: 0.55 }) },
  linendark: { bake: { a: [0.20, 0.175, 0.145] }, o: (t) => ({ map: t('linen'), color: [0.36, 0.33, 0.30], rough: 0.88, bump: 0.9, sheen: 0.7 }) },
  cotton: { bake: { a: [0.74, 0.72, 0.685] }, o: (t) => ({ map: t('linen'), color: [1.32, 1.38, 1.47], rough: 0.90, bump: 0.35, sheen: 0.35 }) },
  boucle: { bake: { a: [0.56, 0.52, 0.46] }, o: (t) => ({ map: t('boucle'), tile: 1.9, color: [1.02, 1.0, 0.97], rough: 0.95, bump: 0.8, sheen: 0.6 }) },
  leather: { bake: { a: [0.26, 0.115, 0.05] }, o: (t) => ({ map: t('leather'), color: [1.06, 1.02, 0.95], rough: 0.40, bump: 0.9, twoSided: true }) },
  rugdark: { bake: { a: [0.17, 0.155, 0.142] }, o: (t) => ({ map: t('wool'), tile: 1.6, color: [0.56, 0.565, 0.58], rough: 1, bump: 1.0, sheen: 0.8 }) },
  ruglight: { bake: { a: [0.36, 0.325, 0.275] }, o: (t) => ({ map: t('wool'), tile: 1.6, color: [1.16, 1.14, 1.08], rough: 1, bump: 1.0, sheen: 0.8 }) },
  sheer: { bake: { a: [0.62, 0.59, 0.54], thin: 1 }, o: (t) => ({ map: t('linen'), tile: 1.4, color: [1.24, 1.24, 1.22], rough: 0.95, bump: 0.25, twoSided: true, thin: true }) },
  /* metal, ceramics, small things */
  brass: { bake: { a: [0.42, 0.29, 0.14] }, o: (t) => ({ map: t('brushed'), color: [0.72, 0.50, 0.245], rough: 0.27, metal: 1, bump: 0.6 }) },
  black: { bake: { a: [0.03, 0.028, 0.026] }, o: () => ({ color: [0.026, 0.024, 0.0225], rough: 0.42, metal: 0.3 }) },
  steel: { bake: { a: [0.40, 0.40, 0.40] }, o: (t) => ({ map: t('brushed'), color: [0.60, 0.595, 0.58], rough: 0.24, metal: 1, bump: 0.6 }) },
  ceramic: { bake: { a: [0.78, 0.77, 0.745] }, o: () => ({ color: [0.83, 0.82, 0.795], rough: 0.10, f0: 0.05 }) },
  stoneware: { bake: { a: [0.34, 0.30, 0.25] }, o: (t) => ({ map: t('plaster'), tile: 2.4, color: [0.52, 0.475, 0.405], rough: 0.66, bump: 2.2, surface: 'alb *= .86 + .20 * vnoise3(vWp * 9.) - .10 * smoothstep(.72, .86, vnoise3(vWp * 160.));' }) },
  darkglass: { bake: { a: [0.015, 0.015, 0.016] }, o: () => ({ color: [0.012, 0.012, 0.013], rough: 0.06, f0: 0.055 }) },
  paint: { bake: { a: [0.5, 0.5, 0.5] }, o: () => ({ rough: 0.5 }) },
  paper: { bake: { a: [0.6, 0.57, 0.5] }, o: () => ({ color: [0.74, 0.70, 0.62], rough: 0.95, surface: 'alb *= .86 + .14 * hash11(floor(vUv.y * 2400.));' }) },
  cloth: { bake: { a: [0.3, 0.28, 0.25] }, o: (t) => ({ map: t('bookcloth'), rough: 0.8, bump: 1.0 }) },
  gap: { bake: { a: [0.01, 0.01, 0.01] }, o: () => ({ color: [0.012, 0.011, 0.010], rough: 0.9 }) },
  soil: { bake: { a: [0.04, 0.03, 0.02] }, o: (t) => ({ map: t('soil'), rough: 1 }) },
  leaf: { bake: { a: [0.10, 0.15, 0.05], thin: 1 }, o: () => ({ color: [1, 1, 1], rough: 0.34, f0: 0.045, twoSided: true, thin: true, surface: `{ float r = abs(vUv.x - .5), v = smoothstep(.030, .0, r) + .55 * smoothstep(.10, .0, abs(fract(vUv.y * 9. - r * 5.) - .5)) * smoothstep(.0, .08, r); alb = mix(alb, alb * 1.7 + vec3(.02, .03, .0), clamp(v, 0., 1.) * .45); rgh += v * .10; alb *= .86 + .26 * vnoise(vUv * vec2(5., 9.) + vTint.rg * 40.); }` }) },
  bark: { bake: { a: [0.14, 0.11, 0.08] }, o: (t) => ({ map: t('bark'), rough: 0.9 }) },
  contact: { bake: { skip: 1 }, o: () => ({ color: [0, 0, 0], rough: 1, f0: 0, transparent: true, depthWrite: false, polygonOffset: 4, surface: 'vec2 q = max(abs(vUv) - vBake.xy * 4., 0.) / (vBake.z * 4.); alpha = vTint.a * pow(max(0., 1. - length(q)), 1.8);', lit: 'col = vec3(0.);' }) },
  /* light sources and optics */
  glow: { bake: { skip: 1 }, o: () => ({ color: [0.8, 0.76, 0.7], rough: 0.6, surface: 'emi += vec3(1.75, 1.10, .56) * uLight.w * (1. + 6. * vTint.a);' }) },
  shade: { bake: { skip: 1 }, o: (t) => ({ map: t('linen'), color: [0.95, 0.92, 0.86], rough: 0.95, twoSided: true, thin: true, surface: 'emi += alb * vec3(3.4, 2.15, 1.10) * uLight.w * (.35 + 1.1 * exp(-(vUv.y - .45) * (vUv.y - .45) * 5.76));' }) },
  mirror: { bake: { a: [0.6, 0.6, 0.6] }, o: () => ({ color: [0.86, 0.87, 0.86], rough: 0.03, metal: 1, mirror: true }) },
  frame: { bake: { a: [0.03, 0.028, 0.026] }, o: () => ({ color: [0.030, 0.0255, 0.0215], rough: 0.42, metal: 0.55, f0: 0.05, outside: true }) },
  /* classic residences, floors 5 to 10: pale ash, white plaster, small glazed tiles, blue-grey cloth */
  ash: { bake: { a: [0.44, 0.335, 0.235] }, o: (t) => ({ map: t('oak'), color: [1.34, 1.49, 1.68], rough: 0.48, bump: 0.7, surface: '{ float k = vTint.a; vec4 a = texture(uMap, st + vec2(k * 7.3, k * 5.1)); alb = mix(vec3(.45, .345, .245), uColor * a.rgb, .42) * vTint.rgb * (.94 + .12 * k); }' }) },
  ashfloor: { bake: { a: [0.41, 0.315, 0.225] }, o: (t) => ({ map: t('oak'), color: [1.26, 1.39, 1.56], rough: 0.40, bump: 0.8, pars: LINES, surface: `${planks(0.19, 2.0).replace('uColor * vTint.rgb * a.rgb', 'mix(vec3(.42, .325, .235), uColor * a.rgb, .40) * vTint.rgb')}` }) },
  lacquer: { bake: { a: [0.62, 0.61, 0.575] }, o: () => ({ color: [0.66, 0.655, 0.62], rough: 0.42, f0: 0.045, vpars: 'attribute vec2 uv1; varying vec2 vPan;', vertex: 'vPan = uv1;', pars: 'varying vec2 vPan;', surface: `{ alb *= .985 + .03 * vTint.a; ${JOINT} }` }) },
  quartz: { bake: { a: [0.66, 0.65, 0.62] }, o: () => ({ color: [0.70, 0.69, 0.665], rough: 0.20, f0: 0.05, surface: '{ float s = vnoise3(vWp * 240.), q = vnoise3(vWp * 90. + 7.); alb *= .97 + .05 * q - .22 * smoothstep(.80, .92, s); }' }) },
  porcelain: { bake: { a: [0.42, 0.41, 0.385] }, o: (t) => ({ map: t('concrete'), color: [1.36, 1.37, 1.37], rough: 0.34, bump: 0.35, f0: 0.045, pars: LINES, surface: tiles(0.9, 0.9, 0.003, { vary: 0.06, dark: 0.6 }) }) },
  glazed: { bake: { a: [0.68, 0.675, 0.65] }, o: () => ({ color: [0.76, 0.755, 0.735], rough: 0.13, f0: 0.05, pars: LINES, surface: `{ vec2 g = vUv, aa = fwidth(vUv) + 1e-5, J = vec2(.075, .225), id = floor(g / J), f = fract(g / J) - .5; float q = hash12(id + 5.), r = hash12(id + 31.); alb *= .93 + .11 * q;
      tn.xy = (vec2(q, r) - .5) * .035 + sign(f) * smoothstep(.40, .5, abs(f)) * .16; float jt = max(lineCov(gridDist(g.x, J.x), .0028, aa.x), lineCov(gridDist(g.y, J.y), .0028, aa.y)); alb *= mix(1., .74, jt); rgh = mix(rgh, .8, jt); tn.xy *= 1. - smoothstep(.02, .10, max(aa.x / J.x, aa.y / J.y)); }` }) },
  mist: { bake: { a: [0.30, 0.325, 0.33] }, o: (t) => ({ map: t('linen'), color: [0.55, 0.625, 0.70], rough: 0.88, bump: 0.9, sheen: 0.6 }) },
  clay: { bake: { a: [0.36, 0.18, 0.11] }, o: (t) => ({ map: t('linen'), color: [0.66, 0.345, 0.235], rough: 0.88, bump: 0.9, sheen: 0.6 }) },
  rugmist: { bake: { a: [0.36, 0.355, 0.33] }, o: (t) => ({ map: t('wool'), tile: 1.6, color: [1.18, 1.25, 1.33], rough: 1, bump: 1.0, sheen: 0.8, surface: '{ vec2 g = abs(fract(vUv / vec2(.44, .66)) - .5); float d = abs(g.x + g.y - .5); alb *= mix(1., .62, smoothstep(.030, .018, d)); }' }) },
  /* penthouse: polished marble, smoked oak, black stone, bronze, deep green velvet */
  hall: { bake: { a: [0.66, 0.65, 0.63] }, o: (t) => ({ map: t('calacatta'), color: [0.83, 0.82, 0.80], rough: 0.125, bump: 0.15, f0: 0.05, mirror: true, pars: LINES, surface: tiles(1.6, 1.6, 0.0026, { vary: 0.05, dark: 0.55 }) }) },
  smoke: { bake: { a: [0.092, 0.066, 0.049] }, o: (t) => ({ map: t('oak'), color: [0.30, 0.312, 0.345], rough: 0.40, bump: 0.9, surface: '{ float k = vTint.a; vec4 a = texture(uMap, st + vec2(k * 9.3, k * 5.1)); alb = uColor * vTint.rgb * a.rgb * (.86 + .3 * k); }' }) },
  chevron: { bake: { a: [0.125, 0.088, 0.062] }, o: (t) => ({ map: t('oak'), color: [0.40, 0.41, 0.44], rough: 0.34, bump: 0.8, pars: LINES, surface: `{ vec2 g = vUv, aa = fwidth(vUv) + 1e-5; float W = .62, col = floor(g.x / W), x = g.x - col * W, s = mod(col, 2.) < .5 ? 1. : -1.; float v = g.y + s * x, w = .155, row = floor(v / w); float q = hash12(vec2(col, row) + 3.), k = hash12(vec2(row, col) + 11.);
      vec2 d = normalize(vec2(1., -s)), e = vec2(-d.y, d.x), s2 = vec2(dot(g, e), dot(g, d)) * uTile + vec2(q * 9.3, k * 7.1); vec4 a = texture(uMap, s2), n = texture(uNrm, s2); alb = uColor * vTint.rgb * a.rgb * mix(.80, 1.22, q); rgh = uPbr.x * n.z * 2.; ao = n.w;
      float jt = max(lineCov(gridDist(g.x, W), .002, aa.x), lineCov(gridDist(v, w), .0028, aa.x + aa.y)); alb *= mix(1., .4, jt); rgh = mix(rgh, .8, jt); }` }) },
  nerowall: { bake: { a: [0.03, 0.028, 0.026] }, o: (t) => ({ map: t('nero'), rough: 0.14, bump: 0.2, f0: 0.05, pars: LINES, surface: tiles(1.5, 3.2, 0.0024, { vary: 0.08, dark: 1.8 }) }) },
  velvet: { bake: { a: [0.022, 0.050, 0.038] }, o: (t) => ({ map: t('wool'), tile: 3.2, color: [0.062, 0.150, 0.118], rough: 0.80, bump: 0.16, sheen: 1.5 }) },
  rugnight: { bake: { a: [0.095, 0.10, 0.105] }, o: (t) => ({ map: t('wool'), tile: 1.6, color: [0.31, 0.35, 0.41], rough: 1, bump: 1.0, sheen: 0.9, surface: '{ float r = length(vUv); alb *= mix(1., 1.9, smoothstep(.022, .012, abs(r - 1.72)) + smoothstep(.022, .012, abs(r - 1.60))); }' }) },
  lacquerblack: { bake: { a: [0.012, 0.012, 0.012] }, o: () => ({ color: [0.008, 0.008, 0.0085], rough: 0.05, f0: 0.055 }) },
  /* gas flames: every quad carries its own number in the tint */
  fire: { bake: { skip: 1 }, o: () => ({ color: [0, 0, 0], rough: 1, f0: 0, twoSided: true, transparent: true, depthWrite: false, surface: `{ vec2 g = vUv; float t = uTime * 1.5 + vTint.a * 17., x = g.x * 5.; float n = vnoise(vec2(x * 1.6 + vTint.a * 9., g.y * 2.2 - t * 1.7)) * .6 + vnoise(vec2(x * 3.7, g.y * 4.6 - t * 3.1)) * .4, h = .34 + .60 * vnoise(vec2(x * .9 + vTint.a * 31., t * .8)); float y = g.y / h, b = smoothstep(1.05, .15, y + (n - .5) * 1.1) * smoothstep(.0, .10, g.y); b *= smoothstep(0., .06, g.x) * smoothstep(1., .94, g.x);
      emi = mix(vec3(7., 2.2, .45), vec3(2.6, .55, .08), smoothstep(.1, .9, y)) * b * .55; emi = mix(emi, vec3(.25, .5, 1.6), smoothstep(.16, .02, y) * .55 * b); alpha = clamp(b * 1.15, 0., .92); }`, lit: 'col = vec3(0.);' }) },
  art5: { bake: { a: [0.20, 0.19, 0.17] }, o: () => ({ rough: 0.8, art: 5 }) }, art6: { bake: { a: [0.55, 0.53, 0.47] }, o: () => ({ rough: 0.85, art: 6 }) }, art7: { bake: { a: [0.50, 0.42, 0.34] }, o: () => ({ rough: 0.85, art: 7 }) },
  art0: { bake: { a: [0.42, 0.36, 0.28] }, o: () => ({ rough: 0.85, art: 0 }) }, art1: { bake: { a: [0.30, 0.25, 0.20] }, o: () => ({ rough: 0.85, art: 1 }) }, art2: { bake: { a: [0.45, 0.41, 0.35] }, o: () => ({ rough: 0.85, art: 2 }) },
  art3: { bake: { a: [0.62, 0.56, 0.46] }, o: () => ({ rough: 0.85, art: 3 }) }, art4: { bake: { a: [0.42, 0.42, 0.37] }, o: () => ({ rough: 0.85, art: 4 }) },
};

/** distance to the glass line in plan, negative inside */
export const GLASS_SDF = {
  river: /* glsl */ `float glassDist(vec2 p){ vec2 c = vec2(6.4, 7.9), q = vec2(abs(p.x), p.y); return q.x > c.x && q.y > c.y ? length(q - c) - 3.6 : max(q.x - 10., q.y - 11.5); }`,
  crown: /* glsl */ `float glassDist(vec2 p){ vec2 c = vec2(4.7, 4.), q = vec2(abs(p.x), p.y); if (q.x > c.x && q.y > c.y) return length(q - c) - 3.; c = vec2(5.7, -8.6); if (q.x > c.x && q.y < c.y) return length(q - c) - 2.; return max(q.x - 7.7, max(q.y - 7., -10.6 - q.y)); }`,
};

export function makeMaterial(name, tex, room, light, extra = {}) {
  const d = MATS[name].o((n) => tex.get(n)), { mirror, sheen, thin, outside, art, ...o } = d;
  const defines = { INTERIOR: 1, ...(sheen ? { SHEEN: sheen.toFixed(2) } : {}), ...(thin ? { THIN: 1 } : {}), ...(outside ? { OUTSIDE: 1 } : {}), ...(o.defines || {}), ...(extra.defines || {}) };
  const map = art !== undefined ? { map: extra.art[art], nrm: extra.flat, tile: 1 } : o.map;
  return pbr({ ...o, map, name: `apt-${name}`, defines, polygonOffset: name.startsWith('rug') ? 0 : o.polygonOffset, pars: `${outside ? GLASS_SDF[extra.plan || 'river'] : ''}${o.pars || ''}`, uniforms: { ...light, ...room, ...(o.uniforms || {}), ...(extra.uniforms || {}) } });
}

import * as THREE from 'three';
import { HASH } from './glsl.js';

/*
 * Every surface is synthesised on the GPU while the page loads; no image files. A recipe describes one square tile of
 * T × T metres: albedo (linear), relief in metres, roughness (0.5 = the material's own value) and occlusion.
 * Two textures come out: map (sRGB albedo, a = mask) and nrm (normal xy, roughness, occlusion).
 */
const LIB = /* glsl */ `
precision highp float;
${HASH}
#define TAU 6.28318530718
vec2 gr(vec2 i, vec2 per, float sd){ i = mod(i, per); float a = hash12(i + sd * 3.17) * TAU; return vec2(cos(a), sin(a)); }
float pn(vec2 p, vec2 per, float sd){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  return 1.45 * mix(mix(dot(gr(i,per,sd), f), dot(gr(i+vec2(1,0),per,sd), f-vec2(1,0)), u.x), mix(dot(gr(i+vec2(0,1),per,sd), f-vec2(0,1)), dot(gr(i+vec2(1,1),per,sd), f-vec2(1,1)), u.x), u.y); }
float fb(vec2 uv, vec2 per, float sd, int n){ float a = .5, s = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * pn(uv * per, per, sd + float(i) * 13.); per *= 2.; a *= .5; } return s; }
float rdg(vec2 uv, vec2 per, float sd, int n){ float a = .5, s = 0.; for (int i = 0; i < 8; i++) { if (i >= n) break; s += a * (1. - abs(pn(uv * per, per, sd + float(i) * 13.)) * 2.); per *= 2.; a *= .5; } return s; }
vec3 wo(vec2 uv, vec2 per, float sd){ vec2 p = uv * per, i = floor(p), f = fract(p); vec3 r = vec3(9., 9., 0.);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), c = mod(i + o, per); vec2 h = hash22(c + sd * 5.3); float d = length(o + h - f);
    if (d < r.x) { r.y = r.x; r.x = d; r.z = hash12(c + sd * 9.1 + 3.); } else if (d < r.y) r.y = d; } return r; }
float sat(float x){ return clamp(x, 0., 1.); }
`;

const RECIPES = {
  limestone: [2.4, 1024, `
    vec2 q = uv + .02 * vec2(fb(uv, vec2(5), 9., 3), fb(uv, vec2(5), 19., 3));
    float big = fb(uv, vec2(3), 1., 5), mid = fb(q, vec2(6, 13), 2., 6), fine = fb(uv, vec2(90, 120), 3., 3);
    vec3 w = wo(uv, vec2(58), 4.); float fos = smoothstep(.30, .06, w.x) * step(.70, w.z);
    float pore = smoothstep(.20, .05, wo(uv, vec2(150), 5.).x) * smoothstep(.0, .3, mid + .06);
    col = vec3(.655, .604, .530) * (1. + big * .16 + mid * .17 + fine * .09);
    col = mix(col, vec3(.74, .70, .63), fos * .32); col *= 1. - pore * .34;
    h = fine * .0007 + mid * .0005 - pore * .0013; r = .5 + mid * .10 + pore * .15; ao = 1. - pore * .4;`],
  sandstone: [2.8, 1024, `
    vec2 q = uv + .07 * vec2(fb(uv, vec2(4), 9., 4), fb(uv, vec2(4), 19., 4));
    float big = fb(q, vec2(3), 1., 6), mid = fb(q + .1 * big, vec2(8), 2., 6), fine = fb(uv, vec2(110), 3., 3);
    float tr = rdg(q, vec2(5, 4), 6., 4) - .55;                        // trowelled drifts
    col = vec3(.475, .425, .355) * (1. + big * .34 + mid * .26 + tr * .18 + fine * .08);
    col = mix(col, vec3(.60, .56, .50), sat(mid * 1.6) * .35);
    h = tr * .0022 + mid * .0016 + fine * .0005; r = .5 + mid * .1; ao = 1.;`],
  walnut: [1.6, 1024, `
    float wa = fb(uv, vec2(2, 1), 1., 4), wb = fb(uv, vec2(5, 2), 7., 4);
    float x = uv.x + wa * .11 + wb * .025;
    float st = fb(vec2(x, uv.y), vec2(11, 1), 2., 6), fi = fb(vec2(x, uv.y), vec2(130, 4), 3., 3);
    float ring = sin((x * 13. + wa * 1.6) * TAU) * .5 + .5; ring = pow(ring, 1.8);
    float t = .47 + st * .50 + (ring - .4) * .15 + fi * .30;
    col = mix(vec3(.040, .0185, .0095), vec3(.118, .0590, .0300), smoothstep(.08, .55, t)); col = mix(col, vec3(.205, .112, .060), smoothstep(.52, 1.02, t));
    col *= 1. + wb * .22; col.r *= 1. + wa * .10;
    float po = smoothstep(.30, .62, pn(vec2(x * 380., uv.y * 9.), vec2(380, 9), 5.)) * smoothstep(-.1, .3, st + .1);
    col *= 1. - po * .38; h = -po * .00022 + fi * .00008; r = .5 + po * .22 - st * .08; ao = 1.;`],
  oak: [1.6, 1024, `
    float wa = fb(uv, vec2(2, 1), 11., 4), wb = fb(uv, vec2(6, 2), 17., 4);
    float x = uv.x + wa * .09 + wb * .02;
    float st = fb(vec2(x, uv.y), vec2(12, 1), 12., 6), fi = fb(vec2(x, uv.y), vec2(150, 4), 13., 3);
    float ring = pow(sin((x * 15. + wa * 1.8) * TAU) * .5 + .5, 2.4);
    float t = .5 + st * .55 + fi * .30 - ring * .20;
    col = mix(vec3(.245, .150, .080), vec3(.430, .305, .190), smoothstep(.1, .9, t)); col *= 1. + wb * .14;
    float po = smoothstep(.34, .60, pn(vec2(x * 300., uv.y * 7.), vec2(300, 7), 15.)) * (.35 + ring);
    col *= 1. - po * .34; h = -po * .0003; r = .5 + po * .15 - st * .05; ao = 1.;`],
  calacatta: [3.2, 1024, `
    vec2 d = vec2(uv.x + uv.y, uv.y * 2. - uv.x);
    vec2 w = vec2(fb(d, vec2(2), 1., 5), fb(d, vec2(2), 21., 5));
    float cl = fb(d + w * .22, vec2(3), 4., 6);
    float a = abs(pn((d + w * .30) * vec2(1, 2), vec2(1, 2), 6.)), b = abs(pn((d + w * .26) * vec2(3, 4), vec2(3, 4), 8.)), c = abs(pn((d + w * .22) * vec2(7, 9), vec2(7, 9), 12.));
    float v1 = smoothstep(.085, .0, a) * smoothstep(-.35, .25, cl + .1), v2 = smoothstep(.030, .0, b) * smoothstep(-.1, .35, cl + .08), v3 = smoothstep(.022, .0, c) * smoothstep(.02, .4, cl);
    float core = smoothstep(.022, .0, a) * smoothstep(-.35, .25, cl + .1);
    col = vec3(.805, .795, .775) * (1. + cl * .09); col = mix(col, vec3(.56, .56, .565), sat(v1 * .62 + v2 * .38 + v3 * .22));
    col = mix(col, vec3(.36, .33, .29), core * .62); col = mix(col, vec3(.62, .50, .35), v1 * (1. - core) * smoothstep(.0, .3, w.x) * .38);
    h = 0.; r = .5 + v1 * .06; ao = 1.;`],
  nero: [2.6, 1024, `
    vec2 d = vec2(uv.x + uv.y, uv.y - uv.x * 1.); vec2 w = vec2(fb(d, vec2(3), 1., 5), fb(d, vec2(3), 21., 5));
    float cl = fb(d + w * .2, vec2(4), 4., 6), a = abs(pn((d + w * .34) * 2., vec2(2), 6.)), b = abs(pn((d + w * .24) * 5., vec2(5), 8.));
    float v1 = smoothstep(.022, .0, a) * smoothstep(-.1, .3, cl), v2 = smoothstep(.016, .0, b) * smoothstep(.05, .35, cl);
    col = vec3(.0215, .0195, .0180) * (1. + cl * .8); col = mix(col, vec3(.42, .38, .32), sat(v1 * .75 + v2 * .4)); h = 0.; r = .5; ao = 1.;`],
  floorstone: [2.4, 1024, `
    vec2 q = uv + .05 * vec2(fb(uv, vec2(3), 9., 4), fb(uv, vec2(3), 19., 4));
    float big = fb(q, vec2(2), 1., 6), mid = fb(q, vec2(9, 11), 2., 6), fine = fb(uv, vec2(130), 3., 3), v = smoothstep(.03, .0, abs(pn((q + .1 * big) * 4., vec2(4), 6.))) * smoothstep(0., .35, mid + .1);
    col = vec3(.585, .530, .458) * (1. + big * .13 + mid * .13 + fine * .05); col = mix(col, vec3(.68, .64, .58), v * .30);
    h = mid * .00006 + fine * .00003; r = .5 + mid * .16 + big * .10 + fine * .06; ao = 1.;`],
  concrete: [2.4, 1024, `
    float big = fb(uv, vec2(3), 1., 6), mid = fb(uv + .04 * big, vec2(7), 2., 6), fine = fb(uv, vec2(140), 3., 3);
    vec3 w = wo(uv, vec2(46), 4.); float hole = smoothstep(.13, .07, w.x) * step(.955, w.z) + smoothstep(.10, .05, wo(uv, vec2(130), 8.).x) * step(.62, mid + .4) * .35;
    col = vec3(.375, .355, .325) * (1. + big * .30 + mid * .22 + fine * .10); col *= 1. - hole * .45;
    h = fine * .0005 + mid * .0006 - hole * .002; r = .5 + mid * .12; ao = 1. - hole * .5;`],
  plaster: [1.6, 512, `
    float mid = fb(uv, vec2(5), 2., 5), fine = fb(uv, vec2(90), 3., 4);
    col = vec3(.790, .755, .700) * (1. + mid * .035 + fine * .02); h = fine * .00022 + mid * .0003; r = .5; ao = 1.;`],
  linen: [0.36, 1024, `
    vec2 q = uv + vec2(fb(uv, vec2(5, 40), 1., 3), fb(uv, vec2(40, 5), 2., 3)) * .0024;
    vec2 k = q * 150.; vec2 id = floor(k), f = fract(k) - .5; float par = mod(id.x + id.y, 2.);
    float tx = hash12(vec2(id.x, 3.)) , ty = hash12(vec2(7., id.y));
    float wx = sqrt(max(0., 1. - pow(abs(f.x) * 2.05, 2.))) * (.8 + .4 * tx), wy = sqrt(max(0., 1. - pow(abs(f.y) * 2.05, 2.))) * (.8 + .4 * ty);
    float px = wx * (par > .5 ? .62 + .38 * cos(f.y * 3.14159) : .30), py = wy * (par < .5 ? .62 + .38 * cos(f.x * 3.14159) : .30);
    float z = max(px, py); float t = px > py ? tx : ty; float mot = fb(uv, vec2(4), 5., 5), fz = fb(uv, vec2(220), 6., 2);
    col = vec3(.640, .588, .515) * (.84 + .055 * t + .20 * z) * (1. + mot * .07 + fz * .10);
    h = z * .00042 + fz * .00008; r = .5; ao = .62 + .38 * z;`],
  boucle: [0.5, 1024, `
    vec2 q = uv + .010 * vec2(fb(uv, vec2(14), 1., 3), fb(uv, vec2(14), 2., 3));
    vec3 a = wo(q, vec2(62), 3.), b = wo(q + .37, vec2(120), 5.); float fz = fb(uv, vec2(200), 6., 3);
    float curl = sin((a.x * 9. + a.z * 6.) + atan(fz, a.x) ) * .5 + .5;
    float z = sat(1. - a.x * 1.25) * .75 + sat(1. - b.x * 1.3) * .25; z = z * (.82 + .18 * curl) + fz * .10;
    col = vec3(.690, .645, .575) * (.78 + .28 * z) * (.95 + .10 * a.z); h = z * .0020; r = .55; ao = sat(.60 + .55 * z);`],
  wool: [1.0, 1024, `
    vec2 q = uv + .004 * vec2(fb(uv, vec2(30), 1., 3), fb(uv, vec2(30), 2., 3));
    vec3 a = wo(q * vec2(1.), vec2(150, 110), 3.); float fz = fb(uv, vec2(260), 6., 2), mot = fb(uv, vec2(3), 5., 6), dr = fb(uv + .06 * mot, vec2(7, 5), 8., 5);
    float z = sat(1. - a.x * 1.2);
    col = vec3(.345, .312, .272) * (.66 + .46 * z) * (.90 + .20 * a.z) * (1. + mot * .16 + dr * .20 + fz * .14); h = z * .0022 + dr * .0016; r = .55; ao = sat(.45 + .7 * z);`],
  leather: [0.7, 1024, `
    vec2 q = uv + .012 * vec2(fb(uv, vec2(9), 1., 4), fb(uv, vec2(9), 2., 4));
    vec3 a = wo(q, vec2(95), 3.), b = wo(q, vec2(38), 5.); float cr = sat((a.y - a.x) * 2.6), cr2 = sat((b.y - b.x) * 5.), mot = fb(q, vec2(4), 7., 5), fi = fb(uv, vec2(180), 9., 2);
    float wr = smoothstep(.045, .0, abs(pn(q * vec2(9, 6) + mot, vec2(9, 6), 4.))) * smoothstep(-.1, .3, mot);
    col = vec3(.300, .128, .050) * (1. + mot * .38) * (.80 + .20 * cr) * (1. - .20 * wr); col = mix(col, vec3(.42, .21, .095), sat(mot * .9) * .35);
    h = cr * .00032 + cr2 * .00014 - wr * .0004 + fi * .00005; r = .5 + (1. - cr) * .14 - mot * .12; ao = .78 + .22 * cr;`],
  brushed: [0.6, 512, `
    float a = fb(uv, vec2(2, 220), 1., 3), b = fb(uv, vec2(5, 420), 2., 2), c = fb(uv, vec2(4), 3., 4);
    col = vec3(1.) * (.92 + a * .10 + c * .06); h = a * .00006 + b * .00005; r = .5 + a * .12 + c * .12; ao = 1.;`],
  brick: [2.4384, 1024, `
    vec2 k = uv * vec2(12., 36.); float row = floor(k.y); k.x += mod(row, 2.) * .5; vec2 id = vec2(mod(floor(k.x), 12.), row), f = fract(k);
    vec2 e = min(f, 1. - f) * vec2(.2032, .0677); float n1 = fb(uv, vec2(150), 3., 3); float ed = min(e.x, e.y) + n1 * .0022;
    float m = smoothstep(.0038, .0064, ed); float v = hash12(id + 7.), v2 = hash12(id + 31.); float mot = fb(uv, vec2(40), 5., 4), big = fb(uv, vec2(2), 9., 5);
    vec3 br = vec3(.72) * (.70 + .46 * v) * (1. + mot * .30 + n1 * .16); br *= mix(vec3(1.), vec3(.74, .70, .72), step(.86, v2)); br = mix(br, br * vec3(1.12, .98, .90), v2);
    col = mix(vec3(.60, .585, .56) * (1. + n1 * .2 + big * .2), br, m); col *= 1. + big * .18;
    h = m * .007 + n1 * .0012 + mot * .0008; r = .5; ao = .55 + .45 * smoothstep(.0, .012, ed); mask = m;`],
  asphalt: [4.0, 1024, `
    float big = fb(uv, vec2(3), 1., 6), mid = fb(uv, vec2(18), 2., 5), n1 = fb(uv, vec2(240), 3., 2); vec3 a = wo(uv, vec2(210), 4.);
    float ag = step(.62, a.z) * smoothstep(.45, .2, a.x); float ck = smoothstep(.010, .0, abs(pn(uv * 5. + mid * .22, vec2(5), 6.))) * smoothstep(.05, .3, big);
    col = vec3(.052, .051, .052) * (1. + big * .36 + mid * .22 + n1 * .3) + ag * vec3(.045, .044, .042) * hash11(a.z * 91.); col *= 1. - ck * .55;
    h = a.x * .0014 + n1 * .0006 - ck * .004; r = .5 + mid * .06; ao = 1. - ck * .4;`],
  roofing: [8.0, 1024, `
    float big = fb(uv, vec2(3), 1., 6), mid = fb(uv + .05 * big, vec2(9), 2., 6), n1 = fb(uv, vec2(200), 3., 2);
    float s = abs(fract(uv.x * 5. + .5) - .5) / 5. * 8., s2 = abs(fract(uv.y * 1. + floor(uv.x * 5.) * .37 + .5) - .5) * 8.;
    float seam = smoothstep(.035, .015, s) + smoothstep(.03, .01, s2); float pud = smoothstep(.10, .34, mid + big * .5);
    col = vec3(.455, .460, .465) * (1. + big * .22 + mid * .16 + n1 * .10); col = mix(col, col * vec3(.66, .64, .60), pud * .62); col *= 1. - seam * .22;
    h = seam * .004 + n1 * .001; r = .5 - pud * .10; ao = 1.;`],
  slabs: [3.0, 1024, `
    vec2 k = uv * 2.; vec2 id = mod(floor(k), 2.), f = fract(k); vec2 e = min(f, 1. - f) * 1.5; float j = smoothstep(.006, .013, min(e.x, e.y));
    float big = fb(uv, vec2(3), 1., 6), mid = fb(uv, vec2(12), 2., 6), n1 = fb(uv, vec2(220), 3., 2); vec3 g = wo(uv, vec2(26), 7.); float gum = smoothstep(.16, .12, g.x) * step(.90, g.z);
    col = vec3(.345, .335, .318) * (1. + (hash12(id + 3.) - .5) * .16 + big * .22 + mid * .16 + n1 * .10); col *= mix(.45, 1., j) * (1. - gum * .4);
    h = j * .004 + n1 * .0006; r = .5; ao = mix(.6, 1., j);`],
  grass: [3.0, 1024, `
    float big = fb(uv, vec2(3), 1., 5), mid = fb(uv, vec2(14), 2., 5); float b1 = fb(uv, vec2(160, 60), 3., 3), b2 = fb(uv, vec2(60, 170), 4., 3); vec3 a = wo(uv, vec2(120), 5.);
    float z = .5 + max(b1, b2) * .8; vec3 g = mix(vec3(.036, .066, .016), vec3(.115, .150, .040), sat(z + mid * .5)); g = mix(g, vec3(.17, .15, .07), smoothstep(.1, .5, big + mid * .5) * .28);
    col = g * (.8 + .4 * a.z); h = z * .02; r = .55; ao = sat(.4 + z * .7);`],
  bark: [0.9, 512, `
    vec2 q = uv + .05 * vec2(fb(uv, vec2(5, 3), 1., 4), 0.); float a = rdg(q, vec2(14, 4), 2., 5), n1 = fb(uv, vec2(60, 40), 3., 4);
    col = mix(vec3(.050, .040, .032), vec3(.185, .160, .132), sat(a * 1.5 - .45)) * (1. + n1 * .35); h = a * .016; r = .6; ao = sat(.3 + a);`],
  soil: [1.0, 512, `
    float big = fb(uv, vec2(5), 1., 5); vec3 a = wo(uv, vec2(38), 5.), b = wo(uv, vec2(90), 6.); float z = sat(1. - a.x) * .7 + sat(1. - b.x) * .3;
    col = mix(vec3(.020, .014, .010), vec3(.075, .052, .036), z * (.6 + .6 * a.z)) * (1. + big * .3); h = z * .012; r = .6; ao = sat(.25 + z);`],
  sheer: [0.24, 512, `
    vec2 k = uv * 96.; vec2 id = floor(k), f = abs(fract(k) - .5); float tx = hash12(vec2(id.x, 3.)), ty = hash12(vec2(7., id.y));
    float a = smoothstep(.36 + .1 * tx, .24, f.x), b = smoothstep(.36 + .1 * ty, .24, f.y); float z = max(a, b);
    col = vec3(.86, .83, .78) * (.9 + .1 * z); h = z * .0002; r = .6; ao = 1.; mask = .35 + .65 * z;`],
  bookcloth: [0.5, 256, `float a = fb(uv, vec2(60), 1., 4); col = vec3(1. + a * .16); h = a * .0003; r = .5; ao = 1.;`],
};

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class TexGen {
  constructor(renderer) {
    this.renderer = renderer; this.cache = {};
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.mats = {};
    for (const [name, [T, size, body]] of Object.entries(RECIPES)) {
      this.mats[name] = new THREE.ShaderMaterial({
        name: `tex-${name}`, vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, glslVersion: THREE.GLSL3,
        fragmentShader: `${LIB}
          in vec2 vUv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
          void main(){ vec2 uv = vUv; vec3 col = vec3(.5); float h = 0., r = .5, ao = 1., mask = 1.;
            ${body}
            o0 = vec4(max(col, 0.), mask); o1 = vec4(h * 1000., r, ao, 1.); }`.replace('varying vec2 vUv;', ''),
      });
      this.mats[name].vertexShader = 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    }
    this.copy = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null } }, fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }' });
    this.nrm = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { t: { value: null }, uE: { value: new THREE.Vector2() } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uE; float H(vec2 o){ return texture2D(t, fract(vUv + o * uE.x)).r * .001; }
        void main(){ float a = H(vec2(-1, -1)), b = H(vec2(0, -1)), c = H(vec2(1, -1)), d = H(vec2(-1, 0)), f = H(vec2(1, 0)), g = H(vec2(-1, 1)), h = H(vec2(0, 1)), i = H(vec2(1, 1));
          vec2 s = vec2((c + 2. * f + i) - (a + 2. * d + g), (g + 2. * h + i) - (a + 2. * b + c)) / (8. * uE.y); vec3 n = normalize(vec3(-s, 1.)); vec4 m = texture2D(t, vUv);
          gl_FragColor = vec4(n.xy * .5 + .5, clamp(m.g, 0., 1.), clamp(m.b, 0., 1.)); }` });
  }

  /** start compiling all recipes in the background */
  async compile() { for (const m of Object.values(this.mats)) { this.quad.material = m; await this.renderer.compileAsync(this.scene, this.cam); } }

  #run(mat, target) { this.quad.material = mat; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.cam); }

  /** → { map, nrm, tile } */
  get(name) {
    if (this.cache[name]) return this.cache[name];
    const [T, size] = RECIPES[name], r = this.renderer, old = r.getRenderTarget();
    const raw = new THREE.WebGLRenderTarget(size, size, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const out = (srgb) => {
      const t = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
      t.texture.anisotropy = this.aniso; return t;
    };
    const a = out(true), b = out(false);
    this.#run(this.mats[name], raw);
    this.copy.uniforms.t.value = raw.textures[0]; this.#run(this.copy, a);
    this.nrm.uniforms.t.value = raw.textures[1]; this.nrm.uniforms.uE.value.set(1 / size, T / size); this.#run(this.nrm, b);
    r.setRenderTarget(old); raw.dispose(); this.mats[name].dispose();
    return (this.cache[name] = { map: a.texture, nrm: b.texture, tile: 1 / T });
  }
}

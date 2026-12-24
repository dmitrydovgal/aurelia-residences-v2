import * as THREE from 'three';
import { pbr } from '../engine/pbr.js';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from '../engine/glsl.js';
import { U, COMMON_DEFINES } from '../engine/uniforms.js';

/** antialiased line coverage: distance to the line, line width, footprint of a pixel (all in metres) */
export const LINES = /* glsl */ `
float lineCov(float d, float w, float aa){ return clamp((w * .5 + aa * .5 - d) / aa, 0., 1.) * min(1., w / aa * 1.4); }
float gridDist(float x, float period){ return abs(fract(x / period + .5) - .5) * period; }
`;

/** stone cladding: open joints every `uJoint` metres, each slab a slightly different piece of the quarry */
const STONE = /* glsl */ `
  { vec2 g = vUv, aa = fwidth(vUv) + 1e-5; vec2 id = floor(g / uJoint);
    float q = hash12(id + vec2(FLOOR * 7., 3.));
    vec4 a = texture(uMap, st + vec2(q * 7.31, q * 3.7)), n = texture(uNrm, st + vec2(q * 7.31, q * 3.7));
    alb = uColor * vTint.rgb * a.rgb * (.93 + .14 * hash12(id + 17.)); tn.xy = (n.xy * 2. - 1.) * uPbr.z; rgh = uPbr.x * n.z * 2.; ao = n.w;
    vec2 d = vec2(gridDist(g.x, uJoint.x), gridDist(g.y, uJoint.y));
    float j = max(lineCov(d.x, uJointW, aa.x), lineCov(d.y, uJointW, aa.y));
    alb *= mix(1., .30, j); ao *= mix(1., .5, j); rgh = mix(rgh, .9, j);
    // rain and dust: soft vertical streaks under the edges
    float dirt = vnoise(vec2(g.x * 3.1, g.y * .25)) * .6 + vnoise(vec2(g.x * 9., g.y * .6)) * .4; alb *= 1. - .10 * uDirt * smoothstep(.45, .85, dirt); }
`;

export function stone(tex, { joint = [2.4, 50], jointW = 0.012, dirt = 1, color, rough = 0.62, bump = 0.9, inst = false, floors = false, name = 'stone', surface = '', ...rest } = {}) {
  return pbr({
    name, color: color || [1, 1, 1], rough, bump, map: tex, ...rest,
    defines: { ...(inst ? { INST: 1 } : {}), FLOOR: inst ? 'vInst.x' : '0.', ...(rest.defines || {}) },
    uniforms: { uJoint: { value: new THREE.Vector2(...joint) }, uJointW: { value: jointW }, uDirt: { value: dirt }, ...(rest.uniforms || {}) },
    pars: `${LINES} uniform vec2 uJoint; uniform float uJointW, uDirt; ${floors ? 'uniform float uFloorGlow[24];' : ''} ${rest.pars || ''}`,
    surface: STONE + surface,
  });
}

/* ---------------------------------------------------------------- glass ---------------------------------------------------------------- */

const GLASS_VERT = /* glsl */ `
attribute vec4 aBake; attribute vec4 color; attribute vec4 aInst;
varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; flat varying vec4 vTint; flat varying vec4 vInst;
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  vInst = aInst; vUv = uv; vBake = aBake; vTint = color;
  vec4 wp = M * vec4(position, 1.); vWp = wp.xyz; vN = normalize(mat3(M) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/** reflections of the city: two sharp captures blended like the environment (world/capture.js) */
const SHARP = /* glsl */ `
uniform samplerCube uReflA, uReflB;
vec3 sharpEnv(vec3 d){ return mix(textureLod(uReflA, d, 0.).rgb, textureLod(uReflB, d, 0.).rgb, uEnvMix); }
`;

/**
 * Window of a floor nobody is visiting. Nothing is behind it: the shader looks into a room by intersecting the view ray with the
 * room's box and reading a picture captured inside the real apartment, then adds a curtain, a column, and what the pane reflects.
 */
export function facadeGlass({ rooms, noise }) {
  return new THREE.ShaderMaterial({
    name: 'facade-glass', defines: { ...COMMON_DEFINES },
    uniforms: { ...U, uRoomA: rooms.a, uRoomB: rooms.b, uRoomC: rooms.c, uRoomOn: rooms.on, uRoomDay: rooms.day, uRoomSize: rooms.size, uNoise: { value: noise }, uBase: { value: new THREE.Vector4(19.4, 3.6, 5, 3.05) } },
    vertexShader: GLASS_VERT,
    fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}${SHARP}
      varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; flat varying vec4 vTint; flat varying vec4 vInst;
      uniform vec3 uBounce, uWarm, uRoomDay; uniform float uFloorGlow[24], uPick, uRoomOn, uRoomSize; uniform samplerCube uRoomA, uRoomB, uRoomC; uniform sampler2D uNoise; uniform vec4 uBase;
      // room boxes in floor space; w of lo: which capture, w of hi: 1 when the room faces the city (capture turned round)
      void roomBox(int id, out vec4 lo, out vec4 hi){
        if (id == 0) { lo = vec4(-9.9, 0., .2, 0.); hi = vec4(-1.3, 3.04, 11.42, 0.); }
        else if (id == 1) { lo = vec4(-1.3, 0., .2, 1.); hi = vec4(4.45, 3.04, 11.42, 0.); }
        else if (id == 2) { lo = vec4(4.6, 0., 4.6, 2.); hi = vec4(9.9, 3.04, 11.42, 0.); }
        else if (id == 3) { lo = vec4(4.6, 0., .2, 2.); hi = vec4(9.9, 3.04, 4.4, 0.); }
        else if (id == 4) { lo = vec4(-9.9, 0., -11.9, 0.); hi = vec4(-2.2, 3.04, -.2, 1.); }
        else if (id == 5) { lo = vec4(-2.2, 0., -11.9, 1.); hi = vec4(3.6, 3.04, -4.5, 1.); }
        else { lo = vec4(3.6, 0., -11.9, 2.); hi = vec4(9.9, 3.04, -.2, 1.); }
      }
      // the captured flat (Apartment.captureFacade): lamps in rgb, daylight in alpha, below zero where one looks out through another window
      vec4 roomPicture(vec3 q, float which, float lod){ return which < .5 ? textureLod(uRoomA, q, lod) : which < 1.5 ? textureLod(uRoomB, q, lod) : textureLod(uRoomC, q, lod); }
      void main(){
        vec3 V = normalize(cameraPosition - vWp), N = normalize(vN); float fl = vInst.x;
        vec3 P = vec3(vWp.x, vUv.y, vWp.z), D = -V;
        int id = int(vTint.z * 8. + .5); float seed = hash12(vec2(fl * 3.7, float(id) + 1.)), pane = vTint.x;
        vec4 lo, hi; roomBox(id, lo, hi);
        // ---- the room
        vec3 iv = 1. / (D + sign(D) * 1e-5), tA = (lo.xyz - P) * iv, tB = (hi.xyz - P) * iv, tm = max(tA, tB); float t = min(min(tm.x, tm.y), tm.z);
        vec3 hit = P + D * t, c = (lo.xyz + hi.xyz) * .5, hs = (hi.xyz - lo.xyz) * .5, q = (hit - c) / hs;
        if (hi.w > .5) q.xz = -q.xz; if (seed > .5 && id > 3) q.x = -q.x;
        vec3 cap = q * vec3(lo.w < .5 ? 4.3 : lo.w < 1.5 ? 2.9 : 2.65, 1.52, lo.w < 1.5 ? 5.6 : 3.4) - vec3(0., .08, 0.);
        float lamp = seed < .14 ? .06 : mix(.42, 1.30, hash12(vec2(seed * 91., fl))); float night = smoothstep(.10, .72, uNight), glow = uFloorGlow[int(fl + .5)];
        float lit = mix(.22, 1., night) * mix(lamp, 1.5, glow) * (1. - .55 * uPick * (1. - glow)) + glow * 2.1;   // lights go on where one points, and down elsewhere
        vec3 room, warm = vec3(1.55, .92, .44);
        vec3 day = envAt(N, ENV_MAX_LOD);
        float depthIn = max(0., dot(hit - P, -N));
        if (uRoomOn > .5) {
          vec2 px = fwidth(vWp.xz) + fwidth(vWp.y); float k = max(abs(cap.x), max(abs(cap.y), abs(cap.z))), lod = log2(max(1e-3, max(px.x, px.y)) * (1. + depthIn * .02) * uRoomSize / (2. * k)) - .35;
          vec4 c = roomPicture(cap, lo.w, max(0., lod)); room = c.rgb * vec3(1.06, 1., .90) * lit * 3.4 + max(0., c.a) * uRoomDay * .8 + max(0., -c.a) * sharpEnv(D); }
        else { // no capture yet: plain walls, a cove along the ceiling
          float k = max(max(abs(q.x), abs(q.y)), abs(q.z)); vec3 a = abs(q) / k; float cv = smoothstep(.55, 1., q.y);
          room = (a.y > .999 ? (q.y > 0. ? vec3(.62) : vec3(.40, .36, .31)) : vec3(.34, .22, .13)) * warm * lit * (.35 + cv * 1.4 + .3 * hash12(floor(q.xz * 5.))); }
        if (uRoomOn < .5) room += day * vec3(.105, .098, .088) * exp(-depthIn * .42) * (1. - .6 * night);
        // ---- concrete columns behind the rounded corners
        for (int i = 0; i < 2; i++) { vec2 cc = vec2(i == 0 ? -7.55 : 7.55, 9.05), o = P.xz - cc, d2 = D.xz; float A = dot(d2, d2), B = dot(o, d2), C = dot(o, o) - .1225, h = B * B - A * C;
          if (h > 0.) { float s = (-B - sqrt(h)) / A; if (s > 0. && s < t) { t = s; vec3 nn = vec3((o + d2 * s) / .35, 0.).xzy; room = vec3(.40, .375, .34) * (day * .42 * (.5 + .5 * dot(nn, N)) + uSunCol * max(0., dot(nn, uSunDir)) * .55 * step(.0, dot(N, uSunDir)) + warm * lit * .16 * (1. + dot(nn, -N))); } } }
        // ---- sheer curtains, 25 cm behind the glass
        { float dn = max(.05, dot(D, -N)), s = .25 / dn; vec3 h = P + D * s; float u = vUv.x + dot(D * s, normalize(cross(vec3(0., 1., 0.), N)));
          float w = vTint.w * 4., r1 = hash12(vec2(pane * 311. + fl * 17., 5.)), r2 = hash12(vec2(pane * 97. + fl * 31., 9.));
          float cover = r1 < .13 ? 1. : r1 < .46 ? .24 + .30 * r2 : 0.; bool left = r2 > .5; float x = left ? u / w : 1. - u / w;
          if (cover > 0. && s < t && h.y < 2.96) { float edge = smoothstep(cover + .015, cover - .015, x);
            float ph = u * 46. + 2.2 * sin(u * 9. + pane * 40.), f = .5 + .5 * sin(ph), g = cos(ph);
            vec3 cl = vec3(.70, .67, .61) * (day * (.20 + .17 * f) + uSunCol * max(0., dot(normalize(N + normalize(cross(vec3(0., 1., 0.), N)) * g * .7), uSunDir)) * .42 * vBake.w + warm * lit * (.20 + .12 * f));
            room = mix(room, cl, edge * (.72 + .22 * f)); } }
        room *= vec3(.74, .85, .82) * .80;                                      // body tint of the insulated unit
        // ---- reflection: every pane sits a little differently in its frame
        vec3 Tn = normalize(cross(vec3(0., 1., 0.), N)); vec2 tilt = (vec2(pane, vTint.y) - .5) * .016 + (hash22(vec2(fl, pane * 77.)) - .5) * .012;
        vec2 wav = (textureLod(uNoise, vUv * .11 + pane * 7. + fl * .13, 2.).rg - .5) * .020;
        vec3 n = normalize(N + Tn * (tilt.x + wav.x) + vec3(0., 1., 0.) * (tilt.y + wav.y)); float nv = max(dot(n, V), 1e-3);
        vec3 R = reflect(-V, n); vec3 refl = sharpEnv(R);
        // the terrace slabs above and below are part of the reflection
        { float out_ = max(1e-3, dot(R, N)), dep = vBake.x * 4., depA = vBake.y * 4.; float yo = vUv.y + R.y / out_ * depA, yu = vUv.y + R.y / out_ * dep;
          float up = smoothstep(2.96, 3.06, yo), dn = smoothstep(.12, .02, yu);
          vec3 sof = vec3(.60, .555, .485) * (envAt(vec3(0., -1., 0.), ENV_MAX_LOD) * .45 + day * .16 + uBounce * .55 + uWarm * .22 + vec3(1.5, .85, .38) * glow * .5), flo = vec3(.50, .455, .395) * (day * .45 + uSunCol * .13 * vBake.w + uWarm * .10);
          refl = mix(refl, sof, up); refl = mix(refl, flo, dn * .92); }
        float F = .052 + .948 * pow(1. - nv, 5.); F = clamp(F * 1.9 + .075, 0., 1.) * (1. - .45 * glow);  // two panes and a solar coating
        float sh = 0.; vec3 spec = vec3(0.);
        if (dot(N, uSunDir) > 0.) { sh = sunShadow(vWp, N); vec3 H = normalize(uSunDir + V); float nh = max(dot(n, H), 0.); spec = uSunCol * sh * (D_GGX(.00012, nh) * .0009 + D_GGX(.004, nh) * .012) * F * 12.; }
        // a trace of dust on the outer pane catches the low sun
        vec3 dust = vec3(.55, .50, .44) * (uSunCol * max(0., dot(N, uSunDir)) * sh * .020 + day * .010);
        vec3 col = room * (1. - F) + refl * F * vec3(.96, 1., 1.01) + spec + dust + vec3(1.9, 1.08, .46) * glow * .38;
        gl_FragColor = finalize(col, vWp, 1.);
      }`,
  });
}

/** frameless balustrades and other clear glass standing in the open */
export function clearGlass({ inst = false, name = 'clear-glass', tint = [0.80, 0.93, 0.89], joints = 1.6, top = 1.12 } = {}) {
  const m = new THREE.ShaderMaterial({
    name, defines: { ...COMMON_DEFINES, ...(inst ? { INST: 1 } : {}) }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    uniforms: { ...U, uTintG: { value: new THREE.Color().setRGB(...tint) }, uJ: { value: joints }, uTop: { value: top } },
    vertexShader: inst ? GLASS_VERT : GLASS_VERT.replace('attribute vec4 aInst;', '').replace('vInst = aInst;', 'vInst = vec4(0.);'),
    fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}${SHARP}${LINES}
      varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; flat varying vec4 vTint; flat varying vec4 vInst;
      uniform vec3 uTintG, uWarm; uniform float uJ, uTop;
      void main(){
        vec3 V = normalize(cameraPosition - vWp), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
        float id = floor(vUv.x / uJ); vec3 Tn = normalize(cross(vec3(0., 1., 0.), N));
        vec3 n = normalize(N + Tn * (hash12(vec2(id, vInst.x)) - .5) * .02 + vec3(0., 1., 0.) * (hash12(vec2(id + 9., vInst.x)) - .5) * .01);
        float nv = max(dot(n, V), 1e-3), F = clamp((.045 + .955 * pow(1. - nv, 5.)) * 1.7, 0., 1.);
        vec3 refl = sharpEnv(reflect(-V, n)); float sky = vBake.x;
        // polished edges: the green depth of the pane shows at the top and in the gaps
        vec2 aa = fwidth(vUv) + 1e-5; float e = max(lineCov(abs(vUv.y - uTop), .018, aa.y), lineCov(gridDist(vUv.x, uJ), .014, aa.x) * .8);
        vec3 edge = uTintG * vec3(.62, .82, .74) * (envAt(vec3(0., 1., 0.), 3.) * .55 * sky + uSunCol * .10 + uWarm * .10);
        float a = F + (1. - F) * (1. - uTintG.g) * .75; vec3 col = refl * F;
        float dust = .012 + .02 * vnoise(vUv * 3.); vec3 du = vec3(.5) * (uSunCol * abs(dot(N, uSunDir)) * sunShadow(vWp, N) * .25 + envAt(N, ENV_MAX_LOD) * sky); col += du * dust * (1. - F); a += dust * .5;
        col = mix(col, edge, e * .7); a = mix(a, 1., e * .7);
        vec4 o = finalize(col / max(a, 1e-3), vWp, 1.); gl_FragColor = vec4(o.rgb * a, a);
      }`,
  });
  return m;
}

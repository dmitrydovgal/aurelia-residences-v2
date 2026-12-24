import * as THREE from 'three';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from './glsl.js';
import { U, COMMON_DEFINES } from './uniforms.js';

/*
 * The one material of the world. Features are switched by defines so that all surfaces share the same light:
 *
 *   MAP        uMap (albedo, sRGB) + uNrm (normal xy, roughness, occlusion), uv in metres × uTile
 *   INTERIOR   shaded by the baked apartment light instead of the sky, reflections from a box-projected room probe
 *   LIGHTMAP   interior light from uLmA / uLmB (uv1); otherwise from the per-vertex attributes aIrrA / aIrrB
 *   MIRROR     planar reflection for polished floors
 *   SHEEN      cloth; LEAF two-sided translucent leaves; WIND; ALPHA alpha-tested
 * `pars` / `surface` are GLSL hooks: `surface` edits alb, rgh, met, ao, N (world), emi before shading.
 */
const VERT = /* glsl */ `
attribute vec4 aBake;
attribute vec4 color;
#ifdef LIGHTMAP
attribute vec2 uv1; varying vec2 vUv1;
#endif
#if defined(INTERIOR) && !defined(LIGHTMAP)
attribute vec4 aIrrA; attribute vec4 aIrrB; varying vec3 vIrrA; varying vec3 vIrrB;
#endif
#ifdef INST
attribute vec4 aInst; flat varying vec4 vInst;
#endif
varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; varying vec4 vTint;
uniform float uTime;
VPARS
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
  M = M * instanceMatrix;
  #endif
  #ifdef INST
  vInst = aInst;
  #endif
  vec3 P = position, Nn = normal;
  vUv = uv; vBake = aBake; vTint = color;
  #ifdef LIGHTMAP
  vUv1 = uv1;
  #endif
  #if defined(INTERIOR) && !defined(LIGHTMAP)
  vIrrA = aIrrA.rgb * aIrrA.rgb * 4.; vIrrB = aIrrB.rgb * aIrrB.rgb * 4.;
  #endif
  VERTEX
  vec4 wp = M * vec4(P, 1.);
  #ifdef WIND
  { vec3 o = M[3].xyz; float w = color.a; float ph = dot(o.xz, vec2(.13, .17)) + dot(P, vec3(.9, .4, .7));
    wp.xz += vec2(sin(uTime * 1.1 + ph) + .5 * sin(uTime * 2.7 + ph * 2.3), cos(uTime * .9 + ph * 1.3)) * WIND * w;
    wp.y += sin(uTime * 1.7 + ph * 1.7) * WIND * .4 * w; }
  #endif
  vWp = wp.xyz;
  vN = normalize(mat3(M) * Nn);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
varying vec3 vWp; varying vec3 vN; varying vec2 vUv; varying vec4 vBake; varying vec4 vTint;
#ifdef INST
flat varying vec4 vInst;
#endif
uniform vec3 uColor; uniform vec4 uPbr;      // roughness, metalness, normal strength, specular (F0 for dielectrics)
uniform float uTile;
#ifdef MAP
uniform sampler2D uMap, uNrm;
#endif
HEAD
#ifdef INTERIOR
uniform vec4 uLight;                          // daylight colour × level (rgb), lamps
uniform vec3 uKey;                            // where most of the light of the room comes from: gives relief to bumpy surfaces under baked light
uniform samplerCube uRoom; uniform vec3 uRoomPos, uRoomMin, uRoomMax; uniform float uRoomK;
#ifdef LIGHTMAP
varying vec2 vUv1; uniform sampler2D uLmA, uLmB;
#else
varying vec3 vIrrA; varying vec3 vIrrB;
#endif
#endif
#ifdef MIRROR
uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorK;
#endif
PARS
void main(){
  vec3 V = normalize(cameraPosition - vWp);
  vec3 N = normalize(vN);
  #ifdef TWOSIDED
  if (!gl_FrontFacing) N = -N;
  #endif
  vec3 Ng = N;
  vec3 alb = uColor * vTint.rgb; float rgh = uPbr.x, met = uPbr.y, ao = 1., f0d = uPbr.w, alpha = 1.; vec3 emi = vec3(0.); vec3 tn = vec3(0., 0., 1.);
  float sky = vBake.x, bounce = vBake.y, warm = vBake.z;
  vec2 st = vUv * uTile;
  #ifdef MAP
  { vec4 a = texture(uMap, st), n = texture(uNrm, st);
    #ifdef ALPHA
    alpha = a.a;
    #endif
    alb *= a.rgb; tn.xy = (n.xy * 2. - 1.) * uPbr.z; rgh *= n.z * 2.; ao *= n.w; }
  #endif
  SURFACE
  #ifdef ALPHA
  { float w = fwidth(alpha); alpha = clamp((alpha - ALPHA) / max(w, 1e-3) + .5, 0., 1.); if (alpha < .01) discard; }
  #endif
  if (tn.x != 0. || tn.y != 0.) { tn.z = sqrt(max(.05, 1. - dot(tn.xy, tn.xy))); N = perturb(N, vWp, vUv, tn); }
  rgh = clamp(rgh, .03, 1.);
  { vec3 dx = dFdx(N), dy = dFdy(N); float k = min(.18, .35 * (dot(dx, dx) + dot(dy, dy))); rgh = sqrt(sqrt(min(1., rgh * rgh * rgh * rgh + k))); } // specular antialiasing
  float nv = max(dot(N, V), 1e-3), a = rgh * rgh;
  vec3 f0 = mix(vec3(f0d), alb, met), dif = alb * (1. - met);
  vec3 R = reflect(-V, N); R = normalize(mix(R, N, a * a * .6));
  vec3 col = vec3(0.);

  #ifdef INTERIOR
    #ifdef LIGHTMAP
    vec3 la = texture(uLmA, vUv1).rgb, lb = texture(uLmB, vUv1).rgb; la *= la * 4.; lb *= lb * 4.;
    #else
    vec3 la = vIrrA, lb = vIrrB;
    #endif
    vec3 irr = (la * uLight.rgb + lb * uLight.w) * clamp(1. + dot(N - Ng, uKey) * 1.3, .35, 1.7);
    vec3 env;
    { vec3 r = R, inv = 1. / (abs(r) + 1e-4) * sign(r), A = (uRoomMax - vWp) * inv, B = (uRoomMin - vWp) * inv, m = max(A, B);
      float t = max(0., min(min(m.x, m.y), m.z)); vec3 hit = vWp + r * t - uRoomPos;
      env = textureLod(uRoom, hit, envLod(rgh)).rgb * uRoomK; }
    float so = clamp(pow(nv + ao, exp2(-16. * a - 1.)) - 1. + ao, 0., 1.);
    // a probe knows nothing about the shade under a sofa: scale it by how dark this point is
    so *= mix(1., smoothstep(0., .30, max(irr.r, max(irr.g, irr.b)) / max(.25, max(uLight.w, uLight.g))), .65 * smoothstep(.1, .5, rgh));
    #ifdef OUTSIDE
    { float k = smoothstep(-.006, .006, glassDist(vWp.xz)); irr = mix(irr, envAt(N, ENV_MAX_LOD) * sky + uBounce * bounce + uWarm * warm, k); env = mix(env, envAt(R, envLod(rgh)), k); }
    #endif
  #else
    vec3 irr = envAt(N, ENV_MAX_LOD) * sky + uBounce * bounce + uWarm * warm;
    vec3 env = envAt(R, envLod(rgh));
    float so = clamp(pow(nv + ao * sky, exp2(-16. * a - 1.)) - 1. + ao * sky, 0., 1.);
  #endif
  #ifdef MIRROR
  { float w = smoothstep(.55, .08, rgh) * uMirrorK;
    if (w > 0.) { vec4 q = uMirrorM * vec4(vWp, 1.); vec3 m = textureLod(uMirror, q.xy / q.w + (N.xz - Ng.xz) * .08, rgh * 7.).rgb;
      m = clamp(m, 0., .995); m = m / (1. - max(m.r, max(m.g, m.b))) / uExposure; env = mix(env, m, w); so = mix(so, 1., w); } }
  #endif

  float nl = dot(N, uSunDir);
  float sh = 0.;
  #ifdef LEAF
  float wrap = max(0., (nl + .25) / 1.25), back = max(0., -nl) ;
  sh = sunShadow(vWp, Ng) * SUNVIS;
  col += dif * uSunCol * sh * (wrap * .85 + back * .55 * vec3(1.15, 1.05, .35) + pow(max(0., dot(-V, uSunDir)), 6.) * .9 * vec3(1.1, 1., .3));
  irr += envAt(-N, ENV_MAX_LOD) * sky * .22;
  #elif defined(THIN)
  sh = sunShadow(vWp, nl > 0. ? Ng : -Ng) * SUNVIS;
  col += dif * uSunCol * sh * (max(nl, 0.) * .72 + max(-nl, 0.) * .52);
  #else
  if (nl > 0.) {
    sh = sunShadow(vWp, Ng) * SUNVIS;
    if (sh > 0.) {
      vec3 H = normalize(uSunDir + V); float nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.);
      vec3 F = F_Sch(f0, vh);
      col += uSunCol * nl * sh * (dif * (1. - F) + F * D_GGX(a * a, nh) * V_SmithFast(a, nv, nl) * AUR_PI * SPEC_K);
    }
  }
  #endif
  #ifdef SHEEN
  { float s = pow(1. - nv, 3.); col += alb * s * SHEEN * irr; col += alb * uSunCol * sh * s * SHEEN * .5; }
  #endif
  col += dif * irr * ao + env * envBrdf(f0, rgh, nv) * so;
  LIT
  col += emi;
  gl_FragColor = finalize(col, vWp, alpha);
}`;

const HEAD = `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF}
uniform vec3 uBounce, uWarm;
`;

const fill = (src, map) => Object.entries(map).reduce((s, [k, v]) => s.replace(new RegExp(`^\\s*${k}\\s*$`, 'm'), () => v), src);

/**
 * @param o.map   { map, nrm } from texgen
 * @param o.tile  scale of the texture (1 = its natural size)
 */
export function pbr(o = {}) {
  const defines = { ...COMMON_DEFINES, SUNVIS: o.sunVis || '1.', SPEC_K: o.specK || '1.', ...(o.defines || {}) };
  if (o.map) defines.MAP = 1;
  if (o.twoSided) defines.TWOSIDED = 1;
  if (o.leaf) defines.LEAF = 1;
  const uniforms = {
    ...U,
    uColor: { value: new THREE.Color().setRGB(...(o.color || [1, 1, 1])) },
    uPbr: { value: new THREE.Vector4(o.rough ?? 0.5, o.metal ?? 0, o.bump ?? 1, o.f0 ?? 0.04) },
    uTile: { value: (o.tile ?? 1) * (o.map?.tile ?? 1) },
    ...(o.map ? { uMap: { value: o.map.map }, uNrm: { value: o.map.nrm } } : {}),
    ...(o.uniforms || {}),
  };
  const m = new THREE.ShaderMaterial({
    name: o.name || 'pbr', defines, uniforms,
    vertexShader: fill(VERT, { VPARS: o.vpars || '', VERTEX: o.vertex || '' }),
    fragmentShader: fill(FRAG, { HEAD, PARS: o.pars || '', SURFACE: o.surface || '', LIT: o.lit || '' }),
    side: o.twoSided || o.leaf ? THREE.DoubleSide : THREE.FrontSide,
    transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, alphaToCoverage: !!defines.ALPHA && !o.transparent,
  });
  if (o.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.polygonOffset; m.polygonOffsetUnits = -o.polygonOffset; }
  return m;
}

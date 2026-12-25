/*
 * GLSL shared by every world material.
 *
 *  Radiometry   linear HDR in "artistic" units: noon-ish white paper ≈ 1. Exposure is applied in `finalize`.
 *  Resolve      colours leave the shader range-compressed (c / (1 + max c)), so the MSAA resolve happens on displayable
 *               values and bright sky does not eat dark window frames. post.js inverts it before bloom and tone mapping.
 *  Time of day  uEnvA / uEnvB are two prefiltered cubes (neighbouring moments of the evening) blended by uEnvMix.
 */
export const HASH = /* glsl */ `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash13(vec3 q){ q = fract(q * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
vec2 hash21(float p){ vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 hash32(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
`;

export const NOISE = /* glsl */ `
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
float vnoise3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
`;

/** uniforms + helpers available in every fragment shader of the world */
export const WORLD_PARS = /* glsl */ `
uniform float uTime, uEnvMix, uExposure, uRaw, uNight;
uniform vec3 uSunDir, uSunCol;
uniform samplerCube uEnvA, uEnvB;
uniform vec4 uHaze;                 // density at street level, scale height, start distance, max opacity
const float AUR_PI = 3.14159265359;

vec3 envAt(vec3 d, float lod){ return mix(textureLod(uEnvA, d, lod).rgb, textureLod(uEnvB, d, lod).rgb, uEnvMix); }

/** aerial perspective: distance dissolves into the blurred sky seen in the same direction, so it always matches the backdrop */
vec3 applyHaze(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 v = d / max(L, 1e-3);
  L = max(0., L - uHaze.z);
  float a = exp(-max(cameraPosition.y, 0.) / uHaze.y), b = exp(-max(wp.y, 0.) / uHaze.y), dh = wp.y - cameraPosition.y;
  float dens = abs(dh) < 1. ? .5 * (a + b) : uHaze.y * (a - b) / dh;
  float T = 1. - uHaze.w * (1. - exp(-uHaze.x * L * dens));
  vec3 hd = normalize(vec3(v.x, max(v.y, 0.) * .5 + .035, v.z));
  return col * T + envAt(hd, 3.6) * (1. - T);
}
/* One NaN in a capture of the surroundings would spread through the prefiltered cubes and put out the light of the whole world. What is undefined in GLSL
   (atan(0, 0), pow of a negative number …) differs from chip to chip, so nothing broken may leave a material. Tested on the bits: isnan() can be optimised away. */
vec3 aurSafe(vec3 c){ return clamp(mix(c, vec3(0.), equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))), 0., 2000.); }
vec3 aurEncode(vec3 c){ return c / (1. + max(c.r, max(c.g, c.b))); }
vec4 finalize(vec3 col, vec3 wp, float a){
  col = aurSafe(applyHaze(col, wp));
  return uRaw > .5 ? vec4(col, a) : vec4(aurEncode(col * uExposure), a);
}
vec4 finalizeNoHaze(vec3 col, float a){ col = aurSafe(col); return uRaw > .5 ? vec4(col, a) : vec4(aurEncode(col * uExposure), a); }
`;

/** static sun shadows: a sharp map around the tower, a wide one for the city, one for the opened apartment (engine/shadows.js) */
export const SHADOW_PARS = /* glsl */ `
uniform vec3 uShadowBias;           // x: sign of the depth bias (+1 with a reversed depth buffer)
#ifdef INTERIOR
uniform highp sampler2DShadow uShadowInt;
uniform mat4 uShadowIntM;
uniform vec4 uShadowIntTexel;       // texel uv x, y, metres / texel
#else
uniform highp sampler2DShadow uShadowNear, uShadowFar;
uniform mat4 uShadowNearM, uShadowFarM;
uniform vec4 uShadowTexel;          // near texel, far texel (uv, across), near metres / texel, far metres / texel
uniform vec2 uShadowAspect;
#endif
float aurPcf(highp sampler2DShadow m, vec3 c, vec2 t){
  float s = texture(m, c) * 1.6;
  s += texture(m, c + vec3(vec2(-1.5, -.5) * t, 0.)) + texture(m, c + vec3(vec2(.5, -1.5) * t, 0.)) + texture(m, c + vec3(vec2(1.5, .5) * t, 0.)) + texture(m, c + vec3(vec2(-.5, 1.5) * t, 0.));
  s += .7 * (texture(m, c + vec3(vec2(-2.4, 1.6) * t, 0.)) + texture(m, c + vec3(vec2(1.6, 2.4) * t, 0.)) + texture(m, c + vec3(vec2(2.4, -1.6) * t, 0.)) + texture(m, c + vec3(vec2(-1.6, -2.4) * t, 0.)));
  return s / 8.4;
}
#ifdef INTERIOR
/* the sun is half a degree wide: penumbra grows with the distance to the caster, approximated by two filter widths */
float sunShadow(vec3 wp, vec3 n){
  if (dot(uSunCol, vec3(1.)) < .002) return 0.;
  float slope = 1. - clamp(dot(n, uSunDir), 0., 1.);
  vec3 c = (uShadowIntM * vec4(wp + n * uShadowIntTexel.z * (1.4 + 2.2 * slope), 1.)).xyz;
  c.z += uShadowBias.x * .00012;
  return .5 * (aurPcf(uShadowInt, c, uShadowIntTexel.xy) + aurPcf(uShadowInt, c, uShadowIntTexel.xy * 2.3));
}
#else
float sunShadow(vec3 wp, vec3 n){
  if (dot(uSunCol, vec3(1.)) < .002) return 0.;
  float slope = 1. - clamp(dot(n, uSunDir), 0., 1.);
  vec3 c = (uShadowNearM * vec4(wp + n * uShadowTexel.z * (1.2 + 2.4 * slope), 1.)).xyz;
  vec3 e = abs(c - .5);
  if (max(e.x, e.y) < .492) return aurPcf(uShadowNear, vec3(c.xy, c.z + uShadowBias.x * .00012), uShadowTexel.x * vec2(1., uShadowAspect.x));
  c = (uShadowFarM * vec4(wp + n * uShadowTexel.w * (1. + 2. * slope), 1.)).xyz;
  e = abs(c - .5);
  if (max(e.x, e.y) < .497) return aurPcf(uShadowFar, vec3(c.xy, c.z + uShadowBias.x * .0002), uShadowTexel.y * vec2(1., uShadowAspect.y));
  return .55; // beyond the maps: the average of lit and shaded city
}
#endif
`;

/** GGX direct light + split-sum image based light */
export const BRDF = /* glsl */ `
float D_GGX(float a2, float nh){ float d = nh * nh * (a2 - 1.) + 1.; return a2 / (AUR_PI * d * d); }
float V_SmithFast(float a, float nv, float nl){ return .5 / mix(2. * nl * nv, nl + nv, a); }
vec3 F_Sch(vec3 f0, float vh){ float f = pow(1. - vh, 5.); return f + f0 * (1. - f); }
/* analytic environment BRDF (Karis / Lazarov) */
vec3 envBrdf(vec3 f0, float rough, float nv){
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
/* PMREM level for a perceptual roughness: the inverse of PMREMGenerator.lodToRoughness() */
float envLod(float rough){ return ENV_MAX_LOD * rough * (2. - rough); }
/* normal perturbed by a tangent-space normal, frame rebuilt from derivatives (no tangent attribute needed) */
vec3 perturb(vec3 N, vec3 wp, vec2 uv, vec3 t){
  vec3 q0 = dFdx(wp), q1 = dFdy(wp); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B)); float k = det > 1e-24 ? inversesqrt(det) : 0.;
  return normalize(T * (t.x * k) + B * (t.y * k) + N * t.z);
}
`;

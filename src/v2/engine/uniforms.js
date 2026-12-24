import * as THREE from 'three';

/**
 * Uniform objects shared BY REFERENCE between all world materials: changing `U.uTime.value` once per frame updates everything.
 * Spread them into a ShaderMaterial: `uniforms: { ...U, uOwn: { value } }`.
 */
export const U = {
  uTime: { value: 0 },
  uExposure: { value: 1 },
  uRaw: { value: 0 },                               // 1 while capturing environment cubes: linear output, no exposure
  uNight: { value: 0 },                             // 0 golden hour … 1 night: how much of the artificial light is on in the city
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uEnvA: { value: null },
  uEnvB: { value: null },
  uEnvMix: { value: 0 },
  uReflA: { value: null },                          // sharp captures of sky + city for window reflections (world/capture.js)
  uReflB: { value: null },
  uHaze: { value: new THREE.Vector4(0.0004, 160, 60, 1) },
  uShadowNear: { value: null },
  uShadowFar: { value: null },
  uShadowNearM: { value: new THREE.Matrix4() },
  uShadowFarM: { value: new THREE.Matrix4() },
  uShadowTexel: { value: new THREE.Vector4() },
  uShadowAspect: { value: new THREE.Vector2(1, 1) },
  uShadowBias: { value: new THREE.Vector3() },
  uShadowInt: { value: null },
  uShadowIntM: { value: new THREE.Matrix4() },
  uShadowIntTexel: { value: new THREE.Vector4() },
  uBounce: { value: new THREE.Color(0, 0, 0) },     // sunlight thrown back by lit stone; scales aBake.y
  uWarm: { value: new THREE.Color(0, 0, 0) },       // lamps and lit rooms; scales aBake.z
  uPick: { value: 0 },                               // 0 … 1: some floor is highlighted
  uFloorGlow: { value: new Float32Array(24) },      // per level: 0 … 1 highlight while the floor is hovered or opened
};

export const ENV_SIZE = 256;
export const ENV_MAX_LOD = Math.log2(ENV_SIZE) - 3; // PMREMGenerator stops at 8 px faces
export const COMMON_DEFINES = { ENV_MAX_LOD: ENV_MAX_LOD.toFixed(1) };

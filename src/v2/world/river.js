import * as THREE from 'three';
import { HASH, NOISE, WORLD_PARS, SHADOW_PARS, BRDF } from '../engine/glsl.js';
import { U, COMMON_DEFINES } from '../engine/uniforms.js';
import { GRID } from './cityplan.js';

export const WATER_LAYER = 5;       // objects drawn into the river's mirror

/** the river: long low waves, a mirrored picture of the city stretched by the ripples, and the sun's path across it */
export class River {
  constructor(engine) {
    this.engine = engine; this.y = GRID.water; this.enabled = engine.quality.water > 0;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(WATER_LAYER);
    this.uniforms = { uMir: { value: this.rt.texture }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 0 }, uNoise: { value: engine.sky.noise } };
    const g = new THREE.PlaneGeometry(14000, 1, 80, 1); g.rotateX(-Math.PI / 2); // two rows only; detail lives in the shader
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), 0, p.getZ(i) > 0 ? GRID.far : GRID.walk[1]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'river', defines: { ...COMMON_DEFINES }, uniforms: { ...U, ...this.uniforms },
      vertexShader: 'varying vec3 vWp; void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vWp = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: `${HASH}${NOISE}${WORLD_PARS}${SHADOW_PARS}${BRDF} varying vec3 vWp; uniform sampler2D uMir, uNoise; uniform mat4 uMirM; uniform float uMirK; uniform vec3 uWarm;
        void main(){
          vec3 V = cameraPosition - vWp; float dist = length(V); V /= dist; vec2 p = vWp.xz; float t = uTime;
          vec2 w = (texture(uNoise, p * vec2(.0066, .0150) + vec2(t * .0011, t * .0016)).rg - .5) * .55 + (texture(uNoise, p * vec2(.021, .052) - vec2(t * .0032, -t * .0041)).gr - .5) * .85 + (texture(uNoise, p * vec2(.083, .190) + vec2(t * .010, t * .013)).rg - .5) * .95 + (texture(uNoise, p * vec2(.31, .62) + vec2(-t * .021, t * .027)).gr - .5) * .55;
          float calm = .50 + .50 * smoothstep(.38, .62, texture(uNoise, p * vec2(.0011, .0024) + t * .0002).r); float att = 1. / (1. + dist * .0016); w *= .24 * calm * att;
          vec3 N = normalize(vec3(w.x, 1., w.y)); float nv = max(dot(N, V), .01), F = .02 + .98 * pow(1. - nv, 5.); F = min(F, .72);
          vec3 R = reflect(-V, N); R.y = abs(R.y) + .02; R = normalize(R); vec3 sky = envAt(R, 1.2 + 1.2 * smoothstep(40., 900., dist));
          if (uMirK > 0.) { vec4 q = uMirM * vec4(vWp, 1.); vec2 uv = q.xy / q.w + vec2(w.x * .10, w.y * .34) ; vec3 a = textureLod(uMir, uv, 0.).rgb, b = textureLod(uMir, uv + vec2(0., w.y * .30 + .012), 0.).rgb, c = textureLod(uMir, uv - vec2(0., w.y * .22 + .010), 0.).rgb; vec3 m = (a + b + c) / 3.; m = clamp(m, 0., .995); m = m / (1. - max(m.r, max(m.g, m.b))) / uExposure; vec2 e = smoothstep(vec2(0.), vec2(.04), uv) * smoothstep(vec2(0.), vec2(.04), 1. - uv); sky = mix(sky, m, uMirK * e.x * e.y); }
          vec3 deep = vec3(.020, .028, .026) * (envAt(vec3(0., 1., 0.), ENV_MAX_LOD) * 1.1 + uSunCol * .20); vec3 col = mix(deep, sky, F);
          vec3 H = normalize(uSunDir + V); float nh = max(dot(N, H), 0.); col += uSunCol * (D_GGX(.0018, nh) * .010 + D_GGX(.02, nh) * .012) * F * 6. * (.4 + .6 * att);
          gl_FragColor = finalize(col, vWp, 1.);
        }`,
    }));
    this.mesh.position.y = this.y; this.mesh.frustumCulled = false; this.mesh.name = 'river'; this.mesh.updateMatrixWorld(true);
    engine.scene.add(this.mesh);
    engine.onPrepass((e) => this.render(e));
  }

  /** mirrored view of everything on WATER_LAYER; skipped when the river is behind the camera or far below it */
  render(e) {
    const c = e.camera, u = this.uniforms; const dir = new THREE.Vector3(); c.getWorldDirection(dir);
    const near = c.position.z > 40 || dir.z > 0.35; this.active = this.enabled && near && c.position.y < 190 && c.position.y > this.y + 1 && this.mesh.visible && !this.suspended;
    u.uMirK.value = this.active ? 1 : 0; if (!this.active) return;
    const w = Math.max(2, Math.round(e.size.x * e.quality.water)), h = Math.max(2, Math.round(e.size.y * e.quality.water)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const m = this.cam, y = this.y, look = c.position.clone().add(dir), flip = (v) => { v.y = 2 * y - v.y; return v; };
    m.position.copy(c.position); flip(m.position); m.up.set(0, 1, 0).applyQuaternion(c.quaternion); m.up.y *= -1; m.lookAt(flip(look)); m.fov = c.fov; m.aspect = c.aspect; m.near = 1; m.far = 9000; m._reversedDepth = c._reversedDepth; m.updateProjectionMatrix(); m.projectionMatrix.elements[8] = -c.projectionMatrix.elements[8]; m.projectionMatrix.elements[9] = c.projectionMatrix.elements[9]; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.updateMatrixWorld(true);
    u.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const r = e.renderer; r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(e.scene, m);
  }
}

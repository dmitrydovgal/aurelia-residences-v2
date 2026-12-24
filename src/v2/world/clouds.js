import * as THREE from 'three';
import { HASH, WORLD_PARS } from '../engine/glsl.js';
import { COMMON_DEFINES, U } from '../engine/uniforms.js';

/*
 * The light, broken cloud around the tower in the opening shot: a real volume, marched at reduced resolution before the main pass and laid
 * over the picture. `amount` 1 → 0 thins it out while the camera comes closer; at 0 nothing is computed.
 */
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .5, 1.); }';
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2)); return g; };
const SIZE = 64;

/** tileable volume; r: billows (gradient noise swollen by cells), g: fine cells that fray the edges */
function noiseVolume(r) {
  const rt = new THREE.WebGL3DRenderTarget(SIZE, SIZE, SIZE, { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false }), t = rt.texture;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uZ: { value: 0 } }, fragmentShader: `${HASH} varying vec2 vUv; uniform float uZ;
    vec3 h3(vec3 p){ return vec3(hash13(p + .5), hash13(p + 37.3), hash13(p + 71.9)); }
    float vn(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); float v = 0.;
      for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1), w = mix(1. - f, f, o); v += hash13(mod(i + o, n) + n * 1.7) * w.x * w.y * w.z; } return v; }
    float cell(vec3 p, float n){ p *= n; vec3 i = floor(p), f = fract(p); float d = 1.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), q = g + h3(mod(i + g, n) + n * 3.1) - f; d = min(d, dot(q, q)); } return 1. - sqrt(d); }
    void main(){ vec3 p = vec3(vUv, uZ); float a = vn(p, 4.) * .5 + vn(p, 8.) * .27 + vn(p, 16.) * .15 + vn(p, 32.) * .08, w = cell(p, 4.) * .60 + cell(p, 8.) * .28 + cell(p, 16.) * .12, f = cell(p, 8.) * .55 + cell(p, 16.) * .30 + vn(p, 32.) * .15;
      gl_FragColor = vec4(clamp((a * .55 + w * .62 - .30) * 1.55, 0., 1.), clamp(f, 0., 1.), 0., 1.); }` });
  const quad = new THREE.Mesh(tri(), mat), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false;
  for (let z = 0; z < SIZE; z++) { mat.uniforms.uZ.value = (z + 0.5) / SIZE; r.setRenderTarget(rt, z); r.render(quad, cam); } r.setRenderTarget(null); mat.dispose(); quad.geometry.dispose(); return t;
}

export class Clouds {
  constructor(engine) {
    this.engine = engine; this.k = engine.quality.clouds; this.amount = 0; if (!this.k) return; const r = engine.renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.u = { uVol: { value: noiseVolume(r) }, uCamP: { value: new THREE.Vector3() }, uCamM: { value: new THREE.Matrix3() }, uLens: { value: new THREE.Vector4() }, uAmt: { value: 0 }, uFrame: { value: 0 }, uLayer: { value: new THREE.Vector2(40, 98) } };
    this.mat = new THREE.ShaderMaterial({ name: 'clouds', vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, defines: { ...COMMON_DEFINES }, uniforms: { ...U, ...this.u }, fragmentShader: `precision highp sampler3D; ${HASH} uniform vec3 uCamP; ${WORLD_PARS.replaceAll('cameraPosition', 'uCamP')}
      varying vec2 vUv; uniform sampler3D uVol; uniform mat3 uCamM; uniform vec4 uLens; uniform vec2 uLayer; uniform float uAmt, uFrame;
      // loose, sunlit scraps drifting past at half the height of the tower: the city stays visible between and through them
      float density(vec3 p, bool fine){
        float h = (p.y - uLayer.x) / (uLayer.y - uLayer.x); if (h <= 0. || h >= 1.) return 0.;
        vec3 q = vec3(p.x + uTime * 1.9, p.y * 1.25 + uTime * .25, p.z + uTime * .8) / 350.;
        float big = texture(uVol, q * vec3(.55, .3, .55) + vec3(.13, .4, .71)).r, r = length(p.xz - vec2(10., 0.));
        float cov = .80 + (big - .45) * 1.9 - .58 * exp(-r * r / 12500.) - .22 * smoothstep(400., 2400., r);   // the tower itself stands free
        cov = min(cov, .88) - (1. - uAmt) * .75; if (cov <= 0.) return 0.;
        float b = texture(uVol, q * vec3(1.35, 1.5, 1.35)).r, prof = smoothstep(0., .30, h) * (1. - smoothstep(.25, 1., h * (1.35 - .6 * big)));
        float d = b * prof - (1. - cov); if (d <= 0.) return 0.;
        if (fine) { float f = texture(uVol, q * 3.7 + vec3(uTime * .003, 0., 0.)).g, g = texture(uVol, q * 10.3 - vec3(0., uTime * .006, 0.)).g; d -= (f * .30 + g * .13) * (1. - min(1., d * 1.3)); }
        d = max(0., d); return d * d / (d + .07) * 2.5;
      }
      vec2 slab(float o, float d, float a, float b){ float i = 1. / (abs(d) < 1e-5 ? 1e-5 : d), x = (a - o) * i, y = (b - o) * i; return vec2(min(x, y), max(x, y)); }
      /* where the ray meets the tower: an eight-sided prism */
      float towerHit(vec3 o, vec3 d){ vec2 a = slab(o.x, d.x, -12.2, 12.2), b = slab(o.z, d.z, -12.4, 12.4), c = slab((o.x + o.z) * .7071, (d.x + d.z) * .7071, -14.7, 14.7), e = slab((o.x - o.z) * .7071, (d.x - d.z) * .7071, -14.7, 14.7), y = slab(o.y, d.y, 0., 81.);
        float n = max(max(max(a.x, b.x), max(c.x, e.x)), y.x), f = min(min(min(a.y, b.y), min(c.y, e.y)), y.y); return n < f && n > 0. ? n : 1e5; }
      void main(){
        vec2 ndc = vUv * 2. - 1.; vec3 D = normalize(uCamM * vec3((ndc + uLens.zw) / uLens.xy, -1.)), O = uCamP;
        vec2 s = slab(O.y, D.y, uLayer.x, uLayer.y); float a = max(s.x, 6.), b = min(s.y, min(towerHit(O, D), 4200.)); gl_FragColor = vec4(0.); if (b <= a) return;
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .61803);
        float mu = dot(D, uSunDir), ph = .62 + 1.9 * pow(max(0., .5 + .5 * mu), 7.) + .16 * (1. - mu);
        vec3 top = envAt(vec3(0., 1., 0.), 4.6) * .82 + envAt(normalize(vec3(uSunDir.x, .25, uSunDir.z)), 4.6) * .20, low = envAt(vec3(0., -1., 0.), 4.6) * .55 + top * .30;
        vec3 sum = vec3(0.); float T = 1., depth = 0., wsum = 0.; const int N = 44; float K = log(max(1.0001, b / a)), prev = a;
        for (int i = 0; i < N; i++) {
          // steps grow with distance, but never faster than the layer is thick
          float x = (float(i) + jit) / float(N), t = mix(a + (b - a) * x, a * exp(K * x), .8), dt = t - prev; prev = t; vec3 p = O + D * t; float d = density(p, true); if (d <= .002) continue;
          float lod = 1. - min(1., t / 2600.), od = 0.; vec3 L = uSunDir; od += density(p + L * 9., false) * 12.; od += density(p + L * 26., false) * 24.; od += density(p + L * 62., false) * 44.;
          float sun = exp(-od * .034) * .70 + exp(-od * .008) * .30, h = clamp((p.y - uLayer.x) / (uLayer.y - uLayer.x), 0., 1.), edge = 1. - .55 * exp(-d * 5.);
          vec3 c = uSunCol * sun * ph * .58 * edge + mix(low, top, h * .75 + .25) * (.58 + .34 * exp(-d * 1.2));
          float k = 1. - exp(-d * dt * .044); sum += T * k * c; depth += T * k * t; wsum += T * k; T *= 1. - k; if (T < .012) break;
        }
        float A = 1. - T; if (A < .003) return; vec3 c = sum / max(1e-4, wsum); c = applyHaze(c, O + D * (depth / max(1e-4, wsum))); gl_FragColor = vec4(c * A, A);
      }` });
    this.quad = new THREE.Mesh(tri(), this.mat); this.quad.frustumCulled = false; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mesh = new THREE.Mesh(tri(), new THREE.ShaderMaterial({ name: 'clouds-over', vertexShader: VERT, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, defines: { ...COMMON_DEFINES }, uniforms: { ...U, uT: { value: this.rt.texture }, uPx: { value: new THREE.Vector2() } }, fragmentShader: `${WORLD_PARS} varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx;
      void main(){ vec4 c = texture2D(uT, vUv) * 4.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture2D(uT, vUv + o * uPx * 1.5) + 2. * texture2D(uT, vUv + vec2(i < 2 ? o.y : 0., i < 2 ? 0. : o.y) * uPx * 1.5); } c /= 16.; if (c.a < .002) discard; gl_FragColor = vec4(aurEncode(c.rgb / c.a * uExposure) * c.a, c.a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 900; this.mesh.visible = false; engine.scene.add(this.mesh);
    engine.onUpdate(() => { this.mesh.visible = false; }); engine.onPrepass(() => this.render());
  }

  render() {
    if (!this.k || this.amount <= 0.004) return; const { engine: e, u } = this, c = e.camera, r = e.renderer, w = Math.max(2, Math.round(e.size.x * this.k)), h = Math.max(2, Math.round(e.size.y * this.k)), P = c.projectionMatrix.elements;
    if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.mesh.material.uniforms.uPx.value.set(1 / w, 1 / h); }
    u.uCamP.value.copy(c.position); u.uCamM.value.setFromMatrix4(c.matrixWorld); u.uLens.value.set(P[0], P[5], P[8], P[9]); u.uAmt.value = this.amount; u.uFrame.value = (u.uFrame.value + 1) % 64;
    r.setRenderTarget(this.rt); r.render(this.quad, this.cam); this.mesh.visible = true;
  }
}

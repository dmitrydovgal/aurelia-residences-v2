import * as THREE from 'three';
import { U } from './uniforms.js';

/*
 * Sun shadows are rendered once and kept: the sun of the site does not move, it only fades. Three maps:
 *   near      the tower, its podium and the street around it
 *   far       the whole city (wide and flat, the sun is low)
 *   interior  the chosen apartment, re-rendered when another floor is opened
 * Objects cast when they live on SHADOW_LAYER; `mesh.userData.depthMaterial` replaces the plain depth material (foliage, bent geometry).
 */
export const SHADOW_LAYER = 3;
export const INTERIOR_LAYER = 4;

const PLAIN = /* glsl */ `
#include <common>
void main(){ vec4 p = vec4(position, 1.);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  gl_Position = projectionMatrix * modelViewMatrix * p; }`;

export class SunShadows {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.reversed = renderer.state.buffers.depth.getReversed();
    this.plain = new THREE.ShaderMaterial({ name: 'depth', vertexShader: PLAIN, fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }', side: THREE.DoubleSide });
    const n = quality.shadow;
    this.near = this.#target(n, n);
    this.far = this.#target(n, n / 4);
    this.interior = this.#target(quality.interiorShadow, quality.interiorShadow);
    U.uShadowNear.value = this.near.rt.depthTexture;
    U.uShadowFar.value = this.far.rt.depthTexture;
    U.uShadowInt.value = this.interior.rt.depthTexture;
    U.uShadowBias.value.set(this.reversed ? 1 : -1, 0, 0);
  }

  #target(w, h) {
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType);
    depth.format = THREE.DepthFormat;
    depth.compareFunction = this.reversed ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: depth, depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    return { rt, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10) };
  }

  /** aim a map at a box of half sizes (across, up) around `centre`, seen from the sun */
  #aim(t, sun, centre, halfW, halfH, depth, matrix) {
    const c = t.cam;
    c.left = -halfW; c.right = halfW; c.top = halfH; c.bottom = -halfH; c.near = 1; c.far = depth * 2;
    c.position.copy(centre).addScaledVector(sun, depth);
    c.up.set(0, 1, 0); c.lookAt(centre); c.updateMatrixWorld(true);
    c._reversedDepth = this.reversed; c.updateProjectionMatrix();
    matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const b = this.reversed
      ? new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, 1, 0, 0, 0, 0, 1)
      : new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    matrix.premultiply(b);
  }

  #draw(scene, t, layer) {
    const r = this.renderer, swapped = [];
    t.cam.layers.set(layer);
    scene.traverse((o) => {
      if (!o.isMesh || !(o.layers.mask & (1 << layer))) return;
      swapped.push([o, o.material]);
      o.material = o.userData.depthMaterial || this.plain;
    });
    const old = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(t.rt); r.render(scene, t.cam); r.setRenderTarget(old);
    r.autoClear = auto;
    for (const [o, m] of swapped) o.material = m;
  }

  renderCity(scene, sun) {
    const nearHalf = 62;
    this.#aim(this.near, sun, new THREE.Vector3(0, 38, 2), nearHalf, 52, 260, U.uShadowNearM.value);
    this.#aim(this.far, sun, new THREE.Vector3(60, 40, -340), 980, 245, 2600, U.uShadowFarM.value);
    const a = this.near.rt, b = this.far.rt;
    U.uShadowTexel.value.set(1 / a.width, 1 / b.width, 2 * nearHalf / a.width, 2 * 980 / b.width);
    U.uShadowAspect.value.set(a.width / a.height, b.width / b.height);
    this.#draw(scene, this.near, SHADOW_LAYER);
    this.#draw(scene, this.far, SHADOW_LAYER);
  }

  /** the tower's own map again, after something on its terraces has changed */
  renderNear(scene) { this.#draw(scene, this.near, SHADOW_LAYER); }

  /** `y` is the level of the opened floor */
  renderInterior(scene, sun, y, { centre: [cx, cy, cz], half, up }) {
    this.#aim(this.interior, sun, new THREE.Vector3(cx, y + cy, cz), half, up, 60, U.uShadowIntM.value);
    U.uShadowIntTexel.value.set(1 / this.interior.rt.width, 1 / this.interior.rt.height, 2 * half / this.interior.rt.width, 0);
    this.#draw(scene, this.interior, INTERIOR_LAYER);
  }
}

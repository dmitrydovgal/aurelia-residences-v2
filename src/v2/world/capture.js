import * as THREE from 'three';
import { U } from '../engine/uniforms.js';

/** sharp cubes of what the façade sees (sky, city, river), one per key moment; window panes and balustrades reflect them */
export class Reflections {
  constructor(engine) { this.engine = engine; this.size = engine.quality.name === 'high' ? 1024 : 512; this.cubes = []; }

  capture(objects, moments = [0, 1, 2], position = new THREE.Vector3(0, 50, 0)) {
    const { engine } = this, r = engine.renderer, scene = new THREE.Scene(), parents = objects.map((o) => o.parent);
    scene.add(...objects);
    const cam = new THREE.CubeCamera(0.5, 9000, null); cam.position.copy(position);
    const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = true; U.uRaw.value = 1;
    moments.forEach((t, k) => {
      const rt = this.cubes[k] ||= new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter });
      cam.renderTarget = rt; engine.sky.apply(t, 0); engine.sky.material.uniforms.uDetail.value = 0; U.uRaw.value = 1;
      cam.updateMatrixWorld(true); cam.update(r, scene);
    });
    U.uRaw.value = 0; engine.sky.material.uniforms.uDetail.value = 1; r.setRenderTarget(old); r.autoClear = auto;
    objects.forEach((o, i) => parents[i]?.add(o));
  }

  apply(e) { const c = this.cubes; if (!c.length) return; U.uReflA.value = c[e.i].texture; U.uReflB.value = (c[e.i + 1] || c[e.i]).texture; }
}

import { Engine } from './engine/Engine.js';
import { buildWorld } from './world/index.js';
import { Experience } from './experience/Experience.js';

/** everything heavy lives behind this module: it is fetched while the preloader is already on screen */
export async function boot(canvas, { reduced, onStep, flat }) {
  const engine = new Engine(canvas), w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; engine.resize(w, h);
  const world = await buildWorld(engine, onStep, flat), exp = new Experience(engine, world, { reduced });
  exp.update(0); if (import.meta.env.DEV) { (await import('./dev.js')).installDevTools(engine, world, exp); console.log(JSON.stringify(world.log)); }
  return exp;
}

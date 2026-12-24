import * as THREE from 'three';
import { buildTower } from './tower.js';
import { buildPodium } from './podium.js';
import { buildCrown } from './crown.js';
import { planCity } from './cityplan.js';
import { buildHouses, bakeCityAO } from './buildings.js';
import { buildGround, buildRoofProps, buildTraffic, buildEmbankment } from './street.js';
import { plantCity } from './trees.js';
import { River, WATER_LAYER } from './river.js';
import { Clouds } from './clouds.js';
import { Decor } from './decor.js';
import { Reflections } from './capture.js';
import { Apartment, MIRROR_LAYER } from '../apartment/Apartment.js';
import { loadLight } from '../apartment/light.js';

export async function buildWorld(engine, step = () => {}, flat = null) {
  const light = Promise.all(['classic', 'signature', 'penthouse'].map(async (id) => [id, await loadLight(id)])), { scene } = engine, t0 = performance.now(), log = [], mark = (n) => log.push([n, Math.round(performance.now() - t0)]);
  const pause = () => new Promise((r) => setTimeout(r));
  const warm = (...o) => o.forEach((q) => engine.renderer.compile(q, engine.camera, scene)); // the driver compiles in the background while the next part is being modelled
  const rooms = { a: { value: null }, b: { value: null }, c: { value: null }, on: { value: 0 }, day: { value: new THREE.Vector3(1, 1, 1) }, size: { value: 512 } };

  const tower = buildTower(engine, rooms); mark('tower'); warm(tower.group); mark('warm'); step(0.15); await pause();
  const podium = buildPodium(engine, tower), crown = buildCrown(engine, tower, podium); mark('podium, crown'); const decor = new Decor(engine, crown); mark('terraces'); warm(podium.group, crown.group, decor.group); mark('warm'); step(0.25); await pause();

  const plan = planCity(), houses = buildHouses(engine, plan.buildings), city = new THREE.Group(); city.name = 'city';
  city.add(...houses.meshes); bakeCityAO(engine, houses); mark('houses'); warm(city); mark('warm'); step(0.4); await pause();
  const ground = buildGround(engine, houses), props = buildRoofProps(engine, plan.buildings), traffic = buildTraffic(engine), quay = buildEmbankment(engine);
  city.add(ground, props, quay); scene.add(city, traffic); mark('streets'); warm(ground, props, traffic, quay); mark('warm'); step(0.55); await pause();
  const forest = plantCity(engine, plan); scene.add(forest.group); mark('trees'); warm(forest.group); mark('warm'); step(0.7); await pause();
  const river = new River(engine); mark('river');

  // what the river mirrors: sky, houses, tower
  for (const o of [engine.sky.mesh, ...houses.meshes, tower.group, podium.group, crown.group, decor.group, quay]) o.traverse((m) => { if (!/clear/.test(m.name)) m.layers.enable(WATER_LAYER); });

  const apartment = engine.apartment = new Apartment(engine, { tower, crown, decor }, Object.fromEntries(await light), await flat); warm(...Object.values(apartment.flats).map((f) => f.group)); engine.sky.mesh.layers.enable(MIRROR_LAYER); mark('apartment'); await pause();

  engine.shadows.renderCity(scene, engine.sun); mark('shadows');
  engine.bakeEnvironments([city, forest.group]); mark('environment'); step(0.85); await pause();
  engine.reflections = new Reflections(engine); engine.reflections.capture([engine.sky.mesh, city, forest.group]); mark('reflections'); step(0.92); await pause();
  await apartment.capture(rooms, pause); mark('rooms'); const clouds = new Clouds(engine); mark('clouds'); step(1);
  return { tower, podium, crown, decor, rooms, plan, houses, ground, traffic, forest, river, clouds, city, apartment, log };
}

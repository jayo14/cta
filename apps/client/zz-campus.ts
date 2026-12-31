// Dev page: the campus alone, without people, vehicles or sound, so that it fits a small machine. Driven by tools/qa/trees.cjs. Not part of the build.
import * as THREE from 'three';
import { Renderer } from './src/render/Renderer';
import { Environment } from './src/render/Environment';
import { PROFILES } from './src/render/Profiles';
import { Physics } from './src/physics/Physics';
import { OSMWorld } from './src/world/OSMWorld';
const quality = (new URLSearchParams(location.search).get('q') ?? 'low') as 'low' | 'medium' | 'high';
const physics = new Physics(); await physics.init();
const r = new Renderer(document.body, quality), env = new Environment(r.scene, r.renderer, quality === 'low' ? 1024 : 2048); (r as any).nextCheck = 1e9;
const world = new OSMWorld(physics, r.scene, PROFILES[quality]); await world.load(() => {}); env.time = 10;
Object.assign(window, { THREE, world, env, shot: (pos: number[], look: number[], fov: number, w: number, h: number) => {
  const at = new THREE.Vector3(...(pos as [number, number, number])); r.camera.position.copy(at); r.camera.lookAt(look[0], look[1], look[2]); r.camera.fov = fov; r.camera.aspect = w / h; r.camera.updateProjectionMatrix(); r.camera.updateMatrixWorld(true);
  for (let i = 0; i < 3; i++) env.update(0.01, at); world.update?.(1, at as any, r.camera as any); world.foliage.update(1, at, true); r.exposure = env.exposure; r.render(0.016); r.render(0.016); return { ...(r.counters as any) };
}, ready: true });

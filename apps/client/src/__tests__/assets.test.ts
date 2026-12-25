import { describe, expect, it } from 'vitest';
import { CARS, filesOf, type CarId } from '../vehicles/CarModels';
import { KEKE_FAR, KEKE_FILE } from '../vehicles/KekeModel';
import index from '../../public/assets/textures/index.json';

const files = new Set(Object.keys(import.meta.glob('/public/**/*')).map((f) => f.replace('/public', '')));
const src = Object.entries(import.meta.glob('/src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).filter(([f]) => !f.includes('__tests__'));
const all = (re: RegExp) => [...new Set(src.flatMap(([, t]) => [...t.replace(/^\s*(\/\/|\/?\*).*$/gm, '').matchAll(re)].map((m) => m[1])))];
const present = (paths: string[], least: number) => { expect(paths.length).toBeGreaterThanOrEqual(least); expect(paths.filter((p) => !files.has(p))).toEqual([]); };

describe('every file the game asks for is in public/, spelled the same', () => {
  it('files named in full', () => present(all(/['"`](\/(?:assets|data)\/[^'"`$]+\.\w+)['"`]/g), 9));
  it('people', () => present([...all(/\b((?:wo)?man_[A-Z]\w*)/g).map((n) => `/assets/characters/npc/${n}.glb`), ...['male', 'female'].map((g) => `/assets/characters/protagonist/${g}.glb`)], 15));
  it('cars, at every level of detail they are drawn in', () => present((Object.keys(CARS) as CarId[]).flatMap(filesOf).map((f) => `/${f}`), 10));
  it('the campus keke', () => present([`/${KEKE_FILE}`, `/${KEKE_FAR}`], 2));
  it('sounds', () => present(all(/audio\.load\(\[([^\]]+)\]/g).flatMap((l) => [...l.matchAll(/'([\w-]+)'/g)].map((m) => `/assets/audio/${m[1]}.ogg`)), 5));
  it('surface textures', () => present(Object.entries(index as Record<string, string[]>).flatMap(([n, kinds]) => kinds.map((k) => `/assets/textures/${n}/${k}.jpg`)), 20));
  it('the data beside the animations', () => present(['/assets/anim/AnimationLibrary_Godot_Standard.bin'], 1));
});

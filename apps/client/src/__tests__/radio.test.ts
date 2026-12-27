import { describe, expect, it } from 'vitest';
import data from '../../public/data/radio.json';
import { SPEAKERS, firstStation, onAir, programme, slotAt, type Station } from '../core/Radio';
import { nameOf } from '../core/MyMusic';
import { STATION_ART } from '../ui/RadioArt';

const files = import.meta.glob('../../public/assets/radio/**/*.ogg', { query: '?url' }), stations = data.stations as Station[];
/** Real stations round Lagos and what they are on: ours are invented and stay clear of them. */
const TAKEN = [88.3, 88.5, 88.9, 89.3, 89.7, 90.1, 90.3, 90.7, 90.9, 91.3, 91.7, 92.3, 92.7, 92.9, 93.3, 93.5, 93.7, 93.9, 94.1, 94.5, 94.7, 94.9, 95.1, 95.7, 96.1, 96.5, 96.9, 97.3, 97.7, 98.1, 98.3, 98.5, 98.9, 99.1, 99.3, 99.7, 99.9, 100.5, 100.9, 101.5, 101.7, 101.9, 102.1, 102.3, 102.7, 103.1, 103.5, 103.9, 104.1, 104.5, 104.7, 105.1, 105.3, 105.5, 105.9, 106.5, 107.5];
const REAL = /mainland|lasgidi|eko|naija|beat|cool|wazobia|lagos|smooth|classic|faaji|kwenu|\bmax|city|star|metro|tungba|awoko|rock|bounce|lagoon|rhythm|inspiration/i;

describe('the car radio', () => {
  it('has eight invented stations with three songs each, all of them there', () => {
    expect(stations.map((s) => s.id)).toEqual(['lagoon', 'laststop', 'veranda', 'party', 'longsong', 'sunday', 'nightclass', 'linkroad']);
    for (const s of stations) { expect(s.songs.length, s.id).toBeGreaterThanOrEqual(3); expect(s.name).not.toMatch(REAL); expect(TAKEN).not.toContain(+s.freq); expect(+s.freq).toBeGreaterThan(87.5); expect(+s.freq).toBeLessThan(108); expect(STATION_ART[s.id]).toBeDefined();
      for (const x of [s.ident!, ...s.songs, ...s.extra]) { expect(files[`../../public/${x.file}`], x.file).toBeDefined(); expect(x.secs).toBeGreaterThan(3); expect(x.title.length).toBeGreaterThan(2); } for (const x of s.songs) expect(x.secs).toBeGreaterThan(90); }
    const titles = stations.flatMap((s) => s.songs.map((x) => x.title)); expect(new Set(titles).size).toBe(titles.length);
  });
  it('plays round and round: names itself, plays everything, fits in what people bring', () => {
    const s: Station = { ...stations[7], extra: [{ title: 'Morning show', file: 'a.ogg', secs: 40, kind: 'talk' }, { title: 'Two', file: 'b.ogg', secs: 30, kind: 'podcast' }, { title: 'Three', file: 'c.ogg', secs: 30 }, { title: 'Four', file: 'd.ogg', secs: 30 }] }, l = programme(s);
    for (const x of [...s.songs, ...s.extra]) expect(l.filter((y) => y === x).length).toBe(1); expect(l[0]).toBe(s.ident); expect(l.filter((x) => x === s.ident).length).toBeGreaterThan(1); expect(programme({ ...s, extra: [] }).filter((x) => x !== s.ident)).toEqual(s.songs);
  });
  it('goes on while nobody listens', () => { const l = [{ secs: 10 }, { secs: 100 }, { secs: 50 }] as Station['songs']; expect(onAir(l, 0)).toEqual({ i: 0, at: 0 }); expect(onAir(l, 60)).toEqual({ i: 1, at: 50 }); expect(onAir(l, 115)).toEqual({ i: 2, at: 5 }); expect(onAir(l, 160 * 7 + 12)).toEqual({ i: 1, at: 2 }); expect(onAir(l, -5)).toEqual({ i: 2, at: 45 }); expect(onAir([], 5)).toEqual({ i: 0, at: 0 }); });
  it('every vehicle starts on a station of the dial, or off, and kekes like it loud and thin', () => { const ids = [...stations.map((s) => s.id), 'off']; for (const k of Object.keys(SPEAKERS) as (keyof typeof SPEAKERS)[]) for (let i = 0; i < 40; i++) expect(ids).toContain(firstStation(k, i)); expect(new Set(Array.from({ length: 30 }, (_, i) => firstStation('saloon', i))).size).toBeGreaterThan(3); expect(SPEAKERS.keke[0]).toBeGreaterThan(SPEAKERS.suv[0]); expect(SPEAKERS.keke[1]).toBeLessThan(SPEAKERS.suv[1]); });
  it('the wheel: the first slot is on top, the next to its right', () => { expect(slotAt(0, -10, 9)).toBe(0); expect(slotAt(10, -9, 9)).toBe(1); expect(slotAt(-10, -9, 9)).toBe(8); expect([4, 5]).toContain(slotAt(0, 10, 9)); });
  it('reads title and artist out of the name of a file', () => { expect(nameOf('03. The Band - My Song.mp3')).toEqual({ artist: 'The Band', title: 'My Song' }); expect(nameOf('my_song.m4a')).toEqual({ title: 'my song' }); });
});

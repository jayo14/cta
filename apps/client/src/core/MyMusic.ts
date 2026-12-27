import type { Item, Station } from './Radio';

/** The player's own songs, kept in this browser and nowhere else. They become a station of their own in every vehicle. */
const DB = 'cta-music', STORE = 'songs';
interface Kept { name: string; secs: number; data: Blob }

function open(): Promise<IDBDatabase> { return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** 'Kizz - My Song.mp3' is title and artist, as most files are named. */
export function nameOf(file: string): { title: string; artist?: string } { const s = file.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.-]+/, '').trim(), m = s.match(/^(.+?)\s+[-–]\s+(.+)$/); return m ? { artist: m[1].trim(), title: m[2].trim() } : { title: s || 'Untitled' }; }
const length = (b: Blob) => new Promise<number>((ok) => { const a = new Audio(), u = URL.createObjectURL(b), end = (n: number) => { URL.revokeObjectURL(u); ok(n); }; a.preload = 'metadata'; a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); a.src = u; });

export async function addMusic(files: Iterable<File>) { let n = 0; for (const f of files) { const secs = await length(f); if (!secs) continue; const db = await open(); await done(db.transaction(STORE, 'readwrite').objectStore(STORE).add({ name: f.name, secs, data: f } satisfies Kept)); db.close(); n++; } return n; }
export async function clearMusic() { const db = await open(); await done(db.transaction(STORE, 'readwrite').objectStore(STORE).clear()); db.close(); }
let urls: string[] = [];
/** The station made of them. */
export async function myStation(): Promise<Station> {
  let kept: Kept[] = []; try { const db = await open(); kept = (await done(db.transaction(STORE).objectStore(STORE).getAll())) as Kept[]; db.close(); } catch { /* no storage: no station */ }
  for (const u of urls) URL.revokeObjectURL(u); urls = []; const songs: Item[] = kept.map((k) => { const file = URL.createObjectURL(k.data); urls.push(file); return { ...nameOf(k.name), file, secs: k.secs }; });
  return { id: 'mine', name: 'My Music', freq: '', about: 'Your own songs', songs, extra: [] };
}

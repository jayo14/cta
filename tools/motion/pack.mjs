/**
 * Packs the motion clips the game uses out of a copy of the Mesh2Motion library (CC0) into one small file.
 *
 *   node tools/motion/pack.mjs <mesh2motion-app folder> <list.json> <out.glb>
 *
 * The list is [{ "clip": "Kick Front", "name": "Kick_Front", "from": 0.1, "to": 0.9, "rate": 1.25, "loop": true }, ...]:
 * `clip` as in the library's manifest, `name` as the game calls it, `from`/`to` in seconds of the original, `rate` to play it
 * faster for good (their 24 frames a second made many clips a quarter too slow), `still`: take the travel out of the hips.
 * Only the 22 bones that the game's people have are kept, 30 frames a second, turns as 16-bit numbers.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const need = createRequire(join(dirname(fileURLToPath(import.meta.url)), '../../apps/client/package.json'));
const three = dirname(dirname(need.resolve('three')));
const { MeshoptDecoder } = await import(pathToFileURL(join(three, 'examples/jsm/libs/meshopt_decoder.module.js')).href);
await MeshoptDecoder.ready;

const [lib, listFile, out] = process.argv.slice(2), FPS = 30;
const manifest = JSON.parse(readFileSync(join(lib, 'static/assets/manifest.json'), 'utf8')).rigs.human.animations;
const list = listFile === 'all' ? manifest.map((a) => ({ clip: a.name, name: a.name })) : JSON.parse(readFileSync(listFile, 'utf8'));
const KEEP = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap((s) => ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'].map((b) => `${b}_${s}`))];

function open(file) {
  const b = readFileSync(join(lib, 'static/assets', file)), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(20 + n + 8);
  const views = g.bufferViews.map((v) => {
    const m = v.extensions?.EXT_meshopt_compression; if (!m) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const to = new Uint8Array(m.count * m.byteStride); MeshoptDecoder.decodeGltfBuffer(to, m.count, m.byteStride, bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength), m.mode, m.filter ?? 'NONE'); return to;
  });
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], raw = views[a.bufferView], wide = { 5120: 1, 5122: 2, 5126: 4 }[a.componentType], step = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? size * wide;
    const d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), o = new Float32Array(a.count * size);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < size; c++) { const at = (a.byteOffset ?? 0) + k * step + c * wide; o[k * size + c] = wide === 4 ? d.getFloat32(at, true) : wide === 2 ? Math.max(-1, d.getInt16(at, true) / 32767) : Math.max(-1, d.getInt8(at) / 127); }
    return { o, size, count: a.count };
  };
  return { g, read };
}
/** value of one track at time t */
function sample(track, t) {
  const { times, values, size, step } = track; let i = 0; while (i < times.length - 1 && times[i + 1] <= t) i++;
  const j = Math.min(i + 1, times.length - 1), k = step || j === i ? 0 : Math.min(1, Math.max(0, (t - times[i]) / (times[j] - times[i]))), a = values.subarray(i * size, i * size + size), b = values.subarray(j * size, j * size + size);
  const flip = size === 4 && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, v = Array.from(a, (x, c) => x + (flip * b[c] - x) * k);
  if (size === 4) { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); } return v;
}

const chunks = []; let bytes = 0; const views = [], accessors = [], animations = [];
const push = (typed, extra) => { const pad = (4 - (bytes % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); bytes += pad; } views.push({ buffer: 0, byteOffset: bytes, byteLength: typed.byteLength }); chunks.push(Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength)); bytes += typed.byteLength; accessors.push({ bufferView: views.length - 1, ...extra }); return accessors.length - 1; };

const { g: rig } = open('human/skeleton.glb'), names = rig.nodes.map((n) => n.name), parentOf = (i) => rig.nodes.findIndex((n) => n.children?.includes(i));
const nodes = KEEP.map((name) => { const n = rig.nodes[names.indexOf(name)]; return { name, ...(n.translation ? { translation: n.translation } : {}), ...(n.rotation ? { rotation: n.rotation } : {}) }; });
KEEP.forEach((name, i) => { let p = parentOf(names.indexOf(name)); while (p >= 0 && !KEEP.includes(names[p])) p = parentOf(p); if (p >= 0) (nodes[KEEP.indexOf(names[p])].children ??= []).push(i); });

for (const item of list) {
  const entry = manifest.find((a) => a.name === item.clip); if (!entry) { console.log('no such clip:', item.clip); continue; }
  const { g, read } = open(entry.file), an = g.animations[0], tracks = new Map();
  for (const c of an.channels) {
    const name = g.nodes[c.target.node].name; if (!KEEP.includes(name) || c.target.path === 'scale') continue;
    const s = an.samplers[c.sampler], t = read(s.input), v = read(s.output); tracks.set(`${name}.${c.target.path}`, { times: t.o, values: v.o, size: v.size, step: s.interpolation === 'STEP' });
  }
  const end = Math.max(...[...tracks.values()].map((t) => t.times.at(-1))), from = item.from ?? 0, to = Math.min(item.to ?? end, end), rate = item.rate ?? 1, secs = (to - from) / rate, n = Math.max(2, Math.round(secs * FPS) + 1);
  const times = Float32Array.from({ length: n }, (_, i) => (i / (n - 1)) * secs), at = push(times, { componentType: 5126, count: n, type: 'SCALAR', min: [0], max: [times[n - 1]] }), channels = [], samplers = [];
  const add = (name, path, acc) => { samplers.push({ input: at, output: acc, interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: KEEP.indexOf(name), path } }); };
  for (const name of KEEP) {
    const r = tracks.get(`${name}.rotation`);
    if (r && name !== 'root') { const q = new Int16Array(n * 4); let last = null; for (let i = 0; i < n; i++) { let v = sample(r, from + times[i] * rate); if (last && v.reduce((s, x, c) => s + x * last[c], 0) < 0) v = v.map((x) => -x); last = v; for (let c = 0; c < 4; c++) q[i * 4 + c] = Math.round(v[c] * 32767); } add(name, 'rotation', push(q, { componentType: 5122, normalized: true, count: n, type: 'VEC4' })); }
  }
  // all travel, the root's and the hips', goes into the hips: pelvis in the root's space plus where the root has gone
  const p = tracks.get('pelvis.translation'), root = tracks.get('root.translation'), hip = new Float32Array(n * 3), home = root ? sample(root, from) : [0, 0, 0], first = p ? sample(p, from) : nodes[1].translation, last = p ? sample(p, to) : first;
  for (let i = 0; i < n; i++) {
    const t = from + times[i] * rate, v = p ? sample(p, t) : [...nodes[1].translation], w = root ? sample(root, t) : home, d = [w[0] - home[0], w[1] - home[1], w[2] - home[2]];
    // the root is turned a quarter about x: its own axes are x, -z, y of the world
    v[0] += d[0]; v[1] -= d[2]; v[2] += d[1];
    if (item.still) { const k = i / (n - 1); v[0] -= (last[0] - first[0]) * k; v[1] -= (last[1] - first[1]) * k; }
    hip.set(v, i * 3);
  }
  add('pelvis', 'translation', push(hip, { componentType: 5126, count: n, type: 'VEC3' }));
  animations.push({ name: item.name, channels, samplers });
}
const gltf = { asset: { version: '2.0', generator: 'tools/motion/pack.mjs from Mesh2Motion (CC0)' }, scene: 0, scenes: [{ nodes: [0] }], nodes, skins: [{ joints: KEEP.map((_, i) => i) }], animations, accessors, bufferViews: views, buffers: [{ byteLength: bytes }] };
let json = Buffer.from(JSON.stringify(gltf)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]); let bin = Buffer.concat(chunks); bin = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); const mid = Buffer.alloc(8); mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4);
writeFileSync(out, Buffer.concat([head, json, mid, bin])); console.log(`${animations.length} clips, ${Math.round((28 + json.length + bin.length) / 1024)} kB → ${out}`);

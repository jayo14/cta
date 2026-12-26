import * as THREE from 'three';
import { loadGLTF } from '../core/Assets';
import type { LaptopKind } from '../gameplay/Wardrobe';
import { gather, finishes } from './Bags';

/** Laptops at their real sizes (.claude/skills/luigi/laptops): shut inside a bag, or open on a desk. */
export interface LaptopModel { base: THREE.BufferGeometry; lid: THREE.BufferGeometry; closed: THREE.BufferGeometry; hinge: THREE.Vector3; screen: THREE.Box3; w: number; d: number; h: number }
const models = new Map<LaptopKind, Promise<LaptopModel | null>>();
/** aluminium shells take the metal finish; the black one is a soft plastic */
const finish = (kind: LaptopKind) => (part: string) => ((part === 'body' || part === 'deck') && kind !== 'tinka' ? 2 : 1);

export function loadLaptop(kind: LaptopKind) {
  let p = models.get(kind);
  if (!p) { p = loadGLTF(`/assets/laptops/${kind}.glb`).then((g) => {
    if (!g) return null;
    g.scene.updateMatrixWorld(true);
    const get = (n: string) => gather(g.scene.getObjectByName(n)!, finish(kind)), hinge = g.scene.getObjectByName('lid')!.getWorldPosition(new THREE.Vector3());
    const screen = new THREE.Box3(); g.scene.getObjectByName('lid')!.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name.startsWith('screen')) screen.expandByObject(m, true); });
    const closed = get('closed'), size = new THREE.Box3().setFromBufferAttribute(closed.attributes.position as THREE.BufferAttribute).getSize(new THREE.Vector3());
    screen.min.sub(hinge); screen.max.sub(hinge);
    return { base: get('base'), lid: get('lid').translate(-hinge.x, -hinge.y, -hinge.z), closed, hinge, screen, w: size.x, h: size.y, d: size.z };
  }); models.set(kind, p); }
  return p;
}

/** How a shut laptop stands in the tote: on its short side, so the end of it shows above the mouth. Bag space, mouth at y = 0. */
export function inTote(m: LaptopModel) {
  const up = m.w / 2 - 0.232, g = m.closed.clone();
  // its width stands up, its depth runs along the bag, its lid faces out
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)).setPosition(-m.h / 2, 0, 0));
  return g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.07).setPosition(0.002, up, 0.012));
}

/** On a desk, in use. The user sits at +Z; `open` is the angle of the lid in degrees. */
export function openLaptop(m: LaptopModel, kind: LaptopKind, open = 108) {
  const g = new THREE.Group(), base = new THREE.Mesh(m.base, finishes()), lid = new THREE.Mesh(m.lid, finishes());
  lid.position.copy(m.hinge); lid.rotation.x = -THREE.MathUtils.degToRad(open); base.castShadow = lid.castShadow = base.receiveShadow = lid.receiveShadow = true; g.add(base, lid);
  const s = m.screen, w = s.max.x - s.min.x, h = s.max.z - s.min.z, tex = desktop(kind);
  // the glass faces down when shut, with its top edge towards the user
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.35, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.85 }));
  face.position.set((s.min.x + s.max.x) / 2, s.min.y - 0.0004, (s.min.z + s.max.z) / 2); face.rotation.x = Math.PI / 2; lid.add(face);
  g.name = `laptop_${kind}`; return g;
}

/** A plain desktop of our own with a report open on it. */
function desktop(kind: LaptopKind) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 480; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 768, 480), pal = { mango: ['#f08a24', '#7a2e8e'], elite: ['#0f5fae', '#0a2238'], tinka: ['#2b2f36', '#0d0f12'] }[kind]; g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); x.fillStyle = g; x.fillRect(0, 0, 768, 480);
  x.fillStyle = 'rgba(15,17,22,.8)'; x.fillRect(0, 452, 768, 28); for (let i = 0; i < 7; i++) { x.fillStyle = ['#e9c46a', '#2a9d8f', '#e76f51', '#f4f4f4', '#457b9d', '#8ac926', '#b5179e'][i]; x.fillRect(284 + i * 30, 457, 18, 18); }
  x.fillStyle = '#eef0f3'; x.fillRect(150, 34, 470, 396); x.fillStyle = '#2f5d9b'; x.fillRect(150, 34, 470, 26); x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText('GST 111 assignment (final final 2)', 160, 52);
  x.fillStyle = '#fff'; x.fillRect(200, 76, 370, 354); x.fillStyle = '#22252b'; x.font = 'bold 17px serif'; x.fillText('Communication in English', 232, 112); x.fillStyle = '#8b9099'; for (let i = 0; i < 15; i++) x.fillRect(232, 132 + i * 19, i % 5 === 4 ? 170 : 300 - (i * 37) % 26, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

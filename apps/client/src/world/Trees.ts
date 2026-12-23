import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../core/math';
import type { Foliage, FoliageRanges } from './Foliage';

/** Leaf-cluster card texture: many small leaves in varied greens on transparent background. */
function leafTexture(seed: number) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(seed);
  for (let i = 0; i < 420; i++) {
    const x = S / 2 + (r() - 0.5) * S * 0.9 * Math.sqrt(r()), y = S / 2 + (r() - 0.5) * S * 0.9 * Math.sqrt(r());
    const ang = r() * Math.PI * 2, len = 10 + r() * 12;
    const l = 22 + r() * 22, h = 85 + r() * 30;
    g.fillStyle = `hsl(${h},${38 + r() * 25}%,${l}%)`;
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath(); g.ellipse(0, 0, len, len * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function barkTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#5b4a3c'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '30,24,18' : '140,125,105'},${0.15 + Math.random() * 0.25})`;
    g.fillRect(Math.random() * 64, Math.random() * 256, 2 + Math.random() * 3, 20 + Math.random() * 60);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A branch as a tapered cylinder from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * A broad shade tree (almond / umbrella style, common on Nigerian campuses).
 * Returns wood + foliage geometries; foliage is alpha-tested leaf cards with normals pointing out of the crown.
 */
export function shadeTreeGeometry(seed: number) {
  const r = rng(seed);
  const height = 4.2 + r() * 1.6, crownR = 3.6 + r() * 1.8, crownH = 2.4 + r() * 1.0;
  const wood: THREE.BufferGeometry[] = [];
  const top = new THREE.Vector3((r() - 0.5) * 0.6, height, (r() - 0.5) * 0.6);
  wood.push(limb(new THREE.Vector3(0, 0, 0), top, 0.32, 0.2));
  const crownCentre = new THREE.Vector3(top.x, height + crownH * 0.45, top.z);
  const tips: THREE.Vector3[] = [];
  const nb = 4 + Math.floor(r() * 3);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + r() * 0.6;
    const tip = new THREE.Vector3(top.x + Math.cos(a) * crownR * 0.65, height + 0.8 + r() * 1.2, top.z + Math.sin(a) * crownR * 0.65);
    wood.push(limb(top.clone().setY(height - 0.6 - r() * 0.8), tip, 0.16, 0.05));
    tips.push(tip);
  }
  const cards: THREE.BufferGeometry[] = [];
  const nCards = 70;
  for (let i = 0; i < nCards; i++) {
    // points on a flattened ellipsoid, denser toward the skin
    const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rad = 0.55 + 0.45 * Math.cbrt(r());
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * crownR * rad, Math.cos(v) * crownH * 0.5 * rad, Math.sin(v) * Math.sin(u) * crownR * rad).add(crownCentre);
    const size = 1.6 + r() * 1.2;
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(r() * Math.PI); g.rotateY(r() * Math.PI); g.rotateZ(r() * Math.PI);
    g.translate(p.x, p.y, p.z);
    // crown-shaped normals make the cards light like one soft volume
    const pos = g.attributes.position, nor = g.attributes.normal;
    for (let k = 0; k < pos.count; k++) {
      const n = new THREE.Vector3(pos.getX(k) - crownCentre.x, (pos.getY(k) - crownCentre.y) * 1.6, pos.getZ(k) - crownCentre.z).normalize();
      nor.setXYZ(k, n.x, n.y, n.z);
    }
    cards.push(g);
  }
  // an opaque inner core so the crown never looks hollow
  const core = new THREE.IcosahedronGeometry(1, 1);
  core.scale(crownR * 0.7, crownH * 0.4, crownR * 0.7); core.translate(crownCentre.x, crownCentre.y, crownCentre.z);
  core.deleteAttribute('uv'); core.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(core.attributes.position.count * 2).fill(0.5), 2));
  const woodGeo = mergeGeometries(wood.map((g) => g.toNonIndexed()));
  const leafGeo = mergeGeometries(cards.map((g) => g.toNonIndexed()));
  const coreGeo = core.toNonIndexed();
  return { woodGeo, leafGeo, coreGeo, crownR };
}

export function treeMaterials() {
  return {
    wood: new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 }),
    leaves: new THREE.MeshStandardMaterial({ map: leafTexture(5), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 }),
    core: new THREE.MeshStandardMaterial({ color: 0x23361b, roughness: 1 }),
  };
}

/** Instanced shade trees: three shape variants spread over the given transforms, distance-LODed. */
export function buildShadeTrees(mats4: THREE.Matrix4[], foliage: Foliage, ranges: FoliageRanges) {
  const M = treeMaterials();
  const variants = [11, 23, 37].map(shadeTreeGeometry);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e4a22, roughness: 1, flatShading: true });
  variants.forEach((v, vi) => {
    const mine = mats4.filter((_, i) => i % variants.length === vi);
    if (!mine.length) return;
    v.leafGeo.computeBoundingBox();
    const b = v.leafGeo.boundingBox!, size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const crown = new THREE.IcosahedronGeometry(0.5, 0); crown.scale(size.x * 0.9, size.y * 0.85, size.z * 0.9); crown.translate(c.x, c.y, c.z);
    const trunk = new THREE.CylinderGeometry(0.22, 0.3, b.min.y + 0.5, 5, 1, true); trunk.translate(0, (b.min.y + 0.5) / 2, 0);
    foliage.add(
      [{ geo: v.woodGeo, mat: M.wood }, { geo: v.leafGeo, mat: M.leaves }, { geo: v.coreGeo, mat: M.core, cast: false }],
      [{ geo: crown, mat: crownMat }, { geo: trunk, mat: M.wood }],
      mine, ranges,
    );
  });
}

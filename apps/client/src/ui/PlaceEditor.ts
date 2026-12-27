import * as THREE from 'three';
import { pointInPolygon } from '../core/math';
import { WALL_STYLES } from '../world/Textures';
import type { Building } from '../world/OSMWorld';
import type { Region, RegionData } from '../world/Regions';

/** Where label edits are kept between reloads until they are exported into campus-places.json. */
export const PLACES_STORAGE_KEY = 'cta.places.overrides';
/** the same for the names of areas (campus-regions.json), by id */
export const REGIONS_STORAGE_KEY = 'cta.regions.names';

export interface PlaceOverride { name?: string; role?: string; floors?: number; style?: string; delete?: boolean }

const ROLES = ['', 'senate', 'library', 'faculty', 'ict', 'lecture', 'hall', 'cafeteria', 'health', 'hostel', 'admin', 'staff', 'union', 'school', 'farm', 'security', 'site', 'construction', 'shop', 'worship', 'other'];

export function loadOverrides(): Record<string, PlaceOverride> {
  try { return JSON.parse(localStorage.getItem(PLACES_STORAGE_KEY) || '{}'); } catch { return {}; }
}

export function loadRegionNames(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(REGIONS_STORAGE_KEY) || '{}'); } catch { return {}; }
}
/** The areas with corrected names; a name somebody put right counts as known. */
export function renameRegions(data: RegionData, names: Record<string, string>): RegionData {
  const put = (r: Region): Region => (names[r.id] ? { ...r, name: names[r.id], sure: 'known' } : r);
  return { ...data, regions: data.regions.map(put), town: data.town.map(put) };
}

/** Merge saved overrides into the shipped labels. An override with no fields left removes the label. */
export function applyOverrides<T extends { name: string; role: string; floors?: number; style?: string }>(
  base: Record<string, T>, over: Record<string, PlaceOverride>): Record<string, T> {
  const out: Record<string, T> = { ...base };
  for (const [id, o] of Object.entries(over)) {
    if (o.delete) { delete out[id]; continue; }
    const cur = out[id] ?? ({ name: '', role: '' } as T);
    out[id] = { ...cur, ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) } as T;
  }
  return out;
}

/**
 * `?placeedit`: walk or drive around campus, aim at a building and press B to name it, set its role,
 * floors and facade style, or to rename the area you stand in. Edits are saved in this browser and applied on reload;
 * "Export" downloads a complete campus-places.json (or campus-regions.json) to commit. This is how a student who knows the campus fixes the labels.
 */
export class PlaceEditor {
  private el = document.createElement('div');
  private hint = document.createElement('div');
  private outline?: THREE.LineLoop;
  private sel?: Building;
  private area?: Region;
  private ray = new THREE.Raycaster();

  constructor(
    private scene: THREE.Scene, private camera: THREE.Camera, private pickRoot: THREE.Object3D,
    private buildings: Building[], private places: Record<string, { name: string; role: string; floors?: number; style?: string }>,
    private extras: Record<string, unknown>, private regions: RegionData, private here: () => Region,
  ) {
    Object.assign(this.hint.style, {
      position: 'fixed', left: '12px', bottom: '12px', zIndex: '60', font: '12px/1.4 monospace', color: '#fff',
      background: 'rgba(0,0,0,0.55)', padding: '6px 9px', borderRadius: '4px', pointerEvents: 'none',
    });
    this.hint.textContent = 'PLACE EDIT: aim at a building and press B';
    Object.assign(this.el.style, {
      position: 'fixed', right: '16px', top: '16px', width: '320px', zIndex: '61', font: '13px/1.5 system-ui, sans-serif',
      color: '#111', background: 'rgba(255,255,255,0.96)', padding: '12px 14px', borderRadius: '8px',
      boxShadow: '0 4px 18px rgba(0,0,0,0.35)', display: 'none',
    });
    document.body.append(this.hint, this.el);
  }

  /** Building under the screen centre (the crosshair). */
  pick(): Building | undefined {
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.ray.intersectObject(this.pickRoot, true);
    for (const h of hits) {
      if (!h.object.visible) continue;
      const { x, z } = h.point;
      const b = this.buildings.find((bb) => {
        const d = Math.hypot(bb.center[0] - x, bb.center[1] - z);
        if (d > Math.sqrt(bb.area) * 2 + 10) return false;
        return pointInPolygon(x, z, bb.pts) || bb.pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.8);
      });
      if (b) return b;
      if (h.distance > 400) break;
    }
    return undefined;
  }

  get open() { return this.el.style.display !== 'none'; }

  select(b: Building) {
    this.sel = b;
    this.outline?.removeFromParent();
    const pts = b.pts.map(([x, z]) => new THREE.Vector3(x, b.height + 0.6, z));
    this.outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffd400, depthTest: false }));
    this.outline.renderOrder = 999;
    this.scene.add(this.outline);
    const cur = this.places[String(b.id)] ?? { name: '', role: '' }, area = this.area = this.here();
    const styles = ['', ...Object.keys(WALL_STYLES)];
    const opt = (list: string[], v: string | undefined) => list.map((o) => `<option value="${o}" ${o === (v ?? '') ? 'selected' : ''}>${o || '(auto)'}</option>`).join('');
    this.el.innerHTML = `
      <div style="font-weight:700;margin-bottom:4px">Building ${String(b.id).slice(0, 24)}</div>
      <div style="color:#555;font-size:12px;margin-bottom:8px">${b.source === 'ob' ? 'Open Buildings footprint (detected)' : 'OpenStreetMap footprint'} · ${Math.round(b.area)} m² · ${b.inCampus ? 'on campus' : 'off campus'}</div>
      <label>Name<br><input data-pef="name" style="width:100%" value="${(cur.name ?? '').replace(/"/g, '&quot;')}" placeholder="e.g. COLLEGE OF ENGINEERING"></label>
      <div style="display:flex;gap:8px;margin-top:6px">
        <label style="flex:1">Role<br><select data-pef="role" style="width:100%">${opt(ROLES, cur.role)}</select></label>
        <label style="width:70px">Floors<br><input data-pef="floors" type="number" min="1" max="12" style="width:100%" value="${cur.floors ?? ''}"></label>
      </div>
      <label style="display:block;margin-top:6px">Facade style<br><select data-pef="style" style="width:100%">${opt(styles, cur.style)}</select></label>
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
        <button data-pe="save">Save</button><button data-pe="clear">Remove label</button>
        <button data-pe="export">Export JSON</button><button data-pe="close">Close</button>
      </div>
      <label style="display:block;margin-top:12px;border-top:1px solid #ddd;padding-top:8px">Name of the area you stand in<br><input data-pef="area" style="width:100%" value="${area.name.replace(/"/g, '&quot;')}"></label>
      <div style="display:flex;gap:6px;margin-top:6px"><button data-pe="area">Save area name</button><button data-pe="areas">Export areas</button></div>
      <div data-pemsg style="color:#166534;font-size:12px;margin-top:6px"></div>`;
    this.el.style.display = 'block';
    document.exitPointerLock?.();
    this.el.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => this.action(btn.dataset.pe!)));
    // keep game keys from firing while typing
    this.el.addEventListener('keydown', (e) => e.stopPropagation());
  }

  private action(a: string) {
    const msg = this.el.querySelector('[data-pemsg]') as HTMLElement;
    if (a === 'close') { this.close(); return; }
    if (a === 'area' && this.area) {
      const names = loadRegionNames(), name = (this.el.querySelector('[data-pef="area"]') as HTMLInputElement).value.trim(); if (!name) return;
      names[this.area.id] = name; this.area.name = name; localStorage.setItem(REGIONS_STORAGE_KEY, JSON.stringify(names)); msg.textContent = `This area is now called ${name}. Reload to see it on the map.`; return;
    }
    if (a === 'areas') { this.download(renameRegions(this.regions, loadRegionNames()), 'campus-regions.json'); msg.textContent = 'Downloaded campus-regions.json. Copy it to apps/client/public/data/.'; return; }
    if (a === 'export') { this.export(); msg.textContent = 'Downloaded campus-places.json. Copy it to apps/client/public/data/.'; return; }
    if (!this.sel) return;
    const id = String(this.sel.id), over = loadOverrides();
    if (a === 'clear') { over[id] = { delete: true }; delete this.places[id]; }
    else {
      const f = (k: string) => (this.el.querySelector(`[data-pef="${k}"]`) as HTMLInputElement).value.trim();
      const o: PlaceOverride = { name: f('name').toUpperCase(), role: f('role'), style: f('style') || undefined, floors: f('floors') ? +f('floors') : undefined };
      over[id] = o;
      this.places[id] = { ...(this.places[id] ?? { name: '', role: '' }), ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) } as never;
    }
    localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify(over));
    msg.textContent = `Saved (${Object.keys(over).length} edits in this browser). Reload to see it in the world.`;
  }

  export() {
    this.download({ ...this.extras, buildings: this.places }, 'campus-places.json');
  }

  private download(data: unknown, name: string) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  close() {
    this.el.style.display = 'none';
    this.outline?.removeFromParent(); this.outline = undefined; this.sel = undefined;
  }

  /** Call each frame with whether B was pressed. Returns true while the form has focus (pause input). */
  update(pressedB: boolean) {
    if (pressedB) {
      const b = this.pick();
      if (b) this.select(b);
      else this.hint.textContent = 'PLACE EDIT: no building under the crosshair; get closer and press B';
    }
    return this.open;
  }
}

import { describe, it, expect, vi } from 'vitest';

describe('MaterialLibrary', () => {
  it('returns a shared procedural material per surface and variant', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    vi.doMock('../world/Textures', async () => {
      const THREE = await import('three');
      const t = () => new THREE.DataTexture(new Uint8Array(4), 1, 1);
      return { paverTexture: t, lateriteTexture: t, plasterTexture: t, asphaltTexture: t };
    });
    const { MaterialLibrary } = await import('../render/MaterialLibrary');
    const lib = new MaterialLibrary('/x');
    const a = lib.get('pavers'), b = lib.get('pavers'), c = lib.get('pavers', { polygonOffset: true }, 'decal');
    expect(a).toBe(b); expect(c).not.toBe(a); expect(c.polygonOffset).toBe(true);
    expect(a.map!.repeat.x).toBeCloseTo(0.5); // one 2 m tile per 2 m of UV
    expect(() => lib.get('nope')).toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(lib.upgraded.size).toBe(0);
  });
});

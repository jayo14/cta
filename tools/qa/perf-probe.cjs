// Usage: node perfmem.cjs <quality> <hour>. Counts what the live scene holds: draw calls, triangles, unique textures
// (with estimated GPU bytes: w*h*4 with mipmaps x4/3), unique geometries (CPU attribute bytes). Read after a frame.
const { chromium } = require('playwright');
const PORT = process.env.PORT || '4173'; // set PORT to test another build
const [q = 'medium', hour = '11'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(`http://localhost:${PORT}/?autostart&gender=male&q=${q}`);
  for (let i = 0; i < 240; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => !!(window.game && window.game.frames > 40))) break; }
  await p.evaluate((h) => { const g = window.game; g.env.secondsPerHour = 1e9; g.env.time = h; g.hud.helpVisible = false; }, Number(hour));
  await p.waitForTimeout(4000);
  const r = await p.evaluate(() => {
    const g = window.game, info = g.r.renderer.info;
    const texs = new Map(), geos = new Map(); let objs = 0, meshes = 0, lights = 0, shadowCasters = 0;
    g.scene.traverse((o) => {
      objs++;
      if (o.isLight) lights++;
      if (o.isMesh) { meshes++; if (o.castShadow) shadowCasters++; }
      if (o.geometry && !geos.has(o.geometry)) {
        let bytes = 0; for (const k in o.geometry.attributes) bytes += o.geometry.attributes[k].array.byteLength;
        if (o.geometry.index) bytes += o.geometry.index.array.byteLength;
        geos.set(o.geometry, bytes);
      }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) if (m) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image && !texs.has(t)) {
        const w = t.image.width || 0, h = t.image.height || 0; texs.set(t, w * h * 4 * (4 / 3)); } }
    });
    let texBytes = 0; for (const v of texs.values()) texBytes += v;
    let geoBytes = 0; for (const v of geos.values()) geoBytes += v;
    return { quality: g.quality ?? null, objects: objs, meshes, lights, shadowCasters,
      drawCalls: info.render.calls, triangles: info.render.triangles,
      glTextures: info.memory.textures, glGeometries: info.memory.geometries,
      uniqueTextures: texs.size, textureGpuMB: +(texBytes / 1048576).toFixed(1),
      uniqueGeometries: geos.size, geometryCpuMB: +(geoBytes / 1048576).toFixed(1),
      composerPasses: g.r.composer.passes.length, bloom: !!g.r.hasBloom, ao: !!g.r.ao, aoDisabled: g.r.aoDisabled, bloomDisabled: g.r.bloomDisabled };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();

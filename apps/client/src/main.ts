import * as THREE from 'three';
import { Game } from './core/Game';
import type { Quality } from './render/Renderer';
import { clearSave, loadSave } from './gameplay/Save';
import { Settings } from './core/Settings';
import { Front } from './ui/Front';
import { Pad } from './core/Gamepad';
// One type system for the whole UI: Barlow Condensed for display text and numbers, Inter for everything else.
// Both are self-hosted (OFL-1.1) so the HUD looks the same on every machine.
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';

/** The largest files the campus needs, fetched into the browser's cache while the studio logo plays. */
const EARLY = ['anim/AnimationLibrary_Godot_Standard.gltf', 'anim/AnimationLibrary_Godot_Standard.bin', 'people/people.json', 'people/body_male.bin', 'people/body_female.bin', 'people/rig_male.glb', 'people/rig_female.glb', 'people/prints.webp',
  'vehicles/highlander.glb', 'vehicles/highlander08.glb', 'vehicles/camry_big_daddy.glb', 'vehicles/keke.glb', 'vehicles/korope.glb', 'audio/ambience.ogg', 'audio/loading.ogg', 'audio/mission-passed.ogg'];
const settings = new Settings();
const pad = new Pad(() => settings.values); pad.start(); // before the game, so that each picture has the pad as it is now
const urlQ = new URLSearchParams(location.search).get('q') as Quality | null;
const validQ = urlQ === 'low' || urlQ === 'medium' || urlQ === 'high' ? urlQ : null;

async function start() {
  const params = new URLSearchParams(location.search);
  const front = new Front(settings);
  const progress = (t: string) => front.progress(t);
  front.loading(!params.has('autostart'));
  // the logo gets the page to itself; meanwhile the largest files come down, so the wait is not wasted
  if (!params.has('autostart')) for (const f of EARLY) void fetch(`/assets/${f}`).then((r) => r.arrayBuffer()).catch(() => {});
  await front.opened();
  const game = new Game(document.getElementById('app')!, validQ ?? settings.get('quality'), settings);
  game.urlQuality = validQ;
  game.playOpening = !params.has('autostart') || params.has('opening');
  game.usePad(pad);
  (window as any).game = game; (window as any).pad = pad;
  (window as any).THREE = THREE;
  try {
    // the campus comes first, so that nothing has to load between choosing a lead and the opening scene
    await game.loadWorld(progress);
    if (params.has('autostart')) {
      await game.loadLead(params.get('gender') === 'female' ? 'female' : 'male');
      front.stopMusic(); // autostart never started it; belt and braces
      front.el.remove();
    } else {
      progress('Dare and Favour are on their way…');
      await game.preloadLeads();
      await front.started();
      const choice = await front.choose(loadSave());
      if (!choice.save) clearSave();
      await front.leave(async () => { await game.loadLead(choice.gender); if (choice.save) game.applySave(choice.save); });
    }
  } catch (e) {
    console.error(e);
    front.fail((e as Error).message);
    return;
  }
  game.start();
  if (params.has('bench')) game.startBenchmark();
}

start();

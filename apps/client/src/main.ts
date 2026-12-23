import * as THREE from 'three';
import { Game } from './core/Game';
import type { Quality } from './render/Renderer';
import { clearSave, loadSave, type SaveData } from './gameplay/Save';
import { Settings } from './core/Settings';
import { SettingsPanel } from './ui/SettingsPanel';
import { startTips } from './ui/LoadingTips';
// One type system for the whole UI: Barlow Condensed for display text and numbers, Inter for everything else.
// Both are self-hosted (OFL-1.1) so the HUD looks the same on every machine.
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';

const settings = new Settings();
const urlQ = new URLSearchParams(location.search).get('q') as Quality | null;
const validQ = urlQ === 'low' || urlQ === 'medium' || urlQ === 'high' ? urlQ : null;

const fill = document.getElementById('loading-fill')!;
const text = document.getElementById('loading-text')!;
let pct = 0;
const progress = (t: string) => {
  pct = Math.min(95, pct + 8);
  fill.style.width = pct + '%';
  text.textContent = t;
};

interface Choice { gender: 'male' | 'female'; quality: Quality; save?: SaveData }

function showMenu(): Promise<Choice> {
  const saved = loadSave();
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.innerHTML = `
    <div class="logo">CTA</div>
    <div class="sub">CAMPUS THEFT AUTO · LASUSTECH, IKORODU</div>
    ${saved ? `<div class="choose"><button data-continue="1" class="primary">Continue · ₦${saved.money.toLocaleString()}</button></div>
    <div class="sub">or start a new game (overwrites your save)</div>` : ''}
    <div class="choose">
      <button data-g="male">Play as the guy</button>
      <button data-g="female">Play as the babe</button>
    </div>
    <div class="choose"><button data-settings="1">Settings</button></div>
    <div class="note">Map data © OpenStreetMap contributors (ODbL); extra building footprints from Google Open Buildings (ODbL). Characters &amp; animations: Quaternius (CC0). Props &amp; sounds: Kenney (CC0).</div>`;
  document.body.appendChild(menu);
  menu.style.display = 'flex';
  return new Promise((resolve) => {
    menu.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        if ((b as HTMLElement).dataset.settings) { new SettingsPanel(settings, () => {}).open(menu); return; }
        const quality = validQ ?? settings.get('quality');
        menu.remove();
        if ((b as HTMLElement).dataset.continue && saved) { resolve({ gender: saved.gender, quality, save: saved }); return; }
        clearSave();
        resolve({ gender: (b as HTMLElement).dataset.g as 'male' | 'female', quality });
      }),
    );
  });
}

async function start() {
  const params = new URLSearchParams(location.search);
  document.getElementById('loading')!.style.display = 'none';
  const choice: Choice = params.has('autostart')
    ? { gender: (params.get('gender') as 'male' | 'female') || 'male', quality: validQ ?? settings.get('quality') }
    : await showMenu();
  document.getElementById('loading')!.style.display = 'flex';
  const tips = startTips(document.getElementById('loading-tip')!);
  const game = new Game(document.getElementById('app')!, choice.quality, settings);
  game.urlQuality = validQ;
  game.playOpening = !params.has('autostart') || params.has('opening');
  (window as any).game = game;
  (window as any).THREE = THREE;
  try {
    await game.load(choice.gender, progress);
  } catch (e) {
    console.error(e);
    text.textContent = 'Failed to load: ' + (e as Error).message;
    return;
  }
  if (choice.save) game.applySave(choice.save);
  fill.style.width = '100%';
  tips.stop();
  document.getElementById('loading')!.style.display = 'none';
  game.start();
  if (params.has('bench')) game.startBenchmark();
}

start();

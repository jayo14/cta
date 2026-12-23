import * as THREE from 'three';
import { Game } from './core/Game';
import type { Quality } from './render/Renderer';
import { clearSave, loadSave, type SaveData } from './gameplay/Save';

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
  const q = (new URLSearchParams(location.search).get('q') as Quality) || 'medium';
  menu.innerHTML = `
    <div class="logo">CTA</div>
    <div class="sub">CAMPUS THEFT AUTO · LASUSTECH, IKORODU</div>
    ${saved ? `<div class="choose"><button data-continue="1" class="primary">Continue · ₦${saved.money.toLocaleString()}</button></div>
    <div class="sub">or start a new game (overwrites your save)</div>` : ''}
    <div class="choose">
      <button data-g="male">Play as the guy</button>
      <button data-g="female">Play as the babe</button>
    </div>
    <div class="note">Graphics: <select id="q">
      <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
      <br/>Map data © OpenStreetMap contributors (ODbL); extra building footprints from Google Open Buildings (ODbL). Characters &amp; animations: Quaternius (CC0). Props &amp; sounds: Kenney (CC0).</div>`;
  document.body.appendChild(menu);
  menu.style.display = 'flex';
  (menu.querySelector('#q') as HTMLSelectElement).value = q;
  return new Promise((resolve) => {
    menu.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        const quality = (menu.querySelector('#q') as HTMLSelectElement).value as Quality;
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
    ? { gender: (params.get('gender') as 'male' | 'female') || 'male', quality: (params.get('q') as Quality) || 'medium' }
    : await showMenu();
  document.getElementById('loading')!.style.display = 'flex';
  const game = new Game(document.getElementById('app')!, choice.quality);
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
  document.getElementById('loading')!.style.display = 'none';
  game.start();
  if (params.has('bench')) game.startBenchmark();
}

start();

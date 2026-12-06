import { GameSimulation } from './simulation.js';
import { GameRenderer } from './renderer.js';
import { GameUI } from './ui.js';
import { MultiplayerClient } from './network.js';

const canvas = document.getElementById('game-canvas');
const radarCanvas = document.getElementById('radar-canvas');

const sim = new GameSimulation();
const renderer = new GameRenderer(canvas, radarCanvas);
const ui = new GameUI(sim, renderer);
const mp = new MultiplayerClient(sim);
sim.onBeaconSent = (kind, x, y) => mp.sendBeacon(kind, x, y);
sim.onChatSent = (text) => mp.sendChat(text);
sim.onEmoteSent = (emoji) => mp.sendEmote(emoji);
sim.onRaidSummon = () => mp.sendSummonRaid();
sim.onBossHit = (bossId, damage) => mp.sendBossHit(bossId, damage);
mp.start();

renderer.resize();
window.addEventListener('resize', () => renderer.resize());

// Canvas click-to-nudge target or waypoint
canvas.addEventListener('click', (e) => {
  if (sim.docked) return;
  const worldPos = renderer.screenToWorld(e.clientX, e.clientY);
  sim.handleWorldClick(worldPos.x, worldPos.y);
});

// Hover feedback on asteroids & ships
canvas.addEventListener('mousemove', (e) => {
  if (sim.docked) return;
  const worldPos = renderer.screenToWorld(e.clientX, e.clientY);
  sim.updateHover(worldPos.x, worldPos.y);
  canvas.style.cursor = sim.hoverEntity ? 'pointer' : 'crosshair';
});

// Mouse wheel smooth zoom
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    renderer.adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
  },
  { passive: false }
);

// Periodic autosave
setInterval(() => sim.saveProfile(), 10000);

// Main 60fps loop
let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  sim.update(dt);
  renderer.render(sim, dt);
  ui.updateHUD();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

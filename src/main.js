import { createPanel } from './panel.js';
import { createWardrobe } from './wardrobe.js';
const query = new URLSearchParams(location.search).get('map');
// Dokunmatikte yürüme düğmesi yok: telefon eski siper oyununu açar. ?map=trench|forest|convoy eski haritalardır.
const free = query ? query === 'bridge' || query === 'world' : !matchMedia('(pointer: coarse)').matches;
const create = free ? (await import('./roam.js')).createRoam : (await import('./game.js')).createGame;

const STEP = 1 / 30; // en uzun adım: takılan karede asker siperin içinden atlamasın
const root = document.querySelector('#hud');
try {
  const game = window.__game = create(document.querySelector('canvas'), root);
  const wardrobe = createWardrobe(game);
  const panel = createPanel(game,document.querySelector('canvas'),wardrobe);
  const intro = document.querySelector('#intro');
  if (free) document.querySelector('#keys').innerHTML = '<b>W A S D</b> Yürü　 <b>Shift</b> Koş　 <b>Space</b> Sipere geç　 <b>Sağ tuş</b> Nişan　 <b>C</b> Çömel　 <b>1 2 3</b> Tüfek, RPG, dron　 <b>R</b> Şarjör değiştir　 <b>V basılı</b> Şarjöre bak　 <b>G</b> El bombası　 <b>T</b> Fener　 <b>M</b> Harita　 <b>P</b> Saha ayarları';
  document.querySelector('#location').textContent = game.map.name.toLocaleUpperCase('tr');
  document.querySelector('#start').textContent = matchMedia('(pointer:coarse)').matches ? 'Başlamak için dokun' : 'Başlamak için tıkla';
  let last = 0, frame = 0;
  const loop = (now) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(STEP, Math.max(0, (now - last) / 1000));
    const ms = now - last;
    last = now;
    if (wardrobe.active) {
      wardrobe.draw();
      return;
    }
    const tuning = panel(now);
    if (!game.held && !tuning) game.update(dt);
    intro.hidden = game.phase !== 'title' || tuning; // test sayfası kareyi dondurabilir
    game.draw();
    if (game.phase === 'play') game.render.pace(ms);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  };
  document.addEventListener('visibilitychange', run);
  addEventListener('resize', game.resize);
  run();
} catch (error) {
  console.error(error);
  root.innerHTML = '<div class="card on"><p>Oyun açılamadı.</p><p class="small">Tarayıcının WebGL 2 desteği açık olmalı.</p></div>';
}

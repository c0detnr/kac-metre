import { createGame } from './game.js';

const STEP = 1 / 30; // en uzun adım: takılan karede asker siperin içinden atlamasın
const root = document.querySelector('#hud');
try {
  const game = window.__game = createGame(document.querySelector('canvas'), root);
  let last = 0, frame = 0;
  const loop = (now) => {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(STEP, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.held) game.update(dt); // test sayfası kareyi dondurabilir
    game.draw();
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

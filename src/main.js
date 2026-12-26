import { createPanel } from './panel.js';
import { createWardrobe } from './wardrobe.js';
import { createMenu } from './menu.js';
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
  const menu = createMenu(game, document.querySelector('canvas'), free);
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
    game.draw();
    menu(game.phase === 'title' ? 'title' : game.paused ? 'pause' : null, tuning); // çizimden sonra: hedef köşesi bu karenin kamerasını okur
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
  root.innerHTML = '<div class="card on"><p>The game couldn’t start.</p><p class="small">Your browser needs WebGL 2 turned on.</p></div>';
}

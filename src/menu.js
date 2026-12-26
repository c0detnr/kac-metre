import { Vector3 } from 'three';

// Ana menü ve duraklatma menüsü aynı satırları paylaşır. Ana menüde arka plan oyuncuyu izleyen dronun yayınıdır:
// kamerayı oyun kurar, burası yazıları ve hedef köşesini çizer. Duraklatınca arkada oyunun donmuş karesi kalır.
const ROAM = {
  Movement: { 'W A S D': 'Move', Shift: 'Sprint', Space: 'Take cover', C: 'Crouch' },
  Weapon: { 'Right mouse': 'Aim', 'Left mouse': 'Fire', '1 2': 'Rifle, RPG', R: 'Reload', 'Hold V': 'Check magazine' },
  Gear: { 3: 'Drone', G: 'Grenade', E: 'Throw grenade back', T: 'Flashlight, tank', M: 'Map' },
};
const TRENCH = { Controls: { 'Right mouse': 'Stand and aim', 'Quick right click': 'Optic', 'Left mouse': 'Fire', 'A D': 'Change cover', R: 'Reload', E: 'Take, throw back', 'Hold F': 'Bandage' } };
const LOCK = 620; // hedef köşesi kilitlenirken geçen süre (ms), field.css ile aynı
const BEND = 1.1; // shortcut: yayının mercek bükülmesi kadrajın bu bölgesinde sabit sayılır, kamera açısı değişirse yeniden ölç

/** Her karede menu(mode, covered) ile çağrılır. mode: 'title' | 'pause' | null; covered: üstünde panel açık. */
export function createMenu(game, canvas, free) {
  const intro = document.querySelector('#intro'), get = (id) => intro.querySelector('#' + id);
  const nav = intro.querySelector('nav'), keys = get('keys'), target = get('target'), enter = get('enter'), quit = get('quit');
  const rows = [...nav.querySelectorAll('button')], head = new Vector3(), foot = new Vector3();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  let mode = null, last = enter, locked = false;

  keys.querySelector('div').innerHTML = Object.entries(free ? ROAM : TRENCH).map(([name, list]) =>
    `<section><h2>${name}</h2><dl>${Object.entries(list).map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join('')}</dl></section>`).join('');

  function help(on) {
    keys.hidden = !on; nav.hidden = on;
    (on ? get('back') : get('help')).focus();
  }
  /** Fare kilidi. Esc'den hemen sonra tarayıcı bir süre reddeder, o yüzden birkaç kez denenir; olmazsa oyun kilitsiz sürer. */
  function grab(tries = 4) {
    if (touch || game.paused || document.pointerLockElement) return;
    canvas.requestPointerLock?.()?.catch?.(() => { if (tries) setTimeout(grab, 450, tries - 1); });
  }
  function start() {
    if (locked) return;
    locked = true;
    game.audio.unlock();
    grab();
    canvas.focus({ preventScroll: true });
    document.body.classList.add('locked');
    setTimeout(() => {
      document.body.classList.remove('locked');
      locked = false;
      if (game.phase === 'title') game.begin();
    }, still ? 0 : LOCK);
  }
  function resume() {
    game.setPaused(false);
    canvas.focus({ preventScroll: true });
    grab();
  }
  enter.onclick = () => (mode === 'pause' ? resume() : start());
  get('help').onclick = () => help(true);
  get('back').onclick = () => help(false);
  quit.onclick = game.home;

  // Kilit alınamadıysa Esc kilidi bırakamaz, duraklatmayı burası yapar
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.pointerLockElement) game.setPaused(true); });
  for (const e of ['pointerup', 'keydown']) intro.addEventListener(e, () => { if (mode === 'title') game.audio.unlock(); }); // menünün ardında rüzgâr
  intro.addEventListener('focusin', (e) => { if (rows.includes(e.target)) last = e.target; });
  intro.addEventListener('pointerover', (e) => e.target.closest('button')?.focus());
  intro.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) e.preventDefault(); }); // boşluğa tıklamak odağı düşürmesin
  intro.addEventListener('keydown', (e) => {
    e.stopPropagation(); // Enter ve Space oyuna "başla" diye gitmesin
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && !nav.hidden) {
      e.preventDefault();
      const shown = rows.filter((b) => b.offsetParent);
      shown[(shown.indexOf(last) + step + shown.length) % shown.length].focus();
    } else if (e.key === 'Escape' && !keys.hidden) help(false);
  });

  /** Askerin ekrandaki yeri: hedef köşesi oraya oturur, kilitlenince görüntü oraya yaklaşır. */
  function aim() {
    const { camera } = game.render, { x, y, z } = game.me;
    const tall = Math.max(...game.soldier.joints.map((p) => p.y)) + 0.05; // çömelik ya da ayakta
    head.set(x, y + tall, z).project(camera); foot.set(x, y - 0.12, z).project(camera);
    const px = (v) => (v.x * BEND + 1) / 2 * innerWidth, py = (v) => (1 - v.y * BEND) / 2 * innerHeight;
    const high = Math.max(60, py(foot) - py(head)), cx = (px(head) + px(foot)) / 2, cy = (py(head) + py(foot)) / 2;
    target.style.cssText = `left:${cx}px;top:${cy}px;width:${high * 0.8}px;height:${high * 1.15}px`;
    canvas.style.transformOrigin = `${cx}px ${cy}px`;
  }

  function change(next) {
    mode = next;
    game.audio.menu(!!mode);
    if (!mode) return;
    const halt = mode === 'pause';
    intro.classList.toggle('halt', halt);
    intro.setAttribute('aria-label', halt ? 'Paused' : 'Main menu');
    enter.textContent = halt ? 'Resume' : 'Deploy';
    get('paused').hidden = quit.hidden = !halt;
    target.hidden = halt || !free; // eski haritalarda dron kamerası yok
    get('location').textContent = halt && game.map.region ? game.map.region.name : game.map.name;
    keys.hidden = true; nav.hidden = false; last = enter;
  }

  return (next, covered) => {
    const changed = next !== mode, visible = !!next && !covered;
    if (changed) change(next);
    if (visible && mode === 'title' && !locked) aim();
    if (!changed && intro.hidden === !visible) return;
    intro.hidden = !visible;
    if (visible) (nav.hidden ? get('back') : last).focus({ preventScroll: true });
  };
}

import { Vector3 } from 'three';

// Açılış menüsü: oyuncuyu izleyen dronun yayını. Kamerayı oyun kurar, burası yazıları ve hedef köşesini çizer.
const ROAM = {
  Hareket: { 'W A S D': 'Yürü', Shift: 'Koş', Space: 'Sipere geç', C: 'Çömel' },
  Silah: { 'Sağ tuş': 'Nişan al', 'Sol tuş': 'Ateş et', '1 2': 'Tüfek, RPG', R: 'Şarjör değiştir', 'V basılı': 'Şarjöre bak' },
  Ekipman: { 3: 'Dron', G: 'El bombası', T: 'Fener', M: 'Harita', P: 'Saha ayarları' },
};
const TRENCH = { Kontroller: { 'Sağ tuş': 'Omuzla', 'Kısa tık': 'Optik', 'A D': 'Siper değiştir', P: 'Saha ayarları' } };
const LOCK = 620; // hedef köşesi kilitlenirken geçen süre (ms), field.css ile aynı
const BEND = 1.1; // shortcut: yayının mercek bükülmesi kadrajın bu bölgesinde sabit sayılır, kamera açısı değişirse yeniden ölç

/** visible her karede verilir; menü görününce odak kaldığı satıra döner. */
export function createMenu(game, canvas, free) {
  const intro = document.querySelector('#intro'), get = (id) => intro.querySelector('#' + id);
  const nav = intro.querySelector('nav'), keys = get('keys'), target = get('target');
  const rows = [...nav.querySelectorAll('button')], head = new Vector3(), foot = new Vector3();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = rows[0], locked = false;

  get('location').textContent = game.map.name.toLocaleUpperCase('tr');
  if (!free) { rows[0].textContent = 'Cepheye gir'; target.hidden = true; } // bu haritalarda atlayış ve dron kamerası yok
  keys.querySelector('div').innerHTML = Object.entries(free ? ROAM : TRENCH).map(([name, list]) =>
    `<section><h2>${name}</h2><dl>${Object.entries(list).map(([key, what]) => `<dt>${key}</dt><dd>${what}</dd>`).join('')}</dl></section>`).join('');

  function help(on) {
    keys.hidden = !on; nav.hidden = on;
    (on ? get('back') : get('help')).focus();
  }
  function start() {
    if (locked) return;
    locked = true;
    game.audio.unlock();
    // Kilit ancak tıklamanın içinde istenebilir; reddedilirse oyun kilitsiz sürer
    if (!matchMedia('(pointer: coarse)').matches) canvas.requestPointerLock?.()?.catch?.(() => {});
    canvas.focus({ preventScroll: true });
    document.body.classList.add('locked');
    setTimeout(() => {
      document.body.classList.remove('locked');
      if (game.phase === 'title') game.begin();
    }, still ? 0 : LOCK);
  }
  rows[0].onclick = start;
  get('help').onclick = () => help(true);
  get('back').onclick = () => help(false);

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

  return (visible) => {
    if (visible && !locked) aim();
    if (intro.hidden === !visible) return;
    intro.hidden = !visible;
    if (visible) (nav.hidden ? get('back') : last).focus({ preventScroll: true });
  };
}

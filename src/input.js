// Dokunmatik, fare ve klavye tek yoldan. Hareket ayrımı saf (createGestures), DOM bağı ayrı (bindInput).

const SWIPE_TIME = 0.24; // kaydırma sayılması için süre (sn)
const SWIPE = { touch: 38, mouse: 95 }; // px. Fare hızlı nişan alırken kayar: daha uzun ister ve ancak bırakınca sayılır
const STILL = 14; // bu kadar kımıldayan parmak kaydırıyor olabilir, tetik süre dolana kadar bekler
const SETTLE = 0.1; // kımıldamayan parmak bu kadar sonra ateş sayılır; asker zaten bu sırada doğrulur
const OWED = 0.7; // kısa dokunuş da bir mermi atar; doğrulma bu süreye sığar

export function createGestures() {
  const events = [];
  const aim = { x: 0, y: 0 };
  const down = new Map();
  let main = null, owed = -1;

  function swipe(p, x, y) {
    const dx = x - p.x0, dy = y - p.y0;
    if (Math.hypot(dx, dy) < SWIPE[p.type]) return null;
    if (dx > 0 && Math.abs(dy) < dx * 0.8) return 'dash';
    return dy > 0 && Math.abs(dx) < dy * 0.8 ? 'prone' : null;
  }
  function take(id, p, name) {
    p.spent = true;
    if (main === id) main = null;
    events.push(name);
  }
  return {
    aim, events,
    down(id, x, y, t, type = 'touch') {
      down.set(id, { x0: x, y0: y, t0: t, moved: 0, spent: false, type: type === 'mouse' ? 'mouse' : 'touch' });
      events.push('tap');
      if (main === null) { main = id; aim.x = x; aim.y = y; owed = -1; }
    },
    move(id, x, y, t) {
      const p = down.get(id);
      if (!p) { if (main === null && !down.size) { aim.x = x; aim.y = y; } return; }
      if (p.spent) return;
      p.moved = Math.max(p.moved, Math.hypot(x - p.x0, y - p.y0));
      const kind = p.type === 'touch' && t - p.t0 <= SWIPE_TIME && swipe(p, x, y);
      if (kind) take(id, p, kind);
      else if (main === id) { aim.x = x; aim.y = y; }
    },
    up(id, x, y, t) {
      const p = down.get(id);
      down.delete(id);
      if (!p || p.spent) return;
      const kind = t - p.t0 <= SWIPE_TIME && swipe(p, x, y);
      if (kind) { take(id, p, kind); return; }
      if (main !== id) return;
      main = null;
      if (t - p.t0 < OWED && p.moved < STILL * 2) owed = p.t0 + OWED;
    },
    cancel(id) { down.delete(id); if (main === id) main = null; },
    /** Asker doğrulsun mu */
    holding: (t) => main !== null || t < owed,
    /** Tetik çekili mi: kaydırma olasılığı kalkmış */
    armed(t) {
      if (main === null) return t < owed;
      const p = down.get(main), age = t - p.t0;
      return age > SWIPE_TIME || (age >= SETTLE && p.moved < STILL);
    },
    fired() { owed = -1; },
    reset() { down.clear(); main = null; owed = -1; events.length = 0; },
  };
}

const KEYS = { KeyD: 'dash', ArrowRight: 'dash', KeyS: 'prone', ArrowDown: 'prone', KeyR: 'reload', Enter: 'tap', Space: 'tap' };

export function bindInput(element, gestures, onGesture) {
  const now = () => performance.now() / 1000;
  const on = (name, fn) => element.addEventListener(name, (e) => { e.preventDefault(); fn(e); }, { passive: false });
  on('pointerdown', (e) => {
    if (e.button > 0) return;
    element.setPointerCapture?.(e.pointerId);
    gestures.down(e.pointerId, e.clientX, e.clientY, now(), e.pointerType);
    onGesture(e.pointerType); // tarayıcı sesi yalnızca kullanıcı hareketinin içinde açar
  });
  on('pointermove', (e) => gestures.move(e.pointerId, e.clientX, e.clientY, now()));
  on('pointerup', (e) => { gestures.up(e.pointerId, e.clientX, e.clientY, now()); onGesture(e.pointerType); });
  on('pointercancel', (e) => gestures.cancel(e.pointerId));
  on('contextmenu', () => {});
  addEventListener('keydown', (e) => {
    const name = KEYS[e.code];
    if (!name || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    gestures.events.push(name);
    onGesture('key');
  });
  addEventListener('blur', () => gestures.reset());
  return now;
}

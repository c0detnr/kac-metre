// Fare (pointer lock), dokunmatik ve klavye tek duruma iner. Ayrım saf (createControls), DOM bağı ayrı (bindInput).
import { DEV } from './dev.js';

const SWIPE_TIME = 0.26, SWIPE = 36; // sol yarıda bu kadar hızlı ve uzun yana kayma siper değiştirir (sn, px)
const SETTLE = 0.07, STILL = 9; // kımıldamayan sol parmak bu kadar sonra ateştir; kayan parmak tek mermi bile atmaz
const CLICK = 0.2; // sağ tuşa bundan kısa basış nişangâhı açar ya da kapatır
const TAP = 0.45; // sol yarıya kısa dokunuş da bir mermi atar; borç bu süre sonra düşer
const LOOK = { mouse: 0.0021, touch: 0.0052 }; // radyan/px

const PRESS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyR: 'reload', KeyE: 'use', Digit1: 'slot0', Digit2: 'slot1', Numpad1: 'slot0', Numpad2: 'slot1', Space: 'tap', Enter: 'tap' };

// Serbest haritada A/D siper değil yön demektir; Space sipere geçer.
const FREE_PRESS = { ...PRESS, KeyA: undefined, KeyD: undefined, ArrowLeft: undefined, ArrowRight: undefined, Space: 'cover', KeyC: 'crouch', KeyM: 'map', KeyT: 'torch', KeyG: 'grenade', Digit3: 'drone', Numpad3: 'drone', Digit0: 'ghost', Numpad0: 'ghost' };
const MOVE = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd', ShiftLeft: 'shift', ShiftRight: 'shift' };

export function createControls({ free = false } = {}) {
  const press = free ? FREE_PRESS : PRESS, held = new Set();
  const events = [], look = { yaw: 0, pitch: 0 }, fingers = new Map();
  let mouseStand = false, mouseFire = false, keyWrap = false, padWrap = false, owed = -1, sight = false, stood = 0;
  const has = (role) => { for (const f of fingers.values()) if (f.role === role) return f; return null; };

  return {
    events, look,
    // ---- fare ----
    mouse(button, down, t = 0) {
      if (down) events.push('tap');
      if (button === 0) mouseFire = down;
      if (button !== 2) return;
      // Basınca omuz nişanı hemen başlar; kısa basıştıysa bırakınca nişangâha geçer
      if (down) stood = t; else if (mouseStand) sight = t - stood < CLICK && !sight;
      mouseStand = down;
    },
    turn(dx, dy, kind = 'mouse') { look.yaw += dx * LOOK[kind]; look.pitch -= dy * LOOK[kind]; },
    // ---- parmak ----
    touch(id, x, y, t, width) {
      events.push('tap');
      const role = x >= width / 2 ? 'aim' : 'fire';
      if (!has(role)) fingers.set(id, { role, x, y, x0: x, y0: y, t0: t, moved: 0 });
    },
    drag(id, x, y, t) {
      const f = fingers.get(id);
      if (!f) return;
      if (f.role === 'aim') this.turn(x - f.x, y - f.y, 'touch');
      f.x = x; f.y = y; f.moved = Math.max(f.moved, Math.hypot(x - f.x0, y - f.y0));
      const dx = x - f.x0;
      if (f.role !== 'fire' || t - f.t0 > SWIPE_TIME || Math.abs(dx) < SWIPE || Math.abs(y - f.y0) > Math.abs(dx) * 0.8) return;
      f.role = 'spent';
      events.push(dx > 0 ? 'right' : 'left');
    },
    lift(id, t) {
      const f = fingers.get(id);
      fingers.delete(id);
      if (f?.role === 'fire' && t - f.t0 < SWIPE_TIME && f.moved < STILL) owed = f.t0 + TAP;
    },
    cancel(id) { fingers.delete(id); },
    // ---- tuş ve düğme ----
    key(code, down) {
      if (code === 'KeyF') { keyWrap = down; return true; }
      if (free) { if (down) held.add(code); else held.delete(code); if (MOVE[code]) return true; }
      const name = press[code];
      if (name === 'ghost' && !DEV) return false;
      if (name && down) events.push(name);
      return !!name;
    },
    pad(name, down) { if (name === 'wrap') padWrap = down; else if (name === 'sight') { if (down) sight = !sight; } else if (down) events.push(name); },
    // ---- durum ----
    holding: (code) => held.has(code),
    /** Yürüme isteği: x sağa, z ileri; çaprazda boyu 1'i geçmez. */
    move(out) {
      const on = (name) => { for (const c of held) if (MOVE[c] === name) return 1; return 0; };
      out.x = on('d') - on('a'); out.z = on('w') - on('s'); out.sprint = !!on('shift');
      const l = Math.hypot(out.x, out.z);
      if (l > 1) { out.x /= l; out.z /= l; }
      return out;
    },
    get stand() { return mouseStand || sight || !!has('aim'); },
    /** Nişangâhın içinden bakış isteniyor mu; tuş basılı tutulursa omza döner. */
    sighted(t) { return sight && !(mouseStand && t - stood >= CLICK); },
    closeSight() { sight = false; },
    get wrap() { return keyWrap || padWrap; },
    fire(t) {
      if (mouseFire || t < owed) return true;
      const f = has('fire');
      return !!f && (t - f.t0 > SWIPE_TIME || (t - f.t0 >= SETTLE && f.moved < STILL));
    },
    fired() { owed = -1; },
    reset() { held.clear(); fingers.clear(); mouseStand = mouseFire = keyWrap = padWrap = sight = false; owed = -1; events.length = 0; look.yaw = look.pitch = 0; },
  };
}

/** onGesture(kind): kullanıcı hareketinin içinde çağrılır (ses izni). onLock(locked): fare kilidi değişti. */
export function bindInput(canvas, controls, { onGesture, onLock }) {
  const now = () => performance.now() / 1000, locked = () => document.pointerLockElement === canvas;
  // Farede pointerdown engellenirse mousedown hiç gelmez; engelleme yalnızca parmakta
  const on = (name, fn) => canvas.addEventListener(name, (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); fn(e); }, { passive: false });
  on('pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    if (e.pointerType === 'mouse') {
      if (!locked()) canvas.requestPointerLock?.()?.catch?.(() => {}); // reddedilirse oyun kilitsiz sürer
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    controls.touch(e.pointerId, e.clientX, e.clientY, now(), innerWidth);
    onGesture('touch');
  });
  // İki tuş birlikte basılınca pointerdown yalnızca ilkinde gelir; fare tuşları bu yüzden mouse olaylarından okunur
  on('mousedown', (e) => { controls.mouse(e.button, true, now()); onGesture('mouse'); });
  addEventListener('mouseup', (e) => controls.mouse(e.button, false, now()));
  on('pointermove', (e) => {
    if (e.pointerType !== 'mouse') { controls.drag(e.pointerId, e.clientX, e.clientY, now()); return; }
    controls.turn(e.movementX, e.movementY);
  });
  on('pointerup', (e) => { if (e.pointerType !== 'mouse') { controls.lift(e.pointerId, now()); onGesture('touch'); } });
  on('pointercancel', (e) => controls.cancel(e.pointerId));
  on('contextmenu', () => {});
  let wheel = 0; // dokunmatik yüzey tek kaydırmada onlarca olay yollar: susana kadar tek değişim
  on('wheel', () => { if (now() - wheel > 0.25) controls.pad('swap', true); wheel = now(); });
  document.addEventListener('pointerlockchange', () => onLock(locked()));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (controls.key(e.code, true)) { e.preventDefault(); onGesture('key'); }
  });
  addEventListener('keyup', (e) => controls.key(e.code, false));
  addEventListener('blur', () => controls.reset());
}

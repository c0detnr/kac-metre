// Ekrandaki yazılar ve nişangâh. Can çubuğu yok; her şey gerektiğinde belirir ve söner.
import { drawSilhouette } from './silhouette.js';

const el = (parent, className) => {
  const node = document.createElement('div');
  node.className = className;
  parent.append(node);
  return node;
};
// Yalnızca değişince DOM'a dokunur
const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const flag = (node, name, on) => { if (node.classList.contains(name) !== on) node.classList.toggle(name, on); };
const show = (node, on) => flag(node, 'on', on);
const MARKS = 4;
const BUTTONS = ['swap', 'sight', 'reload', 'wrap', 'use'];

/** onPad(name, down): telefondaki küçük düğmeler */
export function createHud(root, onPad) {
  const cross = el(root, 'cross'), hitMark = el(root, 'hitmark');
  for (const side of ['l', 'r', 't', 'b']) el(cross, side);
  const guns = el(root, 'guns'), other = el(guns, 'other'), held = el(guns, 'held');
  const name = el(held, 'name'), mag = el(held, 'mag'), reserve = el(held, 'reserve');
  const slots = el(root, 'slots'), offer = el(root, 'offer'), feed = el(root, 'feed');
  const wave = el(root, 'wave'), hint = el(root, 'hint'), card = el(root, 'card'), pads = el(root, 'pads');
  const marks = Array.from({ length: MARKS }, () => ({ node: el(root, 'mark'), used: false }));
  const wrap = el(root, 'bleed');
  hint.setAttribute('role', 'status'); card.setAttribute('role', 'status');
  const pad = Object.fromEntries(BUTTONS.map((name) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = name; b.tabIndex = -1;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); onPad(name, true); });
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => onPad(name, false));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    pads.append(b);
    return [name, b];
  }));
  let hintTime = 0, waveTime = 0, gap = -1;

  return {
    hint(line, seconds = 4) { text(hint, line); hintTime = seconds; },
    hideHint() { hintTime = 0; },
    wave(line, seconds = 2.6) { text(wave, line); waveTime = seconds; },
    /** hand, back: { name, mag, reserve } | null */
    guns(hand, back, low) {
      text(name, hand.name); text(mag, String(hand.mag)); text(reserve, String(hand.reserve));
      text(other, back ? `${back.name}  ${back.mag + back.reserve}` : '');
      flag(guns, 'low', low); show(guns, true);
    },
    /** Serbest oyunun silah listesi, sıra tuş numarasıdır. kinds: siluet adları ya da null (gizle); active: eldekinin sırası; ready(i): kullanılabilir mi */
    slots(kinds, active, ready) {
      show(slots, !!kinds);
      if (!kinds) return;
      kinds.forEach((kind, i) => {
        const row = slots.children[i] ?? el(slots, 'slot');
        if (row.dataset.kind !== kind) { row.dataset.kind = kind; row.replaceChildren(String(i + 1), drawSilhouette(kind)); }
        flag(row, 'active', i === active); flag(row, 'out', !ready(i));
      });
    },
    /** Dron ekranı: kalan pil (sn) ve sinyal (0..1); null kapatır. */
    feed(battery, signal) {
      show(feed, battery !== null);
      if (battery !== null) { text(feed, `BATTERY ${Math.max(0, Math.ceil(battery))}   SIGNAL ${Math.round(signal * 100)}`); flag(feed, 'low', battery < 5 || signal < 0.4); }
    },
    /** Yerdeki eşyanın üstündeki yazı (ekran oranı, kadraja sığar); boşsa kaybolur. */
    offer(line, x, y) {
      show(offer, !!line);
      if (!line) return;
      text(offer, line);
      offer.style.left = `${Math.min(0.82, Math.max(0.18, x)) * 100}%`; offer.style.top = `${Math.min(0.86, Math.max(0.3, y)) * 100}%`;
    },
    /** spread: radyan → px. blocked: namluyla hedefin arasında kendi siperi var. scoped: işareti nişangâh çizer, yalnız uyarı kalır. */
    moveAim(x, y) {
      const offset = `translate(${Math.round(x * innerWidth / 2)}px, ${Math.round(-y * innerHeight / 2)}px)`;
      cross.style.transform = hitMark.style.transform = offset;
    },
    cross(on, spread, blocked, pixels, scoped = false) {
      flag(cross, 'scoped', scoped);
      show(cross, on); flag(cross, 'blocked', blocked);
      const g = Math.round(4 + spread * pixels);
      if (on && g !== gap) { gap = g; cross.style.setProperty('--gap', `${g}px`); }
    },
    /** kind: 'hit' | 'head' | 'kill' */
    hit(kind) {
      hitMark.className = 'hitmark';
      void hitMark.offsetWidth; // aynı animasyon baştan başlasın
      hitMark.className = `hitmark go ${kind}`;
    },
    /** Kanama: kalan süre oranı ya da null; done: sarma oranı */
    wrap(left, done) {
      show(wrap, left !== null);
      if (left !== null) wrap.style.setProperty('--done', done > 0 ? done : left);
      flag(wrap, 'busy', done > 0);
    },
    /** wants: { ad: yazısı | '' } */
    pads(touch, wants) { for (const name in pad) { const label = touch && wants[name]; show(pad[name], !!label); if (label) text(pad[name], label); } },
    /** Ortadaki yazı: [satır, sınıf] listesi ya da null */
    card(lines) {
      if (lines) card.replaceChildren(...lines.map(([line, className]) => { const p = document.createElement('p'); p.className = className ?? ''; p.textContent = line; return p; }));
      show(card, !!lines);
    },
    /** Tehlikenin yönü; x,y ekran oranı (0..1), dışarıdaysa kenara oturur. */
    mark(x, y, urgency) {
      const m = marks.find((k) => !k.used);
      if (!m) return;
      m.used = true;
      const cx = Math.min(0.94, Math.max(0.06, x)), cy = Math.min(0.82, Math.max(0.1, y));
      const angle = x === cx && y === cy ? Math.PI / 2 : Math.atan2((y - cy) * innerHeight, (x - cx) * innerWidth);
      m.node.style.transform = `translate(${cx * innerWidth}px, ${cy * innerHeight}px) rotate(${angle}rad)`;
      const beat = urgency > 0.66 ? 'fast' : urgency > 0.33 ? 'mid' : 'slow'; // süre her karede değişirse animasyon atlar
      if (m.node.dataset.beat !== beat) m.node.dataset.beat = beat;
    },
    update(dt) {
      hintTime -= dt; waveTime -= dt;
      show(hint, hintTime > 0); show(wave, waveTime > 0);
      for (const m of marks) { show(m.node, m.used); m.used = false; }
    },
    clear() { hintTime = waveTime = 0; show(card, false); show(guns, false); show(slots, false); show(offer, false); show(feed, false); show(cross, false); show(wrap, false); this.pads(false, {}); this.update(0); },
  };
}

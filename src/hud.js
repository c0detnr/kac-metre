// Ekrandaki yazılar. Skor ve can çubuğu yok; her şey gerektiğinde belirir ve söner.
const el = (parent, className) => {
  const node = document.createElement('div');
  node.className = className;
  parent.append(node);
  return node;
};
// Yalnızca değişince DOM'a dokunur
const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
const show = (node, on) => { if (node.classList.contains('on') !== on) node.classList.toggle('on', on); };

export function createHud(root) {
  const ammo = el(root, 'ammo'), mag = el(ammo, 'mag'), reserve = el(ammo, 'reserve');
  const hint = el(root, 'hint'), mark = el(root, 'mark'), card = el(root, 'card');
  hint.setAttribute('role', 'status'); card.setAttribute('role', 'status');
  let hintTime = 0, ammoTime = 0;

  return {
    hint(line, seconds = 5) { text(hint, line); hintTime = seconds; },
    hideHint() { hintTime = 0; },
    ammo(inMag, left, seconds = 1.6) {
      text(mag, String(inMag)); text(reserve, String(left));
      ammo.classList.toggle('low', inMag <= 5);
      ammoTime = Math.max(ammoTime, seconds);
    },
    /** Ortadaki yazı: satır listesi ya da null */
    card(lines) {
      if (lines) card.replaceChildren(...lines.map(([line, className]) => { const p = document.createElement('p'); p.className = className ?? ''; p.textContent = line; return p; }));
      show(card, !!lines);
    },
    /** Tehlikenin yönü; x,y ekran oranı (0..1), dışarıdaysa kenara oturur. falls: üstten düşecek yer, ok aşağı bakar. */
    mark(x, y, urgency, falls) {
      const cx = Math.min(0.96, Math.max(0.04, x)), cy = Math.min(0.85, Math.max(0.09, y));
      const angle = falls && x === cx ? Math.PI / 2 : Math.atan2((y - cy) * innerHeight, (x - cx) * innerWidth) || 0;
      mark.style.transform = `translate(${cx * innerWidth}px, ${cy * innerHeight}px) rotate(${angle}rad)`;
      mark.style.setProperty('--beat', `${0.9 - 0.65 * urgency}s`);
      show(mark, true);
    },
    unmark() { show(mark, false); },
    update(dt) {
      hintTime -= dt; ammoTime -= dt;
      show(hint, hintTime > 0); show(ammo, ammoTime > 0);
    },
    clear() { hintTime = ammoTime = 0; show(mark, false); show(card, false); this.update(0); },
  };
}

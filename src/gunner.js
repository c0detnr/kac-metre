// Düşmanın ve dostun ortak atışı: ışın, alev, kovan, ses.
import * as THREE from 'three';

const dir = new THREE.Vector3(), out = new THREE.Vector3(), at = new THREE.Vector3();
const RANGE = 75;

/** to: nişan noktası; from ve to merminin yoluna çekilir. Kendi siperini dövmez: ışın onun önünden başlar. wall: siperin z'si ya da null */
export function discharge({ fx, render, audio }, s, wall, x, z, from, to) {
  s.muzzle(from);
  dir.subVectors(to, from).normalize();
  if (wall !== null) from.addScaledVector(dir, Math.max(0, (wall + 0.45 * Math.sign(dir.z) - from.z) / dir.z));
  to.copy(from).addScaledVector(dir, RANGE);
  s.muzzle(out); fx.muzzle(out, dir); render.flash(out, 0xffa050, 34, 0.07);
  s.kick(); s.ejector(out); fx.casing(out, at.set(-Math.sign(dir.z), 0.4, 0));
  audio.shot('enemy', x, z);
}

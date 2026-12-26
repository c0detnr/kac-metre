// F-35: tek dosya, iki kullanıcı (gökten geçen uçak ve atladığımız uçak). models/f35.glb'yi tools/f35.py üretir. Burun -z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let file = null;
/** { group, lid(k): kanopi 0 kapalı 1 açık, ready }. Model inene kadar grup boştur; açılmazsa ready false verir. */
export function createJet() {
  const group = new THREE.Group();
  let canopy = null;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.42, 1.9, 14, 1, true).rotateX(Math.PI / 2).translate(0, -.14, 6.7),
    new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const ready = (file ??= new GLTFLoader().loadAsync(new URL('../models/f35.glb', import.meta.url).href)).then(({ scene }) => {
    scene.traverse((o) => { if (o.material) o.material.defines = { ...o.material.defines, ALOFT: '' }; });
    const body = scene.clone();
    canopy = body.getObjectByName('Canopy');
    group.add(body, flame);
    return true;
  }, (e) => { console.warn('F-35 modeli açılamadı:', e); return false; });
  return { group, ready, flame, lid(k) { if (canopy) canopy.rotation.x = -.894 * k; } };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAtmosphere } from './atmosphere.js';
import { LEAD } from './audio.js';

console.warn = () => {}; // model node'da inmez, uçuş onsuz da işler

function sky(heat, seconds, near) {
  const noop = () => {}, me = { x: 40, y: 2, z: -30, yaw: 0.8, suppress: 0 }, scene = new THREE.Scene(), calls = [], shakes = [];
  const atmosphere = createAtmosphere({
    scene, me, map: { groundY: () => 0 }, space: { near },
    audio: { shot: noop, drone: () => ({ set: noop, stop: noop }), overflight(dist) { calls.push({ t: now, dist }); return { set: noop, stop: noop }; } },
    fx: { gust: noop, vapor: noop, dust: noop, tracer: noop }, render: { climate: { gust: 0, snow: 0, dust: 0 }, shake: (k) => shakes.push({ t: now, k }) },
  });
  const jets = scene.children.filter((o) => o.isGroup).slice(-2);
  let now = 0, lowest = Infinity;
  for (; now < seconds; now += 1 / 30) {
    atmosphere.update(1 / 30, now, null, true, heat);
    for (const j of jets) if (j.visible) lowest = Math.min(lowest, j.position.y);
  }
  return { calls, shakes, lowest };
}

test('F-35 savaşta sık geçer, sakinken seyrek, atlayışta hiç; kükreme sarsıntıyla aynı anda vurur', () => {
  const war = sky(1, 600, () => []), calm = sky(0.35, 600, () => []);
  assert.ok(war.calls.length >= 25 && war.calls.length <= 50, `${war.calls.length}`);
  assert.ok(calm.calls.length < war.calls.length * 0.65, `${calm.calls.length}`);
  assert.equal(sky(0, 120, () => []).calls.length, 0);
  war.shakes.forEach((s, i) => assert.ok(Math.abs(s.t - war.calls[i].t - LEAD) < 0.08));
  assert.ok(war.lowest >= 26 && war.lowest < 30 && war.calls.every((c) => c.dist < 110), `${war.lowest}`);
});

test('F-35 yolundaki yapının üstünden geçer', () => assert.ok(sky(1, 200, () => [{ y1: 31 }]).lowest >= 40));

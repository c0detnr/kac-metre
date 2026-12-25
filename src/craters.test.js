import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlaneGeometry } from 'three';
import { deformGround } from './craters.js';

test('Krater iki arazi parçasına yayılır, tahta yol korunur ve yeni elde zemin geri gelir', () => {
  const tiles = [-1, 1].map(x => new PlaneGeometry(2, 2, 4, 4).rotateX(-Math.PI / 2).translate(x, 0, -1));
  const original = tiles.map(t => t.clone());
  const terrain = deformGround(() => 0, tiles, -2, 2);
  terrain.crater(0, -1, 1);
  terrain.crater(0, -1, 1);
  assert.equal(terrain.groundY(0, -1), -.26);
  assert.ok(terrain.groundY(1, -1) > 0);
  assert.equal(terrain.groundY(0, 0), 0);
  for (const t of tiles) {
    const p = t.attributes.position;
    for (let i = 0; i < p.count; i++) {
      assert.ok(Math.abs(p.getY(i) - terrain.groundY(p.getX(i), p.getZ(i))) < 1e-6);
    }
  }
  terrain.clearCraters();
  assert.equal(terrain.groundY(0, -1), 0);
  tiles.forEach((t, i) => {
    assert.deepEqual(t.attributes.position.array, original[i].attributes.position.array);
    assert.deepEqual(t.attributes.normal.array, original[i].attributes.normal.array);
  });
});

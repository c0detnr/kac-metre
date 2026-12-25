import test from 'node:test';
import assert from 'node:assert/strict';
import { geography, cell } from './geography.js';
import { boxDistance, overlap, place } from './cityplan.js';
import { PIECES, wreckPlan } from './wreckage.js';

const seeds = [0,7,42,123,937];
/** band: doğuya doğru kaçıncı şehir; sekiz komşu band sekiz ayrı karakterdir. */
function town(seed, band = 0) {
  const world = geography(seed), i = world.riverColumn(band*12), c = world.urban(i,[0,-2,2].find(j=>world.urban(i,j))), city = world.cityOf(c);
  return { c, city, plan:wreckPlan(city,c.seed) };
}
const everywhere = [...seeds.map(s=>[s,0]), ...[1,2,3,4,5,6,7].flatMap(b=>[[42,b],[7,b]])];
const boxes = o => PIECES[o.kind] ? PIECES[o.kind].solids.map(([u,v,hw,hd]) => { const [x,z] = place(o,u,v); return { x, z, w:hw*2, d:hd*2, rot:o.rot }; }) : [];
/** Kutuya gerçek uzaklık; köşede de doğru. */
const round = (s,x,z) => {
  const c = Math.cos(s.rot), n = Math.sin(s.rot), a = x-s.x, b = z-s.z;
  return Math.hypot(Math.max(0,Math.abs(a*c-b*n)-s.w/2),Math.max(0,Math.abs(a*n+b*c)-s.d/2));
};

test('enkaz tohumdan gelir, altı sahne de kurulur, sınırı aşan katı iki parçada da var',()=>{
  for(const seed of seeds) {
    const { c, plan } = town(seed), again = town(seed).plan;
    assert.notEqual(plan,again); assert.deepEqual(plan.items,again.items); assert.deepEqual(plan.scars,again.scars);
    for(const name of ['convoy','tank','barricade','collapse','post','fire']) assert.ok(plan.scenes.some(s=>s.name===name),seed+' '+name);
    let shared = 0;
    const all = [];
    for(let i=c.i0;i<=c.i1;i++) for(let j=c.j0;j<=c.j1;j++) for(const s of plan.chunk(i,j).solids) all.push([i,j,s]);
    for(const [i,j,s] of all) for(const u of [-1,1]) for(const v of [-1,1]) {
      const [x,z] = place(s,u*s.hw,v*s.hd), a = cell(x), b = cell(z);
      if(a===i && b===j) continue;
      shared++; assert.ok(plan.chunk(a,b).solids.includes(s));
    }
    assert.ok(shared>5);
  }
});

test('enkaz binaya, kapı önüne ve başlangıca girmez',()=>{
  for(const [seed,band] of everywhere) {
    const { city, plan } = town(seed,band);
    for(const o of plan.items) for(const b of boxes(o)) {
      assert.ok(boxDistance(b,city.start.x,city.start.z)>4);
      for(const s of city.sites) {
        if(Math.hypot(s.x-b.x,s.z-b.z)>18) continue;
        assert.ok(!overlap(b,s),seed+' '+o.kind);
        for(const k of [-1,1]) assert.ok(boxDistance(b,...place(s,0,k*(s.d/2+1)))>.4);
      }
    }
  }
});

test('her sokakta araç geçer ve en geç dokuz metrede siper var',()=>{
  const R = 1.1; // m, araç yarı genişliği
  for(const [seed,band] of everywhere) {
    const { plan } = town(seed,band), solids = plan.items.flatMap(boxes), covers = plan.items.filter(o=>PIECES[o.kind]?.cover), gaps = [];
    for(const line of plan.streets) {
      const { w } = line[0], steps = Math.floor((w+.3)*4);
      // Sokak boyunca yarım metrelik dilimler; araç her dilimde en çok 40 cm yana kayar.
      let row = null;
      for(let n=0;n<(line.length-1)*4;n++) {
        const p = line[Math.floor(n/4)], q = line[Math.floor(n/4)+1], k = n%4/4, x = p.x+(q.x-p.x)*k, z = p.z+(q.z-p.z)*k;
        const near = solids.filter(b=>Math.hypot(b.x-x,b.z-z)<13), next = [];
        for(let v=-steps;v<=steps;v++) {
          const a = x-p.tz*v/4, b = z+p.tx*v/4;
          next.push((!row || [-1,0,1].some(d=>row[v+steps+d])) && near.every(s=>round(s,a,b)>R));
        }
        row = next;
        assert.ok(row.some(Boolean),seed+' kapalı sokak '+x+' '+z);
      }
      gaps.push(...line.map(p=>Math.min(...covers.map(o=>round(o,p.x,p.z)))));
    }
    assert.ok(gaps.filter(d=>d>9).length<gaps.length*.01); assert.ok(Math.max(...gaps)<13,seed+' siper aralığı '+Math.max(...gaps));
  }
});

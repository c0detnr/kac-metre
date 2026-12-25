import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cityKit, addWalls } from './city.js';
import { boxDistance, place } from './cityplan.js';
import { createSpace } from './body.js';

const kit=cityKit(), open={x0:-Infinity,x1:Infinity,z0:-Infinity,z1:Infinity};
const size=style=>style===4 || style===5 ? {w:14,d:7} : {w:20,d:style===3 || style>5?15:9};
/** Bir binayı dönük ve kaydırılmış olarak yerine koyar. */
function put(style,n,rot=.7) {
  const s={style,n,x:12,z:-9,y:2,rot,...size(style)}, t={x:12,z:-9,solids:[],roofs:[],surface:x=>({road:x})};
  addWalls(t,s,{city:kit});
  return {s,t,space:createSpace({solids:t.solids,bounds:open})};
}
const each=fn=>kit.forEach((list,style)=>list.forEach((_,n)=>{ for(const m of [n,n+list.length]) fn(style,m,style+'/'+m); }));

test('her kalıpta ön ve arka kapıdan geçilir, yan duvardan geçilmez, aynalı ve dönük',()=>{
  each((style,n,name)=>{
    const {s,space}=put(style,n), walk=(from,to)=>{
      const [x,z]=place(s,...from), [a,b]=place(s,...to), p={x,z};
      space.move(p,a-x,b-z,.35,s.y);
      return Math.hypot(p.x-a,p.z-b);
    };
    assert.ok(walk([0,s.d/2+1.2],[0,-s.d/2-1.2])<.05,name+' kapı');
    for(const k of [-1,1]) assert.ok(walk([k*(s.w/2+1),0],[k*(s.w/2-1.5),0])>1,name+' yan duvar '+k);
  });
});

test('çatısı olan yer iç mekân sayılır ve yukarıdan geçilmez; yıkık uç açıktadır',()=>{
  let ruined=0;
  each((style,n,name)=>{
    const {s,t,space}=put(style,n), indoor=(x,z)=>t.roofs.some(r=>boxDistance(r,x,z)<0);
    assert.ok(indoor(s.x,s.z),name);
    for(let u=-s.w/2+.6;u<s.w/2;u+=.8) for(let v=-s.d/2+.6;v<s.d/2;v+=.8) {
      const [x,z]=place(s,u,v), hit=space.raycast({x,y:s.y+45,z},{x,y:s.y+2.5,z});
      if(indoor(x,z)) assert.ok(hit,name+' çatı '+u+' '+v); else if(!hit) ruined++;
    }
  });
  assert.ok(ruined>100);
});

test('kalıplar belirlenimci, çeşitli ve bir kısmının ikiden çok girişi var',()=>{
  const again=cityKit(), shapes=new Set();
  let extra=0;
  kit.forEach((list,i)=>list.forEach((m,n)=>{
    for(const k of ['main','detail','far','cloth']) assert.deepEqual(m[k].attributes.position.array,again[i][n][k].attributes.position.array);
    assert.deepEqual(m.solids,again[i][n].solids);
    assert.ok(!m.main.attributes.position.array.some(Number.isNaN));
    m.main.computeBoundingBox(); m.far.computeBoundingBox();
    // Uzak model yakın modelle aynı boyda: geçişte siluet değişmez.
    assert.ok(Math.abs(m.main.boundingBox.max.y-m.far.boundingBox.max.y)<1.2,i+'/'+n);
    assert.ok(m.far.index.count<m.main.index.count*.4);
    shapes.add(m.main.boundingBox.max.y.toFixed(1));
    const {w,d}=size(i), space=createSpace({solids:m.solids,bounds:open});
    let gates=0;
    for(const k of [-1,1]) for(let x=-w/2+1,was=false;x<w/2-1;x+=.1) {
      const free=!space.raycast({x,y:1.1,z:k*(d/2+.5)},{x,y:1.1,z:k*(d/2-.6)}) && !space.raycast({x,y:.3,z:k*(d/2+.5)},{x,y:.3,z:k*(d/2-.6)});
      if(free && !was) gates++;
      was=free;
    }
    extra+=gates>2;
  }));
  assert.ok(shapes.size>20); assert.ok(extra>=8,'girişler '+extra);
});

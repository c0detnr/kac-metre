// Kentin nehri: beton rıhtım, korkuluk, basamaklar, üç geçit ve sudaki enkaz.
// Yükseklikler geography.js `platform` ve cityplan.js `deckY` işlevinden gelir; burada yalnız çizim ve katılar var.
import * as THREE from 'three';
import { LIP, QUAY } from './geography.js';
import { deckY } from './cityplan.js';
import { ASH, BLACK, CONCRETE, RUST, SOOT, STEEL, TIMBER, WHITE, jit, pose, range, rnd, rubble, shade } from './ruins.js';

const TAR = [.052,.051,.049,.12], lamp = [.44,.28,.09,1.16];
const pier = new THREE.CylinderGeometry(1,1.12,1,9,1,true), post = new THREE.CylinderGeometry(.6,1,1,6,1,true);

export function buildRiver(t, palette, { put, box, block, main, fine, yAt }) {
  const {x:cx,z:cz,solids,covers,crossing:c,stairs,half} = t;
  const quay = (z0,z1) => half(z0)===QUAY && half(z1)===QUAY;

  // Derin su yürümeyi keser. Geçidin altı ve basamaklar açık kalır.
  for (let n=1;n<t.river.length;n++) {
    const [a,z0] = t.river[n-1], [b,z1] = t.river[n], reach = Math.min(half(z0),half(z1))+.05;
    const cut = c ? [[z0,Math.min(z1,cz-c.d/2)],[Math.max(z0,cz+c.d/2),z1]] : [[z0,z1]];
    for (const [lo,hi] of cut) if (hi-lo > .01) {
      const open = side => stairs.some(s => s.side===side && Math.abs((lo+hi)/2-s.z)<2);
      const x0 = Math.min(a,b)-reach+(open(-1)?4.6:0), x1 = Math.max(a,b)+reach-(open(1)?4.6:0);
      solids.push({x:(x0+x1)/2,z:(lo+hi)/2,hw:(x1-x0)/2,hd:(hi-lo)/2+.01,rot:0,y0:-4,y1:3.4,material:'water'});
    }
  }

  for (const side of [-1,1]) {
    const at = shore => cx+side*(QUAY+shore);
    for (let z=cz-30;z<cz+32;z+=4) {
      if (!quay(z-2,z+2)) {
        // Rıhtımın kırıldığı uç: kanat duvarı ve suya dökülmüş taş
        for (const k of [-1,1]) if (z+4*k<cz+32 && z+4*k>cz-32 && quay(z+4*k-2,z+4*k+2)) {
          block(at(1.4),-.4,z+2*k,3.6,LIP*2+1.9,.6,shade(CONCRETE,.6));
          rubble(main,(a,b)=>yAt(a+cx,b+cz),at(.4)-cx,z-cz,3.4,2,0,16,1.1);
        }
        continue;
      }
      const gap = z => c && Math.abs(z-cz)<c.d/2+1.2 || stairs.some(s=>s.side===side && Math.abs(z-s.z)<4);
      box(at(.3),-.75,z,.6,3.6,4.02,shade(CONCRETE,range(.44,.56)));
      for (const k of [-1,1]) box(at(.3),LIP-.13,z+k,.86,.3,1.97,shade(ASH,range(.7,.92)));
      box(at(1.86),LIP-.1,z,2.28,.22,3.97,shade(CONCRETE,range(.56,.7)));
      if (z%8===2) box(at(-.12),-.5,z+2,.24,2.6,.26,shade(TIMBER,.6));
      if (gap(z)) continue;
      if (gap(z+4)) block(at(.34),LIP+.5,z+2,.3,1.02,.3,shade(CONCRETE,.8));
      // Korkuluk: beton baba, iki boru. Kimi göz şarapnelle kopmuş.
      const lost = rnd()<.13;
      block(at(.34),LIP+.5,z-2,.3,1.02,.3,shade(CONCRETE,.8));
      if (lost) { box(at(-.1),LIP+.32,z-1.2,.06,.06,1.7,RUST,jit(.5),.45,0); continue; }
      for (const y of [.5,.9]) box(at(.34),LIP+y,z,.07,.07,3.8,shade(STEEL,.6),0,jit(.02),0);
      solids.push({x:at(.34),z,hw:.1,hd:1.9,rot:0,y0:LIP-.2,y1:LIP+.94,material:'metal'});
    }
    for (const s of stairs) if (s.side===side) {
      for (let n=0;n<8;n++) {
        const y = LIP-(n+1)*(LIP+.25)/8+.03;
        box(at(-(n+.5)*.425),(y-2)/2,s.z,.43,y+2,4,shade(CONCRETE,range(.52,.66)));
      }
      box(at(-4),-1.14,s.z,1.25,1.8,4.1,shade(CONCRETE,.5));
      for (const k of [-1,1]) block(at(.34),LIP+.45,s.z+k*2.2,.62,1,.44,shade(CONCRETE,.8));
    }
    // Rıhtım gezintisi: lamba ve bank
    for (const [n,off] of [-22,-10,10,22].entries()) {
      const z = cz+off, x = at(4.6);
      if (!quay(z-3,z+3)) continue;
      const y = yAt(x,z), down = rnd()<.25, h = down ? 1.3 : 4.1;
      put(post,x,y+h/2-.1,z,.1,h+.2,.1,SOOT);
      solids.push({x,z,hw:.1,hd:.1,rot:0,y0:y-.3,y1:y+h,material:'metal',thin:true});
      if (!down) for (const k of [-1,1]) { box(x,y+h-.06,z+k*.34,.06,.06,.7,SOOT); box(x,y+h+.1,z+k*.62,.26,.3,.26,rnd()<t.lit*.75?lamp:ASH); }
      if (n%2 === (side>0?1:0)) continue;
      const bz = z+3.2, by = yAt(x,bz);
      block(x,by+.24,bz,.5,.5,2,shade(TIMBER,1.1),'wood');
      box(x+side*.26,by+.72,bz,.07,.42,2,shade(TIMBER,1.3),0,0,-side*.14);
    }
  }

  if (c) crossing();
  else sunken();
  debris();

  /** Tabliye boyunca eşit parçalar: orta u, boy, kot, eğim. */
  function spans(count) {
    const len = c.w/count;
    return Array.from({length:count},(_,n) => {
      const u0 = -c.w/2+n*len, y0 = deckY(c,u0), y1 = deckY(c,u0+len);
      return {u:u0+len/2,len:Math.hypot(len,y1-y0)+.05,y:(y0+y1)/2,tilt:Math.atan2(y1-y0,len)};
    });
  }
  function deck(u, v, w, h, d, color, lift, tilt = 0) { box(c.x+u,deckY(c,u)+lift,cz+v,w,h,d,color,0,0,tilt); }
  function guard(s, v, tall = true) {
    const x = c.x+s.u, z = cz+v;
    box(x,s.y+.2,z,s.len,.42,.34,shade(CONCRETE,range(.66,.84)),0,0,s.tilt);
    if (tall) {
      box(x,s.y+.98,z,s.len,.17,.3,shade(ASH,range(.72,.95)),0,0,s.tilt);
      for (let k=0;k<4;k++) deck(s.u+(k-1.5)*s.len/4,v,.2,.56,.18,CONCRETE,.63);
    }
    solids.push({x,z,hw:s.len/2,hd:.17,rot:0,y0:s.y-1,y1:s.y+(tall?1.05:.42),material:'concrete'});
  }
  function support(u, wide, top, thick = 1) {
    for (const k of [-1,1]) put(pier,c.x+u,(top-2.7)/2,cz+k*(wide/2-.6),thick,top+2.7,thick,shade(CONCRETE,.55));
    box(c.x+u,(top-2.7)/2,cz,thick*1.5,top+2.7,wide-1.2,shade(CONCRETE,.5));
    box(c.x+u,-2,cz,thick*2.7,3.3,wide+1.1,shade(CONCRETE,.42)); // su üstüne taşan ayak tabanı
    box(c.x+u,top-.16,cz,thick*2.1,.44,wide+.3,shade(CONCRETE,.62));
  }
  function wreck(geo, u, v, rot, hw, hd, h) {
    const x = c.x+u, z = cz+v, y = yAt(x,z), tilt = Math.atan2(deckY(c,u+1)-deckY(c,u-1),2);
    main.add(geo,pose(x-cx,y+.02,z-cz,0,rot,tilt));
    solids.push({x,z,hw,hd,rot,y0:y-.2,y1:y+h,material:'metal'});
    rubble(fine,(a,b)=>yAt(a+cx,b+cz),x-cx,z-cz,hw+1,hd+.8,rot,16,.22);
  }

  function crossing() {
    if (c.type==='foot') {
      for (const s of spans(11)) {
        box(c.x+s.u,s.y-.11,cz,s.len,.2,c.d,shade(CONCRETE,range(.5,.68)),0,0,s.tilt);
        for (const k of [-1,1]) {
          const z = cz+k*(c.d/2-.08);
          box(c.x+s.u,s.y-.36,z,s.len,.42,.14,RUST,0,0,s.tilt);
          for (const y of [.55,1.05]) box(c.x+s.u,s.y+y,z,s.len,.06,.06,shade(STEEL,.6),0,0,s.tilt);
          for (const d of [-1,1]) deck(s.u+d,k*(c.d/2-.08),.07,1.1,.07,RUST,.52);
          solids.push({x:c.x+s.u,z,hw:s.len/2,hd:.07,rot:0,y0:s.y-.5,y1:s.y+1.08,material:'metal'});
        }
      }
      for (const u of [-7.4,7.4]) support(u,c.d,deckY(c,u)-.5,.5);
      for (const k of [-1,1]) deck(k*21.2,k*.72,.35,.9,.35,shade(ASH,.8),.4);
      solids.push(...[-1,1].map(k=>({x:c.x+k*21.2,z:cz+k*.72,hw:.17,hd:.17,rot:0,y0:LIP-.2,y1:LIP+.85,material:'concrete',thin:true})));
      return;
    }
    if (c.type==='broken') return collapsed();
    const road = c.d-3;
    for (const s of spans(11)) {
      const x = c.x+s.u;
      box(x,s.y-.25,cz,s.len,.44,c.d,shade(CONCRETE,.62),0,0,s.tilt);
      box(x,s.y-.015,cz,s.len,.05,road,shade(TAR,range(.85,1.15)),0,0,s.tilt);
      for (const k of [-1,1]) {
        box(x,s.y+.04,cz+k*(c.d/2-.75),s.len,.17,1.5,shade(CONCRETE,range(.58,.76)),0,0,s.tilt);
        box(x,s.y-.86,cz+k*3.6,s.len,.95,.5,shade(CONCRETE,.5),0,0,s.tilt);
        guard(s,k*(c.d/2-.17),rnd()>.1);
      }
      if (rnd()<.75) deck(s.u,.05,2,.012,.13,shade(WHITE,.55),.014,s.tilt);
    }
    for (const u of [-13.8,-4.6,4.6,13.8]) support(u,c.d-1,deckY(c,u)-1.25);
    for (const u of [-16,-5.4,5.4,16]) for (const k of [-1,1]) {
      const v = k*(c.d/2-.55), y = deckY(c,u), lost = rnd()<.3, h = lost ? 1.1 : 4.8;
      put(post,c.x+u,y+h/2,cz+v,.12,h,.12,SOOT);
      solids.push({x:c.x+u,z:cz+v,hw:.12,hd:.12,rot:0,y0:y-.3,y1:y+h,material:'metal',thin:true});
      if (lost) continue;
      box(c.x+u,y+h,cz+v-k*.7,.08,.08,1.6,SOOT); box(c.x+u,y+h-.05,cz+v-k*1.4,.3,.14,.6,rnd()<t.lit*1.3?lamp:ASH);
    }
    // Terk edilmiş araçlar iki yana kaçışmış, orta çizgi yürünür kalır.
    const flee = rnd()<.5 ? -1 : 1, side = -flee;
    wreck(palette.bus,flee*1.5,2.25,.05,4.45,1.28,2.55);
    wreck(palette.cars[0],flee*-6.2,-2.1,-.13,2.1,.86,1.24);
    wreck(palette.cars[1],flee*5.4,-2.3,Math.PI+.1,2.1,.86,1.4);
    if (rnd()<.6) wreck(palette.cars[0],flee*13.4,2.2,.09,2.1,.86,1.24);
    checkpoint(side);
  }

  /** Kontrol noktası: şaşırtmalı beton engeller, bariyer, nöbetçi kulübesi, kum torbası. */
  function checkpoint(side) {
    for (const [u,v] of [[10.6,2.15],[14.2,-2.15],[17.8,2.15]]) {
      const x = c.x+side*u, y = deckY(c,u);
      block(x,y+.18,cz+v,.62,.4,3.1,shade(CONCRETE,.74)); block(x,y+.64,cz+v,.28,.6,3.1,shade(ASH,.8));
      for (let n=-1;n<=1;n++) box(x-side*.15,y+.68,cz+v+n,.03,.3,.42,n%2?WHITE:shade(RUST,1.5),0,.5);
    }
    const u = side*20, y = yAt(c.x+u,cz), hut = c.d/2-1;
    for (const [du,dv,w,d,h] of [[0,.72,1.7,.09,2.3],[-.82,0,.09,1.5,2.3],[.82,0,.09,1.5,1.05]]) block(c.x+u+du,y+h/2,cz+hut+dv,w,h,d,shade([.09,.1,.085,.3],1.1),'metal');
    block(c.x+u,y+2.36,cz+hut,2,.12,1.9,SOOT,'metal');
    // Bariyer kolu havada kalmış
    block(c.x+u,y+.5,cz-2.9,.3,1,.3,RUST,'metal');
    for (let n=0;n<5;n++) box(c.x+u,y+1.15+n*.62,cz-2.6+n*.5,.1,.8,.1,n%2?WHITE:shade(RUST,1.6),0,.68);
    covers.push({x:c.x+side*15.9,z:cz+2.1,w:2.2,h:1.13,rot:Math.PI/2,material:'sandbag'},
      {x:c.x-side*11.4,z:cz-1.9,w:2.1,h:1.1,rot:Math.PI/2+.12,material:'sandbag'},{x:c.x+side*8,z:cz-2,w:2,h:1.13,rot:Math.PI/2-.1,material:'concrete'});
  }

  /** Orta ayağı yıkılan köprü: iki açıklık V biçiminde suya inmiş, tabliyede iki gedik var, geçit yanlardan dolanır. */
  function collapsed() {
    const holes = [[-7.4,-2.6,-4,-.95],[2.4,6.6,.95,4],[10.5,14,-4,-1]];
    const cuts = [-22,-18,-14,-9,-7.4,-5,-2.6,-.8,.8,2.4,4.5,6.6,9,10.5,14,18,22];
    for (let n=1;n<cuts.length;n++) {
      const u0 = cuts[n-1], u1 = cuts[n], u = (u0+u1)/2, y0 = deckY(c,u0), y1 = deckY(c,u1);
      const s = {u,y:(y0+y1)/2,len:Math.hypot(u1-u0,y1-y0)+.04,tilt:Math.atan2(y1-y0,u1-u0)}, hole = holes.find(h=>u>h[0] && u<h[1]);
      const lo = hole && hole[2]<-3 ? hole[3] : -4, hi = hole && hole[3]>3 ? hole[2] : 4;
      box(c.x+u,s.y-.25,cz+(lo+hi)/2,s.len,.44,hi-lo,shade(CONCRETE,range(.55,.68)),0,0,s.tilt);
      box(c.x+u,s.y-.015,cz+(Math.max(lo,-3.2)+Math.min(hi,3.2))/2,s.len,.05,Math.min(hi,3.2)-Math.max(lo,-3.2),TAR,0,0,s.tilt);
      for (const v of [-2.4,2.4]) if (v>lo && v<hi) box(c.x+u,s.y-.8,cz+v,s.len,.7,.42,shade(CONCRETE,.5),0,0,s.tilt);
      for (const k of [-1,1]) if (k<0 ? lo===-4 : hi===4) {
        if (Math.abs(u)>9 || rnd()<.45) guard(s,k*3.8,Math.abs(u)>9 && rnd()>.2);
        else solids.push({x:c.x+u,z:cz+k*3.95,hw:s.len/2,hd:.06,rot:0,y0:s.y-.5,y1:s.y+.5,material:'water'}); // korkuluksuz kenar
      }
    }
    for (const [u0,u1,v0,v1] of holes) {
      const u = (u0+u1)/2, v = (v0+v1)/2, y = deckY(c,u), inner = v<0 ? v1 : v0;
      solids.push({x:c.x+u,z:cz+v,hw:(u1-u0)/2-.05,hd:(v1-v0)/2-.05,rot:0,y0:-4,y1:LIP+.6,material:'water'});
      // Kopan ağızda kırık beton ve bükülmüş demir
      for (let k=0;k<7;k++) {
        const pu = u0+(k+.5)*(u1-u0)/7, py = deckY(c,pu);
        box(c.x+pu,py-.12,cz+inner+Math.sign(v)*.15,.55,.32,.6,shade(CONCRETE,range(.6,.9)),jit(.5),jit(.4),jit(.4));
        box(c.x+pu,py-.05,cz+inner+Math.sign(v)*.6,.035,.035,1.1,RUST,jit(.5),jit(.7),0,fine);
      }
      if (Math.abs(u)<9) box(c.x+u+jit(.5),-.62,cz+Math.sign(v)*5.2,u1-u0,.42,2.7,shade(CONCRETE,.6),jit(.3),Math.sign(v)*.3,jit(.16)); // düşen parça suda
      else box(c.x+u,-.9,cz+v,u1-u0,.42,2.6,shade(CONCRETE,.55),.2,-.4,.3);
    }
    for (const u of [-9.4,9.4]) support(u,c.d-1,deckY(c,u)-1.1);
    for (const k of [-1,1]) put(pier,c.x+jit(1),-1.1,cz+k*4.9,.85,2.6,.85,shade(CONCRETE,.5),0,k*.42,jit(.4));
    rubble(main,(a,b)=>deckY(c,a+cx-c.x),c.x-cx,0,4.4,2.4,0,18,.5);
    wreck(palette.cars[1],11.9,2.1,.16,2.1,.86,1.4);
    wreck(palette.cars[0],-12.6,-2.2,Math.PI-.12,2.1,.86,1.24);
    covers.push({x:c.x-16,z:cz+1.9,w:2.1,h:1.1,rot:Math.PI/2,material:'concrete'},{x:c.x+16.6,z:cz-1.9,w:2.2,h:1.13,rot:Math.PI/2,material:'sandbag'});
    // Köprü girişinde kapalı yol engeli
    for (const k of [-1,1]) { const x = c.x+k*20.6; block(x,yAt(x,cz)+.42,cz+k*2.2,.5,.9,2.7,shade(CONCRETE,.75)); }
  }

  /** Yarı batık mavna: köprüsüz parçada nehrin ortasını doldurur. */
  function sunken() {
    if (!quay(cz-14,cz+14)) return;
    const x = cx+jit(5), z = cz+jit(6), rot = Math.PI/2+jit(.35), roll = .16, co = Math.cos(rot), si = Math.sin(rot);
    const part = (u,y,v,w,h,d,color,pitch=0) => box(x+u*co+v*si,y,z-u*si+v*co,w,h,d,color,rot,roll,pitch);
    part(0,-.35,0,17,1.7,5,shade(RUST,.62)); part(0,.55,0,16.4,.12,4.6,shade(SOOT,1.5));
    for (const v of [-2.45,2.45]) part(0,.7-v*roll,v,17,.5,.12,shade(RUST,.9));
    part(-6.2,1.55,0,2.8,2,3,shade(STEEL,.42)); part(-6.2,2.62,0,3.2,.14,3.4,SOOT); part(-4.78,1.9,0,.05,.6,2.3,BLACK);
    part(3,.75,0,6,.5,3.2,BLACK);
    solids.push({x,z,hw:8.5,hd:2.5,rot,y0:-2,y1:.9,material:'metal'},{x:x-6.2*co,z:z+6.2*si,hw:1.5,hd:1.5,rot,y0:0,y1:2.7,material:'metal'});
  }

  function debris() {
    for (let n=0;n<6;n++) {
      const z = cz+jit(29), x = cx+jit(QUAY-3);
      if (half(z)<QUAY || (c ? Math.abs(z-cz)<c.d/2+4.5 : Math.hypot(x-cx,z-cz)<15) || stairs.some(s=>Math.abs(s.z-z)<4)) continue;
      if (n===0) {
        const rot = jit(3);
        main.add(palette.cars[1],pose(x-cx,-1.3,z-cz,.22,rot,.3));
        solids.push({x,z,hw:2,hd:.86,rot,y0:-2,y1:.15,material:'metal'});
      } else if (n<4) {
        const rot = jit(3);
        box(x,-.5,z,range(2,3.6),.34,range(1.2,2),shade(CONCRETE,range(.45,.65)),rot,jit(.35),jit(.25));
        solids.push({x,z,hw:1.2,hd:.7,rot,y0:-2,y1:-.2,material:'concrete'});
      } else put(post,x,-.4,z,.17,range(3,5),.17,shade(TIMBER,.7),jit(3),0,Math.PI/2+jit(.1));
    }
  }
}

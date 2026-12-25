// Şehir sokağının eşyası: sürekli bordür, kalkmış kaldırım taşı, ızgara, direk, tel, trafik ışığı ve tabela.
// Asfalt, şerit, yaya geçidi, plaka, rögar ve oluk suyu zemin shader'ında çizilir (bridge.js, STREET).
import * as THREE from 'three';
import { ASH, CONCRETE, RUST, SOOT, STEEL, WHITE, jit, range, rnd, shade } from './ruins.js';

const post = new THREE.CylinderGeometry(.62,1,1,6,1,true), disc = new THREE.CylinderGeometry(1,1,1,8);
const lamp = [.44,.28,.09,1.16], blue = [.03,.05,.085,.4];
const HEIGHT = { lamp:6.4, signal:3.5, sign:2.7 };

/** Tel dizisine iki uç arasında sarkan kablo ekler. */
function sag(wires, a, b, drop, n = 10) {
  for (let k=0;k<n;k++) for (const u of [k/n,(k+1)/n])
    wires.push(a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u-4*drop*u*(1-u), a[2]+(b[2]-a[2])*u);
}

export function buildStreets(t, { put, box, fine, yAt, wires }) {
  const {x:cx,z:cz,solids,edge} = t, standing = [];
  // Bordür. Kavşakta öteki sokağın içine giren uç, tam köşede kesilir.
  const inside = (x,z) => edge(x,z) < -.28;
  for (const p of t.stations) {
    if (!p.next) continue;
    for (const k of [-1,1]) {
      const at = q => [q.x-q.tz*k*p.w, q.z+q.tx*k*p.w];
      let a = at(p), b = at(p.next);
      const hidden = [inside(...a),inside(...b)];
      if (hidden[0] && hidden[1]) continue;
      if (hidden[0] || hidden[1]) {
        let lo = hidden[0] ? b : a, hi = hidden[0] ? a : b;
        for (let n=0;n<6;n++) { const m = [(lo[0]+hi[0])/2,(lo[1]+hi[1])/2]; if (inside(...m)) hi = m; else lo = m; }
        if (hidden[0]) a = lo; else b = lo;
      }
      const l = Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (l < .15) continue;
      const nx = -(b[1]-a[1])/l*k, nz = (b[0]-a[0])/l*k, rot = Math.atan2(a[1]-b[1],b[0]-a[0]);
      const ya = yAt(a[0]+nx*.8,a[1]+nz*.8), yb = yAt(b[0]+nx*.8,b[1]+nz*.8);
      const stone = (u,len,tone,dy=0,turn=0,tilt=0) => {
        const x = a[0]+(b[0]-a[0])*u+nx*.11, z = a[1]+(b[1]-a[1])*u+nz*.11;
        box(x,ya+(yb-ya)*u-.09+dy,z,len,.26,.24,shade(ASH,tone),rot+turn,0,Math.atan2(yb-ya,l)+tilt,fine);
      };
      if (rnd() < .86 || l < 2) { stone(.5,l+.02,range(.66,.84)); continue; }
      // Kırık taş: bir parçası yerinden oynamış, arası toprak
      const cut = range(.3,.6);
      stone(cut/2,l*cut-.05,range(.6,.8));
      if (rnd() < .7) stone(cut+.2,l*.24,range(.6,.95),jit(.05),jit(.5),jit(.14));
      for (let n=0;n<2;n++) {
        const x = a[0]+(b[0]-a[0])*range(.2,.9)+nx*range(.6,2), z = a[1]+(b[1]-a[1])*range(.2,.9)+nz*range(.6,2);
        box(x,yAt(x,z)+.05,z,.7,.07,.7,shade(CONCRETE,range(.5,.8)),rot+jit(.6),jit(.17),jit(.17),fine);
      }
    }
    // Yağmur ızgarası oluğun içinde
    if (p.n%16===6) for (const k of [-1,1]) {
      const x = p.x-p.tz*k*(p.w-.3), z = p.z+p.tx*k*(p.w-.3);
      if (edge(x,z) > -.5) box(x,yAt(x,z)+.012,z,.62,.04,.36,SOOT,Math.atan2(-p.tz,p.tx),0,0,fine);
    }
  }

  const foot = o => o.x===undefined ? 0 : t.surface(o.x,o.z).h;
  for (const o of t.poles) {
    const {x,z,tx,tz,side,kind,down} = o, y = yAt(x,z), h = HEIGHT[kind], rot = Math.atan2(-tz,tx);
    const stand = down ? range(.5,1.5) : h, r = kind==='lamp' ? .11 : .06;
    put(post,x,y+stand/2-.2,z,r,stand+.4,r,STEEL);
    solids.push({x,z,hw:r,hd:r,y0:y-.4,y1:y+stand,rot:0,material:'metal',thin:true});
    // Yola doğru uzaklık off, sokak boyunca kayma s
    const arm = (off,s,py,w,hh,d,color) => box(x+tz*side*off+tx*s,y+py,z-tx*side*off+tz*s,w,hh,d,color,rot);
    if (down) {
      // Üst yarısı kaldırıma devrilmiş, kopan tel yerde
      const lean = jit(.35), half = (h-stand)/2, c = Math.cos(rot+lean), s = Math.sin(rot+lean);
      put(post,x+c*half,y+stand*.45+.1,z-s*half,r,half*2,r,shade(STEEL,.7),rot+lean,0,-Math.PI/2-Math.atan2(stand*.9,half*2));
    } else if (kind==='lamp') {
      const top = y+h;
      const lit = rnd()<t.lit;
      arm(.95,0,h-.1,.09,.09,2,SOOT); arm(1.8,0,h-.05,.3,.12,.72,SOOT); arm(1.8,0,h-.125,.22,.04,.55,lit?lamp:ASH);
      if (lit) t.lamps.push({ x:x+tz*side*1.8, y:top-.3, z:z-tx*side*1.8 });
      standing.push({x,z,top,street:o.street});
    } else if (kind==='signal') {
      arm(.02,0,h-.1,.34,1.02,.3,SOOT);
      for (let n=0;n<3;n++) put(disc,x-tx*side*.19,y+h+.2-n*.3,z-tz*side*.19,.1,.05,.1,shade([[.5,.03,.01,.3],[.42,.24,.02,.3],[.02,.22,.09,.3]][n],.16),rot,0,Math.PI/2);
      arm(.02,0,h+.47,.44,.05,.42,STEEL);
    } else {
      const lean = jit(.12);
      if (rnd() < .5) put(disc,x-tx*side*.08,y+h-.3,z-tz*side*.08,.34,.04,.34,rnd()<.5?blue:shade(RUST,1.4),rot,0,Math.PI/2+lean);
      else { box(x+tz*side*.5,y+h-.3,z-tx*side*.5,.05,.36,1.35,blue,rot,0,lean); box(x+tz*side*.5,y+h-.3,z-tx*side*.5,.06,.05,1,WHITE,rot,0,lean); }
    }
    if (kind!=='lamp' || !o.prev || (down && o.prev.down)) continue;
    // İki direk arasında çift tel. Biri yıkıksa teli ayaktakinden yere iner.
    const q = o.prev, qy = foot(q);
    for (const lift of [-.15,-.62]) {
      let a = [x-cx,y+h+lift,z-cz], b = [q.x-cx,qy+HEIGHT.lamp+lift,q.z-cz];
      if (down || q.down) {
        const u = range(.22,.4), from = down ? b : a, to = down ? a : b, gx = from[0]+(to[0]-from[0])*u, gz = from[2]+(to[2]-from[2])*u;
        a = from; b = [gx,t.surface(gx+cx,gz+cz).h+.04,gz];
      }
      sag(wires,a,b,down || q.down ? .3 : range(.35,.8));
    }
  }
  // Bulvarda karşılıklı direkler arasında troleybüs askısı
  for (const [n,a] of standing.entries()) for (const b of standing.slice(n+1))
    if (a.street===b.street && Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-10.3) < .6) sag(wires,[a.x-cx,a.top-.4,a.z-cz],[b.x-cx,b.top-.4,b.z-cz],.35,6);
  return standing;
}

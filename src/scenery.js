import * as THREE from 'three';
import { groundMaterial } from './bridge.js';
import { addBlock, cityKit } from './city.js';
import { grimy, noiseTexture } from './shaders.js';
import {
  ASH, BLACK, CONCRETE, FIRES, RUST, SOOT, STEEL, TIMBER, WHITE, Soup, addFlames, addSmoke, addSoot,
  busWreck, carWreck, clothMaterial, hardMaterial, jit, mound, pick, pose, range, reseed, rnd, rubble, shade, tankWreck, tuftGeometry,
} from './ruins.js';

const cube = new THREE.BoxGeometry(), cylinder = new THREE.CylinderGeometry(1,1,1,10);
const crown = new THREE.ConeGeometry(1,1,7), scale = new THREE.Vector3();
const trunk = new THREE.CylinderGeometry(.19,1,1,6), twig = new THREE.CylinderGeometry(.04,1,1,3,1,true);
const needles = new THREE.IcosahedronGeometry(1,0);
const lamp = [.44,.28,.09,1.16], faded = [.073,.094,.082,.25];
export function createPalette() {
  reseed(724);
  const time = { value:0 }, fires = { value:Array.from({length:FIRES},()=>new THREE.Vector4(0,-99,0,0)) };
  const bumpMap = noiseTexture.clone(); bumpMap.repeat.set(3,10);
  const water = grimy(new THREE.MeshStandardMaterial({color:0x162422,roughness:.17,bumpMap,bumpScale:1.3}),time);
  const grass = new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.92});
  grass.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float wave = uTime*2.2 + instanceMatrix[3].x*.72 + instanceMatrix[3].z*.42;
        transformed.x += position.y*position.y*(.13*sin(wave)+.06*sin(2.7*wave));`);
  };
  return {time,water,grass,fires,tuft:tuftGeometry(6,.28),cars:[carWreck(false),carWreck(true)],
    city:cityKit(),tank:tankWreck(.55),bus:busWreck(.2),
    ground:groundMaterial(time,fires),hard:hardMaterial(time,fires),cloth:clothMaterial(time)};
}

export function buildScenery(t,palette,{WATER,DECK}) {
  reseed(t.seed);
  const {x:cx,z:cz,sites,type,land,track,crossing:c} = t, yAt = land.groundY;
  const solids = t.solids = [], roofs = t.roofs = [], covers = t.covers = [], loot = t.loot = [];
  t.posts = {ally:[],enemy:[]}; t.props = [];
  const main = new Soup(), fine = new Soup(), smoke = [], grass = [], stains = [], flames = [];
  t.buildings=[]; t.fires=[];
  const detail = t.detail = new THREE.Group(); t.group.add(detail);
  // Dünya koordinatları yalnız fizik içindir. GPU'ya parça merkezine göre küçük sayılar gider.
  function put(geo,x,y,z,w,h,d,color,rot=0,rx=0,rz=0,soup=main) {
    soup.add(geo,pose(x-cx,y,z-cz,rx,rot,rz).scale(scale.set(w,h,d)),color);
  }
  const box = (...args) => put(cube,...args);
  function block(x,y,z,w,h,d,color,material='concrete',rot=0) {
    box(x,y,z,w,h,d,color,rot);
    solids.push({x,z,hw:w/2,hd:d/2,y0:y-h/2,y1:y+h/2,rot,material});
  }
  function pole(x,z,h,r,color,material='wood') {
    const y = yAt(x,z);
    put(cylinder,x,y+h/2-.2,z,r,h+.4,r,color);
    solids.push({x,z,hw:r,hd:r,y0:y-.4,y1:y+h,rot:0,material,thin:true});
    return y+h;
  }
  function building(s) {
    if (s.style!==undefined) { addBlock(t,s,palette,stains); return; }
    const {x,y,z,w,d,kind,variant} = s, big = kind==='works', barn = kind==='barn', station = kind==='station';
    const h = big ? 5.8 : barn ? 4.6 : station ? 3.9 : 2.95+variant*.8;
    const coat = big ? faded : barn ? RUST : [...pick([[.23,.2,.15],[.13,.16,.155],[.18,.125,.092],[.19,.18,.165]]),-.2-variant*.75];
    const side = Math.sign(z-cz), hw=w/2, hd=d/2, gate = big || barn ? 3.6 : 1.75;
    roofs.push(s);
    box(x,y-.05,z,w,.12,d,shade(ASH,.46));
    // Kapı ve pencere boşlukları hem görüntüde hem çarpışmada aynı paneller arasındadır.
    for (const sign of [-1,1]) {
      const zz = z+hd*sign, doorH = big || barn ? 3.5 : 2.3;
      const panel = (a,b,bottom,top) => block(x+(a+b)/2,y+(bottom+top)/2,zz,b-a,top-bottom,.28,coat);
      panel(-gate/2,gate/2,doorH,h);
      for (const k of [-1,1]) {
        const l=gate/2, r=hw, mid=(l+r)/2, span=(r-l)*.47;
        const part = (a,b,lo,hi) => panel(k<0?-b:a,k<0?-a:b,lo,hi);
        part(l,mid-span/2,-.38,h); part(mid+span/2,r,-.38,h);
        part(mid-span/2,mid+span/2,-.38,1); part(mid-span/2,mid+span/2,2.25,h);
        box(x+k*mid,y+.99,zz,span+.2,.09,.48,ASH);
        box(x+k*mid,y+1.63,zz,.065,1.26,.13,TIMBER);
        if (rnd()<.46) box(x+k*mid,y+1.71,zz+.16*sign,span+.24,.18,.065,TIMBER,0,0,jit(.26));
      }
      const xx=x+sign*hw;
      block(xx,y+h/2-.15,z,.28,h+.3,d,coat);
      box(xx,y+.22,z,.33,.43,d+.02,shade(ASH,.48));
      if (big || barn) for(let n=-hd+.4;n<hd;n+=1.2) box(xx+sign*.16,y+h/2,z+n,.13,h,.12,STEEL);
      if (sign===-side) {
        box(x,y+doorH+.18,zz+sign*.28,.63,.14,.32,lamp);
        box(x,y+doorH+.31,zz+sign*.45,gate+1.35,.1,1.25,STEEL,0,.09*sign);
      }
    }
    block(x,y+h,z,w+.55,.18,d+.66,SOOT);
    if (!big && !station) {
      const rise = d*(barn ? .3 : .19);
      for (const k of [-1,1]) {
        box(x,y+h+rise/2,z+k*hd/2,w+.88,.16,Math.hypot(hd,rise)+.8,barn?RUST:shade(STEEL,.36),0,k*Math.atan2(rise,hd));
        // Pinyon
        for (let n=0;n<5;n++) box(x+k*hw,y+h+rise*(n+.5)/5,z,.22,rise/5+.02,d*(1-n/5),coat);
      }
      box(x-hw*.6,y+h+rise,z+hd*.4,.66,2.2,.62,RUST);
    } else {
      for (let i=-hw+1;i<hw;i+=3) box(x+i,y+h+.24,z,.78,.32,d-.6,STEEL);
      if (big) {
        for (const k of [-1,1]) {
          const px=x+k*3.4, pz=z+side*2, top=y+range(14,22);
          put(cylinder,px,(top+y+h)/2,pz,.93,top-y-h,.93,SOOT);
          for (let n=1;n<6;n++) put(cylinder,px,top-n,pz,.96,1,.96,n%2?RUST:WHITE);
          smoke.push([px,top,pz,4,16,.64]);
        }
      }
    }
    if (kind==='house') {
      const fenceX=x+(x<cx?-1:1)*(hw+2.2);
      const fy=yAt(fenceX,z);
      block(fenceX,fy+.43,z,.16,1.14,d+2,TIMBER,'wood');
      for (let n=-hd-.8;n<hd+1;n+=.53) box(fenceX,fy+.52,z+n,.2,1.15+jit(.19),.42,shade(TIMBER,range(.6,1.55)),0,0,jit(.085),fine);
    }
    rubble(fine,(a,b)=>yAt(a+cx,b+cz),x-cx+hw*.65,z-cz-side*(hd+.8),2.3,1.3,0,20,.45);
  }
  sites.forEach(building);

  if (type==='city') {
    const ground=(x,z)=>yAt(x+cx,z+cz), road=t.roads[0][0];
    const street=x=>road[Math.round((x+32)/2)][1]-cz;
    const wires=[], drapes=new Soup();
    for (const s of sites) {
      if (s.kind!=='block') continue;
      const face=-Math.sign(s.z-cz), front=s.z+face*4.5;
      const dx = s.x-cx, dz = front-cz;
      if (s.style===2) {
        // Eski eczanenin söndürülmüş tabelası
        const green=[.033,.123,.093,.56];
        box(s.x+5.5,s.y+3.76,front+face*.71,.09,1.36,1.36,green);
        box(s.x+5.5,s.y+3.76,front+face*.71,.12,.28,1.03,WHITE);
        box(s.x+5.5,s.y+3.76,front+face*.71,.12,1.03,.28,WHITE);
      }
      // Pencerelerden sarkan perdeler ve cepheden direğe inen teller
      for (let n=0;n<2;n++) {
        const x=dx+(n?1:-1)*2.75, y=s.y+5.16;
        const w=range(.57,1.15), h=range(1.4,2.48), tone=pick([[.17,.16,.137],[.072,.055,.039],[.076,.091,.088]]);
        const cloth=new THREE.PlaneGeometry(w,h,4,4), p=cloth.attributes.position, colors=[];
        for(let k=0;k<p.count;k++) {
          const u=k%5, v=Math.floor(k/5)/4;
          p.setXYZ(k,p.getX(k),-v*h+jit(.035),.07*Math.sin(u*2)+v*v*.23);
          colors.push(...tone.map(a=>a*(.85+.15*Math.sin(2*u))),v*v);
        }
        cloth.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
        drapes.add(cloth,pose(x,y,dz+face*.27,0,s.rot));
      }
      const sign=Math.sign(dx);
      for(let n=0;n<9;n++) for(const u of [n/9,(n+1)/9])
        wires.push(dx*(1-u)+6.6*sign*u,s.y+8.7-u*3.2-6*u*(1-u),dz*(1-u)-6.3*face*u);
    }
    for(const k of [-1,1]) {
      const drop=range(.93,2);
      for(let n=0;n<12;n++) for(const u of [n/12,(n+1)/12])
        wires.push(k*6.6,ground(0,0)+5.58-4*drop*u*(1-u),12.6*u-6.3);
    }
    const cable=new THREE.BufferGeometry();
    cable.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
    t.group.add(new THREE.LineSegments(cable,wireMaterial));
    detail.add(new THREE.Mesh(drapes.geometry(),palette.cloth));
    if (t.j%2 && t.i%2) {
      const present=sites.filter(s=>s.kind==='block');
      const sx=-present.reduce((sum,s)=>sum+Math.sign(s.x-cx),0);
      const sz=-present.reduce((sum,s)=>sum+Math.sign(s.z-cz),0);
      // Dördüncü parsel pazar avlusu. Tezgâhlar arasında iki geçit var.
      for (let i=0;i<3;i++) for(let j=0;j<2;j++) {
        const x=cx+sx*(10+i*6.5), z=cz+sz*(11+8*j), y=yAt(x,z);
        const color=pick([RUST,faded,TIMBER]);
        block(x,y+.43,z,3.65,.89,1.19,TIMBER,'wood');
        for(const a of [-1,1]) box(x+a*1.76,y+1.4,z,.095,2.64,.095,STEEL);
        if(i!==j) box(x,y+2.62,z,4.35,.15,3.12,color,0,.19*sz);
        else box(x,y+1.2,z+1.15,4.12,.12,2.92,color,0,1.13);
        rubble(fine,ground,x-cx,z-cz,3,3,0,21,.36);
      }
    }
    function wreck(geo,x,z,rot,hw,hd,h,burn=false) {
      const y=ground(x,z);
      main.add(geo,pose(x,y,z,0,rot));
      solids.push({x:x+cx,z:z+cz,hw,hd,rot,y0:y-.16,y1:y+h,material:'metal'});
      rubble(fine,ground,x,z,hw+1.6,hd+1.8,rot,38,.43);
      if (!burn) return;
      t.fires.push({x:cx+x,y:y+.83,z:cz+z});
      smoke.push([cx+x,y+.9,cz+z,3.7,12,.63]);
      for(let k=0;k<4;k++) flames.push([cx+x+jit(.83),y+.66,cz+z+jit(.6),.88,range(1.05,2.13),.88]);
    }
    const home = !t.i && !t.j, side = home || rnd()<.5 ? 1 : -1;
    // Binaların arasından uzanan ana cadde ve karşılıklı açık avlular.
    if (home || rnd()<.26) wreck(palette.tank,10,street(10)+side*3.8,-side*.16,3.2,1.65,1.75,true);
    else if (t.j%2) wreck(palette.bus,11,street(11)+side*3.7,side*.14,4.45,1.28,2.55,rnd()<.2);
    if (home || rnd()<.7) wreck(pick(palette.cars),-11,street(-11)-side*3.45,side*.38,2.12,.86,1.25,!home && rnd()<.29);
    if (rnd()<.65) wreck(pick(palette.cars),24,street(24)-side*3.4,jit(.42),2.12,.86,1.23);
    for (const k of [-1,1]) {
      const x=cx+k*4.3, z=cz+k*14;
      const y=yAt(x,z);
      block(x,y+.45,z,.65,1.06,4.3,shade(CONCRETE,.72));
      for(let n=-2;n<=2;n++) box(x,y+1.04,z+n*.82,.61,.19,.76,shade(ASH,range(.45,.86)),jit(.12));
      for(const d of [-1,1]) {
        const px=k*24, pz=d*6.2;
        const piles=[];
        mound(main,fine,piles,ground,px,pz,2.45,1.44,jit(.3),range(.7,1.35),{chunks:18,big:.89});
        for(const o of piles) solids.push({...o,x:o.x+cx,z:o.z+cz});
        rubble(fine,ground,px,pz,5.1,3.9,0,60,.36);
        const ax=cx+k*6.6, az=cz+d*6.3;
        const top=pole(ax,az,5.7,.092,STEEL,'metal');
        box(ax,top-.12,az-d*.91,.11,.11,2.1,SOOT,0,-d*.14);
        box(ax,top-.07,az-d*1.7,.39,.13,.76,SOOT);
        box(ax,top-.16,az-d*1.7,.31,.076,.61,k===d?lamp:ASH);
        if (d<0) {
          box(ax,top-2.4,az,.09,1.11,.72,[.03,.065,.067,.65]);
          for(let n=0;n<3;n++) box(ax+.055,top-2.1-n*.33,az,.04,.082,.6,WHITE);
        }
      }
      // Düzensiz bordür, kaldırım döküntüleri, devrilmiş tank engelleri.
      for(let n=-29;n<=29;n+=2) {
        if (Math.abs(n)<6 || rnd()<.23) continue;
        const a=street(n)+k*4.85;
        box(cx+n,ground(n,a)+.055,cz+a,1.89,.18,.25,shade(ASH,range(.56,.96)),jit(.082),0,jit(.052),fine);
      }
      if (home || rnd()<.36) for(const n of [6.7,8.3,10.4]) {
        const hx=cx+k*n, hz=cz+street(k*n)-side*k*2.53, hy=yAt(hx,hz);
        for(let a=0;a<3;a++) box(hx,hy+.55,hz,.13,1.72,.13,shade(RUST,.55),a*2.1,.86);
        solids.push({x:hx,z:hz,hw:.4,hd:.4,rot:0,y0:hy-.15,y1:hy+1.14,material:'metal'});
      }
    }
    for(let n=0;n<8;n++) rubble(fine,ground,jit(28),jit(6),4,2,0,18,.23);
    for(const k of [-1,1]) covers.push({x:cx+k*14,z:cz+street(k*14)-k*side*3.25,w:2.4,h:1.13,rot:1.3*k,material:k===1?'sandbag':'concrete'});
    if(stains.length) {
      addSoot(detail,stains);
      detail.children.at(-1).userData.ownMaterial=true;
    }
  }

  if (c) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(48,64).rotateX(-Math.PI/2),palette.water);
    water.position.y=WATER; t.group.add(water);
    if (t.city) for (const k of [-1,1]) for (let n=0;n<16;n++) {
      if(n===7 || n===8 || n===6 || n===9 || rnd()<.21) continue;
      const [a,b]=t.river[n*2], [u,v]=t.river[n*2+2], x=(a+u)/2+k*9, z=(b+v)/2;
      const rot=Math.atan2(b-v,u-a), len=Math.hypot(u-a,v-b);
      block(x,yAt(x,z)-.32,z,len+.06,1.96,.57,shade(CONCRETE,.63),'concrete',rot);
      box(x,yAt(x,z)+.69,z,len,.14,.76,ASH,rot);
    }
    for (let n=1;n<t.river.length;n++) {
      const [a,b]=t.river[n-1], [x,z]=t.river[n];
      if (Math.abs(z-1-cz)<4) continue;
      const extra = Math.abs(z-1-cz)===5 ? (c.bridge ? .5 : 1) : 0;
      solids.push({x:(a+x)/2,z:b+1-Math.sign(b+1-cz)*extra/2,hw:6.65+Math.abs(a-x)/2,hd:1.01+extra/2,rot:0,y0:-4,y1:2,material:'water'});
    }
    if (c.bridge) {
      box(c.x,DECK-.26,cz,c.w,.52,c.d,shade(ASH,.54));
      for (const side of [-1,1]) {
        const z = cz+side*3.34;
        block(c.x,DECK+.36,z,20,.82,.35,CONCRETE);
        box(c.x,DECK+1,z,20,.1,.12,STEEL);
        for(let k=-9;k<=9;k+=3) box(c.x+k,DECK+.83,z,.1,.4,.1,RUST);
        for (const k of [-1,1]) {
          put(cylinder,c.x+k*5,-.78,z-side*.65,.72,1.9,.72,CONCRETE);
          const x = c.x+9*k;
          box(x,DECK+2.5,z,.13,5,.13,STEEL);
          box(x,DECK+4.93,z-side*.62,.09,.13,1.4,STEEL);
          box(x,DECK+4.79,z-side*1.15,.4,.15,.66,lamp);
        }
        for(let k=-8;k<9;k+=4) box(c.x+k,DECK+.009,cz+side*.06,2,.012,.055,shade(WHITE,.6));
        for(let k=-9;k<=9;k+=2) box(c.x+k,DECK+.46,z-side*.18,.22,.55,.035,k%4===1?WHITE:SOOT,0,0,.3);
      }
    } else for (const side of [-1,1]) for (const k of [-8,-4,4,8]) {
      const x=c.x+k,z=cz+side*3.5;
      pole(x,z,1.4,.1,TIMBER); box(x,yAt(x,z)+1.28,z,.28,.15,.28,WHITE);
    }
  }

  if (track!==null) {
    for (const sign of [-1,1]) box(track+sign*.76,1.6,cz,.11,.14,64,STEEL);
    for (let n=-31.5;n<32;n++) box(track,1.52,cz+n,2.65,.11,.23,TIMBER);
    if (type==='station') {
      const z=sites[0].z, side=Math.sign(z-cz);
      block(track-5,4.94,z,5,.23,18,STEEL,'metal');
      roofs.push({x:track-5,z,w:5,d:18});
      for (let n=-8;n<=8;n+=4) {
        pole(track-5,z+n,3.6,.13,STEEL,'metal');
        box(track-5,4.68,z+n,4.9,.19,.17,SOOT);
        box(track-4,4.52,z+n,1.25,.06,.12,lamp);
      }
      for (const off of [-6,6]) {
        const zz=z+off;
        block(track,3.45,zz,2.85,2.65,9,off<0?RUST:faded,'metal');
        for(let k=-4;k<=4;k++) for(const sign of [-1,1]) box(track+sign*1.45,3.45,zz+k,.075,2.69,.11,shade(STEEL,.5));
        for(const k of [-3,3]) {
          block(track,1.93,zz+k,2.24,.72,1.65,SOOT,'metal');
          for(const sign of [-1,1]) put(cylinder,track+sign*1.15,1.95,zz+k,.43,.16,.43,BLACK,0,0,Math.PI/2);
        }
      }
      const top=pole(track+2.45,cz-side*10,5,.1,STEEL,'metal');
      box(track+2.45,top,cz-side*10,.56,1.15,.47,SOOT);
      box(track+2.45,top+.26,cz-side*10,.27,.26,.49,[.5,.03,.01,1.7]);
    }
  }
  if (type==='farm' && sites.length) {
    const s=sites[0], x=s.x, z=2*cz-s.z, y=pole(x,z,9,2.6,STEEL,'metal');
    put(crown,x,y+.87,z,2.85,1.85,2.85,SOOT);
    for (let i=1;i<9;i+=2) put(cylinder,x,y-i,z,2.65,.13,2.65,RUST);
  }
  if (t.trench.length) for(let i=1;i<t.trench.length;i++) {
    const [a,b]=t.trench[i-1], [x,z]=t.trench[i], angle=Math.atan2(b-z,x-a);
    for(const sign of [-1,1]) for(let n=1;n<9;n+=2) {
      const px=a+n, pz=b+(z-b)*n/9+sign*1.6;
      if (t.surface(px,pz).road<2.5 || (track!==null && Math.abs(px-track)<3)) continue;
      const y=yAt(px,pz);
      block(px,y+.23,pz,2.36,1.28,.25,shade(TIMBER,range(.8,1.5)),'wood',angle);
      box(px,y+.41,pz-sign*.23,.19,1.3,.18,SOOT);
      box(px,y+.9,pz,2.4,.27,.55,shade(ASH,.55),angle);
    }
  }

  // Dağıtımı önce yollar ve parsellerle, sonra öteki nesnelerle karşılaştır.
  function clear(x,z,r) {
    const s = t.surface(x,z);
    if (s.road<r || s.pad>.01 || s.cut>0 || (track!==null && Math.abs(x-track)<r+3)) return false;
    if (c && Math.abs(x-t.river[Math.round((z-cz+32)/2)][0])<11+r) return false;
    return !solids.some(o=>Math.abs(o.x-x)<o.hw+r && Math.abs(o.z-z)<o.hd+r);
  }
  // Yol kenarı direkleri ve sarkan tel
  if (t.roads.length && !t.city && !c) {
    const line=t.roads[0][0], wires=[];
    let last;
    for (const n of [3,16,29]) {
      const [x,a]=line[n], z=a+5;
      if(!clear(x,z,.32)) continue;
      const y=pole(x,z,6,.135,TIMBER);
      box(x,y-.45,z,.19,.12,2.1,SOOT);
      if(last && x-last.x>4) for(const k of [-1,1]) for(let n=0;n<10;n++) for(const u of [n/10,(n+1)/10])
        wires.push(last.x+(x-last.x)*u-cx,last.y+(y-last.y)*u-.4-3*u*(1-u),last.z+(z-last.z)*u+k*.82-cz);
      last={x,y,z};
    }
    if(wires.length) {
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
      t.group.add(new THREE.LineSegments(geo,wireMaterial));
    }
  }
  // Dalları kopmuş, yer yer iğneleri kalmış gövdeler. Konik gövde boyunca dal boyu kısalır.
  const attempts = t.city ? 0 : type==='pine'?94:type==='town'?3:type==='farm'?7:2;
  for (let i=0;i<attempts;i++) {
    const x=cx+jit(31), z=cz+jit(31);
    if (!clear(x,z,1.3)) continue;
    const h=range(5.6,14), y=yAt(x,z), r=range(.19,.39), lean=jit(.095), green=rnd()<(type==='pine' ? .16 : .48);
    const bark=shade(SOOT,range(.55,1.85));
    put(trunk,x+h*lean/2,y+h/2-.2,z,r,h+.5,r,bark,0,0,-lean);
    solids.push({x:x+lean,z,hw:r,hd:r,y0:y-.5,y1:y+h,rot:0,material:'wood',thin:true});
    for(let n=0;n<(green?19:11);n++) {
      const u=range(.25,.98), a=2.4*n+jit(.5), length=range(.55,2.6)*(1.32-.87*u), dy=jit(.26);
      const dx=Math.cos(a)*length, dz=-Math.sin(a)*length, ox=x+h*u*lean, oy=y+h*u;
      put(twig,ox+dx*.5,oy+length*dy*.5,z+dz*.5,.065,length*1.12,.065,bark,a,0,-Math.PI/2+dy);
      if (green && u>.43) {
        put(needles,ox+dx*.6,oy+dy*length,z+dz*.6,length*.75,.22+length*.09,length*.3,
          shade([.025,.039,.024,.02],range(.55,1.32)),a,0,dy);
      } else if(n%2===0) {
        put(twig,ox+dx*.58,oy+dy*length*.6+.15,z+dz*.58,.033,.48,.033,bark,a+.7,0,-.68);
      }
    }
    if (type==='pine' && i%5===0 && Math.abs(x-cx)<26 && clear(x+3,z,2.25)) {
      const y2=yAt(x+5,z);
      put(trunk,x+2.6,(y+y2)/2+.21,z,.38,5,.38,bark,0,0,-Math.PI/2+Math.atan2(y2-y,5));
      solids.push({x:x+2.6,z,hw:2.5,hd:.28,y0:Math.min(y,y2)-.2,y1:Math.max(y,y2)+.5,rot:0,material:'wood'});
    }
  }
  for (let n=0;n<65 && covers.length<3;n++) {
    const x=cx+jit(28), z=cz+jit(28), rot=rnd()*Math.PI;
    if(!clear(x,z,1.65) || covers.some(s=>Math.hypot(s.x-x,s.z-z)<7)) continue;
    const material=type==='pine'?'log':pick(['concrete','wood','sandbag']);
    covers.push({x,z,w:range(2.15,3),h:range(1,1.43),rot,material});
  }
  if (!t.city && type!=='pine' && type!=='river' && t.roads.length) {
    const [x,b]=t.roads[0][0][9], z=b-6.6;
    if(clear(x,z,2.3) && covers.every(s=>Math.hypot(s.x-x,s.z-z)>4)) {
      const rot=jit(.27), y=yAt(x,z);
      main.add(pick(palette.cars),pose(x-cx,y,z-cz,0,rot));
      solids.push({x,z,hw:2.1,hd:.88,y0:y-.2,y1:y+1.2,rot,material:'metal'});
    }
  }
  if (sites.length) {
    const s=sites[0];
    t.props.push({type:'crate',x:s.x-2,z:s.z+1.8},{type:'barrel',x:s.x+2.7,z:s.z-1.5});
  }
  for(let n=0;n<90;n++) {
    const x=cx+jit(29), z=cz+jit(29);
    if(!clear(x,z,.7) || covers.some(s=>Math.hypot(s.x-x,s.z-z)<2.3)) continue;
    if(loot.length<2) loot.push({x,z,weapon:pick(['ammo','ammo','ammo','fpv','aug','sniper','mg','launcher','shotgun'])});
    else if(t.posts.enemy.length<5) t.posts.enemy.push({x,z});
    else if(t.posts.ally.length<5) t.posts.ally.push({x,z});
    else break;
  }
  for(let i=0;i<(type==='farm'?2000:type==='city'?70:740);i++) {
    const z=cz+jit(32), x=c && i%2 ? t.river[Math.round((z-cz+32)/2)][0]+(i%4===1?1:-1)*range(6.8,10) : cx+jit(32);
    const s=t.surface(x,z);
    if(s.road<.6 || s.pad>.1 || s.cut>.02 || s.h<WATER || (track!==null && Math.abs(x-track)<1.8)) continue;
    const reed=s.bank>.08, wheat=type==='farm' && Math.sin((x+z*.24)*.53)>-.57;
    const h=range(.6,1.35)*(reed?1.52:wheat?1.25:.68);
    grass.push({x:x-cx,y:yAt(x,z)-.05,z:z-cz,h,tint:shade(wheat?[.21,.143,.04]:reed?[.094,.092,.04]:[.058,.054,.027],range(.58,1.33))});
  }
  if(grass.length) {
    const mesh=new THREE.InstancedMesh(palette.tuft,palette.grass,grass.length), tint=new THREE.Color();
    grass.forEach(({x,y,z,h,tint:rgb},n)=>{
      mesh.setMatrixAt(n,pose(x,y,z,0,jit(Math.PI)).scale(scale.set(1.35,h,1.35)));
      mesh.setColorAt(n,tint.setRGB(...rgb));
    });
    mesh.userData.sharedGeometry=true; detail.add(mesh);
  }
  if (smoke.length) {
    addSmoke(t.group,smoke,palette.time);
    t.group.children.at(-1).userData.ownMaterial=true;
  }
  if(flames.length) {
    addFlames(detail,flames,palette.time);
    detail.children.at(-1).userData.ownMaterial=true;
  }
  t.main = new THREE.Mesh(main.geometry(),palette.hard);
  t.main.receiveShadow=true; t.group.add(t.main);
  if(fine.index.length) detail.add(new THREE.Mesh(fine.geometry(),palette.hard));
}
const wireMaterial = new THREE.LineBasicMaterial({color:0x0d0c0b});

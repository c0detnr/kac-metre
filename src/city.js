// Ternograd'daki apartmanlarla aynı sıva, yırtılmış döşeme, doğrama ve gerçek duvar boşlukları.
// Altı yapı kalıbı yerel koordinatlarda bir kez hazırlanır. Parçalar yalnız konum ve katıları taşır.
import * as THREE from 'three';
import { ASH, CONCRETE, RUST, SOOT, STEEL, TIMBER, Soup, breach, createFrame, door,
  jit, mixed, pick, pose, range, reseed, rnd, rubble, shade, slab, wall, win } from './ruins.js';

const paints = [[.16,.137,.105,-.34],[.13,.135,.131,-.18],[.12,.137,.113,-.28],
  [.165,.122,.09,-.46],[.144,.146,.139,-.44],[.102,.079,.064,-.82]];
const inside = [.078,.077,.066,-1.22];
const glass = ['dark','frame','burnt','empty','boards','burnt','frame'];
const warm = [.088,.052,.026,1.14];

function tenement(style) {
  reseed(3206+style);
  const main=new Soup(), detail=new Soup(), solids=[], soots=[];
  const F=createFrame(main,solids,0,0,0,0,detail);
  const yard=style>=4, shop=style===2 || style===4;
  const X=yard?7:10, Z=yard?3.5:4.5, floors=[5,4,3,6,2,1][style], h=floors*2.9+.36;
  const out=paints[style], sign=style%2 ? -1 : 1;
  const cut = style===3 ? .42 : style===1 ? 1.55 : 1.06;
  const top = x => {
    const end = Math.max(0,x*sign-X*.18);
    return Math.max(2.65,h-end*cut-Math.min(1,end)*(.45+.6*Math.sin(x*1.7)+.33*Math.sin(x*4.2)));
  };
  const opts = {h, out, inn:inside, soots, storey:2.9};
  // Devrilmiş bölümün yanında bir oda kesiti açık kalır.
  for(const side of [-1,1]) {
    const z=side*Z, holes=[side===1 && style!==2 ? breach(0,2.9,2.6) : door(0,2.35)];
    for(let floor=0;floor<floors;floor++) {
      const y=floor*2.9;
      for(let b=yard?-2:-3;b<=(yard?2:3);b++) {
        if(!floor && !b) continue;
        const x=b*2.75;
        if(y+2.4>top(x)+.7) continue;
        const wide = shop && floor===0 && side===1;
        holes.push(win(x,wide ? 2.24 : 1.46,y+(wide ? .54 : .93),y+2.34,wide?'empty':pick(glass)));
        if(floor && side===1 && b && b%2 && top(x)>y+2.8 && rnd()<.61) {
          const rail=shade(mixed(ASH,pick([RUST,STEEL,SOOT]),.55),range(.5,1));
          F.box(2.5,.16,1.25,CONCRETE,x,y+.12,Z+.63);
          for (const k of [-1,1]) F.box(.067,.95,1.22,rail,x+k*1.19,y+.58,Z+.64);
          F.box(2.42,.86,.085,rail,x,y+.59,Z+1.19,jit(.14),0,jit(.07));
          if (rnd()<.55) detail.box(1.25,1.12,.06,shade(TIMBER,1.2),x,y+1.4,Z+.2,.12,0,jit(.1));
        }
      }
    }
    wall(F,[-X*side,z,X*side,z],{...opts,top,holes});
    // Beton şeritler kat hizasını taşır.
    for(let f=1;f<=floors;f++) {
      const len=Math.min(2*X,X*1.18+(h-f*2.9)/cut);
      F.box(len,.12,.14,shade(CONCRETE,.57),sign*(len/2-X),f*2.9,z+side*.15);
    }
    if(side===1) {
      const awning=shop ? X*1.42 : 3.36;
      F.box(awning,.13,1.54,shop?RUST:CONCRETE,0,2.87,Z+.65,.15,0,jit(.045));
      if(shop) F.box(awning,.56,.12,[.037,.071,.068,.37],0,3.26,Z+.28,0,0,-.039);
      F.box(.52,.095,.16,warm,.4,2.62,Z+.21);
    }
  }
  for (const k of [-1,1]) {
    const height=top(k*X), holes=[];
    for(let n=0;n<Math.floor(height/2.9);n++) for(const b of [-1,1])
      holes.push(win(b*1.96,1.35,n*2.9+.96,n*2.9+2.31,pick(glass)));
    wall(F,[k*X,k*Z,k*X,-k*Z],{...opts,h:height,holes});
    if (!yard) wall(F,[k*4.3,Z,k*4.3,-Z],{h:k===sign?Math.max(3,h-3):2.9,
      t:.17,out:inside,holes:[door(.15,1.8),win(-2.6)]});
  }
  F.box(2*X,.08,2*Z,shade(SOOT,1.7),0,-.018,0);
  for (let n=1;n<=floors;n++) {
    const y=2.9*n, end=Math.min(X,Math.max(X*.21,X*.18+(h-y)/cut));
    slab(F,sign===1?-X:-end,sign===1?end:X,-Z,Z,y,{solid:n===1,
      torn:sign===1?[0,.42]:[.42,0],color:shade(CONCRETE,n===1 ? .4 : .69)});
    if(n>1 && end<X-1) {
      F.box(3.6,.19,4.9,shade(CONCRETE,.7),sign*(end+1),y-1.1,jit(1.3),.14,.16,-sign*range(.5,1.2));
      for(let k=0;k<6;k++) detail.box(.035,range(.75,2),.04,RUST,sign*end,y-.67,jit(Z),jit(.6),0,jit(.45));
    }
    if(n<floors) F.box(X,.18,1.4,SOOT,-sign*X*.5,y+.08,.35);
  }
  // Beton kesit, merdiven boşluğu ve aralıklı sıcak pencere.
  if(floors>2) {
    F.box(X, h-3.3,.21,inside,-sign*X*.5,(h+2.8)/2,0);
    F.box(.16,h-3,.16,STEEL,-sign*X*.75,(h+3)/2,Z+.22);
    F.box(1.38,1.33,.03,warm,-sign*2.75,4.53,Z-.12);
    F.box(1.35,1.85,1.4,shade(ASH,.57),-sign*4.5,h+.38,-1.8);
    F.box(.062,4.6,.06,SOOT,-sign*6.1,h+1.8,2.1,0,0,jit(.15));
    for(let n=0;n<3;n++) F.box(2-n*.38,.045,.04,SOOT,-sign*6.1,h+3.9-n*.33,2.1);
  }
  // Mobilyalar orta geçişi ve karşılıklı kapıları açık bırakır.
  const x=sign*(X-2.3);
  F.box(2.1,.5,.83,TIMBER,x,.24,-Z+1.1).box(2.1,.55,.2,SOOT,x,.68,-Z+.76,-.16)
    .solid(x,-Z+1.1,1.05,.43,0,-.15,.92,'wood');
  F.box(1.54,.88,.07,TIMBER,-x,.58,1.3,.33,.28)
    .solid(-x,1.3,.76,.22,.28,0,1,'wood');
  for(let n=0;n<6;n++) detail.box(.2,.21,range(.9,2.6),TIMBER,x+jit(.5),.18,Z-2+jit(1),jit(.38),jit(.7),jit(.2));
  rubble(detail,()=>.05,0,0,X-.35,Z-.25,0,66,.32);
  return {main:main.geometry(),detail:detail.geometry(),solids,soots};
}

export const cityKit = () => paints.map((_,i)=>tenement(i));

/** Duvarlar yalnız değdikleri parçaya eklenir. Komşuya taşanlar orada da bulunur. */
export function addWalls(t,s,palette) {
  const a=s.rot, c=Math.cos(a), b=Math.sin(a);
  for (const o of palette.city[s.style].solids) {
    const x=s.x+o.x*c+o.z*b, z=s.z-o.x*b+o.z*c, rot=a+o.rot, u=Math.abs(Math.cos(rot)), v=Math.abs(Math.sin(rot));
    if (Math.abs(x-t.x)-o.hw*u-o.hd*v>33 || Math.abs(z-t.z)-o.hw*v-o.hd*u>33) continue;
    t.solids.push({...o,x,z,rot,y0:s.y+o.y0,y1:s.y+o.y1});
  }
  t.roofs.push(s);
}

export function addBlock(t,s,palette,stains) {
  const model=palette.city[s.style], matrix=pose(s.x-t.x,s.y,s.z-t.z,0,s.rot);
  for(const [geo,parent] of [[model.main,t.group],[model.detail,t.detail]]) {
    const mesh=new THREE.Mesh(geo,palette.hard);
    mesh.applyMatrix4(matrix); mesh.receiveShadow=true; mesh.userData.sharedGeometry=true;
    parent.add(mesh);
    if (parent===t.group) t.buildings.push(mesh);
  }
  for (const m of model.soots) stains.push(matrix.clone().multiply(m));
  addWalls(t,s,palette);
}

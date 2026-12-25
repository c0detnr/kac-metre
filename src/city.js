// Şehrin binaları. Kalıplar yerel koordinatlarda bir kez kurulur: yakın yapı, yalnız yakından görünen eşya, perde ve uzak model.
// Parçalar kalıbı paylaşır, yalnız konum, katı ve birleşik uzak modeli taşır. Aynı kalıbın ikinci kullanımı aynalanır.
import * as THREE from 'three';
import { bed, shelf, sofa, stove, table } from './bridge.js';
import { ASH, BLACK, CONCRETE, RUST, SOOT, STEEL, TIMBER, WHITE, Soup, breach, createFrame, door,
  jit, mixed, mound, pick, pose, range, reseed, rnd, rubble, shade, slab, wall, win } from './ruins.js';

const FLOOR = 2.9, PI = Math.PI;
const paints = [[.16,.137,.105,-.34],[.13,.135,.131,-.18],[.124,.132,.112,-.28],[.165,.122,.09,-.46],
  [.144,.146,.139,-.44],[.102,.079,.064,-.82],[.121,.129,.132,-.3],[.152,.112,.098,-.36],[.172,.163,.138,-.22]];
const inside = [.078,.077,.066,-1.22], warm = [.088,.052,.026,1.14], hollow = [.026,.025,.024,.1];
const papers = [[.15,.125,.075,.02],[.088,.104,.092,.02],[.14,.085,.075,.02],[.108,.113,.122,.02],[.16,.15,.125,.02]];
const glass = ['dark','frame','burnt','empty','boards','burnt','frame'];

// Tabela harfleri: birim karede çizgi parçaları
const LETTERS = {
  A:[[0,0,.5,1],[.5,1,1,0],[.2,.38,.8,.38]], B:[[0,0,0,1],[0,1,.85,.9],[.85,.9,.75,.5],[0,.5,.95,.5],[.95,.5,.9,.05],[0,0,.9,.03]],
  C:[[0,0,0,1],[0,1,1,1],[0,0,1,0]], E:[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]], F:[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5]],
  I:[[.5,0,.5,1]], K:[[0,0,0,1],[0,.45,1,1],[.3,.62,1,0]], M:[[0,0,0,1],[0,1,.5,.4],[.5,.4,1,1],[1,1,1,0]],
  N:[[0,0,0,1],[0,1,1,0],[1,0,1,1]], R:[[0,0,0,1],[0,1,.9,1],[.9,1,.9,.5],[.9,.5,0,.5],[.4,.5,1,0]],
  G:[[1,.85,.5,1],[.5,1,0,.8],[0,.8,0,.2],[0,.2,.5,0],[.5,0,1,.1],[1,.1,1,.5],[1,.5,.55,.5]], T:[[.5,0,.5,1],[0,1,1,1]], Z:[[0,1,1,1],[1,1,0,0],[0,0,1,0]],
};
function lettering(F, text, x, y, z, size, color) {
  [...text].forEach((c,n) => {
    const lost=rnd(), at=x+(n-(text.length-1)/2)*size*1.05, drop=lost<.12?-.16:0, tilt=lost<.12?.2:0;
    if (lost>.94) return;
    for (const [a,b,u,v] of LETTERS[c]) {
      const dx=(u-a)*size*.68, dy=(v-b)*size;
      F.box(Math.hypot(dx,dy)+.06,.08,.06,color,at+((a+u)/2-.5)*size*.68,y+(b+v)/2*size+drop,z,0,0,Math.atan2(dy,dx)+tilt);
    }
  });
}

/** Koşulu sağlayan kesintisiz x aralıkları. */
function runs(X, ok) {
  const list=[];
  for (let x=-X, open=false; x<X; x+=.5) {
    if (ok(x+.25)) { if (open) list.at(-1)[1]=x+.5; else list.push([x,x+.5]); open=true; } else open=false;
  }
  return list;
}

/** Duvarın yakın, uzak ve katı hâli. Üst katların katısı yıkık kenarı ve açılmış odaları izler. */
function facade(M, F, D, Q, seg, {top, holes, paint, h}) {
  const [x0,z0,x1,z1]=seg, l=Math.hypot(x1-x0,z1-z0), alongX=Math.abs(x1-x0)>Math.abs(z1-z0), start=alongX?x0:z0, dir=Math.sign(alongX?x1-x0:z1-z0);
  const height=s=>Math.min(h,top(start+dir*s)), own=holes.map(o=>({...o,s:Math.abs(o.p-start)})), sooty=M.soots.length;
  const W=wall(F,seg,{h,top,holes,out:paint,inn:inside,soots:M.soots,storey:FLOOR}), base=W.matrix(0,0,0).invert();
  // İs duvarın üst kenarından havaya taşmasın.
  for (let n=M.soots.length-1;n>=sooty;n--) {
    const e=base.clone().multiply(M.soots[n]).elements, room=height(Math.min(l,Math.max(0,e[12])))-e[13], tall=Math.hypot(e[4],e[5],e[6]);
    if (room<.7) M.soots.splice(n,1); else if (tall*.5>room) M.soots[n].scale(new THREE.Vector3(1,room*2/tall,1));
  }
  const gap=(s,y=0)=>own.find(o=>o.kind==='blast' && Math.abs(s-o.s)<o.w/2 && y<o.y1);
  const angle=Math.atan2(z0-z1,x1-x0), at=(s,y,z)=>Q.matrix(x0,0,z0,0,angle).multiply(pose(s,y,z));
  if (M.solids.at(-1).y0===FLOOR) M.solids.pop();
  const parts=[], count=Math.ceil(l/1.25), step=l/count;
  for (let n=0;n<count;n++) {
    const s=(n+.5)*step, y=height(s), o=gap(s), cuts=o ? [[FLOOR,o.y0],[o.y1,y]] : [[FLOOR,y]];
    for (const [a,b] of cuts) {
      if (b-a<.3) continue;
      const last=parts.findLast(p=>Math.abs(p[1]-n*step)<.01 && Math.abs(p[2]-a)<.1 && Math.abs(p[3]-b)<.9);
      if (last) { last[1]+=step; last[3]=Math.max(last[3],b); } else parts.push([n*step,(n+1)*step,a,b]);
    }
  }
  for (const [a,b,lo,hi] of parts) {
    const k=(a+b)/2/l;
    F.solid(x0+(x1-x0)*k,z0+(z1-z0)*k,(b-a)/2,.15,angle,lo,hi,'concrete');
  }
  // Uzakta tek yüz: üst kenar aynı, boşluklar koyu dörtgen.
  const even=height(.1)===h && height(l-.1)===h && height(l/2)===h && height(l/4)===h && height(l*.75)===h, bays=even?1:count;
  const skin=new THREE.PlaneGeometry(l,1,bays,1), p=skin.attributes.position;
  for (let n=0;n<p.count;n++) {
    const s=p.getX(n)+l/2, o=gap(s), y=height(Math.min(l-.05,Math.max(.05,s)));
    p.setXY(n,s,p.getY(n)<0 ? -.4 : o && y<o.y1+.3 ? Math.min(y,o.y0) : y);
  }
  Q.soup.add(skin,at(0,0,.15),paint);
  for (const o of own) {
    if (height(o.s)<o.y1+.3) continue;
    Q.soup.add(new THREE.PlaneGeometry(o.w,o.y1-o.y0),at(o.s,(o.y0+o.y1)/2,.2),o.kind==='boards'?shade(TIMBER,.6):o.kind==='breach' || o.kind==='blast'?hollow:BLACK);
  }
  // Mermi izleri kümelenir, boşluğun üstüne düşen atlanır.
  for (let n=0;n<4;n++) {
    const s0=range(1,l-1), y0=range(.7,Math.min(8,h-1)), wide=range(.4,1.5);
    for (let k=0;k<13;k++) {
      const s=s0+jit(wide), y=y0+jit(wide*.6), r=range(.025,.1);
      if (s<.2 || s>l-.2 || y<.3 || y>height(s)-.4 || own.some(o=>Math.abs(s-o.s)<o.w/2+.1 && y>o.y0-.1 && y<o.y1+.1)) continue;
      M.detail.add(new THREE.CircleGeometry(r,5),D.matrix(x0,0,z0,0,angle).multiply(pose(s,y,.162+r*.05,0,0,rnd()*3)),r>.07?[.095,.05,.036,.02]:shade(ASH,range(.25,.6)));
    }
  }
  return W;
}

/** Açılmış cephenin ardındaki odalar: duvar kâğıdı, bölme, eşya, sarkan demir. */
function rooms(M, at, F, D, Q, {X, Z, back, o, sky}) {
  const from=Math.round(o.y0/FLOOR), a=Math.max(-X+.2,o.p-o.w/2-.7), b=Math.min(X-.2,o.p+o.w/2+.7);
  for (let n=from;n*FLOOR<o.y1-.8;n++) {
    const y=n*FLOOR+.22, high=FLOOR-.24, split=o.p+jit(o.w*.18);
    for (const [l,r] of [[a,split],[split,b]]) {
      const paper=pick(papers), mid=(l+r)/2, w=r-l, G=createFrame(M.main,[],...pose(at[0],0,at[1],0,at[2]).multiply(pose(mid,y,0)).elements.slice(12,15),at[2],M.detail);
      F.box(w,high,.05,paper,mid,y+high/2,back+.13);
      // Uzak cephede delik yoktur: oda, duvarın önünde koyu bir pano olur.
      if (sky) Q.box(w,high,.05,paper,mid,y+high/2,back+.13); else Q.box(w-.9,high*.72,.03,shade(paper,.62),mid,y+high*.45,Z+.24);
      for (let k=0;k<w/.42;k++) D.box(.13,high-.12,.02,shade(paper,.68),l+.2+k*.42,y+high/2,back+.165);
      D.box(w,.16,.04,TIMBER,mid,y+.08,back+.17);
      D.box(.62,.5,.05,shade(TIMBER,.7),mid+jit(.6),y+1.6,back+.2,0,0,jit(.3)).box(.48,.36,.055,papers[n%5],mid,y+1.6,back+.205);
      D.box(.02,.7,.02,BLACK,mid,y+high-.35,(back+Z)/2,0,0,jit(.2)).box(.26,.16,.26,WHITE,mid,y+high-.75,(back+Z)/2);
      const kind=rnd(), z=back+.75;
      if (kind<.3) bed(G,jit(.2),z,jit(.1));
      else if (kind<.55) sofa(G,jit(.3),z,PI+jit(.15));
      else if (kind<.8) { stove(G,-w/4,z-.2,0); table(G,w/5,z+.9,jit(.6),rnd()<.5); }
      else shelf(G,-w/5,z-.3,jit(.05));
      if (rnd()<.6) shelf(G,w/2-.5,z+1.1,-PI/2,false); else table(G,0,z+1.6,jit(1),rnd()<.6);
    }
    for (const x of [a,split,b]) for (const K of sky ? [F,Q] : [F]) K.box(.15,high,Z-back-.3,inside,x,y+high/2,(Z+back)/2-.1);
    for (let k=0;k<7;k++) D.box(.024,range(.4,1.3),.024,shade(RUST,.6),range(a+.5,b-.5),y-.35,Z+range(-.1,.15),jit(.6),0,jit(.5));
    if (n>from && rnd()<.75) for (const K of [F,Q]) K.box(range(1.2,2.2),.2,1.5,shade(CONCRETE,.7),o.p+jit(o.w*.22),y-.72,Z-.1,range(.6,1.1),jit(.15),jit(.2)); // sarkan döşeme
  }
  F.solid((a+b)/2,back,(b-a)/2,.1,0,FLOOR,o.y1,'concrete');
}

/** Bir kanat. Yerel x boyunca uzanır, ön yüz +z. L yapıda ikinci kanat döndürülür. */
function wing(M, at, spec) {
  const {X, Z, floors, paint, pitch=2.75, roof='flat', top:cut=()=>99, open=[], balconies=[], doors={front:[0],back:[0]},
    shop, ends=[1,-1], windows=[1.46,.93,2.34], stairs, clean, rooms:layout=true} = spec;
  const F=createFrame(M.main,M.solids,at[0],0,at[1],at[2],M.detail), D=createFrame(M.detail,[],at[0],0,at[1],at[2]), Q=createFrame(M.far,[],at[0],0,at[1],at[2]);
  const both=(...a)=>{ F.box(...a); Q.box(...a); };
  const eaves=floors*FLOOR+(roof==='flat'?.62:.3), rise=roof==='flat'?0:Z*(spec.steep ?? .52), bays=Math.floor((X-1.1)/pitch), top=x=>Math.min(eaves,cut(x));
  const [w,lo,hi]=windows, back=-Z*.12;
  for (const side of [1,-1]) {
    const holes=[], own=side===1?open:[], gates=side===1?doors.front:doors.back;
    gates.forEach((p,n)=>holes.push(n ? breach(p,2.2,2.35) : door(p,p?1.6:2.4)));
    for (const o of own) holes.push({kind:'blast',...o});
    for (let n=0;n<floors;n++) for (let b=-bays;b<=bays;b++) {
      const x=b*pitch, y=n*FLOOR, wide=shop && !n && side===1, ww=wide?pitch-.5:!b && floors>3?.95:w;
      if (gates.some(p=>!n && Math.abs(p-x)<ww/2+1.15) || own.some(o=>Math.abs(x-o.p)<(o.w+ww)/2+.35 && y+hi>o.y0-.3 && y+lo<o.y1+.3)) continue;
      if (y+hi>cut(x)-.1 && rnd()<.7) continue;
      const kind=wide?'empty':clean && rnd()<.55?'dark':pick(glass), hang=balconies.includes(b) && n>(shop?1:0) && side===1;
      const lift=!b && floors>3 && n ? -.62 : 0; // merdiven boşluğunun penceresi yarım kat aşağıda
      holes.push(win(x,hang?w*1.25:ww,y+(wide?.5:hang?.3:lo)+lift,y+hi+lift,kind));
      if (cut(x)<y+hi+.5) continue;
      if (hang && rnd()<.86) {
        const fall=rnd()<.16?range(.25,.7):0, rail=shade(mixed(spec.accent ?? ASH,pick([RUST,STEEL,SOOT]),range(.1,.6)),range(.7,1.1));
        both(pitch-.3,.16,1.2,shade(CONCRETE,.85),x,y+.12,Z+.6,fall*.5,0,fall*.3);
        if (!fall) {
          if (rnd()<.82) both(pitch-.36,.86,.07,rail,x+jit(.05),y+.6,Z+1.16,jit(.12),0,jit(.06));
          for (const k of [-1,1]) if (rnd()<.85) F.box(.06,.9,1.14,rail,x+k*(pitch/2-.18),y+.6,Z+.6);
          if (rnd()<.4) D.box(1.25,1.12,.05,shade(TIMBER,1.2),x,y+1.5,Z+.24,.1,0,jit(.1));
        } else for (let k=0;k<5;k++) D.box(.024,range(.5,1.2),.024,shade(RUST,.6),x+jit(1),y-.3,Z+range(.2,1),jit(.6),0,jit(.6));
      } else if (n && kind!=='dark' && kind!=='boards' && rnd()<.2) drape(M,F,x,y+hi-.05,side*(Z+.2),side,w);
    }
    facade(M,F,D,Q,[-X*side,side*Z,X*side,side*Z],{top:cut,holes,paint,h:eaves});
    // Kat silmesi yalnız duvarın ayakta kaldığı yerde
    for (let n=1;n<=floors;n+=spec.belt ?? 1) for (const [a,b] of runs(X,x=>cut(x)>n*FLOOR+.4 && !own.some(o=>Math.abs(x-o.p)<o.w/2+.4 && n*FLOOR>o.y0-.3 && n*FLOOR<o.y1+.3)))
      if (b-a>1) F.box(b-a,.12,.12,shade(CONCRETE,.6),(a+b)/2,n*FLOOR,side*(Z+.17));
    if (spec.panel) for (let b=-bays-.5;b<=bays+.5;b++) for (let n=1;n<floors;n++) {
      const x=b*pitch, y=n*FLOOR;
      if (cut(x)<y+3 || own.some(o=>Math.abs(x-o.p)<o.w/2+.2 && y+2.9>o.y0 && y<o.y1)) continue;
      D.box(.05,FLOOR,.02,shade(SOOT,1.6),x,y+FLOOR/2,side*(Z+.156));
      if (spec.accent && n%2 && side===1 && Math.abs(b)>1) D.box(pitch-1.62,1.42,.03,spec.accent,x,y+1.62,side*(Z+.16));
    }
  }
  for (const k of ends) {
    const holes=[];
    for (let n=0;n<floors;n++) for (const b of spec.panel ? [0] : [-1,1]) if (n*FLOOR+hi<cut(k*(X-.2))-.1 && rnd()<.86) holes.push(win(b*Z*.44,1.25,n*FLOOR+.96,n*FLOOR+2.31,pick(glass)));
    const gable=roof==='flat' || cut(k*(X-.2))<eaves ? ()=>Math.max(1.4,cut(k*(X-.2))) : z=>eaves+rise*(1-Math.abs(z)/Z);
    facade(M,F,D,Q,[k*X,k*Z,k*X,-k*Z],{top:gable,holes,paint,h:roof==='flat'?eaves:eaves+rise});
  }
  // Döşemeler ve yıkık uçları
  F.box(2*X,.08,2*Z,shade(SOOT,1.7),0,-.018,0);
  for (let n=1;n<=floors;n++) {
    const y=n*FLOOR;
    for (const [a,b] of runs(X,x=>cut(x)>y+.05)) {
      const torn=[a>-X?.42:0,b<X?.42:0];
      slab(F,a,b,-Z+.05,Z-.1,y,{solid:n===1 || cut((a+b)/2)<y+FLOOR || n===floors,torn,color:n===floors && roof==='flat'?shade(SOOT,2.2):shade(CONCRETE,n===1?.42:.66)});
      if (n===floors || torn[0] || torn[1]) Q.box(b-a,.2,2*Z-.2,n===floors?shade(SOOT,2.2):shade(CONCRETE,.66),(a+b)/2,y+.1,0);
      if (n===1) M.roofs.push({at,x:(a+b)/2,w:b-a,d:2*Z});
      for (const [edge,k,on] of [[a,-1,torn[0]],[b,1,torn[1]]]) {
        if (!on) continue;
        if (n>1 && rnd()<.8) both(range(1.6,2.8),.2,range(2.5,5),shade(CONCRETE,.7),edge+k*.75,y-.75,jit(Z*.35),jit(.15),jit(.2),-k*range(.6,1.2));
        for (let i=0;i<9;i++) D.box(.024,range(.6,1.7),.024,shade(RUST,.6),edge+k*range(0,.5),y-.3,jit(Z-.3),jit(.6),0,k*range(.1,1));
      }
      // Yıkığa bakan oda bölmesi: iç yüzler açıkta kalır
      if (n>1 && (torn[0] || torn[1])) for (const [edge,k,on] of [[a,1,torn[0]],[b,-1,torn[1]]]) if (on && b-a>4) {
        const paper=pick(papers), z=(back+Z)/2;
        for (const K of [F,Q]) { K.box(.14,FLOOR-.22,Z-back-.4,paper,edge+k*2.6,y-FLOOR/2+.1,z); K.box(.14,FLOOR-.22,Z+back-.3,pick(papers),edge+k*3.1,y-FLOOR/2+.1,(back-Z)/2); }
        for (let i=0;i<8;i++) D.box(.02,FLOOR-.3,.14,shade(paper,.68),edge+k*2.52,y-FLOOR/2+.1,back+.5+i*.6);
        const G=createFrame(M.main,[],...pose(at[0],0,at[1],0,at[2]).multiply(pose(edge+k*1.7,y-FLOOR+.22,z)).elements.slice(12,15),at[2]+k*PI/2,M.detail);
        pick([bed,sofa,(...a)=>shelf(...a),(...a)=>table(...a,true)])(G,0,-.2,jit(.2));
      }
    }
  }
  if (floors>1) for (const [a,b] of runs(X-.2,x=>cut(x)>FLOOR*2)) {
    const peak=x=>Math.min(eaves-.4,cut(x)-.5);
    if (cut(a+.2)<eaves || cut(b-.2)<eaves || cut((a+b)/2)<eaves) wall(F,[a,back,b,back],{h:eaves-.4,t:.16,base:FLOOR,top:peak,out:inside,solid:null});
    else F.box(b-a,eaves-.4-FLOOR,.16,inside,(a+b)/2,(eaves-.4+FLOOR)/2,back);
  }
  for (const o of open) rooms(M,at,F,D,Q,{X,Z,back,o,sky:top(o.p)<o.y1+.3});

  // Zemin kat: bölmeler, kırık merdiven ve eşya orta geçişi açık bırakır.
  if (layout) {
    for (const k of [-1,1]) if (X>6) {
      const x=k*range(4,4.7);
      wall(F,[x,Z,x,-Z],{h:Math.max(1.6,Math.min(FLOOR,cut(x)-.3)),t:.17,out:inside,base:0,holes:[door(jit(.4),1.8),win(k*jit(.2)-Z*.6,1.2)]});
    }
    if (stairs) {
      const x=stairs*(X-4.6), z=-Z+.95;
      for (let n=0;n<8;n++) if (n<6 || rnd()<.5) F.box(.3,.13,1.25,shade(CONCRETE,.8),x+stairs*n*.29,.22+n*.21,z+(n>5?.15:0),n>5?.3:0,0,jit(n*.012));
      F.box(2.2,.16,1.2,shade(CONCRETE,.55),x+stairs*.9,.62,z,0,0,stairs*.63);
      F.solid(x+stairs*.95,z,1.15,.62,0,-.1,1.5,'concrete').box(2.3,.03,1.35,BLACK,x+stairs*1.2,FLOOR-.02,z);
      F.box(2.6,.05,.05,RUST,x+stairs*1,1.55,z+.62,0,0,stairs*.6);
    }
  }
  return {F,D,Q,both,eaves,rise,back,top,cut};
}

/** Pencereden dışarı sarkan perde. Bütün perdeler parçada tek çizim olur. */
function drape(M, F, x, y, z, side, w) {
  const h=range(1.1,2.3), wide=w*range(.4,.8), tone=pick([[.17,.16,.137],[.072,.055,.039],[.076,.091,.088],[.13,.12,.1],[.06,.062,.06],[.1,.045,.04]]);
  const cloth=new THREE.PlaneGeometry(wide,h,3,3), p=cloth.attributes.position, colors=[];
  for (let k=0;k<p.count;k++) {
    const u=k%4, v=Math.floor(k/4)/3;
    p.setXYZ(k,p.getX(k),-v*h+jit(.035),.07*Math.sin(u*2.4)+v*v*.23);
    colors.push(...tone.map(a=>a*(.85+.15*Math.sin(2*u))),v*v);
  }
  cloth.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
  M.cloth.add(cloth,F.matrix(x+jit(w*.2),y,z,0,side>0?0:PI));
}

function flatRoof({D,both,cut,eaves}, X, Z) {
  const y=eaves-.4, up=runs(X,x=>cut(x)>eaves), [a,b]=up.sort((p,q)=>q[1]-q[0]-p[1]+p[0])[0] ?? [0,0];
  if (b-a<5) return;
  const x=(a+b)/2+jit((b-a)*.2);
  both(2.6,1.9,2.2,shade(ASH,.6),x,y+.95,-Z*.35);
  both(2.9,.12,2.5,SOOT,x,y+1.95,-Z*.35);
  D.box(.8,1.6,.03,BLACK,x,y+.85,-Z*.35+1.12);
  for (let n=0;n<4;n++) both(.55,range(.6,1.2),.7,shade(CONCRETE,range(.45,.8)),range(a+.8,b-.8),y+.4,jit(Z*.7));
  for (const k of [-1,1]) if (rnd()<.7) {
    const px=range(a+1,b-1), lean=jit(.2);
    D.box(.06,3.4,.06,SOOT,px,y+1.6,k*Z*.5,0,0,lean);
    for (let n=0;n<4;n++) D.box(1.5-n*.28,.04,.04,SOOT,px-lean*(3-n*.3),y+3.1-n*.3,k*Z*.5);
  }
  for (let n=0;n<14;n++) D.box(range(.3,1),.12,range(.3,.8),shade(ASH,range(.3,.9)),range(a,b),y+.08,jit(Z-.6),0,rnd()*3);
}

function pitchedRoof({F,D,both,cut,eaves,rise}, X, Z, color, {burnt=0, dormers=0}={}) {
  const slope=Math.atan2(rise,Z), len=Math.hypot(rise,Z)+.55;
  for (const [a,b] of runs(X,x=>cut(x)>eaves)) {
    F.box(b-a+.1,.16,.3,shade(TIMBER,.6),(a+b)/2,eaves-.12,Z+.2);
    const count=Math.max(1,Math.round((b-a)/1.7)), w=(b-a)/count;
    for (let n=0;n<=count;n++) for (const k of [-1,1]) {
      const x=a+n*w, edge=(n===0 && a>-X) || (n===count && b<X);
      D.box(.1,.17,len,shade(TIMBER,.5),x,eaves+rise/2-.1,k*(Z/2+.1),k*slope,0,edge?jit(.12):0);
      if (n===count || rnd()<burnt) continue;
      const loose=rnd()<.16, short=rnd()<.13?range(.35,.7):1;
      both(w+.04,.07,len*short,shade(color,range(.72,1.12)),x+w/2,eaves+rise/2+(short<1?(1-short)*rise*.5:0)+(loose?.12:0),k*(Z/2+.12-(1-short)*Z*.5),k*slope+(loose?jit(.1):0),0,loose?jit(.08):0);
    }
    if (b-a>4) for (const x of [a+range(1,2),b-range(1,2)]) both(.75,1.5+rise*.4,.6,[.09,.05,.04,-.9],x,eaves+rise*.85,jit(Z*.3),0,0,jit(.05));
    for (let n=0;n<dormers;n++) {
      const x=a+(b-a)*(n+.5)/dormers;
      both(1.3,1.2,1.5,shade(ASH,.6),x,eaves+rise*.35+.2,Z*.52); both(1.55,.1,1.9,color,x,eaves+rise*.35+.84,Z*.55,.12);
      both(.8,.75,.05,BLACK,x,eaves+rise*.35+.25,Z*.52+.76);
    }
  }
}

/** Yıkığın dibindeki moloz: üstünde siper alınır. */
function heap(M, x, z, hw, hd, h, rot=0) {
  mound(M.main,M.detail,M.solids,()=>0,x,z,hw,hd,rot,h,{chunks:26,big:1});
  M.far.box(hw*1.7,h*.7,hd*1.7,shade(CONCRETE,.5),x,h*.3,z,0,rot);
  rubble(M.detail,()=>.05,x,z,hw+1,hd+.7,rot,30,.42);
}

// Üst kenar eğrileri: uç çökmesi, çatıdan inen çentik
const rough = x => .33*Math.sin(x*4.2)+.45*Math.sin(x*1.7);
const fallen = (k,h,from,slope,least=2.95) => x => k*x<from ? 99 : Math.max(least+.15*Math.sin(x*3),h-(k*x-from)*slope+rough(x));
const notch = (p,w,y) => x => Math.abs(x-p)>w ? 99 : y+(Math.abs(x-p)/w)**2*4+rough(x);
const hole = (p,w,from,floors,y=.15) => ({p,w,y0:from*FLOOR+y,y1:(from+floors)*FLOOR-.35});

function model(seed, build) {
  reseed(3206+seed*7919);
  const M={main:new Soup(),detail:new Soup(),far:new Soup(),cloth:new Soup(),solids:[],soots:[],roofs:[]};
  build(M);
  const {solids,soots}=M, out={solids,soots};
  for (const k of ['main','detail','far','cloth']) out[k]=M[k].geometry();
  out.roofs=M.roofs.map(({at,x,w,d})=>{ const p=pose(at[0],0,at[1],0,at[2]).multiply(pose(x,0,0)).elements; return {x:p[12],z:p[14],rot:at[2],w,d}; });
  return out;
}
const flatFurniture = (M,X,Z) => {
  const F=createFrame(M.main,M.solids,0,0,0,0,M.detail);
  for (const k of [-1,1]) {
    pick([sofa,bed])(F,k*(X-1.9),Z-1.1,jit(.2));
    pick([(...a)=>table(...a,rnd()<.5),(...a)=>shelf(...a)])(F,k*2.7,-Z+1,jit(.3));
    stove(F,k*(X-.8),-.6,-k*PI/2);
  }
  rubble(M.detail,()=>.05,0,0,X-.35,Z-.25,0,56,.3);
};

/** 5-9 katlı panel blok */
function panel(M, {floors, cut, open, paint, accent, balconies, extra, piles=[]}) {
  const X=10, Z=4.5, W=wing(M,[0,0,0],{X,Z,floors,paint:paints[paint],accent,panel:true,cut,top:cut,open,balconies,belt:1,stairs:floors%2?1:-1,doors:extra});
  flatRoof(W,X,Z);
  W.both(3.4,.16,1.7,CONCRETE,0,2.75,Z+.85,.03); // giriş saçağı
  for (const k of [-1,1]) W.F.box(.14,2.75,.14,CONCRETE,k*1.5,1.37,Z+1.5);
  if (!open && rnd()<.7) W.F.box(1.3,1.25,.03,warm,pick([-5.5,-2.75,2.75]),pick([1,2,3])*FLOOR+1.7,Z-.1);
  flatFurniture(M,X,Z);
  for (const p of piles) heap(M,...p);
}
/** 3-5 katlı bitişik apartman, zemini dükkân olabilir */
function row(M, {floors, cut, open, paint, roof='gable', color=RUST, burnt, dormers, balconies=[], doors, sign, pitch=2.9, steep, piles=[], clean}) {
  const X=10, Z=4.5, W=wing(M,[0,0,0],{X,Z,floors,paint:paints[paint],top:cut,open,roof,pitch,balconies,doors,shop:!!sign,steep,clean,windows:sign?[1.3,.8,2.35]:[1.15,.72,2.4],stairs:sign?0:floors%2?-1:1});
  if (roof==='flat') flatRoof(W,X,Z); else pitchedRoof(W,X,Z,color,{burnt,dormers});
  for (const side of [1,-1]) for (const [a,b] of runs(X,x=>W.cut(x)>W.eaves)) W.both(b-a+.1,.26,.42,shade(paints[paint],1.12),(a+b)/2,W.eaves-.3,side*(Z+.22)); // korniş
  if (!sign) {
    W.F.box(3,.14,1.3,CONCRETE,0,2.72,Z+.65,.12,0,jit(.05));
    for (let b=-3;b<=3;b++) for (let n=1;n<floors;n++) if (b && rnd()<.7 && W.cut(b*pitch)>n*FLOOR+3 && !(open ?? []).some(o=>Math.abs(b*pitch-o.p)<o.w/2+.9 && n*FLOOR+2.6>o.y0 && n*FLOOR<o.y1)) W.F.box(1.55,.13,.14,shade(paints[paint],1.2),b*pitch,n*FLOOR+2.52,Z+.2);
    flatFurniture(M,X,Z);
  } else storefront(M,W,X,Z,sign);
  for (const p of piles) heap(M,...p);
}
const shops = {
  ECZANE:{board:[.03,.085,.062,.3],ink:WHITE}, MARKET:{board:[.12,.035,.026,.3],ink:WHITE}, KAFE:{board:[.05,.036,.026,.2],ink:[.24,.18,.09,.2]},
  FIRIN:{board:[.14,.09,.03,.3],ink:SOOT}, BERBER:{board:[.035,.05,.085,.3],ink:WHITE},
};
function storefront(M, {F,D,both}, X, Z, sign) {
  const {board,ink}=shops[sign], k=sign.length%2?1:-1, x=k*5.6;
  both(8.4,.82,.12,board,x,3.02,Z+.3,.04,0,jit(.03));
  lettering(D,sign,x,2.72,Z+.42,.56,ink);
  both(8.2,.07,1.5,shade(board,1.4),x+jit(.2),2.5,Z+.95,.2,0,jit(.05));
  both(7.6,.66,.1,shade(ASH,.5),-x,3.02,Z+.28,-.05,0,jit(.05));
  for (let n=0;n<4;n++) D.box(.1,range(1.4,2.3),.04,STEEL,-x-2.6+n*1.7,1.4,Z-.02,0,0,jit(.12)); // eğrilmiş kepenk dikmeleri
  if (sign==='ECZANE') { // cepheden çıkan söndürülmüş haç
    const px=x-k*4.7;
    both(.09,.95,.95,board,px,4.4,Z+.75); both(.12,.24,.75,WHITE,px,4.4,Z+.75); both(.12,.75,.24,WHITE,px,4.4,Z+.75);
  }
  if (sign==='KAFE') {
    for (const [a,b] of [[-7.6,2.2],[-6,-1.4],[6.2,2.4],[7.8,-.8]]) { table(F,a,b,jit(1),rnd()<.4); D.box(.42,.05,.42,RUST,a+.9,.45,b+.3,jit(.5),1,0); }
    F.box(3,1.02,.62,TIMBER,6.6,.5,-2.9).solid(6.6,-2.9,1.5,.31,0,0,1.02,'wood');
  } else for (const s of [-1,1]) {
    for (const a of [5.7,7.6]) shelf(F,s*a,jit(.2),jit(.1),rnd()<.25);
    shelf(F,s*9.4,1.6,-s*PI/2); shelf(F,s*7,-3.9,0);
    F.box(1.9,.95,.6,TIMBER,s*2.8,.47,1.6,0,jit(.2)).solid(s*2.8,1.6,.95,.3,0,0,.95,'wood');
  }
  // Raflardan dökülen kutular
  for (let n=0;n<46;n++) D.box(range(.1,.3),range(.08,.26),range(.1,.24),shade(pick([WHITE,RUST,board,TIMBER,[.12,.1,.04,.05]]),range(.6,1.1)),jit(X-.6),.1,jit(Z-.5),0,rnd()*3);
  rubble(M.detail,()=>.05,0,0,X-.35,Z-.25,0,40,.26);
}

/** Köşe apartmanı: 20 m'lik ön kanat, +x yanında arkaya dönen ikinci kanat, köşede kule. Avlunun boş yanında duvar. */
function corner(M, {floors, cut, wingCut, open, paint, roof, color, tower, balconies, piles=[]}) {
  const X=10, Z=4.5, shift=3, o={floors,paint:paints[paint],roof,pitch:2.75,windows:[1.3,.75,2.35]};
  const A=wing(M,[0,shift,0],{...o,X,Z,top:cut,open,balconies,doors:{front:[0,-6.9],back:[0]},stairs:-1});
  // İkinci kanat: yerel +x arkaya (−z) bakar, ön yüzü dış yana (+x)
  const B=wing(M,[6.2,-4.5,PI/2],{...o,floors:floors-1,X:3,Z:3.8,top:wingCut,ends:[1],doors:{front:[],back:[.4]},rooms:false});
  for (const [W,a,b] of [[A,X,Z],[B,3,3.8]]) if (roof==='flat') flatRoof(W,a,b); else pitchedRoof(W,a,b,color);
  if (tower) {
    const T=createFrame(M.main,M.solids,7.3,A.eaves,shift+1.8,0,M.detail), q=createFrame(M.far,[],7.3,A.eaves,shift+1.8,0), r=2.7;
    for (const [n,seg] of [[-r,r,r,r],[r,r,r,-r],[r,-r,-r,-r],[-r,-r,-r,r]].entries()) {
      wall(T,seg,{h:2.9,base:-.4,out:paints[paint],inn:inside,holes:[win(0,1.5,.6,2.2,n?'dark':'burnt')],solid:null});
      q.box(n%2?.1:2*r,3.2,n%2?2*r:.1,paints[paint],n===1?r:n===3?-r:0,1.3,n===0?r:n===2?-r:0);
      q.box(n%2?.14:1.5,1.6,n%2?1.5:.14,BLACK,n===1?r:n===3?-r:0,1.4,n===0?r:n===2?-r:0);
    }
    for (const K of [T,q]) K.box(2*r+.5,.2,2*r+.5,shade(CONCRETE,.8),0,2.95,0).add(new THREE.ConeGeometry(r*1.5,tower,4,1,true),color,0,3+tower/2,0,0,PI/4,0);
    T.solid(0,0,r,r,0,0,3.1,'concrete');
  }
  const Y=createFrame(M.main,M.solids,0,0,0,0,M.detail);
  Y.box(.26,1.9,5.9,shade(CONCRETE,.6),-9.87,.75,-4.55).solid(-9.87,-4.55,.13,2.98,0,-.3,1.7,'concrete');
  M.far.box(.26,1.9,5.9,shade(CONCRETE,.6),-9.87,.75,-4.55);
  shelf(Y,-8.8,6.2,0); sofa(Y,-8.2,.1,jit(.2)); table(Y,2.6,6.2,.3,true); stove(Y,9,2,-PI/2); bed(Y,7.4,-6.6,PI/2);
  rubble(M.detail,()=>.05,0,shift,X-.4,Z-.3,0,70,.32); rubble(M.detail,()=>.05,6.2,-4.6,3.2,2.6,0,20,.3);
  for (const p of piles) heap(M,...p);
}
/** Küçük ev: kırma ya da yanık çatı, sundurma, soba bacası */
function cottage(M, {floors=1, cut, paint, color=RUST, burnt=0, porch, open, steep=.7, dormers, piles=[]}) {
  const X=7, Z=3.5, W=wing(M,[0,0,0],{X,Z,floors,paint:paints[paint],top:cut,open,roof:'gable',steep,pitch:2.6,windows:[1.15,.85,2.2],doors:{front:[0],back:[0]},rooms:false});
  pitchedRoof(W,X,Z,color,{burnt,dormers});
  if (porch) { W.both(3.6,.1,1.6,color,0,2.6,Z+.75,.2); for (const k of [-1,1]) W.F.box(.12,2.45,.12,TIMBER,k*1.65,1.2,Z+1.4); }
  for (const k of [-1,1]) wall(W.F,[k*2.3,Z,k*2.3,-Z],{h:Math.max(1.2,Math.min(FLOOR,W.cut(k*2.3)-.3)),t:.15,base:0,out:inside,holes:[door(k*.7,1.5)]});
  bed(W.F,5.6,-2.4,.05); sofa(W.F,-5,-2.7,PI); table(W.F,-4.6,1.4,.3,rnd()<.5); stove(W.F,6.4,1.6,-PI/2); shelf(W.F,4.2,3.05,PI);
  rubble(M.detail,()=>.05,0,0,X-.35,Z-.25,0,44,.3);
  for (const p of piles) heap(M,...p);
}
/** Avlu yapısı: kazan dairesi, garaj ya da depo */
function shed(M, {cut, paint, chimney, open}) {
  const X=7, Z=3.5, W=wing(M,[0,0,0],{X,Z,floors:1,paint:paints[paint],top:cut,open,pitch:3.2,windows:[1.7,1.3,2.3],doors:{front:[0,4.6],back:[0]},rooms:false});
  for (let n=-3;n<=3;n++) if (W.cut(n*2)>W.eaves) W.both(.18,.24,2*Z+.5,SOOT,n*2,W.eaves+.05,0);
  if (chimney) { W.both(1.1,chimney,1.1,[.09,.045,.034,-.95],-5.4,chimney/2,-2.3); W.F.solid(-5.4,-2.3,.55,.55,0,0,chimney,'concrete'); }
  shelf(W.F,3.4,-3,0); shelf(W.F,-3.2,-3,0,true); table(W.F,-4.6,1.8,.2,false); stove(W.F,6.2,-2.6,-PI/2);
  rubble(M.detail,()=>.05,0,0,X-.35,Z-.25,0,46,.38);
}

/** Atölye: iri camlı tuğla gövde, testere dişli çatı ve baca */
function mill(M, {floors=2, cut, paint, chimney=0, open, piles=[]}) {
  const X=10, Z=7.5, W=wing(M,[0,0,0],{X,Z,floors,paint:paints[paint],top:cut,open,pitch:3.3,windows:[2.35,.7,2.55],doors:{front:[0,6.6],back:[0]},belt:2}), {both,F,D,cut:edge,eaves}=W;
  for (const [a,b] of runs(X,x=>edge(x)>eaves)) for (let z=-Z+2.5;z<Z;z+=5) {
    both(b-a,.12,5.1,shade(RUST,.75),(a+b)/2,eaves+.62,z,.33);
    both(b-a,1.5,.1,SOOT,(a+b)/2,eaves+.55,z+2.4);
    for (let x=a+1.2;x<b;x+=2.4) D.box(1.9,1.05,.04,rnd()<.4?STEEL:BLACK,x,eaves+.65,z+2.47);
  }
  if (chimney) {
    for (const K of [F,W.Q]) K.add(new THREE.CylinderGeometry(.75,1.25,chimney,9,1,true),[.1,.052,.04,-.7],-7.4,chimney/2,-5);
    for (let y=chimney*.45;y<chimney;y+=2.4) D.add(new THREE.CylinderGeometry(1.06-.3*y/chimney,1.08-.3*y/chimney,.14,9,1,true),RUST,-7.4,y,-5);
    F.solid(-7.4,-5,1,1,0,0,chimney,'concrete');
  }
  for (const [x,z,r] of [[-5.6,3.4,.1],[5.2,-3.6,-.08],[5.8,2.6,1.5]]) { // tezgâh ve makine gövdesi
    F.box(2.7,.95,1.2,[.05,.075,.066,.4],x,.48,z,0,r).solid(x,z,1.35,.6,r,0,1,'metal'); D.box(.8,.75,.7,SOOT,x-.5,1.3,z,0,r).box(1.1,.1,.1,STEEL,x+.5,1.15,z,0,r);
  }
  rubble(M.detail,()=>.05,0,0,X-.4,Z-.4,0,60,.36);
  for (const p of piles) heap(M,...p);
}
/** Gar: geniş kemerli hol, saatli kule */
function terminal(M) {
  const X=10, Z=7.5, W=wing(M,[0,0,0],{X,Z,floors:2,paint:paints[8],roof:'gable',steep:.3,pitch:3.1,windows:[1.7,.6,2.6],doors:{front:[0,-6.4],back:[0]},open:[hole(-6.2,4.4,1,1,.3)],top:notch(-6.2,2.6,4.6)}), {both,D,eaves}=W;
  pitchedRoof(W,X,Z,shade(STEEL,.5),{burnt:.15});
  both(5.4,3.4,1,paints[8],0,eaves+1.2,Z-.1); both(5.9,.3,1.5,shade(CONCRETE,.9),0,eaves+2.95,Z-.1);
  for (const K of [D,W.Q]) K.add(new THREE.CylinderGeometry(1.05,1.05,.08,18),WHITE,0,eaves+1.75,Z+.45,PI/2);
  D.box(.09,.75,.05,BLACK,0,eaves+2.02,Z+.52).box(.55,.09,.05,BLACK,.22,eaves+1.75,Z+.52); // durmuş saat
  both(5,.95,.14,[.035,.05,.075,.3],0,3.25,Z+.32); lettering(D,'GAR',0,2.93,Z+.44,.66,WHITE);
  both(8,.14,2.4,shade(CONCRETE,.8),0,2.72,Z+1.2);
  for (const k of [-3.6,3.6]) W.F.box(.2,2.7,.2,CONCRETE,k,1.35,Z+2.2);
  heap(M,-6.3,Z+1.4,2.2,1,.95); flatFurniture(M,X,Z);
}
/** Hükümet konağı: yüksek sütunlar, alınlık, bayrak direği */
function palace(M) {
  const X=10, Z=5.5, at=[0,-2,0], W=wing(M,at,{X,Z,floors:4,paint:paints[4],roof:'flat',pitch:2.5,windows:[1.05,.8,2.45],doors:{front:[0],back:[0]},top:fallen(1,12.6,6,1.3,8.6),open:[hole(-6.3,4.2,2,1)],stairs:-1}), {both,F}=W;
  flatRoof(W,X,Z);
  for (const x of [-7.5,-4.6,-1.75,1.75,4.6,7.5]) {
    for (const K of [F,W.Q]) K.add(new THREE.CylinderGeometry(.42,.5,x>7?4.4:8.7,9,1,true),shade(ASH,1.15),x,x>7?2.2:4.35,Z+3);
    both(1.25,.35,1.25,CONCRETE,x,.17,Z+3); F.solid(x,Z+3,.45,.45,0,0,x>7?4.4:8.7,'concrete');
  }
  both(13.5,.9,3.6,shade(ASH,.95),-1.6,9.1,Z+1.7,0,0,0); both(14,.25,3.9,CONCRETE,-1.6,9.65,Z+1.7);
  both(.12,5.5,.12,STEEL,-1.6,12.4,Z+1.7,0,0,.12);
  for (let n=0;n<2;n++) F.box(19,.14*(2-n),3.9-n*.5,shade(CONCRETE,.8),0,.07*(2-n),Z+1.95-n*.25);
  heap(M,7.4,Z-.2+1.1,1.7,.9,1.2); flatFurniture(M,X,Z);
}

// Her satır başka bir hasar öyküsü. Sıra: kat, yıkık eğri, açılan oda, sıva, çatı.
const [green,ochre,blue]=[[.082,.1,.086,.05],[.135,.102,.066,.05],[.08,.092,.106,.05]];
const blueprints = [
  [ // Panel blok
    [panel,{floors:9,paint:1,accent:blue,balconies:[-2,2],cut:fallen(1,26,7,3.4,17),open:[hole(-5.5,5.2,3,2)]}],
    [panel,{floors:5,paint:0,accent:green,balconies:[-3,1,3],cut:fallen(-1,14.6,1.5,1.9),piles:[[-8.2,5.7,1.7,1.1,1.25],[-7.6,-.6,1.9,1.7,1.5]]}],
    [panel,{floors:7,paint:6,balconies:[-1,3],cut:notch(4,4.6,11.5),open:[hole(-6.8,4.4,1,2)],piles:[[-6.6,5.8,2.2,1,.95]]}],
    [panel,{floors:6,paint:4,accent:ochre,balconies:[-3,-2,2,3],extra:{front:[0,5.6],back:[0]}}],
    [panel,{floors:8,paint:8,accent:green,balconies:[2,3],cut:fallen(1,23.5,1,1.75,8.9),piles:[[7.4,5.8,2.2,1.1,1.1]]}],
    [panel,{floors:5,paint:7,balconies:[-2,2],open:[hole(5.6,6.6,2,3)],extra:{front:[0],back:[0,-5.6]},piles:[[6,5.8,2.6,1.1,1.05]]}],
  ],
  [ // Bitişik apartman
    [row,{floors:4,paint:3,color:RUST,cut:fallen(1,11.8,3.5,1.7,2.95),balconies:[-2],piles:[[8,5.7,1.7,1.1,1.2],[8,.5,1.6,1.8,1.4]]}],
    [row,{floors:3,paint:8,color:shade(STEEL,.5),dormers:3,balconies:[-2,2],doors:{front:[0,5.8],back:[0]},steep:.7}],
    [row,{floors:5,paint:5,roof:'flat',open:[hole(-5.4,6,2,2)],balconies:[1,2],piles:[[-5.6,5.7,2.4,1,1]]}],
    [row,{floors:4,paint:2,burnt:.9,open:[hole(5.8,4.6,1,1)],doors:{front:[0],back:[0,5.4]},steep:.62}],
    [row,{floors:3,paint:0,color:[.11,.05,.034,.05],cut:notch(-5,3.6,3.6),piles:[[-5.4,5.7,2,1.1,1.15]]}],
    [row,{floors:5,paint:7,color:shade(RUST,.7),dormers:2,balconies:[-3,3],cut:fallen(-1,15,5.5,2.6,8.9),steep:.6}],
    [row,{floors:4,paint:6,roof:'flat',balconies:[-2,-1,2],cut:notch(7,4,6.3),doors:{front:[0,-5.8],back:[0]}}],
  ],
  [ // Zemini dükkân. Yazı aynalanmaz.
    [row,{sign:'ECZANE',floors:4,paint:4,color:shade(STEEL,.45),balconies:[2],open:[hole(-6,4.8,2,1)]}],
    [row,{sign:'MARKET',floors:3,paint:3,roof:'flat',cut:fallen(-1,9.3,2.4,1.2,3.1),piles:[[-8.3,-5.6,1.5,1,1]]}],
    [row,{sign:'KAFE',floors:4,paint:8,color:[.11,.05,.034,.05],dormers:3,balconies:[-2,2],doors:{front:[0],back:[0,-5.5]}}],
    [row,{sign:'FIRIN',floors:3,paint:7,burnt:.75,cut:notch(5,3.4,5.8),steep:.66}],
    [row,{sign:'BERBER',floors:5,paint:1,roof:'flat',balconies:[-3,-1,1],open:[hole(5.7,6,1,3)],doors:{front:[0],back:[0,5.5]}}],
    [row,{sign:'MARKET',floors:4,paint:2,color:RUST,cut:fallen(1,12,5,2.2,5.9),balconies:[-2,1]}],
  ],
  [ // Köşe ve L
    [corner,{floors:5,paint:3,roof:'gable',color:shade(STEEL,.45),tower:3.6,open:[hole(-5.6,4.8,2,2)],balconies:[1]}],
    [corner,{floors:4,paint:4,roof:'flat',color:RUST,cut:fallen(-1,12,1.6,1.5,3),piles:[[-7.8,8.8,1.8,1,1.2]]}],
    [corner,{floors:4,paint:8,roof:'gable',color:[.11,.05,.034,.05],tower:2.6,wingCut:fallen(1,8.8,-.8,1.6,3),balconies:[-2,1]}],
    [corner,{floors:6,paint:1,roof:'flat',color:RUST,open:[hole(4.6,6.2,3,3)],balconies:[-3,-1]}],
  ],
  [ // Küçük ev
    [cottage,{paint:3,color:RUST,porch:true}],
    [cottage,{paint:6,color:shade(STEEL,.5),cut:fallen(1,3,2.6,.5,1.5),burnt:.2,piles:[[5.4,1.2,1.2,1.4,.95]]}],
    [cottage,{floors:2,paint:8,color:[.11,.05,.034,.05],dormers:2,porch:true,steep:.6}],
    [cottage,{paint:2,burnt:.85,steep:.85}],
    [cottage,{floors:2,paint:5,color:shade(RUST,.8),cut:fallen(-1,5.8,1.8,.9,2.95),steep:.6}],
  ],
  [ // Avlu yapısı
    [shed,{paint:5,chimney:9}],
    [shed,{paint:4,cut:fallen(-1,3.2,2.6,.45,1.6)}],
    [shed,{paint:1,chimney:5}],
    [shed,{paint:0,cut:notch(2.8,2.2,1.6)}],
    [shed,{paint:7}],
    [shed,{paint:6,chimney:7,cut:fallen(1,3.2,3.2,.6,1.5)}],
  ],
  [ // Atölye
    [mill,{paint:5,chimney:21}],
    [mill,{paint:3,floors:3,cut:fallen(1,14,2.5,1.5,3),piles:[[7.4,8.8,2,1,1.2]]}],
    [mill,{paint:7,floors:3}],
    [mill,{paint:5,chimney:17,cut:notch(3.5,4.2,3.4)}],
  ],
  [[terminal,{}],[palace,{}]], // Meydanın anıt yapısı; hangisi olduğunu plan söyler (`s.model`)
];

export const cityKit = () => blueprints.map((list,i)=>list.map(([build,spec],n)=>({...model(i*10+n,M=>build(M,spec)),ruined:!!(spec.cut || spec.wingCut || spec.burnt>.5)})));

/** Binanın kalıbı ve aynası. Kalıplar yapılış sırasıyla döner, `s.hurt` varsa yalnız yıkıklar ya da sağlamlar arasında; köşe binası kanadını yan sokağa çevirir. */
export function looks(s, palette, surface) {
  const all=palette.city[s.style], list=s.model!==undefined ? [all[s.model]] : s.hurt===undefined ? all : all.filter(m=>m.ruined===s.hurt), c=Math.cos(s.rot), b=Math.sin(s.rot), road=k=>surface(s.x+k*(s.w/2+2)*c,s.z-k*(s.w/2+2)*b).road;
  const flip = s.style===2 || s.style===7 ? false : s.style===3 ? road(-1)<road(1) : Math.floor(s.n/list.length)%2===1;
  return {model:list[s.n%list.length],flip:flip?-1:1};
}

/** Duvarlar yalnız değdikleri parçaya eklenir. Komşuya taşanlar orada da bulunur. */
export function addWalls(t,s,palette,{model,flip}=looks(s,palette,t.surface)) {
  const a=s.rot, c=Math.cos(a), b=Math.sin(a);
  for (const o of model.solids) {
    const ox=o.x*flip, x=s.x+ox*c+o.z*b, z=s.z-ox*b+o.z*c, rot=a+o.rot*flip, u=Math.abs(Math.cos(rot)), v=Math.abs(Math.sin(rot));
    if (Math.abs(x-t.x)-o.hw*u-o.hd*v>33 || Math.abs(z-t.z)-o.hw*v-o.hd*u>33) continue;
    t.solids.push({...o,x,z,rot,y0:s.y+o.y0,y1:s.y+o.y1});
  }
  for (const r of model.roofs) t.roofs.push({x:s.x+r.x*flip*c+r.z*b,z:s.z-r.x*flip*b+r.z*c,rot:a+r.rot*flip,w:r.w,d:r.d});
}

const mirror = new THREE.Matrix4().makeScale(-1,1,1);
export function addBlock(t,s,palette,{stains,drapes,distant}) {
  const look=looks(s,palette,t.surface), {model,flip}=look, matrix=pose(s.x-t.x,s.y,s.z-t.z,0,s.rot);
  if (flip<0) matrix.multiply(mirror);
  for (const [geo,parent] of [[model.main,t.group],[model.detail,t.detail]]) {
    const mesh=new THREE.Mesh(geo,palette.hard);
    mesh.applyMatrix4(matrix); mesh.receiveShadow=true; mesh.userData.sharedGeometry=true;
    parent.add(mesh);
    if (parent===t.group) t.buildings.push(mesh);
  }
  for (const m of model.soots) {
    const stain=matrix.clone().multiply(m);
    stains.push(flip<0 ? stain.multiply(mirror) : stain); // tek yüzlü leke aynada ters dönmesin
  }
  for (const [soup,geo] of [[drapes,model.cloth],[distant,model.far]]) {
    const {index}=soup.add(geo,matrix), end=index.length;
    if (flip<0) for (let n=end-geo.index.count;n<end;n+=3) [index[n],index[n+1]]=[index[n+1],index[n]]; // aynada yüz yönü
  }
  addWalls(t,s,palette,look);
}

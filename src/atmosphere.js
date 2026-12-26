import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildDrone } from './threats.js';
import { createJet } from './jet.js';
import { LEAD } from './audio.js';

const rand = THREE.MathUtils.randFloat;
const tau = 2 * Math.PI;

// Her mevzinin küçük parçaları tek çizim grubunda. Dağılım yeni elde değişmez.
function litter(scene,map) {
  let parts = [];
  let seed = 913;
  const random = () => (seed = (seed*16807)%2147483647)/2147483647;
  const put = (geo,color,x,y,z,a) => {
    geo.rotateY(a).translate(x,map.groundY(x,z)+y,z);
    const rgb = new THREE.Color(color), colors = [];
    for (let i=0; i<geo.attributes.position.count; i++) colors.push(rgb.r,rgb.g,rgb.b);
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    parts.push(geo);
  };
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.81, side:THREE.DoubleSide});
  for (const spot of map.coverSpots) {
    const side = random()<.5 ? -1 : 1;
    for (let j=0; j<19; j++) {
      const x=spot.x+side*(.54+random()*1.27), z=random()*.84-.53, a=random()*tau;
      put(new THREE.CylinderGeometry(.009,.011,.066,6,1,true).rotateZ(1.57),0xc29444,x,.009,z,a);
      put(new THREE.CylinderGeometry(.011,.011,.006,6).rotateZ(1.57),0xe1b867,x+.033*Math.cos(a),.009,z-.033*Math.sin(a),a);
    }
    for (let j=0; j<2; j++) {
      const x=spot.x+side*(1.16+j*.63), z=-.34+random()*.59, a=random()*tau;
      put(new THREE.BoxGeometry(.091,.042,.214),0x303533,x,.025,z,a);
      for (const k of [-.08,-.036,.036,.08,.107]) {
        put(new THREE.BoxGeometry(.097,.049,.008),0x515349,x+k*Math.sin(a),.025,z+k*Math.cos(a),a);
      }
    }
    const x=spot.x-side*1.27;
    for (let j=0; j<7; j++) {
      const px=x+j*.061, z=-.29+.045*Math.sin(j), a=.58*Math.cos(j);
      put(new THREE.BoxGeometry(.092,.016,.108),0xb3a689,px,.017,z,a);
      if(j!==1 && j!==5) put(new THREE.DodecahedronGeometry(.048).scale(.95,.12,random()+.32),0x66221a,px,.024,z,a);
    }
    put(new THREE.CylinderGeometry(.051,.051,.11,10).rotateX(1.57),0x958268,x,.047,-.29,0);
    const geo = mergeGeometries(parts.map(g=>g.index ? g.toNonIndexed() : g));
    const mesh = new THREE.Mesh(geo,material);
    mesh.receiveShadow=true;
    scene.add(mesh);
    parts = [];
  }
}

// Kök sabit, uç rüzgârla ve dışarı ilerleyen basınç cephesiyle yatar.
function grass(scene,map) {
  const geo = new THREE.BufferGeometry(), xyz=[], rgb=[], tips=[];
  for (let i=0; i<1100; i++) {
    const x=rand(8,152), z=i%4 ? rand(-5,-1.42) : rand(-.68,-.2);
    if (z> -1 && map.coverSpots.some(s=>Math.abs(x-s.x)<1.36)) continue;
    const h=rand(.1,.46), y=map.groundY(x,z)-.03;
    for (let j=0; j<7; j++) {
      const dx=rand(-.16,.16), dz=rand(-.1,.1), width=rand(.01,.028), height=h*rand(.6,1.18);
      xyz.push(x+dx-width,y,z+dz,x+dx+width,y,z+dz,x+dx*1.9,y+height,z+dz*1.8);
      tips.push(0,0,height);
      rgb.push(.027,.025,.013,.036,.029,.013,.18,.15,.065);
    }
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geo.setAttribute('blade',new THREE.Float32BufferAttribute(tips,1));
  const waves = Array.from({length:4},()=>new THREE.Vector4(0,0,20,0));
  const breeze = new THREE.Vector2();
  const mat = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  mat.onBeforeCompile = s=>{
    s.uniforms.waves = { value:waves };
    s.uniforms.breeze = { value:breeze };
    s.vertexShader = 'attribute float blade; uniform vec4 waves[4]; uniform vec2 breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed = position;
      vec2 tip = vec2((.12+.08*sin(position.x*1.3+breeze.x*5.))*(1.+3.*breeze.y),0.);
      for(int i=0;i<4;i++) {
        vec2 d = position.xz - waves[i].xy;
        float r = length(d), age = waves[i].z - r*.044;
        if(age>0.) tip += d/max(.01,r) * waves[i].w * exp(-age*1.2) * (1.-smoothstep(1.,10.,r));
      }
      float bend = min(.998,length(tip));
      transformed.xz += blade * tip / max(1.,length(tip));
      transformed.y -= blade * (1.-sqrt(1.-bend*bend));
    `);
  };
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo,mat));
  let index=0;
  return { hit(pos,size){ waves[index++%4].set(pos.x,pos.z,0,size*1.8); },
    clear(){for(const w of waves) w.w=0;},
    update(dt,t,g){breeze.set(t,g);for(const w of waves) w.z+=dt;} };
}

function drift(scene) {
  const obj = new THREE.Object3D();
  const flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.014),new THREE.MeshBasicMaterial({color:0xbecbd0}),1100);
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,-.09, -.038,.014,-.018, -.028,.007,.035, 0,0,.075,
    .034,.012,.02, .04,.009,-.028, 0,-.006,-.008, -.003,0,.11, .004,0,.073,
  ],3));
  leaf.setIndex([0,1,6, 1,2,6, 2,3,6, 3,4,6, 4,5,6, 5,0,6, 3,7,8]);
  leaf.computeVertexNormals();
  const leaves = new THREE.InstancedMesh(leaf,new THREE.MeshLambertMaterial({side:THREE.DoubleSide}),68);
  const scraps = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(.075),new THREE.MeshLambertMaterial(),28);
  const tint = new THREE.Color();
  for(let i=0;i<68;i++) leaves.setColorAt(i,tint.set([0x644427,0x797137,0x9b633b,0x827050][i%4]));
  for(let i=0;i<28;i++) scraps.setColorAt(i,tint.set(i%2 ? 0x494541 : 0x322c25));
  // Sokağa saçılmış evrak: yavaş süzülür, yere yakın takla atar.
  const sheet = new THREE.PlaneGeometry(.21,.29,1,2); sheet.attributes.position.setZ(2,.03); sheet.attributes.position.setZ(3,.03); sheet.computeVertexNormals();
  const papers = new THREE.InstancedMesh(sheet,leaves.material,18);
  for(let i=0;i<18;i++) papers.setColorAt(i,tint.set([0x6b685f,0x565247,0x787469][i%3]));
  const batches=[flakes,leaves,scraps,papers];
  scene.add(...batches);
  for (const mesh of batches) mesh.frustumCulled=false;
  const seeds = Array.from({length:1100},()=> [rand(0,32),rand(0,14),rand(0,23),rand(.6,1.5)]);
  // Serbest kipte kutu bakışın önünde gezer, taneler dünyada durur; yoksa dönünce kar da ekranla sürüklenir.
  const wrap = (v,center,size)=>center+THREE.MathUtils.euclideanModulo(v-center+size/2,size)-size/2;
  return (t,me,{snow,gust,ash=0,paper=0})=>{
    const x=me.x, free=me.yaw!==undefined, cx=x+10*Math.sin(me.yaw??0), cz=(me.z??0)-10*Math.cos(me.yaw??0);
    flakes.material.color.set(0xbecbd0).lerp(tint.set(0x847869),ash*(1-snow));
    for(const mesh of batches) {
      const ice=mesh===flakes, page=mesh===papers;
      mesh.count=Math.round((ice ? Math.max(snow,ash*.19) : page ? paper : gust)*mesh.instanceMatrix.count);
      for(let i=0;i<mesh.count;i++) {
        const [a,b,c,s]=seeds[mesh===scraps ? i+68 : page ? i+96 : i], k=t*s*(page ? .3 : 1);
        const dy = ice ? 13-(b+k)%14 : page ? .15+(.12*b+.4)*Math.abs(Math.sin(k*1.3+a)) : (mesh===scraps ? .52 : 1) * (1.2+.34*b+Math.sin(k*3+a));
        if(free) obj.position.set(wrap(a+k*(ice ? .7 : 9),cx,32),me.y+dy,wrap(c+.45*Math.sin(k+a),cz,32));
        else obj.position.set(x+(a+k*(ice ? .7 : 9))%32-16,dy,1-c+.45*Math.sin(k+a));
        obj.rotation.set(k*4,k*1.7,a+k);
        obj.scale.set(s,mesh===scraps ? .46*s : s,ice ? s : s*1.25);
        if(page) obj.scale.multiplyScalar(Math.hypot(obj.position.x-x,obj.position.z-(me.z??0))<4 ? 0 : .7); // kameranın burnunda dev sayfa olmasın
        obj.updateMatrix(); mesh.setMatrixAt(i,obj.matrix);
      }
      mesh.visible=mesh.count>0;
      if(mesh.visible) mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

const JET = { speed:120, far:380, low:24, over:9, pair:.35, wait:[9,18] }; // hız (m/sn), geçişin yarı yolu, en az yükseklik, çatının üstünde pay (m), çift gelme payı, savaşta iki geçiş arası (sn)

/** space: varsa uçak yolundaki en yüksek yapının üstünden geçer. */
export function createAtmosphere({ scene, map, me, audio, fx, render, space=null }) {
  const jets=[createJet(),createJet()], scout=buildDrone().group;
  const blades=map.coverSpots?.length && grass(scene,map); // ot ve kovanlar eski şeridin ölçüsüne göre dizilir
  const weather=drift(scene);
  if(blades) litter(scene,map);
  scene.add(scout,...jets.map(j=>j.group));
  const a=new THREE.Vector3(), b=new THREE.Vector3(), UP=new THREE.Vector3(0,1,0), turn=new THREE.Quaternion();
  // o: çıkış yeri ve yönü. Sağa ve ileri uzaklık dünya yerine çevrilir; eski haritada yön hep -z'dir.
  const free=me.yaw!==undefined;
  const origin=(o,spread=0)=>{ o.x=me.x; o.y=free ? me.y : 0; o.z=me.z??0; o.yaw=free ? me.yaw+rand(-spread,spread) : 0; return o; };
  const from=(out,o,right,y,ahead)=>{
    const cos=Math.cos(o.yaw), sin=Math.sin(o.yaw);
    return out.set(o.x+right*cos+ahead*sin,o.y+y,o.z+right*sin-ahead*cos);
  };
  const pan=p=>(p.x-me.x)*Math.cos(me.yaw??0)+(p.z-(me.z??0))*Math.sin(me.yaw??0);
  const near=origin({}), battle=origin({});
  let flight, motor, flyIn, pass=null, passIn, burstIn, shots, sign, high, breathIn, dustIn;
  function clear() {
    motor?.stop(); motor=flight=null;
    pass?.roar?.stop(); pass=null; passIn=rand(4,9);
    scout.visible=false; for(const j of jets) j.group.visible=false;
    flyIn=rand(12,30);
    burstIn=rand(.4,2.3); shots=0; breathIn=.35; dustIn=.3;
    blades && blades.clear();
  }
  /** Yarısı arkadan gelip başın üstünden ileri kaçar, kalanı önden enine geçer. */
  const above=[];
  function launch() {
    const o=origin({}), along=Math.random()<.55, side=Math.random()<.5?-1:1;
    const yaw=o.yaw+(along ? rand(-.3,.3) : side*rand(1.2,1.9)), c=from(new THREE.Vector3(),o,along ? rand(-16,16) : 0,0,along ? 0 : rand(70,95));
    const dx=Math.sin(yaw), dz=-Math.cos(yaw);
    let top=o.y;
    if(space) for(let k=-110;k<=110;k+=5) for(const s of space.near(c.x+dx*k,c.z+dz*k,8,above)) top=Math.max(top,s.y1);
    c.y=Math.max(o.y+JET.low+rand(0,7),top+JET.over);
    // Oyuncuya en yakın geçtiği an ve uzaklık: ses oradan yola çıkar
    const near=(me.x-c.x)*dx+((me.z??0)-c.z)*dz, dist=Math.hypot(c.x+dx*near-me.x,c.y-o.y,c.z+dz*near-(me.z??0));
    pass={c,dx,dz,yaw,age:0,bank:rand(-.22,.22),count:Math.random()<JET.pair?2:1,dist,hit:(JET.far+near)/JET.speed+dist/343,roar:null,shook:false};
  }
  function flyPass(dt) {
    const p=pass, d=(p.age+=dt)*JET.speed-JET.far;
    for(let i=0;i<p.count;i++) { // ikincisi sağ arkada
      const {group,flame}=jets[i], k=d-i*24;
      group.visible=true;
      group.position.set(p.c.x+p.dx*k-p.dz*i*19,p.c.y+i*4,p.c.z+p.dz*k+p.dx*i*19);
      group.rotation.set(.02,-p.yaw,p.bank,'YXZ'); // burun -z
      flame.scale.setScalar(rand(1,1.5)); flame.material.opacity=.6;
    }
    if(!p.roar && p.age>=p.hit-LEAD) p.roar=audio.overflight(p.dist);
    p.roar?.set(pan(jets[0].group.position));
    if(!p.shook && p.age>=p.hit) { p.shook=true; render.shake((me.indoor ? .2 : .45)/(1+Math.max(0,p.dist-30)/40)); }
    if(d<JET.far+40) return;
    for(const j of jets) j.group.visible=false;
    pass=null; passIn=rand(...JET.wait); // ses kendi kuyruğuyla söner
  }
  /** heat: geçişlerin sıklığı; savaşta 1, sakinken azı, 0 yeni uçak yollamaz. */
  function update(dt,t,player,active,heat=1) {
    const {climate}=render;
    if(blades) blades.update(dt,t,climate.gust); weather(t,me,climate); fx.gust(climate.gust);
    if(climate.snow>.2 && !me.dead && !render.scoped && (breathIn-=dt)<=0) {
      fx.vapor(player.mouth(a));
      breathIn=rand(1.5,2.7)-.7*me.suppress;
    }
    if(climate.dust>.1 && (dustIn-=dt)<=0) {
      from(a,origin(near),rand(-17,11),0,-rand(-25,-5));
      a.y=map.groundY(a.x,a.z)+.33;
      fx.dust(a); dustIn=rand(.3,.8);
    }
    if ((burstIn-=dt)<=0) {
      if (!shots) { shots=Math.floor(rand(3,7)); sign=Math.random()<.5?-1:1; high=rand(7,21); origin(battle,1.3); }
      if(!free) battle.x=me.x;
      from(a,battle,sign*rand(38,63),rand(5,9),62);
      from(b,battle,-sign*51,high+rand(-1,1),52);
      fx.tracer(a,b,true);
      if(active) audio.shot('enemy',pan(a),-96);
      burstIn=--shots ? rand(.085,.18) : rand(2.5,8);
    }
    if(!active) return;
    if(pass) flyPass(dt); else if(heat && (passIn-=dt*heat)<=0) launch();
    if(!flight && (flyIn-=dt)<=0) {
      flight={dir:Math.random()<.5?1:-1, start:origin({},.7), age:0};
      motor=audio.drone();
    }
    if(!flight) return;
    const {dir,start}=flight, age=flight.age+=dt, obj=scout;
    obj.visible=true;
    from(obj.position,start,dir*(age-5)*3,6.3+Math.sin(age)*.35,44-age*6);
    obj.rotation.set(.17,dir*.36,.11*Math.sin(age*2));
    obj.quaternion.premultiply(turn.setFromAxisAngle(UP,-start.yaw));
    motor.set(pan(obj.position),Math.hypot(obj.position.x-me.x,obj.position.y-start.y,obj.position.z-(me.z??0)),.46+.06*Math.sin(age));
    if(age>10) {
      obj.visible=false; motor?.stop(); motor=flight=null; flyIn=rand(35,75);
    }
  }
  clear();
  return {update,clear, hit:blades ? blades.hit : ()=>{}};
}

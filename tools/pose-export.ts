// node tools/pose-export.ts <temp.json>, then run tools/pose-import.gd in Godot.
import {writeFileSync} from 'node:fs';
import {Color, Vector3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createSoldier} from '../src/soldier.js';
import {Mesher} from '../src/rifle.js';

const enemy = process.argv.includes('--enemy');
const soldier = createSoldier({side:enemy?'enemy':'player', seed:7});
if (!enemy) {
  soldier.setOptic('reddot');
  soldier.setDrone(1);
}
const mesh = soldier.group.children[0];
const bones = mesh.skeleton.bones;
const bind = bones.map((b,i) => [b.name,...new Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).toArray()]);
// Extra close-up geometry for the shoulder camera, authored in the bind pose.
function fieldKit() {
  const m = new Mesher();
  const finish = (name:string,color:string) => ({bone:bones.findIndex(b=>b.name===name),color});
  const strap = finish('head','#57543f'), rail = finish('head','#33362f');
  const rubber = finish('head','#1e2320'), edge = finish('head','#88836a');
  const pack = finish('chest','#5f5d45'), buckle = finish('chest','#242922');
  // Elastic helmet band, stitched rim, rear counterweight and webbing.
  for (const [y,h,color] of [[1.689,.019,strap],[1.698,.002,edge],[1.679,.002,rubber]] as const) {
    m.loft({...color,n:40,capA:false,capB:false,rings:[[y-h/2,-.006,0,.135,.113],[y+h/2,-.006,0,.134,.112]]});
  }
  m.box(-.143,1.688,0,.014,.026,.048,rail);
  m.box(-.158,1.688,0,.003,.02,.045,strap);
  m.box(-.162,1.69,0,.002,.009,.016,rubber);
  for (const s of [-1,1]) {
    const sleeve = finish(s>0?'upArmR':'upArmL','#535442');
    const trim = {...sleeve,color:'#282b25'};
    // Raised sleeve pocket, sewn border, hook-and-loop panel and pull tab.
    m.box(-.006,1.354,s*.237,.044,.062,.013,sleeve);
    m.box(-.006,1.369,s*.25,.043,.04,.003,trim);
    m.box(-.006,1.371,s*.254,.038,.033,.002,{...sleeve,color:'#66634d'});
    m.box(-.006,1.318,s*.255,.044,.009,.005,sleeve);
    m.box(-.006,1.309,s*.26,.009,.012,.002,trim);
    for(let j=0;j<2;j++){
      const y=1.37-j*.016;
      m.prism([[-.03,y],[-.006,y+.012],[.018,y],[.018,y-.006],[-.006,y+.006],[-.03,y-.006]],s*.257,.001,{...trim,bevel:0});
    }
    m.box(-.162,1.687,s*.029,.003,.026,.006,rubber);
    m.box(-.163,1.7,s*.029,.004,.003,.007,edge);
    // Side rails, recessed bolt sockets and cup padding.
    m.prism([[-.074,1.656],[-.059,1.702],[.059,1.702],[.065,1.677],[-.05,1.677],[-.061,1.644]],s*.102,.011,rail);
    for(let i=0;i<6;i++) m.box(-.036+i*.015,1.689,s*.116,.004,.006,.002,rubber);
    for(const x of [-.058,.055]) {
      m.loft({...edge,n:12,axis:'z',rings:[[s*.113,x,1.689,.005,.005],[s*.118,x,1.689,.005,.005]]});
      m.box(x,1.689,s*.118,.003,.0008,.0005,rubber);
    }
    m.loft({...rubber,n:24,axis:'z',rings:[[s*.097,-.005,1.618,.037,.047],[s*.11,-.005,1.618,.032,.043]]});
    m.loft({...strap,n:20,axis:'z',rings:[[s*.11,-.005,1.618,.03,.041],[s*.121,-.005,1.618,.023,.034]]});
    m.box(-.006,1.647,s*.122,.007,.037,.003,rail);
    m.box(-.006,1.617,s*.126,.012,.007,.003,rubber);
    m.prism([[-.058,1.649],[-.097,1.655],[-.067,1.612],[-.042,1.592]],s*.073,.005,rail);
    for(let i=0;i<4;i++) m.box(-.22,1.15+i*.061,s*.15,.073,.011,.004,pack);
    m.box(-.233,1.25,s*.155,.011,.155,.004,buckle);
    m.box(-.233,1.279,s*.162,.018,.02,.006,pack);
    for(let i=0;i<3;i++) m.box(-.376,1.122+i*.044,s*.046,.003,.009,.043,pack);
    m.box(-.38,1.185,s*.063,.004,.09,.009,buckle);
    m.box(-.38,1.23,s*.063,.006,.015,.013,pack);
  }
  // Ribbed scarf protects the exposed neck.
  for(let i=0;i<5;i++) {
    const y = 1.46+i*.018;
    m.loft({...finish('neck',i%2?'#484838':'#53513f'),n:20,wr:.05,rings:[
      [y,.004,0,.076,.078],[y+.009,.004,0,.083,.08],[y+.024,.004,0,.075,.074]]});
  }
  return m.build();
}
const {attributes: a, index} = enemy ? mesh.geometry : mergeGeometries([mesh.geometry,fieldKit()]);

// Only export the selected loadout. The source buffers contain all six weapons.
function surface(weapon: boolean) {
  const vertices:number[] = [], normals:number[] = [], colors:number[] = [], uv:number[] = [];
  const joints:number[] = [], weights:number[] = [], indices:number[] = [];
  const ids = new Map<number,number>();
  function vertex(i:number) {
    if (ids.has(i)) return ids.get(i)!;
    const id = ids.size;
    ids.set(i,id);
    vertices.push(...a.position.array.subarray(i*3,i*3+3));
    normals.push(...a.normal.array.subarray(i*3,i*3+3));
    uv.push(a.uv.getX(i),a.uv.getY(i));
    const c = new Color().fromArray(a.color.array,i*4).convertLinearToSRGB();
    const bone = bones[a.skinIndex.getX(i)].name;
    const cloth = ['head','neck'].includes(bone) && a.position.getY(i)<1.65 ? 0 : 1;
    colors.push(c.r,c.g,c.b,cloth);
    joints.push(...a.skinIndex.array.subarray(i*4,i*4+4));
    weights.push(...a.skinWeight.array.subarray(i*4,i*4+4));
    return id;
  }
  for (let t=0;t<index.count;t+=3) {
    const [i,j,k] = index.array.subarray(t,t+3);
    const name = bones[a.skinIndex.getX(i)].name;
    if (['optic','oldMag','nade'].includes(name)) continue;
    if (weapon !== ['gun','bolt','mag'].includes(name)) continue;
    indices.push(vertex(i),vertex(k),vertex(j)); // Godot front faces are clockwise
  }
  return {vertices,normals,colors,uv,joints,weights,indices};
}

function sample(state:string, pitch=0) {
  const run = state==='run';
  soldier.setFacing(Math.PI/2,true);
  soldier.setState(state==='reload' ? 'crouch' : state==='fall' ? 'aim' : state);
  soldier.aimAt(new Vector3(0,1.48+Math.tan(pitch)*35,soldier.group.position.z-35));
  const dt = 1/60;
  function tick() {
    if (run) soldier.group.position.z -= 1.95/30;
    soldier.update(dt);
  }
  for (let i=0;i<90;i++) tick();
  if (state==='reload') soldier.reload(2.3);
  if (state==='fall') soldier.die(new Vector3(.4,.16,1.2));
  const poses:number[] = [];
  const frames = run ? 30 : state==='reload' ? 69 : state==='fall' ? 50 : 1;
  for (let f=0;f<frames;f++) {
    if (state==='reload'||state==='fall') tick();
    tick();
    for (const b of bones) poses.push(...b.position.toArray(), ...b.quaternion.toArray());
  }
  return poses;
}
const textures = [mesh.material.map,mesh.material.normalMap].map(tex=>Buffer.from(tex.image.data).toString('base64'));
const clips = enemy ? {crouch:sample('crouch'),aim:sample('aim'),run:sample('run'),fall:sample('fall')} :
  {crouch:sample('crouch'),low:sample('aim',-.6),aim:sample('aim'),high:sample('aim',.65),
    blind:sample('blind'),opening:sample('crouchAim'),run:sample('run'),reload:sample('reload')};
writeFileSync(process.argv[2],JSON.stringify({enemy,bind,textures,body:surface(false),rifle:surface(true),clips}));

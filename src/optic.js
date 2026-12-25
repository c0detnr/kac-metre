import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Mesher, buildRifle, buildOptic, reddotWindow, REDDOT, RIFLES } from './rifle.js';

// Göz hizası için ayrı, kısa menzilli kamera. Silahın dünya modeliyle aynı ray ve tutuş noktaları.
const HALF = Math.PI / 2;
const REDDOT_SCALE = .046 / REDDOT.y; // cam merkezi raydan .046 yukarıda

// Çerçeveyle aynı biçimde cam; uv pencereyi -1..1 aralığına yayar.
function reddotGlass() {
  const g = new THREE.ShapeGeometry(reddotWindow(),6), uv = g.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,.5+uv.getX(i)/REDDOT.w/2,.5+uv.getY(i)/REDDOT.h/2);
  return g.scale(REDDOT_SCALE,REDDOT_SCALE,1);
}
function hardware(weapon, kind) {
  const spec = RIFLES[weapon], [seat, rail] = spec.seat ?? [.34, .055];
  const iron = kind === 'iron', holo = kind === 'holo', reddot = kind === 'reddot', tube = !iron && !holo && !reddot;
  const depth = tube ? .185 : .249;
  const elevation = rail + (tube ? .058 : .046);
  const builder = new Mesher();
  buildRifle(builder, weapon, 0, [{ bone: 0, at: spec.mag }]);
  const rifle = builder.build();
  const finish = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.61, metalness:.22});
  // Kör metal üzerindeki ince pütür ve sürtünme izleri, silah hareket ederken yüzeyde kalır.
  finish.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 surface;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurface = position;');
    s.fragmentShader = 'varying vec3 surface;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 grain = fract(surface * 2871.3);
      grain += dot(grain, grain.yzx + 19.19);
      float wear = fract((grain.x + grain.y) * grain.z);
      diffuseColor.rgb *= .86 + .28 * wear;
      diffuseColor.rgb += .012 * smoothstep(.94,1.,wear);
    `);
  };
  const body = new THREE.Group();
  const gun = new THREE.Mesh(rifle, finish);
  gun.rotation.y = HALF;
  gun.position.set(0,-elevation,seat-depth);
  body.add(gun);
  const steel = '#33383b', edge = '#585c5b', black = '#16191b', dark = '#222628', faded = '#aaa797';
  const parts = [];
  function add(g, x,y,z, color, rx=0, ry=0, rz=0) {
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c = new THREE.Color(color), n = g.attributes.position.count, rgb = new Float32Array(n*4);
    for(let i=0;i<n;i++) { c.toArray(rgb,i*4); rgb[i*4+3]=1; }
    g.setAttribute('color', new THREE.BufferAttribute(rgb,4));
    parts.push(g);
  }
  const box = (x,y,z,w,h,l,c,rz=0) => add(new THREE.BoxGeometry(w,h,l),x,y,z,c,0,0,rz);
  const ring = (r,t,z,c,y=0,x=0) => add(new THREE.TorusGeometry(r,t,10,72),x,y,z,c);
  const disk = (x,y,z,r,h,c,rx=HALF,rz=0) => add(new THREE.CylinderGeometry(r,r,h,32),x,y,z,c,rx,0,rz);
  function screw(x,y,z) {
    disk(x,y,z,.0033,.0016,black);
    disk(x,y,z+.001,.0026,.0014,edge);
    box(x,y,z+.0018,.0045,.00065,.0003,black,.68);
  }
  // Sürgü, gövde ve ray dişleri.
  const base = rail-elevation;
  box(0,base-.009,-.112,.035,.015,.20,dark);
  for(const side of [-1,1]) box(side*.016,base-.002,-.11,.0014,.0014,.19,edge);
  box(0,base-.008,.018,.043,.017,.161,dark);
  for (let i=0;i<7;i++) box(0,base-.001,.032+i*.009,.041,.003,.005,steel);
  box(0,base-.017,.095,.069,.012,.011,black);
  for(const side of [-1,1]) {
    box(side*.033,base-.015,.095,.01,.013,.016,steel);
    for(let j=0;j<5;j++) box(side*.033,base-.019+j*.002,.1035,.009,.00065,.001,black);
  }
  // Destek elinin bileği, eldiven ve parmak eklemleri.
  const hand = seat-spec.fore[0], sleeve = '#474939';
  add(new THREE.CylinderGeometry(.046,.061,.36,18),-.102,base-.097,hand+.106,sleeve,1.24,.54);
  add(new THREE.SphereGeometry(.048,18,12),-.033,base-.051,hand,'#2a2b24');
  for(let i=0;i<4;i++) {
    const z = hand+.037-i*.023;
    add(new THREE.CapsuleGeometry(.012,.026,4,10),-.044,base-.031,z,'#34352e',.1,0,-.19);
    box(-.055,base-.029,z,.008,.019,.016,'#212522',-.18);
  }
  add(new THREE.CapsuleGeometry(.014,.052,5,12),-.032,base-.017,hand+.03,'#404031',1.36,.2);
  if (iron) {
    // Gez halkası ve korumalı arpacık, aynı eksende iki ayrı derinlik.
    ring(.020,.0028,.041,steel);
    ring(.020,.00055,.044,edge);
    box(0,-.031,.041,.021,.026,.012,dark);
    box(0,-.042,.032,.057,.009,.025,steel);
    screw(0,-.031,.046);
    for (const side of [-1,1]) screw(side*.016,-.042,.045);
    for (const side of [-1,1]) {
      box(side*.024,-.019,.036,.005,.044,.015,steel,side*-.15);
      box(side*.014,-.015,-.284,.003,.047,.009,black,side*-.19);
    }
    box(0,-.021,-.284,.0027,.042,.006,black);
    box(0,-.002,-.280,.00165,.002,.001,'#cdc9a4');
    box(0,-.041,-.284,.034,.014,.016,dark);
  } else if (reddot) {
    // Silahın üstündeki modelin aynısı; cam merkezi nişan eksenine oturur.
    const m = new Mesher();
    buildOptic(m,'reddot',0,false);
    const sight = new THREE.Mesh(m.build(),finish);
    sight.rotation.y = HALF;
    sight.scale.setScalar(REDDOT_SCALE);
    sight.position.set(0,-REDDOT.y*REDDOT_SCALE,REDDOT.x*REDDOT_SCALE);
    body.add(sight);
  } else {
    box(0,base+.008,.001,.043,.016,holo?.056:.075,dark);
    box(0,base+.003,.041,.046,.006,.012,steel);
    if(holo) {
      for (const side of [-1,1]) {
        box(.034*side,0,0,.006,.054,.038,steel);
        box(.031*side,0,.018,.0016,.052,.003,black);
        box(.029*side,.027,0,.015,.005,.038,steel,-side*.49);
        screw(.023*side,-.031,.036);
      }
      box(0,.030,0,.049,.005,.038,steel);
      box(0,-.031,.005,.065,.014,.06,black);
      for(let i=-1;i<=1;i++) {
        box(.013*i,-.031,.039,.010,.009,.003,steel);
        box(.013*i,-.031,.041,.005,.0008,.0003,faded);
        if(i===1) box(.013,-.031,.041,.0008,.005,.0003,faded);
      }
    } else {
      const r=.036;
      const barrel = new THREE.CylinderGeometry(r+.003,r+.003,.04,64,1,true);
      barrel.scale(-1,1,1);
      add(barrel,0,0,-.02,black,HALF);
      ring(r+.0035,.0046,0,dark);
      ring(r+.001,.00055,.0039,edge);
      ring(r+.007,.0008,.0026,steel);
      for(let i=0;i<5;i++) ring(r+.001,.0006,-.003-i*.0025,i===1?steel:black);
      ring(r+.009,.0045,-.004,black);
      for(let i=0;i<80;i++){
        const a=i*Math.PI/40;
        box(Math.cos(a)*(r+.011),Math.sin(a)*(r+.011),-.004,.002,.0016,.010,steel,a);
      }
      // Yükseklik ve yan ayar kapakları, tırtıl ve indeks çizgileri.
      for(let i=0;i<2;i++){
        const side=i===1, reach=r+.011;
        const knob=(offset,rad,length,c)=>disk(side?offset:0,side?0:offset,-.014,rad,length,c,0,side?HALF:0);
        knob(reach-.004,.011,.014,dark);
        knob(reach+.001,.012,.006,steel);
        knob(reach+.004,.011,.001,edge);
        for(let j=-7;j<=7;j++){
          const n=j*.00145, z=-.014+Math.sqrt(.012**2-n*n);
          box(side?reach+.001:n,side?n:reach+.001,z,side?.005:.0006,side?.0006:.005,.00065,black);
        }
        box(side?reach-.004:0,side?0:reach-.004,-.0025,side?.003:.001,side?.001:.003,.0004,faded);
      }
      screw(-.014,base+.011,.039); screw(.014,base+.011,.039);
      for (let i=-4;i<=4;i++) {
        const h = i%2===0 ? .0019 : .001;
        box(.002*i,base+.011,.0377,.00024,h,.0003,faded);
      }
      box(0,base+.005,.0471,.0005,.002,.0003,'#c69b68');
      for (let i=0;i<18;i++) {
        const a=i*.084+.83;
        box(Math.cos(a)*(r+.006),Math.sin(a)*(r+.006),.0038,.00024,i%4 ? .0009 : .00175,.0004,edge,a-HALF);
      }
    }
  }
  const combined = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  body.add(new THREE.Mesh(combined,finish));
  return {body,depth};
}

// Retikül yalnız cam geometrisi üzerinde, nişan ışınının izdüşümünde üretilir.
export function createOptic() {
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(32,1,.037,2);
  const light = new THREE.DirectionalLight(0xfff3dc,2.1);
  light.position.set(-2,3,1);
  scene.add(light,new THREE.HemisphereLight(0xc9dffe,0x736656,1.48));
  const zoomCamera = new THREE.PerspectiveCamera(20,1,.14,400);
  const magnified = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType});
  const uniforms = {
    screen:{value:new THREE.Vector2()}, mark:{value:new THREE.Vector2()},
    scale:{value:1}, image:{value:magnified.texture}, power:{value:1}, mode:{value:0}, intensity:{value:1},
  };
  const glass = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms,
    vertexShader:`varying vec2 p;
      void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p;
      uniform sampler2D image;
      uniform vec2 screen,mark;
      uniform float power,mode,scale,intensity;
      void main(){
        vec2 q=(gl_FragCoord.xy-mark)/scale;
        float d=length(q);
        float edge=mode==1.?max(abs(p.x),abs(p.y)):mode==5.?pow(dot(p*p,p*p),.25):length(p);
        float shine=pow(max(0.,1.-abs(dot(p,vec2(.65,.44))+.53)),12.);
        vec4 c=vec4(.035,.084,.105,.09+.25*pow(edge,4.)+.13*shine);
        float dotLight=1.-smoothstep(1.15,2.4,d);
        if(mode==1.) dotLight+=.53*(1.-smoothstep(.3,1.1,abs(d-17.)));
        if(power>1.){
          vec2 uv=.5+(gl_FragCoord.xy-mark)/min(screen.x,screen.y);
          c=vec4(texture2D(image,uv).rgb*vec3(.99,1.04,1.05)*(1.-.69*smoothstep(.78,1.,edge)),1.);
          float line=min(abs(q.x),abs(q.y));
          float hairs=(1.-smoothstep(.25,.85,line))*smoothstep(3.,5.,d);
          if(mode==3.) hairs=max(hairs,(1.-smoothstep(.4,1.4,abs(q.y+abs(q.x))))*step(abs(q.x),8.));
          float ticks=step(10.,-q.y)*step(abs(q.x),max(2.,11.+.066*q.y))*(1.-smoothstep(.3,.95,abs(mod(q.y+7.,14.)-7.)));
          c.rgb*=1.-.94*max(hairs,ticks);
          if(mode==4.) {
            dotLight=0.;
            c.rgb*=1.-.97*(1.-smoothstep(.2,.75,line));
          }
        }
        float coating = smoothstep(.68,1.,edge);
        c.rgb+=coating*vec3(.012,.021,.023)+.028*shine;
        float illuminated=clamp(dotLight*intensity,0.,1.);
        c.rgb=mix(c.rgb,vec3(1.85,.016,.004)*intensity,illuminated);
        c.a=max(c.a,illuminated);
        gl_FragColor=c;
      }`,
  });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.026,72),glass);
  let current='', model;
  function mount(weapon,kind) {
    if(current===weapon+kind) return;
    if(model) {
      model.body.remove(lens);
      scene.remove(model.body);
      for(const mesh of model.body.children) mesh.geometry.dispose();
      model.body.children[0].material.dispose();
    }
    model=hardware(weapon,kind);
    current=weapon+kind;
    scene.add(model.body);
    if(kind==='iron') return;
    lens.geometry.dispose();
    lens.geometry=kind==='holo'?new THREE.PlaneGeometry(.062,.052):kind==='reddot'?reddotGlass():new THREE.CircleGeometry(.036,72);
    lens.position.z=kind==='holo'?.002:-.001;
    model.body.add(lens);
    uniforms.mode.value=({holo:1,x3:3,sniper:4,reddot:5})[kind]??0;
  }
  function draw(renderer,target,world,camera,weapon,kind,zoom,mark,dx,dy,kick,brightness,illumination,lower) {
    mount(weapon,kind);
    const w=target.width,h=target.height, size=Math.min(w,h);
    eye.aspect=w/h;
    eye.fov=2*Math.atan(.287*h/size)*180/Math.PI;
    eye.updateProjectionMatrix();
    uniforms.screen.value.set(w,h);
    uniforms.mark.value.set((mark.x+1)*w*.5,(mark.y+1)*h*.5);
    uniforms.scale.value=Math.max(.78,size/750);
    uniforms.intensity.value=brightness;
    uniforms.power.value=zoom;
    const {body,depth}=model;
    const iron=kind==='iron', z=depth-Math.min(kick*.014,.027);
    body.position.set(mark.x*.287*w/size*z,mark.y*.287*h/size*z,-z);
    if(!iron) { body.position.x+=dx*.086; body.position.y+=dy*.076+kick*.001; }
    body.rotation.set(iron?0:kick*.012,iron?0:dx*.4,-.022+dx*.8+kick*.009);
    body.position.y -= lower*.105;
    body.position.x -= lower*.027;
    body.rotation.z -= lower*.12;
    light.intensity = illumination*2.1 + kick*1.5;
    if(zoom>1) {
      const pixels=Math.min(1024,Math.ceil(size*.9));
      magnified.setSize(pixels,pixels);
      zoomCamera.position.copy(camera.position);
      zoomCamera.quaternion.copy(camera.quaternion);
      zoomCamera.fov=2*Math.atan(Math.tan(camera.fov*Math.PI/360)*size/h/zoom)*180/Math.PI;
      zoomCamera.updateProjectionMatrix();
      const shadows=renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(magnified);
      renderer.render(world,zoomCamera);
      renderer.shadowMap.autoUpdate=shadows;
      renderer.setRenderTarget(target);
    }
    renderer.autoClear=false;
    renderer.render(scene,eye);
    renderer.autoClear=true;
  }
  return {draw};
}

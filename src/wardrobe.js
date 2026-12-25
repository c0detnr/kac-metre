import * as THREE from 'three';
import { sections, appearance } from './appearance.js';
import { patterns, flagTexture } from './fabric.js';
import { previewOutfit, removeOutfit } from './soldier.js';
import { noise } from './rifle.js';

// Uzakta sisli bir fon, zeminde yumuşak temas gölgesi. Oyun sahnesinden ışık almaz.
function studio() {
  const scene = new THREE.Scene();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const light = ctx.createRadialGradient(330,315,30,380,375,543);
  light.addColorStop(0,'#666e67');
  light.addColorStop(.68,'#303a39');
  light.addColorStop(1,'#101618');
  ctx.fillStyle = light;
  ctx.fillRect(0,0,768,768);
  const pixels = ctx.getImageData(0,0,768,768);
  let seed=1701;
  for(let i=0;i<pixels.data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const grain = (seed/4294967296-.5)*12;
    for(let k=0;k<3;k++) pixels.data[i+k]+=grain;
  }
  ctx.putImageData(pixels,0,0);
  scene.background = new THREE.CanvasTexture(canvas);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  const key = new THREE.DirectionalLight(0xffedda,3.4);
  key.position.set(-3,4,3.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.3,right:1.3,bottom:-1.4,top:1.4,near:1,far:12});
  key.shadow.normalBias=.002;
  key.shadow.bias=-.00018;
  key.target.position.y=.95;
  const rim = new THREE.DirectionalLight(0xbfe0fa,5);
  rim.position.set(2,2,-3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20,20),new THREE.ShadowMaterial({opacity:.38}));
  floor.rotation.x=-Math.PI/2;
  floor.receiveShadow = true;
  scene.add(key,key.target,rim,new THREE.HemisphereLight(0xe8f4ff,0xc4ad95,1.75),floor);
  return scene;
}

function swatch(id, value) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = 144;
  canvas.height = 88;
  if (id === 'flag') {
    const img = flagTexture(value).image;
    const source = document.createElement('canvas');
    source.width=source.height=img.width;
    source.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer),img.width),0,0);
    ctx.translate(0,88);
    ctx.scale(1,-1);
    ctx.drawImage(source,0,0,144,88);
  } else {
    const step = value==='digital'?6:1;
    for (let x=0;x<144;x+=step) for(let y=0;y<88;y+=step) {
      const f = .68*noise(x/28,y/18,4) + .32*noise(x/9,y/7,8);
      ctx.fillStyle = patterns[value][f<.39?1:f>.61?2:noise(x/18,y/13,2)<.32?3:0];
      ctx.fillRect(x,y,step,step);
    }
  }
  return canvas.toDataURL();
}

export function createWardrobe(game) {
  const renderer = game.render.renderer;
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,12);
  const panel = document.createElement('dialog');
  panel.id = 'wardrobe';
  panel.setAttribute('aria-labelledby','wardrobe-title');
  panel.innerHTML = `
    <section class="viewer" aria-label="Asker önizlemesi">
      <div class="turn" tabindex="0" role="group" aria-label="Sürükle veya oklarla döndür. Artı ve eksi ile yakınlığı ayarla."></div>
      <span class="gesture">Döndürmek için sürükle</span>
      <div class="tools">
        <button data-action="left" aria-label="Sola döndür">↶</button>
        <button data-action="right" aria-label="Sağa döndür">↷</button>
        <button data-action="reset">Tam boy</button>
        <button data-action="minus" aria-label="Uzaklaştır">−</button>
        <button data-action="plus" aria-label="Yakınlaştır">+</button>
      </div>
    </section>
    <section class="locker">
      <header><h2 id="wardrobe-title">Asker hazırlığı</h2><button data-action="cancel" aria-label="Vazgeç">×</button></header>
      <nav>${sections.map(([name],i)=>`<button data-tab="${i}">${name}</button>`).join('')}</nav>
      <div class="choices"></div>
      <footer>
        <output role="status"></output>
        <button data-action="defaults">Varsayılanlar</button>
        <button data-action="save">Kaydet ve dön</button>
      </footer>
    </section>`;
  document.body.append(panel);
  const get = selector => panel.querySelector(selector);
  const turn = get('.turn'), choices = get('.choices'), status = get('output');
  const tabs = Array.from(panel.querySelectorAll('[data-tab]'));
  const prepare = document.getElementById('prepare');
  let scene, model, draft, tab, zoom, yaw, height;
  const clamp = THREE.MathUtils.clamp;
  const startYaw = -Math.PI/2+.54;
  function disposeModel() {
    if (!model) return;
    model.skeleton.dispose();
    removeOutfit(model);
    model = null;
  }
  function rebuild() {
    disposeModel();
    model = previewOutfit(draft);
    scene.add(model);
    status.textContent = '';
  }
  function frame(z, y) {
    zoom = clamp(z,1,5.4);
    height = clamp(y,.94/zoom,1.82-.94/zoom+.08);
  }
  function zoomBy(factor) {
    const was = zoom;
    const next = clamp(zoom*factor,1,5.4);
    frame(next,height+1.03*(1/was-1/next));
  }
  function selectSection(i) {
    tab = i;
    tabs.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    yaw=startYaw;
    if (i===1 || i===2) frame(4.45,1.615);
    else if (i===3) frame(1.7,1.18);
    else frame(1,.94);
    choices.replaceChildren();
    for(const [id,[label,options]] of Object.entries(sections[i][1])) {
      if (id==='camo' || id==='flag') {
        const field = document.createElement('fieldset');
        field.className = id;
        field.innerHTML = `<legend>${label}</legend>`;
        for(const [value,text] of Object.entries(options)) {
          const button = document.createElement('button');
          button.dataset.field=id;
          button.value=value;
          button.innerHTML=`<img alt="" src="${swatch(id,value)}">${text}`;
          button.setAttribute('aria-pressed',String(draft[id]===value));
          field.append(button);
        }
        choices.append(field);
      } else {
        const row = document.createElement('label');
        row.innerHTML = `${label}<select name="${id}">${Object.entries(options).map(([value,text])=>
          `<option value="${value}">${text}</option>`).join('')}</select>`;
        row.lastElementChild.value=draft[id];
        choices.append(row);
      }
    }
    const note = document.createElement('p');
    note.textContent = [
      'Arma sağ omuz ve göğüste taşınır. Takımını değiştirmez.',
      'Maske takılıyken sakal seçimin korunur.', '',
      'Ekipman görünüşü değiştirir. Mühimmat ve koruma aynı kalır.',
      'Bu izler sağlığını etkilemez.',
    ][i];
    choices.append(note);
    choices.scrollTop = 0;
  }
  function open() {
    game.controls.reset();
    if(document.pointerLockElement) document.exitPointerLock();
    draft = {...game.soldier.appearance};
    scene ??= studio();
    rebuild();
    selectSection(0);
    panel.showModal();
    turn.focus({preventScroll:true});
  }
  function close() {
    disposeModel();
    game.controls.reset();
    panel.close();
    if (document.activeElement === prepare) renderer.domElement.focus({preventScroll:true});
  }
  prepare.onclick=open;
  prepare.onkeydown=e=>{
    if (e.code==='Enter' || e.code==='Space') e.stopPropagation();
  };
  panel.oncancel=e=>{e.preventDefault(); close();};
  panel.onchange=e=>{
    const {name,value}=e.target;
    draft[name]=value;
    if(name==='pack' || name==='radio') yaw=2.21;
    else if (tab===3) yaw=startYaw;
    if(name==='knees' || name==='bandage' || name==='gloves') frame(1,.94);
    rebuild();
  };
  const actions = {
    left:()=>yaw-=Math.PI/6, right:()=>yaw+=Math.PI/6,
    plus:()=>zoomBy(1.32), minus:()=>zoomBy(1/1.32),
    reset:()=>{yaw=startYaw; frame(1,.94);},
    defaults:()=>{draft=appearance(); rebuild(); selectSection(tab);},
    cancel:close,
    save:()=>{
      if (game.customize(draft)) close();
      else status.textContent='Görünüm uygulandı. Tarayıcı kayda izin vermediği için yalnızca bu oturumda kalacak.';
    },
  };
  panel.onclick=e=>{
    const b=e.target.closest('button');
    if(!b) return;
    const {tab,action,field}=b.dataset;
    if(tab!=null) selectSection(+tab);
    else if(action) actions[action]();
    else if(field) {
      draft[field]=b.value;
      for(const item of b.parentElement.querySelectorAll('button')) item.setAttribute('aria-pressed',String(item===b));
      if(field==='flag') {yaw=-.87; frame(2.7,1.35);}
      else frame(1,.94);
      rebuild();
    }
  };
  window.addEventListener('keydown',e=>{
    if (!panel.open) return;
    e.stopImmediatePropagation();
    if (e.code==='KeyP' || e.code==='Escape') {
      e.preventDefault();
      if (!e.repeat) close();
    } else if (e.target.tagName!=='SELECT') {
      const action = {ArrowLeft:'left',ArrowRight:'right','+':'plus','=':'plus','-':'minus'}[e.key];
      if (action) {e.preventDefault(); actions[action]();}
    }
  },true);
  let x, y;
  turn.onpointerdown=e=>{
    if (!e.isPrimary) return;
    x=e.clientX;
    y=e.clientY;
    turn.setPointerCapture(e.pointerId);
  };
  turn.onpointermove=e=>{
    if(!turn.hasPointerCapture(e.pointerId)) return;
    yaw+=(e.clientX-x)*2*Math.PI/turn.clientWidth;
    frame(zoom,height+(e.clientY-y)*2.06/(turn.clientHeight*zoom));
    x=e.clientX;
    y=e.clientY;
  };
  turn.onwheel=e=>{e.preventDefault(); zoomBy(Math.exp(-e.deltaY*.0018));};

  return {
    open, get active() {return panel.open;},
    draw() {
      const {width:w,height:h,top}=turn.getBoundingClientRect();
      if(!w || !h) return;
      const half = Math.max(1.03,.46*h/w)/zoom;
      camera.top=half; camera.bottom=-half;
      camera.right=half*w/h; camera.left=-camera.right;
      camera.position.set(0,height+.42/zoom,4);
      camera.lookAt(0,height,0);
      camera.updateProjectionMatrix();
      model.rotation.y=yaw;
      renderer.info.reset();
      renderer.setViewport(0,innerHeight-h-top,w,h);
      renderer.render(scene,camera);
      renderer.setViewport(0,0,innerWidth,innerHeight);
    },
  };
}

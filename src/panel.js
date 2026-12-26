import {WEAPONS} from './rules.js';
import {DEV} from './dev.js';

const options = items => Object.entries(items).map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
const titles = {morning:'Morning', noon:'Noon', evening:'Evening', night:'Night'};
const skies = {dry:'Clear', rain:'Rain', storm:'Downpour', fog:'Fog', gale:'Storm', winter:'Winter'};
const slider = (id, name, min, max) => `<label>${name}<input type="range" id="${id}" min="${min}" max="${max}" step="5"><output></output></label>`;

// Oyunun DOM girişlerinden ayrı, fare kilidi bırakılınca da çalışır.
export function createPanel(game, canvas, wardrobe) {
  const panel = document.createElement('aside');
  panel.id = 'panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Developer panel');
  panel.innerHTML = `
    <header><b>P</b> Field settings <button id="close" aria-label="Close">×</button></header>
    <div id="stats"></div>
    <button id="customize">Set up soldier</button>
    <fieldset><legend>01　Loadout</legend>
      <label>Weapon<select id="weapon">${options(Object.fromEntries((game.guns ?? Object.keys(WEAPONS)).map(key=>[key,WEAPONS[key].name])))}</select></label>
      ${slider('brightness','Reticle',15,180)}
      ${slider('recoil','Recoil',0,180)}
    </fieldset>
    <fieldset><legend>02　Display</legend>
      <label>Changing weather and time<input id="dynamic" type="checkbox"></label>
      <label>Time<select id="time">${options(titles)}</select></label>
      <label>Weather<select id="weather">${options(skies)}</select></label>
      ${slider('motion','Camera motion',0,150)}
      ${slider('lens','Lens effect',0,160)}
      ${slider('exposure','Exposure',55,165)}
    </fieldset>
    <fieldset><legend>03　Testing</legend>
      <label>Night downpour<button id="incident">Try the flank</button></label>
      <label>Invincible<input id="invincible" type="checkbox"></label>
      <label>Unlimited ammo<input id="ammo" type="checkbox"></label>
      <label>Freeze AI<input id="freeze" type="checkbox"></label>
    </fieldset>
    <footer><button id="defaults">Reset</button><button id="resume">Back</button></footer>`;
  document.body.append(panel);
  const get = id => panel.querySelector('#'+id);
  const weapon = get('weapon'), hour = get('time'), weather = get('weather');
  const settings = game.render.settings;
  const key = 'km.visual.1';
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const name in settings) if (Number.isFinite(saved?.[name])) settings[name] = Math.max(+get(name).min, Math.min(+get(name).max, saved[name]*100))/100;
  } catch { /* Kayıt izni olmayan iframe. */ }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch { /* Geçici ayarlar. */ }
  }
  function sync() {
    weapon.value = game.gear.gun.weapon;
    weapon.disabled = game.player.busy>0 || game.me.dead;
    get('incident').disabled = game.me.dead || !game.front.available();
    hour.value = game.mood.time; weather.value = game.mood.weather;
    for (const input of panel.querySelectorAll('input')) {
      const value = settings[input.id] ?? game.practice[input.id];
      if (input.type === 'checkbox') input.checked = value;
      else {
        input.value = Math.round(value*100);
        input.nextElementSibling.value = input.value+'%';
      }
    }
  }
  weapon.onchange=()=>game.equip(weapon.value);
  hour.onchange=weather.onchange=()=>game.weather(hour.value,weather.value);
  for (const input of panel.querySelectorAll('input')) input.oninput=()=>{
    if (input.type==='checkbox') game.practice[input.id]=input.checked;
    else {
      const target = input.id in settings ? settings : game.practice;
      target[input.id]=Number(input.value)/100;
      input.nextElementSibling.value=input.value+'%';
      save();
    }
  };
  get('incident').onclick=()=>{
    game.demo();
    toggle();
  };
  get('defaults').onclick=()=>{
    for(const name in settings) settings[name]=1;
    Object.assign(game.practice,{recoil:1,invincible:false,ammo:false,freeze:false,dynamic:true});
    save(); sync();
  };
  function toggle() {
    if (game.phase==='loading') return;
    panel.hidden=!panel.hidden;
    document.body.classList.toggle('tuning',!panel.hidden);
    game.controls.reset();
    if (!panel.hidden) {
      game.setPaused(true);
      if(document.pointerLockElement===canvas) document.exitPointerLock();
      sync();
    } else {
      game.setPaused(false);
      canvas.focus({ preventScroll:true });
      if(game.phase==='play' && !matchMedia('(pointer:coarse)').matches) canvas.requestPointerLock?.()?.catch?.(()=>{});
    }
  }
  get('close').onclick=get('resume').onclick=toggle;
  get('customize').onclick=wardrobe.open;
  window.addEventListener('keydown',e=>{
    if (wardrobe.active || !DEV) return;
    if(e.code==='KeyP'||(!panel.hidden && e.code==='Escape')) {
      e.preventDefault(); e.stopImmediatePropagation();
      if(!e.repeat) toggle();
    } else if(!panel.hidden) e.stopImmediatePropagation();
  },true);
  let start = performance.now(), frames = 0, fps = 0;
  return (now)=>{
    if(panel.hidden) {
      frames++;
      if(now-start>500) { fps=Math.round(1000*frames/(now-start)); frames=0; start=now; }
    } else {
      start=now; frames=0;
      const info=game.render.renderer.info.render;
      get('stats').textContent=`${fps} FPS   /   ${info.calls} draws   /   ${Math.round(info.triangles/1000)}k triangles`;
      if (game.map.world) get('stats').textContent += ` · ${game.map.region.name} · Seed ${game.map.seed} · ${game.map.chunks.size} chunks`;
    }
    return !panel.hidden;
  };
}

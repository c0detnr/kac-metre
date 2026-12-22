// Oyunun birleştiği yer: oyuncu, mermiler, patlamalar, tempo, ölüm ve yeniden başlama.
import * as THREE from 'three';
import { createRender } from './render.js';
import { createWorld } from './world.js';
import { createCovers } from './covers.js';
import { createFx } from './fx.js';
import { createSoldier } from './soldier.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createGestures, bindInput } from './input.js';
import { createInfantry, lane } from './infantry.js';
import { createThreats } from './threats.js';
import { ENEMY, PLAYER, blastHits, createDirector, createRoster, metres, parseCorpse, trace } from './rules.js';

const STAND = 0.75; // siperin kenarından duruş uzaklığı
const COVER_TOP = 1.2; // çömelen askerin başını örten, doğrulanın namlusunu örtmeyen yükseklik
const SAVE = 'kac-metre:son-asker';
// covers: siper hasarı [yarıçap, güç] · size: blastHits ölçeği · flash: kandela
const BLASTS = {
  shell: { fx: 1.7, sound: 1, size: 2, covers: [1.7, 9], flash: 600, shake: 1, reach: 20, cause: 'Top mermisi siperini buldu.' },
  bomb: { fx: 0.8, sound: 0.4, size: 1.3, covers: [0.7, 3], flash: 250, shake: 0.7, reach: 12, cause: 'Dron tam üstündeydi.' },
  crash: { fx: 0.35, sound: 0.2, size: 0.5, covers: [0.3, 1], flash: 90, shake: 0.3, reach: 6, cause: 'Düşen dron üstüne geldi.' },
  roof: { fx: 0.7, sound: 0.4, size: 0, covers: null, flash: 200, shake: 0.75, reach: 12, cause: '' },
};
const { damp, smoothstep } = THREE.MathUtils;
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3(), aim = new THREE.Vector3();
const RIGHT = new THREE.Vector3(1, 0, 0);

const store = {
  read() { try { return parseCorpse(localStorage.getItem(SAVE)); } catch { return null; } },
  write(corpse) { try { localStorage.setItem(SAVE, JSON.stringify(corpse)); } catch { /* özel sekmede kayıt yok, oyun sürer */ } },
};

export function createGame(canvas, hudRoot) {
  const render = createRender(canvas), { scene } = render;
  const world = createWorld(scene), { groundY } = world;
  const audio = createAudio(), hud = createHud(hudRoot);
  const fx = createFx(scene, { groundY });
  const covers = createCovers(scene, {
    onChunk(pos, material, count) {
      fx.chunk(pos, material, count);
      if (count > 14) audio.collapse(pos.x - me.x);
    },
  });
  const gestures = createGestures();
  const infantry = createInfantry({ scene, world, covers, fx, audio, render, createSoldier, onShot: enemyShot });
  const threats = createThreats({ scene, world, covers, fx, audio, render, onBlast: blast });
  const nextMan = createRoster(), taught = new Set();
  const env = { covers, targets: [], groundY };

  // Oyuncunun öteki modüllere görünen hâli
  const me = { x: 0, index: -1, state: 'crouch', edge: 8, view: 0, half: 7.5, dead: false };
  let soldier, man, director, corpse = null, touch = matchMedia('(pointer: coarse)').matches;
  let phase = 'loading', time = 0, clock = 0, lesson = null, p;

  // ---- Kuruluş ----
  function settle(s) { s.die(); for (let i = 0; i < 260; i++) s.update(1 / 60); }

  for (const [i, spot] of world.corpseSpots.entries()) {
    // Yan çevrilen ceset kendi eğimini okusun
    const s = createSoldier({ side: i % 3 ? 'enemy' : 'player', seed: 40 + i, groundY: (x) => groundY(spot.x + (x - spot.x) * Math.cos(spot.rot)) });
    s.group.position.set(spot.x, groundY(spot.x), spot.z);
    settle(s);
    if (i % 4 === 1) { s.sever(i % 8 === 1 ? 'legR' : 'armL'); for (let k = 0; k < 120; k++) s.update(1 / 60); }
    s.group.rotation.y = spot.rot;
    s.group.traverse((o) => { o.castShadow = false; });
    s.spot = spot.x;
    scene.add(s.group);
    (world.fallen ??= []).push(s);
  }

  const stop = (cover) => cover.x - cover.w / 2 - STAND;

  function placeCovers() {
    covers.clear();
    for (const { x, w, material } of world.coverSpots) {
      // Üst kenar iki yandaki askerin ayağına göre: yamaçta kimse baştan açıkta kalmasın
      const top = (groundY(x - w / 2 - STAND) + groundY(x + w / 2 + STAND)) / 2 + COVER_TOP, y = groundY(x) - 0.03;
      covers.add({ x, y, w, h: top - y, material });
    }
  }

  function reset() {
    threats.clear(); infantry.clear(); fx.clear(); hud.clear(); gestures.reset();
    audio.stopAll();
    soldier?.dispose(); corpse?.s.dispose();
    placeCovers();
    man = nextMan(); director = createDirector();
    soldier = createSoldier({ side: 'player', seed: 7, groundY });
    soldier.onBleed = (pos) => fx.drip(pos);
    scene.add(soldier.group);
    p = { mode: 'cover', hits: 0, hurt: 0, mag: PLAYER.mag, reserve: PLAYER.reserve, cool: 0, raise: 0, recoil: 0, reload: 0, stagger: 0, speed: 0, goal: 0, stepped: 0, tired: 0, clicked: false };
    Object.assign(me, { x: 0, index: -1, state: 'crouch', dead: false });
    soldier.group.position.set(0, groundY(0), 0);
    const last = store.read();
    corpse = last && { ...last, s: createSoldier({ side: 'player', seed: 3 + Math.round(last.x * 10), groundY }) };
    if (corpse) {
      corpse.s.group.position.set(corpse.x, groundY(corpse.x), -0.62);
      settle(corpse.s);
      corpse.s.group.traverse((o) => { o.castShadow = false; });
      scene.add(corpse.s.group);
    }
    view();
    render.setHurt(0); render.setFade(1);
    render.update(5, time, me.view); // kamera başa sıçrar; ekran o sırada siyah
  }

  function begin() { phase = 'play'; clock = 0; hud.card(null); audio.breath(0.3); }

  // ---- Öğretme ----
  function teach(id, onTouch, onKeys, seconds) {
    if (taught.has(id)) return;
    taught.add(id); lesson = id;
    hud.hint(touch ? onTouch : onKeys, seconds);
  }
  /** Oyuncu hareketi yaptı: yazısı söner, bir daha çıkmaz. */
  function learned(id) {
    taught.add(id);
    if (lesson === id) { lesson = null; hud.hideHint(); }
  }

  // ---- Mermi ve patlama ----
  /** Mermiyi yürütür, izini ve sesini bırakır; vurulan hedefi döndürür. */
  function fly(a, b, targets, power) {
    env.targets = targets;
    const hit = trace(a, b, env);
    if (hit) b.lerpVectors(a, b, hit.t);
    dir.subVectors(b, a).normalize();
    fx.tracer(a, b);
    if (!hit || hit.kind === 'target') return hit;
    const material = hit.kind === 'cover' ? hit.cover.material : 'mud';
    fx.impact(at.set(b.x, b.y, 0.2), dir, material);
    audio.impact(material, b.x - me.x);
    if (hit.kind === 'cover') covers.damage(b, 0.1, power);
    return hit;
  }

  const drone = { hitTest: threats.hitTest };
  function shoot() {
    p.cool = PLAYER.rate; p.mag--; gestures.fired();
    soldier.muzzle(from); from.z = 0;
    dir.subVectors(aim, from); if (dir.x < 0.4) dir.x = 0.4;
    const angle = THREE.MathUtils.clamp(Math.atan2(dir.y, dir.x), -0.6, 0.85) + p.recoil + (Math.random() - 0.5) * 0.012
      + Math.sin(time * 2.3) * (0.003 + 0.012 * p.tired + 0.006 * p.hits); // nefes ve yara namluyu oynatır
    dir.set(Math.cos(angle), Math.sin(angle), 0);
    to.copy(from).addScaledVector(dir, 60);
    fx.muzzle(from, dir); render.flash(from, 0xffb060, 50, 0.08); render.shake(0.17);
    soldier.kick(); soldier.ejector(at); fx.casing(at, dir.set(-0.5, 1, 0.6));
    audio.shot('player', 0); audio.casing();
    p.recoil = Math.min(0.05, p.recoil + 0.009);
    hud.ammo(p.mag, p.reserve);

    const hit = fly(from, to, [drone, ...infantry.list.map((e) => (e.target ??= { e, hitTest: e.s.hitTest }))], 1);
    if (hit?.kind !== 'target') return;
    if (hit.target === drone) {
      fx.impact(to, dir, 'metal'); audio.impact('metal', to.x - me.x); threats.hit();
    } else {
      fx.blood(at.set(to.x, to.y, 0.1), dir, hit.part === 'head' ? 1 : 0.55);
      audio.impact('flesh', to.x - me.x);
      infantry.hit(hit.target.e, hit.part, at.copy(dir).multiplyScalar(2.6).setY(0.6), me);
    }
  }

  const body = { hitTest: (a, b) => soldier.hitTest(a, b) };
  function enemyShot(e, a, b) {
    const hit = fly(a, b, me.dead ? [] : [body], ENEMY.power);
    if (hit?.kind === 'target') {
      const cover = covers.list[me.index];
      const cause = p.mode === 'run' ? 'Koşarken vuruldu.' : me.state === 'aim' ? 'Ateş ederken vuruldu.' : me.state === 'prone' ? 'Yerde yatarken vuruldu.'
        : cover && b.y < cover.y + cover.h - 0.1 && me.x < cover.x ? 'Siperi eridi, mermi delikten geçti.' : 'Siperi başını örtmüyordu.';
      fx.blood(at.set(b.x, b.y, 0.15), dir, 0.8);
      audio.impact('flesh', 0);
      hurt(1, cause, at.copy(dir).multiplyScalar(2.4).setY(0.5));
      return true;
    }
    // Yanından geçen mermi duyulur
    if (a.x > me.x && b.x < me.x + 1.5) audio.flyby(0.5);
    return false;
  }

  function hurt(hits, cause, impulse, sever) {
    if (me.dead || phase !== 'play' || hits <= 0) return;
    p.hits += hits; p.hurt = 1; p.stagger = 0.75;
    render.shake(0.5);
    if (p.hits >= PLAYER.hits) die(cause, impulse, sever);
  }

  function blast(pos, kind) {
    const b = BLASTS[kind], { x, y } = pos, d = x - me.x, far = Math.abs(d);
    fx.explosion(pos, b.fx);
    if (kind !== 'crash') fx.smoke(pos, b.fx);
    render.flash(at.set(x, y + 0.6, 0), 0xff7a2c, b.flash, 0.6);
    render.shake(b.shake * Math.max(0, 1 - far / b.reach));
    audio.explosion(d, b.sound);
    if (far < b.reach / 3) audio.ring(b.sound * (1 - far / b.reach));
    if (!b.covers) { for (let i = 0; i < 5; i++) fx.chunk(at.set(x + (i - 2) * 0.5, groundY(x) + 2.2, 0.3), 'mud', 5); return; }
    from.set(x, y + 0.5, 0); to.set(me.x, groundY(me.x) + 0.6, 0);
    const shielded = !!covers.raycast(from, to), size = b.size;
    covers.damage(at.set(x, y + 0.4, 0), ...b.covers);
    infantry.blast(x, y, size, me);
    const hits = blastHits(Math.hypot(far, y - groundY(me.x) - 0.1), size, { prone: me.state === 'prone', shielded });
    const push = new THREE.Vector3(Math.sign(-d) * 4, 3.5, 0.6);
    hurt(hits, b.cause, push, hits === 3);
  }

  function die(cause, impulse, sever) {
    me.dead = true; phase = 'dead'; clock = 0;
    soldier.die(impulse);
    if (sever) for (const limb of ['legL', 'armR', 'legR']) if (Math.random() < 0.55) soldier.sever(limb, impulse);
    store.write({ x: +me.x.toFixed(2), name: man.name, ammo: p.mag + p.reserve });
    p.cause = cause;
    hud.clear();
    audio.stopAll(); audio.bodyfall(0); audio.music('death');
  }

  // ---- Oyuncu ----
  function dash() {
    if (p.mode === 'run') return;
    const cover = covers.list[me.index + 1], goal = cover ? stop(cover) : world.length;
    if (infantry.blocks(me.x - 0.5, goal + 0.4)) { hud.hint('Yolu düşman tutuyor.', 2.5); return; }
    p.mode = 'run'; p.goal = goal; p.stepped = me.x;
    learned('dash');
  }

  function startReload() {
    if (p.reload > 0 || p.mag === PLAYER.mag || !p.reserve) return;
    p.reload = PLAYER.reload;
    soldier.reload(PLAYER.reload); audio.reload();
    hud.ammo(p.mag, p.reserve, PLAYER.reload + 1.2);
  }

  function updatePlayer(dt, now) {
    for (const name of gestures.events.splice(0)) {
      if (name === 'dash') dash();
      else if (name === 'prone') { p.mode = p.mode === 'prone' ? 'cover' : 'prone'; p.speed = 0; learned('prone'); }
      else if (name === 'reload') startReload();
    }
    p.cool -= dt; p.stagger -= dt;
    p.recoil = damp(p.recoil, 0, 5, dt);

    if (p.mode === 'run') {
      // Art arda koşunca ağırlaşır
      p.speed = Math.min(THREE.MathUtils.lerp(PLAYER.run, PLAYER.tired, smoothstep(p.tired, 0.7, 1)), p.speed + 11 * dt);
      me.x = Math.min(p.goal, me.x + p.speed * dt);
      p.tired = Math.min(1, p.tired + dt * 0.3);
      if (me.x - p.stepped > 0.95) { p.stepped = me.x; audio.step(); }
      if (me.x >= p.goal) {
        p.mode = 'cover'; p.speed = 0; audio.step();
        if (me.index + 1 < covers.list.length) me.index++;
      }
    } else p.tired = Math.max(0, p.tired - dt * 0.12);

    if (p.reload > 0 && (p.reload -= dt) <= 0) {
      const n = Math.min(PLAYER.mag - p.mag, p.reserve);
      p.mag += n; p.reserve -= n;
      hud.ammo(p.mag, p.reserve);
    }
    if (!p.mag && p.reserve && p.reload <= 0 && p.mode !== 'run') startReload();

    const wants = gestures.holding(now) && p.mode !== 'run';
    if (!wants) p.clicked = false;
    else if (!p.mag && !p.reserve && !p.clicked) { p.clicked = true; audio.empty(); hud.ammo(0, 0); }
    const up = wants && p.mag > 0 && p.reload <= 0 && p.stagger <= 0;
    let state = p.mode === 'run' ? 'run' : p.mode === 'prone' ? 'prone' : 'crouch';
    if (up) {
      render.toPlane(gestures.aim.x, gestures.aim.y, aim);
      soldier.aimAt(aim);
      // Yatarken önü açıksa yerden atar, siper kapatıyorsa doğrulur
      if (state === 'prone') { from.set(me.x, groundY(me.x) + 0.42, 0); to.set(me.x + 2.6, from.y, 0); if (covers.raycast(from, to)) p.mode = state = 'cover'; }
      if (state !== 'prone') state = 'aim';
      soldier.muzzle(from);
      const ready = state === 'prone' || from.y > groundY(me.x) + COVER_TOP + 0.05;
      p.raise = ready ? p.raise + dt : 0;
      if (ready && p.cool <= 0 && gestures.armed(now)) shoot();
    } else p.raise = 0;
    me.state = state;
    if (soldier.state !== state) soldier.setState(state);

    if (corpse?.ammo && Math.abs(corpse.x - me.x) < 0.9) {
      p.reserve += corpse.ammo;
      hud.ammo(p.mag, p.reserve, 3.5);
      hud.hint(`${corpse.name} burada kaldı. ${corpse.ammo} mermisini aldın.`, 4.5);
      corpse.ammo = 0;
      store.write({ x: corpse.x, name: corpse.name, ammo: 0 });
    }
    if (me.x >= world.length) { phase = 'end'; clock = 0; hud.clear(); audio.music(null); }
  }

  // ---- Olaylar ----
  function happen(event) {
    if (event.type === 'ghost') threats.ghost(me);
    if (event.type === 'drone') {
      threats.sendDrone(me, event.bombs);
      teach('drone', 'Dron. Vur, kaç ya da çatı altına gir.', 'Dron. Vur, kaç ya da çatı altına gir.', 6);
    }
    if (event.type === 'shell') {
      threats.shell(event.cover === undefined ? me.x + event.at : covers.list[event.cover].x, me);
      if (event.ranging === 1) hud.hint('Yerini buldular. Burada kalma.', 5);
      else teach('prone', 'Aşağı kaydır: yere yat.', 'S: yere yat.', 5);
    }
    if (event.type === 'infantry') {
      infantry.spawn(event.count, me, me.index >= 10 ? 3 : 2);
      if (event.flare) { render.flare(me.x + 7); audio.flare(8); }
      teach('fire', 'Basılı tut: doğrul ve ateş et. Bırak: siperlen.', 'Fareyi basılı tut: doğrul ve ateş et. Bırak: siperlen.', 8);
    }
  }

  function updatePlay(dt, now) {
    if (clock > 6 && me.index < 0) teach('dash', 'Sağa kaydır: sonraki sipere koş.', 'D: sonraki sipere koş.', 12);
    if (clock > 3) updatePlayer(dt, now); else gestures.events.length = 0;
    const fighting = infantry.active, sky = threats.active;
    const event = phase === 'play' && director.update(dt, { index: me.index, busy: fighting || sky, fighting });
    if (event) happen(event);
    if (fighting && me.index >= 0 && covers.integrity(covers.list[me.index]) < 0.6) teach('melt', 'Siperin eriyor. Açılan delikten vurulursun.', 'Siperin eriyor. Açılan delikten vurulursun.', 5);
    audio.music(phase === 'play' && (fighting || (threats.drone && threats.drone.phase !== 'ghost')) ? 'tension' : null);
    audio.breath(Math.min(1, 0.2 + p.tired * 0.35 + (fighting || sky ? 0.2 : 0) + p.hits * 0.22));

    const warn = threats.warn(me);
    if (!warn) { hud.unmark(); return; }
    at.set(warn.x, warn.y, 0).project(render.camera);
    hud.mark(at.x / 2 + 0.5, 0.5 - at.y / 2, warn.urgency, warn.falls);
  }

  /** Kamera oyuncunun önünü gösterir; tehdit varken daha da açılır. */
  let lead = 4;
  function view() {
    const { camera } = render;
    me.half = Math.tan(camera.fov * Math.PI / 360) * camera.position.z * camera.aspect;
    me.view = me.x + lead;
    me.edge = me.x + me.half * 2 - 1.3;
  }

  // ---- Akış ----
  function update(dt) {
    time += dt; clock += dt;
    const now = performance.now() / 1000;
    let fade = 1, hurtGoal = 0;
    if (phase === 'title' || phase === 'loading') {
      if (gestures.events.splice(0).includes('tap') && phase === 'title') begin();
    } else if (phase === 'play') {
      // Önce yalnız nefes ve yağmur, sonra ufukta bir patlama, en son siper
      if (clock >= 2.4 && clock - dt < 2.4) { render.horizon(me.x + 9, 1); audio.explosion(75, 1); }
      const glimpse = clock > 2.4 ? Math.exp(-(clock - 2.4) * 2.2) * 0.75 : 0;
      fade = Math.min(1 - glimpse, 1 - smoothstep(clock, 3.4, 8));
      updatePlay(dt, now);
      hurtGoal = [0, 0.42, 0.78, 1][Math.min(3, p.hits)];
    } else if (phase === 'dead') {
      fade = smoothstep(clock, 1.2, 5.2); hurtGoal = 1 - smoothstep(clock, 1, 4);
      if (clock >= 4.2 && clock - dt < 4.2) hud.card([[`${man.name}, ${man.age}. ${man.was}`], [`${metres(me.x)} metre yürüdü.`], [p.cause, 'small'], ['Yeniden dene', 'small']]);
      const tap = gestures.events.splice(0).includes('tap');
      if (tap && clock > 4.8) { reset(); begin(); }
    } else if (phase === 'end') {
      // Zafer yok: yürür, karanlık kapanır
      p.speed = damp(p.speed, 1.25, 3, dt);
      if (clock < 14) me.x += p.speed * dt;
      soldier.setState('run'); me.state = 'run';
      if (me.x - p.stepped > 0.75 && clock < 10) { p.stepped = me.x; audio.step(); }
      fade = smoothstep(clock, 3, 11);
      audio.breath(0.3 * (1 - smoothstep(clock, 4, 11)));
      if (clock >= 9 && clock - dt < 9) hud.card([[`${man.name}, ${man.age}. ${man.was}`], ['160 metre yürüdü.'], ['Karşı siper boştu.', 'small'], ['Yeniden dene', 'small']]);
      const tap = gestures.events.splice(0).includes('tap');
      if (tap && clock > 10) { reset(); begin(); }
    }

    p.hurt = damp(p.hurt, hurtGoal, 2.5, dt);
    render.setHurt(p.hurt); audio.setHurt(phase === 'play' ? hurtGoal * 0.8 : 0);
    render.setFade(fade);

    lead = damp(lead, infantry.active || threats.drone ? me.half - 1.4 : me.half * 0.6, 1.6, dt);
    view();
    const g = soldier.group.position, side = p.mode === 'run' ? lane(me.x, covers.list) : 0;
    g.set(me.x, groundY(me.x), damp(g.z, side, 9, dt));
    soldier.update(dt);
    infantry.update(dt, me);
    if (phase !== 'title' && phase !== 'loading') threats.update(dt, time, me);
    covers.update(dt);
    fx.update(dt);
    for (const s of world.fallen) s.group.visible = Math.abs(s.spot - me.view) < me.half + 2;
    if (corpse) corpse.s.group.visible = Math.abs(corpse.x - me.view) < me.half + 2;
    for (const c of covers.list) c.mesh.visible = Math.abs(c.x - me.view) < me.half + 2.5;
    world.update(dt, time, me.x);
    render.update(dt, time, me.view);
    audio.update(dt);
    hud.update(dt);
  }

  reset();
  bindInput(canvas, gestures, (type) => { touch = type === 'touch'; audio.unlock(); });
  render.render(); // shader'lar siyah ekranda derlenir
  audio.ready.then(() => { phase = 'title'; hud.card([['Başlamak için dokun']]); });

  return {
    update, draw: render.render, resize: render.resize, render, covers, infantry, threats, me, gestures, audio, fx,
    held: false,
    get phase() { return phase; }, get player() { return p; }, get clock() { return clock; }, get director() { return director; }, get corpse() { return corpse; }, get man() { return man; },
    event: happen, hurt, blast,
    /** Test: siper sırasına ışınlar */
    goto(index) { const c = covers.list[index]; me.index = index; me.x = c ? stop(c) : 0; p.mode = 'cover'; },
  };
}

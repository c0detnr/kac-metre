// Serbest haritada iki tarafın askerleri: siperden sipere atılır, biri bastırırken öteki yandan dolaşır.
import * as THREE from 'three';
import { ALLY, DOWN, ENEMY, WAVES, aimError, clamp, pickFoe, range, wound } from './rules.js';

const RADIUS = 0.35, BACK = 0.75; // gövde; siperin arkasında durduğu uzaklık
const RANGE = 75; // mermi yolu (m)
const ACTIVE = 18, KEEP = 8; // sahadaki asker, yerde kalan ceset
const SHOOTERS = 4; // oyuncuya aynı anda ateş eden
const PRESS = [9, 14], BREAK = [2, 4]; // baskının sürdüğü ve teke düştüğü süre (sn): siperden çıkma fırsatı
const TEMPER = WAVES[5]; // hazırlık, ilk sapma ve ilerleme sıklığı sert dalganınki
const NADE = -ENEMY.near; // bu kadar yakındaki siperliye bomba atılır (m)
const FIGHT = [8, 28]; // tutulacak siperin hedefe uzaklığı (m)
const ESCORT = [8, 20]; // dostun oyuncuya uzaklığı (m)
const CLUMSY = 24; // dost yakında da bu uzaklıktaki kadar dağıtır: işi oyuncu yapar
const HOP = 18; // ateş altında tek atılım (m)
const WALK = { enemy: 1.7, ally: 2.2 }; // dost, yürüyen oyuncuya yetişir
const GLOOM = 12, BEAM = 15; // çatı altındaki karanlıkta görülme uzaklığı; yanan fenerin görüşe eklediği (m)
const DREAD = 12, HEARD = 30; // oyuncunun dronundan ürkme ve onu fark etme uzaklığı (m)
const AID = 1.1; // sıhhiyenin yaralıya uzaklığı (m)
const MEMORY = 12, RUMOR = 20; // gördüğünü ve duyduğunu aklında tutma (sn)
const RULES = { enemy: { ...ENEMY, ready: TEMPER.ready, hide: [0.8, 2] }, ally: ALLY };

const rnd = Math.random;
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), out = new THREE.Vector3(), at = new THREE.Vector3();
const eye = new THREE.Vector3(), body = new THREE.Vector3(), spotAt = { x: 0, z: 0 }, known = { x: 0, z: 0, sure: false };
const hold = () => ({ x: 0, z: 0, px: 0, pz: 0, cx: 0, cz: 0, nx: 0, nz: 0, cover: null, open: true, tall: false, cost: Infinity });
const TOP = [hold(), hold(), hold(), hold()], cand = hold();

const firing = (e) => e.phase === 'ready' || e.phase === 'burst' || e.phase === 'gap';
const stance = (f) => (f.s ? f.s.state : f.state);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const height = (f) => {
  const s = stance(f);
  return s === 'air' ? 0 : s === 'prone' || s === 'crawl' ? 0.3 : s === 'crouch' || s === 'blind' ? 0.7 : s === 'run' ? 1.05 : 1.35;
};

/** spots: map.covers sırasında, cover alanı dolu · onShot(e, from, to) → vurdu mu · toss(from, x, z) */
export function createSquad({ scene, space, nav, covers, fx, sound, render, createSoldier, groundY, spots, onShot, toss }) {
  const list = [], dead = [], turn = [], choice = [];
  const rumor = { enemy: { x: 0, z: 0, age: Infinity }, ally: { x: 0, z: 0, age: Infinity } }; // tarafın duyduğu son silah sesi
  let me = { x: 0, y: 0, z: 0, yaw: 0, state: 'walk', dead: true }, air = null, sight = 45, seed = 100, nade = 6, frame = 0;
  let press = range(PRESS), calm = 0, medic = null, aid = null; // press, calm: baskı ve arası · aid: { left, bind } yerdeki oyuncuya yardım

  const standing = (e) => !e.dead && e.phase !== 'crawl';
  const live = (f) => f && (f === me ? !me.dead : standing(f));
  const count = (side) => list.reduce((n, e) => n + (e.side === side && standing(e)), 0);
  const onMe = () => list.reduce((n, e) => n + (e.foe === me && firing(e)), 0);
  const cap = () => (calm > 0 ? 1 : SHOOTERS);
  const ruined = (e) => !!e.hold.cover && covers.integrity(e.hold.cover) < 0.35;
  /** Oyuncuya göre öne uzaklık; eksi ise arkasında. */
  const ahead = (p) => (p.x - me.x) * Math.sin(me.yaw) - (p.z - me.z) * Math.cos(me.yaw);
  const inAim = (p) => {
    const f = ahead(p);
    return f > 0 && f < 25 && Math.abs((p.x - me.x) * Math.cos(me.yaw) + (p.z - me.z) * Math.sin(me.yaw)) < 1.3;
  };

  function roomy(x, z) { // orada katıya değmeden durulur mu
    spotAt.x = x; spotAt.z = z; space.push(spotAt, RADIUS, groundY(x, z));
    return Math.hypot(spotAt.x - x, spotAt.z - z) < 0.2;
  }
  const tight = (x, z) => (!roomy(x + 0.8, z) && !roomy(x - 0.8, z)) || (!roomy(x, z + 0.8) && !roomy(x, z - 0.8)); // kapı, dar geçit

  /** force: kurtarıcı sınır doluyken de gelir. */
  function spawn(side, x, z, force = false) {
    if (list.length >= ACTIVE && !force) return null;
    const s = createSoldier({ side, seed: seed++, groundY });
    const e = {
      side, s, x, y: 0, z, dead: false, target: null, hp: side === 'ally' ? ALLY.hp : 1, limbs: {},
      phase: 'hide', timer: 0.2 + rnd() * 0.5, shots: 0, bursts: 0, mag: 30, err: 0, angle: 0, seen: 0, sup: 0, wait: 0, cry: 0, tossed: false,
      hold: hold(), path: [], leg: 0, ask: false, stuck: 0, tries: 0, speed: 0, way: rnd() < 0.5 ? -1 : 1, low: false, blind: false, hunt: false,
      foe: null, see: 0, lx: 0, lz: 0, last: Infinity, direct: Infinity, look: rnd() * 0.2, scan: 0, alert: 0, debt: 0, age: 0,
    };
    space.push(e, RADIUS, groundY(x, z));
    e.y = groundY(e.x, e.z);
    e.target = { e, hitTest: s.hitTest };
    s.onBleed = (pos) => fx.drip(pos);
    s.group.position.set(e.x, e.y, e.z);
    settle(e); s.setState('walk');
    know(e); s.setFacing(Math.atan2(e.z - known.z, known.x - e.x), true);
    scene.add(s.group);
    list.push(e);
    return e;
  }

  // ---- Duyular ----
  /** Bir tarafın silah sesi: ötekiler oraya yönelir. */
  function hear(x, z, side = 'ally') {
    const r = rumor[side === 'ally' ? 'enemy' : 'ally'];
    r.x = x; r.z = z; r.age = 0;
  }

  const peeking = (e) => e.phase !== 'move' && e.phase !== 'crawl' && e.phase !== 'aid';
  /** 0 görmez (duvar, uzak) · 1 hedef siperinin arkasında, siperi dövülür · 2 açıkta */
  function sees(e, f, x = peeking(e) ? e.hold.px : e.x, z = peeking(e) ? e.hold.pz : e.z, up = e.low ? 0.4 : 1.5) {
    const d = Math.hypot(f.x - x, f.z - z);
    if (d > (f === air ? HEARD : f.lit ? sight + BEAM : f.dark ? GLOOM : sight)) return 0;
    eye.set(x, groundY(x, z) + up, z); body.set(f.x, f.y + height(f), f.z);
    if (space.raycast(eye, body)) return 0;
    const c = covers.raycast(eye, body);
    if (!c) return 2;
    // Siperin arkasındakini ancak az önce gördüyse ya da ateşini duyduysa bilir
    const r = rumor[e.side];
    return (1 - c.t) * d < 3 && ((f === e.foe && e.direct < 15) || (r.age < 15 && gap(r, f) < 6)) ? 1 : 0;
  }
  function spotted(e, f, see) {
    if (f !== e.foe) { e.foe = f; e.seen = 0; e.direct = Infinity; }
    e.see = see;
    if (!see) return;
    if (f === air) { e.alert = 10; return; } // dronun yeri aranacak yer değildir
    e.lx = f.x; e.lz = f.z; e.last = 0; e.alert = 10;
    if (see === 2) e.direct = 0;
  }
  const foeAt = (e, i) => (i === 0 ? (e.side === 'enemy' ? me : null) : i > list.length ? (e.side === 'enemy' ? air : null) : list[i - 1].side !== e.side ? list[i - 1] : null);
  function sense(e) {
    e.look = 0.1 + rnd() * 0.1;
    if (!live(e.foe)) { e.foe = null; e.see = 0; }
    if (e.foe) spotted(e, e.foe, sees(e, e.foe));
    if (e.see || firing(e)) return;
    for (let k = 0; k <= list.length + 1; k++) { // her bakışta başka bir aday
      const f = foeAt(e, e.scan = (e.scan + 1) % (list.length + 2));
      if (!live(f) || f === e.foe) continue;
      const see = sees(e, f);
      if (see) spotted(e, f, see);
      return;
    }
  }
  /** Hedefin bilinen ya da beklenen yeri: gördüğü, duyduğu; yoksa telsizden kabaca oyuncu, dosta oyuncunun baktığı yer. */
  function know(e) {
    const r = rumor[e.side];
    known.sure = true;
    if (e.last < MEMORY) { known.x = e.lx; known.z = e.lz; }
    else if (r.age < RUMOR && gap(r, e) < 60) { known.x = r.x; known.z = r.z; }
    else {
      known.sure = false;
      const k = e.side === 'ally' ? 30 : 0;
      known.x = me.x + Math.sin(me.yaw) * k; known.z = me.z - Math.cos(me.yaw) * k;
    }
    return known;
  }

  // ---- Siper seçimi: known'a göre ----
  /** Siperin hedefe kapalı yanı cand'e yazılır; siper hedefe yan duruyorsa ya da yıkıksa false. */
  function shelter(s) {
    if (!s.cover || covers.integrity(s.cover) < 0.45) return false;
    const thin = s.material === 'trunk' || s.w < 0.8, dx = known.x - s.x, dz = known.z - s.z, d = Math.hypot(dx, dz);
    if (d < 1) return false;
    let nx = dx / d, nz = dz / d;
    if (!thin) {
      const sx = Math.sin(s.rot ?? 0), sz = Math.cos(s.rot ?? 0), face = nx * sx + nz * sz;
      if (Math.abs(face) < 0.6) return false;
      nx = sx * Math.sign(face); nz = sz * Math.sign(face);
    }
    const c = cand;
    c.cover = s.cover; c.open = false; c.tall = thin || s.h >= 1.5;
    c.cx = s.x; c.cz = s.z; c.nx = nx; c.nz = nz;
    c.x = c.px = s.x - nx * BACK; c.z = c.pz = s.z - nz * BACK;
    return !c.tall || corner(c, thin ? 0 : s.w / 2 - 0.3, thin ? 0.6 : s.w / 2 + 0.5);
  }
  /** Yüksek siperde durulan yer kenara kayar, oradan yana çıkılır. */
  function corner(c, wait, peek) {
    const way = rnd() < 0.5 ? -1 : 1, { x, z } = c;
    for (const w of [way, -way]) {
      const tx = -c.nz * w, tz = c.nx * w;
      if (!roomy(x + tx * peek, z + tz * peek)) continue;
      c.px = x + tx * peek; c.pz = z + tz * peek; c.x = x + tx * wait; c.z = z + tz * wait;
      return true;
    }
    return false;
  }
  /** Sabit duvar köşesi, enkaz: space.findCover ile. */
  function wall(e) {
    const a = rnd() * Math.PI * 2, r = 4 + rnd() * 10, o = e.side === 'ally' && gap(e, me) > ESCORT[1] ? me : e;
    const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
    if (!nav.free(x, z)) return false;
    let tut = space.findCover({ x, y: groundY(x, z), z }, Math.atan2(known.x - x, z - known.z), 3);
    if (!tut || tut.solid.cover) return false; // eriyen siper spots'tan seçilir, varilin arkasına saklanılmaz
    if (tut.tall && !tut.edge) tut = space.slide(tut, tut.max - tut.along < tut.along - tut.min ? 99 : -99);
    const dx = known.x - tut.x, dz = known.z - tut.z;
    if (-(dx * tut.nx + dz * tut.nz) < 0.6 * Math.hypot(dx, dz)) return false;
    const c = cand;
    c.cover = null; c.open = false; c.tall = tut.tall;
    c.x = c.px = tut.x; c.z = c.pz = tut.z; c.nx = -tut.nx; c.nz = -tut.nz;
    c.cx = tut.x + c.nx * 0.5; c.cz = tut.z + c.nz * 0.5;
    if (!tut.tall) return true;
    if (!tut.edge) return false;
    c.px += tut.tx * tut.edge * 0.75; c.pz += tut.tz * tut.edge * 0.75;
    return roomy(c.px, c.pz);
  }

  /** Küçük iyi, Infinity olmaz. Düşman yavaşça yaklaşır ve hedefin çevresine yayılır; dost oyuncunun yanında kalır. */
  function rate(e, c, now) {
    const hop = gap(c, e), d = gap(c, known);
    if (hop < 1.5) return Infinity;
    for (const o of list) if (o !== e && standing(o) && gap(o.hold, c) < 2) return Infinity;
    let cost = hop * 0.3 + rnd() * 5;
    if (e.side === 'ally') {
      const m = gap(c, me), lead = me.state === 'walk' || me.state === 'run' ? 8 : 0; // yürüyen oyuncunun gideceği yer
      if (d < FIGHT[0] || m < ESCORT[0] - 2 || m > ESCORT[1] || inAim(c)) return Infinity;
      return cost + Math.abs(Math.hypot(c.x - me.x - Math.sin(me.yaw) * lead, c.z - me.z + Math.cos(me.yaw) * lead) - 11) * 0.5;
    }
    if (d < FIGHT[0] || (d > FIGHT[1] && d > now - 4) || (known.sure && hop > HOP && now < 40) || (!me.dead && gap(c, me) < 6)) return Infinity;
    cost += Math.abs(d - clamp(now - (e.see ? 7 : 12), 10, FIGHT[1])) * 0.5;
    for (const o of list) { // arkadaşıyla aynı yönden gelmez
      if (o === e || o.side !== e.side || !standing(o)) continue;
      const cos = ((c.x - known.x) * (o.hold.x - known.x) + (c.z - known.z) * (o.hold.z - known.z)) / (d * gap(o.hold, known) || 1);
      if (cos > 0.75) cost += (cos - 0.75) * 24;
    }
    return cost;
  }
  function offer(e, now) {
    cand.cost = rate(e, cand, now);
    let worst = TOP[0];
    for (const c of TOP) if (c.cost > worst.cost) worst = c;
    if (cand.cost < worst.cost) Object.assign(worst, cand);
  }
  /** En ucuz dört yerden hedefi göreni alır; göreni yoksa en ucuzunu. */
  function pick(e) {
    const now = gap(e, known);
    for (const c of TOP) c.cost = Infinity;
    for (const s of spots) if (gap(s, e) < 50 && shelter(s)) offer(e, now);
    if (TOP.every((c) => c.cost === Infinity)) for (let i = 0; i < 14; i++) if (wall(e)) offer(e, now);
    let best = null;
    for (const c of TOP) {
      if (c.cost === Infinity) continue;
      if (!roomy(c.px, c.pz) || (e.side === 'ally' && tight(c.x, c.z))) continue;
      eye.set(c.px, groundY(c.px, c.pz) + 1.5, c.pz); body.set(known.x, groundY(known.x, known.z) + 1.2, known.z);
      if (space.raycast(eye, body)) c.cost += 12;
      if (!best || c.cost < best.cost) best = c;
    }
    if (best) Object.assign(e.hold, best);
    return !!best;
  }
  /** Siper yoksa ya da köşe bucak arıyorsa çıplak bir nokta. */
  function reach(e, x, z, spread) {
    for (let i = 0; i < 6; i++) {
      const gx = x + (rnd() - 0.5) * spread, gz = z + (rnd() - 0.5) * spread;
      if (!nav.free(gx, gz) || (e.side === 'ally' && (inAim({ x: gx, z: gz }) || tight(gx, gz)))) continue;
      stand(e, gx, gz);
      return true;
    }
    return false;
  }
  function stand(e, x, z) { const h = e.hold; h.x = h.px = x; h.z = h.pz = z; h.cover = null; h.open = true; h.tall = false; }
  /** Olduğu yerde kalır. */
  function settle(e) { stand(e, e.x, e.z); e.path.length = 0; e.ask = false; e.speed = 0; e.hunt = false; }

  // ---- Duruşlar ----
  function hide(e, extra = 0) {
    e.phase = 'hide'; e.blind = false; e.timer = range(RULES[e.side].hide) + extra;
    if (e.mag < 6) { e.mag = 30; e.s.reload(2.6); e.timer = Math.max(e.timer, 2.8); }
    e.low = ruined(e) || (e.hold.open && !!e.foe && gap(e, e.foe) > 14);
    e.s.setState(e.low ? 'prone' : 'crouch');
  }
  function go(e) {
    e.phase = 'move'; e.flee = false; e.path.length = 0; e.ask = true; e.stuck = e.tries = 0; e.speed = 0; e.low = e.blind = false;
    return true;
  }
  function engage(e, blind = false) {
    if (!e.foe || !e.see || (e.foe === me && onMe() >= cap())) return false;
    if (e.low && !sees(e, e.foe)) e.low = false; // yattığı yerden görmüyorsa doğrulur
    e.blind = blind; e.phase = 'ready';
    e.timer = RULES[e.side].ready * (blind ? 0.5 : gap(e, e.foe) < 12 ? 0.7 : 1);
    e.s.setState(blind ? 'blind' : e.low ? 'prone' : 'aim');
    return true;
  }

  // ---- Karar ----
  function mark(e) {
    choice.length = 0;
    let near = null, best = Infinity;
    const full = onMe() >= cap();
    for (let i = 0; i <= list.length + 1; i++) {
      const f = foeAt(e, i);
      if (!live(f) || (f === me && full)) continue;
      const see = sees(e, f);
      if (!see) continue;
      choice.push(f);
      const c = gap(e, f) + (see === 1 ? 12 : 0) - (f === air ? 10 : 0) + rnd() * 8;
      if (c < best) { best = c; near = f; }
    }
    if (!near) return;
    const f = choice[0] === me ? pickFoe(choice, onMe()) : near;
    spotted(e, f, sees(e, f));
  }

  function decide(e) {
    const enemy = e.side === 'enemy', ok = !e.hold.open && !e.hold.tall && !ruined(e);
    if (e.sup > 0.6) { // başını kaldıramaz; bazen silahı siperin üstünden uzatır
      if (!(enemy && ok && e.see && gap(e, e.foe) < 25 && rnd() < 0.3 && engage(e, true))) e.timer = 0.4;
      return;
    }
    mark(e); know(e);
    if (e.foe === air && e.see && engage(e)) return;
    const d = gap(e, known), mine = gap(e, me);
    if (enemy && nade <= 0 && e.see && e.foe !== air && e.last < 4 && gap(e, e.foe) < NADE && gap(e, e.foe) > 5) {
      nade = range([10, 16]); e.phase = 'throw'; e.timer = 0; e.tossed = false; e.low = false;
      e.s.setState('crouch'); e.s.setFacing(Math.atan2(e.z - e.lz, e.lx - e.x)); e.s.throwGrenade(1.1);
      return;
    }
    const flanked = !e.hold.open && (known.x - e.x) * e.hold.nx + (known.z - e.z) * e.hold.nz < 0.3 * d;
    const apart = !enemy && (mine > ESCORT[1] || mine < 3 || (me.state === 'aim' && inAim(e)));
    const stale = apart || (enemy && d > 34) || flanked || ruined(e) || (e.hold.open && (!e.see || d > 14));
    const helped = list.some((o) => o !== e && o.side === e.side && firing(o)) || (e.foe === me && me.suppress > 0.45);
    const push = enemy && (e.see ? helped || e.wait < -4 : e.last > 2);
    if ((e.wait <= 0 || (!enemy && mine > ESCORT[1])) && (stale || push)) {
      if (pick(e)) return go(e);
      // Köşe bucak arama: en çok ikisi, ötekiler siperden kollar
      if (enemy && !e.see && list.reduce((n, o) => n + (o.hunt && standing(o)), 0) < 2 && reach(e, known.x, known.z, known.sure ? 5 : 14)) { e.hunt = true; return go(e); }
      if (apart && reach(e, me.x - Math.sin(me.yaw) * 6, me.z + Math.cos(me.yaw) * 6, 16)) return go(e);
      e.wait = 2;
    }
    if (!engage(e)) e.timer = 0.35 + rnd() * 0.2;
  }

  // ---- Ateş ----
  function aim(e) {
    if (!e.foe) { know(e); at.set(known.x, groundY(known.x, known.z) + 1, known.z); } else at.set(e.see ? e.foe.x : e.lx, e.foe.y + height(e.foe), e.see ? e.foe.z : e.lz);
    e.s.aimAt(at);
    if (e.phase === 'hide' || e.phase === 'throw') e.s.setFacing(Math.atan2(e.z - at.z, at.x - e.x));
    return at;
  }
  /** Namlunun ve gözün önü duvarsa mermi çıkmaz: baskı ateşi yalnız erir siperi döver. */
  function walled(e) {
    eye.set(e.x, e.y + (e.low ? 0.4 : e.blind ? 1.1 : 1.4), e.z);
    return space.raycast(eye, at) || space.raycast(e.s.muzzle(from), at);
  }
  function shoot(e) {
    const { foe } = e, d = gap(e, foe) || 1;
    let side, up;
    if (e.side === 'ally') {
      const r = ALLY.spread * Math.max(CLUMSY, d) * Math.sqrt(rnd()), k = rnd() * Math.PI * 2;
      side = Math.cos(k) * r; up = Math.sin(k) * r * 0.7;
    } else if (foe === air) { // hızlı ve küçük: çoğu mermi boşa gider
      const r = rnd() * (0.9 + 0.08 * air.speed), k = rnd() * Math.PI * 2;
      side = Math.cos(k) * r; up = Math.sin(k) * r;
    } else if (e.see === 1) { side = (rnd() - 0.5) * 1.3; up = (rnd() - 0.45) * 0.8; } else {
      const fresh = e.seen <= 0;
      e.err = aimError(e.err, { fresh, distance: d, miss: TEMPER.miss, suppressed: e.sup });
      if (fresh) {
        e.angle = rnd() < 0.7 ? rnd() * Math.PI : -rnd() * Math.PI; // çoğu üstten geçer
        if (foe === me && ahead(e) < 0) { e.err = Math.max(1.2, e.err); e.angle = Math.abs(e.angle); } // arkadan ilk seri ıskalar: dönecek vakti olsun
      }
      const r = stance(foe) === 'run' ? Math.max(0.6, e.err) : e.err;
      side = Math.cos(e.angle) * r + (rnd() - 0.5) * 0.14; up = Math.sin(e.angle) * r + (rnd() - 0.5) * 0.14;
      e.seen = 1.3;
    }
    if (e.blind) { side += (rnd() - 0.5) * 3; up += rnd() * 1.2; }
    to.copy(aim(e));
    if (walled(e)) { e.see = 0; e.last = Math.max(e.last, 3); if (!e.hold.open) stand(e, e.x, e.z); return hide(e, -0.8); }
    to.x -= (foe.z - e.z) / d * side; to.z += (foe.x - e.x) / d * side; to.y += up;
    e.shots--; e.mag--;
    discharge(e);
    hear(e.x, e.z, e.side);
    if (!onShot(e, from, to) || e.side === 'ally') return;
    if (!e.dead && firing(e)) hide(e, 1.6); // vurduğunu gören ateşi keser
    if (foe !== me) return;
    for (const o of list) { // vurulan oyuncuya kısa nefes: sipere atılsın
      if (o.foe !== me || o === e) continue;
      if (firing(o)) hide(o, 1); else if (o.phase === 'hide') o.timer = Math.max(o.timer, 1.4 + rnd());
    }
  }
  /** from ve to merminin yoluna çekilir; ışın kendi siperinin önünden başlar. */
  function discharge(e) {
    const { s, hold: h } = e;
    s.muzzle(from); dir.subVectors(to, from).normalize();
    fx.muzzle(from, dir); render.flash(from, 0xffa050, 34, 0.07);
    s.kick(); s.ejector(out); fx.casing(out, at.set(-dir.z, 0.4, dir.x));
    if (h.cover) {
      const k = dir.x * h.nx + dir.z * h.nz, t = ((h.cx - from.x) * h.nx + (h.cz - from.z) * h.nz + 0.45) / k;
      if (k > 0.3 && t > 0) from.addScaledVector(dir, Math.min(1.8, t));
    }
    to.copy(from).addScaledVector(dir, RANGE);
    sound.shot('enemy', e.x, e.z);
  }

  // ---- Vurulma ----
  function kill(e, impulse) {
    const i = list.indexOf(e);
    if (i < 0) return;
    list.splice(i, 1); dead.push(e);
    e.dead = true; e.age = 0; e.phase = 'dead'; e.s.die(impulse);
  }
  function crawl(e) {
    settle(e); e.phase = 'crawl'; e.timer = range([7, 13]); e.cry = 0.4; e.s.setState('crawl');
  }

  // ---- Yerdeki oyuncuya yardım ----
  /** Oyuncu yere düştü: en yakın dost yanına koşar, sarar. Vurulursa sıradaki gelir; süre dolarsa biri yanında belirir. */
  function rescue(left) { aid = { left, bind: 0 }; }
  function assign(e) { medic = e; settle(e); e.phase = 'aid'; e.ask = true; e.stuck = e.tries = 0; e.low = e.blind = false; e.hold.x = e.hold.px = me.x; e.hold.z = e.hold.pz = me.z; }
  /** Oyuncunun yanında durulabilen boş bir yer. */
  function beside() {
    for (let i = 0; i < 12; i++) { const x = me.x + Math.sin(i * 0.53) * AID, z = me.z + Math.cos(i * 0.53) * AID; if (roomy(x, z)) return { x, z }; }
    return { x: me.x, z: me.z };
  }
  function updateAid(dt) {
    if (!aid) return;
    if (medic && !standing(medic)) { medic = null; aid.bind = 0; }
    if ((aid.left -= dt) <= 0 && !(medic && medic.phase === 'aid' && aid.bind)) { // yol yok ya da gelen vuruldu
      const spot = beside(), e = medic ?? list.find((o) => o.side === 'ally' && standing(o)) ?? spawn('ally', spot.x, spot.z, true);
      if (e !== medic) assign(e);
      e.x = spot.x; e.z = spot.z; e.safe = true; e.ask = false; e.path.length = 0;
    }
    if (medic) return;
    let best = null, near = 60;
    for (const e of list) if (e.side === 'ally' && standing(e) && !(e.barred > 0)) { const d = gap(e, me); if (d < near) { near = d; best = e; } }
    if (best) assign(best);
  }
  /** Kurtarıcının işi: koş, diz çök, sar. Yolda vurulabilir, sarmaya başlayınca vurulmaz. */
  function treat(e, dt) {
    if (!aid) { settle(e); return hide(e); }
    if (gap(e, me) > AID + 0.3) {
      if (e.ask) return;
      if (e.s.state !== 'run') e.s.setState('run');
      const p = e.leg < e.path.length ? e.path[e.leg] : me;
      e.s.setFacing(Math.atan2(e.z - p.z, p.x - e.x));
      if (step(e, dt, p.x, p.z, ALLY.run) && e.leg < e.path.length) e.leg++;
      if (e.stuck > 0.7) { e.stuck = 0; e.ask = true; if (++e.tries > 2) { e.barred = 6; medic = null; settle(e); hide(e); } } // başka dost denesin
      return;
    }
    if (!aid.bind) { e.safe = true; e.s.setState('crouch'); e.s.tourniquet?.(DOWN.bind); }
    e.s.setFacing(Math.atan2(e.z - me.z, me.x - e.x));
    if ((aid.bind += dt) < DOWN.bind) return;
    aid = medic = null; e.safe = false; e.alert = 10; settle(e); hide(e, 0.5);
  }

  function hit(e, part, impulse, damage) {
    if (e.dead || e.safe) return 'hit';
    const down = e.phase === 'crawl', w = wound(e, part, damage);
    if (w.sever) e.s.sever(part, impulse);
    if (w.sever || (e.side === 'ally' && w.state !== 'alive')) sound.scream(e.x, e.z);
    if (w.state === 'dead') { kill(e, impulse); sound.bodyfall(e.x, e.z); return 'kill'; }
    if (down) return 'hit';
    if (w.state !== 'alive') { crawl(e); return 'kill'; }
    e.s.flinch(impulse); e.alert = 10; e.sup = Math.max(e.sup, 0.5);
    if (e.phase !== 'move' && e.phase !== 'aid') hide(e, 0.6);
    return 'hit';
  }
  function suppress(e, amount) {
    e.sup = Math.min(1.3, e.sup + amount); e.alert = 10;
    if (e.sup > 0.8 && firing(e) && !e.blind) hide(e, 0.5);
  }
  /** Dönüş: düşen düşman. Duvarın ardına basınç geçmez. */
  function blast(pos, size) {
    let n = 0;
    turn.length = 0; turn.push(...list, ...dead);
    for (const e of turn) {
      const dx = e.x - pos.x, dz = e.z - pos.z, d = Math.hypot(dx, dz, Math.max(0.4, pos.y - e.y - 1)) / size;
      if (d > 2.6 || e.safe) continue;
      eye.set(pos.x, pos.y + 0.5, pos.z); body.set(e.x, e.y + 0.7, e.z);
      if (space.raycast(eye, body)) { e.sup = 1.3; continue; }
      const k = 5 / Math.max(0.6, d) / Math.max(0.4, Math.hypot(dx, dz)), push = new THREE.Vector3(dx * k, 4 / Math.max(0.7, d), dz * k);
      if (d < 1.1) for (const limb of ['legL', 'legR', 'armL', 'armR']) if (rnd() < 0.45) e.s.sever(limb, push);
      if (e.dead) { e.s.die(push); e.age = 0; continue; }
      const up = standing(e);
      if (d < 1.6) { kill(e, push); sound.bodyfall(e.x, e.z); } else if (d < 2.1 && up) crawl(e); else { e.sup = 1.3; continue; }
      if (up && e.side === 'enemy') n++;
    }
    return n;
  }

  // ---- Hareket ----
  function step(e, dt, gx, gz, speed) {
    const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    e.speed += (speed - e.speed) * Math.min(1, dt * 6);
    const k = Math.min(1, e.speed * dt / d), { x, z } = e;
    space.move(e, dx * k, dz * k, RADIUS, e.y);
    e.stuck = Math.hypot(e.x - x, e.z - z) < d * k * 0.3 ? e.stuck + dt : 0;
    return d < 0.25 || k >= 1;
  }
  /** Siperden çıkma ve dönme: kısa, yumuşak kayma. */
  function lean(e, dt, x, z) {
    const k = 1 - Math.exp(-7 * dt), dx = (x - e.x) * k, dz = (z - e.z) * k;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) space.move(e, dx, dz, RADIUS, e.y);
  }
  /** Birbirinin ve oyuncunun içinden geçilmez. */
  function part(e, dt) {
    for (let i = me.dead ? 0 : -1; i < list.length; i++) {
      const o = i < 0 ? me : list[i], dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), room = o === me ? 1 : 0.7;
      if (o !== e && d < room && d > 1e-3) space.move(e, dx / d * dt * 1.6, dz / d * dt * 1.6, RADIUS, e.y);
    }
  }
  function advance(e, dt) {
    if (e.ask) return;
    if (e.side === 'ally' && gap(e.hold, me) > ESCORT[1] + 4) { settle(e); e.phase = 'hide'; e.timer = 0; return; } // oyuncu uzaklaştı, gidilen yer eskidi
    if (e.see === 2 && e.foe === air && !e.flee) { settle(e); if (engage(e)) return; }
    if (e.see === 2 && e.foe !== air) { // yolda karşılaştı
      const d = gap(e, e.foe), rest = gap(e, e.hold);
      if ((e.hold.open && (e.side === 'enemy' || gap(e, me) < ESCORT[1])) || (d < 10 && rest > 4)) {
        settle(e);
        if (d < 16 && engage(e)) return;
        e.phase = 'hide'; e.timer = 0; e.wait = 0;
        return decide(e);
      }
    }
    const last = e.leg >= e.path.length, p = last ? e.hold : e.path[e.leg];
    const calm = e.alert <= 0 && (e.side === 'enemy' ? gap(e, me) < 30 : gap(e, me) < 14 && me.state !== 'run');
    const state = calm ? 'walk' : 'run';
    if (e.s.state !== state) e.s.setState(state);
    e.s.setFacing(Math.atan2(e.z - p.z, p.x - e.x));
    const there = step(e, dt, p.x, p.z, calm ? WALK[e.side] : RULES[e.side].run);
    part(e, dt);
    if (e.stuck > 0.7) {
      if (last && gap(e, e.hold) < 0.8) return arrive(e);
      e.stuck = 0;
      if (++e.tries > 2) { settle(e); return arrive(e); }
      e.ask = true;
    } else if (there) { if (last) arrive(e); else e.leg++; }
  }
  function arrive(e) {
    e.speed = 0; e.hunt = false;
    if (e.see === 0 && gap(e, know(e)) < 5) { e.last = Infinity; if (rumor[e.side].age < RUMOR && gap(e, rumor[e.side]) < 5) rumor[e.side].age = Infinity; } // burada kimse yok
    hide(e, -0.9); e.wait = e.hold.open ? 0.5 : TEMPER.advance * (0.7 + rnd() * 0.6);
  }

  /** Üstüne gelen dron: kimi kaçar, kimi donup bakar, kalanı ateş eder. Uçuş başına bir kez. */
  function startle(e) {
    const d = gap(e, air);
    if (e.fear === air || d > DREAD || e.phase === 'crawl' || e.phase === 'throw' || !sees(e, air)) return;
    e.fear = air; e.alert = 10;
    const r = rnd();
    if (r < 0.45 && reach(e, e.x + (e.x - air.x) / d * 9, e.z + (e.z - air.z) / d * 9, 5)) { go(e); e.flee = true; }
    else if (r < 0.7) { settle(e); hide(e); e.low = false; e.timer = 1.8; spotted(e, air, 2); e.s.setState('walk'); }
  }

  function think(e, dt) {
    if (air && e.side === 'enemy') startle(e);
    e.timer -= dt; e.seen -= dt; e.wait -= dt; e.alert -= dt; e.last += dt; e.direct += dt; e.look -= dt;
    e.sup = Math.max(0, e.sup - dt * 0.35); if (e.barred > 0) e.barred -= dt;
    if (e.phase !== 'crawl' && e.look <= 0) sense(e);
    if (firing(e)) lean(e, dt, e.hold.px, e.hold.pz);
    else if (e.phase === 'hide') { lean(e, dt, e.hold.x, e.hold.z); if (e.side === 'ally' && gap(e, me) < 1) { part(e, dt); stand(e, e.x, e.z); } }
    switch (e.phase) {
      case 'move': advance(e, dt); break;
      case 'aid': treat(e, dt); break;
      case 'hide': aim(e); if (e.timer <= 0) decide(e); break;
      case 'ready': case 'gap':
        aim(e);
        if (!live(e.foe) || !e.see) { hide(e, -0.8); break; }
        if (e.timer > 0) break;
        if (e.phase === 'ready') e.bursts = !e.blind && rnd() < 0.55 ? 2 : 1;
        e.phase = 'burst'; e.shots = Math.round(range(e.side === 'enemy' && e.see === 1 ? ENEMY.press : RULES[e.side].burst));
        break;
      case 'burst':
        aim(e);
        if (!live(e.foe) || !e.see) { hide(e, -0.5); break; }
        if (e.timer > 0) break;
        e.timer = RULES[e.side].rate;
        shoot(e);
        if (e.phase !== 'burst' || (e.shots > 0 && e.mag > 0)) break;
        if (--e.bursts > 0 && e.mag > 5) { e.phase = 'gap'; e.timer = range([0.4, 0.7]); } else hide(e);
        break;
      case 'throw':
        aim(e);
        if (!e.tossed && e.timer < -0.6) { e.tossed = true; toss(from.set(e.x, e.y + 1.75, e.z), e.lx + (rnd() - 0.5) * 1.6, e.lz + (rnd() - 0.5) * 1.6); }
        if (e.timer < -1.1) hide(e);
        break;
      case 'crawl': { // geldiği yöne, ateşten uzağa
        if ((e.cry -= dt) <= 0) { sound.groan?.(e.x, e.z); e.cry = range([4, 7]); }
        if (e.timer <= 0) { kill(e, null); break; }
        know(e);
        const d = gap(e, known) || 1, gx = e.x + (e.x - known.x) / d, gz = e.z + (e.z - known.z) / d;
        e.s.setFacing(Math.atan2(e.z - gz, gx - e.x)); step(e, dt, gx, gz, 0.22);
        break;
      }
    }
  }

  /** Karede en çok bir yol: en çok bekleyen önce. */
  function route() {
    let e = null;
    for (const o of list) if (o.ask && (o.phase === 'move' || o.phase === 'aid') && (!e || o.timer < e.timer)) e = o;
    if (!e) return;
    e.ask = false; e.leg = 0; e.path.length = 0;
    if (nav.path(e, e.hold, e.path)) return;
    if (e === medic) { medic = null; e.barred = 6; } // başka dost denesin
    settle(e); hide(e, -0.6); e.wait = 1.5;
  }

  function update(dt, player) {
    me = player; air = me.air ?? null; frame++; nade -= dt;
    rumor.enemy.age += dt; rumor.ally.age += dt;
    if (calm > 0) calm -= dt; else if (onMe() && (press -= dt) <= 0) { calm = range(BREAK); press = range(PRESS); }
    updateAid(dt); route();
    turn.length = 0; turn.push(...list);
    for (let i = 0; i < turn.length; i++) {
      const e = turn[i];
      if (e.dead) continue;
      // Uzakta ve sırtımızda ya da siste olan dört karede bir düşünür
      e.debt += dt;
      const far = gap(e, me);
      if (far > 40 && !(air && gap(e, air) < 40) && (far > sight || ahead(e) < 0) && (frame + i) % 4) continue;
      const step = Math.min(e.debt, 0.15);
      e.debt = 0;
      think(e, step);
      if (e.dead) continue;
      e.y = groundY(e.x, e.z);
      e.s.group.position.set(e.x, e.y, e.z);
      e.s.update(Math.min(step, 1 / 30)); // yayları büyük adımda dağılır
    }
    for (const e of dead) { e.age += dt; if (e.age < 9) e.s.update(dt); }
    if (dead.length > KEEP && !air) { // görünürken yok olmaz
      const i = dead.findIndex((e) => gap(e, me) > sight || (ahead(e) < 0 && gap(e, me) > 8));
      if (i >= 0) dead.splice(i, 1)[0].s.dispose();
    }
  }

  function clear() {
    for (const e of [...list, ...dead]) e.s.dispose();
    list.length = dead.length = 0; nade = 6; medic = aid = null;
    rumor.enemy.age = rumor.ally.age = Infinity;
  }

  function retire(player) {
    for (const group of [list,dead]) for (let i=group.length-1;i>=0;i--) {
      const e=group[i];
      if (e === medic || gap(e,player)<106 || (player.air && gap(e,player.air)<58)) continue;
      e.dead=true; e.s.dispose(); group.splice(i,1);
    }
  }
  return { list, dead, spawn, update, rescue, hit, suppress, blast, kill, count, clear, hear, retire, setSight(metre) { sight = metre; }, get aiding() { return !!aid; }, get binding() { return !!aid?.bind; } };
}

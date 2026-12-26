// Sesler sounds/ klasöründeki örneklerden çalar (üretimi: tools/sounds.mjs). Açılmayan dosyanın yerini kısa bir sentez alır.
const SR = 44100;
const TAU = Math.PI * 2;
const SOUND_SPEED = 343;
const MAX_VOICES = 28;
const MAX_DRONES = 4;
export const LEAD = 1.6; // uçak geçişi: kaydın başından kükremenin vurduğu ana kadar (sn)

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// lead: en gür yere vuruş bu kadar sonra gelir (sn), öncesi yaklaşmadır
// n: varyant sayısı · at: vuruşun başladığı eşik (tepeye oran), öncesi kesilir · dur: en uzun süre (döngüde baştan bu kadarı) · loop: ek yerindeki geçiş, sn
// synth: yedek ses [süzgeç, Hz, sönüm sn, gövde Hz]; yoksa dosya açılmayınca o ses hiç çalmaz
const SOUNDS = {
  shot_player: { n: 5, at: 0.3, dur: 1.1, synth: ['bp', 1700, 0.035, 120] },
  shot_enemy: { n: 3, at: 0.3, dur: 1.6, synth: ['bp', 600, 0.07, 70] },
  shot_mg: { n: 2, at: 0.3, dur: 1.1, synth: ['bp', 900, 0.06, 90] },
  shot_aug: { n: 2, at: 0.3, dur: 1.1, synth: ['bp', 2100, 0.03, 140] },
  shot_sniper: { n: 2, at: 0.3, dur: 3, synth: ['bp', 1200, 0.12, 60] },
  bolt: { n: 1, at: 0.08, dur: 1.1, synth: ['bp', 2000, 0.03, 220] },
  swap: { n: 1, at: 0.06, dur: 0.9, synth: ['bp', 1200, 0.06, 160] },
  attach: { n: 1, at: 0.1, dur: 0.6, synth: ['bp', 2600, 0.015, 300] },
  goggles: { n: 1, at: 0.05, dur: 1.6, synth: ['bp', 1300, 0.15, 0] },
  feed: { n: 1, loop: 0.3 },
  shot_shotgun: { n: 1, at: 0.3, dur: 1.9, synth: ['lp', 1400, 0.12, 65] },
  shot_launcher: { n: 1, at: 0.2, dur: 2.4, synth: ['lp', 900, 0.4, 60] },
  jam: { n: 1, at: 0.1, dur: 0.7, synth: ['bp', 2200, 0.015, 240] },
  clear_jam: { n: 1, at: 0.08, dur: 1.1, synth: ['bp', 1900, 0.03, 200] },
  tourniquet: { n: 1, at: 0.05, dur: 2.2, synth: ['bp', 1500, 0.2, 0] },
  headshot: { n: 1, at: 0.15, dur: 0.6, synth: ['bp', 2600, 0.04, 520] },
  tree_fall: { n: 1, at: 0.08, dur: 3, synth: ['lp', 700, 0.4, 70] },
  thunder: { n: 2, at: 0.08, dur: 6, synth: ['lp', 160, 1.2, 35] },
  pickup: { n: 1, at: 0.08, dur: 0.9, synth: ['bp', 1700, 0.04, 200] },
  jet_pass: { n: 3, lead: LEAD, dur: 8 },
  fire: { n: 1, loop: 0.4 },
  explosion_near: { n: 3, at: 0.25, dur: 4, synth: ['lp', 420, 0.4, 45] },
  explosion_far: { n: 3, at: 0.1, dur: 3.4, synth: ['lp', 180, 0.5, 40] },
  impact_wood: { n: 3, at: 0.2, dur: 0.6, synth: ['bp', 900, 0.03, 320] },
  impact_sandbag: { n: 3, at: 0.2, dur: 0.6, synth: ['lp', 500, 0.03, 90] },
  impact_concrete: { n: 3, at: 0.2, dur: 0.6, synth: ['hp', 2200, 0.025, 200] },
  impact_mud: { n: 3, at: 0.2, dur: 0.6, synth: ['bp', 520, 0.035, 80] },
  impact_metal: { n: 2, at: 0.2, dur: 0.6, synth: ['bp', 2400, 0.05, 780] },
  impact_flesh: { n: 2, at: 0.2, dur: 0.5, synth: ['lp', 800, 0.03, 75] },
  flyby: { n: 2, at: 0.1, dur: 0.6, synth: ['hp', 3000, 0.03, 0] },
  casing: { n: 1, at: 0.1, dur: 0.8, synth: ['bp', 4200, 0.02, 0] },
  reload: { n: 1, at: 0.05, dur: 3, synth: ['bp', 1800, 0.03, 180] },
  empty: { n: 1, at: 0.1, dur: 0.3, synth: ['bp', 2600, 0.01, 0] },
  step: { n: 5, at: 0.08, dur: 0.6, synth: ['bp', 420, 0.05, 70] },
  collapse: { n: 1, at: 0.1, dur: 1.4, synth: ['lp', 700, 0.2, 90] },
  bodyfall: { n: 1, at: 0.1, dur: 0.9, synth: ['lp', 500, 0.08, 65] },
  flare: { n: 1, at: 0.05, dur: 4, synth: ['bp', 2600, 0.6, 0] },
  heartbeat: { n: 1, at: 0.1, dur: 0.75, synth: ['lp', 200, 0.03, 55] },
  whistle: { n: 2, at: 0.1, dur: 3 },
  scream: { n: 2, at: 0.05, dur: 1.4 },
  helmet: { n: 1, loop: 0.42 }, wire: { n: 1, loop: 0.6 },
  shouts: { n: 1 }, groan: { n: 1 }, gear: { n: 2, at: 0.03 },
  radio: { n: 1, at: 0.05, dur: 3.2 },
  music_death: { n: 1, loop: 1.2, dur: 8.2, stereo: true }, // kaydın gerisi sessiz
  music_tension: { n: 1, loop: 1.5, stereo: true },
  music_menu: { n: 1, loop: 0.4, dur: 27.52, stereo: true }, // ritim 3 sn'lik: döngü tam 27 sn
  drone: { n: 2, loop: 0.15 },
  drone_body: { n: 1, loop: 0.3 },
  rain: { n: 1, loop: 0.4, stereo: true },
  wind: { n: 1, loop: 1, stereo: true },
  breath_calm: { n: 1, loop: 0.1 },
  breath_panic: { n: 1, loop: 0.1 },
};

// ---------- Sentez: yankı ve yedekler ----------
function norm(a, peak = 1) {
  let m = 1e-9;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]));
  for (let i = 0; i < a.length; i++) a[i] *= peak / m;
  return a;
}

// RBJ ikinci derece süzgeç, yerinde
function filt(a, type, f, q = 0.707) {
  const w = TAU * f / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q);
  const b1 = type === 'lp' ? 1 - c : type === 'hp' ? -(1 + c) : 0;
  const b0 = type === 'bp' ? al : Math.abs(b1) / 2;
  const b2 = type === 'bp' ? -al : b0;
  const n = 1 + al, a1 = -2 * c, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / n;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    a[i] = y;
  }
  return a;
}

const noise = dur => Float32Array.from({ length: Math.ceil(dur * SR) }, () => Math.random() * 2 - 1);
function burst(tau, type, f, q) {
  const a = filt(noise(tau * 7), type, f, q), k = Math.exp(-1 / (tau * SR));
  for (let i = 0, e = 1; i < a.length; i++, e *= k) a[i] *= e * Math.min(1, i / 22);
  return norm(a);
}

function synth(name) {
  const { synth: s } = SOUNDS[name];
  if (s) {
    const [type, f, tau, body] = s, a = burst(tau, type, f);
    if (body) for (let i = 0; i < a.length; i++) a[i] += 0.8 * Math.sin(TAU * body * i / SR) * Math.exp(-i / (SR * tau * 1.3));
    return a;
  }
  // Dron ve ıslık oynanış bilgisidir, yedeksiz kalamaz
  if (name === 'drone') return Float32Array.from({ length: SR * 2 }, (_, i) => [1, 0.5, 0.4, 0.25, 0.15].reduce((v, g, k) => v + g * Math.sin(TAU * 490 * (k + 1) * i / SR), 0));
  if (name === 'whistle') return filt(noise(2.6), 'bp', 480, 0.5);
  if (name === 'rain' || name === 'wind') return filt(noise(4), 'bp', name === 'rain' ? 3000 : 300, 0.5);
  return null;
}

// Açık alan: tek tük geç yansıma ve kararan, seyrek kuyruk
function fieldEcho() {
  const a = new Float32Array(2.4 * SR);
  let y = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / SR;
    y += (rnd(-1, 1) - y) * (0.05 + 0.45 * Math.exp(-t / 0.25));
    a[i] = y * Math.min(1, t / 0.09) * Math.exp(-t / 0.42) * 0.5;
  }
  for (const at of [0.085, 0.17, 0.29, 0.46, 0.71]) {
    const slap = burst(0.012, 'lp', 2600 * Math.exp(-at * 1.8)), o = Math.floor(at * rnd(0.93, 1.07) * SR);
    for (let i = 0; i < slap.length; i++) a[o + i] += slap[i] * 0.9 * Math.exp(-at / 0.4);
  }
  return filt(filt(a, 'hp', 170), 'hp', 170); // bas yankılanırsa uzak sesler yakın kadar gür çıkıyor
}

const resample = (a, rate) => Float32Array.from({ length: Math.floor((a.length - 1) * rate / SR) }, (_, i) => {
  const p = i * SR / rate, k = Math.floor(p);
  return a[k] + (a[k + 1] - a[k]) * (p - k);
});

function toBuffer(channels, sampleRate = SR) {
  const b = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate });
  channels.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}

// Ölünün cebindeki telefon: kısa melodi ve titreşim, kumaşın altından
function phoneRing() {
  const notes = [1175, 1397, 1760, 1397], a = new Float32Array(1.5 * SR);
  for (let i = 0; i < a.length; i++) {
    const t = i / SR, u = t * 8 % 1, fade = Math.min(1, (1.5 - t) * 8);
    const w = TAU * notes[Math.floor(t * 8) % 4] * t;
    a[i] = fade * ((Math.sin(w) + 0.25 * Math.sin(3 * w)) * Math.min(1, u * 30) * Math.exp(-3 * u) + 0.35 * Math.tanh(4 * Math.sin(TAU * 158 * t)) * (0.7 + 0.3 * Math.sin(TAU * 23 * t)));
  }
  return norm(a, 0.8);
}

// ---------- Örnekleri hazırlama ----------
// Baştaki sessizliği ve uzun kuyruğu keser, seviyeyi eşitler, döngünün ek yerini kapatır
function prepare(channels, { at = 0, dur = Infinity, loop, stereo, lead: before }) {
  let ch = channels;
  if (!stereo && ch.length > 1) ch = [ch[0].map((v, i) => (v + ch[1][i]) / 2)];
  const lead = ch[0];
  if (loop) {
    // MP3 dolgusu bazı tarayıcılarda uçlarda kalır; iki uçtan pay bırakıp kalanı kendi üstüne geçiririz
    const cut = Math.floor(SR * 0.06), x = Math.floor(SR * loop), n = Math.min(lead.length, Math.floor(dur * SR)) - 2 * cut - x;
    ch = ch.map(c => {
      const out = c.slice(cut, cut + n);
      for (let i = 0; i < x; i++) out[i] = out[i] * Math.sin(i / x * Math.PI / 2) + c[cut + n + i] * Math.cos(i / x * Math.PI / 2);
      return out;
    });
  } else {
    let peak = 0, first = 0, last = lead.length - 1;
    for (const v of lead) peak = Math.max(peak, Math.abs(v));
    while (first < last && Math.abs(lead[first]) < peak * at) first++;
    while (last > first && Math.abs(lead[last]) < peak * 0.004) last--;
    if (before) { // vuruş: 50 ms'lik gürlüğün en gürün yarısına ilk çıktığı yer
      const w = Math.floor(SR * 0.05), rms = [];
      for (let o = 0; o + w <= lead.length; o += w) { let s = 0; for (let i = o; i < o + w; i++) s += lead[i] ** 2; rms.push(Math.sqrt(s / w)); }
      const top = Math.max(...rms);
      first = Math.max(0, rms.findIndex((v) => v > top * 0.5) * w - Math.floor(before * SR));
    }
    first = Math.max(0, first - 44);
    last = Math.min(last, first + Math.floor(dur * SR));
    ch = ch.map(c => {
      const out = c.slice(first, last + 1), fade = Math.min(out.length, Math.floor(SR * 0.05));
      for (let i = 0; i < 44 && i < out.length; i++) out[i] *= i / 44;
      for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
      return out;
    });
  }
  // Tek atışta en gür 50 ms, döngüde bütünü ölçü alınır
  const c = ch[0], win = loop ? c.length : Math.min(c.length, Math.floor(SR * 0.05));
  let peak = 1e-6, loud = 1e-6;
  for (let o = 0; o + win <= c.length; o += Math.ceil(win / 2)) {
    let s = 0;
    for (let i = o; i < o + win; i++) { s += c[i] * c[i]; peak = Math.max(peak, Math.abs(c[i])); }
    loud = Math.max(loud, Math.sqrt(s / win));
  }
  const g = Math.min((loop ? 0.12 : 0.25) / loud, 1.8 / peak); // tepeyi sınırlayıcı toplar
  for (const a of ch) for (let i = 0; i < a.length; i++) a[i] *= g;
  return toBuffer(ch);
}

async function loadBank() {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const decoder = new Offline(1, 1, SR); // dokunuş beklemeden çözer
  const bank = {};
  const missing = [];
  await Promise.all(Object.entries(SOUNDS).map(async ([name, def]) => {
    const files = Array.from({ length: def.n }, (_, i) => (def.n > 1 ? `${name}_${i + 1}` : name));
    const list = await Promise.all(files.map(async file => {
      try {
        const r = await fetch(new URL(`../sounds/${file}.mp3`, import.meta.url));
        if (!r.ok) throw new Error(r.status);
        const b = await decoder.decodeAudioData(await r.arrayBuffer());
        return prepare(Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), def);
      } catch {
        missing.push(file);
        return null;
      }
    }));
    let ok = list.filter(Boolean);
    if (!ok.length) {
      const a = synth(name);
      if (a) ok = [prepare([a], { ...def, at: 0, stereo: false })];
    }
    bank[name] = { list: ok, last: -1 };
  }));
  bank.engine = { list: [prepare([filt(noise(3), 'lp', 900, 0.5)], { loop: 0.5 })], last: -1 }; // kayıt yok: süzülmüş gürültü
  bank.jet = { list: [prepare([filt(noise(3), 'lp', 1500, 0.4)], { loop: 0.5 })], last: -1 }; // kayıt yok: süzülmüş gürültü
  bank.phone = { list: [toBuffer([phoneRing()])], last: -1 };
  if (missing.length) console.warn('Açılamayan sesler:', missing.join(', '));
  return bank;
}
let shared = null; // oyun ve ölçüm aynı örnekleri paylaşır

// Motor devrinin düzensiz gezinmesi: çalma hızına eklenen küçük sapma, dikişsiz 4 sn
const WANDER_RATE = 8000;
function wanderLoop() {
  const p = [1, 3, 5, 8, 11, 29, 43, 57].map(k => [k, rnd(TAU), k < 20 ? 0.004 : 0.0016]);
  return Float32Array.from({ length: 4 * WANDER_RATE }, (_, n) => p.reduce((s, [k, ph, g]) => s + g * Math.sin(TAU * k * n / (4 * WANDER_RATE) + ph), 0));
}

const RAIN = { dry: 0, fog: 0, rain: 0.085, storm: 0.19, gale: 0.09, winter: 0 }; // ses düzeyi
const NO_DRONE = { set() {}, stop() {} };

// ctx ve ambient yalnızca dev/audio.html'deki ölçüm içindir; oyun parametresiz çağırır.
export function createAudio({ ctx = null, ambient = true, regions = false } = {}) {
  const offline = !!ctx;
  let bank = null, paused = false;
  let out, world, yard, muffle, echo, wanderBuf, loops = null, motor = null;
  const voices = new Set(), drones = new Set();
  let hurt = 0, deaf = 0, lastMuffle = -1, breathLevel = 0, lastBreath = -1, heartT = 0, ringVoice = null, track = null;
  let weather = 'rain', fireLevel = 0, piloted = false, windT = 0, quiet = 0, voicesT = rnd(14, 34), groanT = 0;
  let indoor = false, shelter = 0, dripT = 0, deafFor = 0; // çatı altı; sağırlığın azalmadan sürdüğü süre
  let street = 0, creakT = rnd(9, 20); // street: sokak duvarlarının geri verdiği pay
  let localWind = 1, reflection = 1, lastMill = -1, lastWater = -1;

  const ready = (shared ??= loadBank()).then(b => { bank = b; startLoops(); });

  // Aynı kayıt art arda gelmez
  function pick(name) {
    const b = bank[name];
    if (!b.list.length) return null;
    let i = Math.floor(rnd(b.list.length));
    if (i === b.last) i = (i + 1) % b.list.length;
    b.last = i;
    return b.list[i];
  }

  // Kaynağın sesi bittiğinde bütün zincir bırakılır
  function release(v) {
    voices.delete(v);
    for (const n of v.nodes) n.disconnect();
    v.nodes.length = 0;
  }

  function kill(v, fade = 0.03) {
    voices.delete(v);
    const now = ctx.currentTime;
    if (v.t0 > now) {
      for (const s of v.sources) { s.onended = null; s.stop(); }
      return release(v);
    }
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, fade / 4);
    for (const s of v.sources) s.stop(now + fade);
  }

  // Bir sese yer açar: doluysa önemi en düşük, en eski sesi keser. Uzaklık kısılması, boğulma ve gecikme burada.
  function open({ x = 0, z = 0, gain = 1, ref = 20, lp = 20000, send = 0.1, prio = 1, delay = 0, pan, bus = Math.hypot(x, z) > 6 ? yard : world }) {
    const d = Math.hypot(x, z), g = gain / (1 + d / ref);
    if (g < 0.002) return null;
    if (!offline && ctx.currentTime > 0 && ctx.state !== 'running') return null;
    if (voices.size >= MAX_VOICES) {
      let victim = null;
      for (const v of voices) if (v.prio <= prio && (!victim || v.prio < victim.prio)) victim = v;
      if (!victim) return null;
      kill(victim);
    }
    const filter = ctx.createBiquadFilter(), amp = ctx.createGain(), panner = ctx.createStereoPanner();
    filter.frequency.value = Math.min(lp, 250 + 19000 * Math.exp(-d / 45), ctx.sampleRate / 2);
    filter.Q.value = -3;
    amp.gain.value = g;
    panner.pan.value = pan ?? 0.85 * x / (d + 8);
    filter.connect(amp).connect(panner).connect(bus);
    const v = { input: filter, pan: panner.pan, gain: amp, g, prio, t0: ctx.currentTime + delay + d / SOUND_SPEED, sources: [], nodes: [filter, amp, panner] };
    if (send) {
      const s = ctx.createGain();
      s.gain.value = send * (1 + d / 80) * reflection;
      amp.connect(s).connect(echo);
      v.nodes.push(s);
    }
    voices.add(v);
    return v;
  }

  function addSource(v, src, offset) {
    v.sources.push(src);
    v.nodes.push(src);
    src.onended = () => { src.done = true; if (v.sources.every(s => s.done)) release(v); };
    if (offset === undefined) src.start(v.t0);
    else src.start(v.t0, offset);
  }

  function bufferSource(buffer, loop, rate = 1) {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = loop;
    s.playbackRate.value = rate;
    return s;
  }

  function play(name, opts) {
    const buffer = ctx && bank && pick(name);
    const v = buffer && open(opts);
    if (!v) return null;
    const s = bufferSource(buffer, false, opts.rate ?? 1);
    s.connect(v.input);
    addSource(v, s, opts.offset);
    return v;
  }

  function build() {
    // Zincir: dünya → boğulma → sınırlayıcı → yumuşak tavan → çıkış. Nefes, kalp, çınlama ve müzik boğulmaz.
    const limiter = ctx.createDynamicsCompressor(), trim = ctx.createGain(), ceiling = ctx.createWaveShaper();
    limiter.threshold.value = -9; limiter.knee.value = 6; limiter.ratio.value = 20;
    limiter.attack.value = 0.001; limiter.release.value = 0.16;
    trim.gain.value = 0.74; // tarayıcının sınırlayıcıya kendiliğinden eklediği kazancı geri alır
    ceiling.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const s = i / 1024 - 1, m = Math.abs(s);
      return Math.sign(s) * (m < 0.7 ? m : 0.7 + 0.25 * Math.tanh((m - 0.7) / 0.25));
    });
    out = ctx.createGain();
    out.connect(limiter).connect(trim).connect(ceiling).connect(ctx.destination);
    muffle = ctx.createBiquadFilter();
    muffle.frequency.value = ctx.sampleRate / 2;
    muffle.Q.value = -3;
    world = ctx.createGain();
    world.connect(muffle).connect(out);
    yard = ctx.createBiquadFilter(); // dışarısı: çatı altında duvarın ardından gelir
    yard.frequency.value = ctx.sampleRate / 2;
    yard.Q.value = -3;
    yard.connect(world);
    echo = ctx.createConvolver();
    // ConvolverNode yalnızca bağlamın örnekleme hızını kabul eder (telefonlarda çoğunlukla 48000)
    echo.buffer = toBuffer([0, 1].map(() => resample(fieldEcho(), ctx.sampleRate)), ctx.sampleRate);
    echo.connect(yard);
    wanderBuf = toBuffer([wanderLoop()], WANDER_RATE);
    startLoops();
  }

  // Örnekler ve bağlam hangisi sonra gelirse o başlatır
  function startLoops() {
    if (!ctx || !bank || loops) return;
    loops = {};
    const start = (name, gain, bus, id=name, rate=1) => {
      const buffer = pick(name);
      if (!buffer) return;
      const src = bufferSource(buffer, true, rate), amp = ctx.createGain();
      amp.gain.value = gain;
      src.connect(amp).connect(bus);
      src.start(0, rnd(buffer.duration));
      loops[id] = { src, gain: amp.gain };
    };
    if (ambient) { start('rain', RAIN[weather], yard); start('wind', 0.02, yard); start('fire', 0, yard); start('helmet', indoor ? 0 : RAIN[weather] * .68, world); start('wire', 0, yard); }
    if (ambient && regions) {
      start('wire',0,yard,'mill',.36);
      start('rain',0,yard,'bank',.54);
    }
    start('feed', 0, out);
    start('breath_calm', 0, out);
    start('breath_panic', 0, out);
  }

  function unlock() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx({ latencyHint: 'interactive' });
      build();
      // iOS arama ya da sekme değişiminden sonra bağlamı durdurur; telefonda izin parmak kalkınca gelir.
      const wake = () => { if (!paused && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {}); };
      for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, wake, { passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else wake(); });
    }
    if (!paused && !offline && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  if (offline) build();

  function update(dt) {
    if (!ctx || !loops) return;
    const now = ctx.currentTime;
    if ((deafFor -= dt) <= 0) deaf *= Math.exp(-dt / 1.8);
    const roof = indoor ? 1 : 0;
    if (shelter !== roof) {
      shelter = Math.abs(shelter - roof) < 0.01 ? roof : shelter + (roof - shelter) * Math.min(1, dt * 5);
      const top = ctx.sampleRate / 2;
      yard.frequency.setTargetAtTime(top * (620 / top) ** shelter, now, 0.05);
    }
    if (indoor && ambient && (dripT -= dt) <= 0) { drip(); dripT = rnd(1.2, 5); }
    const m = Math.max(hurt * 0.75, deaf, piloted ? 0.35 : 0);
    if (Math.abs(m - lastMuffle) > 0.004) {
      lastMuffle = m;
      const top = ctx.sampleRate / 2;
      muffle.frequency.setTargetAtTime(top * (420 / top) ** m, now, 0.05);
      world.gain.setTargetAtTime(1 - 0.35 * m, now, 0.05);
    }

    // Sakin nefesten paniğe geçiş
    if (Math.abs(breathLevel - lastBreath) > 0.01) {
      lastBreath = breathLevel;
      const panic = clamp((breathLevel - 0.35) / 0.4, 0, 1), level = breathLevel < 0.02 ? 0 : 0.02 + 0.17 * breathLevel;
      loops.breath_calm?.gain.setTargetAtTime(level * Math.cos(panic * Math.PI / 2), now, 0.4);
      loops.breath_panic?.gain.setTargetAtTime(level * Math.sin(panic * Math.PI / 2), now, 0.4);
      loops.breath_panic?.src.playbackRate.setTargetAtTime(0.85 + 0.2 * breathLevel, now, 0.4);
    }
    const fear = clamp(Math.max(hurt, (breathLevel - 0.55) * 1.2), 0, 1);
    if ((heartT -= dt) <= 0 && fear > 0.08) {
      play('heartbeat', { gain: 0.2 + 0.5 * fear, rate: 1 + 0.25 * fear, send: 0, prio: 2, bus: out });
      heartT = 60 / (68 + 62 * fear) * rnd(0.97, 1.03);
    }

    if (!ambient) return;
    if ((windT -= dt) <= 0) {
      const storm = weather === 'gale' || weather === 'storm';
      const gust = rnd() ** 2; // çoğu zaman dingin, ara sıra sert
      windT = rnd(2, 6);
      loops.wind?.gain.setTargetAtTime(((storm ? .13 : .022) + .15 * gust)*localWind, now, windT / 3);
      loops.wire?.gain.setTargetAtTime((storm ? .09 : .024) * (.2 + gust), now, windT / 3);
    }
    if (street > .1 && (creakT -= dt) <= 0) { creak(); creakT = rnd(14, 38); }
    quiet -= dt; groanT -= dt;
    if ((voicesT -= dt) <= 0 && quiet <= 0) {
      play('shouts', { x: rnd(-42,42), z: -58, gain: .31, lp: 1150, rate: rnd(.85,1.04), send: .32, prio: 0 });
      voicesT = rnd(27,65);
    }
  }

  const GUNS = { aug: [1.05, 0.14], sniper: [1.45, 0.3], mg: [1.15, 0.16], shotgun: [1.3, 0.22], launcher: [1.2, 0.2] }; // [kazanç, yankı]
  function shot(who, x = 0, z = 0, weapon = 'm416') {
    // Dar sokakta karşı cephe atışı kısa bir gecikmeyle, boğuk geri verir.
    if (street > .1 && !indoor && Math.hypot(x, z) < 45)
      play(who === 'player' && !GUNS[weapon] ? 'shot_player' : GUNS[weapon] ? `shot_${weapon}` : 'shot_enemy', { x: x + rnd(-14, 14), z: z + rnd(-14, 14), gain: .22 * street, lp: 1500, rate: rnd(.86, .94), ref: 28, delay: rnd(.15, .34), send: .3, prio: 0 });
    if (GUNS[weapon]) {
      const [gain, send] = GUNS[weapon];
      play(`shot_${weapon}`, { x, z, gain: gain * rnd(0.92, 1.06), rate: rnd(0.95, 1.05), ref: 28, send, prio: 3 });
    } else if (who === 'player') play('shot_player', { x, gain: 1.1 * rnd(0.9, 1.08), rate: rnd(0.96, 1.05), lp: rnd(13000, 20000), send: rnd(0.12, 0.2), prio: 3 });
    else play('shot_enemy', { x, z, lp: (quiet>0 ? .58 : 1) * (950 + 15500 * Math.exp(-Math.hypot(x,z)/19)), gain: (quiet>0 ? .45 : 1) * rnd(0.85, 1.1), rate: rnd(0.93, 1.06), ref: 28, send: rnd(0.15, 0.25), prio: 2 });
  }

  const SAME = { log: 'wood', trunk: 'wood' };
  function impact(material, x = 0, z = 0) {
    play(`impact_${SAME[material] ?? material}`, { x, z, gain: 0.45 * rnd(0.75, 1.1), rate: rnd(0.88, 1.14), ref: 10, send: 0.05 });
  }

  /** Çatıdan sızan damla: suya değince perde yükselir, boş odada iki kez yankılanır. */
  function drip() {
    const x = rnd(-5, 5), z = rnd(-5, 5), f = rnd(700, 1250);
    for (const [delay, gain] of [[0, 0.11], [0.11, 0.04], [0.24, 0.016]]) {
      const v = open({ x, z, gain, delay, ref: 6, send: 0, prio: 0, bus: world });
      if (!v) return;
      const o = ctx.createOscillator(), g = v.gain.gain;
      o.frequency.setValueAtTime(f, v.t0);
      o.frequency.exponentialRampToValueAtTime(f * 1.9, v.t0 + 0.05);
      g.setValueAtTime(0, v.t0);
      g.linearRampToValueAtTime(v.g, v.t0 + 0.004);
      g.setTargetAtTime(0, v.t0 + 0.01, 0.024);
      o.connect(v.input);
      addSource(v, o);
      o.stop(v.t0 + 0.25);
    }
  }

  /** Uzakta rüzgârla dönen sac ya da kopuk kiriş: tutuk, iniltili sürtünme. */
  function creak() {
    const v = open({ x: rnd(-40, 40), z: rnd(-40, 40), gain: .16 * street, lp: 1500, send: .7, prio: 0 });
    if (!v) return;
    const length = rnd(1.1, 2.4), o = ctx.createOscillator(), band = ctx.createBiquadFilter(), g = v.gain.gain, base = rnd(150, 290);
    o.type = 'sawtooth'; band.type = 'bandpass'; band.frequency.value = base * 3.1; band.Q.value = 7;
    o.frequency.setValueCurveAtTime(Float32Array.from({ length: 24 }, (_, n) => base * (1 + .16 * Math.sin(n * .41) + rnd(-.035, .035))), v.t0, length);
    g.setValueCurveAtTime(Float32Array.from({ length: 40 }, (_, n) => v.g * Math.sin(Math.PI * n / 39) * rnd(.25, 1)), v.t0, length);
    o.connect(band).connect(v.input);
    v.nodes.push(band); addSource(v, o); o.stop(v.t0 + length);
  }

  function thunder() { play('thunder', { gain: rnd(0.35, 0.8), pan: rnd(-0.6, 0.6), rate: rnd(0.85, 1.05), delay: rnd(0.2, 1.5), send: 0.1, prio: 2 }); }

  function explosion(x = 0, size = 1, z = 0) {
    const s = clamp(size, 0.2, 4), d = Math.hypot(x, z), near = clamp((130 - d) / 80, 0, 1); // 50 m'den sonra uzak kayda geçer
    const opts = { x, z, rate: s ** -0.25 * rnd(0.92, 1.06), ref: 24 * s ** 0.5, send: 0.15, prio: 4 };
    if (near > 0) play('explosion_near', { ...opts, gain: 1.7 * s ** 0.5 * near ** 0.5 });
    if (near < 1) play('explosion_far', { ...opts, gain: 2.2 * s ** 0.5 * (1 - near) ** 0.5 });
  }

  function whistle(x = 0, duration = 2.5) {
    const buffer = ctx && bank && pick('whistle');
    if (!buffer) return;
    // Patlamadan hemen önce kesilir: kısa boşluk ıslıktan daha çok gerer
    const dur = Math.max(0.3, duration - 0.07), rate = clamp(buffer.duration / dur, 0.85, 1.3), need = dur * rate;
    const late = Math.max(0, dur - buffer.duration / rate); // kayıt kısa kalırsa geç başlar, hep patlamaya biter
    const v = open({ x, gain: 0.9, ref: 90, lp: 9000, send: 0.08, prio: 4, delay: late });
    if (!v) return;
    const t1 = v.t0 + dur - late, g = v.gain.gain, src = bufferSource(buffer, false, rate);
    g.setValueAtTime(v.g * 0.04, v.t0);
    g.exponentialRampToValueAtTime(v.g, t1 - 0.05);
    g.linearRampToValueAtTime(0, t1);
    // Düşerken perde daha da iner
    src.playbackRate.setValueAtTime(rate * 1.12, v.t0);
    src.playbackRate.linearRampToValueAtTime(rate * 0.88, t1);
    src.connect(v.input);
    addSource(v, src, Math.max(0, buffer.duration - need));
    src.stop(t1);
  }

  function drone() {
    if (!ctx || !bank) return NO_DRONE;
    if (drones.size >= MAX_DRONES) drones.values().next().value.stop();
    const now = ctx.currentTime, whine = bank.drone.list, body = pick('drone_body');
    const thin = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), delay = ctx.createDelay(1.5), amp = ctx.createGain(), panner = ctx.createStereoPanner(), send = ctx.createGain();
    const nodes = [thin, air, delay, amp, panner, send], sources = [];
    thin.type = 'highpass'; air.type = 'lowpass'; air.Q.value = -3;
    amp.gain.value = 0;
    send.gain.value = 0.06;
    const layer = (buffer, ratio, gain) => {
      const src = bufferSource(buffer, true), sway = bufferSource(wanderBuf, true, rnd(0.8, 1.3)), g = ctx.createGain();
      g.gain.value = gain;
      sway.connect(src.playbackRate);
      src.connect(g).connect(thin);
      src.start(now, rnd(buffer.duration));
      sway.start(now, rnd(4));
      nodes.push(src, sway, g);
      sources.push(src, sway);
      return { rate: src.playbackRate, gain: g.gain, ratio };
    };
    // Dört motor: iki kaydın birbirinden hafif kaymış dört hâli; gövde kaydı yalnızca yakında duyulur
    const motors = [1, 1.004, 1.034, 0.977].map((ratio, i) => layer(whine[i % whine.length], ratio, 0.5));
    const near = body && layer(body, 1, 0);
    thin.connect(air).connect(delay).connect(amp).connect(panner).connect(yard);
    panner.connect(send).connect(echo);
    let first = true, stopped = false, lastThrottle = 0;

    const handle = {
      set(x, dist, throttle) {
        if (stopped) return;
        const t = ctx.currentTime, thr = clamp(throttle, 0, 1), close = Math.exp(-dist / 10);
        const go = (param, v, tau) => { if (first) param.setValueAtTime(v, t); else param.setTargetAtTime(v, t, tau); };
        const spin = 0.62 + 0.85 * thr ** 0.85, tau = thr > lastThrottle ? 0.045 : 0.1;
        for (const m of motors) go(m.rate, spin * m.ratio, tau);
        if (near) { go(near.rate, 0.7 + 0.6 * thr, tau); go(near.gain, 1.5 * close, 0.08); }
        // Uzakta yalnızca ince vızıltı kalır, yaklaştıkça altı dolar
        go(thin.frequency, 70 + 560 * (1 - Math.exp(-dist / 28)), 0.08);
        go(air.frequency, 2000 + 16000 * Math.exp(-dist / 24), 0.08);
        // Doppler gerçek gecikmeden doğar; 1.6 kat abartılı
        go(delay.delayTime, clamp(1.6 * dist / SOUND_SPEED, 0, 1.45), 0.07);
        go(amp.gain, (0.6 + 0.4 * thr) * 1.5 / (1 + (dist / 7.5) ** 0.95), 0.05);
        go(panner.pan, clamp(0.9 * x / (dist + 1.5), -0.9, 0.9), 0.05);
        lastThrottle = thr;
        first = false;
      },
      // Motorlar boğularak susar
      stop() {
        if (stopped) return;
        stopped = true;
        drones.delete(handle);
        const t = ctx.currentTime;
        amp.gain.setTargetAtTime(0, t, 0.07);
        for (const m of motors) m.rate.setTargetAtTime(0.2, t, 0.16);
        sources[0].onended = () => { for (const n of nodes) n.disconnect(); };
        for (const s of sources) s.stop(t + 0.5);
      },
    };
    drones.add(handle);
    return handle;
  }

  // Metin varsa bütün anons, yoksa kaydın içinden kısa bir cızırtı
  function radio(text) {
    const v = play('radio', text ? { gain: 0.24, pan: -0.3, send: 0.02, prio: 3 } : { gain: 0.13, pan: -0.3, send: 0.02, prio: 0, offset: rnd(1.8) });
    if (!v || text) return;
    const t1 = v.t0 + rnd(0.4, 1.2);
    v.gain.gain.setTargetAtTime(0, t1, 0.01);
    v.sources[0].stop(t1 + 0.06);
  }

  function ring(amount) {
    if (!ctx || amount <= 0) return;
    const a = Math.min(1, amount);
    deaf = Math.max(deaf, a);
    if (ringVoice && voices.has(ringVoice)) kill(ringVoice, 0.1);
    const v = ringVoice = open({ gain: 0.05 * a, send: 0, prio: 4, pan: 0, bus: out });
    if (!v) return;
    const tau = 0.6 + 1.3 * a, base = rnd(5200, 6100);
    v.gain.gain.setValueAtTime(0, v.t0);
    v.gain.gain.linearRampToValueAtTime(v.g, v.t0 + 0.08);
    v.gain.gain.setTargetAtTime(0, v.t0 + 0.4, tau);
    for (const f of [base, base * 1.013]) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(v.input);
      addSource(v, o);
      o.stop(v.t0 + 0.4 + tau * 6);
    }
  }

  function music(name, fade = 1.6) {
    if (!ctx || !bank || (track?.name ?? null) === name) return;
    const now = ctx.currentTime;
    if (track) {
      const { src, amp } = track;
      amp.gain.cancelScheduledValues(now);
      amp.gain.setTargetAtTime(0, now, fade / 3);
      src.stop(now + fade * 1.7);
      track = null;
    }
    const buffer = name && pick(`music_${name}`);
    if (!buffer) return;
    const tension = name === 'tension', src = bufferSource(buffer, true), amp = ctx.createGain();
    amp.gain.value = 0;
    amp.gain.setTargetAtTime(tension ? 0.3 : 0.45, now, tension ? 1.2 : 0.5);
    src.connect(amp).connect(out);
    src.onended = () => { src.disconnect(); amp.disconnect(); };
    src.start(now);
    track = { name, src, amp };
  }

  let lobby = null;
  /** Menü müziği kendi bağlamında çalar: duraklayınca savaşın sesleri donar, müzik sürer. */
  function menu(on) {
    const Ctx = window.AudioContext || window.webkitAudioContext, buffer = bank?.music_menu.list[0];
    if (!Ctx || !buffer || (!lobby && !on)) return;
    if (!lobby) {
      const c = new Ctx(), src = c.createBufferSource(), amp = c.createGain();
      src.buffer = buffer; src.loop = true; amp.gain.value = 0;
      src.connect(amp).connect(c.destination); src.start();
      lobby = { c, amp, on, rest: 0 };
      // Tarayıcı ilk tıklama ya da tuşa kadar sesi açmaz; menü tuşları yuttuğu için yakalama aşamasında dinlenir
      const wake = () => { if (lobby.on && !document.hidden && c.state !== 'running') c.resume().catch(() => {}); };
      for (const e of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend().catch(() => {}); else wake(); });
    }
    const { c, amp } = lobby;
    lobby.on = on;
    clearTimeout(lobby.rest);
    if (on) c.resume().catch(() => {}); else lobby.rest = setTimeout(() => c.suspend().catch(() => {}), 2500);
    amp.gain.cancelScheduledValues(c.currentTime);
    amp.gain.setTargetAtTime(on ? 0.65 : 0, c.currentTime, on ? 0.8 : 0.4);
  }

  return {
    menu,
    pause(on) {
      paused = on;
      if (!ctx || offline) return;
      if (on) ctx.suspend().catch(()=>{});
      else unlock();
    },
    hush(seconds) { quiet = seconds; },
    setRegion({wind,echo,mill,water,town=0}) {
      street = town * echo;
      localWind = wind;
      reflection = .56 + echo * (indoor ? 1.15 : .85);
      if (!ambient || !loops) return;
      if (Math.abs(lastMill-mill)>.01) {
        loops.mill?.gain.setTargetAtTime(mill*.085,ctx.currentTime,.34);
        lastMill=mill;
      }
      if (Math.abs(lastWater-water)>.01) {
        loops.bank?.gain.setTargetAtTime(water*.11,ctx.currentTime,.34);
        lastWater=water;
      }
    },
    /** Çatı altı: dışarısı boğulur, adım betona basar, su damlar. */
    setIndoor(on) {
      if (on === indoor) return;
      indoor = on; dripT = rnd(0.6, 2);
      loops?.helmet?.gain.setTargetAtTime(on ? 0 : RAIN[weather] * .68, ctx.currentTime, .15);
    },
    /** Yakın büyük patlamanın ardı: çınlama sürer, silahlar uzaklaşır, sonra uzaktan biri bağırır. */
    aftermath() {
      deafFor = 2.2; quiet = 7; voicesT = rnd(27, 50);
      play('shouts', { x: rnd(-30, 30), z: -40, gain: .55, lp: 1700, delay: 5, send: .35, prio: 3 });
    },
    phone(x, z) { play('phone', { x, z, gain: .42, ref: 5, lp: 3400, send: .03, prio: 3 }); },
    groan(x, z) {
      if (quiet > 0 || groanT > 0) return;
      groanT = rnd(8,15);
      play('groan', { x, z, gain: .32, lp: 2600, rate: rnd(.9,1.05), send: .14 });
    },
    /** Jet motoru: set(pan, dist, güç 0..1), stop(). Uzakta yalnız uğultusu kalır. */
    jet() {
      if (!ctx || !bank) return { set() {}, stop() {} };
      const src = bufferSource(pick('jet'), true), tone = ctx.createBiquadFilter(), amp = ctx.createGain(), side = ctx.createStereoPanner();
      amp.gain.value = 0; src.connect(tone).connect(amp).connect(side).connect(yard); src.start();
      src.onended = () => { for (const n of [src, tone, amp, side]) n.disconnect(); };
      return {
        set(x, dist, power) {
          const t = ctx.currentTime;
          tone.frequency.setTargetAtTime(220 + 5200 * Math.exp(-dist / 42) * power, t, .1);
          amp.gain.setTargetAtTime(1.1 * power / (1 + (dist / 26) ** 1.4), t, .1);
          side.pan.setTargetAtTime(clamp(x / (dist + 12), -.9, .9), t, .08);
        },
        stop() { amp.gain.setTargetAtTime(0, ctx.currentTime, .25); src.stop(ctx.currentTime + 1.5); },
      };
    },
    /** Tank motoru ve paleti: set(devir 0..1, hız 0..1), stop(). Dizel iki osilatör, palet süzülmüş gürültü. */
    engine() {
      if (!ctx || !bank) return NO_DRONE;
      const low = ctx.createOscillator(), high = ctx.createOscillator(), rough = bufferSource(pick('engine'), true), tone = ctx.createBiquadFilter(), grit = ctx.createBiquadFilter();
      const body = ctx.createGain(), whine = ctx.createGain(), track = ctx.createGain(), amp = ctx.createGain();
      low.type = 'sawtooth'; high.type = 'triangle'; tone.type = 'lowpass'; grit.type = 'bandpass'; grit.Q.value = 0.9;
      amp.gain.value = 0; amp.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
      low.connect(tone).connect(body).connect(amp); high.connect(whine).connect(amp); rough.connect(grit).connect(track).connect(amp).connect(yard);
      const nodes = [low, high, rough, tone, grit, body, whine, track, amp];
      low.onended = () => { for (const n of nodes) n.disconnect(); };
      const handle = {
        set(rev, speed) {
          const t = ctx.currentTime, hz = 32 + 46 * rev, go = (param, v) => param.setTargetAtTime(v, t, 0.12);
          go(low.frequency, hz); go(high.frequency, hz * 2.02); go(tone.frequency, 150 + 330 * rev);
          go(body.gain, 0.16 + 0.12 * rev); go(whine.gain, 0.02 + 0.03 * rev); go(grit.frequency, 210 + 420 * speed); go(track.gain, 0.05 + 0.5 * speed);
        },
        stop() {
          if (motor !== handle) return;
          motor = null;
          const t = ctx.currentTime;
          amp.gain.setTargetAtTime(0, t, 0.25);
          for (const s of [low, high, rough]) s.stop(t + 1.5);
        },
      };
      motor?.stop(); motor = handle; handle.set(0, 0);
      for (const s of [low, high, rough]) s.start();
      return handle;
    },
    /** Alçaktan geçen savaş uçağı. Kükreme LEAD sn sonra vurur; dist en yakın uzaklık (m). set(pan yönü x), stop(). */
    overflight(dist) {
      const v = play('jet_pass', { gain: 2.2 / (1 + Math.max(0, dist - 30) / 110), pan: 0, rate: rnd(0.96, 1.04), lp: 20000, send: 0.3, prio: 4, bus: yard });
      if (!v) return { set() {}, stop() {} };
      // Kayıtta göğse vuran bas zayıf: altına süzülmüş gürültü girer
      const src = bufferSource(pick('jet'), true), deep = ctx.createBiquadFilter(), chest = ctx.createGain(), hit = v.t0 + LEAD;
      deep.frequency.value = 95; chest.gain.value = 0; chest.gain.setValueAtTime(0, hit - 0.25);
      chest.gain.linearRampToValueAtTime(1.6, hit + 0.15); chest.gain.setTargetAtTime(0, hit + 0.6, 1.3);
      src.connect(deep).connect(chest).connect(v.input); v.nodes.push(deep, chest); addSource(v, src); src.stop(v.t0 + 7);
      return {
        set(x) { v.pan.setTargetAtTime(clamp(x / (Math.abs(x) + 30), -0.85, 0.85), ctx.currentTime, 0.06); },
        stop() { if (voices.has(v)) kill(v, 0.4); },
      };
    },
    /** Kulaktaki rüzgâr: set(hız 0..1, kumaş çırpınması 0..1), stop(). Boğulmaz, yönü yoktur. */
    rush() {
      if (!ctx || !bank) return { set() {}, stop() {} };
      const src = bufferSource(pick('jet'), true), deep = ctx.createBiquadFilter(), hiss = ctx.createBiquadFilter(), low = ctx.createGain(), high = ctx.createGain(), beat = ctx.createOscillator(), depth = ctx.createGain(), cloth = ctx.createBiquadFilter(), flap = ctx.createGain(), all = ctx.createGain();
      deep.type = 'lowpass'; hiss.type = 'bandpass'; hiss.Q.value = .7; cloth.type = 'bandpass'; cloth.frequency.value = 620; cloth.Q.value = .8;
      low.gain.value = high.gain.value = flap.gain.value = depth.gain.value = 0; beat.type = 'triangle'; beat.frequency.value = 13;
      src.connect(deep).connect(low).connect(all); src.connect(hiss).connect(high).connect(all); src.connect(cloth).connect(flap).connect(all); beat.connect(depth).connect(flap.gain);
      all.connect(out); src.start(); beat.start();
      src.onended = () => { for (const n of [src, deep, hiss, low, high, beat, depth, cloth, flap, all]) n.disconnect(); };
      return {
        set(v, flutter) {
          const t = ctx.currentTime, go = (p, x) => p.setTargetAtTime(x, t, .07);
          go(deep.frequency, 90 + 420 * v); go(low.gain, .75 * v * v); go(hiss.frequency, 380 + 1500 * v); go(high.gain, .5 * v ** 2.2);
          go(flap.gain, .28 * flutter); go(depth.gain, .26 * flutter); go(beat.frequency, 8 + 10 * v);
        },
        stop() { const t = ctx.currentTime; all.gain.setTargetAtTime(0, t, .15); src.stop(t + 1); beat.stop(t + 1); },
      };
    },
    /** Paraşüt: önce torbadan çıkan ipler, sonra dolan kumaşın patlaması ve gerilen kayışlar. */
    chute(full) {
      if (!full) { play('swap', { gain: .35, rate: .8, send: 0, prio: 3 }); play('collapse', { gain: .16, rate: 1.5, lp: 3000, send: 0, prio: 3 }); return; }
      play('collapse', { gain: .5, rate: .62, lp: 1300, send: .03, prio: 3 }); play('bodyfall', { gain: .5, rate: .7, send: 0, prio: 3 }); play('gear', { gain: .55, rate: .8, delay: .1, send: 0, prio: 3 });
    },
    stone(x,z) { play('impact_concrete', { x,z, gain: rnd(.08,.16), rate: rnd(1.38,1.82), send: .02, prio: 0 }); },
    ready, unlock, update, shot, impact, explosion, whistle, drone, radio, ring, thunder,
    bolt() { play('bolt', { gain: 0.35, rate: rnd(0.97, 1.04), send: 0.03, prio: 3 }); },
    swap() { play('swap', { gain: 0.3, rate: rnd(1.1, 1.25), send: 0.02, prio: 3 }); },
    attach() { play('attach', { gain: 0.32, rate: rnd(0.97, 1.05), send: 0.02, prio: 3 }); },
    goggles() { play('goggles', { gain: 0.35, send: 0, prio: 3 }); },
    feed(signal) {
      piloted = signal != null;
      loops?.feed?.gain.setTargetAtTime(piloted ? 0.04 + 0.3 * (1 - clamp(signal, 0, 1)) : 0, ctx.currentTime, 0.05);
    },
    jam() { play('jam', { gain: 0.4, send: 0.02, prio: 3 }); },
    clearJam() { play('clear_jam', { gain: 0.35, rate: rnd(0.98, 1.04), send: 0.02, prio: 3 }); },
    tourniquet() { return play('tourniquet', { gain: 0.35, send: 0, prio: 3 }); },
    headshot(x = 0, z = 0) { play('headshot', { x, z, gain: 0.8, rate: rnd(0.95, 1.05), ref: 40, send: 0.06, prio: 3 }); },
    treeFall(x = 0, z = 0) { play('tree_fall', { x, z, gain: 0.9, rate: rnd(0.9, 1.05), ref: 25, send: 0.12, prio: 3 }); },
    pickup() { play('pickup', { gain: 0.35, send: 0.02, prio: 3 }); },
    /** Yağmurun düzeyi haritanın havasından gelir. */
    setWeather(name, duration = 0) {
      weather = name in RAIN ? name : 'dry';
      windT = 0;
      loops?.rain?.gain.setTargetAtTime(RAIN[weather], ctx.currentTime, .4 + duration * .36);
      if (!indoor) loops?.helmet?.gain.setTargetAtTime(RAIN[weather] * .68, ctx.currentTime, .4 + duration * .36);
    },
    /** Yanan araç: en yakın yangının uzaklığı, yoksa Infinity. */
    setFire(dist) {
      const g = dist < 80 ? 0.2 / (1 + dist / 10) : 0;
      if (Math.abs(g - fireLevel) < 0.004) return;
      fireLevel = g; loops?.fire?.gain.setTargetAtTime(g, ctx.currentTime, 0.4);
    },
    music,
    casing() { play('casing', { gain: 0.09 * rnd(0.6, 1.2), rate: rnd(0.88, 1.2), delay: rnd(0.34, 0.5), pan: rnd(0, 0.35), send: 0, prio: 0 }); },
    reload() { play('reload', { gain: 0.28, rate: rnd(1.12, 1.2), send: 0.03, prio: 3 }); },
    /** Şarjör çıkarken (out) ya da yuvaya otururken: değişim kaydının o parçası. */
    magazine(out) {
      const v = play('reload', { gain: 0.26, send: 0.02, prio: 3, offset: out ? 0 : 1.2 });
      if (v) for (const s of v.sources) s.stop(v.t0 + (out ? 0.45 : 0.4));
    },
    empty() { play('empty', { gain: 0.15, send: 0.02, prio: 3 }); },
    step() {
      play('gear', { gain: .12, rate: rnd(1,1.25), delay: .055, send: .01 });
      if (indoor) { // beton: kuru topuk, kum çıtırtısı, odanın kısa yankısı
        const rate = rnd(1.3, 1.5);
        play('step', { gain: .3 * rnd(.8, 1.1), rate, lp: 6000, send: 0 });
        play('step', { gain: .08, rate, lp: 1700, delay: .1, send: 0, prio: 0 });
        play('impact_concrete', { gain: .035, rate: rnd(.6, .8), delay: .02, send: 0, prio: 0 });
        return;
      }
      if (RAIN[weather]) play('impact_mud', { gain: .15, rate: rnd(.7,.94), send: .02 });
      play('step', { gain: 0.24 * rnd(0.75, 1.15), rate: rnd(0.9, 1.12), pan: rnd(-0.12, 0.12), send: 0.02 }); },
    flyby(x = 0, z = 0) {
      play('shot_enemy', { x, z, gain: .28, rate: 1.65, send: .03, prio: 2 });
      play('flyby', { x, z, gain: rnd(0.45, 0.7), rate: rnd(0.9, 1.2), send: 0.12, prio: 2 }); },
    collapse(x = 0, z = 0) { play('collapse', { x, z, gain: 0.8, rate: rnd(0.85, 1.1), send: 0.08, prio: 2 }); },
    bodyfall(x = 0, z = 0) { play('bodyfall', { x, z, gain: 0.5, rate: rnd(0.9, 1.08), send: 0.04, prio: 2 }); },
    flare(x = 0, z = 0) { play('flare', { x, z, gain: 0.6, ref: 30, send: 0.15, prio: 2 }); },
    scream(x = 0, z = 0) { play('scream', { x, z, gain: 0.7, rate: rnd(0.92, 1.08), ref: 16, send: 0.12, prio: 3 }); },
    breath(level) { breathLevel = clamp(level, 0, 1); },
    setHurt(v) { hurt = clamp(v, 0, 1); },
    // Yağmur ve rüzgâr sürer
    stopAll() {
      quiet = groanT = deafFor = 0; voicesT = rnd(14,34); hurt = deaf = breathLevel = 0; piloted = false;
      if (!ctx) return;
      loops?.feed?.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      for (const v of [...voices]) kill(v, 0.08);
      for (const d of [...drones]) d.stop();
      motor?.stop();
      music(null, 0.3);
    },
  };
}

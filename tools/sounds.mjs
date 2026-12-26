// ElevenLabs ile sounds/ klasörünü üretir. Var olan dosyayı atlar; yeniden üretmek için dosyayı sil.
// Kullanım: node tools/sounds.mjs [ad ...]   Anahtar: ~/.config/kac-metre/elevenlabs.header
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';

const key = readFileSync(`${homedir()}/.config/kac-metre/elevenlabs.header`, 'utf8').split(':')[1].trim();
const dry = 'realistic field recording, no music, no voices';
// Birkaç varyantın ortak açıklamaları: her üretim farklı sonuç verir
const P = {
  pB: 'a single close-up 5.56 rifle gunshot after a brief pause, very loud dry muzzle blast, short outdoor reverb, just one shot, high quality gun sound effect',
  pC: 'M416 assault rifle, one shot, powerful explosive transient, metallic bolt cycling, outdoor slap echo, brief silence before the shot',
  eA: 'brief silence, then one single AK-47 gunshot fired 50 meters away in an open field, hard dull boom, long rolling echo, just one shot, realistic',
  eB: 'brief silence, then one distant 7.62 rifle shot, deep heavy thump, valley echo, just one shot, realistic field recording',
  drC: 'loud FPV freestyle drone, high pitched screaming brushless motors whine, tonal buzzing at one constant pitch, very close, loud, no wind',
  drA: 'loud FPV racing drone hovering in place right above, four brushless motors, buzzing propellers, angry hornet whine, constant pitch, close microphone, continuous, loud',
  near: 'brief silence, then one huge artillery shell explosion right next to the listener, violent sharp crack, deep blast, then a long rain of dirt, stones and debris falling on the ground',
  far: 'brief silence, then one single artillery explosion very far away beyond the horizon, deep muffled rumble slowly fading, night',
  wood: 'brief silence, then a single bullet smashes into a wooden plank, sharp splintering crack, close, no gunshot',
  sand: 'brief silence, then a single bullet thumps into a sandbag, dull short thud, sand spilling, close, no gunshot',
  conc: 'brief silence, then a single bullet hits a concrete wall, hard sharp crack, small stone chips scattering, close, no gunshot',
  mud: 'brief silence, then a single bullet slaps into thick wet mud, short heavy splat, close, no gunshot',
  metB: 'brief silence, then a small hammer hits a thick steel plate once, bright ringing metallic clang, short ring, close, no gunshot, no explosion',
  relB: 'rifle magazine change foley, indoor close microphone, plastic and metal clicks: click, magazine sliding out, pause, magazine pushed in with a click, tap, charging handle pulled and released. No gunshot, no explosion',
  step: 'brief silence, then one single boot step into deep wet mud, squelch, close, realistic foley',
  calm: 'close microphone recording of a scared man slowly breathing in and out through his mouth, clearly audible trembling breaths, quiet room, no speech, no music',
};
// ad: [saniye, döngü mü, açıklama, açıklamaya bağlılık]
const S = {
  shot_player_1: [2, 0, P.pB, 0.6],
  shot_player_2: [2, 0, P.pB, 0.6],
  shot_player_3: [2, 0, P.pB, 0.6],
  shot_player_4: [2, 0, P.pC, 0.6],
  shot_player_5: [2, 0, P.pC, 0.6],
  shot_enemy_1: [2, 0, P.eA, 0.6],
  shot_enemy_2: [2, 0, P.eB, 0.6],
  shot_enemy_3: [2, 0, P.eA, 0.6],
  drone_1: [8, 1, P.drC, 0.6],
  drone_2: [8, 1, P.drC, 0.6],
  drone_body: [8, 1, P.drA, 0.6],
  explosion_near_1: [4, 0, `very close artillery shell explosion in mud, violent crack, deep bass blast, dirt and debris raining down, ${dry}`],
  explosion_near_2: [4, 0, P.near, 0.6],
  explosion_near_3: [4, 0, P.near, 0.6],
  explosion_far_1: [4, 0, P.far, 0.6],
  explosion_far_2: [4, 0, `far away double artillery thud, deep and muffled, long echo, ${dry}`],
  explosion_far_3: [4, 0, P.far, 0.6],
  rain: [20, 1, `steady cold rain falling on mud, puddles and tarpaulin in a trench at night, no thunder, ${dry}`],
  wind: [14, 1, `cold desolate wind over an empty ruined field at night, low moaning gusts, ${dry}`],
  impact_wood_1: [1, 0, P.wood, 0.6],
  impact_wood_2: [1, 0, P.wood, 0.6],
  impact_wood_3: [1, 0, P.wood, 0.6],
  impact_sandbag_1: [1, 0, P.sand, 0.6],
  impact_sandbag_2: [0.7, 0, `bullet punching into packed earth sack, muffled thud, trickling sand, no gunshot, ${dry}`],
  impact_sandbag_3: [1, 0, P.sand, 0.6],
  impact_concrete_1: [1, 0, P.conc, 0.6],
  impact_concrete_2: [1, 0, P.conc, 0.6],
  impact_concrete_3: [1, 0, P.conc, 0.6],
  impact_mud_1: [1, 0, P.mud, 0.6],
  impact_mud_2: [1, 0, P.mud, 0.6],
  impact_mud_3: [1, 0, P.mud, 0.6],
  impact_metal_1: [1, 0, P.metB, 0.6],
  impact_metal_2: [1, 0, P.metB, 0.6],
  impact_flesh_1: [0.7, 0, `bullet hitting a body in heavy clothing, dull wet thud, no gunshot, ${dry}`],
  impact_flesh_2: [0.7, 0, `heavy wet meaty impact, short and dull, ${dry}`],
  flyby_1: [0.8, 0, `supersonic bullet crack passing very close to the head, snap and whiz, no gunshot, ${dry}`],
  flyby_2: [0.8, 0, `bullet whizzing past ear, short sharp hiss, no gunshot, ${dry}`],
  casing: [1, 0, `single brass rifle casing dropping on wooden plank and mud, ${dry}`],
  reload: [3, 0, P.relB, 0.4],
  empty: [0.5, 0, `rifle trigger dry fire click, empty chamber, close, ${dry}`],
  step_1: [0.6, 0, `single heavy boot step in deep wet mud, squelch, ${dry}`],
  step_2: [0.8, 0, P.step, 0.6],
  step_3: [0.8, 0, P.step, 0.6],
  step_4: [0.8, 0, P.step, 0.6],
  step_5: [0.8, 0, P.step, 0.6],
  collapse: [1.5, 0, `wooden planks and sandbags collapsing into mud, creak and thud, ${dry}`],
  bodyfall: [1, 0, `soldier with heavy gear falling into mud, limp thud, equipment rattle, ${dry}`],
  flare: [4, 0, `illumination flare launched into night sky, pop and burning hiss, ${dry}`],
  breath_calm: [8, 1, P.calm, 0.6],
  breath_panic: [8, 1, `exhausted terrified soldier breathing fast and heavily, close, shaking breath, no speech, no music`],
  heartbeat: [4, 1, `slow deep human heartbeat from inside the body, muffled, steady, no music`],
  scream_1: [1.5, 0, `man shouting in sudden pain, short, raw, medium distance outdoors, no words, no music`],
  scream_2: [1.5, 0, `wounded soldier groaning in pain, weak, realistic, no words, no music`],
  radio: [4, 0, `military field radio static, squelch, garbled unintelligible broken transmission, no clear words`],
  shot_mg_1: [1.5, 0, 'brief silence, then one single heavy machine gun shot 7.62 belt fed, close, very loud deep punchy blast, metallic clatter, outdoor echo, just one shot, no music', 0.6],
  shot_mg_2: [1.5, 0, 'brief silence, then one single heavy machine gun shot 7.62 belt fed, close, extremely loud punchy blast, short outdoor echo, just one shot, no music', 0.6],
  shot_shotgun: [2, 0, 'brief silence, then one 12 gauge pump shotgun blast, close, huge deep boom, then pump action rack, outdoors, no music', 0.6],
  shot_launcher: [2.5, 0, 'brief silence, then RPG rocket launcher fired, loud launch blast, whoosh flying away into distance, no impact explosion, no music', 0.6],
  shot_aug_1: [1.5, 0, 'brief silence, then one single bullpup assault rifle gunshot 5.56, close, very sharp tight crack, short metallic snap, short outdoor echo, just one shot, loud, no music', 0.6],
  shot_aug_2: [1.5, 0, 'brief silence, then one single Steyr AUG rifle shot, close, loud crisp high crack, short tail, just one shot, no music', 0.6],
  shot_sniper_1: [3, 0, 'brief silence, then one single .338 sniper rifle shot, close, enormous loud crack and deep boom, very long rolling echo across a valley, just one shot, no music', 0.6],
  shot_sniper_2: [3, 0, 'brief silence, then one single bolt action sniper rifle gunshot, close, massive blast, long distant echo, just one shot, no music', 0.6],
  bolt: [1.2, 0, 'bolt action sniper rifle bolt opened, pulled back, casing ejected, pushed forward and closed, close foley, no gunshot, no music', 0.6],
  swap: [0.9, 0, 'soldier slinging one rifle on his back and grabbing another, strap and gear rattle, cloth, close foley, no gunshot, no music', 0.6],
  attach: [0.7, 0, 'optic sight clicked and locked onto metal rifle rail, two short crisp clicks, close foley, no gunshot, no music', 0.6],
  goggles: [1.6, 0, 'unzipping backpack, taking out small plastic drone, putting goggles on head with elastic strap and switch click, close foley, no voices, no music', 0.6],
  feed: [8, 1, 'analog FPV video radio static hiss with faint electronic interference crackle, continuous, no voices, no music', 0.6],
  jam: [0.8, 0, 'rifle malfunction, dull metallic click and bolt stuck, close foley, no gunshot, no music', 0.6],
  clear_jam: [1.2, 0, 'charging handle racked back and released twice on assault rifle, stuck cartridge ejected, close foley, no gunshot, no music', 0.6],
  tourniquet: [2.2, 0, 'field bandage and tourniquet strap pulled tight, velcro rip, cloth, strained quiet breath, close foley, no music', 0.5],
  headshot: [0.7, 0, 'bullet striking a steel helmet, sharp metallic crack with dull wet thud, close, no gunshot, no music', 0.6],
  tree_fall: [3, 0, 'dead pine tree trunk cracking, splintering and falling, heavy crash onto wet forest ground, close, no music, no voices', 0.6],
  thunder_1: [6, 0, 'single rolling thunder, deep, medium distance, stormy night, no rain, no music', 0.5],
  thunder_2: [5, 0, 'one sharp thunder crack followed by long rumble, no rain, no music', 0.5],
  jet_pass_1: [9, 0, 'F-35 fighter jet flying extremely low and fast directly overhead, two seconds of rising hiss, then a sudden violent ear-splitting tearing roar as it passes, harsh crackling afterburner, doppler drop, long deep rumble fading into the distance, realistic outdoor field recording, no music, no voices', 0.6],
  jet_pass_2: [9, 0, 'military fighter jet high speed low pass at an airshow, very loud, short approach, then brutal ripping afterburner crackle right above the microphone, pitch falling, thunderous rumble rolling away, realistic recording, no crowd, no music', 0.6],
  jet_pass_3: [9, 0, 'low altitude attack jet screaming past overhead at near supersonic speed, almost silent approach, then an explosive hard roar with sharp crackle, heavy sub bass, long thunder tail, realistic field recording, no music, no voices', 0.6],
  fire: [10, 1, 'burning vehicle fire, steady crackling and roaring flames, close, no music, no voices', 0.5],
  pickup: [0.9, 0, 'soldier grabbing a rifle and ammunition from a wooden crate, metal rattle, gear, close foley, no gunshot, no music', 0.6],
  music_tension: [28, 1, `very dark minimal ambient score, low bowed cello drone, distant metallic groans, sub bass, slow dread, no melody, no drums, war horror atmosphere`],
  music_menu: [30, 1, `tense war thriller score, loud bright dissonant tremolo violins and scraping bowed cello in the foreground, high sustained nervous string cluster, fast ticking clock pulse, low heartbeat drum underneath, feeling of being watched and hunted, high suspense, crisp clear mix, seamless loop, no vocals, no gunshots`, 0.6],
  music_death: [14, 0, `sparse mournful solo cello, slow, grieving, long reverb, a few notes fading into silence, war film ending`],
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(S);
let spent = 0;
for (const n of names) {
  const file = new URL(`../sounds/${n}.mp3`, import.meta.url);
  if (existsSync(file)) continue;
  const [duration_seconds, loop, text, prompt_influence = 0.5] = S[n];
  const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ text, duration_seconds, loop: !!loop, prompt_influence, model_id: 'eleven_text_to_sound_v3' }),
  });
  if (!r.ok) { console.error(n, r.status, (await r.text()).slice(0, 300)); process.exit(1); }
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  const c = +r.headers.get('character-cost') || 0; spent += c;
  console.log(n, `${duration_seconds}s`, c);
}
console.log('harcanan kredi:', spent);

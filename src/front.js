// Zamanlayıcıların hepsi oyun saatiyle ilerler. Mermi ateşlendikten sonra konumunu değiştirmez.
export const fronts = {
  dry: ['fog','rain'], fog: ['dry','rain','winter'], rain: ['fog','storm','gale','dry'],
  storm: ['rain','gale'], gale: ['storm','rain','fog'], winter: ['fog','dry'],
};
const hours = ['morning','noon','evening','night'];

export function createFront({ me, allies, threats, audio, render, change, random = Math.random }) {
  const range = (lo,hi) => lo + (hi-lo)*random();
  let weatherIn, hourIn, incidentIn, target, reported, preview;
  function reset() {
    weatherIn = range(36,62); hourIn = range(86,126); incidentIn = range(14,31);
    target = null; reported = preview = false;
  }
  function neighbor(recent) {
    return allies.list.find(a => !a.dead && a.phase !== 'move' && Math.abs(a.post-me.index) === 1 &&
      Math.abs(a.x-me.x) > 6 && (!recent || a.lastShot < 1.4));
  }
  function strike(a) {
    target = a;
    threats.shell(a.x, me, a);
    incidentIn = range(55,85);
  }
  function impact(a, wasAlive) {
    if (!a || a !== target) return;
    target = null;
    if (!wasAlive || !a.dead || me.dead) return;
    reported = true;
    audio.hush(12);
  }
  function update(dt, mood, dynamic) {
    if (dynamic) {
      if ((weatherIn -= dt) <= 0) {
        const choices = fronts[mood.weather];
        change(mood.time, choices[Math.floor(random()*choices.length)], 12);
        weatherIn = range(44,74);
        hourIn = Math.max(hourIn, 16);
      } else if ((hourIn -= dt) <= 0) {
        change(hours[(hours.indexOf(mood.time)+1)%4], mood.weather, 19);
        hourIn = range(90,135);
        weatherIn = Math.max(weatherIn, 24);
      }
    }
    if (target || (incidentIn -= dt) > 0 || threats.shells.length) return;
    // Denemede önce dostun ateş etmesini bekle. Hedef yoksa önceden seçilen mevziye düşer.
    const a = neighbor(!preview || incidentIn > -3);
    if (preview && !a && incidentIn > -3) return;
    const chance = mood.time === 'night' && ['rain','storm','gale'].includes(mood.weather) ? .92 : .57;
    if (a && (preview || (!reported && random() < chance))) {
      strike(a); preview = false;
    } else if (!reported && !a && random() < .7) {
      incidentIn = range(2,5);
    } else {
      preview = false;
      const x = me.x + (random() < .5 ? -1 : 1) * range(6,11);
      if (mood.time === 'night' && random() < .55) { render.flare(x); audio.flare(x-me.x,-13); }
      else threats.shell(x,me,null,-range(8,16));
      incidentIn = range(24,44);
    }
  }
  reset();
  return { reset, update, impact, available: () => !!neighbor(false) && !target,
    get previewing() { return preview || !!target; },
    demo() { preview = true; incidentIn = 1; return Math.sign(neighbor(false).x-me.x); } };
}

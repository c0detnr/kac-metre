// Kare yetişmeyince iç çözünürlüğü kademeli düşürür; ışık, gölge ve efektler aynı kalır. Saf; testi pace.test.js.
const STEPS = [1.5, 1.35, 1.2, 1.1, 1], FRAMES = 40;
const SLOW = 20, SMOOTH = 17.5; // ortalama kare (ms): üstünde bir kademe iner, altında çıkmayı dener
const RETRY = 30000; // çıkmadan önceki rahat süre (ms); her başarısız denemede ikiye katlanır

/** update(ms) → kademe değiştiyse true; `ratio` o anki piksel oranı tavanı. */
export function createPace() {
  let step = 0, sum = 0, n = 0, late = 0, calm = 0, wait = RETRY, tried = false;
  return {
    get ratio() { return STEPS[step]; },
    update(ms) {
      if (ms > 1000) return false; // sekme değişimi
      sum += ms;
      if (++n < FRAMES) return false;
      const mean = sum / n;
      calm = mean < SMOOTH ? calm + sum : 0; sum = n = 0;
      late = mean > SLOW ? late + 1 : 0; // iki kez üst üste: tek takılma çözünürlük düşürmez, kuyruk birikmesi düşürür
      if (late > 1 && step < STEPS.length - 1) { late = 0; if (tried) wait *= 2; tried = false; step++; return true; }
      if (calm > wait && step) { calm = 0; tried = true; step--; return true; }
      return false;
    },
  };
}

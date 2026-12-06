// Typ dopytu po položkách (revízia 2026-11-30, literatúra: Žižka & Kustka 2026; Syntetos, Boylan & Croston 2005).
// Z týždenných predajov každej položky: ADI = počet týždňov / počet týždňov s predajom, CV² = (sm. odchýlka / priemer)²
// nenulových týždňov. Hranice ADI 1,32 a CV² 0,49 (Syntetos et al. 2005):
//   smooth (pravidelný)  ADI ≤ 1,32, CV² ≤ 0,49    erratic (kolísavý)  ADI ≤ 1,32, CV² > 0,49
//   intermittent (občasný) ADI > 1,32, CV² ≤ 0,49  lumpy (nárazový)    ADI > 1,32, CV² > 0,49
//   few = menej ako 2 týždne s predajom (nedá sa zaradiť)
// Len popis údajov firmy: simuláciu nemení. Do exportu idú len percentá (podiel položiek a podiel predaja).
export const PATTERN_KEYS = ['smooth', 'erratic', 'intermittent', 'lumpy', 'few'];
export const ADI_CUT = 1.32, CV2_CUT = 0.49;

export function demandPatterns(orders, skus, dateMin, dateMax) {
  if (!orders?.length || !dateMin || !dateMax) return null;
  const d0 = Date.parse(dateMin);
  const weeks = Math.floor((Math.round((Date.parse(dateMax) - d0) / 86400000) + 1) / 7); // len celé týždne
  if (weeks < 8) return null;
  const n = skus.length;
  const W = Array.from({ length: n }, () => new Float64Array(weeks));
  for (const o of orders) {
    const w = Math.floor(Math.round((Date.parse(o.date) - d0) / 86400000) / 7);
    if (w >= weeks) continue;
    for (const [i, q] of o.lines) W[i][w] += q;
  }
  const usePrice = skus.filter(x => x.price > 0).length >= 0.8 * n;
  const cnt = Object.fromEntries(PATTERN_KEYS.map(k => [k, 0])), val = Object.fromEntries(PATTERN_KEYS.map(k => [k, 0]));
  let total = 0, counted = 0;
  for (let i = 0; i < n; i++) {
    const nz = [...W[i]].filter(x => x > 0);
    const units = nz.reduce((s, x) => s + x, 0);
    if (!units) continue; // položka bez predaja v celých týždňoch sa nezaraďuje
    counted++;
    let c = 'few';
    if (nz.length >= 2) {
      const m = units / nz.length;
      const cv2 = nz.reduce((s, x) => s + (x - m) ** 2, 0) / nz.length / (m * m);
      const adi = weeks / nz.length;
      c = adi <= ADI_CUT ? (cv2 <= CV2_CUT ? 'smooth' : 'erratic') : (cv2 <= CV2_CUT ? 'intermittent' : 'lumpy');
    }
    const v = units * (usePrice ? (skus[i].price > 0 ? skus[i].price : 0) : 1);
    cnt[c]++; val[c] += v; total += v;
  }
  if (!counted) return null;
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    weeks, basis: usePrice ? 'value' : 'units',
    skuPct: Object.fromEntries(PATTERN_KEYS.map(k => [k, r1((100 * cnt[k]) / counted)])),
    salesPct: Object.fromEntries(PATTERN_KEYS.map(k => [k, total > 0 ? r1((100 * val[k]) / total) : null])),
  };
}

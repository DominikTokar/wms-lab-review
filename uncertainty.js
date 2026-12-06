// Neistota, ktorá zodpovedá realite (spec 3.1):
//  - dopyt: blokový bootstrap po týždňoch – každý simulovaný týždeň (semienko > 1) dostane objednávky náhodne vybraného
//    týždňa z histórie firmy, rovnaký deň v týždni; semienko 1 = pôvodné objednávky
//  - predpoklady: predvolené hodnoty (nie zadané firmou) sa pre každé semienko > 1 náhodne posunú v rozsahu ±PCT
//    (rovnomerne). Rozsah ±20 % je predpoklad, kým nie je overený reálny rozsah z literatúry.
// Pre dané semienko je výber rovnaký vo všetkých režimoch, takže porovnanie režimov ostáva párové.
import { addDays, weekday } from './src/util.js';

export const PARAM_PCT = 20;
// číselné predvolené parametre, ktorých neistota sa šíri (časy a rýchlosti práce, dohľad, zásoby)
export const UNCERTAIN_KEYS = ['walkSpeed', 'tripSetupS', 'pickBaseS', 'pickPerUnitS', 'pickPerCaseS', 'pickPerKgS', 'sortPerLine', 'relocationS', 'ropS', 'slotS', 'waveS', 'palletS', 'countS', 'serviceMin', 'rehandleS'];

// malý deterministický generátor (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// pondelok týždňa
const monday = (d) => addDays(d, -((weekday(d) + 6) % 7));

// vráti funkciu dátum -> zdrojový dátum (alebo null = bez zmeny) pre dané semienko
export function weekMap(dateMin, dateMax, simFrom, seed) {
  if (seed === 1 || !dateMin) return null;
  const weeks = [];
  for (let w = monday(addDays(dateMin, 6)); addDays(w, 6) <= dateMax; w = addDays(w, 7)) weeks.push(w); // len celé týždne
  if (weeks.length < 2) return null;
  const r = rng(hashStr(`boot|${seed}`));
  const cache = new Map();
  return (date) => {
    if (date < simFrom) return null; // história pred obdobím ostáva pôvodná (z nej sa AI učí)
    const w = monday(date);
    if (!cache.has(w)) cache.set(w, weeks[Math.floor(r() * weeks.length)]);
    return addDays(cache.get(w), (weekday(date) + 6) % 7);
  };
}

// posun predvolených parametrov pre semienko; origin[k] === 'user' / 'data' / 'calibrated' sa nemení
export function perturb(sc, origin, seed, pct = PARAM_PCT) {
  if (seed === 1) return { sc, draws: {} };
  const r = rng(hashStr(`par|${seed}`));
  const out = { ...sc }, draws = {};
  for (const k of UNCERTAIN_KEYS) {
    const u = r(); // vždy sa ťahá, aby poradie nezáviselo od toho, ktoré kľúče sú predvolené
    if (!(k in sc) || typeof sc[k] !== 'number' || ['user', 'data', 'calibrated'].includes(origin?.[k])) continue;
    const f = 1 + (pct / 100) * (2 * u - 1);
    out[k] = sc[k] * f; draws[k] = f;
  }
  return { sc: out, draws };
}

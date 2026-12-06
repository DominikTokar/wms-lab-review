// Spustí jeden beh simulácie a vráti len súhrny (žiadne denné riadky ani kódy položiek).
// Používa ho worker.js aj záložný beh v hlavnom vlákne (staršie prehliadače bez modulových workerov).
import { runSim } from './src/engine.js';
import { KPIS } from './src/report.js';
import { buildSite } from './company.js';
import { companyCompliance } from './regulations.js';
import { weekMap } from './uncertainty.js';
import { addDays } from './src/util.js';

let cache = { ds: null, key: null, site: null };
export function siteFor(ds, settings) {
  const key = JSON.stringify(settings);
  if (cache.ds !== ds || cache.key !== key) cache = { ds, key, site: buildSite(ds, settings) };
  return cache.site;
}

const sum = (D, k) => D.reduce((s, d) => s + (d[k] || 0), 0);
export function runJob(ds, settings, job) {
  const base = siteFor(ds, settings);
  // blokový bootstrap dopytu po týždňoch (semienko > 1), rovnaký pre všetky režimy daného semienka
  const map = job.params.boot ? weekMap(ds.dateMin, ds.dateMax, addDays(job.params.from, -(job.params.warmupDays || 0)), job.seed) : null;
  // demand: null = dopyt pre predpoveď sa počíta z tých istých (prevzorkovaných) objednávok, ktoré sklad vybavuje
  // A11: prevzorkovaný týždeň sa môže opakovať, preto dostane každá objednávka jedinečné číslo podľa simulovaného dňa
  const memo = new Map();
  const site = map ? Object.assign(Object.create(base), { demand: null, ordersOn: (date) => {
    if (memo.has(date)) return memo.get(date);
    const src = map(date);
    const out = src && src !== date ? base.ordersOn(src).map(o => ({ ...o, id: `${o.id}@${date}`, date })) : base.ordersOn(date);
    memo.set(date, out);
    return out;
  } }) : base;
  const res = runSim(site, job.params, job.mode);
  const D = res.daily;
  const totals = {}, series = {};
  const feat = res.extras.features;
  for (const k of KPIS) {
    if (k.needs === 'physics' && !site.cfg.hasPhysics) continue;
    if (k.needs === 'prices' && !site.cfg.hasPrices) continue;
    if (k.feature && !feat[k.feature]) continue;
    if (k.key === 'co2' && !settings.kmAvg) continue;
    const v = D.length ? k.total(D) : null;
    totals[k.key] = v == null || !isFinite(v) ? null : v;
    // denný rad na grafy (zobrazí sa len firme, do exportu nejde)
    series[k.key] = D.map(d => { const x = k.daily(d); return x == null || !isFinite(x) ? null : Math.round(x * 1000) / 1000; });
  }
  const rv = res.extras.review;
  return {
    mode: job.mode, seed: job.seed, totals, series, dates: D.map(d => d.date),
    money: { pickH: sum(D, 'pickH'), otH: sum(D, 'otH'), relocH: sum(D, 'relocH'), countH: sum(D, 'countH'), reviewH: sum(D, 'reviewH'),
      stockValueAvg: D.length ? sum(D, 'stockValue') / D.length : 0, lostValue: sum(D, 'lostValue'), linesShipped: sum(D, 'linesShipped'), days: D.length,
      // A8: hodnota riadkov čakajúcich na tovar (súčet cez dni) a podklady pre fixnú prácu (platené zmeny)
      boValueDays: sum(D, 'boValue'), workdays: D.filter(d => d.workday).length, pickers: job.params.pickers,
      productiveH: job.params.sc?.productiveH ?? null, shiftH: 8,
      workH95: (() => { const w = D.filter(d => d.workday).map(d => (d.pickH || 0) + (d.otH || 0) + (d.relocH || 0) + (d.countH || 0)).sort((a, b) => a - b); return w.length ? w[Math.min(w.length - 1, Math.floor(0.95 * (w.length - 1)))] : 0; })() },
    // preťaženie: podiel pracovných dní, keď sa minula celá kapacita práce (nadčasy vrátane)
    overload: (() => { const w = D.filter(d => d.workday); return w.length ? w.filter(d => d.capacityFull).length / w.length : 0; })(),
    review: rv ? { hours: rv.hours, proposed: rv.proposed, approved: rv.approved, rejected: rv.rejected, expired: rv.expired, autoApproved: rv.autoApproved, superseded: rv.superseded || 0, pending: rv.pending || 0,
      errApprovedBad: rv.errApprovedBad || 0, errRejectedGood: rv.errRejectedGood || 0, discretionaryRejected: rv.discretionaryRejected || 0, absentDays: rv.absentDays || 0, workdays: rv.workdays || 0,
      plansApproved: rv.plansApproved, plansRejected: rv.plansRejected, plansUnreviewed: rv.plansUnreviewed } : null,
    shadow: res.extras.shadow ? { decided: res.extras.shadow.decided, days: res.extras.shadow.days, trialFrom: res.extras.shadow.trialFrom, trialTo: res.extras.shadow.trialTo, inMeasured: res.extras.shadow.inMeasured, switches: res.extras.shadow.switches.map(s => ({ component: s.component, on: s.on, date: s.date, why: s.why, checks: s.checks || [] })) } : null,
    // A2: škodlivé návrhy AI a kto ich zachytil (len počty)
    harm: res.extras.harm ? { ...res.extras.harm, bySource: { ...res.extras.harm.bySource } } : null,
    forecastInfo: res.extras.forecastInfo || null, fair: res.extras.fair || null, startSig: res.extras.startSig || null,
    vehicles: { fuelL: sum(D, 'fuelL'), vehKm: sum(D, 'vehKm'), parcels: sum(D, 'parcels'), parcelKg: sum(D, 'parcelKg') },
    wape: res.extras.wape ? { ai: res.extras.wape.ai, naive: res.extras.wape.naive } : null,
    lateAuc: res.extras.lateModel?.auc ?? null, lateRuleAuc: res.extras.lateModel?.ruleAuc ?? null,
    // počet úloh AI (na odhad ceny jazykového modelu); len počty, žiadne položky
    aiCalls: res.extras.aiCalls,
    // súhrn rozhodnutí (spec 1.5): len počty, žiadne položky
    summary: { workdays: D.filter(d => d.workday).length, pickers: job.params.pickers, trips: sum(D, 'trips'), linesShipped: sum(D, 'linesShipped'), orders: sum(D, 'orders'), moves: sum(D, 'moves'), ropChanges: res.extras.aiStats?.ropChanges || 0, ropRelMean: res.extras.aiStats?.ropChanges ? res.extras.aiStats.ropRelSum / res.extras.aiStats.ropChanges : null,
      ropSignedMean: res.extras.aiStats?.ropChanges ? res.extras.aiStats.ropSignedSum / res.extras.aiStats.ropChanges : null,
      ropValChange: res.extras.aiStats?.ropValBase ? res.extras.aiStats.ropValAi / res.extras.aiStats.ropValBase - 1 : null,
      cfSingleS: res.extras.aiStats?.cfSingleS || 0, cfBatchS: res.extras.aiStats?.cfBatchS || 0, cfOptBaseSlot: res.extras.aiStats?.cfOptBaseSlot || 0, cfActual: res.extras.aiStats?.cfActual || 0,
      palBaseP: res.extras.aiStats?.palBaseP || 0, palChosenP: res.extras.aiStats?.palChosenP || 0, palBaseV: res.extras.aiStats?.palBaseV || 0, palChosenV: res.extras.aiStats?.palChosenV || 0,
      timeTravelH: res.extras.aiStats?.timeTravelH || 0, timeSearchH: res.extras.aiStats?.timeSearchH || 0, timePickH: res.extras.aiStats?.timePickH || 0, timeSetupH: res.extras.aiStats?.timeSetupH || 0, timeSortH: res.extras.aiStats?.timeSortH || 0,
      review: res.extras.review ? { proposed: res.extras.review.proposed, approved: res.extras.review.approved, rejected: res.extras.review.rejected, expired: res.extras.review.expired, superseded: res.extras.review.superseded || 0, autoApproved: res.extras.review.autoApproved || 0, pending: res.extras.review.pending || 0, errApprovedBad: res.extras.review.errApprovedBad || 0, errRejectedGood: res.extras.review.errRejectedGood || 0, discretionaryRejected: res.extras.review.discretionaryRejected || 0, absentDays: res.extras.review.absentDays || 0, workdays: res.extras.review.workdays || 0 } : null },
    // log rozhodnutí len z prvého opakovania, len lokálne (CSV v prehliadači, nikdy do exportu)
    decisions: job.seed === 1 ? res.decisions : null,
    // história pred obdobím, z ktorej sa AI učí (len lokálne; ukazuje rozdelenie učenie / test)
    hist: { from: res.extras.histFrom, days: res.extras.histDays },
    layoutExtended: res.extras.layoutExtended, aisles: res.extras.aisles,
    // pre animáciu: denné km a vychystané riadky (bez dátumov a bez položiek)
    spark: D.map(d => [Math.round(d.travelM), d.linesShipped]),
    ms: res.extras.runtimeMs,
    // EÚ predpisy: stačí jedno opakovanie na režim (texty obsahujú čísla len pre firmu, export nesie iba stav)
    compliance: job.seed === 1 ? companyCompliance(site, res, job.params) : null,
    ctx: { costRatio: site.costRatio, hasPrices: site.cfg.hasPrices, priceIsCost: site.priceIsCost, stockAtCost: !!site.stockAtCost },
  };
}

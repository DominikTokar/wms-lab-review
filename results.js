// Výpočet výsledkov z behov (bez DOM), aby sa dal testovať aj v Node (scripts/test-web.js).
import { comparePair, PAIRS, MODES, moneyCompare } from './stats.js';
import { badgeOf, parseNum, KPI_INPUTS, defaultOf } from './company.js';
import { withDeclarations, REG_HIDDEN } from './regulations.js';
import { callsOf } from './aicost.js';
import { aicDefaults, AIC_MODES } from './aicui.js';
import { buildAssumptions, assumptionsHash, aiSummary } from './explain.js';

export const SHADOW_EN = { 'Predpoveď a slotting': 'Forecast and slotting', 'Dávkovanie a trasy': 'Batching and routes', 'Paletizácia': 'Palletising' };
export const SHADOW_SK = { 'Predpoveď a slotting': 'Predpoveď a rozmiestnenie', 'Dávkovanie a trasy': 'Dávkovanie a trasy', 'Paletizácia': 'Paletizácia' };

export function computeResultsPure(S) {
  const runs = S.runs;
  const keys = [...new Set(runs.flatMap(r => Object.keys(r.totals)))].filter(k => runs.some(r => r.totals[k] != null));
  const origin = { ...S.check.origin };
  if (S.calib?.adjusted) for (const k of S.calib.keys) origin[k] = 'calibrated';
  const pairs = PAIRS.map(([a, b]) => ({ a, b, kpis: comparePair(runs, a, b, keys).map(k => ({ ...k, badge: badgeOf(k.key, origin, S.values).badge })).filter(k => k.badge !== 'notModelled') }));
  const notModelled = Object.keys(KPI_INPUTS).filter(k => !keys.includes(k) || badgeOf(k, origin, S.values).badge === 'notModelled')
    .map(k => ({ key: k, reason: badgeOf(k, origin, S.values).reason || (KPI_INPUTS[k].some(x => ['dims', 'prices'].includes(x)) ? 'noData' : 'moduleOff') }));
  // register predpokladov a reprodukovateľnosť (spec 1.4, 3.4)
  const assumptions = buildAssumptions({ values: S.values, origin, sc: S.usedSc, base: S.usedBase, calib: S.calib });
  const hist = runs[0].hist || null;
  // porovnanie simulovaného základu s meraniami firmy (spec 2.3); nič sa neupravuje, len sa ukáže odchýlka
  const b1 = runs.find(r => r.mode === 'baseline' && r.seed === 1);
  const measured = [];
  if (b1?.summary) {
    const wd = Math.max(1, b1.summary.workdays), pk = Math.max(1, b1.summary.pickers || 1);
    const add = (key, sim, unit) => { const m = parseNum(S.values[key]); if (m > 0 && sim != null && isFinite(sim)) measured.push({ key, sim, meas: m, unit, dev: ((sim - m) / m) * 100 }); };
    add('measuredKmDay', (b1.totals.travel ?? null) / (wd * pk), 'km');
    add('measuredLph', b1.money.linesShipped / Math.max(1e-6, b1.money.pickH + b1.money.otH), '');
    add('measuredPalletsDay', b1.totals.pallets != null ? b1.totals.pallets / wd : null, '');
    add('measuredLeadDays', b1.totals.leadDays ?? null, '');
  }
  const mismatch = measured.some(x => Math.abs(x.dev) > 20);
  const PR = ['basePicking', 'baseBatchSize', 'baseRouting', 'baseSlotting', 'baseReplen', 'basePallet'];
  const practice = Object.fromEntries(PR.filter(k => S.usedSc && k in S.usedSc).map(k => [k, { value: S.usedSc[k], chosenByCompany: origin[k] === 'user' }]));
  const repro = { seeds: [...new Set(runs.map(r => r.seed))], assumptionsHash: assumptionsHash(assumptions), defaulted: assumptions.filter(a => a.origin === 'default').map(a => a.key) };
  const ctx = runs[0].ctx;
  const moneyVals = Object.fromEntries(['wage', 'otPremium', 'supWage', 'marginPct', 'holdingPct', 'aiYearly', 'aiOneOff', 'delayPctDay'].map(k => { const x = parseNum(S.values[k]); return [k, x == null || isNaN(x) ? null : x]; }));
  // A8: predvolený náklad meškania (viditeľný predpoklad, dá sa prepísať) a spôsob počítania práce
  if (moneyVals.delayPctDay == null) moneyVals.delayPctDay = defaultOf('delayPctDay');
  moneyVals.labourMode = S.values.labourMode === 'variable' ? 'variable' : 'fixed';
  // peniaze len vtedy, keď firma zadala aspoň jednu sadzbu (nič sa nepočíta za ňu)
  const money = ['wage', 'supWage', 'holdingPct', 'marginPct'].some(k => moneyVals[k] != null) ? moneyCompare(runs, moneyVals, ctx) : { keys: [], coverage: 0, modes: {} };
  // bod 4 revízie: obstoja verdikty, ak je cena meškania 0×, 0,5× alebo 2× zadanej / predvolenej? (z tých istých behov)
  // TODO autor: cenu meškania podložiť literatúrou alebo ju zisťovať od firmy (dotazník C); kým nie je, je to predpoklad autora
  const delayRobust = money.keys?.includes('delay') && moneyVals.delayPctDay > 0 ? [0, 0.5, 1, 2].map(f => {
    const mc = f === 1 ? money : moneyCompare(runs, { ...moneyVals, delayPctDay: moneyVals.delayPctDay * f }, ctx);
    const T = mc.table;
    return { f, d: moneyVals.delayPctDay * f, best: mc.modes.best?.rel?.mean ?? null, hitl: mc.modes.hitl?.rel?.mean ?? null, auto: mc.modes.auto?.rel?.mean ?? null,
      hitlVsAuto: T?.auto?.total && T?.hitl?.total ? ((T.hitl.total - T.auto.total) / Math.abs(T.auto.total)) * 100 : null };
  }) : null;
  // podiel ceny meškania na celkových nákladoch (najvyšší cez režimy) a či ju zadala firma
  const delayShare = money.table ? Math.max(0, ...Object.values(money.table).map(r => (r.total ? (100 * (r.lines.delay || 0)) / r.total : 0))) : null;
  const delayOwn = parseNum(S.values.delayPctDay) != null;
  const sh = runs.filter(r => r.mode === 'shadow' && r.shadow);
  const sh1 = runs.find(r => r.mode === 'shadow' && r.seed === 1 && r.shadow) || sh[0];
  const comps = [...new Set(sh.flatMap(r => r.shadow.switches.map(s => s.component)))];
  const shadow = comps.map(c => {
    const on = sh.filter(r => r.shadow.switches.find(s => s.component === c)?.on).length;
    const sw1 = sh1?.shadow?.switches.find(s => s.component === c);
    return { component: c, componentEn: SHADOW_EN[c] || c, componentSk: SHADOW_SK[c] || c, share: on / Math.max(1, sh.length), on: on / Math.max(1, sh.length) >= 0.5, date: sw1?.date || null, why: sw1?.why || null, checks: sw1?.checks || [], trialDays: sh1?.shadow?.days ?? null };
  });
  const hitl = runs.filter(r => r.mode === 'hitl');
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const hitlRev = hitl.filter(r => r.review?.proposed);
  const unreviewedPct = avg(hitlRev.map(r => (100 * r.review.expired) / r.review.proposed));
  const reviewStats = hitlRev.length ? {
    proposed: avg(hitlRev.map(r => r.review.proposed)),
    reviewedPct: avg(hitlRev.map(r => (100 * (r.review.approved + r.review.rejected)) / r.review.proposed)),
    approvedPct: avg(hitlRev.map(r => (100 * r.review.approved) / r.review.proposed)),
    rejectedPct: avg(hitlRev.map(r => (100 * r.review.rejected) / r.review.proposed)),
    expiredPct: unreviewedPct,
    // bilancia: navrhnuté = schválené + zamietnuté + prepadnuté + nahradené novším + schválené automaticky + čakajúce na konci
    supersededPct: avg(hitlRev.map(r => (100 * (r.review.superseded || 0)) / r.review.proposed)),
    autoPct: avg(hitlRev.map(r => (100 * (r.review.autoApproved || 0)) / r.review.proposed)),
    pendingPct: avg(hitlRev.map(r => (100 * (r.review.pending || 0)) / r.review.proposed)),
    errApprovedBad: avg(hitlRev.map(r => r.review.errApprovedBad || 0)),
    errRejectedGood: avg(hitlRev.map(r => r.review.errRejectedGood || 0)),
    discretionaryRejected: avg(hitlRev.map(r => r.review.discretionaryRejected || 0)),
    absentDays: avg(hitlRev.map(r => r.review.absentDays || 0)),
    workdays: avg(hitlRev.map(r => r.review.workdays || 0)),
  } : null;
  // A2: škodlivé návrhy AI podľa režimu (priemer cez opakovania): koľko ich vzniklo a kto ich zachytil
  const harm = {};
  for (const m of ['hitl', 'auto', 'shadow']) {
    const rs = runs.filter(r => r.mode === m && r.harm);
    if (!rs.length) continue;
    const k = ['proposed', 'caughtBounds', 'caughtSup', 'applied', 'expired', 'superseded', 'outageDays', 'shocks', 'breaks'];
    harm[m] = Object.fromEntries(k.map(x => [x, avg(rs.map(r => r.harm[x] || 0))]));
    harm[m].bySource = Object.fromEntries(['shock', 'cold', 'bad', 'drift', 'model'].map(x => [x, avg(rs.map(r => r.harm.bySource?.[x] || 0))]));
  }
  // A9: skúšobné obdobie tieňa (opakovanie 1) a A10: aktívne zložky predpovede
  const shadowTrial = sh1?.shadow?.trialFrom ? { from: sh1.shadow.trialFrom, to: sh1.shadow.trialTo, days: sh1.shadow.days, inMeasured: !!sh1.shadow.inMeasured } : null;
  const fcRun = runs.find(r => r.seed === 1 && r.forecastInfo);
  const forecastInfo = fcRun ? fcRun.forecastInfo : null;
  const wapeChange = avg(hitl.filter(r => r.wape?.naive).map(r => (r.wape.ai / r.wape.naive - 1) * 100));
  const lateAuc = avg(runs.filter(r => r.lateAuc != null).map(r => r.lateAuc));
  // porovnanie: jednoduché pravidlo „objednávka čaká na tovar = bude meškať“ (bod 27)
  const lateRuleAuc = avg(runs.filter(r => r.lateRuleAuc != null).map(r => r.lateRuleAuc));
  const overload = avg(runs.filter(r => r.mode === 'baseline').map(r => r.overload)) > 0.5;
  const dates = runs[0].dates;
  const series = {};
  for (const m of MODES) {
    const rs = runs.filter(r => r.mode === m);
    series[m] = {};
    for (const k of keys) series[m][k] = dates.map((_, i) => { let s = 0, c = 0; for (const r of rs) { const v = r.series?.[k]?.[i]; if (v != null) { s += v; c++; } } return c ? s / c : null; });
  }
  const chartKeys = pairs[0].kpis.map(k => k.key).filter(k => series.baseline[k]?.some(v => v != null));
  const regs = {};
  for (const m of MODES) { const r = runs.find(x => x.mode === m && x.compliance); if (r) regs[m] = withDeclarations(r.compliance, S.values, m).filter(x => !REG_HIDDEN.has(x.id)); }
  const aiCalls = Object.fromEntries(AIC_MODES.map(m => [m, callsOf(runs, m)]));
  return { harm, shadowTrial, forecastInfo, period: S.period ? { from: S.period.from, to: S.period.to, warmupDays: S.period.warmupDays } : null, practice, measured, mismatch, aiSum: aiSummary(runs, MODES), hist, assumptions, repro, aiCalls, moneyVals, aic: aicDefaults(), regs, regMode: 'hitl', regFilter: 'all', dates, series, chartKeys, chartKpi: chartKeys.includes('travel') ? 'travel' : chartKeys[0], smooth: true, hidden: {}, pairs, notModelled, money, shadow, unreviewedPct, reviewStats, wapeChange, lateAuc, lateRuleAuc, delayRobust, delayShare, delayOwn, overload, seeds: [...new Set(runs.map(r => r.seed))], days: runs[0].money.days, layoutExtended: runs.some(r => r.layoutExtended), tab: 0 };
}
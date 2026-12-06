// Porovnania režimov cez opakovania (semienka): priemer relatívnej zmeny a 95 % interval spoľahlivosti.
// Nahrádza Wilcoxonov test po dňoch, ktorý pri závislých dňoch preceňuje významnosť (Diskusia 2).
import { KPIS } from './src/report.js';

const T95 = [null, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086];
const tq = (df) => (df <= 0 ? null : df < T95.length ? T95[df] : 1.96);
export const KPI_META = Object.fromEntries(KPIS.map(k => [k.key, { better: k.better, unit: k.unit, fmt: k.fmt, control: !!k.control, group: k.group }]));

export const MODES = ['baseline', 'best', 'hitl', 'auto', 'shadow'];
// 'best' = dobrá prax bez AI (spec 2.2): prínos AI sa hlási hlavne oproti nej
export const PAIRS = [['best', 'hitl'], ['best', 'shadow'], ['best', 'auto'], ['baseline', 'best'], ['baseline', 'hitl'], ['baseline', 'shadow'], ['baseline', 'auto'], ['hitl', 'shadow'], ['hitl', 'auto'], ['shadow', 'auto']];

// hranica „bez rozdielu“ (|zmena| v %) a malého základu (jednotky ukazovateľa); predpoklady autora, uvedené v legende a Metodike
export const SAME_PCT = 1, SMALL_BASE = 1;

function ci(xs) {
  const v = xs.filter(x => x != null && isFinite(x));
  const n = v.length;
  if (!n) return null;
  const m = v.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1)) : 0;
  const h = n > 1 ? tq(n - 1) * sd / Math.sqrt(n) : null;
  return { mean: m, lo: h === null ? null : m - h, hi: h === null ? null : m + h, n, sd };
}

// runs: [{mode, seed, totals}] -> porovnanie A -> B pre každý ukazovateľ
export function comparePair(runs, a, b, kpiKeys) {
  const seeds = [...new Set(runs.map(r => r.seed))].sort((p, q) => p - q);
  const get = (mode, seed) => runs.find(r => r.mode === mode && r.seed === seed);
  const out = [];
  for (const key of kpiKeys) {
    const meta = KPI_META[key];
    const rel = [], absA = [], absB = [];
    let zeroBase = 0;
    for (const s of seeds) {
      const ra = get(a, s), rb = get(b, s);
      if (!ra || !rb) continue;
      const va = ra.totals[key], vb = rb.totals[key];
      if (va == null || vb == null) continue;
      absA.push(va); absB.push(vb);
      if (Math.abs(va) < 1e-9) { if (Math.abs(vb) < 1e-9) rel.push(0); else zeroBase++; continue; }
      rel.push(((vb - va) / Math.abs(va)) * 100);
    }
    const c = ci(rel);
    const aMean = absA.length ? absA.reduce((s, x) => s + x, 0) / absA.length : null;
    // bod 29 revízie: ukazovatele sú nezáporné, zmena nemôže byť pod −100 %; percentá (0–100 %) nemôžu prekročiť 100 %
    if (c && c.lo != null) {
      c.lo = Math.max(-100, c.lo);
      if (meta.unit === '%' && aMean > 0) c.hi = Math.min(c.hi, ((100 - aMean) / aMean) * 100);
    }
    // bod 17: pri malom základe (priemer porovnávaného režimu pod 1 jednotkou) sa percentá nehlásia, len absolútna zmena
    const tiny = aMean != null && Math.abs(aMean) < SMALL_BASE && !(meta.unit === '%');
    let verdict = 'unclear';
    if (c) {
      const good = (x) => (meta.better === 'lower' ? x < 0 : x > 0);
      const lo = c.lo ?? c.mean, hi = c.hi ?? c.mean;
      // bod 8: hranica praktickej významnosti |zmena| < 1 % (predpoklad autora); ak interval nezahŕňa nulu, je to „štatisticky odlišné, prakticky zanedbateľné“
      if (Math.abs(c.mean) < SAME_PCT && lo > -SAME_PCT && hi < SAME_PCT) verdict = lo > 0 || hi < 0 ? 'negligible' : 'same';
      else if (lo > 0 || hi < 0) verdict = good(c.mean) ? 'better' : 'worse';
      if (c.n < 3) verdict = verdict === 'same' || verdict === 'negligible' ? verdict : verdict + '?';
    } else if (zeroBase) verdict = 'newFromZero';
    out.push({ key, a, b, rel: c, verdict, tiny, seeds: rel.length, absA: ci(absA), absB: ci(absB), better: meta.better, control: meta.control });
  }
  return out;
}

// ---------------- peniaze ----------------
// Riadky nákladov sa počítajú, len ak firma zadala všetky sadzby, ktoré potrebujú (žiadne predvolené ceny).
// A8 (revízia 2026-11): práca ako platené zmeny alebo odpracované hodiny, náklad meškania na riadok-deň, a každý súčet
// je presne súčet zobrazených riadkov (tabuľka nákladov podľa režimu).
export function crewOf(m) {
  if (!m.productiveH || !m.pickers) return m.pickers || null;
  return Math.min(m.pickers, Math.max(1, Math.ceil(m.workH95 / m.productiveH - 1e-9)));
}
export function costLines(run, money, ctx) {
  const m = run.money, lines = {};
  const num = (k) => (money[k] == null || money[k] === '' || isNaN(money[k]) ? null : Number(money[k]));
  const wage = num('wage'), prem = num('otPremium'), sup = num('supWage'), hold = num('holdingPct'), margin = num('marginPct'), delay = num('delayPctDay');
  const fixed = money.labourMode !== 'variable' && m.workdays != null && m.productiveH;
  if (wage !== null && prem !== null) {
    // platené zmeny: potrebný počet ľudí (95. percentil dennej práce / produktívne hodiny, najviac zadaný počet) x dĺžka zmeny x pracovné dni + nadčasy
    lines.labour = fixed ? crewOf(m) * m.shiftH * m.workdays * wage + m.otH * wage * (1 + prem / 100)
      : (m.pickH + m.relocH + m.countH) * wage + m.otH * wage * (1 + prem / 100);
  }
  if (sup !== null) lines.supervision = m.reviewH * sup;
  let r = ctx.costRatio;
  if (r === null && margin !== null && ctx.hasPrices) r = 1 - margin / 100;
  // zásoba je už v nákupných cenách (stockAtCost), inak sa prepočíta podielom nákupnej a predajnej ceny
  if (hold !== null && (r !== null || ctx.stockAtCost) && ctx.hasPrices) lines.holding = m.stockValueAvg * (ctx.stockAtCost ? 1 : r) * (hold / 100) * (m.days / 365);
  if (ctx.hasPrices) {
    if (ctx.priceIsCost && margin !== null && margin < 100) lines.lostMargin = m.lostValue * (margin / (100 - margin));
    else if (!ctx.priceIsCost && r !== null) lines.lostMargin = m.lostValue * (1 - r);
    // každý deň, keď riadok čaká na tovar: % jeho predajnej hodnoty
    if (delay !== null && m.boValueDays != null) lines.delay = m.boValueDays * (delay / 100) * (ctx.priceIsCost && margin !== null && margin < 100 ? 100 / (100 - margin) : 1);
  }
  const keys = Object.keys(lines);
  return { lines, total: keys.length ? keys.reduce((s, k) => s + lines[k], 0) : null, keys, crew: fixed ? crewOf(m) : null };
}
export const COST_LINES = ['labour', 'supervision', 'holding', 'lostMargin', 'delay'];
// porovnávaný režim pre peniaze: AI sa porovnáva s dobrou praxou, dobrá prax s dnešnou praxou
export const moneyRef = (mode) => (mode === 'best' ? 'baseline' : 'best');

export function moneyCompare(runs, money, ctx) {
  const seeds = [...new Set(runs.map(r => r.seed))];
  const cost = (mode, seed) => { const r = runs.find(x => x.mode === mode && x.seed === seed); return r ? costLines(r, money, ctx) : null; };
  const res = {};
  const probe = runs.find(r => r.mode === 'baseline');
  const keys = probe ? costLines(probe, money, ctx).keys : [];
  if (!keys.length) return { keys, coverage: 0, modes: {}, table: {} };
  // tabuľka: priemer každého riadku za rok (prepočítané z obdobia) a súčet = súčet riadkov
  const table = {};
  for (const mode of MODES) {
    const rs = runs.filter(r => r.mode === mode);
    if (!rs.length) continue;
    const row = Object.fromEntries(keys.map(k => [k, 0]));
    const crews = [];
    for (const r of rs) { const c = costLines(r, money, ctx), f = 365 / Math.max(1, r.money.days); for (const k of keys) row[k] += (c.lines[k] || 0) * f / rs.length; if (c.crew != null) crews.push(c.crew); }
    table[mode] = { lines: row, total: keys.reduce((s, k) => s + row[k], 0), crew: crews.length ? crews.reduce((s, x) => s + x, 0) / crews.length : null, pickers: rs[0].money.pickers ?? null };
  }
  for (const mode of MODES.slice(1)) {
    const ref = moneyRef(mode);
    const rel = [], annual = [];
    for (const s of seeds) {
      const b = cost(ref, s), x = cost(mode, s);
      if (!b || !x || b.total == null) continue;
      rel.push(((x.total - b.total) / Math.abs(b.total)) * 100);
      const days = runs.find(r => r.mode === mode && r.seed === s).money.days;
      annual.push((b.total - x.total) * (365 / Math.max(1, days)));
    }
    const ai = Number(money.aiYearly), one = Number(money.aiOneOff);
    const net = annual.map(v => v - (mode !== 'best' && isFinite(ai) && money.aiYearly !== '' && money.aiYearly != null ? ai : 0));
    const sorted = [...net].sort((p, q) => p - q);
    const pick = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))] : null;
    let payback = null;
    if (mode !== 'best' && money.aiYearly !== '' && money.aiYearly != null && money.aiOneOff !== '' && money.aiOneOff != null && isFinite(one)) {
      const months = (v) => (v > 0 ? (one / v) * 12 : Infinity);
      payback = { p10: months(pick(0.1)), p50: months(pick(0.5)), p90: months(pick(0.9)) }; // P10 = pesimistický odhad úspory
    }
    res[mode] = { ref, rel: ci(rel), annualSaving: ci(annual), net: { p10: pick(0.1), p50: pick(0.5), p90: pick(0.9) }, payback };
  }
  return { keys, coverage: keys.length / COST_LINES.length, modes: res, table, labourMode: money.labourMode === 'variable' ? 'variable' : 'fixed' };
}

export const paybackBand = (months) => (months == null ? null : !isFinite(months) ? 'never' : months < 6 ? '<6m' : months < 12 ? '6-12m' : months < 24 ? '1-2y' : months < 60 ? '2-5y' : '>5y');

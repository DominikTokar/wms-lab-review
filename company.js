// Z dát firmy a formulára zostaví „stránku“ simulátora (rovnaký tvar ako loadSite v src/data.js),
// skontroluje pravidlo prázdneho poľa a určí pôvod každej hodnoty (vlastné údaje / odhad / nemodelované).
import { addDays, daysBetween, weekday } from './src/util.js';
import { resolveScenario, scenarioSchema, GREEK_FALLBACK } from './src/scenario.js';
import { holidaySet } from './holidays.js';
import { FIELDS, FIELD } from './fields.js';

// Revízia 2026-11-24 (WMS_Lab_fix_list): verzia pre firmy porovnáva AI s dobrou praxou spravodlivo.
// Tieto prepínače sú pevné (nie sú vo formulári); laboratórna verzia ich má vypnuté.
export const COMPANY_SC = {
  aiFallback: 'best',        // A1: keď AI nerozhoduje, platí dobrá prax
  shadowBench: 'rule',
  shadowCostGate: true,      // tieň zapína zložku aj podľa nákladov (revízia 2026-11-25)
  aiSsCap: false,
  bestSsSigma: true,         // dobrá prax má rovnaký vzorec poistnej zásoby ako AI (revízia 2026-11-25, bod 5)
  bestConstrained: true,     // dobrá prax má palety s nosnosťou a ergonomické pravidlo (revízia 2026-11-25, bod 6)            // poistná zásoba AI bez stropu pravidla (kritická revízia A2, 2026-11-25)
  aiFromPeriodStart: true,   // A4/A9: AI začína rozhodovať v meranom období
  sameStart: true,           // A4: rovnaké počiatočné rozmiestnenie vo všetkých režimoch
  autoGuardrails: true,      // A3: rovnaké technické hranice aj pre AI samotnú
  abcHysteresis: true,       // A5: periodické ABC s hysterézou
  abcMaxMovePct: 5,          // A5: najviac 5 % SKU na jeden 4-týždňový prepočet (predpoklad autora)
  seasonMinYears: 2,         // A10: ročná sezónnosť až od 2 rokov histórie
  co2Method: 'vehicle',      // A7: emisie podľa vozidla
};
export const SC_DEFAULTS = resolveScenario(COMPANY_SC, GREEK_FALLBACK, {});
const SC_ITEMS = new Map(scenarioSchema(GREEK_FALLBACK, {}).flatMap(g => g.items).map(it => [it.key, it]));
export const defaultOf = (key) => (FIELD[key]?.def !== undefined ? FIELD[key].def : SC_DEFAULTS[key]);
export const limitsOf = (key) => {
  const it = SC_ITEMS.get(key), fd = FIELD[key] || {};
  return { min: fd.min ?? it?.min, max: fd.max ?? it?.max, step: fd.step ?? it?.step };
};

const median = (a) => { const v = a.filter(x => x != null && isFinite(x)).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : null; };

// ----------------------------------------------------------------------------------------------
// settings: { layout, workdays:[0-6], holidays, extraClosed:[], leadDays, kmAvg, modules:{co2On} }
export function buildSite(ds, settings) {
  const has = ds.has;
  const physics = has.physics;
  const fill = { l: median(ds.skus.map(x => x.l)), w: median(ds.skus.map(x => x.w)), h: median(ds.skus.map(x => x.h)), kg: median(ds.skus.map(x => x.weight)), load: median(ds.skus.map(x => x.maxLoad)) };
  const priceIsCost = !has.prices && has.costs;
  const skus = ds.skus.map((x) => {
    const price = has.prices ? (x.price > 0 ? x.price : null) : priceIsCost ? (x.cost > 0 ? x.cost : null) : null;
    let box = null;
    if (physics) {
      const l = x.l || fill.l, w = x.w || fill.w, h = x.h || fill.h, weight = x.weight || fill.kg;
      box = { id: x.code, l, w, h, volL: (l * w * h) / 1000, weight,
        maxLoad: has.loadData ? (x.maxLoad || fill.load) : Infinity, fragile: x.fragile === true, stackable: x.stackable !== false,
        material: 'Cardboard', minT: -99, maxT: 99, origin: 'n/a' };
    }
    // B2: zásoby sa oceňujú nákupnou cenou, ak je v údajoch (inak predajnou)
    const valuePrice = has.prices && has.costs && x.cost > 0 ? x.cost : price;
    return { code: x.code, name: x.name || x.code, category: x.category || '', price, valuePrice, lead: x.lead ?? settings.leadDays, origin: 'n/a', originEU: true,
      casePack: x.casePack > 0 ? x.casePack : 1, box, dpp: false };
  });
  const skuIndex = new Map(skus.map((s, i) => [s.code, i]));
  const byDay = new Map();
  for (const o of ds.orders) {
    if (!byDay.has(o.date)) byDay.set(o.date, []);
    byDay.get(o.date).push({ id: o.id, cust: o.cust || o.id, country: settings.destOn ? o.dest : null, date: o.date, time: settings.timesOn ? o.time : null, lines: o.lines });
  }
  const day0 = ds.dateMin;
  const n = daysBetween(ds.dateMin, ds.dateMax) + 1;
  const demand = skus.map(() => new Float64Array(n));
  for (const o of ds.orders) { const d = daysBetween(day0, o.date); for (const [i, q] of o.lines) demand[i][d] += q; }

  const y0 = Number(ds.dateMin.slice(0, 4)) - 1, y1 = Number(ds.dateMax.slice(0, 4)) + 1;
  const hol = settings.holidays && settings.holidays !== 'none' ? holidaySet(settings.holidays, y0, y1) : new Set();
  for (const d of settings.extraClosed || []) hol.add(d);
  const wds = new Set(settings.workdays);
  const isWorkday = (date) => wds.has(weekday(date)) && !hol.has(date);

  let initialStock = null;
  if (ds.stock) { initialStock = new Float64Array(skus.length); for (const [i, q] of ds.stock) initialStock[i] = q; }

  // podiel nákupnej a predajnej ceny (na ocenenie zásob v nákupných cenách)
  let costRatio = null;
  if (has.prices && has.costs) {
    let c = 0, p = 0;
    ds.skus.forEach((x, i) => { const dem = demand[i].reduce((s, v) => s + v, 0); if (x.price > 0 && x.cost > 0) { c += x.cost * dem; p += x.price * dem; } });
    costRatio = p ? c / p : null;
  } else if (priceIsCost) costRatio = 1;

  const cfg = {
    key: 'company', label: 'Váš sklad', hasPhysics: physics, hasPrices: has.prices || has.costs, hasDestinations: !!settings.destOn && physics,
    hasTimes: !!settings.timesOn, countries: false, synthetic: false, dateMin: ds.dateMin, dateMax: ds.dateMax, minHistoryDays: 28,
    layout: settings.layout, currency: 'EUR', data: 'Údaje firmy (spracované len v tomto prehliadači)',
  };
  return {
    key: 'company', cfg, skus, skuIndex, demand, day0, initialStock, isWorkday, greek: GREEK_FALLBACK,
    ordersOn: (date) => byDay.get(date) || [], orderCount: ds.orders.length,
    kmOf: settings.kmAvg ? () => settings.kmAvg : () => null, costRatio, priceIsCost, stockAtCost: !!(has.costs || priceIsCost),
  };
}

// ----------------------------------------------------------------------------------------------
// Pravidlo prázdneho poľa. values: hodnoty z formulára (reťazce); vracia zoznam chýb a pôvod každej hodnoty.
// B1: tisícky a desatinné miesta v oboch jazykoch: „1 500,5“ (sk), „1,500.5“ (en), „1.500“ (sk tisícky), „1,5“ (sk desatinné).
let numLang = 'sk';
export const setParseLang = (l) => { numLang = l === 'en' ? 'en' : 'sk'; };
export const parseNum = (v) => {
  if (v == null) return null;
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  let s = String(v).trim().replace(/[\s  ']/g, '');
  if (s === '') return null;
  const hasC = s.includes(','), hasD = s.includes('.');
  if (hasC && hasD) {
    // posledný oddeľovač je desatinný, druhý sú tisícky
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (hasC) {
    s = numLang === 'en' && /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : (s.split(',').length === 2 ? s.replace(',', '.') : s.replace(/,/g, ''));
  } else if (hasD && numLang === 'sk' && /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const x = Number(s);
  return isFinite(x) ? x : NaN;
};
const isBlank = (v) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);

export function availability(ds) {
  const h = ds.has;
  return { physics: h.physics, times: h.times, dest: h.dest };
}
export function fieldApplies(fd, ds, values) {
  if (fd.needs) for (const nd of fd.needs.split(',')) if (!availability(ds)[nd]) return false;
  if (fd.ifMissing === 'leadColumn' && ds.coverage.lead >= 0.999) return false;
  if (fd.ifMissing === 'costColumn' && (ds.has.costs || !ds.has.prices)) return false;
  if (fd.onlyWithout === 'stock' && ds.has.stock) return false;
  if (fd.role === 'module' && !values[fd.module]) return false;
  return true;
}

export function checkSetup(values, ds) {
  const missing = [], errors = [], warnings = [], origin = {};
  for (const fd of FIELDS) {
    if (!fieldApplies(fd, ds, values)) {
      origin[fd.key] = fd.role === 'module' || fd.role === 'switch' ? 'off' : fd.ifMissing || fd.onlyWithout ? 'data' : 'off';
      continue;
    }
    const v = values[fd.key];
    if (fd.type === 'bool') { origin[fd.key] = v ? 'on' : 'off'; continue; }
    if (isBlank(v)) {
      if (fd.role === 'required' || fd.role === 'module') missing.push(fd.key);
      origin[fd.key] = fd.role === 'lit' ? 'default' : fd.role === 'money' ? 'notComputed' : 'blank';
      continue;
    }
    origin[fd.key] = 'user';
    if (fd.type === 'num' || fd.type === 'int') {
      const x = parseNum(v);
      const { min, max } = limitsOf(fd.key);
      if (!isFinite(x)) errors.push({ key: fd.key, rule: 'notNumber' });
      else if ((min != null && x < min) || (max != null && x > max)) errors.push({ key: fd.key, rule: 'range', min, max });
      else if (fd.type === 'int' && Math.round(x) !== x) errors.push({ key: fd.key, rule: 'int' });
      else if (fd.plaus && (x < fd.plaus[0] || x > fd.plaus[1])) warnings.push({ key: fd.key, rule: 'plausible', lo: fd.plaus[0], hi: fd.plaus[1] });
    }
    if (fd.key === 'extraClosed') {
      const bad = String(v).split(/[,;\s]+/).filter(Boolean).filter(d => !/^\d{4}-\d{2}-\d{2}$/.test(d));
      if (bad.length) errors.push({ key: fd.key, rule: 'dates', value: bad.slice(0, 3).join(', ') });
    }
  }
  if (values.breakMin !== undefined && values.fatigueEnabled && parseNum(values.breakMin) < 30) warnings.push({ key: 'breakMin', rule: 'zp91' });
  // dáta: pôvod pre ukazovatele
  origin.layout = 'user';
  // bod 21 revízie: bez čísla objednávky sa objednávka odvodí (zákazník + deň), ukazovatele na úrovni objednávky sú odhad
  origin.orderIds = ds.noOrderId ? 'default' : 'data';
  origin.leadData = ds.coverage.lead >= 0.999 ? 'data' : origin.leadDays === 'user' ? (ds.coverage.lead > 0 ? 'data' : 'user') : 'blank';
  origin.stockStart = ds.has.stock ? 'data' : origin.initialCoverDays;
  origin.dims = ds.has.physics ? 'data' : 'off';
  origin.maxLoad = ds.has.physics ? (ds.has.loadData ? 'data' : 'default') : 'off';
  origin.fragile = ds.has.physics ? (ds.coverage.fragile >= 0.8 ? 'data' : 'default') : 'off';
  origin.prices = ds.has.prices || ds.has.costs ? 'data' : 'off';
  return { missing, errors, warnings, origin, ok: !missing.length && !errors.length };
}

// formulár -> nastavenia stránky a vstup scenára
export function toSettings(values, ds) {
  const num = (k) => { const x = parseNum(values[k]); return x == null || isNaN(x) ? null : x; };
  const layout = { aisles: num('aisles'), baysPerSide: num('baysPerSide'), levels: num('levels'), aisleSpacing: num('aisleSpacing') || undefined, bayWidth: num('bayWidth') || undefined,
    depotPos: values.depotPos === 'middle' ? 'middle' : 'corner', crossAisles: Number(values.crossAisles || 0) };
  const extraClosed = String(values.extraClosed || '').split(/[,;\s]+/).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const settings = {
    layout, workdays: values.workdays || [], holidays: values.holidays || 'none', extraClosed, leadDays: num('leadDays') ?? 7,
    kmAvg: values.co2On && ds.has.physics ? num('kmAvg') : null, destOn: ds.has.dest, timesOn: ds.has.times,
  };
  const scInput = {};
  for (const fd of FIELDS) {
    if (!fd.sc || !fieldApplies(fd, ds, values)) continue;
    if (fd.type === 'bool') scInput[fd.key] = !!values[fd.key];
    else if (fd.type === 'select') { const v = values[fd.key] || fd.def; if (v != null && v !== '') scInput[fd.key] = v; }
    else { const x = num(fd.key); if (x !== null) scInput[fd.key] = x; else if (fd.def != null) scInput[fd.key] = fd.def; }
  }
  for (const [k, v] of Object.entries(COMPANY_SC)) if (!(k in scInput)) scInput[k] = v;
  for (const sw of ['multiDrop', 'rackEnabled', 'invEnabled', 'cutoffEnabled', 'fatigueEnabled']) if (!fieldApplies(FIELD[sw], ds, values) || !values[sw]) scInput[sw] = false;
  // tieň podľa nákladov: pomer mzdy vedúceho a skladníka, platené zmeny, príplatok za nadčas (len ak ich firma zadala)
  { const w = num('wage'), sw = num('supWage'), ot = num('otPremium');
    if (w > 0 && sw > 0) scInput.shadowSupRatio = sw / w;
    scInput.shadowLabourFixed = values.labourMode !== 'variable';
    if (ot != null) scInput.shadowOtFactor = 1 + ot / 100;
    const hp = num('holdingPct'), dp = num('delayPctDay');
    if (hp > 0) scInput.shadowHoldPct = hp;
    if (dp != null) scInput.shadowDelayPct = dp;
    if (sw > 0) scInput.shadowSupWage = sw; }
  if (values.calibrated) Object.assign(scInput, values.calibrated);
  const base = {
    pickers: num('pickers'), serviceLevel: Number(values.serviceLevel || defaultOf('serviceLevel')), reviewMin: num('reviewMin') ?? 0,
  };
  return { settings, scInput, base };
}

// ----------------------------------------------------------------------------------------------
// Pôvod ukazovateľov: Z vašich údajov (všetky vstupy od firmy) / Kalibrované / Odhad (aspoň jeden predvolený) / Nemodelované (modul vypnutý / chýbajú údaje).
const PRACTICE_PICK = ['basePicking', 'baseBatchSize', 'baseRouting', 'baseSlotting'];
const LABOUR = [...PRACTICE_PICK, 'pickers', 'productiveH', 'walkSpeed', 'pickBaseS', 'pickPerUnitS', 'tripSetupS', 'sortPerLine', 'layout', 'aisleSpacing', 'bayWidth', 'depotPos', 'crossAisles', 'cartLines', 'maxOtPerDayH', 'weeklyCapH'];
const STOCK = ['baseReplen', 'leadData', 'baselineSafetyDays', 'orderCoverDays', 'stockStart', 'serviceLevel', 'backorderCancelDays'];
export const KPI_INPUTS = {
  fillRate: STOCK, backorders: STOCK, lost: STOCK, stockouts: STOCK, pos: STOCK, stockUnits: STOCK,
  lostValue: [...STOCK, 'prices'], stockValue: [...STOCK, 'prices'],
  leadDays: [...LABOUR, ...STOCK], backlog: [...LABOUR, ...STOCK], pickHours: LABOUR, overtime: LABOUR,
  travel: [...PRACTICE_PICK, 'orderIds', 'layout', 'aisleSpacing', 'bayWidth', 'depotPos', 'crossAisles', 'cartLines'], travelPerLine: [...PRACTICE_PICK, 'orderIds', 'layout', 'aisleSpacing', 'bayWidth', 'depotPos', 'crossAisles', 'cartLines'],
  sortHours: ['sortPerLine'], relocHours: ['relocationS'], reviewHours: ['reviewMin', 'ropS', 'supTimeCvPct', 'supRejectPct', 'supErrorPct', 'supAbsencePct', 'supFatiguePct'],
  pallets: ['basePallet', 'dims', 'orderIds'], util: ['basePallet', 'dims', 'orderIds'], empty: ['basePallet', 'dims', 'orderIds'], ppwr: ['basePallet', 'dims', 'orderIds'], trucks: ['basePallet', 'dims', 'orderIds'], damage: ['basePallet', 'dims', 'maxLoad', 'fragile', 'orderIds'],
  co2: ['dims', 'kmAvg', 'co2Factor'], awkward: ['dims'], teamLifts: ['dims'],
  rehandled: ['stopsPerRoute', 'rehandleS', 'dims'], driverH: ['stopsPerRoute', 'serviceMin', 'rehandleS'], routes: ['stopsPerRoute'],
  rackOver: ['rackCapL1', 'rackCapL2', 'rackCapL3', 'rackCapL4', 'faceM3'],
  pickFails: ['errPerSkuMonth', 'errPer100Lines', 'errMeanUnits'], inaccurate: ['errPerSkuMonth', 'errPer100Lines', 'errMeanUnits'],
  writeOff: ['errPerSkuMonth', 'errPer100Lines', 'errMeanUnits'], countHours: ['countsPerDay', 'countS'],
  onTimeLines: ['cutoffHour', ...LABOUR], onTimeOrders: ['cutoffHour', 'orderIds', ...LABOUR],
  fatigueH: ['fatiguePctPerHour', 'breakAfterH', 'breakMin', 'recoveryPct'], kgGini: ['dims'], kgMax: ['dims'],
};
const KPI_MODULE = { co2: 'co2On', rehandled: 'multiDrop', driverH: 'multiDrop', routes: 'multiDrop', rackOver: 'rackEnabled', pickFails: 'invEnabled', inaccurate: 'invEnabled', writeOff: 'invEnabled', countHours: 'invEnabled', onTimeLines: 'cutoffEnabled', onTimeOrders: 'cutoffEnabled', fatigueH: 'fatigueEnabled', kgGini: 'fatigueEnabled', kgMax: 'fatigueEnabled' };

export function badgeOf(kpiKey, origin, values) {
  const mod = KPI_MODULE[kpiKey];
  if (mod && !values[mod]) return { badge: 'notModelled', reason: 'moduleOff', defaults: [] };
  const ins = KPI_INPUTS[kpiKey] || [];
  const defaults = [];
  let cal = 0;
  for (const k of ins) {
    const o = origin[k] ?? (FIELD[k] ? origin[k] : 'default'); // vstupy bez poľa vo formulári = predvolené
    if (o === 'off' && ['dims', 'prices'].includes(k)) return { badge: 'notModelled', reason: 'noData', defaults: [] };
    if (o === 'calibrated') cal++;
    if (o === undefined || o === 'default' || o === 'blank') defaults.push(k);
  }
  return { badge: defaults.length ? 'estimate' : cal ? 'calibrated' : 'measured', defaults };
}

// navrhované obdobie: história >= 28 dní pred zábehom, zábeh = max lehota + veľkosť objednávky (najviac 60 dní)
export function suggestPeriod(ds, values) {
  const leads = ds.skus.map(x => x.lead).filter(x => x != null);
  const maxLead = Math.max(parseNum(values.leadDays) || 0, ...(leads.length ? [median(leads) * 2] : [0]));
  const warmup = Math.min(60, Math.round(maxLead + (parseNum(values.orderCoverDays) || 30)));
  const total = daysBetween(ds.dateMin, ds.dateMax) + 1;
  let from = addDays(ds.dateMin, 28 + warmup);
  let w = warmup;
  if (daysBetween(from, ds.dateMax) < 56) { w = Math.max(0, Math.min(warmup, total - 28 - 56)); from = addDays(ds.dateMin, 28 + w); }
  return { from, to: ds.dateMax, warmupDays: w, totalDays: total };
}

export function periodProblems(ds, p) {
  const out = [];
  if (!p.from || !p.to || p.from > p.to) out.push('order');
  const start = addDays(p.from, -(p.warmupDays || 0));
  if (daysBetween(ds.dateMin, start) < 28) out.push('history');
  if (p.to > ds.dateMax || p.from < ds.dateMin) out.push('range');
  if (daysBetween(p.from, p.to) + 1 < 28) out.push('short');
  if (daysBetween(p.from, p.to) > 730) out.push('long');
  return out;
}

// Jeden beh simulácie za obdobie. Deterministický: rovnaké vstupy, rovnaký výsledok.
//
// Režimy:
//   baseline  pravidlový WMS (statický bod objednávky, statické ABC, jedna objednávka na jazdu + S-trasa, FFD palety)
//   hitl      ten istý WMS; AI iba NAVRHUJE a simulovaný človek (vedúci zmeny) s obmedzeným časom
//             každý návrh schváli alebo zamietne. Neschválené návrhy nič nemenia.
//   auto      AI mení WMS sama, bez človeka a bez hraníc (ukazuje, čo sa stane bez dohľadu)
//   shadow    AI v tieni (B8): beží potichu vedľa pravidiel a každá zložka sa zapne, až keď počas
//             skúšobného obdobia preukáže zlepšenie; potom rozhoduje podľa nastavenia (človek alebo AI).
//
// Denný cyklus: (AI v pondelok: návrhy) -> posúdenie návrhov človekom -> príjem -> chyby v evidencii a
// inventúrne kontroly -> rušenie starých nevybavených riadkov -> alokácia FIFO -> vychystávanie v rámci
// kapacity (nadčasy podľa smernice o prac. čase, voliteľne únava) -> paletizácia, rozvozové trasy a kamióny
// -> doobjednanie podľa disponibilnej zásoby.
//
// Všetky nastaviteľné hodnoty prichádzajú v params.sc (pozri scenario.js); bez nich platia predvolené.
import { C, EU_2010, ROAD_KM } from './config.js';
import { resolveScenario } from './scenario.js';
import { addDays, daysBetween, weekday, noise, round, Z_FOR, mean } from './util.js';
import { demandWindow } from './demand.js';
import { buildLayout, sShape, largestGap, optimisedRoute, cartLoads, batchTasks } from './layout.js';
import { makePacker } from './packing.js';
import { forecastSku, seasonRatio } from './forecast.js';
import { LateModel, auc } from './latemodel.js';

const roundUp = (x, step) => Math.max(step, Math.ceil(x / step) * step);
const NF = [0, 1, 2].map(d => new Intl.NumberFormat('sk-SK', { maximumFractionDigits: d, minimumFractionDigits: d }));
const num = (x, d = 0) => (x == null || !isFinite(x) ? 'n/a' : NF[d].format(x));
// Vysvetlenie návrhu sa skladá len pre zaznamenané položky (formátovanie čísel je drahé).
// bod 28 revízie: ak predpoveď upravilo nastavenie kvality AI (skreslenie A2 alebo zmiešanie so skutočným dopytom), násobiteľ sa vypíše, aby rovnica sedela
const adjText = (f) => (!f.adj ? '' : `${f.adj.fac != null && f.adj.fac !== 1 ? ` x skreslenie modelu ${f.adj.fac.toFixed(3).replace('.', ',')} = ${num(f.adj.afterFac, 2)}/deň` : ''}${f.adj.skill ? `; zmiešané so skutočným budúcim dopytom ${num(f.adj.real, 2)}/deň v podiele ${num(f.adj.skill * 100)} % (nastavenie presnosti AI)` : ''}`);
const whyText = (c, z, capDays) => `Úroveň ${num(c.f.level, 2)}/deň (priemer 28 dní ${num(c.f.m28, 2)}, 84 dní ${num(c.f.m84, 2)}) x sezóna ${num(c.f.season, 2)} (${c.f.seasonNote}) = ${num(c.f.level * c.f.season, 2)}/deň${adjText(c.f)}${c.f.adj ? ` → predpoveď ${num(c.f.perDay, 2)}/deň` : ''}; lehota ${c.x.s.lead} d; poistná zásoba ${num(z, 2)} x sigma ${num(c.f.sigma, 2)} x odmocnina(${c.x.s.lead})${c.ss < c.ssRaw ? `, obmedzená na ${capDays} dní predpovede (${num(c.ss)} namiesto ${num(c.ssRaw)})` : ''}.${c.t != null ? ` História pred rozhodnutím: ${c.t} dní.` : ''}${c.harmSrc?.length ? ` Zdroj chyby (A2): ${c.harmSrc.join(', ')}.` : ''}`;
const gini = (a) => {
  const v = a.filter(x => x >= 0).sort((p, q) => p - q), n = v.length, s = v.reduce((p, q) => p + q, 0);
  if (n < 2 || !s) return 0;
  let acc = 0;
  v.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
  return acc / (n * s);
};
const hourOf = (t) => (t ? Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60 : null);

export function runSim(site, params, mode) {
  const t0 = Date.now();
  const cfg = site.cfg;
  const K = params.sc || resolveScenario({}, site.greek, cfg.scDefaults);
  // 'best' = dobrá prax bez AI (spec 2.2): klasická optimalizácia, žiadna AI
  const AI = mode !== 'baseline' && mode !== 'best';
  const SHADOW = mode === 'shadow';
  const physics = cfg.hasPhysics;
  const to = params.to;
  // zábeh (warm-up): sklad beží už pred obdobím, ale tieto dni sa do výsledkov nepočítajú
  const warmup = Math.max(0, Math.round(params.warmupDays || 0));
  const from = addDays(params.from, -warmup);
  // pracovné dni: firma môže zadať vlastný kalendár (dni v týždni + sviatky), inak pondelok-piatok
  const isWork = site.isWorkday || ((date) => { const w = weekday(date); return w !== 0 && w !== 6; });
  const z = Z_FOR[params.serviceLevel] ?? 1.6449;
  // bod 5 revízie: týždenný bod objednávky dobrej praxe. Pôvodne dni poistnej zásoby; s bestSsSigma rovnaký vzorec poistnej zásoby
  // ako AI (z · σ · √L, σ z posledných 28 dní), aby rozdiel zásob AI oproti dobrej praxi pochádzal len z predpovede, nie z iného cieľa služby
  const ruleRop = (x, a28, t) => {
    if (!K.bestSsSigma) return Math.ceil(a28 * (x.s.lead + K.baselineSafetyDays));
    let s2 = 0; for (let k = Math.max(0, t - 28); k < t; k++) s2 += ((M[x.i][k] || 0) - a28) ** 2;
    return Math.ceil(a28 * x.s.lead + z * Math.sqrt(s2 / 27) * Math.sqrt(x.s.lead));
  };
  const reviewBudgetS = (params.reviewMin ?? 60) * 60;
  // semienko 1 = pôvodné náhodné kľúče, takže staré behy sa dajú zopakovať
  const seedKey = K.seed === 1 ? '' : `s${K.seed}|`;
  const rnd = (...key) => noise(seedKey + key[0], ...key.slice(1));
  let ordersOn = site.key === 'theoretical' || site.synthOrders ? (d) => site.genDay(d, params.listsPerDay, K.seed) : site.ordersOn;
  const cart = { lines: K.cartLines, volM3: K.cartVolM3, kg: K.cartKg };
  const packer = makePacker({ fragileShare: K.fragileLoadShare / 100, maxH: K.palletMaxH, maxKg: K.palletMaxKg, layering: 'ignore' });
  const packerLifo = makePacker({ fragileShare: K.fragileLoadShare / 100, maxH: K.palletMaxH, maxKg: K.palletMaxKg, layering: 'lifo' });

  // ---------- kto rozhoduje o ktorej zložke (B7 ablácia, B8 tieň) ----------
  const toggles = { forecast: K.aiForecast, slotting: K.aiSlotting, picking: K.aiBatching || K.aiRouting, pallet: K.aiPalletizing, count: K.aiCycleCount, late: K.aiLateRisk };
  const gate = { forecast: false, slotting: false, picking: false, pallet: false, count: false, late: false };
  const gateOf = { forecast: 'forecast', slotting: 'forecast', picking: 'picking', pallet: 'pallet', count: 'picking', late: 'picking' };
  // curDay: aktuálny deň cyklu; aiDown: deň výpadku systému AI (A2)
  let curDay = 0, aiDown = false;
  const compMode = (c) => {
    if (!AI || !toggles[c]) return 'off';
    // A4/A9: počas zábehu AI nerozhoduje (všetky režimy bežia na pravidlách)
    if (K.aiFromPeriodStart && curDay < warmup) return 'off';
    if (aiDown) return 'off';
    if (SHADOW) return gate[gateOf[c]] ? K.shadowThen : 'shadow';
    return mode;
  };
  const HITL_ANY = mode === 'hitl' || (SHADOW && K.shadowThen === 'hitl');
  // dnešná prax skladu (pravidlá bez AI); v režime 'best' pevne dobrá prax
  const BEST = { picking: 'proximity', batch: 4, routing: 'largestGap', slotting: 'periodic', replen: 'periodic', pallet: 'byDest' };
  const TODAY = { picking: K.basePicking || 'single', batch: K.baseBatchSize || 4, routing: K.baseRouting || 'sShape', slotting: K.baseSlotting || 'abc', replen: K.baseReplen || 'fixedRop', pallet: K.basePallet || 'perOrder' };
  // A1: v režimoch s AI platí tam, kde AI nerozhoduje, pravidlo dobrej praxe (porovnáva sa s ňou)
  const FB = K.aiFallback === 'best' && mode !== 'baseline';
  const P = mode === 'best' || (AI && FB) ? BEST : TODAY;
  const shadowAcc = { workdays: 0, pickBase: 0, pickAI: 0, fcAI: [0, 0], fcNaive: [0, 0], palBase: { p: 0, v: 0 }, palAI: { p: 0, v: 0 }, decided: false, switches: [], biasAI: 0, biasB: 0, otH: 0, ropCostAI: 0, ropCostB: 0, ropChanges: 0 };

  // ---------- informácie dostupné pred obdobím (v časovom poradí, bez úniku budúcnosti) ----------
  const histDays = site.key === 'theoretical' || site.synthOrders === 'uniform' ? 90 : Math.min(449, daysBetween(cfg.dateMin, from));
  const avgDays = Math.min(365, histDays);
  const histFrom = addDays(from, -histDays);
  const M = demandWindow(site, histFrom, to, ordersOn);
  const nDays = daysBetween(from, to) + 1;
  const N = site.skus.length;
  const TOTAL = new Float64Array(M[0]?.length || 0);
  for (const row of M) for (let k = 0; k < row.length; k++) TOTAL[k] += row[k];
  const histLines = new Float64Array(N);
  for (let d = histDays - avgDays; d < histDays; d++) for (const o of ordersOn(addDays(histFrom, d))) for (const [i] of o.lines) histLines[i]++;

  // ---------- A2: zdroje chýb AI ----------
  // Udalosti vo svete (výkyvy a zlomy dopytu) platia pre všetky režimy rovnako (rovnaké náhodné kľúče);
  // chyby vstupu a modelu (krátka história, chybné údaje, drift, výpadky) zasahujú len návrhy AI.
  const FAIL = !!K.failEnabled;
  const harm = { proposed: 0, caughtBounds: 0, caughtSup: 0, applied: 0, expired: 0, superseded: 0, outageDays: 0, shocks: 0, breaks: 0, bySource: { shock: 0, cold: 0, bad: 0, drift: 0, model: 0 } };
  const shockDays = FAIL ? new Map() : null; // i -> indexy dní (t) s výkyvom
  if (FAIL && (K.shockPerSkuYear > 0 || (K.breakPerSkuYear > 0 && K.breakDropPct > 0))) {
    const extra = new Map(); // dátum -> umelé objednávky výkyvu
    const brk = new Map(); // i -> dátum zlomu
    const spanYears = nDays / 365;
    for (let i = 0; i < N; i++) {
      const code = site.skus[i].code;
      let tot = 0; for (let d = histDays - avgDays; d < histDays; d++) tot += M[i][d];
      const avg = avgDays ? tot / avgDays : 0;
      if (K.shockPerSkuYear > 0 && avg > 0) {
        for (let w = 0; w * 7 < nDays; w++) {
          if (rnd('shock', code, w) >= K.shockPerSkuYear / 52) continue;
          const day = Math.min(nDays - 1, w * 7 + Math.floor(rnd('shockd', code, w) * 7));
          const date = addDays(from, day);
          const qty = Math.max(site.skus[i].casePack || 1, Math.round(K.shockMult * avg * 7));
          if (!extra.has(date)) extra.set(date, []);
          extra.get(date).push({ id: `SHK${i}-${w}`, cust: `SHK${i}`, country: null, date, time: '09:00', lines: [[i, qty]] });
          if (!shockDays.has(i)) shockDays.set(i, []);
          shockDays.get(i).push(histDays + day);
          harm.shocks++;
        }
      }
      if (K.breakPerSkuYear > 0 && K.breakDropPct > 0 && rnd('break', code) < 1 - Math.exp(-K.breakPerSkuYear * spanYears)) {
        brk.set(i, addDays(from, Math.floor(rnd('breakd', code) * nDays)));
        harm.breaks++;
      }
    }
    const base = ordersOn, memo = new Map();
    ordersOn = (date) => {
      if (memo.has(date)) return memo.get(date);
      let out = base(date);
      if (brk.size && date >= from) {
        out = out.map(o => {
          if (!o.lines.some(([i]) => brk.has(i) && date >= brk.get(i))) return o;
          const lines = o.lines.filter(([i]) => !(brk.has(i) && date >= brk.get(i) && rnd('brk', o.id, i) < K.breakDropPct / 100));
          return { ...o, lines };
        }).filter(o => o.lines.length);
      }
      if (extra.has(date)) out = [...out, ...extra.get(date)];
      memo.set(date, out);
      return out;
    };
    // dopyt pre predpoveď sa prepočíta z upravených objednávok (bez predpočítaného poľa stránky)
    const M2 = demandWindow(Object.assign(Object.create(site), { demand: null }), histFrom, to, ordersOn);
    for (let i = 0; i < N; i++) M[i] = M2[i];
    TOTAL.fill(0);
    for (const row of M) for (let k = 0; k < row.length; k++) TOTAL[k] += row[k];
  }
  // prvý deň s dopytom (na krátku históriu)
  const firstDemand = FAIL ? M.map(row => { for (let k = 0; k < row.length; k++) if (row[k] > 0) return k; return row.length; }) : null;
  // A2: koeficient skreslenia vstupu predpovede AI pre SKU v deň t (1 = bez chyby) a zdroj chyby
  const gauss = (...key) => { const u1 = Math.max(1e-9, rnd(...key, 'g1')), u2 = rnd(...key, 'g2'); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); };
  const aiStartDay = K.aiFromPeriodStart ? warmup : 0;
  const distortion = (x, t, d, date, badWeek) => {
    let fac = 1, mfac = 1; const src = [];
    // prah pripravenosti: vlastná chyba modelu AI navyše k metóde z literatúry (0 = AI predpovedá ako metóda z literatúry)
    if (K.aiErrPct > 0) {
      mfac = Math.exp((K.aiErrPct / 100) * gauss('aierr', x.s.code, date));
      fac *= mfac; if (Math.abs(mfac - 1) >= 0.2) src.push('model');
    }
    if (FAIL && K.coldStartDays > 0 && K.coldStartErrPct > 0 && t - firstDemand[x.i] < K.coldStartDays) {
      const f = Math.exp((K.coldStartErrPct / 100) * gauss('cold', x.s.code, date));
      fac *= f; if (Math.abs(f - 1) >= 0.2) src.push('cold');
    }
    if (badWeek && rnd('badsku', x.s.code, date) < K.badDataSkuPct / 100) {
      const u = rnd('badk', x.s.code, date);
      fac *= u < 1 / 3 ? 2 : u < 2 / 3 ? 0.6 : (x.s.casePack > 1 ? x.s.casePack : 6);
      src.push('bad');
    }
    if (FAIL && K.driftPctPerMonth > 0) {
      const months = Math.max(0, d - aiStartDay) / 30.4;
      const f = Math.max(0.2, 1 + (rnd('drift', x.s.code) < 0.5 ? -1 : 1) * (K.driftPctPerMonth / 100) * months);
      fac *= f; if (Math.abs(f - 1) >= 0.2) src.push('drift');
    }
    return { fac, src, mfac };
  };

  const sk = site.skus.map((s, i) => {
    let tot = 0;
    for (let d = histDays - avgDays; d < histDays; d++) tot += M[i][d];
    const avg = avgDays ? tot / avgDays : 0;
    const cp = s.casePack;
    const ropB = Math.ceil(avg * (s.lead + K.baselineSafetyDays));
    const qB = roundUp(avg * K.orderCoverDays, cp);
    const hu = s.box ? { volM3: s.box.volL / 1000, kg: s.box.weight } : { volM3: 0, kg: 0 };
    // ropFb/qFb: pravidlo, ktoré platí, keď AI pre SKU nerozhoduje (A1); aiOn: platí hodnota od AI; movedDay: posledný presun (A4)
    return { i, s, avg, ropB, qB, rop: ropB, q: qB, ropFb: ropB, qFb: qB, aiOn: false, movedDay: -999, ...hu, onHand: 0, onOrder: 0, owed: 0, lots: [],
      picksFc: avgDays ? histLines[i] / avgDays : 0, season: 1, err: 0, lastCount: -1, lastFail: -999, linesToday: 0 };
  });

  // ---------- počiatočná zásoba (rovnaká vo všetkých režimoch) ----------
  let lotSeq = 0;
  const lotInfo = new Map();
  const newLot = (i, qty, date) => {
    const id = ++lotSeq;
    lotInfo.set(id, { i, received: date, units: 0, customers: new Set(), countries: new Set() });
    sk[i].lots.push({ id, qty });
    sk[i].onHand += qty;
  };
  // odpis zo systému (chyba v evidencii): od najnovších šarží, FIFO poradie ostáva
  const writeOff = (x, qty) => {
    let left = qty;
    while (left > 0 && x.lots.length) {
      const lot = x.lots[x.lots.length - 1];
      const take = Math.min(lot.qty, left);
      lot.qty -= take; left -= take; x.onHand -= take;
      if (!lot.qty) x.lots.pop();
    }
    return qty - left;
  };
  for (const x of sk) {
    const qty = site.initialStock ? Math.max(0, Math.round(site.initialStock[x.i] || 0)) : x.avg > 0 ? roundUp(x.avg * K.initialCoverDays, x.s.casePack) : 0;
    if (qty) newLot(x.i, qty, histFrom);
  }

  // ---------- regály (B3) ----------
  const rackOn = physics && K.rackEnabled;
  const rackCap = [0, K.rackCapL1, K.rackCapL2, K.rackCapL3, K.rackCapL4];
  const faceCartons = (x) => (x.volM3 > 0 ? Math.max(1, Math.floor(K.faceM3 / x.volM3)) : 1);
  const fullFaceKg = (x) => faceCartons(x) * x.kg;
  const faceKg = (x) => Math.min(Math.ceil(Math.max(0, x.onHand + x.err) / x.s.casePack), faceCartons(x)) * x.kg;

  // ---------- slotting ----------
  const L = buildLayout(N, cfg.layout);
  const slotOf = new Array(N);
  const occupant = new Map();
  const assign = (order, aiRules) => {
    // jedna fronta miest na úroveň; vyberie sa najbližšie povolené miesto (pri zhode úroveň 2, 1, 3, 4)
    const pools = [null, [], [], [], []];
    for (const s of L.ranked) pools[s.level].push(s);
    const ptr = [0, 0, 0, 0, 0];
    const rank = { 2: 0, 1: 1, 3: 2, 4: 3 };
    const res = new Array(N);
    for (const i of order) {
      const x = sk[i];
      const heavy = aiRules && physics && x.kg > C.lifting.heavyKg;
      const need = aiRules && rackOn && K.aiRackAware ? fullFaceKg(x) : 0;
      let best = null, lvl = 0;
      for (let l = 1; l <= 4; l++) {
        if (heavy && l > 2) continue;
        if (need && rackCap[l] < need) continue;
        const s = pools[l][ptr[l]];
        if (s && (!best || s.depotDist < best.depotDist || (s.depotDist === best.depotDist && rank[l] < rank[lvl]))) { best = s; lvl = l; }
      }
      if (!best) { // nič povolené: najsilnejšia úroveň s voľným miestom, inak akékoľvek
        const order2 = [1, 2, 3, 4].sort((a, b) => rackCap[b] - rackCap[a]);
        for (const l of order2) if (pools[l][ptr[l]]) { best = pools[l][ptr[l]]; lvl = l; break; }
      }
      ptr[lvl]++;
      res[i] = best;
    }
    return res;
  };
  const baselineOrder = [...sk].sort((p, q) => (cfg.hasPrices ? q.avg * q.s.price - p.avg * p.s.price : q.picksFc - p.picksFc) || (p.s.code < q.s.code ? -1 : 1)).map(x => x.i);
  const abcClass = new Array(N);
  baselineOrder.forEach((i, r) => { abcClass[i] = r < N * 0.2 ? 3 : r < N * 0.5 ? 1.5 : 1; });
  const aiOrder = () => {
    const score = sk.map(x => {
      let s = x.picksFc * (x.season || 1);
      if (physics && s > 0) s = s / Math.sqrt(Math.max(0.001, x.volM3 * 1000)); // index COI
      return s;
    });
    return [...sk].sort((p, q) => score[q.i] - score[p.i] || (p.s.code < q.s.code ? -1 : 1)).map(x => x.i);
  };
  const decisions = [];
  const log = (date, type, ref, text, status = 'info') => { if (decisions.length < 8000) decisions.push({ date, type, ref, text, status }); };

  // Autonómna AI začína s vlastným slottingom; v režime s človekom (a v tieni) začína sklad na základnom ABC
  // a AI musí každú zmenu najprv navrhnúť.
  // A4: pri rovnakom štarte začínajú všetky režimy z rozmiestnenia dnešnej praxe a AI si nové musí vybudovať presunmi
  const slotStartAI = !K.sameStart && compMode('slotting') === 'auto';
  const startRule = K.sameStart ? TODAY.slotting : P.slotting;
  const codeOrder = [...sk].sort((p, q) => (p.s.code < q.s.code ? -1 : 1)).map(x => x.i);
  // počiatočné rozmiestnenie základného ABC (na rozklad úspor chôdze podľa zložky: dávkovanie / trasa / rozmiestnenie)
  const baseSlots = assign(startRule === 'none' ? codeOrder : baselineOrder, false);
  // počet úloh, ktoré AI spracuje (podklad pre odhad ceny AI; po zábehu, okrem úvodného rozmiestnenia)
  const aiCalls = { forecast: 0, slotting: slotStartAI ? 1 : 0, picking: 0, pallets: 0, counts: 0, late: 0 };
  const initial = assign(slotStartAI ? aiOrder() : startRule === 'none' ? codeOrder : baselineOrder, slotStartAI);
  for (let i = 0; i < N; i++) { slotOf[i] = initial[i]; occupant.set(initial[i].id, i); }
  if (slotStartAI) log(from, 'SLOT', 'začiatok', `AI rozmiestnila celý sklad sama podľa očakávaných vychystaní${physics ? ' na objem (COI); kartóny nad 15 kg na úrovniach 1-2' : ''}${rackOn && K.aiRackAware ? '; žiadne miesto nad nosnosť úrovne' : ''}. Základ používa statické ABC podľa ${cfg.hasPrices ? 'tržieb' : 'počtu vychystaní'}.`, 'applied');
  if (mode === 'hitl') log(from, 'SLOT', 'začiatok', `Sklad začína na základnom ABC podľa ${cfg.hasPrices ? 'tržieb' : 'počtu vychystaní'}. Každý presun navrhnutý AI musí schváliť človek.`, 'info');
  if (SHADOW) log(from, 'TIEŇ', 'začiatok', `AI beží v tieni ${K.shadowDays} pracovných dní: zapisuje, čo by urobila, ale WMS beží na pravidlách. Zložka sa zapne, ak je lepšia aspoň o ${num(K.shadowMinGainPct, 1)} %; potom rozhoduje ${K.shadowThen === 'hitl' ? 'AI so schválením človekom' : 'AI sama'}.`, 'info');

  // ---------- stav ----------
  const pos = [];
  let backorders = [];
  const pending = new Map();
  const daily = [];
  const lead = { sum: 0, n: 0 };
  let weekHours = 0;
  const fcAcc = { ai: [0, 0], naive: [0, 0] };
  let fallbackCount = 0;
  const review = { proposed: 0, approved: 0, rejected: 0, expired: 0, superseded: 0, plansApproved: 0, plansRejected: 0, plansUnreviewed: 0, autoApproved: 0,
    errApprovedBad: 0, errRejectedGood: 0, discretionaryRejected: 0, absentDays: 0, workdays: 0,
    byType: { ROP: { p: 0, a: 0, r: 0, e: 0, auto: 0 }, SLOT: { p: 0, a: 0, r: 0, e: 0, auto: 0 } }, hours: 0 };
  let queue = []; // návrhy čakajúce na človeka
  let movedThisWeek = 0;
  let periodicWeek = 0;
  // súhrn rozhodnutí AI (spec 1.5), rozklad úspor (spec 5) a zložky času vychystávania (spec 6): cestovanie, hľadanie/zastavenie, samotný odber, príprava jazdy, triedenie
  const aiStats = { ropChanges: 0, ropRelSum: 0, ropSignedSum: 0, ropValBase: 0, ropValAi: 0, cfSingleS: 0, cfBatchS: 0, cfOptBaseSlot: 0, cfActual: 0, palBaseP: 0, palChosenP: 0, palBaseV: 0, palChosenV: 0,
    timeTravelH: 0, timeSearchH: 0, timePickH: 0, timeSetupH: 0, timeSortH: 0 };
  // A13: zmena bodu objednávky oproti referenčnému pravidlu, absolútna aj so znamienkom, a hodnotovo vážená (cena x bod)
  const ropStat = (x, rop) => {
    if (rop !== x.rop && d0ok()) {
      const ref = FB ? x.ropFb : x.ropB, pr = x.s.price || 1;
      aiStats.ropChanges++; aiStats.ropRelSum += Math.abs(rop - x.ropB) / Math.max(1, x.ropB);
      aiStats.ropSignedSum += (rop - ref) / Math.max(1, ref); aiStats.ropValBase += ref * pr; aiStats.ropValAi += rop * pr;
    }
  };
  const d0ok = () => curDay >= warmup;
  const abcNow = new Array(N);
  baselineOrder.forEach((i, r) => { abcNow[i] = r < N * 0.2 ? 3 : r < N * 0.5 ? 2 : 1; });
  const abcPrev = abcNow.slice(); // trieda z predošlého prepočtu (A5 hysteréza)
  const startSig = {};
  const fcInfo = { weeks: 0, seasonWeeks: 0, histMin: null, histMax: null, minYears: K.seasonMinYears };
  const invOn = K.invEnabled;
  const cutOn = K.cutoffEnabled && cfg.hasTimes;
  const late = { model: cutOn ? new LateModel() : null, preds: [], rulePreds: [], due: 0, onTime: 0, linesLate: 0, linesOnTime: 0 };
  // A11: objednávka je vybavená, keď nemá ani čakajúce vychystanie, ani riadky čakajúce na tovar; každá sa hodnotí raz
  const dueOpen = new Map(); // orderId -> { due, feat, p } (ešte neohodnotené)
  const boCount = new Map(); // orderId -> počet riadkov čakajúcich na tovar
  const boDec = (id) => { const n = (boCount.get(id) || 0) - 1; if (n > 0) boCount.set(id, n); else boCount.delete(id); };
  const fatOn = K.fatigueEnabled;
  const multiOn = physics && K.multiDrop && cfg.hasDestinations;

  const nextWorkday = (date) => { let d = addDays(date, 1); for (let k = 0; k < 14 && !isWork(d); k++) d = addDays(d, 1); return d; };
  const dueOf = (o) => {
    if (!cutOn) return null;
    const wd = weekday(o.date);
    const h = hourOf(o.time);
    if (!isWork(o.date)) return nextWorkday(o.date);
    return h !== null && h < K.cutoffHour ? o.date : nextWorkday(o.date);
  };

  const allocate = (i, need, orderId, cust, country, m) => {
    const x = sk[i];
    let got = 0;
    const alloc = [];
    const physBefore = Math.max(0, x.onHand + x.err);
    while (got < need && x.lots.length) {
      const lot = x.lots[0];
      const take = Math.min(lot.qty, need - got);
      lot.qty -= take; got += take; alloc.push([lot.id, take]);
      const li = lotInfo.get(lot.id);
      li.units += take; li.customers.add(cust); if (country) li.countries.add(country);
      if (!lot.qty) x.lots.shift();
    }
    x.onHand -= got;
    // B5: systém pridelil viac, ako fyzicky je na mieste -> výpadok pri vychystaní, záznam sa opraví
    if (invOn && got > physBefore) {
      const short = got - physBefore;
      got = physBefore;
      let trim = short;
      for (let k = alloc.length - 1; k >= 0 && trim > 0; k--) { const t = Math.min(alloc[k][1], trim); alloc[k][1] -= t; trim -= t; lotInfo.get(alloc[k][0]).units -= t; }
      const ghost = x.onHand; // zvyšok v systéme fyzicky neexistuje
      writeOff(x, ghost);
      if (m) { m.pickFails++; m.writeOffUnits += short + ghost; }
      x.err = 0; x.lastFail = m.dayIdx; x.lastCount = m.dayIdx;
    }
    return { got, alloc };
  };
  const addToTask = (o, i, units, alloc) => {
    let t = pending.get(o.orderId);
    if (!t) {
      t = { orderId: o.orderId, date: o.date, time: o.time, due: o.due, cust: o.cust, country: o.country, lines: [], feat: null, p: null, labelled: false };
      pending.set(o.orderId, t);
    }
    const x = sk[i];
    const hu = physics ? Math.ceil(units / x.s.casePack) : 0;
    t.lines.push({ i, units, hu, alloc, volM3: hu * x.volM3, kg: hu * x.kg, slot: null });
    x.linesToday++;
  };
  const pickSeconds = (ln) => {
    const x = sk[ln.i];
    if (!physics) return Math.min(C.pickTime.maxLineS, K.pickBaseS + K.pickPerUnitS * ln.units);
    const per = K.pickPerCaseS + K.pickPerKgS * x.kg;
    return K.pickBaseS + ln.hu * per * (x.kg > C.lifting.teamLiftKg ? 2 : 1);
  };
  const swapSlots = (i, j, cur, tgt) => {
    sk[i].movedDay = curDay; if (j !== undefined) sk[j].movedDay = curDay;
    slotOf[i] = tgt; occupant.set(tgt.id, i);
    if (j !== undefined) { slotOf[j] = cur; occupant.set(cur.id, j); }
    else occupant.delete(cur.id);
  };
  const reviewOrder = (a, b) => {
    if (K.reviewOrder === 'oldest') return a.created < b.created ? -1 : a.created > b.created ? 1 : b.impact - a.impact;
    if (K.reviewOrder === 'random') return a.rk - b.rk;
    return b.impact - a.impact;
  };

  // ================= denný cyklus =================
  for (let d = 0; d < nDays; d++) {
    const date = addDays(from, d);
    curDay = d;
    // podpis rozmiestnenia (a zásoby) na začiatku simulácie a prvého meraného dňa (test rovnakého štartu, A4)
    if (d === 0 || d === warmup) {
      let h = 2166136261;
      const mix = (v) => { const s = String(v); for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); };
      for (let i = 0; i < N; i++) mix(slotOf[i].id);
      const lay = (h >>> 0).toString(16);
      for (let i = 0; i < N; i++) mix(sk[i].onHand);
      startSig[d === 0 ? 'sim' : 'measured'] = { layout: lay, layoutStock: (h >>> 0).toString(16) };
    }
    const t = histDays + d;
    const wd = weekday(date);
    const workday = isWork(date);
    // A2: výpadok systému AI v tento deň (len režimy s AI; pravidlá bežia ďalej)
    aiDown = FAIL && AI && K.outagePct > 0 && workday && rnd('outage', date) < K.outagePct / 100;
    if (aiDown && d >= warmup) harm.outageDays++;
    if (wd === 1 || d === 0) { weekHours = 0; movedThisWeek = 0; }
    const m = { date, dayIdx: d, orders: 0, lines: 0, units: 0, linesFilled: 0, unitsShipped: 0, linesShipped: 0, valueShipped: 0,
      lostUnits: 0, lostValue: 0, lostLines: 0, travelM: 0, trips: 0, pickH: 0, otH: 0, relocH: 0, sortH: 0, moves: 0, reviewH: 0,
      pallets: 0, palletUtil: 0, palletEmpty: 0, ppwrOver: 0, crush: 0, fragileUnder: 0, stackUnder: 0, overweight: 0, oversize: 0,
      teamLifts: 0, awkwardLifts: 0, trucks: 0, truckFill: 0, tkm: 0, co2: 0, exportDecl: 0, importDecl: 0, pos: 0, dppUnits: 0,
      leadDays: null, leadSum: 0, leadN: 0, packMs: 0,
      pickFails: 0, writeOffUnits: 0, countH: 0, counts: 0, inaccurateSkus: 0, activeSkus: 0,
      rackOver: 0, rackOverKg: 0, routes: 0, stops: 0, rehandled: 0, driverH: 0,
      dueLines: 0, onTimeLines: 0, dueOrders: 0, onTimeOrders: 0, fatigueExtraH: 0, kgMaxPicker: 0, kgGini: 0, fatigueAvg: 0,
      parcels: 0, parcelKg: 0, boValue: 0, vehKm: 0, fuelL: 0 };
    for (const x of sk) x.linesToday = 0;

    // ----- AI v pondelok: predpoveď, body objednávky, slotting (návrhy alebo priame zmeny) -----
    const ropMode = compMode('forecast'), slotMode = compMode('slotting');
    // A1: týždenný bod objednávky dobrej praxe (priemer 28 dní) sa počíta vždy; platí pre SKU, kde AI nerozhoduje
    if (FB && (wd === 1 || d === 0)) {
      for (const x of sk) {
        let u = 0; for (let k = Math.max(0, t - 28); k < t; k++) u += M[x.i][k] || 0;
        const a28 = u / 28;
        if (a28 > 0) { x.ropFb = ruleRop(x, a28, t); x.qFb = roundUp(a28 * K.orderCoverDays, x.s.casePack); }
      }
      if (ropMode === 'off' || ropMode === 'shadow') for (const x of sk) x.aiOn = false;
    }
    if (AI && (wd === 1 || d === 0) && (ropMode !== 'off' || slotMode !== 'off')) {
      const badWeek = FAIL && K.badDataPct > 0 && rnd('bad', date) < 1 - Math.pow(1 - K.badDataPct / 100, 5);
      const noSeason = K.seasonMinYears > 0 && t < 365 * K.seasonMinYears;
      if (d >= warmup) { fcInfo.weeks++; if (!noSeason) fcInfo.seasonWeeks++; if (fcInfo.histMin == null) fcInfo.histMin = t; fcInfo.histMax = t; }
      const globalRatio = new Map();
      const gr = (h) => {
        if (!globalRatio.has(h)) { const r = seasonRatio(TOTAL, t, h); globalRatio.set(h, r && r.ratio !== null ? Math.min(3, Math.max(0.5, r.ratio)) : 1); }
        return globalRatio.get(h);
      };
      const changes = [];
      let weekFallback = 0;
      for (const x of sk) {
        const f0 = forecastSku(M[x.i], t, x.s.lead + 7, noSeason ? 1 : gr(x.s.lead + 7), { noSeason });
        x.season = f0 ? f0.season : 1;
        if (f0) {
          let lines28 = 0;
          for (let k = Math.max(0, t - 28); k < t; k++) if (M[x.i][k] > 0) lines28++;
          x.picksFc = lines28 / 28;
        }
        if (!f0 || f0.zeroShare > 0.95 || f0.perDay <= 0) { weekFallback++; if (FB) x.aiOn = false; continue; }
        // A2: skreslený vstup alebo model (krátka história, chybné údaje, drift) mení predpoveď, z ktorej AI navrhuje
        const dist = FAIL || K.aiErrPct > 0 ? distortion(x, t, d, date, badWeek) : null;
        let f = dist && dist.fac !== 1 ? { ...f0, perDay: f0.perDay * dist.fac, sigma: f0.sigma * dist.fac, adj: { fac: dist.fac, afterFac: f0.perDay * dist.fac } } : f0;
        // prah pripravenosti, AI lepšia ako metóda z literatúry (aiErrPct < 0): predpoveď sa zmieša so skutočným budúcim dopytom
        // v podiele s (technika „oracle blend“ na nastavenie presnosti; nie je to predpoveď, ktorú by sklad mal k dispozícii)
        const skill = K.aiErrPct < 0 ? Math.min(0.95, -K.aiErrPct / 100) : 0;
        if (skill > 0) {
          const H = x.s.lead + 7, end = Math.min(t + H, M[x.i].length);
          let A = 0; for (let k = t; k < end; k++) A += M[x.i][k];
          if (end > t) f = { ...f, perDay: (1 - skill) * f.perDay + skill * (A / (end - t)), sigma: f.sigma * (1 - skill), adj: { ...(f.adj || {}), skill, real: A / (end - t) } };
        }
        const ssRaw = z * f.sigma * Math.sqrt(x.s.lead);
        // revízia 2026-11-25 (A2 kritickej revízie): strop poistnej zásoby AI na úrovni pravidla AI znevýhodňoval; firmy ho majú vypnutý
        const ss = K.aiSsCap === false ? ssRaw : Math.min(ssRaw, f.perDay * K.baselineSafetyDays);
        const rop = Math.ceil(f.perDay * x.s.lead + ss);
        const q = roundUp(f.perDay * K.orderCoverDays, x.s.casePack);
        // hranice sa merajú od pravidla, ktoré by inak platilo (A1: dobrá prax, inak pevný bod)
        const ref = FB ? x.ropFb : x.ropB;
        const ratio = ref > 0 ? rop / ref : null;
        const src = dist ? [...dist.src] : [];
        // výkyv dopytu za posledných 28 dní: AI ho berie ako trvalý rast (vedúci vie, že išlo o akciu)
        if (FAIL && shockDays.has(x.i) && rop > x.rop && shockDays.get(x.i).some(k => k < t && k >= t - 28)) src.push('shock');
        changes.push({ x, rop, q, ratio, f, ss, ssRaw, t, harm: src.length > 0, harmSrc: src, impact: Math.abs(rop - x.rop) * (x.s.price || 1) });
        // tieň podľa nákladov: bod objednávky AI aj pravidla ocenený na skutočnom dopyte počas dodacej lehoty (prebytok = držanie týždňa, nedostatok = čakanie počas lehoty)
        if (SHADOW && !gate.forecast && K.shadowCostGate && K.shadowHoldPct > 0 && t + x.s.lead <= M[x.i].length) {
          let DL = 0; for (let k = t; k < t + x.s.lead; k++) DL += M[x.i][k];
          const pr = x.s.price || 0, hW = K.shadowHoldPct / 100 / 52, pS = (K.shadowDelayPct / 100) * x.s.lead;
          const cost = (r) => pr * (Math.max(0, r - DL) * hW + Math.max(0, DL - r) * pS);
          const ref = FB ? x.ropFb : x.ropB;
          shadowAcc.ropCostAI += cost(rop); shadowAcc.ropCostB += cost(ref);
          if (rop !== x.rop) shadowAcc.ropChanges++;
        }
        if (t + 7 <= M[x.i].length) {
          let A = 0;
          for (let k = t; k < t + 7; k++) A += M[x.i][k];
          const f7 = forecastSku(M[x.i], t, 7, noSeason ? 1 : gr(7), { noSeason });
          const eAI = Math.abs(A - ((1 - skill) * f7.perDay * (dist ? dist.mfac : 1) * 7 + skill * A)), eN = Math.abs(A - x.avg * 7);
          fcAcc.ai[0] += eAI; fcAcc.ai[1] += A;
          fcAcc.naive[0] += eN; fcAcc.naive[1] += A;
          if (SHADOW && !gate.forecast) {
            // porovnanie tieňa: pravidlo, ktoré AI nahrádza (priemer 28 dní ako dobrá prax), alebo pôvodne priemer histórie
            let eB = eN;
            if (K.shadowBench === 'rule') { let u = 0; for (let k = Math.max(0, t - 28); k < t; k++) u += M[x.i][k] || 0; eB = Math.abs(A - (u / 28) * 7); }
            shadowAcc.fcAI[0] += eAI; shadowAcc.fcAI[1] += A; shadowAcc.fcNaive[0] += eB; shadowAcc.fcNaive[1] += A;
            // systematické skreslenie (súčet predpoveď − skutočnosť): AI aj porovnanie
            const fAI7 = (1 - skill) * f7.perDay * (dist ? dist.mfac : 1) * 7 + skill * A;
            let fB7 = x.avg * 7;
            if (K.shadowBench === 'rule') { let u = 0; for (let k = Math.max(0, t - 28); k < t; k++) u += M[x.i][k] || 0; fB7 = (u / 28) * 7; }
            shadowAcc.biasAI += fAI7 - A; shadowAcc.biasB += fB7 - A;
          }
        }
      }
      fallbackCount += weekFallback;
      if (ropMode !== 'off' && d >= warmup) aiCalls.forecast += changes.length;
      changes.sort((a, b) => b.impact - a.impact);
      const harmCount = (c, what) => { if (c.harm && d >= warmup) { harm[what]++; if (what === 'proposed') for (const s of c.harmSrc) harm.bySource[s]++; } };
      if (ropMode === 'auto' && K.autoGuardrails) {
        // A3: AI sama s rovnakými technickými hranicami ako AI + WMS (minimálna zmena, 1/3x–3x pravidla); človek chýba
        let blocked = 0, applied = 0;
        for (const c of changes) {
          const rel = Math.abs(c.rop - c.x.rop) / Math.max(1, c.x.rop);
          if (rel < K.minRopChangePct / 100 && c.q === c.x.q) continue;
          harmCount(c, 'proposed');
          if (c.ratio !== null && (c.ratio > K.ropMaxRatio || c.ratio < 1 / K.ropMaxRatio)) { blocked++; harmCount(c, 'caughtBounds'); continue; }
          harmCount(c, 'applied');
          ropStat(c.x, c.rop); c.x.rop = c.rop; c.x.q = c.q; c.x.aiOn = true; applied++;
        }
        log(date, 'ROP', 'týždeň', `AI zmenila ${applied} bodov objednávky bez schválenia; ${blocked} návrhov mimo hraníc ${num(1 / K.ropMaxRatio, 2)}x–${num(K.ropMaxRatio, 1)}x pravidla systém zablokoval (rovnaké technické hranice ako v režime AI + WMS). ${weekFallback} SKU ostalo na pravidle.`, 'applied');
      } else if (ropMode === 'auto') {
        for (const c of changes) { harmCount(c, 'proposed'); harmCount(c, 'applied'); ropStat(c.x, c.rop); c.x.rop = c.rop; c.x.q = c.q; c.x.aiOn = true; }
        for (const c of changes.slice(0, 10)) log(date, 'ROP', c.x.s.code, `Bod objednávky ${c.x.ropB} -> ${c.rop} (dávka ${c.x.qB} -> ${c.q}) zmenený bez schválenia${c.ratio !== null && (c.ratio > K.ropMaxRatio || c.ratio < 1 / K.ropMaxRatio) ? ` (${num(c.ratio, 1)}x základu, mimo hraníc, ktoré by človek zamietol)` : ''}. ${whyText(c, z, K.baselineSafetyDays)}`, 'applied');
        log(date, 'FALLBACK', 'týždeň', `${weekFallback} SKU ponechalo základné pravidlo: menej ako 28 dní histórie, viac ako 95 % dní bez dopytu alebo žiadny nedávny dopyt.`);
      } else if (ropMode === 'hitl') {
        // návrhy pre človeka; starší nevybavený návrh pre tú istú SKU nahradí nový
        const fresh = new Set();
        let n = 0, autoN = 0;
        for (const c of changes) {
          const rel = Math.abs(c.rop - c.x.rop) / Math.max(1, c.x.rop);
          if (rel < K.minRopChangePct / 100 && c.q === c.x.q) continue;
          // B1 odstupňované schvaľovanie: malá zmena v hraniciach sa uplatní bez človeka (so záznamom)
          const inBounds = c.ratio === null || (c.ratio <= K.ropMaxRatio && c.ratio >= 1 / K.ropMaxRatio);
          harmCount(c, 'proposed');
          if (K.autoApprovePct > 0 && rel <= K.autoApprovePct / 100 && inBounds) {
            harmCount(c, 'applied');
            ropStat(c.x, c.rop); c.x.rop = c.rop; c.x.q = c.q; c.x.aiOn = true; autoN++;
            continue;
          }
          fresh.add(c.x.i);
          queue.push({ type: 'ROP', created: date, waited: 0, impact: c.impact, rk: rnd('rk', c.x.s.code, date), i: c.x.i, rop: c.rop, q: c.q, ratio: c.ratio, c, harm: c.harm, measured: d >= warmup });
          n++;
        }
        const before = queue.length;
        queue = queue.filter(p => { const drop = p.type === 'ROP' && p.created !== date && fresh.has(p.i); if (drop && p.harm && p.measured) harm.superseded++; return !drop; });
        review.superseded += before - queue.length;
        review.proposed += n + autoN; review.byType.ROP.p += n + autoN;
        review.autoApproved += autoN; review.byType.ROP.auto += autoN;
        log(date, 'NÁVRH', 'týždeň', `AI navrhla ${n} zmien bodu objednávky (len zmeny o viac ako ${num(K.minRopChangePct)} %); ${weekFallback} SKU bez návrhu (málo dát alebo občasný dopyt).${autoN ? ` ${autoN} malých zmien (do ${num(K.autoApprovePct)} %, v hraniciach) uplatnil systém automaticky.` : ''} Návrhy čakajú na schválenie.`);
      } else if (ropMode === 'shadow' && d === 0) {
        log(date, 'TIEŇ', 'predpoveď', 'Predpoveď beží v tieni: body objednávky ostávajú na pravidle, meria sa len presnosť (WAPE) oproti statickému priemeru.');
      }

      if ((d > 0 || slotMode === 'hitl' || K.sameStart) && (slotMode === 'auto' || slotMode === 'hitl')) {
        const want = assign(aiOrder(), true);
        if (d >= warmup) aiCalls.slotting++;
        const cand = [];
        for (let i = 0; i < N; i++) {
          const cur = slotOf[i], tgt = want[i];
          if (cur.id === tgt.id) continue;
          const j = occupant.get(tgt.id);
          const picksI = sk[i].picksFc * 5, picksJ = j !== undefined ? sk[j].picksFc * 5 : 0;
          const gain = picksI * (cur.depotDist - tgt.depotDist) + picksJ * (tgt.depotDist - cur.depotDist);
          const costM = (j !== undefined ? 2 : 1) * K.relocationS * K.walkSpeed;
          if (physics && j !== undefined && sk[j].kg > C.lifting.heavyKg && cur.level > 2) continue;
          if (rackOn && K.aiRackAware && j !== undefined && fullFaceKg(sk[j]) > rackCap[cur.level]) continue;
          // ergonómia a nosnosť: ťažký kartón z úrovne 3-4 dole alebo SKU z preťaženej úrovne sa navrhuje vždy
          // (bezpečnosť má prednosť pred úsporou chôdze)
          const ergo = (physics && sk[i].kg > C.lifting.heavyKg && cur.level > 2 && tgt.level <= 2)
            || (rackOn && K.aiRackAware && fullFaceKg(sk[i]) > rackCap[cur.level] && fullFaceKg(sk[i]) <= rackCap[tgt.level]);
          if (gain > costM || ergo) cand.push({ i, j, tgt, cur, gain, ergo });
        }
        cand.sort((a, b) => (b.ergo - a.ergo) || b.gain - a.gain);
        if (slotMode === 'auto') {
          const moved = new Set();
          let moves = 0, gainSum = 0;
          // A3: s technickými hranicami platí aj pre AI samotnú týždenný limit presunov
          const cap = K.autoGuardrails ? Math.max(1, Math.floor(N * K.slotMovesPct / 100)) - movedThisWeek : Infinity;
          for (const c of cand) {
            if (moved.has(c.i) || (c.j !== undefined && moved.has(c.j))) continue;
            if (slotOf[c.i].id !== c.cur.id || occupant.get(c.tgt.id) !== c.j) continue;
            if (moves + (c.j !== undefined ? 2 : 1) > cap) continue;
            swapSlots(c.i, c.j, c.cur, c.tgt);
            moved.add(c.i); moves++; gainSum += c.gain;
            if (c.j !== undefined) { moved.add(c.j); moves++; }
          }
          movedThisWeek += moves;
          m.moves += moves; m.relocH += moves * K.relocationS / 3600;
          if (moves) log(date, 'SLOT', 'týždeň', `AI presunula ${moves} SKU bez schválenia${K.autoGuardrails ? ` (týždenný limit ${num(K.slotMovesPct, 1)} % SKU)` : ' a bez týždenného limitu'} (očakávaná úspora ${num(gainSum)} m chôdze za týždeň, ${num(moves * K.relocationS / 3600, 1)} h práce na presuny, ktoré chýbajú pri vychystávaní).`, 'applied');
        } else {
          // starý zoznam presunov nahradí nový; neposúdené presuny sa počítajú ako nahradené (bilancia návrhov sedí)
          const beforeSlot = queue.length;
          queue = queue.filter(p => { const drop = p.type === 'SLOT'; if (drop && p.harm && p.measured) harm.superseded++; return !drop; });
          review.superseded += beforeSlot - queue.length; review.byType.SLOT.s = (review.byType.SLOT.s || 0) + beforeSlot - queue.length;
          for (const c of cand) queue.push({ type: 'SLOT', created: date, waited: 0, impact: c.ergo ? 1e9 + c.gain : c.gain, rk: rnd('rk', c.i, date), ...c });
          review.proposed += cand.length; review.byType.SLOT.p += cand.length;
          const ergoN = cand.filter(c => c.ergo).length;
          if (cand.length) log(date, 'NÁVRH', 'týždeň', `AI navrhla ${cand.length} presunov SKU: ${ergoN} kvôli bezpečnosti (ťažké kartóny z úrovní 3-4 dole${rackOn ? ', preťažené úrovne regálu' : ''}; posudzujú sa prednostne), ${cand.length - ergoN} kvôli úspore chôdze vyššej ako práca na presun.`);
        }
      }
    }

    // ----- človek posudzuje návrhy (len v pracovný deň) -----
    // ----- dnešná prax bez AI (spec 2.1): periodický bod objednávky a periodické ABC, len z minulých dní -----
    if (wd === 1 || d === 0) {
      const rm = compMode('forecast'), sm = compMode('slotting');
      if (FB) {
        // A1: kde AI nerozhoduje (vypnutá, výpadok, zamietnuté/prepadnuté návrhy, málo dát), platí týždenné pravidlo dobrej praxe
        if (P.replen === 'periodic') for (const x of sk) if (!x.aiOn) { x.rop = x.ropFb; x.q = x.qFb; }
      } else if (P.replen === 'periodic' && (rm === 'off' || rm === 'shadow')) {
        for (const x of sk) {
          let u = 0; for (let k = Math.max(0, t - 28); k < t; k++) u += M[x.i][k] || 0;
          const a28 = u / 28;
          if (a28 > 0) { x.rop = ruleRop(x, a28, t); x.q = roundUp(a28 * K.orderCoverDays, x.s.casePack); }
        }
      }
      // pri A1 beží pravidlo ABC aj v režimoch s AI (AI k nemu pridáva vlastné presuny; v AI + WMS po schválení)
      if (P.slotting === 'periodic' && (sm === 'off' || sm === 'shadow' || (FB && (sm === 'hitl' || sm === 'auto'))) && d > 0 && (periodicWeek++ % 4 === 3)) {
        // periodické ABC: SKU, ktorá postúpila do vyššej triedy, si vymení miesto so SKU, ktorá klesla (bežná prax prehadzovania)
        const lines28 = (x) => { let c = 0; for (let k = Math.max(0, t - 28); k < t; k++) if ((M[x.i][k] || 0) > 0) c++; return c; };
        const rankNew = [...sk].sort((p, q) => lines28(q) - lines28(p) || (p.s.code < q.s.code ? -1 : 1)).map(x => x.i);
        const clsNew = new Array(N);
        rankNew.forEach((i, r) => { clsNew[i] = r < N * 0.2 ? 3 : r < N * 0.5 ? 2 : 1; });
        // A5: hysteréza = trieda sa musí zmeniť v dvoch prepočtoch po sebe
        const hy = K.abcHysteresis;
        const up = rankNew.filter(i => clsNew[i] > abcNow[i] && (!hy || abcPrev[i] > abcNow[i]));
        const down = [...rankNew].reverse().filter(i => clsNew[i] < abcNow[i] && (!hy || abcPrev[i] < abcNow[i]));
        for (let i = 0; i < N; i++) abcPrev[i] = clsNew[i];
        const maxMoves = K.abcMaxMovePct >= 100 ? Infinity : Math.floor(N * K.abcMaxMovePct / 100);
        let moves = 0;
        for (let k = 0; k < Math.min(up.length, down.length); k++) {
          const i = up[k], j = down[k];
          if (slotOf[i].depotDist <= slotOf[j].depotDist) continue;
          if (moves + 2 > maxMoves) break;
          // A5: presun len ak očakávaná úspora chôdze za 4 týždne (tam a späť) prevýši prácu na dva presuny
          if (hy && (lines28(sk[i]) - lines28(sk[j])) * (slotOf[i].depotDist - slotOf[j].depotDist) * 2 <= 2 * K.relocationS * K.walkSpeed) continue;
          const si = slotOf[i], sj = slotOf[j];
          // bod 6: pravidlo nedá ťažký kartón nad výšku ramien
          if (K.bestConstrained && physics && ((sk[i].kg > C.lifting.heavyKg && sj.level > 2) || (sk[j].kg > C.lifting.heavyKg && si.level > 2))) continue;
          slotOf[i] = sj; occupant.set(sj.id, i); slotOf[j] = si; occupant.set(si.id, j);
          sk[i].movedDay = d; sk[j].movedDay = d;
          const ci = abcNow[i]; abcNow[i] = abcNow[j]; abcNow[j] = ci;
          moves += 2;
        }
        // bod 6: ergonomické pravidlo dobrej praxe: ťažké kartóny (nad limit) z úrovní 3-4 si vymenia miesto s najbližšou ľahkou SKU
        // na úrovni 1-2 v tej istej triede ABC (toto vie aj pravidlový WMS)
        if (K.bestConstrained && physics) {
          let ergoMoves = 0;
          for (const i of rankNew) {
            if (moves + 2 > maxMoves) break;
            if (!(sk[i].kg > C.lifting.heavyKg && slotOf[i].level > 2)) continue;
            let bj = -1, bd = Infinity;
            for (let j = 0; j < N; j++) { const sj = slotOf[j]; if (sj.level > 2 || sk[j].kg > C.lifting.heavyKg || abcNow[j] !== abcNow[i]) continue; const dd = Math.abs(sj.depotDist - slotOf[i].depotDist); if (dd < bd) { bd = dd; bj = j; } }
            if (bj < 0) continue;
            const si = slotOf[i], sj = slotOf[bj];
            slotOf[i] = sj; occupant.set(sj.id, i); slotOf[bj] = si; occupant.set(si.id, bj);
            sk[i].movedDay = d; sk[bj].movedDay = d;
            moves += 2; ergoMoves += 2;
          }
          if (ergoMoves) log(date, 'SLOT', 'prax', `Ergonomické pravidlo bez AI: ${ergoMoves / 2} ťažkých kartónov presunutých z úrovní 3-4 na úrovne 1-2.`, 'applied');
        }
        if (moves) {
          m.moves += moves; m.relocH += moves * K.relocationS / 3600;
          log(date, 'SLOT', 'prax', `Periodické ABC bez AI: ${moves} SKU prehodených medzi triedami podľa vychystaní za posledných 28 dní.`, 'applied');
        }
      }
    }
    const pickMode = compMode('picking'), palMode = physics ? compMode('pallet') : 'off';
    const supAbsent = HITL_ANY && workday && K.supAbsencePct > 0 && rnd('supAbs', date) < K.supAbsencePct / 100;
    if (HITL_ANY && workday && d >= warmup) { review.workdays++; if (supAbsent) review.absentDays++; }
    let reviewLeft = HITL_ANY && workday && !supAbsent ? reviewBudgetS : 0;
    const planReserve = (HITL_ANY && workday && !supAbsent ? (pickMode === 'hitl' ? K.waveS : 0) + (palMode === 'hitl' ? K.palletS : 0) : 0);
    if (supAbsent && queue.length) {
      for (const p of queue) p.waited++;
      queue = queue.filter(p => { if (p.waited < K.expireWorkdays) return true; review.expired++; review.byType[p.type].e++; if (p.harm && p.measured) harm.expired++; return false; });
      log(date, 'SCHVÁLENIE', 'deň', `Vedúci dnes chýba (dovolenka / porada); ${queue.length} návrhov čaká na ďalší pracovný deň.`, 'info');
    }
    if (HITL_ANY && workday && !supAbsent && queue.length) {
      queue.sort(reviewOrder);
      const rest = [];
      const stat = { a: 0, r: 0, top: [], rej: new Map() };
      const slotLimit = Math.max(1, Math.floor(N * K.slotMovesPct / 100));
      let revSeq = 0;
      for (const p of queue) {
        const baseCost = p.type === 'ROP' ? K.ropS : K.slotS;
        const cv = K.supTimeCvPct > 0 ? 1 + (K.supTimeCvPct / 100) * (2 * rnd('supT', date, revSeq) - 1) : 1;
        const fat = K.supFatiguePct > 0 && reviewBudgetS > 0 ? 1 + (K.supFatiguePct / 100) * ((reviewBudgetS - reviewLeft) / reviewBudgetS) : 1;
        const cost = Math.max(1, baseCost * cv * fat);
        revSeq++;
        if (reviewLeft - planReserve < cost) { p.waited++; rest.push(p); continue; }
        reviewLeft -= cost;
        let reason = null, staleSlot = false, bounds = false, caught = false;
        if (p.type === 'ROP') {
          if (p.ratio !== null && (p.ratio > K.ropMaxRatio || p.ratio < 1 / K.ropMaxRatio)) { reason = `mimo hraníc (${num(p.ratio, 1)}x základu)`; bounds = true; }
          // A2: škodlivý návrh v hraniciach: vedúci ho odhalí s pravdepodobnosťou, ktorá rastie s veľkosťou zmeny
          else if (p.harm) {
            const cur = sk[p.i].rop, rel = Math.min(1, Math.abs(p.rop - cur) / Math.max(1, cur));
            const pc = (K.supCatchPct + (K.supCatchLargePct - K.supCatchPct) * rel) / 100;
            if (rnd('supCatch', date, revSeq) < pc) { reason = 'vedúci spoznal chybný návrh (akcia, chyba údajov, nová SKU)'; caught = true; }
          }
        } else {
          if (slotOf[p.i].id !== p.cur.id || occupant.get(p.tgt.id) !== p.j) { reason = 'zastaraný (miesta sa medzitým zmenili)'; staleSlot = true; }
          else if (movedThisWeek + (p.j !== undefined ? 2 : 1) > slotLimit) reason = `týždenný limit ${num(K.slotMovesPct, 1)} % presunov`;
        }
        // ľudský faktor (spec 5): zamietnutie z vlastného úsudku a omyl vedúceho (zastaraný presun sa nedá vykonať fyzicky)
        if (!reason && K.supRejectPct > 0 && rnd('supRej', date, revSeq) < K.supRejectPct / 100) {
          reason = 'vlastný úsudok vedúceho'; review.discretionaryRejected++;
        } else if (!staleSlot && !caught && K.supErrorPct > 0 && rnd('supErr', date, revSeq) < K.supErrorPct / 100) {
          if (reason) { reason = null; bounds = false; review.errApprovedBad++; }
          else { reason = 'omyl vedúceho (zamietnutý dobrý návrh)'; review.errRejectedGood++; }
        }
        if (p.harm && p.measured) { if (!reason) harm.applied++; else if (bounds) harm.caughtBounds++; else harm.caughtSup++; }
        const bt = review.byType[p.type];
        if (reason) {
          review.rejected++; bt.r++; stat.r++;
          stat.rej.set(reason.split(' (')[0], (stat.rej.get(reason.split(' (')[0]) || 0) + 1);
          if (p.type === 'ROP' && stat.top.length < 6) stat.top.push({ p, ok: false, reason });
          continue;
        }
        review.approved++; bt.a++; stat.a++;
        if (p.type === 'ROP') {
          const x = sk[p.i];
          ropStat(x, p.rop); x.rop = p.rop; x.q = p.q; x.aiOn = true;
          if (stat.top.length < 6) stat.top.push({ p, ok: true });
        } else {
          swapSlots(p.i, p.j, p.cur, p.tgt);
          const mv = p.j !== undefined ? 2 : 1;
          movedThisWeek += mv; m.moves += mv; m.relocH += mv * K.relocationS / 3600;
        }
      }
      // neposúdené návrhy po N pracovných dňoch prepadnú
      queue = rest.filter(p => {
        if (p.waited < K.expireWorkdays) return true;
        review.expired++; review.byType[p.type].e++;
        if (p.harm && p.measured) harm.expired++;
        return false;
      });
      const used = reviewBudgetS - reviewLeft;
      if (stat.a || stat.r) {
        log(date, 'SCHVÁLENIE', 'deň', `Vedúci zmeny posúdil ${stat.a + stat.r} návrhov za ${num(used / 60)} min (${K.reviewOrder === 'impact' ? 'od najväčšieho dopadu' : K.reviewOrder === 'oldest' ? 'od najstaršieho' : 'v náhodnom poradí'}): schválil ${stat.a}, zamietol ${stat.r}${stat.rej.size ? ` (${[...stat.rej].map(([k, v]) => `${k}: ${v}`).join(', ')})` : ''}. Čaká ${queue.length} návrhov.`, 'info');
        for (const s of stat.top) {
          const x = sk[s.p.i];
          log(date, 'ROP', x.s.code, `${s.ok ? 'Schválené' : `Zamietnuté: ${s.reason}`}. Návrh: bod objednávky ${x.ropB} -> ${s.p.rop} (dávka ${x.qB} -> ${s.p.q}), navrhnuté ${s.p.created}. ${whyText(s.p.c, z, K.baselineSafetyDays)}`, s.ok ? 'approved' : 'rejected');
        }
      }
    }

    // 1. príjem
    for (let k = pos.length - 1; k >= 0; k--) {
      const po = pos[k];
      if (po.eta > date) continue;
      newLot(po.i, po.qty, date);
      sk[po.i].onOrder -= po.qty;
      if (!sk[po.i].s.originEU) m.importDecl++;
      pos.splice(k, 1);
    }

    // 1b. B5: nové chyby v evidencii (rovnaké náhodné čísla vo všetkých režimoch) a inventúrne kontroly
    if (invOn) {
      const base = K.errPerSkuMonth / 30;
      for (const x of sk) {
        // A4: po presune SKU sa vychystávači učia nové miesto, chybovosť z vychystávania dočasne stúpne
        const relearn = K.moveErrPct > 0 && d - x.movedDay < K.moveErrDays ? 1 + K.moveErrPct / 100 : 1;
        const lam = Math.min(0.9, base + (K.errPer100Lines / 100) * (x.picksYesterday || 0) * relearn);
        if (lam <= 0 || rnd('inv', x.s.code, date) >= lam) continue;
        const mag = Math.max(1, Math.round(-K.errMeanUnits * Math.log(1 - rnd('invm', x.s.code, date) * 0.999)));
        const sign = rnd('invs', x.s.code, date) < K.errShrinkPct / 100 ? -1 : 1;
        x.err += sign * mag;
        if (x.onHand + x.err < 0) x.err = -x.onHand;
      }
      const cntMode = compMode('count');
      // A1: v režime AI + WMS platí plán inventúr AI, len ak ho vedúci v ten deň potvrdil (inak pravidlo)
      let cntAI = cntMode === 'auto' || cntMode === 'hitl';
      if (FB && cntMode === 'hitl' && workday) { if (reviewLeft >= K.countPlanS && K.countsPerDay > 0) reviewLeft -= K.countPlanS; else cntAI = false; }
      const policy = cntAI ? 'ai' : K.countPolicyBase;
      if (workday && policy !== 'none' && K.countsPerDay > 0) {
        const score = (x) => {
          const since = d - x.lastCount;
          if (policy === 'random') return rnd('cnt', x.s.code, date);
          if (policy === 'abc') return since * abcClass[x.i];
          const rate = base + (K.errPer100Lines / 100) * x.picksFc;
          return rate * since * K.errMeanUnits * (1 + x.picksFc) + (d - x.lastFail < 7 ? 1e6 : 0);
        };
        const pick = sk.filter(x => x.onHand > 0 || x.err !== 0).map(x => [score(x), x]).sort((a, b) => b[0] - a[0]).slice(0, K.countsPerDay);
        let found = 0;
        for (const [, x] of pick) {
          if (x.err < 0) { m.writeOffUnits += writeOff(x, -x.err); found++; }
          else if (x.err > 0) { newLot(x.i, x.err, date); found++; }
          x.err = 0; x.lastCount = d;
        }
        m.counts = pick.length;
        m.countH = pick.length * K.countS / 3600;
        if (policy === 'ai' && d >= warmup) aiCalls.counts++;
        if (policy === 'ai' && d % 7 === 0) log(date, 'INVENTÚRA', 'deň', `AI vybrala ${pick.length} miest na kontrolu podľa rizika (pohyby x dni od kontroly, nedávne výpadky); ${found} malo chybu v evidencii.`, cntMode === 'auto' ? 'applied' : 'approved');
      }
    }

    // 2. stratený predaj
    const cutoff = addDays(date, -K.backorderCancelDays);
    backorders = backorders.filter(b => {
      if (b.date > cutoff) return true;
      m.lostUnits += b.need; m.lostLines++; m.lostValue += b.need * (b.price || 0);
      sk[b.i].owed -= b.need;
      boDec(b.orderId);
      if (cutOn && b.due) m.dueLines++; // zrušený riadok nebol vybavený včas
      return false;
    });

    // 3. alokácia
    const stillOwed = [];
    for (const b of backorders) {
      const { got, alloc } = allocate(b.i, b.need, b.orderId, b.cust, b.country, m);
      if (got) addToTask(b, b.i, got, alloc);
      b.need -= got; sk[b.i].owed -= got;
      if (b.need > 0) stillOwed.push(b); else boDec(b.orderId);
    }
    backorders = stillOwed;
    // B6 (revízia 2026-11-25, bod 27): príznaky meškania sa počítajú pri príchode objednávky pre každú objednávku so splatnosťou,
    // vrátane chýbajúceho tovaru (hlavná príčina meškania); predtým len pre objednávky s aspoň jedným vychystateľným riadkom
    let workAheadL = cutOn ? [...pending.values()].reduce((s, tk) => s + tk.lines.length, 0) : 0;
    for (const o of ordersOn(date)) {
      m.orders++;
      const due = dueOf(o);
      if (cutOn && due && !dueOpen.has(o.id)) dueOpen.set(o.id, { due, feat: null, p: null });
      let boL = 0, maxDef = 0, unitsO = 0; const aislesO = new Set();
      for (const [i, qty] of o.lines) {
        m.lines++; m.units += qty;
        const ref = { orderId: o.id, date, time: o.time, due, cust: o.cust, country: o.country };
        const { got, alloc } = allocate(i, qty, o.id, o.cust, o.country, m);
        if (got) addToTask(ref, i, got, alloc);
        if (got === qty) m.linesFilled++;
        else { backorders.push({ ...ref, i, need: qty - got, price: site.skus[i].price }); sk[i].owed += qty - got; boCount.set(o.id, (boCount.get(o.id) || 0) + 1); }
        if (cutOn && due) { unitsO += qty; if (got < qty) { boL++; maxDef = Math.max(maxDef, (qty - got) / qty); } if (slotOf[i]) aislesO.add(slotOf[i].aisle); }
      }
      const st0 = cutOn && due ? dueOpen.get(o.id) : null;
      if (st0 && !st0.feat) {
        const nl = o.lines.length;
        st0.feat = [Math.log1p(nl), Math.log1p(unitsO), aislesO.size / 5, Math.log1p(workAheadL) / 5,
          (weekday(date) === 5 ? 1 : 0), (hourOf(o.time) ?? 12) / 24, due === date ? 1 : 0, boL / Math.max(1, nl), maxDef];
        st0.p = late.model && late.model.ready() ? late.model.predict(st0.feat) : null;
      }
      workAheadL += o.lines.length;
    }

    // 4. vychystávanie: plán jázd (pravidlový alebo AI), potom vykonávanie do vyčerpania kapacity
    let tasks = [...pending.values()].filter(tk => !cutOn || !tk.due || tk.date < date || hourOf(tk.time) === null || hourOf(tk.time) < K.cutoffHour || tk.due <= date)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.orderId < b.orderId ? -1 : 1));
    for (const tk of tasks) for (const ln of tk.lines) { ln.slot = slotOf[ln.i]; ln.task = tk; }
    const lateMode = cutOn ? compMode('late') : 'off';
    if (cutOn) {
      // B6: pravidlo podľa uzávierky: najskôr splatné dnes, potom FIFO
      // riziko z príchodu objednávky (ohodnotená raz, pred akýmkoľvek zásahom)
      for (const tk of tasks) tk.p = dueOpen.get(tk.orderId)?.p ?? null;
      const est = (tk) => tk.lines.reduce((s, l) => s + pickSeconds(l), 0);
      const fifo = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.orderId < b.orderId ? -1 : 1);
      // A1: v AI + WMS sa poradie podľa rizika uplatní, len ak vedúci stihne posúdiť denný plán jázd
      if (lateMode === 'auto' || (lateMode === 'hitl' && (!FB || reviewLeft >= K.waveS))) {
        // AI: najprv objednávky splatné dnes, ktoré sa ešte dajú stihnúť (rizikové podľa modelu p > 0,5 skôr,
        // v rámci skupiny najkratšie), potom už meškajúce (FIFO), potom budúce. Takto meškanie starých
        // objednávok nespôsobí meškanie aj dnešných (dominový efekt); cena: staré objednávky čakajú dlhšie.
        const rank = (tk) => ((tk.due || tk.date) === date ? 0 : (tk.due || tk.date) < date ? 1 : 2);
        tasks.sort((a, b) => {
          const ra = rank(a), rb = rank(b);
          if (ra !== rb) return ra - rb;
          if (ra === 0) {
            // prednosť len objednávkam, ktoré sa dnes dajú dokončiť (nečakajú na tovar); inak by prednosť nič nezmenila
            const pa = a.p !== null && a.p > 0.5 && !boCount.has(a.orderId) ? 0 : 1, pb = b.p !== null && b.p > 0.5 && !boCount.has(b.orderId) ? 0 : 1;
            if (pa !== pb) return pa - pb;
            return est(a) - est(b) || fifo(a, b);
          }
          return fifo(a, b);
        });
      } else {
        // základ: podľa splatnosti (najstaršia prvá), potom FIFO
        tasks.sort((a, b) => { const da = a.due || a.date, db = b.due || b.date; return da !== db ? (da < db ? -1 : 1) : fifo(a, b); });
      }
    }
    const otherH = m.relocH + m.countH;
    const normalS = workday ? Math.max(0, params.pickers * K.productiveH * 3600 - otherH * 3600) : 0;
    const otCapS = workday ? Math.max(0, Math.min(params.pickers * K.maxOtPerDayH, params.pickers * K.weeklyCapH - weekHours - params.pickers * C.shift.hours) * 3600) : 0;
    const budget = normalS + otCapS;
    const trip = (lines, route) => {
      const multi = new Set(lines.map(l => l.task.orderId)).size > 1;
      const stops = lines.map(l => l.slot);
      const rt = route === true ? 'optimised' : route || 'sShape';
      const dist = rt === 'optimised' ? optimisedRoute(L, stops).d : rt === 'largestGap' ? largestGap(L, stops) : sShape(L, stops);
      const sort = multi ? K.sortPerLine * lines.length : 0;
      const kg = lines.reduce((s, l) => s + (l.kg || 0), 0);
      return { lines, dist, sort, kg, s: K.tripSetupS + dist / K.walkSpeed + lines.reduce((a, l) => a + pickSeconds(l), 0) + sort };
    };
    const baseGroups = () => {
      if (P.picking === 'proximity') return batchTasks(tasks, physics, cart);
      if (P.picking === 'batch') { const g = []; for (let k = 0; k < tasks.length; k += P.batch) g.push(tasks.slice(k, k + P.batch)); return g; }
      return tasks.map(tk => [tk]);
    };
    const planBase = () => baseGroups().flatMap(b => cartLoads(b.flatMap(tk => tk.lines), physics, cart).map(ld => trip(ld, P.routing)));
    // A1: vypnutá časť AI (dávkovanie alebo trasa) nahradí pravidlo dobrej praxe, nie jedna objednávka / S-trasa
    const aiRoute = K.aiRouting ? true : FB ? P.routing : false;
    const planAI = () => {
      if (d >= warmup) aiCalls.picking++;
      const groups = K.aiBatching ? batchTasks(tasks, physics, cart) : FB ? baseGroups() : tasks.map(tk => [tk]);
      return groups.flatMap(b => cartLoads(b.flatMap(tk => tk.lines), physics, cart).map(ld => trip(ld, aiRoute)));
    };
    let plan = [], useAI = false;
    if (budget > 0 && tasks.length) {
      if (pickMode === 'auto') { plan = planAI(); useAI = true; }
      else if (pickMode === 'off') plan = planBase();
      else if (pickMode === 'shadow') {
        plan = planBase();
        const pa = planAI();
        shadowAcc.pickBase += plan.reduce((s, x) => s + x.s, 0); shadowAcc.pickAI += pa.reduce((s, x) => s + x.s, 0);
      } else {
        const pb = planBase();
        if (reviewLeft >= K.waveS) {
          reviewLeft -= K.waveS;
          const pa = planAI();
          const sa = pa.reduce((s, x) => s + x.s, 0), sb = pb.reduce((s, x) => s + x.s, 0);
          useAI = sa <= sb;
          useAI ? review.plansApproved++ : review.plansRejected++;
          plan = useAI ? pa : pb;
          log(date, 'PLÁN', 'vychystávanie', `${useAI ? 'Schválený' : 'Zamietnutý'} plán AI: ${num(pa.length)} jázd, odhad ${num(sa / 3600, 1)} h (vrátane triedenia) oproti pravidlovému plánu ${num(pb.length)} jázd, ${num(sb / 3600, 1)} h.${useAI ? '' : ' Vykonáva sa pravidlový plán.'}`, useAI ? 'approved' : 'rejected');
        } else {
          plan = pb; review.plansUnreviewed++;
          log(date, 'PLÁN', 'vychystávanie', 'Vedúci nestihol posúdiť plán AI (vyčerpaný čas); vykonáva sa pravidlový plán.', 'expired');
        }
      }
    }
    let usedS = 0, travel = 0, trips = 0, sortS = 0, full = false;
    const shippedNow = new Map();
    const pickedTrips = [];
    const take = (tr) => {
      travel += tr.dist; trips++; sortS += tr.sort; pickedTrips.push(tr);
      for (const l of tr.lines) {
        const e = shippedNow.get(l.task.orderId) || { tk: l.task, lines: [] };
        e.lines.push(l);
        shippedNow.set(l.task.orderId, e);
      }
    };
    if (!fatOn) {
      for (const tr of plan) {
        if (usedS + tr.s > budget) { full = true; break; }
        usedS += tr.s; take(tr);
      }
      m.pickH = Math.min(usedS, normalS) / 3600;
      m.otH = Math.max(0, usedS - normalS) / 3600;
    } else if (plan.length) {
      // B9: každý vychystávač (anonymné číslo na jeden deň) má vlastné hodiny a únavu
      const P = params.pickers;
      const cap = useAI ? K.paceCapPct / 100 : 1;
      const normP = (normalS / P) * cap, otP = (otCapS / P) * cap;
      const pk = Array.from({ length: P }, () => ({ t: 0, f: 0, kg: 0, broke: false, extra: 0, fSum: 0 }));
      const fair = useAI && K.aiFairness;
      for (const tr of plan) {
        // kto jazdu stihne; základ: kto je skôr voľný; spravodlivo: z tých, čo sú voľní do 15 min od prvého, ten s najmenej kg
        const ok = pk.filter(p => p.t + tr.s * (1 + p.f) <= normP + otP);
        if (!ok.length) { full = true; break; }
        const minT = Math.min(...ok.map(p => p.t));
        const best = fair
          ? ok.filter(p => p.t <= minT + 900).reduce((a, p) => (p.kg < a.kg ? p : a))
          : ok.reduce((a, p) => (p.t < a.t ? p : a));
        const dur = tr.s * (1 + best.f);
        best.extra += dur - tr.s; best.fSum += best.f * dur;
        best.t += dur; best.kg += tr.kg;
        best.f += (K.fatiguePctPerHour / 100) * (dur / 3600);
        if (!best.broke && best.t >= K.breakAfterH * 3600) { best.broke = true; best.f *= 1 - K.recoveryPct / 100; }
        usedS += dur; take(tr);
      }
      const nP = normalS / P;
      m.pickH = pk.reduce((s, p) => s + Math.min(p.t, nP), 0) / 3600;
      m.otH = pk.reduce((s, p) => s + Math.max(0, p.t - nP), 0) / 3600;
      m.fatigueExtraH = pk.reduce((s, p) => s + p.extra, 0) / 3600;
      m.fatigueAvg = usedS ? (100 * pk.reduce((s, p) => s + p.fSum, 0)) / usedS : 0;
      m.kgMaxPicker = Math.max(...pk.map(p => p.kg));
      m.kgGini = gini(pk.map(p => p.kg));
    }
    if (d0ok() && shippedNow.size) {
      let c0 = 0, c1 = 0, c2 = 0;
      const rt = useAI ? (K.aiRouting ? 'optimised' : FB ? P.routing : 'sShape') : P.routing;
      const dFor = (stops, r) => (r === 'optimised' ? optimisedRoute(L, stops).d : r === 'largestGap' ? largestGap(L, stops) : sShape(L, stops));
      for (const e of shippedNow.values()) for (const ld of cartLoads(e.lines, physics, cart)) c0 += sShape(L, ld.map(l => baseSlots[l.i]));
      for (const tr of pickedTrips) {
        const bSt = tr.lines.map(l => baseSlots[l.i]);
        c1 += sShape(L, bSt);
        c2 += dFor(bSt, rt);
      }
      aiStats.cfSingleS += c0; aiStats.cfBatchS += c1; aiStats.cfOptBaseSlot += c2; aiStats.cfActual += travel;
    }
    if (d0ok() && pickedTrips.length) {
      let sTr = 0, sSr = 0, sPk = 0, sSt = 0, sSo = 0;
      for (const tr of pickedTrips) {
        sTr += tr.dist / K.walkSpeed;
        sSt += K.tripSetupS;
        sSo += tr.sort;
        for (const ln of tr.lines) {
          const tot = pickSeconds(ln), sr = Math.min(tot, K.pickBaseS);
          sSr += sr; sPk += Math.max(0, tot - sr);
        }
      }
      aiStats.timeTravelH += sTr / 3600; aiStats.timeSearchH += sSr / 3600; aiStats.timePickH += sPk / 3600; aiStats.timeSetupH += sSt / 3600; aiStats.timeSortH += sSo / 3600;
    }
    if (useAI && shippedNow.size) {
      let cf = 0;
      for (const e of shippedNow.values()) for (const ld of cartLoads(e.lines, physics, cart)) cf += sShape(L, ld.map(l => l.slot));
      log(date, 'DÁVKA', 'deň', `${shippedNow.size} objednávok v ${trips} jazdách (${K.aiBatching ? 'dávkovanie podľa spoločných uličiek' : 'bez dávkovania'}, ${K.aiRouting ? 'trasy najbližší sused + 2-opt' : 'S-trasy'}): ${num(travel)} m. Tie isté riadky po objednávkach s S-trasou: ${num(cf)} m (${cf ? num((travel / cf - 1) * 100, 1) : 0} %). Triedenie na baliacom mieste: ${num(sortS / 60)} min.`, pickMode === 'auto' ? 'applied' : 'approved');
    }
    m.travelM = travel; m.trips = trips; m.sortH = sortS / 3600;
    if (workday) weekHours += params.pickers * C.shift.hours + m.otH;

    // 5-6. expedícia, paletizácia, kamióny
    const orderGroups = [], destGroups = new Map();
    for (const { tk, lines } of shippedNow.values()) {
      const picked = new Set(lines);
      tk.lines = tk.lines.filter(l => !picked.has(l));
      if (!tk.lines.length) pending.delete(tk.orderId);
      const dest = tk.country || 'Regional DC';
      const hus = [];
      for (const ln of lines) {
        const x = sk[ln.i];
        m.unitsShipped += ln.units; m.linesShipped++; m.valueShipped += ln.units * (x.s.price || 0);
        const lt = daysBetween(tk.date, date);
        lead.sum += lt; lead.n++; m.leadSum += lt; m.leadN++;
        if (tk.due) { m.dueLines++; if (date <= tk.due) m.onTimeLines++; }
        if (x.s.dpp) m.dppUnits += ln.units;
        if (physics) {
          for (let h = 0; h < ln.hu; h++) hus.push(x.s.box);
          if (x.kg > C.lifting.teamLiftKg) m.teamLifts += ln.hu;
          if (x.kg > C.lifting.heavyKg && ln.slot.level >= 3) m.awkwardLifts += ln.hu;
        }
      }
      if (cfg.hasDestinations && cfg.countries !== false && tk.country && !EU_2010.has(tk.country)) m.exportDecl++;
      if (hus.length) {
        // A6: malá zásielka ide ako balík (kartóny bez palety); jej hmotnosť sa vezie s trasou do cieľa
        const pKg = hus.reduce((s, b) => s + b.weight, 0), pM3 = hus.reduce((s, b) => s + b.volL, 0) / 1000;
        const parcel = !!K.parcelEnabled && pKg <= K.parcelMaxKg && pM3 <= K.parcelMaxM3;
        if (parcel) { m.parcels++; m.parcelKg += pKg; }
        else orderGroups.push({ dest, hus, cust: tk.cust, orderId: tk.orderId });
        if (!destGroups.has(dest)) destGroups.set(dest, { dest, hus: [], orders: [], parcelKg: 0 });
        const dg = destGroups.get(dest);
        if (parcel) dg.parcelKg += pKg; else dg.hus.push(...hus);
        dg.orders.push({ cust: tk.cust, orderId: tk.orderId, hus: parcel ? [] : hus, parcelKg: parcel ? pKg : 0 });
      }
    }
    // B6: objednávka je vybavená včas, ak jej posledný riadok odišiel najneskôr v deň splatnosti
    // A11: celá objednávka (vrátane riadkov, ktoré čakali na tovar) sa hodnotí raz: včas, ak je kompletná najneskôr v deň splatnosti;
    // neskoro, keď deň splatnosti prešiel a ešte nie je kompletná. (Predtým sa doplnené riadky rátali ako ďalšia, meškajúca objednávka.)
    if (cutOn) {
      for (const [id, st] of dueOpen) {
        const complete = !pending.has(id) && !boCount.has(id);
        if (!complete && date <= st.due) continue;
        const ok = complete && date <= st.due;
        m.dueOrders++; if (ok) m.onTimeOrders++;
        if (st.feat && late.model) { late.model.add(st.feat, ok ? 0 : 1); if (st.p !== null) { late.preds.push([st.p, ok ? 0 : 1]); late.rulePreds.push([st.feat[7] > 0 ? 1 : 0, ok ? 0 : 1]); } }
        dueOpen.delete(id);
      }
      if (late.model && workday) late.model.train();
    }
    if (physics && destGroups.size) {
      // B2: trasy s viacerými zastávkami: objednávky jedného cieľa a dňa po K zákazníkoch
      const routesOf = (dg) => {
        const custs = [...new Set(dg.orders.map(o => o.cust))].sort();
        const stopOf = new Map(custs.map((c, k) => [c, k]));
        const out = [];
        for (let r = 0; r * K.stopsPerRoute < custs.length; r++) out.push({ dest: dg.dest, route: r, orders: [] });
        for (const o of dg.orders) { const k = stopOf.get(o.cust); out[Math.floor(k / K.stopsPerRoute)].orders.push({ ...o, stop: k % K.stopsPerRoute }); }
        return out;
      };
      const routes = multiOn ? [...destGroups.values()].flatMap(routesOf) : null;
      const evalPlan = (groups, fn) => {
        const out = { groups: [], pallets: 0, viol: 0, ms: 0 };
        for (const g of groups) {
          // skupina len s balíkmi nemá paletu, ale nesie zastávky trasy
          const res = g.hus.length ? fn(g.hus) : { pallets: [], oversize: [], ms: 0 };
          out.groups.push({ dest: g.dest, route: g.route, nStops: g.nStops, res });
          out.pallets += res.pallets.length; out.ms += res.ms;
          out.viol += res.pallets.reduce((s, p) => s + p.crush + p.fragileUnder + p.stackUnder, 0);
        }
        return out;
      };
      const stopsIn = (r) => new Set(r.orders.map(o => o.stop)).size;
      // základ: každá objednávka zvlášť (pri rozvoze patrí do svojej trasy, takže sa nemieša so zastávkami);
      // A6: pravidlo „zlučovanie podľa cieľa a dňa“ pri rozvoze zlúči celú trasu (len geometria, bez poradia zastávok)
      const palBaseGroups = multiOn
        ? (P.pallet === 'byDest'
          ? routes.map(r => ({ dest: r.dest, route: `${r.route}`, nStops: stopsIn(r), hus: r.orders.flatMap(o => o.hus) }))
          : routes.flatMap(r => r.orders.map((o, k) => ({ dest: r.dest, route: `${r.route}`, nStops: k === 0 ? stopsIn(r) : 0, hus: o.hus }))))
        : P.pallet === 'byDest' ? [...destGroups.values()] : orderGroups;
      // bod 6: s bestConstrained má dobrá prax (a záloha AI) pravidlo s obmedzeniami nosnosti, nie len geometriu
      const base = evalPlan(palBaseGroups, K.bestConstrained && (mode === 'best' || FB) ? packer.packRule : packer.packBaseline);
      let chosen = base;
      if (palMode !== 'off') {
        let aiGroups, aiFn = packer.packAI;
        if (!multiOn) aiGroups = [...destGroups.values()];
        else if (K.routeLayering === 'separate') aiGroups = routes.flatMap(r => [...new Set(r.orders.map(o => o.stop))].map((s, k) => ({ dest: r.dest, route: `${r.route}`, nStops: k === 0 ? stopsIn(r) : 0, hus: r.orders.filter(o => o.stop === s).flatMap(o => o.hus) })));
        else {
          aiGroups = routes.map(r => ({ dest: r.dest, route: `${r.route}`, nStops: stopsIn(r), hus: r.orders.flatMap(o => o.hus.map(b => ({ box: b, stop: o.stop }))) }));
          if (K.routeLayering === 'lifo') aiFn = packerLifo.packAI;
        }
        const ai = evalPlan(aiGroups, aiFn);
        if (d >= warmup) aiCalls.pallets++;
        if (palMode === 'auto') chosen = ai;
        else if (palMode === 'shadow') {
          shadowAcc.palBase.p += base.pallets; shadowAcc.palBase.v += base.viol; shadowAcc.palAI.p += ai.pallets; shadowAcc.palAI.v += ai.viol;
        } else if (reviewLeft >= K.palletS) {
          reviewLeft -= K.palletS;
          const ok = ai.viol < base.viol || ai.pallets <= base.pallets;
          ok ? review.plansApproved++ : review.plansRejected++;
          if (ok) chosen = ai;
          log(date, 'PLÁN', 'palety', `${ok ? 'Schválený' : 'Zamietnutý'} plán paliet AI: ${num(ai.pallets)} paliet, ${num(ai.viol)} porušení nosnosti oproti pravidlovému plánu ${num(base.pallets)} paliet, ${num(base.viol)} porušení. Pravidlo vedúceho: schváliť, ak AI znižuje porušenia alebo nezvyšuje počet paliet.`, ok ? 'approved' : 'rejected');
        } else {
          review.plansUnreviewed++;
          log(date, 'PLÁN', 'palety', 'Vedúci nestihol posúdiť plán paliet AI; používa sa pravidlový plán.', 'expired');
        }
        if (palMode === 'auto') log(date, 'BALENIE', 'deň', `AI zlúčila zásielky podľa ${multiOn ? 'trasy' : 'cieľa a dňa'}: ${num(ai.pallets)} paliet, ${num(ai.viol)} porušení nosnosti${multiOn ? `, ${num(ai.groups.reduce((s, g) => s + g.res.pallets.reduce((q, p) => q + p.rehandled, 0), 0))} preložených kartónov (${K.routeLayering})` : ''}. Pravidlový plán (každá objednávka zvlášť, len geometria): ${num(base.pallets)} paliet, ${num(base.viol)} porušení.`, 'applied');
      }
      const byDest = new Map();
      if (d0ok()) {
        aiStats.palBaseP += base.pallets; aiStats.palChosenP += chosen.pallets;
        aiStats.palBaseV += base.viol; aiStats.palChosenV += chosen.viol;
      }
      for (const { dest, route, nStops, res } of chosen.groups) {
        m.packMs += res.ms;
        let kg = 0, reh = 0;
        for (const p of res.pallets) {
          m.pallets++; m.palletUtil += p.util; m.palletEmpty += p.empty; kg += p.kg; reh += p.rehandled;
          if (p.empty > C.ppwrEmptySpace.max) m.ppwrOver++;
          m.crush += p.crush; m.fragileUnder += p.fragileUnder; m.stackUnder += p.stackUnder;
          if (p.overweight) m.overweight++;
        }
        m.oversize += res.oversize.length;
        const key = multiOn ? `${dest}#${route}` : dest;
        const agg = byDest.get(key) || { dest, pallets: 0, kg: 0, stops: 0, reh: 0 };
        agg.pallets += res.pallets.length + res.oversize.length; agg.kg += kg + res.oversize.reduce((s, b) => s + b.weight, 0);
        agg.stops += nStops || 0; agg.reh += reh;
        byDest.set(key, agg);
      }
      // A6: balíky sa vezú s trasou / do cieľa (bez palety)
      if (K.parcelEnabled) {
        const addKg = (key, dest, kg) => { if (!kg) return; const a = byDest.get(key) || { dest, pallets: 0, kg: 0, stops: 0, reh: 0 }; a.kg += kg; byDest.set(key, a); };
        if (multiOn) for (const r of routes) addKg(`${r.dest}#${r.route}`, r.dest, r.orders.reduce((s, o) => s + (o.parcelKg || 0), 0));
        else for (const dg of destGroups.values()) addKg(dg.dest, dg.dest, dg.parcelKg);
      }
      // A7: vozidlo podľa nákladu: najmenšie povolené, do ktorého sa zmestia palety aj hmotnosť; inak viac najväčších
      const fleet = C.vehicles.filter(v => K[v.key] !== false);
      const pickVehicle = (pal, kg) => {
        const fit = fleet.find(v => pal <= v.pallets && kg <= v.kg);
        if (fit) return { v: fit, n: 1 };
        const big = fleet[fleet.length - 1] || C.vehicles[C.vehicles.length - 1];
        return { v: big, n: Math.max(1, Math.ceil(pal / big.pallets), Math.ceil(kg / big.kg)) };
      };
      for (const a of byDest.values()) {
        const km = site.kmOf ? site.kmOf(a.dest) : a.dest === 'Regional DC' ? 300 : (ROAD_KM[a.dest] ?? site.destKm?.[a.dest]);
        const routeKm = multiOn ? Math.max(0, a.stops - 1) * K.interStopKm : 0;
        if (K.co2Method === 'vehicle') {
          const { v, n } = pickVehicle(a.pallets, a.kg);
          m.trucks += n; m.truckFill += a.pallets / (v.pallets * n);
          if (km) {
            // spotreba lineárne medzi prázdnym a plným vozidlom podľa hmotnosti nákladu; medzi zastávkami polovičný náklad; späť prázdne
            const lf = Math.min(1, a.kg / (v.kg * n));
            const lper = (f) => (v.lEmpty + (v.lFull - v.lEmpty) * f) / 100;
            const fuel = n * (km * lper(lf) + routeKm * lper(lf * 0.5) + (K.co2Return ? km * lper(0) : 0));
            m.fuelL += fuel; m.vehKm += n * (km + routeKm + (K.co2Return ? km : 0));
            m.tkm += (a.kg / 1000) * (km + routeKm * 0.5); m.co2 += fuel * C.dieselWtwKgPerL;
          }
        } else {
          const trucks = Math.max(Math.ceil(a.pallets / K.truckPallets), Math.ceil(a.kg / K.truckPayloadKg));
          m.trucks += trucks; m.truckFill += a.pallets / K.truckPallets;
          if (km) {
            // pri rozvoze: cesta k prvej zastávke s plným nákladom + medzi zastávkami priemerne polovičný náklad
            const tkm = (a.kg / 1000) * (km + routeKm * 0.5);
            m.tkm += tkm; m.co2 += tkm * K.co2Factor;
          }
        }
        if (multiOn) { m.routes++; m.stops += a.stops; m.rehandled += a.reh; m.driverH += (a.stops * K.serviceMin * 60 + a.reh * K.rehandleS) / 3600; }
      }
    }
    // B2: čas vedúceho v súhrne len za merané obdobie (rovnako ako v ukazovateli)
    if (HITL_ANY && workday) { m.reviewH = supAbsent ? 0 : (reviewBudgetS - reviewLeft) / 3600; if (d >= warmup) review.hours += m.reviewH; }
    m.capacityFull = full ? 1 : 0;

    // B8: po skúšobnom období sa rozhodne o každej zložke
    // A9: pri štarte AI od meraného obdobia beží skúšobné obdobie tieňa v meranom období (jeho cena je vo výsledkoch)
    if (SHADOW && workday && !shadowAcc.decided && (!K.aiFromPeriodStart || d >= warmup)) {
      if (!shadowAcc.trialFrom) shadowAcc.trialFrom = date;
      shadowAcc.trialTo = date;
      shadowAcc.workdays++;
      shadowAcc.otH += m.otH || 0;
      if (shadowAcc.workdays >= K.shadowDays) {
        shadowAcc.decided = true;
        const g = K.shadowMinGainPct / 100;
        const fcGain = shadowAcc.fcNaive[0] ? 1 - (shadowAcc.fcAI[0] / Math.max(1, shadowAcc.fcAI[1])) / (shadowAcc.fcNaive[0] / Math.max(1, shadowAcc.fcNaive[1])) : null;
        const pickGain = shadowAcc.pickBase ? 1 - shadowAcc.pickAI / shadowAcc.pickBase : null;
        const pb = shadowAcc.palBase, pa = shadowAcc.palAI;
        const palOk = physics && pb.p ? (pb.v ? 1 - pa.v / pb.v >= g : false) || pa.p <= pb.p * (1 - g) : false;
        // revízia 2026-11-25: zapnutie aj podľa nákladov (K.shadowCostGate), inak pôvodné pravidlo
        const CG = !!K.shadowCostGate;
        const sumA = Math.max(1, shadowAcc.fcAI[1]);
        const bAI = shadowAcc.biasAI / sumA, bB = shadowAcc.biasB / sumA;
        const biasOk = !CG || Math.abs(bAI) <= Math.abs(bB) + 0.005;
        // body objednávky v peniazoch (ak firma zadala náklad držania) + čas vedúceho na ich schvaľovanie
        const ropSup = K.shadowThen === 'hitl' && K.shadowSupWage > 0 ? (shadowAcc.ropChanges * K.ropS) / 3600 * K.shadowSupWage : 0;
        const ropOk = !CG || !(K.shadowHoldPct > 0) || shadowAcc.ropCostAI + ropSup < shadowAcc.ropCostB * (1 - g);
        const ropTxt = CG && K.shadowHoldPct > 0 ? `; body objednávky na skutočnom dopyte: AI ${num(shadowAcc.ropCostAI + ropSup)} € (z toho vedúci ${num(ropSup)} €) vs. pravidlo ${num(shadowAcc.ropCostB)} €` : '';
        const savedH = (shadowAcc.pickBase - shadowAcc.pickAI) / 3600;
        const valueH = K.shadowLabourFixed ? Math.min(Math.max(0, savedH), shadowAcc.otH) * K.shadowOtFactor : savedH;
        const supH = K.shadowThen === 'hitl' ? (shadowAcc.workdays * K.waveS) / 3600 * K.shadowSupRatio : 0;
        const pickCostOk = !CG || valueH > supH;
        const biasTxt = CG ? `; skreslenie AI ${num(bAI * 100, 1)} % vs. ${num(bB * 100, 1)} %` : '';
        const pickTxt = CG ? `; hodnota úspory ${num(valueH, 1)} h vs. čas vedúceho ${num(supH, 1)} h (prepočítané na hodiny skladníka${K.shadowLabourFixed ? ', pri platených zmenách len nadčasy' : ''})` : '';
        // bod 13/32 revízie: kritériá zapnutia ako čísla (texty v oboch jazykoch skladá rozhranie)
        const checks = {
          forecast: [{ k: 'wape', v: fcGain === null ? null : fcGain * 100, need: g * 100, ok: fcGain !== null && fcGain >= g },
            ...(CG ? [{ k: 'bias', ai: bAI * 100, rule: bB * 100, ok: biasOk }] : []),
            ...(CG && K.shadowHoldPct > 0 ? [{ k: 'ropCost', ai: shadowAcc.ropCostAI + ropSup, sup: ropSup, rule: shadowAcc.ropCostB, need: g * 100, ok: ropOk }] : [])],
          picking: [{ k: 'time', v: pickGain === null ? null : pickGain * 100, need: g * 100, ok: pickGain !== null && pickGain >= g },
            ...(CG ? [{ k: 'pickValue', saved: valueH, sup: supH, fixed: !!K.shadowLabourFixed, ok: pickCostOk }] : [])],
          pallet: [{ k: 'pallet', vBase: pb.v, vAI: pa.v, pBase: pb.p, pAI: pa.p, need: g * 100, ok: palOk }],
        };
        const res = [
          ['forecast', 'Predpoveď a slotting', fcGain !== null && fcGain >= g && biasOk && ropOk, fcGain === null ? 'bez merania' : `WAPE ${fcGain >= 0 ? 'lepšia' : 'horšia'} o ${num(Math.abs(fcGain) * 100, 1)} % oproti ${K.shadowBench === 'rule' ? 'pravidlu (priemer 28 dní)' : 'priemeru histórie'}${biasTxt}${ropTxt}`],
          ['picking', 'Dávkovanie a trasy', pickGain !== null && pickGain >= g && pickCostOk, pickGain === null ? 'bez merania' : `odhad času jázd ${pickGain >= 0 ? '-' : '+'}${num(Math.abs(pickGain) * 100, 1)} %${pickTxt}`],
          ...(physics ? [['pallet', 'Paletizácia', palOk, `porušenia ${num(pb.v)} -> ${num(pa.v)}, palety ${num(pb.p)} -> ${num(pa.p)}`]] : []),
        ];
        for (const [c, label, ok, why] of res) {
          gate[c] = ok;
          shadowAcc.switches.push({ component: label, on: ok, date, why, checks: checks[c] || [] });
          log(date, 'TIEŇ', label, `${ok ? 'Zapnuté' : 'Ostáva vypnuté'} po ${K.shadowDays} pracovných dňoch v tieni: ${why} (požiadavka: aspoň ${num(K.shadowMinGainPct, 1)} %).`, ok ? 'approved' : 'rejected');
        }
      }
    }

    // 7. doobjednanie podľa disponibilnej zásoby (systém vidí len svoj stav, nie fyzický)
    for (const x of sk) {
      const ip = x.onHand + x.onOrder - x.owed;
      if (ip < x.rop || ip < 0) {
        const qty = roundUp(Math.max(x.q, x.rop - ip), x.s.casePack);
        const eta = addDays(date, Math.max(1, Math.round(x.s.lead * (0.85 + 0.3 * rnd('lead', x.s.code, date)))));
        pos.push({ i: x.i, qty, eta });
        x.onOrder += qty; m.pos++;
      }
    }

    let onHand = 0, value = 0, stockouts = 0;
    for (const x of sk) {
      // B2: zásoba v nákupných cenách, ak ich stránka má (valuePrice), inak v predajných
      onHand += x.onHand; value += x.onHand * (x.s.valuePrice ?? x.s.price ?? 0);
      if (x.onHand <= 0 && x.avg > 0) stockouts++;
      x.picksYesterday = x.linesToday;
      if (invOn && (x.onHand > 0 || x.err !== 0)) { m.activeSkus++; if (x.err !== 0) m.inaccurateSkus++; }
      if (rackOn) { const kg = faceKg(x); const cap = rackCap[slotOf[x.i].level]; if (kg > cap) { m.rackOver++; m.rackOverKg += kg - cap; } }
    }
    m.onHand = onHand; m.stockValue = value; m.stockouts = stockouts;
    m.backorderLines = backorders.length;
    // A8: hodnota riadkov čakajúcich na tovar na konci dňa (podklad pre náklad meškania na riadok-deň)
    for (const b of backorders) m.boValue += b.need * (b.price || 0);
    m.backlogTasks = pending.size;
    m.leadDays = lead.n ? lead.sum / lead.n : null;
    delete m.dayIdx;
    m.workday = workday;
    if (d >= warmup) daily.push(m);
  }

  // ---------- koniec obdobia ----------
  let traced = 0, shippedUnits = 0, drill = null;
  for (const [id, li] of lotInfo) {
    traced += li.units;
    if (li.units && (!drill || li.units > drill.units)) drill = { lot: id, sku: site.skus[li.i].code, name: site.skus[li.i].name, received: li.received, units: li.units, customers: li.customers.size, countries: li.countries.size };
  }
  for (const m of daily) shippedUnits += m.unitsShipped;
  const lastIdx = histDays + nDays;
  const dead = sk.filter(x => x.onHand > 0 && !Array.from(M[x.i].subarray(Math.max(0, lastIdx - 180), lastIdx)).some(v => v > 0));
  const tempIssues = physics ? site.skus.filter(s => s.box.minT > C.storageTemp.min || s.box.maxT < C.storageTemp.max).length : null;
  if (HITL_ANY) review.pending = queue.length;

  return {
    mode, daily,
    extras: {
      runtimeMs: Date.now() - t0, warmupDays: warmup, layoutExtended: L.extended, histDays, histFrom, nSkus: N, aisles: L.aisles, warehouseM: `${round(L.width)} x ${round(L.length)} m`,
      wape: AI && fcAcc.ai[1] ? { ai: fcAcc.ai[0] / fcAcc.ai[1], naive: fcAcc.naive[0] / fcAcc.naive[1], units: fcAcc.ai[1] } : null,
      fallbackSkuWeeks: fallbackCount, review: HITL_ANY ? review : null,
      lots: lotInfo.size, traceCoverage: shippedUnits ? Math.min(1, traced / shippedUnits) : null, recallDrill: drill,
      deadStock: { skus: dead.length, units: dead.reduce((s, x) => s + x.onHand, 0), value: dead.reduce((s, x) => s + x.onHand * (x.s.price || 0), 0) },
      tempIssues, openPOs: pos.length, openBackorders: backorders.length,
      avgAllSkuDemand: mean(sk.map(x => x.avg)),
      heavySkus: physics ? sk.filter(x => x.kg > C.lifting.teamLiftKg).length : null,
      lateModel: cutOn && late.model ? { auc: auc(late.preds), ruleAuc: auc(late.rulePreds), n: late.preds.length, trained: late.model.n, positives: late.preds.filter(p => p[1]).length, used: ['auto', 'hitl'].includes(compMode('late')) } : null,
      shadow: SHADOW ? { days: K.shadowDays, decided: shadowAcc.decided, switches: shadowAcc.switches, trialFrom: shadowAcc.trialFrom || null, trialTo: shadowAcc.trialTo || null, inMeasured: !!K.aiFromPeriodStart } : null,
      harm: FAIL && AI ? harm : null, startSig,
      forecastInfo: AI ? { ...fcInfo, seasonActive: fcInfo.seasonWeeks > 0, warmupDays: warmup, histDays } : null,
      fair: { fallback: FB ? 'best' : 'today', fromPeriodStart: !!K.aiFromPeriodStart, sameStart: !!K.sameStart, autoGuardrails: !!K.autoGuardrails },
      aiStats,
      aiCalls: { ...aiCalls, late: cutOn && late.model && ['auto', 'hitl', 'shadow'].includes(compMode('late')) ? late.preds.length : 0 },
      features: { multiDrop: multiOn, rack: rackOn, inv: invOn, cutoff: cutOn, fatigue: fatOn },
    },
    decisions,
  };
}

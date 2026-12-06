// Štyri otázky pripravenosti (revízia témy 2026-11-25): režimy sa neukazujú ako „päť režimov a čísla“,
// ale každá dvojica režimov odpovedá na jednu otázku o pripravenosti skladu na AI.
//   Q1 základy:  dnes -> dobrá prax          Q2 oplatí sa AI:  dobrá prax -> AI (+ mapa prahov)
//   Q3 dohľad:   AI + vedúci -> AI sama      Q4 bezpečné zavedenie: AI v tieni
import { lang } from './i18n.js';

const L = (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang()] ?? o.sk);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)} %`);
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const q = (k, v) => fill(L(k.split('.').reduce((o, x) => o?.[x], QX)), v);

export const QX = {
  h: { sk: 'Štyri otázky pripravenosti', en: 'Four readiness questions' },
  lead: { sk: 'Každá otázka porovnáva dva režimy simulácie na vašich objednávkach. Podrobné čísla každého režimu sú nižšie.', en: 'Each question compares two simulation modes on your orders. Detailed numbers for each mode are below.' },
  st: { ok: { sk: 'áno', en: 'yes' }, warn: { sk: 'pozor', en: 'caution' }, bad: { sk: 'nie', en: 'no' }, na: { sk: 'neposúdené', en: 'not assessed' } },
  cost: { sk: 'náklady', en: 'cost' }, travel: { sk: 'chôdza', en: 'walking' }, stock: { sk: 'hodnota zásob', en: 'stock value' }, fillR: { sk: 'vybavenosť riadkov', en: 'line fill rate' },
  q1: {
    h: { sk: '1. Máte v poriadku základy?', en: '1. Are the basics in place?' },
    cmp: { sk: 'Dnešná prax → dobrá prax bez AI', en: 'Today\'s practice → good practice without AI' },
    ok: { sk: 'Dobrá prax bez AI mení {k} o {p}: dnešné pravidlá sú blízko dobrej praxe, ďalším krokom môže byť AI.', en: 'Good practice without AI changes {k} by {p}: today\'s rules are close to good practice; AI can be the next step.' },
    warn: { sk: 'Dobrá prax bez AI mení {k} o {p}. Taký prínos získate bez AI (dávky, trasy, ABC, týždenný bod objednávky); začnite tým.', en: 'Good practice without AI changes {k} by {p}. You can get that gain without AI (batches, routes, ABC, weekly reorder point); start there.' },
  },
  q2: {
    h: { sk: '2. Oplatí sa AI a aká dobrá musí byť?', en: '2. Does AI pay off, and how good must it be?' },
    cmp: { sk: 'Dobrá prax → AI (s vedúcim aj sama)', en: 'Good practice → AI (with a supervisor and alone)' },
    ok: { sk: 'Pri vašich nastaveniach AI mení {k} o {h} s vedúcim a o {a} sama (oproti dobrej praxi).', en: 'With your settings the AI changes {k} by {h} with a supervisor and by {a} alone (versus good practice).' },
    onlyAuto: { sk: 'S vedúcim sa AI pri týchto nastaveniach neoplatí ({k} {h} oproti dobrej praxi). Bez dohľadu by bola lacnejšia ({a}), ale uplatnila by {n} škodlivých návrhov za obdobie. „AI sama“ je porovnávací režim, nie odporúčanie; koľko dohľadu by stačilo, ukazuje mapa prahov.', en: 'With a supervisor the AI does not pay off with these settings ({k} {h} versus good practice). Without oversight it would be cheaper ({a}) but would apply {n} harmful proposals over the period. "AI alone" is a comparison mode, not a recommendation; how much oversight would be enough is shown by the threshold map.' },
    breakEven: { sk: 'Cena AI nebola zadaná: AI by sa oplatila, len ak stojí menej ako {x} € ročne (jednorazové zavedenie rozpočítané na 3 roky).', en: 'The AI price was not entered: the AI would pay off only if it costs less than €{x} a year (one-off implementation spread over 3 years).' },
    breakEvenAuto: { sk: 'Cena AI nebola zadaná: AI sama (bez dohľadu) by sa oplatila, len ak stojí menej ako {x} € ročne (zavedenie rozpočítané na 3 roky).', en: 'The AI price was not entered: the AI alone (without oversight) would pay off only if it costs less than €{x} a year (implementation spread over 3 years).' },
    net: { sk: 'Po odpočítaní zadanej ceny AI (zavedenie na 3 roky) ostáva ročne {x} €.', en: 'After deducting the entered AI price (implementation over 3 years) €{x} a year remains.' },
    noAiCost: { sk: 'Cena AI nebola zadaná; s ňou by bol výsledok ešte horší.', en: 'The AI price was not entered; with it the result would be even worse.' },
    quick: { sk: '(rýchla mapa: 1 opakovanie, len váš čas vedúceho; presnejšia mapa je v sekcii Pripravenosť)', en: '(quick map: 1 replication, only your supervisor time; a more precise map is in the Readiness section)' },
    bad: { sk: 'Pri vašich nastaveniach AI oproti dobrej praxi nepomáha: {k} {h} s vedúcim, {a} sama.', en: 'With your settings the AI does not help versus good practice: {k} {h} with a supervisor, {a} alone.' },
    map: { sk: 'Mapa prahov: {t}', en: 'Threshold map: {t}' },
    noMap: { sk: 'Ako dobrá musí AI byť, ukáže mapa prahov (sekcia Pripravenosť skladu na AI).', en: 'How good the AI must be is shown by the threshold map (Warehouse readiness for AI section).' },
    delay: { sk: 'Tento prah závisí od predpokladanej ceny meškania (citlivosť pod mapou).', en: 'This threshold depends on the assumed cost of delay (sensitivity below the map).' },
    thrOk: { sk: 'pri {m} min vedúceho stačí presnosť klasickej metódy', en: 'with {m} min of supervisor time the accuracy of a classical method is enough' },
    thrNeed: { sk: 'pri {m} min vedúceho musí byť AI aspoň o {e} % presnejšia ako klasická metóda (publikované strojové učenie: ~3 % na úrovni položky)', en: 'with {m} min of supervisor time the AI must be at least {e} % more accurate than a classical method (published machine learning: ~3 % at item level)' },
    thrNone: { sk: 'pri {m} min vedúceho sa AI neoplatí v žiadnom riadku mapy', en: 'with {m} min of supervisor time the AI does not pay off in any row of the map' },
  },
  q3: {
    h: { sk: '3. Máte ľudí a čas na dohľad a oplatí sa?', en: '3. Do you have people and time for oversight, and is it worth it?' },
    cmp: { sk: 'AI + vedúci → AI sama', en: 'AI + supervisor → AI alone' },
    nums: { sk: 'Vedúci nestihol {x} návrhov a zachytil {c} škodlivých návrhov (hranice ďalších {b}).', en: 'The supervisor could not review {x} of proposals and caught {c} of harmful proposals (the bounds another {b}).' },
    ok: { sk: 'S vedúcim je výsledok lepší alebo rovnaký ako bez neho ({k} {d} oproti AI samej): dohľad sa oplatí.', en: 'With a supervisor the result is better or equal ({k} {d} versus AI alone): oversight is worth it.' },
    warn: { sk: 'S vedúcim je výsledok horší ako bez neho ({k} {d} oproti AI samej): čas a omyly vedúceho stoja viac, ako zachytí. Vysokorizikový by systém bol len vtedy, ak by prideľoval úlohy podľa správania alebo vlastností pracovníkov alebo ich hodnotil (AI Act, príloha III bod 4); vtedy je ľudský dohľad (čl. 14) povinný a treba ho zefektívniť (menej, ale väčších návrhov).', en: 'With a supervisor the result is worse than without ({k} {d} versus AI alone): the supervisor\'s time and errors cost more than they catch. If the system were high-risk (AI Act, Annex III point 4), oversight is mandatory anyway; then oversight must become more efficient (fewer, larger proposals).' },
  },
  q4: {
    h: { sk: '4. Viete AI zaviesť bezpečne?', en: '4. Can you introduce AI safely?' },
    cmp: { sk: 'AI v tieni: najprv len zapisuje, zapne sa len to, čo sa osvedčí', en: 'Shadow AI: first only records, only what proves itself is switched on' },
    on: { sk: 'Po skúšobnom období by sa zaplo: {x}.', en: 'After the trial period this would switch on: {x}.' },
    off: { sk: 'Ostalo by vypnuté: {x}.', en: 'Would stay off: {x}.' },
    none: { sk: 'Počas skúšky sa neosvedčila žiadna časť AI: tieňový režim by AI nezapol.', en: 'No part of the AI proved itself during the trial: shadow mode would not switch the AI on.' },
    vs: { sk: 'Tieň oproti dobrej praxi: {k} {p}.', en: 'Shadow versus good practice: {k} {p}.' },
    small: { sk: 'Bezpečne áno, ale prínos takmer žiadny ({k} {p} oproti dobrej praxi): zaplo sa len {x}.', en: 'Safely yes, but with almost no benefit ({k} {p} versus good practice): only {x} switched on.' },
    crit: { sk: 'Skúška trvala {n} pracovných dní; pri kratšej skúške rozhoduje viac náhoda. Kritériá zapnutia a namerané hodnoty sú v sekcii AI v tieni.', en: 'The trial lasted {n} working days; a shorter trial leaves more to chance. The switch-on criteria and measured values are in the Shadow AI section.' },
    worse: { sk: 'Skúška teda zapne aj časti, ktoré sa neskôr neoplatia: pravidlo zapnutia (čo sa počíta za „osvedčilo sa“) treba sprísniť alebo merať na nákladoch.', en: 'So the trial also switches on parts that do not pay off later: the switch-on rule (what counts as "proved itself") must be stricter or measured on cost.' },
  },
  rob: {
    ok: { sk: 'Platí aj pri cene meškania 0 až {d} % hodnoty riadku za deň.', en: 'Holds for a delay cost of 0 to {d} % of line value per day too.' },
    no: { sk: 'Závisí od predpokladanej ceny meškania: bez nej {a}, pri {d} % za deň {b}.', en: 'Depends on the assumed delay cost: without it {a}, at {d} % per day {b}.' },
    share: { sk: 'Cena meškania je predpoklad autora (nezadali ste ju) a tvorí až {s} % nákladov.', en: 'The delay cost is the author\'s assumption (you did not enter it) and makes up as much as {s} % of the cost.' },
  },
  hero: {
    basics: { sk: 'Najprv základy: dobrá prax bez AI mení {k} o {p}', en: 'Basics first: good practice without AI changes {k} by {p}' },
    noPay: { sk: 'AI sa pri vašich nastaveniach oproti dobrej praxi neoplatí', en: 'With your settings AI does not pay off versus good practice' },
    pay: { sk: 'AI sa oplatí za podmienok uvedených nižšie', en: 'AI pays off under the conditions below' },
    then: { sk: '; potom AI: {x}', en: '; then AI: {x}' },
    yes: { sk: 'oplatí sa', en: 'pays off' }, no: { sk: 'neoplatí sa', en: 'does not pay off' }, onlyAuto: { sk: 's vedúcim sa neoplatí; bez dohľadu len za cenu {n} uplatnených škodlivých návrhov', en: 'not with a supervisor; without oversight only at the price of {n} harmful proposals applied' },
    payAuto: { sk: 'S vedúcim sa AI pri vašich nastaveniach neoplatí; bez dohľadu by bola lacnejšia len za cenu {n} uplatnených škodlivých návrhov', en: 'With your settings AI does not pay off with a supervisor; without oversight it would be cheaper only at the price of {n} harmful proposals applied' },
    noDelay: { sk: ' (bez ceny meškania {p})', en: ' (without the delay cost {p})' },
    ifCost: { sk: ', ak stojí menej ako {x} € ročne', en: ' if it costs less than €{x} a year' },
    thrNeed: { sk: 'AI by musela byť aspoň o {e} % presnejšia ako klasická metóda (pri {m} min vedúceho denne).', en: 'The AI would have to be at least {e} % more accurate than a classical method (with {m} min of supervisor time a day).' },
    thrOk: { sk: 'Pri {m} min vedúceho denne stačí presnosť klasickej metódy.', en: 'With {m} min of supervisor time a day the accuracy of a classical method is enough.' },
    thrNone: { sk: 'Pri {m} min vedúceho denne sa AI neoplatí ani pri výrazne presnejšej predpovedi.', en: 'With {m} min of supervisor time a day the AI does not pay off even with a much more accurate forecast.' },
  },
};

// zmena kľúčovej metriky medzi dvoma režimami: peniaze (ak sú sadzby), inak hodnota zásob, inak chôdza; plus vybavenosť (p. b.)
function pairRel(R, a, b, key) { const p = R.pairs?.find(x => x.a === a && x.b === b); const k = p?.kpis.find(x => x.key === key); return k?.rel?.mean ?? null; }
function metricOf(R) {
  if (R.money?.keys?.length && R.money.modes) return 'cost';
  return R.pairs?.some(p => p.kpis.some(k => k.key === 'stockValue' && k.rel?.mean != null)) ? 'stock' : 'travel';
}
function change(R, a, b) {
  const m = metricOf(R);
  if (m === 'cost') {
    // money.modes[x].rel je oproti moneyRef: best -> baseline, AI režimy -> best
    if (a === 'baseline' && b === 'best') return R.money.modes.best?.rel?.mean ?? null;
    if (a === 'best') return R.money.modes[b]?.rel?.mean ?? null;
    const T = R.money.table; // AI + vedúci vs AI sama: z ročnej tabuľky nákladov
    return T?.[a]?.total && T?.[b]?.total ? ((T[b].total - T[a].total) / Math.abs(T[a].total)) * 100 : null;
  }
  return pairRel(R, a, b, m === 'stock' ? 'stockValue' : 'travel');
}

// bod 12 revízie: o koľko % je AI + vedúci drahší (horší) ako AI sama; kladné = dohľad stojí viac, ako zachytí
export function oversightNet(R) {
  const m = metricOf(R);
  const d3 = m === 'cost' ? change(R, 'auto', 'hitl') : pairRel(R, 'hitl', 'auto', m === 'stock' ? 'stockValue' : 'travel');
  return m === 'cost' ? d3 : d3 == null ? null : -d3;
}
// bod 4: obstojí verdikt pri cene meškania 0× až 2×? test(x) = verdikt pre hodnotu x
function delayNote(R, key, test) {
  const D = R.delayRobust;
  if (!D || D.some(x => x[key] == null)) return '';
  const d0 = D.find(x => x.f === 0), d2 = D.find(x => x.f === 2);
  return new Set(D.map(x => test(x[key]))).size === 1 ? q('rob.ok', { d: fmt(d2.d, 1) }) : q('rob.no', { a: pct(d0[key]), b: pct(d2[key]), d: fmt(d2.d, 1) });
}
// bod 3: cena AI. Ak ju firma nezadala, verdikt „oplatí sa“ sa nahradí cenou, pri ktorej sa AI ešte oplatí (break-even)
function aiCost(R, mode) {
  const v = R.money?.modes?.[mode], s0 = v?.annualSaving?.mean;
  const yearly = R.moneyVals?.aiYearly, one = Number(R.moneyVals?.aiOneOff) || 0;
  if (s0 == null || !isFinite(s0)) return null;
  return { given: yearly != null, net: yearly != null ? s0 - yearly - one / 3 : null, breakEven: s0 - one / 3 };
}

export function readinessQuestions(R, supMin) {
  const m = metricOf(R), kName = L(QX[m === 'cost' ? 'cost' : m === 'stock' ? 'stock' : 'travel']);
  const out = [];
  // Q1
  const c1 = change(R, 'baseline', 'best');
  const lim1 = m === 'travel' ? -10 : -5;
  let t1 = c1 == null ? '' : q(c1 <= lim1 ? 'q1.warn' : 'q1.ok', { k: kName, p: pct(c1) });
  if (m === 'cost' && c1 != null) {
    t1 += ` ${delayNote(R, 'best', (x) => x <= lim1)}`;
    if (R.delayShare > 25 && !R.delayOwn) t1 += ` ${q('rob.share', { s: fmt(R.delayShare, 0) })}`;
  }
  const c1NoDelay = R.delayRobust?.find(x => x.f === 0)?.best ?? null;
  out.push({ id: 'q1', st: c1 == null ? 'na' : c1 <= lim1 ? 'warn' : 'ok', text: t1.trim(), c: c1, c0: c1NoDelay });
  // Q2
  const h = change(R, 'best', 'hitl'), a = change(R, 'best', 'auto');
  const cH = m === 'cost' ? aiCost(R, 'hitl') : null, cA = m === 'cost' ? aiCost(R, 'auto') : null;
  // s cenou AI rozhoduje čistá ročná úspora; bez nej zmena nákladov (a vypíše sa break-even)
  const payH = h != null && h < -0.5 && (!cH?.given || cH.net > 0), payA = a != null && a < -0.5 && (!cA?.given || cA.net > 0), pays = payH || payA;
  const harmA = R.harm?.auto?.applied;
  let t2 = h == null && a == null ? '' : q(payH ? 'q2.ok' : payA ? 'q2.onlyAuto' : 'q2.bad', { k: kName, h: pct(h), a: pct(a), n: harmA != null ? fmt(harmA, 0) : '—' });
  const be = payH ? cH : payA ? cA : null;
  if (be && !be.given && be.breakEven > 0) t2 += ` ${q(payH ? 'q2.breakEven' : 'q2.breakEvenAuto', { x: fmt(be.breakEven, 0) })}`;
  else if (be?.given) t2 += ` ${q('q2.net', { x: fmt(be.net, 0) })}`;
  else if (m === 'cost' && !pays && (cH || cA) && !(cH?.given || cA?.given)) t2 += ` ${q('q2.noAiCost')}`;
  if (m === 'cost') t2 += ` ${delayNote(R, payH || !payA ? 'hitl' : 'auto', (x) => x < -0.5)}`;
  const map = R.readyMap;
  if (map) {
    const tt = map.thr[supMin];
    const s1 = !tt || tt.err == null ? q('q2.thrNone', { m: fmt(supMin) }) : tt.err >= 0 ? q('q2.thrOk', { m: fmt(supMin) }) : q('q2.thrNeed', { m: fmt(supMin), e: fmt(-tt.err) });
    t2 += ` ${q('q2.map', { t: s1 })}${map.quick ? ` ${q('q2.quick')}` : ''}.`;
    if (map.delaySens?.[supMin]) t2 += ` ${q('q2.delay')}`;
  } else t2 += ` ${q('q2.noMap')}`;
  out.push({ id: 'q2', st: h == null && a == null ? 'na' : payH ? 'ok' : payA ? 'warn' : 'bad', text: t2.replace(/\s+/g, ' ').trim(), pays, payH, payA, be, harmA });
  // Q3
  const H = R.harm?.hitl;
  const d = oversightNet(R);
  const nums = R.reviewStats || H ? q('q3.nums', { x: `${fmt(R.reviewStats?.expiredPct, 0)} %`, c: H?.proposed ? `${fmt((100 * H.caughtSup) / H.proposed, 0)} %` : '—', b: H?.proposed ? `${fmt((100 * H.caughtBounds) / H.proposed, 0)} %` : '—' }) : '';
  let t3 = `${d == null ? '' : q(d <= 0.5 ? 'q3.ok' : 'q3.warn', { k: kName, d: pct(d) })} ${nums}`;
  if (m === 'cost' && d != null) t3 += ` ${delayNote(R, 'hitlVsAuto', (x) => x <= 0.5)}`;
  out.push({ id: 'q3', st: d == null ? 'na' : d <= 0.5 ? 'ok' : 'warn', text: t3.replace(/\s+/g, ' ').trim() });
  // Q4
  const sh = R.shadow || [];
  const name = (x) => (lang() === 'en' ? x.componentEn : x.componentSk);
  const on = sh.filter(x => x.on).map(name), off = sh.filter(x => !x.on).map(name);
  const c4 = change(R, 'best', 'shadow');
  // zapnuté časti, ktoré oproti dobrej praxi nič neprinesú, nie sú „bezpečné zavedenie“
  const shWorse = c4 != null && c4 > 0.5;
  // bod 13: bezpečne áno, ale takmer bez prínosu
  const small = on.length && !shWorse && c4 != null && Math.abs(c4) < 1;
  let t4 = !sh.length ? '' : small ? q('q4.small', { k: kName, p: pct(c4), x: on.join(', ') }) : on.length ? `${q('q4.on', { x: on.join(', ') })}${off.length ? ` ${q('q4.off', { x: off.join(', ') })}` : ''}` : q('q4.none');
  if (small && off.length) t4 += ` ${q('q4.off', { x: off.join(', ') })}`;
  if (c4 != null && !small) t4 += ` ${q('q4.vs', { k: kName, p: pct(c4) })}`;
  if (on.length && shWorse) t4 += ` ${q('q4.worse')}`;
  if (sh.length) t4 += ` ${q('q4.crit', { n: fmt(sh[0]?.trialDays ?? 20) })}`;
  out.push({ id: 'q4', st: !sh.length ? 'na' : on.length && !shWorse ? 'ok' : 'warn', text: t4.trim() });
  return out;
}

export function readinessHero(R, supMin) {
  const Q = readinessQuestions(R, supMin);
  const q1 = Q[0], q2 = Q[1];
  const m = metricOf(R), kName = L(QX[m === 'cost' ? 'cost' : m === 'stock' ? 'stock' : 'travel']);
  // bod 4: pri nákladoch aj zmena bez ceny meškania
  const nd = m === 'cost' && q1.c0 != null ? q('hero.noDelay', { p: pct(q1.c0) }) : '';
  // bod 10: odporúčanie bez dohľadu sa nikdy neukáže bez počtu škodlivých zmien, ktoré by AI uplatnila
  const harmN = q2.harmA != null ? fmt(q2.harmA, 0) : '—';
  // bod 3: bez zadanej ceny AI sa namiesto „oplatí sa“ uvedie najvyššia ročná cena AI, pri ktorej sa ešte oplatí
  const beTxt = q2.be && !q2.be.given && q2.be.breakEven > 0 ? q('hero.ifCost', { x: fmt(q2.be.breakEven, 0) }) : '';
  const then = q2.st === 'ok' ? L(QX.hero.yes) + beTxt : q2.st === 'warn' ? q('hero.onlyAuto', { n: harmN }) : q2.st === 'bad' ? L(QX.hero.no) : '';
  // bod 9: prah z mapy jednou vetou
  const map = R.readyMap, tt = map?.thr?.[supMin];
  const thr = !map ? '' : !tt || tt.err == null ? ` ${q('hero.thrNone', { m: fmt(supMin) })}` : tt.err < 0 ? ` ${q('hero.thrNeed', { e: fmt(-tt.err), m: fmt(supMin) })}` : ` ${q('hero.thrOk', { m: fmt(supMin) })}`;
  if (q1.st === 'warn') return q('hero.basics', { k: kName, p: pct(q1.c) }) + nd + (then ? q('hero.then', { x: then }) : '') + '.' + thr;
  if (q2.st === 'bad') return `${q('hero.noPay')}.${thr}`;
  if (q2.st === 'warn') return `${q('hero.payAuto', { n: harmN })}.${thr}`;
  if (q2.st === 'ok') return `${q('hero.pay')}${beTxt}.${thr}`;
  return null;
}

export function questionsHtml(R, supMin) {
  const Q = readinessQuestions(R, supMin);
  const icon = { ok: '✓', warn: '!', bad: '✕', na: '–' };
  const stOf = (id, st) => (id === 'q1' ? { ok: 'ok', warn: 'warn', na: 'na' }[st] : st);
  // Q1: „pozor“ = najprv základy; pri ostatných otázkach áno/pozor/nie
  const label = (x) => (x.id === 'q1' ? L(QX.st[x.st === 'ok' ? 'ok' : x.st]) : L(QX.st[x.st]));
  return `<section class="card" id="sec-q"><h3>${esc(L(QX.h))}</h3><p class="muted small">${esc(L(QX.lead))}</p>
    <div class="qgrid">${Q.map(x => `<div class="qcard rd-${stOf(x.id, x.st)}"><div class="qhead"><span class="rd-ic" aria-hidden="true">${icon[x.st]}</span><b>${esc(L(QX[x.id].h))}</b> <span class="rd-st">${esc(label(x))}</span></div>
      <p class="muted small">${esc(L(QX[x.id].cmp))}</p><p class="small">${esc(x.text || L(QX.st.na))}</p></div>`).join('')}</div></section>`;
}

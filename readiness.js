// Pripravenosť skladu na AI (revízia témy 2026-11-25): kontrolný zoznam a mapa prahov.
// Otázka už nie je „čo urobí AI“, ale „aká dobrá musí byť AI a aký pripravený musí byť sklad, aby sa oplatila“.
// AI je tu parametrická: jej kvalitu udáva vlastná chyba predpovede (aiErrPct) navyše k metóde z literatúry.
// Všetko sa počíta v prehliadači; do exportu idú len percentá a stavy.
import { lang } from './i18n.js';
import { costLines } from './stats.js';
import { sectionCite } from './explain.js';
import { oversightNet } from './questions.js';

const L = (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang()] ?? o.sk);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)} %`);
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

// osi mapy: vlastná chyba AI (σ lognormálnej chyby, %) a čas vedúceho (min/deň)
// záporná chyba = AI presnejšia ako metóda z literatúry (odstráni daný podiel chyby), kladná = horšia (šum navyše)
// −5…0 % = rozsah, ktorý publikované ML dosahuje na úrovni položky (M5: 3,4 %; replikácia na Walmart ≈ 0); −10 % a viac = nad publikovanými výsledkami
export const RM_ERRS = [-50, -25, -10, -5, 0, 25];
export const RM_LIT = [-5, 0];
// kritická revízia 2026-11-25: A3 = opakovania na bunku, A1 = ceny meškania, pri ktorých sa prahy prepočítajú (% hodnoty riadku za deň; predpoklad autora)
export const RM_REPS = 3;
export const RM_DELAYS = [0.5, 2, 5];
export const RM_SUPS = [15, 30, 60];
// hranice verdiktu bunky (predpoklad autora): rozdiel do ±0,5 % je „rovnaké“, služba môže klesnúť najviac o 0,5 p. b.
export const RM_EPS = 0.5, RM_FILL_TOL = 0.5;

export const RX = {
  title: { sk: 'Pripravenosť skladu na AI', en: 'Warehouse readiness for AI' },
  lead: { sk: 'Simulátor nemeria konkrétny produkt AI. Meria váš sklad: aká presná musí byť AI a koľko času vedúceho treba, aby sa automatizované plánovanie oproti dobrej praxi oplatilo. Výsledok je požiadavka, ktorú môžete dať dodávateľovi.', en: 'The simulator does not measure a specific AI product. It measures your warehouse: how accurate an AI must be and how much supervisor time is needed for automated planning to pay off against good practice. The result is a requirement you can give to a vendor.' },
  checkH: { sk: 'Kontrolný zoznam', en: 'Checklist' },
  checkSrc: { sk: 'Pripravenosť organizácie na AI má viac oblastí ako len údaje (napr. 5 kategórií faktorov z rozhovorov s 25 expertmi na AI). Simulátor overí len to, čo vidí vo vašich údajoch: údaje a čas ľudí. Ostatné oblasti zisťuje dotazník.', en: 'Organisational readiness for AI covers more than data (e.g. 5 categories of factors from interviews with 25 AI experts). The simulator checks only what it can see in your data: data and people\'s time. The other areas are covered by the questionnaire.' },
  mapH: { sk: 'Mapa prahov: kvalita AI × čas vedúceho', en: 'Threshold map: AI quality × supervisor time' },
  mapLead: { sk: 'Každá bunka je priemer {r} opakovaní (1 = vaše pôvodné objednávky, ďalšie = týždne dopytu vybrané z histórie), každé porovnané s dobrou praxou bez AI v tom istom opakovaní. Riadky: presnosť predpovede AI oproti metóde z literatúry (0 = rovnako presná, −25 % = odstráni štvrtinu chyby, +25 % = náhodná chyba navyše). Stĺpce: minúty vedúceho denne; „AI sama“ = bez človeka. Bunka: {m} · zmena vybavenosti riadkov (p. b.).', en: 'Each cell is the mean of {r} replications (1 = your original orders, the others = demand weeks drawn from your history), each compared with good practice without AI in the same replication. Rows: the AI\'s forecast accuracy versus the literature method (0 = equally accurate, −25 % = removes a quarter of the error, +25 % = extra random error). Columns: supervisor minutes per day; "AI alone" = no person. Cell: {m} · change in line fill rate (pp).' },
  mCost: { sk: 'zmena nákladov', en: 'change in cost' },
  mStock: { sk: 'zmena hodnoty zásob', en: 'change in stock value' },
  legend: { sk: 'Zelená: lacnejšie a služba neklesla o viac ako 0,5 p. b. (pri nákladoch o viac ako 2 p. b., lebo náklady už obsahujú cenu meškania) · Žltá: zmiešaný výsledok · Červená: drahšie bez lepšej služby alebo služba klesla o viac ako 2 p. b. Hranice sú predpoklad autora.', en: 'Green: cheaper and service did not drop by more than 0.5 pp (2 pp for cost, since cost already includes the price of delays) · Yellow: mixed result · Red: more expensive without better service, or service dropped by more than 2 pp. The limits are the author\'s assumption.' },
  errRowBetter: { sk: 'AI presnejšia o {e} %', en: 'AI {e} % more accurate' },
  errRowSame: { sk: 'AI ako metóda z literatúry', en: 'AI as the literature method' },
  errRowWorse: { sk: 'AI s chybou +{e} %', en: 'AI with error +{e} %' },
  supCol: { sk: '{m} min', en: '{m} min' },
  auto: { sk: 'AI sama', en: 'AI alone' },
  you: { sk: 'vaše nastavenie', en: 'your setting' },
  litTag: { sk: 'rozsah z literatúry', en: 'range in the literature' },
  litNote: { sk: 'Čo dosahuje skutočná AI podľa publikovaných výsledkov: v súťaži M5 (Walmart, 42 840 radov) bola víťazná metóda strojového učenia o 22,4 % presnejšia ako exponenciálne vyrovnávanie naprieč všetkými úrovňami agregácie, ale na úrovni jednej položky v predajni len o 3,4 %; v replikácii na údajoch Walmart položka-predajňa bolo exponenciálne vyrovnávanie dokonca o 0,4–0,6 % presnejšie. Predpovedné modely postavené na jazykových modeloch neboli lepšie ako jednoduché modely bez jazykového modelu a predtrénované modely časových radov sa vyrovnajú metódam trénovaným na konkrétnych dátach. Riadky −5 % až 0 % (orámované) sú preto rozsah, ktorý sa dá od AI na úrovni položky dnes očakávať; −10 % a viac je nad publikovanými výsledkami. Pre malé a stredné podniky vychádzajú pri hodnotení presnosti spolu s nárokmi na znalosti a výpočtový výkon ako najvhodnejšie štatistické metódy (Kolková & Ključnikov 2022).', en: 'What a real AI achieves in published results: in the M5 competition (Walmart, 42,840 series) the winning machine-learning method was 22.4 % more accurate than exponential smoothing across all aggregation levels, but only 3.4 % at the level of one item in one store; in a replication on Walmart item-store data, exponential smoothing was even 0.4–0.6 % more accurate. Forecasters built on language models were no better than simple models without the language model, and pretrained time-series models are on a par with methods trained on the specific data. Rows −5 % to 0 % (framed) are therefore the range one can expect from an AI at item level today; −10 % and beyond is above published results. For small and medium-sized firms, statistical methods come out as the most suitable once accuracy is weighed together with the demands on know-how and computing power (Kolková & Ključnikov 2022).' },
  vendorLit: { sk: 'Pre porovnanie: publikované zlepšenie strojového učenia na úrovni položky je okolo 3 %. Ak dodávateľ sľubuje viac, nech to ukáže na vašich údajoch.', en: 'For comparison: the published machine-learning gain at item level is about 3 %. If a vendor promises more, ask them to show it on your data.' },
  run: { sk: 'Spustiť mapu prahov ({n} behov, {r} opakovania na bunku)', en: 'Run the threshold map ({n} runs, {r} replications per cell)' },
  range: { sk: 'opakovania: {a} až {b}', en: 'replications: {a} to {b}' },
  split: { sk: 'Bunky s prerušovaným okrajom: jednotlivé opakovania dali rôzny verdikt, výsledok v nich nie je istý. Prah sa počíta z priemeru.', en: 'Cells with a dashed border: the replications gave different verdicts, so the result there is uncertain. The threshold is computed from the mean.' },
  delayH: { sk: 'Citlivosť na cenu meškania', en: 'Sensitivity to the cost of delay' },
  delayLead: { sk: 'Náklady obsahujú cenu čakania riadku na tovar ({d} % hodnoty riadku za deň). Pre malé a stredné firmy sa táto cena nedá prevziať z literatúry a výsledok mapy od nej závisí. Preto sa prahy prepočítajú pre viac hodnôt (z tých istých behov, nič sa nespúšťa znova).', en: 'The cost includes the price of a line waiting for stock ({d} % of the line value per day). For small and medium firms this price cannot be taken from the literature, and the map result depends on it. The thresholds are therefore recomputed for several values (from the same runs; nothing is run again).' },
  delayRow: { sk: '{d} % za deň', en: '{d} % per day' },
  sBetter: { sk: 'o {e} % presnejšia', en: '{e} % more accurate' },
  sSame: { sk: 'ako klasická metóda', en: 'as a classical method' },
  sWorse: { sk: 'znesie chybu +{e} %', en: 'tolerates error +{e} %' },
  sNone: { sk: 'neoplatí sa', en: 'does not pay off' },
  sMixed: { sk: 'zmiešané', en: 'mixed' },
  delaySame: { sk: 'Prahy sa pri cene meškania {a} až {b} % za deň nemenia: výsledok je voči tomuto predpokladu odolný.', en: 'The thresholds do not change for a delay cost of {a} to {b} % per day: the result is robust to this assumption.' },
  delayDiff: { sk: 'Pri {m} min vedúceho prah závisí od ceny meškania: pri {dlo} % za deň „{lo}“, pri {dhi} % za deň „{hi}“. Ak cenu meškania poznáte (napr. z penále v zmluvách alebo zo straty zákazníkov), zadajte ju v kroku Peniaze.', en: 'With {m} min of supervisor time the threshold depends on the delay cost: at {dlo} % per day "{lo}", at {dhi} % per day "{hi}". If you know your delay cost (e.g. from contract penalties or lost customers), enter it in the Money step.' },
  delayOther: { sk: 'Pri vašom čase vedúceho sa prah s cenou meškania nemení, v iných stĺpcoch áno (tabuľka).', en: 'With your supervisor time the threshold does not change with the delay cost; in other columns it does (table).' },
  stop: { sk: 'Zastaviť', en: 'Stop' },
  ovNet: { sk: 'Dohľad však pri týchto nastaveniach stojí viac, ako zachytí: AI s vedúcim je o {d} drahšia ako AI sama (otázka 3).', en: 'However, with these settings oversight costs more than it catches: AI with a supervisor is {d} more expensive than AI alone (question 3).' },
  delayCheck: { sk: 'Pozor: tento prah závisí od predpokladanej ceny meškania (citlivosť pod mapou).', en: 'Caution: this threshold depends on the assumed cost of delay (sensitivity below the map).' },
  running: { sk: 'Počíta sa mapa prahov: beh {i} z {n}…', en: 'Computing the threshold map: run {i} of {n}…' },
  runningQuick: { sk: 'Počíta sa rýchla mapa prahov: beh {i} z {n}…', en: 'Computing the quick threshold map: run {i} of {n}…' },
  quickNote: { sk: 'Rýchla mapa: spustila sa sama po simulácii, 1 opakovanie a len váš čas vedúceho. Prahy sú orientačné; plná mapa (3 opakovania, viac časov vedúceho) je tlačidlom nižšie.', en: 'Quick map: it ran by itself after the simulation, with 1 replication and only your supervisor time. The thresholds are indicative; the full map (3 replications, more supervisor times) is under the button below.' },
  thrH: { sk: 'Čo z mapy vyplýva', en: 'What the map says' },
  thrBetter: { sk: 'Pri {m} min vedúceho denne sa AI oplatí, len ak je aspoň o {e} % presnejšia ako metóda predpovede z literatúry.', en: 'With {m} min of supervisor time a day, the AI pays off only if it is at least {e} % more accurate than the literature forecasting method.' },
  thrSame: { sk: 'Pri {m} min vedúceho denne sa AI oplatí, ak je aspoň taká presná ako metóda predpovede z literatúry.', en: 'With {m} min of supervisor time a day, the AI pays off if it is at least as accurate as the literature forecasting method.' },
  thrWorse: { sk: 'Pri {m} min vedúceho denne sa AI oplatí aj s chybou o {e} % väčšou ako metóda z literatúry.', en: 'With {m} min of supervisor time a day, the AI pays off even with an error {e} % larger than the literature method.' },
  thrNone: { sk: 'Pri {m} min vedúceho denne sa AI neoplatí v žiadnom riadku mapy, ani keď je o {e} % presnejšia ako metóda z literatúry.', en: 'With {m} min of supervisor time a day, the AI does not pay off in any row of the map, not even when it is {e} % more accurate than the literature method.' },
  thrAutoBetter: { sk: 'Bez človeka (AI sama) sa oplatí, len ak je aspoň o {e} % presnejšia ako metóda z literatúry.', en: 'Without a person (AI alone) it pays off only if it is at least {e} % more accurate than the literature method.' },
  thrAutoSame: { sk: 'Bez človeka (AI sama) sa oplatí, ak je aspoň taká presná ako metóda z literatúry.', en: 'Without a person (AI alone) it pays off if it is at least as accurate as the literature method.' },
  thrAutoOk: { sk: 'Bez človeka (AI sama) sa oplatí do chyby +{e} % oproti metóde z literatúry.', en: 'Without a person (AI alone) it pays off up to an error of +{e} % versus the literature method.' },
  thrMixed: { sk: '{m}: zmiešaný výsledok (menej zásob, ale horšia služba). Bez sadzieb sa nedá rozhodnúť, čo prevažuje; zadajte mzdy a náklady držania zásob (krok Peniaze) a spustite mapu znova.', en: '{m}: mixed result (less stock but worse service). Without rates it cannot be decided which weighs more; enter wages and holding costs (Money step) and run the map again.' },
  thrAutoNone: { sk: 'Bez človeka (AI sama) sa neoplatí v žiadnom riadku mapy.', en: 'Without a person (AI alone) it does not pay off in any row of the map.' },
  vendorBetter: { sk: 'Požiadavka pre dodávateľa: na vašich položkách musí AI znížiť chybu predpovede aspoň o {e} % oproti klasickej metóde (kĺzavé priemery so sezónnosťou), pri {m} min dohľadu denne. Pýtajte si porovnanie na vašich údajoch.', en: 'Requirement for a vendor: on your items the AI must cut the forecast error by at least {e} % versus a classical method (moving averages with seasonality), with {m} min of oversight a day. Ask for a comparison on your data.' },
  vendorOk: { sk: 'Požiadavka pre dodávateľa: AI musí na vašich položkách predpovedať aspoň tak presne ako klasická metóda (kĺzavé priemery so sezónnosťou), pri {m} min dohľadu denne.', en: 'Requirement for a vendor: on your items the AI must forecast at least as accurately as a classical method (moving averages with seasonality), with {m} min of oversight a day.' },
  caveat: { sk: 'Kladná chyba AI je náhodná (lognormálna) na položku a týždeň. Záporná (presnejšia AI) sa nastaví zmiešaním predpovede so skutočným budúcim dopytom: je to len nástroj na nastavenie presnosti, nie predpoveď, ktorú by sklad mal. Skutočné modely sa mýlia aj systematicky; to pokrývajú zdroje chýb A2 (výkyvy, krátka história, chybné údaje, drift, výpadky), ktoré platia v každej bunke podľa vašich nastavení. Rozsah −50 až +25 % je predpoklad autora, kým ho nepotvrdí literatúra alebo meranie skutočného modelu. Os kvality mení len predpoveď a body objednávky; ostatné časti AI (trasy, rozmiestnenie, palety) sú v každej bunke rovnaké.', en: 'A positive AI error is random (log-normal) per item and week. A negative one (a more accurate AI) is set by blending the forecast with the real future demand: it is only a device for setting accuracy, not a forecast the warehouse would have. Real models also err systematically; that is covered by the A2 failure sources (spikes, short history, faulty data, drift, outages), which apply in every cell according to your settings. The −50 to +25 % range is the author\'s assumption until literature or a measurement of a real model confirms it. The quality axis changes only the forecast and reorder points; the other AI parts (routes, slotting, pallets) are the same in every cell.' },
  st: { info: { sk: 'informácia', en: 'information' }, ok: { sk: 'v poriadku', en: 'ready' }, warn: { sk: 'pozor', en: 'caution' }, bad: { sk: 'nepripravené', en: 'not ready' }, na: { sk: 'neposúdené', en: 'not assessed' } },
  items: {
    patterns: {
      h: { sk: 'Typ dopytu po položkách', en: 'Demand pattern of your items' },
      info: { sk: 'Podiel {b} podľa typu dopytu (z týždenných predajov): pravidelný {s}, kolísavý {e}, občasný {i}, nárazový {l}, málo predajov {f}. Pri kolísavom, občasnom a nárazovom dopyte majú kĺzavé priemery veľkú chybu; pri takých položkách sa v praxi používa Crostonova metóda (Žižka & Kustka 2026). Simulácia aj mapa prahov porovnávajú AI s kĺzavými priemermi, preto si od dodávateľa AI pýtajte presnosť zvlášť na týchto položkách. Triedy podľa Syntetos, Boylan & Croston (2005).', en: 'Share of {b} by demand pattern (from weekly sales): smooth {s}, erratic {e}, intermittent {i}, lumpy {l}, too few sales {f}. With erratic, intermittent and lumpy demand, moving averages have large errors; for such items practice uses Croston\'s method (Žižka & Kustka 2026). The simulation and the threshold map compare the AI with moving averages, so ask an AI vendor for accuracy on these items separately. Classes after Syntetos, Boylan & Croston (2005).' },
      bValue: { sk: 'tržieb', en: 'sales value' }, bUnits: { sk: 'predaných kusov', en: 'units sold' },
    },
    history: {
      h: { sk: 'História objednávok', en: 'Order history' },
      ok: { sk: '{n} mesiacov: stačí aj na ročnú sezónnosť (aspoň 2 ročné cykly).', en: '{n} months: enough for yearly seasonality too (at least 2 yearly cycles).' },
      warn: { sk: '{n} mesiacov: AI sa naučí úroveň dopytu, ale nie ročnú sezónnosť (treba aspoň 24 mesiacov).', en: '{n} months: the AI can learn the demand level but not yearly seasonality (needs at least 24 months).' },
      bad: { sk: '{n} mesiacov: menej ako rok histórie; predpoveď AI bude stáť na krátkych dátach.', en: '{n} months: less than a year of history; the AI\'s forecast will rest on short data.' },
    },
    quality: {
      h: { sk: 'Kvalita údajov', en: 'Data quality' },
      ok: { sk: 'Vyradených {p} riadkov pri načítaní: údaje sú čisté.', en: '{p} of rows rejected on import: the data is clean.' },
      warn: { sk: 'Vyradených {p} riadkov pri načítaní: AI by sa učila aj z chýb, oplatí sa najprv vyčistiť zdroj.', en: '{p} of rows rejected on import: an AI would learn from errors too; clean the source first.' },
      bad: { sk: 'Vyradených {p} riadkov pri načítaní: s takými údajmi AI nasadiť nemožno.', en: '{p} of rows rejected on import: an AI cannot be deployed on data like this.' },
    },
    master: {
      h: { sk: 'Kmeňové údaje položiek', en: 'Item master data' },
      ok: { sk: 'Rozmery, hmotnosti aj ceny sú takmer pri všetkých položkách.', en: 'Dimensions, weights and prices exist for almost all items.' },
      warn: { sk: 'Chýbajú {x}: časť modulov (palety, emisie alebo peniaze) sa nedá posúdiť.', en: 'Missing: {x}. Some modules (pallets, emissions or money) cannot be assessed.' },
      bad: { sk: 'Chýbajú rozmery, hmotnosti aj ceny: AI by rozhodovala bez základných údajov.', en: 'Dimensions, weights and prices are all missing: the AI would decide without basic data.' },
      dims: { sk: 'rozmery alebo hmotnosti', en: 'dimensions or weights' }, prices: { sk: 'ceny', en: 'prices' },
    },
    basics: {
      h: { sk: 'Najprv základy (dobrá prax bez AI)', en: 'Basics first (good practice without AI)' },
      ok: { sk: 'Dobrá prax oproti dnešku mení {k} o {p}: dnešné pravidlá sú blízko dobrej praxe, ďalší krok môže byť AI.', en: 'Good practice changes {k} by {p} versus today: today\'s rules are close to good practice; AI can be the next step.' },
      warn: { sk: 'Dobrá prax bez AI by oproti dnešku zmenila {k} o {p}. Väčšinu prínosu získate bez AI; začnite tým.', en: 'Good practice without AI would change {k} by {p} versus today. You can get most of the gain without AI; start there.' },
    },
    oversight: {
      h: { sk: 'Čas vedúceho na dohľad', en: 'Supervisor time for oversight' },
      ok: { sk: 'Vedúci nestihne posúdiť {p} návrhov: dohľad je reálny.', en: 'The supervisor cannot review {p} of proposals: oversight is real.' },
      warn: { sk: 'Vedúci nestihne posúdiť {p} návrhov: dohľad je čiastočný, časť prínosu prepadne.', en: 'The supervisor cannot review {p} of proposals: oversight is partial and part of the gain expires.' },
      bad: { sk: 'Vedúci nestihne posúdiť {p} návrhov: dohľad je na papieri. Treba viac času alebo menej návrhov.', en: 'The supervisor cannot review {p} of proposals: oversight exists only on paper. More time or fewer proposals are needed.' },
    },
    threshold: {
      h: { sk: 'Prah kvality AI (z mapy)', en: 'AI quality threshold (from the map)' },
      na: { sk: 'Spustite mapu prahov nižšie.', en: 'Run the threshold map below.' },
      ok: { sk: 'AI sa oplatí už pri presnosti klasickej metódy predpovede: sklad znesie bežný model.', en: 'The AI pays off already at the accuracy of a classical forecasting method: the warehouse tolerates an ordinary model.' },
      warn: { sk: 'AI sa oplatí, len ak je aspoň o {e} % presnejšia ako klasická metóda predpovede. To je v rozsahu publikovaných výsledkov (do ~3–5 % na úrovni položky), ale treba to overiť na vašich údajoch.', en: 'The AI pays off only if it is at least {e} % more accurate than a classical forecasting method. That is within published results (up to ~3–5 % at item level), but it must be checked on your data.' },
      beyond: { sk: 'AI sa oplatí, len ak je aspoň o {e} % presnejšia ako klasická metóda predpovede. To je viac, ako publikované strojové učenie dosahuje na úrovni položky (~3 %): prínos AI v predpovedi a zásobách je tu nepravdepodobný.', en: 'The AI pays off only if it is at least {e} % more accurate than a classical forecasting method. That is more than published machine learning achieves at item level (~3 %): an AI benefit in forecasting and stock is unlikely here.' },
      bad: { sk: 'AI sa neoplatí ani vtedy, keď je o {e} % presnejšia ako klasická metóda: sklad nie je pripravený, alebo tu AI nemá čo zlepšiť.', en: 'The AI does not pay off even when it is {e} % more accurate than a classical method: the warehouse is not ready, or there is nothing here for AI to improve.' },
    },
  },
};
export const rx = (k, v) => fill(L(RX[k]), v);

// verdikt bunky: g = oplatí sa, y = zmiešané, r = neoplatí sa
// pri metrike nákladov je služba už ocenená (meškanie, stratená marža), preto stačí strážiť len veľký pokles (−2 p. b.)
export function cellVerdict(rel, dFill, metric = 'stockValue') {
  if (rel == null || dFill == null) return null;
  if (dFill < -2) return 'r';
  if (rel < -RM_EPS && dFill >= (metric === 'cost' ? -2 : -RM_FILL_TOL)) return 'g';
  if (rel > RM_EPS && dFill <= RM_FILL_TOL) return 'r';
  return 'y';
}

// metrika mapy: celkové náklady (ak firma zadala sadzby), inak hodnota zásob
export function mapMetric(R) { return R.money?.keys?.length ? 'cost' : 'stockValue'; }

// vyhodnotenie behov mapy: refs = behy dobrej praxe po opakovaniach, cells = [{ err, sup ('auto' | min), runs (rovnaké poradie opakovaní) }]
// delayPct (nepovinné) = iná cena meškania; behy sa nespúšťajú znova, mení sa len ocenenie
export function evalMap(R, refs, cells, ctx, delayPct) {
  const metric = mapMetric(R), MV = { ...(R.moneyVals || {}), ...(delayPct != null ? { delayPctDay: delayPct } : {}) };
  const val = (r) => (metric === 'cost' ? (r && ctx ? costLines(r, MV, ctx).total : null) : r?.totals?.stockValue ?? r?.totals?.stockUnits);
  const refA = Array.isArray(refs) ? refs : [refs];
  const out = cells.map(c => {
    const runs = c.runs || [c.run];
    const per = runs.map((r, i) => {
      const ref = refA[i] || refA[0], v0 = val(ref), f0 = ref?.totals?.fillRate, v = val(r), f = r?.totals?.fillRate;
      const rel = v0 == null || v == null || Math.abs(v0) < 1e-9 ? null : ((v - v0) / Math.abs(v0)) * 100;
      const dFill = f0 == null || f == null ? null : f - f0;
      return { rel, dFill, v: cellVerdict(rel, dFill, metric) };
    }).filter(p => p.rel != null && p.dFill != null);
    const mean = (k) => (per.length ? per.reduce((s, p) => s + p[k], 0) / per.length : null);
    const rel = mean('rel'), dFill = mean('dFill');
    return { err: c.err, sup: c.sup, rel, dFill, n: per.length, lo: per.length ? Math.min(...per.map(p => p.rel)) : null, hi: per.length ? Math.max(...per.map(p => p.rel)) : null, split: new Set(per.map(p => p.v)).size > 1, v: cellVerdict(rel, dFill, metric) };
  });
  // prah: najväčšia chyba, pri ktorej sú všetky menšie chyby v stĺpci zelené
  const thr = {};
  for (const sup of [...new Set(out.map(c => c.sup))]) {
    const col = out.filter(c => c.sup === sup).sort((a, b) => a.err - b.err);
    let best = null;
    for (const c of col) { if (c.v === 'g') best = c.err; else break; }
    // mixed: bez sadzieb (metrika zásob) sa výmena „menej zásob, horšia služba“ nedá rozhodnúť
    thr[sup] = { err: best, all: best != null && best === col.at(-1).err, mixed: best == null && metric !== 'cost' && col.some(c => c.v === 'y') };
  }
  return { metric, cells: out, thr, reps: Math.max(0, ...out.map(c => c.n)) };
}

// kritická revízia A1: pri metrike nákladov sa prahy prepočítajú pre viac cien meškania (RM_DELAYS + hodnota firmy)
const thrKey = (t) => (t?.mixed ? 'm' : t?.err == null ? 'n' : String(t.err));
export function evalMapFull(R, refs, cells, ctx) {
  const main = evalMap(R, refs, cells, ctx);
  if (main.metric !== 'cost') return main;
  const own = Number(R.moneyVals?.delayPctDay);
  const ds = [...new Set([...RM_DELAYS, ...(isFinite(own) ? [own] : [])])].sort((a, b) => a - b);
  const byDelay = ds.map(d => ({ d, thr: evalMap(R, refs, cells, ctx, d).thr }));
  const delaySens = Object.fromEntries(Object.keys(main.thr).map(k => [k, new Set(byDelay.map(x => thrKey(x.thr[k]))).size > 1]));
  return { ...main, byDelay, ownDelay: isFinite(own) ? own : null, delaySens };
}
const fmtD = (d) => fmt(d, Number.isInteger(d) ? 0 : 1);
const thrShort = (t) => (t?.mixed ? rx('sMixed') : t?.err == null ? rx('sNone') : t.err < 0 ? rx('sBetter', { e: fmt(-t.err, 0) }) : t.err === 0 ? rx('sSame') : rx('sWorse', { e: fmt(t.err, 0) }));
function delayHtml(map, sups, supMin) {
  const cols = [...sups, 'auto'];
  const head = `<tr><th></th>${cols.map(s => `<th>${esc(s === 'auto' ? rx('auto') : rx('supCol', { m: fmt(s, 0) }))}</th>`).join('')}</tr>`;
  const rows = map.byDelay.map(x => `<tr><th>${esc(rx('delayRow', { d: fmtD(x.d) }))}${x.d === map.ownDelay ? ` <span class="muted small">(${esc(rx('you'))})</span>` : ''}</th>${cols.map(s => `<td${map.delaySens[s] ? ' class="rm-y"' : ''}>${esc(thrShort(x.thr[s]))}</td>`).join('')}</tr>`).join('');
  const first = map.byDelay[0], last = map.byDelay.at(-1);
  const anySens = Object.values(map.delaySens).some(Boolean);
  const msg = map.delaySens[supMin] ? rx('delayDiff', { m: fmt(supMin, 0), dlo: fmtD(first.d), lo: thrShort(first.thr[supMin]), dhi: fmtD(last.d), hi: thrShort(last.thr[supMin]) })
    : anySens ? rx('delayOther') : rx('delaySame', { a: fmtD(first.d), b: fmtD(last.d) });
  return `<h4>${esc(rx('delayH'))}</h4><p class="muted small">${esc(rx('delayLead', { d: fmtD(map.ownDelay ?? 2) }))}</p>
    <div class="scrollx"><table class="kt rmap rdelay"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
    <p class="msg ${anySens ? 'warn' : 'ok'} small">${esc(msg)}</p>`;
}

// kontrolný zoznam pripravenosti z načítaných údajov, výsledkov a (ak beží) mapy
export function readinessChecklist(R, report, values, map, supMin) {
  const items = [];
  const add = (id, st, v) => items.push({ id, st, text: st === 'na' && RX.items[id].na ? L(RX.items[id].na) : fill(L(RX.items[id][st] || ''), v) });
  if (report?.dateMin && report?.dateMax) {
    const months = (Date.parse(report.dateMax) - Date.parse(report.dateMin)) / 86400000 / 30.44;
    // tolerancia ~1 mesiac: export „za posledný rok“ má často 11,9 mesiaca
    add('history', months >= 23 ? 'ok' : months >= 11 ? 'warn' : 'bad', { n: fmt(months, 0) });
  }
  if (report?.lineCount) {
    const bad = Object.values(report.counts || {}).reduce((s, x) => s + x, 0);
    const share = (100 * bad) / Math.max(1, report.lineCount + bad);
    add('quality', share <= 1 ? 'ok' : share <= 5 ? 'warn' : 'bad', { p: `${fmt(share, 1)} %` });
  }
  // typ dopytu (revízia 2026-11-30): len informácia, bez hranice „v poriadku / pozor“ (hranica by bola ďalší predpoklad autora)
  if (report?.patterns) {
    const P = report.patterns, sh = P.salesPct, q = (k) => (sh[k] == null ? '—' : `${fmt(sh[k], 0)} %`);
    add('patterns', 'info', { b: L(RX.items.patterns[P.basis === 'value' ? 'bValue' : 'bUnits']), s: q('smooth'), e: q('erratic'), i: q('intermittent'), l: q('lumpy'), f: q('few') });
  }
  if (report?.has) {
    const miss = [];
    if (!report.has.physics) miss.push(L(RX.items.master.dims));
    if (!report.has.prices) miss.push(L(RX.items.master.prices));
    add('master', miss.length === 0 ? 'ok' : miss.length === 1 ? 'warn' : 'bad', { x: miss.join(', ') });
  }
  const bp = R.pairs?.find(p => p.a === 'baseline' && p.b === 'best');
  const mb = R.money?.modes?.best?.rel?.mean;
  if (mb != null && isFinite(mb)) add('basics', mb <= -5 ? 'warn' : 'ok', { k: lang() === 'en' ? 'cost' : 'náklady', p: pct(mb, 1) });
  else {
    const tr = bp?.kpis.find(k => k.key === 'travel')?.rel?.mean;
    if (tr != null && isFinite(tr)) add('basics', tr <= -10 ? 'warn' : 'ok', { k: lang() === 'en' ? 'walking distance' : 'chôdzu', p: pct(tr, 1) });
  }
  const ex = R.reviewStats?.expiredPct;
  if (ex != null && isFinite(ex)) {
    add('oversight', ex <= 10 ? 'ok' : ex <= 30 ? 'warn' : 'bad', { p: `${fmt(ex, 0)} %` });
    // bod 12 revízie: kapacita aj hodnota dohľadu; ak dohľad stojí viac, ako zachytí (otázka 3), nie je to „v poriadku“
    const net = oversightNet(R);
    if (net != null && net > 0.5) { const it = items[items.length - 1]; if (it.st === 'ok') it.st = 'warn'; it.text += ` ${rx('ovNet', { d: pct(net, 1) })}`; }
  }
  if (!map) add('threshold', 'na', {});
  else {
    const tk = map.thr[supMin] ? supMin : Object.keys(map.thr).filter(k => k !== 'auto').map(Number).sort((a, b) => Math.abs(a - supMin) - Math.abs(b - supMin))[0];
    const t = map.thr[tk];
    const best = Math.min(...map.cells.map(c => c.err));
    if (t?.mixed) add('threshold', 'warn', { e: '' }), items[items.length - 1].text = rx('thrMixed', { m: L(RX.items.threshold.h) });
    else if (!t || t.err == null) add('threshold', 'bad', { e: fmt(-best, 0) });
    else if (t.err >= 0) add('threshold', 'ok', {});
    else if (t.err >= -5) add('threshold', 'warn', { e: fmt(-t.err, 0) });
    else items.push({ id: 'threshold', st: 'bad', text: fill(L(RX.items.threshold.beyond), { e: fmt(-t.err, 0) }) });
    if (map.delaySens?.[tk]) items[items.length - 1].text += ` ${rx('delayCheck')}`;
  }
  return items;
}

export function readinessHtml(R, report, values, opts) {
  const { running, supMin, nRuns, reps = RM_REPS } = opts;
  const map = R.readyMap || null;
  const items = readinessChecklist(R, report, values, map, supMin);
  const icon = { ok: '✓', warn: '!', bad: '✕', na: '–', info: 'i' };
  const list = `<ul class="ready-list">${items.map(i => `<li class="rd-${i.st}"><span class="rd-ic" aria-hidden="true">${icon[i.st]}</span><div><b>${esc(L(RX.items[i.id].h))}</b> <span class="rd-st">${esc(L(RX.st[i.st]))}</span><br><span class="muted small">${esc(i.text)}</span></div></li>`).join('')}</ul>`;
  let mapPart = '';
  if (running) mapPart = `<p class="muted small">${esc(rx(running.quick ? 'runningQuick' : 'running', { i: running.i, n: running.n }))}</p>`;
  else if (map) {
    const sups = [...new Set(map.cells.map(c => c.sup))].filter(s => s !== 'auto').sort((a, b) => a - b);
    const errs = [...new Set(map.cells.map(c => c.err))].sort((a, b) => a - b);
    const cell = (e, s) => {
      const c = map.cells.find(x => x.err === e && x.sup === s);
      if (!c) return '<td>—</td>';
      const mine = e === map.yourErr && (s === supMin);
      const rng = c.n > 1 && c.lo != null ? rx('range', { a: pct(c.lo, 1), b: pct(c.hi, 1) }) : '';
      return `<td class="rm-${c.v || 'n'}${mine ? ' rm-you' : ''}${RM_LIT.includes(e) ? ' rm-lit' : ''}${c.split ? ' rm-split' : ''}" title="${esc([mine ? rx('you') : '', rng].filter(Boolean).join(' · '))}">${esc(pct(c.rel, 1))}<br><span class="small">${esc(c.dFill == null ? '—' : `${c.dFill > 0 ? '+' : ''}${fmt(c.dFill, 1)} p. b.`.replace(' p. b.', lang() === 'en' ? ' pp' : ' p. b.'))}</span>${rng ? `<br><span class="small muted">${esc(`${pct(c.lo, 1)} … ${pct(c.hi, 1)}`)}</span>` : ''}</td>`;
    };
    const head = `<tr><th></th>${sups.map(s => `<th>${esc(rx('supCol', { m: fmt(s, 0) }))}${s === supMin ? ` <span class="muted small">(${esc(rx('you'))})</span>` : ''}</th>`).join('')}<th>${esc(rx('auto'))}</th></tr>`;
    const rowName = (e) => (e < 0 ? rx('errRowBetter', { e: fmt(-e, 0) }) : e === 0 ? rx('errRowSame') : rx('errRowWorse', { e: fmt(e, 0) }));
    const rows = errs.map(e => `<tr${RM_LIT.includes(e) ? ' class="rm-litrow"' : ''}><th>${esc(rowName(e))}${RM_LIT.includes(e) ? ` <span class="muted small">· ${esc(rx('litTag'))}</span>` : ''}${e === map.yourErr ? ` <span class="muted small">(${esc(rx('you'))})</span>` : ''}</th>${sups.map(s => cell(e, s)).join('')}${cell(e, 'auto')}</tr>`).join('');
    const tAt = map.thr[supMin];
    const minErr = errs[0];
    const thrTxt = (t, m) => (t?.mixed ? rx('thrMixed', { m: rx('supCol', { m: fmt(m, 0) }) }) : t?.err == null ? rx('thrNone', { m: fmt(m, 0), e: fmt(-minErr, 0) }) : t.err < 0 ? rx('thrBetter', { m: fmt(m, 0), e: fmt(-t.err, 0) }) : t.err === 0 ? rx('thrSame', { m: fmt(m, 0) }) : rx('thrWorse', { m: fmt(m, 0), e: fmt(t.err, 0) }));
    const tA = map.thr.auto;
    const autoTxt = tA?.mixed ? rx('thrMixed', { m: L(RX.auto) }) : tA?.err == null ? rx('thrAutoNone') : tA.err < 0 ? rx('thrAutoBetter', { e: fmt(-tA.err, 0) }) : tA.err === 0 ? rx('thrAutoSame') : rx('thrAutoOk', { e: fmt(tA.err, 0) });
    const vendorTxt = tAt?.err == null ? '' : tAt.err < 0 ? rx('vendorBetter', { e: fmt(-tAt.err, 0), m: fmt(supMin, 0) }) : rx('vendorOk', { m: fmt(supMin, 0) });
    mapPart = `${map.quick ? `<p class="msg warn small">${esc(rx('quickNote'))}</p>` : ''}<div class="scrollx"><table class="kt rmap"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
      <p class="muted small">${esc(rx('legend'))}${map.cells.some(c => c.split) ? ` ${esc(rx('split'))}` : ''}</p>
      <p class="small">${esc(rx('litNote'))} ${sectionCite('readiness')}</p>
      <h4>${esc(rx('thrH'))}</h4><ul>
        ${sups.map(s => `<li${s === supMin ? ' class="rd-you"' : ''}>${esc(thrTxt(map.thr[s], s))}</li>`).join('')}
        <li>${esc(autoTxt)}</li></ul>
      ${vendorTxt ? `<p class="msg ok small">${esc(vendorTxt)}${tAt.err < 0 ? ` ${esc(rx('vendorLit'))}` : ''}</p>` : ''}
      ${map.byDelay ? delayHtml(map, sups, supMin) : ''}`;
  }
  return `<section class="card" id="sec-ready"><h3>${esc(rx('title'))}</h3><p class="muted small">${esc(rx('lead'))}</p>
    <h4>${esc(rx('checkH'))}</h4>${list}<p class="muted small">${esc(rx('checkSrc'))} ${sectionCite('readinessList')}</p>
    <h4>${esc(rx('mapH'))}</h4><p class="muted small">${esc(rx('mapLead', { m: L(RX[mapMetric(R) === 'cost' ? 'mCost' : 'mStock']), r: map?.reps || reps }))}</p>
    <div id="rmap">${mapPart}</div>
    ${running ? `<p><button type="button" class="btn ghost" data-cancel>${esc(rx('stop'))}</button></p>` : ''}
    ${running ? '' : `<p><button type="button" class="btn ghost" data-readymap>${esc(rx('run', { n: nRuns, r: reps }))}</button></p>`}
    <p class="muted small">${esc(rx('caveat'))}</p></section>`;
}

// export: len prahy (percentá) a stavy kontrolného zoznamu, žiadne absolútne hodnoty
export function readinessExport(R, report, values, supMin) {
  const items = readinessChecklist(R, report, values, R.readyMap || null, supMin);
  const thr = R.readyMap ? Object.fromEntries(Object.entries(R.readyMap.thr).map(([k, v]) => [k === 'auto' ? 'auto' : `min${k}`, v.err])) : null;
  const tmap = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k === 'auto' ? 'auto' : `min${k}`, v.err]));
  const byD = R.readyMap?.byDelay ? Object.fromEntries(R.readyMap.byDelay.map(x => [`pctDay${String(x.d).replace('.', '_')}`, tmap(x.thr)])) : null;
  // typ dopytu: len podiely v % (nie počet týždňov ani položiek)
  const P = report?.patterns ? { basis: report.patterns.basis, skuPct: report.patterns.skuPct, salesPct: report.patterns.salesPct } : null;
  return { checklist: Object.fromEntries(items.map(i => [i.id, i.st])), demandPatterns: P, thresholdErrPct: thr, delayThresholdErrPct: byD, replications: R.readyMap?.reps ?? null, metric: R.readyMap?.metric || null };
}

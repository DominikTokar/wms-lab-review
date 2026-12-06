// Revízia 2026-11-24 (WMS_Lab_fix_list): texty a HTML nových častí výsledkov a metodiky (SK + EN).
// A1 pravidlo pri nerozhodovaní AI, A2 chyby AI a kto ich zachytil, A8 tabuľka nákladov, A9 skúšobné obdobie,
// A10 zložky predpovede, A11 definície, A13 vysvetlenie bodov objednávky, A14 čo je „AI“ v tejto štúdii.
import { lang, t } from './i18n.js';

const L = (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang()] ?? o.sk);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

export const FX = {
  disclaimerH: { sk: 'Čo znamená „AI“ v tejto štúdii (simulovaná AI)', en: 'What "AI" means in this study (simulated AI)' },
  disclaimer: {
    sk: 'AI v tejto štúdii je simulovaná a parametrická. Simulátor nemeria konkrétny produkt; meria váš sklad: aká presná musí byť AI a koľko dohľadu treba, aby sa automatizované plánovanie oplatilo. Rozhodnutia AI počítajú klasické metódy z literatúry: kĺzavé priemery so sezónnosťou a poistnou zásobou (predpoveď), najbližší sused + 2-opt (trasy), heuristika paletizácie s ohľadom na nosnosť a logistická regresia (riziko meškania). Kvalitu AI udáva nastaviteľná presnosť predpovede (od presnejšej po menej presnú ako klasická metóda) a zdroje chýb (výkyvy dopytu, krátka história, chybné údaje, drift, výpadky). Výsledok preto platí pre „AI s takýmito vlastnosťami“, nie pre konkrétny model; či ich konkrétny produkt má, musí ukázať dodávateľ na vašich údajoch. Rámec AI Act sa uplatňuje „ak by takýto systém bol AI systémom“.',
    en: 'The AI in this study is simulated and parametric. The simulator does not measure a specific product; it measures your warehouse: how accurate an AI must be and how much oversight is needed for automated planning to pay off. The AI\'s decisions are computed by classical methods from the literature: moving averages with seasonality and safety stock (forecast), nearest neighbour + 2-opt (routes), a load-aware palletising heuristic and logistic regression (late-order risk). The AI\'s quality is set by an adjustable forecast accuracy (from more to less accurate than the classical method) and by failure sources (demand spikes, short history, faulty data, drift, outages). The result therefore holds for "an AI with these properties", not for a specific model; whether a specific product has them is for the vendor to show on your data. The AI Act framing applies "if such a system were an AI system".',
  },
  methH: { sk: 'Spravodlivé porovnanie (revízia 2026-11)', en: 'Fair comparison (revision 2026-11)' },
  meth: [
    { sk: 'Pravidlo, keď AI nerozhoduje (A1): ak je zložka AI vypnutá, systém má výpadok, návrh bol zamietnutý alebo prepadol, alebo pre položku nie je dosť dát, platí pravidlo dobrej praxe (týždenný bod objednávky z priemeru 28 dní, ABC každé 4 týždne, trasa najväčšej medzery, dávky podľa spoločných uličiek, palety podľa cieľa a dňa). Hranice návrhov (1/x až x-násobok) sa merajú od tohto pravidla. Preto AI + WMS s 0 min dohľadu dáva rovnaké výsledky ako dobrá prax (overené automatickým testom).', en: 'Rule when the AI does not decide (A1): if an AI component is off, the system is down, a proposal was rejected or expired, or an item has too little data, the good-practice rule applies (weekly reorder point from the 28-day average, ABC every 4 weeks, largest-gap route, batches by shared aisles, pallets by destination and day). Proposal bounds (1/x to x times) are measured from this rule. Therefore AI + WMS with 0 min of oversight gives the same results as good practice (checked by an automated test).' },
    { sk: 'Rovnaké hranice pre AI samotnú (A3): minimálna zmena bodu objednávky, hranica 1/x až x-násobku pravidla a týždenný limit presunov platia v oboch režimoch s AI. Rozdiel medzi „AI sama“ a „AI + WMS“ je teda len človek: jeho čas, zamietnutia, omyly a to, čo zachytí.', en: 'Same bounds for the AI alone (A3): the minimum reorder-point change, the 1/x to x bound around the rule and the weekly move limit apply in both AI modes. The difference between "AI alone" and "AI + WMS" is therefore only the person: their time, rejections, errors and what they catch.' },
    { sk: 'Rovnaký štart (A4, A9): všetky režimy začínajú s rovnakým rozmiestnením tovaru a počas zábehu bežia na pravidlách. AI začína rozhodovať prvým dňom meraného obdobia; každý jej presun stojí čas presunu, podlieha týždennému limitu a dočasne zvyšuje chybovosť vychystávania (ľudia sa učia nové miesto). Skúšobné obdobie tieňovej AI je tiež v meranom období.', en: 'Same start (A4, A9): all modes start from the same storage layout and run on the rules during warm-up. The AI starts deciding on the first day of the measured period; each of its moves costs moving time, is subject to the weekly limit and temporarily raises picking errors (people learn the new location). The shadow AI\'s trial period is also inside the measured period.' },
    { sk: 'Chyby AI (A2): AI môže navrhnúť škodlivú zmenu aj v hraniciach: po jednorazovom výkyve dopytu (akcia), pri položke s krátkou históriou, pri chybných vstupných údajoch, so zhoršovaním modelu bez preučenia a pri výpadku systému. Výkyvy a trvalé poklesy dopytu sú skutočné udalosti a platia pre všetky režimy rovnako. Vedúci škodlivý návrh spozná s pravdepodobnosťou, ktorá rastie s veľkosťou zmeny; hranice zachytia veľké výkyvy. Všetky miery sú predpoklady autora bez publikovaného zdroja.', en: 'AI failures (A2): the AI can propose a harmful change even within the bounds: after a one-off demand spike (promotion), for an item with short history, with faulty input data, with model degradation without retraining and during a system outage. Demand spikes and lasting drops are real events and apply equally to all modes. The supervisor spots a harmful proposal with a probability that grows with the size of the change; the bounds catch large blow-ups. All rates are the author\'s assumptions without a published source.' },
    { sk: 'ABC s hysterézou (A5): dobrá prax presunie položku, len ak zmenila triedu v dvoch prepočtoch po sebe a očakávaná úspora chôdze za 4 týždne prevýši prácu na presun; najviac 5 % položiek na prepočet.', en: 'ABC with hysteresis (A5): good practice moves an item only if its class changed in two consecutive recalculations and the expected walking saving over 4 weeks exceeds the moving work; at most 5 % of items per recalculation.' },
    { sk: 'Palety, balíky a vozidlá (A6, A7): malé objednávky idú ako balík (predvolené do 0,25 m³ a 30 kg), pravidlo zlučovania podľa cieľa zlúči pri rozvoze celú trasu. Emisie sa počítajú podľa vozidla: najmenšie dostupné vozidlo, do ktorého sa zmestia palety aj hmotnosť; spotreba lineárne medzi prázdnym a plným vozidlom podľa hmotnosti nákladu, medzi zastávkami polovičný náklad, cesta späť prázdna; 3,24 kg CO2e na liter nafty (well-to-wheel, EN 16258). Kapacity a spotreba vozidiel sú predpoklad autora.', en: 'Pallets, parcels and vehicles (A6, A7): small orders ship as parcels (default up to 0.25 m³ and 30 kg); the consolidate-by-destination rule merges the whole route on multi-drop delivery. Emissions are computed per vehicle: the smallest available vehicle that fits the pallets and the weight; fuel use linear between an empty and a full vehicle by payload weight, half load between stops, empty return; 3.24 kg CO2e per litre of diesel (well-to-wheel, EN 16258). Vehicle capacities and fuel use are the author\'s assumption.' },
    { sk: 'Peniaze (A8): práca sa predvolene počíta ako platené zmeny: potrebný počet ľudí podľa 95. percentilu dennej práce, najviac zadaný počet, x 8 h x pracovné dni + nadčasy s príplatkom. Za každý deň, keď riadok čaká na tovar, sa účtuje % jeho predajnej hodnoty (predvolené 2 %, predpoklad autora). AI sa porovnáva s dobrou praxou, dobrá prax s dnešnou praxou; súčet každého režimu je presne súčet zobrazených riadkov.', en: 'Money (A8): labour is by default counted as paid shifts: the people needed by the 95th percentile of daily work, at most the entered number, × 8 h × working days + overtime with premium. For every day an order line waits for stock, a % of its sales value is charged (default 2 %, author\'s assumption). The AI is compared with good practice, good practice with today\'s practice; each mode\'s total is exactly the sum of the lines shown.' },
    { sk: 'Predpoveď (A10): rozširujúce sa okno, t. j. všetky dni pred dňom rozhodnutia. Úroveň = 0,6 x priemer 28 dní + 0,4 x priemer 84 dní; ročný sezónny pomer sa zapne, až keď história pokrýva aspoň 2 ročné cykly, inak sa nepoužije (na ukážke 1 rok = vypnutý).', en: 'Forecast (A10): an expanding window, i.e. all days before the decision day. Level = 0.6 × 28-day mean + 0.4 × 84-day mean; the yearly seasonal ratio is switched on only once the history covers at least 2 yearly cycles, otherwise it is not used (1 year in the demo = off).' },
    { sk: 'Pripravenosť na AI (2026-11-25): mapa prahov mení len presnosť predpovede AI oproti klasickej metóde (0 = rovnako presná; záporné = AI odstráni daný podiel chyby, nastavené zmiešaním so skutočným budúcim dopytom; kladné = náhodná chyba navyše) a čas vedúceho. Každá bunka je jeden beh porovnaný s dobrou praxou. Rozsah −5 až 0 % zodpovedá publikovaným výsledkom strojového učenia na úrovni položky (M5: +3,4 %; replikácia: ETS mierne presnejšie); hranice verdiktu sú predpoklad autora.', en: 'Readiness for AI (2026-11-25): the threshold map varies only the AI\'s forecast accuracy against the classical method (0 = equally accurate; negative = the AI removes that share of the error, set by blending with the real future demand; positive = extra random error) and the supervisor\'s time. Each cell is one run compared with good practice. The −5 to 0 % range matches published machine-learning results at item level (M5: +3.4 %; replication: ETS slightly more accurate); the verdict limits are the author\'s assumption.' },
    { sk: 'Definície (A11): objednávka je včas, ak sú všetky jej riadky (aj tie, čo čakali na tovar) odoslané najneskôr v deň splatnosti; každá objednávka sa hodnotí raz. Nevychystané objednávky = objednávky s prideleným tovarom, ktoré na konci obdobia ešte neboli vychystané (napr. po sviatkoch na konci obdobia). Využitie = hodiny vychystávania / (vychystávači x produktívne hodiny x pracovné dni); ostatná práca (príjem, balenie) sa nesimuluje.', en: 'Definitions (A11): an order is on time if all its lines (including those that waited for stock) are shipped no later than the due day; each order is assessed once. Unpicked orders = orders with allocated stock not yet picked at the end of the period (e.g. after public holidays at the end of the period). Utilisation = picking hours / (pickers × productive hours × working days); other work (receiving, packing) is not simulated.' },
  ],
  fcActive: { sk: 'Zložky predpovede v tomto behu: úroveň (28/84 dní) áno · ročná sezónnosť {s} · história pred rozhodnutím {a}–{b} dní', en: 'Forecast components in this run: level (28/84 days) yes · yearly seasonality {s} · history before a decision {a}–{b} days' },
  yes: { sk: 'áno', en: 'yes' }, noShort: { sk: 'nie (história kratšia ako {y} roky)', en: 'no (history shorter than {y} years)' },
  split: { sk: 'História pred obdobím (z nej AI začína): {a} – {b} · Zábeh (pravidlá, nepočíta sa): {c} – {d} · Merané obdobie: {e} – {f}. Predpoveď používa v každý deň rozhodnutia všetky dni pred ním (rozširujúce sa okno).', en: 'History before the period (the AI starts from it): {a} – {b} · Warm-up (rules, not counted): {c} – {d} · Measured period: {e} – {f}. On every decision day the forecast uses all days before it (expanding window).' },
  trial: { sk: 'Skúšobné obdobie tieňa: {a} – {b} ({n} prac. dní) v meranom období. Počas neho AI len zapisovala a platila dobrá prax, preto je cena skúšky (ušlý prínos) vo výsledkoch tieňového režimu.', en: 'Shadow trial period: {a} – {b} ({n} working days) inside the measured period. During it the AI only recorded and good practice applied, so the cost of the trial (forgone benefit) is in the shadow-mode results.' },
  harmH: { sk: 'Chyby AI a kto ich zachytil', en: 'AI failures and who caught them' },
  harmLead: { sk: 'Návrhy bodu objednávky, ktoré vznikli z chyby (výkyv dopytu, krátka história, chybné údaje, drift modelu), priemer cez opakovania, len merané obdobie. „AI sama“ nemá človeka, preto chybu zachytia len hranice. AI + WMS má viac škodlivých návrhov ako AI sama, hoci udalosti chýb sú v oboch rovnaké: zamietnutý alebo prepadnutý návrh AI o týždeň navrhne znova, kým v režime AI sama sa zmena uplatní raz a ďalší týždeň už nie je dôvod ju navrhovať. Miery chýb sú predpoklady autora.', en: 'Reorder-point proposals that came from a failure (demand spike, short history, faulty data, model drift), average over replications, measured period only. "AI alone" has no person, so only the bounds can catch a failure. AI + WMS has more harmful proposals than AI alone although the error events are the same in both: a rejected or expired proposal is proposed again a week later, whereas in AI alone the change is applied once and there is no reason to propose it again. Failure rates are the author\'s assumptions.' },
  harmRows: {
    proposed: { sk: 'Škodlivé návrhy', en: 'Harmful proposals' },
    caughtBounds: { sk: 'Zachytené hranicami', en: 'Caught by the bounds' },
    caughtSup: { sk: 'Zachytené vedúcim', en: 'Caught by the supervisor' },
    expired: { sk: 'Prepadli (vedúci nestihol)', en: 'Expired (supervisor had no time)' },
    applied: { sk: 'Uplatnené (škoda nastala)', en: 'Applied (harm done)' },
    outageDays: { sk: 'Dni výpadku AI', en: 'AI outage days' },
  },
  harmSrc: { sk: 'Podľa zdroja: výkyv dopytu {a} · krátka história {b} · chybné údaje {c} · drift {d} · kvalita modelu {m}. Udalosti vo svete (všetky režimy): {s} výkyvov dopytu, {k} trvalých poklesov.', en: 'By source: demand spike {a} · short history {b} · faulty data {c} · drift {d} · model quality {m}. Events in the world (all modes): {s} demand spikes, {k} lasting drops.' },
  harmOff: { sk: 'Chyby AI sú v tomto behu vypnuté (Váš sklad → Chyby AI). Bez nich nemôže dohľad človeka nikdy pomôcť, len stáť čas.', en: 'AI failures are switched off in this run (Your warehouse → AI failures). Without them human oversight can never help, only cost time.' },
  costH: { sk: 'Náklady podľa režimu (€/rok, priemer cez opakovania)', en: 'Cost by mode (€/year, average over replications)' },
  costLead: { sk: 'Každý súčet = súčet riadkov nad ním. AI sa porovnáva s dobrou praxou, dobrá prax s dnešnou praxou. Práca: {lm}.', en: 'Each total = the sum of the lines above it. The AI is compared with good practice, good practice with today\'s practice. Labour: {lm}.' },
  lmFixed: { sk: 'platené zmeny (úspora len pri celom ušetrenom človeku)', en: 'paid shifts (a saving only when a whole person is saved)' },
  lmVar: { sk: 'odpracované hodiny x sadzba', en: 'hours worked × rate' },
  total: { sk: 'Spolu', en: 'Total' }, crew: { sk: 'Platení vychystávači (v každom opakovaní celí ľudia; priemer cez opakovania)', en: 'Paid pickers (whole people in each replication; mean over replications)' },
  crewCfg: { sk: 'Zadaný počet vychystávačov', en: 'Pickers entered' },
  crewNote: { sk: 'Pri platených zmenách sa platí potrebný počet celých ľudí (najviac zadaný počet): ušetrí sa len celý človek. Desatinné číslo je priemer cez opakovania, v ktorých niekedy treba o človeka viac.', en: 'With paid shifts the needed number of whole people is paid (at most the number entered): only a whole person can be saved. A decimal number is the mean over replications, some of which need one more person.' },
  aiCost: { sk: 'Cena AI (ročne; zavedenie rozpočítané na 3 roky)', en: 'AI price (per year; implementation spread over 3 years)' },
  totalAi: { sk: 'Spolu s cenou AI', en: 'Total including the AI price' },
  aiCostNone: { sk: 'Cena AI nie je zadaná, preto v súčtoch nie je. Ako vysoká môže byť, ukazuje riadok „Najvyššia cena AI, pri ktorej sa oplatí“ vyššie.', en: 'The AI price is not entered, so it is not in the totals. How high it may be is shown by the row "Highest AI price at which it pays off" above.' },
  breakEven: { sk: 'Najvyššia cena AI, pri ktorej sa oplatí', en: 'Highest AI price at which it pays off' },
  netAi: { sk: 'Ročná úspora po cene AI', en: 'Yearly saving after the AI price' },
  vsRef: { sk: 'oproti: {m}', en: 'vs {m}' },
  delayCost: { sk: 'Meškanie (riadky čakajúce na tovar)', en: 'Delay (lines waiting for stock)' },
  ropExplain: { sk: 'Body objednávky: „priemerná zmena“ je absolútna (veľkosť zmeny bez ohľadu na smer, vážená rovnako pre každú položku); „so znamienkom“ ukazuje smer a „hodnotovo“ zmenu súčtu bod x cena. Veľká priemerná zmena pri nižšej zásobe vzniká, keď AI zvýši body lacných položiek s malým bodom (veľké % pri malom čísle) a zníži body drahých položiek; zásoba v peniazoch potom klesne. Viac chýb v evidencii a výpadkov pri vychystávaní pri AI vzniká tým, že nižšia zásoba častejšie klesne na nulu (chyba evidencie sa vtedy prejaví ako výpadok) a presunuté položky majú dočasne vyššiu chybovosť.', en: 'Reorder points: the "mean change" is absolute (size of the change regardless of direction, each item weighted equally); "signed" shows the direction and "by value" the change of the sum of point × price. A large mean change with lower stock arises when the AI raises the points of cheap items with small points (a large % on a small number) and lowers those of expensive items; stock in money then falls. More record errors and pick failures with the AI arise because lower stock reaches zero more often (a record error then shows up as a pick failure) and moved items temporarily have a higher error rate.' },
  ropSigned: { sk: 'Zmena bodu oproti pravidlu: so znamienkom / hodnotovo', en: 'Point change vs the rule: signed / by value' },
  llmShare: { sk: '{p} % zadanej ročnej ceny AI', en: '{p} % of the entered yearly AI cost' },
  llmNeg: { sk: 'Úspora oproti dobrej praxi je záporná, preto sa návratnosť nepočíta (pre každý model by vyšlo takmer rovnaké záporné %).', en: 'The saving against good practice is negative, so ROI is not computed (every model would show almost the same negative %).' },
  llmNote: { sk: 'Simulácia nepoužíva jazykový model; tabuľka len odhaduje, koľko by stálo, keby rovnaké úlohy riešil jazykový model. Cena API sa uvádza ako podiel zadanej ročnej ceny AI; návratnosť je „n/a“, ak je úspora záporná.', en: 'The simulation does not use a language model; the table only estimates what it would cost if a language model handled the same tasks. The API cost is shown as a share of the entered yearly AI cost; ROI is "n/a" when the saving is negative.' },
};
export const fx = (k, v) => fill(L(FX[k]), v);

export function costTableHtml(R, MODES) {
  const M = R.money;
  if (!M?.table || !Object.keys(M.table).length) return '';
  const ms = MODES.filter(m => M.table[m]);
  const lab = (k) => t(`cost.${k}`);
  const row = (label, f, cls = '') => `<tr class="${cls}"><td>${esc(label)}</td>${ms.map(m => `<td class="nowrap">${f(m)}</td>`).join('')}</tr>`;
  // bod 3 revízie: cena AI ako riadok (licencia za rok + zavedenie / 3 roky), ak ju firma zadala
  const AI_MODES = ['hitl', 'shadow', 'auto'];
  const aiOn = R.moneyVals?.aiYearly != null;
  const aiY = (Number(R.moneyVals?.aiYearly) || 0) + (Number(R.moneyVals?.aiOneOff) || 0) / 3;
  return `<h4>${esc(fx('costH'))}</h4><p class="muted small">${esc(fx('costLead', { lm: fx(M.labourMode === 'variable' ? 'lmVar' : 'lmFixed') }))}</p>
    <div class="scrollx"><table class="kt"><thead><tr><th></th>${ms.map(m => `<th>${esc(t(`modesShort.${m}`))}</th>`).join('')}</tr></thead><tbody>
    ${M.keys.map(k => row(lab(k), m => `${fmt(M.table[m].lines[k], 0)} €`)).join('')}
    ${row(fx('total'), m => `<b>${fmt(M.table[m].total, 0)} €</b>`, 'tot')}
    ${aiOn ? row(fx('aiCost'), m => (AI_MODES.includes(m) ? `${fmt(aiY, 0)} €` : '—')) + row(fx('totalAi'), m => `<b>${fmt(M.table[m].total + (AI_MODES.includes(m) ? aiY : 0), 0)} €</b>`, 'tot') : ''}
    ${M.labourMode !== 'variable' ? row(fx('crewCfg'), m => fmt(M.table[m].pickers, 0)) + row(fx('crew'), m => fmt(M.table[m].crew, 1)) : ''}
    </tbody></table></div>
    ${M.labourMode !== 'variable' ? `<p class="muted small">${esc(fx('crewNote'))}</p>` : ''}${aiOn ? '' : `<p class="muted small">${esc(fx('aiCostNone'))}</p>`}`;
}

// bod 5 revízie: odkiaľ pochádza rozdiel AI + WMS oproti dobrej praxi. Pravidlá a ciele sú pri revízii rovnaké
// (poistná zásoba, palety s nosnosťou, ergonomické pravidlo), takže rozdiel v zásobách je z presnosti predpovede;
// trasy, rozmiestnenie a palety sú iné heuristiky, nie strojové učenie, preto ich zisk nie je zásluha AI.
const DX = {
  h: { sk: 'Odkiaľ pochádza rozdiel simulovanej AI oproti dobrej praxi', en: 'Where the difference of the simulated AI versus good practice comes from' },
  lead: { sk: 'AI + WMS oproti dobrej praxi, priemer cez opakovania. Dobrá prax má rovnaký vzorec poistnej zásoby, palety podľa nosnosti a nedáva ťažké kartóny nad ramená, takže rozdiel nevzniká z iného cieľa alebo slabšieho pravidla.', en: 'AI + WMS versus good practice, mean over replications. Good practice has the same safety-stock formula, pallets by load capacity and no heavy cartons above shoulder height, so the difference does not come from a different target or a weaker rule.' },
  cols: { sk: ['Časť', 'Metóda „AI“ / metóda dobrej praxe', 'Zmena oproti dobrej praxi', 'Čomu sa dá pripísať'], en: ['Part', '"AI" method / good-practice method', 'Change versus good practice', 'Attributable to'] },
  fc: { sk: 'Predpoveď a body objednávky', en: 'Forecast and reorder points' },
  fcM: { sk: 'úroveň 28/84 dní + sezónnosť, nastaviteľná presnosť / priemer 28 dní; rovnaký vzorec poistnej zásoby', en: '28/84-day level + seasonality, adjustable accuracy / 28-day average; the same safety-stock formula' },
  fcA: { sk: 'presnosti predpovede (simulovaná AI)', en: 'forecast accuracy (simulated AI)' },
  pk: { sk: 'Dávky, trasy a rozmiestnenie', en: 'Batches, routes and slotting' },
  pkM: { sk: 'najbližší sused + 2-opt, skóre COI / najväčšia medzera, dávky, periodické ABC', en: 'nearest neighbour + 2-opt, COI score / largest gap, batches, periodic ABC' },
  heur: { sk: 'inej heuristike, nie strojovému učeniu (nie je zásluha AI)', en: 'a different heuristic, not machine learning (not attributable to AI)' },
  pl: { sk: 'Palety', en: 'Pallets' },
  plM: { sk: 'viac poradí skladania, zlučovanie podľa cieľa / jedno poradie podľa nosnosti', en: 'several stacking orders, grouping by destination / one order by load capacity' },
  lt: { sk: 'Riziko meškania objednávky', en: 'Late-order risk' },
  ltM: { sk: 'logistická regresia / pravidlo „objednávka čaká na tovar“', en: 'logistic regression / rule "the order is waiting for stock"' },
  ltV: { sk: 'AUC modelu {a} vs. pravidla {b}', en: 'AUC of the model {a} vs the rule {b}' },
  ltA: { sk: 'model nie je lepší ako jednoduché pravidlo', en: 'the model is no better than a simple rule' },
  ltA2: { sk: 'model je lepší ako jednoduché pravidlo', en: 'the model is better than a simple rule' },
  wape: { sk: 'chyba predpovede {w}', en: 'forecast error {w}' },
};
const dx = (k, v) => fill(L(DX[k]), v);
export function decompHtml(R) {
  const P = R.pairs?.find(p => p.a === 'best' && p.b === 'hitl');
  if (!P) return '';
  const k = (key) => P.kpis.find(x => x.key === key);
  const pc = (x) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, 1)} %`);
  const ch = (key, name) => { const x = k(key); return x?.rel?.mean != null && !x.tiny ? `${name} ${pc(x.rel.mean)}` : null; };
  const name = (key) => t(`kpi.${key}`);
  const rows = [];
  const fcV = [ch('stockValue', name('stockValue')), ch('fillRate', name('fillRate')), R.wapeChange != null ? dx('wape', { w: pc(R.wapeChange) }) : null].filter(Boolean).join(' · ');
  rows.push([dx('fc'), dx('fcM'), fcV || '—', dx('fcA')]);
  const pkV = [ch('travel', name('travel')), ch('pickHours', name('pickHours'))].filter(Boolean).join(' · ');
  rows.push([dx('pk'), dx('pkM'), pkV || '—', dx('heur')]);
  const plV = [ch('pallets', name('pallets')), ch('damage', name('damage'))].filter(Boolean).join(' · ');
  if (plV) rows.push([dx('pl'), dx('plM'), plV, dx('heur')]);
  if (R.lateAuc != null && R.lateRuleAuc != null) rows.push([dx('lt'), dx('ltM'), dx('ltV', { a: fmt(R.lateAuc, 2), b: fmt(R.lateRuleAuc, 2) }), R.lateAuc - R.lateRuleAuc > 0.02 ? dx('ltA2') : dx('ltA')]);
  const cols = L(DX.cols);
  return `<section class="card" id="sec-decomp"><h3>${esc(dx('h'))}</h3><p class="muted small">${esc(dx('lead'))}</p>
    <div class="scrollx"><table class="kt"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(r => `<tr>${r.map((c, i) => `<td${i === 2 ? ' class="nowrap"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}

export function harmHtml(R) {
  const H = R.harm || {};
  const ms = ['hitl', 'auto', 'shadow'].filter(m => H[m]);
  if (!ms.length) return `<section class="card" id="sec-harm"><h3>${esc(fx('harmH'))}</h3><p class="muted">${esc(fx('harmOff'))}</p></section>`;
  const keys = Object.keys(FX.harmRows);
  const any = H[ms[0]];
  const src = ms.map(m => H[m].bySource).find(Boolean) || {};
  return `<section class="card" id="sec-harm"><h3>${esc(fx('harmH'))}</h3><p class="muted small">${esc(fx('harmLead'))}</p>
    <div class="scrollx"><table class="kt"><thead><tr><th></th>${ms.map(m => `<th>${esc(t(`modesShort.${m}`))}</th>`).join('')}</tr></thead><tbody>
    ${keys.map(k => `<tr><td>${esc(L(FX.harmRows[k]))}</td>${ms.map(m => `<td>${fmt(H[m][k], 0)}${k !== 'proposed' && k !== 'outageDays' && H[m].proposed ? ` <span class="muted small">(${fmt((100 * H[m][k]) / H[m].proposed, 0)} %)</span>` : ''}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="muted small">${esc(fx('harmSrc', { a: fmt(src.shock, 0), b: fmt(src.cold, 0), c: fmt(src.bad, 0), d: fmt(src.drift, 0), m: fmt(src.model, 0), s: fmt(any.shocks, 0), k: fmt(any.breaks, 0) }))}</p></section>`;
}

export function methFixHtml() {
  return `<h3>${esc(fx('methH'))}</h3><ul>${FX.meth.map(x => `<li>${esc(L(x))}</li>`).join('')}</ul>
    <h3>${esc(fx('disclaimerH'))}</h3><p>${esc(fx('disclaimer'))}</p>`;
}

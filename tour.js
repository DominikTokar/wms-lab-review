// Prehliadka na obrazovke (2026-11-24): stmaví stránku a postupne zvýrazní dôležité prvky aktuálneho kroku.
// Prepínač v pravom dolnom rohu zapína a vypína celého sprievodcu (prehliadku aj rámček „Čo urobiť teraz“).
// Ukladá sa len nastavenie zapnuté/vypnuté a ktoré kroky už prehliadku ukázali (localStorage), žiadne údaje firmy.
// Odstránenie: zmazať tento súbor a riadky označené „tour“ v app.js a style.css.
import { lang } from './i18n.js';

const KEY_ON = 'wms-lab-guide';
const KEY_SEEN = 'wms-lab-tour-seen';
const L = (o) => (lang() === 'en' ? o.en : o.sk);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* súkromné okno */ } } };

const UI = {
  on: { sk: 'Sprievodca: zapnutý', en: 'Guide: on' },
  off: { sk: 'Sprievodca: vypnutý', en: 'Guide: off' },
  toggleTip: { sk: 'Zapnúť alebo vypnúť sprievodcu (rámček s pokynmi a prehliadku na obrazovke)', en: 'Turn the guide on or off (the instructions box and the on-screen tour)' },
  show: { sk: 'Ukázať na obrazovke', en: 'Show me on screen' },
  next: { sk: 'Ďalej', en: 'Next' },
  back: { sk: 'Späť', en: 'Back' },
  done: { sk: 'Hotovo', en: 'Done' },
  close: { sk: 'Zavrieť prehliadku', en: 'Close the tour' },
  turnOff: { sk: 'Vypnúť sprievodcu', en: 'Turn the guide off' },
  of: { sk: '{i} z {n}', en: '{i} of {n}' },
};

// zastávky pre každý krok: sel = CSS selektor (prvý viditeľný), chýbajúce prvky sa preskočia
const STOPS = [
  [ // 1 vitajte
    { sel: '.card.lock', t: { sk: 'Vaše údaje ostávajú u vás', en: 'Your data stays with you' }, x: { sk: 'Simulátor beží celý v tomto prehliadači. Nič sa nikam neposiela, kým sami nestiahnete súbor s výsledkami.', en: 'The simulator runs entirely in this browser. Nothing is sent anywhere unless you download the results file yourself.' } },
    { sel: '.modes4', t: { sk: 'Päť spôsobov riadenia skladu', en: 'Five ways to run the warehouse' }, x: { sk: 'Ten istý sklad sa prehrá viackrát: bez AI, s dobrou praxou, s AI pod dohľadom človeka, s AI v tieni a s AI bez dohľadu. Každá dvojica režimov odpovedá na jednu otázku: máte základy, oplatí sa AI, oplatí sa dohľad a viete ju zaviesť bezpečne.', en: 'The same warehouse is replayed several times: without AI, with good practice, with AI under human review, with AI in the shadow and with AI on its own. Each pair of modes answers one question: are the basics in place, does AI pay off, is oversight worth it, and can you introduce it safely.' } },
    { sel: '[data-demo]', t: { sk: 'Najprv si to môžete vyskúšať', en: 'You can try it first' }, x: { sk: 'Ukážka použije vymyslené údaje, takže nemusíte nič pripravovať.', en: 'The demo uses made-up data, so you do not need to prepare anything.' } },
    { sel: '[data-start]', t: { sk: 'Alebo začnite s vlastnými údajmi', en: 'Or start with your own data' }, x: { sk: 'Stačí export objednávok z vášho systému (Excel alebo CSV).', en: 'An export of orders from your system (Excel or CSV) is enough.' } },
  ],
  [ // 2 údaje
    { sel: '.example', t: { sk: 'Takto má súbor vyzerať', en: 'This is what the file should look like' }, x: { sk: 'Jeden riadok = jedna položka v objednávke. Názvy stĺpcov môžu byť po slovensky, česky, anglicky alebo nemecky.', en: 'One row = one item in an order. Column names can be Slovak, Czech, English or German.' } },
    { sel: '[data-template]', t: { sk: 'Šablóna, ak ju chcete', en: 'A template, if you want one' }, x: { sk: 'Nie je povinná. Funguje aj váš vlastný export.', en: 'It is optional. Your own export works too.' } },
    { sel: '#drop', t: { sk: 'Sem pustite súbor', en: 'Drop your file here' }, x: { sk: 'Alebo kliknite a vyberte ho. Súbor sa číta len vo vašom prehliadači.', en: 'Or click and choose it. The file is read only in your browser.' } },
  ],
  [ // 3 kontrola
    { sel: '.stats4', t: { sk: 'Čo simulátor vo vašom súbore našiel', en: 'What the simulator found in your file' }, x: { sk: 'Ak tieto počty nesedia s vaším systémom, vráťte sa a skontrolujte priradenie stĺpcov.', en: 'If these counts do not match your system, go back and check the column mapping.' } },
    { sel: '.mods', t: { sk: 'Čo sa dá a čo sa nedá počítať', en: 'What can and cannot be computed' }, x: { sk: 'Moduly bez potrebných údajov sa vypnú a ich výsledky sa nezobrazia. Nič sa nedopĺňa potichu.', en: 'Modules without the data they need are switched off and their results are not shown. Nothing is filled in silently.' } },
  ],
  [ // 4 sklad
    { sel: '.field:has(#f-aisles)', t: { sk: 'Povinné údaje o sklade', en: 'Required warehouse details' }, x: { sk: 'Uličky, polia a úrovne regálov určujú, koľko ľudia nachodia. Tieto polia treba vyplniť.', en: 'Aisles, bays and rack levels set how far people walk. These fields must be filled in.' } },
    { sel: '.chip', t: { sk: 'Prázdne pole = hodnota z literatúry', en: 'Empty field = value from the literature' }, x: { sk: 'Ak pole necháte prázdne, použije sa hodnota zo zdroja a výsledky, ktoré na nej stoja, dostanú štítok „Odhad“.', en: 'If you leave a field empty, a sourced value is used and the results that rest on it get the "Estimate" label.' } },
    { sel: '.stage .info', t: { sk: 'Ikonka „i“ vysvetľuje každé pole', en: 'The "i" explains every field' }, x: { sk: 'Podržte na nej myš alebo na ňu ťuknite.', en: 'Hover over it or tap it.' } },
  ],
  [ // 5 moduly
    { sel: '.period', t: { sk: 'Obdobie a počet opakovaní', en: 'Period and number of repeats' }, x: { sk: 'Každý režim sa prehrá viackrát s inou náhodou. Z rozptylu výsledkov vznikne interval istoty.', en: 'Each mode is replayed several times with different randomness. The spread of results gives the confidence interval.' } },
    { sel: '.modules', t: { sk: 'Doplnkové moduly', en: 'Optional modules' }, x: { sk: 'Zapnite len tie, pre ktoré máte údaje. Sivé moduly potrebujú stĺpce, ktoré vo vašom súbore nie sú.', en: 'Switch on only those you have data for. Grey modules need columns your file does not have.' } },
  ],
  [ // 6 simulácia
    { sel: '.blockers, .card.ready', t: { sk: 'Je všetko pripravené?', en: 'Is everything ready?' }, x: { sk: 'Ak niečo chýba, kliknutím na položku sa dostanete priamo k poľu.', en: 'If something is missing, click the item to jump straight to the field.' } },
    { sel: '[data-run]', t: { sk: 'Spustenie', en: 'Run' }, x: { sk: 'Všetko sa počíta vo vašom počítači. Kartu počas behu nezatvárajte.', en: 'Everything is computed on your computer. Do not close the tab while it runs.' } },
  ],
  [ // 7 výsledky
    // poradie = poradie na stránke; sekcie, ktoré pri danom behu chýbajú (napr. merania, peniaze), sa preskočia
    { sel: '.res-hero', t: { sk: 'Je váš sklad pripravený na AI?', en: 'Is your warehouse ready for AI?' }, x: { sk: 'Odpoveď jednou vetou, napr. „Najprv základy“ alebo „AI sa oplatí len bez vedúceho“. Pod ňou je najväčší zisk aj najväčšia nevýhoda AI + WMS. Stránka je dlhá, prehliadka prejde všetky jej časti.', en: 'The answer in one sentence, e.g. "Basics first" or "AI pays off only without a supervisor". Below it are the biggest gain and the biggest drawback of AI + WMS. The page is long; the tour covers all of its parts.' } },
    { sel: '#sec-q', t: { sk: 'Štyri otázky pripravenosti', en: 'Four readiness questions' }, x: { sk: '1. Máte základy (dnes vs. dobrá prax)? 2. Oplatí sa AI (dobrá prax vs. AI)? 3. Oplatí sa dohľad (AI s vedúcim vs. AI sama)? 4. Viete AI zaviesť bezpečne (AI v tieni)? Každá karta hovorí áno / pozor / nie a prečo.', en: '1. Are the basics in place (today vs good practice)? 2. Does AI pay off (good practice vs AI)? 3. Is oversight worth it (AI with a supervisor vs AI alone)? 4. Can you introduce AI safely (shadow AI)? Each card says yes / caution / no and why.' } },
    { sel: '#sec-ready .ready-list', t: { sk: 'Kontrolný zoznam', en: 'Checklist' }, x: { sk: 'Čo simulátor vidí vo vašich údajoch: dĺžka histórie, kvalita údajov, kmeňové údaje, či najprv nestačia lepšie pravidlá, či vedúci stíha a aká presná musí byť AI. Ostatné oblasti pripravenosti (napr. stratégiu či zručnosti ľudí) simulátor nevidí; časť z nich zisťuje dotazník.', en: 'What the simulator can see in your data: history length, data quality, item master data, whether better rules come first, whether the supervisor keeps up and how accurate the AI must be. The simulator cannot see other readiness areas (e.g. strategy or the skills of people); the questionnaire covers part of them.' } },
    { sel: '[data-readymap], .rmap', t: { sk: 'Mapa prahov', en: 'Threshold map' }, x: { sk: 'Spustí asi 85 behov (asi 3 minúty): presnosť AI od lepšej po horšiu ako klasická metóda × čas vedúceho, každá bunka 3 opakovania. Pod mapou je citlivosť na cenu meškania. Zelená = oplatí sa. Orámované riadky (−5 až 0 %) sú to, čo dnes dosahuje publikované strojové učenie. Výsledkom je veta, ktorú môžete dať dodávateľovi.', en: 'Runs about 85 simulations (about 3 minutes): AI accuracy from better to worse than a classical method × supervisor time, 3 replications per cell. Below the map is the sensitivity to the cost of delay. Green = pays off. The framed rows (−5 to 0 %) are what published machine learning achieves today. The result is a sentence you can give to a vendor.' } },
    { sel: '#sec-meas', t: { sk: 'Sedí simulácia s realitou?', en: 'Does the simulation match reality?' }, x: { sk: 'Simulovaný základ oproti číslam, ktoré ste sami namerali. Riadok s odchýlkou nad 20 % je červený: tam simulácia váš sklad nevystihuje dobre a výsledky treba brať opatrne.', en: 'The simulated baseline against the numbers you measured yourself. A row more than 20 % off is red: there the simulation does not match your warehouse well, so treat the results with care.' } },
    { sel: '.refsw', t: { sk: 'S čím sa porovnáva', en: 'What it is compared with' }, x: { sk: '„Dobrá prax bez AI“ ukáže, čo pridáva samotná AI. „WMS bez AI (vaša dnešná prax)“ ukáže celkový rozdiel oproti tomu, ako pracujete dnes, teda aj to, čo by ste získali lepšími pravidlami bez AI.', en: '"Good practice without AI" shows what the AI itself adds. "WMS without AI (your current practice)" shows the total difference from how you work today, including what better rules without AI would give you.' } },
    { sel: '.grid3', t: { sk: 'Tri spôsoby nasadenia AI', en: 'Three ways to deploy AI' }, x: { sk: 'AI + WMS: vedúci schvaľuje návrhy. AI v tieni: najprv len potichu navrhuje a zapne sa, až keď sa osvedčí. AI sama: bez človeka, len na porovnanie. Každá karta ukazuje hlavné ukazovatele oproti zvolenému porovnaniu.', en: 'AI + WMS: a supervisor approves proposals. Shadow AI: first only proposes quietly and switches on once it proves itself. AI alone: no human, for comparison only. Each card shows the main metrics against the chosen comparison.' } },
    { sel: '.res .rrow', t: { sk: 'Zmena a jej rozsah', en: 'The change and its range' }, x: { sk: 'Veľké číslo je priemerná zmena. Zelená = lepšie, červená = horšie. Pod ním sú hodnoty pred → po a 95 % interval: skutočná zmena leží s veľkou pravdepodobnosťou v tomto rozsahu. Ak interval obsahuje nulu, rozdiel nie je istý.', en: 'The big number is the average change. Green = better, red = worse. Below it are the before → after values and the 95 % interval: the real change very likely lies within this range. If the interval includes zero, the difference is not certain.' } },
    { sel: '.res .badge', t: { sk: 'Na čom číslo stojí', en: 'What the number rests on' }, x: { sk: '„Merané“ = len vaše údaje. „Odhad“ = aspoň jeden predpoklad z literatúry. Ukazovatele, pre ktoré chýbajú údaje, sa nezobrazujú vôbec.', en: '"Measured" = your data only. "Estimate" = at least one assumption from the literature. Metrics without the data they need are not shown at all.' } },
    { sel: '.res .b-unusual', t: { sk: 'Neobvyklý výsledok', en: 'Unusual result' }, x: { sk: 'Simulátor sám označí číslo, ktoré vyzerá podozrivo, napr. zmenu z nuly alebo väčšiu úsporu, než zvyčajne uvádza literatúra. Ikonka „i“ povie prečo.', en: 'The simulator itself flags a number that looks suspicious, e.g. a change from zero or a bigger saving than the literature usually reports. The "i" says why.' } },
    { sel: '.res .how', t: { sk: 'Ako sa to počítalo?', en: 'How was it computed?' }, x: { sk: 'Pri každom čísle. Otvorí vzorec, vstupy, predpoklady a zdroje krok za krokom.', en: 'Next to every number. Opens the formula, inputs, assumptions and sources step by step.' } },
    { sel: '.charts', t: { sk: 'Grafy deň po dni', en: 'Daily charts' }, x: { sk: 'Vyberte ukazovateľ, kliknutím na režim v legende ho skryjete. Pod grafom je aj tabuľka. Grafy vidíte len vy, do súboru pre autora sa nedostanú.', en: 'Pick a metric; click a mode in the legend to hide it. There is also a table below the chart. Only you see the charts; they are not in the file for the author.' } },
    { sel: '#sec-tor', t: { sk: 'Citlivosť: na čom výsledok závisí', en: 'Sensitivity: what the result depends on' }, x: { sk: 'Každý predpoklad sa zmení o −20 % a +20 %. Dlhý pruh = výsledok na tomto predpoklade veľmi závisí, takže práve túto hodnotu sa oplatí zmerať. Ak ešte nebežala, spustíte ju tlačidlom vo vnútri.', en: 'Each assumption is changed by −20 % and +20 %. A long bar = the result depends heavily on that assumption, so that is the value worth measuring. If it has not run yet, start it with the button inside.' } },
    { sel: '#sec-aisum', t: { sk: 'Čo AI naozaj urobila', en: 'What the AI actually did' }, x: { sk: 'Konkrétne zásahy: koľko položiek presunula, koľko objednávok spojila do jednej jazdy, ako presne predpovedala a koľko bodov objednávky zmenila.', en: 'The concrete actions: how many items it moved, how many orders it combined into one trip, how accurate its forecast was and how many reorder points it changed.' } },
    { sel: '#sec-regs', t: { sk: 'EÚ predpisy a normy', en: 'EU regulations and standards' }, x: { sk: 'Orientačná kontrola pravidiel súvisiacich s AI a ľuďmi podľa toho, ako sa sklad v simulácii správal, pre každý režim zvlášť. Nie je to právne posúdenie ani audit.', en: 'An indicative check of rules related to AI and people based on how the warehouse behaved in the simulation, for each mode separately. It is not legal advice or an audit.' } },
    { sel: '#sec-money', t: { sk: 'Peniaze', en: 'Money' }, x: { sk: 'Zmena nákladov a ročná úspora. Počíta sa len z nákladových položiek, pre ktoré ste zadali sadzby; ktoré to sú, je uvedené hore v karte.', en: 'The change in cost and the yearly saving. It uses only the cost lines you entered rates for; the card lists which ones.' } },
    { sel: '#sec-shadow', t: { sk: 'Čo sa v tieni zaplo', en: 'What switched on in the shadow' }, x: { sk: 'Ktoré časti AI prešli skúšobným obdobím a odkedy bežia naostro. Časť sa zapne, len ak sa oplatí: predpoveď musí byť lacnejšia ako pravidlo na skutočnom dopyte, trasy musia ušetriť viac, ako stojí čas vedúceho; palety sa zapnú kvôli bezpečnosti nákladu.', en: 'Which parts of the AI passed the trial period and since when they run for real. A part switches on only if it pays: the forecast must be cheaper than the rule on real demand, routes must save more than the supervisor\'s time costs; pallets switch on for load safety.' } },
    { sel: '#sec-hitl', t: { sk: 'Stíha vedúci schvaľovať?', en: 'Can the supervisor keep up?' }, x: { sk: 'Koľko návrhov AI vedúci posúdil včas, schválil, zamietol a koľko prepadlo, lebo nestihol. Čo by zmenil iný čas vedúceho, ukazuje mapa prahov hore.', en: 'How many AI proposals the supervisor reviewed in time, approved, rejected, and how many expired for lack of time. What a different amount of supervisor time would change is shown by the threshold map above.' } },
    { sel: '#sec-pairs', t: { sk: 'Všetky ukazovatele, každý režim s každým', en: 'All metrics, every mode against every other' }, x: { sk: 'Úplná tabuľka: hodnoty pred → po, zmena, interval, verdikt a štítok. Záložky hore prepínajú dvojice režimov. Sivé riadky sú kontrolné ukazovatele. Pod tabuľkou je zoznam toho, čo sa nepočítalo a prečo.', en: 'The full table: before → after values, change, interval, verdict and label. The tabs at the top switch between pairs of modes. Grey rows are control metrics. Below the table is a list of what was not computed and why.' } },
    { sel: '#sec-asm', t: { sk: 'Všetky predpoklady', en: 'All assumptions' }, x: { sk: 'Každá hodnota, ktorú simulácia použila: či je vaša alebo z literatúry, a z akého zdroja. Dá sa stiahnuť ako súbor.', en: 'Every value the simulation used: whether it is yours or from the literature, and from which source. It can be downloaded as a file.' } },
    { sel: '.repro', t: { sk: 'Dá sa to zopakovať', en: 'It can be repeated' }, x: { sk: 'Rovnaké údaje, nastavenia a semienka dajú presne rovnaké výsledky. Toto je dôkaz, že čísla nie sú náhodné ani upravené.', en: 'The same data, settings and seeds give exactly the same results. This is the proof that the numbers are not random or adjusted.' } },
    { sel: '#sec-cav', t: { sk: 'Na čo pamätať', en: 'Keep in mind' }, x: { sk: 'Hranice simulácie: čo model nevie a kde môže realita vyjsť inak.', en: 'The limits of the simulation: what the model does not capture and where reality may differ.' } },
    { sel: '.stage .nav .btn.primary', t: { sk: 'Ďalší krok: súbor pre autora', en: 'Next step: the file for the author' }, x: { sk: 'Pripravíte súbor len s percentami a intervalmi. Pred stiahnutím ho uvidíte celý.', en: 'You prepare a file with only percentages and intervals. You will see all of it before downloading.' } },
  ],
  [ // 8 odoslanie
    { sel: '#xprev', t: { sk: 'Presne toto by ste odoslali', en: 'Exactly what you would send' }, x: { sk: 'Len percentá, intervaly a stavy vrátane výsledku pripravenosti (kontrolný zoznam a prahy z mapy) a anonymizovaných grafov (týždenný index, Dnes = 100, bez dátumov). Žiadne kódy položiek, zákazníci, dátumy ani absolútne hodnoty. Čokoľvek môžete odškrtnúť.', en: 'Only percentages, intervals and statuses, including the readiness result (checklist and map thresholds) and anonymised charts (weekly index, today = 100, no dates). No item codes, customers, dates or absolute values. You can untick anything.' } },
    { sel: '[data-json]', t: { sk: 'Stiahnuť súbor', en: 'Download the file' }, x: { sk: 'Súbor sa uloží k vám. Odoslanie je len na vás.', en: 'The file is saved on your computer. Sending it is up to you.' } },
  ],
];

let active = null; // { step, stops, i, spot, pop, onMove }

export const guideOn = () => store.get(KEY_ON) !== 'off';
const seen = () => { try { return JSON.parse(store.get(KEY_SEEN) || '[]'); } catch { return []; } };
const markSeen = (step) => { const s = new Set(seen()); s.add(step); store.set(KEY_SEEN, JSON.stringify([...s])); };

export function setGuide(on) {
  store.set(KEY_ON, on ? 'on' : 'off');
  if (!on) endTour();
  else store.set(KEY_SEEN, '[]'); // po zapnutí sa prehliadka každého kroku znova raz ukáže
}

export const tourToggleHtml = () => `<button type="button" class="guide-toggle ${guideOn() ? 'on' : ''}" data-guide="${guideOn() ? 'off' : 'on'}" aria-pressed="${guideOn()}" title="${esc(L(UI.toggleTip))}"><span class="gt-knob" aria-hidden="true"></span>${esc(L(guideOn() ? UI.on : UI.off))}</button>`;
export const tourStartHtml = () => `<button type="button" class="linkbtn tour-start" data-tour="">▶ ${esc(L(UI.show))}</button>`;

const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const find = (sel) => [...document.querySelectorAll(sel)].find(visible) || null;

export function startTour(step) {
  endTour();
  const stops = (STOPS[step] || []).filter(s => find(s.sel));
  if (!stops.length) return;
  markSeen(step);
  const spot = document.createElement('div'); spot.className = 'tour-spot';
  const pop = document.createElement('div'); pop.className = 'tour-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'false'); pop.tabIndex = -1;
  const veil = document.createElement('div'); veil.className = 'tour-veil';
  document.body.append(veil, spot, pop);
  const onMove = () => place();
  window.addEventListener('resize', onMove); window.addEventListener('scroll', onMove, { passive: true });
  active = { step, stops, i: 0, spot, pop, veil, onMove };
  pop.addEventListener('click', onPopClick);
  veil.addEventListener('click', endTour);
  document.addEventListener('keydown', onKey);
  show(0);
}

export function endTour() {
  if (!active) return;
  const { spot, pop, veil, onMove } = active;
  window.removeEventListener('resize', onMove); window.removeEventListener('scroll', onMove);
  document.removeEventListener('keydown', onKey);
  spot.remove(); pop.remove(); veil.remove();
  document.querySelectorAll('[data-tour-on]').forEach(n => n.removeAttribute('data-tour-on'));
  active = null;
}

function show(i) {
  const A = active; if (!A) return;
  A.i = Math.max(0, Math.min(A.stops.length - 1, i));
  const s = A.stops[A.i];
  const n = A.stops.length;
  A.pop.innerHTML = `<div class="tp-h"><span class="tp-n">${esc(L(UI.of).replace('{i}', A.i + 1).replace('{n}', n))}</span><button type="button" class="tp-x" data-tp="close" aria-label="${esc(L(UI.close))}">×</button></div>
    <b class="tp-t">${esc(L(s.t))}</b><p class="tp-x-txt">${esc(L(s.x))}</p>
    <div class="tp-nav"><button type="button" class="linkbtn tp-off" data-tp="off">${esc(L(UI.turnOff))}</button><span>
      ${A.i > 0 ? `<button type="button" class="btn ghost sm" data-tp="back">${esc(L(UI.back))}</button>` : ''}
      <button type="button" class="btn primary sm" data-tp="${A.i < n - 1 ? 'next' : 'close'}">${esc(L(A.i < n - 1 ? UI.next : UI.done))}</button></span></div>`;
  const el = find(s.sel);
  if (el) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  place();
  // bod 36 revízie: miesto prepočítať až po skončení plynulého posunu (scrollend), so záložným časovačom 600 ms
  window.addEventListener('scrollend', place, { once: true });
  setTimeout(place, 350); setTimeout(place, 600);
  A.pop.querySelector('.btn.primary')?.focus({ preventScroll: true });
}

function place() {
  const A = active; if (!A) return;
  const el = find(A.stops[A.i].sel);
  // značka zvýrazneného prvku: zrkadlenie (Mirror) podľa nej umiestni bublinu u diváka v jeho vlastnom rozložení
  if (el && !el.hasAttribute('data-tour-on')) { document.querySelectorAll('[data-tour-on]').forEach(n => n.removeAttribute('data-tour-on')); el.setAttribute('data-tour-on', ''); }
  if (!el) { A.spot.style.opacity = '0'; return; }
  const r = el.getBoundingClientRect(), pad = 8;
  Object.assign(A.spot.style, { opacity: '1', top: `${r.top - pad}px`, left: `${r.left - pad}px`, width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px` });
  const pw = Math.min(360, innerWidth - 24), ph = A.pop.offsetHeight || 180;
  let top = r.bottom + pad + 12;
  if (top + ph > innerHeight - 12) top = r.top - pad - 12 - ph; // nad prvkom
  if (top < 12) top = Math.max(12, Math.min(innerHeight - ph - 12, r.top + 12)); // prvok je vyšší ako obrazovka
  const left = Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2));
  Object.assign(A.pop.style, { top: `${top}px`, left: `${left}px`, width: `${pw}px` });
}

function onPopClick(e) {
  const b = e.target.closest('[data-tp]'); if (!b) return;
  e.stopPropagation();
  const a = b.dataset.tp;
  if (a === 'next') show(active.i + 1);
  else if (a === 'back') show(active.i - 1);
  else if (a === 'close') endTour();
  else if (a === 'off') { setGuide(false); document.dispatchEvent(new CustomEvent('wms-guide-changed')); }
}
function onKey(e) {
  if (!active) return;
  if (e.key === 'Escape') endTour();
  else if (e.key === 'ArrowRight') show(active.i + 1);
  else if (e.key === 'ArrowLeft') show(active.i - 1);
}

// volá sa po každom vykreslení: prehliadka sa sama spustí raz pre každý krok, ak je sprievodca zapnutý
let pending = null;
export function tourAfterRender(step, busy) {
  if (active && active.step !== step) endTour();
  if (active) { place(); return; }
  clearTimeout(pending);
  if (!guideOn() || busy || seen().includes(step)) return;
  const wait = () => (document.getElementById('splash') ? (pending = setTimeout(wait, 250)) : (pending = setTimeout(() => startTour(step), 500)));
  wait();
}

// Transparentnosť výsledkov (spec „Skeptic hardening“, P0):
//  - register metrík (jediný zdroj pre stránku Metodika aj pre okno „Ako sa to počítalo?“), generovaný z KPIS enginu
//  - register predpokladov: každý parameter behu s hodnotou, pôvodom, zdrojom a rozsahom
//  - kontrola neobvyklých výsledkov a reprodukovateľnosť (semienka, verzia, hash predpokladov)
// Všetky texty sú dvojjazyčné ({ sk, en }); nič sa neodosiela (absolútne hodnoty ostávajú len v prehliadači).
import { KPIS } from './src/report.js';
import { scenarioSchema, GREEK_FALLBACK } from './src/scenario.js';
import { KPI_INPUTS } from './company.js';
import { FIELD } from './fields.js';
import { lang, t } from './i18n.js';
import { citeHtml, bibliographyHtml } from './refs.js';
import { methFixHtml, fx } from './fixui.js';

const L = (o) => (o == null ? '' : typeof o === 'string' ? o : o[lang()] ?? o.sk);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const fmtPct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)} %`);

// ------------------------------------------------------------------ SHA-256 (synchrónne, kvôli exportu)
export function sha256(str) {
  const bytes = new TextEncoder().encode(str);
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = bytes.length, nBlocks = ((l + 9 + 63) >> 6);
  const m = new Uint8Array(nBlocks * 64); m.set(bytes); m[l] = 0x80;
  const bits = l * 8; const dv = new DataView(m.buffer);
  dv.setUint32(m.length - 8, Math.floor(bits / 2 ** 32)); dv.setUint32(m.length - 4, bits >>> 0);
  const w = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let b = 0; b < nBlocks; b++) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(b * 64 + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0; }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22), mj = (a & bb) ^ (a & c) ^ (bb & c), t2 = (S0 + mj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + bb) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0; H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

// ------------------------------------------------------------------ mechanika simulácie (na čom ukazovateľ závisí)
export const MECH = {
  routing: { sk: 'Trasy vychystávania: S-trasa (prechod každou navštívenou uličkou v bloku z jedného konca na druhý; pri nepárnom počte návrat spredu), najväčšia medzera (Hall 1993: krajné uličky celé, do vnútorných sa vchádza z oboch priečnych uličiek po najväčšiu medzeru medzi zastávkami: d_i = 2 × (L_bloku − max_medzera)) alebo trasa najbližší sused + 2-opt na mriežke uličiek.', en: 'Picking routes: S-shape (walk every visited aisle in a block end to end; with an odd number return from the front), largest-gap (Hall 1993: outer aisles end to end, interior aisles entered from both cross-aisles up to the largest gap between stops: d_i = 2 × (L_block − max_gap)) or nearest neighbour + 2-opt on the aisle grid.' },
  batching: { sk: 'Dávkovanie (zostavenie jázd): jedna objednávka na jazdu, dávky po N objednávkach v poradí príchodu, alebo dávkovanie podľa spoločných uličiek (zárodočné dávkovanie: prvá čakajúca objednávka je zárodok, pridáva sa objednávka s najväčším podielom uličiek spoločných s dávkou, kým to dovolí kapacita vozíka v riadkoch, m³ a kg). Rovnakú heuristiku používa dobrá prax bez AI aj AI. Dávka s viacerými objednávkami vyžaduje triedenie na baliacom mieste.', en: 'Batching (building trips): one order per trip, batches of N orders in arrival order, or batching by shared aisles (seed batching: the first waiting order is the seed, the order with the largest share of aisles shared with the batch is added while cart capacity in lines, m³ and kg allows). Good non-AI practice and the AI use the same heuristic. A batch with several orders requires sorting at the pack station.' },
  slotting: { sk: 'Rozmiestnenie: bez AI statické alebo 4-týždňové ABC (podľa tržieb alebo počtu vychystaní) podľa vzdialenosti od depa |x − x_depo| + y; s AI týždenné presuny podľa predpovedaných vychystaní (pri fyzike COI, ťažké kartóny dole), každý presun stojí čas.', en: 'Slotting: without AI static or 4-weekly ABC (by revenue or pick count) by distance from the depot |x − x_depot| + y; with AI weekly moves by forecast picks (with physics COI, heavy cases low), each move costs time.' },
  layout: { sk: 'Rozloženie a vzdialenosti: A rovnobežných uličiek (rozostup w_a, súradnica x_a = (a + 0,5) × w_a), B polí po oboch stranách (šírka w_b, y_b = c + (b + 0,5) × w_b, dĺžka uličky L = 2c + B × w_b, c = 1 m), predná (y = 0) a zadná (y = L) priečna ulička + voliteľne 1 (y = L/2) alebo 2 (y = L/3, 2L/3) vnútorné priečne uličky; depo v ľavom prednom rohu (0, 0) alebo v strede prednej steny (A × w_a / 2, 0). Vzdialenosť v tej istej uličke |y₁ − y₂|, medzi uličkami |x₁ − x₂| + min cez priečne uličky c_k (|y₁ − c_k| + |y₂ − c_k|).', en: 'Layout and distances: A parallel aisles (spacing w_a, x_a = (a + 0.5) × w_a), B bays per side (width w_b, y_b = c + (b + 0.5) × w_b, aisle length L = 2c + B × w_b, c = 1 m), front (y = 0) and back (y = L) cross-aisles + optionally 1 (y = L/2) or 2 (y = L/3, 2L/3) interior cross-aisles; depot at the front-left corner (0, 0) or middle of the front wall (A × w_a / 2, 0). Same-aisle distance |y₁ − y₂|, between aisles |x₁ − x₂| + min over cross-aisles c_k (|y₁ − c_k| + |y₂ − c_k|).' },
  labour: { sk: 'Čas práce (5 zložiek): 1) cestovanie = vzdialenosť / rýchlosť chôdze, 2) hľadanie a potvrdenie miesta = základný čas na riadok (pickBaseS), 3) samotný odber = čas na kusy alebo kartóny a hmotnosť (pickPerUnitS / pickPerCaseS + pickPerKgS), 4) príprava jazdy (tripSetupS na vozík), 5) triedenie na baliacom mieste (sortPerLine pri viacobjednávkovom vozíku). Kapacita = vychystávači × produktívne hodiny, nadčasy do limitu, inak objednávka čaká.', en: 'Labour time (5 components): 1) travel = distance / walking speed, 2) search and confirmation at the location = base time per line (pickBaseS), 3) physical pick = time per units or cases and weight (pickPerUnitS / pickPerCaseS + pickPerKgS), 4) trip setup (tripSetupS per cart), 5) sorting at the pack station (sortPerLine on multi-order carts). Capacity = pickers × productive hours, overtime up to the limit, otherwise the order waits.' },
  replenishment: { sk: 'Doobjednávanie: dnešná prax = pevný alebo týždenný bod objednávky = priemerný dopyt × (dodacia lehota + poistné dni); dobrá prax = týždenný bod z priemeru 28 dní; s AI bod z predpovede (úroveň 28/84 dní, ročná sezónnosť až pri 2 rokoch histórie, z × σ pre úroveň služby), návrhy schvaľuje vedúci podľa režimu. Kde AI nerozhoduje, platí pravidlo dobrej praxe. Predpoveď používa len históriu pred dňom rozhodnutia.', en: 'Replenishment: today\'s practice = a fixed or weekly reorder point = average demand × (lead time + safety days); good practice = a weekly point from the 28-day average; with AI a point from the forecast (28/84-day level, yearly seasonality only with 2 years of history, z × σ for the service level), proposals approved by the supervisor depending on the mode. Where the AI does not decide, the good-practice rule applies. The forecast uses only history before the decision day.' },
  packing: { sk: 'Paletizácia: dnešná prax každá objednávka zvlášť alebo zlučovanie podľa cieľa (pri rozvoze celá trasa), len geometria; malé objednávky ako balík; s AI zlučovanie podľa cieľa a dňa s ohľadom na nosnosť, krehkosť a stohovateľnosť. Vozidlo sa vyberá podľa paliet a hmotnosti.', en: 'Palletising: today\'s practice each order separately or consolidated by destination (whole route on multi-drop), geometry only; small orders as parcels; with AI consolidated by destination and day respecting load, fragility and stackability. The vehicle is chosen by pallets and weight.' },
  review: { sk: 'Dohľad: simulovaný vedúci posudzuje návrhy v čase, ktorý mu zadáte (s rozptylom času na návrh, spomalením ku koncu posudzovania, dňami neprítomnosti, zamietnutiami z vlastného úsudku a mierou omylu); neposúdené návrhy po lehote prepadnú.', en: 'Oversight: a simulated supervisor reviews proposals within the time you enter (with time variation per proposal, slowdown towards the end of review, absence days, discretionary rejections and an error rate); unreviewed proposals expire after the deadline.' },
  inventory: { sk: 'Presnosť zásob (B5): chyby evidencie vznikajú náhodne podľa zadaných mier; kontroly podľa pravidla základu alebo podľa rizika (AI).', en: 'Stock accuracy (B5): record errors arise randomly at the entered rates; counts follow the baseline rule or a risk ranking (AI).' },
  delivery: { sk: 'Rozvoz (B2): trasy po N zákazníkoch, čas obsluhy zastávky a prekladanie kartónov podľa vrstvenia.', en: 'Delivery (B2): routes of N customers, stop service time and case rehandling by layering.' },
  fatigue: { sk: 'Únava (B9): tempo klesá s odpracovanými hodinami, prestávky obnovujú časť; model je predpoklad.', en: 'Fatigue (B9): pace drops with hours worked, breaks restore part of it; the model is an assumption.' },
  cutoff: { sk: 'Uzávierka (B6): objednávka pred uzávierkou je splatná v ten pracovný deň, po nej nasledujúci; AI predpovedá oneskorenie z histórie.', en: 'Cut-off (B6): an order before the cut-off is due the same working day, after it the next; the AI predicts lateness from history.' },
};
const MECH_OF = {
  fillRate: ['replenishment'], backorders: ['replenishment'], lost: ['replenishment'], lostValue: ['replenishment'], stockValue: ['replenishment'], stockUnits: ['replenishment'], stockouts: ['replenishment'], pos: ['replenishment'],
  leadDays: ['replenishment', 'labour', 'routing'], backlog: ['labour', 'routing'],
  travel: ['batching', 'routing', 'slotting', 'layout'], travelPerLine: ['batching', 'routing', 'slotting', 'layout'], pickHours: ['labour', 'batching', 'routing', 'slotting'], overtime: ['labour'], sortHours: ['batching', 'labour'], relocHours: ['slotting'], reviewHours: ['review'],
  pallets: ['packing'], util: ['packing'], empty: ['packing'], ppwr: ['packing'], damage: ['packing'], trucks: ['packing'], co2: ['packing'],
  rehandled: ['delivery', 'packing'], driverH: ['delivery'], routes: ['delivery'], rackOver: ['slotting'],
  pickFails: ['inventory'], inaccurate: ['inventory'], writeOff: ['inventory'], countHours: ['inventory'],
  onTimeLines: ['cutoff', 'labour'], onTimeOrders: ['cutoff', 'labour'], fatigueH: ['fatigue'], kgGini: ['fatigue'], kgMax: ['fatigue'], awkward: ['slotting'], teamLifts: ['packing'],
};
// zdroje ku každej mechanike; author = časť modelu je predpoklad autora bez publikovaného zdroja
export const MECH_REFS = {
  routing: { ids: ['hall1993', 'roodbergen2001', 'petersen2004', 'rosenkrantz1977', 'croes1958'] },
  batching: { ids: ['dekoster1999', 'dekoster2007', 'rad2025'], author: true },
  slotting: { ids: ['hausman1976', 'heskett1963', 'petersen2004'], author: true },
  layout: { ids: ['roodbergen2001', 'ratliff1983'] },
  labour: { ids: ['dekoster2007', 'rad2025', 'wtd'], author: true },
  replenishment: { ids: ['silver2016', 'hyndman2021'] },
  packing: { ids: ['bischoff1995', 'daios2025', 'en13698', 'ppwr'] },
  review: { ids: ['aiact'], author: true },
  inventory: { ids: ['rekik2019', 'dehoratius2008', 'silver2016'], author: true },
  delivery: { ids: ['vrani2025', 'prataviera2026'], author: true },
  fatigue: { ids: ['giacomelli2026', 'grosse2015', 'zp'], author: true },
  cutoff: { ids: ['aloini2025', 'hosmer2013'], author: true },
};
// zdroje k definícii ukazovateľa (vzorec); k nim sa pridávajú zdroje mechaník
export const KPI_REFS = {
  fillRate: ['silver2016'], backorders: ['silver2016'], lost: ['silver2016'], lostValue: ['silver2016'], stockValue: ['silver2016'], stockUnits: ['silver2016'], stockouts: ['silver2016'], pos: ['silver2016'],
  travel: ['hall1993', 'roodbergen2001'], travelPerLine: ['hall1993', 'petersen2004'], pickHours: ['dekoster2007'], overtime: ['wtd'], sortHours: ['rad2025'], relocHours: [], reviewHours: ['aiact'],
  pallets: ['en13698'], util: ['en13698', 'bischoff1995'], empty: ['ppwr'], ppwr: ['ppwr'], damage: ['daios2025'], trucks: ['wd'], co2: ['glec2023', 'iso14083'],
  rehandled: ['prataviera2026'], driverH: ['vrani2025'], routes: [], rackOver: ['en15635'],
  pickFails: ['rekik2019', 'dehoratius2008'], inaccurate: ['rekik2019', 'dehoratius2008'], writeOff: ['rekik2019'], countHours: ['silver2016'],
  onTimeLines: ['aloini2025'], onTimeOrders: ['aloini2025'], fatigueH: ['giacomelli2026'], kgGini: ['gini1912'], kgMax: ['mmh'], awkward: ['waters1993'], teamLifts: ['iso11228', 'mmh'],
};
// zdroje k jednotlivým vstupným parametrom (register predpokladov, okno výpočtu, bublina i pri poli)
export const PARAM_REFS = {
  basePicking: ['dekoster1999'], baseRouting: ['hall1993', 'roodbergen2001'], baseSlotting: ['hausman1976', 'petersen2004'], baseReplen: ['silver2016'], basePallet: ['bischoff1995'],
  sortPerLine: ['rad2025'], productiveH: ['wtd'], maxOtPerDayH: ['wtd'], weeklyCapH: ['wtd'], breakAfterH: ['zp', 'wtd'], breakMin: ['zp'],
  minRopChangePct: ['aiact'], ropMaxRatio: ['aiact'], slotMovesPct: ['aiact'], autoApprovePct: ['aiact'], serviceLevel: ['silver2016'],
  fragileLoadShare: ['daios2025'], palletMaxH: ['en13698', 'daios2025'], palletMaxKg: ['en13698'], truckPallets: ['wd'], truckPayloadKg: ['wd'], co2Preset: ['glec2023', 'iso14083'], co2Factor: ['glec2023', 'iso14083'],
  stopsPerRoute: ['vrani2025'], interStopKm: ['vrani2025'], serviceMin: ['vrani2025'], routeLayering: ['prataviera2026'], rackEnabled: ['en15635'],
  errPerSkuMonth: ['rekik2019'], errPer100Lines: ['rekik2019'], errMeanUnits: ['rekik2019'], errShrinkPct: ['rekik2019'], countPolicyBase: ['silver2016'],
  aiLateRisk: ['aloini2025', 'hosmer2013'], fatiguePctPerHour: ['giacomelli2026'], paceCapPct: ['euosha2022'], aiFairness: ['euosha2022'],
  aiBatching: ['dekoster1999'], aiRouting: ['rosenkrantz1977', 'croes1958'], aiForecast: ['hyndman2021'], aiPalletizing: ['bischoff1995'],
};
// zdroje k ostatným výpočtom (štatistika, citlivosť, peniaze, ROI)
export const SECTION_REFS = {
  stats: { ids: ['law2014', 'kunsch1989'], author: true }, readiness: { ids: ['makridakis2022', 'petropoulos2023', 'tan2024', 'ansari2024', 'kolkova2022'], author: true }, readinessList: { ids: ['johnk2021', 'syntetos2005', 'zizka2026'], author: true }, routingDoc: { ids: ['hall1993', 'roodbergen2001', 'rosenkrantz1977', 'croes1958'] },
  validation: { ids: ['hall1993'], author: true },
  aiMethod: { ids: ['hyndman2021', 'kolassa2007', 'hyndman2006', 'silver2016', 'rosenkrantz1977', 'croes1958', 'bischoff1995'] },
  tornado: { ids: ['eschenbach1992', 'saltelli2008'], author: true }, supSens: { ids: ['grosse2015'], author: true },
  mismatch: { ids: ['law2014'], author: true }, money: { ids: ['silver2016', 'brealey2020'], author: true }, roi: { ids: ['botchkarev2011'] },
  pickSplit: { ids: ['dekoster2007'] },
};
const uniq = (a) => [...new Set(a)];
export const kpiRefIds = (k) => uniq([...(KPI_REFS[k] || []), ...(MECH_OF[k] || []).flatMap(m => MECH_REFS[m]?.ids || [])]);
const kpiAuthor = (k) => (MECH_OF[k] || []).some(m => MECH_REFS[m]?.author);
export const sectionCite = (k) => citeHtml(SECTION_REFS[k]?.ids, { author: !!SECTION_REFS[k]?.author });
export const paramCite = (k) => (PARAM_REFS[k]?.length ? citeHtml(PARAM_REFS[k]) : '');
const FORMULA_EN = {
  fillRate: 'order lines fully covered by stock on the day received / lines received',
  leadDays: 'mean days between order date and shipping day of each line (unfilled lines included)',
  backlog: 'orders with allocated stock not yet picked because labour capacity ran out (end of period)',
  backorders: 'order lines waiting for stock (end of period)',
  lost: 'unfilled lines older than the cancellation limit, cancelled',
  lostValue: 'cancelled units × unit price',
  travel: 'sum of route lengths on the aisle network (depot → pick locations → depot)',
  travelPerLine: 'distance walked / lines picked (comparable when workloads differ)',
  pickHours: 'trip setup + walking at the walking speed + pick time + sorting; limited by the shift and overtime rules',
  overtime: 'work beyond the productive hours per picker on a working day',
  sortHours: 'sorting seconds per line on carts carrying several orders',
  relocHours: 'relocation time per moved SKU',
  reviewHours: 'simulated supervisor time spent on AI proposals and daily plans',
  stockValue: 'units on hand × unit (selling) price, mean over days',
  stockUnits: 'units on hand, mean over days',
  stockouts: 'SKUs with demand history and zero stock at end of day (daily mean)',
  pos: 'replenishment orders raised when available stock falls below the reorder point',
  pallets: 'EUR pallets (120 × 80 cm, max 85 cm load, 1,500 kg)',
  util: 'case volume / (120 × 80 × maximum height), mean over pallets. A different base from PPWR: a lower pallet reduces this use but does not change the air in the loaded part, so both can fall at once. Use + empty space <= 100 % always holds.',
  empty: '1 − case volume / (pallet footprint × height actually used), mean over pallets. The base is the loaded height, not the maximum (see pallet volume use).',
  ppwr: 'pallets whose empty-space ratio exceeds the PPWR Art. 24 limit',
  damage: 'cases loaded above their max load + fragile cases above 50 % of max load + non-stackable cases with something on top',
  trucks: 'per destination and day: max(pallets / 33, kg / 24 t), rounded up',
  co2: 'tonne-km × emission factor from the scenario; for delivery routes + km between stops at half load',
  rehandled: 'at each stop, cases in layers above the lowest layer holding goods for that stop that are still going further',
  driverH: 'stops × service time + rehandled cases × rehandling time',
  routes: 'orders of one destination and day grouped by N customers per route',
  rackOver: 'locations where the weight in the pick face exceeds the level rating; summed over days',
  pickFails: 'lines where the system allocated more units than were physically there; the record is then corrected',
  inaccurate: 'SKUs whose system stock differs from physical / SKUs with stock or an error',
  writeOff: 'units in the system but not physically there (found at a pick failure or a count)',
  countHours: 'counts per day × count time; deducted from picking capacity',
  onTimeLines: 'lines shipped by the due day / lines shipped',
  onTimeOrders: 'orders whose last line left by the due day / orders with a known outcome',
  fatigueH: 'extra trip time caused by slowing with hours worked (assumed fatigue model)',
  kgGini: 'Gini coefficient of kg lifted per picker per day (0 = all equal)',
  kgMax: 'largest daily load of one (anonymous) picker',
  awkward: 'cases above 15 kg picked from levels 3–4',
  teamLifts: 'cases above 25 kg (ISO 11228-1 reference mass, used as an assumption)',
};
const LIMITS = {
  replenishment: { sk: 'Dodávatelia sú modelovaní dodacou lehotou a náhodným oneskorením; nemodeluje sa minimálne množstvo objednávky ani rozpočet.', en: 'Suppliers are modelled by lead time and random delay; minimum order quantities and budgets are not modelled.' },
  routing: { sk: 'Zjednodušená pravouhlá sieť uličiek (voliteľne 0–2 vnútorné priečne uličky, depo v rohu alebo v strede); nemodelujú sa jednosmerné uličky ani zácpy vozíkov.', en: 'Simplified rectangular aisle grid (optionally 0–2 interior cross-aisles, depot at corner or middle); one-way aisles and cart congestion are not modelled.' },
  labour: { sk: 'Čas je rozdelený na chôdzu, hľadanie/potvrdenie miesta, odber kusov, prípravu jazdy a triedenie, no sadzby sú konštantné pre všetkých vychystávačov.', en: 'Time is split into walking, location search/confirmation, unit pick, trip setup and sorting, but the rates are constant across pickers.' },
  packing: { sk: 'Paletizácia je heuristika, nie optimum; stabilitu a fixáciu nákladu model nehodnotí.', en: 'Palletising is a heuristic, not an optimum; load stability and securing are not assessed.' },
  review: { sk: 'Simulovaný vedúci rozhoduje podľa jednoduchého modelu (hranice, náhodné zamietnutie z úsudku, miera omylu, neprítomnosť, únava); skutočný človek s kontextom skladu môže rozhodovať inak.', en: 'The simulated supervisor decides by a simple model (bounds, random discretionary rejection, error rate, absence, fatigue); a real person with warehouse context may decide differently.' },
  inventory: { sk: 'Miery chýb sú predpoklad alebo vaše zadanie; skutočné chyby bývajú zhlukované.', en: 'Error rates are an assumption or your input; real errors tend to cluster.' },
  delivery: { sk: 'Bez reálnych cestných vzdialeností a časových okien zákazníkov.', en: 'No real road distances or customer time windows.' },
  fatigue: { sk: 'Model únavy je predpoklad bez kalibrácie na vašich ľuďoch.', en: 'The fatigue model is an assumption not calibrated on your people.' },
  cutoff: { sk: 'Uzávierka je jedna denná hodina pre všetkých zákazníkov.', en: 'The cut-off is a single daily hour for all customers.' },
  slotting: { sk: 'Presun SKU je okamžitý po vykonaní práce; nemodeluje sa zablokovanie uličky.', en: 'An SKU move is instant once the work is done; aisle blocking is not modelled.' },
  layout: { sk: 'Rovnaký tvar skladu pre všetky režimy; mení sa len rozmiestnenie a trasy.', en: 'The same warehouse shape for all modes; only slotting and routes change.' },
};

// pseudo-vstupy bez poľa vo formulári (pochádzajú zo súborov alebo z rozmerov skladu)
const PSEUDO = {
  layout: { sk: 'Rozmery skladu (uličky × polia × úrovne)', en: 'Warehouse size (aisles × bays × levels)' },
  leadData: { sk: 'Dodacie lehoty položiek', en: 'Item lead times' },
  orderIds: { sk: 'Čísla objednávok (bez nich odvodené: zákazník + deň)', en: 'Order numbers (without them derived: customer + day)' },
  stockStart: { sk: 'Počiatočná zásoba', en: 'Starting stock' },
  prices: { sk: 'Ceny položiek', en: 'Item prices' },
  dims: { sk: 'Rozmery a hmotnosti položiek', en: 'Item dimensions and weights' },
  maxLoad: { sk: 'Nosnosť kartónov', en: 'Case load ratings' },
  fragile: { sk: 'Krehkosť a stohovateľnosť', en: 'Fragility and stackability' },
  kmAvg: { sk: 'Vzdialenosť k zákazníkovi', en: 'Distance to customer' },
  co2Factor: { sk: 'Emisný faktor', en: 'Emission factor' },
  serviceLevel: { sk: 'Cieľová úroveň služby', en: 'Target service level' },
};

const KPI_UNIT_EN = { obj: 'orders', 'obj.': 'orders', riadky: 'lines', dni: 'days', ks: 'units', palety: 'pallets', kartóny: 'cases', kamióny: 'trucks', trasy: 'routes', 'miesto-dni': 'location-days', zdvihy: 'lifts' };
export const REGISTRY = KPIS.map(k => ({
  id: k.key, group: k.group, unit: k.unit === 'GBP' ? '' : k.unit, unitEn: k.unit === 'GBP' ? '' : (KPI_UNIT_EN[k.unit] || k.unit),
  formula: { sk: k.formula, en: FORMULA_EN[k.key] || k.formula },
  inputs: KPI_INPUTS[k.key] || [],
  mech: MECH_OF[k.key] || [],
  limitations: (MECH_OF[k.key] || []).map(m => LIMITS[m]).filter(Boolean),
  provenance: { sk: 'Štítok podľa pôvodu vstupov: všetky z vašich údajov alebo zadané vami = „Z vašich údajov“; aspoň jeden kalibrovaný = „Kalibrované“; aspoň jeden predvolený = „Odhad“.', en: 'Badge by input origin: all from your data or entered by you = "From your data"; at least one calibrated = "Calibrated"; at least one default = "Estimate".' },
}));
export const REG = Object.fromEntries(REGISTRY.map(r => [r.id, r]));

// ------------------------------------------------------------------ register predpokladov
const SCHEMA = scenarioSchema(GREEK_FALLBACK);
const SCHEMA_ITEM = Object.fromEntries(SCHEMA.flatMap(g => g.items.map(it => [it.key, it])));
const SCHEMA_EN = {
  slotS: ['Checking one SKU move', 'Simulated supervisor: 30 s per SKU move (author\'s assumption).'],
  waveS: ['Checking the daily picking plan', 'Simulated supervisor: 300 s (5 min) for the daily picking plan (author\'s assumption).'],
  palletS: ['Checking the daily pallet plan', 'Simulated supervisor: 300 s (5 min) for the daily pallet plan (author\'s assumption).'],
  expireWorkdays: ['Proposal expires after', 'Unreviewed proposals expire after 5 working days (author\'s assumption).'],
  reviewOrder: ['Order of reviewing proposals', 'Proposals are reviewed from the highest impact first (safety moves first).'],
  minRopChangePct: ['AI proposes a reorder-point change from', 'AI Act Art. 14/26 guardrails: the AI only proposes reorder-point changes of at least 10 %.'],
  ropMaxRatio: ['Supervisor rejects reorder point outside', 'AI Act Art. 14/26 guardrails: the supervisor rejects a reorder point outside 1/3× to 3× of the baseline.'],
  slotMovesPct: ['Weekly move limit', 'AI Act Art. 14/26 guardrails: at most 5 % of SKUs moved per week.'],
  autoApprovePct: ['Auto-approve small reorder-point changes up to', 'Tiered approval: small changes within bounds are applied automatically (0 % = off).'],
  pickPerCaseS: ['Time per case', 'Author\'s assumption: 5 s per case on physics sites.'],
  pickPerKgS: ['Time per kg of case', 'Author\'s assumption: 0.2 s/kg per case on physics sites.'],
  cartVolM3: ['Cart capacity: volume', 'Author\'s assumption: 1.0 m³ per cart trip.'],
  cartKg: ['Cart capacity: weight', 'Author\'s assumption: 300 kg per cart trip.'],
  aiForecast: ['Forecast reorder points', 'Ablation switch: turning it off keeps the baseline reorder rule.'],
  aiSlotting: ['Dynamic slotting', 'Ablation switch: turning it off keeps static ABC slotting.'],
  aiBatching: ['Order batching', 'Ablation switch: turning it off picks one order per trip.'],
  aiRouting: ['Routing (nearest neighbour + 2-opt)', 'Ablation switch: turning it off uses S-shape routes.'],
  aiPalletizing: ['Constraint-aware palletising', 'Ablation switch: turning it off uses geometry-only palletising.'],
  fragileLoadShare: ['Fragile case carries', 'MixedPalletBoxes (Daios & Kostavelis 2025): limit heavy loads on fragile items to 50 % of max load.'],
  palletMaxH: ['Max pallet load height', 'EUR pallet 1200 × 800 mm (EN 13698-1), load height 85 cm per MixedPalletBoxes.'],
  palletMaxKg: ['Max pallet weight', 'EUR pallet 1200 × 800 mm (EN 13698-1), working load 1,500 kg.'],
  truckPallets: ['Truck: pallets', '13.6 m semi-trailer holds 33 EUR pallets; Directive 96/53/EC.'],
  truckPayloadKg: ['Truck: payload', 'Directive 96/53/EC: 40 t limit (5 axles), payload ~24 t (assumption).'],
  co2Preset: ['Emission factor', 'GLEC Framework v3.0/v3.1 (ISO 14083, CountEmissionsEU), via Climatiq.'],
  co2Custom: ['Custom emission factor', 'Used when Custom value is selected.'],
  routeLayering: ['AI route layering', 'Route-ordered layering for 3PL multi-drop routes (Cannas et al. 2024, via Prataviera 2026).'],
  faceM3: ['Pick-face location volume', 'Author\'s assumption: bay 1.3 m × depth 0.8 m × height 0.75 m = 0.8 m³.'],
  aiRackAware: ['AI respects rack load limits', 'AI only places an SKU on a level that its full pick face will not overload (EN 15635).'],
  errMeanUnits: ['Mean error size', 'ECR study (7 European retailers, ~1M SKUs): mean discrepancy +6.6 / −6.0 units.'],
  errShrinkPct: ['Share of errors with lower physical stock', 'Author\'s assumption: ECR reports similar discrepancies in both directions (50 %).'],
  countS: ['Time for one stock count', 'Author\'s assumption: 120 s (2 min) to count one location.'],
  countPolicyBase: ['Baseline count selection', 'Common practice: ABC cycle counting.'],
  aiCycleCount: ['AI selects count locations by risk', 'AI ranks locations by movements × days since last count and recent pick failures.'],
  aiLateRisk: ['AI predicts late orders (logistic regression)', 'Logistic regression trained on completed orders (inspired by Aloini et al. 2025).'],
  shadowMinGainPct: ['Required shadow-trial improvement', 'Minimum improvement during the shadow trial for a component to switch on (2 %).'],
  shadowBench: ['Shadow compares the AI forecast with', 'naive = the history average before the period (original); rule = the rule the AI replaces (28-day average, good practice).'],
  shadowCostGate: ['Shadow switches a component on by cost too', 'The forecast switches on only if it is more accurate, not more biased, and its reorder points priced on real demand cost less than the rule\'s; batching and routes only if the saved hours (overtime only with paid shifts) exceed the supervisor time.'],
  shadowSupRatio: ['Supervisor hour / warehouse worker hour (shadow)', 'From the entered wages; author\'s assumption 1.5 otherwise.'],
  shadowLabourFixed: ['Labour as paid shifts (shadow)', 'With paid shifts, shorter walking saves money only through overtime.'],
  shadowOtFactor: ['Overtime hour / normal hour (shadow)', 'From the entered overtime premium.'],
  shadowHoldPct: ['Stock holding cost (shadow)', 'If > 0, the shadow prices AI and rule reorder points on real lead-time demand.'],
  shadowDelayPct: ['Cost of a waiting line (shadow)', 'As the delay cost in money (A8).'],
  shadowSupWage: ['Supervisor wage (shadow)', 'Used to price the time spent approving reorder points.'],
  shadowThen: ['Decision mode after shadow trial', 'Who decides after the shadow trial passes (AI + person or AI alone).'],
  recoveryPct: ['Break reduces fatigue by', 'Author\'s assumption (50 %).'],
  paceCapPct: ['AI plans at most', 'Pace cap (% of productive shift time; EU-OSHA).'],
  aiFairness: ['AI shares trips fairly across pickers', 'AI assigns the next trip to the picker with the lowest cumulative load (anonymous daily IDs).'],
  multiDrop: ['Enable multi-drop delivery routes', 'Orders to the same destination on the same day are grouped into multi-stop routes.'],
  rackEnabled: ['Enable rack load check', 'EN 15635: load on each level must stay within the rated load on the rack label.'],
  invEnabled: ['Enable stock-record errors', 'System stock diverges from physical stock (theft, damage, picking/receiving errors).'],
  cutoffEnabled: ['Enable shipping cut-off', 'Orders received before the cut-off are due the same working day, after it the next working day.'],
  fatigueEnabled: ['Enable fatigue model', 'Picking slows down with hours worked and breaks restore part of the pace (assumed model).'],
  // revízia 2026-11 (WMS_Lab_fix_list)
  aiFallback: ['Rule when the AI does not decide', 'A1: where the AI does not decide (component off, outage, rejected or expired proposal), the good-practice rule applies; bounds are measured from it.'],
  aiFromPeriodStart: ['AI decides only from the start of the measured period', 'A4/A9: rules in all modes during warm-up, so the AI\'s first moves and the shadow trial are inside the measured period.'],
  sameStart: ['All modes start from the same layout', 'A4: the AI gets no free initial reslotting; every move costs moving time and is subject to the weekly limit.'],
  autoGuardrails: ['Same technical bounds for the AI alone', 'A3: the reorder-point bounds, minimum change and weekly move limit also apply in "AI alone".'],
  bestSsSigma: ['Good practice: safety stock with the same formula as the AI', 'Revision 2026-11-25: the weekly good-practice reorder point = 28-day average × lead time + z × σ (28 days) × √lead time, i.e. the same service target as the AI. The stock difference between AI and good practice then comes only from the forecast. Off = the original safety days.'],
  bestConstrained: ['Good practice: pallets with load limits and no heavy cartons above shoulder height', 'Revision 2026-11-25: a rule-based WMS can build pallets by load capacity and fragility and keep heavy cartons below shoulder height. With this switch good practice (and the AI fallback) does so too, so the AI gains no points from a comparison with a weak rule.'],
  aiSsCap: ['AI safety stock at most the rule\'s', 'Original behaviour: safety stock from the AI forecast (z·σ·√L) is capped at the rule\'s safety stock (daily demand × safety days). Revision 2026-11-25: off in the company version, because the cap put the AI at a one-sided disadvantage on service.'],
  abcHysteresis: ['Periodic ABC with hysteresis', 'A5: an item moves only if its class changed in two consecutive recalculations and the walking saving exceeds the moving work.'],
  abcMaxMovePct: ['Periodic ABC: max moves per recalculation', 'Author\'s assumption: cap on moves per 4-weekly recalculation.'],
  seasonMinYears: ['Yearly seasonality only with history of at least', 'A10: a yearly seasonal ratio needs several yearly cycles (Hyndman & Athanasopoulos 2021); otherwise only the demand level is used.'],
  moveErrDays: ['Duration of higher error rate after a move', 'Author\'s assumption.'],
  countPlanS: ['Checking the daily count plan', 'Author\'s assumption: in AI + WMS the supervisor confirms the list of locations to count; without confirmation the rule applies.'],
  co2Method: ['Transport emissions method', 'A7: per vehicle: fuel use of an empty and a full vehicle, linear in payload weight, × diesel well-to-wheel factor (EN 16258).'],
  co2Return: ['Count the empty return trip', 'An own vehicle returns to the warehouse empty.'],
  failEnabled: ['Simulate AI failures', 'A2: author\'s assumptions; 0 = source off.'],
  parcelEnabled: ['Small orders as parcels', 'A6: a small order does not need its own EUR pallet.'],
};
const UNIT_EN = { '% za rok': '% per year', '% hodnoty za deň': '% of value per day', '€/h': '€/h', 'x': '×', '% SKU': '% of SKUs', 'roky': 'years', 'na SKU za rok': 'per SKU per year', 'x týždenný dopyt': '× weekly demand', '% (σ)': '% (σ)', '% dní': '% of days', '% za mesiac': '% per month', 'riadky': 'lines', 'prac. dní': 'workdays', 'dni dopytu': 'days of demand', 'dni': 'days', 'zastávky': 'stops', 'miesta': 'locations', 'hod.': 'h', 'palety': 'pallets', 'x základu': '× baseline', '% max. zaťaženia': '% of max load', 'na SKU za mesiac': 'per SKU/month', 'na 100 riadkov': 'per 100 lines', 'ks': 'units', 'obj.': 'orders' };
const unitB = (u) => (!u ? { sk: '', en: '' } : typeof u === 'object' ? u : { sk: u, en: UNIT_EN[u] || u });
// Hodnoty zo zdrojov (spec 1.4, P1.6); kind: data = rozsah v dátach, means = dva priemery, limit/min = predpis, factors = emisné faktory: uvádzajú sa LEN hodnoty z primárnych zdrojov, predpisov alebo reálnych
// dátových súborov s citáciou; pri všetkom ostatnom ostáva null (= v UI „neurčený“).
export const PLAUSIBLE_RANGES = {
  serviceMin: { refs: ['vrani2025'], kind: 'data', range: [4, 12], unit: 'min', cite: { sk: '4–12 min (priemer 6,2 min) – CERTH / Zenodo 15310106 (Attika, 9 dní, 63–84 zastávok/deň)', en: '4–12 min (mean 6.2 min) – CERTH / Zenodo 15310106 (Attica, 9 days, 63–84 stops/day)' } },
  errMeanUnits: { refs: ['rekik2019'], kind: 'means', range: [6.0, 6.6], unit: 'ks', cite: { sk: '6,0–6,6 ks (priemerná záporná / kladná odchýlka) – štúdia ECR, 7 európskych reťazcov (~1 mil. SKU)', en: '6.0–6.6 units (mean negative / positive discrepancy) – ECR study, 7 European retailers (~1M SKUs)' } },
  weeklyCapH: { refs: ['wtd'], kind: 'limit', range: [0, 48], unit: 'h', cite: { sk: '≤ 48 h/týždeň v priemere vrátane nadčasov – smernica 2003/88/ES čl. 6', en: '≤ 48 h/week on average incl. overtime – Directive 2003/88/EC Art. 6' } },
  breakAfterH: { refs: ['zp', 'wtd'], kind: 'limit', range: [0, 6], unit: 'h', cite: { sk: '≤ 6 h nepretržitej práce – Zákonník práce 311/2001 Z. z. § 91 a smernica 2003/88/ES čl. 4', en: '≤ 6 h of continuous work – Slovak Labour Code 311/2001 § 91 and Directive 2003/88/EC Art. 4' } },
  breakMin: { refs: ['zp'], kind: 'min', range: [30, 120], unit: 'min', cite: { sk: '≥ 30 min pri zmene nad 6 h – Zákonník práce 311/2001 Z. z. § 91', en: '≥ 30 min for shifts over 6 h – Slovak Labour Code 311/2001 § 91' } },
  palletMaxKg: { refs: ['en13698'], kind: 'limit', range: [0, 1500], unit: 'kg', cite: { sk: '≤ 1 500 kg nominálne pracovné zaťaženie EUR palety – EN 13698-1:2003', en: '≤ 1,500 kg nominal working load of a EUR pallet – EN 13698-1:2003' } },
  co2Preset: { refs: ['glec2023', 'iso14083'], kind: 'factors', range: [0.089, 0.124], unit: 'kg CO2e/tkm', cite: { sk: '0,089 (TTW) – 0,124 (WTW) kg CO2e/tkm pre návesovú súpravu < 34 t – GLEC Framework v3.0/v3.1 (ISO 14083)', en: '0.089 (TTW) – 0.124 (WTW) kg CO2e/tkm for an articulated truck < 34 t – GLEC Framework v3.0/v3.1 (ISO 14083)' } },
};
export const sourceType = (src) => {
  if (!src) return 'author';
  if (/^Predpoklad|predpoklad\)|Ako vo wms-sim/i.test(src)) return 'author';
  if (/Smernica|ISO|EN \d|PPWR|AI Act|nariadenie|GDP|Zákonník|\(EÚ\)|\(ES\)|EHS/.test(src)) return 'standard';
  return 'literature';
};
const ORIGIN = { user: 'user', data: 'data', default: 'default', blank: 'default', calibrated: 'calibrated', off: 'off', on: 'user' };

// ctx: { values, origin, sc (resolveScenario výsledok), base, calib }
export function buildAssumptions(ctx) {
  const out = [];
  const seen = new Set();
  const push = (key, label, value, unit, origin, src, min, max) => {
    if (seen.has(key)) return; seen.add(key);
    const pr = PLAUSIBLE_RANGES[key] || null;
    const uObj = unitB(unit);
    const srcObj = typeof src === 'object' && src ? src : { sk: src || '', en: SCHEMA_EN[key]?.[1] || L(FIELD[key]?.info) || src || '' };
    out.push({ key, label, value, unit: L(uObj), unitObj: uObj, origin, source: L(srcObj), sourceObj: srcObj, sourceType: origin === 'user' || origin === 'data' ? 'yours' : sourceType(typeof src === 'string' ? src : src?.sk || ''), allowed: min != null && max != null ? [min, max] : null, plausible: pr ? pr.range : null, plausibleCite: pr ? pr.cite : null, plausibleKind: pr ? pr.kind : null, plausibleRefs: pr ? pr.refs : null });
  };
  const o = (k) => (ctx.calib?.adjusted && ctx.calib.keys.includes(k) ? 'calibrated' : ORIGIN[ctx.origin?.[k]] || 'default');
  for (const fd of Object.values(FIELD)) {
    if (['decl', 'money'].includes(fd.group) || fd.role === 'switch' || fd.type === 'days' || fd.type === 'text') continue;
    const it = SCHEMA_ITEM[fd.key];
    let v = ctx.sc && fd.key in ctx.sc ? ctx.sc[fd.key] : ctx.base && fd.key in ctx.base ? ctx.base[fd.key] : ctx.values?.[fd.key];
    if (v == null || v === '') v = fd.def ?? it?.def;
    if (v == null || v === '') continue;
    if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v.replace(',', '.')))) v = Number(v.replace(',', '.'));
    push(fd.key, fd.label, v, fd.unit, o(fd.key), { sk: it?.src || fd.info?.sk || '', en: fd.info?.en || SCHEMA_EN[fd.key]?.[1] || '' }, fd.min ?? it?.min, fd.max ?? it?.max);
  }
  for (const g of SCHEMA) for (const it of g.items) {
    if (it.key === 'seed' || !ctx.sc || !(it.key in ctx.sc)) continue;
    push(it.key, { sk: it.label, en: SCHEMA_EN[it.key]?.[0] || L(FIELD[it.key]?.label) || it.label }, ctx.sc[it.key], it.unit, o(it.key), { sk: it.src, en: SCHEMA_EN[it.key]?.[1] || FIELD[it.key]?.info?.en || it.src }, it.min, it.max);
  }
  // rozmery skladu ako jeden riadok (pseudo-vstup „layout“)
  if (ctx.values?.aisles) push('layout', PSEUDO.layout, `${ctx.values.aisles} × ${ctx.values.baysPerSide} × ${ctx.values.levels}`, '', 'user', '', null, null);
  return out;
}
export const assumptionsHash = (list) => sha256(JSON.stringify(list.map(a => [a.key, a.value, a.origin])));

// ------------------------------------------------------------------ neobvyklé výsledky (2.4)
export function sanityFlag(k) {
  if (!k || k.control) return null;
  const m = k.rel?.mean;
  const A = k.absA?.mean, B = k.absB?.mean;
  const abs = { a: A, b: B };
  if (k.verdict === 'newFromZero') return { code: 'fromZero', ...abs };
  if (m == null) return null;
  if (m <= -99.5) return { code: 'minus100', ...abs };
  if ((k.key === 'travel' || k.key === 'travelPerLine') && m < -60) return { code: 'travel60', ...abs };
  if (k.key === 'util' && m > 100) return { code: 'util100', ...abs };
  if (Math.abs(m) > 200) return { code: 'big', ...abs };
  return null;
}
export const SANITY = {
  fromZero: { sk: 'Bez AI bola hodnota 0, zmena v % sa nedá vypočítať.', en: 'Without AI the value was 0, so a % change cannot be computed.' },
  minus100: { sk: 'Pokles o 100 %: v režime bez AI bolo {a}, v tomto režime {b}. Overte, či základ nie je malý počet udalostí.', en: '100 % drop: {a} without AI, {b} in this mode. Check whether the baseline is a small number of events.' },
  travel60: { sk: 'Úspora chôdze nad 60 % je viac, ako zvyčajne uvádza literatúra. Hlavný dôvod býva, že základ chodí s každou objednávkou zvlášť (jedna objednávka na jazdu).', en: 'A walking saving above 60 % is more than the literature usually reports. The main reason is usually that the baseline walks each order separately (one order per trip).' },
  util100: { sk: 'Využitie palety vzrástlo o viac ako 100 %: základ stavia každú objednávku na samostatnú paletu, preto je jeho využitie nízke.', en: 'Pallet use rose by more than 100 %: the baseline builds each order on its own pallet, so its use is low.' },
  big: { sk: 'Zmena o viac ako 200 % (z {a} na {b}). Pri malom základe aj malý rozdiel vyzerá veľký.', en: 'A change of more than 200 % ({a} to {b}). With a small baseline, even a small difference looks large.' },
};

// ------------------------------------------------------------------ HTML
const O_LABEL = { user: { sk: 'Zadané vami', en: 'Entered by you' }, data: { sk: 'Vaše údaje', en: 'Your data' }, default: { sk: 'Predvolené', en: 'Default' }, calibrated: { sk: 'Kalibrované', en: 'Calibrated' }, off: { sk: 'Vypnuté', en: 'Off' } };
const ST_LABEL = { yours: { sk: 'od vás', en: 'from you' }, author: { sk: 'predpoklad autora (bez primárneho zdroja)', en: "author's assumption (no primary source)" }, standard: { sk: 'predpis / norma', en: 'regulation / standard' }, literature: { sk: 'literatúra / dátový zdroj', en: 'literature / data source' } };
const UI = {
  how: { sk: 'Ako sa to počítalo?', en: 'How was this calculated?' },
  meth: { sk: 'Metodika', en: 'Methodology' },
  close: { sk: 'Zavrieť', en: 'Close' },
  formula: { sk: 'Vzorec', en: 'Formula' }, unit: { sk: 'Jednotka', en: 'Unit' }, mech: { sk: 'Na čom to závisí v simulácii', en: 'What it depends on in the simulation' },
  lim: { sk: 'Známe obmedzenia', en: 'Known limitations' }, ins: { sk: 'Vstupy použité v tomto behu', en: 'Inputs used in this run' },
  insAll: { sk: 'Vstupy', en: 'Inputs' }, val: { sk: 'Hodnota', en: 'Value' }, orig: { sk: 'Pôvod', en: 'Origin' }, src: { sk: 'Zdroj', en: 'Source' },
  abs: { sk: 'Absolútne hodnoty (len vo vašom prehliadači, neexportujú sa)', en: 'Absolute values (only in your browser, not exported)' },
  delta: { sk: 'Rozdiel', en: 'Difference' }, change: { sk: 'Zmena', en: 'Change' }, ci: { sk: '95 % interval', en: '95 % interval' },
  ciNote: { sk: 'Interval je z {n} opakovaní (t-interval). Opakovanie 1 = vaše pôvodné objednávky a predvolené hodnoty; ďalšie opakovania vyberajú dopyt po celých týždňoch z vašej histórie (blokový bootstrap) a predvolené časy práce náhodne v rozsahu ±20 % (rozsah je predpoklad). Zahŕňa teda variabilitu dopytu, neistotu časov práce a náhodné zložky simulácie; keďže sa porovnávajú páry s rovnakým semienkom, interval rozdielu býva úzky. Nezahŕňa ostatné predpoklady autora (cena meškania, správanie vedúceho, miery chýb AI; pozri citlivosť a mapu prahov), chybu samotného modelu (zjednodušené rozloženie, pevné pravidlá vedúceho) ani hodnoty, ktoré ste zadali vy.', en: 'The interval is from {n} replications (t-interval). Replication 1 = your original orders and default values; further replications draw demand by whole weeks from your history (block bootstrap) and default work times at random within ±20 % (the range is an assumption). It therefore includes demand variability, uncertainty of work times and the random parts of the simulation; since pairs with the same seed are compared, the interval of the difference is usually narrow. It does not include the other author assumptions (delay cost, supervisor behaviour, AI error rates; see the sensitivity analysis and the threshold map), error of the model itself (simplified layout, fixed supervisor rules) or values you entered.' },
  toMeth: { sk: 'Celá metodika', en: 'Full methodology' },
  assumptions: { sk: 'Predpoklady behu', en: 'Assumptions of this run' },
  aLead: { sk: 'Každý parameter, ktorý simulácia použila: hodnota, pôvod a zdroj. „Predpoklad autora“ znamená, že hodnota nemá primárny zdroj a treba ju overiť vo vašom sklade. Rozsah „povolený“ je len kontrola vstupu, nie hodnota zo zdroja.', en: 'Every parameter the simulation used: value, origin and source. "Author\'s assumption" means the value has no primary source and should be checked in your warehouse. The "allowed" range is only an input check, not a sourced value.' },
  allowed: { sk: 'Povolený rozsah', en: 'Allowed range' }, plaus: { sk: 'Hodnota zo zdroja', en: 'Sourced value' }, pk_data: { sk: 'Rozsah v reálnych dátach', en: 'Range in real data' }, pk_means: { sk: 'Publikované priemery (nie rozptyl)', en: 'Published means (not a spread)' }, pk_limit: { sk: 'Zákonný / normový limit', en: 'Legal / standard limit' }, pk_min: { sk: 'Zákonné minimum', en: 'Legal minimum' }, pk_factors: { sk: 'Publikované emisné faktory', en: 'Published emission factors' }, none: { sk: 'neurčený', en: 'not determined' },
  dl: { sk: 'Stiahnuť predpoklady (JSON, len lokálne)', en: 'Download assumptions (JSON, local only)' },
  repro: { sk: 'Reprodukovateľnosť', en: 'Reproducibility' },
  reproTxt: { sk: 'Semienka {s} · verzia {v} · zostavenie {b} · hash predpokladov {h}. Rovnaké údaje, nastavenia a semienka dajú bitovo rovnaké výsledky.', en: 'Seeds {s} · version {v} · build {b} · assumptions hash {h}. The same data, settings and seeds give bit-identical results.' },
  refsH: { sk: 'Literatúra a zdroje', en: 'References and sources' }, refsLead: { sk: 'Všetky zdroje použité vo výpočtoch, abecedne. DOI overené cez Crossref, ostatné odkazy otvorené 2026-11-19. Normy CEN a ISO nie sú voľne dostupné, preto sa uvádza len ich presné označenie. Hodnoty bez zdroja sú v texte označené ako predpoklad autora.', en: 'All sources used in the calculations, alphabetically. DOIs checked via Crossref, other links opened on 2026-11-19. CEN and ISO standards are not freely available, so only their exact designation is given. Values without a source are marked as the author\'s assumption in the text.' },
  methLead: { sk: 'Ako simulátor počíta každý ukazovateľ. Stránka sa generuje z toho istého registra, ktorý používa výpočet, takže sa nemôže rozísť s kódom.', en: 'How the simulator computes each indicator. The page is generated from the same registry the calculation uses, so it cannot drift from the code.' },
  modes: { sk: 'Režimy', en: 'Modes' }, stats: { sk: 'Štatistika', en: 'Statistics' },
  statsTxt: { sk: 'Každý režim beží na tých istých objednávkach s rovnakými semienkami. Zmena = (režim − porovnávaný režim) / porovnávaný režim × 100 pre každé opakovanie; zobrazuje sa priemer a 95 % t-interval. Opakovanie 1 používa pôvodné objednávky; ďalšie vyberajú dopyt po celých týždňoch z histórie (blokový bootstrap, rovnaký pre všetky režimy) a predvolené časy práce v rozsahu ±20 %. Dni zábehu sa nepočítajú. Verdikt „lepšie/horšie“ len ak interval nepresahuje nulu; pri menej ako 3 opakovaniach s otáznikom.', en: 'Each mode runs on the same orders with the same seeds. Change = (mode − compared mode) / compared mode × 100 per replication; the mean and a 95 % t-interval are shown. Replication 1 uses the original orders; further ones draw demand by whole weeks from the history (block bootstrap, the same for all modes) and default work times within ±20 %. Warm-up days are excluded. A "better/worse" verdict only if the interval does not cross zero; with fewer than 3 repeats it gets a question mark.' },
  mechH: { sk: 'Mechanika simulácie', en: 'Simulation mechanics' }, metrics: { sk: 'Ukazovatele', en: 'Indicators' },
  unusual: { sk: 'Neobvyklý výsledok', en: 'Unusual result' },
  pickSplit: { sk: 'Rozklad času vychystávania (hodiny za obdobie, priemer cez opakovania)', en: 'Pick-time breakdown (hours over the period, mean across replications)' },
  psTravel: { sk: '1. Chôdza (cestovanie medzi miestami)', en: '1. Travel (walking between locations)' },
  psSearch: { sk: '2. Hľadanie miesta a potvrdenie riadku (pickBaseS)', en: '2. Location search and line confirmation (pickBaseS)' },
  psPick: { sk: '3. Odber kusov / kartónov (pickPerUnitS / pickPerCaseS + kg)', en: '3. Physical pick of units / cases (pickPerUnitS / pickPerCaseS + kg)' },
  psSetup: { sk: '4. Príprava a odovzdanie jazdy (tripSetupS)', en: '4. Trip setup and handover (tripSetupS)' },
  psSort: { sk: '5. Triedenie pri dávkovaní (sortPerLine)', en: '5. Sorting after batch picking (sortPerLine)' },
  routingDocH: { sk: 'Vzorce vzdialeností, trás a času vychystávania', en: 'Travel-distance, routing and pick-time formulas' },
  routingDoc: { sk: 'Súradnice: ulička a ∈ {0…A−1} má x_a = (a + 0,5)·w_a; pole b ∈ {0…B−1} má y_b = c + (b + 0,5)·w_b; dĺžka uličky L = 2c + B·w_b (c = 1 m). Depo: roh (0, 0) alebo stred (A·w_a/2, 0). Priečne uličky v y ∈ C_y ({0, L}, pri 1 vnútornej {0, L/2, L}, pri 2 {0, L/3, 2L/3, L}). Vzdialenosť: d(p,q) = |y_p − y_q| ak x_p = x_q, inak |x_p − x_q| + min_{c_k ∈ C_y}(|y_p − c_k| + |y_q − c_k|). S-trasa (1 blok, k navštívených uličiek x₁…x_k): d = |x₁ − x_d| + (x_k − x₁) + |x_k − x_d| + k·L (párne k) resp. (k − 1)·L + 2·max y(x_k) (nepárne k). Najväčšia medzera (Hall 1993, k ≥ 2): d = vodorovný prechod + 2·L + Σ_{i=2}^{k−1} 2·(L − max_medzera(x_i)). Optimalizovaná trasa: najbližší sused z depa + 2-opt výmeny hrán s Δ < 0. Čas jazdy: T = tripSetupS + d / walkSpeed + Σ_riadky (pickBaseS + odber_kusov) + (viac objednávok ? sortPerLine × riadky : 0).', en: 'Coordinates: aisle a ∈ {0…A−1} has x_a = (a + 0.5)·w_a; bay b ∈ {0…B−1} has y_b = c + (b + 0.5)·w_b; aisle length L = 2c + B·w_b (c = 1 m). Depot: corner (0, 0) or middle (A·w_a/2, 0). Cross-aisles at y ∈ C_y ({0, L}, with 1 interior {0, L/2, L}, with 2 {0, L/3, 2L/3, L}). Distance: d(p,q) = |y_p − y_q| if x_p = x_q, else |x_p − x_q| + min_{c_k ∈ C_y}(|y_p − c_k| + |y_q − c_k|). S-shape (1 block, k visited aisles x₁…x_k): d = |x₁ − x_d| + (x_k − x₁) + |x_k − x_d| + k·L (even k) or (k − 1)·L + 2·max y(x_k) (odd k). Largest-gap (Hall 1993, k ≥ 2): d = horizontal span + 2·L + Σ_{i=2}^{k−1} 2·(L − max_gap(x_i)). Optimised route: nearest neighbour from the depot + 2-opt edge swaps with Δ < 0. Trip time: T = tripSetupS + d / walkSpeed + Σ_lines (pickBaseS + unit_pick) + (multi-order ? sortPerLine × lines : 0).' },
  split: { sk: 'Učenie (história pred obdobím): {a} – {b} · Test (simulované obdobie): {c} – {d}. AI aj predpoveď vidia len dni pred dňom rozhodnutia (overené automatickým testom).', en: 'Training (history before the period): {a} – {b} · Test (simulated period): {c} – {d}. The AI and the forecast see only days before the decision day (checked by an automated test).' },
};
const GROUP_SK_TO_KEY = { 'Služba zákazníkom': 'service', 'Vychystávanie': 'picking', 'Dohľad': 'picking', 'Zásoby': 'stock', 'Expedícia': 'shipping', 'Rozvoz (B2)': 'shipping' };
export const U = (k, vars = {}) => L(UI[k]).replace(/\{(\w+)\}/g, (_, v) => (vars[v] ?? ''));
const inputLabel = (k) => L(FIELD[k]?.label) || L(PSEUDO[k]) || (lang() === 'en' ? SCHEMA_EN[k]?.[0] : null) || SCHEMA_ITEM[k]?.label || k;

export function drawerHtml(R, k, mode) {
  const reg = REG[k.key];
  const lab = t(`kpi.${k.key}`);
  const unit = (lang() === 'en' ? reg?.unitEn : reg?.unit) || '';
  const d = reg?.control ? 1 : 2;
  const A = k.absA?.mean, B = k.absB?.mean;
  const rows = (reg?.inputs || []).map(key => {
    const a = R.assumptions?.find(x => x.key === key);
    const o = a?.origin || (PSEUDO[key] ? (R.pseudoOrigin?.[key] || 'data') : 'default');
    const au = a ? L(a.unitObj || a.unit) : '', asrc = a ? L(a.sourceObj || a.source) : '';
    return `<tr><td>${esc(inputLabel(key))}</td><td>${a ? esc(`${fmtVal(a.value)} ${au}`) : '—'}</td><td><span class="orig o-${o}">${esc(L(O_LABEL[o]))}</span></td><td class="small">${a ? esc(L(ST_LABEL[a.sourceType])) + (asrc ? ': ' + esc(asrc) : '') + (PARAM_REFS[key] ? ' ' + paramCite(key) : '') : esc(L(ST_LABEL[o === 'data' || o === 'user' ? 'yours' : 'author']))}</td></tr>`;
  }).join('');
  const fl = sanityFlag(k);
  const splitKeys = ['pickHours', 'overtime', 'sortHours', 'travel', 'travelPerLine', 'leadDays', 'backlog'];
  const spA = R.aiSum?.[k.a]?.pickSplit, spB = R.aiSum?.[k.b]?.pickSplit;
  const splitBlock = splitKeys.includes(k.key) && spA && spB ? `<h3>${esc(U('pickSplit'))}</h3>
    <table class="kt"><thead><tr><th></th><th>${esc(t(`modes.${k.a}`))}</th><th>${esc(t(`modes.${k.b}`))}</th><th>${esc(U('delta'))}</th></tr></thead><tbody>
      ${[['psTravel', 'travel'], ['psSearch', 'search'], ['psPick', 'pick'], ['psSetup', 'setup'], ['psSort', 'sort']].map(([lab, key]) => `<tr><td>${esc(U(lab))}</td><td>${fmt(spA[key], 1)} h</td><td>${fmt(spB[key], 1)} h</td><td>${fmt((spB[key] || 0) - (spA[key] || 0), 1)} h</td></tr>`).join('')}
    </tbody></table><p class="muted small">${sectionCite('pickSplit')}</p>` : '';
  return `<h2>${esc(lab)}</h2>
    <p class="muted small">${esc(t(`modes.${k.a}`))} → ${esc(t(`modes.${mode || k.b}`))}</p>
    ${fl ? `<p class="msg warn"><b>${esc(U('unusual'))}:</b> ${esc(L(SANITY[fl.code]).replace('{a}', `${fmt(fl.a, d)} ${unit}`).replace('{b}', `${fmt(fl.b, d)} ${unit}`))}</p>` : ''}
    <h3>${esc(U('abs'))}</h3>
    <table class="kt"><tbody>
      <tr><td>${esc(t(`modes.${k.a}`))}</td><td><b>${fmt(A, d)} ${esc(unit)}</b></td></tr>
      <tr><td>${esc(t(`modes.${k.b}`))}</td><td><b>${fmt(B, d)} ${esc(unit)}</b></td></tr>
      <tr><td>${esc(U('delta'))}</td><td>${fmt(B - A, d)} ${esc(unit)}</td></tr>
      <tr><td>${esc(U('change'))}</td><td>${fmtPct(k.rel?.mean)}</td></tr>
      <tr><td>${esc(U('ci'))}</td><td>${k.rel?.lo != null ? `${fmtPct(k.rel.lo)} … ${fmtPct(k.rel.hi)}` : '—'}</td></tr>
    </tbody></table>
    <p class="muted small">${esc(U('ciNote', { n: R.seeds.length }))} ${sectionCite('stats')}</p>
    ${splitBlock}
    <h3>${esc(U('formula'))}</h3><p><code>${esc(L(reg?.formula))}</code></p><p class="small">${citeHtml(kpiRefIds(k.key), { author: kpiAuthor(k.key) })}</p>
    <h3>${esc(U('ins'))}</h3>
    ${rows ? `<div class="scrollx"><table class="kt"><thead><tr><th>${esc(U('insAll'))}</th><th>${esc(U('val'))}</th><th>${esc(U('orig'))}</th><th>${esc(U('src'))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">—</p>`}
    <h3>${esc(U('mech'))}</h3><ul>${(reg?.mech || []).map(m => `<li>${esc(L(MECH[m]))} ${citeHtml(MECH_REFS[m]?.ids, { author: !!MECH_REFS[m]?.author })}</li>`).join('')}</ul>
    ${reg?.limitations?.length ? `<h3>${esc(U('lim'))}</h3><ul>${reg.limitations.map(x => `<li>${esc(L(x))}</li>`).join('')}</ul>` : ''}
    <p><button type="button" class="linkbtn" data-meth="${esc(k.key)}">${esc(U('toMeth'))} →</button></p>`;
}
// B1: bez koncových núl cez maximumFractionDigits (staré orezávanie regulárnym výrazom zmenilo „1,500“ na „1,5“)
export const fmtVal = (v) => (typeof v === 'number' ? (isFinite(v) ? Number(v).toLocaleString(loc(), { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 }) : '—') : Array.isArray(v) ? v.join(', ') : String(v));

export function assumptionsHtml(R) {
  const list = R.assumptions || [];
  return `<p class="muted small">${esc(U('aLead'))}</p>
    <div class="scrollx"><table class="kt asm"><thead><tr><th>${esc(U('insAll'))}</th><th>${esc(U('val'))}</th><th>${esc(U('orig'))}</th><th>${esc(U('src'))}</th><th>${esc(U('allowed'))}</th><th>${esc(U('plaus'))}</th></tr></thead>
    <tbody>${list.map(a => { const au = L(a.unitObj || a.unit), asrc = L(a.sourceObj || a.source); return `<tr><td>${esc(L(a.label))}</td><td>${esc(`${fmtVal(a.value)} ${au}`)}</td><td><span class="orig o-${a.origin}">${esc(L(O_LABEL[a.origin]))}</span></td><td class="small"><b>${esc(L(ST_LABEL[a.sourceType]))}</b>${asrc ? `<br>${esc(asrc)}` : ''}${PARAM_REFS[a.key] ? `<br>${paramCite(a.key)}` : ''}</td><td class="small">${a.allowed ? esc(`${fmtVal(a.allowed[0])} – ${fmtVal(a.allowed[1])}`) : '—'}</td><td class="small">${a.plausibleCite ? (a.plausibleKind ? `<b>${esc(U('pk_' + a.plausibleKind))}</b><br>` : '') + esc(L(a.plausibleCite)) + (a.plausibleRefs ? `<br>${citeHtml(a.plausibleRefs)}` : '') : esc(U('none'))}</td></tr>`; }).join('')}</tbody></table></div>
    <p><button type="button" class="btn ghost" data-dlasm>${esc(U('dl'))}</button></p>`;
}

// bod 11 revízie: validácia jadra (scripts/validate.js; čísla z behu 2026-11-25, spúšťa sa aj v npm test)
const VALID = {
  h: { sk: 'Validácia jadra simulátora', en: 'Validation of the simulator core' },
  lead: { sk: 'Kontroly, ktoré sa dajú overiť nezávisle od simulácie celého skladu (node scripts/validate.js; bežia aj v automatických testoch). Na štandardnom bloku 11 uličiek × 20 polí na stranu:', en: 'Checks that can be verified independently of a full warehouse simulation (node scripts/validate.js; they also run in the automated tests). On a standard block of 11 aisles × 20 bays per side:' },
  items: [
    { sk: 'V1 presná geometria: pri jednej položke dávajú S-trasa, najväčšia medzera aj najbližší sused + 2-opt presne 2 × (vzdialenosť k uličke + hĺbka), 30,40 m; S-trasa cez všetky uličky sa zhoduje so vzorcom (356,8 m).', en: 'V1 exact geometry: for one item, S-shape, largest gap and nearest neighbour + 2-opt all give exactly 2 × (distance to the aisle + depth), 30.40 m; the S-shape route through all aisles matches the formula (356.8 m).' },
    { sk: 'V2 dolná hranica: v 300 náhodných zoznamoch s 2–7 položkami nie je žiadna trasa kratšia ako optimum (hľadané hrubou silou); najbližší sused + 2-opt je najviac 11,6 % nad optimom.', en: 'V2 lower bound: in 300 random lists of 2–7 items no route is shorter than the optimum (found by brute force); nearest neighbour + 2-opt is at most 11.6 % above the optimum.' },
    { sk: 'V3 vzor z literatúry (kvalitatívne): pri 3 položkách je trasa najväčšej medzery v priemere o 8,2 % kratšia ako S-trasa, pri 60 položkách o 8,6 % dlhšia, teda najväčšia medzera je lepšia pri malej hustote vychystávania a S-trasa pri veľkej.', en: 'V3 pattern from the literature (qualitative): with 3 items the largest-gap route is on average 8.2 % shorter than S-shape, with 60 items 8.6 % longer, i.e. largest gap is better at low pick density and S-shape at high density.' },
    { sk: 'Chýba: číselné porovnanie s publikovanou tabuľkou a overenie na údajoch reálneho skladu (doplní autor).', en: 'Missing: a numeric comparison with a published table and a check on real warehouse data (to be added by the author).' },
  ],
};
export function methodologyHtml(focus) {
  const groups = [...new Set(REGISTRY.map(r => r.group))];
  return `<h2>${esc(U('meth'))}</h2><p class="muted">${esc(U('methLead'))}</p>
    <h3>${esc(U('modes'))}</h3><ul>${['baseline', 'best', 'hitl', 'auto', 'shadow'].map(m => `<li><b>${esc(t(`modes.${m}`))}:</b> ${esc(t(`modeInfo.${m}`))}</li>`).join('')}</ul>
    <h3>${esc(U('stats'))}</h3><p>${esc(U('statsTxt'))} ${sectionCite('stats')}</p>
    <h3>${esc(U('mechH'))}</h3><ul>${Object.entries(MECH).map(([k, m]) => `<li>${esc(L(m))} ${citeHtml(MECH_REFS[k]?.ids, { author: !!MECH_REFS[k]?.author })}</li>`).join('')}</ul>
    ${methFixHtml()}
    <h3>${esc(L(VALID.h))}</h3><p class="small">${esc(L(VALID.lead))}</p><ul>${VALID.items.map(x => `<li>${esc(L(x))}</li>`).join('')}</ul><p class="small">${sectionCite('validation')}</p>
    <h3>${esc(U('routingDocH'))}</h3><p><code>${esc(U('routingDoc'))}</code></p><p class="small">${sectionCite('routingDoc')}</p>
    <h3>${esc(U('metrics'))}</h3>
    ${groups.map(g => `<h4>${esc(t(`groupsKpi.${GROUP_SK_TO_KEY[g] || 'people'}`) || g)}</h4>${REGISTRY.filter(r => r.group === g).map(r => `<details class="reg" id="m-${r.id}" ${focus === r.id ? 'open' : ''}><summary><span class="regname">${esc(t(`kpi.${r.id}`))}</span><span class="muted small">${esc(lang() === 'en' ? r.unitEn : r.unit)}</span></summary>
      <dl><dt>${esc(U('formula'))}</dt><dd><code>${esc(L(r.formula))}</code></dd>
      <dt>${esc(U('insAll'))}</dt><dd>${r.inputs.map(k => esc(inputLabel(k))).join(', ') || '—'}</dd>
      <dt>${esc(U('mech'))}</dt><dd>${r.mech.map(m => esc(L(MECH[m]))).join(' ') || '—'}</dd>
      <dt>${esc(U('lim'))}</dt><dd>${r.limitations.map(x => esc(L(x))).join(' ') || '—'}</dd>
      <dt>${esc(U('src'))}</dt><dd>${citeHtml(kpiRefIds(r.id), { author: kpiAuthor(r.id) })}</dd>
      <dt>${esc(U('orig'))}</dt><dd>${esc(L(r.provenance))}</dd></dl></details>`).join('')}`).join('')}
    <h3 id="m-refs">${esc(U('refsH'))}</h3><p class="muted small">${esc(U('refsLead'))}</p>${bibliographyHtml()}`;
}

// ------------------------------------------------------------------ čo AI urobila (spec 1.5)
export function aiSummary(runs, modes) {
  const avg = (a) => { const v = a.filter(x => x != null && isFinite(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const out = {};
  for (const m of modes) {
    const rs = runs.filter(r => r.mode === m && r.summary);
    if (!rs.length) continue;
    out[m] = {
      linesPerTrip: avg(rs.map(r => r.summary.trips ? r.summary.linesShipped / r.summary.trips : null)),
      ordersPerTrip: avg(rs.map(r => r.summary.trips ? r.summary.orders / r.summary.trips : null)),
      moves: avg(rs.map(r => r.summary.moves)),
      ropChanges: avg(rs.map(r => r.summary.ropChanges)),
      ropRelMean: avg(rs.map(r => r.summary.ropRelMean)),
      ropSignedMean: avg(rs.map(r => r.summary.ropSignedMean)), ropValChange: avg(rs.map(r => r.summary.ropValChange)),
      util: avg(rs.map(r => r.totals.util)),
      wapeAi: avg(rs.map(r => r.wape?.ai)), wapeNaive: avg(rs.map(r => r.wape?.naive)),
      proposed: avg(rs.map(r => r.summary.review?.proposed)), approved: avg(rs.map(r => r.summary.review?.approved)),
      rejected: avg(rs.map(r => r.summary.review?.rejected)), expired: avg(rs.map(r => r.summary.review?.expired)),
      other: avg(rs.map(r => r.summary.review ? (r.summary.review.superseded || 0) + (r.summary.review.autoApproved || 0) + (r.summary.review.pending || 0) : null)),
      errApprovedBad: avg(rs.map(r => r.summary.review?.errApprovedBad)), errRejectedGood: avg(rs.map(r => r.summary.review?.errRejectedGood)),
      discretionaryRejected: avg(rs.map(r => r.summary.review?.discretionaryRejected)), absentDays: avg(rs.map(r => r.summary.review?.absentDays)),
      saveBatchPct: avg(rs.map(r => r.summary.cfSingleS > 0 ? ((r.summary.cfBatchS - r.summary.cfSingleS) / r.summary.cfSingleS) * 100 : null)),
      saveRoutePct: avg(rs.map(r => r.summary.cfSingleS > 0 ? ((r.summary.cfOptBaseSlot - r.summary.cfBatchS) / r.summary.cfSingleS) * 100 : null)),
      saveSlotPct: avg(rs.map(r => r.summary.cfSingleS > 0 ? ((r.summary.cfActual - r.summary.cfOptBaseSlot) / r.summary.cfSingleS) * 100 : null)),
      saveTotalPct: avg(rs.map(r => r.summary.cfSingleS > 0 ? ((r.summary.cfActual - r.summary.cfSingleS) / r.summary.cfSingleS) * 100 : null)),
      savePalletPct: avg(rs.map(r => r.summary.palBaseP > 0 ? ((r.summary.palChosenP - r.summary.palBaseP) / r.summary.palBaseP) * 100 : null)),
      saveDamagePct: avg(rs.map(r => r.summary.palBaseV > 0 ? ((r.summary.palChosenV - r.summary.palBaseV) / r.summary.palBaseV) * 100 : null)),
      pickSplit: {
        travel: avg(rs.map(r => r.summary.timeTravelH)),
        search: avg(rs.map(r => r.summary.timeSearchH)),
        pick: avg(rs.map(r => r.summary.timePickH)),
        setup: avg(rs.map(r => r.summary.timeSetupH)),
        sort: avg(rs.map(r => r.summary.timeSortH)),
      },
    };
  }
  return out;
}
const AIS = {
  title: { sk: 'Čo AI naozaj urobila', en: 'What the AI actually did' },
  lead: { sk: 'Priemer cez opakovania. Rozmiestnenie: presunuté SKU; dávkovanie: riadky a objednávky na jednu jazdu; predpoveď: chyba WAPE oproti statickému priemeru na tých istých dňoch (nižšia = lepšia); doobjednávanie: zmenené body objednávky a priemerná zmena oproti pevnému bodu; paletizácia: objemové využitie palety.', en: 'Average over replications. Slotting: SKUs moved; batching: lines and orders per trip; forecast: WAPE error against a static average on the same days (lower = better); replenishment: reorder points changed and the mean change against the fixed point; palletising: pallet volume use.' },
  rows: {
    moves: { sk: 'Presunuté SKU (rozmiestnenie)', en: 'SKUs moved (slotting)' },
    linesPerTrip: { sk: 'Riadkov na jazdu', en: 'Lines per trip' },
    ordersPerTrip: { sk: 'Objednávok na jazdu (prijaté / jazdy)', en: 'Orders per trip (received / trips)' },
    wape: { sk: 'Chyba predpovede WAPE: AI / statický priemer', en: 'Forecast error WAPE: AI / static average' },
    ropChanges: { sk: 'Zmenené body objednávky', en: 'Reorder points changed' },
    ropRelMean: { sk: 'Priemerná absolútna zmena bodu oproti pevnému', en: 'Mean absolute change of the point vs fixed' },
    ropSigned: { sk: 'Zmena bodu oproti pravidlu: so znamienkom / hodnotovo', en: 'Point change vs the rule: signed / by value' },
    util: { sk: 'Objemové využitie palety', en: 'Pallet volume use' },
    review: { sk: 'Návrhy: navrhnuté / schválené / zamietnuté / prepadnuté / nahradené, automatické alebo čakajúce', en: 'Proposals: proposed / approved / rejected / expired / replaced, automatic or waiting' },
    reviewPct: { sk: 'Podiel návrhov: posúdené včas / schválené / zamietnuté / prepadnuté / nahradené, automatické alebo čakajúce', en: 'Proposal share: reviewed in time / approved / rejected / expired / replaced, automatic or waiting' },
    reviewHuman: { sk: 'Ľudský faktor: zamietnuté úsudkom / omylom schválené zlé / omylom zamietnuté dobré / dni neprítomnosti', en: 'Human factor: rejected by judgement / bad approved in error / good rejected in error / absent days' },
    saveBatchPct: { sk: 'Rozklad chôdze (oproti 1 obj. + S-trasa): príspevok dávkovania', en: 'Walking breakdown (vs 1 order + S-shape): batching contribution' },
    saveRoutePct: { sk: 'Rozklad chôdze: príspevok trasovania', en: 'Walking breakdown: routing contribution' },
    saveSlotPct: { sk: 'Rozklad chôdze: príspevok rozmiestnenia (slottingu)', en: 'Walking breakdown: slotting contribution' },
    saveTotalPct: { sk: 'Rozklad chôdze: spolu (dávkovanie + trasa + rozmiestnenie)', en: 'Walking breakdown: total (batching + routing + slotting)' },
    savePalletPct: { sk: 'Príspevok modulu paletizácie: zmena počtu paliet oproti pravidlu', en: 'Palletising module contribution: pallet change vs rule' },
    saveDamagePct: { sk: 'Príspevok modulu paletizácie: zmena porušení nosnosti oproti pravidlu', en: 'Palletising module contribution: load-violation change vs rule' },
  },
  method: { sk: 'Metóda predpovede (klasická, nie strojové učenie): kĺzavé priemery 28/84 dní z celej histórie pred dňom rozhodnutia, ročný sezónny pomer len pri aspoň 2 rokoch histórie; bod objednávky = predpoveď počas dodacej lehoty + z × σ pre zvolenú úroveň služby. Trasa AI: najbližší sused + 2-opt. Paletizácia AI: heuristika so zohľadnením nosnosti, krehkosti a stohovateľnosti.', en: 'Forecast method (classical, not machine learning): 28/84-day moving averages over all history before the decision day, a yearly seasonal ratio only with at least 2 years of history; reorder point = forecast over the lead time + z × σ for the chosen service level. AI route: nearest neighbour + 2-opt. AI palletising: a heuristic respecting load, fragility and stackability.' },
  csv: { sk: 'Stiahnuť log rozhodnutí (CSV, len lokálne)', en: 'Download the decision log (CSV, local only)' },
};
export function aiSummaryHtml(R, modes) {
  const S = R.aiSum || {};
  const ms = modes.filter(m => S[m]);
  const cell = (m, k) => {
    const v = S[m];
    if (k === 'wape') return v.wapeAi != null ? `${fmt(v.wapeAi, 3)} / ${fmt(v.wapeNaive, 3)}` : '—';
    if (k === 'review') return v.proposed != null ? `${fmt(v.proposed)} / ${fmt(v.approved)} / ${fmt(v.rejected)} / ${fmt(v.expired)} / ${fmt(v.other)}` : '—';
    if (k === 'reviewPct') return v.proposed ? `${fmt((100 * ((v.approved || 0) + (v.rejected || 0))) / v.proposed, 1)} % / ${fmt((100 * (v.approved || 0)) / v.proposed, 1)} % / ${fmt((100 * (v.rejected || 0)) / v.proposed, 1)} % / ${fmt((100 * (v.expired || 0)) / v.proposed, 1)} % / ${fmt((100 * (v.other || 0)) / v.proposed, 1)} %` : '—';
    if (k === 'reviewHuman') return v.proposed != null ? `${fmt(v.discretionaryRejected)} / ${fmt(v.errApprovedBad)} / ${fmt(v.errRejectedGood)} / ${fmt(v.absentDays)}` : '—';
    if (k.startsWith('save')) return v[k] != null ? fmtPct(v[k], 1) : '—';
    if (k === 'ropRelMean') return v.ropRelMean != null ? `${fmt(v.ropRelMean * 100, 0)} %` : '—';
    if (k === 'ropSigned') return v.ropSignedMean != null ? `${fmtPct(v.ropSignedMean * 100, 0)} / ${fmtPct((v.ropValChange ?? NaN) * 100, 0)}` : '—';
    if (k === 'util') return v.util != null ? `${fmt(v.util, 1)} %` : '—';
    return fmt(v[k], k.endsWith('Trip') ? 1 : 0);
  };
  return `<p class="muted small">${esc(L(AIS.lead))}</p>
    <div class="scrollx"><table class="kt"><thead><tr><th></th>${ms.map(m => `<th>${esc(t(`modesShort.${m}`))}</th>`).join('')}</tr></thead>
    <tbody>${Object.keys(AIS.rows).map(k => `<tr><td>${esc(L(AIS.rows[k]))}</td>${ms.map(m => `<td class="nowrap">${cell(m, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="muted small">${esc(fx('ropExplain'))}</p>
    <p class="muted small">${esc(L(AIS.method))} ${sectionCite('aiMethod')}</p>
    <p><label class="inline">${esc(t('reg_mode'))} <select data-logmode>${ms.map(m => `<option value="${m}">${esc(t(`modes.${m}`))}</option>`).join('')}</select></label> <button type="button" class="btn ghost" data-dllog>${esc(L(AIS.csv))}</button></p>`;
}
export const aiSumTitle = () => L(AIS.title);

// ------------------------------------------------------------------ citlivosť (tornádo, spec 3.2)
export const TORNADO_PARAMS = [
  { key: 'walkSpeed', where: 'sc' }, { key: 'pickBaseS', where: 'sc' }, { key: 'pickPerUnitS', where: 'sc' }, { key: 'tripSetupS', where: 'sc' },
  { key: 'sortPerLine', where: 'sc' }, { key: 'relocationS', where: 'sc' }, { key: 'cartLines', where: 'sc', int: true },
  { key: 'baselineSafetyDays', where: 'sc' }, { key: 'orderCoverDays', where: 'sc' }, { key: 'pickers', where: 'base', int: true }, { key: 'reviewMin', where: 'base' },
  // A12 (revízia 2026-11): všetky predpoklady autora (dohľad, hranice, chyby AI, zrušenie, balíky) a peňažné vstupy
  { key: 'backorderCancelDays', where: 'sc', int: true }, { key: 'ropS', where: 'sc' }, { key: 'slotS', where: 'sc' }, { key: 'waveS', where: 'sc' },
  { key: 'supTimeCvPct', where: 'sc' }, { key: 'supRejectPct', where: 'sc' }, { key: 'supErrorPct', where: 'sc' }, { key: 'supAbsencePct', where: 'sc' }, { key: 'supFatiguePct', where: 'sc' },
  { key: 'ropMaxRatio', where: 'sc' }, { key: 'minRopChangePct', where: 'sc' }, { key: 'slotMovesPct', where: 'sc' }, { key: 'expireWorkdays', where: 'sc', int: true },
  { key: 'shockPerSkuYear', where: 'sc' }, { key: 'shockMult', where: 'sc' }, { key: 'coldStartErrPct', where: 'sc' }, { key: 'badDataPct', where: 'sc' }, { key: 'driftPctPerMonth', where: 'sc' }, { key: 'outagePct', where: 'sc' },
  { key: 'supCatchPct', where: 'sc' }, { key: 'supCatchLargePct', where: 'sc' }, { key: 'moveErrPct', where: 'sc' }, { key: 'parcelMaxM3', where: 'sc' },
  { key: 'wage', where: 'money' }, { key: 'supWage', where: 'money' }, { key: 'holdingPct', where: 'money' }, { key: 'marginPct', where: 'money' }, { key: 'delayPctDay', where: 'money' },
];
// 'cost' = celkové náklady skladu (súčet nákladových riadkov), len ak firma zadala sadzby
export const TORNADO_METRICS = ['travel', 'pickHours', 'leadDays', 'fillRate', 'stockValue', 'pallets', 'cost'];
export const TORNADO_PCT = 20;
const TOR = {
  title: { sk: 'Citlivosť: na čom výsledok závisí', en: 'Sensitivity: what the result depends on' },
  lead: { sk: 'Každý predpoklad sa zmení o −20 % a +20 % (ostatné ostanú), opakovanie 1, porovnanie {a} → {b}. Dĺžka pruhu = o koľko percentuálnych bodov sa posunie výsledná zmena. Tri najväčšie vplyvy sú zvýraznené.', en: 'Each assumption is changed by −20 % and +20 % (the others stay), replication 1, comparison {a} → {b}. Bar length = how many percentage points the resulting change moves. The three largest drivers are highlighted.' },
  run: { sk: 'Spustiť analýzu citlivosti ({n} behov)', en: 'Run the sensitivity analysis ({n} runs)' },
  running: { sk: 'Počítam citlivosť… {i} / {n}', en: 'Computing sensitivity… {i} / {n}' },
  base: { sk: 'Výsledok pri vašich hodnotách', en: 'Result with your values' },
  metric: { sk: 'Ukazovateľ', en: 'Indicator' },
  low: { sk: '−20 %', en: '−20 %' }, high: { sk: '+20 %', en: '+20 %' },
};
export const torT = (k, v = {}) => L(TOR[k]).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
export function tornadoHtml(T, metric) {
  if (!T) return '';
  const rows = T.rows.filter(r => r.metric === metric && r.lo != null && r.hi != null).map(r => ({ ...r, span: Math.abs(r.hi - r.lo) })).sort((a, b) => b.span - a.span);
  const base = T.base[metric];
  if (!rows.length || base == null) return `<p class="muted">—</p>`;
  const vals = rows.flatMap(r => [r.lo, r.hi]).concat([base]);
  const mn = Math.min(...vals), mx = Math.max(...vals), w = 600, lw = 270, pad = 8;
  const short = (k) => { const s = inputLabel(k); return s.length > 38 ? s.slice(0, 37) + "…" : s; };
  const X = (v) => lw + pad + ((v - mn) / Math.max(1e-9, mx - mn)) * (w - lw - 2 * pad);
  const h = 26 * rows.length + 30;
  const bars = rows.map((r, i) => {
    const y = 10 + i * 26, x1 = X(Math.min(r.lo, r.hi)), x2 = X(Math.max(r.lo, r.hi));
    return `<text x="${lw - 4}" y="${y + 13}" text-anchor="end" class="tl ${i < 3 ? 'top' : ''}">${esc(short(r.param))}<title>${esc(inputLabel(r.param))}</title></text>
      <rect x="${x1}" y="${y + 2}" width="${Math.max(2, x2 - x1)}" height="16" rx="3" class="tb ${i < 3 ? 'top' : ''}"><title>${esc(`${L(TOR.low)}: ${fmtPct(r.lo)} · ${L(TOR.high)}: ${fmtPct(r.hi)}`)}</title></rect>
      <text x="${x2 + 4}" y="${y + 13}" class="tv">${esc(fmtPct(r.lo))} … ${esc(fmtPct(r.hi))}</text>`;
  }).join('');
  return `<svg class="tornado" viewBox="0 0 ${w + 120} ${h}" role="img" aria-label="${esc(L(TOR.title))}">
    <line x1="${X(base)}" y1="4" x2="${X(base)}" y2="${h - 18}" class="tbase"/>${bars}
    <text x="${X(base)}" y="${h - 4}" text-anchor="middle" class="tv">${esc(L(TOR.base))}: ${esc(fmtPct(base))}</text></svg>
    <div class="scrollx"><table class="kt"><thead><tr><th></th><th>${esc(L(TOR.low))}</th><th>${esc(L(TOR.high))}</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${i < 3 ? 'top' : ''}"><td>${esc(inputLabel(r.param))}</td><td>${fmtPct(r.lo)}</td><td>${fmtPct(r.hi)}</td></tr>`).join('')}</tbody></table></div>`;
}

// ------------------------------------------------------------------ citlivosť na čas vedúceho (spec 5): 50 % / 100 % / 150 %
const SUP_SENS = {
  title: { sk: 'Citlivosť na čas vedúceho (50 % / 100 % / 150 %)', en: 'Sensitivity to supervisor time (50 % / 100 % / 150 %)' },
  lead: { sk: 'Koľko návrhov prejde cez vedúceho a ako sa zmenia výsledky režimu AI + WMS oproti {ref}, keď má vedúci polovicu, celý alebo 1,5-násobok zadaného času ({min} min/deň), opakovanie 1.', en: 'How many proposals pass the supervisor and how the AI + WMS results against {ref} change when the supervisor has half, the full or 1.5× the entered time ({min} min/day), replication 1.' },
  run: { sk: 'Prepočítať pre 50 % / 100 % / 150 % času vedúceho', en: 'Compute for 50 % / 100 % / 150 % of supervisor time' },
  running: { sk: 'Počítam… {i} / {n}', en: 'Computing… {i} / {n}' },
  col: { sk: 'Ukazovateľ / podiel návrhov', en: 'Indicator / proposal share' },
  rev: { sk: 'Posúdené včas', en: 'Reviewed in time' },
  app: { sk: 'Schválené', en: 'Approved' },
  rej: { sk: 'Zamietnuté', en: 'Rejected' },
  exp: { sk: 'Prepadnuté (nestihnuté)', en: 'Expired (unreviewed)' },
};
export const supSensT = (k, v = {}) => L(SUP_SENS[k]).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
export function supSensHtml(R) {
  const SS = R.supSens;
  if (!SS) return '';
  const cols = SS.cols; // [{pct, min, rev, rel:{kpi: val}}]
  const head = cols.map(c => `<th>${c.pct} % (${fmt(c.min, 0)} min)</th>`).join('');
  const rRow = (lab, fn) => `<tr><td>${esc(L(SUP_SENS[lab]))}</td>${cols.map(c => `<td class="nowrap">${fn(c.rev)}</td>`).join('')}</tr>`;
  const pct = (n, p) => (p ? `${fmt((100 * n) / p, 1)} % (${fmt(n, 0)})` : '—');
  const kRows = TORNADO_METRICS.filter(k => cols.some(c => c.rel[k] != null)).map(k => `<tr><td>${esc(t(`kpi.${k}`))}</td>${cols.map(c => `<td class="nowrap">${fmtPct(c.rel[k])}</td>`).join('')}</tr>`).join('');
  return `<div class="scrollx"><table class="kt"><thead><tr><th>${esc(L(SUP_SENS.col))}</th>${head}</tr></thead><tbody>
    ${rRow('rev', r => pct((r?.approved || 0) + (r?.rejected || 0), r?.proposed))}
    ${rRow('app', r => pct(r?.approved || 0, r?.proposed))}
    ${rRow('rej', r => pct(r?.rejected || 0, r?.proposed))}
    ${rRow('exp', r => pct(r?.expired || 0, r?.proposed))}
    ${kRows}</tbody></table></div>`;
}

// ------------------------------------------------------------------ O štúdii (spec 10)
const STUDY = {
  btn: { sk: 'O štúdii', en: 'About the study' },
  title: { sk: 'O výskumnej štúdii', en: 'About the research study' },
  lead: { sk: 'Tento simulátor je výskumný nástroj bakalárskej práce. Jeho cieľom je nezávisle zmerať na reálnych prevádzkových údajoch, kedy rozhodovanie s podporou AI v sklade pomáha, kedy stačí klasická optimalizácia bez AI a aké vedľajšie náklady vznikajú.', en: 'This simulator is a bachelor\'s thesis research tool. Its goal is to measure independently on real operational data when AI decision support in a warehouse helps, when classic non-AI optimisation is enough, and what side costs arise.' },
  rows: [
    [{ sk: 'Autor / kontakt', en: 'Author / contact' }, { sk: 'Dominik Tokár · xtokard@stuba.sk', en: 'Dominik Tokár · xtokard@stuba.sk' }],
    [{ sk: 'Inštitúcia', en: 'Institution' }, { sk: 'Slovenská technická univerzita v Bratislave (STU)', en: 'Slovak University of Technology in Bratislava (STU)' }],
    [{ sk: 'Účel štúdie', en: 'Purpose of the study' }, { sk: 'Empiricky porovnať dnešnú prax skladu, dobrú prax bez AI, AI s ľudským dohľadom, tieňovú AI a autonómnu AI na rovnakých objednávkach vrátane citlivosti na predpoklady.', en: 'Empirically compare a warehouse\'s current practice, good non-AI practice, AI with human oversight, shadow AI and autonomous AI on identical orders, including sensitivity to assumptions.' }],
    [{ sk: 'Neutralita a nulové výsledky', en: 'Neutrality and null results' }, { sk: 'Štúdia nie je prepojená so žiadnym dodávateľom WMS ani AI. Výsledok, že AI v danom sklade nepomáha alebo zhoršuje zásoby či náklady, je pre výskum rovnako cenný ako pozitívny výsledok.', en: 'The study is not affiliated with any WMS or AI vendor. A finding that AI does not help or worsens stock or costs in a given warehouse is just as valuable for the research as a positive result.' }],
    [{ sk: 'Ako sa používajú údaje', en: 'How data is used' }, { sk: 'Vaše súbory (objednávky, položky, zásoby) sa spracúvajú výhradne v pamäti vášho prehliadača a nikdy sa nikam neposielajú. Ak sa na konci rozhodnete poslať súbor s výsledkami (.json), obsahuje len percentuálne zmeny medzi režimami, pásma pokrytia a informáciu, ktoré polia boli vyplnené (bez hodnôt, kódov položiek, zákazníkov, dátumov a absolútnych čísel). Súbor použije autor v súhrnnej anonymnej analýze v bakalárskej práci.', en: 'Your files (orders, items, stock) are processed strictly in your browser\'s memory and are never transmitted anywhere. If you choose to send the results file (.json) at the end, it contains only percentage changes between modes, coverage bands and which fields were filled in (no values, item codes, customers, dates or absolute numbers). The file is used in aggregate anonymous analysis in the bachelor\'s thesis.' }],
    [{ sk: 'Etika a dobrovoľnosť', en: 'Ethics and voluntary participation' }, { sk: 'Účasť je dobrovoľná. Pred stiahnutím súboru vidíte celý jeho obsah a môžete odškrtnúť ľubovoľnú časť. V simulácii sa nesledujú jednotliví pracovníci (len denné súčty za zmenu).', en: 'Participation is voluntary. Before downloading the file you see its entire content and can untick any part. The simulation does not track individual workers (only daily shift totals).' }],
    [{ sk: 'Otvorená metodika a overiteľnosť', en: 'Open methodology and verifiability' }, { sk: 'Všetky vzorce a obmedzenia sú v časti „Metodika“ a v registri predpokladov. Kód beží bez minifikácie priamo v prehliadači (Zobraziť zdrojový kód / DevTools → Sources; výnimkou je knižnica ExcelJS na čítanie Excelu, ktorá je minifikovaná) a pätička uvádza kontrolný odtlačok SHA-256 zostavenia.', en: 'All formulas and limitations are listed under "Methodology" and in the assumptions register. The code runs unminified directly in the browser (View Source / DevTools → Sources; the exception is the ExcelJS library for reading Excel files, which is minified) and the footer shows the SHA-256 build fingerprint.' }],
  ],
};
export const studyBtnLabel = () => L(STUDY.btn);
export function studyHtml() {
  return `<h2>${esc(L(STUDY.title))}</h2><p class="muted">${esc(L(STUDY.lead))}</p>
    <table class="kt"><tbody>${STUDY.rows.map(([k, v]) => `<tr><td><b>${esc(L(k))}</b></td><td>${esc(L(v))}</td></tr>`).join('')}</tbody></table>`;
}

// ------------------------------------------------------------------ Overiť súkromie (spec 7.1)
const PRIV = {
  btn: { sk: 'Overiť súkromie', en: 'Verify privacy' },
  title: { sk: 'Overiť súkromie a technické záruky', en: 'Verify privacy and technical safeguards' },
  lead: { sk: 'Tvrdenie „vaše údaje neopustia prehliadač“ si nemusíte brať na vieru. Každý krok nižšie si môžete overiť priamo v nástrojoch prehliadača.', en: 'You do not have to take "your data never leaves the browser" on trust. You can verify every safeguard below directly in your browser\'s developer tools.' },
  cspH: { sk: '1. Aktívna politika Content-Security-Policy (CSP)', en: '1. Active Content-Security-Policy (CSP)' },
  cspExplain: { sk: 'Pravidlo connect-src \'none\' blokuje sieťové požiadavky zo skriptu (HTTP požiadavky, sokety, odosielanie na pozadí); frame-src a child-src \'none\' zakazujú vložené rámy, ktoré by mohli mať voľnejšie pravidlá; form-action \'none\' zakazuje odoslanie formulára. CSP nepokrýva všetko: nevzťahuje sa na WebRTC ani na presmerovanie stránky na inú adresu. Preto je hlavná záruka iná: kód aplikácie žiadne odosielanie neobsahuje (bod 3).', en: 'The directive connect-src \'none\' blocks script-initiated network requests (HTTP requests, sockets, background beacons); frame-src and child-src \'none\' forbid embedded frames that could carry looser rules; form-action \'none\' blocks form submissions. CSP does not cover everything: it does not apply to WebRTC or to navigating the page to another address. The main safeguard is therefore a different one: the app code contains no sending at all (point 3).' },
  stepsH: { sk: '2. Ako to overiť v prehliadači (DevTools)', en: '2. How to verify in the browser (DevTools)' },
  steps: [
    { sk: 'Stlačte F12 (alebo Ctrl+Shift+I / Cmd+Option+I) a otvorte kartu Sieť (Network).', en: 'Press F12 (or Ctrl+Shift+I / Cmd+Option+I) and open the Network tab.' },
    { sk: 'Nahrajte svoj súbor v kroku 2 a spustite simuláciu. V karte Network nepribudne žiadna odchádzajúca požiadavka.', en: 'Upload your file in step 2 and run the simulation. No outgoing request appears in the Network tab.' },
    { sk: 'Môžete tiež po načítaní stránky odpojiť počítač od internetu (režim lietadlo) – nahrávanie súboru, simulácia aj stiahnutie výsledkov fungujú úplne offline.', en: 'You can also disconnect the computer from the internet (airplane mode) once the page is loaded – file reading, simulation and downloading results work completely offline.' },
    { sk: 'V karte Konzola (Console) môžete skúsiť zavolať sieťovú požiadavku (fetch) na ľubovoľnú adresu – prehliadač ju odmietne s chybou Content Security Policy.', en: 'In the Console tab you can try a network request (fetch) to any URL – the browser refuses it with a Content Security Policy error.' },
    { sk: 'WebRTC (priame spojenie prehliadačov) CSP neblokuje. Kód aplikácie ho neobsahuje: v karte Zdroje (Sources) môžete vyhľadať ' + 'RTCPeer' + 'Connection, nenájde sa.', en: 'CSP does not block WebRTC (direct browser connections). The app code does not contain it: search for ' + 'RTCPeer' + 'Connection in the Sources tab and it will not be found.' },
    { sk: 'Prehliadač si do lokálneho úložiska ukladá len jazyk a nastavenie sprievodcu (Application → Local Storage), nič z vašich údajov.', en: 'The browser keeps only the language and the guide setting in local storage (Application → Local Storage), none of your data.' },
  ],
  buildH: { sk: '3. Kontrolný odtlačok kódu (SHA-256) a kontrola pri zostavení', en: '3. Code fingerprint (SHA-256) and build-time check' },
  buildTxt: { sk: 'Zostavovací skript (scripts/build-web.js) po vytvorení dist-web/ prehľadá všetky súbory .js vrátane podpriečinkov a zastaví zostavenie, ak by niektorý obsahoval volanie siete (HTTP požiadavky, sokety, odosielanie na pozadí, udalosti zo servera, WebRTC), alebo ak by niektorá stránka nemala CSP s connect-src a frame-src \'none\'. Odtlačky SHA-256 nižšie umožňujú overiť, že v prehliadači beží presne revidované zostavenie:', en: 'After producing dist-web/, the build script (scripts/build-web.js) scans every .js file including subfolders and aborts the build if any file contains a network call (HTTP, sockets, beacons, server events, WebRTC), or if any page lacks a CSP with connect-src and frame-src \'none\'. The SHA-256 fingerprints below let a reviewer verify that the browser runs the exact audited build:' },
};
export const privBtnLabel = () => L(PRIV.btn);
export function privacyProofHtml(csp, build, buildSha, appSha) {
  return `<h2>${esc(L(PRIV.title))}</h2><p class="muted">${esc(L(PRIV.lead))}</p>
    <h3>${esc(L(PRIV.cspH))}</h3>
    <p><code style="word-break:break-all">${esc(csp || "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'none'; worker-src 'self'; font-src 'self'; object-src 'none'; frame-src 'none'; child-src 'none'; base-uri 'none'; form-action 'none'")}</code></p>
    <p class="muted small">${esc(L(PRIV.cspExplain))}</p>
    <h3>${esc(L(PRIV.stepsH))}</h3>
    <ol>${PRIV.steps.map(s => `<li>${esc(L(s))}</li>`).join('')}</ol>
    <h3>${esc(L(PRIV.buildH))}</h3>
    <p class="muted small">${esc(L(PRIV.buildTxt))}</p>
    <table class="kt"><tbody>
      <tr><td><b>Build (12)</b></td><td><code>${esc(build)}</code></td></tr>
      <tr><td><b>${esc(L({ sk: 'SHA-256 (všetky súbory .js)', en: 'SHA-256 (all .js files)' }))}</b></td><td><code style="word-break:break-all">${esc(buildSha)}</code></td></tr>
      <tr><td><b>SHA-256 (app.js)</b></td><td><code style="word-break:break-all">${esc(appSha)}</code></td></tr>
    </tbody></table>`;
}

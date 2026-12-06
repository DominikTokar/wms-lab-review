// Zo spustených behov vytvára správu: ukazovatele, verdikty s párovým testom, vysvetlenia, súlad s predpismi.
import { C, EVIDENCE, REGULATIONS, SITES, MODES, BED_ASSUMPTIONS } from './config.js';
import { FRAGILE_LOAD_SHARE } from './packing.js';
import { sum, round, wilcoxon, isoWeek } from './util.js';

const S = (k) => (d) => d[k] || 0;
const ratio = (a, b) => (d) => (d[b] ? d[a] / d[b] : null);

// Katalóg ukazovateľov. better: ktorý smer je dobrý. daily: denný rad pre párový test. total: súhrn za beh.
export const KPIS = [
  { key: 'fillRate', group: 'Služba zákazníkom', label: 'Vybavenosť riadkov pri prijatí objednávky', unit: '%', better: 'higher', fmt: 1,
    daily: (d) => (d.lines ? (100 * d.linesFilled) / d.lines : null), total: (D) => (100 * sum(D.map(S('linesFilled')))) / Math.max(1, sum(D.map(S('lines')))),
    formula: 'riadky objednávok úplne pokryté zásobou v deň prijatia / prijaté riadky', evidence: 'rop' },
  { key: 'leadDays', group: 'Služba zákazníkom', label: 'Čas od objednávky po expedíciu', unit: 'dni', better: 'lower', fmt: 2,
    daily: ratio('leadSum', 'leadN'), total: (D) => sum(D.map(S('leadSum'))) / Math.max(1, sum(D.map(S('leadN')))),
    formula: 'priemerný počet dní medzi dátumom objednávky a dňom expedície každého vychystaného riadku (vrátane nevybavených)' },
  { key: 'backlog', group: 'Služba zákazníkom', label: 'Nevychystané objednávky (koniec dňa)', unit: 'obj.', better: 'lower', fmt: 0,
    daily: S('backlogTasks'), total: (D) => D.at(-1).backlogTasks, totalLabel: 'na konci obdobia',
    formula: 'objednávky s pridelenou zásobou, ktoré ešte nikto nevychystal, lebo došla kapacita práce' },
  { key: 'backorders', group: 'Služba zákazníkom', label: 'Nevybavené riadky čakajúce na tovar (koniec dňa)', unit: 'riadky', better: 'lower', fmt: 0,
    daily: S('backorderLines'), total: (D) => D.at(-1).backorderLines, totalLabel: 'na konci obdobia',
    formula: 'riadky objednávok čakajúce na zásobu', evidence: 'rop' },
  { key: 'lost', group: 'Služba zákazníkom', label: 'Stratený predaj (zrušené riadky)', unit: 'riadky', better: 'lower', fmt: 0,
    daily: S('lostLines'), total: (D) => sum(D.map(S('lostLines'))),
    formula: `nevybavené riadky staršie ako ${C.backorderCancelDays.v} dní, zrušené` },
  { key: 'lostValue', group: 'Služba zákazníkom', label: 'Hodnota strateného predaja', unit: 'GBP', better: 'lower', fmt: 0, needs: 'prices',
    daily: S('lostValue'), total: (D) => sum(D.map(S('lostValue'))), formula: 'zrušené kusy x jednotková cena' },
  { key: 'travel', group: 'Vychystávanie', label: 'Prejdená vzdialenosť vychystávačov', unit: 'km', better: 'lower', fmt: 1,
    daily: (d) => d.travelM / 1000, total: (D) => sum(D.map(S('travelM'))) / 1000,
    formula: 'súčet dĺžok trás v sieti uličiek (depo -> miesta vychystania -> depo)', evidence: 'travel' },
  { key: 'travelPerLine', group: 'Vychystávanie', label: 'Chôdza na jeden vychystaný riadok', unit: 'm', better: 'lower', fmt: 1,
    daily: ratio('travelM', 'linesShipped'), total: (D) => sum(D.map(S('travelM'))) / Math.max(1, sum(D.map(S('linesShipped')))),
    formula: 'prejdená vzdialenosť / vychystané riadky (porovnáva aj pri rôznom množstve práce)', evidence: 'travel' },
  { key: 'pickHours', group: 'Vychystávanie', label: 'Práca na vychystávaní vrátane nadčasov', unit: 'h', better: 'lower', fmt: 0,
    daily: (d) => d.pickH + d.otH, total: (D) => sum(D.map(d => d.pickH + d.otH)),
    formula: 'príprava jazdy + chôdza pri 0,8 m/s + čas vychystania + triedenie; obmedzené zmenou a pravidlami nadčasov' },
  { key: 'overtime', group: 'Vychystávanie', label: 'Nadčasy', unit: 'h', better: 'lower', fmt: 0,
    daily: S('otH'), total: (D) => sum(D.map(S('otH'))), formula: 'práca nad 7,5 produktívnej hodiny na vychystávača v pracovný deň' },
  { key: 'sortHours', group: 'Vychystávanie', label: 'Triedenie na baliacom mieste (kontrolný)', unit: 'h', better: 'lower', fmt: 1, control: true,
    daily: S('sortH'), total: (D) => sum(D.map(S('sortH'))), formula: `${C.sortS.perLine} s na riadok pri vozíkoch s viacerými objednávkami`, evidence: 'sorting' },
  { key: 'relocHours', group: 'Vychystávanie', label: 'Práca na presunoch tovaru (kontrolný)', unit: 'h', better: 'lower', fmt: 1, control: true,
    daily: S('relocH'), total: (D) => sum(D.map(S('relocH'))), formula: `${C.relocationS.v / 60} min na presunutú SKU` },
  { key: 'reviewHours', group: 'Dohľad', label: 'Čas vedúceho na schvaľovanie (kontrolný)', unit: 'h', better: 'lower', fmt: 1, control: true,
    daily: S('reviewH'), total: (D) => sum(D.map(S('reviewH'))), formula: 'čas simulovaného človeka na posúdenie návrhov a denných plánov AI' },
  { key: 'stockValue', group: 'Zásoby', label: 'Priemerná hodnota zásob (kontrolný)', unit: 'GBP', better: 'lower', fmt: 0, needs: 'prices', control: true,
    daily: S('stockValue'), total: (D) => sum(D.map(S('stockValue'))) / D.length, totalLabel: 'denný priemer',
    formula: 'kusy na sklade x jednotková (predajná) cena, priemer za dni; nákupné ceny v dátach nie sú' },
  { key: 'stockUnits', group: 'Zásoby', label: 'Priemerný počet kusov na sklade (kontrolný)', unit: 'ks', better: 'lower', fmt: 0, control: true,
    daily: S('onHand'), total: (D) => sum(D.map(S('onHand'))) / D.length, totalLabel: 'denný priemer', formula: 'kusy na sklade, priemer za dni' },
  { key: 'stockouts', group: 'Zásoby', label: 'SKU bez zásoby (denný priemer)', unit: 'SKU', better: 'lower', fmt: 0,
    daily: S('stockouts'), total: (D) => sum(D.map(S('stockouts'))) / D.length, totalLabel: 'denný priemer',
    formula: 'SKU s históriou dopytu a nulovou zásobou na konci dňa' },
  { key: 'pos', group: 'Zásoby', label: 'Vystavené objednávky u dodávateľov', unit: 'obj.', better: 'lower', fmt: 0, control: true,
    daily: S('pos'), total: (D) => sum(D.map(S('pos'))), formula: 'doobjednania spustené, keď disponibilná zásoba klesne pod bod objednávky' },
  { key: 'pallets', group: 'Expedícia', label: 'Postavené palety', unit: 'palety', better: 'lower', fmt: 0, needs: 'physics',
    daily: S('pallets'), total: (D) => sum(D.map(S('pallets'))), formula: 'EUR palety (120 x 80 cm, max. 85 cm náklad, 1 500 kg)', evidence: 'pallet' },
  { key: 'util', group: 'Expedícia', label: 'Objemové využitie palety', unit: '%', better: 'higher', fmt: 1, needs: 'physics',
    daily: (d) => (d.pallets ? (100 * d.palletUtil) / d.pallets : null), total: (D) => (100 * sum(D.map(S('palletUtil')))) / Math.max(1, sum(D.map(S('pallets')))),
    formula: 'objem kartónov / (120 x 80 x maximálna výška), priemer za palety. Iný základ ako PPWR: nižšia paleta znižuje toto využitie, ale nemení vzduch v naloženej časti; oba ukazovatele preto môžu klesnúť naraz. Vždy platí využitie + prázdny priestor <= 100 %.', evidence: 'pallet' },
  { key: 'empty', group: 'Expedícia', label: 'Pomer prázdneho priestoru (PPWR)', unit: '%', better: 'lower', fmt: 1, needs: 'physics',
    daily: (d) => (d.pallets ? (100 * d.palletEmpty) / d.pallets : null), total: (D) => (100 * sum(D.map(S('palletEmpty')))) / Math.max(1, sum(D.map(S('pallets')))),
    formula: '1 - objem kartónov / (pôdorys palety x skutočne použitá výška), priemer za palety. Základ je naložená výška, nie maximálna (pozri využitie palety).' },
  { key: 'ppwr', group: 'Expedícia', label: 'Palety s viac ako 50 % prázdneho priestoru', unit: 'palety', better: 'lower', fmt: 0, needs: 'physics',
    daily: S('ppwrOver'), total: (D) => sum(D.map(S('ppwrOver'))), formula: 'palety, ktorých pomer prázdneho priestoru presahuje limit čl. 24 PPWR' },
  { key: 'damage', group: 'Expedícia', label: 'Porušenia nosnosti (riziko poškodenia)', unit: 'kartóny', better: 'lower', fmt: 0, needs: 'physics',
    daily: (d) => d.crush + d.fragileUnder + d.stackUnder, total: (D) => sum(D.map(d => d.crush + d.fragileUnder + d.stackUnder)),
    formula: `kartóny zaťažené nad max. zaťaženie + krehké kartóny nad ${FRAGILE_LOAD_SHARE * 100} % max. zaťaženia + nestohovateľné kartóny s niečím navrchu`, evidence: 'pallet' },
  { key: 'trucks', group: 'Expedícia', label: 'Kamióny', unit: 'kamióny', better: 'lower', fmt: 0, needs: 'physics',
    daily: S('trucks'), total: (D) => sum(D.map(S('trucks'))), formula: 'za cieľ a deň: max(palety / 33, kg / 24 t), zaokrúhlené nahor' },
  { key: 'co2', group: 'Expedícia', label: 'Cestné CO2e', unit: 'kg', better: 'lower', fmt: 0, needs: 'physics',
    daily: S('co2'), total: (D) => sum(D.map(S('co2'))), formula: 'tonokilometre x emisný faktor zo scenára (predvolený: GLEC v3.1 well-to-wheel 0,124 kg/tkm, metodika podľa ISO 14083); pri rozvoze + km medzi zastávkami s polovičným nákladom' },
  // ---- nové funkcie: ukazovateľ sa zobrazí, len ak beh mal funkciu zapnutú ----
  { key: 'rehandled', group: 'Rozvoz (B2)', label: 'Preložené kartóny pri rozvoze', unit: 'kartóny', better: 'lower', fmt: 0, feature: 'multiDrop',
    daily: S('rehandled'), total: (D) => sum(D.map(S('rehandled'))), formula: 'na každej zastávke kartóny vo vrstvách nad najnižšou vrstvou s tovarom pre túto zastávku, ktoré ešte idú ďalej' },
  { key: 'driverH', group: 'Rozvoz (B2)', label: 'Čas vodičov na zastávkach a prekladaní', unit: 'h', better: 'lower', fmt: 1, feature: 'multiDrop',
    daily: S('driverH'), total: (D) => sum(D.map(S('driverH'))), formula: 'zastávky x čas obsluhy (grécka 3PL firma) + preložené kartóny x čas preloženia' },
  { key: 'routes', group: 'Rozvoz (B2)', label: 'Rozvozové trasy (kontrolný)', unit: 'trasy', better: 'lower', fmt: 0, feature: 'multiDrop', control: true,
    daily: S('routes'), total: (D) => sum(D.map(S('routes'))), formula: 'objednávky jedného cieľa a dňa po N zákazníkoch na trasu' },
  { key: 'rackOver', group: 'Bezpečnosť (B3)', label: 'Preťažené miesta v regáloch', unit: 'miesto-dni', better: 'lower', fmt: 0, feature: 'rack',
    daily: S('rackOver'), total: (D) => sum(D.map(S('rackOver'))), formula: 'miesta, kde hmotnosť tovaru v čelnom priestore (min(zásoba, kapacita miesta) x kg kartónu) presahuje nosnosť úrovne; súčet za dni' },
  { key: 'pickFails', group: 'Presnosť zásob (B5)', label: 'Výpadky pri vychystaní (tovar v systéme, nie na mieste)', unit: 'riadky', better: 'lower', fmt: 0, feature: 'inv',
    daily: S('pickFails'), total: (D) => sum(D.map(S('pickFails'))), formula: 'riadky, pri ktorých systém pridelil viac kusov, ako fyzicky bolo na mieste; záznam sa potom opraví' },
  { key: 'inaccurate', group: 'Presnosť zásob (B5)', label: 'SKU s nepresným stavom (koniec dňa)', unit: '%', better: 'lower', fmt: 1, feature: 'inv',
    daily: (d) => (d.activeSkus ? (100 * d.inaccurateSkus) / d.activeSkus : null), total: (D) => (100 * sum(D.map(S('inaccurateSkus')))) / Math.max(1, sum(D.map(S('activeSkus')))), totalLabel: 'priemer za dni',
    formula: 'SKU, kde sa stav v systéme líši od fyzického / SKU so zásobou alebo chybou. Na kalibráciu: štúdia ECR našla ~60 % v 7 európskych reťazcoch' },
  { key: 'writeOff', group: 'Presnosť zásob (B5)', label: 'Odpísané kusy (inventúrne rozdiely, kontrolný)', unit: 'ks', better: 'lower', fmt: 0, feature: 'inv', control: true,
    daily: S('writeOffUnits'), total: (D) => sum(D.map(S('writeOffUnits'))), formula: 'kusy, ktoré boli v systéme, ale fyzicky nie (zistené pri výpadku alebo kontrole)' },
  { key: 'countHours', group: 'Presnosť zásob (B5)', label: 'Práca na inventúrnych kontrolách (kontrolný)', unit: 'h', better: 'lower', fmt: 1, feature: 'inv', control: true,
    daily: S('countH'), total: (D) => sum(D.map(S('countH'))), formula: 'kontroly za deň x čas kontroly; odpočíta sa z kapacity vychystávania' },
  { key: 'onTimeLines', group: 'Uzávierka (B6)', label: 'Včas expedované riadky', unit: '%', better: 'higher', fmt: 1, feature: 'cutoff',
    daily: (d) => (d.dueLines ? (100 * d.onTimeLines) / d.dueLines : null), total: (D) => (100 * sum(D.map(S('onTimeLines')))) / Math.max(1, sum(D.map(S('dueLines')))),
    formula: 'expedované riadky najneskôr v deň splatnosti (pred uzávierkou = v ten pracovný deň, po nej = nasledujúci) / expedované riadky' },
  { key: 'onTimeOrders', group: 'Uzávierka (B6)', label: 'Včas vybavené objednávky', unit: '%', better: 'higher', fmt: 1, feature: 'cutoff',
    daily: (d) => (d.dueOrders ? (100 * d.onTimeOrders) / d.dueOrders : null), total: (D) => (100 * sum(D.map(S('onTimeOrders')))) / Math.max(1, sum(D.map(S('dueOrders')))),
    formula: 'objednávky, ktorých posledný riadok odišiel najneskôr v deň splatnosti / objednávky so známym výsledkom. Chýbajúci tovar robí objednávku neskorou' },
  { key: 'fatigueH', group: 'Ľudia (B9)', label: 'Čas stratený únavou', unit: 'h', better: 'lower', fmt: 1, feature: 'fatigue',
    daily: S('fatigueExtraH'), total: (D) => sum(D.map(S('fatigueExtraH'))), formula: 'o koľko dlhšie trvali jazdy kvôli spomaleniu s odpracovanými hodinami (model únavy je predpoklad)' },
  { key: 'kgGini', group: 'Ľudia (B9)', label: 'Nerovnomernosť zdvihnutých kg (Gini)', unit: '', better: 'lower', fmt: 2, feature: 'fatigue', needs: 'physics',
    daily: (d) => (d.kgMaxPicker ? d.kgGini : null), total: (D) => { const x = D.filter(d => d.kgMaxPicker); return x.length ? sum(x.map(S('kgGini'))) / x.length : 0; }, totalLabel: 'priemer za dni',
    formula: 'Giniho koeficient kg, ktoré za deň zdvihli jednotliví vychystávači (0 = všetci rovnako); vychystávači sú anonymné čísla na jeden deň' },
  { key: 'kgMax', group: 'Ľudia (B9)', label: 'Najviac kg na jedného vychystávača za deň', unit: 'kg', better: 'lower', fmt: 0, feature: 'fatigue', needs: 'physics',
    daily: (d) => d.kgMaxPicker || null, total: (D) => Math.max(0, ...D.map(d => d.kgMaxPicker || 0)), totalLabel: 'maximum za obdobie',
    formula: 'najväčšia denná záťaž jedného (anonymného) vychystávača' },
  { key: 'awkward', group: 'Ergonómia', label: 'Ťažké kartóny zdvíhané z výšky ramien a vyššie', unit: 'zdvihy', better: 'lower', fmt: 0, needs: 'physics',
    daily: S('awkwardLifts'), total: (D) => sum(D.map(S('awkwardLifts'))), formula: `kartóny nad ${C.lifting.heavyKg} kg vychystané z úrovní 3-4` },
  { key: 'teamLifts', group: 'Ergonómia', label: 'Zdvihy dvoma ľuďmi (> 25 kg)', unit: 'zdvihy', better: 'lower', fmt: 0, needs: 'physics', control: true,
    daily: S('teamLifts'), total: (D) => sum(D.map(S('teamLifts'))), formula: `kartóny nad ${C.lifting.teamLiftKg} kg (referenčná hmotnosť ISO 11228-1, predpoklad)` },
];

// features: ktoré nové funkcie mal aspoň jeden z porovnávaných behov (inak sa ich ukazovatele nezobrazia).
export function applicable(site, features = {}) {
  return KPIS.filter(k => (k.needs === 'physics' ? site.hasPhysics : k.needs === 'prices' ? site.hasPrices : true) && (!k.feature || features[k.feature]))
    .map(k => (k.unit === 'GBP' && site.currency ? { ...k, unit: site.currency } : k));
}
const featuresOf = (...runs) => {
  const f = {};
  for (const r of runs) for (const [k, v] of Object.entries(r.extras?.features || {})) if (v) f[k] = true;
  return f;
};

const fmtN = (x, d = 0) => (x == null || !isFinite(x) ? 'n/a' : Number(x).toLocaleString('sk-SK', { maximumFractionDigits: d, minimumFractionDigits: d }));
const pctTxt = (x) => (x === null ? 'nové: základ bol 0' : `${x >= 0 ? '+' : ''}${fmtN(x, 1)} %`);

export function summarise(site, run) {
  const out = {};
  for (const k of applicable(site, featuresOf(run))) out[k.key] = k.total(run.daily);
  return out;
}

function mechanism(k, ai) {
  const dec = ai.decisions || [];
  const hitl = ai.mode === 'hitl';
  const rv = ai.extras.review;
  const batch = dec.filter(d => d.type === 'DÁVKA');
  const saves = batch.map(b => { const m = b.text.match(/\(([-\d,]+) %\)/); return m ? +m[1].replace(',', '.') : null; }).filter(x => x !== null && isFinite(x));
  const avgSave = saves.length ? round(saves.reduce((a, b) => a + b, 0) / saves.length, 1) : null;
  const moves = sum(ai.daily.map(d => d.moves || 0));
  const gate = hitl && rv
    ? ` Cez človeka prešlo: ${rv.byType.ROP.a} z ${rv.byType.ROP.p} návrhov bodu objednávky schválených, ${rv.byType.ROP.r} zamietnutých, ${rv.byType.ROP.e} prepadlo bez posúdenia; denné plány ${rv.plansApproved} schválené, ${rv.plansRejected} zamietnuté, ${rv.plansUnreviewed} neposúdené (vtedy platil pravidlový plán).`
    : (hitl ? '' : ' Režim bez človeka: AI zmeny uplatnila priamo, bez hraníc.');
  switch (k.key) {
    case 'fillRate': case 'backorders': case 'lost': case 'lostValue': case 'stockouts':
      return `Rozhodujú body objednávky. Základ: statický priemer x (lehota + ${C.baselineSafetyDays.v} dní). AI: týždenná predpoveď (úroveň 28/84 dní x sezónny pomer váhovaný dôveryhodnosťou) + z x sigma x odmocnina(lehota), poistná zásoba max. ${C.baselineSafetyDays.v} dní. SKU s malou alebo občasnou históriou ostali na základnom pravidle (${ai.extras.fallbackSkuWeeks} SKU-týždňov).${gate}`;
    case 'leadDays': case 'backlog': case 'pickHours': case 'overtime':
      return `Rozhoduje produktivita vychystávania pri rovnakej kapacite práce. Základ: jedna objednávka na jazdu, S-trasa. AI: objednávky v dávkach podľa spoločných uličiek, trasy najbližší sused + 2-opt${avgSave !== null ? `; trasy AI boli v priemere ${fmtN(avgSave, 1)} % oproti tým istým riadkom po objednávkach s S-trasou (${batch.length} denných záznamov)` : ''}. Menej chôdze uvoľní hodiny, takže menej objednávok čaká.${gate}`;
    case 'travel': case 'travelPerLine':
      return `Tri páky AI: dávkovanie, trasovanie (najbližší sused + 2-opt) a slotting podľa očakávaných vychystaní (${moves} presunov).${avgSave !== null ? ` Zaznamenaný kontrafaktuál: v priemere ${fmtN(avgSave, 1)} % oproti S-trase po objednávkach.` : ''}${gate}`;
    case 'sortHours':
      return 'Cena dávkovania: vozíky s viacerými objednávkami treba na baliacom mieste roztriediť. Základ netriedi nikdy. Tento vedľajší efekt opísali Rad et al. 2025.';
    case 'relocHours':
      return `Cena dynamického slottingu: ${moves} presunov SKU po ${fmtN((ai.params?.sc?.relocationS ?? C.relocationS.v) / 60, 1)} min, odobraté z kapacity vychystávania.`;
    case 'reviewHours':
      return hitl ? `Čas, ktorý simulovaný vedúci zmeny strávil posudzovaním (max ${fmtN((ai.params?.reviewMin ?? 60), 0)} min za pracovný deň). Čo nestihol, neplatí: návrh čaká alebo prepadne a WMS ostáva na pravidlách.` : 'Bez človeka sa neschvaľuje nič.';
    case 'stockValue': case 'stockUnits': case 'pos':
      return `Kontrolný ukazovateľ pre body objednávky z predpovede: vyššia služba zvyčajne stojí zásoby. Čítať spolu s vybavenosťou a strateným predajom.${gate}`;
    case 'pallets': case 'util': case 'empty': case 'ppwr': case 'damage': case 'trucks': case 'co2':
      return `Základ paletizuje každú objednávku zvlášť, prvé vhodné zostupne podľa objemu, len geometria (ignoruje krehkosť, stohovateľnosť a nosnosť, ako 5 zo 6 algoritmov v článku MixedPalletBoxes). AI zlučuje podľa cieľa a dňa, nestohovateľné kartóny dáva len navrch, krehké zaťažuje max. ${FRAGILE_LOAD_SHARE * 100} % nosnosti, pred každou vrstvou kontroluje nosnosť a vrstvy zoskupuje podľa výšky.${hitl ? ' Vedúci schvaľuje denný plán paliet AI, ak znižuje porušenia alebo nezvyšuje počet paliet.' : ''}`;
    case 'rehandled': case 'driverH': case 'routes': {
      const L = { lifo: 'tovar pre poslednú zastávku dospodu (LIFO)', separate: 'každá zastávka na vlastnej palete', ignore: 'bez ohľadu na poradie zastávok' }[ai.params?.sc?.routeLayering] || '';
      return `Rozvoz: objednávky jedného cieľa a dňa po ${ai.params?.sc?.stopsPerRoute ?? 8} zákazníkoch na trasu. Základ paletizuje každú objednávku zvlášť (bez miešania zastávok, ale viac paliet). AI zlučuje celú trasu: ${L}. Kartóny pre skoršiu zastávku pod kartónmi pre neskoršiu musí vodič preložiť; čas obsluhy zastávky je z reálnych dát gréckej 3PL firmy.`;
    }
    case 'rackOver':
      return 'Každé miesto unesie len nosnosť svojej úrovne (nastavenie). Na mieste je najviac toľko kartónov, koľko sa zmestí do čelného priestoru; zvyšok je v rezerve. Základ (statické ABC) hmotnosť nepozná; AI dá SKU len na úroveň, ktorú jeho plné miesto nepreťaží, a preťažené miesta navrhuje presunúť prednostne.';
    case 'pickFails': case 'inaccurate': case 'writeOff': case 'countHours':
      return `Chyby v evidencii vznikajú náhodne (rovnako vo všetkých režimoch) a s počtom pohybov. Výpadok nastane, keď systém pridelí tovar, ktorý fyzicky nie je. Kontroly opravujú záznam: základ vyberá miesta podľa nastavenia (ABC alebo náhodne), AI podľa rizika (pohyby x dni od poslednej kontroly, nedávne výpadky).`;
    case 'onTimeLines': case 'onTimeOrders': {
      const lm = ai.extras?.lateModel;
      return `Objednávka prijatá pred uzávierkou je splatná v ten pracovný deň, po nej nasledujúci. Základ vychystáva podľa splatnosti od najstaršej (aj už meškajúce najprv). AI${lm?.used ? '' : ' (vypnuté)'} dá prednosť dnešným objednávkam, ktoré sa ešte dajú stihnúť; rizikové podľa modelu (logistická regresia) skôr${lm && lm.auc !== null ? `; presnosť modelu AUC ${fmtN(lm.auc, 3)} na ${fmtN(lm.n)} objednávkach (hodnotené v časovom poradí)` : ''}. Chýbajúci tovar robí objednávku neskorou v oboch režimoch.`;
    }
    case 'fatigueH': case 'kgGini': case 'kgMax':
      return 'Každý vychystávač (anonymné číslo na jeden deň) sa spomaľuje s odpracovanými hodinami; prestávka podľa Zákonníka práce § 91 časť únavy zníži. Základ dáva jazdu tomu, kto je skôr voľný; AI z tých, čo sú voľní do 15 min, tomu s najmenej zdvihnutými kg, a neplánuje nad strop tempa. Model únavy je predpoklad.';
    case 'awkward': case 'teamLifts':
      return 'Slotting AI drží kartóny nad 15 kg na úrovniach 1-2 (výška pása); základné ABC hmotnosť ignoruje. Zdvihy dvoma ľuďmi závisia len od hmotnosti kartónov, takže sa takmer nemenia.';
    default: return '';
  }
}

export function compare(site, base, ai) {
  const kpis = [];
  for (const k of applicable(site, featuresOf(base, ai))) {
    const a = base.daily.map(k.daily), b = ai.daily.map(k.daily);
    const ta = k.total(base.daily), tb = k.total(ai.daily);
    const valid = a.map((x, i) => x != null && b[i] != null);
    const w = wilcoxon(a.filter((_, i) => valid[i]), b.filter((_, i) => valid[i]));
    const diff = tb - ta;
    const rel = ta ? (diff / Math.abs(ta)) * 100 : (tb ? null : 0);
    const good = k.better === 'lower' ? diff < 0 : diff > 0;
    const meaningful = (rel === null || Math.abs(rel) >= 1) && Math.abs(diff) > 1e-9;
    let verdict = 'same';
    if (meaningful && w.p < 0.05) verdict = good ? 'better' : 'worse';
    else if (meaningful && w.n < 6) verdict = good ? 'better?' : 'worse?';
    const daysBetter = k.better === 'lower' ? w.down : w.up, daysWorse = k.better === 'lower' ? w.up : w.down;
    const ev = k.evidence ? EVIDENCE[k.evidence] : null;
    kpis.push({
      key: k.key, group: k.group, label: k.label, unit: k.unit, better: k.better, control: !!k.control, fmt: k.fmt,
      base: ta, ai: tb, diff, rel, verdict, test: { n: w.n, z: round(w.z, 2), p: w.p, daysBetter, daysWorse },
      how: {
        formula: k.formula + (k.totalLabel ? ` (${k.totalLabel})` : ''),
        result: `Základ ${fmtN(ta, k.fmt)} ${k.unit}, ${MODES[ai.mode].short} ${fmtN(tb, k.fmt)} ${k.unit}: ${diff >= 0 ? '+' : ''}${fmtN(diff, k.fmt)} (${pctTxt(rel)}). Lepšie je ${k.better === 'lower' ? 'menej' : 'viac'}.`,
        test: w.n >= 6
          ? `Párovo po dňoch: AI lepšie v ${daysBetter} dňoch, horšie v ${daysWorse}, rovnako v ${a.length - w.n}. Wilcoxonov test so znamienkovým poradím z = ${fmtN(w.z, 2)}, p = ${w.p < 0.001 ? '< 0,001' : fmtN(w.p, 3)}. ${verdict === 'same' ? (meaningful ? 'Nevýznamné na hladine 5 %, preto bez verdiktu.' : 'Zmena pod 1 %, berie sa ako žiadny rozdiel.') : ''}`
          : `Príliš málo dní s rozdielom (${w.n}) na párový test; verdikt len zo súčtov.`,
        why: mechanism(k, ai),
        literature: ev ? ev.expect : null,
        page: ev ? ev.page : null,
      },
      series: { base: a.map(v => (v == null ? null : round(v, 3))), ai: b.map(v => (v == null ? null : round(v, 3))) },
    });
  }
  const main = kpis.filter(k => !k.control);
  const findings = {
    improved: main.filter(k => k.verdict.startsWith('better')).map(k => k.key),
    worse: kpis.filter(k => k.verdict.startsWith('worse')).map(k => k.key),
    same: kpis.filter(k => k.verdict === 'same').map(k => k.key),
  };
  return { mode: ai.mode, dates: base.daily.map(d => d.date), kpis, findings, forecast: forecastSection(ai) };
}

function forecastSection(ai) {
  const w = ai.extras.wape;
  if (!w) return null;
  const rel = (w.ai / w.naive - 1) * 100;
  return {
    ...w, rel,
    text: `Presnosť predpovede, meraná oddelene od efektu politiky (pravidlo z Diskusie 1): týždenná WAPE na úrovni SKU ${fmtN(w.ai * 100, 1)} % pre predpoveď AI oproti ${fmtN(w.naive * 100, 1)} % pre statický priemer základu, na ${fmtN(w.units)} kusoch skutočného dopytu (${rel <= 0 ? `o ${fmtN(-rel, 1)} % menšia chyba` : `o ${fmtN(rel, 1)} % väčšia chyba`}). WAPE = súčet |skutočnosť - predpoveď| / súčet skutočnosti; MAPE sa nepoužíva, lebo väčšina SKU-týždňov má nulový alebo malý dopyt.`,
    literature: EVIDENCE.forecast.expect,
  };
}

// ---------------- súlad s predpismi ----------------
export function compliance(siteCfg, run, params) {
  const D = run.daily, x = run.extras, mode = run.mode, sc = params.sc || {};
  const hitl = mode === 'hitl' || (mode === 'shadow' && sc.shadowThen === 'hitl'), auto = mode === 'auto' || mode === 'ai' || (mode === 'shadow' && sc.shadowThen === 'auto');
  const tot = (k) => sum(D.map(d => d[k] || 0));
  const reg = Object.fromEntries(REGULATIONS.map(r => [r.id, r]));
  const out = [];
  const add = (id, status, finding) => out.push({ id, name: reg[id].name, area: reg[id].area, url: reg[id].url, rule: reg[id].rule, sim: reg[id].sim, status, finding });
  const weeks = new Map();
  for (const d of D) {
    const wk = isoWeek(d.date);
    const wd = new Date(d.date + 'T00:00:00Z').getUTCDay();
    weeks.set(wk, (weeks.get(wk) || 0) + (wd !== 0 && wd !== 6 ? C.shift.hours : 0) + d.otH / params.pickers);
  }
  const maxWeek = Math.max(...weeks.values());
  const decisions = run.decisions || [];

  if (hitl) {
    const r = x.review;
    // revízia 2026-11-25 (bod 18): simulácia nepreukazuje súlad s čl. 14, preto stav „info“, nie „pass“
    add('aiact26', r.autoApproved ? 'warn' : 'info', `${r.autoApproved ? `${fmtN(r.autoApproved)} malých zmien bodu objednávky uplatnil systém bez človeka (odstupňované schvaľovanie, v hraniciach a so záznamom); ostatné` : 'Každú zmenu WMS'} schválil človek: ${r.approved} návrhov schválených, ${r.rejected} zamietnutých, ${r.expired} prepadlo bez posúdenia (WMS ostal na pravidlách); denné plány ${r.plansApproved} schválené, ${r.plansRejected} zamietnuté, ${r.plansUnreviewed} neposúdené. Čas vedúceho: ${fmtN(r.hours, 1)} h. Schvaľovanie v obmedzenom čase je len časť ľudského dohľadu podľa čl. 14; súlad simulácia nepreukazuje.`);
    add('aiact3', 'pass', 'Jazdy dostáva skupina vychystávačov; v modeli neexistuje menovitý pracovník, hodnotenie výkonu ani profilovanie.');
    add('aiact12', 'pass', `${decisions.length} záznamov o návrhoch a rozhodnutiach uložených natrvalo v data/lab.sqlite (bez automatického mazania, >= 6 mesiacov).`);
    add('aiact4', 'info', 'Stránka Metóda vysvetľuje, čo každá zložka AI robí a kde zlyháva.');
  } else if (auto) {
    add('aiact26', 'fail', 'AI menila body objednávky, umiestnenie tovaru, plány jázd a palety bez schválenia človekom a bez hraníc. Ak by systém prideľoval úlohy podľa správania alebo vlastností pracovníkov alebo ich hodnotil (príloha III bod 4), bol by vysokorizikový a takéto nasadenie by nespĺňalo požiadavku ľudského dohľadu (čl. 14 a 26). Režim slúži len na porovnanie.');
    add('aiact3', 'warn', 'Jazdy dostáva skupina vychystávačov bez profilovania, ale prideľovanie práce prebieha bez dohľadu človeka.');
    add('aiact12', 'pass', `${decisions.length} automatických zmien zaznamenaných natrvalo.`);
    add('aiact4', 'info', 'Stránka Metóda vysvetľuje, čo každá zložka AI robí a kde zlyháva.');
  } else {
    add('aiact26', 'n/a', 'Základný beh: pravidlový WMS, žiadny systém AI.');
  }
  add('gdpr', 'info', 'Neposúdené pre firmu (DPIA, právny základ a doba uchovania nie sú zadané). Samotný model: práca sa zaznamenáva denne za celú skupinu, ID zákazníkov ako pseudonymy, žiadne sledovanie jednotlivcov ani po sekundách.');
  add('osha-ai', mode === 'baseline' ? 'n/a' : 'pass', mode === 'baseline' ? 'Základný beh.' : 'Časy vychystania, dĺžka zmeny a prestávky sú rovnaké ako v základe; AI môže ušetriť len chôdzu, nie zvýšiť tempo.');
  add('wtd', maxWeek <= C.shift.weeklyCapH + 1e-6 ? 'pass' : 'fail', `Najrušnejší týždeň: ${fmtN(maxWeek, 1)} h na vychystávača (limit 48 h v priemere; nadčasy spolu ${fmtN(tot('otH'))} h). Jedna 8 h zmena v pracovný deň dáva 11 h denného odpočinku aj víkendový odpočinok.`);
  if (siteCfg.hasPhysics) {
    const awk = tot('awkwardLifts');
    add('mmh', awk ? 'warn' : 'pass', `${fmtN(tot('teamLifts'))} zdvihov dvoma ľuďmi (> 25 kg); ${fmtN(awk)} zdvihov kartónov > 15 kg z úrovní 3-4${awk ? ' (rizikový faktor: preusporiadať miesta)' : ''}.`);
    add('msd', 'info', `${x.heavySkus} SKU sa expeduje v kartónoch nad 25 kg.`);
    const pal = tot('pallets'), over = tot('ppwrOver');
    add('ppwr', over ? 'warn' : 'pass', `${fmtN(over)} z ${fmtN(pal)} paliet (${fmtN(100 * over / Math.max(1, pal), 1)} %) má viac ako 50 % prázdneho priestoru. Zatiaľ nezáväzné (najskôr od 2030).`);
    const ow = tot('overweight');
    add('eurpal', ow ? 'fail' : 'pass', `${ow} paliet nad 1 500 kg; pôdorys 120 x 80 cm dodržaný; ${tot('oversize')} kartónov sa na paletu nezmestilo a ide samostatne.`);
    add('wd', 'pass', `${fmtN(tot('trucks'))} kamiónov, každý max. 33 paliet alebo 24 t.`);
    const dmg = tot('crush') + tot('fragileUnder') + tot('stackUnder');
    add('cargo', dmg ? 'warn' : 'pass', `${fmtN(dmg)} porušení nosnosti (${fmtN(tot('crush'))} rozdrvenie, ${fmtN(tot('fragileUnder'))} preťažené krehké, ${fmtN(tot('stackUnder'))} nestohovateľné so záťažou).`);
    add('gdp', x.tempIssues ? 'warn' : 'pass', `${x.tempIssues} typov kartónov nemožno skladovať pri ${C.storageTemp.min}-${C.storageTemp.max} °C.`);
    add('emis', 'info', `${fmtN(tot('co2'))} kg CO2e z cestnej dopravy (${fmtN(tot('tkm'))} tkm x ${fmtN(sc.co2Factor ?? C.co2.kgPerTkm, 3)} kg/tkm, ${sc.co2Preset === 'old' || !sc.co2Preset ? 'ilustračná hodnota' : sc.co2Preset === 'custom' ? 'vlastná hodnota' : 'predvolený faktor GLEC'}).`);
  } else {
    for (const id of ['mmh', 'ppwr', 'eurpal', 'wd', 'cargo', 'gdp', 'emis']) add(id, 'n/a', 'Nedá sa vypočítať: Online Retail II nemá rozmery ani hmotnosti. Túto kontrolu ponúka zmiešaný simulátor.');
  }
  add('gpsr', x.traceCoverage === 1 ? 'pass' : 'warn', `${fmtN(x.lots)} šarží; ${fmtN((x.traceCoverage ?? 0) * 100, 1)} % expedovaných kusov je priradených k šarži.` +
    (x.recallDrill ? ` Cvičné stiahnutie: šarža ${x.recallDrill.lot} položky ${x.recallDrill.sku} (prijatá ${x.recallDrill.received}) išla k ${x.recallDrill.customers} zákazníkom v ${x.recallDrill.countries} krajinách (${fmtN(x.recallDrill.units)} ks).` : ''));
  if (siteCfg.hasPrices) add('toy', 'info', `Expedovaných ${fmtN(tot('dppUnits'))} kusov kategórie Toys & Games; každý model hračky potrebuje digitálny pas výrobku.`);
  else add('toy', 'n/a', 'Syntetické krabice nemajú kategóriu výrobku.');
  add('espr', 'info', `${fmtN(x.deadStock.skus)} SKU (${fmtN(x.deadStock.units)} ks${siteCfg.hasPrices ? `, ${fmtN(x.deadStock.value)} GBP` : ''}) nemalo dopyt posledných 180 dní: darovať alebo zľaviť, neničiť. Darčekový tovar nie je v súčasnom zákaze pre oblečenie a obuv; zverejňovanie sa týka veľkých firiem.`);
  if (x.features?.rack) {
    const ov = tot('rackOver');
    add('rack', ov ? 'warn' : 'pass', ov ? `${fmtN(ov)} miesto-dní nad nastavenou nosnosťou úrovne (${fmtN(tot('rackOverKg'))} kg nad limitom spolu).` : 'Žiadne miesto nad nastavenou nosnosťou úrovne.');
  } else add('rack', 'n/a', 'Kontrola nosnosti je vypnutá (zapnite ju v nastaveniach scenára; dátové súbory nosnosť neobsahujú).');
  if (x.features?.fatigue) add('zp91', 'pass', `Prestávka ${fmtN(sc.breakMin)} min po ${fmtN(sc.breakAfterH, 1)} h práce v modeli únavy${sc.breakMin < 30 ? ' (pozor: § 91 vyžaduje najmenej 30 min pri zmene nad 6 h)' : ''}; čas stratený únavou ${fmtN(tot('fatigueExtraH'), 1)} h.`);
  else add('zp91', 'info', 'Zmena 8 h s prestávkou je zahrnutá v 7,5 produktívnych hodinách; model únavy je vypnutý.');
  add('mach', 'n/a', 'V simulovanom sklade nie sú AGV/AMR.');
  add('ucc', 'info', `${fmtN(tot('exportDecl'))} vývozných vyhlásení (zásielky mimo EÚ podľa stavu z roku 2010) a ${fmtN(tot('importDecl'))} dovozných vyhlásení (príjmy z krajín mimo EÚ).`);
  add('vat', 'info', 'Dáta neuvádzajú B2B/B2C; OSS sa týka len predaja na diaľku B2C.');
  add('nis2', 'pass', 'Server počúva len na 127.0.0.1; žiadne volania von, kým nepoužijete voliteľného LLM analytika s vlastným prístupom.');
  add('acc', 'info', 'Zásoby ocenené predajnými cenami (nákupné chýbajú); register šarží umožňuje inventúru k ľubovoľnému dátumu.');
  return out;
}

export function assumptions(siteKey, meta, extra = {}) {
  const cfg = SITES[siteKey];
  const list = [];
  if (extra.synthNote) list.push({ key: 'orders', text: extra.synthNote });
  if (siteKey === 'bedbpp') list.push({ key: 'bed', text: BED_ASSUMPTIONS.src });
  if (meta.greek_stats) { const g = JSON.parse(meta.greek_stats); list.push({ key: 'greek', text: `Rozvoz (B2): čas obsluhy zastávky ${fmtN(g.serviceMin, 1)} min a vzdialenosť medzi zastávkami ${fmtN(g.interStopKm, 2)} km pochádzajú z reálnych dát gréckej 3PL firmy (${g.days} dní, ${g.stopsMin}-${g.stopsMax} zastávok denne; ${g.source}).` }); }
  for (const [k, v] of Object.entries(C)) if (v.src) list.push({ key: k, text: v.src });
  if (siteKey === 'mixed') {
    list.unshift({ key: 'pairing', text: `Každá reálna SKU sa expeduje v jednom syntetickom kartóne z katalógu 5 000 krabíc, vybranom podľa krehkosti a materiálu jej kategórie. Krehkých kartónov je len 1 082, preto ${meta.pairing_relaxed ?? '962'} SKU krehkých kategórií dostalo nekrehký kartón. Balenie (počet kusov v kartóne) = najčastejšie objednávané množstvo SKU (max. 48).` });
    list.unshift({ key: 'lead', text: 'Dodacia lehota dodávateľa závisí od krajiny pôvodu kartónu (EÚ 5-7 dní, Amerika 18-21, Ázia/Austrália 25-32).' });
  }
  if (siteKey === 'theoretical') {
    list.unshift({ key: 'demand', text: 'Dopyt je syntetický a rovnomerný: každý pracovný deň 75-125 % zvoleného počtu zoznamov, veľkosti 20/35/50/100 krabíc s váhami 30/40/20/10 %, krabice náhodne z katalógu 500. Bez sezónnosti a bez rozdielu v obľúbenosti, preto sa predpoveď a slotting nemajú čo naučiť (tak je navrhnutý zdroj).' });
    list.unshift({ key: 'history', text: 'Ako história slúži 90 dní rovnakého syntetického dopytu pred obdobím.' });
  }
  if (siteKey !== 'theoretical') list.unshift({ key: 'history', text: 'Informačnú množinu tvorí až 449 dní reálneho dopytu pred obdobím (365 na priemery a 84 na porovnanie s rovnakým obdobím minulého roka). Nič po dni rozhodnutia sa nepoužíva.' });
  list.unshift({ key: 'human', text: 'Vedúci zmeny je simulovaný, nie skutočný človek: posudzuje návrhy podľa dopadu, kým má čas, a rozhoduje pevnými pravidlami (zamietne bod objednávky mimo 1/3x-3x základu, presuny nad 5 % SKU za týždeň a zastarané presuny; schváli plán jázd, ak je odhadom kratší, a plán paliet, ak znižuje porušenia alebo nezvyšuje počet paliet). Skutočný človek by mohol rozhodovať inak.' });
  list.unshift({ key: 'data', text: cfg.data });
  return list;
}

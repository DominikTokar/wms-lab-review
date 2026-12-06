// Nastavenia scenára: každý parameter simulácie, ktorý si používateľ môže zmeniť.
// Predvolené hodnoty sú tie, s ktorými simulátor bežal doteraz, alebo hodnoty z literatúry a noriem;
// "src" hovorí, odkiaľ hodnota pochádza. Nové funkcie (B2-B9) sú predvolene vypnuté, aby staré behy
// ostali porovnateľné; zapína ich prepínač na začiatku skupiny.
import { C } from './config.js';

// Hodnoty z reálnych dát gréckej 3PL firmy (Attika, 9 dní, Zenodo 15310106, CC BY 4.0), ak ich
// build-extra načítal do databázy; inak tieto čísla, vypočítané z toho istého súboru 2026-10-28.
export const GREEK_FALLBACK = { stopsPerDay: 73, serviceMin: 6.2, interStopKm: 1.26, depotKm: 24.8, stopKgMedian: 3.4 };

const b = (key, label, def, src, extra = {}) => ({ key, label, type: 'bool', def, src, ...extra });
const n = (key, label, unit, def, min, max, step, src, extra = {}) => ({ key, label, type: 'num', unit, def, min, max, step, src, ...extra });
const s = (key, label, def, options, src, extra = {}) => ({ key, label, type: 'select', def, options, src, ...extra });

// physics: parameter má zmysel len na stránkach s rozmermi a hmotnosťami.
// times: len na stránkach, kde objednávky majú čas prijatia.
// over: predvolené hodnoty konkrétnej stránky (napr. pult v pekárni), { kľúč: [hodnota, zdroj] }.
export function scenarioSchema(greek = GREEK_FALLBACK, over = {}) {
  return applyOver(baseSchema(greek), over);
}
function applyOver(schema, over) {
  return schema.map(g => ({ ...g, items: g.items.map(it => (over[it.key] ? { ...it, def: over[it.key][0], src: `${over[it.key][1]} (Pôvodná hodnota: ${it.def}.)` } : it)) }));
}
function baseSchema(greek) {
  return [
    { id: 'general', label: 'Všeobecné', items: [
      n('seed', 'Náhodné semienko', '', 1, 1, 9999, 1, 'Mení náhodné zložky (oneskorenia dodávateľov, chyby v evidencii, syntetický dopyt). Rovnaké semienko = rovnaký výsledok. Viac semienok = viac opakovaní pre analýzu citlivosti.'),
    ] },
    // Dnešná prax skladu = pravidlá režimu bez AI (a pravidlový plán v režimoch s AI). Predvolené hodnoty = pôvodné správanie labu.
    { id: 'practice', label: 'Dnešná prax (základ bez AI)', items: [
      s('basePicking', 'Vychystávanie', 'single', [['single', 'jedna objednávka na jazdu'], ['batch', 'dávky po N objednávkach v poradí'], ['proximity', 'dávky podľa spoločných uličiek (seed batching)']],
        'Ako sa dnes skladajú jazdy bez AI. Dávkovanie podľa spoločných uličiek je klasická heuristika (seed batching, de Koster a kol. 1999).'),
      n('baseBatchSize', 'Veľkosť dávky (pri dávkach po N)', 'obj.', 4, 2, 30, 1, 'Predpoklad: počet objednávok na jeden vozík pri jednoduchom dávkovaní; obmedzuje aj kapacita vozíka.'),
      s('baseRouting', 'Trasa vychystávania', 'sShape', [['sShape', 'S-trasa (prechod celou uličkou)'], ['largestGap', 'najväčšia medzera (largest gap)'], ['optimised', 'optimalizovaná vo WMS (najbližší sused + 2-opt)']],
        'Trasovacie heuristiky podľa Hall 1993 / Roodbergen a de Koster 2001 pre sklad s prednou a zadnou priečnou uličkou.'),
      s('baseSlotting', 'Rozmiestnenie tovaru', 'abc', [['abc', 'statické ABC (raz na začiatku)'], ['periodic', 'ABC prepočítané každé 4 týždne'], ['none', 'bez pravidla (podľa kódu)']],
        'Periodické ABC: každé 4 týždne podľa vychystaní za posledných 28 dní; každý presun stojí čas presunu.'),
      s('baseReplen', 'Doobjednávanie', 'fixedRop', [['fixedRop', 'pevný bod objednávky'], ['periodic', 'bod objednávky prepočítaný týždenne z priemeru 28 dní']],
        'Pevný bod = priemerný dopyt x (dodacia lehota + poistné dni). Periodický bod používa rovnaký vzorec s kĺzavým priemerom posledných 28 dní (bez predpovede).'),
      s('basePallet', 'Paletizácia', 'perOrder', [['perOrder', 'každá objednávka na vlastnú paletu'], ['byDest', 'zlučovanie podľa cieľa a dňa (pravidlo)']],
        'Pravidlové zlučovanie podľa cieľa a dňa, len geometria (bez ohľadu na nosnosť a krehkosť, ktoré zohľadňuje AI).'),
    ] },
    { id: 'labour', label: 'Sklad a ľudia', items: [
      n('walkSpeed', 'Rýchlosť chôdze s vozíkom', 'm/s', C.walkSpeed.mps, 0.3, 2, 0.05, C.walkSpeed.src),
      n('tripSetupS', 'Príprava jednej jazdy', 's', C.tripSetupS.v, 0, 600, 5, C.tripSetupS.src),
      n('pickBaseS', 'Čas na riadok', 's', C.pickTime.baseS, 0, 60, 0.5, C.pickTime.src),
      n('pickPerUnitS', 'Čas na kus (bez fyziky)', 's', C.pickTime.perUnitS, 0, 10, 0.1, C.pickTime.src),
      n('pickPerCaseS', 'Čas na kartón', 's', C.pickTime.perCaseS, 0, 60, 0.5, C.pickTime.src, { physics: true }),
      n('pickPerKgS', 'Čas na kg kartónu', 's/kg', C.pickTime.perKgS, 0, 5, 0.05, C.pickTime.src, { physics: true }),
      n('sortPerLine', 'Triedenie na riadok pri dávkovaní', 's', C.sortS.perLine, 0, 60, 0.5, C.sortS.src),
      n('relocationS', 'Presun jednej SKU na nové miesto', 's', C.relocationS.v, 0, 1800, 10, C.relocationS.src),
      n('cartLines', 'Kapacita vozíka: riadky', 'riadky', C.cart.lines, 1, 200, 1, C.cart.src),
      n('cartVolM3', 'Kapacita vozíka: objem', 'm3', C.cart.volM3, 0.1, 10, 0.1, C.cart.src, { physics: true }),
      n('cartKg', 'Kapacita vozíka: hmotnosť', 'kg', C.cart.kg, 20, 2000, 10, C.cart.src, { physics: true }),
      n('productiveH', 'Produktívne hodiny na zmenu', 'h', C.shift.productiveH, 1, 12, 0.25, C.shift.src),
      n('maxOtPerDayH', 'Max. nadčas na deň', 'h', C.shift.maxOtPerDayH, 0, 6, 0.5, C.shift.src),
      n('weeklyCapH', 'Týždenný limit hodín', 'h', C.shift.weeklyCapH, 20, 60, 1, C.shift.src),
    ] },
    { id: 'stock', label: 'Zásoby a doobjednávanie', items: [
      n('backorderCancelDays', 'Zrušenie nevybaveného riadku po', 'dni', C.backorderCancelDays.v, 1, 120, 1, C.backorderCancelDays.src),
      n('initialCoverDays', 'Počiatočná zásoba', 'dni dopytu', C.initialCoverDays.v, 0, 180, 1, C.initialCoverDays.src),
      n('baselineSafetyDays', 'Poistná zásoba základu', 'dni', C.baselineSafetyDays.v, 0, 90, 1, C.baselineSafetyDays.src),
      n('orderCoverDays', 'Veľkosť objednávky u dodávateľa', 'dni dopytu', C.orderCoverDays.v, 1, 180, 1, C.orderCoverDays.src),
    ] },
    { id: 'review', label: 'Dohľad človeka (B1)', items: [
      s('reviewOrder', 'Poradie posudzovania návrhov', 'impact', [['impact', 'od najväčšieho dopadu'], ['oldest', 'od najstaršieho'], ['random', 'náhodne']],
        'Doteraz: od najväčšieho dopadu (ergonomické presuny prednostne). Ostatné poradia slúžia na porovnanie, koľko prínosu zachráni dobré triedenie.'),
      n('ropS', 'Posúdenie bodu objednávky', 's', C.review.ropS, 1, 600, 1, C.review.src),
      n('slotS', 'Posúdenie presunu SKU', 's', C.review.slotS, 1, 600, 1, C.review.src),
      n('waveS', 'Posúdenie denného plánu jázd', 's', C.review.waveS, 0, 3600, 10, C.review.src),
      n('palletS', 'Posúdenie denného plánu paliet', 's', C.review.palletS, 0, 3600, 10, C.review.src, { physics: true }),
      n('expireWorkdays', 'Návrh prepadne po', 'prac. dní', C.review.expireWorkdays, 1, 60, 1, C.review.src),
      n('minRopChangePct', 'AI navrhuje zmenu bodu objednávky od', '%', C.aiGuardrails.minRopChange * 100, 0, 200, 1, C.aiGuardrails.src),
      n('ropMaxRatio', 'Vedúci zamietne bod objednávky mimo', 'x základu', C.aiGuardrails.ropMaxRatio, 1.1, 20, 0.1, C.aiGuardrails.src),
      n('slotMovesPct', 'Týždenný limit presunov', '% SKU', C.aiGuardrails.slotMovesPctPerWeek * 100, 0, 100, 0.5, C.aiGuardrails.src),
      n('autoApprovePct', 'Automaticky schváliť malé zmeny bodu objednávky do', '%', 0, 0, 100, 1,
        'Odstupňované schvaľovanie: zmeny bodu objednávky do tohto % uplatní systém sám (v hraniciach a so záznamom), človek posudzuje len väčšie. 0 = vypnuté (všetko posudzuje človek). Pozor: znižuje rozsah ľudského dohľadu (AI Act čl. 14).'),
      n('supTimeCvPct', 'Rozptyl času na posúdenie jedného návrhu', '±%', 0, 0, 90, 5,
        'Predpoklad autora: čas na jeden návrh nie je konštantný, ale náhodne kolíše rovnomerne v rozsahu ±X % okolo priemeru (0 = pevný čas).'),
      n('supRejectPct', 'Podiel návrhov, ktoré vedúci zamietne z vlastného úsudku', '%', 0, 0, 80, 1,
        'Predpoklad autora: vedúci s miestnou znalosťou zamietne časť návrhov aj vtedy, keď spĺňajú pevné hranice (opatrnosť, známa akcia, obmedzenie dodávateľa).'),
      n('supErrorPct', 'Miera omylu vedúceho (schváli zlý / zamietne dobrý návrh)', '%', 0, 0, 50, 1,
        'Predpoklad autora: s touto pravdepodobnosťou sa vedúci pomýli a otočí rozhodnutie pevných pravidiel (omylom schváli návrh mimo hraníc alebo zamietne dobrý návrh).'),
      n('supAbsencePct', 'Podiel pracovných dní, keď vedúci chýba', '%', 0, 0, 50, 1,
        'Predpoklad autora: dovolenka, PN, porady mimo skladu. V deň neprítomnosti návrhy čakajú (a môžu prepadnúť) a denné plány idú podľa pravidiel bez AI.'),
      n('supFatiguePct', 'Spomalenie vedúceho na konci denného rozpočtu', '%', 0, 0, 100, 5,
        'Predpoklad autora: únava z posudzovania – na konci denného času na schvaľovanie trvá každý návrh o X % dlhšie ako na začiatku.'),
    ] },
    { id: 'ai', label: 'Zložky AI (B7: ktorá časť pomáha)', items: [
      b('aiForecast', 'Body objednávky z predpovede', true, 'Vypnutím zostane pri bode objednávky základné pravidlo; ostatné zložky AI bežia ďalej. Takto sa oddelí prínos jednotlivých zložiek (ablačný pokus).'),
      b('aiSlotting', 'Dynamický slotting', true, 'Vypnuté = statické ABC aj v režimoch AI.'),
      b('aiBatching', 'Dávkovanie objednávok', true, 'Vypnuté = jedna objednávka na jazdu aj s AI trasou. Spolu s „Trasovanie“ dáva pokus 2 x 2 (dávkovanie x trasovanie).'),
      b('aiRouting', 'Trasovanie (najbližší sused + 2-opt)', true, 'Vypnuté = S-trasa aj pri dávkach.'),
      b('aiPalletizing', 'Paletizácia s obmedzeniami', true, 'Vypnuté = geometrická paletizácia aj v režimoch AI.', { physics: true }),
    ] },
    { id: 'pallet', label: 'Palety a kamióny', physics: true, items: [
      n('fragileLoadShare', 'Krehký kartón unesie', '% max. zaťaženia', 50, 0, 100, 5, 'Článok MixedPalletBoxes: obmedziť ťažké náklady na krehkých položkách. Prvá verzia s 0 % (nič navrch) dávala +93 % paliet (Session 2).'),
      n('palletMaxH', 'Max. výška nákladu palety', 'cm', C.pallet.maxH, 40, 200, 5, C.pallet.src),
      n('palletMaxKg', 'Max. hmotnosť palety', 'kg', C.pallet.maxKg, 200, 2500, 50, C.pallet.src),
      n('truckPallets', 'Kamión: palety', 'palety', C.truck.pallets, 1, 40, 1, C.truck.src),
      n('truckPayloadKg', 'Kamión: užitočné zaťaženie', 'kg', C.truck.payloadKg, 500, 30000, 500, C.truck.src),
    ] },
    { id: 'co2', label: 'Emisie CO2 (B4)', physics: true, items: [
      s('co2Preset', 'Emisný faktor', 'glec-wtw', [['glec-wtw', 'GLEC v3.1, návesová súprava < 34 t, well-to-wheel: 0,124 kg/tkm'], ['glec-ttw', 'GLEC v3.0, to isté, tank-to-wheel: 0,089 kg/tkm'], ['old', 'Pôvodná ilustračná hodnota: 0,062 kg/tkm'], ['custom', 'Vlastná hodnota']],
        'GLEC Framework (metodika podľa ISO 14083, ktorú vyžaduje CountEmissionsEU), cez databázu Climatiq. Faktor zahŕňa priemerné vyťaženie a prázdne jazdy. Well-to-wheel počíta aj výrobu paliva.'),
      n('co2Custom', 'Vlastný faktor', 'kg CO2e/tkm', 0.1, 0, 2, 0.001, 'Použije sa pri voľbe „Vlastná hodnota“.'),
    ] },
    { id: 'multidrop', label: 'Rozvoz s viacerými zastávkami (B2)', physics: true, dest: true, items: [
      b('multiDrop', 'Zapnúť rozvozové trasy', false, 'Objednávky toho istého cieľa a dňa sa delia na trasy s viacerými zastávkami. Ak je tovar pre skoršiu zastávku pod tovarom pre neskoršiu, vodič musí kartóny preložiť.'),
      n('stopsPerRoute', 'Zastávky na trasu', 'zastávky', 8, 2, 40, 1, `Predpoklad. Grécka 3PL firma (reálne dáta) mala ${greek.stopsPerDay} zastávok denne, počet vozidiel neuvádza.`),
      n('interStopKm', 'Vzdialenosť medzi zastávkami', 'km', Math.round(greek.interStopKm * 100) / 100, 0, 100, 0.05, `Reálne dáta gréckej 3PL firmy (Attika, 9 dní): priemerná vzdialenosť k najbližšej ďalšej zastávke ${greek.interStopKm.toFixed(2)} km.`),
      n('serviceMin', 'Obsluha jednej zastávky', 'min', Math.round(greek.serviceMin * 10) / 10, 0, 60, 0.5, `Reálne dáta gréckej 3PL firmy: priemerný čas obsluhy zastávky ${greek.serviceMin.toFixed(1)} min (4, 8 alebo 12 min).`),
      n('rehandleS', 'Preloženie jedného kartónu', 's', 20, 0, 300, 1, 'Predpoklad: zložiť a znova naložiť kartón, ktorý blokuje tovar pre aktuálnu zastávku.'),
      s('routeLayering', 'AI ukladanie pre trasu', 'lifo', [['lifo', 'tovar pre poslednú zastávku dospodu (LIFO)'], ['separate', 'každá zastávka na vlastnej palete'], ['ignore', 'neriešiť poradie zastávok']],
        'Vrstvenie podľa trasy je známy problém 3PL (Cannas et al. 2024, cez Prataviera 2026). Konflikt: LIFO môže dať ťažký kartón navrch.'),
    ] },
    { id: 'rack', label: 'Nosnosť regálov (B3)', physics: true, items: [
      b('rackEnabled', 'Zapnúť kontrolu nosnosti', false, 'EN 15635: zaťaženie musí byť v medziach nosnosti uvedenej na štítku regálu. Dátové súbory nosnosť neobsahujú, preto je to nastavenie.'),
      n('rackCapL1', 'Nosnosť úrovne 1 (pri zemi)', 'kg', 1500, 50, 5000, 50, 'Predpoklad. Referencia: nosník paletového regálu 950 mm unesie 1 500 kg na pár (katalóg Kaiser+Kraft); nosnosť závisí od profilu a dĺžky nosníka (EN 15512).'),
      n('rackCapL2', 'Nosnosť úrovne 2', 'kg', 500, 50, 5000, 50, 'Predpoklad: policový regál na kartóny. Nastavte podľa štítku regálu.'),
      n('rackCapL3', 'Nosnosť úrovne 3', 'kg', 400, 50, 5000, 50, 'Predpoklad: horné úrovne bývajú slabšie. Nastavte podľa štítku regálu.'),
      n('rackCapL4', 'Nosnosť úrovne 4', 'kg', 300, 50, 5000, 50, 'Predpoklad. Nastavte podľa štítku regálu.'),
      n('faceM3', 'Objem jedného miesta (vychystávací čelný priestor)', 'm3', 0.8, 0.05, 5, 0.05, 'Predpoklad: pole 1,3 m x hĺbka 0,8 m x výška 0,75 m. Viac kartónov sa nezmestí; zvyšok je v rezerve.'),
      b('aiRackAware', 'AI rešpektuje nosnosť pri slottingu', true, 'AI nedá SKU na úroveň, ktorú by jeho plné miesto preťažilo. Základ nosnosť nepozná.'),
    ] },
    { id: 'inv', label: 'Nepresná evidencia zásob (B5)', items: [
      b('invEnabled', 'Zapnúť chyby v evidencii', false, 'Stav v systéme sa rozchádza s fyzickým stavom (krádeže, poškodenie, chyby pri vychystaní a príjme). Chyba sa prejaví, keď chce vychystávač vziať tovar, ktorý fyzicky nie je.'),
      n('errPerSkuMonth', 'Chyby bez pohybu', 'na SKU za mesiac', 0.2, 0, 10, 0.05, 'Predpoklad (krádež, poškodenie, zlý príjem). Kalibrujte tak, aby ukazovateľ „SKU s nepresným stavom“ sedel s cieľom (ECR: ~60 % SKU v 7 európskych reťazcoch).'),
      n('errPer100Lines', 'Chyby z vychystávania', 'na 100 riadkov', 1, 0, 20, 0.1, 'Predpoklad: nepresnosť rastie s počtom pohybov (ECR: väčšia pri rýchloobrátkových položkách).'),
      n('errMeanUnits', 'Priemerná veľkosť chyby', 'ks', 6, 1, 100, 0.5, 'Štúdia ECR (7 európskych reťazcov, ~1 mil. SKU): priemerná odchýlka +6,6 / -6,0 ks.'),
      n('errShrinkPct', 'Podiel chýb s menším fyzickým stavom', '%', 50, 0, 100, 5, 'Predpoklad: ECR uvádza odchýlky oboma smermi podobnej veľkosti.'),
      n('countsPerDay', 'Inventúrne kontroly za deň', 'miesta', 20, 0, 1000, 1, 'Predpoklad: koľko miest stihne skupina prepočítať za pracovný deň (čas sa odpočíta z vychystávania).'),
      n('countS', 'Čas jednej kontroly', 's', 120, 10, 1800, 10, 'Predpoklad: 2 min na prepočítanie jedného miesta.'),
      s('countPolicyBase', 'Výber miest na kontrolu v základe', 'abc', [['none', 'žiadne kontroly'], ['random', 'náhodne'], ['abc', 'ABC: A častejšie']], 'Bežná prax: cyklická inventúra podľa ABC.'),
      b('aiCycleCount', 'AI vyberá miesta podľa rizika', true, 'AI odhadne riziko chyby z počtu pohybov, dní od poslednej kontroly a nedávnych výpadkov a kontroluje najrizikovejšie miesta.'),
    ] },
    { id: 'cutoff', label: 'Uzávierka a meškajúce objednávky (B6)', times: true, items: [
      b('cutoffEnabled', 'Zapnúť uzávierku expedície', false, 'Objednávka prijatá pred uzávierkou sa má expedovať v ten pracovný deň, po uzávierke nasledujúci pracovný deň. Meria sa podiel včas expedovaných objednávok.'),
      n('cutoffHour', 'Uzávierka', 'hod.', 14, 0, 23.5, 0.5, 'Predpoklad: typický čas uzávierky expedície (napr. 14:00). Online Retail II má presný čas každej objednávky.'),
      b('aiLateRisk', 'AI predpovedá meškanie (strojové učenie)', true, 'Logistická regresia sa učí z už vybavených objednávok (počet riadkov, kusov, uličiek, veľkosť nevybavenej práce, deň v týždni, hodina) a rizikové objednávky so splatnosťou dnes posunie dopredu. Inšpirované Aloini et al. 2025 (AdaBoost, -45,7 % času cyklu). Presnosť (AUC) sa uvádza oddelene.'),
    ] },
    // Revízia 2026-11-24 (WMS_Lab_fix_list): spravodlivé porovnanie AI s dobrou praxou. Predvolené = pôvodné správanie labu;
    // verzia pre firmy ich zapína (web/company.js COMPANY_SC).
    { id: 'fair', label: 'Spravodlivé porovnanie (revízia 2026-11)', items: [
      s('aiFallback', 'Pravidlo, keď AI nerozhoduje (vypnutá zložka, zamietnutý alebo prepadnutý návrh)', 'today', [['today', 'dnešná prax firmy (pôvodné správanie)'], ['best', 'dobrá prax bez AI']],
        'A1: AI sa porovnáva s dobrou praxou, preto keď nerozhoduje, má platiť pravidlo dobrej praxe (týždenný bod objednávky, ABC každé 4 týždne, najväčšia medzera, dávky podľa uličiek, palety podľa cieľa). Hranice návrhov sa potom merajú od tohto pravidla.'),
      b('aiFromPeriodStart', 'AI rozhoduje až od začiatku meraného obdobia', false, 'A4/A9: počas zábehu bežia vo všetkých režimoch pravidlá; prvé presuny AI a skúšobné obdobie tieňa padnú do meraného obdobia, takže ich cena je vidieť.'),
      b('sameStart', 'Všetky režimy začínajú s rovnakým rozmiestnením', false, 'A4: AI nedostane úvodné prerozmiestnenie zadarmo; každý jej presun stojí čas presunu a podlieha týždennému limitu.'),
      b('autoGuardrails', 'Rovnaké technické hranice aj pre samotnú AI', false, 'A3: hranice bodu objednávky, minimálna zmena a týždenný limit presunov platia aj v režime „AI sama“; rozdiel oproti „AI + WMS“ je potom len človek.'),
      b('bestSsSigma', 'Dobrá prax: poistná zásoba rovnakým vzorcom ako AI', false, 'Revízia 2026-11-25: týždenný bod objednávky dobrej praxe = priemer 28 dní × lehota + z × σ (28 dní) × √lehota, teda rovnaký cieľ služby ako AI. Rozdiel zásob AI oproti dobrej praxi potom pochádza len z predpovede. Vypnuté = pôvodné dni poistnej zásoby.'),
      b('bestConstrained', 'Dobrá prax: palety s nosnosťou a ťažké kartóny nie nad ramená', false, 'Revízia 2026-11-25: pravidlový WMS vie skladať palety podľa nosnosti a krehkosti a nedávať ťažké kartóny nad výšku ramien. S týmto prepínačom to robí aj dobrá prax (a záloha AI), takže AI nezískava body za porovnanie so slabým pravidlom.'),
      b('aiSsCap', 'Poistná zásoba AI najviac ako pri pravidle', true, 'Pôvodné správanie: poistná zásoba z predpovede AI (z·σ·√L) je zhora obmedzená poistnou zásobou pravidla (denný dopyt × dni poistnej zásoby). Revízia 2026-11-25: vo verzii pre firmy vypnuté, lebo strop AI jednostranne znevýhodňoval pri službe.'),
      b('abcHysteresis', 'Periodické ABC s hysterézou', false, 'A5: SKU sa presunie, len ak zmenila triedu v dvoch prepočtoch po sebe a očakávaná úspora chôdze prevýši prácu na presun.'),
      n('abcMaxMovePct', 'Periodické ABC: najviac presunov na jeden prepočet', '% SKU', 100, 0, 100, 1, 'Predpoklad autora: strop presunov na jeden 4-týždňový prepočet (100 = bez stropu).'),
      n('seasonMinYears', 'Ročná sezónnosť v predpovedi len pri histórii aspoň', 'roky', 0, 0, 5, 1, 'A10: ročný sezónny pomer sa dá odhadnúť len z viacerých ročných cyklov (Hyndman & Athanasopoulos 2021); pri kratšej histórii sa použije len úroveň dopytu. 0 = pôvodné správanie (sezóna od 1 roka).'),
      n('moveErrPct', 'Viac chýb pri vychystávaní po presune SKU', '%', 0, 0, 500, 5, 'Predpoklad autora: vychystávači sa učia nové miesto, preto chybovosť z vychystávania (modul B5) dočasne stúpne.'),
      n('moveErrDays', 'Trvanie vyššej chybovosti po presune', 'dni', 14, 1, 90, 1, 'Predpoklad autora.'),
      n('countPlanS', 'Posúdenie denného plánu inventúr', 's', 60, 0, 3600, 10, 'Predpoklad autora: v režime AI + WMS vedúci potvrdí zoznam miest na inventúru; bez potvrdenia platí pravidlo.'),
    ] },
    { id: 'fail', label: 'Zdroje chýb AI (A2)', items: [
      n('aiErrPct', 'Kvalita predpovede AI oproti metóde z literatúry', '%', 0, -90, 200, 5, 'Prah pripravenosti. 0 = AI predpovedá ako metóda z literatúry (úroveň 28/84 dní, sezónnosť pri dostatočnej histórii). Kladná hodnota = lognormálny šum navyše so σ v % (horší model). Záporná hodnota = AI odstráni daný podiel chyby (predpoveď sa zmieša so skutočným budúcim dopytom; len na nastavenie presnosti). Platí aj bez ostatných zdrojov chýb.'),
      b('failEnabled', 'Zapnúť zdroje chýb AI', false, 'A2: AI môže navrhnúť škodlivú zmenu aj v rámci hraníc. Bez toho by dohľad človeka nemohol nikdy pomôcť. Všetky miery sú predpoklady autora; 0 = zdroj vypnutý.'),
      n('shockPerSkuYear', 'Jednorazové výkyvy dopytu (akcia, veľká objednávka)', 'na SKU za rok', 4, 0, 52, 0.5, 'Predpoklad autora. Výkyv je skutočný dopyt (platí pre všetky režimy); AI z neho chybne usúdi trvalý rast, vedúci vie, že išlo o jednorazovú akciu.'),
      n('shockMult', 'Veľkosť výkyvu', 'x týždenný dopyt', 3, 0.5, 20, 0.5, 'Predpoklad autora.'),
      n('breakPerSkuYear', 'Trvalý zlom dopytu (stratený zákazník)', 'na SKU za rok', 0.1, 0, 2, 0.05, 'Predpoklad autora: od náhodného dňa časť riadkov SKU zmizne (platí pre všetky režimy).'),
      n('breakDropPct', 'Pokles dopytu po zlome', '%', 50, 0, 100, 5, 'Predpoklad autora.'),
      n('coldStartDays', 'Krátka história (nová SKU) do', 'dni', 56, 0, 365, 1, 'Predpoklad autora: pri SKU s kratšou históriou má predpoveď AI väčšiu chybu.'),
      n('coldStartErrPct', 'Chyba predpovede pri krátkej histórii', '% (σ)', 40, 0, 200, 5, 'Predpoklad autora: lognormálna chyba úrovne predpovede.'),
      n('badDataPct', 'Dni s chybnými vstupnými údajmi', '% dní', 1, 0, 50, 0.5, 'Predpoklad autora: zlá merná jednotka, zdvojené objednávky, chýbajúce dni v prenose do AI.'),
      n('badDataSkuPct', 'Podiel SKU zasiahnutých chybou údajov', '% SKU', 10, 0, 100, 1, 'Predpoklad autora.'),
      n('driftPctPerMonth', 'Zhoršovanie modelu bez preučenia', '% za mesiac', 2, 0, 20, 0.5, 'Predpoklad autora: systematická odchýlka predpovede rastie s časom od nasadenia (posun dopytu, concept drift).'),
      n('outagePct', 'Výpadky systému AI', '% prac. dní', 0.5, 0, 50, 0.5, 'Predpoklad autora: v deň výpadku platia pravidlá.'),
      n('supCatchPct', 'Vedúci odhalí chybný návrh (malá zmena)', '%', 50, 0, 100, 5, 'Predpoklad autora: pravdepodobnosť, že vedúci spozná škodlivý návrh; rastie s veľkosťou zmeny.'),
      n('supCatchLargePct', 'Vedúci odhalí chybný návrh (zmena o 100 % a viac)', '%', 90, 0, 100, 5, 'Predpoklad autora.'),
    ] },
    { id: 'ship', label: 'Balíky a vozidlá (A6, A7)', physics: true, items: [
      b('parcelEnabled', 'Malé objednávky ako balík (nie na palete)', false, 'A6: malá objednávka (priemerne ~3 riadky) nepotrebuje vlastnú EUR paletu.'),
      n('parcelMaxM3', 'Balík najviac', 'm3', 0.25, 0.01, 2, 0.01, 'Predpoklad autora; nastavte podľa svojho dopravcu.'),
      n('parcelMaxKg', 'Balík najviac', 'kg', 30, 1, 100, 1, 'Predpoklad autora; bežný limit balíkových dopravcov je okolo 30 kg na kus.'),
      s('co2Method', 'Výpočet emisií z dopravy', 'tkm', [['tkm', 'tonokilometre x priemerný faktor (pôvodný)'], ['vehicle', 'typ vozidla podľa nákladu, spotreba podľa vyťaženia']],
        'A7: priemerný faktor na tkm predpokladá bežné vyťaženie; pri ľahkých zásielkach dáva takmer nulové emisie. Výpočet podľa vozidla: spotreba prázdneho a plného vozidla, lineárne podľa hmotnosti nákladu, x emisný faktor nafty (well-to-wheel, EN 16258).'),
      b('fleetVan', 'Vozidlo: dodávka 3,5 t', true, 'Predpoklad autora: 3 palety, 1 100 kg, 9–11 l/100 km.'),
      b('fleet75', 'Vozidlo: nákladné 7,5 t', true, 'Predpoklad autora: 15 paliet, 2 800 kg, 17–21 l/100 km.'),
      b('fleet12', 'Vozidlo: nákladné 12 t', true, 'Predpoklad autora: 18 paliet, 5 500 kg, 20–26 l/100 km.'),
      b('fleetSemi', 'Vozidlo: návesová súprava 40 t', true, 'Predpoklad autora: 33 paliet, 24 000 kg, 22–33 l/100 km.'),
      b('co2Return', 'Započítať prázdnu cestu späť', true, 'Vlastné vozidlo sa vracia do skladu prázdne.'),
    ] },
    { id: 'shadow', label: 'Tieňový režim (B8)', items: [
      n('shadowDays', 'Skúšobné obdobie', 'prac. dní', 20, 1, 250, 1, 'Režim „AI v tieni“: AI beží potichu vedľa pravidiel a len zapisuje, čo by urobila. Každá zložka sa zapne, až keď počas tohto obdobia preukáže zlepšenie.'),
      n('shadowMinGainPct', 'Požadované zlepšenie', '%', 2, 0, 50, 0.5, 'O koľko musí byť AI lepšia (odhad času jázd, presnosť predpovede, porušenia paliet), aby sa zložka zapla.'),
      s('shadowBench', 'Tieň porovnáva predpoveď AI s', 'naive', [['naive', 'priemerom histórie pred obdobím (pôvodné)'], ['rule', 'pravidlom, ktoré AI nahrádza (priemer 28 dní, dobrá prax)']], 'Zložka „Predpoveď a rozmiestnenie“ sa zapne, len ak je AI presnejšia ako toto porovnanie. Spravodlivé je pravidlo, ktoré by inak platilo; priemer histórie je slabé porovnanie a zapína aj AI, ktorá dobrú prax neprekoná.'),
      b('shadowCostGate', 'Tieň zapína zložku aj podľa nákladov', false, 'Revízia 2026-11-25: presnosť nestačí. Predpoveď sa zapne, len ak je presnejšia AJ bez väčšieho systematického skreslenia ako porovnanie; dávky a trasy, len ak ušetrené hodiny (pri platených zmenách len nadčasy) prevýšia čas vedúceho na schvaľovanie plánov. Vypnuté = pôvodné pravidlo.'),
      n('shadowSupRatio', 'Hodina vedúceho / hodina skladníka (pre tieň)', 'x', 1.5, 0.1, 10, 0.1, 'Predpoklad autora, ak firma nezadá mzdy; verzia pre firmy berie pomer zo zadaných miezd.'),
      n('shadowHoldPct', 'Náklad držania zásob (pre tieň)', '% za rok', 0, 0, 100, 1, 'Ak je > 0, tieň ocení body objednávky AI aj pravidla na skutočnom dopyte počas dodacej lehoty: prebytok x držanie, nedostatok x cena čakania. 0 = bez tohto ocenenia.'),
      n('shadowDelayPct', 'Cena čakania riadku (pre tieň)', '% hodnoty za deň', 2, 0, 50, 0.1, 'Ako náklad meškania v peniazoch (A8).'),
      n('shadowSupWage', 'Mzda vedúceho (pre tieň)', '€/h', 0, 0, 1000, 1, 'Interné: mzda vedúceho v € za hodinu, ak ju firma zadala (na ocenenie času schvaľovania bodov objednávky). 0 = neoceňuje sa.'),
      b('shadowLabourFixed', 'Práca ako platené zmeny (pre tieň)', true, 'Pri platených zmenách ušetrená chôdza šetrí peniaze len cez nadčasy.'),
      n('shadowOtFactor', 'Nadčasová hodina / bežná hodina (pre tieň)', 'x', 1.25, 1, 3, 0.05, 'Verzia pre firmy berie príplatok zo zadaných údajov.'),
      s('shadowThen', 'Po zapnutí rozhoduje', 'hitl', [['hitl', 'AI + schválenie človekom'], ['auto', 'AI sama']], 'Čo nasleduje po úspešnom overení.'),
    ] },
    { id: 'fatigue', label: 'Únava a rozdelenie práce (B9)', items: [
      b('fatigueEnabled', 'Zapnúť model únavy', false, 'Vychystávanie sa s odpracovanými hodinami spomaľuje a prestávka únavu čiastočne zníži. Najmenej istý model v simulátore: stojí na predpokladoch, výsledky treba tak aj uvádzať.'),
      n('fatiguePctPerHour', 'Spomalenie za hodinu práce', '%', 3, 0, 20, 0.5, 'Predpoklad. Literatúra modeluje únavu ako funkciu odpracovaného času (Giacomelli et al. 2025: o 1 % dlhší normočas = v ich simulácii o 10 % menej únavy).'),
      n('breakAfterH', 'Prestávka po', 'h', 6, 1, 12, 0.5, 'Zákonník práce § 91 a smernica 2003/88/ES: prestávka pri zmene nad 6 h.'),
      n('breakMin', 'Dĺžka prestávky', 'min', 30, 0, 120, 5, 'Zákonník práce § 91: najmenej 30 min pri zmene nad 6 h.'),
      n('recoveryPct', 'Prestávka zníži únavu o', '%', 50, 0, 100, 5, 'Predpoklad.'),
      n('paceCapPct', 'AI plánuje najviac', '% zmeny', 100, 50, 100, 5, 'Strop tempa: AI neplánuje viac práce, ako toto % produktívneho času (100 = bez stropu). EU-OSHA: práca riadená AI zvyšuje tlak na tempo.'),
      b('aiFairness', 'AI rozdeľuje jazdy spravodlivo', true, 'AI pridelí jazdu vychystávačovi s najmenšou záťažou (čas + zdvihnuté kg); základ dáva jazdu tomu, kto je skôr voľný. Vychystávači sú len anonymné čísla na jeden deň (bez profilovania, GDPR).'),
    ] },
  ];
}

const CO2 = { 'glec-wtw': 0.124, 'glec-ttw': 0.089, old: 0.062 };

// Predvolené hodnoty a kontrola: z tela požiadavky vezme len známe kľúče v medziach.
export function resolveScenario(input = {}, greek, over = {}) {
  const out = {};
  for (const g of scenarioSchema(greek, over)) for (const it of g.items) {
    const v = input[it.key];
    if (it.type === 'bool') out[it.key] = v === undefined ? it.def : v === true || v === 'true' || v === 1;
    else if (it.type === 'select') out[it.key] = it.options.some(o => o[0] === v) ? v : it.def;
    else { const x = Number(v); out[it.key] = v === undefined || v === '' || !isFinite(x) ? it.def : Math.min(it.max, Math.max(it.min, x)); }
  }
  out.co2Factor = out.co2Preset === 'custom' ? out.co2Custom : CO2[out.co2Preset];
  return out;
}

// Zmeny oproti predvoleným hodnotám (na zobrazenie pri behu a v porovnaní).
export function scenarioDiff(sc, greek, over = {}) {
  const def = resolveScenario({}, greek, over);
  const diff = {};
  for (const k of Object.keys(sc)) if (k !== 'co2Factor' && JSON.stringify(sc[k]) !== JSON.stringify(def[k])) diff[k] = sc[k];
  return diff;
}

// ---------------- pravidlo prázdneho poľa (Diskusia 2, 2026-11-09) ----------------
// Každé nastavenie má rolu; prázdne pole znamená pre každú rolu niečo iné:
//   required  bez neho sa nedá spustiť (beh sa zablokuje: „Chýba: X“)
//   module    patrí k voliteľnému modulu; modul beží, len ak je zapnutý A všetky jeho vstupy sú zadané
//   lit       hodnota z literatúry smie ostať ako predvolená, ale ukazovatele, ktoré na nej stoja, sú „Odhad“
//   ablation  prepínač zložky AI (pokus), nie chýbajúci údaj
//   system    technické (semienko)
// Peniaze majú vlastný formulár bez predvolených hodnôt (company.js).
export const MODULES = {
  multiDrop: { label: 'B2 rozvoz', group: 'multidrop', inputs: ['stopsPerRoute', 'interStopKm', 'serviceMin', 'rehandleS', 'routeLayering'] },
  rackEnabled: { label: 'B3 nosnosť regálov', group: 'rack', inputs: ['rackCapL1', 'rackCapL2', 'rackCapL3', 'rackCapL4', 'faceM3'] },
  invEnabled: { label: 'B5 nepresná evidencia', group: 'inv', inputs: ['errPerSkuMonth', 'errPer100Lines', 'errMeanUnits', 'errShrinkPct', 'countsPerDay', 'countS', 'countPolicyBase'] },
  cutoffEnabled: { label: 'B6 uzávierka', group: 'cutoff', inputs: ['cutoffHour'] },
  fatigueEnabled: { label: 'B9 únava', group: 'fatigue', inputs: ['fatiguePctPerHour', 'breakAfterH', 'breakMin', 'recoveryPct', 'paceCapPct'] },
};
const REQUIRED = new Set(['productiveH', 'baselineSafetyDays', 'orderCoverDays']);
const SYSTEM = new Set(['seed']);
const moduleOf = new Map(Object.entries(MODULES).flatMap(([sw, m]) => m.inputs.map(k => [k, sw])));
export function roleOf(key, group) {
  if (SYSTEM.has(key)) return 'system';
  if (REQUIRED.has(key)) return 'required';
  if (MODULES[key] || moduleOf.has(key)) return 'module';
  if (group === 'ai' || key === 'aiRackAware' || key === 'aiCycleCount' || key === 'aiLateRisk' || key === 'aiFairness') return 'ablation';
  return 'lit';
}
export const moduleOfKey = (key) => moduleOf.get(key) || null;

// Ako resolveScenario, ale ku každej hodnote zapíše pôvod: user (zadal používateľ) | default (predvolená) a
// zoznam hodnôt, ktoré boli mimo rozsahu (neorezávajú sa potichu: volajúci ich musí ukázať alebo zablokovať).
export function resolveTracked(input = {}, greek, over = {}) {
  const sc = resolveScenario(input, greek, over);
  const origin = {}, outOfRange = [];
  for (const g of scenarioSchema(greek, over)) for (const it of g.items) {
    const v = input[it.key];
    const given = v !== undefined && v !== '' && v !== null && !(it.type === 'num' && !isFinite(Number(v)));
    origin[it.key] = given ? 'user' : 'default';
    if (given && it.type === 'num' && (Number(v) < it.min || Number(v) > it.max)) outOfRange.push({ key: it.key, label: it.label, value: Number(v), min: it.min, max: it.max });
  }
  return { sc, origin, outOfRange };
}

// Definície stránok, fyzikálne konštanty, katalóg predpisov a benchmarky z literatúry.
// Každá konštanta, ktorá je predpokladom, to uvádza; UI zobrazuje tieto poznámky.

export const SITES = {
  practical: {
    key: 'practical', port: 3101, label: 'Praktický simulátor', tagline: 'Reálne objednávky: Online Retail II',
    data: 'Online Retail II (UCI, reálne objednávky britského predajcu darčekového tovaru 2009-12-01 až 2011-12-09)',
    hasPhysics: false, hasPrices: true, hasDestinations: true, hasTimes: true, synthetic: false,
    dateMin: '2009-12-01', dateMax: '2011-12-09', minHistoryDays: 28,
    defaults: { from: '2011-09-05', to: '2011-12-09', pickers: 5 },
  },
  theoretical: {
    key: 'theoretical', port: 3102, label: 'Teoretický simulátor', tagline: 'Syntetické krabice: MixedPalletBoxes',
    data: 'Katalóg 500 krabíc MixedPalletBoxes (Daios & Kostavelis 2025) a náhodné denné zoznamy na vychystanie s 20/35/50/100 krabicami, ako ich generuje box_filter API z článku',
    hasPhysics: true, hasPrices: false, hasDestinations: false, synthetic: true,
    dateMin: '2020-01-01', dateMax: '2030-12-31', minHistoryDays: 0,
    defaults: { from: '2026-01-05', to: '2026-03-27', pickers: 3, listsPerDay: 12 },
  },
  mixed: {
    key: 'mixed', port: 3103, label: 'Zmiešaný simulátor', tagline: 'Reálne objednávky + syntetické kartóny',
    data: 'Objednávky Online Retail II; každá položka (SKU) sa expeduje v kartóne z katalógu 5 000 krabíc MixedPalletBoxes (párovanie podľa krehkosti a materiálu kategórie)',
    hasPhysics: true, hasPrices: true, hasDestinations: true, hasTimes: true, synthetic: false,
    dateMin: '2009-12-01', dateMax: '2011-12-09', minHistoryDays: 28,
    defaults: { from: '2011-09-05', to: '2011-12-09', pickers: 10 },
  },
  // ---- ďalšie dátové súbory (build-extra). Stránka sa spustí, len ak jej tabuľka existuje. ----
  micro: {
    key: 'micro', port: 3104, label: 'Mikro podnik', tagline: 'Francúzska pekáreň (Kaggle)', needs: 'bakery_lines', size: 'mikro',
    data: 'French Bakery Daily Sales (Kaggle, M. Gimbert): reálne bločky jednej francúzskej pekárne 2021-01 až 2022-09 s časom, položkou, množstvom a cenou v EUR',
    hasPhysics: false, hasPrices: true, hasDestinations: false, hasTimes: true, synthetic: false, currency: 'EUR',
    dateMin: '2021-01-02', dateMax: '2022-09-30', minHistoryDays: 28,
    defaults: { from: '2022-06-06', to: '2022-09-30', pickers: 2 },
    scDefaults: { tripSetupS: [10, 'Predpoklad pre pult pekárne: 10 s na zákazníka (žiadny vozík ani tlač zoznamu).'] },
    download: 'Stiahnite súbor z https://www.kaggle.com/datasets/matthieugimbert/french-bakery-daily-sales do D:/Obsidian/datasets/FrenchBakery/ a spustite npm run build-extra.',
  },
  retail: {
    key: 'retail', port: 3105, label: 'Veľkoobchod', tagline: 'Anonymný predajca, 2 032 produktov (Zenodo, CC0)', needs: 'retail_daily', size: 'stredný až veľký (odhad z objemu)',
    data: 'A Sales Dataset - Retail (Zenodo 19680571, CC0, autori z TU Dortmund a KIT): denné predaje 2 032 produktov 2012-12 až 2018-06, jednotky ks, m, m2, kg. Množstvá sú v zdroji anonymizované násobkom 3 996,17; simulátor ich delí späť. Objednávky sú poskladané z denných predajov (zdroj ich neobsahuje)',
    hasPhysics: false, hasPrices: false, hasDestinations: false, hasTimes: false, synthetic: false, synthOrders: 'daily',
    dateMin: '2012-12-01', dateMax: '2018-06-30', minHistoryDays: 28,
    defaults: { from: '2017-09-04', to: '2017-12-15', pickers: 12 }, linesPerOrder: 5,
  },
  large: {
    key: 'large', port: 3106, label: 'Veľký podnik', tagline: 'Rohlik, e-shop s potravinami (Kaggle)', needs: 'rohlik_daily', size: 'veľký',
    data: 'Rohlik Sales Forecasting Challenge v2 (Kaggle): denné predaje produktov v najväčšom sklade Rohlik Group (CZ/DE/AT/HU/RO) a počet objednávok za deň. Objednávky sú poskladané z denných predajov; simuluje sa vzorka objednávok',
    hasPhysics: false, hasPrices: true, hasDestinations: false, hasTimes: false, synthetic: false, synthOrders: 'daily', currency: 'CZK',
    dateMin: '2020-08-01', dateMax: '2024-06-02', minHistoryDays: 28, sample: 0.05, unitsPerLine: 1.5,
    defaults: { from: '2023-09-04', to: '2023-12-15', pickers: 15 },
    download: 'Stiahnite sales_train.csv a inventory.csv z https://www.kaggle.com/competitions/rohlik-sales-forecasting-challenge-v2/data do D:/Obsidian/datasets/Rohlik/ a spustite npm run build-extra.',
  },
  bedbpp: {
    key: 'bedbpp', port: 3107, label: 'Potravinové palety', tagline: 'Reálne objednávky s rozmermi a hmotnosťami (BED-BPP)', needs: 'bed_articles', size: null,
    data: 'BED-BPP (Kagerer et al. 2023, Univerzita Würzburg): 10 003 reálnych objednávok chladeného a mrazeného tovaru, 2 621 položiek s presnými rozmermi (mm) a hmotnosťou (kg). Objednávky nemajú dátum, preto sa rozdeľujú po zvolenom počte na pracovný deň a opakujú sa v cykle; každá objednávka je jedna predajňa',
    hasPhysics: true, hasPrices: false, hasDestinations: true, hasTimes: false, synthetic: true, synthOrders: 'uniform', countries: false,
    dateMin: '2020-01-01', dateMax: '2030-12-31', minHistoryDays: 0,
    defaults: { from: '2026-01-05', to: '2026-03-27', pickers: 6, listsPerDay: 40 },
  },
};

// Predpoklady pre položky BED-BPP: zdroj má rozmery a hmotnosť, ale nie nosnosť ani krehkosť.
export const BED_ASSUMPTIONS = {
  fragile: new Set(['confectionery', 'bakery products', 'fruit', 'egg products', 'ice cream']),
  loadFactor: { normal: 10, fragile: 4 }, minLoadKg: 20, leadDays: 2,
  src: 'Predpoklad pre BED-BPP: nosnosť kartónu = 10 x jeho hmotnosť (krehké skupiny 4 x), najmenej 20 kg; krehké sú cukrovinky, pečivo, ovocie, vajcia a zmrzlina; všetky kartóny sú stohovateľné; dodacia lehota 2 dni; teplotné zóny (chladené/mrazené) sa nemodelujú. Vzdialenosť do predajní = priemerná vzdialenosť depo-zákazník gréckej 3PL firmy.',
};

// Režimy behu. "hitl" = human in the loop: AI iba navrhuje, človek schvaľuje.
export const MODES = {
  baseline: { label: 'Základ', short: 'Základ', color: '--base' },
  hitl: { label: 'AI + schválenie človekom', short: 'AI + človek', color: '--ai' },
  auto: { label: 'AI autonómne (bez človeka)', short: 'AI autonómne', color: '--auto' },
  shadow: { label: 'AI v tieni (zapne sa po overení)', short: 'AI v tieni', color: '--shadow' },
  ai: { label: 'AI (staršia verzia)', short: 'AI (staršia)', color: '--auto' },
};

// Fyzikálne a prevádzkové konštanty. "src" hovorí, odkiaľ hodnota pochádza.
export const C = {
  layout: { baysPerSide: 20, bayWidth: 1.3, aisleSpacing: 3.5, crossAisle: 1.0, levels: 4,
    src: 'Predpoklad: regály na vychystávanie kartónov, 2 strany x 20 polí x 4 úrovne na uličku, výdajné miesto (depo) v ľavom prednom rohu.' },
  walkSpeed: { mps: 0.8, src: 'Predpoklad: chôdza s vychystávacím vozíkom 0,8 m/s.' },
  tripSetupS: { v: 60, src: 'Predpoklad: 60 s na jazdu (vziať vozík, vytlačiť zoznam, odovzdať).' },
  pickTime: { baseS: 6, perUnitS: 0.5, maxLineS: 120, perCaseS: 5, perKgS: 0.2,
    src: 'Predpoklad: 6 s na riadok + 0,5 s na kus (stránka s kusmi, max 120 s); 5 s + 0,2 s/kg na kartón (stránky s krabicami).' },
  sortS: { perLine: 4, src: 'Dávkovanie si vyžaduje triedenie na baliacom mieste (vedľajší efekt podľa Rad et al. 2025, cez zoznam literatúry): 4 s na riadok, predpoklad.' },
  cart: { lines: 30, volM3: 1.0, kg: 300, src: 'Predpoklad: 30 riadkov, 1,0 m3 alebo 300 kg na jednu jazdu vozíka.' },
  shift: { hours: 8, productiveH: 7.5, maxOtPerDayH: 2, weeklyCapH: 48,
    src: 'Smernica 2003/88/ES o pracovnom čase: prestávka pri dni nad 6 h, priemerne max 48 h týždenne vrátane nadčasov, 11 h denný odpočinok (jedna zmena denne to spĺňa).' },
  lifting: { teamLiftKg: 25, heavyKg: 15,
    src: 'Smernica 90/269/EHS o manipulácii s bremenami neuvádza číslo; 25 kg je referenčná hmotnosť ISO 11228-1, tu prah pre zdvih dvoma ľuďmi (predpoklad). Zdvíhanie nad úroveň ramien (úrovne 3-4) je uznaný rizikový faktor (EU-OSHA OSHwiki).' },
  pallet: { l: 120, w: 80, maxH: 85, maxKg: 1500,
    src: 'EUR paleta 1200 x 800 mm (EN 13698-1), pracovné zaťaženie 1 500 kg; výška nákladu 85 cm podľa limitu 0,85 m v článku MixedPalletBoxes.' },
  ppwrEmptySpace: { max: 0.5, src: 'PPWR (EÚ) 2025/40 čl. 24: pomer prázdneho priestoru <= 50 % pre skupinové, prepravné a e-commerce obaly, najskôr od 1. 1. 2030. Tu uplatnené na paletový náklad ako prepravný obal (interpretácia).' },
  // A7 (revízia 2026-11): vozidlá pre výpočet emisií podľa vozidla. Kapacity a spotreba prázdne/plné = predpoklad autora (typické hodnoty);
  // emisný faktor nafty well-to-wheel 3,24 kg CO2e/l podľa EN 16258:2012 (príloha A).
  vehicles: [
    { id: 'van', key: 'fleetVan', label: 'dodávka 3,5 t', pallets: 3, kg: 1100, lEmpty: 9, lFull: 11 },
    { id: 'r75', key: 'fleet75', label: 'nákladné 7,5 t', pallets: 15, kg: 2800, lEmpty: 17, lFull: 21 },
    { id: 'r12', key: 'fleet12', label: 'nákladné 12 t', pallets: 18, kg: 5500, lEmpty: 20, lFull: 26 },
    { id: 'semi', key: 'fleetSemi', label: 'návesová súprava 40 t', pallets: 33, kg: 24000, lEmpty: 22, lFull: 33 },
  ],
  dieselWtwKgPerL: 3.24,
  truck: { pallets: 33, payloadKg: 24000, gvwKg: 40000, src: 'Náves 13,6 m pojme 33 EUR paliet; smernica 96/53/ES: limit voľného pohybu 40 t (5 náprav), užitočné zaťaženie ~24 t (predpoklad).' },
  co2: { kgPerTkm: 0.062, src: 'Ilustračná intenzita cestnej nákladnej dopravy pre návesovú súpravu. Pred použitím výsledkov nahraďte predvolenou hodnotou GLEC / ISO 14083 (metodika CountEmissionsEU).' },
  contentDensity: { kgPerL: 0.15, src: 'Predpoklad: hustota obsahu kartónu 0,15 kg na liter vnútorného objemu (MixedPalletBoxes neobsahuje hmotnosti).' },
  wallDensity: { Cardboard: 0.15, Plastic: 0.95, Wood: 0.6, Metal: 7.85, Composite: 1.4,
    src: 'Predpoklad: efektívna hustota steny v g/cm3 (vlnitá lepenka ~0,15).' },
  backorderCancelDays: { v: 30, src: 'Ako vo wms-sim: nevybavené riadky staršie ako 30 dní sa rušia (stratený predaj).' },
  initialCoverDays: { v: 35, src: 'Ako vo wms-sim: všetky režimy začínajú so zásobou na 35 dní priemerného dopytu.' },
  baselineSafetyDays: { v: 14, src: 'Ako vo wms-sim: statický bod objednávky = priemerný dopyt x (dodacia lehota + 14 dní).' },
  orderCoverDays: { v: 30, src: 'Veľkosť objednávky = 30 dní dopytu (pravidlo wms-sim).' },
  relocationS: { v: 180, src: 'Predpoklad: 3 min práce na presun jednej SKU na nové miesto.' },
  storageTemp: { min: 5, max: 30, src: 'Predpoklad: sklad pri 5-30 °C. Porovnáva sa s min./max. teplotou každého kartónu (mapovanie podľa GDP, 2013/C 343/01).' },
  aiGuardrails: { ropMaxRatio: 3, slotMovesPctPerWeek: 0.05, minRopChange: 0.1,
    src: 'Hranice pre ľudský dohľad (AI Act čl. 14 / 26): schvaľovateľ zamietne bod objednávky mimo 1/3x-3x základu a viac ako 5 % SKU presunutých za týždeň. AI navrhuje zmenu bodu objednávky len pri rozdiele aspoň 10 %.' },
  review: { ropS: 20, slotS: 30, waveS: 300, palletS: 300, expireWorkdays: 5,
    src: 'Predpoklad simulovaného schvaľovateľa: 20 s na bod objednávky, 30 s na presun SKU, 5 min na denný plán vychystávania a 5 min na denný plán paliet. Neposúdené návrhy po 5 pracovných dňoch prepadnú. Schvaľuje sa len v pracovné dni.' },
};

// Cestné vzdialenosti (km) z britského distribučného centra v Midlands. null = mimo cestnej dopravy.
// Približné hodnoty; predpoklad len pre odhad emisií.
export const ROAD_KM = {
  'United Kingdom': 150, 'Channel Islands': 400, 'EIRE': 450, 'France': 750, 'Belgium': 600, 'Netherlands': 650,
  'Germany': 1000, 'Switzerland': 1150, 'Spain': 1700, 'Portugal': 2100, 'Italy': 1700, 'Austria': 1400,
  'Denmark': 1200, 'Norway': 1900, 'Sweden': 1800, 'Finland': 2400, 'Poland': 1600, 'Czech Republic': 1350,
  'Lithuania': 2100, 'Greece': 3000, 'Cyprus': 3700, 'Malta': 2700, 'Iceland': null, 'Israel': null, 'Lebanon': null,
  'USA': null, 'Canada': null, 'Brazil': null, 'Australia': null, 'Japan': null, 'Singapore': null, 'Hong Kong': null,
  'Thailand': null, 'Korea': null, 'Bahrain': null, 'United Arab Emirates': null, 'Saudi Arabia': null,
  'RSA': null, 'Nigeria': null, 'West Indies': null, 'European Community': 900, 'Unspecified': null, 'Bermuda': null,
  'Hungary': 1700, 'Slovenia': 1500, 'Croatia': 1700, 'Latvia': 2000, 'Estonia': 2300, 'Romania': 2300, 'Bulgaria': 2600,
};

// Členstvo v EÚ v čase dát (2009-2011: Spojené kráľovstvo bolo členom).
export const EU_2010 = new Set(['United Kingdom', 'EIRE', 'France', 'Belgium', 'Netherlands', 'Germany', 'Spain', 'Portugal',
  'Italy', 'Austria', 'Denmark', 'Sweden', 'Finland', 'Poland', 'Czech Republic', 'Lithuania', 'Greece', 'Cyprus', 'Malta',
  'Hungary', 'Slovenia', 'Latvia', 'Estonia', 'Romania', 'Bulgaria', 'Slovakia', 'Luxembourg', 'European Community']);
export const EU_ORIGINS = new Set(['France', 'Germany', 'Greece']); // krajiny pôvodu MixedPalletBoxes v EÚ

// Dodacia lehota dodávateľa podľa krajiny pôvodu kartónu (stránky s krabicami). Predpoklad.
export const LEAD_BY_ORIGIN = { France: 5, Germany: 5, Greece: 7, Mexico: 21, USA: 18, China: 30, India: 28, Japan: 25, Australia: 32 };

// Predpisy a normy, ktoré simulátor kontroluje alebo rešpektuje. url = kde bolo pravidlo overené (2026-10-21).
export const REGULATIONS = [
  { id: 'aiact26', area: 'AI', name: 'AI Act (EÚ) 2024/1689, čl. 14 a 26: ľudský dohľad a povinnosti nasadzujúceho', url: 'https://artificialintelligenceact.eu/article/26/',
    rule: 'Používať podľa návodu, zabezpečiť kompetentný ľudský dohľad, monitorovať, informovať pracovníkov pred nasadením na pracovisku, uchovávať záznamy.',
    sim: 'V režime „AI + človek“ AI iba navrhuje a každú zmenu WMS schvaľuje simulovaný človek s obmedzeným časom. Režim „AI autonómne“ ukazuje, čo sa stane bez dohľadu.' },
  { id: 'aiact3', area: 'AI', name: 'AI Act, príloha III bod 4: zamestnanosť a riadenie pracovníkov', url: 'https://secureprivacy.ai/blog/eu-ai-act-article-26-deployer-obligations-and-what-enterprises-must-do-2026',
    rule: 'Vysokoriziková je AI, ktorá prideľuje úlohy na základe správania alebo osobných vlastností pracovníkov alebo monitoruje a hodnotí ich výkon a správanie; body objednávky, rozmiestnenie tovaru a palety sem nepatria. Termín uplatňovania povinností pre prílohu III posúva balík AI Omnibus z 2026-08-02 na 2027-12-02 (príloha I: 2028-08-02); overiť v konečnom publikovanom znení.',
    sim: 'Dávkovanie prideľuje jazdy skupine vychystávačov, nikdy menovitým ľuďom; dátový model neobsahuje profilovanie ani individuálne hodnotenie.' },
  { id: 'aiact12', area: 'AI', name: 'AI Act čl. 12-13: uchovávanie záznamov a transparentnosť', url: 'https://www.taylorwessing.com/zh-hant/interface/2024/eu-ai-act-obligations/obligations-on-providers',
    rule: 'Vysokoriziková AI automaticky zaznamenáva udalosti (uchovať >= 6 mesiacov); poskytovateľ dáva nasadzujúcemu návod na použitie.',
    sim: 'Behy, každý návrh AI a rozhodnutie človeka sa ukladajú do SQLite bez automatického mazania; každá správa vysvetľuje, ako vznikol každý výsledok.' },
  { id: 'aiact4', area: 'AI', name: 'AI Act čl. 4: gramotnosť v oblasti AI', url: 'https://digital-strategy.ec.europa.eu/en/faqs/ai-literacy-questions-answers',
    rule: 'Zamestnanci pracujúci s AI potrebujú dostatočnú gramotnosť v oblasti AI (uplatňuje sa od 2025-02-02; vymáhanie od 2026-08-03).',
    sim: 'Stránka Metóda jednoducho vysvetľuje každú zložku AI vrátane jej známych slabín.' },
  { id: 'gdpr', area: 'Údaje', name: 'GDPR: monitorovanie pracovníkov (CNIL v. Amazon France Logistique, 32 mil. EUR, 2024)', url: 'https://edpb.europa.eu/news/national-news/2024/employee-monitoring-french-sa-fined-amazon-france-logistique-eu32-million_de',
    rule: 'Sledovanie skenerov po sekundách a ukazovatele nečinnosti boli neprimerané; stačili by týždenné súhrnné štatistiky (minimalizácia údajov, čl. 5 ods. 1 písm. c).',
    sim: 'Práca sa meria denne za celú skupinu vychystávačov; nevznikajú údaje o jednotlivcoch ani po sekundách. ID zákazníkov sú v UI pseudonymizované.' },
  { id: 'gdpr2', area: 'Údaje', name: 'GDPR čl. 22 a údaje pracovníkov skladu (výskum)', url: 'https://illej.unibo.it/article/view/20837',
    rule: 'Rozhodnutia založené výlučne na automatizovanom spracovaní o pracovníkoch vyžadujú účasť človeka.',
    sim: 'Žiadne automatizované rozhodnutie sa netýka osoby; AI navrhuje len zásoby, miesta, trasy a palety.' },
  { id: 'osha-ai', area: 'Bezpečnosť', name: 'EU-OSHA: AI pri riadení pracovníkov a BOZP', url: 'https://osha.europa.eu/en/publications/artificial-intelligence-worker-management-implications-occupational-safety-and-health',
    rule: 'Práca riadená AI zvyšuje tlak, vynechávanie prestávok, riziko muskuloskeletálnych porúch a psychosociálne riziká; prevencia už pri návrhu.',
    sim: 'AI nikdy nezvyšuje tempo ani neskracuje prestávky: kapacita práce a časy vychystávania sú vo všetkých režimoch rovnaké; zisk môže prísť len z menšej chôdze.' },
  { id: 'mmh', area: 'Bezpečnosť', name: 'Smernica 90/269/EHS o ručnej manipulácii s bremenami', url: 'https://eur-lex.europa.eu/eli/dir/1990/269/oj/eng',
    rule: 'Vyhnúť sa riziku ručnej manipulácie alebo ho znížiť; hmotnosť bremena a výška zdvihu sú rizikové faktory.',
    sim: 'Počíta zdvihy nad 25 kg (dvaja ľudia) a ťažké zdvihy z úrovní 3-4; AI navrhuje ťažké kartóny na úrovne 1-2.' },
  { id: 'msd', area: 'Bezpečnosť', name: 'EU-OSHA OSHwiki: rizikové faktory MSD pri ručnej manipulácii', url: 'https://oshwiki.osha.europa.eu/el/themes/risk-factors-musculoskeletal-disorders-manual-handling-loads',
    rule: 'Rizikové faktory: bremeno, úloha, prostredie, organizácia, jednotlivec. Sklady sú uvedené ako typické prostredie.',
    sim: 'Ukazovatele ťažkých zdvihov a zdvihov v nevhodnej výške sú v každom behu.' },
  { id: 'wtd', area: 'Práca', name: 'Smernica 2003/88/ES o pracovnom čase', url: 'https://osha.europa.eu/en/legislation/directives/directive-2003-88-ec',
    rule: '11 h denný odpočinok, 24 h týždenný odpočinok, prestávka nad 6 h, priemerne max 48 h týždenne vrátane nadčasov.',
    sim: 'Jedna 8 h zmena (7,5 h produktívne), nadčas max 2 h denne a len kým skupina neprekročí 48 h týždenne; nedokončená práca počká.' },
  { id: 'zp91', area: 'Práca', name: 'Zákonník práce SR (311/2001 Z. z.), § 91: prestávka na odpočinok a jedenie', url: 'https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2001/311/',
    rule: 'Pri pracovnej zmene dlhšej ako 6 hodín patrí zamestnancovi prestávka najmenej 30 minút (mladistvému pri zmene nad 4,5 hodiny).',
    sim: 'Model únavy (B9) dáva prestávku po nastavenom počte hodín a s nastavenou dĺžkou; správa upozorní, ak je kratšia ako 30 min.' },
  { id: 'mach', area: 'Bezpečnosť', name: 'Nariadenie (EÚ) 2023/1230 o strojových zariadeniach', url: 'https://osha.europa.eu/de/legislation/directive/regulation-20231230eu-machinery',
    rule: 'Uplatňuje sa od 2027-01-20; zahŕňa autonómne mobilné stroje (AGV/AMR) a bezpečnostné funkcie s AI.',
    sim: 'Neuplatňuje sa: simulovaný sklad používa ručné vozíky, žiadne AGV.' },
  { id: 'ppwr', area: 'Obaly', name: 'Nariadenie (EÚ) 2025/40 o obaloch a odpadoch z obalov (PPWR)', url: 'https://www.fieldfisher.com/en/insights/new-eu-packaging-and-packaging-waste-rules-10-key-things-every-global-business-should-know',
    rule: 'Čl. 24: pomer prázdneho priestoru max 50 % pre skupinové, prepravné a e-commerce obaly (od 2030 alebo neskôr). Nariadenie sa uplatňuje od 2026-08-12.',
    sim: 'Každý paletový náklad uvádza pomer prázdneho priestoru; náklady nad 50 % sú označené.' },
  { id: 'ppwr2', area: 'Obaly', name: 'PPWR: čo znamená pre logistiku', url: 'https://www.optioryx.com/blog/ppwr-eu-packaging-regulation-logistics',
    rule: 'Povinnosť týkajúca sa prázdneho priestoru nesú aj logistickí operátori, ktorí plnia prepravné obaly.',
    sim: 'Pomer prázdneho priestoru je ukazovateľ, ktorý AI paletizácia výslovne zlepšuje (vrstvy zoskupené podľa výšky).' },
  { id: 'eurpal', area: 'Doprava', name: 'EUR paleta, EN 13698-1', url: 'https://wikipedia.com/wiki/EUR-pallet',
    rule: '1200 x 800 x 144 mm; pracovné zaťaženie ~1 500 kg.',
    sim: 'Pôdorys palety 120 x 80 cm, max 1 500 kg; preťažené náklady sa počítajú.' },
  { id: 'wd', area: 'Doprava', name: 'Smernica 96/53/ES o hmotnostiach a rozmeroch', url: 'https://oeil.europarl.europa.eu/oeil/en/document-summary?id=7240',
    rule: 'Limity voľného pohybu: 40 t na 5 nápravách, výška 4 m, dĺžka návesovej súpravy 16,5 m.',
    sim: 'Kamióny sa plnia do 33 paliet alebo 24 t užitočného zaťaženia, podľa toho, čo nastane skôr.' },
  { id: 'cargo', area: 'Doprava', name: 'Európske usmernenia k zabezpečeniu nákladu (smernica 2014/47/EÚ, EN 12195-1)', url: 'https://www.HSA.ie/eng/Vehicles_at_Work/Load_Securing/Guidance_and_Publications/2014_European_Best_Practice.pdf',
    rule: 'Náklad musí byť stabilný a zabezpečený; usmernenia podporujú cestné kontroly.',
    sim: 'Porušenia nosnosti (rozdrvenie, preťaženie krehkých kartónov) sa uvádzajú ako náhrada za riziko stability; AI paletizácia sa im vyhýba.' },
  { id: 'gpsr', area: 'Výrobky', name: 'Nariadenie (EÚ) 2023/988 o všeobecnej bezpečnosti výrobkov (GPSR)', url: 'https://www.fieldfisher.com/en/insights/eu-general-product-safety-regulation-made-simple-k',
    rule: 'Účinné od 2024-12-13; distribútori a poskytovatelia fulfillmentu musia podporovať vysledovateľnosť, sťahovanie a spätné prevzatie výrobkov.',
    sim: 'Každý príjem vytvorí šaržu; vychystávanie spotrebúva šarže FIFO a každý expedovaný kus je spojený so šaržou (cvičné stiahnutie v každej správe).' },
  { id: 'toy', area: 'Výrobky', name: 'Nariadenie (EÚ) 2025/2509 o bezpečnosti hračiek: digitálny pas výrobku', url: 'https://www.mondaq.com/product-liability-safety/1714940/european-union-adopts-a-new-toy-safety-regulation',
    rule: 'Každá hračka potrebuje digitálny pas výrobku (QR), ktorý nahrádza vyhlásenie o zhode; kontroluje sa na colnici.',
    sim: 'SKU kategórie Toys & Games sú označené ako vyžadujúce DPP; správa počíta expedované kusy s DPP.' },
  { id: 'espr', area: 'Výrobky', name: 'ESPR (EÚ) 2024/1781: nepredané spotrebné výrobky', url: 'https://products.cooley.com/2026/05/07/deep-dive-eu-finalises-new-requirements-for-unsold-consumer-products-under-espr/',
    rule: 'Zákaz ničenia nepredaného oblečenia a obuvi (veľké podniky od 2026-07-19); každoročné zverejňovanie vyradeného nepredaného tovaru.',
    sim: 'Na konci obdobia uvádza pomaly obrátkové a mŕtve zásoby s poznámkou „neničiť: darovať alebo zľaviť“; darčekový tovar nie je v súčasnom zákaze.' },
  { id: 'rack', area: 'Bezpečnosť', name: 'EN 15635: oceľové skladovacie systémy, používanie a kontrola', url: 'https://ssi-schaefer.com/en-de/safe-and-standards-compliant-en-15635-inspection--1580500',
    rule: 'Zaťaženie v medziach nosnosti, ročná odborná kontrola, týždenné kontroly prevádzkovateľom.',
    sim: 'B3: nosnosť každej úrovne regálu je nastavenie scenára (dátové súbory ju neobsahujú); preťažené miesta sa počítajú za každý deň a AI pri slottingu nosnosť rešpektuje.' },
  { id: 'ucc', area: 'Clo', name: 'Colný kódex Únie (nar. 952/2013): dovozné a vývozné vyhlásenia', url: 'https://gowlingwlg.com/en/insights-resources/articles/2018/brexit-customs-trade/',
    rule: 'Tovar opúšťajúci colné územie EÚ alebo naň vstupujúci potrebuje colné vyhlásenie.',
    sim: 'Počíta vývozné vyhlásenia (zásielky mimo EÚ, EÚ podľa stavu v roku 2010) a dovozné vyhlásenia (príjmy z krajín mimo EÚ).' },
  { id: 'vat', area: 'Clo', name: 'Balík DPH pre e-commerce (2021) a OSS', url: 'https://www.vatcalc.com/eu/eu-e-commerce-vat-package-1-july-2021/',
    rule: 'Predaj na diaľku B2C v rámci EÚ nad 10 000 EUR sa vykazuje cez OSS; zásoby v inom členskom štáte vyžadujú registráciu na DPH tam.',
    sim: 'Len informácia: dáta neuvádzajú, či ide o zákazníka B2B alebo B2C; zásielky sa počítajú podľa cieľa.' },
  { id: 'emis', area: 'Klíma', name: 'CountEmissionsEU (na základe ISO 14083)', url: 'https://transport.ec.europa.eu/news-events/news/commission-welcomes-political-agreement-new-rules-harmonise-transport-emissions-calculations-eu-2025-11-06_en',
    rule: 'Dobrovoľné zverejnenie emisií z dopravy musí používať jednotnú metódu podľa ISO 14083 vrátane prekládkových uzlov.',
    sim: 'Cestné CO2e = tonokilometre x intenzita; intenzita je ilustračná a je tak označená.' },
  { id: 'nis2', area: 'Kyber', name: 'Smernica (EÚ) 2022/2555 (NIS2) a logistika', url: 'https://shoosmiths.com/insights/articles/what-do-automotive-transport-logistics-sector-providers-need-know-about-europes-cybersecurity-regime',
    rule: 'Mnohí poskytovatelia logistiky spadajú pod NIS2 priamo alebo cez požiadavky zákazníkov; WMS, PLC a AGV patria do riadenia rizík.',
    sim: 'Aplikácia počúva len na 127.0.0.1 a nevolá nič mimo počítača, kým nepoužijete voliteľného LLM analytika s vlastným kľúčom.' },
  { id: 'gdp', area: 'Skladovanie', name: 'Usmernenia správnej distribučnej praxe 2013/C 343/01 (teplota)', url: 'https://ec.europa.eu/health/system/files/2016-11/2014-04_qas__0.pdf',
    rule: 'Zmapovať teploty v sklade (aj sezónne extrémy), monitorovať a spustiť alarm mimo rozsahu výrobku.',
    sim: 'Min./max. teplota každého kartónu sa porovnáva so skladovacím rozsahom (5-30 °C).' },
  { id: 'acc', area: 'Financie', name: 'Smernica 2013/34/EÚ o účtovníctve', url: 'https://accountancyeurope.eu/wp-content/uploads/2022/12/Factsheet_2013_Accounting_Directive_with_NFI_1411.pdf',
    rule: 'Základ národných pravidiel oceňovania zásob a inventarizácie.',
    sim: 'Hodnota zásob sa uvádza v predajných cenách (nákupné chýbajú) a je tak označená; register šarží umožňuje inventúru k ľubovoľnému dátumu.' },
];

// Benchmarky z literatúry v Obsidian vaulte (wiki stránky), použité ako rámec pre každý ukazovateľ.
export const EVIDENCE = {
  travel: { expect: 'Slotting: dodávatelia uvádzajú o 10-30 % menej chôdze (diskusia o blueprinte, D0); AI slotting skracuje čas vychystávania o 10-15 % oproti ABC/XYZ/COI (Lorenc, cez Pinquark 2024). Dávkovanie: -27 % chôdze v tureckom sklade (Rad et al. 2025). Trasovanie: LPP uvádza trasy -30 % (údaje z tlačovej správy).',
    page: 'wiki/concepts/pick-path-routing.md' },
  sorting: { expect: 'Dávkovanie mieša zákazníkov na jednom vozíku a presunulo úzke miesto na triedenie pri expedícii (Rad et al. 2025).', page: 'wiki/concepts/wms-implementation-pitfalls.md' },
  forecast: { expect: 'Firmy používajúce AI predikciu uvádzajú o 20-50 % nižšiu chybu predpovede (Friesenbichler 2024, cez Bulková 2025). Pravidlo: uvádzať WAPE, nie MAPE; hodnotiť v časovom poradí; presnosť predpovede a efekt politiky uvádzať oddelene (Diskusia 1).',
    page: 'wiki/concepts/demand-forecasting.md' },
  rop: { expect: 'Celoročný priemerný bod objednávky zlyháva v sezónnych špičkách: wms-sim mal po 60 dňoch vianočnej špičky ~330 nevybavených objednávok (Session 1).', page: 'wiki/concepts/reorder-point.md' },
  pallet: { expect: 'Využitie palety sa pri šiestich algoritmoch pohybovalo od 32 % po viac ako 90 %; krehkosť a stohovateľnosť použilo len tabu search (MixedPalletBoxes). 3PL potrebujú stabilitu a žiadne rozdrvenie (Prataviera 2026). Alibaba dáva krehké položky navrch (Zhang 2021).',
    page: 'wiki/concepts/mixed-palletizing.md' },
  control: { expect: 'Uvádzať kontrolné ukazovatele, ktoré dokazujú, že inde nevznikla škoda, s párovými testami významnosti (Aloini et al. 2025: Wilcoxon, AS-IS vs TO-BE).', page: 'wiki/sources/src-bakalarka-aloini-2025-cycle-time.md' },
  advisory: { expect: 'AI navrhuje, validátory a ľudia potvrdzujú; AI nikdy nezapisuje zásoby priamo (blueprint, D0). Roly AI: nahradiť / spolupracovať / asistovať (Alibaba).', page: 'wiki/concepts/wms-architecture.md' },
  synthetic: { expect: 'Syntetické dáta izolujú efekt algoritmu, ale nemajú reálne vzory dopytu (článok MixedPalletBoxes); väčšina štúdií ML-WMS používa umelé dáta (de Assis 2024).', page: 'wiki/entities/mixedpalletboxes-dataset.md' },
};

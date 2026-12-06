// Kontrola EÚ predpisov a noriem pre verziu pre firmy. Používa tú istú kontrolu ako lab (src/report.js),
// ale texty, ktoré platia len pre lab (SQLite, server, Online Retail II, stránka Metóda), nahrádza znením pre firmu.
import { compliance } from './src/report.js';


// Primárne zdroje (EUR-Lex ELI, overené 2026-11-18); pôvodné odkazy ostávajú ako „Ďalšie čítanie“ (spec 4.1)
const ELI = (p) => 'https://eur-lex.europa.eu/eli/' + p + '/oj';
export const PRIMARY = {
  aiact26: ELI('reg/2024/1689'), aiact3: ELI('reg/2024/1689'), aiact12: ELI('reg/2024/1689'), aiact4: ELI('reg/2024/1689'),
  gdpr: ELI('reg/2016/679'), gdpr2: ELI('reg/2016/679'), mmh: ELI('dir/1990/269'), wtd: ELI('dir/2003/88'), mach: ELI('reg/2023/1230'),
  ppwr: ELI('reg/2025/40'), ppwr2: ELI('reg/2025/40'), wd: ELI('dir/1996/53'), cargo: ELI('dir/2014/47'), gpsr: ELI('reg/2023/988'),
  toy: ELI('reg/2025/2509'), espr: ELI('reg/2024/1781'), ucc: ELI('reg/2013/952'), vat: ELI('dir/2017/2455'), nis2: ELI('dir/2022/2555'),
  acc: ELI('dir/2013/34'), gdp: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52013XC1123(01)', zp91: 'https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2001/311/',
};
// normy CEN nie sú voľne dostupné: uvádza sa presné označenie
export const STANDARD_REF = { rack: 'EN 15635:2008 (CEN)', eurpal: 'EN 13698-1:2003 (CEN)', cargo: 'EN 12195-1:2010 (CEN)', emis: 'EN ISO 14083:2023' };

const fmt = (x) => (x == null || !isFinite(x) ? 'n/a' : Number(x).toLocaleString('sk-SK', { maximumFractionDigits: 0 }));
export const REP1 = '[opakovanie 1]';
// revízia témy 2026-11-25: kontroly, ktoré posudzujú sklad všeobecne, nie pripravenosť na AI, sa vo verzii pre firmy neukazujú ani neexportujú
export const REG_HIDDEN = new Set(['mach', 'ppwr', 'ppwr2', 'eurpal', 'wd', 'cargo', 'gpsr', 'toy', 'espr', 'rack', 'ucc', 'vat', 'emis', 'gdp', 'acc']);

export function companyCompliance(site, res, params) {
  const list = compliance(site.cfg, res, params);
  const ai = res.mode !== 'baseline' && res.mode !== 'best';
  const set = (id, status, finding) => { const r = list.find(x => x.id === id); if (r) { if (status) r.status = status; if (finding) r.finding = finding; } };
  if (ai) {
    set('aiact12', 'info', `Simulácia zaznamenala ${res.decisions.length >= 8000 ? 'viac ako 8 000' : fmt(res.decisions.length)} návrhov a rozhodnutí AI (len v pamäti prehliadača). Pri skutočnom nasadení musí systém tieto záznamy automaticky uchovávať najmenej 6 mesiacov.`);
    set('aiact4', 'info', 'Pred nasadením musí firma zabezpečiť, aby ľudia pracujúci s AI rozumeli, čo robí a kde zlyháva (školenie). Simulácia to neoveruje.');
  }
  // AI Act čl. 14 a 26 platia len pre vysokorizikové systémy: v režime AI sama je to upozornenie, nie zistené porušenie
  if (res.mode === 'auto') set('aiact26', 'warn', 'AI menila body objednávky, umiestnenie tovaru, plány jázd a palety bez schválenia človekom. Vysokorizikový by systém bol len vtedy, ak by prideľoval úlohy podľa správania alebo osobných vlastností pracovníkov alebo ich monitoroval a hodnotil (príloha III bod 4); body objednávky, rozmiestnenie tovaru a palety sem nepatria, dávkovanie jázd len okrajovo. Vtedy by vyžadoval ľudský dohľad (čl. 14) a povinnosti nasadzujúceho (čl. 26). Či systém do tejto kategórie patrí, simulácia neposudzuje.');
  set('nis2', 'info', 'Simulácia beží len v prehliadači a nič neodosiela. Či firma spadá pod NIS2 (na Slovensku zákon o kybernetickej bezpečnosti), sa tu neposudzuje.');
  set('gdp', 'n/a', 'Teplotné rozsahy položiek nie sú v údajoch, preto sa skladovacia teplota neposudzuje.');
  set('toy', 'n/a', 'Kategórie výrobkov sa neposudzujú. Ak firma predáva hračky, každý model potrebuje digitálny pas výrobku.');
  set('espr', 'info', `${fmt(res.extras.deadStock.skus)} položiek nemalo dopyt posledných 180 dní. Nepredaný tovar sa má darovať alebo zľaviť, nie zničiť (zákaz ničenia platí pre oblečenie a obuv, pre veľké podniky od 2026-07-19).`);
  set('acc', 'info', `Zásoby sú ocenené ${site.stockAtCost ? 'nákupnými cenami z vašich údajov' : 'predajnými cenami (nákupné ceny v údajoch nie sú)'}; register šarží v simulácii umožňuje inventúru k ľubovoľnému dňu.`);
  // B2: čísla v tomto paneli sú z opakovania 1; tabuľky výsledkov ukazujú priemer cez opakovania
  const rv = res.extras.review;
  if (rv && ai) {
    set('aiact12', 'info', `AI navrhla ${fmt(rv.proposed)} zmien v meranom období; log rozhodnutí v prehliadači má ${fmt(res.decisions.length)} záznamov (denné zhrnutia a vzorky, nie každý návrh). Pri skutočnom nasadení musí systém záznamy o každom návrhu automaticky uchovávať najmenej 6 mesiacov.`);
    const r = list.find(x => x.id === 'aiact26');
    if (r && res.mode !== 'auto') r.finding = r.finding.replace(/Čas vedúceho: [^.]*h\./, `Čas vedúceho: ${Number(rv.hours).toLocaleString('sk-SK', { maximumFractionDigits: 1 })} h v meranom období.`);
  }
  const D = res.daily, tot = (k) => D.reduce((s, d) => s + (d[k] || 0), 0);
  if (site.cfg.hasPhysics && params.sc?.co2Method === 'vehicle') {
    set('wd', 'pass', `${fmt(tot('trucks'))} jázd vozidiel (dodávka až návesová súprava podľa paliet a hmotnosti; súprava max. 33 paliet alebo 24 t).`);
    if (site.kmOf()) set('emis', 'info', `${fmt(tot('co2'))} kg CO2e z cestnej dopravy: ${fmt(tot('fuelL'))} l nafty na ${fmt(tot('vehKm'))} km vozidiel (vozidlo podľa nákladu, spotreba podľa vyťaženia, cesta späť prázdna) x 3,24 kg CO2e/l (well-to-wheel, EN 16258). Kapacity a spotreba vozidiel sú predpoklad autora.`);
  }
  set('ucc', 'n/a', 'Krajiny pôvodu a ciele mimo EÚ sa v údajoch firmy nesledujú, preto sa colné vyhlásenia nepočítajú.');
  set('vat', 'n/a', 'Údaje neuvádzajú, či ide o zákazníka B2B alebo B2C; OSS sa neposudzuje.');
  if (!site.cfg.hasPhysics) for (const id of ['mmh', 'ppwr', 'eurpal', 'wd', 'cargo', 'emis']) set(id, 'n/a', 'Nedá sa posúdiť: v údajoch chýbajú rozmery alebo hmotnosti položiek.');
  else if (!site.kmOf()) set('emis', 'n/a', 'Modul Emisie CO2 je vypnutý (nezadaná vzdialenosť k zákazníkovi).');
  if (!res.extras.features?.rack) set('rack', 'n/a', 'Modul Nosnosť regálov je vypnutý.');
  // B2: každé zistenie s číslom nesie štítok opakovania (výsledkové tabuľky ukazujú priemer cez opakovania)
  return list.map(({ id, name, area, url, rule, sim, status, finding }) => ({ id, name, area, url: PRIMARY[id] || null, more: PRIMARY[id] && PRIMARY[id] !== url ? url : (PRIMARY[id] ? null : url), std: STANDARD_REF[id] || null, rule, sim, status, finding: /\d/.test(finding) ? `${REP1} ${finding}` : finding }));
}

// doplnenie z vyhlásení firmy (v hlavnom vlákne, kde sú odpovede)
export function withDeclarations(list, values, mode) {
  const ans = (v) => ({ yes: 'áno', no: 'nie', unknown: 'neviem' }[v] || 'neuvedené');
  return list.map(r => {
    if (r.id === 'aiact26' && mode !== 'baseline') {
      const inf = values.declInformed, ovs = values.declOversight;
      const extra = ` Vyhlásenia firmy: pracovníci by boli informovaní pred nasadením (čl. 26 ods. 7): ${ans(inf)}; človek na schvaľovanie: ${ans(ovs)}.`;
      const status = r.status === 'pass' && (inf === 'no' || ovs === 'no') ? 'warn' : r.status;
      return { ...r, status, finding: r.finding + extra };
    }
    if (r.id === 'gdpr') return { ...r, finding: `${r.finding} Vyhlásenie firmy: DPIA ${ans(values.declDpia)}.` };
    return r;
  });
}

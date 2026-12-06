// Zoznam literatúry a zdrojov pre všetky výpočty (Metodika, okná „Ako sa to počítalo?“, register predpokladov,
// AI súhrn, citlivosť, peniaze). Každá položka: autori, rok, názov, kde vyšlo, odkaz.
// DOI overené cez Crossref (api.crossref.org) 2026-11-19; ostatné odkazy overené otvorením 2026-11-19.
// Normy CEN/ISO nie sú voľne dostupné: uvádza sa presné označenie bez odkazu.
import { lang } from './i18n.js';

const doi = (d) => `https://doi.org/${d}`;
const ELI = (p) => `https://eur-lex.europa.eu/eli/${p}/oj`;

export const REFS = {
  hall1993: { a: 'Hall, R. W.', y: 1993, t: 'Distance approximations for routing manual pickers in a warehouse', w: 'IIE Transactions 25(4), 76–87', u: doi('10.1080/07408179308964306') },
  roodbergen2001: { a: 'Roodbergen, K. J.; de Koster, R.', y: 2001, t: 'Routing methods for warehouses with multiple cross aisles', w: 'International Journal of Production Research 39(9), 1865–1883', u: doi('10.1080/00207540110028128') },
  ratliff1983: { a: 'Ratliff, H. D.; Rosenthal, A. S.', y: 1983, t: 'Order-picking in a rectangular warehouse: a solvable case of the traveling salesman problem', w: 'Operations Research 31(3), 507–521', u: doi('10.1287/opre.31.3.507') },
  dekoster2007: { a: 'de Koster, R.; Le-Duc, T.; Roodbergen, K. J.', y: 2007, t: 'Design and control of warehouse order picking: a literature review', w: 'European Journal of Operational Research 182(2), 481–501', u: doi('10.1016/j.ejor.2006.07.009') },
  dekoster1999: { a: 'de Koster, R.; van der Poort, E. S.; Wolters, M.', y: 1999, t: 'Efficient orderbatching methods in warehouses', w: 'International Journal of Production Research 37(7), 1479–1504', u: doi('10.1080/002075499191094') },
  petersen2004: { a: 'Petersen, C. G.; Aase, G.', y: 2004, t: 'A comparison of picking, storage, and routing policies in manual order picking', w: 'International Journal of Production Economics 92(1), 11–19', u: doi('10.1016/j.ijpe.2003.09.006') },
  gu2007: { a: 'Gu, J.; Goetschalckx, M.; McGinnis, L. F.', y: 2007, t: 'Research on warehouse operation: a comprehensive review', w: 'European Journal of Operational Research 177(1), 1–21', u: doi('10.1016/j.ejor.2006.02.025') },
  croes1958: { a: 'Croes, G. A.', y: 1958, t: 'A method for solving traveling-salesman problems', w: 'Operations Research 6(6), 791–812', u: doi('10.1287/opre.6.6.791') },
  rosenkrantz1977: { a: 'Rosenkrantz, D. J.; Stearns, R. E.; Lewis, P. M.', y: 1977, t: 'An analysis of several heuristics for the traveling salesman problem', w: 'SIAM Journal on Computing 6(3), 563–581', u: doi('10.1137/0206041') },
  hausman1976: { a: 'Hausman, W. H.; Schwarz, L. B.; Graves, S. C.', y: 1976, t: 'Optimal storage assignment in automatic warehousing systems', w: 'Management Science 22(6), 629–638', u: doi('10.1287/mnsc.22.6.629') },
  heskett1963: { a: 'Heskett, J. L.', y: 1963, t: 'Cube-per-order index – a key to warehouse stock location', w: 'Transportation and Distribution Management 3, 27–31', u: '' },
  rad2025: { a: 'Rad, F. F.; Oghazi, P.; Onur, İ.; Kordestani, A.', y: 2025, t: 'Adoption of AI-based order picking in warehouse: benefits, challenges, and critical success factors', w: 'Review of Managerial Science 19(11), 3495–3540', u: doi('10.1007/s11846-025-00858-1') },
  silver2016: { a: 'Silver, E. A.; Pyke, D. F.; Thomas, D. J.', y: 2016, t: 'Inventory and Production Management in Supply Chains (4th ed.)', w: 'CRC Press', u: doi('10.1201/9781315374406') },
  hyndman2021: { a: 'Hyndman, R. J.; Athanasopoulos, G.', y: 2021, t: 'Forecasting: Principles and Practice (3rd ed.)', w: 'OTexts, Melbourne', u: 'https://otexts.com/fpp3/' },
  hyndman2006: { a: 'Hyndman, R. J.; Koehler, A. B.', y: 2006, t: 'Another look at measures of forecast accuracy', w: 'International Journal of Forecasting 22(4), 679–688', u: doi('10.1016/j.ijforecast.2006.03.001') },
  kolassa2007: { a: 'Kolassa, S.; Schütz, W.', y: 2007, t: 'Advantages of the MAD/Mean ratio over the MAPE', w: 'Foresight: The International Journal of Applied Forecasting 6, 40–43', u: 'https://ideas.repec.org/a/for/ijafaa/y2007i6p40-43.html' },
  law2014: { a: 'Law, A. M.', y: 2014, t: 'Simulation Modeling and Analysis (5th ed.)', w: 'McGraw-Hill, ISBN 978-0-07-340132-4', u: '' },
  kunsch1989: { a: 'Künsch, H. R.', y: 1989, t: 'The jackknife and the bootstrap for general stationary observations', w: 'The Annals of Statistics 17(3), 1217–1241', u: doi('10.1214/aos/1176347265') },
  eschenbach1992: { a: 'Eschenbach, T. G.', y: 1992, t: 'Spiderplots versus tornado diagrams for sensitivity analysis', w: 'Interfaces 22(6), 40–46', u: doi('10.1287/inte.22.6.40') },
  saltelli2008: { a: 'Saltelli, A.; Ratto, M.; Andres, T.; Campolongo, F.; Cariboni, J.; Gatelli, D.; Saisana, M.; Tarantola, S.', y: 2008, t: 'Global Sensitivity Analysis: The Primer', w: 'Wiley', u: doi('10.1002/9780470725184') },
  bischoff1995: { a: 'Bischoff, E. E.; Ratcliff, M. S. W.', y: 1995, t: 'Issues in the development of approaches to container loading', w: 'Omega 23(4), 377–390', u: doi('10.1016/0305-0483(95)00015-G') },
  daios2025: { a: 'Daios, A.; Kostavelis, I.', y: 2025, t: 'MixedPalletBoxes Dataset: a synthetic benchmark dataset for warehouse applications', w: 'Applied System Innovation 9(1), 14', u: doi('10.3390/asi9010014') },
  prataviera2026: { a: 'Prataviera, L. B.; D\'souza, N.; Charlton, C. L.', y: 2026, t: 'Exploring artificial intelligence for third-party logistics service providers: a dynamic capabilities perspective (cituje Cannas et al. 2024 k vrstveniu podľa trasy)', tEn: 'Exploring artificial intelligence for third-party logistics service providers: a dynamic capabilities perspective (cites Cannas et al. 2024 on route-based layering)', w: 'International Journal of Physical Distribution & Logistics Management 56(4), 450–484', u: doi('10.1108/IJPDLM-11-2024-0431') },
  vrani2025: { a: 'Vrani, A.; Apostolidis, S.; Kapoutsis, A.; Kosmatopoulos, E.', y: 2025, t: 'Delivering Data: A Real-World Dataset for Last-Mile Delivery Optimization (CERTH)', w: 'Zenodo, record 15310106', u: 'https://zenodo.org/records/15310106' },
  rekik2019: { a: 'Rekik, Y.; Syntetos, A. A.; Glock, C. H.', y: 2019, t: 'Inventory inaccuracy in retailing: does it matter? (štúdia ECR, 7 európskych reťazcov, ~1 mil. SKU)', tEn: 'Inventory inaccuracy in retailing: does it matter? (ECR study, 7 European retailers, ~1M SKUs)', w: 'ECR Community Shrinkage & On-shelf Availability Group', u: 'https://quant.em-lyon.com/files/2019/11/Final-Report-on-IRA1.pdf' },
  dehoratius2008: { a: 'DeHoratius, N.; Raman, A.', y: 2008, t: 'Inventory record inaccuracy: an empirical analysis', w: 'Management Science 54(4), 627–641', u: doi('10.1287/mnsc.1070.0789') },
  giacomelli2026: { a: 'Giacomelli, M.; Rijal, A.; Pilati, F.; Roodbergen, K. J.', y: 2026, t: 'An investigation into picking norm times and well-being: fatigue-aware order picking planning', w: 'International Journal of Production Research 64(3), 1079–1103 (online 2025)', u: doi('10.1080/00207543.2025.2564269') },
  grosse2015: { a: 'Grosse, E. H.; Glock, C. H.; Jaber, M. Y.; Neumann, W. P.', y: 2015, t: 'Incorporating human factors in order picking planning models: framework and research opportunities', w: 'International Journal of Production Research 53(3), 695–717', u: doi('10.1080/00207543.2014.919424') },
  waters1993: { a: 'Waters, T. R.; Putz-Anderson, V.; Garg, A.; Fine, L. J.', y: 1993, t: 'Revised NIOSH equation for the design and evaluation of manual lifting tasks', w: 'Ergonomics 36(7), 749–776', u: doi('10.1080/00140139308967940') },
  aloini2025: { a: 'Aloini, D.; Benevento, E.; Dulmin, R.; Guerrazzi, E.; Mininno, V.', y: 2025, t: 'Unlocking real-time decision-making in warehouses: a machine learning-based forecasting and alerting system for cycle time prediction', w: 'Transportation Research Part E 194, 103933', u: doi('10.1016/j.tre.2024.103933') },
  hosmer2013: { a: 'Hosmer, D. W.; Lemeshow, S.; Sturdivant, R. X.', y: 2013, t: 'Applied Logistic Regression (3rd ed.)', w: 'Wiley', u: doi('10.1002/9781118548387') },
  gini1912: { a: 'Gini, C.', y: 1912, t: 'Variabilità e mutabilità', w: 'Tipografia di Paolo Cuppini, Bologna', u: '' },
  brealey2020: { a: 'Brealey, R. A.; Myers, S. C.; Allen, F.', y: 2020, t: 'Principles of Corporate Finance (13th ed.), kap. 5: doba návratnosti', tEn: 'Principles of Corporate Finance (13th ed.), ch. 5: payback period', w: 'McGraw-Hill, ISBN 978-1-260-01390-0', u: '' },
  botchkarev2011: { a: 'Botchkarev, A.; Andru, P.', y: 2011, t: 'A return on investment as a metric for evaluating information systems: taxonomy and application', w: 'Interdisciplinary Journal of Information, Knowledge, and Management 6, 245–269', u: doi('10.28945/1535') },
  glec2023: { a: 'Smart Freight Centre', y: 2023, t: 'Global Logistics Emissions Council Framework for Logistics Emissions Accounting and Reporting, v3.0', w: 'Smart Freight Centre, Amsterdam', u: 'https://knowledgeplatform.ecta.com/wp-content/uploads/2023/09/2023_GLEC_FRAMEWORK_v3.0_September.pdf' },
  euosha2022: { a: 'EU-OSHA', y: 2022, t: 'Artificial intelligence for worker management: implications for occupational safety and health', w: 'European Agency for Safety and Health at Work', u: 'https://osha.europa.eu/en/publications/artificial-intelligence-worker-management-implications-occupational-safety-and-health' },
  // pripravenosť na AI (revízia témy 2026-11-25): presnosť ML/LLM predpovedí oproti klasickým metódam, rámce pripravenosti
  makridakis2022: { a: 'Makridakis, S.; Spiliotis, E.; Assimakopoulos, V.', y: 2022, t: 'M5 accuracy competition: Results, findings, and conclusions', w: 'International Journal of Forecasting 38(4), 1346–1364', u: doi('10.1016/j.ijforecast.2021.11.013') },
  petropoulos2023: { a: 'Petropoulos, F.; Grushka-Cockayne, Y.; Siemsen, E.; Spiliotis, E.', y: 2023, t: 'Wielding Occam\'s razor: Fast and frugal retail forecasting', w: 'arXiv:2102.13209 (v4, 20. 10. 2023), oddiel 5: víťaz M5 o 22,4 % presnejší ako exponenciálne vyrovnávanie naprieč 12 úrovňami agregácie, na úrovni položky len o 3,4 %; na údajoch Walmart položka-predajňa ETS RMSSE 0,713 vs. LightGBM 0,717', wEn: 'arXiv:2102.13209 (v4, 20 Oct 2023), section 5: the M5 winner 22.4 % more accurate than exponential smoothing across 12 aggregation levels, only 3.4 % at item level; on Walmart item-store data ETS RMSSE 0.713 vs LightGBM 0.717', u: 'https://arxiv.org/abs/2102.13209' },
  tan2024: { a: 'Tan, M.; Merrill, M. A.; Gupta, V.; Althoff, T.; Hartvigsen, T.', y: 2024, t: 'Are language models actually useful for time series forecasting?', w: 'Advances in Neural Information Processing Systems 37 (NeurIPS 2024)', u: 'https://arxiv.org/abs/2406.16964' },
  ansari2024: { a: 'Ansari, A. F.; Stella, L.; Turkmen, C.; et al.', y: 2024, t: 'Chronos: Learning the language of time series', w: 'Transactions on Machine Learning Research (TMLR)', u: 'https://arxiv.org/abs/2403.07815' },
  johnk2021: { a: 'Jöhnk, J.; Weißert, M.; Wyrtki, K.', y: 2021, t: 'Ready or not, AI comes – an interview study of organizational AI readiness factors', w: 'Business & Information Systems Engineering 63(1), 5–20', u: doi('10.1007/s12599-020-00676-7') },
  // typ dopytu a prognózy v MSP (doplnené 2026-11-30 z článkov v zip Bakalarka_clanky_PDF; DOI overené cez Crossref)
  syntetos2005: { a: 'Syntetos, A. A.; Boylan, J. E.; Croston, J. D.', y: 2005, t: 'On the categorization of demand patterns', w: 'Journal of the Operational Research Society 56(5), 495–503', u: doi('10.1057/palgrave.jors.2601841') },
  zizka2026: { a: 'Zizka, M.; Kustka, M.', y: 2026, t: 'Methodology for inventory management with sporadic demand in the conditions of custom production of a small and medium-sized enterprise', w: 'Acta Logistica 13(1), 174–185', u: doi('10.22306/al.v13i1.746') },
  kolkova2022: { a: 'Kolková, A.; Ključnikov, A.', y: 2022, t: 'Demand forecasting: AI-based, statistical and hybrid models vs practice-based models – the case of SMEs and large enterprises', w: 'Economics & Sociology 15(4), 39–62', u: doi('10.14254/2071-789X.2022/15-4/2') },
  // predpisy (EUR-Lex ELI) a normy
  wtd: { s: 'Smernica 2003/88/ES', sEn: 'Directive 2003/88/EC', a: 'Európsky parlament a Rada', aEn: 'European Parliament and Council', y: 2003, t: 'Smernica 2003/88/ES o niektorých aspektoch organizácie pracovného času', tEn: 'Directive 2003/88/EC concerning certain aspects of the organisation of working time', w: 'Ú. v. EÚ L 299', wEn: 'OJ L 299', u: ELI('dir/2003/88') },
  zp: { s: 'Zákonník práce § 91', sEn: 'Slovak Labour Code § 91', a: 'NR SR', aEn: 'National Council of the Slovak Republic', y: 2001, t: 'Zákon č. 311/2001 Z. z. Zákonník práce, § 91', tEn: 'Act No. 311/2001 Coll., Labour Code, § 91', w: 'Slov-Lex', u: 'https://www.slov-lex.sk/pravne-predpisy/SK/ZZ/2001/311/' },
  aiact: { s: 'AI Act (EÚ) 2024/1689', sEn: 'AI Act (EU) 2024/1689', a: 'Európsky parlament a Rada', aEn: 'European Parliament and Council', y: 2024, t: 'Nariadenie (EÚ) 2024/1689 (akt o umelej inteligencii), čl. 14 a 26', tEn: 'Regulation (EU) 2024/1689 (AI Act), Art. 14 and 26', w: 'Ú. v. EÚ L', wEn: 'OJ L', u: ELI('reg/2024/1689') },
  ppwr: { s: 'PPWR (EÚ) 2025/40', sEn: 'PPWR (EU) 2025/40', a: 'Európsky parlament a Rada', aEn: 'European Parliament and Council', y: 2025, t: 'Nariadenie (EÚ) 2025/40 o obaloch a odpadoch z obalov (PPWR), čl. 24', tEn: 'Regulation (EU) 2025/40 on packaging and packaging waste (PPWR), Art. 24', w: 'Ú. v. EÚ L', wEn: 'OJ L', u: ELI('reg/2025/40') },
  wd: { s: 'Smernica 96/53/ES', sEn: 'Directive 96/53/EC', a: 'Rada EÚ', aEn: 'Council of the EU', y: 1996, t: 'Smernica 96/53/ES (maximálne rozmery a hmotnosti vozidiel)', tEn: 'Directive 96/53/EC (maximum dimensions and weights of vehicles)', w: 'Ú. v. ES L 235', wEn: 'OJ L 235', u: ELI('dir/1996/53') },
  mmh: { s: 'Smernica 90/269/EHS', sEn: 'Directive 90/269/EEC', a: 'Rada EÚ', aEn: 'Council of the EU', y: 1990, t: 'Smernica 90/269/EHS o manipulácii s bremenami', tEn: 'Directive 90/269/EEC on the manual handling of loads', w: 'Ú. v. ES L 156', wEn: 'OJ L 156', u: ELI('dir/1990/269') },
  en13698: { s: 'EN 13698-1:2003', sEn: 'EN 13698-1:2003', a: 'CEN', y: 2003, t: 'EN 13698-1:2003 Pallet production specification – Part 1: 800 mm × 1200 mm flat wooden pallets', w: 'CEN (norma, nie je voľne dostupná)', wEn: 'CEN (standard, not freely available)', u: '' },
  en15635: { s: 'EN 15635:2008', sEn: 'EN 15635:2008', a: 'CEN', y: 2008, t: 'EN 15635:2008 Steel static storage systems – Application and maintenance of storage equipment', w: 'CEN (norma, nie je voľne dostupná)', wEn: 'CEN (standard, not freely available)', u: '' },
  iso14083: { s: 'ISO 14083:2023', sEn: 'ISO 14083:2023', a: 'ISO', y: 2023, t: 'ISO 14083:2023 Greenhouse gases – Quantification and reporting of greenhouse gas emissions arising from transport chain operations', w: 'ISO (norma, nie je voľne dostupná)', wEn: 'ISO (standard, not freely available)', u: '' },
  iso11228: { s: 'ISO 11228-1:2021', sEn: 'ISO 11228-1:2021', a: 'ISO', y: 2021, t: 'ISO 11228-1:2021 Ergonomics – Manual handling – Part 1: Lifting, lowering and carrying', w: 'ISO (norma, nie je voľne dostupná)', wEn: 'ISO (standard, not freely available)', u: '' },
};

const en = () => lang() === 'en';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const first = (r) => (en() && r.aEn ? r.aEn : r.a).split(';')[0].split(',')[0].trim();
const nAuth = (r) => r.a.split(';').length;
// krátka citácia: „Hall (1993)“, „de Koster et al. (2007)“
export const shortCite = (id) => {
  const r = REFS[id];
  if (!r) return id;
  if (r.s) return en() && r.sEn ? r.sEn : r.s;
  const n = nAuth(r);
  const who = n === 1 ? first(r) : n === 2 ? `${first(r)} & ${r.a.split(';')[1].split(',')[0].trim()}` : `${first(r)} et al.`;
  return `${who} (${r.y})`;
};
const link = (u, txt) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${txt}</a>` : txt);
// riadok „Zdroje: Hall (1993) ↗; ...“; author = true pridá „+ predpoklad autora“
export function citeHtml(ids, { author = false, note = '' } = {}) {
  const list = (ids || []).filter((id) => REFS[id]);
  if (!list.length && !author && !note) return '';
  const items = list.map((id) => link(REFS[id].u, esc(shortCite(id)) + (REFS[id].u ? ' ↗' : '')) + `<a href="#ref-${id}" class="refjump" data-ref="${id}" aria-label="${esc(en() ? 'Full reference' : 'Celá citácia')}">[${refNo(id)}]</a>`);
  if (author) items.push(`<i>${esc(en() ? "author's assumption (no published source)" : 'predpoklad autora (bez publikovaného zdroja)')}</i>`);
  if (note) items.push(esc(note));
  return `<span class="cite">${esc(en() ? 'Sources' : 'Zdroje')}: ${items.join('; ')}</span>`;
}
// celá bibliografia (abecedne), číslovaná
const ORDER = Object.keys(REFS).sort((p, q) => REFS[p].a.localeCompare(REFS[q].a, 'en') || REFS[p].y - REFS[q].y);
export const refNo = (id) => ORDER.indexOf(id) + 1;
export function refFull(id) {
  const r = REFS[id];
  const a = en() && r.aEn ? r.aEn : r.a, t = en() && r.tEn ? r.tEn : r.t, w = en() && r.wEn ? r.wEn : r.w;
  return `${esc(a)} (${r.y}). <i>${esc(t)}</i>. ${esc(w)}.${r.u ? ' ' + link(r.u, esc(r.u.replace(/^https:\/\//, ''))) : ''}`;
}
export function bibliographyHtml(ids) {
  const use = ids ? ORDER.filter((id) => ids.includes(id)) : ORDER;
  return `<ol class="biblio">${use.map((id) => `<li id="ref-${id}" value="${refNo(id)}">${refFull(id)}</li>`).join('')}</ol>`;
}

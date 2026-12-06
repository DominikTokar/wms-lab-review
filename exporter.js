// Súbor s výsledkami pre autora štúdie. Obsahuje LEN: ktoré údaje firma zadala (bez hodnôt), pásma pokrytia,
// percentuálne zmeny s intervalmi, verdikty, pôvod ukazovateľov a voliteľné odpovede. Žiadne kódy položiek,
// zákazníci, dátumy z údajov, množstvá ani absolútne hodnoty ukazovateľov.
import { FIELDS } from './fields.js';
import { STR, t, L, lang } from './i18n.js';
import { paybackBand, COST_LINES } from './stats.js';
import { VERSION, BUILT, BUILD } from './version.js';

const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const band = (c) => (c == null ? null : c <= 0 ? 'none' : c < 0.5 ? '<50%' : c < 0.9 ? '50-90%' : c < 0.999 ? '90-99%' : '100%');
const periodBand = (d) => (d < 60 ? '1-2 months' : d < 120 ? '2-4 months' : d < 240 ? '4-8 months' : d < 400 ? '8-13 months' : '>13 months');
const EN = STR.en.kpi;

function fieldStatus(o) {
  return { user: 'provided', default: 'defaultUsed', blank: 'notProvided', notComputed: 'notProvided', off: 'moduleOff', data: 'fromFile', on: 'on' }[o] || 'notProvided';
}

import { readinessExport, RX } from './readiness.js';
import { chartSvg } from './chart.js';

// Grafy pre autora (2026-11-25, želanie Dominika): len anonymizovaná verzia. Každý bod = priemer týždňa vydelený
// priemerom dnešnej praxe za celé obdobie × 100 (index, Dnes = 100). Os x = poradie týždňa, nie dátum; bez jednotiek
// a skutočných hodnôt. Firma grafy vidí v náhľade presne tak, ako odídu, a každý môže odškrtnúť.
const CHART_KPIS = ['travel', 'pickHours', 'stockValue', 'fillRate', 'backorders', 'leadDays'];
export function chartsExport(R) {
  const S0 = R.series || {}, kpis = {};
  for (const k of CHART_KPIS.filter(x => R.chartKeys?.includes(x))) {
    const base = (S0.baseline?.[k] || []).filter(v => v != null && isFinite(v));
    const m0 = base.length ? base.reduce((s, x) => s + x, 0) / base.length : 0;
    if (!(m0 > 0)) continue;
    const index = {};
    let weeks = 0;
    for (const mode of Object.keys(S0)) {
      const a = S0[mode]?.[k];
      if (!a) continue;
      const w = [];
      for (let i = 0; i < a.length; i += 7) {
        const seg = a.slice(i, i + 7).filter(v => v != null && isFinite(v));
        if (seg.length < 4) continue; // neúplný týždeň na konci
        w.push(Math.round((100 * seg.reduce((s, x) => s + x, 0)) / seg.length / m0));
      }
      index[mode] = w;
      weeks = Math.max(weeks, w.length);
    }
    kpis[k] = { label: EN[k] || k, weeks, index };
  }
  return { method: 'weekly mean of the daily values (mean over replications), divided by the mean of today\'s practice over the whole period x 100 (index, today = 100); x = week number, no dates, no units, no absolute values', kpis };
}

export function buildExport(S) {
  const R = S.results;
  const out = {
    format: 'wms-lab-company-results', formatVersion: 1, app: { version: VERSION, built: BUILT, build: BUILD }, language: lang(), created: new Date().toISOString().slice(0, 10),
    demo: !!S.demo,
    privacy: 'Contains no warehouse data: no item codes, customers, order dates, quantities or absolute indicator values. Only which inputs were provided, coverage bands, percentage changes between simulated modes, anonymised charts (weekly index, today = 100, week numbers instead of dates) and optional answers.',
  };
  const company = {};
  for (const k of ['size', 'sector', 'country']) if (S.about[k]) company[k] = S.about[k];
  out.company = company;

  // ---- vstupy (bez hodnôt) ----
  const rep = S.report;
  const fields = {};
  for (const fd of FIELDS) {
    if (fd.group === 'decl') continue;
    let st = fieldStatus(S.check.origin[fd.key]);
    if (fd.role === 'switch') st = S.values[fd.key] ? 'on' : (S.check.origin[fd.key] === 'off' && !S.moduleAvail[fd.key] ? 'notApplicable' : 'off');
    fields[fd.key] = st;
  }
  if (S.calib?.adjusted) for (const k of S.calib.keys) if (k in fields) fields[k] = 'calibrated';
  const columns = {};
  for (const [k, v] of Object.entries(rep.present.columns)) columns[k] = v ? 'provided' : 'notProvided';
  const coverage = {};
  for (const [k, v] of Object.entries(rep.coverage)) coverage[k] = band(v);
  out.inputs = {
    files: { orders: rep.present.orders ? 'provided' : 'notProvided', items: rep.present.items ? 'provided' : 'notProvided', stock: rep.present.stock ? 'provided' : 'notProvided' },
    columns, coverage, fields,
    simulation: { periodLength: periodBand(R.days), warmup: S.period.warmupDays > 0, replications: R.seeds.length, layout: 'simplified (parallel aisles, aisles x bays x levels)', layoutExtended: !!R.layoutExtended, orderIdMissing: !!rep.noOrderId },
    dataIssuesShare: band(rep.lineCount ? Object.values(rep.counts).reduce((s, x) => s + x, 0) / Math.max(1, rep.lineCount) : 0),
  };

  // ---- výsledky ----
  const comparisons = {};
  for (const c of R.pairs) {
    const kpis = {};
    for (const k of c.kpis) {
      kpis[k.key] = { label: EN[k.key] || k.key, better: k.better, changePct: k.tiny ? null : r1(k.rel?.mean), ci95: !k.tiny && k.rel && k.rel.lo != null ? [r1(k.rel.lo), r1(k.rel.hi)] : null, smallBase: !!k.tiny, verdict: k.verdict, origin: k.badge, control: k.control || undefined };
    }
    comparisons[`${c.a}->${c.b}`] = { from: c.a, to: c.b, kpis };
  }
  out.results = { replications: R.seeds.length, method: 'mean of paired relative changes over replications (seeds), 95 % t-interval; replication 1 = original orders and defaults, replications 2+ resample demand by whole weeks (block bootstrap) and draw default time parameters uniformly within +/-20 % (assumed range)', comparisons, notModelled: R.notModelled, capacityOverload: !!R.overload };

  // ---- peniaze ----
  const M = R.money;
  if (M && M.keys.length) {
    const modes = {};
    for (const [mode, v] of Object.entries(M.modes)) modes[mode] = { costChangePct: r1(v.rel?.mean), ci95: v.rel && v.rel.lo != null ? [r1(v.rel.lo), r1(v.rel.hi)] : null, paybackBand: v.payback ? { pessimistic: paybackBand(v.payback.p10), median: paybackBand(v.payback.p50) } : null };
    out.money = { costLinesComputed: `${M.keys.length}/${COST_LINES.length}`, lines: M.keys, modes, labourMode: M.labourMode, note: 'Relative change of the warehouse cost lines the company priced; AI modes vs good practice, good practice vs today; yearly figures scaled from the simulated period.' };
  } else out.money = { costLinesComputed: `0/${COST_LINES.length}` };

  // ---- tieň, dohľad, predpoveď ----
  out.shadow = { componentsSwitchedOn: R.shadow?.map(s => ({ component: s.componentEn, on: s.on, share: r1(s.share * 100) })) || null,
    unreviewedProposalsPct: r1(R.unreviewedPct),
    reviewedInTimePct: r1(R.reviewStats?.reviewedPct), approvedProposalsPct: r1(R.reviewStats?.approvedPct), rejectedProposalsPct: r1(R.reviewStats?.rejectedPct),
    forecastErrorChangePct: r1(R.wapeChange), lateModelAuc: R.lateAuc != null ? Math.round(R.lateAuc * 100) / 100 : null, lateRuleAuc: R.lateRuleAuc != null ? Math.round(R.lateRuleAuc * 100) / 100 : null };
  // reprodukovateľnosť (spec 3.4, 7.2): semienka, zostavenie, hash predpokladov, mená predvolených vstupov
  out.reproducibility = { appVersion: VERSION, build: BUILD, seeds: R.repro?.seeds || R.seeds, assumptionsHash: R.repro?.assumptionsHash || null, defaultedInputs: R.repro?.defaulted || [],
    baselinePractice: R.practice || null, bestPracticeMode: 'proximity batching, largest-gap routing, ABC re-slotting every 4 weeks, weekly reorder point from 28-day average, pallets by destination',
    calibrationDeviationPct: S.calib ? r1(S.calib.errAfter ?? S.calib.errBefore) : null };
  out.calibration = S.calib ? { measuredLinesPerHourGiven: true, differenceBeforePct: r1(S.calib.errBefore), differenceAfterPct: r1(S.calib.errAfter), adjusted: !!S.calib.adjusted } : { measuredLinesPerHourGiven: false };
  out.charts = chartsExport(R);
  // pripravenosť na AI (revízia témy 2026-11-25): stavy kontrolného zoznamu a prahy kvality AI v % (žiadne absolútne hodnoty)
  out.readiness = readinessExport(R, S.report, S.values, Math.max(0, Math.round(Number(S.lastRun?.base?.reviewMin) || 0)));
  // EÚ predpisy: len stav každej kontroly v každom režime (bez textov s číslami)
  if (R.regs && Object.keys(R.regs).length) {
    const comp = {};
    for (const [mode, list] of Object.entries(R.regs)) comp[mode] = Object.fromEntries(list.map(r => [r.id, r.status]));
    out.compliance = comp;
  }
  const decl = {};
  for (const k of ['declInformed', 'declOversight', 'declDpia']) if (S.values[k]) decl[k] = S.values[k];
  out.declarations = decl;
  out.comment = S.comment || '';
  return out;
}

// ---------------- výber (čo firma pošle) ----------------
// názvy typov dopytu v náhľade exportu (podiel predaja / podiel položiek)
const PAT_NAMES = { smooth: { sk: 'Dopyt pravidelný (predaj / položky)', en: 'Smooth demand (sales / items)' }, erratic: { sk: 'Dopyt kolísavý', en: 'Erratic demand' }, intermittent: { sk: 'Dopyt občasný', en: 'Intermittent demand' }, lumpy: { sk: 'Dopyt nárazový', en: 'Lumpy demand' }, few: { sk: 'Málo predajov', en: 'Too few sales' } };
export const SECTIONS = ['company', 'inputs', 'reproducibility', 'results', 'charts', 'money', 'shadow', 'readiness', 'compliance', 'calibration', 'declarations', 'comment'];
const ALWAYS = ['format', 'formatVersion', 'app', 'language', 'created', 'demo', 'privacy'];

export function filterExport(full, sel) {
  const out = {};
  for (const k of ALWAYS) out[k] = full[k];
  for (const s of SECTIONS) {
    if (sel[s] === false) continue;
    const v = JSON.parse(JSON.stringify(full[s] ?? null));
    if (v && typeof v === 'object') {
      for (const path of Object.keys(sel)) {
        if (!path.startsWith(s + '.') || sel[path] !== false) continue;
        const parts = path.split('.').slice(1);
        let o = v;
        for (let i = 0; i < parts.length - 1 && o; i++) o = o[parts[i]];
        if (o) delete o[parts.at(-1)];
      }
    }
    if (s === 'comment' && !v) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) continue;
    out[s] = v;
  }
  return out;
}

// ---------------- náhľad ----------------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cb = (path, sel, label, cls = '') => `<label class="xcb ${cls}"><input type="checkbox" data-xsel="${esc(path)}" ${sel[path] === false ? '' : 'checked'}><span>${label}</span></label>`;
const stLabel = (s) => (STR[lang()].st[s] ? t(`st.${s}`) : s);
const fmtPct = (x) => (x == null ? '—' : `${x > 0 ? '+' : ''}${x.toLocaleString(lang() === 'en' ? 'en-GB' : 'sk-SK', { maximumFractionDigits: 1 })} %`);

const R_NAMES = { list: null };
export const setRegNames = (list) => { R_NAMES.list = list; };
export function previewHtml(full, sel, print = false) {
  const off = (p) => sel[p] === false;
  const box = (key, inner) => {
    const disabled = off(key);
    return `<section class="xsec ${disabled ? 'off' : ''}"><header>${print ? `<h3>${esc(t(`e_sec.${key}`))}</h3>` : cb(key, sel, `<b>${esc(t(`e_sec.${key}`))}</b>`)}</header>${disabled ? '' : `<div class="xbody">${inner}</div>`}</section>`;
  };
  const rows = (obj, base, fmt = (v) => esc(v)) => `<div class="xrows">${Object.entries(obj).map(([k, v]) => (print ? (off(`${base}.${k}`) ? '' : `<div class="xrow"><span>${esc(labelFor(base, k))}</span><span>${fmt(v)}</span></div>`) : `<div class="xrow ${off(`${base}.${k}`) ? 'off' : ''}">${cb(`${base}.${k}`, sel, esc(labelFor(base, k)))}<span>${fmt(v)}</span></div>`)).join('')}</div>`;
  let h = '';
  if (full.demo) h += `<p class="xdemo">${esc(t('e_demoFlag'))}</p>`;
  if (Object.keys(full.company).length) h += box('company', rows(full.company, 'company', (v) => esc(optionLabel(v))));
  const inp = full.inputs;
  h += box('inputs', `
    <h4>${lang() === 'en' ? 'Files' : 'Súbory'}</h4>${rows(inp.files, 'inputs.files', (v) => esc(stLabel(v)))}
    <h4>${lang() === 'en' ? 'Data coverage (share of items/orders)' : 'Pokrytie údajov (podiel položiek/objednávok)'}</h4>${rows(inp.coverage, 'inputs.coverage')}
    <h4>${lang() === 'en' ? 'Form fields' : 'Polia formulára'}</h4>${rows(inp.fields, 'inputs.fields', (v) => esc(stLabel(v)))}
    <h4>${lang() === 'en' ? 'Simulation' : 'Simulácia'}</h4>${rows(inp.simulation, 'inputs.simulation', (v) => esc(String(v)))}`);
  const res = full.results;
  h += box('results', Object.entries(res.comparisons).map(([id, c]) => {
    const p = `results.comparisons.${id}`;
    const head = `${esc(t(`modesShort.${c.from}`))} → ${esc(t(`modesShort.${c.to}`))}`;
    const table = `<table class="xtab"><thead><tr><th>${esc(t('r_kpi'))}</th><th>${esc(t('r_change'))}</th><th>${esc(t('r_ci'))}</th><th>${esc(t('r_verdict'))}</th><th>${esc(t('r_badge'))}</th></tr></thead><tbody>${Object.entries(c.kpis).map(([k, v]) => `<tr><td>${esc(t(`kpi.${k}`))}</td><td>${fmtPct(v.changePct)}</td><td>${v.ci95 ? `${fmtPct(v.ci95[0])} … ${fmtPct(v.ci95[1])}` : '—'}</td><td>${esc(t(`verdict.${v.verdict}`))}</td><td>${esc(t(`badge.${v.origin}`))}</td></tr>`).join('')}</tbody></table>`;
    if (print) return off(p) ? '' : `<h4>${head}</h4>${table}`;
    return `<div class="xcmp ${off(p) ? 'off' : ''}">${cb(p, sel, `<b>${head}</b>`)}${off(p) ? '' : table}</div>`;
  }).join(''));
  if (full.money.lines) h += box('money', `<p>${esc(t('r_moneyCov', { k: full.money.lines.length, n: COST_LINES.length }))}: ${full.money.lines.map(k => esc(t(`cost.${k}`))).join(', ')}</p>` + rows(Object.fromEntries(Object.entries(full.money.modes).map(([m, v]) => [m, `${fmtPct(v.costChangePct)}${v.paybackBand ? ` · ${t('r_payback')}: ${t(`payback.${v.paybackBand.median}`)}` : ''}`])), 'money.modes', (v) => esc(v)));
  h += box('shadow', `<div class="xrows">${(full.shadow.componentsSwitchedOn || []).map(s => `<div class="xrow"><span>${esc(s.component)}</span><span>${s.on ? esc(t('r_shadowOn')) : esc(t('r_shadowOff'))}</span></div>`).join('')}
    <div class="xrow"><span>${esc(t('r_review'))}</span><span>${full.shadow.unreviewedProposalsPct == null ? '—' : esc(full.shadow.unreviewedProposalsPct + ' %')}</span></div>
    <div class="xrow"><span>${esc(t('r_wape'))}</span><span>${fmtPct(full.shadow.forecastErrorChangePct)}</span></div></div>`);
  if (full.readiness) {
    const L = (o) => (o == null ? '' : o[lang()] ?? o.sk);
    const rd = full.readiness;
    h += box('readiness', `<div class="xrows">${Object.entries(rd.checklist || {}).map(([id, st]) => `<div class="xrow"><span>${esc(L(RX.items[id]?.h))}</span><span>${esc(L(RX.st[st]))}</span></div>`).join('')}${rd.demandPatterns ? ['smooth', 'erratic', 'intermittent', 'lumpy', 'few'].map(k => `<div class="xrow"><span>${esc(L(PAT_NAMES[k]))}</span><span>${esc([rd.demandPatterns.salesPct[k], rd.demandPatterns.skuPct[k]].map(v => (v == null ? '—' : `${lang() === 'en' ? v : String(v).replace('.', ',')} %`)).join(' / '))}</span></div>`).join('') : ''}${rd.thresholdErrPct ? Object.entries(rd.thresholdErrPct).map(([k, v]) => `<div class="xrow"><span>${esc(k === 'auto' ? L(RX.auto) : `${k.slice(3)} min`)}</span><span>${v == null ? '—' : esc(`${v > 0 ? '+' : ''}${v} %`)}</span></div>`).join('') : ''}</div>`);
  }
  if (full.charts && Object.keys(full.charts.kpis || {}).length) {
    // grafy presne tak, ako odídu: index (Dnes = 100), týždne 1, 2, 3…, bez dátumov a hodnôt
    const modes = ['baseline', 'best', 'hitl', 'auto', 'shadow'];
    const one = (k, c) => {
      const p = `charts.kpis.${k}`;
      const n = c.weeks, labels = Array.from({ length: n }, (_, i) => `${lang() === 'en' ? 'wk' : 'týž.'} ${i + 1}`);
      const lines = modes.filter(m => c.index[m]).map(m => ({ mode: m, label: t(`modesShort.${m}`), values: c.index[m] }));
      const svg = `<div class="xchart">${chartSvg(labels, lines, (v) => String(Math.round(v)))}<div class="xleg">${lines.map(l => `<span class="leg-${l.mode}"><i></i>${esc(l.label)}</span>`).join('')}</div></div>`;
      const head = `${esc(t(`kpi.${k}`))}`;
      if (print) return off(p) ? '' : `<h4>${head}</h4>${svg}`;
      return `<div class="xcmp ${off(p) ? 'off' : ''}">${cb(p, sel, `<b>${head}</b>`)}${off(p) ? '' : svg}</div>`;
    };
    h += box('charts', `<p class="muted small">${esc(t('e_chartsNote'))}</p>${Object.entries(full.charts.kpis).map(([k, c]) => one(k, c)).join('')}`);
  }
  if (full.compliance) {
    const modes = Object.keys(full.compliance);
    const ids = Object.keys(full.compliance[modes[0]] || {});
    const names = Object.fromEntries((R_NAMES.list || []).map(r => [r.id, r.name]));
    h += box('compliance', `<div class="scrollx"><table class="xtab"><thead><tr><th>${lang() === 'en' ? 'Regulation' : 'Predpis'}</th>${modes.map(m => `<th>${esc(t(`modesShort.${m}`))}</th>`).join('')}</tr></thead><tbody>${ids.map(id => `<tr><td>${esc(names[id] || id)}</td>${modes.map(m => `<td>${esc(t(`regSt.${full.compliance[m][id]}`))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
  }
  h += box('calibration', rows(full.calibration, 'calibration', (v) => esc(calValue(v))));
  if (Object.keys(full.declarations).length) h += box('declarations', rows(full.declarations, 'declarations', (v) => esc(optionLabel(v))));
  if (full.comment) h += box('comment', `<p class="xcomment">${esc(full.comment)}</p>`);
  return h;
}

const CAL_LABELS = {
  measuredLinesPerHourGiven: { sk: 'Zadaný nameraný výkon (riadky za hodinu)', en: 'Measured performance entered (lines per hour)' },
  differenceBeforePct: { sk: 'Rozdiel simulácie a merania pred kalibráciou', en: 'Difference between simulation and measurement before calibration' },
  differenceAfterPct: { sk: 'Rozdiel po kalibrácii', en: 'Difference after calibration' },
  adjusted: { sk: 'Predvolené časy upravené kalibráciou', en: 'Default times adjusted by calibration' },
};
const calValue = (v) => (typeof v === 'boolean' ? (v ? (lang() === 'en' ? 'yes' : 'áno') : (lang() === 'en' ? 'no' : 'nie')) : typeof v === 'number' ? `${v > 0 ? '+' : ''}${v.toLocaleString(lang() === 'en' ? 'en-GB' : 'sk-SK')} %` : v == null ? '—' : String(v));
function labelFor(base, k) {
  if (base === 'inputs.fields' || base === 'declarations') { const fd = FIELDS.find(x => x.key === k); return fd ? L(fd.label) : k; }
  if (base === 'inputs.coverage') return t(`cov.${k}`) || k;
  if (base === 'inputs.files') return t(`k_${k}`);
  if (base === 'company') return t(`e_${k}`);
  if (base === 'money.modes') return t(`modes.${k}`);
  // bod 31 revízie: kalibrácia s popismi v jazyku stránky
  if (base === 'calibration') return L(CAL_LABELS[k]) || k;
  return k;
}
function optionLabel(v) {
  for (const list of [STR[lang()].sizes, STR[lang()].sectors]) { const o = list.find(x => x[0] === v); if (o) return o[1]; }
  return { yes: lang() === 'en' ? 'yes' : 'áno', no: lang() === 'en' ? 'no' : 'nie', unknown: lang() === 'en' ? 'don\'t know' : 'neviem' }[v] || v;
}

// ---------------- schéma exportu (spec 7.2) ----------------
export const EXPORT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'WMS Lab company results export (privacy-preserving)',
  description: 'Allowed content: input presence statuses (no values), coverage bands, paired percentage changes and 95% CIs between simulated modes, regulation statuses, reproducibility hashes/seeds and optional questionnaire answers. Forbidden: SKU codes, customer IDs, destinations, order dates, quantities and absolute KPI values.',
  type: 'object',
  required: ['format', 'formatVersion', 'app', 'language', 'created', 'demo', 'privacy'],
  additionalProperties: false,
  properties: {
    format: { const: 'wms-lab-company-results' },
    formatVersion: { type: 'integer', const: 1 },
    app: { type: 'object', properties: { version: { type: 'string' }, built: { type: 'string' }, build: { type: 'string' } } },
    language: { enum: ['sk', 'en'] },
    created: { type: 'string', description: 'Export creation date (YYYY-MM-DD), never a date from company data' },
    demo: { type: 'boolean' },
    privacy: { type: 'string' },
    company: { type: 'object', properties: { size: { enum: ['micro', 'small', 'medium', 'large'] }, sector: { enum: ['wholesale', 'retail', '3pl', 'manufacturing', 'food', 'other'] }, country: { type: 'string' } }, additionalProperties: false },
    inputs: {
      type: 'object',
      properties: {
        files: { type: 'object', additionalProperties: { enum: ['provided', 'notProvided'] } },
        columns: { type: 'object', additionalProperties: { enum: ['provided', 'notProvided'] } },
        coverage: { type: 'object', additionalProperties: { enum: ['none', '<50%', '50-90%', '90-99%', '100%', null] } },
        fields: { type: 'object', additionalProperties: { enum: ['provided', 'defaultUsed', 'notProvided', 'moduleOff', 'fromFile', 'on', 'off', 'notApplicable', 'calibrated'] } },
        simulation: { type: 'object', properties: { periodLength: { enum: ['1-2 months', '2-4 months', '4-8 months', '8-13 months', '>13 months'] }, warmup: { type: 'boolean' }, replications: { type: 'integer' }, layout: { type: 'string' }, layoutExtended: { type: 'boolean' }, orderIdMissing: { type: 'boolean' } } },
        dataIssuesShare: { enum: ['none', '<50%', '50-90%', '90-99%', '100%'] },
      },
    },
    reproducibility: {
      type: 'object',
      properties: {
        appVersion: { type: 'string' }, build: { type: 'string' }, seeds: { type: 'array', items: { type: 'integer' } },
        assumptionsHash: { type: ['string', 'null'] }, defaultedInputs: { type: 'array', items: { type: 'string' } },
        baselinePractice: { type: ['object', 'null'] }, bestPracticeMode: { type: 'string' },
        calibrationDeviationPct: { type: ['number', 'null'] },
      },
    },
    results: {
      type: 'object',
      properties: {
        replications: { type: 'integer' }, method: { type: 'string' }, capacityOverload: { type: 'boolean' },
        notModelled: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, reason: { enum: ['moduleOff', 'noData'] } } } },
        comparisons: {
          type: 'object',
          additionalProperties: {
            type: 'object',
            properties: {
              from: { type: 'string' }, to: { type: 'string' },
              kpis: {
                type: 'object',
                additionalProperties: {
                  type: 'object',
                  properties: { label: { type: 'string' }, better: { enum: ['higher', 'lower'] }, changePct: { type: ['number', 'null'], description: 'null when the compared value is below 1 unit (smallBase)' }, smallBase: { type: 'boolean' }, ci95: { type: ['array', 'null'], items: { type: ['number', 'null'] }, minItems: 2, maxItems: 2 }, verdict: { type: 'string' }, origin: { enum: ['measured', 'calibrated', 'estimate'] }, control: { type: 'boolean' } },
                  additionalProperties: false,
                },
              },
            },
          },
        },
      },
    },
    money: { type: 'object', properties: { costLinesComputed: { type: 'string' }, lines: { type: 'array', items: { type: 'string' } }, modes: { type: 'object' }, labourMode: { type: 'string', enum: ['fixed', 'variable'] }, note: { type: 'string' } } },
    shadow: { type: 'object', properties: { componentsSwitchedOn: { type: ['array', 'null'] }, unreviewedProposalsPct: { type: ['number', 'null'] }, reviewedInTimePct: { type: ['number', 'null'] }, approvedProposalsPct: { type: ['number', 'null'] }, rejectedProposalsPct: { type: ['number', 'null'] }, forecastErrorChangePct: { type: ['number', 'null'] }, lateModelAuc: { type: ['number', 'null'] } } },
    charts: { type: 'object', description: 'anonymised charts: weekly index per mode, today = 100; no dates, units or absolute values', properties: { method: { type: 'string' }, kpis: { type: 'object', additionalProperties: { type: 'object', properties: { label: { type: 'string' }, weeks: { type: 'integer' }, index: { type: 'object', additionalProperties: { type: 'array', items: { type: 'integer' } } } } } } } },
    readiness: { type: 'object', properties: { checklist: { type: 'object', additionalProperties: { enum: ['ok', 'warn', 'bad', 'na', 'info'] } }, demandPatterns: { type: ['object', 'null'], description: 'share of items (skuPct) and of sales (salesPct) by demand pattern from weekly sales (Syntetos, Boylan & Croston 2005); percentages only', properties: { basis: { enum: ['value', 'units'] }, skuPct: { type: 'object', additionalProperties: { type: ['number', 'null'] } }, salesPct: { type: 'object', additionalProperties: { type: ['number', 'null'] } } } }, thresholdErrPct: { type: ['object', 'null'], additionalProperties: { type: ['number', 'null'] } }, delayThresholdErrPct: { type: ['object', 'null'], description: 'thresholds recomputed at several assumed delay costs (key pctDay<d>, d = % of line value per day, "_" = decimal point)' }, replications: { type: ['number', 'null'] }, metric: { type: ['string', 'null'], enum: ['cost', 'stockValue', null] } } },
    compliance: { type: 'object', additionalProperties: { type: 'object', additionalProperties: { enum: ['pass', 'warn', 'fail', 'info', 'n/a'] } } },
    calibration: { type: 'object', properties: { measuredLinesPerHourGiven: { type: 'boolean' }, differenceBeforePct: { type: ['number', 'null'] }, differenceAfterPct: { type: ['number', 'null'] }, adjusted: { type: 'boolean' } } },
    declarations: { type: 'object', additionalProperties: { enum: ['yes', 'no', 'unknown'] } },
    comment: { type: 'string', maxLength: 2000 },
  },
};

export function download(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

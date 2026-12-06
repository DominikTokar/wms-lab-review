// WMS Lab pre firmy: sprievodca od nahratia údajov po export výsledkov. Všetko beží v prehliadači.
import { t, L, setLang, lang, STR } from './i18n.js';
import { FIELDS, FIELD, GROUPS } from './fields.js';
import { readFile, guessKind, buildDataset, KINDS } from './importer.js';
import { checkSetup, toSettings, suggestPeriod, periodProblems, badgeOf, defaultOf, fieldApplies, parseNum, availability, KPI_INPUTS } from './company.js';
import { demoTables, templateXlsx } from './demo.js';
import { comparePair, PAIRS, MODES, moneyCompare, COST_LINES, paybackBand, costLines } from './stats.js';
import { buildExport, filterExport, previewHtml, download, setRegNames, EXPORT_SCHEMA } from './exporter.js';
import { holidaySet } from './holidays.js';
import { resolveScenario, GREEK_FALLBACK } from './src/scenario.js';
import { daysBetween, addDays } from './src/util.js';
import { VERSION, BUILT } from './version.js';
import { CONTACT } from './contact.js';
import { chartSvg, attachChart, smooth } from './chart.js';
import { withDeclarations } from './regulations.js';
import { KPIS } from './src/report.js';
import { callsOf } from './aicost.js';
import { aicHtml, aicTable, aicDefaults, AIC_MODES } from './aicui.js';
import { computeResultsPure } from './results.js';
import { perturb } from './uncertainty.js';
import { drawerHtml, methodologyHtml, assumptionsHtml, sanityFlag, SANITY, REG, U, aiSummaryHtml, aiSumTitle, TORNADO_PARAMS, TORNADO_METRICS, TORNADO_PCT, torT, tornadoHtml, supSensT, supSensHtml, studyBtnLabel, studyHtml, privBtnLabel, privacyProofHtml, sectionCite, PARAM_REFS } from './explain.js';
import { shortCite } from './refs.js';
import { fx, costTableHtml, harmHtml, decompHtml } from './fixui.js';
import { readinessHtml, RM_ERRS, RM_SUPS, RM_REPS, evalMapFull, rx } from './readiness.js';
import { questionsHtml, readinessHero } from './questions.js';
// revízia témy 2026-11-25: skryté časti, ktoré po zmene témy stratili účel; kód ostáva, true -> false ich vráti
const HIDE_AIC = true; // tabuľka cien jazykových modelov (AI v simulácii nie je jazykový model)
const HIDE_SUPSENS = true; // citlivosť 50/100/150 % času vedúceho (nahradená mapou prahov)
import { BUILD, BUILD_SHA256, APP_SHA256 } from './version.js';
import { guideOn, setGuide, startTour, tourAfterRender, tourToggleHtml, tourStartHtml } from './tour.js';

// ikony (jedna sada, čiarové)
const ICO = {
  lock: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  print: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg>',
  up: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>',
  down: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>',
};

// ------------------------------------------------------------------ stav
const S = {
  step: 0, maxStep: 0, files: [], sel: [], dataset: null, report: null, values: { workdays: [] }, period: null, seeds: 20,
  check: null, moduleAvail: {}, results: null, runs: [], calib: null, about: {}, comment: '', xsel: {}, demo: false,
  running: false, showErrors: false, fileMsgs: [], runInfo: null, dsPosted: null,
};
const NSTEPS = 8;
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const fmtN = (x) => fmt(x, 2).replace(/([,.]d*?)0+$/, '$1').replace(/[,.]$/, ''); // bez koncových núl
const fmtPct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)} %`);
// bod 17: pri malom základe sa namiesto percent ukáže len poznámka (absolútne hodnoty sú v susednom stĺpci)
// kritérium zapnutia časti AI v tieni (bod 13/32): nameraná hodnota a požiadavka
const critTxt = (c) => t(`crit.${c.k}`, { v: fmtPct(c.v == null ? null : -c.v), need: fmt(c.need, 1), ai: fmt(c.ai, c.k === 'bias' ? 1 : 0), rule: fmt(c.rule, c.k === 'bias' ? 1 : 0), sup: fmt(c.sup, c.k === 'pickValue' ? 1 : 0), saved: fmt(c.saved, 1), vb: fmt(c.vBase), va: fmt(c.vAI), pb: fmt(c.pBase), pa: fmt(c.pAI), fx: c.fixed ? t('crit.fixed') : '' });
const chgTxt = (k, d = 1) => (k.tiny ? t('r_smallBase') : fmtPct(k.rel?.mean, d));
const ciTxt = (k) => (!k.tiny && k.rel && k.rel.lo != null ? `${fmtPct(k.rel.lo)} … ${fmtPct(k.rel.hi)}` : '—');
const fmtTime = (s) => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const GROUP_OF = { 'Služba zákazníkom': 'service', 'Vychystávanie': 'picking', 'Dohľad': 'picking', 'Zásoby': 'stock', 'Expedícia': 'shipping', 'Rozvoz (B2)': 'shipping' };
const KPI_GROUP = Object.fromEntries(KPIS.map(k => [k.key, GROUP_OF[k.group] || 'people']));
const KPI_FMT = Object.fromEntries(KPIS.map(k => [k.key, k.fmt]));
const KPI_UNIT = Object.fromEntries(KPIS.map(k => [k.key, k.unit === 'GBP' ? '€' : k.unit]));
const CAL_KEYS = ['walkSpeed', 'pickBaseS', 'pickPerUnitS', 'tripSetupS', 'sortPerLine', 'pickPerCaseS', 'pickPerKgS'];

const citeTxt = (k) => (PARAM_REFS[k]?.length ? `\n${t('src_short')}: ${PARAM_REFS[k].map(shortCite).join('; ')} (${t('src_more')})` : '');
const info = (text) => `<button type="button" class="info" aria-label="i"><span aria-hidden="true">i</span><span class="tip" role="tooltip">${esc(text)}</span></button>`;

// ------------------------------------------------------------------ hlavné vykreslenie
function render(keepScroll = false) {
  const y = window.scrollY;
  const app = $('#app');
  // bod 35 revízie: pri prekreslení na mieste ostanú otvorené rozbaľovacie časti otvorené
  const openIds = keepScroll ? [...document.querySelectorAll('details[open][id]')].map(d => d.id) : [];
  app.innerHTML = `${header()}<main class="wrap">${coach()}<div class="stage" id="stage">${VIEWS[S.step]()}</div></main>${footer()}${tourToggleHtml()}`; // tour: prepínač v rohu
  document.documentElement.lang = lang();
  document.title = t('appName'); // bod 32 revízie
  for (const id of openIds) { const d = document.getElementById(id); if (d && d.tagName === 'DETAILS') d.open = true; }
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  AFTER[S.step]?.();
  tourAfterRender(S.step, S.running); // tour
}

function header() {
  return `<header class="top"><div class="top-in">
    <div class="brand"><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(t('appName'))}</span></div>
    <ol class="stepper">${STR[lang()].steps.map((s, i) => `<li class="${i === S.step ? 'cur' : i < S.step || i <= S.maxStep ? 'done' : ''}">
      <button type="button" data-go="${i}" ${i <= S.maxStep && !S.running ? '' : 'disabled'}><span class="dot">${i < S.maxStep || (i < S.step) ? '✓' : i + 1}</span><span class="lbl">${esc(s)}</span></button></li>`).join('')}</ol>
    <button type="button" class="langbtn methbtn" data-study="">${esc(studyBtnLabel())}</button>
    <button type="button" class="langbtn methbtn" data-meth="">${esc(U('meth'))}</button>
    <button type="button" class="langbtn" data-lang="${lang() === 'sk' ? 'en' : 'sk'}">${esc(t('lang'))}</button>
  </div></header>`;
}
function coach() {
  if (!guideOn()) return ''; // tour: sprievodca vypnutý
  const g = STR[lang()][`g${S.step + 1}`] || [];
  const tm = (STR[lang()].stepTimes || [])[S.step] || '';
  return `<aside class="coach" aria-label="${esc(t('guide'))}"><div class="coach-h"><span class="coach-badge">${esc(t('stepOf', { n: S.step + 1, total: NSTEPS }))}${tm ? ` · ${esc(tm)}` : ''}</span><b>${esc(t('guide'))} · ${esc(t('whatNow'))}</b>${S.running ? '' : tourStartHtml()}</div>
    <ol>${g.map(x => `<li>${esc(x)}</li>`).join('')}</ol></aside>`;
}
function footer() {
  return `<footer class="foot"><span class="ico-l">${ICO.lock}${esc(t('footerPrivacy'))} · <button type="button" class="linkbtn" data-privacy="">${esc(privBtnLabel())}</button> · <button type="button" class="linkbtn" data-study="">${esc(studyBtnLabel())}</button></span><span>${esc(t('footerVersion', { v: VERSION, d: BUILT }))} · build <code title="SHA-256 app.js: ${esc(APP_SHA256)}">${esc(BUILD)}</code> · app.js SHA-256 <code>${esc(APP_SHA256.slice(0, 12))}</code></span></footer>`;
}
const nav = (nextLabel = t('next'), nextAttr = 'data-next', disabled = false) => `<div class="nav">${S.step > 0 ? `<button type="button" class="btn ghost" data-back>← ${esc(t('back'))}</button>` : '<span></span>'}
  <button type="button" class="btn primary" ${nextAttr} ${disabled ? 'disabled' : ''}>${esc(nextLabel)} →</button></div>`;

function go(step) {
  S.step = Math.max(0, Math.min(NSTEPS - 1, step));
  S.maxStep = Math.max(S.maxStep, S.step);
  render();
}

// ------------------------------------------------------------------ 1 vitajte
const VIEWS = [];
const AFTER = [];
VIEWS[0] = () => `
  <section class="hero rise"><h1>${esc(t('w_title'))}</h1><p class="lead">${esc(t('w_lead'))}</p></section>
  <div class="grid2">
    <section class="card rise d1"><h3>${esc(t('w_getTitle'))}</h3><ul class="checks">${STR[lang()].w_get.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted">${esc(t('w_time'))}</p></section>
    <section class="card lock rise d2"><h3 class="ico-l">${ICO.lock}${esc(t('w_privacyTitle'))}</h3><ul>${STR[lang()].w_privacy.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p><button type="button" class="linkbtn" data-privacy="">${esc(privBtnLabel())} →</button></p></section>
  </div>
  <div class="modes4 rise d3">${MODES.map(m => `<div class="mode m-${m}"><b>${esc(t(`modes.${m}`))}</b><span>${esc(t(`modeInfo.${m}`))}</span></div>`).join('')}</div>
  <details class="card rise d3" id="w-ai"><summary><h3>${esc(fx('disclaimerH'))}</h3></summary><p class="muted">${esc(fx('disclaimer'))}</p></details>
  <div class="cta rise d4"><button type="button" class="btn primary big" data-start>${esc(t('w_start'))} →</button>
    <button type="button" class="btn ghost big" data-demo>${esc(t('w_demo'))}</button><p class="muted small">${esc(t('w_demoNote'))} <button type="button" class="linkbtn" data-demo="dirty">${esc(t('w_demoDirty'))}</button></p></div>`;

// ------------------------------------------------------------------ 2 údaje
VIEWS[1] = () => {
  const tables = S.sel.map((s, idx) => tableCard(s, idx)).join('');
  const problems = selProblems();
  // bod 23 revízie: „Hotovo“ až po potvrdení stĺpcov (prechod na kontrolu), nie hneď po nahratí
  const phase = !S.sel.length ? 1 : problems.length || S.maxStep < 2 ? 3 : 4;
  const ex = STR[lang()].d_example;
  return `<section class="hero"><h1>${esc(t('d_title'))}</h1><p class="lead">${esc(t('d_lead'))}</p></section>
    <ol class="dsteps">${STR[lang()].d_phases.map((p, i) => `<li class="${phase > i + 1 ? 'done' : phase === i + 1 ? 'cur' : ''}"><span>${phase > i + 1 ? '✓' : i + 1}</span>${esc(p)}</li>`).join('')}</ol>
    <div class="grid2">
      <section class="card"><h3>1. ${esc(t('d_prepTitle'))}</h3>
        <p>${esc(t('d_prep'))}</p>
        <div class="scrollx"><table class="mini example"><thead><tr>${ex.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${ex.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="muted small">${esc(t('d_prepNote'))}</p>
        <p class="muted small">${esc(t('d_optional'))}</p>
        <button type="button" class="btn ghost" data-template>${ICO.down}${esc(t('d_template'))}</button></section>
      <label class="drop card" id="drop"><input type="file" id="file" multiple accept=".xlsx,.xlsm,.csv,.tsv,.txt" hidden>
        <span class="drop-ico" aria-hidden="true">${ICO.up}</span><b>2. ${esc(t('d_drop'))}</b><span class="muted small">${esc(t('d_formats'))}</span></label>
    </div>
    ${S.fileMsgs.map(m => `<p class="msg ${m.kind}">${esc(m.text)}</p>`).join('')}
    ${S.sel.length ? `<h2>3. ${esc(t('d_found'))}</h2><p class="muted">${esc(t('d_foundLead'))}</p>${tables}` : ''}
    ${problems.length && S.sel.length ? `<div class="msg err">${problems.map(esc).join('<br>')}</div>` : ''}
    ${nav(t('d_check'), 'data-check', !S.sel.length || problems.length > 0)}`;
};
const showVal = (v) => (v instanceof Date ? v.toISOString().slice(0, 16).replace('T00:00', '').replace('T', ' ') : v == null ? '' : String(v));
const exampleOf = (s, col) => { if (col === undefined) return ''; for (const r of s.table.rows.slice(0, 50)) { const v = showVal(r[col]); if (v !== '') return v; } return ''; };
function selProblems() {
  const used = S.sel.filter(s => s.kind);
  const out = [];
  if (!used.some(s => s.kind === 'orders')) out.push(t('d_needOrders'));
  for (const s of used) for (const r of KINDS[s.kind].required) if (s.mapping[r] === undefined) out.push(t('d_needCols', { t: s.table.name, c: t(`roles.${r}`) }));
  return out;
}
function tableCard(s, idx) {
  const K = s.kind ? KINDS[s.kind] : null;
  const colOpts = (r) => `<option value="">${esc(t('d_notInFile'))}</option>` + s.table.header.map((h, i) => `<option value="${i}" ${s.mapping[r] === i ? 'selected' : ''}>${esc(h)}</option>`).join('');
  const sample = s.table.rows.slice(0, 3);
  const row = (r, req) => {
    const found = s.mapping[r] !== undefined;
    const unit = s.kind === 'items' && ['length', 'width', 'height'].includes(r) ? `<select class="unitsel" data-unit="${idx}" data-u="dim" aria-label="${esc(t('d_unit'))}">${['mm', 'cm', 'm'].map(u => `<option ${s.units.dim === u ? 'selected' : ''}>${u}</option>`).join('')}</select>`
      : s.kind === 'items' && r === 'weight' ? `<select class="unitsel" data-unit="${idx}" data-u="weight" aria-label="${esc(t('d_unit'))}">${['g', 'kg'].map(u => `<option ${s.units.weight === u ? 'selected' : ''}>${u}</option>`).join('')}</select>` : '';
    return `<div class="mrow ${found ? 'ok' : req ? 'miss' : 'empty'}">
      <span class="mst" aria-hidden="true">${found ? '✓' : req ? '!' : '–'}</span>
      <span class="mneed">${esc(t(`roles.${r}`))}${info(t(`roleInfo.${r}`))}</span>
      <span class="mcol"><select data-map="${idx}" data-role="${r}" aria-label="${esc(t(`roles.${r}`))}">${colOpts(r)}</select>${unit}</span>
      <span class="mex">${found ? esc(exampleOf(s, s.mapping[r]).slice(0, 40)) : req ? `<b>${esc(t('d_pick'))}</b>` : ''}</span></div>`;
  };
  const req = K ? K.required : [], opt = K ? K.roles.filter(r => !K.required.includes(r)) : [];
  const missing = req.filter(r => s.mapping[r] === undefined);
  const optFound = opt.filter(r => s.mapping[r] !== undefined).length;
  const status = !K ? `<p class="tstat muted">${esc(t('d_unused'))}</p>`
    : missing.length ? `<p class="tstat bad">${esc(t('d_statusMiss', { c: missing.map(r => t(`roles.${r}`)).join(', ') }))}</p>`
    : `<p class="tstat good">✓ ${esc(t('d_statusOk', { k: t(`kindLong.${s.kind}`), n: optFound, m: opt.length }))}</p>`;
  return `<section class="card tcard">
    <div class="tcard-h"><div><b>${esc(s.fileName)}</b>${s.table.name && s.table.name !== s.fileName.replace(/\.[^.]+$/, '') ? ` · ${esc(s.table.name)}` : ''} <span class="muted">${esc(t('d_rows', { n: fmt(s.table.rows.length) }))}</span></div>
      <button type="button" class="linkbtn" data-rmfile="${idx}">${esc(t('d_remove'))}</button></div>
    <label class="kindq">${esc(t('d_kind'))} ${info(t('d_kindInfo'))}<select data-kind="${idx}"><option value="">${esc(t('d_ignore'))}</option>${['orders', 'items', 'stock'].map(k => `<option value="${k}" ${s.kind === k ? 'selected' : ''}>${esc(t(`kindLong.${k}`))}</option>`).join('')}</select></label>
    ${status}
    ${K ? `<div class="mtable"><div class="mrow mhead"><span></span><span>${esc(t('d_hNeed'))}</span><span>${esc(t('d_hCol'))}</span><span>${esc(t('d_hEx'))}</span></div>${req.map(r => row(r, true)).join('')}</div>
      <details class="mopt"><summary>${esc(t('d_optTitle', { n: optFound, m: opt.length }))}</summary><p class="muted small">${esc(t('d_optLead'))}</p><div class="mtable">${opt.map(r => row(r, false)).join('')}</div></details>
      <details><summary>${esc(t('d_preview'))}</summary><div class="scrollx"><table class="mini"><thead><tr>${s.table.header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${sample.map(r => `<tr>${s.table.header.map((_, i) => `<td>${esc(showVal(r[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>` : ''}
  </section>`;
}
AFTER[1] = () => {
  const drop = $('#drop'), inp = $('#file');
  if (!drop) return;
  inp.addEventListener('change', () => addFiles([...inp.files]));
  ['dragenter', 'dragover'].forEach(e => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(e => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (ev) => addFiles([...ev.dataTransfer.files]));
};
async function addFiles(files) {
  S.fileMsgs = [];
  for (const f of files) {
    S.fileMsgs = [{ kind: 'info', text: t('d_reading', { name: f.name }) }];
    render(true);
    try {
      const res = await readFile(f);
      if (!res.tables.length) S.fileMsgs.push({ kind: 'err', text: t('d_noTables', { name: f.name }) });
      for (const tb of res.tables) S.sel.push({ fileName: f.name, table: tb, ...guessKind(tb) });
      S.fileMsgs = S.fileMsgs.filter(m => m.kind !== 'info');
    } catch (e) {
      S.fileMsgs = S.fileMsgs.filter(m => m.kind !== 'info');
      if (e.code === 'oldFormat') S.fileMsgs.push({ kind: 'err', text: t('d_oldFormat', { ext: e.ext }) });
      else if (e.code === 'unknownFormat') S.fileMsgs.push({ kind: 'err', text: t('d_unknownFormat', { ext: e.ext }) });
      else S.fileMsgs.push({ kind: 'err', text: t('d_readError', { name: f.name, msg: e.message }) });
    }
  }
  S.demo = false;
  invalidate();
  render(true);
}
function invalidate() { S.dataset = null; S.report = null; S.results = null; S.runs = []; S.calib = null; S.maxStep = Math.min(S.maxStep, 1); }

function checkData() {
  const used = S.sel.filter(s => s.kind);
  const { dataset, report } = buildDataset(used.map(s => ({ table: s.table, kind: s.kind, mapping: s.mapping, units: s.units })), { demo: S.demo });
  S.dataset = dataset; S.report = report;
  S.moduleAvail = { co2On: dataset.has.physics, multiDrop: dataset.has.physics && dataset.has.dest, rackEnabled: dataset.has.physics, cutoffEnabled: dataset.has.times, invEnabled: true, fatigueEnabled: true };
  S.period = null;
  recheck();
  go(2);
}

// ------------------------------------------------------------------ 3 kontrola
VIEWS[2] = () => {
  const r = S.report;
  if (!r) return '';
  const days = r.dateMin ? daysBetween(r.dateMin, r.dateMax) + 1 : 0;
  const bar = (k) => { const v = r.coverage[k] ?? 0; return `<div class="cov"><span>${esc(t(`cov.${k}`))}</span><div class="covbar"><i style="--w:${Math.round(v * 100)}%"></i></div><b>${fmt(v * 100)} %</b></div>`; };
  const mods = [['physics', r.has.physics], ['times', r.has.times], ['dest', r.has.dest && r.has.physics], ['prices', r.has.prices || r.has.costs]];
  const issues = r.issues.slice(0, 60);
  const flags = [];
  if (!r.has.stock) flags.push(t('c_noStock'));
  if (!r.present.items) flags.push(t('c_noItemsFile'));
  if (r.noOrderId) flags.push(t('c_noOrderId'));
  if (r.returns) flags.push(t('c_returns', { n: fmt(r.returns) }));
  if (days < 84) flags.push(t('c_tooShort', { n: days }));
  else if (days < 90) flags.push(t('c_shortHistory', { n: days }));
  return `<section class="hero"><h1>${esc(t('c_title'))}</h1><p class="lead">${esc(t('c_lead'))}</p></section>
    <div class="stats4">${[[r.orderCount, 'c_orders'], [r.lineCount, 'c_lines'], [r.skuCount, 'c_skus'], [days, 'c_days']].map(([v, k], i) => `<div class="stat rise d${i + 1}"><b data-count="${v}">${fmt(v)}</b><span>${esc(t(k))}</span></div>`).join('')}</div>
    <p class="muted center">${esc(t('c_period'))}: ${esc(r.dateMin)} – ${esc(r.dateMax)}</p>
    <div class="grid2">
      <section class="card"><h3>${esc(t('c_cov'))}</h3>${['price', 'cost', 'lead', 'casePack', 'dims', 'weight', 'maxLoad', 'fragile', 'time', 'dest'].map(bar).join('')}</section>
      <section class="card"><h3>${esc(t('c_modules'))}</h3><ul class="mods">${mods.map(([k, ok]) => `<li class="${ok ? 'ok' : 'no'}"><span>${ok ? '✓' : '–'}</span><div><b>${esc(t(`mod.${k}`))}</b>${ok ? '' : `<br><span class="muted small">${esc(t(`mod_why.${k}`))}</span>`}</div></li>`).join('')}</ul>
        ${flags.length ? `<h3>${esc(t('c_flags'))}</h3><ul class="flags">${flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</section>
    </div>
    <section class="card"><h3>${esc(t('c_issues'))} <span class="muted">(${fmt(Object.values(r.counts).reduce((s, x) => s + x, 0))})</span></h3>
      ${issues.length ? `<p class="muted small">${esc(t('c_skipped'))}</p><div class="scrollx"><table class="mini"><thead><tr><th>${esc(t('c_table'))}</th><th>${esc(t('c_row'))}</th><th>${esc(t('c_col'))}</th><th>${esc(t('c_val'))}</th><th>${esc(t('c_rule'))}</th></tr></thead><tbody>
        ${issues.map(i => `<tr><td>${esc(i.table)}</td><td>${i.row}</td><td>${esc(t(`roles.${i.col}`))}</td><td>${esc(i.value)}</td><td>${esc(t(`rules.${i.rule}`))}</td></tr>`).join('')}</tbody></table></div>` : `<p class="ok">✓ ${esc(t('c_noIssues'))}</p>`}</section>
    ${nav(t('next'), 'data-next', days < 84)}`;
};
AFTER[2] = () => countUp();

// ------------------------------------------------------------------ 4 sklad (formulár)
function fieldHtml(fd) {
  const ds = S.dataset;
  if (!fieldApplies(fd, ds, S.values) && fd.role !== 'module') {
    if (fd.ifMissing || fd.onlyWithout) return `<div class="field fromfile"><div class="flabel">${esc(L(fd.label))}${info(L(fd.info) + citeTxt(fd.key))}</div><div class="fnote">✓ ${esc(t('f_fromFile'))}</div></div>`;
    return '';
  }
  const v = S.values[fd.key];
  const err = fieldError(fd);
  const req = fd.role === 'required' || fd.role === 'module';
  const blank = v == null || v === '' || (Array.isArray(v) && !v.length);
  const showErr = S.showErrors && ((req && blank) || err);
  let ctl = '';
  const unit = fd.unit ? `<span class="unit">${esc(L(fd.unit))}</span>` : '';
  if (fd.type === 'num' || fd.type === 'int') {
    const d = fd.role === 'lit' ? defaultOf(fd.key) : null;
    const ph = d != null ? t('f_default', { v: fmtN(d) }) : '';
    ctl = `<div class="inrow"><input type="text" inputmode="decimal" autocomplete="off" data-f="${fd.key}" id="f-${fd.key}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" aria-invalid="${showErr ? 'true' : 'false'}" aria-describedby="e-${fd.key}">${unit}</div>`;
  } else if (fd.type === 'select') {
    ctl = `<select data-f="${fd.key}" id="f-${fd.key}"><option value="">${fd.role === 'lit' ? esc(t('f_default', { v: L((fd.options.find(o => o[0] === fd.def) || [])[1] || '') })) : '—'}</option>${fd.options.map(([k, lab]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${esc(L(lab))}</option>`).join('')}</select>`;
    if (fd.key === 'holidays' && v && v !== 'none' && ds) {
      const per = S.period || suggestPeriod(ds, S.values);
      const y0 = Number(per.from.slice(0, 4)), y1 = Number(per.to.slice(0, 4));
      const list = [...holidaySet(v, y0, y1)].filter(d => d >= addDays(per.from, -per.warmupDays) && d <= per.to).sort();
      ctl += `<div class="fnote small">${esc(t('f_holList', { list: list.length ? list.join(', ') : '—' }))}</div>`;
    }
  } else if (fd.type === 'days') {
    const order = [1, 2, 3, 4, 5, 6, 0];
    ctl = `<div class="days" id="f-${fd.key}">${order.map(d => `<button type="button" class="day ${(v || []).includes(d) ? 'on' : ''}" data-day="${d}" aria-pressed="${(v || []).includes(d)}">${esc(STR[lang()].f_days[d])}</button>`).join('')}
      <button type="button" class="linkbtn" data-days="1,2,3,4,5">${lang() === 'en' ? 'Mon–Fri' : 'Po–Pi'}</button></div>`;
  } else if (fd.type === 'text') {
    ctl = `<input type="text" data-f="${fd.key}" id="f-${fd.key}" value="${esc(v ?? '')}" placeholder="2024-12-27, 2024-12-30">`;
  }
  const chip = fd.role === 'lit' ? `<span class="chip ${blank ? '' : 'own'}">${esc(blank ? t('f_defaultChip') : t('f_ownChip'))}</span>` : '';
  const why = fd.why ? `<div class="fnote small"><b>${esc(t('f_whyNeed'))}</b> ${esc(L(fd.why))}</div>` : '';
  return `<div class="field ${showErr ? 'bad' : ''}" data-field="${fd.key}">
    <div class="flabel"><label for="f-${fd.key}">${esc(L(fd.label))}</label>${req ? '<span class="reqdot" title="' + esc(t('req')) + '">●</span>' : ''}${info(L(fd.info) + citeTxt(fd.key))}${chip}</div>
    ${ctl}${why}<div class="ferr" id="e-${fd.key}" role="alert">${showErr ? esc(err || t('f_missing')) : ''}</div></div>`;
}
// bod 30 revízie: modul je neúplný, ak niektoré jeho použiteľné pole chýba alebo má chybu
function moduleIncomplete(key) {
  return FIELDS.filter(f => f.module === key && fieldApplies(f, S.dataset, S.values)).some(f => S.values[f.key] == null || S.values[f.key] === '' || S.check?.errors.some(e => e.key === f.key));
}
function fieldError(fd) {
  const e = S.check?.errors.find(x => x.key === fd.key);
  if (e) {
    if (e.rule === 'range') return t('f_rangeErr', { min: fmtN(e.min), max: fmtN(e.max) });
    if (e.rule === 'int') return t('f_intErr');
    if (e.rule === 'dates') return t('f_datesErr', { v: e.value });
    return t('f_numErr');
  }
  const w = S.check?.warnings.find(x => x.key === fd.key);
  if (w) return w.rule === 'zp91' ? t('f_zp91') : t('f_plausible', { lo: w.lo, hi: w.hi });
  return null;
}
const groupHtml = (gid, collapsible = false) => {
  const g = GROUPS.find(x => x.id === gid);
  const fds = FIELDS.filter(f => f.group === gid && (!S.quickMode || f.role === 'required' || f.role === 'module' || f.role === 'switch' || ['practice'].includes(gid)));
  const inner = fds.map(fieldHtml).join('');
  if (!inner) return '';
  if (collapsible || (S.quickMode && gid === 'practice')) return `<details class="card group"><summary><h3>${esc(L(g.label))}</h3></summary><div class="fields">${inner}</div></details>`;
  return `<section class="card group"><h3>${esc(L(g.label))}</h3>${gid === 'layout' ? `<p class="muted small">${esc(t('f_simplified'))}</p>` : ''}<div class="fields">${inner}</div>${gid === 'layout' ? layoutSchematicHtml() : ''}</section>`;
};
const cfgToolbarHtml = () => `<div class="cfgbar">
  <div class="tabs"><button type="button" class="tab ${!S.quickMode ? 'on' : ''}" data-qmode="0">${esc(t('f_modeDetailed'))}</button><button type="button" class="tab ${S.quickMode ? 'on' : ''}" data-qmode="1">${esc(t('f_modeQuick'))}</button></div>
  <div class="cfgbtns"><button type="button" class="btn ghost" data-savecfg>${ICO.down}${esc(t('f_saveCfg'))}</button>
    <label class="btn ghost">${ICO.up}${esc(t('f_loadCfg'))}<input type="file" accept=".json,application/json" data-loadcfg hidden></label></div>
  ${S.quickMode ? `<p class="muted small" style="flex-basis:100%;margin:0">${esc(t('f_quickNote'))}</p>` : ''}
  ${S.cfgMsg ? `<p class="msg ${S.cfgMsg.kind}" style="flex-basis:100%;margin:0">${esc(S.cfgMsg.text)}</p>` : ''}
</div>`;
function layoutSchematicHtml() {
  const A = Math.min(20, Math.max(1, Math.round(parseNum(S.values.aisles) || 6)));
  const Araw = Math.max(1, Math.round(parseNum(S.values.aisles) || 6));
  const B = Math.max(1, Math.round(parseNum(S.values.baysPerSide) || 20));
  const lv = Math.min(4, Math.max(1, Math.round(parseNum(S.values.levels) || 4)));
  const wa = parseNum(S.values.aisleSpacing) || 3.5, wb = parseNum(S.values.bayWidth) || 1.3;
  const dep = S.values.depotPos === 'middle' ? 'middle' : 'corner';
  const ca = Number(S.values.crossAisles || 0);
  const W = Math.round(Araw * wa), Len = Math.round(2 + B * wb);
  const svgW = 520, svgH = 190, x0 = 36, y0 = 18, gw = svgW - 72, gh = svgH - 52;
  const blocks = ca === 2 ? 3 : ca === 1 ? 2 : 1;
  const crossGap = 10, blockH = (gh - 20 - (blocks - 1) * crossGap) / blocks;
  const colW = gw / A;
  let racks = '', crossLines = '';
  for (let b = 0; b < blocks; b++) {
    const by = y0 + 10 + b * (blockH + crossGap);
    if (b > 0) crossLines += `<line x1="${x0}" y1="${by - crossGap / 2}" x2="${x0 + gw}" y2="${by - crossGap / 2}" stroke="var(--accent)" stroke-dasharray="4 3" stroke-width="1.5"/>`;
    for (let a = 0; a < A; a++) {
      const cx = x0 + (a + 0.5) * colW, rw = Math.max(3, colW * 0.28);
      racks += `<rect x="${(cx - colW * 0.42).toFixed(1)}" y="${by.toFixed(1)}" width="${rw.toFixed(1)}" height="${blockH.toFixed(1)}" rx="2" fill="var(--soft)" stroke="var(--line-2)"/>`;
      racks += `<rect x="${(cx + colW * 0.42 - rw).toFixed(1)}" y="${by.toFixed(1)}" width="${rw.toFixed(1)}" height="${blockH.toFixed(1)}" rx="2" fill="var(--soft)" stroke="var(--line-2)"/>`;
      racks += `<line x1="${cx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(by + blockH).toFixed(1)}" stroke="rgba(232,240,235,.18)" stroke-dasharray="2 2"/>`;
    }
  }
  const dx = dep === 'middle' ? x0 + gw / 2 : x0 + colW * 0.5, dy = y0 + gh + 10;
  return `<div class="schem" id="layout-schem"><div class="schem-h"><b>${esc(t('f_schemTitle'))}</b><span class="muted small">${esc(t('f_schemAisles', { a: Araw, b: B, l: lv, w: W, len: Len }))}</span></div>
    <svg viewBox="0 0 ${svgW} ${svgH}" class="schem-svg" role="img" aria-label="${esc(t('f_schemTitle'))}">
      <rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" rx="6" fill="var(--bg)" stroke="var(--line-2)"/>
      ${racks}${crossLines}
      <circle cx="${dx.toFixed(1)}" cy="${dy}" r="6" fill="var(--accent)"/>
      <text x="${(dx + 10).toFixed(1)}" y="${dy + 4}" fill="var(--ink)" font-size="11">${esc(t('f_schemDepot'))} (${dep === 'middle' ? 'x = W/2, y = 0' : 'x = 0, y = 0'})</text>
    </svg></div>`;
}
VIEWS[3] = () => `<section class="hero"><h1>${esc(t('f_title'))}</h1><p class="lead">${esc(t('f_lead'))}</p></section>
  ${cfgToolbarHtml()}
  ${groupHtml('layout')}${groupHtml('people')}${groupHtml('practice')}${groupHtml('stock')}${groupHtml('review')}${S.quickMode ? '' : groupHtml('aifail', true) + groupHtml('ship', true) + groupHtml('precise', true)}
  ${nav()}`;

// ------------------------------------------------------------------ 5 moduly, peniaze, obdobie
VIEWS[4] = () => {
  const ds = S.dataset;
  const per = S.period || (S.period = suggestPeriod(ds, S.values));
  const pp = periodProblems(ds, per);
  const switches = FIELDS.filter(f => f.role === 'switch');
  const mod = switches.map(sw => {
    const avail = S.moduleAvail[sw.key] !== false;
    const on = !!S.values[sw.key] && avail;
    const why = !avail ? (sw.needs || '').split(',').filter(n => !availability(ds)[n]).map(n => t(`mod_why.${n === 'dest' ? 'dest' : n}`)).join(', ') : '';
    const inputs = on ? FIELDS.filter(f => f.module === sw.key).map(fieldHtml).join('') : '';
    const missing = on && moduleIncomplete(sw.key);
    return `<div class="module ${on ? 'on' : ''} ${avail ? '' : 'na'}">
      <div class="switchrow"><label class="switch" for="sw-${sw.key}"><input type="checkbox" role="switch" id="sw-${sw.key}" data-sw="${sw.key}" ${on ? 'checked' : ''} ${avail ? '' : 'disabled'}><span class="knob" aria-hidden="true"></span><b>${esc(L(sw.label))}</b></label>${info(L(sw.info))}</div>
      ${!avail ? `<p class="muted small">${esc(t('f_moduleNeeds', { why }))}</p>` : ''}
      ${on ? `<div class="fields">${inputs}</div><p class="ferr modfill" data-modfill="${sw.key}">${missing && S.showErrors ? esc(t('f_moduleFill')) : ''}</p>` : ''}</div>`;
  }).join('');
  const est = estimateRuns();
  return `<section class="hero"><h1>${esc(t('m_title'))}</h1><p class="lead">${esc(t('m_lead'))}</p></section>
    ${cfgToolbarHtml()}
    <section class="card"><h3>${esc(t('m_period'))} ${info(t('m_periodInfo'))}</h3>
      <div class="period">
        <label>${esc(t('m_from'))}<input type="date" data-per="from" value="${per.from}" min="${ds.dateMin}" max="${ds.dateMax}"></label>
        <label>${esc(t('m_to'))}<input type="date" data-per="to" value="${per.to}" min="${ds.dateMin}" max="${ds.dateMax}"></label>
        <label><span class="flabel">${esc(t('m_warmup'))} ${info(t('m_warmupInfo'))}</span><input type="text" inputmode="numeric" data-per="warmupDays" value="${per.warmupDays}"></label>
        <label><span class="flabel">${esc(t('m_seeds'))} ${info(t('m_seedsInfo'))}</span><select data-seeds>${[5, 10, 20, 30].map(n => `<option ${S.seeds === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      ${pp.length ? `<p class="ferr">${pp.map(p => esc(t(`m_periodErr.${p}`))).join(' ')}</p>` : `<p class="muted small" id="estimate">${esc(t('m_estimate', est))}</p>`}
    </section>
    <section class="card"><h3>${esc(L(GROUPS.find(g => g.id === 'modules').label))}</h3><div class="modules">${mod}</div></section>
    ${groupHtml('money')}${groupHtml('decl')}
    ${nav()}`;
};
function estimateRuns() {
  const ds = S.dataset, per = S.period;
  const lines = ds.orders.filter(o => o.date >= addDays(per.from, -per.warmupDays) && o.date <= per.to).reduce((s, o) => s + o.lines.length, 0);
  const runs = S.seeds * MODES.length + (S.values.measuredLph ? 2 : 0);
  const sec = runs * (0.25 + lines / 60000 + ds.skus.length / 20000);
  return { runs, time: fmtTime(sec) };
}

// ------------------------------------------------------------------ 6 simulácia
function blockers() {
  const out = [];
  for (const k of S.check.missing) out.push({ key: k, text: L(FIELD[k].label), step: FIELD[k].group === 'modules' || FIELD[k].group === 'money' ? 4 : 3 });
  for (const e of S.check.errors) out.push({ key: e.key, text: `${L(FIELD[e.key].label)}: ${fieldError(FIELD[e.key])}`, step: ['modules', 'money', 'decl'].includes(FIELD[e.key].group) ? 4 : 3 });
  for (const p of periodProblems(S.dataset, S.period || suggestPeriod(S.dataset, S.values))) out.push({ key: 'period', text: t(`m_periodErr.${p}`), step: 4 });
  return out;
}
VIEWS[5] = () => {
  if (S.running || S.runInfo?.error) return runView();
  if (!S.period) S.period = suggestPeriod(S.dataset, S.values);
  const b = blockers();
  return `<section class="hero"><h1>${esc(t('s_title'))}</h1><p class="lead">${esc(t('s_lead'))}</p></section>
    <div class="modes4">${MODES.map((m, i) => `<div class="mode m-${m} rise d${i + 1}"><b>${esc(t(`modes.${m}`))}</b><span>${esc(t(`modeInfo.${m}`))}</span></div>`).join('')}</div>
    ${b.length ? `<section class="card blockers"><h3>${esc(t('s_blocked'))}</h3><ul>${b.map(x => `<li><button type="button" class="linkbtn" data-fix="${x.key}" data-step="${x.step}">${esc(x.text)}</button></li>`).join('')}</ul></section>`
      : `<section class="card ready"><h3>✓ ${esc(t('s_ready'))}</h3><p class="muted">${esc(t('m_estimate', estimateRuns()))}</p></section>`}
    <div class="nav"><button type="button" class="btn ghost" data-back>← ${esc(t('back'))}</button><button type="button" class="btn primary big" data-run ${b.length ? 'disabled' : ''}>▶ ${esc(t('s_run'))}</button></div>`;
};
function runView() {
  const R = S.runInfo || {};
  const L0 = S.dataset ? toSettings(S.values, S.dataset).settings.layout : { aisles: 6, baysPerSide: 20 };
  const cols = Math.min(40, Math.max(4, (L0.aisles || 6) * 2)), rows = Math.min(22, Math.max(4, L0.baysPerSide || 12));
  let cells = '';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const heat = Math.max(0.08, 1 - (x / cols) * 0.7 - (y / rows) * 0.6);
    const gapL = x % 2 === 0 && x > 0 ? ' class="aisle"' : '';
    const delay = ((x * 7 + y * 13) % 29) / 10;
    cells += `<i${gapL} style="--h:${heat.toFixed(2)};--d:${delay}s"></i>`;
  }
  return `<section class="runstage dark">
    <div class="run-top"><div><span class="pulse"></span> <b>${esc(R.calibrating ? t('s_calib') : t('s_running'))}</b> <span class="dim">${esc(t('s_run_of', { i: Math.min(R.done + 1 || 1, R.total || 1), n: R.total || '…' }))}</span></div><div class="dim" id="eta">${R.eta ? esc(t('s_left', { t: R.eta })) : ''}</div>${R.error ? '' : `<button type="button" class="btn ghost" data-cancel>${esc(t('s_stop'))}</button>`}</div>
    <div class="progress"><i id="prog" style="width:${R.total ? (100 * R.done / R.total) : 2}%"></i></div>
    ${R.error ? `<p class="msg err">${esc(t('s_error', { msg: R.error }))}</p><div class="nav"><button type="button" class="btn ghost" data-back>← ${esc(t('back'))}</button></div>` : ''}
    ${R.fallback ? `<p class="msg info">${esc(t('s_fallback'))}</p>` : ''}
    <div class="run-body">
      <div class="wh" style="--cols:${cols}">${cells}<span class="depot">⬤</span></div>
      <div class="lanes">${MODES.map(m => `<div class="lane m-${m}"><div class="lane-h"><b>${esc(t(`modesShort.${m}`))}</b><span><b class="km" id="km-${m}">0</b> ${esc(t('s_km'))}</span></div><div class="lane-bar"><i id="lb-${m}"></i></div></div>`).join('')}
        <svg class="spark" viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><polyline id="spark" points="" /></svg></div>
    </div></section>`;
}

// ------------------------------------------------------------------ 7 výsledky
VIEWS[6] = () => {
  const R = S.results;
  if (!R) return '';
  const ref = R.ref || 'best';
  const main = R.pairs.find(p => p.a === ref && p.b === 'hitl');
  const kp = (p, k) => p.kpis.find(x => x.key === k);
  const gainOrder = ['leadDays', 'travel', 'pickHours', 'fillRate', 'pallets', 'damage'];
  const costOrder = ['stockValue', 'stockUnits', 'sortHours', 'relocHours', 'reviewHours', 'lost', 'backorders', 'pallets', 'leadDays', 'travel', 'pickHours'];
  const bestGain = gainOrder.map(k => kp(main, k)).find(x => x && !x.tiny && x.verdict.startsWith('better') && x.rel?.mean != null);
  // najväčšie zhoršenie; hlavné ukazovatele majú prednosť pred kontrolnými (napr. triedenie)
  const costs = costOrder.map(k => kp(main, k)).filter(x => x && !x.tiny && x.rel?.mean != null && isFinite(x.rel.mean) && (x.verdict.startsWith('worse') || (x.control && x.rel.mean > 1)));
  const sev = (x) => (x.better === 'higher' ? -x.rel.mean : x.rel.mean);
  const pickWorst = (arr) => arr.slice().sort((p, q) => sev(q) - sev(p))[0];
  const worstCost = pickWorst(costs.filter(x => !x.control)) || pickWorst(costs);
  const kpiPhrase = (x) => `${t(`kpi.${x.key}`)} ${fmtPct(x.rel.mean, 0)} (${absTxt(x)})`;
  let hero;
  if (bestGain && worstCost) hero = t('r_heroTradeoff', { gain: `${t('modes.hitl')}: ${kpiPhrase(bestGain)}`, cost: kpiPhrase(worstCost), ref: t(`modes.${ref}`) });
  else if (bestGain) hero = t('r_heroGainOnly', { gain: `${t('modes.hitl')}: ${kpiPhrase(bestGain)}`, ref: t(`modes.${ref}`) });
  else if (worstCost) hero = t('r_heroCostOnly', { cost: `${t('modes.hitl')}: ${kpiPhrase(worstCost)}`, ref: t(`modes.${ref}`) });
  else hero = t('r_heroNone');
  const top = ['leadDays', 'fillRate', 'travel', 'pickHours', 'stockValue', 'lost'];
  const card = (b, i) => {
    const p = R.pairs.find(x => x.a === ref && x.b === b);
    const rows = top.map(k => kp(p, k)).filter(Boolean).slice(0, 5);
    return `<section class="card res m-${b} rise d${i + 1}"><h3>${esc(t(`modes.${b}`))}</h3><p class="muted small">${esc(t('r_vs', { m: t(`modes.${ref}`) }))}</p>
      ${rows.map(k => resRow(k, R.pairs.indexOf(p))).join('')}</section>`;
  };
  const pairTabs = R.pairs.map((p, i) => `<button type="button" class="tab ${R.tab === i ? 'on' : ''}" data-tab="${i}">${esc(t(`modesShort.${p.a}`))} → ${esc(t(`modesShort.${p.b}`))}</button>`).join('');
  const P = R.pairs[R.tab || 0];
  const money = moneyHtml(R);
  // revízia témy 2026-11-25: nadpis odpovedá na otázku pripravenosti; doterajšia veta o AI + WMS ostáva pod ním
  const supMinQ = readyAxes().supMin;
  const rHero = readinessHero(R, supMinQ);
  return `<section class="hero res-hero rise"><p class="eyebrow">${esc(t('r_title'))} · ${esc(t('r_lead', { n: R.seeds.length }))}</p><h1 id="rhero">${esc(rHero || hero)}</h1>${rHero ? `<p class="muted">${esc(hero)}</p>` : ''}</section>
    ${questionsHtml(R, supMinQ)}
    ${decompHtml(R)}
    ${readyInner(R)}
    ${R.overload ? `<p class="msg warn">${esc(t('r_overload'))}</p>` : ''}
    ${R.mismatch ? `<p class="msg warn"><b>${esc(t('r_mismatch'))}</b> ${sectionCite('mismatch')}</p>` : ''}
    ${R.measured?.length ? `<section class="card" id="sec-meas"><h3>${esc(t('r_measTitle'))}</h3><div class="scrollx"><table class="kt"><thead><tr><th></th><th>${esc(t('r_measSim'))}</th><th>${esc(t('r_measMeas'))}</th><th>${esc(t('r_measDev'))}</th></tr></thead><tbody>${R.measured.map(x => `<tr class="${Math.abs(x.dev) > 20 ? 'bad' : ''}"><td>${esc(L(FIELD[x.key].label))}</td><td>${fmt(x.sim, 2)}</td><td>${fmt(x.meas, 2)}</td><td class="${Math.abs(x.dev) > 20 ? 'v-bad' : 'v-good'}">${fmtPct(x.dev)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <div class="tabs refsw"><span class="muted small">${esc(t('r_ref'))}:</span>${['best', 'baseline'].map(m => `<button type="button" class="tab ${ref === m ? 'on' : ''}" data-refmode="${m}">${esc(t(`modes.${m}`))}</button>`).join('')}</div>
    <div class="grid3">${['hitl', 'shadow', 'auto'].map(card).join('')}</div>
    ${(() => { const bp = R.pairs.find(x => x.a === 'baseline' && x.b === 'best'); const tr = bp?.kpis.find(x => x.key === 'travel'); return bp ? `<p class="muted small">${esc(t('modes.best'))} ${esc(t('r_vs', { m: t('modes.baseline') }))}: ${bp.kpis.filter(x => !x.control).slice(0, 4).map(x => `${esc(t(`kpi.${x.key}`))} ${fmtPct(x.rel?.mean)}`).join(' · ')} · <button type="button" class="linkbtn how" data-explain="${R.pairs.indexOf(bp)}:${tr ? 'travel' : bp.kpis[0].key}">${esc(U('how'))}</button></p>` : ''; })()}
    ${chartSection(R)}
    <details class="card asmcard" id="sec-tor" ${R.tornado || S.torRun ? 'open' : ''}><summary><h3>${esc(torT('title'))}</h3></summary><div id="tor">${torInner(R)}</div></details>
    <details class="card asmcard" id="sec-aisum"><summary><h3>${esc(aiSumTitle())}</h3></summary>${aiSummaryHtml(R, MODES)}</details>
    <details class="card regs" id="sec-regs"><summary><h3>${esc(t('reg_title'))}</h3></summary><div id="regs">${regsInner(R)}</div></details>
    ${HIDE_AIC ? '' : `<details class="card aic" id="sec-aic"><summary><h3>${esc(t('aic_title'))}</h3></summary>${aicHtml(R)}</details>`}
    ${money}
    ${harmHtml(R)}
    <div class="grid2">
      <section class="card" id="sec-shadow"><h3>${esc(t('r_shadow'))}</h3><ul class="mods">${(R.shadow || []).map(s => `<li class="${s.on ? 'ok' : 'no'}"><span>${s.on ? '✓' : '–'}</span><div><b>${esc(lang() === 'en' ? s.componentEn : s.componentSk)}</b><br><span class="muted small">${esc(s.on ? t('r_shadowOn') : t('r_shadowOff'))}${R.seeds.length > 1 && s.share > 0 && s.share < 1 ? ` (${fmt(s.share * 100)} %)` : ''}${s.date ? ` · ${esc(t('r_shadowDate', { d: s.date }))}` : ''}</span>${s.checks?.length ? `<ul class="crit">${s.checks.map(c => `<li class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '✕'} ${esc(critTxt(c))}</li>`).join('')}</ul>` : ''}</div></li>`).join('')}</ul>
        <p class="muted small">${esc(t('r_shadowExplain', { d: R.shadow?.[0]?.trialDays ?? S.usedSc?.shadowDays ?? 20 }))}</p>
        ${R.shadowTrial ? `<p class="muted small">${esc(fx('trial', { a: R.shadowTrial.from, b: R.shadowTrial.to, n: R.shadowTrial.days }))}</p>` : ''}</section>
      <section class="card" id="sec-hitl"><h3>${esc(t('modes.hitl'))}</h3>
        ${R.reviewStats ? `<div class="kv"><span>${esc(t('r_revReviewed'))}</span><b>${fmt(R.reviewStats.reviewedPct, 1)} %</b></div>
          <div class="kv"><span>${esc(t('r_revApproved'))}</span><b>${fmt(R.reviewStats.approvedPct, 1)} %</b></div>
          <div class="kv"><span>${esc(t('r_revRejected'))}</span><b>${fmt(R.reviewStats.rejectedPct, 1)} %</b></div>
          <div class="kv"><span>${esc(t('r_revExpired'))}</span><b>${fmt(R.reviewStats.expiredPct, 1)} %</b></div>
          <div class="kv"><span>${esc(t('r_revSuperseded'))}</span><b>${fmt((R.reviewStats.supersededPct || 0) + (R.reviewStats.pendingPct || 0), 1)} %</b></div>
          ${R.reviewStats.autoPct > 0 ? `<div class="kv"><span>${esc(t('r_revAuto'))}</span><b>${fmt(R.reviewStats.autoPct, 1)} %</b></div>` : ''}
          <p class="muted small">${esc(t('r_revHuman', { d: fmt(R.reviewStats.discretionaryRejected, 0), eb: fmt(R.reviewStats.errApprovedBad, 0), eg: fmt(R.reviewStats.errRejectedGood, 0), ab: fmt(R.reviewStats.absentDays, 0) }))}</p>`
        : `<div class="kv"><span>${esc(t('r_review'))}</span><b>${R.unreviewedPct == null ? '—' : fmt(R.unreviewedPct, 0) + ' %'}</b></div>`}
        <div class="kv"><span>${esc(t('r_wape'))}</span><b>${fmtPct(R.wapeChange)}</b></div>${S.calib ? `<div class="kv"><span>${esc(t('r_calibDiff'))}</span><b>${fmtPct(S.calib.errBefore)} → ${fmtPct(S.calib.errAfter ?? S.calib.errBefore)}</b></div>` : ''}
        ${HIDE_SUPSENS ? '' : `<div id="supsens">${supSensInner(R)}</div>`}</section>
    </div>
    <section class="card" id="sec-pairs"><h3>${esc(t('r_pairs'))}</h3><div class="tabs">${pairTabs}</div>
      <div class="scrollx"><table class="kt"><thead><tr><th>${esc(t('r_kpi'))}</th><th>${esc(t(`modesShort.${P.a}`))} → ${esc(t(`modesShort.${P.b}`))}</th><th>${esc(t('r_change'))}</th><th>${esc(t('r_ci'))}</th><th>${esc(t('r_verdict'))}</th><th>${esc(t('r_badge'))}</th></tr></thead>
      <tbody>${P.kpis.map(k => `<tr class="${k.control ? 'ctl' : ''}"><td>${esc(t(`kpi.${k.key}`))} ${sanityHtml(k)}<br>${howBtn(R.tab || 0, k)}</td><td class="nowrap">${esc(absTxt(k))}</td><td class="v-${vclass(k)}">${esc(chgTxt(k))}</td><td>${ciTxt(k)}</td><td>${esc(t(`verdict.${k.verdict}`))}</td><td>${badgeHtml(k.badge)}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted small">${esc(t('r_verdictRule'))}</p>
      ${['moduleOff', 'noData'].map(rs => { const ks = R.notModelled.filter(x => x.reason === rs); return ks.length ? `<p class="muted small">${badgeHtml('notModelled')} <b>${esc(t(`nm.${rs}`))}:</b> ${ks.map(x => esc(t(`kpi.${x.key}`))).join(', ')}</p>` : ''; }).join('')}</section>
    <details class="card asmcard" id="sec-asm"><summary><h3>${esc(U('assumptions'))} (${(R.assumptions || []).length})</h3></summary>${assumptionsHtml(R)}</details>
    <p class="muted small repro"><b>${esc(U('repro'))}:</b> ${esc(U('reproTxt', { s: R.repro?.seeds.join(', '), v: VERSION, b: BUILD, h: (R.repro?.assumptionsHash || '').slice(0, 12) }))}${R.hist?.from && S.period ? `<br>${esc(fx('split', { a: R.hist.from, b: addDays(S.period.from, -(S.period.warmupDays || 0) - 1), c: addDays(S.period.from, -(S.period.warmupDays || 0)), d: addDays(S.period.from, -1), e: S.period.from, f: S.period.to }))}` : ''}${R.forecastInfo ? `<br>${esc(fx('fcActive', { s: R.forecastInfo.seasonActive ? fx('yes') : fx('noShort', { y: R.forecastInfo.minYears }), a: R.forecastInfo.histMin ?? '—', b: R.forecastInfo.histMax ?? '—' }))}` : ''}</p>
    <section class="card" id="sec-cav"><h3>${esc(t('r_caveats'))}</h3><ul>${STR[lang()].r_cav.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>
    ${nav(t('r_toExport'))}`;
};
function chartSection(R) {
  const groups = [...new Set(R.chartKeys.map(k => KPI_GROUP[k]))];
  const opts = groups.map(g => `<optgroup label="${esc(t(`groupsKpi.${g}`))}">${R.chartKeys.filter(k => KPI_GROUP[k] === g).map(k => `<option value="${k}" ${R.chartKpi === k ? 'selected' : ''}>${esc(t(`kpi.${k}`))}</option>`).join('')}</optgroup>`).join('');
  return `<details class="card charts" open><summary><h3>${esc(t('ch_title'))}</h3></summary>
    <div class="chart-ctl"><label class="inline">${esc(t('ch_kpi'))} <select data-chart>${opts}</select></label>
      <label class="switch"><input type="checkbox" data-smooth ${R.smooth ? 'checked' : ''}><span class="knob"></span>${esc(t('ch_smooth'))}</label></div>
    <div class="legend">${MODES.map(m => `<button type="button" class="leg m-${m} ${R.hidden[m] ? 'off' : ''}" data-leg="${m}"><i></i>${esc(t(`modesShort.${m}`))}</button>`).join('')}</div>
    <div class="chartbox" id="chartbox"></div>
    <p class="muted small">${esc(t('ch_note', { n: R.seeds.length }))}</p></details>`;
}
const ST_ORDER = ['fail', 'warn', 'pass', 'info', 'n/a'];
function regsInner(R) {
  const list = R.regs[R.regMode] || [];
  const count = Object.fromEntries(ST_ORDER.map(s => [s, list.filter(x => x.status === s).length]));
  const shown = list.filter(x => R.regFilter === 'all' || ['fail', 'warn'].includes(x.status)).sort((p, q) => ST_ORDER.indexOf(p.status) - ST_ORDER.indexOf(q.status));
  const areas = [...new Set(shown.map(x => x.area))];
  return `<p class="muted small">${esc(t('reg_lead'))}${lang() === 'en' ? ' ' + esc(t('reg_skText')) : ''}</p>
    <div class="chart-ctl"><label class="inline">${esc(t('reg_mode'))} <select data-regmode>${MODES.map(m => `<option value="${m}" ${R.regMode === m ? 'selected' : ''}>${esc(t(`modes.${m}`))}</option>`).join('')}</select></label>
      <label class="inline">${esc(t('reg_show'))} <select data-regfilter><option value="all" ${R.regFilter === 'all' ? 'selected' : ''}>${esc(t('reg_all'))}</option><option value="issues" ${R.regFilter === 'issues' ? 'selected' : ''}>${esc(t('reg_issues'))}</option></select></label></div>
    <div class="regcount">${ST_ORDER.filter(s => count[s]).map(s => `<span class="stc st-${s.replace('/', '')}">${esc(t(`regSt.${s}`))}: ${count[s]}</span>`).join('')}</div>
    ${shown.length ? areas.map(ar => `<h4>${esc(ar)}</h4>${shown.filter(x => x.area === ar).map(x => `<details class="reg"><summary><span class="stc st-${x.status.replace('/', '')}">${esc(t(`regSt.${x.status}`))}</span><span class="regname">${esc(x.name)}</span></summary>
      <dl><dt>${esc(t('reg_rule'))}</dt><dd>${esc(x.rule)}</dd><dt>${esc(t('reg_sim'))}</dt><dd>${esc(x.sim)}</dd><dt>${esc(t('reg_finding'))}</dt><dd><b>${esc(x.finding)}</b></dd></dl>
      ${x.std ? `<p class="small"><b>${esc(t('reg_std'))}:</b> ${esc(x.std)}</p>` : ''}${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(t('reg_primary'))} ↗</a> ` : ''}${x.more ? `<a class="muted" href="${esc(x.more)}" target="_blank" rel="noopener noreferrer">${esc(t('reg_more'))} ↗</a>` : ''}</details>`).join('')}`).join('') : `<p class="ok">✓ ${esc(t('reg_none'))}</p>`}`;
}
function drawChart() {
  const R = S.results, box = $('#chartbox');
  if (!R || !box) return;
  const d = KPI_FMT[R.chartKpi] ?? 1;
  const f = (v) => fmt(v, Math.abs(v) >= 100 ? 0 : d);
  const reg = REG[R.chartKpi];
  const u = (lang() === 'en' ? reg?.unitEn : reg?.unit) || KPI_UNIT[R.chartKpi] || '';
  const shownModes = MODES.filter(m => !R.hidden[m]);
  const lines = shownModes.map(m => ({ mode: m, label: esc(t(`modesShort.${m}`)), values: R.smooth ? smooth(R.series[m][R.chartKpi]) : R.series[m][R.chartKpi] }));
  const step = Math.max(1, Math.floor(R.dates.length / 24));
  const idxs = R.dates.map((_, i) => i).filter(i => i % step === 0 || i === R.dates.length - 1);
  const tbl = `<details class="ch-tbl"><summary>${esc(t('ch_table'))}</summary><div class="scrollx"><table class="kt"><thead><tr><th>${esc(t('ch_date'))}</th>${shownModes.map(m => `<th>${esc(t(`modesShort.${m}`))} (${esc(u)})</th>`).join('')}</tr></thead><tbody>
    ${idxs.map(i => `<tr><td class="nowrap">${esc(R.dates[i])}</td>${lines.map(l => `<td class="nowrap">${l.values?.[i] == null ? '—' : f(l.values[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  box.innerHTML = `<div class="ctitle">${esc(t(`kpi.${R.chartKpi}`))} <span class="muted">${esc(u)}</span></div>${chartSvg(R.dates, lines, f)}<div class="ctip" hidden></div>${tbl}`;
  attachChart(box, R.dates, lines, f);
}
const vclass = (k) => (k.verdict.startsWith('better') ? 'good' : k.verdict.startsWith('worse') ? 'bad' : 'flat');
const badgeHtml = (b) => `<span class="badge b-${b}">${esc(t(`badge.${b}`))}${info(t(`badgeInfo.${b}`))}</span>`;
const absTxt = (k) => { const reg = REG[k.key]; const u = (lang() === 'en' ? reg?.unitEn : reg?.unit) || ''; const d = Math.abs(k.absA?.mean ?? 0) < 10 ? 2 : Math.abs(k.absA?.mean ?? 0) < 100 ? 1 : 0; return `${fmt(k.absA?.mean, d)} → ${fmt(k.absB?.mean, d)} ${u}`.trim(); };
const sanityHtml = (k) => { const f = sanityFlag(k); return f ? `<span class="badge b-unusual">${esc(U('unusual'))}${info(L(SANITY[f.code]).replace('{a}', fmt(f.a, 1)).replace('{b}', fmt(f.b, 1)))}</span>` : ''; };
const howBtn = (pi, k) => `<button type="button" class="linkbtn how" data-explain="${pi}:${k.key}">${esc(U('how'))}</button>`;
function resRow(k, pi = 0) {
  const m = k.rel?.mean ?? 0;
  const w = k.tiny ? 0 : Math.min(100, Math.abs(m));
  return `<div class="rrow"><div class="rrow-h"><span>${esc(t(`kpi.${k.key}`))}</span>${sanityHtml(k)}${badgeHtml(k.badge)}</div>
    <div class="rrow-v"><b class="v-${vclass(k)}"${k.tiny ? '' : ` data-pct="${m.toFixed(1)}"`}>${esc(chgTxt(k))}</b><div class="rbar"><i class="v-${vclass(k)}" style="--w:${w}%"></i></div></div>
    <div class="rrow-abs">${esc(absTxt(k))}</div>
    <div class="muted small">${!k.tiny && k.rel && k.rel.lo != null ? `${esc(t('r_ci'))}: ${ciTxt(k)} · ` : ''}${esc(t(`verdict.${k.verdict}`))} · ${howBtn(pi, k)}</div></div>`;
}
// bod 3: bez zadanej ceny AI najvyššia ročná cena, pri ktorej sa ešte oplatí; so zadanou cenou čistá úspora
function moneyAiRow(R, v) {
  const s0 = v.annualSaving?.mean; if (s0 == null || !isFinite(s0)) return '';
  const one = Number(R.moneyVals?.aiOneOff) || 0;
  if (R.moneyVals?.aiYearly != null) return `<div class="kv"><span>${esc(fx('netAi'))}</span><b>${fmt(s0 - R.moneyVals.aiYearly - one / 3, 0)} €</b></div>`;
  return `<div class="kv"><span>${esc(fx('breakEven'))}</span><b>${s0 - one / 3 > 0 ? `${fmt(s0 - one / 3, 0)} € / ${esc(lang() === 'en' ? 'year' : 'rok')}` : '—'}</b></div>`;
}
function moneyHtml(R) {
  const M = R.money;
  if (!M || !M.keys.length) return `<section class="card" id="sec-money"><h3>${esc(t('r_money'))}</h3><p class="muted">${esc(t('r_moneyNone'))}</p></section>`;
  return `<section class="card" id="sec-money"><h3>${esc(t('r_money'))}</h3><p class="muted small">${esc(t('r_moneyCov', { k: M.keys.length, n: COST_LINES.length }))}: ${M.keys.map(k => esc(t(`cost.${k}`))).join(', ')}</p><p class="muted small">${sectionCite('money')}</p>
    <div class="grid3">${['hitl', 'shadow', 'auto'].map(m => { const v = M.modes[m]; if (!v) return ''; const pb = v.payback ? paybackBand(v.payback.p50) : null; return `<div class="money m-${m}"><b>${esc(t(`modes.${m}`))}</b><span class="muted small">${esc(fx('vsRef', { m: t(`modes.${v.ref || 'baseline'}`) }))}</span>
      <div class="kv"><span>${esc(t('r_cost'))}</span><b class="${v.rel?.mean < 0 ? 'v-good' : 'v-bad'}"${isFinite(v.rel?.mean) ? ` data-pct="${v.rel.mean.toFixed(1)}"` : ''}>${fmtPct(v.rel?.mean)}</b></div>
      <div class="kv"><span>${esc(t('r_saving'))}</span><b>${isFinite(v.annualSaving?.mean) ? `<span data-count="${Math.round(v.annualSaving.mean)}">${fmt(v.annualSaving.mean, 0)}</span>` : '—'} €</b></div>
      ${pb ? `<div class="kv"><span>${esc(t('r_payback'))}</span><b>${esc(t(`payback.${pb}`))}</b></div>` : ''}
      ${moneyAiRow(R, v)}</div>`; }).join('')}</div>
    ${costTableHtml(R, MODES)}</section>`;
}
AFTER[6] = () => {
  countUp();
  drawChart();
  if (!reduced()) document.querySelectorAll('[data-pct]').forEach((el, i) => {
    const target = Number(el.dataset.pct);
    const t0 = performance.now() + i * 40;
    const tick = (now) => { const p = Math.min(1, Math.max(0, (now - t0) / 900)); const e = 1 - Math.pow(1 - p, 3); el.textContent = fmtPct(target * e); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
};

// ------------------------------------------------------------------ 8 export
VIEWS[7] = () => {
  setRegNames(Object.values(S.results?.regs || {})[0] || []);
  const full = buildExport(S);
  const filtered = filterExport(full, S.xsel);
  const sel = (key, list) => `<select data-about="${key}">${list.map(([v, l]) => `<option value="${v}" ${S.about[key] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const to = CONTACT.email ? t('e_sendTo', { email: CONTACT.email }) : t('e_sendAuthor');
  return `<section class="hero"><h1>${esc(t('e_title'))}</h1><p class="lead">${esc(t('e_lead'))}</p></section>
    <section class="card"><h3>${esc(t('e_about'))}</h3><div class="period">
      <label>${esc(t('e_size'))}${sel('size', STR[lang()].sizes)}</label><label>${esc(t('e_sector'))}${sel('sector', STR[lang()].sectors)}</label>
      <label>${esc(t('e_country'))}<select data-about="country"><option value="">—</option>${['SK', 'CZ', 'AT', 'DE', 'PL', 'HU', 'other'].map(c => `<option ${S.about.country === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
      <label class="block">${esc(t('e_comment'))}<textarea data-comment rows="3" placeholder="${esc(t('e_commentPh'))}">${esc(S.comment)}</textarea></label></section>
    <section class="card"><h3>${esc(t('e_preview'))}</h3><div class="xprev" id="xprev">${previewHtml(full, S.xsel)}</div>
      <details class="raw"><summary>${esc(t('e_raw'))}</summary><pre id="xraw">${esc(JSON.stringify(filtered, null, 2))}</pre></details>
      <details class="raw"><summary>${esc(t('e_schema'))}</summary><pre id="xschema">${esc(JSON.stringify(EXPORT_SCHEMA, null, 2))}</pre></details></section>
    <section class="card send"><div class="sendrow"><button type="button" class="btn primary big" data-json>${ICO.down}${esc(t('e_json'))}</button><button type="button" class="btn ghost big" data-pdf>${ICO.print}${esc(t('e_pdf'))}</button></div>
      <p class="muted small">${esc(t('e_pdfHint'))}</p><p><b>${esc(t('e_send', { to }))}</b></p>
      <button type="button" class="linkbtn danger" data-clear>${esc(t('e_clear'))}</button></section>
    <div id="printArea" class="print-only"></div>
    <div class="nav"><button type="button" class="btn ghost" data-back>← ${esc(t('back'))}</button><span></span></div>`;
};
function refreshPreview() {
  const full = buildExport(S);
  $('#xprev').innerHTML = previewHtml(full, S.xsel);
  $('#xraw').textContent = JSON.stringify(filterExport(full, S.xsel), null, 2);
}

// ------------------------------------------------------------------ výpočet
function recheck() { if (S.dataset) S.check = checkSetup(S.values, S.dataset); }

let worker = null, workerBroken = false;
function getWorker() {
  if (worker || workerBroken) return worker;
  try { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { workerBroken = true; worker = null; }
  return worker;
}
function runJobs(jobs, settings, onResult) {
  cancelFlag = false;
  const w = getWorker();
  if (!w) return runLocal(jobs, settings, onResult);
  return new Promise((resolve0, reject0) => {
    const resolve = (v) => { activeReject = null; resolve0(v); }, reject = (e) => { activeReject = null; reject0(e); };
    activeReject = reject0;
    const id = Math.random().toString(36).slice(2);
    let started = false;
    const onErr = (e) => { w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); if (!started) { workerBroken = true; worker = null; S.runInfo.fallback = true; runLocal(jobs, settings, onResult).then(resolve, reject); } else reject(new Error(e.message || 'worker')); };
    const onMsg = (e) => {
      const m = e.data;
      if (m.type === 'ready') { started = true; return; }
      if (m.id !== id) return;
      started = true;
      if (m.type === 'result') onResult(m.result, m.index, m.total);
      else if (m.type === 'done') { w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); resolve(); }
      else if (m.type === 'error') { w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); reject(new Error(m.message)); }
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    if (S.dsPosted !== S.dataset) { w.postMessage({ type: 'data', dataset: S.dataset }); S.dsPosted = S.dataset; }
    w.postMessage({ type: 'run', id, settings, jobs });
  });
}
// bod 33 revízie: zastavenie dlhého behu (hlavná simulácia, mapa prahov, citlivosť); údaje a formulár ostanú
let cancelFlag = false, activeReject = null;
function cancelRun() {
  cancelFlag = true;
  if (worker) { worker.terminate(); worker = null; S.dsPosted = null; }
  if (activeReject) { const r = activeReject; activeReject = null; r(new Error('cancelled')); }
}
async function runLocal(jobs, settings, onResult) {
  const { runJob } = await import('./runner.js');
  for (let k = 0; k < jobs.length; k++) {
    await new Promise(r => setTimeout(r, 30));
    if (cancelFlag) throw new Error('cancelled');
    onResult(runJob(S.dataset, settings, jobs[k]), k, jobs.length);
  }
}

async function startRun() {
  recheck();
  if (blockers().length) { S.showErrors = true; render(); return; }
  S.running = true; S.runs = []; S.results = null;
  const { settings, scInput, base } = toSettings(S.values, S.dataset);
  const per = S.period;
  const seeds = Array.from({ length: S.seeds }, (_, i) => i + 1);
  const calibOn = parseNum(S.values.measuredLph) > 0;
  const total = seeds.length * MODES.length + (calibOn ? 2 : 0);
  S.runInfo = { done: 0, total, t0: performance.now(), calibrating: calibOn, km: {}, n: {} };
  render();
  const params = (sc) => ({ from: per.from, to: per.to, warmupDays: per.warmupDays, ...base, sc });
  try {
    // kalibrácia: základný beh, porovnanie riadkov za hodinu s meraním, úprava času na riadok
    let sci = { ...scInput };
    S.calib = null; delete S.values.calibrated;
    if (calibOn) {
      const meas = parseNum(S.values.measuredLph);
      const lph = (r) => r.money.linesShipped / Math.max(1e-6, r.money.pickH + r.money.otH) / 1;
      let r0;
      await runJobs([{ mode: 'baseline', seed: 1, params: params(resolveScenario({ ...sci, seed: 1 }, GREEK_FALLBACK, {})) }], settings, (r) => { r0 = r; tick(r); });
      const sim0 = lph(r0), errBefore = ((sim0 - meas) / meas) * 100;
      S.calib = { meas, sim: sim0, errBefore, adjusted: false };
      // kalibrácia: všetky predvolené časy práce sa zmenia jedným koeficientom k (čas na riadok ~ k x pôvodný čas)
      if (Math.abs(errBefore) > 10) {
        const keys = CAL_KEYS.filter(k => S.check.origin[k] !== 'user');
        const base0 = Object.fromEntries(keys.map(k => [k, scInput[k] ?? defaultOf(k)]));
        let k = 1, sim = sim0, err = errBefore;
        for (let it = 0; it < 3 && Math.abs(err) > 5 && keys.length; it++) {
          k *= sim / meas;
          const cal = {};
          for (const key of keys) cal[key] = key === 'walkSpeed' ? Math.min(2, Math.max(0.3, base0[key] / k)) : Math.max(0, base0[key] * k);
          sci = { ...scInput, ...cal };
          let r1;
          await runJobs([{ mode: 'baseline', seed: 1, params: params(resolveScenario({ ...sci, seed: 1 }, GREEK_FALLBACK, {})) }], settings, (r) => { r1 = r; tick(r); });
          sim = lph(r1); err = ((sim - meas) / meas) * 100;
          S.values.calibrated = cal;
          if (it < 2 && Math.abs(err) > 5) S.runInfo.total++;
        }
        S.calib = { ...S.calib, adjusted: keys.length > 0, factor: k, keys, errAfter: err };
      } else { S.runInfo.done++; }
      S.runInfo.calibrating = false;
      S.runInfo.km = {}; S.runInfo.n = {};
    }
    S.lastRun = { settings, sci, base, per };
    const jobs = [];
    // neistota (spec 3.1): semienko > 1 = iný týždenný výber dopytu a posun predvolených parametrov ±20 %
    const org = { ...S.check.origin }; if (S.calib?.adjusted) for (const k of S.calib.keys) org[k] = 'calibrated';
    S.lastRun.org = org;
    for (const seed of seeds) { const { sc } = perturb(resolveScenario({ ...sci, seed }, GREEK_FALLBACK, {}), org, seed); for (const mode of MODES) jobs.push({ mode, seed, params: { ...params(sc), boot: true } }); }
    await runJobs(jobs, settings, (r) => { S.runs.push(r); tick(r); });
    S.usedSc = resolveScenario({ ...sci, seed: 1 }, GREEK_FALLBACK, {}); S.usedBase = base;
    S.results = computeResults();
    S.running = false;
    S.xsel = {};
    go(6);
    // bod 9: rýchla mapa prahov hneď po hlavnom behu, aby výsledky vždy odpovedali, aká presná musí byť AI
    setTimeout(() => runReadyMap(true), 50);
  } catch (e) {
    S.running = false;
    if (e.message === 'cancelled') { S.runInfo = null; S.runs = []; render(); return; }
    console.error(e);
    S.runInfo.error = e.message;
    render();
  }
}
function tick(r) {
  const R = S.runInfo;
  R.done++;
  if (r && r.totals) {
    R.km[r.mode] = (R.km[r.mode] || 0) + (r.totals.travel || 0); R.n[r.mode] = (R.n[r.mode] || 0) + 1;
  }
  const el = $('#prog');
  if (!el) return;
  el.style.width = `${(100 * R.done) / R.total}%`;
  const spent = (performance.now() - R.t0) / 1000;
  const eta = R.done ? (spent / R.done) * (R.total - R.done) : null;
  R.eta = eta ? fmtTime(eta) : null;
  $('#eta').textContent = R.eta ? t('s_left', { t: R.eta }) : '';
  $('.run-top .dim').textContent = t('s_run_of', { i: Math.min(R.done + 1, R.total), n: R.total });
  if (!R.calibrating) $('.run-top b').textContent = t('s_running');
  const baseKm = R.n.baseline ? R.km.baseline / R.n.baseline : null;
  for (const m of MODES) {
    if (!R.n[m]) continue;
    const v = R.km[m] / R.n[m];
    tween($(`#km-${m}`), v);
    const bar = $(`#lb-${m}`);
    if (bar) bar.style.width = `${baseKm ? Math.min(100, (100 * v) / baseKm) : 100}%`;
  }
  if (r?.spark?.length) {
    const lines = r.spark.map(x => x[1]);
    const mx = Math.max(1, ...lines);
    $('#spark')?.setAttribute('points', lines.map((v, i) => `${((i / Math.max(1, lines.length - 1)) * 300).toFixed(1)},${(58 - (v / mx) * 54).toFixed(1)}`).join(' '));
  }
}
function tween(el, to) {
  if (!el) return;
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  if (reduced()) { el.textContent = fmt(to, 0); return; }
  const t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / 700); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - p, 3)), 0); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function computeResults() { return computeResultsPure(S); }
// ---------------- citlivosť (tornádo): každý predpoklad -20 % / +20 %, opakovanie 1, porovnávaný režim -> AI + WMS ----------------
const torRunsN = () => 2 + TORNADO_PARAMS.filter(p => p.where !== 'money').length * 4;
function torInner(R) {
  const ref = R.ref || 'best';
  if (S.torRun) return `<p>${esc(torT('running', { i: S.torRun.i, n: S.torRun.n }))} <button type="button" class="btn ghost" data-cancel>${esc(t('s_stop'))}</button></p>`;
  const avail = TORNADO_METRICS.filter(k => R.tornado?.base[k] != null);
  return `<p class="muted small">${esc(torT('lead', { a: t(`modes.${ref}`), b: t('modes.hitl') }))} ${sectionCite('tornado')}</p>
    ${R.tornado ? `<label class="inline">${esc(torT('metric'))} <select data-tormetric>${avail.map(k => `<option value="${k}" ${R.torMetric === k ? 'selected' : ''}>${esc(k === 'cost' ? t('r_cost') : t(`kpi.${k}`))}</option>`).join('')}</select></label>${tornadoHtml(R.tornado, R.torMetric || avail[0])}` : ''}
    <p><button type="button" class="btn ghost" data-tornado>${esc(torT('run', { n: torRunsN() }))}</button></p>`;
}
async function runTornado() {
  const L0 = S.lastRun, R = S.results;
  if (!L0 || !R || S.torRun) return;
  const A = R.ref || 'best', B = 'hitl';
  const mk = (sciX, b) => ({ from: L0.per.from, to: L0.per.to, warmupDays: L0.per.warmupDays, ...b, sc: resolveScenario({ ...sciX, seed: 1 }, GREEK_FALLBACK, {}) });
  const sc0 = resolveScenario({ ...L0.sci, seed: 1 }, GREEK_FALLBACK, {});
  const jobs = [{ mode: A, seed: 1, params: mk(L0.sci, L0.base) }, { mode: B, seed: 1, params: mk(L0.sci, L0.base) }];
  const meta = [{ param: null }, { param: null }];
  const MV = R.moneyVals || {};
  const ctx = S.runs[0]?.ctx;
  const hasMoney = !!R.money?.keys?.length && ctx;
  // A12: peňažné vstupy netreba simulovať znova, mení sa len ocenenie tých istých dvoch behov
  const moneyRows = [];
  for (const p of TORNADO_PARAMS.filter(q => q.where === 'money')) {
    const cur = MV[p.key];
    if (!hasMoney || cur == null || !isFinite(cur) || cur === 0) continue;
    moneyRows.push({ p, lo: { ...MV, [p.key]: cur * (1 - TORNADO_PCT / 100) }, hi: { ...MV, [p.key]: cur * (1 + TORNADO_PCT / 100) } });
  }
  for (const p of TORNADO_PARAMS.filter(q => q.where !== 'money')) {
    const cur = p.where === 'sc' ? sc0[p.key] : L0.base[p.key];
    if (cur == null || !isFinite(cur) || cur === 0) continue;
    for (const f of [1 - TORNADO_PCT / 100, 1 + TORNADO_PCT / 100]) {
      let v = cur * f;
      if (p.int) { v = Math.max(1, Math.round(v)); if (v === cur) v = Math.max(1, cur + (f > 1 ? 1 : -1)); }
      const sciX = p.where === 'sc' ? { ...L0.sci, [p.key]: v } : L0.sci, bX = p.where === 'base' ? { ...L0.base, [p.key]: v } : L0.base;
      for (const mode of [A, B]) { jobs.push({ mode, seed: 1, params: mk(sciX, bX) }); meta.push({ param: p.key, side: f < 1 ? 'lo' : 'hi', mode }); }
    }
  }
  S.torRun = { i: 0, n: jobs.length };
  $('#tor').innerHTML = torInner(R);
  const out = new Array(jobs.length);
  try {
    await runJobs(jobs, L0.settings, (r, idx) => { out[idx ?? S.torRun.i] = r; S.torRun.i++; const el = $('#tor'); if (el) el.innerHTML = torInner(R); });
  } catch (e) { console.error(e); S.torRun = null; $('#tor').innerHTML = torInner(R); return; }
  const val = (r, k, mv = MV) => (k === 'cost' ? (hasMoney && r ? costLines(r, mv, ctx).total : null) : r?.totals[k]);
  const rel = (ra, rb, k, mv) => { const x = val(ra, k, mv), y = val(rb, k, mv); return x == null || y == null || Math.abs(x) < 1e-9 ? null : ((y - x) / Math.abs(x)) * 100; };
  const T = { base: {}, rows: [] };
  for (const k of TORNADO_METRICS) T.base[k] = rel(out[0], out[1], k);
  for (const p of TORNADO_PARAMS.filter(q => q.where !== 'money')) {
    const idx = (side, mode) => meta.findIndex(m => m.param === p.key && m.side === side && m.mode === mode);
    if (idx('lo', A) < 0) continue;
    for (const k of TORNADO_METRICS) T.rows.push({ param: p.key, metric: k, lo: rel(out[idx('lo', A)], out[idx('lo', B)], k), hi: rel(out[idx('hi', A)], out[idx('hi', B)], k) });
  }
  for (const m of moneyRows) T.rows.push({ param: m.p.key, metric: 'cost', lo: rel(out[0], out[1], 'cost', m.lo), hi: rel(out[0], out[1], 'cost', m.hi) });
  R.tornado = T; R.torMetric = TORNADO_METRICS.find(k => T.base[k] != null);
  S.torRun = null;
  $('#tor').innerHTML = torInner(R);
}
function supSensInner(R) {
  const ref = R.ref || 'best', min0 = S.lastRun?.base?.reviewMin ?? parseNum(S.values.reviewMin) ?? 0;
  if (S.supRun) return `<p class="muted small">${esc(supSensT('running', { i: S.supRun.i, n: S.supRun.n }))}</p>`;
  return `<h4>${esc(supSensT('title'))}</h4><p class="muted small">${esc(supSensT('lead', { ref: t(`modes.${ref}`), min: fmt(min0, 0) }))} ${sectionCite('supSens')}</p>
    ${supSensHtml(R)}
    <p><button type="button" class="btn ghost" data-supsens>${esc(supSensT('run'))}</button></p>`;
}
async function runSupSens() {
  const L0 = S.lastRun, R = S.results;
  if (!L0 || !R || S.supRun) return;
  const ref = R.ref || 'best', min0 = Math.max(0, Number(L0.base.reviewMin) || 0);
  const pcts = [50, 100, 150];
  const sc1 = resolveScenario({ ...L0.sci, seed: 1 }, GREEK_FALLBACK, {});
  const refRun = S.runs.find(r => r.mode === ref && r.seed === 1);
  const hitl100 = S.runs.find(r => r.mode === 'hitl' && r.seed === 1);
  const jobs = [];
  const needRef = !refRun;
  if (needRef) jobs.push({ mode: ref, seed: 1, params: { from: L0.per.from, to: L0.per.to, warmupDays: L0.per.warmupDays, ...L0.base, sc: sc1 } });
  for (const p of pcts) {
    if (p === 100 && hitl100) continue;
    const m = Math.round((min0 * p) / 100);
    jobs.push({ mode: 'hitl', seed: 1, pct: p, min: m, params: { from: L0.per.from, to: L0.per.to, warmupDays: L0.per.warmupDays, ...L0.base, reviewMin: m, sc: sc1 } });
  }
  S.supRun = { i: 0, n: jobs.length };
  const box = $('#supsens'); if (box) box.innerHTML = supSensInner(R);
  const got = [];
  try {
    await runJobs(jobs, L0.settings, (r) => { got.push(r); S.supRun.i++; const el = $('#supsens'); if (el) el.innerHTML = supSensInner(R); });
  } catch (e) { console.error(e); S.supRun = null; if ($('#supsens')) $('#supsens').innerHTML = supSensInner(R); return; }
  const rRef = needRef ? got.shift() : refRun;
  const rel = (ra, rb, k) => { const x = ra?.totals[k], y = rb?.totals[k]; return x == null || y == null || Math.abs(x) < 1e-9 ? null : ((y - x) / Math.abs(x)) * 100; };
  const cols = pcts.map(p => {
    const m = Math.round((min0 * p) / 100);
    const run = p === 100 && hitl100 ? hitl100 : got.shift();
    const rels = {}; for (const k of TORNADO_METRICS) rels[k] = rel(rRef, run, k);
    return { pct: p, min: m, rev: run?.review, rel: rels };
  });
  R.supSens = { ref, cols };
  S.supRun = null;
  if ($('#supsens')) $('#supsens').innerHTML = supSensInner(R);
}

// ---------------- pripravenosť: mapa prahov kvalita AI × čas vedúceho (revízia témy 2026-11-25) ----------------
function readyAxes() {
  const L0 = S.lastRun;
  const supMin = Math.max(0, Math.round(Number(L0?.base?.reviewMin) || 0));
  const sc1 = L0 ? resolveScenario({ ...L0.sci, seed: 1 }, GREEK_FALLBACK, {}) : {};
  const yourErr = Math.max(0, Number(sc1.aiErrPct) || 0);
  const sups = [...new Set([...RM_SUPS, ...(supMin > 0 ? [supMin] : [])])].sort((a, b) => a - b);
  const errs = [...new Set([...RM_ERRS, yourErr])].sort((a, b) => a - b);
  return { L0, supMin, sc1, yourErr, sups, errs };
}
// quick = rýchla mapa po hlavnom behu (bod 9 revízie): 1 opakovanie, len čas vedúceho firmy a AI sama
function readyPlan(quick = false) {
  // kritická revízia A3 (2026-11-25): každá bunka = RM_REPS opakovaní rovnako ako hlavné behy
  // (semienko 1 = pôvodné objednávky; 2+ = blokový bootstrap týždňov a posun predvolených hodnôt), porovnané párovo s dobrou praxou toho istého semienka
  const { L0, supMin, yourErr, sups: supsAll, errs } = readyAxes();
  const sups = quick ? [supMin > 0 ? supMin : 30] : supsAll;
  const reps = Array.from({ length: quick ? 1 : RM_REPS }, (_, i) => i + 1);
  const scs = {};
  const scOf = (seed) => (scs[seed] ||= perturb(resolveScenario({ ...L0.sci, seed }, GREEK_FALLBACK, {}), L0.org || {}, seed).sc);
  const find = (mode, seed) => S.runs.find(r => r.mode === mode && r.seed === seed);
  const mk = (e, min, seed) => ({ from: L0.per.from, to: L0.per.to, warmupDays: L0.per.warmupDays, ...L0.base, ...(min != null ? { reviewMin: min } : {}), boot: true, sc: { ...scOf(seed), aiErrPct: e } });
  const cells = [], jobs = [];
  const slot = (mode, e, min, seed, reuse) => { const run = reuse ? find(mode, seed) : null; return run ? { run } : { job: jobs.push({ mode, seed, params: mk(e, min, seed) }) - 1 }; };
  for (const e of errs) {
    for (const m of sups) cells.push({ err: e, sup: m, runs: reps.map(s => slot('hitl', e, m, s, e === yourErr && m === supMin)) });
    cells.push({ err: e, sup: 'auto', runs: reps.map(s => slot('auto', e, null, s, e === yourErr)) });
  }
  const refs = reps.map(s => slot('best', yourErr, null, s, true));
  return { cells, jobs, refs, supMin, yourErr, reps: reps.length };
}
function readyInner(R) {
  const { supMin } = readyAxes();
  return readinessHtml(R, S.report, S.values, { running: S.readyRun, supMin, nRuns: S.lastRun ? readyPlan().jobs.length : 0, reps: RM_REPS });
}
function redrawReady(R) { const el = $('#sec-ready'); if (el) el.outerHTML = readyInner(R); }
async function runReadyMap(quick = false) {
  const R = S.results;
  if (!S.lastRun || !R || S.readyRun) return;
  const plan = readyPlan(quick);
  S.readyRun = { i: 0, n: plan.jobs.length, quick };
  redrawReady(R);
  const out = new Array(plan.jobs.length);
  try {
    await runJobs(plan.jobs, S.lastRun.settings, (r, idx) => { out[idx ?? S.readyRun.i] = r; S.readyRun.i++; const el = $('#rmap'); if (el) el.innerHTML = `<p class="muted small">${esc(rx(S.readyRun.quick ? 'runningQuick' : 'running', { i: S.readyRun.i, n: S.readyRun.n }))}</p>`; });
  } catch (e) { console.error(e); S.readyRun = null; redrawReady(R); return; }
  const pick = (x) => x.run || out[x.job];
  const refs = plan.refs.map(pick);
  const cells = plan.cells.map(c => ({ err: c.err, sup: c.sup, runs: c.runs.map(pick) }));
  if (S.results !== R) return; // medzitým nový beh
  R.readyMap = { ...evalMapFull(R, refs, cells, S.runs[0]?.ctx), yourErr: plan.yourErr, quick };
  S.readyRun = null;
  redrawReady(R);
  // otázka 2 a nadpis závisia od mapy
  const sm = readyAxes().supMin, qs = $('#sec-q'), rh = $('#rhero'), hh = readinessHero(R, sm);
  if (qs) qs.outerHTML = questionsHtml(R, sm);
  if (rh && hh) rh.textContent = hh;
}

// ------------------------------------------------------------------ udalosti
// okno (drawer / metodika); Esc ho zavrie, fokus ide na tlačidlo Zavrieť a po zatvorení sa vráti na spúšťač
let lastTrigger = null;
function openOverlay(html, trigger = document.activeElement) {
  lastTrigger = trigger;
  let d = document.getElementById('ovl');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'ovl'; d.className = 'ovl'; d.setAttribute('aria-modal', 'true'); document.body.appendChild(d);
    d.addEventListener('click', (ev) => { if (ev.target === d) d.close(); });
    d.addEventListener('close', () => { if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus(); });
  }
  d.innerHTML = `<div class="ovl-in" tabindex="-1"><button type="button" class="btn ghost ovl-x" data-ovlclose>${esc(U('close'))} ✕</button>${html}</div>`;
  if (!d.open) d.showModal();
  d.querySelector('.ovl-in').scrollTop = 0;
  d.querySelector('[data-ovlclose]').focus();
}
document.addEventListener('keydown', (e) => {
  // B4: prepínač modulu aj klávesom Enter (medzerník prepína checkbox natívne)
  if (e.key === 'Enter' && e.target?.matches?.('input[type=checkbox][data-sw]')) { e.preventDefault(); e.target.click(); return; }
  if (e.key === 'Escape') {
    const a = document.activeElement;
    if (a && a.classList?.contains('info')) { a.blur(); }
  }
});
document.addEventListener('click', async (e) => {
  const ex = e.target.closest?.('[data-explain]');
  if (ex && S.results) { const [pi, key] = ex.dataset.explain.split(':'); const k = S.results.pairs[Number(pi)]?.kpis.find(x => x.key === key); if (k) openOverlay(drawerHtml(S.results, k)); return; }
  const rj = e.target.closest?.('[data-ref]');
  if (rj) { e.preventDefault(); let el = document.getElementById(`ref-${rj.dataset.ref}`); if (!el) { openOverlay(methodologyHtml('')); el = document.getElementById(`ref-${rj.dataset.ref}`); } if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } return; }
  const mb = e.target.closest?.('[data-meth]');
  if (mb) { openOverlay(methodologyHtml(mb.dataset.meth)); const f = mb.dataset.meth && document.getElementById(`m-${mb.dataset.meth}`); if (f) f.scrollIntoView({ block: 'start' }); return; }
  if (e.target.closest?.('[data-study]')) { openOverlay(studyHtml()); return; }
  if (e.target.closest?.('[data-privacy]')) {
    const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';
    openOverlay(privacyProofHtml(csp, BUILD, BUILD_SHA256, APP_SHA256));
    return;
  }
  if (e.target.closest?.('[data-tornado]')) { runTornado(); return; }
  if (e.target.closest?.('[data-supsens]')) { runSupSens(); return; }
  if (e.target.closest?.('[data-cancel]')) { cancelRun(); return; }
  if (e.target.closest?.('[data-readymap]')) { runReadyMap(); return; }
  const qm = e.target.closest?.('[data-qmode]');
  if (qm) { S.quickMode = qm.dataset.qmode === '1'; return render(true); }
  if (e.target.closest?.('[data-savecfg]')) {
    const cleanValues = Object.fromEntries(Object.entries(S.values).filter(([k]) => k !== 'calibrated'));
    const payload = { format: 'wms-lab-settings', formatVersion: 1, appVersion: VERSION, build: BUILD, saved: new Date().toISOString().slice(0, 10),
      note: 'Contains only form settings (no order, item or stock data).', values: cleanValues, seeds: S.seeds, period: S.period ? { warmupDays: S.period.warmupDays } : null, about: S.about };
    download(`wms-lab-settings-${payload.saved}.json`, JSON.stringify(payload, null, 2));
    return;
  }
  if (e.target.closest?.('[data-dllog]') && S.runs) {
    const m = document.querySelector('[data-logmode]')?.value || 'hitl';
    const r = S.runs.find(x => x.mode === m && x.decisions);
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['date;type;ref;status;text', ...(r?.decisions || []).map(x => [x.date, x.type, x.ref, x.status, x.text].map(q).join(';'))].join('\n');
    download(`wms-lab-decisions-${m}.csv`, '﻿' + csv, 'text/csv');
    return;
  }
  if (e.target.closest?.('[data-ovlclose]')) { document.getElementById('ovl')?.close(); return; }
  if (e.target.closest?.('[data-dlasm]') && S.results) { download(`wms-lab-assumptions-${(S.results.repro?.assumptionsHash || '').slice(0, 8)}.json`, JSON.stringify({ app: { version: VERSION, build: BUILD }, seeds: S.results.repro?.seeds, assumptionsHash: S.results.repro?.assumptionsHash, assumptions: S.results.assumptions.map(x => ({ key: x.key, label: L(x.label), value: x.value, unit: x.unit, origin: x.origin, sourceType: x.sourceType, source: x.source, allowedRange: x.allowed, plausibleRange: x.plausible, plausibleKind: x.plausibleKind, plausibleCitation: x.plausibleCite ? L(x.plausibleCite) : null })) }, null, 2), 'application/json'); return; }
  const el = e.target.closest('button, [data-go]');
  if (!el) return;
  const d = el.dataset;
  if (d.guide !== undefined) { setGuide(d.guide === 'on'); render(true); if (d.guide === 'on') startTour(S.step); return; } // tour
  if (d.tour !== undefined) return startTour(S.step); // tour
  if (d.go !== undefined) return go(Number(d.go));
  if (d.lang) { setLang(d.lang); try { localStorage.setItem('wms-lab-lang', d.lang); } catch { /* súkromné okno */ } return render(true); }
  if (d.start !== undefined) { S.demo = false; return go(1); }
  if (d.demo !== undefined) {
    S.sel = demoTables(lang(), { dirty: d.demo === 'dirty' }).map(tb => ({ fileName: lang() === 'en' ? 'demo.xlsx' : 'ukazka.xlsx', table: tb, ...guessKind(tb) }));
    invalidate(); S.demo = true;
    S.fileMsgs = [{ kind: 'ok', text: t('d_demoLoaded') }];
    S.values = { workdays: [1, 2, 3, 4, 5, 6], holidays: 'SK', aisles: '6', baysPerSide: '20', levels: '4', pickers: '2', productiveH: '7', baselineSafetyDays: '10', orderCoverDays: '21', reviewMin: '45',
      // vymyslená firma: sadzby, aby ukážka ukázala aj peniaze a mapu pripravenosti podľa nákladov (dajú sa zmeniť v kroku Peniaze)
      wage: '13', otPremium: '25', supWage: '20', holdingPct: '20' };
    return go(1);
  }
  if (d.template !== undefined) {
    const blob = await templateXlsx(lang(), templateGuide());
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = lang() === 'en' ? 'wms-lab-template.xlsx' : 'wms-lab-sablona.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    return;
  }
  if (d.rmfile !== undefined) { S.sel.splice(Number(d.rmfile), 1); invalidate(); return render(true); }
  if (d.check !== undefined) return checkData();
  if (d.next !== undefined) {
    recheck();
    // bod 20: neplatná hodnota na tomto kroku zastaví „Pokračovať“ a ukáže chybu pri poli
    const stepOf = (k) => (['modules', 'money', 'decl'].includes(FIELD[k]?.group) ? 4 : 3);
    const bad = (S.check?.errors || []).filter(x => stepOf(x.key) === S.step);
    if (bad.length) { S.showErrors = true; render(true); const fEl = document.getElementById(`f-${bad[0].key}`); fEl?.scrollIntoView({ block: 'center' }); fEl?.focus?.(); return; }
    return go(S.step + 1);
  }
  if (d.back !== undefined) { if (S.runInfo?.error) S.runInfo = null; return go(S.step - 1); }
  if (d.day !== undefined) {
    const v = new Set(S.values.workdays || []); const n = Number(d.day);
    v.has(n) ? v.delete(n) : v.add(n);
    S.values.workdays = [...v].sort(); recheck(); return render(true);
  }
  if (d.days) { S.values.workdays = d.days.split(',').map(Number); recheck(); return render(true); }
  if (d.fix) { S.showErrors = true; go(Number(d.step)); const f = document.getElementById(`f-${d.fix}`) || $('[data-per]'); f?.scrollIntoView({ block: 'center' }); f?.focus?.(); return; }
  if (d.run !== undefined) return startRun();
  if (d.leg) { S.results.hidden[d.leg] = !S.results.hidden[d.leg]; el.classList.toggle('off'); return drawChart(); }
  if (d.refmode !== undefined && S.results) { S.results.ref = d.refmode; return render(true); } // data-ref patrí odkazom na literatúru
  if (d.tab !== undefined) { S.results.tab = Number(d.tab); return render(true); }
  if (d.json !== undefined) {
    const out = filterExport(buildExport(S), S.xsel);
    return download(`wms-lab-${lang() === 'en' ? 'results' : 'vysledky'}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(out, null, 2));
  }
  if (d.pdf !== undefined) {
    const full = buildExport(S);
    const filtered = filterExport(full, S.xsel);
    $('#printArea').innerHTML = `<h1>${esc(t('appName'))}: ${esc(t('r_title'))}</h1><p>${esc(new Date().toISOString().slice(0, 10))} · ${esc(t('footerVersion', { v: VERSION, d: BUILT }))}</p><p>${esc(full.privacy)}</p>${previewHtml(full, S.xsel, true)}<h3>JSON</h3><pre>${esc(JSON.stringify(filtered, null, 2))}</pre>`;
    return window.print();
  }
  if (d.clear !== undefined) { if (confirm(t('e_clearConfirm'))) location.reload(); }
});
// bod 20 revízie: kontrola poľa pri písaní aj pri zmene (vloženie, automatické vyplnenie, opustenie poľa)
document.addEventListener('change', (e) => { const el = e.target; if (el.dataset?.f && el.tagName === 'INPUT' && el.type === 'text' && S.values[el.dataset.f] !== el.value) el.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('focusout', (e) => { const el = e.target; if (el.dataset?.f && el.tagName === 'INPUT' && el.type === 'text' && String(S.values[el.dataset.f] ?? '') !== el.value) el.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.f) {
    S.values[el.dataset.f] = el.value;
    recheck();
    const fd = FIELD[el.dataset.f];
    const wrap = el.closest('.field');
    if (wrap && fd) {
      const chip = wrap.querySelector('.chip');
      if (chip) { const blank = el.value.trim() === ''; chip.classList.toggle('own', !blank); chip.textContent = blank ? t('f_defaultChip') : t('f_ownChip'); }
      const err = fieldError(fd);
      const req = fd.role === 'required' || fd.role === 'module';
      const show = (S.showErrors && req && el.value.trim() === '') || err;
      wrap.classList.toggle('bad', !!show);
      if (el.tagName === 'INPUT') el.setAttribute('aria-invalid', show ? 'true' : 'false');
      if (fd.module) { const mb = document.querySelector(`[data-modfill="${fd.module}"]`); if (mb) mb.textContent = S.showErrors && moduleIncomplete(fd.module) ? t('f_moduleFill') : ''; }
      wrap.querySelector('.ferr').textContent = show ? (err || t('f_missing')) : '';
    }
    if (['leadDays', 'orderCoverDays'].includes(el.dataset.f)) S.period = null;
    if (['aisles', 'baysPerSide', 'levels', 'aisleSpacing', 'bayWidth'].includes(el.dataset.f) && $('#layout-schem')) $('#layout-schem').outerHTML = layoutSchematicHtml();
    if (fd?.key === 'measuredLph' && $('#estimate')) $('#estimate').textContent = t('m_estimate', estimateRuns());
  }
  if (el.dataset.per) {
    S.period = { ...S.period, [el.dataset.per]: el.dataset.per === 'warmupDays' ? Math.max(0, Math.round(parseNum(el.value) || 0)) : el.value };
  }
  if (S.results && (el.dataset.aicq !== undefined || el.dataset.aictin !== undefined || el.dataset.aictout !== undefined)) {
    const A = S.results.aic;
    if (el.dataset.aicq !== undefined) A.q = el.value.slice(0, 80);
    const n = Math.round(parseNum(el.value));
    if (el.dataset.aictin !== undefined && n > 0) A.tin = Math.min(1e6, n);
    if (el.dataset.aictout !== undefined && n > 0) A.tout = Math.min(1e6, n);
    $('#aictable').innerHTML = aicTable(S.results); return;
  }
  if (el.dataset.comment !== undefined) { S.comment = el.value.slice(0, 2000); refreshPreview(); }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  const d = el.dataset;
  if (d.kind !== undefined) { const s = S.sel[Number(d.kind)]; s.kind = el.value || null; if (s.kind) { const g = guessKind({ ...s.table, name: s.kind === 'orders' ? 'orders' : s.kind === 'items' ? 'items' : 'stock' }); s.mapping = g.kind === s.kind ? g.mapping : {}; } invalidate(); return render(true); }
  if (d.map !== undefined) { const s = S.sel[Number(d.map)]; if (el.value === '') delete s.mapping[d.role]; else s.mapping[d.role] = Number(el.value); invalidate(); return render(true); }
  if (d.unit !== undefined) { S.sel[Number(d.unit)].units[d.u] = el.value; invalidate(); return; }
  if (d.f && el.tagName === 'SELECT') { S.values[d.f] = el.value; recheck(); return render(true); }
  if (d.sw) { S.values[d.sw] = el.checked; recheck(); render(true); document.getElementById(`sw-${d.sw}`)?.focus(); return; } // B4: fokus ostane na prepínači
  if (d.per) { render(true); return; }
  if (S.results && (d.aicmode !== undefined || d.aicprov !== undefined || d.aiceff !== undefined || d.aicsort !== undefined)) {
    const A = S.results.aic;
    if (d.aicmode !== undefined) A.mode = el.value;
    if (d.aicprov !== undefined) A.prov = el.value;
    if (d.aiceff !== undefined) A.eff = el.value;
    if (d.aicsort !== undefined) A.sort = el.value;
    $('#aictable').innerHTML = aicTable(S.results); return;
  }
  if (d.regmode !== undefined) { S.results.regMode = el.value; $('#regs').innerHTML = regsInner(S.results); return; }
  if (d.regfilter !== undefined) { S.results.regFilter = el.value; $('#regs').innerHTML = regsInner(S.results); return; }
  if (d.tormetric !== undefined && S.results) { S.results.torMetric = el.value; $('#tor').innerHTML = torInner(S.results); return; }
  if (d.chart !== undefined) { S.results.chartKpi = el.value; return drawChart(); }
  if (d.smooth !== undefined) { S.results.smooth = el.checked; return drawChart(); }
  if (d.seeds !== undefined) { S.seeds = Number(el.value); return render(true); }
  if (d.about) { S.about[d.about] = el.value; return refreshPreview(); }
  if (d.xsel) { S.xsel[d.xsel] = el.checked; return refreshPreview(); }
  if (d.loadcfg !== undefined && el.files?.[0]) {
    el.files[0].text().then(txt => {
      try {
        const j = JSON.parse(txt);
        if (!j || typeof j.values !== 'object') throw new Error('format');
        const next = { workdays: Array.isArray(j.values.workdays) ? j.values.workdays.filter(x => Number.isInteger(x) && x >= 0 && x <= 6) : S.values.workdays };
        for (const fd of FIELDS) if (fd.key !== 'workdays' && j.values[fd.key] !== undefined) next[fd.key] = fd.type === 'bool' ? !!j.values[fd.key] : String(j.values[fd.key]);
        S.values = next;
        if ([5, 10, 20, 30].includes(Number(j.seeds))) S.seeds = Number(j.seeds);
        if (j.about && typeof j.about === 'object') S.about = { size: j.about.size || '', sector: j.about.sector || '', country: j.about.country || '' };
        S.period = null; recheck();
        S.cfgMsg = { kind: 'ok', text: t('f_cfgLoaded') };
      } catch {
        S.cfgMsg = { kind: 'err', text: t('f_cfgErr') };
      }
      render(true);
    });
    return;
  }
});
// bublina „i“ nesmie vyjsť mimo obrazovky
const edge = (e) => { const b = e.target.closest?.('.info'); if (!b) return; const r = b.getBoundingClientRect(); b.classList.toggle('edge-l', r.left < 160); b.classList.toggle('edge-r', !b.classList.contains('edge-l') && innerWidth - r.right < 160); };
document.addEventListener('mouseover', edge);
document.addEventListener('focusin', edge);
document.addEventListener('wms-guide-changed', () => render(true)); // tour: vypnuté priamo z prehliadky
window.addEventListener('beforeunload', (e) => { if (S.dataset || S.sel.length) { e.preventDefault(); e.returnValue = ''; } });

function templateGuide() {
  const en = lang() === 'en';
  return [
    [en ? 'WMS Lab template' : 'Šablóna WMS Lab', ''],
    [en ? 'Orders' : 'Objednavky', en ? 'Required. One row = one item in an order. Columns: order number, date, item code, quantity. Time, customer and destination are optional (they enable the cut-off and delivery modules).' : 'Povinné. Jeden riadok = jedna položka v objednávke. Stĺpce: číslo objednávky, dátum, kód položky, množstvo. Čas, zákazník a cieľ sú voliteľné (zapnú moduly uzávierky a rozvozu).'],
    [en ? 'Items' : 'Polozky', en ? 'Recommended. One row per item. Dimensions and weight are for ONE case (the unit you pick); if you pick single pieces, enter the piece and case pack 1.' : 'Odporúčané. Jeden riadok na položku. Rozmery a hmotnosť sú pre JEDNO balenie (to, čo sa vychystáva); ak vychystávate po kusoch, zadajte kus a balenie 1.'],
    [en ? 'Stock' : 'Zasoby', en ? 'Optional. Stock per item at the start of the period you want to simulate.' : 'Voliteľné. Zásoba každej položky na začiatku obdobia, ktoré chcete simulovať.'],
    [en ? 'Your own export' : 'Vlastný export', en ? 'You do not have to use this template. Any Excel or CSV with similar columns works; the simulator recognises Slovak, Czech, English and German column names and lets you fix the mapping.' : 'Šablónu používať nemusíte. Stačí ľubovoľný Excel alebo CSV s podobnými stĺpcami; simulátor rozpozná slovenské, české, anglické a nemecké názvy a priradenie sa dá opraviť.'],
    [en ? 'Privacy' : 'Súkromie', en ? 'The file is read only in your browser and is never uploaded.' : 'Súbor sa číta len vo vašom prehliadači a nikam sa nenahráva.'],
  ];
}

function countUp() {
  if (reduced()) return;
  document.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count); const t0 = performance.now();
    const step = (now) => { const p = Math.min(1, (now - t0) / 900); el.textContent = fmt(to * (1 - Math.pow(1 - p, 3)), 0); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

// ------------------------------------------------------------------ štart (úvodná obrazovka)
(async function boot() {
  try { const l = localStorage.getItem('wms-lab-lang'); if (l) setLang(l); else if (!/^sk|^cs/.test(navigator.language || '')) setLang('en'); } catch { /* súkromné okno */ }
  window.__wmsBooted = true;
  const t0 = performance.now();
  const sp = document.getElementById('splash');
  if (sp) { sp.querySelector('[data-t="tag"]').textContent = t('tagline'); sp.querySelector('[data-t="load"]').textContent = t('loading'); sp.querySelector('[data-t="priv"]').textContent = t('privacyShort'); }
  render();
  const wait = Math.max(0, (reduced() ? 300 : 1400) - (performance.now() - t0));
  setTimeout(() => { sp?.classList.add('gone'); setTimeout(() => sp?.remove(), 600); }, wait);
})();

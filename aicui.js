// Sekcia „Cena AI a návratnosť (ROI)“ na stránke výsledkov.
// Všetko sa počíta v prehliadači z výsledkov simulácie; do exportu nejde nič.
import { t, lang } from './i18n.js';
import { sectionCite } from './explain.js';
import { fx } from './fixui.js';
import { ROWS, PROVIDERS, FX, PRICES_DATE, AA_URL, rowPriceUrl, ratio, callCost, CALL_KINDS } from './aicost.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const loc = () => (lang() === 'en' ? 'en-GB' : 'sk-SK');
const fmt = (x, d = 0) => (x == null || !isFinite(x) ? '—' : Number(x).toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }));
const fmtPct = (x, d = 0) => (x == null || !isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)} %`);
const info = (text) => `<button type="button" class="info" aria-label="i"><span aria-hidden="true">i</span><span class="tip" role="tooltip">${esc(text)}</span></button>`;
const eur = (v) => (v == null || !isFinite(v) ? '—' : `${fmt(v, v < 10 ? 2 : 0)} €`);
const num3 = (v) => fmt(v, v < 1 ? 3 : 2).replace(/([,.]\d*?)0+$/, '$1').replace(/[,.]$/, '');
const dateTxt = () => (lang() === 'en' ? PRICES_DATE : PRICES_DATE.split('-').reverse().map(Number).join('. '));
const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)} ↗</a>`;

export const EFF_ORDER = ['none', 'low', 'medium', 'on', 'high', 'xhigh', 'max'];
export const AIC_MODES = ['hitl', 'auto', 'shadow'];
export const aicDefaults = () => ({ mode: 'hitl', q: '', prov: 'all', eff: 'all', sort: 'cheap', tin: 2000, tout: 300 });

export function aicHtml(R) {
  const A = R.aic;
  const sel = (attr, opts, cur) => `<select ${attr}>${opts.map(([v, l]) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  return `<p class="msg warn small">${esc(fx('llmNote'))}</p><p class="muted small">${esc(t('aic_lead', { d: dateTxt() }))}</p>
    <div class="chart-ctl">
      <label class="inline">${esc(t('reg_mode'))} ${sel('data-aicmode', AIC_MODES.map(m => [m, t(`modes.${m}`)]), A.mode)}</label>
      <label class="inline aic-q">${esc(t('aic_search'))} <input type="search" data-aicq value="${esc(A.q)}" placeholder="${esc(t('aic_searchPh'))}"></label>
      <label class="inline">${esc(t('aic_prov'))} ${sel('data-aicprov', [['all', t('aic_all')], ...Object.entries(PROVIDERS).map(([k, p]) => [k, p.name])], A.prov)}</label>
      <label class="inline">${esc(t('aic_eff'))} ${sel('data-aiceff', [['all', t('aic_all')], ...EFF_ORDER.map(e => [e, t(`eff.${e}`)])], A.eff)}</label>
      <label class="inline">${esc(t('aic_sort'))} ${sel('data-aicsort', ['cheap', 'dear', 'roi', 'name'].map(s => [s, t(`aicSort.${s}`)]), A.sort)}</label>
    </div>
    <div class="aic-assume"><span class="badge b-estimate">${esc(t('aic_assume'))}</span>
      <label class="inline">${esc(t('aic_tin'))}${info(t('aic_tinInfo'))} <input type="number" min="1" step="100" data-aictin value="${A.tin}"></label>
      <label class="inline">${esc(t('aic_tout'))}${info(t('aic_toutInfo'))} <input type="number" min="1" step="50" data-aictout value="${A.tout}"></label>
    </div>
    <div id="aictable">${aicTable(R)}</div>
    <p class="muted small">${esc(t('aic_caveat'))}</p>
    <p class="small aic-src"><b>${esc(t('aic_src'))}:</b> ${Object.values(PROVIDERS).map(p => link(p.price, p.name)).join(' · ')} · ${link(AA_URL, t('aic_srcAA'))} · ${link(FX.url, t('aic_srcFx'))}</p><p class="small">${sectionCite('roi')}</p>`;
}

function saving(R) { return R.money?.modes?.[R.aic.mode]?.annualSaving || null; }

export function aicRows(R) {
  const A = R.aic, C = R.aiCalls[A.mode];
  const words = A.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const Sv = saving(R);
  const other = (R.moneyVals.aiYearly || 0) + (R.moneyVals.aiOneOff || 0);
  const roiOf = (s, cost) => (s != null && cost > 0 ? ((s - cost) / cost) * 100 : null);
  const rows = ROWS
    .filter(r => (A.prov === 'all' || r.p === A.prov) && (A.eff === 'all' || r.e === A.eff))
    .filter(r => { const hay = `${PROVIDERS[r.p].name} ${r.m} ${r.api} ${r.e} ${t(`eff.${r.e}`)}`.toLowerCase(); return words.every(w => hay.includes(w)); })
    .map(r => {
      const c = callCost(r, A.tin, A.tout);
      const month = C ? C.perMonth * c.eur : null, year = month == null ? null : month * 12;
      const cost = year == null ? null : year + other;
      return { r, c, month, year, cost, roi: roiOf(Sv?.mean, cost), roiLo: roiOf(Sv?.lo, cost), roiHi: roiOf(Sv?.hi, cost) };
    });
  const by = {
    cheap: (x, y) => x.month - y.month, dear: (x, y) => y.month - x.month,
    roi: (x, y) => (y.roi ?? -1e18) - (x.roi ?? -1e18),
    name: (x, y) => x.r.m.localeCompare(y.r.m) || EFF_ORDER.indexOf(x.r.e) - EFF_ORDER.indexOf(y.r.e),
  };
  return rows.sort(by[A.sort] || by.cheap);
}

function costTip(R, x, C) {
  const r = x.r, A = R.aic, k = fmt(ratio(r), 2);
  const parts = [t('aicTip.price', { m: r.m, i: num3(r.in), o: num3(r.out), p: PROVIDERS[r.p].name, d: dateTxt() })];
  if (r.note) parts.push(t(`aicNote.${r.note}`));
  parts.push(r.e === 'none' ? t('aicTip.none') : t('aicTip.reason', { e: t(`eff.${r.e}`), rt: fmt(r.rt), at: fmt(r.at), n: r.aaName, k }));
  parts.push(t('aicTip.call', { ti: fmt(A.tin), i: num3(r.in), to: fmt(A.tout), k, o: num3(r.out), usd: fmt(x.c.usd, 5), eur: fmt(x.c.eur, 5), fx: fmt(FX.usdPerEur, 4) }));
  parts.push(t('aicTip.month', { n: fmt(C.perMonth), eur: fmt(x.c.eur, 5), m: eur(x.month), y: eur(x.year) }));
  return parts.join(' ');
}

function roiTip(R, x) {
  const Sv = saving(R), mv = R.moneyVals;
  const given = (v) => (v == null ? t('aicTip.notGiven') : eur(v));
  return t('aicTip.roi', { s: eur(Sv.mean), lo: eur(Sv.lo), hi: eur(Sv.hi), y: eur(x.year), a: given(mv.aiYearly), o: given(mv.aiOneOff), c: eur(x.cost), roi: fmtPct(x.roi), rl: fmtPct(x.roiLo), rh: fmtPct(x.roiHi) });
}

export function aicTable(R) {
  const A = R.aic, C = R.aiCalls[A.mode];
  if (!C || !C.perMonth) return `<p class="muted">${esc(t('aic_noCalls'))}</p>`;
  const rows = aicRows(R);
  const hasSave = saving(R)?.mean != null;
  // B3: pri zápornej úspore je návratnosť „n/a“ (nie takmer rovnaké záporné % pre každý model); cena API ako podiel zadanej ročnej ceny AI
  const negSave = hasSave && saving(R).mean <= 0;
  const aiY = R.moneyVals?.aiYearly || 0;
  const kinds = CALL_KINDS.filter(k => C.byKind[k] > 0).map(k => `${t(`aicKind.${k}`)}: ${fmt(C.byKind[k])}`).join('; ');
  const head = ['aic_brand', 'aic_model', 'aic_eff', 'aic_month', 'aic_year', 'aic_roi'].map(k => `<span>${esc(t(k))}</span>`).join('');
  const row = (x) => `<div class="aic-row">
      <span class="muted">${esc(PROVIDERS[x.r.p].name)}</span>
      <span><b>${esc(x.r.m)}</b> <a class="muted small" href="${esc(rowPriceUrl(x.r))}" target="_blank" rel="noopener noreferrer">${esc(x.r.api)} ↗</a></span>
      <span>${esc(t(`eff.${x.r.e}`))}</span>
      <span class="num" data-l="${esc(t('aic_month'))}">${eur(x.month)}${info(costTip(R, x, C))}</span>
      <span class="num" data-l="${esc(t('aic_year'))}">${eur(x.year)}${aiY > 0 && x.year != null ? `<br><span class="muted small">${esc(fx('llmShare', { p: fmt((100 * x.year) / aiY, (100 * x.year) / aiY < 1 ? 2 : (100 * x.year) / aiY < 10 ? 1 : 0) }))}</span>` : ''}</span>
      <span class="num" data-l="${esc(t('aic_roi'))}">${!hasSave ? `—${info(t('aic_roiNone'))}` : negSave ? `<b class="muted">n/a</b>${info(fx('llmNeg'))}` : `<b class="${x.roi > 0 ? 'v-good' : 'v-bad'}">${fmtPct(x.roi)}</b>${info(roiTip(R, x))}`}</span>
    </div>`;
  return `<p class="aic-calls">${esc(t('aic_calls', { n: fmt(C.perMonth) }))}${info(t('aic_callsInfo', { k: kinds }))}</p>
    <p class="muted small">${esc(t('aic_count', { n: rows.length, m: ROWS.length }))}</p>
    ${rows.length ? `<div class="aic-list"><div class="aic-row aic-head">${head}</div>${rows.map(row).join('')}</div>` : `<p class="muted">${esc(t('aic_noRows'))}</p>`}`;
}

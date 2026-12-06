// Načítanie firemných súborov priamo v prehliadači. Nič sa neodosiela: súbor sa prečíta cez FileReader do pamäte.
// Podporované: .xlsx (ExcelJS), .csv / .tsv / .txt (vlastný parser; UTF-8 alebo Windows-1250, oddeľovač ; , tab |).
import { demandPatterns } from './patterns.js';

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// Synonymá stĺpcov (SK, CZ, EN, DE). Porovnáva sa po odstránení diakritiky, medzier a znakov.
const SYN = {
  order: ['objednavka', 'cisloobjednavky', 'objednavkac', 'obj', 'order', 'orderid', 'orderno', 'ordernumber', 'doklad', 'cislodokladu', 'invoice', 'invoiceno', 'faktura', 'dodaciilist', 'dodacilist', 'auftrag', 'bestellung', 'objednavkaid'],
  date: ['datum', 'date', 'datumobjednavky', 'orderdate', 'den', 'day', 'datumvystavenia', 'datumvystaveni', 'invoicedate', 'datumacas', 'datetime', 'timestamp', 'zeit', 'bestelldatum'],
  time: ['cas', 'time', 'casobjednavky', 'ordertime', 'hodina', 'uhrzeit'],
  sku: ['sku', 'kod', 'code', 'itemcode', 'kodpolozky', 'kodpolozky', 'kodtovaru', 'katalogovecislo', 'katcislo', 'polozka', 'tovar', 'artikel', 'artikelnr', 'itemcode', 'item', 'itemno', 'product', 'productcode', 'produkt', 'stockcode', 'ean', 'plu', 'cislopolozky', 'materialcislo', 'zbozi', 'kodzbozi'],
  qty: ['mnozstvo', 'mnozstvi', 'mn', 'mnoz', 'pocetmj', 'mnozstvomj', 'qty', 'quantity', 'pocet', 'pocetks', 'ks', 'kusy', 'units', 'menge', 'amount', 'mj', 'pocetkusov'],
  customer: ['zakaznik', 'odberatel', 'customer', 'customerid', 'klient', 'kunde', 'ico', 'partner', 'odberatelid'],
  dest: ['ciel', 'destination', 'krajina', 'country', 'mesto', 'city', 'region', 'okres', 'psc', 'zip', 'postcode', 'land', 'dodacieadresa', 'miestododania'],
  linePrice: ['cena', 'jednotkovacena', 'unitprice', 'price', 'predajnacena', 'cenazaks', 'cenabezdph', 'preis'],
  name: ['nazov', 'nazev', 'name', 'description', 'popis', 'nazovpolozky', 'bezeichnung', 'itemname', 'productname'],
  category: ['kategoria', 'kategorie', 'category', 'skupina', 'group', 'druh', 'warengruppe'],
  price: ['predajnacena', 'cena', 'price', 'unitprice', 'sellingprice', 'cenazaks', 'cenabezdph', 'verkaufspreis'],
  cost: ['nakupnacena', 'nakupni', 'cost', 'unitcost', 'purchaseprice', 'nakladovacena', 'einkaufspreis', 'nakupnicena'],
  casePack: ['balenie', 'baleni', 'casepack', 'kusovvbaleni', 'kartón', 'karton', 'pack', 'packsize', 'kartonks', 'vpe'],
  lead: ['dodacialehota', 'lehota', 'leadtime', 'leaddays', 'dodacidoba', 'lieferzeit', 'lehotadni'],
  length: ['dlzka', 'delka', 'length', 'l', 'dlzkacm', 'dlzkamm', 'lengthcm', 'lengthmm', 'laenge', 'lange'],
  width: ['sirka', 'width', 'w', 'sirkacm', 'sirkamm', 'widthcm', 'widthmm', 'breite'],
  height: ['vyska', 'height', 'h', 'vyskacm', 'vyskamm', 'heightcm', 'heightmm', 'hohe', 'hoehe'],
  weight: ['hmotnost', 'vaha', 'weight', 'kg', 'hmotnostkg', 'weightkg', 'gewicht', 'netto', 'brutto', 'hmotnostg'],
  maxLoad: ['nosnost', 'maxzataz', 'maxload', 'maxzatazkg', 'maxloadkg', 'stohovacizatez'],
  fragile: ['krehke', 'krehky', 'fragile', 'zerbrechlich'],
  stackable: ['stohovatelne', 'stohovatelny', 'stackable', 'stapelbar'],
};
// prefix match for headers with units, e.g. "dlzka_cm", "hmotnost (kg)"
const findRole = (h, roles) => {
  const n = norm(h);
  for (const r of roles) if (SYN[r].includes(n)) return r;
  for (const r of roles) if (SYN[r].some(s => s.length >= 4 && n.startsWith(s))) return r;
  return null;
};

export const KINDS = {
  orders: { roles: ['order', 'date', 'time', 'sku', 'qty', 'customer', 'dest', 'linePrice'], required: ['date', 'sku', 'qty'] },
  items: { roles: ['sku', 'name', 'category', 'price', 'cost', 'casePack', 'lead', 'length', 'width', 'height', 'weight', 'maxLoad', 'fragile', 'stackable'], required: ['sku'] },
  stock: { roles: ['sku', 'qty', 'date'], required: ['sku', 'qty'] },
};

// --------------------------- čítanie súborov ---------------------------
export async function readFile(file) {
  const ext = file.name.toLowerCase().split('.').pop();
  const buf = await file.arrayBuffer();
  if (ext === 'xlsx' || ext === 'xlsm') return { name: file.name, tables: await readXlsx(buf) };
  if (['csv', 'tsv', 'txt'].includes(ext)) return { name: file.name, tables: [readCsv(buf, file.name)] };
  if (ext === 'xls' || ext === 'ods' || ext === 'numbers') throw Object.assign(new Error('format'), { code: 'oldFormat', ext });
  throw Object.assign(new Error('format'), { code: 'unknownFormat', ext });
}

function cellValue(v) {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);
    if (Array.isArray(v.richText)) return v.richText.map(t => t.text).join('');
    if ('text' in v) return String(v.text);
    if ('error' in v) return null;
    return null;
  }
  return v;
}

async function readXlsx(buf) {
  if (!globalThis.ExcelJS) throw Object.assign(new Error('lib'), { code: 'noExcelLib' });
  const wb = new globalThis.ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const out = [];
  wb.eachSheet((ws) => {
    const rows = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals = row.values; // 1-indexed, sparse
      const r = [];
      for (let c = 1; c < vals.length; c++) r[c - 1] = cellValue(vals[c]);
      rows.push(r);
    });
    const t = toTable(ws.name, rows);
    if (t) out.push(t);
  });
  return out;
}

function decode(buf) {
  const bytes = new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, ''); } catch {
    try { return new TextDecoder('windows-1250').decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
  }
}

export function readCsv(buf, name = 'data.csv') {
  const text = typeof buf === 'string' ? buf : decode(buf);
  const first = text.split(/\r?\n/).slice(0, 5).join('\n');
  const delims = [';', ',', '\t', '|'];
  const delim = delims.map(d => [d, (first.match(new RegExp(d === '|' ? '\\|' : d, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"' && cur === '') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some(x => x !== '')) rows.push(row);
  return toTable(name.replace(/\.[^.]+$/, ''), rows.map(r => r.map(x => (x === '' ? null : x))));
}

// prvý riadok s aspoň 2 textovými bunkami je hlavička
function toTable(name, rows) {
  let h = rows.findIndex(r => r.filter(x => typeof x === 'string' && x.trim()).length >= 2);
  if (h < 0 || h > 20) return null;
  const header = rows[h].map((x, i) => (x == null ? `col${i + 1}` : String(x).trim()));
  const body = rows.slice(h + 1).filter(r => r.some(x => x != null && x !== ''));
  if (!body.length) return null;
  return { name, header, rows: body, headerRow: h + 1 };
}

// --------------------------- rozpoznanie tabuľky ---------------------------
export function guessKind(t) {
  const n = norm(t.name);
  const map = (kind) => {
    const m = {};
    t.header.forEach((h, i) => { const r = findRole(h, KINDS[kind].roles); if (r && m[r] === undefined) m[r] = i; });
    return m;
  };
  const mo = map('orders'), mi = map('items'), ms = map('stock');
  let kind = null;
  if (/obj|order|predaj|sales|vydaj|faktur|invoice|doklad/.test(n) && mo.sku !== undefined) kind = 'orders';
  else if (/zasob|stock|sklad|inventur|bestand|stav/.test(n) && ms.sku !== undefined) kind = 'stock';
  else if (/poloz|item|sku|tovar|produkt|artikel|katalog|master|zbozi/.test(n) && mi.sku !== undefined) kind = 'items';
  else if (mo.date !== undefined && mo.sku !== undefined && mo.qty !== undefined) kind = 'orders';
  else if (ms.sku !== undefined && ms.qty !== undefined && Object.keys(mi).length <= 2) kind = 'stock';
  else if (mi.sku !== undefined) kind = 'items';
  const mapping = kind === 'orders' ? mo : kind === 'items' ? mi : kind === 'stock' ? ms : {};
  // jednotky rozmerov a hmotnosti z hlavičky
  const units = { dim: 'cm', weight: 'kg' };
  for (const r of ['length', 'width', 'height']) if (mapping[r] !== undefined) { const h = norm(t.header[mapping[r]]); if (h.endsWith('mm')) units.dim = 'mm'; else if (/m$/.test(h) && !h.endsWith('cm')) units.dim = 'm'; }
  if (mapping.weight !== undefined && /g$/.test(norm(t.header[mapping.weight])) && !norm(t.header[mapping.weight]).endsWith('kg')) units.weight = 'g';
  return { kind, mapping, units };
}

// --------------------------- hodnoty ---------------------------
export function parseNumber(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v instanceof Date) return null;
  let s = String(v).trim().replace(/[\s  ']/g, '').replace(/(ks|pcs|kg|eur|€|czk|kč|%)$/i, '');
  if (!s) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = s.replace(',', '.');
  const x = Number(s);
  return isFinite(x) ? x : null;
}
const pad = (n) => String(n).padStart(2, '0');
const validYmd = (y, m, d) => { const t = Date.UTC(y, m - 1, d); const dt = new Date(t); return y >= 1990 && y <= 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d; };

// Zistí poradie deň/mesiac v stĺpci s lomkami (3/1/2024): ak je niekde prvé číslo > 12, je to D/M.
export function slashOrder(values) {
  let dm = 0, md = 0;
  for (const v of values.slice(0, 5000)) {
    const m = typeof v === 'string' && v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (!m) continue;
    if (+m[1] > 12) dm++; else if (+m[2] > 12) md++;
  }
  return md > dm ? 'MD' : 'DM';
}

// -> { date: 'YYYY-MM-DD', time: 'HH:MM' | null } alebo null
export function parseDateTime(v, order = 'DM') {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    if (isNaN(v)) return null;
    const date = v.toISOString().slice(0, 10), hh = v.getUTCHours(), mm = v.getUTCMinutes();
    return { date, time: hh || mm ? `${pad(hh)}:${pad(mm)}` : null };
  }
  if (typeof v === 'number') { // sériové číslo Excelu
    if (v < 20000 || v > 80000) return null;
    const ms = Math.round((v - 25569) * 86400000);
    return parseDateTime(new Date(ms));
  }
  const s = String(v).trim();
  let y, m, d, rest = '';
  let r;
  if ((r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/))) { [y, m, d, rest] = [+r[1], +r[2], +r[3], r[4]]; }
  else if ((r = s.match(/^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{2,4})(.*)$/))) { [d, m, y, rest] = [+r[1], +r[2], +r[3], r[4]]; }
  else if ((r = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(.*)$/))) { [d, m] = order === 'MD' ? [+r[2], +r[1]] : [+r[1], +r[2]]; y = +r[3]; rest = r[4]; }
  else if ((r = s.match(/^(\d{4})(\d{2})(\d{2})$/))) { [y, m, d] = [+r[1], +r[2], +r[3]]; }
  else return null;
  if (y < 100) y += 2000;
  if (!validYmd(y, m, d)) return null;
  const t = parseTime(rest.replace(/^[T\s,]+/, ''));
  return { date: `${y}-${pad(m)}-${pad(d)}`, time: t };
}
export function parseTime(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) { const hh = v.getUTCHours(), mm = v.getUTCMinutes(); return `${pad(hh)}:${pad(mm)}`; }
  if (typeof v === 'number') { if (v >= 0 && v < 1) { const mins = Math.round(v * 1440); return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`; } return null; }
  const r = String(v).trim().match(/^(\d{1,2})[:.h](\d{2})/);
  if (!r || +r[1] > 23 || +r[2] > 59) return null;
  return `${pad(+r[1])}:${r[2]}`;
}
const parseBool = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v;
  const s = norm(v);
  if (['1', 'ano', 'yes', 'y', 'true', 'pravda', 'x', 'ja', 'a'].includes(s)) return true;
  if (['0', 'nie', 'ne', 'no', 'n', 'false', 'nepravda', 'nein'].includes(s)) return false;
  return null;
};
const str = (v) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());

// --------------------------- zostavenie dát ---------------------------
// tables: [{ table, kind, mapping, units }] -> { dataset, report }
export function buildDataset(sel, opts = {}) {
  const issues = [];
  const counts = {};
  const issue = (table, row, col, value, rule) => {
    counts[rule] = (counts[rule] || 0) + 1;
    if (issues.length < 300) issues.push({ table, row, col, value: str(value).slice(0, 40), rule });
  };
  const items = sel.filter(s => s.kind === 'items'), orders = sel.filter(s => s.kind === 'orders'), stocks = sel.filter(s => s.kind === 'stock');
  const skus = [], skuIndex = new Map();
  const present = { items: items.length > 0, orders: orders.length > 0, stock: stocks.length > 0, columns: {} };
  const addSku = (code) => {
    if (skuIndex.has(code)) return skuIndex.get(code);
    skuIndex.set(code, skus.length);
    skus.push({ code, name: null, category: null, price: null, cost: null, casePack: null, lead: null, l: null, w: null, h: null, weight: null, maxLoad: null, fragile: null, stackable: null, fromItems: false });
    return skus.length - 1;
  };
  const dimF = { mm: 0.1, cm: 1, m: 100 };

  for (const s of items) {
    const { table: t, mapping: m, units } = s;
    for (const r of KINDS.items.roles) if (m[r] !== undefined) present.columns[`items.${r}`] = true;
    t.rows.forEach((row, k) => {
      const rn = k + t.headerRow + 1;
      const code = str(row[m.sku]);
      if (!code) return issue(t.name, rn, 'sku', row[m.sku], 'emptySku');
      if (skuIndex.has(code) && skus[skuIndex.get(code)].fromItems) return issue(t.name, rn, 'sku', code, 'duplicateSku');
      const x = skus[addSku(code)];
      x.fromItems = true;
      const num = (role, lo, hi) => {
        if (m[role] === undefined) return null;
        const v = parseNumber(row[m[role]]);
        if (row[m[role]] != null && row[m[role]] !== '' && v === null) issue(t.name, rn, role, row[m[role]], 'notNumber');
        if (v !== null && (v < lo || v > hi)) { issue(t.name, rn, role, row[m[role]], 'outOfRange'); return null; }
        return v;
      };
      x.name = m.name !== undefined ? str(row[m.name]) || null : null;
      x.category = m.category !== undefined ? str(row[m.category]) || null : null;
      x.price = num('price', 0, 1e7); x.cost = num('cost', 0, 1e7);
      x.casePack = num('casePack', 1, 1e5); if (x.casePack) x.casePack = Math.round(x.casePack);
      x.lead = num('lead', 0, 365); if (x.lead !== null) x.lead = Math.round(x.lead);
      const f = dimF[units?.dim || 'cm'];
      for (const d of ['length', 'width', 'height']) { const v = num(d, 0, 1e5); x[d[0]] = v === null ? null : v * f; if (x[d[0]] !== null && (x[d[0]] < 0.1 || x[d[0]] > 300)) { issue(t.name, rn, d, row[m[d]], 'dimRange'); x[d[0]] = null; } }
      const wv = num('weight', 0, 1e6); x.weight = wv === null ? null : units?.weight === 'g' ? wv / 1000 : wv;
      if (x.weight !== null && (x.weight <= 0 || x.weight > 2000)) { issue(t.name, rn, 'weight', row[m.weight], 'weightRange'); x.weight = null; }
      x.maxLoad = num('maxLoad', 0, 1e5);
      x.fragile = m.fragile !== undefined ? parseBool(row[m.fragile]) : null;
      x.stackable = m.stackable !== undefined ? parseBool(row[m.stackable]) : null;
    });
  }

  // objednávky
  const byId = new Map();
  let returns = 0, lineCount = 0, noOrderId = false, timeSeen = 0;
  const seenRows = new Set();
  const lineSums = new Map(); // ceny z riadkov (ak nie sú položky)
  for (const s of orders) {
    const { table: t, mapping: m } = s;
    for (const r of KINDS.orders.roles) if (m[r] !== undefined) present.columns[`orders.${r}`] = true;
    if (m.order === undefined) noOrderId = true;
    const so = slashOrder(t.rows.map(r => r[m.date]));
    t.rows.forEach((row, k) => {
      const rn = k + t.headerRow + 1;
      const dt = parseDateTime(row[m.date], so);
      if (!dt) return issue(t.name, rn, 'date', row[m.date], 'badDate');
      const code = str(row[m.sku]);
      if (!code) return issue(t.name, rn, 'sku', row[m.sku], 'emptySku');
      const q = parseNumber(row[m.qty]);
      if (q === null) return issue(t.name, rn, 'qty', row[m.qty], 'notNumber');
      if (q <= 0) { returns++; return; }
      const time = m.time !== undefined ? parseTime(row[m.time]) : dt.time;
      if (time) timeSeen++;
      if (present.items && !skuIndex.has(code)) issue(t.name, rn, 'sku', code, 'unknownSku');
      const i = addSku(code);
      const cust = m.customer !== undefined ? str(row[m.customer]) : '';
      const dest = m.dest !== undefined ? str(row[m.dest]) || null : null;
      const id = m.order !== undefined ? str(row[m.order]) || `row${rn}` : `${dt.date}|${cust || rn}`;
      // revízia 2026-11-25 (bod 11): presne rovnaký riadok dvakrát (objednávka, položka, množstvo, čas) je takmer vždy duplicita exportu
      const dupKey = `${id}|${code}|${q}|${time || ''}|${dt.date}`;
      if (m.order !== undefined && seenRows.has(dupKey)) return issue(t.name, rn, 'sku', code, 'duplicateRow');
      seenRows.add(dupKey);
      let o = byId.get(id);
      if (!o) { o = { id, date: dt.date, time: time || null, cust, dest, lines: new Map() }; byId.set(id, o); }
      else if (dt.date < o.date) o.date = dt.date;
      o.lines.set(i, (o.lines.get(i) || 0) + q);
      lineCount++;
      if (m.linePrice !== undefined) { const p = parseNumber(row[m.linePrice]); if (p !== null && p > 0) { const a = lineSums.get(i) || []; if (a.length < 50) a.push(p); lineSums.set(i, a); } }
    });
  }
  // zásoby
  let stock = null;
  for (const s of stocks) {
    const { table: t, mapping: m } = s;
    stock = stock || new Map();
    let snapDate = null;
    t.rows.forEach((row, k) => {
      const rn = k + t.headerRow + 1;
      const code = str(row[m.sku]);
      const q = parseNumber(row[m.qty]);
      if (!code) return issue(t.name, rn, 'sku', row[m.sku], 'emptySku');
      if (q === null || q < 0) return issue(t.name, rn, 'qty', row[m.qty], 'notNumber');
      if (!skuIndex.has(code)) { issue(t.name, rn, 'sku', code, 'stockUnknownSku'); return; }
      stock.set(skuIndex.get(code), (stock.get(skuIndex.get(code)) || 0) + q);
      if (m.date !== undefined) { const d = parseDateTime(row[m.date]); if (d && (!snapDate || d.date > snapDate)) snapDate = d.date; }
    });
    present.stockDate = snapDate;
  }

  // ceny z riadkov objednávok, ak nie sú v položkách
  if (!present.columns['items.price'] && lineSums.size) for (const [i, a] of lineSums) { a.sort((p, q) => p - q); skus[i].price = a[Math.floor(a.length / 2)]; }

  const orderList = [...byId.values()].map(o => ({ ...o, lines: [...o.lines] }));
  orderList.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '').localeCompare(b.time || '') || (a.id < b.id ? -1 : 1)));
  const dates = orderList.map(o => o.date);
  const dateMin = dates[0] || null, dateMax = dates.at(-1) || null;

  // pokrytie atribútov (podiel položiek s údajom) -> ktoré moduly sa dajú zapnúť
  const n = skus.length || 1;
  const cov = (pred) => skus.filter(pred).length / n;
  const coverage = {
    price: cov(x => x.price > 0), cost: cov(x => x.cost > 0), lead: cov(x => x.lead !== null), casePack: cov(x => x.casePack > 0),
    dims: cov(x => x.l && x.w && x.h), weight: cov(x => x.weight > 0), maxLoad: cov(x => x.maxLoad > 0), fragile: cov(x => x.fragile !== null), stackable: cov(x => x.stackable !== null),
    time: orderList.length ? orderList.filter(o => o.time).length / orderList.length : 0,
    dest: orderList.length ? orderList.filter(o => o.dest).length / orderList.length : 0,
  };
  const has = {
    prices: coverage.price >= 0.8, costs: coverage.cost >= 0.8, physics: coverage.dims >= 0.9 && coverage.weight >= 0.9,
    times: coverage.time >= 0.8, dest: coverage.dest >= 0.8, leadColumn: coverage.lead >= 0.8, stock: !!stock, loadData: coverage.maxLoad >= 0.8,
  };
  const destinations = new Set(orderList.map(o => o.dest).filter(Boolean)).size;
  // typ dopytu po položkách (revízia 2026-11-30): len popis údajov pre kontrolný zoznam pripravenosti, simuláciu nemení
  const patterns = demandPatterns(orderList, skus, dateMin, dateMax);
  return {
    dataset: { skus, orders: orderList, stock: stock ? [...stock] : null, dateMin, dateMax, has, coverage, noOrderId, demo: !!opts.demo },
    report: { issues, counts, returns, lineCount, orderCount: orderList.length, skuCount: skus.length, dateMin, dateMax, coverage, has, present, destinations, noOrderId, timeSeen, patterns },
  };
}

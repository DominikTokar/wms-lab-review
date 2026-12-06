// Ukážkové údaje vymyslenej firmy (syntetické) a šablóna na vyplnenie. Ukážka ide cez ten istý import ako súbory firmy.
import { rng, hash, addDays, weekday } from './src/util.js';

export const TEMPLATE = {
  sk: {
    orders: { sheet: 'Objednavky', header: ['Objednávka', 'Dátum', 'Čas', 'Položka (kód)', 'Množstvo', 'Zákazník', 'Cieľ'] },
    items: { sheet: 'Polozky', header: ['Kód', 'Názov', 'Kategória', 'Predajná cena', 'Nákupná cena', 'Balenie (ks)', 'Dodacia lehota (dni)', 'Dĺžka (cm)', 'Šírka (cm)', 'Výška (cm)', 'Hmotnosť (kg)', 'Nosnosť (kg)', 'Krehké', 'Stohovateľné'] },
    stock: { sheet: 'Zasoby', header: ['Kód', 'Množstvo', 'Dátum'] },
  },
  en: {
    orders: { sheet: 'Orders', header: ['Order', 'Date', 'Time', 'Item code', 'Quantity', 'Customer', 'Destination'] },
    items: { sheet: 'Items', header: ['Code', 'Name', 'Category', 'Selling price', 'Purchase price', 'Case pack', 'Lead time days', 'Length cm', 'Width cm', 'Height cm', 'Weight kg', 'Max load kg', 'Fragile', 'Stackable'] },
    stock: { sheet: 'Stock', header: ['Code', 'Quantity', 'Date'] },
  },
};

const CATS = [['Nápoje', 6, 1.2, 0], ['Drogéria', 3, 0.6, 0], ['Sklo a porcelán', 5, 0.9, 1], ['Papier', 2, 2.5, 0], ['Elektro', 9, 1.8, 1], ['Hračky', 8, 0.7, 0], ['Náradie', 12, 3.2, 0], ['Textil', 4, 0.5, 0]];
const CITIES = ['Bratislava', 'Trnava', 'Nitra', 'Trenčín', 'Žilina', 'Banská Bystrica', 'Prešov', 'Košice', 'Martin', 'Poprad', 'Zvolen', 'Piešťany'];
const pad = (n, w = 2) => String(n).padStart(w, '0');

// opts.dirty (revízia 2026-11-25, bod 11): tá istá firma s chybami, aké bývajú v exportoch (overenie spracovania chýb)
export function demoTables(lang = 'sk', opts = {}) {
  const T = TEMPLATE[lang] || TEMPLATE.sk;
  const r = rng(hash('wms-lab-demo-2024'));
  const nSku = 420;
  const items = [];
  for (let i = 0; i < nSku; i++) {
    const [cat, price, kg, fragile] = CATS[Math.floor(r() * CATS.length)];
    const p = Math.round(price * (0.4 + r() * 2.2) * 100) / 100;
    const pack = [1, 1, 2, 4, 6, 6, 12, 24][Math.floor(r() * 8)];
    const w = Math.round(kg * pack * (0.5 + r()) * 100) / 100;
    const vol = (w / 0.25) * 1000; // ~0,25 kg/l
    const side = Math.cbrt(vol);
    items.push([`P${pad(i + 1, 4)}`, `${cat} ${i + 1}`, cat, p, Math.round(p * (0.55 + r() * 0.2) * 100) / 100, pack, [2, 3, 5, 7, 10, 14][Math.floor(r() * 6)],
      Math.round(side * 1.3), Math.round(side), Math.round(side * 0.8), w, Math.round(w * (fragile ? 3 : 8)), fragile ? (lang === 'en' ? 'yes' : 'áno') : (lang === 'en' ? 'no' : 'nie'), lang === 'en' ? 'yes' : 'áno']);
  }
  // obľúbenosť ~ Zipf, sezóna: jar a Vianoce silnejšie
  const weight = items.map((_, i) => 1 / Math.pow(i + 1, 0.9));
  const order = items.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // rovnaké v každom prehliadači
  const cum = [];
  let acc = 0;
  for (const i of order) { acc += weight[i]; cum.push([acc, i]); }
  const pickSku = () => { const u = r() * acc; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m][0] < u) lo = m + 1; else hi = m; } return cum[lo][1]; };
  const orders = [];
  let id = 1;
  for (let d = 0; d < 360; d++) {
    const date = addDays('2024-01-02', d);
    const wd = weekday(date);
    if (wd === 0) continue;
    const month = Number(date.slice(5, 7));
    const season = 1 + 0.25 * Math.sin(((month - 3) / 12) * 2 * Math.PI) + (month === 11 ? 0.35 : month === 12 ? 0.7 : 0);
    // A11 (revízia 2026-11): ~2,4x viac objednávok, aby 2 vychystávači neboli vyťažení len na ~10 %
    const n = Math.round((wd === 6 ? 24 : 130) * season * (0.8 + r() * 0.4));
    for (let k = 0; k < n; k++) {
      const lines = 1 + Math.floor(-Math.log(1 - r() * 0.999) * 2.5);
      const hh = 6 + Math.floor(r() * 14), mm = Math.floor(r() * 60);
      const cust = `Z${pad(1 + Math.floor(Math.pow(r(), 1.6) * 300), 3)}`;
      const city = CITIES[hash(cust) % CITIES.length];
      const used = new Set();
      for (let l = 0; l < Math.min(lines, 14); l++) {
        const i = pickSku();
        if (used.has(i)) continue;
        used.add(i);
        orders.push([`O${pad(id, 6)}`, date, `${pad(hh)}:${pad(mm)}`, items[i][0], Math.max(1, Math.round(-Math.log(1 - r()) * 3)), cust, city]);
      }
      id++;
    }
  }
  if (opts.dirty) {
    const q = rng(hash('wms-lab-demo-dirty'));
    const dirtyOrders = [];
    for (const row of orders) {
      const u = q();
      if (u < 0.01) dirtyOrders.push([row[0], '', ...row.slice(2)]); // chýba dátum
      else if (u < 0.02) dirtyOrders.push([...row.slice(0, 4), -row[4], ...row.slice(5)]); // záporné množstvo (vratka)
      else if (u < 0.025) dirtyOrders.push([...row.slice(0, 4), 'n/a', ...row.slice(5)]); // množstvo nie je číslo
      else if (u < 0.035) dirtyOrders.push([...row.slice(0, 3), `X${pad(9000 + Math.floor(q() * 900), 4)}`, ...row.slice(4)]); // neznáma položka
      else dirtyOrders.push(row);
      if (q() < 0.02) dirtyOrders.push([...row]); // duplicitný riadok
    }
    orders.length = 0; orders.push(...dirtyOrders);
    for (const it of items) {
      const u = q();
      if (u < 0.1) { it[7] = ''; it[8] = ''; it[9] = ''; it[10] = ''; } // chýbajú rozmery a hmotnosť
      else if (u < 0.15) { it[3] = ''; it[4] = ''; } // chýba cena
    }
  }
  return [
    { name: T.orders.sheet, header: T.orders.header, rows: orders, headerRow: 1 },
    { name: T.items.sheet, header: T.items.header, rows: items, headerRow: 1 },
  ];
}

// Šablóna .xlsx: hárky s hlavičkami, 2 vzorové riadky a hárok s návodom. Vytvorí sa v prehliadači (ExcelJS).
export async function templateXlsx(lang, guideRows) {
  const T = TEMPLATE[lang] || TEMPLATE.sk;
  const wb = new globalThis.ExcelJS.Workbook();
  const guide = wb.addWorksheet(lang === 'en' ? 'Guide' : 'Navod');
  guide.columns = [{ width: 26 }, { width: 110 }];
  guideRows.forEach(r => guide.addRow(r));
  guide.getRow(1).font = { bold: true, size: 14 };
  const sample = {
    orders: [['O000001', '2024-03-04', '09:15', 'P0001', 2, 'Z001', 'Bratislava'], ['O000001', '2024-03-04', '09:15', 'P0007', 1, 'Z001', 'Bratislava']],
    items: [['P0001', lang === 'en' ? 'Mineral water 6x1.5 l' : 'Minerálka 6x1,5 l', lang === 'en' ? 'Drinks' : 'Nápoje', 4.2, 2.9, 1, 3, 28, 19, 33, 9.3, 60, lang === 'en' ? 'no' : 'nie', lang === 'en' ? 'yes' : 'áno'],
      ['P0007', lang === 'en' ? 'Glass vase' : 'Sklenená váza', lang === 'en' ? 'Glass' : 'Sklo', 12.5, 6.1, 4, 7, 40, 30, 35, 6.8, 12, lang === 'en' ? 'yes' : 'áno', lang === 'en' ? 'yes' : 'áno']],
    stock: [['P0001', 140, '2024-03-01'], ['P0007', 36, '2024-03-01']],
  };
  for (const k of ['orders', 'items', 'stock']) {
    const ws = wb.addWorksheet(T[k].sheet);
    ws.addRow(T[k].header);
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EEF9' } };
    ws.columns = T[k].header.map(h => ({ width: Math.max(12, h.length + 4) }));
    sample[k].forEach(r => ws.addRow(r));
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// Štátne sviatky (dni pracovného pokoja), ktoré zatvoria sklad. Pevné dátumy + pohyblivé podľa Veľkej noci.
// Zdroj: zákon 241/1993 Z. z. (SK), zákon 245/2000 Sb. (CZ), Feiertagsgesetz (AT), § 2 ArbZG/Länder bundesweit (DE),
// ustawa o dniach wolnych od pracy (PL), Mt. 102. § (HU). Len celoštátne sviatky.

function easter(y) { // anonymný gregoriánsky algoritmus
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const E = (y, off) => iso(easter(y) + off * 86400000);

const FIXED = {
  SK: ['01-01', '01-06', '05-01', '05-08', '07-05', '08-29', '09-01', '09-15', '11-01', '11-17', '12-24', '12-25', '12-26'],
  CZ: ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'],
  AT: ['01-01', '01-06', '05-01', '08-15', '10-26', '11-01', '12-08', '12-25', '12-26'],
  DE: ['01-01', '05-01', '10-03', '12-25', '12-26'],
  PL: ['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'],
  HU: ['01-01', '03-15', '05-01', '08-20', '10-23', '11-01', '12-25', '12-26'],
};
const MOVING = {
  SK: [-2, 1], CZ: [-2, 1], AT: [1, 39, 50, 60], DE: [-2, 1, 39, 50], PL: [0, 49, 60], HU: [-2, 1, 50],
};
// Dni pracovného pokoja podľa roka (revízia 2026-11-25, bod 19): sviatok, ktorý nie je deň pracovného pokoja v danom roku,
// sklad nezatvára. validTo = posledný rok, keď bol dňom pokoja; only = roky, keď NIE JE dňom pokoja.
//  SK 1. 9.: deň pokoja do 2023 (konsolidácia 2024); SK 17. 11.: do 2024 (konsolidácia 2025);
//  SK 8. 5. a 15. 9.: v roku 2026 pracovné dni (zákon 261/2025 Z. z., len 2026; ďalšie roky overiť na slov-lex.sk);
//  PL 24. 12.: deň pokoja od 2025. Firma si môže pridať vlastné zatvorené dni a zoznam vidí pred spustením.
const RULES = {
  SK: [{ md: '09-01', validTo: 2023 }, { md: '11-17', validTo: 2024 }, { md: '05-08', notIn: [2026] }, { md: '09-15', notIn: [2026] }],
  PL: [{ md: '12-24', validFrom: 2025 }],
};

export const HOLIDAY_COUNTRIES = ['SK', 'CZ', 'AT', 'DE', 'PL', 'HU'];

export function holidaySet(country, fromYear, toYear) {
  const s = new Set();
  if (!FIXED[country]) return s;
  for (let y = fromYear; y <= toYear; y++) {
    for (const md of FIXED[country]) s.add(`${y}-${md}`);
    for (const off of MOVING[country]) s.add(E(y, off));
  }
  for (const rule of RULES[country] || []) for (let y = fromYear; y <= toYear; y++) {
    if ((rule.validTo != null && y > rule.validTo) || (rule.validFrom != null && y < rule.validFrom) || rule.notIn?.includes(y)) s.delete(`${y}-${rule.md}`);
  }
  return s;
}

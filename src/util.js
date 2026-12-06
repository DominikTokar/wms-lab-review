// Small shared helpers: dates, deterministic randomness, statistics.

export const DAY_MS = 86400000;

export function addDays(date, n) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
export const weekday = (date) => new Date(date + 'T00:00:00Z').getUTCDay(); // 0 = Sunday
export const isoWeek = (date) => {
  const d = new Date(date + 'T00:00:00Z');
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return `${d.getUTCFullYear()}-W${String(1 + Math.round(((d - firstThursday) / DAY_MS - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0')}`;
};

export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Deterministic uniform in [0,1) for a key: identical across baseline and AI runs,
// so both modes see the same supplier delays (paired comparison).
export const noise = (...key) => rng(hash(key.join('|')))();

export const sum = (a) => a.reduce((s, x) => s + x, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : 0);
export function std(a) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1));
}
export const round = (x, d = 0) => (x == null || !isFinite(x) ? x : Math.round(x * 10 ** d) / 10 ** d);
export const pct = (a, b) => (b ? (a / b) * 100 : null);

// Standard normal CDF (Abramowitz-Stegun 7.1.26)
export function normCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

// Wilcoxon signed-rank test on paired samples (normal approximation, tie-corrected).
// Returns { n, wPlus, wMinus, z, p, better, worse } where better/worse count days with b > a / b < a.
export function wilcoxon(a, b) {
  const d = [];
  for (let i = 0; i < a.length; i++) {
    const x = b[i] - a[i];
    if (x !== 0 && isFinite(x)) d.push(x);
  }
  const n = d.length;
  const res = { n, wPlus: 0, wMinus: 0, z: 0, p: 1, up: d.filter(x => x > 0).length, down: d.filter(x => x < 0).length };
  if (n < 6) return res;
  const sorted = d.map(x => ({ x, a: Math.abs(x) })).sort((p, q) => p.a - q.a);
  let tieCorr = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && sorted[j + 1].a === sorted[i].a) j++;
    const r = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) sorted[k].r = r;
    const t = j - i + 1;
    tieCorr += t ** 3 - t;
    i = j + 1;
  }
  for (const s of sorted) (s.x > 0 ? (res.wPlus += s.r) : (res.wMinus += s.r));
  const mu = (n * (n + 1)) / 4;
  const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - tieCorr / 48);
  const w = Math.min(res.wPlus, res.wMinus);
  res.z = sigma ? (w - mu + 0.5) / sigma : 0;
  res.p = Math.min(1, 2 * normCdf(res.z));
  return res;
}

// z-value for a one-sided service level (only the levels offered in the UI)
export const Z_FOR = { 0.9: 1.2816, 0.95: 1.6449, 0.98: 2.0537, 0.99: 2.3263 };

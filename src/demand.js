// Dopyt bez databázy: zdieľa ho Node server aj verzia pre firmy, ktorá beží v prehliadači.
import { addDays, daysBetween } from './util.js';

// Demand (units) of SKU i on a date: precomputed for real data, generated for synthetic.
export function demandOn(site, i, date) {
  if (site.demand) {
    const d = daysBetween(site.day0, date);
    return d >= 0 && d < site.demand[i].length ? site.demand[i][d] : 0;
  }
  let q = 0;
  for (const o of site.ordersOn(date)) for (const [j, x] of o.lines) if (j === i) q += x;
  return q;
}

// Matrix of daily demand for all SKUs over [from, to] (inclusive), from whichever source the site has.
export function demandWindow(site, from, to, ordersOn = site.ordersOn) {
  const n = daysBetween(from, to) + 1;
  const m = site.skus.map(() => new Float64Array(Math.max(0, n)));
  if (n <= 0) return m;
  if (site.demand) {
    const off = daysBetween(site.day0, from);
    for (let i = 0; i < site.skus.length; i++) {
      const src = site.demand[i];
      for (let d = 0; d < n; d++) { const k = off + d; if (k >= 0 && k < src.length) m[i][d] = src[k]; }
    }
  } else {
    for (let d = 0; d < n; d++) for (const o of ordersOn(addDays(from, d))) for (const [i, q] of o.lines) m[i][d] += q;
  }
  return m;
}

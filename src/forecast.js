// Demand forecasting for AI-driven reorder points.
// Information set: only demand observed before the decision date (time-ordered, no leakage).
// Model: blended level (28/84-day means) x seasonal ratio from the same weeks last year,
// safety stock from recent volatility. Intermittent SKUs fall back to the baseline rule.
import { mean, std, round } from './util.js';

// hist: Float64Array of daily demand, index t = the decision day (exclusive end).
// Returns null when there is too little history.
// Seasonal ratio for a demand series: last year's next `horizon` days vs the days before them.
// The "before" window uses the same 28/84-day weighting as the level, so a ramp already in the
// level is not counted twice.
export function seasonRatio(hist, t, horizon) {
  if (t - 365 - 28 < 0) return null;
  const e = t - 365;
  const n = Math.min(84, e);
  const b84 = mean(Array.from(hist.subarray(e - n, e))), b28 = mean(Array.from(hist.subarray(e - 28, e)));
  const ahead = Array.from(hist.subarray(e, e + horizon));
  const lyBefore = 0.6 * b28 + 0.4 * b84, lyAhead = mean(ahead);
  return { lyBefore, lyAhead, units: b84 * n + lyAhead * ahead.length, ratio: lyBefore > 0 ? lyAhead / lyBefore : null };
}

// global: the warehouse-wide seasonal ratio for the same horizon (a robust prior for sparse SKUs).
// opts.noSeason: ročný sezónny pomer sa nepoužije (história kratšia ako požadovaný počet cyklov, A10).
export function forecastSku(hist, t, horizon, global = null, opts = {}) {
  if (t < 28) return null;
  const last = (n, end = t) => Array.from(hist.subarray(Math.max(0, end - n), end));
  const h28 = last(28), h84 = last(84);
  const m28 = mean(h28), m84 = mean(h84);
  const zeroShare = h84.filter(x => x === 0).length / h84.length;
  const level = 0.6 * m28 + 0.4 * m84;
  let season = 1, seasonNote = opts.noSeason ? 'sezónna zložka vypnutá: história je kratšia ako potrebný počet ročných cyklov' : 'bez údajov z minulého roka';
  const own = opts.noSeason ? null : seasonRatio(hist, t, horizon);
  if (own) {
    // credibility weighting: a SKU's own ratio counts fully only once ~100 units back it up
    const w = own.ratio !== null ? Math.min(1, own.units / 100) : 0;
    const g = global ?? 1;
    season = Math.min(3, Math.max(0.5, w * (own.ratio ?? g) + (1 - w) * g));
    seasonNote = `vlastný pomer ${own.ratio !== null ? round(own.ratio, 2) : 'n/a'} (minulý rok ${round(own.lyAhead, 2)}/deň v nasledujúcich týždňoch oproti ${round(own.lyBefore, 2)}/deň predtým) s váhou ${round(w * 100)} %, pomer celého skladu ${round(g, 2)} s váhou ${round((1 - w) * 100)} %`;
  }
  const sigma = Math.max(std(last(56)), level * 0.25);
  return { level, m28, m84, season, seasonNote, perDay: level * season, sigma, zeroShare };
}

// Weekly-sum forecast accuracy (WAPE) for a forecast-per-day function vs actual demand.
export function wape(actual, forecast) {
  let num = 0, den = 0;
  for (let i = 0; i < actual.length; i++) { num += Math.abs(actual[i] - forecast[i]); den += actual[i]; }
  return den ? num / den : null;
}

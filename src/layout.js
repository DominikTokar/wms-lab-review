// Warehouse geometry, slotting, routing and batching.
// Layout: parallel aisles with a front and a back cross aisle; depot at the front-left corner (x=0, y=0).
import { C } from './config.js';

// over: vlastné rozloženie firmy { aisles, baysPerSide, levels (1-4), aisleSpacing, bayWidth, depotPos ('corner'|'middle'), crossAisles (0|1|2) }.
// crossAisles = počet vnútorných priečnych uličiek (okrem prednej y=0 a zadnej y=L): 0 = len predná a zadná, 1 = + stredná (y=L/2), 2 = + v tretine a dvoch tretinách (y=L/3, 2L/3).
// Ak sa SKU do zadaných uličiek nezmestia, pridajú sa uličky a výsledok to uvádza (extended).
export function buildLayout(nSkus, over = null) {
  const o = over || {};
  const baysPerSide = o.baysPerSide || C.layout.baysPerSide, bayWidth = o.bayWidth || C.layout.bayWidth;
  const aisleSpacing = o.aisleSpacing || C.layout.aisleSpacing, crossAisle = C.layout.crossAisle;
  const levels = Math.min(4, Math.max(1, o.levels || C.layout.levels));
  const depotPos = o.depotPos === 'middle' ? 'middle' : 'corner';
  const crossAisles = o.crossAisles === 1 || o.crossAisles === 2 ? o.crossAisles : 0;
  const perAisle = 2 * baysPerSide * levels;
  const need = Math.ceil(nSkus / perAisle) + 1; // one spare aisle so re-slotting has room
  const aisles = o.aisles ? Math.max(o.aisles, need) : need;
  const extended = !!(o.aisles && aisles > o.aisles);
  const length = crossAisle * 2 + baysPerSide * bayWidth;
  const width = aisles * aisleSpacing;
  const depot = { x: depotPos === 'middle' ? width / 2 : 0, y: 0 };
  const crossYs = crossAisles === 2 ? [0, length / 3, (2 * length) / 3, length] : crossAisles === 1 ? [0, length / 2, length] : [0, length];
  const slots = [];
  for (let a = 0; a < aisles; a++) {
    for (let b = 0; b < baysPerSide; b++) {
      for (let s = 0; s < 2; s++) {
        for (let l = 1; l <= levels; l++) {
          const x = (a + 0.5) * aisleSpacing;
          const y = crossAisle + (b + 0.5) * bayWidth;
          slots.push({ id: slots.length, aisle: a, bay: b, side: s, level: l, x, y, depotDist: Math.abs(x - depot.x) + y,
            code: `${String(a + 1).padStart(2, '0')}-${String(b + 1).padStart(2, '0')}${s ? 'R' : 'L'}-${l}` });
        }
      }
    }
  }
  // Convenience order: nearest to the depot first; at equal distance prefer waist height (2), then 1, 3, 4.
  const levelRank = { 2: 0, 1: 1, 3: 2, 4: 3 };
  const ranked = [...slots].sort((p, q) => p.depotDist - q.depotDist || levelRank[p.level] - levelRank[q.level] || p.id - q.id);
  return { slots, ranked, aisles, length, width, extended, levels, baysPerSide, depot, depotPos, crossAisles, crossYs };
}

// Shortest walking distance between two points in the aisle grid (using front, back and any interior cross-aisles).
export function dist(L, p, q) {
  if (p.x === q.x) return Math.abs(p.y - q.y);
  const cys = L.crossYs || [0, L.length];
  let best = Infinity;
  for (let k = 0; k < cys.length; k++) {
    const cy = cys[k];
    const v = Math.abs(p.y - cy) + Math.abs(q.y - cy);
    if (v < best) best = v;
  }
  return Math.abs(p.x - q.x) + best;
}

// S-shape (traversal) heuristic: every visited aisle (or sub-aisle block when interior cross-aisles exist) is walked end to end;
// with an odd number of visited aisles in a block the last one is entered and left from the front of that block.
export function sShape(L, stops) {
  if (!stops.length) return 0;
  const dx = L.depot ? L.depot.x : 0;
  const cys = L.crossYs || [0, L.length];
  if (cys.length <= 2) {
    const byAisle = new Map();
    for (const s of stops) byAisle.set(s.x, Math.max(byAisle.get(s.x) || 0, s.y));
    const xs = [...byAisle.keys()].sort((a, b) => a - b);
    const k = xs.length;
    let d = Math.abs(xs[0] - dx) + (xs[k - 1] - xs[0]) + Math.abs(xs[k - 1] - dx);
    if (k % 2 === 0) d += k * L.length;
    else d += (k - 1) * L.length + 2 * byAisle.get(xs[k - 1]);
    return d;
  }
  // viac blokov oddelených vnútornými priečnymi uličkami: S-trasa po blokoch
  let d = 0, maxBlockY = 0;
  const allXs = [...new Set(stops.map(s => s.x))].sort((a, b) => a - b);
  d += Math.abs(allXs[0] - dx) + (allXs[allXs.length - 1] - allXs[0]) + Math.abs(allXs[allXs.length - 1] - dx);
  for (let b = 0; b < cys.length - 1; b++) {
    const y0 = cys[b], y1 = cys[b + 1], bL = y1 - y0;
    const inB = stops.filter(s => (b === cys.length - 2 ? s.y >= y0 && s.y <= y1 : s.y >= y0 && s.y < y1));
    if (!inB.length) continue;
    maxBlockY = Math.max(maxBlockY, y0);
    const byA = new Map();
    for (const s of inB) byA.set(s.x, Math.max(byA.get(s.x) || 0, s.y - y0));
    const xs = [...byA.keys()].sort((a, b) => a - b);
    const k = xs.length;
    if (k % 2 === 0) d += k * bL;
    else d += (k - 1) * bL + 2 * byA.get(xs[k - 1]);
  }
  return d + 2 * maxBlockY;
}

// Largest-gap heuristic (Hall 1993): the first and last visited aisle in each block are walked end to end; every other
// visited aisle is entered from both ends of the block up to the largest gap between picks, and left the same way.
export function largestGap(L, stops) {
  if (!stops.length) return 0;
  const dx = L.depot ? L.depot.x : 0;
  const cys = L.crossYs || [0, L.length];
  if (cys.length <= 2) {
    const byAisle = new Map();
    for (const s of stops) { if (!byAisle.has(s.x)) byAisle.set(s.x, []); byAisle.get(s.x).push(s.y); }
    const xs = [...byAisle.keys()].sort((a, b) => a - b);
    const k = xs.length;
    if (k === 1) return 2 * Math.abs(xs[0] - dx) + 2 * Math.max(...byAisle.get(xs[0]));
    let d = Math.abs(xs[0] - dx) + (xs[k - 1] - xs[0]) + Math.abs(xs[k - 1] - dx) + 2 * L.length;
    for (let i = 1; i < k - 1; i++) {
      const ys = [0, ...byAisle.get(xs[i]).sort((a, b) => a - b), L.length];
      let gap = 0;
      for (let j = 1; j < ys.length; j++) gap = Math.max(gap, ys[j] - ys[j - 1]);
      d += 2 * (L.length - gap);
    }
    return d;
  }
  let d = 0, maxBlockY = 0;
  const allXs = [...new Set(stops.map(s => s.x))].sort((a, b) => a - b);
  d += Math.abs(allXs[0] - dx) + (allXs[allXs.length - 1] - allXs[0]) + Math.abs(allXs[allXs.length - 1] - dx);
  for (let b = 0; b < cys.length - 1; b++) {
    const y0 = cys[b], y1 = cys[b + 1], bL = y1 - y0;
    const inB = stops.filter(s => (b === cys.length - 2 ? s.y >= y0 && s.y <= y1 : s.y >= y0 && s.y < y1));
    if (!inB.length) continue;
    maxBlockY = Math.max(maxBlockY, y0);
    const byA = new Map();
    for (const s of inB) { if (!byA.has(s.x)) byA.set(s.x, []); byA.get(s.x).push(s.y - y0); }
    const xs = [...byA.keys()].sort((a, b) => a - b);
    const k = xs.length;
    if (k === 1) { d += 2 * Math.max(...byA.get(xs[0])); continue; }
    d += 2 * bL;
    for (let i = 1; i < k - 1; i++) {
      const ys = [0, ...byA.get(xs[i]).sort((a, b) => a - b), bL];
      let gap = 0;
      for (let j = 1; j < ys.length; j++) gap = Math.max(gap, ys[j] - ys[j - 1]);
      d += 2 * (bL - gap);
    }
  }
  return d + 2 * maxBlockY;
}

// Nearest neighbour from the depot, then 2-opt improvement (open tour back to the depot).
export function optimisedRoute(L, stops) {
  if (!stops.length) return { d: 0, order: [] };
  const dep = L.depot || { x: 0, y: 0 };
  const pts = [dep, ...stops];
  const n = pts.length;
  const D = (i, j) => (i === 0 || j === 0 ? (i === j ? 0 : (Math.abs(pts[i || j].x - dep.x) + pts[i || j].y)) : dist(L, pts[i], pts[j]));
  const used = new Array(n).fill(false);
  const tour = [0];
  used[0] = true;
  for (let step = 1; step < n; step++) {
    const last = tour[tour.length - 1];
    let best = -1, bd = Infinity;
    for (let j = 1; j < n; j++) if (!used[j]) { const dd = D(last, j); if (dd < bd) { bd = dd; best = j; } }
    used[best] = true;
    tour.push(best);
  }
  tour.push(0);
  let improved = true, guard = 0;
  while (improved && guard++ < 50) {
    improved = false;
    for (let i = 1; i < tour.length - 2; i++) {
      for (let j = i + 1; j < tour.length - 1; j++) {
        const delta = D(tour[i - 1], tour[j]) + D(tour[i], tour[j + 1]) - D(tour[i - 1], tour[i]) - D(tour[j], tour[j + 1]);
        if (delta < -1e-9) { tour.splice(i, j - i + 1, ...tour.slice(i, j + 1).reverse()); improved = true; }
      }
    }
  }
  let d = 0;
  for (let i = 0; i < tour.length - 1; i++) d += D(tour[i], tour[i + 1]);
  return { d, order: tour.slice(1, -1).map(i => i - 1) };
}

// Split a task's lines into cart loads (lines, volume, weight limits).
// cart = { lines, volM3, kg } from the scenario; defaults to the constants.
export function cartLoads(lines, physics, cart = C.cart) {
  const loads = [];
  let cur = [], v = 0, kg = 0;
  for (const ln of lines) {
    const lv = physics ? ln.volM3 : 0, lk = physics ? ln.kg : 0;
    if (cur.length && (cur.length >= cart.lines || (physics && (v + lv > cart.volM3 || kg + lk > cart.kg)))) {
      loads.push(cur); cur = []; v = 0; kg = 0;
    }
    cur.push(ln); v += lv; kg += lk;
  }
  if (cur.length) loads.push(cur);
  return loads;
}

// Greedy order batching (order-wave combination): seed with the oldest task, then add the task
// sharing the most aisles with the batch while the cart has room.
export function batchTasks(tasks, physics, cart = C.cart) {
  const remaining = [...tasks];
  const batches = [];
  while (remaining.length) {
    const seed = remaining.shift();
    const batch = [seed];
    const aisles = new Set(seed.lines.map(l => l.slot.aisle));
    let nLines = seed.lines.length, vol = sumBy(seed.lines, 'volM3'), kg = sumBy(seed.lines, 'kg');
    if (nLines < cart.lines) {
      let added = true;
      while (added) {
        added = false;
        let best = -1, bestScore = -1;
        for (let i = 0; i < remaining.length && i < 400; i++) {
          const t = remaining[i];
          if (nLines + t.lines.length > cart.lines) continue;
          if (physics && (vol + sumBy(t.lines, 'volM3') > cart.volM3 || kg + sumBy(t.lines, 'kg') > cart.kg)) continue;
          let shared = 0;
          const ta = new Set(t.lines.map(l => l.slot.aisle));
          for (const a of ta) if (aisles.has(a)) shared++;
          const score = shared / ta.size;
          if (score > bestScore) { bestScore = score; best = i; }
        }
        if (best >= 0 && bestScore > 0) {
          const t = remaining.splice(best, 1)[0];
          batch.push(t);
          t.lines.forEach(l => aisles.add(l.slot.aisle));
          nLines += t.lines.length; vol += sumBy(t.lines, 'volM3'); kg += sumBy(t.lines, 'kg');
          added = true;
        }
      }
    }
    batches.push(batch);
  }
  return batches;
}
const sumBy = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);

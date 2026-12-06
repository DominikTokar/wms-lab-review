// Mixed palletizing on a EUR pallet using layer (shelf) packing.
// Baseline: first fit decreasing by volume, geometry only (like 5 of the 6 algorithms
// benchmarked in the MixedPalletBoxes paper). Violations are counted afterwards.
// AI: constraint-aware multi-start: strong/heavy cartons at the bottom, fragile and
// non-stackable cartons only in the top layer, load-bearing check before every new layer,
// and height-grouped layers to cut empty space (inspired by the paper's tabu search, the
// only algorithm there that used fragility and stackability).
// Multi-drop (B2): a handling unit may be { box, stop }; with layering 'lifo' the cartons for the
// last stop go to the bottom. Every plan reports how many cartons a driver must move to reach the
// cartons for each stop ("rehandled").
import { C } from './config.js';

// Fragile cartons may carry load, but only up to half their rated maximum ("limit heavy loads on
// fragile items", MixedPalletBoxes paper). Non-stackable cartons carry nothing.
export const FRAGILE_LOAD_SHARE = 0.5;

export function makePacker(opts = {}) {
  const P = { l: C.pallet.l, w: C.pallet.w, maxH: opts.maxH ?? C.pallet.maxH, maxKg: opts.maxKg ?? C.pallet.maxKg };
  const share = opts.fragileShare ?? FRAGILE_LOAD_SHARE;
  const lifo = opts.layering === 'lifo';
  const capacity = (box) => (!box.stackable ? 0 : box.fragile ? box.maxLoad * share : box.maxLoad);

  // Orientation: fragile cartons keep "this side up" (only length/width swap); others lie on their smallest side.
  function orient(b, upright) {
    let { l, w, h } = b;
    if (!upright) [l, w, h] = [b.l, b.w, b.h].sort((x, y) => y - x);
    if (l > P.l || w > P.w) { if (w <= P.l && l <= P.w) [l, w] = [w, l]; }
    if (l > P.l || w > P.w || h > P.maxH) return null;
    return { l, w, h };
  }

  // Fill one layer with shelf packing: rows along the 120 cm side.
  function fillLayer(items) {
    const placed = [], rest = [];
    let x = 0, y = 0, rowDepth = 0, height = 0;
    for (const it of items) {
      let { l, w } = it.dim;
      if (x + l > P.l && x + w <= P.l && l <= P.w) [l, w] = [w, l];
      if (x + l > P.l) { y += rowDepth; x = 0; rowDepth = 0; }
      if (y + w > P.w || l > P.l) { rest.push(it); continue; }
      placed.push(it);
      x += l; rowDepth = Math.max(rowDepth, w); height = Math.max(height, it.dim.h);
    }
    return { placed, rest, height, area: placed.reduce((s, it) => s + it.dim.l * it.dim.w, 0) };
  }

  const newPallet = () => ({ layers: [], h: 0, kg: 0, vol: 0, n: 0 });

  // Load on each carton from the layers above, spread by footprint share within its layer.
  function evaluate(pal) {
    let crush = 0, fragileUnder = 0, stackUnder = 0;
    for (let k = 0; k < pal.layers.length; k++) {
      const above = pal.layers.slice(k + 1).reduce((s, L) => s + L.kg, 0);
      if (!above) continue;
      const layer = pal.layers[k];
      for (const it of layer.placed) {
        const load = above * (it.dim.l * it.dim.w) / layer.area;
        if (!it.box.stackable) stackUnder++;
        else if (it.box.fragile && load > it.box.maxLoad * share) fragileUnder++;
        if (load > it.box.maxLoad) crush++;
      }
    }
    return { crush, fragileUnder, stackUnder };
  }

  // Cartons a driver moves: at each stop (in route order), every carton still on board in a layer
  // above the lowest layer holding cartons for this stop is taken off and put back.
  function rehandled(pal) {
    const stops = [...new Set(pal.layers.flatMap(L => L.placed.map(it => it.stop)))].sort((a, b) => a - b);
    if (stops.length < 2) return 0;
    const gone = new Set();
    let moved = 0;
    for (const s of stops) {
      let low = -1;
      for (let k = 0; k < pal.layers.length && low < 0; k++) if (pal.layers[k].placed.some(it => it.stop === s)) low = k;
      for (let k = low + 1; k < pal.layers.length; k++) for (const it of pal.layers[k].placed) if (!gone.has(it) && it.stop !== s) moved++;
      for (const L of pal.layers) for (const it of L.placed) if (it.stop === s) gone.add(it);
    }
    return moved;
  }

  function finish(pallets, oversize, t0) {
    const out = pallets.filter(p => p.n).map(p => {
      const v = evaluate(p);
      const capVol = P.l * P.w * P.maxH / 1e6;
      const usedVol = P.l * P.w * p.h / 1e6;
      return { n: p.n, kg: p.kg, h: p.h, vol: p.vol, util: p.vol / capVol, empty: usedVol ? 1 - p.vol / usedVol : 0, ...v,
        overweight: p.kg > P.maxKg, rehandled: rehandled(p) };
    });
    return { pallets: out, oversize, ms: Date.now() - t0 };
  }

  const unit = (h) => (h.box ? h : { box: h, stop: 0 });

  function packBaseline(hus) {
    const t0 = Date.now();
    const items = [], oversize = [];
    for (const h of hus) {
      const { box: b, stop } = unit(h);
      const dim = orient(b, false);
      dim ? items.push({ box: b, stop, dim, vol: b.l * b.w * b.h / 1e6 }) : oversize.push(b);
    }
    items.sort((a, b) => b.vol - a.vol);
    const pallets = [];
    let pal = newPallet(), queue = items;
    while (queue.length) {
      const layer = fillLayer(queue);
      if (!layer.placed.length) { queue.shift(); continue; }
      const kg = layer.placed.reduce((s, it) => s + it.box.weight, 0);
      if (pal.n && (pal.h + layer.height > P.maxH || pal.kg + kg > P.maxKg)) { pallets.push(pal); pal = newPallet(); }
      pal.layers.push({ ...layer, kg });
      pal.h += layer.height; pal.kg += kg; pal.n += layer.placed.length;
      pal.vol += layer.placed.reduce((s, it) => s + it.vol, 0);
      queue = layer.rest;
    }
    pallets.push(pal);
    return finish(pallets, oversize, t0);
  }

  function packConstrained(hus, sortKey) {
    const base = [], top = [], oversize = [];
    for (const h of hus) {
      const { box: b, stop } = unit(h);
      const dim = orient(b, b.fragile);
      if (!dim) { oversize.push(b); continue; }
      (!b.stackable ? top : base).push({ box: b, stop, dim, vol: b.l * b.w * b.h / 1e6, cap: capacity(b) });
    }
    // LIFO: the last stop's cartons first (bottom layers), then the usual order within a stop
    const byStop = (key) => (lifo ? (a, b) => b.stop - a.stop || key(a, b) : key);
    base.sort(byStop(sortKey));
    top.sort(byStop((a, b) => b.dim.h - a.dim.h || b.vol - a.vol));
    const pallets = [];
    let pal = newPallet();
    const canBear = (kg) => {
      // would adding `kg` on top crush any carton already on the pallet?
      for (let k = 0; k < pal.layers.length; k++) {
        const above = pal.layers.slice(k + 1).reduce((s, L) => s + L.kg, 0) + kg;
        const layer = pal.layers[k];
        for (const it of layer.placed) if (above * (it.dim.l * it.dim.w) / layer.area > it.cap) return false;
      }
      return true;
    };
    const close = () => { pallets.push(pal); pal = newPallet(); };
    const addLayer = (layer) => {
      const kg = layer.placed.reduce((s, it) => s + it.box.weight, 0);
      pal.layers.push({ ...layer, kg });
      pal.h += layer.height; pal.kg += kg; pal.n += layer.placed.length;
      pal.vol += layer.placed.reduce((s, it) => s + it.vol, 0);
    };
    let queue = base;
    while (queue.length) {
      const layer = fillLayer(queue);
      if (!layer.placed.length) { oversize.push(queue.shift().box); continue; }
      const kg = layer.placed.reduce((s, it) => s + it.box.weight, 0);
      if (pal.n && (pal.h + layer.height > P.maxH || pal.kg + kg > P.maxKg || !canBear(kg))) {
        // try to cap this pallet with one top-only layer before closing it
        if (top.length) {
          const cap = fillLayer(top.filter(t => pal.h + t.dim.h <= P.maxH));
          const capKg = cap.placed.reduce((s, it) => s + it.box.weight, 0);
          if (cap.placed.length && pal.kg + capKg <= P.maxKg && canBear(capKg)) {
            addLayer(cap);
            const used = new Set(cap.placed);
            for (let i = top.length - 1; i >= 0; i--) if (used.has(top[i])) top.splice(i, 1);
          }
        }
        close();
      }
      addLayer(layer);
      queue = layer.rest;
    }
    const takeFromTop = (layer) => {
      const used = new Set(layer.placed);
      for (let i = top.length - 1; i >= 0; i--) if (used.has(top[i])) top.splice(i, 1);
    };
    // remaining top-only cartons: first cap the open pallet, then one top-only layer per new pallet
    if (top.length && pal.n) {
      const cap = fillLayer(top.filter(t => pal.h + t.dim.h <= P.maxH));
      const capKg = cap.placed.reduce((s, it) => s + it.box.weight, 0);
      if (cap.placed.length && pal.kg + capKg <= P.maxKg && canBear(capKg)) { addLayer(cap); takeFromTop(cap); }
    }
    close();
    while (top.length) {
      const layer = fillLayer(top);
      if (!layer.placed.length) { oversize.push(top.shift().box); continue; }
      addLayer(layer);
      takeFromTop(layer);
      close();
    }
    return pallets;
  }

  function packAI(hus) {
    const t0 = Date.now();
    // multi-start: two orderings, keep the plan with fewer pallets, then less empty space
    const starts = [
      (a, b) => b.cap - a.cap || b.box.weight - a.box.weight,
      (a, b) => b.dim.h - a.dim.h || b.cap - a.cap,
    ];
    if (hus.length > 1500) starts.pop(); // very large loads: one start keeps runtime linear-ish
    let best = null;
    for (const key of starts) {
      const res = finish(packConstrained(hus, key), [], t0);
      const score = res.pallets.length * 10 + res.pallets.reduce((s, p) => s + p.empty, 0) / Math.max(1, res.pallets.length);
      if (!best || score < best.score) best = { ...res, score };
    }
    // oversize cartons are identified the same way in every start
    best.oversize = hus.map(h => unit(h).box).filter(b => !orient(b, b.fragile));
    best.ms = Date.now() - t0;
    return best;
  }

  // pravidlo s obmedzeniami (revízia 2026-11-25, bod 6): jedno pevné poradie (najpevnejšie a najťažšie dole, krehké navrch),
  // kontrola nosnosti pred každou vrstvou. Toto vie aj bežný pravidlový WMS; AI navyše skúša viac poradí a zlučuje podľa cieľa.
  function packRule(hus) {
    const t0 = Date.now();
    const res = finish(packConstrained(hus, (a, b) => b.cap - a.cap || b.box.weight - a.box.weight), [], t0);
    res.oversize = hus.map(h => unit(h).box).filter(b => !orient(b, b.fragile));
    res.ms = Date.now() - t0;
    return res;
  }

  return { packBaseline, packAI, packRule };
}

// Default packer with the constants (kept for callers outside the engine).
const DEFAULT = makePacker();
export const packBaseline = DEFAULT.packBaseline;
export const packAI = DEFAULT.packAI;

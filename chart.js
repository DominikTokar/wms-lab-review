// Graf denných ukazovateľov: čiara pre každý režim (priemer cez opakovania), voliteľne 7-dňový kĺzavý priemer.
// Skutočné hodnoty vidí len firma v prehliadači; do exportu ide len týždenný index bez dátumov (exporter.js, chartsExport).
const COLORS = { baseline: 'var(--base)', best: 'var(--best)', hitl: 'var(--hitl)', auto: 'var(--auto)', shadow: 'var(--shadow)' };
const W = 920, H = 330, L = 62, RM = 16, T = 16, B = 34;

export function smooth(a, k = 7) {
  return a.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - k + 1); j <= i; j++) if (a[j] != null) { s += a[j]; n++; } return n ? s / n : null; });
}
function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9))));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
function scale(dates, lines) {
  const all = lines.flatMap(l => l.values).filter(v => v != null && isFinite(v));
  if (!all.length) return null;
  let lo = Math.min(0, ...all), hi = Math.max(...all);
  if (hi === lo) hi = lo + 1;
  const step = niceStep((hi - lo) / 5);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const n = dates.length;
  return { lo, hi, step, n, x: (i) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - RM)), y: (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B) };
}

// lines: [{ mode, label, values }]
export function chartSvg(dates, lines, fmt) {
  const sc = scale(dates, lines);
  if (!sc) return '<p class="muted">—</p>';
  const { lo, hi, step, n, x, y } = sc;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">`;
  for (let v = lo; v <= hi + step / 1e6; v += step) s += `<line class="grid" x1="${L}" x2="${W - RM}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
  const ticks = Math.min(6, n);
  for (let k = 0; k < ticks; k++) { const i = Math.round((k / Math.max(1, ticks - 1)) * (n - 1)); s += `<text class="ax" x="${x(i)}" y="${H - 10}" text-anchor="${k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle'}">${dates[i]}</text>`; }
  for (const l of lines) {
    let d = '', pen = false;
    l.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    s += `<path class="ln" d="${d}" stroke="${COLORS[l.mode]}"/>`;
  }
  s += `<line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>`;
  s += lines.map((l, k) => `<circle r="4.5" fill="${COLORS[l.mode]}" data-dot="${k}" visibility="hidden"/>`).join('');
  s += `<rect x="${L}" y="0" width="${W - L - RM}" height="${H}" fill="transparent"/></svg>`;
  return s;
}

export function attachChart(box, dates, lines, fmt) {
  const svg = box.querySelector('svg.chart'), tip = box.querySelector('.ctip');
  const sc = scale(dates, lines);
  if (!svg || !tip || !sc) return;
  const { n, x, y } = sc;
  const cross = svg.querySelector('.cross');
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); svg.querySelectorAll('[data-dot]').forEach(c => c.setAttribute('visibility', 'hidden')); };
  svg.addEventListener('mousemove', (e) => {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const i = Math.max(0, Math.min(n - 1, Math.round(((p.x - L) / (W - L - RM)) * (n - 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    lines.forEach((l, k) => { const c = svg.querySelector(`[data-dot="${k}"]`); const v = l.values[i]; if (v == null) c.setAttribute('visibility', 'hidden'); else { c.setAttribute('cx', x(i)); c.setAttribute('cy', y(v)); c.setAttribute('visibility', 'visible'); } });
    tip.innerHTML = `<b>${dates[i]}</b>${lines.map(l => `<div><i style="background:${COLORS[l.mode]}"></i>${l.label}<span>${l.values[i] == null ? '—' : fmt(l.values[i])}</span></div>`).join('')}`;
    const r = box.getBoundingClientRect(), sr = svg.getBoundingClientRect();
    const px = sr.left - r.left + (x(i) / W) * sr.width;
    tip.style.left = `${Math.min(r.width - 200, Math.max(0, px + 14))}px`;
    tip.hidden = false;
  });
  svg.addEventListener('mouseleave', hide);
}

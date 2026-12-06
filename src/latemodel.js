// B6: predikcia meškania objednávky (strojové učenie).
// Logistická regresia trénovaná gradientným zostupom len na objednávkach, ktorých výsledok je už známy
// (vybavené včas, alebo po splatnosti). Predikuje sa pri prvom zaradení objednávky do plánu, teda pred
// výsledkom: hodnotenie (AUC) je v časovom poradí, bez úniku budúcnosti.

const sigmoid = (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));

export class LateModel {
  constructor({ maxSamples = 20000, trainOn = 5000, epochs = 15, lr = 0.1, l2 = 1e-3 } = {}) {
    Object.assign(this, { maxSamples, trainOn, epochs, lr, l2 });
    this.X = []; this.y = []; this.w = null; this.n = 0;
  }
  add(f, y) {
    this.X.push(f); this.y.push(y);
    if (this.X.length > this.maxSamples) { this.X.shift(); this.y.shift(); }
  }
  ready() { return this.w !== null; }
  train() {
    const n = Math.min(this.X.length, this.trainOn);
    if (n < 50) return;
    const X = this.X.slice(-n), y = this.y.slice(-n);
    const pos = y.reduce((s, v) => s + v, 0);
    if (pos < 5 || n - pos < 5) return; // jedna trieda: nie je sa z čoho učiť
    const d = X[0].length + 1;
    const w = this.w ? [...this.w] : new Array(d).fill(0);
    // váhy tried, aby zriedkavé meškanie nezaniklo
    const wPos = n / (2 * pos), wNeg = n / (2 * (n - pos));
    for (let e = 0; e < this.epochs; e++) {
      for (let i = 0; i < n; i++) {
        const f = X[i];
        let z = w[0];
        for (let k = 1; k < d; k++) z += w[k] * f[k - 1];
        const g = (sigmoid(z) - y[i]) * (y[i] ? wPos : wNeg);
        w[0] -= this.lr * g;
        for (let k = 1; k < d; k++) w[k] -= this.lr * (g * f[k - 1] + this.l2 * w[k]);
      }
    }
    this.w = w; this.n = n;
  }
  predict(f) {
    let z = this.w[0];
    for (let k = 1; k < this.w.length; k++) z += this.w[k] * f[k - 1];
    return sigmoid(z);
  }
}

// AUC (plocha pod ROC krivkou) z dvojíc [predikcia, skutočnosť 0/1]; 0,5 = náhoda, 1 = dokonalé.
export function auc(pairs) {
  const pos = pairs.filter(p => p[1] === 1).length, neg = pairs.length - pos;
  if (!pos || !neg) return null;
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  let rankSum = 0;
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1][0] === sorted[i][0]) j++;
    const r = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) if (sorted[k][1] === 1) rankSum += r;
    i = j + 1;
  }
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

// Web Worker: simulácia beží mimo hlavného vlákna, aby animácia a stránka ostali plynulé.
// Dáta firmy prídu cez postMessage z tej istej stránky a nikam inam neodchádzajú.
import { runJob } from './runner.js';

let ds = null;
self.onmessage = (e) => {
  const msg = e.data;
  try {
    if (msg.type === 'data') { ds = msg.dataset; self.postMessage({ type: 'ready' }); return; }
    if (msg.type === 'run') {
      for (let k = 0; k < msg.jobs.length; k++) {
        const r = runJob(ds, msg.settings, msg.jobs[k]);
        self.postMessage({ type: 'result', id: msg.id, index: k, total: msg.jobs.length, result: r });
      }
      self.postMessage({ type: 'done', id: msg.id });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, message: String(err && err.message || err), stack: String(err && err.stack || '') });
  }
};

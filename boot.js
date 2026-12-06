// Bežný (nie modulový) skript: ak sa aplikácia do 12 s nespustí (starý prehliadač), ukáže vysvetlenie.
(function () {
  var supportsModules = 'noModule' in document.createElement('script');
  function fail() {
    if (window.__wmsBooted) return;
    var el = document.getElementById('splash-fail');
    if (el) el.hidden = false;
    var bar = document.querySelector('#splash .sp-bar');
    if (bar) bar.style.display = 'none';
  }
  if (!supportsModules) setTimeout(fail, 300); else setTimeout(fail, 12000);
})();

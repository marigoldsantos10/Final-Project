/* Casa Alma preloader: fades the overlay out once the page has loaded.
   - data-min-duration (ms) on #ca-preloader keeps it up at least that long, so it never just flickers.
   - A safety timeout hides it anyway after 8s in case a slow asset stalls the load event.
   - window.CasaAlmaPreloader.show() / .hide() are exposed for page transitions or testing. */
(function () {
  var el = document.getElementById('ca-preloader');
  if (!el) return;
  var root = document.documentElement;
  var MAX_WAIT = 8000;
  var shownAt = 0; // performance.now() is measured from navigation start
  var pending = null, cleanup = null;

  function fadeMs() {
    var d = getComputedStyle(el).transitionDuration.split(',')[0].trim();
    return d.indexOf('ms') > -1 ? parseFloat(d) : parseFloat(d) * 1000;
  }

  function hide() {
    if (pending || el.classList.contains('is-hidden')) return;
    var min = parseInt(el.getAttribute('data-min-duration') || '800', 10);
    var wait = Math.max(0, min - (performance.now() - shownAt));
    pending = setTimeout(function () {
      pending = null;
      el.classList.add('is-hidden');
      el.setAttribute('aria-busy', 'false');
      root.classList.remove('ca-preloading');
      cleanup = setTimeout(function () { el.hidden = true; }, fadeMs() + 50);
    }, wait);
  }

  function show() {
    clearTimeout(pending); clearTimeout(cleanup); pending = cleanup = null;
    el.hidden = false;
    void el.offsetWidth; // restart CSS animations
    el.classList.remove('is-hidden');
    el.setAttribute('aria-busy', 'true');
    root.classList.add('ca-preloading');
    shownAt = performance.now();
  }

  window.CasaAlmaPreloader = { show: show, hide: hide, element: el };

  if (el.getAttribute('data-manual') !== null) return; // preview/testing mode
  root.classList.add('ca-preloading');
  if (document.readyState === 'complete') hide();
  else window.addEventListener('load', hide);
  setTimeout(hide, MAX_WAIT);
})();

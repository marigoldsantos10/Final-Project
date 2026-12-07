/* Rooms page: room cards with live availability for chosen dates */
CA.page = function () {
  'use strict';
  var ui = CA.ui, c = CA.components, d = CA.dates, cfg = CA.config, store = CA.store;
  var q = ui.params();
  var inEl = ui.$('#f-in'), outEl = ui.$('#f-out'), gEl = ui.$('#f-guests');

  c.guestOptions(gEl, c.maxCapacity(), q.guests || 2);
  if (q.in) inEl.value = q.in;
  if (q.out) outEl.value = q.out;
  c.linkDateInputs(inEl, outEl);
  if (!q.in) outEl.value = '';

  function render(checkIn, checkOut, guests) {
    var av = checkIn && checkOut ? store.availability(checkIn, checkOut) : null;
    var summary = ui.$('#avail-summary');
    if (av) {
      var open = cfg.roomTypes.filter(function (t) { return av[t.id].free > 0 && guests <= t.maxGuests; });
      var nights = d.nights(checkIn, checkOut);
      summary.innerHTML = open.length
        ? '<div class="notice notice-ok">' + ui.icon('circle-check') + '<div><strong>' + open.length + ' of ' + cfg.roomTypes.length + ' room types available</strong> for ' + d.formatRange(checkIn, checkOut) + ' (' + nights + (nights === 1 ? ' night' : ' nights') + ', ' + guests + (guests === 1 ? ' guest' : ' guests') + ').</div></div>'
        : '<div class="notice notice-warn">' + ui.icon('calendar-x') + '<div><strong>No rooms fit those dates and guests.</strong> Try shifting your stay by a day or two, or split the group across rooms.</div></div>';
    } else {
      summary.innerHTML = '<div class="notice notice-info">' + ui.icon('info') + '<div>Pick check-in and check-out dates above to see which rooms are free. Availability updates instantly from saved bookings.</div></div>';
    }
    ui.$('#room-list').innerHTML = cfg.roomTypes.map(function (t) {
      return c.roomCard(t, { av: av && av[t.id], guests: av ? guests : null, checkIn: checkIn, checkOut: checkOut });
    }).join('');
    c.wireCarousels(ui.$('#room-list'));
    ui.refreshIcons();
  }

  function apply(fromSubmit) {
    if (!inEl.value && !outEl.value) { render(null, null, Number(gEl.value)); return; }
    var errors = store.validateStay(inEl.value, outEl.value);
    var ok = ui.showErrors({ 'f-in': errors.checkIn, 'f-out': errors.checkOut }, ['f-in', 'f-out']);
    if (!ok) { if (fromSubmit) ui.toast(errors.checkIn || errors.checkOut, 'error'); return; }
    history.replaceState(null, '', '?' + new URLSearchParams({ in: inEl.value, out: outEl.value, guests: gEl.value }).toString() + location.hash);
    render(inEl.value, outEl.value, Number(gEl.value));
  }

  ui.$('#filter-form').addEventListener('submit', function (e) { e.preventDefault(); apply(true); });
  gEl.addEventListener('change', function () { apply(false); });
  ui.$('#f-clear').addEventListener('click', function () {
    inEl.value = ''; outEl.value = '';
    ui.setError('f-in', null); ui.setError('f-out', null);
    history.replaceState(null, '', location.pathname);
    render(null, null, Number(gEl.value));
  });

  apply(false);
  if (location.hash) { var el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }
};

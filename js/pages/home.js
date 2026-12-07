/* Home page: quick availability search + room preview */
CA.page = function () {
  'use strict';
  var ui = CA.ui, c = CA.components, d = CA.dates, cfg = CA.config;

  ui.$('#checkin-time').textContent = cfg.property.checkInTime;
  ui.$('#checkout-time').textContent = cfg.property.checkOutTime;

  // Activities (paid on site only)
  var actEl = ui.$('#activity-grid');
  if (actEl) {
    actEl.innerHTML = (cfg.activities || []).map(function (a) {
      return '<article class="card activity">' +
        '<div class="activity-media"><img src="' + ui.esc(a.img.thumb) + '" alt="' + ui.esc(a.name) + '" loading="lazy" style="object-position:' + ui.esc(a.pos || '50% 50%') + '">' +
        '<span class="activity-tag">Pay on site</span></div>' +
        '<div class="activity-body"><div class="activity-ico">' + ui.icon(a.icon) + '</div><h3>' + ui.esc(a.name) + '</h3><p>' + ui.esc(a.text) + '</p></div>' +
        '</article>';
    }).join('');
    ui.refreshIcons();
  }

  // Room preview (4 types)
  ui.$('#room-preview').innerHTML = cfg.roomTypes.map(function (t) { return c.roomCard(t, { compact: true }); }).join('');

  // Search form
  var inEl = ui.$('#s-in'), outEl = ui.$('#s-out'), gEl = ui.$('#s-guests'), errEl = ui.$('#search-error');
  c.guestOptions(gEl, c.maxCapacity(), 2);
  inEl.value = d.addDays(d.today(), 1);
  c.linkDateInputs(inEl, outEl);

  ui.$('#search-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var errors = CA.store.validateStay(inEl.value, outEl.value);
    var msg = errors.checkIn || errors.checkOut;
    errEl.textContent = msg || '';
    inEl.classList.toggle('is-invalid', !!errors.checkIn);
    outEl.classList.toggle('is-invalid', !!errors.checkOut);
    if (msg) return;
    location.href = 'rooms.html?' + new URLSearchParams({ in: inEl.value, out: outEl.value, guests: gEl.value }).toString();
  });
};

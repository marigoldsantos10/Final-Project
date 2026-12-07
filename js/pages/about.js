/* About Us: directions, map and help */
CA.page = function () {
  'use strict';
  var ui = CA.ui, p = CA.config.property;
  var q = encodeURIComponent(p.mapQuery);

  ui.$('#address').textContent = p.location;
  ui.$('#faq-pay').innerHTML = CA.config.paymentMethods.map(function (m) { return '<span class="flex items-center gap-8 small">' + ui.payLogo(m.id, 22) + ui.esc(m.label) + '</span>'; }).join('');
  ui.$('#fb-about').innerHTML = '<span class="small muted">Updates, photos and messages:</span> ' + ui.facebookLink('fb-inline');
  ui.$('#ci').textContent = p.checkInTime;
  ui.$('#co').textContent = p.checkOutTime;
  ui.$('#phone-link').textContent = p.phone;
  ui.$('#phone-link').href = 'tel:' + p.phone.replace(/\s/g, '');
  ui.$('#maps-link').href = p.mapUrl || 'https://www.google.com/maps/search/?api=1&query=' + q;
  // Embedded Google Map. When the site runs inside another page (e.g. a hosted
  // preview that blocks third-party frames) show a photo card with a link instead.
  var embedded = false;
  try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
  if (embedded) {
    var frame = ui.$('#map-frame');
    var card = document.createElement('a');
    card.className = 'map-fallback';
    card.href = ui.$('#maps-link').href;
    card.target = '_blank';
    card.rel = 'noopener';
    card.innerHTML = '<img src="assets/images/place/malumpati-aerial-sm.jpg" alt="">' +
      '<span class="map-pin">' + ui.icon('map-pin') + '</span>' +
      '<span class="map-label"><strong>Malumpati Cold Spring</strong><span>' + ui.esc(p.location) + '</span><em>' + ui.icon('navigation') + 'Open map in Google Maps</em></span>';
    frame.parentNode.replaceChild(card, frame);
    ui.refreshIcons();
  } else {
    ui.$('#map-frame').src = 'https://maps.google.com/maps?q=' + q + '&z=14&output=embed';
  }

  ui.$('#copy-address').addEventListener('click', function () {
    var done = function () { ui.toast('Address copied.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(p.location).then(done, function () { ui.toast('Couldn’t copy. Please select the address manually.', 'error'); });
    } else {
      ui.toast('Copying isn’t supported here. Please select the address manually.', 'info');
    }
  });
};

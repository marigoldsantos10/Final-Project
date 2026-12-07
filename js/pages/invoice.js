/* Invoice / booking receipt: invoice.html?ref=CA-... */
CA.page = function () {
  'use strict';
  var ui = CA.ui, q = ui.params();
  var b = CA.store.byRef(q.ref);
  var mount = ui.$('#invoice-mount');

  // Privacy: guests only see receipts they paid for or verified in this tab; signed-in staff see all.
  var allowed = b && (CA.store.verified.has(b.ref) || CA.store.session.get());
  if (q.ref && !allowed) {
    ui.$('.invoice-actions').classList.add('hidden');
    mount.innerHTML = '<form class="card card-pad" id="verify-form" novalidate style="max-width:520px; margin:0 auto">' +
      '<h1 class="h3" style="font-size:1.5rem">' + ui.icon('lock') + ' Confirm it’s your booking</h1>' +
      '<p class="muted small">For privacy, enter the email used for booking <strong>' + ui.esc(String(q.ref).toUpperCase()) + '</strong> to view its receipt.</p>' +
      '<div class="field"><label class="label" for="v-email">Email <span class="req">*</span></label><input class="input" id="v-email" type="email" autocomplete="email"></div>' +
      '<button class="btn btn-primary" type="submit">View receipt</button></form>';
    ui.refreshIcons();
    ui.$('#verify-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = ui.$('#v-email').value.trim();
      if (!v) { ui.setError('v-email', 'Enter your email.'); return; }
      if (!CA.store.verify(q.ref, v)) { ui.setError('v-email', 'That email doesn’t match a booking with this reference.'); return; }
      location.reload();
    });
    return;
  }

  if (!b) {
    ui.$('.invoice-actions').classList.add('hidden');
    mount.innerHTML = '<div class="card empty">' + ui.icon('file-question') +
      '<h2 class="h3">We couldn’t find that receipt</h2><p>' + (q.ref ? 'No booking matches <strong>' + ui.esc(q.ref) + '</strong> in this browser.' : 'No booking reference was given.') + '</p>' +
      '<a class="btn btn-primary" href="manage.html">Look up a booking</a></div>';
    return;
  }

  document.title = 'Receipt ' + b.ref + ' | Casa Alma - Malumpati Cold Spring';
  mount.innerHTML = CA.components.invoiceHTML(b);

  if (q['new']) {
    ui.$('#invoice-banner').innerHTML = '<div class="notice notice-ok mb-16">' + ui.icon('party-popper') +
      '<div><strong>' + ({ guarantee: 'Card verified, no charge today. You’re booked!', deposit: 'Deposit received. You’re booked!' }[CA.store.planOf(b)] || 'Payment successful. You’re booked!') + '</strong> Your reference is <strong>' + ui.esc(b.ref) + '</strong>. ' +
      'A confirmation email would be sent to ' + ui.esc(b.guest.email) + ' (simulated in this prototype). Save or print this receipt for check-in.</div></div>';
    ui.toast('Booking confirmed: ' + b.ref);
  }

  ui.$('#print-btn').addEventListener('click', function () { window.print(); });

  // Download a standalone copy of the receipt (styles included) as an .html file.
  ui.$('#dl-btn').addEventListener('click', function () {
    var css = '';
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      try { Array.prototype.forEach.call(s.cssRules, function (r) { css += r.cssText + '\n'; }); } catch (e) { /* cross-origin font sheet */ }
    });
    var node = mount.cloneNode(true);
    ui.$$('img', node).forEach(function (img) { img.setAttribute('src', img.src); }); // absolute URLs
    var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Receipt ' + b.ref + '</title>' +
      '<style>' + css + '</style></head><body style="padding:24px">' + node.innerHTML + '</body></html>';
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    link.download = 'CasaAlma-Receipt-' + b.ref + '.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    ui.toast('Receipt downloaded.');
  });
};

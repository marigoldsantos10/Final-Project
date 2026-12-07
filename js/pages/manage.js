/* Guest self-service: look up a booking (reference + email), view receipt,
   rebook dates or request a cancellation. Paid bookings are otherwise locked. */
CA.page = function () {
  'use strict';
  var ui = CA.ui, d = CA.dates, store = CA.store, cfg = CA.config, esc = ui.esc;
  var refEl = ui.$('#m-ref'), emailEl = ui.$('#m-email');
  var pct = function (r) { return Math.round(r * 100) + '%'; };

  var HRS = cfg.policy.payOnSite.lateCancelHours;
  /** Cancellation terms for one payment plan (with this booking's amounts when given). */
  function policyTable(b, onlyPlan) {
    var plan = onlyPlan || (b ? store.planOf(b) : null);
    var head = function (cols) { return '<table class="policy-table' + (cols.length > 2 ? ' cols-3' : '') + '"><thead><tr>' + cols.map(function (c, i) { return '<th' + (i ? ' class="num"' : '') + '>' + c + '</th>'; }).join('') + '</tr></thead><tbody>'; };
    var full = head(['When you cancel', 'Fee'].concat(b ? ['Refund'] : [])) +
      cfg.policy.cancellationTiers.map(function (t) {
        return '<tr><td>' + esc(t.label) + '</td><td class="num">' + pct(t.rate) + ' of amount paid</td>' +
          (b ? '<td class="num">' + CA.money(store.paidOf(b) * (1 - t.rate)) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table>';
    var dl = b ? ' (until ' + esc(store.formatDateTime(store.cancelDeadline(b))) + ')' : '';
    var guarantee = head(['When you cancel', 'Charge to your card']) +
      '<tr><td>At least ' + HRS + ' hours before check-in' + (dl ? '<span class="amt muted">' + dl.replace(/^ \(|\)$/g, '') + '</span>' : '') + '</td><td class="num">Nothing</td></tr>' +
      '<tr><td>Within ' + HRS + ' hours of check-in, or no-show</td><td class="num">1 night or 50% of the stay, whichever is lower' + (b ? '<span class="amt">' + CA.money(store.guaranteeFee(b)) + '</span>' : '') + '</td></tr></tbody></table>';
    var deposit = head(['When you cancel', 'Your 30% deposit']) +
      '<tr><td>At least ' + HRS + ' hours before check-in' + (dl ? '<span class="amt muted">' + dl.replace(/^ \(|\)$/g, '') + '</span>' : '') + '</td><td class="num">Refunded in full' + (b ? '<span class="amt">' + CA.money(store.paidOf(b)) + '</span>' : '') + '</td></tr>' +
      '<tr><td>Within ' + HRS + ' hours of check-in, or no-show</td><td class="num">Forfeited</td></tr></tbody></table>';
    if (plan === 'guarantee') return guarantee;
    if (plan === 'deposit') return deposit;
    if (plan === 'full' || plan === 'site') return full;
    return '<h3 class="policy-h">Paid in full online</h3>' + full +
      '<h3 class="policy-h">Pay on site · card guarantee (₱0 today)</h3>' + guarantee +
      '<h3 class="policy-h">Pay on site · 30% deposit</h3>' + deposit;
  }

  function statusNote(b) {
    var cr = b.cancelRequest, plan = store.planOf(b);
    if (b.status === 'cancelled') {
      if (b.feeCharge) return '<div class="notice notice-danger mt-16">' + ui.icon('credit-card') + '<div><strong>Cancelled.</strong> ' + esc(b.feeCharge.reason) + ' fee of ' + CA.money(b.feeCharge.amount) + ' was charged to your card ending ' + esc(b.feeCharge.last4) + '. <em>Simulated.</em></div></div>';
      if (b.refund && b.refund.feeDue) return '<div class="notice notice-warn mt-16">' + ui.icon('credit-card') + '<div><strong>Cancelled late.</strong> A fee of ' + CA.money(b.refund.fee) + ' will be charged to your card on file.</div></div>';
      if (b.refund) return '<div class="notice notice-info mt-16">' + ui.icon('receipt') + '<div><strong>Cancelled.</strong> ' +
        (store.paidOf(b) === 0 && !b.refund.amount ? 'Nothing was charged.' : plan === 'deposit' && !b.refund.amount ? 'Your deposit was kept because the cancellation was within ' + HRS + ' hours of check-in.' :
          'Refund of ' + CA.money(b.refund.amount) + (b.refund.fee ? ' (' + esc(b.refund.label || ('fee ' + pct(b.refund.rate))) + ': ' + CA.money(b.refund.fee) + ')' : ' (full refund)') + ' to your original payment method. <em>Simulated.</em>') + '</div></div>';
    }
    if (cr && cr.status === 'pending') {
      return '<div class="notice notice-warn mt-16">' + ui.icon('hourglass') + '<div><strong>Cancellation requested</strong> on ' + d.format(cr.at.slice(0, 10)) +
        '. ' + (cr.charge ? 'Once approved, a late-cancellation fee of ' + CA.money(cr.fee) + ' is charged to your card on file.' : cr.refund > 0 ? 'Once approved by our team you’ll be refunded ' + CA.money(cr.refund) + (cr.fee ? ' (' + esc(cr.label || pct(cr.rate) + ' fee') + ')' : '') + '.' : 'Once approved, nothing is charged.') +
        ' Your room stays reserved until then.</div></div>';
    }
    if (cr && cr.status === 'declined') {
      return '<div class="notice notice-danger mt-16">' + ui.icon('circle-x') + '<div><strong>Cancellation request declined.</strong> Your booking is still active. Please call ' + esc(cfg.property.phone) + ' if you have questions.</div></div>';
    }
    if (b.status === 'confirmed') {
      var lead = plan === 'guarantee' ? '<strong>Confirmed, card guaranteed.</strong> ' + CA.money(store.balanceOf(b)) + ' is due when you check in. Free cancellation until ' + esc(store.formatDateTime(store.cancelDeadline(b))) + '.'
        : plan === 'deposit' ? '<strong>Deposit confirmed.</strong> ' + CA.money(store.balanceOf(b)) + ' is due on site at check-in. Your deposit is refundable until ' + esc(store.formatDateTime(store.cancelDeadline(b))) + '.'
        : store.balanceOf(b) > 0 ? '<strong>Confirmed.</strong> ' + CA.money(store.balanceOf(b)) + ' is due at the front desk.'
        : '<strong>Paid and confirmed.</strong>';
      return '<div class="notice notice-info mt-16">' + ui.icon('lock') + '<div>' + lead + ' Confirmed bookings can’t be edited. You can ' +
        (store.canRebook(b).ok ? 'move it to new dates once, or ' : '') + 'request a cancellation.</div></div>';
    }
    return '';
  }

  function detailCard(b) {
    var t = store.roomType(b.typeId), u = store.unit(b.unitId);
    var pending = b.cancelRequest && b.cancelRequest.status === 'pending';
    var canCancel = b.status === 'confirmed' && b.checkIn >= d.today() && !pending;
    var rb = store.canRebook(b);
    return '<article class="card animate-fade-up" style="overflow:hidden">' +
      '<div class="grid bk-grid" style="gap:0">' +
        '<img src="' + t.photos[0].thumb + '" alt="' + esc(t.name) + '" style="width:100%; height:100%; object-fit:cover; min-height:180px">' +
        '<div class="card-pad">' +
          '<div class="flex between items-center wrap gap-8 mb-8"><span class="ref-big">' + esc(b.ref) + '</span>' +
            (pending ? '<span class="badge badge-warn"><span class="dot"></span>Cancellation pending</span>' : ui.statusBadge(b.status)) + '</div>' +
          '<h2 class="h3" style="font-size:1.4rem">' + esc(t.name) + '</h2>' +
          '<dl class="details">' +
            '<dt>Guest</dt><dd>' + esc(b.guest.name) + '</dd>' +
            '<dt>Dates</dt><dd>' + d.formatRange(b.checkIn, b.checkOut) + ' (' + b.totals.nights + (b.totals.nights === 1 ? ' night' : ' nights') + ')</dd>' +
            '<dt>Guests</dt><dd>' + b.guests + '</dd>' +
            '<dt>Total</dt><dd>' + CA.money(b.totals.total) + ' ' + ui.payBadge(b) + '</dd>' +
            '<dt>Paid</dt><dd>' + CA.money(store.paidOf(b)) + (b.status !== 'cancelled' && store.balanceOf(b) > 0 ? ' · <strong>' + CA.money(store.balanceOf(b)) + ' due at check-in</strong>' : '') + '</dd>' +
            '<dt>Payment</dt><dd>' + esc(store.guaranteeText(b)) + '</dd>' +
          '</dl>' +
          statusNote(b) +
          '<div class="flex gap-8 wrap mt-16">' +
            '<a class="btn btn-primary btn-sm" href="invoice.html?ref=' + encodeURIComponent(b.ref) + '">' + ui.icon('receipt-text') + 'View receipt</a>' +
            (rb.ok ? '<button class="btn btn-ghost btn-sm" type="button" id="rebook-btn">' + ui.icon('calendar-range') + 'Rebook dates</button>' : '') +
            (canCancel ? '<button class="btn btn-ghost btn-sm" type="button" id="cancel-btn" style="color:var(--danger)">' + ui.icon('calendar-x') + 'Request cancellation</button>' : '') +
          '</div>' +
          (!rb.ok && b.status === 'confirmed' && !pending ? '<p class="small muted mt-8 mb-0">' + esc(rb.reason) + '</p>' : '') +
        '</div>' +
      '</div></article>';
  }

  function showBooking(b) {
    ui.$('#result').innerHTML = detailCard(b);
    var cancel = ui.$('#cancel-btn'), rebookBtn = ui.$('#rebook-btn');
    if (cancel) cancel.addEventListener('click', function () { openCancel(b); });
    if (rebookBtn) rebookBtn.addEventListener('click', function () { openRebook(b); });
    ui.refreshIcons();
  }

  /* ---------- Request cancellation ---------- */
  function openCancel(b) {
    var p = store.penaltyFor(b);
    var m = ui.modal({
      title: 'Request cancellation',
      size: 'lg',
      body:
        '<p>Our team reviews every request. What you get back depends on how you paid and how early you cancel.</p>' +
        policyTable(b) +
        '<div class="card card-pad mt-16" style="background:var(--sand); border:0">' +
          '<ul class="line-items">' +
            '<li><span>Paid so far</span><span>' + CA.money(store.paidOf(b)) + '</span></li>' +
            (p.charge
              ? '<li class="total"><span>' + esc(p.label) + '</span><span>' + CA.money(p.fee) + '</span></li>'
              : '<li><span>' + esc(p.label) + '</span><span>−' + CA.money(p.fee) + '</span></li>' +
                '<li class="total"><span>Refund after approval</span><span>' + CA.money(p.refund) + '</span></li>') +
          '</ul>' +
        '</div>' +
        '<form id="cancel-form" novalidate class="mt-16">' +
          '<div class="field"><label class="label" for="cx-reason">Reason <span class="req">*</span></label>' +
            '<select class="select" id="cx-reason"><option value="">Choose a reason</option><option>Change of travel plans</option><option>Found other accommodation</option><option>Weather or travel advisory</option><option>Health or family emergency</option><option>Other</option></select></div>' +
          '<label class="flex gap-8 small" style="align-items:flex-start; cursor:pointer"><input type="checkbox" id="cx-ack" style="margin-top:3px; accent-color: var(--accent)">' +
            '<span>' + (p.charge ? 'I understand my card on file will be charged ' + CA.money(p.fee) + '.' : p.fee ? 'I understand the ' + CA.money(p.fee) + ' fee.' : 'I understand my booking will be cancelled.') + ' My room stays reserved until the request is approved.</span></label>' +
        '</form>',
      actions: [
        { label: 'Keep my booking', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: 'Send request', cls: 'btn-danger', type: 'submit', form: 'cancel-form' }
      ]
    });
    ui.$('#cancel-form', m.el).addEventListener('submit', function (e) {
      e.preventDefault();
      var reason = ui.$('#cx-reason', m.el).value;
      if (!ui.showErrors({ 'cx-reason': reason ? null : 'Please choose a reason.' }, ['cx-reason'])) return;
      if (!ui.$('#cx-ack', m.el).checked) { ui.toast('Please tick the box to confirm you understand the fee.', 'error'); return; }
      var r = store.requestCancel(b.ref, reason);
      if (!r.ok) { ui.toast(r.error, 'error'); return; }
      m.close();
      ui.toast('Cancellation request sent. Our team will review it soon.');
      showBooking(r.booking);
    });
  }

  /* ---------- Rebook (same room type, same number of nights) ---------- */
  function openRebook(b) {
    var t = store.roomType(b.typeId);
    var m = ui.modal({
      title: 'Rebook your dates',
      body:
        '<p class="small muted">Move your ' + b.totals.nights + '-night stay in the ' + esc(t.name) + ' to new dates at no extra cost. You can do this ' +
          (cfg.policy.rebook.maxTimes === 1 ? 'once' : cfg.policy.rebook.maxTimes + ' times') + '.</p>' +
        '<form id="rebook-form" novalidate>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="rb-in">New check-in <span class="req">*</span></label><input class="input" type="date" id="rb-in"></div>' +
            '<div class="field"><label class="label" for="rb-out">New check-out</label><input class="input" type="date" id="rb-out" disabled></div>' +
          '</div>' +
          '<div id="rb-avail" aria-live="polite"></div>' +
        '</form>',
      actions: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: 'Confirm new dates', cls: 'btn-primary', type: 'submit', form: 'rebook-form' }
      ]
    });
    var inEl = ui.$('#rb-in', m.el), outEl = ui.$('#rb-out', m.el);
    inEl.min = d.today();
    inEl.max = d.addDays(d.today(), cfg.rules.maxAdvanceDays);
    function check() {
      if (!inEl.value) { ui.$('#rb-avail', m.el).innerHTML = ''; outEl.value = ''; return; }
      outEl.value = d.addDays(inEl.value, b.totals.nights);
      var errs = store.validateStay(inEl.value, outEl.value);
      var free = !errs.checkIn && !errs.checkOut && store.freeUnits(b.typeId, inEl.value, outEl.value, b.ref).length > 0;
      ui.$('#rb-avail', m.el).innerHTML = errs.checkIn || errs.checkOut
        ? '<span class="badge badge-danger">' + esc(errs.checkIn || errs.checkOut) + '</span>'
        : free ? '<span class="badge badge-ok"><span class="dot"></span>Available for ' + d.formatRange(inEl.value, outEl.value) + '</span>'
               : '<span class="badge badge-danger"><span class="dot"></span>Not available for those dates</span>';
    }
    inEl.addEventListener('change', check);
    ui.$('#rebook-form', m.el).addEventListener('submit', function (e) {
      e.preventDefault();
      if (!ui.showErrors({ 'rb-in': inEl.value ? null : 'Choose a new check-in date.' }, ['rb-in'])) return;
      var r = store.rebook(b.ref, inEl.value);
      if (!r.ok) { ui.setError(inEl, r.error); return; }
      m.close();
      ui.toast('Your stay is now ' + d.formatRange(r.booking.checkIn, r.booking.checkOut) + '.');
      showBooking(r.booking);
    });
  }

  /* ---------- Lookup ---------- */
  ui.$('#lookup-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var ref = refEl.value.trim().toUpperCase(), email = emailEl.value.trim();
    var errors = {};
    if (!ref) errors['m-ref'] = 'Enter your booking reference.';
    else if (!/^CA-[A-Z0-9-]{4,}$/.test(ref)) errors['m-ref'] = 'References look like CA-261201-ABCDE.';
    if (!email) errors['m-email'] = 'Enter the email you booked with.';
    else if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) errors['m-email'] = 'Enter a valid email address.';
    if (!ui.showErrors(errors, ['m-ref', 'm-email'])) return;
    var b = store.verify(ref, email);
    if (!b) {
      // Same message whether the reference or the email is wrong, so other guests' bookings can't be probed.
      ui.$('#result').innerHTML = '<div class="notice notice-warn">' + ui.icon('search-x') + '<div><strong>No booking found.</strong> Check the reference and email match what’s on your receipt. Bookings are only saved in the browser they were made in.</div></div>';
      ui.refreshIcons();
      return;
    }
    showBooking(b);
  });

  ui.$('#policy').innerHTML = policyTable(null);

  var q = ui.params();
  if (q.ref) refEl.value = q.ref;
};

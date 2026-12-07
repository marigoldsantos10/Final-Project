/* ==================================================================
   Casa Alma — reusable page pieces (room cards, date inputs, receipts)
   ================================================================== */
window.CA = window.CA || {};

(function () {
  'use strict';
  var ui = CA.ui, esc = ui.esc, icon = ui.icon, cfg = CA.config, d = CA.dates;

  var AMENITY_ICONS = {
    'Air-conditioning': 'snowflake', 'Hot & cold shower': 'shower-head', 'Free Wi-Fi': 'wifi',
    'Sitting area': 'armchair', 'Fresh towels': 'sparkles', 'Work desk': 'lamp-desk', 'Garden view': 'trees',
    'Window lounge': 'armchair', 'Smart TV': 'tv', 'Loft bunks': 'bed', 'Group-friendly': 'users'
  };

  /** Availability badge for a room type given its availability entry (or null when no dates). */
  function availBadge(av, guests, type) {
    if (guests && guests > type.maxGuests) return '<span class="badge badge-muted">' + icon('users') + 'Max ' + type.maxGuests + ' guests</span>';
    if (!av) return '<span class="badge badge-info">' + icon('calendar') + 'Select dates to check</span>';
    if (av.free === 0) return '<span class="badge badge-danger"><span class="dot"></span>Fully booked</span>';
    if (av.free < av.total) return '<span class="badge badge-warn"><span class="dot"></span>' + av.free + ' of ' + av.total + ' left</span>';
    return '<span class="badge badge-ok"><span class="dot"></span>Available' + (av.total > 1 ? ' · ' + av.total + ' rooms' : '') + '</span>';
  }

  /**
   * Room card HTML. opts: { compact, av, guests, checkIn, checkOut }
   */
  function roomCard(t, opts) {
    opts = opts || {};
    var bookable = !opts.av || opts.av.free > 0;
    var fits = !opts.guests || opts.guests <= t.maxGuests;
    var qs = new URLSearchParams({ room: t.id });
    if (opts.checkIn) qs.set('in', opts.checkIn);
    if (opts.checkOut) qs.set('out', opts.checkOut);
    if (opts.guests) qs.set('guests', opts.guests);
    var units = t.units.map(function (u) { return u.nickname; }).join(' & ');
    var multi = t.photos.length > 1 && !opts.compact;

    return '<article class="card room-card' + (opts.compact ? ' mini-card' : '') + '" id="room-' + t.id + '">' +
      '<div class="room-media" data-room="' + t.id + '">' +
        '<img src="' + t.photos[0].thumb + '" alt="' + esc(t.name) + ' at Casa Alma" loading="lazy">' +
        (opts.compact ? '' : availBadge(opts.av, opts.guests, t)) +
        (multi ? '<button class="nav-arrow prev" type="button" aria-label="Previous photo">' + icon('chevron-left') + '</button>' +
                 '<button class="nav-arrow next" type="button" aria-label="Next photo">' + icon('chevron-right') + '</button>' +
                 '<div class="dots" aria-hidden="true">' + t.photos.map(function (p, i) { return '<span' + (i ? '' : ' class="on"') + '></span>'; }).join('') + '</div>' : '') +
      '</div>' +
      '<div class="room-body">' +
        '<h3>' + esc(t.name) + '</h3>' +
        '<div class="room-meta">' +
          '<span>' + icon('users') + 'Fits ' + t.capacity + ' guests</span>' +
          '<span>' + icon('bed-double') + esc(t.bed) + '</span>' +
          (opts.compact ? '' : '<span>' + icon('ruler') + esc(t.size) + '</span><span>' + icon('door-open') + t.units.length + (t.units.length > 1 ? ' rooms' : ' room') + ' (' + esc(units) + ')</span>') +
        '</div>' +
        '<p class="occ-note">' + icon('bed-single') + '<span>Fits ' + t.capacity + ' guests • Max ' + t.maxGuests + ' guests with 1 extra mattress (' + CA.money(cfg.fees.extraGuestRate).replace('.00', '') + '/extra head/night)</span></p>' +
        (opts.guests && opts.guests > t.capacity && opts.guests <= t.maxGuests ? '<p class="occ-note on">' + icon('circle-plus') + '<span>' + mattressText(opts.guests - t.capacity) + '</span></p>' : '') +
        (opts.compact ? '<p class="small muted mb-0">' + esc(t.blurb) + '</p>' :
          '<p class="muted">' + esc(t.blurb) + '</p>' +
          '<ul class="amenities" aria-label="Amenities">' + t.amenities.map(function (a) {
            return '<li>' + icon(AMENITY_ICONS[a] || 'check') + esc(a) + '</li>';
          }).join('') + '</ul>') +
        '<div class="room-foot">' +
          '<div>' + priceHTML(t, opts.checkIn, opts.checkOut, true) + '</div>' +
          (opts.compact
            ? '<a class="btn btn-ghost btn-sm" href="rooms.html#room-' + t.id + '">View</a>'
            : (bookable && fits
              ? '<a class="btn btn-primary" href="book.html?' + qs.toString() + '">Book this room ' + icon('arrow-right') + '</a>'
              : '<button class="btn btn-ghost" type="button" disabled>' + (fits ? 'Unavailable for these dates' : 'Too many guests') + '</button>')) +
        '</div>' +
      '</div>' +
    '</article>';
  }

  /** Price block for a room: stay average + seasonal tag when dates are known, else today's rate. */
  function priceHTML(t, checkIn, checkOut, big) {
    var q = checkIn && checkOut ? CA.store.quote(t.id, checkIn, checkOut) : null; // room rate only (extra heads shown separately)
    var today = CA.store.rateOn(t.id, d.today());
    var rate = q ? q.rate : today.rate;
    var tag = q ? q.tags.join(' · ') : today.tag;
    var size = big ? '' : ' style="font-size:1.2rem"';
    return '<div class="price"' + size + '>' + CA.money(rate).replace('.00', '') + ' <small>/ night' + (q && q.segments.length > 1 ? ' avg' : '') + '</small></div>' +
      (tag ? '<span class="rate-tag ' + (/promo/i.test(tag) ? 'promo' : 'peak') + '">' + icon(/promo/i.test(tag) ? 'tag' : 'trending-up') + esc(tag) + '</span>' : '') +
      (!q && today.tag ? '<div class="small muted">Base ' + CA.money(t.price).replace('.00', '') + '</div>' : '');
  }
  function mattressText(extra) {
    return '1 Extra Mattress Included (Good for up to 2 extra guests) — ' + CA.money(cfg.fees.extraGuestRate).replace('.00', '') + '/head/night' + (extra ? ' · ' + extra + ' extra guest' + (extra === 1 ? '' : 's') : '');
  }
  /** "1 Extra Mattress (2 extra heads × ₱250 × 2 nights)" */
  function extraLabel(q) {
    return '1 Extra Mattress (' + q.extraGuests + ' extra head' + (q.extraGuests === 1 ? '' : 's') + ' × ' + CA.money(q.extraRate).replace('.00', '') + ' × ' + q.nights + (q.nights === 1 ? ' night' : ' nights') + ')';
  }
  /** Line items for the nightly charges of a quote (one line per rate band) plus the extra mattress. */
  function nightLines(q) {
    return roomLines(q) + (q.extraGuests ? '<li><span>' + esc(extraLabel(q)) + '</span><span>' + CA.money(q.extraCost) + '</span></li>' : '') +
      (q.addons || []).map(function (a) { return '<li><span>' + esc(addonLabel(a)) + ' (from ' + d.format(a.from) + ')</span><span>' + CA.money(a.cost) + '</span></li>'; }).join('');
  }
  function roomLines(q) {
    var segs = q.segments && q.segments.length ? q.segments : [{ rate: q.rate, nights: q.nights, tag: null }];
    return segs.map(function (sg) {
      return '<li><span>' + CA.money(sg.rate) + ' × ' + sg.nights + (sg.nights === 1 ? ' night' : ' nights') +
        (sg.tag ? ' <span class="rate-tag ' + (/promo/i.test(sg.tag) ? 'promo' : 'peak') + '">' + esc(sg.tag) + '</span>' : '') + '</span><span>' + CA.money(sg.rate * sg.nights) + '</span></li>';
    }).join('');
  }

  /** "1 Extra Mattress + 2 extra heads × ₱250 × 2 nights (from Dec 3)" for an in-stay add-on. */
  function addonLabel(a) {
    return (a.mattress ? '1 Extra Mattress + ' : 'Extra guest add-on: ') + a.heads + ' extra head' + (a.heads > 1 ? 's' : '') + ' × ' + CA.money(a.rate).replace('.00', '') + ' × ' + a.nights + (a.nights === 1 ? ' night' : ' nights');
  }

  function wireCarousels(root) {
    ui.$$('.room-media[data-room]', root).forEach(function (el) {
      var t = CA.store.roomType(el.getAttribute('data-room'));
      if (t && t.photos.length > 1) ui.carousel(el, t.photos);
    });
  }

  /** Sets min/max on a check-in/out pair and keeps check-out after check-in. */
  function linkDateInputs(inEl, outEl) {
    var today = d.today();
    inEl.min = today;
    inEl.max = d.addDays(today, cfg.rules.maxAdvanceDays);
    function sync() {
      if (inEl.value) {
        outEl.min = d.addDays(inEl.value, 1);
        if (!outEl.value || outEl.value <= inEl.value) outEl.value = d.addDays(inEl.value, 1);
      } else {
        outEl.min = d.addDays(today, 1);
      }
    }
    inEl.addEventListener('change', sync);
    sync();
  }

  function guestOptions(select, max, value) {
    var html = '';
    for (var i = 1; i <= max; i++) html += '<option value="' + i + '"' + (i === Number(value) ? ' selected' : '') + '>' + i + (i === 1 ? ' guest' : ' guests') + '</option>';
    select.innerHTML = html;
  }
  function maxCapacity() { return Math.max.apply(null, cfg.roomTypes.map(function (t) { return t.maxGuests; })); }

  /** Payment description for receipts and tables. */
  function paymentLabel(p) {
    if (!p) return '—';
    if (p.method === 'card') return (p.brand || 'Card') + ' •••• ' + p.last4;
    return p.label || 'Cash';
  }

  /** Full invoice markup for a booking (used by invoice page and admin modal). */
  function invoiceHTML(b) {
    var t = CA.store.roomType(b.typeId), u = CA.store.unit(b.unitId), p = cfg.property, q = b.totals;
    var cancelled = b.status === 'cancelled';
    var st = CA.store, ps = st.payState(b), plan = st.planOf(b), pay = b.payment || {};
    var paid = st.paidOf(b), bal = cancelled ? 0 : st.balanceOf(b);
    var paidOnline = typeof pay.paidToday === 'number' ? pay.paidToday : (b.source === 'walk-in' || plan === 'site' ? 0 : (pay.status === 'PAY ON ARRIVAL' ? 0 : q.total));
    var stampCls = cancelled ? ' cancelled' : ps.code === 'PAID IN FULL' ? ' ok-sm' : ps.code === 'DEPOSIT PAID' ? ' info' : ' due';
    var planName = { full: 'Pay in full now', guarantee: 'Pay on site — card guarantee', deposit: 'Pay on site — 30% deposit', site: 'Pay at the front desk' }[plan];
    var onSiteRule = plan === 'guarantee' || plan === 'deposit';
    var deadline = st.formatDateTime(st.cancelDeadline(b));
    var policyText = plan === 'guarantee'
      ? 'Card guarantee: free cancellation until ' + deadline + ' (' + cfg.policy.payOnSite.lateCancelHours + ' hours before check-in). Later cancellations and no-shows are charged 1 night or 50% of the stay, whichever is lower (' + CA.money(st.guaranteeFee(b)) + ').'
      : plan === 'deposit'
        ? '30% deposit: refundable in full if cancelled by ' + deadline + ' (' + cfg.policy.payOnSite.lateCancelHours + ' hours before check-in). Forfeited for later cancellations or no-shows.'
        : 'Paid bookings can’t be edited. Rebook once up to ' + cfg.policy.rebook.minDaysBefore + ' days before check-in, or request a cancellation (fee ' + cfg.policy.cancellationTiers.map(function (t) { return Math.round(t.rate * 100) + '%'; }).join(' / ') + ' depending on notice).';
    var collected = (pay.collected || []).filter(function (x) { return x.amount > 0; });
    return '<article class="card invoice print-area" aria-label="Invoice ' + esc(b.ref) + '">' +
      '<div class="invoice-head">' +
        '<div class="brand"><img src="' + p.logo + '" alt="' + esc(p.name) + ' logo" width="64" height="64">' +
          '<div><span class="brand-name">' + esc(p.name) + '</span><span class="brand-sub" style="display:block">Malumpati Cold Spring</span>' +
          '<div class="small muted" style="margin-top:8px; max-width: 280px;">' + esc(p.location) + '<br>' + esc(p.phone) + ' · ' + esc(p.email) + '</div></div></div>' +
        '<dl class="invoice-meta"><h1>' + (cancelled ? 'Cancelled' : 'Receipt') + '</h1>' +
          '<dt>Booking reference</dt><dd class="ref-big">' + esc(b.ref) + '</dd>' +
          '<dt>Issued</dt><dd>' + d.format(b.createdAt.slice(0, 10)) + '</dd>' +
          '<dt>Payment status</dt><dd>' + esc(ps.label) + '</dd></dl>' +
      '</div>' +
      '<div class="stamp' + stampCls + '" aria-hidden="true">' + esc(ps.stamp) + '</div>' +
      '<div class="invoice-cols">' +
        '<div><h4>Billed to</h4><p><strong>' + esc(b.guest.name) + '</strong></p><p>' + esc(b.guest.email) + '</p><p>' + esc(b.guest.phone) + '</p></div>' +
        '<div><h4>Stay</h4><p><strong>' + d.formatRange(b.checkIn, b.checkOut) + '</strong></p><p>Check-in ' + p.checkInTime + '</p><p>Check-out ' + p.checkOutTime + '</p></div>' +
        '<div><h4>Room</h4><p><strong>' + esc(t.name) + '</strong></p><p>' + esc(u.label) + ' · ' + esc(u.nickname) + '</p><p>' + b.guests + (b.guests === 1 ? ' guest' : ' guests') + '</p></div>' +
      '</div>' +
      '<table class="inv-table"><thead><tr><th>Description</th><th class="num">Rate</th><th class="num">Nights</th><th class="num">Amount</th></tr></thead><tbody>' +
        (q.segments && q.segments.length ? q.segments : [{ from: b.checkIn, to: b.checkOut, nights: q.nights, rate: q.rate, tag: null }]).map(function (sg) {
          return '<tr><td>' + esc(t.name) + ' (' + esc(u.label) + ')' + (sg.tag ? ' <span class="rate-tag ' + (/promo/i.test(sg.tag) ? 'promo' : 'peak') + '">' + esc(sg.tag) + '</span>' : '') +
            '<div class="small muted">' + d.format(sg.from) + ' to ' + d.format(sg.to) + (sg.rule && sg.tag !== 'Locked rate' ? ' · ' + esc(sg.rule) : '') + '</div></td>' +
            '<td class="num">' + CA.money(sg.rate) + '</td><td class="num">' + sg.nights + '</td><td class="num">' + CA.money(sg.rate * sg.nights) + '</td></tr>';
        }).join('') +
        (q.extraGuests ? '<tr><td>' + esc(extraLabel(q)) + '<div class="small muted">Good for up to 2 extra guests</div></td><td class="num">' + CA.money(q.extraRate) + '</td><td class="num">' + q.nights + '</td><td class="num">' + CA.money(q.extraCost) + '</td></tr>' : '') +
        (q.addons || []).map(function (a) {
          return '<tr><td>' + esc(addonLabel(a)) + ' <span class="rate-tag peak">Added during stay</span><div class="small muted">' + d.format(a.from) + ' to ' + d.format(a.to) + (a.at ? ' · added ' + d.format(a.at.slice(0, 10)) + (a.by ? ' by ' + esc(a.by) : '') : '') + '</div></td>' +
            '<td class="num">' + CA.money(a.rate * a.heads) + '</td><td class="num">' + a.nights + '</td><td class="num">' + CA.money(a.cost) + '</td></tr>';
        }).join('') +
      '</tbody></table>' +
      '<div class="inv-totals">' +
        (q.extraGuests || q.addonCost ? '<div><span>Room charges</span><span>' + CA.money(typeof q.roomSubtotal === 'number' ? q.roomSubtotal : q.subtotal - (q.addonCost || 0)) + '</span></div>' : '') +
        (q.extraGuests ? '<div><span>Extra mattress / guests</span><span>' + CA.money(q.extraCost) + '</span></div>' : '') +
        (q.addonCost ? '<div><span>Extra guests added during stay</span><span>' + CA.money(q.addonCost) + '</span></div>' : '') +
        '<div><span>Subtotal</span><span>' + CA.money(q.subtotal) + '</span></div>' +
        '<div><span>Service charge (' + Math.round(cfg.fees.serviceChargeRate * 100) + '%)</span><span>' + CA.money(q.service) + '</span></div>' +
        '<div><span>VAT (' + Math.round(cfg.fees.vatRate * 100) + '%)</span><span>' + CA.money(q.vat) + '</span></div>' +
        '<div class="grand"><span>Total stay cost</span><span>' + CA.money(q.total) + '</span></div>' +
        (paidOnline > 0 ? '<div><span>Paid online at booking' + (plan === 'deposit' ? ' (30% deposit)' : '') + '</span><span>' + CA.money(paidOnline) + '</span></div>' : '') +
        collected.map(function (x) {
          return '<div><span>Collected on site · ' + esc(x.label || st.methodName(x.method)) + (x.reference ? ' · Ref ' + esc(x.reference) : '') + ' · ' + d.format(x.at.slice(0, 10)) + '</span><span>' + CA.money(x.amount) + '</span></div>';
        }).join('') +
        (!cancelled ? '<div style="font-weight:700"><span>Total paid</span><span>' + CA.money(paid) + '</span></div>' : '') +
        (bal > 0.004 ? '<div style="color:var(--warn); font-weight:700"><span>Balance due ' + (b.status === 'checked-in' ? 'before check-out' : 'at check-in') + '</span><span>' + CA.money(bal) + '</span></div>' : '') +
        (b.feeCharge ? '<div style="color:var(--danger); font-weight:700"><span>' + esc(b.feeCharge.reason) + ' fee charged to card •••• ' + esc(b.feeCharge.last4) + '</span><span>' + CA.money(b.feeCharge.amount) + '</span></div>' : '') +
        (b.refund && b.refund.feeDue ? '<div style="color:var(--warn); font-weight:700"><span>Cancellation fee due (card on file)</span><span>' + CA.money(b.refund.fee) + '</span></div>' : '') +
        (b.refund && !b.feeCharge && !b.refund.feeDue ? (b.refund.fee ? '<div style="color:var(--danger)"><span>' + esc(b.refund.label || ('Cancellation fee (' + Math.round(b.refund.rate * 100) + '%)')) + '</span><span>' + CA.money(b.refund.fee) + '</span></div>' : '') +
          '<div style="font-weight:700"><span>Refunded</span><span>' + CA.money(b.refund.amount) + '</span></div>' : '') +
      '</div>' +
      '<div class="inv-pay">' +
        '<div><span>Payment option</span><strong>' + esc(planName) + '</strong></div>' +
        '<div><span>Amount paid online today</span><strong>' + CA.money(paidOnline) + '</strong><div class="small muted">' + (paidOnline ? 'at booking, ' + d.format(b.createdAt.slice(0, 10)) : plan === 'guarantee' ? 'No charge today' : 'Paid at the front desk') + '</div></div>' +
        '<div class="' + (bal > 0.004 ? 'due' : '') + '"><span>Remaining balance due ' + (b.status === 'checked-in' ? 'before check-out' : 'at check-in') + '</span><strong>' + CA.money(bal) + '</strong></div>' +
        '<div><span>' + (plan === 'guarantee' ? 'Payment guarantee' : 'Paid with') + '</span><strong style="font-size:.95rem">' + esc(st.guaranteeText(b)) + '</strong>' + (pay.token ? '<div class="small muted" style="font-family:monospace">' + esc(pay.token) + '</div>' : '') + '</div>' +
        (onSiteRule ? '<div><span>Free cancellation until</span><strong style="font-size:.95rem">' + esc(deadline) + '</strong><div class="small muted">' + cfg.policy.payOnSite.lateCancelHours + ' hours before check-in</div></div>' : '') +
      '</div>' +
      (b.guest.requests ? '<p class="small mt-16"><strong>Special requests:</strong> ' + esc(b.guest.requests) + '</p>' : '') +
      (b.adjustments && b.adjustments.length ? '<div class="mt-16 small"><strong>Revisions</strong><ul style="padding-left:18px; margin:6px 0 0">' + b.adjustments.map(function (a) {
        var fu = CA.store.unit(a.from.unitId), tu = CA.store.unit(a.to.unitId);
        return '<li>' + d.format(a.at.slice(0, 10)) + ': ' +
          (a.from.unitId !== a.to.unitId ? esc(fu.label) + ' \u2192 ' + esc(tu.label) + '; ' : '') +
          (a.from.checkIn !== a.to.checkIn || a.from.checkOut !== a.to.checkOut ? d.formatRange(a.from.checkIn, a.from.checkOut) + ' \u2192 ' + d.formatRange(a.to.checkIn, a.to.checkOut) + '; ' : '') +
          'total ' + CA.money(a.from.total) + ' \u2192 ' + CA.money(a.to.total) +
          (a.diff ? ' (' + (a.diff > 0 ? 'balance +' : 'refund ') + CA.money(Math.abs(a.diff)) + (a.settledText ? ', ' + esc(a.settledText.toLowerCase()) : ', unpaid') + ')' : '') +
          (a.note ? ' \u00B7 ' + esc(a.note) : '') + '</li>';
      }).join('') + '</ul></div>' : '') +
      '<div class="invoice-foot">' +
        '<span>Thank you for choosing ' + esc(p.name) + '. Please show this reference at the front desk.</span>' +
        '<span>' + esc(policyText) + '</span>' +
        '<span><strong>Demo notice:</strong> this is a simulated receipt. This is only a prototype, so no real payment was taken.</span>' +
      '</div>' +
    '</article>';
  }

  CA.components = {
    roomCard: roomCard, wireCarousels: wireCarousels, availBadge: availBadge,
    linkDateInputs: linkDateInputs, guestOptions: guestOptions, maxCapacity: maxCapacity,
    paymentLabel: paymentLabel, invoiceHTML: invoiceHTML, priceHTML: priceHTML, nightLines: nightLines, addonLabel: addonLabel, extraLabel: extraLabel, mattressText: mattressText
  };
})();

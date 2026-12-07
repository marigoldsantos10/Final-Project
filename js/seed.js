/* ==================================================================
   Casa Alma — sample bookings
   10 bookings created on first visit (or "Load sample bookings"), with
   dates relative to today so the calendar always has something to show.
   All names and contact details are fictional.
   ================================================================== */
window.CA = window.CA || {};

(function () {
  'use strict';

  // [unitId, start offset from today (days), nights, guest index, guests, source, special]
  // special: cancelled | request (pending cancellation) | guarantee | gcash | bank (30% deposit)
  var PLAN = [
    ['STD-1', -6, 2, 0, 2, 'online'],
    ['STD-1', -1, 3, 4, 3, 'online'],
    ['STD-1', 5, 2, 3, 2, 'online', 'gcash'],
    ['STD-2', 0, 2, 1, 2, 'walk-in'],
    ['STD-2', 8, 3, 2, 2, 'online', 'request'],
    ['DLX-1', 1, 2, 6, 2, 'online', 'guarantee'],
    ['DLX-1', 12, 2, 0, 2, 'online', 'bank'],
    ['FAM-1', -3, 2, 5, 5, 'online'],
    ['FAM-1', 3, 3, 2, 4, 'online'],
    ['BKD-1', 2, 2, 3, 6, 'online', 'cancelled']
  ];

  var GUESTS = [
    ['Sid Marky Santos', 'Quiet room please.'],
    ['Marlon Santos', 'Walk-in guest.'],
    ['Kristine Santos', 'Celebrating a birthday.'],
    ['Joshua Santos', ''],
    ['Eena Estolloso', 'Arriving late, around 9 PM.'],
    ['Severo Estolloso', 'Travelling with family, extra pillows please.'],
    ['Ace Estolloso', 'Early check-in if possible.']
  ];

  function slug(name) { return name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, ''); }

  // Illustrative monthly revenue (₱) for the months before the sample bookings, shaped by
  // Malumpati's seasons: summer (Mar–May) and holidays are busy, the rainy months are quiet.
  var SEASON = [0.52, 0.48, 0.70, 0.86, 0.92, 0.66, 0.50, 0.46, 0.42, 0.48, 0.55, 0.80];
  CA.seed = {
    /** { 'YYYY-MM': amount } for the 11 months before this one (shown separately from real bookings). */
    revenueHistory: function () {
      var t = CA.dates.today(), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)) - 1, out = {};
      for (var i = 1; i <= 11; i++) {
        var dt = new Date(y, m - i, 1), mi = dt.getMonth();
        var full = 5 * 2650 * 30 * 1.176; // 5 rooms at the average rate, incl. service and VAT
        out[dt.getFullYear() + '-' + String(mi + 1).padStart(2, '0')] = Math.round(full * SEASON[mi] * (0.94 + ((i * 37) % 11) / 100) / 100) * 100;
      }
      return out;
    },
    create: function () {
      var d = CA.dates, today = d.today();
      var list = [];
      PLAN.forEach(function (p, i) {
        var unit = CA.store.unit(p[0]);
        var checkIn = d.addDays(today, p[1]);
        var checkOut = d.addDays(checkIn, p[2]);
        var status = p[6] === 'cancelled' ? 'cancelled' : (checkOut <= today ? 'checked-out' : checkIn <= today ? 'checked-in' : 'confirmed');
        var g = GUESTS[p[3]];
        var created = d.addDays(checkIn, -(7 + (i % 9)));
        var walkIn = p[5] === 'walk-in';
        list.push({
          ref: 'CA-DEMO-' + String(101 + i),
          typeId: unit.typeId,
          unitId: unit.id,
          checkIn: checkIn,
          checkOut: checkOut,
          guests: p[4],
          guest: {
            name: g[0],
            email: slug(g[0]) + '@example.com',
            phone: '0917 ' + String(200 + i * 7).slice(-3) + ' ' + String(1000 + i * 137).slice(-4),
            requests: g[1]
          },
          totals: CA.store.quote(unit.typeId, checkIn, checkOut, { guests: p[4] }),
          payment: walkIn
            ? { plan: 'full', method: 'cash', label: 'Cash at front desk', status: 'PAID IN FULL', paidAt: checkIn + 'T14:00:00', paidToday: 0,
                collected: [{ amount: CA.store.quote(unit.typeId, checkIn, checkOut, { guests: p[4] }).total, method: 'cash', label: 'Cash', at: checkIn + 'T14:00:00', by: 'Front Desk' }] }
            : { plan: 'full', method: 'card', brand: i % 2 ? 'Mastercard' : 'Visa', last4: String(4242 + i * 11).slice(-4), cardholder: g[0].toUpperCase(),
                token: 'tok_' + (1e9 + i * 7919).toString(36) + 'demo', status: 'PAID IN FULL', paidAt: created + 'T10:00:00', paidToday: CA.store.quote(unit.typeId, checkIn, checkOut, { guests: p[4] }).total },
          amountPaid: CA.store.quote(unit.typeId, checkIn, checkOut, { guests: p[4] }).total,
          status: status,
          source: p[5],
          createdAt: created + 'T10:00:00',
          history: [{ at: created + 'T10:00:00', action: 'Booked (' + p[5] + ')', by: walkIn ? 'Front Desk' : 'Guest' }],
          demo: true,
          special: p[6] || null
        });
      });
      // A cancelled booking with its refund, and one pending cancellation request.
      list.forEach(function (bk) {
        if (bk.status === 'cancelled') {
          var fee = Math.round(bk.totals.total * 0.10 * 100) / 100;
          bk.refund = { rate: 0.10, fee: fee, amount: Math.round((bk.totals.total - fee) * 100) / 100, at: bk.createdAt, waived: false, label: 'Cancellation fee (10%, 7 or more days before check-in)' };
          bk.payment.status = 'PARTIALLY REFUNDED';
          bk.cancelledAt = bk.createdAt;
          bk.history.push({ at: bk.createdAt, action: 'Cancelled \u00B7 refund approved (10% fee)', by: 'Alma Chan (admin)' });
        }
      });
      // Pay-on-site examples: a card guarantee arriving tomorrow (inside the 48-hour window),
      // two 30% deposits (GCash and bank transfer), and one pending cancellation request.
      list.forEach(function (bk) {
        var sp = bk.special; delete bk.special;
        if (sp === 'guarantee') {
          bk.payment = { plan: 'guarantee', method: 'card', brand: 'Visa', last4: '4242', cardholder: bk.guest.name.toUpperCase(), expiry: '08/29',
            token: 'tok_guarantee_7f3k9q2m4x8d', paidToday: 0, status: 'CARD GUARANTEED', simulated: true };
          bk.amountPaid = 0;
        } else if (sp === 'gcash' || sp === 'bank') {
          var dep = Math.round(bk.totals.total * 0.30 * 100) / 100;
          bk.payment = { plan: 'deposit', method: sp, label: sp === 'gcash' ? 'GCash' : 'Bank transfer', reference: sp === 'gcash' ? '7012345678901' : 'BT-20419987', depositRate: 0.30, depositAmount: dep,
            paidToday: dep, paidAt: bk.createdAt, status: 'DEPOSIT PAID', simulated: true };
          bk.amountPaid = dep;
        } else if (sp === 'request') {
          var pfee = Math.round(bk.totals.total * 0.10 * 100) / 100;
          bk.cancelRequest = { status: 'pending', at: d.today() + 'T08:30:00', reason: 'Change of travel plans', rate: 0.10, fee: pfee, refund: Math.round((bk.totals.total - pfee) * 100) / 100, daysBefore: d.nights(d.today(), bk.checkIn), label: 'Cancellation fee (10%, 7 or more days before check-in)' };
          bk.history.push({ at: d.today() + 'T08:30:00', action: 'Cancellation requested (10% fee)', by: 'Guest' });
        }
      });
      return list;
    }
  };
})();

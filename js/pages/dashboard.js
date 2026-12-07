/* Admin / staff dashboard: stats, unit-by-date calendar, bookings table, walk-ins */
CA.page = function () {
  'use strict';
  var ui = CA.ui, d = CA.dates, cfg = CA.config, store = CA.store, c = CA.components, esc = ui.esc;

  /* ---------- Auth guard ---------- */
  var user = store.session.get();
  if (!user || !store.users.find(user.username)) { store.session.clear(); location.replace('login.html'); return; }
  var can = cfg.permissions[user.role] || {};
  var by = user.name + ' (' + user.role + ')';

  ui.$('#u-name').textContent = user.name;
  ui.$('#u-role').textContent = user.title;
  ui.$('#u-avatar').textContent = user.name.charAt(0);
  ui.$('#u-first').textContent = user.name.split(' ')[0];
  ui.$('#today-label').textContent = d.format(d.today(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  ui.$$('.admin-only').forEach(function (el) { el.classList.toggle('hidden', !can.resetData); });
  ui.$('#logout').addEventListener('click', function () { store.session.clear(); location.href = 'login.html'; });

  /* ---------- Stats ---------- */
  function renderStats() {
    var today = d.today(), list = store.all();
    var active = list.filter(function (b) { return b.status !== 'cancelled'; });
    var tonight = active.filter(function (b) { return b.checkIn <= today && b.checkOut > today; });
    var arrivals = active.filter(function (b) { return b.checkIn === today; });
    var departures = active.filter(function (b) { return b.checkOut === today; });
    var pendingArrivals = arrivals.filter(function (b) { return b.status === 'confirmed'; }).length;
    var month = today.slice(0, 7);
    var revenue = active.filter(function (b) { return b.checkIn.slice(0, 7) === month; })
      .reduce(function (s, b) { return s + b.totals.total; }, 0);
    var upcoming = active.filter(function (b) { return b.status === 'confirmed' && b.checkIn > today; }).length;
    var cards = [
      ['Occupied tonight', tonight.length + ' / ' + cfg.units.length, Math.round(tonight.length / cfg.units.length * 100) + '% occupancy', 'bed-double'],
      ['Arrivals today', arrivals.length, pendingArrivals + ' still to check in', 'log-in'],
      ['Departures today', departures.length, upcoming + ' upcoming bookings', 'log-out'],
      ['Revenue this month', CA.money(revenue).replace(/\.\d\d$/, ''), 'Stays starting in ' + d.format(today, { month: 'long' }), 'wallet']
    ];
    // Safety net: flag any room booked twice for the same night (e.g. from old or edited saved data).
    var clash = store.conflicts(), note = ui.$('#conflict-note');
    if (!note) { note = document.createElement('div'); note.id = 'conflict-note'; ui.$('#stats').parentNode.insertBefore(note, ui.$('#stats')); }
    note.className = clash.length ? 'notice notice-danger mb-16' : 'hidden';
    note.innerHTML = clash.length ? ui.icon('triangle-alert') + '<div><strong>Double booking found.</strong> ' + clash.map(function (c) { return esc(c[0]) + ' and ' + esc(c[1]); }).join('; ') + ' share a room on the same night. Edit one of them to move it.</div>' : '';
    ui.$('#stats').innerHTML = cards.map(function (k) {
      return '<div class="card stat-card"><div class="k">' + k[0] + ui.icon(k[3]) + '</div><div class="v">' + k[1] + '</div><div class="s">' + k[2] + '</div></div>';
    }).join('');
  }

  /* ---------- Calendar timeline ---------- */
  var view = '2w';
  var start = d.addDays(d.today(), -2);

  function rangeDays() {
    if (view === 'month') {
      var first = start.slice(0, 8) + '01';
      var dt = d.parse(first);
      var len = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      return { from: first, count: len };
    }
    return { from: start, count: view === 'week' ? 7 : 14 };
  }

  function renderTimeline() {
    var r = rangeDays(), today = d.today();
    var days = [];
    for (var i = 0; i < r.count; i++) days.push(d.addDays(r.from, i));
    var to = d.addDays(r.from, r.count); // exclusive
    ui.$('#cal-range').textContent = view === 'month'
      ? d.format(r.from, { month: 'long', year: 'numeric' })
      : d.formatRange(r.from, d.addDays(to, -1));

    var tl = ui.$('#timeline');
    tl.style.setProperty('--cols', r.count);

    function dayClass(iso) {
      var wd = d.parse(iso).getDay();
      return (wd === 0 || wd === 6 ? ' weekend' : '') + (iso === today ? ' today' : '');
    }

    var html = '<div class="tl-row tl-head"><div class="tl-unit">Room</div>' + days.map(function (iso, idx) {
      var dt = d.parse(iso);
      return '<div class="tl-day' + dayClass(iso) + '" style="grid-column:' + (idx + 2) + '">' +
        dt.toLocaleDateString('en-US', { weekday: 'short' }) + '<b>' + dt.getDate() + '</b></div>';
    }).join('') + '</div>';

    var bookings = store.all().filter(function (b) { return b.status !== 'cancelled' && b.checkIn < to && b.checkOut > r.from; });

    cfg.units.forEach(function (u) {
      var t = store.roomType(u.typeId);
      html += '<div class="tl-row"><div class="tl-unit"><strong>' + esc(u.label) + '</strong><small>' + esc(u.nickname) + ' · ' + esc(t.name.replace(' Room', '')) + '</small></div>';
      days.forEach(function (iso, idx) {
        var past = iso < today;
        html += '<button type="button" class="tl-cell' + dayClass(iso) + (past ? ' past' : '') + '" style="grid-column:' + (idx + 2) + '" data-unit="' + u.id + '" data-date="' + iso + '"' +
          (past ? ' tabindex="-1" aria-hidden="true"' : ' aria-label="Add walk-in for ' + esc(u.label) + ' on ' + d.format(iso) + '"') + '></button>';
      });
      bookings.filter(function (b) { return b.unitId === u.id; }).forEach(function (b) {
        var s = Math.max(0, d.nights(r.from, b.checkIn));
        var e = Math.min(r.count, d.nights(r.from, b.checkOut)); // exclusive
        var ps = store.payState(b);
        var cls = 'tl-bar ' + b.status + (b.cancelRequest && b.cancelRequest.status === 'pending' ? ' pending' : '') + (b.checkIn < r.from ? ' clip-start' : '') + (b.checkOut > to ? ' clip-end' : '');
        html += '<button type="button" class="' + cls + '" style="grid-column:' + (s + 2) + ' / ' + (e + 2) + '" data-ref="' + esc(b.ref) + '" ' +
          'title="' + esc(b.guest.name + ' · ' + d.formatRange(b.checkIn, b.checkOut) + ' · ' + b.status + ' · ' + ps.badge) + '">' +
          esc(b.guest.name) + '<small><span class="tl-pay tone-' + ps.tone + '">' + esc(ps.badge) + '</span> ' + b.totals.nights + 'n · ' + esc(b.status.replace('-', ' ')) + '</small></button>';
      });
      html += '</div>';
    });
    tl.innerHTML = html;

    ui.$$('.tl-bar', tl).forEach(function (el) {
      el.addEventListener('click', function () {
        var bk = store.byRef(el.getAttribute('data-ref'));
        if (bk && can.updateStatus && (bk.status === 'confirmed' || bk.status === 'checked-in')) openEdit(bk.ref);
        else openDetails(el.getAttribute('data-ref'));
      });
    });
    ui.$$('.tl-cell:not(.past)', tl).forEach(function (el) {
      el.addEventListener('click', function () {
        if (!can.walkIn) return;
        openWalkIn({ unitId: el.getAttribute('data-unit'), checkIn: el.getAttribute('data-date') });
      });
    });
  }

  ui.$$('.seg button').forEach(function (b) {
    b.addEventListener('click', function () {
      view = b.getAttribute('data-view');
      ui.$$('.seg button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      if (view !== 'month') start = d.addDays(d.today(), -2);
      else start = d.today();
      renderTimeline();
    });
  });
  function shift(dir) {
    if (view === 'month') {
      var dt = d.parse(start.slice(0, 8) + '01');
      dt.setMonth(dt.getMonth() + dir);
      start = d.toISO(dt);
    } else {
      start = d.addDays(start, dir * (view === 'week' ? 7 : 14));
    }
    renderTimeline();
  }
  ui.$('#cal-prev').addEventListener('click', function () { shift(-1); });
  ui.$('#cal-next').addEventListener('click', function () { shift(1); });
  ui.$('#cal-today').addEventListener('click', function () { start = view === 'month' ? d.today() : d.addDays(d.today(), -2); renderTimeline(); });

  /* ---------- Bookings table ---------- */
  var sortAsc = false;
  var roomSel = ui.$('#t-room');
  cfg.units.forEach(function (u) { roomSel.insertAdjacentHTML('beforeend', '<option value="' + u.id + '">' + esc(u.label + ' · ' + u.nickname) + '</option>'); });

  function renderTable() {
    var term = ui.$('#t-search').value.trim().toLowerCase();
    var st = ui.$('#t-status').value, room = roomSel.value;
    var all = store.all();
    var rows = all.filter(function (b) {
      if (st === 'requested') { if (!(b.cancelRequest && b.cancelRequest.status === 'pending' && b.status === 'confirmed')) return false; }
      else if (st !== 'all' && b.status !== st) return false;
      if (room !== 'all' && b.unitId !== room) return false;
      if (!term) return true;
      return [b.ref, b.guest.name, b.guest.email, b.guest.phone].join(' ').toLowerCase().indexOf(term) !== -1;
    }).sort(function (a, b) { return (a.checkIn < b.checkIn ? -1 : a.checkIn > b.checkIn ? 1 : 0) * (sortAsc ? 1 : -1); });

    ui.$('#t-count').textContent = 'Showing ' + rows.length + ' of ' + all.length + ' bookings';
    var body = ui.$('#t-body');
    if (!rows.length) {
      body.innerHTML = !store.all().length
        ? '<tr><td colspan="8"><div class="empty">' + ui.icon('calendar-plus') + '<p class="mb-0"><strong>No bookings yet.</strong> Online bookings and walk-ins will show up here as soon as they’re made.</p></div></td></tr>'
        : '<tr><td colspan="8"><div class="empty">' + ui.icon('search-x') + '<p class="mb-0">No bookings match your search.' + (term ? ' Try a different name or reference.' : '') + '</p></div></td></tr>';
      ui.refreshIcons();
      return;
    }
    body.innerHTML = rows.map(function (b) {
      var t = store.roomType(b.typeId), u = store.unit(b.unitId);
      var actions = '<button type="button" class="icon-btn" data-act="view" data-ref="' + esc(b.ref) + '" aria-label="View details for ' + esc(b.ref) + '" title="Details">' + ui.icon('eye') + '</button>' +
        '<button type="button" class="icon-btn" data-act="invoice" data-ref="' + esc(b.ref) + '" aria-label="View invoice ' + esc(b.ref) + '" title="Invoice">' + ui.icon('receipt-text') + '</button>';
      if (can.updateStatus && (b.status === 'confirmed' || b.status === 'checked-in')) actions += '<button type="button" class="icon-btn" data-act="edit" data-ref="' + esc(b.ref) + '" aria-label="Edit or rebook ' + esc(b.ref) + '" title="Edit / Rebook">' + ui.icon('pencil') + '</button>';
      if (can.updateStatus && b.status === 'confirmed') actions += '<button type="button" class="icon-btn ok" data-act="checkin" data-ref="' + esc(b.ref) + '" aria-label="Check in ' + esc(b.guest.name) + '" title="Check in">' + ui.icon('log-in') + '</button>';
      if (can.updateStatus && b.status === 'checked-in' && b.guests < store.roomType(b.typeId).maxGuests) actions += '<button type="button" class="icon-btn" data-act="addon" data-ref="' + esc(b.ref) + '" aria-label="Add extra guests for ' + esc(b.guest.name) + '" title="Add extra guest / mattress">' + ui.icon('user-plus') + '</button>';
      if (b.status !== 'cancelled' && b.status !== 'checked-out' && store.balanceOf(b) > 0) actions += '<button type="button" class="icon-btn ok" data-act="collect" data-ref="' + esc(b.ref) + '" aria-label="Collect balance from ' + esc(b.guest.name) + '" title="Collect balance / Mark paid in full">' + ui.icon('banknote') + '</button>';
      if (canChargeFee(b)) actions += '<button type="button" class="icon-btn danger" data-act="charge" data-ref="' + esc(b.ref) + '" aria-label="Charge cancellation fee to ' + esc(b.guest.name) + '’s card" title="Charge cancellation fee">' + ui.icon('credit-card') + '</button>';
      if (can.updateStatus && b.status === 'checked-in') actions += '<button type="button" class="icon-btn ok" data-act="checkout" data-ref="' + esc(b.ref) + '" aria-label="Check out ' + esc(b.guest.name) + '" title="Check out">' + ui.icon('log-out') + '</button>';
      if ((can.cancel || (can.approveCancel && b.cancelRequest && b.cancelRequest.status === 'pending')) && b.status === 'confirmed') actions += '<button type="button" class="icon-btn danger" data-act="cancel" data-ref="' + esc(b.ref) + '" aria-label="Cancel ' + esc(b.ref) + '" title="' + (b.cancelRequest && b.cancelRequest.status === 'pending' ? 'Review cancellation request' : 'Cancel & refund') + '">' + ui.icon('x') + '</button>';
      return '<tr>' +
        '<td class="ref">' + esc(b.ref) + '</td>' +
        '<td><strong style="color:var(--ink)">' + esc(b.guest.name) + '</strong><div class="small muted">' + esc(b.guest.phone) + '</div></td>' +
        '<td>' + esc(u.label) + '<div class="small muted">' + esc(t.name) + '</div></td>' +
        '<td>' + d.formatRange(b.checkIn, b.checkOut) + '<div class="small muted">' + b.totals.nights + (b.totals.nights === 1 ? ' night' : ' nights') + ' · ' + b.guests + ' pax</div></td>' +
        '<td>' + CA.money(b.totals.total) + '<div class="mt-8">' + ui.payBadge(b) + '</div>' + (store.balanceOf(b) > 0 && b.status !== 'cancelled' ? '<div class="small muted">Due ' + CA.money(store.balanceOf(b)) + '</div>' : '') + '</td>' +
        '<td><span class="badge badge-muted">' + (b.source === 'walk-in' ? 'Walk-in' : 'Online') + '</span></td>' +
        '<td>' + ui.statusBadge(b.status) + (b.cancelRequest && b.cancelRequest.status === 'pending' && b.status === 'confirmed' ? '<div class="mt-8"><span class="badge badge-warn">Cancel requested</span></div>' : '') + '</td>' +
        '<td><div class="row-actions">' + actions + '</div></td></tr>';
    }).join('');
    ui.refreshIcons();
  }
  ui.$('#t-body').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn) return;
    var ref = btn.getAttribute('data-ref'), act = btn.getAttribute('data-act');
    if (act === 'view') openDetails(ref);
    if (act === 'edit') openEdit(ref);
    if (act === 'collect') collect(ref);
    if (act === 'addon') addExtra(ref);
    if (act === 'charge') chargeFee(ref);
    if (act === 'invoice') openInvoice(ref);
    if (act === 'checkin') changeStatus(ref, 'checked-in');
    if (act === 'checkout') changeStatus(ref, 'checked-out');
    if (act === 'cancel') cancelBooking(ref);
  });
  ['#t-search', '#t-status', '#t-room'].forEach(function (s) { ui.$(s).addEventListener('input', renderTable); });
  ui.$('#sort-checkin').addEventListener('click', function () { sortAsc = !sortAsc; renderTable(); });

  /* ---------- Revenue overview (admin only) ---------- */
  var revData = [];
  function monthName(ym, long) { return new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleString('en-US', long ? { month: 'long', year: 'numeric' } : { month: 'short' }); }
  function shortMoney(v) { return v >= 1e6 ? '₱' + (v / 1e6).toFixed(1).replace('.0', '') + 'M' : v >= 1000 ? '₱' + Math.round(v / 1000) + 'k' : '₱' + Math.round(v); }
  function niceMax(v) {
    if (v <= 0) return 100000;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function renderRevenue() {
    var sec = ui.$('#revenue');
    if (!sec) return;
    sec.classList.toggle('hidden', !can.viewRevenue);
    if (!can.viewRevenue) return;
    revData = store.revenueByMonth(12);
    var total = revData.reduce(function (s, r) { return s + r.total; }, 0);
    var withRev = revData.filter(function (r) { return r.total > 0; });
    var best = revData.reduce(function (a, r) { return r.total > a.total ? r : a; }, revData[0]);
    var cur = revData[revData.length - 1], prev = revData[revData.length - 2];
    var anySample = revData.some(function (r) { return r.sample > 0; });
    var kpis = [
      ['Last 12 months', CA.money(total).replace(/\.\d\d$/, ''), revData.reduce(function (s, r) { return s + r.count; }, 0) + ' recorded stays' + (anySample ? ' + sample history' : '')],
      ['Monthly average', CA.money(withRev.length ? total / withRev.length : 0).replace(/\.\d\d$/, ''), 'over ' + withRev.length + ' month' + (withRev.length === 1 ? '' : 's') + ' with revenue'],
      ['Best month', best.total ? CA.money(best.total).replace(/\.\d\d$/, '') : '—', best.total ? monthName(best.month, true) : 'No revenue yet'],
      ['This month so far', CA.money(cur.total).replace(/\.\d\d$/, ''), cur.count + ' stay' + (cur.count === 1 ? '' : 's') + ' checking in during ' + monthName(cur.month)]
    ];
    ui.$('#rev-kpis').innerHTML = kpis.map(function (k) { return '<div><span class="k">' + k[0] + '</span><strong>' + k[1] + '</strong><span class="s">' + esc(k[2]) + '</span></div>'; }).join('');
    ui.$('#rev-legend').innerHTML = anySample
      ? '<span><i class="sw"></i>From bookings</span><span><i class="sw sample"></i>Sample history (illustrative, removed by Clear all bookings)</span>'
      : '';
    ui.$('#rev-tbody').innerHTML = revData.slice().reverse().map(function (r) {
      return '<tr><td>' + monthName(r.month, true) + '</td><td class="num">' + r.count + '</td><td class="num">' + CA.money(r.total) + '</td><td class="small muted">' + (r.sample && r.bookings ? 'Bookings + sample' : r.sample ? 'Sample history' : r.bookings ? 'Bookings' : '—') + '</td></tr>';
    }).join('');
    drawRevenue();
  }
  function drawRevenue() {
    var box = ui.$('#rev-chart');
    if (!box || !revData.length || ui.$('#revenue').classList.contains('hidden')) return;
    var W = Math.max(280, box.clientWidth), H = W < 520 ? 210 : 250, padL = 48, padR = 8, padT = 12, padB = 28;
    var max = niceMax(Math.max.apply(null, revData.map(function (r) { return r.total; })));
    var band = (W - padL - padR) / revData.length, bw = Math.min(24, band * 0.62);
    var y = function (v) { return padT + (H - padT - padB) * (1 - v / max); };
    var svg = '<svg width="' + W + '" height="' + H + '" role="img" aria-label="Column chart of monthly revenue for the past 12 months. Best month ' + esc(monthName(revData.reduce(function (a, r) { return r.total > a.total ? r : a; }).month, true)) + '.">' +
      '<defs><pattern id="rev-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--accent-soft)"/><rect width="2.5" height="6" fill="var(--accent)"/></pattern></defs>';
    var lead = max / Math.pow(10, Math.floor(Math.log10(max))), steps = lead === 2 ? 4 : 5;
    for (var t = 0; t <= steps; t++) {
      var v = max * t / steps, yy = Math.round(y(v)) + 0.5;
      svg += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--line)" stroke-width="1"' + (t ? ' stroke-dasharray="2 4"' : '') + '/>' +
        '<text x="' + (padL - 8) + '" y="' + (yy + 4) + '" text-anchor="end" class="rev-ax">' + (t ? shortMoney(v) : '₱0') + '</text>';
    }
    revData.forEach(function (r, i) {
      var cx = padL + band * (i + 0.5), x = cx - bw / 2, base = y(0);
      var hs = r.sample ? base - y(r.sample) : 0, hb = r.bookings ? base - y(r.bookings) : 0;
      // sample (bottom) then bookings on top, 2px gap between, 4px rounded top on the outer end only
      var segs = [];
      if (hs > 0) segs.push({ h: hs, fill: 'url(#rev-hatch)' });
      if (hb > 0) segs.push({ h: hb, fill: 'var(--accent)' });
      var top = base;
      segs.forEach(function (sg, k) {
        var h = Math.max(1, sg.h - (k > 0 ? 2 : 0)), y0 = top - sg.h + (k > 0 ? 0 : 0);
        var yTop = top - h - (k > 0 ? 2 : 0), last = k === segs.length - 1, rr = last ? Math.min(4, h) : 0;
        svg += last
          ? '<path d="M' + x + ',' + (yTop + h) + 'V' + (yTop + rr) + 'Q' + x + ',' + yTop + ' ' + (x + rr) + ',' + yTop + 'H' + (x + bw - rr) + 'Q' + (x + bw) + ',' + yTop + ' ' + (x + bw) + ',' + (yTop + rr) + 'V' + (yTop + h) + 'Z" fill="' + sg.fill + '"/>'
          : '<rect x="' + x + '" y="' + yTop + '" width="' + bw + '" height="' + h + '" fill="' + sg.fill + '"/>';
        top = yTop;
      });
      var lbl = monthName(r.month) + (r.month.slice(5) === '01' || i === 0 ? ' ’' + r.month.slice(2, 4) : '');
      svg += '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" class="rev-ax' + (i === revData.length - 1 ? ' cur' : '') + '">' + (W < 520 && i % 2 && i !== revData.length - 1 ? '' : lbl) + '</text>';
      svg += '<rect class="rev-hit" data-i="' + i + '" x="' + (padL + band * i) + '" y="' + padT + '" width="' + band + '" height="' + (H - padT - padB) + '" fill="transparent" tabindex="0" aria-label="' + esc(monthName(r.month, true) + ': ' + CA.money(r.total)) + '"/>';
    });
    // direct label on the best month only
    var bi = revData.reduce(function (a, r, i) { return r.total > revData[a].total ? i : a; }, 0);
    if (revData[bi].total > 0) svg += '<text x="' + (padL + band * (bi + 0.5)) + '" y="' + (y(revData[bi].total) - 6) + '" text-anchor="middle" class="rev-val">' + shortMoney(revData[bi].total) + '</text>';
    box.innerHTML = svg + '</svg>';
  }
  (function wireRevenue() {
    var box = ui.$('#rev-chart'), tip = ui.$('#rev-tip');
    if (!box) return;
    function show(el) {
      var i = Number(el.getAttribute('data-i')), r = revData[i];
      ui.$$('.rev-hit', box).forEach(function (h) { h.classList.toggle('on', h === el); });
      tip.innerHTML = '<strong>' + monthName(r.month, true) + (i === revData.length - 1 ? ' (so far)' : '') + '</strong>' +
        '<div class="row"><span>Total</span><b>' + CA.money(r.total) + '</b></div>' +
        (r.bookings ? '<div class="row"><span><i class="sw"></i>From ' + r.count + ' stay' + (r.count === 1 ? '' : 's') + '</span><b>' + CA.money(r.bookings) + '</b></div>' : '') +
        (r.sample ? '<div class="row"><span><i class="sw sample"></i>Sample history</span><b>' + CA.money(r.sample) + '</b></div>' : '') +
        (!r.total ? '<div class="small muted">No revenue</div>' : '');
      tip.classList.remove('hidden');
      var bb = el.getBoundingClientRect(), wb = box.parentNode.getBoundingClientRect();
      var left = bb.left - wb.left + bb.width / 2 - tip.offsetWidth / 2;
      tip.style.left = Math.max(0, Math.min(wb.width - tip.offsetWidth, left)) + 'px';
      tip.style.top = Math.max(0, box.offsetTop - tip.offsetHeight + 8) + 'px';
    }
    function hide() { tip.classList.add('hidden'); ui.$$('.rev-hit', box).forEach(function (h) { h.classList.remove('on'); }); }
    box.addEventListener('mouseover', function (e) { var h = e.target.closest('.rev-hit'); if (h) show(h); });
    box.addEventListener('focusin', function (e) { var h = e.target.closest('.rev-hit'); if (h) show(h); });
    box.addEventListener('mouseleave', hide);
    box.addEventListener('focusout', hide);
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(drawRevenue, 120); });
  })();

  function refreshAll() { renderStats(); renderRevenue(); renderAgenda(); renderTimeline(); renderTable(); renderTeam(); renderMedia(); renderRates(); }

  /* ---------- Actions ---------- */
  function changeStatus(ref, status) {
    var b = store.byRef(ref);
    if (!b) return;
    if (status === 'checked-in' && b.checkIn > d.today()) {
      ui.toast('Too early: ' + b.guest.name + ' arrives on ' + d.format(b.checkIn) + '.', 'error');
      return;
    }
    if (status === 'checked-out' && store.balanceOf(b) > 0) {
      ui.toast('Collect the balance of ' + CA.money(store.balanceOf(b)) + ' before checking out ' + b.guest.name + '.', 'error');
      collect(ref);
      return;
    }
    var label = status === 'checked-in' ? 'Check in' : 'Check out';
    ui.confirm({
      title: label + ' ' + esc(b.guest.name) + '?',
      message: esc(store.unit(b.unitId).label) + ' · ' + d.formatRange(b.checkIn, b.checkOut) + '. Status will change to <strong>' + status.replace('-', ' ') + '</strong>.' +
        (status === 'checked-in' && store.balanceOf(b) > 0 ? '<br><br>Balance due at check-in: <strong>' + CA.money(store.balanceOf(b)) + '</strong>. You’ll be asked to collect it next.' : ''),
      confirmLabel: label,
      cancelLabel: 'Not yet',
      onYes: function () {
        var r = store.setStatus(ref, status, by);
        if (!r.ok) { ui.toast(r.error, 'error'); return; }
        ui.toast(b.guest.name + (status === 'checked-in' ? ' is checked in.' : ' is checked out.'));
        refreshAll();
        if (status === 'checked-in' && store.balanceOf(r.booking) > 0) collect(ref);
      }
    });
  }

  /** Cancel (admin) or decide on a guest's cancellation request. Shows the fee and refund first. */
  function cancelBooking(ref) {
    var b = store.byRef(ref);
    if (!b) return;
    var cr = b.cancelRequest && b.cancelRequest.status === 'pending' ? b.cancelRequest : null;
    var p = cr ? { rate: cr.rate, fee: cr.fee, refund: cr.refund, daysBefore: cr.daysBefore, label: cr.label || ('Cancellation fee (' + Math.round(cr.rate * 100) + '%)'), charge: cr.charge } : store.penaltyFor(b);
    var plan = store.planOf(b), paid = store.paidOf(b);
    var charge = !!p.charge && plan === 'guarantee';
    var m = ui.modal({
      title: (cr ? 'Approve cancellation ' : 'Cancel booking ') + esc(b.ref),
      body:
        '<p class="mb-8"><strong>' + esc(b.guest.name) + '</strong> \u00B7 ' + esc(store.unit(b.unitId).label) + ' \u00B7 ' + d.formatRange(b.checkIn, b.checkOut) + '</p>' +
        (cr ? '<p class="small muted">Requested ' + d.format(cr.at.slice(0, 10)) + ', ' + cr.daysBefore + ' day(s) before check-in. Reason: ' + esc(cr.reason || '\u2014') + '</p>' : '') +
        '<div class="card card-pad" style="background:var(--sand); border:0"><ul class="line-items">' +
          '<li><span>Payment</span><span>' + ui.payBadge(b) + '</span></li>' +
          '<li><span>Paid so far</span><span>' + CA.money(paid) + '</span></li>' +
          '<li><span>' + esc(p.label) + '</span><span id="cx-fee">' + (charge ? '' : '\u2212') + CA.money(p.fee) + '</span></li>' +
          (charge
            ? '<li class="total"><span>Charge to ' + esc(store.guaranteeText(b)) + '</span><span id="cx-refund">' + CA.money(p.fee) + '</span></li>'
            : '<li class="total"><span>Refund</span><span id="cx-refund">' + CA.money(p.refund) + '</span></li>') +
        '</ul></div>' +
        (plan === 'guarantee' || plan === 'deposit' ? '<p class="small muted mt-8 mb-0">Free cancellation deadline: ' + esc(store.formatDateTime(store.cancelDeadline(b))) + (store.isLate(b) ? ' (passed)' : '') + '</p>' : '') +
        (user.role === 'admin' ? '<label class="flex gap-8 small mt-16" style="cursor:pointer; align-items:flex-start"><input type="checkbox" id="cx-waive" style="margin-top:3px; accent-color:var(--accent)"><span>Waive the fee and refund in full (e.g. typhoon or a problem on our side)</span></label>' : '<p class="small muted mt-16 mb-0">Only an admin can waive the fee.</p>') +
        '<p class="small muted mt-16 mb-0">The room is released for these dates. This can’t be undone.</p>',
      actions: [
        { label: cr ? 'Decline request' : 'Keep booking', cls: 'btn-ghost', onClick: function (close) {
          close();
          if (!cr) return;
          var r = store.resolveCancel(ref, false, by);
          if (!r.ok) { ui.toast(r.error, 'error'); return; }
          ui.toast('Request declined. ' + b.guest.name + '’s booking stays active.', 'info');
          refreshAll();
        } },
        { label: ui.icon('check') + (charge ? (cr ? 'Approve & charge fee' : 'Cancel & charge fee') : cr ? 'Approve & refund' : 'Cancel & refund'), cls: 'btn-danger', onClick: function (close) {
          var waive = !!(ui.$('#cx-waive', m.el) && ui.$('#cx-waive', m.el).checked);
          close();
          var r;
          if (charge && !waive) {
            r = store.chargeCancellationFee(ref, by);
            if (!r.ok) { ui.toast(r.error, 'error'); return; }
            ui.toast('Cancelled ' + ref + '. ' + CA.money(r.amount) + ' charged to card •••• ' + r.booking.payment.last4 + ' (simulated). Invoice updated.');
          } else {
            r = store.resolveCancel(ref, true, by, { waive: waive });
            if (!r.ok) { ui.toast(r.error, 'error'); return; }
            ui.toast('Cancelled ' + ref + '. ' + (r.booking.refund.amount ? 'Refund ' + CA.money(r.booking.refund.amount) + '. ' : 'Nothing to refund. ') + store.unit(b.unitId).label + ' is free again.');
          }
          refreshAll();
        } }
      ]
    });
    if (ui.$('#cx-waive', m.el)) ui.$('#cx-waive', m.el).addEventListener('change', function () {
      var w = this.checked;
      ui.$('#cx-fee', m.el).textContent = (charge ? '' : '\u2212') + CA.money(w ? 0 : p.fee);
      ui.$('#cx-refund', m.el).textContent = CA.money(charge ? (w ? 0 : p.fee) : w ? paid : p.refund);
    });
  }

  /* ---------- Today's agenda + cancellation requests ---------- */
  function renderAgenda() {
    var today = d.today(), list = store.all().filter(function (b) { return b.status !== 'cancelled'; });
    var groups = [
      ['Arriving today', 'log-in', list.filter(function (b) { return b.checkIn === today; })],
      ['Staying tonight', 'moon-star', list.filter(function (b) { return b.checkIn < today && b.checkOut > today; })],
      ['Leaving today', 'log-out', list.filter(function (b) { return b.checkOut === today; })]
    ];
    ui.$('#agenda').innerHTML = groups.map(function (g) {
      return '<div class="agenda-col"><h3>' + ui.icon(g[1]) + g[0] + ' <span class="count">' + g[2].length + '</span></h3>' +
        (g[2].length ? g[2].map(function (b) {
          var u = store.unit(b.unitId), act = '';
          if (can.updateStatus && b.status === 'confirmed' && b.checkIn <= today) act = '<button type="button" class="btn btn-ok btn-sm" data-act="checkin" data-ref="' + esc(b.ref) + '">Check in</button>';
          if (can.updateStatus && b.status === 'checked-in' && b.checkOut <= today) act = '<button type="button" class="btn btn-ghost btn-sm" data-act="checkout" data-ref="' + esc(b.ref) + '">Check out</button>';
          return '<div class="agenda-item"><button type="button" class="agenda-guest" data-act="view" data-ref="' + esc(b.ref) + '"><span class="dot-st ' + b.status + '"></span><span><strong>' + esc(b.guest.name) + '</strong><small>' + esc(u.label) + ' \u00B7 ' + esc(u.nickname) + ' \u00B7 ' + b.guests + ' pax</small></span></button>' + act + '</div>';
        }).join('') : '<p class="small muted mb-0">No one.</p>') + '</div>';
    }).join('');

    var pending = store.all().filter(function (b) { return b.cancelRequest && b.cancelRequest.status === 'pending' && b.status === 'confirmed'; });
    var box = ui.$('#requests');
    box.classList.toggle('hidden', !pending.length);
    box.innerHTML = '<div class="panel-head"><div><h2>' + ui.icon('hourglass') + ' Cancellation requests <span class="badge badge-warn">' + pending.length + '</span></h2>' +
      '<span class="small muted">' + (can.approveCancel ? 'Review, then approve or decline. Your name is recorded on the booking.' : 'Waiting for the front desk or an admin to approve.') + '</span></div></div>' +
      pending.map(function (b) {
        var cr = b.cancelRequest;
        return '<div class="req-row"><div><strong>' + esc(b.guest.name) + '</strong> <span class="ref small">' + esc(b.ref) + '</span><div class="small muted">' +
          esc(store.unit(b.unitId).label) + ' \u00B7 ' + d.formatRange(b.checkIn, b.checkOut) + ' \u00B7 "' + esc(cr.reason || 'No reason') + '"</div></div>' +
          '<div class="small" style="text-align:right">' + (cr.charge ? 'Charge card <strong>' + CA.money(cr.fee) + '</strong>' : 'Refund <strong>' + CA.money(cr.refund) + '</strong>') +
            '<div class="muted">' + esc(cr.label || ('fee ' + Math.round(cr.rate * 100) + '%')) + '</div><div class="mt-8">' + ui.payBadge(b) + '</div></div>' +
          (can.approveCancel ? '<button type="button" class="btn btn-primary btn-sm" data-act="cancel" data-ref="' + esc(b.ref) + '">Review</button>' : '<span class="badge badge-muted">Admin only</span>') +
        '</div>';
      }).join('');
  }
  ['#agenda', '#requests'].forEach(function (sel) {
    ui.$(sel).addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (!btn) return;
      var ref = btn.getAttribute('data-ref'), act = btn.getAttribute('data-act');
      if (act === 'view') openDetails(ref);
      if (act === 'checkin') changeStatus(ref, 'checked-in');
      if (act === 'checkout') changeStatus(ref, 'checked-out');
      if (act === 'cancel') cancelBooking(ref);
    });
  });

  /* ---------- Team & access (admin only) ---------- */
  function renderTeam() {
    var sec = ui.$('#team');
    sec.classList.toggle('hidden', !can.resetData);
    if (!can.resetData) return;
    ui.$('#team-body').innerHTML = store.users.all().map(function (u) {
      return '<tr><td><span class="avatar-sm">' + esc(u.name.charAt(0)) + '</span><strong style="color:var(--ink)">' + esc(u.name) + '</strong><div class="small muted">' + esc(u.title) + '</div></td>' +
        '<td><code>' + esc(u.username) + '</code></td>' +
        '<td><span class="badge ' + (u.role === 'admin' ? 'badge-info' : 'badge-muted') + '">' + (u.role === 'admin' ? 'Admin' : 'Staff') + '</span></td>' +
        '<td class="small muted">' + (u.builtIn ? 'Built-in demo account' : 'Added ' + d.format(u.createdAt.slice(0, 10)) + ' by ' + esc(u.createdBy || '')) + '</td>' +
        '<td><div class="row-actions">' +
          '<button type="button" class="icon-btn" data-uact="pw" data-user="' + esc(u.username) + '" aria-label="Reset password for ' + esc(u.username) + '" title="Reset password">' + ui.icon('key-round') + '</button>' +
          (store.users.canRemove(u.username, user.username)
            ? '<span class="small muted" title="' + esc(store.users.canRemove(u.username, user.username)) + '">' + (u.username === user.username ? 'You' : 'Last admin') + '</span>'
            : '<button type="button" class="icon-btn danger" data-uact="remove" data-user="' + esc(u.username) + '" aria-label="Delete ' + esc(u.username) + '" title="Delete account">' + ui.icon('user-x') + '</button>') +
        '</div></td></tr>';
    }).join('');
    var staffCount = store.users.all().filter(function (u) { return u.role === 'staff'; }).length;
    var missing = store.users.removedDemoCount();
    ui.$('#team-tools').innerHTML =
      '<span class="small muted">' + store.users.all().length + ' account(s): ' + staffCount + ' staff, ' + (store.users.all().length - staffCount) + ' admin.</span>' +
      '<span class="flex gap-8 wrap">' +
        (missing ? '<button type="button" class="btn btn-ghost btn-sm" data-uact="restore">' + ui.icon('rotate-ccw') + 'Restore demo accounts</button>' : '') +
        (staffCount ? '<button type="button" class="btn btn-ghost btn-sm" data-uact="remove-staff" style="color:var(--danger)">' + ui.icon('users') + 'Delete all staff accounts</button>' : '') +
      '</span>';
    ui.refreshIcons();
  }

  function validateNewPassword(pw, pw2) {
    if (!pw) return 'Enter a password.';
    if (pw.length < 8) return 'Use at least 8 characters.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
    if (pw2 !== undefined && pw !== pw2) return 'Passwords don’t match.';
    return null;
  }

  function openAddUser() {
    var m = ui.modal({
      title: 'Add a team member',
      body:
        '<form id="user-form" novalidate autocomplete="off">' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="nu-name">Full name <span class="req">*</span></label><input class="input" id="nu-name" maxlength="60"></div>' +
            '<div class="field"><label class="label" for="nu-title">Job title</label><input class="input" id="nu-title" maxlength="40" placeholder="Front Desk"></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="nu-user">Username <span class="req">*</span></label><input class="input" id="nu-user" maxlength="24" placeholder="e.g. maria"></div>' +
            '<div class="field"><label class="label" for="nu-role">Role <span class="req">*</span></label><select class="select" id="nu-role"><option value="staff">Staff (front desk)</option><option value="admin">Admin (full access)</option></select></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="nu-pass">Password <span class="req">*</span></label><input class="input" id="nu-pass" type="password" autocomplete="new-password"><div class="field-hint">8+ characters with letters and a number.</div></div>' +
            '<div class="field"><label class="label" for="nu-pass2">Confirm password <span class="req">*</span></label><input class="input" id="nu-pass2" type="password" autocomplete="new-password"></div>' +
          '</div>' +
          '<div class="notice notice-warn small">' + ui.icon('flask-conical') + '<div>Prototype: accounts are saved in this browser only, and the new person signs in on this device.</div></div>' +
        '</form>',
      actions: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('user-plus') + 'Add account', cls: 'btn-primary', type: 'submit', form: 'user-form' }
      ]
    });
    ui.$('#user-form', m.el).addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (id) { return ui.$('#' + id, m.el).value; };
      var errors = {};
      if (v('nu-name').trim().length < 2) errors['nu-name'] = 'Enter the person’s name.';
      var un = v('nu-user').trim().toLowerCase();
      if (!un) errors['nu-user'] = 'Choose a username.';
      else if (!/^[a-z][a-z0-9._-]{2,23}$/.test(un)) errors['nu-user'] = '3–24 characters: letters, numbers, dot, dash or underscore, starting with a letter.';
      else if (store.users.find(un)) errors['nu-user'] = 'That username is already taken.';
      errors['nu-pass'] = validateNewPassword(v('nu-pass'));
      if (!errors['nu-pass'] && v('nu-pass') !== v('nu-pass2')) errors['nu-pass2'] = 'Passwords don’t match.';
      if (!ui.showErrors(errors, ['nu-name', 'nu-user', 'nu-pass', 'nu-pass2'])) return;
      var r = store.users.add({ name: v('nu-name'), title: v('nu-title'), username: un, password: v('nu-pass'), role: v('nu-role') }, user.name);
      if (!r.ok) { ui.setError(r.field, r.error); return; }
      m.close();
      ui.toast('Account created. ' + r.user.name + ' can sign in as “' + r.user.username + '”.');
      renderTeam();
    });
  }

  ui.$('#team').addEventListener('click', function (e) {
    if (e.target.closest('#add-user-btn')) { openAddUser(); return; }
    var btn = e.target.closest('[data-uact]');
    if (!btn) return;
    var act = btn.getAttribute('data-uact');
    if (act === 'remove-staff') {
      var staff = store.users.all().filter(function (x) { return x.role === 'staff'; });
      ui.confirm({
        title: 'Delete all ' + staff.length + ' staff account' + (staff.length === 1 ? '' : 's') + '?',
        message: staff.map(function (x) { return '<code>' + esc(x.username) + '</code>'; }).join(', ') + ' will no longer be able to sign in. Admin accounts are kept. Past actions stay in booking history.',
        confirmLabel: 'Delete staff accounts', danger: true,
        onYes: function () { var r = store.users.removeAllStaff(user.username); ui.toast(r.count + ' staff account' + (r.count === 1 ? '' : 's') + ' deleted.'); renderTeam(); }
      });
      return;
    }
    if (act === 'restore') {
      store.users.restoreDemo();
      ui.toast('Demo accounts restored (admin / admin123, staff / staff123).');
      renderTeam();
      return;
    }
    var uname = btn.getAttribute('data-user'), u = store.users.find(uname);
    if (!u) { renderTeam(); return; }
    if (act === 'remove') {
      ui.confirm({
        title: 'Delete ' + esc(u.name) + '’s account?',
        message: '<code>' + esc(uname) + '</code> (' + (u.role === 'admin' ? 'Admin' : 'Staff') + ') will no longer be able to sign in.' + (u.builtIn ? ' This is a demo account; you can restore it later.' : '') + ' Their past actions stay in booking history.',
        confirmLabel: 'Delete account', danger: true,
        onYes: function () {
          var r = store.users.remove(uname, user.username);
          if (!r.ok) { ui.toast(r.error, 'error'); return; }
          ui.toast(u.name + '’s account was deleted.'); renderTeam();
        }
      });
    } else {
      var m = ui.modal({
        title: 'Reset password for ' + esc(u.name),
        body: '<form id="pw-form" novalidate><div class="field"><label class="label" for="pw-new">New password <span class="req">*</span></label><input class="input" id="pw-new" type="password" autocomplete="new-password"><div class="field-hint">8+ characters with letters and a number.</div></div></form>',
        actions: [
          { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
          { label: 'Save password', cls: 'btn-primary', type: 'submit', form: 'pw-form' }
        ]
      });
      ui.$('#pw-form', m.el).addEventListener('submit', function (ev) {
        ev.preventDefault();
        var pw = ui.$('#pw-new', m.el).value, err = validateNewPassword(pw);
        if (!ui.showErrors({ 'pw-new': err }, ['pw-new'])) return;
        store.users.resetPassword(uname, pw);
        m.close();
        ui.toast('Password updated for ' + u.name + '.');
      });
    }
  });

  function openInvoice(ref) {
    var b = store.byRef(ref);
    if (!b) return;
    var m = ui.modal({
      title: 'Invoice ' + esc(b.ref),
      size: 'lg',
      body: '<div style="margin: -8px -8px 0">' + c.invoiceHTML(b) + '</div>',
      actions: [
        { label: 'Close', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('printer') + 'Open printable copy', cls: 'btn-primary', onClick: function () { location.href = '../invoice.html?ref=' + encodeURIComponent(b.ref); } }
      ]
    });
    ui.$$('.invoice', m.el).forEach(function (el) { el.style.padding = '24px'; el.style.border = '0'; });
  }

  function openDetails(ref) {
    var b = store.byRef(ref);
    if (!b) return;
    var t = store.roomType(b.typeId), u = store.unit(b.unitId);
    var actions = [{ label: 'Close', cls: 'btn-ghost', onClick: function (close) { close(); } },
      { label: ui.icon('receipt-text') + 'Invoice', cls: 'btn-ghost', onClick: function (close) { close(); openInvoice(ref); } }];
    if (can.updateStatus && (b.status === 'confirmed' || b.status === 'checked-in')) actions.push({ label: ui.icon('pencil') + 'Edit / Rebook', cls: 'btn-ghost', onClick: function (close) { close(); openEdit(ref); } });
    if (can.updateStatus && b.status === 'checked-in' && b.guests < t.maxGuests) actions.push({ label: ui.icon('user-plus') + 'Add extra guest', cls: 'btn-ghost', onClick: function (close) { close(); addExtra(ref); } });
    if (store.balanceOf(b) > 0 && b.status !== 'cancelled' && b.status !== 'checked-out') actions.push({ label: ui.icon('banknote') + 'Collect balance / Mark paid in full', cls: 'btn-ghost', onClick: function (close) { close(); collect(ref); } });
    if (canChargeFee(b)) actions.push({ label: ui.icon('credit-card') + 'Charge cancellation fee', cls: 'btn-danger', onClick: function (close) { close(); chargeFee(ref); } });
    if (can.cancel && b.status === 'confirmed') actions.push({ label: ui.icon('x') + 'Cancel booking', cls: 'btn-danger', onClick: function (close) { close(); cancelBooking(ref); } });
    else if (can.approveCancel && b.status === 'confirmed' && b.cancelRequest && b.cancelRequest.status === 'pending') actions.push({ label: ui.icon('x') + 'Review cancellation request', cls: 'btn-danger', onClick: function (close) { close(); cancelBooking(ref); } });
    if (can.updateStatus && b.status === 'confirmed') actions.push({ label: ui.icon('log-in') + 'Check in', cls: 'btn-primary', onClick: function (close) { close(); changeStatus(ref, 'checked-in'); } });
    if (can.updateStatus && b.status === 'checked-in') actions.push({ label: ui.icon('log-out') + 'Check out', cls: 'btn-primary', onClick: function (close) { close(); changeStatus(ref, 'checked-out'); } });

    ui.modal({
      title: esc(b.guest.name),
      body:
        '<div class="flex between items-center wrap gap-8 mb-16"><span class="ref-big">' + esc(b.ref) + '</span>' + ui.statusBadge(b.status) + '</div>' +
        '<dl class="details">' +
          '<dt>Room</dt><dd>' + esc(u.label) + ' (' + esc(u.nickname) + ') · ' + esc(t.name) + '</dd>' +
          '<dt>Stay</dt><dd>' + d.formatRange(b.checkIn, b.checkOut) + ' · ' + b.totals.nights + ' night(s)</dd>' +
          '<dt>Guests</dt><dd>' + b.guests + '</dd>' +
          '<dt>Email</dt><dd>' + esc(b.guest.email || '—') + '</dd>' +
          '<dt>Phone</dt><dd>' + esc(b.guest.phone) + '</dd>' +
          '<dt>Requests</dt><dd>' + esc(b.guest.requests || '—') + '</dd>' +
          '<dt>Total</dt><dd>' + CA.money(b.totals.total) + ' ' + ui.payBadge(b) + '</dd>' +
          '<dt>Paid / due</dt><dd>' + CA.money(store.paidOf(b)) + ' paid' + (b.status !== 'cancelled' ? ' · ' + CA.money(store.balanceOf(b)) + ' due at check-in' : '') + '</dd>' +
          '<dt>Method</dt><dd>' + esc(store.guaranteeText(b)) + (b.payment && b.payment.token ? ' <span class="small muted">(' + esc(b.payment.token) + ')</span>' : '') + '</dd>' +
          (store.planOf(b) === 'guarantee' || store.planOf(b) === 'deposit' ? '<dt>Free cancel until</dt><dd>' + esc(store.formatDateTime(store.cancelDeadline(b))) + '</dd>' : '') +
          '<dt>Source</dt><dd>' + (b.source === 'walk-in' ? 'Walk-in' : 'Online') + '</dd>' +
          (b.cancelRequest && b.cancelRequest.status === 'pending' ? '<dt>Cancellation</dt><dd>Requested ' + d.format(b.cancelRequest.at.slice(0, 10)) + ' \u00B7 refund ' + CA.money(b.cancelRequest.refund) + ' after approval</dd>' : '') +
          (b.refund ? '<dt>Refund</dt><dd>' + CA.money(b.refund.amount) + (b.refund.fee ? ' (fee ' + CA.money(b.refund.fee) + ')' : ' (full)') + '</dd>' : '') +
        '</dl>' +
        '<h4 class="mt-24" style="font-family:var(--font-sans); font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted)">History</h4>' +
        '<ul class="small" style="padding-left:18px; margin:0">' + (b.history || []).map(function (h) {
          return '<li>' + esc(h.action) + ' · ' + esc(h.by) + ' · <span class="muted">' + new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</span></li>';
        }).join('') + '</ul>',
      actions: actions
    });
  }

  /* ---------- Edit / Rebook (staff + admin) ---------- */
  /** Admin can charge the vaulted card for a late cancellation or no-show (card guarantee only). */
  function canChargeFee(b) {
    if (!can.chargeFee || store.planOf(b) !== 'guarantee' || !b.payment || !b.payment.token) return false;
    if (b.status === 'cancelled') return !!(b.refund && b.refund.feeDue);
    return b.status === 'confirmed' && store.isLate(b);
  }
  function chargeFee(ref) {
    var b = store.byRef(ref);
    if (!b || !canChargeFee(b)) { ui.toast('No cancellation fee can be charged on this booking.', 'error'); return; }
    var fee = b.status === 'cancelled' ? b.refund.fee : store.guaranteeFee(b);
    var noShow = store.isNoShow(b);
    var m = ui.modal({
      title: 'Charge cancellation fee',
      body:
        '<p class="mb-8"><strong>' + esc(b.guest.name) + '</strong> \u00B7 ' + esc(b.ref) + ' \u00B7 ' + d.formatRange(b.checkIn, b.checkOut) + '</p>' +
        '<div class="card card-pad" style="background:var(--sand); border:0"><ul class="line-items">' +
          '<li><span>Reason</span><span>' + (b.status === 'cancelled' ? 'Late cancellation' : noShow ? 'No-show (guest did not arrive)' : 'Late cancellation (within ' + cfg.policy.payOnSite.lateCancelHours + ' hours)') + '</span></li>' +
          '<li><span>Free cancellation ended</span><span>' + esc(store.formatDateTime(store.cancelDeadline(b))) + '</span></li>' +
          '<li><span>Card on file</span><span>' + esc(store.guaranteeText(b)) + '</span></li>' +
          '<li><span>Vault token</span><span class="small" style="font-family:monospace">' + esc(b.payment.token) + '</span></li>' +
          '<li class="total"><span>Penalty (1 night or 50%, whichever is lower)</span><span>' + CA.money(fee) + '</span></li>' +
        '</ul></div>' +
        '<p class="small muted mt-16 mb-0">' + (b.status === 'cancelled' ? '' : 'The booking will be cancelled and the room released. ') + 'Simulated: the token is charged through a pretend payment processor. This can’t be undone.</p>',
      actions: [
        { label: 'Not now', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('credit-card') + 'Charge ' + CA.money(fee), cls: 'btn-danger', onClick: function (close) {
          close();
          var r = store.chargeCancellationFee(ref, by);
          if (!r.ok) { ui.toast(r.error, 'error'); return; }
          ui.toast(r.reason + ' fee of ' + CA.money(r.amount) + ' charged to card •••• ' + r.booking.payment.last4 + '. Invoice updated.');
          refreshAll();
        } }
      ]
    });
  }

  /** Add extra guests (and the extra mattress) to an in-house stay; billed to the balance before check-out. */
  function addExtra(ref) {
    var b = store.byRef(ref);
    if (!b) return;
    var t = store.roomType(b.typeId), room = t.maxGuests - b.guests;
    var today = d.today(), start = today < b.checkIn ? b.checkIn : today >= b.checkOut ? d.addDays(b.checkOut, -1) : today;
    var opts = '';
    for (var i = 1; i <= Math.max(1, room); i++) opts += '<option value="' + i + '">' + i + ' extra guest' + (i > 1 ? 's' : '') + '</option>';
    var m = ui.modal({
      title: 'Add extra guest · ' + esc(b.guest.name),
      body: '<p class="small muted">' + esc(store.unit(b.unitId).label) + ' · ' + esc(t.name) + ' · now ' + b.guests + ' of max ' + t.maxGuests + ' guests (' + t.capacity + ' + 1 extra mattress). ' +
          CA.money(cfg.fees.extraGuestRate).replace('.00', '') + ' per extra head per night, plus service charge and VAT, billed from the start night to check-out.</p>' +
        '<div class="grid grid-2" style="gap:12px">' +
          '<div class="field"><label class="label" for="ax-heads">Extra guests</label><select class="select" id="ax-heads"' + (room <= 0 ? ' disabled' : '') + '>' + opts + '</select></div>' +
          '<div class="field"><label class="label" for="ax-from">Starting night</label><input class="input" type="date" id="ax-from" value="' + start + '" min="' + b.checkIn + '" max="' + d.addDays(b.checkOut, -1) + '"></div>' +
        '</div>' +
        '<div id="ax-preview" aria-live="polite"></div>',
      actions: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('user-plus') + 'Add to bill', cls: 'btn-primary', onClick: function (close) {
          var r = store.addExtraGuests(ref, ui.$('#ax-heads', m.el).value, ui.$('#ax-from', m.el).value, by);
          if (!r.ok) { ui.toast(r.error, 'error'); return; }
          close();
          ui.toast('Added ' + CA.money(r.diff) + ' to ' + b.guest.name + '’s bill. Balance due before check-out: ' + CA.money(store.balanceOf(r.booking)) + '.');
          refreshAll();
        } }
      ]
    });
    function preview() {
      var p = store.previewAddon(store.byRef(ref), ui.$('#ax-heads', m.el).value, ui.$('#ax-from', m.el).value);
      var box = ui.$('#ax-preview', m.el);
      if (!p.ok) { box.innerHTML = '<p class="small" style="color:var(--danger)">' + esc(p.error) + '</p>'; return; }
      var add = p.line.cost, svc = p.diff - add;
      box.innerHTML = '<ul class="sum-lines mb-0" style="list-style:none;padding:0">' +
        '<li class="flex" style="justify-content:space-between;gap:12px"><span>' + esc(c.addonLabel(p.line)) + '<div class="small muted">' + d.format(p.line.from) + ' to ' + d.format(p.line.to) + (p.addon.mattress ? ' · 1 extra mattress (good for up to 2)' : ' · uses the extra mattress already in the room') + '</div></span><strong>' + CA.money(add) + '</strong></li>' +
        '<li class="flex small muted" style="justify-content:space-between"><span>Service charge + VAT</span><span>' + CA.money(svc) + '</span></li>' +
        '<li class="flex" style="justify-content:space-between;border-top:1px solid var(--line);margin-top:6px;padding-top:6px"><span>Added to bill</span><strong>' + CA.money(p.diff) + '</strong></li>' +
        '<li class="flex" style="justify-content:space-between;color:var(--warn);font-weight:700"><span>Balance due before check-out</span><span>' + CA.money(p.balance) + '</span></li></ul>';
    }
    ui.$('#ax-heads', m.el).addEventListener('change', preview);
    ui.$('#ax-from', m.el).addEventListener('input', preview);
    preview();
  }

  function collect(ref) {
    var b = store.byRef(ref);
    var due = b.totals.total - store.paidOf(b);
    var m = ui.modal({
      title: 'Collect balance',
      body: '<p>' + esc(b.guest.name) + ' owes <strong>' + CA.money(due) + '</strong> of ' + CA.money(b.totals.total) + '. ' + ui.payBadge(b) + '</p>' +
        (store.planOf(b) === 'guarantee' ? '<p class="small muted">Card on file: ' + esc(store.guaranteeText(b)) + '. The guest can pay with any method below.</p>' : '') +
        '<div class="field"><span class="label">Payment method</span>' + ui.payOptions({ name: 'cb-method', staff: true, selected: 'cash', hints: false }) + '</div>' +
        '<div class="field mb-0"><label class="label" for="cb-ref">Reference / receipt no. (optional)</label><input class="input" id="cb-ref" maxlength="40" placeholder="e.g. GCash ref or OR number"></div>',
      actions: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('check') + 'Collect ' + CA.money(due) + ' · Mark paid in full', cls: 'btn-primary', onClick: function (close) {
          var r = store.collectBalance(ref, ui.$('input[name="cb-method"]:checked', m.el).value, by, { reference: ui.$('#cb-ref', m.el).value.trim() });
          close();
          if (!r.ok) { ui.toast(r.error, 'error'); return; }
          ui.toast('Balance of ' + CA.money(r.amount) + ' collected. Invoice now PAID IN FULL.');
          refreshAll();
        } }
      ]
    });
  }

  function openEdit(ref) {
    var b = store.byRef(ref);
    if (!b) return;
    var inHouse = b.status === 'checked-in';
    var m = ui.modal({
      title: 'Edit / Rebook \u00B7 ' + esc(b.guest.name),
      size: 'lg',
      body:
        '<div class="flex between items-center wrap gap-8 mb-16"><span class="ref-big">' + esc(b.ref) + '</span>' + ui.statusBadge(b.status) + '</div>' +
        '<div class="notice notice-info mb-16">' + ui.icon('info') + '<div>Now: <strong>' + esc(store.unit(b.unitId).label) + '</strong> (' + esc(store.roomType(b.typeId).name) + '), ' +
          d.formatRange(b.checkIn, b.checkOut) + ', ' + b.guests + ' guest(s), total ' + CA.money(b.totals.total) + ', paid ' + CA.money(store.paidOf(b)) + '.</div></div>' +
        '<form id="edit-form" novalidate>' +
          '<div class="form-row-3">' +
            '<div class="field"><label class="label" for="e-in">Check-in</label><input class="input" type="date" id="e-in"' + (inHouse ? ' disabled' : '') + '>' + (inHouse ? '<div class="field-hint">Guest is checked in.</div>' : '') + '</div>' +
            '<div class="field"><label class="label" for="e-out">Check-out</label><input class="input" type="date" id="e-out"></div>' +
            '<div class="field"><label class="label" for="e-guests">Guests</label><select class="select" id="e-guests"></select></div>' +
          '</div>' +
          '<div class="field"><label class="label" for="e-unit">Room <span class="muted" style="text-transform:none; letter-spacing:0">(only rooms free for these dates are listed)</span></label><select class="select" id="e-unit"></select></div>' +
          '<div id="e-preview" aria-live="polite"></div>' +
          '<div class="form-row mt-16" id="e-collect-row">' +
            '<label class="flex gap-8 small" style="align-items:center; cursor:pointer"><input type="checkbox" id="e-collected" style="accent-color:var(--accent)"> Balance collected now</label>' +
            '<select class="select" id="e-method" aria-label="Payment method">' + cfg.paymentMethods.map(function (pm) { return '<option value="' + pm.id + '">' + esc(pm.label) + '</option>'; }).join('') + '</select>' +
          '</div>' +
          '<div class="field mt-16 mb-0"><label class="label" for="e-note">Reason / note</label><input class="input" id="e-note" maxlength="200" placeholder="e.g. Aircon maintenance in Standard 1, guest upgraded"></div>' +
        '</form>',
      actions: [
        { label: 'Close', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('eye') + 'Details', cls: 'btn-ghost', onClick: function (close) { close(); openDetails(ref); } },
        { label: ui.icon('save') + 'Save changes', cls: 'btn-primary', type: 'submit', form: 'edit-form' }
      ]
    });
    var el = m.el;
    var eIn = ui.$('#e-in', el), eOut = ui.$('#e-out', el), eUnit = ui.$('#e-unit', el), eG = ui.$('#e-guests', el);
    eIn.value = b.checkIn; eOut.value = b.checkOut;
    if (!inHouse) eIn.min = d.today();
    eOut.min = inHouse ? d.addDays(d.today(), 1) : d.addDays(eIn.value, 1);
    c.guestOptions(eG, c.maxCapacity(), b.guests);

    function fillUnits() {
      var keep = eUnit.value || b.unitId;
      var ok = eIn.value && eOut.value && eOut.value > eIn.value;
      var free = ok ? store.freeUnitsAny(eIn.value, eOut.value, b.ref) : [];
      var guests = Number(eG.value);
      free = free.filter(function (u) { return store.roomType(u.typeId).maxGuests >= guests; });
      eUnit.innerHTML = free.length ? cfg.roomTypes.map(function (t) {
        var us = free.filter(function (u) { return u.typeId === t.id; });
        if (!us.length) return '';
        return '<optgroup label="' + esc(t.name) + ' \u00B7 ' + CA.money(t.price).replace('.00', '') + '/night \u00B7 fits ' + t.capacity + ', max ' + t.maxGuests + '">' +
          us.map(function (u) { return '<option value="' + u.id + '">' + esc(u.label + ' \u00B7 ' + u.nickname) + (u.id === b.unitId ? ' (current)' : '') + '</option>'; }).join('') + '</optgroup>';
      }).join('') : '<option value="">No rooms free for these dates</option>';
      if (free.some(function (u) { return u.id === keep; })) eUnit.value = keep;
      preview();
    }
    function preview() {
      var box = ui.$('#e-preview', el), row = ui.$('#e-collect-row', el);
      var p = store.previewChange(b, { unitId: eUnit.value, checkIn: eIn.value, checkOut: eOut.value, guests: eG.value });
      if (!p.ok) { box.innerHTML = '<div class="notice notice-danger">' + ui.icon('circle-alert') + '<div>' + esc(p.error) + '</div></div>'; row.classList.add('hidden'); ui.refreshIcons(); return; }
      var diffTxt = Math.abs(p.diff) < 0.005 ? '<span class="badge badge-ok">No price change</span>'
        : p.diff > 0 ? '<span class="badge badge-warn">Balance due ' + CA.money(p.diff) + '</span>'
        : '<span class="badge badge-info">Refund to guest ' + CA.money(-p.diff) + '</span>';
      box.innerHTML = '<div class="card card-pad" style="background:var(--sand); border:0"><ul class="line-items">' +
        '<li><span><strong>' + esc(p.type.name) + ' (' + esc(p.unit.label) + ')</strong></span><span></span></li>' + c.nightLines(p.quote) +
        '<li class="muted"><span>Service charge + VAT</span><span>' + CA.money(p.quote.service + p.quote.vat) + '</span></li>' +
        '<li><span>New total</span><strong>' + CA.money(p.quote.total) + '</strong></li>' +
        '<li class="muted"><span>Already paid</span><span>' + CA.money(p.paid) + '</span></li>' +
        '<li class="total"><span>Difference</span><span>' + diffTxt + '</span></li></ul></div>';
      row.classList.toggle('hidden', !(p.diff > 0));
      ui.refreshIcons();
    }
    eIn.addEventListener('change', function () { if (eOut.value <= eIn.value) eOut.value = d.addDays(eIn.value, Math.max(1, b.totals.nights)); eOut.min = d.addDays(eIn.value, 1); fillUnits(); });
    eOut.addEventListener('change', fillUnits);
    eG.addEventListener('change', fillUnits);
    eUnit.addEventListener('change', preview);
    fillUnits();

    ui.$('#edit-form', el).addEventListener('submit', function (e) {
      e.preventDefault();
      var r = store.modify(ref, { unitId: eUnit.value, checkIn: eIn.value, checkOut: eOut.value, guests: eG.value }, by,
        { collected: ui.$('#e-collected', el).checked, method: ui.$('#e-method', el).value, note: ui.$('#e-note', el).value });
      if (!r.ok) { ui.toast(r.error, 'error'); return; }
      m.close();
      var msg = 'Saved. ' + store.unit(r.booking.unitId).label + ', ' + d.formatRange(r.booking.checkIn, r.booking.checkOut) + '. ';
      msg += r.diff > 0 ? (store.balanceOf(r.booking) > 0 ? 'Balance due ' + CA.money(store.balanceOf(r.booking)) + '.' : 'Balance collected.') : r.diff < 0 ? 'Refund ' + CA.money(-r.diff) + ' recorded.' : '';
      ui.toast(msg + ' Invoice updated.');
      refreshAll();
    });
  }

  /* ---------- Walk-in booking ---------- */
  function openWalkIn(pre) {
    pre = pre || {};
    if (!can.walkIn) { ui.toast('Your role can’t add bookings.', 'error'); return; }
    var preUnit = pre.unitId ? store.unit(pre.unitId) : null;
    var m = ui.modal({
      title: 'New walk-in booking',
      size: 'lg',
      body:
        '<form id="walkin-form" novalidate>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="w-in">Check-in <span class="req">*</span></label><input class="input" type="date" id="w-in"></div>' +
            '<div class="field"><label class="label" for="w-out">Check-out <span class="req">*</span></label><input class="input" type="date" id="w-out"></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="w-type">Room type <span class="req">*</span></label><select class="select" id="w-type">' +
              cfg.roomTypes.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + ' · ' + CA.money(t.price).replace('.00', '') + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="field"><label class="label" for="w-unit">Room <span class="req">*</span></label><select class="select" id="w-unit"></select></div>' +
          '</div>' +
          '<div id="w-avail" class="mb-16"></div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="w-name">Guest name <span class="req">*</span></label><input class="input" id="w-name" maxlength="80"></div>' +
            '<div class="field"><label class="label" for="w-guests">Guests <span class="req">*</span></label><select class="select" id="w-guests"></select></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="w-phone">Mobile number <span class="req">*</span></label><input class="input" id="w-phone" type="tel" placeholder="0917 123 4567"></div>' +
            '<div class="field"><label class="label" for="w-email">Email (optional)</label><input class="input" id="w-email" type="email"></div>' +
          '</div>' +
          '<div class="form-row">' +
            '<div class="field"><label class="label" for="w-when">Payment <span class="req">*</span></label><select class="select" id="w-when"><option value="now">Paid now</option><option value="later">Pay at check-out</option></select></div>' +
            '<div class="field"><label class="label" for="w-notes">Notes</label><input class="input" id="w-notes" maxlength="300"></div>' +
          '</div>' +
          '<div class="field"><span class="label">Payment method <span class="req">*</span></span>' + ui.payOptions({ name: 'w-pay', staff: true, selected: 'cash', hints: false }) + '</div>' +
          '<div class="notice notice-info" id="w-total">' + ui.icon('calculator') + '<div>Select dates and a room to see the total.</div></div>' +
        '</form>',
      actions: [
        { label: 'Cancel', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: ui.icon('check') + 'Save walk-in', cls: 'btn-primary', type: 'submit', form: 'walkin-form' }
      ]
    });
    var el = m.el;
    var wIn = ui.$('#w-in', el), wOut = ui.$('#w-out', el), wType = ui.$('#w-type', el), wUnit = ui.$('#w-unit', el), wGuests = ui.$('#w-guests', el);
    wIn.min = d.today();
    wIn.value = pre.checkIn && pre.checkIn >= d.today() ? pre.checkIn : d.today();
    wOut.value = d.addDays(wIn.value, 1);
    wIn.addEventListener('change', function () { if (wIn.value && (!wOut.value || wOut.value <= wIn.value)) wOut.value = d.addDays(wIn.value, 1); wOut.min = wIn.value ? d.addDays(wIn.value, 1) : ''; update(); });
    wOut.min = d.addDays(wIn.value, 1);
    if (preUnit) wType.value = preUnit.typeId;

    function update(keepUnit) {
      var t = store.roomType(wType.value);
      c.guestOptions(wGuests, t.maxGuests, Math.min(Number(wGuests.value) || 1, t.maxGuests));
      var errs = store.validateStay(wIn.value, wOut.value);
      var ok = !errs.checkIn && !errs.checkOut;
      var free = ok ? store.freeUnits(t.id, wIn.value, wOut.value) : [];
      var prev = keepUnit || wUnit.value;
      wUnit.innerHTML = t.units.map(function (u) {
        var isFree = free.some(function (f) { return f.id === u.id; });
        return '<option value="' + u.id + '"' + (isFree ? '' : ' disabled') + '>' + esc(u.label + ' · ' + u.nickname) + (ok && !isFree ? ' (booked)' : '') + '</option>';
      }).join('');
      var pick = free.filter(function (f) { return f.id === prev; })[0] || free[0];
      if (pick) wUnit.value = pick.id;
      ui.$('#w-avail', el).innerHTML = !ok ? '' : free.length
        ? '<span class="badge badge-ok"><span class="dot"></span>' + free.length + ' of ' + t.units.length + ' ' + esc(t.name) + (t.units.length > 1 ? 's' : '') + ' free for these dates</span>'
        : '<span class="badge badge-danger"><span class="dot"></span>' + esc(t.name) + ' is fully booked for these dates</span>';
      var q = ok && store.quote(t.id, wIn.value, wOut.value, { guests: Number(wGuests.value) });
      ui.$('#w-total', el).innerHTML = ui.icon('calculator') + '<div>' + (q
        ? (q.segments || []).map(function (sg) { return CA.money(sg.rate) + ' × ' + sg.nights + (sg.tag ? ' (' + esc(sg.tag) + ')' : ''); }).join(' + ') + (q.extraGuests ? ' + ' + esc(c.extraLabel(q)) + ' ' + CA.money(q.extraCost) : '') + ' = ' + CA.money(q.subtotal) + ' + service ' + CA.money(q.service) + ' + VAT ' + CA.money(q.vat) + ' → <strong>' + CA.money(q.total) + '</strong>'
        : esc(errs.checkIn || errs.checkOut || '')) + '</div>';
      ui.refreshIcons();
    }
    wType.addEventListener('change', function () { update(); });
    wOut.addEventListener('change', function () { update(); });
    wGuests.addEventListener('change', function () { update(wUnit.value); });
    update(preUnit ? preUnit.id : null);

    ui.$('#walkin-form', el).addEventListener('submit', function (e) {
      e.preventDefault();
      var name = ui.$('#w-name', el).value.trim(), phone = ui.$('#w-phone', el).value.trim(), email = ui.$('#w-email', el).value.trim();
      var errs = store.validateStay(wIn.value, wOut.value);
      var errors = { 'w-in': errs.checkIn, 'w-out': errs.checkOut };
      if (!wUnit.value || wUnit.selectedOptions[0].disabled) errors['w-unit'] = 'No free room of this type for these dates.';
      if (!name || name.length < 2) errors['w-name'] = 'Enter the guest’s name.';
      if (!/^(09\d{9}|\+639\d{9})$/.test(phone.replace(/[\s()-]/g, ''))) errors['w-phone'] = 'Use 09XX XXX XXXX or +63 9XX XXX XXXX.';
      if (email && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) errors['w-email'] = 'Enter a valid email or leave it blank.';
      if (!ui.showErrors(errors, ['w-in', 'w-out', 'w-unit', 'w-name', 'w-phone', 'w-email'])) return;
      var payVal = (ui.$('input[name="w-pay"]:checked', el) || {}).value || 'cash';
      var later = ui.$('#w-when', el).value === 'later';
      var r = store.create({
        typeId: wType.value, unitId: wUnit.value, checkIn: wIn.value, checkOut: wOut.value, guests: Number(wGuests.value),
        guest: { name: name, email: email, phone: phone, requests: ui.$('#w-notes', el).value },
        payment: later ? { plan: 'site', method: payVal, label: ui.payMethod(payVal).label + ' (at check-out)', status: 'PAY ON ARRIVAL', paidToday: 0 }
                       : { plan: 'full', method: payVal, label: ui.payMethod(payVal).label, status: 'PAID IN FULL', paidAt: new Date().toISOString(), paidToday: 0,
                           collected: [{ amount: 0, method: payVal, label: ui.payMethod(payVal).label, at: new Date().toISOString(), by: by }] },
        amountPaid: later ? 0 : store.quote(wType.value, wIn.value, wOut.value, { guests: Number(wGuests.value) }).total,
        source: 'walk-in', by: by
      });
      if (!r.ok) { ui.toast(r.error, 'error'); update(); return; }
      m.close();
      ui.toast('Walk-in saved: ' + r.booking.ref + ' (' + store.unit(r.booking.unitId).label + ')');
      refreshAll();
    });
  }
  ui.$('#walkin-btn').addEventListener('click', function () { openWalkIn(); });



  /* ---------- Rates & pricing (admin and staff) ---------- */
  function ruleValueText(r) { return r.mode === 'percent' ? (r.value > 0 ? '+' : '') + r.value + '%' : CA.money(r.value).replace('.00', '') + '/night'; }
  function ruleStatus(r) {
    var today = d.today();
    return today > r.end ? ['Ended', 'badge-muted'] : today >= r.start ? ['Active now', 'badge-ok'] : ['Upcoming', 'badge-info'];
  }
  function renderRates() {
    var sec = ui.$('#rates');
    if (!sec) return;
    sec.classList.toggle('hidden', !can.manageRates);
    if (!can.manageRates) return;
    var today = d.today();
    ui.$('#rates-body').innerHTML = cfg.roomTypes.map(function (t) {
      var now = store.rateOn(t.id, today);
      return '<tr data-rtype="' + t.id + '"><td><strong style="color:var(--ink)">' + esc(t.name) + '</strong><div class="small muted">' + t.units.length + ' unit' + (t.units.length > 1 ? 's' : '') + ' · sleeps ' + t.capacity + '</div></td>' +
        '<td class="num">' + CA.money(t.defaultPrice).replace('.00', '') + '</td>' +
        '<td><div class="rate-edit"><span class="peso">₱</span><input class="input" type="number" min="100" max="100000" step="50" inputmode="numeric" value="' + t.price + '" data-rinput="' + t.id + '" aria-label="Nightly rate for ' + esc(t.name) + '"></div>' +
          (t.price !== t.defaultPrice ? '<div class="small" style="color:' + (t.price > t.defaultPrice ? 'var(--warn)' : 'var(--ok)') + '">' + (t.price > t.defaultPrice ? '+' : '') + Math.round((t.price / t.defaultPrice - 1) * 100) + '% vs default</div>' : '<div class="small muted">Default</div>') + '</td>' +
        '<td><div class="flex gap-8 wrap">' +
          ['-10', '+10', '+20'].map(function (pc) { return '<button type="button" class="btn btn-ghost btn-sm" data-radj="' + pc + '">' + pc.replace('-', '−') + '%</button>'; }).join('') +
          '<button type="button" class="btn btn-ghost btn-sm" data-rreset title="Reset to default base rate"' + (t.price === t.defaultPrice ? ' disabled' : '') + '>' + ui.icon('rotate-ccw') + 'Default</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-rsave>' + ui.icon('check') + 'Save</button></div></td>' +
        '<td>' + CA.money(now.rate).replace('.00', '') + (now.tag ? '<div><span class="rate-tag ' + (/promo/i.test(now.tag) ? 'promo' : 'peak') + '">' + esc(now.tag) + '</span></div><div class="small muted">' + esc(now.rule) + '</div>' : '<div class="small muted">Base rate</div>') + '</td></tr>';
    }).join('');

    var rules = store.rates.rules();
    ui.$('#rules-list').innerHTML = rules.length ? rules.map(function (r) {
      var st = ruleStatus(r), base = r.typeId === 'all' ? null : store.roomType(r.typeId).price;
      var tg = store.rates.ruleTag(r, base || cfg.roomTypes[0].price);
      return '<div class="rule-row"><div><strong style="color:var(--ink)">' + esc(r.name) + '</strong> <span class="badge ' + st[1] + '">' + st[0] + '</span>' +
        '<div class="small muted">' + d.format(r.start) + ' – ' + d.format(r.end) + ' (nights) · ' + esc(r.typeId === 'all' ? 'All rooms' : store.roomType(r.typeId).name) + '</div></div>' +
        '<div class="small" style="text-align:right"><strong>' + esc(ruleValueText(r)) + '</strong>' + (base ? '<div class="muted">= ' + CA.money(store.rates.ruleRate(r, base)).replace('.00', '') + '/night</div>' : '') +
        '<span class="rate-tag ' + (/promo/i.test(tg) ? 'promo' : 'peak') + '">' + esc(tg) + '</span></div>' +
        '<button type="button" class="icon-btn danger" data-rdel="' + esc(r.id) + '" aria-label="Delete season ' + esc(r.name) + '" title="Delete">' + ui.icon('trash-2') + '</button></div>';
    }).join('') : '<p class="small muted mb-0">No seasonal rules yet. Base rates apply to every night.</p>';

    var log = store.rates.log().slice(0, 15);
    ui.$('#rate-log').innerHTML = log.length ? log.map(function (l) {
      var fmt = function (v) { return v === null || v === undefined ? '—' : typeof v === 'number' ? CA.money(v).replace('.00', '') : esc(v); };
      return '<tr><td class="small">' + new Date(l.at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</td>' +
        '<td>' + esc(l.room) + '</td><td>' + fmt(l.from) + ' → ' + fmt(l.to) + '<div class="small muted">' + esc(l.note || '') + '</div></td><td class="small">' + esc(l.by) + '</td></tr>';
    }).join('') : '<tr><td colspan="4" class="small muted">No rate changes yet.</td></tr>';
    ui.refreshIcons();
  }
  function saveBase(typeId, value) {
    var t = store.roomType(typeId), old = t.price;
    var r = store.rates.setBase(typeId, value);
    if (!r.ok) { ui.toast(r.error, 'error'); return; }
    ui.toast(t.name + ': ' + CA.money(old).replace('.00', '') + ' → ' + CA.money(store.roomType(typeId).price).replace('.00', '') + ' per night. New bookings use it now; existing bookings keep their price.');
    renderRates();
  }
  if (ui.$('#rates')) {
    ui.$('#rates-body').addEventListener('click', function (e) {
      var row = e.target.closest('tr[data-rtype]'); if (!row) return;
      var typeId = row.getAttribute('data-rtype'), input = ui.$('[data-rinput]', row), t = store.roomType(typeId);
      var adj = e.target.closest('[data-radj]');
      if (adj) { input.value = Math.round(t.price * (1 + Number(adj.getAttribute('data-radj')) / 100)); input.focus(); return; }
      if (e.target.closest('[data-rreset]')) { saveBase(typeId, t.defaultPrice); return; }
      if (e.target.closest('[data-rsave]')) saveBase(typeId, input.value);
    });
    ui.$('#rates-body').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.hasAttribute('data-rinput')) { e.preventDefault(); saveBase(e.target.getAttribute('data-rinput'), e.target.value); }
    });
    var rf = ui.$('#rule-form');
    ui.$('#rl-type').innerHTML = '<option value="all">All rooms</option>' + cfg.roomTypes.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('');
    ui.$('#rl-start').min = d.today(); ui.$('#rl-end').min = d.today();
    ui.$('#rl-start').addEventListener('change', function () { ui.$('#rl-end').min = this.value; if (!ui.$('#rl-end').value || ui.$('#rl-end').value < this.value) ui.$('#rl-end').value = this.value; });
    ui.$('#rl-mode').addEventListener('change', function () {
      var pc = this.value === 'percent';
      ui.$('#rl-value-label').firstChild.textContent = pc ? 'Change (%) ' : 'Nightly rate (₱) ';
      ui.$('#rl-value').placeholder = pc ? 'e.g. 20 or -15' : 'e.g. 3500';
    });
    rf.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = function (id) { return ui.$('#' + id).value; };
      var r = store.rates.addRule({ name: v('rl-name'), start: v('rl-start'), end: v('rl-end'), typeId: v('rl-type'), mode: v('rl-mode'), value: v('rl-value'), tag: v('rl-tag') });
      if (!r.ok) {
        if (r.errors) ui.showErrors({ 'rl-name': r.errors.name, 'rl-start': r.errors.start, 'rl-end': r.errors.end, 'rl-type': r.errors.typeId, 'rl-value': r.errors.value }, ['rl-name', 'rl-start', 'rl-end', 'rl-type', 'rl-value']);
        else ui.toast(r.error, 'error');
        return;
      }
      ['rl-name', 'rl-start', 'rl-end', 'rl-value'].forEach(function (id) { ui.$('#' + id).value = ''; ui.setError(id, null); });
      ui.toast('Season added. Guests searching those dates now see the new rate.');
      renderRates();
    });
    ui.$('#rules-list').addEventListener('click', function (e) {
      var del = e.target.closest('[data-rdel]'); if (!del) return;
      var id = del.getAttribute('data-rdel'), rule = store.rates.rules().filter(function (x) { return x.id === id; })[0];
      ui.confirm({ title: 'Delete "' + esc(rule ? rule.name : 'season') + '"?', message: 'Those dates go back to the base rate for new bookings. Existing bookings keep their price.', confirmLabel: 'Delete season', danger: true,
        onYes: function () { var r = store.rates.removeRule(id); if (!r.ok) ui.toast(r.error, 'error'); else { ui.toast('Season deleted.'); renderRates(); } } });
    });
  }

  /* ---------- Photos & gallery (admin only) ---------- */
  var mediaTab = 'gallery', mediaRoom = cfg.roomTypes[0].id;
  var CATS = ['Rooms', 'Exterior', 'Amenities'];
  var MAX_UPLOAD = 20 * 1024 * 1024;

  /** Read an image file and return a resized JPEG data URL (long edge <= maxEdge). */
  function shrink(img, maxEdge, quality) {
    var scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.naturalWidth * scale));
    cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); // flatten transparent PNGs
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', quality);
  }
  function processFile(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) { reject(new Error((file && file.name ? file.name + ': ' : '') + 'use a JPG, PNG, WebP or GIF image.')); return; }
      if (file.size > MAX_UPLOAD) { reject(new Error(file.name + ' is larger than 20 MB.')); return; }
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Couldn’t read ' + file.name + '.')); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error(file.name + ' isn’t a readable image.')); };
        img.onload = function () {
          try { resolve({ full: shrink(img, 1280, 0.78), thumb: shrink(img, 560, 0.72), name: file.name }); }
          catch (e) { reject(new Error('Couldn’t process ' + file.name + '.')); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  function processFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    return Promise.all(list.map(function (f) { return processFile(f).then(function (r) { return r; }, function (e) { return { error: e.message }; }); }));
  }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; }

  function renderMedia() {
    var sec = ui.$('#media');
    if (!sec) return;
    sec.classList.toggle('hidden', !can.manageMedia);
    if (!can.manageMedia) { ui.$('#media-body').innerHTML = ''; return; }
    ui.$$('[data-mtab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mtab') === mediaTab)); });
    var body = ui.$('#media-body');
    if (mediaTab === 'gallery') {
      var items = store.media.gallery();
      body.innerHTML =
        '<form class="media-upload" id="mg-form" novalidate>' +
          '<label class="dropzone" for="mg-file">' + ui.icon('image-plus') + '<span><strong>Choose photos</strong><small id="mg-picked">JPG, PNG or WebP. Resized automatically.</small></span></label>' +
          '<input type="file" id="mg-file" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="sr-only">' +
          '<div class="field mb-0"><label class="label" for="mg-cat">Category</label><select class="select" id="mg-cat">' + CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
          '<div class="field mb-0" style="flex:1; min-width:180px"><label class="label" for="mg-caption">Caption</label><input class="input" id="mg-caption" maxlength="120" placeholder="e.g. Sunset at the main pool"></div>' +
          '<button class="btn btn-primary" type="submit" id="mg-upload">' + ui.icon('upload') + 'Upload</button>' +
        '</form>' +
        '<div class="flex between items-center wrap gap-8 mt-16 mb-8"><span class="small muted">' + items.length + ' photo' + (items.length === 1 ? '' : 's') + ' in the gallery. Newest uploads appear first.</span>' +
          '<button type="button" class="btn btn-ghost btn-sm" id="mg-reset">' + ui.icon('rotate-ccw') + 'Restore original gallery</button></div>' +
        (items.length ? '<div class="media-grid">' + items.map(function (it) {
          return '<figure class="media-item"><img src="' + esc(it.img.thumb) + '" alt="' + esc(it.caption) + '" loading="lazy">' +
            '<figcaption><select class="select select-sm" data-mcat="' + esc(it.id) + '" aria-label="Category for ' + esc(it.caption || 'photo') + '">' + CATS.map(function (c) { return '<option' + (c === it.category ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>' +
            '<span class="small media-cap" title="' + esc(it.caption) + '">' + esc(it.caption || 'No caption') + '</span>' +
            (it.uploaded ? '<span class="badge badge-info">Uploaded</span>' : '<span class="badge badge-muted">Original</span>') + '</figcaption>' +
            '<button type="button" class="icon-btn danger media-del" data-mdel="' + esc(it.id) + '" aria-label="Delete photo ' + esc(it.caption) + '" title="Delete">' + ui.icon('trash-2') + '</button></figure>';
        }).join('') + '</div>' : '<div class="empty">' + ui.icon('image-off') + '<p class="mb-0">The gallery is empty. Upload a photo above.</p></div>');
    } else {
      var t = store.roomType(mediaRoom), photos = store.media.roomPhotos(mediaRoom);
      body.innerHTML =
        '<div class="flex gap-12 wrap items-center mb-16" style="align-items:flex-end">' +
          '<div class="field mb-0"><label class="label" for="mr-type">Room type</label><select class="select" id="mr-type">' + cfg.roomTypes.map(function (rt) { return '<option value="' + rt.id + '"' + (rt.id === mediaRoom ? ' selected' : '') + '>' + esc(rt.name) + '</option>'; }).join('') + '</select></div>' +
          '<label class="btn btn-primary" for="mr-add" style="cursor:pointer">' + ui.icon('image-plus') + 'Add photos</label>' +
          '<input type="file" id="mr-add" accept="image/jpeg,image/png,image/webp,image/gif" multiple class="sr-only">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="mr-reset">' + ui.icon('rotate-ccw') + 'Restore original photos</button>' +
        '</div>' +
        '<p class="small muted">' + esc(t.name) + ' has ' + photos.length + ' photo' + (photos.length === 1 ? '' : 's') + '. The first one is the cover used on room cards, booking and My Booking. Changes show on the site right away.</p>' +
        '<div class="media-grid">' + photos.map(function (p, i) {
          return '<figure class="media-item"><img src="' + esc(p.thumb) + '" alt="' + esc(t.name) + ' photo ' + (i + 1) + '" loading="lazy">' +
            '<figcaption>' + (i === 0 ? '<span class="badge badge-ok">Cover</span>' : '<button type="button" class="btn btn-ghost btn-sm" data-mcover="' + i + '">' + ui.icon('star') + 'Make cover</button>') +
              (p.uploaded ? '<span class="badge badge-info">Uploaded</span>' : '<span class="badge badge-muted">Original</span>') +
              '<label class="btn btn-ghost btn-sm" style="cursor:pointer">' + ui.icon('replace') + 'Replace<input type="file" class="sr-only" data-mreplace="' + i + '" accept="image/jpeg,image/png,image/webp,image/gif"></label></figcaption>' +
            '<button type="button" class="icon-btn danger media-del" data-mrdel="' + i + '" aria-label="Delete ' + esc(t.name) + ' photo ' + (i + 1) + '" title="Delete"' + (photos.length <= 1 ? ' disabled' : '') + '>' + ui.icon('trash-2') + '</button></figure>';
        }).join('') + '</div>';
    }
    var u = store.media.usage(), pct = Math.min(100, Math.round(u.bytes / u.limit * 100));
    ui.$('#media-usage').innerHTML = '<span class="small muted">Uploaded photos use about <strong>' + kb(u.bytes) + '</strong> of this browser’s ~5 MB storage' + (pct >= 70 ? ' <strong style="color:var(--warn)">(getting full: delete unused uploads)</strong>' : '') + '.</span>' +
      '<span class="meter" aria-hidden="true"><span style="width:' + pct + '%"></span></span>';
    ui.refreshIcons();
  }
  function afterSave(r, okMsg) {
    if (!r.ok) { ui.toast(r.error, 'error'); renderMedia(); return false; }
    ui.toast(okMsg); renderMedia(); return true;
  }
  function reportErrors(results) {
    var bad = results.filter(function (r) { return r.error; });
    if (bad.length) ui.toast(bad.map(function (r) { return r.error; }).join(' '), 'error');
    return results.filter(function (r) { return !r.error; });
  }
  if (ui.$('#media')) {
    ui.$$('[data-mtab]').forEach(function (b) { b.addEventListener('click', function () { mediaTab = b.getAttribute('data-mtab'); renderMedia(); }); });
    var mbody = ui.$('#media-body');
    mbody.addEventListener('change', function (e) {
      var el = e.target;
      if (el.id === 'mg-file') {
        var n = el.files.length;
        ui.$('#mg-picked').textContent = n ? n + ' photo' + (n === 1 ? '' : 's') + ' selected' : 'JPG, PNG or WebP. Resized automatically.';
      } else if (el.id === 'mr-type') {
        mediaRoom = el.value; renderMedia();
      } else if (el.hasAttribute('data-mcat')) {
        afterSave(store.media.updateGallery(el.getAttribute('data-mcat'), { category: el.value }), 'Category changed to ' + el.value + '.');
      } else if (el.id === 'mr-add' && el.files.length) {
        processFiles(el.files).then(function (res) {
          var ok = reportErrors(res); if (!ok.length) { renderMedia(); return; }
          afterSave(store.media.addRoomPhotos(mediaRoom, ok), ok.length + ' photo' + (ok.length === 1 ? '' : 's') + ' added to ' + store.roomType(mediaRoom).name + '.');
        });
      } else if (el.hasAttribute('data-mreplace') && el.files.length) {
        var idx = Number(el.getAttribute('data-mreplace'));
        processFiles([el.files[0]]).then(function (res) {
          var ok = reportErrors(res); if (!ok.length) { renderMedia(); return; }
          afterSave(store.media.replaceRoomPhoto(mediaRoom, idx, ok[0]), 'Photo replaced.');
        });
      }
    });
    mbody.addEventListener('submit', function (e) {
      if (e.target.id !== 'mg-form') return;
      e.preventDefault();
      var files = ui.$('#mg-file').files;
      if (!files || !files.length) { ui.toast('Choose at least one photo to upload.', 'error'); return; }
      var btn = ui.$('#mg-upload'); btn.disabled = true; btn.innerHTML = '<span class="processing"></span>Uploading…';
      var cat = ui.$('#mg-cat').value, cap = ui.$('#mg-caption').value.trim();
      processFiles(files).then(function (res) {
        var ok = reportErrors(res);
        if (!ok.length) { renderMedia(); return; }
        afterSave(store.media.addGallery(ok.map(function (r) { return { full: r.full, thumb: r.thumb, category: cat, caption: cap || r.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ') }; })),
          ok.length + ' photo' + (ok.length === 1 ? '' : 's') + ' added to the gallery (' + cat + ').');
      });
    });
    mbody.addEventListener('click', function (e) {
      var del = e.target.closest('[data-mdel]'), rdel = e.target.closest('[data-mrdel]'), cover = e.target.closest('[data-mcover]');
      if (del) {
        var id = del.getAttribute('data-mdel');
        ui.confirm({ title: 'Delete this photo?', message: 'It will be removed from the public gallery.', confirmLabel: 'Delete photo', danger: true,
          onYes: function () { afterSave(store.media.removeGallery(id), 'Photo deleted from the gallery.'); } });
      } else if (rdel && !rdel.disabled) {
        var i = Number(rdel.getAttribute('data-mrdel'));
        ui.confirm({ title: 'Delete this room photo?', message: 'It will no longer show for the ' + esc(store.roomType(mediaRoom).name) + '.', confirmLabel: 'Delete photo', danger: true,
          onYes: function () { afterSave(store.media.removeRoomPhoto(mediaRoom, i), 'Room photo deleted.'); } });
      } else if (cover) {
        afterSave(store.media.makeCover(mediaRoom, Number(cover.getAttribute('data-mcover'))), 'Cover photo updated.');
      } else if (e.target.closest('#mg-reset')) {
        ui.confirm({ title: 'Restore the original gallery?', message: 'All uploaded gallery photos are removed and deleted originals come back.', confirmLabel: 'Restore', danger: true,
          onYes: function () { afterSave(store.media.resetGallery(), 'Original gallery restored.'); } });
      } else if (e.target.closest('#mr-reset')) {
        ui.confirm({ title: 'Restore original photos?', message: 'Uploaded photos for the ' + esc(store.roomType(mediaRoom).name) + ' are removed and the original set comes back.', confirmLabel: 'Restore', danger: true,
          onYes: function () { afterSave(store.media.resetRoom(mediaRoom), 'Original room photos restored.'); } });
      }
    });
  }

  /* ---------- Admin tools ---------- */
  ui.$('#export-btn').addEventListener('click', function () {
    var link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([store.exportJSON()], { type: 'application/json' }));
    link.download = 'casa-alma-bookings-' + d.today() + '.json';
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    ui.toast('Bookings exported as JSON.');
  });
  ui.$('#clear-btn').addEventListener('click', function () {
    var n = store.all().length;
    if (!n) { ui.toast('There are no bookings to clear.'); return; }
    ui.confirm({
      title: 'Clear all bookings?',
      message: 'This deletes all <strong>' + n + '</strong> booking(s) in this browser, including receipts and payment records, so the site starts from scratch. Rooms, rates, photos and accounts stay. Use Export JSON first if you need a copy. This can’t be undone.',
      confirmLabel: 'Clear all bookings', danger: true,
      onYes: function () { var r = store.clearAll(); if (!r.ok) { ui.toast(r.error, 'error'); return; } ui.toast(r.count + ' booking(s) cleared. The site is ready for a fresh start.'); refreshAll(); }
    });
  });
  ui.$('#reset-btn').addEventListener('click', function () {
    ui.confirm({
      title: 'Load sample bookings?',
      message: 'All bookings in this browser, including new ones, will be replaced with the 10 sample bookings (Santos and Estolloso families) around today. Use Clear all bookings to remove them again.',
      confirmLabel: 'Load samples',
      onYes: function () { var r = store.resetDemo(); if (!r.ok) { ui.toast(r.error, 'error'); return; } ui.toast(r.count + ' sample bookings loaded.'); refreshAll(); }
    });
  });

  // Keep in sync if a guest books in another tab.
  window.addEventListener('storage', function () { setTimeout(refreshAll, 50); });

  refreshAll();
};

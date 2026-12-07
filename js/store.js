/* ==================================================================
   Casa Alma — data layer
   Dates, money, availability, pricing and localStorage persistence.
   All bookings live in localStorage under STORAGE_KEY.
   ================================================================== */
window.CA = window.CA || {};

(function () {
  'use strict';
  var cfg = CA.config;
  var STORAGE_KEY = 'casaAlma.bookings.v1';
  var SESSION_KEY = 'casaAlma.session.v1';
  var STATUSES = ['confirmed', 'checked-in', 'checked-out', 'cancelled'];

  /* ---------------- Dates (all as 'YYYY-MM-DD' strings, local time) ---------------- */
  var dates = {
    pad: function (n) { return (n < 10 ? '0' : '') + n; },
    toISO: function (d) { return d.getFullYear() + '-' + dates.pad(d.getMonth() + 1) + '-' + dates.pad(d.getDate()); },
    parse: function (iso) {
      if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
      var p = iso.split('-').map(Number);
      var d = new Date(p[0], p[1] - 1, p[2]);
      return d.getMonth() === p[1] - 1 ? d : null; // rejects 2026-02-31
    },
    today: function () { return dates.toISO(new Date()); },
    addDays: function (iso, n) { var d = dates.parse(iso); d.setDate(d.getDate() + n); return dates.toISO(d); },
    nights: function (inISO, outISO) {
      var a = dates.parse(inISO), b = dates.parse(outISO);
      if (!a || !b) return 0;
      return Math.round((b - a) / 86400000);
    },
    format: function (iso, opts) {
      var d = dates.parse(iso);
      if (!d) return '—';
      return d.toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric', year: 'numeric' });
    },
    formatRange: function (a, b) {
      return dates.format(a, { month: 'short', day: 'numeric' }) + ' – ' + dates.format(b, { month: 'short', day: 'numeric', year: 'numeric' });
    }
  };

  /* ---------------- Money ---------------- */
  function money(n) {
    return cfg.currency.symbol + Number(n || 0).toLocaleString(cfg.currency.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  /* ---------------- Room lookups ---------------- */
  function roomType(id) { return cfg.roomTypes.filter(function (t) { return t.id === id; })[0] || null; }
  function unit(id) { return cfg.units.filter(function (u) { return u.id === id; })[0] || null; }

  function isAdminSession() { var s = session.get(); return !!(s && s.role === 'admin'); }
  /** Admins can cancel any upcoming booking; front-desk staff can process a guest's pending cancellation request. */
  function canProcessCancel(b) {
    var s = session.get(), perms = s && cfg.permissions[s.role];
    if (!perms) return false;
    if (perms.cancel) return true;
    return !!(perms.approveCancel && b && b.cancelRequest && b.cancelRequest.status === 'pending');
  }

  /* ---------------- Pricing ----------------
     Each night is priced on its own: a seasonal rule for that date wins over the
     room's current base rate. Quotes are saved on the booking, so later rate
     changes never touch existing bookings (price lock). */
  var RATES_KEY = 'casaAlma.rates.v1';
  cfg.roomTypes.forEach(function (t) { t.defaultPrice = t.price; });
  function readRates() {
    try { var r = JSON.parse(readRaw(RATES_KEY)); return r && typeof r === 'object' ? r : {}; } catch (e) { return {}; }
  }
  function applyRates() {
    var r = readRates();
    cfg.roomTypes.forEach(function (t) {
      var v = r.base && Number(r.base[t.id]);
      t.price = v > 0 ? v : t.defaultPrice;
    });
  }
  /** Seasonal rule that applies to this room type on this night (newest rule wins), or null. */
  function ruleFor(typeId, iso) {
    var rules = readRates().rules || [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if ((r.typeId === 'all' || r.typeId === typeId) && iso >= r.start && iso <= r.end) return r;
    }
    return null;
  }
  function ruleRate(rule, base) {
    return rule.mode === 'percent' ? Math.max(1, Math.round(base * (1 + rule.value / 100))) : Math.round(rule.value);
  }
  function ruleTag(rule, base) {
    if (rule.tag && rule.tag !== 'auto') return rule.tag;
    return ruleRate(rule, base) < base ? 'Promo Rate' : 'Peak Season Rate';
  }
  /** Nightly rate for a room type on a date: { rate, base, rule, tag }. */
  function rateOn(typeId, iso) {
    var t = roomType(typeId), r = ruleFor(typeId, iso);
    return r ? { rate: ruleRate(r, t.price), base: t.price, rule: r.name, tag: ruleTag(r, t.price) } : { rate: t.price, base: t.price, rule: null, tag: null };
  }
  /**
   * Quote a stay. opts.lock = { 'YYYY-MM-DD': rate } keeps already-booked nights at their locked price.
   * Returns { rate (average), nights, subtotal, service, vat, total, segments: [{ from, to, nights, rate, rule, tag }], tags }.
   */
  function quote(typeId, checkIn, checkOut, opts) {
    opts = typeof opts === 'number' ? { guests: opts } : (opts || {});
    var t = roomType(typeId);
    var n = dates.nights(checkIn, checkOut);
    if (!t || n <= 0) return null;
    var maxExtra = cfg.occupancy.maxExtraMattresses * cfg.occupancy.guestsPerMattress;
    var extraGuests = Math.min(maxExtra, Math.max(0, (Number(opts.guests) || 0) - t.capacity));
    var extraRate = typeof opts.extraRate === 'number' ? opts.extraRate : cfg.fees.extraGuestRate;
    var segs = [], subtotal = 0, tags = [];
    for (var i = 0; i < n; i++) {
      var day = dates.addDays(checkIn, i);
      var r = opts.lock && typeof opts.lock[day] === 'number' ? { rate: opts.lock[day], rule: 'Original booked rate', tag: 'Locked rate' } : rateOn(typeId, day);
      subtotal += r.rate;
      if (r.tag && tags.indexOf(r.tag) === -1) tags.push(r.tag);
      var last = segs[segs.length - 1];
      if (last && last.rate === r.rate && last.rule === r.rule) { last.nights++; last.to = dates.addDays(day, 1); }
      else segs.push({ from: day, to: dates.addDays(day, 1), nights: 1, rate: r.rate, rule: r.rule, tag: r.tag });
    }
    var roomSubtotal = round2(subtotal);
    var extraCost = round2(extraGuests * extraRate * n);
    subtotal = round2(roomSubtotal + extraCost);
    var service = round2(subtotal * cfg.fees.serviceChargeRate);
    var vat = round2((subtotal + service) * cfg.fees.vatRate);
    var q = { rate: round2(roomSubtotal / n), nights: n, roomSubtotal: roomSubtotal, extraGuests: extraGuests, mattresses: extraGuests > 0 ? 1 : 0, extraRate: extraRate, extraCost: extraCost,
      subtotal: subtotal, service: service, vat: vat, total: round2(subtotal + service + vat), segments: segs, tags: tags };
    return opts.addons && opts.addons.length ? withAddons(q, opts.addons, checkIn, checkOut) : q;
  }
  /**
   * Add extra-guest charges that staff added during a stay (from a start date to check-out).
   * Each add-on keeps the per-head rate it was added at; service charge and VAT apply to it too.
   */
  function withAddons(q, addons, checkIn, checkOut) {
    var out = {}; Object.keys(q).forEach(function (k) { out[k] = q[k]; });
    var base = round2((typeof q.roomSubtotal === 'number' ? q.roomSubtotal : q.subtotal) + (q.extraCost || 0)), add = 0;
    out.addons = (addons || []).map(function (a) {
      var from = a.from < checkIn ? checkIn : a.from;
      var n = Math.max(0, dates.nights(from, checkOut));
      var cost = round2(a.heads * a.rate * n); add += cost;
      return { id: a.id, heads: a.heads, from: from, to: checkOut, nights: n, rate: a.rate, cost: cost, mattress: !!a.mattress, at: a.at, by: a.by };
    });
    out.addonCost = round2(add);
    out.subtotal = round2(base + add);
    out.service = round2(out.subtotal * cfg.fees.serviceChargeRate);
    out.vat = round2((out.subtotal + out.service) * cfg.fees.vatRate);
    out.total = round2(out.subtotal + out.service + out.vat);
    return out;
  }
  function addonHeads(b) { return (b.totals.addons || []).reduce(function (s, a) { return s + a.heads; }, 0); }
  /** Per-night locked rates of an existing booking (older bookings without segments use their average rate). */
  function lockedNights(b) {
    var out = {};
    var segs = b.totals.segments && b.totals.segments.length ? b.totals.segments : [{ from: b.checkIn, nights: b.totals.nights, rate: b.totals.rate }];
    segs.forEach(function (sg) { for (var i = 0; i < sg.nights; i++) out[dates.addDays(sg.from, i)] = sg.rate; });
    return out;
  }

  /* ---------------- Validation of the stay itself (business rules) ---------------- */
  function validateStay(checkIn, checkOut, opts) {
    opts = opts || {};
    var errors = {};
    var today = dates.today();
    if (!dates.parse(checkIn)) errors.checkIn = 'Choose a check-in date.';
    else if (checkIn < today && !opts.allowPast) errors.checkIn = 'Check-in can’t be in the past.';
    else if (dates.nights(today, checkIn) > cfg.rules.maxAdvanceDays) errors.checkIn = 'Bookings open up to ' + cfg.rules.maxAdvanceDays + ' days ahead.';
    if (!dates.parse(checkOut)) errors.checkOut = 'Choose a check-out date.';
    else if (!errors.checkIn && checkOut <= checkIn) errors.checkOut = 'Check-out must be after check-in.';
    else if (!errors.checkIn && dates.nights(checkIn, checkOut) > cfg.rules.maxNights) errors.checkOut = 'Stays are limited to ' + cfg.rules.maxNights + ' nights.';
    return errors;
  }

  /* ---------------- Persistence ---------------- */
  var storageOk = true;
  var loadNotice = null;

  function readRaw(key) {
    try { return window.localStorage.getItem(key); } catch (e) { storageOk = false; return null; }
  }
  function writeRaw(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { storageOk = false; return false; }
  }

  /** A stored record must have these fields with sane values, or it is dropped. */
  function isValidBooking(b) {
    return b && typeof b === 'object' &&
      typeof b.ref === 'string' && unit(b.unitId) && roomType(b.typeId) &&
      dates.parse(b.checkIn) && dates.parse(b.checkOut) && b.checkOut > b.checkIn &&
      STATUSES.indexOf(b.status) !== -1 &&
      b.guest && typeof b.guest.name === 'string' &&
      b.totals && typeof b.totals.total === 'number';
  }

  var cache = null;
  var SAMPLES_CLEARED_KEY = 'casaAlma.samples.v2';
  var SAMPLE_REVENUE_KEY = 'casaAlma.revenueSample.v1', REVENUE_INIT_KEY = 'casaAlma.revenueSample.init';
  function load() {
    if (cache) return cache;
    var raw = readRaw(STORAGE_KEY);
    if (raw === null) {
      // First visit: start with the sample bookings (admins can clear them from the dashboard).
      cache = CA.seed.create();
      writeSampleRevenue();
      writeRaw(SAMPLES_CLEARED_KEY, '1'); writeRaw(REVENUE_INIT_KEY, '1');
      save();
      return cache;
    }
    try {
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('not an array');
      cache = parsed.filter(isValidBooking);
      if (cache.length !== parsed.length) {
        loadNotice = (parsed.length - cache.length) + ' saved record(s) were damaged and skipped.';
        save();
      }
      // Swap sample bookings from earlier versions for the current set, once per browser.
      // Bookings people made themselves stay. After that, Clear all bookings / Load sample bookings decide.
      if (readRaw(SAMPLES_CLEARED_KEY) === null) {
        // Never let a sample land on a room someone already booked for those nights.
        var kept = cache.filter(function (b) { return !b.demo; });
        var keptActive = kept.filter(function (b) { return b.status !== 'cancelled'; });
        cache = kept.concat(CA.seed.create().filter(function (s) {
          return s.status === 'cancelled' || !keptActive.some(function (b) { return b.unitId === s.unitId && overlaps(s.checkIn, s.checkOut, b.checkIn, b.checkOut); });
        }));
        writeSampleRevenue();
        writeRaw(SAMPLES_CLEARED_KEY, '1');
        save();
      }
      // Browsers that already had the current samples get the sample revenue history once.
      if (readRaw(REVENUE_INIT_KEY) === null) {
        if (cache.some(function (b) { return b.demo; })) writeSampleRevenue();
        writeRaw(REVENUE_INIT_KEY, '1');
      }
    } catch (e) {
      // Keep a copy of the unreadable data, then start fresh so the page still works.
      writeRaw(STORAGE_KEY + '.corrupt', raw);
      cache = [];
      save();
      loadNotice = 'Saved booking data could not be read, so the bookings list was started fresh (a copy was kept).';
    }
    return cache;
  }
  function save() { writeRaw(STORAGE_KEY, JSON.stringify(cache)); }

  function all() { return load().slice(); }
  function byRef(ref) {
    ref = String(ref || '').trim().toUpperCase();
    return load().filter(function (b) { return b.ref === ref; })[0] || null;
  }

  function newRef() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var ref;
    do {
      var s = '';
      for (var i = 0; i < 5; i++) s += chars[Math.floor(Math.random() * chars.length)];
      ref = 'CA-' + dates.today().slice(2).replace(/-/g, '') + '-' + s;
    } while (byRef(ref));
    return ref;
  }

  /* ---------------- Availability ---------------- */
  function overlaps(aIn, aOut, bIn, bOut) { return aIn < bOut && bIn < aOut; }

  /** Units of a type that are free for every night in [checkIn, checkOut). */
  function freeUnits(typeId, checkIn, checkOut, excludeRef) {
    var t = roomType(typeId);
    if (!t) return [];
    var active = load().filter(function (b) { return b.status !== 'cancelled' && b.ref !== excludeRef; });
    return t.units.filter(function (u) {
      return !active.some(function (b) { return b.unitId === u.id && overlaps(checkIn, checkOut, b.checkIn, b.checkOut); });
    });
  }
  function isUnitFree(unitId, checkIn, checkOut, excludeRef) {
    var u = unit(unitId);
    return !!u && freeUnits(u.typeId, checkIn, checkOut, excludeRef).some(function (f) { return f.id === unitId; });
  }
  function availability(checkIn, checkOut) {
    var map = {};
    cfg.roomTypes.forEach(function (t) {
      var free = freeUnits(t.id, checkIn, checkOut);
      map[t.id] = { free: free.length, total: t.units.length, units: free };
    });
    return map;
  }

  /* ---------------- Create / update ---------------- */
  /**
   * Creates a booking. Re-checks availability at the moment of saving so two
   * tabs can't book the same unit. Returns { ok, booking } or { ok:false, error }.
   */
  function create(data) {
    cache = null; load(); // re-read in case another tab saved meanwhile
    var stayErrors = validateStay(data.checkIn, data.checkOut, { allowPast: data.source === 'walk-in' && data.checkIn === dates.today() });
    if (Object.keys(stayErrors).length) return { ok: false, error: stayErrors.checkIn || stayErrors.checkOut };
    var t = roomType(data.typeId);
    if (!t) return { ok: false, error: 'Please choose a room type.' };
    if (data.guests > t.maxGuests) return { ok: false, error: t.name + ' takes up to ' + t.maxGuests + ' guests (' + t.capacity + ' + 1 extra mattress).' };

    var unitId = data.unitId;
    if (unitId) {
      if (!isUnitFree(unitId, data.checkIn, data.checkOut)) return { ok: false, error: unit(unitId).label + ' is already booked for those dates.' };
    } else {
      var free = freeUnits(t.id, data.checkIn, data.checkOut);
      if (!free.length) return { ok: false, error: 'Sorry, the ' + t.name + ' was just booked for those dates. Please pick other dates or another room.' };
      unitId = free[0].id;
    }
    var q = quote(t.id, data.checkIn, data.checkOut, { guests: data.guests });
    var booking = {
      ref: newRef(),
      typeId: t.id,
      unitId: unitId,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      guests: Number(data.guests) || 1,
      guest: {
        name: data.guest.name.trim(),
        email: data.guest.email.trim(),
        phone: data.guest.phone.trim(),
        requests: (data.guest.requests || '').trim()
      },
      totals: q,
      payment: data.payment,
      status: 'confirmed',
      source: data.source || 'online',
      createdAt: new Date().toISOString(),
      history: [{ at: new Date().toISOString(), action: 'Booked (' + (data.source || 'online') + ')', by: data.by || 'Guest' }]
    };
    if (typeof data.amountPaid === 'number') booking.amountPaid = data.amountPaid;
    if (booking.payment && booking.payment.plan) booking.payment.status = statusFor(booking);
    cache.push(booking);
    save();
    return { ok: true, booking: booking };
  }

  function setStatus(ref, status, by) {
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    if (STATUSES.indexOf(status) === -1) return { ok: false, error: 'Unknown status.' };
    if (b.status === 'cancelled') return { ok: false, error: 'This booking is already cancelled.' };
    if (status === 'cancelled') return resolveCancel(ref, true, by);
    if (status === 'checked-in' && b.cancelRequest && b.cancelRequest.status === 'pending') return { ok: false, error: 'Resolve the cancellation request before checking in.' };
    if (status === 'checked-out' && paidOf(b) + 0.004 < b.totals.total) return { ok: false, error: 'Collect the balance of ' + money(b.totals.total - paidOf(b)) + ' before checking out.' };
    b.status = status;
    b.history = b.history || [];
    b.history.push({ at: new Date().toISOString(), action: 'Status → ' + status, by: by || 'Guest' });
    save();
    return { ok: true, booking: b };
  }

  /* ---------------- Paid-booking policy: cancellation & rebooking ---------------- */
  function round2p(n) { return Math.round(n * 100) / 100; }

  /** Penalty and refund if this booking were cancelled on `onDate` (default today). */
  function penaltyFor(b, now) {
    now = now || new Date();
    var days = d8(dates.toISO(now), b.checkIn);
    var paid = paidOf(b), plan = planOf(b), late = isLate(b, now);
    var base = { daysBefore: Math.max(0, days), late: late, plan: plan, deadline: cancelDeadline(b).toISOString() };
    if (plan === 'deposit') {
      var keep = late ? round2p(Math.min(paid, depositOf(b))) : 0;
      return extend(base, { rate: b.totals.total ? keep / b.totals.total : 0, fee: keep, refund: round2p(paid - keep),
        label: late ? 'Deposit forfeited (less than ' + hoursCut() + ' hours before check-in)' : 'Free cancellation (' + hoursCut() + '+ hours before check-in)' });
    }
    if (plan === 'guarantee') {
      var gfee = late ? guaranteeFee(b) : 0;
      return extend(base, { rate: b.totals.total ? gfee / b.totals.total : 0, fee: gfee, refund: paid, charge: gfee > 0,
        label: late ? 'Late cancellation penalty charged to card on file' : 'Free cancellation (' + hoursCut() + '+ hours before check-in)' });
    }
    var tiers = cfg.policy.cancellationTiers;
    var tier = tiers.filter(function (t) { return days >= t.minDaysBefore; })[0] || tiers[tiers.length - 1];
    var fee = round2p(Math.min(paid, b.totals.total) * tier.rate);
    return extend(base, { rate: tier.rate, label: 'Cancellation fee (' + Math.round(tier.rate * 100) + '%, ' + tier.label.toLowerCase() + ')', fee: fee, refund: round2p(paid - fee) });
  }
  function extend(a, b) { Object.keys(b).forEach(function (k) { a[k] = b[k]; }); return a; }

  /* ---------------- Payment plans: pay in full, card guarantee, 30% deposit ---------------- */
  function hoursCut() { return cfg.policy.payOnSite.lateCancelHours; }
  /** 'full' | 'guarantee' | 'deposit' | 'site' (walk-in paying at the desk). Older records are mapped. */
  function planOf(b) {
    var p = b.payment || {};
    if (p.plan) return p.plan;
    return p.status === 'PAY ON ARRIVAL' ? 'site' : 'full';
  }
  /** Check-in moment (date + check-in time) as a Date. */
  function checkInAt(b) {
    var m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(cfg.property.checkInTime) || [0, 14, 0];
    var h = Number(m[1]) % 12 + (m[3] && m[3].toUpperCase() === 'PM' ? 12 : 0);
    var at = dates.parse(b.checkIn);
    at.setHours(h, Number(m[2]), 0, 0);
    return at;
  }
  function cancelDeadline(b) { return new Date(checkInAt(b).getTime() - hoursCut() * 3600000); }
  function isLate(b, now) { return (now || new Date()).getTime() >= cancelDeadline(b).getTime(); }
  function isNoShow(b, now) { return b.status === 'confirmed' && (now || new Date()).getTime() >= checkInAt(b).getTime(); }
  function formatDateTime(dt) {
    var h = dt.getHours(), mm = String(dt.getMinutes()).padStart(2, '0');
    return dates.format(dates.toISO(dt), { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + ', ' + ((h % 12) || 12) + ':' + mm + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function depositOf(b) {
    var p = b.payment || {};
    return typeof p.depositAmount === 'number' ? p.depositAmount : round2p(b.totals.total * cfg.policy.payOnSite.depositRate);
  }
  /** Card-guarantee penalty: 1 night's charges or 50% of the stay, whichever is lower. */
  function guaranteeFee(b) {
    var ps = cfg.policy.payOnSite, q = b.totals;
    var perNight = q.total / Math.max(1, q.nights);
    return round2p(Math.min(perNight * ps.guaranteeFeeNights, q.total * ps.guaranteeFeeMaxRate));
  }
  /** Amount due today and on site for a plan, before booking. */
  function planSplit(plan, total) {
    var today = plan === 'full' ? total : plan === 'deposit' ? round2p(total * cfg.policy.payOnSite.depositRate) : 0;
    return { today: today, onSite: round2p(total - today) };
  }
  function balanceOf(b) { return Math.max(0, round2p(b.totals.total - paidOf(b))); }
  /** Stored status code for an active booking. */
  function statusFor(b) {
    var paid = paidOf(b), plan = planOf(b);
    if (paid + 0.004 >= b.totals.total) return 'PAID IN FULL';
    if (plan === 'guarantee' && paid === 0) return 'CARD GUARANTEED';
    if (plan === 'deposit' && paid > 0) return 'DEPOSIT PAID';
    if (plan === 'site' && paid === 0) return 'PAY ON ARRIVAL';
    return 'BALANCE DUE';
  }
  /**
   * Display state for badges and receipts:
   * { code, badge (short, for tables), label (long, for receipts), stamp, tone: ok|info|warn|danger|muted }
   */
  function payState(b) {
    var p = b.payment || {}, code = p.status || 'UNPAID';
    if (code === 'PAID') code = 'PAID IN FULL';
    var total = b.totals.total, bal = balanceOf(b), pctDue = total ? Math.round(bal / total * 100) : 0;
    if (b.status === 'cancelled') {
      var map = {
        'FEE CHARGED': ['FEE CHARGED', 'CANCELLED — CANCELLATION FEE CHARGED', 'danger'],
        'FEE DUE': ['FEE DUE', 'CANCELLED — CANCELLATION FEE DUE', 'warn'],
        'DEPOSIT FORFEITED': ['DEPOSIT FORFEITED', 'CANCELLED — DEPOSIT FORFEITED', 'danger'],
        'NO CHARGE': ['NO CHARGE', 'CANCELLED — NO CHARGE', 'muted'],
        'REFUNDED': ['REFUNDED', 'CANCELLED — REFUNDED IN FULL', 'muted'],
        'PARTIALLY REFUNDED': ['PARTIALLY REFUNDED', 'CANCELLED — PARTIALLY REFUNDED', 'muted']
      }[code] || ['CANCELLED', 'CANCELLED', 'muted'];
      return { code: code, badge: map[0], label: map[1], stamp: 'CANCELLED', tone: map[2] };
    }
    if (code === 'PAID IN FULL') return { code: code, badge: 'PAID IN FULL', label: 'PAID IN FULL', stamp: 'PAID IN FULL', tone: 'ok' };
    if (code === 'DEPOSIT PAID') return { code: code, badge: 'DEPOSIT PAID (' + pctDue + '% DUE)', label: 'PARTIALLY PAID — DEPOSIT CONFIRMED', stamp: 'DEPOSIT PAID', tone: 'info' };
    if (code === 'CARD GUARANTEED') return { code: code, badge: 'CARD GUARANTEED (' + pctDue + '% DUE)', label: 'CONFIRMED — CARD GUARANTEED (Balance Due on Arrival)', stamp: 'CARD GUARANTEED', tone: 'warn' };
    if (code === 'PAY ON ARRIVAL') return { code: code, badge: 'DUE AT DESK (' + pctDue + '% DUE)', label: 'CONFIRMED — PAYMENT DUE AT THE FRONT DESK', stamp: 'DUE ON ARRIVAL', tone: 'warn' };
    return { code: 'BALANCE DUE', badge: 'BALANCE DUE (' + pctDue + '%)', label: 'BALANCE DUE', stamp: 'BALANCE DUE', tone: 'warn' };
  }
  var METHOD_NAMES = { card: 'Card', gcash: 'GCash', maya: 'Maya', bank: 'Bank transfer', cash: 'Cash' };
  function methodName(id) { return METHOD_NAMES[id] || id || 'Cash'; }
  /** "Card on file ending •••• 4242 (Visa)" or "GCash Ref #123456". */
  function guaranteeText(b) {
    var p = b.payment || {};
    if (p.method === 'card' && p.last4) return (planOf(b) === 'guarantee' ? 'Card on file ending •••• ' : (p.brand || 'Card') + ' ending •••• ') + p.last4 + (planOf(b) === 'guarantee' && p.brand ? ' (' + p.brand + ')' : '');
    if (p.reference) return methodName(p.method) + ' Ref #' + p.reference;
    return p.label || methodName(p.method);
  }
  function d8(a, b) { return dates.nights(a, b); }

  /** Guest asks to cancel a paid booking. The room stays held until an admin decides. */
  function requestCancel(ref, reason) {
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    if (b.status !== 'confirmed') return { ok: false, error: 'Only upcoming bookings can be cancelled.' };
    if (b.checkIn < dates.today()) return { ok: false, error: 'This stay has already started.' };
    if (b.cancelRequest && b.cancelRequest.status === 'pending') return { ok: false, error: 'A cancellation request is already pending.' };
    var p = penaltyFor(b);
    b.cancelRequest = { status: 'pending', at: new Date().toISOString(), reason: (reason || '').slice(0, 200), rate: p.rate, fee: p.fee, refund: p.refund, daysBefore: p.daysBefore, label: p.label, charge: !!p.charge, late: p.late };
    b.history = b.history || [];
    b.history.push({ at: new Date().toISOString(), action: 'Cancellation requested (' + p.label + (p.fee ? ', ' + money(p.fee) : '') + ')', by: 'Guest' });
    save();
    return { ok: true, booking: b };
  }

  /**
   * Admin decision on a cancellation (also used when an admin cancels directly).
   * approve=false declines a pending request. opts.waive refunds in full.
   */
  function resolveCancel(ref, approve, by, opts) {
    opts = opts || {};
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    if (!canProcessCancel(b)) return { ok: false, error: 'Staff can approve or decline guest cancellation requests. Only admins can cancel other bookings.' };
    if (opts.waive && !isAdminSession()) return { ok: false, error: 'Only admins can waive a cancellation fee.' };
    if (b.status !== 'confirmed') return { ok: false, error: 'Only bookings that have not checked in can be cancelled.' };
    b.history = b.history || [];
    if (!approve) {
      if (!b.cancelRequest || b.cancelRequest.status !== 'pending') return { ok: false, error: 'There is no pending request.' };
      b.cancelRequest.status = 'declined';
      b.cancelRequest.decidedAt = new Date().toISOString();
      b.cancelRequest.decidedBy = by;
      b.history.push({ at: new Date().toISOString(), action: 'Cancellation request declined', by: by });
      save();
      return { ok: true, booking: b };
    }
    // Penalty locks in at the time the guest asked (or now, if staff cancels directly).
    var cr0 = b.cancelRequest && b.cancelRequest.status === 'pending' ? b.cancelRequest : null;
    var p = cr0 ? { rate: cr0.rate, fee: cr0.fee, refund: cr0.refund, label: cr0.label, charge: cr0.charge } : penaltyFor(b);
    if (opts.waive) p = { rate: 0, fee: 0, refund: paidOf(b), label: 'Fee waived', charge: false };
    if (b.cancelRequest) { b.cancelRequest.status = 'approved'; b.cancelRequest.decidedAt = new Date().toISOString(); b.cancelRequest.decidedBy = by; }
    b.status = 'cancelled';
    b.cancelledAt = new Date().toISOString();
    var plan = planOf(b), paid = paidOf(b);
    b.refund = { rate: p.rate, fee: p.fee, amount: p.charge ? 0 : p.refund, at: b.cancelledAt, waived: !!opts.waive, label: p.label || '', feeDue: !!p.charge };
    if (b.payment) {
      if (p.charge) b.payment.status = 'FEE DUE';
      else if (paid === 0) b.payment.status = 'NO CHARGE';
      else if (plan === 'deposit' && p.fee > 0 && p.refund <= 0.004) b.payment.status = 'DEPOSIT FORFEITED';
      else b.payment.status = p.fee > 0 ? 'PARTIALLY REFUNDED' : 'REFUNDED';
    }
    b.history.push({ at: b.cancelledAt, action: p.charge ? 'Cancelled late · ' + money(p.fee) + ' penalty to charge to card' : 'Cancelled · refund ' + money(b.refund.amount) + (p.fee ? ' (' + (plan === 'deposit' ? 'deposit kept ' : 'fee ') + money(p.fee) + ')' : ''), by: by });
    save();
    return { ok: true, booking: b };
  }

  /** Can this paid booking still be moved to other dates? Returns { ok, reason }. */
  function canRebook(b) {
    var r = cfg.policy.rebook;
    if (!r.allowed) return { ok: false, reason: 'Rebooking isn’t offered.' };
    if (b.status !== 'confirmed') return { ok: false, reason: 'Only upcoming bookings can be rebooked.' };
    if (b.cancelRequest && b.cancelRequest.status === 'pending') return { ok: false, reason: 'A cancellation request is pending.' };
    if ((b.rebookCount || 0) >= r.maxTimes) return { ok: false, reason: 'This booking has already been rebooked.' };
    if (dates.nights(dates.today(), b.checkIn) < r.minDaysBefore) return { ok: false, reason: 'Rebooking closes ' + r.minDaysBefore + ' days before check-in.' };
    return { ok: true };
  }

  /** Move a paid booking to a new check-in date: same room type and number of nights, so the price is unchanged. */
  function rebook(ref, newCheckIn) {
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    var can = canRebook(b);
    if (!can.ok) return { ok: false, error: can.reason };
    var newOut = dates.addDays(newCheckIn, b.totals.nights);
    var errs = validateStay(newCheckIn, newOut);
    if (errs.checkIn || errs.checkOut) return { ok: false, error: errs.checkIn || errs.checkOut };
    if (newCheckIn === b.checkIn) return { ok: false, error: 'Pick dates different from your current stay.' };
    var free = freeUnits(b.typeId, newCheckIn, newOut, b.ref);
    if (!free.length) return { ok: false, error: 'The ' + roomType(b.typeId).name + ' isn’t free for those dates. Try other dates.' };
    var keep = free.filter(function (u) { return u.id === b.unitId; })[0] || free[0];
    var old = dates.formatRange(b.checkIn, b.checkOut);
    b.checkIn = newCheckIn; b.checkOut = newOut; b.unitId = keep.id;
    b.rebookCount = (b.rebookCount || 0) + 1;
    b.history = b.history || [];
    b.history.push({ at: new Date().toISOString(), action: 'Rebooked from ' + old + ' to ' + dates.formatRange(newCheckIn, newOut), by: 'Guest' });
    save();
    return { ok: true, booking: b };
  }

  /* ---------------- Staff edits: change room, change dates ---------------- */
  /** What the guest has actually paid so far (changes after staff edits). */
  function paidOf(b) { return typeof b.amountPaid === 'number' ? b.amountPaid : (b.payment && ['UNPAID', 'PAY ON ARRIVAL', 'CARD GUARANTEED'].indexOf(b.payment.status) === -1 ? b.totals.total : 0); }

  /** Units free for these dates (any type), ignoring this booking itself. */
  function freeUnitsAny(checkIn, checkOut, excludeRef) {
    var out = [];
    cfg.roomTypes.forEach(function (t) { freeUnits(t.id, checkIn, checkOut, excludeRef).forEach(function (u) { out.push({ id: u.id, label: u.label, nickname: u.nickname, typeId: t.id }); }); });
    return out;
  }

  /**
   * Preview a change without saving. Returns { ok, error, quote, paid, diff, unit, type }.
   * diff > 0 = balance due from guest, diff < 0 = refund to guest.
   */
  function previewChange(b, ch) {
    var u = unit(ch.unitId), t = u && roomType(u.typeId);
    if (!u) return { ok: false, error: 'Choose a room.' };
    var today = dates.today();
    if (!dates.parse(ch.checkIn) || !dates.parse(ch.checkOut)) return { ok: false, error: 'Choose both dates.' };
    if (ch.checkOut <= ch.checkIn) return { ok: false, error: 'Check-out must be after check-in.' };
    if (dates.nights(ch.checkIn, ch.checkOut) > cfg.rules.maxNights) return { ok: false, error: 'Stays are limited to ' + cfg.rules.maxNights + ' nights.' };
    if (b.status === 'checked-in') {
      if (ch.checkIn !== b.checkIn) return { ok: false, error: 'The guest is already checked in, so the check-in date can’t change.' };
      if (ch.checkOut <= today) return { ok: false, error: 'Check-out must be after today for a guest who is staying.' };
    } else if (ch.checkIn < today) {
      return { ok: false, error: 'Check-in can’t be in the past.' };
    }
    var guests = Number(ch.guests) || b.guests;
    if (guests > t.maxGuests) return { ok: false, error: t.name + ' takes up to ' + t.maxGuests + ' guests (' + t.capacity + ' + 1 extra mattress).' };
    if (!isUnitFree(u.id, ch.checkIn, ch.checkOut, b.ref)) return { ok: false, error: u.label + ' is booked for some of those nights.' };
    // Price lock: nights the guest already booked keep their original rate; only new nights use today's rates.
    var sameType = t.id === b.typeId;
    var q = quote(t.id, ch.checkIn, ch.checkOut, { guests: Math.max(1, guests - addonHeads(b)), lock: sameType ? lockedNights(b) : null, extraRate: sameType && typeof b.totals.extraRate === 'number' ? b.totals.extraRate : undefined, addons: b.totals.addons });
    if (sameType && ch.checkIn === b.checkIn && ch.checkOut === b.checkOut && guests === b.guests) q = b.totals;
    var paid = paidOf(b);
    return { ok: true, quote: q, paid: paid, diff: round2p(q.total - paid), unit: u, type: t, guests: guests };
  }

  /**
   * Apply a staff change. opts: { collected: bool, method: 'cash'|'card'|'gcash', note }
   * Records the change on the booking so the invoice shows the revised stay and charges.
   */
  function modify(ref, ch, by, opts) {
    opts = opts || {};
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    if (b.status !== 'confirmed' && b.status !== 'checked-in') return { ok: false, error: 'Only upcoming or current stays can be changed.' };
    var p = previewChange(b, ch);
    if (!p.ok) return p;
    if (ch.unitId === b.unitId && ch.checkIn === b.checkIn && ch.checkOut === b.checkOut && p.guests === b.guests) return { ok: false, error: 'Nothing has changed.' };

    var before = { unitId: b.unitId, typeId: b.typeId, checkIn: b.checkIn, checkOut: b.checkOut, total: b.totals.total };
    var paid = p.paid, now = new Date().toISOString();
    var adj = { at: now, by: by, note: (opts.note || '').slice(0, 200), from: before,
      to: { unitId: p.unit.id, typeId: p.type.id, checkIn: ch.checkIn, checkOut: ch.checkOut, total: p.quote.total }, diff: p.diff, settled: false };
    if (p.diff < 0) { paid = round2p(paid + p.diff); adj.settled = true; adj.settledText = 'Refunded ' + money(-p.diff); }
    else if (p.diff > 0 && opts.collected) { paid = round2p(paid + p.diff); adj.settled = true; adj.settledText = 'Collected ' + money(p.diff) + ' (' + (opts.method || 'cash') + ')'; }

    b.unitId = p.unit.id; b.typeId = p.type.id; b.checkIn = ch.checkIn; b.checkOut = ch.checkOut; b.guests = p.guests;
    b.totals = p.quote;
    b.amountPaid = paid;
    if (b.payment) b.payment.status = statusFor(b);
    b.adjustments = (b.adjustments || []).concat([adj]);
    b.history = b.history || [];
    var what = [];
    if (before.unitId !== b.unitId) what.push(unit(before.unitId).label + ' → ' + unit(b.unitId).label);
    if (before.checkIn !== b.checkIn || before.checkOut !== b.checkOut) what.push(dates.formatRange(before.checkIn, before.checkOut) + ' → ' + dates.formatRange(b.checkIn, b.checkOut));
    if (!what.length) what.push('guest count');
    b.history.push({ at: now, action: 'Edited: ' + what.join('; ') + (p.diff ? ' (' + (p.diff > 0 ? 'balance ' : 'refund ') + money(Math.abs(p.diff)) + ')' : ''), by: by });
    save();
    return { ok: true, booking: b, diff: p.diff };
  }

  /**
   * Staff adds extra guests (and the extra mattress) to an in-house stay. Charged per head per night
   * from `from` to check-out, plus service charge and VAT, and left as a balance to collect before check-out.
   */
  function previewAddon(b, heads, from) {
    var t = roomType(b.typeId);
    heads = Math.round(Number(heads));
    var room = t.maxGuests - b.guests;
    if (b.status !== 'checked-in') return { ok: false, error: 'Add extra guests here only after check-in. For upcoming stays, edit the guest count.' };
    if (room <= 0) return { ok: false, error: t.name + ' is already at its maximum of ' + t.maxGuests + ' guests (1 extra mattress per room).' };
    if (!(heads >= 1 && heads <= room)) return { ok: false, error: 'You can add up to ' + room + ' more guest' + (room > 1 ? 's' : '') + ' to this room.' };
    if (!dates.parse(from) || from < b.checkIn || from >= b.checkOut) return { ok: false, error: 'Choose a start night between ' + dates.format(b.checkIn) + ' and ' + dates.format(dates.addDays(b.checkOut, -1)) + '.' };
    var existing = Math.max(0, (b.totals.extraGuests || 0)) + addonHeads(b);
    var rate = typeof b.totals.extraRate === 'number' ? b.totals.extraRate : cfg.fees.extraGuestRate;
    var addon = { id: 'x_' + Date.now().toString(36), heads: heads, from: from, rate: rate, mattress: existing === 0 };
    var q = withAddons(b.totals, (b.totals.addons || []).concat([addon]), b.checkIn, b.checkOut);
    return { ok: true, addon: addon, quote: q, line: q.addons[q.addons.length - 1], diff: round2p(q.total - b.totals.total), balance: round2p(q.total - paidOf(b)) };
  }
  function addExtraGuests(ref, heads, from, by) {
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    var p = previewAddon(b, heads, from);
    if (!p.ok) return p;
    var now = new Date().toISOString();
    p.addon.at = now; p.addon.by = by;
    b.totals = withAddons(b.totals, (b.totals.addons || []).concat([p.addon]), b.checkIn, b.checkOut);
    b.guests += p.addon.heads;
    if (b.payment) b.payment.status = statusFor(b);
    b.history = b.history || [];
    b.history.push({ at: now, action: 'Added ' + p.addon.heads + ' extra guest' + (p.addon.heads > 1 ? 's' : '') + (p.addon.mattress ? ' + 1 extra mattress' : '') + ' from ' + dates.format(p.line.from) + ' (' + p.line.nights + ' night' + (p.line.nights > 1 ? 's' : '') + '): +' + money(p.diff) + ' incl. service and VAT', by: by });
    save();
    return { ok: true, booking: b, diff: p.diff, line: p.line };
  }

  /** Staff records a balance payment for a booking with BALANCE DUE. */
  function collectBalance(ref, method, by, opts) {
    opts = opts || {};
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    if (b.status === 'cancelled' || b.status === 'checked-out') return { ok: false, error: 'This booking is closed.' };
    var due = round2p(b.totals.total - paidOf(b));
    if (due <= 0) return { ok: false, error: 'Nothing is owed on this booking.' };
    var label = (CA.config.paymentMethods.filter(function (m) { return m.id === method; })[0] || {}).label || method;
    b.amountPaid = b.totals.total;
    if (b.payment.status === 'PAY ON ARRIVAL') { b.payment.method = method; b.payment.label = label; }
    b.payment.collected = (b.payment.collected || []).concat([{ amount: due, method: method, label: label, reference: (opts.reference || '').slice(0, 40), at: new Date().toISOString(), by: by }]);
    b.payment.status = 'PAID IN FULL';
    b.payment.paidAt = new Date().toISOString();
    (b.adjustments || []).forEach(function (a) { if (!a.settled && a.diff > 0) { a.settled = true; a.settledText = 'Collected ' + money(a.diff) + ' (' + method + ')'; } });
    b.history.push({ at: new Date().toISOString(), action: money(due) + ' collected (' + ((CA.config.paymentMethods.filter(function (m) { return m.id === method; })[0] || {}).label || method) + ')', by: by });
    save();
    return { ok: true, booking: b, amount: due };
  }

  /**
   * Card guarantee only: charge the late-cancellation / no-show penalty to the vaulted card token.
   * Works on an upcoming booking past the free-cancellation deadline (cancels it) or on a
   * late-cancelled booking whose fee is still due.
   */
  function chargeCancellationFee(ref, by) {
    cache = null; load();
    var b = byRef(ref);
    if (!b) return { ok: false, error: 'Booking not found.' };
    // Admins and front-desk staff (chargeFee permission) can charge late-cancellation / no-show penalties.
    var sess = session.get(), perm = sess && cfg.permissions[sess.role];
    if (!(perm && perm.chargeFee) && !(b.status === 'confirmed' && canProcessCancel(b))) return { ok: false, error: 'Your role can’t charge cancellation fees.' };
    if (planOf(b) !== 'guarantee' || !b.payment.token) return { ok: false, error: 'Only card-guaranteed bookings have a card on file to charge.' };
    var now = new Date(), fee, reason;
    b.history = b.history || [];
    if (b.status === 'cancelled') {
      if (!b.refund || !b.refund.feeDue) return { ok: false, error: 'No cancellation fee is due on this booking.' };
      fee = b.refund.fee; reason = 'Late cancellation';
    } else if (b.status === 'confirmed') {
      if (!isLate(b, now)) return { ok: false, error: 'Free cancellation is open until ' + formatDateTime(cancelDeadline(b)) + '. No fee can be charged yet.' };
      fee = guaranteeFee(b);
      var noShow = isNoShow(b, now);
      reason = noShow ? 'No-show' : 'Late cancellation';
      if (b.cancelRequest && b.cancelRequest.status === 'pending') { b.cancelRequest.status = 'approved'; b.cancelRequest.decidedAt = now.toISOString(); b.cancelRequest.decidedBy = by; }
      b.status = 'cancelled';
      b.cancelledAt = now.toISOString();
      b.noShow = noShow;
      b.refund = { rate: fee / b.totals.total, fee: fee, amount: 0, at: b.cancelledAt, waived: false, label: reason + ' penalty' };
    } else {
      return { ok: false, error: 'This guest has already checked in.' };
    }
    b.refund.feeDue = false;
    b.feeCharge = { amount: fee, reason: reason, at: now.toISOString(), token: b.payment.token, last4: b.payment.last4, brand: b.payment.brand,
      chargeId: 'ch_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), by: by };
    b.amountPaid = fee;
    b.payment.status = 'FEE CHARGED';
    b.history.push({ at: now.toISOString(), action: reason + ' fee ' + money(fee) + ' charged to card •••• ' + b.payment.last4 + ' (simulated)', by: by });
    save();
    return { ok: true, booking: b, amount: fee, reason: reason };
  }

  /** Replace all bookings with the sample bookings (for practice). */
  function resetDemo() {
    if (!isAdminSession()) return { ok: false, error: 'Only admins can replace the booking list.' };
    cache = CA.seed.create(); save();
    writeSampleRevenue();
    return { ok: true, count: cache.length };
  }
  /** Admin: delete every booking in this browser so the site starts from scratch. */
  function clearAll() {
    if (!isAdminSession()) return { ok: false, error: 'Only admins can clear bookings.' };
    cache = null; var n = load().length;
    cache = []; save();
    try { localStorage.removeItem(SAMPLE_REVENUE_KEY); } catch (e) {}
    try { sessionStorage.removeItem(VERIFIED_KEY); } catch (e) {}
    return { ok: true, count: n };
  }

  /* ---------------- Revenue (admin) ----------------
     Earned per booking, by check-in month: active stays count their full stay total
     (including any balance still due); cancelled stays count only what was kept
     (cancellation fee, forfeited deposit or card charge). Months before the sample
     bookings can carry illustrative "sample history" figures, removed by Clear all bookings. */
  function writeSampleRevenue() { writeRaw(SAMPLE_REVENUE_KEY, JSON.stringify(CA.seed.revenueHistory())); }
  function sampleRevenue() { try { var r = JSON.parse(readRaw(SAMPLE_REVENUE_KEY)); return r && typeof r === 'object' ? r : {}; } catch (e) { return {}; } }
  function earnedOf(b) {
    if (b.status !== 'cancelled') return b.totals.total;
    if (b.feeCharge) return b.feeCharge.amount;
    return Math.max(0, round2p(paidOf(b) - (b.refund ? b.refund.amount || 0 : 0)));
  }
  /** Last n months (oldest first, current month last): [{ month: 'YYYY-MM', bookings, sample, total, count }]. */
  function revenueByMonth(n) {
    n = n || 12;
    var now = dates.today(), y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)) - 1, out = [];
    for (var i = n - 1; i >= 0; i--) {
      var dt = new Date(y, m - i, 1);
      out.push({ month: dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'), bookings: 0, sample: 0, total: 0, count: 0 });
    }
    var idx = {}; out.forEach(function (r, i) { idx[r.month] = i; });
    load().forEach(function (b) {
      var k = idx[b.checkIn.slice(0, 7)]; if (k === undefined) return;
      out[k].bookings = round2p(out[k].bookings + earnedOf(b));
      if (b.status !== 'cancelled') out[k].count++;
    });
    var s = sampleRevenue();
    out.forEach(function (r) { r.sample = Number(s[r.month]) || 0; r.total = round2p(r.bookings + r.sample); });
    return out;
  }

  /** Audit: pairs of active bookings that share a room for at least one night (should always be empty). */
  function conflicts() {
    var a = load().filter(function (b) { return b.status !== 'cancelled'; }), out = [];
    for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) {
      if (a[i].unitId === a[j].unitId && overlaps(a[i].checkIn, a[i].checkOut, a[j].checkIn, a[j].checkOut)) out.push([a[i].ref, a[j].ref]);
    }
    return out;
  }

  function exportJSON() { return JSON.stringify(load(), null, 2); }

  /* ---------------- Receipt access (guest privacy) ----------------
     A guest only sees a receipt they just paid for or verified with the
     booking email in this tab. Staff who are signed in can see all. */
  var VERIFIED_KEY = 'casaAlma.verified';
  var verified = {
    list: function () { try { return JSON.parse(sessionStorage.getItem(VERIFIED_KEY)) || []; } catch (e) { return []; } },
    add: function (ref) { var l = verified.list(); if (l.indexOf(ref) === -1) l.push(ref); try { sessionStorage.setItem(VERIFIED_KEY, JSON.stringify(l)); } catch (e) { /* ignore */ } },
    has: function (ref) { return verified.list().indexOf(ref) !== -1; }
  };
  /** Returns the booking only when ref + email match (case-insensitive email). */
  function verify(ref, email) {
    var b = byRef(ref);
    if (!b || !b.guest.email || b.guest.email.toLowerCase() !== String(email || '').trim().toLowerCase()) return null;
    verified.add(b.ref);
    return b;
  }

  /* ---------------- Staff accounts ----------------
     Built-in demo accounts come from config; admins can add more, saved in
     localStorage. PROTOTYPE ONLY: passwords are kept in the browser. */
  var USERS_KEY = 'casaAlma.users.v1';
  var REMOVED_KEY = 'casaAlma.users.removed.v1'; // built-in demo accounts an admin removed
  function removedBuiltIns() {
    try { var l = JSON.parse(readRaw(REMOVED_KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; }
  }
  var users = {
    added: function () {
      try {
        var l = JSON.parse(readRaw(USERS_KEY));
        if (!Array.isArray(l)) return [];
        // Copies of the built-in accounts saved under their old display names get the new names.
        var RENAMED = { 'Alma Reyes': 'Alma Chan', 'Jun Santos': 'Marigold Santos' };
        return l.filter(function (u) { return u && u.username && u.password && (u.role === 'admin' || u.role === 'staff'); })
          .map(function (u) { if (RENAMED[u.name] && (u.username === 'admin' || u.username === 'staff')) u.name = RENAMED[u.name]; return u; });
      } catch (e) { return []; }
    },
    all: function () {
      var gone = removedBuiltIns(), added = users.added();
      var addedNames = added.map(function (u) { return u.username; });
      return cfg.demoAccounts
        .filter(function (a) { return gone.indexOf(a.username) === -1 && addedNames.indexOf(a.username) === -1; })
        .map(function (a) { return Object.assign({ builtIn: true }, a); })
        .concat(added);
    },
    /** Checks before removing an account. Returns null when allowed, or a reason. */
    canRemove: function (username, byUsername) {
      var u = users.find(username);
      if (!u) return 'That account no longer exists.';
      if (u.username === byUsername) return 'You can’t remove your own account while signed in.';
      if (u.role === 'admin' && users.all().filter(function (x) { return x.role === 'admin'; }).length <= 1) return 'Keep at least one admin account.';
      return null;
    },
    find: function (username) {
      username = String(username || '').trim().toLowerCase();
      return users.all().filter(function (u) { return u.username === username; })[0] || null;
    },
    authenticate: function (username, password) {
      var u = users.find(username);
      return u && u.password === password && !u.disabled ? u : null;
    },
    add: function (data, by) {
      var username = String(data.username || '').trim().toLowerCase();
      if (users.find(username)) return { ok: false, field: 'nu-user', error: 'That username is already taken.' };
      var list = users.added();
      var u = { username: username, password: data.password, name: data.name.trim(), title: data.title.trim() || (data.role === 'admin' ? 'Administrator' : 'Front Desk'), role: data.role, createdAt: new Date().toISOString(), createdBy: by };
      list.push(u);
      writeRaw(USERS_KEY, JSON.stringify(list));
      return { ok: true, user: u };
    },
    remove: function (username, byUsername) {
      var why = users.canRemove(username, byUsername);
      if (why) return { ok: false, error: why };
      var list = users.added().filter(function (u) { return u.username !== username; });
      writeRaw(USERS_KEY, JSON.stringify(list));
      if (cfg.demoAccounts.some(function (a) { return a.username === username; })) {
        var gone = removedBuiltIns();
        if (gone.indexOf(username) === -1) gone.push(username);
        writeRaw(REMOVED_KEY, JSON.stringify(gone));
      }
      return { ok: true };
    },
    /** Remove every staff-role account (admins are kept). Returns how many were removed. */
    removeAllStaff: function (byUsername) {
      var staff = users.all().filter(function (u) { return u.role === 'staff' && u.username !== byUsername; });
      staff.forEach(function (u) { users.remove(u.username, byUsername); });
      return { ok: true, count: staff.length };
    },
    /** Bring back the built-in demo accounts (admin / staff) with their demo passwords. */
    restoreDemo: function () {
      var names = cfg.demoAccounts.map(function (a) { return a.username; });
      writeRaw(REMOVED_KEY, JSON.stringify([]));
      writeRaw(USERS_KEY, JSON.stringify(users.added().filter(function (u) { return names.indexOf(u.username) === -1; })));
      return { ok: true };
    },
    removedDemoCount: function () {
      var all = users.all().map(function (u) { return u.username + ':' + (u.builtIn ? 1 : 0); });
      return cfg.demoAccounts.filter(function (a) { return all.indexOf(a.username + ':1') === -1; }).length;
    },
    resetPassword: function (username, password) {
      var list = users.added();
      var u = list.filter(function (x) { return x.username === username; })[0];
      if (!u) {
        // A built-in demo account: keep a changed copy so the demo password stops working.
        var b = cfg.demoAccounts.filter(function (a) { return a.username === username; })[0];
        if (!b) return { ok: false, error: 'Account not found.' };
        u = { username: b.username, password: password, name: b.name, title: b.title, role: b.role, createdAt: new Date().toISOString(), createdBy: 'Demo account (password changed)' };
        list.push(u);
      } else {
        u.password = password;
      }
      writeRaw(USERS_KEY, JSON.stringify(list));
      return { ok: true };
    }
  };

  /* ---------------- Staff session ---------------- */
  var session = {
    get: function () {
      try {
        var s = JSON.parse(readRaw(SESSION_KEY));
        if (!(s && s.username && s.role)) return null;
        var u = users.find(s.username);
        if (u) { s.name = u.name; s.title = u.title; } // picks up renamed accounts without signing in again
        return s;
      } catch (e) { return null; }
    },
    set: function (acct) { writeRaw(SESSION_KEY, JSON.stringify({ username: acct.username, role: acct.role, name: acct.name, title: acct.title, at: Date.now() })); },
    clear: function () { try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } }
  };


  /* ---------------- Rates & seasonal pricing (admin and staff) ---------------- */
  var rates = (function () {
    function who() { var s = session.get(); return s && users.find(s.username) ? s : null; }
    function canEdit() { var s = who(); return !!(s && cfg.permissions[s.role] && cfg.permissions[s.role].manageRates); }
    function write(r) {
      if (!writeRaw(RATES_KEY, JSON.stringify(r))) return { ok: false, error: 'Couldn’t save: browser storage is full or blocked.' };
      applyRates();
      return { ok: true };
    }
    function log(r, entry) {
      var s = who();
      entry.at = new Date().toISOString();
      entry.by = s ? s.name + ' (' + (s.role === 'admin' ? 'Admin' : 'Staff') + ')' : 'Unknown';
      r.log = [entry].concat(r.log || []).slice(0, 100);
    }
    function validRate(v) { return isFinite(v) && v >= 100 && v <= 100000; }
    return {
      base: function (typeId) { return roomType(typeId).price; },
      rules: function () { return (readRates().rules || []).slice(); },
      log: function () { return (readRates().log || []).slice(); },
      setBase: function (typeId, value) {
        if (!canEdit()) return { ok: false, error: 'Your role can’t change rates.' };
        var t = roomType(typeId); if (!t) return { ok: false, error: 'Unknown room type.' };
        value = Math.round(Number(value));
        if (!validRate(value)) return { ok: false, error: 'Enter a nightly rate between ₱100 and ₱100,000.' };
        var old = t.price;
        if (value === old) return { ok: false, error: 'That’s already the current rate.' };
        var r = readRates(); r.base = r.base || {};
        if (value === t.defaultPrice) delete r.base[typeId]; else r.base[typeId] = value;
        log(r, { kind: 'base', typeId: typeId, room: t.name, from: old, to: value, note: value === t.defaultPrice ? 'Reset to default base rate' : 'Base rate changed' });
        return write(r);
      },
      addRule: function (data) {
        if (!canEdit()) return { ok: false, error: 'Your role can’t change rates.' };
        var e = {};
        var name = String(data.name || '').trim();
        if (name.length < 2) e.name = 'Give the season a name.';
        if (!dates.parse(data.start)) e.start = 'Choose a start date.';
        if (!dates.parse(data.end)) e.end = 'Choose an end date.';
        else if (data.start && data.end < data.start) e.end = 'End date must be on or after the start date.';
        else if (data.start && dates.nights(data.start, data.end) > 366) e.end = 'Keep a season to one year or less.';
        if (data.typeId !== 'all' && !roomType(data.typeId)) e.typeId = 'Choose a room type.';
        var v = Number(data.value);
        if (data.mode === 'percent') { if (!isFinite(v) || v === 0 || v < -90 || v > 300) e.value = 'Use a change between −90% and +300% (not 0).'; }
        else if (!validRate(v)) e.value = 'Enter a nightly rate between ₱100 and ₱100,000.';
        if (Object.keys(e).length) return { ok: false, errors: e };
        var r = readRates();
        var rule = { id: 'r_' + Date.now().toString(36), name: name.slice(0, 60), start: data.start, end: data.end, typeId: data.typeId, mode: data.mode === 'percent' ? 'percent' : 'fixed', value: data.mode === 'percent' ? v : Math.round(v), tag: data.tag || 'auto' };
        r.rules = [rule].concat(r.rules || []);
        log(r, { kind: 'rule', typeId: rule.typeId, room: rule.typeId === 'all' ? 'All rooms' : roomType(rule.typeId).name, from: null, to: rule.mode === 'percent' ? (v > 0 ? '+' : '') + v + '%' : rule.value, note: 'Added season "' + rule.name + '" (' + rule.start + ' to ' + rule.end + ')' });
        return write(r);
      },
      removeRule: function (id) {
        if (!canEdit()) return { ok: false, error: 'Your role can’t change rates.' };
        var r = readRates(); var rule = (r.rules || []).filter(function (x) { return x.id === id; })[0];
        if (!rule) return { ok: false, error: 'That rule no longer exists.' };
        r.rules = r.rules.filter(function (x) { return x.id !== id; });
        log(r, { kind: 'rule', typeId: rule.typeId, room: rule.typeId === 'all' ? 'All rooms' : roomType(rule.typeId).name, from: rule.mode === 'percent' ? (rule.value > 0 ? '+' : '') + rule.value + '%' : rule.value, to: null, note: 'Deleted season "' + rule.name + '"' });
        return write(r);
      },
      ruleRate: ruleRate, ruleTag: ruleTag
    };
  })();

  /* ---------------- Photos (admin media manager) ----------------
     Admin uploads and removals are saved in this browser and applied to
     CA.config.gallery and each room's photos before any page renders.
     Uploaded images are stored as compressed JPEG data URLs. */
  var MEDIA_KEY = 'casaAlma.media.v1';
  var media = (function () {
    var BASE = document.documentElement.getAttribute('data-base') || '';
    var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
    var DEFAULT_GALLERY = clone(cfg.gallery || []);
    var DEFAULT_ROOMS = {};
    cfg.roomTypes.forEach(function (t) { DEFAULT_ROOMS[t.id] = clone(t.photos); });
    var strip = function (p) { return p && p.indexOf('data:') !== 0 && BASE && p.indexOf(BASE) === 0 ? p.slice(BASE.length) : p; };
    var addBase = function (p) { return p && p.indexOf('data:') !== 0 ? BASE + p : p; };
    var newId = function () { return 'up_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

    function read() {
      try { var d = JSON.parse(readRaw(MEDIA_KEY)); return d && typeof d === 'object' ? d : {}; } catch (e) { return {}; }
    }
    function isAdmin() { var s = session.get(); return !!(s && s.role === 'admin' && users.find(s.username)); }
    function photoOut(p) { return { id: p.id || strip(p.full), full: addBase(p.full), thumb: addBase(p.thumb || p.full), uploaded: !!p.uploaded }; }
    function photoIn(p) { return { id: p.id || strip(p.full), full: strip(p.full), thumb: strip(p.thumb), uploaded: !!p.uploaded }; }

    function apply() {
      var d = read();
      if (Array.isArray(d.gallery)) {
        cfg.gallery = d.gallery.filter(function (g) { return g && g.full && g.category; }).map(function (g) {
          return { id: g.id, img: { full: addBase(g.full), thumb: addBase(g.thumb || g.full) }, category: g.category, caption: g.caption || '', uploaded: !!g.uploaded };
        });
      } else {
        cfg.gallery = DEFAULT_GALLERY.map(function (g) { return { id: strip(g.img.full), img: g.img, category: g.category, caption: g.caption, uploaded: false }; });
      }
      cfg.roomTypes.forEach(function (t) {
        var list = d.rooms && Array.isArray(d.rooms[t.id]) ? d.rooms[t.id].filter(function (p) { return p && p.full; }) : null;
        t.photos = (list && list.length ? list : DEFAULT_ROOMS[t.id]).map(photoOut);
      });
    }
    /** Save, or report that the browser's storage is full (nothing changes then). */
    function write(d) {
      var json = JSON.stringify(d);
      try { window.localStorage.setItem(MEDIA_KEY, json); }
      catch (e) { apply(); return { ok: false, error: 'Browser storage is full, so the photo wasn’t saved. Delete some uploaded photos, or use smaller images.' }; }
      apply();
      return { ok: true };
    }
    function guard() { return isAdmin() ? null : { ok: false, error: 'Only admins can change photos.' }; }
    function galleryState() {
      return cfg.gallery.map(function (g) { return { id: g.id, full: strip(g.img.full), thumb: strip(g.img.thumb), category: g.category, caption: g.caption, uploaded: !!g.uploaded }; });
    }
    function roomState(typeId) { return roomType(typeId).photos.map(photoIn); }

    return {
      apply: apply,
      gallery: function () { return cfg.gallery.slice(); },
      roomPhotos: function (typeId) { return roomType(typeId).photos.slice(); },
      addGallery: function (items) {
        var g = guard(); if (g) return g;
        var d = read(); var list = galleryState();
        items.forEach(function (it) { list.unshift({ id: newId(), full: it.full, thumb: it.thumb, category: it.category, caption: (it.caption || '').slice(0, 120), uploaded: true }); });
        d.gallery = list; return write(d);
      },
      updateGallery: function (id, fields) {
        var g = guard(); if (g) return g;
        var d = read(); var list = galleryState();
        list.forEach(function (it) { if (it.id === id) { if (fields.category) it.category = fields.category; if (typeof fields.caption === 'string') it.caption = fields.caption.slice(0, 120); } });
        d.gallery = list; return write(d);
      },
      removeGallery: function (id) {
        var g = guard(); if (g) return g;
        var d = read(); d.gallery = galleryState().filter(function (it) { return it.id !== id; }); return write(d);
      },
      resetGallery: function () {
        var g = guard(); if (g) return g;
        var d = read(); delete d.gallery; return write(d);
      },
      addRoomPhotos: function (typeId, items) {
        var g = guard(); if (g) return g;
        var d = read(); d.rooms = d.rooms || {};
        d.rooms[typeId] = roomState(typeId).concat(items.map(function (it) { return { id: newId(), full: it.full, thumb: it.thumb, uploaded: true }; }));
        return write(d);
      },
      replaceRoomPhoto: function (typeId, index, it) {
        var g = guard(); if (g) return g;
        var d = read(); d.rooms = d.rooms || {};
        var list = roomState(typeId);
        if (!list[index]) return { ok: false, error: 'Photo not found.' };
        list[index] = { id: newId(), full: it.full, thumb: it.thumb, uploaded: true };
        d.rooms[typeId] = list; return write(d);
      },
      removeRoomPhoto: function (typeId, index) {
        var g = guard(); if (g) return g;
        var list = roomState(typeId);
        if (list.length <= 1) return { ok: false, error: 'Each room needs at least one photo. Upload a new one first, or use Replace.' };
        list.splice(index, 1);
        var d = read(); d.rooms = d.rooms || {}; d.rooms[typeId] = list; return write(d);
      },
      makeCover: function (typeId, index) {
        var g = guard(); if (g) return g;
        var list = roomState(typeId);
        if (!list[index] || index === 0) return { ok: true };
        list.unshift(list.splice(index, 1)[0]);
        var d = read(); d.rooms = d.rooms || {}; d.rooms[typeId] = list; return write(d);
      },
      resetRoom: function (typeId) {
        var g = guard(); if (g) return g;
        var d = read(); if (d.rooms) delete d.rooms[typeId]; return write(d);
      },
      /** Approximate storage used by uploaded photos (bytes, UTF-16 counts as 2 per char in most browsers). */
      usage: function () {
        var raw = readRaw(MEDIA_KEY) || '';
        return { bytes: raw.length, limit: 5 * 1024 * 1024 };
      }
    };
  })();
  media.apply();
  applyRates();

  // Keep tabs in sync: another tab saving bookings invalidates our cache.
  window.addEventListener('storage', function (e) { if (e.key === STORAGE_KEY) cache = null; });

  CA.dates = dates;
  CA.money = money;
  CA.STATUSES = STATUSES;
  CA.store = {
    roomType: roomType, unit: unit, quote: quote, validateStay: validateStay,
    all: all, byRef: byRef, create: create, setStatus: setStatus,
    penaltyFor: penaltyFor, requestCancel: requestCancel, resolveCancel: resolveCancel,
    canRebook: canRebook, rebook: rebook, verified: verified, verify: verify, users: users, media: media, rates: rates, rateOn: rateOn,
    planOf: planOf, planSplit: planSplit, balanceOf: balanceOf, payState: payState, guaranteeText: guaranteeText, methodName: methodName,
    checkInAt: checkInAt, cancelDeadline: cancelDeadline, isLate: isLate, isNoShow: isNoShow, formatDateTime: formatDateTime,
    depositOf: depositOf, guaranteeFee: guaranteeFee, chargeCancellationFee: chargeCancellationFee,
    paidOf: paidOf, freeUnitsAny: freeUnitsAny, previewChange: previewChange, modify: modify, collectBalance: collectBalance, previewAddon: previewAddon, addExtraGuests: addExtraGuests,
    freeUnits: freeUnits, isUnitFree: isUnitFree, availability: availability, overlaps: overlaps,
    resetDemo: resetDemo, clearAll: clearAll, canProcessCancel: canProcessCancel, revenueByMonth: revenueByMonth, earnedOf: earnedOf, conflicts: conflicts, exportJSON: exportJSON, session: session,
    storageAvailable: function () { load(); return storageOk; },
    takeLoadNotice: function () { load(); var n = loadNotice; loadNotice = null; return n; }
  };
})();

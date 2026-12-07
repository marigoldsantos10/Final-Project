/* Booking flow: 1 dates & room -> 2 guest details -> 3 card payment -> receipt */
CA.page = function () {
  'use strict';
  var ui = CA.ui, c = CA.components, d = CA.dates, cfg = CA.config, store = CA.store;
  var DRAFT_KEY = 'casaAlma.draft';
  var q = ui.params();

  /* ---------- Draft (kept in sessionStorage so a refresh doesn't lose the form; never card data) ---------- */
  var draft = {};
  try { draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || {}; } catch (e) { draft = {}; }
  function saveDraft() { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) { /* ignore */ } }

  // URL parameters (from the rooms page) win over a saved draft.
  if (q.in) draft.checkIn = q.in;
  if (q.out) draft.checkOut = q.out;
  if (q.room && store.roomType(q.room)) draft.typeId = q.room;
  if (q.guests) draft.guests = Number(q.guests);
  draft.guest = draft.guest || {};

  var inEl = ui.$('#b-in'), outEl = ui.$('#b-out'), gEl = ui.$('#b-guests');
  c.guestOptions(gEl, c.maxCapacity(), draft.guests || 2);
  inEl.value = draft.checkIn && draft.checkIn >= d.today() ? draft.checkIn : d.addDays(d.today(), 1);
  outEl.value = draft.checkOut || '';
  c.linkDateInputs(inEl, outEl);
  ui.$$('.ci-time').forEach(function (e) { e.textContent = cfg.property.checkInTime; });
  ui.$$('.co-time').forEach(function (e) { e.textContent = cfg.property.checkOutTime; });

  /* ---------- Step navigation ---------- */
  var step = 1;
  function go(n, initial) {
    step = n;
    [1, 2, 3].forEach(function (i) { ui.$('#step-' + i).classList.toggle('hidden', i !== n); });
    ui.$$('#stepper li').forEach(function (li) {
      var s = Number(li.getAttribute('data-step'));
      li.classList.toggle('active', s === n);
      li.classList.toggle('done', s < n);
      if (s === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    if (typeof renderSummary === 'function' && draft) renderSummary();
    if (initial) return;
    var h = ui.$('#step-' + n + ' h2');
    window.scrollTo({ top: ui.$('#stepper').getBoundingClientRect().top + window.scrollY - 100, behavior: 'smooth' });
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  ui.$$('[data-back]').forEach(function (b) { b.addEventListener('click', function () { go(Number(b.getAttribute('data-back'))); }); });

  /* ---------- Step 1: dates & room ---------- */
  function renderRooms() {
    var stayErr = store.validateStay(inEl.value, outEl.value);
    var hasDates = !stayErr.checkIn && !stayErr.checkOut;
    var av = hasDates ? store.availability(inEl.value, outEl.value) : null;
    var guests = Number(gEl.value);
    ui.$('#room-options').innerHTML = cfg.roomTypes.map(function (t) {
      var a = av && av[t.id];
      var tooSmall = guests > t.maxGuests;
      var disabled = (a && a.free === 0) || tooSmall;
      var selected = draft.typeId === t.id && !disabled;
      return '<label class="room-option' + (selected ? ' selected' : '') + (disabled ? ' disabled' : '') + '">' +
        '<input type="radio" name="room" value="' + t.id + '"' + (selected ? ' checked' : '') + (disabled ? ' disabled' : '') + '>' +
        '<img src="' + t.photos[0].thumb + '" alt="">' +
        '<div><div class="opt-name">' + ui.esc(t.name) + '</div><div class="small muted">Fits ' + t.capacity + ' · max ' + t.maxGuests + ' with 1 extra mattress · ' + ui.esc(t.bed) + '</div>' +
        (guests > t.capacity && guests <= t.maxGuests ? '<div class="occ-note on mt-8">' + ui.icon('circle-plus') + '<span>' + ui.esc(c.mattressText(guests - t.capacity)) + '</span></div>' : '') +
        '<div class="mt-8">' + c.availBadge(a, guests, t) + '</div></div>' +
        '<div class="opt-side" style="text-align:right">' + c.priceHTML(t, hasDates ? inEl.value : null, hasDates ? outEl.value : null) + '</div>' +
      '</label>';
    }).join('');
    if (draft.typeId) {
      var still = ui.$('#room-options input[value="' + draft.typeId + '"]');
      if (!still || still.disabled) draft.typeId = null;
    }
    ui.$$('#room-options input').forEach(function (r) {
      r.addEventListener('change', function () {
        draft.typeId = r.value; saveDraft();
        ui.$$('.room-option').forEach(function (l) { l.classList.toggle('selected', l.contains(r)); });
        ui.setError('b-room', null);
        renderSummary();
      });
    });
    ui.refreshIcons();
    renderSummary();
  }

  function onDatesChange() {
    draft.checkIn = inEl.value; draft.checkOut = outEl.value; draft.guests = Number(gEl.value); saveDraft();
    var e = store.validateStay(inEl.value, outEl.value);
    ui.setError('b-in', e.checkIn); ui.setError('b-out', e.checkOut);
    renderRooms();
  }
  [inEl, outEl, gEl].forEach(function (el) { el.addEventListener('change', onDatesChange); });

  ui.$('#step-1').addEventListener('submit', function (e) {
    e.preventDefault();
    var errs = store.validateStay(inEl.value, outEl.value);
    var errors = { 'b-in': errs.checkIn, 'b-out': errs.checkOut };
    if (!draft.typeId) errors['b-room'] = 'Please choose an available room.';
    else {
      var t = store.roomType(draft.typeId);
      if (Number(gEl.value) > t.maxGuests) errors['b-room'] = t.name + ' takes up to ' + t.maxGuests + ' guests (' + t.capacity + ' + 1 extra mattress).';
      else if (!errs.checkIn && !errs.checkOut && !store.freeUnits(t.id, inEl.value, outEl.value).length) errors['b-room'] = 'That room is fully booked for these dates.';
    }
    ui.setError('b-room', errors['b-room']);
    if (!ui.showErrors(errors, ['b-in', 'b-out'])) return;
    if (errors['b-room']) { ui.toast(errors['b-room'], 'error'); return; }
    go(2);
  });

  /* ---------- Step 2: guest details ---------- */
  var gFields = { name: '#g-name', email: '#g-email', phone: '#g-phone', requests: '#g-requests' };
  Object.keys(gFields).forEach(function (k) {
    var el = ui.$(gFields[k]);
    el.value = draft.guest[k] || '';
    el.addEventListener('input', function () { draft.guest[k] = el.value; saveDraft(); });
  });
  var reqEl = ui.$('#g-requests');
  function count() { ui.$('#req-count').textContent = reqEl.value.length; }
  reqEl.addEventListener('input', count); count();

  function validateGuest() {
    var name = ui.$('#g-name').value.trim(), email = ui.$('#g-email').value.trim(), phone = ui.$('#g-phone').value.trim();
    var e = {};
    if (!name) e['g-name'] = 'Please enter the guest’s full name.';
    else if (name.length < 2 || !/^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .,'&-]*$/.test(name)) e['g-name'] = 'Use letters only (spaces, hyphens and apostrophes are fine).';
    else if (name.split(/\s+/).length < 2) e['g-name'] = 'Please include a first and last name.';
    if (!email) e['g-email'] = 'Please enter an email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) e['g-email'] = 'That email doesn’t look right, e.g. name@example.com.';
    var digits = phone.replace(/[\s()-]/g, '');
    if (!phone) e['g-phone'] = 'Please enter a mobile number.';
    else if (!/^(09\d{9}|\+639\d{9})$/.test(digits)) e['g-phone'] = 'Use a PH mobile number: 09XX XXX XXXX or +63 9XX XXX XXXX.';
    return e;
  }
  ['#g-name', '#g-email', '#g-phone'].forEach(function (s) {
    ui.$(s).addEventListener('blur', function () { if (this.value) ui.setError(this, validateGuest()[this.id] || null); });
  });

  ui.$('#step-2').addEventListener('submit', function (e) {
    e.preventDefault();
    var errors = validateGuest();
    if (!ui.showErrors(errors, ['g-name', 'g-email', 'g-phone'])) return;
    if (!ui.$('#g-terms').checked) { ui.toast('Please accept the house rules to continue.', 'error'); ui.$('#g-terms').focus(); return; }
    go(3);
  });

  /* ---------- Step 3: card payment ---------- */
  var cName = ui.$('#c-name'), cNum = ui.$('#c-number'), cExp = ui.$('#c-exp'), cCvv = ui.$('#c-cvv');

  function brandOf(num) {
    if (/^4/.test(num)) return 'Visa';
    if (/^(5[1-5]|2[2-7])/.test(num)) return 'Mastercard';
    if (/^3[47]/.test(num)) return 'Amex';
    if (/^(62|81)/.test(num)) return 'UnionPay';
    if (/^35/.test(num)) return 'JCB';
    return '';
  }
  function luhn(num) {
    var sum = 0, alt = false;
    for (var i = num.length - 1; i >= 0; i--) {
      var n = Number(num[i]);
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n; alt = !alt;
    }
    return sum % 10 === 0;
  }
  function updatePreview() {
    var digits = cNum.value.replace(/\D/g, '');
    var brand = brandOf(digits);
    ui.$('#c-brand').textContent = brand.toUpperCase();
    ui.$('#cp-brand').textContent = (brand || 'CARD').toUpperCase();
    var masked = (digits + '•'.repeat(Math.max(0, 16 - digits.length))).slice(0, Math.max(16, digits.length));
    ui.$('#cp-num').textContent = masked.replace(/(.{4})/g, '$1 ').trim();
    ui.$('#cp-name').textContent = cName.value.trim().toUpperCase() || 'CARDHOLDER NAME';
    ui.$('#cp-exp').textContent = cExp.value || 'MM/YY';
  }
  cNum.addEventListener('input', function () {
    var digits = cNum.value.replace(/\D/g, '').slice(0, 19);
    cNum.value = digits.replace(/(.{4})/g, '$1 ').trim();
    updatePreview();
  });
  cExp.addEventListener('input', function (e) {
    var v = cExp.value.replace(/\D/g, '').slice(0, 4);
    if (v.length === 1 && Number(v) > 1) v = '0' + v;
    cExp.value = v.length > 2 ? v.slice(0, 2) + '/' + v.slice(2) : (v.length === 2 && e.inputType !== 'deleteContentBackward' ? v + '/' : v);
    updatePreview();
  });
  cCvv.addEventListener('input', function () { cCvv.value = cCvv.value.replace(/\D/g, '').slice(0, 4); });
  cName.addEventListener('input', updatePreview);
  ui.$('#fill-test').addEventListener('click', function () {
    var now = new Date();
    cName.value = (ui.$('#g-name').value || 'Test Guest').trim();
    cNum.value = '4242 4242 4242 4242';
    cExp.value = d.pad(now.getMonth() + 1) + '/' + String(now.getFullYear() + 2).slice(2);
    cCvv.value = '123';
    updatePreview();
    ['c-name', 'c-number', 'c-exp', 'c-cvv'].forEach(function (id) { ui.setError(id, null); });
  });

  /* Three ways to pay: in full now, card guarantee (₱0 today), or 30% deposit. */
  var plan = 'full', method = 'card';
  var PLAN_METHODS = { full: ['card', 'gcash', 'maya'], guarantee: ['card'], deposit: ['card', 'gcash', 'maya', 'bank'] };
  var METHOD_INFO = {
    card: { label: 'Card', hint: 'Credit or debit' },
    gcash: { label: 'GCash', hint: 'E-wallet' },
    maya: { label: 'Maya', hint: 'E-wallet' },
    bank: { label: 'Bank transfer', hint: 'Online banking' }
  };
  var refEl = ui.$('#p-ref');

  function currentQuote() { return draft.typeId && store.quote(draft.typeId, inEl.value, outEl.value, { guests: Number(gEl.value) }); }
  function deadlineText() {
    if (!inEl.value) return 'the deadline';
    return store.formatDateTime(store.cancelDeadline({ checkIn: inEl.value }));
  }
  function renderMethods() {
    var ids = PLAN_METHODS[plan];
    if (ids.indexOf(method) === -1) method = ids[0];
    ui.$('#method-options').innerHTML = '<div class="pay-options" role="radiogroup" aria-labelledby="method-label">' + ids.map(function (id) {
      return '<label class="pay-option"><input type="radio" name="pay-method" value="' + id + '"' + (id === method ? ' checked' : '') + '>' +
        ui.payLogo(id, 24) + '<span><strong>' + METHOD_INFO[id].label + '</strong><small>' + METHOD_INFO[id].hint + '</small></span></label>';
    }).join('') + '</div>';
    ui.$('#method-label').firstChild.textContent = plan === 'guarantee' ? 'Card to hold your room ' : plan === 'deposit' ? 'Pay the deposit with ' : 'Pay with ';
    ui.$$('input[name="pay-method"]').forEach(function (r) {
      r.addEventListener('change', function () { method = r.value; ui.setError('p-ref', null); updatePlan(); });
    });
  }
  function updatePlan() {
    var quote = currentQuote();
    var split = quote ? store.planSplit(plan, quote.total) : null;
    ['full', 'guarantee', 'deposit'].forEach(function (pl) {
      var el = ui.$('#amt-' + pl);
      if (el) el.innerHTML = quote ? CA.money(store.planSplit(pl, quote.total).today) + ' <small>today</small>' : '';
    });
    ui.$('#plan-split').innerHTML = quote
      ? '<div><span>Total stay</span><strong>' + CA.money(quote.total) + '</strong></div>' +
        '<div class="due-today"><span>Due today</span><strong>' + CA.money(split.today) + '</strong></div>' +
        '<div><span>Due on site at check-in</span><strong>' + CA.money(split.onSite) + '</strong></div>'
      : '';
    var isCard = method === 'card';
    ui.$('#card-panel').classList.toggle('hidden', !isCard);
    ui.$('#ref-panel').classList.toggle('hidden', isCard);
    ui.$('#method-field').classList.toggle('hidden', plan === 'guarantee');
    ui.$('#ack-guarantee-wrap').classList.toggle('hidden', plan !== 'guarantee');
    ui.$('#ack-deposit-wrap').classList.toggle('hidden', plan !== 'deposit');
    ui.$('#full-terms').classList.toggle('hidden', plan !== 'full');
    ui.$$('.deadline-text').forEach(function (e) { e.textContent = deadlineText(); });
    if (!isCard && quote) {
      ui.$('#ref-instructions').innerHTML = 'Send <strong>' + CA.money(split.today) + '</strong> to <strong>' + ui.esc(cfg.payTo[method]) + '</strong>, then enter the reference number from your receipt below.';
    }
    setPayLabel();
  }
  function setPayLabel() {
    var quote = currentQuote();
    var label = ui.$('#pay-btn span:last-child');
    if (!label) return;
    var today = quote ? store.planSplit(plan, quote.total).today : 0;
    label.textContent = plan === 'guarantee' ? 'Guarantee with card · ₱0.00 today'
      : plan === 'deposit' ? 'Pay ' + (quote ? CA.money(today) : '30%') + ' deposit'
      : 'Pay ' + (quote ? CA.money(today) : 'now');
  }
  ui.$$('input[name="plan"]').forEach(function (r) {
    r.addEventListener('change', function () {
      plan = r.value;
      ['ack-guarantee', 'ack-deposit'].forEach(function (id) { ui.$('#' + id + '-wrap').classList.remove('is-invalid'); });
      renderMethods();
      renderSummary();
    });
  });
  ui.$('#sim-pay').addEventListener('click', function () {
    var n = String(Date.now()).slice(-9);
    refEl.value = method === 'bank' ? 'BT-' + n.slice(-8) : '70' + n + String(Math.floor(Math.random() * 90) + 10);
    ui.setError('p-ref', null);
    ui.toast('Simulated ' + METHOD_INFO[method].label + ' payment received. Reference filled in.', 'info');
  });
  refEl.addEventListener('input', function () { refEl.value = refEl.value.replace(/[^A-Za-z0-9-]/g, '').toUpperCase().slice(0, 24); });
  ['ack-guarantee', 'ack-deposit'].forEach(function (id) {
    ui.$('#' + id).addEventListener('change', function () { ui.$('#' + id + '-wrap').classList.remove('is-invalid'); });
  });
  renderMethods();

  function validateCard() {
    var e = {};
    var digits = cNum.value.replace(/\D/g, '');
    var brand = brandOf(digits);
    if (!cName.value.trim()) e['c-name'] = 'Enter the name printed on the card.';
    else if (!/^[A-Za-zÀ-ɏ .'-]{2,}$/.test(cName.value.trim())) e['c-name'] = 'Use letters only.';
    if (!digits) e['c-number'] = 'Enter your card number.';
    else if (digits.length < 13 || digits.length > 19) e['c-number'] = 'Card numbers are 13 to 19 digits.';
    else if (!luhn(digits)) e['c-number'] = 'This card number isn’t valid. Check for typos.';
    var m = /^(\d{2})\/(\d{2})$/.exec(cExp.value);
    if (!cExp.value) e['c-exp'] = 'Enter the expiry date.';
    else if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) e['c-exp'] = 'Use the format MM/YY.';
    else {
      var now = new Date();
      var exp = new Date(2000 + Number(m[2]), Number(m[1]), 1); // first day after expiry month
      if (exp <= now) e['c-exp'] = 'This card has expired.';
      else if (plan === 'guarantee' && inEl.value && exp <= d.parse(inEl.value)) e['c-exp'] = 'This card expires before your check-in. Use a card valid on your arrival date.';
    }
    var cvvLen = brand === 'Amex' ? 4 : 3;
    if (!cCvv.value) e['c-cvv'] = 'Enter the security code.';
    else if (cCvv.value.length !== cvvLen) e['c-cvv'] = 'CVV is ' + cvvLen + ' digits for this card.';
    return e;
  }
  /** Simulated payment processor: returns a token instead of keeping the card number. */
  function tokenize(prefix) {
    var chars = 'abcdefghijkmnpqrstuvwxyz23456789', out = '';
    var rnd = window.crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(14)) : null;
    for (var i = 0; i < 14; i++) out += chars[(rnd ? rnd[i] : Math.floor(Math.random() * 256)) % chars.length];
    return prefix + out;
  }

  var paying = false;
  ui.$('#step-3').addEventListener('submit', function (e) {
    e.preventDefault();
    if (paying) return; // prevents double submission
    if (method === 'card') {
      var errors = validateCard();
      if (!ui.showErrors(errors, ['c-name', 'c-number', 'c-exp', 'c-cvv'])) return;
    } else {
      var ref = refEl.value.trim();
      var refErr = !ref ? 'Enter the reference number from your ' + METHOD_INFO[method].label + ' receipt.' : !/^[A-Z0-9-]{6,24}$/.test(ref) ? 'Use 6 to 24 letters or numbers.' : null;
      if (!ui.showErrors({ 'p-ref': refErr }, ['p-ref'])) return;
    }
    var ackId = plan === 'guarantee' ? 'ack-guarantee' : plan === 'deposit' ? 'ack-deposit' : null;
    if (ackId && !ui.$('#' + ackId).checked) {
      ui.$('#' + ackId + '-wrap').classList.add('is-invalid');
      ui.$('#' + ackId).focus();
      ui.toast(plan === 'guarantee' ? 'Please accept the card guarantee terms to hold your room.' : 'Please accept the deposit terms to continue.', 'error');
      return;
    }

    paying = true;
    var btn = ui.$('#pay-btn');
    btn.disabled = true;
    btn.innerHTML = '<span class="processing" style="border-color: rgba(31,59,92,.3); border-top-color: var(--ink)"></span><span>' + (plan === 'guarantee' ? 'Verifying card…' : 'Processing…') + '</span>';

    setTimeout(function () { // simulated payment gateway delay
      var quote = currentQuote();
      var split = store.planSplit(plan, quote.total);
      var nowIso = new Date().toISOString();
      var payment = { plan: plan, method: method, label: METHOD_INFO[method].label, paidToday: split.today, simulated: true };
      if (method === 'card') {
        var digits = cNum.value.replace(/\D/g, '');
        payment.brand = brandOf(digits) || 'Card';
        payment.last4 = digits.slice(-4);
        payment.cardholder = cName.value.trim().toUpperCase();
        payment.expiry = cExp.value;
        payment.token = tokenize(plan === 'guarantee' ? 'tok_guarantee_' : 'tok_');
        digits = null; // the full number is never saved
      } else {
        payment.reference = refEl.value.trim();
      }
      if (split.today > 0) payment.paidAt = nowIso;
      if (plan === 'deposit') { payment.depositRate = cfg.policy.payOnSite.depositRate; payment.depositAmount = split.today; }
      if (plan !== 'full') payment.termsAcceptedAt = nowIso;
      var result = store.create({
        typeId: draft.typeId,
        checkIn: inEl.value,
        checkOut: outEl.value,
        guests: Number(gEl.value),
        guest: {
          name: ui.$('#g-name').value, email: ui.$('#g-email').value,
          phone: ui.$('#g-phone').value, requests: ui.$('#g-requests').value
        },
        payment: payment,
        amountPaid: split.today,
        source: 'online'
      });
      if (!result.ok) {
        paying = false;
        btn.disabled = false;
        btn.innerHTML = ui.icon('lock') + '<span>Pay now</span>';
        setPayLabel();
        ui.refreshIcons();
        ui.toast(result.error, 'error');
        go(1); renderRooms();
        return;
      }
      store.verified.add(result.booking.ref);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch (err) { /* ignore */ }
      location.href = 'invoice.html?ref=' + encodeURIComponent(result.booking.ref) + '&new=1';
    }, 1200);
  });

  /* ---------- Summary sidebar ---------- */
  function renderSummary() {
    var t = draft.typeId && store.roomType(draft.typeId);
    var quote = t && store.quote(t.id, inEl.value, outEl.value, { guests: Number(gEl.value) });
    var stayOk = !Object.keys(store.validateStay(inEl.value, outEl.value)).length;
    ui.$('#sum-title').textContent = t ? t.name : 'Select a room';
    ui.$('#sum-edit').classList.toggle('hidden', !t || step === 3 && paying);
    if (t) { ui.$('#sum-img').src = t.photos[0].thumb; ui.$('#sum-img').alt = t.name; }
    ui.$('#sum-dates').textContent = stayOk
      ? d.formatRange(inEl.value, outEl.value) + ' · ' + gEl.value + (gEl.value === '1' ? ' guest' : ' guests')
      : 'Choose your dates to see the total.';
    ui.$('#sum-lines').innerHTML = quote && stayOk
      ? c.nightLines(quote) +
        '<li class="muted"><span>Service charge (' + Math.round(cfg.fees.serviceChargeRate * 100) + '%)</span><span>' + CA.money(quote.service) + '</span></li>' +
        '<li class="muted"><span>VAT (' + Math.round(cfg.fees.vatRate * 100) + '%)</span><span>' + CA.money(quote.vat) + '</span></li>' +
        '<li class="total"><span>Total</span><span>' + CA.money(quote.total) + '</span></li>' +
        (step === 3 && plan ? '<li><span>Due today</span><span>' + CA.money(store.planSplit(plan, quote.total).today) + '</span></li>' +
          '<li class="muted"><span>Due on site at check-in</span><span>' + CA.money(store.planSplit(plan, quote.total).onSite) + '</span></li>' : '')
      : '';
    if (plan) updatePlan();
  }

  // Before payment the guest can change or remove the room freely.
  ui.$('#sum-remove').addEventListener('click', function () {
    draft.typeId = null; saveDraft();
    renderRooms();
    go(1);
    ui.toast('Room removed. Choose another room or change your dates.', 'info');
  });
  ui.$('#sum-change').addEventListener('click', function () { go(1); });

  renderRooms();
  go(1, true);
};

/* ==================================================================
   Casa Alma — shared UI helpers
   Header/footer, icons, toasts, modals, confirm dialogs, form errors.
   ================================================================== */
window.CA = window.CA || {};

(function () {
  'use strict';
  var cfg = CA.config;

  /** Escape text before putting it into HTML. Use for every user-entered value. */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function icon(name, extra) { return '<i data-lucide="' + name + '"' + (extra ? ' ' + extra : '') + '></i>'; }
  /** Facebook brand mark (inline SVG; brand logos aren't part of the icon set). */
  var FB_SVG = '<svg class="fb-logo" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.413c0-3.026 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.264h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>';
  function facebookLink(cls) {
    var p = cfg.property;
    return '<a class="fb-link ' + (cls || '') + '" href="' + p.facebook + '" target="_blank" rel="noopener" aria-label="' + esc(p.facebookName) + ' on Facebook (opens in a new tab)">' + FB_SVG + '<span>' + esc(p.facebookName) + '</span></a>';
  }

  /**
   * Payment method marks (simplified brand-colour badges drawn in SVG so they
   * work offline). Swap in official logo files here if you have them.
   */
  function payLogo(id, size) {
    size = size || 36;
    var w = Math.round(size * 1.6), h = size;
    var box = function (inner, bg, stroke) {
      return '<svg class="pay-logo" viewBox="0 0 64 40" width="' + w + '" height="' + h + '" aria-hidden="true" focusable="false">' +
        '<rect x="0.5" y="0.5" width="63" height="39" rx="8" fill="' + bg + '"' + (stroke ? ' stroke="' + stroke + '"' : '') + '/>' + inner + '</svg>';
    };
    switch (id) {
      case 'gcash': return box('<circle cx="17" cy="20" r="9" fill="#fff"/><text x="17" y="24.5" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="13" fill="#007DFE">G</text>' +
        '<text x="44" y="24" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="11" fill="#fff">Cash</text>', '#007DFE');
      case 'maya': return box('<text x="32" y="26" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="17" letter-spacing="-.5" fill="#fff">maya</text><circle cx="50" cy="13" r="3" fill="#00D06C"/>', '#0F1B17');
      case 'bank': return box('<path d="M32 8 L50 16 H14 Z" fill="#1f3b5c"/><rect x="17" y="18" width="4" height="11" fill="#1f3b5c"/><rect x="25" y="18" width="4" height="11" fill="#1f3b5c"/><rect x="35" y="18" width="4" height="11" fill="#1f3b5c"/><rect x="43" y="18" width="4" height="11" fill="#1f3b5c"/><rect x="13" y="30" width="38" height="3" rx="1" fill="#1f3b5c"/>', '#e1f2f8', '#bfe1ee');
      case 'cash': return box('<rect x="10" y="11" width="44" height="18" rx="3" fill="#2f8a62"/><circle cx="32" cy="20" r="5.5" fill="#e3f4ec"/><text x="32" y="23.2" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="8.5" fill="#2f8a62">\u20B1</text><circle cx="16" cy="20" r="1.6" fill="#e3f4ec"/><circle cx="48" cy="20" r="1.6" fill="#e3f4ec"/>', '#e3f4ec', '#b9e2cc');
      default: return box('<rect x="10" y="10" width="44" height="20" rx="3" fill="#1f3b5c"/><rect x="10" y="14" width="44" height="4" fill="#8fdbe3"/><rect x="14" y="22" width="12" height="3" rx="1" fill="#fff"/>', '#eef1f4', '#d8e6eb');
    }
  }
  function payMethod(id) { return cfg.paymentMethods.filter(function (m) { return m.id === id; })[0] || null; }
  /** Radio-chip group of payment methods. opts: { name, staff, selected } */
  function payOptions(opts) {
    return '<div class="pay-options" role="radiogroup" aria-label="Payment method">' + cfg.paymentMethods.filter(function (m) { return opts.staff || !m.staffOnly; }).map(function (m) {
      return '<label class="pay-option"><input type="radio" name="' + opts.name + '" value="' + m.id + '"' + (opts.selected === m.id ? ' checked' : '') + '>' +
        payLogo(m.id, 28) + '<span><strong>' + esc(m.label) + '</strong>' + (opts.hints === false ? '' : '<small>' + esc(m.hint) + '</small>') + '</span></label>';
    }).join('') + '</div>';
  }

  /** Payment status badge (PAID IN FULL, DEPOSIT PAID (70% DUE), CARD GUARANTEED (100% DUE), ...). */
  function payBadge(b) {
    var s = CA.store.payState(b);
    return '<span class="badge pay-badge badge-' + s.tone + '" title="' + esc(s.label) + '">' + esc(s.badge) + '</span>';
  }

  function refreshIcons() {
    if (window.lucide && lucide.createIcons) lucide.createIcons({ attrs: { 'aria-hidden': 'true' } });
  }
  function params() {
    var out = {};
    new URLSearchParams(location.search).forEach(function (v, k) { out[k] = v; });
    return out;
  }

  /* ---------------- Header & footer ---------------- */
  var NAV = [
    ['index.html', 'Home'],
    ['rooms.html', 'Rooms'],
    ['gallery.html', 'Gallery'],
    ['manage.html', 'My Booking'],
    ['about.html', 'About Us']
  ];

  function renderHeader() {
    var mount = $('#site-header');
    if (!mount) return;
    var page = mount.getAttribute('data-page');
    var p = cfg.property;
    mount.outerHTML =
      '<a class="skip-link" href="#main">Skip to content</a>' +
      '<div class="demo-bar"><strong>This is only a prototype.</strong> Bookings save in this browser only and payments are simulated.</div>' +
      '<header class="site-header"><div class="container">' +
        '<a class="brand" href="index.html" aria-label="' + esc(p.name) + ' home">' +
          '<img src="' + p.logo + '" alt="" width="44" height="44">' +
          '<span class="brand-text"><span class="brand-name">' + esc(p.name) + '</span><span class="brand-dash" aria-hidden="true"> - </span><span class="brand-place">Malumpati Cold Spring</span></span>' +
        '</a>' +
        '<button class="icon-btn nav-toggle" type="button" aria-expanded="false" aria-controls="main-nav" aria-label="Open menu">' + icon('menu') + '</button>' +
        '<nav class="nav" id="main-nav" aria-label="Main">' +
          NAV.map(function (n) {
            return '<a href="' + n[0] + '"' + (page === n[0] || (n[0] === 'about.html' && page === 'history.html') ? ' aria-current="page"' : '') + '>' + n[1] + '</a>';
          }).join('') +
          '<a class="btn btn-accent" href="book.html">' + icon('calendar-check') + 'Book now</a>' +
        '</nav>' +
      '</div></header>';
    var toggle = $('.nav-toggle'), nav = $('#main-nav');
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
  }

  function renderFooter() {
    var mount = $('#site-footer');
    if (!mount) return;
    var p = cfg.property;
    mount.outerHTML =
      '<footer class="site-footer"><div class="container">' +
        '<div class="footer-grid">' +
          '<div class="footer-brand"><img src="' + p.logo + '" alt="' + esc(p.name) + ' logo" width="64" height="64">' +
            '<p>' + esc(p.tagline) + '. Five rooms, cool spring water and a slower pace.</p></div>' +
          '<div><h4>Visit</h4><ul>' +
            '<li class="footer-line">' + icon('map-pin') + '<span>' + esc(p.location) + '</span></li>' +
            '<li class="footer-line">' + icon('clock') + '<span>Check-in ' + p.checkInTime + ' · Check-out ' + p.checkOutTime + '</span></li>' +
          '</ul></div>' +
          '<div><h4>Contact</h4><ul>' +
            '<li class="footer-line">' + icon('phone') + '<a href="tel:' + p.phone.replace(/\s/g, '') + '">' + esc(p.phone) + '</a></li>' +
            '<li class="footer-line">' + icon('mail') + '<span>' + esc(p.email) + '</span></li>' +
            '<li>' + facebookLink('fb-footer') + '</li>' +
            '<li class="footer-pay"><span>We accept</span><span class="pay-strip">' + cfg.paymentMethods.map(function (m) { return '<span title="' + esc(m.label) + '">' + payLogo(m.id, 20) + '</span>'; }).join('') + '</span></li>' +
          '</ul></div>' +
          '<div><h4>Explore</h4><ul>' +
            '<li><a href="rooms.html">Rooms & rates</a></li><li><a href="gallery.html">Gallery</a></li>' +
            '<li><a href="manage.html">Find my booking</a></li><li><a href="about.html">About us & directions</a></li><li><a href="history.html">Our history</a></li>' +
            '<li><a href="admin/login.html">Staff portal</a></li>' +
          '</ul></div>' +
        '</div>' +
        '<div class="footer-bottom"><span>© ' + new Date().getFullYear() + ' ' + esc(p.name) + '. Front-end prototype for coursework.</span>' +
        '<span>Payments, emails and availability are simulated in this browser.</span></div>' +
      '</div></footer>';
  }

  /* ---------------- Toasts ---------------- */
  function toast(message, type) {
    type = type || 'ok';
    var stack = $('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    var el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = icon(type === 'error' ? 'circle-alert' : type === 'info' ? 'info' : 'circle-check') + '<span>' + esc(message) + '</span>';
    stack.appendChild(el);
    refreshIcons();
    setTimeout(function () { el.remove(); }, 4200);
  }

  /* ---------------- Modals ---------------- */
  var lastFocus = null;
  /**
   * Opens a modal. opts: { title, body (HTML), size:'lg', actions:[{label, cls, onClick(close) }], onClose }
   * Returns { el, close }.
   */
  function modal(opts) {
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'modal-backdrop';
    back.innerHTML =
      '<div class="modal' + (opts.size === 'lg' ? ' modal-lg' : '') + '" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
        '<div class="modal-head"><h3 id="modal-title">' + opts.title + '</h3>' +
        '<button type="button" class="icon-btn" data-close aria-label="Close">' + icon('x') + '</button></div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (opts.actions && opts.actions.length ? '<div class="modal-foot"></div>' : '') +
      '</div>';
    document.body.appendChild(back);
    document.body.style.overflow = 'hidden';
    function close() {
      back.remove();
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (opts.onClose) opts.onClose();
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') trapFocus(e, back);
    }
    var foot = $('.modal-foot', back);
    (opts.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = a.type || 'button';
      b.className = 'btn ' + (a.cls || 'btn-ghost');
      b.innerHTML = a.label;
      if (a.form) b.setAttribute('form', a.form);
      if (a.onClick) b.addEventListener('click', function () { a.onClick(close); });
      foot.appendChild(b);
    });
    back.addEventListener('click', function (e) { if (e.target === back || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    refreshIcons();
    var first = $('input, select, textarea', back) || $('.modal-foot .btn:last-child', back) || $('[data-close]', back);
    if (first) first.focus();
    return { el: back, close: close };
  }
  function trapFocus(e, root) {
    var f = $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', root).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /** Confirmation prompt. Calls onYes() only if the user confirms. */
  function confirmDialog(opts) {
    modal({
      title: opts.title || 'Are you sure?',
      body: '<p class="mb-0">' + opts.message + '</p>',
      actions: [
        { label: opts.cancelLabel || 'Keep it', cls: 'btn-ghost', onClick: function (close) { close(); } },
        { label: opts.confirmLabel || 'Confirm', cls: opts.danger ? 'btn-danger' : 'btn-primary', onClick: function (close) { close(); opts.onYes(); } }
      ]
    });
  }

  /* ---------------- Form errors ---------------- */
  function setError(input, message) {
    if (typeof input === 'string') input = document.getElementById(input);
    if (!input) return;
    var field = input.closest('.field') || input.parentNode;
    var existing = $('.field-error', field);
    if (existing) existing.remove();
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    if (message) {
      input.classList.add('is-invalid');
      input.setAttribute('aria-invalid', 'true');
      var err = document.createElement('div');
      err.className = 'field-error';
      err.id = input.id + '-error';
      err.innerHTML = icon('circle-alert') + '<span>' + esc(message) + '</span>';
      field.appendChild(err);
      input.setAttribute('aria-describedby', err.id);
      refreshIcons();
    } else {
      input.removeAttribute('aria-describedby');
    }
  }
  /** Applies an {fieldId: message} map. Returns true when there are no errors. */
  function showErrors(errors, ids) {
    ids.forEach(function (id) { setError(id, errors[id]); });
    var firstBad = ids.filter(function (id) { return errors[id]; })[0];
    if (firstBad) { document.getElementById(firstBad).focus(); return false; }
    return true;
  }

  /* ---------------- Images ---------------- */
  /** Replaces an image that fails to load (e.g. a missing file) with a styled placeholder. */
  function imgFallback(img, label) {
    img.addEventListener('error', function () {
      var ph = document.createElement('div');
      ph.className = 'img-fallback';
      ph.innerHTML = '<div>' + icon('image') + esc(label || 'Photo unavailable offline') + '</div>';
      img.replaceWith(ph);
      refreshIcons();
    }, { once: true });
  }

  /** Simple photo carousel inside a .room-media element. */
  function carousel(root, photos) {
    var i = 0;
    var img = $('img', root);
    var dots = $('.dots', root);
    function show(n) {
      i = (n + photos.length) % photos.length;
      img.src = photos[i].thumb;
      if (dots) $$('span', dots).forEach(function (d, k) { d.classList.toggle('on', k === i); });
    }
    $$('.nav-arrow', root).forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); show(i + (b.classList.contains('next') ? 1 : -1)); });
    });
  }

  function statusBadge(status) {
    var labels = { confirmed: 'Confirmed', 'checked-in': 'Checked-in', 'checked-out': 'Checked-out', cancelled: 'Cancelled' };
    return '<span class="badge status-' + status + '"><span class="dot"></span>' + (labels[status] || status) + '</span>';
  }

  CA.ui = {
    esc: esc, $: $, $$: $$, icon: icon, refreshIcons: refreshIcons, params: params,
    toast: toast, modal: modal, confirm: confirmDialog,
    setError: setError, showErrors: showErrors, imgFallback: imgFallback, carousel: carousel,
    statusBadge: statusBadge, facebookLink: facebookLink, payLogo: payLogo, payMethod: payMethod, payOptions: payOptions, payBadge: payBadge
  };

  /* ---------------- Boot (runs on every page) ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    renderHeader();
    renderFooter();
    var notice = CA.store.takeLoadNotice();
    if (!CA.store.storageAvailable()) toast('This browser is blocking storage, so bookings will not be kept after a refresh.', 'error');
    else if (notice) toast(notice, 'info');
    if (typeof CA.page === 'function') CA.page();
    refreshIcons();
  });
})();

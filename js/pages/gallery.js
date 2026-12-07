/* Gallery: filterable grid + keyboard-friendly lightbox */
CA.page = function () {
  'use strict';
  var ui = CA.ui, items = CA.config.gallery;
  var CATS = ['All', 'Rooms', 'Exterior', 'Amenities'];
  var current = 'All';
  var visible = [];

  function renderFilters() {
    ui.$('#gallery-filters').innerHTML = CATS.map(function (cat) {
      var n = cat === 'All' ? items.length : items.filter(function (i) { return i.category === cat; }).length;
      return '<button type="button" class="chip-btn" data-cat="' + cat + '" aria-pressed="' + (cat === current) + '">' + cat + '<span class="count">' + n + '</span></button>';
    }).join('');
    ui.$$('#gallery-filters button').forEach(function (b) {
      b.addEventListener('click', function () { current = b.getAttribute('data-cat'); renderFilters(); renderGrid(); });
    });
  }

  function renderGrid() {
    visible = items.filter(function (i) { return current === 'All' || i.category === current; });
    var grid = ui.$('#gallery-grid');
    if (!visible.length) {
      grid.innerHTML = '<div class="empty">' + ui.icon('image-off') + '<p>No photos in this category yet.</p></div>';
      ui.refreshIcons();
      return;
    }
    grid.innerHTML = visible.map(function (it, idx) {
      return '<button type="button" class="gallery-item" data-idx="' + idx + '" aria-label="Open photo: ' + ui.esc(it.caption) + '">' +
        '<figure style="margin:0"><img src="' + it.img.thumb + '" alt="' + ui.esc(it.caption) + '" loading="lazy">' +
        '<figcaption>' + ui.esc(it.caption) + '</figcaption></figure></button>';
    }).join('');
    ui.$$('#gallery-grid img').forEach(function (img) { ui.imgFallback(img, img.alt); });
    ui.$$('#gallery-grid .gallery-item').forEach(function (b) {
      b.addEventListener('click', function () { openLightbox(Number(b.getAttribute('data-idx'))); });
    });
  }

  function openLightbox(i) {
    var opener = document.activeElement;
    var lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Photo viewer');
    lb.innerHTML =
      '<div id="lb-stage" style="display:contents"></div>' +
      '<p class="lb-caption" id="lb-caption"></p>' +
      '<button type="button" class="lb-close" aria-label="Close">' + ui.icon('x') + '</button>' +
      '<button type="button" class="lb-prev" aria-label="Previous photo">' + ui.icon('chevron-left') + '</button>' +
      '<button type="button" class="lb-next" aria-label="Next photo">' + ui.icon('chevron-right') + '</button>';
    document.body.appendChild(lb);
    document.body.style.overflow = 'hidden';

    function show(n) {
      i = (n + visible.length) % visible.length;
      var it = visible[i];
      var stage = ui.$('#lb-stage', lb);
      stage.innerHTML = '<img src="' + it.img.full + '" alt="' + ui.esc(it.caption) + '">';
      ui.imgFallback(ui.$('img', stage), it.caption + ' (needs internet to load)');
      ui.$('#lb-caption', lb).textContent = it.caption + '  ·  ' + (i + 1) + ' / ' + visible.length;
    }
    function close() {
      lb.parentNode.removeChild(lb);
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      if (opener) opener.focus();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') show(i + 1);
      else if (e.key === 'ArrowLeft') show(i - 1);
    }
    ui.$('.lb-close', lb).addEventListener('click', close);
    ui.$('.lb-prev', lb).addEventListener('click', function () { show(i - 1); });
    ui.$('.lb-next', lb).addEventListener('click', function () { show(i + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    // swipe on touch screens
    var startX = null;
    lb.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
      startX = null;
    });
    document.addEventListener('keydown', onKey);
    show(i);
    ui.refreshIcons();
    ui.$('.lb-close', lb).focus();
  }

  renderFilters();
  renderGrid();
};

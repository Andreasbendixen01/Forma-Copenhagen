/* FORMA — Cities & Places pages
   1. Filter chips on the place grid. Each card carries data-kind and
      data-tags (lower case, "|" separated). One choice per row; rows combine.
   2. "Show all": cards past the first few wait behind a button.
   3. The map: Leaflet (assets/forma-leaflet.js) with a numbered pin per
      place, tied to the list beside it. */
(function () {
  if (window.FormaPlaces) return;
  window.FormaPlaces = true;

  /* ---------- Grid: filters + show all ---------- */
  function initGrid(root) {
    if (root.dataset.fcpReady) return;
    root.dataset.fcpReady = '1';
    var items = root.querySelectorAll('[data-fcp-item]');
    var none = root.querySelector('[data-fcp-none]');
    var count = root.querySelector('[data-fcp-count]');
    var moreBtn = root.querySelector('[data-fcp-more-btn]');
    var more = moreBtn ? moreBtn.parentNode : null;
    var state = {};
    var expanded = !moreBtn;

    function filtering() {
      return Object.keys(state).some(function (k) { return !!state[k]; });
    }

    function apply() {
      var shown = 0;
      var all = expanded || filtering();
      items.forEach(function (li) {
        var ok = Object.keys(state).every(function (row) {
          var v = state[row];
          if (!v) return true;
          var have = (li.getAttribute('data-' + row) || '').split('|');
          return have.indexOf(v) !== -1;
        });
        if (ok) shown++;
        li.hidden = !ok || (!all && li.hasAttribute('data-fcp-more'));
      });
      if (none) none.hidden = shown > 0;
      if (count) count.textContent = shown;
      if (more) more.hidden = all;
    }

    root.querySelectorAll('[data-fcp-row]').forEach(function (row) {
      var key = row.getAttribute('data-fcp-row');
      row.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-fcp-value]');
        if (!chip) return;
        row.querySelectorAll('[data-fcp-value]').forEach(function (c) {
          c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
        });
        state[key] = chip.getAttribute('data-fcp-value');
        apply();
      });
    });
    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        expanded = true;
        apply();
      });
    }
  }

  /* ---------- Map ---------- */
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function whenLeaflet(cb, vector, tries) {
    var ready = window.L && window.L.map && (!vector || (window.maplibregl && window.L.maplibreGL));
    if (ready) return cb();
    if ((tries || 0) > 100) return;
    setTimeout(function () { whenLeaflet(cb, vector, (tries || 0) + 1); }, 100);
  }

  // Forma's tones on top of the OpenFreeMap Positron style
  var FORMA_PAINT = [
    ['background', 'background-color', '#f6f6f2'],
    ['water', 'fill-color', '#dcdcd5'],
    ['waterway', 'line-color', '#dcdcd5'],
    ['park', 'fill-color', '#ebebe4'],
    ['landcover_wood', 'fill-color', '#e6e6de'],
    ['landuse_residential', 'fill-color', '#f1f1ec'],
    ['building', 'fill-color', '#ecebe5'],
    ['building', 'fill-outline-color', '#e2e1da'],
    ['road_area_pier', 'fill-color', '#f6f6f2'],
    ['road_pier', 'line-color', '#f6f6f2'],
    ['water_name_point_label', 'text-color', '#8b8a84'],
    ['water_name_line_label', 'text-color', '#8b8a84']
  ];
  var FORMA_HIDE = ['highway-shield-non-us', 'highway-shield-us-interstate', 'road_shield_us', 'airport', 'boundary_3', 'boundary_2', 'boundary_disputed'];
  var FORMA_CREDIT = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

  function addBase(L, map, root) {
    var style = root.getAttribute('data-style');
    if (style) {
      var gl = L.maplibreGL({ style: style, attribution: FORMA_CREDIT, interactive: false }).addTo(map);
      var m = gl.getMaplibreMap();
      m.on('style.load', function () {
        FORMA_PAINT.forEach(function (p) {
          if (m.getLayer(p[0])) { try { m.setPaintProperty(p[0], p[1], p[2]); } catch (e) {} }
        });
        FORMA_HIDE.forEach(function (id) {
          if (m.getLayer(id)) { try { m.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {} }
        });
      });
      return;
    }
    root.querySelector('.fcp-map2').classList.add('fcp-map2--raster');
    L.tileLayer(root.getAttribute('data-tiles') || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: esc(root.getAttribute('data-attribution') || '')
    }).addTo(map);
  }

  function initMap(root) {
    if (root.dataset.fcpReady) return;
    var canvas = root.querySelector('[data-fcp-map-canvas]');
    var list = root.querySelector('[data-fcp-map-list]');
    if (!canvas || !list) return;
    root.dataset.fcpReady = '1';

    whenLeaflet(function () {
      var L = window.L;
      var touch = window.matchMedia('(hover: none)').matches;
      var map = L.map(canvas, {
        scrollWheelZoom: false,
        dragging: !touch,
        tap: false,
        zoomControl: true,
        attributionControl: true
      });
      map.zoomControl.setPosition('topright');
      map.attributionControl.setPrefix(false);

      var label = root.getAttribute('data-place-label') || 'See the place';
      var pins = [];
      var items = list.querySelectorAll('[data-fcp-pin]');
      var bounds = [];

      function select(i, fromList) {
        pins.forEach(function (p, j) {
          var el = p.marker.getElement();
          if (el) el.firstChild.classList.toggle('is-active', j === i);
          p.item.classList.toggle('is-active', j === i);
        });
        var p = pins[i];
        if (!p) return;
        p.marker.openPopup();
        if (fromList) {
          map.panTo(p.marker.getLatLng(), { animate: true });
        } else {
          // keep the page still: scroll only the list
          var top = p.item.offsetTop - list.offsetTop;
          var left = p.item.parentNode.offsetLeft - list.offsetLeft;
          if (list.scrollHeight > list.clientHeight) list.scrollTo({ top: top - 8, behavior: 'smooth' });
          if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: left, behavior: 'smooth' });
        }
      }

      items.forEach(function (item, i) {
        var lat = parseFloat(item.getAttribute('data-lat'));
        var lng = parseFloat(item.getAttribute('data-lng'));
        if (isNaN(lat) || isNaN(lng)) { item.parentNode.hidden = true; return; }
        var num = item.querySelector('.fcp-map2__num').textContent;
        var icon = L.divIcon({ className: 'fcp-mpin-wrap', html: '<span class="fcp-mpin">' + esc(num) + '</span>', iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -14] });
        var link = item.getAttribute('data-link');
        var img = item.getAttribute('data-img');
        var meta = item.getAttribute('data-meta');
        var html = '<div class="fcp-pop">' +
          (img ? '<img class="fcp-pop__img" src="' + esc(img) + '" alt="">' : '') +
          '<span class="fcp-pop__txt">' +
          (meta ? '<span class="fcp-pop__meta">' + esc(meta) + '</span>' : '') +
          '<span class="fcp-pop__name">' + esc(item.getAttribute('data-name')) + '</span>' +
          (link ? '<a href="' + esc(link) + '"' + (item.hasAttribute('data-new-tab') ? ' target="_blank" rel="noopener"' : '') + '>' + esc(label) + '</a>' : '') +
          '</span></div>';
        var marker = L.marker([lat, lng], { icon: icon, keyboard: false, title: item.getAttribute('data-name') })
          .addTo(map)
          .bindPopup(html, { closeButton: false, autoPanPadding: [24, 24] });
        var idx = pins.length;
        marker.on('click', function () { select(idx, false); });
        item.addEventListener('click', function () { select(idx, true); });
        pins.push({ marker: marker, item: item });
        bounds.push([lat, lng]);
      });

      if (bounds.length === 1) map.setView(bounds[0], 15);
      else if (bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      else map.setView([55.6761, 12.5683], 13);
      // the base map is added once the map has a view, so the GL layer can start
      addBase(L, map, root);
    }, root.hasAttribute('data-style'));
  }

  /* ---------- People: a film that plays on the page ---------- */
  function initFilm(root) {
    if (root.dataset.fcpReady) return;
    root.dataset.fcpReady = '1';
    var stage = root.querySelector('[data-fpp-stage]');
    var poster = root.querySelector('[data-fpp-play]');
    var tpl = root.querySelector('template[data-fpp-video]');
    var kind = root.getAttribute('data-kind');
    var id = root.getAttribute('data-id');
    var video = null;
    if (!kind) return;

    function embed(t) {
      var src = kind === 'youtube'
        ? 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1&start=' + (t || 0)
        : 'https://player.vimeo.com/video/' + encodeURIComponent(id) + '?autoplay=1#t=' + (t || 0) + 's';
      var old = stage.querySelector('iframe');
      if (old) old.remove();
      var f = document.createElement('iframe');
      f.className = 'fpp-film__video';
      f.src = src;
      f.title = poster ? poster.getAttribute('aria-label') : 'Film';
      f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      f.allowFullscreen = true;
      stage.appendChild(f);
    }

    function play(t) {
      if (poster) poster.hidden = true;
      root.classList.add('is-playing');
      if (kind === 'shopify') {
        if (!video && tpl) {
          stage.appendChild(tpl.content.cloneNode(true));
          video = stage.querySelector('video');
        }
        if (!video) return;
        if (typeof t === 'number') video.currentTime = t;
        var pr = video.play();
        if (pr && pr.catch) pr.catch(function () {});
      } else {
        embed(t);
      }
    }

    if (poster) poster.addEventListener('click', function () { play(); });
    root.querySelectorAll('[data-fpp-t]').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('[data-fpp-t]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        play(parseInt(b.getAttribute('data-fpp-t'), 10) || 0);
        if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  /* ---------- People: a film in a pop-up (button data-fpp-open="<dialog id>") ---------- */
  function embedSrc(kind, id, t) {
    return kind === 'youtube'
      ? 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1&start=' + (t || 0)
      : 'https://player.vimeo.com/video/' + encodeURIComponent(id) + '?autoplay=1#t=' + (t || 0) + 's';
  }

  function openDialog(dlg, opener) {
    var stage = dlg.querySelector('[data-fpp-dstage]');
    var kind = dlg.getAttribute('data-kind');
    stage.innerHTML = '';
    if (kind === 'shopify') {
      var tpl = dlg.querySelector('template[data-fpp-video]');
      if (tpl) stage.appendChild(tpl.content.cloneNode(true));
      var v = stage.querySelector('video');
      if (v) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    } else {
      var f = document.createElement('iframe');
      f.className = 'fpp-film__video';
      f.src = embedSrc(kind, dlg.getAttribute('data-id'), 0);
      f.title = dlg.getAttribute('aria-label') || 'Film';
      f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      f.allowFullscreen = true;
      stage.appendChild(f);
    }
    dlg._opener = opener;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    document.documentElement.classList.add('fpp-locked');
  }

  function initDialog(dlg) {
    if (dlg.dataset.fcpReady) return;
    dlg.dataset.fcpReady = '1';
    function stop() {
      dlg.querySelector('[data-fpp-dstage]').innerHTML = '';
      document.documentElement.classList.remove('fpp-locked');
      if (dlg._opener) dlg._opener.focus();
    }
    dlg.addEventListener('close', stop);
    dlg.querySelector('[data-fpp-close]').addEventListener('click', function () { dlg.close ? dlg.close() : (dlg.removeAttribute('open'), stop()); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg && dlg.close) dlg.close(); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-fpp-open]') : null;
    if (!b) return;
    var dlg = document.getElementById(b.getAttribute('data-fpp-open'));
    if (!dlg) return;
    e.preventDefault();
    initDialog(dlg);
    openDialog(dlg, b);
  });

  /* ---------- People: brand stories (silent excerpts, show more) ---------- */
  function initStories(root) {
    if (root.__fppStories) return;
    root.__fppStories = true;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var clips = root.querySelectorAll('video.fpp-story__clip');
    clips.forEach(function (v) {
      v.muted = true;
      v.setAttribute('muted', '');
      v.setAttribute('aria-hidden', 'true');
      v.setAttribute('tabindex', '-1');
      v.addEventListener('playing', function () { v.classList.add('is-on'); });
    });
    if (!calm && clips.length && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting) {
            var p = v.play();
            if (p && p.catch) p.catch(function () {});
          } else {
            v.pause();
          }
        });
      }, { threshold: 0.5 });
      clips.forEach(function (v) { io.observe(v); });
    }
    function showAll() {
      root.querySelectorAll('[data-fpp-more-item]').forEach(function (el) { el.hidden = false; });
      var more = root.querySelector('[data-fpp-more]');
      if (more) more.parentNode.hidden = true;
    }
    var more = root.querySelector('[data-fpp-more]');
    if (more) more.addEventListener('click', function () {
      var first = root.querySelector('[data-fpp-more-item][hidden]');
      showAll();
      if (first) {
        var b = first.querySelector('h2');
        if (b) { b.setAttribute('tabindex', '-1'); b.focus({ preventScroll: true }); }
        first.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      }
    });
    root.querySelectorAll('[data-fpp-jump]').forEach(function (a) {
      a.addEventListener('click', function () {
        var el = document.getElementById((a.getAttribute('href') || '').slice(1));
        if (el && el.hidden) showAll();
      });
    });
  }

  /* ---------- Culture: soundtrack (Spotify loads only on press) ---------- */
  function initSound(root) {
    if (root.__fcuSound) return;
    root.__fcuSound = true;
    var btn = root.querySelector('[data-fcu-play]');
    var src = root.getAttribute('data-src');
    if (!btn || !src) return;
    btn.addEventListener('click', function () {
      var box = root.querySelector('[data-fcu-player]');
      var f = document.createElement('iframe');
      f.src = src;
      f.title = root.getAttribute('data-title') || 'Spotify';
      f.height = root.getAttribute('data-height') || '352';
      f.width = '100%';
      f.setAttribute('frameborder', '0');
      f.setAttribute('allow', 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture');
      f.setAttribute('loading', 'lazy');
      box.appendChild(f);
      box.hidden = false;
      root.classList.add('is-playing');
      root.querySelector('[data-fcu-before]').hidden = true;
      f.focus();
    });
  }

  /* ---------- Culture: classics (category chips, show all) ---------- */
  function initClassics(root) {
    if (root.__fcuClassics) return;
    root.__fcuClassics = true;
    var first = parseInt(root.getAttribute('data-first'), 10) || 8;
    var items = [].slice.call(root.querySelectorAll('[data-fcu-item]'));
    var more = root.querySelector('[data-fcu-more]');
    var all = false, cat = '';
    function draw() {
      var n = 0;
      items.forEach(function (el) {
        var fits = !cat || el.getAttribute('data-cat') === cat;
        if (fits) n++;
        el.hidden = !fits || (!all && !cat && n > first);
      });
      if (more) more.parentNode.hidden = all || !!cat || items.length <= first;
    }
    root.querySelectorAll('[data-fcu-cat]').forEach(function (b) {
      b.addEventListener('click', function () {
        cat = b.getAttribute('data-fcu-cat');
        root.querySelectorAll('[data-fcu-cat]').forEach(function (x) {
          var on = x === b;
          x.classList.toggle('is-active', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        draw();
      });
    });
    if (more) more.addEventListener('click', function () { all = true; draw(); });
  }

  function run(scope) {
    (scope || document).querySelectorAll('[data-fcp-grid]').forEach(initGrid);
    (scope || document).querySelectorAll('[data-fcp-map]').forEach(initMap);
    (scope || document).querySelectorAll('[data-fpp-film]').forEach(initFilm);
    (scope || document).querySelectorAll('[data-fpp-dialog]').forEach(initDialog);
    (scope || document).querySelectorAll('[data-fpp-stories]').forEach(initStories);
    (scope || document).querySelectorAll('[data-fcu-sound]').forEach(initSound);
    (scope || document).querySelectorAll('[data-fcu-classics]').forEach(initClassics);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { run(); });
  else run();
  document.addEventListener('shopify:section:load', function (e) { run(e.target); });
})();

/* The map of a book about one street: a bar of years, a street plan with what
   stood where in the year on show, and the row of shops along the street.
   Loaded only for books with "eras"; same interface as MapView.
   Depends on window.L, window.BookLogic, window.MapView and window.STREETS. */
(function () {
  'use strict';
  var BL = window.BookLogic;
  var LABEL_MIN_ZOOM = 16;
  var CHAR = 12.5; // pixels a Chinese character takes in a 12px label
  var LINE = 14;
  var M_PER_DEGREE = 111320;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function narrow() { return window.matchMedia('(max-width: 760px)').matches; }

  var ruler = document.createElement('canvas').getContext('2d');
  ruler.font = '600 12px -apple-system, "PingFang SC", sans-serif';
  function textLength(text) {
    return Math.max(ruler.measureText(text).width, 0) + text.length * (CHAR - 12);
  }

  // options: { book, fitZoom }
  function create(container, handlers, options) {
    var book = options.book;
    var plan = window.STREETS[book.streets];
    var kinds = {};
    book.kinds.forEach(function (k) { kinds[k.id] = k; });

    // The bar and the row sit above and below the map, in one column with it.
    var wrap = container.parentNode;
    var column = el('div', 'street-column');
    var bar = el('nav', 'eras');
    var strip = el('section', 'strip');
    // On a phone the legend would cover the map, so there it opens on a tap.
    var legend = el('details', 'legend');
    var legendItems = el('div', 'legend-items');
    legend.appendChild(el('summary', '', '图例'));
    legend.appendChild(legendItems);
    legend.open = !window.matchMedia('(max-width: 760px)').matches;
    bar.setAttribute('aria-label', '年代');
    wrap.parentNode.insertBefore(column, wrap);
    column.appendChild(bar);
    column.appendChild(wrap);
    column.appendChild(strip);
    wrap.appendChild(legend);

    var edges = L.latLngBounds(plan.bounds).pad(0.1);
    var map = L.map(container, { zoomSnap: 0.1, zoomDelta: 0.5, minZoom: narrow() ? 14.5 : 15, maxZoom: 20, maxBounds: edges });
    map.attributionControl.addAttribution('街道 &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 贡献者');
    var ground = streetPlan(map, plan);
    var base = window.MapView.BASEMAPS[0];
    var today = L.tileLayer(base.url, Object.assign({}, base.options, { maxZoom: 20, maxNativeZoom: 19, className: 'today-map' }));
    var tileErrorReported = false;
    today.on('tileerror', function () {
      if (tileErrorReported) return;
      tileErrorReported = true;
      handlers.onTileError();
    });
    ground.addTo(map);
    L.control.layers({ '街道示意': ground, '今天的地图': today }, null, { position: 'topright', collapsed: narrow() }).addTo(map);

    var moves = L.layerGroup().addTo(map);
    var dots = L.layerGroup().addTo(map);
    var names = L.layerGroup().addTo(map);
    strip.hidden = true;
    var shown = []; // [{sign, size, on, featured}] of the year on show
    var current = null; // the last state drawn

    function at(sign) { return [sign.lat, sign.lng]; }

    function draw(b, progress, chapter, state) {
      var eraChanged = !current || current.era !== state.era;
      current = { era: state.era };
      if (!state.place && !map.options.maxBounds) map.setMaxBounds(edges);
      drawBar(progress, state.era, eraChanged);
      ground.showRails(!(eraOf(state.era) || {}).no_rails); // no year before reading starts
      moves.clearLayers();
      dots.clearLayers();
      shown = [];
      legend.hidden = !progress;
      var row = progress ? eraOf(state.era).row : null;
      var resized = strip.hidden === !!row;
      strip.hidden = !row;
      if (!progress) {
        names.clearLayers();
        return;
      }
      var inChapter = chapter ? BL.chapterPlaceIds(book, chapter) : [];
      var read = BL.visiblePlaceIds(book, progress);
      var kin = state.place ? BL.kinOf(book, state.place, progress) : [];
      shown = BL.eraSigns(book, state.era).map(function (sign) {
        var known = read.indexOf(sign.place) >= 0;
        return {
          sign: sign,
          on: state.sign === sign || !!state.place && sign.place === state.place,
          kin: kin.indexOf(sign.place) >= 0,
          featured: inChapter.indexOf(sign.place) >= 0,
          known: known,
          size: inChapter.indexOf(sign.place) >= 0 ? 15 : known ? 13 : sign.name ? 11 : 9
        };
      });
      drawMoves(state.era);
      shown.forEach(drawDot);
      drawLegend(state.era);
      if (row) drawStrip(state.era, row, eraChanged);
      if (resized) map.invalidateSize({ animate: false }); // the strip takes its height from the map
      drawNames();
    }

    function drawBar(progress, era, scroll) {
      var open = BL.openEras(book, progress);
      var focused = bar.contains(document.activeElement) && document.activeElement.dataset.era;
      bar.textContent = '';
      var active = null;
      book.eras.forEach(function (e, i) {
        if (i) {
          var span = el('div', 'era-span');
          if (e.since) span.appendChild(el('b', null, e.since));
          bar.appendChild(span);
        }
        var b = el('button', 'era', e.label);
        b.type = 'button';
        b.dataset.era = e.id;
        b.disabled = open.indexOf(e.id) < 0;
        if (b.disabled) b.setAttribute('aria-label', e.label + '，还没读到');
        else b.setAttribute('aria-pressed', String(e.id === era));
        b.addEventListener('click', function () { handlers.onEra(e.id); });
        bar.appendChild(b);
        if (e.id === era) active = b;
        if (e.id === focused) b.focus({ preventScroll: true });
      });
      if (active && scroll) bar.scrollLeft = active.offsetLeft - bar.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
    }

    function drawMoves(era) {
      BL.movedSigns(book, era).forEach(function (m) {
        L.polyline(BL.arcPoints(m.from, m.to), {
          color: '#a63a0b', weight: 1.8, dashArray: '5 4', opacity: 0.8, interactive: false
        }).addTo(moves);
        L.marker(m.from, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'sign ghost', iconSize: [13, 13] }) }).addTo(moves);
      });
    }

    function drawDot(d) {
      var s = d.sign;
      var kind = kinds[s.kind];
      var cls = ['sign', 'kind-' + kind.color, 'shape-' + kind.shape];
      if (!s.name) cls.push('unnamed');
      if (d.on) cls.push('on');
      if (d.kin) cls.push('kin');
      var marker = L.marker(at(s), {
        interactive: !!s.name, keyboard: !!s.name, title: s.name || '',
        zIndexOffset: d.on ? 900 : d.featured ? 500 : d.known ? 300 : 0,
        icon: L.divIcon({ className: cls.join(' '), iconSize: [d.size, d.size] })
      }).addTo(dots);
      if (!s.name) return;
      marker.getElement().setAttribute('aria-label', s.name + '，' + kind.name);
      marker.on('click', function () { handlers.onSign(s); });
      marker.getElement().addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        handlers.onSign(s); // draws the dots afresh, so the focus moves to the new one
        var again = container.querySelector('.sign.on[tabindex]');
        if (again) again.focus({ preventScroll: true });
      });
    }

    // Where the name of a sign may go: away from the street it faces.
    function spots(d) {
      var p = map.latLngToContainerPoint(at(d.sign));
      var w = textLength(d.sign.name);
      var gap = d.size / 2 + 3;
      function flat(left, top) { return { left: left, top: top, right: left + w, bottom: top + LINE }; }
      function tall(top) { return { left: p.x - 7, top: top, right: p.x + 7, bottom: top + w, tall: true }; }
      var right = flat(p.x + gap, p.y - 7);
      var left = flat(p.x - gap - w, p.y - 7);
      var below = flat(p.x - w / 2, p.y + gap);
      var above = flat(p.x - w / 2, p.y - gap - LINE);
      if (d.sign.side === 'S') return [tall(p.y + gap), below, right];
      if (d.sign.side === 'N') return [tall(p.y - gap - w), above, right];
      if (d.sign.side === 'E') return [right, below];
      if (d.sign.side === 'W') return [left, below];
      return [right, left, below, above];
    }

    // Names that fit at this zoom; the others appear on zooming in. Dots are
    // never covered, and street names take what is left.
    function drawNames() {
      names.clearLayers();
      var far = map.getZoom() < LABEL_MIN_ZOOM; // only the names being read about
      var size = map.getSize();
      function inView(b) { return b.left > 2 && b.right < size.x - 2 && b.top > 2 && b.bottom < size.y - 2; }
      var labels = [];
      var texts = {};
      function rank(d) { return d.on ? 0 : d.featured ? 1 : d.known ? 2 : 3; }
      shown.filter(function (d) { return d.sign.name && (!far || d.on || d.featured); })
        .sort(function (a, b) { return rank(a) - rank(b); })
        .forEach(function (d, i) {
          texts['name' + i] = { text: d.sign.name, cls: 'sign-name' + (d.featured || d.on ? ' featured' : '') };
          labels.push({ id: 'name' + i, boxes: spots(d).filter(inView) });
        });
      (far ? [] : book.street_names || []).forEach(function (street, i) {
        var w = textLength(street.name) * 1.35;
        texts['street' + i] = { text: street.name, cls: 'street-name' };
        labels.push({ id: 'street' + i, boxes: street.spots.map(function (spot) {
          var p = map.latLngToContainerPoint(spot);
          return street.vertical ?
            { left: p.x - 7, right: p.x + 7, top: p.y - w / 2, bottom: p.y + w / 2, tall: true } :
            { left: p.x - w / 2, right: p.x + w / 2, top: p.y - 7, bottom: p.y + 7 };
        }).filter(inView) });
      });
      var placed = BL.pickLabels(labels, 1, shown.map(function (d) {
        var p = map.latLngToContainerPoint(at(d.sign));
        return { left: p.x - 4, right: p.x + 4, top: p.y - 4, bottom: p.y + 4 };
      }));
      labels.forEach(function (l) {
        if (!(l.id in placed)) return;
        var box = l.boxes[placed[l.id]];
        var text = el('span', texts[l.id].cls + (box.tall ? ' tall' : ''), texts[l.id].text);
        L.marker(map.containerPointToLatLng([box.left, box.top]), {
          interactive: false, keyboard: false, zIndexOffset: 1000,
          icon: L.divIcon({ className: 'name-anchor', iconSize: [0, 0], html: text })
        }).addTo(names);
      });
    }

    function drawLegend(era) {
      legendItems.textContent = '';
      function item(cls, text) {
        var span = el('span');
        span.appendChild(el('i', cls));
        span.appendChild(document.createTextNode(text));
        legendItems.appendChild(span);
      }
      book.kinds.forEach(function (k) {
        if (shown.some(function (d) { return d.sign.kind === k.id; })) item('sign kind-' + k.color + ' shape-' + k.shape, k.name);
      });
      var unnamed = shown.filter(function (d) { return !d.sign.name; })[0];
      if (unnamed) item('sign unnamed kind-' + kinds[unnamed.sign.kind].color + ' shape-dot', '店名认不出');
      if (BL.movedSigns(book, era).length) item('sign ghost', '搬走前的旧址');
      var source = eraOf(era).source;
      if (source) legendItems.appendChild(el('span', 'source', source));
    }

    function eraOf(id) { return book.eras.filter(function (e) { return e.id === id; })[0]; }

    function drawStrip(era, row, scroll) {
      var scrolled = scroll ? null : (strip.querySelector('.row') || {}).scrollLeft;
      strip.textContent = '';
      var signs = BL.rowSigns(book, era);
      var counted = row.count || book.kinds[0].id;
      // The old plan may leave out a stretch: that is not the same as no shops.
      function count(side) {
        if (row.missing === side) return '没有图';
        return signs[side].filter(function (s) { return s.kind === counted; }).length + ' 家';
      }

      var head = el('div', 'strip-head');
      var west = el('span', null, '← ' + book.row_ends.west + '　');
      west.appendChild(el('strong', null, '西段 ' + count('west')));
      var east = el('span');
      east.appendChild(el('strong', null, '东段 ' + count('east')));
      east.appendChild(document.createTextNode('　' + book.row_ends.east + ' →'));
      head.appendChild(west);
      // A phone has room for about six characters between the two counts.
      var title = el('span', 'strip-title');
      title.appendChild(el('span', 'strip-more', row.title + '，沿街一排'));
      title.appendChild(el('span', 'strip-short', row.short || row.title));
      head.appendChild(title);
      head.appendChild(east);
      strip.appendChild(head);

      var line = el('div', 'row');
      ['west', 'east'].forEach(function (side) {
        var half = el('div', 'half');
        half.style.flexGrow = Math.max(signs[side].length, 8);
        if (!signs[side].length) half.appendChild(el('p', 'empty')).appendChild(el('span', null, row['empty_' + side] || '这一段没有书店'));
        signs[side].forEach(function (s) { half.appendChild(stripShop(s)); });
        line.appendChild(half);
        if (side === 'west') {
          var crossing = el('div', 'crossing');
          crossing.appendChild(el('span', null, book.row_ends.mark));
          line.appendChild(crossing);
        }
      });
      strip.appendChild(line);
      var on = line.querySelector('.on');
      if (scrolled !== null && scrolled !== undefined) line.scrollLeft = scrolled;
      var target = on || (scroll ? line.querySelector('.crossing') : null);
      if (!target) return;
      var box = target.getBoundingClientRect();
      var view = line.getBoundingClientRect();
      if (!on || box.left < view.left || box.right > view.right) {
        line.scrollLeft += box.left - view.left - (view.width - box.width) / 2;
      }
    }

    function stripShop(s) {
      var d = shown.filter(function (x) { return x.sign === s; })[0];
      var kind = kinds[s.kind];
      var cls = ['shop'];
      ['on', 'kin', 'featured'].forEach(function (k) { if (d[k]) cls.push(k); });
      var b = el('button', cls.join(' '));
      b.type = 'button';
      b.appendChild(el('i', 'sign kind-' + kind.color + ' shape-' + kind.shape + (s.name ? '' : ' unnamed')));
      if (s.name) {
        b.appendChild(el('span', null, s.name));
        b.setAttribute('aria-pressed', String(d.on));
        b.addEventListener('click', function () {
          handlers.onSign(s);
          var again = strip.querySelector('.shop.on');
          if (again) again.focus({ preventScroll: true });
        });
      } else {
        b.disabled = true;
        b.setAttribute('aria-label', '店名认不出');
      }
      return b;
    }

    map.on('moveend', drawNames);

    // The stretch of street the book is about; on a phone only the middle of
    // it, close enough to read the names. A year with few signs, spread wide,
    // may have a frame of its own.
    function homeView(era) {
      var own = (eraOf(era || current && current.era) || {}).frame;
      var frame = L.latLngBounds(own || book.frame);
      if (narrow() && !own) return { center: L.latLng(frame.getCenter().lat, book.row_ends.mark_lng + 0.0005), zoom: 17.9 };
      return { center: frame.getCenter(), zoom: map.getBoundsZoom(frame, false, L.point(8, 8)) };
    }

    function home(era) {
      var view = homeView(era);
      map.setView(view.center, view.zoom);
    }

    function placeAt(id) {
      return at(BL.signOf(book, id, current && current.era) || book.places[id]);
    }

    // The usual stretch will do, unless it leaves some of the places out or they
    // stand in one alley and their signs would cover each other.
    function fitPlaces(b, ids) {
      map.invalidateSize({ pan: false });
      var view = homeView();
      if (current) view = viewOf(ids.map(placeAt), view);
      map.setView(view.center, view.zoom);
    }

    function viewOf(points, view) {
      var half = map.getSize().divideBy(2);
      var middle = map.project(view.center, view.zoom);
      var spots = points.map(function (p) { return map.project(p, view.zoom).subtract(middle); });
      var out = spots.some(function (s) { return Math.abs(s.x) > half.x - 20 || Math.abs(s.y) > half.y - 20; });
      var crowded = spots.some(function (s, i) {
        return spots.slice(i + 1).some(function (other) { return s.distanceTo(other) < 14; });
      });
      if (!out && !crowded) return view;
      // Clear of the buttons; on a wide map also of the legend, below the names.
      var room = narrow() ? L.point(120, 60) : L.point(140, 190);
      var lift = narrow() ? 0 : 55;
      function zoomFor(some) { return map.getBoundsZoom(L.latLngBounds(some), false, room); }
      // One place far away would push the others out of view: leave it for its card.
      var near = points.slice().sort(function (a, c) { return map.distance(view.center, a) - map.distance(view.center, c); });
      while (near.length > 1 && zoomFor(near) <= map.getMinZoom()) near.pop();
      var zoom = Math.min(zoomFor(near), crowded ? 19.5 : view.zoom);
      if (!out && zoom <= view.zoom) return view;
      var center = map.project(L.latLngBounds(near).getCenter(), zoom).add([0, lift]);
      return { center: map.unproject(center, zoom), zoom: zoom };
    }

    // The card may cover most of a phone's map, so the edges give way until it closes.
    function reveal(b, id, right, bottom) {
      map.setMaxBounds(null);
      map.panInside(placeAt(id), { paddingTopLeft: [60, 40], paddingBottomRight: [right + 40, bottom + 30] });
    }

    function resize() { map.invalidateSize(); }

    return { draw: draw, home: home, fitPlaces: fitPlaces, reveal: reveal, resize: resize };
  }

  // Streets as wide as they are on the ground, water and railways, on a plain ground.
  function streetPlan(map, plan) {
    var pane = map.createPane('streets');
    pane.style.zIndex = 210;
    pane.style.pointerEvents = 'none';
    var renderer = L.svg({ pane: 'streets', padding: 0.6 });
    var group = L.layerGroup();
    var lines = []; // [layer, metres, extra pixels]
    function add(data, metres, extra, color, dash) {
      var layer = L.polyline(data, { renderer: renderer, pane: 'streets', color: color, dashArray: dash || null, interactive: false });
      lines.push([layer, metres, extra]);
      group.addLayer(layer);
    }
    plan.water.forEach(function (w) { add(w.lines, w.width, 0, '#b9d4dd'); });
    plan.roads.forEach(function (r) { add(r.lines, r.width, 2.4, '#d8cfb8'); });
    plan.roads.forEach(function (r) { add(r.lines, r.width, 0, '#fffefa'); });
    add(plan.rails, 1.5, 1, '#a9a18c', '7 4');
    var rails = lines[lines.length - 1][0];
    function widths() {
      var size = map.getZoom();
      if (size === undefined) return;
      var metresPerPixel = 360 * M_PER_DEGREE * Math.cos(plan.bounds[0][0] * Math.PI / 180) / 256 / Math.pow(2, size);
      lines.forEach(function (l) { l[0].setStyle({ weight: Math.max(1, l[1] / metresPerPixel + l[2]) }); });
    }
    map.on('zoomend viewreset', widths);
    // The oldest years come before the railway.
    group.showRails = function (on) {
      if (on === group.hasLayer(rails)) return;
      if (on) { group.addLayer(rails); widths(); } else group.removeLayer(rails);
    };
    return group;
  }

  window.StreetView = { create: create };
})();

/* Leaflet map: base layers, route legs and place markers.
   Depends on window.L and window.BookLogic. */
(function () {
  'use strict';
  var BL = window.BookLogic;

  // Base maps. Change tile URLs and attributions here only.
  var BASEMAPS = [
    {
      name: '简洁',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      options: {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012'
      }
    },
    {
      name: '地形',
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      options: {
        subdomains: 'abc', maxZoom: 17,
        attribution: 'Map data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM | Map style &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
      }
    },
    {
      name: '卫星',
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      options: {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
      }
    }
  ];
  var COLORS = { route: '#d9480f', highlight: '#c2255c', muted: '#c9b8ae' };
  var LABEL_MIN_ZOOM = 6;
  var LABEL_GAP = 1;
  var LABEL_OFFSET = 6;
  var LABEL_DISTANCE = LABEL_OFFSET + 6; // from dot to name: Leaflet adds a 6px margin

  // options: { basemap: name of the one to start with, fitZoom: closest zoom when framing places }
  function create(container, handlers, options) {
    // No view yet: the first fitPlaces sets it, so call that before draw.
    var map = L.map(container, { worldCopyJump: true, zoomSnap: 0.5 });
    var baseLayers = {};
    var tileErrorReported = false;
    var first = BASEMAPS.filter(function (b) { return b.name === options.basemap; })[0] || BASEMAPS[0];
    BASEMAPS.forEach(function (b) {
      var layer = L.tileLayer(b.url, b.options);
      layer.on('tileerror', function () {
        if (tileErrorReported) return;
        tileErrorReported = true;
        handlers.onTileError();
      });
      baseLayers[b.name] = layer;
      if (b === first) layer.addTo(map);
    });
    var narrow = window.matchMedia('(max-width: 760px)').matches;
    L.control.layers(baseLayers, null, { position: 'topright', collapsed: narrow }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);

    var routeLayer = L.layerGroup().addTo(map);
    var placeLayer = L.layerGroup().addTo(map);

    var labels = []; // [{id, tooltip, inChapter}], most important first

    // Shows the names that fit at this zoom; the others appear on zooming in.
    // Names go to the right of their dot; the open chapter's may also go left.
    function updateLabels() {
      var show = map.getZoom() >= LABEL_MIN_ZOOM;
      container.classList.toggle('show-labels', show);
      if (!show) return;
      var spots = BL.pickLabels(labels.map(function (l) {
        var el = l.tooltip.getElement();
        var w = el.offsetWidth;
        var h = el.offsetHeight;
        var at = map.latLngToLayerPoint(l.tooltip.getLatLng());
        var boxes = [at.x + LABEL_DISTANCE, at.x - LABEL_DISTANCE - w].map(function (left) {
          return { left: left, right: left + w, top: at.y, bottom: at.y + h };
        });
        return { id: l.id, boxes: l.inChapter ? boxes : boxes.slice(0, 1) };
      }), LABEL_GAP);
      labels.forEach(function (l) {
        var direction = spots[l.id] === 1 ? 'left' : 'right';
        if (l.tooltip.options.direction !== direction) {
          l.tooltip.options.direction = direction;
          l.tooltip.options.offset = [direction === 'left' ? -LABEL_OFFSET : LABEL_OFFSET, 0];
          l.tooltip.update();
        }
        l.tooltip.getElement().classList.toggle('no-room', !(l.id in spots));
      });
    }
    map.on('zoomend', updateLabels);
    updateLabels();

    var zooming = false;
    map.on('zoomstart', function () { zooming = true; });
    map.on('zoomend', function () { zooming = false; });

    function latlng(book, id) {
      var p = book.places[id];
      return [p.lat, p.lng];
    }

    function draw(book, progress, chapter) {
      routeLayer.clearLayers();
      placeLayer.clearLayers();
      labels = [];
      if (!progress) return;

      BL.buildLegs(book, progress).forEach(function (leg) {
        var a = latlng(book, leg.from);
        var b = latlng(book, leg.to);
        var style = BL.legStyle(leg.mode);
        var on = chapter === leg.chapter;
        L.polyline(leg.mode === 'plane' ? BL.arcPoints(a, b) : [a, b], {
          color: chapter ? (on ? COLORS.highlight : COLORS.muted) : COLORS.route,
          weight: style.weight + (on ? 2 : 0),
          dashArray: style.dashArray,
          opacity: 0.9,
          interactive: false
        }).addTo(routeLayer);
      });

      var tooltips = {};
      var inChapter = chapter ? BL.chapterPlaceIds(book, chapter) : null;
      BL.visiblePlaceIds(book, progress).forEach(function (id) {
        var p = book.places[id];
        var color = !inChapter ? COLORS.route
          : (inChapter.indexOf(id) >= 0 ? COLORS.highlight : COLORS.muted);
        var label = document.createElement('span');
        label.textContent = p.name;
        var marker = L.circleMarker([p.lat, p.lng], {
          radius: 5,
          color: color,
          weight: 2,
          fillColor: p.precision === 'approx' ? '#ffffff' : color,
          fillOpacity: 1
        })
          .bindTooltip(label, { permanent: true, direction: 'right', offset: [LABEL_OFFSET, 0], className: 'place-label' })
          .on('click', function () { handlers.onPlaceClick(id); })
          .addTo(placeLayer);
        tooltips[id] = marker.getTooltip();
        // Larger invisible target so markers are easy to tap.
        L.circleMarker([p.lat, p.lng], {
          radius: 12,
          stroke: false,
          fillColor: '#000',
          fillOpacity: 0.001
        })
          .on('click', function () { handlers.onPlaceClick(id); })
          .addTo(placeLayer);
      });
      labels = BL.labelOrder(book, progress, chapter).map(function (id) {
        return { id: id, tooltip: tooltips[id], inChapter: !!inChapter && inChapter.indexOf(id) >= 0 };
      });
      updateLabels();
    }

    function fitPlaces(book, ids) {
      if (!ids.length) return;
      map.invalidateSize({ pan: false }); // the sidebar may have changed the map's height
      var pts = ids.map(function (id) { return latlng(book, id); });
      if (pts.length === 1) {
        map.setView(pts[0], options.fitZoom || 8);
      } else {
        map.fitBounds(pts, { padding: [40, 40], maxZoom: options.fitZoom || 9 });
      }
    }

    // Moves the map just enough to show a place clear of the card, which covers
    // `right` or `bottom` pixels of it.
    function reveal(book, id, right, bottom) {
      if (zooming) { // the end of a zoom would undo the move
        map.once('moveend', function () { reveal(book, id, right, bottom); });
        return;
      }
      map.panInside(latlng(book, id), { paddingTopLeft: [60, 30], paddingBottomRight: [right + 30, bottom + 30] });
    }

    function resize() {
      map.invalidateSize();
    }

    return { draw: draw, fitPlaces: fitPlaces, reveal: reveal, resize: resize };
  }

  window.MapView = { create: create, BASEMAPS: BASEMAPS };
})();

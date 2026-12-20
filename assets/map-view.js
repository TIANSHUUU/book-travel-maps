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

  function create(container, handlers) {
    var map = L.map(container, { worldCopyJump: true, zoomSnap: 0.5 }).setView([0, -70], 3);
    var baseLayers = {};
    var tileErrorReported = false;
    BASEMAPS.forEach(function (b, i) {
      var layer = L.tileLayer(b.url, b.options);
      layer.on('tileerror', function () {
        if (tileErrorReported) return;
        tileErrorReported = true;
        handlers.onTileError();
      });
      baseLayers[b.name] = layer;
      if (i === 0) layer.addTo(map);
    });
    var narrow = window.matchMedia('(max-width: 760px)').matches;
    L.control.layers(baseLayers, null, { position: 'topright', collapsed: narrow }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);

    var routeLayer = L.layerGroup().addTo(map);
    var placeLayer = L.layerGroup().addTo(map);

    function updateLabels() {
      container.classList.toggle('show-labels', map.getZoom() >= LABEL_MIN_ZOOM);
    }
    map.on('zoomend', updateLabels);
    updateLabels();

    function latlng(book, id) {
      var p = book.places[id];
      return [p.lat, p.lng];
    }

    function draw(book, progress, chapter) {
      routeLayer.clearLayers();
      placeLayer.clearLayers();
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

      var inChapter = chapter ? BL.chapterPlaceIds(book, chapter) : null;
      BL.visiblePlaceIds(book, progress).forEach(function (id) {
        var p = book.places[id];
        var color = !inChapter ? COLORS.route
          : (inChapter.indexOf(id) >= 0 ? COLORS.highlight : COLORS.muted);
        var label = document.createElement('span');
        label.textContent = p.name;
        L.circleMarker([p.lat, p.lng], {
          radius: 5,
          color: color,
          weight: 2,
          fillColor: p.precision === 'approx' ? '#ffffff' : color,
          fillOpacity: 1
        })
          .bindTooltip(label, { permanent: true, direction: 'right', offset: [6, 0], className: 'place-label' })
          .on('click', function () { handlers.onPlaceClick(id); })
          .addTo(placeLayer);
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
    }

    function fitPlaces(book, ids) {
      if (!ids.length) return;
      var pts = ids.map(function (id) { return latlng(book, id); });
      if (pts.length === 1) {
        map.setView(pts[0], 8);
      } else {
        map.fitBounds(pts, { padding: [40, 40], maxZoom: 9 });
      }
    }

    function resize() {
      map.invalidateSize();
    }

    return { draw: draw, fitPlaces: fitPlaces, resize: resize };
  }

  window.MapView = { create: create };
})();

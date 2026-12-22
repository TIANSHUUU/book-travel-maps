/* Pure functions shared by the pages: no DOM, no Leaflet.
   Loaded as a plain script in the browser (window.BookLogic)
   and with require() in Node tests. */
(function (root) {
  'use strict';

  var ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var MODES = ['train', 'bus', 'car', 'boat', 'plane', 'walk', 'horse'];
  var LEG_STYLES = {
    train: { weight: 3, dashArray: null },
    bus: { weight: 3, dashArray: '8 6' },
    car: { weight: 3, dashArray: '8 6' },
    boat: { weight: 3, dashArray: '1 7' },
    walk: { weight: 2, dashArray: '3 5' },
    horse: { weight: 2.5, dashArray: '2 4 8 4' },
    plane: { weight: 1.5, dashArray: null }
  };

  function parseBookId(search) {
    var id = new URLSearchParams(search || '').get('book');
    return id && ID_RE.test(id) ? id : null;
  }

  function clampProgress(value, total) {
    if (value === null || value === undefined || value === '') return null;
    var n = Math.round(Number(value));
    if (!isFinite(n)) return null;
    return Math.min(Math.max(n, 1), total);
  }

  function sortedChapters(book) {
    return book.chapters.slice().sort(function (a, b) { return a.n - b.n; });
  }

  function unique(list) {
    var seen = Object.create(null);
    return list.filter(function (x) {
      if (seen[x]) return false;
      seen[x] = true;
      return true;
    });
  }

  // A stop with a mode is joined to the stop before it in reading order,
  // across chapter boundaries. Same rule as build_legs in tools/check_book.py.
  function buildLegs(book, progress) {
    var legs = [];
    var prev = null;
    sortedChapters(book).forEach(function (ch) {
      if (!(ch.n <= progress)) return;
      ch.stops.forEach(function (stop) {
        if (prev !== null && stop.mode) {
          legs.push({ from: prev, to: stop.place, mode: stop.mode, chapter: ch.n });
        }
        prev = stop.place;
      });
    });
    return legs;
  }

  function visiblePlaceIds(book, progress) {
    var ids = [];
    sortedChapters(book).forEach(function (ch) {
      if (!(ch.n <= progress)) return;
      ch.stops.forEach(function (stop) { ids.push(stop.place); });
    });
    return unique(ids);
  }

  function chaptersOfPlace(book, placeId, progress) {
    return sortedChapters(book).filter(function (ch) {
      return ch.n <= progress && ch.stops.some(function (s) { return s.place === placeId; });
    }).map(function (ch) { return ch.n; });
  }

  function visibleVisits(place, progress) {
    return place.visits.filter(function (v) { return v.chapter <= progress; })
      .sort(function (a, b) { return a.chapter - b.chapter; });
  }

  function visibleCountryCodes(book, progress) {
    return unique(visiblePlaceIds(book, progress).map(function (id) {
      return book.places[id].country;
    }));
  }

  // The chapter's own stops plus the stop its first leg comes from.
  function chapterPlaceIds(book, n) {
    var ids = [];
    buildLegs(book, n).forEach(function (leg) {
      if (leg.chapter === n) ids.push(leg.from);
    });
    book.chapters.forEach(function (ch) {
      if (ch.n === n) ch.stops.forEach(function (s) { ids.push(s.place); });
    });
    return unique(ids);
  }

  function legStyle(mode) {
    return Object.prototype.hasOwnProperty.call(LEG_STYLES, mode) ? LEG_STYLES[mode] : LEG_STYLES.train;
  }

  // Quadratic curve from a to b ([lat, lng]), bowed sideways by 15% of the gap.
  function arcPoints(a, b, steps) {
    steps = steps || 24;
    var dLat = b[0] - a[0];
    var dLng = b[1] - a[1];
    var ctrl = [(a[0] + b[0]) / 2 + dLng * 0.15, (a[1] + b[1]) / 2 - dLat * 0.15];
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var u = 1 - t;
      pts.push([
        u * u * a[0] + 2 * u * t * ctrl[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * ctrl[1] + t * t * b[1]
      ]);
    }
    return pts;
  }

  function yearLabel(year, kind) {
    var when = year ? year + ' 年' : '当年';
    return kind === 'at_the_time' ? when + '前后的时局' : when + '与今天';
  }

  function googleMapsUrl(place) {
    return 'https://www.google.com/maps/search/?api=1&query=' + place.lat + ',' + place.lng;
  }

  function wikiUrl(place) {
    if (typeof place.wiki === 'string' && place.wiki.indexOf('https://') === 0) return place.wiki;
    return 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(place.name_original);
  }

  function paragraphs(text) {
    return String(text || '').split(/\n+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  var api = {
    MODES: MODES,
    parseBookId: parseBookId,
    clampProgress: clampProgress,
    buildLegs: buildLegs,
    visiblePlaceIds: visiblePlaceIds,
    chaptersOfPlace: chaptersOfPlace,
    visibleVisits: visibleVisits,
    visibleCountryCodes: visibleCountryCodes,
    chapterPlaceIds: chapterPlaceIds,
    legStyle: legStyle,
    arcPoints: arcPoints,
    yearLabel: yearLabel,
    googleMapsUrl: googleMapsUrl,
    wikiUrl: wikiUrl,
    paragraphs: paragraphs
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BookLogic = api;
  }
})(typeof window !== 'undefined' ? window : this);

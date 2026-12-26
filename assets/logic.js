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

  // [11, 12, 13, 15] -> '11–13、15'
  function numberRanges(list) {
    var runs = [];
    list.forEach(function (n) {
      var last = runs[runs.length - 1];
      if (last && n === last[1] + 1) last[1] = n;
      else runs.push([n, n]);
    });
    return runs.map(function (r) {
      return r[1] - r[0] > 1 ? r[0] + '–' + r[1] : r[0] === r[1] ? String(r[0]) : r[0] + '、' + r[1];
    }).join('、');
  }

  // Where a place was visited in many chapters, the visit of the open chapter
  // is shown alone and the rest are folded. Null: show them all.
  var VISITS_SHOWN = 4;
  function leadVisit(place, progress, chapter) {
    var visits = visibleVisits(place, progress);
    if (visits.length <= VISITS_SHOWN) return null;
    return visits.filter(function (v) { return v.chapter === chapter; })[0] || null;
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

  // Which place names win when there is no room for all of them: big cities
  // ("major" places), then the open chapter's places, then places visited in
  // more of the chapters read so far, then reading order.
  function labelOrder(book, progress, chapter) {
    var inChapter = chapter ? chapterPlaceIds(book, chapter) : [];
    return visiblePlaceIds(book, progress).map(function (id, i) {
      return {
        id: id,
        major: book.places[id].major ? 1 : 0,
        inChapter: inChapter.indexOf(id) >= 0 ? 1 : 0,
        visits: chaptersOfPlace(book, id, progress).length,
        i: i
      };
    }).sort(function (a, b) {
      return b.major - a.major || b.inChapter - a.inChapter || b.visits - a.visits || a.i - b.i;
    }).map(function (p) { return p.id; });
  }

  // labels: [{id, boxes}], most important first; boxes are the spots where the
  // name may go, best first. Returns {id: index of its box} for the names that
  // fit without covering an earlier one, at least gap pixels apart, nor the
  // boxes in `blocked`.
  function pickLabels(labels, gap, blocked) {
    var taken = (blocked || []).slice();
    var spots = {};
    function free(b) {
      return !taken.some(function (t) {
        return b.left < t.right + gap && b.right > t.left - gap &&
          b.top < t.bottom + gap && b.bottom > t.top - gap;
      });
    }
    labels.forEach(function (label) {
      for (var i = 0; i < label.boxes.length; i++) {
        if (free(label.boxes[i])) {
          taken.push(label.boxes[i]);
          spots[label.id] = i;
          return;
        }
      }
    });
    return spots;
  }

  // A book may be split into parts (its own sections, such as seasons), each
  // given by its first chapter. The subtitle of an unread part stays hidden.
  function bookParts(book, progress) {
    var parts = book.parts || [];
    return parts.map(function (part, i) {
      var unread = !(part.from <= progress);
      return {
        title: part.title,
        subtitle: unread ? '' : part.subtitle || '',
        from: part.from,
        to: i + 1 < parts.length ? parts[i + 1].from - 1 : book.chapters.length,
        unread: unread
      };
    });
  }

  function partIndex(book, n) {
    var index = -1;
    (book.parts || []).forEach(function (part, i) {
      if (n !== null && part.from <= n) index = i;
    });
    return index;
  }

  // Which parts the chapter list shows open once progress moves from `before`
  // to `after`: only the new one when the reader changes part.
  function openPartsAfter(book, open, before, after) {
    var index = partIndex(book, after);
    if (index === partIndex(book, before)) return open;
    return index < 0 ? [] : [index];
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

  // The year the "then and now" texts look back to: the trip itself, unless the
  // book retraces an older journey and names that journey's year.
  function thenYear(book) {
    return book.then_label || book.then_year || book.travel_year;
  }

  function travelLabel(book) {
    return book.travel_label || (book.travel_year ? book.travel_year + ' 年旅行' : '');
  }

  // What the numbered entries are called: 章, or 节 for a book whose own
  // chapters are its parts.
  function chapterUnit(book) {
    return book.chapter_unit || '章';
  }

  function yearLabel(year, kind) {
    var when = typeof year === 'string' ? year : (year ? year + ' 年' : '当年');
    return kind === 'at_the_time' ? when + '前后的时局' : when + '与今天';
  }

  // The chapter's stops that have an altitude, in travel order, starting where
  // its first leg starts. Empty when there is no climb or descent to show.
  function chapterProfile(book, n) {
    var stops = [];
    buildLegs(book, n).forEach(function (leg) {
      if (leg.chapter === n && !stops.length) stops.push(leg.from);
    });
    book.chapters.forEach(function (ch) {
      if (ch.n !== n) return;
      if (!(ch.stops[0] && ch.stops[0].mode)) stops = [];
      ch.stops.forEach(function (s) { stops.push(s.place); });
    });
    var points = stops.filter(function (id) { return book.places[id].elevation !== undefined; })
      .map(function (id) { return { id: id, elevation: book.places[id].elevation }; });
    var climbs = points.some(function (p) { return p.elevation !== points[0].elevation; });
    return climbs ? points : [];
  }

  // The altitude zones between low and high, cut to that range. `edge` tells
  // that the band's lower side is a real zone boundary.
  function profileBands(zones, low, high) {
    return (zones || []).map(function (z, i) {
      return {
        name: z.name,
        index: i,
        from: Math.max(low, z.from),
        to: Math.min(high, i + 1 < zones.length ? zones[i + 1].from : high),
        edge: z.from > low
      };
    }).filter(function (b) { return b.to > b.from; });
  }

  function zoneName(book, elevation) {
    var name = '';
    (book.altitude_zones || []).forEach(function (z) { if (elevation >= z.from) name = z.name; });
    return name;
  }

  // Plants seen at a place in the chapters read so far, each once, with the
  // notes of later visits added to the first one.
  function visiblePlants(place, progress, chapter) {
    var seen = [], now = [];
    visibleVisits(place, progress).forEach(function (v) {
      (v.plants || []).forEach(function (p) {
        if (v.chapter === chapter) now.push(p.name);
        var known = seen.filter(function (s) { return s.name === p.name; })[0];
        if (known) known.note += '；' + p.note;
        else seen.push({ name: p.name, note: p.note });
      });
    });
    function here(p) { return now.indexOf(p.name) >= 0; }
    return seen.filter(here).concat(seen.filter(function (p) { return !here(p); }));
  }

  function plantPhoto(plant) {
    var photo = plant && plant.photo;
    if (!photo) return null;
    var base = 'https://inaturalist-open-data.s3.amazonaws.com/photos/' + photo.id + '/';
    var ext = '.' + (photo.ext || 'jpg');
    return {
      small: base + 'small' + ext,
      medium: base + 'medium' + ext,
      page: 'https://www.inaturalist.org/photos/' + photo.id,
      credit: photo.credit
    };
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

  // Pieces of a title that should each stay on one line when it wraps.
  function titleChunks(title) {
    return title.match(/.+?(?:(?:：|，|——|！|？)(?!”)|$)/g) || [];
  }

  function haversineKm(a, b) {
    var r = Math.PI / 180;
    var dLat = (b[0] - a[0]) * r;
    var dLng = (b[1] - a[1]) * r;
    var h = Math.pow(Math.sin(dLat / 2), 2) +
      Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dLng / 2), 2);
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }

  function latLng(book, id) {
    var p = book.places[id];
    return [p.lat, p.lng];
  }

  // Whole-book numbers for the bookshelf: chapters, places, countries and
  // distance per travel mode (same legs as the map draws).
  function bookStats(book) {
    var kmByMode = {};
    var km = 0;
    buildLegs(book, Infinity).forEach(function (leg) {
      var d = haversineKm(latLng(book, leg.from), latLng(book, leg.to));
      kmByMode[leg.mode] = (kmByMode[leg.mode] || 0) + d;
      km += d;
    });
    var topMode = null;
    Object.keys(kmByMode).forEach(function (mode) {
      if (topMode === null || kmByMode[mode] > kmByMode[topMode]) topMode = mode;
    });
    var chapters = sortedChapters(book);
    var lastChapter = chapters[chapters.length - 1];
    var ids = visiblePlaceIds(book, Infinity);
    return {
      chapters: chapters.length,
      places: ids.length,
      countries: visibleCountryCodes(book, Infinity),
      eras: (book.eras || []).length,
      km: km,
      kmByMode: kmByMode,
      topMode: topMode,
      topModeShare: topMode ? kmByMode[topMode] / km : 0,
      firstPlace: ids.length ? ids[0] : null,
      lastPlace: lastChapter ? lastChapter.stops[lastChapter.stops.length - 1].place : null
    };
  }

  // SVG path of the whole route fitted into width x height (minus pad),
  // breaking the line wherever the map draws no leg.
  function routeSketch(book, width, height, pad) {
    pad = pad === undefined ? 4 : pad;
    var pts = [];
    var prev = null;
    sortedChapters(book).forEach(function (ch) {
      ch.stops.forEach(function (stop) {
        if (prev !== null && !stop.mode) {
          if (stop.place === prev) return;
          pts.push(null);
        }
        pts.push(latLng(book, stop.place));
        prev = stop.place;
      });
    });
    var real = pts.filter(Boolean);
    if (!real.length) return '';
    var lat0 = real.reduce(function (sum, q) { return sum + q[0]; }, 0) / real.length;
    var k = Math.cos(lat0 * Math.PI / 180);
    var xs = real.map(function (q) { return q[1] * k; });
    var ys = real.map(function (q) { return -q[0]; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs);
    var minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var spanX = maxX - minX || 1e-9;
    var spanY = maxY - minY || 1e-9;
    var scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY);
    var ox = (width - (maxX - minX) * scale) / 2;
    var oy = (height - (maxY - minY) * scale) / 2;
    var d = [];
    var move = true;
    pts.forEach(function (q) {
      if (!q) { move = true; return; }
      var x = ox + (q[1] * k - minX) * scale;
      var y = oy + (-q[0] - minY) * scale;
      d.push((move ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1));
      move = false;
    });
    return d.join(' ');
  }

  // SVG path of the highest stop of each chapter, for books that tell their
  // walks by altitude; it keeps to the middle two fifths of the height.
  function altitudeSketch(book, width, height, pad) {
    if (!(book.altitude_zones || []).length) return '';
    var tops = sortedChapters(book).map(function (ch) {
      return Math.max.apply(null, ch.stops.map(function (s) {
        var h = book.places[s.place].elevation;
        return h === undefined ? -Infinity : h;
      }));
    }).filter(isFinite);
    if (tops.length < 2) return '';
    var low = Math.min.apply(null, tops);
    var span = Math.max.apply(null, tops) - low || 1;
    return tops.map(function (h, i) {
      var x = pad + (width - 2 * pad) * i / (tops.length - 1);
      var y = height * (.7 - .4 * (h - low) / span);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join('');
  }

  // Books about a street have "eras" (years to switch between) and "signs"
  // (what stood where in each of them) instead of a route.

  // A year opens with the first chapter set in it; "open" ones always are.
  function openEras(book, progress) {
    if (!progress) return [];
    return book.eras.filter(function (era) {
      return era.open || book.chapters.some(function (ch) { return ch.era === era.id && ch.n <= progress; });
    }).map(function (era) { return era.id; });
  }

  function eraOfChapter(book, n) {
    var ch = book.chapters.filter(function (c) { return c.n === n; })[0];
    return ch && ch.era || null;
  }

  function eraSigns(book, era) {
    return (book.signs || []).filter(function (s) { return s.era === era; });
  }

  function signOf(book, id, era) {
    return eraSigns(book, era).filter(function (s) { return s.place === id; })[0] || null;
  }

  // The year to show a place in: the one on show if it has a sign there, else
  // the nearest open year, the later one if two are as near.
  function eraForPlace(book, id, era, progress) {
    var ids = book.eras.map(function (e) { return e.id; });
    var at = ids.indexOf(era);
    var best = null;
    openEras(book, progress).forEach(function (e) {
      if (!signOf(book, id, e)) return;
      if (best === null || Math.abs(ids.indexOf(e) - at) <= Math.abs(ids.indexOf(best) - at)) best = e;
    });
    return best;
  }

  function rowSigns(book, era) {
    var row = eraSigns(book, era).filter(function (s) { return s.row; })
      .sort(function (a, b) { return a.lng - b.lng; });
    var mark = book.row_ends ? book.row_ends.mark_lng : -Infinity;
    return {
      west: row.filter(function (s) { return s.lng < mark; }),
      east: row.filter(function (s) { return s.lng >= mark; })
    };
  }

  function movedSigns(book, era) {
    var ids = book.eras.map(function (e) { return e.id; });
    var earlier = ids.slice(0, ids.indexOf(era)).reverse();
    return eraSigns(book, era).filter(function (s) { return s.moved; }).map(function (s) {
      var from = earlier.map(function (e) { return signOf(book, s.place, e); }).filter(Boolean)[0];
      return from && { place: s.place, from: [from.lat, from.lng], to: [s.lat, s.lng] };
    }).filter(Boolean);
  }

  // Lines of a shop's history told in the chapters read so far; a line without
  // a chapter comes from outside the book.
  function visibleLife(place, progress) {
    return (place.life || []).filter(function (l) { return !l.chapter || l.chapter <= progress; });
  }

  // Related shops, whichever of the two names the other.
  function kinOf(book, id, progress) {
    var kin = (book.places[id].kin || []).slice();
    Object.keys(book.places).forEach(function (other) {
      if ((book.places[other].kin || []).indexOf(id) >= 0) kin.push(other);
    });
    var visible = visiblePlaceIds(book, progress);
    return unique(kin).filter(function (k) { return visible.indexOf(k) >= 0; });
  }

  // For the ticket: the row of shops of each year as points, oldest on top,
  // and how far along the crossing is.
  function streetSketch(book, width, height, pad) {
    var rows = (book.eras || []).map(function (era) {
      var row = rowSigns(book, era.id);
      return row.west.concat(row.east).map(function (s) { return s.lng; });
    }).filter(function (row) { return row.length; });
    if (!rows.length) return { shops: [], crossing: 0 };
    var all = [].concat.apply([], rows);
    var min = Math.min.apply(null, all);
    var span = Math.max.apply(null, all) - min || 1;
    function x(lng) { return pad + (width - 2 * pad) * (lng - min) / span; }
    var shops = [];
    rows.forEach(function (row, i) {
      row.forEach(function (lng) { shops.push({ x: x(lng), y: height * (i + 1) / (rows.length + 1) }); });
    });
    return { shops: shops, crossing: x(book.row_ends.mark_lng) };
  }

  var api = {
    MODES: MODES,
    parseBookId: parseBookId,
    clampProgress: clampProgress,
    buildLegs: buildLegs,
    visiblePlaceIds: visiblePlaceIds,
    chaptersOfPlace: chaptersOfPlace,
    visibleVisits: visibleVisits,
    numberRanges: numberRanges,
    leadVisit: leadVisit,
    visibleCountryCodes: visibleCountryCodes,
    chapterPlaceIds: chapterPlaceIds,
    labelOrder: labelOrder,
    pickLabels: pickLabels,
    bookParts: bookParts,
    partIndex: partIndex,
    openPartsAfter: openPartsAfter,
    legStyle: legStyle,
    arcPoints: arcPoints,
    thenYear: thenYear,
    yearLabel: yearLabel,
    travelLabel: travelLabel,
    chapterUnit: chapterUnit,
    chapterProfile: chapterProfile,
    profileBands: profileBands,
    zoneName: zoneName,
    visiblePlants: visiblePlants,
    plantPhoto: plantPhoto,
    googleMapsUrl: googleMapsUrl,
    wikiUrl: wikiUrl,
    paragraphs: paragraphs,
    titleChunks: titleChunks,
    haversineKm: haversineKm,
    bookStats: bookStats,
    routeSketch: routeSketch,
    altitudeSketch: altitudeSketch,
    openEras: openEras,
    eraOfChapter: eraOfChapter,
    eraSigns: eraSigns,
    signOf: signOf,
    eraForPlace: eraForPlace,
    rowSigns: rowSigns,
    movedSigns: movedSigns,
    visibleLife: visibleLife,
    kinOf: kinOf,
    streetSketch: streetSketch
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BookLogic = api;
  }
})(typeof window !== 'undefined' ? window : this);

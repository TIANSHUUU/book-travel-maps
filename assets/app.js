/* Book page: reads ?book=, loads books/<id>.js, keeps the state and wires
   MapView (or StreetView, for a book with eras) and Panels together. */
(function () {
  'use strict';
  var BL = window.BookLogic;
  // era and sign are for books about a street: the year on show, and a sign
  // picked that has no card of its own.
  var state = { book: null, progress: null, openParts: [], chapter: null, place: null, country: null, era: null, sign: null };
  var mapView = null;

  function $(id) { return document.getElementById(id); }

  function showError(detail) {
    $('layout').hidden = true;
    $('error').hidden = false;
    $('error-detail').textContent = detail;
  }

  function loadProgress(id) {
    try { return localStorage.getItem('progress:' + id); } catch (e) { return null; }
  }

  function saveProgress(id, n) {
    try {
      localStorage.setItem('progress:' + id, String(n));
    } catch (e) {
      // Storage unavailable: progress lasts for this visit only.
    }
  }

  function start() {
    var id = BL.parseBookId(location.search);
    if (!id) {
      showError('网址里没有有效的书籍编号。');
      return;
    }
    var script = document.createElement('script');
    script.src = 'books/' + id + '.js';
    script.onload = function () {
      var book = window.BOOK_DATA && window.BOOK_DATA[id];
      if (!book) {
        showError('数据文件里没有这本书：' + id);
      } else if (!(book.chapters && book.chapters.length)) {
        showError('这本书还没有章节数据。');
      } else {
        loadScripts(extraScripts(book), function () { tryInit(book); });
      }
    };
    script.onerror = function () { showError('没有找到数据文件 books/' + id + '.js'); };
    document.body.appendChild(script);
  }

  function tryInit(book) {
    try {
      init(book);
    } catch (e) {
      showError('这本书的数据有问题：' + e.message);
      console.error(e);
    }
  }

  // What only some books need. Without the drawings the plant list falls back
  // to photos.
  function extraScripts(book) {
    var list = [];
    if (book.plants) list.push('assets/plant-art.js');
    if (book.eras) list.push('assets/streets/' + encodeURIComponent(book.streets) + '.js', 'assets/street-view.js');
    return list;
  }

  function loadScripts(list, done) {
    if (!list.length) {
      done();
      return;
    }
    var script = document.createElement('script');
    script.src = list[0];
    script.onload = script.onerror = function () { loadScripts(list.slice(1), done); };
    document.body.appendChild(script);
  }

  function init(book) {
    state.book = book;
    document.title = book.title + ' · 读书地图';
    $('book-title').textContent = book.title;
    if (book.original_title) $('book-orig').textContent = book.original_title + (book.author_original ? ' · ' : '');
    if (book.author_original) {
      var author = document.createElement('span'); // a name never splits across lines
      author.className = 'orig-author';
      author.textContent = book.author_original;
      $('book-orig').appendChild(author);
    }
    $('book-meta').textContent = [book.author, BL.travelLabel(book)].filter(Boolean).join(' · ');
    $('drawer-toggle').addEventListener('click', toggleDrawer);
    syncDrawerState();
    window.addEventListener('resize', keepAttributionVisible);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && (state.place || state.sign) && !$('card').hidden) {
        closePlace();
      }
    });
    $('layout').hidden = false;
    if (book.eras && !(window.StreetView && window.STREETS)) throw new Error('街道图没有加载');
    mapView = (book.eras ? window.StreetView : window.MapView).create($('map'), {
      onPlaceClick: selectPlace,
      onEra: selectEra,
      onSign: selectSign,
      onTileError: function () {
        $('tile-notice').hidden = false;
        setTimeout(function () { $('tile-notice').hidden = true; }, 8000);
      }
    }, { book: book, basemap: book.basemap, fitZoom: book.fit_zoom });
    state.progress = BL.clampProgress(loadProgress(book.id), book.chapters.length);
    state.era = BL.eraOfChapter(book, state.progress);
    state.openParts = BL.openPartsAfter(book, [], null, state.progress);
    // On narrow screens the sidebar decides the map's height, so it goes first.
    renderSidebar();
    fitAll();
    render();
  }

  // Before a progress is chosen nothing is drawn; the map only frames the
  // region the whole book covers.
  function fitAll() {
    if (mapView.home) { // a street has a stretch of its own to start from
      mapView.home(state.era);
      return;
    }
    var n = state.progress || state.book.chapters.length;
    mapView.fitPlaces(state.book, BL.visiblePlaceIds(state.book, n));
  }

  function setProgress(n) {
    state.openParts = BL.openPartsAfter(state.book, state.openParts, state.progress, n);
    state.progress = n;
    saveProgress(state.book.id, n);
    if (state.chapter && state.chapter > n) state.chapter = null;
    if (state.place && BL.visiblePlaceIds(state.book, n).indexOf(state.place) < 0) state.place = null;
    if (state.country && BL.visibleCountryCodes(state.book, n).indexOf(state.country) < 0) state.country = null;
    if (state.book.eras) {
      state.sign = null;
      if (!state.chapter) state.era = BL.eraOfChapter(state.book, n);
      if (state.place) state.era = BL.eraForPlace(state.book, state.place, state.era, n) || state.era;
    }
    render();
  }

  function syncDrawerState() {
    $('drawer-toggle').setAttribute('aria-expanded',
      String(!$('sidebar').classList.contains('collapsed')));
  }

  function collapseDrawerIfNarrow() {
    if (window.matchMedia('(max-width: 760px)').matches) {
      $('sidebar').classList.add('collapsed');
      syncDrawerState();
      mapView.resize();
    }
  }

  function selectChapter(n) {
    state.chapter = state.chapter === n ? null : n;
    if (state.chapter && state.book.eras) {
      state.era = BL.eraOfChapter(state.book, n);
      state.sign = null;
      if (state.place && !BL.signOf(state.book, state.place, state.era)) state.place = null;
    }
    render();
    if (state.chapter) mapView.fitPlaces(state.book, BL.chapterPlaceIds(state.book, n));
  }

  function togglePart(i) {
    var open = state.openParts.indexOf(i) >= 0;
    state.openParts = open ? state.openParts.filter(function (x) { return x !== i; }) :
      state.openParts.concat(i);
    renderSidebar();
    window.Panels.showPart($('sidebar-body'), i);
  }

  // Another year on the map: a card stays open if its shop is there too.
  function selectEra(era) {
    state.era = era;
    state.sign = null;
    if (state.place && !BL.signOf(state.book, state.place, era)) state.place = null;
    render();
  }

  function selectSign(sign) {
    if (sign.place && BL.visiblePlaceIds(state.book, state.progress).indexOf(sign.place) >= 0) {
      selectPlace(sign.place);
      return;
    }
    state.place = null;
    state.sign = sign;
    render();
  }

  function selectPlace(id) {
    state.place = id;
    if (state.book.eras) {
      state.sign = null;
      state.era = BL.eraForPlace(state.book, id, state.era, state.progress) || state.era;
      drawMap();
    }
    if (!state.country) renderSidebar(); // redrawing would scroll the country page to its top
    collapseDrawerIfNarrow();
    renderCard();
    var card = $('card');
    var narrow = window.matchMedia('(max-width: 760px)').matches;
    var map = $('map').getBoundingClientRect();
    var box = card.getBoundingClientRect();
    mapView.reveal(state.book, id, narrow ? 0 : map.right - box.left, narrow ? map.bottom - box.top : 0);
  }

  function closePlace() {
    state.place = null;
    state.sign = null;
    if (state.book.eras) drawMap();
    if (!state.country) renderSidebar();
    renderCard();
  }

  function drawMap() {
    mapView.draw(state.book, state.progress, state.chapter, state);
  }

  function render() {
    renderSidebar();
    drawMap();
    renderCard();
  }

  function renderSidebar() {
    window.Panels.sidebar($('sidebar-body'), state, {
      onFirstRun: function (n) { setProgress(n); fitAll(); },
      onProgress: setProgress,
      onChapter: selectChapter,
      onPart: togglePart,
      onPlace: selectPlace,
      onCloseCountry: function () { state.country = null; renderSidebar(); }
    });
  }

  function renderCard() {
    window.Panels.card($('card'), state, {
      onClose: closePlace,
      onPlace: selectPlace,
      onCountry: function (code) {
        state.country = code;
        renderSidebar();
        $('sidebar').classList.remove('collapsed');
        syncDrawerState();
        mapView.resize();
      }
    });
    keepAttributionVisible();
  }

  // Keep the base-map attribution (a licence condition) visible under the card.
  // On narrow screens the card is a full-width bottom sheet, so it clears both
  // bottom corners; on wider ones it clears the attribution, which wraps to two
  // lines on medium widths.
  function keepAttributionVisible() {
    var card = $('card');
    if (card.hidden) {
      card.style.bottom = '';
      return;
    }
    var narrow = window.matchMedia('(max-width: 760px)').matches;
    var lift = 0;
    document.querySelectorAll('#map .leaflet-bottom' + (narrow ? '' : '.leaflet-right')).forEach(function (c) {
      lift = Math.max(lift, c.offsetHeight);
    });
    card.style.bottom = (narrow ? lift : Math.max(24, lift + 8)) + 'px';
  }

  function toggleDrawer() {
    $('sidebar').classList.toggle('collapsed');
    syncDrawerState();
    mapView.resize();
  }

  start();
})();

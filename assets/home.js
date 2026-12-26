/* Bookshelf page: Chinese/English text and one ticket card per book, with
   numbers and a route sketch computed from each book's data file.
   Depends on window.BOOK_CATALOG and window.BookLogic. */
(function () {
  'use strict';
  var BL = window.BookLogic;
  var ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  // Header avatar: the pineapple traveller's head, cropped from assets/pineapple-traveler.png.
  var AVATAR = 'assets/pineapple-head.png';

  var TEXT = {
    zh: {
      pageTitle: 'Travel with Books · 读书地图',
      headline: '漫游不止',
      postcardAlt: '戴墨镜的菠萝坐在行李箱上看地图',
      // phrases that are never split across lines
      lede: ['跟着书一章一章走：', '读到哪，', '路线就画到哪。', '火车、马帮、渡船，', '一本书一张车票。'],
      shelf: '书架',
      loading: '正在印车票……',
      stats: function (s) {
        return [s.chapters + ' 章', s.places + ' 个地点', s.countries + ' 个国家'];
      },
      totalKm: function (km) { return '★ ' + km + ' 公里'; },
      nums: function (s, km, unit) { return [s.chapters + ' ' + unit, s.places + ' 地点', s.eras ? s.eras + ' 个年代' : km + ' km']; },
      countries: function (n) { return n + ' 国'; },
      mapInChinese: '',
      open: '打开地图 →',
      route: 'Route', altitude: 'Altitude', street: 'Street',
      failed: '这本书的数据没能加载。',
      empty: '书架还是空的。',
      foot: '书的内容是自己写的章节概要和背景介绍，不含原文。地图库 Leaflet；底图 © Esri、OpenTopoMap 和 OpenStreetMap 贡献者。',
      source: 'GitHub 源代码',
      modes: { train: '火车', bus: '汽车', car: '小车', boat: '船', plane: '飞机', walk: '步行', horse: '骑马' }
    },
    en: {
      pageTitle: 'Travel with Books',
      headline: 'Keep Wandering',
      postcardAlt: 'A pineapple in sunglasses reading a map on a suitcase',
      lede: 'Follow a book chapter by chapter — the route draws itself as you read. Trains, caravans, ferries: one ticket per journey.',
      shelf: 'On the shelf',
      loading: 'Printing tickets…',
      stats: function (s) {
        return [s.chapters + ' chapters', s.places + ' places', s.countries + ' countries'];
      },
      totalKm: function (km) { return '★ ' + km + ' km'; },
      nums: function (s, km) { return [s.chapters + ' chapters', s.places + ' places', s.eras ? s.eras + ' periods' : km + ' km']; },
      countries: function (n) { return n + (n === 1 ? ' country' : ' countries'); },
      mapInChinese: 'Map in Chinese',
      open: 'Open map →',
      route: 'Route', altitude: 'Altitude', street: 'Street',
      failed: "This book's data didn't load.",
      empty: 'The shelf is empty for now.',
      foot: 'Chapter notes and place backgrounds are written afresh, with no text from the books themselves. Maps by Leaflet; tiles © Esri, OpenTopoMap and OpenStreetMap contributors.',
      source: 'Source on GitHub',
      modes: { train: 'Train', bus: 'Bus', car: 'Car', boat: 'Boat', plane: 'Plane', walk: 'Walk', horse: 'Horse' }
    }
  };

  var catalog = (window.BOOK_CATALOG || []).filter(function (m) { return ID_RE.test(m.id); });
  var entries = null; // [{meta, book, stats, sketch}] once loaded
  var lang = pickLang();

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function km(n) { return Math.round(n).toLocaleString('en-US'); }

  function pickLang() {
    var asked = new URLSearchParams(location.search).get('lang');
    if (asked === 'zh' || asked === 'en') return asked;
    try {
      var saved = localStorage.getItem('lang');
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (e) { /* storage unavailable */ }
    return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  }

  function setLang(next) {
    lang = next;
    try { localStorage.setItem('lang', next); } catch (e) { /* storage unavailable */ }
    var params = new URLSearchParams(location.search);
    if (params.has('lang')) {
      params.set('lang', next);
      try { history.replaceState(null, '', '?' + params.toString()); } catch (e) { /* file:// may refuse */ }
    }
    render();
  }

  function loadBook(id) {
    return new Promise(function (resolve) {
      var have = window.BOOK_DATA && window.BOOK_DATA[id];
      if (have) return resolve(have);
      var script = document.createElement('script');
      script.src = 'books/' + id + '.js';
      script.onload = function () { resolve((window.BOOK_DATA && window.BOOK_DATA[id]) || null); };
      script.onerror = function () { resolve(null); };
      document.body.appendChild(script);
    });
  }

  function svg(tag, attrs) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function routeArt(sketch) {
    var art = svg('svg', { viewBox: '0 0 100 150', role: 'img', 'aria-hidden': 'true' });
    art.appendChild(svg('path', { d: sketch, class: 'route' }));
    var nums = (sketch.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (nums.length >= 2) {
      art.appendChild(svg('circle', { cx: nums[0], cy: nums[1], r: 4, class: 'start' }));
      art.appendChild(svg('circle', { cx: nums[nums.length - 2], cy: nums[nums.length - 1], r: 4, class: 'end' }));
    }
    return art;
  }

  // The shops along a street, each a book's spine, one shelf per year, and the
  // crossing they stand either side of.
  function streetArt(shops, crossing) {
    var art = svg('svg', { viewBox: '0 0 100 150', role: 'img', 'aria-hidden': 'true' });
    art.appendChild(svg('line', { x1: crossing, x2: crossing, y1: 10, y2: 140, class: 'crossing' }));
    shops.forEach(function (d) { art.appendChild(svg('rect', { x: (d.x - .5).toFixed(2), y: (d.y - 6).toFixed(1), width: 1, height: 12, class: 'shop' })); });
    return art;
  }

  function placeName(entry, id) {
    var p = entry.book && id ? entry.book.places[id] : null;
    if (!p) return '';
    return lang === 'en' ? (p.name_original || p.name) : p.name;
  }

  function ticket(entry, index) {
    var t = TEXT[lang];
    var m = entry.meta;
    var s = entry.stats;
    var en = lang === 'en';
    var card = el('a', 'ticket');
    card.href = 'book.html?book=' + encodeURIComponent(m.id);

    var main = el('div', 'ticket-main');
    var head = ['No.' + String(index + 1).padStart(3, '0')];
    if (m.travel_label || m.travel_year) head.push(String(m.travel_label || m.travel_year));
    if (s && s.topMode) head.push(t.modes[s.topMode] || s.topMode);
    main.appendChild(el('div', 'ticket-no', head.join(' · ')));

    var title = en ? (m.title_en || m.original_title || m.title) : m.title;
    main.appendChild(el('h3', 'ticket-title' + (en ? ' is-latin' : ''), title));
    var sub = en
      ? [m.subtitle_en || (m.title_en ? m.title : ''), m.author_en || m.author]
      : [m.original_title, m.author];
    var subline = main.appendChild(el('p', 'ticket-sub'));
    if (sub[0]) subline.appendChild(document.createTextNode(sub[0] + ' · '));
    subline.appendChild(el('span', 'ticket-author', sub[1])); // a name never splits across lines

    var from = en ? (m.from_en || placeName(entry, s && s.firstPlace)) : (m.from || placeName(entry, s && s.firstPlace));
    var to = en ? (m.to_en || placeName(entry, s && s.lastPlace)) : (m.to || placeName(entry, s && s.lastPlace));
    if (from || to) {
      var route = el('p', 'ticket-route');
      route.appendChild(document.createTextNode(from));
      route.appendChild(el('span', 'arrow', '→'));
      route.appendChild(document.createTextNode(to));
      main.appendChild(route);
    }

    var chips = el('div', 'chips');
    if (s && s.topMode) chips.appendChild(el('span', 'chip', (t.modes[s.topMode] || s.topMode) + ' ' + Math.round(s.topModeShare * 100) + '%'));
    if (s && s.countries.length > 1) chips.appendChild(el('span', 'chip', t.countries(s.countries.length)));
    else if (en ? m.region_en : m.region) chips.appendChild(el('span', 'chip', en ? m.region_en : m.region));
    if (t.mapInChinese) chips.appendChild(el('span', 'chip warn', t.mapInChinese));
    main.appendChild(chips);

    var nums = main.appendChild(el('div', 'ticket-nums'));
    (s ? t.nums(s, km(s.km), BL.chapterUnit(entry.book)) : [t.failed]).forEach(function (text) { nums.appendChild(el('span', null, text)); });
    main.appendChild(el('span', 'ticket-cta', t.open));
    card.appendChild(main);

    var stub = el('div', 'ticket-stub');
    if (entry.street) stub.appendChild(streetArt(entry.street.shops, entry.street.crossing));
    else if (entry.sketch) stub.appendChild(routeArt(entry.sketch));
    stub.appendChild(el('span', 'stub-label', entry.street ? t.street : entry.altitude ? t.altitude : t.route));
    card.appendChild(stub);
    return card;
  }

  function renderStats() {
    var t = TEXT[lang];
    var box = $('stats');
    box.textContent = '';
    if (!entries) { box.textContent = t.loading; return; }
    var loaded = entries.filter(function (e) { return e.stats; });
    var countries = {};
    var total = { chapters: 0, places: 0, km: 0 };
    loaded.forEach(function (e) {
      total.chapters += e.stats.chapters;
      total.places += e.stats.places;
      total.km += e.stats.km;
      e.stats.countries.forEach(function (c) { countries[c] = true; });
    });
    var parts = t.stats({ chapters: total.chapters, places: total.places, countries: Object.keys(countries).length });
    parts.push(t.totalKm(km(total.km)));
    // Each separator travels with the item after it, so no line ends on a lone "/".
    parts.forEach(function (text, i) {
      var item = el('span', i === parts.length - 1 ? 'total' : null);
      if (i > 0) item.appendChild(el('span', 'sep', '/ '));
      item.appendChild(document.createTextNode(text));
      box.appendChild(item);
    });
    tidyStats();
  }

  // Hide the "/" of an item that wrapped to the start of a new line.
  function tidyStats() {
    var items = Array.prototype.slice.call($('stats').children);
    items.forEach(function (item) { item.classList.remove('line-start'); });
    var prevTop = null;
    items.forEach(function (item) {
      if (prevTop !== null && item.offsetTop > prevTop + 2) item.classList.add('line-start');
      prevTop = item.offsetTop;
    });
  }

  function render() {
    var t = TEXT[lang];
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t.pageTitle;
    $('headline').textContent = t.headline;
    $('headline-shadow').textContent = t.headline;
    $('headline-box').classList.toggle('is-latin', lang === 'en');
    setLede(t.lede);
    $('postcard-img').alt = t.postcardAlt;
    $('shelf-title').textContent = t.shelf;
    $('stamp-count').textContent = String(catalog.length);
    $('foot-text').textContent = t.foot;
    $('foot-source').textContent = t.source;
    Array.prototype.forEach.call(document.querySelectorAll('.lang button'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
    renderStats();

    var list = $('tickets');
    list.textContent = '';
    $('empty').hidden = catalog.length > 0;
    $('empty').textContent = t.empty;
    (entries || catalog.map(function (m) { return { meta: m }; })).forEach(function (entry, i) {
      list.appendChild(ticket(entry, i));
    });
  }

  function setLede(lede) {
    var box = $('lede');
    box.textContent = '';
    if (!Array.isArray(lede)) { box.textContent = lede; return; }
    lede.forEach(function (phrase) { box.appendChild(el('span', 'phrase', phrase)); });
  }

  function showAvatar() {
    if (!AVATAR) return;
    $('avatar').style.backgroundImage = 'url("' + AVATAR + '")';
    $('avatar').classList.add('has-image');
  }

  Array.prototype.forEach.call(document.querySelectorAll('.lang button'), function (b) {
    b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); });
  });
  var tidyQueued = false;
  window.addEventListener('resize', function () {
    if (tidyQueued) return;
    tidyQueued = true;
    requestAnimationFrame(function () { tidyQueued = false; tidyStats(); });
  });
  showAvatar();
  render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tidyStats);
  Promise.all(catalog.map(function (meta) {
    return loadBook(meta.id).then(function (book) {
      if (!book || !book.chapters || !book.chapters.length) return { meta: meta, book: null, stats: null, sketch: '' };
      if (book.eras) return { meta: meta, book: book, stats: BL.bookStats(book), sketch: '', street: BL.streetSketch(book, 100, 150, 8) };
      var altitude = BL.altitudeSketch(book, 100, 150, 8);
      return { meta: meta, book: book, stats: BL.bookStats(book), sketch: altitude || BL.routeSketch(book, 100, 150, 8), altitude: !!altitude };
    });
  })).then(function (loaded) {
    entries = loaded;
    render();
  });
})();

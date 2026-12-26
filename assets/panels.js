/* Sidebar (first-run prompt, progress slider, chapter list, country page)
   and the place card. All text goes in through textContent.
   Depends on window.BookLogic. */
(function () {
  'use strict';
  var BL = window.BookLogic;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function addParagraphs(parent, text) {
    BL.paragraphs(text).forEach(function (t) { parent.appendChild(el('p', null, t)); });
  }

  // h: { onFirstRun(n), onProgress(n), onChapter(n), onPart(i), onPlace(id), onCloseCountry() }
  function sidebar(root, state, h) {
    if (state.country) {
      renderCountry(root, state, h);
      return;
    }
    if (state.progress === null) {
      renderFirstRun(root, state, h);
      return;
    }
    // Keep the slider element across renders so dragging is not interrupted.
    var progress = root.querySelector('.progress');
    if (!progress) {
      root.textContent = '';
      progress = buildProgress(state, h);
      root.appendChild(progress);
      root.appendChild(el('ol', 'chapter-list'));
    }
    updateProgress(progress, state);
    // Rebuilding the list drops focus, so put it back on the same row.
    var list = root.querySelector('.chapter-list');
    var active = document.activeElement;
    var key = list.contains(active) && ['n', 'part', 'place'].filter(function (k) { return active.dataset[k]; })[0];
    var selector = key && active.tagName + '[data-' + key + '="' + active.dataset[key] + '"]';
    renderChapterList(list, state, h);
    var again = selector && list.querySelector(selector);
    if (again) again.focus({ preventScroll: true });
  }

  function renderFirstRun(root, state, h) {
    root.textContent = '';
    var box = el('div', 'first-run');
    box.appendChild(el('p', null, '你读到哪里了？选好后才' + (state.book.eras ? '显示店铺' : '画路线') + '，没读到的章节会先藏起来。'));
    box.appendChild(button('primary', '我已读完', function () {
      h.onFirstRun(state.book.chapters.length);
    }));
    box.appendChild(button(null, '从头开始读', function () { h.onFirstRun(1); }));
    root.appendChild(box);
  }

  function buildProgress(state, h) {
    var wrap = el('div', 'progress');
    var label = el('label');
    label.htmlFor = 'progress-input';
    var input = el('input');
    input.type = 'range';
    input.id = 'progress-input';
    input.min = '1';
    input.max = String(state.book.chapters.length);
    input.step = '1';
    input.addEventListener('input', function () { h.onProgress(Number(input.value)); });
    wrap.appendChild(label);
    wrap.appendChild(input);
    return wrap;
  }

  function updateProgress(wrap, state) {
    var input = wrap.querySelector('input');
    var unit = BL.chapterUnit(state.book);
    if (input.value !== String(state.progress)) input.value = String(state.progress);
    wrap.querySelector('label').textContent =
      '读到第 ' + state.progress + ' ' + unit + '（共 ' + state.book.chapters.length + ' ' + unit + '）';
  }

  function renderChapterList(list, state, h) {
    list.textContent = '';
    var parts = BL.bookParts(state.book, state.progress);
    if (!parts.length) {
      state.book.chapters.forEach(function (ch) { list.appendChild(chapterItem(ch, state, h)); });
      return;
    }
    parts.forEach(function (part, i) { list.appendChild(partItem(part, i, state, h)); });
  }

  // A part of the book: a heading that folds its chapters away. Chapters not
  // read yet share one line, and a part not reached yet is only a heading.
  function partItem(part, i, state, h) {
    var li = el('li', 'part');
    var unit = BL.chapterUnit(state.book);
    var open = !part.unread && state.openParts.indexOf(i) >= 0;
    var head = part.unread ? el('div', 'part-head unread') :
      button('part-head', null, function () { h.onPart(i); });
    head.appendChild(el('span', 'part-title serif', part.title));
    head.appendChild(el('span', 'part-range',
      chapterRange(part.from, part.to) + ' ' + unit + (part.unread ? '未读' : '')));
    if (part.subtitle) head.appendChild(el('span', 'part-subtitle', part.subtitle));
    li.appendChild(head);
    if (part.unread) return li;
    head.dataset.part = String(i);
    head.setAttribute('aria-expanded', String(open));
    if (!open) return li;

    var chapters = el('ol', 'part-chapters');
    var last = Math.min(part.to, state.progress);
    state.book.chapters.forEach(function (ch) {
      if (ch.n >= part.from && ch.n <= last) chapters.appendChild(chapterItem(ch, state, h));
    });
    if (last < part.to) {
      var rest = el('li', 'chapter');
      rest.appendChild(el('div', 'locked', '第 ' + chapterRange(last + 1, part.to) + ' ' + unit + '未读'));
      chapters.appendChild(rest);
    }
    li.appendChild(chapters);
    return li;
  }

  function chapterRange(from, to) {
    return from === to ? String(from) : from + '–' + to;
  }

  function chapterItem(ch, state, h) {
    var li = el('li', 'chapter');
    if (ch.n > state.progress) {
      var locked = el('div', 'locked');
      locked.appendChild(el('span', 'num', String(ch.n)));
      locked.appendChild(el('span', null, '未读'));
      li.appendChild(locked);
      return li;
    }
    var selected = state.chapter === ch.n;
    var b = button(null, null, function () { h.onChapter(ch.n); });
    b.appendChild(el('span', 'num', String(ch.n)));
    var title = el('span', 'chapter-title');
    BL.titleChunks(ch.title).forEach(function (t) { title.appendChild(el('span', null, t)); });
    b.appendChild(title);
    b.dataset.n = String(ch.n);
    b.setAttribute('aria-expanded', String(selected));
    li.appendChild(b);
    if (!selected) return li;

    li.classList.add('selected');
    BL.paragraphs(ch.summary).forEach(function (t) {
      li.appendChild(el('p', 'chapter-summary', t));
    });
    var chart = profile(ch.n, state, h);
    if (chart) li.appendChild(chart);
    var places = el('ul', 'chapter-places');
    BL.chapterPlaceIds(state.book, ch.n).forEach(function (id) {
      var item = el('li');
      var b = button(state.place === id ? 'on' : null, state.book.places[id].name, function () { h.onPlace(id); });
      b.dataset.place = id;
      item.appendChild(b);
      places.appendChild(item);
    });
    li.appendChild(places);
    return li;
  }

  var ZONE_COLORS = ['#f3e3c3', '#dcead0', '#c3dccb', '#e4e6ee', '#f1f2f6'];

  function svg(tag, attrs, text) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text) e.textContent = text;
    return e;
  }

  // The altitude of the chapter's stops, left to right in travel order, over
  // the vegetation belts. Belt names sit in the left margin, their limits in
  // the right one, so neither runs into the line.
  function profile(n, state, h) {
    var points = BL.chapterProfile(state.book, n);
    if (!points.length) return null;
    var W = 284, H = 176, LEFT = 72, RIGHT = 42;
    var metres = points.map(function (p) { return p.elevation; });
    var lowest = Math.min.apply(null, metres);
    var highest = Math.max.apply(null, metres);
    var pad = Math.max(120, (highest - lowest) * 0.17);
    var low = lowest - pad;
    var high = highest + pad;
    function x(i) { return LEFT + 10 + i * (W - LEFT - RIGHT - 20) / (points.length - 1); }
    function y(m) { return (high - m) / (high - low) * H; }

    var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': '沿途海拔' });
    BL.profileBands(state.book.altitude_zones, low, high).forEach(function (band) {
      var top = y(band.to);
      var height = y(band.from) - top;
      root.appendChild(svg('rect', { x: 0, y: top, width: W, height: height, fill: ZONE_COLORS[band.index % ZONE_COLORS.length] }));
      if (height >= 14) root.appendChild(svg('text', { x: 6, y: top + height / 2 + 4, 'class': 'zone' }, band.name));
      if (band.edge) root.appendChild(svg('text', { x: W - 5, y: y(band.from) + 4, 'class': 'zone', 'text-anchor': 'end' }, String(band.from)));
    });
    root.appendChild(svg('polyline', {
      'class': 'line',
      points: points.map(function (p, i) { return x(i) + ',' + y(p.elevation); }).join(' ')
    }));
    points.forEach(function (p, i) {
      var on = state.place === p.id;
      var g = svg('g', {
        'class': on ? 'stop on' : 'stop', tabindex: '0', role: 'button', 'data-place': p.id,
        'aria-label': state.book.places[p.id].name + '，海拔约 ' + p.elevation + ' 米'
      });
      var at = { cx: x(i), cy: y(p.elevation) };
      g.appendChild(svg('circle', { cx: at.cx, cy: at.cy, r: 13, fill: 'transparent' })); // easy to tap
      g.appendChild(svg('circle', { cx: at.cx, cy: at.cy, r: on ? 6 : 4, 'class': 'dot' }));
      var isHigh = i === metres.indexOf(highest);
      if (isHigh || i === metres.indexOf(lowest)) {
        g.appendChild(svg('text', { x: at.cx, y: at.cy + (isHigh ? -11 : 19), 'class': 'metres', 'text-anchor': 'middle' }, String(p.elevation)));
      }
      g.addEventListener('click', function () { h.onPlace(p.id); });
      g.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        h.onPlace(p.id);
      });
      root.appendChild(g);
    });
    var figure = el('figure', 'profile');
    figure.appendChild(root);
    return figure;
  }

  function renderCountry(root, state, h) {
    var c = state.book.countries[state.country];
    if (!c) {
      h.onCloseCountry();
      return;
    }
    root.textContent = '';
    var panel = el('section', 'country-panel');
    panel.appendChild(button('link-button', '← 回到章节目录', h.onCloseCountry));
    panel.appendChild(el('h2', 'serif', c.name));
    [
      ['overview', '概况'],
      ['food', '饮食'],
      ['peoples', '民族与语言'],
      ['music', '音乐与节庆'],
      ['at_the_time', BL.yearLabel(BL.thenYear(state.book), 'at_the_time')]
    ].forEach(function (field) {
      if (!c[field[0]]) return;
      panel.appendChild(el('h3', null, (state.book.country_titles || {})[field[0]] || field[1]));
      addParagraphs(panel, c[field[0]]);
    });
    root.appendChild(panel);
    root.scrollTop = 0;
  }

  function link(href, text) {
    var a = el('a', null, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  var PLANTS_SHOWN = 4;
  var wholeList = false; // all of the place's plants are listed
  var wholeStory = false; // all visits are shown, not only the open chapter's
  var openPlant = null; // the plant shown large

  function picture(src, name) {
    var img = el('img');
    img.src = src;
    img.alt = name + '的照片';
    return img;
  }

  function drawing(cls, name) {
    var box = el('span', cls);
    box.innerHTML = window.PlantArt.svg(name); // our own drawings, never book data
    return box;
  }

  function plantList(state, plants, redraw) {
    var box = el('div');
    var all = wholeList || plants.length <= PLANTS_SHOWN + 1;
    var list = el('ul', 'plants');
    (all ? plants : plants.slice(0, PLANTS_SHOWN)).forEach(function (seen) {
      list.appendChild(plantItem(seen, state.book.plants[seen.name], redraw));
    });
    box.appendChild(list);
    if (!all) {
      box.appendChild(button('link-button more', '还有 ' + (plants.length - PLANTS_SHOWN) + ' 种', function () {
        wholeList = true;
        redraw(plants[PLANTS_SHOWN].name);
      }));
    }
    return box;
  }

  function plantItem(seen, plant, redraw) {
    var name = seen.name;
    var drawn = !!window.PlantArt && window.PlantArt.has(name);
    var photo = BL.plantPhoto(plant);
    var open = openPlant === name;
    var li = el('li');
    var row = !drawn && !photo ? el('div', 'plant-row') : button('plant-row', null, function () {
      openPlant = open ? null : name;
      redraw(name);
    });
    if (drawn || photo) row.setAttribute('aria-expanded', String(open));
    row.dataset.plant = name;
    if (drawn) {
      row.appendChild(drawing('plant-pic', name));
    } else if (photo) {
      var pic = el('span', 'plant-pic');
      var small = picture(photo.small, name);
      small.addEventListener('error', function () { small.remove(); });
      pic.appendChild(small);
      row.appendChild(pic);
    } else {
      var dot = el('span', 'plant-pic');
      dot.appendChild(el('span', 'petal petal-' + (plant.color || 'green')));
      row.appendChild(dot);
    }
    var text = el('span', 'plant-text');
    text.appendChild(el('span', 'plant-name', name));
    var latin = el('i', 'latin', plant.latin);
    latin.lang = 'la';
    text.appendChild(latin);
    text.appendChild(el('span', 'plant-note', seen.note));
    row.appendChild(text);
    li.appendChild(row);
    if (!open) return li;

    var big = el('div', 'plant-big');
    if (drawn) big.appendChild(drawing('plant-draw', name));
    li.appendChild(big);
    if (photo) {
      var credit = el('p', 'credit', '照片：' + photo.credit + '，');
      credit.appendChild(link(photo.page, 'iNaturalist'));
      var img = picture(photo.medium, name);
      img.addEventListener('error', function () { img.remove(); credit.remove(); });
      big.appendChild(img);
      li.appendChild(credit);
    }
    return li;
  }

  function closeButton(h) {
    var close = button('close', '×', h.onClose);
    close.setAttribute('aria-label', '关闭');
    return close;
  }

  function kindChip(book, id) {
    var kind = book.kinds.filter(function (k) { return k.id === id; })[0];
    return el('span', 'kind-chip kind-' + kind.color, kind.name);
  }

  // A sign on the street that has no card, or none that has been read yet.
  function signCard(box, state, h) {
    box.textContent = '';
    box.appendChild(closeButton(h));
    box.appendChild(el('h2', 'serif', state.sign.name));
    var meta = el('p', 'meta');
    meta.appendChild(kindChip(state.book, state.sign.kind));
    box.appendChild(meta);
    var era = state.book.eras.filter(function (e) { return e.id === state.sign.era; })[0];
    box.appendChild(el('p', null, state.sign.place ? '后面的章节会讲到它。' :
      era.open ? '今天在这里营业的店，书中没有专门写到。' : '出现在' + era.label + '的分布图上，书中没有专门写到。'));
    box.hidden = false;
  }

  // The history of a shop as dated lines, ending with what is there today.
  function lifeList(p, progress) {
    var list = el('ul', 'life');
    BL.visibleLife(p, progress).concat([{ when: '今天', text: p.then_now }]).forEach(function (line) {
      var li = el('li');
      li.appendChild(el('b', null, line.when));
      li.appendChild(el('span', null, line.text));
      list.appendChild(li);
    });
    return list;
  }

  // h: { onClose(), onCountry(code), onPlace(id) }
  var lastPlace = null;

  function card(box, state, h) {
    if (state.sign && state.progress) {
      lastPlace = null;
      signCard(box, state, h);
      return;
    }
    if (!state.place || !state.progress) {
      lastPlace = null;
      box.hidden = true;
      box.textContent = '';
      return;
    }
    var p = state.book.places[state.place];
    if (lastPlace !== state.place) {
      wholeList = false;
      wholeStory = false;
      openPlant = null;
    }
    var country = state.book.countries[p.country];
    box.textContent = '';

    box.appendChild(closeButton(h));
    box.appendChild(el('h2', 'serif', p.name));
    if (p.name_original) box.appendChild(el('p', 'orig', p.name_original));

    var street = !!state.book.eras;
    var meta = el('p', 'meta');
    if (street) meta.appendChild(kindChip(state.book, p.kind));
    if (country) {
      meta.appendChild(button('link-button', country.name, function () { h.onCountry(p.country); }));
    } else {
      meta.appendChild(document.createTextNode(p.country));
    }
    var unit = BL.chapterUnit(state.book);
    var chapters = BL.chaptersOfPlace(state.book, state.place, state.progress);
    meta.appendChild(document.createTextNode(
      ' · 第 ' + BL.numberRanges(chapters) + ' ' + unit + (p.precision === 'approx' ? ' · 位置为大致估计' : '')));
    box.appendChild(meta);
    if (p.elevation !== undefined) {
      var altitude = el('p', 'altitude');
      altitude.appendChild(el('strong', null, '海拔约 ' + p.elevation + ' 米'));
      var zone = BL.zoneName(state.book, p.elevation);
      if (zone) altitude.appendChild(el('span', null, zone));
      box.appendChild(altitude);
    }

    if (street) {
      box.appendChild(el('h3', null, '来历'));
      box.appendChild(lifeList(p, state.progress));
    }
    box.appendChild(el('h3', null, street ? '书中' : '书中经历'));
    var visits = BL.visibleVisits(p, state.progress);
    var lead = wholeStory ? null : BL.leadVisit(p, state.progress, state.chapter);
    (lead ? [lead] : visits).forEach(function (v) {
      var para = el('p');
      para.appendChild(el('span', 'visit-ch', '第 ' + v.chapter + ' ' + unit));
      para.appendChild(document.createTextNode(v.text));
      box.appendChild(para);
    });
    if (lead) {
      box.appendChild(button('link-button more', '另外 ' + (visits.length - 1) + ' ' + unit + (street ? '讲到这里' : '的经历'), function () {
        var top = box.scrollTop;
        wholeStory = true;
        card(box, state, h);
        box.scrollTop = top;
        box.querySelector('.close').focus({ preventScroll: true });
      }));
    }
    var plants = BL.visiblePlants(p, state.progress, state.chapter);
    if (plants.length) {
      box.appendChild(el('h3', null, '在这里见到的植物'));
      box.appendChild(plantList(state, plants, function (name) {
        var top = box.scrollTop;
        card(box, state, h);
        box.scrollTop = top;
        var row = box.querySelector('[data-plant="' + name + '"]');
        row.focus({ preventScroll: true });
        row.parentNode.scrollIntoView({ block: 'nearest' });
      }));
    }
    var kin = street ? BL.kinOf(state.book, state.place, state.progress) : [];
    if (kin.length) {
      box.appendChild(el('h3', null, '有渊源的店'));
      var row = el('div', 'kins');
      kin.forEach(function (id) {
        row.appendChild(button(null, state.book.places[id].name, function () { h.onPlace(id); }));
      });
      box.appendChild(row);
    }
    if (p.about) {
      box.appendChild(el('h3', null, '这是个什么地方'));
      addParagraphs(box, p.about);
    }
    if (!street) {
      box.appendChild(el('h3', null, BL.yearLabel(BL.thenYear(state.book), 'then_now')));
      addParagraphs(box, p.then_now);
    }

    var links = el('div', 'links');
    // A search for an old shop's name on Wikipedia finds nothing, so no guess.
    if (p.wiki || !street) links.appendChild(link(BL.wikiUrl(p), '维基百科'));
    links.appendChild(link(BL.googleMapsUrl(p), '在 Google 地图中打开'));
    box.appendChild(links);
    box.hidden = false;
    if (lastPlace !== state.place) box.scrollTop = 0;
    lastPlace = state.place;
  }

  // Folding a part from its stuck heading can leave that heading above the view.
  function showPart(root, i) {
    var head = root.querySelector('.part-head[data-part="' + i + '"]');
    if (head) head.scrollIntoView({ block: 'nearest' });
  }

  window.Panels = { sidebar: sidebar, showPart: showPart, card: card };
})();

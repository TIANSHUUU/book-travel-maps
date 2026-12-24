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
    var key = list.contains(active) && ['n', 'part'].filter(function (k) { return active.dataset[k]; })[0];
    var selector = key && 'button[data-' + key + '="' + active.dataset[key] + '"]';
    renderChapterList(list, state, h);
    var again = selector && list.querySelector(selector);
    if (again) again.focus({ preventScroll: true });
  }

  function renderFirstRun(root, state, h) {
    root.textContent = '';
    var box = el('div', 'first-run');
    box.appendChild(el('p', null, '你读到哪里了？选好后才画路线，没读到的章节会先藏起来。'));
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
    var places = el('ul', 'chapter-places');
    BL.chapterPlaceIds(state.book, ch.n).forEach(function (id) {
      var item = el('li');
      item.appendChild(button(null, state.book.places[id].name, function () { h.onPlace(id); }));
      places.appendChild(item);
    });
    li.appendChild(places);
    return li;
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
      panel.appendChild(el('h3', null, field[1]));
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

  // h: { onClose(), onCountry(code) }
  var lastPlace = null;

  function card(box, state, h) {
    if (!state.place || !state.progress) {
      lastPlace = null;
      box.hidden = true;
      box.textContent = '';
      return;
    }
    var p = state.book.places[state.place];
    var country = state.book.countries[p.country];
    box.textContent = '';

    var close = button('close', '×', h.onClose);
    close.setAttribute('aria-label', '关闭');
    box.appendChild(close);
    box.appendChild(el('h2', 'serif', p.name));
    if (p.name_original) box.appendChild(el('p', 'orig', p.name_original));

    var meta = el('p', 'meta');
    if (country) {
      meta.appendChild(button('link-button', country.name, function () { h.onCountry(p.country); }));
    } else {
      meta.appendChild(document.createTextNode(p.country));
    }
    var unit = BL.chapterUnit(state.book);
    var chapters = BL.chaptersOfPlace(state.book, state.place, state.progress);
    meta.appendChild(document.createTextNode(
      ' · 第 ' + chapters.join('、') + ' ' + unit + (p.precision === 'approx' ? ' · 位置为大致估计' : '')));
    box.appendChild(meta);

    box.appendChild(el('h3', null, '书中经历'));
    BL.visibleVisits(p, state.progress).forEach(function (v) {
      var para = el('p');
      para.appendChild(el('span', 'visit-ch', '第 ' + v.chapter + ' ' + unit));
      para.appendChild(document.createTextNode(v.text));
      box.appendChild(para);
    });
    box.appendChild(el('h3', null, '这是个什么地方'));
    addParagraphs(box, p.about);
    box.appendChild(el('h3', null, BL.yearLabel(BL.thenYear(state.book), 'then_now')));
    addParagraphs(box, p.then_now);

    var links = el('div', 'links');
    links.appendChild(link(BL.wikiUrl(p), '维基百科'));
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

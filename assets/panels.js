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

  // h: { onFirstRun(n), onProgress(n), onChapter(n), onPlace(id), onCloseCountry() }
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
    var active = document.activeElement;
    var focusN = active && active.dataset && active.dataset.n && root.contains(active) &&
      active.closest('.chapter-list') ? active.dataset.n : null;
    renderChapterList(root.querySelector('.chapter-list'), state, h);
    if (focusN) {
      var again = root.querySelector('.chapter-list button[data-n="' + focusN + '"]');
      if (again) again.focus();
    }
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
    if (input.value !== String(state.progress)) input.value = String(state.progress);
    wrap.querySelector('label').textContent =
      '读到第 ' + state.progress + ' 章（共 ' + state.book.chapters.length + ' 章）';
  }

  function renderChapterList(list, state, h) {
    list.textContent = '';
    state.book.chapters.forEach(function (ch) {
      var li = el('li');
      if (ch.n > state.progress) {
        var locked = el('div', 'locked');
        locked.appendChild(el('span', 'num', String(ch.n)));
        locked.appendChild(el('span', null, '未读'));
        li.appendChild(locked);
      } else {
        var b = button(null, null, function () { h.onChapter(ch.n); });
        b.appendChild(el('span', 'num', String(ch.n)));
        b.appendChild(el('span', null, ch.title));
        b.dataset.n = String(ch.n);
        b.setAttribute('aria-expanded', String(state.chapter === ch.n));
        li.appendChild(b);
        if (state.chapter === ch.n) {
          li.className = 'selected';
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
        }
      }
      list.appendChild(li);
    });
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
      ['at_the_time', BL.yearLabel(state.book.travel_year, 'at_the_time')]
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
    var chapters = BL.chaptersOfPlace(state.book, state.place, state.progress);
    meta.appendChild(document.createTextNode(
      ' · 第 ' + chapters.join('、') + ' 章' + (p.precision === 'approx' ? ' · 位置为大致估计' : '')));
    box.appendChild(meta);

    box.appendChild(el('h3', null, '书中经历'));
    BL.visibleVisits(p, state.progress).forEach(function (v) {
      var para = el('p');
      para.appendChild(el('span', 'visit-ch', '第 ' + v.chapter + ' 章'));
      para.appendChild(document.createTextNode(v.text));
      box.appendChild(para);
    });
    box.appendChild(el('h3', null, '这是个什么地方'));
    addParagraphs(box, p.about);
    box.appendChild(el('h3', null, BL.yearLabel(state.book.travel_year, 'then_now')));
    addParagraphs(box, p.then_now);

    var links = el('div', 'links');
    links.appendChild(link(BL.wikiUrl(p), '维基百科'));
    links.appendChild(link(BL.googleMapsUrl(p), '在 Google 地图中打开'));
    box.appendChild(links);
    box.hidden = false;
    if (lastPlace !== state.place) box.scrollTop = 0;
    lastPlace = state.place;
  }

  window.Panels = { sidebar: sidebar, card: card };
})();

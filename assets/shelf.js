(function () {
  'use strict';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var books = window.BOOK_CATALOG || [];
  var grid = document.getElementById('shelf');
  if (!books.length) {
    document.getElementById('empty').hidden = false;
    return;
  }
  books.forEach(function (b) {
    var card = el('a', 'book-card');
    card.href = 'book.html?book=' + encodeURIComponent(b.id);
    card.appendChild(el('h2', 'serif', b.title));
    if (b.original_title) card.appendChild(el('p', 'orig', b.original_title));
    var meta = [b.author, b.travel_year ? b.travel_year + ' 年旅行' : '', b.region];
    card.appendChild(el('p', 'meta', meta.filter(Boolean).join(' · ')));
    grid.appendChild(card);
  });
})();

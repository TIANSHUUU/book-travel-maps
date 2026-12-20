'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const BL = require('../../assets/logic.js');

globalThis.window = globalThis.window || {};
require('../../books/demo-trip.js');
const book = globalThis.window.BOOK_DATA['demo-trip'];

test('parseBookId accepts only safe ids', () => {
  assert.equal(BL.parseBookId('?book=demo-trip'), 'demo-trip');
  assert.equal(BL.parseBookId('?book=../secret'), null);
  assert.equal(BL.parseBookId('?book=Demo'), null);
  assert.equal(BL.parseBookId(''), null);
});

test('clampProgress keeps a whole chapter number in range', () => {
  assert.equal(BL.clampProgress('5', 3), 3);
  assert.equal(BL.clampProgress('0', 3), 1);
  assert.equal(BL.clampProgress('2', 3), 2);
  assert.equal(BL.clampProgress(null, 3), null);
  assert.equal(BL.clampProgress('abc', 3), null);
});

test('buildLegs follows stops up to the progress, across chapters', () => {
  assert.deepEqual(BL.buildLegs(book, 1), [
    { from: 'lima', to: 'ticlio', mode: 'train', chapter: 1 },
    { from: 'ticlio', to: 'huancayo', mode: 'train', chapter: 1 }
  ]);
  const legs2 = BL.buildLegs(book, 2);
  assert.deepEqual(legs2[2], { from: 'huancayo', to: 'lima', mode: 'train', chapter: 2 });
  assert.deepEqual(legs2[3], { from: 'lima', to: 'cusco', mode: 'plane', chapter: 2 });
  assert.equal(legs2.length, 5);
});

test('visiblePlaceIds lists places in order of first appearance', () => {
  assert.deepEqual(BL.visiblePlaceIds(book, 1), ['lima', 'ticlio', 'huancayo']);
  assert.deepEqual(BL.visiblePlaceIds(book, 3),
    ['lima', 'ticlio', 'huancayo', 'cusco', 'machu-picchu', 'puno', 'la-paz']);
});

test('chaptersOfPlace and visibleVisits hide unread chapters', () => {
  assert.deepEqual(BL.chaptersOfPlace(book, 'lima', 1), [1]);
  assert.deepEqual(BL.chaptersOfPlace(book, 'lima', 3), [1, 2]);
  assert.deepEqual(BL.visibleVisits(book.places.lima, 1).map(v => v.chapter), [1]);
  assert.deepEqual(BL.visibleVisits(book.places.lima, 2).map(v => v.chapter), [1, 2]);
});

test('visibleCountryCodes follows visible places', () => {
  assert.deepEqual(BL.visibleCountryCodes(book, 2), ['PE']);
  assert.deepEqual(BL.visibleCountryCodes(book, 3), ['PE', 'BO']);
});

test('chapterPlaceIds includes where the chapter starts from', () => {
  assert.deepEqual(BL.chapterPlaceIds(book, 2), ['huancayo', 'lima', 'cusco', 'machu-picchu']);
});

test('legStyle gives each mode a line style', () => {
  assert.equal(BL.legStyle('train').dashArray, null);
  assert.equal(BL.legStyle('bus').dashArray, '8 6');
  assert.equal(BL.legStyle('plane').weight, 1.5);
  assert.deepEqual(BL.legStyle('rocket'), BL.legStyle('train'));
});

test('arcPoints bows the line between two points', () => {
  const pts = BL.arcPoints([0, 0], [0, 10]);
  assert.equal(pts.length, 25);
  assert.deepEqual(pts[0], [0, 0]);
  assert.deepEqual(pts[24], [0, 10]);
  assert.ok(Math.abs(pts[12][0] - 0.75) < 1e-9);
});

test('yearLabel builds headings from the travel year', () => {
  assert.equal(BL.yearLabel(1978, 'then_now'), '1978 年与今天');
  assert.equal(BL.yearLabel(1978, 'at_the_time'), '1978 年前后的时局');
  assert.equal(BL.yearLabel(undefined, 'then_now'), '当年与今天');
});

test('links', () => {
  assert.equal(BL.googleMapsUrl({ lat: -12.0651, lng: -75.2049 }),
    'https://www.google.com/maps/search/?api=1&query=-12.0651,-75.2049');
  assert.equal(BL.wikiUrl({ name_original: 'La Paz' }),
    'https://en.wikipedia.org/w/index.php?search=La%20Paz');
  assert.equal(BL.wikiUrl({ name_original: 'Lima', wiki: 'https://zh.wikipedia.org/wiki/利马' }),
    'https://zh.wikipedia.org/wiki/利马');
});

test('paragraphs splits on blank lines and trims', () => {
  assert.deepEqual(BL.paragraphs('a\n\n b \n'), ['a', 'b']);
  assert.deepEqual(BL.paragraphs(undefined), []);
});

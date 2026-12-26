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
  assert.equal(BL.legStyle('horse').dashArray, '2 4 8 4');
  assert.ok(BL.MODES.includes('horse'));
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

test('progress that is undefined, NaN or null shows nothing', () => {
  for (const p of [undefined, NaN, null]) {
    assert.deepEqual(BL.buildLegs(book, p), []);
    assert.deepEqual(BL.visiblePlaceIds(book, p), []);
    assert.deepEqual(BL.visibleCountryCodes(book, p), []);
    assert.deepEqual(BL.visibleVisits(book.places.lima, p), []);
  }
});

test('legStyle ignores inherited object properties', () => {
  assert.deepEqual(BL.legStyle('toString'), BL.legStyle('train'));
});

test('visiblePlaceIds handles a place whose id is "constructor"', () => {
  const tiny = {
    chapters: [{ n: 1, title: 't', summary: 's', stops: [{ place: 'constructor' }] }],
    places: {
      constructor: { name: 'x', name_original: 'X', country: 'PE', lat: 0, lng: 0,
        precision: 'exact', visits: [], about: '', then_now: '' }
    }
  };
  assert.deepEqual(BL.visiblePlaceIds(tiny, 1), ['constructor']);
});

test('wikiUrl only uses an https wiki link', () => {
  assert.equal(BL.wikiUrl({ name_original: 'Lima', wiki: 'javascript:alert(1)' }),
    'https://en.wikipedia.org/w/index.php?search=Lima');
});

test('spoiler checks: later legs and country codes stay within progress', () => {
  assert.ok(BL.buildLegs(book, 3).some(l =>
    l.from === 'machu-picchu' && l.to === 'cusco' && l.mode === 'train' && l.chapter === 3));
  assert.deepEqual(BL.visibleCountryCodes(book, 1), ['PE']);
});

test('haversineKm measures great-circle distance', () => {
  assert.ok(Math.abs(BL.haversineKm([0, 0], [0, 1]) - 111.19) < 0.5);
  assert.equal(BL.haversineKm([10, 20], [10, 20]), 0);
});

test('bookStats counts the whole book and sums legs by mode', () => {
  const s = BL.bookStats(book);
  assert.equal(s.chapters, 3);
  assert.equal(s.places, 7);
  assert.deepEqual(s.countries, ['PE', 'BO']);
  assert.equal(s.firstPlace, 'lima');
  assert.equal(s.lastPlace, 'la-paz');
  const lima = book.places.lima, cusco = book.places.cusco;
  assert.ok(Math.abs(s.kmByMode.plane - BL.haversineKm([lima.lat, lima.lng], [cusco.lat, cusco.lng])) < 1e-9);
  const sum = Object.values(s.kmByMode).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(s.km - sum) < 1e-9);
  assert.equal(s.topMode, 'train');
  assert.ok(Math.abs(s.topModeShare - s.kmByMode.train / s.km) < 1e-12);
});

test('routeSketch fits the route inside the box', () => {
  const d = BL.routeSketch(book, 100, 140, 6);
  assert.ok(d.startsWith('M'));
  assert.equal((d.match(/M/g) || []).length, 1);
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  for (let i = 0; i < nums.length; i += 2) {
    assert.ok(nums[i] >= 5.9 && nums[i] <= 94.1, 'x ' + nums[i]);
    assert.ok(nums[i + 1] >= 5.9 && nums[i + 1] <= 134.1, 'y ' + nums[i + 1]);
  }
});

test('routeSketch breaks the line where no travel is drawn', () => {
  const tiny = {
    chapters: [
      { n: 1, stops: [{ place: 'a' }, { place: 'b', mode: 'train' }] },
      { n: 2, stops: [{ place: 'b' }, { place: 'c' }, { place: 'd', mode: 'bus' }] }
    ],
    places: { a: { lat: 0, lng: 0 }, b: { lat: 1, lng: 1 }, c: { lat: 2, lng: 0 }, d: { lat: 3, lng: 1 } }
  };
  const d = BL.routeSketch(tiny, 50, 50, 2);
  assert.equal((d.match(/M/g) || []).length, 2);
  assert.equal((d.match(/L/g) || []).length, 2);
});

test('altitudeSketch draws the highest stop of each chapter, only for books with altitude zones', () => {
  const hills = {
    altitude_zones: [{ name: '谷', from: 0 }],
    chapters: [
      { n: 1, stops: [{ place: 'low' }, { place: 'top', mode: 'walk' }] },
      { n: 2, stops: [{ place: 'unknown' }] },
      { n: 3, stops: [{ place: 'low' }] }
    ],
    places: { low: { elevation: 2000 }, top: { elevation: 4000 }, unknown: {} }
  };
  assert.equal(BL.altitudeSketch(hills, 100, 150, 10), 'M10.0 45.0L90.0 105.0');
  assert.equal(BL.altitudeSketch(Object.assign({}, hills, { altitude_zones: undefined }), 100, 150, 10), '');
  assert.equal(BL.altitudeSketch(Object.assign({}, hills, { chapters: hills.chapters.slice(0, 2) }), 100, 150, 10), '');
});

const partsBook = Object.assign({}, book, {
  parts: [
    { title: '上', subtitle: '去程', from: 1 },
    { title: '下', from: 3 }
  ]
});

test('bookParts gives each part its chapter range and hides unread subtitles', () => {
  assert.deepEqual(BL.bookParts(partsBook, 2), [
    { title: '上', subtitle: '去程', from: 1, to: 2, unread: false },
    { title: '下', subtitle: '', from: 3, to: 3, unread: true }
  ]);
  const spoiler = Object.assign({}, book, {
    parts: [{ title: '上', from: 1 }, { title: '下', subtitle: '结局', from: 2 }]
  });
  assert.equal(BL.bookParts(spoiler, 1)[1].subtitle, '');
  assert.equal(BL.bookParts(spoiler, 2)[1].subtitle, '结局');
});

test('bookParts is empty for a book without parts', () => {
  assert.deepEqual(BL.bookParts(book, 2), []);
});

test('partIndex finds the part a chapter belongs to', () => {
  assert.equal(BL.partIndex(partsBook, 1), 0);
  assert.equal(BL.partIndex(partsBook, 2), 0);
  assert.equal(BL.partIndex(partsBook, 3), 1);
  assert.equal(BL.partIndex(partsBook, null), -1);
  assert.equal(BL.partIndex(book, 2), -1);
});

test('openPartsAfter follows the reader into a new part and otherwise keeps the choice', () => {
  assert.deepEqual(BL.openPartsAfter(partsBook, [], null, 1), [0]);
  assert.deepEqual(BL.openPartsAfter(partsBook, [], 1, 2), []);
  assert.deepEqual(BL.openPartsAfter(partsBook, [0], 2, 3), [1]);
  assert.deepEqual(BL.openPartsAfter(partsBook, [0, 1], 3, 1), [0]);
  assert.deepEqual(BL.openPartsAfter(book, [], null, 2), []);
});

test('titleChunks splits a title after a colon, comma, dash or mid-title ！ and ？', () => {
  assert.deepEqual(BL.titleChunks('科博：“我的翅膀，都被剪断了”'), ['科博：', '“我的翅膀，', '都被剪断了”']);
  assert.deepEqual(BL.titleChunks('布鲁克黑文——居家者的天堂'), ['布鲁克黑文——', '居家者的天堂']);
  assert.deepEqual(BL.titleChunks('墨江'), ['墨江']);
  assert.deepEqual(BL.titleChunks('富源：到云南了！云南富庶呵！'), ['富源：', '到云南了！', '云南富庶呵！']);
  assert.deepEqual(BL.titleChunks('民主乎？专制乎？'), ['民主乎？', '专制乎？']);
  assert.deepEqual(BL.titleChunks('“走吧！”他说'), ['“走吧！”他说']);
  assert.deepEqual(BL.titleChunks('“你好，”他说——'), ['“你好，”他说——']);
});

test('thenYear is the year the then-and-now texts look back to', () => {
  assert.equal(BL.thenYear({ travel_year: 1978 }), 1978);
  assert.equal(BL.thenYear({ travel_year: 2018, then_year: 1938 }), 1938);
});

test('a book about a period can name it instead of giving years', () => {
  const b = { travel_year: 1990, travel_label: '1986—2019 年考察', then_label: '20 世纪 40 年代' };
  assert.equal(BL.yearLabel(BL.thenYear(b), 'then_now'), '20 世纪 40 年代与今天');
  assert.equal(BL.yearLabel(BL.thenYear(b), 'at_the_time'), '20 世纪 40 年代前后的时局');
  assert.equal(BL.travelLabel(b), '1986—2019 年考察');
  assert.equal(BL.travelLabel({ travel_year: 1978 }), '1978 年旅行');
  assert.equal(BL.travelLabel({}), '');
});

test('chapterUnit names what the book is divided into, 章 unless it says otherwise', () => {
  assert.equal(BL.chapterUnit({}), '章');
  assert.equal(BL.chapterUnit({ chapter_unit: '节' }), '节');
});

const labelBook = {
  chapters: [
    { n: 1, stops: [{ place: 'village' }, { place: 'square' }, { place: 'city' }] },
    { n: 2, stops: [{ place: 'station' }, { place: 'square' }] },
    { n: 3, stops: [{ place: 'station' }, { place: 'later' }] }
  ],
  places: { village: {}, square: {}, city: { major: true }, station: {}, later: { major: true } }
};

test('labelOrder puts big cities first, then places visited in more chapters, then reading order', () => {
  assert.deepEqual(BL.labelOrder(labelBook, 2, null), ['city', 'square', 'village', 'station']);
});

test('labelOrder puts the open chapter ahead of the rest, but not ahead of big cities', () => {
  assert.deepEqual(BL.labelOrder(labelBook, 2, 2), ['city', 'square', 'station', 'village']);
});

test('labelOrder leaves out unread places and does not count unread visits', () => {
  assert.deepEqual(BL.labelOrder(labelBook, 1, null), ['city', 'village', 'square']);
});

const labelBox = (left, top) => ({ left: left, top: top, right: left + 40, bottom: top + 16 });

test('pickLabels keeps earlier labels and drops later ones that would cover them', () => {
  const pick = (...spots) => BL.pickLabels(spots.map((s, i) => ({ id: 'abc'[i], boxes: [labelBox(...s)] })), 2);
  assert.deepEqual(pick([0, 0], [30, 5], [60, 5]), { a: 0, c: 0 });
  assert.deepEqual(pick([0, 0], [0, 17]), { a: 0 });
  assert.deepEqual(pick([0, 0], [0, 18]), { a: 0, b: 0 });
  assert.deepEqual(pick(), {});
});

test('pickLabels tries a label\'s other spots before dropping it', () => {
  const taken = { id: 'a', boxes: [labelBox(0, 0)] };
  assert.deepEqual(BL.pickLabels([taken, { id: 'b', boxes: [labelBox(10, 0), labelBox(-60, 0)] }], 2), { a: 0, b: 1 });
  assert.deepEqual(BL.pickLabels([taken, { id: 'b', boxes: [labelBox(10, 0), labelBox(-20, 0)] }], 2), { a: 0 });
});

const peakBook = {
  altitude_zones: [{ name: '河谷', from: 0 }, { name: '森林', from: 2600 }, { name: '流石滩', from: 4300 }],
  plants: { 绿绒蒿: { latin: 'Meconopsis', color: 'blue', photo: { id: 7, credit: 'A，CC BY 4.0' } }, 松: { latin: 'Pinus' } },
  chapters: [
    { n: 1, stops: [{ place: 'town' }, { place: 'river', mode: 'car' }] },
    { n: 2, stops: [{ place: 'hut', mode: 'walk' }, { place: 'peak', mode: 'walk' }, { place: 'hut', mode: 'walk' }] },
    { n: 3, stops: [{ place: 'hut' }] },
    { n: 4, stops: [{ place: 'nowhere' }, { place: 'peak' }] }
  ],
  places: {
    town: { elevation: 3300, visits: [] },
    river: { elevation: 2100, visits: [] },
    hut: {
      elevation: 3900,
      visits: [
        { chapter: 3, text: 'x', plants: [{ name: '绿绒蒿', note: '谢了' }, { name: '松', note: '高' }] },
        { chapter: 2, text: 'x', plants: [{ name: '绿绒蒿', note: '初开' }] }
      ]
    },
    peak: { elevation: 4300, visits: [{ chapter: 2, text: 'x' }] },
    nowhere: { visits: [] }
  }
};

test('chapterProfile lists the stops with their altitude, from where the first leg starts', () => {
  const ids = (n) => BL.chapterProfile(peakBook, n).map((p) => p.id + ':' + p.elevation);
  assert.deepEqual(ids(1), ['town:3300', 'river:2100']);
  assert.deepEqual(ids(2), ['river:2100', 'hut:3900', 'peak:4300', 'hut:3900']);
});

test('chapterProfile is empty when there is no climb to show', () => {
  assert.deepEqual(BL.chapterProfile(peakBook, 3), []);
  assert.deepEqual(BL.chapterProfile(peakBook, 4), []);
  assert.deepEqual(BL.chapterProfile(book, 1), []);
});

test('profileBands cuts the zones to the range the profile shows', () => {
  assert.deepEqual(BL.profileBands(peakBook.altitude_zones, 2000, 4000), [
    { name: '河谷', index: 0, from: 2000, to: 2600, edge: false },
    { name: '森林', index: 1, from: 2600, to: 4000, edge: true }
  ]);
  assert.deepEqual(BL.profileBands(peakBook.altitude_zones, 3000, 4000), [
    { name: '森林', index: 1, from: 3000, to: 4000, edge: false }
  ]);
  assert.deepEqual(BL.profileBands(undefined, 0, 10), []);
});

test('zoneName gives the belt an altitude lies in', () => {
  assert.equal(BL.zoneName(peakBook, 2599), '河谷');
  assert.equal(BL.zoneName(peakBook, 4300), '流石滩');
  assert.equal(BL.zoneName({}, 4300), '');
});

test('visiblePlants joins what was seen at a place, up to the progress', () => {
  assert.deepEqual(BL.visiblePlants(peakBook.places.hut, 2), [{ name: '绿绒蒿', note: '初开' }]);
  assert.deepEqual(BL.visiblePlants(peakBook.places.hut, 3),
    [{ name: '绿绒蒿', note: '初开；谢了' }, { name: '松', note: '高' }]);
  assert.deepEqual(BL.visiblePlants(peakBook.places.peak, 4), []);
});

test('visiblePlants puts what was seen in the open chapter first', () => {
  assert.deepEqual(BL.visiblePlants(peakBook.places.hut, 3, 2).map(p => p.name), ['绿绒蒿', '松']);
  const place = { visits: [{ chapter: 1, plants: [{ name: 'a', note: '1' }] }, { chapter: 2, plants: [{ name: 'b', note: '2' }] }] };
  assert.deepEqual(BL.visiblePlants(place, 2, 2).map(p => p.name), ['b', 'a']);
  assert.deepEqual(BL.visiblePlants(place, 2).map(p => p.name), ['a', 'b']);
});

test('numberRanges joins runs of three or more', () => {
  assert.equal(BL.numberRanges([11, 12, 13, 14, 15, 17, 18, 20]), '11–15、17、18、20');
  assert.equal(BL.numberRanges([3]), '3');
  assert.equal(BL.numberRanges([]), '');
});

test('leadVisit picks the open chapter where a place has a long story', () => {
  const place = { visits: [1, 2, 3, 4, 5].map(n => ({ chapter: n, text: 't' + n })) };
  assert.equal(BL.leadVisit(place, 5, 3).text, 't3');
  assert.equal(BL.leadVisit(place, 5, null), null); // no chapter open: show them all
  assert.equal(BL.leadVisit(place, 5, 9), null);
  assert.equal(BL.leadVisit(place, 4, 3), null); // four visits are short enough
});

test('plantPhoto builds the image and source links from the photo id', () => {
  const at = 'https://inaturalist-open-data.s3.amazonaws.com/photos/7/';
  assert.deepEqual(BL.plantPhoto(peakBook.plants['绿绒蒿']), {
    small: at + 'small.jpg', medium: at + 'medium.jpg', page: 'https://www.inaturalist.org/photos/7', credit: 'A，CC BY 4.0'
  });
  assert.equal(BL.plantPhoto({ photo: { id: 7, ext: 'jpeg', credit: 'A' } }).medium, at + 'medium.jpeg');
  assert.equal(BL.plantPhoto(peakBook.plants['松']), null);
  assert.equal(BL.plantPhoto(undefined), null);
});

// A book about one street, told by years instead of by a route.
function streetBook() {
  const visit = n => [{ chapter: n, text: '经历。' }];
  return {
    chapters: [
      { n: 1, era: '1903', stops: [{ place: 'ohya' }] },
      { n: 2, era: '1921', stops: [{ place: 'isseido' }, { place: 'ohya' }] },
      { n: 3, era: '1903', stops: [{ place: 'tojo' }] }
    ],
    places: {
      ohya: { visits: visit(1), life: [
        { when: '1882', text: '创业' },
        { when: '约 1921', text: '搬到东边', chapter: 2 }
      ] },
      isseido: { visits: visit(2), kin: ['jujiya'] },
      jujiya: { visits: visit(4) },
      tojo: { visits: visit(3) }
    },
    eras: [{ id: '1903' }, { id: '1921', row: {} }, { id: '1939' }, { id: 'now', open: true }],
    row_ends: { mark_lng: 139.758 },
    signs: [
      { era: '1903', name: '大屋书房', place: 'ohya', lat: 35.6958, lng: 139.7553 },
      { era: '1921', name: '一诚堂', place: 'isseido', lat: 35.6958, lng: 139.7588, row: true },
      { era: '1921', name: '大屋书房', place: 'ohya', lat: 35.6958, lng: 139.7601, row: true, moved: true },
      { era: '1921', lat: 35.6958, lng: 139.7585, row: true },
      { era: '1921', name: '北泽书店', lat: 35.6958, lng: 139.7562, row: true },
      { era: '1921', name: '东京堂', lat: 35.6953, lng: 139.7601 }
    ]
  };
}

test('openEras opens a year once a chapter set in it has been read', () => {
  const b = streetBook();
  assert.deepEqual(BL.openEras(b, null), []);
  assert.deepEqual(BL.openEras(b, 1), ['1903', 'now']);
  assert.deepEqual(BL.openEras(b, 2), ['1903', '1921', 'now']);
});

test('eraOfChapter is the year a chapter is set in', () => {
  assert.equal(BL.eraOfChapter(streetBook(), 2), '1921');
  assert.equal(BL.eraOfChapter(streetBook(), null), null);
});

test('eraForPlace keeps the year on show if the place has a sign in it, else takes the nearest open one', () => {
  const b = streetBook();
  assert.equal(BL.eraForPlace(b, 'ohya', '1903', 2), '1903');
  assert.equal(BL.eraForPlace(b, 'isseido', '1903', 2), '1921');
  assert.equal(BL.eraForPlace(b, 'ohya', 'now', 2), '1921');
  assert.equal(BL.eraForPlace(b, 'ohya', 'now', 1), '1903');
  assert.equal(BL.eraForPlace(b, 'tojo', '1903', 3), null);
});

test('rowSigns splits the row at the crossing, west to east', () => {
  const row = BL.rowSigns(streetBook(), '1921');
  assert.deepEqual(row.west.map(s => s.name), ['北泽书店']);
  assert.deepEqual(row.east.map(s => s.name), [undefined, '一诚堂', '大屋书房']);
});

test('movedSigns gives where a shop stood in the last year it had a sign', () => {
  assert.deepEqual(BL.movedSigns(streetBook(), '1921'), [
    { place: 'ohya', from: [35.6958, 139.7553], to: [35.6958, 139.7601] }
  ]);
  assert.deepEqual(BL.movedSigns(streetBook(), '1903'), []);
});

test('visibleLife hides what later chapters tell, and keeps facts from outside the book', () => {
  const p = streetBook().places.ohya;
  assert.deepEqual(BL.visibleLife(p, 1).map(l => l.when), ['1882']);
  assert.deepEqual(BL.visibleLife(p, 2).map(l => l.when), ['1882', '约 1921']);
  assert.deepEqual(BL.visibleLife({}, 2), []);
});

test('kinOf works both ways and leaves out shops not read about yet', () => {
  const b = streetBook();
  b.chapters.push({ n: 4, era: '1921', stops: [{ place: 'jujiya' }] });
  assert.deepEqual(BL.kinOf(b, 'isseido', 3), []);
  assert.deepEqual(BL.kinOf(b, 'isseido', 4), ['jujiya']);
  assert.deepEqual(BL.kinOf(b, 'jujiya', 4), ['isseido']);
});

test('streetSketch puts one line of shops per year with a row, west on the left', () => {
  const { shops, crossing } = BL.streetSketch(streetBook(), 100, 150, 8);
  assert.equal(shops.length, 4);
  assert.equal(new Set(shops.map(d => d.y)).size, 1);
  assert.ok(shops[0].x < shops[1].x);
  assert.ok(shops.every(d => d.x >= 8 && d.x <= 92));
  assert.ok(crossing > shops[0].x && crossing < shops[1].x);
  assert.deepEqual(BL.streetSketch(book, 100, 150, 8).shops, []);
});

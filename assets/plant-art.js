/* Hand-drawn plants, two-plate print style: flat colour slightly off the ink line. */
(function () {
  'use strict';
  var INK = '#22335f', LEAF = '#8fb58a', LEAF2 = '#6f9f86', SHIFT = 'translate(1.8 1.6)';
  function shape(d, fill, t, w) {
    var a = t ? ' transform="' + t + '"' : '';
    return { c: '<path d="' + d + '" fill="' + fill + '"' + a + '/>',
      i: '<path d="' + d + '"' + a + ' stroke-width="' + (w || 1.5) + '"/>' };
  }
  function line(d, w) { return { c: '', i: '<path d="' + d + '" stroke-width="' + (w || 1.5) + '"/>' }; }
  function dots(pts, fill, r) {
    return { c: '', i: pts.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (r || 1.4) + '" fill="' + fill + '" stroke-width=".7"/>'; }).join('') };
  }
  function at(x, y, r, s, parts) {
    var t = 'translate(' + x + ' ' + y + ') rotate(' + (r || 0) + ') scale(' + (s || 1) + ')';
    return parts.map(function (p) { return { c: p.c && '<g transform="' + t + '">' + p.c + '</g>', i: '<g transform="' + t + '">' + p.i + '</g>', solid: p.solid }; });
  }
  // Each part paints its colour, then its line, so nearer parts cover farther ones.
  function draw(parts) {
    var out = '';
    parts.forEach(function (p) {
      out += (p.c ? '<g transform="' + SHIFT + '">' + p.c + '</g>' : '') + '<g fill="none" stroke="' + INK + '" stroke-linecap="round" stroke-linejoin="round">' + p.i + '</g>';
    });
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + out + '</svg>';
  }
  function petal(L, W, tip) { // from the origin, pointing up
    tip = tip || 0;
    return 'M0 0C' + W * .55 + ' ' + -L * .12 + ' ' + W * 1.05 + ' ' + -L * .62 + ' ' + W * .5 + ' ' + -L * .92 +
      'C' + W * .25 + ' ' + -L * (1.03 + tip) + ' ' + -W * .25 + ' ' + -L * (1.03 + tip) + ' ' + -W * .5 + ' ' + -L * .92 +
      'C' + -W * 1.05 + ' ' + -L * .62 + ' ' + -W * .55 + ' ' + -L * .12 + ' 0 0Z';
  }
  function lance(L, W) { return 'M0 0C' + W + ' ' + -L * .3 + ' ' + W * .8 + ' ' + -L * .7 + ' 0 ' + -L + 'C' + -W * .8 + ' ' + -L * .7 + ' ' + -W + ' ' + -L * .3 + ' 0 0Z'; }
  function lobed(L, W, n) { // pinnately lobed leaf
    var r = 'M0 0', l = '', i, y0, y1;
    var rs = [], ls = [];
    for (i = 0; i < n; i++) {
      y0 = -L * i / n; y1 = -L * (i + 1) / n;
      var w = W * Math.sin(Math.PI * (i + .9) / (n + .7));
      rs.push('L' + w * .25 + ' ' + y0 + 'Q' + w * 1.15 + ' ' + (y0 - L / n * .3) + ' ' + w + ' ' + (y1 - L / n * .15) + 'L' + w * .25 + ' ' + y1);
      ls.unshift('L' + -w * .25 + ' ' + y1 + 'L' + -w + ' ' + (y1 - L / n * .15) + 'Q' + -w * 1.15 + ' ' + (y0 - L / n * .3) + ' ' + -w * .25 + ' ' + y0);
    }
    return r + rs.join('') + 'L0 ' + -L * 1.06 + ls.join('') + 'Z';
  }
  function leaf(d, L, fill, x, y, r, s) { return at(x, y, r, s, [shape(d, fill || LEAF), line('M0 0L0 ' + -L * .82, .9)]); }
  function flat() { return [].concat.apply([], arguments); }
  function ring(n, r, off) { var a = []; for (var i = 0; i < n; i++) { var t = 2 * Math.PI * i / n + (off || 0); a.push([+(r * Math.cos(t)).toFixed(1), +(r * Math.sin(t)).toFixed(1)]); } return a; }
  function openFlower(n, L, W, fill, squash) {
    var p = [], i;
    for (i = 0; i < n; i++) p.push(shape(petal(L, W), fill, 'scale(1 ' + squash + ') rotate(' + (360 * i / n + 180 / n) + ')'));
    return p;
  }

  var ART = {
    '美丽绿绒蒿': function () {
      var B = '#8cc0e6';
      function f(x, y, r, s) { return at(x, y, r, s, flat(openFlower(5, 15, 10, B, .8), dots(ring(9, 4.2), '#f3c94a', 1.5), dots([[0, 0]], '#cfe0b0', 2))); }
      return flat(
        leaf(lobed(34, 9, 5), 34, LEAF, 58, 113, -62), leaf(lobed(34, 9, 5), 34, LEAF, 60, 113, 60),
        leaf(lobed(30, 8, 5), 30, LEAF2, 58, 112, -30), leaf(lobed(29, 8, 5), 29, LEAF2, 61, 112, 32),
        [line('M60 113C57 88 62 62 58 22', 2), line('M59 92l-4-2M60 84l4-2M60 76l-4-2M61 68l4-2M60 58l-4-2M60 48l4-2', .9),
          line('M60 70Q70 66 76 64M60 54Q50 50 44 47M60 40Q68 38 74 34')],
        f(80, 68, 18, .95), f(40, 49, -16, 1), f(79, 35, 12, .95), f(57, 19, -4, 1.08));
    },
    '拟耧斗菜': function () {
      var P = '#c3a5e0';
      function f(x, y, r, s, q) { return at(x, y, r, s, flat(openFlower(5, 21, 13, P, q || .92), dots(ring(11, 6), '#f0b93a', 1.7), dots(ring(4, 2), '#dfe7a8', 1.4))); }
      function tuft(x, y, r, s) {
        return at(x, y, r, s, [line('M0 0L0 -10', 1.2)].concat([-62, 62, 0].map(function (a) {
          return shape('M0 0C6 -3 10 -8 8 -13C6 -15 4 -14 3 -12C3 -17 -3 -17 -3 -12C-4 -14 -6 -15 -8 -13C-10 -8 -6 -3 0 0Z', a ? LEAF2 : LEAF, 'translate(0 -9) rotate(' + a + ')', 1.2);
        })));
      }
      return flat([line('M56 108Q48 80 38 50M60 108Q66 74 78 40M62 108Q78 92 90 82')],
        tuft(27, 113, -30, .95), tuft(95, 113, 30, .95), tuft(60, 108, 0, 1.05), tuft(43, 114, -10, 1.05), tuft(78, 114, 10, 1.05),
        f(92, 78, 24, .82, .8), f(37, 46, -14, 1.12), f(79, 32, 10, 1.12));
    },
    '拟秀丽绿绒蒿': function () {
      var V = '#6f63c4', V2 = '#8a80d6';
      function nod(x, y, r, s) {
        return at(x, y, r, s, [
          shape(petal(27, 10), V, 'rotate(140)'), shape(petal(27, 10), V, 'rotate(220)'),
          shape(petal(29, 11), V2, 'rotate(160)'), shape(petal(29, 11), V2, 'rotate(200)'), shape(petal(29, 11), V, 'rotate(180)'),
          line('M-5 12Q-7 18 -8 22M5 12Q7 18 8 22M0 10L0 23', .8)]);
      }
      return flat(leaf(petal(36, 9, .1), 36, LEAF, 58, 113, -70), leaf(petal(36, 9, .1), 36, LEAF, 62, 113, 68),
        leaf(petal(33, 9, .1), 33, LEAF2, 58, 113, -38), leaf(petal(33, 9, .1), 33, LEAF2, 62, 113, 38),
        [line('M59 112C54 80 48 52 40 34Q38 28 34 32', 1.9), line('M62 112C66 88 72 72 80 60Q84 54 87 58', 1.9),
          line('M56 92l-4-1M54 78l4-2M50 64l-4 0M46 50l4-2M66 90l4 1M71 76l-4-2', .9)],
        nod(33, 32, 10, 1.12), nod(88, 57, -8, .95));
    },
    '尖被百合': function () {
      var Y = '#f3d85e', Y2 = '#e9c63f';
      return flat(
        [line('M58 116C58 88 60 60 60 34Q60 14 72 15Q79 16 78 27', 2)],
        leaf(lance(38, 7), 38, LEAF, 58, 106, -48), leaf(lance(38, 7), 38, LEAF, 58, 102, 46), leaf(lance(34, 6), 34, LEAF2, 59, 86, -40),
        leaf(lance(32, 6), 32, LEAF2, 59, 78, 128), leaf(lance(26, 5), 26, LEAF, 60, 62, -44),
        at(78, 26, -4, 1.12, [
          shape('M0 0C-17 5 -21 25 -7 47C-4 40 -4 20 0 0Z', Y2), shape('M0 0C17 5 21 25 7 47C4 40 4 20 0 0Z', Y2),
          shape('M0 0C-11 8 -12 32 -1 50C10 32 11 8 0 0Z', Y), line('M0 4Q-2 24 -1 44M-10 14Q-13 26 -8 40M10 14Q13 26 8 40', .8)]));
    },
    '腋花扭柄花': function () {
      var K = '#f4b6c6';
      function bell(x, y, s) {
        return at(x, y, 0, s, [
          shape('M-2 0C-8 4 -9 12 -13 20Q-7 19 -5 15Z', K), shape('M2 0C8 4 9 12 13 20Q7 19 5 15Z', K),
          shape('M0 0C-8 4 -7 14 -4 22L0 26L4 22C7 14 8 4 0 0Z', '#f9d3dc'), line('M0 4L0 18', .7), dots([[-3, 23], [3, 23]], '#f0b93a', 1.2)]);
      }
      var L = 'M0 0C13 -5 14 -22 0 -36C-14 -22 -13 -5 0 0Z';
      function lf(x, y, r, s, c) { return at(x, y, r, s, [shape(L, c || LEAF), line('M0 -2L0 -31M-4 -5Q-7 -16 -3 -27M4 -5Q7 -16 3 -27', .8)]); }
      return flat([line('M10 104C22 66 52 34 108 30', 2.1)], lf(27, 72, -38, .9, LEAF2), lf(44, 53, -28, 1), lf(70, 37, -8, .95, LEAF2), lf(96, 31, 22, .8),
        [line('M31 66Q38 74 39 82M56 44Q63 52 64 62M84 33Q90 42 90 50', 1)], bell(39, 82, 1), bell(64, 62, 1.1), bell(90, 50, 1),
        lf(108, 30, 96, .3));
    },
    '反瓣老鹳草': function () {
      function f(x, y, r, s) {
        return at(x, y, r, s, [150, 210, 95, 265].map(function (a) { return shape(petal(22, 9), '#fffdf6', 'rotate(' + (a + 180) + ')'); })
          .concat([shape(petal(23, 9), '#fffdf6'), line('M0 -5L0 -17M-3 -5L-6 -15M3 -5L6 -15M8 3L16 3M-8 3L-16 3', .8)])
          .concat([line('M0 0L0 19M0 0L-5 16M0 0L5 16M0 0L-2 18M0 0L2 18', 1), dots([[-5, 17], [5, 17], [-2, 19], [2, 19], [0, 21]], '#5a3f8c', 1.7), dots([[0, 0]], '#c86b8e', 2.6)]));
      }
      function palm(x, y, r, s, c) {
        return at(x, y, r, s, [-76, -38, 0, 38, 76].map(function (a) {
          return shape('M0 0L5 -13L9 -20L4 -19L3 -27L0 -23L-3 -27L-4 -19L-9 -20L-5 -13Z', c || LEAF, 'rotate(' + a + ')', 1.2);
        }));
      }
      return flat([line('M60 116C60 96 58 78 54 62Q48 36 36 32M56 70Q68 50 84 48M59 92Q80 90 92 92M59 100Q42 96 30 98', 1.8)],
        palm(92, 97, 52, .82), palm(29, 100, -48, .82, LEAF2), palm(58, 78, -8, .72, LEAF2), f(35, 32, -14, 1.12), f(86, 48, 14, 1));
    },
    '裹盔马先蒿': function () {
      var M = '#d9539a', M2 = '#e889ba';
      function fern(x, y, r, L) {
        var p = [], n = 8;
        for (var i = 1; i < n; i++) { var y0 = -L * i / n, w = 9 * Math.sin(Math.PI * (i + .8) / (n + 1)); p.push('M0 ' + y0 + 'Q' + w * .6 + ' ' + (y0 - 5) + ' ' + w + ' ' + (y0 - 3) + 'Q' + w * .7 + ' ' + (y0 + 2) + ' 0 ' + (y0 + 1.500) + 'Z', 'M0 ' + y0 + 'Q' + -w * .6 + ' ' + (y0 - 5) + ' ' + -w + ' ' + (y0 - 3) + 'Q' + -w * .7 + ' ' + (y0 + 2) + ' 0 ' + (y0 + 1.500) + 'Z'); }
        return at(x, y, r, 1, [shape(p.join(''), LEAF, '', 1), line('M0 0L0 ' + -L, 1.3)]);
      }
      function f(x, y, r, s) { // broad lower lip, hooded beak twisted to one side
        return at(x, y, r, s, [
          shape('M0 0L-2.500 -12L2.500 -12Z', '#c9b27c'),
          shape('M0 -10C-17 -8 -19 -22 -11 -25C-6 -27 -2 -22 0 -20C2 -22 6 -27 11 -25C19 -22 17 -8 0 -10Z', M2),
          shape('M-3 -14C-9 -26 -1 -36 8 -32C15 -29 15 -21 10 -18C11 -23 7 -26 4 -23C2 -21 3 -16 3 -14Z', M), line('M-8 -18Q-5 -16 -3 -14', .8)]);
      }
      return flat(fern(56, 112, -72, 46), fern(64, 112, 72, 46), fern(56, 111, -44, 46), fern(64, 111, 44, 46),
        [line('M60 113L60 52', 2.2)], fern(60, 96, -22, 34), fern(60, 96, 24, 34),
        f(58, 70, -78, .95), f(62, 70, 78, .95), f(58, 62, -36, 1.08), f(62, 62, 38, 1.08), f(60, 56, 0, 1.15));
    },
    '扫帚岩须': function () {
      function stem(x0, y0, r, L) {
        var p = [], n = Math.round(L / 6);
        for (var i = 0; i < n; i++) { var y = -i * 6; p.push(shape('M0 ' + y + 'Q6 ' + (y - 2) + ' 3 ' + (y - 10) + 'Q0 ' + (y - 7) + ' 0 ' + (y - 5) + 'Q0 ' + (y - 7) + ' -3 ' + (y - 10) + 'Q-6 ' + (y - 2) + ' 0 ' + y + 'Z', i % 2 ? LEAF : LEAF2, '', 1)); }
        return at(x0, y0, r, 1, p);
      }
      function bell(x, y, r, s) {
        return at(x, y, r, s, [line('M0 -9Q1 -5 0 0', 1.1), shape('M0 -1C-8 -1 -9 7 -9 14Q-7 17 -5 13Q-2.500 18 0 14Q2.500 18 5 13Q7 17 9 14C9 7 8 -1 0 -1Z', '#fffdf6'),
          shape('M-6 1Q0 -5 6 1Q0 3 -6 1Z', '#d98a72', '', 1), line('M-4 6L-4 10M0 6L0 11M4 6L4 10', .7)]);
      }
      return flat(stem(46, 114, -26, 74), stem(76, 114, 26, 72), stem(52, 115, -11, 92), stem(70, 115, 12, 88), stem(61, 116, 0, 104),
        bell(25, 62, 14, 1), bell(41, 44, 8, 1.05), bell(78, 42, -8, 1.08), bell(98, 66, -14, 1), bell(53, 72, 6, 1.05), bell(75, 78, -6, 1.05));
    }
  };
  window.PlantArt = { has: function (n) { return !!ART[n]; }, svg: function (n) { return draw(ART[n]()); }, names: Object.keys(ART) };
})();

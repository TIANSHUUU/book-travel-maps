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

  // A nodding umbel over a rosette of toothed leaves; the calyx has its own colour.
  function primula(fill, fill2, calyx, n, drop, size) {
    var out = [], i;
    function lf(r, L, c) { return leaf(petal(L, L * .2, .1), L, c, 60, 115, r); }
    for (i = 0; i < n; i++) {
      var u = i / (n - 1) * 2 - 1, x = 60 + u * 34, y = 30 + drop * (.55 + .45 * Math.abs(u)) - (i % 2 ? 9 : 0);
      out = out.concat([line('M60 24Q' + (60 + u * 26) + ' ' + 14 + ' ' + x + ' ' + (y - 2), 1.2)]);
      out = out.concat(at(x, y, -u * 16, size, [shape('M0 3C-6 4 -7 14 -11 21Q-7 24 -4.500 20Q0 26 4.500 20Q7 24 11 21C7 14 6 4 0 3Z', i % 2 ? fill2 : fill), line('M-3 9L-4 18M3 9L4 18', .7), shape('M-4 9C-5 2 -3 -2 0 -3C3 -2 5 2 4 9L2 7L0 10L-2 7Z', calyx, '', 1)]));
    }
    return flat(lf(-76, 38, LEAF), lf(76, 38, LEAF), lf(-50, 40, LEAF2), lf(50, 40, LEAF2), lf(-24, 32, LEAF), lf(24, 32, LEAF), [line('M60 114C61 86 59 50 60 24', 2.4)], out);
  }
  // Loose stones of the scree, behind and in front of a plant.
  function stones() {
    return [shape('M4 108L14 92L30 94L36 110Z', '#c9cbd2'), shape('M84 110L90 94L106 92L116 108Z', '#c9cbd2'), shape('M34 110L42 96L58 98L62 110Z', '#d9dade'), shape('M60 111L68 97L84 98L90 110Z', '#c1c4cc')];
  }
  function front() {
    return [shape('M12 118L20 105L42 106L48 118Z', '#d9dade'), shape('M46 118L54 107L72 108L76 118Z', '#c9cbd2'), shape('M74 118L82 105L104 107L110 118Z', '#d9dade')];
  }

  // A rhododendron truss over a collar of leaves. o: fill, petals, wide, blotch,
  // spots, leaf [length, width, colour], heads [[x, y, turn, size]].
  function rhodo(o) {
    var L = o.leaf, out = [line('M60 118L60 82', 3.200)];
    [-106, 106, -138, 138, -78, 78, -50, 50].forEach(function (a, i) {
      var c = i === 2 || i === 3 ? L[2] || LEAF : i % 4 < 2 ? LEAF2 : LEAF;
      out = out.concat(at(60, 80, a, 1, [shape(L[1] < 6 ? lance(L[0], L[1]) : petal(L[0], L[1], .02), c), line('M0 -4L0 ' + -L[0] * .84, .9)]));
    });
    o.heads.forEach(function (h) {
      var p = openFlower(o.petals || 5, 17, o.wide || 16, o.fill, .86);
      if (o.blotch) p.push(shape('M-4.500 -1Q0 -9 4.500 -1Q0 3 -4.500 -1Z', o.blotch, '', .8));
      if (o.spots) p.push(dots([[-3, -9], [0, -11], [3, -9], [-1.500, -6.500], [2, -6.500]], o.spots, .9));
      p.push(line('M0 -1L-6 5M0 -1L0 7M0 -1L6 5', .7), dots([[-6, 5], [0, 7], [6, 5]], '#8a5a3c', 1.2));
      out = out.concat(at(h[0], h[1], h[2], h[3], p));
    });
    return out;
  }
  // A spurred corydalis flower, mouth to the right.
  function spurred(x, y, r, s, c, c2) {
    return at(x, y, r, s, [line('M-4 2Q-6 10 -4 16', 1), shape('M-2 -3C-10 -9 -20 -10 -22 -3C-23 4 -12 6 -2 3Z', c), shape('M-4 -3C2 -8 8 -14 17 -13C18 -7 13 -4 9 0C13 3 18 6 15 12C8 13 2 7 -4 3Z', c2), line('M-2 0L10 0M4 -5Q9 -7 13 -9M4 4Q8 7 12 8', .8)]);
  }
  // A mountain ash: feathered leaves with a flat cluster of flowers or berries.
  function ash(berries) {
    function lf(x, y, r, s, c) {
      var p = [line('M0 0L0 -58', 1.4)], i;
      for (i = 1; i < 7; i++) p.push(shape(lance(17, 4.500), c, 'translate(0 ' + -i * 8.500 + ') rotate(-62)', 1.1), shape(lance(17, 4.500), c, 'translate(0 ' + -i * 8.500 + ') rotate(62)', 1.1));
      p.push(shape(lance(15, 4.500), c, 'translate(0 -56)', 1.1));
      return at(x, y, r, s, p);
    }
    var out = [], pts = [[36, 78], [48, 70], [60, 67], [72, 70], [84, 78], [42, 89], [54, 82], [66, 82], [78, 89], [60, 95], [48, 100], [72, 100]];
    pts.forEach(function (p) { out.push(line('M60 52L' + p[0] + ' ' + p[1], 1)); });
    pts.forEach(function (p) {
      out = out.concat(berries ? at(p[0], p[1], 0, 1, [shape('M0 -6C7 -6 7 6 0 6C-7 6 -7 -6 0 -6Z', '#fffdf6'), line('M-2 4l2-1.500l2 1.500', .8)]) :
        at(p[0], p[1], p[0], 1, flat(openFlower(5, 8, 6.500, '#fffdf6', .9), dots([[0, 0]], '#e8d36a', 1.7))));
    });
    return flat([line('M60 6L60 54', 2.6)], lf(60, 26, -76, .76, LEAF), lf(60, 26, 76, .76, LEAF2), lf(60, 40, -118, .72, LEAF2), lf(60, 40, 118, .72, LEAF), out);
  }
  // An upright corydalis: a spike of spurred flowers over finely cut leaves.
  function poppywort(c, c2) {
    function lf(x, y, r, s, k) { return at(x, y, r, s, [line('M0 0L0 -26', 1.2)].concat([[-10, -58], [-10, 58], [-18, -50], [-18, 50], [-26, 0]].map(function (q) { return shape('M0 0C-6 -4 -9 -10 -6 -14Q-3 -13 -2 -10Q-3 -17 0 -18Q3 -17 2 -10Q3 -13 6 -14C9 -10 6 -4 0 0Z', k, 'translate(0 ' + q[0] + ') rotate(' + q[1] + ')', 1.1); }))); }
    return flat(lf(56, 116, -58, 1.05, LEAF), lf(64, 116, 58, 1.05, LEAF2), lf(58, 114, -24, .9, LEAF2), lf(63, 114, 24, .9, LEAF), [line('M60 117C61 88 59 50 60 14', 2.2)],
      spurred(44, 70, 12, .9, c, c2), spurred(80, 66, -8, .9, c, c2), spurred(44, 48, 6, .88, c, c2), spurred(79, 44, -10, .88, c, c2), spurred(47, 28, 0, .8, c, c2), spurred(74, 24, -16, .76, c, c2));
  }
  // Yellow five-petalled flowers with notched petals; the snake berry adds its fruit.
  function cinquefoil(berry) {
    var Y = '#f4cf3e', N = 'M0 0C7 -3 11 -12 8 -17Q4 -19 0 -15Q-4 -19 -8 -17C-11 -12 -7 -3 0 0Z';
    function f(x, y, r, s) { return at(x, y, r, s, flat([0, 72, 144, 216, 288].map(function (a) { return shape(N, Y, 'scale(1 .86) rotate(' + a + ')'); }), dots(ring(9, 5), '#e8a52c', 1.4), dots([[0, 0]], '#cfdca6', 2.600))); }
    function l3(x, y, r, s, k) { return at(x, y, r, s, [line('M0 12L0 0', 1.3)].concat([-76, 76, 0].map(function (a) { return shape('M0 0L-6 -5L-8 -10L-11 -13L-9 -18L-10 -22L-5 -25L0 -29L5 -25L10 -22L9 -18L11 -13L8 -10L6 -5Z', k, 'rotate(' + a + ')', 1.2); }), [line('M0 0L0 -22M0 0L-20 -5M0 0L20 -5', .8)])); }
    function ln(x, y, r, s, k) { var p = [line('M0 0L0 -40', 1.3)], i; for (i = 1; i < 6; i++) p.push(shape('M0 0L-4 -4L-4 -9L-1.500 -15L1.500 -15L4 -9L4 -4Z', k, 'translate(0 ' + -i * 7.500 + ') rotate(-66)', 1), shape('M0 0L-4 -4L-4 -9L-1.500 -15L1.500 -15L4 -9L4 -4Z', k, 'translate(0 ' + -i * 7.500 + ') rotate(66)', 1)); p.push(shape('M0 0L-4 -4L-4 -9L0 -16L4 -9L4 -4Z', k, 'translate(0 -40)', 1)); return at(x, y, r, s, p); }
    if (!berry) return flat(ln(56, 116, -66, 1, LEAF), ln(64, 116, 66, 1, LEAF2), ln(58, 115, -30, .95, LEAF2), ln(62, 115, 30, .95, LEAF), [line('M58 116C54 92 44 74 36 58M60 116C62 86 62 60 64 36M62 116C70 98 82 88 92 78', 1.8)], f(34, 52, -10, 1.12), f(93, 72, 12, 1), f(64, 30, 4, 1.24));
    return flat([line('M4 108Q34 98 60 106Q88 114 116 102', 1.8)], l3(34, 84, -8, 1.1, LEAF), l3(88, 88, 10, 1.1, LEAF2), [line('M34 97L36 102M88 101L86 108M60 106Q58 74 54 50M62 106Q72 86 82 58', 1.6)], f(52, 38, -6, 1.3),
      at(84, 44, 8, 1, [shape('M0 -13L-7 -15L-5 -9L-12 -8L-6 -4L6 -4L12 -8L5 -9L7 -15Z', LEAF, '', 1.1), shape('M0 -8C11 -9 14 4 7 12Q0 18 -7 12C-14 4 -11 -9 0 -8Z', '#dd4b3e')]), dots([[80, 42], [88, 42], [84, 47], [78, 50], [90, 50], [84, 54]], '#f6b0a0', 1));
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
    '全缘叶绿绒蒿': function () {
      var Y = '#f5da4e', G = '#a9bf83';
      function lf(r, L, c) { return leaf(petal(L, L * .24, .12), L, c, 60, 113, r); }
      return flat(lf(-74, 40, G), lf(74, 40, G), lf(-48, 42, LEAF), lf(48, 42, LEAF), lf(-22, 36, G), lf(22, 36, G),
        [line('M60 112C59 92 60 72 59 50M61 98Q80 88 88 74Q92 64 90 58', 2.2), line('M60 100l-5-2M60 92l5-2M59 84l-5-2M60 76l5-2M59 68l-5-2M74 91l3 4M82 83l4 3', .8)],
        at(89, 52, 160, 1, [shape(petal(17, 8), Y, 'rotate(-14)'), shape(petal(17, 8), Y, 'rotate(14)'), shape('M-7 -2Q0 6 7 -2Q0 -7 -7 -2Z', LEAF2)]),
        at(54, 35, -6, 1, flat(openFlower(7, 31, 21, Y, .86), dots(ring(15, 10), '#eaa03a', 1.7), dots(ring(9, 5.500), '#f0b93a', 1.6), dots([[0, 0]], '#cfe0b0', 3.2))));
    },
    '长叶绿绒蒿': function () {
      var V = '#6f66cf', V2 = '#8c86dd';
      function f(x, y, r, s, q, c) { return at(x, y, r, s, flat(openFlower(6, 17, 11.500, c || V, q), dots(ring(10, 5), '#f4e3a0', 1.5), dots([[0, 0]], '#3d4a80', 2.2))); }
      return flat(leaf(petal(38, 6, .1), 38, LEAF, 57, 113, -66), leaf(petal(38, 6, .1), 38, LEAF, 63, 113, 66), leaf(petal(34, 6, .1), 34, LEAF2, 58, 113, -36), leaf(petal(34, 6, .1), 34, LEAF2, 62, 113, 36),
        [line('M60 113C62 88 58 60 60 24', 2.2), line('M60 84Q74 80 82 72M60 66Q48 62 38 54M60 50Q72 46 80 38', 1.5), line('M60 104l-4-2M61 96l4-2M60 78l-4-2M59 58l-4 1M60 40l-4-2', .8)],
        f(86, 71, 20, .95, .8, V2), f(33, 52, -18, 1.08, .86), f(84, 35, 14, 1, .84), f(58, 20, -4, 1.12, .82, V2));
    },
    '桃儿七': function () {
      function um(x, y, r, s, c) {
        return at(x, y, r, s, [shape('M0 0C-6 -9 -18 -12 -31 -5C-37 3 -40 14 -41 25C-33 20 -29 17 -25 12C-22 24 -18 34 -11 43C-4 33 -1 23 0 13C6 21 11 25 20 28C24 14 22 4 15 -5C10 -9 4 -7 0 0Z', c),
          line('M-2 1Q-20 4 -36 19M-2 2Q-10 16 -11 36M0 1Q10 8 16 22M-20 5L-27 5M-9 18L-15 20M9 9L15 9', .8), dots([[-30, 8], [-22, 10], [-14, 28], [-6, 20], [9, 16], [14, 4]], '#6b5a73', 1.6)]);
      }
      return at(5, 4, 0, 0.92, flat([line('M60 117C61 98 58 78 60 60C61 52 60 46 60 38', 2.6), line('M60 62Q48 56 38 57M60 62Q74 55 84 57', 1.7)],
        um(40, 58, 8, .92, LEAF), at(81, 58, -8, .92, um(0, 0, 0, 1, LEAF2)).map(function (p) { return p; }),
        at(60, 28, 0, 1, flat(openFlower(6, 25, 18, '#f5b7cb', .84), dots(ring(6, 6), '#f0b93a', 2), dots([[0, 0]], '#a9c98a', 3.2)))));
    },
    '云南大百合': function () {
      var W = '#fffdf6';
      function t(x, y, r, s) {
        return at(x, y, r, s, [shape('M-2 0C-5 -8 -5 -20 -7 -27Q-15 -31 -18 -28Q-14 -38 -5 -35Q0 -43 5 -35Q14 -38 18 -28Q15 -31 7 -27C5 -20 5 -8 2 0Z', W),
          line('M0 -6L0 -33M-3 -14L-4 -28M3 -14L4 -28', .8), shape('M-3 0Q-4 -6 0 -8Q4 -6 3 0Z', '#cfdca6')]);
      }
      function heart(x, y, r, s, c) { return at(x, y, r, s, [shape('M0 0C-10 6 -18 -2 -16 -14C-14 -24 -6 -30 0 -38C6 -30 14 -24 16 -14C18 -2 10 6 0 0Z', c), line('M0 0L0 -32M0 -4Q-9 -8 -11 -18M0 -4Q9 -8 11 -18M0 -12Q-5 -18 -5 -26M0 -12Q5 -18 5 -26', .8)]); }
      return at(11, 16, 0, 0.84, flat([line('M58 117C59 90 62 50 60 14', 3)], heart(56, 108, -60, .98, LEAF), heart(62, 108, 60, .98, LEAF2), heart(59, 98, -44, .7, LEAF2),
        t(61, 74, 112, 1), t(60, 62, -114, 1.02), t(61, 46, 106, 1.02), t(60, 32, -106, 1), t(61, 20, 72, .95), t(60, 14, -34, .72)));
    },
    '偏花报春': function () { return primula('#cf58a6', '#e07fbe', '#6d3a5c', 8, 15, .98); },
    '锡金报春': function () { return primula('#f4dd5e', '#f8e98e', '#a9bf83', 8, 20, 1.02); },
    '雪山小报春': function () {
      var V = '#a78fe0', N = 'M0 0C6 -2 9 -10 7 -15Q3 -17 0 -12Q-3 -17 -7 -15C-9 -10 -6 -2 0 0Z';
      function f(x, y, r, s, q) {
        var p = [], i;
        for (i = 0; i < 5; i++) p.push(shape(N, V, 'scale(1 ' + q + ') rotate(' + 72 * i + ')'));
        return at(x, y, r, s, flat(p, dots([[0, 0]], '#fffdf6', 4.200), dots([[0, 0]], '#e9c63f', 2)));
      }
      function lf(r, L, c) { return leaf(petal(L, L * .28, .08), L, c, 60, 108, r); }
      return flat(lf(-84, 36, LEAF2), lf(84, 36, LEAF2), lf(-58, 38, LEAF), lf(58, 38, LEAF), lf(-30, 33, LEAF2), lf(30, 33, LEAF2), lf(0, 24, LEAF),
        [line('M60 106C60 88 60 74 60 62M60 62Q46 58 34 56M60 62Q74 58 88 54M60 62Q54 46 45 34M60 62Q68 46 78 30', 1.7)],
        f(29, 57, -12, 1.12, .84), f(92, 54, 14, 1.12, .84), f(44, 29, -6, 1.2, .9), f(79, 27, 10, 1.2, .9), f(61, 58, 0, 1.22, .9));
    },
    '景天点地梅': function () {
      var R = '#e4573f', p = [], i, k, rows = [[15, 24], [13, 18], [10, 12.500], [7, 7], [5, 1.500]];
      rows.forEach(function (row, j) {
        for (i = 0; i < row[0]; i++) p.push(shape('M0 0C5 -4 5 -9 0 -14C-5 -9 -5 -4 0 0Z', j % 2 ? LEAF : LEAF2, 'translate(0 0) scale(1 .62) rotate(' + (360 * (i + j / 2) / row[0]) + ') translate(0 ' + -row[1] + ')', 1));
      });
      function f(x, y, s) { return at(x, y, 0, s, flat(openFlower(5, 9, 8.500, R, .86), dots([[0, 0]], '#8d2f2a', 1.7))); }
      var heads = [[60, 12], [44, 17], [76, 17], [33, 28], [87, 28], [50, 28], [70, 28], [60, 22]], out = [];
      for (k = 0; k < heads.length; k++) out = out.concat([line('M60 47L' + heads[k][0] + ' ' + heads[k][1], 1)]);
      heads.forEach(function (h) { out = out.concat(f(h[0], h[1], 1)); });
      return flat(at(60, 90, 0, 1.12, p), [line('M60 84C61 70 59 58 60 46', 2.4)], out);
    },
    '梭砂贝母': function () {
      return flat(stones(), leaf(petal(33, 14, .15), 33, '#aab59c', 58, 100, -66), leaf(petal(33, 14, .15), 33, '#aab59c', 62, 100, 64),
        [line('M60 104C61 84 56 60 60 34Q63 20 76 22Q84 24 84 32', 2.3)], leaf(petal(31, 11, .15), 31, '#bcc5ac', 59, 82, -44), leaf(petal(31, 11, .15), 31, '#bcc5ac', 58, 74, 48),
        at(84, 30, -4, 1.18, [shape('M0 0C-15 0 -17 16 -15 30Q-9 33 -6 28Q0 36 6 28Q9 33 15 30C17 16 15 0 0 0Z', '#ecd75f'), line('M-6 4Q-9 16 -6 28M6 4Q9 16 6 28M0 2L0 30', .8),
          dots([[-10, 12], [-11, 20], [-3, 10], [-3, 18], [-3, 25], [3, 14], [3, 21], [10, 10], [11, 18], [11, 25]], '#a5743a', 1.2)]), front());
    },
    '囊距紫堇': function () {
      var V = '#bb8bd6', V2 = '#d3aee6', G = '#b3aca7';
      function f(x, y, r, s) {
        return at(x, y, r, s, [line('M-4 2Q-6 10 -4 16', 1), shape('M-2 -3C-10 -9 -20 -10 -22 -3C-23 4 -12 6 -2 3Z', V), shape('M-4 -3C2 -8 8 -14 17 -13C18 -7 13 -4 9 0C13 3 18 6 15 12C8 13 2 7 -4 3Z', V2), line('M-2 0L10 0M4 -5Q9 -7 13 -9M4 4Q8 7 12 8', .8)]);
      }
      function tri(x, y, r, s) {
        return at(x, y, r, s, [shape(petal(20, 13), G, 'rotate(-68)'), shape(petal(20, 13), G, 'rotate(68)'), shape(petal(23, 14), G), line('M0 0L0 -17M0 0L-14 -6M0 0L14 -6', .9)]);
      }
      return flat(stones(), tri(28, 96, -30, 1.05), tri(94, 96, 28, 1.05), tri(46, 103, -6, .95), tri(77, 103, 8, .95), [line('M60 100Q58 80 60 60', 2)],
        f(38, 72, 14, 1), f(84, 74, -10, 1), f(36, 50, 4, 1.05), f(83, 52, -16, 1.05), f(48, 32, -14, 1), f(78, 32, -28, .95), f(63, 60, -4, 1.05), front());
    },
    '水母雪兔子': function () {
      var W = '#f1ebe6', P = '#a884a6', P2 = '#c4a8c1', out = [], i;
      // Broad toothed leaves hang in tiers from a woolly head.
      [[82, 6, 26, 1.1], [66, 6, 28, 1.08], [52, 6, 26, 1], [40, 5, 19, .92]].forEach(function (row, j) {
        for (i = 0; i < row[1]; i++) {
          var u = i / (row[1] - 1) * 2 - 1;
          out = out.concat(at(60 + u * row[2], row[0] - 3 + 5 * u * u, u * -30, row[3], [shape('M0 0C-4 6 -10 12 -9 20L-6 19L-5 24L-2 21L0 26L2 21L5 24L6 19L9 20C10 12 4 6 0 0Z', (i + j) % 2 ? P : P2, '', 1.2), line('M0 6L0 19M-3 13L-4 18M3 13L4 18', .6)]));
        }
      });
      return flat(stones(), out,
        [shape('M36 44Q28 36 37 30Q36 20 47 20Q52 11 61 15Q71 10 76 20Q87 21 84 31Q92 38 83 44Q80 52 71 48Q64 55 57 49Q48 54 44 47Q39 48 36 44Z', W), line('M42 40q3 4 7 2M71 43q5 0 7-4M41 28q1-4 5-4M76 26q4 1 4 4', .8)],
        [[50, 30], [60, 25], [70, 30], [54, 38], [66, 38], [60, 32]].reduce(function (a, p) { return a.concat(at(p[0], p[1], 0, 1, [shape('M-3 4Q-5 -3 0 -5Q5 -3 3 4Q0 6 -3 4Z', '#7b4a86', '', 1), line('M-1.500 -5L-2.500 -8M1.500 -5L2.500 -8', .8)])); }, []), front());
    },
    '金黄杜鹃': function () {
      var Y = '#f5d64f';
      function f(x, y, r, s) { return at(x, y, r, s, flat(openFlower(5, 14, 12, Y, .86), [line('M0 0L-6 -9M0 0L3 -11M0 0L9 -5M0 0L6 7M0 0L-8 4', .8)], dots([[-6, -9], [3, -11], [9, -5], [6, 7], [-8, 4]], '#b9632e', 1.3))); }
      function tw(x, y, r) { return at(x, y, r, 1, flat([-70, -35, 0, 35, 70].map(function (a, i) { return shape(lance(13, 4.500), i % 2 ? LEAF : LEAF2, 'rotate(' + a + ')', 1); }))); }
      return flat([line('M58 118C58 100 56 90 60 76C62 66 60 60 62 50M58 96Q42 88 32 72M60 80Q78 76 90 62', 3)], tw(26, 74, -40), tw(96, 64, 44), tw(62, 32, 0), tw(46, 92, -60), tw(76, 80, 66), tw(58, 100, 80),
        f(24, 62, -10, 1), f(40, 70, 16, .95), f(34, 50, 0, 1), f(84, 60, 12, 1), f(99, 50, -8, 1), f(86, 44, 6, .95), f(52, 36, -8, 1.08), f(70, 34, 14, 1.08), f(61, 20, 0, 1.05));
    },
    '栎叶杜鹃': function () {
      var W = '#fdf3f1', K = '#f3c3cb';
      function lf(r, L, c) { return at(60, 74, r, 1, [shape(petal(L, L * .23, .1), c), line('M0 -4L0 ' + -L * .86, 1)]); }
      function b(x, y, r, s) {
        return at(x, y, r, s, flat(openFlower(5, 16, 15, W, .88), [line('M0 -3L0 -11', .7)], dots([[-3, -8], [0, -10], [3, -8], [-1, -6], [2, -5]], '#c1516d', .9), dots(ring(6, 4), K, 1.4)));
      }
      return flat([line('M60 118L60 80', 3.200)], lf(-100, 48, LEAF2), lf(100, 48, LEAF2), lf(-128, 40, '#c99763'), lf(128, 40, '#c99763'), lf(-74, 46, LEAF), lf(74, 46, LEAF), lf(-152, 30, LEAF2), lf(154, 30, LEAF2),
        b(36, 56, -30, 1), b(84, 56, 30, 1), b(42, 34, -18, 1.02), b(78, 34, 18, 1.02), b(60, 23, 0, 1.02), b(60, 66, 0, 1.02), b(60, 45, 8, 1.1));
    },
    '直距耧斗菜': function () {
      var V = '#8a63bd', V2 = '#b79be0';
      function f(x, y, r, s) {
        return at(x, y, r, s, [
          shape('M-9 6C-13 -8 -10 -18 -8 -24C-5 -18 -3 -8 -3 6Z', V), shape('M9 6C13 -8 10 -18 8 -24C5 -18 3 -8 3 6Z', V), shape('M-4 5C-6 -10 -3 -20 0 -26C3 -20 6 -10 4 5Z', V),
          shape('M-6 4C-20 4 -24 14 -25 22C-14 22 -8 16 -4 8Z', V2), shape('M6 4C20 4 24 14 25 22C14 22 8 16 4 8Z', V2),
          shape('M-8 5C-10 14 -7 22 0 24C7 22 10 14 8 5Z', '#e4d8f4'), shape('M-4 5C-9 16 -5 28 0 32C5 28 9 16 4 5Z', V2), line('M0 8L0 28', .8), dots([[-4, 27], [4, 27], [-1, 34], [2, 35]], '#f0b93a', 1.5)]);
      }
      function tern(x, y, r, s, c) {
        return at(x, y, r, s, [-58, 58, 0].map(function (a) { return shape('M0 0C7 -4 11 -11 9 -17Q6 -20 4 -16Q3 -23 0 -23Q-3 -23 -4 -16Q-6 -20 -9 -17C-11 -11 -7 -4 0 0Z', c, 'rotate(' + a + ')', 1.2); }));
      }
      return flat([line('M60 116C63 90 62 40 54 14Q46 4 42 14L40 28M61 88Q76 66 84 42Q90 34 92 44L91 54', 2), line('M60 112Q46 112 38 107M60 112Q74 112 82 107', 1.5)],
        tern(36, 109, -34, 1, LEAF), tern(84, 109, 34, 1, LEAF2), tern(61, 92, -52, .68, LEAF2), f(40, 44, 6, 1), f(91, 68, -6, .84));
    },
    '大果红杉': function () {
      var G = '#ecb63e', G2 = '#f4cb62', out = [], tiers = [[100, 40], [86, 37], [72, 32], [58, 26], [45, 20], [33, 14], [23, 9]];
      tiers.forEach(function (t, i) {
        var y = t[0], w = t[1], c = i % 2 ? G2 : G;
        out.push(shape('M60 ' + (y - 13) + 'Q' + (60 - w * .5) + ' ' + (y - 7) + ' ' + (60 - w) + ' ' + (y - 5) + 'Q' + (60 - w * .9) + ' ' + (y + 2) + ' ' + (60 - w * .72) + ' ' + y + 'Q' + (60 - w * .6) + ' ' + (y + 7) + ' ' + (60 - w * .42) + ' ' + (y + 1) +
          'Q' + (60 - w * .28) + ' ' + (y + 7) + ' 60 ' + (y + 2) + 'Q' + (60 + w * .28) + ' ' + (y + 8) + ' ' + (60 + w * .42) + ' ' + (y + 1) + 'Q' + (60 + w * .6) + ' ' + (y + 7) + ' ' + (60 + w * .72) + ' ' + y + 'Q' + (60 + w * .9) + ' ' + (y + 2) + ' ' + (60 + w) + ' ' + (y - 5) + 'Q' + (60 + w * .5) + ' ' + (y - 7) + ' 60 ' + (y - 13) + 'Z', c, '', 1.3));
      });
      return flat([shape('M56 118L58 14L62 14L64 118Z', '#b98a63')], out, [shape('M57 20L60 5L63 20Z', G2, '', 1.3), line('M34 118Q60 112 88 118', 1.2)],
        dots([[38, 88], [80, 74], [46, 62], [74, 92], [70, 48], [52, 100]], '#8a5a3c', 2.3));
    },
    '华山松': function () {
      function nd(x, y, r, s) { // a bundle of five needles
        return at(x, y, r, s, [-26, -13, 0, 13, 26].map(function (a, i) { return shape('M-1.100 0L0 -38L1.100 0Z', i % 2 ? LEAF : LEAF2, 'rotate(' + a + ')', 1); }));
      }
      var c = [], i, k;
      for (i = 0; i < 6; i++) for (k = 0; k < (i % 2 ? 4 : 3); k++) {
        var w = [9, 11, 12, 11, 9, 6][i], x = (k - ((i % 2 ? 4 : 3) - 1) / 2) * w * (i % 2 ? .62 : .85);
        c.push(shape('M' + (x - 7) + ' ' + (8 + i * 8) + 'Q' + x + ' ' + (2 + i * 8) + ' ' + (x + 7) + ' ' + (8 + i * 8) + 'Q' + x + ' ' + (18 + i * 8) + ' ' + (x - 7) + ' ' + (8 + i * 8) + 'Z', i % 2 ? '#c79a6b' : '#b98455', '', 1.2));
      }
      return at(10, 14, 0, 0.82, flat([line('M8 30Q46 24 74 34Q94 40 112 36', 3.200)], nd(28, 28, -30, .95), nd(50, 27, -6, 1), nd(84, 37, 14, 1), nd(104, 37, 52, .9), nd(30, 29, 196, .9), nd(98, 38, 158, 1),
        [line('M62 30Q62 38 62 46', 2.4), shape('M48 56C46 78 52 98 62 104C72 98 78 78 76 56Q62 44 48 56Z', '#b98455')], at(62, 46, 0, 1.08, c)));
    },
    '澜沧黄杉': function () {
      var out = [], i, k, C = '#c08c5c', C2 = '#d3a878';
      [[0, 3, 9], [11, 4, 13], [22, 4, 15], [33, 4, 14], [44, 3, 11], [54, 2, 6]].forEach(function (r, j) {
        for (i = 0; i < r[1]; i++) {
          var u = i / (r[1] - 1) * 2 - 1, x = u * r[2], y = r[0] + 40;
          out.push(shape('M-1.500 0L-2 9L-6 15L-1.500 12L0 19L1.500 12L6 15L2 9L1.500 0Z', '#e9d79a', 'translate(' + (60 + x * 1.35) + ' ' + (y + 5) + ') rotate(' + u * -38 + ')', 1.1));
          out.push(shape('M' + (52 + x) + ' ' + y + 'Q' + (60 + x) + ' ' + (y - 9) + ' ' + (68 + x) + ' ' + y + 'Q' + (69 + x) + ' ' + (y + 9) + ' ' + (60 + x) + ' ' + (y + 11) + 'Q' + (51 + x) + ' ' + (y + 9) + ' ' + (52 + x) + ' ' + y + 'Z', j % 2 ? C2 : C, '', 1.2));
        }
      });
      var nd = [];
      for (k = 0; k < 9; k++) { nd = nd.concat(at(14 + k * 11.500, 22 + Math.sin(k) * 1.2, -34, 1, [shape(lance(17, 2.600), k % 2 ? LEAF : LEAF2, '', 1)])); nd = nd.concat(at(18 + k * 11.500, 23, 146, 1, [shape(lance(14, 2.600), k % 2 ? LEAF2 : LEAF, '', 1)])); }
      return flat(nd, [line('M6 23Q60 18 114 24', 2.8), line('M60 22L60 34', 2.6)], out);
    },
    '丽江槭': function () {
      function lf(x, y, r, s, c) {
        return at(x, y, r, s, [shape('M0 0C-6 4 -12 2 -17 -4L-15 -7L-26 -12L-22 -15L-29 -24C-20 -23 -14 -22 -9 -19C-8 -28 -5 -40 0 -50C5 -40 8 -28 9 -19C14 -22 20 -23 29 -24L22 -15L26 -12L15 -7L17 -4C12 2 6 4 0 0Z', c),
          line('M0 0L0 -42M0 -2L-22 -20M0 -2L22 -20M0 -18L-4 -26M0 -18L4 -26M0 -28L-3 -34M0 -28L3 -34', .9)]);
      }
      function key(x, y, r, s) { // a pair of winged seeds
        var w = 'M0 0C3 -4 7 -4 10 -1C16 4 20 12 19 20C13 19 6 13 2 6Z';
        return at(x, y, r, s, [line('M0 -10L0 0', 1), shape(w, '#eb9a86'), shape(w, '#eb9a86', 'scale(-1 1)'), dots([[3.500, 1], [-3.500, 1]], '#c4604e', 2.4), line('M8 3Q13 8 16 15M-8 3Q-13 8 -16 15', .7)]);
      }
      return at(8.5, 9, 0, 0.86, flat([line('M8 20Q52 8 112 22', 2.6), line('M34 15L34 26M86 16L88 28M60 13L60 40L60 92', 1.5)], lf(33, 27, 190, 1.02, LEAF), lf(89, 29, 168, 1.02, LEAF2),
        [line('M60 48Q52 50 47 56M60 58Q70 60 75 66M60 74Q50 76 45 84', 1)], key(46, 60, 8, .8), key(76, 70, -8, .86), key(44, 88, 8, .84), key(62, 98, 0, .95)));
    },
    '青荚叶': function () {
      function lf(x, y, r, s, c, n) {
        var d = 'M0 0C-7 -4 -13 -10 -15 -17L-17.500 -19L-17 -25L-19 -28L-17 -34L-17.500 -38L-13 -43L-12 -47C-7 -53 -3 -58 0 -66C3 -58 7 -53 12 -47L13 -43L17.500 -38L17 -34L19 -28L17 -25L17.500 -19L15 -17C13 -10 7 -4 0 0Z';
        var b = n > 1 ? [[-4, -29], [4, -31]] : [[0, -30]];
        return at(x, y, r, s, [shape(d, c), line('M0 0L0 -58M0 -10Q-8 -14 -12 -21M0 -10Q8 -14 12 -21M0 -22Q-8 -27 -12 -34M0 -22Q8 -27 12 -34M0 -38Q-5 -42 -8 -47M0 -38Q5 -42 8 -47', .9)]
          .concat(b.map(function (q) { return dots([q], '#cfe07a', 6); })).concat(b.map(function (q) { return line('M' + (q[0] - 3) + ' ' + (q[1] - 2) + 'q1.500-2.500 4-2.500', .9); })).reduce(function (a, z) { return a.concat(z); }, []));
      }
      return at(3.5, 4, 0, 0.94, flat([line('M58 118C56 104 60 92 58 78', 2.6)], lf(56, 92, -68, .88, LEAF2, 1), lf(60, 92, 66, .88, LEAF2, 1), lf(58, 80, 0, 1.12, LEAF, 2)));
    },
    '圆穗蓼': function () {
      function sp(x, y, r, s, c) {
        var p = [], i, j, rows = [[-32, 1], [-27, 3], [-22, 4], [-17, 5], [-12, 5], [-7, 4], [-2, 3]];
        rows.forEach(function (row, j) { for (i = 0; i < row[1]; i++) p.push(shape('M0 3.500C-4 2 -4 -3 0 -4C4 -3 4 2 0 3.500Z', (i + j) % 2 ? c : '#f7bfd2', 'translate(' + (i - (row[1] - 1) / 2) * 5 + ' ' + row[0] + ')', 1)); });
        return at(x, y, r, s, p);
      }
      function lf(r, L, c) { return leaf(lance(L, 5.500), L, c, 60, 115, r); }
      var K = '#ec8fb2';
      return flat(lf(-72, 38, LEAF), lf(72, 38, LEAF), lf(-50, 42, LEAF2), lf(50, 42, LEAF2), lf(-26, 34, LEAF), lf(26, 34, LEAF),
        [line('M59 114C54 94 42 76 32 60M60 114C60 90 60 70 61 50M61 114C68 94 78 80 88 68', 1.900)], [shape(lance(16, 3), LEAF2, 'translate(48 86) rotate(-68)', 1), shape(lance(16, 3), LEAF2, 'translate(60 82) rotate(48)', 1)],
        sp(32, 62, -14, 1.02, K), sp(61, 50, 0, 1.22, K), sp(88, 70, 14, 1, K));
    },
    '火绒草': function () {
      var W = '#fbf8ee', S = '#bccab0';
      function star(x, y, r, s) {
        var p = [], i, L;
        for (i = 0; i < 9; i++) { L = i % 2 ? 19 : 26; p.push(shape(petal(L, 5.500, .18), W, 'scale(1 .84) rotate(' + 40 * i + ')')); p.push(line('M0 0L0 ' + -L * .7, .5)); p[p.length - 1].i = p[p.length - 1].i.replace('/>', ' transform="scale(1 .84) rotate(' + 40 * i + ')"/>'); }
        return at(x, y, r, s, flat(p, dots([[0, -1], [-6, 1], [6, 1], [-3, -6], [3, -6], [-3, 5], [3, 5]], '#e8cd6a', 3.300), dots([[0, -1], [-6, 1], [6, 1], [-3, -6], [3, -6], [-3, 5], [3, 5]], '#b98a3a', .9)));
      }
      return flat([line('M58 118C58 96 54 74 50 50M62 118C66 102 78 90 88 78', 2.2)], leaf(lance(32, 4), 32, S, 58, 114, -62), leaf(lance(32, 4), 32, S, 62, 114, 66), leaf(lance(27, 4), 27, S, 58, 100, -46), leaf(lance(24, 3.500), 24, S, 57, 88, 52), leaf(lance(24, 3.500), 24, S, 55, 76, -52), leaf(lance(18, 3), 18, S, 76, 94, 98),
        star(88, 74, 10, .78), star(48, 38, -6, 1.22));
    },
    '柴胡叶垂头菊': function () {
      var Y = '#f3cf45', out = [], i;
      for (i = 0; i < 9; i++) { var u = i / 8 * 2 - 1; out.push(shape(petal(31, 7), i % 2 ? '#f8e07a' : Y, 'translate(' + u * 9 + ' 8) rotate(' + (180 - u * 52) + ')')); }
      return at(2, 2, 0, 0.95, flat(leaf(petal(42, 15, .1), 42, LEAF, 56, 115, -52), leaf(petal(42, 15, .1), 42, LEAF2, 62, 115, 50), leaf(petal(30, 10, .1), 30, LEAF2, 59, 115, -14),
        [line('M59 115C60 90 52 60 52 38Q52 16 68 17Q80 18 80 30', 2.5), line('M54 60l-4-1M55 72l4-1M53 48l4-1M57 86l-4-1', .8)], leaf(lance(20, 4), 20, LEAF, 55, 72, 44),
        at(80, 34, -6, 1.06, flat(out, [shape('M-15 10C-15 -2 -8 -7 0 -7C8 -7 15 -2 15 10Q0 17 -15 10Z', '#56705f'), line('M-9 -2L-10 11M-3 -6L-4 13M3 -6L4 13M9 -2L10 11', 1)]))));
    },
    '椭圆叶花锚': function () {
      var V = '#8d86da';
      function an(x, y, r, s) { // four petals, each with an upturned spur
        return at(x, y, r, s, [line('M0 -12L0 -4', 1), shape('M-5 4C-13 6 -18 0 -20 -9C-15 -5 -10 -5 -5 -3Z', V), shape('M5 4C13 6 18 0 20 -9C15 -5 10 -5 5 -3Z', V),
          shape('M-7 -5C-9 4 -7 12 0 17C7 12 9 4 7 -5Q0 -9 -7 -5Z', '#b3aeea'), shape('M-3 4C-6 11 -9 14 -13 14C-9 9 -7 4 -6 0Z', V), shape('M3 4C6 11 9 14 13 14C9 9 7 4 6 0Z', V), line('M0 -4L0 13', .8)]);
      }
      function pr(y, L, c) { return flat(leaf(lance(L, L * .3), L, c, 59, y, -62), leaf(lance(L, L * .3), L, c, 61, y, 62)); }
      return flat([line('M60 118L60 20', 2.2)], pr(108, 34, LEAF), pr(84, 31, LEAF2), pr(58, 23, LEAF), [line('M60 80Q46 74 38 64M60 80Q76 74 84 64M60 56Q48 50 43 42M60 56Q72 50 78 42M60 34L60 24', 1.2)],
        an(34, 74, -6, .95), an(87, 74, 6, .95), an(39, 48, -8, .95), an(82, 48, 8, .95), an(60, 26, 0, 1.12));
    },
    '蓝钟花': function () {
      var B = '#7486e0', B2 = '#93a2ea';
      function f(x, y, r, s, q, c) {
        return at(x, y, r, s, flat(openFlower(5, 25, 16, c || B, q || .9), [line('M0 -6L0 -18M6 -2L16 -6M4 5L10 14M-4 5L-10 14M-6 -2L-16 -6', .6)], dots(ring(10, 5.500), '#fffdf6', 2), dots([[0, 0]], '#fff3c2', 3.200)));
      }
      function tuft(x, y, r) { return at(x, y, r, 1, [-64, 64, 0].map(function (a) { return shape(petal(19, 7, .12), a ? LEAF2 : LEAF, 'rotate(' + a + ')', 1.2); })); }
      return flat([line('M22 116Q44 100 40 66M60 118Q66 100 84 74M58 116Q58 80 62 40', 1.900)], tuft(29, 108, -24), tuft(51, 108, 4), tuft(74, 110, 14), tuft(94, 100, 34), tuft(60, 76, 0),
        f(34, 60, -10, 1.05, .88), f(88, 70, 12, 1.02, .84, B2), f(64, 32, 0, 1.12, .9));
    },
    '展毛银莲花': function () {
      var W = '#fffdf8';
      function f(x, y, r, s, q) {
        return at(x, y, r, s, flat(openFlower(6, 24, 16, W, q || .88), ring(6, 9, Math.PI / 6).map(function (p) { return shape('M0 0C3 -2 3 -8 0 -12C-3 -8 -3 -2 0 0Z', '#b9a4e0', 'scale(1 ' + (q || .88) + ') rotate(' + (Math.atan2(p[1], p[0]) * 180 / Math.PI + 90) + ')', .6); }),
          dots(ring(12, 6.500), '#f0cf4a', 1.5), dots([[0, 0]], '#9db870', 3.600)));
      }
      function cut(x, y, r, s, c) {
        return at(x, y, r, s, [-54, 54, 0].map(function (a) { return shape('M0 0L-3 -12L-9 -20L-4 -19L-5 -27L0 -21L5 -27L4 -19L9 -20L3 -12Z', c, 'rotate(' + a + ')', 1.2); }));
      }
      return at(5, 3, 0, 0.92, flat([line('M58 118C58 100 58 92 60 78M60 78Q46 62 38 46M60 78Q76 66 86 54M60 78Q62 56 64 34', 2)], cut(32, 112, -40, 1.05, LEAF), cut(90, 112, 40, 1.05, LEAF2), cut(60, 86, -62, .95, LEAF2), cut(60, 86, 62, .95, LEAF), cut(60, 84, 0, .8, LEAF),
        f(31, 40, -16, 1, .84), f(92, 50, 16, .96, .82), f(64, 25, 4, 1.08)));
    },
    '黄花杓兰': function () {
      var Y = '#f4e07a', Y2 = '#f9efb4';
      function lf(x, y, r, s, c) { return at(x, y, r, s, [shape('M0 0C-15 -8 -17 -28 0 -48C17 -28 15 -8 0 0Z', c), line('M0 0L0 -44M-2 -2Q-10 -20 -3 -40M2 -2Q10 -20 3 -40M-3 -4Q-14 -20 -7 -34M3 -4Q14 -20 7 -34', .9)]); }
      return flat([line('M60 118C60 92 60 70 60 46', 2.8)], lf(59, 114, -58, .92, LEAF), lf(61, 114, 58, .92, LEAF2), lf(59, 92, -50, .9, LEAF2), lf(61, 92, 50, .9, LEAF), at(60, 48, 0, 1, [shape(petal(38, 11, .1), LEAF, 'rotate(20)'), line('M3 -8L11 -30', .9)]),
        at(56, 40, 0, 1.12, [shape('M0 0C-8 -8 -9 -20 0 -32C9 -20 8 -8 0 0Z', Y2), line('M0 -3L0 -26', .7), shape('M-3 0C-14 -6 -24 -2 -30 8C-22 10 -12 9 -3 4Z', Y2), shape('M3 0C14 -6 24 -2 30 8C22 10 12 9 3 4Z', Y2),
          shape('M-9 4C-17 14 -15 32 0 35C15 32 17 14 9 4Q0 -2 -9 4Z', Y), shape('M-7 5Q0 -1 7 5Q0 12 -7 5Z', '#dcb93c', '', 1.2), dots([[-7, 18], [5, 16], [-2, 24], [8, 23], [-8, 26], [1, 14]], '#b8743a', 1)]));
    },
    '香柏': function () {
      var G = '#5f8f78', G2 = '#85ad8b', out = [];
      function fl(x, y, r, s, c) { return at(x, y, r, s, [shape('M0 4C-7 4 -10 -1 -8 -7C-12 -12 -9 -18 -6 -19C-8 -26 -3 -31 0 -36C3 -31 8 -26 6 -19C9 -18 12 -12 8 -7C10 -1 7 4 0 4Z', c), line('M0 0L0 -26M0 -6L-4 -12M0 -10L4 -16M0 -17L-3 -22', .8)]); }
      // Sprays from the top down, so the lower ones overlap the upper.
      [[38, 1, 0], [52, 2, 9], [68, 3, 19], [85, 4, 27], [101, 5, 35]].forEach(function (row, j) {
        for (var i = 0; i < row[1]; i++) { var u = row[1] > 1 ? i / (row[1] - 1) * 2 - 1 : 0; out = out.concat(fl(60 + u * row[2], row[0] - Math.abs(u) * 3, u * 32, 1, (i + j) % 2 ? G2 : G)); }
      });
      return flat([shape('M54 117Q57 104 55 92L65 92Q64 104 68 117Z', '#b98a63'), line('M40 117Q60 113 82 117', 1.3)], out, dots([[48, 52], [70, 62], [40, 78], [62, 84], [82, 86], [60, 44]], '#4a5fa8', 2.4));
    },
    '鹿蹄草': function () {
      var K = '#fbdfe2';
      function b(x, y, r, s) {
        return at(x, y, r, s, [line('M0 -7L0 0', 1), shape('M0 0C-12 -1 -13 8 -11 13C-7 13 -4 10 -3 7Z', K), shape('M0 0C12 -1 13 8 11 13C7 13 4 10 3 7Z', K), shape('M0 0C-8 3 -8 12 0 16C8 12 8 3 0 0Z', '#fdf1ef'), line('M0 12Q0 19 5 21', 1.3), shape('M-5 1Q0 -4 5 1Q0 4 -5 1Z', '#d0707f', '', 1), dots([[-4, 14], [4, 14]], '#d99a3a', 1.2)]);
      }
      function lf(x, y, r, s, c) { return at(x, y, r, s, [line('M0 0L0 -10', 1.6), shape('M0 -8C-15 -8 -19 -22 -12 -32C-6 -39 6 -39 12 -32C19 -22 15 -8 0 -8Z', c), line('M0 -9L0 -32M0 -14Q-7 -17 -10 -24M0 -14Q7 -17 10 -24M0 -22Q-4 -25 -5 -30M0 -22Q4 -25 5 -30', .9)]); }
      return flat(lf(57, 108, -66, .92, LEAF2), lf(63, 108, 66, .92, LEAF2), lf(58, 110, -28, .86, LEAF), lf(63, 110, 30, .86, LEAF), [line('M60 116C62 84 58 50 61 8', 2.4)],
        [line('M60 66Q50 60 42 56M60 58Q70 52 79 50M60 44Q52 38 45 34M60 36Q68 30 76 28M61 22Q55 16 51 14M61 14Q66 9 70 8', 1.2)], b(41, 63, 8, 1), b(80, 57, -8, 1), b(44, 40, 8, .98), b(77, 34, -8, .98), b(50, 19, 6, .84), b(71, 13, -8, .8));
    },
    '龙胆': function () {
      var B = '#4a78cf', B2 = '#7ba3e4';
      function g(x, y, r, s) { // a pleated trumpet, darker stripes outside
        return at(x, y, r, s, [shape('M0 0C-8 -8 -10 -26 -13 -40L-19 -50L-9 -46L-6 -56L0 -47L6 -56L9 -46L19 -50L13 -40C10 -26 8 -8 0 0Z', B2), shape('M-3 -4C-6 -16 -7 -30 -8 -43L-5 -47C-3 -34 -2 -18 -1 -4Z', B, '', .8), shape('M3 -4C6 -16 7 -30 8 -43L5 -47C3 -34 2 -18 1 -4Z', B, '', .8),
          shape('M-5 -4C-8 -12 -7 -18 -5 -22L-2 -13L0 -23L2 -13L5 -22C7 -18 8 -12 5 -4Q0 2 -5 -4Z', LEAF2, '', 1.2)]);
      }
      function tuft(x, y) { return at(x, y, 0, 1, [-78, 78, -52, 52, -24, 24].map(function (a, i) { return shape(lance(i < 2 ? 25 : 22, 4), i % 4 < 2 ? LEAF : LEAF2, 'rotate(' + a + ')', 1.2); })); }
      return flat(tuft(34, 112), tuft(88, 112), tuft(61, 113), g(33, 98, -14, .92), g(90, 98, 14, .92), g(61, 88, 0, 1.28));
    },
    '高原毛茛': function () {
      var Y = '#f6d33c';
      function f(x, y, r, s, q) { return at(x, y, r, s, flat(openFlower(5, 18, 15, Y, q || .86), [line('M0 -5L0 -13M5 -2L12 -4M3 4L8 10M-3 4L-8 10M-5 -2L-12 -4', .6)], dots(ring(10, 5.500), '#e8a52c', 1.5), dots([[0, 0]], '#9db870', 3.200))); }
      function lf(x, y, r, s, c) { return at(x, y, r, s, [line('M0 0L0 -8', 1.4)].concat([-56, 56, 0].map(function (a) { return shape('M0 0L-4 -9L-8 -15L-4 -15L-3 -21L0 -17L3 -21L4 -15L8 -15L4 -9Z', c, 'translate(0 -7) rotate(' + a + ')', 1.2); }))); }
      return flat([line('M58 116C54 92 44 74 36 56M60 116C62 88 62 60 64 34M62 116C70 98 80 86 90 74', 1.900)], lf(34, 112, -50, 1, LEAF), lf(88, 112, 50, 1, LEAF2), lf(48, 114, -14, 1, LEAF2), lf(74, 114, 16, 1, LEAF), lf(62, 78, -62, .62, LEAF),
        f(34, 50, -12, 1, .84), f(92, 69, 14, .92, .8), f(64, 26, 4, 1.12, .88));
    },
    '黄杯杜鹃': function () {
      var Y = '#f7ea9c';
      function lf(r, L, c) { return at(60, 78, r, 1, [shape(petal(L, L * .3, .02), c), line('M0 -4L0 ' + -L * .86, 1)]); }
      function b(x, y, r, s) { // an open cup with a red blotch at its base
        return at(x, y, r, s, flat(openFlower(5, 18, 18, Y, .86), [shape('M-4 -1Q0 -8 4 -1Q0 3 -4 -1Z', '#c2526a', '', .8)], [line('M0 -2L-6 -10M0 -2L0 -12M0 -2L6 -10', .7)], dots([[-6, -10], [0, -12], [6, -10]], '#a5743a', 1.3)));
      }
      return flat([line('M60 118L60 82', 3.200)], lf(-104, 44, LEAF2), lf(104, 44, LEAF2), lf(-76, 46, LEAF), lf(76, 46, LEAF), lf(-136, 34, LEAF), lf(136, 34, LEAF), lf(-46, 46, LEAF2), lf(46, 46, LEAF2),
        b(35, 50, -24, 1.02), b(86, 50, 24, 1.02), b(47, 28, -10, 1), b(75, 28, 12, 1), b(60, 58, 0, 1.14));
    },
    '岩须': function () {
      function stem(x0, y0, r, L) {
        var p = [], n = Math.round(L / 6);
        for (var i = 0; i < n; i++) { var y = -i * 6; p.push(shape('M0 ' + y + 'Q6 ' + (y - 2) + ' 3.500 ' + (y - 9) + 'Q0 ' + (y - 6) + ' -3.500 ' + (y - 9) + 'Q-6 ' + (y - 2) + ' 0 ' + y + 'Z', i % 2 ? LEAF : LEAF2, '', .9)); }
        return at(x0, y0, r, 1, p);
      }
      function bell(x, y, r, s) {
        return at(x, y, r, s, [line('M0 -13Q1 -7 0 0', 1.1), shape('M0 -1C-9 -1 -11 7 -10 13Q-12 18 -8 19Q-6 14 -4 14Q-2 20 0 20Q2 20 4 14Q6 14 8 19Q12 18 10 13C11 7 9 -1 0 -1Z', '#fffdf6'),
          shape('M-8 2Q0 -6 8 2L4 5L0 3L-4 5Z', '#cf6a5c', '', 1), line('M-4 8L-5 13M4 8L5 13', .7)]);
      }
      return flat(stem(38, 116, -20, 66), stem(84, 116, 20, 66), stem(50, 117, -8, 84), stem(72, 117, 8, 80), stem(61, 117, 0, 60),
        bell(25, 58, 8, 1.1), bell(44, 38, 4, 1.15), bell(74, 34, -4, 1.15), bell(97, 60, -8, 1.1), bell(59, 60, 0, 1.2));
    },
    '丛菔': function () {
      var V = '#b7a6e4', V2 = '#cbbdf0';
      function f(x, y, r, s, c) { return at(x, y, r, s, flat([45, 135, 225, 315].map(function (a) { return shape(petal(15, 14), c, 'scale(1 .9) rotate(' + a + ')'); }), [line('M3 -3L8 -8M-3 -3L-8 -8M3 3L8 8M-3 3L-8 8', .6)], dots([[0, 0]], '#f3e27a', 3), dots([[0, 0]], '#9db870', 1.200))); }
      function tuft(x, y) { return at(x, y, 0, 1, [-80, 80, -54, 54, -26, 26].map(function (a, i) { return shape(petal(23, 5.500, .15), i % 4 < 2 ? LEAF : LEAF2, 'rotate(' + a + ')', 1.1); })); }
      return flat(stones(), tuft(36, 102), tuft(86, 102), tuft(61, 104), f(32, 84, 8, 1, V), f(90, 84, -8, 1, V), f(24, 60, 12, 1, V2), f(98, 60, -10, 1, V2), f(47, 66, -4, 1.02, V2), f(75, 66, 6, 1.02, V), f(42, 40, 6, 1, V), f(81, 40, -6, 1, V2), f(61, 48, 10, 1.05, V), f(61, 84, 4, 1.05, V2), front());
    },
    '盘状雪灵芝': function () {
      var out = [], i, j, n;
      for (j = 0; j < 5; j++) { // a tight cushion of tiny leaf tufts
        n = [5, 7, 9, 9, 8][j];
        for (i = 0; i < n; i++) {
          var u = i / (n - 1) * 2 - 1, x = 60 + u * [24, 36, 45, 48, 46][j], y = 62 + j * 10 - (1 - u * u) * [12, 9, 6, 3, 0][j];
          out = out.concat(at(x, y, u * 30, 1, [shape('M-7 5C-9 0 -7 -5 -4 -7L-2 -3L0 -9L2 -3L4 -7C7 -5 9 0 7 5Q0 8 -7 5Z', (i + j) % 2 ? LEAF : LEAF2, '', 1)]));
        }
      }
      function f(x, y) { return at(x, y, 0, 1, flat(openFlower(5, 7.500, 6, '#fffdf6', .85), dots([[0, 0]], '#dcc65a', 1.8))); }
      return flat([shape('M6 112L16 98L104 98L114 112Z', '#c9cbd2')], out, f(38, 58), f(60, 48), f(83, 58), f(26, 76), f(50, 72), f(72, 74), f(96, 78), f(38, 92), f(62, 90), f(86, 93), front());
    },
    '川滇小檗': function () {
      function lf(x, y, r, s, c) { return at(x, y, r, s, [shape('M0 0C-9 -4 -13 -14 -11 -24Q-6 -32 0 -30Q6 -32 11 -24C13 -14 9 -4 0 0Z', c), line('M0 0L0 -25M0 -9L-6 -16M0 -9L6 -16', .9)]); }
      function berries(x, y, s) {
        var p = [[0, 6], [-5, 12], [5, 14], [-5, 21], [5, 23], [-4, 30], [4, 32], [0, 39]], o = [line('M0 0L0 36', 1.1)];
        p.forEach(function (q) { o.push(line('M0 ' + (q[1] - 5) + 'L' + q[0] + ' ' + q[1], .8)); });
        return at(x, y, 0, s, o.concat(p.map(function (q) { return shape('M0 -4.500C4 -4.500 4 4 0 4.500C-4 4 -4 -4.500 0 -4.500Z', '#a9c65e', 'translate(' + q[0] + ' ' + q[1] + ')', 1.1); })));
      }
      return at(4, 14, 0, 0.93, flat([line('M6 26Q56 14 114 28', 3), line('M26 23L22 34M26 23L28 35M60 20L56 31M60 20L63 32M94 23L91 35M94 23L98 34', 1.4)], lf(26, 23, -30, .82, LEAF), lf(30, 23, 34, .72, LEAF2), lf(60, 20, -34, .66, LEAF2), lf(64, 21, 30, .66, LEAF), lf(94, 24, -26, .8, LEAF2), lf(98, 24, 36, .74, LEAF),
        lf(40, 22, 200, .74, LEAF2), lf(78, 22, 166, .74, LEAF), berries(24, 40, 1.12), berries(60, 34, 1.5), berries(96, 40, 1.12)));
    },
    '红豆杉': function () {
      var G = '#5f8f78', out = [];
      function tw(x, y, r, n, s) {
        var p = [line('M0 0L0 ' + -n * 6, 1.8)], i;
        for (i = 0; i < n; i++) p.push(shape(lance(17 - i * .5, 2.800), i % 2 ? G : LEAF2, 'translate(0 ' + (-i * 6 - 2) + ') rotate(-66)', 1), shape(lance(17 - i * .5, 2.800), i % 2 ? LEAF2 : G, 'translate(0 ' + (-i * 6 - 4) + ') rotate(66)', 1));
        p.push(shape(lance(13, 2.600), G, 'translate(0 ' + -n * 6 + ')', 1));
        return at(x, y, r, s, p);
      }
      function berry(x, y) { return at(x, y, 0, 1, [shape('M0 -7C8 -7 9 4 4 7Q0 9 -4 7C-9 4 -8 -7 0 -7Z', '#dd4b3e'), dots([[0, 5]], '#4b5a3a', 2.600), line('M-4 -2Q-3 -5 0 -5', .8)]); }
      return flat(tw(58, 114, -44, 9, 1), tw(62, 114, 44, 9, 1), tw(60, 116, 0, 14, 1), berry(43, 76), berry(76, 58), berry(47, 42), berry(86, 92), berry(28, 98));
    },
    '仙人掌': function () {
      function pad(x, y, r, s, c) {
        var sp = [[-9, -14], [8, -12], [0, -22], [-11, -28], [11, -26], [-5, -38], [7, -37]];
        return at(x, y, r, s, [shape('M0 0C-12 -2 -19 -16 -17 -30C-15 -44 -7 -51 0 -51C7 -51 15 -44 17 -30C19 -16 12 -2 0 0Z', c), line(sp.map(function (p) { return 'M' + p[0] + ' ' + p[1] + 'l-3.500 -4M' + p[0] + ' ' + p[1] + 'l3.500 -4M' + p[0] + ' ' + p[1] + 'l0 -5.500'; }).join(''), .9)]);
      }
      function f(x, y, r, s) { return at(x, y, r, s, [shape('M-4 0C-6 -5 -6 -9 -5 -12L5 -12C6 -9 6 -5 4 0Z', LEAF), shape(petal(15, 7), '#f6d33c', 'translate(0 -10) rotate(-46)'), shape(petal(15, 7), '#f6d33c', 'translate(0 -10) rotate(46)'), shape(petal(17, 8), '#f9e070', 'translate(0 -10) rotate(-16)'), shape(petal(17, 8), '#f9e070', 'translate(0 -10) rotate(16)'), line('M-3 -13L-3 -18M0 -13L0 -20M3 -13L3 -18', .8)]); }
      return at(6, 7, 0, 0.9, flat([line('M22 117Q60 112 98 117', 1.4)], pad(47, 74, -42, .84, LEAF2), pad(75, 76, 44, .84, LEAF), pad(60, 116, 0, 1.08, LEAF), pad(62, 64, 4, .74, LEAF2), f(17, 42, -34, .84), f(105, 46, 38, .84), f(64, 27, 4, .9), f(32, 38, -8, .7)));
    },
    '紫菀': function () {
      var V = '#a48ae0', V2 = '#b9a4ea';
      function f(x, y, r, s, q) {
        var p = [], i; for (i = 0; i < 16; i++) p.push(shape(petal(23, 4.200, .06), i % 2 ? V : V2, 'scale(1 ' + (q || .84) + ') rotate(' + 22.5 * i + ')', 1.1));
        return at(x, y, r, s, flat(p, [shape('M-8 0C-8 -9 8 -9 8 0C8 9 -8 9 -8 0Z', '#f0a52f')], dots([[-4, -2], [0, -4], [4, -2], [-3, 2], [1, 1], [4, 3], [0, 5]], '#c97a22', .9)));
      }
      function lf(x, y, r, L, c) { return leaf(petal(L, L * .2, .15), L, c, x, y, r); }
      return flat(lf(58, 114, -70, 34, LEAF), lf(62, 114, 70, 34, LEAF), lf(58, 114, -40, 32, LEAF2), lf(62, 114, 40, 32, LEAF2), [line('M58 114C56 96 50 84 42 66M61 114C64 92 74 76 82 52', 2.1)], lf(55, 94, -56, 17, LEAF), lf(66, 90, 60, 18, LEAF2), f(38, 58, -12, 1, .8), f(84, 40, 10, 1.22, .86));
    },
    '头状四照花': function () {
      var W = '#fbf6d8';
      function fl(x, y, r, s) {
        return at(x, y, r, s, flat([0, 90, 180, 270].map(function (a) { return shape('M0 0C-13 -6 -15 -18 0 -29C15 -18 13 -6 0 0Z', W, 'scale(1 .88) rotate(' + a + ')'); }), [line('M0 -8L0 -22M8 0L22 0M0 7L0 19M-8 0L-22 0', .7), shape('M-7.500 0C-7.500 -9 7.500 -9 7.500 0C7.500 9 -7.500 9 -7.500 0Z', '#a9c65e')], dots([[-3, -3], [2, -4], [4, 0], [-4, 1], [0, 1], [2, 4], [-2, 5]], '#e8d36a', 1)));
      }
      function lf(x, y, r, s, c) { return at(x, y, r, s, [shape(lance(40, 14), c), line('M0 0L0 -34M0 -9Q-6 -14 -7 -22M0 -9Q6 -14 7 -22M0 -17Q-4 -22 -4 -28M0 -17Q4 -22 4 -28', .8)]); }
      return flat([line('M62 118C60 96 56 84 44 66M61 100Q74 84 80 56', 2.6)], lf(60, 104, -64, .95, LEAF2), lf(62, 104, 66, .95, LEAF), lf(52, 78, -96, .85, LEAF), lf(74, 72, 100, .85, LEAF2), lf(80, 50, 30, .8, LEAF), lf(42, 62, -34, .8, LEAF2), fl(40, 62, -14, .98), fl(80, 40, 16, 1.08));
    },
    '黄牡丹': function () {
      var Y = '#f6cf3f', Y2 = '#f9de6e';
      function lf(x, y, r, s, c) { return at(x, y, r, s, [line('M0 0L0 -10', 1.6)].concat([-62, 62, -24, 24].map(function (a, i) { return shape('M0 0C-6 -8 -7 -18 -5 -24L-2 -20L0 -32L2 -20L5 -24C7 -18 6 -8 0 0Z', c, 'translate(0 -8) rotate(' + a + ')', 1.2); }))); }
      return at(5, 2, 0, 0.92, flat([line('M60 118C60 96 58 78 58 56', 2.8)], lf(59, 110, -66, 1.08, LEAF), lf(61, 110, 66, 1.08, LEAF2), lf(58, 92, -52, .8, LEAF2), lf(60, 92, 54, .8, LEAF),
        at(58, 44, 0, 1, flat(openFlower(6, 38, 28, Y, .82), openFlower(5, 27, 21, Y2, .8), dots(ring(16, 12), '#e88f2e', 2), dots(ring(10, 7.500, .3), '#f3b23c', 1.900), [shape('M-3 3C-6 -2 -4 -7 -2 -9L0 -4L2 -9C4 -7 6 -2 3 3Z', '#9db870', '', 1.1)]))));
    },
    '总状绿绒蒿': function () {
      var B = '#7f8fe2', B2 = '#9db0ee';
      function f(x, y, r, s, q, c) { return at(x, y, r, s, flat(openFlower(6, 16, 11.500, c || B, q || .84), dots(ring(10, 4.800), '#f6e3a0', 1.4), dots([[0, 0]], '#5b7a56', 2))); }
      function sp(d, w) { return line(d, w || .8); }
      return flat(leaf(petal(36, 7, .12), 36, LEAF, 57, 114, -68), leaf(petal(36, 7, .12), 36, LEAF, 63, 114, 68), leaf(petal(32, 7, .12), 32, LEAF2, 58, 114, -36), leaf(petal(32, 7, .12), 32, LEAF2, 62, 114, 36),
        [line('M60 116L60 16', 3), sp('M58 104l-5-2M62 100l5-2M58 92l-5-2M62 86l5-2M58 78l-5-2M62 72l5-2M58 62l-5-2M62 54l5-2M58 44l-5-2M62 36l5-2M58 28l-4-2'), line('M60 82Q46 80 38 74M60 78Q74 76 84 70M60 60Q48 56 40 48M60 56Q72 52 80 44M60 38Q52 34 47 28M60 34Q68 30 74 24', 1.3)],
        f(34, 72, -18, .92, .8), f(88, 68, 18, .92, .8, B2), f(36, 45, -12, .98, .84, B2), f(84, 41, 12, .98, .84), f(44, 24, -8, .9, .84), f(77, 20, 10, .9, .84, B2), f(60, 14, 0, .84, .8));
    },
    '绵参': function () {
      var W = '#e3e2d2', W2 = '#f3f1e6', K = '#d98fbb', out = [], i;
      // Woolly leaves in rings, seen from above, with pink flowers peeping out between them.
      function lf(a, L, c) {
        return shape('M0 0C-9 -4 -13 -14 -12 -' + (L - 10) + 'L-9 -' + (L - 9) + 'L-9 -' + (L - 4) + 'L-5 -' + (L - 5) + 'L-4 -' + L + 'L0 -' + (L - 3) + 'L4 -' + L + 'L5 -' + (L - 5) + 'L9 -' + (L - 4) + 'L9 -' + (L - 9) + 'L12 -' + (L - 10) + 'C13 -14 9 -4 0 0Z', c, 'scale(1 .82) rotate(' + a + ')', 1.3);
      }
      function wool(a, L) { var l = line('M-6 -' + (L - 14) + 'L-7 -' + (L - 8) + 'M0 -' + (L - 14) + 'L0 -' + (L - 7) + 'M6 -' + (L - 14) + 'L7 -' + (L - 8), .7); l.i = l.i.replace('/>', ' transform="scale(1 .82) rotate(' + a + ')"/>'); return l; }
      function fl(a, d) { return shape('M-3 0C-5 -5 -8 -7 -7 -12C-4 -15 4 -15 7 -12C8 -7 5 -5 3 0Z', K, 'scale(1 .82) rotate(' + a + ') translate(0 -' + d + ')', 1.2); }
      for (i = 0; i < 9; i++) out.push(lf(40 * i, 50, i % 2 ? W : W2), wool(40 * i, 50));
      for (i = 0; i < 7; i++) out.push(fl(51.4 * i + 12, 25));
      for (i = 0; i < 7; i++) out.push(lf(51.4 * i + 38, 34, i % 2 ? W2 : W), wool(51.4 * i + 38, 34));
      for (i = 0; i < 5; i++) out.push(fl(72 * i, 10));
      for (i = 0; i < 5; i++) out.push(lf(72 * i + 36, 20, W2));
      return flat(stones(), at(60, 62, 0, 1.06, out), [front()[0], front()[2]]);
    },
    '紫玉盘杜鹃': function () { return rhodo({ fill: '#f3c4d4', blotch: '#a8324f', leaf: [50, 13, '#d5d9cf'], heads: [[32, 52, -30, .92], [88, 52, 30, .92], [40, 32, -16, .95], [80, 32, 16, .95], [60, 22, 0, .95], [48, 60, -8, .95], [73, 60, 10, .95], [60, 43, 0, 1.05]] }); },
    '亮叶杜鹃': function () { return rhodo({ fill: '#f2a9c0', petals: 7, wide: 11, leaf: [42, 15], heads: [[34, 50, -20, 1.1], [86, 50, 20, 1.1], [48, 26, -8, 1.1], [77, 27, 10, 1.1], [60, 58, 0, 1.16]] }); },
    '宽钟杜鹃': function () { return rhodo({ fill: '#fbe3e8', blotch: '#c1516d', spots: '#c1516d', wide: 18, leaf: [54, 10, '#c9a77a'], heads: [[33, 52, -26, 1], [87, 52, 26, 1], [44, 30, -12, 1.02], [76, 30, 12, 1.02], [60, 60, 0, 1.04], [60, 40, 0, 1.08]] }); },
    '云南杜鹃': function () { return rhodo({ fill: '#f8cfdd', spots: '#d2485f', wide: 13, leaf: [30, 7], heads: [[34, 60, -14, .96], [86, 58, 12, .96], [44, 32, -10, 1.02], [78, 30, 12, 1.02], [61, 50, 0, 1.04]] }); },
    '大白花杜鹃': function () { return rhodo({ fill: '#fffdf6', petals: 7, wide: 11, leaf: [46, 14], spots: '#a9b96a', heads: [[33, 48, -22, 1.18], [87, 48, 22, 1.18], [60, 26, 0, 1.18], [60, 58, 0, 1.2]] }); },
    '卷叶杜鹃': function () { return rhodo({ fill: '#fdeaea', spots: '#c1516d', leaf: [54, 4.500, '#c99763'], heads: [[40, 52, -24, .84], [80, 52, 24, .84], [46, 35, -14, .84], [74, 35, 14, .84], [60, 28, 0, .84], [52, 62, -6, .84], [69, 62, 8, .84], [60, 46, 0, .92]] }); },
    '樱草杜鹃': function () { return rhodo({ fill: '#fdf6e8', wide: 13, leaf: [24, 8, '#c99763'], heads: [[40, 58, -20, .72], [80, 58, 20, .72], [45, 42, -12, .72], [75, 42, 12, .72], [60, 34, 0, .72], [52, 66, -6, .72], [69, 66, 8, .72], [60, 51, 0, .78]] }); },
    '平卧怒江杜鹃': function () {
      function tw(x, y) { return at(x, y, 0, 1, [-80, 80, -48, 48, -16, 16].map(function (a, i) { return shape(petal(15, 6), i % 4 < 2 ? LEAF2 : LEAF, 'rotate(' + a + ')', 1.1); })); }
      function f(x, y, r, s) { return at(x, y, r, s, flat(openFlower(5, 20, 17, '#d25a9c', .84), dots([[-3, -9], [0, -11], [3, -9], [0, -7]], '#8d2f5a', 1), [line('M0 0L-7 5M0 0L0 8M0 0L7 5', .8)], dots([[-7, 5], [0, 8], [7, 5]], '#fbe3a0', 1.3))); }
      return flat([line('M4 108Q30 98 60 104Q92 110 116 98M36 101Q34 88 32 78M62 104Q62 86 62 70M92 107Q92 92 92 82', 2.6), line('M4 116Q60 110 116 116', 1.2)], tw(18, 104), tw(46, 104), tw(77, 108), tw(104, 104), tw(32, 90), tw(62, 86), tw(92, 92), f(31, 70, -10, 1.12), f(92, 74, 10, 1.08), f(62, 46, 0, 1.2));
    },
    '血红杜鹃': function () {
      function bell(x, y, r, s) { return at(x, y, r, s, [line('M0 -10L0 0', 1.3), shape('M0 -1C-10 0 -12 12 -13 24Q-16 30 -11 30Q-8 25 -5 29Q0 34 5 29Q8 25 11 30Q16 30 13 24C12 12 10 0 0 -1Z', '#c4283a'), line('M-6 8L-7 22M0 6L0 25M6 8L7 22', .8), shape('M-5 1Q0 -4 5 1L3 4L-3 4Z', '#8d2f2a', '', 1)]); }
      function lf(r, L, c) { return at(60, 42, r, 1, [shape(petal(L, 11, .02), c), line('M0 -4L0 ' + -L * .84, .9)]); }
      return flat([line('M60 4L60 44', 3)], lf(-62, 40, LEAF), lf(62, 40, LEAF2), lf(-94, 44, LEAF2), lf(94, 44, LEAF), lf(-28, 34, LEAF2), lf(28, 34, LEAF), [line('M60 42Q42 44 34 56M60 42Q78 44 86 56M60 42L60 58', 1.3)], bell(33, 62, 12, 1.12), bell(87, 62, -12, 1.12), bell(60, 68, 0, 1.24));
    },
    '冷杉': function () {
      var G = '#4f7d6c', G2 = '#6f9f86', out = [];
      [[102, 36], [89, 33], [76, 29], [63, 25], [51, 20], [40, 15], [30, 10]].forEach(function (t, i) {
        var y = t[0], w = t[1];
        out.push(shape('M60 ' + (y - 14) + 'L' + (60 - w * .55) + ' ' + (y - 5) + 'L' + (60 - w) + ' ' + (y - 3) + 'L' + (60 - w * .8) + ' ' + (y + 1) + 'L' + (60 - w * .62) + ' ' + (y + 6) + 'L' + (60 - w * .45) + ' ' + (y + 1) + 'L' + (60 - w * .28) + ' ' + (y + 7) + 'L60 ' + (y + 2) + 'L' + (60 + w * .28) + ' ' + (y + 7) + 'L' + (60 + w * .45) + ' ' + (y + 1) + 'L' + (60 + w * .62) + ' ' + (y + 6) + 'L' + (60 + w * .8) + ' ' + (y + 1) + 'L' + (60 + w) + ' ' + (y - 3) + 'L' + (60 + w * .55) + ' ' + (y - 5) + 'Z', i % 2 ? G2 : G, '', 1.3));
      });
      function cone(x, y) { return shape('M-2.500 0C-4 -5 -3 -10 0 -11C3 -10 4 -5 2.500 0Z', '#6b5a9a', 'translate(' + x + ' ' + y + ')', 1); }
      return flat([shape('M55 118L57 98L63 98L65 118Z', '#a98468')], out, [shape('M57 20L60 6L63 20Z', G, '', 1.3), cone(50, 46), cone(70, 47), cone(47, 58), cone(74, 58), cone(60, 36), line('M36 118Q60 113 86 118', 1.2)]);
    },
    '油麦吊云杉': function () {
      function nd(x, y, n, L) { // a hanging twig
        var p = [], i;
        for (i = 0; i < n; i++) p.push(shape(lance(13, 2.200), i % 2 ? LEAF : LEAF2, 'translate(0 ' + i * 5.500 + ') rotate(' + (i % 2 ? 128 : -128) + ')', .9), shape(lance(13, 2.200), i % 2 ? LEAF2 : LEAF, 'translate(0 ' + (i * 5.500 + 2.500) + ') rotate(' + (i % 2 ? -128 : 128) + ')', .9));
        return at(x, y, 0, 1, [line('M0 -4L0 ' + n * 5.500, 1.3)].concat(p));
      }
      function cone(x, y, s) {
        var p = [shape('M0 0C-7 2 -11 10 -11 22C-11 35 -6 45 0 48C6 45 11 35 11 22C11 10 7 2 0 0Z', '#c0905f')], w = [7, 10, 11, 11, 10, 8], i, k, n, u;
        for (i = 0; i < 6; i++) for (n = i % 2 ? 2 : 3, k = 0; k < n; k++) { u = w[i] * 2 / n; p.push(line('M' + (-w[i] + k * u) + ' ' + (6 + i * 7) + 'q' + u / 2 + ' ' + 8 + ' ' + u + ' 0', 1.1)); }
        return at(x, y, 0, s, p);
      }
      return flat([line('M4 22Q56 10 116 26', 3.200)], nd(14, 24, 12), nd(30, 22, 15), nd(58, 20, 9), nd(88, 23, 15), nd(106, 27, 12), cone(45, 22, 1.3), cone(73, 24, 1.3));
    },
    '黄背栎': function () {
      var O = '#d2a24c';
      function lf(x, y, r, s, c) { return at(x, y, r, s, [shape('M0 0C-4 -2 -9 -5 -13 -11Q-11 -14 -15 -19Q-12 -22 -15 -28Q-10 -36 0 -40Q10 -36 15 -28Q12 -22 15 -19Q11 -14 13 -11C9 -5 4 -2 0 0Z', c), line('M0 0L0 -34M0 -8L-8 -14M0 -8L8 -14M0 -17L-9 -23M0 -17L9 -23M0 -26L-6 -31M0 -26L6 -31', .9)]); }
      function acorn(x, y, r) { return at(x, y, r, 1, [shape('M-8 0C-9 10 -4 18 0 20C4 18 9 10 8 0Z', '#c79a6b'), shape('M-10 1C-11 -7 -5 -10 0 -10C5 -10 11 -7 10 1Q0 5 -10 1Z', '#8a6a4a'), line('M-5 -6l2 3M0 -7l0 3M5 -6l-2 3M0 -10L0 -15', .9)]); }
      return flat([line('M60 118C58 96 62 70 60 40M60 92Q42 86 32 76M60 78Q78 72 90 62', 2.8)], lf(60, 96, 112, 1, O), lf(58, 104, -100, 1, LEAF2), lf(34, 78, -48, 1, LEAF), lf(88, 64, 52, 1, LEAF2), lf(60, 62, -56, .95, O), lf(60, 52, 40, .95, LEAF), lf(60, 44, -6, 1.05, LEAF2), acorn(44, 92, 0), acorn(78, 80, 0));
    },
    '滇西绿绒蒿': function () {
      var V = '#6a57b8', V2 = '#8f7fd0';
      function nod(x, y, r, s) { return at(x, y, r, s, flat([shape(petal(23, 11), V2, 'rotate(132)'), shape(petal(23, 11), V2, 'rotate(228)'), shape(petal(25, 12), V, 'rotate(158)'), shape(petal(25, 12), V, 'rotate(202)'), shape(petal(25, 13), V2, 'rotate(180)')], dots([[-3, 8], [3, 8], [0, 11], [-5, 12], [5, 12]], '#f6e3a0', 1.5))); }
      function lf(r, L, c) { return leaf(petal(L, L * .2, .12), L, c, 60, 115, r); }
      return flat(lf(-78, 38, LEAF), lf(78, 38, LEAF), lf(-50, 36, LEAF2), lf(50, 36, LEAF2), lf(-20, 28, LEAF), lf(20, 28, LEAF),
        [line('M56 114C48 90 38 72 28 54Q24 46 20 50M60 114C60 80 60 50 64 24Q68 14 74 20M64 114C74 96 86 86 96 72Q100 66 102 72', 1.900), line('M50 98l-4 0M44 84l4-2M38 72l-4 1M60 92l4-2M60 76l-4-2M61 60l4-2M62 44l-4-2M74 98l4 2M86 85l3 3', .8)],
        nod(20, 50, 8, 1.02), nod(74, 20, -8, 1.16), nod(102, 71, -4, .86));
    },
    '三叶紫堇': function () {
      var B = '#6f93dc', B2 = '#a3bdf0', G = '#b7aca2';
      function tri(x, y, r, s) { return at(x, y, r, s, [line('M0 8L0 0', 1.2), shape(petal(19, 14), G, 'rotate(-74)'), shape(petal(19, 14), G, 'rotate(74)'), shape(petal(21, 15), G), line('M0 0L0 -16M0 0L-14 -4M0 0L14 -4', .9)]); }
      return flat(stones(), tri(24, 98, -26, 1.1), tri(97, 98, 26, 1.1), tri(50, 104, -4, .9), tri(76, 104, 6, .9), [line('M60 102Q58 84 60 66', 1.8)], spurred(38, 74, 10, 1.04, B, B2), spurred(84, 72, -8, 1.04, B, B2), spurred(46, 48, -8, 1.08, B, B2), spurred(80, 44, -26, 1.02, B, B2), spurred(64, 64, 0, 1.04, B, B2), front());
    },
    '黄堇': function () { return poppywort('#f0cf4a', '#f9e586'); },
    '紫堇': function () { return poppywort('#a07fd0', '#c9b2ea'); },
    '乌头': function () {
      var V = '#5a63b8', V2 = '#7f88d2';
      function h(x, y, r, s) { // the hooded flower
        return at(x, y, r, s, [shape('M-3 6C-13 6 -16 16 -11 24C-5 22 -2 16 0 10Z', V2), shape('M4 6C12 8 15 17 10 24C4 22 1 16 0 10Z', V2), shape('M-12 8C-16 -8 -9 -21 2 -21C11 -21 14 -12 12 -4Q19 -1 20 5Q8 11 -12 8Z', V), line('M-7 3C-9 -7 -4 -15 3 -15', .8), dots([[0, 13], [-2, 17], [3, 17]], '#e9c63f', 1.4)]);
      }
      function lf(x, y, r, s, c) { return at(x, y, r, s, [-72, 72, -36, 36, 0].map(function (a) { return shape('M0 0L-3 -12L-9 -20L-4 -20L-4 -28L0 -23L4 -28L4 -20L9 -20L3 -12Z', c, 'rotate(' + a + ')', 1.1); })); }
      return flat(lf(56, 114, -56, 1, LEAF), lf(64, 114, 56, 1, LEAF2), lf(60, 96, -8, .62, LEAF2), [line('M60 117C60 88 60 50 61 12', 2.6), line('M60 80Q48 78 38 70M60 72Q74 70 84 60M60 52Q50 50 42 42M60 42Q72 40 80 32M61 24Q58 18 60 14', 1.3)], h(34, 64, -6, 1), at(86, 56, 0, 1, [].concat(h(0, 0, 4, 1))), h(39, 36, -4, .94), h(82, 28, 6, .92), h(60, 24, 0, .84));
    },
    '风毛菊': function () {
      var K = '#b16fb8';
      function hd(x, y, r, s) {
        var f = [], i; for (i = 0; i < 9; i++) { var u = i / 8 * 2 - 1; f.push(shape('M-1.600 0L' + (u * 3 - 2.500) + ' -15L' + u * 3 + ' -11L' + (u * 3 + 2.500) + ' -15L1.600 0Z', i % 2 ? K : '#c993cf', 'translate(' + u * 9 + ' -4) rotate(' + u * 34 + ')', 1)); }
        return at(x, y, r, s, f.concat([shape('M-12 -5C-14 6 -9 16 0 18C9 16 14 6 12 -5Q0 -10 -12 -5Z', '#7d8f6c'), line('M-12 -2L-7 4L-3 -4L0 4L3 -4L7 4L12 -2M-10 7L-5 12L0 5L5 12L10 7', 1)]));
      }
      function lf(r, L, c) { return leaf(lance(L, 6.500), L, c, 60, 115, r); }
      return flat(lf(-74, 42, LEAF), lf(74, 42, LEAF), lf(-48, 42, LEAF2), lf(48, 42, LEAF2), [line('M58 115C56 92 48 78 38 62M60 115C61 86 62 64 64 40M62 115C68 100 80 92 90 80', 2.1)], [shape(lance(18, 3.500), LEAF, 'translate(50 86) rotate(-70)', 1.1), shape(lance(18, 3.500), LEAF2, 'translate(62 80) rotate(64)', 1.1)], hd(35, 50, -14, 1), hd(94, 68, 16, .94), hd(64, 28, 0, 1.2));
    },
    '绵头雪莲': function () {
      var W = '#f1ede4', out = [], i, j;
      [[104, 9, 74], [92, 9, 58], [78, 7, 40]].forEach(function (r, j) { // narrow leaves under the woolly head
        for (i = 0; i < r[1]; i++) { var u = i / (r[1] - 1) * 2 - 1; out.push(shape(lance(34, 4), i % 2 ? LEAF : LEAF2, 'translate(60 ' + r[0] + ') rotate(' + u * r[2] * 1.15 + ')', 1.1)); }
      });
      out.push(shape('M34 78Q26 70 33 62Q26 52 35 46Q32 35 43 32Q45 20 56 23Q63 14 71 22Q82 21 82 33Q92 37 87 47Q95 54 87 62Q93 71 84 78Q78 88 68 83Q60 91 51 84Q40 87 34 78Z', W));
      [[46, 40], [60, 33], [74, 41], [42, 55], [56, 50], [70, 52], [81, 58], [50, 67], [64, 66], [76, 70]].forEach(function (p) { out = out.concat(at(p[0], p[1], (p[0] - 60) * .8, 1, [line('M-5 3Q-7 -4 -2 -6M5 3Q7 -4 2 -6', .8)].concat(dots([[-2.500, 0], [2.500, 0], [0, -3], [0, 3]], '#7d5a96', 1.9)))); });
      return flat(stones(), out, front());
    },
    '花楸': function () { return ash(false); },
    '西康花楸': function () { return ash(true); },
    '委陵菜': function () { return cinquefoil(false); },
    '蛇莓': function () { return cinquefoil(true); },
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

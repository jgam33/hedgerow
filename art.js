/* Hedgerow — storybook card illustrations as inline SVG symbols.
 *
 * Every card is a family frame (wash, ground, double border) plus layered parts.
 * Parts that can move (a flower head, a hedgehog's eye, a lantern flame) are
 * separate <use> layers wrapped in a <g class="a-…">, so idle animations move a
 * single small group with transform/opacity only. Symbols are injected once per
 * page and referenced with <use>, which keeps the DOM small on Fire TV.
 * Shapes differ per card and every card also shows its name, so nothing relies
 * on colour alone. */
var HedgerowArt = (function () {
  var INK = '#5b4636', STEM = '#5f8a4a', LEAF = '#8fb47c', LEAF2 = '#9cc089';
  function S(w) { return 'stroke="' + INK + '" stroke-width="' + (w || 2.2) + '" stroke-linejoin="round" stroke-linecap="round"'; }
  function line(d, color, w, extra) { return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round"' + (extra || '') + '/>'; }
  function hi(d, w, op) { return line(d, '#fff', w || 2.4, ' stroke-opacity="' + (op || 0.6) + '"'); }
  function rot(shape, n, cx, cy, off) {
    var out = '';
    for (var i = 0; i < n; i++) out += '<g transform="rotate(' + ((360 / n) * i + (off || 0)) + ' ' + cx + ' ' + cy + ')">' + shape + '</g>';
    return out;
  }
  function leafShape(d, fill, vein) { return '<path d="' + d + '" fill="' + (fill || LEAF) + '" ' + S(1.8) + '/>' + (vein ? line(vein, '#6f9a5c', 1.2) : ''); }

  // ---------- family frames ----------
  function sprig(x, y, r, c) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')">' + line('M0 0 Q4 -4 9 -5', '#9db58c', 1.3) +
      '<ellipse cx="4" cy="-5" rx="2.6" ry="1.3" fill="#b5c9a3" transform="rotate(-30 4 -5)"/><ellipse cx="8" cy="-2" rx="2.4" ry="1.2" fill="#b5c9a3" transform="rotate(20 8 -2)"/>' +
      (c ? '<circle cx="10" cy="-6" r="2" fill="' + c + '"/>' : '') + '</g>';
  }
  function star(x, y, s) { return '<path d="M' + x + ' ' + (y - s) + ' L' + (x + s * 0.3) + ' ' + (y - s * 0.3) + ' L' + (x + s) + ' ' + y + ' L' + (x + s * 0.3) + ' ' + (y + s * 0.3) + ' L' + x + ' ' + (y + s) + ' L' + (x - s * 0.3) + ' ' + (y + s * 0.3) + ' L' + (x - s) + ' ' + y + ' L' + (x - s * 0.3) + ' ' + (y - s * 0.3) + 'Z" fill="#fff6cf" opacity=".9"/>'; }
  function hex(x, y, s, c) {
    var p = [];
    for (var i = 0; i < 6; i++) { var a = Math.PI / 3 * i; p.push((x + Math.cos(a) * s).toFixed(1) + ' ' + (y + Math.sin(a) * s).toFixed(1)); }
    return '<path d="M' + p.join(' L') + 'Z" fill="none" stroke="' + c + '" stroke-width="1.2" opacity=".55"/>';
  }
  function tuft(x, y, c) { return '<path d="M' + (x - 4) + ' ' + y + ' Q' + (x - 3) + ' ' + (y - 5) + ' ' + (x - 5) + ' ' + (y - 8) + ' Q' + (x - 1) + ' ' + (y - 5) + ' ' + x + ' ' + (y - 9) + ' Q' + (x + 1) + ' ' + (y - 5) + ' ' + (x + 5) + ' ' + (y - 7) + ' Q' + (x + 3) + ' ' + (y - 4) + ' ' + (x + 4) + ' ' + y + 'Z" fill="' + c + '"/>'; }
  var GROUND = 'M2 79 Q26 72 50 76 Q74 80 97 73 V83 A13 13 0 0 1 84 96 H15 A13 13 0 0 1 2 83Z';
  function frame(wash, ground, edge, deco) {
    // Baked drop shadow, a thick painted border in the family colour, an ink outline.
    return '<rect x="3.5" y="5.5" width="95" height="94" rx="13" fill="#2e2015" opacity=".35"/>' +
      '<rect x="2" y="2" width="95" height="94" rx="13" fill="' + wash + '"/>' +
      '<path d="' + GROUND + '" fill="' + ground + '"/>' + (deco || '') +
      line('M10 21 Q10 10 21 10 H58', '#fff', 2.4, ' stroke-opacity=".8"') +
      '<rect x="4.2" y="4.2" width="90.6" height="89.6" rx="11" fill="none" stroke="' + edge + '" stroke-width="4.6"/>' +
      '<rect x="8.4" y="8.4" width="82.2" height="81.2" rx="8" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.3" stroke-dasharray="0.1 4.2" stroke-linecap="round"/>' +
      '<rect x="2" y="2" width="95" height="94" rx="13" fill="none" stroke="#4a3a2c" stroke-width="1.8"/>';
  }
  var FRAMES = {
    flower: frame('#fbe0e3', '#cfe3b4', '#de8f9b', sprig(11, 16, 0, '#f2c4c6') + sprig(89, 16, 180, '#f6dd84') + tuft(14, 92, '#c9dbb4') + tuft(86, 91, '#c9dbb4')),
    beehive: frame('#fdeab8', '#e8d39c', '#e2a536', hex(14, 15, 4.2, '#d9b25a') + hex(21, 19, 4.2, '#d9b25a') + hex(86, 15, 4.2, '#d9b25a') + hex(79, 19, 4.2, '#d9b25a')),
    veggie: frame('#f7e6c6', '#c99f6e', '#c9874c', line('M10 88 q8 -3 16 0 M38 92 q8 -3 16 0 M66 88 q9 -3 18 0', '#b99670', 1.6) + sprig(12, 17, 10) + sprig(88, 17, 170)),
    birdbath: frame('#d9ecf8', '#cce2bb', '#5fa2d1', '<path d="M12 22 q0 -5 5 -5 q2 -4 7 -3 q4 -2 6 2 q4 0 4 4 q0 3 -3 3 h-16 q-3 0 -3 -1z" fill="#fff" opacity=".9"/>' + tuft(15, 92, '#c6d9b3') + tuft(84, 91, '#c6d9b3')),
    hedgehog: frame('#f1edcd', '#c3daa2', '#a57c52', tuft(12, 90, '#b9cfa0') + tuft(24, 93, '#c6d9ae') + tuft(88, 90, '#b9cfa0') + '<path d="M80 17 q5 -5 10 -2 q-3 5 -10 2z" fill="#e0ac4f" opacity=".8"/>'),
    mushroom: frame('#efe4d0', '#c0d59f', '#b0533f', '<circle cx="14" cy="88" r="1.6" fill="#a9bf8f"/><circle cx="19" cy="92" r="1.2" fill="#a9bf8f"/><circle cx="84" cy="90" r="1.5" fill="#a9bf8f"/>' + sprig(12, 18, 20) + sprig(88, 18, 160)),
    seasonal: frame('#fde3c0', '#e4c98f', '#e3902a', line('M8 30 Q14 22 12 12 M92 30 Q86 22 88 12', '#a9bf8f', 1.4) + '<circle cx="12" cy="12" r="2" fill="#e8a0a4"/><circle cx="88" cy="12" r="2" fill="#f2c14e"/>'),
    lantern: frame('#dad5f0', '#bccdab', '#7f74c0', '<path d="M18 13 a7 7 0 1 0 8 10 a5.6 5.6 0 1 1 -8 -10z" fill="#fff4c8"/>' + star(84, 14, 2.6) + star(76, 24, 1.8) + star(90, 30, 1.6) + star(30, 30, 1.4))
  };

  // ---------- cards: parts + how they nest ----------
  // tree nodes: 'part' (static layer) or { c: animation class, o: transform origin, k: [children] }
  var CARDS = {};

  CARDS.rose = { fam: 'flower', parts: {
    stem: line('M50 58 C47 68 53 76 50 88', STEM, 4) +
      leafShape('M49 76 C40 77 33 72 31 64 C40 63 46 68 49 76Z', LEAF, 'M48 75 Q40 71 34 66') +
      leafShape('M51 68 C59 69 66 64 68 56 C60 55 53 60 51 68Z', LEAF2, 'M52 67 Q60 62 65 58') +
      '<path d="M52 82 l4.4 -1.6 l-3.6 -2z M48.6 73 l-4 -1.8 l3.4 -2.2z" fill="' + STEM + '"/>',
    // A cupped bloom: back petals, a spiral bud on top, two wrapping side petals, a front lip, sepals.
    head: '<path d="M27 33 C25 20 37 13 50 16 C63 13 75 20 73 33 C73 47 63 56 50 56 C37 56 27 47 27 33Z" fill="#d9707f" ' + S() + '/>' +
      '<path d="M37 31 C36 21 44 16 50 17 C56 16 64 21 63 31 C61 38 56 41 50 41 C44 41 39 38 37 31Z" fill="#f0a3ad" ' + S(1.8) + '/>' +
      line('M50 31 C46.5 31 45 28 46.6 25.6 C48.4 23.2 53 23.6 53.6 27 C54 30 51.6 32.6 48 32.6', '#b24a5c', 1.8) +
      line('M41 26 C43 21 47 19.5 50 19.5 M59 26 C57.5 22.6 55 20.6 52.6 20', '#b24a5c', 1.5) +
      '<path d="M27.5 34 C28 48 38 56 51 56 C46 49 45 41 47.5 34 C40 30.5 32 31 27.5 34Z" fill="#e98c99" ' + S(1.8) + '/>' +
      '<path d="M72.5 34 C72 48 62 56 49 56 C54 49 55 41 52.5 34 C60 30.5 68 31 72.5 34Z" fill="#e48493" ' + S(1.8) + '/>' +
      '<ellipse cx="34" cy="26" rx="4.6" ry="2.2" fill="#fff" opacity=".55" transform="rotate(-40 34 26)"/>' +
      '<path d="M41 54 l-7 5 l10 -1 l6 5 l6 -5 l10 1 l-7 -5Z" fill="#7fa86b" ' + S(1.6) + '/>'
  }, tree: [{ c: 'a-sway', o: '50px 88px', k: ['stem', { c: 'a-bloom', o: '50px 38px', k: ['head'] }] }] };

  var cupPetal = '<path d="M50 37 C41 31 40 17 50 12 C60 17 59 31 50 37Z" fill="#f5cf52" ' + S(1.9) + '/>' +
    '<path d="M50 36 C46 31 46 24 50 20 C54 24 54 31 50 36Z" fill="#e3a72f" opacity=".4"/>' + hi('M46.5 18 Q45.5 23 47 28', 1.5, 0.75);
  CARDS.buttercup = { fam: 'flower', parts: {
    stem: line('M50 94 C53 80 47 66 50 50', STEM, 4) +
      leafShape('M50 80 C58 80 66 74 68 66 C59 65 52 70 50 80Z', LEAF2, 'M51 79 Q59 74 65 68') +
      leafShape('M49 88 C42 88 36 84 34 78 C41 77 46 81 49 88Z', LEAF, 'M48 87 Q41 83 36 79'),
    head: rot(cupPetal, 5, 50, 38) +
      '<circle cx="50" cy="38" r="7.6" fill="#e8903e" ' + S(1.9) + '/>' +
      rot('<circle cx="50" cy="33.2" r="1.3" fill="#fbe08a"/>', 8, 50, 38) +
      '<circle cx="48" cy="36" r="2" fill="#fff" opacity=".55"/>'
  }, tree: [{ c: 'a-sway', o: '50px 94px', k: ['stem', { c: 'a-bloom', o: '50px 38px', k: ['head'] }] }] };

  function bell(x, y, s) {
    var d = 'M' + (x - 8 * s) + ' ' + (y + 20 * s) + ' C' + (x - 8 * s) + ' ' + (y + 10 * s) + ' ' + (x - 6 * s) + ' ' + (y + 5 * s) + ' ' + x + ' ' + (y + 5 * s) +
      ' C' + (x + 6 * s) + ' ' + (y + 5 * s) + ' ' + (x + 8 * s) + ' ' + (y + 10 * s) + ' ' + (x + 8 * s) + ' ' + (y + 20 * s);
    for (var i = 0; i < 6; i++) d += ' l' + (-16 * s / 6).toFixed(2) + ' ' + (i % 2 ? 2.4 * s : -2.4 * s).toFixed(2);
    return line('M' + x + ' ' + y + ' q2 2.6 0 ' + (5 * s).toFixed(1), STEM, 2) +
      '<path d="' + d + 'Z" fill="#8aa6dd" ' + S(1.8) + '/>' +
      '<path d="M' + (x + 2 * s) + ' ' + (y + 7 * s) + ' C' + (x + 7 * s) + ' ' + (y + 9 * s) + ' ' + (x + 7.4 * s) + ' ' + (y + 15 * s) + ' ' + (x + 7.6 * s) + ' ' + (y + 19 * s) + ' L' + (x + 3 * s) + ' ' + (y + 19 * s) + 'Z" fill="#5f78b5" opacity=".3"/>' +
      hi('M' + (x - 4.4 * s) + ' ' + (y + 10 * s) + ' Q' + (x - 5.4 * s) + ' ' + (y + 13 * s) + ' ' + (x - 4.8 * s) + ' ' + (y + 16 * s), 1.6, 0.7);
  }
  CARDS.bluebell = { fam: 'flower', parts: {
    leaves: leafShape('M30 94 C20 78 18 60 22 46 C28 62 32 78 30 94Z', LEAF, 'M29 90 Q23 72 23 52') +
      leafShape('M32 94 C42 82 48 70 48 56 C40 66 34 80 32 94Z', LEAF2, 'M33 90 Q41 76 46 62'),
    stem: line('M30 94 C26 62 40 30 72 18', STEM, 3.6),
    bells: bell(68, 20, 1) + bell(53, 27, 1.05) + bell(40, 38, 1.1)
  }, tree: ['leaves', { c: 'a-sway', o: '30px 94px', k: ['stem', { c: 'a-ring', o: '54px 26px', k: ['bells'] }] }] };

  function stalk(x1, y1, x2, y2) {
    var out = line('M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2, STEM, 3);
    for (var k = 0; k < 6; k++) {
      var t = k / 6, x = x2 + (x1 - x2) * t * 0.55, y = y2 + (y1 - y2) * t * 0.55, s = 1 - t * 0.25;
      out += '<ellipse cx="' + (x - 3.4 * s).toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="' + (3.6 * s).toFixed(1) + '" ry="' + (5 * s).toFixed(1) + '" fill="#a28bd0" stroke="' + INK + '" stroke-width="1.5"/>';
      out += '<ellipse cx="' + (x + 3.4 * s).toFixed(1) + '" cy="' + (y + 2.6).toFixed(1) + '" rx="' + (3.6 * s).toFixed(1) + '" ry="' + (5 * s).toFixed(1) + '" fill="#bba6e2" stroke="' + INK + '" stroke-width="1.5"/>';
      out += '<ellipse cx="' + (x - 4.4 * s).toFixed(1) + '" cy="' + (y - 1.6).toFixed(1) + '" rx="1" ry="1.8" fill="#fff" opacity=".6"/>';
    }
    return out;
  }
  CARDS.lavender = { fam: 'flower', parts: {
    base: leafShape('M50 94 C40 88 32 80 30 72 C40 76 46 84 50 94Z', '#a7bc9c') + leafShape('M50 94 C60 88 68 80 70 72 C60 76 54 84 50 94Z', '#b3c6a8'),
    plant: stalk(46, 92, 30, 24) + stalk(50, 92, 50, 13) + stalk(54, 92, 70, 24) + line('M42 86 q8 -5 16 0', '#7d9a6a', 2.4)
  }, tree: ['base', { c: 'a-sway', o: '50px 92px', k: ['plant'] }] };

  var BEE = '<path d="M71 18 C67 12 70 8 74 11 C76 13 75 17 73 19Z" fill="#fff" fill-opacity=".9" ' + S(1.4) + '/>' +
    '<ellipse cx="76" cy="24" rx="7" ry="5.4" fill="#f2c94c" ' + S(1.6) + '/>' +
    '<path d="M74 19 v10 M78 19 v10" stroke="' + INK + '" stroke-width="2"/><circle cx="83" cy="23" r="3" fill="' + INK + '"/>' +
    '<circle cx="83.8" cy="22.2" r=".9" fill="#fff"/><path d="M69 24 l-3 .8" ' + S(1.4) + '/>';
  CARDS.beehive = { fam: 'beehive', parts: {
    hive: '<defs><clipPath id="clip-skep"><path d="M20 84 C19 60 28 31 50 25 C72 31 81 60 80 84Z"/></clipPath></defs>' +
      '<path d="M16 84 H84 L80 91 H20Z" fill="#b98a5e" ' + S() + '/>' + line('M24 91 v4 M76 91 v4', INK, 2.4) +
      '<path d="M20 84 C19 60 28 31 50 25 C72 31 81 60 80 84Z" fill="#eac065"/>' +
      '<g clip-path="url(#clip-skep)"><ellipse cx="72" cy="62" rx="16" ry="30" fill="#c38d33" opacity=".35"/>' +
      line('M14 36 Q50 41 86 36 M14 46 Q50 51 86 46 M14 56 Q50 61 86 56 M14 66 Q50 71 86 66 M14 76 Q50 81 86 76', '#c4963c', 2.2) + '</g>' +
      '<path d="M20 84 C19 60 28 31 50 25 C72 31 81 60 80 84Z" fill="none" ' + S() + '/>' +
      '<circle cx="50" cy="24" r="3.4" fill="#d7a94e" ' + S(1.8) + '/>' +
      hi('M29 72 C29 54 35 40 45 33', 3, 0.5) +
      '<path d="M42 84 V76 a8 8 0 0 1 16 0 V84Z" fill="#4d3b2f"/>' +
      '<path d="M66 70 q2.4 6 0 9.4 a2.2 2.2 0 0 1 -3.4 -1 q0 -4 3.4 -8.4Z" fill="#f2a93b" ' + S(1.3) + '/>',
    bee: BEE
  }, tree: ['hive', { c: 'a-bee', o: '76px 24px', k: ['bee'] }] };

  CARDS.veggie = { fam: 'veggie', parts: {
    leaves: leafShape('M50 44 C43 32 33 28 28 17 C39 18 48 27 50 44Z', '#7fae5f', 'M49 40 Q40 28 31 20') +
      leafShape('M50 44 C46 30 47 17 54 8 C58 19 55 31 50 44Z', '#8fbf6b', 'M50 40 Q51 24 54 12') +
      leafShape('M50 44 C56 32 65 27 73 21 C71 31 61 39 50 44Z', '#7fae5f', 'M51 41 Q61 32 70 24'),
    root: '<path d="M37 45 C37 40 63 40 63 45 C63 61 57 80 52 92 C50 95 48 94 47 91 C43 79 37 61 37 45Z" fill="#ec8d4a" ' + S() + '/>' +
      '<path d="M56 44 C61 47 60 59 55 76 C53 84 51 90 50 92 C54 78 58 62 56 44Z" fill="#c4622b" opacity=".4"/>' +
      line('M41 55 h6 M44 67 h6 M47 79 h4 M54 59 h5 M53 71 h4', '#b9612b', 1.8) +
      hi('M42 49 C42 59 44 67 46 73', 2.4, 0.55),
    soil: '<path d="M14 93 C18 81 34 79 50 81 C66 79 82 81 86 93Z" fill="#a47b55" ' + S() + '/>' +
      '<circle cx="30" cy="88" r="1.6" fill="#7d5a3c"/><circle cx="62" cy="87" r="1.4" fill="#7d5a3c"/><circle cx="72" cy="90" r="1.2" fill="#7d5a3c"/>' +
      hi('M22 86 Q30 82 40 82', 1.8, 0.35) +
      leafShape('M76 82 C72 76 72 70 75 66 C78 71 79 76 76 82Z', '#8fbf6b') + leafShape('M77 82 C80 77 84 74 88 74 C86 79 82 82 77 82Z', '#7fae5f')
  }, tree: [{ c: 'a-leaves', o: '50px 44px', k: ['leaves'] }, 'root', 'soil'] };

  CARDS.birdbath = { fam: 'birdbath', parts: {
    bath: '<path d="M31 93 C31 87 40 86 50 86 C60 86 69 87 69 93Z" fill="#cfc5b4" ' + S() + '/>' +
      '<path d="M42 88 C44 76 45 66 44 58 H56 C55 66 56 76 58 88Z" fill="#dcd3c4" ' + S() + '/>' +
      '<path d="M52 59 H56 C55 66 56 76 58 88 H54 C54 76 53 66 52 59Z" fill="#a39683" opacity=".4"/>' +
      '<path d="M45 72 q3 -3 6 0 q-3 2 -6 0z" fill="#9cb78a"/>' +
      '<path d="M14 46 H86 C84 56 70 62 50 62 C30 62 16 56 14 46Z" fill="#e6dfd1" ' + S() + '/>' +
      '<path d="M22 54 C32 60 68 60 78 54 C70 61 30 61 22 54Z" fill="#a39683" opacity=".35"/>' +
      '<ellipse cx="50" cy="46" rx="36" ry="5.2" fill="#efe9de" ' + S() + '/>' +
      '<ellipse cx="50" cy="46.6" rx="31" ry="3.4" fill="#9cc6df"/>' + line('M33 45.6 h8 M58 47.2 h5', '#fff', 1.4),
    ripple: '<ellipse cx="56" cy="46.6" rx="9" ry="1.6" fill="none" stroke="#fff" stroke-width="1.4"/>',
    bird: '<path d="M64 38 l-8 -3 l2 6z" fill="#8f6a4f" ' + S(1.4) + '/>' +
      '<ellipse cx="72" cy="37" rx="9" ry="7.2" fill="#b08463" ' + S(1.8) + '/>' +
      '<path d="M76 32 C83 34 83 41 76 44 C72 42 72 35 76 32Z" fill="#e8895a"/>' +
      '<circle cx="79" cy="29" r="5.6" fill="#b08463" ' + S(1.8) + '/>' +
      '<path d="M84 28 l5.4 1.3 l-5.4 1.7z" fill="#e0a04a" ' + S(1.1) + '/>' +
      '<circle cx="80.6" cy="27.8" r="1.3" fill="' + INK + '"/><circle cx="81" cy="27.3" r=".45" fill="#fff"/>' +
      '<path d="M64 35 C68 31 75 33 75 38 C70 41 66 40 64 35Z" fill="#8f6a4f" ' + S(1.4) + '/>' +
      line('M70 44 v2.6 M74 44 v2.6', INK, 1.4) + '<ellipse cx="69" cy="33" rx="2.6" ry="1.2" fill="#fff" opacity=".4"/>'
  }, tree: ['bath', { c: 'a-ripple', o: '56px 46.6px', k: ['ripple'] }, { c: 'a-bird', o: '72px 46px', k: ['bird'] }] };

  CARDS.hedgehog = { fam: 'hedgehog', parts: {
    body: '<g transform="translate(-3 0)">' +
      '<path d="M12 75 L14 62 L19 66 L20 54 L26 60 L29 46 L35 54 L39 40 L45 50 L50 36 L55 48 L61 38 L63 51 L70 44 L70 58 L76 56 L74 75Z" fill="#7d5a40" ' + S() + '/>' +
      '<path d="M19 75 L21 65 L26 68 L28 58 L33 63 L36 51 L41 58 L46 47 L50 56 L56 46 L58 57 L64 51 L66 75Z" fill="#a07a58"/>' +
      line('M30 52 l2 -3 M44 46 l2 -4 M56 44 l1.6 -3.4 M24 61 l2 -3', '#e8d3b6', 1.4, ' opacity=".7"') +
      '<ellipse cx="30" cy="77" rx="5" ry="2.6" fill="#6b4c37"/><ellipse cx="60" cy="77" rx="5" ry="2.6" fill="#6b4c37"/>' +
      '<path d="M64 75 C62 58 70 50 80 52 C88 54 93 61 94 66 C94 72 88 76 80 76Z" fill="#efd8b8" ' + S() + '/>' +
      '<path d="M66 72 C70 76 80 77 88 74 C84 72 72 72 66 72Z" fill="#c9a77f" opacity=".4"/>' +
      '<path d="M70 53 q1 -5 6 -4 q-1 4 -6 4z" fill="#d9b994" ' + S(1.4) + '/>' +
      '<ellipse cx="83" cy="69" rx="3.6" ry="2.1" fill="#eea4a0" opacity=".65"/>' + '</g>',
    eye: '<g transform="translate(-3 0)"><ellipse cx="80" cy="61" rx="2.2" ry="2.7" fill="' + INK + '"/><circle cx="80.8" cy="60.1" r=".85" fill="#fff"/></g>',
    nose: '<g transform="translate(-3 0)"><circle cx="93.6" cy="66" r="3.2" fill="#4a3a30"/><circle cx="92.6" cy="64.9" r="1" fill="#fff" opacity=".6"/></g>',
    leafy: '<path d="M16 88 q6 -6 13 -3 q-5 6 -13 3z" fill="#e0ac4f" ' + S(1.2) + '/>' + line('M16 88 l11 -2.6', '#b07a32', 1)
  }, tree: [{ c: 'a-breathe', o: '50px 77px', k: ['body'] }, { c: 'a-eye', o: '77px 61px', k: ['eye'] }, { c: 'a-nose', o: '90px 66px', k: ['nose'] }, 'leafy'] };

  CARDS.mushroom = { fam: 'mushroom', parts: {
    big: '<path d="M30 87 C31 76 31 68 30 60 H46 C45 68 45 76 46 87Z" fill="#f5ecda" ' + S() + '/>' +
      '<path d="M41 60 H46 C45 68 45 76 46 87 H42 C42 76 42 68 41 60Z" fill="#c9b897" opacity=".45"/>' +
      '<path d="M16 60 Q38 69 60 60 Q38 65 16 60Z" fill="#e6d6bb" ' + S(1.6) + '/>' +
      '<path d="M14 60 C12 40 26 28 38 28 C50 28 64 40 62 60 Q38 66 14 60Z" fill="#cf5f5c" ' + S() + '/>' +
      '<path d="M48 31 C58 36 63 48 62 60 Q55 62 50 62 C56 52 54 40 48 31Z" fill="#9e3d3a" opacity=".3"/>' +
      '<ellipse cx="27" cy="48" rx="4.4" ry="3.6" fill="#fbf6ea"/><ellipse cx="40" cy="38" rx="5" ry="3.6" fill="#fbf6ea"/>' +
      '<ellipse cx="52" cy="50" rx="3.6" ry="3" fill="#fbf6ea"/><ellipse cx="34" cy="56" rx="2.6" ry="2" fill="#fbf6ea"/>' +
      hi('M20 48 C22 39 28 33 35 31', 2.4, 0.55),
    small: '<path d="M66 89 C67 83 67 79 66 75 H76 C75 79 75 83 76 89Z" fill="#f5ecda" ' + S() + '/>' +
      '<path d="M58 75 C57 63 64 57 71 57 C78 57 85 63 84 75 Q71 79 58 75Z" fill="#dd8179" ' + S() + '/>' +
      '<ellipse cx="66" cy="66" rx="2.4" ry="2" fill="#fbf6ea"/><ellipse cx="76" cy="68" rx="2.1" ry="1.7" fill="#fbf6ea"/>' +
      hi('M62 70 C63 64 66 61 70 60', 1.8, 0.55),
    moss: tuft(24, 90, '#9fbc86') + tuft(52, 91, '#8fae7a') + tuft(84, 91, '#9fbc86') +
      '<circle cx="18" cy="84" r="1.4" fill="#f3c7cb"/><circle cx="56" cy="85" r="1.2" fill="#fbf6ea"/>'
  }, tree: [{ c: 'a-bob', o: '38px 87px', k: ['big'] }, { c: 'a-bob2', o: '71px 89px', k: ['small'] }, 'moss'] };

  var SEEDS = [[40, 54], [50, 51], [60, 54], [35, 64], [45, 62], [55, 63], [65, 64], [41, 74], [51, 73], [60, 74], [48, 83]];
  CARDS.strawberry = { fam: 'seasonal', parts: {
    // A low plant: three-part leaves on the ground, a flower on its own stem, and an
    // arching runner the berry hangs from.
    plant: line('M74 76 C70 52 62 26 48 27 C42 27.5 41 32 42 36', STEM, 3) +
      line('M77 72 C80 62 83 54 85 46', STEM, 2.2) +
      rot('<ellipse cx="85" cy="36.4" rx="3" ry="3.8" fill="#fffdf7" ' + S(1.3) + '/>', 5, 85, 41) + '<circle cx="85" cy="41" r="2.4" fill="#f2cd63"/>' +
      leafShape('M74 78 C66 72 66 58 74 52 C82 58 82 72 74 78Z', LEAF, 'M74 76 V56') +
      leafShape('M74 78 C64 80 56 74 56 66 C64 64 72 70 74 78Z', LEAF2, 'M73 77 Q64 72 59 68') +
      leafShape('M74 78 C84 80 92 74 92 66 C84 64 76 70 74 78Z', LEAF2, 'M75 77 Q84 72 89 68') +
      line('M74 78 V87', STEM, 3),
    berry: '<g transform="translate(-8 -4)"><path d="M50 91 C30 81 22 61 30 49 C36 41 64 41 70 49 C78 61 70 81 50 91Z" fill="#dd5a63" ' + S() + '/>' +
      '<path d="M62 47 C72 53 74 67 64 79 C58 85 54 88 50 90 C62 79 68 63 62 47Z" fill="#a33040" opacity=".35"/>' +
      SEEDS.map(function (p) { return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="1.4" ry="2.2" fill="#fae6a8"/>'; }).join('') +
      hi('M36 53 C34 59 35 65 38 69', 3, 0.6) +
      '<path d="M50 45 l-14 -4 l9 -3 l-5 -9 l9 5 l1 -9 l4 9 l8 -5 l-3 9 l10 2 l-12 5z" fill="#7fae5f" ' + S(1.8) + '/></g>'
  }, tree: ['plant', { c: 'a-sway', o: '42px 34px', k: ['berry'] }] };

  var sunPetal = '<path d="M50 36 C46 28 46 17 50 11 C54 17 54 28 50 36Z" fill="#f5c84c" ' + S(1.6) + '/>' + hi('M49 15 Q48 20 49 25', 1.2, 0.6);
  var sunBack = '<path d="M50 36 C45 28 45 16 50 9 C55 16 55 28 50 36Z" fill="#e3a334"/>';
  var spiral = '';
  for (var si = 0; si < 16; si++) { var ang = si * 2.4, rr = 2 + si * 0.55; spiral += '<circle cx="' + (50 + Math.cos(ang) * rr).toFixed(1) + '" cy="' + (36 + Math.sin(ang) * rr).toFixed(1) + '" r="1.05" fill="#c49562"/>'; }
  CARDS.sunflower = { fam: 'seasonal', parts: {
    stem: line('M50 96 C48 80 52 66 50 50', STEM, 4.4) +
      leafShape('M50 76 C40 78 30 72 28 62 C38 60 46 66 50 76Z', LEAF, 'M49 75 Q39 70 31 64') +
      leafShape('M51 66 C60 68 70 62 72 52 C62 51 54 56 51 66Z', LEAF2, 'M52 65 Q61 60 69 54'),
    head: rot(sunBack, 12, 50, 36, 15) + rot(sunPetal, 12, 50, 36) +
      '<circle cx="50" cy="36" r="13" fill="#6f4630" ' + S(1.9) + '/><circle cx="50" cy="36" r="9.6" fill="#8a593a"/>' + spiral +
      hi('M42 30 Q45 26 50 25', 1.6, 0.4)
  }, tree: [{ c: 'a-sway', o: '50px 96px', k: ['stem', { c: 'a-bloom', o: '50px 36px', k: ['head'] }] }] };

  CARDS.pumpkin = { fam: 'seasonal', parts: {
    gourd: '<ellipse cx="50" cy="90" rx="32" ry="3.4" fill="#5b4636" opacity=".12"/>' +
      line('M58 27 C66 18 77 22 75 30 C73 36 67 32 71 28', STEM, 2.2) +
      leafShape('M56 31 C64 35 74 33 81 41 C71 45 60 41 56 31Z', LEAF, 'M58 32 Q68 37 78 41') +
      '<path d="M50 41 C28 37 15 51 17 67 C19 83 36 91 50 87Z" fill="#e2843f" ' + S() + '/>' +
      '<path d="M50 41 C72 37 85 51 83 67 C81 83 64 91 50 87Z" fill="#e2843f" ' + S() + '/>' +
      '<path d="M68 42 C80 48 84 60 82 70 C80 80 70 87 60 88 C72 80 76 60 68 42Z" fill="#b9602a" opacity=".35"/>' +
      '<path d="M50 41 C40 41 36 55 37 67 C38 81 44 89 50 89 C56 89 62 81 63 67 C64 55 60 41 50 41Z" fill="#f09d55" ' + S() + '/>' +
      hi('M44 51 C42 59 42 69 44 77', 2.6, 0.5) + hi('M24 58 C23 64 24 70 27 75', 2, 0.4) +
      '<path d="M47 43 C46 35 50 29 56 25 L60 29 C55 33 53 37 54 43Z" fill="#7a5a3a" ' + S(1.8) + '/>'
  }, tree: [{ c: 'a-rock', o: '50px 89px', k: ['gourd'] }] };

  CARDS.lantern = { fam: 'lantern', parts: {
    glow: '<circle cx="50" cy="56" r="34" fill="#f8d77e" opacity=".26"/><circle cx="50" cy="56" r="22" fill="#fbe3a0" opacity=".38"/>',
    body: line('M50 4 V12', INK, 2.2) + '<circle cx="50" cy="15.5" r="3.8" fill="none" ' + S(2) + '/>' +
      '<path d="M32 30 L50 18 L68 30Z" fill="#6c665c" ' + S() + '/>' +
      '<rect x="34" y="34" width="32" height="40" rx="5" fill="#fbe7a6" ' + S() + '/>' +
      '<rect x="38" y="37" width="24" height="34" rx="3" fill="#fff3c4"/>' +
      '<rect x="46" y="62" width="8" height="10" rx="1.5" fill="#fbf6ea" ' + S(1.3) + '/>',
    flame: '<path d="M50 45 C43.6 53 43.6 61 50 63.4 C56.4 61 56.4 53 50 45Z" fill="#f0973c"/>' +
      '<path d="M50 51 C47 55.6 47 60.6 50 62 C53 60.6 53 55.6 50 51Z" fill="#ffe08a"/>',
    front: line('M44 34 V74 M56 34 V74', '#6c665c', 2.2) +
      '<rect x="30" y="29" width="40" height="5.2" rx="2" fill="#7d776c" ' + S(1.8) + '/>' +
      '<path d="M30 74 H70 L66 82 H34Z" fill="#6c665c" ' + S() + '/>' +
      line('M39.5 40 V54', '#fff', 2, ' stroke-opacity=".85"') + line('M60.5 42 V48', '#fff', 1.6, ' stroke-opacity=".6"')
  }, tree: [{ c: 'a-glow', o: '50px 56px', k: ['glow'] }, 'body', { c: 'a-flame', o: '50px 63px', k: ['flame'] }, 'front'] };

  var FAMILY = {};
  Object.keys(CARDS).forEach(function (k) { FAMILY[k] = CARDS[k].fam; });

  // ---------- other art (single symbols) ----------
  var leafMotif = '<path d="M0 6 Q0 0 6 0 Q6 6 0 6Z" fill="#a7c4a3"/>';
  var backPattern = '';
  for (var by = 0; by < 5; by++) for (var bx = 0; bx < 5; bx++) {
    if ((bx + by) % 2) continue;
    backPattern += '<g transform="translate(' + (14 + bx * 17) + ' ' + (14 + by * 17) + ') rotate(' + (bx * 40 + by * 25) + ')">' + leafMotif + '</g>';
  }
  var MISC = {
    back: '<rect x="2" y="2" width="96" height="96" rx="13" fill="#8fae8b"/>' + backPattern +
      '<rect x="8" y="8" width="84" height="84" rx="9" fill="none" stroke="#fbf6ea" stroke-width="2.4" stroke-dasharray="0.1 6" stroke-linecap="round"/>' +
      '<circle cx="50" cy="50" r="19" fill="#fbf6ea" stroke="#6f8f6b" stroke-width="2"/>' +
      line('M50 62 V40', '#6f8a4e', 3.4) +
      '<path d="M50 48 C44 48 40 44 39 38 C45 38 49 42 50 48Z M50 54 C56 54 60 50 61 44 C55 44 51 48 50 54Z" fill="#8fb47c" stroke="#5f7f5c" stroke-width="1.6"/>' +
      '<rect x="2" y="2" width="96" height="96" rx="13" fill="none" stroke="#6f8f6b" stroke-width="2.4"/>',
    ribbon:
      '<path d="M38 52 l-10 40 l12 -8 l8 12 l4 -40z M62 52 l10 40 l-12 -8 l-8 12 l-4 -40z" fill="#c9625f" ' + S() + '/>' +
      '<path d="M40 60 l-6 26 l5 -3z" fill="#fff" opacity=".3"/>' +
      rot('<ellipse cx="50" cy="24" rx="8" ry="10" fill="#e6a6aa" ' + S() + '/>', 10, 50, 40) +
      '<circle cx="50" cy="40" r="15" fill="#fbf6ea" ' + S() + '/><circle cx="50" cy="40" r="10" fill="none" stroke="#e6a6aa" stroke-width="2" stroke-dasharray="1 3"/>',
    rosette:
      '<path d="M36 56 l-12 40 l14 -9 l9 13 l5 -42z M64 56 l12 40 l-14 -9 l-9 13 l-5 -42z" fill="#e4b95f" ' + S() + '/>' +
      rot('<ellipse cx="50" cy="20" rx="9" ry="12" fill="#e4b95f" ' + S() + '/>', 14, 50, 42) +
      rot('<ellipse cx="50" cy="29" rx="7" ry="9" fill="#e6a6aa" ' + S() + '/>', 10, 50, 42) +
      '<circle cx="50" cy="42" r="11" fill="#fbf6ea" ' + S() + '/>' +
      '<path d="M44 42 l4 4 l8 -9" fill="none" ' + S() + '/>',
    bee: '<g transform="translate(-178 -22) scale(3)">' + BEE + '</g>',
    butterfly: '<g class="wl" style="transform-origin:50px 50px">' + '<path d="M50 48 C34 20 12 22 16 40 C19 52 34 52 50 50Z" fill="#8fb0df" ' + S(1.8) + '/><path d="M50 52 C36 56 28 72 36 76 C44 80 49 66 50 54Z" fill="#d6e5f5" ' + S(1.8) + '/></g>' +
      '<g class="wr" style="transform-origin:50px 50px"><path d="M50 48 C66 20 88 22 84 40 C81 52 66 52 50 50Z" fill="#8fb0df" ' + S(1.8) + '/><path d="M50 52 C64 56 72 72 64 76 C56 80 51 66 50 54Z" fill="#d6e5f5" ' + S(1.8) + '/></g>' +
      '<rect x="47.5" y="36" width="5" height="34" rx="2.5" fill="' + INK + '"/>' + line('M49 37 q-4 -9 -9 -11 M51 37 q4 -9 9 -11', INK, 1.6),
    leafmark:
      '<path d="M20 80 Q20 20 80 20 Q80 80 20 80Z" fill="#8fae8b" ' + S() + '/><path d="M24 76 L70 30" ' + S() + ' fill="none"/>'
  };

  function treeHTML(id, nodes) {
    return nodes.map(function (n) {
      if (typeof n === 'string') return '<use href="#art-' + id + '-' + n + '"></use>';
      return '<g class="' + n.c + '" style="transform-origin:' + n.o + '">' + treeHTML(id, n.k) + '</g>';
    }).join('');
  }

  function inject() {
    if (document.getElementById('hedgerow-art')) return;
    var html = '<svg id="hedgerow-art" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>';
    Object.keys(FRAMES).forEach(function (f) { html += '<symbol id="art-frame-' + f + '" viewBox="0 0 100 100">' + FRAMES[f] + '</symbol>'; });
    Object.keys(CARDS).forEach(function (k) {
      Object.keys(CARDS[k].parts).forEach(function (p) {
        html += '<symbol id="art-' + k + '-' + p + '" viewBox="0 0 100 100" overflow="visible">' + CARDS[k].parts[p] + '</symbol>';
      });
    });
    Object.keys(MISC).forEach(function (k) { html += '<symbol id="art-' + k + '" viewBox="0 0 100 100">' + MISC[k] + '</symbol>'; });
    html += '</defs></svg>';
    var div = document.createElement('div');
    div.innerHTML = html;
    document.body.insertBefore(div.firstChild, document.body.firstChild);
  }

  // A card illustration (framed, with animatable layers) or another piece of art.
  function icon(id, cls, opts) {
    var c = CARDS[id];
    if (!c) return '<svg class="art ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true"><use href="#art-' + id + '"></use></svg>';
    var framed = !(opts && opts.frame === false);
    return '<svg class="art ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true">' +
      (framed ? '<use href="#art-frame-' + c.fam + '"></use>' : '') + treeHTML(id, c.tree) + '</svg>';
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  // A full card: illustration, name and (optionally) its one-line rule.
  function cardHTML(card, opts) {
    opts = opts || {};
    var R = HedgerowRules, info = R.cardInfo(card), id = R.artId(card);
    return '<div class="card t-' + card.type + (opts.cls ? ' ' + opts.cls : '') + '" data-id="' + card.id + '" data-f="' + (FAMILY[id] || '') + '">' +
      icon(id) +
      '<div class="cname">' + esc(info.name) + '</div>' +
      (opts.rule ? '<div class="crule">' + esc(info.rule) + '</div>' : '') +
      '</div>';
  }

  return { inject: inject, icon: icon, cardHTML: cardHTML, esc: esc, family: function (id) { return FAMILY[id]; },
           ids: Object.keys(CARDS).concat(Object.keys(MISC)), cardIds: Object.keys(CARDS) };
})();

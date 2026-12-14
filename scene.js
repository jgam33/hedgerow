/* Hedgerow — the illustrated garden scene behind the boards (TV only).
 *
 * Back to front: sky (four time-of-day gradients) + sun, far hills, cottage /
 * trees / fence, hedges, [critters], foreground flowers framing the edges, then
 * light: dusk shade, a warm glow behind the boards, drifting sun dapples and a
 * vignette. Everything is static SVG / gradients; only transform and opacity
 * ever change (slow parallax drift, sun arc, time-of-day cross-fades, wind). */
var HScene = (function () {
  'use strict';
  var INK = '#4a3a2c';
  var root = null, fore = null, sun = null, skies = {}, shade = null, golden = null, windows = null, smoke = [];
  var seasonLayers = [];

  function el(cls, html, parent) {
    var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; parent.appendChild(d); return d;
  }
  function svg(body, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice">' + body + '</svg>';
  }
  function circles(list, fill, extra) {
    return list.map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + fill + '"' + (extra || '') + '/>'; }).join('');
  }
  function seeded(n) { var s = n; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

  // ---------- far hills ----------
  function farHills() {
    var r = seeded(7), trees = '';
    for (var i = 0; i < 26; i++) {
      var x = 40 + i * 74 + r() * 30, y = 318 - Math.sin(i * 0.7) * 26 + r() * 10, s = 14 + r() * 12;
      trees += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + s.toFixed(0) + '" fill="#86b48a"/>';
    }
    return svg(
      '<path d="M0 330 C200 250 420 262 640 300 C860 338 1000 250 1240 262 C1460 272 1640 226 1920 282 V1080 H0Z" fill="#a9d0ad"/>' + trees +
      '<path d="M0 372 C260 312 520 330 760 356 C1000 382 1200 316 1460 326 C1680 334 1800 306 1920 324 V1080 H0Z" fill="#8cc07f"/>' +
      '<path d="M120 380 C400 350 700 372 980 368 M1100 352 C1350 340 1600 334 1880 340" stroke="#a3cf8f" stroke-width="10" fill="none" stroke-linecap="round"/>' +
      '<path d="M300 410 C600 386 900 402 1200 394 C1500 388 1700 378 1920 384" stroke="#a3cf8f" stroke-width="8" fill="none" stroke-linecap="round" opacity=".7"/>'
    );
  }

  // ---------- cottage, trees, fence ----------
  function tree(x, base, s, canopy, light) {
    return '<path d="M' + (x - 9 * s) + ' ' + base + ' L' + (x - 6 * s) + ' ' + (base - 70 * s) + ' L' + (x + 6 * s) + ' ' + (base - 70 * s) + ' L' + (x + 9 * s) + ' ' + base + 'Z" fill="#7a5233" stroke="' + INK + '" stroke-width="3"/>' +
      circles([[x - 34 * s, base - 92 * s, 40 * s], [x + 30 * s, base - 96 * s, 42 * s], [x, base - 132 * s, 50 * s], [x - 8 * s, base - 84 * s, 36 * s]], canopy, ' stroke="' + INK + '" stroke-width="3"') +
      circles([[x - 34 * s, base - 92 * s, 37 * s], [x + 30 * s, base - 96 * s, 39 * s], [x, base - 132 * s, 47 * s], [x - 8 * s, base - 84 * s, 33 * s]], canopy) +
      circles([[x - 18 * s, base - 146 * s, 16 * s], [x - 44 * s, base - 104 * s, 12 * s], [x + 22 * s, base - 112 * s, 13 * s]], light, ' opacity=".75"');
  }
  var CANOPY = [['#6fb267', '#9fd08f'], ['#4f9a4f', '#7cbf6a'], ['#d9823e', '#f2b25c']];
  function blossoms(x, base, s) {          // spring: pink blossom dots in the canopy
    var r = seeded(Math.round(x)), out = '';
    for (var i = 0; i < 14; i++) out += '<circle cx="' + (x + (r() - 0.5) * 120 * s).toFixed(0) + '" cy="' + (base - 70 * s - r() * 110 * s).toFixed(0) + '" r="' + (5 * s).toFixed(1) + '" fill="#f6c3cf"/>';
    return out;
  }
  function trees(season) {
    var c = CANOPY[season];
    return svg(tree(1600, 372, 1.25, c[0], c[1]) + tree(1790, 380, 1.05, c[0], c[1]) + tree(470, 376, 0.8, c[0], c[1]) +
      (season === 0 ? blossoms(1600, 372, 1.25) + blossoms(1790, 380, 1.05) + blossoms(470, 376, 0.8) : '') +
      (season === 2 ? '<path d="M1560 384 q12 -6 22 0 M1720 390 q10 -5 20 0 M440 388 q10 -5 18 0" stroke="#d9823e" stroke-width="6" stroke-linecap="round"/>' : ''));
  }
  function cottage() {
    var x = 160, b = 372;
    return svg(
      '<path d="M' + (x - 20) + ' ' + (b + 4) + ' h300" stroke="#6f9e5c" stroke-width="10" stroke-linecap="round"/>' +
      '<rect x="' + x + '" y="' + (b - 112) + '" width="250" height="112" fill="#f6e7c8" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M' + x + ' ' + (b - 112) + ' v112 M' + (x + 84) + ' ' + (b - 112) + ' v112 M' + (x + 166) + ' ' + (b - 112) + ' v112 M' + x + ' ' + (b - 56) + ' h250" stroke="#9a6a44" stroke-width="7"/>' +
      '<rect x="' + (x + 190) + '" y="' + (b - 190) + '" width="30" height="60" fill="#b97a54" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M' + (x - 26) + ' ' + (b - 106) + ' Q' + (x + 125) + ' ' + (b - 230) + ' ' + (x + 276) + ' ' + (b - 106) + 'Z" fill="#d6a05a" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M' + (x + 10) + ' ' + (b - 120) + ' Q' + (x + 125) + ' ' + (b - 210) + ' ' + (x + 240) + ' ' + (b - 120) + ' M' + (x + 40) + ' ' + (b - 140) + ' Q' + (x + 125) + ' ' + (b - 196) + ' ' + (x + 210) + ' ' + (b - 140) + '" stroke="#b9823f" stroke-width="5" fill="none"/>' +
      '<path d="M' + (x + 104) + ' ' + b + ' v-58 a21 21 0 0 1 42 0 v58Z" fill="#7a5233" stroke="' + INK + '" stroke-width="4"/>' +
      '<rect x="' + (x + 24) + '" y="' + (b - 92) + '" width="42" height="34" rx="4" fill="#fbe7a6" stroke="' + INK + '" stroke-width="4"/>' +
      '<rect x="' + (x + 184) + '" y="' + (b - 92) + '" width="42" height="34" rx="4" fill="#fbe7a6" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M' + (x + 45) + ' ' + (b - 92) + ' v34 M' + (x + 205) + ' ' + (b - 92) + ' v34" stroke="' + INK + '" stroke-width="3"/>' +
      circles([[x + 18, b - 6, 12], [x + 36, b - 10, 10], [x + 214, b - 8, 12], [x + 236, b - 6, 10]], '#5f9a55') +
      circles([[x + 16, b - 12, 5], [x + 38, b - 14, 4], [x + 212, b - 14, 5], [x + 236, b - 10, 4]], '#f2a0b0'));
  }
  function fence() {
    var out = '<path d="M0 352 H1920 M0 380 H1920" stroke="#d9c4a0" stroke-width="10"/><path d="M0 352 H1920 M0 380 H1920" stroke="' + INK + '" stroke-width="2" opacity=".35"/>';
    for (var x = 12; x < 1920; x += 46) {
      if (x > 140 && x < 440) continue;   // gap for the cottage
      out += '<path d="M' + x + ' 398 V340 l9 -12 l9 12 V398Z" fill="#efe0c2" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>';
    }
    return svg(out);
  }

  // ---------- hedges + foreground ----------
  function hedges() {
    var r = seeded(3), bumps = '', flowers = '';
    for (var i = 0; i < 30; i++) {
      var x = i * 68 + r() * 20, y = 905 + r() * 30, s = 70 + r() * 30;
      bumps += '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + s.toFixed(0) + '" fill="#4e8d4c"/>';
    }
    var hl = '';
    for (var j = 0; j < 30; j++) { var hx = j * 68 + 10, hy = 870 + (j % 3) * 14; hl += '<circle cx="' + hx + '" cy="' + hy + '" r="26" fill="#68a75e" opacity=".8"/>'; }
    for (var k = 0; k < 60; k++) {
      var fx = r() * 1920, fy = 880 + r() * 120, c = ['#f6c3cf', '#fff6e0', '#f6dd84', '#c8b6e2'][k % 4];
      flowers += '<circle cx="' + fx.toFixed(0) + '" cy="' + fy.toFixed(0) + '" r="7" fill="' + c + '" stroke="#2f5f34" stroke-width="1.5"/>';
    }
    var outline = '';
    for (var o = 0; o < 30; o++) outline += '<path d="M' + (o * 68 - 60) + ' 880 q60 -70 128 0" fill="none" stroke="#2f5f34" stroke-width="5" stroke-linecap="round" opacity=".55"/>';
    return svg(bumps + outline + '<rect x="0" y="960" width="1920" height="120" fill="#4e8d4c"/>' + hl + flowers);
  }
  function foxglove(x, base, h, c) {
    var out = '<path d="M' + x + ' ' + base + ' Q' + (x + 10) + ' ' + (base - h / 2) + ' ' + x + ' ' + (base - h) + '" stroke="#3f7a43" stroke-width="7" fill="none"/>';
    for (var i = 0; i < 7; i++) {
      var y = base - h + 20 + i * (h * 0.55 / 7), s = 1 - i * 0.04, side = i % 2 ? 1 : -1;
      out += '<path d="M' + (x + side * 4) + ' ' + y.toFixed(0) + ' q' + (side * 22 * s).toFixed(0) + ' 2 ' + (side * 26 * s).toFixed(0) + ' 22 q' + (-side * 12 * s).toFixed(0) + ' 6 ' + (-side * 22 * s).toFixed(0) + ' -4Z" fill="' + c + '" stroke="' + INK + '" stroke-width="2.5"/>';
    }
    return out;
  }
  function bigLeaf(x, y, rot, s, c) {
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ') scale(' + s + ')"><path d="M0 0 C30 -40 90 -50 130 -20 C90 10 30 20 0 0Z" fill="' + c + '" stroke="#2f5f34" stroke-width="4"/>' +
      '<path d="M6 -2 C50 -22 90 -26 122 -20" stroke="#2f5f34" stroke-width="3" fill="none" opacity=".6"/></g>';
  }
  function daisy(x, y, s) {
    var p = '';
    for (var i = 0; i < 8; i++) p += '<ellipse cx="' + x + '" cy="' + (y - 14 * s) + '" rx="' + (6 * s) + '" ry="' + (12 * s) + '" fill="#fffdf4" stroke="' + INK + '" stroke-width="2" transform="rotate(' + i * 45 + ' ' + x + ' ' + y + ')"/>';
    return p + '<circle cx="' + x + '" cy="' + y + '" r="' + (8 * s) + '" fill="#f2c14e" stroke="' + INK + '" stroke-width="2"/>';
  }
  function foreground() {
    var g = '';
    for (var i = 0; i < 120; i++) {
      var x = i * 16.2, h = 40 + ((i * 37) % 50);
      g += '<path d="M' + (x - 8) + ' 1080 Q' + (x + 2) + ' ' + (1080 - h * 0.6) + ' ' + (x + ((i * 13) % 14) - 7) + ' ' + (1080 - h) + ' Q' + (x + 4) + ' ' + (1080 - h * 0.5) + ' ' + (x + 8) + ' 1080Z" fill="' + (i % 2 ? '#3f8a45' : '#4f9a4c') + '"/>';
    }
    return svg(
      bigLeaf(-20, 1000, -50, 1.4, '#4f9a4c') + bigLeaf(10, 1060, -20, 1.2, '#5fae58') + foxglove(40, 1080, 520, '#e8a0bd') + foxglove(96, 1080, 380, '#f3c1d4') +
      daisy(70, 900, 1.2) + daisy(130, 980, 1) +
      bigLeaf(1940, 1000, -130, 1.4, '#4f9a4c') + bigLeaf(1910, 1060, -160, 1.2, '#5fae58') + foxglove(1880, 1080, 500, '#c8a8e8') + foxglove(1828, 1080, 360, '#e8a0bd') +
      daisy(1850, 905, 1.2) + daisy(1790, 985, 1) + g);
  }

  // ---------- light ----------
  function build(skyEl, foreEl, opts) {
    root = skyEl; fore = foreEl;
    var full = !opts.lite;
    ['morning', 'noon', 'golden', 'dusk'].forEach(function (k) { skies[k] = el('sky sky-' + k, '', root); });
    sun = el('sun', '', root);
    // Perf: every drifting layer is a full-screen composite each frame, so only the
    // two that sell the depth most (trees and the foreground frame) drift.
    var drift = full ? ' drift' : '';
    var clouds = el('sc-clouds', '', root);
    for (var i = 0; i < 3; i++) {
      var c = el('cloud' + (full ? ' move' : ''), '<svg viewBox="0 0 120 50"><path d="M14 42 Q0 42 4 30 Q8 20 22 24 Q24 8 42 10 Q54 0 68 10 Q84 4 90 18 Q108 16 112 30 Q118 42 102 42Z" fill="#fff" stroke="#e6dccb" stroke-width="2"/><path d="M14 42 Q30 34 52 39 Q80 32 102 42Z" fill="#efe6d6"/></svg>', clouds);
      c.style.top = (1.5 + i * 3.5) + 'vh'; c.style.width = (18 + i * 5) + 'vh';
      c.style.setProperty('--dur', (140 + i * 40) + 's'); c.style.animationDelay = -(i * 55) + 's';
      if (!full) c.style.left = (18 + i * 30) + 'vw';
    }
    // Perf: all the static scenery is ONE drawing (hills, seasonal trees, fence, cottage,
    // lit windows, hedge), so the compositor blends one full-screen layer, not seven.
    function inner(x) { return x.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''); }
    var body = inner(farHills()) +
      [0, 1, 2].map(function (k) { return '<g class="tg" style="opacity:' + (k === 0 ? 1 : 0) + '">' + inner(trees(k)) + '</g>'; }).join('') +
      inner(fence()) + inner(cottage()) +
      '<g class="wins" style="opacity:0"><circle cx="205" cy="297" r="46" fill="#ffd76b" opacity=".45"/><circle cx="365" cy="297" r="46" fill="#ffd76b" opacity=".45"/>' +
      '<rect x="184" y="280" width="42" height="34" rx="4" fill="#ffc94a"/><rect x="344" y="280" width="42" height="34" rx="4" fill="#ffc94a"/></g>' +
      inner(hedges());
    var stat = el('sc-static', svg(body), root);
    seasonLayers = Array.prototype.slice.call(stat.querySelectorAll('.tg'));
    windows = stat.querySelector('.wins');
    golden = el('tint tint-golden', '', root);
    shade = el('tint tint-dusk', '', root);
    if (full) for (var k = 0; k < 3; k++) { var sm = el('smoke', '', root); sm.style.animationDelay = (k * 2.2) + 's'; smoke.push(sm); }
    // In front of the critters:
    el('sc-layer sc-fore' + drift, foreground(), fore);
    var lightEl = el('lightfx', '', fore);   // warm glow behind the boards + vignette, one static layer
    if (full) for (var d = 0; d < 3; d++) {
      var dp = el('dapple', '', fore);
      dp.style.left = (10 + d * 32) + 'vw'; dp.style.top = (d % 2 ? 60 : 22) + 'vh';
      dp.style.animationDelay = -(d * 7) + 's'; dp.style.animationDuration = (26 + d * 5) + 's';
    }
  }

  // p: 0 morning → 0.33 midday → 0.66 golden hour → 1 dusk
  function setTime(p) {
    if (!root) return;
    function bump(c, w) { return Math.max(0, 1 - Math.abs(p - c) / w); }
    skies.morning.style.opacity = bump(0, 0.34).toFixed(2);
    skies.noon.style.opacity = bump(0.33, 0.34).toFixed(2);
    skies.golden.style.opacity = bump(0.66, 0.34).toFixed(2);
    skies.dusk.style.opacity = Math.max(0, (p - 0.66) / 0.34).toFixed(2);
    var x = 12 + p * 74, y = 14 - Math.sin(p * Math.PI) * 10 + (p > 0.8 ? (p - 0.8) * 60 : 0);
    sun.style.transform = 'translate3d(' + x.toFixed(1) + 'vw,' + y.toFixed(1) + 'vh,0)';
    sun.classList.toggle('low', p > 0.6);
    golden.style.opacity = bump(0.7, 0.3).toFixed(2);
    shade.style.opacity = Math.max(0, (p - 0.72) / 0.28).toFixed(2);
    windows.style.opacity = p > 0.7 ? '1' : '0';
  }
  function setSeason(s) {
    seasonLayers.forEach(function (l, i) { l.style.opacity = i === s ? 1 : 0; });
  }
  return { build: build, setTime: setTime, setSeason: setSeason };
})();

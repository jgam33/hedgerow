/* Hedgerow — card illustrations as inline SVG symbols.
 * Injected once per page; every card then uses a tiny <use> reference,
 * which keeps the DOM small on Fire TV. Shapes differ per card so nothing
 * relies on colour alone, and every card also shows its name. */
var HedgerowArt = (function () {
  var INK = '#4a3f35', LEAF = '#8fae8b', STEM = '#6f8a4e';
  var S = 'stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';

  function stem(x1, y1, x2, y2) {
    return '<path d="M' + x1 + ' ' + y1 + ' Q' + (x1 - 3) + ' ' + ((y1 + y2) / 2) + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="' + STEM + '" stroke-width="4" stroke-linecap="round"/>';
  }
  function leaf(x, y, dir) {
    var d = dir < 0 ? 'M' + x + ' ' + y + ' q-15 -3 -19 -14 q13 0 19 9z' : 'M' + x + ' ' + y + ' q15 -3 19 -14 q-13 0 -19 9z';
    return '<path d="' + d + '" fill="' + LEAF + '" ' + S + '/>';
  }
  function petals(cx, cy, n, dist, rx, ry, fill) {
    var out = '';
    for (var i = 0; i < n; i++) {
      var a = 360 / n * i;
      out += '<ellipse cx="' + cx + '" cy="' + (cy - dist) + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" ' + S + ' transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>';
    }
    return out;
  }

  var SYMBOLS = {
    rose:
      stem(50, 58, 50, 94) + leaf(50, 80, -1) + leaf(50, 70, 1) +
      '<circle cx="50" cy="38" r="23" fill="#e6a6aa" ' + S + '/>' +
      '<path d="M50 38 m-11 0 a11 11 0 1 1 11 11 a7 7 0 1 1 -7 -7 a3.5 3.5 0 1 1 3.5 3.5" fill="none" stroke="#a9575e" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M30 30 q7 -15 22 -14" fill="none" stroke="#a9575e" stroke-width="2.6" stroke-linecap="round"/>',
    buttercup:
      stem(50, 52, 50, 94) + leaf(50, 78, 1) +
      petals(50, 38, 5, 15, 11, 13, '#f2cd63') +
      '<circle cx="50" cy="38" r="8" fill="#e0893c" ' + S + '/>',
    bluebell:
      '<path d="M28 94 Q26 40 72 18" fill="none" stroke="' + STEM + '" stroke-width="4" stroke-linecap="round"/>' + leaf(29, 84, 1) +
      bell(64, 24) + bell(46, 34) + bell(34, 52),
    lavender:
      stalk(36, 94, 30, 28) + stalk(50, 94, 50, 18) + stalk(64, 94, 70, 28) +
      '<path d="M40 86 q10 -6 20 0" fill="none" stroke="' + STEM + '" stroke-width="3" stroke-linecap="round"/>',
    beehive:
      '<rect x="20" y="68" width="60" height="16" rx="8" fill="#e4b95f" ' + S + '/>' +
      '<rect x="24" y="54" width="52" height="16" rx="8" fill="#e9c272" ' + S + '/>' +
      '<rect x="29" y="40" width="42" height="16" rx="8" fill="#e4b95f" ' + S + '/>' +
      '<rect x="35" y="27" width="30" height="15" rx="7.5" fill="#e9c272" ' + S + '/>' +
      '<path d="M44 84 v-8 a6 6 0 0 1 12 0 v8z" fill="' + INK + '"/>' +
      '<path d="M14 90 h72" ' + S + ' fill="none"/>' +
      bee(76, 22),
    veggie:
      '<path d="M50 94 L34 46 Q50 36 66 46 Z" fill="#e58d4f" ' + S + '/>' +
      '<path d="M41 58 h7 M44 70 h8 M47 82 h5 M55 52 h6" ' + S + ' fill="none"/>' +
      '<path d="M50 42 q-6 -16 -16 -24 M50 42 q0 -18 2 -30 M50 42 q8 -14 18 -20" fill="none" stroke="' + STEM + '" stroke-width="5" stroke-linecap="round"/>',
    birdbath:
      '<path d="M42 86 l3 -30 h10 l3 30z" fill="#d9cfbf" ' + S + '/>' +
      '<rect x="32" y="84" width="36" height="9" rx="4" fill="#cfc4b2" ' + S + '/>' +
      '<path d="M16 46 h68 q-4 16 -34 16 q-30 0 -34 -16z" fill="#e3dacb" ' + S + '/>' +
      '<ellipse cx="50" cy="47" rx="27" ry="4" fill="#a9cbe0"/>' +
      '<circle cx="70" cy="34" r="9" fill="#b68b6a" ' + S + '/>' +
      '<circle cx="76" cy="28" r="6" fill="#b68b6a" ' + S + '/>' +
      '<path d="M81 28 l6 1 l-6 2z" fill="#e0a04a" stroke="' + INK + '" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="77" cy="27" r="1.4" fill="' + INK + '"/>',
    hedgehog:
      '<path d="M14 72 L18 56 L24 62 L27 46 L35 55 L39 38 L47 50 L53 34 L58 49 L66 38 L67 54 L76 50 L74 72 Z" fill="#8f6c50" ' + S + '/>' +
      '<path d="M66 72 Q66 50 80 52 Q92 56 92 68 Q90 74 80 74 Z" fill="#ecd4b4" ' + S + '/>' +
      '<circle cx="92" cy="66" r="3" fill="' + INK + '"/>' +
      '<circle cx="80" cy="61" r="2" fill="' + INK + '"/>' +
      '<path d="M14 72 h66" ' + S + ' fill="none"/>' +
      '<path d="M30 72 v6 M58 72 v6" ' + S + ' fill="none"/>' +
      '<path d="M6 86 q22 -6 44 0 q22 6 44 0" fill="none" stroke="' + LEAF + '" stroke-width="3" stroke-linecap="round"/>',
    mushroom:
      '<ellipse cx="50" cy="86" rx="40" ry="8" fill="none" stroke="' + LEAF + '" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>' +
      '<path d="M32 84 v-22 h14 v22z" fill="#f4ead8" ' + S + '/>' +
      '<path d="M14 62 q0 -30 25 -30 q25 0 25 30z" fill="#c9625f" ' + S + '/>' +
      '<circle cx="28" cy="50" r="4" fill="#fbf6ea"/><circle cx="42" cy="42" r="5" fill="#fbf6ea"/><circle cx="52" cy="54" r="3.5" fill="#fbf6ea"/>' +
      '<path d="M66 86 v-14 h10 v14z" fill="#f4ead8" ' + S + '/>' +
      '<path d="M57 72 q0 -18 14 -18 q14 0 14 18z" fill="#d9847f" ' + S + '/>' +
      '<circle cx="67" cy="64" r="2.6" fill="#fbf6ea"/><circle cx="77" cy="66" r="2.2" fill="#fbf6ea"/>',
    strawberry:
      '<path d="M50 92 C26 78 20 52 32 42 C40 36 60 36 68 42 C80 52 74 78 50 92 Z" fill="#d95c62" ' + S + '/>' +
      seeds() +
      '<path d="M50 40 l-14 -6 l10 -2 l-4 -10 l8 7 l2 -11 l3 11 l8 -7 l-4 10 l10 2z" fill="' + LEAF + '" ' + S + '/>',
    sunflower:
      stem(50, 60, 50, 96) + leaf(50, 82, -1) +
      petals(50, 38, 12, 18, 6, 11, '#f2c14e') +
      '<circle cx="50" cy="38" r="13" fill="#8a5a3c" ' + S + '/>' +
      '<circle cx="46" cy="35" r="1.8" fill="#c9965f"/><circle cx="54" cy="37" r="1.8" fill="#c9965f"/><circle cx="49" cy="43" r="1.8" fill="#c9965f"/>',
    pumpkin:
      '<path d="M50 32 q2 -12 10 -14" fill="none" stroke="#7a5a3a" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M60 22 q12 -4 14 6" fill="none" stroke="' + STEM + '" stroke-width="3" stroke-linecap="round"/>' +
      '<ellipse cx="34" cy="62" rx="20" ry="26" fill="#e08a49" ' + S + '/>' +
      '<ellipse cx="66" cy="62" rx="20" ry="26" fill="#e08a49" ' + S + '/>' +
      '<ellipse cx="50" cy="62" rx="16" ry="28" fill="#eb9a58" ' + S + '/>',
    lantern:
      '<circle cx="50" cy="56" r="34" fill="#f6dc8f" opacity="0.35"/>' +
      '<path d="M50 6 v10" ' + S + ' fill="none"/>' +
      '<circle cx="50" cy="20" r="5" fill="none" ' + S + '/>' +
      '<path d="M36 30 h28 l-4 -6 h-20z" fill="#6f6a60" ' + S + '/>' +
      '<rect x="34" y="30" width="32" height="44" rx="6" fill="#f7dd90" ' + S + '/>' +
      '<path d="M44 30 v44 M56 30 v44" stroke="' + INK + '" stroke-width="2" fill="none"/>' +
      '<path d="M50 46 q-6 8 0 14 q6 -6 0 -14z" fill="#e8913f"/>' +
      '<rect x="32" y="74" width="36" height="8" rx="3" fill="#6f6a60" ' + S + '/>',
    back:
      '<rect x="4" y="4" width="92" height="92" rx="14" fill="#8fae8b"/>' +
      '<rect x="12" y="12" width="76" height="76" rx="10" fill="none" stroke="#fbf6ea" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round"/>' +
      '<path d="M50 74 V30 M50 44 q-14 -2 -16 -14 q12 0 16 10 M50 56 q14 -2 16 -14 q-12 0 -16 10" fill="none" stroke="#fbf6ea" stroke-width="4" stroke-linecap="round"/>',
    ribbon:
      '<path d="M38 52 l-10 40 l12 -8 l8 12 l4 -40z M62 52 l10 40 l-12 -8 l-8 12 l-4 -40z" fill="#c9625f" ' + S + '/>' +
      petals(50, 40, 10, 16, 8, 10, '#e6a6aa') +
      '<circle cx="50" cy="40" r="15" fill="#fbf6ea" ' + S + '/>',
    rosette:
      '<path d="M36 56 l-12 40 l14 -9 l9 13 l5 -42z M64 56 l12 40 l-14 -9 l-9 13 l-5 -42z" fill="#e4b95f" ' + S + '/>' +
      petals(50, 42, 14, 22, 9, 12, '#e4b95f') +
      petals(50, 42, 10, 13, 7, 9, '#e6a6aa') +
      '<circle cx="50" cy="42" r="11" fill="#fbf6ea" ' + S + '/>' +
      '<path d="M44 42 l4 4 l8 -9" fill="none" ' + S + '/>',
    leafmark:
      '<path d="M20 80 Q20 20 80 20 Q80 80 20 80Z" fill="#8fae8b" ' + S + '/><path d="M24 76 L70 30" ' + S + ' fill="none"/>'
  };

  function bell(x, y) {
    return '<path d="M' + x + ' ' + y + ' q-10 1 -10 15 l3.3 -3 l3.3 3 l3.4 -3 l3.4 3 l3.3 -3 l3.3 3 q0 -14 -10 -15z" fill="#86a3d6" ' + S + '/>';
  }
  function stalk(x1, y1, x2, y2) {
    var out = '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" stroke="' + STEM + '" stroke-width="3.5" stroke-linecap="round"/>';
    for (var k = 0; k < 5; k++) {
      var t = k / 5, x = x2 + (x1 - x2) * t * 0.55, y = y2 + (y1 - y2) * t * 0.55;
      out += '<ellipse cx="' + (x - 3.5) + '" cy="' + y + '" rx="3.6" ry="5" fill="#a98fc9" stroke="' + INK + '" stroke-width="1.8"/>';
      out += '<ellipse cx="' + (x + 3.5) + '" cy="' + (y + 3) + '" rx="3.6" ry="5" fill="#b9a2d6" stroke="' + INK + '" stroke-width="1.8"/>';
    }
    return out;
  }
  function bee(x, y) {
    return '<ellipse cx="' + (x - 3) + '" cy="' + (y - 7) + '" rx="5" ry="4" fill="#fff" ' + S + '/>' +
      '<ellipse cx="' + x + '" cy="' + y + '" rx="8" ry="6" fill="#f2cd63" ' + S + '/>' +
      '<path d="M' + (x - 2) + ' ' + (y - 5) + ' v10 M' + (x + 3) + ' ' + (y - 5) + ' v10" stroke="' + INK + '" stroke-width="2.4"/>';
  }
  function seeds() {
    var pts = [[40, 52], [50, 50], [60, 52], [36, 64], [46, 62], [56, 63], [64, 64], [42, 74], [52, 74], [60, 74], [48, 84]];
    return pts.map(function (p) { return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="1.5" ry="2.4" fill="#fbe8a6"/>'; }).join('');
  }

  function inject() {
    if (document.getElementById('hedgerow-art')) return;
    var html = '<svg id="hedgerow-art" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>';
    Object.keys(SYMBOLS).forEach(function (k) {
      html += '<symbol id="art-' + k + '" viewBox="0 0 100 100">' + SYMBOLS[k] + '</symbol>';
    });
    html += '</defs></svg>';
    var div = document.createElement('div');
    div.innerHTML = html;
    document.body.insertBefore(div.firstChild, document.body.firstChild);
  }

  function icon(id, cls) {
    return '<svg class="art ' + (cls || '') + '" viewBox="0 0 100 100" aria-hidden="true"><use href="#art-' + id + '"></use></svg>';
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  // A full card: illustration, name and (optionally) its one-line rule.
  function cardHTML(card, opts) {
    opts = opts || {};
    var R = HedgerowRules, info = R.cardInfo(card);
    return '<div class="card t-' + card.type + (opts.cls ? ' ' + opts.cls : '') + '" data-id="' + card.id + '">' +
      icon(R.artId(card)) +
      '<div class="cname">' + esc(info.name) + '</div>' +
      (opts.rule ? '<div class="crule">' + esc(info.rule) + '</div>' : '') +
      '</div>';
  }

  return { inject: inject, icon: icon, cardHTML: cardHTML, esc: esc, ids: Object.keys(SYMBOLS) };
})();

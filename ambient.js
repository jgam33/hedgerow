/* Hedgerow — ambient garden life (TV, plus a light version on phones).
 *
 * Performance rules (Fire TV is weak):
 *  - Only transform and opacity are ever animated.
 *  - Critters move with ONE shared requestAnimationFrame loop; wings, particles,
 *    grass and clouds are CSS keyframes on small elements.
 *  - A budget caps how many things move at once (about 25 on the TV in Full).
 *  - Everything pauses while reveals and score tallies play (setQuiet).
 *  - Quality tier: Auto measures fps for a few seconds and drops to Lite under ~28 fps.
 *
 * Critters live in a layer BEHIND the boards, and their waypoints are picked in the
 * margins and gaps, so they can never cover card text or scores. The only things
 * drawn above the boards are a bee settling on a flower card's corner, a ladybug on
 * a garden's border and short one-off flourishes (season sweep). */
var HAmbient = (function () {
  'use strict';
  var KEY = 'hedgerow.fx';
  var mode = 'auto', tier = 'full', measured = null;
  try { mode = localStorage.getItem(KEY) || 'auto'; } catch (e) {}
  var forced = (location.search.match(/[?&]fx=(full|lite)/) || [])[1];
  if (forced) mode = forced;

  var phone = false, back, top, sky, critters = [], particles = [], season = 0, quiet = false, quietTimer = null;
  var running = false, lastT = 0, W = innerWidth, H = innerHeight, vh = H / 100;
  var obstacleSel = '.garden, .slot.filled, .panel.on, .qr, .goal, .phonebox';
  var festivalOn = false, winnerEl = null;
  var idleTimer = null, idleActive = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function el(cls, html, parent) {
    var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html;
    (parent || back).appendChild(d); return d;
  }

  // ---------- critter drawings (tiny inline SVGs) ----------
  var INK = '#5a4636';
  var BEE = '<svg viewBox="0 0 40 30"><g class="wing"><ellipse cx="17" cy="8" rx="7" ry="5" fill="#fff" fill-opacity=".85" stroke="' + INK + '" stroke-width="1.4"/>' +
    '<ellipse cx="24" cy="7" rx="5.5" ry="4.2" fill="#fff" fill-opacity=".7" stroke="' + INK + '" stroke-width="1.4"/></g>' +
    '<ellipse cx="20" cy="18" rx="11" ry="8" fill="#f2c94c" stroke="' + INK + '" stroke-width="1.6"/>' +
    '<path d="M16 10.6v14.8M22 10.2v15.6" stroke="' + INK + '" stroke-width="2.4"/>' +
    '<circle cx="30" cy="17" r="4.6" fill="#4a3f35"/><circle cx="31.4" cy="15.6" r="1.2" fill="#fff"/>' +
    '<path d="M9 18l-3.5 1" stroke="' + INK + '" stroke-width="1.6" stroke-linecap="round"/>' +
    '<ellipse cx="18" cy="14" rx="4" ry="1.6" fill="#fff" opacity=".5"/></svg>';
  var FLY_PAL = [['#eba5ab', '#f8d9cf', '#b5646c'], ['#8fb0df', '#d6e5f5', '#4f6fa3'], ['#f0c14e', '#fbe6a2', '#b9862a']];
  function butterflySVG(p) {
    var wing = '<path d="M20 17 C10 2 0 4 3 14 C5 20 12 19 20 18Z" fill="' + p[0] + '" stroke="' + INK + '" stroke-width="1.3"/>' +
      '<path d="M20 18 C11 20 6 28 11 31 C15 33 19 26 20 19Z" fill="' + p[1] + '" stroke="' + INK + '" stroke-width="1.3"/>' +
      '<circle cx="9" cy="11" r="2.3" fill="' + p[2] + '" opacity=".7"/><circle cx="12" cy="26" r="1.6" fill="#fff" opacity=".8"/>';
    return '<svg viewBox="0 0 40 34"><g class="wings">' + wing + '<g transform="translate(40 0) scale(-1 1)">' + wing + '</g></g>' +
      '<rect x="18.6" y="9" width="2.8" height="18" rx="1.4" fill="' + INK + '"/>' +
      '<path d="M19.5 9.5q-3 -6 -6 -7M20.5 9.5q3 -6 6 -7" fill="none" stroke="' + INK + '" stroke-width="1"/></svg>';
  }
  var DRAGON = '<svg viewBox="0 0 60 30"><g class="wing"><ellipse cx="22" cy="9" rx="12" ry="3.4" fill="#d8ecf4" fill-opacity=".85" stroke="#6f8fa3" stroke-width="1" transform="rotate(-14 22 9)"/>' +
    '<ellipse cx="22" cy="21" rx="12" ry="3.4" fill="#d8ecf4" fill-opacity=".85" stroke="#6f8fa3" stroke-width="1" transform="rotate(14 22 21)"/>' +
    '<ellipse cx="34" cy="10" rx="10" ry="3" fill="#e4f2f7" fill-opacity=".8" stroke="#6f8fa3" stroke-width="1" transform="rotate(-24 34 10)"/>' +
    '<ellipse cx="34" cy="20" rx="10" ry="3" fill="#e4f2f7" fill-opacity=".8" stroke="#6f8fa3" stroke-width="1" transform="rotate(24 34 20)"/></g>' +
    '<rect x="4" y="13.6" width="28" height="2.8" rx="1.4" fill="#4f9a96"/><ellipse cx="34" cy="15" rx="5" ry="3.2" fill="#3f7f86"/>' +
    '<circle cx="40" cy="15" r="3.6" fill="#2f6670"/><circle cx="41.2" cy="13.8" r="1" fill="#fff"/></svg>';
  var LADY = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="3.4" fill="#4a3f35"/>' +
    '<path d="M4 13a8 8 0 0 1 16 0a8 8 0 0 1 -16 0z" fill="#d8524f" stroke="' + INK + '" stroke-width="1.2"/>' +
    '<path d="M12 5v16" stroke="' + INK + '" stroke-width="1.2"/><circle cx="8" cy="11" r="1.6" fill="#4a3f35"/><circle cx="16" cy="11" r="1.6" fill="#4a3f35"/>' +
    '<circle cx="8.6" cy="16.6" r="1.4" fill="#4a3f35"/><circle cx="15.4" cy="16.6" r="1.4" fill="#4a3f35"/><ellipse cx="8" cy="8.6" rx="1.6" ry=".8" fill="#fff" opacity=".6"/></svg>';
  var SNAIL = '<svg viewBox="0 0 50 30"><g class="sbody"><path d="M4 27 Q4 21 14 21 H38 Q46 21 47 13 Q48 9 45 8 Q43 9 44 13 Q43 18 38 18 L36 27Z" fill="#d9c3a3" stroke="' + INK + '" stroke-width="1.3"/>' +
    '<path d="M44 9 l-1 -6 M47 9 l2 -5.5" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/><circle cx="43" cy="3" r="1.3" fill="' + INK + '"/><circle cx="49.2" cy="3.4" r="1.3" fill="' + INK + '"/></g>' +
    '<circle cx="24" cy="15" r="11" fill="#c48a5c" stroke="' + INK + '" stroke-width="1.4"/>' +
    '<path d="M24 15 m0 -7 a7 7 0 1 1 -6.5 4.5 a4.6 4.6 0 1 1 5 -2.2 a2 2 0 1 1 1.5 1.7" fill="none" stroke="#8a5a3c" stroke-width="1.5" stroke-linecap="round"/>' +
    '<ellipse cx="20" cy="8" rx="3.4" ry="1.6" fill="#fff" opacity=".45" transform="rotate(-25 20 8)"/></svg>';

  var PART = {
    petal: function () { var c = pick(['#f2c4c6', '#f7d9d4', '#eab0b6', '#fbe5e0']); return '<svg viewBox="0 0 20 20"><path d="M10 2 C16 6 16 14 10 18 C4 14 4 6 10 2Z" fill="' + c + '"/><path d="M10 4 C12 8 12 12 10 15" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" fill="none"/></svg>'; },
    pollen: function () { return '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="4" fill="#f6dc7a"/><circle cx="10" cy="10" r="8" fill="#f6dc7a" opacity=".25"/></svg>'; },
    firefly: function () { return '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#fff1a8" opacity=".35"/><circle cx="10" cy="10" r="4.5" fill="#fff6c4" opacity=".7"/><circle cx="10" cy="10" r="2.4" fill="#fffbe6"/></svg>'; },
    leaf: function () { var c = pick(['#d98a4a', '#c9653f', '#e0ac4f', '#b8734a']); return '<svg viewBox="0 0 20 20"><path d="M10 1 C17 5 18 13 10 19 C2 13 3 5 10 1Z" fill="' + c + '"/><path d="M10 3 V18 M10 9 l-3.4 -2.4 M10 12 l3.6 -2.6" stroke="#fff" stroke-opacity=".45" stroke-width="1.1" fill="none" stroke-linecap="round"/></svg>'; },
    blossom: function () { return '<svg viewBox="0 0 20 20"><g fill="#f6c9cc">' + [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="10" cy="5" rx="3.4" ry="4.4" transform="rotate(' + a + ' 10 10)"/>'; }).join('') + '</g><circle cx="10" cy="10" r="2.4" fill="#f2cd63"/></svg>'; }
  };

  // ---------- quality tier ----------
  function budget() {
    var lite = tier === 'lite';
    if (phone) return { bees: 0, flies: 1, parts: 3, idle: 2, rays: false, parallax: false, ladybug: false, snail: false, dragon: false };
    return lite
      ? { bees: 1, flies: 1, parts: 4, idle: 3, rays: false, parallax: false, ladybug: false, snail: false, dragon: false }
      : { bees: 2, flies: 2, parts: 6, idle: 4, rays: true, parallax: true, ladybug: true, snail: true, dragon: true };
  }
  function applyTier(t) {
    tier = t;
    document.documentElement.classList.toggle('fx-lite', t === 'lite');
    document.documentElement.classList.toggle('fx-full', t === 'full');
    rebuild();
  }
  // Auto tier: watch the real frame rate all game long (not just at load, when the
  // screen is light). Two slow readings in a row (under 28 fps) drop to Lite.
  // Readings that overlap a hidden page or a quiet period are ignored.
  var mon = { frames: 0, t0: 0, dirty: false, strikes: 0 };
  function monitor(t) {
    if (!mon.t0) { mon.t0 = t; mon.frames = 0; mon.dirty = false; return; }
    mon.frames++;
    if (quiet || document.visibilityState !== 'visible') mon.dirty = true;
    if (t - mon.t0 < 4000) return;
    var fps = mon.frames / ((t - mon.t0) / 1000);
    if (!mon.dirty && fps > 3) {
      measured = Math.round(fps);
      if (mode === 'auto' && tier === 'full') {
        mon.strikes = fps < 28 ? mon.strikes + 1 : 0;
        if (mon.strikes >= 2) { applyTier('lite'); if (window.HAmbientChanged) window.HAmbientChanged(); }
      }
    }
    mon.t0 = t; mon.frames = 0; mon.dirty = false;
  }
  function measure() { mon.t0 = 0; mon.strikes = 0; }
  function setMode(m) {
    mode = m;
    try { localStorage.setItem(KEY, m); } catch (e) {}
    if (m === 'auto') { measure(); applyTier(measured != null && measured < 28 ? 'lite' : 'full'); }
    else applyTier(m);
  }
  function cycleMode() { setMode(mode === 'auto' ? 'full' : mode === 'full' ? 'lite' : 'auto'); return label(); }
  function label() { return mode === 'auto' ? 'Auto · ' + (tier === 'lite' ? 'Lite' : 'Full') : mode === 'full' ? 'Full' : 'Lite'; }

  // ---------- free space for flight paths ----------
  var obs = [], obsAt = 0;
  function obstacles() {
    var now = performance.now();
    if (now - obsAt < 1500) return obs;
    obsAt = now; obs = [];
    var els = document.querySelectorAll(obstacleSel);
    for (var i = 0; i < els.length; i++) {
      var r = els[i].getBoundingClientRect();
      if (r.width > 0) obs.push({ l: r.left - vh, t: r.top - vh, r: r.right + vh, b: r.bottom + vh });
    }
    return obs;
  }
  function free(x, y) {
    var o = obstacles();
    for (var i = 0; i < o.length; i++) if (x > o[i].l && x < o[i].r && y > o[i].t && y < o[i].b) return false;
    return true;
  }
  function freePoint(near) {
    for (var i = 0; i < 30; i++) {
      var x = near ? near.x + rnd(-25, 25) * vh : rnd(0.02, 0.98) * W;
      var y = near ? near.y + rnd(-18, 18) * vh : rnd(0.1, 0.93) * H;
      if (x < 0 || x > W || y < 4 * vh || y > H - 3 * vh) continue;
      if (free(x, y)) return { x: x, y: y };
    }
    // Fall back to the side margins.
    return { x: Math.random() < 0.5 ? rnd(0.01, 0.04) * W : rnd(0.96, 0.99) * W, y: rnd(0.2, 0.85) * H };
  }
  function offscreen() {
    var s = Math.floor(Math.random() * 4);
    return s === 0 ? { x: -6 * vh, y: rnd(0.2, 0.8) * H } : s === 1 ? { x: W + 6 * vh, y: rnd(0.2, 0.8) * H }
      : s === 2 ? { x: rnd(0.1, 0.9) * W, y: -6 * vh } : { x: rnd(0.1, 0.9) * W, y: H + 6 * vh };
  }

  // Catmull-Rom through waypoints.
  function cr(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  // ---------- flying critters (bees, butterflies, dragonfly) ----------
  function Flyer(kind) {
    this.kind = kind;
    var html = kind === 'bee' ? BEE : kind === 'dragon' ? DRAGON : butterflySVG(pick(FLY_PAL));
    this.size = kind === 'bee' ? 4.6 : kind === 'dragon' ? 7 : 5.8;
    this.el = el('critter c-' + kind, html);
    this.el.style.width = this.size + 'vh'; this.el.style.height = this.size * (kind === 'dragon' ? 0.5 : 0.8) + 'vh';
    this.el.style.setProperty('--flap', (kind === 'bee' ? rnd(90, 130) : kind === 'dragon' ? rnd(60, 80) : rnd(260, 380)) + 'ms');
    this.phase = rnd(0, 100);
    this.speed = (kind === 'bee' ? rnd(9, 13) : kind === 'dragon' ? 26 : rnd(5, 7.5)) * vh;   // px per second
    var start = offscreen();
    this.x = start.x; this.y = start.y; this.dir = 1; this.hidden = false;
    this.wait = kind === 'bee' ? rnd(0, 4) : rnd(1, 9);     // seconds before setting off (staggered)
    this.newPath(start);
  }
  Flyer.prototype.newPath = function (from) {
    var pts = [from, from], n = 2 + Math.floor(Math.random() * 3), last = from;
    var target = null;
    if (festivalOn && winnerEl && Math.random() < 0.75) target = ringPoint(winnerEl);
    for (var i = 0; i < n; i++) { last = target && i === n - 1 ? target : freePoint(Math.random() < 0.6 ? last : null); pts.push(last); }
    this.landing = null;
    // Bees sometimes head for a flower card and settle on it.
    if (this.kind === 'bee' && !quiet && Math.random() < (festivalOn ? 0.6 : 0.35)) {
      var f = flowerTarget();
      if (f) { var edge = { x: f.rect.right + 2 * vh < W ? f.edgeX : f.rect.left, y: f.rect.top + f.rect.height / 2 }; pts.push(edge); this.landing = f; last = edge; }
    }
    if (!this.landing && Math.random() < 0.25) { last = offscreen(); pts.push(last); this.leave = true; } else this.leave = false;
    pts.push(last);
    this.pts = pts; this.seg = 1; this.t = 0;
    this.segLen = this.len(1);
  };
  Flyer.prototype.len = function (i) {
    var a = this.pts[i], b = this.pts[i + 1];
    return Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  };
  Flyer.prototype.step = function (dt, now) {
    if (this.wait > 0) { this.wait -= dt; return; }
    if (this.kind === 'dragon') return this.dart(dt, now);
    this.t += (this.speed * dt) / this.segLen;
    while (this.t >= 1) {
      this.t -= 1; this.seg++;
      if (this.seg >= this.pts.length - 2) { return this.arrive(); }
      this.segLen = this.len(this.seg);
    }
    var p = this.pts, i = this.seg;
    var x = cr(p[i - 1].x, p[i].x, p[i + 1].x, p[i + 2].x, this.t);
    var y = cr(p[i - 1].y, p[i].y, p[i + 1].y, p[i + 2].y, this.t);
    var wob = this.kind === 'bee' ? Math.sin(now / 160 + this.phase) * 0.6 * vh : Math.sin(now / 420 + this.phase) * 1.6 * vh;
    var dx = x - this.x;
    if (Math.abs(dx) > 0.4) this.dir = dx < 0 ? -1 : 1;
    this.x = x; this.y = y;
    var tilt = this.kind === 'bee' ? Math.max(-12, Math.min(12, dx * 3)) : Math.sin(now / 600 + this.phase) * 8;
    this.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + (y + wob).toFixed(1) + 'px,0) rotate(' + tilt.toFixed(1) + 'deg) scaleX(' + this.dir + ')';
  };
  Flyer.prototype.arrive = function () {
    var end = this.pts[this.pts.length - 1];
    if (this.landing && !quiet) {
      var self = this, f = this.landing;
      this.el.style.opacity = '0'; this.wait = 6.2;
      visitor(f.plot, function () { self.el.style.opacity = ''; });
    }
    if (this.leave) { this.wait = rnd(2, 8); end = offscreen(); this.x = end.x; this.y = end.y; }
    this.newPath(end);
  };
  // Dragonfly: hover, then dart.
  Flyer.prototype.dart = function (dt, now) {
    if (!this.d) this.d = { from: { x: this.x, y: this.y }, to: freePoint(), t: 0, hold: rnd(0.6, 1.8) };
    var d = this.d;
    if (d.hold > 0) { d.hold -= dt; var jx = Math.sin(now / 90) * 0.25 * vh, jy = Math.cos(now / 70) * 0.25 * vh;
      this.el.style.transform = 'translate3d(' + (this.x + jx).toFixed(1) + 'px,' + (this.y + jy).toFixed(1) + 'px,0) scaleX(' + this.dir + ')'; return; }
    var dist = Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y);
    d.t = Math.min(1, d.t + this.speed * dt / Math.max(dist, 1));
    var e = d.t < 0.5 ? 2 * d.t * d.t : 1 - Math.pow(-2 * d.t + 2, 2) / 2;
    this.x = d.from.x + (d.to.x - d.from.x) * e; this.y = d.from.y + (d.to.y - d.from.y) * e;
    this.dir = d.to.x < d.from.x ? -1 : 1;
    this.el.style.transform = 'translate3d(' + this.x.toFixed(1) + 'px,' + this.y.toFixed(1) + 'px,0) scaleX(' + this.dir + ')';
    if (d.t >= 1) this.d = { from: { x: this.x, y: this.y }, to: Math.random() < 0.15 ? offscreen() : freePoint(), t: 0, hold: rnd(0.8, 2.6) };
  };
  Flyer.prototype.remove = function () { if (this.el.parentNode) this.el.parentNode.removeChild(this.el); };

  function ringPoint(elm) {
    var r = elm.getBoundingClientRect(), a = rnd(0, Math.PI * 2);
    return { x: r.left + r.width / 2 + Math.cos(a) * (r.width / 2 + 4 * vh), y: r.top + r.height / 2 + Math.sin(a) * (r.height / 2 + 3 * vh) };
  }
  function flowerTarget() {
    var scope = festivalOn && winnerEl ? winnerEl : document;
    var fl = scope.querySelectorAll('.pcard[data-f="flower"]:not(.arrive)');
    var busy = top.querySelectorAll('.visitor').length;
    if (!fl.length || busy >= (festivalOn ? 3 : 1)) return null;
    var plot = pick(fl), rect = plot.getBoundingClientRect(), g = plot.closest('.garden');
    var gr = g ? g.getBoundingClientRect() : rect;
    return { plot: plot, rect: gr, edgeX: gr.right };
  }

  // A bee settling on a flower card's top corner (drawn above the board; covers only art).
  function visitor(plot, done) {
    var r = plot.getBoundingClientRect();
    if (!r.width) { done(); return; }
    var v = el('visitor', '<div class="vb">' + BEE + '</div>', top);
    var s = Math.max(2.4 * vh, r.width * 0.3);
    v.style.width = s + 'px'; v.style.height = s * 0.75 + 'px';
    v.style.transform = 'translate3d(' + (r.right - s * 0.95).toFixed(1) + 'px,' + (r.top - s * 0.05).toFixed(1) + 'px,0)';
    setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); done(); }, 6000);
  }

  // ---------- crawlers ----------
  function Crawler(kind) {
    this.kind = kind; this.wait = rnd(8, 30); this.active = false;
    this.el = el('critter c-' + kind, kind === 'snail' ? SNAIL : LADY, kind === 'ladybug' ? top : back);
    this.el.style.opacity = '0';
  }
  Crawler.prototype.start = function () {
    if (this.kind === 'snail') {
      var ltr = Math.random() < 0.5;
      this.a = { x: ltr ? -6 * vh : W + 2 * vh, y: H - 3.4 * vh }; this.b = { x: ltr ? W + 2 * vh : -6 * vh, y: H - 3.4 * vh };
      this.speed = 0.9 * vh; this.flip = ltr ? 1 : -1; this.rot = 0;
    } else {
      var gs = document.querySelectorAll('.garden');
      if (!gs.length) { this.wait = 20; return; }
      var r = pick(gs).getBoundingClientRect(), left = Math.random() < 0.5, x = left ? r.left - 0.9 * vh : r.right - 0.9 * vh;
      var up = Math.random() < 0.5, y0 = r.bottom - 6 * vh, y1 = r.top + 9 * vh;
      this.a = { x: x, y: up ? y0 : y1 }; this.b = { x: x, y: up ? y1 : y0 };
      this.speed = 1.6 * vh; this.flip = 1; this.rot = up ? 0 : 180;
    }
    this.t = 0; this.len = Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); this.active = true;
    this.el.style.opacity = '1';
  };
  Crawler.prototype.step = function (dt, now) {
    if (!this.active) { this.wait -= dt; if (this.wait <= 0) this.start(); return; }
    this.t += this.speed * dt / this.len;
    var wob = this.kind === 'ladybug' ? Math.sin(now / 200) * 5 : 0;
    var x = this.a.x + (this.b.x - this.a.x) * this.t, y = this.a.y + (this.b.y - this.a.y) * this.t;
    this.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + (this.rot + wob).toFixed(1) + 'deg) scaleX(' + this.flip + ')';
    if (this.t >= 1 || (this.kind === 'ladybug' && quiet)) {
      this.active = false; this.el.style.opacity = '0';
      this.wait = this.kind === 'snail' ? rnd(40, 90) : rnd(25, 60);
    }
  };
  Crawler.prototype.remove = Flyer.prototype.remove;

  // ---------- particles (pure CSS loops, re-randomised each cycle) ----------
  function partKind() { return season === 0 ? 'petal' : season === 1 ? (Math.random() < 0.5 ? 'firefly' : 'pollen') : 'leaf'; }
  function makeParticle(i) {
    var k = partKind();
    var p = el('particle p-' + k, PART[k]());
    randomizeParticle(p, k, true);
    p.addEventListener('animationiteration', function (e) { if (e.target === p) randomizeParticle(p, p.dataset.k, false); });
    return p;
  }
  function randomizeParticle(p, k, first) {
    p.dataset.k = k;
    var s = (k === 'firefly' ? rnd(2.2, 3.4) : k === 'pollen' ? rnd(1.4, 2.2) : rnd(2.6, 3.8)) * vh;
    p.style.width = s + 'px'; p.style.height = s + 'px';
    p.style.left = rnd(0, 100) + 'vw';
    var dur = k === 'leaf' ? rnd(11, 17) : k === 'petal' ? rnd(14, 22) : rnd(16, 26);
    p.style.setProperty('--dur', dur + 's');
    p.style.setProperty('--sw', (rnd(1.6, 3.2) * (Math.random() < 0.5 ? -1 : 1)) + 'vh');
    p.style.setProperty('--dx', rnd(-18, 18) + 'vw');
    p.style.setProperty('--rot', rnd(-300, 300) + 'deg');
    if (first) p.style.animationDelay = -rnd(0, dur) + 's';
  }

  // ---------- scenery: sky, clouds, light rays, grass ----------
  function grassSVG(color, h, seed, n) {
    var out = '', x = 0, w = 1000;
    for (var i = 0; i < n; i++) {
      x = (i / n) * w + ((seed * 37 + i * 53) % 17);
      var hh = h * (0.45 + ((i * 7919 + seed * 13) % 100) / 180), lean = ((i * 31 + seed) % 11) - 5;
      out += 'M' + (x - 5).toFixed(1) + ' 60 Q' + (x + lean * 0.6).toFixed(1) + ' ' + (60 - hh * 0.6).toFixed(1) + ' ' + (x + lean).toFixed(1) + ' ' + (60 - hh).toFixed(1) + ' Q' + (x + 1).toFixed(1) + ' ' + (60 - hh * 0.5).toFixed(1) + ' ' + (x + 5).toFixed(1) + ' 60Z';
    }
    var fl = '';
    if (seed === 9) for (var j = 0; j < 22; j++) {
      var fx = (j / 22) * w + ((j * 97) % 31), fy = 60 - h * (0.55 + ((j * 13) % 10) / 30);
      fl += '<path d="M' + fx.toFixed(0) + ' 60 V' + fy.toFixed(0) + '" stroke="#7f9c6a" stroke-width="1.6"/><ellipse cx="' + fx.toFixed(0) + '" cy="' + fy.toFixed(0) + '" rx="3.6" ry="4" fill="' + ['#f3c7cb', '#f6dd84', '#fbf6ea', '#c8b6e2'][j % 4] + '"/>';
    }
    return '<svg viewBox="0 0 1000 60" preserveAspectRatio="none"><path d="' + out + '" fill="' + color + '"/>' + fl + '</svg>';
  }
  var CLOUD = '<svg viewBox="0 0 120 50"><path d="M14 42 Q0 42 4 30 Q8 20 22 24 Q24 8 42 10 Q54 0 68 10 Q84 4 90 18 Q108 16 112 30 Q118 42 102 42Z" fill="#fff" opacity=".75"/>' +
    '<path d="M14 42 Q30 36 52 40 Q80 34 102 42Z" fill="#e9e1cf" opacity=".5"/></svg>';
  function buildScenery() {
    sky.innerHTML = '';
    var b = budget();
    if (phone) return;
    el('daylight dl-morning', '', sky); el('daylight dl-golden', '', sky);
    if (b.rays) el('ray r1', '', sky);
    for (var i = 0; i < 2; i++) {
      var c = el('cloud' + (b.parallax ? ' drift' : ''), CLOUD, sky);
      c.style.top = rnd(1, 9) + 'vh'; c.style.width = rnd(14, 22) + 'vh';
      c.style.setProperty('--dur', rnd(110, 170) + 's');
      c.style.animationDelay = -rnd(0, 150) + 's';
      if (!b.parallax) c.style.left = (20 + i * 45 + rnd(-5, 5)) + 'vw';
    }
    var gb = el('grass gback' + (b.parallax ? ' sway' : ''), grassSVG('#aec596', 50, 3, 80), sky);
    var gf = el('grass gfront' + (b.parallax ? ' sway' : ''), grassSVG('#8fae7a', 42, 9, 110), sky);
    gb.style.setProperty('--dur', '7s'); gf.style.setProperty('--dur', '5.2s');
    setDaylight(lastDay);
  }

  // ---------- build / rebuild ----------
  function clearAll() {
    critters.forEach(function (c) { c.remove(); }); critters = [];
    particles.forEach(function (p) { if (p.parentNode) p.parentNode.removeChild(p); }); particles = [];
  }
  function rebuild() {
    if (!back) return;
    clearAll();
    var b = budget(), i;
    for (i = 0; i < b.bees; i++) critters.push(new Flyer('bee'));
    for (i = 0; i < b.flies; i++) critters.push(new Flyer('fly'));
    if (b.dragon && season === 1) critters.push(new Flyer('dragon'));
    if (b.ladybug) critters.push(new Crawler('ladybug'));
    if (b.snail) critters.push(new Crawler('snail'));
    for (i = 0; i < b.parts; i++) particles.push(makeParticle(i));
    buildScenery();
    startIdle();
  }

  function frame(t) {
    if (!running) return;
    requestAnimationFrame(frame);
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
    lastT = t;
    monitor(t);
    if (quiet) return;
    for (var i = 0; i < critters.length; i++) critters[i].step(dt, t);
  }

  // ---------- card idle animations (budgeted, never in sync) ----------
  var IDLE_MS = 3300;
  function startIdle() {
    clearInterval(idleTimer);
    var b = budget();
    idleTimer = setInterval(function () {
      if (quiet || idleActive >= b.idle || document.visibilityState !== 'visible') return;
      var cards = document.querySelectorAll('.pcard[data-f]:not(.arrive):not(.idle)');
      if (!cards.length) return;
      var c = cards[Math.floor(Math.random() * cards.length)];
      c.style.setProperty('--idur', (2.7 + Math.random() * 0.5).toFixed(2) + 's');
      c.classList.add('idle'); if (Math.random() < 0.45) c.classList.add('v2'); idleActive++;
      setTimeout(function () { c.classList.remove('idle', 'v2'); idleActive = Math.max(0, idleActive - 1); }, IDLE_MS);
    }, phone ? 1500 : tier === 'lite' ? 1100 : 620);
  }

  // ---------- public scene hooks ----------
  function setSeason(s) {
    if (s === season) return;
    season = s;
    if (!back) return;
    var b = budget();
    // Swap particle kinds gradually as each one finishes its fall.
    particles.forEach(function (p) { p.dataset.k = partKind(); p.innerHTML = PART[p.dataset.k](); p.className = 'particle p-' + p.dataset.k; randomizeParticle(p, p.dataset.k, false); });
    var hasDragon = critters.some(function (c) { return c.kind === 'dragon'; });
    if (b.dragon && s === 1 && !hasDragon) critters.push(new Flyer('dragon'));
    if (s !== 1 && hasDragon) critters = critters.filter(function (c) { if (c.kind === 'dragon') { c.remove(); return false; } return true; });
  }
  var lastDay = 0;
  function setDaylight(p) {          // 0 = early morning … 1 = golden evening
    lastDay = p;
    var m = sky && sky.querySelector('.dl-morning'), g = sky && sky.querySelector('.dl-golden');
    if (m) m.style.opacity = Math.max(0, 1 - p * 2.2).toFixed(2);
    if (g) g.style.opacity = Math.max(0, (p - 0.35) / 0.65).toFixed(2);
  }
  function setQuiet(on, ms) {
    clearTimeout(quietTimer);
    quiet = !!on;
    document.documentElement.classList.toggle('fx-quiet', quiet);
    if (quiet && ms) quietTimer = setTimeout(function () { setQuiet(false); }, ms);
  }
  // Harvest Festival dressing: bunting drops in, lanterns light one by one, confetti petals fall.
  var deco = null;
  function festivalDeco(on) {
    if (!on) { if (deco && deco.parentNode) deco.parentNode.removeChild(deco); deco = null; return; }
    if (deco || !back || phone) return;
    deco = el('festdeco', '', back);
    var flags = '', cols = ['#e6a6aa', '#f2cd63', '#8fae8b', '#a9cbe0', '#e58d4f', '#c8b6e2'], n = 26;
    for (var i = 0; i < n; i++) {
      var x = (i + 0.5) / n * 1000, sw = Math.floor(i / (n / 2)), lx = (x - sw * 500) / 500, y = 14 + Math.sin(lx * Math.PI) * 34;
      flags += '<path d="M' + (x - 14).toFixed(0) + ' ' + (y - 2).toFixed(0) + ' L' + (x + 14).toFixed(0) + ' ' + (y + 1).toFixed(0) + ' L' + x.toFixed(0) + ' ' + (y + 30).toFixed(0) + 'Z" fill="' + cols[i % cols.length] + '" stroke="#5b4636" stroke-width="2" stroke-linejoin="round"/>';
    }
    var bunting = el('bunting', '<svg viewBox="0 0 1000 80" preserveAspectRatio="none"><path d="M0 10 Q250 66 500 10 Q750 66 1000 10" fill="none" stroke="#8a6a4e" stroke-width="3"/>' + flags + '</svg>', deco);
    var LANT = '<svg viewBox="0 0 40 70"><circle class="lg" cx="20" cy="40" r="19" fill="#ffe3a0" opacity=".9"/>' +
      '<path d="M20 0 V14" stroke="#5b4636" stroke-width="2"/><path d="M10 22 L20 14 L30 22Z" fill="#6c665c" stroke="#5b4636" stroke-width="2"/>' +
      '<rect x="11" y="22" width="18" height="26" rx="4" fill="#f3e6c4" stroke="#5b4636" stroke-width="2"/>' +
      '<rect class="lg" x="13" y="24" width="14" height="22" rx="3" fill="#ffd36b"/>' +
      '<path d="M8 48 H32 L29 54 H11Z" fill="#6c665c" stroke="#5b4636" stroke-width="2"/></svg>';
    [0.12, 0.27, 0.38, 0.62, 0.73, 0.88].forEach(function (fx, i) {
      var sw = fx < 0.5 ? 0 : 1, lx = (fx - sw * 0.5) / 0.5, y = (10 + Math.sin(lx * Math.PI) * 50) / 80;
      var l = el('flantern', LANT, deco);
      l.style.left = (fx * 100) + 'vw'; l.style.top = (y * 9) + 'vh';
      l.style.setProperty('--ld', (1200 + i * 280) + 'ms');
    });
    var nconf = tier === 'lite' ? 8 : 18;
    for (var c = 0; c < nconf; c++) {
      var p = el('confetti', PART[c % 3 === 0 ? 'blossom' : 'petal'](), deco);
      var s = rnd(1.8, 3.2) * vh;
      p.style.width = s + 'px'; p.style.height = s + 'px'; p.style.left = rnd(0, 98) + 'vw';
      p.style.setProperty('--dx', rnd(-12, 12) + 'vw'); p.style.setProperty('--rot', rnd(-540, 540) + 'deg');
      p.style.animationDelay = rnd(600, 2600) + 'ms'; p.style.animationDuration = rnd(3600, 5600) + 'ms';
    }
  }

  function setFestival(on, winner) {
    festivalDeco(!!on);
    festivalOn = !!on; winnerEl = on ? winner : null;
    critters.forEach(function (c) { if (c.newPath && c.kind !== 'dragon') { c.wait = Math.min(c.wait, rnd(0, 1.5)); c.newPath({ x: c.x, y: c.y }); } });
  }

  // One-off sweep across the whole screen when the season turns (blossoms / leaves).
  function sweep(kind, n) {
    if (!top) return;
    if (tier !== 'lite') {
      var g = el('gust g-' + kind, '', top);
      setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 2600);
    }
    n = n || (tier === 'lite' ? 7 : 14);
    for (var i = 0; i < n; i++) {
      var p = el('sweep', PART[kind](), top);
      var s = rnd(2.2, 4.2) * vh;
      p.style.width = s + 'px'; p.style.height = s + 'px';
      p.style.top = rnd(-5, 95) + 'vh';
      p.style.setProperty('--dy', rnd(-25, 25) + 'vh');
      p.style.setProperty('--rot', rnd(200, 720) + 'deg');
      p.style.animationDelay = rnd(0, 700) + 'ms';
      p.style.animationDuration = rnd(2000, 2900) + 'ms';
      (function (p) { setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 4000); })(p);
    }
  }

  function onResize() { W = innerWidth; H = innerHeight; vh = H / 100; obsAt = 0; }

  function init(opts) {
    opts = opts || {};
    phone = !!opts.phone;
    if (opts.obstacles) obstacleSel = opts.obstacles;
    sky = document.createElement('div'); sky.className = 'amb-sky'; sky.setAttribute('aria-hidden', 'true');
    back = document.createElement('div'); back.className = 'amb-back'; back.setAttribute('aria-hidden', 'true');
    top = document.createElement('div'); top.className = 'amb-top'; top.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(back, document.body.firstChild);
    document.body.insertBefore(sky, document.body.firstChild);
    document.body.appendChild(top);
    addEventListener('resize', onResize);
    tier = mode === 'lite' ? 'lite' : 'full';
    document.documentElement.classList.add(tier === 'lite' ? 'fx-lite' : 'fx-full');
    rebuild();
    running = true; requestAnimationFrame(frame);
  }

  return {
    init: init, setSeason: setSeason, setDaylight: setDaylight, setQuiet: setQuiet, setFestival: setFestival,
    sweep: sweep, cycleMode: cycleMode, label: label, setMode: setMode,
    stats: function () { return { mode: mode, tier: tier, measured: measured, critters: critters.length, particles: particles.length, idle: idleActive, quiet: quiet }; },
    topLayer: function () { return top; }, budget: budget
  };
})();

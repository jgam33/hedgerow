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

  var BIG = 1;   // critter scale: 1.8 on the TV (couch distance), 1 on phones
  var phone = false, back, top, sky, fore, critters = [], particles = [], season = 0, quiet = false, quietTimer = null;
  var running = false, lastT = 0, W = innerWidth, H = innerHeight, vh = H / 100;
  var obstacleSel = '.garden, .join, .lobby, .slot.filled, .panel.on, .qr, .goal, .phonebox, .brand, .seasonpill, .banner:not(.hidden)';
  var festivalOn = false, winnerEl = null;
  var idleTimer = null, idleActive = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function el(cls, html, parent) {
    var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html;
    (parent || back).appendChild(d); return d;
  }

  // ---------- critter drawings (tiny inline SVGs) ----------
  var INK = '#3e2f24';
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

  // Robin: body, orange breast, a wing group that flaps while flying.
  var BIRD = '<svg viewBox="0 0 60 44"><path d="M8 24 L0 18 L2 28Z" fill="#7a5233" stroke="' + INK + '" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<ellipse cx="26" cy="26" rx="18" ry="12" fill="#9a6a44" stroke="' + INK + '" stroke-width="2"/>' +
    '<path d="M30 18 C44 16 48 30 38 35 C33 37 28 33 30 18Z" fill="#ee7d3f" stroke="' + INK + '" stroke-width="1.8"/>' +
    '<circle cx="42" cy="16" r="9" fill="#9a6a44" stroke="' + INK + '" stroke-width="2"/><path d="M50 15 L57 17 L50 19Z" fill="#f2c14e" stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<circle cx="45" cy="14" r="2.1" fill="' + INK + '"/><circle cx="45.7" cy="13.3" r=".7" fill="#fff"/>' +
    '<path d="M24 38 v5 M30 38 v5" stroke="' + INK + '" stroke-width="1.8" stroke-linecap="round"/>' +
    '<g class="bwing"><path d="M16 22 C20 6 34 4 36 14 C32 22 24 26 16 22Z" fill="#7a5233" stroke="' + INK + '" stroke-width="1.8"/>' +
    '<path d="M22 16 q5 -4 10 -3 M20 20 q6 -3 12 -2" stroke="#5b3a22" stroke-width="1.2" fill="none"/></g></svg>';
  var RABBIT = '<svg viewBox="0 0 60 70"><g class="ears"><ellipse cx="22" cy="16" rx="5.5" ry="16" fill="#cdb49a" stroke="' + INK + '" stroke-width="2" transform="rotate(-10 22 16)"/>' +
    '<ellipse cx="22" cy="17" rx="2.6" ry="11" fill="#f2b8bd" transform="rotate(-10 22 17)"/>' +
    '<ellipse cx="38" cy="16" rx="5.5" ry="16" fill="#cdb49a" stroke="' + INK + '" stroke-width="2" transform="rotate(12 38 16)"/>' +
    '<ellipse cx="38" cy="17" rx="2.6" ry="11" fill="#f2b8bd" transform="rotate(12 38 17)"/></g>' +
    '<ellipse cx="30" cy="58" rx="22" ry="16" fill="#cdb49a" stroke="' + INK + '" stroke-width="2"/>' +
    '<circle cx="30" cy="38" r="15" fill="#d8c1a7" stroke="' + INK + '" stroke-width="2"/>' +
    '<circle cx="24" cy="36" r="2.4" fill="' + INK + '"/><circle cx="36" cy="36" r="2.4" fill="' + INK + '"/><circle cx="24.8" cy="35.2" r=".8" fill="#fff"/><circle cx="36.8" cy="35.2" r=".8" fill="#fff"/>' +
    '<path d="M28 42 h4 l-2 2.4Z" fill="#e58d95"/><path d="M30 44.4 q-3 3 -5 1 M30 44.4 q3 3 5 1" stroke="' + INK + '" stroke-width="1.3" fill="none"/>' +
    '<circle cx="19" cy="42" r="3" fill="#f2b8bd" opacity=".6"/><circle cx="41" cy="42" r="3" fill="#f2b8bd" opacity=".6"/></svg>';
  var FOX = '<svg viewBox="0 0 60 70"><g class="ears"><path d="M12 30 L14 6 L28 22Z" fill="#e07a3a" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M15 24 L16 12 L23 21Z" fill="' + INK + '" opacity=".7"/>' +
    '<path d="M48 30 L46 6 L32 22Z" fill="#e07a3a" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/><path d="M45 24 L44 12 L37 21Z" fill="' + INK + '" opacity=".7"/></g>' +
    '<ellipse cx="30" cy="60" rx="21" ry="14" fill="#e07a3a" stroke="' + INK + '" stroke-width="2"/><path d="M22 52 q8 10 16 0 v14 h-16Z" fill="#fbf1e2"/>' +
    '<path d="M10 30 C10 20 50 20 50 30 C50 40 38 50 30 50 C22 50 10 40 10 30Z" fill="#e8843e" stroke="' + INK + '" stroke-width="2"/>' +
    '<path d="M12 33 C18 36 24 38 30 50 C36 38 42 36 48 33 C46 42 38 50 30 50 C22 50 14 42 12 33Z" fill="#fbf1e2"/>' +
    '<circle cx="30" cy="48" r="2.6" fill="' + INK + '"/>' +
    '<path d="M19 31 q3 -3 6 0 M35 31 q3 -3 6 0" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';

  // Perf: a wing animated inside an SVG makes the whole drawing repaint every frame.
  // Split the moving part into its own little <svg> so flapping is a cheap layer transform.
  function split(svg, cls, front) {
    var m = svg.match(/^<svg viewBox="([^"]+)">([\s\S]*)<\/svg>$/), re = new RegExp('<g class="' + cls + '">([\\s\\S]*?)</g>');
    var w = m[2].match(re), body = '<svg viewBox="' + m[1] + '">' + m[2].replace(re, '') + '</svg>';
    var wing = '<svg class="wl wl-' + cls + '" viewBox="' + m[1] + '">' + w[1] + '</svg>';
    return front ? body + wing : wing + body;
  }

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
    if (phone) return { bees: 0, flies: 1, pairs: 0, parts: 3, idle: 2, rays: false, parallax: false, ladybug: false, snail: false, dragon: false, birds: 0, peek: 0, wind: 0 };
    // Lite is roughly what Full was in Phase 3; Full spends the headroom.
    return lite
      ? { bees: 2, flies: 2, pairs: 0, parts: 6, idle: 4, rays: false, parallax: false, ladybug: true, snail: true, dragon: true, birds: 0, peek: 0, wind: 1 }
      : { bees: 3, flies: 0, pairs: 2, parts: 10, idle: 4, rays: true, parallax: true, ladybug: true, snail: true, dragon: true, birds: 1, peek: 1, wind: 2 };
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
      if (x < 0 || x > W || y < (phone ? 4 : 8) * vh || y > H - 3 * vh) continue;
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
    var html = kind === 'bee' ? split(BEE, 'wing') : kind === 'dragon' ? split(DRAGON, 'wing') : butterflySVG(pick(FLY_PAL));
    this.size = (kind === 'bee' ? 4.6 : kind === 'dragon' ? 7 : 5.8) * BIG;
    this.el = el('critter c-' + kind, html);
    this.el.style.width = this.size + 'vh'; this.el.style.height = this.size * (kind === 'dragon' ? 0.5 : 0.8) + 'vh';
    this.el.style.setProperty('--flap', (kind === 'bee' ? rnd(90, 130) : kind === 'dragon' ? rnd(60, 80) : rnd(260, 380)) + 'ms');
    this.phase = rnd(0, 100);
    this.speed = (kind === 'bee' ? rnd(9, 13) : kind === 'dragon' ? 26 : rnd(5, 7.5)) * vh * (BIG > 1 ? 1.3 : 1);   // px per second
    this.wx = 0;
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
    var wob = this.kind === 'bee' ? Math.sin(now / 160 + this.phase) * 1.2 * vh : Math.sin(now / 420 + this.phase) * 3 * vh;
    var dx = x - this.x;
    if (Math.abs(dx) > 0.4) this.dir = dx < 0 ? -1 : 1;
    this.x = x; this.y = y;
    this.wx = (this.wx + wind * dt * 14 * vh) * (1 - dt * 0.6);   // gusts push critters sideways
    var tilt = this.kind === 'bee' ? Math.max(-16, Math.min(16, dx * 3)) : Math.sin(now / 600 + this.phase) * 14;
    this.el.style.transform = 'translate3d(' + (x + this.wx).toFixed(1) + 'px,' + (y + wob).toFixed(1) + 'px,0) rotate(' + tilt.toFixed(1) + 'deg) scaleX(' + this.dir + ')';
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
    var v = el('visitor', '<div class="vb">' + split(BEE, 'wing') + '</div>', top);
    var s = Math.max(2.4 * vh, r.width * (BIG > 1 ? 0.48 : 0.3));
    v.style.width = s + 'px'; v.style.height = s * 0.75 + 'px';
    v.style.transform = 'translate3d(' + (r.right - s * 0.95).toFixed(1) + 'px,' + (r.top - s * 0.05).toFixed(1) + 'px,0)';
    setTimeout(function () { if (v.parentNode) v.parentNode.removeChild(v); done(); }, 6000);
  }

  // ---------- crawlers ----------
  function Crawler(kind) {
    this.kind = kind; this.wait = rnd(8, 30); this.active = false;
    this.el = el('critter c-' + kind, kind === 'snail' ? split(SNAIL, 'sbody') : LADY, kind === 'ladybug' ? top : back);
    this.el.style.opacity = '0';
    if (BIG > 1) { this.el.style.width = (kind === 'snail' ? 10.5 : 3.6) + 'vh'; this.el.style.height = (kind === 'snail' ? 6.3 : 3.6) + 'vh'; }
  }
  Crawler.prototype.start = function () {
    if (this.kind === 'snail') {
      var ltr = Math.random() < 0.5;
      var sy = H - (BIG > 1 ? 7.5 : 3.4) * vh;
      this.a = { x: ltr ? -11 * vh : W + 2 * vh, y: sy }; this.b = { x: ltr ? W + 2 * vh : -11 * vh, y: sy };
      this.speed = 1.2 * vh; this.flip = ltr ? 1 : -1; this.rot = 0;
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

  // Butterfly pairs: a second butterfly circles and chases its partner.
  function Chaser(leader) {
    this.kind = 'fly'; this.leader = leader;
    this.size = 5 * BIG;
    this.el = el('critter c-fly', butterflySVG(pick(FLY_PAL)));
    this.el.style.width = this.size + 'vh'; this.el.style.height = this.size * 0.8 + 'vh';
    this.el.style.setProperty('--flap', rnd(220, 300) + 'ms');
    this.x = leader.x; this.y = leader.y; this.a = rnd(0, 6); this.dir = 1; this.wx = 0;
  }
  Chaser.prototype.step = function (dt, now) {
    var L = this.leader;
    this.el.style.opacity = L.el.style.opacity;
    if (L.wait > 0) { this.x = L.x; this.y = L.y; return; }
    this.a += dt * 2.4;
    var tx = L.x - L.dir * 4.5 * vh + Math.cos(this.a) * 4 * vh, ty = L.y + Math.sin(this.a * 1.4) * 3.5 * vh;
    var k = Math.min(1, dt * 2.2), nx = this.x + (tx - this.x) * k, ny = this.y + (ty - this.y) * k;
    if (Math.abs(nx - this.x) > 0.3) this.dir = nx < this.x ? -1 : 1;
    this.x = nx; this.y = ny;
    this.el.style.transform = 'translate3d(' + (nx + L.wx).toFixed(1) + 'px,' + ny.toFixed(1) + 'px,0) rotate(' + (Math.sin(now / 500 + this.a) * 14).toFixed(1) + 'deg) scaleX(' + this.dir + ')';
  };
  Chaser.prototype.remove = Flyer.prototype.remove;

  // A robin that flies across the sky and sometimes perches on the fence for a while.
  function Bird() {
    this.kind = 'bird'; this.wait = rnd(5, 14); this.state = 'off'; this.size = 7.5;
    this.el = el('critter c-bird', split(BIRD, 'bwing', true)); this.el.style.opacity = '0';
    this.w = 7.5 * vh; this.el.style.width = '7.5vh'; this.el.style.height = (7.5 * 44 / 60) + 'vh';
  }
  Bird.prototype.perchSpot = function () {
    var fy = H * 0.315;
    for (var i = 0; i < 25; i++) { var x = rnd(0.04, 0.92) * W; if (free(x, fy - 2 * vh) && free(x + this.w, fy - 2 * vh)) return { x: x, y: fy - this.w * 44 / 60 + 0.6 * vh }; }
    return null;
  };
  Bird.prototype.fly = function (from, to, dur) {
    this.f = { a: from, b: to, t: 0, dur: dur, arc: rnd(4, 10) * vh };
    this.dir = to.x < from.x ? -1 : 1; this.el.classList.add('flying'); this.el.classList.remove('perched');
  };
  Bird.prototype.step = function (dt, now) {
    if (this.state === 'off') {
      this.wait -= dt; if (this.wait > 0) return;
      var ltr = Math.random() < 0.5, y = rnd(0.05, 0.2) * H, from = { x: ltr ? -this.w * 1.5 : W + this.w * 0.5, y: y };
      var spot = Math.random() < 0.6 ? this.perchSpot() : null;
      this.perch = spot; this.ltr = ltr;
      this.fly(from, spot || { x: ltr ? W + this.w : -this.w * 1.6, y: rnd(0.04, 0.2) * H }, spot ? rnd(3.5, 5) : rnd(6, 9));
      this.state = 'fly'; this.el.style.opacity = '1';
    }
    if (this.state === 'perch') {
      this.hold -= dt;
      if (this.hold <= 0 || festivalOn) { this.fly({ x: this.x, y: this.y }, { x: this.ltr ? W + this.w : -this.w * 1.6, y: rnd(0.02, 0.15) * H }, rnd(3.5, 5)); this.state = 'leave'; }
      return;
    }
    var f = this.f; f.t = Math.min(1, f.t + dt / f.dur);
    var e = this.state === 'fly' && this.perch ? 1 - Math.pow(1 - f.t, 2) : f.t;
    this.x = f.a.x + (f.b.x - f.a.x) * e; this.y = f.a.y + (f.b.y - f.a.y) * e - Math.sin(e * Math.PI) * f.arc + Math.sin(now / 180) * 0.5 * vh * (1 - e * (this.perch && this.state === 'fly' ? 1 : 0));
    this.el.style.transform = 'translate3d(' + this.x.toFixed(1) + 'px,' + this.y.toFixed(1) + 'px,0) scaleX(' + this.dir + ')';
    if (f.t >= 1) {
      if (this.state === 'fly' && this.perch) { this.state = 'perch'; this.hold = rnd(5, 11); this.el.classList.remove('flying'); this.el.classList.add('perched'); this.y = f.b.y;
        this.el.style.transform = 'translate3d(' + this.x.toFixed(1) + 'px,' + this.y.toFixed(1) + 'px,0) scaleX(' + this.dir + ')'; }
      else { this.state = 'off'; this.el.style.opacity = '0'; this.wait = rnd(14, 30); }
    }
  };
  Bird.prototype.remove = Flyer.prototype.remove;

  // Now and then a rabbit (or, more rarely, a fox) pops up out of the hedge, looks round and ducks back.
  function Peeker() { this.kind = 'peek'; this.wait = rnd(14, 30); this.box = null; }
  Peeker.prototype.step = function (dt) {
    this.wait -= dt; if (this.wait > 0 || festivalOn) return;
    this.wait = rnd(40, 75);
    var y = H * 0.83, x = null;
    for (var i = 0; i < 25; i++) { var cx = rnd(0.12, 0.85) * W; if (free(cx, y - 4 * vh) && free(cx + 9 * vh, y - 4 * vh)) { x = cx; break; } }
    if (x == null) return;
    var fox = Math.random() < 0.3, box = el('peek' + (fox ? ' fox' : ''), '<div class="pin">' + (fox ? FOX : RABBIT) + '</div>');
    box.style.transform = 'translate3d(' + x.toFixed(0) + 'px,' + (y - 9.5 * vh).toFixed(0) + 'px,0)';
    box.firstChild.style.setProperty('--hop', (Math.random() < 0.5 ? -1 : 1) * rnd(2, 4) + 'vh');
    this.box = box;
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 8200);
  };
  Peeker.prototype.remove = function () { if (this.box && this.box.parentNode) this.box.parentNode.removeChild(this.box); };

  // ---------- wind gusts: ripple grass, sway every card, blow particles and critters ----------
  var wind = 0, windWait = rnd(18, 30), windyTimer = null;
  function gust() {
    if (quiet || phone) return;
    var b = budget();
    wind = 1;
    document.documentElement.classList.add('windy');
    clearTimeout(windyTimer);
    windyTimer = setTimeout(function () { document.documentElement.classList.remove('windy'); }, 2800);
    sweep(season === 2 ? 'leaf' : season === 0 ? 'blossom' : 'petal', b.wind > 1 ? 7 : 4, true);
    if (window.HAmbientGust) window.HAmbientGust();
  }

  // ---------- cards react: flowers lean toward a passing critter, the hedgehog looks round ----------
  var reactAt = 0, reactCards = [], reactCardsAt = 0;
  function react(now) {
    if (now - reactAt < 300) return;
    reactAt = now;
    if (now - reactCardsAt > 1600) {
      reactCardsAt = now; reactCards = [];
      var els = document.querySelectorAll('.pcard[data-f="flower"]:not(.arrive), .pcard[data-f="hedgehog"]:not(.arrive)');
      for (var i = 0; i < els.length; i++) { var rc = els[i].getBoundingClientRect(); reactCards.push({ el: els[i], x: rc.left + rc.width / 2, y: rc.top + rc.height / 2, w: rc.width, hog: els[i].dataset.f === 'hedgehog' }); }
    }
    var vis = top.querySelectorAll('.visitor'), pts = [];
    critters.forEach(function (c) { if (c.x != null && c.size && c.el && c.el.style.opacity !== '0') pts.push({ x: c.x + c.size * vh / 2, y: c.y + c.size * vh * 0.4 }); });
    for (var v = 0; v < vis.length; v++) { var vr = vis[v].getBoundingClientRect(); pts.push({ x: vr.left + vr.width / 2, y: vr.top + vr.height / 2 }); }
    reactCards.forEach(function (c) {
      var best = null, bd = c.w * 1.7;
      pts.forEach(function (p) { var d = Math.hypot(p.x - c.x, p.y - c.y); if (d < bd) { bd = d; best = p; } });
      var side = best ? (best.x < c.x ? 'l' : 'r') : '';
      if (c.side === side) return;
      c.side = side;
      c.el.classList.remove('lean-l', 'lean-r', 'look-l', 'look-r');
      if (side) c.el.classList.add((c.hog ? 'look-' : 'lean-') + side);
    });
  }

  // ---------- particles (pure CSS loops, re-randomised each cycle) ----------
  function partKind() {
    if (!phone && lastDay > 0.72 && Math.random() < 0.6) return 'firefly';     // dusk: fireflies in every season
    return season === 0 ? 'petal' : season === 1 ? (Math.random() < 0.5 ? 'firefly' : 'pollen') : 'leaf';
  }
  function makeParticle(i) {
    var k = partKind();
    var p = el('particle p-' + k, PART[k]());
    randomizeParticle(p, k, true);
    p.addEventListener('animationiteration', function (e) {
      if (e.target !== p) return;
      var nk = partKind();
      if (nk !== p.dataset.k) { p.innerHTML = PART[nk](); p.className = 'particle p-' + nk; }
      randomizeParticle(p, nk, false);
    });
    return p;
  }
  function randomizeParticle(p, k, first) {
    p.dataset.k = k;
    var s = (k === 'firefly' ? rnd(2.2, 3.4) : k === 'pollen' ? rnd(1.4, 2.2) : rnd(2.6, 3.8)) * vh * (BIG > 1 ? 1.45 : 1);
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
    sky.innerHTML = ''; fore.innerHTML = '';
    var b = budget();
    if (phone) return;
    HScene.build(sky, fore, { lite: !b.parallax });
    var gf = el('grass gfront' + (b.parallax ? ' sway' : ''), grassSVG('#3f8a45', 42, 9, 110), fore);
    gf.style.setProperty('--dur', '5.2s');
    HScene.setSeason(season);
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
    for (i = 0; i < b.pairs; i++) { var lead = new Flyer('fly'); critters.push(lead, new Chaser(lead)); }
    for (i = 0; i < b.birds; i++) critters.push(new Bird());
    for (i = 0; i < b.peek; i++) critters.push(new Peeker());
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
    wind = Math.max(0, wind - dt * 0.45);
    var b = budget();
    if (b.wind) { windWait -= dt; if (windWait <= 0) { windWait = b.wind > 1 ? rnd(22, 40) : rnd(40, 70); gust(); } }
    for (var i = 0; i < critters.length; i++) critters[i].step(dt, t);
    if (!phone && tier === 'full') react(t);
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
    if (!phone && window.HScene) HScene.setSeason(s);
    var b = budget();
    // Swap particle kinds gradually as each one finishes its fall.
    particles.forEach(function (p) { p.dataset.k = partKind(); p.innerHTML = PART[p.dataset.k](); p.className = 'particle p-' + p.dataset.k; randomizeParticle(p, p.dataset.k, false); });
    var hasDragon = critters.some(function (c) { return c.kind === 'dragon'; });
    if (b.dragon && s === 1 && !hasDragon) critters.push(new Flyer('dragon'));
    if (s !== 1 && hasDragon) critters = critters.filter(function (c) { if (c.kind === 'dragon') { c.remove(); return false; } return true; });
  }
  var lastDay = 0;
  function setDaylight(p) {          // 0 = morning … 0.66 golden hour … 1 = dusk (fireflies)
    lastDay = p;
    if (!phone && sky && window.HScene) HScene.setTime(p);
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
      l.style.setProperty('--ld', (1300 + i * 280) + 'ms'); l.style.setProperty('--li', i);
    });
    var nconf = tier === 'lite' ? 8 : 14, d0 = deco;
    for (var c = 0; c < nconf; c++) setTimeout(function (c) {
      if (deco !== d0) return;
      var p = el('confetti', PART[c % 3 === 0 ? 'blossom' : 'petal'](), deco);
      var s = rnd(2.4, 4) * vh;
      p.style.width = s + 'px'; p.style.height = s + 'px'; p.style.left = rnd(0, 98) + 'vw';
      p.style.setProperty('--dx', rnd(-12, 12) + 'vw'); p.style.setProperty('--rot', rnd(-540, 540) + 'deg');
      p.style.animationDuration = rnd(3600, 5600) + 'ms';
      setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 5800);
    }.bind(null, c), rnd(600, 2600));
  }

  function setFestival(on, winner) {
    if (!on && deco) { if (deco.glow && deco.glow.parentNode) deco.glow.parentNode.removeChild(deco.glow); (deco.sprouts || []).forEach(function (s) { if (s.parentNode) s.parentNode.removeChild(s); }); }
    var fresh = on && !deco;
    festivalDeco(!!on);
    if (fresh) festivalExtras(winner);
    festivalOn = !!on; winnerEl = on ? winner : null;
    critters.forEach(function (c) { if (c.newPath && c.kind !== 'dragon') { c.wait = Math.min(c.wait, rnd(0, 1.5)); c.newPath({ x: c.x, y: c.y }); } });
  }

  // One-off sweep across the whole screen when the season turns (blossoms / leaves).
  function sweep(kind, n, soft) {
    if (!top) return;
    if (tier !== 'lite' && !soft) {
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

  // ---------- season transition scenes (~2 s, full screen, top layer) ----------
  var SUNFLOWER = '<svg viewBox="0 0 60 120"><path d="M30 120 V48" stroke="#4f8a43" stroke-width="6"/>' +
    '<path d="M30 92 C18 90 10 80 8 70 C20 70 28 78 30 92Z M30 78 C42 76 50 66 52 56 C40 56 32 64 30 78Z" fill="#6aa85a" stroke="' + INK + '" stroke-width="2"/>' +
    '<g>' + [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(function (a) { return '<ellipse cx="30" cy="18" rx="6" ry="13" fill="#f6c431" stroke="' + INK + '" stroke-width="1.6" transform="rotate(' + a + ' 30 32)"/>'; }).join('') + '</g>' +
    '<circle cx="30" cy="32" r="11" fill="#7a4a26" stroke="' + INK + '" stroke-width="2"/><circle cx="27" cy="29" r="3" fill="#a86a3a"/></svg>';
  function transition(kind) {
    if (!top || phone) return;
    var lite = tier === 'lite', box = el('scene-tr tr-' + kind, '', top), i, p, s;
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 2900);
    if (kind === 'storm') {
      el('trwash', '', box);
      for (i = 0; i < (lite ? 16 : 44); i++) {
        p = el('sweep', PART[i % 3 ? 'blossom' : 'petal'](), box); s = rnd(4, 12) * vh;
        p.style.width = s + 'px'; p.style.height = s + 'px'; p.style.top = rnd(-10, 100) + 'vh';
        p.style.setProperty('--dy', rnd(-20, 30) + 'vh'); p.style.setProperty('--rot', rnd(300, 900) + 'deg');
        p.style.animationDelay = rnd(0, 800) + 'ms'; p.style.animationDuration = rnd(1300, 2000) + 'ms';
      }
    } else if (kind === 'sunflowers') {
      el('trwash', '', box);
      var n = lite ? 7 : 13;
      for (i = 0; i < n; i++) {
        p = el('sflower', SUNFLOWER, box); s = rnd(26, 38);
        p.style.left = ((i + 0.5) / n * 100 - 4) + 'vw'; p.style.height = s + 'vh'; p.style.width = s / 2 + 'vh';
        p.style.animationDelay = (i * 70) + 'ms';
      }
      for (i = 0; i < (lite ? 6 : 14); i++) {
        p = el('confetti', PART.petal().replace(/#f[0-9a-f]{5}/g, '#f6c431'), box); s = rnd(2, 3.5) * vh;
        p.style.width = s + 'px'; p.style.height = s + 'px'; p.style.left = rnd(0, 98) + 'vw';
        p.style.setProperty('--dx', rnd(-10, 10) + 'vw'); p.style.setProperty('--rot', rnd(-540, 540) + 'deg');
        p.style.animationDelay = rnd(200, 900) + 'ms'; p.style.animationDuration = '2000ms';
      }
    } else if (kind === 'tornado') {
      el('trwash', '', box);
      var tw = el('twister', '<div class="funnel"><svg viewBox="0 0 100 200" preserveAspectRatio="none"><path d="M0 0 H100 L58 200 H42Z" fill="rgba(214,150,90,.28)"/>' +
        '<path d="M8 20 Q50 34 92 20 M16 60 Q50 72 84 60 M26 100 Q50 110 74 100 M34 140 Q50 148 66 140 M40 176 Q50 182 60 176" stroke="rgba(150,90,50,.45)" stroke-width="3" fill="none"/></svg></div>', box);
      var nl = lite ? 12 : 24;
      for (i = 0; i < nl; i++) {
        var h = i / nl, row = el('trow', '', tw), lf = el('tleaf', PART.leaf(), row);
        row.style.top = (h * 92) + 'vh';
        row.style.setProperty('--r', (5 + (1 - h) * 30) + 'vh');          // funnel: wide at the top
        lf.style.animationDelay = -rnd(0, 700) + 'ms'; lf.style.animationDuration = rnd(450, 700) + 'ms';
        s = rnd(4, 8) * vh; lf.style.width = s + 'px'; lf.style.height = s + 'px';
      }
    }
  }

  // ---------- festival extras: petal fireworks, a glow behind the winner, flowers growing round it, a critter parade ----------
  function festivalExtras(winner) {
    if (!deco || phone) return;
    var lite = tier === 'lite', i, j;
    var shots = lite ? 3 : 6, cols = ['#f2c4c6', '#f6dd84', '#c8b6e2', '#a9cbe0', '#f6b9a0'];
    // Each firework is built only when it goes off (waiting elements still cost a layer each).
    function firework(i) {
      if (!deco) return;
      var fw = el('firework', '', deco), nb = lite ? 8 : 10;
      fw.style.left = rnd(8, 92) + 'vw'; fw.style.top = rnd(8, 26) + 'vh';
      for (var j = 0; j < nb; j++) {
        var b = el('fwbit', PART.petal().replace(/#f[0-9a-f]{5}/g, cols[(i + j) % cols.length]), fw), a = j / nb * Math.PI * 2;
        b.style.setProperty('--fx', (Math.cos(a) * rnd(15, 22)).toFixed(1) + 'vh'); b.style.setProperty('--fy', (Math.sin(a) * rnd(15, 22)).toFixed(1) + 'vh');
        b.style.setProperty('--fr', (a * 57).toFixed(0) + 'deg');
      }
      setTimeout(function () { if (fw.parentNode) fw.parentNode.removeChild(fw); }, 2000);
    }
    for (i = 0; i < shots; i++) setTimeout(firework.bind(null, i), 1800 + i * 1100 + rnd(0, 300));
    if (winner) {
      var r = winner.getBoundingClientRect();
      var glow = el('winglow', '', fore);
      glow.style.left = (r.left - 16 * vh) + 'px'; glow.style.top = (r.top - 14 * vh) + 'px';
      glow.style.width = (r.width + 32 * vh) + 'px'; glow.style.height = (r.height + 28 * vh) + 'px';
      deco.glow = glow;
      var nf = lite ? 4 : 8;
      for (i = 0; i < nf; i++) {
        var fl = el('sprout', i % 2 ? SUNFLOWER : '<svg viewBox="0 0 40 60"><path d="M20 60 V26" stroke="#4f8a43" stroke-width="4"/>' +
          [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="20" cy="12" rx="6" ry="8" fill="' + ['#f2a0b0', '#c8a8e8', '#f6dd84'][i % 3] + '" stroke="' + INK + '" stroke-width="1.5" transform="rotate(' + a + ' 20 20)"/>'; }).join('') +
          '<circle cx="20" cy="20" r="5" fill="#f2c14e" stroke="' + INK + '" stroke-width="1.5"/></svg>', top);
        var fh = (i % 2 ? 14 : 10) * vh;
        fl.style.height = fh + 'px'; fl.style.width = fh * (i % 2 ? 0.5 : 0.66) + 'px';
        fl.style.left = (r.left + (i + 0.5) / nf * r.width - fh * 0.3) + 'px'; fl.style.top = (r.bottom * 1.0 + 0.4 * vh) + 'px';
        fl.style.animationDelay = (2600 + i * 120) + 'ms';
        (deco.sprouts = deco.sprouts || []).push(fl);
      }
    }
    // Parade along the hedge: hedgehog, rabbit, fox, snail.
    var par = el('parade', '', deco), cast = [window.HedgerowArt ? HedgerowArt.icon('hedgehog', '', { frame: false }) : '', RABBIT, FOX, SNAIL, BEE];
    cast.forEach(function (c, k) { if (!c) return; var m = el('marcher m' + k, '<div class="mb">' + c + '</div>', par); m.style.left = (-k * 17) + 'vh'; m.firstChild.style.animationDelay = (k * 110) + 'ms'; });
  }

  function onResize() { W = innerWidth; H = innerHeight; vh = H / 100; obsAt = 0; }

  function init(opts) {
    opts = opts || {};
    phone = !!opts.phone;
    BIG = phone ? 1 : 1.8;
    if (opts.obstacles) obstacleSel = opts.obstacles;
    sky = document.createElement('div'); sky.className = 'amb-sky'; sky.setAttribute('aria-hidden', 'true');
    back = document.createElement('div'); back.className = 'amb-back'; back.setAttribute('aria-hidden', 'true');
    top = document.createElement('div'); top.className = 'amb-top'; top.setAttribute('aria-hidden', 'true');
    fore = document.createElement('div'); fore.className = 'amb-fore'; fore.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(fore, document.body.firstChild);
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
    gust: gust, transition: transition, wake: function () { critters.forEach(function (c) { if (c.kind === 'peek' || c.kind === 'bird') c.wait = 0; }); }, stats: function () { return { mode: mode, tier: tier, measured: measured, critters: critters.length, particles: particles.length, idle: idleActive, quiet: quiet }; },
    topLayer: function () { return top; }, budget: budget
  };
})();

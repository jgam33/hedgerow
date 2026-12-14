/* Hedgerow — TV host. Owns the room (Phase 1 networking) and the authoritative game.
 * Phones send intents only (pick / unpick / lock / commands); the TV validates them
 * with rules.js and sends each phone its own private view. */
(function () {
  var H = HEDGEROW, G = HedgerowRules, A = HedgerowArt;
  var P = H.params();
  var DEV = P.dev === '1';
  var SAVE_PREFIX = 'hedgerow.game.';
  var $ = function (id) { return document.getElementById(id); };
  A.inject();

  // =====================================================================
  // Room state — persisted to localStorage so a TV refresh resumes mid-game
  // =====================================================================
  function freshRoom(code) {
    return { v: 2, code: code, phase: 'lobby', players: [], hostKey: null,
             howtoSeen: false, howtoStep: 0, game: null, savedAt: 0 };
  }
  function loadSaved(code) {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_PREFIX + code) || 'null');
      if (s && s.v === 2 && Date.now() - s.savedAt < 12 * 3600 * 1000) return s;
    } catch (e) {}
    return null;
  }
  function resumableLast() {
    try {
      var c = localStorage.getItem('hedgerow.host.last');
      var s = c && loadSaved(c);
      return s && s.phase !== 'lobby' ? c : null;
    } catch (e) { return null; }
  }
  if (P['new'] === '1') {
    try { sessionStorage.removeItem('hedgerow.host.code'); localStorage.removeItem('hedgerow.host.last'); } catch (e) {}
  }
  var forcedCode = H.normalizeCode(P.room);
  var code = forcedCode.length === 4 ? forcedCode
           : (sessionStorage.getItem('hedgerow.host.code') || resumableLast() || H.randomCode());
  var S = (P['new'] === '1' ? null : loadSaved(code)) || freshRoom(code);
  S.code = code;

  function save() {
    S.savedAt = Date.now();
    try {
      localStorage.setItem(SAVE_PREFIX + S.code, JSON.stringify(S));
      localStorage.setItem('hedgerow.host.last', S.code);
    } catch (e) {}
  }

  // Live (not persisted) connection info per player key.
  var live = {};        // key -> { conn, lastSeen, waves }
  var peer = null, idRetries = 0;

  function phase() { return S.phase === 'game' && S.game ? S.game.phase : S.phase; }
  function findP(key) { for (var i = 0; i < S.players.length; i++) if (S.players[i].key === key) return S.players[i]; return null; }
  function isHere(p) {
    if (p.bot) return true;
    var l = live[p.key];
    return !!(l && l.conn && l.conn.open && Date.now() - l.lastSeen < H.AWAY_MS);
  }
  function hereCount() { return S.players.filter(isHere).length; }
  function humans() { return S.players.filter(function (p) { return !p.bot; }); }
  function nextColor() {
    var used = S.players.map(function (p) { return p.color; });
    for (var i = 0; i < H.COLORS.length; i++) if (used.indexOf(H.COLORS[i]) < 0) return H.COLORS[i];
    return H.COLORS[0];
  }
  function ensureHost() {
    if (S.hostKey && findP(S.hostKey) && !findP(S.hostKey).bot) return;
    var h = humans()[0];
    S.hostKey = h ? h.key : null;
  }

  // =====================================================================
  // Networking (Phase 1, extended with game messages)
  // =====================================================================
  function setNet(state, text) { if (!$('netDot')) return; $('netDot').className = 'status-dot ' + state; $('netText').textContent = text; }

  function openRoom() {
    if (peer) { try { peer.destroy(); } catch (e) {} }
    setNet('warn', 'Opening room ' + code + '…');
    peer = new Peer(H.peerIdFor(code), { debug: 1 });
    peer.on('open', function () {
      idRetries = 0;
      sessionStorage.setItem('hedgerow.host.code', code);
      showJoinInfo();
      setNet('ok', 'Room open');
    });
    peer.on('connection', function (conn) {
      conn.on('data', function (msg) { onMessage(conn, msg); });
      conn.on('close', function () { markAway(conn); });
      conn.on('error', function () { markAway(conn); });
    });
    peer.on('disconnected', function () {
      setNet('warn', 'Reconnecting to server…');
      setTimeout(function () { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500);
    });
    peer.on('error', function (err) {
      if (err.type === 'unavailable-id') {
        idRetries++;
        // After a TV refresh the old ID can linger a few seconds. Mid-game we keep trying the
        // same code (phones are already pointed at it) instead of picking a new one.
        if (forcedCode || S.phase !== 'lobby' || idRetries < 4) {
          setNet('warn', 'Room ' + code + ' still closing, retrying…');
          setTimeout(openRoom, 2500);
        } else {
          code = H.randomCode(); S.code = code; idRetries = 0; save(); openRoom();
        }
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].indexOf(err.type) >= 0) {
        setNet('bad', 'Server unreachable, retrying…');
        setTimeout(openRoom, 3000);
      } else if (err.type === 'browser-incompatible') {
        setNet('bad', 'This browser has no WebRTC support');
      } else {
        console.warn('peer error', err.type, err);
      }
    });
  }

  function joinUrl() {
    var base = location.href.split('?')[0].split('#')[0].replace(/[^\/]*$/, '');
    return base + 'play.html?room=' + code;
  }
  function showJoinInfo() {
    $('code').textContent = code;
    $('roomTag').textContent = 'Room ' + code;
    var url = joinUrl();
    $('url').textContent = url.replace(/^https?:\/\//, '');
    var qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  function send(conn, msg) { try { if (conn && conn.open) conn.send(msg); } catch (e) {} }
  function sendTo(key, msg) { if (live[key]) send(live[key].conn, msg); }
  function keyForConn(conn) { for (var k in live) if (live[k].conn === conn) return k; return null; }

  function markAway(conn) {
    var k = keyForConn(conn);
    if (k) { live[k].lastSeen = 0; render(); }
  }

  function onMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    var key = keyForConn(conn);
    if (key) live[key].lastSeen = Date.now();
    switch (msg.t) {
      case 'hello': return onHello(conn, msg);
      case 'ping': return send(conn, { t: 'pong', ts: msg.ts });
    }
    if (!key) return;   // everything else needs a joined player
    switch (msg.t) {
      case 'wave': return onWave(key);
      case 'pick': case 'unpick': case 'lock': return onIntent(key, msg);
      case 'cmd': if (key === S.hostKey) onCommand(msg.c); return;
      case 'bye': return onBye(key);
    }
  }

  function onHello(conn, msg) {
    var name = H.cleanName(msg.name);
    if (!name) return;
    var key = H.nameKey(name);
    var p = findP(key);
    if (p && p.bot) { send(conn, { t: 'nametaken' }); return; }
    if (!p) {
      if (S.phase !== 'lobby') {
        // Mid-game, only existing players can (re)join by name.
        send(conn, { t: 'busy', names: humans().map(function (h) { return h.name; }) });
        setTimeout(function () { try { conn.close(); } catch (e) {} }, 800);
        return;
      }
      if (S.players.length >= H.MAX_PLAYERS) {
        // Full: reuse the seat of a human who has been away longest, if any.
        var away = humans().filter(function (x) { return !isHere(x); })
          .sort(function (a, b) { return (live[a.key] ? live[a.key].lastSeen : 0) - (live[b.key] ? live[b.key].lastSeen : 0); })[0];
        if (!away) {
          send(conn, { t: 'full' });
          setTimeout(function () { try { conn.close(); } catch (e) {} }, 800);
          return;
        }
        S.players.splice(S.players.indexOf(away), 1);
        delete live[away.key];
      }
      p = { key: key, name: name, color: nextColor(), bot: null };
      S.players.push(p);
      HSound.play('join');
    }
    // Rejoin by name (phone refreshed / Wi-Fi dropped): swap in the new link.
    var old = live[key];
    if (old && old.conn && old.conn !== conn) { try { old.conn.close(); } catch (e) {} }
    live[key] = { conn: conn, lastSeen: Date.now(), waves: old ? old.waves : 0 };
    ensureHost();
    send(conn, { t: 'welcome', name: p.name, color: p.color, code: code });
    changed();
  }

  function onBye(key) {
    var l = live[key];
    if (l) { try { l.conn.close(); } catch (e) {} delete live[key]; }
    if (S.phase === 'lobby') {
      var p = findP(key);
      if (p) S.players.splice(S.players.indexOf(p), 1);
      ensureHost();
    }
    changed();
  }

  function onWave(key) {
    if (S.phase !== 'lobby') return;
    live[key].waves = (live[key].waves || 0) + 1;
    HSound.play('wave');
    render();
    var idx = S.players.indexOf(findP(key));
    var el = slotEls[idx] && slotEls[idx].querySelector('.pname');
    if (el) { el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing'); }
  }

  // =====================================================================
  // Game intents & flow (host authoritative)
  // =====================================================================
  function onIntent(key, msg) {
    var g = S.game;
    if (S.phase !== 'game' || !g) return;
    var err;
    if (msg.t === 'pick') err = G.setPick(g, key, msg.cardId, msg.plot);
    else if (msg.t === 'unpick') err = G.clearPick(g, key);
    else { err = G.lockIn(g, key); if (!err) HSound.play('lock'); }
    if (err) sendTo(key, { t: 'nack', err: err });
    changed();
    if (msg.t === 'lock') maybeReveal();
  }

  function onCommand(c) {
    var ph = phase();
    if (c === 'skip' && ph === 'howto') return secondaryAction();
    if ((c === 'start' && ph === 'lobby') || (c === 'next' && (ph === 'howto' || ph === 'seasonEnd')) || (c === 'rematch' && ph === 'final')) {
      primaryAction();
    }
  }

  function primaryAction() {
    var ph = phase();
    if (ph === 'lobby') return startPressed();
    if (ph === 'howto') return howtoNext();
    if (ph === 'seasonEnd') return nextSeason();
    if (ph === 'final') return startGame();
  }
  function secondaryAction() {
    if (phase() === 'howto') { S.howtoSeen = true; startGame(); }
  }

  function startPressed() {
    if (hereCount() < H.MIN_PLAYERS) { nudge($('btnPrimary')); HSound.play('nope'); return; }
    if (!S.howtoSeen) { S.phase = 'howto'; S.howtoStep = 0; changed(); return; }
    startGame();
  }
  function howtoNext() {
    S.howtoStep++;
    if (S.howtoStep >= 3) { S.howtoSeen = true; startGame(); return; }
    changed();
  }
  function startGame() {
    S.game = G.newGame(S.players.map(function (p) { return { key: p.key, name: p.name, color: p.color, bot: p.bot }; }));
    S.phase = 'game';
    resetGameView();
    changed();
    scheduleBots();
  }
  function nextSeason() {
    G.nextSeason(S.game);
    if (S.game.phase === 'final') HSound.play('win'); else HSound.play('season');
    changed();
    scheduleBots();
  }

  var revealTimer = null;
  function revealDuration() { return 1100 + 350 * (S.game.players.length - 1) + 1900 + COMBO_MS; }
  var COMBO_MS = 650;   // extra time for combo trails before the "+N" pops
  function maybeReveal() {
    var g = S.game;
    if (!g || !G.allLocked(g)) return;
    G.revealRound(g);
    HSound.play('reveal');
    changed();
    clearTimeout(revealTimer);
    revealTimer = setTimeout(finishReveal, revealDuration());
  }
  function finishReveal() {
    var g = S.game;
    if (!g || g.phase !== 'reveal') return;
    G.afterReveal(g);
    if (g.phase === 'seasonEnd') HSound.play('season');
    changed();
    scheduleBots();
  }

  // Bots (dev mode): pick after a short "thinking" pause. This is presentation only;
  // humans are never timed.
  var botTimers = {};
  function scheduleBots() {
    var g = S.game;
    if (!g || g.phase !== 'picking') return;
    g.players.forEach(function (gp) {
      if (!gp.bot || gp.locked || botTimers[gp.key]) return;
      botTimers[gp.key] = setTimeout(function () {
        delete botTimers[gp.key];
        if (S.game !== g || g.phase !== 'picking' || gp.locked) return;
        var c = G.botChoose(g, gp.key, gp.bot);
        G.setPick(g, gp.key, c.cardId, c.plot);
        G.lockIn(g, gp.key);
        changed();
        maybeReveal();
      }, 700 + Math.random() * 1300);
    });
  }

  // =====================================================================
  // Phone views — each phone only ever sees its own hand and pick
  // =====================================================================
  function viewFor(key) {
    var ph = phase(), g = S.game, me = findP(key);
    var v = {
      t: 'state', phase: ph, code: code, isHost: key === S.hostKey,
      hostName: S.hostKey && findP(S.hostKey) ? findP(S.hostKey).name : '',
      me: me ? { name: me.name, color: me.color } : null,
      howtoStep: S.howtoStep,
      canStart: hereCount() >= H.MIN_PLAYERS,
      players: S.players.map(function (p) {
        var gp = g && S.phase === 'game' ? G.findPlayer(g, p.key) : null;
        return { name: p.name, color: p.color, bot: !!p.bot, here: isHere(p), host: p.key === S.hostKey,
                 locked: gp ? gp.locked : false, score: gp ? G.totalScore(gp) : 0 };
      })
    };
    if (g && S.phase === 'game') {
      var gp = G.findPlayer(g, key);
      if (!gp) return v;
      v.season = g.season; v.round = g.round;
      v.goal = G.goalInfo(g.goals[g.season]);
      v.twoPlayer = g.players.length < 3;
      v.hand = gp.hand; v.garden = gp.garden; v.pick = gp.pick; v.locked = gp.locked;
      v.score = G.totalScore(gp); v.goalPts = gp.goalPts;
      v.waitingFor = g.players.filter(function (o) { return o.key !== key && !o.locked; }).map(function (o) { return o.name; });
      if (g.phase === 'reveal') {
        var mine = g.reveal.items.filter(function (it) { return it.key === key; })[0];
        v.reveal = mine ? { gain: mine.gain, card: mine.card } : null;
      }
      if (g.phase === 'seasonEnd' || g.phase === 'final') {
        var idx = g.players.indexOf(gp);
        var res = g.seasonResults[g.seasonResults.length - 1];
        var goal = G.goalInfo(res.goal);
        v.seasonResult = {
          season: res.season, goalName: goal.name, goalText: goal.text, myGoal: res.points[idx],
          winners: g.players.filter(function (o, i) { return res.points[i] === goal.first; }).map(function (o) { return o.name; }),
          garden: res.garden[idx], total: res.totals[idx]
        };
      }
      if (g.phase === 'final') {
        var f = g.final, i2 = g.players.indexOf(gp);
        v.final = { rank: f.ranks[i2], total: f.totals[i2], line: f.lines[i2], won: f.winners.indexOf(i2) >= 0,
                    winners: f.winners.map(function (i) { return g.players[i].name; }),
                    garden: f.breakdown[i2].garden, goals: f.breakdown[i2].goals };
      }
    }
    return v;
  }
  function broadcast() {
    Object.keys(live).forEach(function (k) { send(live[k].conn, viewFor(k)); });
  }
  function changed() { save(); broadcast(); render(); }

  // =====================================================================
  // TV rendering
  // =====================================================================
  var slotEls = [];
  (function buildSlots() {
    for (var i = 0; i < H.MAX_PLAYERS; i++) {
      var el = document.createElement('div');
      el.className = 'slot';
      el.innerHTML = '<span class="leaf"></span><span class="crown"></span><span class="empty">Open seat</span>' +
                     '<span class="pname"></span><span class="meta"></span>';
      $('slots').appendChild(el);
      slotEls.push(el);
    }
  })();

  function render() {
    var ph = phase();
    $('lobby').classList.toggle('hidden', ph !== 'lobby');
    $('howto').classList.toggle('hidden', ph !== 'howto');
    $('game').classList.toggle('hidden', S.phase !== 'game');
    if (ph === 'lobby') { renderLobby(); sceneOutsideGame(); }
    else if (ph === 'howto') { renderHowto(); sceneOutsideGame(); }
    else renderGame();
    renderFooter();
  }

  function renderLobby() {
    for (var i = 0; i < slotEls.length; i++) {
      var el = slotEls[i], p = S.players[i], nameEl = el.querySelector('.pname');
      if (p) {
        var here = isHere(p), l = live[p.key];
        el.className = 'slot filled' + (here ? '' : ' away');
        el.querySelector('.empty').style.display = 'none';
        el.querySelector('.leaf').style.background = p.color;
        el.querySelector('.crown').textContent = p.key === S.hostKey ? 'HOST' : '';
        nameEl.textContent = p.name;
        nameEl.style.color = p.color;
        el.querySelector('.meta').textContent = p.bot ? 'Bot · ' + p.bot
          : !here ? 'Reconnecting…'
          : l && l.waves ? l.waves + (l.waves === 1 ? ' wave' : ' waves') : 'Joined';
      } else {
        el.className = 'slot';
        el.querySelector('.empty').style.display = '';
        el.querySelector('.leaf').style.background = 'transparent';
        el.querySelector('.crown').textContent = '';
        nameEl.textContent = '';
        el.querySelector('.meta').textContent = '';
      }
    }
    var n = hereCount();
    $('lobbyTitle').textContent = n === 0 ? 'Waiting for players' : n + ' of ' + H.MAX_PLAYERS + ' players here';
    var host = S.hostKey && findP(S.hostKey);
    $('hostNote').textContent = host ? host.name + '’s phone can start the game too.' : 'The first player to join can start from their phone.';
    $('devBots').classList.toggle('hidden', !DEV);
  }

  // ---------- how to play ----------
  var PANELS = [
    { title: 'Pick a card and a plot',
      text: ['Each season you’re dealt 5 cards.', 'Choose one card and an empty plot, then Lock In. Change your mind as often as you like until then — there are no timers.'],
      pic: function () {
        return '<div class="phone"><div class="mini"></div><div class="mini sel">' + A.icon('beehive') + '</div><div class="mini"></div><div class="mini"></div></div>' +
          '<div class="arrow" style="left:15vw;top:13vh">→</div>' +
          '<div class="miniplot"><div class="glow">' + A.icon('beehive') + '</div><div>' + '</div><div>' + A.icon('rose') + '</div><div></div></div>';
      } },
    { title: 'Reveal, then pass left',
      text: ['When everyone’s locked in, all picks flip onto the TV at once.', 'Then hands pass to the left. 4 picks a season, 3 seasons, 12 plots.'],
      pic: function () {
        return '<div class="hand" style="left:8vw;top:1vh">Fern</div><div class="hand" style="left:16vw;top:15vh">Moss</div>' +
          '<div class="hand" style="left:8vw;top:29vh">Wren</div><div class="hand" style="left:0;top:15vh">Ivy</div>' +
          '<div class="arrow" style="left:15vw;top:5vh">↘</div><div class="arrow" style="left:15vw;top:26vh">↙</div>' +
          '<div class="arrow" style="left:2vw;top:26vh">↖</div><div class="arrow" style="left:2vw;top:5vh">↗</div>';
      } },
    { title: 'Grow combos, win ribbons',
      text: ['Every card has one simple rule — your phone shows what each plot would score.', 'Each season has a goal on the TV. Best garden wins a ribbon!'],
      pic: function () {
        return '<div class="bigicon" style="left:7vw;top:12vh">' + A.icon('beehive') + '</div>' +
          '<div class="bigicon" style="left:0;top:2vh;width:7vw;height:7vw">' + A.icon('buttercup') + '</div>' +
          '<div class="bigicon" style="left:17vw;top:24vh;width:7vw;height:7vw">' + A.icon('lavender') + '</div>' +
          '<div class="plus" style="left:7vw;top:3vh">+2</div><div class="plus" style="left:16vw;top:18vh">+2</div>' +
          '<div class="bigicon" style="left:17vw;top:0;width:8vw;height:8vw">' + A.icon('ribbon') + '</div>';
      } }
  ];
  var panelsBuilt = false;
  function renderHowto() {
    if (!panelsBuilt) {
      $('panels').innerHTML = PANELS.map(function (p, i) {
        return '<div class="panel" data-i="' + i + '"><div class="pic">' + p.pic() + '</div><div><span class="num">' + (i + 1) + '</span>' +
          '<h3>' + p.title + '</h3>' + p.text.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div></div>';
      }).join('');
      $('howtoDots').innerHTML = '<span></span><span></span><span></span>';
      panelsBuilt = true;
    }
    var panels = $('panels').children, dots = $('howtoDots').children;
    for (var i = 0; i < panels.length; i++) {
      panels[i].classList.toggle('on', i === S.howtoStep);
      dots[i].classList.toggle('on', i === S.howtoStep);
    }
  }

  // ---------- game board ----------
  var gv = null;   // per-game view cache: built DOM + what has been animated already
  function resetGameView() { gv = null; }

  function buildGardens() {
    var g = S.game;
    $('gardens').innerHTML = g.players.map(function (p, i) {
      var cells = '';
      for (var k = 0; k < G.PLOTS; k++) cells += '<div class="plot" data-k="' + k + '"></div>';
      return '<div class="garden" data-i="' + i + '">' +
        '<div class="ghead"><span class="leaf" style="background:' + p.color + '"></span>' +
        '<span class="gname" style="color:' + p.color + '">' + A.esc(p.name) + '</span>' +
        '<span class="ribbons"></span><span class="gscore">0</span></div>' +
        '<div class="grid">' + cells + '</div>' +
        '<div class="gstatus"></div><div class="tally hidden"></div><div class="statline hidden"></div></div>';
    }).join('');
    var gardens = $('gardens').children;
    gv = { key: g.players.map(function (p) { return p.key; }).join('|') + '#' + g.seed,
           gardens: [], rendered: [], animatedReveal: null, talliedSeason: -1, festival: false, goalId: null, scores: [] };
    for (var i = 0; i < gardens.length; i++) {
      gv.gardens.push({
        root: gardens[i], plots: gardens[i].querySelectorAll('.plot'), score: gardens[i].querySelector('.gscore'),
        status: gardens[i].querySelector('.gstatus'), tally: gardens[i].querySelector('.tally'),
        stat: gardens[i].querySelector('.statline'), ribbons: gardens[i].querySelector('.ribbons')
      });
      gv.rendered.push([]);
      gv.scores.push(null);
    }
    sizeCells();
  }

  function sizeCells() {
    if (!S.game) return;
    var n = S.game.players.length, W = window.innerWidth, Hh = window.innerHeight;
    var perGarden = (W * 0.94 - (n - 1) * W * 0.024) / n - Hh * 0.03;
    var cellW = (perGarden - 3 * Hh * 0.006) / 4;
    var cellH = (Hh * 0.88 - Hh * 0.15 - Hh * 0.20) / 3.1;
    var cell = Math.floor(Math.min(cellW, cellH, Hh * 0.17));
    document.documentElement.style.setProperty('--cell', cell + 'px');
  }
  window.addEventListener('resize', sizeCells);

  var SEASONAL_T = { strawberry: 1, sunflower: 1, pumpkin: 1 };
  function family(card) { return SEASONAL_T[card.type] ? 'seasonal' : card.type; }
  function plotHTML(card, animate) {
    var front = '<div class="face front">' + A.icon(G.artId(card)) + '</div>';
    return '<div class="pcard' + (animate ? ' arrive' : '') + '" data-f="' + family(card) + '" data-t="' + G.artId(card) + '">' + (animate ? '<div class="face back">' + A.icon('back') + '</div>' : '') + front + '</div>';
  }

  function seasonClass(s) {
    if (document.body.className !== 'season-' + s) {
      document.body.className = 'season-' + s;
      for (var i = 0; i < 3; i++) $('bg' + i).classList.toggle('on', i === s);
    }
  }

  function countUp(el, from, to, ms, delay) {
    var start = null, token = {};
    el._count = token;
    setTimeout(function () {
      function step(t) {
        if (el._count !== token) return;
        if (!start) start = t;
        var k = Math.min(1, (t - start) / ms);
        var v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
        if (String(v) !== el.textContent) { el.textContent = v; tick(); }
        if (k < 1) requestAnimationFrame(step);
        else bump(el);
      }
      requestAnimationFrame(step);
    }, delay || 0);
    // Animation frames can stall when the page isn't visible; always land on the right number.
    setTimeout(function () { if (el._count === token) el.textContent = to; }, (delay || 0) + ms + 120);
  }

  var lastTick = 0;
  function tick() { var n = performance.now(); if (n - lastTick > 70) { lastTick = n; HSound.play('tick'); } }
  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  // ---------- reveal juice ----------
  // Which cards a new placement links up with (drawn as a glowing trail with a bee).
  function comboLinks(garden, k) {
    var cell = garden[k]; if (!cell) return [];
    var t = cell.card.type, nb = G.NEIGHBORS[k], out = [];
    function typeAt(i) { return garden[i] ? garden[i].card.type : null; }
    if (t === 'beehive') nb.forEach(function (i) { if (typeAt(i) === 'flower') out.push(i); });
    else if (t === 'flower') nb.forEach(function (i) { if (typeAt(i) === 'beehive') out.push(i); });
    else if (t === 'lantern') nb.forEach(function (i) { if (garden[i]) out.push(i); });
    else if (t === 'veggie') G.veggieLines(garden).forEach(function (l) {
      if (l.len >= 2 && l.cells.indexOf(k) >= 0) l.cells.forEach(function (i) { if (i !== k && out.indexOf(i) < 0) out.push(i); });
    });
    else if (t === 'mushroom') {
      var per = G.scoreGarden(garden).per, best = -1, bi = -1;
      nb.forEach(function (i) { var tt = typeAt(i); if (tt && tt !== 'flower' && tt !== 'veggie' && tt !== 'mushroom' && per[i] > best) { best = per[i]; bi = i; } });
      if (bi >= 0 && best > 0) out.push(bi);
    }
    if (t !== 'lantern') nb.forEach(function (i) { if (typeAt(i) === 'lantern' && out.indexOf(i) < 0) out.push(i); });
    return out.slice(0, 4);
  }
  var BURST = {
    flower: ['#f2c4c6', '#f6dd84', '#c8b6e2', '#eab0b6'], seasonal: ['#a47b55', '#c49562', '#8fb47c'], veggie: ['#a47b55', '#8a6646', '#c49562'],
    beehive: ['#f6dc7a', '#fff3c4', '#f2c94c'], lantern: ['#fff3c4', '#ffe08a', '#fffbe6'], birdbath: ['#9cc6df', '#cfe6f2', '#ffffff'],
    hedgehog: ['#8fb47c', '#b5c9a3', '#e0ac4f'], mushroom: ['#9fbc86', '#d9cbb0', '#cf5f5c']
  };
  function burst(plotEl, fam) {
    var cols = BURST[fam] || BURST.flower, lite = HAmbient.stats().tier === 'lite', n = lite ? 6 : 14;
    var shape = fam === 'flower' ? 'petal' : fam === 'lantern' || fam === 'beehive' ? 'spark' : fam === 'birdbath' ? 'drop' : fam === 'hedgehog' || fam === 'mushroom' ? 'leaf' : 'dirt';
    for (var i = 0; i < n; i++) {
      var b = document.createElement('div');
      b.className = 'bit bit-' + shape;
      var a = Math.PI * (1.0 + (i / (n - 1)) * 1.0) + (Math.random() - 0.5) * 0.3, r = 0.9 + Math.random() * 0.8;
      b.style.setProperty('--bx', (Math.cos(a) * r * 100).toFixed(0) + '%');
      b.style.setProperty('--by', (Math.sin(a) * r * 100 - 10).toFixed(0) + '%');
      b.style.setProperty('--br', ((Math.random() - 0.5) * 400).toFixed(0) + 'deg');
      b.style.background = cols[i % cols.length];
      plotEl.appendChild(b);
      (function (b) { setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 900); })(b);
    }
    var ring = document.createElement('div'); ring.className = 'landring'; plotEl.appendChild(ring);
    setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 700);
    var pc = plotEl.querySelector('.pcard'); if (pc) pc.classList.add('landed');
    // Camera-style pulse on the garden being scored.
    var gd = plotEl.closest('.garden');
    if (gd) { gd.classList.remove('focus'); void gd.offsetWidth; gd.classList.add('focus'); setTimeout(function () { gd.classList.remove('focus'); }, 760); }
  }
  function comboTrail(view, k, links, gain) {
    var root = view.root, rr = root.getBoundingClientRect();
    var fx = root.querySelector('.fxlayer');
    if (!fx) { fx = document.createElement('div'); fx.className = 'fxlayer'; root.appendChild(fx); }
    function center(i) { var r = view.plots[i].getBoundingClientRect(); return { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 }; }
    var from = center(k), lite = HAmbient.stats().tier === 'lite';
    HSound.play('combo');
    links.forEach(function (i, li) {
      var to = center(i), d0 = li * 140, steps = lite ? 4 : 8;
      for (var s = 1; s <= steps; s++) {
        var t = s / (steps + 1), dot = document.createElement('div');
        dot.className = 'trail';
        dot.style.transform = 'translate3d(' + (from.x + (to.x - from.x) * t).toFixed(1) + 'px,' + (from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 22).toFixed(1) + 'px,0)';
        dot.style.animationDelay = (d0 + s * 40) + 'ms';
        fx.appendChild(dot);
      }
      var bee = document.createElement('div');
      bee.className = 'trailbee';
      bee.innerHTML = A.icon('bee');
      var mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2 - 30;
      bee.style.setProperty('--x1', from.x + 'px'); bee.style.setProperty('--y1', from.y + 'px');
      bee.style.setProperty('--xm', mx + 'px'); bee.style.setProperty('--ym', my + 'px');
      bee.style.setProperty('--x2', to.x + 'px'); bee.style.setProperty('--y2', to.y + 'px');
      bee.style.setProperty('--fl', to.x < from.x ? '-1' : '1');
      bee.style.animationDelay = d0 + 'ms';
      fx.appendChild(bee);
      var tp = view.plots[i].querySelector('.pcard');
      if (tp) setTimeout(function () { tp.classList.remove('ping'); void tp.offsetWidth; tp.classList.add('ping'); }, d0 + 420);
    });
    // Big combos (+8 or more): a swarm of bees converges on the new card.
    if (gain >= 8) {
      var nb = lite ? 3 : 8, gr = root.getBoundingClientRect();
      for (var b = 0; b < nb; b++) {
        var sb = document.createElement('div'), ang = (b / nb) * Math.PI * 2 + Math.random() * 0.5;
        var sx = from.x + Math.cos(ang) * gr.width * 0.75, sy = from.y + Math.sin(ang) * gr.height * 0.6;
        sb.className = 'trailbee swarm'; sb.innerHTML = A.icon('bee');
        sb.style.setProperty('--x1', sx + 'px'); sb.style.setProperty('--y1', sy + 'px');
        sb.style.setProperty('--xm', (sx + from.x) / 2 + (Math.random() - 0.5) * 60 + 'px'); sb.style.setProperty('--ym', (sy + from.y) / 2 - 30 + 'px');
        sb.style.setProperty('--x2', from.x + (Math.random() - 0.5) * 30 + 'px'); sb.style.setProperty('--y2', from.y + (Math.random() - 0.5) * 30 + 'px');
        sb.style.setProperty('--fl', sx > from.x ? '-1' : '1');
        sb.style.animationDelay = (b * 45) + 'ms';
        fx.appendChild(sb);
      }
    }
    setTimeout(function () { fx.innerHTML = ''; }, 1500 + links.length * 140);
  }

  function setBanner(text) {
    var b = $('banner');
    if (!text) { b.classList.add('hidden'); b.dataset.text = ''; return; }
    if (b.dataset.text !== text) {
      b.textContent = text; b.dataset.text = text;
      b.classList.remove('hidden', 'bannerin'); void b.offsetWidth; b.classList.add('bannerin');
    }
  }

  function renderGame() {
    var g = S.game;
    var key = g.players.map(function (p) { return p.key; }).join('|') + '#' + g.seed;
    if (!gv || gv.key !== key) buildGardens();
    var ph = g.phase;
    seasonClass(g.season);
    ambientScene(g);

    // Season pill + goal
    $('seasonPill').textContent = ph === 'final' ? 'Harvest Festival'
      : ph === 'seasonEnd' ? 'End of ' + G.SEASONS[g.season]
      : G.SEASONS[g.season] + ' · Pick ' + (g.round + 1) + ' of ' + G.PICKS_PER_SEASON;
    var goalId = g.goals[g.season];
    if (gv.goalId !== goalId) {
      var goal = G.goalInfo(goalId), gc = $('goalCard');
      var prize = g.players.length >= 3 ? '+' + goal.first + ' / +' + goal.second : '+' + goal.first;
      gc.innerHTML = A.icon('ribbon') + '<div><div class="gtitle">' + G.SEASONS[g.season] + ' goal: ' + goal.name + '</div>' +
        '<div class="gtext">' + goal.text + '</div></div><div class="gprize">' + prize + '</div>';
      gc.classList.remove('new'); void gc.offsetWidth; gc.classList.add('new');
      gv.goalId = goalId;
    }
    $('goalCard').classList.toggle('hidden', ph === 'final');

    // Which placements are new in this reveal (animate those once)
    var revealId = g.reveal ? g.reveal.season + '-' + g.reveal.round : null;
    var animateNow = ph === 'reveal' && gv.animatedReveal !== revealId;
    var revealItems = {};
    if (animateNow) {
      gv.animatedReveal = revealId;
      g.reveal.items.forEach(function (it, i) { revealItems[it.key] = { item: it, delay: i * 350 }; });
    }

    var lastRes = g.seasonResults[g.seasonResults.length - 1];
    var doTally = ph === 'seasonEnd' && gv.talliedSeason !== g.season;
    if (doTally) gv.talliedSeason = g.season;
    var doFestival = ph === 'final' && !gv.festival;
    if (doFestival) gv.festival = true;

    g.players.forEach(function (gp, i) {
      var view = gv.gardens[i], rendered = gv.rendered[i], p = findP(gp.key);
      var rv = revealItems[gp.key];
      for (var k = 0; k < G.PLOTS; k++) {
        var cell = gp.garden[k], id = cell ? cell.card.id : null;
        if (rendered[k] === id) continue;
        var plotEl = view.plots[k];
        var anim = rv && rv.item.plot === k;
        plotEl.className = 'plot' + (cell ? ' filled' : '') + (anim ? ' lift pending' : '');
        plotEl.innerHTML = cell ? plotHTML(cell.card, anim) : '';
        if (anim) {
          plotEl.firstChild.style.setProperty('--d', rv.delay + 'ms');
          plotEl.firstChild.style.setProperty('--ax', String((k % G.COLS < 2 ? -1 : 1) * (30 + Math.random() * 25)));
          var links = comboLinks(gp.garden, k);
          var popAt = rv.delay + 900 + (links.length ? COMBO_MS : 0);
          rv.popAt = popAt;
          var gain = rv.item.gain;
          var pop = document.createElement('div');
          // Colour and size by how big the gain is.
          pop.className = 'pop' + (gain === 0 ? ' zero' : gain < 0 ? ' neg' : gain >= 10 ? ' g-xl' : gain >= 7 ? ' g-l' : gain >= 4 ? ' g-m' : ' g-s');
          pop.textContent = (gain > 0 ? '+' : '') + gain;
          pop.style.setProperty('--d', popAt + 'ms');
          plotEl.appendChild(pop);
          (function (plotEl, pop, delay, view, k, links, fam, popAt, gain) {
            setTimeout(function () { HSound.play('land'); plotEl.classList.remove('pending'); burst(plotEl, fam); }, delay + 690);
            if (links.length) setTimeout(function () { comboTrail(view, k, links, gain); }, delay + 820);
            setTimeout(function () { HSound.play('pop'); }, popAt);
            // Settle the card into its final state even if CSS animations were paused.
            setTimeout(function () {
              var pc = plotEl.querySelector('.pcard.arrive');
              if (pc) { pc.classList.remove('arrive'); var bk = pc.querySelector('.back'); if (bk) bk.parentNode.removeChild(bk); }
            }, delay + 1150);
            setTimeout(function () { plotEl.classList.remove('lift'); if (pop.parentNode) pop.parentNode.removeChild(pop); }, popAt + 1600);
          })(plotEl, pop, rv.delay, view, k, links, family(cell.card), popAt, gain);
        }
        rendered[k] = id;
      }

      // Score in the header
      var total = G.totalScore(gp);
      if (ph === 'reveal' && rv) {
        var prev = gv.scores[i] == null ? total - rv.item.gain : gv.scores[i];
        countUp(view.score, prev, total, 500, (rv.popAt || rv.delay + 900) + 50);
      } else if (ph === 'seasonEnd' && doTally) {
        var before = lastRes.garden[i] + gp.goalPts.reduce(function (a, b) { return a + b; }, 0) - gp.goalPts[g.season];
        countUp(view.score, before, total, 900, 800);
      } else if (ph === 'final' && doFestival) {
        countUp(view.score, 0, total, 1800, 300);
      } else if (ph === 'picking') {
        // Reveal / tally / festival scores are set by their count-up animations.
        view.score._count = null;
        view.score.textContent = total;
      }
      gv.scores[i] = total;

      // Ribbons won so far
      var ribbons = '';
      g.seasonResults.forEach(function (r) { if (r.points[i] > 0) ribbons += A.icon('ribbon'); });
      if (view.ribbons.dataset.n !== String(ribbons.length)) { view.ribbons.innerHTML = ribbons; view.ribbons.dataset.n = String(ribbons.length); }

      // Status line: who is still choosing (never what they picked)
      var st = view.status, here = p ? isHere(p) : true;
      view.tally.classList.toggle('hidden', ph !== 'seasonEnd');
      st.classList.toggle('hidden', ph === 'seasonEnd' || ph === 'final');
      view.stat.classList.toggle('hidden', ph !== 'final');
      if (ph === 'picking') {
        if (gp.locked) { st.className = 'gstatus ready'; st.textContent = 'Ready ✓'; }
        else if (!here) { st.className = 'gstatus missing'; st.textContent = 'Missing — rejoin with code ' + code; }
        else { st.className = 'gstatus'; st.innerHTML = 'Choosing<span class="dotty">…</span>'; }
      } else if (ph === 'reveal') {
        st.className = 'gstatus'; st.textContent = '';
      }

      // Season end tally + goal ribbon
      if (ph === 'seasonEnd' && doTally) {
        var gpts = lastRes.points[i];
        view.tally.innerHTML = 'Garden <b>' + lastRes.garden[i] + '</b>' + (gpts ? ' · Goal <b>+' + gpts + '</b>' : '');
        var old = view.root.querySelector('.ribbonwin'); if (old) old.parentNode.removeChild(old);
        if (gpts > 0) {
          var rb = document.createElement('div'); rb.className = 'ribbonwin'; rb.innerHTML = A.icon('ribbon');
          view.root.appendChild(rb);
        }
      }
      if (ph !== 'seasonEnd') { var rw = view.root.querySelector('.ribbonwin'); if (rw) rw.parentNode.removeChild(rw); }

      // Harvest Festival
      if (ph === 'final' && doFestival) {
        var f = g.final, won = f.winners.indexOf(i) >= 0;
        view.root.classList.toggle('winner', won);
        view.stat.innerHTML = '<span class="rank">' + ordinal(f.ranks[i]) + '</span>' + A.esc(f.lines[i]);
        if (won) { var ro = document.createElement('div'); ro.className = 'rosette'; ro.innerHTML = A.icon('rosette'); view.root.appendChild(ro); }
      }
      if (ph !== 'final') {
        view.root.classList.remove('winner');
        var rs = view.root.querySelector('.rosette'); if (rs) rs.parentNode.removeChild(rs);
      }
    });
    $('gardens').classList.toggle('festival', ph === 'final');

    // Banner
    if (ph === 'reveal') setBanner('Everyone’s in — here they come!');
    else if (ph === 'seasonEnd') {
      var gi = G.goalInfo(lastRes.goal);
      var winners = g.players.filter(function (o, i) { return lastRes.points[i] === gi.first; }).map(function (o) { return o.name; });
      setBanner('End of ' + G.SEASONS[g.season] + ' · ' + gi.name + ' ribbon: ' + (winners.length ? listNames(winners) : 'nobody this time'));
    } else if (ph === 'final') {
      var w = g.final.winners.map(function (i) { return g.players[i].name; });
      setBanner('Harvest Festival · ' + listNames(w) + (w.length > 1 ? ' tie for the win!' : ' wins!'));
    } else {
      var missing = g.players.filter(function (gp) { var p = findP(gp.key); return p && !isHere(p) && !gp.locked; }).map(function (gp) { return gp.name; });
      setBanner(missing.length ? 'Waiting for ' + listNames(missing) + ' to reconnect…' : '');
    }
  }

  // Ambient life follows the game: season particles, a slow daylight shift,
  // and quiet while reveals / tallies / the festival count-up play.
  var ambSeen = { season: -1, phase: null, reveal: null };
  function ambientScene(g) {
    var ph = g.phase;
    if (ambSeen.season !== g.season) {
      // Leaving a season: a ~2 s full-screen scene (blossom storm after Spring, sunflower wave after Summer).
      if (ambSeen.season >= 0 && g.season !== ambSeen.season) { HAmbient.transition(g.season === 1 ? 'storm' : 'sunflowers'); HSound.play('rustle'); }
      HSound.setSeason(g.season);
      ambSeen.season = g.season;
      HAmbient.setSeason(g.season);
    }
    // Each season runs morning → midday → golden hour → dusk, then resets.
    HAmbient.setDaylight(ph === 'final' || ph === 'seasonEnd' ? 1 : Math.min(g.round, G.PICKS_PER_SEASON - 1) / (G.PICKS_PER_SEASON - 1) * 0.9);
    var rid = g.reveal ? g.reveal.season + '-' + g.reveal.round : null;
    if (ph === 'reveal' && ambSeen.reveal !== rid) { ambSeen.reveal = rid; HAmbient.setQuiet(true, revealDuration()); }
    if (ph !== ambSeen.phase) {
      if (ph === 'seasonEnd') HAmbient.setQuiet(true, 2600);
      if (ph === 'final') HAmbient.setQuiet(true, 4600);
      if (ph === 'picking') HAmbient.setQuiet(false);
      ambSeen.phase = ph;
    }
    var win = ph === 'final' && g.final ? gv.gardens[g.final.winners[0]].root : null;
    if (!!win !== !!ambSeen.win) {
      ambSeen.win = win;
      if (win) {
        // Autumn ends with a leaf tornado, then the festival sweeps in.
        HAmbient.transition('tornado'); HSound.play('rustle');
        setTimeout(function () { if (ambSeen.win === win) HAmbient.setFestival(true, win); }, 1500);
        setTimeout(function () { HSound.play('twinkle'); }, 2700);
      } else HAmbient.setFestival(false);
    }
  }
  function sceneOutsideGame() {
    if (ambSeen.phase === 'outside') return;
    ambSeen = { season: -1, phase: 'outside', reveal: null };
    HAmbient.setQuiet(false); HAmbient.setFestival(false); HAmbient.setSeason(0); HAmbient.setDaylight(0.2);
  }

  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function listNames(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  // ---------- footer / remote ----------
  function renderFooter() {
    var ph = phase(), pb = $('btnPrimary'), sb = $('btnSecondary'), hint = '';
    var label = null, dim = false, secondary = null;
    if (ph === 'lobby') {
      label = 'Start'; dim = hereCount() < H.MIN_PLAYERS;
      hint = dim ? 'Need at least ' + H.MIN_PLAYERS + ' players' : 'Press OK to start';
    } else if (ph === 'howto') {
      label = S.howtoStep >= 2 ? 'Let’s play!' : 'Next'; secondary = 'Skip';
      hint = 'Press OK to continue';
    } else if (ph === 'picking') {
      var waiting = S.game.players.filter(function (p) { return !p.locked; }).map(function (p) { return p.name; });
      hint = waiting.length ? 'Waiting for ' + listNames(waiting) + '…' : '';
    } else if (ph === 'reveal') {
      hint = 'Planting…';
    } else if (ph === 'seasonEnd') {
      label = S.game.season < 2 ? 'Next season: ' + G.SEASONS[S.game.season + 1] : 'Harvest Festival';
      hint = 'Press OK when ready';
    } else if (ph === 'final') {
      label = 'Rematch'; hint = 'Same players, new garden';
    }
    $('hint').textContent = hint;
    pb.classList.toggle('hidden', !label);
    if (label) pb.textContent = label;
    pb.classList.toggle('dim', dim);
    sb.classList.toggle('hidden', !secondary);
    if (secondary) sb.textContent = secondary;
    $('btnMute').classList.toggle('muted', HSound.isMuted());
    $('btnFx').textContent = '✦ ' + HAmbient.label();
    refocus();
  }

  function visibleButtons() {
    return [$('btnPrimary'), $('btnSecondary'), $('btnFx'), $('btnMute')].filter(function (b) { return !b.classList.contains('hidden'); });
  }
  function refocus() {
    var vis = visibleButtons();
    if (vis.indexOf(document.activeElement) >= 0 && document.activeElement !== $('btnMute') && document.activeElement !== $('btnFx')) return;
    if (!$('btnPrimary').classList.contains('hidden')) $('btnPrimary').focus();
    else if (document.activeElement !== $('btnMute') && document.activeElement !== $('btnFx')) $('btnMute').focus();
  }
  function nudge(el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }

  $('btnPrimary').addEventListener('click', function () { HSound.unlock(); HSound.startAmbient(); primaryAction(); });
  $('btnSecondary').addEventListener('click', function () { secondaryAction(); });
  $('btnFx').addEventListener('click', function () { HAmbient.cycleMode(); renderFooter(); });
  window.HAmbientChanged = renderFooter;
  $('btnMute').addEventListener('click', function () { HSound.unlock(); HSound.toggle(); HSound.startAmbient(); renderFooter(); });

  document.addEventListener('keydown', function (e) {
    HSound.unlock();
    var vis = visibleButtons(), i = vis.indexOf(document.activeElement);
    if (e.keyCode === 37 || e.keyCode === 39) {          // d-pad left / right
      e.preventDefault();
      var next = vis[(Math.max(i, 0) + (e.keyCode === 39 ? 1 : vis.length - 1)) % vis.length];
      if (next) next.focus();
      return;
    }
    if (e.keyCode === 23) { e.preventDefault(); if (vis[i]) vis[i].click(); return; }   // DPAD_CENTER
    if (e.keyCode === 13 && i < 0) { e.preventDefault(); refocus(); primaryAction(); }
  });
  window.addEventListener('load', refocus);
  setTimeout(refocus, 500);

  // Dev-mode bots
  var BOT_NAMES = ['Moss', 'Wren', 'Clover', 'Juniper'];
  function addBot(strategy) {
    if (S.phase !== 'lobby' || S.players.length >= H.MAX_PLAYERS) return;
    var base = BOT_NAMES.filter(function (n) { return !findP(H.nameKey(n + ' bot')); })[0] || 'Bot';
    S.players.push({ key: H.nameKey(base + ' bot'), name: base + ' bot', color: nextColor(), bot: strategy });
    changed();
  }
  $('addRandom').addEventListener('click', function () { addBot('random'); });
  $('addGreedy').addEventListener('click', function () { addBot('greedy'); });
  $('clearBots').addEventListener('click', function () {
    S.players = S.players.filter(function (p) { return !p.bot; });
    changed();
  });
  (P.bots || '').split(',').forEach(function (b) { if (b === 'random' || b === 'greedy') addBot(b); });

  // Re-evaluate "here / missing" once a second.
  var lastSig = '';
  setInterval(function () {
    var sig = S.players.map(isHere).join();
    if (sig !== lastSig) { lastSig = sig; render(); broadcast(); }
  }, 1000);

  window.addEventListener('beforeunload', function () { save(); if (peer) peer.destroy(); });

  // Resume after a TV refresh
  if (S.phase === 'game' && S.game) {
    if (S.game.phase === 'reveal') revealTimer = setTimeout(finishReveal, 1500);
    else scheduleBots();
  }

  // Expose a tiny handle for dev-mode testing (read-only use).
  window.HEDGEROW_HOST = { state: function () { return S; }, primary: primaryAction, render: render };

  HAmbient.init();
  render();
  openRoom();
})();

/* Hedgerow — phone controller. Sends intents only; the TV decides.
 * Networking (join, auto-rejoin, heartbeat) is the Phase 1 code, extended with game views. */
(function () {
  var H = HEDGEROW, G = HedgerowRules, A = HedgerowArt;
  var P = H.params();
  // `slot` keeps dev-mode iframes (which share sessionStorage) from overwriting each other.
  var STORE = 'hedgerow.player' + (P.slot ? '.' + P.slot : '');
  var $ = function (id) { return document.getElementById(id); };
  A.inject();
  Array.prototype.forEach.call(document.querySelectorAll('.wcritter'), function (el) { el.innerHTML = A.icon('hedgehog', '', { frame: false }); });
  Array.prototype.forEach.call(document.querySelectorAll('.wbee'), function (el) { el.innerHTML = A.icon('bee'); });
  Array.prototype.forEach.call(document.querySelectorAll('.wfly'), function (el) { el.innerHTML = A.icon('butterfly'); });
  HAmbient.init({ phone: true, obstacles: '.pgrid, .hand, .rulebox, .goalchip, .primary, .secondary, .wave' });

  var me = null;          // { code, name }
  var peer = null, conn = null;
  var state = 'idle';     // idle | connecting | connected | full
  var lastPong = 0, retryTimer = null, retryDelay = 1000, pingTimer = null, waveSeq = 0;
  var view = null;        // latest state from the TV
  var sel = null;         // locally selected card id
  var ruleFor = null;     // card whose rule is shown

  function setStatus(cls, text) { $('dot').className = 'status-dot ' + cls; $('statusText').textContent = text; }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // ---------- screen wake lock (keeps phones awake during a game) ----------
  var wakeLock = null;
  function keepAwake() {
    if (!me || wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (wl) {
      wakeLock = wl;
      wl.addEventListener('release', function () { wakeLock = null; });
    }).catch(function () {});
  }

  // =====================================================================
  // Networking (Phase 1)
  // =====================================================================
  function hostId() { return H.peerIdFor(me.code); }
  function clearRetry() { if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; } }
  function scheduleReconnect(why) {
    if (!me || state === 'full') return;
    clearRetry();
    state = 'connecting';
    setStatus('warn', (why || 'Reconnecting') + '…');
    render();
    retryTimer = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 1.6, 5000);
  }

  function connect() {
    clearRetry();
    if (!me) return;
    state = 'connecting';
    setStatus('warn', 'Connecting to room ' + me.code + '…');
    if (!peer || peer.destroyed) {
      peer = new Peer({ debug: 1 });
      peer.on('open', openConn);
      peer.on('disconnected', function () {
        setTimeout(function () { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1000);
      });
      peer.on('error', function (err) {
        if (err.type === 'peer-unavailable') scheduleReconnect('Room ' + me.code + ' not found — is the TV on? Retrying');
        else if (err.type === 'browser-incompatible') setStatus('bad', 'This browser has no WebRTC support');
        else { try { peer.destroy(); } catch (e) {} scheduleReconnect('Network hiccup, retrying'); }
      });
    } else if (peer.open) {
      openConn();
    } else if (peer.disconnected) {
      peer.reconnect();
    }
  }

  function openConn() {
    if (conn) { try { conn.close(); } catch (e) {} }
    var c = peer.connect(hostId(), { reliable: true, serialization: 'json' });
    conn = c;
    c.on('open', function () {
      if (c !== conn) return;
      lastPong = Date.now();
      c.send({ t: 'hello', name: me.name });
    });
    c.on('data', function (msg) { if (c === conn) onMessage(msg); });
    c.on('close', function () { if (c === conn && state !== 'full') scheduleReconnect('Lost the TV, reconnecting'); });
    c.on('error', function () { if (c === conn) scheduleReconnect('Connection error, retrying'); });
  }
  function send(msg) { try { if (conn && conn.open) conn.send(msg); } catch (e) {} }

  function onMessage(msg) {
    lastPong = Date.now();
    if (msg.t === 'welcome') {
      state = 'connected';
      retryDelay = 1000;
      me.name = msg.name;
      sessionStorage.setItem(STORE, JSON.stringify(me));
      setStatus('ok', 'Connected to TV');
      keepAwake();
    } else if (msg.t === 'state') {
      var prev = view;
      view = msg;
      onNewState(prev, view);
      render();
    } else if (msg.t === 'pong') {
      if (state === 'connected') setStatus('ok', 'Connected · ' + (Date.now() - msg.ts) + ' ms');
    } else if (msg.t === 'nack') {
      HSound.play('nope');
    } else if (msg.t === 'full') {
      state = 'full'; leave('That room is full (4 players max).');
    } else if (msg.t === 'busy') {
      state = 'full';
      leave('A game is already going. To rejoin, use your name from before' + (msg.names && msg.names.length ? ': ' + msg.names.join(', ') : '.'));
    } else if (msg.t === 'nametaken') {
      state = 'full'; leave('That name is taken in this room. Try another.');
    }
  }

  function onNewState(prev, v) {
    if (v.phase !== 'picking') sel = null;
    // After a refresh or a hand pass, keep the selection only if the card is still in hand.
    if (v.phase === 'picking') {
      if (v.pick) sel = v.pick.cardId;
      if (sel && !v.hand.some(function (c) { return c.id === sel; })) sel = null;
      if (ruleFor && !v.hand.some(function (c) { return c.id === ruleFor.id; }) && !gardenHas(v, ruleFor.id)) ruleFor = null;
    }
    if (prev && prev.phase !== v.phase) {
      if (v.phase === 'reveal') { HSound.play('reveal'); vibrate(10); }
      if (v.phase === 'seasonEnd' || v.phase === 'final') HSound.play('season');
      if (v.phase === 'picking') ruleFor = null;
    }
  }
  function gardenHas(v, id) { return (v.garden || []).some(function (c) { return c && c.card.id === id; }); }

  // Heartbeat: keeps the TV's "here" indicator fresh, and notices dead links faster.
  function startPing() {
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = setInterval(function () {
      if (state !== 'connected' || !conn) return;
      if (Date.now() - lastPong > H.AWAY_MS) { scheduleReconnect('TV stopped answering, reconnecting'); return; }
      send({ t: 'ping', ts: Date.now() });
    }, H.PING_MS);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && me && state !== 'full') {
      keepAwake();
      if (!conn || !conn.open || Date.now() - lastPong > H.AWAY_MS) { retryDelay = 300; scheduleReconnect('Waking up'); }
    }
  });

  // ---------- join / leave ----------
  function join(code, name) {
    code = H.normalizeCode(code);
    name = H.cleanName(name);
    if (code.length !== 4) return showJoin('Room codes are 4 letters.');
    if (!name) return showJoin('Pick a name.');
    me = { code: code, name: name };
    sessionStorage.setItem(STORE, JSON.stringify(me));   // survives refresh → auto-rejoin
    try { localStorage.setItem('hedgerow.lastName', name); } catch (e) {}
    state = 'connecting';
    retryDelay = 1000;
    view = null;
    render();
    connect();
    startPing();
    keepAwake();
  }

  function leave(err) {
    if (state !== 'full') send({ t: 'bye' });
    sessionStorage.removeItem(STORE);
    clearRetry();
    var c = conn, pr = peer;
    conn = null; peer = null;
    setTimeout(function () { try { if (c) c.close(); } catch (e) {} try { if (pr) pr.destroy(); } catch (e) {} }, 200);
    var code = me ? me.code : '';
    me = null; view = null; sel = null;
    if (wakeLock) { try { wakeLock.release(); } catch (e) {} wakeLock = null; }
    $('codeInput').value = code;
    setStatus('', 'Not connected');
    state = 'idle';
    showJoin(err);
  }

  $('joinView').addEventListener('submit', function (e) {
    e.preventDefault();
    HSound.unlock();
    join($('codeInput').value, $('nameInput').value);
  });
  $('leaveBtn').addEventListener('click', function () {
    if (view && view.phase !== 'lobby' && !confirmLeave()) return;
    leave();
  });
  function confirmLeave() { return window.confirm('Leave the game? You can rejoin later with the same name.'); }

  // =====================================================================
  // Rendering
  // =====================================================================
  var VIEWS = ['joinView', 'lobbyView', 'howtoView', 'pickView', 'revealView', 'endView'];
  function show(id) { VIEWS.forEach(function (v) { $(v).classList.toggle('hidden', v !== id); }); }
  function showJoin(err) {
    show('joinView');
    $('joinError').textContent = err || '';
    $('pill').classList.add('hidden'); $('score').classList.add('hidden'); $('leaveBtn').classList.add('hidden');
  }

  function render() {
    $('muteBtn').classList.toggle('muted', HSound.isMuted());
    if (!me) return;
    $('leaveBtn').classList.remove('hidden');
    if (!view) {
      show('lobbyView');
      $('meName').textContent = me.name; $('meName').style.color = '';
      $('meRoom').textContent = 'Room ' + me.code;
      $('plist').innerHTML = '';
      $('waveBtn').disabled = true;
      $('lobbyHint').textContent = 'Connecting to the TV…';
      $('startBtn').classList.add('hidden');
      return;
    }
    document.body.className = 's' + (view.season || 0);
    HAmbient.setSeason(view.season || 0);
    var inGame = view.season != null;
    $('pill').classList.toggle('hidden', !inGame);
    $('score').classList.toggle('hidden', !inGame);
    if (inGame) {
      $('pill').textContent = view.phase === 'final' ? 'Harvest' : G.SEASONS[view.season] + ' · ' + Math.min(view.round + 1, 4) + '/4';
      $('score').innerHTML = '<small>score</small>' + view.score;
    }
    switch (view.phase) {
      case 'lobby': return renderLobby();
      case 'howto': return renderHowto();
      case 'picking': return renderPick();
      case 'reveal': return renderReveal();
      case 'seasonEnd': case 'final': return renderEnd();
    }
  }

  function renderLobby() {
    show('lobbyView');
    $('meName').textContent = view.me ? view.me.name : me.name;
    $('meName').style.color = view.me ? view.me.color : '';
    $('meRoom').textContent = 'Room ' + view.code + (view.isHost ? ' · you’re the host' : '');
    $('plist').innerHTML = view.players.map(function (p) {
      return '<li class="' + (p.here ? '' : 'away') + '" style="color:' + p.color + '">' + A.esc(p.name) + (p.host ? ' ★' : '') + '</li>';
    }).join('');
    $('waveBtn').disabled = state !== 'connected';
    if (view.me) $('waveBtn').style.background = view.me.color;
    $('startBtn').classList.toggle('hidden', !view.isHost);
    $('startBtn').disabled = !view.canStart;
    $('lobbyHint').textContent = view.isHost
      ? (view.canStart ? 'Everyone in? Start when you’re ready.' : 'Waiting for at least one more player…')
      : 'Waiting for ' + (view.hostName || 'the host') + ' to start…';
  }

  function renderHowto() {
    show('howtoView');
    $('howtoBtns').classList.toggle('hidden', !view.isHost);
    $('nextBtn').textContent = view.howtoStep >= 2 ? 'Let’s play!' : 'Next';
    $('howtoHint').textContent = view.isHost ? 'Step ' + (view.howtoStep + 1) + ' of 3' : (view.hostName || 'The host') + ' will move things along.';
  }

  // ---------- picking ----------
  var shownCards = null;   // garden cards already drawn, so new ones get a little planting bounce
  function findInHand(id) { for (var i = 0; i < view.hand.length; i++) if (view.hand[i].id === id) return view.hand[i]; return null; }

  function renderPick() {
    show('pickView');
    var goal = view.goal;
    $('goalChip').innerHTML = A.icon('ribbon') + '<span><b>' + A.esc(goal.name) + '</b><br>' + A.esc(goal.text) + '</span>' +
      '<span class="gp">+' + goal.first + (view.twoPlayer ? '' : ' / +' + goal.second) + '</span>';

    var selCard = sel ? findInHand(sel) : null;
    var pick = view.pick, locked = view.locked;
    var html = '', known = shownCards;
    shownCards = {};
    for (var k = 0; k < G.PLOTS; k++) {
      var cell = view.garden[k], cls = 'plot', inner = '', attrs = '';
      if (cell) {
        cls += ' filled' + (known && !known[cell.card.id] ? ' new' : '');
        shownCards[cell.card.id] = 1;
        inner = A.icon(G.artId(cell.card));
        attrs = ' data-f="' + A.family(G.artId(cell.card)) + '"'; cls += ' pcard';
      } else if (pick && pick.plot === k) {
        var pc = findInHand(pick.cardId);
        cls += ' ghost' + (locked ? ' locked' : '');
        if (pc) inner = A.icon(G.artId(pc)) + gainBadge(G.marginalGain(view.garden, pc, k, view.season));
      } else if (selCard && !locked) {
        cls += ' preview'; attrs = ' style="--i:' + k + '"';
        inner = gainBadge(G.marginalGain(view.garden, selCard, k, view.season));
      }
      html += '<button class="' + cls + '" data-k="' + k + '"' + attrs + '>' + inner + '</button>';
    }
    // Only rebuild when something changed, so running animations are not restarted.
    if (html !== lastGrid) { $('pgrid').innerHTML = html; lastGrid = html; }
    var ghost = pick ? pick.cardId + '@' + pick.plot : null;
    if (ghost && ghost !== lastGhost) juice($('pgrid').querySelector('.plot.ghost'), 'plantin');
    lastGhost = ghost;
    if (lockFx) {
      lockFx = false;
      var gp = $('pgrid').querySelector('.plot.ghost');
      if (gp) { juice(gp, 'thunk'); sparkle(gp); }
    }

    // Rule box: the selected card, or the card most recently tapped in the garden
    var rc = ruleFor || selCard;
    if (rc) {
      var info = G.cardInfo(rc);
      $('ruleBox').className = 'rulebox';
      $('ruleBox').innerHTML = '<b>' + A.esc(info.name) + '</b>' + A.esc(info.long);
    } else {
      $('ruleBox').className = 'rulebox empty';
      $('ruleBox').textContent = locked ? 'Locked in. Tap any plant to read its rule.' : 'Tap a card to see its rule, then tap an empty plot to plant it.';
    }

    $('pickControls').classList.toggle('hidden', locked);
    $('waiting').classList.toggle('hidden', !locked);
    if (locked) {
      var w = view.waitingFor;
      $('waitText').textContent = w.length ? 'Waiting for ' + listNames(w) + '…' : 'Everyone’s in!';
      return;
    }
    var hh = view.hand.map(function (c) {
      return A.cardHTML(c, { cls: (c.id === sel ? 'sel' : '') + (pick && pick.cardId === c.id ? ' picked' : '') });
    }).join('');
    if (hh !== lastHand) { $('hand').innerHTML = hh; lastHand = hh; }
    if (tapped) {
      var tc = $('hand').querySelector('.card[data-id="' + tapped.id + '"]');
      juice(tc, tapped.fresh ? 'liftin' : 'wiggle');
      tapped = null;
    }
    $('undoBtn').disabled = !pick && !sel;
    $('lockBtn').disabled = !pick;
    $('lockBtn').textContent = pick ? 'Lock In' : 'Pick a plot';
  }

  var lastGrid = null, lastHand = null, lastGhost = null, lockFx = false, tapped = null;
  function juice(el, cls) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 700);
  }
  // A ring of sparkles over a plot (drawn in a fixed overlay so re-renders don't cut it short).
  function sparkle(el) {
    var r = el.getBoundingClientRect(), box = document.createElement('div');
    box.className = 'sparkles';
    box.style.left = r.left + r.width / 2 + 'px'; box.style.top = r.top + r.height / 2 + 'px';
    for (var i = 0; i < 8; i++) {
      var s = document.createElement('i'), a = i / 8 * Math.PI * 2;
      s.style.setProperty('--sx', (Math.cos(a) * r.width * 0.75).toFixed(0) + 'px');
      s.style.setProperty('--sy', (Math.sin(a) * r.height * 0.75).toFixed(0) + 'px');
      s.style.background = ['#f6dc7a', '#fffbe6', '#f2c4c6', '#b5d3a3'][i % 4];
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 900);
  }

  function gainBadge(g) {
    if (g == null) return '';
    return '<span class="gain' + (g === 0 ? ' zero' : g < 0 ? ' neg' : '') + '">' + (g > 0 ? '+' : '') + g + '</span>';
  }
  function listNames(a) { return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  // Taps (event delegation keeps the DOM small and handlers few)
  $('hand').addEventListener('click', function (e) {
    var el = e.target.closest('.card');
    if (!el || !view || view.locked) return;
    HSound.unlock();
    tapped = { id: el.dataset.id, fresh: sel !== el.dataset.id };
    if (tapped.fresh) { HSound.play('pick'); vibrate(5); }
    sel = el.dataset.id;
    ruleFor = null;
    // Already have a plot? Swap the card in, same plot.
    if (view.pick && view.pick.cardId !== sel) sendPick(sel, view.pick.plot);
    else render();
  });
  $('pgrid').addEventListener('click', function (e) {
    var el = e.target.closest('.plot');
    if (!el || !view) return;
    var k = +el.dataset.k, cell = view.garden[k];
    if (cell) { ruleFor = cell.card; render(); return; }
    if (view.locked) return;
    if (!sel) { $('ruleBox').className = 'rulebox'; $('ruleBox').innerHTML = '<b>Choose a card first</b>Tap one of your cards below, then tap a plot.'; HSound.play('nope'); return; }
    ruleFor = null;
    sendPick(sel, k);
  });
  function sendPick(cardId, plot) {
    view.pick = { cardId: cardId, plot: plot };      // optimistic; the TV confirms
    send({ t: 'pick', cardId: cardId, plot: plot });
    HSound.play('pick'); vibrate(8);
    render();
  }
  $('undoBtn').addEventListener('click', function () {
    if (!view || view.locked) return;
    if (view.pick) send({ t: 'unpick' });
    view.pick = null; sel = null; ruleFor = null;
    render();
  });
  $('lockBtn').addEventListener('click', function () {
    if (!view || !view.pick || view.locked) return;
    view.locked = true;
    send({ t: 'lock' });
    lockFx = true;
    HSound.play('thunk'); vibrate([18, 40, 12]);
    render();
  });

  // ---------- reveal / season end / final ----------
  function renderReveal() {
    show('revealView');
    if (view.reveal) {
      $('revealCard').innerHTML = A.cardHTML(view.reveal.card, { rule: true });
      var g = view.reveal.gain;
      $('revealGain').textContent = (g > 0 ? '+' : '') + g;
    } else { $('revealCard').innerHTML = ''; $('revealGain').textContent = ''; }
  }

  function renderEnd() {
    show('endView');
    var r = view.seasonResult, f = view.final, host = view.isHost;
    if (view.phase === 'final' && f) {
      $('endIcon').innerHTML = f.won ? A.icon('rosette') : A.icon('leafmark');
      $('endTitle').textContent = f.won ? (f.winners.length > 1 ? 'A tie for first!' : 'You win the Harvest Festival!') : 'Harvest Festival';
      $('endGoal').textContent = f.won ? '' : listNames(f.winners) + (f.winners.length > 1 ? ' tie for the win' : ' wins') + ' · you came ' + ordinal(f.rank);
      $('endScore').textContent = f.total;
      $('endLine').textContent = 'Garden ' + f.garden + ' + goals ' + f.goals.reduce(function (a, b) { return a + b; }, 0) + ' · ' + f.line;
      $('endBtn').textContent = 'Rematch';
      $('endBtn').dataset.c = 'rematch';
      $('endHint').textContent = host ? 'Same players, new garden.' : 'Waiting for ' + (view.hostName || 'the host') + '…';
    } else if (r) {
      $('endIcon').innerHTML = r.myGoal > 0 ? A.icon('ribbon') : '';
      $('endTitle').textContent = 'End of ' + G.SEASONS[r.season];
      $('endGoal').textContent = r.goalName + ': ' + (r.myGoal > 0 ? 'you earned +' + r.myGoal + '!' : r.winners.length ? listNames(r.winners) + ' won the ribbon.' : 'nobody won it.');
      $('endScore').textContent = r.total;
      $('endLine').textContent = 'Garden ' + r.garden + ' · total so far';
      var last = r.season >= 2;
      $('endBtn').textContent = last ? 'Harvest Festival' : 'Next season: ' + G.SEASONS[r.season + 1];
      $('endBtn').dataset.c = 'next';
      $('endHint').textContent = host ? 'Press when everyone’s seen the TV.' : 'Waiting for ' + (view.hostName || 'the host') + '…';
    }
    $('endBtn').classList.toggle('hidden', !host);
  }
  function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }

  // ---------- host commands ----------
  function cmd(c) { HSound.unlock(); vibrate(10); send({ t: 'cmd', c: c }); }
  $('startBtn').addEventListener('click', function () { cmd('start'); });
  $('nextBtn').addEventListener('click', function () { cmd('next'); });
  $('skipBtn').addEventListener('click', function () { cmd('skip'); });
  $('endBtn').addEventListener('click', function () { cmd($('endBtn').dataset.c); });

  // ---------- wave (lobby) ----------
  var waveBtn = $('waveBtn');
  waveBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    waveBtn.classList.add('pressed');
    if (state !== 'connected') return;
    send({ t: 'wave', id: ++waveSeq });
    HSound.unlock(); HSound.play('wave'); vibrate(15);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    waveBtn.addEventListener(ev, function () { waveBtn.classList.remove('pressed'); });
  });
  waveBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  $('muteBtn').addEventListener('click', function () { HSound.unlock(); HSound.toggle(); render(); });

  // ---------- boot ----------
  window.addEventListener('beforeunload', function () { if (peer) peer.destroy(); });

  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) {}
  var urlCode = H.normalizeCode(P.room);
  $('codeInput').value = urlCode || (saved && saved.code) || '';
  try { $('nameInput').value = P.name || localStorage.getItem('hedgerow.lastName') || ''; } catch (e) {}

  if (saved && saved.name && (!urlCode || urlCode === saved.code)) {
    join(saved.code, saved.name);              // refresh → silent rejoin by name
  } else if (urlCode && P.name) {
    join(urlCode, P.name);                     // dev mode auto-join
  } else {
    showJoin();
    (urlCode ? $('nameInput') : $('codeInput')).focus();
  }
  render();

  // Dev-mode test handle (read-only)
  window.HEDGEROW_PHONE = { view: function () { return view; } };
})();

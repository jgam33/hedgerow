/* Hedgerow — soft synthesized sounds (Web Audio, no files).
 * Browsers only allow audio after a user gesture, so call HSound.unlock()
 * from a tap or remote key press. Mute is remembered per device. */
var HSound = (function () {
  var ctx = null, master = null, ambientTimer = null, ambientOn = false, chordIdx = 0;
  var muted = false;
  try { muted = localStorage.getItem('hedgerow.muted') === '1'; } catch (e) {}

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);
    return ctx;
  }
  function unlock() {
    var c = ensure();
    if (c && c.state === 'suspended') c.resume();
  }

  // One soft note: sine/triangle with a gentle attack and long release.
  function note(freq, start, dur, vol, type) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + (start || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.4));
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + (dur || 0.4) + 0.05);
  }

  var SFX = {
    pick:   function () { note(784, 0, 0.18, 0.08, 'triangle'); },
    lock:   function () { note(659, 0, 0.25, 0.09, 'triangle'); note(988, 0.09, 0.35, 0.08, 'triangle'); },
    join:   function () { note(523, 0, 0.3, 0.08); note(784, 0.1, 0.4, 0.07); },
    wave:   function () { note(880, 0, 0.2, 0.07, 'triangle'); },
    reveal: function () { [523, 659, 784].forEach(function (f, i) { note(f, i * 0.07, 0.5, 0.06); }); },
    pop:    function () { note(1046, 0, 0.15, 0.05, 'triangle'); },
    season: function () { [392, 494, 587, 784].forEach(function (f, i) { note(f, i * 0.12, 0.9, 0.06); }); },
    win:    function () { [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) { note(f, i * 0.13, 0.7, 0.06); }); },
    land:   function () { note(196, 0, 0.16, 0.07, 'triangle'); note(392, 0.01, 0.12, 0.03); },
    tick:   function () { note(1568, 0, 0.05, 0.018, 'triangle'); },
    combo:  function () { [784, 988, 1175, 1568].forEach(function (f, i) { note(f, i * 0.06, 0.45, 0.035); }); },
    thunk:  function () { note(140, 0, 0.18, 0.12, 'triangle'); note(880, 0.05, 0.3, 0.05); note(1320, 0.11, 0.35, 0.04); },
    nope:   function () { note(330, 0, 0.2, 0.06, 'triangle'); }
  };
  function play(name) { if (!muted && ensure() && SFX[name]) SFX[name](); }

  // Gentle ambient loop: slow pad chords, very quiet. Runs only on the TV.
  var CHORDS = [[261.6, 329.6, 392.0, 493.9], [220.0, 261.6, 329.6, 392.0], [174.6, 220.0, 261.6, 329.6], [196.0, 246.9, 293.7, 392.0]];
  function pad() {
    if (!ctx || muted) return;
    var ch = CHORDS[chordIdx++ % CHORDS.length];
    ch.forEach(function (f, i) {
      var t = ctx.currentTime + i * 0.25;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f / 2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 1.6);
      g.gain.linearRampToValueAtTime(0.0001, t + 6.5);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 6.6);
    });
    // A sparse little melody note now and then.
    if (Math.random() < 0.6) note(ch[Math.floor(Math.random() * ch.length)] * 2, 1.5 + Math.random() * 2, 1.2, 0.025);
  }
  function startAmbient() {
    ambientOn = true;
    if (ambientTimer || !ensure()) return;
    pad();
    ambientTimer = setInterval(pad, 6000);
  }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem('hedgerow.muted', muted ? '1' : '0'); } catch (e) {}
    if (master) master.gain.value = muted ? 0 : 0.6;
    if (!muted && ambientOn && !ambientTimer) startAmbient();
  }

  return {
    unlock: unlock, play: play, startAmbient: startAmbient,
    setMuted: setMuted, toggle: function () { setMuted(!muted); return muted; },
    isMuted: function () { return muted; }
  };
})();

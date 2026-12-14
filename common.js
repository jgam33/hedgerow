/* Hedgerow — shared constants & helpers (plain ES2015, no build step) */
var HEDGEROW = (function () {
  // PeerJS IDs live in a global namespace on the public PeerJS server,
  // so prefix room codes to avoid colliding with other apps.
  var PREFIX = 'hedgerow-poc-v1-';
  // No vowels-that-spell-words, no easily-confused letters (I, O).
  var LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
  var MAX_PLAYERS = 4;
  var MIN_PLAYERS = 2;
  var COLORS = ['#7fa37a', '#d98e6a', '#7c9cc4', '#c8a24f'];

  // Heartbeat: phones ping every PING_MS; host marks a player "away"
  // if silent for AWAY_MS, and phones reconnect if no pong for AWAY_MS.
  var PING_MS = 2000;
  var AWAY_MS = 6500;

  function randomCode() {
    var s = '';
    for (var i = 0; i < 4; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    return s;
  }

  function normalizeCode(c) {
    return String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  }

  function peerIdFor(code) {
    return PREFIX + code;
  }

  function cleanName(n) {
    return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14);
  }

  function nameKey(n) {
    return cleanName(n).toLowerCase();
  }

  function params() {
    var out = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      if (!kv) return;
      var p = kv.split('=');
      out[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
    });
    return out;
  }

  return {
    PREFIX: PREFIX, MAX_PLAYERS: MAX_PLAYERS, MIN_PLAYERS: MIN_PLAYERS, COLORS: COLORS,
    PING_MS: PING_MS, AWAY_MS: AWAY_MS,
    randomCode: randomCode, normalizeCode: normalizeCode, peerIdFor: peerIdFor,
    cleanName: cleanName, nameKey: nameKey, params: params
  };
})();

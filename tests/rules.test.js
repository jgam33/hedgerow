/* Unit tests for Hedgerow scoring rules, goals and game flow.
 * Run: node tests/rules.test.js   (no framework) */
var R = require('../rules.js');

var passed = 0, failed = 0;
function eq(actual, expected, label) {
  var a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) passed++;
  else { failed++; console.log('FAIL  ' + label + '\n      expected ' + e + '\n      got      ' + a); }
}
function ok(cond, label) { eq(!!cond, true, label); }

/* Build a garden from 3 rows of 4 tokens.
 * R rose  Y buttercup  U bluebell  L lavender  H beehive  V veggie  W birdbath
 * G hedgehog  M mushroom  S strawberry  F sunflower  P pumpkin  N lantern  . empty
 * A digit after a token sets the season it was planted in (default 0 = Spring). */
var CODES = { R: ['flower', 'rose'], Y: ['flower', 'buttercup'], U: ['flower', 'bluebell'], L: ['flower', 'lavender'],
  H: ['beehive'], V: ['veggie'], W: ['birdbath'], G: ['hedgehog'], M: ['mushroom'],
  S: ['strawberry'], F: ['sunflower'], P: ['pumpkin'], N: ['lantern'] };
var uid = 0;
function card(code) {
  var c = CODES[code];
  return c[1] ? { id: 't' + (uid++), type: c[0], color: c[1] } : { id: 't' + (uid++), type: c[0] };
}
function garden(rows) {
  var toks = rows.join(' ').trim().split(/\s+/);
  if (toks.length !== 12) throw new Error('need 12 tokens, got ' + toks.length);
  return toks.map(function (t) {
    if (t === '.') return null;
    return { card: card(t[0]), season: t[1] ? +t[1] : 0 };
  });
}
function score(rows) { return R.scoreGarden(garden(rows)).total; }
function byType(rows, type) { return R.scoreGarden(garden(rows)).byType[type]; }

// ---------- flowers ----------
eq(score(['. . . .', '. . . .', '. . . .']), 0, 'empty garden scores 0');
eq(score(['R . . .', '. . . .', '. . . .']), 1, 'one flower = set of 1');
eq(score(['R Y . .', '. . . .', '. . . .']), 3, 'two colours = 3');
eq(score(['R Y U .', '. . . .', '. . . .']), 6, 'three colours = 6');
eq(score(['R Y U L', '. . . .', '. . . .']), 10, 'four colours = 10');
eq(score(['R R . .', '. . . .', '. . . .']), 2, 'two of same colour = two sets of 1');
eq(score(['R R U .', '. . . .', '. . . .']), 4, 'R R U = set(2)=3 + set(1)=1');
eq(score(['R Y U L', 'R Y U L', '. . . .']), 20, 'two full sets = 20');
eq(score(['R . . .', '. . Y .', '. . . U']), 6, 'flowers need not be adjacent');

// ---------- beehive ----------
eq(score(['. R . .', 'R H R .', '. R . .']), 8 + 4, 'beehive with 4 flowers: 8 + four Roses (4 sets of 1 = 4)');
eq(byType(['. R . .', 'R H R .', '. R . .'], 'beehive'), 8, 'beehive +2 per adjacent flower (4 → 8)');
eq(byType(['R . . .', '. H . .', '. . . .'], 'beehive'), 0, 'diagonal flower does not count');
eq(byType(['H Y . .', '. . . .', '. . . .'], 'beehive'), 2, 'beehive in corner with one flower');

// ---------- veggies ----------
eq(byType(['V . . .', '. . . .', '. . . .'], 'veggie'), 1, 'single veggie = 1');
eq(byType(['V V . .', '. . . .', '. . . .'], 'veggie'), 3, 'line of 2 = 3');
eq(byType(['V V V .', '. . . .', '. . . .'], 'veggie'), 6, 'line of 3 = 6');
eq(byType(['V V V V', '. . . .', '. . . .'], 'veggie'), 10, 'line of 4 = 10');
eq(byType(['V . V V', '. . . .', '. . . .'], 'veggie'), 4, 'gap splits line: 1 + 3');
eq(byType(['V . . .', 'V . . .', 'V . . .'], 'veggie'), 6, 'column of 3 = 6');
eq(byType(['V . . .', 'V . . .', '. . . .'], 'veggie'), 3, 'column of 2 = 3 (no extra row singles)');
eq(byType(['V V V .', 'V . . .', '. . . .'], 'veggie'), 6 + 3, 'L shape: row of 3 (6) + column of 2 (3)');
eq(byType(['V . V .', '. . . .', '. . V .'], 'veggie'), 3, 'three separate singles = 1+1+1');
eq(byType(['V V . .', 'V V . .', '. . . .'], 'veggie'), 12, 'square: two rows of 2 + two columns of 2 = 12');

// ---------- birdbath ----------
eq(byType(['W . . .', '. . . .', '. . . .'], 'birdbath'), 3, 'lone birdbath = 3');
eq(byType(['W . W .', '. . . .', '. . . .'], 'birdbath'), 0, 'two in a row = 0');
eq(byType(['W . . .', 'W . . .', 'W . . .'], 'birdbath'), 9, 'one per row = 3 each');
eq(byType(['W W . .', 'W . . .', '. . . .'], 'birdbath'), 3, 'row 1 has two (0), row 2 alone (3)');

// ---------- hedgehog ----------
eq(byType(['G . . .', '. . . .', '. . . .'], 'hedgehog'), 4, 'hedgehog on corner edge = 4');
eq(byType(['. . . .', 'G . . .', '. . . .'], 'hedgehog'), 4, 'hedgehog on side edge = 4');
eq(byType(['. . . .', '. G . .', '. . . .'], 'hedgehog'), 0, 'hedgehog in middle = 0');
eq(byType(['G H . .', '. . . .', '. . . .'], 'hedgehog'), 0, 'hedgehog next to beehive = 0');
eq(byType(['G . . .', '. H . .', '. . . .'], 'hedgehog'), 4, 'diagonal beehive is fine');

// ---------- seasonal ----------
eq(byType(['S0 . . .', '. . . .', '. . . .'], 'strawberry'), 5, 'strawberry in spring = 5');
eq(byType(['S1 . . .', '. . . .', '. . . .'], 'strawberry'), 1, 'strawberry in summer = 1');
eq(byType(['F1 . . .', '. . . .', '. . . .'], 'sunflower'), 5, 'sunflower in summer = 5');
eq(byType(['F2 . . .', '. . . .', '. . . .'], 'sunflower'), 1, 'sunflower in autumn = 1');
eq(byType(['P2 . . .', '. . . .', '. . . .'], 'pumpkin'), 5, 'pumpkin in autumn = 5');
eq(byType(['P0 . . .', '. . . .', '. . . .'], 'pumpkin'), 1, 'pumpkin in spring = 1');

// ---------- lantern ----------
eq(byType(['. . . .', '. N . .', '. . . .'], 'lantern'), 0, 'lonely lantern = 0');
eq(byType(['. V . .', 'R N W .', '. G . .'], 'lantern'), 4, 'lantern surrounded = 4');
eq(byType(['N V . .', 'R . . .', '. . . .'], 'lantern'), 2, 'corner lantern max 2');
eq(byType(['V . . .', '. N . .', '. . . .'], 'lantern'), 0, 'diagonal does not count');

// ---------- mushroom ----------
eq(R.scoreGarden(garden(['M W . .', '. . . .', '. . . .'])).per[0], 3, 'mushroom copies birdbath 3');
eq(byType(['M W . .', '. . . .', '. . . .'], 'mushroom'), 3, 'mushroom total counts');
eq(byType(['G M W .', '. . . .', '. . . .'], 'mushroom'), 4, 'mushroom copies the best neighbour (hedgehog 4 > birdbath 3)');
eq(byType(['M R . .', 'V . . .', '. . . .'], 'mushroom'), 0, 'mushroom ignores flowers and veggies');
eq(byType(['M M W .', '. . . .', '. . . .'], 'mushroom'), 3, 'mushroom ignores other mushrooms (second copies birdbath, first gets 0)');
eq(byType(['M . . .', '. . . .', '. . . .'], 'mushroom'), 0, 'lonely mushroom = 0');
eq(byType(['R M . .', 'Y H U .', '. . . .'], 'mushroom'), 4, 'mushroom copies beehive with 2 flowers = 4');
eq(byType(['S0 M . .', '. . . .', '. . . .'], 'mushroom'), 5, 'mushroom copies in-season strawberry 5');
eq(byType(['N M W .', '. . . .', '. . . .'], 'mushroom'), 3, 'mushroom copies birdbath 3 over lantern 1');

// ---------- combined ----------
eq(score(['R H Y .', '. . . .', '. . . .']), 3 + 4, 'beehive + 2-colour set = 7');
eq(score(['G V V W', '. . . .', '. . . .']), 4 + 3 + 3, 'hedgehog 4 + veg line 3 + birdbath 3');

// ---------- marginal gain ----------
var g0 = garden(['R . . .', '. . . .', '. . . .']);
eq(R.marginalGain(g0, card('Y'), 1, 0), 2, 'adding second colour: 1 → 3 = +2');
eq(R.marginalGain(g0, card('H'), 1, 0), 2, 'beehive next to one flower +2');
eq(R.marginalGain(g0, card('H'), 0, 0), null, 'cannot plant on filled plot');
eq(R.marginalGain(garden(['V V . .', '. . . .', '. . . .']), card('V'), 2, 0), 3, 'extending veggie line 2→3 = +3');
eq(R.marginalGain(garden(['V . . .', 'N . . .', '. . . .']), card('W'), 5, 0), 3 + 1, 'birdbath next to lantern: +3 and lantern +1');
eq(R.marginalGain(garden(['W W . .', '. . . .', '. . . .']), card('W'), 2, 0), 0, 'third birdbath in row adds 0');
eq(R.marginalGain(garden(['W . . .', '. . . .', '. . . .']), card('W'), 1, 0), -3, 'second birdbath in row can lose points');
eq(R.marginalGain(garden(['G . . .', '. . . .', '. . . .']), card('H'), 1, 0), -4, 'beehive next to hedgehog cancels it');
eq(R.marginalGain(R.emptyGarden(), card('P'), 0, 2), 5, 'pumpkin preview in autumn = 5');

// ---------- goals ----------
function aw(id, rowsList) { return R.goalAwards(id, rowsList.map(garden)).points; }
eq(aw('flowerBorder', [['R Y U .', '. . . .', '. . . .'], ['R . . .', 'Y . . .', '. . . .']]), [5, 0], 'flower border: 3 in a row beats 1');
eq(aw('flowerBorder', [['R Y . .', '. . . .', '. . . .'], ['R Y . .', '. . . .', '. . . .']]), [5, 5], 'tie for first: both get first');
eq(aw('flowerBorder', [['R Y U .', '. . . .', '. . . .'], ['R Y . .', '. . . .', '. . . .'], ['R . . .', '. . . .', '. . . .']]), [5, 2, 0], '3 players: second prize');
eq(aw('flowerBorder', [['R Y U .', '. . . .', '. . . .'], ['R Y . .', '. . . .', '. . . .']]), [5, 0], '2 players: no second prize');
eq(aw('flowerBorder', [['V . . .', '. . . .', '. . . .'], ['. . . .', '. . . .', '. . . .']]), [0, 0], 'nobody qualifies with 0');
eq(aw('flowerBorder', [['R Y U .', '. . . .', '. . . .'], ['R Y U .', '. . . .', '. . . .'], ['R . . .', '. . . .', '. . . .']]), [5, 5, 0], 'tied first means no second prize');
eq(aw('tidyEdges', [['V V V V', 'V . . V', 'V V V V'], ['V . . .', '. . . .', '. . . .'], ['V V . .', '. . . .', '. . . .']]), [4, 0, 1], 'tidy edges: fewest empty edges wins, 2nd gets 1');
eq(aw('busyBees', [['R H Y .', '. U . .', '. . . .'], ['R . H .', '. . . .', '. . . .']]), [5, 0], 'busy bees counts flowers next to a hive');
eq(aw('villageShow', [['R H V W', '. . . .', '. . . .'], ['R Y U L', '. . . .', '. . . .']]), [5, 0], 'village show: kinds of card (4 vs 1)');
eq(aw('kitchenGarden', [['V V V .', '. . . .', '. . . .'], ['V . . .', '. . . .', 'V . . .']]), [4, 0], 'kitchen garden: longest line');
eq(aw('kitchenGarden', [['V . . .', 'V . . .', 'V . . .'], ['V V . .', '. . . .', '. . . .']]), [4, 0], 'kitchen garden counts columns');
eq(aw('wildlifeHaven', [['G W . .', '. . . .', '. . . .'], ['G . . .', '. . . .', '. . . .'], ['. . . .', '. . . .', '. . . .']]), [4, 2, 0], 'wildlife haven 3p');
eq(aw('cornerCharm', [['V . . V', '. . . .', 'V . . .'], ['V . . .', '. . . .', '. . . .']]), [4, 0], 'corner charm');
eq(aw('harvestBasket', [['S F . .', '. . . .', '. . . .'], ['P . . .', '. . . .', '. . . .']]), [4, 0], 'harvest basket');
eq(R.GOALS.length, 8, 'pool of 8 goals');

// ---------- deck ----------
var deck = R.buildDeck();
eq(deck.length, 60, 'deck has 60 cards');
eq(new Set(deck.map(function (c) { return c.id; })).size, 60, 'card ids unique');
eq(deck.filter(function (c) { return c.type === 'flower'; }).length, 16, '16 flowers');

// ---------- game flow ----------
function playFullGame(n, seed) {
  var players = [];
  for (var i = 0; i < n; i++) players.push({ key: 'p' + i, name: 'P' + i });
  var s = R.newGame(players, seed);
  var rng = R.mulberry32(seed + 1);
  var steps = 0;
  while (s.phase !== 'final' && steps++ < 200) {
    if (s.phase === 'picking') {
      s.players.forEach(function (p) {
        var c = R.botChoose(s, p.key, 'random', rng);
        var err = R.setPick(s, p.key, c.cardId, c.plot) || R.lockIn(s, p.key);
        if (err) throw new Error(err);
      });
      R.revealRound(s);
    } else if (s.phase === 'reveal') R.afterReveal(s);
    else if (s.phase === 'seasonEnd') R.nextSeason(s);
  }
  return s;
}
[2, 3, 4].forEach(function (n) {
  var s = playFullGame(n, 42 + n);
  eq(s.phase, 'final', n + 'p game reaches final');
  ok(s.players.every(function (p) { return p.garden.every(Boolean); }), n + 'p every garden full (12 plots)');
  ok(s.players.every(function (p) { return p.hand.length === 0; }), n + 'p hands empty at end');
  eq(s.seasonResults.length, 3, n + 'p three seasons scored');
  eq(s.final.totals, s.players.map(R.totalScore), n + 'p final totals match');
  eq(s.final.lines.length, n, n + 'p every player gets a stat line');
});

(function () {
  var s = R.newGame([{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }], 7);
  eq(s.players[0].hand.length, 5, 'deal 5 cards');
  var a = s.players[0], b = s.players[1];
  var aCard = a.hand[0].id, bHandBefore = b.hand.map(function (c) { return c.id; });
  eq(R.setPick(s, 'a', 'nope', 0), 'card not in hand', 'reject card not in hand');
  eq(R.setPick(s, 'a', aCard, 12), 'bad plot', 'reject plot out of range');
  eq(R.lockIn(s, 'a'), 'no pick', 'cannot lock without a pick');
  eq(R.setPick(s, 'a', aCard, 0), null, 'valid pick');
  eq(R.setPick(s, 'a', a.hand[1].id, 5), null, 'can change pick before lock');
  eq(R.clearPick(s, 'a'), null, 'undo works before lock');
  eq(a.pick, null, 'undo clears pick');
  R.setPick(s, 'a', aCard, 0); R.lockIn(s, 'a');
  eq(R.setPick(s, 'a', a.hand[1].id, 3), 'locked', 'cannot change after lock');
  eq(R.revealRound(s), 'not everyone locked', 'reveal waits for everyone');
  R.setPick(s, 'b', b.hand[0].id, 11); R.lockIn(s, 'b');
  eq(R.revealRound(s), null, 'reveal when all locked');
  eq(a.garden[0].card.id, aCard, 'card planted');
  eq(s.reveal.items.length, 2, 'reveal lists both placements');
  R.afterReveal(s);
  eq(s.round, 1, 'round advances');
  eq(a.hand.map(function (c) { return c.id; }), bHandBefore.slice(1), 'hands pass left: A gets B’s remaining hand');
  eq(a.hand.length, 4, '4 cards after one pick');
})();

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);

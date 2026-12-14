/* Headless bot playtest for balance and stability.
 * Run: node tools/sim.js [games=300] [seed=1]
 * Uses the exact same rules engine as the TV. Reports average scores per strategy,
 * win rates, and points per card type so we can spot anything that dominates. */
var R = require('../rules.js');

var GAMES = +(process.argv[2] || 300);
var SEED = +(process.argv[3] || 1);
// Optional deck override for tuning experiments, e.g. --deck '{"veggie":10}'
var DECK = null;
var di = process.argv.indexOf('--deck');
if (process.argv.indexOf('--veggie-columns') > 0) R.OPTS.veggieColumns = true;
if (di > 0) { DECK = Object.assign({}, R.DECK_COUNTS, JSON.parse(process.argv[di + 1])); }
var STRATS = ['random', 'greedy', 'flowers', 'veggies', 'critters', 'seasonal'];

function playGame(strategies, seed) {
  var players = strategies.map(function (s, i) { return { key: 'p' + i, name: s, bot: s }; });
  var state = R.newGame(players, seed, DECK);
  var rng = R.mulberry32(seed ^ 0x9e3779b9);
  var steps = 0;
  while (state.phase !== 'final') {
    if (++steps > 100) throw new Error('stall: game did not finish (seed ' + seed + ', phase ' + state.phase + ')');
    if (state.phase === 'picking') {
      state.players.forEach(function (p) {
        var choice = R.botChoose(state, p.key, p.bot, rng);
        var err = R.setPick(state, p.key, choice.cardId, choice.plot) || R.lockIn(state, p.key);
        if (err) throw new Error('bot pick rejected: ' + err);
      });
      var e = R.revealRound(state); if (e) throw new Error(e);
    } else if (state.phase === 'reveal') R.afterReveal(state);
    else if (state.phase === 'seasonEnd') R.nextSeason(state);
    else throw new Error('unknown phase ' + state.phase);
  }
  state.players.forEach(function (p) {
    if (!p.garden.every(Boolean)) throw new Error('garden not full at end');
  });
  return state;
}

var rng = R.mulberry32(SEED);
var agg = {};
STRATS.forEach(function (s) { agg[s] = { games: 0, score: 0, wins: 0, expectedWins: 0 }; });
var typePts = {}, typeCount = {}, goalPts = 0, playerGames = 0, errors = 0, totalGames = 0;
Object.keys(R.TYPES).forEach(function (t) { typePts[t] = 0; typeCount[t] = 0; });

function record(state) {
  var fin = state.final;
  state.players.forEach(function (p, i) {
    var a = agg[p.bot];
    a.games++; a.score += fin.totals[i];
    a.expectedWins += 1 / state.players.length;
    if (fin.winners.indexOf(i) >= 0) a.wins += 1 / fin.winners.length;
  });
}

// 1) Mixed tables: random seat counts and strategies.
for (var g = 0; g < GAMES; g++) {
  var n = 2 + (g % 3);
  var strats = [];
  for (var k = 0; k < n; k++) strats.push(STRATS[Math.floor(rng() * STRATS.length)]);
  try { record(playGame(strats, SEED * 100000 + g)); totalGames++; }
  catch (e) { errors++; console.log('ERROR', e.message); }
}

// 2) All-greedy 4-player tables: where do points come from?
var GREEDY_GAMES = Math.max(50, Math.floor(GAMES / 3));
var greedyScores = [];
for (var h = 0; h < GREEDY_GAMES; h++) {
  try {
    var st = playGame(['greedy', 'greedy', 'greedy', 'greedy'], SEED * 7777 + h);
    totalGames++;
    st.players.forEach(function (p, i) {
      var sc = R.scoreGarden(p.garden);
      Object.keys(sc.byType).forEach(function (t) { typePts[t] += sc.byType[t]; });
      p.garden.forEach(function (c) { typeCount[c.card.type]++; });
      goalPts += p.goalPts.reduce(function (x, y) { return x + y; }, 0);
      greedyScores.push(st.final.totals[i]);
      playerGames++;
    });
  } catch (e) { errors++; console.log('ERROR', e.message); }
}

function pad(s, n) { s = String(s); while (s.length < n) s += ' '; return s; }
function lpad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }

console.log('Hedgerow bot playtest: ' + totalGames + ' games, ' + errors + ' errors/stalls\n');
console.log('Strategy    games  avg score  win rate  (fair share)');
STRATS.forEach(function (s) {
  var a = agg[s]; if (!a.games) return;
  console.log(pad(s, 11) + lpad(a.games, 6) + lpad((a.score / a.games).toFixed(1), 11) +
    lpad((100 * a.wins / a.games).toFixed(0) + '%', 10) + lpad('(' + (100 * a.expectedWins / a.games).toFixed(0) + '%)', 13));
});

console.log('\nAll-greedy 4p tables (' + GREEDY_GAMES + ' games): where points come from, per player per game');
console.log('Card type      cards  points  pts/card');
var deckCounts = {};
R.buildDeck().forEach(function (c) { deckCounts[c.type] = (deckCounts[c.type] || 0) + 1; });
Object.keys(R.TYPES).forEach(function (t) {
  var cards = typeCount[t] / playerGames, pts = typePts[t] / playerGames;
  console.log(pad(t, 14) + lpad(cards.toFixed(2), 6) + lpad(pts.toFixed(2), 8) + lpad(cards ? (pts / cards).toFixed(2) : '-', 10));
});
console.log(pad('goals', 14) + lpad('', 6) + lpad((goalPts / playerGames).toFixed(2), 8));
var avg = greedyScores.reduce(function (a, b) { return a + b; }, 0) / greedyScores.length;
var sd = Math.sqrt(greedyScores.reduce(function (a, b) { return a + (b - avg) * (b - avg); }, 0) / greedyScores.length);
console.log('\nGreedy final score: avg ' + avg.toFixed(1) + ', spread (sd) ' + sd.toFixed(1) +
  ', min ' + Math.min.apply(null, greedyScores) + ', max ' + Math.max.apply(null, greedyScores));

// 3) Head-to-head: one focused bot vs three greedy bots. Fair share = 25%.
console.log('\nOne strategy vs 3 greedy (4p, ' + GREEDY_GAMES + ' games each): win rate (fair 25%), avg score vs table');
['random', 'flowers', 'veggies', 'critters', 'seasonal'].forEach(function (strat) {
  var wins = 0, mine = 0, others = 0;
  for (var q = 0; q < GREEDY_GAMES; q++) {
    var seat = q % 4, strats = ['greedy', 'greedy', 'greedy', 'greedy'];
    strats[seat] = strat;
    try {
      var st = playGame(strats, SEED * 31337 + q * 7 + seat);
      totalGames++;
      if (st.final.winners.indexOf(seat) >= 0) wins += 1 / st.final.winners.length;
      mine += st.final.totals[seat];
      others += (st.final.totals.reduce(function (a, b) { return a + b; }, 0) - st.final.totals[seat]) / 3;
    } catch (e) { errors++; console.log('ERROR', e.message); }
  }
  console.log(pad(strat, 11) + lpad((100 * wins / GREEDY_GAMES).toFixed(0) + '%', 6) + '   ' + (mine / GREEDY_GAMES).toFixed(1) + ' vs ' + (others / GREEDY_GAMES).toFixed(1));
});
console.log('\nTotal games: ' + totalGames + ', errors/stalls: ' + errors);
if (errors) process.exit(1);

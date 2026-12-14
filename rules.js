/* Hedgerow — rules engine.
 * Pure game logic shared by the TV (authoritative), phones (score previews),
 * unit tests and the headless bot simulator. No DOM, no network.
 * Works as a browser global (HedgerowRules) and as a Node module.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HedgerowRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ROWS = 3, COLS = 4, PLOTS = ROWS * COLS;
  var HAND_SIZE = 5, PICKS_PER_SEASON = 4, SEASON_COUNT = 3;
  var SEASONS = ['Spring', 'Summer', 'Autumn'];
  var SET_POINTS = [0, 1, 3, 6, 10];   // flower sets by number of different colours
  var LINE_POINTS = [0, 1, 3, 6, 10];  // veggie lines by length

  var FLOWER_COLORS = ['rose', 'buttercup', 'bluebell', 'lavender'];
  var SEASONAL = { strawberry: 0, sunflower: 1, pumpkin: 2 };

  // One short rule per card (shown on the card) and a longer explanation (tap for full rule).
  var TYPES = {
    flower: {
      name: 'Flower', group: 'flower',
      rule: 'Sets of different flowers: 1 · 3 · 6 · 10',
      long: 'Flowers score in sets of different kinds. A set of 1, 2, 3 or all 4 different flowers scores 1, 3, 6 or 10. Every flower joins a set, so two Roses and a Bluebell make one set of 2 (3 pts) and one set of 1 (1 pt).'
    },
    beehive: { name: 'Beehive', rule: '+2 per flower next to it',
      long: 'Scores 2 points for each flower directly next to it (up, down, left or right).' },
    veggie: { name: 'Veggie Patch', group: 'veggie', rule: 'Veggie lines: 1 · 3 · 6 · 10 by length',
      long: 'Veggie Patches in a straight line, across a row or down a column, score by length: 1, 2, 3 or 4 in a line score 1, 3, 6 or 10. A veggie can count in both a row line and a column line.' },
    birdbath: { name: 'Birdbath', rule: '+3 if the only birdbath in its row',
      long: 'Scores 3 points if no other Birdbath is in the same row. Two in one row score nothing.' },
    hedgehog: { name: 'Hedgehog', rule: '+4 on an edge, no beehive next to it',
      long: 'Scores 4 points on an outside-edge plot, as long as no Beehive is directly next to it. The two middle plots are not edges.' },
    mushroom: { name: 'Mushroom Ring', rule: 'Copies the best card next to it',
      long: 'Scores the same as the best-scoring card directly next to it. Flowers and veggies score as groups and other Mushroom Rings can’t be copied, so those don’t count.' },
    strawberry: { name: 'Strawberry', season: 0, rule: '+5 in Spring, +1 otherwise',
      long: 'Scores 5 points if planted in Spring, or 1 point in any other season.' },
    sunflower: { name: 'Sunflower', season: 1, rule: '+5 in Summer, +1 otherwise',
      long: 'Scores 5 points if planted in Summer, or 1 point in any other season.' },
    pumpkin: { name: 'Pumpkin', season: 2, rule: '+5 in Autumn, +1 otherwise',
      long: 'Scores 5 points if planted in Autumn, or 1 point in any other season.' },
    lantern: { name: 'Lantern', rule: '+1 per card next to it',
      long: 'Scores 1 point for each card directly next to it (up, down, left or right). Fill in around it!' }
  };
  var FLOWER_NAMES = { rose: 'Rose', buttercup: 'Buttercup', bluebell: 'Bluebell', lavender: 'Lavender' };

  // 60 cards = 3 seasons x 4 players x 5 cards, so a 4-player game uses the whole deck.
  // Counts tuned with tools/sim.js (see README "Balance").
  var DECK_COUNTS = {
    flower: 4,      // per colour (x4 colours = 16)
    veggie: 11,
    beehive: 5,
    birdbath: 5,
    hedgehog: 5,
    mushroom: 4,
    lantern: 5,
    strawberry: 3, sunflower: 3, pumpkin: 3
  };

  // ---------- helpers ----------
  function rowOf(i) { return Math.floor(i / COLS); }
  function colOf(i) { return i % COLS; }
  function isEdge(i) { var r = rowOf(i), c = colOf(i); return r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1; }
  function isCorner(i) { var r = rowOf(i), c = colOf(i); return (r === 0 || r === ROWS - 1) && (c === 0 || c === COLS - 1); }
  var NEIGHBORS = [];
  for (var n = 0; n < PLOTS; n++) {
    var list = [], r = rowOf(n), c = colOf(n);
    if (r > 0) list.push(n - COLS);
    if (r < ROWS - 1) list.push(n + COLS);
    if (c > 0) list.push(n - 1);
    if (c < COLS - 1) list.push(n + 1);
    NEIGHBORS.push(list);
  }

  function cardName(card) {
    return card.type === 'flower' ? FLOWER_NAMES[card.color] : TYPES[card.type].name;
  }
  function cardInfo(card) {
    var t = TYPES[card.type];
    return { name: cardName(card), rule: t.rule, long: t.long, type: card.type, color: card.color || null };
  }
  function artId(card) { return card.type === 'flower' ? card.color : card.type; }

  function emptyGarden() { var g = []; for (var i = 0; i < PLOTS; i++) g.push(null); return g; }
  function typeAt(g, i) { return g[i] ? g[i].card.type : null; }

  // Seeded RNG so games and simulations are reproducible.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function buildDeck(counts) {
    counts = counts || DECK_COUNTS;
    var deck = [], id = 0;
    Object.keys(counts).forEach(function (type) {
      if (type === 'flower') {
        FLOWER_COLORS.forEach(function (color) {
          for (var k = 0; k < counts.flower; k++) deck.push({ id: 'c' + (id++), type: 'flower', color: color });
        });
      } else {
        for (var k = 0; k < counts[type]; k++) deck.push({ id: 'c' + (id++), type: type });
      }
    });
    return deck;
  }

  // ---------- scoring ----------
  function flowerSetScore(g) {
    var counts = {};
    FLOWER_COLORS.forEach(function (c) { counts[c] = 0; });
    g.forEach(function (cell) { if (cell && cell.card.type === 'flower') counts[cell.card.color]++; });
    var total = 0;
    while (true) {
      var kinds = 0;
      FLOWER_COLORS.forEach(function (c) { if (counts[c] > 0) { kinds++; counts[c]--; } });
      if (!kinds) break;
      total += SET_POINTS[kinds];
    }
    return total;
  }

  var OPTS = { veggieColumns: true };   // lines across rows and down columns (tuned in tools/sim.js)
  // Maximal runs of veggies: [{cells, len}] — rows, plus columns when enabled.
  function veggieLines(g) {
    var lines = [];
    if (OPTS.veggieColumns) {
      for (var cc = 0; cc < COLS; cc++) {
        var run = [];
        for (var rr = 0; rr <= ROWS; rr++) {
          var idx = rr * COLS + cc;
          if (rr < ROWS && typeAt(g, idx) === 'veggie') run.push(idx);
          else { if (run.length >= 2) lines.push({ cells: run, len: run.length, col: true }); run = []; }
        }
      }
    }
    var inColumn = {};
    lines.forEach(function (l) { l.cells.forEach(function (i) { inColumn[i] = 1; }); });
    for (var r = 0; r < ROWS; r++) {
      var cells = [];
      for (var c = 0; c <= COLS; c++) {
        var i2 = r * COLS + c;
        if (c < COLS && typeAt(g, i2) === 'veggie') cells.push(i2);
        else {
          // A lone veggie is a line of 1, unless it already belongs to a column line.
          if (cells.length >= 2 || (cells.length === 1 && !inColumn[cells[0]])) lines.push({ cells: cells, len: cells.length });
          cells = [];
        }
      }
    }
    return lines;
  }

  // Individual (non-group) card score, used both for totals and for Mushroom copying.
  function individualScore(g, i) {
    var cell = g[i];
    if (!cell) return 0;
    var t = cell.card.type, nb = NEIGHBORS[i], k;
    switch (t) {
      case 'beehive':
        return 2 * nb.filter(function (j) { return typeAt(g, j) === 'flower'; }).length;
      case 'birdbath':
        var r = rowOf(i), count = 0;
        for (k = 0; k < COLS; k++) if (typeAt(g, r * COLS + k) === 'birdbath') count++;
        return count === 1 ? 3 : 0;
      case 'hedgehog':
        if (!isEdge(i)) return 0;
        return nb.some(function (j) { return typeAt(g, j) === 'beehive'; }) ? 0 : 4;
      case 'strawberry': case 'sunflower': case 'pumpkin':
        return cell.season === SEASONAL[t] ? 5 : 1;
      case 'lantern':
        return nb.filter(function (j) { return !!g[j]; }).length;
      default:
        return 0; // flower, veggie (groups) and mushroom (handled after)
    }
  }
  var UNCOPYABLE = { flower: 1, veggie: 1, mushroom: 1 };

  /* Full garden score.
   * per[i]: points attributed to the card in plot i (groups split evenly, may be fractional)
   * byType: points per card type, total: the garden's score. */
  function scoreGarden(g) {
    var per = [], i;
    for (i = 0; i < PLOTS; i++) per.push(individualScore(g, i));
    for (i = 0; i < PLOTS; i++) {
      if (typeAt(g, i) === 'mushroom') {
        var best = 0;
        NEIGHBORS[i].forEach(function (j) {
          var t = typeAt(g, j);
          if (t && !UNCOPYABLE[t] && per[j] > best) best = per[j];
        });
        per[i] = best;
      }
    }
    var byType = {};
    Object.keys(TYPES).forEach(function (t) { byType[t] = 0; });
    var total = 0;
    for (i = 0; i < PLOTS; i++) {
      if (g[i] && !TYPES[g[i].card.type].group) { byType[g[i].card.type] += per[i]; total += per[i]; }
    }
    var flowers = flowerSetScore(g);
    byType.flower = flowers; total += flowers;
    var flowerCount = g.filter(function (c) { return c && c.card.type === 'flower'; }).length;
    for (i = 0; i < PLOTS; i++) if (typeAt(g, i) === 'flower') per[i] = flowers / flowerCount;

    var veg = 0;
    veggieLines(g).forEach(function (line) {
      var pts = LINE_POINTS[line.len];
      veg += pts;
      line.cells.forEach(function (i) { per[i] += pts / line.len; });
    });
    byType.veggie = veg; total += veg;
    return { total: total, per: per, byType: byType };
  }

  function placeCopy(g, card, plot, season) {
    var copy = g.slice();
    copy[plot] = { card: card, season: season };
    return copy;
  }
  // Points the garden gains by planting `card` at `plot` this season (what the "+N" preview shows).
  function marginalGain(g, card, plot, season) {
    if (g[plot]) return null;
    return scoreGarden(placeCopy(g, card, plot, season)).total - scoreGarden(g).total;
  }

  // ---------- season goals ----------
  function countWhere(g, pred) { var n = 0; for (var i = 0; i < PLOTS; i++) if (pred(g[i], i)) n++; return n; }
  var GOALS = [
    { id: 'flowerBorder', name: 'Flower Border', text: 'Most flowers in one row', first: 5, second: 2,
      measure: function (g) {
        var best = 0;
        for (var r = 0; r < ROWS; r++) {
          var n = 0;
          for (var c = 0; c < COLS; c++) if (typeAt(g, r * COLS + c) === 'flower') n++;
          best = Math.max(best, n);
        }
        return best;
      } },
    { id: 'tidyEdges', name: 'Tidy Edges', text: 'Fewest empty edge plots', first: 4, second: 1, low: true,
      measure: function (g) { return countWhere(g, function (cell, i) { return isEdge(i) && !cell; }); } },
    { id: 'busyBees', name: 'Busy Bees', text: 'Most flowers next to a beehive', first: 5, second: 2,
      measure: function (g) {
        return countWhere(g, function (cell, i) {
          return cell && cell.card.type === 'flower' && NEIGHBORS[i].some(function (j) { return typeAt(g, j) === 'beehive'; });
        });
      } },
    { id: 'villageShow', name: 'Village Show', text: 'Most different kinds of card', first: 5, second: 2,
      measure: function (g) {
        var seen = {};
        g.forEach(function (cell) { if (cell) seen[cell.card.type] = 1; });
        return Object.keys(seen).length;
      } },
    { id: 'kitchenGarden', name: 'Kitchen Garden', text: 'Longest veggie line', first: 4, second: 2,
      measure: function (g) { return veggieLines(g).reduce(function (m, l) { return Math.max(m, l.len); }, 0); } },
    { id: 'wildlifeHaven', name: 'Wildlife Haven', text: 'Most hedgehogs and birdbaths', first: 4, second: 2,
      measure: function (g) { return countWhere(g, function (cell) { return cell && (cell.card.type === 'hedgehog' || cell.card.type === 'birdbath'); }); } },
    { id: 'cornerCharm', name: 'Corner Charm', text: 'Most filled corners', first: 4, second: 1,
      measure: function (g) { return countWhere(g, function (cell, i) { return cell && isCorner(i); }); } },
    { id: 'harvestBasket', name: 'Harvest Basket', text: 'Most Strawberries, Sunflowers and Pumpkins', first: 4, second: 2,
      measure: function (g) { return countWhere(g, function (cell) { return cell && SEASONAL.hasOwnProperty(cell.card.type); }); } }
  ];
  var GOAL_BY_ID = {};
  GOALS.forEach(function (g) { GOAL_BY_ID[g.id] = g; });
  function goalInfo(id) { var g = GOAL_BY_ID[id]; return { id: g.id, name: g.name, text: g.text, first: g.first, second: g.second }; }

  /* Ranks gardens for a goal. Ties for first all get first prize (and no second prize is given).
   * Second prize only exists with 3+ players. "Most" goals need at least 1 to win anything. */
  function goalAwards(goalId, gardens) {
    var goal = GOAL_BY_ID[goalId];
    var vals = gardens.map(goal.measure);
    var pts = vals.map(function () { return 0; });
    var eligible = vals.filter(function (v) { return goal.low || v >= 1; });
    var uniq = eligible.filter(function (v, i, a) { return a.indexOf(v) === i; })
                       .sort(function (a, b) { return goal.low ? a - b : b - a; });
    if (!uniq.length) return { values: vals, points: pts };
    var firsts = [];
    vals.forEach(function (v, i) { if (v === uniq[0]) firsts.push(i); });
    firsts.forEach(function (i) { pts[i] = goal.first; });
    if (firsts.length === 1 && gardens.length >= 3 && uniq.length > 1) {
      vals.forEach(function (v, i) { if (v === uniq[1]) pts[i] = goal.second; });
    }
    return { values: vals, points: pts };
  }

  // ---------- game flow ----------
  /* players: [{ key, name, color, bot }] in seating order. Hands pass to the left = next seat. */
  function newGame(players, seed, deckCounts) {
    if (seed == null) seed = Math.floor(Math.random() * 1e9);
    var rng = mulberry32(seed);
    var deck = shuffle(buildDeck(deckCounts), rng);
    var goals = shuffle(GOALS.map(function (g) { return g.id; }), rng).slice(0, SEASON_COUNT);
    var state = {
      v: 1, seed: seed, phase: 'picking', season: 0, round: 0,
      deck: deck, goals: goals, reveal: null, seasonResults: [], final: null,
      players: players.map(function (p) {
        return { key: p.key, name: p.name, color: p.color, bot: p.bot || null,
                 garden: emptyGarden(), hand: [], pick: null, locked: false,
                 goalPts: [0, 0, 0], placed: [] };
      })
    };
    deal(state);
    return state;
  }

  function deal(state) {
    state.players.forEach(function (p) { p.hand = state.deck.splice(0, HAND_SIZE); });
  }

  function findPlayer(state, key) {
    for (var i = 0; i < state.players.length; i++) if (state.players[i].key === key) return state.players[i];
    return null;
  }

  // Returns null on success or a short error string.
  function setPick(state, key, cardId, plot) {
    if (state.phase !== 'picking') return 'not picking';
    var p = findPlayer(state, key);
    if (!p) return 'no player';
    if (p.locked) return 'locked';
    if (!p.hand.some(function (c) { return c.id === cardId; })) return 'card not in hand';
    if (typeof plot !== 'number' || plot < 0 || plot >= PLOTS || plot !== Math.floor(plot)) return 'bad plot';
    if (p.garden[plot]) return 'plot taken';
    p.pick = { cardId: cardId, plot: plot };
    return null;
  }
  function clearPick(state, key) {
    var p = findPlayer(state, key);
    if (!p || p.locked || state.phase !== 'picking') return 'cannot';
    p.pick = null;
    return null;
  }
  function lockIn(state, key) {
    var p = findPlayer(state, key);
    if (!p || state.phase !== 'picking') return 'cannot';
    if (!p.pick) return 'no pick';
    p.locked = true;
    return null;
  }
  function allLocked(state) {
    return state.phase === 'picking' && state.players.every(function (p) { return p.locked; });
  }

  function totalScore(p) {
    return scoreGarden(p.garden).total + p.goalPts.reduce(function (a, b) { return a + b; }, 0);
  }

  // Everyone's locked: plant all picks at once.
  function revealRound(state) {
    if (!allLocked(state)) return 'not everyone locked';
    var items = state.players.map(function (p) {
      var idx = -1;
      p.hand.forEach(function (c, i) { if (c.id === p.pick.cardId) idx = i; });
      var card = p.hand.splice(idx, 1)[0];
      var gain = marginalGain(p.garden, card, p.pick.plot, state.season);
      p.garden[p.pick.plot] = { card: card, season: state.season };
      p.placed.push({ season: state.season, round: state.round, cardId: card.id, plot: p.pick.plot, gain: gain });
      var item = { key: p.key, card: card, plot: p.pick.plot, gain: gain, score: totalScore(p) };
      p.pick = null; p.locked = false;
      return item;
    });
    state.reveal = { season: state.season, round: state.round, items: items };
    state.phase = 'reveal';
    return null;
  }

  // After the TV finishes the reveal animation: pass hands, or end the season.
  function afterReveal(state) {
    if (state.phase !== 'reveal') return 'not revealing';
    var n = state.players.length;
    if (state.round < PICKS_PER_SEASON - 1) {
      var hands = state.players.map(function (p) { return p.hand; });
      state.players.forEach(function (p, i) { p.hand = hands[(i - 1 + n) % n]; });
      state.round++;
      state.phase = 'picking';
    } else {
      state.players.forEach(function (p) { p.hand = []; });   // last card is discarded
      var goalId = state.goals[state.season];
      var res = goalAwards(goalId, state.players.map(function (p) { return p.garden; }));
      state.players.forEach(function (p, i) { p.goalPts[state.season] = res.points[i]; });
      state.seasonResults.push({
        season: state.season, goal: goalId, values: res.values, points: res.points,
        garden: state.players.map(function (p) { return scoreGarden(p.garden).total; }),
        totals: state.players.map(totalScore)
      });
      state.phase = 'seasonEnd';
    }
    state.reveal = null;
    return null;
  }

  function nextSeason(state) {
    if (state.phase !== 'seasonEnd') return 'not season end';
    if (state.season < SEASON_COUNT - 1) {
      state.season++;
      state.round = 0;
      deal(state);
      state.phase = 'picking';
    } else {
      state.phase = 'final';
      state.final = finalResults(state);
    }
    return null;
  }

  // ---------- harvest festival ----------
  function playerStats(p, state, idx) {
    var sc = scoreGarden(p.garden);
    var bestCombo = { pts: 0, name: '' };
    for (var i = 0; i < PLOTS; i++) {
      var cell = p.garden[i];
      if (cell && !TYPES[cell.card.type].group && sc.per[i] > bestCombo.pts) bestCombo = { pts: sc.per[i], name: cardName(cell.card) };
    }
    return {
      flowers: countWhere(p.garden, function (c) { return c && c.card.type === 'flower'; }),
      longestVeg: veggieLines(p.garden).reduce(function (m, l) { return Math.max(m, l.len); }, 0),
      ribbons: state.seasonResults.filter(function (r) { return r.points[idx] > 0; }).length,
      wildlife: countWhere(p.garden, function (c) { return c && (c.card.type === 'hedgehog' || c.card.type === 'birdbath'); }),
      kinds: GOAL_BY_ID.villageShow.measure(p.garden),
      bestCombo: bestCombo,
      flowerPts: sc.byType.flower
    };
  }

  function finalResults(state) {
    var stats = state.players.map(function (p, i) { return playerStats(p, state, i); });
    var totals = state.players.map(totalScore);
    var best = Math.max.apply(null, totals);
    var order = totals.map(function (t, i) { return i; }).sort(function (a, b) { return totals[b] - totals[a]; });
    var ranks = totals.map(function (t) { return 1 + totals.filter(function (u) { return u > t; }).length; });

    // Give each player one short stat line: a unique "most" award if they have one.
    var lines = state.players.map(function () { return null; });
    var awards = [
      ['bestCombo', function (s) { return s.bestCombo.pts >= 4 ? s.bestCombo.pts : 0; }, function (s) { return 'Best combo: ' + s.bestCombo.name + ' +' + s.bestCombo.pts; }],
      ['flowers', function (s) { return s.flowers >= 3 ? s.flowers : 0; }, function (s) { return 'Most flowers (' + s.flowers + ')'; }],
      ['ribbons', function (s) { return s.ribbons; }, function (s) { return 'Most ribbons (' + s.ribbons + ')'; }],
      ['longestVeg', function (s) { return s.longestVeg >= 2 ? s.longestVeg : 0; }, function (s) { return 'Longest veggie line (' + s.longestVeg + ')'; }],
      ['wildlife', function (s) { return s.wildlife >= 3 ? s.wildlife : 0; }, function (s) { return 'Wildlife friend (' + s.wildlife + ')'; }],
      ['kinds', function (s) { return s.kinds >= 5 ? s.kinds : 0; }, function (s) { return 'Most variety (' + s.kinds + ' kinds)'; }]
    ];
    awards.forEach(function (a) {
      var vals = stats.map(a[1]);
      var top = Math.max.apply(null, vals);
      if (top <= 0) return;
      var who = vals.map(function (v, i) { return v === top ? i : -1; }).filter(function (i) { return i >= 0; });
      if (who.length === 1 && !lines[who[0]]) lines[who[0]] = a[2](stats[who[0]]);
    });
    stats.forEach(function (s, i) {
      if (!lines[i]) lines[i] = s.bestCombo.pts > 0 ? 'Best card: ' + s.bestCombo.name + ' +' + s.bestCombo.pts : s.flowers + ' flowers in bloom';
    });
    return {
      totals: totals, ranks: ranks, order: order,
      winners: totals.map(function (t, i) { return t === best ? i : -1; }).filter(function (i) { return i >= 0; }),
      lines: lines, stats: stats,
      breakdown: state.players.map(function (p) {
        return { garden: scoreGarden(p.garden).total, goals: p.goalPts.slice() };
      })
    };
  }

  // ---------- bots ----------
  var BOT_FOCUS = {
    flowers: { flower: 1, beehive: 0.5 },
    veggies: { veggie: 1 },
    critters: { hedgehog: 1, birdbath: 1, mushroom: 0.5 },
    seasonal: { strawberry: 1, sunflower: 1, pumpkin: 1 }
  };
  /* strategy: 'random' | 'greedy' | 'flowers' | 'veggies' | 'critters' | 'seasonal'
   * greedy = best immediate garden gain plus a nudge toward this season's goal.
   * focus strategies = greedy with a strong bias to one card family (for balance testing). */
  function botChoose(state, key, strategy, rng) {
    rng = rng || Math.random;
    var p = findPlayer(state, key);
    var empty = [];
    for (var i = 0; i < PLOTS; i++) if (!p.garden[i]) empty.push(i);
    if (strategy === 'random') {
      return { cardId: p.hand[Math.floor(rng() * p.hand.length)].id, plot: empty[Math.floor(rng() * empty.length)] };
    }
    var goal = GOAL_BY_ID[state.goals[state.season]];
    var focus = BOT_FOCUS[strategy] || {};
    var base = scoreGarden(p.garden).total, baseGoal = goal.measure(p.garden);
    var best = null, bestVal = -Infinity;
    p.hand.forEach(function (card) {
      empty.forEach(function (plot) {
        var g2 = placeCopy(p.garden, card, plot, state.season);
        var val = scoreGarden(g2).total - base;
        var dg = goal.measure(g2) - baseGoal;
        val += 0.8 * (goal.low ? -dg : dg);
        if (focus[card.type] && !(SEASONAL.hasOwnProperty(card.type) && SEASONAL[card.type] !== state.season)) val += 4 * focus[card.type];
        val += rng() * 0.01;  // tie-break
        if (val > bestVal) { bestVal = val; best = { cardId: card.id, plot: plot }; }
      });
    });
    return best;
  }

  return {
    ROWS: ROWS, COLS: COLS, PLOTS: PLOTS, HAND_SIZE: HAND_SIZE, PICKS_PER_SEASON: PICKS_PER_SEASON,
    SEASON_COUNT: SEASON_COUNT, SEASONS: SEASONS, SET_POINTS: SET_POINTS, LINE_POINTS: LINE_POINTS,
    FLOWER_COLORS: FLOWER_COLORS, TYPES: TYPES, DECK_COUNTS: DECK_COUNTS, GOALS: GOALS, NEIGHBORS: NEIGHBORS,
    isEdge: isEdge, isCorner: isCorner, cardName: cardName, cardInfo: cardInfo, artId: artId,
    emptyGarden: emptyGarden, buildDeck: buildDeck, mulberry32: mulberry32, shuffle: shuffle,
    OPTS: OPTS, scoreGarden: scoreGarden, marginalGain: marginalGain, flowerSetScore: flowerSetScore, veggieLines: veggieLines,
    goalInfo: goalInfo, goalAwards: goalAwards,
    newGame: newGame, findPlayer: findPlayer, setPick: setPick, clearPick: clearPick, lockIn: lockIn,
    allLocked: allLocked, revealRound: revealRound, afterReveal: afterReveal, nextSeason: nextSeason,
    totalScore: totalScore, finalResults: finalResults, botChoose: botChoose
  };
});

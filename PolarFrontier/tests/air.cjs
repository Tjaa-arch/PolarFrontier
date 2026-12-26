// Run with node tests/air.cjs. Compare unupgraded wings in head-on fights
// without bases, support units or map pickups. This is a balance regression
// test, not a prediction about human play.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../web/engine.js'), 'utf8');
const {Match, STEP, stats, YS} = new Function(source + '\nreturn {Match, STEP, stats, YS}')();
const hawk = stats('wing', 0), hornet = stats('wing', 2);
assert.ok(hornet.damage < hawk.damage && hornet.reload < hawk.reload);
assert.ok(hornet.supply < hawk.supply && hornet.cost.every((n, i) => n < hawk.cost[i]));

function battle(seed, front, mirrored) {
  const teams = mirrored ? [2, 0] : [0, 2];
  const game = new Match(1, null, 2, teams);
  game.s.bonuses = [];
  game.s.bodies = [];
  game.refresh();
  const full = [0, 0];
  for (let team = 0; team < 2; team++) {
    const race = teams[team], sign = team ? -1 : 1;
    const n = race === 2 ? 20 : 15;
    // Jitter avoids artificial ties on a perfect grid. Use the same offsets
    // per race in the return leg, swapping the map side and who acts first.
    let state = (seed * 67 + 157 * (race + 1)) >>> 0;
    function jitter() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return (state / 2**32 - .5) * 12;
    }
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / front), cols = Math.min(front, n - row * front);
      const x = 800 - sign * (180 + row * 32 + jitter());
      const y = 480 + ((i % front - (cols - 1) / 2) * 32 + jitter()) * YS;
      const e = game.spawn('wing', team, {x, y});
      assert.equal(e.race, race);
      full[team] += e.hp + (e.shield || 0);
    }
    game.command(game.side(team), 'advance', {x:800 + sign * 300, y:480});
  }
  for (let frame = 0; frame < 45 / STEP; frame++) {
    game.step();
    // Regroup stragglers from the wider formations every 12 seconds.
    if (frame && frame % Math.round(12 / STEP) === 0) {
      for (let t = 0; t < 2; t++) game.command(game.side(t), 'advance', {x:800, y:480});
    }
    if (!game.all.some(e => e.team === 0) || !game.all.some(e => e.team === 1)) break;
  }
  const remaining = [0, 0];
  for (const e of game.all) remaining[e.team] += e.hp + (e.shield || 0);
  assert.ok(!remaining[0] || !remaining[1], 'stalemate in trial ' + seed);
  const survivor = remaining[0] ? 0 : 1;
  const fraction = remaining[survivor] / full[survivor];
  return teams[survivor] === 2 ? fraction : -fraction;
}

const widths = [4, 5, 7, 10], trials = 120;
let wins = 0, total = 0;
for (let seed = 0; seed < trials; seed++) {
  for (const mirrored of [false, true]) {
    const score = battle(seed, widths[seed % widths.length], mirrored);
    if (score > 0) wins++;
    total += score;
  }
}
const fights = trials * 2;
console.log('20 Hornets vs 15 Hawks, wins:', wins, 'vs', fights - wins,
            'mean remaining durability difference:', (100 * total / fights).toFixed(2), 'pp');
assert.ok(Math.abs(wins / fights - .5) <= .12, '20 vs 15 win share outside 38-62%');
assert.ok(Math.abs(total / fights) <= .06, 'uneven surviving HP and shields');

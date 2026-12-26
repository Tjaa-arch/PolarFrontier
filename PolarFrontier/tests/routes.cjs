// Run node tests/routes.cjs. Only the game engine is needed.
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const code = readFileSync(join(__dirname, '../web/engine.js'), 'utf8');
const {Match, field, STEP, gridIndex, dist, blocked, lakeAt} = new Function(code + `
  return {Match, field:()=>({W,H,ore,lakes,basePos,points}),
          STEP,gridIndex,dist,blocked,lakeAt};
`)();

let total = 0;
for (const n of [2,3]) for (const area of [1,2,4]) {
  const g = new Match(1, null, n, [], area);
  const {W,H,ore,lakes,basePos,points} = field();
  const label = n + ' players, x' + area;
  const nav = g.nav;
  assert.equal(g.s.area, area);
  assert.equal(W*H, 1600*960*area);
  assert.deepEqual(new Set(lakes.map(p=>p.kind)), new Set(['water','lava']));
  for (const lake of lakes) {
    assert.ok(nav.mask[gridIndex(lake)]);
    assert.ok(g.location(0,'tower',lake));
    assert.ok(!lakeAt(nav.free(lake).x,nav.free(lake).y));
  }
  // A blocked goal uses the best approach cell biased toward the incoming unit.
  // Check local search against the exhaustive reference on a lake and a HQ.
  const from = g.side(0).find(u=>u.kind==='scout');
  for (const goal of [lakes[0], g.hq(1)]) {
    const score = p=>dist(goal,p)+.6*dist(from,p);
    let best=Infinity;
    for (let i=0;i<points.length;i++) if (!nav.mask[i]) best=Math.min(best,score(points[i]));
    assert.ok(Math.abs(score(nav.free(goal,from))-best)<1e-6, label);
  }
  function route(start, goal, reach) {
    const reason = label + ' from ' + start.team + ' to ' + goal.x + ',' + goal.y;
    const trail = nav.path(start,goal);
    assert.ok(trail.length, reason);
    assert.ok(dist(trail.at(-1),goal)<=reach, reason);
    let a=start;
    for (const b of trail) {
      assert.ok(nav.clear(a,b), reason);
      // Independently sample each straight segment, including near the shore.
      const steps = Math.max(1,Math.ceil(dist(a,b)/5));
      for (let j=1;j<=steps;j++) {
        const x=a.x+(b.x-a.x)*j/steps,y=a.y+(b.y-a.y)*j/steps;
        assert.ok(!nav.mask[gridIndex({x,y})]&&!lakeAt(x,y), reason);
      }
      a=b;
    }
    total++;
  }
  for (let t=0;t<n;t++) {
    const h = g.hq(t);
    const scout = g.side(t).find(u=>u.kind==='scout');
    assert.equal(dist(h,basePos[t]),0);
    assert.ok(!blocked(h.x,h.y,50));
    assert.ok(!nav.mask[gridIndex(scout)]);
    const drones = g.side(t).filter(u=>u.kind==='drone');
    assert.equal(drones.length,4);
    assert.deepEqual(drones.map(d=>ore[d.mine].type),[0,0,0,1]);
    for (const d of drones) assert.ok(dist(ore[d.mine],h)<200, label);
    for (const site of ore) route(scout,site,23);
    for (const site of g.s.bonuses) route(scout,site,31);
    for (let u=0;u<n;u++) if (t!==u) {
      const goal=g.hq(u);
      route(scout,goal,90);
      // Test the actual per-tick movement loop, including periodic replanning.
      const unit={...scout,trail:[],repath:0};
      let arrived=false;
      for (let tick=0;tick<150/STEP;tick++) {
        unit.repath-=STEP;
        arrived=g.walk(unit,goal,STEP,85);
        assert.ok(!nav.mask[gridIndex(unit)]&&!lakeAt(unit.x,unit.y), label);
        if (arrived) break;
      }
      assert.ok(arrived && dist(unit,goal)<=90, label);
    }
  }
  // All starting miners can pick up their own resource and return to base.
  for (let tick=0;tick<10/STEP;tick++) g.step();
  for (const [crystal,amber] of g.s.stock) assert.ok(crystal>380 && amber>95, label);
  console.log('OK',label,W+'x'+H,ore.length,'deposits,',g.s.bonuses.length,'bonuses');
}
console.log('OK',total,'ground routes across all map sizes');

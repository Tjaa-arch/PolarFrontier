// node tests/spawns.cjs: random bases must be fair, reproducible and compatible with 3.9 saves.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const engine=process.env.PF_ENGINE||join(__dirname,'../web/engine.js');
// Every call is a separate device with its own map globals.
const device=()=>new Function(`let elapsed=0,lastView='';const TAU=Math.PI*2;let game;
  ${readFileSync(engine,'utf8')}
  return {STEP,
    create(n,a,seed,ore){game=new Match(1,null,n,Array.from({length:n},(_,i)=>i%3),a,false,null,undefined,null,null,null,seed,ore);return game;},
    load(state){game=new Match(1,JSON.parse(JSON.stringify(state)));return game;},
    map(){return JSON.stringify([rawBasePos,basePos,ore,extraBonuses,[0,1].map(baseAxes)]);},
    fair:FAIR_LAYOUT,near(){return rawBasePos.map(p=>Math.min(...rawBasePos.filter(q=>q!==p).map(q=>dist(p,q))));},
    bases(){return rawBasePos.map(p=>p.x+','+p.y).join(' ');}};`)();
const seedOf=i=>(i*2654435761)>>>0;
const seen=(g,n)=>g.all.some(e=>Array.from({length:n},(_,t)=>t).some(t=>t!==e.team&&g.visible(e,t)));

test('nobody sees an opponent at the start or five seconds later',()=>{
  const d=device();
  for(const area of [1,2,4,8])for(const n of [2,3,4]){
    const layouts=new Set(),count=area===1?60:15;
    for(let i=1;i<=count;i++){
      const g=d.create(n,area,seedOf(i),i*40503+7),label=`x${area}, ${n} players, seed ${seedOf(i)}`;
      layouts.add(d.bases());
      assert.ok(!seen(g,n),label);
      if(i<=8){for(let k=0;k<5/d.STEP;k++)g.step();assert.ok(!seen(g,n),label+' after 5 s');}
    }
    assert.ok(layouts.size>count*.9,`x${area}, ${n} players: only ${layouts.size} different layouts`);
  }
});

test('a guest and a reloaded save build the same map',()=>{
  for(const [n,area] of [[2,1],[3,2],[4,1],[4,8]]){
    const host=device(),guest=device();
    const g=host.create(n,area,seedOf(5),77);
    guest.create(2,2,1,1);
    guest.load(g.s);
    assert.equal(guest.map(),host.map());
  }
});

test('version 3.9 saves keep their layout',()=>{
  const old=[
    [2,1,12345,"1361,370 301,632"],
    [3,2,987654321,"245,1008 616,613 1319,205"],
    [4,1,4000000000,"487,632 1133,329 560,213 1065,756"],
    [4,8,77,"2415,320 4916,1929 2779,2242 2369,1700"]
  ];
  for(const [n,area,seed,bases] of old){
    const d=device(),state=d.create(n,area,seed,9).s;
    state.spawnSeed=seed;
    d.load(state);
    assert.equal(d.bases(),bases);
  }
});

test('saves from 3.10–3.29 keep their layout too',()=>{
  const old=[
    [2,1,12345,"458,656 1385,257"],
    [3,2,987654321,"2139,282 192,1046 583,610"],
    [4,1,4000000000,"1301,239 382,600 515,206 1119,758"],
    [4,8,77,"2407,279 771,2678 4961,1937 2778,2259"]
  ];
  for(const [n,area,seed,bases] of old){
    const d=device(),state=d.create(n,area,seed,9).s;
    state.spawnSeed=d.fair+seed;
    d.load(state);
    assert.equal(d.bases(),bases);
  }
});

test('with random bases the nearest enemy is equally far for everybody',()=>{
  const d=device();
  for(const area of [1,2,4,8])for(const n of [3,4])for(let i=1;i<=(area===1?40:12);i++){
    d.create(n,area,seedOf(i),i*77+5);
    const gaps=d.near(),spread=Math.max(...gaps)/Math.min(...gaps)-1;
    assert.ok(spread<.075,`x${area}, ${n} игроков, сид ${seedOf(i)}: ${gaps.map(Math.round)}`);
  }
});

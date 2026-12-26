// node tests/duels.cjs [distance] [number of angles]
// Reproducible duel matrix. No buffs, bases, reinforcements, AI or upgrades.
// Initial bees are in orbit. New bees hatch normally throughout the fight.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP,YS,dist} = new Function(code+'\nreturn {Match,STEP,YS,dist};')();
const gap=Number(process.argv[2]||220), angles=Number(process.argv[3]||24);
assert.ok(gap>0&&gap<=240&&Number.isInteger(angles)&&angles>0);

function duel(initial,angle,queenFirst,mode){
  const g=new Match(1,null,2,[0,2]);
  g.s.bodies=[];g.s.bonuses=[];g.refresh();
  const loc=t=>({x:800+t*gap*.5*Math.cos(angle),y:480+t*gap*.5*Math.sin(angle)*YS});
  let queen,titan;
  for(const t of queenFirst?[1,0]:[0,1]){
    if(t)queen=g.spawn('cruiser',1,loc(1));
    else titan=g.spawn('cruiser',0,loc(-1));
  }
  assert.ok(Math.abs(dist(titan,queen)-gap)<1e-6);
  assert.equal(titan.energy,100);
  for(let i=0;i<initial;i++){
    const bee=g.spawn('escort',1,queen);
    bee.parent=queen.id;
    const a=bee.id*2.4, r=43+bee.id%4*9;
    bee.x+=r*Math.cos(a);bee.y+=r*YS*Math.sin(a);
  }
  const focus=mode.endsWith('focus'), cannon=mode.startsWith('cannon');
  const engage=(unit,target)=>g.command([unit],focus?'focus':'advance',target,focus?target.id:0);
  engage(queen,titan);
  if(cannon)assert.equal(g.cannon(titan,queen),'');
  else engage(titan,queen);
  let charging=cannon;
  for(let f=0;f<90/STEP&&queen.hp>0&&titan.hp>0;f++){
    g.step();
    if(charging&&!titan.charge){
      assert.equal(g.effects.some(e=>e.type==='cannon'),true);
      charging=false;
      engage(titan,queen);
    }
  }
  assert.ok((queen.hp<=0)!==(titan.hp<=0));
  return {queen:queen.hp>0,hp:queen.hp>0?queen.hp:titan.hp+(titan.shield||0),seconds:g.s.time};
}
const range=series=>{
  if(!series.length)return '–';
  return [Math.min(...series),Math.max(...series)].map(x=>+x.toFixed(2)).join('..');
};
console.log('distance',gap,'trials per row',angles*2,'survivor HP includes shields');
for(const mode of ['auto','focus','cannon-auto','cannon-focus']){
  for(const initial of [0,5,10,15]){
    const runs=[];
    for(let i=0;i<angles;i++)for(const first of [true,false]){
      runs.push(duel(initial,i*Math.PI*2/angles,first,mode));
    }
    const q=runs.filter(r=>r.queen),t=runs.filter(r=>!r.queen);
    console.log(mode,initial,'bees, Q:T',q.length+':'+t.length,
      'Q hp',range(q.map(r=>r.hp)),'T hp',range(t.map(r=>r.hp)),
      'seconds',range(runs.map(r=>r.seconds)));
  }
}

// node tests/strategy.cjs [--all] [--trace] — reproduce the old one-factory rush.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const code=fs.readFileSync(path.join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP,isArmy,basePoint}=new Function(code+';return {Match,STEP,isArmy,basePoint}')();
function run(level,race,area,attack=true) {
  const game=new Match(level,null,0,[0,race],area);
  const s=game.s, factory=game.side(0).find(b=>b.kind==='factory');
  let started=0,trained=0,bases=1,workers=4,combatants=4;
  for(let i=0;i<480/STEP&&!s.result;i++){
    if(i%25===0){
      if(attack){
        const supply=game.supply(0);
        if(supply.cap<=supply.used+2&&supply.cap<48){
          for(const [x,y] of [[378,803],[250,556],[470,555],[340,770]]){
            if(!game.build(0,'relay',basePoint(0,x,y)))break;
          }
        }
        if(game.get(factory.id)&&!factory.queue.length&&
           !game.produce(factory,['tank','scout','wing'][trained%3]))trained++;
        const group=game.side(0).filter(isArmy);
        if(!started&&group.length>=12){
          game.command(group,'advance',game.hq(1));started=i*STEP;
        }
        if(started&&i%250===0)game.command(group,'advance',game.hq(1));
      }
      const army=game.side(1).filter(isArmy);
      bases=Math.max(bases,game.bases(1).length);
      workers=Math.max(workers,game.side(1).filter(e=>e.kind==='drone').length);
      combatants=Math.max(combatants,army.length);
      assert.ok(s.stock[1].every(v=>Number.isFinite(v)&&v>=0));
      if(process.argv.includes('--trace')&&i%250===0)console.log(i*STEP,s.stock[1],game.supply(1),army.map(e=>e.kind[0]+Math.round(e.x/100)+e.order[0]).join(' '));
    }
    game.step();
  }
  const data={level,race,area,attack,started,bases,workers,combatants,waves:s.wave,seconds:Math.round(s.time),result:s.result};
  console.log(JSON.stringify(data));
  return data;
}
if(process.argv.includes('--measure')){
  for(const [level,race,area,attack] of JSON.parse(process.argv.at(-1)))run(level,race,area,attack);
}else{
  assert.equal(run(0,0,1).result,'win');
  for(const level of [2,3]){
    const scenarios=process.argv.includes('--all')?[[0,1],[1,1],[2,1],[1,2],[2,4]]:[[0,1]];
    for(const [race,area] of scenarios){
      const battle=run(level,race,area);
      assert.ok(battle.result!=='win'||battle.seconds>240,'lost to a fast push');
      assert.ok(battle.workers>=8&&battle.combatants>=9);
      assert.ok(battle.waves>=1,'never attacked');
    }
  }
}

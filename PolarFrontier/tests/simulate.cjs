const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const code=fs.readFileSync(path.join(__dirname,'../web/engine.js'),'utf8');
const {Match, units, ore, STEP,basePos, isArmy}=new Function(code+';return {Match, units, ore, STEP,basePos,isArmy}')();
function simulate(lvl,bot) {
  const g=new Match(lvl), s=g.s;
  let attack=false;
  const factory=g.all.find(e=>!e.team&&e.kind==='factory');
  let count=0;
  for(let i=0;i<600/STEP&&!s.result;i++) {
    if(bot&&i%25===0){
      if(g.supply(0).cap<=g.supply(0).used+2&&g.supply(0).cap<48){
        for(const [x,y] of [[378,803],[250,556],[470,555],[340,770]]){
          if(!g.build(0,'relay',{x,y}))break;
        }
      }
      if(g.get(factory.id)&&!factory.queue.length){
        if(!g.produce(factory,['tank','scout','wing'][count%3]))count++;
      }
      const q=g.side(0).filter(isArmy);
      if(!attack&&q.length>=12){g.command(q,'advance',basePos[1]); attack=true;}
      if(attack&&i%250===0){g.command(q,'advance',basePos[1]);}
    }
    g.step();
    if(i%750===0&&process.argv.includes('-v')){
      console.log(s.time.toFixed(),s.stock,s.kills,s.wave,g.side(1).filter(isArmy).map(e=>e.order+' '+Math.round(e.x)+','+Math.round(e.y)).join(' '));
    }
  }
  console.log(lvl,bot,s.result,s.time.toFixed(),s.kills,s.stock);
  return s.result;
}
// An undefended base should fall on every level. Only the introductory AI
// should lose to a single factory sending an early 12-unit frontal attack.
for(let lvl=0;lvl<=3;lvl++){
  assert.equal(simulate(lvl,false),'lose');
  assert.equal(simulate(lvl,true),lvl===0?'win':'lose');
}

// Orders, resource accounting and navigation.
{
  const g=new Match();
  const home=g.hq(),factory=g.side(0).find(e=>e.kind==='factory');
  assert.deepEqual(g.supply(0),{used:11,cap:24});
  assert.equal(g.produce(factory,'tank'),'');
  assert.deepEqual(g.s.stock[0],[260,65]);
  assert.equal(g.supply(0).used,13);
  g.cancel(factory);
  assert.deepEqual(g.s.stock[0],[380,95]);
  assert.equal(g.supply(0).used,11);
  assert.ok(g.build(0,'relay',home));
  assert.equal(g.build(0,'factory',{x:394,y:841}),'');
  const edge=g.all[g.all.length-1];
  for(let t=0;t<13*25;t++)g.step();
  assert.equal(edge.build,0);
  assert.equal(g.produce(edge,'scout'),'');
  for(let t=0;t<6*25;t++)g.step();
  const rover=g.all.filter(e=>!e.team&&e.kind==='scout').pop();
  assert.ok(rover.id>edge.id);
  assert.ok(g.nav.path(rover,{x:450,y:695}).length);
  assert.ok(g.s.stock[0][0]>380-180-65&&g.s.stock[0][1]>95-20);
  assert.ok(!g.visible(g.hq(1)));
  assert.ok(g.effects.every(f=>f.type!=='income'||f.x<800));
  const copy=new Match(1, JSON.parse(JSON.stringify(g.s)));
  assert.equal(copy.s.time,g.s.time);
  assert.equal(copy.get(edge.id).kind,'factory');
  assert.deepEqual(copy.supply(0),g.supply(0));
}
// Stationary guns have to drop a target even if it moves just beyond reach.
{
  const g=new Match(), t=g.side(0).find(e=>e.kind==='tower');
  const far=g.spawn('scout',1,{x:t.x+157,y:t.y});
  const near=g.spawn('scout',1,{x:t.x-104,y:t.y});
  t.target=far.id;
  g.fight(t,STEP);
  assert.equal(t.target,near.id);
  assert.ok(near.hp<units.scout.hp);
}
console.log('Simulation, combat, supply, navigation and save tests passed.');


// Balance experiment for Polar Frontier. Node.js, no third-party packages.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP,GUARD,NOVA_RELOAD,NOVA_DAMAGE}=new Function(src+';return {Match,STEP,GUARD,NOVA_RELOAD,NOVA_DAMAGE}')();

// The attacker always has another available gun. Test mitigation at the HQ,
// separately from splash damage, retaliatory shots and rebuilding a lost cannon.
function sample(race,interval,spend,armor=0){
  const g=new Match(1,null,2,[race,0]), h=g.hq(0);
  const gun=g.spawn('nova',1,{x:430,y:690});
  g.s.guardSeed=728013;
  g.s.tech[0].baseA=armor;
  g.s.bodies=[h,gun];g.refresh();
  assert.equal(g.research(h,'guard'),'');
  g.installGuards(GUARD.time);g.installGuards(GUARD.charge);
  assert.ok(h.guard);
  const n=100000;
  let hit=0,returned=0,procs=0;
  const alive=[0,0,0];
  for(let i=0;i<n;i++){
    h.hp=g.maxHP(h);h.capturedNova=false;
    if(race===1)h.guardEnergy=100;
    for(let j=0;j<3;j++){
      if(j)g.installGuards(interval);
      gun.hp=g.maxHP(gun);
      const raw=g.blastDamage(h,h), damage=g.guardStrike(h,gun,raw);
      if(!j){
        hit+=damage;
        if(damage<raw)procs++;
        returned+=g.maxHP(gun)-gun.hp;
      }
      g.hit(h,damage);
      g.events.length=g.effects.length=0;
      if(h.hp<=0)break;
      alive[j]++;
      if(spend)h.capturedNova=false;
    }
  }
  const pct=v=>+(100*v/n).toFixed(2);
  return {race,interval,spend,armor,first:+(hit/n).toFixed(2),proc:pct(procs),backlash:+(returned/n).toFixed(2),survival:alive.map(pct)};
}

for(const race of [0,1,2]){
  const result=sample(race,NOVA_RELOAD,true);
  assert.ok(Math.abs(result.first-[720,495,657][race])<5);
  assert.ok(Math.abs(result.survival[1]-[36,100,51][race])<1);
  console.log(result);
}
console.log('Trap kept full after the first catch',sample(0,60,false));
console.log('Charged shield against staggered launchers',sample(1,5,true));
for(const race of [0,1,2])console.log('With armor 1',sample(race,60,true,1));

function repair(race,kind){
  const g=new Match(1,null,2,[race,0]),h=g.hq(0);
  const medic=g.spawn(kind,0,{x:h.x+77,y:h.y});
  g.s.bodies=[h,medic];g.refresh();
  g.s.bonuses=[];g.s.stock[0]=[1000,1000];
  h.hp-=NOVA_DAMAGE;
  let activations=0,fullAt=null,healed=0;
  for(let f=0;f<120/STEP;f++){
    if(race===0&&!medic.repair){
      assert.equal(g.support(medic),'');activations++;
    }
    if(race===1&&medic.energy>=60&&!(medic.fieldUntil>g.s.time)){
      assert.equal(g.support(medic),'');activations++;
    }
    if(race===2&&!medic.skillCD&&medic.hp>95){
      assert.equal(g.useSkill(medic,'blood',h),'');activations++;
    }
    g.step();
    if(h.hp>=g.maxHP(h)&&fullAt===null){fullAt=+(g.s.time-STEP).toFixed(2);break;}
    if(f+1===60/STEP)healed=+(h.hp-900).toFixed(1);
  }
  return {race,kind,fullAt,after60:fullAt!==null&&fullAt<60?900:healed,crystals:1000-g.s.stock[0][0],activations};
}
for(const [race,k] of [[0,'drone'],[0,'healer'],[1,'healer'],[2,'healer']]){
  const result=repair(race,k);
  if(!race)assert.equal(result.crystals,150);
  console.log(result);
}

// node tests/balance16.cjs — unit and weapon rules for 1.6, independent of win rates.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=readFileSync(join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP}=new Function(source+'\nreturn {Match,STEP}')();
const near=(value,want)=>assert.ok(Math.abs(value-want)<1e-7,'expected '+want+', got '+value);

function field(){
  const g=new Match(1,null,3,[0,1,2]);
  g.s.bonuses=[];
  const unit=(team,kind)=>g.side(team).find(e=>e.kind===kind);
  return {g,unit,hawk:unit(0,'wing'),nimbus:unit(1,'wing')};
}

test('Initial armies and factory reinforcements use the same faction stats',()=>{
  const {g,unit}=field();
  const check=(e,hp,shield,damage)=>{
    assert.deepEqual([e.hp,g.maxHP(e),e.shield||0,g.armor(e),g.attackPower(e)],
      [hp,hp,shield,shield,damage]);
  };
  for(const team of [0,1,2]){
    check(unit(team,'tank'),team===2?345:285,[64,90,0][team],38);
    check(unit(team,'scout'),118,team===1?20:0,team===1?9:10);
    check(unit(team,'wing'),team===2?124:142,[38,58,0][team],team===2?12:16);
  }
  const start=g.s.id;
  assert.equal(g.produce(unit(1,'factory'),'scout'),'');
  assert.equal(g.produce(unit(2,'factory'),'tank'),'');
  for(let f=0;f<8/STEP;f++)g.step();
  check(g.side(1).find(e=>e.id>start&&e.kind==='scout'),118,20,9);
  check(g.side(2).find(e=>e.id>start&&e.kind==='tank'),345,0,38);
});

test('Bastion survives nine standard tank hits without regeneration, falls on the tenth',()=>{
  const {g,unit}=field(), tank=unit(0,'tank'), bastion=unit(2,'tank');
  for(let i=0;i<9;i++)g.shoot(tank,bastion);
  assert.equal(bastion.hp,3);
  assert.equal(g.s.kills[0],0);
  g.shoot(tank,bastion);
  assert.ok(bastion.hp<=0);
  assert.equal(g.s.kills[0],1);
});

test('Lumen scout hits for nine and a reactor restores only its new shield capacity',()=>{
  const {g,unit}=field(), relay=unit(1,'relay'), bastion=unit(2,'tank');
  const scout=g.spawn('scout',1,{x:relay.x+45,y:relay.y});
  g.shoot(scout,bastion);
  assert.equal(bastion.hp,336);
  g.hit(scout,23);
  assert.equal(g.pulse(relay),'');
  assert.deepEqual([scout.shield,scout.hp],[20,115]);
});

test('Plasma consumes only the part of the shot needed to break the personal shield',()=>{
  const {g,hawk,nimbus}=field();
  // [initial shield, remaining shield, hull damage] for a 16-point shot.
  for(const [start,left,damage] of [[58,34,0],[24,0,0],[20,0,8/3],[6,0,12],[0,0,16]]){
    nimbus.shield=start;
    nimbus.hp=g.maxHP(nimbus);
    g.shoot(hawk,nimbus);
    near(nimbus.shield,left);
    near(nimbus.hp,142-damage);
  }
});

test('Weapon upgrades, armor and pickups apply once, including on partial shield breaks',()=>{
  const {g,hawk,nimbus,unit}=field();
  g.s.tech[0].airD=2;
  g.s.tech[1].airA=1;
  g.s.tech[1].groundA=3;
  g.shoot(hawk,nimbus);
  near(nimbus.shield,58-16*1.30*.90*1.5);
  assert.equal(nimbus.hp,142);
  const scout=unit(1,'scout');
  hawk.buff='burst';
  g.shoot(hawk,scout);
  assert.equal(hawk.buff,undefined);
  near(scout.shield,0);
  near(scout.hp,118-(16*1.30*.70*8-20/1.5));
});

test('Plasma follows a captured Hawk, while technology follows its commander',()=>{
  const {g,hawk,nimbus}=field();
  g.transfer(hawk,2);
  g.s.tech[2].airD=1;
  g.shoot(hawk,nimbus);
  near(nimbus.shield,58-16*1.15*1.5);
  g.transfer(nimbus,0);
  const target=g.spawn('tank',1,nimbus);
  g.shoot(nimbus,target);
  assert.equal(target.shield,90-16);
});

test('Other aircraft and tanks deal normal damage to personal shields',()=>{
  const {g,unit}=field(), target=unit(1,'tank');
  for(const [kind,team,damage] of [['wing',2,12],['cruiser',0,72],['tank',0,38]]){
    target.shield=90;
    g.shoot(g.spawn(kind,team,unit(team,'factory')),target);
    assert.deepEqual([target.shield,target.hp],[90-damage,285]);
  }
});

test('An illusory Hawk cannot strip shields and plasma cannot discharge an HQ guard',()=>{
  const {g,hawk,unit}=field(), spy=g.spawn('spy',1,{x:475,y:590});
  assert.ok(g.makeCopy(spy,hawk));
  const decoy=g.all.at(-1), tank=unit(0,'tank');
  assert.ok(decoy.illusion);
  g.shoot(decoy,tank);
  assert.deepEqual([tank.shield,tank.hp],[64,285]);
  const h=g.hq(1);
  h.guard=true;
  h.guardEnergy=100;
  g.shoot(hawk,h);
  assert.deepEqual([h.hp,h.guardEnergy],[1800-16,100]);
});

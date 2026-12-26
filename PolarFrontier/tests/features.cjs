// Run with node tests/features.cjs. These checks exercise the same simulation
// and order validation used by solo games and the Android room owner.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const script = file => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
const load = new Function('window', `
  let game, elapsed=0, lastView='';
  ${script('engine.js')}
  ${script('network.js')}
  return {
    start(players, races, data) {
      game = new Match(1, data, players, races);
      return game;
    },
    receive(t, packet) {
      // Emulate a room after the initial UI handoff.
      me=t;
      lan.role='client';
      lan.playing=true;
      lan.peer=packet.slots[t];
      lan.snapshot(packet);
    },
    applyOrder, units, STEP, dist, lan, objective, enemyBases,
    get ore(){return ore;},
    NOVA_RELOAD, NOVA_DELAY,
  };
`);

function match(players = 2, races = [0,1,2], data = null) {
  const messages = [];
  const api = load({PolarLAN:{send(to,payload){messages.push({to,...JSON.parse(payload)});}}});
  const g = api.start(players,races,data);
  const unit = (t,k) => g.side(t).find(e=>e.kind===k);
  const order = (owner, actor, cmd, details={}) =>
    api.applyOrder(owner,{cmd, ids:[actor.id], ...details});
  function tick(seconds) {
    for(let i=0;i<Math.round(seconds/api.STEP);i++)g.step();
  }
  return {g,unit,order,tick,messages,...api};
}
const ok = reason => assert.equal(reason,'');
const clone = object => JSON.parse(JSON.stringify(object));
function check(title, fn) {
  fn();
  console.log('OK',title);
}

check('remote HQ needs a nearby drone, grants supply only on completion, receives ore from new drone',()=>{
  const {g,ore,unit,order,tick,dist,units,STEP} = match();
  for(const d of g.side(0).filter(e=>e.kind==='drone'))g.set(d,'idle');
  const d=unit(0,'drone'), main=g.hq(), p={x:700,y:623};
  assert.ok(order(0,d,'build',{kind:'hq',p}));
  assert.deepEqual(g.s.stock[0],[380,95]);
  ok(order(0,d,'move',{p:{x:617,y:651}}));
  tick(14);
  ok(order(0,d,'build',{kind:'hq',p}));
  const second=g.all.at(-1);
  assert.equal(second.kind,'hq');
  assert.deepEqual(g.s.stock[0],[80,30]);
  assert.equal(g.hq(0,p),main);
  assert.equal(g.supply(0).cap,24);
  assert.ok(order(0,second,'produce',{kind:'drone'}));
  tick(units.hq.time-STEP);
  assert.equal(g.bases(0).length,1);
  tick(STEP);
  assert.equal(g.hq(0,p),second);
  assert.equal(g.bases(0).length,2);
  assert.equal(g.supply(0).cap,40);
  ok(order(0,second,'rally',{p:ore[6],node:6}));
  ok(order(0,second,'produce',{kind:'drone'}));
  tick(units.drone.time);
  const miner=g.all.at(-1);
  assert.equal(miner.kind,'drone');
  assert.equal(miner.order,'gather');
  assert.equal(miner.mine,6);
  assert.equal(main.rally,undefined);
  tick(5);
  assert.equal(miner.drop,second.id);
  assert.ok(dist(miner,second)<110);
  assert.deepEqual(g.s.stock[0],[42,30]);
  const snapshot=match(2,[],clone(g.s));
  assert.equal(snapshot.g.get(second.id).rally.node,6);
  assert.equal(snapshot.g.get(miner.id).mine,6);
  tick(3);
  assert.equal(miner.cargo,12);
  second.hp=0;
  g.destroy(unit(1,'tank'),second);
  g.removeDead();
  assert.equal(g.hq(0,p),main);
  tick(1);
  assert.equal(miner.drop,main.id);
  assert.equal(g.s.result,null);
  assert.equal(g.supply(0).cap,24);
});

check('a hidden enemy does not reveal itself by blocking construction',()=>{
  const {g,order,dist}=match();
  const p={x:353,y:757};
  const spy=g.spawn('spy',1,p);
  assert.ok(g.location(0,'tower',p));
  ok(order(1,spy,'cloak',{on:true}));
  ok(order(0,g.hq(),'build',{kind:'tower',p}));
  assert.ok(spy.cloaked && !g.visible(spy,0) && dist(spy,p)>21);
});

check('terrain and amber rallies apply to subsequent drones independently of factory and existing miners',()=>{
  const {g,ore,unit,order,tick,dist}=match();
  const h=g.hq(), factory=unit(0,'factory');
  const marker={x:271,y:563};
  ok(order(0,h,'rally',{p:marker}));
  ok(order(0,factory,'rally',{p:{x:495,y:552}}));
  assert.notDeepEqual(factory.rally,h.rally);
  assert.ok(order(1,h,'rally',{p:ore[3],node:3}));
  assert.ok(order(0,unit(0,'drone'),'rally',{p:marker}));
  ok(order(0,h,'produce',{kind:'drone'}));
  tick(11);
  const walker=g.all.at(-1);
  assert.equal(walker.order,'idle');
  assert.ok(dist(walker,marker)<7);
  ok(order(0,h,'rally',{p:ore[3],node:3}));
  ok(order(0,h,'produce',{kind:'drone'}));
  tick(6);
  assert.equal(g.all.at(-1).mine,3);
  assert.equal(walker.order,'idle');
  assert.equal(unit(0,'drone').mine,0);
});

check('spy training, stealth, suppression of both attack directions, energy drain and recovery',()=>{
  const {g,unit,order,tick,units,STEP}=match();
  const factory=unit(0,'factory');
  assert.ok(order(0,g.hq(),'produce',{kind:'spy'}));
  ok(order(0,factory,'produce',{kind:'spy'}));
  tick(units.spy.time+STEP);
  const spy=g.all.at(-1);
  assert.equal(spy.kind,'spy');
  assert.equal(spy.energy,100);
  assert.equal(spy.cloaked,false);
  Object.assign(spy,{x:743,y:647});
  const foe=g.spawn('scout',1,{x:793,y:647});
  ok(order(1,foe,'focus',{enemy:spy.id,p:spy}));
  ok(order(0,spy,'focus',{enemy:foe.id,p:foe}));
  assert.equal(g.visible(spy,1),true);
  assert.ok(order(1,spy,'cloak',{on:true}));
  assert.ok(order(0,factory,'cloak',{on:true}));
  ok(order(0,spy,'cloak',{on:true}));
  assert.equal(g.visible(spy,0),true);
  assert.equal(g.visible(spy,1),false);
  assert.equal(foe.target,0);
  assert.equal(spy.target,0);
  assert.ok(order(1,foe,'focus',{enemy:spy.id,p:spy}));
  tick(5);
  assert.ok(Math.abs(spy.energy-80)<1e-6);
  assert.equal(spy.hp,units.spy.hp);
  assert.equal(foe.shield,g.armor(foe));
  assert.equal(foe.hp,units.scout.hp);
  const copy=match(2,[],clone(g.s));
  assert.equal(copy.g.get(spy.id).cloaked,true);
  assert.equal(copy.g.get(spy.id).energy,spy.energy);
  ok(order(0,spy,'focus',{enemy:foe.id,p:foe}));
  assert.equal(spy.cloaked,false);
  assert.equal(g.visible(spy,1),true);
  ok(order(0,spy,'cloak',{on:true}));
  tick(20-STEP);
  assert.equal(spy.cloaked,true);
  tick(STEP);
  assert.equal(spy.energy,0);
  assert.equal(spy.cloaked,false);
  assert.ok(order(0,spy,'cloak',{on:true}));
  foe.hp=0;
  g.removeDead();
  tick(4);
  assert.ok(Math.abs(spy.energy-12)<1e-6);
  ok(order(0,spy,'cloak',{on:true}));
  tick(1);
  ok(order(0,spy,'cloak',{on:false}));
  tick(35);
  assert.equal(spy.energy,100);
});

check('shield spillover, recharge delay and human repair at HQ only',()=>{
  const {g,unit,tick,units}=match();
  const tank=unit(0,'tank'), foe=unit(1,'tank');
  assert.equal(g.armor(unit(0,'scout')),0);
  assert.equal(unit(0,'wing').shield,38);
  assert.equal(tank.shield,64);
  g.shoot(foe,tank);
  assert.equal(tank.shield,26);
  assert.equal(tank.hp,units.tank.hp);
  g.shoot(foe,tank);
  assert.equal(tank.shield,0);
  const damaged=units.tank.hp-12;
  assert.equal(tank.hp,damaged);
  assert.ok(g.effects.some(f=>f.type==='shield'));
  tick(3.9);
  assert.equal(tank.hp,damaged);
  tick(.8);
  assert.ok(tank.hp>damaged);
  assert.equal(tank.shield,0);
  tick(1);
  assert.ok(tank.shield>0);
  tank.x=634;tank.y=604;
  tank.hp=200;
  tick(20);
  assert.equal(tank.shield,64);
  assert.equal(tank.hp,200);
});

check('Lumen pulse affects only nearby allies and has a cooldown',()=>{
  const {g,unit,order,tick}=match(2,[1,0]);
  for(const b of g.side(0).filter(b=>b.lastHit!==undefined)){
    assert.ok(b.shield>0);
  }
  const relay=unit(0,'relay'),ally=unit(0,'tank'),distant=unit(0,'wing');
  assert.ok(order(1,unit(1,'relay'),'pulse'));
  distant.shield=0;
  ally.shield=0;
  const other=g.spawn('tank',1,{x:345,y:810});
  other.shield=1;
  ok(order(0,relay,'pulse'));
  assert.equal(ally.shield,g.armor(ally));
  assert.equal(other.shield,1);
  assert.equal(distant.shield,0);
  assert.ok(order(0,relay,'pulse'));
  other.hp=0;g.removeDead();
  tick(36);
  ok(order(0,relay,'pulse'));
});

check('Chitin health regeneration, slow and speed restoration',()=>{
  const {g,unit,tick,order,units}=match(2,[2,0]);
  const scout=unit(0,'scout'), rover=unit(1,'scout');
  assert.equal(g.armor(unit(0,'tank')),0);
  scout.hp=60;
  scout.lastHit=0;
  g.shoot(scout,rover);
  assert.equal(rover.slowUntil,3);
  Object.assign(rover,{x:700,y:565});
  ok(order(1,rover,'move',{p:{x:1020,y:565}}));
  tick(1);
  assert.equal(scout.hp,60);
  assert.ok(Math.abs(rover.x-700-.65*units.scout.speed)<1);
  tick(2.2);
  assert.ok(scout.hp>60);
  const x=rover.x;
  tick(1);
  assert.ok(Math.abs(rover.x-x-units.scout.speed)<1);
  tick(20);
  assert.equal(scout.hp,units.scout.hp);
});

check('orbital cannon construction, vision from a cloaked spy, delayed strike and recharge',()=>{
  const {g,unit,order,tick,units,STEP,NOVA_DELAY,NOVA_RELOAD}=match();
  const h=g.hq(), victim=unit(1,'factory'), place={kind:'nova',p:{x:250,y:547}};
  assert.ok(order(0,h,'build',place));
  g.s.stock[0]=units.nova.cost.slice();
  ok(order(0,h,'build',place));
  assert.deepEqual(g.s.stock[0],[0,0]);
  const cannon=unit(0,'nova');
  tick(units.nova.time-STEP);
  assert.ok(order(0,cannon,'launch',{enemy:victim.id}));
  tick(STEP);
  assert.equal(cannon.build,0);
  assert.ok(order(0,cannon,'launch',{enemy:h.id}));
  assert.ok(order(0,cannon,'launch',{enemy:victim.id}));
  const spy=g.spawn('spy',0,{x:victim.x-100,y:victim.y});
  ok(order(0,spy,'cloak',{on:true}));
  assert.ok(order(0,cannon,'launch',{enemy:unit(1,'scout').id}));
  ok(order(0,cannon,'launch',{enemy:victim.id}));
  assert.equal(g.s.strikes.length,1);
  assert.equal(cannon.cooldown,NOVA_RELOAD);
  assert.ok(g.events.some(m=>m.team===1&&m.sound==='alarm'));
  assert.ok(order(0,cannon,'launch',{enemy:victim.id}));
  tick(NOVA_DELAY-STEP);
  assert.equal(victim.hp,units.factory.hp);
  const copy=match(2,[],clone(g.s));
  copy.tick(STEP);
  assert.equal(copy.g.get(victim.id).hp,20);
  assert.equal(copy.g.s.strikes.length,0);
  tick(STEP);
  assert.equal(g.get(victim.id).hp,units.factory.hp-900);
  assert.equal(g.get(victim.id).hp,copy.g.get(victim.id).hp);
  assert.equal(g.s.strikes.length,0);
  assert.equal(g.get(spy.id),undefined);
  assert.ok(g.s.kills[0]>=1);
  tick(NOVA_RELOAD-NOVA_DELAY+STEP);
  assert.ok(cannon.cooldown<=0);
  assert.equal(g.s.result,null);
});

check('losing the orbital launcher during charge cancels the strike',()=>{
  const {g,unit,order,tick,NOVA_DELAY}=match();
  const cannon=g.spawn('nova',0,{x:250,y:547});
  const spy=g.spawn('spy',0,{x:1235,y:278});
  ok(order(0,spy,'cloak',{on:true}));
  const target=g.hq(1);
  ok(order(0,cannon,'launch',{enemy:target.id}));
  cannon.hp=0;
  g.destroy(unit(1,'tank'),cannon);
  g.removeDead();
  tick(NOVA_DELAY+1);
  assert.equal(g.s.strikes.length,0);
  assert.equal(g.hq(1),target);
  assert.equal(g.s.result,null);
});

check('solo victory requires the last completed HQ, even if a third HQ is being built',()=>{
  const {g,unit,objective,enemyBases}=match(0);
  const first=g.hq(1), backup=g.spawn('hq',1,{x:1157,y:424});
  const construction=g.spawn('hq',1,{x:1023,y:512});
  construction.build=5;
  g.refresh();
  assert.deepEqual(enemyBases().map(b=>b.id),[first.id,backup.id]);
  first.hp=1;
  g.shoot(unit(0,'tank'),first);g.removeDead();
  assert.equal(g.s.result,null);
  assert.equal(objective(),backup);
  assert.equal(g.hq(1),backup);
  backup.hp=1;
  g.shoot(unit(0,'tank'),backup);g.removeDead();
  assert.equal(g.s.result,'win');
  assert.deepEqual(g.s.lastBase,{x:backup.x,y:backup.y});
});

check('LAN lobby ties each race to the correct guest even if an earlier player leaves',()=>{
  const {lan,messages}=match(0);
  lan.role='host';
  lan.races={0:2};
  lan.slots=[0];
  const race=(id,race)=>lan.dispatch({type:'data',id,data:JSON.stringify({op:'race',race})});
  lan.dispatch({type:'join',id:1});
  lan.dispatch({type:'join',id:2});
  race(1,0);race(2,42);
  assert.equal(lan.ready(),false);
  race(2,1);
  assert.equal(lan.ready(),true);
  lan.dispatch({type:'left',id:1});
  const last=messages.at(-1);
  assert.equal(last.op,'room');
  assert.deepEqual(last.slots.map(id=>last.races[id]),[2,1]);
  lan.dispatch({type:'join',id:1});
  assert.equal(lan.ready(),false);
});

check('LAN cloaking filters snapshots, owner keeps spy, spectators see it, final HQ determines winner',()=>{
  const {g,unit,lan,order,tick,messages,NOVA_DELAY}=match(3,[1,2,0]);
  lan.slots=[0,1,2];lan.role='host';lan.playing=true;
  const attacker=g.spawn('nova',2,{x:687,y:260});
  // Put the scout inside the lethal part of the blast, not merely the warning ring.
  const spy=g.spawn('spy',2,{x:352,y:749});
  ok(order(2,spy,'cloak',{on:true}));
  const first=g.hq(0);
  const backup=g.spawn('hq',0,{x:343,y:837});
  g.refresh();
  lan.broadcast();
  const packet=t=>messages.filter(m=>m.to===t&&m.op==='state').at(-1);
  assert.ok(!packet(1).state.bodies.some(e=>e.id===spy.id));
  assert.ok(packet(2).state.bodies.some(e=>e.id===spy.id&&e.cloaked));
  assert.deepEqual(packet(2).state.races,[1,2,0]);
  const guest=match(3),victim=match(3);
  guest.receive(2,packet(2));
  victim.receive(1,packet(1));
  assert.equal(guest.g.get(spy.id).energy,100);
  assert.equal(victim.g.get(spy.id),undefined);
  ok(order(2,attacker,'launch',{enemy:first.id}));
  lan.broadcast();
  guest.receive(2,packet(2));
  assert.equal(guest.g.s.strikes[0].id,first.id);
  tick(NOVA_DELAY);
  assert.equal(g.hq(0),first);
  assert.equal(first.hp,900);
  assert.equal(g.get(spy.id),undefined);
  const scout=g.spawn('spy',2,{x:first.x+185,y:first.y});
  ok(order(2,scout,'cloak',{on:true}));
  attacker.cooldown=0;
  ok(order(2,attacker,'launch',{enemy:first.id}));
  tick(NOVA_DELAY);
  assert.equal(g.hq(0),backup);
  assert.deepEqual(g.s.removed,[]);
  const v=g.hq(1);
  v.hp=1;
  g.shoot(unit(2,'tank'),v);g.removeDead();
  assert.deepEqual(g.s.removed,[1]);
  assert.equal(g.s.winner,-1);
  assert.equal(g.s.result,null);
  assert.equal(g.side(1).length,0);
  assert.ok(order(1,backup,'produce',{kind:'drone'}));
  lan.broadcast();
  assert.ok(packet(1).state.bodies.some(e=>e.id===scout.id));
  victim.receive(1,packet(1));
  assert.equal(victim.g.get(scout.id).cloaked,true);
  backup.hp=1;
  g.shoot(unit(2,'tank'),backup);g.removeDead();
  assert.equal(g.s.winner,2);
  assert.equal(g.s.result,'lose');
  assert.ok(!g.side(0).length);
  lan.broadcast();
  guest.receive(2,packet(2));
  victim.receive(1,packet(1));
  assert.equal(guest.g.s.result,'win');
  assert.equal(victim.g.s.result,'lose');
});

check('existing solo saves migrate to human armor defaults without losing their supply or queues',()=>{
  const {g,unit,order}=match(0);
  ok(order(0,unit(0,'factory'),'produce',{kind:'tank'}));
  const old=clone(g.s);
  delete old.races;delete old.strikes;
  for(const b of old.bodies){delete b.shield;delete b.lastHit;}
  const loaded=match(0,[],old);
  assert.deepEqual(loaded.g.s.races,[0,0]);
  assert.deepEqual(loaded.g.s.strikes,[]);
  assert.equal(loaded.unit(0,'tank').shield,64);
  assert.deepEqual(loaded.unit(0,'factory').queue,['tank']);
  assert.deepEqual(loaded.g.supply(0),g.supply(0));
});

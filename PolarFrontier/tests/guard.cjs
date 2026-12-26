// node tests/guard.cjs — use the host's real orders, step clock and LAN snapshots.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=name=>readFileSync(join(__dirname,'../web',name),'utf8');
const runtime=new Function('window','races','data',`
  let elapsed=0,lastView='';
  ${source('engine.js')}
  ${source('network.js')}
  const game=new Match(1,data,races.length,races);
  return {game,STEP,NOVA_DELAY,applyOrder,lan,receive(t,m){me=t;lan.snapshot(m);}};
`);
const ok=reason=>assert.equal(reason,'');
const near=(value,want,tolerance=1e-5)=>assert.ok(Math.abs(value-want)<=tolerance,
  'expected '+want+' ± '+tolerance+', got '+value);

function field(races,data=null){
  const packets=[];
  const bridge={send(to,str){packets.push({to,...JSON.parse(str)});}};
  const api=runtime({PolarLAN:bridge},races,data);
  const g=api.game;
  if(!data){
    g.s.bodies=g.all.filter(b=>b.kind==='hq');
    g.s.bonuses=[];
    g.refresh();
  }
  const order=(b,cmd,extra={})=>api.applyOrder(b.team,{cmd,ids:[b.id],...extra});
  const guard=b=>order(b,'research',{key:'guard'});
  const launch=(b,q)=>order(b,'launch',{enemy:q.id});
  const tick=seconds=>{
    for(let n=Math.round(seconds/api.STEP);n>0;n--)g.step();
  };
  const reload=()=>field(races,JSON.parse(JSON.stringify(g.s)));
  // Close enough for both buildings to see each other without spotters.
  const gun=(q,team=0,dy=0)=>g.spawn('nova',team,{x:q.x+(q.x<500?165:-165),y:q.y+dy});
  return {...api,g,order,guard,launch,tick,reload,gun,packets};
}

test('Guard is paid, local to each real HQ and shares the research slot across reload',()=>{
  const {g,guard,order,tick,reload,applyOrder,STEP}=field([0,2]);
  const h=g.hq(0), foreign=g.spawn('hq',0,{x:620,y:630},0,1);
  const fake=g.spawn('hq',0,{x:850,y:630});fake.illusion=true;fake.until=60;
  const factory=g.spawn('factory',0,{x:430,y:630});
  g.refresh();
  assert.ok(applyOrder(1,{cmd:'research',key:'guard',ids:[h.id]}));
  assert.ok(guard(fake));
  assert.ok(guard(factory));
  foreign.build=1;assert.ok(guard(foreign));foreign.build=0;
  for(const stock of [[219,80],[220,79]]){
    g.s.stock[0]=[...stock];
    assert.ok(guard(h));
    assert.deepEqual(g.s.stock[0],stock);
  }
  g.s.stock[0]=[1000,500];
  ok(guard(h));
  assert.ok(guard(h));
  assert.ok(order(h,'research',{key:'baseA'}));
  ok(guard(foreign));
  assert.deepEqual(g.s.stock[0],[560,340]);
  tick(12);
  const saved=reload(), home=saved.g.get(h.id), captured=saved.g.get(foreign.id);
  near(home.study.remaining,18);
  saved.tick(18-STEP);
  assert.ok(!home.guard && !captured.guard);
  saved.tick(STEP);
  assert.ok(home.guard && captured.guard && !home.study);
  assert.ok(saved.guard(home));
  assert.deepEqual(saved.g.s.stock[0],[560,340]);
  assert.ok(!saved.g.s.tech[0].guard && !saved.g.hq(1).guard);
  ok(saved.order(home,'research',{key:'baseA'}));
  assert.ok(!saved.g.spawn('hq',0,{x:605,y:450}).guard);
  saved.tick(15);
  assert.equal(saved.g.s.tech[0].baseA,1);
  assert.equal(captured.race,1);
  near(captured.guardEnergy,100/6,.05);
  assert.ok(!home.guardEnergy);
});

test('An unprotected HQ and an unfinished installation take a normal strike',()=>{
  const {g,guard,gun,launch,tick,NOVA_DELAY}=field([0,0]);
  const h=g.hq(1), other=g.spawn('hq',1,{x:680,y:520});
  g.novaRoll=()=>0;
  ok(guard(h));
  tick(25);
  ok(launch(gun(h),h));tick(NOVA_DELAY);
  assert.equal(h.hp,900);
  assert.ok(!h.capturedNova);
  tick(2);
  assert.ok(h.guard);
  ok(launch(gun(other),other));tick(NOVA_DELAY);
  assert.equal(other.hp,900);
  assert.ok(!other.capturedNova);
});

test('Union catches below 20%, negates splash, holds one charge and fires it once without a Nova',()=>{
  const {g,guard,gun,launch,tick,reload,NOVA_DELAY}=field([1,0]);
  const h=g.hq(1), gun1=gun(h), gun2=gun(h,0,90);
  const ally=g.spawn('drone',1,{x:h.x+70,y:h.y});
  const enemy=g.spawn('drone',0,{x:h.x-70,y:h.y});
  g.novaRoll=()=>.19999;
  assert.ok(launch(h,gun1));
  ok(guard(h));tick(30);
  assert.ok(launch(h,gun1));
  ok(launch(gun1,h));tick(NOVA_DELAY);
  assert.equal(h.hp,1800);
  assert.ok(h.capturedNova);
  for(const d of [ally,enemy])assert.equal(d.hp,g.maxHP(d));
  ok(launch(gun2,h));tick(NOVA_DELAY);
  assert.equal(h.hp,900);
  assert.ok(h.capturedNova);
  for(const d of [ally,enemy])assert.ok(!g.get(d.id));
  const saved=reload(), base=saved.g.get(h.id), target=saved.g.get(gun1.id);
  assert.ok(base.capturedNova && !saved.g.side(1).some(b=>b.kind==='nova'));
  assert.ok(saved.launch(base,base));
  assert.ok(saved.launch(base,saved.g.hq(0))); // Outside vision.
  assert.ok(base.capturedNova);
  ok(saved.launch(base,target));
  assert.ok(!base.capturedNova);
  assert.ok(saved.launch(base,gun2));
  assert.equal(saved.g.s.strikes.length,1);
  saved.tick(NOVA_DELAY);
  assert.equal(target.hp,150);
});

test('At 20% the Union trap misses, and the blast still hits nearby troops',()=>{
  const {g,guard,gun,launch,tick,NOVA_DELAY}=field([0,0]);
  const h=g.hq(1);
  g.novaRoll=()=>.20;
  ok(guard(h));tick(30);
  const d=g.spawn('drone',1,{x:h.x+70,y:h.y});
  ok(launch(gun(h),h));tick(NOVA_DELAY);
  assert.ok(!h.capturedNova && !g.get(d.id));
  assert.equal(h.hp,900);
});

test('Lumen charge builds over 90 seconds, survives saves and scales only the direct armored hit',()=>{
  const {g,guard,tick,reload}=field([0,1]);
  const h=g.hq(1);
  ok(guard(h));tick(30);
  near(h.guardEnergy,0,.05);
  tick(42); // The first test strike arrives after 45 seconds of charging.
  near(h.guardEnergy,100*42/90,.05);
  g.s.tech[1].baseA=2;
  for(const [wait,roll,absorption] of [[0,.5,.225],[45,0,.4],[80,.99999,.5]]){
    const s=reload(), q=s.g.get(h.id);
    s.g.novaRoll=()=>roll;
    near(q.guardEnergy,h.guardEnergy);
    s.tick(wait);
    if(wait>45)near(q.guardEnergy,100);
    const d=s.g.spawn('drone',1,{x:q.x+70,y:q.y});
    ok(s.launch(s.gun(q),q));
    s.tick(s.NOVA_DELAY);
    near(q.hp,1800-720*(1-absorption),1);
    assert.ok(d.hp<=0);
    near(q.guardEnergy,0,.05);
    s.tick(9);
    near(q.guardEnergy,10,.05);
  }
});

test('Normal weapon hits and strikes at other buildings do not discharge the HQ shield',()=>{
  const {g,guard,gun,launch,tick,NOVA_DELAY}=field([0,1]);
  const h=g.hq(1);
  ok(guard(h));tick(125);
  near(h.guardEnergy,100);
  const factory=g.spawn('factory',1,{x:h.x-123,y:h.y});
  const tank=g.spawn('tank',0,{x:h.x+110,y:h.y});
  const source=gun(factory);
  g.shoot(tank,h);
  assert.equal(h.hp,1800-38);
  tank.hp=0;
  g.removeDead();
  ok(launch(source,factory));tick(NOVA_DELAY);
  assert.equal(factory.hp,20);
  assert.equal(h.hp,1800-38);
  near(h.guardEnergy,100);
});

test('Chitar rolls below 30% reduce the HQ hit by 90% and return 450–550 to the actual launcher',()=>{
  for(const [chance,variance,raw] of [[0,0,450],[.29999,.99999,550],[.1,.5,500],[.3,.5,0]]){
    const {g,guard,gun,launch,tick,NOVA_DELAY}=field([0,2]);
    const h=g.hq(1), launcher=gun(h), other=gun(h,0,90);
    g.s.tech[0].baseA=1;
    g.s.tech[1].baseA=2;
    const rolls=[chance,variance];
    g.novaRoll=()=>rolls.shift();
    ok(guard(h));tick(30);
    const d=g.spawn('drone',1,{x:h.x+70,y:h.y});
    ok(launch(launcher,h));tick(NOVA_DELAY);
    near(h.hp,1800-(raw?72:720));
    near(launcher.hp,1050-raw*.9,1);
    assert.equal(other.hp,1050);
    assert.ok(!g.get(d.id));
    assert.equal(g.s.strikes.length,0);
  }
});

test('A lethal reflection removes the launcher once and awards the kill to the defender',()=>{
  const {g,guard,gun,launch,tick,NOVA_DELAY}=field([1,2]);
  const h=g.hq(1), source=gun(h);
  source.hp=400;
  g.novaRoll=()=>0;
  ok(guard(h));tick(30);
  ok(launch(source,h));tick(NOVA_DELAY);
  assert.ok(!g.get(source.id));
  assert.deepEqual(g.s.kills,[0,1]);
  assert.equal(h.hp,1710);
  tick(1);
  assert.deepEqual(g.s.kills,[0,1]);
});

test('Snapshots agree across three peers from capture through a reflected HQ counterstrike',()=>{
  const races=[0,2,1], host=field(races);
  const {g,guard,gun,launch,tick,NOVA_DELAY,lan,packets}=host;
  const h=g.hq(0), target=g.hq(1), source=gun(h,2);
  g.spawn('factory',0,{x:target.x-160,y:target.y});
  g.refresh();
  g.novaRoll=()=>0;
  lan.slots=[0,1,2];lan.role='host';lan.playing=true;
  const guests=[1,2].map(t=>{
    const peer=field(races);
    Object.assign(peer.lan,{peer:t,role:'client',playing:true});
    peer.g.novaRoll=()=>assert.fail('guest must never roll the defense');
    return peer;
  });
  function sync(){
    packets.length=0;
    lan.broadcast();
    for(const peer of guests){
      const t=peer.lan.peer;
      peer.receive(t,packets.find(p=>p.to===t&&p.op==='state'));
      for(const b of [h,target,source]){
        const copy=peer.g.get(b.id);
        assert.deepEqual([copy.hp,copy.guard,copy.capturedNova],[b.hp,b.guard,b.capturedNova]);
      }
      assert.deepEqual(peer.g.s.strikes,g.s.strikes);
    }
  }
  ok(guard(h));ok(guard(target));tick(30);
  ok(launch(source,h));sync();tick(NOVA_DELAY);sync();
  assert.ok(h.capturedNova);
  ok(launch(h,target));sync();tick(NOVA_DELAY);sync();
  assert.equal(target.hp,1710);
  assert.equal(h.hp,1800);
  assert.equal(source.hp,1050);
  assert.ok(!h.capturedNova && !g.s.strikes.length);
});

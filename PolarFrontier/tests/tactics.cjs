// Run from the project directory with node tests/tactics.cjs.
// Each scenario owns its map, authoritative simulation and in-memory LAN bridge.
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const source = name => readFileSync(join(__dirname, '../web', name), 'utf8');
const runtime = new Function('window', `
  let game, elapsed=0, lastView='';
  ${source('engine.js')}
  ${source('network.js')}
  return {
    create(players,races,data) {
      game=new Match(1,data,players,races);
      return game;
    },
    receive(t,m){me=t;lan.snapshot(m);},
    STEP, units, stats, dist, lan, applyOrder, NOVA_DELAY, NOVA_RADIUS
  };
`);

function scenario({players=2,races=[0,1,2],data=null}={}) {
  const packets=[];
  const api=runtime({PolarLAN:{send(to,json){packets.push({to,...JSON.parse(json)});}}});
  const game=api.create(players,races,data);
  const order=(team,actor,cmd,values={})=>api.applyOrder(team,{
    cmd, ids:[actor].flat().map(e=>e.id), ...values
  });
  function tick(seconds) {
    for(let n=Math.round(seconds/api.STEP);n>0;n--)game.step();
  }
  return {...api,game,order,tick,packets};
}
const copy=state=>JSON.parse(JSON.stringify(state));
const ok=reason=>assert.equal(reason,'');

// Leave both headquarters to keep normal order validation and victory rules.
// Clear starting armies, miners and pickups so each assertion has one cause.
function field(races=[0,1],bonuses=false) {
  const scene=scenario({players:races.length,races}), g=scene.game;
  g.s.bodies=g.all.filter(e=>e.kind==='hq');
  g.refresh();
  if(!bonuses)g.s.bonuses=[];
  for(const stock of g.s.stock)stock.splice(0,2,5000,2000);
  return scene;
}
const cast=(order,e,skill,target)=>order(e.team,e,'skill',{skill,enemy:target.id});

test('Temporary hypnosis, foreign HQ, save, expiry and inherited aircraft production',()=>{
  const {game:g,order,tick,STEP}=field([1,2]);
  const spy=g.spawn('spy',0,{x:512,y:648});
  const worker=g.spawn('drone',1,{x:609,y:649});
  ok(cast(order,spy,'hypno',worker));
  assert.deepEqual([worker.team,worker.race],[0,2]);
  assert.ok(order(1,worker,'idle'));
  assert.ok(spy.energy<100);
  assert.ok(cast(order,spy,'hypno',g.hq(1)));
  // Start construction just before hypnosis expires. Completion is later.
  tick(23);
  ok(order(0,worker,'build',{kind:'hq',p:{x:700,y:623},race:1}));
  const base=g.all.at(-1);
  assert.deepEqual([base.kind,base.team,base.race],['hq',0,2]);
  const next=scenario({data:copy(g.s)}), h=next.game;
  const captured=h.get(worker.id), foreign=h.get(base.id);
  next.tick(2-STEP);
  assert.equal(captured.team,0);
  next.tick(STEP);
  assert.equal(captured.team,1);
  assert.ok(next.order(0,captured,'idle'));
  ok(next.order(1,captured,'idle'));
  assert.equal(foreign.team,0);
  next.tick(23);
  assert.ok(h.bases(0).includes(foreign));
  ok(next.order(0,foreign,'produce',{kind:'drone'}));
  next.tick(4);
  const newWorker=h.all.at(-1);
  assert.deepEqual([newWorker.kind,newWorker.team,newWorker.race],['drone',0,2]);
  ok(next.order(0,foreign,'build',{kind:'factory',p:{x:867,y:583}}));
  const factory=h.all.at(-1);
  assert.deepEqual([factory.kind,factory.race],['factory',2]);
  next.tick(12);
  const before=h.s.stock[0].slice();
  ok(next.order(0,factory,'produce',{kind:'wing',race:1}));
  assert.deepEqual(h.s.stock[0],before.map((n,i)=>n-next.stats('wing',2).cost[i]));
  next.tick(next.stats('wing',2).time);
  const wing=h.all.at(-1);
  assert.deepEqual([wing.kind,wing.race,wing.team],['wing',2,0]);
  assert.equal(wing.hp,next.stats('wing',2).hp);
  assert.equal(h.armor(wing),0);
});

test('Infection requires a different race and a visible unit, switches ownership after six seconds',()=>{
  const {game:g,order,tick,STEP}=field([2,0]);
  const spy=g.spawn('spy',0,{x:530,y:610});
  const own=g.spawn('drone',0,{x:575,y:610});
  const same=g.spawn('drone',1,{x:620,y:610},0,2);
  const target=g.spawn('drone',1,{x:625,y:640});
  const hidden=g.spawn('spy',1,{x:518,y:530});
  ok(order(1,hidden,'cloak',{on:true}));
  assert.ok(cast(order,spy,'infect',hidden));
  const distant=g.spawn('drone',1,{x:743,y:614});
  assert.ok(g.visible(distant,0));
  assert.ok(cast(order,spy,'infect',distant));
  assert.ok(cast(order,spy,'infect',same));
  assert.ok(cast(order,spy,'infect',own));
  assert.ok(cast(order,spy,'hypno',target));
  assert.equal(spy.energy,100);
  ok(cast(order,spy,'infect',target));
  assert.ok(target.infection);
  tick(6-STEP);
  assert.equal(target.team,1);
  tick(STEP);
  assert.deepEqual([target.team,target.race],[0,0]);
  assert.ok(order(1,target,'idle'));
  ok(order(0,target,'idle'));
  tick(28);
  assert.equal(target.team,0);
});

test('In a three-way battle a defeated controller returns hypnotized units and cannot convert infected ones',()=>{
  const {game:g,order,tick}=field([1,2,0]);
  const spy=g.spawn('spy',0,{x:440,y:630});
  const victim=g.spawn('drone',2,{x:510,y:641});
  const infiltrator=g.spawn('spy',0,{x:455,y:588},0,2);
  const sick=g.spawn('drone',2,{x:580,y:555});
  ok(cast(order,spy,'hypno',victim));
  ok(cast(order,infiltrator,'infect',sick));
  assert.equal(victim.team,0);
  g.eliminate(0);
  g.removeDead();
  assert.equal(victim.team,2);
  assert.ok(!victim.hypnosis);
  tick(7);
  assert.equal(sick.team,2);
  assert.ok(!sick.infection);
  assert.equal(g.side(0).length,0);
  assert.equal(g.s.winner,-1);
});

test('Conversion checks price, cancels friendly fire, keeps original shields and accepts new orders',()=>{
  const {game:g,order,tick}=field();
  const worker=g.spawn('drone',0,{x:450,y:650});
  const tank=g.spawn('tank',1,{x:545,y:650});
  const attacker=g.spawn('scout',0,{x:489,y:650});
  ok(order(0,attacker,'focus',{enemy:tank.id,p:{x:tank.x,y:tank.y}}));
  ok(order(1,tank,'focus',{enemy:attacker.id,p:{x:attacker.x,y:attacker.y}}));
  g.s.stock[0]=[74,20];
  assert.ok(cast(order,worker,'convert',tank));
  assert.equal(tank.team,1);
  g.s.stock[0]=[75,20];
  ok(cast(order,worker,'convert',tank));
  assert.deepEqual(g.s.stock[0],[0,0]);
  assert.deepEqual([tank.team,tank.race,tank.shield],[0,1,90]);
  assert.ok(order(1,tank,'hold'));
  tick(3);
  assert.equal(attacker.hp,g.maxHP(attacker));
  assert.equal(tank.shield,90);
  assert.equal(attacker.target,0);
  assert.equal(tank.target,0);
  ok(order(0,tank,'hold'));
});

test('Union spy prevents firing temporarily, then a stationary defender resumes shooting',()=>{
  const {game:g,order,tick}=field([0,2]);
  const spy=g.spawn('spy',0,{x:405,y:640});
  const enemy=g.spawn('tank',1,{x:565,y:640});
  const decoy=g.spawn('drone',0,{x:519,y:640});
  ok(order(1,enemy,'hold'));
  ok(order(0,spy,'hold'));
  ok(cast(order,spy,'jam',enemy));
  tick(7.8);
  assert.equal(decoy.hp,g.maxHP(decoy));
  tick(.6);
  assert.ok(decoy.hp<g.maxHP(decoy));
});

test('An unarmored HQ falls in two strikes, blast kills nearby aircraft and cloaked allies but weakens at the rim',()=>{
  const {game:g,order,tick,NOVA_DELAY,NOVA_RADIUS}=field();
  const h=g.hq(1), gun=g.spawn('nova',0,{x:370,y:510});
  const pilot=g.spawn('wing',1,{x:h.x+NOVA_RADIUS-2,y:h.y});
  const close=g.spawn('wing',1,{x:h.x+36,y:h.y});
  const spy=g.spawn('spy',0,{x:h.x-83,y:h.y});
  const safe=g.spawn('drone',1,{x:h.x+NOVA_RADIUS+2,y:h.y});
  const observer=g.spawn('drone',0,{x:h.x-145,y:h.y});
  const other=g.spawn('relay',1,{x:h.x,y:h.y+85});
  // Hold the aircraft still; the hidden spy gives the cannon sight.
  ok(order(1,pilot,'hold'));
  ok(order(1,close,'hold'));
  ok(order(0,spy,'cloak',{on:true}));
  ok(order(0,gun,'launch',{enemy:h.id}));
  tick(NOVA_DELAY);
  assert.ok(g.get(h.id) && h.hp===g.maxHP(h)/2);
  assert.equal(g.get(spy.id),undefined);
  assert.equal(g.get(close.id),undefined);
  assert.equal(g.get(pilot.id).hp,g.maxHP(pilot));
  near(pilot.shield,g.armor(pilot)-320*(1-((NOVA_RADIUS-2)/NOVA_RADIUS)**2));
  assert.equal(g.get(safe.id).hp,g.maxHP(safe));
  assert.equal(safe.shield,g.armor(safe));
  assert.equal(g.get(other.id).hp,g.maxHP(other));
  assert.equal(g.s.kills[0],1);
  const saved=scenario({data:copy(g.s)});
  saved.tick(60-NOVA_DELAY);
  assert.ok(saved.game.get(observer.id));
  ok(saved.order(0,saved.game.get(gun.id),'launch',{enemy:h.id}));
  saved.tick(NOVA_DELAY);
  assert.equal(saved.game.s.winner,0);
});

test('Nova uses the right armor at each distance, consumes shields first and kills an armored HQ on strike three',()=>{
  const {game:g,order,tick,NOVA_DELAY,NOVA_RADIUS}=field([0,1]);
  const h=g.hq(1), gun=g.spawn('nova',0,{x:370,y:510});
  g.spawn('drone',0,{x:h.x-160,y:h.y});
  const tank=g.spawn('tank',1,{x:h.x+NOVA_RADIUS/2,y:h.y});
  const carrier=g.spawn('cruiser',1,h);
  ok(order(1,tank,'hold'));
  ok(order(1,carrier,'hold'));
  g.s.tech[1]={groundA:2,airA:1,baseA:3};
  near(g.blastDamage(h,h),630);
  near(g.blastDamage(tank,h),192);
  near(g.blastDamage(carrier,h),288);
  near(g.blastDamage({...tank,x:h.x+NOVA_RADIUS},h),0);
  ok(order(0,gun,'launch',{enemy:h.id}));
  tick(NOVA_DELAY);
  near(tank.hp,g.maxHP(tank)+g.armor(tank)-192);
  near(carrier.hp,g.maxHP(carrier)+g.armor(carrier)-288);
  assert.equal(tank.shield,0);
  assert.equal(carrier.shield,0);
  near(h.hp,1170);
  const saved=scenario({data:copy(g.s)});
  for(const hp of [540,0]){
    saved.tick(60-NOVA_DELAY);
    const weapon=saved.game.get(gun.id);
    ok(saved.order(0,weapon,'launch',{enemy:h.id}));
    saved.tick(NOVA_DELAY);
    if(hp) {
      near(saved.game.get(h.id).hp,hp);
      assert.equal(saved.game.s.winner,-1);
    }else{
      assert.equal(saved.game.get(h.id),undefined);
      assert.equal(saved.game.s.winner,0);
    }
  }
});

test('A repair drone can prioritize a damaged HQ, persist the order and undo the first Nova hit',()=>{
  const {game:g,order,tick,NOVA_DELAY}=field([0,1]);
  const h=g.hq(0), gun=g.spawn('nova',1,{x:1200,y:300});
  g.spawn('drone',1,{x:h.x,y:h.y+115});
  ok(order(1,gun,'launch',{enemy:h.id}));
  tick(NOVA_DELAY);
  near(h.hp,900);
  const worker=g.spawn('drone',0,{x:h.x+200,y:h.y});
  const relay=g.spawn('relay',0,{x:h.x+200,y:h.y+58});
  g.hit(relay,60);
  g.refresh();
  const repair=q=>order(0,worker,'repairTarget',{enemy:q.id});
  assert.ok(repair(h)); // Auto-repair has to be on first.
  ok(order(0,worker,'support'));
  assert.ok(repair(g.hq(1)));
  assert.ok(repair(worker));
  ok(repair(h));
  const crystals=g.s.stock[0][0];
  tick(.5);
  assert.equal(worker.patient,h.id);
  assert.equal(relay.hp,g.maxHP(relay)-60);
  assert.equal(g.s.stock[0][0],crystals);
  const saved=scenario({data:copy(g.s)});
  const restored=saved.game, base=restored.get(h.id);
  assert.equal(restored.get(worker.id).patient,base.id);
  saved.tick(4);
  assert.ok(base.hp>900 && base.hp<restored.maxHP(base));
  near(base.hp-900,(crystals-restored.s.stock[0][0])*6);
  assert.equal(restored.get(relay.id).hp,g.maxHP(relay)-60);
  saved.tick(60);
  near(base.hp,1800);
  near(restored.get(relay.id).hp,restored.maxHP(relay));
  assert.equal(crystals-restored.s.stock[0][0],160);
  ok(saved.order(0,restored.get(worker.id),'support'));
  ok(saved.order(1,restored.get(gun.id),'launch',{enemy:base.id}));
  saved.tick(NOVA_DELAY);
  near(restored.get(base.id).hp,900);
  assert.equal(restored.s.winner,-1);
});

test('Druid repairs allied completed buildings in radius, including a wounded HQ, but not construction sites',()=>{
  const {game:g,order,tick}=field([1,0]);
  const h=g.hq(0), druid=g.spawn('healer',0,{x:h.x+80,y:h.y});
  const factory=g.spawn('factory',0,{x:h.x+280,y:h.y});
  const relay=g.spawn('relay',0,{x:h.x+145,y:h.y});
  const site=g.spawn('relay',0,{x:h.x+65,y:h.y+80});
  const enemy=g.spawn('relay',1,{x:h.x+65,y:h.y-80});
  site.hp=g.maxHP(site)/4;
  site.build=8;
  for(const e of [h,factory,relay,enemy])g.hit(e,100);
  ok(order(0,druid,'support'));
  tick(4);
  near(h.hp,g.maxHP(h)-44);
  near(relay.hp,g.maxHP(relay)-44);
  near(site.hp,g.maxHP(site)*.625); // Construction progress only.
  near(factory.hp,g.maxHP(factory)-100);
  near(enemy.hp,g.maxHP(enemy)-100);
  tick(4);
  near(h.hp,g.maxHP(h));
  near(relay.hp,g.maxHP(relay));
});

test('Donor pays for repairs with its own HP, never over-heals or restores enemy, unfinished or dead buildings',()=>{
  const {game:g,order,tick}=field([2,1]);
  const h=g.hq(0), donor=g.spawn('healer',0,{x:h.x+74,y:h.y});
  const relay=g.spawn('relay',0,{x:h.x+150,y:h.y});
  const enemy=g.spawn('relay',1,{x:h.x+70,y:h.y-80});
  const give=q=>cast(order,donor,'blood',q);
  assert.ok(give(h));
  g.hit(enemy,50);
  assert.ok(give(enemy));
  relay.hp=35;relay.build=8;
  assert.ok(give(relay));
  relay.build=0;relay.hp=0;
  assert.ok(give(relay));
  near(donor.hp,g.maxHP(donor));
  g.hit(h,117);
  ok(give(h));
  near(h.hp,g.maxHP(h)-22);
  near(donor.hp,g.maxHP(donor)-95);
  assert.ok(give(h));
  tick(4);
  const before=donor.hp;
  ok(give(h));
  near(h.hp,g.maxHP(h));
  near(donor.hp,before-22);
});

test('Mobile illusion has reduced health, fires no shots, consumes no supply and expires',()=>{
  const {game:g,order,tick,STEP}=field([1,0]);
  const spy=g.spawn('spy',0,{x:475,y:590});
  const source=g.spawn('tank',0,{x:380,y:590});
  const supply=g.supply(0).used;
  ok(cast(order,spy,'illusion',source));
  const decoy=g.all.at(-1);
  assert.ok(decoy.illusion && decoy.kind==='tank' && decoy.hp<source.hp);
  assert.equal(g.armor(decoy),0);
  assert.equal(g.supply(0).used,supply);
  const target=g.spawn('drone',1,{x:decoy.x+100,y:decoy.y});
  ok(order(0,spy,'hold'));
  ok(order(0,source,'hold'));
  ok(order(0,decoy,'focus',{enemy:target.id,p:{x:target.x,y:target.y}}));
  tick(35-STEP);
  assert.equal(target.hp,g.maxHP(target));
  assert.ok(g.get(decoy.id));
  tick(STEP);
  assert.equal(g.get(decoy.id),undefined);
});

test('Decoy HQ cannot construct, research, train workers, supply units or prevent defeat',()=>{
  const {game:g,order}=field([1,0]);
  const h=g.hq(0), spy=g.spawn('spy',0,{x:h.x+126,y:h.y});
  const cap=g.supply(0).cap;
  ok(cast(order,spy,'illusion',h));
  const fake=g.all.at(-1);
  assert.ok(fake.illusion && fake.kind==='hq');
  assert.equal(g.supply(0).cap,cap);
  assert.deepEqual(g.bases(0),[h]);
  assert.ok(order(0,fake,'research',{key:'airD'}));
  assert.ok(order(0,fake,'produce',{kind:'drone'}));
  assert.ok(order(0,fake,'build',{kind:'factory',p:{x:390,y:600}}));
  h.hp=1;
  g.shoot(g.spawn('wing',1,{x:373,y:630}),h);
  assert.equal(g.s.winner,1);
});

test('Repair drone walks, heals one ally per payment, stops at zero and obeys a mining order',()=>{
  const {game:g,order,tick,dist}=field();
  const bot=g.spawn('drone',0,{x:452,y:629});
  const tank=g.spawn('tank',0,{x:595,y:629});
  const wing=g.spawn('wing',0,{x:619,y:628});
  tank.hp-=60;wing.hp-=60;
  const before=tank.hp, untouched=wing.hp;
  g.s.stock[0]=[2,100];
  ok(order(0,bot,'support'));
  assert.ok(bot.repair);
  tick(.5);
  assert.ok(bot.x>452 && dist(bot,tank)>52);
  assert.deepEqual(g.s.stock[0],[2,100]);
  tick(3);
  assert.equal(tank.hp,before+12);
  assert.equal(wing.hp,untouched);
  assert.equal(bot.repair,false);
  assert.deepEqual(g.s.stock[0],[0,100]);
  g.s.stock[0]=[50,0];
  ok(order(0,bot,'support'));
  tick(5);
  assert.equal(tank.hp,g.maxHP(tank));
  assert.ok(wing.hp>untouched);
  ok(order(0,bot,'mine',{node:0}));
  assert.ok(!bot.repair && bot.order==='gather');
});

test('Druid field restores allied health and energy only in range and consumes the caster’s energy',()=>{
  const {game:g,order,tick}=field([1,0]);
  const druid=g.spawn('healer',0,{x:480,y:609});
  const ally=g.spawn('spy',0,{x:545,y:610});
  const far=g.spawn('drone',0,{x:680,y:633});
  const enemy=g.spawn('drone',1,{x:402,y:624});
  for(const u of [ally,far,enemy])u.hp=20;
  ally.energy=10;
  ok(order(0,ally,'hold'));
  ok(order(0,druid,'support'));
  assert.equal(druid.energy,40);
  assert.ok(order(0,druid,'support'));
  tick(2);
  assert.ok(ally.hp>=47 && ally.energy>=25);
  assert.equal(enemy.hp,20);
  assert.equal(far.hp,20);
  tick(11);
  assert.ok(order(0,druid,'support'));
  tick(8);
  ok(order(0,druid,'support'));
});

test('Donor transfers its own life, cannot kill itself or heal enemies, then regenerates',()=>{
  const {game:g,order,tick}=field([2,0]);
  const donor=g.spawn('healer',0,{x:512,y:620});
  const ally=g.spawn('tank',0,{x:587,y:626});
  const enemy=g.spawn('drone',1,{x:515,y:580});
  ally.hp=50;enemy.hp=18;donor.hp=33;
  assert.ok(cast(order,donor,'blood',enemy));
  ok(cast(order,donor,'blood',ally));
  assert.deepEqual([donor.hp,ally.hp],[1,82]);
  assert.ok(cast(order,donor,'blood',ally));
  tick(5);
  assert.ok(donor.hp>100);
  const before=ally.hp;
  ok(cast(order,donor,'blood',ally));
  assert.equal(ally.hp,before+95);
});

test('Union battleship has heavy armor, no hangar and no auto-spawns',()=>{
  const {game:g,order,tick}=field();
  const factory=g.spawn('factory',0,{x:441,y:659});
  g.refresh();
  ok(order(0,factory,'produce',{kind:'healer'}));
  ok(order(0,factory,'cancel'));
  ok(order(0,factory,'produce',{kind:'cruiser'}));
  tick(31);
  const titan=g.all.at(-1);
  assert.equal(titan.kind,'cruiser');
  assert.ok(titan.hp>=1000 && titan.shield>=250);
  assert.ok(order(0,titan,'produce',{kind:'escort'}));
  tick(9);
  assert.equal(g.fleet(titan).length,0);
});

test('A buried Chitar spy stays hidden and recharges without moving, shooting or casting',()=>{
  const {game:g,order,tick}=field([2,0]);
  const spy=g.spawn('spy',0,{x:610,y:625});
  const worker=g.spawn('drone',1,{x:670,y:625});
  const foreign=g.spawn('spy',1,{x:1030,y:624});
  const origin=[spy.x,spy.y];
  assert.ok(order(1,foreign,'burrow',{on:true}));
  spy.energy=15;
  ok(order(0,spy,'cloak',{on:true}));
  ok(order(0,spy,'burrow',{on:true}));
  assert.ok(spy.buried && !spy.cloaked && g.visible(spy,0) && !g.visible(spy,1));
  assert.ok(order(0,spy,'cloak',{on:true}));
  // A box selection that includes the spy must leave its hiding place intact.
  const wing=g.spawn('wing',0,{x:330,y:605});
  ok(order(0,[spy,wing],'move',{p:{x:180,y:510}}));
  tick(10);
  assert.deepEqual([spy.x,spy.y],origin);
  assert.ok(wing.x<330 && spy.energy>=40);
  assert.equal(worker.hp,g.maxHP(worker));
  assert.ok(cast(order,spy,'infect',worker));
  const saved=scenario({data:copy(g.s)}), restored=saved.game.get(spy.id);
  assert.ok(restored.buried && !saved.game.visible(restored,1));
  ok(saved.order(0,restored,'burrow',{on:false}));
  assert.ok(!restored.buried && saved.game.visible(restored,1));
  ok(cast(saved.order,restored,'infect',saved.game.get(worker.id)));
});

test('After two safe seconds Chitar spies regenerate ten percent underground and three percent above ground',()=>{
  const {game:g,order,tick,STEP}=field([2,0]);
  const spy=g.spawn('spy',0,{x:610,y:625});
  const full=g.maxHP(spy);
  g.hit(spy,full*.6);
  ok(order(0,spy,'burrow',{on:true}));
  tick(2-STEP);
  near(spy.hp,full*.4);
  tick(2*STEP);
  const underground=spy.hp;
  tick(1);
  near(spy.hp-underground,full*.10);
  ok(order(0,spy,'burrow',{on:false}));
  const surfaced=spy.hp;
  tick(1);
  near(spy.hp-surfaced,full*.03);
  tick(20);
  near(spy.hp,full);
});

test('Radar reveals cloaked and buried spies only to the scanning peer, even in LAN snapshots',()=>{
  const {game:g,order,lan,packets,tick}=field([2,0,1]);
  const titan=g.spawn('cruiser',1,{x:825,y:600});
  const bot=g.spawn('healer',1,{x:855,y:625});
  const buried=g.spawn('spy',0,{x:525,y:600});
  const cloaked=g.spawn('spy',0,{x:610,y:600});
  const outside=g.spawn('spy',0,{x:1126,y:600});
  const interceptor=g.spawn('cruiser',2,{x:690,y:600});
  ok(order(1,titan,'hold'));
  ok(order(2,interceptor,'hold'));
  assert.ok(order(2,interceptor,'radar'));
  ok(order(0,[buried,outside],'burrow',{on:true}));
  ok(order(0,cloaked,'cloak',{on:true}));
  lan.slots=[0,1,2];lan.role='host';lan.playing=true;
  const guest=scenario({players:3,races:[2,0,1]});
  guest.lan.peer=1;guest.lan.playing=true;guest.lan.role='client';
  function snapshot(scanning){
    assert.equal(g.detection(titan),scanning?300:0);
    packets.length=0;lan.broadcast();
    const update=t=>packets.find(p=>p.to===t && p.op==='state');
    guest.receive(1,update(1));
    assert.equal(guest.game.get(bot.id).race,0);
    for(const spy of [buried,cloaked,outside]){
      const detected=scanning && spy!==outside;
      assert.equal(g.visible(spy,1),detected);
      assert.equal(!!guest.game.get(spy.id),detected);
      assert.equal(update(2).state.bodies.some(b=>b.id===spy.id),false);
    }
  }
  snapshot(false);
  ok(order(1,titan,'radar'));
  snapshot(true);
  tick(1);
  near(titan.energy,95);
  ok(order(1,titan,'radar'));
  snapshot(false);
  tick(1);
  near(titan.energy,99);
  titan.energy=5;
  ok(order(1,titan,'radar'));
  tick(1);
  near(titan.energy,0);
  assert.ok(!titan.radar);
  snapshot(false);
});

test('Druid radar at 260 competes with the healing field, drains five per second and recovers three',()=>{
  const {game:g,order,tick}=field([2,1]);
  const druid=g.spawn('healer',1,{x:790,y:625});
  const buried=g.spawn('spy',0,{x:530,y:625});
  const cloaked=g.spawn('spy',0,{x:1000,y:650});
  const outside=g.spawn('spy',0,{x:1051,y:625});
  ok(order(0,[buried,outside],'burrow',{on:true}));
  ok(order(0,cloaked,'cloak',{on:true}));
  const toggle=()=>order(1,druid,'radar');
  const heal=()=>order(1,druid,'support');
  function detected(on){
    assert.equal(g.detection(druid),on?260:0);
    assert.equal(g.visible(buried,1),on);
    assert.equal(g.visible(cloaked,1),on);
    assert.ok(!g.visible(outside,1));
  }
  detected(false);
  ok(toggle());
  detected(true);
  assert.ok(heal());
  tick(2);
  near(druid.energy,90);
  ok(toggle());
  detected(false);
  tick(1);
  near(druid.energy,93);
  ok(heal());
  near(druid.energy,33);
  assert.ok(toggle());
  detected(false);
  tick(13);
  druid.energy=5;
  ok(toggle());
  tick(1);
  near(druid.energy,0);
  detected(false);
  assert.ok(toggle());
});

test('Queen detection extends from 30 to 270 with live bees and updates per-peer LAN visibility',()=>{
  const {game:g,order,lan,packets}=field([2,2,1]);
  const queen=g.spawn('cruiser',1,{x:825,y:610});
  const probes=[30,46,270,271].map((distance,i)=>
    g.spawn('spy',0,{x:queen.x+(i%2?distance:-distance),y:queen.y}));
  ok(order(0,probes.slice(0,2),'cloak',{on:true}));
  ok(order(0,probes.slice(2),'burrow',{on:true}));
  lan.slots=[0,1,2];lan.role='host';lan.playing=true;
  function check(radius,visibleCount){
    assert.equal(g.detection(queen),radius);
    packets.length=0;lan.broadcast();
    const sees=(team,spy)=>packets.find(p=>p.to===team && p.op==='state').state.bodies.some(b=>b.id===spy.id);
    for(const [i,spy] of probes.entries()){
      assert.equal(g.visible(spy,1),i<visibleCount);
      assert.equal(sees(1,spy),i<visibleCount);
      assert.ok(!sees(2,spy));
    }
  }
  check(0,0);
  ok(order(1,queen,'sense'));
  assert.ok(order(1,queen,'sense'));
  check(30,1);
  const hatch=()=>{g.spawn('escort',1,queen).parent=queen.id;};
  hatch();
  check(46,2);
  for(let i=1;i<5;i++)hatch();
  check(110,2);
  for(let i=5;i<10;i++)hatch();
  check(190,2);
  for(let i=10;i<15;i++)hatch();
  check(270,3);
  g.fleet(queen)[0].hp=0;
  check(254,2);
  g.s.time=11.99;check(254,2);
  g.s.time=12;check(0,0);
  g.s.time=35.99;assert.ok(order(1,queen,'sense'));
  g.s.time=36;ok(order(1,queen,'sense'));check(254,2);
  queen.hp=0;
  assert.ok(probes.every(spy=>!g.visible(spy,1)));
});

test('Illusions of all three detectors cannot reveal a hidden enemy',()=>{
  const {game:g,order}=field([1,2]);
  const hidden=g.spawn('spy',1,{x:630,y:620});
  ok(order(1,hidden,'burrow',{on:true}));
  for(const [race,kind] of [[0,'cruiser'],[1,'healer'],[2,'cruiser']]){
    const fake=g.spawn(kind,0,{x:700,y:620},0,race);
    fake.illusion=true;
    assert.ok(order(0,fake,'radar'));
    assert.ok(order(0,fake,'sense'));
    assert.equal(g.detection(fake),0);
    assert.ok(!g.visible(hidden,0));
  }
});

test('An allied turret can engage a buried spy only while a Titan detects it',()=>{
  const {game:g,order,tick}=field([0,2]);
  const tower=g.spawn('tower',0,{x:580,y:630});
  const titan=g.spawn('cruiser',0,{x:400,y:630});
  const spy=g.spawn('spy',1,{x:667,y:630});
  ok(order(0,titan,'hold'));
  ok(order(1,spy,'burrow',{on:true}));
  tick(1);
  near(spy.hp,g.maxHP(spy));
  ok(order(0,titan,'radar'));
  tick(.12);
  assert.equal(tower.target,spy.id);
  near(spy.hp,g.maxHP(spy)-17);
  ok(order(0,titan,'radar'));
  tick(1);
  assert.notEqual(tower.target,spy.id);
  near(spy.hp,g.maxHP(spy)-17);
});

test('Titan cannon spends 100 energy and fires for 600 after three seconds across a save',()=>{
  const {game:g,order,tick,STEP}=field([0,1]);
  const ship=g.spawn('cruiser',0,{x:530,y:620});
  const factory=g.spawn('factory',1,{x:770,y:620});
  const other=g.spawn('factory',1,{x:771,y:620});
  const fire=target=>order(0,ship,'cannon',{enemy:target.id});
  ship.energy=99;
  assert.ok(fire(factory));
  ship.energy=100;
  assert.ok(fire(ship));
  assert.ok(fire(other));
  near(ship.energy,100);
  ok(fire(factory));
  near(ship.energy,0);
  assert.equal(ship.charge.id,factory.id);
  assert.ok(order(0,ship,'radar'));
  assert.ok(fire(factory));
  tick(1);
  const saved=scenario({data:copy(g.s)});
  const restored=saved.game.get(ship.id), target=saved.game.get(factory.id);
  saved.tick(2-STEP);
  assert.ok(restored.charge);
  near(target.hp,factory.hp);
  saved.tick(STEP);
  assert.ok(!restored.charge);
  near(target.hp,factory.hp-600);
  assert.ok(saved.game.effects.some(f=>f.type==='cannon'));
});

test('Cannon damage respects armor and shields and cannot hit a vanished target',()=>{
  const {game:g,order,tick}=field([0,1]);
  const ship=g.spawn('cruiser',0,{x:480,y:630});
  const carrier=g.spawn('cruiser',1,{x:700,y:630});
  g.s.tech[1].airA=2;
  ok(order(1,carrier,'hold'));
  ok(order(0,ship,'cannon',{enemy:carrier.id}));
  tick(3);
  near(carrier.hp,g.maxHP(carrier)+g.armor(carrier)-480);
  near(carrier.shield,0);
  const spy=g.spawn('spy',1,{x:601,y:645});
  ship.energy=100;
  ok(order(0,ship,'cannon',{enemy:spy.id}));
  ok(order(1,spy,'cloak',{on:true}));
  tick(3);
  assert.ok(!ship.charge && g.get(spy.id));
  near(spy.hp,g.maxHP(spy));
  near(spy.shield,g.armor(spy));
});

test('Robozilla spends three crystals per 18 HP and stops if the next repair is unaffordable',()=>{
  const {game:g,order,tick,STEP}=field();
  const h=g.hq(0), bot=g.spawn('healer',0,{x:h.x+78,y:h.y});
  const tank=g.spawn('tank',0,{x:400,y:h.y});
  g.s.stock[0]=[14,0];
  g.hit(h,36);
  // Record a real hit to suspend the Union HQ's passive regeneration.
  g.hit(tank,g.armor(tank)+36);
  ok(order(0,bot,'support'));
  ok(order(0,bot,'repairTarget',{enemy:h.id}));
  tick(STEP);
  near(h.hp,g.maxHP(h)-18);
  near(tank.hp,g.maxHP(tank)-36);
  tick(2);
  near(h.hp,g.maxHP(h));
  near(tank.hp,g.maxHP(tank));
  assert.ok(bot.repair);
  assert.deepEqual(g.s.stock[0],[2,0]);
  g.hit(h,18);
  tick(.6);
  assert.ok(!bot.repair);
  near(h.hp,g.maxHP(h)-18);
  assert.deepEqual(g.s.stock[0],[2,0]);
});

test('Roar interrupts the cannon and forces every enemy army to retreat toward its nearest HQ for six seconds',()=>{
  const {game:g,order,tick,dist,STEP}=field([0,0,2]);
  const bot=g.spawn('healer',0,{x:405,y:610});
  const base=g.spawn('hq',1,{x:860,y:610});
  const ship=g.spawn('cruiser',1,{x:580,y:610});
  const enemy=g.spawn('tank',1,{x:503,y:610});
  const far=g.spawn('wing',2,{x:1250,y:366});
  const worker=g.spawn('drone',2,{x:1070,y:350});
  g.refresh();
  ok(order(2,worker,'mine',{node:8}));
  ok(order(1,ship,'cannon',{enemy:bot.id}));
  ok(order(1,enemy,'focus',{enemy:bot.id,p:{x:bot.x,y:bot.y}}));
  const before=dist(base,ship), distant=dist(far,g.hq(2));
  assert.ok(order(1,enemy,'fear'));
  ok(order(0,bot,'fear'));
  assert.ok(!ship.charge && !bot.fearUntil && !base.fearUntil);
  for(const u of [ship,enemy,far,worker]){
    near(u.fearUntil,6);
    near(dist(u.goal,g.hq(u.team,u)),0);
    assert.equal(u.target,0);
  }
  assert.ok(order(1,enemy,'hold'));
  assert.ok(order(2,worker,'mine',{node:9}));
  tick(6-STEP);
  assert.ok(dist(ship,base)<before && dist(far,g.hq(2))<distant);
  near(bot.hp,g.maxHP(bot));
  near(bot.shield,g.armor(bot));
  assert.ok(order(1,ship,'hold'));
  tick(STEP);
  ok(order(1,ship,'hold'));
  assert.equal(worker.order,'gather');
  assert.equal(worker.mine,8);
});

test('All Robozillas of the same team share a 90 second roar cooldown across saves',()=>{
  const {game:g,order,STEP}=field();
  const first=g.spawn('healer',0,{x:400,y:610});
  const second=g.spawn('healer',0,{x:450,y:610});
  const druid=g.spawn('healer',1,{x:1100,y:325});
  assert.ok(order(1,druid,'fear'));
  ok(order(0,first,'fear'));
  assert.ok(order(0,second,'fear'));
  const saved=scenario({data:copy(g.s)}), next=saved.game.get(second.id);
  saved.tick(90-STEP);
  assert.ok(saved.order(0,next,'fear'));
  saved.tick(STEP);
  ok(saved.order(0,next,'fear'));
});

test('Lumen carrier limits queued plus airborne fighters to ten even through save, capture and replacement',()=>{
  const {game:g,order,tick,lan,packets}=field([1,0]);
  const carrier=g.spawn('cruiser',0,{x:510,y:665});
  const start=g.s.stock[0].slice(), supply=g.supply(0).used;
  const produce=()=>order(0,carrier,'produce',{kind:'escort'});
  for(let i=0;i<10;i++)ok(produce());
  assert.ok(produce());
  assert.deepEqual(g.s.stock[0],[start[0]-350,start[1]-100]);
  tick(9);
  assert.equal(carrier.queue.length,7);
  assert.equal(g.fleet(carrier).length,3);
  assert.equal(g.supply(0).used,supply);
  assert.ok(produce());
  // A guest must accept the long queue and its escorts from the room.
  lan.slots=[0,1];lan.role='host';lan.playing=true;lan.broadcast();
  const guest=scenario();
  guest.lan.peer=1;guest.lan.playing=true;guest.lan.role='client';
  guest.receive(1,packets.find(p=>p.to===1 && p.op==='state'));
  assert.equal(guest.game.get(carrier.id).queue.length,7);
  assert.equal(guest.game.fleet(guest.game.get(carrier.id)).length,3);
  const restored=scenario({data:copy(g.s)}), h=restored.game;
  const ship=h.get(carrier.id);
  restored.tick(21);
  assert.equal(h.fleet(ship).length,10);
  h.fleet(ship)[0].hp=0;
  h.removeDead();
  restored.tick(5);
  assert.equal(h.fleet(ship).length,9);
  ok(restored.order(0,ship,'produce',{kind:'escort'}));
  restored.tick(3);
  assert.equal(h.fleet(ship).length,10);
  const hacker=h.spawn('drone',1,{x:595,y:659});
  ok(cast(restored.order,hacker,'convert',ship));
  assert.equal(ship.team,1);
  assert.ok(h.fleet(ship).every(u=>u.team===1 && u.race===1));
  assert.ok(restored.order(0,ship,'cancel'));
  assert.ok(restored.order(1,h.fleet(ship)[0],'hold'));
  restored.tick(.2);
  assert.equal(h.fleet(ship).length,10);
  ship.hp=0;
  restored.tick(.2);
  assert.equal(h.fleet(ship).length,0);
});

test('Hive queen continuously restores lost bees up to 15, without consuming resources or extra supply',()=>{
  const {game:g,order,tick}=field([2,0]);
  const queen=g.spawn('cruiser',0,{x:511,y:643});
  const stock=g.s.stock[0].slice(), used=g.supply(0).used;
  assert.ok(order(0,queen,'produce',{kind:'escort'}));
  tick(3);
  assert.equal(g.fleet(queen).length,1);
  tick(49);
  assert.equal(g.fleet(queen).length,15);
  assert.ok(g.fleet(queen).every(b=>b.race===2 && b.team===0 && b.kind==='escort'));
  for(const b of g.fleet(queen).slice(0,2))b.hp=0;
  g.removeDead();
  tick(3);
  assert.equal(g.fleet(queen).length,14);
  tick(6);
  assert.equal(g.fleet(queen).length,15);
  assert.equal(g.supply(0).used,used);
  assert.deepEqual(g.s.stock[0],stock);
  // Suppress the queen's own weapon to isolate the swarm's damage.
  queen.jammedUntil=g.s.time+10;
  const foe=g.spawn('drone',1,{x:635,y:649});
  tick(3);
  assert.ok(foe.hp<g.maxHP(foe));
});

function damage(g,attacker,target) {
  const total=()=>target.hp+(target.shield||0);
  const before=total();
  g.shoot(attacker,target);
  return before-total();
}
function near(actual,expected) {
  assert.ok(Math.abs(actual-expected)<1e-6,String(actual)+' vs '+expected);
}

test('Map pickups benefit the collecting unit, replace one another and respawn after 80 seconds',()=>{
  const {game:g,tick,STEP,units}=field([0,2],true);
  const byKind=kind=>g.s.bonuses.find(b=>b.kind===kind);
  const wing=g.spawn('wing',0,byKind('damage'));
  const other=g.spawn('wing',0,byKind('damage'));
  const target=g.hq(1), normal=units.wing.damage;
  tick(STEP);
  assert.equal(wing.buff,'damage');
  assert.ok(!other.buff);
  near(damage(g,wing,target),normal*2);
  near(damage(g,other,target),normal);
  function collect(kind) {
    const b=byKind(kind);
    wing.x=b.x;wing.y=b.y;
    tick(STEP);
    assert.equal(wing.buff,kind);
  }
  wing.hp/=2;
  collect('health');
  assert.equal(g.maxHP(wing),2*units.wing.hp);
  assert.equal(wing.hp,units.wing.hp);
  near(damage(g,wing,target),normal);
  collect('regen');
  assert.equal(g.maxHP(wing),units.wing.hp);
  const prior=wing.hp;
  tick(1);
  assert.ok(wing.hp>prior+15);
  collect('burst');
  near(damage(g,wing,target),normal*8);
  near(damage(g,wing,target),normal);
  assert.ok(!other.buff);
  tick(80);
  assert.equal(other.buff,'damage');
});

test('Ground, air and building technology affects only the corresponding damage and armor classes',()=>{
  const {game:g,order,tick,STEP}=field([0,2]);
  const h=g.hq(0), b=g.hq(1);
  const backup=g.spawn('hq',0,{x:493,y:618});
  const infantry=g.spawn('scout',0,{x:421,y:734});
  const plane=g.spawn('wing',0,{x:521,y:724});
  const ground=g.spawn('tank',1,{x:1187,y:271});
  const air=g.spawn('wing',1,{x:1170,y:327});
  g.refresh();
  const research=(actor,key)=>order(actor.team,actor,'research',{key});
  assert.ok(research(h,'nonexistent'));
  assert.ok(research(plane,'airD'));
  const before=g.s.stock[0].slice();
  ok(research(h,'groundD'));
  assert.ok(research(backup,'groundD'));
  assert.ok(research(h,'airD'));
  assert.deepEqual(g.s.stock[0],[before[0]-125,before[1]-30]);
  tick(15-STEP);
  near(damage(g,infantry,ground),10);
  tick(STEP);
  near(damage(g,infantry,ground),11.5);
  near(damage(g,plane,ground),16);
  ok(research(b,'groundA'));
  ok(research(h,'airD'));
  tick(15);
  near(damage(g,infantry,ground),11.5*.9);
  near(damage(g,plane,air),16*1.15);
  near(damage(g,infantry,b),11.5);
  ok(research(b,'baseA'));
  tick(15);
  near(damage(g,infantry,b),11.5*.9);
  near(damage(g,plane,air),16*1.15);
  ok(research(b,'airA'));
  tick(15);
  near(damage(g,plane,air),16*1.15*.9);
  for(const time of [23,31]){
    ok(research(h,'groundD'));
    tick(time);
  }
  assert.equal(g.s.tech[0].groundD,3);
  assert.ok(research(h,'groundD'));
  near(damage(g,infantry,air),10*1.45*.9);
});

// node tests/mechanics.cjs: rules added in 3.30, checked on the real engine.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=readFileSync(process.env.PF_ENGINE||join(__dirname,'../web/engine.js'),'utf8');
const api=new Function(`let elapsed=0,lastView='';const TAU=Math.PI*2;let game;${source}
  return {STEP,NOVA_TIERS,NOVA_DAMAGE,NOVA_DELAY,NOVA_RELOAD,HEAT,COOLING,GAS_CREW,units,dist,point,YS,isBuilding,
    map(){return {W,H,ore};},
    create(...a){game=new Match(...a);return game;}};`)();
const {STEP,HEAT,units,dist,YS}=api;
const near=(v,want,eps,msg)=>assert.ok(Math.abs(v-want)<=eps,`${msg||''} ожидалось ${want}±${eps}, получено ${v}`);
const run=(g,sec,each)=>{for(let i=Math.round(sec/STEP);i>0;i--){g.step();g.events.length=0;each?.();}};
// A network-style match has no built-in opponent, so nobody interferes with the measurement.
function field(races=[0,0],only='hq'){
  const g=api.create(1,null,races.length,races,1,false,null,undefined,[9000,9000],null,null,0,1);
  g.s.bodies=g.all.filter(b=>b.kind===only);g.s.bonuses=[];g.refresh();
  return g;
}
const addNova=(g,team=0,dx=150)=>{const h=g.hq(team),b=g.spawn('nova',team,{x:h.x+dx,y:h.y});g.refresh();return b;};
const spot=(g,q,team=0)=>{const s=g.spawn('scout',team,{x:q.x+(q.x<800?110:-110),y:q.y});g.refresh();return s;};

test('shots spread from 60% to 160% and keep the average',()=>{
  const g=field();let lo=9,hi=0,sum=0;const n=200000;
  for(let i=0;i<n;i++){const r=g.damageRoll();lo=Math.min(lo,r);hi=Math.max(hi,r);sum+=r;}
  assert.ok(lo>=.6&&lo<.62&&hi<=1.6&&hi>1.58,lo+' '+hi);
  near(sum/n,1,.003,'среднее');
  const rover=g.spawn('scout',0,{x:400,y:500});
  assert.deepEqual(g.damageRange(rover),[6,16]);
  g.s.tech[0].groundD=2;                       // +30% stacks with the whole range.
  assert.deepEqual(g.damageRange(rover),[8,21]);
});

test('armour matters only above the attacker\'s weapon level, 30% for each level',()=>{
  const g=field([0,0]);
  const a=g.spawn('tank',0,{x:500,y:500}),b=g.spawn('scout',1,{x:560,y:500});
  const levels=(armA,dmgA,armB,dmgB)=>{Object.assign(g.s.tech[0],{groundA:armA,groundD:dmgA});Object.assign(g.s.tech[1],{groundA:armB,groundD:dmgB});
    return [g.armorPenalty(a,b),g.armorPenalty(b,a)].map(v=>Math.round(v*100));};
  assert.deepEqual(levels(0,0,0,0),[0,0]);
  assert.deepEqual(levels(1,0,0,0),[0,30]);    // The tank upgraded, the rover did not.
  assert.deepEqual(levels(2,0,0,1),[0,30]);    // The example from the design: 2 − 1 = +1.
  assert.deepEqual(levels(2,0,1,0),[30,60]);
  assert.deepEqual(levels(3,0,0,3),[0,0]);
  assert.deepEqual(levels(3,3,3,0),[0,90]);
});

test('the Nova opens in three steps, one weapon per step',()=>{
  const g=field([0,1]);const c=units.nova.cost;
  assert.deepEqual(api.NOVA_TIERS.map(t=>t.cost),[c.map(v=>v/2),c,c.map(v=>v*1.5)]);
  const lab=g.spawn('lab',0,{x:g.hq(0).x+150,y:g.hq(0).y-90});g.refresh();
  for(let tier=0;tier<3;tier++){
    assert.match(g.check(0,'nova'),/изучите/);
    const before=g.s.stock[0].slice();
    assert.equal(g.labResearch(lab,'nova'),'');
    assert.deepEqual(before.map((v,i)=>v-g.s.stock[0][i]),api.NOVA_TIERS[tier].cost);
    run(g,api.NOVA_TIERS[tier].time+.2);
    assert.equal(g.novaTier(0),tier+1);
    assert.equal(g.check(0,'nova'),'');
    addNova(g,0,150+tier*90);
  }
  assert.match(g.check(0,'nova'),/Предел/);
  assert.match(g.labResearch(lab,'nova'),/изучены/);
});

test('saves from before 3.30 keep their Nova',()=>{
  const g=field();addNova(g);const old=JSON.parse(JSON.stringify(g.s));delete old.tech[0].nova;delete old.gained;delete old.diceSeed;
  const again=api.create(1,old);
  assert.equal(again.novaTier(0),1);assert.equal(again.novaTier(1),0);
  run(again,1);
});

test('one Nova never overheats, two in a row burn every uncooled base',()=>{
  const g=field();g.s.tech[0].nova=2;
  const target=g.hq(1);target.hp=1e6;spot(g,target);
  const a=addNova(g,0,150),b=addNova(g,0,240);
  const second=g.spawn('hq',0,{x:g.hq(0).x+60,y:g.hq(0).y-330});g.refresh();
  const hp=()=>g.bases(0).map(h=>h.hp);
  const full=hp();
  for(let i=0;i<4;i++){assert.equal(g.launch(a,target),'');run(g,api.NOVA_RELOAD+.1);}
  assert.deepEqual(hp(),full,'одиночные залпы безвредны');
  run(g,5);assert.equal(g.heatOf(0),0,'перегрев всегда падает до нуля');
  assert.equal(g.launch(a,target),'');near(g.heatOf(0),HEAT.shot,1e-6);
  run(g,api.NOVA_DELAY+2);assert.ok(g.willOverheat(0));
  assert.equal(g.launch(b,target),'');
  const burn=api.NOVA_DAMAGE*.2;
  assert.deepEqual(hp().map((v,i)=>full[i]-v),[burn,burn],'20% урона «Новы» по каждому штабу');
  // Cooling belongs to one base: the same salvo spares it and burns the other.
  run(g,130);for(const h of g.bases(0))h.hp=1800;
  assert.equal(g.research(g.hq(0),'cooling'),'');run(g,api.COOLING.time+.2);
  assert.ok(g.hq(0).cooling&&!second.cooling);
  assert.match(g.research(g.hq(0),'cooling'),/уже установлено/);
  assert.equal(g.launch(a,target),'');run(g,14);assert.equal(g.launch(b,target),'');
  assert.deepEqual([g.hq(0).hp,second.hp],[1800,1800-burn]);
  // Overheating alone cannot finish a base.
  run(g,130);second.hp=40;second.heat=90;g.addHeat(0);
  assert.equal(second.hp,1);assert.equal(g.s.winner,-1);
});

test('a gas station holds one drone, the others queue and are not idle',()=>{
  const g=api.create(1,null,2,[1,1],1,false,null,undefined,null,null,null,0,1);
  const h=g.hq(0),o=api.map().ore.filter(q=>q.type===1).sort((p,q)=>dist(p,h)-dist(q,h))[0];
  const st=g.spawn('gas',0,o);st.gasNode=o.i;g.refresh();
  const crew=g.all.filter(u=>u.team===0&&u.kind==='drone').slice(0,3);
  for(const d of crew)assert.equal(g.gather(d,o.i),'');
  let waited=0,most=0;const trips=new Map();
  run(g,60,()=>{
    const inside=crew.filter(d=>d.inside);most=Math.max(most,inside.length);
    assert.ok(inside.length<=1);
    for(const d of inside){assert.ok(!g.visible(d,1)&&g.hidden(d,1));trips.set(d.id,(trips.get(d.id)||0)+1);}
    for(const d of crew){assert.equal(d.order,'gather');if(g.gasWaiting(d))waited++;}
  });
  assert.equal(most,1);assert.ok(waited>20,'кто-то ждал очереди');
  assert.equal(trips.size,3,'внутри побывали все');
  assert.ok(g.s.gained[0][1]>250,'газа за минуту: '+g.s.gained[0][1]);
  const busy=crew.find(d=>d.inside)||(run(g,2),crew.find(d=>d.inside));
  if(busy){g.set(busy,'idle');assert.ok(!busy.inside&&dist(busy,st)>units.gas.r,'приказ выводит дрона наружу');}
  g.hit(st,1e5);g.destroy(g.hq(1),st);g.removeDead();run(g,3);
  for(const d of crew)assert.ok(!d.inside&&d.hp>0,'разрушение станции не губит дронов');
});

test('a station squeezed by rocks and buildings still gives gas',()=>{
  const TAU=Math.PI*2;
  for(let i=1;i<=45;i++){
    const g=api.create(1,null,2+i%3,[i%3,1,2,0].slice(0,2+i%3),[1,2,4][i%3],false,null,undefined,[9000,9000],null,null,i*104729+7,i*991);
    const h=g.hq(0),o=api.map().ore.filter(q=>q.type===1).sort((p,q)=>dist(p,h)-dist(q,h))[0];
    const st=g.spawn('gas',0,o);st.gasNode=o.i;g.refresh();
    // Everything the rules allow to put next to the station.
    for(const kind of ['lab','relay','factory'].slice(0,i%4)){
      search:for(let r=units.gas.r+units[kind].r-4;r<170;r+=6)for(let q=0;q<24;q++){
        const a=(q+i*5)*TAU/24,p=api.point(o.x+r*Math.cos(a),o.y+r*YS*Math.sin(a));
        if(!g.siteError(0,kind,p)){g.spawn(kind,0,p);g.refresh();break search;}
      }
    }
    for(const d of g.all.filter(u=>u.team===0&&u.kind==='drone').slice(0,3))assert.equal(g.gather(d,o.i),'');
    const before=g.s.gained[0][1];run(g,45);
    assert.ok(g.s.gained[0][1]-before>=84,`карта ${i}: за 45 с добыто ${g.s.gained[0][1]-before}`);
  }
});

test('a crowd sent to one point arrives and stops',()=>{
  const g=field();const c={x:800,y:700},crowd=[];
  for(let i=0;i<12;i++){const a=i*Math.PI/6;crowd.push(g.spawn(['tank','scout','healer'][i%3],0,g.nav.free({x:c.x+170*Math.cos(a),y:c.y+110*Math.sin(a)})));}
  for(const u of crowd)g.set(u,'move',c);
  run(g,20);
  assert.ok(crowd.every(u=>u.order==='idle'),'все остановились');
  for(const a of crowd)for(const b of crowd)if(a.id<b.id)assert.ok(dist(a,b)>(units[a.kind].r+units[b.kind].r)*.6,'никто не слипся');
  const at=crowd.map(u=>[u.x,u.y]);run(g,4);
  crowd.forEach((u,i)=>assert.ok(Math.hypot(u.x-at[i][0],u.y-at[i][1])<2,'никто не кружит'));
});

test('the anti-Nova guard plays fair for bots and people',()=>{
  for(const [race,chance] of [[0,.2],[2,.3]])for(const team of [0,1]){
    const g=field([race,race]);const h=g.hq(team);h.guard=true;
    const gun=addNova(g,1-team,team?-150:150);let hits=0;const n=6000;
    for(let i=0;i<n;i++){h.capturedNova=false;h.hp=1e6;gun.hp=1e6;if(g.guardStrike(h,gun,900)<900)hits++;g.effects.length=0;g.events.length=0;}
    near(hits/n,chance,.02,`раса ${race}, сторона ${team}`);
  }
});

test('the whole state survives JSON',()=>{
  const g=api.create(1,null,3,[0,1,2],1,false,{1:3,2:3},undefined,null,null,null,77,99);
  run(g,90);
  assert.deepEqual(JSON.parse(JSON.stringify(g.s)),g.s);
});

// node tests/balance15.cjs [--matches | --formations] [--trace]
// Deterministic, mirrored 1v1 fixtures. Only normal orders in the macro test.
// No specialists, direct hero abilities, upgrades or superweapons in either test.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP,stats,basePoint,isArmy,YS,dist,resources,blocked,lakeAt}=new Function(src+
  ';return {Match,STEP,stats,basePoint,isArmy,YS,dist,resources:()=>ore,blocked,lakeAt}')();
const pairs=[[0,1],[0,2],[1,2]], names=['Union','Lumen','Chitar'];
const trace=process.argv.includes('--trace'), hz=Math.round(1/STEP);
const plans={
  ground:{types:['scout','tank','tank','scout'],first:36,interval:25,workers:8,amber:2},
  mixed:{types:['wing','tank','wing','scout'],first:58,interval:30,workers:10,amber:4}
};

function match(teams,plan,area,limit){
  const g=new Match(1,null,2,teams,area), ore=resources();
  const h=[g.hq(0),g.hq(1)], training=[0,0], peak=[24,24], waves=[0,0];
  const sites=[[378,803],[250,556],[470,555],[340,770],[164,833],[366,478],[216,519],[250,866],[431,737]];
  function order(t,sec){
    const side=g.side(t), workers=side.filter(u=>u.kind==='drone'), base=h[t];
    const factory=side.find(u=>u.kind==='factory'), supply=g.supply(t);
    peak[t]=Math.max(peak[t],supply.cap);
    // Spread new workers over the 3 crystal deposits. Replace dead workers too.
    if(workers.length<plan.workers&&!base.queue.length){
      const amber=workers.filter(d=>ore[d.mine]?.type===1).length;
      const kind=amber<plan.amber&&workers.length>4?1:0;
      const options=ore.filter(o=>o.type===kind&&dist(o,base)<235);
      const cost=o=>workers.filter(d=>d.mine===o.i).length*200+dist(o,base);
      const target=options.sort((a,b)=>cost(a)-cost(b))[0];
      assert.ok(target);
      g.setRally(base,target,target.i);
      g.produce(base,'drone');
    }
    function place(kind){
      for(const [x,y] of sites)if(!g.build(t,kind,basePoint(t,x,y)))return true;
      return false;
    }
    if(!factory)place('factory');
    if(supply.used>=supply.cap-5&&supply.cap<limit&&!side.some(e=>e.kind==='relay'&&e.build))place('relay');
    if(factory&&!factory.build&&!factory.queue.length){
      const k=plan.types[training[t]%plan.types.length];
      if(!g.produce(factory,k))training[t]++;
    }
    if(sec>=plan.first&&(sec-plan.first)%plan.interval===0){
      const army=side.filter(isArmy);
      if(army.length){g.command(army,'advance',h[1-t]);waves[t]++;}
    }
    assert.ok(g.s.stock[t].every(v=>v>=0));
  }
  for(let f=0;f<420*hz&&!g.s.result;f++){
    if(f%hz===0)for(const t of [0,1])order(t,f/hz);
    g.step();
  }
  return {winner:g.s.winner,sec:Math.round(g.s.time),training,peak,waves};
}
function paired(title,count,run){
  const tally=names.map(()=>({won:0,lost:0,draw:0})),starts=[0,0];
  let draws=0;
  for(const pair of pairs){
    const wins=[0,0,0];
    for(let k=0;k<count;k++)for(const side of [0,1]){
      const teams=side?[pair[1],pair[0]]:pair;
      const result=run(teams,k);
      if(trace)console.log(JSON.stringify({title,teams,k,...result}));
      const {winner}=result;
      if(winner===-1){
        wins[2]++;draws++;
        for(const team of teams)tally[team].draw++;
      }else{
        starts[winner]++;
        wins[winner^side]++;
        tally[teams[winner]].won++;tally[teams[1-winner]].lost++;
      }
    }
    console.log(title,names[pair[0]],names[pair[1]],'W/L/D',wins.join('/'));
  }
  console.log(title,'Union, Lumen, Chitar',JSON.stringify(tally),'spawn wins',starts,'draws',draws);
}
if(!process.argv.includes('--formations')){
  const scenarios=[1,2,4].flatMap(area=>[24,48].map(limit=>({area,limit})));
  for(const [key,plan] of Object.entries(plans))paired(key,scenarios.length,(teams,k)=>{
    const {area,limit}=scenarios[k];
    return {area,limit,...match(teams,plan,area,limit)};
  });
}

// Cost is bounded separately by crystals and amber. Do not count the
// leftover amber as spendable crystals or pretend different caps are equal.
const formations=[
  {title:'scouts',kind:'scout',budget:[780,0],cap:64},
  {title:'tanks',kind:'tank',budget:[960,240],cap:64},
  {title:'wing-budget',kind:'wing',budget:[1330,630],cap:64},
  {title:'wing-supply',kind:'wing',budget:[2000,1000],cap:42}
];
function size({kind,budget,cap},race){
  const a=stats(kind,race);
  const count=Math.floor(Math.min(cap/a.supply,...budget.map((x,i)=>a.cost[i]?x/a.cost[i]:Infinity)));
  return {count,cost:a.cost.map(v=>v*count),supply:count*a.supply};
}
function fight(teams,seed,scenario){
  const {kind}=scenario;
  const g=new Match(1,null,2,teams,4);
  g.s.bonuses=[];
  g.s.bodies=[];
  g.refresh();
  // A level, unobstructed arena in the north-east of the largest duel map.
  const x=2728,y=312;
  const fronts={tank:[3,4,5,6],scout:[4,5,6,7],wing:[4,5,7,10]};
  const front=fronts[kind][seed%4];
  const full=[0,0];
  for(let t=0;t<2;t++){
    const race=teams[t], sign=1-2*t, n=size(scenario,race).count;
    let state=(seed*67+157*(race+1))>>>0;
    function jitter(){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      return (state/2**32-.5)*10;
    }
    for(let i=0;i<n;i++){
      const row=Math.floor(i/front), width=Math.min(front,n-row*front);
      const p={x:x-sign*(155+row*36+jitter()),y:y+((i%front-(width-1)/2)*36+jitter())*YS};
      if(kind!=='wing')assert.ok(!blocked(p.x,p.y,15)&&!lakeAt(p.x,p.y,30,'lava'));
      const e=g.spawn(kind,t,p);
      full[t]+=e.hp+(e.shield||0);
    }
    g.command(g.side(t),'advance',{x:x+sign*165,y});
  }
  for(let i=0;i<45*hz;i++){
    g.step();
    if(!g.all.some(e=>e.team===0)||!g.all.some(e=>e.team===1))break;
    if(i&&i%(12*hz)===0)for(let t=0;t<2;t++)g.command(g.side(t),'advance',{x,y});
  }
  const left=[0,0];
  for(const e of g.all)left[e.team]+=e.hp+(e.shield||0);
  const winner=left[0]&&left[1]?-1:left[1]?1:0;
  return {winner,sec:Math.round(g.s.time),front,left:left.map((n,t)=>+(n/full[t]).toFixed(3))};
}
if(!process.argv.includes('--matches')){
  for(const formation of formations){
    console.log(formation.title,'formations',JSON.stringify(names.map((_,r)=>size(formation,r))));
    // Distinct offsets for the supply test avoid repeating the Union–Lumen budget fights.
    paired(formation.title,20,(teams,k)=>fight(teams,k+(formation.title==='wing-supply'?20:0),formation));
  }
}

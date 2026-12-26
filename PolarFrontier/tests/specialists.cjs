// node tests/specialists.cjs
// Full hangars from the start. The Queen can replace bees. No extra purchases.
'use strict';
const assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/engine.js'),'utf8');
const {Match,STEP,YS,stats,blocked}=new Function(source+';return {Match,STEP,YS,stats,blocked}')();
const names=['Titan','Carrier','Queen'],hangar=[0,10,15],wing=[2,0,3];
const teams=[0,1,2],angles=12;
function composition(r,budget){
  return ['cruiser',...Array(hangar[r]).fill('escort'),...(budget&&wing[r]?[...Array(wing[r]).fill('wing'),'scout']:[])];
}
function duel(races,gap,angle,mode,budget){
  const g=new Match(1,null,2,races);
  g.s.bodies=[];g.s.bonuses=[];g.refresh();
  const pose=(t,x,y)=>{
    const d=2*t-1;
    return {x:240+d*(x*Math.cos(angle)-y*Math.sin(angle)),y:620+d*YS*(x*Math.sin(angle)+y*Math.cos(angle))};
  };
  const ships=races.map((r,t)=>g.spawn('cruiser',t,pose(t,gap/2,0)));
  for(const [t,race] of races.entries()){
    const leader=ships[t],n=hangar[race];
    for(let i=0;i<n;i++){
      const a=i*2.4+race*.58,r=43+9*(i%4);
      const p={x:leader.x+r*Math.cos(a),y:leader.y+YS*r*Math.sin(a)};
      g.spawn('escort',t,p).parent=leader.id;
    }
    if(budget&&wing[race]){
      for(let i=0;i<wing[race];i++)g.spawn('wing',t,pose(t,gap/2+55,(i-(wing[race]-1)*.5)*34));
      const ground=pose(t,gap/2+12,0);
      assert.ok(!blocked(ground.x,ground.y,15));
      g.spawn('scout',t,ground);
    }
  }
  const engage=u=>{
    const q=ships[1-u.team];
    if(mode==='auto')g.command([u],'advance',q);
    else g.command([u],'focus',q,q.id);
  };
  const titan=ships.find(u=>u.race===0);
  let charging=!!titan&&mode==='cannon';
  for(const u of g.all){
    if(u.parent)continue;
    if(charging&&u===titan)assert.equal(g.cannon(u,ships[1-u.team]),'');
    else engage(u);
  }
  for(let f=0;f<60/STEP;f++){
    g.step();
    if(charging&&!titan.charge){
      assert.ok(g.effects.some(e=>e.type==='cannon'));
      charging=false;engage(titan);
    }
    if(!g.side(0).length||!g.side(1).length){
      assert.ok(g.all.length);
      return g.all[0].race;
    }
  }
  return -1;
}
for(const budget of [false,true]){
  for(const r of teams){
    const costs=composition(r,budget).reduce(([c,a,s],k)=>{
      const {cost,supply}=stats(k,r);return [c+cost[0],a+cost[1],s+supply];
    },[0,0,0]);
    console.log(budget?'squad':'solo',names[r],costs.join('/'));
  }
  for(const [r,s] of [[0,1],[0,2],[1,2]]){
    for(const mode of r===0?['auto','focus','cannon']:['auto','focus']){
      for(const gap of [100,220]){
        const tally=[0,0,0];
        for(let i=0;i<angles;i++)for(const pair of [[r,s],[s,r]]){
          const winner=duel(pair,gap,2*Math.PI*i/angles,mode,budget);
          tally[winner===r?0:winner===s?1:2]++;
        }
        console.log(names[r],names[s],mode,gap,tally.join('/'));
      }
    }
  }
}

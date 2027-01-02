'use strict';
// Simulation coordinates are pixels of the ground plane. Its vertical axis is foreshortened.
const YS=.72, CELL=16;
const MAPS={1:{name:'Рубеж',w:1600,h:960},2:{name:'Пролив',w:2400,h:1280},4:{name:'Разлом',w:3200,h:1920},8:{name:'Континент',w:5600,h:3360}};
const MAP_ORDER=[1,2,4,8];
const validArea=a=>a===1||a===2||a===4||a===8;
let W=1600,H=960,NX=W/CELL,NY=H/CELL,area=1;
const sq=n=>n*n, clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const dist=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/YS);
const flip=({x,y})=>({x:W-x,y:H-y});
const units={
  hq:      {name:'Штаб',        hp:1800,r:50,vision:245, building:true, cap:16, cost:[300,65], time:24},
  factory: {name:'Завод',       hp:920, r:38,vision:202, building:true, cost:[180,20], time:12},
  tower:   {name:'Турель',      hp:480, r:21,vision:205, building:true, cost:[110,15], time:8, damage:17, reload:.64, range:143},
  relay:   {name:'Реактор',     hp:390, r:23,vision:165, building:true, cost:[90,0], time:8, cap:8},
  gas:     {name:'Газовая станция', hp:550, r:32,vision:175, building:true, cost:[75,0], time:10},
  lab:     {name:'Лаборатория', hp:520, r:30,vision:190, building:true, cost:[160,50], time:18},
  nova:    {name:'Нова',        hp:1050,r:36,vision:180, building:true, cost:[650,160],time:55},
  spy:     {name:'Шпион',       hp:85,  r:10,vision:265, speed:73, cost:[105,35],time:9,supply:1,damage:11,reload:.82,range:83},
  drone:   {name:'Дрон',        hp:80,  r:9, vision:122, speed:53, cost:[50,0], time:4, supply:1},
  scout:   {name:'Ровер',       hp:118, r:11,vision:179, speed:64, cost:[65,0], time:5, supply:1, damage:10,reload:.60,range:90},
  tank:    {name:'Танк',        hp:285, r:15,vision:165, speed:38, cost:[120,30],time:8, supply:2, damage:38,reload:1.65,range:119},
  wing:    {name:'Ястреб',      hp:142, r:13,vision:212, speed:86, cost:[95,45], time:7, supply:3, damage:16,reload:.72,range:103,air:true},
  healer:  {name:'Друид', hp:145, r:12,vision:191,speed:65,cost:[105,40],time:9,supply:2},
  cruiser: {name:'Титан', hp:1350, r:30,vision:228,speed:38,cost:[480,155],time:31,supply:8,damage:72,reload:1.36,range:163,air:true},
  escort:  {name:'Перехватчик', hp:54, r:7,vision:120,speed:123,cost:[35,10],time:3,supply:0,damage:9,reload:.72,range:88,air:true}
};
const RACES=[
  {name:'Союз',prefix:'',color:'#6cc6ff',ability:'Ремонт у штаба',detail:['Дроны строят, чинят','и переделывают (4 с).','«Титан» и Робозилла','улучшаются в Лаборатории.'],shields:{tank:64,wing:38,cruiser:310,healer:56},names:{healer:'Робозилла',lab:'Лаборатория',gas:'Газовая станция'}},
  {name:'Люмены',prefix:'l_',color:'#7bffeb',ability:'Импульс реактора',detail:['Щиты, телепорт зданий,','гипноз и сифон материи.','Умения открываются','в Святилище Люменов.'],shields:{tank:90,wing:58,scout:20,spy:30,drone:22,healer:45,cruiser:260,escort:12},names:{cruiser:'Авианосец',scout:'Луч',tank:'Призма',wing:'Нимб',lab:'Святилище',gas:'Ассимилятор'}},
  {name:'Хитары',prefix:'c_',color:'#c5fa69',ability:'Живой панцирь',detail:['Дроны врастают в здания.','Грабёж зданий и заражение','открываются в здании','«Эволютариум».'],shields:{},names:{cruiser:'Матка',healer:'Донор',escort:'Пчела',scout:'Ловчий',tank:'Бастион',wing:'Шершень',lab:'Эволютариум',gas:'Экстрактор'}}
];
const NOVA_DELAY=3, NOVA_RELOAD=60, NOVA_RADIUS=130, NOVA_DAMAGE=900, NOVA_BLAST=320, NOVA_COST=[150,50], PULSE_RADIUS=210, FIELD_RADIUS=142;
const RADAR_RADIUS=300, RADAR_DRAIN=5, CANNON_RANGE=240, CANNON_DELAY=3, CANNON_DAMAGE=600;
const CONVERT_TIME=4, DISMANTLE_TIME=15, DISMANTLE_TICK=.5, DISMANTLE_RANGE=95, DISMANTLE_DMG=24;
// «Новы» открываются ступенями: сколько ступеней изучено, столько орудий можно держать одновременно.
const NOVA_TIERS=[.5,1,1.5].map((k,i)=>({name:'Нова '+['I','II','III'][i],cost:units.nova.cost.map(v=>Math.round(v*k)),time:[30,45,60][i]}));
// Перегрев: выстрел греет каждый штаб стороны. Одна «Нова» успевает остыть к своей перезарядке, два залпа подряд — нет.
const HEAT={shot:70,limit:100,cool:70/60,cooled:3.5,burn:.2};
const COOLING={name:'Охлаждение',cost:[180,60],time:25};
// Урон выстрела: от 60% до 160% номинала (10 → 6–16), среднее ровно 100%. Броня выше уровня оружия: −30% за каждый уровень разницы.
const DAMAGE_MIN=.6,DAMAGE_MAX=1.6,DAMAGE_MODE=.8,ARMOR_STEP=.3;
// Одно место на станции возмещается крупной порцией: три дрона дают столько же газа в минуту, сколько раньше.
const GAS_TIME=2,GAS_LOAD=14,GAS_CREW=3,GRID=90;
const DEFAULT_ORE=[4000,2000], DEFAULT_START=[380,95], CAPTURE_KINDS=['drone','scout','tank'];
const THREAT={cruiser:100,tank:72,healer:62,wing:56,tower:52,nova:45,spy:36,scout:20,escort:14,drone:10,factory:8,hq:6,lab:5,gas:5,relay:4};
const makeTactics=()=>({fire:'auto',prio:'strong',skipSpies:true,autoMine:false,mineC:3,mineA:1});
const LAB_TECHS=[
  [
    {key:'convert',   name:'Переделка',  cost:[100,35], time:16, desc:'Дрон переделывает цель 4 с (дроны и база)'},
    {key:'jam',       name:'Помехи',     cost:[90,30],  time:14, desc:'Шпион отключает оружие врага на 8 с'},
    {key:'dismantle', name:'Разборка',   cost:[120,45], time:18, desc:'Робозилла разбирает здания 15 с в ресурсы'},
    {key:'fear',      name:'Рёв',        cost:[110,40], time:16, desc:'Робозилла обращает врагов в бегство на 6 с'},
    {key:'cannon',    name:'Энергопушка',cost:[140,55], time:20, desc:'«Титан» наносит 600 урона энергопушкой'},
    {key:'radar',     name:'Радар',      cost:[80,25],  time:12, desc:'Радар «Титана» видит скрытых врагов'}
  ],
  [
    {key:'hypno',     name:'Гипноз',     cost:[110,40], time:16, desc:'Шпион захватывает на 25 с (дроны и база)'},
    {key:'illusion',  name:'Иллюзия',    cost:[85,25],  time:14, desc:'Шпион создаёт копию объекта на 35 с'},
    {key:'siphon',    name:'Сифон',      cost:[130,45], time:18, desc:'Утилизация врагов: 30–35% цены + щит за фраг'},
    {key:'field',     name:'Поле',       cost:[100,35], time:15, desc:'Друид лечит и заряжает союзников 12 с'},
    {key:'radar',     name:'Радар',      cost:[80,25],  time:12, desc:'Радар друида обнаруживает скрытых'},
    {key:'pulse',     name:'Импульс',    cost:[95,30],  time:14, desc:'Реактор мгновенно восстанавливает щиты'}
  ],
  [
    {key:'infect',    name:'Заражение',  cost:[110,40], time:16, desc:'Шпион обращает чужую расу за 6 с (дроны и база)'},
    {key:'burrow',    name:'Засада',     cost:[80,20],  time:12, desc:'Шпион закапывается и быстро лечится'},
    {key:'plunder',   name:'Грабёж',     cost:[125,45], time:18, desc:'Урон зданиям приносит ~50% их цены в ресурсы'},
    {key:'blood',     name:'Переливание',cost:[90,25],  time:14, desc:'Донор передаёт до 95 ОЗ союзнику или зданию'},
    {key:'sense',     name:'Чутьё',      cost:[95,30],  time:14, desc:'Матка обнаруживает скрытых в радиусе роя'}
  ]
];
const labName=race=>RACES[validRace(race)?race:0].names.lab||'Лаборатория';
const labTechInfo=(race,key)=>(LAB_TECHS[validRace(race)?race:0]||[]).find(t=>t.key===key)||null;
const isTitan=e=>e?.kind==='cruiser'&&e.race===0&&!e.illusion;
const FEAR_TIME=6, FEAR_RELOAD=90, SENSE_TIME=12, SENSE_RECOVERY=24;
const variants=[{wing:{shieldBonus:.5},healer:{hp:385,r:17,speed:51,cost:[195,65],time:16,supply:3}},{
  scout:{damage:9},
  cruiser:{hp:825,cost:[410,130],damage:17,range:118,reload:1.1,speed:43}
},{
  tank:{hp:345},
  wing:{hp:124,damage:12,reload:.60,range:95,cost:[70,30],supply:2,speed:96,time:6},
  healer:{hp:240,cost:[90,35]},cruiser:{hp:980,cost:[475,150],damage:14,range:112,reload:.94,speed:44},
  escort:{hp:34,damage:6,range:65,cost:[0,0],time:3,speed:128}
}];
for(const overrides of variants)for(const k of Object.keys(overrides))overrides[k]={...units[k],...overrides[k]};
function stats(kind,race){return variants[race]?.[kind]||units[kind];}
const skills={
  jam:{name:'Помехи',kind:'spy',race:0,range:195,energy:25,cd:18,desc:'Отключить оружие врага на 8 с'},
  infect:{name:'Заражение',kind:'spy',race:2,range:164,energy:40,cd:28,desc:'Только дроны и база · переход через 6 с'},
  hypno:{name:'Гипноз',kind:'spy',race:1,range:174,energy:40,cd:25,desc:'Только дроны и база · контроль на 25 с'},
  illusion:{name:'Иллюзия',kind:'spy',race:1,range:200,energy:25,cd:12,desc:'Копия видимого объекта на 35 с'},
  convert:{name:'Переделка',kind:'drone',race:0,range:105,cost:[75,20],cd:32,desc:'4 с · только дроны и база (75/20)'},
  blood:{name:'Перелить',kind:'healer',race:2,range:145,cd:4,desc:'Восстановить до 95 ОЗ бойцу или зданию'}
};
const buffs={damage:'Урон ×2',health:'Здоровье ×2',regen:'Регенерация',burst:'Удар ×8'};
const GUARD={cost:[220,80],time:30,charge:90,catchChance:.2,reflectChance:.3,
  names:['Ловушка','Энергощит','Отражение']};
const researchTypes={groundD:'Урон наземных',groundA:'Броня наземных',airD:'Урон авиации',airA:'Броня авиации',baseA:'Броня зданий'};
function makeBonuses(){
  const spots=mapSize===3?[[383,502],[1217,502],[630,370],[970,370],[800,731],[800,305],[641,620],[959,620]]:
    mapSize===4?[[416,478],[1184,482],[521,688],[1079,272],[715,349],[885,611],[695,555],[905,405]]:
    [[416,478],[1184,482],[521,688],[1079,272],[715,349],[885,611],[661,192],[939,768]];
  if(area===1&&!extraBonuses.length)return spots.map(([x,y],i)=>({x,y,kind:Object.keys(buffs)[i>>1],readyAt:0}));
  return extraBonuses.map(b=>({...b,readyAt:0}));
}
const validRace=n=>Number.isInteger(n)&&n>=0&&n<RACES.length;
const MINE_NAMES=['Кристаллы','Газ'];
const originalRocks=[[223,440,164,58],[550,800,110,65],[610,420,68,82],[794,90,135,92]];
originalRocks.push(...originalRocks.map(([x,y,w,h])=>[W-x,H-y,w,h]),[800,480,68,47]);
const fields=[
  [144,637,0],[172,610,0],[133,672,0],[182,754,1],
  [401,365,1],[359,337,0],[694,732,0],[731,746,0],[835,659,1],
  [243,169,0],[271,141,1],[560,567,0]
];
const originalOre=[...fields,...fields.map(([x,y,t])=>[W-x,H-y,t])].map(([x,y,type],i)=>({x,y,type,i}));
const blocked=(x,y,pad=0)=>x<65+pad||x>W-65-pad||y<65+pad*.7||y>H-65-pad*.7||
  rocks.some(([a,b,w,h])=>sq((x-a)/(w+pad))+sq((y-b)/(h+pad*.7))<1)||lakeAt(x,y,pad);
function lakeAt(x,y,pad=0,kind){
  return lakes.some(b=>(!kind||b.kind===kind)&&Math.abs(x-b.x)<b.rx+pad&&
    sq((x-b.x)/(b.rx+pad))+sq((y-b.y)/(b.ry+pad*.7))<1);
}
const point=(x,y)=>({x,y});
const center=n=>point((n%NX+.5)*CELL, (Math.floor(n/NX)+.5)*CELL);
let points,rocks,ore,terrainMask,basePos,rawBasePos,defaultBasePos,lakes,extraBonuses;
const gridIndex=p=>clamp(Math.floor(p.x/CELL),0,NX-1)+NX*clamp(Math.floor(p.y/CELL),0,NY-1);
const heading=(a,b)=>(Math.round(Math.atan2((b.y-a.y)/YS,b.x-a.x)*4/Math.PI)+8)%8;

// Rebuild only when a structure is placed or destroyed.
class Navigation {
  constructor(structures){
    const mask=this.mask=Uint8Array.from(terrainMask);
    for(const b of structures){
      const r=units[b.kind].r+11;
      const left=Math.max(0,Math.floor((b.x-r)/CELL)),right=Math.min(NX-1,Math.floor((b.x+r)/CELL));
      const top=Math.max(0,Math.floor((b.y-r*YS)/CELL)),bottom=Math.min(NY-1,Math.floor((b.y+r*YS)/CELL));
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const i=y*NX+x;
        if(dist(points[i],b)<r)mask[i]=1;
      }
    }
    // The map border is always impassable. Remove sealed pockets from the graph.
    const cardinal=[1,-1,NX,-NX];
    const region=new Int32Array(points.length), fringe=new Int32Array(points.length);
    let next=0,main=0,max=0;
    for(let i=0;i<points.length;i++){
      if(mask[i]||region[i])continue;
      region[i]=++next;fringe[0]=i;
      let size=1;
      for(let j=0;j<size;j++){
        for(const d of cardinal){
          const k=fringe[j]+d;
          if(!mask[k]&&!region[k]){fringe[size++]=k;region[k]=next;}
        }
      }
      if(size>max){main=next;max=size;}
    }
    for(let i=0;i<points.length;i++)if(region[i]!==main)mask[i]=1;
    this.routes=new WeakMap();
    this.moves=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,y])=>
      ({dx:x,dy:y*NX,offset:x+y*NX,cost:Math.hypot(x,y/YS)}));
  }
  // Visit every crossed cell, including both sides of an exact corner.
  clear(a,b){
    let i=gridIndex(a);
    const end=gridIndex(b),mask=this.mask;
    if(!(i>=0&&end>=0)||mask[i]||mask[end])return false;
    const dx=Math.abs(b.x-a.x),dy=Math.abs(b.y-a.y);
    const sx=b.x>a.x?1:-1,sy=b.y>a.y?1:-1;
    const ex=end%NX,ey=Math.floor(end/NX);
    let x=i%NX,y=Math.floor(i/NX),steps=NX+NY+4;
    while(i!==end&&--steps>0){
      const tx=x===ex?Infinity:Math.abs((x+(sx>0?1:0))*CELL-a.x)*dy;
      const ty=y===ey?Infinity:Math.abs((y+(sy>0?1:0))*CELL-a.y)*dx;
      if(tx===ty&&(mask[i+sx]||mask[i+sy*NX]))return false;
      if(tx<=ty){x+=sx;i+=sx;}
      if(ty<=tx){y+=sy;i+=sy*NX;}
      if(mask[i])return false;
    }
    return i===end;
  }
  free(p,from=p){
    const id=gridIndex(p);
    if(!this.mask[id])return point(p.x,p.y);
    const x=id%NX,y=Math.floor(id/NX),bias=.6*dist(from,p);
    let best=Infinity,chosen;
    // Search expanding square rings. By the triangle inequality, the score
    // of any unvisited cell c is at least .6*dist(from,p) + .4*dist(p,c).
    for(let r=1;r<Math.max(NX,NY);r++){
      const left=Math.max(0,x-r),right=Math.min(NX-1,x+r);
      for(let j=Math.max(0,y-r);j<=Math.min(NY-1,y+r);j++){
        const edge=Math.abs(j-y)===r;
        for(let k=left;k<=right;k+=edge?1:Math.max(1,right-left)){
          const i=j*NX+k;
          if(this.mask[i])continue;
          const c=points[i], d=dist(p,c)+.6*dist(from,c);
          if(d<best){best=d;chosen=c;}
        }
      }
      if(best<=bias+.4*(r+.5)*CELL)break;
    }
    return chosen;
  }
  path(a,b){
    // Moving targets need a new route. For fixed orders the unit has already
    // consumed part of the previous path, so check just its next waypoint.
    const old=this.routes.get(a);
    if(old&&old.x===b.x&&old.y===b.y&&old.trail===a.trail&&a.trail.length&&this.clear(a,a.trail[0]))return a.trail;
    // A shoreline deposit may lie in the safety margin of a blocked tile.
    // Pick its closest walkable point, even when a farther one is on our side.
    const dest=this.free(b,ore[b.i]===b?b:a);
    if(!dest)return [];
    if(this.clear(a,dest))return [dest];
    let start=gridIndex(a);
    const goal=gridIndex(dest);
    let escape=null;
    if(this.mask[start]){
      escape=this.free(a,dest);
      if(!escape)return [dest];
      start=gridIndex(escape);
      if(start===goal)return dist(a,escape)>2?[escape,dest]:[dest];
    }
    // Reuse A* scratch space. pos is zero for unseen cells, negative after
    // visiting, and otherwise the cell's index in the binary min-heap.
    if(!this.search){
      const n=points.length;
      this.search={prev:new Int32Array(n),g:new Float64Array(n),f:new Float64Array(n),
        heap:new Int32Array(n+1),pos:new Int32Array(n)};
    }
    const {prev,g,f,heap,pos}=this.search,mask=this.mask;
    const gx=goal%NX,gy=Math.floor(goal/NX),saving=1+1/YS-Math.hypot(1,1/YS);
    let count=1;
    pos.fill(0);heap[1]=start;pos[start]=1;g[start]=0;
    while(count){
      let n=heap[1];
      if(n===goal){
        // Only retain bends. Use the real endpoints so an off-centre start
        // cannot cut across the edge of a lake on its way to the first bend.
        const anchor=escape||a;
        const trail=[dest];let tail=dest;
        while(n!==start&&trail.length<4096){
          const parent=prev[n];
          if(!this.clear(tail,parent===start?anchor:points[parent])){
            trail.push(points[n]);tail=points[n];
          }
          n=parent;
        }
        if(escape&&dist(a,escape)>2)trail.push(escape);
        trail.reverse();
        this.routes.set(a,{x:b.x,y:b.y,trail});
        return trail;
      }
      pos[n]=-1;
      const last=heap[count--];
      if(count){
        let slot=1;
        while(2*slot<=count){
          let c=2*slot;
          if(c<count&&f[heap[c+1]]<f[heap[c]])c++;
          if(f[last]<=f[heap[c]])break;
          heap[slot]=heap[c];pos[heap[c]]=slot;slot=c;
        }
        heap[slot]=last;pos[last]=slot;
      }
      for(const move of this.moves){
        const k=n+move.offset;
        if(mask[k]||pos[k]<0||mask[n+move.dx]||mask[n+move.dy])continue;
        const cost=g[n]+move.cost;
        if(pos[k]&&cost>=g[k])continue;
        // Octile distance with the same vertical scale as movement.
        const dx=Math.abs(gx-k%NX),dy=Math.abs(gy-Math.floor(k/NX));
        prev[k]=n;g[k]=cost;f[k]=cost+dx+dy/YS-Math.min(dx,dy)*saving;
        let slot=pos[k]||++count;
        while(slot>1&&f[k]<f[heap[slot>>1]]){
          const parent=heap[slot>>1];
          heap[slot]=parent;pos[parent]=slot;slot>>=1;
        }
        heap[slot]=k;pos[k]=slot;
      }
    }
    return escape?[escape]:[];
  }
}

const LEVELS=['Разведка','Тактика','Ветеран','Маршал'];
const isBuilding=e=>units[e.kind].building;
// Дрон за работой не мешает проходу своих: сквозь добытчиков армия идёт, как в StarCraft.
const isBusyWorker=e=>e.kind==='drone'&&Boolean(e.order==='gather'||e.constructing||e.repair||e.cast);
const isArmy=e=>(units[e.kind].damage||e.kind==='healer')&&!isBuilding(e)&&!e.parent;
const catalog=(k,race)=>k==='hq'?['drone']:k==='factory'?
  ['scout','tank','wing','spy','cruiser','healer']:k==='cruiser'&&race===1?['escort']:[];
const tripleRocks=[[800,554,98,65],[516,411,76,59],[1084,411,76,59],[800,860,100,64],
  [232,292,123,70],[1368,292,123,70],[111,520,68,57],[1489,520,68,57],[505,98,65,74],[1095,98,65,74]];
let mapSize=0, mapSeed=0, mapOreSeed=0, me=0, randomAxes=null;
function spawnLabel(count,spot){
  const n=count===4?4:count===3?3:2;
  if(n===2)return spot===1?'↗ СВ':'↙ ЮЗ';
  if(n===3)return ['↙ ЮЗ','↘ ЮВ','↑ Север'][spot]||('Поз. '+(spot+1));
  return ['↙ ЮЗ','↗ СВ','↖ СЗ','↘ ЮВ'][spot]||('Поз. '+(spot+1));
}
function normalizeSpawns(spawns,n){
  const out=[],used=new Set();
  for(let i=0;i<n;i++){
    const v=Array.isArray(spawns)?spawns[i]:i;
    if(Number.isInteger(v)&&v>=0&&v<n&&!used.has(v)){out.push(v);used.add(v);}
    else out.push(-1);
  }
  for(let i=0;i<n;i++)if(out[i]<0){
    for(let s=0;s<n;s++)if(!used.has(s)){out[i]=s;used.add(s);break;}
  }
  return out;
}
function syncBasePos(spawns){
  if(!rawBasePos||!rawBasePos.length)return;
  const n=rawBasePos.length;
  const norm=normalizeSpawns(spawns,n);
  basePos=norm.map(s=>rawBasePos[s]);
}
function spawnOf(t){
  const sp=typeof game!=='undefined'&&game?.s?.spawns;
  const n=rawBasePos?rawBasePos.length:2;
  return Array.isArray(sp)&&Number.isInteger(sp[t])&&sp[t]>=0&&sp[t]<n?sp[t]:t;
}
function baseAxes(s){
  if(mapSeed>0&&rawBasePos&&rawBasePos[s]){
    if(randomAxes&&randomAxes[s])return randomAxes[s];
    return {sx:rawBasePos[s].x>W/2?-1:1, sy:rawBasePos[s].y>H/2?-1:1};
  }
  return {
    sx:(s===1||s===3)?-1:1,
    sy:mapSize===3?(s===2?-1:1):(s===1||s===2)?-1:1
  };
}
function rawBasePoint(s,x,y){
  const {sx,sy}=baseAxes(s);
  return point(rawBasePos[s].x+(x-280)*sx,rawBasePos[s].y+(y-690)*sy);
}
function basePoint(t,x,y,spot=spawnOf(t)){
  return rawBasePoint(spot,x,y);
}
const deposits3=[[500,633,1],[1100,633,1],[800,419,1],[650,518,0],[950,518,0],
  [777,680,0],[815,698,0],[280,421,0],[1320,421,0],[600,220,0],[1000,220,0]];
function depositCount(n,a,seed=0,oSeed=0){
  configureMap(n,a,seed,oSeed);
  return ore.length;
}
// Сиды от 2^32 означают раскладку без взаимной видимости на старте. Меньшие сиды остались в сохранениях 3.9:
// для них карта строится прежним алгоритмом, иначе жилы не совпадут с уже стоящими зданиями.
const FAIR_LAYOUT=4294967296;
// Сиды от 2^33: для трёх и четырёх игроков базы стоят на равных расстояниях друг от друга.
const EQUAL_LAYOUT=2*FAIR_LAYOUT;
// Ищет среди годных мест почти правильный треугольник, а для четверых прямоугольник или ромб случайного размера
// и поворота. Ближайший враг у всех одинаково далеко, но по своей базе нельзя вычислить, где чужие.
function equalSpots(size,rnd,footprint,fits,clearance){
  const mx=150,my=140,tight=area===1,close=tight||size===4&&area===2,rockGap=close?78:98,lakeGap=close?86:115;
  const want=tight?(size===4?16:40):size===4&&area===2?40:70;
  // На тесных картах вчетвером пара машин может оказаться на скале: Match и так переставит их на свободное место.
  const loose=close&&size===4?4:0;
  const pool=[],quota=70,counts=[0,0,0,0];
  for(let tries=0;tries<14000&&pool.length<quota*4;tries++){
    const q=tries%4;
    if(counts[q]>=quota)continue;
    const p=point(Math.round(mx+((q&1)+rnd())*(W/2-mx)),Math.round(my+((q>>1)+rnd())*(H/2-my)));
    if(blocked(p.x,p.y,rockGap)||lakeAt(p.x,p.y,lakeGap))continue;
    const turns=[];
    for(const sx of [1,-1])for(const sy of [1,-1]){const f=footprint(p,sx,sy);if(f.filter(q=>!fits(q)).length<=loose)turns.push({axes:{sx,sy},f});}
    if(turns.length){pool.push({p,turns});counts[q]++;}
  }
  const n=pool.length,gap=new Float64Array(n*n);
  if(n<size)return null;
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)gap[i*n+j]=gap[j*n+i]=dist(pool[i].p,pool[j].p);
  const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1)),v=list[i];list[i]=list[j];list[j]=v;}return list;};
  const order=shuffle(Array.from({length:n},(_,i)=>i)),near=Math.min(560,W*.3),sets=[];
  // Разброс: насколько у игроков различаются ближайший соперник и среднее расстояние до всех.
  const spread=(ids,d)=>{
    const rows=ids.map((a,i)=>ids.filter((_,j)=>j!==i).map(b=>d(a,b)).sort((x,y)=>x-y));
    const first=rows.map(r=>r[0]),mean=rows.map(r=>r.reduce((x,y)=>x+y,0)/r.length);
    // Ближайший сосед важнее: общая дальность у ромба может немного отличаться.
    return Math.max(Math.max(...first)/Math.min(...first)-1,(Math.max(...mean)/Math.min(...mean)-1)*.45);
  };
  const straight=(a,b)=>gap[a*n+b];
  if(size===3){
    for(const i of order){
      let taken=0;
      for(const j of order){
        const d=gap[i*n+j];
        if(j===i||d<near||taken>=6)continue;
        for(const k of order){
          if(k===i||k===j||Math.abs(gap[i*n+k]-d)>d*.05||Math.abs(gap[j*n+k]-d)>d*.05)continue;
          sets.push([i,j,k]);taken++;break;
        }
      }
      if(sets.length>=900)break;
    }
  }else{
    // Диагонали параллелограмма делят друг друга пополам: ищем пары отрезков с общей серединой и проверяем расстояния.
    const cell=70,buckets=new Map();
    search:for(const i of order)for(const j of order){
      if(j<=i||gap[i*n+j]<near*1.25)continue;
      const a=pool[i].p,b=pool[j].p,x=(a.x+b.x)/2,y=(a.y+b.y)/2/YS,d=gap[i*n+j];
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(const o of buckets.get((Math.floor(x/cell)+u)*4096+Math.floor(y/cell)+v)||[]){
        if(Math.max(o.d,d)>Math.min(o.d,d)*1.38||Math.hypot(o.x-x,o.y-y)>d*.055)continue;
        const sides=[gap[i*n+o.i],gap[j*n+o.i],gap[i*n+o.j],gap[j*n+o.j]],lo=Math.min(...sides),hi=Math.max(...sides);
        if(lo<near||lo<hi*.66)continue;
        const ids=[i,o.i,j,o.j];
        if(spread(ids,straight)<=.06)sets.push(ids);
      }
      const key=Math.floor(x/cell)*4096+Math.floor(y/cell),list=buckets.get(key);
      if(list)list.push({i,j,x,y,d});else buckets.set(key,[{i,j,x,y,d}]);
      if(sets.length>=2500)break search;
    }
  }
  const list=shuffle(sets).slice(0,160),finals=[],enough=area===1?12:area===2?8:area===4?5:3;
  for(const ids of list){
    if(finals.length>=enough)break;
    const o={ids,s:spread(ids,straight)};
    for(let tries=0;tries<5;tries++){
      // Разворот базы случайный: по нему не должно быть видно, в какой стороне враг.
      const pick=o.ids.map(i=>pool[i].turns[Math.floor(rnd()*pool[i].turns.length)]);
      let clear=Infinity;
      for(let i=0;i<size;i++)for(let j=0;j<i;j++)clear=Math.min(clear,clearance(pick[i].f,pick[j].f));
      if(clear>=want){finals.push({...o,pick});break;}
    }
  }
  if(!finals.length)return null;
  // Из случайных финалистов берём тот, где поровну не только по прямой, но и по земле, в обход скал и озёр.
  terrainMask=points.map(p=>blocked(p.x,p.y,14));
  const nav=new Navigation([]),memo=new Map();
  const route=(a,b)=>{
    const key=a<b?a*n+b:b*n+a;
    if(!memo.has(key)){
      let from=pool[a].p,sum=0;
      for(const p of nav.path({...from,trail:[]},pool[b].p)){sum+=dist(from,p);from=p;}
      memo.set(key,sum||gap[a*n+b]*2);
    }
    return memo.get(key);
  };
  for(const o of finals)o.score=o.s+spread(o.ids,route);
  // Не всегда лучший: иначе на тесной карте выпадала бы одна и та же расстановка.
  const least=Math.min(...finals.map(o=>o.score)),even=finals.filter(o=>o.score<=Math.max(least+.03,.12));
  const best=even[Math.floor(rnd()*even.length)];
  const seats=shuffle(best.ids.map((_,i)=>i));
  return {picked:seats.map(i=>pool[best.ids[i]].p),axes:seats.map(i=>best.pick[i].axes)};
}
function configureMap(n,scale=1,seed=0,oSeed=0){
  const size=n===4?4:n===3?3:2;
  if(!validArea(scale))scale=1;
  const normSeed=Number.isSafeInteger(seed)&&seed>0?seed:0;
  const normOre=Number.isInteger(oSeed)&&oSeed>0?(oSeed>>>0):0;
  if(size===mapSize&&scale===area&&normSeed===mapSeed&&normOre===mapOreSeed)return;
  mapSize=size;area=scale;mapSeed=normSeed;mapOreSeed=normOre;
  W=MAPS[area].w;H=MAPS[area].h; NX=W/CELL;NY=H/CELL;
  points=Array.from({length:NX*NY},(_,i)=>center(i));
  const trio=size===3, quad=size===4;
  const k8=area===8?1.75:1;
  const qx=scale===1?580:scale===2?860:Math.round(830*k8), qy=Math.round(200*k8);
  const reflect=({x,y})=>point(W-x,trio?y:H-y);
  rocks=[];lakes=[];ore=[];extraBonuses=[];
  const pair=(x,y,rx,ry,kind)=>{
    const p=reflect({x,y});
    for(const v of [point(x,y),p]){
      if(kind)lakes.push({...v,rx,ry,kind});
      else rocks.push([v.x,v.y,rx,ry]);
    }
  };
  if(area===1){
    rocks=trio?tripleRocks:originalRocks;
    if(trio){
      pair(352,219,115,66,'water');pair(414,247,84,49,'water');
      pair(567,810,89,55,'lava');pair(631,784,59,33,'lava');
      pair(168,407,62,38,'lava');
    }else{
      pair(243,265,116,65,'water');pair(330,267,82,51,'water');
      pair(502,483,52,40,'lava');pair(540,514,49,33,'lava');
      pair(755,246,72,44,'water');
    }
  }else if(area===2){
    // The central strait is broken by a broad land bridge and two flank routes.
    pair(355,H-509,118,58);pair(670,H-129,134,78);
    pair(1007,H-415,92,69);pair(695,329,121,68);
    pair(572,H-426,118,65,'water');pair(681,H-458,93,54,'water');
    pair(749,H-496,68,41,'water');
    pair(900,H-222,103,53,'lava');pair(954,H-172,63,44,'lava');
    pair(411,426,138,58,'lava');pair(493,457,91,46,'lava');
    if(trio){
      rocks.push([1200,770,120,70],[1200,1155,110,60]);
      pair(923,446,68,93,'water');pair(994,510,94,71,'water');
      pair(147,692,70,80);
      lakes.push({x:1200,y:950,rx:107,ry:58,kind:'lava'});
    }else{
      pair(1206,330,110,150,'water');pair(1146,455,98,74,'water');
      pair(890,634,90,59);pair(379,159,149,80);
      pair(152,669,68,94,'water');
    }
  }else{
    const S=v=>Math.round(v*k8);
    pair(S(240),H-S(537),S(126),S(64));pair(S(665),H-S(127),S(150),S(77));pair(S(997),H-S(642),S(135),S(74));
    pair(S(1160),H-S(286),S(104),S(74));pair(S(415),S(662),S(127),S(63));pair(S(877),S(381),S(101),S(73));
    pair(S(1424),S(765),S(74),S(65));pair(S(226),S(219),S(105),S(63));pair(S(702),S(907),S(135),S(66));
    pair(S(515),H-S(503),S(129),S(74),'water');pair(S(629),H-S(538),S(104),S(55),'water');
    pair(S(734),H-S(569),S(69),S(49),'water');
    pair(S(865),H-S(336),S(105),S(65),'lava');pair(S(918),H-S(290),S(96),S(47),'lava');
    pair(S(1195),S(562),S(130),S(111),'water');pair(S(1299),S(626),S(86),S(62),'water');
    pair(S(151),S(876),S(81),S(135),'lava');pair(S(180),S(1009),S(65),S(88),'lava');
    pair(S(462),S(364),S(159),S(89),'water');pair(S(603),S(412),S(107),S(53),'water');
    pair(S(953),S(854),S(122),S(79),'lava');pair(S(1054),S(891),S(96),S(55),'lava');
    if(trio){
      pair(S(1250),S(1293),S(157),S(102),'water');pair(S(1353),S(1391),S(105),S(73),'water');
      pair(S(1408),S(1692),S(100),S(71),'lava');pair(S(1490),S(1727),S(74),S(41),'lava');
      rocks.push([S(1600),S(1050),S(122),S(68)],[S(1600),S(489),S(97),S(69)],[S(1600),S(1540),S(75),S(52)]);
    }else{
      pair(S(1586),S(382),S(117),S(161),'lava');pair(S(1518),S(524),S(83),S(82),'lava');
      pair(S(1080),S(130),S(124),S(59));
      lakes.push({x:S(1600),y:S(960),rx:S(167),ry:S(90),kind:'water'});
    }
  }
  const defaultRaw=trio?[point(Math.round(280*k8),H-Math.round(210*k8)),point(W-Math.round(280*k8),H-Math.round(210*k8)),point(W/2,Math.round(198*k8))]:
    quad?[point(Math.round(280*k8),H-Math.round(270*k8)),point(W-Math.round(280*k8),Math.round(270*k8)),point(qx,qy),point(W-qx,H-qy)]:
    [point(Math.round(280*k8),H-Math.round(270*k8)),point(W-Math.round(280*k8),Math.round(270*k8))];
  defaultBasePos=defaultRaw;
  if(normSeed>0){
    // По-настоящему случайное несимметричное расположение баз (разные расстояния между базами).
    let st=normSeed>>>0;
    const rnd=()=>{st=(st+0x6D2B79F5)>>>0;let x=Math.imul(st^(st>>>15),st|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
    if(normSeed<FAIR_LAYOUT){
      const picked=[];
      const minGapBase=Math.min(540,Math.round(W*.25));
      const marginX=215,marginY=195;
      for(let idx=0;idx<size;idx++){
        let chosen=null;
        for(const gapScale of [1,.82,.65]){
          const minGap=minGapBase*gapScale;
          for(let tries=0;tries<260;tries++){
            const cand=point(Math.round(marginX+rnd()*(W-2*marginX)),Math.round(marginY+rnd()*(H-2*marginY)));
            if(blocked(cand.x,cand.y,98)||lakeAt(cand.x,cand.y,115))continue;
            if(picked.some(o=>dist(o,cand)<minGap))continue;
            chosen=cand;break;
          }
          if(chosen)break;
        }
        picked.push(chosen||defaultRaw[idx]);
      }
      rawBasePos=picked;randomAxes=null;
    }else{
    // Стартовый «след» базы: здания и юниты из стартового набора (смещения относительно штаба, обзор, радиус)
    // плюс кольцо, где дроны будут добывать стартовые жилы. Базы расставляются так, чтобы ни один стартовый
    // объект одного игрока не попадал в обзор стартовых объектов другого — в начале матча никто никого не видит.
    const FOOT=[[0,0,'hq'],[113,-47,'factory'],[72,-115,'tower'],[-7,83,'relay'],[169,3,'scout'],[200,20,'scout'],
      [131,45,'tank'],[207,-60,'wing'],[-78,-43,'drone'],[-70,-73,'drone'],[-88,0,'drone'],[-56,46,'drone']];
    const footprint=(b,sx,sy)=>{
      const out=FOOT.map(([dx,dy,k])=>({x:b.x+dx*sx,y:b.y+dy*sy,v:units[k].vision,r:units[k].r,bld:!!units[k].building,air:!!units[k].air}));
      for(let a=0;a<8;a++)out.push({x:b.x+205*Math.cos(a*TAU/8),y:b.y+205*YS*Math.sin(a*TAU/8),v:units.drone.vision,r:units.drone.r,bld:false,ring:true});
      return out;
    };
    // «Ястреб» летает: ему важны только границы карты, а не скалы и озёра под ним.
    const fits=q=>q.x>=44&&q.x<=W-44&&q.y>=44&&q.y<=H-44&&(q.ring||q.air||!blocked(q.x,q.y,q.bld?q.r+4:10));
    const marginX=160,marginY=150;
    const minGap=Math.min(540,Math.round(W*.25))*.6;
    // Запас по обзору: минимум (расстояние − обзор наблюдателя − радиус цели) в обе стороны.
    const clearance=(a,b)=>{
      let clear=Infinity;
      for(const u of a)for(const w of b)clear=Math.min(clear,dist(u,w)-Math.max(u.v+w.r,w.v+u.r));
      return clear;
    };
    // Четыре базы на «Рубеже» почти не помещаются: случайные наборы там редко подходят, поэтому сразу идём к подбору.
    const crowded=size===4&&area===1;
    const want=crowded?25:70,rockGap=crowded?80:98,lakeGap=crowded?90:115;
    let best=size>2&&normSeed>=EQUAL_LAYOUT?equalSpots(size,rnd,footprint,fits,clearance):null,bestScore=best?Infinity:-Infinity;
    for(let attempt=0;attempt<(crowded||best?0:700);attempt++){
      const picked=[];
      for(let idx=0;idx<size;idx++){
        let chosen=null;
        for(let tries=0;tries<120;tries++){
          const cand=point(Math.round(marginX+rnd()*(W-2*marginX)),Math.round(marginY+rnd()*(H-2*marginY)));
          if(blocked(cand.x,cand.y,98)||lakeAt(cand.x,cand.y,115))continue;
          if(picked.some(o=>dist(o,cand)<minGap))continue;
          chosen=cand;break;
        }
        if(!chosen)break;
        picked.push(chosen);
      }
      if(picked.length<size)continue;
      // Для каждой базы выбираем ориентацию стартового набора: он должен помещаться на карте и смотреть прочь от соседей.
      const axes=[],feet=[];
      for(let i=0;i<size;i++){
        const others=picked.filter((_,j)=>j!==i);
        let pick=null,pickScore=-Infinity;
        for(const sx of [1,-1])for(const sy of [1,-1]){
          const f=footprint(picked[i],sx,sy);
          const bad=f.filter(q=>!fits(q)).length;
          let near=Infinity;
          for(const q of f)for(const o of others)near=Math.min(near,dist(q,o));
          const sc=near-bad*1000;
          if(sc>pickScore){pickScore=sc;pick={sx,sy,f};}
        }
        axes.push({sx:pick.sx,sy:pick.sy});feet.push(pick.f);
        if(pickScore<-500){feet.length=0;break;}
      }
      if(feet.length<size)continue;
      let clear=Infinity;
      for(let i=0;i<size;i++)for(let j=0;j<i;j++)clear=Math.min(clear,clearance(feet[i],feet[j]));
      if(clear>bestScore){bestScore=clear;best={picked,axes};}
      if(clear>=want)break;
    }
    if(bestScore<want){
      // Собираем пул годных мест с ориентацией и ищем среди них набор попарно «невидимых» друг другу баз.
      const pool=[];
      const counts=[0,0,0,0];
      for(let tries=0;tries<9000&&pool.length<200;tries++){
        // Поровну из каждой четверти карты, чтобы в пул попали и тесные углы.
        const q=tries%4;
        if(counts[q]>=50)continue;
        const cand=point(Math.round(marginX+((q&1)+rnd())*(W/2-marginX)),Math.round(marginY+((q>>1)+rnd())*(H/2-marginY)));
        const sx=rnd()<.5?-1:1,sy=rnd()<.5?-1:1;
        if(blocked(cand.x,cand.y,rockGap)||lakeAt(cand.x,cand.y,lakeGap))continue;
        const f=footprint(cand,sx,sy);
        if(f.every(fits)){pool.push({p:cand,axes:{sx,sy},f});counts[q]++;}
      }
      const memo=new Map();
      const pairClear=(i,j)=>{
        const key=i<j?i*200+j:j*200+i;
        if(!memo.has(key))memo.set(key,clearance(pool[i].f,pool[j].f));
        return memo.get(key);
      };
      let steps=0; // Ограничение в шагах, а не во времени: у всех игроков карта должна получиться одинаковой.
      const search=(chosen,options,limit)=>{
        if(chosen.length===size)return chosen;
        const left=options.slice();
        while(left.length>=size-chosen.length&&++steps<4000){
          const i=left.splice(Math.floor(rnd()*left.length),1)[0];
          const found=search([...chosen,i],left.filter(j=>pairClear(i,j)>=limit),limit);
          if(found)return found;
        }
        return null;
      };
      for(const limit of [want,8]){
        if(limit<=bestScore)break;
        steps=0;
        const found=search([],pool.map((_,i)=>i),limit);
        if(found){best={picked:found.map(i=>pool[i].p),axes:found.map(i=>pool[i].axes)};break;}
      }
    }
    if(best){rawBasePos=best.picked;randomAxes=best.axes;}
    else{rawBasePos=defaultRaw;randomAxes=null;}
    }
  }else{
    rawBasePos=defaultRaw;randomAxes=null;
  }
  basePos=rawBasePos.slice();
  const startBlds=[];
  for(let t=0;t<size;t++){
    startBlds.push(
      {p:rawBasePoint(t,280,690),r:units.hq.r},
      {p:rawBasePoint(t,393,643),r:units.factory.r},
      {p:rawBasePoint(t,352,575),r:units.tower.r},
      {p:rawBasePoint(t,273,773),r:units.relay.r}
    );
  }
  const clearOfStartBlds=pt=>startBlds.every(sb=>dist(sb.p,pt)>sb.r+34);
  const safeOre=(p,centerP)=>{
    if(!blocked(p.x,p.y,22)&&!lakeAt(p.x,p.y,26)&&rawBasePos.every(bp=>dist(bp,p)>82)&&clearOfStartBlds(p)&&ore.every(q=>dist(q,p)>30))return p;
    for(const rad of [110,140,170,205,235])for(let j=0;j<20;j++){
      const a=j*TAU/20,cand=point(Math.round(centerP.x+rad*Math.cos(a)),Math.round(centerP.y+rad*YS*Math.sin(a)));
      if(!blocked(cand.x,cand.y,22)&&!lakeAt(cand.x,cand.y,26)&&rawBasePos.every(bp=>dist(bp,cand)>82)&&clearOfStartBlds(cand)&&ore.every(q=>dist(q,cand)>30))return cand;
    }
    return point(clamp(p.x,88,W-88),clamp(p.y,88,H-88));
  };
  // Preserve the previous index order for saved gathering orders.
  const addOre=(p,type)=>ore.push({...p,type,i:ore.length});
  defaultBasePos=defaultRaw;
  if(normOre>0||normSeed>0){
    // Несимметричное случайное размещение стартовых жил И ложных/нейтральных «базовых» кластеров (кристаллы + янтарь),
    // чтобы по распределению ресурсов в тумане войны невозможно было угадать, где именно находятся базы врагов.
    let st2=((normOre||normSeed)^0x9E3779B9)>>>0;
    const rnd2=()=>{st2=(st2+0x6D2B79F5)>>>0;let x=Math.imul(st2^(st2>>>15),st2|1);x^=x+Math.imul(x^(x>>>7),x|61);return ((x^(x>>>14))>>>0)/4294967296;};
    const placeCluster=(centerP,types)=>{
      const baseAng=rnd2()*TAU;
      const nV=types.length;
      for(let k=0;k<nV;k++){
        const ang=baseAng+k*(TAU/nV)+(rnd2()-.5)*.95;
        const rad=112+rnd2()*88;
        const cand=point(Math.round(centerP.x+rad*Math.cos(ang)),Math.round(centerP.y+rad*YS*Math.sin(ang)));
        addOre(safeOre(cand,centerP),types[k]);
      }
    };
    // 1) Стартовые жилы у каждой реальной базы (индексы t*4 .. t*4+3 сохраняются для стартовых дронов),
    //    но под случайными углами, радиусами и в перемешанном порядке!
    for(let t=0;t<size;t++){
      const bag=[0,0,0,1];
      for(let k=3;k>0;k--){const j=Math.floor(rnd2()*(k+1));const tmp=bag[k];bag[k]=bag[j];bag[j]=tmp;}
      placeCluster(rawBasePos[t],bag);
    }
    // 2) Ложные/нейтральные кластеры (3-4 жилы с янтарём и кристаллами такого же масштаба)
    //    как в незанятых углах карты, так и на открытых полянах по всей карте.
    const pocketCenters=[];
    for(const dp of defaultRaw){
      if(rawBasePos.every(bp=>dist(bp,dp)>290)&&!blocked(dp.x,dp.y,75)&&!lakeAt(dp.x,dp.y,85)){
        const jitter=point(clamp(Math.round(dp.x+(rnd2()-.5)*110),155,W-155),clamp(Math.round(dp.y+(rnd2()-.5)*90),145,H-145));
        if(!blocked(jitter.x,jitter.y,65)&&!lakeAt(jitter.x,jitter.y,75))pocketCenters.push(jitter);
        else pocketCenters.push(dp);
      }
    }
    const targetPockets=area===1?5:area===2?8:area===4?12:20;
    for(let c=0;c<targetPockets;c++){
      for(let tries=0;tries<95;tries++){
        const p=point(Math.round(165+rnd2()*(W-330)),Math.round(150+rnd2()*(H-300)));
        if(blocked(p.x,p.y,68)||lakeAt(p.x,p.y,78))continue;
        if(rawBasePos.some(bp=>dist(bp,p)<275)||pocketCenters.some(pc=>dist(pc,p)<245))continue;
        pocketCenters.push(p);break;
      }
    }
    for(let idx=0;idx<pocketCenters.length;idx++){
      const fullFour=rnd2()<.65;
      const bag=fullFour?[0,0,0,1]:(rnd2()<.75?[0,0,1]:[0,0,0]);
      for(let k=bag.length-1;k>0;k--){const j=Math.floor(rnd2()*(k+1));const tmp=bag[k];bag[k]=bag[j];bag[j]=tmp;}
      placeCluster(pocketCenters[idx],bag);
    }
    // 3) Одиночные и парные разбросанные жилы между кластерами для естественного рисунка карты.
    const scatterCount=area===1?6:area===2?10:area===4?16:28;
    for(let c=0;c<scatterCount;c++){
      for(let tries=0;tries<80;tries++){
        const p=point(Math.round(120+rnd2()*(W-240)),Math.round(115+rnd2()*(H-230)));
        if(blocked(p.x,p.y,28)||lakeAt(p.x,p.y,34))continue;
        if(rawBasePos.some(bp=>dist(bp,p)<195)||ore.some(q=>dist(q,p)<54))continue;
        addOre(p,rnd2()<.34?1:0);break;
      }
    }
    // 4) Бонусные точки баффов с проверкой дистанции от всех жил.
    const bonusCount=area===1?8:area===2?10:area===4?14:20;
    for(let c=0;c<bonusCount;c++){
      for(let tries=0;tries<85;tries++){
        const p=point(Math.round(150+rnd2()*(W-300)),Math.round(140+rnd2()*(H-280)));
        if(blocked(p.x,p.y,38)||lakeAt(p.x,p.y,45))continue;
        if(rawBasePos.some(bp=>dist(bp,p)<210)||ore.some(q=>dist(q,p)<58)||extraBonuses.some(q=>dist(q,p)<165))continue;
        extraBonuses.push({...p,kind:Object.keys(buffs)[c%4]});break;
      }
    }
  }else if(area===1){
    if(trio){
      for(let t=0;t<3;t++)for(const [x,y,type] of fields.slice(0,4))addOre(rawBasePoint(t,x,y),type);
      for(const [x,y,type] of deposits3)addOre(point(x,y),type);
    }else if(quad){
      for(let t=0;t<4;t++)for(const [x,y,type] of fields.slice(0,4))addOre(rawBasePoint(t,x,y),type);
      for(const [x,y,type] of fields.slice(4)){
        const a=point(x,y),b=reflect(a);
        if(!blocked(a.x,a.y,26)&&!blocked(b.x,b.y,26)&&
           rawBasePos.every(bp=>dist(bp,a)>165&&dist(bp,b)>165)&&
           ore.every(q=>dist(q,a)>38&&dist(q,b)>38)&&dist(a,b)>42){
          addOre(a,type);addOre(b,type);
        }
      }
    }else ore=originalOre;
  }else{
    const baseClear=quad?240:320;
    const spaced=(p,margin,separation)=>!blocked(p.x,p.y,margin)&&!lakeAt(p.x,p.y,margin+25)&&
      rawBasePos.every(b=>dist(b,p)>baseClear)&&ore.every(q=>dist(q,p)>separation)&&extraBonuses.every(q=>dist(q,p)>96);
    // Search concentric rings so deposits and buffs are deterministic even on narrow shores.
    const findSite=(x,y,margin,separation)=>{
      for(let ring=0;ring<44;ring++)for(let j=0;j<=ring*10;j++){
        const a=2*Math.PI*j/(ring*10+1),p=point(Math.round(x+ring*24*Math.cos(a)),Math.round(y+ring*18*Math.sin(a)));
        if(spaced(p,margin,separation)&&spaced(reflect(p),margin,separation)&&dist(p,reflect(p))>separation)return p;
      }
      throw Error('No free deposit site');
    };
    if(trio){
      for(let t=0;t<3;t++)for(const [x,y,type] of fields.slice(0,4))addOre(safeOre(rawBasePoint(t,x,y),rawBasePos[t]),type);
      addOre(point(W/2,area===2?626:Math.round(849*k8)),1);
      for(const [x,y,type] of [[.27,.52,1],[.39,.26,0],[.4,.77,0],[.1,.45,0],[.21,.15,0]]){
        const p=findSite(W*x,H*y,38,66);
        addOre(p,type);addOre(reflect(p),type);
      }
    }else if(quad){
      for(let t=0;t<4;t++)for(const [x,y,type] of fields.slice(0,4))addOre(safeOre(rawBasePoint(t,x,y),rawBasePos[t]),type);
      const midPairs=[];
      for(const [x,y,type] of fields.slice(4)){
        const p=findSite(x*W/1600,y*H/960,31,38);
        addOre(p,type);midPairs.push([reflect(p),type]);
      }
      for(const [rp,type] of midPairs)addOre(rp,type);
    }else{
      for(const [x,y,type] of fields.slice(0,4))addOre(safeOre(rawBasePoint(0,x,y),rawBasePos[0]),type);
      for(const [x,y,type] of fields.slice(4))addOre(findSite(x*W/1600,y*H/960,33,38),type);
      for(const o of ore.slice())addOre(reflect(o),o.type);
    }
    const seeds=area===2?[[.295,.79],[.422,.47]]:
      area===8?[[.16,.84],[.28,.78],[.41,.82],[.18,.56],[.33,.50],[.45,.42],[.14,.28],[.29,.20],[.42,.15],[.24,.66]]:
      [[.225,.808],[.36,.822],[.194,.535],[.35,.485],[.13,.28],[.38,.146]];
    for(const [ax,ay] of seeds){
      const p=findSite(W*ax,H*ay,84,125);
      for(const [dx,dy,type] of [[-38,-10,0],[0,15,0],[45,-7,1]]){
        const spot=point(p.x+dx,p.y+dy);addOre(spot,type);addOre(reflect(spot),type);
      }
    }
    const locations=[[.19,.58],[.27,.72],[.37,.32],[.441,.59],[.172,.21],[.396,.87],[.321,.48],[.145,.389]];
    for(const [x,y] of locations.slice(0,area===2?6:8)){
      const p=findSite(W*x,H*y,40,60),kind=Object.keys(buffs)[extraBonuses.length/2%4];
      extraBonuses.push({...p,kind},{...reflect(p),kind});
    }
  }
  terrainMask=points.map(p=>blocked(p.x,p.y,14));
}
configureMap(2);
function makeCreative(){
  return {
    instantBuild:true,
    freeBuild:true,
    instantProd:false,
    pauseAI:false,
    revealEnemyBase:false,
    noFog:false,
    applyAll:false,
    placeRace:-1,
    placeTeam:0,
    global:{atk:1,hp:1,cd:1},
    units:{}
  };
}
function baseAbilityCD(kind,race=0){
  if(kind==='spy')return [18,25,28][race]||18;
  if(kind==='healer')return [90,20,4][race]??4;
  if(kind==='cruiser')return [25,3,24][race]??25;
  if(kind==='drone')return race===0?32:0;
  if(kind==='relay')return race===1?35:0;
  if(kind==='nova')return NOVA_RELOAD;
  return 0;
}
const STEP=1/25;
class Match {
  constructor(level=1, data, players=0, races=[],fieldArea=1,creative=false,botLevels=null,oreCaps=DEFAULT_ORE,startRes=null,allies=null,spawns=null,spawnSeed=0,oreSeed=0){
    const seedVal=data?(Number.isInteger(data.spawnSeed)&&data.spawnSeed>0?data.spawnSeed:0):(Number.isInteger(spawnSeed)&&spawnSeed>0?EQUAL_LAYOUT+(spawnSeed>>>0):0);
    const oreSeedVal=data?(Number.isInteger(data.oreSeed)&&data.oreSeed>0?data.oreSeed:0):(Number.isInteger(oreSeed)&&oreSeed>0?oreSeed:0);
    configureMap(data?data.players:players,data?data.area:fieldArea,seedVal,oreSeedVal);
    const baseC=Array.isArray(startRes)&&Number.isFinite(Number(startRes[0]))?clamp(Math.round(Number(startRes[0])),0,99999):(creative?5000:DEFAULT_START[0]);
    const baseA=Array.isArray(startRes)&&Number.isFinite(Number(startRes[1]))?clamp(Math.round(Number(startRes[1])),0,99999):(creative?1500:DEFAULT_START[1]);
    // Честная экономика: боты любого уровня сложности стартуют ровно с теми же ресурсами, что и игрок (без ресурсов из воздуха).
    this.s=data||{time:0, level, bodies:[], stock:[[baseC,baseA],[baseC,baseA]], id:0, kills:[0,0], result:null,
      players,winner:-1,removed:[],wave:0, raid:[68,46,30,26][level], ai:3, alert:0, engaged:false, paused:false, pausedBy:-1};
    if(!Array.isArray(this.s.startRes)||this.s.startRes.length!==2)this.s.startRes=[baseC,baseA];
    if(typeof this.s.paused!=='boolean')this.s.paused=false;
    if(!Number.isInteger(this.s.pausedBy))this.s.pausedBy=-1;
    if(!players&&(creative||this.s.creative)){
      const c=this.s.creative;
      this.s.creative=typeof c==='object'&&c?{...makeCreative(),...c,
        global:{...makeCreative().global,...(c.global||{})},
        units:{...(c.units||{})}}:makeCreative();
    }else if(players){
      delete this.s.creative;
    }
    this.s.area=area;
    this.s.spawnSeed=seedVal;
    this.s.oreSeed=oreSeedVal;
    if(!this.s.foundBases||typeof this.s.foundBases!=='object')this.s.foundBases={};
    const capC=clamp(Math.round((Number(oreCaps?.[0])||DEFAULT_ORE[0])/1000)*1000,1000,50000);
    const capA=clamp(Math.round((Number(oreCaps?.[1])||DEFAULT_ORE[1])/1000)*1000,1000,50000);
    if(!Array.isArray(this.s.oreCaps)||this.s.oreCaps.length!==2)this.s.oreCaps=[capC,capA];
    if(!Array.isArray(this.s.oreLeft)||this.s.oreLeft.length!==ore.length){
      this.s.oreLeft=ore.map(o=>this.s.oreCaps[o.type]);
    }
    // Only the host resolves strikes. Preserve the roll sequence across local saves.
    if(!Number.isInteger(this.s.guardSeed))this.s.guardSeed=Math.floor(Math.random()*4294967296);
    if(!Number.isInteger(this.s.diceSeed))this.s.diceSeed=Math.floor(Math.random()*4294967296);
    // Память движения и сетка соседей нужны только симуляции: в сохранения и пакеты они не попадают.
    this.memory=new Map();this.cells=null;this.resisted=new Map();
    // Old 1.1 saves contained only the human faction.
    if(!this.s.races)this.s.races=Array.from({length:this.s.players||2},(_,i)=>validRace(races[i])?races[i]:0);
    if(!Array.isArray(this.s.allies)||this.s.allies.length!==this.s.races.length){
      this.s.allies=this.s.races.map((_,i)=>Array.isArray(allies)&&Number.isInteger(allies[i])&&allies[i]>=0&&allies[i]<4?allies[i]:i);
    }
    this.s.spawns=normalizeSpawns(data?data.spawns:spawns,this.s.races.length);
    syncBasePos(this.s.spawns);
    if(!this.s.strikes)this.s.strikes=[];
    if(!this.s.bonuses)this.s.bonuses=makeBonuses();
    if(!this.s.tech)this.s.tech=this.s.races.map(()=>({}));
    if(!Array.isArray(this.s.plunderFrac)||this.s.plunderFrac.length!==this.s.races.length){
      this.s.plunderFrac=this.s.races.map(()=>[0,0]);
    }
    if(!Array.isArray(this.s.tactics)||this.s.tactics.length!==this.s.races.length){
      this.s.tactics=this.s.races.map(()=>makeTactics());
    }
    if(data)for(const b of this.s.bodies){
      const oldShield=b.shield;
      this.prepare(b);
      // Saves through 1.5 had no balance marker. Keep the fraction of each
      // health/shield bar, including captured units, copies and health buffs.
      if(!data.balanceVersion){
        if(b.race===2&&b.kind==='tank')b.hp=b.hp/this.maxHP(b,285)*this.maxHP(b);
        if(b.race===1&&b.kind==='scout'&&oldShield!==undefined)b.shield=oldShield/38*this.armor(b);
      }
    }
    this.s.balanceVersion=16;
    if(!Array.isArray(this.s.gained)||this.s.gained.length!==this.s.races.length)this.s.gained=this.s.races.map(()=>[0,0]);
    // В сохранениях до 3.30 «Нова» не требовала исследований: уже построенные орудия остаются законными.
    if(data)for(let t=0;t<this.s.races.length;t++)if(this.s.tech[t].nova===undefined){
      const built=this.s.bodies.filter(b=>b.team===t&&b.kind==='nova'&&!b.illusion).length;
      if(built)this.s.tech[t].nova=Math.min(NOVA_TIERS.length,built);
    }
    this.effects=[]; this.events=[]; this.alarm=0;
    if(!data){
      if(players){
        this.s.bots={};
        if(botLevels&&typeof botLevels==='object'){
          for(const [k,lv] of Object.entries(botLevels)){
            const ti=Number(k);
            if(Number.isInteger(ti)&&ti>=1&&ti<players&&Number.isInteger(lv)&&lv>=0&&lv<LEVELS.length)this.s.bots[ti]=lv;
          }
        }
        this.s.stock=Array.from({length:players},()=>[baseC,baseA]);
        this.s.kills=Array(players).fill(0);
        this.s.engaged=true;
        this.s.alarms=Array(players).fill(0);
      }
      for(let team=0;team<(players||2);team++){
        const sp=this.s.spawns[team];
        const make=(k,x,y,dir=7)=>{
          const d=mapSize===2?(dir+sp*4)%8:mapSize===3?(sp===1?(12-dir)%8:sp===2?(8-dir)%8:dir):
            (sp===1?(dir+4)%8:sp===2?(8-dir)%8:sp===3?(12-dir)%8:dir);
          let p=rawBasePoint(sp,x,y);
          if(units[k].building&&k!=='hq'){
            const r=units[k].r;
            const bad=pt=>blocked(pt.x,pt.y,r+4)||this.all.some(b=>units[b.kind].building&&dist(b,pt)<r+units[b.kind].r+12)||ore.some(o=>dist(o,pt)<r+32);
            if(bad(p)){
              const hqPos=rawBasePos[sp];
              outer:for(const rad of [96,126,156,186])for(let a=0;a<16;a++){
                const ang=a*TAU/16;
                const cand=point(clamp(hqPos.x+rad*Math.cos(ang),80,W-80),clamp(hqPos.y+rad*YS*Math.sin(ang),80,H-80));
                if(!bad(cand)){p=cand;break outer;}
              }
            }
          }
          return this.spawn(k,team,p,d);
        };
        make('hq',280,690); make('factory',393,643);
        make('tower',352,575);
        make('relay',273,773);
        make('scout',449,693); make('scout',480,710);
        make('tank',411,735); make('wing',487,630);
        [[202,647],[210,617],[192,690],[224,736]].forEach(([x,y],i)=>{
          const d=make('drone',x,y,i===3?3:4);
          const baseIdx=sp*(oreSeedVal>0||seedVal>0||mapSize>=3?4:fields.length);
          // Гейзер может стоять на любом из четырёх мест, а без станции газ не добыть: берём только кристаллы.
          const crystals=[0,1,2,3].map(n=>n+baseIdx).filter(n=>ore[n]&&ore[n].type===0);
          if(crystals.length)this.gather(d,crystals[i%crystals.length]);
        });
      }
    }
    this.refresh();
  }
  isCreative(team=0){
    return Boolean(!this.s.players&&this.s.creative&&(team===0||this.s.creative.applyAll));
  }
  isCreativeOwner(team=0){
    return Boolean(!this.s.players&&this.s.creative&&team===0);
  }
  enableCreative(){
    if(this.s.players)return;
    if(!this.s.creative)this.s.creative=makeCreative();
  }
  abilityCD(e,baseCD,refBase=baseAbilityCD(e.kind,e.race)||baseCD){
    if(!e||!this.isCreative(e.team))return baseCD;
    const c=this.s.creative,ov=c.units?.[e.kind];
    const mult=clamp(Number(c.global?.cd??1),0,100);
    const raw=ov&&Number.isFinite(ov.cd)?ov.cd*(refBase>0?baseCD/refBase:1):baseCD;
    return Math.max(0,raw*mult);
  }
  energyRateMult(e){
    if(!e||!this.isCreative(e.team))return 1;
    const ref=baseAbilityCD(e.kind,e.race);
    if(!ref)return 1;
    const eff=this.abilityCD(e,ref,ref);
    if(eff<=.05)return 1e4;
    return clamp(ref/eff,.05,100);
  }
  syncCreativeCooldowns(){
    if(!this.s.creative)return;
    const t=this.s.time;
    for(const u of this.all){
      if(!this.isCreative(u.team)||u.hp<=0)continue;
      const ref=baseAbilityCD(u.kind,u.race);
      const eff=ref?this.abilityCD(u,ref,ref):null;
      if(eff!==null){
        if(u.skillCD>eff)u.skillCD=eff;
        if((u.kind==='nova'||u.kind==='relay')&&u.cooldown>eff)u.cooldown=eff;
        if(u.kind==='cruiser'&&u.race===2&&u.senseReady>t+eff)u.senseReady=Math.max(u.senseUntil||t,t)+eff;
        if(eff<=.05&&Number.isFinite(u.energy))u.energy=100;
      }
      if(u.kind==='healer'&&u.race===0&&this.s.roarAt?.[u.team]>t){
        const rEff=this.abilityCD(u,FEAR_RELOAD,FEAR_RELOAD);
        if(this.s.roarAt[u.team]>t+rEff)this.s.roarAt[u.team]=t+rEff;
      }
    }
  }
  healAndChargeTeam(team=0){
    const t=this.s.time;
    if(this.s.roarAt)this.s.roarAt[team]=0;
    for(const u of this.all){
      if(u.team!==team||u.hp<=0||u.illusion)continue;
      if(u.build)u.build=0;
      u.hp=this.maxHP(u);
      if(this.armor(u))u.shield=this.armor(u);
      if(Number.isFinite(u.energy))u.energy=100;
      u.cooldown=0;u.skillCD=0;
      if(u.senseReady)u.senseReady=t;
      if(u.kind==='hq'&&u.guard&&u.race===1)u.guardEnergy=100;
    }
  }
  creativePreview(kind,team,p){
    if(!p||!Object.prototype.hasOwnProperty.call(units,kind))return 'Неизвестный объект';
    if(kind==='gas')return this.siteError(team,'gas',p);
    const r=units[kind].r;
    if(p.x<36||p.x>W-36||p.y<36||p.y>H-36)return 'За пределами карты';
    if(units[kind].building){
      if(blocked(p.x,p.y,r+4)||ore.some(m=>dist(m,p)<r+20))return 'Место занято рельефом или рудой';
      if(this.buildings.some(b=>b.hp>0&&dist(b,p)<units[b.kind].r+r+10))return 'Слишком близко к другому зданию';
      return '';
    }
    if(!units[kind].air&&blocked(p.x,p.y,4))return 'Непроходимая местность';
    return '';
  }
  creativeSpawn(kind,team,p,race=this.s.races[team]){
    const err=this.creativePreview(kind,team,p);
    if(err)return err;
    let pos=p, geyser=null;
    if(kind==='gas'){geyser=this.gasNodeAt(p,48);if(geyser)pos=point(geyser.x,geyser.y);}
    const b=this.spawn(kind,team,pos,team?4:7,validRace(race)?race:this.s.races[team]);
    if(geyser)b.gasNode=geyser.i;
    b.build=0;b.hp=this.maxHP(b);
    if(this.armor(b))b.shield=this.armor(b);
    if(units[kind].building)this.refresh();
    this.emit('pulse',b,{team},.45);
    return '';
  }
  gasNodeAt(p,maxDist=48){
    if(!p)return null;
    let best=null,bestD=maxDist;
    for(const o of ore){
      if(o.type!==1)continue;
      const d=dist(o,p);
      if(d<=bestD){bestD=d;best=o;}
    }
    return best;
  }
  gasStationOn(nodeIdx){
    const o=ore[nodeIdx];
    if(!o||o.type!==1)return null;
    return (this.buildings||[]).find(b=>b.kind==='gas'&&b.hp>0&&!b.illusion&&(b.gasNode===nodeIdx||dist(b,o)<22))||null;
  }
  canHarvestGas(team,nodeIdx){
    const st=this.gasStationOn(nodeIdx);
    return Boolean(st&&st.team===team&&!st.build&&!st.illusion&&this.oreRemaining(nodeIdx)>0);
  }
  oreRemaining(i){
    if(!Number.isInteger(i)||i<0||!this.s.oreLeft||i>=this.s.oreLeft.length)return 0;
    return Math.max(0,this.s.oreLeft[i]||0);
  }
  tactics(team=me){
    if(!Array.isArray(this.s.tactics))this.s.tactics=[];
    return this.s.tactics[team]||(this.s.tactics[team]=makeTactics());
  }
  setTactics(team,patch){
    if(!patch||typeof patch!=='object')return '';
    const t=this.tactics(team);
    if(['auto','focus','duel'].includes(patch.fire))t.fire=patch.fire;
    if(['strong','near'].includes(patch.prio))t.prio=patch.prio;
    if(typeof patch.skipSpies==='boolean')t.skipSpies=patch.skipSpies;
    let mineChanged=false;
    if(typeof patch.autoMine==='boolean'){t.autoMine=patch.autoMine;mineChanged=true;}
    if(Number.isFinite(Number(patch.mineC))){t.mineC=clamp(Math.round(Number(patch.mineC)),0,30);mineChanged=true;}
    if(Number.isFinite(Number(patch.mineA))){t.mineA=clamp(Math.round(Number(patch.mineA)),0,30);mineChanged=true;}
    if(mineChanged&&t.autoMine)this.autoAssignDrones(team);
    return '';
  }
  bestOreFor(team,d,res,bases){
    const minersOn=id=>this.all.filter(u=>u.team===team&&u.kind==='drone'&&u.hp>0&&!u.illusion&&u.order==='gather'&&u.mine===id).length;
    const enemies=this.buildings.filter(b=>!this.allied(b.team,team)&&b.hp>0&&!b.illusion&&(b.kind==='hq'||b.kind==='tower'));
    let best=null,bestScore=Infinity;
    for(const o of ore){
      if(o.type!==res||this.oreRemaining(o.i)<=0)continue;
      if(res===1&&!this.canHarvestGas(team,o.i))continue;
      if(lakeAt(o.x,o.y,26,'lava'))continue;
      let dHQ=Infinity;
      for(const b of bases){const db=dist(o,b);if(db<dHQ)dHQ=db;}
      const danger=enemies.some(eb=>dist(o,eb)<240)?1400:0;
      const score=dHQ*1.15+dist(d,o)*.35+minersOn(o.i)*95+danger;
      if(score<bestScore){bestScore=score;best=o;}
    }
    return best;
  }
  autoAssignDrones(team){
    const t=this.tactics(team);
    if(!t.autoMine)return;
    const bases=this.bases(team);
    if(!bases.length)return;
    const wantC=clamp(Math.round(Number(t.mineC)||0),0,30);
    const wantA=clamp(Math.round(Number(t.mineA)||0),0,30);
    const drones=this.all.filter(u=>u.team===team&&u.kind==='drone'&&!u.illusion&&u.hp>0&&!u.parent&&!(u.fearUntil>this.s.time));
    const idle=[],minC=[],minA=[];
    for(const d of drones){
      if(d.constructing||d.repair||d.converting||d.cast||d.order==='guard'||d.order==='move'||d.order==='patrol')continue;
      if(d.order==='gather'&&ore[d.mine]){
        if(ore[d.mine].type===0)minC.push(d);
        else minA.push(d);
      }else if(d.order==='idle'&&!d.goal){
        idle.push(d);
      }
    }
    const assign=(d,res)=>{
      const node=this.bestOreFor(team,d,res,bases);
      if(!node)return false;
      this.gather(d,node.i);
      if(res===0)minC.push(d);else minA.push(d);
      return true;
    };
    // 1) Свободных дронов распределяем по нехватке кристаллов и янтаря.
    while(idle.length&&(minC.length<wantC||minA.length<wantA)){
      const needC=wantC-minC.length, needA=wantA-minA.length;
      const res=needA>needC?1:0;
      const d=idle.shift();
      if(!assign(d,res)){
        const alt=res^1;
        if((alt===0&&minC.length<wantC)||(alt===1&&minA.length<wantA))assign(d,alt);
      }
    }
    // 2) Перебрасываем избыток с одного ресурса на другой (предпочитаем дронов без груза).
    const popExcess=list=>{
      let idx=list.findIndex(d=>!d.cargo);
      if(idx<0)idx=list.length-1;
      return list.splice(idx,1)[0];
    };
    while(minC.length>wantC&&minA.length<wantA){
      const d=popExcess(minC);
      if(!assign(d,1)){minC.push(d);break;}
    }
    while(minA.length>wantA&&minC.length<wantC){
      const d=popExcess(minA);
      if(!assign(d,0)){minA.push(d);break;}
    }
    // 3) Если игрок снизил квоту и есть лишние добытчики без груза — освобождаем их в резерв (для стройки/ремонта).
    while(minC.length>wantC){
      const idx=minC.findIndex(d=>!d.cargo);
      if(idx<0)break;
      const d=minC.splice(idx,1)[0];
      this.set(d,'idle');
    }
    while(minA.length>wantA){
      const idx=minA.findIndex(d=>!d.cargo);
      if(idx<0)break;
      const d=minA.splice(idx,1)[0];
      this.set(d,'idle');
    }
  }
  spawnOf(t){
    return Array.isArray(this.s?.spawns)&&Number.isInteger(this.s.spawns[t])?this.s.spawns[t]:t;
  }
  allyOf(t){
    return Array.isArray(this.s?.allies)&&Number.isInteger(this.s.allies[t])?this.s.allies[t]:t;
  }
  allied(a,b){
    return a===b||this.allyOf(a)===this.allyOf(b);
  }
  hostile(a,b){
    return !this.allied(a,b);
  }
  baseKnown(hq,t=me){
    if(!hq||hq.hp<=0)return false;
    if(this.allied(hq.team,t))return true;
    if(this.isCreativeOwner(t)&&(this.s.creative?.revealEnemyBase||this.s.creative?.noFog))return true;
    if(this.visible(hq,t))return true;
    const list=this.s.foundBases?.[this.allyOf(t)];
    return Array.isArray(list)&&list.includes(hq.id);
  }
  discoverBases(){
    if(!this.s.foundBases||typeof this.s.foundBases!=='object')this.s.foundBases={};
    const count=this.s.players||2;
    for(const hq of this.buildings){
      if(hq.kind!=='hq'||hq.build||hq.illusion||hq.hp<=0)continue;
      for(let t=0;t<count;t++){
        if(this.allied(hq.team,t)||this.s.removed?.includes(t))continue;
        const ak=this.allyOf(t);
        const list=this.s.foundBases[ak]||(this.s.foundBases[ak]=[]);
        if(list.includes(hq.id))continue;
        if(this.visible(hq,t)){
          list.push(hq.id);
          for(let m=0;m<count;m++)if(this.allyOf(m)===ak)this.notify('Обнаружен штаб врага!','ready',m);
        }
      }
    }
  }
  isEngaged(e){
    if(!e||isBuilding(e)||e.hp<=0||!e.target)return false;
    const q=this.get(e.target);
    if(!q||q.hp<=0||this.allied(q.team,e.team)||this.hidden(q,e.team))return false;
    return dist(e,q)<=stats(e.kind,e.race).range+units[q.kind].r+18;
  }
  hasSkill(team,key,race=this.s.races[team]){
    return Boolean(this.s.tech[team]?.['sk_'+key]);
  }
  skillLockError(team,key,race=this.s.races[team]){
    if(this.hasSkill(team,key,race))return '';
    const info=labTechInfo(race,key);
    return 'Изучите «'+(info?info.name:key)+'» в здании «'+labName(race)+'»';
  }
  unlockAllSkills(team=0){
    const tech=this.s.tech[team]||(this.s.tech[team]={});
    for(const list of LAB_TECHS)for(const item of list)tech['sk_'+item.key]=1;
    tech.nova=NOVA_TIERS.length;
  }
  novaTier(team){return clamp(this.s.tech[team]?.nova||0,0,NOVA_TIERS.length);}
  novaCount(team){return (this.buildings||this.all).filter(b=>b.kind==='nova'&&b.team===team&&b.hp>0&&!b.illusion).length;}
  // Пустая строка, если стороне можно поставить ещё одну «Нову».
  novaLock(team){
    const tier=this.novaTier(team);
    if(this.novaCount(team)<tier)return '';
    if(tier>=NOVA_TIERS.length)return 'Предел · '+NOVA_TIERS.length+' «Новы»';
    return (tier?'Для ещё одной «Новы» изучите «':'Сначала изучите «')+NOVA_TIERS[tier].name+'» · '+labName(this.s.races[team]);
  }
  researchNova(b){
    const next=NOVA_TIERS[this.novaTier(b.team)];
    if(!next)return 'Все ступени «Новы» изучены';
    if(this.buildings.some(q=>q.team===b.team&&q.hp>0&&q.study?.key==='nova'))return 'Уже изучается';
    const owner=this.isCreativeOwner(b.team);
    if(!(owner&&this.s.creative.freeBuild)&&!this.spend(b.team,next.cost))return 'Не хватает ресурсов';
    b.study={key:'nova',name:next.name,remaining:owner&&this.s.creative.instantProd?0:next.time,total:next.time};
    return '';
  }
  labResearch(b,key){
    if(!b||b.kind!=='lab'||b.build||b.illusion||b.hp<=0)return 'Выберите готовое здание технологий';
    if(b.study)return 'Идёт исследование';
    if(key==='nova')return this.researchNova(b);
    const info=labTechInfo(b.race,key);
    if(!info)return 'Улучшение недоступно';
    const skKey='sk_'+key;
    if(this.s.tech[b.team]?.[skKey])return 'Уже изучено';
    if(this.all.some(q=>q.team===b.team&&q.kind==='lab'&&q.hp>0&&q.study?.key===skKey))return 'Уже изучается';
    const free=this.isCreativeOwner(b.team)&&this.s.creative.freeBuild;
    if(!free&&!this.spend(b.team,info.cost))return 'Не хватает ресурсов';
    const instant=this.isCreativeOwner(b.team)&&this.s.creative.instantProd;
    b.study={key:skKey,name:info.name,remaining:instant?0:info.time,total:info.time};
    return '';
  }
  // Technology belongs to the commander. Captured units keep their species.
  researchInfo(team,key){
    if(key==='guard')return {level:0,cost:GUARD.cost,time:GUARD.time};
    if(key==='cooling')return {level:0,cost:COOLING.cost,time:COOLING.time};
    const level=this.s.tech[team][key]||0;
    return {level,cost:[125+75*level,30+25*level],time:15+8*level};
  }
  research(b,key){
    if(!b||b.kind!=='hq'||b.illusion||b.build||b.hp<=0)return 'Нужен готовый штаб';
    if(b.study)return 'Штаб ведёт исследование';
    if(key==='guard'){
      if(b.guard)return 'Защита уже установлена';
    }else if(key==='cooling'){
      if(b.cooling)return 'Охлаждение уже установлено в этом штабе';
    }else{
      if(!Object.prototype.hasOwnProperty.call(researchTypes,key))return 'Неизвестное исследование';
      if(this.bases(b.team).some(q=>q.study?.key===key))return 'Уже исследуется в другом штабе';
    }
    const {level,cost,time}=this.researchInfo(b.team,key);
    if(level>=3)return 'Максимальный уровень';
    const free=this.isCreativeOwner(b.team)&&this.s.creative.freeBuild;
    if(!free&&!this.spend(b.team,cost))return 'Не хватает ресурсов';
    const instant=this.isCreativeOwner(b.team)&&this.s.creative.instantProd;
    b.study={key,remaining:instant?.01:time,total:time};
    return '';
  }
  // Всё добытое проходит здесь: по этим суммам интерфейс показывает доход в секунду.
  gain(team,res,amount){
    this.s.stock[team][res]+=amount;this.s.gained[team][res]+=amount;
  }
  spend(team,cost){
    const stock=this.s.stock[team];
    if(cost.some((v,i)=>stock[i]<v))return false;
    cost.forEach((v,i)=>stock[i]-=v);
    return true;
  }
  pickup(e){
    if(e.illusion||e.parent||e.cloaked||e.buried||!this.s.bonuses.length)return;
    for(const b of this.s.bonuses){
      if(b.readyAt>this.s.time||Math.abs(e.x-b.x)>34||dist(e,b)>31)continue;
      if(!stats(e.kind,e.race).damage&&(b.kind==='damage'||b.kind==='burst'))continue;
      if(e.buff===b.kind)continue;
      const portion=e.hp/this.maxHP(e);
      e.buff=b.kind;e.hp=portion*this.maxHP(e);
      b.readyAt=this.s.time+80;
      this.emit('bonus',e,{kind:b.kind,team:e.team},1);
      this.notify(this.name(e.kind,e.team,e.race)+' · '+buffs[b.kind],'ready',e.team);
      return;
    }
  }
  canAim(e,q,key){
    if(!e||e.buried||e.fearUntil>this.s.time||!q||q.hp<=0||q.illusion||!this.visible(q,e.team))return false;
    if(key==='illusion')return !q.build;
    if(key==='blood')return q!==e&&!q.build&&this.allied(q.team,e.team)&&q.hp<this.maxHP(q);
    if(isBuilding(q)||e===q)return false;
    if(this.allied(q.team,e.team))return false;
    if(key==='jam')return true;
    if(['hypno','infect','convert'].includes(key)&&!CAPTURE_KINDS.includes(q.kind))return false;
    if(q.hypnosis||q.infection)return false;
    return key!=='infect'||q.race!==e.race;
  }
  skillFx(e,q,skill){
    this.emit('skill',q,{team:e.team,skill,sx:e.x,sy:e.y},.9);
  }
  transfer(q,team){
    const old=q.team;
    if(old===team)return;
    this.cancelCharge(q);
    if(q.radar)q.radar=false;
    if(q.senseUntil)delete q.senseUntil;
    if(q.buried)this.surface(q);
    for(const u of this.all){
      if(u.charge?.id===q.id)this.cancelCharge(u);
      if(u.target===q.id)this.set(u,'idle');
      if(u.parent===q.id){
        u.team=team;this.set(u,'idle');
      }
    }
    delete q.fearUntil;delete q.resumeMine;delete q.resumeRepair;
    q.team=team;
    if(q.parent)delete q.parent;
    this.set(q,'idle');
    q.repair=false;q.cloaked=false;q.fieldUntil=0;
    if(q.kind==='drone')q.cargo=0;
    const name=this.name(q.kind,team,q.race);
    this.notify(name+' сменил сторону','alarm',old);
    this.notify('Под вашим контролем · '+name,'ready',team);
  }
  makeCopy(e,q){
    const a=stats(q.kind,q.race);
    let p=null;
    for(const r of [a.r+36,a.r+72,a.r+110]){
      for(let i=0;i<12;i++){
        const angle=i*Math.PI/6;
        const candidate=point(e.x+Math.cos(angle)*r,e.y+Math.sin(angle)*r*YS);
        if(blocked(candidate.x,candidate.y,a.r+6)||ore.some(o=>dist(candidate,o)<a.r+20))continue;
        if(this.all.some(b=>dist(b,candidate)<a.r+units[b.kind].r+7))continue;
        p=candidate;break;
      }
      if(p)break;
    }
    if(!p)return false;
    const copy=this.spawn(q.kind,e.team,p,q.dir,q.race);
    copy.illusion=true;copy.until=this.s.time+35;copy.hp=this.maxHP(copy);copy.shield=0;
    if(a.building)this.refresh();
    this.skillFx(e,copy,'illusion');
    return true;
  }
  useSkill(e,key,q){
    if(!Object.prototype.hasOwnProperty.call(skills,key))return 'Нет такого умения';
    if(e.buried)return 'Сначала выйдите на поверхность';
    const s=skills[key];
    if(e.kind!==s.kind||e.race!==s.race||e.illusion||e.build||e.hp<=0)return 'Умение недоступно';
    const lockErr=this.skillLockError(e.team,key,e.race);
    if(lockErr)return lockErr;
    if(e.skillCD>0)return 'Перезарядка · '+Math.ceil(e.skillCD)+' с';
    if(s.energy&&e.energy<s.energy)return 'Нужно энергии · '+s.energy;
    if(!this.canAim(e,q,key))return ['hypno','infect','convert'].includes(key)?'Только дроны и базовая наземная техника':s.desc;
    if(dist(e,q)>s.range+units[q.kind].r)return 'Слишком далеко. Подведите ближе';
    const nextCD=this.abilityCD(e,s.cd);
    const freeCast=this.isCreativeOwner(e.team)&&(this.s.creative.freeBuild||nextCD<=.05);
    if(s.cost&&!freeCast&&!this.spend(e.team,s.cost))return 'Нужно 75 кристаллов и 20 газа';
    switch(key){
      case 'illusion':
        if(!this.makeCopy(e,q))return 'Нет места для иллюзии';
        break;
      case 'blood': {
        const freeHP=this.isCreative(e.team)&&nextCD<=.05;
        const amount=Math.min(95,this.maxHP(q)-q.hp,freeHP?95:e.hp-1);
        if(amount<=0)return 'Недостаточно здоровья у донора';
        if(!freeHP)e.hp-=amount;
        q.hp+=amount;break;
      }
      case 'jam':q.jammedUntil=this.s.time+8;q.target=0;this.cancelCharge(q);break;
      case 'infect':
        q.infection={team:e.team,at:this.s.time+6};
        for(const ally of this.side(e.team))if(ally.target===q.id){
          if(ally.order==='focus')this.set(ally,'idle');
          else ally.target=0;
        }
        this.notify('Заражение! Смена стороны через 6 с','alarm',q.team);break;
      case 'hypno':
        q.hypnosis={team:q.team,at:this.s.time+25};
        this.transfer(q,e.team);break;
      case 'convert':
        this.set(e,'hold');
        e.converting={id:q.id,at:this.s.time+CONVERT_TIME,total:CONVERT_TIME};
        this.notify('Переделка цели · 4 с','ok',e.team);
        this.notify('Вражеский дрон переделывает ваш юнит!','alarm',q.team);
        break;
    }
    if(key!=='illusion')this.skillFx(e,q,key);
    if(s.energy&&nextCD>.05)e.energy-=s.energy;
    if(e.kind==='spy')e.cloaked=false;
    e.skillCD=nextCD;
    return '';
  }
  // A single cooldown per commander prevents chains of map-wide roars.
  fearLeft(t){return Math.max(0,(this.s.roarAt?.[t]||0)-this.s.time);}
  fear(e){
    if(e.kind!=='healer'||e.race!==0||e.illusion||e.hp<=0||e.fearUntil>this.s.time)return 'Нужна Робозилла';
    const lockErr=this.skillLockError(e.team,'fear',0);
    if(lockErr)return lockErr;
    if(this.fearLeft(e.team))return 'Рёв через '+Math.ceil(this.fearLeft(e.team))+' с';
    if(!this.s.roarAt)this.s.roarAt={};
    this.s.roarAt[e.team]=this.s.time+this.abilityCD(e,FEAR_RELOAD,FEAR_RELOAD);
    this.emit('roar',e,{team:e.team},1.25);
    const affected=new Set();
    for(const u of this.all){
      if(this.allied(u.team,e.team)||u.hp<=0||isBuilding(u)||u.inside)continue;
      const base=this.hq(u.team,u);
      if(!base)continue;
      if(!u.fearUntil){
        if(u.order==='gather')u.resumeMine=u.mine;
        if(u.repair)u.resumeRepair=true;
      }
      if(u.charge)this.cancelCharge(u);
      if(u.buried)this.surface(u);
      this.set(u,'move',base);
      u.fearUntil=this.s.time+FEAR_TIME;
      affected.add(u.team);
    }
    for(const t of affected)this.notify('Рёв Робозиллы · отступление на '+FEAR_TIME+' с','alarm',t);
    this.notify('Рёв · враги отступают','ready',e.team);
    return '';
  }
  flee(e,dt){
    if(e.fearUntil>this.s.time+1e-7){
      const h=this.hq(e.team,e);
      if(h)this.walk(e,h,dt,74);
      return true;
    }
    delete e.fearUntil;
    this.set(e,'idle');
    if(e.resumeMine>=0)this.gather(e,e.resumeMine);
    if(e.resumeRepair)e.repair=true;
    delete e.resumeMine;delete e.resumeRepair;
    return false;
  }
  support(e){
    if(e.illusion||e.fearUntil>this.s.time)return 'Умение недоступно';
    if(['drone','healer'].includes(e.kind)&&e.race===0){
      const on=!e.repair;
      this.set(e,'idle');e.repair=on;
      return '';
    }
    if(e.kind!=='healer'||e.race!==1)return 'Нужен друид';
    const lockErr=this.skillLockError(e.team,'field',1);
    if(lockErr)return lockErr;
    if(e.radar)return 'Сначала выключите радар';
    const zeroCD=this.isCreative(e.team)&&this.abilityCD(e,20,20)<=.05;
    if(!zeroCD&&e.fieldUntil>this.s.time)return 'Поле уже активно';
    if(!zeroCD&&e.energy<60)return 'Для поля нужно 60 энергии';
    e.fieldUntil=this.s.time+12;
    if(!zeroCD)e.energy-=60;else e.energy=100;
    return '';
  }
  maintain(e,dt){
    const t=this.s.time;
    if(e.skillCD>0)e.skillCD=e.skillCD<=dt+1e-7?0:e.skillCD-dt;
    if(e.converting){
      const q=this.get(e.converting.id);
      if(!q||q.hp<=0||this.allied(q.team,e.team)||e.fearUntil>t||!this.canAim(e,q,'convert')||
         dist(e,q)>skills.convert.range+units[q.kind].r+52){
        delete e.converting;
        this.notify('Переделка не удалась','alarm',e.team);
      }else if(t+1e-7>=e.converting.at){
        delete e.converting;
        this.transfer(q,e.team);
        this.skillFx(e,q,'convert');
      }else{
        e.dir=heading(e,q);
        if(dist(e,q)>skills.convert.range+units[q.kind].r-6)this.walk(e,q,dt,skills.convert.range-12);
      }
    }
    if(e.dismantle){
      const q=this.get(e.dismantle.id);
      if(!q||q.hp<=0||this.allied(q.team,e.team)||!isBuilding(q)||e.fearUntil>t||
         dist(e,q)>DISMANTLE_RANGE+units[q.kind].r+28){
        delete e.dismantle;
      }else{
        e.dir=heading(e,q);
        e.dismantle.left-=dt;
        e.dismantle.tick=(e.dismantle.tick||0)+dt;
        if(e.dismantle.tick>=DISMANTLE_TICK-1e-7){
          e.dismantle.tick-=DISMANTLE_TICK;
          const dmg=DISMANTLE_DMG*this.reduction(q);
          this.hit(q,dmg);
          this.emit('spark',point(q.x,q.y-16),{heavy:true,seed:e.id},.28);
          this.skillFx(e,q,'dismantle');
          const cost=stats(q.kind,q.race).cost;
          const gc=Math.max(10,Math.round(cost[0]*.5/30));
          const ga=cost[1]>0?Math.max(3,Math.round(cost[1]*.5/30)):2;
          this.gain(e.team,0,gc);
          this.gain(e.team,1,ga);
          if(!e.team||this.s.players){
            this.emit('income',e,{team:e.team,res:0,amount:gc},.72);
            if(ga>0)this.emit('income',point(e.x+16,e.y-10),{team:e.team,res:1,amount:ga},.72);
          }
          if(q.hp<=0){this.destroy(e,q);delete e.dismantle;}
        }
        if(e.dismantle&&e.dismantle.left<=1e-7){
          delete e.dismantle;
          this.notify('Разборка завершена','ready',e.team);
        }
      }
    }
    if(e.infection&&e.infection.at<=t+1e-7){
      const team=e.infection.team;delete e.infection;
      if(!this.s.removed.includes(team)){this.transfer(e,team);this.skillFx(e,e,'infect');}
    }
    if(e.hypnosis&&e.hypnosis.at<=t+1e-7){
      const team=e.hypnosis.team;delete e.hypnosis;
      if(!this.s.removed.includes(team)){this.transfer(e,team);this.skillFx(e,e,'return');}
      else e.hp=0;
    }
    if(e.hp<=0)return;
    this.pickup(e);
    const max=this.maxHP(e);
    if(e.buff==='regen')e.hp=Math.min(max,e.hp+max*.16*dt);
    if(e.kind==='healer'&&e.race===2)e.hp=Math.min(max,e.hp+22*dt);
    if(e.kind==='healer'&&e.race===1){
      if(e.fieldUntil>t){
        for(const u of this.all){
          if(u.hp<=0||u.illusion||u.build||!this.allied(e.team,u.team)||dist(u,e)>FIELD_RADIUS)continue;
          u.hp=Math.min(this.maxHP(u),u.hp+14*dt);
          if(u!==e&&u.energy!==undefined)u.energy=Math.min(100,u.energy+5*dt);
        }
      }else if(!e.radar)e.energy=Math.min(100,e.energy+3*this.energyRateMult(e)*dt);
    }
  }
  repairOne(e,dt){
    const validExplicit=u=>u&&u!==e&&this.allied(u.team,e.team)&&u.hp>0&&!u.illusion&&!u.cloaked&&!u.buried&&!u.build&&u.hp<this.maxHP(u);
    const validAuto=u=>u&&u!==e&&u.team===e.team&&u.hp>0&&!u.illusion&&!u.cloaked&&!u.buried&&!u.build&&u.hp<this.maxHP(u);
    const singleTarget=e.kind==='drone'||Boolean(e.repairOnce);
    let u=this.get(e.patient);
    if(singleTarget){
      if(!validExplicit(u)){
        const done=u&&u.hp>=this.maxHP(u);
        e.repair=false;delete e.patient;delete e.repairOnce;
        this.set(e,'idle');
        if(done&&(!e.team||this.s.players))this.notify('Ремонт завершён · '+this.name(u.kind,u.team,u.race),'ready',e.team);
        return;
      }
    }else if(!validAuto(u)){
      u=null;let best=Infinity;
      for(const b of this.all)if(validAuto(b)){
        const d=dist(e,b);if(d<best){best=d;u=b;}
      }
      e.patient=u?.id;e.repath=0;e.trail=[];
    }
    if(!u)return;
    const reach=52+(isBuilding(u)?units[u.kind].r:0);
    if(dist(e,u)>reach){this.walk(e,u,dt,reach-7);return;}
    if(e.cooldown>0)return;
    const heavy=e.kind==='healer';
    if(!this.spend(e.team,[heavy?3:2,0])){
      e.repair=false;delete e.patient;delete e.repairOnce;
      this.notify('Ремонт остановлен · мало кристаллов','alarm',e.team);return;
    }
    u.hp=Math.min(this.maxHP(u),u.hp+(heavy?18:12));
    e.cooldown=.5;this.skillFx(e,u,'repair');
    if(singleTarget&&u.hp>=this.maxHP(u)){
      e.repair=false;delete e.patient;delete e.repairOnce;
      this.set(e,'idle');
      if(!e.team||this.s.players)this.notify('Ремонт завершён · '+this.name(u.kind,u.team,u.race),'ready',e.team);
    }
  }
  fleet(e){return this.all.filter(u=>u.parent===e.id&&u.hp>0);}
  hangar(e,dt){
    if(e.race===1){this.work(e,dt);return;}
    if(e.race!==2||this.fleet(e).length>=15)return;
    e.brood=(e.brood||0)+dt;
    if(e.brood+1e-7<stats('escort',2).time)return;
    e.brood=0;
    const bee=this.spawn('escort',e.team,e,e.dir,2);bee.parent=e.id;
  }
  escort(e,dt){
    const leader=this.get(e.parent);
    if(!leader||leader.hp<=0||leader.team!==e.team){e.hp=0;return;}
    const a=stats(e.kind,e.race);
    let enemy=this.get(leader.target);
    if(!enemy||this.allied(enemy.team,e.team)||enemy.hp<=0||this.hidden(enemy,e.team)||
       (enemy.infection&&this.allied(enemy.infection.team,e.team))||dist(enemy,leader)>260){
      enemy=null;
      const own=this.get(e.target),m=this.motion(e);
      if(own&&own.hp>0&&!this.allied(own.team,e.team)&&dist(leader,own)<190&&!this.hidden(own,e.team))enemy=own;
      else if(this.s.time>=m.scanAt){
        m.scanAt=this.s.time+.2;
        let best=190;
        for(const q of this.near(leader,190))if(!this.allied(q.team,e.team)&&!(q.infection&&this.allied(q.infection.team,e.team))){
          const d=dist(leader,q);if(d<best&&!this.hidden(q,e.team)){best=d;enemy=q;}
        }
      }
    }
    e.target=enemy?.id||0;
    if(enemy){
      if(dist(e,enemy)>a.range+units[enemy.kind].r)this.walk(e,enemy,dt,a.range);
      else if(e.cooldown<=0&&!(e.jammedUntil>this.s.time))this.shoot(e,enemy);
    }else{
      const angle=e.id*2.4+this.s.time*.84, r=43+e.id%4*9;
      const dest=point(clamp(leader.x+r*Math.cos(angle),20,W-20),clamp(leader.y+YS*r*Math.sin(angle),20,H-20));
      e.repath=0;this.walk(e,dest,dt,4);
    }
  }
  get all(){return this.s.bodies;}
  get(id){return this.byId.get(id);}
  side(team){return this.all.filter(e=>e.team===team);}
  race(team){return RACES[this.s.races[team]];}
  name(k,t=me,race=this.s.races[t]){return RACES[race].names[k]||units[k].name;}
  maxHP(e,base=stats(e.kind,e.race).hp){
    let b=base;
    if(e&&this.isCreative(e.team)){
      const c=this.s.creative,ov=c.units?.[e.kind];
      if(ov&&Number.isFinite(ov.hp))b=ov.hp;
      b*=clamp(Number(c.global?.hp??1),.05,500);
    }
    return Math.max(1,Math.ceil(b*(e.illusion?.32:e.buff==='health'?2:1)));
  }
  armor(b){return b.illusion?0:RACES[b.race].shields[b.kind]||0;}
  prepare(e){
    delete e.breached;
    if(!validRace(e.race))e.race=this.s.races[e.team];
    if(e.kind==='healer'&&e.race===1&&e.energy===undefined)e.energy=100;
    const shield=this.armor(e);
    if(shield&&e.shield===undefined)e.shield=shield;
    if(e.kind==='spy'&&e.energy===undefined){e.energy=100;e.cloaked=false;}
    if(e.kind==='spy'&&e.race===2){
      e.buried=!!e.buried;
      if(e.buried)e.cloaked=false;
    }
    if(isTitan(e)){
      e.energy=clamp(e.energy??100,0,100);
      e.radar=!!e.radar&&e.energy>0&&!e.charge;
    }
    if(!isBuilding(e)&&e.lastHit===undefined)e.lastHit=-10;
  }
  bases(t){
    return (this.buildings||this.all).filter(b=>b.kind==='hq'&&!b.illusion&&b.team===t&&!b.build&&b.hp>0);
  }
  hq(team=0,near){
    let best,d=Infinity;
    for(const b of this.buildings||this.all){
      if(b.kind!=='hq'||b.illusion||b.team!==team||b.build||b.hp<=0)continue;
      if(!near)return b;
      const gap=dist(near,b);
      if(gap<d){best=b;d=gap;}
    }
    return best;
  }
  // Соседей ищем в сетке, а не перебором всей карты.
  buildGrid(){
    const cells=this.cells=new Map();
    for(const e of this.all){
      if(e.hp<=0)continue;
      const key=Math.floor(e.x/GRID)*1024+Math.floor(e.y/GRID),list=cells.get(key);
      if(list)list.push(e);else cells.set(key,[e]);
    }
  }
  near(p,r){
    if(!this.cells)this.buildGrid();
    const out=[],x1=Math.floor((p.x+r)/GRID),y0=Math.max(0,Math.floor((p.y-r*YS)/GRID)),y1=Math.floor((p.y+r*YS)/GRID);
    for(let x=Math.max(0,Math.floor((p.x-r)/GRID));x<=x1;x++)for(let y=y0;y<=y1;y++){
      const list=this.cells.get(x*1024+y);
      if(list)for(const e of list)if(e.hp>0)out.push(e);
    }
    return out;
  }
  motion(e){
    let m=this.memory.get(e.id);
    if(!m)this.memory.set(e.id,m={vx:0,vy:0,moved:-1,gx:NaN,gy:NaN,best:Infinity,rest:0,at:0,restUntil:0,detourUntil:0,turn:e.id&1?1:-1,fails:0,
      side:0,sideOf:0,sideUntil:0,dir:-1,dirSince:0,scanAt:0,waitUntil:0,awayUntil:0,ax:0,ay:0});
    return m;
  }
  spawn(kind,team,p,dir=0,race=this.s.races[team]){
    const e={kind,team,race,x:p.x,y:p.y,dir,id:++this.s.id,hp:stats(kind,race).hp, build:0, queue:[], prod:0,
      cooldown:0,order:'idle',target:0,goal:null,trail:[],repath:0, cargo:0, mine:-1, mining:0};
    this.prepare(e);e.hp=this.maxHP(e);this.all.push(e);this.cells=null;
    if(this.byId)this.byId.set(e.id,e);
    return e;
  }
  refresh(){
    this.byId=new Map(this.all.map(e=>[e.id,e]));
    this.cells=null;
    this.buildings=this.all.filter(isBuilding);
    this.nav=new Navigation(this.buildings);
    for(const e of this.all){
      e.repath=0;
      if(!isBuilding(e)&&!e.buried&&!e.inside&&!units[e.kind].air&&this.nav.mask[gridIndex(e)]){
        Object.assign(e,this.nav.free(e));
      }
    }
  }
  supply(t){
    let used=0, cap=0;
    for(const e of this.all)if(e.team===t&&!e.illusion&&e.hp>0){
      if(!e.build)cap+=units[e.kind].cap||0;
      used+=stats(e.kind,e.race).supply||0;
      for(const k of e.queue)used+=stats(k,e.race).supply||0;
    }
    return {used,cap:Math.min(cap,64)};
  }
  check(t,kind,race=this.s.races[t]){
    if(this.isCreativeOwner(t)&&this.s.creative.freeBuild)return '';
    if(kind==='nova'){const lock=this.novaLock(t);if(lock)return lock;}
    const a=stats(kind,race), res=this.s.stock[t];
    if(res[0]<a.cost[0])return 'Не хватает кристаллов';
    if(res[1]<a.cost[1])return 'Не хватает газа';
    if(a.supply){
      const {used,cap}=this.supply(t);
      if(used+a.supply>cap)return cap>=64?'Достигнут лимит армии':'Постройте реактор для увеличения лимита';
    }
    return '';
  }
  pay(t,k,mult=1,race=this.s.races[t]){stats(k,race).cost.forEach((c,i)=>this.s.stock[t][i]-=c*mult);}
  produce(e,k){
    if(!e||e.illusion||!catalog(e.kind,e.race).includes(k)||e.build)return 'Выберите готовое здание';
    if(k==='escort'&&this.fleet(e).length+e.queue.length>=10)return 'Ангар заполнен';
    const err=this.check(e.team,k,e.race);
    if(err)return err;
    if(e.queue.length>=(k==='escort'?10:5))return 'Очередь заполнена';
    const free=this.isCreativeOwner(e.team)&&this.s.creative.freeBuild;
    if(!free)this.pay(e.team,k,1,e.race);
    e.queue.push(k);
    (e.freeQ=e.freeQ||[]).push(free);
    return '';
  }
  cancel(e){
    if(!e.queue.length)return;
    const k=e.queue.pop(),free=e.freeQ?.pop();
    if(!free)this.pay(e.team,k,-1,e.race);
    if(!e.queue.length)e.prod=0;
  }
  siteError(t,k,p,ignoreId=0){
    if(k==='gas'){
      const g=this.gasNodeAt(p,48);
      if(!g)return 'Строится только на газовом гейзере';
      if(this.oreRemaining(g.i)<=0)return 'Газ в гейзере исчерпан';
      if(this.gasStationOn(g.i))return 'На этом гейзере уже есть станция';
      return '';
    }
    const r=units[k].r;
    if(blocked(p.x,p.y,r+8)||ore.some(m=>dist(m,p)<r+26))return 'Место занято';
    for(const b of this.buildings){
      if(dist(b,p)<units[b.kind].r+r+33)return 'Слишком близко к зданию';
    }
    // Do not reveal a hidden enemy by rejecting placement. refresh() moves
    // ground units out of the new footprint on the authoritative simulation.
    // Своя и союзная техника сама отъезжает с площадки.
    if(this.all.some(b=>b.id!==ignoreId&&!isBuilding(b)&&!units[b.kind].air&&!this.allied(b.team,t)&&dist(b,p)<r+units[b.kind].r+3&&
        !this.hidden(b,t)))return 'Место занято техникой';
    if(k==='relay'&&this.supply(t).cap>=64)return 'Максимум снабжения';
    return '';
  }
  location(t,k,p){
    if(k==='gas')return this.siteError(t,'gas',p);
    if(this.isCreativeOwner(t)&&this.s.creative.freeBuild){
      const r=units[k].r;
      if(blocked(p.x,p.y,r+8)||ore.some(m=>dist(m,p)<r+26))return 'Место занято';
      for(const b of this.buildings)if(dist(b,p)<units[b.kind].r+r+33)return 'Слишком близко к зданию';
      return '';
    }
    let close=false;
    for(const b of this.buildings){
      if(b.team===t&&!b.build&&!b.illusion&&dist(b,p)<232){close=true;break;}
    }
    if(!close&&k==='hq')close=this.all.some(b=>b.team===t&&!b.illusion&&b.kind==='drone'&&dist(b,p)<=150);
    const err=this.siteError(t,k,p);
    if(err&&err!=='Место занято техникой')return err;
    if(!close)return k==='hq'?'Подведите дрона или выберите место у базы':'Выберите место ближе к своей базе';
    return err;
  }
  previewPlace(t,k,p){
    if(k==='gas')return this.siteError(t,'gas',p);
    if(this.isCreativeOwner(t)&&this.s.creative.freeBuild)return this.location(t,k,p);
    if(k!=='hq')return this.location(t,k,p);
    const drone=this.all.find(b=>b.team===t&&!b.illusion&&b.hp>0&&b.kind==='drone');
    if(!drone)return this.location(t,k,p);
    const r=units.hq.r;
    if(blocked(p.x,p.y,r+8)||ore.some(m=>dist(m,p)<r+26))return 'Место занято';
    for(const b of this.buildings)if(dist(b,p)<units[b.kind].r+r+33)return 'Слишком близко к зданию';
    return '';
  }
  build(t,k,p,race=this.s.races[t]){
    const err=this.check(t,k,race)||this.location(t,k,p);
    if(err)return err;
    let pos=p, geyser=null;
    if(k==='gas'){geyser=this.gasNodeAt(p,48);if(geyser)pos=point(geyser.x,geyser.y);}
    const instant=this.isCreativeOwner(t)&&this.s.creative.instantBuild;
    const free=this.isCreativeOwner(t)&&this.s.creative.freeBuild;
    const b=this.spawn(k,t,pos,0,race);
    if(geyser)b.gasNode=geyser.i;
    if(instant){
      b.build=0;b.hp=this.maxHP(b);
    }else{
      b.build=units[k].time;b.hp=Math.ceil(this.maxHP(b)*.25);
    }
    if(!free)this.pay(t,k,1,race);
    this.refresh();
    return '';
  }
  startConstruction(drone,k,p,race=drone.race){
    const t=drone.team;
    const err=this.check(t,k,race)||this.siteError(t,k,p,drone.id);
    if(err)return err;
    let pos=p, geyser=null;
    if(k==='gas'){geyser=this.gasNodeAt(p,48);if(geyser)pos=point(geyser.x,geyser.y);}
    if(k!=='hq'&&k!=='gas'&&!(this.isCreativeOwner(t)&&this.s.creative.freeBuild)){
      const nearBase=this.buildings.some(b=>b.team===t&&!b.build&&!b.illusion&&dist(b,pos)<232);
      if(!nearBase)return 'Выберите место ближе к своей базе';
    }
    const instant=this.isCreativeOwner(t)&&this.s.creative.instantBuild;
    const free=this.isCreativeOwner(t)&&this.s.creative.freeBuild;
    const b=this.spawn(k,t,pos,0,race);
    if(geyser)b.gasNode=geyser.i;
    if(instant){
      b.build=0;b.hp=this.maxHP(b);
    }else{
      b.build=units[k].time;b.hp=Math.ceil(this.maxHP(b)*.25);
    }
    if(!free)this.pay(t,k,1,race);
    if(race===0&&b.build>0){
      // Союз: дрон остаётся на стройплощадке и строит здание, затем освобождается.
      b.unionBuild=true;b.builder=drone.id;
      drone.constructing=b.id;
    }else if(race===2){
      // Хитары: дрон превращается в здание, и оно растёт само.
      drone.hp=0;
      this.emit('skill',b,{team:t,skill:'infect',sx:drone.x,sy:drone.y},.65);
    }else if(race===1){
      // Люмены: дрон запускает телепортацию здания и сразу освобождается.
      this.emit('pulse',b,{team:t},.85);
    }
    this.refresh();
    return '';
  }
  orderBuild(t,actor,k,p){
    const race=actor?actor.race:this.s.races[t];
    if(this.isCreativeOwner(t)&&this.s.creative.instantBuild&&this.s.creative.freeBuild){
      return this.build(t,k,p,race);
    }
    if(!actor||actor.kind!=='drone'||actor.team!==t||actor.illusion||actor.hp<=0||actor.fearUntil>this.s.time){
      return 'Выберите дрона для строительства';
    }
    const resErr=this.check(t,k,race);
    if(resErr)return resErr;
    const sErr=this.siteError(t,k,p,actor.id);
    if(sErr&&sErr!=='Место занято техникой')return sErr;
    let pos=p;
    if(k==='gas'){
      const g=this.gasNodeAt(p,48);
      if(g)pos=point(g.x,g.y);
    }else if(k!=='hq'&&!(this.isCreativeOwner(t)&&this.s.creative.freeBuild)){
      const nearBase=this.buildings.some(b=>b.team===t&&!b.build&&!b.illusion&&dist(b,p)<232);
      if(!nearBase)return 'Выберите место ближе к своей базе';
    }
    this.set(actor,'idle');
    actor.cast={type:'buildSite',kind:k,x:pos.x,y:pos.y,race};
    return '';
  }
  orderDismantle(e,q,p){
    if(!e||e.kind!=='healer'||e.race!==0||e.illusion||e.build||e.hp<=0||e.fearUntil>this.s.time)return 'Нужна Робозилла';
    const lockErr=this.skillLockError(e.team,'dismantle',0);
    if(lockErr)return lockErr;
    if(q){
      if(!isBuilding(q)||this.allied(q.team,e.team)||q.hp<=0||!this.visible(q,e.team))return 'Выберите вражеское здание';
      const reach=DISMANTLE_RANGE+units[q.kind].r;
      if(dist(e,q)<=reach){
        this.set(e,'hold');
        e.dismantle={id:q.id,left:DISMANTLE_TIME,tick:0};
        this.notify('Разборка здания · 15 с','ready',e.team);
        return '';
      }
      this.set(e,'idle');
      e.cast={type:'dismantle',id:q.id,x:q.x,y:q.y};
      return '';
    }
    if(p){
      const near=this.findCastTarget(e,p,u=>isBuilding(u)&&!this.allied(u.team,e.team)&&this.visible(u,e.team),95);
      if(near)return this.orderDismantle(e,near,null);
      this.set(e,'idle');
      e.cast={type:'dismantle',id:0,x:p.x,y:p.y};
      return '';
    }
    return 'Выберите вражеское здание для разборки';
  }
  orderSkill(e,key,q,p){
    if(!Object.prototype.hasOwnProperty.call(skills,key))return 'Нет такого умения';
    const s=skills[key];
    if(!e||e.kind!==s.kind||e.race!==s.race||e.illusion||e.build||e.hp<=0||e.fearUntil>this.s.time)return 'Умение недоступно';
    const lockErr=this.skillLockError(e.team,key,e.race);
    if(lockErr)return lockErr;
    if(e.buried)this.surface(e);
    if(e.skillCD>0)return 'Перезарядка · '+Math.ceil(e.skillCD)+' с';
    if(s.energy&&e.energy<s.energy)return 'Нужно энергии · '+s.energy;
    if(s.cost&&!(this.isCreativeOwner(e.team)&&this.s.creative.freeBuild)&&s.cost.some((v,i)=>this.s.stock[e.team][i]<v))return 'Нужно 75 кристаллов и 20 газа';
    if(key==='blood'&&e.hp<=1)return 'Недостаточно здоровья у донора';
    if(q){
      if(!this.canAim(e,q,key))return s.desc;
      if(dist(e,q)<=s.range+units[q.kind].r)return this.useSkill(e,key,q);
      this.set(e,'idle');
      e.cast={type:'skill',key,id:q.id,x:q.x,y:q.y};
      return '';
    }
    if(p){
      const near=this.findCastTarget(e,p,u=>this.canAim(e,u,key),78);
      if(near){
        if(dist(e,near)<=s.range+units[near.kind].r)return this.useSkill(e,key,near);
        this.set(e,'idle');
        e.cast={type:'skill',key,id:near.id,x:near.x,y:near.y};
        return '';
      }
      this.set(e,'idle');
      e.cast={type:'skill',key,id:0,x:p.x,y:p.y};
      return '';
    }
    return s.desc;
  }
  orderCannon(e,q,p){
    if(!isTitan(e)||e.hp<=0||e.fearUntil>this.s.time)return 'Нужен «Титан»';
    const lockErr=this.skillLockError(e.team,'cannon',0);
    if(lockErr)return lockErr;
    if(e.charge||e.jammedUntil>this.s.time)return 'Орудие занято или заглушено';
    const zeroCD=this.isCreative(e.team)&&this.abilityCD(e,25,25)<=.05;
    if(!zeroCD&&e.energy<100)return 'Для выстрела нужно 100 энергии';
    if(e.radar)e.radar=false;
    if(q){
      if(this.allied(q.team,e.team)||q.hp<=0||!this.visible(q,e.team))return 'Выберите видимую цель врага';
      if(dist(e,q)<=CANNON_RANGE)return this.cannon(e,q);
      this.set(e,'idle');
      e.cast={type:'cannon',id:q.id,x:q.x,y:q.y};
      return '';
    }
    if(p){
      const near=this.findCastTarget(e,p,u=>!this.allied(u.team,e.team)&&this.visible(u,e.team),84);
      if(near){
        if(dist(e,near)<=CANNON_RANGE)return this.cannon(e,near);
        this.set(e,'idle');
        e.cast={type:'cannon',id:near.id,x:near.x,y:near.y};
        return '';
      }
      this.set(e,'idle');
      e.cast={type:'cannon',id:0,x:p.x,y:p.y};
      return '';
    }
    return 'Выберите видимую цель врага';
  }
  orderSupport(e,q,p){
    if(!e||e.illusion||e.build||e.hp<=0||e.fearUntil>this.s.time)return 'Умение недоступно';
    if(['drone','healer'].includes(e.kind)&&e.race===0){
      if(q||p)return this.orderRepair(e,q,p);
      return this.support(e);
    }
    if(e.kind!=='healer'||e.race!==1)return 'Нужен друид';
    const lockErr=this.skillLockError(e.team,'field',1);
    if(lockErr)return lockErr;
    const zeroCD=this.isCreative(e.team)&&this.abilityCD(e,20,20)<=.05;
    if(!zeroCD&&e.fieldUntil>this.s.time)return 'Поле уже активно';
    if(!zeroCD&&e.energy<60)return 'Для поля нужно 60 энергии';
    if(e.radar)e.radar=false;
    if(!q&&!p)return this.support(e);
    if(q&&this.allied(q.team,e.team)&&q.hp>0&&!q.illusion){
      if(dist(e,q)<=FIELD_RADIUS-14)return this.support(e);
      this.set(e,'idle');
      e.cast={type:'field',id:q.id,x:q.x,y:q.y};
      return '';
    }
    if(p){
      if(dist(e,p)<=FIELD_RADIUS-14)return this.support(e);
      this.set(e,'idle');
      e.cast={type:'field',id:0,x:p.x,y:p.y};
      return '';
    }
    return this.support(e);
  }
  orderRepair(e,q,p){
    if(!e||!['drone','healer'].includes(e.kind)||e.race!==0||e.illusion||e.build||e.hp<=0||e.fearUntil>this.s.time)return 'Умение недоступно';
    if(q&&e.kind==='drone'&&q.team===e.team&&q.unionBuild&&q.build>0&&q.hp>0){
      this.set(e,'idle');e.constructing=q.id;q.builder=e.id;return '';
    }
    if(this.s.stock[e.team][0]<(e.kind==='healer'?3:2))return 'Мало кристаллов для ремонта';
    if(q){
      if(q===e||!this.allied(q.team,e.team)||q.hp<=0||q.build||q.illusion||q.cloaked||q.buried)return 'Выберите своего или союзного бойца либо здание';
      if(q.hp>=this.maxHP(q))return 'Объект не повреждён';
      this.set(e,'idle');
      e.repair=true;e.patient=q.id;e.repairOnce=true;
      return '';
    }
    if(p&&e.kind==='healer'){
      const reach=52;
      if(dist(e,p)<=reach){this.set(e,'idle');e.repair=true;return '';}
      this.set(e,'idle');
      e.cast={type:'repairSpot',x:p.x,y:p.y};
      return '';
    }
    return 'Выберите повреждённый объект для ремонта';
  }
  findCastTarget(e,p,ok,radius=92){
    let best=null,bestD=radius;
    for(const u of this.all){
      if(!u||u.hp<=0||u===e||!ok(u))continue;
      const d=dist(u,p)-units[u.kind].r*.5;
      if(d<=bestD){bestD=d;best=u;}
    }
    return best;
  }
  stepCast(e,dt){
    const c=e.cast;
    if(!c)return;
    if(c.type==='buildSite'){
      const p=point(c.x,c.y),reach=units[c.kind].r+24;
      if(dist(e,p)<=reach){
        delete e.cast;this.set(e,'idle');
        const err=this.startConstruction(e,c.kind,p,c.race??e.race);
        if(err)this.notify(err,'error',e.team);
        else this.notify(this.name(c.kind,e.team,c.race??e.race)+' строится','ready',e.team);
        return;
      }
      if(this.walk(e,p,dt,Math.max(18,reach-6))&&dist(e,p)>reach+14){
        delete e.cast;this.set(e,'idle');
        this.notify('Не удалось подойти к месту постройки','error',e.team);
      }
      return;
    }
    if(c.type==='dismantle'){
      let q=c.id?this.get(c.id):null;
      if(q&&(q.hp<=0||this.allied(q.team,e.team)||!isBuilding(q))){delete e.cast;this.set(e,'idle');return;}
      if(q&&!this.visible(q,e.team)){c.id=0;q=null;}
      if(!q){
        const p=point(c.x,c.y);
        q=this.findCastTarget(e,p,u=>isBuilding(u)&&!this.allied(u.team,e.team)&&this.visible(u,e.team),110);
        if(q)c.id=q.id;
        else{
          if(dist(e,p)<=DISMANTLE_RANGE||this.walk(e,p,dt,DISMANTLE_RANGE-8)){
            delete e.cast;this.set(e,'idle');
            this.notify('В указанной точке нет вражеского здания','error',e.team);
          }
          return;
        }
      }
      c.x=q.x;c.y=q.y;
      const reach=DISMANTLE_RANGE+units[q.kind].r;
      if(dist(e,q)<=reach){
        delete e.cast;this.set(e,'hold');
        e.dismantle={id:q.id,left:DISMANTLE_TIME,tick:0};
        this.notify('Разборка здания · 15 с','ready',e.team);
      }else this.walk(e,q,dt,Math.max(16,reach-8));
      return;
    }
    if(c.type==='hq'){
      const p=point(c.x,c.y);
      if(dist(e,p)<=138){
        delete e.cast;this.set(e,'idle');
        const err=this.build(e.team,'hq',p,c.race??e.race);
        if(err)this.notify(err,'error',e.team);
        else this.notify('Штаб строится','ready',e.team);
        return;
      }
      if(this.walk(e,p,dt,130)&&dist(e,p)>148){
        delete e.cast;this.set(e,'idle');
        this.notify('Не удалось подойти к месту постройки','error',e.team);
      }
      return;
    }
    if(c.type==='repairSpot'){
      const p=point(c.x,c.y);
      if(dist(e,p)<=48||this.walk(e,p,dt,44)){
        delete e.cast;this.set(e,'idle');e.repair=true;
      }
      return;
    }
    if(c.type==='field'){
      if(e.radar)e.radar=false;
      const q=c.id?this.get(c.id):null;
      const dest=q&&q.hp>0&&this.allied(q.team,e.team)?q:point(c.x,c.y);
      c.x=dest.x;c.y=dest.y;
      if(dist(e,dest)<=FIELD_RADIUS-16||this.walk(e,dest,dt,FIELD_RADIUS-20)){
        delete e.cast;this.set(e,'idle');
        const err=this.support(e);
        if(err)this.notify(err,'error',e.team);
      }
      return;
    }
    if(c.type==='cannon'){
      if(!isTitan(e)||e.jammedUntil>this.s.time){delete e.cast;this.set(e,'idle');return;}
      if(e.radar)e.radar=false;
      let q=c.id?this.get(c.id):null;
      if(q&&(q.hp<=0||this.allied(q.team,e.team))){
        delete e.cast;this.set(e,'idle');return;
      }
      if(q&&!this.visible(q,e.team)){c.id=0;q=null;}
      if(!q){
        const p=point(c.x,c.y);
        q=this.findCastTarget(e,p,u=>!this.allied(u.team,e.team)&&this.visible(u,e.team),110);
        if(q)c.id=q.id;
        else{
          if(dist(e,p)<=CANNON_RANGE-12||this.walk(e,p,dt,CANNON_RANGE-18)){
            const found=this.findCastTarget(e,p,u=>!this.allied(u.team,e.team)&&this.visible(u,e.team),125);
            delete e.cast;this.set(e,'idle');
            if(found){const err=this.cannon(e,found);if(err)this.notify(err,'error',e.team);}
            else this.notify('В указанной точке нет врагов','error',e.team);
          }
          return;
        }
      }
      c.x=q.x;c.y=q.y;
      if(dist(e,q)<=CANNON_RANGE-6){
        if(e.energy<100){e.dir=heading(e,q);return;}
        delete e.cast;
        const err=this.cannon(e,q);
        if(err)this.notify(err,'error',e.team);
      }else this.walk(e,q,dt,CANNON_RANGE-12);
      return;
    }
    if(c.type==='skill'){
      const s=skills[c.key];
      if(!s){delete e.cast;return;}
      let q=c.id?this.get(c.id):null;
      if(q&&q.hp>0&&!this.visible(q,e.team)){c.id=0;q=null;}
      if(q&&(q.hp<=0||!this.canAim(e,q,c.key))){
        delete e.cast;this.set(e,'idle');return;
      }
      if(!q){
        const p=point(c.x,c.y);
        q=this.findCastTarget(e,p,u=>this.canAim(e,u,c.key),105);
        if(q)c.id=q.id;
        else{
          if(dist(e,p)<=s.range-10||this.walk(e,p,dt,Math.max(18,s.range-16))){
            const found=this.findCastTarget(e,p,u=>this.canAim(e,u,c.key),115);
            delete e.cast;this.set(e,'idle');
            if(found){const err=this.useSkill(e,c.key,found);if(err)this.notify(err,'error',e.team);}
            else this.notify('В указанной точке нет подходящей цели','error',e.team);
          }
          return;
        }
      }
      c.x=q.x;c.y=q.y;
      const reach=s.range+units[q.kind].r;
      if(dist(e,q)<=reach){
        if(e.skillCD>0)return;
        delete e.cast;this.set(e,'idle');
        const err=this.useSkill(e,c.key,q);
        if(err)this.notify(err,'error',e.team);
      }else this.walk(e,q,dt,Math.max(14,reach-8));
    }
  }
  swarmRadius(e){return 30+16*Math.min(15,this.fleet(e).length);}
  detection(e){
    if(e.illusion||e.build||e.hp<=0)return 0;
    if(e.kind==='cruiser'&&e.race===2)return e.senseUntil>this.s.time+1e-7?this.swarmRadius(e):0;
    if(!e.radar)return 0;
    return isTitan(e)?RADAR_RADIUS:e.kind==='healer'&&e.race===1?260:0;
  }
  visible(e,t=me){
    if((e.team!==undefined&&this.allied(e.team,t))||this.s.players&&this.s.removed.includes(t))return true;
    if(e.inside)return false;   // Дрон внутри станции укрыт её корпусом.
    if(t===0&&this.isCreativeOwner(0)&&this.s.creative?.noFog)return true;
    const stealth=e.cloaked||e.buried;
    return this.near(e,320).some(b=>{
      if(!this.allied(b.team,t))return false;
      const sensor=b.radar||b.senseUntil>this.s.time;
      if((stealth&&!sensor)||Math.abs(b.x-e.x)>320||Math.abs(b.y-e.y)>320*YS)return false;
      const d=dist(b,e);
      if(!stealth&&d<(b.build?68:stats(b.kind,b.race).vision)+(units[e.kind]?.r||0))return true;
      if(!sensor||d>RADAR_RADIUS)return false;
      const range=this.detection(b);
      return range>0&&d<=range;
    });
  }
  hidden(e,t=me){
    return !!(e.cloaked||e.buried||e.inside)&&!this.visible(e,t);
  }
  set(e,order,dest=null,target=0){
    if(e.buried)return;
    if(e.charge){
      if(order==='move'||order==='hold')this.cancelCharge(e);
      else return;
    }
    if(e.inside)this.leaveStation(e);
    delete e.cast;delete e.patrol;delete e.converting;delete e.dismantle;delete e.constructing;
    delete e.guardId;delete e.guardPos;delete e.returnPos;delete e.repairOnce;
    if(e.repair){e.repair=false;delete e.patient;}
    if(order==='focus'&&e.cloaked)e.cloaked=false;
    if(order==='move')e.holdAssistUntil=this.s.time+3.5;
    e.goal=dest?point(dest.x,dest.y):null;
    e.order=order; e.target=target; e.trail=[]; e.repath=0;
    e.mine=-1; e.mining=0; e.pace=0; e.stuck=0;
  }
  orderGuard(group,vip,pos=null){
    const guards=group.filter(u=>u&&(!vip||u.id!==vip.id)&&!isBuilding(u)&&!u.build&&!u.parent&&!u.buried);
    if(!guards.length)return 'Выберите юнитов для охраны';
    if(vip&&vip.hp>0&&!vip.illusion&&this.allied(guards[0].team,vip.team)){
      // Разрываем циклическую охрану, если сам VIP охранял кого-то из этой группы.
      if(vip.guardId&&guards.some(u=>u.id===vip.guardId)){
        delete vip.guardId;
        if(vip.order==='guard')this.set(vip,'idle');
      }
      for(const u of guards){
        this.set(u,'guard');
        u.guardId=vip.id;
      }
      return '';
    }
    if(pos){
      const n=guards.length,cols=Math.ceil(Math.sqrt(n));
      for(let i=0;i<n;i++){
        const u=guards[i];
        const ox=n>1?(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*32:0;
        const oy=n>1?(Math.floor(i/cols)-(Math.ceil(n/cols)-1)/2)*24:0;
        const raw=point(clamp(pos.x+ox,52,W-52),clamp(pos.y+oy,52,H-52));
        const pt=units[u.kind].air?raw:(this.nav.free(raw,pos)||raw);
        this.set(u,'guard');
        u.guardPos=pt;
      }
      return '';
    }
    return 'Выберите союзника, здание или точку для охраны';
  }
  clearGuard(group){
    for(const u of group){
      if(!u)continue;
      if(u.guardId||u.guardPos||u.order==='guard'){
        delete u.guardId;delete u.guardPos;
        if(u.order==='guard')this.set(u,'idle');
      }
    }
    return '';
  }
  stepGuard(e,dt){
    const a=stats(e.kind,e.race);
    if(e.guardPos){
      const post=e.guardPos;
      const aggro=Math.max(a.range+75,a.vision*.9);
      const leash=Math.max(a.range+95,195);
      let target=null;
      if(a.damage&&!e.cloaked&&!(e.jammedUntil>this.s.time)&&!e.illusion){
        const cur=this.get(e.target);
        if(cur&&cur.hp>0&&!this.allied(cur.team,e.team)&&!this.hidden(cur,e.team)&&
           dist(cur,post)<=leash&&dist(e,post)<=leash+25){
          target=cur;
        }else{
          let best=Infinity;
          for(const other of this.all){
            if(this.allied(other.team,e.team)||other.hp<=0||(other.infection&&this.allied(other.infection.team,e.team)))continue;
            if(this.hidden(other,e.team))continue;
            const dp=dist(other,post), de=dist(e,other)-units[other.kind].r;
            if(dp>aggro&&de>a.range)continue;
            const score=dp+(units[other.kind].damage?0:24);
            if(score<best){best=score;target=other;}
          }
          e.target=target?target.id:0;
        }
      }else e.target=0;
      if(target){
        if(dist(e,target)<=a.range+units[target.kind].r){
          if(e.cooldown<=0)this.shoot(e,target);
        }else if(dist(e,post)<=leash){
          this.walk(e,target,dt,Math.max(12,a.range+units[target.kind].r-4));
        }else{
          e.target=0;
          this.walk(e,post,dt,10);
        }
        return;
      }
      if(dist(e,post)>12)this.walk(e,post,dt,10);
      return;
    }
    const vip=this.get(e.guardId);
    if(!vip||vip.hp<=0||!this.allied(vip.team,e.team)){
      delete e.guardId;this.set(e,'idle');return;
    }
    const leash=isBuilding(vip)?Math.max(210,units[vip.kind].r+170):200;
    let target=null;
    if(a.damage&&!e.cloaked&&!(e.jammedUntil>this.s.time)&&!e.illusion){
      const cur=this.get(e.target);
      if(cur&&cur.hp>0&&!this.allied(cur.team,e.team)&&!this.hidden(cur,e.team)&&
         dist(cur,vip)<=leash+65&&dist(e,vip)<=leash+85){
        target=cur;
      }else{
        let best=Infinity;
        for(const other of this.all){
          if(this.allied(other.team,e.team)||other.hp<=0||(other.infection&&this.allied(other.infection.team,e.team)))continue;
          if(this.hidden(other,e.team))continue;
          const dv=dist(other,vip), de=dist(e,other)-units[other.kind].r;
          if(dv>leash&&de>a.range)continue;
          let score=dv+(other.target===vip.id?-130:0)+(units[other.kind].damage?0:24);
          if(score<best){best=score;target=other;}
        }
        e.target=target?target.id:0;
      }
    }else{
      e.target=0;
    }
    if(target){
      if(dist(e,target)<=a.range+units[target.kind].r){
        if(e.cooldown<=0)this.shoot(e,target);
      }else if(dist(e,vip)<=leash+65){
        this.walk(e,target,dt,Math.max(12,a.range+units[target.kind].r-4));
      }
      return;
    }
    const ang=(e.id*2.39996)%TAU;
    const rad=(e.kind==='healer'?units[vip.kind].r+24:(isBuilding(vip)?units[vip.kind].r+38:units[vip.kind].r+32)+(e.id%3)*14);
    const rawSlot=point(clamp(vip.x+Math.cos(ang)*rad,40,W-40),clamp(vip.y+Math.sin(ang)*rad*YS,40,H-40));
    const slot=a.air?rawSlot:(this.nav.free(rawSlot,vip)||rawSlot);
    if(dist(e,slot)>24||(vip.moving&&dist(e,slot)>16)){
      this.walk(e,slot,dt,16);
    }
  }
  gather(e,index){
    const o=ore[index];
    if(!o)return 'Месторождение не найдено';
    if(o.type===1&&!this.canHarvestGas(e.team,index)){
      const st=this.gasStationOn(index);
      if(st&&st.team===e.team&&st.build)return 'Дождитесь завершения постройки газовой станции';
      if(st&&st.team!==e.team)return 'Этот гейзер занят чужой станцией';
      return 'Для добычи газа постройте газовую станцию на гейзере';
    }
    this.set(e,'gather'); e.mine=index;
    return '';
  }
  command(group,order,dest,target){
    group=group.filter(e=>!e.buried&&(!e.charge||order==='move'||order==='hold'));
    const n=group.length;
    if(!n)return;
    const hasUnengaged=group.some(e=>isArmy(e)&&!this.isEngaged(e));
    const targetObj=target?this.get(target):null;
    const armyList=group.filter(u=>units[u.kind].damage&&!isBuilding(u));
    const pace=armyList.length?Math.min(...armyList.map(e=>stats(e.kind,e.race).speed)):0;
    // Отбираем тех, кто действительно получит новый приказ (не срываем уже стреляющих при частичном бое).
    const active=[];
    for(const e of group){
      const unitOrder=!isArmy(e)&&(order==='advance'||order==='focus'||order==='patrol')?'move':order;
      if(n>1&&hasUnengaged&&(unitOrder==='advance'||unitOrder==='focus')&&this.isEngaged(e)){
        if(unitOrder==='focus'&&targetObj&&units[e.kind].damage&&
           dist(e,targetObj)<=stats(e.kind,e.race).range+units[targetObj.kind].r+6){
          e.target=target;
        }
        continue;
      }
      active.push(e);
    }
    const m=active.length;
    if(!m)return;
    // Бесконфликтное распределение слотов формации по осям движения:
    // передние юниты идут в передние слоты, левые — в левые, пути не перекрещиваются!
    let slots=null;
    if(dest&&m>1&&(!target||active.some(e=>!units[e.kind].damage))){
      let cx=0,cy=0;
      for(const e of active){cx+=e.x;cy+=e.y;}
      cx/=m;cy/=m;
      let fx=dest.x-cx,fy=(dest.y-cy)/YS;
      const fl=Math.hypot(fx,fy);
      if(fl>1){fx/=fl;fy/=fl;}else{fx=1;fy=0;}
      const px=-fy,py=fx;
      const cols=Math.ceil(Math.sqrt(m)),rows=Math.ceil(m/cols);
      const rawSlots=[];
      for(let r=0;r<rows;r++){
        const inRow=Math.min(cols,m-r*cols);
        for(let c=0;c<inRow;c++){
          const lat=(c-(inRow-1)/2)*34;
          const fwd=((rows-1)/2-r)*30;
          const sx=clamp(dest.x+px*lat+fx*fwd,52,W-52);
          const sy=clamp(dest.y+(py*lat+fy*fwd)*YS,52,H-52);
          const pt=point(sx,sy);
          const freePt=this.nav.free(pt,dest)||pt;
          rawSlots.push({pt:freePt,f:fwd,l:lat});
        }
      }
      // Сортируем юнитов по рядам (спереди назад) и внутри ряда слева направо — 1-в-1 со слотами.
      const proj=active.map(e=>({e,f:(e.x-cx)*fx+((e.y-cy)/YS)*fy,l:(e.x-cx)*px+((e.y-cy)/YS)*py}));
      proj.sort((a,b)=>b.f-a.f);
      const ordered=[];
      for(let r=0,idx=0;r<rows;r++){
        const inRow=Math.min(cols,m-idx);
        const slice=proj.slice(idx,idx+inRow).sort((a,b)=>a.l-b.l);
        for(const item of slice)ordered.push(item.e);
        idx+=inRow;
      }
      active.length=0;
      for(const e of ordered)active.push(e);
      slots=rawSlots.map(s=>s.pt);
    }
    for(let i=0;i<m;i++){
      const e=active[i];
      const unitOrder=!isArmy(e)&&(order==='advance'||order==='focus'||order==='patrol')?'move':order;
      const spot=dest&&(!target||!units[e.kind].damage)?(slots?slots[i]:dest):dest;
      const unitTarget=units[e.kind].damage?target:0;
      const unitFinalOrder=!units[e.kind].damage&&unitOrder==='focus'?'move':unitOrder;
      this.set(e,unitFinalOrder,spot,unitTarget);
      if(unitFinalOrder==='advance'&&units[e.kind].damage)e.pace=pace;
      if(unitFinalOrder==='patrol'&&spot)e.patrol={a:point(e.x,e.y),b:point(spot.x,spot.y),toB:true};
    }
  }
  // Место занято своими, которые уже пришли сюда же: толпа у одной точки считается прибывшей.
  crowded(e,dest,gap,range){
    const r=units[e.kind].r,air=!!units[e.kind].air;
    let room=0;
    for(const u of this.near(dest,gap+34)){
      if(u===e||u.team!==e.team||u.inside||u.buried||units[u.kind].building||!!units[u.kind].air!==air||dist(u,dest)>gap+4)continue;
      const m=this.memory.get(u.id);
      if(u.moving&&!(m&&Math.abs(m.gx-dest.x)+Math.abs(m.gy-dest.y)<70))continue;
      room+=sq(2*units[u.kind].r);
    }
    return room>0&&gap<=Math.sqrt((room+sq(2*r))/Math.PI)*1.15+range+r*.5;
  }
  // Свободный юнит, загородивший узкий проход, отходит в сторону или вперёд по ходу движения.
  askRoom(e,ux,uy,r){
    const t=this.s.time;
    for(const u of this.near(e,r+48)){
      if(u===e||u.team!==e.team||isBuilding(u)||!!units[u.kind].air!==!!units[e.kind].air||u.inside||u.buried||u.parent)continue;
      if(u.order!=='idle'||u.goal||u.target||u.charge||u.cast||u.constructing||u.dismantle||u.converting||u.repair)continue;
      const ox=u.x-e.x,oy=(u.y-e.y)/YS,ahead=ox*ux+oy*uy,lat=ux*oy-uy*ox;
      if(ahead<0||ahead>r+units[u.kind].r+14||Math.abs(lat)>r+units[u.kind].r)continue;
      const m=this.motion(u);
      if(t<m.awayUntil+2.5)continue;   // Только что уступил: не гоняем его туда-сюда.
      const s=lat>0?1:-1;
      for(const [ax,ay] of [[-uy*s,ux*s],[uy*s,-ux*s],[ux,uy]]){
        const q=point(u.x+ax*36,u.y+ay*36*YS);
        if(q.x<20||q.x>W-20||q.y<20||q.y>H-20||!units[u.kind].air&&!this.nav.clear(u,q))continue;
        m.ax=ax;m.ay=ay;m.awayUntil=t+.75;break;
      }
    }
  }
  stepAside(e,dt){
    const m=this.memory.get(e.id);
    if(!m||this.s.time>=m.awayUntil||e.order!=='idle'||e.goal||e.target)return;
    const v=stats(e.kind,e.race).speed*dt,q=point(clamp(e.x+m.ax*v,15,W-15),clamp(e.y+m.ay*v*YS,15,H-15));
    if(!units[e.kind].air&&this.nav.mask[gridIndex(q)]){m.awayUntil=0;return;}
    e.x=q.x;e.y=q.y;e.moving=true;m.vx=m.ax*v/dt;m.vy=m.ay*v/dt;m.moved=this.s.time;
  }
  walk(e,dest,dt,range=3){
    if(!dest)return true;
    const gap=dist(e,dest),m=this.motion(e),t=this.s.time;
    if(!(Math.abs(m.gx-dest.x)+Math.abs(m.gy-dest.y)<=40)){
      m.gx=dest.x;m.gy=dest.y;m.best=Infinity;m.at=t;m.restUntil=0;m.detourUntil=0;m.fails=0;
    }
    if(gap<=range){m.best=Infinity;m.at=t;m.fails=0;return true;}
    const worker=isBusyWorker(e);
    // «Мягкая» цель: юнит просто идёт на место. Бой, стройка, ремонт и добыча должны дойти точно.
    const soft=!e.target&&!e.cast&&!worker&&!e.repair;
    if(soft&&t<m.restUntil)return true;
    if(t<m.waitUntil)return false;
    const info=stats(e.kind,e.race),air=!!info.air,r=units[e.kind].r;
    if(e.repath<=0||!e.trail.length){
      e.trail=air?[point(dest.x,dest.y)]:this.nav.path(e,dest);
      e.repath=.8+e.id%7*.07;
    }
    // Не толпимся у одного угла: промежуточную точку можно срезать, если следующая уже видна напрямую.
    while(e.trail.length>1&&dist(e,e.trail[0])<=r+8&&this.nav.clear(e,e.trail[1]))e.trail.shift();
    if(!e.trail.length)return true;
    const p=e.trail[0], dx=p.x-e.x, dy=(p.y-e.y)/YS, d=Math.hypot(dx,dy);
    const speed=(e.pace&&!e.target?e.pace:info.speed)*(e.slowUntil>t?.65:1);
    const step=speed*dt;
    let rest=d;
    for(let i=1;i<e.trail.length;i++)rest+=dist(e.trail[i-1],e.trail[i]);
    // Маршрут пересчитан (рядом построили здание): сдвигаем отсчёт, а не принимаем скачок длины за движение.
    if(Math.abs(rest-m.rest)>20)m.best+=rest-m.rest;
    m.rest=rest;
    if(!(rest>=m.best-3)){
      if(m.best<Infinity)m.fails=0;
      m.best=rest;m.at=t;
    }
    const stalled=t-m.at;
    if(soft&&stalled>.3&&(m.fails>=5||this.crowded(e,dest,gap,range))){
      e.trail=[];m.best=Infinity;m.at=t;m.fails=0;m.restUntil=t+1.5;return true;
    }
    if(d>0){
      let ux=dx/d, uy=dy/d;
      if(stalled>.45&&!worker)this.askRoom(e,ux,uy,r);
      if(stalled>1&&t>=m.detourUntil){
        // Упёрлись надолго: пробуем обойти, а если впереди плотный свой строй, спокойно ждём и не мечемся.
        m.fails++;m.at=t;e.repath=0;
        if(m.fails%3===0){m.waitUntil=t+.8+e.id%5*.12;return false;}
        if(m.fails%3===2)m.turn=-m.turn;
        m.detourUntil=t+.55+e.id%4*.1;
      }
      const detour=t<m.detourUntil;
      if(detour){
        const cs=Math.cos(1.15),sn=Math.sin(1.15)*m.turn;
        [ux,uy]=[ux*cs-uy*sn,ux*sn+uy*cs];
      }
      let vx=ux, vy=uy, brake=0;
      if(!worker){
        let sx=0,sy=0;
        for(const u of this.near(e,r+64)){
          const info2=units[u.kind];
          if(u===e||info2.building||!!info2.air!==air||u.buried||u.inside||u.parent||e.parent)continue;
          if(u.team!==e.team?u.cloaked||e.cloaked:isBusyWorker(u))continue;
          const wide=r+info2.r,ox=u.x-e.x,oy=(u.y-e.y)/YS,ahead=ox*ux+oy*uy;
          if(ahead<=0||ahead>wide+26)continue;
          const lat=ux*oy-uy*ox;          // По какую сторону от нашего курса стоит сосед.
          if(Math.abs(lat)>=wide+2)continue;
          const q=this.memory.get(u.id),live=q&&t-q.moved<.1,wx=live?q.vx:0,wy=live?q.vy:0;
          const along=wx*ux+wy*uy,cross=ux*wy-uy*wx;
          if(along>speed*.8)continue;     // Идёт туда же не медленнее нас.
          const w=clamp(1-(ahead-wide*.6)/(wide*.4+26),.15,1);
          let side;
          if(m.sideOf===u.id&&t<m.sideUntil)side=m.side;
          else if(live&&Math.abs(cross)>speed*.5&&Math.abs(along)<speed*.6){
            // Пересечение курсов: все берут вправо, как на кольце, а младший ещё и притормаживает.
            side=1;
            if(e.id>u.id)brake=Math.max(brake,.3*w);
          }
          else{
            // Обходим с той стороны, где уже свободнее. При лобовой встрече оба берут вправо от себя и расходятся.
            side=Math.abs(lat)>1.5?(lat>0?-1:1):1;
            m.side=side;m.sideOf=u.id;m.sideUntil=t+.7;
          }
          sx+=-uy*side*w;sy+=ux*side*w;
        }
        if(sx||sy){
          const n=Math.hypot(sx,sy),k=Math.min(1.25,n)/n;
          vx+=sx*k;vy+=sy*k;
          const vl=Math.hypot(vx,vy);
          if(vl>.001){vx/=vl;vy/=vl;}
        }
      }
      const len=Math.min(detour?step:d,step)*(1-brake);
      for(const [wx,wy] of [[vx,vy],[ux,uy],[dx/d,dy/d]]){
        const q=point(clamp(e.x+wx*len,15,W-15),clamp(e.y+wy*len*YS,15,H-15));
        if(!air&&this.nav.mask[gridIndex(q)])continue;
        m.vx=(q.x-e.x)/dt;m.vy=(q.y-e.y)/YS/dt;m.moved=t;
        e.x=q.x;e.y=q.y;break;
      }
      // Корпус поворачивает по устойчивому курсу, а не дёргается от каждого толчка.
      const look=heading(point(0,0),point(vx,vy*YS));
      if(look!==m.dir){m.dir=look;m.dirSince=t;}
      if(look!==e.dir&&(t-m.dirSince>=.11||Math.abs(((look-e.dir+12)%8)-4)>=3))e.dir=look;
      e.moving=true;
    }
    if(dist(e,p)<=step+.5)e.trail.shift();
    const done=!e.trail.length||dist(e,dest)<=range;
    if(done){m.best=Infinity;m.at=t;m.fails=0;}
    return done;
  }
  takeOre(e,m){
    const take=Math.min(m.type?GAS_LOAD:12,this.oreRemaining(e.mine));
    e.mining=0;
    if(take<=0)return false;
    this.s.oreLeft[e.mine]-=take;
    e.resource=m.type;e.cargo=take;e.repath=0;
    return true;
  }
  mine(e,dt){
    const m=ore[e.mine], h=this.hq(e.team,e);
    if(!h||!m)return;
    if(e.cargo){
      if(e.drop!==h.id){e.drop=h.id;e.repath=0;}
      if(this.walk(e,h,dt,74)){
        this.gain(e.team,e.resource,e.cargo);
        if(!e.team||this.s.players)this.emit('income',e,{team:e.team,res:e.resource,amount:e.cargo},.72);
        e.cargo=0;e.repath=0;
      }
      return;
    }
    if(m.type===1&&!this.canHarvestGas(e.team,e.mine)&&this.oreRemaining(e.mine)>0){
      this.set(e,'idle');
      return;
    }
    if(this.oreRemaining(e.mine)<=0){
      const alt=ore.filter(o=>o.type===m.type&&this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(e.team,o.i))&&dist(o,e)<420)
        .sort((a,b)=>dist(a,e)-dist(b,e))[0];
      if(alt)this.gather(e,alt.i);
      else{this.set(e,'idle');this.notify(MINE_NAMES[m.type]+' в залежи исчерпаны','alarm',e.team);}
      return;
    }
    if(m.type===1){this.mineGas(e,m,h,dt);return;}
    // Распределяем дронов по дуге вокруг жилы, чтобы 3-4 дрона добывали одновременно без толкотни.
    const ang=(e.id*2.39996)%TAU;
    const spot=point(clamp(m.x+Math.cos(ang)*14,24,W-24),clamp(m.y+Math.sin(ang)*14*YS,24,H-24));
    if(dist(e,m)<=30||this.walk(e,spot,dt,18)){
      e.dir=heading(e,m); e.mining+=dt;
      if(e.mining>=2.2&&!this.takeOre(e,m))this.set(e,'idle');
    }
  }
  // Внутри станции помещается один дрон. Остальные назначенные ждут снаружи в порядке прибытия.
  // Места ищем среди проходимых точек вокруг станции: рядом может стоять скала или другое здание.
  stationDocks(st){
    const docks=this.nav.docks||(this.nav.docks=new Map());   // Застройка меняется вместе с навигацией.
    let d=docks.get(st.id);
    if(d)return d;
    const h=this.hq(st.team,st)||st,to=Math.atan2((h.y-st.y)/YS,h.x-st.x);
    const find=(turns,rings,taken)=>{
      for(const ring of rings)for(const turn of turns){
        const r=units.gas.r+ring,p=point(st.x+Math.cos(to+turn)*r,st.y+Math.sin(to+turn)*r*YS);
        if(p.x<24||p.x>W-24||p.y<24||p.y>H-24||this.nav.mask[gridIndex(p)])continue;
        if(!taken.some(q=>dist(p,q)<15))return p;
      }
      return null;
    };
    const fan=(from,step)=>Array.from({length:Math.ceil(Math.PI/step)},(_,k)=>k*step).flatMap(a=>a?[from+a,from-a]:[from]);
    const exit=find(fan(0,.2),[16,24,34,46,60],[])||this.nav.free(st,h)||h;
    const line=[];
    while(line.length<6){
      const p=find(fan(.75,.25),[21,30,40,52,66],[exit,...line]);
      if(!p)break;
      line.push(p);
    }
    if(!line.length)line.push(exit);
    d={exit,line,reach:Math.max(units.gas.r+90,...[exit,...line].map(p=>dist(p,st)+45))};
    docks.set(st.id,d);
    return d;
  }
  mineGas(e,m,h,dt){
    const st=this.gasStationOn(e.mine);
    if(e.inside===st.id){
      e.x=st.x;e.y=st.y;e.mining+=dt;
      if(e.mining>=GAS_TIME){
        const ok=this.takeOre(e,m);
        this.leaveStation(e);
        if(!ok)this.set(e,'idle');
      }
      return;
    }
    const line=st.line||(st.line=[]),docks=this.stationDocks(st).line;
    let place=line.indexOf(e.id);
    const slot=docks[Math.min(place<0?line.length:place,docks.length-1)];
    // Дошёл до станции или до своего места: в очереди. Первый заходит, как только внутри свободно.
    const here=dist(e,st)<=units.gas.r+27||dist(e,slot)<=8;
    if(place<0&&here)place=line.push(e.id)-1;
    if(place===0&&!st.guest&&(here||dist(e,st)<=units.gas.r+33)){
      line.shift();
      st.guest=e.id;e.inside=st.id;e.mining=.001;e.trail=[];e.moving=false;
      e.x=st.x;e.y=st.y;
      return;
    }
    if(dist(e,slot)>7&&!this.walk(e,slot,dt,6))return;
    e.dir=heading(e,st);
  }
  leaveStation(e){
    const st=this.get(e.inside);
    delete e.inside;e.mining=0;e.trail=[];e.repath=0;
    if(!st)return;
    if(st.guest===e.id)st.guest=0;
    const p=this.stationDocks(st).exit;
    e.x=p.x;e.y=p.y;
  }
  // Выбывшие, переназначенные и погибшие не держат очередь.
  tidyStations(){
    for(const st of this.buildings){
      if(st.kind!=='gas')continue;
      if(st.guest){
        const g=this.get(st.guest);
        if(!g||g.hp<=0||g.inside!==st.id)st.guest=0;
      }
      if(!st.line?.length)continue;
      const reach=this.stationDocks(st).reach;
      st.line=st.line.filter(id=>{
        const d=this.get(id);
        return d&&d.hp>0&&d.team===st.team&&d.order==='gather'&&d.mine===st.gasNode&&!d.cargo&&!d.inside&&dist(d,st)<reach;
      });
    }
  }
  gasWaiting(e){
    const st=e.kind==='drone'&&e.order==='gather'&&ore[e.mine]?.type===1&&!e.cargo&&!e.inside?this.gasStationOn(e.mine):null;
    return Boolean(st?.line?.includes(e.id));
  }
  emit(type,b,fields,life){
    if(this.effects.length>=240){
      if(type==='spark'||type==='shot')return;
      const drop=this.effects.findIndex(f=>f.type==='spark'||f.type==='shot');
      this.effects.splice(drop>=0?drop:0,1);
    }
    this.effects.push({type,x:b.x,y:b.y,t:0,life,...fields});
  }
  notify(text,sound='ok',team=0){this.events.push({text,sound,team});}
  eliminate(team){
    const s=this.s;
    if(!s.players||s.winner>=0||s.removed.includes(team))return;
    s.removed.push(team);
    for(const u of this.all)if(u.hp>0&&u.hypnosis){
      if(u.hypnosis.team===team)u.hp=0;
      else if(u.team===team){this.transfer(u,u.hypnosis.team);delete u.hypnosis;}
    }
    for(const e of this.side(team))e.hp=0;
    const alive=[];
    for(let i=0;i<s.players;i++)if(!s.removed.includes(i))alive.push(i);
    const aliveAllies=new Set(alive.map(i=>this.allyOf(i)));
    if(aliveAllies.size<=1&&alive.length>0){
      s.winner=alive[0];
      s.result=this.allied(me,s.winner)?'win':'lose';
    }
  }
  removeDead(){
    for(const u of this.all)if(u.parent&&!(this.get(u.parent)?.hp>0))u.hp=0;
    const rebuild=this.buildings.some(b=>b.hp<=0);
    this.s.bodies=this.all.filter(e=>e.hp>0);
    if(rebuild)this.refresh();
    else for(const [id,e] of this.byId)if(e.hp<=0)this.byId.delete(id);
    this.cells=null;
    if(this.memory.size>this.all.length*2+40)for(const id of this.memory.keys())if(!this.byId.has(id))this.memory.delete(id);
  }
  work(b,dt){
    if(!b.queue.length)return;
    const k=b.queue[0], a=stats(k,b.race);
    const instant=this.isCreativeOwner(b.team)&&this.s.creative.instantProd;
    b.prod=instant?a.time:b.prod+dt;
    if(b.prod+1e-7<a.time)return;
    const sp=this.spawnOf(b.team);
    const {sx:sign,sy:dy}=baseAxes(sp);
    const start=k==='escort'?b:this.nav.free({x:b.x+sign*(b.kind==='hq'?-60:19),y:b.y+dy*43});
    const e=this.spawn(k,b.team,start,sign<0?4:0,b.race);
    b.prod=0; b.queue.shift(); if(b.freeQ)b.freeQ.shift();
    if(k==='escort'){e.parent=b.id;return;}
    if(!e.team||this.s.players)this.notify(this.name(k,e.team,b.race)+' готов','ready',e.team);
    if(k==='drone'){
      const minersOn=id=>this.side(e.team).filter(d=>d.kind==='drone'&&d.hp>0&&d.mine===id).length;
      if(b.rally){
        const rNode=ore[b.rally.node];
        if(rNode){
          if(rNode.type===0){
            // Точка сбора на кристалле: распределяем новых дронов равномерно по всем ближайшим неистощённым кристаллам.
            const pool=ore.filter(o=>o.type===0&&this.oreRemaining(o.i)>0&&(dist(o,rNode)<=235||dist(o,b)<=265));
            const chosen=(pool.length?pool:[rNode]).sort((a,c)=>minersOn(a.i)-minersOn(c.i)||dist(a,rNode)-dist(c,rNode))[0];
            this.gather(e,chosen.i);
          }else if(this.canHarvestGas(e.team,rNode.i)){
            this.gather(e,rNode.i);
          }else{
            const nearC=ore.filter(o=>o.type===0&&this.oreRemaining(o.i)>0&&dist(o,b)<=285)
              .sort((a,c)=>minersOn(a.i)-minersOn(c.i)||dist(b,a)-dist(b,c))[0];
            if(nearC)this.gather(e,nearC.i);
            else this.set(e,'move',b.rally);
          }
        }else this.set(e,'move',b.rally);
        return;
      }
      const hasGas=this.side(e.team).filter(d=>d.kind==='drone'&&ore[d.mine]?.type===1).length;
      const near=ore.filter(o=>this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(e.team,o.i))&&dist(b,o)<=255);
      const items=near.filter(o=>o.type===(hasGas?0:1));
      const pool=items.length?items:near.length?near:ore.filter(o=>this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(e.team,o.i)));
      if(pool.length){
        const chosen=pool.sort((a,c)=>minersOn(a.i)-minersOn(c.i)||dist(b,a)-dist(b,c))[0];
        this.gather(e,chosen.i);
      }
    }else{
      const dest=b.rally||this.nav.free({x:b.x+sign*(60+e.id%3*24),y:b.y+dy*(47+e.id%4*17)});
      this.set(e,'advance',dest);
    }
  }
  setRally(b,p,node){
    if(b.kind!=='factory'&&b.kind!=='hq')return 'Выберите штаб или завод';
    const source=Number.isInteger(node)&&ore[node];
    if(b.kind==='hq'&&source&&dist(source,p)<42)b.rally={x:source.x,y:source.y,node};
    else b.rally=this.nav.free(p);
    return '';
  }
  surface(e){
    e.buried=false;
    if(this.nav.mask[gridIndex(e)])Object.assign(e,this.nav.free(e));
    this.set(e,'idle');
  }
  burrow(group,on){
    if(!group.length||group.some(e=>e.kind!=='spy'||e.race!==2||e.illusion||e.hp<=0||e.fearUntil>this.s.time))return 'Выберите шпиона Хитаров';
    if(on){const lockErr=this.skillLockError(group[0].team,'burrow',2);if(lockErr)return lockErr;}
    for(const e of group){
      if(!on){this.surface(e);continue;}
      this.set(e,'idle');e.cloaked=false;e.buried=true;e.moving=false;
    }
    return '';
  }
  sense(e){
    if(e.kind!=='cruiser'||e.race!==2||e.illusion||e.hp<=0||e.fearUntil>this.s.time)return 'Нужна Матка';
    const lockErr=this.skillLockError(e.team,'sense',2);
    if(lockErr)return lockErr;
    const rec=this.abilityCD(e,SENSE_RECOVERY,SENSE_RECOVERY);
    if(rec>.05&&e.senseUntil>this.s.time+1e-7)return 'Чутьё уже активно';
    if(e.senseReady>this.s.time+1e-7&&!(e.senseUntil>this.s.time+1e-7&&rec<=.05))return 'Чутьё через '+Math.ceil(e.senseReady-this.s.time)+' с';
    e.senseUntil=this.s.time+SENSE_TIME;
    e.senseReady=e.senseUntil+rec;
    return '';
  }
  radar(e){
    if((!isTitan(e)&&!(e.kind==='healer'&&e.race===1))||e.illusion||e.hp<=0||e.fearUntil>this.s.time)return 'Нет радара';
    if(!e.radar){const lockErr=this.skillLockError(e.team,'radar',e.race);if(lockErr)return lockErr;}
    if(e.fieldUntil>this.s.time)return 'Сначала дождитесь окончания поля';
    if(e.charge)return 'Энергопушка заряжается';
    if(!e.radar&&e.energy<1)return 'Подождите, пока накопится энергия';
    e.radar=!e.radar;
    return '';
  }
  cannon(e,target){
    if(!isTitan(e)||e.hp<=0||e.fearUntil>this.s.time)return 'Нужен «Титан»';
    const lockErr=this.skillLockError(e.team,'cannon',0);
    if(lockErr)return lockErr;
    if(e.charge||e.jammedUntil>this.s.time)return 'Орудие занято или заглушено';
    if(e.radar)return 'Сначала выключите радар';
    const zeroCD=this.isCreative(e.team)&&this.abilityCD(e,25,25)<=.05;
    if(!zeroCD&&e.energy<100)return 'Для выстрела нужно 100 энергии';
    if(!target||this.allied(target.team,e.team)||target.hp<=0||!this.visible(target,e.team))return 'Выберите видимую цель врага';
    if(dist(e,target)>CANNON_RANGE)return 'Цель за пределами дальности';
    this.set(e,'hold');e.energy=zeroCD?100:0;e.dir=heading(e,target);
    e.charge={id:target.id,at:this.s.time+(zeroCD?.35:CANNON_DELAY)};
    return '';
  }
  cancelCharge(e){
    if(!e.charge)return;
    delete e.charge;
    const zeroCD=this.isCreative(e.team)&&this.abilityCD(e,25,25)<=.05;
    if(!zeroCD)e.cooldown=Math.max(e.cooldown,stats(e.kind,e.race).reload);
  }
  cannonPower(e){
    let dmg=CANNON_DAMAGE;
    if(e&&this.isCreative(e.team)){
      const c=this.s.creative,ov=c.units?.cruiser;
      const base=stats('cruiser',e.race).damage||72;
      if(ov&&Number.isFinite(ov.atk))dmg=CANNON_DAMAGE*(ov.atk/base);
      dmg*=clamp(Number(c.global?.atk??1),0,500);
    }
    return dmg;
  }
  fireCannon(e){
    const q=this.get(e.charge.id);
    if(!q||this.allied(q.team,e.team)||q.hp<=0||e.jammedUntil>this.s.time||
       dist(e,q)>CANNON_RANGE||!this.visible(q,e.team)){
      this.cancelCharge(e);this.notify('Энергопушка · заряд сорван','alarm',e.team);return;
    }
    e.dir=heading(e,q);
    if(this.s.time+1e-7<e.charge.at)return;
    this.cancelCharge(e);
    this.emit('cannon',q,{sx:e.x,sy:e.y,team:e.team,race:e.race,dy:isBuilding(q)?18:units[q.kind].air?13:4},.65);
    this.hit(q,this.cannonPower(e)*(1-this.armorPenalty(e,q)));
    if(q.hp<=0)this.destroy(e,q);
  }
  cloak(spies,on){
    if(spies.some(e=>e.buried))return 'Сначала выйдите на поверхность';
    if(!spies.length||spies.some(e=>e.kind!=='spy'))return 'Выберите шпиона';
    if(on&&spies.some(e=>e.energy<1))return 'Нужно дождаться заряда';
    for(const e of spies){
      e.cloaked=on;
      if(on){
        e.target=0;
        if(e.order==='focus')this.set(e,'move',e.goal);
        for(const other of this.all)if(other.target===e.id){
          if(!this.hidden(e,other.team))continue;
          if(other.order==='focus')this.set(other,'advance',other.goal);
          else {other.target=0;other.repath=0;}
        }
      }
    }
    return '';
  }
  pulse(b){
    if(b.kind!=='relay'||b.race!==1||b.build)return 'Нужен реактор Люменов';
    const lockErr=this.skillLockError(b.team,'pulse',1);
    if(lockErr)return lockErr;
    if(b.cooldown>0)return 'Импульс заряжается';
    for(const e of this.all)if(this.allied(e.team,b.team)&&this.armor(e)&&dist(e,b)<=PULSE_RADIUS)e.shield=this.armor(e);
    b.cooldown=this.abilityCD(b,35,35);
    this.emit('pulse',b,{team:b.team},.88);
    return '';
  }
  launch(b,target){
    const counter=b.kind==='hq'&&b.race===0&&b.guard&&b.capturedNova;
    if((!counter&&b.kind!=='nova')||b.build||b.illusion||b.hp<=0)return 'Орудие не готово';
    if(b.cooldown>0)return 'Перезарядка · '+Math.ceil(b.cooldown)+' с';
    if(!target||this.allied(target.team,b.team)||!isBuilding(target)||target.hp<=0)return 'Выберите вражеское здание';
    if(!this.visible(target,b.team))return 'Сначала разведайте цель';
    if(this.s.strikes.some(s=>s.id===target.id))return 'Цель уже под ударом';
    if(!counter){
      const free=this.isCreativeOwner(b.team)&&this.s.creative.freeBuild;
      if(!free&&!this.spend(b.team,NOVA_COST))return 'Для удара «Новы» нужно 150 кристаллов и 50 газа';
    }
    if(counter)b.capturedNova=false;
    else{
      b.cooldown=this.abilityCD(b,NOVA_RELOAD,NOVA_RELOAD);
      if(b.cooldown>.05)this.addHeat(b.team);   // В творческом режиме без перезарядки перегрева нет.
    }
    this.s.strikes.push({from:b.id,id:target.id,team:b.team,x:target.x,y:target.y,at:this.s.time+NOVA_DELAY});
    this.notify('Внимание! Удар «Новы» через 3 с','alarm',target.team);
    return '';
  }
  // Перегрев копится одинаково во всех штабах, а остывает каждый сам: охлаждение ставится на конкретный штаб.
  addHeat(team){
    for(const h of this.bases(team)){
      h.heat=(h.heat||0)+HEAT.shot;
      if(h.heat>HEAT.limit+1e-7)this.overheat(h);
    }
  }
  overheat(h){
    const amount=Math.min(h.hp-1,NOVA_DAMAGE*HEAT.burn*this.reduction(h));   // Добить штаб перегрев не может.
    h.heat=HEAT.limit;
    if(amount>0)h.hp-=amount;
    h.lastHit=this.s.time;
    this.emit('overheat',h,{team:h.team,amount:Math.round(amount)},1.5);
    this.notify('Перегрев! Штаб потерял '+Math.round(amount)+' ОЗ','alarm',h.team);
  }
  // Самый горячий штаб стороны и то, каким он станет после следующего выстрела.
  heatOf(team){return this.bases(team).reduce((v,h)=>Math.max(v,h.heat||0),0);}
  willOverheat(team){return this.heatOf(team)+HEAT.shot>HEAT.limit+1e-7;}
  // Защита от взрывов, лавы и разборки: там нет уровня оружия, поэтому броня действует как постоянная скидка.
  reduction(target){
    return 1-.1*this.armorLevel(target);
  }
  armorLevel(target){
    return this.s.tech[target.team][isBuilding(target)?'baseA':units[target.kind].air?'airA':'groundA']||0;
  }
  // Турели растут вместе с «Бронёй зданий»: отдельного улучшения урона у них нет.
  weaponLevel(e){
    return this.s.tech[e.team][isBuilding(e)?'baseA':units[e.kind].air?'airD':'groundD']||0;
  }
  // Решает разница: броня 2 против оружия 1 — это −30%, броня 3 против 0 — −90%. При равенстве штрафа нет.
  armorPenalty(e,target){
    return clamp((this.armorLevel(target)-this.weaponLevel(e))*ARMOR_STEP,0,.9);
  }
  dice(){
    let x=this.s.diceSeed=(this.s.diceSeed+0x6D2B79F5)>>>0;
    x=Math.imul(x^(x>>>15),x|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  }
  // Треугольное распределение на отрезке 0,6–1,6 с вершиной 0,8: среднее равно единице, баланс не сдвигается.
  damageRoll(){
    const v=this.dice(),span=DAMAGE_MAX-DAMAGE_MIN,left=DAMAGE_MODE-DAMAGE_MIN;
    return v<left/span?DAMAGE_MIN+Math.sqrt(v*span*left):DAMAGE_MAX-Math.sqrt((1-v)*span*(DAMAGE_MAX-DAMAGE_MODE));
  }
  damageRange(e){
    const power=this.attackPower(e);
    return [Math.round(power*DAMAGE_MIN),Math.round(power*DAMAGE_MAX)];
  }
  hit(target,amount,ty=target.y){
    const absorbed=Math.min(amount,target.shield||0);
    if(absorbed){
      target.shield-=absorbed;
      this.emit('shield',point(target.x,ty),{r:units[target.kind].r},.35);
    }
    target.hp-=amount-absorbed;
    target.lastHit=this.s.time;
  }
  blastDamage(target,center,attackerTeam=0){
    const fraction=isBuilding(target)?1:Math.max(0,1-sq(dist(target,center)/NOVA_RADIUS));
    let main=NOVA_DAMAGE,splash=NOVA_BLAST;
    if(this.isCreative(attackerTeam)){
      const c=this.s.creative,ov=c.units?.nova,mult=clamp(Number(c.global?.atk??1),0,500);
      if(ov&&Number.isFinite(ov.atk)){
        main=ov.atk;splash=NOVA_BLAST*(ov.atk/NOVA_DAMAGE);
      }
      main*=mult;splash*=mult;
    }
    return (isBuilding(target)?main:splash)*fraction*this.reduction(target);
  }
  novaRoll(){
    // Mulberry32, deterministic on reload. Orders never contain outcome data.
    let x=this.s.guardSeed=(this.s.guardSeed+0x6D2B79F5)>>>0;
    x=Math.imul(x^(x>>>15),x|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  }
  installGuards(dt){
    for(const b of this.buildings){
      if(b.kind!=='hq'||b.hp<=0||b.build||b.illusion)continue;
      if(b.heat){
        b.heat-=dt*(b.cooling?HEAT.cooled:HEAT.cool);
        if(b.heat<=1e-7)delete b.heat;
      }
      if(b.study?.key==='guard'){
        b.study.remaining-=dt;
        if(b.study.remaining>1e-7)continue;
        delete b.study;
        b.guard=true;
        if(b.race===1)b.guardEnergy=0;
        this.notify(GUARD.names[b.race]+' · установка завершена','ready',b.team);
      }else if(b.guard&&b.race===1){
        b.guardEnergy=Math.min(100,b.guardEnergy+dt*100/GUARD.charge);
        if(b.guardEnergy>99.999999)b.guardEnergy=100;
      }
    }
  }
  // A trap prevents detonation. All other upgrades protect the structure only.
  guardStrike(h,gun,amount){
    const team=h.team;
    if(h.race===0&&!h.capturedNova&&this.novaRoll()<GUARD.catchChance){
      h.capturedNova=true;
      this.emit('intercept',h,{team},1.45);
      this.notify('«Нова» поймана · выберите штаб для ответа','ready',team);
      this.notify('Штаб перехватил ваш удар','alarm',gun.team);
      return 0;
    }
    if(h.race===1&&h.guardEnergy>0){
      const blocked=amount*(.4+.1*this.novaRoll())*h.guardEnergy/100;
      h.guardEnergy=0;
      this.emit('absorb',h,{team,amount:Math.round(blocked)},1.45);
      this.notify('Энергощит поглотил '+Math.round(blocked)+' урона','ready',team);
      return amount-blocked;
    }
    if(h.race===2&&this.novaRoll()<GUARD.reflectChance){
      // Only an actual Nova takes backlash, never an HQ firing a captured charge.
      let returnDamage=0;
      if(gun.kind==='nova'){
        returnDamage=(450+Math.floor(this.novaRoll()*101))*this.reduction(gun);
        this.hit(gun,returnDamage);
        this.emit('backlash',gun,{team,targetTeam:gun.team,amount:Math.round(returnDamage)},1.45);
        if(gun.hp<=0)this.destroy(h,gun);
      }
      this.emit('reflect',h,{team,amount:Math.round(amount*.9),returnDamage:Math.round(returnDamage)},1.45);
      this.notify('Отражено 90% удара'+(returnDamage?' · орудию −'+Math.round(returnDamage):''),'ready',team);
      this.notify(returnDamage?'Отражение · «Нова» потеряла '+Math.round(returnDamage)+' ОЗ':'Штаб отразил 90% удара','alarm',gun.team);
      return amount*.1;
    }
    return amount;
  }
  resolveStrikes(){
    if(!this.s.strikes.length)return;
    const pending=[];
    for(const s of this.s.strikes){
      const b=this.get(s.from), victim=this.get(s.id);
      if(!b||!victim||b.hp<=0||victim.hp<=0||this.allied(victim.team,s.team))continue;
      if(this.s.time+1e-7<s.at){pending.push(s);continue;}
      let damage=this.blastDamage(victim,victim,s.team);
      const guarded=victim.kind==='hq'&&victim.guard&&!victim.illusion&&!victim.build;
      if(guarded&&victim.race===0){
        damage=this.guardStrike(victim,b,damage);
        if(!damage)continue;
      }
      this.emit('nova',victim,{team:s.team,race:b.race},1.85);
      const direct=guarded&&victim.race!==0?this.guardStrike(victim,b,damage):damage;
      for(const unit of this.all){
        if(!isBuilding(unit)&&unit.hp>0&&!unit.inside&&!this.allied(unit.team,s.team)&&dist(unit,victim)<=NOVA_RADIUS){
          this.hit(unit,this.blastDamage(unit,victim,s.team));
          if(unit.hp<=0)this.destroy(b,unit);
        }
      }
      this.hit(victim,direct);
      if(victim.hp<=0)this.destroy(b,victim);
      else if(direct===damage)this.notify(units[victim.kind].name+' после удара · '+Math.ceil(victim.hp)+' ОЗ','alarm',victim.team);
      if(this.s.result)break;
    }
    this.s.strikes=pending;
  }
  sustain(e,dt){
    if(isTitan(e)||e.radar){
      const rate=e.radar?-RADAR_DRAIN:4*this.energyRateMult(e);
      e.energy=clamp(e.energy+rate*dt,0,100);
      if(e.energy>99.99999)e.energy=100;
      if(e.radar&&e.energy<.00001){
        e.radar=false;e.energy=0;this.notify('Радар выключен · батарея разряжена','alarm',e.team);
      }
    }
    if(e.kind==='spy'){
      if(e.cloaked&&e.cast?.type==='skill'){
        const need=skills[e.cast.key]?.energy||0;
        if(need&&e.energy<=need+1.2)e.cloaked=false;
      }
      const rate=e.cloaked?-4:3*this.energyRateMult(e);
      e.energy=clamp(e.energy+rate*dt,0,100);
      if(e.cloaked&&e.energy<=.0001){
        e.energy=0;e.cloaked=false;
        this.notify('Шпион вышел из маскировки','alarm',e.team);
      }
    }
    const max=this.armor(e), race=e.race, rest=this.s.time-e.lastHit;
    if(max&&e.shield<max&&rest>=5)e.shield=Math.min(max,e.shield+dt*(race===1?9:6));
    const full=this.maxHP(e);
    if(e.hp>=full)return;
    if(race===2&&rest>=2)e.hp=Math.min(full,e.hp+dt*full*(e.buried?.10:.03));
    if(race===0&&rest>=4){
      const base=this.hq(e.team,e);
      if(base&&dist(base,e)<=160)e.hp=Math.min(full,e.hp+dt*6);
    }
  }
  destroy(e,enemy){
    if(!enemy.illusion&&!this.allied(enemy.team,e.team)){
      this.s.kills[e.team]++;
      // Люмены — Сифон материи: утилизация уничтоженного врага в ресурсы + восстановление щитов.
      if(e.race===1&&this.hasSkill(e.team,'siphon',1)){
        const cost=stats(enemy.kind,enemy.race).cost;
        const pct=isBuilding(enemy)?.35:.30;
        const gc=Math.round(cost[0]*pct),ga=Math.round(cost[1]*pct);
        if(gc>0||ga>0){
          this.gain(e.team,0,gc);this.gain(e.team,1,ga);
          if(!e.team||this.s.players){
            if(gc>0)this.emit('income',enemy,{team:e.team,res:0,amount:gc},.8);
            if(ga>0)this.emit('income',point(enemy.x+16,enemy.y-10),{team:e.team,res:1,amount:ga},.8);
          }
        }
        for(const u of this.all)if(u.team===e.team&&u.hp>0&&this.armor(u)&&dist(u,e)<=160){
          u.shield=Math.min(this.armor(u),(u.shield||0)+this.armor(u)*.10);
        }
      }
    }
    this.emit('boom',enemy,{r:units[enemy.kind].r,seed:enemy.id},isBuilding(enemy)?1.3:.64);
    if(enemy.kind!=='hq'||enemy.illusion)return;
    const remaining=this.bases(enemy.team);
    if(remaining.length){
      this.notify('Штаб потерян. Осталось '+remaining.length,'alarm',enemy.team);
      return;
    }
    this.s.lastBase=point(enemy.x,enemy.y);
    if(this.s.players)this.eliminate(enemy.team);
    else this.s.result=e.team===0?'win':'lose';
  }
  attackPower(e){
    if(e.illusion)return 0;
    const a=stats(e.kind,e.race),damage=this.s.tech[e.team][a.air?'airD':'groundD']||0;
    const power=e.buff==='damage'?2:e.buff==='burst'?8:1;
    let baseDmg=a.damage||0;
    let mult=1;
    if(this.isCreative(e.team)){
      const c=this.s.creative,ov=c.units?.[e.kind];
      if(ov&&Number.isFinite(ov.atk))baseDmg=ov.atk;
      mult=clamp(Number(c.global?.atk??1),0,500);
    }
    return baseDmg*mult*power*(isBuilding(e)?1:1+damage*.15);
  }
  // Бот честно замечает, что его снаряды вязнут в броне, и подтягивает урон. Игрок видит подпись над целью.
  resist(e,enemy,penalty){
    const t=this.s.time,brain=this.botBrain(e.team);
    if(brain)(brain.dull||(brain.dull={}))[units[e.kind].air?'airD':'groundD']=t;
    if(t<(this.resisted.get(enemy.id)||0))return;
    this.resisted.set(enemy.id,t+1.1);
    if(this.resisted.size>400)this.resisted.clear();
    this.emit('resist',enemy,{amount:Math.round(penalty*100),r:units[enemy.kind].r},.8);
  }
  botBrain(team){
    if(!this.s.players)return team===1?this.s.bot||null:null;
    return this.s.bots?.[team]!==undefined?this.s.botsBrain?.[team]||null:null;
  }
  shoot(e,enemy){
    const a=stats(e.kind,e.race);
    e.cooldown=a.reload;
    if(!isBuilding(e))e.dir=heading(e,enemy);
    const heavy=e.kind==='tank'||e.kind==='cruiser'||e.buff==='burst';
    const penalty=this.armorPenalty(e,enemy);
    let amount=this.attackPower(e)*this.damageRoll()*(1-penalty);
    if(penalty)this.resist(e,enemy,penalty);
    // Plasma amplifies only the portion spent on a personal shield.
    // Any damage left after breaking it hits the hull at normal strength.
    const plasma=a.shieldBonus&&enemy.shield>0;
    if(plasma){
      const shieldPart=Math.min(amount,enemy.shield/(1+a.shieldBonus));
      amount+=shieldPart*a.shieldBonus;
    }
    if(e.buff==='burst')delete e.buff;
    const by=e.y-(isBuilding(e)?22: a.air?14:4), ty=enemy.y-(isBuilding(enemy)?20:units[enemy.kind].air?14:4);
    this.emit('shot',point(e.x,by),{tx:enemy.x,ty,team:e.team,race:e.race,heavy,kind:e.kind,plasma},heavy?.24:.15);
    this.emit('spark',point(enemy.x,ty),{heavy,seed:e.id},.24);
    const prevHP=enemy.hp;
    this.hit(enemy,amount,ty);
    // Хитары — Грабёж: конвертация урона зданиям в ~50% их стоимости.
    if(isBuilding(enemy)&&!enemy.illusion&&e.race===2&&!this.allied(e.team,enemy.team)&&this.hasSkill(e.team,'plunder',2)){
      const dealt=Math.max(0,prevHP-Math.max(0,enemy.hp));
      const ratio=dealt/Math.max(1,this.maxHP(enemy));
      const cost=stats(enemy.kind,enemy.race).cost;
      const acc=this.s.plunderFrac[e.team]||(this.s.plunderFrac[e.team]=[0,0]);
      acc[0]+=cost[0]*.5*ratio;acc[1]+=cost[1]*.5*ratio;
      const gc=Math.floor(acc[0]),ga=Math.floor(acc[1]);
      if(gc>0){acc[0]-=gc;this.gain(e.team,0,gc);if(!e.team||this.s.players)this.emit('income',enemy,{team:e.team,res:0,amount:gc},.72);}
      if(ga>0){acc[1]-=ga;this.gain(e.team,1,ga);if(!e.team||this.s.players)this.emit('income',point(enemy.x+14,enemy.y-10),{team:e.team,res:1,amount:ga},.72);}
    }
    if(!isBuilding(enemy)&&e.race===2&&e.kind==='scout')enemy.slowUntil=this.s.time+3;
    if(!this.allied(e.team,enemy.team)&&(isBuilding(enemy)||enemy.kind==='drone')){
      if(this.s.players&&this.s.bots?.[enemy.team]!==undefined){
        const map=this.s.botsBrain||(this.s.botsBrain={});
        const br=map[enemy.team]||(map[enemy.team]={cycle:0,march:[],tacticsAt:0,ai:3,raid:35,wave:0});
        br.lastHitBy={team:e.team,at:this.s.time,x:e.x,y:e.y};
      }else if(!this.s.players&&enemy.team===1){
        const br=this.s.bot||(this.s.bot={cycle:0,march:[]});
        br.lastHitBy={team:e.team,at:this.s.time,x:e.x,y:e.y};
      }
    }
    if(this.s.players&&isBuilding(enemy)&&this.s.time>this.s.alarms[enemy.team]){
      this.notify('База под огнём!','alarm',enemy.team);
      this.s.alarms[enemy.team]=this.s.time+9;
    }else if(!this.s.players&&!enemy.team&&isBuilding(enemy)&&this.s.time>this.s.alert){
      this.notify('База под огнём!','alarm');this.s.alert=this.s.time+9;this.alarm=2;
    }
    // Если союзного юнита атакуют в пределах видимости других своих свободных боевых машин поблизости — они приходят на помощь.
    if(!isBuilding(enemy)&&!enemy.illusion&&!this.allied(e.team,enemy.team)&&enemy.hp>0){
      const canSeeAttacker=!this.hidden(e,enemy.team);
      for(const ally of this.near(enemy,300)){
        if(ally===enemy||!this.allied(ally.team,enemy.team)||ally.hp<=0||!units[ally.kind].damage||isBuilding(ally)||ally.illusion||ally.parent)continue;
        if(ally.cloaked||ally.buried||ally.fearUntil>this.s.time||ally.charge||ally.holdAssistUntil>this.s.time)continue;
        if(ally.order!=='idle'||ally.goal||ally.patrol||ally.cast||ally.target)continue;
        const vis=stats(ally.kind,ally.race).vision+35;
        if(dist(ally,enemy)<=vis){
          // Запоминаем исходную позицию помощника, чтобы после боя он вернулся на место, а не ушёл далеко.
          if(!ally.returnPos)ally.returnPos=point(ally.x,ally.y);
          if(canSeeAttacker)ally.target=e.id;
          ally.repath=0;
        }
      }
    }
    if(enemy.hp<=0)this.destroy(e,enemy);
  }
  fight(e,dt){
    if(e.buried)return;
    if(e.charge){this.fireCannon(e);return;}
    if(e.order==='guard'){this.stepGuard(e,dt);return;}
    const a=stats(e.kind,e.race);
    if(e.illusion||e.jammedUntil>this.s.time){
      if(e.goal&&this.walk(e,e.goal,dt,5))this.set(e,'idle');
      return;
    }
    if(e.cloaked){
      if(e.goal&&this.walk(e,e.goal,dt,5))this.set(e,'idle');
      return;
    }
    if(e.order==='move'){
      if(this.walk(e,e.goal,dt,5))this.set(e,'idle');
      return;
    }
    let target=this.get(e.target);
    if(target&&this.allied(target.team,e.team)){this.set(e,'idle');target=null;}
    if(e.order==='focus'&&target&&!this.visible(target,e.team)){
      this.set(e,'advance',e.goal);target=null;
    }
    if(e.order==='focus'&&(!target||target.hp<=0)){
      this.set(e,'idle');target=null;
    }
    const fixed=isBuilding(e)||e.order==='hold';
    const reach=fixed?a.range:a.range+44;
    const leashOrigin=e.order==='idle'&&!e.goal?e.returnPos:null;
    const maxChase=Math.max(a.range+110,190);
    if(target&&leashOrigin&&dist(target,leashOrigin)>maxChase){target=null;e.target=0;e.repath=0;}
    const scout=this.motion(e);
    if(!target&&!e.target&&this.s.time<scout.scanAt){
      // Никого рядом не было: повторно осматриваемся пять раз в секунду, а не на каждом шаге.
    }else if(!target||this.hidden(target,e.team)||target.hp<=0||e.order!=='focus'&&dist(e,target)-units[target.kind].r>reach+(fixed?0:8)){
      scout.scanAt=this.s.time+.18+e.id%5*.01;
      const tac=this.tactics(e.team);
      const strongUnit=['cruiser','tank','healer','wing','tower'].includes(e.kind);
      const claims=tac.fire!=='auto'?new Map():null;
      if(claims){
        for(const u of this.near(e,reach+180))if(u!==e&&u.team===e.team&&u.target&&dist(u,e)<=reach+180){
          claims.set(u.target,(claims.get(u.target)||0)+1);
        }
      }
      target=null;
      let best=Infinity;
      for(const other of this.near(e,reach+56)){
        if(this.allied(other.team,e.team)||(other.infection&&this.allied(other.infection.team,e.team)))continue;
        if(Math.abs(other.x-e.x)>reach+52||Math.abs(other.y-e.y)>reach+52)continue;
        const d=dist(e,other)-units[other.kind].r;
        if(d>reach||this.hidden(other,e.team))continue;
        if(leashOrigin&&dist(other,leashOrigin)>maxChase)continue;
        let score=d+(units[other.kind].damage?0:18);
        if(tac.prio==='strong'&&strongUnit){
          score-=(THREAT[other.kind]||0)*1.9;
        }
        if(tac.fire==='duel'){
          score+=(claims.get(other.id)||0)*165;
        }else if(tac.fire==='focus'){
          const cCount=claims.get(other.id)||0;
          score-=Math.min(4,cCount)*85;
          score+=(other.hp/Math.max(1,this.maxHP(other)))*28;
        }
        if(score<best){best=score;target=other;}
      }
      if((target?target.id:0)!==e.target){e.target=target?target.id:0;e.repath=0;}
    }
    if(target){
      if(!fixed&&e.order==='idle'&&!e.goal&&!e.returnPos)e.returnPos=point(e.x,e.y);
      if(dist(e,target)<=a.range+units[target.kind].r){
        if(e.cooldown<=0)this.shoot(e,target);
      }else if(!fixed&&(!e.returnPos||dist(e,e.returnPos)<=maxChase))this.walk(e,target,dt,a.range+units[target.kind].r-4);
    }else if(e.order==='patrol'&&e.patrol){
      const dest=e.patrol.toB?e.patrol.b:e.patrol.a;
      if(this.walk(e,dest,dt,10)){
        e.patrol.toB=!e.patrol.toB;
        e.goal=e.patrol.toB?e.patrol.b:e.patrol.a;
        e.trail=[];
      }
    }else if(e.goal&&this.walk(e,e.goal,dt,7))this.set(e,'idle');
    else if(!e.goal&&e.returnPos&&this.walk(e,e.returnPos,dt,10))delete e.returnPos;
  }
  separate(){
    const arr=this.all;
    const isPlanted=e=>Boolean(e.charge||e.constructing||e.dismantle||e.converting||e.order==='hold'||(!e.moving&&e.target));
    for(const a of arr){
      const s=units[a.kind];
      if(s.building||a.buried||a.inside||a.hp<=0)continue;
      const aWork=isBusyWorker(a);
      for(const b of this.near(a,s.r+34)){
        if(b.id<=a.id)continue;
        const t=units[b.kind];
        if(t.building||b.buried||b.inside||!!s.air!==!!t.air||a.team!==b.team&&(a.cloaked||b.cloaked))continue;
        const bWork=isBusyWorker(b);
        // Работающие дроны свободно разъезжаются друг с другом и не толкают свою армию.
        const softWorkers=a.team===b.team&&(aWork||bWork);
        if(softWorkers&&a.kind!==b.kind)continue;
        const r=softWorkers?(s.r+t.r)*.55:(s.r+t.r+1);
        if(Math.abs(a.x-b.x)>r||Math.abs(a.y-b.y)>r)continue;
        let dx=a.x-b.x, dy=(a.y-b.y)/YS, d=Math.hypot(dx,dy);
        if(d>=r)continue;
        if(d<.001){const ang=((a.id*1.7+b.id*2.3)%TAU);dx=Math.cos(ang)*.2;dy=Math.sin(ang)*.2;d=.2;}
        const nx=dx/d, ny=dy/d;
        // Расталкиваем строго друг от друга. Боковой сдвиг выбирает сам ходок в walk(), иначе пара крутится вечно.
        const push=(r-d)*(softWorkers?.14:.4);
        // Стоящий свободный юнит уступает дорогу движущемуся, а стреляющий/заряжающий остаётся на месте.
        let wa=.5, wb=.5;
        if(a.moving&&!b.moving){wa=isPlanted(b)?.85:.32; wb=1-wa;}
        else if(!a.moving&&b.moving){wb=isPlanted(a)?.85:.32; wa=1-wb;}
        for(const [e,w,k] of [[a,wa,1],[b,wb,-1]]){
          if(e.charge||w<=0)continue;
          const mx=k*nx*push*w,my=k*ny*push*YS*w;
          // У стены сдвигаемся вдоль неё: иначе зажатый юнит не поддаётся вовсе.
          for(const [sx,sy] of [[mx,my],[mx,0],[0,my]]){
            const p=point(clamp(e.x+sx,15,W-15),clamp(e.y+sy,15,H-15));
            if(!s.air&&this.nav.mask[gridIndex(p)])continue;
            e.x=p.x;e.y=p.y;break;
          }
        }
      }
    }
  }
  // Each bot uses the same economy, construction checks and unit orders as a human player.
  // Supports both solo opponent (team 1) and up to 3 independent bots in network FFA matches.
  botBuild(bt,kind,spots,at=basePos[bt]){
    if(this.check(bt,kind))return false;
    const worker=this.all.find(e=>e.team===bt&&e.kind==='drone'&&!e.illusion&&e.hp>0&&!e.cast&&!e.constructing&&!(e.fearUntil>this.s.time));
    if(!worker)return false;
    for(const [x,y] of spots){
      const p=basePoint(bt,x,y);
      p.x+=at.x-basePos[bt].x;p.y+=at.y-basePos[bt].y;
      if(!this.orderBuild(bt,worker,kind,p))return true;
    }
    // Запасной радиальный поиск (важно для позиции «Север» и тесных углов, где часть шаблонных точек у края карты).
    // Вокруг штаба всё занято: расширяем застройку от остальных своих зданий, ближние к штабу первыми.
    const anchors=[at,...this.buildings.filter(b=>b.team===bt&&!b.build&&!b.illusion&&b.hp>0&&dist(b,at)<520&&dist(b,at)>10)
      .sort((a,b)=>dist(a,at)-dist(b,at))];
    for(const from of anchors)for(const rad of [units[kind].r+62,112,142,180,214])for(let i=0;i<12;i++){
      const ang=(i+(rad%2)*.5)*TAU/12;
      const p=point(clamp(from.x+rad*Math.cos(ang),76,W-76),clamp(from.y+rad*YS*Math.sin(ang),76,H-76));
      if(!this.siteError(bt,kind,p,worker.id)&&!this.orderBuild(bt,worker,kind,p))return true;
    }
    return false;
  }
  botExpand(bt,brain,workers,base,bases=[base]){
    const t=this.s.time;
    if(!brain.site){
      const knownHQs=this.buildings.filter(b=>!this.allied(b.team,bt)&&b.kind==='hq'&&!b.illusion&&b.hp>0&&this.baseKnown(b,bt));
      const node=ore.filter(o=>!o.type&&this.oreRemaining(o.i)>600&&bases.every(b=>dist(o,b)>310)&&knownHQs.every(eh=>dist(o,base)<dist(o,eh))&&
        !this.nav.mask[gridIndex(o)]&&!lakeAt(o.x,o.y,35,'lava')).sort((a,b)=>dist(a,base)-dist(b,base))[0];
      const worker=node&&workers.find(e=>!e.repair&&!e.hypnosis&&ore[e.mine]?.type===0);
      if(!worker)return;
      this.gather(worker,node.i);
      brain.site={id:worker.id,node:node.i,until:t+38};
    }
    const site=brain.site,d=this.get(site.id),o=ore[site.node];
    if(!d||d.team!==bt||t>site.until||!o||d.mine!==site.node){
      if(d?.team===bt&&d.mine===site.node)this.set(d,'idle');
      delete brain.site;brain.expand=t+28;return;
    }
    if(dist(d,o)>124||this.check(bt,'hq'))return;
    for(const r of [96,122,149])for(let i=0;i<12;i++){
      const a=Math.atan2((base.y-o.y)/YS,base.x-o.x)+i*Math.PI/6;
      const p=point(o.x+r*Math.cos(a),o.y+r*YS*Math.sin(a));
      if(lakeAt(p.x,p.y,68,'lava'))continue;
      if(dist(d,p)<=150&&!this.build(bt,'hq',p,d.race)){
        delete brain.site;brain.expand=t+100;return;
      }
    }
  }
  // Оценка боевой силы юнита/турели с учётом текущего здоровья и щита.
  botPower(u){
    if(!u||u.hp<=0||u.illusion||u.build)return 0;
    const base={cruiser:6.2,healer:2.2,tank:2.5,wing:1.8,spy:1.0,scout:1.1,tower:2.4,escort:.45}[u.kind]||0;
    if(!base)return 0;
    const maxS=this.armor(u), hpFrac=(u.hp+(u.shield||0))/Math.max(1,this.maxHP(u)+maxS);
    return base*(.35+.65*clamp(hpFrac,0,1));
  }
  botWinChance(group,enemyPower){
    let ours=0;
    for(const u of group)ours+=this.botPower(u);
    if(ours<=0)return 0;
    return ours/Math.max(1,ours+Math.max(0,enemyPower));
  }
  // Список точек разведки карты (углы, кластеры руды и сетка открытых секторов) — без подглядывания за врагами!
  botSearchPoints(bt,home){
    const pts=[];
    const add=(x,y)=>{
      const p=point(clamp(Math.round(x),95,W-95),clamp(Math.round(y),85,H-85));
      if(dist(p,home)<270)return;
      if(blocked(p.x,p.y,26)||lakeAt(p.x,p.y,30))return;
      if(pts.some(q=>dist(q,p)<250))return;
      pts.push({x:p.x,y:p.y,key:Math.round(p.x/80)+','+Math.round(p.y/80)});
    };
    if(Array.isArray(defaultBasePos))for(const dp of defaultBasePos)add(dp.x,dp.y);
    for(const o of ore)add(o.x,o.y);
    const gx=area>=8?7:area>=4?6:5, gy=area>=8?5:area>=4?4:3;
    for(let iy=0;iy<gy;iy++)for(let ix=0;ix<gx;ix++){
      add(120+(W-240)*(ix+.5)/gx, 110+(H-220)*(iy+.5)/gy);
    }
    return pts;
  }
  // Честная разведпамять бота: обновляется ТОЛЬКО из реально видимых (seen) юнитов и зданий!
  botUpdateIntel(bt,brain,own,seen,knownHQs){
    const t=this.s.time;
    const intel=brain.intel||(brain.intel={});
    const aliveIds=new Set(knownHQs.map(h=>h.id));
    for(const k of Object.keys(intel))if(!aliveIds.has(Number(k)))delete intel[k];
    for(const hq of knownHQs){
      const rec=intel[hq.id]||(intel[hq.id]={team:hq.team,x:hq.x,y:hq.y,hpRatio:1,defPower:0,drones:3,hasNova:false,at:0});
      rec.x=hq.x;rec.y=hq.y;rec.team=hq.team;
      if(this.visible(hq,bt)){
        rec.hpRatio=hq.hp/Math.max(1,this.maxHP(hq));
        let def=0,dr=0,nova=false;
        for(const u of seen){
          if(u.team!==hq.team)continue;
          if(dist(u,hq)>440)continue;
          if(u.kind==='drone')dr++;
          else if(u.kind==='nova'&&!u.build)nova=true;
          else def+=this.botPower(u);
        }
        rec.defPower=def;rec.drones=dr;rec.hasNova=nova;rec.at=t;
      }else if(t-rec.at>45){
        // Устаревшие разведданные постепенно сглаживаются (бот не знает точного числа войск в тумане).
        rec.defPower*=.98;
      }
    }
    // Горячие зацепки: если заметили вражеское здание или отряд далеко от известных штабов — там может быть скрытая база!
    const hints=brain.hints=(brain.hints||[]).filter(h=>t-h.at<80&&knownHQs.every(hq=>dist(hq,h)>290));
    for(const u of seen){
      if(!isBuilding(u)&&u.kind!=='drone')continue;
      if(knownHQs.some(hq=>dist(hq,u)<310))continue;
      if(!hints.some(h=>dist(h,u)<200)){
        hints.push({x:u.x,y:u.y,team:u.team,at:t,bld:isBuilding(u)});
        if(hints.length>8)hints.shift();
      }
    }
    // Отмечаем реально посещённые сектора карты (свои и союзные юниты).
    const explored=brain.explored||(brain.explored={});
    const pts=this.botSearchPoints(bt,this.hq(bt)||point(W/2,H/2));
    const alliedUnits=this.all.filter(u=>this.allied(u.team,bt)&&u.hp>0&&!u.illusion);
    for(const p of pts){
      if(alliedUnits.some(u=>dist(u,p)<Math.max(175,stats(u.kind,u.race).vision*.85))){
        explored[p.key]=t;
      }
    }
    // Убираем зацепки, которые уже проверили вблизи и не нашли там штаба.
    brain.hints=hints.filter(h=>!alliedUnits.some(u=>dist(u,h)<145)||(seen.some(s=>isBuilding(s)&&dist(s,h)<160)));
  }
  botPickSearchPoint(bt,home,brain,fromPos,avoid=[]){
    const t=this.s.time;
    const hints=brain.hints||[];
    // 1) Приоритет — горячие зацепки (замеченные здания/дроны без известного штаба рядом).
    const hot=hints.filter(h=>avoid.every(a=>dist(a,h)>180))
      .sort((a,b)=>(Number(b.bld)-Number(a.bld))||(dist(fromPos,a)-dist(fromPos,b)))[0];
    if(hot)return point(hot.x,hot.y);
    const pts=this.botSearchPoints(bt,home);
    if(!pts.length)return point(W/2,H/2);
    const explored=brain.explored||{};
    // 2) Сначала ни разу не проверенные точки, затем самые давно проверявшиеся (чтобы находить новые 2-е базы!).
    let best=pts[0],bestScore=Infinity;
    for(const p of pts){
      const seenAt=explored[p.key]||0;
      const busy=avoid.some(a=>dist(a,p)<220)?1800:0;
      // Никогда не посещённые получают огромный приоритет (-10000); среди посещённых выбираем самые «старые».
      const ageScore=seenAt===0?-10000:-(t-seenAt)*18;
      const score=ageScore+dist(fromPos,p)*.45+busy;
      if(score<bestScore){bestScore=score;best=p;}
    }
    return point(best.x,best.y);
  }
  // Оценивает ТОЛЬКО реально обнаруженные вражеские штабы по честной разведпамяти (brain.intel).
  pickBotTarget(bt,l,home,army,knownHQs,brain){
    if(!knownHQs.length)return null;
    if(knownHQs.length===1)return knownHQs[0];
    const t=this.s.time;
    const keep=brain.focusHQ&&this.get(brain.focusHQ);
    if(keep&&keep.hp>0&&keep.kind==='hq'&&!this.allied(keep.team,bt)&&this.baseKnown(keep,bt)&&t<(brain.retargetAt||0))return keep;
    const intel=brain.intel||{};
    let best=knownHQs[0],bestScore=Infinity;
    for(const hq of knownHQs){
      const et=hq.team;
      const rec=intel[hq.id]||{hpRatio:1,defPower:0,drones:3,hasNova:false,at:0};
      const d=dist(home,hq);
      const teamKnownBases=knownHQs.filter(h=>h.team===et).length;
      const missing=1-(rec.hpRatio??1);
      // Меньше score = выгоднее цель! Только по реально разведанным данным!
      let score=d*.36 + (rec.defPower||0)*(l>=2?42:24);
      score-=missing*460;
      if(rec.at>0&&rec.drones<=2)score-=(3-rec.drones)*130;
      if(l>=1&&rec.hasNova)score-=240;
      if(l>=1&&teamKnownBases>1)score-=(teamKnownBases-1)*115;
      if(brain.lastHitBy&&brain.lastHitBy.team===et&&t-brain.lastHitBy.at<38)score-=170;
      if(keep&&keep.id===hq.id)score-=85;
      if(score<bestScore){bestScore=score;best=hq;}
    }
    brain.focusHQ=best.id;
    brain.retargetAt=t+(l>=2?14:20);
    return best;
  }
  // Ремонт и достройка зданий/тяжёлой техники Союза дронами бота (тратит реальные кристаллы, освобождает дрона при 100% ОЗ).
  botUnionMaintenance(bt,own,workers,money,danger){
    if(!workers.length||!money)return;
    const t=this.s.time;
    const unionDrones=workers.filter(d=>d.race===0&&d.hp>0&&!(d.fearUntil>t)&&!d.cast&&!d.converting);
    if(!unionDrones.length)return;
    // 1) Достройка прерванных зданий Союза, если строивший дрон погиб.
    const unfinished=own.filter(b=>isBuilding(b)&&b.unionBuild&&b.build>0&&!unionDrones.some(d=>d.constructing===b.id));
    for(const b of unfinished){
      const freeD=unionDrones.find(d=>!d.constructing&&!d.repair&&(unionDrones.length>1||danger));
      if(freeD)this.orderRepair(freeD,b,null);
    }
    // 2) Починка повреждённого штаба, ключевых зданий и тяжёлых машин рядом с базой (нужны реальные кристаллы >= 12).
    if(money[0]<12)return;
    const home=this.hq(bt);
    const damaged=own.filter(q=>{
      if(q.build||q.hp<=0||q.hp>=this.maxHP(q)-1)return false;
      if(isBuilding(q))return true;
      return (q.kind==='cruiser'||q.kind==='healer'||q.kind==='tank')&&home&&dist(q,home)<420;
    });
    if(!damaged.length)return;
    const prio=q=>{
      const ratio=q.hp/Math.max(1,this.maxHP(q));
      const baseW=q.kind==='hq'?0:q.kind==='nova'?1:q.kind==='tower'?2:q.kind==='factory'?3:q.kind==='lab'?4:q.kind==='relay'?5:6;
      return baseW*10+ratio*8;
    };
    damaged.sort((a,b)=>prio(a)-prio(b));
    const topTarget=damaged[0];
    const topHpRatio=topTarget.hp/Math.max(1,this.maxHP(topTarget));
    const activeRepairers=unionDrones.filter(d=>d.repair);
    // Оставляем хотя бы 1 дрона на добыче кристаллов, кроме критической ситуации когда штаб горит (<55% ОЗ) и кристаллы уже есть.
    const maxRepairers=(topTarget.kind==='hq'&&topHpRatio<.55&&money[0]>=30)?Math.min(2,unionDrones.length):
      Math.min(topTarget.kind==='hq'&&topHpRatio<.85?2:1,Math.max(0,unionDrones.length-1));
    if(activeRepairers.length>=maxRepairers){
      // Если штаб критически повреждён, перенаправляем ремонтника с второстепенного объекта на штаб.
      if(topTarget.kind==='hq'&&topHpRatio<.7&&!activeRepairers.some(d=>d.patient===topTarget.id)){
        this.orderRepair(activeRepairers[0],topTarget,null);
      }
      return;
    }
    const candidates=unionDrones.filter(d=>!d.repair&&!d.constructing)
      .sort((a,b)=>dist(a,topTarget)-dist(b,topTarget));
    const need=maxRepairers-activeRepairers.length;
    for(let i=0;i<Math.min(need,candidates.length);i++){
      this.orderRepair(candidates[i],topTarget,null);
    }
  }
  // Сколько дронов держать на станции: внутрь входит один, остальные успевают отвезти груз и вернуться.
  gasCrew(st){
    const h=this.hq(st.team,st);
    if(!h)return 1;
    const road=Math.max(0,dist(h,st)-74-units.gas.r-12)/units.drone.speed;
    return clamp(Math.ceil((GAS_TIME+2*road)/GAS_TIME),1,GAS_CREW);
  }
  // На что бот копит: следующая ступень исследования «Новы» или само орудие.
  botNovaPlan(bt,l,brain,own,army,danger){
    const t=this.s.time,tier=this.novaTier(bt);
    // Одинокий разведчик у ворот планов не отменяет: важен перевес нападающих.
    if(!l||danger&&brain.pressure>.55||t<(brain.novaAt||0)||army.length<[0,6,8,9][l])return null;
    if(this.novaCount(bt)<tier){
      if(own.some(d=>d.cast?.type==='buildSite'&&d.cast.kind==='nova'))return null;
      return {build:true,cost:units.nova.cost};
    }
    if(tier>=l||t<[0,250,170,130][l]+tier*[0,0,110,80][l])return null;
    if(!own.some(b=>b.kind==='lab'&&!b.build)||own.some(b=>b.study?.key==='nova'))return null;
    return {cost:NOVA_TIERS[tier].cost};
  }
  // Что качать в штабе: сначала отстающее, с поправкой на состав армии и на то, вязнут ли свои снаряды в чужой броне.
  botUpgradeOrder(bt,brain,army){
    const t=this.s.time,tech=this.s.tech[bt];
    const air=army.length?army.filter(u=>units[u.kind].air).length/army.length:.3;
    const novaSeen=Object.values(brain.intel||{}).some(r=>r.hasNova);
    const rank=key=>{
      let v=tech[key]||0;
      if(key==='groundD'||key==='groundA')v-=(1-air)*.9;
      if(key==='airD'||key==='airA')v-=air*.9;
      if(key==='baseA')v+=novaSeen?-.5:.25;
      if(brain.dull?.[key]>t-75)v-=1.1;
      return v;
    };
    return Object.keys(researchTypes).sort((a,b)=>rank(a)-rank(b));
  }
  // Удары «Новы»: выбираем цель, не палим в уже поражённую и не сжигаем свои штабы вторым залпом без нужды.
  botStrike(bt,l,brain,own,seen,knownHQs){
    const t=this.s.time,guns=own.filter(e=>!e.build&&(e.kind==='nova'&&!e.cooldown||e.kind==='hq'&&e.capturedNova));
    if(!guns.length)return;
    const worth={hq:100,nova:88,factory:46,lab:42,gas:36,tower:30,relay:26};
    const marks=seen.filter(b=>isBuilding(b)&&!b.illusion&&!this.s.strikes.some(q=>q.id===b.id)).map(b=>{
      const hit=this.blastDamage(b,b,bt),kill=hit>=b.hp;
      // Сильный выстрел по почти разрушенному зданию расточителен, если это не последний удар по штабу.
      const waste=kill&&b.kind!=='hq'&&b.hp<hit*.3?30:0;
      return {b,hit,kill,v:worth[b.kind]+(kill?b.kind==='hq'?160:45:0)+(1-b.hp/this.maxHP(b))*25-waste};
    }).sort((p,q)=>q.v-p.v);
    for(const gun of guns){
      const mark=marks.shift();
      if(!mark){
        // Орудие заряжено, а цели не видно: отправляем разведчика подсветить известный штаб.
        const hq=knownHQs.slice().sort((p,q)=>dist(gun,p)-dist(gun,q))[0];
        if(!hq||t<(brain.spotAt||0))return;
        const free=own.filter(u=>['spy','wing','scout'].includes(u.kind)&&!u.target&&!u.buried&&!(u.fearUntil>t)&&!u.parent);
        const eye=free.sort((p,q)=>Number(q.kind==='spy')-Number(p.kind==='spy')||Number(q.kind==='wing')-Number(p.kind==='wing')||dist(p,hq)-dist(q,hq))[0];
        if(!eye)return;
        const a=Math.atan2((eye.y-hq.y)/YS,eye.x-hq.x),r=stats(eye.kind,eye.race).vision-35;
        if(eye.kind==='spy'&&eye.energy>=45&&!eye.cloaked)this.cloak([eye],true);
        const post=point(clamp(hq.x+r*Math.cos(a),40,W-40),clamp(hq.y+r*Math.sin(a)*YS,40,H-40));
        this.set(eye,'move',units[eye.kind].air?post:this.nav.free(post,eye)||post);
        if(!brain.scouts.includes(eye.id))brain.scouts.push(eye.id);
        brain.spotAt=t+24;
        return;
      }
      if(gun.kind==='nova'&&this.willOverheat(bt)){
        // Перегрев снимет 20% урона «Новы» с каждого неостывшего штаба. Идём на это только ради решающего удара.
        const last=mark.b.kind==='hq'&&this.bases(mark.b.team).length===1;
        const sturdy=this.bases(bt).every(h=>h.hp>this.maxHP(h)*.5);
        if(!(mark.kill&&last)&&!(l>=3&&last&&sturdy&&mark.b.hp<=mark.hit*2))return;
      }
      this.launch(gun,mark.b);
    }
  }
  botEconomy(bt,l,brain,own,army,danger){
    const s=this.s,t=s.time;
    const bases=this.bases(bt),home=bases[0],workers=own.filter(e=>e.kind==='drone');
    if(!home||!s.stock[bt])return;
    // Деньги под уже заказанную стройку отложены: иначе дрон доедет, а платить нечем.
    const sites=workers.filter(d=>d.cast?.type==='buildSite').map(d=>d.cast.kind);
    const money=[0,1].map(i=>s.stock[bt][i]-sites.reduce((n,k)=>n+units[k].cost[i],0));
    const pay=(c,g=0)=>{money[0]-=c;money[1]-=g;};
    const ordered=k=>sites.filter(q=>q===k).length;
    const count=k=>own.filter(e=>e.kind===k).length+ordered(k);
    const factories=own.filter(e=>e.kind==='factory');
    const {used,cap}=this.supply(bt);
    // 1) Обслуживание/ремонт зданий Союза дронами бота.
    this.botUnionMaintenance(bt,own,workers,s.stock[bt],danger);
    // 2) Распределение свободных дронов: поддерживаем добычу кристаллов и газа (только при наличии готовой газовой станции).
    const readyGas=own.filter(b=>b.kind==='gas'&&!b.build&&!b.illusion&&Number.isInteger(b.gasNode)&&this.oreRemaining(b.gasNode)>0);
    const gasSeats=Math.min(readyGas.reduce((n,st)=>n+(l>1?this.gasCrew(st):Math.min(2,this.gasCrew(st))),0),Math.max(1,Math.floor((workers.length+1)/(money[0]>900?2:3))));
    const onGas=workers.filter(u=>u.order==='gather'&&ore[u.mine]?.type===1);
    // Лишний дрон в очереди у станции полезнее на кристаллах.
    if(onGas.length>gasSeats){
      const spare=onGas.find(d=>this.gasWaiting(d));
      if(spare)this.set(spare,'idle');
    }
    for(const d of workers){
      if(d.repair||d.goal||d.order==='gather'||d.cast||d.constructing||d.converting)continue;
      const gasMiners=workers.filter(u=>u!==d&&ore[u.mine]?.type===1).length;
      const wantGas=readyGas.length>0&&workers.length>=3&&gasMiners<gasSeats;
      const pool=ore.filter(o=>o.type===Number(wantGas)&&this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(bt,o.i)));
      const fallback=pool.length?pool:ore.filter(o=>this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(bt,o.i)));
      const nearest=fallback.sort((a,b)=>dist(a,d)+workers.filter(w=>w.mine===a.i).length*42-(dist(b,d)+workers.filter(w=>w.mine===b.i).length*42))[0];
      if(nearest)this.gather(d,nearest.i);
    }
    // 3) Дозаказ дронов ИДЁТ ПЕРВЫМ, чтобы при потере дронов бот восстанавливал экономику, а не сливал последние кристаллы.
    // Дрон Союза занят стройкой до конца, дрон Хитаров становится зданием: этим расам нужны запасные руки.
    const desiredDrones=[4,8,11,12][l]+2*(bases.length-1)+2*Math.max(0,readyGas.length-1)+(s.races[bt]===1?0:[0,1,3,3][l]);
    for(const b of bases){
      if(b.queue.length||workers.length+bases.filter(u=>u.queue.length).length>=desiredDrones)continue;
      const gasCnt=workers.filter(u=>ore[u.mine]?.type===1).length;
      const needGas=readyGas.length>0&&workers.length>=2&&gasCnt<gasSeats;
      const cost=o=>dist(b,o)+workers.filter(d=>d.mine===o.i).length*48;
      let node=ore.filter(o=>o.type===Number(needGas)&&this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(bt,o.i))&&dist(b,o)<260).sort((a,b2)=>cost(a)-cost(b2))[0];
      if(!node)node=ore.filter(o=>this.oreRemaining(o.i)>0&&(o.type===0||this.canHarvestGas(bt,o.i))&&dist(b,o)<320).sort((a,b2)=>cost(a)-cost(b2))[0];
      b.rally=node?{x:node.x,y:node.y,node:node.i}:null;
      if(!this.produce(b,'drone'))pay(...units.drone.cost);
    }
    // Если у бота выбили почти всех дронов — он резервирует кристаллы на новых рабочих (производство армии замедляется/встаёт!).
    const queuedDrones=bases.reduce((acc,b)=>acc+b.queue.filter(k=>k==='drone').length,0);
    const totalWorkers=workers.length+queuedDrones;
    const droneReserve=totalWorkers<2?100:totalWorkers<4?50:0;
    const spendable=()=>money[0]>=(danger?240:130)+droneReserve;
    // Постройка газовой станции на ближайшем свободном гейзере у своих баз (как в StarCraft).
    const gasStations=own.filter(b=>b.kind==='gas'&&!b.illusion&&this.oreRemaining(b.gasNode)>0);
    // Кристаллы копятся, а газа нет: ставим ещё станцию, пусть и подальше, но не ближе к врагу, чем к себе.
    const thirsty=l>0&&(!danger||brain.pressure<.4)&&money[0]>420&&money[1]<140&&t>100;
    const wantStations=Math.min([1,2,4,5][l],bases.length+(thirsty?1+Number(money[0]>1000):0));
    if(!ordered('gas')&&workers.length>=3&&gasStations.length<wantStations&&money[0]>=stats('gas',s.races[bt]).cost[0]+droneReserve){
      const known=this.buildings.filter(b=>!this.allied(b.team,bt)&&b.kind==='hq'&&!b.illusion&&b.hp>0&&this.baseKnown(b,bt));
      const road=o=>Math.min(...bases.map(b=>dist(o,b)));
      const freeGeyser=ore.filter(o=>o.type===1&&this.oreRemaining(o.i)>0&&!this.gasStationOn(o.i)&&!this.nav.mask[gridIndex(o)]&&
        road(o)<(thirsty?620:340)&&known.every(q=>dist(o,q)>road(o)+120)&&!(brain.lostGas?.[o.i]>t))
        .sort((a,b2)=>road(a)-road(b2))[0];
      if(freeGeyser){
        const builder=workers.find(d=>!d.repair&&!d.cast&&!d.constructing&&!d.converting&&!(d.fearUntil>t));
        if(builder&&!this.orderBuild(bt,builder,'gas',point(freeGeyser.x,freeGeyser.y))){sites.push('gas');pay(...units.gas.cost);}
      }
    }
    const placing=(k,spots,at=home)=>{
      const [c,g]=units[k].cost;
      if(money[0]<c||money[1]<g||!this.botBuild(bt,k,spots,at))return false;
      sites.push(k);pay(c,g);
      return true;
    };
    if(!factories.length&&!ordered('factory')&&money[0]>=stats('factory',s.races[bt]).cost[0]+(totalWorkers===0?50:0)){
      placing('factory',[[393,643],[375,820],[220,550],[456,520],[520,644]]);
    }
    const towers=own.filter(e=>e.kind==='tower'&&dist(e,home)<340);
    if(l&&towers.length+ordered('tower')<[1,2,3,t<65?3:4][l]&&(!towers.length||spendable())){
      placing('tower',[[456,710],[478,552],[350,575],[537,665],[266,551],[405,505],[561,606]]);
    }
    if(used+(l>=2?6:3)>cap&&cap<[32,40,56,64][l]&&!ordered('relay')&&!own.some(e=>e.kind==='relay'&&e.build)&&money[0]>=stats('relay',s.races[bt]).cost[0]+droneReserve){
      placing('relay',[[275,775],[370,765],[221,552],[310,852],[156,824],[422,853],[570,689],[120,760]]);
    }
    // Постройка расовой лаборатории (Лаборатория / Святилище / Эволютариум), чтобы бот честно открывал умения расы.
    if(!count('lab')&&factories.length&&t>[92,44,34,26][l]&&(spendable()||(l>=2&&money[0]>=220&&money[1]>=55))){
      placing('lab',[[235,555],[468,540],[330,835],[180,795],[510,695]]);
    }
    const labs=own.filter(e=>e.kind==='lab'&&!e.build&&!e.study);
    // Программа «Нова»: копим на ступень или орудие, не останавливая производство первой линии.
    let plan=this.botNovaPlan(bt,l,brain,own,army,danger);
    if(plan){
      brain.planAt=brain.planAt||t;
      if(money[0]>=plan.cost[0]+droneReserve&&money[1]>=plan.cost[1]){
        const done=plan.build?placing('nova',[[160,824],[230,854],[428,478],[385,829],[533,643]]):labs.length&&!this.labResearch(labs[0],'nova');
        if(done){if(!plan.build){labs.shift();pay(...plan.cost);}plan=null;brain.planAt=0;}
      }else if(t-brain.planAt>170){plan=null;brain.planAt=0;brain.novaAt=t+70;}   // Не выходит накопить: вернёмся позже.
    }else brain.planAt=0;
    const keep=plan?plan.cost:[0,0];
    const spare=(c,g=0)=>money[0]-c>=keep[0]*.8+droneReserve&&money[1]-g>=keep[1]*.8;
    if(labs.length&&spare(120)){
      const race=s.races[bt];
      const priority=race===0?['sk_fear','sk_cannon','sk_dismantle','sk_convert','sk_jam','sk_radar']:
        race===1?['sk_siphon','sk_pulse','sk_field','sk_hypno','sk_illusion','sk_radar']:
        ['sk_plunder','sk_blood','sk_infect','sk_burrow','sk_sense'];
      const list=LAB_TECHS[race]||[];
      const wish=[...priority.map(k=>list.find(it=>it.key===k)).filter(Boolean),...list.filter(it=>!priority.includes(it.key))];
      for(const lb of labs)for(const item of wish)if(spare(...item.cost)&&!this.labResearch(lb,item.key)){pay(...item.cost);break;}
    }
    if(l&&!plan&&factories.length+ordered('factory')<(l>=2&&money[0]>1100?3:2)&&t>[0,104,54,38][l]&&army.length>=5&&spendable()){
      placing('factory',[[379,836],[476,480],[195,839],[400,524],[536,650]]);
    }
    const richBase=l>=2&&count('hq')===2&&money[0]>=700&&t>210&&army.length>=8;
    if(l&&t>=(brain.expand||[0,155,99,78][l])&&(count('hq')===1||richBase||brain.site&&count('hq')<3)&&
       (brain.site||(!danger&&money[0]>=(s.area>1?130:305)&&workers.length>=6))){
      this.botExpand(bt,brain,workers,home,bases);
      if(brain.site&&!danger&&army.length>=9&&money[0]<300)return;
    }
    if(bases.length===2&&!ordered('tower')&&!own.some(b=>b.kind==='tower'&&dist(b,bases[1])<205)&&spendable())
      placing('tower',[[395,653],[305,595],[281,788],[168,659]],bases[1]);
    const readyForShip=l>=2&&t>115&&!danger&&!count('cruiser')&&army.length>=15&&
      !factories.some(b=>b.queue.includes('cruiser'))&&cap-used>=8;
    if(readyForShip&&money[0]<stats('cruiser',s.races[bt]).cost[0])return;
    const limit=[6,12,22,30][l];
    // Заводы не могут тратить резерв кристаллов, отложенный на восстановление убитых дронов.
    if(money[0]>droneReserve+(danger&&totalWorkers===0?0:25)){
      for(const f of factories){
        if(f.build||f.queue.length||(army.length>=limit&&!readyForShip))continue;
        let k=['tank','scout','tank','wing','tank','tank'][brain.cycle%6];
        if(l&&army.length>=4){
          if(!danger&&t>90&&count('cruiser')<Math.min(2,l)&&!factories.some(b=>b.queue.includes('cruiser'))&&!this.check(bt,'cruiser',f.race))k='cruiser';
          else if(l>=1&&!count('spy')&&t>42)k='spy';
          else if(army.length>=6&&!count('healer'))k='healer';
        }
        // Пока копим на «Нову», армию держим в строю, но газ и кристаллы зря не тратим.
        const core=army.length<[0,8,11,13][l];
        let unitCost=stats(k,f.race).cost;
        if(plan&&!spare(...unitCost)){
          if(!core)continue;
          k='scout';unitCost=stats(k,f.race).cost;
        }
        if(money[0]-unitCost[0]>=droneReserve&&money[1]>=unitCost[1]&&!this.produce(f,k)){
          brain.cycle++;pay(...unitCost);
        }else if((money[1]<unitCost[1]&&money[0]>200||money[1]<30||l===0||danger&&army.length<4)&&money[0]-stats('scout',f.race).cost[0]>=droneReserve&&!this.produce(f,'scout')){
          // На тяжёлую машину не хватает газа, зато кристаллы есть: не простаиваем.
          brain.cycle++;pay(...stats('scout',f.race).cost);
        }
      }
    }
    if(l&&army.length>=6&&t>=[Infinity,170,115,95][l]&&spare(GUARD.cost[0]+125,GUARD.cost[1])){
      const exposed=bases.find(b=>!b.guard&&!b.study);
      if(exposed&&!this.research(exposed,'guard'))pay(...GUARD.cost);
    }
    // С двумя орудиями залпы перегревают штабы: каждому нужно своё охлаждение.
    if(l&&this.novaCount(bt)>=2){
      const hot=bases.find(b=>!b.cooling&&!b.study);
      if(hot&&money[0]>=COOLING.cost[0]+droneReserve&&money[1]>=COOLING.cost[1]&&!this.research(hot,'cooling'))pay(...COOLING.cost);
    }
    if(l&&t>[0,66,32,25][l]&&army.length>=5&&spendable()){
      const keys=this.botUpgradeOrder(bt,brain,army);
      for(const b of bases)if(!b.study)for(const key of keys){
        const {cost}=this.researchInfo(bt,key);
        if(spare(...cost)&&!this.research(b,key)){pay(...cost);break;}
      }
    }
  }
  botTactics(bt,l,own,army,seen){
    const t=this.s.time;
    const ranks={cruiser:9,healer:7,tank:6,spy:5,wing:4,scout:3,drone:2};
    const threats=seen.filter(isArmy).sort((a,b)=>ranks[b.kind]-ranks[a.kind]);
    const enemyBuildings=seen.filter(b=>isBuilding(b)&&!this.allied(b.team,bt)&&b.hp>0);
    // Оперативный вызов ремонтных дронов Союза при обстреле штаба/базы (не дожидаясь тика экономики).
    const workers=own.filter(e=>e.kind==='drone');
    if(workers.some(w=>w.race===0))this.botUnionMaintenance(bt,own,workers,this.s.stock[bt],threats[0]);
    for(const e of own){
      if(e.build||e.parent||e.fearUntil>t)continue;
      // Механики поддержки трех рас (Робозилла Союза, Друид Люменов, Донор Хитар) — все требуют открытых в лаборатории умений!
      if(e.kind==='healer'&&!e.race){
        if(!this.fearLeft(e.team)&&this.hasSkill(bt,'fear',0)&&threats.filter(u=>dist(u,e)<285).length>=2)this.fear(e);
        if(!e.dismantle&&this.hasSkill(bt,'dismantle',0)&&!(e.skillCD>0)){
          const eb=enemyBuildings.find(b=>dist(e,b)<210);
          if(eb){this.orderDismantle(e,eb);continue;}
        }
        if(!e.repair&&!e.dismantle&&own.some(q=>q!==e&&q.hp<this.maxHP(q)&&!q.build&&dist(q,e)<175))this.support(e);
      }else if(e.kind==='healer'&&e.race===1){
        const injured=army.find(b=>b!==e&&b.hp<this.maxHP(b)*.78&&dist(b,e)<FIELD_RADIUS+40);
        if(injured&&this.hasSkill(bt,'field',1)){
          if(e.radar)this.radar(e);
          this.support(e);
        }else if(this.hasSkill(bt,'radar',1)&&(e.radar?e.energy<55:e.energy>=90&&threats.length)){
          this.radar(e);
        }
      }else if(e.kind==='healer'&&e.race===2){
        if(this.hasSkill(bt,'blood',2)&&!e.skillCD&&e.hp>95){
          // Донор Хитар переливает ОЗ не только армии, но и повреждённому штабу/зданиям Хитар!
          const woundedHQ=own.find(b=>b.kind==='hq'&&!b.build&&b.hp<this.maxHP(b)*.88&&dist(b,e)<360);
          const woundedUnit=army.find(b=>b!==e&&b.hp<this.maxHP(b)*.78&&dist(b,e)<260);
          const woundedBld=own.find(b=>isBuilding(b)&&!b.build&&b.hp<this.maxHP(b)*.75&&dist(b,e)<280);
          const patient=woundedHQ||woundedUnit||woundedBld;
          if(patient)this.orderSkill(e,'blood',patient);
        }
      }
      // Реактор Люменов: Импульс щита (восстанавливает щиты и войскам, и штабу/башням вокруг).
      if(e.kind==='relay'&&e.race===1&&!e.cooldown&&this.hasSkill(bt,'pulse',1)&&
         own.some(u=>this.armor(u)&&u.shield<this.armor(u)*.68&&dist(u,e)<=PULSE_RADIUS)){
        this.pulse(e);
      }
      // Крейсеры трёх рас: Титан Союза (Энергопушка + Радар), Ковчег Люменов (Перехватчики), Матка Хитар (Чутьё).
      if(e.kind==='cruiser'&&!e.race&&!e.charge){
        const victim=this.hasSkill(bt,'cannon',0)&&seen.find(q=>q.hp>=260&&dist(e,q)<=CANNON_RANGE);
        if(!e.radar&&e.energy>=100&&victim)this.cannon(e,victim);
        else if(this.hasSkill(bt,'radar',0)&&(e.radar&&e.energy<35||!e.radar&&e.energy>90&&!victim&&threats.length))this.radar(e);
      }
      if(e.kind==='cruiser'&&e.race===2&&this.hasSkill(bt,'sense',2)&&!(e.senseReady>t)&&
         (threats.some(u=>dist(e,u)<320)||t%42<2))this.sense(e);
      if(e.kind==='cruiser'&&e.race===1&&e.queue.length<2)this.produce(e,'escort');
      // Шпион Хитар: Закопаться при просадке ОЗ и выкопаться после регенерации.
      if(e.kind==='spy'&&e.race===2&&this.hasSkill(bt,'burrow',2)){
        if(!e.buried&&e.hp<this.maxHP(e)*.48&&threats.some(u=>dist(u,e)<190)){this.burrow([e],true);continue;}
        if(e.buried&&e.hp>=this.maxHP(e)*.92&&!threats.some(u=>dist(u,e)<120)){this.burrow([e],false);continue;}
      }
      // Активные способности шпионов (Помехи / Гипноз / Иллюзия / Заражение) и дрона Союза (Переделка) — только если изучены в лаборатории!
      if(!e.skillCD&&!e.buried&&((e.kind==='spy'&&e.energy>=40)||(e.kind==='drone'&&!e.race&&l>=1&&!e.repair&&!e.constructing))){
        const key=e.kind==='drone'?'convert':['jam','hypno','infect'][e.race];
        if(this.hasSkill(bt,key,e.race)){
          const pool=key==='jam'?seen.filter(b=>!this.allied(b.team,bt)&&(isArmy(b)||b.kind==='tower')):
            seen.filter(b=>!this.allied(b.team,bt)&&(b.kind==='drone'||b.kind==='scout'));
          // «Переделка» платная и отрывает дрона от работы: пускаем её в ход на танки или при свободных деньгах.
          const worth=key!=='convert'||this.s.stock[bt][0]>320&&this.s.stock[bt][1]>90;
          const q=worth&&pool.find(b=>!(b.jammedUntil>t)&&this.canAim(e,b,key)&&dist(e,b)<=skills[key].range+35);
          if(q)this.orderSkill(e,key,q);
          else if(e.kind==='spy'&&e.race===1&&!e.cast&&e.energy>=55&&this.hasSkill(bt,'illusion',1)&&threats.some(u=>dist(u,e)<240)){
            const model=own.find(u=>(u.kind==='cruiser'||u.kind==='tank')&&dist(u,e)<190);
            if(model)this.orderSkill(e,'illusion',model);
          }
        }
      }
      if(l>=2&&isArmy(e)&&!e.cloaked&&e.order!=='move'&&units[e.kind].damage&&!e.dismantle){
        const q=threats.find(b=>!this.allied(b.team,bt)&&!(b.infection&&this.allied(b.infection.team,bt))&&dist(e,b)<=stats(e.kind,e.race).range+units[b.kind].r);
        if(q&&q.id!==e.target)this.set(e,'focus',q,q.id);
      }
    }
  }
  thinkTeam(bt,l){
    const s=this.s,t=s.time;
    if(s.removed?.includes(bt))return;
    let brain;
    if(!s.players){
      if(t<(s.tacticsAt||0))return;
      s.tacticsAt=t+[1.6,1,.72,.5][l];
      brain=s.bot||(s.bot={cycle:0,march:[]});
    }else{
      const map=s.botsBrain||(s.botsBrain={});
      // Боты начинают не одновременно, но очередь у каждого матча своя: четвёртое место не обязано быть последним.
      const turn=(bt+(s.spawnSeed||0))%s.players;
      brain=map[bt]||(map[bt]={cycle:0,march:[],tacticsAt:0,ai:3+turn*.35,raid:[68,46,30,26][l]+turn*2.5,wave:0});
      if(t<brain.tacticsAt)return;
      brain.tacticsAt=t+[1.6,1,.72,.5][l];
    }
    const own=this.side(bt).filter(e=>e.hp>0&&!e.illusion),army=own.filter(e=>isArmy(e)&&!(e.fearUntil>t));
    const home=this.hq(bt);
    if(!home)return;
    // Честный туман войны для ботов: бот видит ТОЛЬКО уже обнаруженные им (или союзниками) вражеские базы!
    // Если враг построил новую 2-ю базу, бот её НЕ знает, пока снова не найдёт разведкой или отрядом!
    const knownHQs=this.buildings.filter(b=>!this.allied(b.team,bt)&&b.kind==='hq'&&!b.illusion&&!b.build&&b.hp>0&&this.baseKnown(b,bt));
    const seen=this.all.filter(u=>!this.allied(u.team,bt)&&u.hp>0&&this.visible(u,bt));
    this.botUpdateIntel(bt,brain,own,seen,knownHQs);
    const target=this.pickBotTarget(bt,l,home,army,knownHQs,brain);
    brain.scouts=brain.scouts||[];
    if(l){
      this.botTactics(bt,l,own,army,seen);
      this.botStrike(bt,l,brain,own,seen,knownHQs);
    }
    else{
      const workers=own.filter(e=>e.kind==='drone');
      if(workers.some(w=>w.race===0))this.botUnionMaintenance(bt,own,workers,s.stock[bt],null);
    }
    const bases=own.filter(isBuilding);
    const danger=l&&seen.find(u=>!this.allied(u.team,bt)&&!(u.infection&&this.allied(u.infection.team,bt))&&units[u.kind].damage&&bases.some(b=>dist(b,u)<300));
    let foe=0,mine=0;
    for(const u of seen)if(bases.some(b=>dist(b,u)<430))foe+=this.botPower(u);
    for(const u of own)mine+=this.botPower(u);
    brain.pressure=foe/Math.max(1,mine);
    const aiDue=s.players?brain.ai:s.ai;
    if(t>=aiDue){
      const nextAi=t+[22,5,3,2][l];
      if(s.players)brain.ai=nextAi;else s.ai=nextAi;
      this.botEconomy(bt,l,brain,own,army,danger);
    }
    // 1) Активная разведка карты (1–2 быстрых разведчика ищут врагов и скрытые 2-е базы в тумане войны).
    const maxScouts=knownHQs.length===0?[1,2,2,2][l]:[0,1,1,2][l];
    brain.scouts=(brain.scouts||[]).filter(id=>{
      const u=this.get(id);
      // Разведчик у базы во время атаки становится обычным защитником и не получает двух приказов сразу.
      return u&&u.team===bt&&u.hp>0&&!u.illusion&&!(danger&&dist(u,home)<620);
    });
    const scoutGoals=[];
    for(const sid of brain.scouts){
      const sc=this.get(sid);
      const nearThreat=seen.filter(u=>dist(sc,u)<220&&units[u.kind].damage);
      let threatPow=0;for(const u of nearThreat)threatPow+=this.botPower(u);
      // Если разведчик наткнулся на сильного врага — уходит в другой сектор, чтобы выжить и продолжить разведку.
      if(threatPow>this.botPower(sc)*1.35){
        // Уже отходим: не меняем решение каждые полсекунды, иначе разведчик топчется на месте.
        if(sc.order==='move'&&sc.goal&&t<(sc.fleeUntil||0)&&dist(sc,sc.goal)>50){scoutGoals.push(sc.goal);continue;}
        sc.fleeUntil=t+5;
        if(sc.kind==='spy'&&sc.energy>=35&&!sc.cloaked)this.cloak([sc],true);
        const nextPt=this.botPickSearchPoint(bt,home,brain,sc,scoutGoals.concat([point(sc.x,sc.y)]));
        this.set(sc,'move',nextPt);
        scoutGoals.push(nextPt);
        continue;
      }
      if(!sc.goal||dist(sc,sc.goal)<55){
        const nextPt=this.botPickSearchPoint(bt,home,brain,sc,scoutGoals);
        if(sc.kind==='spy'&&sc.energy>=45&&!sc.cloaked)this.cloak([sc],true);
        this.set(sc,'move',nextPt);
        scoutGoals.push(nextPt);
      }else{
        scoutGoals.push(sc.goal);
      }
    }
    const scoutStart=[18,9,7,5][l];
    if(!danger&&t>=scoutStart&&brain.scouts.length<maxScouts&&t>=(brain.probeAt||0)){
      const pickScout=army.find(u=>(u.kind==='wing'||u.kind==='scout'||u.kind==='spy')&&!u.target&&
        !brain.scouts.includes(u.id)&&!brain.march.includes(u.id)&&!(brain.recon||[]).includes(u.id));
      if(pickScout){
        const dest=this.botPickSearchPoint(bt,home,brain,pickScout,scoutGoals);
        if(pickScout.kind==='spy'&&pickScout.energy>=45)this.cloak([pickScout],true);
        this.set(pickScout,'move',dest);
        brain.scouts.push(pickScout.id);
        brain.probeAt=t+(knownHQs.length===0?6:[35,28,20,14][l]);
      }
    }
    const scoutSet=new Set(brain.scouts);
    if(danger){
      const rally=this.hq(bt,danger);
      const local=army.filter(e=>dist(e,rally)<500);
      const defenders=local.length<seen.filter(isArmy).length?army:local;
      const p=point((danger.x+rally.x)/2,(danger.y+rally.y)/2);
      // Лекаря за работой и разведчиков в пути не дёргаем.
      const support=defenders.filter(e=>!e.target&&!e.cast&&!e.repair&&!e.dismantle&&!(e.fieldUntil>t)&&!brain.scouts.includes(e.id)&&
        dist(e,p)>95&&(!e.goal||dist(e.goal,p)>115));
      if(support.length)this.command(support,'advance',p);
      brain.march=brain.march.filter(id=>!defenders.some(e=>e.id===id));
      brain.recon=(brain.recon||[]).filter(id=>!defenders.some(e=>e.id===id));
      brain.safeAt=t+6;
    }else if(t>=(brain.safeAt||0)){
      const minWin=[.38,.44,.48,.50][l];
      const limit=[6,12,19,24][l];
      // 2) Сопровождение ударных групп (brain.march) и поисковых армий (brain.recon) с оценкой шанса победы!
      const reconGroup=army.filter(e=>(brain.recon||[]).includes(e.id));
      brain.recon=reconGroup.map(e=>e.id);
      if(reconGroup.length){
        let rx=0,ry=0;for(const u of reconGroup){rx+=u.x;ry+=u.y;}rx/=reconGroup.length;ry/=reconGroup.length;
        const centerR=point(rx,ry);
        // Проверяем, нашла ли поисковая армия вражескую базу поблизости!
        const spottedHQ=knownHQs.find(hq=>dist(hq,centerR)<480)||target;
        if(spottedHQ&&dist(spottedHQ,centerR)<520){
          let visEnemyPow=0;
          for(const u of seen)if(dist(u,spottedHQ)<460||dist(u,centerR)<360)visEnemyPow+=this.botPower(u);
          const knownDef=Math.max(visEnemyPow,brain.intel?.[spottedHQ.id]?.defPower||0);
          const winCh=this.botWinChance(reconGroup,knownDef);
          if(winCh>=minWin||army.length>=limit-2){
            // Шансы на победу хорошие — поисковая армия сразу переходит в штурм найденной базы!
            for(const u of reconGroup)u.raidHQ=spottedHQ.id;
            this.command(reconGroup,'advance',spottedHQ);
            brain.march=brain.march.concat(reconGroup.map(e=>e.id));
            brain.recon=[];
            this.notify('Замечен вражеский отряд','alarm',spottedHQ.team);
          }else{
            // Вражеская оборона слишком сильна — отступаем на базу за подкреплением!
            this.command(reconGroup,'move',home);
            brain.recon=[];
          }
        }else{
          // Если все базы ещё не найдены — поисковая армия переходит от сектора к сектору.
          const idleRecon=reconGroup.filter(e=>!e.goal&&!e.target);
          if(idleRecon.length>=Math.ceil(reconGroup.length*.6)){
            const nextPt=spottedHQ&&this.botWinChance(reconGroup,brain.intel?.[spottedHQ.id]?.defPower||0)>=minWin
              ?spottedHQ:this.botPickSearchPoint(bt,home,brain,centerR,scoutGoals);
            this.command(reconGroup,'advance',nextPt);
          }
        }
      }
      const marching=army.filter(e=>brain.march.includes(e.id));
      brain.march=marching.map(e=>e.id);
      if(marching.length){
        let mx=0,my=0;for(const u of marching){mx+=u.x;my+=u.y;}mx/=marching.length;my/=marching.length;
        const centerM=point(mx,my);
        const nearEnemies=seen.filter(u=>dist(u,centerM)<360&&units[u.kind].damage);
        let nearPow=0;for(const u of nearEnemies)nearPow+=this.botPower(u);
        // Если штурмовой отряд сильно уступает встреченным силам врага — отводит остатки для перегруппировки.
        if(nearPow>0&&this.botWinChance(marching,nearPow)<minWin*.72&&marching.length<army.length){
          this.command(marching,'move',home);
          brain.march=[];
        }else{
          for(const e of marching){
            const goalHQ=(e.raidHQ&&this.get(e.raidHQ))||target;
            const validGoal=(goalHQ&&goalHQ.hp>0&&!this.allied(goalHQ.team,bt)&&this.baseKnown(goalHQ,bt))?goalHQ:target;
            if(!e.goal&&!e.target){
              if(validGoal&&dist(e,validGoal)>100)this.set(e,'advance',validGoal);
              else if(!validGoal){
                // Старая база уничтожена, а скрытая 2-я база ещё не найдена — переходим в режим поиска!
                const nextPt=this.botPickSearchPoint(bt,home,brain,e,scoutGoals);
                this.set(e,'advance',nextPt);
              }
            }
          }
        }
      }
      const raidDue=s.players?brain.raid:s.raid;
      const waveNum=s.players?brain.wave:s.wave;
      if(t>=raidDue){
        const fresh=army.filter(e=>!scoutSet.has(e.id)&&!brain.march.includes(e.id)&&!(brain.recon||[]).includes(e.id)&&dist(e,this.hq(bt,e))<520);
        const reserve=[1,3,4,5][l],size=Math.min([2,5,7,9][l]+Math.floor(waveNum/2),fresh.length-reserve);
        if(size>=[1,3,4,5][l]){
          fresh.sort((a,b)=>Number(b.kind==='cruiser')-Number(a.kind==='cruiser'));
          const group=fresh.slice(0,size);
          if(knownHQs.length>0){
            brain.retargetAt=0;
            const strikeTarget=this.pickBotTarget(bt,l,home,army,knownHQs,brain)||target;
            const estDef=brain.intel?.[strikeTarget.id]?.defPower||0;
            const winCh=this.botWinChance(group,estDef);
            // Если шанс победы низкий и ещё есть куда копить армию — копим силы, вместо слива об оборону.
            if(winCh<minWin-.05&&army.length<limit-2){
              if(s.players)brain.raid=t+7;else s.raid=t+7;
            }else{
              const altHQs=knownHQs.filter(h=>h.team!==strikeTarget.team);
              if(l>=2&&altHQs.length&&group.length>=7){
                const raiders=group.filter(u=>u.kind==='wing'||u.kind==='scout').slice(0,2);
                const mainForce=group.filter(u=>!raiders.includes(u));
                const secondHQ=altHQs.sort((a,b)=>dist(home,a)-dist(home,b))[0];
                for(const u of mainForce)u.raidHQ=strikeTarget.id;
                for(const u of raiders)u.raidHQ=secondHQ.id;
                if(mainForce.length)this.command(mainForce,'advance',strikeTarget);
                if(raiders.length){
                  this.command(raiders,'advance',secondHQ);
                  this.notify('Замечен вражеский отряд','alarm',secondHQ.team);
                }
              }else{
                for(const u of group)u.raidHQ=strikeTarget.id;
                this.command(group,'advance',strikeTarget);
              }
              for(const e of group)if(e.kind==='spy'&&e.energy>=60)this.cloak([e],true);
              brain.march=brain.march.concat(group.map(e=>e.id));
              this.notify('Замечен вражеский отряд','alarm',strikeTarget.team);
              const nextRaid=t+[64,44,33,25][l];
              if(s.players){brain.raid=nextRaid;brain.wave++;}
              else{s.raid=nextRaid;s.wave++;}
            }
          }else{
            // Ни одна база врага ещё не обнаружена (старт игры или осталась скрытая 2-я база):
            // отправляем боевой поисковый отряд прочёсывать неизведанные сектора карты!
            const searchPt=this.botPickSearchPoint(bt,home,brain,home,scoutGoals);
            this.command(group,'advance',searchPt);
            for(const e of group)if(e.kind==='spy'&&e.energy>=60)this.cloak([e],true);
            brain.recon=(brain.recon||[]).concat(group.map(e=>e.id));
            const nextRaid=t+[50,36,28,22][l];
            if(s.players){brain.raid=nextRaid;brain.wave++;}
            else{s.raid=nextRaid;s.wave++;}
          }
        }else if(s.players)brain.raid=t+4;
        else s.raid=t+4;
      }
    }
    // Уклоняемся только от чужих ударов: своя «Нова» союзников не задевает.
    if(l>=2)for(const strike of s.strikes)if(!this.allied(strike.team,bt))for(const u of own){
      if(isBuilding(u)||u.parent||dist(u,strike)>NOVA_RADIUS+6)continue;
      const angle=Math.atan2((u.y-strike.y)/YS,u.x-strike.x);
      if(u.order!=='move'||!u.goal||dist(strike,u.goal)<NOVA_RADIUS){
        const safe=point(clamp(strike.x+164*Math.cos(angle),28,W-28),clamp(strike.y+164*YS*Math.sin(angle),28,H-28));
        this.set(u,'move',safe);
      }
    }
  }
  think(){
    const s=this.s;
    if(!s.players){
      this.thinkTeam(1,s.level);
      return;
    }
    if(s.bots){
      for(const [k,lv] of Object.entries(s.bots)){
        this.thinkTeam(Number(k),lv);
      }
    }
  }
  step(dt=STEP){
    for(const f of this.effects)f.t+=dt;
    if(this.effects.length)this.effects=this.effects.filter(f=>f.t<f.life);
    if(this.s.result)return;
    this.alarm=Math.max(0,this.alarm-dt);
    this.s.time+=dt;
    this.buildGrid();
    this.tidyStations();
    this.installGuards(dt);
    if(Math.floor(this.s.time*5)!==Math.floor((this.s.time-dt)*5))this.discoverBases();
    this.resolveStrikes();
    if(this.s.result){this.removeDead();return;}
    if((!this.s.players||this.s.bots)&&!this.s.creative?.pauseAI)this.think();
    if(Math.floor(this.s.time*1.25)!==Math.floor((this.s.time-dt)*1.25)){
      const count=this.s.players||2;
      for(let ti=0;ti<count;ti++){
        if(this.s.removed?.includes(ti))continue;
        const isBot=this.s.players?(this.s.bots?.[ti]!==undefined):(ti===1);
        if(!isBot&&this.tactics(ti).autoMine)this.autoAssignDrones(ti);
      }
    }
    let dead=false;
    for(const e of this.all){
      if(e.hp<=0){dead=true;continue;}
      e.moving=false; e.cooldown=e.cooldown<=dt+1e-7?0:e.cooldown-dt;e.repath-=dt;
      const a=stats(e.kind,e.race);
      if(e.build){
        if(e.unionBuild){
          const builder=this.get(e.builder);
          if(!builder||builder.hp<=0||builder.constructing!==e.id){continue;}
        }
        const fullHP=this.maxHP(e);
        e.hp=Math.min(fullHP,e.hp+Math.min(dt,e.build)*fullHP*.75/a.time);
        e.build=e.build<=dt+1e-7?0:e.build-dt;
        if(!e.build){
          if(e.unionBuild){
            const builder=this.get(e.builder);
            if(builder&&builder.constructing===e.id){
              delete builder.constructing;
              if(e.kind==='gas'&&Number.isInteger(e.gasNode)&&this.oreRemaining(e.gasNode)>0)this.gather(builder,e.gasNode);
              else this.set(builder,'idle');
            }
            delete e.unionBuild;delete e.builder;
          }
          if(!e.team||this.s.players)this.notify(this.name(e.kind,e.team,e.race)+' готов','ready',e.team);
        }
        continue;
      }
      if(e.illusion){
        if(this.s.time+1e-7>=e.until)e.hp=0;
        else if(e.fearUntil&&this.flee(e,dt))continue;
        else if(!a.building&&e.goal&&this.walk(e,e.goal,dt,5))this.set(e,'idle');
        continue;
      }
      if(a.building){
        this.work(e,dt);
        if(e.study&&e.study.key!=='guard'&&(e.study.remaining-=dt)<=1e-7){
          const key=e.study.key, tech=this.s.tech[e.team];
          if(key==='cooling'){
            delete e.study;e.cooling=true;
            this.notify(COOLING.name+' установлено · этот штаб остывает втрое быстрее','ready',e.team);
          }else if(key==='nova'){
            tech.nova=Math.min(NOVA_TIERS.length,(tech.nova||0)+1);delete e.study;
            this.notify(NOVA_TIERS[tech.nova-1].name+' изучена · можно держать орудий: '+tech.nova,'ready',e.team);
          }else if(key.startsWith('sk_')){
            const sName=e.study.name||key.slice(3);
            tech[key]=1;delete e.study;
            this.notify('Умение открыто · '+sName,'ready',e.team);
          }else{
            tech[key]=(tech[key]||0)+1;delete e.study;
            this.notify(researchTypes[key]+' · ур. '+tech[key],'ready',e.team);
          }
        }
      }else{
        if(!a.air&&!e.inside&&lakeAt(e.x,e.y,30,'lava')){
          this.hit(e,6*dt*this.reduction(e));
          if(e.hp<=0){this.destroy(e,e);continue;}
        }
        this.maintain(e,dt);if(e.hp<=0)continue;
        this.sustain(e,dt);
        if(e.fearUntil&&this.flee(e,dt))continue;
        this.stepAside(e,dt);
        if(e.kind==='cruiser')this.hangar(e,dt);
      }
      if(e.parent)this.escort(e,dt);
      else if(e.constructing){
        const b=this.get(e.constructing);
        if(!b||b.hp<=0||!b.build){delete e.constructing;this.set(e,'idle');}
        else{
          const ang=this.s.time*1.35+e.id*.7,rad=units[b.kind].r+14;
          const dest=point(clamp(b.x+rad*Math.cos(ang),20,W-20),clamp(b.y+rad*YS*Math.sin(ang),20,H-20));
          if(e.repath<=0)e.repath=.25;
          this.walk(e,dest,dt,4);
          e.dir=heading(e,b);
          if(Math.floor(this.s.time*5)%2===0&&Math.random()<.18)this.emit('spark',point(b.x+(e.x-b.x)*.45,b.y+(e.y-b.y)*.45-10),{heavy:false,seed:e.id},.18);
        }
      }
      else if(e.converting||e.dismantle){}
      else if(e.cast)this.stepCast(e,dt);
      else if(a.damage)this.fight(e,dt);
      else if(!a.building){
        if(e.repair)this.repairOne(e,dt);
        else if(e.kind==='drone'&&e.order==='gather')this.mine(e,dt);
        else if(e.order==='guard')this.stepGuard(e,dt);
        else if(e.order==='patrol'&&e.patrol){
          const dest=e.patrol.toB?e.patrol.b:e.patrol.a;
          if(this.walk(e,dest,dt,10)){
            e.patrol.toB=!e.patrol.toB;
            e.goal=e.patrol.toB?e.patrol.b:e.patrol.a;
            e.trail=[];
          }
        }
        else if(e.goal&&this.walk(e,e.goal,dt,4))this.set(e,'idle');
      }
      if(this.s.result)break;
    }
    this.separate();
    if(dead||this.all.some(e=>e.hp<=0))this.removeDead();
  }
}

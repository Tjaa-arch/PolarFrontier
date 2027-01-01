'use strict';
// The native apps provide a TCP transport: directly in a LAN or through a relay server on the
// internet (see online.js). Only the room owner runs the simulation.
const bridge=window.PolarLAN;
const PAINT=['#65c3ff','#ff756b','#eb9aff','#ffcb57'], TEAM=['Синие','Красные','Фиолетовые','Жёлтые'];
const ALLY_COLS=['#58eeff','#ff756b','#70f7a4','#ffca65'];
const spectating=()=>game.s.players&&game.s.removed.includes(me);
const enemyBases=()=>game.buildings.filter(b=>!game.allied(b.team,me)&&b.kind==='hq'&&!b.illusion&&!b.build&&b.hp>0);
const knownEnemyBases=()=>enemyBases().filter(b=>game.baseKnown(b,me));
function objective(){
  const bases=knownEnemyBases();
  return bases.find(b=>b.id===lan.target)||bases[0]||null;
}
function cycleObjective(){
  const bases=knownEnemyBases();
  if(!bases.length){warn('База врага ещё не найдена — разведайте карту');return;}
  const index=bases.indexOf(objective());
  const b=bases[(index+1)%bases.length];
  lan.target=b.id;centerOn(b);
  if(bases.length>1)toast('Цель штурма · '+TEAM[b.team]+' · '+(bases.indexOf(b)+1)+'/'+bases.length,PAINT[b.team]);
}
function assault(){
  const bases=knownEnemyBases();
  if(!bases.length){warn('База врага ещё не найдена — разведайте карту');return;}
  if(bases.length===1){send(view(),'advance',bases[0]);return;}
  assaultPage=0;banner=null;setMode('assaultList');
}

// No client-supplied team, price, damage, production time or resource totals are accepted.
function applyOrder(t,o){
  const err='Приказ недоступен';
  if(o?.cmd==='tactics'&&o.tactics&&typeof o.tactics==='object'){
    return game.setTactics(t,o.tactics);
  }
  if(game.s.paused)return 'Игра на паузе';
  if(!o||game.s.result||!game.hq(t)||!Array.isArray(o.ids)||o.ids.length<1||o.ids.length>128)return err;
  const rawGroup=Array.from(new Set(o.ids)).map(id=>game.get(id)).filter(b=>b&&b.team===t&&b.hp>0);
  const group=rawGroup.filter(b=>!(b.fearUntil>game.s.time));
  if(!group.length&&rawGroup.length)return 'Юниты в панике';
  const e=group[0];
  const p=o.p&&Number.isFinite(o.p.x)&&Number.isFinite(o.p.y)?point(clamp(o.p.x,0,W),clamp(o.p.y,0,H)):null;
  if(!e||(group.length===1&&(e.build||e.parent)))return err;
  if(group.some(u=>u.illusion)&&!['move','hold','advance','focus','patrol'].includes(o.cmd))return err;
  if(o.cmd==='burrow'&&typeof o.on==='boolean')return game.burrow(group,o.on);
  const placed=Boolean(p);
  const pointOrNull=placed?point(p.x,p.y):null;
  if(group.every(u=>u.buried)&&!(o.cmd==='skill'&&o.skill==='infect'))return 'Сначала выйдите на поверхность';
  if(group.length===1&&e.charge&&o.cmd!=='move'&&o.cmd!=='hold')return 'Идёт зарядка энергопушки';
  if(o.cmd==='sense')return game.sense(e);
  if(o.cmd==='radar')return game.radar(e);
  if(o.cmd==='cannon')return game.orderCannon(e,game.get(o.enemy),pointOrNull);
  if(o.cmd==='fear')return game.fear(e);
  if(o.cmd==='skill'&&typeof o.skill==='string')return game.orderSkill(e,o.skill,game.get(o.enemy),pointOrNull);
  if(o.cmd==='dismantle')return game.orderDismantle(e,game.get(o.enemy),pointOrNull);
  if(o.cmd==='support')return game.orderSupport(e,game.get(o.enemy),pointOrNull);
  if(o.cmd==='repairTarget')return game.orderRepair(e,game.get(o.enemy),pointOrNull);
  if(o.cmd==='research'&&typeof o.key==='string')return game.research(e,o.key);
  if(o.cmd==='labResearch'&&typeof o.key==='string')return game.labResearch(e,o.key);
  if(o.cmd==='produce')return game.produce(e,o.kind);
  if(o.cmd==='cancel'){game.cancel(e);return '';}
  if(o.cmd==='rally'&&placed)return game.setRally(e,p,o.node);
  if(o.cmd==='cloak'&&typeof o.on==='boolean')return game.cloak(group,o.on);
  if(o.cmd==='pulse')return game.pulse(e);
  if(o.cmd==='launch')return game.launch(e,game.get(o.enemy));
  if(o.cmd==='build'&&placed&&(isBuilding(e)||e.kind==='drone')&&['tower','factory','relay','hq','lab','nova','gas'].includes(o.kind)){
    return game.orderBuild(t,e,o.kind,point(p.x,p.y));
  }
  if(o.cmd==='mine'&&e.kind==='drone'&&Number.isInteger(o.node)&&ore[o.node]){
    return game.gather(e,o.node)||'';
  }
  if(o.cmd==='idle'&&e.kind==='drone'){game.set(e,'idle');return '';}
  if(o.cmd==='clearGuard'){return game.clearGuard(group);}
  if(o.cmd==='guard'){return game.orderGuard(group,game.get(o.enemy),pointOrNull);}
  const movers=group.filter(b=>!isBuilding(b)&&!b.build&&!b.parent);
  if(!movers.length)return err;
  if(o.cmd==='hold'){game.command(movers,'hold');return '';}
  if(!placed||!['advance','move','focus','patrol'].includes(o.cmd))return err;
  const other=game.get(o.enemy);
  if(o.cmd==='focus'&&(!other||game.allied(other.team,t)||!game.visible(other,t)))return 'Цель пропала из вида';
  game.command(movers,o.cmd,p,o.cmd==='focus'?other.id:0);return '';
}
function issue(cmd,group,values={}){
  if(game.s.paused&&cmd!=='tactics')return 'Игра на паузе';
  const order={cmd,ids:group.map(b=>b.id),...values};
  if(lan.playing&&me!==0){
    if(cmd==='build'){
      const problem=game.check(me,values.kind,group[0].race)||game.previewPlace(me,values.kind,values.p);
      if(problem)return problem;
    }
    // Мгновенный локальный отклик на клиенте (разворот и вектор движения до прихода следующего снимка хоста).
    if(['move','advance','focus','patrol'].includes(cmd)&&values.p){
      for(const u of group){
        if(u&&u.team===me&&!isBuilding(u)&&!u.build&&!u.buried){
          u.dir=heading(u,values.p);
          u.moving=true;
        }
      }
    }else if(cmd==='hold'){
      for(const u of group)if(u&&u.team===me&&!isBuilding(u))u.moving=false;
    }
    lan.send(0,{op:'order',order});
    return '';
  }
  return applyOrder(me,order);
}

const lan={
  active:false,playing:false,online:false,copied:0,role:'',ip:'',error:'',slots:[],seats:[],backup:null,target:-1,posMenu:-1,mapMenu:false,randomBases:false,
  choice:0,area:1,ore:[4000,2000],startRes:[380,95],races:{},peer:0,lastSync:0,received:0,syncSpan:.065,latest:0,sequence:0,pingMs:0,pingAt:0,pingByPeer:{},
  send(id,msg){bridge.send(id,JSON.stringify(msg));},
  screen(name){modal=name;this.posMenu=-1;this.mapMenu=false;lastView='';clearMode();banner=null;},
  makeSeats(hostRace=0){
    return [
      {type:'human',id:0,race:validRace(hostRace)?hostRace:0,level:1,ally:0,pos:0},
      {type:'empty',id:-1,race:(hostRace+1)%3,level:1,ally:1,pos:1},
      {type:'empty',id:-1,race:(hostRace+2)%3,level:1,ally:2,pos:2},
      {type:'empty',id:-1,race:validRace(hostRace)?hostRace:0,level:2,ally:3,pos:3}
    ];
  },
  activeSeats(){
    return this.seats.filter(s=>s&&(s.type==='human'||s.type==='bot'));
  },
  normalizePositions(){
    const list=this.activeSeats();
    const n=list.length;
    if(!n)return;
    const used=new Set();
    for(const s of list){
      if(Number.isInteger(s.pos)&&s.pos>=0&&s.pos<n&&!used.has(s.pos))used.add(s.pos);
      else s.pos=-1;
    }
    for(const s of list)if(s.pos<0){
      for(let p=0;p<n;p++)if(!used.has(p)){s.pos=p;used.add(p);break;}
    }
  },
  setPos(seat,targetPos){
    const list=this.activeSeats();
    const n=list.length;
    if(n<2||!list.includes(seat)||!Number.isInteger(targetPos)||targetPos<0||targetPos>=n)return;
    this.normalizePositions();
    if(seat.pos===targetPos)return;
    const other=list.find(s=>s!==seat&&s.pos===targetPos);
    if(other)other.pos=seat.pos;
    seat.pos=targetPos;
  },
  cyclePos(seat){
    const list=this.activeSeats();
    if(list.length<2||!list.includes(seat))return;
    this.normalizePositions();
    this.setPos(seat,(seat.pos+1)%list.length);
  },
  enter(){
    if(!bridge)return;
    save();
    this.previous=modal;this.choice=game.s.races[me];this.area=game.s.area;
    this.ore=(game.s.oreCaps||DEFAULT_ORE).slice();
    this.startRes=(game.s.startRes||DEFAULT_START).slice();
    this.error='';this.screen('lan');
  },
  host(online=false){
    this.active=true;this.online=online;this.error='';this.role='host';this.ip='';this.slots=[0];this.peer=0;
    this.races={0:this.choice};this.seats=this.makeSeats(this.choice);
    this.screen('lobby');if(!online)bridge.host();
  },
  hostOnline(address,key){
    this.host(true);bridge.hostOnline(address,key);
  },
  joinOnline(address,code){
    this.active=true;this.online=true;this.error='';this.role='client';
    this.slots=[];this.races={};this.seats=[];
    this.ip=address+'/'+code;
    this.screen('connecting');bridge.joinOnline(address,code);
  },
  join(){
    this.ip='';this.error='';this.screen('join');
  },
  connect(){
    const parts=this.ip.split('.');
    if(parts.length!==4||parts.some(s=>!/^\d{1,3}$/.test(s)||Number(s)>255)){
      this.error='Проверьте адрес комнаты';lastView='';return;
    }
    this.ip=parts.map(Number).join('.');
    this.active=true;this.online=false;this.error='';this.role='client';this.slots=[];this.races={};this.seats=[];
    this.screen('connecting');bridge.join(this.ip);
  },
  leave(reason=''){
    if(this.active)bridge.close();
    this.active=false;this.playing=false;this.role='';this.ip='';this.slots=[];this.seats=[];this.target=-1;
    if(game?.effects)game.effects.length=0;
    if(typeof mapPings!=='undefined')mapPings.length=0;
    if(this.backup){
      const b=this.backup;
      me=0;configureMap(b.game.s.players||2,b.game.s.area,b.game.s.spawnSeed||0,b.game.s.oreSeed||0);game=b.game;syncBasePos(game.s.spawns);selected=b.selected;speed=b.speed;
      Object.assign(cam,b.cam);constrain();this.backup=null;
    }else if(game?.s){
      configureMap(game.s.players||2,game.s.area,game.s.spawnSeed||0,game.s.oreSeed||0);syncBasePos(game.s.spawns);
    }
    transition=0;carry=0;resetTouches();lastTick=performance.now();
    this.error=reason;
    this.screen(reason?'lan':this.previous||'');
  },
  back(){
    if(modal==='join'){this.error='';this.screen('lan');}
    else if(!this.playing||game.s.result)this.leave();
    else if(modal==='leave')this.screen('netMenu');
    else if(modal==='netMenu')closeModal();
    else if(mode)clearMode();
    else this.screen('netMenu');
  },
  room(){
    this.normalizePositions();
    this.send(-1,{op:'room',seats:this.seats,area:this.area,ore:this.ore,startRes:this.startRes,randomBases:Boolean(this.randomBases)});
    lastView='';
  },
  togglePause(){
    if(!this.playing||game.s.result)return;
    const next=!game.s.paused;
    if(this.role==='host'){
      game.s.paused=next;
      game.s.pausedBy=next?0:-1;
      const msg=next?'Игра на паузе · '+TEAM[0]:'Игра продолжена';
      toast(msg,next?GOLD:LIME);
      for(let t=1;t<this.slots.length;t++)if(this.slots[t]>0)this.send(this.slots[t],{op:'note',text:msg,sound:'ok'});
      this.broadcast();
      lastView='';
    }else{
      this.send(0,{op:'pause',on:next});
    }
  },
  enoughAlliances(){
    const list=this.activeSeats();
    if(list.length<2)return false;
    const set=new Set(list.map((s,i)=>Number.isInteger(s.ally)&&s.ally>=0&&s.ally<4?s.ally:i));
    return set.size>=2;
  },
  ready(){
    const list=this.activeSeats();
    return this.role==='host'&&list.length>=2&&list.length<=4&&this.enoughAlliances()&&list.every(s=>
      validRace(s.race)&&(s.type!=='bot'||(Number.isInteger(s.level)&&s.level>=0&&s.level<LEVELS.length)));
  },
  start(){
    if(!this.ready())return;
    this.normalizePositions();
    const list=this.activeSeats();
    this.slots=list.map(s=>s.type==='human'?s.id:-1);
    const races=list.map(s=>s.race);
    const allies=list.map((s,i)=>Number.isInteger(s.ally)&&s.ally>=0&&s.ally<4?s.ally:i);
    const spawns=list.map((s,i)=>Number.isInteger(s.pos)&&s.pos>=0&&s.pos<list.length?s.pos:i);
    const spawnSeed=this.randomBases?(((Date.now()^Math.floor(Math.random()*0x7fffffff))>>>0)||1):0;
    const oreSeed=(((Date.now()^Math.floor(Math.random()*0x7fffffff)^0x5A5A5A5A)>>>0)||1);
    const botLevels={};
    list.forEach((s,ti)=>{if(s.type==='bot')botLevels[ti]=s.level;});
    bridge.lock();
    this.begin(0,new Match(1,null,list.length,races,this.area,false,botLevels,this.ore,this.startRes,allies,spawns,spawnSeed,oreSeed));
    this.broadcast();
  },
  begin(t,match){
    this.backup={game,selected:[...selected],cam:{...cam},speed};
    this.playing=true;this.target=-1;this.lastSync=0;this.received=elapsed;this.syncSpan=.065;this.sequence=0;this.latest=0;this.pingMs=0;this.pingAt=0;this.pingByPeer={};
    game=match;this.area=match.s.area;me=t;speed=1;transition=0;
    resetTouches();cameraStart();closeModal();toast(TEAM[t]+' · '+game.race(t).name,PAINT[t]);
  },
  broadcast(){
    this.lastSync=elapsed;
    let hasGuests=false;
    for(let t=1;t<this.slots.length;t++)if(this.slots[t]>0){hasGuests=true;break;}
    if(!hasGuests)return;
    const rawFx=game.effects.filter(f=>!f.sent&&f.type!=='waypoint'&&f.type!=='target');
    for(const f of rawFx)f.sent=true;
    let fx=rawFx;
    if(fx.length>50){
      const hi=[],lo=[];
      for(const f of fx){
        if(f.type==='spark'||f.type==='shot')lo.push(f);
        else hi.push(f);
      }
      fx=hi.concat(lo.slice(-(Math.max(0,50-hi.length)))).slice(0,50);
    }
    const r1=v=>Math.round(v*10)/10;
    // Компактная сериализация: убираем все нулевые/дефолтные поля юнитов (~65% меньше трафика и задержек Wi-Fi).
    const bodies=game.all.map(b=>{
      const {trail,repath,pace,stuck,returnPos,...unit}=b;
      unit.x=r1(unit.x);unit.y=r1(unit.y);unit.hp=r1(unit.hp);
      if(unit.shield!==undefined)unit.shield=r1(unit.shield);
      if(unit.energy!==undefined)unit.energy=r1(unit.energy);
      if(unit.cooldown)unit.cooldown=r1(unit.cooldown);else delete unit.cooldown;
      if(unit.prod)unit.prod=r1(unit.prod);else delete unit.prod;
      if(unit.mining)unit.mining=r1(unit.mining);else delete unit.mining;
      if(unit.heat)unit.heat=r1(unit.heat);
      if(unit.line&&!unit.line.length)delete unit.line;
      if(unit.guest===0)delete unit.guest;
      delete unit.fleeUntil;
      if(unit.build)unit.build=r1(unit.build);else delete unit.build;
      if(!unit.queue||!unit.queue.length)delete unit.queue;
      if(unit.order==='idle')delete unit.order;
      if(!unit.target)delete unit.target;
      if(!unit.goal)delete unit.goal;
      if(!unit.cargo)delete unit.cargo;
      if(unit.mine===-1)delete unit.mine;
      if(!unit.moving)delete unit.moving;
      if(unit.lastHit===undefined||unit.lastHit<0)delete unit.lastHit;
      else unit.lastHit=r1(unit.lastHit);
      return unit;
    });
    const seq=++this.sequence;
    const {guardSeed,diceSeed,botsBrain,...publicState}=game.s;
    // Omit undetected cloaked and buried units entirely from each active opponent's packets.
    for(let t=1;t<this.slots.length;t++){
      const peerId=this.slots[t];
      if(peerId<=0)continue;
      const observing=game.s.removed.includes(t);
      const known=observing?bodies:bodies.filter(b=>!game.hidden(b,t));
      const state={...publicState,bodies:known};
      this.send(peerId,{op:'state',n:seq,slots:this.slots,state,fx});
    }
  },
  snapshot(m){
    const s=m.state;
    if(!s||!validArea(s.area)||![2,3,4].includes(s.players)||!Array.isArray(s.bodies)||s.bodies.length>2000||
       !Array.isArray(m.slots)||!Array.isArray(m.fx)||!Number.isInteger(m.n))throw Error('state');
    const t=m.slots.indexOf(this.peer);
    if(t<1||t>=s.players||m.slots.length!==s.players||!Array.isArray(s.removed)||
       !Array.isArray(s.races)||s.races.length!==s.players||!s.races.every(validRace)||
       !Array.isArray(s.tech)||s.tech.length!==s.players||!s.tech.every(v=>v&&typeof v==='object')||
       !Array.isArray(s.bonuses)||!s.bonuses.every(b=>b&&Object.prototype.hasOwnProperty.call(buffs,b.kind)&&Number.isFinite(b.readyAt))||
       !Array.isArray(s.strikes)||!s.strikes.every(v=>v&&Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.at))||
       !Array.isArray(s.stock)||s.stock.length!==s.players||!s.stock.every(pair=>Array.isArray(pair)&&
       pair.length===2&&pair.every(Number.isFinite))||!Array.isArray(s.kills)||!Number.isFinite(s.time)||
       !Number.isInteger(s.winner)||s.winner< -1||s.winner>=s.players)throw Error('room');
    if(this.playing&&(m.n<=this.latest||game.s.result))return;
    for(const b of s.bodies)if(b&&typeof b==='object'){
      if(b.build===undefined)b.build=0;
      if(b.queue===undefined)b.queue=[];
      if(b.prod===undefined)b.prod=0;
      if(b.cooldown===undefined)b.cooldown=0;
      if(b.order===undefined)b.order='idle';
      if(b.target===undefined)b.target=0;
      if(b.goal===undefined)b.goal=null;
      if(b.cargo===undefined)b.cargo=0;
      if(b.mine===undefined)b.mine=-1;
      if(b.mining===undefined)b.mining=0;
      if(b.lastHit===undefined)b.lastHit=-10;
    }
    const maxMines=depositCount(s.players,s.area,s.spawnSeed||0,s.oreSeed||0);
    if(!s.bodies.every(b=>b&&Number.isInteger(b.team)&&b.team>=0&&b.team<s.players&&
       validRace(b.race)&&!(b.race===0&&b.kind==='escort')&&
       Object.prototype.hasOwnProperty.call(units,b.kind)&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&
       Number.isInteger(b.id)&&Number.isFinite(b.hp)&&Number.isFinite(b.dir)&&
       Number.isInteger(b.mine)&&b.mine>=-1&&b.mine<maxMines&&
       Array.isArray(b.queue)&&b.queue.length<=(b.kind==='cruiser'?10:5)&&b.queue.every(k=>catalog(b.kind,b.race).includes(k))))throw Error('body');
    if(s.winner>=0&&!s.removed.length)throw Error('result');
    const alliedWin=(a,b)=>a===b||(Array.isArray(s.allies)&&s.allies[a]===s.allies[b]);
    s.result=s.winner<0?null:alliedWin(t,s.winner)?'win':'lose';
    if(!this.playing){
      this.slots=m.slots;this.begin(t,new Match(1,s));
    }else{
      if(t!==me||s.players!==game.s.players||s.area!==game.s.area)throw Error('state');
      const dtSnap=clamp(elapsed-this.received,.025,.25);
      this.syncSpan=clamp(this.syncSpan*.7+dtSnap*.3,.04,.18);
      for(const b of s.bodies){
        const old=game.get(b.id);
        if(old&&!isBuilding(b)&&!b.inside&&!old.inside&&dist(b,old)<95){
          const prevTX=old.endX!==undefined?old.endX:old.x;
          const prevTY=old.endY!==undefined?old.endY:old.y;
          b.endX=b.x;b.endY=b.y;
          if(b.moving){
            const maxV=(stats(b.kind,b.race).speed||70)*1.3;
            b.vx=clamp((b.endX-prevTX)/dtSnap,-maxV,maxV);
            b.vy=clamp((b.endY-prevTY)/dtSnap,-maxV,maxV);
          }else{
            b.vx=0;b.vy=0;
          }
          b.x=old.x;b.y=old.y;
        }
      }
      const oldBuildings=game.buildings;
      game.s=s;
      syncBasePos(s.spawns);
      game.byId=new Map(game.all.map(e=>[e.id,e]));
      game.cells=null;
      game.buildings=game.all.filter(isBuilding);
      if(oldBuildings.length!==game.buildings.length||game.buildings.some((b,i)=>oldBuildings[i].id!==b.id)){
        game.nav=new Navigation(game.buildings);
      }
    }
    this.latest=m.n;this.received=elapsed;
    for(const f of m.fx){
      if(f.type==='income'&&f.team!==t)continue;
      if(game.effects.length>=240){
        if(f.type==='spark'||f.type==='shot')continue;
        game.effects.shift();
      }
      f.processed=false;game.effects.push(f);
    }
  },
  animate(dt){
    for(const f of game.effects)f.t+=dt;
    game.effects=game.effects.filter(f=>f.t<f.life);
    if(game.s.paused){
      if(!game.s.result&&elapsed-this.received>18)this.leave('Ведущий не отвечает');
      return;
    }
    const age=Math.max(0,elapsed-this.received);
    const span=Math.max(.045,this.syncSpan||.065);
    // Плавная интерполяция + мягкая экстраполяция по вектору скорости (dead-reckoning до 80 мс при джиттере Wi-Fi).
    const lead=Math.min(age,span)+Math.min(Math.max(0,age-span),.08);
    const blend=1-Math.exp(-dt*22);
    for(const b of game.all)if(b.endX!==undefined){
      const extrap=b.moving?Math.max(0,lead-span):0;
      const tx=clamp(b.endX+(b.vx||0)*extrap,15,W-15);
      const ty=clamp(b.endY+(b.vy||0)*extrap,15,H-15);
      const alpha=age<span?Math.min(1,dt/Math.max(.004,span-age+dt)):blend;
      b.x+=(tx-b.x)*Math.max(alpha,blend);
      b.y+=(ty-b.y)*Math.max(alpha,blend);
    }
    game.alarm=Math.max(0,game.alarm-dt);
    if(!game.s.result&&elapsed-this.received>18)this.leave('Ведущий не отвечает');
  },
  dispatch(ev){
    const host=this.role==='host';
    if(ev.type==='error'){
      if(this.playing&&game.s.result){bridge.close();this.active=false;return;}
      this.leave(ev.message||'Связь потеряна');return;
    }
    if(ev.type==='host'&&host){this.ip=ev.ip;lastView='';return;}
    if(ev.type==='joined'&&!host){this.peer=ev.id;this.send(0,{op:'race',race:this.choice});this.screen('lobby');return;}
    if(ev.type==='join'&&host){
      if(this.playing){this.send(ev.id,{op:'full'});return;}
      if(!this.seats.some(s=>s.type==='human'&&s.id===ev.id)){
        let idx=this.seats.findIndex((s,i)=>i>0&&s.type==='empty');
        if(idx<0){
          for(let i=this.seats.length-1;i>=1;i--)if(this.seats[i].type==='bot'){idx=i;break;}
        }
        if(idx<0){this.send(ev.id,{op:'full'});return;}
        this.seats[idx]={type:'human',id:ev.id,race:0,level:this.seats[idx].level??1,ally:this.seats[idx].ally??idx,pos:this.seats[idx].pos??idx};
      }
      this.room();return;
    }
    if(ev.type==='left'&&host){
      if(!this.playing){
        const idx=this.seats.findIndex(s=>s.type==='human'&&s.id===ev.id);
        if(idx>=1){
          this.seats[idx]={type:'empty',id:-1,race:idx%3,level:1,ally:idx,pos:idx};
          this.room();
        }
        return;
      }
      const t=this.slots.indexOf(ev.id);
      if(t>=1&&!game.s.result){
        game.eliminate(t);game.removeDead();
        this.broadcast();
      }
      return;
    }
    if(ev.type!=='data')return;
    let m;
    try{m=JSON.parse(ev.data);}catch(e){return;}
    if(!m)return;
    if(host){
      if(!this.playing&&m.op==='race'&&validRace(m.race)){
        const seat=this.seats.find(s=>s.type==='human'&&s.id===ev.id);
        if(seat){seat.race=m.race;this.room();}
        return;
      }
      if(!this.playing&&m.op==='ally'&&Number.isInteger(m.ally)&&m.ally>=0&&m.ally<4){
        const seat=this.seats.find(s=>s.type==='human'&&s.id===ev.id);
        if(seat){seat.ally=m.ally;this.room();}
        return;
      }
      if(!this.playing&&m.op==='pos'){
        const seat=this.seats.find(s=>s.type==='human'&&s.id===ev.id);
        if(seat){
          if(Number.isInteger(m.pos))this.setPos(seat,m.pos);
          else this.cyclePos(seat);
          this.room();
        }
        return;
      }
      const t=this.slots.indexOf(ev.id);
      if(this.playing&&t>0&&m.op==='pause'&&typeof m.on==='boolean'&&!game.s.result){
        game.s.paused=m.on;
        game.s.pausedBy=m.on?t:-1;
        const msg=m.on?'Игра на паузе · '+TEAM[t]:'Игра продолжена · '+TEAM[t];
        toast(msg,m.on?GOLD:LIME);
        for(let i=1;i<this.slots.length;i++)if(this.slots[i]>0)this.send(this.slots[i],{op:'note',text:msg,sound:'ok'});
        this.broadcast();
        lastView='';
        return;
      }
      if(this.playing&&t>0&&m.op==='ping'&&Number.isFinite(m.x)&&Number.isFinite(m.y)&&!game.s.result){
        const px=clamp(m.x,0,W), py=clamp(m.y,0,H);
        if(game.allied(0,t))addMapPing(px,py,t);
        for(let i=1;i<this.slots.length;i++){
          if(i!==t&&this.slots[i]>0&&game.allied(i,t)){
            this.send(this.slots[i],{op:'ping',x:Math.round(px),y:Math.round(py),team:t});
          }
        }
        return;
      }
      if(this.playing&&m.op==='rtt'&&Number.isFinite(m.ts)){
        this.send(ev.id,{op:'rttAck',ts:m.ts});
        return;
      }
      if(this.playing&&m.op==='rttAck'&&Number.isFinite(m.ts)){
        const sample=clamp(Math.round(performance.now()-m.ts),1,9999);
        const prev=this.pingByPeer[ev.id];
        this.pingByPeer[ev.id]=prev?Math.round(prev*.6+sample*.4):sample;
        let worst=0;
        for(let i=1;i<this.slots.length;i++)if(this.slots[i]>0&&this.pingByPeer[this.slots[i]]>worst)worst=this.pingByPeer[this.slots[i]];
        this.pingMs=worst;
        return;
      }
      if(this.playing&&t>0&&m.op==='order'){
        const reason=applyOrder(t,m.order);
        if(reason)this.send(ev.id,{op:'note',text:reason,sound:'error'});
      }
    }else if(m.op==='room'&&!this.playing&&Array.isArray(m.seats)&&m.seats.length===4){
      this.seats=m.seats.map((s,i)=>{
        const type=i===0?'human':['human','bot','empty'].includes(s?.type)?s.type:'empty';
        const race=validRace(s?.race)?s.race:i%3;
        const level=Number.isInteger(s?.level)&&s.level>=0&&s.level<LEVELS.length?s.level:1;
        const ally=Number.isInteger(s?.ally)&&s.ally>=0&&s.ally<4?s.ally:i;
        const pos=Number.isInteger(s?.pos)&&s.pos>=0&&s.pos<4?s.pos:i;
        const id=Number.isInteger(s?.id)?s.id:-1;
        return {type,id,race,level,ally,pos};
      });
      this.area=validArea(m.area)?m.area:1;
      this.randomBases=Boolean(m.randomBases);
      if(Array.isArray(m.ore)&&m.ore.length===2)this.ore=[clamp(Math.round(Number(m.ore[0])||4000),1000,50000),clamp(Math.round(Number(m.ore[1])||2000),1000,50000)];
      if(Array.isArray(m.startRes)&&m.startRes.length===2)this.startRes=[clamp(Math.round(Number(m.startRes[0])||380),0,99999),clamp(Math.round(Number(m.startRes[1])||95),0,99999)];
      lastView='';
    }else if(m.op==='state')this.snapshot(m);
    else if(m.op==='rtt'&&this.playing&&Number.isFinite(m.ts)){
      this.send(0,{op:'rttAck',ts:m.ts});
    }else if(m.op==='rttAck'&&this.playing&&Number.isFinite(m.ts)){
      const sample=clamp(Math.round(performance.now()-m.ts),1,9999);
      this.pingMs=this.pingMs?Math.round(this.pingMs*.6+sample*.4):sample;
    }
    else if(m.op==='ping'&&this.playing&&Number.isFinite(m.x)&&Number.isFinite(m.y)&&Number.isInteger(m.team)){
      addMapPing(m.x,m.y,m.team);
    }
    else if(m.op==='full')this.leave('В комнате нет мест или бой уже начался');
    else if(m.op==='note'&&this.playing)game.notify(m.text,m.sound,me);
  },
  poll(){
    if(!this.active)return;
    if(this.playing&&!game.s.result&&elapsed-this.pingAt>=1.2){
      this.pingAt=elapsed;
      const ts=Math.round(performance.now());
      if(this.role==='host'){
        let hasHuman=false;
        for(let i=1;i<this.slots.length;i++)if(this.slots[i]>0){hasHuman=true;this.send(this.slots[i],{op:'rtt',ts});}
        if(!hasHuman)this.pingMs=0;
      }else{
        this.send(0,{op:'rtt',ts});
      }
    }
    try{
      for(const ev of JSON.parse(bridge.poll())){
        if(!this.active)break;
        this.dispatch(ev);
      }
    }catch(err){
      if(this.role==='client')this.leave('Ошибка соединения с ведущим');
    }
  }
};

function lanKey(key){
  if(key==='Backspace')lan.ip=lan.ip.slice(0,-1);
  else if(lan.ip.length<15)lan.ip+=key;
  lan.error='';lastView='';
}
function networkMenu(cxOffset=0){
  const isLobby=modal==='lobby';
  const w=isLobby?724:588,h=isLobby?542:modal==='netMenu'?600:424;
  const x=sw/2+cxOffset,t=sh/2-h/2,l=x-w/2;
  if(!panelTx){
    hits=[];zone('shade',0,0,sw,sh,null);
    fill(0,0,sw,sh,'#020c1ccc');
  }
  plate(l-4,t-4,w+8,h+8,'#050d1c','#30465c',20,3);
  plate(l,t,w,h,grad(t,h,'#1c334c','#0a192b'),'#6889a0',18,1.4);
  const text=(str,y,size=17,col=WHITE,face='Exo')=>label(str,x,t+y,size,col,'center',face,w-45);
  const button=(id,str,cx,y,width,height,fn,tint='')=>{
    const left=x+cx-width/2,top=t+y-height/2;
    btn(id,left,top,width,height,fn,tint);
    label(str,x+cx,t+y+1,19,tint||WHITE,'center','Exo',width-15);
  };
  const back=()=>lan.back();
  const head={lan:'Сетевая игра',join:'Адрес ведущего',connecting:'Подключение',lobby:'Комната (до 4 участников)',netMenu:'Сетевая игра',leave:'Выйти из боя?'};
  text(head[modal].toUpperCase(),isLobby?31:39,isLobby?24:26,CYAN,'Russo');
  if(modal==='lan'){
    text(onlineUI.available?'До 4 игроков и боты ИИ · по Wi-Fi или через интернет':'Общая сеть Wi-Fi · до 4 игроков и боты ИИ',76,17,DIM);
    for(let i=0;i<3;i++){
      const r=RACES[i],left=x+(i-1)*176-82;
      btn('lanRace'+i,left,t+101,164,90,()=>{lan.choice=i;},lan.choice===i?CYAN:'');
      imageUnit('tank',0,7,left+82,t+131,1.55,i);
      label(r.name,left+82,t+170,17,lan.choice===i?r.color:WHITE,'center','Russo');
    }
    text(RACES[lan.choice].ability,214,17,RACES[lan.choice].color);
    if(onlineUI.available){
      button('host','Комната по Wi-Fi',-180,269,170,57,()=>lan.host());
      button('join','Войти по Wi-Fi',0,269,170,57,()=>lan.join());
      button('online','Через интернет',180,269,170,57,()=>onlineUI.open(),CYAN);
    }else{
      button('host','Создать комнату',-134,269,254,57,()=>lan.host(),CYAN);
      button('join','Подключиться',134,269,254,57,()=>lan.join());
    }
    text(lan.error||'Каждый за себя  •  Пустые слоты можно заполнить ботами',327,16,lan.error?GOLD:DIM);
    button('netBack','Назад',0,376,235,49,back);
  }else if(modal==='join'){
    plate(l+33,t+68,w-66,54,'#071523','#5888a2',8);
    text(lan.ip||'Введите IP с экрана ведущего',95,lan.ip?25:17,lan.ip?WHITE:DIM,lan.ip?'Russo':'Exo');
    const keys=['1','2','3','4','5','6','7','8','9','.','0','Backspace'];
    keys.forEach((key,i)=>{
      button('key'+key,key==='Backspace'?'Стереть':key,(i%4-1.5)*132,161+Math.floor(i/4)*60,122,51,()=>lanKey(key));
    });
    text(lan.error||'Адрес состоит из четырёх чисел через точку',329,15,lan.error?GOLD:DIM);
    button('netBack','Назад',-175,377,170,54,back);
    button('connect','Подключиться',91,377,337,54,()=>lan.connect(),CYAN);
  }else if(modal==='connecting'){
    text(lan.ip,165,27,WHITE,'Russo');
    text('Ожидание ответа ведущего…',212,17,DIM);
    button('netBack','Отмена',0,357,245,55,back);
  }else if(modal==='lobby'){
    const host=lan.role==='host';
    const seats=lan.seats.length===4?lan.seats:lan.makeSeats(lan.choice);
    const activeList=seats.filter(s=>s&&(s.type==='human'||s.type==='bot'));
    const count=activeList.length;
    plate(l+18,t+50,w-36,38,'#071525','#395c78',7,1.2);
    label(lan.online?'Приглашение:':host?'IP комнаты:':'Адрес ведущего:',l+32,t+69,15,DIM,'left','Exo',138);
    label(lan.ip||'Подключение…',l+165,t+69,20,WHITE,'left','Russo',lan.online?226:260);
    if(lan.online&&lan.ip){
      btn('copyInvite',l+400,t+53,128,32,()=>{
        onlineUI.copy(lan.ip).then(ok=>{
          lan.copied=ok?elapsed+2:0;lastView='';
          setTimeout(()=>{lastView='';},2200);
        });
      },CYAN,true);
      label(lan.copied>elapsed?'Скопировано':'Копировать',l+464,t+69.5,14.5,CYAN,'center','Exo',118);
    }
    label('Участников: '+count+' / 4',l+w-32,t+69,15,CYAN,'right','Russo',170);

    const cw=163,ch=256,top=t+94;
    for(let i=0;i<4;i++){
      const seat=seats[i]||{type:'empty',id:-1,race:i%3,level:1,ally:i};
      const activeIdx=(seat.type==='human'||seat.type==='bot')?activeList.indexOf(seat):-1;
      const col=activeIdx>=0?PAINT[activeIdx]:'#46607b';
      const cardL=l+18+i*175,cx=cardL+cw/2;
      const self=seat.type==='human'&&seat.id===(host?0:lan.peer);
      plate(cardL,top,cw,ch,'#08182b',col,8,self?1.9:1.3);
      if(activeIdx>=0){
        const race=validRace(seat.race)?seat.race:0;
        const level=Number.isInteger(seat.level)&&seat.level>=0&&seat.level<LEVELS.length?seat.level:1;
        const ally=Number.isInteger(seat.ally)&&seat.ally>=0&&seat.ally<4?seat.ally:i;
        const allyCol=ALLY_COLS[ally];
        const canRemoveBot=host&&seat.type==='bot';
        label(TEAM[activeIdx],canRemoveBot?cardL+12:cx,top+19,16,col,canRemoveBot?'left':'center','Russo',canRemoveBot?112:145);
        if(canRemoveBot){
          btn('rmBot'+i,cardL+cw-33,top+4,28,27,()=>{
            seat.type='empty';seat.id=-1;lan.room();
          },RED,true);
          glyph('close',cardL+cw-19,top+17.5,RED,.65);
        }
        const roleTxt=seat.type==='bot'?'ИИ · Бот':(i===0?'Ведущий':'Игрок')+(self?' · Вы':'');
        label(roleTxt,cx,top+39,13,seat.type==='bot'?GOLD:self?CYAN:DIM,'center','Exo',145);
        glow(cx,top+80,32,col,.16);
        imageUnit('tank',activeIdx,7,cx,top+80,1.3,race);

        const canEditRace=self||(host&&seat.type==='bot');
        if(canEditRace){
          btn('seatRace'+i,cardL+9,top+118,145,35,()=>{
            const next=(race+1)%3;
            if(host){
              seat.race=next;
              if(self)lan.choice=next;
              lan.room();
            }else{
              lan.choice=next;
              lan.send(0,{op:'race',race:next});
            }
          },'',true);
          label(RACES[race].name,cx-5,top+135.5,14.5,RACES[race].color,'center','Russo',116);
          label('›',cardL+142,top+135.5,17,CYAN,'center');
        }else{
          plate(cardL+9,top+118,145,35,'#061220','#294158',5);
          label(RACES[race].name,cx,top+135.5,14.5,RACES[race].color,'center','Russo',132);
        }

        if(seat.type==='bot'){
          if(host){
            btn('seatDiff'+i,cardL+9,top+160,145,39,()=>{
              seat.level=(level+1)%LEVELS.length;lan.room();
            },'',true);
            diffLabel(level,cx-5,top+179.5,14,WHITE,'center',118);
            label('›',cardL+142,top+179.5,17,CYAN,'center');
          }else{
            plate(cardL+9,top+160,145,39,'#061220','#294158',5);
            diffLabel(level,cx,top+179.5,14,WHITE,'center',132);
          }
        }else{
          plate(cardL+9,top+160,145,39,'#061220','#243e54',5);
          label(lan.online?'Человек · Интернет':'Человек · Wi-Fi',cx,top+179.5,13,LIME,'center','Exo',132);
        }

        // Выбор союза и позиции на карте (независимо от цвета)
        const canEditAlly=host||self;
        const posIdx=Number.isInteger(seat.pos)&&seat.pos>=0&&seat.pos<count?seat.pos:activeIdx;
        const posTxt=lan.randomBases?'🎲 Случ.':(count>=2?spawnLabel(count,posIdx):'↙ ЮЗ');
        if(canEditAlly){
          btn('seatAlly'+i,cardL+9,top+207,71,39,()=>{
            lan.posMenu=-1;lan.mapMenu=false;
            const next=(ally+1)%4;
            if(host){seat.ally=next;lan.room();}
            else lan.send(0,{op:'ally',ally:next});
          },allyCol,true);
          label('Союз '+(ally+1),cardL+44.5,top+226.5,12.5,allyCol,'center','Russo',65);
          btn('seatPos'+i,cardL+83,top+207,71,39,()=>{
            if(count<2||lan.randomBases)return;
            lan.mapMenu=false;
            lan.posMenu=lan.posMenu===i?-1:i;
            lastView='';
          },lan.randomBases?GOLD:lan.posMenu===i?GOLD:count>=2?CYAN:'',true);
          label(posTxt+(count>=2&&!lan.randomBases?' ▴':''),cardL+118.5,top+226.5,12,lan.randomBases?GOLD:count>=2?WHITE:DIM,'center','Russo',65);
        }else{
          plate(cardL+9,top+207,71,39,'#061220',allyCol,5);
          label('Союз '+(ally+1),cardL+44.5,top+226.5,12.5,allyCol,'center','Russo',65);
          plate(cardL+83,top+207,71,39,'#061220',lan.randomBases?GOLD:'#294158',5);
          label(posTxt,cardL+118.5,top+226.5,12.5,lan.randomBases?GOLD:WHITE,'center','Russo',65);
        }
      }else{
        label('Слот '+(i+1),cx,top+22,15.5,'#6f8ca8','center','Russo');
        glyph('fix',cx,top+82,'#4b6683',.82);
        label('Свободно',cx,top+120,16,DIM,'center');
        label(lan.online?'Ждём игрока':'Ждём игрока Wi-Fi',cx,top+145,12.5,'#6c87a1','center','Exo',145);
        if(host){
          btn('addBot'+i,cardL+9,top+196,145,48,()=>{
            seat.type='bot';seat.id=-1;
            if(!validRace(seat.race))seat.race=i%3;
            if(!Number.isInteger(seat.level)||seat.level<0||seat.level>=LEVELS.length)seat.level=1;
            if(!Number.isInteger(seat.ally)||seat.ally<0||seat.ally>=4)seat.ally=i;
            lan.room();
          },CYAN,true);
          label('+ Бот (ИИ)',cx,top+220,15.5,CYAN,'center','Russo',132);
        }else{
          label('или бота от ведущего',cx,top+168,12.5,'#6c87a1','center','Exo',145);
        }
      }
    }
    if(host){
      btn('lanArea',l+18,t+364,186,40,()=>{
        lan.posMenu=-1;lan.mapMenu=!lan.mapMenu;lastView='';
      },lan.mapMenu?GOLD:CYAN,true);
      label(mapTitle(lan.area)+' ▴',l+111,t+384,14.5,lan.mapMenu?GOLD:CYAN,'center','Russo',174);
      btn('lanRndBase',l+210,t+364,112,40,()=>{
        lan.posMenu=-1;lan.mapMenu=false;lan.randomBases=!lan.randomBases;lan.room();
      },lan.randomBases?GOLD:'',true);
      label(lan.randomBases?'🎲 Случ.':'Поз.: Выбор',l+266,t+384,13,lan.randomBases?GOLD:WHITE,'center','Russo',104);
      const stepOre=(idx,d)=>{lan.mapMenu=false;lan.posMenu=-1;lan.ore[idx]=clamp((lan.ore[idx]||DEFAULT_ORE[idx])+d,1000,50000);lan.room();};
      btn('lanOreC-',x-34,t+364,34,40,()=>stepOre(0,-1000),'',true);label('−',x-17,t+384,20,CYAN,'center','Russo');
      plate(x+2,t+364,92,40,'#071525','#395c78',6);
      gem(0,x+18,t+384,.76);label(String(lan.ore[0]),x+31,t+384,14.5,CYAN,'left','Russo',58);
      btn('lanOreC+',x+96,t+364,34,40,()=>stepOre(0,1000),'',true);label('+',x+113,t+384,20,CYAN,'center','Russo');

      btn('lanOreA-',x+140,t+364,34,40,()=>stepOre(1,-1000),'',true);label('−',x+157,t+384,20,GOLD,'center','Russo');
      plate(x+176,t+364,92,40,'#071525','#5c4a26',6);
      gem(1,x+192,t+384,.76);label(String(lan.ore[1]),x+205,t+384,14.5,GOLD,'left','Russo',58);
      btn('lanOreA+',x+270,t+364,34,40,()=>stepOre(1,1000),'',true);label('+',x+287,t+384,20,GOLD,'center','Russo');

      // Row 2: Starting resources
      const stepStart=(idx,d)=>{lan.mapMenu=false;lan.posMenu=-1;lan.startRes[idx]=clamp((lan.startRes[idx]??DEFAULT_START[idx])+d,idx?0:100,20000);lan.room();};
      plate(l+18,t+412,w-36,40,'#071525','#324d66',6);
      label('Старт. ресурсы:',l+32,t+432,14.5,DIM,'left','Exo',130);
      btn('lanStC-',l+168,t+414,34,36,()=>stepStart(0,-100),'',true);label('−',l+185,t+432,19,CYAN,'center','Russo');
      gem(0,l+216,t+432,.76);label(String(lan.startRes[0]),l+230,t+432,15.5,CYAN,'left','Russo',66);
      btn('lanStC+',l+302,t+414,34,36,()=>stepStart(0,100),'',true);label('+',l+319,t+432,19,CYAN,'center','Russo');

      btn('lanStA-',l+414,t+414,34,36,()=>stepStart(1,-50),'',true);label('−',l+431,t+432,19,'#55fb8b','center','Russo');
      gem(1,l+462,t+432,.76);label(String(lan.startRes[1]),l+476,t+432,15.5,'#55fb8b','left','Russo',66);
      btn('lanStA+',l+548,t+414,34,36,()=>stepStart(1,50),'',true);label('+',l+565,t+432,19,'#55fb8b','center','Russo');
    }else{
      text('Карта: '+mapTitle(lan.area)+(lan.randomBases?'  •  Базы: Случ.':'')+'  •  Залежи: '+lan.ore[0]+' / '+lan.ore[1],386,15,DIM);
      text('Старт. ресурсы: '+lan.startRes[0]+' крист. / '+lan.startRes[1]+' газа  •  Ждём старта',426,15,CYAN);
    }
    if(lan.ready()){
      const word=count===1?'участник':count<5?'участника':'участников';
      button('netBack','Закрыть',-192,494,196,50,back);
      button('startLan','Начать бой  •  '+count+' '+word,98,494,364,50,()=>lan.start(),CYAN);
    }else{
      if(host&&count>=2&&!lan.enoughAlliances()){
        text('Для начала боя нужно минимум 2 разных союза',460,14.5,GOLD);
      }
      button('netBack',host?'Закрыть комнату':'Выйти',0,498,266,46,back);
    }
    // Выпадающий вверх список оставшихся позиций на карте
    if(lan.posMenu>=0&&lan.posMenu<4&&count>=2){
      const si=lan.posMenu, seat=seats[si];
      const activeIdx=seat&&(seat.type==='human'||seat.type==='bot')?activeList.indexOf(seat):-1;
      const self=seat&&seat.type==='human'&&seat.id===(host?0:lan.peer);
      if(activeIdx>=0&&(host||self)){
        const curPos=Number.isInteger(seat.pos)&&seat.pos>=0&&seat.pos<count?seat.pos:activeIdx;
        const choices=[];
        for(let p=0;p<count;p++)if(p!==curPos)choices.push(p);
        const pw=132,itemH=34,ph=choices.length*itemH+12;
        const cardL=l+18+si*175;
        const px=clamp(cardL+83+35-pw/2,l+12,l+w-pw-12);
        const py=top+204-ph;
        plate(px-2,py-2,pw+4,ph+4,'#030a14','#3c5a74',9,2);
        plate(px,py,pw,ph,'#0a1d32f8',CYAN,7,1.4);
        choices.forEach((p,idx)=>{
          const iy=py+6+idx*itemH;
          const holder=activeList.find(s=>s.pos===p);
          const hIdx=holder?activeList.indexOf(holder):-1;
          btn('pickPos-'+si+'-'+p,px+6,iy,pw-12,itemH-4,()=>{
            lan.posMenu=-1;
            if(host){lan.setPos(seat,p);lan.room();}
            else lan.send(0,{op:'pos',pos:p});
          },CYAN,true);
          if(hIdx>=0)oval(px+20,iy+(itemH-4)/2,4.5,4.5,PAINT[hIdx]);
          label(spawnLabel(count,p),px+(hIdx>=0?32:16),iy+(itemH-4)/2,13.5,WHITE,'left','Russo',pw-42);
        });
      }else{
        lan.posMenu=-1;
      }
    }
    // Выпадающий вверх список выбора карты в лобби
    if(host&&lan.mapMenu){
      const mw=196,itemH=36,mh=MAP_ORDER.length*itemH+12;
      const mx=l+18,my=t+360-mh;
      plate(mx-2,my-2,mw+4,mh+4,'#030a14','#3c5a74',9,2);
      plate(mx,my,mw,mh,'#0a1d32f8',CYAN,7,1.4);
      MAP_ORDER.forEach((a,idx)=>{
        const iy=my+6+idx*itemH,on=lan.area===a;
        btn('pickLanMap-'+a,mx+6,iy,mw-12,itemH-4,()=>{
          lan.area=a;lan.mapMenu=false;lan.room();
        },on?GOLD:CYAN,true);
        label(mapTitle(a),mx+mw/2,iy+(itemH-4)/2,14.5,on?GOLD:WHITE,'center','Russo',mw-20);
      });
    }
  }else if(modal==='netMenu'){
    const botEntries=game.s.bots?Object.entries(game.s.bots):[];
    const myAllies=[];
    for(let ti=0;ti<(game.s.players||0);ti++)if(ti!==me&&game.allied(ti,me))myAllies.push(TEAM[ti]);
    text(TEAM[me]+'   /   '+(me===0?'Ведущий':'Игрок '+(me+1))+'   /   '+timer(game.s.time),84,20,PAINT[me],'Russo');
    if(game.s.paused){
      text('⏸ ИГРА НА ПАУЗЕ'+(game.s.pausedBy>=0?' · '+TEAM[game.s.pausedBy]:''),120,17,GOLD,'Russo');
    }else if(myAllies.length){
      text('Союзники: '+myAllies.join(', ')+(botEntries.length?'  ·  Боты: '+botEntries.length:''),120,15.5,LIME);
    }else if(botEntries.length){
      const botSummary=botEntries.map(([ti,lv])=>TEAM[Number(ti)]+' ('+LEVELS[Number(lv)]+' '+(Number(lv)+1)+')').join(', ');
      text('Боты: '+botSummary,120,15.5,GOLD);
    }else{
      text('Можно поставить сетевой бой на паузу для всех игроков.',120,16,DIM);
    }
    text(game.race(me).name+'   /   '+game.race(me).ability,154,16,DIM);
    button('netPause',game.s.paused?'Снять паузу':'Поставить на паузу',-91,215,168,55,()=>lan.togglePause(),game.s.paused?LIME:GOLD);
    button('resume','Закрыть меню',91,215,168,55,closeModal,CYAN);
    button('sound',audio.on?'Звук вкл.':'Звук выкл.',-91,285,168,55,()=>{audio.toggle();audio.play('ok');});
    button('shaders',shaders.label(),91,285,168,55,()=>{shaders.toggle();lastView='';},shaders.level>=2?CYAN:'');
    drawVolSlider('volMusic',x-175,t+320,350,29,'Музыка',audio.musicVol,CYAN,v=>audio.setMusicVol(v));
    drawVolSlider('volSfx',x-175,t+353,350,29,'Эффекты',audio.sfxVol,GOLD,v=>audio.setSfxVol(v));
    drawVolSlider('volPing',x-175,t+386,350,29,'Пинги',audio.pingVol,LIME,v=>audio.setPingVol(v));
    btn('ctrlStyle',x-175,t+420,350,34,()=>toggleCtrlStyle(),isVova()?CYAN:'');
    label('Стиль: '+(isVova()?'Вовандепола (ПКМ + край)':'Даняндепола'),x,t+437,15.5,isVova()?CYAN:WHITE,'center','Russo',334);
    drawVolSlider('edgeSens',x-175,t+459,350,29,'Край экрана',(ctrlPrefs.edgeSens-.2)/1.8,isVova()?CYAN:DIM,v=>setEdgeSens(v));
    button('leave','Выйти из боя',0,536,350,50,()=>lan.screen('leave'));
  }else{
    text(me===0?'Вы ведущий. Игра завершится для всех.':'Ваша команда покинет поле боя.',137,20,GOLD);
    text('Вернуться в этот сетевой бой не получится.',176,17,DIM);
    button('resume','Остаться',0,265,354,56,closeModal,CYAN);
    button('confirmLeave','Выйти из боя',0,343,354,56,()=>lan.leave(),RED);
  }
}


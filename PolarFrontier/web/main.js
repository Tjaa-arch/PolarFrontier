'use strict';
const KEY='polarFrontier.v1';
let lastView='',ready=false,lastTick=0,carry=0,lastSave=0,transition=0,saved=false,manualDeselect=false;
let drag=null,pointers=new Map(),pinch=null,lastTap=null;
const keysDown=new Set();
const ctrlGroups=[null,[],[],[],[]];
let lastGroupTap={n:0,at:0};
const ACT_CODES=['KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN'];
const mousePos={x:0,y:0,inside:false};
const ctrlPrefs={style:'danya',edgeSens:1};
function loadCtrlPrefs(){
  try{
    const p=JSON.parse(localStorage.getItem('pf_ctrl_v1')||'null');
    if(p){
      if(p.style==='vova'||p.style==='danya')ctrlPrefs.style=p.style;
      if(typeof p.edgeSens==='number'&&Number.isFinite(p.edgeSens))ctrlPrefs.edgeSens=clamp(p.edgeSens,.2,2);
    }
  }catch(e){}
}
function saveCtrlPrefs(){
  try{localStorage.setItem('pf_ctrl_v1',JSON.stringify(ctrlPrefs));}catch(e){}
}
function toggleCtrlStyle(){
  ctrlPrefs.style=ctrlPrefs.style==='vova'?'danya':'vova';
  saveCtrlPrefs();
  toast('Управление: '+(ctrlPrefs.style==='vova'?'Вовандепола (ПКМ + край)':'Даняндепола'),CYAN);
  lastView='';
}
function setEdgeSens(v){
  ctrlPrefs.edgeSens=clamp(.2+v*1.8,.2,2);
  saveCtrlPrefs();
}
const isVova=()=>ctrlPrefs.style==='vova';
loadCtrlPrefs();
function save(){
  if(!game||lan.playing)return;
  try{
    localStorage.setItem(KEY,JSON.stringify({state:game.s,cam,selected,speed,sound:audio.on,musicVol:audio.musicVol,sfxVol:audio.sfxVol}));
    audio.savePrefs();
    saved=true;
  }catch(e){saved=false;}
  lastSave=elapsed;
}
function select(list){
  clearMode();
  selected=list.filter(e=>e&&e.team===me&&e.hp>0).map(e=>e.id);
  manualDeselect=!selected.length;
}
function clearMode(){mode='';cursor=null;plan='';quickSpec=null;}
function setMode(type,kind=''){mode=type;plan=kind;cursor=null;quickSpec=null;}
function focusArmy(list){
  let center=list[0],best=0;
  for(const b of list){
    const count=list.filter(e=>dist(b,e)<195).length;
    if(count>best){best=count;center=b;}
  }
  centerOn(center);
}
function selectAll(){
  const withSpies=game.all.filter(e=>e.team===me&&isArmy(e));
  if(!withSpies.length){toast('Закажите боевые машины на заводе',GOLD);return;}
  const noSpies=withSpies.filter(e=>e.kind!=='spy');
  const cur=view();
  const hasSpies=withSpies.length>noSpies.length;
  const isNoSpiesSelected=noSpies.length>0&&cur.length===noSpies.length&&
    cur.every(u=>u.team===me&&isArmy(u)&&u.kind!=='spy');
  // 1-е нажатие: армия без шпионов. 2-е нажатие: армия + шпионы. 3-е нажатие: снова без шпионов.
  const pick=(isNoSpiesSelected&&hasSpies)||!noSpies.length?withSpies:noSpies;
  const guarded=pick.filter(u=>u.guardId||u.order==='guard');
  if(guarded.length)issue('clearGuard',guarded);
  select(pick);focusArmy(pick);
  if(hasSpies&&noSpies.length){
    toast(pick===withSpies?'Армия + шпионы ('+pick.length+')':'Армия без шпионов ('+pick.length+')',pick===withSpies?GOLD:CYAN);
  }
}
function baseView(){
  const north=basePos[me].y<H/2;
  return basePoint(me,316,north?685:668);
}
function focusHub(){
  const bases=game.bases(me).slice().sort((a,b)=>dist(a,basePos[me])-dist(b,basePos[me]));
  if(!bases.length)return;
  const cur=view()[0];
  const curIdx=cur&&cur.kind==='hq'?bases.indexOf(cur):-1;
  const b=bases[curIdx>=0?(curIdx+1)%bases.length:0];
  select([b]);
  centerOn(dist(b,basePos[me])<4?baseView():b);
  audio.play('ok');
}
function cycleBuilding(dir){
  const cur=view()[0];
  if(!cur||!isBuilding(cur)||cur.team!==me)return false;
  const same=game.buildings.filter(b=>b.team===me&&b.kind===cur.kind&&b.hp>0&&!b.illusion).sort((a,b)=>a.id-b.id);
  if(same.length<=1)return false;
  const idx=same.indexOf(cur);
  const next=same[(idx+dir+same.length)%same.length];
  select([next]);centerOn(next);audio.play('ok');
  return true;
}
function home(){
  focusHub();
}
function toast(text,color=CYAN){banner={text,color,end:elapsed+2.1};}
function warn(reason){audio.play('error');toast(reason,GOLD);}
function startAction(e,k){
  if(units[k].building){
    const err=game.check(me,k,e.race);
    if(err){warn(err);return;}
    setMode('place',k);
    const q=screenPos(e);
    if(q.x<0||q.x>sw||q.y<50||q.y>sh-105)centerOn(e);
    return;
  }
  const err=issue('produce',[e],{kind:k});
  if(err)warn(err);
}
function send(group,order,p,id=0){
  const error=issue(order,group,{p:point(p.x,p.y),enemy:id});
  if(error){warn(error);return;}
  game.emit(id||order==='advance'?'target':'waypoint',p,{},.71);
  if(order==='advance'&&p===objective())toast('Штурм вражеского штаба',GOLD);
  audio.play('move');clearMode();
}
function openModal(which){
  if(lan.playing&&which==='pause'){lan.screen('netMenu');return;}
  const previous=modal;modal=which;
  if(which==='help'){helpPage=0;helpBack=previous==='title'?'title':'pause';}
  if(which==='title'||which==='pause'||which==='netMenu')changelogScroll=0;
  if(which==='level'){
    setup={race:game.s.races[0],opponent:game.s.races[1],level:game.s.level,area:game.s.area,
      ore:(game.s.oreCaps||DEFAULT_ORE).slice(),startRes:(game.s.startRes||DEFAULT_START).slice(),
      spawn:game.spawnOf(0),randomBases:Boolean(game.s.spawnSeed),mapMenu:false,creative:Boolean(game.s.creative),back:previous};
  }
  clearMode();banner=null;lastView='';save();
}
function closeModal(){modal='';creativePad=null;changelogRect=null;lastView='';lastTick=performance.now();carry=0;}
function newGame(lvl,races=game.s.races,fieldArea=game.s.area,creative=false,oreCaps=game.s.oreCaps||DEFAULT_ORE,startRes=game.s.startRes||DEFAULT_START,spawn0=0,randomBases=false){
  const spawns=spawn0===1?[1,0]:[0,1];
  const spawnSeed=randomBases?(((Date.now()^Math.floor(Math.random()*0x7fffffff))>>>0)||1):0;
  const oreSeed=(((Date.now()^Math.floor(Math.random()*0x7fffffff)^0x5A5A5A5A)>>>0)||1);
  game=new Match(lvl,null,0,races,fieldArea,creative,null,oreCaps,startRes,null,spawns,spawnSeed,oreSeed);lan.target=-1;
  cameraStart(); speed=1;
  banner=null;transition=0;
  closeModal();
  if(creative)toast('Творческий режим · кнопка «Пульт» открывает настройки',GOLD);
  save();
}
function cameraStart(){
  cam.zoom=.916;centerOn(baseView());
  select([game.all.find(e=>e.team===me&&e.kind==='factory')]);
}
function restore(){
  try{
    const data=JSON.parse(localStorage.getItem(KEY));
    if(data&&data.state&&data.state.bodies.length){
      game=new Match(1,data.state);
      Object.assign(cam,data.cam);constrain();
      selected=data.selected; speed=data.speed;
      if(typeof data.sound==='boolean')audio.on=data.sound;
      if(typeof data.musicVol==='number')audio.musicVol=Math.max(0,Math.min(1,data.musicVol));
      if(typeof data.sfxVol==='number')audio.sfxVol=Math.max(0,Math.min(1,data.sfxVol));
      audio.applyVolumes();
      if(game.s.result)modal=game.s.result;
      else modal='title';
      return;
    }
  }catch(e){/* Recovery starts a fresh local match. */}
  const initOreSeed=(((Date.now()^Math.floor(Math.random()*0x7fffffff)^0x5A5A5A5A)>>>0)||1);
  game=new Match(1,null,0,[0,1],1,false,null,DEFAULT_ORE,null,null,null,0,initOreSeed);cameraStart();
  modal='title';
}
function resetTouches(){
  drag=null;pointers.clear();pinch=null;marquee=null;pressed='';
}
window.gameBack=function(){
  resetTouches();
  if(!game)return false;
  if(onlineUI.back())return true;
  if(lan.playing||lan.active||modal==='lan'||modal==='join'){lan.back();return true;}
  if(modal==='creative'){
    if(creativePad){creativePad=null;lastView='';return true;}
    closeModal();return true;
  }
  if(modal==='level')modal=setup.back;
  else if(modal==='help')openModal(helpBack||'pause');
  else if(modal==='title'||modal==='pause'||game.s.result){save();return false;}
  else if(mode)clearMode();
  else openModal('pause');
  return true;
};
function background(){
  if(!ready)return;
  resetTouches();
  if(!modal&&!lan.playing)openModal(game.s.result||'pause'); else save();
  audio.savePrefs();
  audio.pauseBg();
  if(audio.ctx&&audio.ctx.state==='running')audio.ctx.suspend().catch(()=>{});
}
window.addEventListener('beforeunload',()=>{audio.savePrefs();});
window.addEventListener('pagehide',()=>{audio.savePrefs();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ready)audio.resumeBg();});
function inScreen(b){
  const p=screenPos(b);return p.x>=safe.l&&p.y>52&&p.x<sw-safe.r&&p.y<sh-100;
}
function entityAt(at,isTouch=false){
  let candidate=null,best=Infinity;
  const minScreen=isTouch?13:9;
  for(const b of game.all){
    if(b.inside||!game.visible(b))continue;
    const a=stats(b.kind,b.race);
    let centerY,rx,ry;
    if(a.building){
      const height=sprite(b.kind,b.team,b.race).height/ART_SCALE;
      centerY=b.y-.21*height;
      rx=Math.max(a.r*.95+2,Math.min(a.r+6,minScreen/z));
      ry=Math.max(height*.44,Math.min(height*.5,minScreen/z));
    }else{
      const hover=a.air?(b.kind==='cruiser'?17:12):(b.kind==='drone'?2:0);
      centerY=b.y-hover;
      // Хитбокс по реальному размеру модели (не раздувается на 40+ пикселей при отдалении камеры).
      const capPad=isTouch?6:3;
      rx=Math.max(a.r+1.5,Math.min(a.r+capPad,minScreen/z));
      ry=Math.max((a.r+1.5)*(a.air?.95:.82),Math.min(a.r+capPad-1,(minScreen-.5)/z));
    }
    const dx=(at.x-b.x)/rx, dy=(at.y-centerY)/ry;
    const score=sq(dx)+sq(dy);
    if(score<=1&&score<best){candidate=b;best=score;}
  }
  return candidate;
}
function aimEntityAt(at,ok,isTouch=false){
  const direct=entityAt(at,isTouch);
  if(direct&&ok(direct))return direct;
  let candidate=null,best=Infinity;
  const aimScreen=isTouch?24:17;
  for(const b of game.all){
    if(b.inside||!game.visible(b)||!ok(b))continue;
    const a=stats(b.kind,b.race);
    const height=a.building?sprite(b.kind,b.team,b.race).height/ART_SCALE:0;
    const hover=a.air?(b.kind==='cruiser'?17:12):0;
    const centerY=b.y-(a.building?.21*height:hover);
    const rx=Math.max(a.r+6,Math.min(a.r+14,aimScreen/z));
    const ry=a.building?Math.max(height*.52,Math.min(height*.58+6,aimScreen/z)):Math.max(a.r+5,Math.min(a.r+12,aimScreen/z));
    const dx=(at.x-b.x)/rx, dy=(at.y-centerY)/ry;
    const score=sq(dx)+sq(dy);
    if(score<=1.1&&score<best){candidate=b;best=score;}
  }
  return candidate;
}
function pickQuickActor(e,at){
  if(!quickSpec||!e||e.kind!==quickSpec.kind||e.race!==quickSpec.race)return e;
  const list=game.all.filter(u=>u.team===me&&u.kind===quickSpec.kind&&u.race===quickSpec.race&&
    u.hp>0&&!u.build&&!u.illusion&&!u.parent&&specReady(u,quickSpec.kind,quickSpec.race));
  if(list.length<=1)return e;
  const best=pickSpecUnit(list,at);
  if(best&&best!==e)selected=[best.id];
  return best||e;
}
function fieldOrder(p,isTouch=false){
  const atRaw=worldPos(p),at=point(clamp(atRaw.x,16,W-16),clamp(atRaw.y,16,H-16));
  const group=view(),b=entityAt(atRaw,isTouch);
  const e=group[0];
  if(!e)return;
  const dep=ore.find(o=>Math.hypot(o.x-at.x,(o.y-7-at.y)*1.25)<(o.type?28:24));
  // Здание (Штаб / Завод): ПКМ сразу задаёт точку сбора (как в StarCraft).
  if(isBuilding(e)&&group.length===1&&(e.kind==='hq'||e.kind==='factory')){
    const node=e.kind==='hq'&&dep?dep.i:undefined;
    const reason=issue('rally',[e],{p:at,node});
    if(reason){warn(reason);return;}
    toast(node===undefined?'Точка сбора назначена':'Новые дроны начнут добычу · '+MINE_NAMES[dep.type]);
    audio.play('move');return;
  }
  if(e.kind==='drone'&&e.race===0&&b&&b.team===me&&b.unionBuild&&b.build>0){
    const err=issue('repairTarget',[e],{enemy:b.id});
    if(err)warn(err);else{toast('Продолжение стройки',CYAN);audio.play('ok');}
    return;
  }
  if(e.kind==='drone'&&e.race===0&&group.length===1&&!e.illusion&&b&&b!==e&&game.allied(b.team,me)&&!b.build&&!b.illusion&&!b.cloaked&&!b.buried&&b.hp<game.maxHP(b)){
    const err=issue('repairTarget',[e],{enemy:b.id});
    if(err)warn(err);
    else{
      game.emit('waypoint',b,{},.75);
      toast('Ремонт · '+game.name(b.kind,b.team,b.race)+(b.team!==me?' (Союзник)':''),LIME);
      audio.play('move');
    }
    return;
  }
  if(e.kind==='drone'&&group.length===1&&!e.illusion&&dep){
    issue('mine',[e],{node:dep.i});game.emit('waypoint',dep,{},.7);audio.play('move');return;
  }
  const hasArmed=group.some(u=>units[u.kind].damage&&!isBuilding(u));
  if(b&&!game.allied(b.team,me)&&hasArmed){send(group,'focus',b,b.id);return;}
  if(group.some(u=>!isBuilding(u))){
    const engaged=group.filter(u=>game.isEngaged(u));
    const allEngaged=engaged.length>0&&engaged.length===group.length;
    const base=hasArmed&&!allEngaged&&knownEnemyBases().find(hq=>dist(at,hq)<56);
    let nearEnemy=null;
    if(hasArmed&&!allEngaged){
      const cand=game.all.find(q=>!game.allied(q.team,me)&&q.hp>0&&game.visible(q)&&dist(at,q)<=units[q.kind].r+34);
      if(cand){
        const retreating=engaged.length>0&&engaged.every(u=>dist(at,cand)>dist(u,cand)+14);
        if(!retreating)nearEnemy=cand;
      }
    }
    if(base)send(group,'advance',base);
    else if(nearEnemy)send(group,'advance',at);
    else send(group,'move',at);
  }
}
function fieldTap(p,isTouch=false){
  const atRaw=worldPos(p),at=point(clamp(atRaw.x,16,W-16),clamp(atRaw.y,16,H-16));
  const group=view(),b=entityAt(atRaw,isTouch);
  // В стиле «Вовандепола» на ПК ЛКМ без активного режима отвечает только за выбор/снятие выделения (приказы — на ПКМ).
  if(!isTouch&&isVova()&&!mode){
    if(b&&b.team===me){
      if(b.parent){select([game.get(b.parent)]);audio.play('ok');return;}
      if(isArmy(b)&&lastTap&&lastTap.kind===b.kind&&elapsed-lastTap.time<.36){
        select(game.all.filter(q=>q.kind===b.kind&&q.race===b.race&&q.team===me&&inScreen(q)&&!q.parent));
      }else select([b]);
      lastTap={kind:b.kind,time:elapsed};audio.play('ok');return;
    }
    if(b&&b.team!==me&&game.allied(b.team,me)){
      toast('Союзник · '+TEAM[b.team]+' · '+game.name(b.kind,b.team,b.race),LIME);
      return;
    }
    if(group.length){select([]);audio.play('ok');}
    return;
  }
  if(mode==='creativePlace'){
    const cr=game.s.creative||{},pt=cr.placeTeam||0;
    const pr=validRace(cr.placeRace)?cr.placeRace:game.s.races[pt];
    const err=game.creativeSpawn(plan,pt,at,pr);
    if(err){warn(err);cursor=at;return;}
    cursor=at;audio.play('ready');save();return;
  }
  let e=group[0];
  if(!e){
    if(b&&b.team===me){
      if(b.parent){select([game.get(b.parent)]);audio.play('ok');return;}
      if(isArmy(b)&&lastTap&&lastTap.kind===b.kind&&elapsed-lastTap.time<.36){
        select(game.all.filter(q=>q.kind===b.kind&&q.race===b.race&&q.team===me&&inScreen(q)&&!q.parent));
      }else select([b]);
      lastTap={kind:b.kind,time:elapsed};audio.play('ok');
    }else if(b&&game.allied(b.team,me)){
      toast('Союзник · '+TEAM[b.team]+' · '+game.name(b.kind,b.team,b.race),LIME);
    }
    return;
  }
  const dep=ore.find(o=>Math.hypot(o.x-at.x,(o.y-7-at.y)*1.25)<(o.type?28:24));
  if(mode==='skill'){
    e=pickQuickActor(e,at);
    const target=aimEntityAt(at,q=>game.canAim(e,q,plan));
    const err=issue('skill',[e],target?{skill:plan,enemy:target.id}:{skill:plan,p:point(at.x,at.y)});
    if(err){warn(err);return;}
    const walking=Boolean(e.cast)||(lan.playing&&me!==0&&dist(e,target||at)>skills[plan].range+(target?units[target.kind].r:0));
    game.emit(target?'target':'waypoint',target||at,{},.75);
    if(walking)toast('В пути · '+skills[plan].name);
    clearMode();audio.play(walking?'move':'ready');return;
  }
  if(mode==='cannon'){
    e=pickQuickActor(e,at);
    const target=aimEntityAt(at,q=>!game.allied(q.team,me));
    const err=issue('cannon',[e],target?{enemy:target.id}:{p:point(at.x,at.y)});
    if(err){warn(err);return;}
    const walking=Boolean(e.cast)||(lan.playing&&me!==0&&dist(e,target||at)>CANNON_RANGE);
    game.emit('target',target||at,{},.75);
    if(walking)toast('В пути · Энергопушка',GOLD);
    audio.play(walking?'move':'ready');
    clearMode();return;
  }
  if(mode==='field'){
    e=pickQuickActor(e,at);
    const target=aimEntityAt(at,q=>game.allied(q.team,me)&&!q.illusion&&!q.build);
    const err=issue('support',[e],target?{enemy:target.id}:{p:point(at.x,at.y)});
    if(err){warn(err);return;}
    const walking=Boolean(e.cast)||(lan.playing&&me!==0&&dist(e,target||at)>FIELD_RADIUS-14);
    game.emit('waypoint',target||at,{},.75);
    toast(walking?'В пути · Поле лечения':'Поле лечения активно',LIME);
    audio.play(walking?'move':'ready');
    clearMode();return;
  }
  if(mode==='repair'){
    e=pickQuickActor(e,at);
    const target=aimEntityAt(at,q=>q!==e&&game.allied(q.team,me)&&!q.illusion&&!q.build&&!q.cloaked&&!q.buried&&q.hp<game.maxHP(q));
    if(e.kind==='drone'&&!target){warn('Коснитесь повреждённого своего/союзного объекта');return;}
    const err=issue('repairTarget',[e],target?{enemy:target.id}:{p:point(at.x,at.y)});
    if(err){warn(err);return;}
    game.emit('waypoint',target||at,{},.75);
    toast(target?'Ремонт · '+game.name(target.kind,target.team,target.race)+(target.team!==me?' (Союзник)':''):'В пути · Авторемонт',LIME);
    audio.play('move');
    clearMode();return;
  }
  if(mode==='retreat'){
    const target=aimEntityAt(atRaw,q=>q.kind==='hq'&&!q.illusion&&!q.build&&game.allied(q.team,me));
    if(!target){warn('Коснитесь своего или союзного штаба');return;}
    const dest=game.nav.free(point(target.x,target.y+57),target)||target;
    send(group,'move',dest);
    toast(target.team===me?'К своей базе':'К базе союзника · '+TEAM[target.team],target.team===me?CYAN:LIME);
    return;
  }
  if(mode==='guard'){
    const target=aimEntityAt(atRaw,q=>game.allied(q.team,me)&&!q.illusion&&!q.parent&&(group.length>1||q.id!==e.id),isTouch);
    const guards=group.filter(u=>(!target||u.id!==target.id)&&!isBuilding(u)&&!u.build&&!u.parent);
    if(target){
      const err=issue('guard',guards,{enemy:target.id});
      if(err){warn(err);return;}
      game.emit('waypoint',target,{},.75);
      toast((isBuilding(target)?'Охрана здания · ':'Охрана · ')+game.name(target.kind,target.team,target.race)+(target.team!==me?' (Союзник)':''),CYAN);
      audio.play('move');
      if(target.team===me&&guards.length&&group.length>1)select([target]);
      else clearMode();
      return;
    }
    const err=issue('guard',guards,{p:at});
    if(err){warn(err);return;}
    game.emit('waypoint',at,{},.75);
    toast('Охрана позиции',CYAN);
    audio.play('move');clearMode();
    return;
  }
  if(mode==='strike'){
    const target=aimEntityAt(at,q=>!game.allied(q.team,me)&&isBuilding(q));
    if(!target){
      warn('Нужно видимое здание врага. Разведайте цель шпионом');return;
    }
    const reason=issue('launch',[e],{enemy:target.id});
    if(reason){warn(reason);return;}
    audio.play('heavy');clearMode();return;
  }
  if(mode==='place'){
    const snapG=plan==='gas'?game.gasNodeAt(at,48):null;
    const placePos=snapG?point(snapG.x,snapG.y):at;
    const before=game.buildings.length;
    const failure=issue('build',[e],{kind:plan,p:placePos});
    if(failure){warn(failure);cursor=placePos;return;}
    const builtNow=game.buildings.length>before;
    if(!builtNow&&(plan==='hq'||plan==='gas')){
      game.emit('waypoint',placePos,{},.8);
      toast('Дрон идёт строить · '+game.name(plan,me,e.race),LIME);
      audio.play('move');
    }else{
      toast(game.name(plan,me,e.race)+' строится');
      audio.play('ready');
    }
    clearMode();return;
  }
  if(mode==='rally'){
    const gasNode=b?.kind==='gas'&&Number.isInteger(b.gasNode)?b.gasNode:undefined;
    const node=e.kind==='hq'?(gasNode!==undefined?gasNode:dep?dep.i:undefined):undefined;
    const rPos=node!==undefined&&ore[node]?point(ore[node].x,ore[node].y):at;
    const reason=issue('rally',[e],{p:rPos,node});
    if(reason){warn(reason);return;}
    toast(node===undefined?'Точка сбора назначена':'Новые дроны начнут добычу · '+MINE_NAMES[ore[node].type]);
    clearMode();audio.play('move');return;
  }
  if(mode==='dismantle'){
    const target=aimEntityAt(at,q=>isBuilding(q)&&!game.allied(q.team,me));
    const err=issue('dismantle',[e],target?{enemy:target.id}:{p:point(at.x,at.y)});
    if(err){warn(err);return;}
    game.emit('target',target||at,{},.75);
    toast(target?'Разборка · '+game.name(target.kind,target.team,target.race):'В пути · Разборка',GOLD);
    audio.play('move');clearMode();return;
  }
  if(mode==='patrol'){send(group,'patrol',at);toast('Патрулирование',LIME);return;}
  if(mode==='advance'){send(group,'advance',at);return;}
  if(e.kind==='drone'&&e.race===0&&b&&b.team===me&&b.unionBuild&&b.build>0){
    const err=issue('repairTarget',[e],{enemy:b.id});
    if(err)warn(err);else{toast('Продолжение стройки',CYAN);audio.play('ok');}
    return;
  }
  if(e.repair&&b&&b!==e&&game.allied(b.team,me)&&!b.illusion&&!b.build&&!b.cloaked&&!b.buried&&b.hp<game.maxHP(b)){
    const err=issue('repairTarget',[e],{enemy:b.id});
    if(err)warn(err);else toast('Ремонт · '+game.name(b.kind,b.team,b.race)+(b.team!==me?' (Союзник)':''),LIME);
    return;
  }
  // Прямой клик по союзному (чужому в союзе) объекту: не захватываем управление; охрана — только через кнопку «Охрана».
  if(b&&b.team!==me&&game.allied(b.team,me)){
    if(e.kind==='drone'&&e.race===0&&group.length===1&&!e.illusion&&!b.build&&!b.illusion&&!b.cloaked&&!b.buried&&b.hp<game.maxHP(b)){
      const err=issue('repairTarget',[e],{enemy:b.id});
      if(err)warn(err);
      else{
        game.emit('waypoint',b,{},.75);
        toast('Ремонт союзника · '+game.name(b.kind,b.team,b.race),LIME);
        audio.play('move');
      }
      return;
    }
    toast('Союзник · '+TEAM[b.team]+' · '+game.name(b.kind,b.team,b.race),LIME);
    return;
  }
  if(b&&b.team===me){
    // Клик выбранным дроном по своей готовой газовой станции сразу отправляет его добывать газ.
    if(e.kind==='drone'&&group.length===1&&!e.illusion&&b.kind==='gas'&&!b.build&&!b.illusion&&Number.isInteger(b.gasNode)){
      const err=issue('mine',[e],{node:b.gasNode});
      if(err)warn(err);
      else{game.emit('waypoint',b,{},.7);audio.play('move');}
      return;
    }
    // Не перехватываем клик на автономных пчёл/перехватчиков (b.parent), когда игрок отдаёт приказ выбранному отряду.
    if(b.parent){
      if(!group.length||isBuilding(e)){select([game.get(b.parent)]);audio.play('ok');return;}
    }else{
      if(isArmy(b)&&lastTap&&lastTap.kind===b.kind&&elapsed-lastTap.time<.36){
        select(game.all.filter(q=>q.kind===b.kind&&q.race===b.race&&q.team===me&&inScreen(q)&&!q.parent));
      }else select([b]);
      lastTap={kind:b.kind,time:elapsed};audio.play('ok');return;
    }
  }
  lastTap=null;
  if(e.kind==='drone'&&group.length===1&&!e.illusion&&dep){
    const err=issue('mine',[e],{node:dep.i});
    if(err)warn(err);
    else{game.emit('waypoint',dep,{},.7);audio.play('move');}
    return;
  }
  const hasArmed=group.some(u=>units[u.kind].damage&&!isBuilding(u));
  if(b&&!game.allied(b.team,me)&&hasArmed){send(group,'focus',b,b.id);return;}
  if(group.some(u=>!isBuilding(u))){
    const engaged=group.filter(u=>game.isEngaged(u));
    const allEngaged=engaged.length>0&&engaged.length===group.length;
    const base=hasArmed&&!allEngaged&&knownEnemyBases().find(hq=>dist(at,hq)<56);
    let nearEnemy=null;
    if(hasArmed&&!allEngaged){
      const cand=game.all.find(q=>!game.allied(q.team,me)&&q.hp>0&&game.visible(q)&&dist(at,q)<=units[q.kind].r+34);
      if(cand){
        // Если часть отряда в бою, но точка клика дальше от врага, чем сами сражающиеся юниты — это отступление ('move').
        const retreating=engaged.length>0&&engaged.every(u=>dist(at,cand)>dist(u,cand)+14);
        if(!retreating)nearEnemy=cand;
      }
    }
    if(base)send(group,'advance',base);
    else if(nearEnemy)send(group,'advance',at);
    else send(group,'move',at);
    return;
  }
  if(dep)toast('Выберите дрона и коснитесь месторождения');
  else if(b&&!game.allied(b.team,me))toast('Выберите армию, затем цель');
  else if(e.kind==='tower')toast('Турель автоматически атакует цели в радиусе');
  else if(e.kind==='relay')toast('Реактор добавляет 8 мест для техники');
  else if(e.kind==='factory')toast('Коснитесь машины внизу, чтобы добавить её в очередь');
  else toast('Выберите постройку или закажите дрона внизу');
}
function mapPan(p){
  const {x,y,w,h}=mapBox;centerOn({x:(p.x-x)*W/w,y:(p.y-y)*H/h});
}
function loc(ev){
  const rect=canvas.getBoundingClientRect();
  return {x:(ev.clientX-rect.left)/scale,y:(ev.clientY-rect.top)/scale};
}
function gesture(){
  const [a,b]=Array.from(pointers.values());
  return {dist:Math.max(5,Math.hypot(b.x-a.x,b.y-a.y)),pos:point((b.x+a.x)/2,(b.y+a.y)/2)};
}
function down(ev){
  if(!ready||(game.s.result&&!modal))return;
  ev.preventDefault();audio.start();
  if(canvas.setPointerCapture)canvas.setPointerCapture(ev.pointerId);
  const p=loc(ev);
  pointers.set(ev.pointerId,p);
  if(pointers.size>1){
    drag=null;marquee=null;pressed='';
    if(!modal)pinch=gesture();return;
  }
  const button=hit(p);
  const isMouse=ev.pointerType==='mouse';
  const mouseBtn=isMouse?ev.button:0;
  drag={start:p,prev:p,button,at:performance.now(),moved:false,isMouse,mouseBtn,shift:Boolean(ev.shiftKey)};
  if(mouseBtn===2||mouseBtn===1){
    drag.button=null;
    return;
  }
  if(button){
    pressed=button.id;
    if(button.drag){button.drag(p,button);draw();}
    else if(pressed==='map')mapPan(p);
  }else{
    if(tacticsOpen)tacticsOpen=false;
    if(mineOpen)mineOpen=false;
    if(mode==='place'||mode==='creativePlace')cursor=worldPos(p);
  }
}
function move(ev){
  const p=loc(ev);
  if(ev.pointerType==='mouse'){mousePos.x=p.x;mousePos.y=p.y;mousePos.inside=true;}
  if(!pointers.has(ev.pointerId)){
    if((mode==='place'||mode==='creativePlace')&&ev.pointerType==='mouse')cursor=worldPos(p);
    return;
  }
  pointers.set(ev.pointerId,p);
  if(pinch&&pointers.size>=2){
    const cur=gesture();
    zoomAt(cur.dist/pinch.dist,pinch.pos);
    centerOn({x:cam.x-(cur.pos.x-pinch.pos.x)/z,y:cam.y-(cur.pos.y-pinch.pos.y)/z});
    pinch=cur;return;
  }
  if(!drag)return;
  if(drag.button&&drag.button.drag){
    drag.moved=true;drag.button.drag(p,drag.button,p.y-drag.prev.y);drag.prev=p;draw();return;
  }
  const a=drag.start;
  if(!drag.moved&&Math.hypot(p.x-a.x,p.y-a.y)<(drag.isMouse?9:13))return;
  // На ПК: зажатая ЛКМ выделяет юнитов рамкой; СКМ (и ПКМ в стиле Даняндепола) перемещает камеру.
  // На сенсорном экране: перетаскивание двигает камеру, удержание 340 мс открывает рамку.
  if(!marquee&&!drag.moved&&!drag.button&&!mode&&
     ((drag.isMouse&&drag.mouseBtn===0)||(!drag.isMouse&&performance.now()-drag.at>340)))
    marquee={x:a.x,y:a.y,x2:p.x,y2:p.y};
  drag.moved=true;
  if(drag.button){
    if(drag.button.id==='map')mapPan(p);
    else if(!hit(p)||hit(p).id!==pressed)pressed='';
  }else if(marquee){marquee.x2=p.x;marquee.y2=p.y;}
  else if(!(drag.isMouse&&drag.mouseBtn===2&&isVova()))centerOn({x:cam.x-(p.x-drag.prev.x)/z,y:cam.y-(p.y-drag.prev.y)/z});
  drag.prev=p;
}
function up(ev){
  if(!pointers.has(ev.pointerId))return;
  pointers.delete(ev.pointerId);
  if(pinch){if(pointers.size<2)pinch=null;return;}
  if(!drag)return;
  const p=loc(ev), old=drag;drag=null;pressed='';
  if(!modal&&(!old.button||!['pause','mission','lan','setup','creative'].includes(old.button.id)))game.s.engaged=true;
  if(marquee){
    const {x,y,x2,y2}=marquee;marquee=null;
    const inBox=e=>{const v=screenPos(e);return e.team===me&&!e.inside&&(v.x-x)*(v.x-x2)<=0&&(v.y-y)*(v.y-y2)<=0;};
    let list=game.all.filter(e=>isArmy(e)&&inBox(e));
    if(!list.length)list=game.all.filter(e=>e.kind==='drone'&&!e.illusion&&inBox(e));
    if(list.length){select(list);audio.play('ok');}
    else if(old.isMouse&&!modal&&view().length&&performance.now()-old.at<185&&Math.hypot(x2-x,y2-y)<26){
      fieldTap(p,false);
    }else toast('В рамке нет юнитов',GOLD);
  }else if(old.mouseBtn===2&&(!old.moved||isVova())&&!modal){
    if(mapBox&&p.x>=mapBox.x&&p.x<=mapBox.x+mapBox.w&&p.y>=mapBox.y&&p.y<=mapBox.y+mapBox.h){
      sendMapPing(p);
    }else if(mode){clearMode();audio.play('ok');}
    else if(isVova()){
      if(view().length)fieldOrder(p,false);
    }else if(view().length){select([]);audio.play('ok');}
  }else if(old.mouseBtn===1||(old.mouseBtn===2&&old.moved)){
    // Camera pan only.
  }else if(old.button){
    if(old.button.drag){
      old.button.drag(p,old.button);
      if(old.button.id==='volSfx')audio.play('ok');
      if(old.button.id==='volPing')audio.playPing();
      save();
    }else{
      const area=hit(p);
      if(area&&area.id===old.button.id&&area.act){
        audio.play('ok');area.act();
      }
    }
  }else if(!old.moved&&!modal)fieldTap(p,!old.isMouse);
  if(!modal&&['skill','cannon','field','repair','repairList','dismantle'].includes(mode)&&view().length!==1)clearMode();
  if(!modal&&['guard','retreat','assaultList'].includes(mode)&&!view().length)clearMode();
  if(!modal)save();
  draw();
}
function nextFrame(now){
  const dt=Math.max(0,Math.min(.12,(now-lastTick)/1000));lastTick=now;
  elapsed+=dt;
  lan.poll();
  if(!modal||(lan.playing&&modal!=='win'&&modal!=='lose')){
    if(!game.s.engaged){
      // Let the miners reach their deposits while the match clock waits for input.
      for(const e of game.all)if(e.kind==='drone'&&e.mining===0)game.mine(e,Math.max(.001,dt));
    }
    if(game.s.engaged){
      if(lan.playing&&me!==0){
        lan.animate(dt);
      }else{
        if(lan.playing&&game.s.paused){
          carry=0;
          for(const f of game.effects)f.t+=dt;
          if(game.effects.length)game.effects=game.effects.filter(f=>f.t<f.life);
          if(elapsed-lan.lastSync>=.5)lan.broadcast();
        }else{
          carry+=dt*speed;
          while(carry>=STEP){game.step();carry-=STEP;}
          if(lan.playing&&!transition&&(elapsed-lan.lastSync>=.062||game.s.result))lan.broadcast();
        }
      }
      for(const f of game.effects)if(!f.processed){
        f.processed=true;

        if(f.type==='nova')audio.play('boom');
        if(f.type==='pulse'&&inScreen(f))audio.play('ready');
        if(inScreen(f)&&(f.type==='boom'||f.type==='shot')){
          audio.play(f.heavy?'heavy':f.type);
        }
      }
      for(const m of game.events){
        if(m.team!==me){
          if(lan.playing&&me===0&&lan.slots[m.team]>0)lan.send(lan.slots[m.team],{op:'note',text:m.text,sound:m.sound});
          continue;
        }
        if(m.sound==='alarm')game.alarm=2;
        toast(m.text,m.sound==='alarm'||m.sound==='error'?GOLD:CYAN);audio.play(m.sound);
      }
      game.events.length=0;
      const first=selected[0],hadSel=selected.length>0;
      selected=selected.filter(id=>game.get(id)?.team===me);
      if(first!==selected[0]||mode&&game.get(selected[0])?.fearUntil>game.s.time)clearMode();
      if(hadSel&&!selected.length&&!manualDeselect&&game.hq(me))select([game.hq(me)]);
      if(spectating())clearMode();
      if(game.s.result){
        if(!transition){
          modal='';transition=elapsed+.84;
          centerOn(game.s.lastBase||basePos[game.s.removed[game.s.removed.length-1]]||basePos[me]);
          save();resetTouches();
        }
        if(elapsed>=transition){openModal(game.s.result);audio.play(game.s.result);}
      }
      if(elapsed-lastSave>4)save();
    }
    if(!modal&&(keysDown.size||(isVova()&&mousePos.inside))){
      let kx=0,ky=0;
      if(keysDown.has('ArrowLeft')||keysDown.has('KeyA'))kx-=1;
      if(keysDown.has('ArrowRight')||keysDown.has('KeyD'))kx+=1;
      if(keysDown.has('ArrowUp')||keysDown.has('KeyW'))ky-=1;
      if(keysDown.has('ArrowDown')||keysDown.has('KeyS'))ky+=1;
      if(kx||ky){
        const panSpeed=540/Math.max(.5,z)*dt;
        centerOn({x:cam.x+kx*panSpeed,y:cam.y+ky*panSpeed});
      }else if(isVova()&&mousePos.inside&&!marquee){
        const edge=Math.max(14,Math.min(sw,sh)*.026);
        let ex=0,ey=0;
        if(mousePos.x<=edge)ex=-1;else if(mousePos.x>=sw-edge)ex=1;
        if(mousePos.y<=edge)ey=-1;else if(mousePos.y>=sh-edge)ey=1;
        if(ex||ey){
          const panSpeed=520*ctrlPrefs.edgeSens/Math.max(.5,z)*dt;
          centerOn({x:cam.x+ex*panSpeed,y:cam.y+ey*panSpeed});
        }
      }
    }
    if(drag&&!drag.button&&!drag.moved&&!mode&&!marquee&&drag.mouseBtn===0&&performance.now()-drag.at>340){
      const a=drag.start; marquee={x:a.x,y:a.y,x2:a.x+1,y2:a.y+1};
    }
  }
  if(!modal||modal==='title'||lastView!==modal+pressed+helpPage||lan.playing&&!game.s.result)draw();
  lastView=modal+pressed+helpPage;
  requestAnimationFrame(nextFrame);
}
async function init(){
  const loading=document.getElementById('loading');
  try{
    resize();restore();
    await Promise.all([loadArt(),document.fonts.load('16px Exo'),document.fonts.load('16px Russo')]);
    function layout(){
      resize();resetTouches();
      if(!game.s.engaged)cameraStart();
      if(!modal&&!lan.active&&game.s.engaged&&matchMedia('(orientation:portrait) and (pointer:coarse)').matches)background();
      draw();
    }
    window.addEventListener('resize',layout);
    if(window.ResizeObserver){
      const observer=new ResizeObserver(()=>{
        const {width,height}=canvas.getBoundingClientRect();
        if(Math.abs(width-sw*scale)>.5||Math.abs(height-sh*scale)>.5)layout();
      });
      observer.observe(canvas);
    }
    window.addEventListener('pagehide',background);
    window.addEventListener('blur',background);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)background();});
    canvas.addEventListener('pointerdown',down);
    canvas.addEventListener('pointermove',move);
    canvas.addEventListener('pointerup',up);
    canvas.addEventListener('pointercancel',resetTouches);
    canvas.addEventListener('pointerleave',()=>{mousePos.inside=false;});
    window.addEventListener('blur',()=>{mousePos.inside=false;});
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const p=loc(e);
      if(modal&&scrollChangelogAt(p,e.deltaY)){draw();return;}
      if(!modal)zoomAt(Math.exp(-clamp(e.deltaY,-260,260)*.0015),p);
    },{passive:false});
    window.addEventListener('keydown',e=>{
      if(e.code==='F11'){
        e.preventDefault();
        if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});
        else document.exitFullscreen?.().catch(()=>{});
        return;
      }
      if(modal==='creative'&&creativePad){
        if(/^[0-9.]$/.test(e.key)||e.key==='Backspace'){creativePadKey(e.key);e.preventDefault();return;}
        if(e.key==='Enter'){creativePadApply();e.preventDefault();return;}
      }
      if(modal==='join'&&(/^[0-9.]$/.test(e.key)||e.key==='Backspace')){
        lanKey(e.key);return;
      }
      if(e.key==='Escape'){
        if(modal==='pause')closeModal();else window.gameBack();e.preventDefault();return;
      }
      if(!modal){
        if(e.code==='Space'){e.preventDefault();focusHub();draw();return;}
        if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
          keysDown.add(e.code);return;
        }
        if(e.code==='KeyQ'){if(cycleBuilding(-1)){draw();return;}}
        if(e.code==='KeyE'){if(cycleBuilding(1)){draw();return;}}
        if(e.code==='KeyH'){focusHub();draw();return;}
        const dm=/^Digit([1-4])$/.exec(e.code);
        if(dm){
          const n=Number(dm[1]);
          if(e.ctrlKey||e.metaKey){
            e.preventDefault();
            ctrlGroups[n]=selected.slice();
            toast(ctrlGroups[n].length?'Группа '+n+' закреплена ('+ctrlGroups[n].length+')':'Группа '+n+' очищена',CYAN);
            audio.play('ok');draw();return;
          }
          const list=ctrlGroups[n].map(id=>game.get(id)).filter(u=>u&&u.team===me&&u.hp>0);
          ctrlGroups[n]=list.map(u=>u.id);
          if(list.length){
            select(list);
            if(lastGroupTap.n===n&&elapsed-lastGroupTap.at<.45)focusArmy(list);
            lastGroupTap={n,at:elapsed};
            audio.play('ok');draw();return;
          }
          if(n===1){focusHub();draw();return;}
          if(n===2){selectAll();draw();return;}
        }
        if(!e.ctrlKey&&!e.altKey&&!e.metaKey){
          const ai=ACT_CODES.indexOf(e.code);
          if(ai>=0&&typeof bottomHotkeys[ai]==='function'){
            e.preventDefault();audio.play('ok');bottomHotkeys[ai]();draw();return;
          }
        }
        if(e.key==='Delete'){select([]);audio.play('ok');draw();return;}
      }
    });
    window.addEventListener('keyup',e=>{keysDown.delete(e.code);});
    window.addEventListener('blur',()=>{keysDown.clear();});
    draw();ready=true;loading.style.display='none';
    lastTick=performance.now();requestAnimationFrame(nextFrame);
  }catch(err){
    console.error(err);loading.textContent='Не удалось загрузить игру. Проверьте файлы и обновите браузер или систему.';
  }
}
init();

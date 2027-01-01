// node tests/bots.cjs [матчей] [фильтр JSON]: боты против ботов на всех ядрах, сводка по балансу.
// Пример: node tests/bots.cjs 70 '{"n":2,"level":3,"races":[0,1]}' сравнит Союз и Люменов на «Маршале».
// PF_ENGINE=путь/к/engine.js прогоняет те же карты на другой версии игры.
'use strict';
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const os=require('node:os');
const {fork}=require('node:child_process');

const RACES=['Союз','Люмены','Хитары'],MINUTES=25;

function seed(s){
  let x=s>>>0||1;
  Math.random=()=>{
    x=(x+0x6D2B79F5)>>>0;
    let t=Math.imul(x^(x>>>15),x|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

function load(){
  const source=readFileSync(process.env.PF_ENGINE||join(__dirname,'../web/engine.js'),'utf8');
  return new Function(`let elapsed=0,lastView='';const TAU=Math.PI*2;let game;${source}
    return (n,area,races,levels,seed,ore)=>{
      game=new Match(1,null,n,races,area,false,levels,undefined,null,null,null,seed,ore);
      for(const t of Object.keys(levels))game.s.bots[t]=levels[t];
      return game;
    };`)();
}

// Номер матча задаёт всё: карту, расы, уровни и случайные числа, поэтому матч можно повторить.
function play(create,i,opt){
  seed(i*7919+13);
  const n=opt.n||[2,2,3,4][i%4],area=opt.area||[1,2,4,1,2,1,4,8][(i>>2)%8];
  const level=opt.level??[3,3,2,3,1,2,3,0][(i>>1)%8];
  const races=opt.races?(i%2?opt.races.slice().reverse():opt.races.slice()):
    Array.from({length:n},(_,t)=>(i*(t*2+1)+t+(i>>3))%3);
  const out={i,n,area,races,count:{},first:{}};
  let g;
  try{
    g=create(n,area,races,Object.fromEntries(races.map((_,t)=>[t,level])),i*104729+7,i*40503+7);
    const mark=key=>{
      out.count[key]=(out.count[key]||0)+1;
      out.first[key]??=g.s.time;
    };
    // Считаем удачные вызовы: правила возвращают пустую строку, когда приказ принят.
    const watch=(name,fn)=>{
      const old=g[name];
      if(typeof old!=='function')return;
      g[name]=function(...args){const result=old.apply(this,args);fn(result,...args);return result;};
    };
    watch('launch',r=>{if(!r)mark('залп');});
    watch('labResearch',(r,b,key)=>{if(!r)mark(key==='nova'?'ступень «Новы»':'умение');});
    watch('research',(r,b,key)=>{if(!r)mark(key==='cooling'?'охлаждение':'улучшение');});
    watch('overheat',()=>mark('перегрев'));
    for(let tick=1;g.s.time<MINUTES*60&&!g.s.result&&g.s.winner<0;tick++){
      g.step();g.events.length=0;
      if(tick%25)continue;
      for(const u of g.all)if(!Number.isFinite(u.x+u.y+u.hp))throw Error('NaN: '+u.kind+' '+u.order);
      for(const [a,b] of g.s.stock)if(!(a>=-.001&&b>=-.001))throw Error(`отрицательный запас ${a} / ${b}`);
    }
    out.winner=g.s.winner;
  }catch(e){out.error=String(e?.stack||e).slice(0,600);}
  out.time=g?.s?.time||0;
  return out;
}

const median=a=>a.length?a.slice().sort((x,y)=>x-y)[a.length>>1]:0;

function report(all){
  const bad=all.filter(m=>m.error),done=all.filter(m=>!m.error&&m.winner>=0);
  console.log(`Матчей ${all.length}, ошибок ${bad.length}, доиграно ${done.length}, остальные дошли до ${MINUTES} мин`);
  for(const m of bad)console.log(`  матч ${m.i}, ${m.n} игр., карта x${m.area}, ${m.time.toFixed(0)} с: ${m.error}`);
  console.log(`Длительность, медиана: ${(median(done.map(m=>m.time))/60).toFixed(1)} мин`);
  const won=[0,0,0],fair=[0,0,0],duel={};
  for(const m of done){
    won[m.races[m.winner]]++;
    for(const r of m.races)fair[r]+=1/m.n;
    if(m.n===2&&m.races[0]!==m.races[1]){
      const key=m.races.slice().sort().join('');
      (duel[key]??=[0,0,0])[m.races[m.winner]]++;
    }
  }
  console.log('Победы (при равных расах было бы): '+RACES.map((r,k)=>`${r} ${won[k]} (${fair[k].toFixed(0)})`).join(', '));
  for(const key of Object.keys(duel).sort())
    console.log('  один на один: '+[...key].map(r=>`${RACES[r]} ${duel[key][r]}`).join(' : '));
  const keys=new Set(all.flatMap(m=>Object.keys(m.count)));
  for(const key of [...keys].sort()){
    const total=all.reduce((a,m)=>a+(m.count[key]||0),0),first=all.filter(m=>key in m.first).map(m=>m.first[key]);
    console.log(`  ${key}: ${(total/all.length).toFixed(2)} на матч, впервые на ${(median(first)/60).toFixed(1)} мин`);
  }
  process.exitCode=bad.length?1:0;
}

if(process.argv[2]==='--worker'){
  const create=load(),opt=JSON.parse(process.argv[3]);
  process.on('message',i=>{if(i<0)process.exit(0);process.send(play(create,i,opt));});
  process.send(null);
}else{
  const total=Number(process.argv[2])||56,opt=JSON.parse(process.argv[3]||'{}');
  const from=opt.from||0,all=[];
  let next=from,live=Math.min(total,Math.max(1,os.cpus().length-1));
  for(let k=live;k>0;k--){
    const worker=fork(__filename,['--worker',JSON.stringify(opt)]);
    worker.on('message',m=>{if(m)all.push(m);worker.send(next<from+total?next++:-1);});
    worker.on('exit',code=>{
      if(code)console.log('Рабочий процесс завершился с кодом',code);
      if(--live===0)report(all);
    });
  }
}

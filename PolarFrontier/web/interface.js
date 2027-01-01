'use strict';
let setup={};
let hits=[],pressed='',plan='',mapBox, helpPage=0, helpBack='pause', repairPage=0, assaultPage=0, panelTx=null, quickSpec=null, lastSpecTap=null;
const APP_VERSION='3.30';
const VERSION_LOG=[
  {v:'3.30',d:'02.01.2027',items:[
    'Случайные базы: до ближайшего врага всем одинаково далеко',
    '«Нова» открывается в лаборатории: 3 ступени — до 3 орудий',
    'Перегрев штабов от залпов «Новы» и улучшение «Охлаждение»',
    'Урон с разбросом: 10 → от 6 до 16',
    'Броня выше уровня урона врага: −30% за каждый уровень',
    'На газовой станции работает один дрон, остальные ждут очереди',
    'Доход в секунду и панель прогресса справа сверху',
    'Юниты больше не слипаются и не кружат',
    'Боты используют всё новое и не срывают стройки'
  ]},
  {v:'3.29',d:'01.01.2027',items:[
    'Интерфейс в стиле каждой расы: броня Союза, золото Люменов, хитин Хитаров',
    'Новые детализированные кристаллы и иконка ресурса',
    'Чем меньше осталось в залежи, тем меньше в ней кристаллов',
    'Газ гейзеров живой: поднимается, клубится и тает',
    'Исправлено падение игры при запуске нового боя'
  ]},
  {v:'3.28',d:'01.01.2027',items:[
    'Увеличена иконка газа для визуального равенства с иконкой кристаллов'
  ]},
  {v:'3.27',d:'01.01.2027',items:[
    'Иконка ресурса газа заменена на пользовательский спрайт gas_icon.png'
  ]},
  {v:'3.26',d:'01.01.2027',items:[
    'Янтарь полностью заменён на Газ (механика как в StarCraft)',
    'Новые газовые гейзеры на карте и газовая станция для всех 3 рас',
    'Добыча газа дронами возможна только после постройки станции на гейзере',
    'Новая иконка газа, подсветка гейзеров при стройке и логика ботов'
  ]},
  {v:'3.25',d:'01.01.2027',items:[
    'В истории обновлений добавлена дата выпуска каждой версии'
  ]},
  {v:'3.24',d:'01.01.2027',items:[
    'Лента всех обновлений с прокруткой (колёсико мыши и свайп)',
    'Разделительная линия под каждой версией для удобства чтения'
  ]},
  {v:'3.23',d:'01.01.2027',items:[
    'Мягкий полярный туман войны без грозовых жил и полос на стыках',
    'Туман привязан к карте — ноль рывков при зуме и панораме'
  ]},
  {v:'3.22',d:'01.01.2027',items:[
    'Исправлено отображение полного живого тумана войны через маску'
  ]},
  {v:'3.21',d:'01.01.2027',items:[
    'Живой движущийся полярный туман войны на карте и мини-карте',
    'В творческом режиме можно полностью убрать туман для себя'
  ]},
  {v:'3.20',d:'01.01.2027',items:[
    'Стилизованное главное меню при входе в игру с живым фоном',
    'Витрина трёх рас, быстрый бой и быстрые переключатели настроек'
  ]},
  {v:'3.19',d:'01.01.2027',items:[
    'Устранён лаг и высокий пинг у клиентов по Wi-Fi и сети (16 Гц)',
    'Мгновенный SSE-поток на ПК, Low-Latency Wi-Fi Lock на Android',
    'Сжатие пакетов на 65% + плавная интерполяция движения'
  ]},
  {v:'3.18',d:'01.01.2027',items:[
    'Боты не видят базы сквозь туман — ищут игроков и 2-е базы',
    'Поисковые отряды ботов оценивают шанс победы (штурм/отход)'
  ]},
  {v:'3.17',d:'31.12.2026',items:[
    'Группы отрядов: Ctrl+1..4 закрепить, 1..4 выбрать (2× — камера)',
    'Хоткеи панели юнита: Z, X, C, V, B, N (работают на RU и EN)'
  ]},
  {v:'3.16',d:'31.12.2026',items:[
    'Полный туман войны (как в StarCraft) + общий обзор союзников',
    'Исправлен баг появления руды под зданиями',
    'Охрана позиции с возвратом на место; Друид умеет охранять',
    'Индикатор сигнала и пинга (мс) на верхней панели в сети'
  ]},
  {v:'3.15',d:'30.12.2026',items:[
    'Стили управления «Вовандепола» (ПКМ + край) и «Даняндепола»',
    'Настройка чувствительности прокрутки у края экрана'
  ]},
  {v:'3.14',d:'30.12.2026',items:[
    'Анимированные пинги по миникарте (ПКМ) со звуком для союзников',
    'Отдельный слайдер громкости пингов в меню'
  ]},
  {v:'3.13',d:'30.12.2026',items:[
    'Точные хитбоксы выделения юнитов по размеру моделей'
  ]},
  {v:'3.12',d:'30.12.2026',items:[
    'Автораспределение дронов на кристаллы и янтарь с квотами'
  ]},
  {v:'3.11',d:'30.12.2026',items:[
    'Улучшенное движение юнитов, строй без перекрещивания и разъезд дронов'
  ]},
  {v:'3.10',d:'30.12.2026',items:[
    'Исправлено зависание и нехватка памяти (OOM) в долгих сетевых боях'
  ]},
  {v:'3.9',d:'27.12.2026',items:[
    'Умный выбор целей у ботов, честная экономика и обязательная лаборатория',
    'Случайная расстановка жил без демаскировки баз в тумане'
  ]},
  {v:'3.8',d:'26.12.2026',items:[
    'Выбор вражеской базы при «Штурме» и базы союзника при «К базе»'
  ]},
  {v:'3.7',d:'26.12.2026',items:[
    'Скрытие неразведанных баз врага, случайный спавн и карта «Континент ×12»'
  ]}
];
let changelogScroll=0, changelogMax=0, changelogRect=null;
function wrapTextLines(str,maxChars){
  const words=str.split(' ');
  const lines=[];
  let cur='';
  for(const wd of words){
    const next=cur?cur+' '+wd:wd;
    if(next.length>maxChars){if(cur)lines.push(cur);cur='  '+wd;}
    else cur=next;
  }
  if(cur)lines.push(cur);
  return lines;
}
function scrollChangelogAt(p,deltaY){
  if(!changelogRect||changelogMax<=0)return false;
  const r=changelogRect;
  if(p.x<r.x||p.x>r.x+r.w||p.y<r.y||p.y>r.y+r.h)return false;
  changelogScroll=clamp(changelogScroll+deltaY*.65,0,changelogMax);
  return true;
}
const ACT_KEYS=['Z','X','C','V','B','N'];
let bottomHotkeys=[];
function drawVersionCard(l,t,h){
  const w=244;
  plate(l-3,t-3,w+6,h+6,'#050d1c','#30465c',16,2.2);
  plate(l,t,w,h,grad(t,h,'#182d44','#081526'),'#5d829d',14,1.3);
  label('ОБНОВЛЕНИЯ',l+w/2,t+24,16,CYAN,'center','Russo',w-24);
  const bodyTop=t+40, bodyH=Math.max(40,h-54);
  // Сначала раскладываем все версии и считаем общую высоту для прокрутки.
  let totalH=6;
  const blocks=[];
  for(let idx=0;idx<VERSION_LOG.length;idx++){
    const entry=VERSION_LOG[idx];
    const startY=totalH;
    totalH+=44; // Заголовок версии + дата + прочерк под ними
    const wrapped=[];
    for(const item of entry.items){
      const lns=wrapTextLines('• '+item,28);
      for(const ln of lns){wrapped.push(ln);totalH+=15.5;}
      totalH+=4;
    }
    totalH+=10;
    blocks.push({entry,isLatest:idx===0,startY,wrapped});
  }
  changelogMax=Math.max(0,totalH-bodyH);
  changelogScroll=clamp(changelogScroll,0,changelogMax);
  // Сохраняем экранный прямоугольник карточки для обработки колёсика мыши.
  if(panelTx){
    const {k,cx,cy,ox,oy}=panelTx;
    changelogRect={x:cx+(l-ox)*k,y:cy+(t-oy)*k,w:w*k,h:h*k};
  }else{
    changelogRect={x:l,y:t,w,h};
  }

  c.save();
  c.beginPath();
  c.rect(l+4,bodyTop,w-14,bodyH);
  c.clip();
  const baseY=bodyTop-changelogScroll;
  for(const bl of blocks){
    let yy=baseY+bl.startY;
    const titleY=yy+11;
    const dateY=yy+26;
    const lineY=yy+37;
    if(yy+bl.wrapped.length*20+62>=bodyTop&&yy<=bodyTop+bodyH+10){
      const vCol=bl.isLatest?CYAN:GOLD;
      label('ВЕРСИЯ '+bl.entry.v,l+w/2-2,titleY,bl.isLatest?17.5:15.5,vCol,'center','Russo',w-28);
      if(bl.entry.d)label(bl.entry.d,l+w/2-2,dateY,11,DIM,'center','Exo',w-28);
      line(l+24,lineY,l+w-28,lineY,bl.isLatest?'#58eeffaa':'#4e6d88aa',1.5);
    }
    yy+=49;
    for(const ln of bl.wrapped){
      if(yy>=bodyTop-16&&yy<=bodyTop+bodyH+16){
        label(ln,l+12,yy,12,bl.isLatest?WHITE:'#c4d7e6','left','Exo',w-30);
      }
      yy+=15.5;
    }
  }
  c.restore();

  // Мягкий градиент снизу, если есть скрытые ниже прошлые версии.
  if(changelogScroll<changelogMax-2){
    const fade=c.createLinearGradient(0,bodyTop+bodyH-26,0,bodyTop+bodyH);
    fade.addColorStop(0,'rgba(8,21,38,0)');
    fade.addColorStop(1,'rgba(8,21,38,.92)');
    c.fillStyle=fade;
    c.fillRect(l+4,bodyTop+bodyH-26,w-14,26);
  }
  // Полоса прокрутки справа.
  if(changelogMax>0){
    const trX=l+w-8, trY=bodyTop+2, trH=bodyH-4;
    plate(trX,trY,4,trH,'#050e1a','#253c52',2,.7);
    const thumbH=Math.max(24,trH*bodyH/totalH);
    const thumbY=trY+(trH-thumbH)*(changelogScroll/changelogMax);
    plate(trX,thumbY,4,thumbH,CYAN,CYAN,2,.5);
  }
  // Зона свайпа/перетаскивания для прокрутки (на телефоне и мышью).
  zone('changelogScroll',l,bodyTop,w,bodyH,null,(_p,_z,dy)=>{
    if(dy&&changelogMax>0){
      const k=panelTx?panelTx.k:1;
      changelogScroll=clamp(changelogScroll-dy/Math.max(.35,k),0,changelogMax);
    }
  });
}
function drawSignalBadge(x,y,ms){
  const bars=ms<=45?4:ms<=100?3:ms<=180?2:1;
  const col=bars===4?LIME:bars===3?CYAN:bars===2?GOLD:RED;
  for(let i=0;i<4;i++){
    const bh=4+i*3;
    fill(x+i*5,y+8-bh,3.5,bh,i<bars?col:'#283f54');
  }
  label(ms+' мс',x+24,y+1,13,col,'left','Russo',52);
}
let creativeTab=0, creativeUnitIdx=0, creativePad=null, tacticsOpen=false, mineOpen=false;
const mapPings=[];
function addMapPing(x,y,team=me){
  if(!game||!game.allied(team,me))return;
  if(mapPings.length>=12)mapPings.shift();
  mapPings.push({x:clamp(x,0,W),y:clamp(y,0,H),team,at:elapsed,life:1.9});
  audio.playPing();
}
function sendMapPing(p){
  if(!mapBox||!game)return;
  const wx=clamp((p.x-mapBox.x)*W/mapBox.w,0,W);
  const wy=clamp((p.y-mapBox.y)*H/mapBox.h,0,H);
  addMapPing(wx,wy,me);
  if(lan.playing&&!game.s.result){
    if(me===0){
      for(let i=1;i<lan.slots.length;i++){
        if(lan.slots[i]>0&&game.allied(i,0)){
          lan.send(lan.slots[i],{op:'ping',x:Math.round(wx),y:Math.round(wy),team:0});
        }
      }
    }else{
      lan.send(0,{op:'ping',x:Math.round(wx),y:Math.round(wy)});
    }
  }
}
const CREATIVE_UNITS=['all','scout','tank','wing','spy','healer','cruiser','escort','drone','tower','gas','nova','hq'];
const safeW=()=>sw-safe.l-safe.r;
const safeH=()=>sh-safe.t-safe.b;
const safeCX=()=>safe.l+safeW()/2;
const safeCY=()=>safe.t+safeH()/2;
function withPanelScale(w,h,fn){
  const k=Math.min(1,(safeW()-16)/w,(safeH()-16)/h);
  const cx=safeCX(),cy=safeCY();
  const prev=panelTx;
  panelTx={k,cx,cy,ox:sw/2,oy:sh/2};
  c.save();
  c.translate(cx,cy);c.scale(k,k);c.translate(-sw/2,-sh/2);
  try{fn();}
  finally{c.restore();panelTx=prev;}
}
function zone(id,x,y,w,h,act,drag){
  if(panelTx){
    const {k,cx,cy,ox,oy}=panelTx;
    x=cx+(x-ox)*k;y=cy+(y-oy)*k;w*=k;h*=k;
  }
  hits.push({id,x,y,w,h,act,drag});
}
function drawVolSlider(id,x,y,w,h,title,val,col,onChange){
  const v=Math.max(0,Math.min(1,val));
  const eff=audio.on?v:0;
  plate(x,y,w,h,'#0b1a2c','#3a5670',7,1.2);
  const labelW=92, pctW=52, trackX=x+labelW, trackW=Math.max(40,w-labelW-pctW), cy=y+h/2;
  label(title,x+12,cy+1,14.5,audio.on?WHITE:DIM,'left','Exo',labelW-14);
  plate(trackX,cy-4,trackW,8,'#040c16','#263e54',3,1);
  if(eff>0.005){
    const fw=Math.max(6,trackW*eff);
    plate(trackX,cy-4,fw,8,col,col,3,1);
  }
  const hx=trackX+trackW*eff;
  c.save();
  c.beginPath();c.arc(hx,cy,7.5,0,Math.PI*2);
  c.fillStyle=audio.on?WHITE:'#7890a8';c.fill();
  c.lineWidth=2;c.strokeStyle=audio.on?col:'#3a5066';c.stroke();
  c.restore();
  label(Math.round(eff*100)+'%',x+w-10,cy+1,14,audio.on?col:DIM,'right','Russo',pctW-8);
  zone(id,x,y,w,h,null,(p,zBox)=>{
    const tx=zBox.x+(labelW/w)*zBox.w;
    const tw=(trackW/w)*zBox.w;
    onChange(Math.max(0,Math.min(1,(p.x-tx)/tw)));
  });
}
function hit(p){
  for(let i=hits.length-1;i>=0;i--){
    const r=hits[i]; if(p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.w&&p.y<=r.y+r.h)return r;
  }
  return null;
}
function grad(y,h,...cols){
  const g=c.createLinearGradient(0,y,0,y+h);
  const race=uiRace();
  cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),uiTone(col,race)));
  return g;
}
function plate(x,y,w,h,bg,edge='#405974',cut=6,lw=1){
  const race=uiRace();
  if(cut>=14&&w>=200&&art['ui_frame'+race]){
    if(lw>=2)return;           // Внешнюю подложку окна заменяет рамка расы.
    platePath(x,y,w,h,uiTone(bg,race),null,4,lw);
    uiFrame(x-10,y-10,w+20,h+20);
    return;
  }
  platePath(x,y,w,h,uiTone(bg,race),uiTone(edge,race,true),cut,lw);
}
function platePath(x,y,w,h,bg,edge,cut,lw){
  poly([x+cut,y,x+w-cut,y,x+w,y+cut,x+w,y+h-cut,x+w-cut,y+h,x+cut,y+h,x,y+h-cut,x,y+cut],bg,edge,lw);
}
// ---- Оформление расы. Спрайты рисует art/ui.py ----
function uiRace(){
  const r=modal==='level'?setup.race:['lan','join','connecting','lobby'].includes(modal)?lan.choice:game?.s?.races?.[me];
  return validRace(r)?r:0;
}
const UI_ACCENT=[CYAN,'#ffcb56','#a6de22'];
// Тёмные синие тона меню переводятся в палитру расы. Цвета-сигналы (ресурсы, команды, ошибки) не меняются.
const UI_TONES=[null,
  {bg:['#060d1f','#0b1a38','#153059','#24508c'],edge:['#3d2b1c','#7a5428','#b58139','#f0c565']},
  {bg:['#0f0913','#1d1223','#35223a','#573a52'],edge:['#35201d','#6b3b28','#a8653a','#eab06a']}];
const uiToneCache=new Map();
function uiTone(col,race,edge=false){
  const set=UI_TONES[race];
  if(!set||typeof col!=='string'||col[0]!=='#'||col.length<7)return col;
  const key=race+(edge?'e':'b')+col;
  let out=uiToneCache.get(key);
  if(out)return out;
  const v=[1,3,5].map(i=>parseInt(col.slice(i,i+2),16)),[r,g,b]=v;
  out=col;
  if(b>=g&&g>=r&&b-r<120&&b<200){
    const ramp=set[edge?'edge':'bg'],t=Math.min(2.999,(r*.3+g*.55+b*.15)/(edge?60:42)),i=Math.floor(t),k=t-i;
    out='#'+[1,3,5].map(n=>Math.round(parseInt(ramp[i].slice(n,n+2),16)*(1-k)+parseInt(ramp[i+1].slice(n,n+2),16)*k)
      .toString(16).padStart(2,'0')).join('')+col.slice(7);
  }
  uiToneCache.set(key,out);
  return out;
}
// Углы не искажаются. Кромка рамки повторяется целыми звеньями, фон кнопки растягивается.
function nineSlice(img,sx,cell,cut,x,y,w,h,k,body){
  const s=cut*ART_SCALE,m=cell*ART_SCALE-2*s,a=cut*k,iw=w-2*a,ih=h-2*a,far=s+m;
  for(const [u,px] of [[0,x],[far,x+w-a]])for(const [v,py] of [[0,y],[far,y+h-a]])c.drawImage(img,sx+u,v,s,s,px,py,a,a);
  const part=m/ART_SCALE*k,nx=body?1:Math.max(1,Math.round(iw/part)),ny=body?1:Math.max(1,Math.round(ih/part));
  // Нахлёст в долю пикселя прячет щели между звеньями.
  const o=.3,dx=iw/nx,dy=ih/ny;
  if(iw>0)for(let i=0;i<nx;i++){
    c.drawImage(img,sx+s,0,m,s,x+a+i*dx-o,y,dx+2*o,a);
    c.drawImage(img,sx+s,far,m,s,x+a+i*dx-o,y+h-a,dx+2*o,a);
  }
  if(ih>0)for(let i=0;i<ny;i++){
    c.drawImage(img,sx,s,s,m,x,y+a+i*dy-o,a,dy+2*o);
    c.drawImage(img,sx+far,s,s,m,x+w-a,y+a+i*dy-o,a,dy+2*o);
  }
  if(body&&iw>0&&ih>0)c.drawImage(img,sx+s,s,m,m,x+a-o,y+a-o,iw+2*o,ih+2*o);
}
function uiFrame(x,y,w,h,k=1){
  const img=art['ui_frame'+uiRace()];
  if(img)nineSlice(img,0,120,36,x,y,w,h,Math.min(k,w/73,h/73),false);
}
const uiAccentSoft=()=>UI_ACCENT[uiRace()]+'88';
const uiBars={};
function uiBar(kind,y,h){
  const race=uiRace(),img=art['ui_'+kind+race];
  if(!img)return false;
  let bar=uiBars[kind];
  const wide=Math.ceil(sw*ART_SCALE);
  if(!bar||bar.race!==race||bar.canvas.width!==wide){
    const canvas=bar?.canvas||document.createElement('canvas');
    canvas.width=wide;canvas.height=img.height;
    const g=canvas.getContext('2d');
    for(let px=0;px<wide;px+=img.width)g.drawImage(img,px,0);
    bar=uiBars[kind]={canvas,race};
  }
  c.drawImage(bar.canvas,0,y,sw,h);
  return true;
}
function stud(x,y){
  fill(x-2,y-2,4,5,'#405366');fill(x-2,y-2,4,4,'#060e1b');fill(x-1,y-1,2,2,'#294158');
}
function emblem(x,y,r=1){
  c.save();c.translate(x,y);c.scale(r,r);
  poly([-21,12,-4,-15,2,-6,-2,1,-5,-4,-15,12],WHITE);
  poly([-10,12,7,-14,23,12,12,12,7,3,4,8,6,12],CYAN);
  poly([-20,15,21,15,18,18,-17,18], '#4488b5');
  poly([-16,-10,-14,-14,-12,-10,-8,-8,-12,-7,-14,-3,-16,-7,-20,-8],GOLD);
  c.restore();
}
function gem(t,x,y,s=1){
  c.save();c.translate(x,y);c.scale(s,s);
  if(t===0){
    const ih=31,iw=ih*art.crystal_icon.width/art.crystal_icon.height;
    c.imageSmoothingQuality='high';
    c.drawImage(art.crystal_icon,-iw/2,-ih/2,iw,ih);
  }else if(t===1){
    const img=art.gas_icon;
    if(img&&img.complete&&img.naturalWidth){
      const ih=31,iw=ih*(img.naturalWidth/img.naturalHeight);
      c.drawImage(img,-iw/2,-ih/2,iw,ih);
    }else{
      // Запасная векторная иконка до загрузки спрайта
      poly([-6,-11,6,-11,9,-7,9,7,6,11,-6,11,-9,7,-9,-7],'#04301f','#020912',1.8);
      poly([-7,-5,7,-5,7,5,-7,5],'#0f9a4c','#1cd564',.9);
      poly([-6,-4,3,-4,2,4,-6,4],'#1cd564');
      poly([-5,-3,0,-3,-1,2,-5,2],'#55fb8b');
      poly([-8,-6,-5,-10,5,-10,8,-6,7,-4,-7,-4],'#546b82','#9db6ce',1);
      poly([-8,6,-7,4,7,4,8,6,5,10,-5,10],'#394b5e','#7690a8',1);
    }
  }else{
    poly([-12,0,0,-8,12,0,12,5,0,-3,-12,5],WHITE);
    poly([-12,7,0,-1,12,7,12,12,0,4,-12,12],'#9cafff');
    poly([-3,-11,0,-14,3,-11,0,-8],'#adbfff');
  }
  c.restore();
}
function glyph(sym,x,y,col=WHITE,factor=1){
  c.save();c.translate(x,y);c.scale(factor,factor);
  const ln=(a,b,d,e,t=2)=>line(a,b,d,e,col,t);
  if(sym==='pause'){fill(-8,-9,5,18,col);fill(3,-9,5,18,col);}
  if(sym==='time'){oval(0,0,9,9,null,col,1.8);ln(0,-5,0,0);ln(0,0,4,3);}
  if(sym==='speed'){
    for(const j of [-9,0])poly([j,-6,j+8,0,j,6],col);
  }
  if(sym==='army'){
    for(const j of [-7,7])poly([j-6,6,j,-7,j+6,6,j,3],col);
    poly([-8,10,0,-12,8,10,0,6],col,'#12283e',1.8);
  }
  if(sym==='base'){
    poly([-12,9,-12,-3,-8,-5,-8,-9,-5,-9,-5,-4,0,-9,7,-3,7,-8,11,-8,11,9,4,9,4,2,-4,2,-4,9],col);
    ln(-13,12,12,12); ln(0,-8,0,-14,1.7);
  }
  if(sym==='close'){ln(-7,-7,7,7,2.8);ln(-7,7,7,-7,2.8);}
  if(sym==='yes'){ln(-10,0,-3,7,3);ln(-4,7,10,-7,3);}
  if(sym==='target'){
    oval(0,0,9,9,null,col,2);
    for(const s of [-1,1]){ln(0,s*5,0,s*14);ln(s*5,0,s*14,0);}
    fill(-1.5,-1.5,3,3,col);
  }
  if(sym==='advance'){
    for(let i=-1;i<=1;i++)poly([i*9-3,6,i*9-3,-3,i*9-6,-3,i*9,-10,i*9+6,-3,i*9+3,-3,i*9+3,6],col);
  }
  if(sym==='hold'){
    poly([-10,-8,0,-12,10,-8,9,3,0,12,-9,3],null,col,2);
    fill(-4,-4,8,8,col);
  }
  if(sym==='return'){
    poly([-13,-3,-3,-12,-3,-6,8,-6,12,-1,12,9,6,9,6,2,4,0,-3,0,-3,6],col);
  }
  if(sym==='rally'){
    ln(-7,-12,-7,12);poly([-6,-11,12,-7,-6,0],col);ln(-12,12,-1,12);
  }
  if(sym==='build'){
    poly([-11,10,-8,13,5,0,10,0,14,-6,8,-2,5,-5,10,-11,3,-10,0,-5,0,-1],col);
    ln(-10,-9,-4,-3,3);ln(4,5,10,11,4);ln(-13,-6,-7,-12,4);
  }
  if(sym==='cloak'||sym==='uncloak'){
    poly([-14,0,-7,-7,0,-9,7,-7,14,0,7,7,0,9,-7,7],null,col,2);
    oval(0,0,4.5,4.5,col);
    if(sym==='cloak'){ln(-11,12,11,-12,3);}
  }
  if(sym==='burrow'){
    ln(-12,0,-5,0);ln(5,0,12,0);ln(0,-12,0,11,3);
    poly([-8,4,0,14,8,4],col);
    for(let i=0;i<3;i++){ln(-13+i*3,4+i*3,-11+i*3,4+i*3);ln(13-i*3,4+i*3,11-i*3,4+i*3);}
  }
  if(sym==='radar'||sym==='sense'){
    for(const r of [7,13])oval(0,0,r,r,null,col,1.65);
    poly([0,0,0,-12,8,-9],col+'66');ln(0,0,9,-10,2.2);
    oval(-6,5,2,2,col);oval(5,-2,2.2,2.2,col);
  }
  if(sym==='guard'||sym==='counter'){
    poly([-11,-10,0,-13,11,-10,10,2,7,8,0,13,-7,8,-10,2],col+'22',col,2);
    if(sym==='guard'){ln(0,-8,0,7);ln(-5,-2,5,-2);}
    else poly([1,-10,-7,1,-1,1,-3,9,7,-3,1,-3],col);
  }
  if(sym==='cannon'){
    for(const d of [-1,1]){ln(-11,6*d,1,6*d,2.4);ln(-10,6*d,-13,2*d,2);}
    ln(-9,0,12,0,3);poly([5,-5,15,0,5,5],col);
    ln(5,-9,10,-13);ln(5,9,10,13);
  }
  if(sym==='fear'){
    poly([-13,-10,-5,-6,-5,6,-13,10,-10,2,-10,-2],col);
    for(const r of [6,11,16]){
      c.beginPath();c.arc(-5,0,r,-.87,.87);c.lineWidth=2.2;c.strokeStyle=col;c.stroke();
    }
  }
  if(sym==='pulse'){
    for(const r of [5,11])oval(0,0,r,r,null,col,1.8);
    ln(-17,0,-8,0);ln(8,0,17,0);ln(0,-17,0,-8);ln(0,8,0,17);
  }
  if(sym==='tech'){
    ln(-6,-11,6,-11);ln(-3,-11,-3,-3);ln(3,-11,3,-3);
    poly([-3,-3,-11,10,11,10,3,-3],null,col,2);poly([-6,3,-9,8,9,8,6,3],col);
  }
  if(sym==='hangar'){
    poly([-14,10,-14,-5,0,-12,14,-5,14,10,10,10,10,-3,0,-8,-10,-3,-10,10],col);
    poly([-7,9,0,-3,7,9,0,6],col);
  }
  if(sym==='convert'||sym==='jam'){
    oval(0,0,7,7,null,col,2);ln(-11,0,11,0);ln(0,-11,0,11);
    if(sym==='jam')ln(-11,12,11,-12,3);
    else {ln(5,-6,11,0);ln(5,6,11,0);}
  }
  if(sym==='illusion'){
    for(const j of [-4,4])poly([j-8,0,j,-11,j+8,0,j,11],null,col,2);
  }
  if(sym==='hypno'){
    for(const r of [3,7,12])oval(0,0,r,r,null,col,1.8);
  }
  if(sym==='infect'){
    for(let i=0;i<6;i++){
      const a=i*TAU/6;ln(0,0,11*Math.cos(a),11*Math.sin(a));oval(11*Math.cos(a),11*Math.sin(a),2.6,2.6,col);
    }
    oval(0,0,6,6,col);
  }
  if(sym==='blood'){
    poly([0,-14,9,2,8,8,3,12,-3,12,-8,8,-9,2],col);
    line(-5,4,5,4,'#123642',2);line(0,-1,0,9,'#123642',2);
  }
  if(sym==='fix'){
    poly([-3,-12,3,-12,3,-3,12,-3,12,3,3,3,3,12,-3,12,-3,3,-12,3,-12,-3,-3,-3],col);
  }
  if(sym==='patrol'){
    ln(-13,-5,10,-5,2.2);poly([5,-10,13,-5,5,0],col);
    ln(13,5,-10,5,2.2);poly([-5,0,-13,5,-5,10],col);
  }
  if(sym==='dismantle'){
    oval(-5,-5,6,6,null,col,2.4);ln(-1,-1,11,11,3.2);poly([7,12,13,12,13,6],col);
  }
  if(sym==='lab'){
    ln(-6,-11,6,-11);ln(-3,-11,-3,-3);ln(3,-11,3,-3);
    poly([-3,-3,-11,10,11,10,3,-3],null,col,2);poly([-6,3,-9,8,9,8,6,3],col);
  }
  c.restore();
}
function btn(id,x,y,w,h,fn,tint='',small=false){
  if(y<12&&(id==='speed'||id==='pause'||id==='lan'||id==='creative'))zone(id,x-3,0,w+8,52,fn);
  else if(id==='home'||id==='army')zone(id,x-4,y-3,w+9,h+6,fn);
  else zone(id,x,y,w,h,fn);
  const active=pressed===id;
  const sheet=art['ui_btn'+uiRace()],state=active?5:Math.max(0,['',CYAN,RED,GOLD,LIME].indexOf(tint));
  nineSlice(sheet,state*36*ART_SCALE,36,12,x,y,w,h,Math.min(1,h/32,w/32),true);
  // Остальные цвета (союз, газ, умения) остаются тонкой линией внутри общей рамки.
  if(tint&&!state)platePath(x+3.5,y+3.5,w-7,h-7,null,tint,3,1);
}
function diffTierColor(lv){
  return ['#7be8ff','#70f7a4','#ffca65','#ff7165'][clamp(lv|0,0,3)];
}
// Draws difficulty name with a small right-side numeric difficulty badge (1..4).
function diffLabel(lv,x,y,size=15.5,col=WHITE,align='right',maxW=96){
  const idx=clamp(lv|0,0,LEVELS.length-1);
  const name=LEVELS[idx],num=String(idx+1),bCol=diffTierColor(idx);
  const bw=Math.round(size*.96),bh=Math.round(size*1.02),gap=4;
  const textMax=Math.max(36,maxW-bw-gap);
  c.font=size+'px Russo, sans-serif';
  const tw=Math.min(textMax,c.measureText(name).width);
  const total=tw+gap+bw;
  const startX=align==='right'?x-total:align==='center'?x-total/2:x;
  label(name,startX,y,size,col,'left','Russo',textMax);
  const bx=startX+tw+gap,by=y-bh/2-0.5;
  plate(bx,by,bw,bh,'#061322',bCol,3,1.1);
  label(num,bx+bw/2,y,Math.max(10,Math.round(size*.73)),bCol,'center','Russo',bw-2);
}
function timer(seconds){
  const n=Math.floor(seconds);
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
// Доход в секунду: среднее за последние шесть секунд, чтобы число не мигало от каждого дрона.
const incomeLog=[];
let incomeGame=null;
function incomeRate(){
  const sum=game.s.gained?.[me];
  if(!sum)return [0,0];
  const t=game.s.time,last=incomeLog[incomeLog.length-1];
  if(incomeGame!==game||last&&last.t>t){incomeLog.length=0;incomeGame=game;}
  if(!incomeLog.length||t-incomeLog[incomeLog.length-1].t>=.2)incomeLog.push({t,v:sum.slice()});
  while(incomeLog.length>2&&incomeLog[1].t<=t-6)incomeLog.shift();
  const from=incomeLog[0],span=Math.max(1,t-from.t);
  return sum.map((v,i)=>(v-from.v[i])/span);
}
const rateText=v=>'+'+(v<.05?'0':v<10?v.toFixed(1).replace('.',','):Math.round(v));
// Всё, что сейчас изучается, выпускается и строится у игрока.
function progressRows(){
  const study=[],make=[],build=[];
  for(const b of game.buildings){
    if(b.team!==me||b.hp<=0||b.illusion)continue;
    if(b.build){build.push({b,icon:b.kind,name:game.name(b.kind,me,b.race),part:1-b.build/units[b.kind].time,left:b.build,tone:GOLD});continue;}
    if(b.study){
      const key=b.study.key,total=b.study.total||game.researchInfo(me,key).time||1;
      const name=key==='guard'?GUARD.names[b.race]:key==='cooling'?COOLING.name:b.study.name||researchTypes[key]||'Исследование';
      study.push({b,icon:b.kind,name,part:1-b.study.remaining/total,left:b.study.remaining,tone:CYAN});
    }
    if(b.queue.length){
      const k=b.queue[0],time=stats(k,b.race).time;
      make.push({b,icon:k,name:game.name(k,me,b.race),part:b.prod/time,left:time-b.prod,tone:LIME,more:b.queue.length-1});
    }
  }
  return [...study,...make,...build];
}
function progressPanel(){
  if(spectating()||modal||['build','hangar','tech','lab','repairList','assaultList'].includes(mode))return;
  const rows=progressRows();
  if(!rows.length)return;
  const w=178,h=27,x=sw-safe.r-w-6,y0=lan.playing?88:58;
  const room=Math.max(1,Math.floor((sh-162-y0)/(h+3))),shown=rows.length>room?rows.slice(0,Math.max(1,room-1)):rows;
  shown.forEach((r,i)=>{
    const y=y0+i*(h+3);
    plate(x,y,w,h,'#0a1a2de6','#4a6780',5,1);
    fill(x+4,y+h-5,w-8,2.5,'#050d17');fill(x+4,y+h-5,(w-8)*clamp(r.part,0,1),2.5,r.tone);
    iconSprite(r.icon,x+16,y+11.5,units[r.icon].building?20:19,r.b.race);
    label(r.name,x+30,y+12,12.5,WHITE,'left','Exo',w-(r.more?96:72));
    if(r.more)label('+'+r.more,x+w-45,y+12,11,r.tone,'right','Russo',20);
    label(Math.max(0,Math.ceil(r.left))+' с',x+w-7,y+12,12.5,r.tone,'right','Russo',36);
    zone('progress'+i,x,y,w,h+2,()=>{select([r.b]);centerOn(r.b);});
  });
  if(shown.length<rows.length){
    const y=y0+shown.length*(h+3);
    plate(x+w-74,y,74,20,'#0a1a2de6','#4a6780',5,1);label('ещё '+(rows.length-shown.length),x+w-37,y+10.5,12,DIM,'center','Exo',66);
  }
}
const heatColor=v=>v>=70?RED:v>=35?GOLD:'#ffe08a';
// Мышь над своим штабом показывает точный перегрев и чем грозит следующий залп.
function heatTip(){
  if(modal||spectating()||!mousePos.inside||drag||mousePos.y<54||mousePos.y>sh-104||hit(mousePos))return;
  const b=entityAt(worldPos(mousePos));
  if(!b||b.kind!=='hq'||b.team!==me||b.build||b.illusion)return;
  const heat=b.heat||0,rate=b.cooling?HEAT.cooled:HEAT.cool,next=heat+HEAT.shot,over=next>HEAT.limit+1e-7;
  const lines=[
    ['Перегрев '+heat.toFixed(1).replace('.',',')+'%',heat?heatColor(heat):LIME,15],
    [heat?'Остынет полностью через '+Math.ceil(heat/rate)+' с':'Штаб холодный',WHITE,12.5],
    ['Охлаждение: '+(b.cooling?'установлено (×3)':b.study?.key==='cooling'?'ставится · '+Math.ceil(b.study.remaining)+' с':'нет'),b.cooling?LIME:DIM,12.5]
  ];
  if(game.novaCount(me))lines.push([over?'Залп сейчас: −'+Math.round(NOVA_DAMAGE*HEAT.burn*game.reduction(b))+' ОЗ штабу':'Залп сейчас: станет '+Math.round(next)+'%, без урона',over?RED:LIME,12.5]);
  const w=226,h=14+lines.length*18,x=clamp(mousePos.x+16,safe.l+6,sw-safe.r-w-6),y=clamp(mousePos.y+14,58,sh-108-h);
  plate(x,y,w,h,'#07131ff2',heat?heatColor(heat):'#5889a8',6,1.3);
  lines.forEach(([txt,col,size],i)=>label(txt,x+12,y+17+i*18,size,col,'left',i?'Exo':'Russo',w-22));
}
function topBar(){
  const sl=safe.l,sr=safe.r,rt=sw-sr;
  zone('top',0,0,sw,52,null);
  const race=uiRace();
  uiBar('top',0,53);
  poly([0,0,262+sl,0,245+sl,46,0,46],uiTone('#22384ecc',race));
  line(262+sl,0,245+sl,47,uiTone('#050d1c',race),4);line(265+sl,0,248+sl,47,uiTone('#8298ad',race,true),1.6);
  const isCr=game.isCreativeOwner(me);
  emblem(32+sl,23,.93);
  label('ПОЛЯРНЫЙ РУБЕЖ',63+sl,15,17.5,WHITE,'left','Russo',178);
  label(game.race(me).name+'   /   '+(lan.playing?'Сетевая игра':isCr?'Творческий  ▾':'Выбор расы  ▾'),
    63+sl,35,14.5,isCr?GOLD:game.race(me).color,'left','Exo',171);
  zone('setup',0,0,243+sl,48,()=>openModal(lan.playing?'pause':'level'));
  let tacX=250+sl;
  if(!spectating()){
    const allDrones=game.all.filter(u=>u.team===me&&u.kind==='drone'&&!u.illusion&&u.hp>0&&!u.parent);
    const freeDrones=allDrones.filter(u=>u.order!=='gather'&&!u.cast&&!u.constructing&&!u.converting&&!u.repair&&!u.goal);
    const unionDrones=allDrones.filter(u=>u.race===0);
    const repairDrones=unionDrones.filter(u=>u.repair||u.cast?.type==='repairSpot');
    const showRep=game.s.races[me]===0||unionDrones.length>0;
    const cur=view()[0];
    const pickDrone=list=>{
      if(!list.length){toast('Нет доступных дронов',GOLD);return;}
      const idx=cur&&cur.kind==='drone'?list.indexOf(cur):-1;
      const next=list[(idx+1)%list.length];
      select([next]);centerOn(next);
    };
    const dx=6+sl,dy=54,fw=showRep?92:108,aw=showRep?76:90,rw=84;
    btn('freeDrones',dx,dy,fw,29,()=>pickDrone(freeDrones.length?freeDrones:allDrones),freeDrones.length?GOLD:'',true);
    iconSprite('drone',dx+14,dy+14.5,18,game.s.races[me]);
    label('Своб. '+freeDrones.length,dx+27,dy+15,12.5,freeDrones.length?GOLD:DIM,'left','Russo',fw-30);

    btn('allDrones',dx+fw+4,dy,aw,29,()=>pickDrone(allDrones),allDrones.length?CYAN:'',true);
    iconSprite('drone',dx+fw+18,dy+14.5,18,game.s.races[me]);
    label('Все '+allDrones.length,dx+fw+31,dy+15,12.5,allDrones.length?WHITE:DIM,'left','Russo',aw-34);

    let mineX=dx+fw+4+aw+4;
    if(showRep){
      const rx=mineX;
      btn('repairDrones',rx,dy,rw,29,()=>{
        if(repairDrones.length){
          pickDrone(repairDrones);
        }else if(unionDrones.length){
          const freeU=unionDrones.filter(u=>u.order!=='gather'&&!u.cast&&!u.constructing&&!u.converting&&!u.repair&&!u.goal);
          const pick=freeU[0]||unionDrones[0];
          select([pick]);centerOn(pick);
          const hasDmg=game.all.some(u=>u!==pick&&game.allied(u.team,me)&&u.hp>0&&!u.illusion&&!u.build&&!u.cloaked&&!u.buried&&u.hp<game.maxHP(u));
          if(hasDmg){repairPage=0;setMode('repairList');}
          else toast('Нет дронов на ремонте · выбран дрон',LIME);
        }else{
          toast('Нет ремонтных дронов',GOLD);
        }
      },repairDrones.length?LIME:'',true);
      glyph('fix',rx+14,dy+14.5,repairDrones.length?LIME:DIM,.6);
      label('Рем. '+repairDrones.length,rx+26,dy+15,12.5,repairDrones.length?LIME:DIM,'left','Russo',rw-29);
      mineX=rx+rw+4;
    }
    const tacM=game.tactics(me);
    const curC=allDrones.filter(u=>u.order==='gather'&&ore[u.mine]?.type===0).length;
    const curA=allDrones.filter(u=>u.order==='gather'&&ore[u.mine]?.type===1).length;
    const mw=118;
    btn('mineBtn',mineX,dy,mw,29,()=>{mineOpen=!mineOpen;if(mineOpen)tacticsOpen=false;lastView='';},mineOpen?GOLD:tacM.autoMine?LIME:'',true);
    gem(0,mineX+14,dy+14.5,.66);
    label(tacM.autoMine?(curC+'/'+(tacM.mineC??3)):String(curC),mineX+24,dy+15,12,CYAN,'left','Russo',32);
    gem(1,mineX+66,dy+14.5,.66);
    label(tacM.autoMine?(curA+'/'+(tacM.mineA??1)):String(curA),mineX+76,dy+15,12,'#55fb8b','left','Russo',32);
    tacX=mineX+mw+4;
  }
  if(!spectating()&&!modal){
    const tac=game.tactics(me);
    const fTag=tac.fire==='focus'?'10→1':tac.fire==='duel'?'1×1':'Авто';
    const pTag=tac.prio==='strong'?'Сил.':'Ближ.';
    const tx=tacX,tw=128;
    btn('tacticsBtn',tx,54,tw,29,()=>{tacticsOpen=!tacticsOpen;if(tacticsOpen)mineOpen=false;lastView='';},tacticsOpen?CYAN:'',true);
    label('Такт: '+fTag+'·'+pTag,tx+tw/2,68.5,11.5,tacticsOpen?CYAN:WHITE,'center','Russo',tw-8);
  }
  const showBoth=isCr&&bridge&&safeW()>=900;
  const showLan=bridge&&(!isCr||showBoth);
  const supply=game.supply(me), stock=game.s.stock[me];
  const left=266+sl, right=rt-(showBoth?348:(showLan||isCr)?277:210), step=Math.min(126,(right-left)/3), start=(right+left-3*step)/2;
  const compact=step<98,rates=incomeRate();
  for(let i=0;i<3;i++){
    const mid=start+(i+.5)*step;
    if(i)line(mid-step*.5,9,mid-step*.5,38,uiTone('#5b7088',race,true),1);
    gem(i,mid-(i===2?(compact?27:31):(compact?22:25)),25,compact?.96:1.1);
    const value=i===2?supply.used+'/'+supply.cap:stock[i];
    const tx=mid+(i===2?(compact?-11:-12):-5),size=compact?18:20,room=step-(compact?36:43);
    label(String(value),tx,26,size,i===2&&supply.used>=supply.cap?GOLD:WHITE,'left','Russo',i<2?room-20:room);
    if(i<2&&!spectating()){
      const wide=Math.min(room-20,c.measureText(String(value)).width),v=rates[i];
      label(rateText(v),tx+wide+4,19,11,v>=.05?i?'#55fb8b':'#7df3ff':DIM,'left','Russo',30);
    }
    zone('res'+i,mid-step*.5,0,step,50,()=>isCr&&i<2?openCreative(0):toast(['Кристаллы нужны для постройки зданий и техники','Газ нужен для тяжёлой техники и технологий. Постройте станцию на гейзере','Реактор добавляет 8 мест для техники'][i]));
  }
  glyph('time',rt-201,25,DIM,.88);label(timer(game.s.time),rt-185,25,16,DIM,'left','Russo');
  if(lan.playing&&!modal){
    plate(rt-92,54,86,29,'#071421e8','#395c78',6,1.2);
    drawSignalBadge(rt-85,68,lan.pingMs||0);
  }
  if(isCr){
    const cxBtn=showBoth?rt-346:rt-277;
    btn('creative',cxBtn,6,64,37,()=>openCreative(),GOLD,true);
    label('Пульт',cxBtn+32,25,15.5,GOLD,'center','Russo',58);
  }
  if(showLan){
    btn('lan',rt-277,6,61,37,()=>lan.playing?lan.screen('netMenu'):lan.enter(),CYAN,true);
    label('Сеть',rt-246.5,25,16,CYAN,'center','Exo');
  }
  if(!lan.playing){
  btn('speed',rt-117,6,57,37,()=>{speed=speed===1?2:1;},'',true);
  glyph('speed',rt-104,25,CYAN,.78);
  label(speed+'×',rt-81,25,16,WHITE,'center','Russo');
  }else{
    plate(rt-118,6,58,37,'#071421',PAINT[me],5);
    glyph('army',rt-89,25,PAINT[me],.97);
    zone('team',rt-118,3,58,44,()=>lan.screen('netMenu'));
  }
  btn('pause',rt-50,6,43,37,()=>openModal('pause'),'',true);
  if(lan.playing){for(let i=-1;i<=1;i++)fill(rt-38,24+i*6,19,2,WHITE);}
  else glyph('pause',rt-28.5,25,WHITE,.9);
}
function miniMap(){
  const sl=safe.l,x=13+sl,y=sh-111,w=163,h=98;
  mapBox={x,y,w,h};
  poly([0,sh-124,170+sl,sh-124,189+sl,sh-105,189+sl,sh,0,sh],grad(sh-124,124,'#344861','#122237','#0b192d'),uiTone('#698195',uiRace(),true),1.2);
  line(4,sh-120,168+sl,sh-120,uiAccentSoft());
  plate(x-4,y-4,w+8,h+8,'#050c15','#597891',4);
  c.save(); c.beginPath();c.rect(x,y,w,h); c.clip();
  if(terrainImage())c.drawImage(overview,x,y,w,h);
  fill(x,y,w,h,'#091b30a6');
  for(const o of ore)if(game.oreRemaining(o.i)>0)fill(x+o.x*w/W-1,y+o.y*h/H-1,2,2,o.type?'#2ee878':'#46eeff');
  for(const b of game.s.bonuses)if(b.readyAt<=game.s.time){
    const sx=x+b.x*w/W,sy=y+b.y*h/H;
    poly([sx-3,sy,sx,sy-3,sx+3,sy,sx,sy+3],bonusColor[b.kind],'#060923',.7);
  }
  for(const b of game.all){
    if(!game.visible(b)&&!(b.kind==='hq'&&!b.build&&!b.illusion&&game.baseKnown(b,me)))continue;
    const a=x+b.x*w/W,d=y+b.y*h/H;
    const color=b.team!==me?PAINT[b.team]:isBuilding(b)?'#76f6ff':'#adff9c';
    const isAlly=b.team!==me&&game.allied(b.team,me);
    const r=b.kind==='hq'?3.5:isBuilding(b)?2.4:1.65;
    if(isAlly)fill(a-r-.8,d-r-.8,2*r+1.6,2*r+1.6,LIME);
    fill(a-r,d-r,2*r,2*r,color);
    if(b.kind==='hq')brackets(a,d,6,6,isAlly?LIME:color,3);
  }
  for(const s of game.s.strikes){
    oval(x+s.x*w/W,y+s.y*h/H,6+Math.sin(elapsed*9),6+Math.sin(elapsed*9),null,GOLD,2);
  }
  if(!spectating()&&!playerNoFog()&&shroudMatch===game){
    drawMiniShroud(x,y,w,h);
    if(game.isCreativeOwner(me)&&game.s.creative?.revealEnemyBase){
      for(const b of game.buildings)if(!game.allied(b.team,me)&&b.kind==='hq'&&!b.build&&!b.illusion&&b.hp>0){
        const a=x+b.x*w/W,d=y+b.y*h/H;
        fill(a-3.5,d-3.5,7,7,PAINT[b.team]);brackets(a,d,6,6,PAINT[b.team],3);
      }
    }
  }
  for(let i=mapPings.length-1;i>=0;i--){
    const pg=mapPings[i], age=elapsed-pg.at;
    if(age>=pg.life){mapPings.splice(i,1);continue;}
    const u=age/pg.life, fade=1-u;
    const px=x+pg.x*w/W, py=y+pg.y*h/H;
    const col=pg.team===me?LIME:(PAINT[pg.team]||GOLD);
    // Сужающееся внешнее кольцо + расширяющееся внутреннее кольцо (2.4 импульса за время жизни).
    const cyc=(u*2.4)%1;
    const shrinkR=3+(1-cyc)*15;
    const growR=2+cyc*12;
    c.save();
    c.globalAlpha=Math.min(1,fade*1.35);
    oval(px,py,shrinkR,shrinkR,null,GOLD,2);
    c.globalAlpha=Math.min(1,fade*(1-cyc));
    oval(px,py,growR,growR,null,col,1.8);
    c.globalAlpha=Math.min(1,fade*1.5);
    const cr=3.5+1.5*Math.sin(age*14);
    poly([px,py-cr,px+cr,py,px,py+cr,px-cr,py],WHITE,col,1.2);
    c.restore();
  }
  const pt=worldPos({x:0,y:52});
  c.strokeStyle='#f1fcff';c.lineWidth=1.45;
  c.strokeRect(x+pt.x/W*w,y+pt.y/H*h,w*sw/z/W,h*(sh-154)/z/H);
  c.restore();
  zone('map',sl,y-10,188,h+23,null);
  uiFrame(x-7,y-7,w+14,h+14,.5);
  if(game.alarm>0){c.strokeStyle=RED;c.lineWidth=2;c.strokeRect(x-1,y-1,w+2,h+2);}
}
function iconSprite(k,x,y,size,race=game.s.races[me]){
  const im=sprite(k,me,race);
  if(units[k].building){
    const m=size/Math.max(im.width,im.height);
    c.drawImage(im,x-im.width*m/2,y-im.height*m/2,im.width*m,im.height*m);
  }else{
    const q=size/({scout:24,wing:32,tank:32,drone:19,spy:22,cruiser:70,healer:race?31:43,escort:21}[k]);
    imageUnit(k,me,7,x,y,q,race);
  }
}
function typeStatus(e){
  if(e.build)return 'Стройка · '+Math.ceil(e.build)+' с';
  if(e.queue.length)return 'В очереди · '+e.queue.length;
  if(e.kind==='hq')return e.rally?ore[e.rally.node]?MINE_NAMES[ore[e.rally.node].type]:'Сбор назначен':'Командный центр';
  if(e.kind==='nova')return e.cooldown>0?'Заряд · '+Math.ceil(e.cooldown)+' с':'Готова к удару';
  if(e.kind==='relay')return '+8 к лимиту';
  if(e.kind==='gas'){
    const wait=(e.line||[]).length;
    return 'Газ '+(Number.isInteger(e.gasNode)?game.oreRemaining(e.gasNode):0)+' · '+(e.guest?'дрон внутри':'свободна')+(wait?', ждут '+wait:'');
  }
  if(e.kind==='tower')return 'Автооборона';
  if(e.kind==='lab')return e.study?'Изучение · '+Math.ceil(e.study.remaining)+' с':'Умения · '+labName(e.race);
  if(e.kind==='factory')return e.rally?'Сбор назначен':'Производство';
  if(e.constructing)return 'Строит здание';
  if(e.order==='patrol')return 'Патруль';
  if(e.inside)return 'Добывает газ в станции';
  if(e.order==='gather')return game.gasWaiting(e)?'Ждёт очереди у станции':MINE_NAMES[ore[e.mine].type];
  if(e.target)return 'Огонь по цели';
  if(e.order==='hold')return 'Оборона';
  if(e.goal)return 'В пути';
  return 'В ожидании';
}
function castTitle(c){
  if(!c)return '';
  if(c.type==='cannon')return 'Энергопушка';
  if(c.type==='field')return 'Поле';
  if(c.type==='hq'||c.type==='buildSite')return 'Стройка';
  if(c.type==='dismantle')return 'Разборка';
  if(c.type==='repairSpot')return 'Ремонт';
  if(c.type==='skill'&&skills[c.key])return skills[c.key].name;
  return 'Умение';
}
function specialStatus(e){
  const left=at=>Math.ceil(at-game.s.time)+' с';
  if(e.fearUntil>game.s.time)return 'Страх · '+left(e.fearUntil);
  if(e.illusion)return 'Иллюзия · '+left(e.until);
  if(e.converting)return 'Переделка · '+Math.max(1,Math.ceil(e.converting.at-game.s.time))+' с';
  if(e.dismantle)return 'Разборка · '+Math.max(1,Math.ceil(e.dismantle.left))+' с';
  if(e.cast)return 'В пути · '+castTitle(e.cast);
  if(e.buried)return 'Под землёй · '+Math.floor(e.energy)+'%';
  if(e.charge)return 'Зарядка · '+Math.max(0,e.charge.at-game.s.time).toFixed(1)+' с';
  if(e.hypnosis)return 'Гипноз · '+left(e.hypnosis.at);
  if(e.infection)return 'Заражение · '+left(e.infection.at);
  if(e.jammedUntil>game.s.time)return 'Помехи · '+left(e.jammedUntil);
  if(e.capturedNova)return 'Контрудар готов';
  if(e.kind==='hq'&&e.heat>=1&&!e.study)return 'Перегрев · '+Math.round(e.heat)+'%';
  if(e.study)return (e.study.key==='guard'?GUARD.names[e.race]:e.study.key==='cooling'?COOLING.name:e.study.name||researchTypes[e.study.key])+' · '+Math.ceil(e.study.remaining)+' с';
  if(e.guard)return ['Ловушка · 20%','Энергощит · '+Math.floor(e.guardEnergy||0)+'%','Отражение · 30%'][e.race];
  if(e.order==='guard'&&e.guardId){
    const vip=game.get(e.guardId);
    if(vip)return 'Охраняет · '+game.name(vip.kind,vip.team,vip.race);
  }
  if(isBuilding(e)&&e.hp<game.maxHP(e)&&!e.build)return 'Нужен ремонт';
  if(e.repair){
    const pat=e.patient?game.get(e.patient):null;
    return pat?'Ремонт · '+game.name(pat.kind,pat.team,pat.race):'Авторемонт';
  }
  if(e.kind==='cruiser'&&e.race===2)return 'Рой '+game.fleet(e).length+'/15 · Радиус '+game.swarmRadius(e);
  if(isTitan(e)||e.radar)return (e.radar?'Радар · ':'Энергия · ')+Math.floor(e.energy)+'%';
  if(e.kind==='healer'&&e.race)return e.race===1?'Энергия · '+Math.floor(e.energy)+'%':'Переливание · 95';
  if(e.kind==='cruiser'&&e.race)return (e.race===2?'Рой · ':'Звено · ')+game.fleet(e).length+(e.race===2?' / 15':' / 10');
  if(e.buff&&e.kind!=='spy')return buffs[e.buff];
  if(e.race!==game.s.races[me]&&e.kind!=='spy')return RACES[e.race].name;
  return '';
}
function infoPanel(group,x,y,w){
  const e=group[0], multi=group.length>1;
  if(!e)return;
  const small=w<195, icon=small?54:66;
  const cx=x+icon/2, cy=y+45, tx=x+icon+12, tw=w-icon-20;
  zone('selected',x,y,w,90,()=>centerOn(e));
  plate(x,y+45-icon/2,icon,icon,grad(y,90,'#14283c','#071324'),'#537797',6);
  for(let j=1;j<=4;j++){
    const a=icon*j/5;
    line(x+4,y+45-icon/2+a,x+icon-4,y+45-icon/2+a,'#294566',.5);
    line(x+a,y+49-icon/2,x+a,y+41+icon/2,'#294566',.5);
  }
  glow(cx,cy,icon*.52,'#176d9b',.44);
  if(!multi)iconSprite(e.kind,cx,cy,icon-7,e.race);
  else glyph('army',cx,cy,CYAN,1.65);
  brackets(cx,cy,icon*.5-2,icon*.5-2,UI_ACCENT[uiRace()],6,1.3);
  label(multi?'Отряд × '+group.length:game.name(e.kind,me,e.race),tx,y+19,20,WHITE,'left','Russo',tw);
  const hp=group.reduce((s,b)=>s+Math.ceil(b.hp),0), max=group.reduce((s,b)=>s+game.maxHP(b),0);
  const color=hp/max>.5?LIME:hp/max>.25?GOLD:RED;
  fill(tx,y+37,tw,7,'#050e17');fill(tx,y+37,tw*hp/max,7,color);
  for(let j=1;j<12;j++)fill(tx+Math.floor(tw*j/12),y+37,1,7,'#081a31');
  label(hp+' / '+max,tx,y+56,14,color,'left','Exo',tw);
  const spies=group.filter(q=>q.kind==='spy');
  const maxShield=group.reduce((n,b)=>n+game.armor(b),0);
  const detail=multi?'':specialStatus(e);
  if(detail){
    label(detail,tx,y+75,14,e.illusion?'#edbaff':CYAN,'left','Exo',tw);
    const fraction=e.heat>=1&&!e.study?e.heat/100:e.guardEnergy!==undefined?e.guardEnergy/100:e.energy===undefined?maxShield?(e.shield||0)/maxShield:0:e.energy/100;
    if(fraction)fill(tx,y+85,tw*fraction,3,e.heat>=1&&!e.study?heatColor(e.heat):e.energy===undefined?CYAN:'#df88ff');
  }else if(spies.length===group.length){
    const power=Math.min(...spies.map(q=>q.energy));
    label((spies.every(q=>q.cloaked)?'Скрыт · ':'Энергия · ')+Math.floor(power)+'%',tx,y+75,14,'#ebb3ff','left','Exo',tw);
    fill(tx,y+85,tw,3,'#070e1a');fill(tx,y+85,tw*power/100,3,'#df88ff');
  }else if(maxShield){
    const shield=group.reduce((n,b)=>n+(b.shield||0),0);
    label('Щит '+Math.ceil(shield)+' / '+maxShield,tx,y+75,14,CYAN,'left','Exo',tw);
    fill(tx,y+85,tw,3,'#070e1a');fill(tx,y+85,tw*shield/maxShield,3,CYAN);
  }else label(multi?'Боевая группа':typeStatus(e),tx,y+76,14,DIM,'left','Exo',tw);
}
function showCost(cost,x,y,width){
  const full=cost[1]>0;
  const step=49;
  c.save();c.translate(x,y);c.scale(Math.min(1,width/(full?94:46)),1);x=y=0;
  for(let j=0;j<(full?2:1);j++){
    const px=x+(full?(j-.5)*step:0);
    gem(j,px-(cost[j]>=100?13:10),y,.5);
    label(String(cost[j]),px+6,y,13.5,game.s.stock[me][j]>=cost[j]?j?'#55fb8b':CYAN:RED,'center','Exo');
  }
  c.restore();
}
function actions(group){
  const e=group[0];
  if(mode==='creativePlace'){
    const cr=game.s.creative||{};
    return [
      {sym:'tech',name:'Пульт',color:GOLD,fn:()=>openCreative(creativeTab)},
      {sym:'army',name:cr.placeTeam?'Врагу':'Себе',color:cr.placeTeam?RED:CYAN,fn:()=>{cr.placeTeam=cr.placeTeam?0:1;}},
      {sym:'close',name:'Готово',fn:()=>clearMode(),color:RED}
    ];
  }
  if(['place','rally','advance','patrol','strike','skill','cannon','field','repair','dismantle','guard','retreat'].includes(mode)){
    const cancel={sym:'close',name:'Отмена',fn:()=>clearMode(),color:RED};
    if(e&&group.length===1&&mode==='skill'&&e.kind==='spy'&&e.race===1){
      const alt=plan==='hypno'?'illusion':'hypno',info=skills[alt];
      if(e.skillCD<=0&&e.energy>=info.energy){
        return [{sym:alt,name:info.name,color:alt==='hypno'?'#ee99ff':'#70deff',fn:()=>{
          const keep=quickSpec;setMode('skill',alt);quickSpec=keep;
        }},cancel];
      }
    }
    if(e&&group.length===1&&mode==='field'&&e.kind==='healer'&&e.race===1){
      return [{sym:'fix',name:'Здесь',color:LIME,fn:()=>{
        const err=issue('support',[e]);if(err)warn(err);else{clearMode();audio.play('ready');}
      }},cancel];
    }
    if(e&&group.length===1&&mode==='repair'&&e.kind==='healer'&&e.race===0&&game.fearLeft(me)<=0){
      return [{sym:'fear',name:'Рёв',color:GOLD,fn:()=>{
        const err=issue('fear',[e]);if(err)warn(err);else clearMode();
      }},cancel];
    }
    return [cancel];
  }
  if(!e||e.build)return [];
  const make=k=>({k,name:game.name(k,me,e.race),fn:()=>startAction(e,k)});
  const rally={sym:'rally',name:'Сбор',fn:()=>setMode('rally')};
  const sheet=(sym,name)=>({sym,name,fn:()=>{banner=null;setMode(sym);},color:CYAN});
  const build=sheet('build','Строить');
  const hold={sym:'hold',name:'Стоять',fn:()=>{issue('hold',group);toast('Удерживать позицию');}};
  const retreat={sym:'return',name:'К базе',fn:()=>{
    const allies=game.buildings.filter(b=>b.team!==me&&game.allied(b.team,me)&&b.kind==='hq'&&!b.illusion&&!b.build&&b.hp>0);
    if(allies.length){banner=null;setMode('retreat');return;}
    const h=game.hq(me,e);if(h)send(group,'move',game.nav.free(point(h.x,h.y+57),h));
  }};
  const advance={sym:'advance',name:'Вперёд',fn:()=>setMode('advance')};
  const patrol={sym:'patrol',name:'Патруль',color:LIME,fn:()=>setMode('patrol')};
  const guard={sym:'guard',name:'Охрана',color:CYAN,fn:()=>setMode('guard')};
  const support=name=>({sym:'fix',name,color:LIME,fn:()=>{
    if(e.kind==='healer'&&e.race===1){
      const lockErr=game.skillLockError(me,'field',1);
      if(lockErr){warn(lockErr);return;}
      const zeroCD=game.isCreative(me)&&game.abilityCD(e,20,20)<=.05;
      if(!zeroCD&&e.fieldUntil>game.s.time){warn('Поле уже активно');return;}
      if(!zeroCD&&e.energy<60){warn('Для поля нужно 60 энергии');return;}
      const nearby=game.all.some(u=>game.allied(u.team,me)&&u.hp>0&&!u.illusion&&!u.build&&dist(u,e)<=FIELD_RADIUS&&
        (u.hp<game.maxHP(u)||(u!==e&&u.energy<100)));
      if(!nearby){banner=null;setMode('field');return;}
    }
    const err=issue('support',[e]);if(err)warn(err);
  }});
  const radarHas=game.hasSkill(me,'radar',e.race);
  const radar={sym:'radar',name:!radarHas?'🔒 Радар':e.radar?'Откл.':'Радар',color:!radarHas?DIM:e.radar?LIME:CYAN,fn:()=>{
    const err=issue('radar',[e]);if(err)warn(err);
  }};
  const skill=key=>{
    const info=skills[key],busy=e.skillCD>0,unlocked=game.hasSkill(me,key,e.race);
    return {sym:key,name:!unlocked?'🔒 '+info.name:busy?Math.ceil(e.skillCD)+' с':info.name,
      color:!unlocked||busy?DIM:key==='blood'?LIME:'#efbaff',fn:()=>{
      const lockErr=game.skillLockError(me,key,e.race);
      if(lockErr){warn(lockErr);return;}
      if(e.skillCD>0){warn('Перезарядка · '+Math.ceil(e.skillCD)+' с');return;}
      if(info.energy>e.energy){warn('Нужно энергии · '+info.energy);return;}
      banner=null;setMode('skill',key);
    }};
  };
  if(group.length===1&&e.illusion)return isBuilding(e)?[]:isArmy(e)?[hold,retreat]:[retreat];
  if(e.kind==='factory')return [...['scout','tank','wing'].map(make),sheet('hangar','Ангар'),rally];
  if(e.kind==='lab')return [sheet('lab',e.study?Math.ceil(e.study.remaining)+' с':'Умения')];
  if(e.kind==='hq'){
    const counter={sym:'counter',name:'Ответить',color:GOLD,fn:()=>{banner=null;setMode('strike');}};
    return [make('drone'),rally,...(e.capturedNova?[counter]:[]),sheet('tech',e.study?Math.ceil(e.study.remaining)+' с':'Наука')];
  }
  if(e.kind==='drone'){
    const stop={sym:'hold',name:'Стоп',fn:()=>issue('idle',[e])};
    const droneRepair={sym:'fix',name:e.repair?'Ремонт ▸':'Ремонт',color:LIME,fn:()=>{
      repairPage=0;banner=null;setMode('repairList');
    }};
    return [stop,build,...(e.race===0?[droneRepair,skill('convert')]:[])];
  }
  if(e.kind==='nova')return [{sym:'target',name:e.cooldown>0?'Заряд · '+Math.ceil(e.cooldown)+' с':'Удар 150/50',color:RED,
    fn:()=>{if(e.cooldown>0)warn('Орудие перезаряжается');else setMode('strike');}}];
  if(e.kind==='relay'&&e.race===1){
    const pHas=game.hasSkill(me,'pulse',1);
    return [{sym:'pulse',name:!pHas?'🔒 Импульс':e.cooldown>0?Math.ceil(e.cooldown)+' с':'Импульс',color:!pHas?DIM:CYAN,
      fn:()=>{const err=issue('pulse',[e]);if(err)warn(err);}}];
  }
  if(group.length===1&&e.kind==='healer'){
    if(!e.race){
      const cd=Math.ceil(game.fearLeft(me)),fHas=game.hasSkill(me,'fear',0),dHas=game.hasSkill(me,'dismantle',0);
      return [
        support(e.repair?'Выкл.':'Ремонт'),
        {sym:'dismantle',name:!dHas?'🔒 Разборка':e.dismantle?Math.ceil(e.dismantle.left)+' с':'Разборка',color:!dHas?DIM:GOLD,
          fn:()=>{const err=game.skillLockError(me,'dismantle',0);if(err){warn(err);return;}banner=null;setMode('dismantle');}},
        {sym:'fear',name:!fHas?'🔒 Рёв':cd?cd+' с':'Рёв',color:!fHas||cd?DIM:GOLD,
          fn:()=>{const err=issue('fear',[e]);if(err)warn(err);}},
        guard,hold
      ];
    }
    const fldHas=game.hasSkill(me,'field',1);
    const field=!fldHas?'🔒 Поле':e.fieldUntil>game.s.time?'Поле · '+Math.ceil(e.fieldUntil-game.s.time)+' с':'Поле · 60';
    return [...(e.race===1?[support(field),radar,guard,patrol,hold]:[skill('blood'),guard,patrol,hold,retreat])];
  }
  if(group.every(b=>b.kind==='spy'&&!b.illusion)){
    const on=!group.every(b=>b.cloaked);
    const toggle={sym:on?'cloak':'uncloak',name:on?'Скрыться':'Проявиться',color:'#e299ff',fn:()=>{
      const err=issue('cloak',group,{on});if(err)warn(err);
    }};
    const abilities=group.length===1?[['jam'],['hypno','illusion'],['infect']][e.race].map(skill):[advance];
    if(group.every(u=>u.race===2)){
      const dig=!group.every(u=>u.buried),bHas=game.hasSkill(me,'burrow',2);
      const burrow={sym:'burrow',name:dig?(!bHas?'🔒 Засада':'Закопаться'):'Вылезти',color:!bHas&&dig?DIM:LIME,fn:()=>{
        const err=issue('burrow',group,{on:dig});if(err)warn(err);
      }};
      if(!dig)return [burrow];
      abilities.push(burrow);
    }
    return [toggle,...abilities,patrol,hold];
  }
  if(group.length===1&&isTitan(e)){
    const zeroCD=game.isCreative(me)&&game.abilityCD(e,25,25)<=.05,cHas=game.hasSkill(me,'cannon',0);
    return [
      radar,
      {sym:'cannon',name:!cHas?'🔒 Пушка':e.charge?Math.max(0,e.charge.at-game.s.time).toFixed(1)+' с':'Энергопушка',
        color:!cHas||(!zeroCD&&e.energy<100)?DIM:GOLD,fn:()=>{
          const lockErr=game.skillLockError(me,'cannon',0);if(lockErr){warn(lockErr);return;}
          if(!zeroCD&&e.energy<100){warn('Для выстрела нужно 100 энергии');return;}
          if(e.radar)issue('radar',[e]);
          banner=null;setMode('cannon');
      }},
      {sym:'target',name:'Штурм',color:RED,fn:assault},patrol,hold
    ];
  }
  const active=Math.ceil((e.senseUntil||0)-game.s.time-1e-7),recover=Math.ceil((e.senseReady||0)-game.s.time-1e-7);
  if(isArmy(e)){
    const sHas=game.hasSkill(me,'sense',2);
    return [
    ...(group.length===1&&e.kind==='cruiser'&&e.race===2?[{
      sym:'sense',name:!sHas?'🔒 Чутьё':active>0?'Поиск '+active+' с':recover>0?'Ждать '+recover+' с':'Чутьё',
      color:!sHas?DIM:active>0?LIME:recover>0?DIM:GOLD,fn:()=>{
        const err=issue('sense',[e]);if(err)warn(err);
      }}]:[]),
    ...(group.length===1&&e.kind==='cruiser'&&e.race===1?[make('escort')]:[]),
    {sym:'target',name:'Штурм',color:RED,fn:assault},guard,patrol,hold,retreat
    ];
  }
  return [];
}
function bottomBar(){
  const sl=safe.l,sr=safe.r,rt=sw-sr,aw=safeW();
  const y=sh-100,qw=clamp(aw*.123,100,148);
  const group=view(),e=group[0];
  const iw=clamp(aw*.251,180,305), split=202+sl+iw;
  zone('bottom',0,y,sw,100,null);
  const race=uiRace();
  uiBar('low',y-5,108);
  for(const x of [split-3,rt-qw-12]){
    line(x,y+4,x,sh-5,uiTone('#030a11',race),3);line(x+2,y+4,x+2,sh-5,uiTone('#5b7088',race,true));
    stud(x,y+10);stud(x,y+88);
  }
  miniMap();
  if(spectating()){
    bottomHotkeys=[];
    label('Ваш штаб уничтожен',213+sl,y+31,20,WHITE,'left','Russo');
    label('Можно наблюдать за боем до победы одной из команд.',213+sl,y+65,16,DIM,'left','Exo',aw-404);
    btn('menu',rt-170,y+23,150,54,()=>lan.screen('netMenu'),CYAN);
    label('Меню',rt-95,y+50,19,CYAN,'center');
    return;
  }
  infoPanel(group,200+sl,y+5,iw-7);
  const options=actions(group), total=rt-qw-34-split;
  const gap=7, step=(total+gap)/options.length;
  if(['build','hangar','tech','lab','repairList','assaultList'].includes(mode)){bottomHotkeys=[];return;}
  bottomHotkeys=options.map(o=>o.fn);
  if(mode||!options.length){
    const cr=game.s.creative||{},pt=cr.placeTeam||0,pr=validRace(cr.placeRace)?cr.placeRace:game.s.races[pt];
    const hint=mode==='creativePlace'?'Мгновенно · '+game.name(plan,pt,pr):
      mode==='cannon'?'Энергопушка':mode==='field'?'Поле лечения':mode==='repair'?'Ремонт':
      mode==='guard'?'Охрана':mode==='retreat'?'К базе':
      mode==='dismantle'?'Разборка (15 с)':mode==='patrol'?'Патрулирование':
      mode==='skill'?skills[plan].name:mode==='strike'?(e?.kind==='hq'?'Ответный удар':'Удар «Новы» (150/50)'):
      mode==='place'?game.name(plan,me,e?.race??game.s.races[me]):mode==='rally'?'Точка сбора':mode==='advance'?'Наступление':
      e?.illusion?'Иллюзия':'Идёт стройка';
    const sub=mode==='creativePlace'?'Касайтесь карты для установки ('+(pt?'Врагу':'Себе')+' · '+RACES[pr].name+')':
      mode==='cannon'?'Коснитесь врага (вне радиуса — подойдёт сам)':
      mode==='dismantle'?'Коснитесь вражеского здания (15 с урона и ресурсов)':
      mode==='patrol'?'Коснитесь точки — отряд будет патрулировать туда и обратно':
      mode==='guard'?'Коснитесь своего/союзного юнита или здания для охраны':
      mode==='retreat'?'Коснитесь своего или союзного штаба (можно через мини-карту)':
      mode==='field'?'Коснитесь союзника или точки на карте':
      mode==='repair'?'Коснитесь повреждённого своего/союзного юнита или здания':
      mode==='skill'?skills[plan].desc+' · вне круга подойдёт сам':
      mode==='strike'?e?.kind==='nova'&&game.willOverheat(me)?'Осторожно: перегрев! Неостывшие штабы потеряют до '+NOVA_DAMAGE*HEAT.burn+' ОЗ':'Коснитесь видимого здания врага':mode==='place'?
      'Дрон подъедет к месту и начнёт строительство':
      mode==='rally'&&e.kind==='hq'?'Выберите залежь или точку на земле':mode?'Коснитесь точки на карте':
      e?.illusion?'Ложная цель':e?'До готовности '+Math.ceil(e.build)+' с':'Выберите здание или технику';
    const textW=Math.max(120,total-(mode?options.length*85+22:110));
    label(hint,split+16,y+35,21,CYAN,'left','Russo',textW);
    label(sub,split+16,y+65,16,DIM,'left','Exo',textW);
  }
  for(let i=0;i<options.length;i++){
    const a=options[i],w=mode?78:Math.min(step-gap,152);
    const groupW=mode?0:options.length*w+Math.max(0,options.length-1)*gap;
    const x=mode?split+7+total-w*(options.length-i)-gap*(options.length-1-i):split+8+Math.max(0,(total-groupW)/2)+(w+gap)*i,cx=x+w/2;
    btn('act-'+(a.k||a.sym),x,y+10,w,80,a.fn,a.color);
    if(a.k){
      const k=a.k;
      iconSprite(k,cx,y+30,k==='drone'?31:k==='relay'?36:Math.min(40,w-4),e.race);
      label(a.name,cx,y+56,14.5,WHITE,'center','Exo',w-5);
      showCost(stats(k,e.race).cost,cx,y+75,w-2);
      const count=e.queue.filter(it=>it===k).length;
      if(count){
        oval(x+w-11,y+21,10,10,CYAN);
        label(count,x+w-11,y+21,12,'#071020','center','Russo');
      }
    }else{
      glyph(a.sym,cx,y+38,a.color||'#92dcff',1.15);
      label(a.name,cx,y+69,15.5,WHITE,'center','Exo',w-3);
    }
    if(i<ACT_KEYS.length){
      plate(x+4,y+13,16,15,'#051120d8','#4f7391',3,.9);
      label(ACT_KEYS[i],x+12,y+21,10,CYAN,'center','Russo',14);
    }
  }
  const sx=rt-qw-2;
  for(let i=0;i<2;i++){
    const by=y+8+i*45, army=game.side(me).filter(u=>isArmy(u)&&u.kind!=='spy');
    btn(i?'army':'home',sx,by,qw-7,39,i?selectAll:home,i?CYAN:'',true);
    glyph(i?'army':'base',sx+21,by+19,i?CYAN:WHITE,.81);
    label(i?'Армия '+army.length:'Штаб'+(game.bases(me).length>1?' × '+game.bases(me).length:''),sx+40,by+20,15.5,WHITE,'left','Exo',qw-50);
  }
  if(group.length){
    const dw=qw-7,dy=y-49;
    btn('deselect',sx,dy,dw,42,()=>{select([]);audio.play('ok');},RED,true);
    zone('deselect',sx-6,dy-4,dw+12,48,()=>{select([]);audio.play('ok');});
    glyph('close',sx+22,dy+21,RED,.88);
    label('Снять',sx+40,dy+21,16,WHITE,'left','Russo',dw-46);
  }
  if(group.length===1&&!mode&&!e.illusion&&['wing','scout','tank','cruiser'].includes(e.kind)){
    const a=stats(e.kind,e.race),left=194+sl,width=Math.min(split-left-4,282),bar=y-30;
    const power=game.damageRange(e).join('–');
    plate(left,bar,width,27,'#061225ec','#52748e',5);
    glyph('target',left+16,bar+13,GOLD,.59);
    label(power,left+30,bar+14,13.5,WHITE,'left','Exo',width*.25);
    glyph('time',left+width*.4,bar+13,CYAN,.71);
    label(String(a.reload).replace('.',',')+' с',left+width*.4+14,bar+14,14,WHITE,'left','Exo',width*.26);
    gem(2,left+width-45,bar+14,.58);
    label(String(a.supply),left+width-28,bar+14,14,WHITE);
    if(a.shieldBonus){
      const bx=left+width+5,bw=Math.min(202,Math.max(110,sx-bx-6));
      plate(bx,bar,bw,27,'#0a2441f5','#41bde3',5);
      glyph('guard',bx+16,bar+13,CYAN,.67);
      label('Плазма  +'+Math.round(a.shieldBonus*100)+'% по щитам',bx+32,bar+14,14,CYAN,'left','Exo',bw-41);
    }
  }
  if(e&&e.queue.length&&!mode){
    const x=split+6,yy=y-41, w=Math.min(total,335), first=e.queue[0];
    plate(x,yy,w,38,'#0b182aef','#5b7890',6);
    for(let i=0;i<e.queue.length;i++)iconSprite(e.queue[i],x+20+Math.min(35,(w-116)/Math.max(1,e.queue.length-1))*i,yy+17,Math.min(28,(w-90)/e.queue.length),e.race);
    fill(x+7,yy+32,(w-58)*e.prod/stats(first,e.race).time,3,CYAN);
    label(Math.ceil(stats(first,e.race).time-e.prod)+' с',x+w-58,yy+17,15,CYAN,'right');
    zone('queue',x,yy,w,39,null);
    btn('cancelOrder',x+w-42,yy+2,39,33,()=>{issue('cancel',[e]);toast('Последний заказ отменён');},'',true);
    glyph('close',x+w-22,yy+18,RED,.78);
  }
}
function titleMenu(){
  hits=[];zone('shade',0,0,sw,sh,null);
  // Атмосферная полярная виньетка + полярное сияние поверх живого поля боя.
  const bg=c.createLinearGradient(0,0,0,sh);
  bg.addColorStop(0,'rgba(4,12,24,.84)');
  bg.addColorStop(.5,'rgba(7,20,36,.72)');
  bg.addColorStop(1,'rgba(3,10,20,.90)');
  fill(0,0,sw,sh,bg);
  // Мягкие лучи северного сияния.
  c.save();
  for(let i=0;i<3;i++){
    const ax=sw*(.18+i*.32)+Math.sin(elapsed*(.35+i*.11)+i*2)*48;
    const ay=sh*.14+Math.cos(elapsed*.28+i)*18;
    const g=c.createRadialGradient(ax,ay,10,ax,ay,sh*.52);
    g.addColorStop(0,i===1?'rgba(88,238,255,.11)':i===0?'rgba(112,247,164,.08)':'rgba(180,120,255,.07)');
    g.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=g;c.fillRect(0,0,sw,sh);
  }
  // Тонкая тактическая сетка по краям экрана.
  c.strokeStyle='rgba(88,238,255,.05)';c.lineWidth=1;
  for(let gx=0;gx<sw;gx+=64){c.beginPath();c.moveTo(gx,0);c.lineTo(gx,sh);c.stroke();}
  for(let gy=0;gy<sh;gy+=64){c.beginPath();c.moveTo(0,gy);c.lineTo(sw,gy);c.stroke();}
  // Падающие снежинки поверх фона главного меню.
  for(let i=1;i<=52;i++){
    const n=i%3+1;
    const sx=((i*431.7+elapsed*(12+n*7))%sw+sw)%sw;
    const sy=((i*263.3+elapsed*(8+n*5))%sh+sh)%sh;
    line(sx,sy,sx+n*.7,sy+n*.45,'rgba(220,248,255,'+(.14+n*.07)+')',n*.4);
  }
  c.restore();

  withPanelScale(820,516,()=>{
    const cx=sw/2, cy=sh/2;
    const leftX=cx-396, topY=cy-246;
    const mainW=526, mainH=492;

    // Главная левая панель меню.
    plate(leftX-4,topY-4,mainW+8,mainH+8,'#040c18','#2a455e',20,3);
    plate(leftX,topY,mainW,mainH,grad(topY,mainH,'#162c44f2','#091728f5'),'#5e87a6',18,1.5);

    // Шапка: пульсирующая эмблема + название + подзаголовок.
    const pulse=.5+.5*Math.sin(elapsed*2.4);
    glow(leftX+mainW/2,topY+50,62+pulse*12,CYAN,.15+.07*pulse);
    emblem(leftX+mainW/2,topY+44,1.22);
    label('ПОЛЯРНЫЙ РУБЕЖ',leftX+mainW/2,topY+95,33,WHITE,'center','Russo',mainW-28);
    label('ТАКТИЧЕСКАЯ СТРАТЕГИЯ В РЕАЛЬНОМ ВРЕМЕНИ',leftX+mainW/2,topY+120,12.5,CYAN,'center','Russo',mainW-32);

    // Витрина трёх рас (живые спрайты с лёгким парением).
    const showcaseY=topY+162;
    const hover=Math.sin(elapsed*2.6)*2.5;
    for(let i=0;i<3;i++){
      const rx=leftX+96+i*167;
      const r=RACES[i];
      glow(rx,showcaseY,30,r.color,.14+.05*Math.sin(elapsed*2+i*2));
      imageUnit(i===1?'cruiser':i===2?'cruiser':'cruiser',i,i===0?7:i===1?6:5,rx,showcaseY-4+hover*(i===1?-1:1),.56,i);
      label(r.name,rx,showcaseY+26,12.5,r.color,'center','Russo',120);
    }
    line(leftX+24,topY+199,leftX+mainW-24,topY+199,'#2e4e68',1);

    // Основные кнопки навигации.
    const bx=leftX+34, bw=mainW-68;
    const canResume=Boolean(game&&game.s&&game.s.engaged&&!game.s.result&&!lan.playing);
    let by=topY+214;

    if(canResume){
      const isCr=game.isCreativeOwner(me);
      const sub=mapTitle(game.s.area)+' · '+game.race(0).name+' · '+(isCr?'Творческий':LEVELS[game.s.level])+' · '+timer(game.s.time);
      btn('titleResume',bx,by,bw,54,closeModal,LIME);
      label('ПРОДОЛЖИТЬ БОЙ',bx+bw/2,by+20,19.5,LIME,'center','Russo',bw-20);
      label(sub,bx+bw/2,by+40,12.5,WHITE,'center','Exo',bw-20);
      by+=64;
    }else{
      btn('titleQuick',bx,by,bw,54,()=>{closeModal();audio.start();},LIME);
      label('БЫСТРЫЙ БОЙ',bx+bw/2,by+20,20,LIME,'center','Russo',bw-20);
      label('Сразу в сражение · '+game.race(0).name+' · '+mapTitle(game.s.area),bx+bw/2,by+40,12.5,WHITE,'center','Exo',bw-20);
      by+=64;
    }

    const halfW=(bw-10)/2;
    btn('titleNew',bx,by,bridge?halfW:bw,48,()=>openModal('level'),CYAN);
    label('НОВАЯ ИГРА',bx+(bridge?halfW:bw)/2,by+24,17.5,CYAN,'center','Russo',(bridge?halfW:bw)-14);
    if(bridge){
      btn('titleLan',bx+halfW+10,by,halfW,48,()=>lan.enter(),CYAN);
      label('ИГРА ПО СЕТИ',bx+halfW+10+halfW/2,by+24,17.5,WHITE,'center','Russo',halfW-14);
    }
    by+=58;

    btn('titleCreative',bx,by,halfW,44,()=>{
      newGame(game.s.level,game.s.races,game.s.area,true,game.s.oreCaps||DEFAULT_ORE,game.s.startRes||DEFAULT_START,game.spawnOf(0),Boolean(game.s.spawnSeed));
    },GOLD);
    label('ТВОРЧЕСКИЙ',bx+halfW/2,by+22,16,GOLD,'center','Russo',halfW-14);

    btn('titleHelp',bx+halfW+10,by,halfW,44,()=>openModal('help'));
    label('КАК ИГРАТЬ',bx+halfW+10+halfW/2,by+22,16,WHITE,'center','Russo',halfW-14);
    by+=56;

    // Нижняя строка быстрых настроек.
    const triW=(bw-16)/3;
    btn('titleSound',bx,by,triW,36,()=>{audio.toggle();audio.play('ok');save();},audio.on?CYAN:'',true);
    label(audio.on?'Звук: ВКЛ':'Звук: ВЫКЛ',bx+triW/2,by+18,13,audio.on?CYAN:DIM,'center','Russo',triW-10);

    btn('titleShaders',bx+triW+8,by,triW,36,()=>{shaders.toggle();lastView='';},shaders.level>=2?CYAN:'',true);
    label(shaders.label(),bx+triW+8+triW/2,by+18,12.5,WHITE,'center','Russo',triW-10);

    btn('titleCtrl',bx+(triW+8)*2,by,triW,36,()=>toggleCtrlStyle(),isVova()?GOLD:'',true);
    label(isVova()?'Вовандепола':'Даняндепола',bx+(triW+8)*2+triW/2,by+18,12.5,isVova()?GOLD:WHITE,'center','Russo',triW-10);

    // Правая карточка версии и списка изменений.
    drawVersionCard(leftX+mainW+18,topY,mainH);
  });
}
function modalView(){
  if(modal==='title'){titleMenu();return;}
  if(modal==='level'){withPanelScale(734,554,raceMenu);return;}
  if(modal==='creative'){withPanelScale(742,516,creativeMenu);return;}
  if(['lan','join','lobby','connecting','netMenu','leave'].includes(modal)){
    hits=[];zone('shade',0,0,sw,sh,null);fill(0,0,sw,sh,'#020c1ccc');
    const netW=modal==='lobby'?732:modal==='netMenu'?854:596;
    const netH=modal==='lobby'?550:modal==='netMenu'?608:432;
    withPanelScale(netW,netH,()=>{
      if(modal==='netMenu'){
        networkMenu(-128);
        drawVersionCard(sw/2+180,sh/2-300,600);
      }else{
        networkMenu(0);
      }
    });return;
  }
  const help=modal==='help';
  const isPause=modal==='pause';
  const w=help?624:500,h=help?432:isPause?582:390;
  hits=[];zone('shade',0,0,sw,sh,null);
  fill(0,0,sw,sh,'#020c1ccc');
  withPanelScale((isPause?w+262:w)+8,h+8,()=>{
  const x=isPause?sw/2-128:sw/2,y=sh/2,l=x-w/2,t=y-h/2;
  if(isPause)drawVersionCard(l+w+16,t,h);
  plate(l-4,t-4,w+8,h+8,'#050d1c','#30465c',20,3);
  plate(l,t,w,h,grad(t,h,'#1c334c','#0a192b'),'#6889a0',18,1.4);
  const title={pause:'Пауза',help:'Управление',level:'Новая игра',win:'Победа',lose:'Поражение'}[modal];
  const col=modal==='lose'?RED:CYAN;
  emblem(x,t+39,1.03);label(title.toUpperCase(),x,t+85,30,col,'center','Russo');
  const action=(id,str,cy,fn,lit=false,x0=x-167,bw=334,hh=48)=>{
    btn(id,x0,cy-hh/2,bw,hh,fn,lit?CYAN:'');
    label(str,x0+bw/2,cy+1,18.5,lit?CYAN:WHITE,'center','Exo',bw-16);
  };
  if(help){
    const pages=[
      [
        ['Цель','Уничтожьте все готовые штабы противника.'],
        ['Камера','Сдвигайте карту пальцем. Щипок меняет масштаб.'],
        ['Выбор','Коснитесь здания или машины. Двойное касание'],
        ['','выберет однотипные боевые машины на экране.'],
        ['Рамка','Удерживайте палец на карте и обведите отряд.'],
        ['Мини-карта','Касание переместит камеру. «Штаб» вернёт на базу.']
      ],[
        ['Дроны','Добывают кристаллы. В газовую станцию входит по одному.'],
        ['Штаб','Сбор задаёт точку или залежь для новых дронов.'],
        ['Реактор','Каждый реактор даёт 8 мест для техники. Лимит 64.'],
        ['Турель','Автоматически стреляет по врагам поблизости.'],
        ['Завод','Коснитесь машины, чтобы добавить её в очередь.'],
        ['Строить','Новый штаб ставьте у базы или рядом с дроном.']
      ],[
        ['Армия','Выбирает все боевые машины. Касание земли'],
        ['','отправит их туда без остановки для боя.'],
        ['Атака','Коснитесь видимого врага или используйте «Вперёд»'],
        ['','для движения с атакой всех встречных целей.'],
        ['Штурм','Атака до вражеского штаба. Держите резерв у базы.'],
        ['Стоять','Стрелять с места, не преследуя противника.']
      ],[
        ['Шпион','Завод → Ангар → Шпион. Нажмите «Скрыться».'],
        ['','Маскировка до 25 с. Прицельная атака снимает её.'],
        ['Энергия','Восстанавливается, когда маскировка выключена.'],
        ['Броня','Щиты заряжаются через 5 с после последнего удара.'],
        ['Нова','Сначала изучите её в лаборатории. Затем укажите здание врага.'],
        ['','В центре урон выше. Выведите своих за красный круг.']
      ],[
        ['Ангар','На заводе выберите «Ангар» для заказа особых войск.'],
        ['Союз','«Титан» ведёт огонь из тяжёлой пушки. Дрон в режиме'],
        ['','ремонта тратит 2 кристалла на 12 здоровья союзника.'],
        ['Люмены','Друид восстанавливает здоровье и энергию в поле.'],
        ['','Авианосец выпускает до 10 перехватчиков по заказу.'],
        ['Хитары','Донор делится здоровьем. Матка растит до 15 пчёл.']
      ],[
        ['Захват','Выберите умение и коснитесь цели в радиусе.'],
        ['Союз','Дрон → Взлом → враг рядом. Цена 75 кристаллов и 20 газа.'],
        ['Люмены','Гипноз на 25 с. Иллюзия на 35 с не наносит урона.'],
        ['Хитары','Заражение через 6 с обращает юнита другой расы.'],
        ['Технологии','Захватите дрона и выберите на его панели «Штаб».'],
        ['','Даже после гипноза новая база останется у вас.']
      ],[
        ['Наука','Урон выстрела плавает: 10 → от 6 до 16. Броня выше уровня'],
        ['','оружия врага срезает 30% урона за каждый уровень разницы.'],
        ['Перегрев','Два залпа «Новы» подряд бьют по своим штабам: −180 ОЗ.'],
        ['','Юнитам вблизи до 320. На краю взрыва урон нулевой.'],
        ['Бонусы','Отправьте бойца к значку. Новый бонус сменит старый.'],
        ['','Урон ×2, здоровье ×2, регенерация или один удар ×8.']
      ],[
        ['Ремонт','Лечение действует и на готовые здания вашей базы.'],
        ['Союз','Дрон → Ремонт. Коснитесь повреждённого здания.'],
        ['Люмены','Подведите друида к зданию и включите «Поле».'],
        ['Хитары','Донор → Перелить. Укажите своё здание.'],
        ['Преграды','По воде и лаве пролетит только авиация. У кромки'],
        ['','лавы наземные отряды теряют до 6 здоровья в секунду.']
      ],[
        ['Хитары','Шпион → Закопаться. Под землёй шпион неподвижен,'],
        ['','незаметен и копит энергию. Для атаки нажмите «Вылезти».'],
        ['Титан','Включите радар, чтобы находить невидимых и закопанных.'],
        ['','Выключите его и накопите 100 энергии для энергопушки.'],
        ['','Укажите врага в круге. Через 3 с выстрел нанесёт 600 урона,'],
        ['','если цель останется в зоне огня и в поле зрения.']
      ],[
        ['Робозилла','Союз → Завод → Ангар → Робозилла. Включите «Ремонт».'],
        ['','Ремонт · 18 здоровья за 3 кристалла каждые полсекунды.'],
        ['Рёв','На 6 с все враги прекращают огонь и бегут к своим базам.'],
        ['','Турели продолжают стрелять. Перезарядка на команду 90 с.'],
        ['Взлом','Подведите дрона к врагу, нажмите «Взлом» и выберите цель.'],
        ['','Захват постоянный. Следующий взлом доступен через 32 с.']
      ],[
        ['Радар','Обнаруженных шпионов может атаковать весь отряд.'],
        ['Союз','Радиус «Титана» 300. Радар тратит 5 энергии в секунду.'],
        ['Люмены','Радиус друида 260. Выключите радар перед лечением.'],
        ['Хитары','Матка → Чутьё. Поиск 12 с, затем восстановление 24 с.'],
        ['Засада','После 2 с без урона закопанный шпион восстанавливает'],
        ['','10% здоровья в секунду. На поверхности он лечится по 3%.']
      ],[
        ['Защита','Штаб → Наука. Закажите защиту отдельно в каждом штабе.'],
        ['Союз','Ловушка с шансом 20% перехватит удар целиком.'],
        ['','Для выстрела выберите «Ответить» и видимое здание врага.'],
        ['Люмены','За 90 с щит накопит заряд на 40–50% урона «Новы».'],
        ['Хитары','Шанс 30% отразить 90% урона и вернуть пушке 450–550.'],
        ['Отряды','Только успешный перехват отменяет урон по площади.']
      ],[
        ['Ястреб','Плазма наносит на 50% больше урона личным щитам.'],
        ['','Без улучшений выстрел снимает 24 щита или 16 ОЗ.'],
        ['','Если щита осталось 6, ещё 12 урона получит корпус.'],
        ['','Энергощит штаба от «Новы» плазма не разряжает.'],
        ['Луч','Урон 9, запас щита 20. Импульс реактора вернёт щит.'],
        ['Бастион','345 здоровья. Отведите из боя для регенерации.']
      ]
    ];
    pages[helpPage].forEach(([a,b],i)=>{
      const yy=t+138+i*34;
      label(a,l+25,yy,16,CYAN);label(b,l+145,yy,16.5,WHITE,'left','Exo',w-166);
    });
    label((helpPage+1)+' / '+pages.length,x,t+345,15,DIM,'center','Russo');
    action('prev','Назад',t+390,()=>{if(helpPage)helpPage--;else openModal(helpBack||'pause');},false,l+26,w/2-33);
    action('next',helpPage===pages.length-1?'В бой':'Далее',t+390,()=>{if(helpPage<pages.length-1)helpPage++;else closeModal();},true,x+7,w/2-33);
  }else if(modal==='pause'){
    const isCr=game.isCreativeOwner(me);
    const diffStr=isCr?'Творческий':LEVELS[game.s.level]+' '+(game.s.level+1);
    label(mapTitle(game.s.area)+'   /   '+diffStr+'   /   '+timer(game.s.time),x,t+118,16,isCr?GOLD:DIM,'center');
    action('resume','Продолжить',t+160,closeModal,true);
    action('help','Как играть',t+215,()=>openModal('help'),false,x-167,157);
    action('shaders',shaders.label(),t+215,()=>{shaders.toggle();lastView='';},shaders.level>=2,x+1,166);
    action('sound',audio.on?'Звук вкл.':'Звук выкл.',t+270,()=>{audio.toggle();audio.play('ok');save();},false,x-167,bridge?157:334);
    if(bridge)action('lan','Игра по сети',t+270,()=>lan.enter(),true,x+1,166);
    drawVolSlider('volMusic',x-167,t+298,334,29,'Музыка',audio.musicVol,CYAN,v=>audio.setMusicVol(v));
    drawVolSlider('volSfx',x-167,t+331,334,29,'Эффекты',audio.sfxVol,GOLD,v=>audio.setSfxVol(v));
    drawVolSlider('volPing',x-167,t+364,334,29,'Пинги',audio.pingVol,LIME,v=>audio.setPingVol(v));
    btn('ctrlStyle',x-167,t+398,334,34,()=>toggleCtrlStyle(),isVova()?CYAN:'');
    label('Стиль: '+(isVova()?'Вовандепола (ПКМ + край)':'Даняндепола'),x,t+415,15.5,isVova()?CYAN:WHITE,'center','Russo',318);
    drawVolSlider('edgeSens',x-167,t+437,334,29,'Край экрана',(ctrlPrefs.edgeSens-.2)/1.8,isVova()?CYAN:DIM,v=>setEdgeSens(v));
    btn('creativePause',x-167,t+472,334,40,()=>openCreative(),GOLD);
    label(isCr?'Творческий пульт':'Включить творческий режим',x,t+492,17,GOLD,'center','Exo',316);
    action('new','Новая игра',t+542,()=>openModal('level'),false,x-167,162,44);
    action('toTitle','Главное меню',t+542,()=>openModal('title'),false,x+5,162,44);
  }else{
    let winLine=modal==='win'?'Штаб противника уничтожен':'Ваш штаб уничтожен';
    if(lan.playing&&game.s.winner>=0){
      const winners=[];
      for(let ti=0;ti<(game.s.players||0);ti++)if(game.allied(ti,game.s.winner))winners.push(TEAM[ti]);
      winLine=(winners.length>1?'Победил союз · ':'Победили · ')+winners.join(' + ');
    }
    label(winLine,x,t+128,20,WHITE,'center','Exo',w-36);
    label('Время боя   '+timer(game.s.time),x,t+179,18,DIM,'center');
    label('Уничтожено целей   '+game.s.kills[me],x,t+209,18,DIM,'center');
    if(lan.playing){
      action('returnSolo','Вернуться к одиночной игре',t+297,()=>lan.leave(),true);
      return;
    }
    action('retry','Ещё бой',t+277,()=>newGame(game.s.level,game.s.races,game.s.area,Boolean(game.s.creative),game.s.oreCaps,game.s.startRes,game.spawnOf(0),Boolean(game.s.spawnSeed)),true);
    action('new','Раса и сложность',t+337,()=>openModal('level'));
  }
  });
}
const SPECIALISTS=[
  ['cruiser',0],['cruiser',2],['cruiser',1],
  ['healer',2],['healer',1],['healer',0],
  ['spy',0],['spy',1],['spy',2]
];
function specReady(u,kind=u.kind,race=u.race){
  const t=game.s.time;
  if(!u||u.hp<=0||u.illusion||u.build||u.parent||u.fearUntil>t)return false;
  const zero=b=>game.isCreative(me)&&game.abilityCD(u,b,b)<=.05;
  if(kind==='cruiser'&&race===0)return !u.charge&&!(u.jammedUntil>t)&&(zero(25)||u.energy>=100);
  if(kind==='cruiser'&&race===2)return zero(24)||(!(u.senseUntil>t)&&!(u.senseReady>t));
  if(kind==='cruiser'&&race===1)return game.fleet(u).length+u.queue.length<10&&!game.check(me,'escort',1);
  if(kind==='healer'&&race===2)return u.skillCD<=0&&(zero(4)||u.hp>1);
  if(kind==='healer'&&race===1)return zero(20)||(!(u.fieldUntil>t)&&u.energy>=60);
  if(kind==='healer'&&race===0)return game.fearLeft(me)<=0||game.s.stock[me][0]>=3;
  if(kind==='spy'&&race===0)return u.skillCD<=0&&(zero(18)||u.energy>=25);
  if(kind==='spy'&&race===1)return u.skillCD<=0&&(zero(25)||u.energy>=25);
  if(kind==='spy'&&race===2)return u.skillCD<=0&&(zero(28)||u.energy>=40);
  return false;
}
function pickSpecUnit(list,ref=cam){
  return list.slice().sort((a,b)=>{
    const ra=Number(specReady(a)),rb=Number(specReady(b));
    if(ra!==rb)return rb-ra;
    const ca=Number(!a.cast),cb=Number(!b.cast);
    if(ca!==cb)return cb-ca;
    if(a.kind==='spy'&&a.race===2&&a.buried!==b.buried)return Number(a.buried)-Number(b.buried);
    if(a.kind==='spy'&&a.race===1){
      const ha=Number(a.energy>=40),hb=Number(b.energy>=40);
      if(ha!==hb)return hb-ha;
    }
    return dist(a,ref)-dist(b,ref);
  })[0];
}
function specStatus(kind,race,list){
  const t=game.s.time,readyCount=list.filter(u=>specReady(u,kind,race)).length;
  let sym='target',col=CYAN,part=1,wait='';
  if(kind==='cruiser'&&race===0){
    sym='cannon';col=GOLD;
    part=readyCount?1:Math.max(...list.map(u=>u.charge?1:(u.energy||0)/100));
    wait=list.some(u=>u.charge)?'ЗАР':Math.floor(part*100)+'%';
  }else if(kind==='cruiser'&&race===2){
    sym='sense';col=LIME;
    const act=list.find(u=>u.senseUntil>t);
    part=readyCount?1:act?(act.senseUntil-t)/SENSE_TIME:
      Math.max(...list.map(u=>1-Math.min(1,Math.max(0,(u.senseReady||0)-t)/SENSE_RECOVERY)));
    wait=act?Math.ceil(act.senseUntil-t)+'с':Math.ceil(Math.min(...list.map(u=>Math.max(1,(u.senseReady||0)-t))))+'с';
  }else if(kind==='cruiser'&&race===1){
    sym='hangar';col=CYAN;
    const best=Math.max(...list.map(u=>game.fleet(u).length+u.queue.length));
    part=readyCount?1:Math.min(1,best/10);
    wait=best>=10?'10/10':'МАЛ';
  }else if(kind==='healer'&&race===2){
    sym='blood';col=LIME;
    part=readyCount?1:Math.max(...list.map(u=>1-Math.min(1,(u.skillCD||0)/skills.blood.cd)));
    wait=list.some(u=>u.skillCD>0)?Math.ceil(Math.min(...list.map(u=>u.skillCD||9)))+'с':'ОЗ';
  }else if(kind==='healer'&&race===1){
    sym='fix';col=LIME;
    const act=list.find(u=>u.fieldUntil>t);
    part=readyCount?1:act?(act.fieldUntil-t)/12:Math.max(...list.map(u=>Math.min(1,(u.energy||0)/60)));
    wait=act?Math.ceil(act.fieldUntil-t)+'с':Math.floor(Math.max(...list.map(u=>u.energy||0)))+'';
  }else if(kind==='healer'&&race===0){
    const cd=game.fearLeft(me);
    sym=cd<=0?'fear':'fix';col=cd<=0?GOLD:LIME;
    part=cd<=0?1:1-Math.min(1,cd/FEAR_RELOAD);
    wait=cd>0?Math.ceil(cd)+'с':'';
  }else if(kind==='spy'){
    const key=['jam','hypno','infect'][race],need=race===2?40:25;
    const hasHypno=race===1&&list.some(u=>u.skillCD<=0&&u.energy>=40&&!(u.fearUntil>t));
    sym=race===1?(hasHypno?'hypno':'illusion'):key;
    col=race===0?'#ffad50':race===2?'#b5ff4e':hasHypno?'#ee99ff':'#70deff';
    part=readyCount?1:Math.max(...list.map(u=>u.skillCD>0?1-Math.min(1,u.skillCD/skills[key].cd):Math.min(1,(u.energy||0)/need)));
    wait=list.every(u=>u.skillCD>0)?Math.ceil(Math.min(...list.map(u=>u.skillCD)))+'с':Math.floor(Math.max(...list.map(u=>u.energy||0)))+'';
  }
  return {readyCount,sym,col,part:clamp(part,0,1),wait};
}
function triggerSpecialist(kind,race,list){
  const key=kind+':'+race;
  const curGroup=view();
  const sameType=curGroup.length>0&&curGroup.every(u=>u.kind===kind&&u.race===race);
  const doubleTap=Boolean(lastSpecTap&&lastSpecTap.key===key&&elapsed-lastSpecTap.time<.36);
  lastSpecTap={key,time:elapsed};
  // Pure unit selection (identical to selecting on the map — never auto-casts abilities).
  if(doubleTap){
    if(list.length>1){
      select(list);
      toast(game.name(kind,me,race)+' × '+list.length);
    }else if(list[0]){
      select([list[0]]);
      centerOn(list[0]);
    }
    return;
  }
  if(!sameType||curGroup.length>1){
    const u=pickSpecUnit(list,cam);
    if(u)select([u]);
    return;
  }
  const cur=curGroup[0];
  const next=list[(list.indexOf(cur)+1)%list.length]||cur;
  select([next]);
  centerOn(next);
}
function specialistBar(){
  if(spectating())return;
  const groups=[];
  for(const [kind,race] of SPECIALISTS){
    const list=game.all.filter(u=>u.team===me&&u.kind===kind&&u.race===race&&u.hp>0&&!u.build&&!u.illusion&&!u.parent);
    if(list.length)groups.push({kind,race,list});
  }
  if(!groups.length)return;
  const sl=safe.l,topY=91,availH=Math.max(110,sh-128-topY);
  const twoCol=groups.length*58>availH+6;
  const maxRows=twoCol?Math.ceil(groups.length/2):groups.length;
  const ch=clamp(Math.floor((availH-(maxRows-1)*5)/maxRows),44,54);
  const cw=twoCol?84:92,gap=5;
  const curGroup=view();
  groups.forEach(({kind,race,list},idx)=>{
    const colIdx=twoCol?Math.floor(idx/maxRows):0,rowIdx=twoCol?idx%maxRows:idx;
    const x=8+sl+colIdx*(cw+6),y=topY+rowIdx*(ch+gap);
    const {readyCount,sym,col,part,wait}=specStatus(kind,race,list);
    const isChosen=curGroup.length>0&&curGroup.every(u=>u.kind===kind&&u.race===race);
    const id='spec-'+kind+'-'+race,active=pressed===id||isChosen;
    zone(id,x,y,cw,ch,()=>triggerSpecialist(kind,race,list));
    const edge=isChosen?CYAN:readyCount?col:'#3e5870';
    const bg=active?grad(y,ch,'#255372','#112b42'):readyCount?grad(y,ch,'#1a334b','#0d1d2f'):grad(y,ch,'#142233','#0a1422');
    plate(x-1,y-1,cw+2,ch+2,'#020913','#020810',6);
    plate(x,y,cw,ch,bg,edge,5,isChosen?1.8:readyCount?1.25:1);
    if(isChosen)plate(x+1,y+1,cw-2,ch-2,'#57dfff20',CYAN,4);
    const ix=x+24,iy=y+ch*.47;
    if(readyCount)glow(ix,iy,21,col,.26);
    iconSprite(kind,ix,iy,kind==='cruiser'?Math.min(40,ch-8):Math.min(34,ch-12),race);
    const rx=x+cw-23;
    label('×'+list.length,rx,y+16,17,WHITE,'center','Russo',38);
    if(readyCount){
      glyph(sym,rx-(list.length>1?9:0),y+34,col,.52);
      if(list.length>1)label(String(readyCount),rx+10,y+35,12.5,col,'center','Russo',20);
    }else{
      glyph(sym,rx-12,y+34,DIM,.45);
      label(wait,rx+7,y+35,11.5,DIM,'center','Exo',26);
    }
    fill(x+5,y+ch-5,cw-10,2.5,'#050d17');
    if(part>0)fill(x+5,y+ch-5,(cw-10)*part,2.5,readyCount?col:'#4e7898');
  });
}
function minePopup(){
  if(!mineOpen||modal||spectating())return;
  const tac=game.tactics(me);
  const allDrones=game.all.filter(u=>u.team===me&&u.kind==='drone'&&!u.illusion&&u.hp>0&&!u.parent);
  const curC=allDrones.filter(u=>u.order==='gather'&&ore[u.mine]?.type===0).length;
  const curA=allDrones.filter(u=>u.order==='gather'&&ore[u.mine]?.type===1).length;
  const freeN=allDrones.filter(u=>u.order==='idle'&&!u.cast&&!u.constructing&&!u.converting&&!u.repair&&!u.goal).length;
  const wantC=tac.mineC??3, wantA=tac.mineA??1;
  const showRep=game.s.races[me]===0||allDrones.some(u=>u.race===0);
  const x=Math.min(sw-safe.r-312,(showRep?266:208)+safe.l),y=87,w=306,h=202;
  const apply=patch=>{
    const err=issue('tactics',[],{tactics:patch});
    if(err)warn(err);
    else{save();lastView='';}
  };
  zone('minePanel',x,y,w,h,null);
  plate(x-2,y-2,w+4,h+4,'#030a14','#324c64',10,2);
  plate(x,y,w,h,'#0a1a2df5',tac.autoMine?LIME:'#5889a8',8,1.3);

  label('Автодобыча дронов',x+12,y+21,14,WHITE,'left','Russo',170);
  btn('mineToggle',x+w-96,y+7,86,28,()=>apply({autoMine:!tac.autoMine}),tac.autoMine?LIME:'',true);
  label(tac.autoMine?'ВКЛ':'ВЫКЛ',x+w-53,y+21,13,tac.autoMine?LIME:DIM,'center','Russo',76);

  // Кристаллы
  const ry1=y+46;
  plate(x+10,ry1,w-20,38,'#061322','#2a4760',6);
  gem(0,x+26,ry1+19,.86);
  label('Кристаллы',x+40,ry1+13,13.5,CYAN,'left','Russo',96);
  label('сейчас: '+curC,x+40,ry1+28,11.5,DIM,'left','Exo',96);
  btn('mineC-',x+w-128,ry1+4,32,30,()=>apply({autoMine:true,mineC:Math.max(0,wantC-1)}),'',true);
  label('−',x+w-112,ry1+19,19,CYAN,'center','Russo');
  label(String(wantC),x+w-70,ry1+19,17,WHITE,'center','Russo',44);
  btn('mineC+',x+w-46,ry1+4,32,30,()=>apply({autoMine:true,mineC:Math.min(30,wantC+1)}),CYAN,true);
  label('+',x+w-30,ry1+19,19,CYAN,'center','Russo');

  // Газ
  const ry2=y+90;
  plate(x+10,ry2,w-20,38,'#061322','#1e5438',6);
  gem(1,x+26,ry2+19,.86);
  label('Газ',x+40,ry2+13,13.5,'#55fb8b','left','Russo',96);
  label('сейчас: '+curA,x+40,ry2+28,11.5,DIM,'left','Exo',96);
  btn('mineA-',x+w-128,ry2+4,32,30,()=>apply({autoMine:true,mineA:Math.max(0,wantA-1)}),'',true);
  label('−',x+w-112,ry2+19,19,'#55fb8b','center','Russo');
  label(String(wantA),x+w-70,ry2+19,17,WHITE,'center','Russo',44);
  btn('mineA+',x+w-46,ry2+4,32,30,()=>apply({autoMine:true,mineA:Math.min(30,wantA+1)}),'#55fb8b',true);
  label('+',x+w-30,ry2+19,19,'#55fb8b','center','Russo');

  // Быстрые пресеты по текущему числу дронов
  const py=y+136, tot=Math.max(1,allDrones.length);
  const presets=[
    ['Все крист.',()=>apply({autoMine:true,mineC:tot,mineA:0}),CYAN],
    ['3 : 1',()=>{const a=Math.max(1,Math.round(tot*.25));apply({autoMine:true,mineC:Math.max(0,tot-a),mineA:a});},LIME],
    ['1 : 1',()=>{const a=Math.floor(tot/2);apply({autoMine:true,mineC:tot-a,mineA:a});},GOLD],
    ['Сброс',()=>apply({autoMine:false,mineC:0,mineA:0}),DIM]
  ];
  presets.forEach(([txt,fn,col],i)=>{
    const bx=x+10+i*72;
    btn('minePre'+i,bx,py,68,28,fn,'',true);
    label(txt,bx+34,py+14,11.5,col,'center','Russo',62);
  });

  label('Всего дронов: '+allDrones.length+'   ·   Свободно: '+freeN,x+w/2,y+182,12,DIM,'center','Exo',w-20);
}
function tacticsPopup(){
  if(!tacticsOpen||modal||spectating())return;
  const tac=game.tactics(me);
  const showRep=game.s.races[me]===0||game.all.some(u=>u.team===me&&u.kind==='drone'&&u.race===0&&!u.illusion&&u.hp>0);
  const x=Math.min(sw-safe.r-290,(showRep?388:330)+safe.l),y=87,w=284,h=118;
  const apply=patch=>{
    const err=issue('tactics',[],{tactics:patch});
    if(err)warn(err);
    else{save();lastView='';}
  };
  zone('tacticsPanel',x,y,w,h,null);
  plate(x-2,y-2,w+4,h+4,'#030a14','#324c64',10,2);
  plate(x,y,w,h,'#0a1a2df5','#5889a8',8,1.3);

  label('Огонь отряда:',x+12,y+18,13,DIM,'left','Exo');
  const fireOpts=[['focus','10→1'],['duel','1 на 1'],['auto','Авто']];
  fireOpts.forEach(([k,txt],i)=>{
    const bx=x+10+i*89,on=tac.fire===k;
    btn('tacF-'+k,bx,y+29,84,30,()=>apply({fire:k}),on?CYAN:'',true);
    label(txt,bx+42,y+44,13.5,on?CYAN:WHITE,'center','Russo',78);
  });

  label('Приоритет целей:',x+12,y+72,13,DIM,'left','Exo');
  const prioOpts=[['strong','Сначала сильные'],['near','Ближние']];
  prioOpts.forEach(([k,txt],i)=>{
    const bx=x+10+i*134,on=tac.prio===k;
    btn('tacP-'+k,bx,y+83,129,28,()=>apply({prio:k}),on?GOLD:'',true);
    label(txt,bx+64.5,y+97,13,on?GOLD:WHITE,'center','Russo',120);
  });
}
function draw(){
  c.setTransform(pixelScale,0,0,pixelScale,0,0);
  c.imageSmoothingEnabled=true;
  hits=[];
  paintWorld();topBar();bottomBar();
  if(!['build','hangar','tech','lab','repairList','assaultList'].includes(mode)&&!modal)specialistBar();
  progressPanel();
  minePopup();
  tacticsPopup();
  if(mode==='build'&&!modal)withPanelScale(676,478,buildMenu);
  if(mode==='hangar'&&!modal)withPanelScale(718,406,hangarMenu);
  if(mode==='tech'&&!modal)withPanelScale(718,546,techMenu);
  if(mode==='lab'&&!modal)withPanelScale(718,560,labMenu);
  if(mode==='repairList'&&!modal)withPanelScale(708,454,repairMenu);
  if(mode==='assaultList'&&!modal)withPanelScale(708,454,assaultMenu);
  if(lan.playing&&game.s.paused&&!modal){
    const cx=safeCX(),pw=330;
    plate(cx-pw/2,58,pw,40,'#09182af2',GOLD,8,1.8);
    label('⏸ ПАУЗА'+(game.s.pausedBy>=0?' · '+TEAM[game.s.pausedBy]:''),cx-58,78,16,GOLD,'center','Russo',190);
    btn('lanResumePill',cx+46,63,110,30,()=>lan.togglePause(),LIME,true);
    label('Продолжить',cx+101,78,14,LIME,'center','Russo',100);
  }else if(!['build','hangar','tech','lab','repairList','assaultList'].includes(mode)&&banner&&banner.end>elapsed){
    const sl=safe.l,rt=sw-safe.r;
    const w=Math.min(Math.max(180,safeW()-365),Math.max(180,banner.text.length*8.4+38));
    const cx=Math.min(rt-w/2-8,Math.max(safeCX(),250+sl+w/2));
    plate(cx-w/2,60,w,35,'#071121ec',banner.color,7);
    label(banner.text,cx,77,16,banner.color,'center','Exo',w-14);
  }
  heatTip();
  if(modal)modalView();
}


function dialogPanel(w,h,title){
  const x=sw/2,y=(sh-h)/2,l=x-w/2;
  if(!panelTx){
    hits=[];zone('shade',0,0,sw,sh,null);
    fill(0,0,sw,sh,'#010b1acc');
  }else{
    c.save();c.setTransform(pixelScale,0,0,pixelScale,0,0);
    hits=[];hits.push({id:'shade',x:0,y:0,w:sw,h:sh,act:null});
    fill(0,0,sw,sh,'#010b1acc');
    c.restore();
  }
  plate(l-4,y-4,w+8,h+8,'#050d1c','#30465c',18,3);
  plate(l,y,w,h,grad(y,h,'#1c334c','#0a192b'),'#6889a0',16,1.4);
  label(title,x,y+32,23,WHITE,'center','Russo');
  return {x,y,l};
}
function repairMenu(){
  const e=view()[0];
  if(!e||e.kind!=='drone'||e.race!==0){clearMode();return;}
  const w=700,h=446,{x,y,l}=dialogPanel(w,h,'ВЫБОР ОБЪЕКТА ДЛЯ РЕМОНТА');
  const list=game.all.filter(u=>u!==e&&game.allied(u.team,me)&&u.hp>0&&!u.illusion&&!u.build&&!u.cloaked&&!u.buried&&u.hp<game.maxHP(u))
    .sort((a,b)=>dist(e,a)-dist(e,b));
  const perPage=8, pages=Math.max(1,Math.ceil(list.length/perPage));
  repairPage=clamp(repairPage,0,pages-1);
  const slice=list.slice(repairPage*perPage,(repairPage+1)*perPage);
  label(list.length?'Выберите повреждённый объект — после полной починки дрон освободится':'Нет повреждённых своих или союзных объектов',
    x,y+60,14.5,list.length?DIM:GOLD,'center','Exo',w-44);
  if(!list.length){
    glyph('fix',x,y+190,'#46647f',2.1);
    label('Все объекты в полном порядке',x,y+250,18,WHITE,'center','Russo');
  }else{
    const cw=322,ch=68,gapX=14,gapY=10,startX=l+21,startY=y+78;
    slice.forEach((u,i)=>{
      const col=i%2,row=Math.floor(i/2);
      const bx=startX+col*(cw+gapX),by=startY+row*(ch+gapY);
      const maxHP=game.maxHP(u),curHP=Math.ceil(u.hp),pct=clamp(u.hp/maxHP,0,1);
      const isAlly=u.team!==me, active=e.repair&&e.patient===u.id;
      const tone=active?CYAN:isAlly?LIME:'';
      btn('repItem-'+u.id,bx,by,cw,ch,()=>{
        const err=issue('repairTarget',[e],{enemy:u.id});
        if(err)warn(err);
        else{
          toast('Ремонт · '+game.name(u.kind,u.team,u.race)+(isAlly?' (Союзник)':''),LIME);
          audio.play('move');
          clearMode();
        }
      },tone,true);
      iconSprite(u.kind,bx+32,by+34,42,u.race);
      const nameStr=game.name(u.kind,u.team,u.race);
      label(nameStr,bx+62,by+21,15.5,WHITE,'left','Russo',150);
      if(isAlly){
        plate(bx+cw-88,by+8,78,20,'#092619',LIME,4,1);
        label('СОЮЗНИК',bx+cw-49,by+18,10.5,LIME,'center','Russo',70);
      }else if(active){
        plate(bx+cw-88,by+8,78,20,'#082538',CYAN,4,1);
        label('ЧИНИТ',bx+cw-49,by+18,10.5,CYAN,'center','Russo',70);
      }
      fill(bx+62,by+35,cw-76,7,'#050e17');
      fill(bx+62,by+35,(cw-76)*pct,7,pct>.5?LIME:pct>.25?GOLD:RED);
      label(curHP+' / '+maxHP+' ОЗ',bx+62,by+54,13,pct>.5?LIME:pct>.25?GOLD:RED,'left','Exo',130);
      label(Math.round(dist(e,u))+' м',bx+cw-12,by+54,12.5,DIM,'right','Exo',80);
    });
  }
  const footY=y+h-56;
  if(pages>1){
    btn('repPrev',l+22,footY,42,40,()=>{repairPage=(repairPage-1+pages)%pages;},'',true);
    label('‹',l+43,footY+20,22,CYAN,'center','Russo');
    label((repairPage+1)+' / '+pages,l+88,footY+20,14,DIM,'center','Russo');
    btn('repNext',l+114,footY,42,40,()=>{repairPage=(repairPage+1)%pages;},'',true);
    label('›',l+135,footY+20,22,CYAN,'center','Russo');
  }
  if(e.repair){
    btn('repStop',x-112,footY,148,40,()=>{issue('idle',[e]);clearMode();toast('Ремонт отменён',GOLD);},RED,true);
    label('Отмена ремонта',x-38,footY+20,14.5,RED,'center','Russo',136);
  }
  btn('repOnMap',e.repair?x+46:x-142,footY,158,40,()=>{setMode('repair');},CYAN,true);
  label('Указать на карте',e.repair?x+125:x-63,footY+20,14.5,CYAN,'center','Russo',146);
  btn('repClose',l+w-132,footY,110,40,clearMode,'',true);
  label('Закрыть',l+w-77,footY+20,15,WHITE,'center','Exo',96);
}
function assaultMenu(){
  const group=view();
  if(!group.length){clearMode();return;}
  const ref=group[0]||cam;
  const list=knownEnemyBases().slice().sort((a,b)=>dist(ref,a)-dist(ref,b));
  const w=700,h=446,{x,y,l}=dialogPanel(w,h,'ВЫБОР БАЗЫ ДЛЯ ШТУРМА');
  const perPage=8, pages=Math.max(1,Math.ceil(list.length/perPage));
  assaultPage=clamp(assaultPage,0,pages-1);
  const slice=list.slice(assaultPage*perPage,(assaultPage+1)*perPage);
  label(list.length?'Выберите вражеский штаб, на который отправить отряд':'Разведанных вражеских штабов больше нет',
    x,y+60,14.5,list.length?DIM:GOLD,'center','Exo',w-44);
  if(!list.length){
    glyph('target',x,y+190,'#46647f',2.1);
    label('Нет доступных целей',x,y+250,18,WHITE,'center','Russo');
  }else{
    const teamCounts={};
    for(const b of list)teamCounts[b.team]=(teamCounts[b.team]||0)+1;
    const teamSeen={};
    const cw=322,ch=72,gapX=14,gapY=10,startX=l+21,startY=y+78;
    slice.forEach((b,i)=>{
      const idxInTeam=(teamSeen[b.team]=(teamSeen[b.team]||0)+1);
      const col=i%2,row=Math.floor(i/2);
      const bx=startX+col*(cw+gapX),by=startY+row*(ch+gapY);
      const maxHP=game.maxHP(b),curHP=Math.ceil(b.hp),pct=clamp(b.hp/maxHP,0,1);
      const tCol=PAINT[b.team]||RED;
      const title=TEAM[b.team]+(teamCounts[b.team]>1?' · База '+idxInTeam:'');
      btn('assaultItem-'+b.id,bx,by,cw,ch,()=>{
        lan.target=b.id;
        send(group,'advance',b);
        toast('Штурм · '+title,tCol);
      },tCol,true);
      iconSprite('hq',bx+34,by+36,46,b.race);
      label(title,bx+66,by+20,15.5,tCol,'left','Russo',154);
      btn('assaultLook-'+b.id,bx+cw-86,by+7,78,22,()=>{
        centerOn(b);clearMode();
        toast('Обзор · '+title,tCol);
      },'',true);
      label('Показать',bx+cw-47,by+18,11,CYAN,'center','Exo',70);
      fill(bx+66,by+37,cw-80,7,'#050e17');
      fill(bx+66,by+37,(cw-80)*pct,7,pct>.5?LIME:pct>.25?GOLD:RED);
      label(curHP+' / '+maxHP+' ОЗ',bx+66,by+56,12.5,pct>.5?LIME:pct>.25?GOLD:RED,'left','Exo',126);
      label(RACES[b.race].name+' · '+Math.round(dist(ref,b))+' м',bx+cw-12,by+56,12,DIM,'right','Exo',126);
    });
  }
  const footY=y+h-56;
  if(pages>1){
    btn('assaultPrev',l+22,footY,42,40,()=>{assaultPage=(assaultPage-1+pages)%pages;},'',true);
    label('‹',l+43,footY+20,22,CYAN,'center','Russo');
    label((assaultPage+1)+' / '+pages,l+88,footY+20,14,DIM,'center','Russo');
    btn('assaultNext',l+114,footY,42,40,()=>{assaultPage=(assaultPage+1)%pages;},'',true);
    label('›',l+135,footY+20,22,CYAN,'center','Russo');
  }
  btn('assaultClose',l+w-132,footY,110,40,clearMode,'',true);
  label('Закрыть',l+w-77,footY+20,15,WHITE,'center','Exo',96);
}
const mapTitle=a=>MAPS[a].name+' ×'+(a===8?12:a);
const nextArea=a=>MAP_ORDER[(MAP_ORDER.indexOf(a)+1)%MAP_ORDER.length];
function raceMenu(){
  const {x,y,l}=dialogPanel(726,546,'ВЫБЕРИТЕ РАСУ');
  if(!Array.isArray(setup.ore)||setup.ore.length!==2)setup.ore=DEFAULT_ORE.slice();
  if(!Array.isArray(setup.startRes)||setup.startRes.length!==2)setup.startRes=DEFAULT_START.slice();
  const selectedRace=setup.race;
  for(let i=0;i<3;i++){
    const r=RACES[i],left=l+18+i*234,mid=left+111,on=i===selectedRace;
    btn('race'+i,left,y+59,222,235,()=>{setup.race=i;setup.mapMenu=false;},on?CYAN:'');
    if(on){
      brackets(mid,y+176,109,115,r.color,12,2);
      glyph('yes',left+199,y+81,r.color,.8);
    }
    label(r.name,mid,y+83,20,r.color,'center','Russo');
    glow(mid,y+142,73,r.color,on?.19:.07);
    imageUnit('hq',0,0,mid-10,y+158,.92,i);
    imageUnit('tank',0,7,mid+48,y+164,1.46,i);
    imageUnit('wing',0,1,mid-61,y+125,1.2,i);
    for(let j=0;j<r.detail.length;j++)label(r.detail[j],mid,y+208+21*j,16,on?WHITE:'#c0d4e4','center','Exo',206);
  }
  const specs=[
    ['mode','Режим',setup.creative?'Творческий':'Обычный'],
    ['opponent','Враг',RACES[setup.opponent].name],
    ['difficulty','ИИ',LEVELS[setup.level]],
    ['mapArea','Карта',mapTitle(setup.area)]
  ];
  specs.forEach(([id,name,value],i)=>{
    const left=l+18+i*175;
    btn(id,left,y+304,165,48,()=>{
      if(id==='mapArea'){setup.mapMenu=!setup.mapMenu;lastView='';return;}
      setup.mapMenu=false;
      if(id==='mode')setup.creative=!setup.creative;
      else if(id==='difficulty')setup.level=(setup.level+1)%LEVELS.length;
      else setup.opponent=(setup.opponent+1)%3;
      lastView='';
    },id==='mapArea'&&setup.mapMenu?CYAN:id==='mode'&&setup.creative?GOLD:'');
    label(name,left+10,y+328,14,DIM,'left','Exo',52);
    if(id==='difficulty')diffLabel(setup.level,left+145,y+328,15,WHITE,'right',98);
    else label(value,left+144,y+328,14.5,id==='mode'&&setup.creative?GOLD:id==='mapArea'?GOLD:WHITE,'right','Russo',96);
    label(id==='mapArea'?'▴':'›',left+155,y+327,17,CYAN,'center');
  });
  // Залежи в одной кучке (шаг 1000)
  const stepOre=(idx,d)=>{setup.mapMenu=false;setup.ore[idx]=clamp((setup.ore[idx]||DEFAULT_ORE[idx])+d,1000,50000);lastView='';};
  const oreRowY=y+360;
  for(let i=0;i<2;i++){
    const ox=l+18+i*351,col=i?'#55fb8b':CYAN;
    plate(ox,oreRowY,339,44,'#081728','#36516a',6);
    gem(i,ox+20,oreRowY+22,.92);
    label(i?'Газ в гейзере':'Кристаллы в кучке',ox+38,oreRowY+22,14.5,DIM,'left','Exo',134);
    btn('oreDec'+i,ox+174,oreRowY+4,38,36,()=>stepOre(i,-1000),'',true);
    label('−',ox+193,oreRowY+22,20,col,'center','Russo');
    label(String(setup.ore[i]),ox+254,oreRowY+22,17,col,'center','Russo',76);
    btn('oreInc'+i,ox+295,oreRowY+4,38,36,()=>stepOre(i,1000),'',true);
    label('+',ox+314,oreRowY+22,20,col,'center','Russo');
  }
  // Стартовые ресурсы (кристаллы шаг 100, газ шаг 50)
  const stepStart=(idx,d)=>{setup.mapMenu=false;setup.startRes[idx]=clamp((setup.startRes[idx]??DEFAULT_START[idx])+d,idx?0:100,20000);lastView='';};
  const stRowY=y+410;
  for(let i=0;i<2;i++){
    const ox=l+18+i*351,col=i?'#55fb8b':CYAN,step=i?50:100;
    plate(ox,stRowY,339,44,'#081728','#36516a',6);
    gem(i,ox+20,stRowY+22,.92);
    label(i?'Старт. газ':'Старт. кристаллы',ox+38,stRowY+22,14.5,DIM,'left','Exo',134);
    btn('stDec'+i,ox+174,stRowY+4,38,36,()=>stepStart(i,-step),'',true);
    label('−',ox+193,stRowY+22,20,col,'center','Russo');
    label(String(setup.startRes[i]),ox+254,stRowY+22,17,col,'center','Russo',76);
    btn('stInc'+i,ox+295,stRowY+4,38,36,()=>stepStart(i,step),'',true);
    label('+',ox+314,stRowY+22,20,col,'center','Russo');
  }
  const posMode=setup.randomBases?2:(setup.spawn?1:0);
  const posLabel=posMode===2?'🎲 Случ.':spawnLabel(2,posMode);
  btn('back',l+18,y+468,164,54,()=>{setup.mapMenu=false;modal=setup.back;lastView='';});
  label('Назад',l+100,y+495,17.5,WHITE,'center');
  btn('soloPos',l+192,y+468,176,54,()=>{
    setup.mapMenu=false;
    const next=(posMode+1)%3;
    setup.randomBases=next===2;
    setup.spawn=next===1?1:0;
    lastView='';
  },posMode===2?GOLD:CYAN);
  label('Базы: '+posLabel,l+280,y+495,15.5,posMode===2?GOLD:CYAN,'center','Russo',164);
  btn('startSolo',l+378,y+468,330,54,()=>{
    setup.mapMenu=false;
    newGame(setup.level,[setup.race,setup.opponent],setup.area,Boolean(setup.creative),setup.ore,setup.startRes,setup.spawn?1:0,Boolean(setup.randomBases));
  },setup.creative?GOLD:CYAN);
  label(setup.creative?'Начать · Творческий':game.s.engaged&&!game.s.result?'Начать заново':'Начать бой',l+543,y+495,18.5,setup.creative?GOLD:CYAN,'center','Russo',316);
  // Выпадающий вверх список выбора карты
  if(setup.mapMenu){
    const mw=192,itemH=36,mh=MAP_ORDER.length*itemH+12;
    const mx=l+18+3*175+165-mw,my=y+300-mh;
    plate(mx-2,my-2,mw+4,mh+4,'#030a14','#3c5a74',9,2);
    plate(mx,my,mw,mh,'#0a1d32f8',CYAN,7,1.4);
    MAP_ORDER.forEach((a,idx)=>{
      const iy=my+6+idx*itemH,on=setup.area===a;
      btn('pickSoloMap-'+a,mx+6,iy,mw-12,itemH-4,()=>{
        setup.area=a;setup.mapMenu=false;lastView='';
      },on?GOLD:CYAN,true);
      label(mapTitle(a),mx+mw/2,iy+(itemH-4)/2,14.5,on?GOLD:WHITE,'center','Russo',mw-20);
    });
  }
}

function openCreative(tab){
  if(lan.playing)return;
  game.enableCreative();
  if(tab!==undefined)creativeTab=tab;
  else{
    const cur=view()[0];
    if(cur&&CREATIVE_UNITS.includes(cur.kind))creativeUnitIdx=CREATIVE_UNITS.indexOf(cur.kind);
  }
  creativePad=null;
  openModal('creative');
}
function applyCreativeHPChange(mutator){
  const ratios=new Map();
  for(const u of game.all)if(u.hp>0)ratios.set(u.id,u.hp/Math.max(1,game.maxHP(u)));
  mutator();
  for(const u of game.all)if(u.hp>0){
    const r=ratios.get(u.id)??1;
    u.hp=clamp(Math.ceil(r*game.maxHP(u)),1,game.maxHP(u));
  }
}
function creativePadKey(k){
  if(!creativePad)return;
  if(k==='Backspace')creativePad.val=creativePad.val.slice(0,-1);
  else if(k==='.'){
    if(creativePad.float&&!creativePad.val.includes('.')&&creativePad.val.length<9)
      creativePad.val=(creativePad.val||'0')+'.';
  }else if(creativePad.val.length<8){
    creativePad.val=creativePad.val==='0'?k:creativePad.val+k;
  }
  lastView='';
}
function creativePadApply(){
  if(!creativePad)return;
  const n=Number(creativePad.val);
  if(Number.isFinite(n)&&creativePad.val!==''){
    creativePad.apply(clamp(n,creativePad.min,creativePad.max));
    save();
  }
  creativePad=null;lastView='';
}
function creativeAbilityDesc(kind,race){
  if(kind==='all')return 'Все способности и зарядка';
  if(kind==='spy')return ['Помехи · база 18 с','Гипноз / Иллюзия · база 25 с','Заражение · база 28 с'][race];
  if(kind==='healer')return ['Рёв Робозиллы · база 90 с','Поле друида · база 20 с','Перелить донора · база 4 с'][race];
  if(kind==='cruiser')return ['Энергопушка · база 25 с','Выпуск звена · база 3 с','Чутьё Матки · база 24 с'][race];
  if(kind==='drone'&&race===0)return 'Взлом дрона · база 32 с';
  if(kind==='relay'&&race===1)return 'Импульс щитов · база 35 с';
  if(kind==='nova')return 'Орбитальный удар · база 60 с';
  return 'Нет активной способности';
}
function creativeMenu(){
  game.enableCreative();
  const cr=game.s.creative;
  const {x,y,l}=dialogPanel(734,508,'ТВОРЧЕСКИЙ РЕЖИМ');
  btn('closeCreative',l+669,y+10,48,38,closeModal);
  glyph('close',l+693,y+29);
  for(let i=0;i<2;i++){
    const tx=l+18+i*354,on=creativeTab===i&&!creativePad;
    btn('crtab'+i,tx,y+52,344,36,()=>{creativeTab=i;creativePad=null;lastView='';},on?GOLD:'');
    label(i?'ПАРАМЕТРЫ ЮНИТОВ (УРОН · ХП · КД)':'РЕСУРСЫ И МГНОВЕННАЯ СТРОЙКА',tx+172,y+70,15.5,on?GOLD:WHITE,'center','Russo',330);
  }
  if(creativePad){
    const pw=456,pl=x-pw/2;
    label(creativePad.title,x,y+107,18,GOLD,'center','Russo',520);
    plate(pl,y+122,pw,46,'#071523',CYAN,8,1.4);
    label(creativePad.val||'0',x,y+145,24,WHITE,'center','Russo',pw-30);
    const keys=['1','2','3','4','5','6','7','8','9',creativePad.float?'.':'00','0','Backspace'];
    keys.forEach((key,i)=>{
      const kx=pl+(i%4)*116,ky=y+178+Math.floor(i/4)*55;
      btn('cpad-'+key,kx,ky,108,47,()=>{
        if(key==='00'){creativePadKey('0');creativePadKey('0');}
        else creativePadKey(key);
      });
      label(key==='Backspace'?'Стереть':key,kx+54,ky+24,18,key==='Backspace'?GOLD:WHITE,'center',key==='Backspace'?'Exo':'Russo');
    });
    label('Диапазон: '+creativePad.min+' – '+creativePad.max,x,y+352,14,DIM,'center');
    btn('cpadCancel',pl,y+368,152,48,()=>{creativePad=null;lastView='';});
    label('Отмена',pl+76,y+392,17,WHITE,'center');
    btn('cpadOk',pl+164,y+368,292,48,creativePadApply,CYAN);
    label('Применить',pl+310,y+392,18,CYAN,'center','Russo');
    return;
  }
  if(creativeTab===0){
    const stock=game.s.stock[me];
    const resRows=[
      [0,'Кристаллы',CYAN,[['0',0,true],['−500',-500],['+500',500],['+5К',5000],['50К',50000,true]]],
      [1,'Газ','#55fb8b',[['0',0,true],['−250',-250],['+250',250],['+2.5К',2500],['50К',50000,true]]]
    ];
    resRows.forEach(([idx,title,col,steps],r)=>{
      const ry=y+98+r*52;
      plate(l+18,ry,698,46,'#081728','#36516a',6);
      gem(idx,l+38,ry+23,1.05);
      label(title,l+58,ry+23,17,WHITE,'left','Russo',94);
      btn('editRes'+idx,l+156,ry+4,132,38,()=>{
        creativePad={title:title+' · введите число',val:String(stock[idx]),min:0,max:999999,float:false,
          apply:v=>{stock[idx]=Math.round(v);}};
        lastView='';
      },col,true);
      label(stock[idx]+'  ✎',l+222,ry+23,17,col,'center','Russo',122);
      steps.forEach(([txt,delta,exact],j)=>{
        const bx=l+296+j*84;
        btn('rstep'+idx+'-'+j,bx,ry+4,78,38,()=>{
          stock[idx]=clamp(exact?delta:stock[idx]+delta,0,999999);
          lastView='';save();
        },exact&&delta>0?col:'',true);
        label(txt,bx+39,ry+23,15,exact&&delta>0?col:WHITE,'center','Russo',72);
      });
    });
    const toggles=[
      ['instBuild','Мгновенная стройка зданий',cr.instantBuild,()=>cr.instantBuild=!cr.instantBuild],
      ['freeBuild','Строить везде и бесплатно',cr.freeBuild,()=>cr.freeBuild=!cr.freeBuild],
      ['instProd','Мгновенные войска и наука',cr.instantProd,()=>cr.instantProd=!cr.instantProd],
      ['pauseAI',cr.pauseAI?'ИИ врага: НА ПАУЗЕ':'ИИ врага: АКТИВЕН',!cr.pauseAI,()=>cr.pauseAI=!cr.pauseAI]
    ];
    toggles.forEach(([id,txt,on,fn],i)=>{
      const tx=l+18+(i%2)*354,ty=y+205+Math.floor(i/2)*44;
      btn('ctog-'+id,tx,ty,344,38,()=>{fn();lastView='';save();},on?LIME:'',true);
      label(txt,tx+14,ty+19,15,WHITE,'left','Exo',255);
      label(id==='pauseAI'?(cr.pauseAI?'ПАУЗА':'ИГРАЕТ'):(on?'ВКЛ':'ВЫКЛ'),tx+330,ty+19,15,on?LIME:GOLD,'right','Russo',72);
    });
    btn('ctog-revealBase',l+18,y+294,344,38,()=>{cr.revealEnemyBase=!cr.revealEnemyBase;lastView='';save();},cr.revealEnemyBase?CYAN:'',true);
    label('Видеть базу врага',l+32,y+313,15,WHITE,'left','Exo',255);
    label(cr.revealEnemyBase?'ВКЛ':'ВЫКЛ',l+348,y+313,15,cr.revealEnemyBase?CYAN:GOLD,'right','Russo',72);
    btn('ctog-noFog',l+372,y+294,344,38,()=>{cr.noFog=!cr.noFog;lastView='';save();},cr.noFog?LIME:'',true);
    label('Без тумана (для себя)',l+386,y+313,15,WHITE,'left','Exo',255);
    label(cr.noFog?'ВКЛ':'ВЫКЛ',l+702,y+313,15,cr.noFog?LIME:GOLD,'right','Russo',72);
    const pTeam=cr.placeTeam||0;
    const pRace=validRace(cr.placeRace)?cr.placeRace:game.s.races[pTeam];
    label('МОМЕНТАЛЬНО ПОСТАВИТЬ:',l+20,y+357,15,GOLD,'left','Russo',225);
    btn('cPlaceRace',l+246,y+340,150,34,()=>{
      cr.placeRace=((validRace(cr.placeRace)?cr.placeRace:game.s.races[pTeam])+1)%3;lastView='';
    },'',true);
    label('Раса: '+RACES[pRace].name,l+321,y+357,14.5,RACES[pRace].color,'center','Exo',140);
    btn('cPlaceTeam',l+402,y+340,142,34,()=>{cr.placeTeam=pTeam?0:1;lastView='';},pTeam?RED:CYAN,true);
    label('Кому: '+(pTeam?'Врагу':'Себе'),l+473,y+357,14.5,pTeam?RED:CYAN,'center','Exo',132);
    btn('cHealAll',l+550,y+340,166,34,()=>{
      game.healAndChargeTeam(me);game.unlockAllSkills(me);audio.play('ready');toast('Войска заряжены и все умения открыты',LIME);lastView='';
    },LIME,true);
    label('Заряд + все скилы',l+633,y+357,14,LIME,'center','Exo',156);

    const blds=['hq','factory','relay','tower','lab','nova'];
    blds.forEach((k,i)=>{
      const bx=l+18+i*117,by=y+381;
      btn('cstamp-'+k,bx,by,111,108,()=>{
        closeModal();setMode('creativePlace',k);
        toast('Касайтесь карты, чтобы мгновенно ставить «'+game.name(k,pTeam,pRace)+'»',GOLD);
      },k==='nova'?GOLD:CYAN);
      iconSprite(k,bx+55.5,by+43,k==='hq'?58:50,pRace);
      label(game.name(k,pTeam,pRace),bx+55.5,by+86,14,k==='nova'?GOLD:WHITE,'center','Russo',104);
    });
    return;
  }
  // Tab 1: Unit stats (Damage, Max HP, Special Ability Cooldown)
  const race=game.s.races[me];
  const kind=CREATIVE_UNITS[creativeUnitIdx]||'all';
  const isAll=kind==='all';
  const ov=!isAll?(cr.units[kind]||(cr.units[kind]={})) : null;
  const ensureOv=()=>cr.units[kind]||(cr.units[kind]={});
  const baseStat=!isAll?stats(kind,race):null;

  btn('cPrevUnit',l+18,y+98,48,50,()=>{creativeUnitIdx=(creativeUnitIdx-1+CREATIVE_UNITS.length)%CREATIVE_UNITS.length;lastView='';});
  label('◀',l+42,y+123,19,CYAN,'center');
  btn('cPickCur',l+72,y+98,360,50,()=>{
    const cur=view()[0];
    if(cur&&CREATIVE_UNITS.includes(cur.kind)&&CREATIVE_UNITS.indexOf(cur.kind)!==creativeUnitIdx){
      creativeUnitIdx=CREATIVE_UNITS.indexOf(cur.kind);
    }else creativeUnitIdx=(creativeUnitIdx+1)%CREATIVE_UNITS.length;
    lastView='';
  },CYAN);
  if(isAll){
    glyph('army',l+104,y+123,GOLD,1.3);
    label('ВСЯ АРМИЯ (множители)',l+134,y+115,17.5,GOLD,'left','Russo',286);
    label('Действует сразу на все типы войск',l+134,y+135,13.5,DIM,'left','Exo',286);
  }else{
    iconSprite(kind,l+104,y+123,40,race);
    const uTitle=game.name(kind,me,race)+(units[kind].building?' (здание)':'');
    label(uTitle,l+136,y+115,18,WHITE,'left','Russo',284);
    label('Нажмите для смены или стрелки ◀ ▶',l+136,y+135,13,DIM,'left','Exo',284);
  }
  btn('cNextUnit',l+438,y+98,48,50,()=>{creativeUnitIdx=(creativeUnitIdx+1)%CREATIVE_UNITS.length;lastView='';});
  label('▶',l+462,y+123,19,CYAN,'center');

  btn('cScope',l+492,y+98,114,50,()=>{
    applyCreativeHPChange(()=>{cr.applyAll=!cr.applyAll;});
    game.syncCreativeCooldowns();lastView='';save();
  },cr.applyAll?RED:'');
  label('Статы:',l+549,y+114,13,DIM,'center');
  label(cr.applyAll?'Всем':'Своим',l+549,y+133,15.5,cr.applyAll?RED:CYAN,'center','Russo',102);

  btn('cResetOne',l+612,y+98,104,50,()=>{
    applyCreativeHPChange(()=>{
      if(isAll)cr.global={atk:1,hp:1,cd:1};
      else delete cr.units[kind];
    });
    game.syncCreativeCooldowns();lastView='';save();
  });
  label('Сброс',l+664,y+123,16,WHITE,'center','Russo');

  // Compute current & base values for Damage, HP, Cooldown
  const hasWeapon=isAll||kind==='nova'||Boolean(baseStat.damage);
  const baseAtk=isAll?1:kind==='nova'?NOVA_DAMAGE:(baseStat.damage||0);
  const curAtk=isAll?(cr.global.atk??1):(Number.isFinite(ov?.atk)?ov.atk:baseAtk);
  const baseHP=isAll?1:baseStat.hp;
  const curHP=isAll?(cr.global.hp??1):(Number.isFinite(ov?.hp)?ov.hp:baseHP);
  const baseCD=isAll?1:baseAbilityCD(kind,race);
  const hasCD=isAll||baseCD>0;
  const curCD=isAll?(cr.global.cd??1):(Number.isFinite(ov?.cd)?ov.cd:baseCD);

  const fmtMult=v=>'×'+(Math.round(v*100)/100);
  const rows=[
    {
      id:'atk',title:'Урон',
      sub:isAll?'Общий множитель урона':hasWeapon?'База: '+baseAtk+(kind==='cruiser'&&race===0?' (пушка 600)':''):'Юнит без оружия',
      enabled:hasWeapon,col:GOLD,
      display:!hasWeapon?'—':isAll?fmtMult(curAtk):Math.round(curAtk*10)/10+' ед.',
      openPad:()=>{
        creativePad={
          title:(isAll?'Множитель урона':'Урон · '+game.name(kind,me,race)),
          val:String(Math.round(curAtk*100)/100),min:0,max:isAll?100:99999,float:true,
          apply:v=>{if(isAll)cr.global.atk=v;else ensureOv().atk=v;}
        };lastView='';
      },
      steps:[['−25%',.75],['−10%',.9],['1×',null],['+25%',1.25],['×2',2]],
      stepFn:(mult)=>{
        if(mult===null){if(isAll)cr.global.atk=1;else if(cr.units[kind])delete cr.units[kind].atk;}
        else if(isAll)cr.global.atk=clamp(Math.round((cr.global.atk??1)*mult*100)/100,0,100);
        else ensureOv().atk=clamp(Math.round(Math.max(1,curAtk)*mult*10)/10,0,99999);
      }
    },
    {
      id:'hp',title:'Здоровье (ХП)',
      sub:isAll?'Общий множитель ОЗ':'База: '+baseHP+' ОЗ',
      enabled:true,col:LIME,
      display:isAll?fmtMult(curHP):Math.round(curHP)+' ОЗ',
      openPad:()=>{
        creativePad={
          title:(isAll?'Множитель здоровья':'Макс. ХП · '+game.name(kind,me,race)),
          val:String(isAll?Math.round(curHP*100)/100:Math.round(curHP)),min:isAll?.1:1,max:isAll?100:999999,float:isAll,
          apply:v=>applyCreativeHPChange(()=>{if(isAll)cr.global.hp=v;else ensureOv().hp=Math.round(v);})
        };lastView='';
      },
      steps:[['−25%',.75],['−10%',.9],['1×',null],['+25%',1.25],['×2',2]],
      stepFn:(mult)=>applyCreativeHPChange(()=>{
        if(mult===null){if(isAll)cr.global.hp=1;else if(cr.units[kind])delete cr.units[kind].hp;}
        else if(isAll)cr.global.hp=clamp(Math.round((cr.global.hp??1)*mult*100)/100,.1,100);
        else ensureOv().hp=clamp(Math.round(Math.max(1,curHP)*mult),1,999999);
      })
    },
    {
      id:'cd',title:'КД способности',
      sub:creativeAbilityDesc(kind,race),
      enabled:hasCD,col:CYAN,
      display:!hasCD?'—':curCD<=.05?'0 с (БЕЗ КД)':isAll?fmtMult(curCD):(Math.round(curCD*10)/10)+' с',
      openPad:()=>{
        creativePad={
          title:(isAll?'Множитель КД способностей':'КД (сек) · '+game.name(kind,me,race)),
          val:String(Math.round(curCD*100)/100),min:0,max:isAll?20:600,float:true,
          apply:v=>{
            if(isAll)cr.global.cd=v;else ensureOv().cd=v;
            game.syncCreativeCooldowns();
          }
        };lastView='';
      },
      steps:[['0 с',0],['−50%',.5],['1×',null],['+50%',1.5],['×2',2]],
      stepFn:(mult)=>{
        if(mult===null){if(isAll)cr.global.cd=1;else if(cr.units[kind])delete cr.units[kind].cd;}
        else if(mult===0){if(isAll)cr.global.cd=0;else ensureOv().cd=0;}
        else if(isAll)cr.global.cd=clamp(Math.round(((cr.global.cd??1)||1)*mult*100)/100,0,20);
        else ensureOv().cd=clamp(Math.round((curCD>0?curCD:baseCD)*mult*10)/10,0,600);
        game.syncCreativeCooldowns();
      }
    }
  ];

  rows.forEach((row,idx)=>{
    const ry=y+160+idx*72;
    plate(l+18,ry,698,62,'#081728','#36516a',6);
    label(row.title,l+32,ry+21,17.5,row.enabled?WHITE:DIM,'left','Russo',185);
    label(row.sub,l+32,ry+44,13.5,DIM,'left','Exo',185);
    if(row.enabled){
      btn('cedit-'+row.id,l+222,ry+9,150,44,row.openPad,row.col,true);
      label(row.display+' ✎',l+297,ry+31,16,row.col,'center','Russo',140);
      row.steps.forEach(([txt,mult],j)=>{
        const bx=l+380+j*67;
        btn('cstep-'+row.id+'-'+j,bx,ry+9,63,44,()=>{row.stepFn(mult);lastView='';save();},mult===0?row.col:'',true);
        label(txt,bx+31.5,ry+31,14.5,mult===0?row.col:WHITE,'center','Russo',57);
      });
    }else{
      label('Не применяется к этому типу',l+460,ry+31,15,DIM,'center','Exo',320);
    }
  });

  if(!isAll&&kind!=='escort'){
    const pTeam=cr.placeTeam||0,pRace=validRace(cr.placeRace)?cr.placeRace:game.s.races[pTeam];
    btn('cSpawnUnit',l+18,y+388,456,54,()=>{
      closeModal();setMode('creativePlace',kind);
      toast('Касайтесь карты, чтобы создавать «'+game.name(kind,pTeam,pRace)+'»',CYAN);
    },CYAN);
    label('Создавать «'+game.name(kind,pTeam,pRace)+'» на карте ('+(pTeam?'Врагу':'Себе')+')',l+246,y+415,17,CYAN,'center','Russo',436);
  }else{
    btn('cChargeArmy',l+18,y+388,456,54,()=>{
      game.healAndChargeTeam(me);audio.play('ready');toast('Армия полностью вылечена и заряжена',LIME);lastView='';
    },LIME);
    label('Вылечить и перезарядить всю армию (100%)',l+246,y+415,17,LIME,'center','Russo',436);
  }
  btn('cResetAll',l+484,y+388,232,54,()=>{
    applyCreativeHPChange(()=>{cr.global={atk:1,hp:1,cd:1};cr.units={};});
    game.syncCreativeCooldowns();toast('Параметры возвращены к балансу 1.6',CYAN);lastView='';save();
  });
  label('Сбросить все статы',l+600,y+415,16.5,WHITE,'center','Exo',216);
}
function buildMenu(){
  const builder=view()[0];
  const notice=banner&&banner.end>elapsed;
  const {x,y,l}=dialogPanel(668,470,notice?'':'СТРОИТЕЛЬСТВО');
  if(notice)label(banner.text,x,y+32,19,banner.color,'center','Exo',514);
  btn('closeBuild',l+601,y+12,49,40,clearMode);
  glyph('close',l+625,y+32);
  const choices=[
    ['hq','Новая база · +16 мест'],['gas','Добыча газа на гейзере'],
    ['factory','Выпуск отрядов'],['relay',builder.race===1?'+8 мест · импульс':'+8 мест для отрядов'],
    ['tower','Оборона базы'],['lab','Открывает умения расы'],
    ['nova','Удар 900/320 · запуск 150/50']
  ];
  const novaTier=game.novaTier(me),novaLock=game.isCreativeOwner(me)&&game.s.creative.freeBuild?'':game.novaLock(me);
  choices.forEach(([kind,detail],i)=>{
    const a=units[kind],left=l+18+i%2*322,top=y+62+Math.floor(i/2)*99;
    const width=310;
    const tone=kind==='nova'?GOLD:kind==='gas'?'#55fb8b':kind==='lab'?CYAN:'';
    btn('act-'+kind,left,top,width,90,()=>startAction(builder,kind),tone);
    iconSprite(kind,left+47,top+45,kind==='hq'?74:64,builder.race);
    label(game.name(kind,me,builder.race),left+94,top+21,17.5,tone||WHITE,'left','Russo',206);
    if(kind==='nova'&&novaLock){
      // Замок: сразу видно, что нужно изучить.
      label(novaTier?'Построено '+game.novaCount(me)+' из '+novaTier:'Орудие не изучено',left+94,top+45,14.5,DIM,'left','Exo',206);
      label(novaTier<NOVA_TIERS.length?'🔒 '+labName(builder.race)+' · «'+NOVA_TIERS[novaTier].name+'»':'Это предел',left+94,top+69,14,GOLD,'left','Exo',210);
      return;
    }
    label(kind==='nova'?'Можно ещё '+(novaTier?novaTier-game.novaCount(me):1)+' · запуск 150/50':detail,left+94,top+45,14.5,DIM,'left','Exo',206);
    showCost(a.cost,left+138,top+69,100);
    glyph('time',left+222,top+69,DIM,.75);
    label(a.time+' с',left+238,top+69,15,DIM);
  });
}
function labMenu(){
  const e=view()[0];
  if(!e||e.kind!=='lab'){clearMode();return;}
  const race=e.race,list=LAB_TECHS[race]||[];
  const {l,y}=actionSheet(labName(race).toUpperCase()+'  /  УМЕНИЯ',552);
  const rowH=list.length>5?63:75;
  {
    // Три ступени «Новы»: каждая разрешает держать ещё одно орудие.
    const left=l+17,top=y+60,tier=game.novaTier(me),next=NOVA_TIERS[tier];
    const study=game.all.find(b=>b.team===me&&b.kind==='lab'&&b.hp>0&&b.study?.key==='nova')?.study;
    const col=study?GOLD:next?'#ffb86b':LIME;
    btn('lab-nova',left,top,676,70,()=>{
      const err=issue('labResearch',[e],{key:'nova'});
      if(err)warn(err);
      else{clearMode();toast('Изучение · '+(next?next.name:'Нова'),CYAN);}
    },study?GOLD:next?GOLD:LIME);
    glyph('target',left+30,top+35,col,1.25);
    label(study?study.name:next?next.name:'Нова · все ступени',left+60,top+22,18,col,'left','Russo',190);
    label(next?'Разрешит держать орудий: '+(tier+1)+' · сейчас '+tier:'Можно держать три орудия',left+60,top+48,14,WHITE,'left','Exo',300);
    for(let j=0;j<3;j++)plate(left+370+26*j,top+27,20,16,j<tier?col:'#081523','#b98a4e',3);
    if(study){
      label('Осталось '+Math.ceil(study.remaining)+' с',left+644,top+35,17,GOLD,'right','Russo');
      fill(left+9,top+64,658*(1-study.remaining/study.total),3,GOLD);
    }else if(next){
      c.save();c.translate(left+504,top+35);c.scale(1.12,1.12);showCost(next.cost,0,0,100);c.restore();
      glyph('time',left+578,top+35,DIM,.85);label(next.time+' с',left+594,top+35,15.5,WHITE);
      label('›',left+654,top+35,24,CYAN,'center','Russo');
    }else label('Изучено',left+644,top+35,17,LIME,'right','Russo');
  }
  list.forEach((item,i)=>{
    const left=l+17,top=y+138+i*(rowH+4);
    const done=game.hasSkill(me,item.key,race);
    const study=game.all.find(b=>b.team===me&&b.kind==='lab'&&b.hp>0&&b.study?.key==='sk_'+item.key)?.study;
    const col=study?GOLD:done?LIME:CYAN;
    btn('lab-'+item.key,left,top,676,rowH,()=>{
      const err=issue('labResearch',[e],{key:item.key});
      if(err)warn(err);
      else{clearMode();toast('Изучение · '+item.name,CYAN);}
    },study?GOLD:done?LIME:'');
    glyph(item.key==='plunder'||item.key==='siphon'?'tech':item.key==='field'?'fix':item.key,left+30,top+rowH/2,col,1.0);
    label(item.name,left+60,top+rowH*.34,17.5,done?LIME:WHITE,'left','Russo',210);
    label(item.desc,left+60,top+rowH*.70,14,DIM,'left','Exo',360);
    if(done||study){
      label(study?'Осталось '+Math.ceil(study.remaining)+' с':'Изучено',left+644,top+rowH/2,17,col,'right','Russo');
      if(study)fill(left+9,top+rowH-5,658*(1-study.remaining/study.total),3,GOLD);
    }else{
      c.save();c.translate(left+474,top+rowH/2);c.scale(1.12,1.12);showCost(item.cost,0,0,115);c.restore();
      glyph('time',left+560,top+rowH/2,DIM,.85);
      label(item.time+' с',left+576,top+rowH/2,15.5,WHITE);
      label('›',left+648,top+rowH/2,24,CYAN,'center','Russo');
    }
  });
}


function actionSheet(title,h){
  const notice=banner&&banner.end>elapsed;
  const {x,y,l}=dialogPanel(710,h,notice?'':title);
  if(notice)label(banner.text,x,y+32,19,banner.color,'center','Exo',536);
  btn('closeSheet',l+643,y+12,49,40,clearMode);
  glyph('close',l+667,y+32);
  return {x,y,l};
}
function hangarMenu(){
  const e=view()[0],race=e.race,r=RACES[race];
  const {l,x,y}=actionSheet('АНГАР  /  '+r.name.toUpperCase(),398);
  const catalogSpecial=[
    ['spy', ['Скрывается от врага','на 25 секунд.',...[
      ['Помехи отключают','оружие цели на 8 с.'],
      ['Гипноз на 25 с или','копия цели на 35 с.'],
      ['Заражает за 6 с.','Может закопаться.']
    ][race]]],
    ['cruiser',[
      ['Радар видит скрытых.','Пушка за 100 энергии','заряжается 3 с и','наносит 600 урона.'],
      ['Строит до 10 машин.','Выберите корабль,','чтобы заказать','перехватчики.'],
      ['Выводит до 15 пчёл.','Чутьё ищет врагов','12 с. Радиус от 30','до 270 при 15 пчёлах.']
    ][race]]
  ];
  catalogSpecial.push(['healer',[
    ['Чинит до 18 ОЗ','за 3 кристалла.','Рёв гонит врагов','к их штабам на 6 с.'],
    ['Радар ищет скрытых.','Поле за 60 энергии','лечит войска и базу','в течение 12 секунд.'],
    ['Быстро заживляет','раны. Передаёт до','95 здоровья бойцу','или зданию.']
  ][race]]);
  catalogSpecial.forEach(([k,lines],i)=>{
    const left=l+16+i*229,mid=left+110,top=y+64,a=stats(k,race);
    const col=r.color;
    btn('act-'+k,left,top,220,315,()=>{
      const err=issue('produce',[e],{kind:k});
      if(err)warn(err);
      else{clearMode();toast(game.name(k,me,race)+' · в очереди');}
    },i===1?r.color:'');
    label(game.name(k,me,race),mid,top+26,21,col,'center','Russo');
    glow(mid,top+88,61,col,.18);
    iconSprite(k,mid,top+85,k==='cruiser'?96:66,race);
    lines.forEach((s,j)=>label(s,mid,top+148+21*j,16,WHITE,'center','Exo',206));
    line(left+16,top+233,left+204,top+233,'#46657c');
    glyph('time',mid-65,top+254,DIM,.78);
    label(a.time+' с',mid-49,top+254,15,WHITE);
    gem(2,mid+23,top+254,.68);
    label(String(a.supply),mid+41,top+254,15,WHITE);
    c.save();c.translate(mid,top+288);c.scale(1.28,1.2);showCost(a.cost,0,0,110);c.restore();
  });
}
function techMenu(){
  const e=view()[0],{l,x,y}=actionSheet('ИССЛЕДОВАНИЯ',538);
  const race=e.race, left=l+17, top=y+59, busy=e.study?.key==='guard';
  const name=GUARD.names[race],color=[GOLD,'#78ffda','#c3ff77'][race];
  const detail=[
    '20% перехвата · ответный удар из штаба',
    'Поглощает 40–50% при полном заряде · 90 с',
    'Шанс 30% отбить 90% и вернуть 450–550'
  ][race];
  btn('tech-guard',left,top,676,83,()=>{
    const err=issue('research',[e],{key:'guard'});
    if(err)warn(err);
    else{clearMode();toast(name+' · установка 30 с');}
  },color);
  glyph('guard',left+31,top+40,color,1.35);
  label(name,left+62,top+22,19,color,'left','Russo',162);
  label('ЭТОТ ШТАБ',left+225,top+22,13,DIM,'left','Exo',104);
  label('Против «Новы» · '+detail,left+62,top+55,15,WHITE,'left','Exo',366);
  if(e.guard||busy){
    const status=busy?'Установка · '+Math.ceil(e.study.remaining)+' с':e.capturedNova?'Контрудар готов':
      race===1?'Заряд · '+Math.floor(e.guardEnergy)+'%':'Установлено';
    label(status,left+647,top+38,18,color,'right','Exo',207);
    const part=busy?1-e.study.remaining/GUARD.time:race===1?e.guardEnergy/100:1;
    fill(left+452,top+59,195,4,'#07121c');fill(left+452,top+59,195*part,4,color);
  }else{
    c.save();c.translate(left+477,top+41);c.scale(1.12,1.12);showCost(GUARD.cost,0,0,112);c.restore();
    glyph('time',left+559,top+41,DIM,.85);label(GUARD.time+' с',left+575,top+42,16,WHITE);
    label('›',left+644,top+40,25,color,'center','Russo');
  }
  {
    const top=y+149,busyC=e.study?.key==='cooling',col='#8fd8ff';
    btn('tech-cooling',left,top,676,56,()=>{
      const err=issue('research',[e],{key:'cooling'});
      if(err)warn(err);
      else{clearMode();toast(COOLING.name+' · установка '+COOLING.time+' с');}
    },e.cooling?LIME:CYAN);
    glyph('pulse',left+31,top+28,e.cooling?LIME:col,.8);
    label(COOLING.name,left+62,top+18,18,e.cooling?LIME:col,'left','Russo',150);
    label('ЭТОТ ШТАБ',left+225,top+18,13,DIM,'left','Exo',104);
    label('После залпов «Новы» остывает втрое быстрее · сейчас '+Math.round(e.heat||0)+'%',left+62,top+39,13.5,WHITE,'left','Exo',352);
    if(e.cooling||busyC){
      label(busyC?'Установка · '+Math.ceil(e.study.remaining)+' с':'Установлено',left+647,top+28,17,e.cooling?LIME:col,'right','Exo',190);
      if(busyC)fill(left+9,top+50,658*(1-e.study.remaining/COOLING.time),3,GOLD);
    }else{
      c.save();c.translate(left+477,top+28);c.scale(1.12,1.12);showCost(COOLING.cost,0,0,112);c.restore();
      glyph('time',left+559,top+28,DIM,.85);label(COOLING.time+' с',left+575,top+29,16,WHITE);
      label('›',left+644,top+27,25,col,'center','Russo');
    }
  }
  label('ДЛЯ ВСЕЙ АРМИИ',left+2,y+220,13.5,DIM);
  label('Урон +15% за уровень  ·  броня выше уровня оружия врага: −30% за каждый уровень разницы',left+674,y+220,14,DIM,'right','Exo',540);
  Object.entries(researchTypes).forEach(([key,title],i)=>{
    const {level,cost,time}=game.researchInfo(me,key),left=l+17,top=y+236+i*58;
    const progress=game.bases(me).find(b=>b.study?.key===key)?.study;
    const color=progress?GOLD:level===3?LIME:CYAN;
    btn('tech-'+key,left,top,676,50,()=>{
      const err=issue('research',[e],{key});
      if(err)warn(err);
      else{clearMode();toast('Исследование · '+title);}
    },progress?GOLD:'');
    glyph(key.endsWith('D')?'target':'hold',left+31,top+25,color,1.03);
    label(title,left+63,top+26,17.5,WHITE,'left','Russo',223);
    for(let j=0;j<3;j++)plate(left+300+26*j,top+17,20,16,j<level?color:'#081523','#56798e',3);
    if(progress||level===3){
      label(progress?'Осталось '+Math.ceil(progress.remaining)+' с':'Максимум',left+634,top+26,17,color,'right','Exo');
      if(progress)fill(left+9,top+45,658*(1-progress.remaining/time),3,GOLD);
    }else{
      c.save();c.translate(left+462,top+26);c.scale(1.16,1.16);showCost(cost,0,0,115);c.restore();
      glyph('time',left+557,top+26,DIM,.85);
      label(time+' с',left+573,top+26,16,WHITE);
      label('›',left+644,top+25,25,color,'center','Russo');
    }
  });
}


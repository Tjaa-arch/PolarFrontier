'use strict';
const canvas=document.getElementById('stage'), c=canvas.getContext('2d',{alpha:false});
const TAU=Math.PI*2, WHITE='#edf7ff', CYAN='#58eeff', GOLD='#ffca65', RED='#ff7165', DIM='#a6bed2', LIME='#70f7a4';
const art={}, fog=document.createElement('canvas'), shroud=document.createElement('canvas'), shroudScreen=document.createElement('canvas'), shroudMini=document.createElement('canvas');
fog.width=W/5;fog.height=H/5;
shroud.width=W/5;shroud.height=H/5;
shroudMini.width=164;shroudMini.height=100;
const fc=fog.getContext('2d'), sc=shroud.getContext('2d'), ssc=shroudScreen.getContext('2d'), smc=shroudMini.getContext('2d');
let shroudMatch=null, mistBase=null, mistWisps=null, mistBasePat=null, mistWispsPat=null, miniBasePat=null, miniWispsPat=null;
const playerNoFog=()=>Boolean(game?.isCreativeOwner?.(me)&&game.s?.creative?.noFog);
function ensureMistSprites(){
  if(mistBase&&mistWisps)return;
  const N=256;
  // Бесшовный периодический гладкий шум (fBM) — мягкая полярная дымка без резких «грозовых» жил и швов.
  const hash=(ix,iy,p,seed)=>{
    const x=((ix%p)+p)%p, y=((iy%p)+p)%p;
    let h=(x*374761393+y*668265263+seed*1442695041)|0;
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967296;
  };
  const vnoise=(u,v,p,seed)=>{
    const x=u*p, y=v*p, ix=Math.floor(x), iy=Math.floor(y);
    let fx=x-ix, fy=y-iy;
    fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy);
    const a=hash(ix,iy,p,seed), b=hash(ix+1,iy,p,seed);
    const c0=hash(ix,iy+1,p,seed), d=hash(ix+1,iy+1,p,seed);
    return (a+(b-a)*fx)*(1-fy)+(c0+(d-c0)*fx)*fy;
  };
  const smooth=(e0,e1,x)=>{
    const t=clamp((x-e0)/(e1-e0),0,1);
    return t*t*(3-2*t);
  };
  const fbmA=(u,v,seed)=>
    vnoise(u,v,3,seed)*.42+vnoise(u,v,6,seed+11)*.28+vnoise(u,v,12,seed+23)*.18+vnoise(u,v,24,seed+37)*.09+vnoise(u,v,48,seed+53)*.03;
  const fbmB=(u,v,seed)=>
    vnoise(u,v,4,seed)*.44+vnoise(u,v,8,seed+13)*.30+vnoise(u,v,16,seed+29)*.17+vnoise(u,v,32,seed+43)*.09;
  const baseCv=document.createElement('canvas');
  baseCv.width=baseCv.height=N;
  const bc=baseCv.getContext('2d'), bImg=bc.createImageData(N,N), bd=bImg.data;
  const wispCv=document.createElement('canvas');
  wispCv.width=wispCv.height=N;
  const wc=wispCv.getContext('2d'), wImg=wc.createImageData(N,N), wd=wImg.data;
  for(let y=0;y<N;y++){
    const v=y/N;
    for(let x=0;x<N;x++){
      const u=x/N, idx=(y*N+x)*4;
      // Мягкое доменное смещение (только гладкие функции, без abs-складок).
      const wx=(fbmA(u+.13,v+.29,7)-.5)*.09;
      const wy=(fbmA(u+.61,v+.07,19)-.5)*.09;
      const n1=fbmA(u+wx,v+wy,3);
      const n2=fbmB(u-wy*.7+.37,v+wx*.7+.19,41);
      const s=smooth(.20,.85,n1);
      const d=smooth(.25,.84,n2);
      // Спокойная тёмно-сизая полярная палитра: мягко стыкуется с краем тумана войны.
      bd[idx]=Math.round(22+s*26+d*14);
      bd[idx+1]=Math.round(33+s*31+d*17);
      bd[idx+2]=Math.round(47+s*35+d*20);
      bd[idx+3]=255;

      // Второй прозрачный слой — лёгкая плывущая дымка.
      const m=fbmB(u+wy*.8+.23,v-wx*.8+.51,91);
      const a=Math.pow(smooth(.40,.82,m),1.3)*74;
      wd[idx]=146; wd[idx+1]=166; wd[idx+2]=188;
      wd[idx+3]=Math.round(a);
    }
  }
  bc.putImageData(bImg,0,0);
  wc.putImageData(wImg,0,0);
  mistBase=baseCv; mistWisps=wispCv;
  mistBasePat=ssc.createPattern(mistBase,'repeat');
  mistWispsPat=ssc.createPattern(mistWisps,'repeat');
  miniBasePat=smc.createPattern(mistBase,'repeat');
  miniWispsPat=smc.createPattern(mistWisps,'repeat');
}
function resetShroud(){
  shroud.width=W/5;shroud.height=H/5;
  sc.globalCompositeOperation='source-over';
  sc.fillStyle='#000';
  sc.fillRect(0,0,shroud.width,shroud.height);
  shroudMatch=game||null;
}
let sw=900,sh=500,scale=1,pixelScale=1,z=1.4,elapsed=0;
const cutoutPx={l:0,t:0,r:0,b:0};
const safe={l:0,t:0,r:0,b:0};
const cam={x:301,y:685,zoom:1};
let game,selected=[], mode='', modal='', speed=1, cursor=null, marquee=null, banner=null;
const view=()=>selected.map(id=>game.get(id)).filter(Boolean);
const screenPos=p=>({x:(p.x-cam.x)*z+sw/2,y:(p.y-cam.y)*z+(sh-51)/2});
const worldPos=p=>({x:(p.x-sw/2)/z+cam.x,y:(p.y-(sh-51)/2)/z+cam.y});
function updateSafe(){
  safe.l=Math.min(sw*.12,Math.max(0,(cutoutPx.l||0)/scale));
  safe.r=Math.min(sw*.12,Math.max(0,(cutoutPx.r||0)/scale));
  safe.t=Math.min(sh*.08,Math.max(0,(cutoutPx.t||0)/scale));
  safe.b=Math.min(sh*.08,Math.max(0,(cutoutPx.b||0)/scale));
}
window.__pfSetCutout=function(l,t,r,b){
  const nl=Number(l)||0,nt=Number(t)||0,nr=Number(r)||0,nb=Number(b)||0;
  if(nl===cutoutPx.l&&nt===cutoutPx.t&&nr===cutoutPx.r&&nb===cutoutPx.b)return;
  cutoutPx.l=nl;cutoutPx.t=nt;cutoutPx.r=nr;cutoutPx.b=nb;
  updateSafe();
  if(typeof ready!=='undefined'&&ready&&typeof draw==='function')draw();
};
function constrain(){
  const visH=Math.max(120,sh-154);
  const normal=Math.min(sw/585,sh/355);
  cam.zoom=clamp(cam.zoom,Math.max(area>=8?.20:.4,sw/W/normal,visH/H/normal),2.8);
  z=normal*cam.zoom;
  const hx=sw/2/z;
  const minY=((sh-51)/2-52)/z;
  const maxY=H-((sh-102)-(sh-51)/2)/z;
  cam.x=clamp(cam.x,Math.min(hx,W/2),Math.max(hx,W-hx));
  cam.y=clamp(cam.y,Math.min(minY,H/2),Math.max(minY,maxY));
}
function resize(){
  const rect=canvas.getBoundingClientRect();
  const w=rect.width||innerWidth,h=rect.height||innerHeight;
  // Cap at 3840px so 4K PC monitors and 20:9 phones stay sharp.
  const dpr=Math.min(window.devicePixelRatio||1,2.5,3840/Math.max(w,h));
  scale=Math.min(h/500,w/810);sw=w/scale;sh=h/scale;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);pixelScale=scale*dpr;
  updateSafe();
  constrain();
}
function centerOn(p){cam.x=p.x;cam.y=p.y;constrain();}
function zoomAt(mult,p){
  const old=worldPos(p);
  cam.zoom*=mult;
  constrain();
  const now=worldPos(p);
  centerOn({x:cam.x+old.x-now.x,y:cam.y+old.y-now.y});
}
const ART_SCALE=3;
const imageSource=(k,ext)=>typeof embeddedImages==='undefined'?'art/'+k+'.'+ext:embeddedImages[k];
// Keep only the active battlefield and its overview in memory.
let zoneName='',zoneImage,zoneClean,zoneReady;
const overview=document.createElement('canvas');
function cleanBakedBasePads(im){
  const iw=im.naturalWidth, ih=im.naturalHeight;
  if(!iw||!ih)return im;
  const cv=document.createElement('canvas');
  cv.width=iw; cv.height=ih;
  const gx=cv.getContext('2d');
  gx.drawImage(im,0,0);
  // Клонируем реальную текстуру полярного грунта с соседнего чистого участка поверх запечённых основ баз.
  const trio=mapSize===3;
  const mapA=area===8?4:area;
  const mw=MAPS[mapA].w, mh=MAPS[mapA].h;
  const sxImg=iw/mw, syImg=ih/mh;
  const pads=trio?[
    {bx:280,by:mh-210,sx:1,sy:1},
    {bx:mw-280,by:mh-210,sx:-1,sy:1},
    {bx:mw/2,by:198,sx:1,sy:-1}
  ]:[
    {bx:280,by:mh-270,sx:1,sy:1},
    {bx:mw-280,by:270,sx:-1,sy:-1}
  ];
  const parts=[[0,0,92,66],[113,-47,72,52],[72,-115,48,36],[-7,83,50,38],[56,-24,54,40]];
  const stamp=document.createElement('canvas');
  for(const p of pads){
    // Чистый участок грунта рядом с базой (без скал, озёр и самих платформ).
    const srcX=clamp((p.bx-128*p.sx)*sxImg, 80, iw-80);
    const srcY=clamp((p.by-28*p.sy)*syImg, 65, ih-65);
    for(const [dx,dy,rx,ry] of parts){
      const cx=(p.bx+dx*p.sx)*sxImg, cy=(p.by+dy*p.sy)*syImg;
      const rw=Math.ceil(rx*sxImg), rh=Math.ceil(ry*syImg);
      stamp.width=rw*2; stamp.height=rh*2;
      const sc=stamp.getContext('2d');
      sc.clearRect(0,0,rw*2,rh*2);
      sc.drawImage(im,
        clamp(srcX-rw,0,Math.max(0,iw-rw*2)), clamp(srcY-rh,0,Math.max(0,ih-rh*2)),
        Math.min(rw*2,iw), Math.min(rh*2,ih), 0, 0, rw*2, rh*2);
      sc.globalCompositeOperation='destination-in';
      sc.save();
      sc.translate(rw,rh);sc.scale(1,rh/rw);
      const gr=sc.createRadialGradient(0,0,rw*.42,0,0,rw);
      gr.addColorStop(0,'rgba(0,0,0,1)');
      gr.addColorStop(.78,'rgba(0,0,0,.95)');
      gr.addColorStop(1,'rgba(0,0,0,0)');
      sc.fillStyle=gr;
      sc.beginPath();sc.arc(0,0,rw,0,TAU);sc.fill();
      sc.restore();
      sc.globalCompositeOperation='source-over';
      gx.drawImage(stamp,cx-rw,cy-rh);
    }
  }
  return cv;
}
function terrainImage(){
  const k='zone'+(mapSize===3?3:2)+'x'+(area===8?4:area);
  if(zoneName!==k){
    zoneName=k;
    zoneClean=null;
    const im=zoneImage=new Image();
    zoneReady=new Promise(ok=>{
      im.onload=()=>{
        if(im===zoneImage){
          zoneClean=cleanBakedBasePads(im);
          overview.width=448;overview.height=Math.round(448*H/W);
          const ctx=overview.getContext('2d');
          ctx.imageSmoothingQuality='high';
          ctx.drawImage(zoneClean,0,0,overview.width,overview.height);
          if(ready)draw();
        }
        ok(true);
      };
      im.onerror=()=>{console.error('Missing map',k);ok(false);};
      im.src=imageSource(k,'webp');
    });
  }
  return zoneClean||(zoneImage.complete&&zoneImage.naturalWidth?zoneImage:null);
}
function makeGoldTeamSprite(img0,img1){
  const cv=document.createElement('canvas');
  cv.width=img1.width;cv.height=img1.height;
  const cx=cv.getContext('2d',{willReadFrequently:true});
  cx.drawImage(img0,0,0);
  const d0=cx.getImageData(0,0,cv.width,cv.height).data;
  cx.clearRect(0,0,cv.width,cv.height);
  cx.drawImage(img1,0,0);
  const frame=cx.getImageData(0,0,cv.width,cv.height),d1=frame.data;
  for(let i=0;i<d1.length;i+=4){
    if(d1[i+3]===0)continue;
    const r0=d0[i],g0=d0[i+1],b0=d0[i+2];
    const r1=d1[i],g1=d1[i+1],b1=d1[i+2];
    const diff=Math.abs(r1-r0)+Math.abs(g1-g0)+Math.abs(b1-b0);
    if(diff<14)continue;
    const w=Math.min(1,(diff-12)/68);
    const nr=Math.min(255,r1*1.05+10);
    const ng=Math.min(255,r1*.77+g1*.25+6);
    const nb=Math.min(255,b1*.72+r1*.07);
    d1[i]=Math.round(r1+(nr-r1)*w);
    d1[i+1]=Math.round(g1+(ng-g1)*w);
    d1[i+2]=Math.round(b1+(nb-b1)*w);
  }
  cx.putImageData(frame,0,0);
  return cv;
}
async function loadArt(){
  terrainImage();
  const assets=['ice0','ice0_1','ice0_2','ice0_3','ice0_4','ice1','geyser_gas','gas_icon','crystal_icon'];
  for(let i=0;i<3;i++)assets.push('ui_btn'+i,'ui_frame'+i,'ui_top'+i,'ui_low'+i);
  for(const [race,{prefix}] of RACES.entries())for(const k of Object.keys(units)){
    if(race===0&&k==='escort')continue;
    for(let i=0;i<3;i++)assets.push(prefix+k+i);
  }
  await Promise.all(assets.map(k=>new Promise((ok,fail)=>{
    const im=art[k]=new Image();
    im.onload=ok; im.onerror=()=>fail(k); im.src=imageSource(k,'png');
  })));
  for(const [race,{prefix}] of RACES.entries())for(const k of Object.keys(units)){
    if(race===0&&k==='escort')continue;
    art[prefix+k+'3']=makeGoldTeamSprite(art[prefix+k+'0'],art[prefix+k+'1']);
  }
  if(!await zoneReady)throw Error(zoneName);
}
function fill(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function line(x1,y1,x2,y2,col,lw=1){
  c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
}
function poly(arr,color,stroke,lw=1){
  c.beginPath();c.moveTo(arr[0],arr[1]);
  for(let i=2;i<arr.length;i+=2)c.lineTo(arr[i],arr[i+1]);
  c.closePath();
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
}
function oval(x,y,rx,ry,color,stroke,lw=1){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(color){c.fillStyle=color;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke();}
}
function label(text,x,y,size=16,col=WHITE,align='left',face='Exo',maxWidth=999){
  c.font=size+'px '+face+', sans-serif'; c.textAlign=align; c.textBaseline='middle';
  c.fillStyle=col;c.fillText(text,x,y,maxWidth);
}
function glow(x,y,r,color,opacity=1){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color+'00');
  c.save();c.globalAlpha*=opacity;c.globalCompositeOperation='lighter';
  fill(x-r,y-r,r*2,r*2,g);c.restore();
}
function sprite(kind,team,race=game.s.races[team]){
  return art[RACES[race].prefix+kind+team];
}
function imageUnit(kind,team,dir,x,y,factor=1,race){
  const img=sprite(kind,team,race);
  factor/=ART_SCALE;
  if(units[kind].building){
    c.drawImage(img,Math.round(x-img.width*.5*factor),Math.round(y-img.height*.7*factor),img.width*factor,img.height*factor);
  }else{
    // Each mobile sheet contains eight headings. Escorts and cruisers use
    // different frame sizes so that ship silhouettes stay sharp at 1:1.
    const frame=img.height, size=frame*factor;
    c.drawImage(img,dir*frame,0,frame,frame,Math.round(x-size/2),Math.round(y-size/2),size,size);
  }
}
function brackets(x,y,w,h,color,length=7,lw=1.3){
  for(const a of [-1,1])for(const b of [-1,1]){
    const xx=x+w*a,yy=y+h*b; c.beginPath();
    c.moveTo(xx-a*length,yy);c.lineTo(xx,yy);c.lineTo(xx,yy-b*length);
    c.strokeStyle=color; c.lineWidth=lw;c.stroke();
  }
}
function floorRing(e,col){
  const a=units[e.kind],r=a.r+5;
  oval(e.x,e.y,r,r*.58,col+'24','#001225',2.4);
  oval(e.x,e.y,r,r*.58,null,col,1.25);
  if(a.building){
    for(const s of [-1,1])poly([e.x+s*(r+1),e.y,e.x+s*(r+6),e.y-3,e.x+s*(r+6),e.y+3],col);
  }
}
// Как в StarCraft: чем меньше осталось в залежи, тем меньше в друзе самих кристаллов.
function oreStage(o,left){
  const part=left/Math.max(1,game?.s?.oreCaps?.[o.type]||DEFAULT_ORE[o.type]);
  return left<=0?4:part>.66?0:part>.33?1:part>.12?2:3;
}
const GEYSER_FRAMES=20;
function drawOre(o){
  const x=o.x,y=o.y,isGas=Boolean(o.type),col=isGas?'#1cd564':'#00e5ff';
  const left=game?game.oreRemaining(o.i):DEFAULT_ORE[o.type];
  const stage=isGas?0:oreStage(o,left);
  const img=art[stage?'ice0_'+stage:'ice'+o.type];
  if(isGas){
    const st=game?.gasStationOn?.(o.i);
    if(st&&game.visible(st)){
      if(left>0&&z>=.78){
        const k=Math.floor(left/100)/10;
        const txt=left>=1000?(Number.isInteger(k)?k+'К':k.toFixed(1)+'К'):String(left);
        fill(x-16,y+19,32,10,'#04101db8');
        label(txt,x,y+24,8.5,'#6effa8','center','Russo',30);
      }
      return;
    }
  }
  const dw=img.width/ART_SCALE, dh=img.height/ART_SCALE, top=isGas?y-dh*.68:y-27;
  if(left<=0){
    c.save();c.globalAlpha=isGas?.4:.55;
    oval(x+2,y+2,isGas?24:18,isGas?10:8,'#01101dbb');
    c.drawImage(img,x-dw*.5,top,dw,dh);
    c.restore();
    return;
  }
  const ql=shaders.level;
  oval(x+2,y+2,isGas?27:21,isGas?11:9,'#01101dbb');
  const camShift=(cam.x-x)*.042+(cam.y-y)*.054+cam.zoom*2.8;
  const shimmer=ql>0?.5+.5*Math.sin(camShift+o.i*1.9+elapsed*.9):0;
  glow(x,y-5,isGas?(ql>=2?48:39):(ql>=2?43:35),col,ql>=2?.24+.14*shimmer:.21+.06*shimmer);
  c.drawImage(img,x-dw*.5,top,dw,dh);
  if(isGas){
    // Кадр выше камней: запас сверху нужен поднимающемуся газу.
    const sheet=art.geyser_gas,fw=sheet.width/GEYSER_FRAMES,fh=sheet.height/ART_SCALE;
    const frame=Math.floor(elapsed*13+o.i*7)%GEYSER_FRAMES;
    c.drawImage(sheet,frame*fw,0,fw,sheet.height,x-dw*.5,top+dh-fh,dw,fh);
  }else if(ql>=1&&stage<3){
    // WebGL faceted crystal iridescence driven directly by camera pan & zoom.
    shaders.draw(3,x,y-7,19,14,ql>=2?.52:.30);
    const palette=['#5ef6ff','#b59cff','#7effdf'];
    const facets=Math.max(1,(ql>=2?5:3)-stage);
    c.save();
    for(let f=0;f<facets;f++){
      const ang=o.i*2.17+f*1.31;
      const fx=x+Math.cos(ang)*(5+f*3.1)*.92;
      const fy=y-7+Math.sin(ang*1.7)*(3+f*1.9)-f*1.3;
      const wave=.5+.5*Math.sin(camShift*(1.15+f*.22)+f*2.09+o.i*3.1+elapsed*(.55+f*.12));
      const spec=Math.pow(wave,ql>=2?5:6);
      if(spec<.06)continue;
      const tint=palette[(f+o.i)%3];
      c.globalCompositeOperation='lighter';
      c.globalAlpha=spec*(ql>=2?.72:.48);
      poly([fx-3.4*spec,fy-.9,fx+.8,fy-4.2*spec,fx+3.4*spec,fy+.9,fx-.8,fy+3.6*spec],tint);
      if(spec>.42){
        const s=(spec-.35)*7.5;
        glow(fx,fy,7+s,tint,spec*.65);
        fill(fx-s,fy-.45,s*2,.9,WHITE);
        fill(fx-.45,fy-s*1.15,.9,s*2.3,WHITE);
      }
    }
    c.restore();
  }
  if(!isGas){
    const v=Math.pow(Math.max(0,Math.sin(3*elapsed+o.i*7+camShift*.65)),ql>=1?9:12);
    if(v>.02){
      const px=x+Math.sin(o.i*13+camShift*.18)*11,py=y-(stage<2?13:stage<3?5:1);
      glow(px,py,ql>=2?12:9,col,v);
      fill(px-v*4.5,py,v*9,1,WHITE);fill(px,py-v*5.5,1,v*11,WHITE);
    }
  }
  if(z>=.78){
    const k=Math.floor(left/100)/10;
    const txt=left>=1000?(Number.isInteger(k)?k+'К':k.toFixed(1)+'К'):String(left);
    fill(x-15,y+7,30,10,'#04101db8');
    label(txt,x,y+12,8.5,isGas?'#6effa8':'#8ef4ff','center','Russo',28);
  }
}
const bonusColor={damage:'#ff8a4c',health:'#ff738c',regen:'#65ffac',burst:'#ffd057'};
const skillColor={
  infect:'#b5ff4e',hypno:'#ee99ff',convert:'#ffc267',illusion:'#70deff',
  jam:'#ffad50',return:'#eef6ff',repair:'#6affc5',blood:'#ff6683',dismantle:'#ffca65'
};
function medCross(x,y,r,col){
  fill(x-r,y-r*.34,2*r,r*.68,col);fill(x-r*.34,y-r,r*.68,2*r,col);
}
function bonusGlyph(kind,x,y,size){
  const col=bonusColor[kind];
  c.save();c.translate(x,y);c.scale(size/24,size/24);
  poly([-5,-12,5,-12,12,-5,12,5,5,12,-5,12,-12,5,-12,-5],'#03101f','#020817',2.2);
  poly([-5,-11,5,-11,11,-5,11,5,5,11,-5,11,-11,5,-11,-5],col+'2a',col,1.35);
  if(kind==='damage'){
    for(const dy of [-2,5])poly([-7,dy,-7,dy+3,0,dy-1,7,dy+3,7,dy,0,dy-5],dy<0?WHITE:col);
  }else if(kind==='health'){
    poly([0,7,-7,0,-7,-4,-5,-6,-2,-6,0,-4,2,-6,5,-6,7,-4,7,0],col);
    fill(-5,-4,3,2,WHITE);
  }else if(kind==='regen'){
    medCross(0,0,4.5,WHITE);
    for(let i=0;i<2;i++){
      c.rotate(Math.PI);c.beginPath();c.arc(0,0,7,.15,2.22);
      c.lineWidth=1.6;c.strokeStyle=col;c.stroke();
      poly([-7,3,-2,6,-6,8],col);
    }
  }else if(kind==='burst'){
    poly([0,-8,6,-8,1,-1,6,-1,-3,9,-1,2,-6,2],col);
    poly([1,-6,3,-6,-1,0,2,0,-1,3,0,1,-4,1],WHITE);
  }
  c.restore();
}
function drawBonus(b){
  const {x,y,kind}=b,col=bonusColor[kind],t=elapsed*2+x*.08;
  const sy=y-10+Math.sin(t)*2.2;
  oval(x,y+3,18,7,'#020916de',col+'88');
  oval(x,y+3,13,4,col+'22',col,1.1);
  glow(x,sy,28,col,.34);
  for(let i=0;i<3;i++){
    const v=(elapsed*.56+y*.02+i/3)%1;
    fill(x+Math.cos(i*3+v)*17,y-24*v,1.8,2.6,col);
  }
  bonusGlyph(kind,x,sy,24);
}
function drawField(e){
  const {x,y}=e,r=FIELD_RADIUS;
  const col=e.team===me?'#5affce':PAINT[e.team];
  oval(x,y,r,r*YS,col+'13',col+'99',1.25);
  c.save();c.setLineDash([12,7]);c.lineDashOffset=-elapsed*17;
  oval(x,y,r-4,(r-4)*YS,null,col,.9);c.restore();
  for(let i=0;i<11;i++){
    const v=(elapsed*.72+i/11)%1,a=i*2.4+.2*elapsed,d=r*(.34+i%4*.18);
    medCross(x+Math.cos(a)*d,y+Math.sin(a)*d*YS-v*13,3*Math.sin(v*Math.PI),col);
  }
}
function guardArc(x,y,rx,ry,start,end,color,width){
  c.beginPath();c.ellipse(x,y,rx,ry,0,start,end);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
// Attach upgrades to the reactor, crystal or eye of the actual HQ sprite.
function headquartersGuard(e){
  const {x,y,race}=e, pulse=.5+.5*Math.sin(elapsed*3.6);
  const tone=[GOLD,'#6ffff1','#bdff64'][race];
  if(!e.guard){
    if(e.study?.key==='guard'){
      const a=elapsed*2.3;
      for(let i=0;i<3;i++)guardArc(x,y,52,30,a+i*TAU/3,a+i*TAU/3+.9,tone,1.6);
    }
    return;
  }
  if(race===0){
    const cy=y-27,loaded=e.capturedNova;
    for(let i=0;i<4;i++){
      const a=elapsed*(loaded?1.6:.4)+i*TAU/4;
      guardArc(x,cy,17,12,a,a+1.05,loaded?tone:'#94e4ff',1.6);
    }
    if(loaded){
      oval(x,cy,11,7,'#ff8529',tone,1.4);
      glow(x,cy,26,tone,.55+.36*pulse);
      poly([x-10,cy,x-2,cy-2,x,cy-10,x+2,cy-2,x+10,cy,x+2,cy+2,x,cy+10,x-2,cy+2],WHITE);
    }
  }else if(race===1){
    const charge=clamp((e.guardEnergy||0)/100,0,1);
    shaders.draw(2,x,y-15,58,51,charge);
    c.save();
    c.globalAlpha=charge*(.48+.25*pulse);
    oval(x,y-15,56,49,'#4affef0d',tone,1.1);
    c.restore();
    // Five crystal facets along the front rim fill as energy returns.
    for(let i=0;i<5;i++){
      const px=x+(i-2)*8,py=y+22-Math.abs(i-2)*1.6;
      const lit=charge*5-i;
      poly([px-3.8,py,px,py-3.7,px+3.8,py,px,py+3.7],lit>=1?tone:'#092240','#0c537b');
      if(lit>0&&lit<1)glow(px,py,6,tone,.4+.6*pulse);
    }
  }else{
    const cy=y-19;
    for(const side of [-1,1]){
      const a=side<0?Math.PI:0;
      guardArc(x,cy,17,19,a-.83,a+.83,tone,1.55);
      const px=x+side*19;
      poly([px,cy-5,px+5*side,cy,px,cy+5,px+2*side,cy],tone);
      glow(px,cy,9,tone,.35+.38*pulse);
    }
  }
}
function drawLabAnim(e,phase){
  if(e.kind!=='lab'||e.build||e.illusion)return;
  const x=e.x,y=e.y,t=elapsed+e.id*1.37;
  if(e.race===1){
    // Люмены: 4 детализированных многогранных кристалла, летающих вокруг округлого сапфира
    const cy=y-23,rx=26,ry=9.5;
    for(let i=0;i<4;i++){
      const a=t*1.3+i*TAU/4;
      const inFront=Math.sin(a)>=0;
      if((phase==='front')!==inFront)continue;
      const cx=x+Math.cos(a)*rx;
      const cz=cy+Math.sin(a)*ry+Math.sin(t*2.6+i*1.9)*2.5;
      const sc=inFront?1.08:.84;
      // Мягкое сапфировое свечение и шлейф-искорка
      glow(cx,cz,8.5*sc,'#3ce8ff',inFront?.40:.22);
      const tx=x+Math.cos(a-.18)*rx,tz=cy+Math.sin(a-.18)*ry+Math.sin(t*2.6+i*1.9-.3)*2.5;
      glow(tx,tz,3.5*sc,'#9ef8ff',inFront?.28:.14);
      // Внешний контур кристалла
      poly([cx,cz-6.4*sc,cx+3.6*sc,cz-.6*sc,cx+2.4*sc,cz+3.2*sc,cx,cz+6.4*sc,cx-2.4*sc,cz+3.2*sc,cx-3.6*sc,cz-.6*sc],'#1668d9','#06101d',1.0);
      // Левая светлая грань
      poly([cx,cz-5.6*sc,cx-3.1*sc,cz-.6*sc,cx-1.8*sc,cz+2.8*sc,cx,cz+5.5*sc],'#38dcff');
      // Правая глубокая сапфировая грань
      poly([cx,cz-5.6*sc,cx+3.1*sc,cz-.6*sc,cx+1.8*sc,cz+2.8*sc,cx,cz+5.5*sc],'#1a7cff');
      // Верхний яркий блик
      poly([cx,cz-5.5*sc,cx-1.5*sc,cz-1.2*sc,cx,cz+0.8*sc,cx+1.5*sc,cz-1.2*sc],'#e8ffff');
    }
    if(phase==='front'){
      glow(x,cy-2,18,'#33b8ff',.15+.10*Math.sin(t*2.4));
    }
  }else if(e.race===2&&phase==='front'){
    // Хитары: яркое свечение глаза и пульсирующие синусоидальные линии из свечений по горизонтали
    const ey=y-34,pulse=.5+.5*Math.sin(t*4.0);
    glow(x,ey,17,'#9bff2a',.28+.22*pulse);
    glow(x,ey,8,'#efffb8',.16+.14*pulse);
    const wavePulse=.45+.55*Math.sin(t*3.2);
    for(const dir of [-1,1]){
      const steps=9;
      c.save();
      c.beginPath();
      for(let s=0;s<=steps;s++){
        const f=s/steps;
        const sx=x+dir*(8+f*19);
        const sy=ey+Math.sin(f*TAU*1.25-t*5.5)*(2.4+1.3*pulse);
        if(s===0)c.moveTo(sx,sy);else c.lineTo(sx,sy);
      }
      c.strokeStyle='rgba(155,255,42,'+(0.32+0.38*wavePulse).toFixed(2)+')';
      c.lineWidth=2.4;c.stroke();
      c.strokeStyle='rgba(235,255,175,'+(0.42+0.42*wavePulse).toFixed(2)+')';
      c.lineWidth=0.9;c.stroke();
      c.restore();
      for(let s=1;s<=steps;s+=2){
        const f=s/steps;
        const sx=x+dir*(8+f*19);
        const sy=ey+Math.sin(f*TAU*1.25-t*5.5)*(2.4+1.3*pulse);
        const fade=1-f*.55;
        glow(sx,sy,4.2*fade,'#9bff2a',(.28+.38*wavePulse)*fade);
      }
    }
  }else if(e.race===0&&phase==='front'){
    // Союз: детализированная анимация 3D-принтера (каретка, два лазера, скан-слой, искры) и радиотелескоп
    const cycle=t%6.4;
    const working=Boolean(e.study)||cycle<4.4;
    if(working){
      const hx=x+Math.sin(t*2.6)*7.5;
      const hy=y-21;
      const tx=x+Math.sin(t*2.6+.3)*4.5;
      const ty=y-11+Math.cos(t*3.9)*2.4;
      // Горизонтальная направляющая и детализированная печатающая каретка
      fill(x-10,hy-1.5,20,1.2,'#162636');
      fill(hx-4.5,hy-2.8,9,5.2,'#1b2d40');
      fill(hx-3.5,hy-1.8,7,2.2,'#8ec4e6');
      fill(hx-2.6,hy+1.4,1.6,1.8,'#58eeff');
      fill(hx+1.0,hy+1.4,1.6,1.8,'#58eeff');
      // Двойной сходящийся лазер печати
      line(hx-1.8,hy+3,tx,ty,'#45eeff80',2.0);
      line(hx+1.8,hy+3,tx,ty,'#45eeff80',2.0);
      line(hx-1.8,hy+3,tx,ty,'#e0ffff',.85);
      line(hx+1.8,hy+3,tx,ty,'#e0ffff',.85);
      // Горизонтальный скан-слой печати на кубе
      const layerY=y-8-((t*5.5)%8);
      fill(x-5.5,layerY,11,1.3,'#8cf8ffbb');
      glow(tx,ty,10,'#3ef0ff',.45+.28*Math.sin(t*15));
      for(let i=0;i<3;i++){
        const sp=(t*3.2+i*.33)%1;
        fill(tx+Math.sin(t*14+i*5)*5*sp,ty-7*sp,1.4,1.4,i===0?WHITE:'#7cf6ff');
      }
    }
    // Небольшой радиотелескоп сверху справа: маячок и волны сканирования
    const dx=x+21,dy=y-35;
    const blink=.5+.5*Math.sin(t*4.2);
    glow(dx,dy,6,working?'#58eeff':'#ffaa33',.22+.32*blink);
    if(working){
      const wave=(t*.9)%1;
      guardArc(dx-2,dy-1,4+wave*10,3+wave*7,-2.5,-1.1,'#58eeff',1.15*(1-wave));
    }
  }
}
function drawEntity(e){
  const k=e.kind,a=stats(k,e.race),x=e.x,y=e.y,r=a.r, ally=e.team===me;
  const hp=game.maxHP(e),race=e.race,ghost=e.illusion&&(ally||spectating());
  const h=sprite(k,e.team,race).height/ART_SCALE;
  const isSel=selected.includes(e.id), col=ally?CYAN:PAINT[e.team];
  const hover=a.air?(k==='cruiser'?17:12)+1.5*Math.sin(elapsed*3+e.id):k==='drone'?2+Math.sin(elapsed*4+e.id):0;
  const sy=y-hover;
  if(e.mine>=0&&e.mining>0&&!e.inside){
    const m=ore[e.mine], p=m.type?'#3dff8a':CYAN, mx=m.x+3*Math.sin(elapsed*8),my=m.y-6;
    line(x,sy,mx,my,p+'55',3);line(x,sy,mx,my,p,1);glow(mx,my,6+2*Math.cos(34*elapsed),p);
    for(let i=0;i<3;i++){
      const q=(elapsed*2+i*.33)%1;
      fill(mx-6+12*Math.sin(i*13+e.id)*q,my-9*q,1.5,1.5,WHITE);
    }
  }
  if(e.converting){
    const q=game.get(e.converting.id);
    if(q){
      const left=Math.max(0,e.converting.at-game.s.time),part=1-left/CONVERT_TIME;
      c.save();c.setLineDash([5,3]);c.lineDashOffset=-elapsed*20;
      line(x,sy-4,q.x,q.y-6,GOLD,2.4);c.restore();
      glow(q.x,q.y-6,16,GOLD,.55);
      fill(x-14,sy-22,28,3.5,'#06101d');fill(x-14,sy-22,28*clamp(part,0,1),3.5,GOLD);
    }
  }
  if(e.dismantle){
    const q=game.get(e.dismantle.id);
    if(q){
      const part=1-Math.max(0,e.dismantle.left)/DISMANTLE_TIME;
      line(x,sy-10,q.x,q.y-16,'#ff9b30',3.4);
      line(x,sy-10,q.x,q.y-16,'#fff4b8',1.4);
      glow(q.x,q.y-16,22,GOLD,.75);
      fill(x-18,sy-28,36,4,'#06101d');fill(x-18,sy-28,36*clamp(part,0,1),4,GOLD);
    }
  }
  if(e.moving&&!e.cloaked&&!e.parent){
    const dx=Math.cos(e.dir*TAU/8),dy=Math.sin(e.dir*TAU/8);
    if(a.air||k==='drone'){
      const thruster=k==='cruiser'?13:7;
      glow(x-dx*r,sy-dy*.8*r,thruster,col,.85);
    }
    else for(let i=0;i<5;i++){
      const q=(elapsed*1.4+i/5)%1;
      oval(x-dx*(r+q*14)+Math.sin(e.id+i*9)*5,y-dy*(r+q*14)*YS,1+q*3,1+q*2,'rgba(188,212,222,'+(.26*(1-q))+')');
    }
  }
  c.save();
  if(e.build)c.globalAlpha=.45;
  if(e.cloaked)c.globalAlpha=.37+.10*Math.sin(elapsed*5);
  if(e.buried)c.globalAlpha=ally?.37:.74;
  if(ghost)c.globalAlpha*=.49+.12*Math.sin(elapsed*4+e.id);
  drawLabAnim(e,'back');
  imageUnit(k,e.team,e.dir,x,sy,1,race);
  drawLabAnim(e,'front');
  c.restore();
  if(ghost){
    const scan=sy+.4*r-(elapsed*.68%1)*(a.building?h*.8:r*1.45);
    line(x-r,scan,x+r,scan,skillColor.illusion);
    c.save();c.setLineDash([2,4]);c.lineDashOffset=elapsed*9;
    oval(x,y,r+2,r*.58,'#6eeeff10',CYAN);c.restore();
  }
  if(e.cloaked){
    c.save();c.setLineDash([3,3]);c.lineDashOffset=elapsed*8;
    oval(x,sy,14,11,'#b049ff1c','#efabff',1);
    c.restore();glow(x,sy,14,'#9959ff',.28);
  }
  if(e.buried){
    const pulse=.5+.5*Math.sin(4*elapsed);
    oval(x,y+4,13,5,'#09101de0','#97835d',.8);
    for(let i=0;i<9;i++){
      const a=i*TAU/9;
      oval(x+12*Math.cos(a),y+3+5*Math.sin(a),2+i%3*.6,1.7,i%2?'#916d50':'#63606a','#111822',.7);
    }
    line(x-4,y-1,x+4,y-1,ally?LIME:RED,1.8);glow(x,y-1,10,LIME,.18+pulse*.25);
    if(e.hp<hp&&game.s.time-e.lastHit>=2)medCross(x+14,y-9,3.2,LIME);
  }
  if(!ally&&(e.buried||e.cloaked)){
    brackets(x,sy,16,13,GOLD,6,1.65);
    glyph('radar',x+20,sy-15,GOLD,.52);
  }
  if(e.charge){
    const q=game.get(e.charge.id),fraction=clamp(1-(e.charge.at-game.s.time)/CANNON_DELAY,0,1);
    const tip=e.dir*TAU/8, ax=x+21*Math.cos(tip),ay=sy+15*Math.sin(tip);
    if(q&&game.visible(q)){
      const py=q.y-(isBuilding(q)?18:units[q.kind].air?13:4);
      c.save();c.setLineDash([6,5]);c.lineDashOffset=-elapsed*27;
      line(ax,ay,q.x,py,GOLD,1.1);c.restore();
      const r=units[q.kind].r+12-10*fraction;
      brackets(q.x,py,r,r*.82,GOLD,9,1.5);
    }
    const rad=3+fraction*7;
    glow(ax,ay,rad*3,CYAN,.8);oval(ax,ay,rad,rad,'#75eaffae',WHITE,1.1);
    for(let j=0;j<5;j++){
      const t=(elapsed*1.9+j*.2)%1, a=j*2.4+elapsed, d=(1-t)*23;
      line(ax+d*Math.cos(a),ay+d*Math.sin(a),ax+(d+4)*Math.cos(a),ay+(d+4)*Math.sin(a),WHITE,1);
    }
  }
  if(e.slowUntil>game.s.time){
    oval(x,sy+6,r*1.12,r*.4,'#89ee3722','#b2fa4a',.85);
    glow(x,sy+6,r,'#a8ff29',.17);
  }
  if(e.build){
    const progress=1-e.build/a.time;
    fill(x-r,y+r*.47,2*r,4,'#011120');
    fill(x-r+1,y+r*.47+1,(2*r-2)*progress,2,GOLD);
    const scan=sy+r*.26-(elapsed*.75%1)*r*1.45;
    line(x-r,scan,x+r,scan,CYAN,1);
    glow(x-r+2*r*(elapsed*1.6%1),scan,8,CYAN);
  }else if(a.building){
    if(k==='hq'&&ally&&!e.illusion)headquartersGuard(e);
    const light=race===2?'#91ff3f':race===1?'#44ffdc':PAINT[e.team];
    const ql=shaders.level;
    if(k==='hq'||k==='relay'){
      const mainHQ=k==='hq'&&!e.illusion&&(dist(e,basePos[e.team])<48||game.bases(e.team)[0]===e);
      const cy=y-(k==='hq'?[28,38,19][race]:19);
      const pulse=.5+.5*Math.sin(elapsed*2.4+e.id);
      glow(x,cy,k==='hq'?(mainHQ&&ql>=1?(ql>=2?48:36):28):18,light,(.30+pulse*.16)*(mainHQ&&ql>=1?1.35:1));
      if(mainHQ&&ql>=2){
        glow(x,cy,22,WHITE,.20+.14*pulse);
        for(let i=0;i<5;i++){
          const ph=(elapsed*.38+i/5)%1,ang=i*1.9+elapsed*.7;
          const mx=x+Math.cos(ang)*(14+16*ph),my=cy+6-ph*28;
          glow(mx,my,5,light,(1-ph)*.55);
          fill(mx-.8,my-.8,1.6,1.6,WHITE);
        }
      }
    }
    if(k==='nova'){
      const charged=e.cooldown<=0, yy=y-(race===1?32:37);
      const glowColor=['#ffab33','#3bfff2','#9fff41'][race];
      glow(x,yy,charged?29:14,glowColor,charged?.65+.22*Math.sin(elapsed*3):.22);
      if(charged){
        for(let i=0;i<6;i++){
          const phase=(elapsed*.45+i/6)%1;
          fill(x+Math.cos(i*7+elapsed)*10,yy-phase*30,1.2,2.8,glowColor);
        }
      }else{
        fill(x-24,y+16,48,3,'#041020');
        fill(x-24,y+16,48*(1-e.cooldown/NOVA_RELOAD),2,GOLD);
      }
    }
    if(k==='gas'){
      const activeGas=Number.isInteger(e.gasNode)?game.oreRemaining(e.gasNode)>0:true;
      const gp=.5+.5*Math.sin(elapsed*2.6+e.id);
      glow(x,y-22,activeGas?24:12,'#1cd564',activeGas?.26+.14*gp:.10);
      if(ally||spectating()){
        // Место внутри и очередь снаружи: закрашенный ромб — дрон на работе, контурные — ждут.
        const wait=(e.line||[]).length,n=1+Math.min(4,wait),px=x-(n-1)*5,py=y+36;
        for(let i=0;i<n;i++){
          const qx=px+i*10,on=i===0&&e.guest;
          poly([qx,py-4,qx+4,py,qx,py+4,qx-4,py],i===0?on?'#55fb8b':'#0b2a1c':'#2a2410',i===0?'#55fb8b':GOLD,1);
        }
        if(e.guest)glow(x,y-14,15,'#55fb8b',.35+.3*Math.sin(elapsed*9));
      }
      if(activeGas&&shaders.level>=1){
        c.save();
        for(let i=0;i<3;i++){
          const ph=(elapsed*.5+i/3+e.id*.13)%1;
          const gx=x+Math.sin(ph*TAU+e.id+i*2)*4, gy=y-36-ph*16;
          c.globalAlpha=(1-ph)*.48;
          oval(gx,gy,2.2+ph*2.4,1.8+ph*2,'#55fb8b');
        }
        c.restore();
      }
    }
    if(k==='factory'&&e.queue.length)glow(x,y-3,22,col,.45+.25*Math.sin(elapsed*6));
    if(k!=='lab'&&k!=='gas'&&(elapsed*1.5%1)<.45){
      const dx=k==='hq'?-24:k==='factory'?23:k==='tower'?7:13;
      glow(x+dx,y-h*.48,4,k==='hq'?GOLD:col,.75);
    }
    if(e.hp<hp*.5)for(let i=0;i<5;i++){
      const t=(elapsed*.9+i/5)%1;
      oval(x+4+Math.sin(i*6+t*3+e.id)*9,y-10-r*.4-23*t,4+t*6,4+t*7,'rgba(15,20,28,'+(1-t)*.64+')');
    }
  }
  if(e.cargo)glow(x,sy,5,e.resource?'#3dff8a':CYAN);
  const isAlly=e.team!==me&&game.allied(e.team,me);
  const top=sy-(a.building?h*.7:k==='cruiser'?h*.36:r*.95);
  const width=Math.round(Math.max(k==='escort'?12:20,r*1.38)),bx=Math.round(x-width/2),by=Math.round(top-6);
  if(isSel||(!ally&&!e.parent)||e.hp<hp-.5||e.queue.length){
    fill(bx-1,by-1,width+2,5,isAlly?'#0e3b24ee':'#04101fee');
    fill(bx,by,width,3,'#440e23');
    fill(bx,by,width*clamp(e.hp/hp,0,1),3,!ally?PAINT[e.team]:e.hp/hp<.27?'#ff9159':LIME);
    let strip=by+4;
    if(e.queue.length){fill(bx,strip,width*e.prod/stats(e.queue[0],race).time,1.6,GOLD);strip+=2;}
    if(game.armor(e)){
      fill(bx-1,strip,width+2,3,'#041524');fill(bx,strip,width*e.shield/game.armor(e),2,'#64ddff');strip+=3;
    }
    if(ally&&Number.isFinite(e.energy)){
      fill(bx-1,strip,width+2,3,'#0b0f27');fill(bx,strip,width*e.energy/100,2,'#e79aff');
    }
  }
  if(ally&&k==='hq'&&e.heat>=1){
    const hy=by+7,col=heatColor(e.heat);
    fill(x-25,hy,50,5,'#1a0808ee');fill(x-24,hy+1,48*clamp(e.heat/HEAT.limit,0,1),3,col);
    fill(x+27,hy-3,25,11,'#1a0808dd');label(Math.round(e.heat)+'%',x+39.5,hy+3,9,col,'center','Russo');
    if(e.heat>=35)glow(x,sy-18,40,'#ff4a22',(e.heat-20)/260*(1+.35*Math.sin(elapsed*6)));
  }
  if(isAlly&&!e.parent){
    poly([bx-5,by+1.5,bx-2,by-1.8,bx+1,by+1.5,bx-2,by+4.8],LIME,'#042014',.8);
  }
  if(e.buff)bonusGlyph(e.buff,bx-8,by+2,12);
  if(e.repair&&ally){
    oval(bx+width+7,by+2,6,6,'#071924',skillColor.repair);
    medCross(bx+width+7,by+2,3.6,skillColor.repair);
  }else if(e.guardId&&e.order==='guard'&&ally){
    poly([bx+width+7,by-3,bx+width+12,by-1,bx+width+11,by+4,bx+width+7,by+7,bx+width+3,by+4,bx+width+2,by-1],'#0a2838',CYAN,1.1);
  }
  const now=game.s.time;
  const status=e.infection?'infect':e.hypnosis?'hypno':e.jammedUntil>now?'jam':null;
  if(status){
    const tone=skillColor[status],end=e.infection?.at??e.hypnosis?.at??e.jammedUntil;
    const left=Math.max(0,Math.ceil(end-now));
    oval(x,sy+2,r+3,(r+3)*YS,tone+'1a',tone,1);
    fill(x-13,by-12,26,10,'#06111df2');
    if(status==='infect'){
      for(let i=0;i<3;i++)oval(x-7+Math.sin(i*TAU/3)*2,by-7-Math.cos(i*TAU/3)*2,1.45,1.45,tone);
    }else if(status==='hypno'){
      oval(x-7,by-7,4,2.5,null,tone);oval(x-7,by-7,1.4,1.4,tone);
    }else{
      line(x-10,by-10,x-4,by-4,tone,1.5);line(x-10,by-4,x-4,by-10,tone,1.5);
    }
    label(left,x+5,by-7,9,tone,'center','Exo',14);
  }
  if(e.fearUntil>now){
    const yy=by-9+1.5*Math.sin(elapsed*10+e.id);
    poly([x,yy-7,x+7,yy+5,x-7,yy+5],GOLD,'#4a1c18',1);
    line(x,yy-3,x,yy+1,'#471117',1.6);fill(x-.8,yy+2.1,1.6,1.6,'#471117');
  }
  if(isSel&&a.building)brackets(x,sy-h*.18,r+6,h*.52+2,col,8);
}
// Чем горячее свои штабы, тем сильнее краснеют края экрана.
let heatMask=null;
function heatVignette(){
  const heat=game.heatOf(me);
  if(heat<3||spectating())return;
  if(!heatMask){
    heatMask=document.createElement('canvas');heatMask.width=160;heatMask.height=90;
    const g=heatMask.getContext('2d');
    g.setTransform(160/90,0,0,1,0,0);
    const shade=g.createRadialGradient(45,45,14,45,45,62);
    shade.addColorStop(0,'rgba(255,40,20,0)');shade.addColorStop(.5,'rgba(255,36,18,.22)');shade.addColorStop(1,'rgba(214,10,6,.95)');
    g.fillStyle=shade;g.fillRect(0,0,90,90);
  }
  const k=clamp(heat/HEAT.limit,0,1);
  c.save();
  c.globalAlpha=Math.pow(k,1.25)*.8*(k>.7?.9+.1*Math.sin(elapsed*7):1);
  c.imageSmoothingEnabled=true;c.drawImage(heatMask,0,0,sw,sh);
  c.restore();
}
// Reuse one feathered vision mask for each range. A full swarm can add
// dozens of moving sight sources, all with the same small radius.
const visionMasks=new Map();
function visionMask(v){
  const key=Math.max(1,Math.round(v));
  if(visionMasks.has(key))return visionMasks.get(key);
  const stamp=document.createElement('canvas'),r=Math.ceil(key*1.2);
  stamp.width=stamp.height=2*r;
  const layer=stamp.getContext('2d');
  const g=layer.createRadialGradient(r,r,key*.68,r,r,key*1.16);
  g.addColorStop(0,'#000');g.addColorStop(1,'#0000');
  layer.fillStyle=g;layer.fillRect(0,0,r*2,r*2);
  visionMasks.set(key,stamp);
  return stamp;
}
function fogLayer(){
  if(fog.width!==W/5||fog.height!==H/5){fog.width=W/5;fog.height=H/5;}
  if(shroudMatch!==game||shroud.width!==W/5||shroud.height!==H/5)resetShroud();
  fc.globalCompositeOperation='source-over'; fc.fillStyle='rgba(2,9,24,.73)';
  fc.clearRect(0,0,fog.width,fog.height);fc.fillRect(0,0,fog.width,fog.height);
  fc.globalCompositeOperation='destination-out';
  sc.globalCompositeOperation='destination-out';
  for(const b of game.all)if(game.allied(b.team,me)){
    const x=b.x/5,y=b.y/5,v=Math.max(game.detection(b),b.build?65:stats(b.kind,b.race).vision)/5;
    const stamp=visionMask(v),r=stamp.width*.5;
    fc.drawImage(stamp,x-r,y-r*YS,r*2,r*2*YS);
    sc.drawImage(stamp,x-r,y-r*YS,r*2,r*2*YS);
  }
  c.imageSmoothingEnabled=true;
  c.drawImage(fog,0,0,W,H);
}
function shroudLayer(origin,end){
  if(shroudMatch!==game||shroud.width!==W/5||shroud.height!==H/5)resetShroud();
  ensureMistSprites();
  const vw=Math.max(1,Math.ceil(sw)), vh=Math.max(1,Math.ceil(sh));
  if(shroudScreen.width!==vw||shroudScreen.height!==vh){
    shroudScreen.width=vw;shroudScreen.height=vh;
    mistBasePat=ssc.createPattern(mistBase,'repeat');
    mistWispsPat=ssc.createPattern(mistWisps,'repeat');
  }
  const N=mistBase.width;
  const spanW=end.x-origin.x, spanH=end.y-origin.y;
  // Рисуем туман в мировых координатах через бесшовный CanvasPattern — без полос на стыках и без скачков при зуме!
  ssc.setTransform(1,0,0,1,0,0);
  ssc.globalCompositeOperation='source-over';
  ssc.clearRect(0,0,vw,vh);
  ssc.imageSmoothingEnabled=true;
  ssc.save();
  ssc.translate(-origin.x*z,-origin.y*z);
  ssc.scale(z,z);

  // Слой 1: медленный глубинный туман (тайл 512×512 в мировых координатах).
  const s1=2, p1=N*s1;
  const d1x=((elapsed*14)%p1+p1)%p1;
  const d1y=((elapsed*3.5)%p1+p1)%p1;
  ssc.save();
  ssc.translate(d1x,d1y);
  ssc.scale(s1,s1);
  ssc.fillStyle=mistBasePat;
  ssc.fillRect((origin.x-d1x)/s1-2,(origin.y-d1y)/s1-2,spanW/s1+4,spanH/s1+4);
  ssc.restore();

  // Слой 2: мягкая верхняя дымка с некратным масштабом (794×512) и другим направлением ветра.
  const sx2=3.1, sy2=2.0, px2=N*sx2, py2=N*sy2;
  const d2x=((-elapsed*9.5)%px2+px2)%px2;
  const d2y=((elapsed*5.2)%py2+py2)%py2;
  ssc.save();
  ssc.translate(d2x,d2y);
  ssc.scale(sx2,sy2);
  ssc.fillStyle=mistWispsPat;
  ssc.fillRect((origin.x-d2x)/sx2-2,(origin.y-d2y)/sy2-2,spanW/sx2+4,spanH/sy2+4);
  ssc.restore();

  // Одним проходом вырезаем маску неразведанной территории (destination-in).
  ssc.globalCompositeOperation='destination-in';
  ssc.drawImage(shroud,0,0,W,H);
  ssc.restore();
  ssc.globalCompositeOperation='source-over';
  c.drawImage(shroudScreen,0,0,vw,vh);
}
function drawMiniShroud(x,y,w,h){
  if(shroudMatch!==game)return;
  ensureMistSprites();
  const mw=Math.max(1,Math.round(w)), mh=Math.max(1,Math.round(h));
  if(shroudMini.width!==mw||shroudMini.height!==mh){
    shroudMini.width=mw;shroudMini.height=mh;
    miniBasePat=smc.createPattern(mistBase,'repeat');
    miniWispsPat=smc.createPattern(mistWisps,'repeat');
  }
  const N=mistBase.width;
  smc.setTransform(1,0,0,1,0,0);
  smc.globalCompositeOperation='source-over';
  smc.clearRect(0,0,mw,mh);
  smc.imageSmoothingEnabled=true;

  // Единый мировой масштаб и скорость дрейфа, как на основной карте (через repeat-pattern без швов).
  const kx=mw/W, ky=mh/H;
  const s1=2, p1=N*s1;
  const d1x=((elapsed*14)%p1+p1)%p1;
  const d1y=((elapsed*3.5)%p1+p1)%p1;
  smc.save();
  smc.scale(kx,ky);
  smc.save();
  smc.translate(d1x,d1y);
  smc.scale(s1,s1);
  smc.fillStyle=miniBasePat;
  smc.fillRect(-d1x/s1-2,-d1y/s1-2,W/s1+4,H/s1+4);
  smc.restore();

  const sx2=3.1, sy2=2.0, px2=N*sx2, py2=N*sy2;
  const d2x=((-elapsed*9.5)%px2+px2)%px2;
  const d2y=((elapsed*5.2)%py2+py2)%py2;
  smc.save();
  smc.translate(d2x,d2y);
  smc.scale(sx2,sy2);
  smc.fillStyle=miniWispsPat;
  smc.fillRect(-d2x/sx2-2,-d2y/sy2-2,W/sx2+4,H/sy2+4);
  smc.restore();
  smc.restore();

  smc.globalCompositeOperation='destination-in';
  smc.drawImage(shroud,0,0,mw,mh);
  smc.globalCompositeOperation='source-over';
  c.drawImage(shroudMini,x,y,w,h);
}
function skillEffect(f,v,p){
  const {x,y,skill,sx,sy}=f,tone=skillColor[skill]||CYAN;
  const heal=skill==='repair'||skill==='blood';
  if(Number.isFinite(sx)&&Number.isFinite(sy)&&v<.75){
    const dx=x-sx,dy=y-sy;
    line(sx,sy-7,x,y-7,tone+'4c',heal?3:5);
    line(sx,sy-7,x,y-7,tone,1.1);
    for(let j=0;j<4;j++){
      const q=(v*2+j/4)%1;
      const px=sx+dx*q,py=sy+dy*q-7;
      if(heal)medCross(px,py,2.4,WHITE);
      else fill(px-1,py-1+Math.cos(q*TAU*3+elapsed*8)*3,2,2,WHITE);
    }
  }
  glow(x,y-6,heal?14:25,tone,p*.8);
  if(heal){
    medCross(x,y-14-v*16,4,tone);
  }else{
    const r=8+18*v;
    oval(x,y-5,r,r*YS,tone+'1a',tone,1.6);
    if(skill==='hypno'||skill==='jam'){
      for(let i=0;i<2;i++)oval(x,y-10-(i+v)*9,r*.62,r*.18,null,tone,1.1);
    }else for(let i=0;i<9;i++){
      const a=i*TAU/9+v*3;
      fill(x+Math.cos(a)*r,y-5+Math.sin(a)*r*YS-v*19,1.6,3,tone);
    }
  }
}
function blastZone(s){
  // Draw the actual casualty boundary on the ground, independently of
  // the shrinking countdown reticle on the structure.
  const {x,y}=s,r=NOVA_RADIUS;
  const pulse=.5+.5*Math.sin(elapsed*11);
  oval(x,y,r,r*YS,'#ff382217','#400400',3.5);
  oval(x,y,r,r*YS,null,RED,1.8);
  c.save();c.setLineDash([8,6]);c.lineDashOffset=elapsed*16;
  oval(x,y,r-5,(r-5)*YS,null,'#ffba82',1.4);
  oval(x,y,r*.5,r*.5*YS,'#ff381d2b','#ff956d',1);c.restore();
  for(let i=0;i<12;i++){
    const a=i*TAU/12,dx=Math.cos(a),dy=Math.sin(a),d=r-10-pulse*6;
    const u=x+dx*d,v=y+dy*d*YS;
    poly([u,v,u+dx*6+dy*4,v+(dy*6-dx*4)*YS,u+dx*6-dy*4,v+(dy*6+dx*4)*YS],'#ff9c72');
  }
}
function guardImpact(f,v){
  const {x,y,type}=f,p=1-v;
  const caught=type==='intercept',shield=type==='absorb',back=type==='backlash';
  const tone=caught?GOLD:shield?'#65fff4':'#bcff57';
  if(back&&me!==f.targetTeam&&!spectating()&&!game.buildings.some(b=>
     b.kind==='nova'&&Math.abs(b.x-x)<1&&Math.abs(b.y-y)<1&&game.visible(b)))return;
  if(shield)shaders.draw(2,x,y-15,62,53,p);
  if(caught){
    const cy=y-27;
    if(v<.35){
      line(x,cy-640,x,cy,'#ffac3280',23*(1-v/.35));
      line(x,cy-640,x,cy,WHITE,5*(1-v/.35));
    }
    for(let i=0;i<3;i++){
      const phase=clamp(v*1.45-i*.18,0,1),r=16+66*(1-phase);
      if(phase>0&&phase<1)oval(x,cy-28*(1-phase),r,r*.47,'#ffb33211',tone,2);
    }
    for(let i=0;i<12;i++){
      const angle=i*TAU/12+v*4,r=85*p*p+5;
      const px=x+r*Math.cos(angle),py=cy+r*Math.sin(angle)*YS;
      line(px,py,px+8*p*Math.cos(angle),py+8*p*Math.sin(angle)*YS,WHITE,1.6);
    }
    glow(x,cy,50,tone,.85);
  }else if(shield){
    const r=57+9*Math.sin(Math.PI*v),cy=y-15;
    oval(x,cy,r,r*.88,'#29ffee25',tone,2.5);
    for(let i=-2;i<=2;i++){
      const level=i*.34,w=r*Math.sqrt(1-level*level);
      guardArc(x,cy+level*r*.84,w,w*.19,0,Math.PI,'#8fffff99',1);
      if(i>0)oval(x,cy,r*level,r*.88,null,'#aeffff86',1);
    }
    glow(x,cy-r*.85,30,tone,p);
  }else{
    const cy=y-20;
    for(let i=0;i<3;i++){
      const radius=(back?25:42)+i*9+v*14;
      guardArc(x,cy,radius,radius*.8,Math.PI+.15,TAU-.15,tone,1.5);
    }
    for(let i=0;i<9;i++){
      const t=back?p:v,dx=(i-4)*9,dy=35+120*t*t;
      line(x+dx,cy-dy,x+dx,cy-dy-24,tone+'99',4);
      line(x+dx,cy-dy,x+dx,cy-dy-24,WHITE,1.2);
    }
    glow(x,cy-29,44,tone,.6);
  }
  if(me!==f.team&&me!==f.targetTeam&&!spectating())return;
  const text=caught?'ПЕРЕХВАТ':(back?'−':shield?'ЩИТ  ':'ОТРАЖЕНО  ')+Math.round(f.amount);
  const w=back?48:caught?82:shield?76:116,py=y+(back?27:44)-v*6;
  fill(x-w/2,py-8,w,16,'#061626ed');
  line(x-w/2,py+8,x+w/2,py+8,tone,1);
  label(text,x,py,11,back?RED:tone,'center','Russo',w-6);
}
function fx(f){
  const v=f.t/f.life,p=1-v, x=f.x,y=f.y;
  c.save(); c.globalAlpha=Math.min(1,p*1.5);
  if(f.type==='intercept'||f.type==='absorb'||f.type==='reflect'||f.type==='backlash'){
    guardImpact(f,v);
  }else if(f.type==='cannon'){
    const ty=y-f.dy;
    for(const [color,width] of [['#0077fa8a',17],['#32eaff',8],[WHITE,4]])line(f.sx,f.sy-17,x,ty,color,width*p);
    glow(x,ty,68,CYAN,p);glow(f.sx,f.sy-17,42,WHITE,p);
    oval(x,ty,12+v*35,9+v*21,null,WHITE,2*p);
  }else if(f.type==='overheat'){
    if(game.allied(f.team,me)||spectating()){
      const k=Math.min(1,v*2.2);
      for(let i=0;i<2;i++)oval(x,y-8,(26+i*16)+46*k,((26+i*16)+46*k)*YS,i?null:'#ff3b1f22','#ff6a3d',2.4*p);
      glow(x,y-20,70,'#ff4a22',p*.8);
      for(let i=0;i<9;i++){const a=i*TAU/9+f.x;oval(x+Math.cos(a)*(14+36*v),y-20-54*v*(.6+i%3*.25)+Math.sin(a)*8,4+9*v,3+7*v,'rgba(70,40,36,'+(.5*p).toFixed(2)+')');}
      label('ПЕРЕГРЕВ −'+f.amount,x,y-92-20*v,15,'#ffb199','center','Russo');
    }
  }else if(f.type==='resist'){
    // Снаряд увяз в броне: сколько урона срезала разница уровней.
    label('−'+f.amount+'%',x+(f.r||10)+6,y-16-14*v,9.5,'#b9cbd8','left','Russo');
  }else if(f.type==='roar'){
    for(let i=0;i<3;i++){
      const r=18+175*v-i*26;
      if(r>16)oval(x,y,r,r*YS,'#ffaa290a','#ffc453',1+2*p);
    }
  }else if(f.type==='bonus'){
    if(f.team===me||spectating()){
      const r=9+22*v;
      oval(x,y,r,r*YS,null,bonusColor[f.kind],1.5);
      glow(x,y-14-v*24,20,bonusColor[f.kind],p*.6);
      bonusGlyph(f.kind,x,y-15-v*24,17);
    }
  }else if(f.type==='skill'){
    skillEffect(f,v,p);
  }else if(f.type==='nova'){
    const raceIdx=f.race??game.s.races[f.team];
    const beam=['#ffbf49','#37fbff','#afff44'][raceIdx];
    const hot=['#ff6e1f','#4a9dff','#65e82c'][raceIdx];
    const ql=shaders.level;
    const beamFade=clamp(1-v/.44,0,1),w=6+beamFade*21;
    // Thermal ground afterglow & scorch ring
    if(ql>=1){
      const craterR=NOVA_RADIUS*(.42+.32*Math.min(1,v*1.5));
      oval(x,y,craterR,craterR*YS,'#17080499',hot+'55',1.2*p);
      glow(x,y-4,72+46*p,hot,(ql>=2?.62:.40)*p);
    }
    if(beamFade>0){
      fill(x-w,y-640,w*2,640,beam+'55');
      fill(x-w*.47,y-640,w*.94,640,beam);
      fill(x-w*.22,y-640,w*.44,640,WHITE);
    }
    glow(x,y-12,64+p*58,beam,.88*p);
    if(v<.55)glow(x,y-14,52*(1-v/.55),WHITE,1-v/.55);
    const shock=Math.min(1,v*1.65);
    const r=NOVA_RADIUS*Math.sqrt(shock);
    oval(x,y,r,r*YS,beam+'24',beam,p*3+.2);
    oval(x,y,r*.88,r*YS*.88,null,WHITE,p*1.3+.1);
    if(ql>=2&&v<.78){
      const r2=NOVA_RADIUS*(.25+v*1.18);
      oval(x,y-4,r2,r2*YS,null,hot+'aa',1.5*(1-v/.78));
    }
    // Ballistic explosion particles, sparks, and cooling embers
    const count=ql>=2?44:ql===1?24:12;
    const seed=(Math.round(x)*73+Math.round(y)*37)&1023;
    for(let j=0;j<count;j++){
      const h1=((j*97+seed)%100)/100, h2=((j*53+seed*3)%100)/100;
      const a=j*2.39996+seed*.017;
      const speed=(.42+h1*.76)*NOVA_RADIUS;
      const ease=1-Math.pow(1-v,2.1);
      const d=8+speed*ease;
      const lift=(34+h2*56)*v-62*v*v;
      const px=x+Math.cos(a)*d, py=y+Math.sin(a)*d*YS-Math.max(-4,lift);
      if(j%3===0){
        // Fast radial streak sparks
        const tail=Math.max(3,(10+h1*11)*p);
        const tx=px-Math.cos(a)*tail, ty=py-Math.sin(a)*tail*YS+p*3;
        line(tx,ty,px,py,v<.35?WHITE:beam,(1.1+h2*.9)*p);
      }else{
        // Glowing ember/plasma particles
        const sz=(1.2+h2*2.5)*(0.45+0.75*p);
        const pCol=v<.25?WHITE:j%2?beam:hot;
        if(ql>=2&&j%4===1&&p>.25)glow(px,py,5+sz*2.2,j%2?beam:hot,p*.55);
        oval(px,py,sz,sz*.88,pCol);
      }
    }
    // Rising smoke & plasma wisps on High quality
    if(ql>=2&&v>.14){
      const sv=(v-.14)/.86;
      for(let k=0;k<8;k++){
        const ka=k*TAU/8+seed*.03, kd=14+(k%3)*18+sv*34;
        const sx=x+Math.cos(ka)*kd, sy=y+Math.sin(ka)*kd*YS-12-sv*44;
        oval(sx,sy,5+sv*9,4+sv*7,'rgba(24,30,44,'+(.36*(1-sv)).toFixed(3)+')');
      }
    }
  }else if(f.type==='shield'){
    const r=f.r+3+v*5;oval(x,y,r,r*.84,'#00cff747','#b4feff',1.4);
    glow(x,y,r*1.2,CYAN,.2);
  }else if(f.type==='pulse'){
    const r=PULSE_RADIUS*Math.sqrt(v);
    oval(x,y,r,r*YS,'#3bffeb19','#77ffff',1.9);
    oval(x,y,r*.92,r*YS*.92,null,CYAN,1);
    glow(x,y,78,'#27ffe4',p);
  }else if(f.type==='shot'){
    const col=f.heavy?GOLD:f.team===3?'#ffd45e':f.team===2?'#ff94e9':f.team?'#ff6352':'#5deaff';
    const dx=f.tx-x,dy=f.ty-y, a=Math.max(0,v-.45),b=Math.min(v*1.8+.15,1);
    if(f.plasma){
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,'#8b68ff88',5);
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,'#c1faff',1.65);
      glow(x+dx*b,y+dy*b,13,'#a993ff');
    }else if(f.kind==='cruiser'){
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,col+'6f',7);
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,col,3.5);
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,WHITE,1.2);
      glow(x+dx*b,y+dy*b,17,col);
    }else{
      line(x+dx*a,y+dy*a,x+dx*b,y+dy*b,col,f.heavy?2:1);
      if(f.kind==='escort')fill(x+dx*b-1,y+dy*b-1,2,2,WHITE);
      else glow(x+dx*b,y+dy*b,f.heavy?10:6,col);
    }
  }else if(f.type==='boom'||f.type==='spark'){
    const r=f.r||5, bomb=f.type==='boom';
    const swarm=!bomb&&game.get(f.seed)?.parent;
    if(!swarm)glow(x,y,r*2,'#ff661a',p);
    for(let j=0;j<(bomb?15:swarm?2:6);j++){
      const ang=j*4.86+f.seed,q=(r+6)*(j%4*.3+.55)*v;
      const xx=x+Math.cos(ang)*q,yy=y+Math.sin(ang)*q*.75-v*r*.42;
      const size=1+p*r*(j%3+1)*.16;
      if(bomb)oval(xx,yy,size,size,v>.6?'#242535':j%2?'#ff8930':'#ffe495');
      else line(xx,yy,xx+4*Math.cos(ang),yy+4*Math.sin(ang),GOLD,1.3);
    }
  }else if(f.type==='income'){
    if(f.team===me){label('+'+f.amount,x,y-15-v*16,10,f.res?'#55fb8b':CYAN,'center','Russo');}
  }else{
    const tint=f.type==='target'?RED:CYAN;
    oval(x,y,6+v*18,4+v*12,null,tint,1.2);
    brackets(x,y,7+10*p,6+9*p,tint,5);
  }
  c.restore();
}
function scanZone(e,r){
  const tone=e.race===2?'#b1f963':e.race===1?'#62ffcf':CYAN;
  const a=(elapsed*.36+e.id)*TAU;
  c.save();c.translate(e.x,e.y);c.scale(1,YS);
  oval(0,0,r,r,tone+'08',tone+'b5',1.5);
  for(let i=0;i<12;i++){
    const angle=TAU*i/12;
    line((r-6)*Math.cos(angle),(r-6)*Math.sin(angle),r*Math.cos(angle),r*Math.sin(angle),tone,1.15);
  }
  if(e.race===2){
    const f=(elapsed*.78)%1;
    c.globalAlpha=1-f;oval(0,0,r*f,r*f,null,tone,2.2);
  }else{
    for(let i=0;i<12;i++){
      c.globalAlpha=(12-i)*.014;c.fillStyle=tone;c.beginPath();c.moveTo(0,0);c.arc(0,0,r,a-.05*(i+1),a-.05*i);c.fill();
    }
    c.globalAlpha=.7;line(0,0,r*Math.cos(a),r*Math.sin(a),tone,1.2);
  }
  c.restore();
}
function animateTerrain(origin,end){
  const ql=shaders.level;
  c.save();
  for(const {x,y,rx,ry,kind} of lakes){
    const pad=kind==='lava'?65:10;
    if(x+rx+pad<origin.x||x-rx-pad>end.x||y+ry+pad<origin.y||y-ry-pad>end.y)continue;
    const lava=kind==='lava';
    if(lava&&ql>=1){
      const pulse=.5+.5*Math.sin(elapsed*2.1+x*.02+y*.015);
      const rad=Math.max(rx,ry)*(ql>=2?1.52:1.25);
      c.globalAlpha=1;
      glow(x,y,rad,'#ff4712',(ql>=2?.30:.18)+.08*pulse);
      if(ql>=2)glow(x,y,Math.max(rx,ry)*.85,'#ff9e2c',.20+.07*pulse);
    }
    shaders.draw(lava?1:0,x,y,rx,ry,ql>=2?1.12:.95);
    const count=ql>=2?10:ql===1?6:3;
    for(let i=0;i<count;i++){
      const t=(elapsed*(lava?.62:.32)+i*.618+x*.017)%1;
      const px=x+rx*.62*Math.sin(i*2.4+y),py=y+ry*.48*Math.cos(i*5.3+x);
      const k=Math.sin(Math.PI*t);
      c.globalAlpha=k*(lava?.88:.43);
      if(lava){
        const sx=px+2.5*Math.sin(t*5+i),sy=py-t*(ql>=2?22:14);
        if(ql>=2&&i%2===0)glow(sx,sy,6,'#ff7a1f',k*.55);
        line(sx,sy,sx+1,sy+2.4,'#ffef9b',1.35);
        oval(px,py,2+5*t,.8+2*t,null,'#ffb44a',.85);
      }else{
        const bob=py+1.8*Math.sin(t*6);
        line(px-k*7,bob,px+k*6,bob,'#bbfffa',.8);
        line(px-4,bob+2,px+1,bob+2,'#95deff',.65);
      }
    }
  }
  c.restore();
}
function drawBaseGlows(inView){
  const ql=shaders.level;
  if(ql<=0)return;
  for(const b of game.buildings){
    if(b.kind!=='hq'||b.build||b.illusion||b.hp<=0||!inView(b)||!game.visible(b))continue;
    const mainHQ=dist(b,basePos[b.team])<48||game.bases(b.team)[0]===b;
    const col=b.race===2?'#8cff36':b.race===1?'#36ffe0':b.team===me?'#38b6ff':PAINT[b.team];
    const pulse=.5+.5*Math.sin(elapsed*1.9+b.id*1.3);
    const rad=(mainHQ?112:76)*(ql>=2?1:.78);
    glow(b.x,b.y-6,rad,col,(mainHQ?(ql>=2?.27:.18):.14)+.06*pulse);
    if(mainHQ&&ql>=2){
      c.save();
      c.globalAlpha=.28+.14*pulse;
      c.setLineDash([10,8]);c.lineDashOffset=-elapsed*9;
      oval(b.x,b.y,64,64*YS,null,col,1.2);
      c.restore();
    }
  }
}
function drawPlacementZones(origin,end){
  const isStamp=mode==='creativePlace';
  if(isStamp&&!units[plan]?.building)return;
  if(plan==='gas'){
    c.save();
    c.setLineDash([6,4]);c.lineDashOffset=-elapsed*12;
    const pulse=.5+.5*Math.sin(elapsed*4.5);
    for(const o of ore){
      if(o.type!==1)continue;
      if(o.x+48<origin.x||o.x-48>end.x||o.y+48<origin.y||o.y-48>end.y)continue;
      const busy=Boolean(game.gasStationOn(o.i))||game.oreRemaining(o.i)<=0;
      const hitCur=cursor&&dist(o,cursor)<=48;
      const col=busy?RED:'#3dff8a';
      const r=units.gas.r+6+(!busy?pulse*3:0);
      oval(o.x,o.y,r,r*YS,busy?'#ff2e2e24':hitCur?'#28ff8844':'#28ff8822',col,hitCur?2.2:1.5);
    }
    c.restore();
    return;
  }
  const newR=units[plan].r,pad=newR+(isStamp?4:8);
  const free=isStamp||(game.isCreativeOwner(me)&&game.s.creative.freeBuild);
  c.save();
  // 1. Buildable territory rings (skipped when free creative placement is active)
  if(!free){
    c.setLineDash([5,6]);
    for(const b of game.buildings)if(b.team===me&&!b.build&&!b.illusion)oval(b.x,b.y,232,232*YS,'#28eeff10','#58eeff75',.95);
    if(plan==='hq')for(const b of game.all)if(b.team===me&&b.kind==='drone'&&!b.illusion)oval(b.x,b.y,150,150*YS,'#54fc7514','#77ff80aa');
  }
  // 2. Occupied / blocked zones around terrain obstacles (lakes & rocks)
  c.setLineDash([4,5]);
  for(const lk of lakes){
    const rx=lk.rx+pad,ry=lk.ry+pad*.7;
    if(lk.x+rx<origin.x||lk.x-rx>end.x||lk.y+ry<origin.y||lk.y-ry>end.y)continue;
    const hitCur=cursor&&sq((cursor.x-lk.x)/rx)+sq((cursor.y-lk.y)/ry)<1;
    oval(lk.x,lk.y,rx,ry,hitCur?'#ff35282c':'#ff352812',hitCur?RED:'#ff6a585c',hitCur?1.5:.9);
  }
  for(const [rx0,ry0,rw,rh] of rocks){
    const rx=rw+pad,ry=rh+pad*.7;
    if(rx0+rx<origin.x||rx0-rx>end.x||ry0+ry<origin.y||ry0-ry>end.y)continue;
    const hitCur=cursor&&sq((cursor.x-rx0)/rx)+sq((cursor.y-ry0)/ry)<1;
    oval(rx0,ry0,rx,ry,hitCur?'#ff35282c':'#ff352812',hitCur?RED:'#ff6a5855',hitCur?1.5:.85);
  }
  // 3. Occupied zones around ore deposits
  const oreR=newR+(isStamp?20:26);
  for(const o of ore){
    if(o.x+oreR<origin.x||o.x-oreR>end.x||o.y+oreR<origin.y||o.y-oreR>end.y)continue;
    const hitCur=cursor&&dist(o,cursor)<oreR;
    oval(o.x,o.y,oreR,oreR*YS,hitCur?'#ff442236':'#ff552218',hitCur?RED:'#ff845e78',hitCur?1.6:.95);
  }
  // 4. Occupied zones around existing buildings
  c.setLineDash([6,4]);c.lineDashOffset=-elapsed*8;
  const clearance=isStamp?10:33;
  for(const b of game.buildings){
    if(b.hp<=0||!game.visible(b))continue;
    const blockR=units[b.kind].r+newR+clearance,footR=units[b.kind].r+6;
    if(b.x+blockR<origin.x||b.x-blockR>end.x||b.y+blockR<origin.y||b.y-blockR>end.y)continue;
    const hitCur=cursor&&dist(b,cursor)<blockR;
    oval(b.x,b.y,blockR,blockR*YS,hitCur?'#ff2e2e3d':'#ff2e2e21',hitCur?RED:'#ff6363bd',hitCur?2:1.35);
    c.save();c.setLineDash([]);
    oval(b.x,b.y,footR,footR*YS,'#ff1a1a24',hitCur?RED:'#ff8585aa',1);
    for(let i=0;i<4;i++){
      const a=Math.PI*.25+i*Math.PI*.5;
      const x1=b.x+Math.cos(a)*(footR+4),y1=b.y+Math.sin(a)*(footR+4)*YS;
      const x2=b.x+Math.cos(a)*(blockR-4),y2=b.y+Math.sin(a)*(blockR-4)*YS;
      line(x1,y1,x2,y2,hitCur?'#ff7a7aaa':'#ff5e5e44',1);
    }
    c.restore();
  }
  c.restore();
}
function paintWorld(){
  fill(0,0,sw,sh,'#0c1421');
  const origin=worldPos(point(0,0)), end=worldPos(point(sw,sh));
  const inView=e=>e.x>origin.x-65&&e.y>origin.y-65&&e.x<end.x+65&&e.y<end.y+85;
  c.save(); c.translate(-origin.x*z,-origin.y*z);c.scale(z,z); c.imageSmoothingEnabled=true;
  const terrain=terrainImage();
  if(terrain){c.drawImage(terrain,0,0,W,H);animateTerrain(origin,end);}
  for(const o of ore)if(inView(o))drawOre(o);
  for(const b of game.s.bonuses)if(b.readyAt<=game.s.time&&inView(b))drawBonus(b);
  if(!spectating()&&!playerNoFog())fogLayer();
  const bodies=game.all.filter(e=>inView(e)&&!e.inside&&game.visible(e)).sort((a,b)=>(units[a.kind].air?1000:0)+a.y-(units[b.kind].air?1000:0)-b.y);
  for(const e of game.all)if(e.team===me&&(e.radar||e.senseUntil>game.s.time)){
    const r=game.detection(e);if(r)scanZone(e,r);
  }
  for(const e of bodies)if(e.fieldUntil>game.s.time)drawField(e);
  drawBaseGlows(inView);
  for(const s of game.s.strikes)blastZone(s);
  for(const b of bodies){
    const r=units[b.kind].r;
    oval(b.x+r*.19,b.y+r*.17,r*1.06,r*.54,'#02061987');
    if(!b.parent)oval(b.x+1,b.y+1,r*.94,r*.47,'#02071988');
  }
  if(mode==='place'||mode==='creativePlace')drawPlacementZones(origin,end);
  const group=view(),actor=group[0];
  const aiming=actor&&(mode==='cannon'?{range:CANNON_RANGE}:mode==='field'?{range:FIELD_RADIUS}:
    mode==='repair'?{range:52}:mode==='dismantle'?{range:DISMANTLE_RANGE}:mode==='skill'&&skills[plan]);
  if(aiming){
    const tone=mode==='cannon'||mode==='dismantle'?GOLD:(mode==='field'||mode==='repair')?LIME:skillColor[plan]||CYAN;
    c.save();c.setLineDash([7,4]);c.lineDashOffset=-elapsed*14;
    oval(actor.x,actor.y,aiming.range,aiming.range*YS,tone+'15',tone,1.4);c.restore();
  }
  for(const u of game.all)if(u.team===me&&u.hp>0&&u.cast){
    const ct=u.cast,tq=ct.id?game.get(ct.id):null;
    const tx=tq?tq.x:ct.x,ty=tq?tq.y:ct.y;
    const col=ct.type==='cannon'?GOLD:ct.type==='skill'?skillColor[ct.key]||CYAN:LIME;
    const chosen=selected.includes(u.id);
    c.save();c.globalAlpha=chosen?.92:.52;
    c.setLineDash([5,4]);c.lineDashOffset=-elapsed*12;
    line(u.x,u.y,tx,ty,col,chosen?1.6:1.15);
    c.setLineDash([]);
    oval(tx,ty,9,5.5,col+'22',col,1.35);
    brackets(tx,ty-(tq&&(isBuilding(tq)||units[tq.kind].air)?13:0),tq?units[tq.kind].r+5:11,tq?(units[tq.kind].r+5)*.82:8,col,6,1.5);
    c.restore();
  }
  for(const e of group){
    if(!e.illusion&&!e.build){
      if(e.kind==='relay'&&e.race===1)oval(e.x,e.y,PULSE_RADIUS,PULSE_RADIUS*YS,'#45ffe817','#66fff598');
      if(e.kind==='hq'&&e.race===0)oval(e.x,e.y,160,160*YS,'#68eacc09','#91ffbf55');
      if(e.kind==='tower')oval(e.x,e.y,units.tower.range,units.tower.range*YS,'#33ddff0b','#5cecff88');
      if(e.kind==='healer'&&e.race===1&&!(e.fieldUntil>game.s.time))
        oval(e.x,e.y,FIELD_RADIUS,FIELD_RADIUS*YS,'#58ffda0a','#78ffc779');
    }
    floorRing(e,CYAN);
    if(e.order==='patrol'&&e.patrol){
      c.save();c.setLineDash([5,4]);c.lineDashOffset=-elapsed*12;
      line(e.patrol.a.x,e.patrol.a.y,e.patrol.b.x,e.patrol.b.y,LIME,1.4);
      c.setLineDash([]);
      oval(e.patrol.a.x,e.patrol.a.y,6,3.6,LIME+'33',LIME,1.2);
      oval(e.patrol.b.x,e.patrol.b.y,6,3.6,LIME+'33',LIME,1.2);
      c.restore();
    }else if(e.order==='guard'&&e.guardId){
      const vip=game.get(e.guardId);
      if(vip&&vip.hp>0){
        c.save();c.setLineDash([4,4]);c.lineDashOffset=-elapsed*12;
        line(e.x,e.y,vip.x,vip.y,'#58eeff99',1.3);
        c.setLineDash([]);
        oval(vip.x,vip.y,units[vip.kind].r+6,(units[vip.kind].r+6)*YS,'#58eeff14',CYAN,1.3);
        c.restore();
      }
    }else if(e.rally||e.goal){
      const p=e.rally||e.goal;
      if(e.rally||selected.length===1){
        c.setLineDash([3,4]);line(e.x,e.y,p.x,p.y,'#7bffffaa',1);c.setLineDash([]);
        oval(p.x,p.y,7,4,null,CYAN);
        if(e.rally){line(p.x,p.y,p.x,p.y-21,WHITE);poly([p.x,p.y-21,p.x+14,p.y-16,p.x,p.y-11],CYAN);}
      }
    }
  }
  // Показываем линии охраны к выделенному юниту или зданию.
  if(group.length===1){
    const vip=group[0];
    for(const g of game.all)if(g.team===me&&g.hp>0&&g.order==='guard'&&g.guardId===vip.id){
      c.save();c.setLineDash([4,4]);c.lineDashOffset=-elapsed*12;
      line(g.x,g.y,vip.x,vip.y,'#58eeff77',1.15);
      c.restore();
    }
  }
  for(const b of bodies)drawEntity(b);
  if(mode==='retreat'&&group.length){
    for(const b of bodies){
      if(b.kind!=='hq'||b.illusion||b.build||!game.allied(b.team,me))continue;
      const a=stats(b.kind,b.race),r=a.r+8,ty=b.y-13;
      const col=b.team===me?CYAN:LIME;
      brackets(b.x,ty,r,r*.84,'#031324',8,3.6);
      brackets(b.x,ty,r,r*.84,col,8,2.1);
      oval(b.x,b.y,r,r*YS,col+'1a',col,1.5);
      label(b.team===me?'МОЯ БАЗА':'СОЮЗНИК · '+TEAM[b.team],b.x,b.y+r*YS+12,11,col,'center','Russo');
    }
  }
  if(mode==='guard'&&group.length){
    for(const b of bodies){
      if(!game.allied(b.team,me)||b.illusion||b.parent)continue;
      if(group.length===1&&b.id===group[0].id)continue;
      const a=stats(b.kind,b.race),r=a.r+5,ty=b.y-(a.building||a.air?13:0);
      brackets(b.x,ty,r,r*.84,'#031324',6,3.3);
      brackets(b.x,ty,r,r*.84,CYAN,6,1.75);
    }
  }
  if(aiming||mode==='repairList')for(const b of bodies){
    const ok=mode==='cannon'?!game.allied(b.team,me):
      mode==='dismantle'?isBuilding(b)&&!game.allied(b.team,me):
      mode==='field'?game.allied(b.team,me)&&!b.illusion&&!b.build&&(b.hp<game.maxHP(b)||(b!==actor&&b.energy<100)):
      (mode==='repair'||mode==='repairList')?b!==actor&&game.allied(b.team,me)&&!b.illusion&&!b.build&&!b.cloaked&&!b.buried&&b.hp<game.maxHP(b):
      aiming&&game.canAim(actor,b,plan);
    if(!ok)continue;
    const a=stats(b.kind,b.race),r=a.r+5;
    const ty=b.y-(a.building||a.air?13:0);
    const inRange=!aiming||dist(actor,b)<=aiming.range+(mode==='cannon'?0:a.r);
    const tone=mode==='cannon'?(inRange?GOLD:'#ff9f45'):
      (mode==='field'||mode==='repair'||mode==='repairList')?(inRange?LIME:CYAN):
      inRange?skillColor[plan]:GOLD;
    brackets(b.x,ty,r,r*.84,'#031324',6,3.3);
    brackets(b.x,ty,r,r*.84,tone,6,1.75);
  }
  for(const f of game.effects){
    if(!inView(f)||f.hidden)continue;
    if(f.type!=='waypoint'&&f.type!=='target'&&!(f.team!==undefined&&game.allied(f.team,me))&&!spectating()&&!game.visible(f))continue;
    fx(f);
  }
  for(const pos of enemyBases()){
    const t=pos.team,col=PAINT[t];
    if(!game.baseKnown(pos,me)||game.visible(pos)||!inView(pos))continue;
    const {x,y}=pos;
    brackets(x,y,24,20,col,9,2);oval(x,y,12,12,null,col,2);
    line(x-18,y,x+18,y,col);line(x,y-18,x,y+18,col);
    label(lan.playing?TEAM[t].toUpperCase():'ШТАБ ВРАГА',x,y+33,10,col,'center','Russo');
  }
  if(mode==='strike'){
    for(const b of bodies)if(isBuilding(b)&&!game.allied(b.team,me)){
      const r=units[b.kind].r+5;
      brackets(b.x,b.y-13,r,r*.85,RED,10,2);
      glyph('target',b.x,b.y-14,GOLD,1.1);
    }
  }
  for(const s of game.s.strikes){
    const timer=Math.max(0,s.at-game.s.time),r=26+timer*10;
    oval(s.x,s.y,r,r*.68,'#ff563c26',RED,1.5);
    brackets(s.x,s.y-14,r,r,RED,10,2);
    glyph('target',s.x,s.y-14,WHITE,1.5);
    fill(s.x-23,s.y-54,46,15,'#250a19ed');label(timer.toFixed(1)+' с',s.x,s.y-46,12,GOLD,'center','Russo');
  }
  if((mode==='place'||mode==='creativePlace')&&cursor){
    const snapG=plan==='gas'?game.gasNodeAt(cursor,48):null;
    const pos=snapG?point(snapG.x,snapG.y):cursor;
    const {x,y}=pos;
    const cr=game.s.creative||{},pt=mode==='creativePlace'?(cr.placeTeam||0):me;
    const pr=mode==='creativePlace'?(validRace(cr.placeRace)?cr.placeRace:game.s.races[pt]):actor?.race;
    const valid=mode==='creativePlace'?!game.creativePreview(plan,pt,pos):!game.previewPlace(me,plan,pos);
    const col=valid?LIME:RED, r=units[plan].r;
    oval(x,y,r+7,(r+7)*.7,col+'55',col,1.75);
    c.save();c.globalAlpha=.74;imageUnit(plan,pt,units[plan].building?0:(pt?4:7),x,y,1,pr);c.restore();
    brackets(x,y-10,r+4,r+4,col,10,2);
  }
  c.restore();
  if(!spectating()&&!playerNoFog())shroudLayer(origin,end);
  // Fine windblown snow scaled by graphics detail tier.
  const snowCount=shaders.level>=2?96:shaders.level===1?56:24;
  for(let i=1;i<=snowCount;i++){
    const n=i%4+1,x=((i*481.37+elapsed*(9+n*6)-cam.x*.45)%sw+sw)%sw;
    const y=((i*271.51+elapsed*(4+n*4)-cam.y*.65)%sh+sh)%sh;
    line(x,y,x+n*.59,y+n*.38,'rgba(219,246,255,'+(.11+n*.07)+')',n*.35);
  }
  heatVignette();
  if(marquee){
    const x=marquee.x,y=marquee.y,w=marquee.x2-x,h=marquee.y2-y;
    fill(x,y,w,h,'#41ecff22'); c.lineWidth=1.5;c.strokeStyle=CYAN;c.strokeRect(x,y,w,h);
  }
}


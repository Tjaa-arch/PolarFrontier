'use strict';
// Local synthesizer + deterministic 3-track circular background music playlist.
const audio={
  on:true, ctx:null, last:{},
  sfxVol:0.8, musicVol:0.55, pingVol:0.75,
  tracks:['music/track1.mp3','music/track2.mp3','music/track3.mp3'],
  trackIdx:0, started:false, pausedByBg:false,
  musicGain:null, pingGain:null, musicSrc:null, musicBuf:null, musicBufIdx:-1,
  musicOffset:0, musicStartedAt:0, musicLoading:false, musicGen:0,
  bgm:null, useHtmlFallback:false,
  loadPrefs(){
    try{
      const raw=localStorage.getItem('pf_audio_v1');
      if(raw){
        const p=JSON.parse(raw);
        if(typeof p.sfxVol==='number')this.sfxVol=Math.max(0,Math.min(1,p.sfxVol));
        if(typeof p.musicVol==='number')this.musicVol=Math.max(0,Math.min(1,p.musicVol));
        if(typeof p.pingVol==='number')this.pingVol=Math.max(0,Math.min(1,p.pingVol));
        if(typeof p.on==='boolean')this.on=p.on;
      }
    }catch(e){}
  },
  savePrefs(){
    try{
      localStorage.setItem('pf_audio_v1',JSON.stringify({on:this.on,sfxVol:this.sfxVol,musicVol:this.musicVol,pingVol:this.pingVol}));
    }catch(e){}
  },
  ensureContext(){
    if(this.ctx)return this.ctx;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return null;
      const c=this.ctx=new AC();
      this.master=c.createGain();
      this.master.gain.value=this.on?0.42*this.sfxVol:0;
      this.master.connect(c.destination);
      this.musicGain=c.createGain();
      this.musicGain.gain.value=this.on?this.musicVol:0;
      this.musicGain.connect(c.destination);
      this.pingGain=c.createGain();
      this.pingGain.gain.value=this.on?0.55*this.pingVol:0;
      this.pingGain.connect(c.destination);
      this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);
      const samples=this.noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      return c;
    }catch(e){
      return null;
    }
  },
  applyVolumes(){
    if(this.master)this.master.gain.value=this.on?0.42*this.sfxVol:0;
    if(this.pingGain)this.pingGain.gain.value=this.on?0.55*this.pingVol:0;
    const mv=this.on?this.musicVol:0;
    if(this.musicGain)this.musicGain.gain.value=mv;
    if(this.useHtmlFallback&&this.bgm){
      this.bgm.volume=mv;
      if(mv<=0.001){if(!this.bgm.paused)this.bgm.pause();}
      else if(this.started&&!this.pausedByBg&&this.bgm.paused)this.bgm.play().catch(()=>{});
      return;
    }
    if(mv<=0.001){
      this.pauseMusicNode();
    }else if(this.started&&!this.pausedByBg){
      this.ensureMusic();
    }
  },
  setSfxVol(v){
    this.sfxVol=Math.max(0,Math.min(1,v));
    if(this.sfxVol>0.001&&!this.on)this.on=true;
    this.applyVolumes();
    this.savePrefs();
  },
  setPingVol(v){
    this.pingVol=Math.max(0,Math.min(1,v));
    if(this.pingVol>0.001&&!this.on)this.on=true;
    this.applyVolumes();
    this.savePrefs();
  },
  setMusicVol(v){
    this.musicVol=Math.max(0,Math.min(1,v));
    if(this.musicVol>0.001&&!this.on)this.on=true;
    if(this.musicVol>0.001)this.started=true;
    this.applyVolumes();
    this.savePrefs();
  },
  toggle(){
    this.on=!this.on;
    if(this.on)this.start();
    this.applyVolumes();
    this.savePrefs();
  },
  pauseMusicNode(){
    if(!this.musicSrc)return;
    const src=this.musicSrc;
    this.musicSrc=null;
    src._manualStop=true;
    if(this.ctx&&this.musicBuf){
      const played=this.ctx.currentTime-this.musicStartedAt;
      this.musicOffset=Math.max(0,Math.min(Math.max(0,this.musicBuf.duration-0.05),played));
    }
    try{src.stop();}catch(e){}
    try{src.disconnect();}catch(e){}
  },
  startBufferNode(gen){
    if(!this.ctx||!this.musicGain||!this.musicBuf||this.musicBufIdx!==this.trackIdx)return;
    if(!this.on||this.musicVol<=0.001||this.pausedByBg)return;
    this.pauseMusicNode();
    const src=this.ctx.createBufferSource();
    src.buffer=this.musicBuf;
    src._manualStop=false;
    src.connect(this.musicGain);
    const offset=Math.max(0,Math.min(Math.max(0,this.musicBuf.duration-0.05),this.musicOffset||0));
    this.musicStartedAt=this.ctx.currentTime-offset;
    this.musicSrc=src;
    src.onended=()=>{
      if(src._manualStop||gen!==this.musicGen)return;
      if(this.musicSrc===src)this.musicSrc=null;
      try{src.disconnect();}catch(e){}
      // Strictly advance 0 -> 1 -> 2 -> 0 -> 1 -> 2... without losing any track.
      this.musicBuf=null;
      this.musicBufIdx=-1;
      this.musicOffset=0;
      this.trackIdx=(this.trackIdx+1)%this.tracks.length;
      this.loadAndPlayTrack(this.trackIdx);
    };
    try{
      src.start(0,offset);
    }catch(e){
      this.musicSrc=null;
    }
  },
  loadAndPlayTrack(idx){
    if(!this.tracks.length)return;
    const c=this.ensureContext();
    if(!c||typeof window.fetch!=='function'){
      this.useHtmlFallback=true;
      this.startHtmlFallback();
      return;
    }
    if(c.state==='suspended'||c.state==='interrupted')c.resume().catch(()=>{});
    if(this.musicBuf&&this.musicBufIdx===idx){
      this.startBufferNode(this.musicGen);
      return;
    }
    if(this.musicLoading&&this.trackIdx===idx)return;
    const gen=++this.musicGen;
    this.trackIdx=idx;
    this.musicLoading=true;
    const url=this.tracks[idx];
    fetch(url).then(r=>{
      if(!r.ok)throw new Error('HTTP '+r.status);
      return r.arrayBuffer();
    }).then(ab=>c.decodeAudioData(ab)).then(decoded=>{
      if(gen!==this.musicGen)return;
      this.musicLoading=false;
      this.musicBuf=decoded;
      this.musicBufIdx=idx;
      this.musicOffset=0;
      this.startBufferNode(gen);
    }).catch(()=>{
      if(gen!==this.musicGen)return;
      this.musicLoading=false;
      // Fallback to HTML5 Audio if WebAudio fetch/decode fails for any reason.
      this.useHtmlFallback=true;
      this.startHtmlFallback();
    });
  },
  startHtmlFallback(){
    if(!this.tracks.length)return;
    if(!this.bgm){
      try{
        const el=new Audio();
        el.preload='auto';
        el.loop=false;
        el.addEventListener('ended',()=>this.nextHtmlTrack());
        el.addEventListener('error',()=>{setTimeout(()=>this.nextHtmlTrack(),400);});
        this.bgm=el;
      }catch(e){return;}
    }
    const want=this.tracks[this.trackIdx];
    if(!this.bgm.getAttribute('data-track')||this.bgm.getAttribute('data-track')!==want){
      this.bgm.setAttribute('data-track',want);
      this.bgm.src=want;
      this.bgm.load();
    }
    this.bgm.volume=this.on?this.musicVol:0;
    if(this.on&&this.musicVol>0.001&&!this.pausedByBg&&this.bgm.paused){
      this.bgm.play().catch(()=>{});
    }
  },
  nextHtmlTrack(){
    if(!this.bgm||!this.tracks.length)return;
    this.trackIdx=(this.trackIdx+1)%this.tracks.length;
    const want=this.tracks[this.trackIdx];
    this.bgm.setAttribute('data-track',want);
    this.bgm.src=want;
    this.bgm.load();
    if(this.on&&this.musicVol>0.001&&!this.pausedByBg){
      this.bgm.volume=this.musicVol;
      this.bgm.play().catch(()=>{});
    }
  },
  ensureMusic(){
    if(!this.started||!this.on||this.musicVol<=0.001||this.pausedByBg||!this.tracks.length)return;
    if(this.useHtmlFallback){
      if(!this.bgm)this.startHtmlFallback();
      else if(this.bgm.ended)this.nextHtmlTrack();
      else if(this.bgm.paused)this.bgm.play().catch(()=>{});
      return;
    }
    const c=this.ensureContext();
    if(!c)return;
    if(c.state==='suspended'||c.state==='interrupted')c.resume().catch(()=>{});
    if(this.musicSrc||this.musicLoading)return;
    if(this.musicBuf&&this.musicBufIdx===this.trackIdx){
      this.startBufferNode(this.musicGen);
    }else{
      this.loadAndPlayTrack(this.trackIdx);
    }
  },
  pauseBg(){
    this.pausedByBg=true;
    this.pauseMusicNode();
    if(this.bgm&&!this.bgm.paused)this.bgm.pause();
  },
  resumeBg(){
    this.pausedByBg=false;
    if(this.ctx&&(this.ctx.state==='suspended'||this.ctx.state==='interrupted')){
      this.ctx.resume().catch(()=>{});
    }
    this.ensureMusic();
  },
  start(){
    this.started=true;
    this.pausedByBg=false;
    if(!this.on)return;
    const c=this.ensureContext();
    if(c&&(c.state==='suspended'||c.state==='interrupted'))c.resume().catch(()=>{});
    this.ensureMusic();
  },
  tone(hz,end,dur,vol,type='sine',delay=0){
    const c=this.ctx, start=c.currentTime+delay, gain=c.createGain();
    const src=type==='noise'?c.createBufferSource():c.createOscillator();
    let f,filter=null;
    if(type==='noise'){
      filter=c.createBiquadFilter(); filter.type='lowpass'; f=filter.frequency;
      src.buffer=this.noise;src.connect(filter);filter.connect(gain);
    }else{
      src.type=type; f=src.frequency; src.connect(gain);
    }
    f.setValueAtTime(hz,start);f.exponentialRampToValueAtTime(end,start+dur);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(vol,start+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,start+dur);
    gain.connect(this.master);
    src.onended=()=>{
      try{src.disconnect();}catch(e){}
      if(filter)try{filter.disconnect();}catch(e){}
      try{gain.disconnect();}catch(e){}
    };
    src.start(start);src.stop(start+dur+.005);
  },
  playPing(){
    if(!this.on||this.pingVol<=0.001)return;
    const c=this.ensureContext();
    if(!c||c.state==='closed')return;
    if(c.state==='suspended'||c.state==='interrupted')c.resume().catch(()=>{});
    const t=c.currentTime;
    if(t-(this.last.ping||-1)<.12)return;
    this.last.ping=t;
    const blip=(hz1,hz2,dur,vol,delay=0)=>{
      const start=t+delay, gain=c.createGain(), osc=c.createOscillator();
      osc.type='sine';
      osc.frequency.setValueAtTime(hz1,start);
      osc.frequency.exponentialRampToValueAtTime(hz2,start+dur);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(vol,start+.008);
      gain.gain.exponentialRampToValueAtTime(.0001,start+dur);
      osc.connect(gain); gain.connect(this.pingGain);
      osc.onended=()=>{try{osc.disconnect();}catch(e){}try{gain.disconnect();}catch(e){}};
      osc.start(start); osc.stop(start+dur+.01);
    };
    blip(880,1320,.10,.42,0);
    blip(1320,1760,.14,.32,.075);
  },
  play(name){
    if(!this.on||this.sfxVol<=0.001||!this.ctx||this.ctx.state!=='running')return;
    const t=this.ctx.currentTime;
    if(t-(this.last[name]||-1)<.06)return;
    this.last[name]=t;
    const sound=this.tone.bind(this);
    if(name==='shot'){sound(900,95,.14,.13,'triangle');sound(3600,450,.12,.13,'noise');}
    else if(name==='heavy'||name==='boom'){
      const d=name==='boom'?.72:.34;
      sound(128,31,d,.54);sound(1750,65,d,.9,'noise');
    }else if(name==='alarm'||name==='error'){
      sound(300,202,.26,.18,'triangle'); if(name==='alarm')sound(325,210,.38,.19,'triangle',.26);
    }else if(name==='win'||name==='lose'){
      (name==='win'?[330,415,494,660,988]:[330,247,208,165,110]).forEach((n,i)=>sound(n,n,.8,.26,'triangle',i*.15));
    }else if(name==='ready'){
      sound(540,540,.27,.12);sound(810,810,.33,.09,'sine',.075);
    }else if(name==='move'){
      sound(470,670,.13,.14);sound(1250,1120,.09,.08,'sine',.06);
    }else sound(730,930,.11,.12);
  }
};
audio.loadPrefs();
setInterval(()=>audio.ensureMusic(),1500);

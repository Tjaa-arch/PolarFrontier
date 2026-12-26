'use strict';
// Local synthesizer + sequential background music playlist.
const audio={
  on:true, ctx:null, last:{},
  sfxVol:0.8, musicVol:0.55,
  tracks:['music/track1.mp3','music/track2.mp3','music/track3.mp3'],
  trackIdx:0, bgm:null, pausedByBg:false,
  loadPrefs(){
    try{
      const raw=localStorage.getItem('pf_audio_v1');
      if(raw){
        const p=JSON.parse(raw);
        if(typeof p.sfxVol==='number')this.sfxVol=Math.max(0,Math.min(1,p.sfxVol));
        if(typeof p.musicVol==='number')this.musicVol=Math.max(0,Math.min(1,p.musicVol));
        if(typeof p.on==='boolean')this.on=p.on;
      }
    }catch(e){}
  },
  savePrefs(){
    try{
      localStorage.setItem('pf_audio_v1',JSON.stringify({on:this.on,sfxVol:this.sfxVol,musicVol:this.musicVol}));
    }catch(e){}
  },
  applyVolumes(){
    if(this.master)this.master.gain.value=this.on?0.42*this.sfxVol:0;
    if(this.bgm){
      const mv=this.on?this.musicVol:0;
      this.bgm.volume=mv;
      if(mv<=0.001){
        if(!this.bgm.paused)this.bgm.pause();
      }else if(!this.pausedByBg&&this.bgm.paused){
        this.bgm.play().catch(()=>{});
      }
    }
  },
  setSfxVol(v){
    this.sfxVol=Math.max(0,Math.min(1,v));
    if(this.sfxVol>0.001&&!this.on)this.on=true;
    this.applyVolumes();
    this.savePrefs();
  },
  setMusicVol(v){
    this.musicVol=Math.max(0,Math.min(1,v));
    if(this.musicVol>0.001&&!this.on)this.on=true;
    if(!this.bgm&&this.musicVol>0.001)this.initMusic();
    this.applyVolumes();
    this.savePrefs();
  },
  toggle(){
    this.on=!this.on;
    if(this.on)this.start();
    this.applyVolumes();
    this.savePrefs();
  },
  initMusic(){
    if(this.bgm||!this.tracks.length)return;
    try{
      const el=new Audio();
      el.preload='auto';
      el.src=this.tracks[this.trackIdx];
      el.volume=this.on?this.musicVol:0;
      el.addEventListener('ended',()=>this.nextTrack());
      this.bgm=el;
    }catch(e){}
  },
  nextTrack(){
    if(!this.bgm||!this.tracks.length)return;
    this.trackIdx=(this.trackIdx+1)%this.tracks.length;
    this.bgm.src=this.tracks[this.trackIdx];
    this.bgm.currentTime=0;
    if(this.on&&this.musicVol>0.001&&!this.pausedByBg){
      this.bgm.volume=this.musicVol;
      this.bgm.play().catch(()=>{});
    }
  },
  pauseBg(){
    this.pausedByBg=true;
    if(this.bgm&&!this.bgm.paused)this.bgm.pause();
  },
  resumeBg(){
    this.pausedByBg=false;
    if(this.bgm&&this.on&&this.musicVol>0.001&&this.bgm.paused){
      this.bgm.volume=this.musicVol;
      this.bgm.play().catch(()=>{});
    }
  },
  start(){
    this.pausedByBg=false;
    if(!this.on)return;
    try{
      if(!this.ctx){
        const AC=window.AudioContext||window.webkitAudioContext;
        if(AC){
          const c=this.ctx=new AC();
          this.master=c.createGain();
          this.master.gain.value=0.42*this.sfxVol;
          this.master.connect(c.destination);
          this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);
          const samples=this.noise.getChannelData(0);
          for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
        }
      }
      if(this.ctx&&(this.ctx.state==='suspended'||this.ctx.state==='interrupted'))this.ctx.resume().catch(()=>{});
    }catch(e){}
    if(!this.bgm)this.initMusic();
    if(this.bgm&&this.musicVol>0.001&&this.bgm.paused){
      this.bgm.volume=this.musicVol;
      this.bgm.play().catch(()=>{});
    }
  },
  tone(hz,end,dur,vol,type='sine',delay=0){
    const c=this.ctx, start=c.currentTime+delay, gain=c.createGain();
    const src=type==='noise'?c.createBufferSource():c.createOscillator();
    let f;
    if(type==='noise'){
      const filter=c.createBiquadFilter(); filter.type='lowpass'; f=filter.frequency;
      src.buffer=this.noise;src.connect(filter);filter.connect(gain);
    }else{
      src.type=type; f=src.frequency; src.connect(gain);
    }
    f.setValueAtTime(hz,start);f.exponentialRampToValueAtTime(end,start+dur);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(vol,start+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,start+dur);
    gain.connect(this.master); src.start(start);src.stop(start+dur+.005);
  },
  play(name){
    if(!this.on||this.sfxVol<=0.001||!this.ctx||this.ctx.state==='closed')return;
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

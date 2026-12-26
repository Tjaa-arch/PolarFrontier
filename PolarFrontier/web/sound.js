'use strict';
// Local synthesizer. No sound files, network or platform bridge.
const audio={
  on:true, ctx:null, last:{},
  start(){
    if(!this.on)return;
    try{
      if(!this.ctx){
        const AC=window.AudioContext||window.webkitAudioContext;
        if(!AC)return;
        const c=this.ctx=new AC();
        this.master=c.createGain();this.master.gain.value=.42; this.master.connect(c.destination);
        this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate);
        const samples=this.noise.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      if(this.ctx.state==='suspended'||this.ctx.state==='interrupted')this.ctx.resume().catch(()=>{});
    }catch(e){this.on=false;}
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
    if(!this.on||!this.ctx||this.ctx.state==='closed')return;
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

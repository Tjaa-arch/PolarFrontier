'use strict';
// Transparent WebGL atlas for water, magma, shield domes, and camera-reactive crystal/amber facets.
// Supports 3 detail tiers: 0 (Low / 2D), 1 (Medium), 2 (High).
const shaders=(()=>{
  const key='polarFrontier.quality',legacyKey='polarFrontier.shaders',tiles=5;
  let level=2,failed=false,gl=null,stamp=-1,camStamp=-1,side=256,layer,uTime,uCam;
  try{
    const saved=localStorage.getItem(key);
    if(saved==='0'||saved==='1'||saved==='2')level=Number(saved);
    else if(localStorage.getItem(legacyKey)==='off')level=0;
  }catch(_){}
  const vertex=`
    attribute vec2 position;
    varying vec2 uv;
    void main(){
      gl_Position=vec4(position,0.,1.);
      uv=.5+.5*position;
    }`;
  const fragment=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    varying vec2 uv;
    uniform float t;
    uniform vec2 uCam;
    float sat(float v){return clamp(v,0.,1.);}
    float hash(vec2 p){
      vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      n+=dot(n,n.yzx+19.19);
      return fract((n.x+n.y)*n.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                 mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
    }
    vec4 water(vec2 p,float r){
      vec2 viewShift=uCam*.0018;
      float s=sin(p.x*7.+p.y*6.+t*.82)+.62*sin(p.x*11.-p.y*5.-t*.65);
      vec2 q=p*vec2(5.,21.)+vec2(-t*.39,.24*s+t*.56)+viewShift*2.2;
      float n=noise(q)+.38*noise(q*2.7+vec2(t*.47,0.));
      float n2=noise(p*8.5-vec2(t*.25,t*.31)+viewShift*4.);
      float wave=cos(p.y*67.+s*2.+n*5.-t*1.9+uCam.x*.012);
      float glint=smoothstep(.83,1.,wave)*smoothstep(.46,.97,n);
      float caustic=1.-smoothstep(.0,.075,abs(n-.61));
      float caustic2=1.-smoothstep(.0,.06,abs(n2-.52));
      float fade=1.-smoothstep(.60,.99,r);
      vec3 deep=vec3(.04,.54,.76);
      vec3 shallow=vec3(.18,.86,.96);
      vec3 col=mix(deep,shallow,sat(caustic*.65+caustic2*.45));
      col=mix(col,vec3(.88,1.,1.),glint);
      return vec4(col,fade*(.045+.20*caustic+.11*caustic2+.58*glint));
    }
    vec4 magma(vec2 p,float r){
      vec2 warp=vec2(noise(p*2.3+t*.21),noise(p.yx*2.8-t*.16))-.5;
      vec2 q=3.5*p+warp*1.15+vec2(.07,-.14)*t+uCam*.0009;
      float rock=noise(q)+.22*noise(q*3.8+warp);
      float fine=noise(q*7.2-vec2(0.,t*.45));
      float crack=1.-smoothstep(.0,.072,abs(rock-.55));
      float core=1.-smoothstep(.0,.028,abs(rock-.55));
      float hot=.5+.5*sin(t*1.85+p.x*4.+p.y*2.+rock*5.4);
      float heat=sat(crack*(.30+.68*hot)+fine*.12);
      float edge=1.-smoothstep(.48,1.,r);
      vec3 col=mix(vec3(.92,.14,.02),vec3(1.,.58,.08),heat);
      col=mix(col,vec3(1.,.96,.72),core*(.55+.45*hot));
      return vec4(col,edge*(.11+.16*hot+.64*heat+.22*core));
    }
    float hexEdge(vec2 p){
      vec2 grid=vec2(1.,1.73205);
      vec2 a=mod(p,grid)-grid*.5, b=mod(p+grid*.5,grid)-grid*.5;
      vec2 d=abs(dot(a,a)<dot(b,b)?a:b);
      return smoothstep(.45,.5,max(d.x,dot(d,vec2(.5,.866025))));
    }
    vec4 field(vec2 p,float r){
      float z=sqrt(max(.0,1.-r*r));
      vec2 q=p*(1.26-.43*z);
      float hex=hexEdge(6.4*q+vec2(0.,t*.13));
      vec3 lightDir=normalize(vec3(-.48+sin(uCam.x*.004)*.18,.72+cos(uCam.y*.004)*.15,.52));
      float sheen=pow(sat(dot(vec3(p,z),lightDir)),13.);
      float arc=1.-smoothstep(.0,.085,abs(r-.955));
      float scan=smoothstep(.76,1.,cos(9.5*q.y+t*2.2));
      float energy=.06+arc*.38+sheen*.48+hex*(.06+.30*(1.-z)+.18*scan);
      vec3 col=mix(vec3(.14,.95,1.),vec3(.72,.88,1.),sheen*.6);
      return vec4(col,energy*(1.-smoothstep(.975,1.,r)));
    }
    vec4 facets(vec2 p,float r,bool amber){
      // Voronoi-like crystal facets whose specular reflection shifts with camera pan.
      vec2 g=p*3.6;
      vec2 cell=floor(g),f=fract(g);
      float best=8.,second=8.;
      vec2 winner=vec2(0.);
      for(int j=-1;j<=1;j++){
        for(int i=-1;i<=1;i++){
          vec2 b=vec2(float(i),float(j));
          vec2 id=cell+b;
          vec2 o=vec2(hash(id),hash(id+17.3));
          vec2 diff=b+o-f;
          float d=dot(diff,diff);
          if(d<best){second=best;best=d;winner=id;}
          else if(d<second){second=d;}
        }
      }
      float ridge=1.-smoothstep(.0,.14,sqrt(second)-sqrt(best));
      float facetAngle=hash(winner)*6.28318;
      vec2 normal2d=vec2(cos(facetAngle),sin(facetAngle));
      // Camera parallax sweeps virtual light across crystal facets as player moves camera.
      float camPhase=dot(normal2d,vec2(cos(uCam.x*.026+t*.35),sin(uCam.y*.031-t*.28)));
      float spec=pow(sat(.5+.5*camPhase),7.);
      float rainbow=sin(facetAngle*2.3+uCam.x*.032-uCam.y*.027+t*.7)*.5+.5;
      float mask=(1.-smoothstep(.35,.98,r))*(.35+.65*(1.-r));
      vec3 c1=amber?vec3(1.,.55,.08):vec3(.05,.88,1.);
      vec3 c2=amber?vec3(1.,.86,.32):vec3(.66,.52,1.);
      vec3 col=mix(c1,c2,rainbow);
      col=mix(col,vec3(1.,1.,.96),spec*.78+ridge*.35);
      float alpha=mask*(spec*.62+ridge*.24);
      return vec4(col,sat(alpha));
    }
    void main(){
      float k=uv.x*5.;
      vec2 p=2.*vec2(fract(k),uv.y)-1.;
      float r=length(p);
      if(r>=1.){gl_FragColor=vec4(0.);return;}
      vec4 col;
      if(k<1.)col=water(p,r);
      else if(k<2.)col=magma(p,r);
      else if(k<3.)col=field(p,r);
      else if(k<4.)col=facets(p,r,false);
      else col=facets(p,r,true);
      gl_FragColor=vec4(col.rgb*col.a,col.a);
    }`;
  function rebuildSize(){
    const target=level>=2?320:224;
    if(layer&&side===target)return;
    side=target;
    if(layer){layer.width=tiles*side;layer.height=side;}
    stamp=-1;
  }
  function init(){
    side=level>=2?320:224;
    layer=document.createElement('canvas');
    layer.width=tiles*side;layer.height=side;
    gl=layer.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,
      depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
    if(!gl)throw Error('WebGL');
    layer.addEventListener('webglcontextlost',event=>{
      event.preventDefault();failed=true;stamp=-1;
    });
    layer.addEventListener('webglcontextrestored',()=>{failed=false;gl=null;stamp=-1;});
    const prog=gl.createProgram();
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const pos=gl.getAttribLocation(prog,'position');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);gl.enableVertexAttribArray(pos);
    uTime=gl.getUniformLocation(prog,'t');
    uCam=gl.getUniformLocation(prog,'uCam');
    gl.disable(gl.DITHER);
  }
  function draw(kind,x,y,rx,ry,intensity=1){
    if(level<=0||failed||intensity<=0)return;
    try{
      if(!gl)init();
      else rebuildSize();
      const fps=level>=2?36:24;
      const frame=Math.floor(elapsed*fps);
      const cx=typeof cam!=='undefined'?cam.x:0, cy=typeof cam!=='undefined'?cam.y:0, cz=typeof cam!=='undefined'?cam.zoom:1;
      const cKey=Math.round(cx*2)*16384+Math.round(cy*2)+Math.round(cz*100)*131072;
      if(stamp!==frame||camStamp!==cKey){
        gl.viewport(0,0,layer.width,layer.height);
        gl.uniform1f(uTime,elapsed%3600);
        gl.uniform2f(uCam,cx*cz,cy*cz);
        gl.drawArrays(gl.TRIANGLES,0,3);
        stamp=frame;camStamp=cKey;
      }
      c.save();
      try{
        c.globalAlpha*=intensity;
        c.globalCompositeOperation='lighter';
        c.drawImage(layer,side*kind,0,side,side,x-rx,y-ry,rx*2,ry*2);
      }finally{c.restore();}
    }catch(error){
      failed=true;console.warn('Шейдеры недоступны',error.message);
    }
  }
  const names=['Графика: низк.','Графика: сред.','Графика: выс.'];
  return {
    draw,
    get level(){return level;},
    get active(){return level>0&&!failed&&stamp>=0;},
    label(){
      if(failed&&level>0)return level===2?'Детали: выс. (2D)':'Детали: сред. (2D)';
      return names[level];
    },
    setLevel(next){
      level=((next%3)+3)%3;
      if(failed&&level>0){failed=false;gl=null;}
      stamp=-1;camStamp=-1;
      try{
        localStorage.setItem(key,String(level));
        localStorage.setItem(legacyKey,level>0?'on':'off');
      }catch(_){}
    },
    toggle(){this.setLevel((level+1)%3);}
  };
})();

// Sixteen relay trees, 625 acceptors each. The lower proposer withdraws
// during prepare, before it can issue 2a. Each cycle is a fresh log slot.
const head = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D S,Q;
uniform vec2 src,screen;
uniform float t,ballot,race;
uniform int mode;
vec4 readAt(ivec2 p){return floor(texelFetch(S,p,0)*255.+.5);}
vec2 polar(float a){return vec2(cos(a),sin(a));}
vec2 hub(int i){
  return i<4 ? .366*polar(.785398+float(i)*1.570796)
             : .77*polar(float(i)*.523599);
}
vec2 h,v;
float trunk,leaf,delay,A,C;
void route(int id,vec2 origin){
  int k=id/625;
  float j=float(id%625);
  h=hub(k);
  float r=sqrt((j+9.)/634.);
  v=h+(k<4?.24:.189)*r*polar(j*2.399963+float(k));
  trunk=.15+.48*length(origin-h)+.16*fract(float(k)*.618)+.21*fract(j*.239);
  leaf=.12+.89*r+.12*fract(j*.371);
  delay=trunk+leaf;
  vec2 q=texelFetch(Q,ivec2(0),0).rg*10.2;
  A=q.x==0.?20.:q.x;
  C=q.y==0.?20.:q.y;
}
`;
const tri = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`;
const step = head+`
out vec4 o;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  if(mode==0){
    route(p.y*100+p.x,src);
    vec4 s=readAt(p);
    // r = promised ballot, g = phase, ba = replies delivered to proposer
    if(s.r!=ballot && s.r!=ballot-race) s=vec4(0);
    if(race>0. && s.r<ballot){
      float d=delay+.48*(length(h-vec2(-.53,.02))-length(h-src));
      if(t+.72>=d) s=vec4(ballot-1.,t+.58>=d?2.:1.,0,0);
    }
    if(t>=delay && ballot>=s.r){
      float age=t-delay;
      if(s.r<ballot) s=vec4(ballot,1,0,0);
      if(s.g==1. && age>=.14) s.g=2.;
      if(s.g==2. && age>=A) s.g=3.;
      if(s.g==3. && age>=C) s.g=4.;
      if(s.g>=2. && age>=delay+.14) s.b=1.;
      if(s.g>=3. && age>=delay+A) s.a=1.;
    }
    o=s/255.;
  }else{
    // One reduction per row, then latch majority timestamps (40 ms ticks).
    vec2 count=vec2(0);
    for(int i=0;i<100;i++){
      vec4 a=readAt(ivec2(i,mode==1?p.x:0));
      count+=mode==1?a.ba:a.rg;
    }
    vec2 q=mode==1?count:texelFetch(Q,ivec2(0),0).rg*255.;
    if(mode==2) for(int i=0;i<2;i++)
      if(q[i]==0. && count[i]>5000.) q[i]=ceil(t*25.);
    o=vec4(q/255.,count/10000.);
  }
}`;
const draw = head+`
out vec2 uv;
flat out vec2 size;
flat out vec4 tint;
flat out float ring;
const vec3 ink=vec3(23,25,21)/255.,
 slate=vec3(74,81,89)/255., red=vec3(224,56,23)/255., gold=vec3(217,122,30)/255.;
void main(){
  int id=gl_InstanceID;
  float z=min(screen.y,screen.x/1.18)*.5;
  float px=max(z/224.,.8);
  vec2 a,b;
  float w=1.;
  ring=0.;
  tint=vec4(slate,.2);
  vec2 old=vec2(-.53,.02);
  if(mode==6){
    a=hub(id);b=old;w=.38;tint.a=.31;
  }else if(mode==0){
    a=hub(id<16?id:id<28?id-12:id-28);
    b=id<16?src:id<28?hub(4+(id-15)%12):hub((id+1)%4);
    w=.39; tint.a=id<16?.65:.36;
  }else if(mode==4){
    a=b=id<16?hub(id):id==16?src:old;
    if(id==17 && (race==0. || t>1.9)) a=b=vec2(4);
    w=id<16?4.1:id==16?20.:7.;
    tint=vec4(id==16?red:ink,1);
    ring=1.;
    if(id==16){
      vec4 q=texelFetch(Q,ivec2(0),0);
      // Clockwise reply gauge, reset for the second majority.
      ring=2.+(q.r==0.?q.b:q.a);
      tint.rgb=q.g>0.?ink:q.r>0.?gold:red;
    }
  }else{
    route(mode==1?id*5:id,src);
    vec4 s=readAt(ivec2(id%100,id/100));
    float ph=s.g;
    bool won=s.r==ballot;
    if(mode==1){
      a=h;b=v; w=.23;tint.a=.21;
    }else if(mode==2){
      a=b=v;
      vec3 c=ph==0.?vec3(.68,.69,.66):ph==1.?slate:ph<3.?gold:ink;
      if(won && race>0. && ph<3. && t-delay<.54) c=red;
      w=ph==0.?.74:ph==4.?.94:.83;
      tint=vec4(c,ph==3.?.72:1.);
    }else{
      // Prepare, promise, accept, accepted, learn. Bundle trunk traffic.
      float u=t;
      bool lower=mode==5;
      vec2 origin=lower?old:src;
      if(lower){route(id,old); u+=.72;}
      bool back=false;
      vec3 c=race>0.&&!lower?red:slate;
      if(u>=C && !lower){u-=C;c=ink;}
      else if(u>=A && !lower){
        u-=A;c=ink;
        if(won && ph>=3. && s.a==0.){u-=delay;back=true;c=gold;}
      }else if((lower?!won:won) && ph==2. && s.b==0.){
        u-=delay+.14; back=true;c=lower?slate:gold;
      }
      if(back) u=delay-u;
      bool mainLink=u<trunk;
      if(u<0. || u>delay || (mainLink && id%125!=0) || (lower && won)){
        gl_Position=vec4(3,3,0,1);return;
      }
      vec2 d=mainLink?h-origin:v-h;
      vec2 p=mainLink?origin+d*(u/trunk):h+d*((u-trunk)/leaf);
      d=d/max(length(d),.001)*(back?-1.:1.)*px/z;
      a=p-d*(mainLink?7.:3.7);b=p;w=mainLink?1.13:.64;
      tint=vec4(c,mainLink?.97:.64);
    }
  }
  vec2 dir=b-a;
  float l=length(dir);
  dir=l>0.?dir/l:vec2(1,0);
  size=vec2(l*z*.5,w*px);
  uv=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*(size.xx*vec2(1,0)+size.y+1.);
  gl_Position=vec4(((a+b)*z+2.*mat2(dir,vec2(-dir.y,dir.x))*uv)/screen,0,1);
}`;
const shade = `#version 300 es
precision highp float;
in vec2 uv;
flat in vec2 size;
flat in vec4 tint;
flat in float ring;
out vec4 o;
void main(){
  float r=length(vec2(max(abs(uv.x)-size.x,0.),uv.y));
  float a=tint.a;
  vec3 c=tint.rgb;
  if(ring>0.){
    float d=r/size.y;
    vec3 paper=vec3(248,248,244)/255.;
    if(ring>=2.){
      float turn=fract(atan(uv.x,uv.y)/6.2831853+1.);
      vec3 gauge=turn<ring-2.?c:vec3(.8,.8,.78);
      c=mix(c,paper,smoothstep(.29,.36,d));
      c=mix(c,gauge,1.-smoothstep(.045,.104,abs(d-.78)));
      if(uv.y<0. && abs(uv.x)<.8 && d>.62) c=vec3(.14);
    }else c=mix(c,paper,smoothstep(.43,.56,d)*(1.-smoothstep(.78,.89,d)));
  }
  if(size.x>0. && size.y>.46){
    a*=.72+.28*clamp(uv.x/size.x,-1.,1.);
    a*=.88+.12*smoothstep(0.,.5,uv.x/size.x);
  }
  o=vec4(c,a*clamp(size.y+.5-r,0.,1.));
}`;

export default {
  id:'paxos-gpu', num:'10', title:'10,000-node Paxos sync',
  equation:'Q₁ ∩ Q₂ ≠ ∅,  |V| = 10,000', darkAperture:false,
  init(g){
    const vao=g.createVertexArray(), programs=[], targets=[];
    function dispose(){
      g.bindVertexArray(null);g.useProgram(null);
      g.deleteVertexArray(vao);
      programs.forEach(p=>g.deleteProgram(p));
      for(const [tex,f] of targets){g.deleteTexture(tex);g.deleteFramebuffer(f)}
    }
    function program(v,f){
      const p=g.createProgram(); programs.push(p);
      for(const [kind,code] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){
        const s=g.createShader(kind);
        g.shaderSource(s,code);g.compileShader(s);g.attachShader(p,s);g.deleteShader(s);
      }
      g.linkProgram(p);
      return g.getProgramParameter(p,g.LINK_STATUS)?p:null;
    }
    const sim=program(tri,step), view=program(draw,shade);
    if(!sim||!view){dispose();return null}
    const F=g.FRAMEBUFFER,T=g.TEXTURE_2D;
    g.activeTexture(g.TEXTURE0);
    function target(w,h){
      const tex=g.createTexture(), f=g.createFramebuffer();
      g.bindTexture(T,tex);g.texStorage2D(T,1,g.RGBA8,w,h);
      g.texParameteri(T,g.TEXTURE_MIN_FILTER,g.NEAREST);
      g.texParameteri(T,g.TEXTURE_MAG_FILTER,g.NEAREST);
      g.bindFramebuffer(F,f);
      g.framebufferTexture2D(F,g.COLOR_ATTACHMENT0,T,tex,0);
      targets.push([tex,f,w,h]);
    }
    target(100,100);target(100,100);target(100,1);target(1,1);target(1,1);
    g.bindFramebuffer(F,null);
    let bank=0, round=0, start=-1.16, x=0,y=0,last=-1;
    return {dispose,render(g,{w,h,time,pointer,reducedMotion}){
      g.bindVertexArray(vao);
      for(const c of [g.DEPTH_TEST,g.CULL_FACE,g.BLEND,g.SCISSOR_TEST,g.STENCIL_TEST,g.RASTERIZER_DISCARD,g.SAMPLE_COVERAGE,g.SAMPLE_ALPHA_TO_COVERAGE,g.DITHER])g.disable(c);
      g.colorMask(true,true,true,true);
      let [u,v]=reducedMotion?[0,0]:pointer;
      u*=.95;v*=.8;
      const move=Math.hypot(u-x,v-y)>.14;
      if(time<last||time-start>9.1+1.55*Math.hypot(x,y)||(move&&time-start>.48)){
        start=time<last?-1.16:time;
        round=(round+1)%125; x=u;y=v;
        g.bindFramebuffer(F,targets[3+bank][1]);
        g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
      }
      last=time;
      const t=time-start,race=round%3==0||Math.hypot(x,y)>.1;
      function bind(unit,i){
        g.activeTexture(g.TEXTURE0+unit);g.bindSampler(unit,null);
        g.bindTexture(T,targets[i][0]);
      }
      function use(p){
        g.useProgram(p);
        const loc=k=>g.getUniformLocation(p,k);
        g.uniform1i(loc('S'),0);g.uniform1i(loc('Q'),1);
        g.uniform2f(loc('src'),x,y);g.uniform2f(loc('screen'),w,h);
        g.uniform1f(loc('ballot'),round*2+2);g.uniform1f(loc('race'),+race);
        g.uniform1f(loc('t'),t);
        return loc('mode');
      }
      let m=use(sim);
      function run(i,s,out){
        bind(0,s);
        const [,f,w,h]=targets[out];
        g.bindFramebuffer(F,f);g.viewport(0,0,w,h);
        g.uniform1i(m,i);g.drawArrays(g.TRIANGLES,0,3);
      }
      bind(1,3+bank);
      run(0,bank,1-bank);run(1,1-bank,2);run(2,2,4-bank);
      bank=1-bank;
      g.bindFramebuffer(F,null);g.drawBuffers([g.BACK]);g.viewport(0,0,w,h);
      g.clearColor(248/255,248/255,244/255,1);g.clear(g.COLOR_BUFFER_BIT);
      g.enable(g.BLEND);g.blendEquation(g.FUNC_ADD);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
      m=use(view);bind(1,3+bank);bind(0,bank);
      function layer(i,n){g.uniform1i(m,i);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,n)}
      if(race&&t<1.9)layer(6,16);
      layer(0,32);layer(1,2000);layer(2,10000);
      if(race&&t<3.6)layer(5,10000);
      layer(3,10000);layer(4,18);
      g.activeTexture(g.TEXTURE0);g.disable(g.BLEND);g.enable(g.DITHER);
    }};
  },
  fallback(c,w,h){
    c.fillStyle='#f8f8f4';c.fillRect(0,0,w,h);
    c.save();c.translate(w/2,h/2);
    const z=Math.min(h,w/1.18)/2;
    c.scale(z,z);
    for(let i=0;i<16;i++){
      const a=i<4?Math.PI*(i+.5)/2:i*Math.PI/6,r=i<4?.366:.77;
      const x=r*Math.cos(a),y=r*Math.sin(a);
      c.strokeStyle='#91928d';c.lineWidth=.004;
      c.beginPath();c.moveTo(0,0);c.lineTo(x,y);c.stroke();
      for(let j=0;j<625;j++){
        const b=j*2.399963,d=(i<4?.24:.189)*Math.sqrt((j+9)/634);
        c.fillStyle=j<230?'#171915':j<360?'#e03817':'#aaa';
        c.fillRect(x+d*Math.cos(b),y+d*Math.sin(b),.007,.007);
      }
    }
    c.restore();
  }
};

// One texture row per neighbourhood. Connect each by a Euclidean spanning
// tree plus local shortcuts, then do the same for the 64 regional routers.
function graph(){
  let seed=127;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const x=[],y=[],edges=[], adj=Array.from({length:4096},()=>[]);
  const dist=(i,j)=>Math.hypot(x[i]-x[j],y[i]-y[j]);
  for(let i=0;i<4096;i+=64){
    let best=-1;
    for(let k=0;k<30;k++){
      const a=rand()*6.283,r=Math.sqrt(rand());
      x[i]=1.04*r*Math.cos(a); y[i]=.82*r*Math.sin(a);
      let d=1;
      for(let j=0;j<i;j+=64)d=Math.min(d,dist(i,j));
      if(d>best){best=d;x[i+1]=x[i];y[i+1]=y[i]}
    }
    x[i]=x[i+1];y[i]=y[i+1];
    const b=rand()*6.28,s=.105+rand()*.092;
    for(let j=1;j<64;j++){
      const a=j*2.4+rand()*.32,r=s*Math.pow((j+rand())/64,.74);
      const u=r*Math.cos(a),v=r*.66*Math.sin(a);
      x[i+j]=x[i]+u*Math.cos(b)-v*Math.sin(b);
      y[i+j]=y[i]+u*Math.sin(b)+v*Math.cos(b);
    }
  }
  // Reserve four ports at each router for the other tier.
  function mesh(base,stride){
    let pairs=[],root=[],deg=[];
    for(let i=base;i<base+64*stride;i+=stride){
      root[i]=i;deg[i]=0;
      for(let j=base;j<i;j+=stride)pairs.push([dist(i,j),i,j]);
    }
    function find(i){return i===root[i]?i:root[i]=find(root[i])}
    function link(i,j){
      adj[i].push(j);adj[j].push(i);edges.push(i,j);
      deg[i]++;deg[j]++;root[find(i)]=find(j);
    }
    pairs.sort((a,b)=>a[0]-b[0]);
    const room=i=>deg[i]<(stride===64||i===base?4:8);
    for(let [,i,j] of pairs)if(room(i)&&room(j)&&find(i)!==find(j))link(i,j);
    for(let [,i,j] of pairs)
      if(room(i)&&room(j)&&deg[i]+deg[j]<(stride===64?6:9)&&!adj[i].includes(j))link(i,j);
  }
  mesh(0,64);
  for(let i=0;i<4096;i+=64)mesh(i,1);
  return {x,y,edges,adj,dist};
}
const header=`#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp sampler2D;
uniform sampler2D state;
uniform usampler2D pos,neighbours,hop;
uniform int sink;
ivec2 at(int i){return ivec2(i%64,i/64);}
vec2 point(int i){return vec2(texelFetch(pos,at(i),0).rg)/25000.-1.3;}
float heat(int i){
  vec2 rg=texelFetch(state,at(i),0).rg;
  return (rg.r*256.+rg.g)/257.;
}
ivec3 unpackHop(ivec2 p){
  ivec4 s=ivec4(texelFetch(state,p,0)*255.+.5);
  return ivec3(s.r+256*(s.b%16),s.g+256*(s.b/16),s.a);
}`;
const tri=`#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`;
const step=header+`
uniform int tick;
out vec4 o;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int i=p.y*64+p.x;
  if(i<4096){
    // Fixed point u, dt=0.12 < 1/max degree. Missing ports loop to self.
    float u=heat(i),lap=0.;
    for(int j=0;j<2;j++){
      uvec4 ids=texelFetch(neighbours,ivec2(2*p.x+j,p.y),0);
      for(int k=0;k<4;k++) lap+=u-heat(int(ids[k]));
    }
    // Dirichlet injection at the sink and ground distant routers.
    float n=i==sink?1.:i%64==0 && distance(point(i),point(sink))>.92?0.:u-.12*lap;
    float q=floor(n*65535.+.5);
    o=vec4(floor(q/256.),mod(q,256.),0,255)/255.;
  }else{
    // Two 12-bit endpoints + 8-bit edge progress. Finish the current hop
    // on a route change, then consult the new forwarding table.
    ivec3 s=unpackHop(p);
    int a=s.x,b=s.y;
    float f=float(s.z)/255.;
    f+=(i>=4544?.0038:.0024)/max(.007,distance(point(a),point(b)));
    if(tick==0 || f>=1.){
      a=b;
      if(tick==0 || a==sink) a=(i*2539+tick*701)%4096;
      if(a==sink) a++;
      b=int(texelFetch(hop,at(a),0).r);
      f=tick==0?fract(float(i)*.618):0.;
    }
    o=vec4(a%256,b%256,a/256+16*(b/256),int(f*255.+.5))/255.;
  }
}`;
const draw=header+`
layout(location=0) in uvec2 edge;
uniform vec2 screen;
uniform int mode;
out vec2 uv;
flat out vec2 size;
flat out vec4 tint;
const vec3 ink=vec3(23,25,21)/255.,slate=vec3(74,81,89)/255.,
 red=vec3(224,56,23)/255., gold=vec3(217,122,30)/255.;
void main(){
  int i=gl_InstanceID;
  float z=min(screen.y,screen.x/1.22)*.5;
  float px=max(.75,z/230.);
  vec2 a,b;
  float w;
  if(mode==0){
    int j=int(edge.x),k=int(edge.y);
    a=point(j);b=point(k);
    bool trunk=(j%64+k%64)==0;
    bool used=int(texelFetch(hop,at(j),0).r)==k||int(texelFetch(hop,at(k),0).r)==j;
    w=trunk?(used?1.25:.63):.36;
    tint=vec4(slate,trunk?(used?.65:.49):.28);
  }else if(mode==1){
    a=b=point(i);
    float u=pow(heat(i),.34);
    w=.72+1.01*u;
    tint=vec4(mix(slate,gold,smoothstep(.09,.52,u)),.74+.26*u);
  }else if(mode==2 || mode==4){
    ivec3 s=unpackHop(at(4096+i));
    a=point(s.x);b=point(s.y);
    vec2 d=b-a;
    float l=max(.0001,length(d));
    d/=l;
    float f=float(s.z)/255.;
    bool fast=i>=448;
    vec2 side=vec2(-d.y,d.x)*(float(i%7)-3.)*min(l*.022,px/z*.79);
    b=mix(a,b,f)+side;
    a=b-d*min(l*.72,(fast?8.:4.7)*px/z);
    w=fast?1.13:.77;
    tint=vec4(fast?red:ink,fast?1.:.79);
    if(mode==4){
      // Overlapping arrivals accumulate a soft halo at busy routers.
      a=b=point(s.y);w=16.;
      tint=vec4(gold,s.y%64==0?.048*f:0.);
    }
  }else{
    i*=64;
    a=b=point(i);
    float u=pow(heat(i),.32);
    tint=vec4(i==sink?red:mix(ink,red,u),1);
    w=i==sink?16.:5.6+5.*u;
  }
  vec2 dir=b-a;
  float l=length(dir);
  dir=l>0.?dir/l:vec2(1,0);
  size=vec2(l*z*.5,w*px);
  uv=(vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.)*(vec2(size.x,0)+size.y+1.);
  gl_Position=vec4(((a+b)*z+2.*mat2(dir,vec2(-dir.y,dir.x))*uv)/screen,0,1);
}`;
const shade=`#version 300 es
precision highp float;precision highp int;
in vec2 uv;
flat in vec2 size;
flat in vec4 tint;
uniform int mode;
out vec4 o;
void main(){
  float r=length(vec2(max(abs(uv.x)-size.x,0.),uv.y));
  float a=tint.a;
  vec3 c=tint.rgb;
  if(mode==3){
    float d=r/size.y;
    c=mix(c,vec3(248,248,244)/255.,smoothstep(.22,.32,d)*(1.-smoothstep(.43,.55,d)));
    a*=1.-.89*smoothstep(.55,.72,d);
  }
  if(mode==4) a*=1.-smoothstep(.1,1.,r/size.y);
  if(mode==2) a*=.8+.2*uv.x/max(.1,size.x);
  o=vec4(c,a*clamp(size.y+.5-r,0.,1.));
}`;

export default {
  id:'graph-routing',num:'11',title:'Graph Laplacian & routing',
  equation:'∂u/∂t = −L u,  L = D − A',darkAperture:false,
  init(g){
    const vao=g.createVertexArray(), programs=[], targets=[], links=g.createBuffer();
    function dispose(){
      g.bindVertexArray(null);g.useProgram(null);
      g.deleteVertexArray(vao);g.deleteBuffer(links);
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
    const {x,y,edges,adj,dist}=graph(), N=4096;
    const coords=new Uint16Array(N*2),ports=new Uint16Array(N*8),next=new Uint16Array(N);
    for(let i=0;i<N;i++){
      coords.set([(x[i]+1.3)*25000,(y[i]+1.3)*25000],2*i);
      ports.fill(i,8*i,8*i+8);ports.set(adj[i],8*i);
    }
    g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,links);
    g.bufferData(g.ARRAY_BUFFER,new Uint16Array(edges),g.STATIC_DRAW);
    g.vertexAttribIPointer(0,2,g.UNSIGNED_SHORT,0,0);
    g.vertexAttribDivisor(0,1);g.enableVertexAttribArray(0);
    g.bindBuffer(g.ARRAY_BUFFER,null);
    const bind=(n,i)=>{
      g.activeTexture(g.TEXTURE0+n);g.bindSampler(n,null);
      g.bindTexture(T,targets[i][0]);
    };
    function texture(format,w,h,data,type){
      const tex=g.createTexture(), f=data?null:g.createFramebuffer();
      targets.push([tex,f]);bind(0,targets.length-1);
      g.texStorage2D(T,1,format,w,h);
      g.texParameteri(T,g.TEXTURE_MIN_FILTER,g.NEAREST);
      g.texParameteri(T,g.TEXTURE_MAG_FILTER,g.NEAREST);
      if(f){
        g.bindFramebuffer(F,f);
        g.framebufferTexture2D(F,g.COLOR_ATTACHMENT0,T,tex,0);
      }else g.texSubImage2D(T,0,0,0,w,h,type,g.UNSIGNED_SHORT,data);
    }
    function unpack(){
      g.bindBuffer(g.PIXEL_UNPACK_BUFFER,null);
      for(const i of [g.UNPACK_ROW_LENGTH,g.UNPACK_SKIP_ROWS,g.UNPACK_SKIP_PIXELS,
        g.UNPACK_FLIP_Y_WEBGL,g.UNPACK_PREMULTIPLY_ALPHA_WEBGL])g.pixelStorei(i,0);
    }
    unpack();
    texture(g.RGBA8,64,72);texture(g.RGBA8,64,72);
    texture(g.RG16UI,64,64,coords,g.RG_INTEGER);
    texture(g.RGBA16UI,128,64,ports,g.RGBA_INTEGER);
    texture(g.R16UI,64,64,next,g.RED_INTEGER);
    g.bindFramebuffer(F,null);
    let sink=-1,tick=0,bank=0,last=-1;
    // Label-correcting shortest paths, only when the destination changes.
    function route(root){
      sink=root;
      const cost=new Float64Array(N).fill(Infinity),queue=[sink];
      cost[sink]=0;next[sink]=sink;
      for(const i of queue)for(const j of adj[i]){
        const d=cost[i]+dist(i,j);
        if(d<cost[j]){cost[j]=d;next[j]=i;queue.push(j)}
      }
      unpack();bind(3,4);
      g.texSubImage2D(T,0,0,0,64,64,g.RED_INTEGER,g.UNSIGNED_SHORT,next);
    }
    return {dispose,render(g,{w,h,time,pointer,reducedMotion}){
      g.bindVertexArray(vao);
      for(const c of [g.DEPTH_TEST,g.CULL_FACE,g.BLEND,g.SCISSOR_TEST,g.STENCIL_TEST,g.RASTERIZER_DISCARD,g.SAMPLE_COVERAGE,g.SAMPLE_ALPHA_TO_COVERAGE,g.DITHER])g.disable(c);
      g.colorMask(true,true,true,true);
      let [u,v]=pointer;
      if(reducedMotion || Math.hypot(u,v)<.03){u=.52*Math.cos(time*.38);v=.46*Math.sin(time*.49)}
      let best=Infinity,root=0;
      for(let i=0;i<N;i+=64){
        const d=Math.hypot(x[i]-u*1.22,y[i]-v);
        if(d<best){best=d;root=i}
      }
      if(sink!==root)route(root);
      bind(1,2);bind(2,3);bind(3,4);
      function use(p){
        g.useProgram(p);
        const loc=k=>g.getUniformLocation(p,k);
        ['state','pos','neighbours','hop'].forEach((k,i)=>g.uniform1i(loc(k),i));
        g.uniform1i(loc('sink'),sink);g.uniform2f(loc('screen'),w,h);
        return loc;
      }
      const loc=use(sim),clock=loc('tick');
      g.viewport(0,0,64,72);
      const steps=last<0?48:Math.min(10,Math.max(0,Math.floor(time*120)-Math.floor(last*120)));
      last=time;
      for(let j=0;j<steps;j++){
        bind(0,bank);bank=1-bank;
        g.bindFramebuffer(F,targets[bank][1]);
        g.uniform1i(clock,tick++);g.drawArrays(g.TRIANGLES,0,3);
      }
      g.bindFramebuffer(F,null);g.drawBuffers([g.BACK]);g.viewport(0,0,w,h);
      g.clearColor(248/255,248/255,244/255,1);g.clear(g.COLOR_BUFFER_BIT);
      g.enable(g.BLEND);g.blendEquation(g.FUNC_ADD);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
      const mode=use(view)('mode');bind(0,bank);
      function layer(i,n){g.uniform1i(mode,i);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,n)}
      layer(4,512);layer(0,edges.length/2);layer(1,N);layer(2,512);layer(3,64);
      g.activeTexture(g.TEXTURE0);g.disable(g.BLEND);g.enable(g.DITHER);
    }};
  },
  fallback(c,w,h){
    const {x,y,edges}=graph(),z=Math.min(h,w/1.22)/2;
    c.fillStyle='#f8f8f4';c.fillRect(0,0,w,h);
    c.save();c.translate(w/2,h/2);c.scale(z,-z);
    for(let i=0;i<edges.length;i+=2){
      const j=edges[i],k=edges[i+1];
      c.strokeStyle=j%64+k%64?'#c7cac6':'#4a5159';c.lineWidth=.003;
      c.beginPath();c.moveTo(x[j],y[j]);c.lineTo(x[k],y[k]);c.stroke();
    }
    for(let i=0;i<x.length;i++){
      c.fillStyle=i%64?'#4a5159':'#da3519';
      c.beginPath();c.arc(x[i],y[i],i%64?.004:.016,0,7);c.fill();
    }
    c.restore();
  }
};

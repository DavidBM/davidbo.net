const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size, pointer;
uniform float time, dpi;
out vec4 color;
const vec3 paper=vec3(248,248,244)/255., ink=vec3(.09,.10,.08);
const vec3 red=vec3(.855,.208,.098), steel=vec3(.16,.23,.28);
vec3 ro,rd,col,right,up,eye;
float scale;
vec2 pixel;
float beta,gamma;

float line(float f,float width){
  return 1.-smoothstep(width*dpi-.6,width*dpi+.6,abs(f)/max(fwidth(f),1e-6));
}
float grid(float f,float width) {
  float w=max(fwidth(f),1e-6);
  float d=abs(fract(f+.5)-.5)/w;
  return (1.-smoothstep(width*dpi-.6,width*dpi+.6,d))*(1.-smoothstep(.25,.7,w));
}
float inside(float f) { return 1.-smoothstep(-.6,.6,f/max(fwidth(f),1e-6)); }
void paint(vec3 c,float a) { col=mix(col,c,clamp(a,0.,1.)); }

// Store events as (x,ct,y). Transform only the measuring frame.
vec3 prime(vec3 p) {
  return vec3(gamma*(p.xy-beta*p.yx),p.z);
}
float metric(vec3 a,vec3 b) { return dot(a,b*vec3(1,-1,1)); }

// The view rays are spacelike. Roots therefore nest in decreasing |t - midpoint|
// from the outer null cone to the innermost constant-proper-time shell.
void shell(float tau,float side) {
  float a=max(.02,metric(rd,rd)), b=metric(rd,ro), c=metric(ro,ro)+tau*tau;
  float disc=b*b-a*c;
  vec3 p=ro+rd*((-b+side*sqrt(max(0.,disc)))/a);
  float t=abs(p.y);
  float mask=inside(-disc)*inside(t-1.);
  vec3 n=normalize(p*vec3(1,-1,1));
  float mu=abs(dot(n,rd));
  float F=.045+.955*pow(1.-min(1.,mu),5.);
  vec3 R=reflect(rd,n);
  float gleam=pow(max(0.,1.-abs(R.x+.37)),12.)+.6*pow(abs(R.z),24.);
  float key=dot(n,vec3(-.6,.48,.64));
  vec3 q=prime(p);
  vec3 c0=mix(vec3(.045,.075,.10),vec3(.82,.90,.93),.42+.58*key);
  c0+=gleam*.58;
  float silhouette=line(disc,.62)*step(t,1.1);
  if(tau==0.){
    float spokes=grid(atan(p.z,p.x)*3.81972,.36);
    float hoops=grid(t*8.,.38);
    paint(c0,mask*(.21+.62*F+.24*gleam));
    paint(steel,mask*(.16*spokes+.26*hoops));
    paint(ink,silhouette*inside(t-1.)*.86);
  }else{
    float net=max(grid(q.x*6.,.41),grid(q.z*6.,.41));
    paint(c0,mask*(.71+.28*F));
    paint(mix(steel,paper,step(0.,side)),mask*net*.43);
    paint(ink,silhouette*inside(t-1.)*.54);
  }
}
// Physical cut at ct = +/-1. The boundary circles do not participate in the boost.
void lip(float h) {
  vec3 p=ro+rd*((h-ro.y)/rd.y);
  float r=length(p.xz);
  float valid=step(r,1.3)*step(rd.y,0.);
  float front=smoothstep(-.35,.35,dot(p.xz,normalize(ro.xz)));
  paint(steel,valid*(line(r-sqrt(1.-.76*.76),.5)+line(r-sqrt(1.-.42*.42),.45))*(.35+.45*front));
  paint(red,valid*line(r-1.,1.13)*(.65+.35*front));
  paint(red,valid*line(r-1.,2.5)*.11);
}
void plane() {
  // Intersect the ray with ct'=0 and draw the moving observer's spatial grid.
  vec3 o=prime(ro),d=prime(rd);
  float k=-o.y/(abs(d.y)<.00001?.00001:d.y);
  vec3 p=ro+k*rd,q=o+k*d;
  float r=length(p.xz);
  float mask=inside(r-1.38)*step(0.,k)*step(r,1.6);
  paint(vec3(.62,.69,.69),mask*.17);
  paint(steel,mask*.23*max(grid(q.x*6.,.38),grid(q.z*6.,.38)));
  paint(steel,mask*line(q.x,.65));
  paint(red,mask*line(q.z,.93));
  paint(steel,line(r-1.38,.57)*.68*step(0.,k)*step(r,1.6));
}
// Project the moving clock separately, so the pulse is round even at high rapidity.
void eventMark(float t,float radius,float opacity) {
  vec3 event=vec3(beta*t,t,0.);
  vec2 center=scale*vec2(dot(event,right),dot(event,up))*7./(7.-dot(event,eye));
  float d=length(pixel-center)/dpi;
  float edge=.65/dpi;
  paint(red,opacity*.34*exp(-d*d/(radius*radius*3.)));
  paint(red,opacity*(1.-smoothstep(radius-edge,radius+edge,d)));
  paint(paper,opacity*(1.-smoothstep(.46*radius-edge,.46*radius+edge,d)));
}
void frame() {
  // y=0 section through the two frames and the null generators.
  vec3 p=ro-rd*(ro.z/rd.z),q=prime(p);
  float t=abs(p.y),x=abs(p.x);
  float box=inside(t-1.02)*inside(x-1.33);
  paint(steel,box*.42*line(x-t,.5));
  paint(ink,box*.74*max(line(p.x,.58),line(p.y,.49)));
  paint(ink,box*grid(p.y*10.,.5)*inside(x-.027));
  float lattice=grid(q.x*3.,.44)+grid(q.y*3.,.44);
  paint(steel,box*.15*lattice*(1.-smoothstep(.56,1.28,x))*(1.-smoothstep(.84,1.,t)));
  paint(red,box*line(q.x,1.13));
  paint(red,box*max(grid(q.y*6.,.74)*inside(abs(q.x)-.04),
                    grid(q.x*6.,.74)*inside(abs(q.y)-.04)));
  // The clock meets each proper-time sheet at ct = +/- gamma*tau.
  for(int i=0;i<4;i++){
    float t=(i<2?.42:.76)*gamma*(i%2==0?1.:-1.);
    eventMark(t,3.,1.-smoothstep(.98,1.02,abs(t)));
  }
  float pulse=fract(time*.32+.36)*2.-1.;
  eventMark(pulse,4.,1.-smoothstep(.91,1.,abs(pulse)));
  eventMark(0.,5.,1.);
}
void main(){
  beta=.779*tanh(2.2*pointer.x+.5*sin(.47*time+.92));
  gamma=inversesqrt(1.-beta*beta);
  float e=.395+.115*pointer.y;
  right=vec3(.97437,0.,-.224951);
  eye=vec3(.224951*cos(e),sin(e),.97437*cos(e));
  up=cross(eye,right);
  ro=eye*7.;
  scale=min(size.y,size.x*.89)/(2.70+.96*e);
  pixel=gl_FragCoord.xy-.5*size-vec2(0.,.018*scale);
  vec2 s=pixel/scale;
  rd=normalize(s.x*right+s.y*up-ro);
  col=paper;
  shell(0.,1.);
  shell(.42,1.);
  shell(.76,1.);
  shell(.76,-1.);
  shell(.42,-1.);
  shell(0.,-1.);
  lip(1.);
  lip(-1.);
  plane();
  frame();
  color=vec4(col,1.);
}`;

export default {
  id: 'lorentz-cone',
  num: '07',
  title: 'Lorentz spacetime boost',
  equation: 'ds² = −c²dt² + dx² + dy²,  γ = (1−β²)^(-1/2)',
  darkAperture: false,
  init(gl) {
    const program = gl.createProgram();
    try {
      for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    }
    const vao = gl.createVertexArray();
    const [size, pointer, time, dpi] = ['size','pointer','time','dpi'].map(name => gl.getUniformLocation(program,name));
    return {
      render(gl, state) {
        const {w,h} = state;
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.drawBuffers([gl.BACK]);
        gl.viewport(0,0,w,h);
        for (const flag of [gl.CULL_FACE,gl.DEPTH_TEST,gl.BLEND,gl.SCISSOR_TEST,gl.STENCIL_TEST,
          gl.RASTERIZER_DISCARD,gl.SAMPLE_COVERAGE,gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(flag);
        gl.colorMask(true,true,true,true);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        gl.uniform2f(size,w,h);
        gl.uniform2fv(pointer,state.pointer);
        gl.uniform1f(time,state.time);
        gl.uniform1f(dpi,Math.max(1,Math.min(state.dpr,w/440)));
        gl.drawArrays(gl.TRIANGLES,0,3);
      },
      dispose(gl) {
        gl.useProgram(null);
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
      }
    };
  },
  fallback(ctx,w,h) {
    ctx.fillStyle='#f8f8f4';
    ctx.fillRect(0,0,w,h);
    const r=Math.min(w,h)*.34;
    for (const sign of [-1,1]) {
      const y=h/2+r*sign;
      ctx.beginPath();
      ctx.moveTo(w/2-r,y);
      ctx.lineTo(w/2,h/2);
      ctx.lineTo(w/2+r,y);
      ctx.fillStyle='#cad0d2';
      ctx.fill();
      ctx.strokeStyle='#171915';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(w/2,y,r,r*.26,0,0,Math.PI*2);
      ctx.fillStyle='#f8f8f4';
      ctx.fill();
      ctx.strokeStyle='#da3519';
      ctx.stroke();
    }
  }
};

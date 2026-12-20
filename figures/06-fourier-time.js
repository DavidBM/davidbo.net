// A swept strip and a drawing instrument, both sampled from the same series.
const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 size, orbit;
uniform float scale, phase, dpi;
uniform int kind, steps;
out vec2 uv;
out vec3 normal, view;
out vec4 tint;
const float TAU = 6.2831853;
const vec3 ink = vec3(.09,.10,.08), red = vec3(.86,.20,.08);
const float freq[6] = float[6](1.,-3.,5.,-7.,9.,-11.);
const float r[6] = float[6](.84,.19,.135,.036,.029,.016);
vec2 unit(float a) { return vec2(cos(a),sin(a)); }
vec2 z(float t,int n) {
  vec2 p=vec2(0.);
  for(int i=0;i<6;++i) if(i<n)
    p+=r[i]*unit(freq[i]*t + float(i%2)*.5-.25+float(i/3)*3.12-.205);
  return p;
}
// x,y span the complex plane. Depth increases into the page.
vec3 camera(vec3 p) {
  p.z-=1.8;
  vec2 a=unit(orbit.x), b=unit(orbit.y);
  p.xz=mat2(a.x,-a.y,a.y,a.x)*p.xz;
  p.xy=mat2(b.x,b.y,-b.y,b.x)*p.xy;
  p.z+=8.;
  return p;
}
vec2 screen(vec3 p) { return (p.xy*(8./p.z)+unit(orbit.y)*.21*sin(2.*orbit.x))*scale; }
vec3 sampleLine(int j,float s) {
  if(kind==1) return vec3(unit(TAU*s)*1.27,float(j)*.6);
  if(kind==2) return vec3(0.,0.,mix(-.28,4.05,s));
  if(kind==3) return vec3(0.,(s-.5)*(j%8==0?.15:.055),.075*float(j));
  if(kind==4) return vec3(unit(float(j)*TAU*.25)*1.4*s,0.);
  if(kind==5) return vec3(z(TAU*s,6),0.);
  if(kind==6) return vec3(z(phase,j)+r[j]*unit(TAU*s),0.);
  return vec3(mix(z(phase,j),z(phase,j+1),s),0.);
}
void main(){
  int j=gl_InstanceID;
  float s=float(gl_VertexID/2)/float(steps);
  float v=float(gl_VertexID%2)*2.-1.;
  uv=vec2(s,v);
  normal=view=vec3(0.);
  tint=vec4(ink,1.);
  vec3 p;
  vec2 delta=vec2(0.);
  if(kind==0){
    float a=phase-TAU*3.*s;
    vec2 f=z(a,6);
    vec3 tangent=vec3(z(a-.001,6)-z(a+.001,6),.002*3.6/(3.*TAU));
    vec3 across=vec3(.08*f,.168)*smoothstep(0.,.055,s);
    p=camera(vec3(f,3.6*s)+v*across);
    vec3 n=normalize(cross(tangent,vec3(.08*f,.168)));
    normal=camera(n)-camera(vec3(0.));
    view=-p;
  } else if(kind<8){
    p=camera(sampleLine(j,s));
    vec3 b=camera(sampleLine(j,s+.0002));
    vec3 c=camera(sampleLine(j,s-.0002));
    vec2 d=screen(b)-screen(c);
    float width=.45;
    if(kind==1) tint.a=j==0?.36:.15;
    if(kind==2 || kind==3) tint.a=.54;
    if(kind==4) tint.a=.22;
    if(kind==5){ tint=vec4(red,.96); width=1.; }
    if(kind==6){ tint.a=.65; width=.53; }
    if(kind==7) width=1.13;
    float w=width*dpi;
    delta=(vec2(-d.y,d.x)/max(1e-7,length(d)))*v*(w+.8);
    uv=vec2(w,v*(w+.8));
  } else {
    p=camera(vec3(z(phase,j),0.));
    uv=vec2(s*2.-1.,v);
    delta=uv*dpi*(j==6?16.:4.);
    tint.a=j==6?0.:1.;
  }
  float depth=kind>=4?.02*float(9-kind):p.z/16.;
  gl_Position=vec4(2.*(screen(p)+delta)/size,depth,1.)*p.z;
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform int kind;
in vec2 uv;
in vec3 normal,view;
in vec4 tint;
out vec4 color;
const vec3 paper=vec3(248,248,244)/255., red=vec3(.87,.205,.075);
float stroke(float d,float r){
  float a=max(.0001,fwidth(d)*.55);
  return 1.-smoothstep(r-a,r+a,abs(d));
}
void main(){
  float v=uv.y;
  if(kind==0){
    vec3 V=normalize(view), N=normalize(normal);
    // Slight crown across the width catches a narrow studio reflection.
    N=normalize(N+v*.23*vec3(.3,.6,.7));
    float facing=dot(N,V);
    N*=sign(facing);
    float key=dot(N,normalize(vec3(-.35,.86,-.37)));
    float glint=pow(max(0.,dot(reflect(-V,N),normalize(vec3(.24,.92,-.30)))),16.);
    vec3 base=mix(vec3(.085,.13,.16),vec3(.72,.79,.8),.52+.46*key);
    if(facing<0.) base*=vec3(.49,.55,.59);
    base+=.39*glint+.13*pow(max(0.,1.-abs(facing)),4.);
    float tick=uv.x*144.;
    base+=.13*stroke(fract(tick+.5)-.5,.017)*(1.-smoothstep(.2,.6,fwidth(tick)));
    base+=.26*stroke(v-.72,.016)+.12*stroke(v+.68,.012);
    base=mix(base,red*(.85+.32*key),stroke(v+.88,.085));
    base=mix(base,vec3(.1,.135,.15),.68*stroke(abs(v)-.97,.037));
    color=vec4(mix(base,paper,.04+.84*pow(uv.x,1.7)),stroke(v,1.));
  } else if(kind==8){
    float d=length(uv);
    if(tint.a==0.){
      vec3 c=mix(red,vec3(1.,.95,.77),stroke(d,.112));
      color=vec4(c,max(stroke(d,.35),.55*exp(-4.*d*d)));
    } else color=vec4(mix(tint.rgb,paper,stroke(d,.39)),stroke(d,.88));
  } else color=vec4(tint.rgb,tint.a*stroke(v,uv.x));
  if(color.a<.005) discard;
}`;

export default {
  id: 'fourier-time',
  num: '06',
  title: 'Fourier series in time',
  equation: 'z(t) = Σ cₖ e^(i ωₖ t)',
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
    // The shared canvas has no MSAA. Resolve the fine silhouette locally.
    const {antialias, alpha} = gl.getContextAttributes();
    const target = antialias ? null : gl.createFramebuffer();
    const rgba = gl.createRenderbuffer(), depth = gl.createRenderbuffer();
    let width, height;
    const loc = name => gl.getUniformLocation(program, name);
    const [size, orbit, scale, phase, dpi, kind, steps] =
      'size orbit scale phase dpi kind steps'.split(' ').map(loc);
    return {
      render(gl, {w,h,dpr,time,pointer}) {
        gl.bindFramebuffer(gl.FRAMEBUFFER,target);
        if (target && (w!==width || h!==height)) {
          width=w;
          height=h;
          for (const [buffer,format,slot] of [[rgba,alpha ? gl.RGBA8 : gl.RGB8,gl.COLOR_ATTACHMENT0],
            [depth,gl.DEPTH_COMPONENT16,gl.DEPTH_ATTACHMENT]]) {
            gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
            gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,format,w,h);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
          }
          gl.bindRenderbuffer(gl.RENDERBUFFER,null);
        }
        if (!target) gl.drawBuffers([gl.BACK]);
        gl.viewport(0,0,w,h);
        for (const flag of [gl.CULL_FACE,gl.SCISSOR_TEST,gl.STENCIL_TEST,gl.RASTERIZER_DISCARD,
          gl.POLYGON_OFFSET_FILL,gl.SAMPLE_COVERAGE,gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(flag);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthRange(0,1);
        gl.depthMask(true);
        gl.colorMask(true,true,true,true);
        gl.clearDepth(1);
        gl.clearColor(248/255,248/255,244/255,1);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        const [x,y] = pointer;
        const a = .81 + .785*x - .025*x*x, b = .36 + .53*y;
        gl.uniform2f(size,w,h);
        gl.uniform2f(orbit,a,b);
        gl.uniform1f(scale,Math.min(w/(3.8+1.62*Math.sin(a)),h/(3.8+1.95*Math.abs(Math.sin(b)*Math.sin(a)))));
        gl.uniform1f(phase,(time*.68+2.77)%(2*Math.PI));
        gl.uniform1f(dpi,Math.max(1,Math.min(dpr,w/440)));
        function strip(k,n,count=1) {
          gl.uniform1i(kind,k);
          gl.uniform1i(steps,n);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(n+1),count);
        }
        gl.depthMask(false);
        strip(1,176,7);
        strip(2,1);
        strip(3,1,53);
        gl.depthMask(true);
        strip(0,1536);
        strip(4,1,4);
        strip(5,576);
        strip(6,144,6);
        strip(7,1,6);
        strip(8,1,7);
        if (!target) return;
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
        gl.drawBuffers([gl.BACK]);
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
      },
      dispose(gl) {
        gl.useProgram(null);
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
        gl.deleteFramebuffer(target);
        gl.deleteRenderbuffer(rgba);
        gl.deleteRenderbuffer(depth);
      }
    };
  },
  fallback(ctx,w,h) {
    ctx.fillStyle='#f8f8f4';
    ctx.fillRect(0,0,w,h);
    const s=Math.min(w/4.65,h/3.44);
    const project=(x,y,z=0)=>[w/2+s*(.68*x+.73*(z-1.8)),h/2-s*(y+.3*(z-1.8))];
    function trace(t,draw) {
      let x=0,y=0;
      const freq=[1,-3,5,-7,9,-11];
      [.84,.19,.135,.036,.029,.016].forEach((r,i)=>{
        const a=freq[i]*t+i%2*.5-.455+Math.floor(i/3)*3.12;
        if(draw) {
          ctx.beginPath();
          ctx.ellipse(...project(x,y),s*r*.68,s*r,0,0,Math.PI*2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(...project(x,y));
        }
        x+=r*Math.cos(a);
        y+=r*Math.sin(a);
        if(draw) {
          ctx.lineTo(...project(x,y));
          ctx.stroke();
        }
      });
      return [x,y];
    }
    for(let j=0;j<2;j++) {
      ctx.beginPath();
      for(let i=0;i<=(j?320:960);i++)
        ctx.lineTo(...project(...trace(2.77-i*Math.PI/160),j?0:3.6*i/960));
      ctx.strokeStyle=j?'#da3519':'#556671';
      ctx.lineWidth=j?2:.105*s;
      ctx.stroke();
    }
    ctx.strokeStyle='#171915';
    ctx.lineWidth=1;
    const tip=trace(2.77,true);
    ctx.fillStyle='#da3519';
    ctx.beginPath();
    ctx.arc(...project(...tip),4,0,Math.PI*2);
    ctx.fill();
  }
};

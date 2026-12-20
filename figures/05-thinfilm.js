const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.*p - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
out vec4 color;

uniform vec2 pointer;
uniform float time;
const float pi=3.14159265;
const float n=1.38;

// CIE 1931 2° matching functions × D65, XYZ to linear sRGB.
// 400–700 nm in 20 nm steps, normalized to a neutral perfect reflector.
const vec3 weights[16]=vec3[](
 vec3(.001841,-.001618,.011225),
 vec3(.018714,-.017000,.120566),
 vec3(.043443,-.044125,.365522),
 vec3(.003926,-.022337,.390135),
 vec3(-.066809,.044390,.181540),
 vec3(-.125646,.127052,.045438),
 vec3(-.180808,.253232,-.011501),
 vec3(-.104252,.298893,-.030694),
 vec3(.073664,.244845,-.031039),
 vec3(.291334,.135247,-.022369),
 vec3(.414814,.026382,-.011582),
 vec3(.356990,-.018833,-.004916),
 vec3(.184512,-.016783,-.001682),
 vec3(.065898,-.006901,-.000490),
 vec3(.018307,-.001994,-.000127),
 vec3(.004073,-.000450,-.000027));

float sq(float x){return x*x;}
float bell(float x,float w){return exp(-sq(x/w));}
float spot(vec2 p){return exp(-dot(p,p));}

// Air / suspended dielectric film / air, above a smoked glass backing.
// Airy series for each polarization, with one phase reversal in reflection.
vec3 airy(float d,float ci) {
  float ct=sqrt(1.-(1.-ci*ci)/(n*n));
  vec2 R=vec2(sq((ci-n*ct)/(ci+n*ct)),sq((ct-n*ci)/(ct+n*ci)));
  vec2 F=4.*R/((1.-R)*(1.-R));
  float path=2.*n*d*ct;
  vec3 rgb=vec3(0);
  for(int i=0;i<16;i++){
    float lambda=400.+20.*float(i);
    float phase=2.*pi*(path/lambda+.5);
    vec2 f=F*(.5+.5*cos(phase));
    vec2 power=f/(1.+f);
    rgb+=weights[i]*(power.x+power.y)*.5;
  }
  return rgb;
}

// A spherical cap with a pinned, slowly oscillating thickness field (nm).
float film(vec2 p) {
  float t=.37*time;
  float r2=dot(p,p);
  float s=sin(t), c=cos(.73*t);
  vec2 u=p+vec2(.17,-.08)+.12*pointer;
  u+=.149*vec2(sin(3.*p.y+t),cos(3.*p.x-t*.78));
  float a=3.3*dot(u,u)+.65*s;
  vec2 v=mat2(cos(a),sin(a),-sin(a),cos(a))*u;
  float wave=141.*sin(4.2*v.x+1.6*v.y+.97*c)+67.*cos(6.*v.y-.68*t);
  float ripple=65.*spot((p-.65*pointer)/.37)*sin(8.*length(p-.65*pointer)+t);
  float h=202.+1040.*r2+(1.-r2)*(1.32*wave+ripple+48.*s+170.*p.y);
  return .5*(h+sqrt(h*h+3500.))+12.;
}

vec3 surface(vec2 p,vec2 slope,float z,float px,float r) {
  // Orthographic intersection with the sphere centered behind the rim.
  float h=1.3;
  vec2 q=p+h*slope;
  float depth=sqrt(max(.0001,1.+h*h-dot(q,q)));
  vec3 normal=vec3(q,depth)/sqrt(1.+h*h);
  vec2 uv=vec2(p.x,z*p.y-slope.y*(depth-h*z));
  float d=film(uv);
  vec3 spectrum=airy(d,normal.z);
  vec3 ray=reflect(vec3(0,0,-1),normal);

  // Broad reflected skylight, two curved strip lights and dark studio flags.
  float shade=.30+.52*spot((uv+vec2(.35,-.31))/.85)+.24*spot((uv-vec2(.48,-.3))/.47);
  vec2 m=normalize(ray+vec3(0,0,1)).xy;
  float key=length(m-vec2(.295,-.74))-.90;
  float box=1.-smoothstep(.039,.055,abs(key));
  float light=.79*box*bell(m.x+.294,.192)
             +.56*bell(key+.071,.006)*bell(m.x+.285,.147)
             +.21*bell(key,.147)*bell(m.x+.31,.24);
  float strip=length(m-vec2(-.12,.19))-.969;
  light+=.8*bell(strip,.009)*bell(m.x-.38,.143)
       +.27*bell(strip,.057)*bell(m.x-.45,.134)
       +.48*bell(m.x-.24*m.y-.534,.012)*bell(m.y+.24,.21);
  float contour=d/94.;
  float line=bell(fract(contour+.5)-.5,max(.003,.48*fwidth(contour)));
  float flag=.35+.64*smoothstep(-.95,-.23,ray.y+.31*ray.x);
  flag*=.59+.41*smoothstep(.01,.38,abs(uv.y-.36*uv.x+.12));
  vec3 body=vec3(.002,.004,.009)+pow(max(vec3(0),spectrum*10.),vec3(1.57))*shade*.97*flag;
  body*=1.-.235*line;
  body+=vec3(.95,.98,1.)*light+.008*pow(1.-normal.z,2.);
  body*=.54+.46*smoothstep(0.,.12,1.-r);
  return pow(body,vec3(.48));
}

void main(){
  float s=.472*min(size.x,size.y);
  vec2 p=(gl_FragCoord.xy-.5*size)/s-vec2(0,.077);
  float px=1./s;
  vec3 paper=vec3(248,248,244)/255.;
  float angle=.12+.095*pointer.x+.022*sin(.19*time);
  p=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
  float tilt=.574+.108*pointer.y+.025*sin(.28*time);
  float z=cos(tilt);
  vec2 slope=vec2(0,-sin(tilt));
  vec2 axis=vec2(1,z);
  float r=length(p/axis);
  float base=length((p-vec2(0,-.087))/axis);
  float outer=min(r,base);
  if(p.y<0. && p.y>-.087) outer=abs(p.x);
  float shadow=.26*spot((p+vec2(-.08,.54))/vec2(.75,.36))
              +.42*spot((p+vec2(-.025,.69))/vec2(.58,.17));
  vec2 edge=abs(gl_FragCoord.xy*2./size-1.);
  vec3 bg=paper*(1.-shadow*(1.-smoothstep(.83,1.,max(edge.x,edge.y))));
  if(outer>1.+2.*px){color=vec4(bg,1);return;}
  vec3 face=surface(p,slope,z,px,r);
  float a=atan(p.y/z,p.x);
  float strip=.12+.77*bell(sin(a+.54),.19)+.42*bell(sin(a-.64),.32);
  float side=.042+strip*(.56+.29*cos(125.*base))+.12*bell(base-.989,.006);
  side+=bell(sin(a-.91),.061)*.24+bell(sin(a+1.92),.035)*.19;
  vec3 rim=vec3(.8,.91,1.)*side;
  rim+=vec3(.095,.121,.14)*bell(base-.95,.017);
  rim*=.58+.4*smoothstep(.97,1.,base);
  rim+=vec3(.65,.89,1.)*strip*bell(base-.983,.004);
  vec3 c=mix(rim,face,1.-smoothstep(.957-px,.957+px,r));
  c+=vec3(.8,.94,1.)*( (.17+strip)*bell(r-.96,max(px,.004))
      +(.28+strip)*bell(r-.989,max(px,.006))+.18*bell(r-.939,.007));
  c*=1.-.75*bell(r-.974,.009);
  color=vec4(mix(c,bg,smoothstep(1.-px*.58,1.+px*.58,outer)),1);
}`;

export default {
  id: 'thinfilm',
  num: '05',
  title: 'Thin-film interference',
  equation: 'Δ = 2 n d cos θ + λ/2',
  darkAperture: false,
  init(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const error = gl.getShaderInfoLog(shader);
        gl.deleteProgram(program);
        throw Error(error);
      }
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw Error(error);
    }
    const vao = gl.createVertexArray();
    const loc = name => gl.getUniformLocation(program, name);
    const size=loc('size'), pointer=loc('pointer'), time=loc('time');
    return {
      render(gl, state) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, state.w, state.h);
        for (const cap of [gl.BLEND, gl.CULL_FACE, gl.DEPTH_TEST, gl.STENCIL_TEST,
          gl.SCISSOR_TEST, gl.RASTERIZER_DISCARD, gl.SAMPLE_COVERAGE, gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(cap);
        gl.colorMask(true, true, true, true);
        gl.bindVertexArray(vao);
        gl.useProgram(program);
        gl.uniform2f(size, state.w, state.h);
        const t = state.reducedMotion ? 0 : state.time;
        const [x, y] = state.pointer;
        gl.uniform2f(pointer,x,y);
        gl.uniform1f(time,t);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose(gl) {
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      }
    };
  },
  fallback(ctx,w,h) {
    ctx.save();
    ctx.fillStyle='#f8f8f4';
    ctx.fillRect(0,0,w,h);
    const r=.47*Math.min(w,h);
    ctx.translate(w/2,h/2);
    ctx.rotate(-.12);
    ctx.scale(r,.84*r);
    const g=ctx.createRadialGradient(-.25,-.16,.04,0,0,1);
    ['#101425','#ebbd73','#ac3053','#443289','#039c9f','#86c7a4',
     '#e9b57d','#9c517b','#4274a0','#a1abb5','#121823'].forEach((v,i)=>g.addColorStop(i/10,v));
    ctx.fillStyle=g;
    ctx.beginPath();
    ctx.arc(0,0,1,0,2*Math.PI);
    ctx.fill();
    ctx.strokeStyle='#171915';
    ctx.lineWidth=.025;
    ctx.stroke();
    ctx.restore();
  }
};

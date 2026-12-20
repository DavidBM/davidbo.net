// Fig. 02 — Gyroid minimal surface (SDF raymarching, analytical normals, GGX PBR + AO)
const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(corner, 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize, uAim;
uniform float uTime;
out vec4 pixel;
const float k = 6.03, invL = .57735027 / k, bevel = .011;
vec3 phase;

float field(vec3 p) {
  vec3 q = k*p + phase;
  float g = dot(sin(q), cos(q.yzx));
  float wall = (abs(g)-.255)*invL;
  float ball = length(p)-1.;
  float h = max(bevel-abs(wall-ball),0.);
  return max(wall,ball) + .25*h*h/bevel;
}

float advance(vec3 p, vec3 dir) {
  vec3 q = k*p+phase, s=sin(q), c=cos(q);
  float g=dot(s,c.yzx), f=abs(g)-.255;
  float b=sign(g)*dot(c*c.yzx-s*s.zxy,dir);
  float stepSize=.5*(b+sqrt(max(0.,b*b+4.*f)))/k;
  float wall=f*invL;
  if(wall<.0004) return field(p);
  return max(wall,stepSize);
}

vec3 normalAt(vec3 p, out float cut) {
  vec3 q = k*p + phase, s = sin(q), c = cos(q);
  float g = dot(s,c.yzx);
  vec3 grad = (c*c.yzx-s*s.zxy)*(.57735027*sign(g));
  cut = clamp(.5+.5*(length(p)-1.-(abs(g)-.255)*invL)/bevel,0.,1.);
  return normalize(mix(grad,normalize(p),cut));
}

float occlusion(vec3 p, vec3 n) {
  float sum = 0., h = .027;
  for(int i=0; i<5; i++) {
    sum += clamp(1.-field(p+n*h)/h,0.,1.);
    h *= 2.;
  }
  return exp(-.8*sum);
}

float visibility(vec3 p, vec3 light) {
  float t=.038, v=1.;
  for(int i=0; i<12; i++) {
    float h = field(p+t*light);
    v = min(v, mix(3.3*h/t,1.,smoothstep(6.,12.,float(i))));
    t += clamp(h,.012,.13);
    if(v<.01) break;
  }
  return smoothstep(.0,1.,v);
}

vec3 light(vec3 n, vec3 v, vec3 l, vec3 albedo, float rough, float metal) {
  vec3 h=normalize(l+v);
  float nv=max(dot(n,v),.001), nl=max(dot(n,l),0.), nh=max(dot(n,h),0.);
  float a=rough*rough, d=1.+nh*nh*(a*a-1.), b=(rough+1.)*(rough+1.)*.125;
  float spec=a*a/(4.*d*d*mix(nv,1.,b)*mix(nl,1.,b));
  vec3 f0=mix(vec3(.04),albedo,metal);
  vec3 f=mix(f0,vec3(1.),pow(1.-clamp(dot(v,h),0.,1.),5.));
  return nl*((1.-f)*(1.-metal)*albedo+spec*f);
}

mat2 rotate(float t) {
  float c=cos(t), s=sin(t);
  return mat2(c,s,-s,c);
}

void main() {
  vec2 uv=(gl_FragCoord.xy-.5*uSize)*2.32/uSize.y;
  uv.y-=.066;
  vec3 bg=vec3(248,248,244)/255.;
  vec2 floorUV=(uv+vec2(.025,1.088))*vec2(1.8,17.);
  float shadow=exp(-dot(floorUV,floorUV));
  bg *= 1.-(.14*shadow+.17*shadow*shadow*shadow);
  float front=sqrt(max(0.,1.-dot(uv,uv)));
  float t=-front;
  mat2 pitch=rotate(.31+.12*sin(.19*uTime)+.37*uAim.y);
  mat2 yaw=rotate(.62+.105*uTime+.51*uAim.x);
  mat2 roll=rotate(-.21);
  phase=vec3(.15,.51,.27)+vec3(.18,-.11,.09)*(sin(uTime*.26)+uAim.x+.5*uAim.y);
  vec3 view=vec3(0.,0.,1.), origin=vec3(uv,0.);
  origin.xy=roll*origin.xy;
  view.yz=pitch*view.yz;
  origin.yz=pitch*origin.yz;
  view.xz=yaw*view.xz;
  origin.xz=yaw*origin.xz;
  bool hit=false;
  if(front>0.) {
    for(int i=0; i<44; i++) {
      float dist=advance(origin-view*t,-view);
      if(dist<.0004) { hit=true; break; }
      t+=dist;
      if(t>front) break;
    }
  }
  vec3 p=origin-view*t;
  float section=dot(p,vec3(.34,.93,-.15))+.08;
  float w=max(.0001,fwidth(section));
  if(!hit) { pixel=vec4(bg,1.); return; }
  float cut;
  vec3 n=normalAt(p,cut);
  float ao=occlusion(p,n);
  vec3 key=normalize(vec3(-.57,.83,.52));
  vec3 l=key;
  l.xy=roll*l.xy;
  l.yz=pitch*l.yz;
  l.xz=yaw*l.xz;
  float lit=visibility(p+n*.006,l);
  n.xz=n.xz*yaw;
  n.yz=n.yz*pitch;
  n.xy=n.xy*roll;
  vec3 v=vec3(0,0,1);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
  float brush=sin(1450.*section+sin(451.*section))*.028;
  vec3 base=mix(vec3(.86,.826,.75), vec3(.062,.07,.081), cut);
  float metal=mix(0., .79, cut);
  float rough=mix(.48, .32+brush, cut);
  vec3 fill=vec3(.39,.395,.39);
  vec3 color=base*(.05+fill*(.72+.43*n.y))*ao;
  color+=vec3(2.32,2.28,2.2)*light(n,v,key,base,rough,metal)*lit*sqrt(ao);
  color+=vec3(1.32,1.51,1.8)*light(n,v,normalize(vec3(.75,.38,-.45)),base,rough,metal)*ao;
  vec3 r=reflect(-v,n);
  float strip=smoothstep(.74,.98,r.x)*(.4+.6*smoothstep(-.2,.2,r.y));
  color+=vec3(.82,.9,1.)*(strip*(.08+.64*metal)+pow(1.-clamp(n.z,0.,1.),4.)*.23)*ao;
  color=pow(1.-exp(-1.48*color),vec3(.4545));
  float line=abs(fract(section*12.+.5)-.5)/12.;
  float ink=(1.-smoothstep(.0,.95*w,line))*(1.-smoothstep(.009,.04,w));
  color=mix(color,vec3(0.),.17*ink*(1.-cut));
  float accent=1.-smoothstep(.004,.004+w,abs(section));
  color=mix(color,vec3(1.,.205,.048)*(.59+.48*ao),accent*(1.-smoothstep(.02,.05,w)));
  pixel=vec4(color+grain*.025,1.);
}`;

export default {
  id: 'gyroid',
  num: '02',
  title: 'Gyroid minimal surface',
  equation: 'sin x cos y + sin y cos z + sin z cos x = 0',
  darkAperture: false,
  init(gl) {
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const sh = gl.createShader(kind);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      gl.attachShader(program, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    const u = {
      uSize: gl.getUniformLocation(program, 'uSize'),
      uAim: gl.getUniformLocation(program, 'uAim'),
      uTime: gl.getUniformLocation(program, 'uTime')
    };
    return {
      render(gl, state) {
        gl.viewport(0, 0, state.w, state.h);
        gl.useProgram(program);
        gl.uniform2f(u.uSize, state.w, state.h);
        gl.uniform2f(u.uAim, state.pointer[0], state.pointer[1]);
        gl.uniform1f(u.uTime, state.time);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose(gl) {
        gl.deleteProgram(program);
      }
    };
  },
  fallback(ctx, w, h) {
    ctx.fillStyle = '#f8f8f4';
    ctx.fillRect(0, 0, w, h);
    const r = Math.min(w, h) * 0.42;
    const grad = ctx.createRadialGradient(w * 0.42, h * 0.38, r * 0.1, w / 2, h / 2, r);
    grad.addColorStop(0, '#ebe7db');
    grad.addColorStop(1, '#7c7e79');
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }
};

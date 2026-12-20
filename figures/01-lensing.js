// Fig. 01 — Schwarzschild null geodesics (RK4 integration of d²u/dφ² + u = 3/2 u²)
const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.*p - 1., 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, pointer;
uniform float time;
out vec4 color;

const float PI = 3.14159265;
const float R = 14.;
const float B = 1.5*sqrt(3.);
const float lapse = sqrt(1.-1./R);

vec2 field(vec2 s) { return vec2(s.y, s.x*(1.5*s.x-1.)); }
vec2 rk4(vec2 s, float h) {
  vec2 a = field(s), b = field(s + .5*h*a);
  vec2 c = field(s + .5*h*b), d = field(s + h*c);
  return s + (h/6.)*(a+2.*(b+c)+d);
}

vec3 trace(float impact, float node) {
  vec2 s = vec2(1./R, sqrt(max(0.,1./(impact*impact)-lapse*lapse/(R*R))));
  vec2 hits = vec2(0.);
  float phi = 0.;
  for (int i=0; i<84; ++i) {
    float h = min(.15, node-phi);
    vec2 next = rk4(s,h);
    if (next.x <= 0.) {
      float d = -next.x/next.y;
      return vec3(hits, phi+h+atan(d));
    }
    if (next.x >= 1.) break;
    s = next;
    phi += h;
    if (phi >= node-.00001) {
      if (node < PI) hits.x = s.x;
      else hits.y = s.x;
      node += PI;
    }
  }
  return vec3(hits,0.);
}

float hash(vec2 p) {
  vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float stars(vec2 p) {
  vec2 i = floor(p);
  float seed = hash(i);
  vec2 d = fract(p)-.2-.6*vec2(hash(i+31.),hash(i-83.));
  float r = dot(d,d);
  return pow(seed,8.)*(exp(-420.*r)+.13*exp(-52.*r));
}
vec3 sky(vec3 ray) {
  float yaw = .13+.045*sin(.16*time)+pointer.x*.08;
  ray.xz = mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*ray.xz;
  vec2 ll = vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
  vec2 grid = ll*(17./PI) + vec2(0.,.28+.1*pointer.y);
  vec2 w = max(fwidth(grid),vec2(.0001));
  vec2 d = abs(fract(grid+.5)-.5)/w;
  vec2 lines = (1.-smoothstep(vec2(.08),vec2(1.),d))*(1.-smoothstep(.08,.4,w));
  float reticle = max(lines.x,lines.y);
  float light = stars(ll*28.) + .48*stars(ll*63.);
  return vec3(.16,.19,.23)*reticle + vec3(.83,.9,1.)*light;
}

vec3 disk(float u, float lambda, float az) {
  if (u < .08 || u > 1./3.) return vec3(0.);
  float r = 1./u;
  float omega = sqrt(.5*u*u*u);
  float g = sqrt(1.-1.5*u)/(lapse*(1.-omega*lambda));
  float a = az + 2.*time*omega;
  vec2 flow = vec2(cos(a),sin(a));
  float ripple = noise(vec2(2.*r,3.*r)+flow*5.);
  float texture1 = noise(vec2(r*10.+ripple,r*2.)+flow*2.);
  float texture2 = noise(vec2(r*27.+ripple,r*3.)+flow*4.);
  float bands = .32+.75*texture1+.52*texture2+.18*ripple;
  float profile = smoothstep(3.,3.42,r)*exp(-.72*(r-3.42))*(1.-smoothstep(8.,12.,r));
  float beam = g*g*g;
  float power = bands*profile*(.18+2.1*beam);
  vec3 heat = mix(vec3(1.,.19,.055),vec3(1.,.68,.32),smoothstep(.55,1.24,g));
  return 1.-exp(-heat*power);
}

void main() {
  vec2 screen = gl_FragCoord.xy/size;
  vec2 p = (screen-.5)*size/min(size.x,size.y);
  float rad = length(p);
  float px = 1. / min(size.x, size.y);
  vec3 paper = vec3(248., 248., 244.) / 255.;

  // Calibrated circular optical aperture on warm paper
  float apR = 0.485;
  if (rad > apR + px * 2.5) {
    float angle = atan(p.y, p.x + 1e-10);
    float a = angle * 120. / (2. * PI);
    float tick = abs(fract(a + .5) - .5) * (2. * PI) / 120.;
    float len = abs(fract(a / 5. + .5) - .5) < .09 ? .018 : .008;
    float t = (1. - smoothstep(0., px * 1.4, tick))
            * smoothstep(apR + .008, apR + .01, rad)
            * (1. - smoothstep(apR + .008 + len, apR + .01 + len, rad));
    vec3 mark = abs(angle - 1.5708) < .018 ? vec3(.86, .22, .10) : vec3(.45, .47, .44);
    color = vec4(mix(paper, mark, t * .75), 1.);
    return;
  }

  vec2 q = p * 1.04 - vec2(.032*pointer.x, .012+.024*pointer.y);
  float roll = .217+.035*pointer.x+.02*sin(.19*time);
  q = mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*q;
  float rho = max(.00001,length(q));
  vec2 dir = q/rho;
  float elevation = .132+.068*pointer.y+.022*sin(.31*time);
  float node = atan(sin(elevation),-dir.y*cos(elevation));
  float focal = .181*sqrt(R*R/(B*B*lapse*lapse)-1.);
  float b = R*rho/(lapse*sqrt(focal*focal+rho*rho));
  vec3 ray = trace(b,node);
  vec3 background = sky(vec3(dir*sin(ray.z),cos(ray.z)));
  float lambda = -dir.x*b*cos(elevation);
  float az = atan(cos(node)/cos(elevation),dir.x*sin(node));
  vec3 gas = disk(ray.x,lambda,az) + .85*disk(ray.y,lambda,az+PI);

  float delta = abs(b-B);
  float width = max(.013, fwidth(b));
  float beam = pow(1.+B*dir.x*cos(elevation)/sqrt(54.),-3.);
  float ring = .98*exp(-pow(delta/width,2.))+.24*exp(-delta*12.);
  vec3 rim = vec3(1.,.62,.26)*ring*beam;
  vec3 haze = vec3(.115,.045,.012)*exp(-delta*1.6)*beam;
  vec3 space = vec3(.051,.059,.071);
  float opacity = smoothstep(.04,.87,gas.r);
  float dust = .44*stars(q*34.)+.14*stars(q*73.);
  vec3 scene = b < B ? vec3(.012,.013,.018) : space+(background+dust)*(1.-.86*opacity);
  scene += gas+rim+haze;

  // Fine bezel ring + crisp antialiasing into warm paper
  float edge = smoothstep(apR - px * 1.2, apR + px * 1.2, rad);
  float ringBezel = exp(-pow((rad - apR) / (px * 1.15), 2.));
  vec3 outCol = mix(scene, paper, edge);
  outCol = mix(outCol, vec3(.12, .13, .12), ringBezel * .55);
  color = vec4(outCol, 1.);
}`;

export default {
  id: 'lensing',
  num: '01',
  title: 'Schwarzschild null geodesics',
  equation: 'd²u/dφ² + u = 3/2 u²',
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
      size: gl.getUniformLocation(program, 'size'),
      pointer: gl.getUniformLocation(program, 'pointer'),
      time: gl.getUniformLocation(program, 'time')
    };
    return {
      render(gl, state) {
        gl.viewport(0, 0, state.w, state.h);
        gl.useProgram(program);
        gl.uniform2f(u.size, state.w, state.h);
        gl.uniform2f(u.pointer, state.pointer[0], state.pointer[1]);
        gl.uniform1f(u.time, state.time);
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
    const r = Math.min(w, h) * 0.45;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0d0f12';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r * 0.34, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffaa55';
    ctx.lineWidth = Math.max(2, r * 0.02);
    ctx.stroke();
  }
};

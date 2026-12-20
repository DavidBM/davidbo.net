// Fig. 03 — Holomorphic caustic optics (exact Cauchy-Riemann normals + saddle dispersion)
const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, pointer;
uniform vec4 zeros, poles;
uniform float dpr;
out vec4 color;
const float TAU = 6.28318530718;

vec2 mul(vec2 a, vec2 b) { return mat2(a,-a.y,a.x) * b; }
vec2 inv(vec2 a) { return vec2(a.x,-a.y) / max(dot(a,a),1e-12); }
float sq(vec2 v) { return dot(v,v); }
float band(float x, float w) { return w*w/(x*x+w*w); }

float isoline(float x, float w, float px) {
  px = max(px, 1e-5);
  float d = abs(fract(x+.5)-.5)/px;
  return (1.-smoothstep(0.,w*dpr+.5,d))*(1.-smoothstep(.27,.55,px));
}
float strip(float x, float w) {
  float radius = max(w,.45*fwidth(x));
  return band(x,radius)*w/radius;
}
vec3 prism(float x, float width, float split) {
  vec3 d = (x + vec3(-split,0.,split))/width;
  return 1./(1.+d*d);
}

void main() {
  float px = 2.22/size.y;
  vec2 z = (gl_FragCoord.xy-.5*size)*px;
  float r = length(z);
  float angle = atan(z.y,z.x+1e-10);
  vec3 bg = vec3(248.,248.,244.)/255.;
  vec3 tickInk = vec3(.22,.23,.21);
  vec3 lensInk = vec3(.85,.87,.88);

  if (r > 1.015) {
    float a = angle*120./TAU;
    float tick = abs(fract(a+.5)-.5)*TAU/120.;
    float len = abs(fract(a/5.+.5)-.5)<.09 ? .047 : .019;
    float t = (1.-smoothstep(.0,px*dpr,tick))*smoothstep(1.032,1.036,r)
              *(1.-smoothstep(1.032+len,1.036+len,r));
    vec3 mark = abs(angle-1.5708)<.015 ? vec3(.88,.24,.11) : mix(bg,tickInk,.62);
    color = vec4(mix(bg,mark,t),1.);
    return;
  }

  vec2 a = z - zeros.xy;
  vec2 b = z - zeros.zw;
  vec2 c = z - pointer;
  vec2 p = z - poles.xy;
  vec2 q = z - poles.zw;
  vec2 f = mul(mul(mul(a,b),c),inv(mul(p,q)));
  a = inv(a); b = inv(b); c = inv(c); p = inv(p); q = inv(q);
  vec2 logPrime = a+b+c-p-q;
  vec2 logSecond = mul(p,p)+mul(q,q)-mul(a,a)-mul(b,b)-mul(c,c);
  vec2 prime = mul(f,logPrime);
  float norm2 = max(sq(f),1e-12);
  float u = .5*log(norm2);
  float v = atan(f.y,f.x+1e-12);
  vec2 du = vec2(logPrime.x,-logPrime.y);
  vec2 dv = logPrime.yx;

  float wave = .12*cos(v-.8*u);
  vec2 slope = (.22/(1.+u*u)-.8*wave-.171*sin(1.9*u))*du + wave*dv;
  vec3 n = normalize(vec3(-slope,1.));
  vec3 ray = reflect(vec3(0,0,-1),n);
  vec3 through = refract(vec3(0,0,-1),n,1./1.52);
  float fresnel = .042+.958*pow(1.-n.z,5.);
  float key = dot(ray,vec3(.38,.81,-.44))+.18;
  float edge = dot(ray,vec3(.86,-.48,.18))-.68;
  vec2 lens = z+.68*through.xy;
  float beam = dot(lens,vec2(-.63,.78))+.11;
  float critical = 1./(1.+.9*sq(prime)/norm2);
  vec2 saddle = .5*mul(mul(logPrime,logPrime),inv(logSecond));
  float width = .002 + .55*fwidth(saddle.x);
  vec3 arc = prism(saddle.x,width,.002+width*.72);
  arc *= 1.-smoothstep(.035,.16,sq(saddle));
  float split = .002+.022*critical;
  vec3 ice = vec3(.75,.83,.92);
  vec3 gold = vec3(1.,.46,.14);
  vec3 light = ice*(.02 + .28*band(key,.16)+.11*band(edge,.19));
  light += gold*(.2*band(beam,.16)+.5*band(beam,.04));
  light += vec3(1.,.84,.61)*prism(beam,.008,split)*1.55/(1.+12.*fwidth(beam));
  light += (1.+4.*fresnel)*(ice*(.6*band(key,.052)+1.25*strip(key,.009))
            + gold*(.48*band(edge,.043)+1.85*strip(edge,.007)));
  light += fresnel*vec3(.32,.38,.44);
  light = mix(light,ice*.12,smoothstep(.065,.27,px*length(du)));
  light += critical*(gold*.66 + vec3(1.,.8,.5)*arc*1.9 + 1.25*pow(critical,8.));

  // Smoked-obsidian optical lens seated inside warm paper with calibrated degree ticks
  vec3 glass = vec3(.018,.022,.029) + 1.06*light*light/(light*light+.32);
  float phase = v*24./TAU;
  float footprint = min(fwidth(phase),dot(abs(dv),vec2(px*24./TAU)));
  float grid = isoline(u*5.,.49,fwidth(u*5.)) + .78*isoline(phase,.48,footprint);
  glass = mix(glass,lensInk,.23*grid);
  glass += .34*band(r-.988,.003)*(.55+.45*sin(angle*3.));
  glass = mix(glass,tickInk,.72*band(r-.999,px*1.3));
  color = vec4(mix(glass,bg,smoothstep(1.,1.+px*1.5,r)),1.);
}`;

export default {
  id: 'caustics',
  num: '03',
  title: 'Holomorphic caustic optics',
  equation: 'f(z) = ∏(z − aᵢ) / ∏(z − bⱼ)',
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
      zeros: gl.getUniformLocation(program, 'zeros'),
      poles: gl.getUniformLocation(program, 'poles'),
      dpr: gl.getUniformLocation(program, 'dpr')
    };
    return {
      render(gl, state) {
        const t = state.time;
        const a = t * .23 + 2, b = -t * .19, p = -t * .17 + 3, q = t * .14 + 4;
        gl.viewport(0, 0, state.w, state.h);
        gl.useProgram(program);
        gl.uniform2f(u.size, state.w, state.h);
        gl.uniform1f(u.dpr, state.dpr);
        gl.uniform4f(u.zeros, -.46 + .115 * Math.cos(a), -.21 + .115 * Math.sin(a),
                              .39 + .12 * Math.cos(b), .37 + .12 * Math.sin(b));
        gl.uniform4f(u.poles, -.32 + .14 * Math.cos(p), .45 + .14 * Math.sin(p),
                              .44 + .16 * Math.cos(q), -.39 + .16 * Math.sin(q));
        gl.uniform2f(u.pointer, -.08 + .09 * Math.sin(t * .26) + state.pointer[0] * .48,
                                .04 + .08 * Math.sin(t * .17) + state.pointer[1] * .48);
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
    const r = Math.min(w, h) * 0.44;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
    ctx.fillStyle = '#12151b';
    ctx.fill();
  }
};

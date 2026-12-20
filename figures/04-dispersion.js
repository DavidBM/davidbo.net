// Dense flint, a 60° apex, and a fixed meridional slice through the block.
// Incidences are measured from the face normals. Lengths in the Cauchy fit are µm.
const wavelengths = [400,409,420,432,446,462,480,501,525,553,587,628,680];
const a = Math.PI / 6, r = .148;
const {sin, cos, asin, tan, hypot} = Math;

function fresnel(n, air, glass) {
  const c = cos(air), g = cos(glass);
  return .5 * (((c-n*g)/(c+n*g))**2 + ((n*c-g)/(n*c+g))**2);
}

// Trace once per frame. A ray reflected at the second face meets the base
// at the same internal angle as at entry, hence the reciprocal exit path.
function trace(rays, i, h) {
  const x = (h*.5-r)/cos(a);
  for (let j = 0; j < wavelengths.length; j++) {
    const n = 1.677 + .026/(wavelengths[j]*.001)**2;
    const b = asin(sin(i)/n), c = 2*a-b;
    const m = tan(b-a), s = n*sin(c);
    const u = (r-.5*(h-m*x))/(cos(a)+.5*m), v = h+m*(u-x);
    const e = asin(Math.min(s,1)), f = fresnel(n,i,b);
    const g = s >= 1 ? 1 : fresnel(n,e,c);
    const k = 12*j;
    rays.set([u,v,cos(a-e),sin(a-e), u-(v+r)*tan(b),-r,-sin(i),-cos(i),
      f,g,1-f,0],k);
  }
  for (let k = 0; k < rays.length; k+=12) {
    const l = Math.max(0,k-12), z = Math.min(k+12,rays.length-12);
    rays[k+11] = Math.min(.065,12*hypot(rays[l+2]-rays[z+2],rays[l+3]-rays[z+3])/(z-l));
  }
  return [x,h,cos(i-a),sin(i-a)];
}

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(2.*p - 1., 0., 1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
out vec4 color;

uniform vec4 source, rays[39];
uniform float roll;
const float r = .148;
// Gamut-mapped monochromatic display primaries, weighted for visual brightness.
const vec3 rgb[13] = vec3[](
 vec3(.21,.012,.53),vec3(.22,.02,.8),vec3(.16,.035,1.),
 vec3(.07,.06,1.),vec3(.01,.16,1.),vec3(0,.32,1.),vec3(0,.76,1.),
 vec3(0,1.,.41),vec3(.11,1.,.055),vec3(.7,1.,.01),vec3(1.,.68,0.),
 vec3(1.,.09,0.),vec3(.94,.01,.01));

float sq(float v){return v*v;}
float bell(float d,float w){return exp(-sq(d/w));}
float plane(vec2 p){return max(-p.y,.8660254*abs(p.x)+.5*p.y)-r;}
float spot(vec2 p,float w){return exp(-dot(p,p)/(w*w));}
float line(vec2 p,vec2 dir,float w){
  float d = abs(dot(p,vec2(dir.y,-dir.x))) + max(0.,-dot(p,dir));
  return bell(d,w)+.22*bell(d,3.*w)+.06*bell(d,10.*w);
}
float segment(vec2 p,vec2 d,float w){
  vec2 v = p-d*clamp(dot(p,d)/dot(d,d),0.,1.);
  return spot(v,w)+.21*spot(v,4.*w);
}

void main(){
  float scale = min(size.x,size.y), px = 1./scale;
  vec2 q = (gl_FragCoord.xy-.5*size)/scale;
  float rho = length(q);
  vec3 paper = vec3(248,248,244)/255.;
  if(rho>.46+px){ color=vec4(paper,1); return; }
  float t = atan(q.x,q.y+1e-9)*19.098593;
  float tick = abs(fract(t+.5)-.5)*.023;
  float major = step(.45,fract(.2*t+.5))*step(fract(.2*t+.5),.55);
  vec3 col = vec3(13,15,18)/255. + vec3(.029,.046,.071)*spot(q,.31);
  col += .085*bell(rho-.414,px*.58);
  col += mix(vec3(.49),vec3(.95,.23,.07),1.-step(.4,abs(t))) *
         bell(tick,.59*px)*smoothstep(.444-.014*major,.447-.014*major,rho);
  vec2 p = mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*(q+vec2(.055,.028));
  vec2 dz = vec2(.035,-.037);
  float front = plane(p-dz), back = plane(p+dz), mid = plane(p);

  vec3 ice = vec3(.67,.84,1.);
  float w = max(.0019,px*.83);
  // Intersect the three extruded edge strips, including the polished end caps.
  vec2 perp = normalize(vec2(-dz.y,dz.x));
  float lo=1., hi=-1., hull=-1., sheen=0.;
  for(int j=0;j<3;j++){
    vec2 n = j==0 ? vec2(0,-1) : vec2(j==1?.8660254:-.8660254,.5);
    vec2 corner = p+2.*r*n;
    float d = dot(p,n)-r, depth = dot(dz,n);
    lo=min(lo,dot(corner,perp));
    hi=max(hi,dot(corner,perp));
    hull=max(hull,d-abs(depth));
    float u=d/depth;
    float side=1.-smoothstep(1.-px/abs(depth),1.+px/abs(depth),abs(u));
    sheen+=side*(.04+.09*bell(u-.74,.12)+.11*bell(u+.65,.15)
          +.12*bell(u+.31,.03)+.05*bell(u-.39,.05))*
          (1.-smoothstep(.25,.257,abs(dot(p-dz*u,vec2(n.y,-n.x)))));
    col += ice*.43*segment(corner+dz,2.*dz,w*.54);
    col += ice*(.5*spot(corner-dz,.009)+.17*spot(corner+dz,.019));
  }
  hull = max(hull,max(lo,-hi));
  float glass = 1.-smoothstep(-px,px,hull);
  float band = p.x-(.34+roll)*p.y-.22*roll;
  float shine = .24*bell(band+.138,.045)+.15*bell(band+.096,.007)
              +.13*bell(band-.17,.035)+.23*bell(p.y+.11,.006);
  col += glass*ice*(.042+sheen+shine+.145*bell(front,.034)+.11*bell(back,.012));
  // Reflections of the softbox in the bevels and the lower facet.
  float cut=band+.12;
  float glint=.57*bell(cut,.014)+.31*bell(cut+.023,.004)+.45*bell(band-.19,.024);
  float bevel=bell(front+.004,.004)+.34*bell(back+.004,.004);
  col+=vec3(.92,.98,1.)*bevel*(glint+.22);
  float base=bell(p.y+r-.012,.017);
  col+=glass*vec3(.73,.9,1.)*(base*(.07+glint*.87)
       +.15*bell(band+.147,.01)+.11*bell(p.x-.21*p.y-.097,.036));
  col += ice*(.87*bell(front,w*.7)+.43*bell(back,w*.6)+.32*bell(front+.008,w*.53)
       +.22*bell(back-.005,w*.55)+.14*bell(mid,w*.67));
  vec2 start = p-source.xy;
  vec2 reflected = reflect(source.zw,vec2(-.8660254,.5));
  col += vec3(1.,.98,.92)*line(start,-source.zw,1.55*w);
  col += ice*(1.65*rays[2].x*line(start,reflected,w)+1.1*spot(start,.009)+.33*spot(start,.036));
  vec3 light = vec3(0);
  for(int j=0;j<13;j++){
    vec4 b=rays[3*j], c=rays[3*j+1], f=rays[3*j+2];
    vec2 v=p-b.xy, u=p-c.xy;
    float width=max(w*1.25,f.w*max(0.,dot(v,b.zw))*.72);
    float primary = line(v,b.zw,width)*(1.-f.y);
    float inside = segment(start,b.xy-source.xy,w*1.25);
    float bounce = segment(v,c.xy-b.xy,w)*f.y;
    float exitBeam = line(u,c.zw,w)*f.y*f.z;
    light += rgb[j]*f.z*(primary+.21*inside+.32*(bounce+exitBeam)+.23*spot(v,.012)+.13*f.y*spot(u,.014));
  }
  col += light/(.84+.29*light);
  color=vec4(mix(col,paper,smoothstep(.46-px*.6,.46+px*.6,rho)),1);
}`;

export default {
  id: 'dispersion',
  num: '04',
  title: 'Chromatic prism dispersion',
  equation: 'n(λ) = A + B/λ²,  n₁ sin θ₁ = n₂(λ) sin θ₂',
  darkAperture: true,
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
    const size=loc('size'), source=loc('source'), paths=loc('rays[0]'), roll=loc('roll');
    const rays = new Float32Array(156);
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
        const tilt = x*.125+.016*sin(.48*t);
        gl.uniform1f(roll, tilt);
        gl.uniform4fv(source, trace(rays,1.043-tilt+.033*y,.038+.026*y+.009*sin(.37*t)));
        gl.uniform4fv(paths, rays);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose(gl) {
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      }
    };
  },
  fallback(ctx,w,h) {
    const s = Math.min(w,h);
    ctx.save();
    ctx.fillStyle='#f8f8f4';
    ctx.fillRect(0,0,w,h);
    ctx.translate(w/2,h/2);
    ctx.scale(s,s);
    ctx.beginPath();
    ctx.arc(0,0,.46,0,7);
    ctx.fillStyle='#0d0f12';
    ctx.fill();
    ctx.clip();
    ctx.translate(-.055,.028);
    ctx.scale(1,-1);
    ctx.strokeStyle='#dcf5ff';
    ctx.lineWidth=.004;
    ctx.beginPath();
    ctx.moveTo(0,2*r);
    ctx.lineTo(.256,-r);
    ctx.lineTo(-.256,-r);
    ctx.closePath();
    ctx.fillStyle='#253240';
    ctx.fill();
    ctx.stroke();
    const rays = new Float32Array(156);
    const [x,y,u,v]=trace(rays,1.043,.038);
    ctx.beginPath();
    ctx.moveTo(x-u,y-v);
    ctx.lineTo(x,y);
    ctx.lineTo(rays[0],rays[1]);
    ctx.stroke();
    for(let i=0;i<13;i++){
      const [b,c,d,e]=rays.subarray(12*i);
      ctx.strokeStyle='hsl('+(270-22*i)+' 96% 62%)';
      ctx.beginPath();
      ctx.moveTo(b,c);
      ctx.lineTo(b+d,c+e);
      ctx.stroke();
    }
    ctx.restore();
  }
};

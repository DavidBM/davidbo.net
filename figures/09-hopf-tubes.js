// A fibre is the unit circle spanned by u and i*u in C². Project its
// tangent analytically so the Frenet frame closes without a seam.
const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 seed[38];
uniform vec2 aim, scale;
uniform vec3 angles;
uniform float t;
uniform bool floorPass;
out vec3 n, pos;
out float ao, glint;
flat out int kind;
mat2 rot(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
void main(){
  int id=gl_InstanceID;
  if(floorPass){
    pos=vec3(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.);
    gl_Position=vec4(pos.xy,0.,1.);
    pos.xy/=scale;
    return;
  }
  float a=6.2831853*float(gl_VertexID/14)/112.;
  float b=6.2831853*float(gl_VertexID%14)/14.;
  vec4 u=seed[id], v=u.yxwz*vec4(-1,1,-1,1);
  vec4 p=u*cos(a)+v*sin(a), d=v*cos(a)-u*sin(a);
  vec4 q=p;
  mat2 pole=rot(.045*sin(.23*t)+.067*aim.y);
  p.xw=pole*p.xw;
  d.xw=pole*d.xw;
  float k=1./(1.-p.w);
  vec3 c=k*p.xyz, T=normalize(d.xyz+c*d.w);
  vec3 B=normalize(cross(c,T)), N=cross(T,B);
  n=N*cos(b)+B*sin(b);
  kind=id>=24?1:0;
  if(id>=11 && id<=16) kind=1;
  if(id>=5 && id<=7) kind=2;
  float r=id>=24?.053:.046;
  pos=c+n*k*r;

  // Project onto each neighbouring great circle in S³. Its closest
  // point gives the incoming direction and angular width of the blocker.
  float occ=0.;
  for(int j=0;j<38;j++){
    vec4 x=seed[j], y=x.yxwz*vec4(-1,1,-1,1);
    vec4 nearP=x*dot(q,x)+y*dot(q,y);
    float h=1.-dot(nearP,nearP);
    if(j!=id && h<.29){
      nearP*=inversesqrt(1.-h);
      nearP.xw=pole*nearP.xw;
      vec3 ray=nearP.xyz/(1.-nearP.w)-pos;
      float inv=inversesqrt(dot(ray,ray));
      float span=(j<24?.046:.053)*inv/(1.-nearP.w);
      occ+=span*span*max(0.,dot(ray,n)*inv+.18);
    }
  }
  ao=exp(-1.5*occ);
  pos.x-=pole[0].y/(pole[0].x-.69);
  glint=pow(max(0.,cos(a-.62*t+.13*float(id))),24.);
  mat2 pitch=rot(angles.x);
  mat2 roll=rot(angles.y);
  mat2 yaw=rot(angles.z);
  pos.xz=yaw*pos.xz; n.xz=yaw*n.xz;
  pos.yz=pitch*pos.yz; n.yz=pitch*n.yz;
  pos.xy=roll*pos.xy; n.xy=roll*n.xy;
  gl_Position=vec4((pos.xy+vec2(0,.08))*scale,-.26*pos.z,1.);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 n, pos;
in float ao, glint;
flat in int kind;
uniform bool floorPass;
uniform vec2 scale;
out vec4 pixel;

vec3 studio(vec3 N,vec3 L,vec3 base,float rough,float metal){
  vec3 V=vec3(0,0,1),H=normalize(V+L);
  float nl=max(dot(N,L),0.), nv=max(N.z,.001), nh=max(dot(N,H),0.);
  float a=rough*rough, a2=a*a, k=.5*a;
  float d=1.+nh*nh*(a2-1.);
  float ggx=.25*a2/(d*d*mix(nv,1.,k)*mix(nl,1.,k));
  vec3 f=mix(mix(vec3(.04),base,metal),vec3(1),pow(1.-H.z,5.));
  return nl*((1.-f)*(1.-metal)*base+f*ggx);
}
void main(){
  if(floorPass){
    vec2 s=(pos.xy+vec2(.06,.855/scale.y))*vec2(.76,6.);
    float g=exp(-dot(s,s));
    pixel=vec4(vec3(248,248,244)/255.*(1.-.125*g-.14*g*g*g*g),1.);
    return;
  }
  vec3 N=normalize(n);
  vec3 base=kind==0?vec3(.72,.69,.61):vec3(.092,.118,.143);
  if(kind==2) base=vec3(.81,.023,.004);
  float metal=kind==1?.78:.17, rough=kind==1?.32:.39;
  float A=ao*ao*smoothstep(-3.6,.95,pos.z);
  vec3 col=base*(.17+.095*N.y);
  col+=1.72*studio(N,normalize(vec3(-.62,.84,.65)),base,rough,metal);
  col+=vec3(.87,1.,1.22)*studio(N,normalize(vec3(.85,.38,-.29)),base,.44,metal);
  vec3 R=reflect(vec3(0,0,-1),N);
  float strip=smoothstep(.75,.97,R.x)*smoothstep(-.55,.16,R.y);
  col+=vec3(.9,.96,1.)*(.1+metal)*(.52*strip+.26*pow(1.-clamp(N.z,0.,1.),3.));
  col*=.08+.92*A;
  if(kind==2) col+=vec3(1.,.044,.005)*(.06+.42*glint);
  pixel=vec4(pow(1.-exp(-1.65*col),vec3(.4545)),1.);
}`;

export default {
  id: 'hopf-tubes',
  num: '09',
  title: 'Hopf fibration S³ → S²',
  equation: 'π(z₁, z₂) = (2 z₁ z̄₂, |z₁|² − |z₂|²)',
  darkAperture: false,
  init(gl) {
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw Error(log);
    }
    const loc = name => gl.getUniformLocation(program, name);
    const seed = loc('seed[0]'), time = loc('t'), aim = loc('aim');
    const angles = loc('angles'), floor = loc('floorPass'), scale = loc('scale');
    const seeds = new Float32Array(38 * 4);
    const vao = gl.createVertexArray(), indices = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    const mesh = [];
    for (let i = 0; i < 112 * 14; i++) {
      const j = i % 14 === 13 ? i - 13 : i + 1;
      mesh.push(i, j, i+14, j, j+14, i+14);
    }
    const indexCount = mesh.length;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh), gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    // Resolve MSAA locally because the stage's default buffer is single-sample.
    const attrs = gl.getContextAttributes();
    const fmt = attrs.alpha ? gl.RGBA8 : gl.RGB8;
    const fb = attrs.antialias ? null : gl.createFramebuffer(), rgb = gl.createRenderbuffer(), z = gl.createRenderbuffer();
    let width, height;
    return {
      render(gl, {w,h,time:t,pointer:[x,y],reducedMotion}) {
        if (reducedMotion) t = 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        if (fb && (w !== width || h !== height)) {
          width = w; height = h;
          for (const [buffer, format, slot] of [
            [rgb,fmt,gl.COLOR_ATTACHMENT0], [z,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]
          ]) {
            gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
            gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,format,w,h);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,slot,gl.RENDERBUFFER,buffer);
          }
          gl.bindRenderbuffer(gl.RENDERBUFFER,null);
        }
        gl.viewport(0,0,w,h);
        for (const cap of [gl.BLEND,gl.SCISSOR_TEST,gl.CULL_FACE,gl.STENCIL_TEST,gl.RASTERIZER_DISCARD,gl.POLYGON_OFFSET_FILL,gl.SAMPLE_COVERAGE,gl.SAMPLE_ALPHA_TO_COVERAGE]) gl.disable(cap);
        gl.drawBuffers([fb ? gl.COLOR_ATTACHMENT0 : gl.BACK]);
        gl.colorMask(true,true,true,true);
        gl.depthMask(true);
        gl.depthRange(0,1);
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(program);
        gl.bindVertexArray(vao);
        for (let i=0; i<38; i++) {
          const b = i<24 ? .69 : .345, a = Math.sqrt(1-b*b);
          const phi = 2*Math.PI*(i<24 ? i/24 : (i-24)/14) + (i<24 ? .14 : -.09)*t;
          seeds[4*i] = a*Math.cos(phi);
          seeds[4*i+1] = a*Math.sin(phi);
          seeds[4*i+2] = b;
        }
        // Orthographic support of the tilted torus along the screen vertical.
        const pitch = -.80+.11*Math.sin(.17*t)+.23*y, roll = .49+.25*x, yaw = .24*x;
        const axis = Math.sin(roll)*Math.sin(yaw)+Math.cos(roll)*Math.sin(pitch)*Math.cos(yaw);
        const radius = 1.13+1.382*Math.sqrt(1-axis*axis);
        const s = Math.min(w/2.85,h/(radius+.37));
        gl.uniform3f(angles,pitch,roll,yaw);
        gl.uniform4fv(seed,seeds);
        gl.uniform2f(scale,s/w,s/h);
        gl.uniform2f(aim,x,y);
        gl.uniform1f(time,t);
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1i(floor,1);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        gl.uniform1i(floor,0);
        gl.drawElementsInstanced(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0,38);
        if (fb) {
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
          gl.drawBuffers([gl.BACK]);
          gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        }
        gl.bindVertexArray(null);
        gl.disable(gl.DEPTH_TEST);
      },
      dispose(gl) {
        gl.useProgram(null);
        gl.deleteProgram(program);
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(indices);
        gl.deleteRenderbuffer(rgb);
        gl.deleteRenderbuffer(z);
        gl.deleteFramebuffer(fb);
      }
    };
  },
  fallback(ctx,w,h) {
    ctx.fillStyle = '#f8f8f4';
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2,h/2);
    ctx.rotate(-.48);
    ctx.scale(1,-1);
    const r = Math.min(w,h)*.212;
    ctx.scale(r,r);
    for (let i=0; i<24; i++) {
      const a = Math.PI*i/12;
      ctx.strokeStyle = i<3 ? '#da3519' : '#485056';
      ctx.lineWidth = .045;
      ctx.beginPath();
      for (let j=0;j<=96;j++) {
        const t = Math.PI*j/48, k = 1/(1-.69*Math.sin(t));
        ctx.lineTo(.724*k*Math.cos(t+a), k*(.45*Math.sin(t+a)+.54*Math.cos(t)));
      }
      ctx.stroke();
    }
    ctx.restore();
  }
};

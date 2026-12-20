// H = p²/2 − cos(q) + α cos(2q − ωt). The red level is the separatrix
// of the frozen Hamiltonian. Driven trajectories can cross it.
const common = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 field; // alpha, phase, saddle energy, pixels / unit
uniform vec2 scale, aim;
uniform highp int pass;
const vec2 extent=vec2(4.85,2.68);
const float relief=.61;
float H(vec2 x){
  return .5*x.y*x.y-cos(x.x)+field.x*cos(2.*x.x-field.y);
}
mat2 rot(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
vec3 view(vec3 v){
  v.xy=rot(.34+.12*aim.x)*v.xy;
  v.yz=rot(-.505+.054*aim.y)*v.yz;
  return v;
}
`;
const vertex = common + `
layout(location=0) in vec3 point;
out vec2 qp;
out float edge;
flat out int face;
void main(){
  int i=gl_VertexID;
  edge=0.;
  face=0;
  if(pass==0){
    vec2 v=vec2(i==1?3.:-1.,i==2?3.:-1.);
    gl_Position=vec4(v,0.,1.);
    qp=v/scale;
    return;
  }
  if(pass==1){
    // Each row is a strip. The final four strips form the milled edges.
    int j=gl_InstanceID;
    float u=float(i/2)/192., v=float(i%2);
    vec2 uv=vec2(u,(float(j)+v)/112.);
    if(j>=112){
      face=j-111;
      edge=v;
      uv=face<3?vec2(u,face-1):vec2(face-3,u);
    }
    qp=(2.*uv-1.)*extent;
  }else{
    qp=point.xy+vec2(6.2831853*float(gl_InstanceID-1),0);
    edge=point.z;
    gl_PointSize=max(2.,field.w*(.056+.128*edge*edge));
  }
  vec3 p=view(vec3(qp,relief*(H(qp)-2.96)-(pass==1?.42*edge:-.012)));
  gl_Position=vec4(p.xy*scale,-p.z*.145,1.);
}`;

const fragment = common + `
in vec2 qp;
in float edge;
flat in int face;
out vec4 pixel;
float line(float d,float w,float r){
  return 1.-smoothstep(r-.52,r+.52,abs(d)/max(w,.000001));
}
void main(){
  if(pass==0){
    vec2 x=qp+vec2(-.13,2.29);
    x.y/=.84;
    x=rot(-.34-.12*aim.x)*x;
    x*=vec2(.238,.515);
    float a=.135*exp(-1.4*dot(x,x))+.095*exp(-2.*pow(dot(x,x),2.));
    pixel=vec4(vec3(248,248,244)/255.*(1.-a),1.);
    return;
  }
  if(pass==2){
    if(any(greaterThan(abs(qp),extent))) discard;
    float r=length(gl_PointCoord-.5)*2.;
    float head=smoothstep(.87,1.,edge);
    vec3 ink=mix(vec3(.34,.135,.04),vec3(1.,.31,.028),smoothstep(.38,.95,edge));
    ink=mix(ink,vec3(1.,1.,.89),head*(1.-smoothstep(.15,.57,r)));
    pixel=vec4(ink,edge*(.5+.5*head)*(1.-smoothstep(.36,.93,r)));
    return;
  }
  float q=qp.x,p=qp.y,h=H(qp);
  vec2 grad=vec2(sin(q)-2.*field.x*sin(2.*q-field.y),p);
  vec3 N=normalize(vec3(-relief*grad,1));
  vec3 key=normalize(vec3(-.84,.19,.86));
  vec3 V=vec3(0,0,1);
  vec3 n=view(N);
  vec3 L=view(key);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
  if(face>0){
    vec3 side=face<3?vec3(0,face==1?-1.:1.,0):vec3(face==3?-1.:1.,0,0);
    float shine=pow(.5+.5*cos(q*1.6+p*.7),6.);
    vec3 c=vec3(.23,.25,.26)*(.72+.56*side.x+.47*shine);
    c+=.51*line(edge,fwidth(edge),.85)+.26*line(edge-.8,fwidth(edge),.46);
    pixel=vec4(c+grain*.04,1.);
    return;
  }

  // Horizon occlusion on the convex floor of the energy well.
  float occ=0.;
  for(int i=0;i<8;i++){
    vec2 d=rot(float(i)*.785398)*vec2(1.85,0);
    vec2 v=clamp(qp+d,-extent,extent)-qp;
    vec3 delta=vec3(v,relief*(H(v+qp)-h));
    occ+=max(0.,dot(N,delta)/max(.2,length(delta)));
  }
  float ao=exp(-.37*occ);
  vec3 base=mix(vec3(.074,.133,.172),vec3(.89,.869,.79),smoothstep(-.73,1.54,h));
  vec3 R=reflect(-V,n);
  float spec=pow(max(0.,dot(n,normalize(V+L))),27.);
  float strip=smoothstep(.73,.98,R.x)*smoothstep(-.6,.34,R.y);
  vec3 c=base*(.29+1.08*max(0.,dot(N,key))+.08*n.y);
  c+=vec3(.95,.97,1.)*(.45*spec+.32*strip+.2*pow(1.-clamp(n.z,0.,1.),3.));
  c=pow(1.-exp(-1.58*c*ao),vec3(.4545));
  vec2 grid=qp*vec2(4./3.14159265,2.);
  vec2 delta=abs(fract(grid+.5)-.5)/max(fwidth(grid),vec2(.0001));
  c*=.89+.11*smoothstep(.0,.79,min(delta.x,delta.y));
  float w=fwidth(h);
  float fine=line(fract(h*6.+.5)-.5,w*6.,max(.39,.006*field.w));
  float major=line(fract(h*1.5+.5)-.5,w*1.5,max(.55,.009*field.w));
  c*=1.-max(.32*fine*(1.-smoothstep(.04,.12,w)),.53*major);
  float sep=line(h-field.z,w,max(.93,.025*field.w));
  c=mix(c,vec3(.91,.185,.052),sep);
  pixel=vec4(c+grain*.024,1.);
}`;

export default {
  id: 'hamiltonian',
  num: '08',
  title: 'Hamiltonian phase flow',
  equation: 'q̇ = ∂H/∂p,  ṗ = −∂H/∂q',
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
    const loc = name => gl.getUniformLocation(program,name);
    const field=loc('field'), aim=loc('aim'), scale=loc('scale'), pass=loc('pass');
    const vao=gl.createVertexArray(), buffer=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(0);
    gl.bindVertexArray(null);

    const count=43, samples=21, tau=2*Math.PI, omega=.42;
    const trail=new Float32Array(count*samples*3);
    const initial=Array.from({length:count},(_,i)=>[
      tau*((i*.75487766+.1)%1-.5),5.1*((i*.56984029+.2)%1-.5)
    ]);
    let last=0, particles=initial.map(pair=>pair.slice());
    function force(q,t,a) {
      return -Math.sin(q)+2*a*Math.sin(2*q-omega*t);
    }
    function flow(t,a) {
      // Kick-drift-kick, then integrate short tails backwards from each head.
      if(t<last) {
        particles=initial.map(pair=>pair.slice());
        last=0;
      }
      const dt=t-last, steps=Math.ceil(Math.abs(dt)*100), step=dt/(steps||1);
      let k=trail.length;
      for (const state of particles) {
        let [q,p]=state;
        for (let i=0;i<steps;i++) {
          p+=.5*step*force(q,last+i*step,a);
          q+=step*p;
          p+=.5*step*force(q,last+(i+1)*step,a);
        }
        q-=tau*Math.round(q/tau);
        state[0]=q;
        state[1]=p;
        for(let j=0;j<samples;j++){
          trail[--k]=1-j/samples;
          trail[--k]=p;
          trail[--k]=q;
          p-=.005*force(q,t-j*.01,a);
          q-=.01*p;
          p-=.005*force(q,t-(j+1)*.01,a);
        }
      }
      last=t;
    }
    // Resolve MSAA locally because the stage's default buffer is single-sample.
    const attrs = gl.getContextAttributes();
    const fmt = attrs.alpha ? gl.RGBA8 : gl.RGB8;
    const fb = attrs.antialias ? null : gl.createFramebuffer(), rgb = gl.createRenderbuffer(), z = gl.createRenderbuffer();
    let width, height;
    return {
      render(gl,{w,h,time:t,pointer:[x,y],reducedMotion}) {
        if(reducedMotion) t=0;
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
        const a=.154+.061*x, phase=omega*t;
        let q=Math.PI;
        for(let i=0;i<7;i++)
          q+=force(q,t,a)/(Math.cos(q)-4*a*Math.cos(2*q-phase));
        const saddle=-Math.cos(q)+a*Math.cos(2*q-phase);
        const s=Math.min(w/11.8,h/9.84);
        gl.uniform4f(field,a,phase,saddle,s);
        gl.uniform2f(scale,2*s/w,2*s/h);
        gl.uniform2f(aim,x,y);
        gl.bindVertexArray(vao);
        gl.disableVertexAttribArray(0);
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1i(pass,0);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        gl.uniform1i(pass,1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,386,116);
        flow(t,a);
        gl.enableVertexAttribArray(0);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,trail,gl.DYNAMIC_DRAW);
        gl.uniform1i(pass,2);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArraysInstanced(gl.POINTS,0,trail.length/3,3);
        if (fb) {
          gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
          gl.drawBuffers([gl.BACK]);
          gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(null);
      },
      dispose(gl) {
        gl.deleteBuffer(buffer);
        gl.deleteVertexArray(vao);
        gl.useProgram(null);
        gl.deleteProgram(program);
        gl.deleteRenderbuffer(rgb);
        gl.deleteRenderbuffer(z);
        gl.deleteFramebuffer(fb);
      }
    };
  },
  fallback(ctx,w,h) {
    ctx.fillStyle='#f8f8f4';
    ctx.fillRect(0,0,w,h);
    ctx.save();
    const s=Math.min(w/10.6,h/7);
    ctx.translate(w/2,h/2);
    ctx.scale(s,-s);
    for(let j=-4;j<=12;j++){
      ctx.strokeStyle=j===5?'#da3519':'#495561';
      ctx.lineWidth=(j===5?2:1)/s;
      for(const sign of [-1,1]){
        ctx.beginPath();
        let prev;
        const step=.008;
        for(let q=-4.8;q<4.8;q+=step){
          const p2=2*(j/5+.154+Math.cos(q)-.154*Math.cos(2*q));
          if(prev*p2<0){
            const turn=q-step*p2/(p2-prev);
            if(p2<0) ctx.lineTo(turn,0);
            else ctx.moveTo(turn,0);
          }
          if(p2>=0) ctx.lineTo(q,sign*Math.sqrt(p2));
          prev=p2;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
};

// Velocity is measured in grid cells per second. Dye is a pair of independent
// scalar fields, so palette edits also recolor smoke that has already been drawn.
const simulation = `
uniform vec2 dx, point, previous, force;
uniform float dt,ratio,brush,ink,mode,emit,autoOn,spin,lift,drag,dissipation,strength;
uniform sampler2D velocity,aux,original;
vec2 metric(vec2 p){return p*vec2(ratio,1.);}
float bell(vec2 p,float r){p/=r;return exp(-dot(p,p));}
float mark(){vec2 v=metric(point-previous),p=metric(uv-previous);
 return bell(p-v*clamp(dot(v,p)/max(dot(v,v),1.e-8),0.,1.),brush);}
vec2 nozzle(float s){float a=time*1.06;return vec2(.5+s*(.29+.075*sin(a*.82+s)),.5+s*(.135+.124*sin(a*1.17+1.))+.052*cos(1.63*a+s));}
vec2 blow(float s){return vec2(-s*(.58+.24*cos(time*1.52+s)),s*(.17+.34*cos(time*1.44))+.14*sin(time*1.91+s));}
vec2 perp(vec2 p){return vec2(-p.y,p.x);}
`;
const fluidShaders = [
  // 3: A deterministic initial condition for a useful first frame, even when paused.
  `uniform float initialVelocity;
vec2 bend(vec2 p,vec2 center,float width,float turn){
 vec2 d=p-center;float a=turn*bell(d,width);return center+mat2(cos(a),sin(a),-sin(a),cos(a))*d;}
void main(){vec2 p=metric(uv-.5);p.x*=1.78/ratio;
 if(initialVelocity>.5){vec2 a=p-vec2(-.19,.05),b=p-vec2(.24,-.10);
 vec2 v=perp(a)*bell(a,.35)*2.3+perp(b)*bell(b,.31)*2.85;
 v+=.08*vec2(sin(23.*p.y),cos(17.*p.x));outColor=vec4(v/dx.y,0,1);return;}
 vec2 q=p;
 for(int i=0;i<4;i++){float f=exp2(float(i));q+=.018/f*vec2(noise(q*12.*f),noise(q*12.*f+55.))-.009/f;}
 q=bend(q,vec2(-.43,-.06),.17,-3.6);q=bend(q,vec2(.37,.09),.193,-4.4);
 q=bend(q,vec2(-.045,.055),.27,4.4);
 float noiseField=noise(q*vec2(6.,11.))+.55*noise(q*23.)+.22*noise(q*45.)+.1*noise(q*96.);
 float v=q.y-.155*sin(q.x*5.7)-.055*sin(12.*q.x+1.5)-.117*(noiseField-.9);
 float threads=.5+.32*sin(152.*v+noiseField*10.)+.12*sin(v*351.)+.14*noise(q*74.);
 float d=(.25+threads*.64)*exp(-v*v*46.)*(.67+.33*sin(q.x*16.+.8+noiseField*4.));
 d*=(1.-smoothstep(.32,.83,abs(q.x)));float a=smoothstep(-.08,.09,q.x+v*.45);
 outColor=vec4(d*(1.-a),d*a,0,1);}`,
  // 4: Semi-Lagrangian velocity transport, continuous emitters and pointer force.
  `void main(){vec2 v=texture(tex,uv).xy;vec2 mid=texture(tex,uv-.5*dt*v*dx).xy;
 v=texture(tex,uv-dt*mid*dx).xy*exp(-dt*drag);
 float density=dot(texture(aux,uv).xy,vec2(1));v.y+=lift*dt*density/dx.y;
 for(int i=0;i<2;i++){float s=float(i)*2.-1.;vec2 d=metric(uv-nozzle(s));
 float r=brush*1.25+.009;vec2 jet=blow(s);float n=noise(uv*29.+time*1.86);
 v+=dt*autoOn*bell(d,r)*(jet*strength+perp(normalize(jet))*(n-.5)*1.45)*24./dx.y;}
 if(emit>.0&&mode<1.5){vec2 aim=force;if(length(aim)<.015&&mode<.5)aim=vec2(.09*sin(time*3.),.42);
 v+=dt*mark()*aim*strength*32./dx.y;}
 v=clamp(v,vec2(-2.1/dx.y),vec2(2.1/dx.y));outColor=vec4(v,0.,1.);}`,
  // 5: Curl.
  `void main(){vec2 h=vec2(dx.x,0),k=vec2(0,dx.y);float c=texture(tex,uv+h).y-texture(tex,uv-h).y-texture(tex,uv+k).x+texture(tex,uv-k).x;outColor=vec4(.5*c,0,0,1);}`,
  // 6: Vorticity confinement, pushing energy back into small eddies.
  `void main(){vec2 h=vec2(dx.x,0),k=vec2(0,dx.y);vec2 grad=vec2(abs(texture(aux,uv+h).x)-abs(texture(aux,uv-h).x),abs(texture(aux,uv+k).x)-abs(texture(aux,uv-k).x));
 vec2 v=texture(tex,uv).xy-dt*spin*perp(grad)/(length(grad)+.001)*texture(aux,uv).x;
 outColor=vec4(clamp(v,vec2(-2./dx.y),vec2(2./dx.y)),0,1);}`,
  // 7: Divergence with reflecting walls.
  `void main(){vec2 h=vec2(dx.x,0),k=vec2(0,dx.y);vec2 v=texture(tex,uv).xy;
 float l=uv.x<dx.x?-v.x:texture(tex,uv-h).x,r=uv.x>1.-dx.x?-v.x:texture(tex,uv+h).x;
 float b=uv.y<dx.y?-v.y:texture(tex,uv-k).y,t=uv.y>1.-dx.y?-v.y:texture(tex,uv+k).y;
 outColor=vec4(.5*(r-l+t-b),0,0,1);}`,
  // 8: Jacobi iteration. Warm start from a damped previous pressure field.
  `uniform float keep;void main(){vec2 h=vec2(dx.x,0),k=vec2(0,dx.y);
 float p=texture(tex,uv+h).x+texture(tex,uv-h).x+texture(tex,uv+k).x+texture(tex,uv-k).x;
 outColor=vec4(.25*(p*keep-texture(aux,uv).x),0,0,1);}`,
  // 9: Pressure projection.
  `void main(){vec2 h=vec2(dx.x,0),k=vec2(0,dx.y);vec2 dp=vec2(texture(aux,uv+h).x-texture(aux,uv-h).x,texture(aux,uv+k).x-texture(aux,uv-k).x);
 vec2 v=texture(tex,uv).xy-.5*dp;v*=smoothstep(vec2(0),dx*3.,min(uv,1.-uv));outColor=vec4(v,0,1);}`,
  // 10: Transport the dye using a midpoint backtrace.
  `void main(){vec2 v=texture(velocity,uv).xy*dx*dt;vec2 p=uv-dt*dx*texture(velocity,uv-.5*v).xy;outColor=texture(tex,p);}`,
  // 11: Local-extrema-limited MacCormack correction, sources and exponential fade.
  `uniform float correct;void main(){vec2 dye=texture(tex,uv).xy;
 if(correct>.0){vec2 v=texture(velocity,uv).xy*dx*dt;vec2 p=uv-dt*dx*texture(velocity,uv-.5*v).xy;
 vec2 back=texture(tex,uv+dt*dx*texture(velocity,uv+.5*v).xy).xy;
 vec2 pix=1./vec2(textureSize(original,0));vec2 o=(floor(p/pix-.5)+.5)*pix;
 vec2 a=texture(original,o).xy,b=texture(original,o+vec2(pix.x,0)).xy;
 vec2 c=texture(original,o+vec2(0,pix.y)).xy,d=texture(original,o+pix).xy;
 dye=clamp(dye+.44*(texture(original,uv).xy-back),min(min(a,b),min(c,d)),max(max(a,b),max(c,d)));}
 float nearEdge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 dye*=exp(-dt*(dissipation+3.*(1.-smoothstep(.0,.14,nearEdge))));
 if(autoOn>.0){for(int i=0;i<2;i++){float s=float(i)*2.-1.;vec2 d=metric(uv-nozzle(s));
 float flow=.42+.58*noise(uv*113.+vec2(time*4.,0.));
 float r=brush*.82;float src=bell(d,r)*flow*(.51+.53*noise(uv*67.+vec2(-time*2.,time*3.)))+bell(d+perp(blow(s))*r*1.45,r*.32)*.68;
 dye[i]+=dt*ink*src*(9.5+3.*sin(time*4.4+s));}}
 if(emit>.0){if(mode<.5){float w=.5+.5*sin(time*1.79+point.x*4.);
 dye+=vec2(1.-w,w)*mark()*dt*ink*7.;}else if(mode>1.5)dye*=1.-smoothstep(.008,.52,mark());}
 outColor=vec4(min(dye,vec2(2.8)),0,1);}`,
  // 12: Resample preserved state on resize or quality change.
  `uniform float gain;void main(){outColor=texture(tex,uv)*gain;}`,
].map((body) => common + simulation + body);

class SmokeField {
  constructor(renderer) {
    this.r = renderer;
    this.g = renderer.gl;
    this.clock = 0;
    this.buffers = [];
    this.pointer = null;
    this.automatic = true;
    this.mode = 0;
    this.tier = -1;
    this.motion = 0;
  }
  allocate(x, y, one = false) {
    const g = this.g,
      t = this.r.texture(),
      fb = g.createFramebuffer();
    g.texStorage2D(g.TEXTURE_2D, 1, one ? g.R16F : g.RG16F, x, y);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(
      g.FRAMEBUFFER,
      g.COLOR_ATTACHMENT0,
      g.TEXTURE_2D,
      t,
      0,
    );
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
      throw Error("当前设备无法建立浮点流体缓冲，请开启浏览器硬件加速。");
    let buf = { x, y, t, fb };
    this.buffers.push(buf);
    return buf;
  }
  configure(aspect, tier) {
    const g = this.g;
    aspect = Math.max(0.25, Math.min(4, aspect));
    const [cells, iter, density] = [
      [13000, 8, 2],
      [35000, 15, 3],
      [65000, 24, 4],
    ][tier];
    let y = Math.round(Math.sqrt(cells / aspect)),
      x = Math.round(y * aspect);
    if (this.x === x && this.y === y && this.tier === tier) return;
    let old = this.buffers,
      v = this.v?.[0],
      d = this.d?.[0];
    this.buffers = [];
    this.x = x;
    this.y = y;
    this.tier = tier;
    this.iters = iter;
    this.v = [this.allocate(x, y), this.allocate(x, y)];
    this.p = [this.allocate(x, y, true), this.allocate(x, y, true)];
    this.tmp = this.allocate(x, y, true);
    this.d = Array.from({ length: 3 }, () =>
      this.allocate(x * density, y * density),
    );
    if (d) {
      this.r.pass(12, this.d[0], { tex: d.t }, { gain: 1 });
      this.r.pass(12, this.v[0], { tex: v.t }, { gain: y / v.y });
    } else this.seed();
    for (const b of old) {
      g.deleteFramebuffer(b.fb);
      g.deleteTexture(b.t);
    }
  }
  clear() {
    const g = this.g;
    g.clearColor(0, 0, 0, 0);
    for (let b of this.buffers) {
      g.bindFramebuffer(g.FRAMEBUFFER, b.fb);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    this.clock = 0;
    this.pointer = null;
  }
  seed() {
    this.clear();
    let params = { dx: [1 / this.x, 1 / this.y], ratio: this.x / this.y };
    this.r.pass(3, this.d[0], {}, { ...params, initialVelocity: 0 });
    this.r.pass(3, this.v[0], {}, { ...params, initialVelocity: 1 });
  }
  step(delta, settings) {
    let dt = (Math.max(0.001, Math.min(delta, 0.034)) * settings.speed) / 100;
    this.clock += dt;
    let a = this.pointer,
      point = a?.position || [0, 0],
      previous = a?.last || point;
    let ratio = this.x / this.y,
      force = [
        ((point[0] - previous[0]) * ratio) / Math.max(dt, 0.012),
        (point[1] - previous[1]) / Math.max(dt, 0.012),
      ];
    let factor = 1 / Math.max(1, Math.hypot(...force) * 0.65);
    force = force.map((k) => k * factor);
    const uniform = {
      dt,
      dx: [1 / this.x, 1 / this.y],
      ratio,
      time: this.clock,
      brush: settings.radius * 0.0011,
      ink: settings.density * 0.021,
      mode: this.mode,
      emit: a ? 1 : 0,
      autoOn: +this.automatic,
      point,
      previous,
      force,
      strength: settings.power * 0.018,
      spin: settings.curl * 0.27,
      lift: settings.rise * 0.007,
      drag: 1.05,
      dissipation: 0.12 + settings.loss * 0.017,
    };
    if (a) {
      a.last = point;
      if (a.end) this.pointer = null;
    }
    const draw = (id, dest, tex, extras = {}, params = uniform) =>
      this.r.pass(id, dest, { tex: tex.t, ...extras }, params);
    const { v, d, p, tmp } = this;
    draw(4, v[1], v[0], { aux: d[0].t });
    v.reverse();
    if (settings.curl) {
      draw(5, tmp, v[0]);
      draw(6, v[1], v[0], { aux: tmp.t });
      v.reverse();
    }
    draw(7, tmp, v[0]);
    for (let i = 0; i < this.iters; i++) {
      draw(
        8,
        p[1],
        p[0],
        { aux: tmp.t },
        { dx: uniform.dx, keep: i === 0 ? 0.77 : 1 },
      );
      p.reverse();
    }
    draw(9, v[1], v[0], { aux: p[0].t });
    v.reverse();
    draw(10, d[1], d[0], { velocity: v[0].t });
    draw(
      11,
      d[2],
      d[1],
      { velocity: v[0].t, original: d[0].t },
      { ...uniform, correct: this.tier > 0 ? 1 : 0 },
    );
    [d[0], d[2]] = [d[2], d[0]];
  }
}

// Full-screen WebGL 2 render graph. Input textures are in display RGB.
const vertex = `#version 300 es
out vec2 uv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0,1);}`;
const common = `#version 300 es
precision highp float;
in vec2 uv;out vec4 outColor;
uniform sampler2D tex;uniform vec2 size;uniform float time;
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;
const lake =
  common +
  `
uniform float photo,bg,opacity;
uniform sampler2D pigment;
uniform vec3 colorA,colorB;
vec3 combine(vec3 ground){
 vec2 px=1./vec2(textureSize(pigment,0));
 vec2 m=texture(pigment,uv).rg;float density=m.x+m.y;
 vec3 tone=(m.x*colorA+m.y*colorB)/max(density,.0001);
 vec2 v=px*vec2(1.,1.8);
 float slope=dot(texture(pigment,uv+v).xy-texture(pigment,uv-v).xy,vec2(1.));
 float fine=dot(texture(pigment,uv+v*3.).xy-texture(pigment,uv-v*3.).xy,vec2(1.));
 float light=clamp(.86+2.15*slope+.62*fine,.29,1.44);
 float n=noise(uv*vec2(307.,169.)+time*.58);
 float power=density*(2.75+.55*n)*light;
 vec3 smoke=tone*(1.-exp(-power))*1.24+mix(tone,vec3(1),.8)*.66*smoothstep(.54,2.5,power);
 return ground*exp(-density*3.*opacity)+smoke*opacity;
}
const vec3 gold=vec3(1.,.345,.064);
vec3 ridge(vec2 p){return texture(tex,vec2(.5+p.x*.455,clamp(p.y*1.46,.002,.998))).rgb;}
vec3 gate(vec2 p,float fog){
 float r=length(p-vec2(0.,.222));float d=abs(r-.184);
 float halo=.46*exp(-d*33.)+.5*exp(-d*105.)+.15*exp(-d*9.);
 float line=1.-smoothstep(.002,.0038+1./size.y,d);
 return gold*halo*(.78+.45*fog)+vec3(1.,.86,.53)*line*1.32+gold*exp(-d*260.)*.45;
}
void main(){
 if(bg<.5){outColor=vec4(combine(vec3(.031,.034,.048)),1);return;}
 if(photo>.5){outColor=vec4(combine(texture(tex,uv).rgb),1);return;}
 float ar=size.x/size.y;vec2 p=(uv-vec2(.5,.37))*vec2(ar,1.);p*=min(1.,2.16/ar);
 float t=time*.42;
 float mist=noise(p*vec2(8.,41.)+vec2(.16*t,0.))*.6+noise(p*vec2(21.,73.)-.23*t)*.3+noise(p*vec2(64.,164.)+.13*t)*.1;
 vec3 c;
 if(p.y>=0.){
 c=ridge(p);
 float haze=exp(-abs(p.y-.04)*18.)*(.15+.75*mist);
 c+=vec3(.24,.232,.207)*haze*exp(-abs(p.x)*3.);
 c+=gate(p,mist);
 c+=gold*.115*exp(-length(p*vec2(1.35,4.))*4.2);
 }else{
 float z=-p.y;
 vec2 s=vec2(p.x/(z+.064)*6.,14./(.125+z));
 float a=noise(s*vec2(.48,1.9)+vec2(-.7*t,t));
 float b=noise(s*vec2(1.3,4.)+vec2(t*.9,1.7*t)+a*2.);
 float f=noise(s*vec2(2.,8.)+vec2(-1.3*t,2.*t)+b);
 float coarse=noise(s*vec2(.15,.78)+vec2(.4*t,-t*.69));
 float wave=(a-.5)*.65+(b-.5)*.43+(f-.5)*.25+(coarse-.5)*.45;
 vec2 q=vec2(p.x+(b-.5)*(.024+z*.14),max(.003,z+wave*(.45+z)*z*1.7));
 vec3 sky=ridge(q);
 c=sky*(.83-.54*z)+vec3(.028,.041,.055)+vec3(.075,.09,.097)*wave;
 float refl=abs(length(q-vec2(0.,.235))-.184);
 float factor=exp(-refl*48.)*.72+exp(-refl*195.)*1.35;
 float trail=exp(-abs(p.x)*10.)*(.18+max(0.,a+b+f-1.58)*1.33);
 c+=gold*(factor*(.86+.55*b)+trail)*smoothstep(.0,.06,z)*(1.-z*1.28);
 c+=gold*exp(-z*26.-abs(p.x)*9.)*(.24+wave*.3);
 c+=vec3(1.,.78,.44)*.69*pow(max(0.,1.-refl*123.),3.)*(1.-z);
 c+=vec3(.19,.23,.28)*max(0.,wave-.14)*(.28+coarse);
 }
 outColor=vec4(combine(max(c,0.)),1.);
}`;
const blur =
  common +
  `
uniform vec2 stepUV;uniform float cutoff;
vec3 sampleAt(vec2 p){vec3 c=texture(tex,p).rgb;return c*smoothstep(cutoff-.14,cutoff+.14,max(c.r,max(c.b,c.g)));}
void main(){vec3 rgb=.227027*sampleAt(uv);
 for(int i=1;i<3;i++){float d=i==1?1.384615:3.230769;float w=i==1?.316216:.070270;rgb+=w*(sampleAt(uv+d*stepUV)+sampleAt(uv-d*stepUV));}outColor=vec4(rgb,1);}`;
const grade =
  common +
  `
uniform sampler2D bloomA,bloomB,bloomC;
uniform float exposure,contrast,saturation,warmth,bloom,grain,vignette,split,fade;
void main(){vec3 c=texture(tex,uv).rgb;
 if(uv.x<split){outColor=vec4(c,1);return;}
 vec3 glow=.29*texture(bloomA,uv).rgb+.34*texture(bloomB,uv).rgb+.37*texture(bloomC,uv).rgb;
 c+=glow*bloom*.009;
 c*=exp2(exposure*.58);c*=vec3(1.+warmth*.006,1.+warmth*.00085,1.-warmth*.005);
 float lum=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lum),c,1.+saturation*.01);
 c=(c-.36)*(1.+contrast*.008)+.36;
 c=c*(1.-fade*.003)+vec3(.00185,.00195,.0021)*fade;
 vec2 delta=(uv-.5)*1.414;c*=1.-vignette*.0103*smoothstep(.16,1.,length(delta));
 vec2 pixel=gl_FragCoord.xy+mod(floor(time*24.),1000.);
 c+=grain*.00165*(hash(pixel)+hash(pixel+vec2(15,71))-1.);
 outColor=vec4(clamp(c,0.,1.),1.);
}`;
class LumaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const g = (this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
      depth: false,
    }));
    if (!g)
      throw Error(
        "当前环境没有可用的 WebGL 2，请在启用硬件加速的浏览器中打开。",
      );
    this.float = !!g.getExtension("EXT_color_buffer_float");
    if (!this.float)
      throw Error(
        "流体渲染需要支持浮点颜色缓冲的 WebGL 2 浏览器。请检查硬件加速设置。",
      );
    this.pool = [];
    const compile = (type, s) => {
      let sh = g.createShader(type);
      g.shaderSource(sh, s);
      g.compileShader(sh);
      if (!g.getShaderParameter(sh, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(sh));
      return sh;
    };
    const v = compile(g.VERTEX_SHADER, vertex);
    this.programs = [lake, blur, grade, ...fluidShaders].map((src) => {
      let p = g.createProgram(),
        f = compile(g.FRAGMENT_SHADER, src);
      g.attachShader(p, v);
      g.attachShader(p, f);
      g.linkProgram(p);
      g.deleteShader(f);
      if (!g.getProgramParameter(p, g.LINK_STATUS))
        throw Error(g.getProgramInfoLog(p));
      let u = {};
      for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) {
        let n = g.getActiveUniform(p, i).name;
        u[n] = g.getUniformLocation(p, n);
      }
      return { p, u };
    });
    g.deleteShader(v);
    this.input = this.texture();
    this.smoke = new SmokeField(this);
    this.bg = 0;
    this.max = Math.min(g.getParameter(g.MAX_TEXTURE_SIZE), 4096);
  }
  texture() {
    const g = this.gl,
      t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (let param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
      g.texParameteri(g.TEXTURE_2D, param, g.LINEAR);
    for (let param of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(g.TEXTURE_2D, param, g.CLAMP_TO_EDGE);
    return t;
  }
  source(img, photo) {
    let g = this.gl;
    g.bindTexture(g.TEXTURE_2D, this.input);
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    this.photo = +photo;
  }
  resize(w, h) {
    let g = this.gl;
    if (this.pool.length && w === this.canvas.width && h === this.canvas.height)
      return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.pool.forEach((x) => {
      g.deleteFramebuffer(x.fb);
      g.deleteTexture(x.t);
    });
    this.pool = [1, 2, 2, 4, 4, 8, 8].map((k) => {
      const t = this.texture(),
        fb = g.createFramebuffer(),
        x = Math.max(1, Math.round(w / k)),
        y = Math.max(1, Math.round(h / k));
      g.texStorage2D(g.TEXTURE_2D, 1, this.float ? g.RGBA16F : g.RGBA8, x, y);
      g.bindFramebuffer(g.FRAMEBUFFER, fb);
      g.framebufferTexture2D(
        g.FRAMEBUFFER,
        g.COLOR_ATTACHMENT0,
        g.TEXTURE_2D,
        t,
        0,
      );
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
        throw Error("无法分配画面缓冲，请降低分辨率。");
      return { t, fb, x, y };
    });
  }
  pass(index, dest, textures, values) {
    let g = this.gl,
      { p, u } = this.programs[index];
    g.useProgram(p);
    g.bindFramebuffer(g.FRAMEBUFFER, dest?.fb || null);
    g.viewport(
      0,
      0,
      dest?.x || this.canvas.width,
      dest?.y || this.canvas.height,
    );
    let i = 0;
    for (let name in textures) {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, textures[name]);
      g.uniform1i(u[name], i++);
    }
    for (let name in values)
      if (name in u) {
        let v = values[name];
        if (Array.isArray(v))
          v.length === 3 ? g.uniform3fv(u[name], v) : g.uniform2fv(u[name], v);
        else g.uniform1f(u[name], v);
      }
    g.drawArrays(g.TRIANGLES, 0, 3);
  }
  render(look, time, split = 0) {
    const p = this.pool;
    this.pass(
      0,
      p[0],
      { tex: this.input, pigment: this.smoke.d[0].t },
      {
        photo: this.photo,
        bg: this.bg,
        opacity: look.opacity / 100,
        colorA: look.colorA,
        colorB: look.colorB,
        time,
        size: [this.canvas.width, this.canvas.height],
      },
    );
    for (let i = 1; i <= 6; i++) {
      let r =
        (i < 3 ? 1.15 : i < 5 ? 1.85 : 2.8) *
        Math.max(0.34, this.canvas.height / 880);
      this.pass(
        1,
        p[i],
        { tex: p[i - 1].t },
        {
          stepUV: i % 2 ? [r / p[i].x, 0] : [0, r / p[i].y],
          cutoff: i === 1 ? look.threshold / 100 : -1,
        },
      );
    }
    this.pass(
      2,
      null,
      { tex: p[0].t, bloomA: p[2].t, bloomB: p[4].t, bloomC: p[6].t },
      { ...look, time, split },
    );
  }
}

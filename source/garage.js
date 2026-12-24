// B1: a shared live monitor, showroom turntable and a shallow reflected floor.
const bay = new T.Scene(),
  garageCam = new T.PerspectiveCamera(40, 1, 0.04, 85),
  reverseCam = garageCam.clone();
const vehicleRoots = [],
  coatColors = [
    "#fc6020",
    "#dfe5f2",
    "#6cbea5",
    "#4572d6",
    "#b8b0fc",
    "#222831",
  ];
const paintNames = ["熔橙", "霜银", "薄荷绿", "深海蓝", "丁香紫", "石墨黑"];
let garageZoom = 1,
  turn = -0.86,
  pitch = 0.28,
  bayFloor,
  reflection,
  plinth,
  spin = -0.86;
const repaint = (model, color) =>
  model.traverse((o) => {
    if (o.isMesh && o.material.name === "Paint") o.material.color.set(color);
  });
function graphic(width, height, paint) {
  return lit("#fff", { map: tex(width, height, paint) });
}
function garageResize() {
  garageCam.aspect = innerWidth / innerHeight;
  bay.getObjectByName("wallMark").visible = garageCam.aspect >= 1;
  garageCam.updateProjectionMatrix();
  reflection?.dispose();
  let scale = [0.28, 0.5, 0.68][+$("quality").value];
  reflection = new T.WebGLRenderTarget(
    Math.ceil(canvas.width * scale),
    Math.ceil(canvas.height * scale),
  );
  if (bayFloor) bayFloor.material.uniforms.mirror.value = reflection.texture;
}
function createFloor() {
  let noise = grain("#888888");
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  const m = new T.ShaderMaterial({
    uniforms: {
      mirror: { value: null },
      noise: { value: noise },
      rot: { value: 0 },
    },
    vertexShader: `varying vec4 projected;varying vec2 xz;void main(){xz=position.xz;projected=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=projected;}`,
    fragmentShader: `
 uniform sampler2D mirror,noise;uniform float rot;varying vec4 projected;varying vec2 xz;
 void main(){vec2 st=projected.xy/projected.w*.5+.5;st.y=1.-st.y;
 vec2 grit=texture2D(noise,xz*.11).rg-.24;grit+=texture2D(noise,xz*.052).gb-.24;
 vec2 uv=st+grit*.031; vec3 img=texture2D(mirror,uv).rgb*.4+texture2D(mirror,uv+vec2(.002,.005)).rgb*.3+texture2D(mirror,uv-vec2(.002,.005)).rgb*.3;
 float d=length(xz);vec2 seam=abs(fract(xz*.34)-.5);float joint=smoothstep(.001,.006,min(seam.x,seam.y));vec3 c=vec3(.075,.087,.115)*(.54+.46*joint+grit.r*.57);c+=img*.25;
 float loop=1.-smoothstep(.008,.018,abs(d-2.96));float rim=1.-smoothstep(.006,.013,abs(d-3.17));float a=atan(xz.y,xz.x);
 c=mix(c,vec3(.83,.83,.815),.51*rim*step(.8,fract(a*38.197)));c+=vec3(1.,.212,.031)*(loop+.16*exp(-17.*abs(d-2.96)));
 vec2 p=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*xz;
 c*=1.-.91*exp(-pow(abs(p.x)/1.34,4.)-pow(abs(p.y)/2.59,6.));
 c+=vec3(.6,.015,.009)*exp(-4.*abs(p.y-2.29)-pow(abs(p.x),4.))*.45;
 gl_FragColor=vec4(c,1.);}`,
  });
  bayFloor = mesh(
    bay,
    new T.PlaneGeometry(40, 40).rotateX(-PI / 2),
    m,
    0,
    -0.015,
    0,
  );
}
function warehouse() {
  bay.background = new T.Color("#202432");
  bay.environment = studioReflection();
  bay.environmentIntensity = 1.1;
  const cement = mat("#fff", { map: grain("#606574") }),
    graphite = "#242832",
    aluminum = "#696e79",
    strip = lit("#d4e9ff"),
    rust = lit("#ff6c29");
  box(bay, graphite, 0, 5.94, 0, 25, 0.26, 30);
  box(bay, graphite, 0, 2.95, -6, 23, 6, 0.28);
  for (let i = -5; i <= 5; i++) {
    box(bay, cement, i * 2, 2.82, -5.83, 1.989, 5.93, 0.08);
    for (let y of [0.45, 2.82, 5.35])
      for (let dx of [-0.74, 0.74])
        disc(bay, graphite, i * 2 + dx, y, -5.778, 0.021, 0.02);
    box(bay, graphite, i * 2, 5.54, 0, 0.26, 0.62, 25);
    if (i % 2 === 0) box(bay, strip, i * 2, 5.223, 0, 0.12, 0.045, 20);
  }
  for (let i = 0; i < 4; i++) {
    let y = 4.7 + i * 0.138;
    box(bay, i === 1 ? "#ab4a24" : graphite, 0, y, -5.48, 22, 0.102, 0.11);
    for (let x = -9; x <= 9; x += 3)
      box(bay, aluminum, x, y, -5.48, 0.068, 0.15, 0.153);
  }
  for (let j = 0; j < 3; j++)
    box(
      bay,
      j === 1 ? rust : graphite,
      0,
      0.22 + j * 0.136,
      -5.49,
      23,
      0.046,
      0.042,
    );
  for (let s of [-1, 1]) {
    box(bay, cement, s * 9, 2.8, 0, 0.4, 6.4, 24);
    for (let i = 0; i < 6; i++) {
      let z = i * 3 - 4;
      box(bay, graphite, s * 7.84, 2.71, z, 0.64, 5.72, 0.64);
      box(bay, strip, s * 7.51, 2.19, z, 0.035, 3.7, 0.108);
      box(bay, rust, s * 7.84, 0.81, z, 0.66, 0.45, 0.66);
      box(bay, graphite, 0, 5.456, z, 18, 0.23, 0.27);
    }
    for (let x of [5.12, 5.54]) {
      box(bay, graphite, s * x, 2.24, -5.44, 0.166, 4.45, 0.24);
      box(bay, strip, s * x, 2.39, -5.31, 0.073, 3.71, 0.045);
      glow(bay, s * x, 2.45, -5.12, "#7eaaff", 3.3, 0.37);
    }
    box(bay, "#191b21", s * 4.9, 0.74, -3, 1.7, 1.515, 0.86, 0.055);
    for (let i = 0; i < 6; i++) {
      box(bay, "#434b55", s * 4.9, 0.27 + 0.201 * i, -2.555, 1.6, 0.174, 0.027);
      box(bay, aluminum, s * 4.9, 0.32 + 0.2 * i, -2.525, 1.388, 0.018, 0.023);
    }
    for (let y of [0.15, 0.485, 0.82]) {
      cyl(bay, "#15171e", s * 6.15, y, -2.23, 0.52, 0.308);
      cyl(bay, "#252733", s * 6.15, y, -2.23, 0.525, 0.07);
    }
    let col = s < 0 ? 0x6baeff : 0xff9a52;
    bulb(bay, s * 3, 2.4, -1.65, col, 12.5, 7.4);
  }
  for (let x of [-4.68, 4.66]) {
    for (let z of [-4.66, -1.6, 1.48, 4.56])
      box(bay, lit("#aa9266"), x, 0.001, z, 0.063, 0.004, 2.92);
    for (let j = 0; j < 7; j++)
      box(
        bay,
        lit("#a97746"),
        x + Math.sign(x) * (0.36 + j * 0.198),
        0.004,
        -1.94,
        0.096,
        0.009,
        0.49,
      ).rotation.y = 0.43;
  }
  for (let i = 0; i < 3; i++) {
    let rack = group(bay, 4.46 + i * 0.45, 1.51, -3);
    cyl(rack, graphite, 0, 0.134, 0, 0.107, 0.27);
    cyl(rack, aluminum, 0, 0.274, 0, 0.065, 0.014);
    cyl(rack, i === 1 ? rust : strip, 0, 0.15, 0, 0.109, 0.102);
  }
  const sign = graphic(1200, 420, (c, w, h) => {
    c.fillStyle = "#22242c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ef6625";
    c.fillRect(0, 0, 19, h);
    c.font = "900 italic 252px Arial";
    c.fillText("B1", 76, 290);
    c.fillStyle = "#f5f5ee";
    c.font = "bold 112px Arial";
    c.fillText("LUMA", 485, 203);
    c.font = "bold 57px Arial";
    c.fillText("M O T O R   L A B", 490, 294);
  });
  const board = face(bay, sign, -2.1, 2.725, -5.745, 3.95, 1.383);
  board.name = "wallMark";
  box(bay, "#0c0e15", 2.29, 2.675, -5.39, 3.96, 2.12, 0.13, 0.045);
  face(bay, lit("#fff", { map: screenMap }), 2.29, 2.675, -5.311, 3.82, 2.016);
  for (let s of [-1, 1]) {
    for (let x of [1.75, 2.19])
      box(bay, strip, s * x, 4.68, 0.12, 0.149, 0.04, 6.48);
    box(bay, graphite, s * 1.99, 4.74, 0.12, 0.98, 0.092, 6.7);
  }
  bay.add(new T.HemisphereLight(0xd3e1ff, 0x62585b, 1.28));
  bulb(bay, 0, 4.45, 2.7, 0xffeedd, 20, 10);
  let dl = at(bay, new T.DirectionalLight(0xffedd8, 1.48), -3, 7, 4);
  dl.castShadow = true;
  dl.shadow.mapSize.set(1024, 1024);
  Object.assign(dl.shadow.camera, { left: -14, right: 14, top: 8, bottom: -8 });
  dl.shadow.camera.updateProjectionMatrix();
  dl.shadow.bias = -0.0003;
  dl.shadow.normalBias = 0.013;
  createFloor();
  plinth = group(bay);
}
async function buildGarage() {
  warehouse();
  const badge = graphic(400, 140, (c, w, h) => {
    c.fillStyle = "#14141a";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#faf7e8";
    c.font = "italic bold 84px Arial";
    c.textAlign = "center";
    c.fillText("LUMA", 200, 103);
  });
  vehicleRoots.push(
    ...(await Promise.all(fleet.map((v) => readModel(v.id + "_near")))),
  );
  vehicleRoots.forEach((car, i) => {
    car.name = fleet[i].id;
    car.visible = false;
    plinth.add(car);
    car.traverse((o) => {
      if (o.isMesh) {
        let m = o.material;
        if (m.name === "Paint") {
          m.color.set(paints[i]);
          m.metalness = 0.37;
          m.roughness = 0.21;
        }
        if (m.name === "Tail") m.emissiveIntensity = 2.15;
        if (m.name === "Tint") m.envMapIntensity = 0.27;
      }
    });
    const plate = face(car, badge, 0, 0.422, 2.127, 0.47, 0.164);
    plate.name = "bayPlate";
    for (let side of [-1, 1]) {
      let g = glow(car, side * 0.726, 0.728, 2.24, "#ff2417", 1.04, 0.46);
      g.name = "bayFlare";
    }
  });
}
function garageFrame(dt) {
  let ar = innerWidth / innerHeight;
  spin += (turn - spin) * (1 - Math.exp(-10 * dt));
  plinth.rotation.y = spin;
  bayFloor.material.uniforms.rot.value = spin;
  const distance =
    (ar < 1 ? Math.max(7.4, 6.22 / ar) : Math.max(7.92, 8.0 / ar)) * garageZoom;
  garageCam.position.set(
    0,
    Math.sin(pitch) * distance + 0.63,
    Math.cos(pitch) * distance,
  );
  garageCam.lookAt(0, ar < 1 ? 0.73 : 0.92, 0);
  garageCam.fov = ar < 1 ? 47 : ar > 2 ? 34 : 39;
  garageCam.updateProjectionMatrix();
  reverseCam.copy(garageCam);
  reverseCam.position.y *= -1;
  reverseCam.rotation.x *= -1;
  reverseCam.rotation.z *= -1;
  bayFloor.visible = false;
  renderer.setRenderTarget(reflection);
  renderer.render(bay, reverseCam);
  bayFloor.visible = true;
  composite(bay, garageCam, {
    bloom: Math.min(80, 22 + +$("bloom").value * 0.45),
    contrast: 10,
    vignette: 39,
  });
}
function turnStart(e) {
  drag = { x: e.clientX, y: e.clientY, turn, pitch };
}
function turnMove(e) {
  turn = drag.turn + (e.clientX - drag.x) * 0.009;
  pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.004, 0.055, 0.584);
}

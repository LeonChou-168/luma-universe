// LUMA Space / all distances are in metres. +Z faces the visitor.
const T = THREE,
  PI = Math.PI,
  V = (...v) => new T.Vector3(...v),
  tau = 2 * PI;
let seed = 154;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(44, 1, 0.045, 100);
scene.background = new T.Color(0x151524);
function at(p, m, x, y, z) {
  p.add(m);
  m.position.set(x, y, z);
  return m;
}
const group = (p, x = 0, y = 0, z = 0) => at(p, new T.Group(), x, y, z);
function mat(color, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness: 0.76, ...extra });
}
function lit(color, extra = {}) {
  return new T.MeshBasicMaterial({ color, ...extra });
}
const materials = new Map();
function mesh(p, g, m, x, y, z) {
  if (typeof m === "string") {
    if (!materials.has(m)) materials.set(m, mat(m));
    m = materials.get(m);
  }
  let o = at(p, new T.Mesh(g, m), x, y, z);
  o.receiveShadow = !m.isMeshBasicMaterial;
  o.castShadow = o.receiveShadow;
  return o;
}
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 28, 18),
  plane = new T.PlaneGeometry();
function box(p, m, x, y, z, w, h, d, r = 0) {
  const o = mesh(
    p,
    r ? new RoundedBoxGeometry(w, h, d, 3, r) : cube,
    m,
    x,
    y,
    z,
  );
  if (!r) o.scale.set(w, h, d);
  return o;
}
function ball(p, m, x, y, z, w, h = w, d = w) {
  let o = mesh(p, sphere, m, x, y, z);
  o.scale.set(w, h, d);
  return o;
}
function cyl(p, m, x, y, z, r, h, b = r, n = 40) {
  return mesh(p, new T.CylinderGeometry(r, b, h, n), m, x, y, z);
}
function face(p, m, x, y, z, w, h) {
  const o = mesh(p, plane, m, x, y, z);
  o.scale.set(w, h, 1);
  return o;
}
function rod(p, m, a, b, r) {
  let v = V(...b).sub(V(...a)),
    o = cyl(
      p,
      m,
      ...V(...a)
        .lerp(V(...b), 0.5)
        .toArray(),
      r,
      v.length(),
      r,
      12,
    );
  o.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
  return o;
}
function disc(p, m, x, y, z, r, d) {
  const o = cyl(p, m, x, y, z, r, d, r, 56);
  o.rotation.x = PI / 2;
  return o;
}
function ring(p, m, x, y, z, r, t) {
  return mesh(p, new T.TorusGeometry(r, t, 8, 64), m, x, y, z);
}
function tex(w, h, paint) {
  let canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d"), w, h);
  let map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function grain(base, wood = false) {
  return tex(768, 512, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    let data = c.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let k = 4 * (y * w + x);
        let v =
          (rand() - 0.5) * (wood ? 13 : 49) +
          (wood
            ? 7 * Math.sin(y * 1.18 + Math.sin(x * 0.013 + y * 0.03) * 2) +
              3 * Math.sin(y * 0.29 + x * 0.003) +
              5 * Math.sin(y * 0.06)
            : 0);
        for (let i = 0; i < 3; i++) data.data[k + i] += v;
      }
    c.putImageData(data, 0, 0);
  });
}
const wood = mat("#fff", { map: grain("#995631", true) }),
  darkwood = mat("#fff", { map: grain("#673922", true) }),
  fabric = mat("#fff", { map: grain("#db561f"), roughness: 1 }),
  cream = "#e8dfc6",
  black = "#17171c",
  metal = mat("#736b60", { metalness: 0.59, roughness: 0.34 }),
  brass = mat("#e6a353", { metalness: 0.38, roughness: 0.31 }),
  orange = lit("#ffae4c"),
  white = lit("#fff2c7"),
  blue = lit("#87e3ff");
const shade = tex(192, 192, (c) => {
  let g = c.createRadialGradient(96, 96, 1, 96, 96, 96);
  g.addColorStop(0, "#000000ee");
  g.addColorStop(0.5, "#000000a0");
  g.addColorStop(1, "#00000000");
  c.fillStyle = g;
  c.fillRect(0, 0, 192, 192);
});
function ao(p, x, y, z, w, d, opacity = 0.76) {
  let o = face(
    p,
    lit("#000", { map: shade, transparent: true, opacity, depthWrite: false }),
    x,
    y,
    z,
    w,
    d,
  );
  o.rotation.x = -PI / 2;
  return o;
}
function bulb(p, x, y, z, color, power, range) {
  return at(p, new T.PointLight(color, power, range, 2), x, y, z);
}
function glow(p, x, y, z, color, size, opacity = 0.4) {
  const o = at(
    p,
    new T.Sprite(
      new T.SpriteMaterial({
        map: shade,
        color,
        alphaMap: null,
        transparent: true,
        blending: T.AdditiveBlending,
        opacity,
        depthWrite: false,
      }),
    ),
    x,
    y,
    z,
  );
  o.material.map = halo;
  o.scale.setScalar(size);
  return o;
}
const halo = tex(128, 128, (c) => {
  let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [t, a] of [
    [0, 1],
    [0.13, 0.55],
    [0.42, 0.17],
    [1, 0],
  ])
    g.addColorStop(t, `rgba(255,255,255,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
});
const wall = mat("#fff", { map: grain("#504141") });
function architecture(city) {
  const cityTex = new T.Texture(city);
  cityTex.colorSpace = T.SRGBColorSpace;
  cityTex.needsUpdate = true;
  cityTex.anisotropy = 4;
  const pano = face(
    scene,
    lit("#ffffff", { map: cityTex }),
    -0.7,
    1.79,
    -14,
    36,
    15.82,
  );
  for (let i = -1; i <= 1; i += 2) {
    let side = face(scene, pano.material, 18 * i, 1.79, -2, 26, 15.82);
    side.rotation.y = (-i * PI) / 2;
  }
  box(scene, wall, 0, -0.08, 1, 14, 0.14, 15);
  box(scene, wall, 0, 4.29, 1, 14, 0.18, 15);
  for (let j = 0; j < 40; j++) {
    let o = box(
      scene,
      j % 3 === 0 ? wood : darkwood,
      0,
      0,
      -3.23 + j * 0.32,
      11,
      0.018,
      0.317,
    );
    o.castShadow = false;
  }
  for (let s of [-1, 1]) {
    box(scene, wall, s * 5.5, 2, 1, 0.16, 5, 10);
    box(scene, darkwood, s * 4.98, 2, -3, 0.95, 4.42, 0.4);
    for (let i = 0; i < 9; i++)
      box(scene, wood, s * (4.62 + i * 0.1), 2.1, -2.75, 0.058, 4.3, 0.15);
    box(scene, black, s * 4.5, 2, -2.86, 0.18, 4.3, 0.29);
  }
  box(scene, darkwood, 0, 0.2, -3, 10, 0.42, 0.22);
  box(scene, wood, 0, 0.48, -2.92, 10, 0.15, 0.48);
  box(scene, black, 0, 4, -3, 11, 0.35, 0.4);
  for (let x of [-3.85, -2.2, -0.61, 1.14, 2.91, 4.16])
    box(scene, black, x, 2.11, -3, 0.072, 3.55, 0.115);
  for (let y of [0.62, 3.45]) box(scene, black, 0, y, -3, 9.1, 0.065, 0.145);
  for (let i = 0; i < 7; i++)
    box(scene, darkwood, 0, 4.08, -2.45 + 1.52 * i, 11, 0.29, 0.22);
  for (let i = 0; i < 6; i++)
    box(scene, black, 0, 3.79 - i * 0.049, -2.86, 9, 0.024, 0.136).rotation.x =
      0.2;
  for (let i = 0; i < 2; i++) {
    let x = [-4.47, 4.47][i];
    box(scene, orange, x, 1.95, -2.65, 0.022, 3.3, 0.022);
  }
  let rugtex = tex(1024, 650, (c, w, h) => {
    c.fillStyle = "#bd9060";
    c.fillRect(0, 0, w, h);
    for (let b = 0; b < 5; b++) {
      c.strokeStyle = ["#291d21", "#986449", "#35303b", "#bd8552", "#4d3333"][
        b
      ];
      c.lineWidth = 10;
      c.strokeRect(7 + b * 10, 7 + b * 10, w - 14 - b * 20, h - 14 - b * 20);
    }
    c.fillStyle = "#302836";
    c.fillRect(57, 57, w - 114, h - 114);
    c.save();
    c.beginPath();
    c.rect(58, 58, w - 116, h - 116);
    c.clip();
    for (let i = -1; i < 12; i++)
      for (let j = 0; j < 8; j++) {
        let x = i * 99 + (j % 2) * 49,
          y = j * 86;
        c.strokeStyle = ["#995337", "#9a7550", "#655152"][
          (i % 3) + 1 > 2 ? 0 : (i % 3) + 1
        ];
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(x, y - 40);
        c.lineTo(x + 40, y);
        c.lineTo(x, y + 40);
        c.lineTo(x - 40, y);
        c.closePath();
        c.stroke();
        c.fillStyle = "#b88c68";
        c.fillRect(x - 4, y - 4, 8, 8);
      }
    c.restore();
    for (let i = 0; i < 100000; i++) {
      c.fillStyle = rand() < 0.5 ? "#ffffff16" : "#00000029";
      c.fillRect(rand() * w, rand() * h, 1.8, 3);
    }
  });
  let rug = face(
    scene,
    mat("#fff", { map: rugtex }),
    0,
    0.019,
    0.64,
    5.15,
    3.27,
  );
  rug.rotation.x = -PI / 2;
  rug.castShadow = false;
  scene.add(new T.HemisphereLight(0xadbeff, 0xb98574, 1.05));
  let key = at(scene, new T.DirectionalLight(0xffd4a6, 1.22), -3.5, 5, 3.1);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -7,
    right: 7,
    top: 6,
    bottom: -6,
    near: 0.1,
    far: 16,
  });
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.014;
  key.shadow.bias = -0.00025;
  bulb(scene, 1.4, 2.5, -2.04, 0x647cff, 8, 6);
  bulb(scene, -3.55, 1.95, -0.15, 0x619cff, 4.7, 3.9);
}
const lamps = [];
let keyLamp;
function pendant() {
  let p = group(scene, -1.13, 2.67, -0.86);
  cyl(p, black, 0, 1.03, 0, 0.014, 2);
  cyl(p, brass, 0, 0.34, 0, 0.082, 0.17);
  for (let [r, y] of [
    [0.36, 0.19],
    [0.54, 0.076],
    [0.45, -0.054],
    [0.293, -0.153],
  ]) {
    let o = cyl(
      p,
      mat("#dc5720", { emissive: 0x8f2406 }),
      0,
      y,
      0,
      r * 0.59,
      0.14,
      r,
      72,
    );
    cyl(p, white, 0, y - 0.075, 0, r * 0.95, 0.013);
    lamps.push(o);
  }
  ball(p, white, 0, -0.214, 0, 0.175, 0.08, 0.175);
  glow(p, 0, -0.2, 0.13, "#ff862d", 2, 0.54);
  keyLamp = bulb(p, 0, -0.4, 0, 0xff9a42, 5, 5);
}
function sofa() {
  let p = group(scene, 0, 0, -1.21);
  p.name = "couch";
  ao(p, 0, 0.031, 0, 5.7, 2.2);
  box(p, darkwood, 0, 0.18, 0, 3.69, 0.28, 1.24, 0.08);
  for (let i of [-1, 0, 1]) {
    let x = i * 1.12;
    box(p, fabric, x, 0.385, 0.07, 1.115, 0.33, 1.19, 0.113);
    let back = box(p, fabric, x, 0.876, -0.43, 1.12, 0.99, 0.42, 0.13);
    back.rotation.x = -0.19;
    for (let dx of [-0.27, 0.27])
      ball(p, "#a93e1a", x + dx, 0.897, -0.222, 0.025, 0.024, 0.014);
  }
  for (let s of [-1, 1]) {
    box(p, fabric, s * 1.8, 0.61, 0, 0.36, 0.84, 1.35, 0.134);
    let q = group(p, s * 1.29, 0.858, 0.06);
    q.rotation.set(-0.3, -s * 0.37, s * 0.25);
    box(q, s < 0 ? "#1c454c" : cream, 0, 0, 0, 0.68, 0.69, 0.26, 0.124);
    if (s > 0)
      for (let k = -3; k <= 3; k++)
        box(q, "#3f3431", k * 0.069, 0, 0.131, 0.019, 0.495, 0.004);
  }
  const table = group(scene, 0.03, 0, 0.75);
  ao(table, 0, 0.027, 0, 2.4, 1.51);
  for (let i = 0; i < 3; i++) {
    let t = (i * tau) / 3;
    rod(
      table,
      black,
      [0.57 * Math.sin(t), 0.03, 0.57 * Math.cos(t)],
      [0.36 * Math.sin(t), 0.445, 0.36 * Math.cos(t)],
      0.047,
    );
  }
  cyl(table, wood, 0, 0.463, 0, 0.825, 0.074);
  cyl(table, black, 0, 0.512, 0, 0.834, 0.033);
  let books = group(table, -0.23, 0.535, 0.06);
  books.rotation.y = -0.27;
  box(books, cream, 0, 0.028, 0, 0.46, 0.049, 0.306);
  box(books, "#e35620", 0, 0.071, 0, 0.474, 0.035, 0.29).rotation.y = 0.067;
  box(books, cream, -0.13, 0.089, 0, 0.08, 0.002, 0.274);
  cup(table, 0.245, 0.531, 0.21);
  pot(table, 0.29, 0.534, -0.21, 0.29);
}
function cup(p, x, y, z) {
  cyl(p, cream, x, y + 0.084, z, 0.085, 0.168, 0.067);
  cyl(p, "#251316", x, y + 0.17, z, 0.075, 0.002);
  ring(p, cream, x + 0.077, y + 0.089, z, 0.051, 0.013);
}
function pot(p, x, y, z, h) {
  let g = group(p, x, y, z);
  g.scale.setScalar(h);
  cyl(g, "#b5623b", 0, 0.175, 0, 0.188, 0.33, 0.13);
  cyl(g, "#231414", 0, 0.34, 0, 0.167, 0.03);
  for (let i = 0; i < 15; i++) {
    let a = i * 2.4,
      l = 0.28 + rand() * 0.59;
    let q = group(g, 0, 0.333, 0);
    q.rotation.y = a;
    q.rotation.z = (rand() - 0.5) * 2;
    rod(q, "#2e5025", [0, 0, 0], [0, l * 0.75, 0], 0.005);
    let leaf = ball(
      q,
      i % 3 === 0 ? "#466e2b" : i % 3 === 1 ? "#254735" : "#375935",
      0,
      l * 0.7,
      0,
      0.061,
      l * 0.33,
      0.018,
    );
    leaf.rotation.y = a * 0.65;
  }
}
function sleeve(p, x, y, z, size, i) {
  let art = tex(360, 360, (c, w, h) => {
    const sets = [
      ["#e45325", "#191522", "#ffdb95"],
      ["#2846aa", "#e0d8c9", "#171833"],
      ["#cfbfa8", "#1c2735", "#f15530"],
    ];
    let [a, b, d] = sets[i % 3];
    c.fillStyle = a;
    c.fillRect(0, 0, w, h);
    c.fillStyle = b;
    c.beginPath();
    c.arc(180, 170, 136, 0, tau);
    c.fill();
    c.strokeStyle = d;
    c.lineWidth = 6;
    for (let j = 0; j < 17; j++) {
      c.beginPath();
      c.moveTo(23, 110 + j * 10);
      c.bezierCurveTo(162, 5 + j * 8, 183, 305 + j * 4, 339, 117 + j * 9);
      c.stroke();
    }
    c.fillStyle = b;
    c.font = "bold 24px Arial";
    c.fillText(["ORBITAL", "NIGHT TIDE", "PULSE"][i % 3], 14, 340);
    c.fillText("0" + (i + 1), 302, 340);
  });
  box(p, black, x, y, z, size, size, 0.031);
  let cover = face(
    p,
    lit("#fff", { map: art }),
    x,
    y,
    z + 0.017,
    size * 0.98,
    size * 0.98,
  );
  if (p === recordStation) cover.userData.song = i;
}
const screenMap = new T.CanvasTexture(document.createElement("canvas"));
screenMap.colorSpace = T.SRGBColorSpace;
screenMap.generateMipmaps = false;
screenMap.minFilter = T.LinearFilter;
let screen;
function workstation() {
  let p = group(scene, -3.51, 0, -0.61);
  p.rotation.y = 0.35;
  ao(p, 0, 0.02, 0.1, 3.4, 1.9);
  for (let s of [-1, 1]) {
    box(p, darkwood, s * 1.03, 0.49, 0, 0.37, 0.92, 0.81, 0.026);
    for (let i = 0; i < 3; i++) {
      box(p, wood, s * 1.03, 0.223 + i * 0.277, 0.412, 0.36, 0.25, 0.022);
      box(p, metal, s * 1.03, 0.255 + i * 0.277, 0.435, 0.133, 0.02, 0.02);
    }
  }
  box(p, wood, 0, 1, 0, 2.76, 0.126, 1.04, 0.036);
  box(p, black, 0, 1.245, -0.31, 0.18, 0.42, 0.055);
  box(p, metal, 0, 1.077, -0.11, 0.59, 0.027, 0.32, 0.012);
  box(p, black, 0, 1.881, -0.22, 2.46, 1.356, 0.1, 0.045);
  screen = face(
    p,
    lit("#ffffff", { map: screenMap }),
    0,
    1.89,
    -0.165,
    2.37,
    1.258,
  );
  box(p, white, 0, 1.229, -0.165, 0.08, 0.011, 0.005);
  box(p, black, 0, 1.095, 0.29, 1.01, 0.044, 0.296, 0.016);
  for (let i = 0; i < 15; i++)
    for (let j = 0; j < 4; j++)
      box(
        p,
        j === 3 && i === 0 ? "#e45b26" : i % 3 ? "#c8c0b5" : "#686776",
        (i - 7) * 0.064,
        1.131,
        0.19 + j * 0.061,
        0.055,
        0.031,
        0.054,
      );
  ball(p, cream, 0.75, 1.11, 0.29, 0.082, 0.048, 0.122);
  cup(p, -0.99, 1.066, 0.28);
  pot(p, 1.105, 1.066, 0.19, 0.46);
  const stool = group(p, 0.02, 0, 1.08);
  ao(stool, 0, 0.02, 0, 1.24, 0.95);
  for (let i = 0; i < 4; i++) {
    let a = (i * PI) / 2 + 0.5;
    rod(
      stool,
      black,
      [0.33 * Math.cos(a), 0, 0.33 * Math.sin(a)],
      [0.22 * Math.cos(a), 0.56, 0.22 * Math.sin(a)],
      0.022,
    );
  }
  cyl(stool, "#643829", 0, 0.571, 0, 0.347, 0.126, 0.32);
  ring(stool, metal, 0, 0.22, 0, 0.288, 0.014).rotation.x = PI / 2;
}
let recordStation,
  bot,
  head,
  arm,
  eye = [],
  body;
function music() {
  let g = (recordStation = group(scene, 3.5, 0, -0.84));
  g.rotation.y = -0.31;
  ao(g, 0, 0.02, 0, 3.8, 1.67);
  box(g, darkwood, 0, 0.5, 0, 2.59, 0.841, 0.88, 0.038);
  box(g, wood, 0, 0.97, 0, 2.66, 0.106, 0.91, 0.024);
  box(g, black, 0, 0.486, 0.449, 2.45, 0.676, 0.038);
  for (let j = 0; j < 55; j++) {
    let i = j % 28;
    let h = 0.45 + rand() * 0.131;
    box(
      g,
      [cream, "#bc672d", "#383331", "#777063", "#514b58", "#a34936"][
        Math.floor(rand() * 6)
      ],
      (i - 13.5) * 0.041 + (j < 28 ? -0.62 : 0.62),
      0.164 + h / 2,
      0.483,
      0.029,
      h,
      0.063,
    );
  }
  for (const x of [-0.998, 0.998]) ao(g, x, 1.025, 0, 0.965, 0.87, 0.98);
  ao(g, 0, 1.025, 0.012, 1.95, 1.17, 0.98);
  for (let i = 0; i < 3; i++) sleeve(g, (i - 1) * 0.69, 2.615, -0.61, 0.628, i);
  box(g, wood, 0, 2.267, -0.62, 2.273, 0.053, 0.24);
  bulb(g, -0.17, 2.21, 0.25, 0xffa45d, 1.34, 2.55);
}
function character() {
  let b = (bot = group(scene, 2.28, 0, 0.49));
  b.rotation.y = -0.37;
  ao(b, 0, 0.03, 0, 1.06, 0.82);
  let porcelain = mat("#f5ebe3", { roughness: 0.32 });
  for (let s of [-1, 1]) {
    box(b, porcelain, s * 0.131, 0.11, 0.049, 0.226, 0.16, 0.312, 0.071);
    box(b, black, s * 0.131, 0.053, 0.049, 0.22, 0.052, 0.297, 0.022);
    cyl(b, black, s * 0.133, 0.282, 0, 0.065, 0.275);
    cyl(b, porcelain, s * 0.133, 0.274, 0, 0.09, 0.135);
  }
  body = group(b, 0, 0.433, 0);
  box(body, porcelain, 0, 0.106, 0, 0.483, 0.413, 0.349, 0.117);
  box(body, black, 0, 0.155, 0.175, 0.29, 0.104, 0.026, 0.013);
  for (let i = 0; i < 3; i++)
    box(
      body,
      i === 0 ? orange : blue,
      -0.091 + i * 0.054,
      0.154,
      0.191,
      0.029,
      0.039,
      0.008,
    );
  for (let s of [-1, 1]) {
    let a = group(body, s * 0.271, 0.207, 0);
    if (s === 1) arm = a;
    ball(a, black, 0, 0, 0, 0.071);
    box(a, porcelain, 0, -0.159, 0.02, 0.146, 0.234, 0.154, 0.069);
    ball(a, black, 0, -0.299, 0.041, 0.077);
    a.rotation.z = s * 0.23;
  }
  head = group(body, 0, 0.514, 0);
  box(head, porcelain, 0, 0, 0, 0.699, 0.41, 0.456, 0.158);
  box(
    head,
    mat("#0e1726", { roughness: 0.21 }),
    0,
    0,
    0.177,
    0.59,
    0.306,
    0.149,
    0.074,
  );
  for (let s of [-1, 1]) {
    eye.push(
      box(head, blue, s * 0.114, 0.017, 0.255, 0.045, 0.101, 0.019, 0.009),
    );
    ball(head, metal, s * 0.347, 0.008, 0, 0.03, 0.09, 0.095);
  }
  cyl(head, black, 0.194, 0.27, -0.04, 0.012, 0.2);
  ball(head, orange, 0.194, 0.372, -0.04, 0.039);
  glow(head, 0.194, 0.372, -0.04, "#f72a07", 0.3, 0.9);
}
function extra() {
  pot(scene, -2.49, 0.01, -2, 2.09);
  pot(scene, 2.35, 0.01, -2, 1.87);
  pot(scene, 4.98, 0.01, 0.84, 1.82);
  pot(scene, -5.08, 0.01, 1.7, 1.72);
  for (let s of [-1, 1]) {
    const q = group(scene, 5.26 * s, 0, -0.25);
    q.rotation.y = (-s * PI) / 2;
    for (let i = 0; i < 3; i++) {
      box(q, wood, 0, 1.23 + i * 0.915, 0.12, 3.86, 0.07, 0.35);
      for (let j = 0; j < 16; j++) {
        let h = 0.27 + rand() * 0.36;
        box(
          q,
          [cream, black, "#953d18", "#2b3b48"][j % 4],
          -0.08 * j + 1.69,
          1.27 + i * 0.915 + h / 2,
          0.1,
          0.069,
          h,
          0.245,
        );
      }
      sleeve(q, -1.13, 1.574 + i * 0.915, 0.094, 0.59, i);
      pot(q, -0.42, 1.27 + i * 0.915, 0.101, 0.58);
    }
    bulb(q, 0, 2.25, 0.64, 0xff763d, 1.9, 3);
  }
  const floorLamp = group(scene, -2.17, 0.01, -0.23);
  cyl(floorLamp, black, 0, 0.043, 0, 0.233, 0.064);
  cyl(floorLamp, brass, 0, 0.726, 0, 0.018, 1.4);
  cyl(floorLamp, lit("#ffd292"), 0, 1.635, 0, 0.208, 0.438, 0.29);
  glow(floorLamp, 0, 1.64, 0.25, "#ff8038", 1.09, 0.48);
  bulb(floorLamp, 0, 1.4, 0.05, 0xff873e, 2.85, 2.7);
  const stand = group(scene, 1.62, 0, 0.05);
  ao(stand, 0, 0.025, 0, 0.9, 0.84);
  cyl(stand, wood, 0, 0.259, 0, 0.236, 0.5, 0.26);
  cyl(stand, wood, 0, 0.536, 0, 0.32, 0.057);
  cyl(stand, lit("#ff993e"), 0, 0.66, 0, 0.077, 0.186);
  glow(stand, 0, 0.728, 0.08, "#ff8833", 0.72, 0.55);
  bulb(stand, 0, 0.785, 0.01, 0xff8941, 0.46, 1.42);
}
function furnish(image) {
  architecture(image);
  pendant();
  sofa();
  workstation();
  music();
  character();
  extra();
}
function pose(t, wave, playing) {
  body.position.y = 0.433 + 0.016 * Math.sin(t * 2.3);
  head.rotation.y = 0.34 * Math.sin(t * 0.92) + wave * 0.36;
  head.rotation.z = 0.11 * Math.sin(1.7 * t);
  arm.rotation.z = 0.22 + wave * (2.09 + 0.35 * Math.sin(10 * t));
  arm.rotation.x = wave * -0.37;
  for (let m of eye) m.scale.y = t % 3.7 < 0.13 ? 0.12 : 1;
}

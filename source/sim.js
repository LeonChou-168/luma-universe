const limitValue = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Distance follows the road centreline. Each fixed tick resolves arcade drift,
// traffic overlap, boost reserve and penalties without rendering dependencies.
const LIMIT = 3600,
  STEP = 1 / 120,
  LANES = [-3.7, 0, 3.7];
const fleet = [
  {
    id: "Vesper",
    role: "均衡型",
    paint: "#fc6020",
    cruise: 48,
    boost: 79,
    drain: 0.255,
    turn: 1,
    accel: 13,
  },
  {
    id: "Nomad",
    role: "耐力型",
    paint: "#6cbea5",
    cruise: 46,
    boost: 74,
    drain: 0.172,
    turn: 1.13,
    accel: 12,
  },
  {
    id: "Kite",
    role: "极速型",
    paint: "#b8b0fc",
    cruise: 49,
    boost: 86,
    drain: 0.315,
    turn: 0.9,
    accel: 15,
  },
];
const sections = [
  [0, "海湾大桥"],
  [780, "蓝湾隧道"],
  [1190, "港口外环"],
  [2160, "星港隧道"],
  [2560, "天际高架"],
];
const sectionAt = (z) => sections.reduce((j, [m], i) => (z >= m ? i : j), 0);
const tunnel = (z) => (z >= 780 && z < 1190) || (z >= 2160 && z < 2560);
function fresh(model = 0) {
  return {
    config: fleet[model],
    s: 0,
    x: 0,
    v: 0,
    vx: 0,
    time: 0,
    charge: 1,
    boost: false,
    locked: false,
    brake: false,
    penalty: 0,
    hits: 0,
    passed: 0,
    invin: 0,
    shake: 0,
    cue: "",
    remain: 0,
    ended: false,
    traffic: Array.from({ length: 42 }, (_, i) => ({
      id: i,
      s: [56, 96, 150][i] ?? i * 86 + 25 + 14 * Math.sin(i * 18.4),
      x: LANES[[2, 0, 1, 2, 1, 0, 1, 2, 0, 2, 1, 0, 2, 0, 1, 1, 2][i % 17]],
      v: 17 + Math.sin(i * 3.65) * 2.5,
      hit: false,
      counted: false,
    })),
  };
}
function message(g, text, dur = 1.2) {
  g.cue = text;
  g.remain = dur;
}
function impact(g, wall) {
  g.hits++;
  g.penalty += wall ? 1 : 3;
  g.v *= wall ? 0.8 : 0.43;
  g.invin = wall ? 0.8 : 1.45;
  g.shake = wall ? 0.27 : 0.44;
  message(g, wall ? "擦碰护栏  +1 s" : "车辆碰撞  +3 s");
}
function tick(g, input, dt = STEP) {
  if (g.ended) return;
  const before = sectionAt(g.s);
  g.time += dt;
  g.invin -= dt;
  g.shake = Math.max(0, g.shake - dt);
  g.remain -= dt;
  if (!input.boost || g.charge > 0.28) g.locked = false;
  g.brake = input.brake;
  g.boost = input.boost && !g.locked && g.charge > 0 && !g.brake;
  g.charge = limitValue(
    g.charge + dt * (g.boost ? -g.config.drain : 0.07),
    0,
    1,
  );
  if (!g.charge) g.locked = true;
  let target = g.brake ? 11 : g.boost ? g.config.boost : g.config.cruise;
  g.v +=
    limitValue(
      (target - g.v) * 1.31,
      -(g.brake ? 32 : 12),
      g.boost ? 25 : g.config.accel,
    ) * dt;
  g.vx +=
    (input.dir * g.config.turn * (5.9 + g.v * 0.047) - g.vx) *
    (1 - Math.exp(-dt * 9.4));
  g.x += g.vx * dt;
  if (Math.abs(g.x) > 5.16) {
    let side = Math.sign(g.x);
    g.x = side * 5.15;
    g.vx = -side * 3;
    if (g.invin <= 0) impact(g, true);
  }
  g.s += g.v * dt;
  for (const t of g.traffic) {
    t.s += t.v * dt;
    let z = t.s - g.s,
      d = Math.abs(t.x - g.x);
    if (!t.hit && Math.abs(z) < 4.04 && d < 1.96) {
      t.hit = true;
      if (g.invin <= 0) impact(g, false);
    }
    if (!t.counted && z < -4.25) {
      t.counted = true;
      if (!t.hit) {
        g.passed++;
        if (d < 2.7) {
          g.charge = Math.min(1, g.charge + 0.22);
          if (g.invin <= 0) message(g, "贴身超车  +22% 能量", 0.93);
        }
      }
    }
  }
  if (before !== sectionAt(g.s) && g.invin <= 0)
    message(g, sections[sectionAt(g.s)][1], 1.5);
  if (g.s >= LIMIT) {
    g.s = LIMIT;
    g.ended = true;
    g.boost = false;
  }
}

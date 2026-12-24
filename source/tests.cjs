const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const { fresh, tick, STEP, sectionAt } = vm.runInNewContext(
  fs.readFileSync(__dirname + "/sim.js", "utf8") +
    ";({fresh,tick,STEP,sectionAt})",
);
let g = fresh();
const advance = (s, keys = {}) => {
  for (let j = 0; j < Math.round(s / STEP); j++)
    tick(g, { dir: 0, brake: false, boost: false, ...keys });
};
advance(4);
assert(g.v > 41);
advance(1, { brake: true });
assert(g.v < 25);
g = fresh();
g.traffic = [];
advance(3, { boost: true });
assert(g.charge < 0.28 && g.v > 60);
advance(6);
assert(g.charge > 0.62);
advance(1, { dir: 1 });
assert(g.x <= 5.16 && g.penalty >= 1);
g = fresh();
g.traffic = [{ x: 0, s: 4.1, v: 0 }];
advance(0.9);
assert.equal(g.penalty, 3);
g = fresh();
g.charge = 0.3;
g.traffic = [{ x: 2.4, s: 5, v: 0 }];
advance(2);
assert.equal(g.passed, 1);
assert(g.charge > 0.64);
for (let pilot of ["cruise", "steer", "boost"]) {
  g = fresh();
  let zones = new Set();
  let latch = 0;
  while (!g.ended && g.time < 180) {
    let ahead = g.traffic
      .filter((t) => t.s - g.s >= -4.1 && t.s - g.s < 37)
      .sort((a, b) => a.s - b.s)[0];
    let aim = 0;
    if (ahead) {
      if (ahead.x === 0) latch = g.x < 0 ? -1 : 1;
      else latch = 0;
      aim = latch * 3.7;
    } else aim = latch * 3.7;
    tick(g, {
      dir:
        pilot === "cruise" ? 0 : Math.max(-1, Math.min(1, (aim - g.x) * 1.2)),
      brake: false,
      boost: pilot === "boost" && g.charge > 0.05,
    });
    zones.add(sectionAt(g.s));
    assert(g.charge >= 0 && g.charge <= 1 && Number.isFinite(g.x));
  }
  assert.equal(g.s, 3600);
  assert.equal(zones.size, 5);
  let time = g.time;
  advance(1);
  assert.equal(time, g.time);
  console.log(
    pilot,
    JSON.stringify({
      time: g.time,
      hits: g.hits,
      passed: g.passed,
      penalty: g.penalty,
    }),
  );
}
for (let i = 0; i < 3; i++) {
  const sample = fresh(i),
    start = sample.config;
  for (let n = 0; n < 240; n++)
    tick(sample, { dir: 0, boost: true, brake: false });
  assert(Math.abs(sample.charge - (1 - 2 * start.drain)) < 0.0001);
  while (!sample.ended && sample.time < 150)
    tick(sample, { dir: 0, boost: false, brake: false });
  assert.equal(sample.s, 3600);
  console.log(start.id, sample.time, sample.penalty);
}

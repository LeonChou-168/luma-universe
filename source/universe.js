let zone = "studio",
  busy = false,
  chosen = 0,
  paints = fleet.map((v) => v.paint),
  roadLoaded = false,
  roadTask = null;
const highs = [null, null, null];
let lastRun = null;
try {
  let v = JSON.parse(localStorage.getItem("luma.universe.v1"));
  if (v) {
    if (Number.isInteger(v.car) && fleet[v.car]) chosen = v.car;
    paints = paints.map((c, i) =>
      coatColors.includes(v.paints?.[i]) ? v.paints[i] : c,
    );
    highs.forEach((_, i) => {
      let t = v.highs?.[i];
      if (Number.isFinite(t) && t > 0) highs[i] = t;
    });
  }
} catch {}
function persist() {
  try {
    localStorage.setItem(
      "luma.universe.v1",
      JSON.stringify({ car: chosen, paints, highs }),
    );
  } catch {}
}
function timeText(v) {
  let n = Math.floor(v * 100);
  return (
    [Math.floor(n / 6000), Math.floor(n / 100) % 60]
      .map((k) => String(k).padStart(2, "0"))
      .join(":") +
    "." +
    String(n % 100).padStart(2, "0")
  );
}
function chooseCar(n) {
  chosen = (n + fleet.length) % fleet.length;
  const cfg = fleet[chosen];
  vehicleRoots.forEach((car, i) => (car.visible = i === chosen));
  repaint(vehicleRoots[chosen], paints[chosen]);
  $("vehicle").textContent = cfg.id;
  $("carBest").textContent = highs[chosen]
    ? "车型最佳　" + timeText(highs[chosen])
    : "";
  $("carSpec").textContent =
    `${cfg.role}　 /　 极速 ${Math.round(cfg.boost * 3.6)} km/h　 ·　 增压 ${(1 / cfg.drain).toFixed(1)} s`;
  $("seq").textContent = "0" + (chosen + 1) + " / 03";
  [...$("optionsCar").children].forEach((b, i) =>
    b.setAttribute("aria-pressed", i === chosen),
  );
  [...$("swatches").children].forEach((b, i) =>
    b.setAttribute("aria-pressed", paints[chosen] === coatColors[i]),
  );
  persist();
}
let masterBus, engineTone, engineGain;
function prepareAudio() {
  audio = new AudioContext();
  masterBus = audio.createGain();
  masterBus.gain.value = 0.85;
  masterBus.connect(audio.destination);
  engineTone = audio.createOscillator();
  engineTone.type = "triangle";
  engineGain = audio.createGain();
  engineGain.gain.value = 0;
  engineTone.connect(engineGain).connect(masterBus);
  engineTone.start();
}
function updateTrack() {
  const name = tracks[track][0];
  $("now").hidden = !playing && zone === "studio";
  $("now").innerHTML = icon("music") + "<span>" + name + "</span>";
  $("now").setAttribute("aria-label", "切换配乐，当前 " + name);
  $("audio").checked = playing;
  updateVolume();
}
function updateVolume() {
  if (!audio) return;
  const on = playing && zone === "race" && raceState === "driving" && !busy;
  engineGain.gain.setTargetAtTime(on ? 0.046 : 0, audio.currentTime, 0.045);
  masterBus.gain.setTargetAtTime(
    document.hidden
      ? 0
      : zone === "race" && raceState === "paused"
        ? 0.23
        : 0.85,
    audio.currentTime,
    0.06,
  );
}
function nextSong() {
  track = (track + 1) % tracks.length;
  if (!playing) toggleSound();
  else {
    restartMusic();
    detail();
  }
  if (zone !== "studio") notify(tracks[track][0]);
}
function setupUniverse() {
  const lift = document.createElement("button");
  lift.id = "toGarage";
  lift.innerHTML = icon("lift") + "地下车库";
  lift.title = "乘电梯到 B1 (G)";
  lift.onclick = () => travel("garage");
  nav.append(lift);
  $("now").onclick = nextSong;
  $("prevCar").onclick = () => chooseCar(chosen - 1);
  $("nextCar").onclick = () => chooseCar(chosen + 1);
  fleet.forEach((v, i) => {
    let b = document.createElement("button");
    b.textContent = v.id;
    b.onclick = () => chooseCar(i);
    $("optionsCar").append(b);
  });
  coatColors.forEach((v, i) => {
    let b = document.createElement("button");
    b.title = paintNames[i];
    b.setAttribute("aria-label", "车漆 " + b.title);
    b.style.setProperty("--coat", v);
    b.onclick = () => {
      paints[chosen] = v;
      chooseCar(chosen);
    };
    $("swatches").append(b);
  });
  $("up").onclick = () => travel("studio");
  $("depart").onclick = () => travel("race");
  $("triplog").onclick = () => {
    $("historyRows").innerHTML = fleet
      .map(
        (v, j) =>
          `<p><b>${v.id}</b><span>${highs[j] ? timeText(highs[j]) : "未完赛"}</span></p>`,
      )
      .join("");
    $("history").showModal();
  };
  $("dismiss").onclick = () => $("history").close();
  chooseCar(chosen);
  updateTrack();
  updateLog();
  $("motion").checked = !matchMedia("(prefers-reduced-motion:reduce)").matches;
  $("film").onclick = () => setMono(!bw);
  $("look").onchange = () => setMono($("look").value === "mono");
  $("raceQuality").onchange = () => {
    $("quality").value = $("raceQuality").value;
    resize();
  };
  $("audio").onchange = toggleSound;
  $("brakeMenu").onclick = pauseRace;
  $("resume").onclick = () =>
    raceState === "end" ? beginRace() : resumeRace();
  $("restart").onclick = beginRace;
  $("exit").onclick = () => travel("garage");
  $("returnStudio").onclick = () => travel("studio");
  $("panel").oncancel = (e) => {
    e.preventDefault();
    if (raceState === "end") travel("garage");
    else resumeRace();
  };
}
function updateLog() {
  let times = highs.filter(Boolean);
  $("triplog").hidden = !times.length;
  if (times.length)
    $("triplog").textContent = "最佳　" + timeText(Math.min(...times)) + "　↗";
}
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function travel(dest) {
  if (busy || !started || zone === dest) return;
  busy = true;
  drag = null;
  flow.smoke.pointer = null;
  clearInput();
  $("settings").hidden = true;
  $("fx").setAttribute("aria-expanded", false);
  $("panel").close();
  $("history").close();
  document.activeElement?.blur();
  const reduced = !$("motion").checked || !animation;
  let duration = reduced ? 35 : 475;
  const old = zone;
  const curtain = $("lift");
  const lift = dest === "studio" || zone === "studio";
  curtain.dataset.kind = lift ? "lift" : "shutter";
  curtain.hidden = false;
  curtain.style.setProperty("--duration", duration + "ms");
  curtain.offsetHeight;
  curtain.classList.add("shut");
  $("level").textContent = lift ? (dest === "studio" ? "B1" : "24") : "01";
  $("place").textContent = lift
    ? "L U M A　/　L I F T"
    : dest === "race"
      ? "湾岸夜行　·　3.60 KM"
      : "返回车库";
  $("arrow").textContent = lift ? (dest === "studio" ? "▲" : "▼") : "///";
  updateVolume();
  try {
    await delay(duration + 50);
    if (dest === "race" && !roadLoaded) {
      roadTask ??= roadView.init();
      await roadTask;
      roadLoaded = true;
      roadView.resize();
    }
    $("level").textContent =
      dest === "race" ? "GO" : dest === "studio" ? "24" : "B1";
    $("place").textContent =
      dest === "studio"
        ? "空中工作室"
        : dest === "race"
          ? fleet[chosen].id.toUpperCase()
          : "地下车库";
    zone = dest;
    document.body.dataset.zone = zone;
    document.body.classList.toggle("mono", zone === "race" && bw);
    $("studioUI").hidden = zone !== "studio";
    $("garageUI").hidden = zone !== "garage";
    $("racing").hidden = zone !== "race";
    $("brakeMenu").hidden = $("film").hidden = zone !== "race";
    $("shot").hidden = zone === "race";
    $("flash").style.opacity = 0;
    if (zone === "studio") {
      activate(0);
      camera.position.copy(goal);
      target.copy(focus);
      camera.fov = destFov;
      if (lastRun) {
        waveStart = clock;
        notify(`${lastRun.id}　·　${timeText(lastRun.total)}　已完赛`);
        lastRun = null;
      }
    }
    if (zone === "garage") {
      chooseCar(chosen);
      garageZoom = 1;
      turn = spin = -0.86;
      pitch = 0.28;
    }
    if (zone === "race") {
      beginRace();
      raceState = "arriving";
    } else raceState = "off";
    updateTrack();
    await delay(reduced ? 60 : 540);
  } catch (e) {
    console.error(e);
    notify("场景加载失败，请重新打开页面。");
    if (old === "race") pauseRace();
  } finally {
    curtain.classList.remove("shut");
    await delay(duration + 45);
    curtain.hidden = true;
    busy = false;
    if (zone === "race" && raceState === "arriving") {
      raceState = "driving";
      if (document.hidden) pauseRace();
    }
    updateVolume();
  }
}
let raceState = "off",
  game = null,
  accum = 0,
  raceLast = 0,
  bw = false;
const keys = new Set(),
  touches = new Map(),
  freq = new Uint8Array(512);
function clearInput() {
  keys.clear();
  touches.clear();
  document
    .querySelectorAll("#pad button")
    .forEach((b) => b.classList.remove("down"));
}
function setMono(val) {
  bw = val;
  $("look").value = val ? "mono" : "blue";
  $("film").setAttribute("aria-pressed", val);
  document.body.classList.toggle("mono", zone === "race" && val);
}
function beginRace() {
  lastRun = null;
  clearInput();
  $("panel").close();
  game = fresh(chosen);
  accum = 0;
  raceLast = performance.now();
  roadView.select(chosen);
  raceState = "driving";
  $("hud").hidden = false;
  $("flash").style.opacity = 0;
  hud();
  updateVolume();
}
function pauseRace() {
  if (zone !== "race" || raceState !== "driving") return;
  clearInput();
  raceState = "paused";
  $("panelTitle").textContent = "已暂停 · " + fleet[chosen].id;
  $("report").hidden = true;
  $("options").hidden = false;
  $("restart").hidden = false;
  $("resume").textContent = "继续驾驶";
  $("raceQuality").value = $("quality").value;
  $("audio").checked = playing;
  $("flash").style.opacity = 0;
  $("panel").showModal();
  updateVolume();
}
function resumeRace() {
  clearInput();
  $("panel").close();
  raceLast = performance.now();
  raceState = "driving";
  updateVolume();
}
function finish() {
  clearInput();
  raceState = "end";
  let total = game.time + game.penalty,
    record = !highs[chosen] || total < highs[chosen];
  if (record) highs[chosen] = total;
  lastRun = { id: fleet[chosen].id, total };
  persist();
  updateLog();
  updateVolume();
  $("panelTitle").textContent = fleet[chosen].id + " · 抵达终点";
  $("report").hidden = false;
  $("options").hidden = true;
  $("restart").hidden = true;
  $("resume").textContent = "再跑一次";
  $("report").innerHTML =
    `<strong>${timeText(total)}</strong><p>行驶 ${timeText(game.time)}　罚时 +${game.penalty} 秒<br>超车 ${game.passed} 次　碰撞 ${game.hits} 次<br>车型最佳 ${timeText(highs[chosen])} ${record ? "　新纪录" : ""}</p>`;
  $("panel").showModal();
}
const controlKeys = [
  "KeyA",
  "KeyD",
  "KeyS",
  "ArrowLeft",
  "ArrowRight",
  "ArrowDown",
  "Space",
  "ShiftLeft",
  "ShiftRight",
];
window.addEventListener("keydown", (e) => {
  if (zone !== "race" || busy || e.altKey || e.metaKey || e.ctrlKey) return;
  if (raceState === "paused" && e.code === "KeyP" && !e.repeat) {
    resumeRace();
    return;
  }
  if (raceState !== "driving") return;
  if (controlKeys.includes(e.code)) {
    keys.add(e.code);
    e.preventDefault();
    return;
  }
  if (e.repeat) return;
  if (e.code === "KeyC") setMono(!bw);
  if (["Escape", "KeyP"].includes(e.code)) {
    e.preventDefault();
    pauseRace();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", pauseRace);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseRace();
  updateVolume();
});
for (const b of document.querySelectorAll("[data-key]")) {
  b.onpointerdown = (e) => {
    if (busy || raceState !== "driving") return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, b.dataset.key);
    b.classList.add("down");
  };
  b.onlostpointercapture =
    b.onpointerup =
    b.onpointercancel =
      (e) => {
        touches.delete(e.pointerId);
        b.classList.remove("down");
      };
  b.oncontextmenu = (e) => e.preventDefault();
}
function action() {
  let down = (...k) =>
    k.some((v) => keys.has(v) || [...touches.values()].includes(v));
  return {
    dir: +down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft"),
    brake: down("ArrowDown", "KeyS"),
    boost: down("ShiftLeft", "ShiftRight", "Space"),
  };
}
function raceFrame(now) {
  let dt = clamp((now - raceLast) / 1000, 0, 0.12);
  raceLast = now;
  let running = !busy && raceState === "driving";
  if (running) {
    accum += dt;
    const input = action();
    while (accum >= STEP && !game.ended) {
      tick(game, input);
      accum -= STEP;
    }
    hud();
    if (game.ended) finish();
  }
  let level = 0;
  if (playing && sensor) {
    sensor.getByteFrequencyData(freq);
    level = freq[2] / 255;
    engineTone.frequency.setTargetAtTime(
      41 + game.v * 1.41 + roadView.boost * 17,
      audio.currentTime,
      0.08,
    );
  }
  roadView.render(game, running ? dt : 0, bw, level);
}
function hud() {
  const g = game;
  $("area").textContent = sections[sectionAt(g.s)][1];
  $("dist").textContent = ((LIMIT - g.s) / 1000).toFixed(2) + " KM";
  $("progress").style.width = (100 * g.s) / LIMIT + "%";
  $("time").textContent = timeText(g.time + g.penalty);
  $("speed").textContent = Math.round(g.v * 3.6);
  $("fuel").style.width = 100 * g.charge + "%";
  $("power").textContent = Math.round(g.charge * 100) + "%";
  $("pass").textContent =
    `超车  ${String(g.passed).padStart(2, "0")}\n罚时  +${g.penalty} s`;
  $("cue").textContent =
    g.remain > 0
      ? g.cue
      : g.boost
        ? "BOOST"
        : g.time < 3.6
          ? "避开车流，尽快抵达终点"
          : "";
  $("flash").style.opacity = g.shake * 0.93;
}

const $ = (id) => document.getElementById(id),
  clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const paths = {
  lift: "M5 3h14v18H5zM12 3v18M7 8l1.5-2L10 8m4 8 1.5 2 1.5-2",
  film: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 3v18M15 4v16m3-14v12",
  brakeMenu: "M8 5v14M16 5v14",
  home: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M9 12h6m-3-3v6",
  ink: "M3 8h10a3 3 0 1 0-3-3M3 12h16a2 2 0 1 0-2-2M3 16h10a3 3 0 1 1-3 3",
  seat: "M5 10V7q0-3 3-3h8q3 0 3 3v3M4 17v3m16-3v3M2 12a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2z",
  music:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M6 12q0-4 4-6",
  sound: "M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5",
  on: "M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14",
  fx: "M3 5h5m4 0h9M3 12h11m4 0h3M3 19h3m4 0h11M10 3v4m6 3v4m-8 3v4",
  shot: "M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  full: "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",
  exit: "M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5",
};
const icon = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
let active = 0,
  clock = 0,
  drag = null,
  renderer,
  flow,
  world,
  post = [],
  quad,
  playing = false,
  glowLevel = 1,
  palette = 0,
  animation = true,
  angle = 0,
  tilt = 0,
  zoom = 1,
  waveStart = -10,
  toastHandle,
  started = false,
  emit = true;
const canvas = $("view"),
  nav = document.querySelector("nav"),
  probe = new T.Raycaster();
const views = [
  ["全景", "home", [0, 1.87, 7.35], [0, 1.44, -0.66], 44],
  ["流体台", "ink", [-2.77, 1.85, 1.57], [-3.56, 1.81, -0.76], 46],
  ["休息区", "seat", [1.5, 1.67, 4.42], [0.35, 1.24, -0.59], 42],
  ["唱片架", "music", [2.48, 2.48, 2.29], [3.49, 1.77, -0.84], 49],
];
const mobileViews = [
  [[0, 1.8, 9.42], [0, 1.4, -0.45], 61],
  [[-2.17, 1.91, 2.86], [-3.55, 1.77, -0.78], 56],
  [[0.72, 1.78, 5.56], [0, 1.24, -0.72], 60],
  [[1.52, 2.63, 5.28], [3.47, 1.75, -0.84], 55],
];
const target = V(),
  goal = V(),
  focus = V();
let destFov;
const spots = [
  [-3.51, 1.93, -0.66, 1, "流体台"],
  [-0.06, 1.02, -1.39, 2, "休息区"],
  [3.52, 1.41, -0.61, 3, "唱片架"],
  [2.23, 0.62, 0.64, 4, "打个招呼"],
];
const paletteList = [
  [
    [0.26, 0.62, 1],
    [1, 0.32, 0.09],
  ],
  [
    [0.09, 0.99, 0.63],
    [0.61, 0.26, 1],
  ],
  [
    [0.97, 0.81, 0.64],
    [0.82, 0.92, 1],
  ],
];
const flowLook = {
  bloom: 33,
  threshold: 71,
  exposure: 0.13,
  contrast: 4,
  saturation: 7,
  warmth: 0,
  grain: 6,
  vignette: 23,
  fade: 0,
  opacity: 100,
};
const simulationLook = {
  speed: 66,
  radius: 46,
  density: 73,
  power: 54,
  rise: 7,
  loss: 24,
  curl: 56,
};
function notify(t) {
  clearTimeout(toastHandle);
  $("status").textContent = t;
  toastHandle = setTimeout(() => ($("status").textContent = ""), 1800);
}
// GPU post processing: use LUMA's same multiscale Gaussian and grading stages.
const pxCamera = new T.Camera(),
  fsScene = new T.Scene();
function setupFX() {
  const make = (src, vals) => {
    let uniforms = {};
    for (let k in vals) uniforms[k] = { value: vals[k] };
    return new T.RawShaderMaterial({
      uniforms,
      glslVersion: T.GLSL3,
      vertexShader: vertex.split("\n").slice(1).join("\n"),
      fragmentShader: src.split("\n").slice(1).join("\n"),
      depthTest: false,
      depthWrite: false,
    });
  };
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(9), 3));
  for (let i = 1; i < 7; i++)
    post.push(
      make(
        i === 1
          ? blur.replace(
              "vec3 c=texture(tex,p).rgb;",
              "vec3 c=pow(texture(tex,p).rgb,vec3(.45455));",
            )
          : blur,
        { tex: null, stepUV: new T.Vector2(), cutoff: i === 1 ? 0.68 : -1 },
      ),
    );
  post.push(
    make(
      grade.replace(
        "vec3 c=texture(tex,uv).rgb;",
        "vec3 c=pow(texture(tex,uv).rgb,vec3(.45455));",
      ),
      {
        tex: null,
        bloomA: null,
        bloomB: null,
        bloomC: null,
        exposure: 0,
        contrast: 7,
        saturation: -3,
        warmth: 0,
        bloom: 34,
        grain: 10,
        vignette: 36,
        split: 0,
        fade: 1,
        time: 0,
      },
    ),
  );
  quad = new T.Mesh(geo, post[0]);
  quad.frustumCulled = false;
  fsScene.add(quad);
}
const buffers = [];
function resize() {
  if (!renderer) return;
  const w = innerWidth,
    h = innerHeight;
  camera.aspect = w / h;
  const q = +$("quality").value;
  let scale = Math.min(
    [0.8, 1.35, 2][q],
    devicePixelRatio,
    Math.sqrt([900000, 2150000, 4000000][q] / w / h),
  );
  renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false);
  for (const b of buffers) b.dispose();
  buffers.length = 0;
  for (let n of [1, 2, 2, 4, 4, 8, 8]) {
    let b = new T.WebGLRenderTarget(
      Math.max(1, Math.round(canvas.width / n)),
      Math.max(1, Math.round(canvas.height / n)),
      { depthBuffer: n === 1, samples: n === 1 && q ? 2 : 0 },
    );
    buffers.push(b);
  }
  if (flow) {
    flow.resize(
      ...[
        [384, 204],
        [640, 340],
        [896, 476],
      ][q],
    );
    flow.smoke.configure(1.88, q);
    screenMap.needsUpdate = true;
  }
  aim();
  camera.updateProjectionMatrix();
  if (roadLoaded) roadView.resize();
  garageResize();
}
function draw() {
  composite(scene, camera);
}
function composite(world, cam, options = {}) {
  renderer.setRenderTarget(buffers[0]);
  renderer.render(world, cam);
  for (let i = 0; i < 6; i++) {
    const mat = post[i],
      b = buffers[i + 1],
      r =
        [1.1, 1.1, 1.8, 1.8, 2.7, 2.7][i] * Math.max(0.4, canvas.height / 900);
    mat.uniforms.tex.value = buffers[i].texture;
    mat.uniforms.stepUV.value.set(
      i % 2 ? 0 : r / b.width,
      i % 2 ? r / b.height : 0,
    );
    quad.material = mat;
    renderer.setRenderTarget(b);
    renderer.render(fsScene, pxCamera);
  }
  const final = post[6];
  Object.entries({
    tex: buffers[0].texture,
    bloomA: buffers[2].texture,
    bloomB: buffers[4].texture,
    bloomC: buffers[6].texture,
    bloom: +$("bloom").value,
    grain: +$("grain").value,
    time: clock,
    saturation: -3,
    contrast: 7,
    vignette: 36,
    ...options,
  }).forEach(([k, v]) => (final.uniforms[k].value = v));
  quad.material = final;
  renderer.setRenderTarget(null);
  renderer.render(fsScene, pxCamera);
}
function aim() {
  if (active === 3 && closeup) {
    kitAim();
    return;
  }
  const [pos, dst, fov] =
    camera.aspect < 0.95 ? mobileViews[active] : views[active].slice(2);
  focus.fromArray(dst);
  let offset = V(...pos).sub(focus);
  offset.applyAxisAngle(V(0, 1, 0), angle);
  offset.y += tilt;
  goal.copy(focus).add(offset);
  destFov = fov * zoom;
  if (camera.aspect >= 0.95 && camera.aspect < 1.58)
    destFov *= 1.58 / camera.aspect;
  if (camera.aspect < 0.95) {
    const ar = clamp(camera.aspect, 0.32, 0.95);
    destFov *= clamp(0.46 / ar, 0.77, 1.25);
    if (!active) focus.x += angle * 4.9;
  }
  if (camera.aspect > 2.1) destFov *= 0.95;
  destFov = clamp(destFov, 23, 78);
}
function activate(i) {
  if (i === 4) {
    waveStart = clock;
    animation = true;
    $("animate").checked = true;
    return;
  }
  active = i;
  closeup = 0;
  unfolded = false;
  tilt = angle = 0;
  zoom = 1;
  aim();
  $("settings").hidden = true;
  $("fx").setAttribute("aria-expanded", false);
  [...nav.children].forEach((b, j) => b.setAttribute("aria-pressed", i === j));
  detail();
}
function detail() {
  let panel = $("detail");
  panel.hidden = !active;
  updateTrack();
  $("inspection").hidden = !closeup;
  $("partName").textContent = closeup === 2 ? "S–02" : "DS–01";
  $("modelName").textContent =
    closeup === 2
      ? "双单元音箱"
      : unfolded
        ? "分层视图 · 唱片 / 转盘 / 机身"
        : "直驱黑胶唱机";
  panel.replaceChildren();
  const button = (text, fn, on) => {
    let b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    if (on !== undefined) b.setAttribute("aria-pressed", on);
    panel.append(b);
  };
  const note = (text) => {
    let span = document.createElement("span");
    span.textContent = text;
    panel.append(span);
  };
  if (active === 1) {
    button(["冰与火", "极光", "月白"][palette], () => {
      palette = (palette + 1) % 3;
      detail();
    });
    button(
      emit ? "停止喷射" : "自动喷射",
      () => {
        emit = !emit;
        flow.smoke.automatic = emit;
        detail();
      },
      emit,
    );
    button("清空", () => {
      flow.smoke.clear();
      flow.smoke.automatic = emit = false;
      detail();
    });
    note("拖动屏幕绘制");
  }
  if (active === 2) {
    button(
      "暖光",
      () => {
        glowLevel = 1;
        detail();
      },
      glowLevel === 1,
    );
    button(
      "夜灯",
      () => {
        glowLevel = 0.17;
        detail();
      },
      glowLevel < 1,
    );
    button(
      "明亮",
      () => {
        glowLevel = 2.1;
        detail();
      },
      glowLevel > 1,
    );
    button("挥手", () => activate(4));
  }
  if (active === 3) {
    button(playing ? "暂停播放" : "播放唱片", toggleSound, playing);
    button("换一首", () => {
      track = (track + 1) % 3;
      if (playing) restartMusic();
      detail();
    });
    if (!closeup) button("唱机特写", () => chooseDetail(1));
    if (closeup === 1)
      button(
        unfolded ? "合拢" : "拆解",
        () => {
          unfolded = !unfolded;
          aim();
          detail();
        },
        unfolded,
      );
    if (!closeup) button("音箱特写", () => chooseDetail(2));
    if (closeup) button("返回", () => chooseDetail(0));
    if (!closeup) note(tracks[track][0]);
  }
}
views.forEach(([name, k], i) => {
  let b = document.createElement("button");
  b.innerHTML = icon(k) + name;
  b.onclick = () => activate(i);
  b.title = name + " (" + (i + 1) + ")";
  nav.append(b);
});
for (let [x, y, z, i, name] of spots) {
  let b = document.createElement("button");
  b.className = "spot";
  b.innerHTML = `<span>${name}</span>`;
  b.setAttribute("aria-label", name + "热点");
  b.onclick = () => activate(i);
  $("spots").append(b);
}
function project() {
  for (let [j, [x, y, z, i]] of spots.entries()) {
    let b = $("spots").children[j],
      p = V(x, y, z).project(camera);
    let X = (p.x + 1) * 0.5 * innerWidth,
      Y = (1 - p.y) * 0.5 * innerHeight;
    b.hidden =
      !$("beacons").checked ||
      p.z > 1 ||
      p.z < 0 ||
      X < 24 ||
      X > innerWidth - 24 ||
      Y < 80 ||
      Y > innerHeight - 118 ||
      (active > 0 && !(active === 2 && i === 4));
    b.style.left = X + "px";
    b.style.top = Y + "px";
  }
}
// Short, original note patterns synthesised on demand. No remote audio.
const tracks = [
  ["Orbital", [50, 57, 60, 64, 69, 64, 60, 57], 0.34],
  ["Night Tide", [45, 52, 60, 59, 55, 52, 62, 59], 0.45],
  ["Pulse", [48, 55, 63, 67, 70, 67, 62, 55], 0.255],
];
let track = 0,
  audio,
  bus,
  timer;
function restartMusic() {
  clearInterval(timer);
  if (bus) {
    const old = bus;
    old.gain.setTargetAtTime(0, audio.currentTime, 0.045);
    setTimeout(() => old.disconnect(), 350);
  }
  if (!playing) return;
  bus = audio.createGain();
  bus.gain.value = 0.31;
  if (!sensor) {
    sensor = audio.createAnalyser();
    sensor.fftSize = 1024;
    sensor.connect(masterBus);
  }
  bus.connect(sensor);
  let n = 0,
    next = audio.currentTime + 0.05;
  updateTrack();
  const [, notes, beat] = tracks[track];
  function tick() {
    while (next < audio.currentTime + 0.23) {
      if (next < audio.currentTime - 0.4) next = audio.currentTime + 0.02;
      let t = next;
      function play(pitch, volume, len, type) {
        let osc = audio.createOscillator(),
          env = audio.createGain();
        osc.type = type;
        osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(volume, t + 0.062);
        env.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(env).connect(bus);
        osc.start(t);
        osc.stop(t + len + 0.05);
      }
      let trans = [0, -2, 3, -5][(n >> 3) % 4];
      play(notes[n % 8] + trans, 0.26, 2, "sine");
      if (n % 4 === 0) play(notes[0] - 12 + trans, 0.2, beat * 7, "triangle");
      if (n % 2 === 1) play(notes[n % 8] + 12 + trans, 0.06, 1.1, "sine");
      next += beat;
      n++;
    }
  }
  tick();
  timer = setInterval(tick, 90);
}
async function toggleSound() {
  try {
    if (!audio) prepareAudio();
    await audio.resume();
    playing = !playing;
    restartMusic();
    $("sound").innerHTML = icon(playing ? "on" : "sound");
    $("sound").title = playing ? "暂停配乐 (M)" : "播放原创循环配乐 (M)";
    $("sound").setAttribute("aria-pressed", playing);
    detail();
    updateTrack();
  } catch {
    notify("此浏览器未能启动音频");
  }
}
for (let k of ["sound", "fx", "shot", "full", "film", "brakeMenu"])
  $(k).innerHTML = icon(k);
$("sound").onclick = toggleSound;
$("quality").onchange = resize;
$("animate").onchange = () => {
  animation = $("animate").checked;
};
$("fx").onclick = () => {
  if (zone === "race") {
    pauseRace();
    return;
  }
  $("settings").hidden = !$("settings").hidden;
  $("fx").setAttribute("aria-expanded", !$("settings").hidden);
};
$("close").onclick = $("fx").onclick;
$("shot").onclick = () => {
  if (zone === "studio") draw();
  canvas.toBlob((b) => {
    if (!b) return notify("未能导出，请降低画质");
    let a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download =
      "LUMA-Universe-" +
      (zone === "studio" ? views[active][0] : fleet[chosen].id) +
      ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6000);
    notify("已保存纯画面截图");
  });
};
$("full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify("当前浏览器不支持全屏");
  }
};
document.onfullscreenchange = () =>
  ($("full").innerHTML = icon(document.fullscreenElement ? "exit" : "full"));
function hit(e) {
  probe.setFromCamera(
    {
      x: (e.clientX / innerWidth) * 2 - 1,
      y: 1 - (e.clientY / innerHeight) * 2,
    },
    camera,
  );
  return probe.intersectObject(screen, false)[0]?.uv?.toArray();
}
canvas.onpointerdown = (e) => {
  if (!started || busy || !e.isPrimary || zone === "race") return;
  if (!$("settings").hidden) {
    $("close").click();
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  if (zone === "garage") {
    turnStart(e);
    return;
  }
  let pos = hit(e);
  drag = {
    x: e.clientX,
    y: e.clientY,
    angle,
    tilt,
    paint: active === 1 && !!pos,
  };
  if (drag.paint) {
    animation = true;
    $("animate").checked = true;
    flow.smoke.pointer = { position: pos, last: pos };
  }
};
canvas.onpointermove = (e) => {
  if (!drag || !e.isPrimary) return;
  if (zone === "garage") {
    turnMove(e);
    return;
  }
  if (drag.paint) {
    let p = hit(e);
    if (p && flow.smoke.pointer) flow.smoke.pointer.position = p;
    else if (!p) flow.smoke.pointer = null;
    else flow.smoke.pointer = { position: p, last: p };
    return;
  }
  angle = clamp(drag.angle - (e.clientX - drag.x) * 0.0023, -0.46, 0.46);
  tilt = clamp(drag.tilt + (e.clientY - drag.y) * 0.0036, -0.72, 1.35);
  aim();
};
canvas.onpointerup = (e) => {
  if (!drag || !e.isPrimary) return;
  if (zone !== "studio") {
    drag = null;
    return;
  }
  if (!drag.paint && Math.hypot(drag.x - e.clientX, drag.y - e.clientY) < 6) {
    hit(e);
    let first = probe
      .intersectObjects(scene.children, true)
      .find(
        ({ object: o }) =>
          o.isMesh &&
          !o.material.transparent &&
          !rigs.some((r) => !r.root.visible && r.root.getObjectById(o.id)),
      );
    if (first) {
      let o = first.object;
      while (o) {
        if (o.userData.song !== undefined) {
          track = o.userData.song;
          if (active !== 3 || closeup) activate(3);
          if (!playing) toggleSound();
          else {
            restartMusic();
            detail();
          }
          break;
        }
        if (o === bot) {
          activate(4);
          break;
        }
        if (o === recordStation) {
          if (active === 3) toggleSound();
          else activate(3);
          break;
        }
        if (o === screen) {
          activate(1);
          break;
        }
        if (o.name === "couch") {
          activate(2);
          break;
        }
        o = o.parent;
      }
    }
  }
  if (flow.smoke.pointer) flow.smoke.pointer.end = true;
  drag = null;
};
canvas.onpointercancel = window.onblur = () => {
  drag = null;
  if (flow) flow.smoke.pointer = null;
};
canvas.onwheel = (e) => {
  e.preventDefault();
  if (zone === "garage") {
    garageZoom = clamp(garageZoom + e.deltaY * 0.0007, 0.7, 1.32);
    return;
  }
  if (zone !== "studio") return;
  zoom = clamp(zoom + e.deltaY * 0.00075, 0.61, 1.23);
  aim();
};
window.onkeydown = (e) => {
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat ||
    e.target.matches("select,input")
  )
    return;
  if (busy || !started || $("history").open || $("panel").open) return;
  let k = e.key.toLowerCase();
  if (k === "f") {
    $("full").click();
    return;
  }
  if (k === "m") {
    toggleSound();
    return;
  }
  if (zone === "race") return;
  if (k === "g") {
    travel(zone === "studio" ? "garage" : "studio");
    return;
  }
  if (zone === "garage") {
    if (k === "arrowleft") chooseCar(chosen - 1);
    if (k === "arrowright") chooseCar(chosen + 1);
    if (k === "escape") {
      if (!$("settings").hidden) $("close").click();
      else travel("studio");
    }
    if (k === "enter" && e.target === document.body) travel("race");
    if (k === "p") $("shot").click();
    return;
  }
  if ("1234".includes(k)) activate(+k - 1);
  if (k === "escape") {
    if (!$("settings").hidden) $("close").click();
    else if (closeup) chooseDetail(0);
    else activate(0);
  }

  if (k === "p") $("shot").click();
};
let last = 0,
  prev = 0,
  mark = 0,
  frames = 0;
function frame(now) {
  let dt = clamp((now - last) / 1000, 0.001, 0.06);
  last = now;
  let ease = 1 - Math.exp(-dt * 5.55);
  if (animation || zone === "race") clock += dt;
  if (zone === "race") {
    raceFrame(now);
    requestAnimationFrame(frame);
    return;
  }
  if (zone === "garage") {
    flowStep(now);
    garageFrame(dt);
    requestAnimationFrame(frame);
    return;
  }
  camera.position.lerp(goal, ease);
  target.lerp(focus, ease);
  camera.fov += (destFov - camera.fov) * ease;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
  camera.updateMatrixWorld();
  let wave = clock - waveStart;
  pose(clock, Math.min(1, wave * 4, Math.max(0, (2.2 - wave) * 3)), playing);
  moveDeck(dt);
  keyLamp.intensity += (5 * glowLevel - keyLamp.intensity) * ease;
  for (let o of lamps) o.material.emissiveIntensity = glowLevel;
  flowStep(now);
  draw();
  project();
  if (now - mark > 1000) {
    $("stats").textContent =
      `${Math.round((frames * 1000) / (now - mark))} FPS   ·   ${canvas.width} × ${canvas.height}`;
    frames = 0;
    mark = now;
  }
  frames++;
  requestAnimationFrame(frame);
}
function flowStep(now) {
  if (now - prev >= (active === 1 ? 15 : 32) || !prev) {
    let delta = (now - prev) * 0.001;
    if (animation && prev) flow.smoke.step(delta, simulationLook);
    prev = now;
    [flowLook.colorA, flowLook.colorB] = paletteList[palette];
    flow.render(flowLook, clock);
    screenMap.needsUpdate = true;
  }
}
async function init() {
  let city = new Image();
  city.src = "city.jpg";
  await city.decode();
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  flow = new LumaRenderer(screenMap.image);
  flow.photo = 0;
  flow.bg = 0;
  furnish(city);
  await Promise.all([kit(), buildGarage()]);
  setupUniverse();
  scene.updateMatrixWorld();
  setupFX();
  resize();
  activate(0);
  camera.position.copy(goal);
  target.copy(focus);
  camera.fov = destFov;
  animation = $("animate").checked = !matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  frame(performance.now());
  started = true;
  window.addEventListener("resize", resize);
  $("loading").style.opacity = 0;
  setTimeout(() => ($("loading").hidden = true), 550);
}
init().catch((e) => {
  $("loading").textContent =
    "无法启动三维空间，请检查 WebGL 2 和硬件加速。 " + e.message;
  console.error(e);
});

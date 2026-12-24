// Hand-authored local GLBs: two user-selectable detail levels and a distance mode.
const rigs = [],
  rigCenter = new THREE.Vector3(3.5, 1.46, -0.84);
let currentLOD = 0,
  closeup = 0,
  unfolded = false,
  gap = 0,
  rpm = 0,
  rotationAngle = 0,
  armPhase = 0;
async function readModel(file) {
  const path = assets[file];
  const payload = path
    ? Uint8Array.from(atob(path), (c) => c.charCodeAt(0)).buffer
    : await (await fetch("models/" + file + ".glb")).arrayBuffer();
  const { scene: tree } = await new T.GLTFLoader().parseAsync(payload, "");
  tree.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = o.receiveShadow = true;
      const m = o.material;
      if (m.map) m.map.anisotropy = 8;
      if (m.name === "LP") {
        m.roughness = 0.256;
        m.metalness = 0.45;
      }
      if (m.name === "Paper") m.roughness = 0.75;
    }
  });
  return tree;
}
function studioReflection() {
  // Cool window, soft overhead bounce and two studio strips.
  const map = tex(1024, 512, (ctx, w, h) => {
    let bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#b2c3da");
    bg.addColorStop(0.45, "#3b3540");
    bg.addColorStop(0.64, "#231c1c");
    bg.addColorStop(1, "#795341");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, a, b, c] of [
      [20, 84, 331, 54, "#ffdeb2"],
      [380, 81, 106, 162, "#9dc5fe"],
      [720, 94, 55, 113, "#ffe4bb"],
      [812, 106, 148, 12, "#ffffff"],
      [810, 127, 148, 10, "#ffffff"],
      [525, 227, 3, 100, "#ff7d3d"],
    ]) {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, a, b);
    }
  });
  map.mapping = T.EquirectangularReflectionMapping;
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(map);
  map.dispose();
  pmrem.dispose();
  return env.texture;
}
async function kit() {
  const reflection = studioReflection();
  const load = async (tag) => {
    let [deck, speaker] = await Promise.all(
      ["DS01", "S02"].map((k) => readModel(k + "_" + tag)),
    );
    let root = group(recordStation, 0, 1.024, 0);
    root.visible = false;
    root.name = tag;
    root.add(deck);
    deck.position.z = 0.01;
    const pair = [speaker, speaker.clone()];
    pair.forEach((o, i) => {
      o.position.x = (i ? 1 : -1) * 0.998;
      root.add(o);
    });
    let triangles = 0,
      calls = 0;
    root.traverse((o) => {
      if (!o.isMesh) return;
      let m = o.material;
      m.envMap = reflection;
      m.envMapIntensity = m.name === "Black" || m.name === "LP" ? 0.35 : 0.75;
      triangles += o.geometry.index.count / 3;
      calls++;
    });
    return {
      root,
      deck,
      record: deck.getObjectByName("Record"),
      arm: deck.getObjectByName("Tonearm"),
      platter: deck.getObjectByName("Platter"),
      drivers: pair.map((o) => o.getObjectByName("Driver")),
      triangles,
      calls,
    };
  };
  rigs.push(...(await Promise.all(["far", "near"].map(load))));
  bulb(recordStation, 0.21, 2.47, 1.17, 0xffdbb8, 2.6, 3.7);
  bulb(recordStation, -1.4, 1.96, 0.69, 0x86b7ff, 0.79, 2.4);
}
let sensor = null,
  envelope = 0;
const signal = new Float32Array(1024);
function moveDeck(dt) {
  if (animation) {
    let rms = 0;
    if (sensor && playing) {
      sensor.getFloatTimeDomainData(signal);
      for (let n of signal) rms += n * n;
      rms = Math.sqrt(rms / signal.length);
    }
    envelope += (Math.min(1, rms * 13) - envelope) * (1 - Math.exp(-dt * 28));
  }
  const dist = camera.position.distanceTo(rigCenter);
  const mode = $("lod").value;
  const high =
    mode === "auto"
      ? dist < (currentLOD ? 4.85 : 4.35) || active === 3
      : mode === "near";
  currentLOD = Number(high);
  const decay = 1 - Math.exp(-dt * 4.75);
  gap += (Number(unfolded) - gap) * decay;
  if (animation) {
    rpm += ((playing ? 33 + 1 / 3 : 0) - rpm) * decay;
    rotationAngle = (rotationAngle - (dt * rpm * tau) / 60) % tau;
    armPhase += (Number(playing) - armPhase) * decay;
  }
  for (let [i, r] of rigs.entries()) {
    r.root.visible = i === currentLOD;
    if (!r.root.visible) continue;
    r.record.rotation.y = r.platter.rotation.y = rotationAngle;
    r.record.position.y = 0.342 + 0.43 * gap;
    r.platter.position.y = 0.263 + 0.194 * gap;
    r.arm.rotation.y = 0.32 - 0.69 * armPhase;
    r.arm.position.y = 0.262 + 0.314 * gap + 0.018 * (1 - armPhase);
    r.arm.position.x = 0.404 + 0.06 * gap;
    for (let d of r.drivers) d.position.z = 0.292 + 0.021 * envelope;
  }
  const r = rigs[currentLOD],
    summary = `${high ? "近景" : "远景"} · ${r.triangles.toLocaleString("en-US")} 三角形`;
  if ($("numbers").textContent !== summary) $("numbers").textContent = summary;
}
function chooseDetail(n) {
  closeup = n;
  unfolded = false;
  zoom = 1;
  angle = tilt = 0;
  aim();
  detail();
}
function kitAim() {
  let pos = closeup === 2 ? [0.34, 1.69, 1.69] : [-0.56, 2.55, 1.5],
    lookAt =
      closeup === 2
        ? [0.998, 1.49, 0.15]
        : [-0.01, unfolded ? 1.385 : 1.13, 0.03];
  if (unfolded) pos = [-0.59, 2.42, 1.94];
  focus.fromArray(lookAt).applyMatrix4(recordStation.matrixWorld);
  const delta = V(...pos)
    .sub(V(...lookAt))
    .applyAxisAngle(V(0, 1, 0), angle + recordStation.rotation.y);
  delta.y += clamp(tilt, -0.27, 0.54);
  goal.copy(focus).add(delta);
  destFov = clamp((closeup === 2 ? 58 : 43) * zoom, 30, 70);
  const span = (closeup === 2 ? 1.13 : 1.82) * zoom;
  const need = span / (camera.aspect * 2 * Math.tan((destFov * Math.PI) / 360));
  if (need > delta.length()) goal.copy(focus).add(delta.setLength(need));
}

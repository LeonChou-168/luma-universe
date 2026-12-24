// Private road geometry, shared Three renderer and shared postprocessing.
const roadView = (() => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.075, 1100),
    mirrorCamera = camera.clone(),
    roadCars = [];
  let reflectTarget,
    mono = false,
    spectrum = 0;
  const V = (...p) => new T.Vector3(...p),
    pi = Math.PI;
  const center = (s) =>
    19 * Math.sin(s * 0.0108 - 1.19) +
    33 * Math.sin(s * 0.00625 + 0.82) +
    4 * Math.sin(s * 0.023 - 0.8);
  const yaw = (s) => -Math.atan((center(s + 0.2) - center(s - 0.2)) / 0.4);
  const position = (s, x = 0, y = 0) =>
    V(center(s) + x * Math.cos(yaw(s)), y, -s - x * Math.sin(yaw(s)));
  let asphalt,
    pavement,
    player,
    sky,
    boostLights = [],
    tailLights = [],
    sun,
    env;
  const brakeMaterials = new Set();
  const trafficCars = [],
    wheels = [],
    panels = [],
    lampPools = [];
  const boxGeo = new T.BoxGeometry(),
    flat = new T.PlaneGeometry();
  const lit = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
  function mesh(p, g, m, x = 0, y = 0, z = 0) {
    let o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    p.add(o);
    return o;
  }
  function canvasMap(w, h, paint) {
    let c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d"), w, h);
    let map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }
  function glowMap() {
    return canvasMap(128, 128, (c, w) => {
      let g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let [t, a] of [
        [0, 1],
        [0.09, 0.7],
        [0.25, 0.29],
        [0.56, 0.066],
        [1, 0],
      ])
        g.addColorStop(t, "rgba(255,255,255," + a + ")");
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    });
  }
  const glow = glowMap();
  function flare(p, color, x, y, z, w, h, opacity = 0.7) {
    let o = mesh(
      p,
      flat,
      lit(color, {
        map: glow,
        transparent: true,
        depthWrite: false,
        opacity,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
      }),
      x,
      y,
      z,
    );
    o.scale.set(w, h, 1);
    return o;
  }
  function skyWorld(city) {
    let tex = new T.Texture(city);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    tex.anisotropy = 4;
    // Camera-centred panorama, with a horizon independent of the chase camera's pitch.
    sky = mesh(
      scene,
      new T.SphereGeometry(765, 48, 26),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { image: { value: tex } },
        vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform sampler2D image;varying vec3 ray;
 void main(){vec3 n=normalize(ray);float u=.48+atan(n.x,-n.z)*.321;float v=.356+asin(n.y)*.805;vec3 color=texture2D(image,vec2(clamp(u,0.,1.),clamp(v,.0,1.))).rgb;
 color*=vec3(.65,.84,1.08);float moon=length(n-vec3(-.246,.207,-.947));color+=vec3(.75,.88,1.)*(1.-smoothstep(.022,.0235,moon)+.26*exp(-moon*21.));float a=1.-smoothstep(.0,.19,abs(n.y));color+=vec3(.016,.045,.09)*a;gl_FragColor=vec4(color,1.);}`,
      }),
    );
    sky.renderOrder = -10;
    // A matching equirectangular studio map keeps the coupe readable under changing lights.
    const map = canvasMap(1024, 512, (c, w, h) => {
      let g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#e7efff");
      g.addColorStop(0.45, "#405da4");
      g.addColorStop(0.54, "#202033");
      g.addColorStop(1, "#0a0b15");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let j = 0; j < 15; j++) {
        c.fillStyle = j % 3 ? "#b2e9ff" : "#ff7f51";
        c.fillRect(70 * j, 120, 13, 128);
      }
      c.fillStyle = "#e1ffff";
      c.fillRect(0, 39, w, 27);
    });
    map.mapping = T.EquirectangularReflectionMapping;
    const gen = new T.PMREMGenerator(renderer);
    env = gen.fromEquirectangular(map).texture;
    map.dispose();
    gen.dispose();
    scene.environment = env;
    scene.add(new T.HemisphereLight(0xcbe3ff, 0x796594, 1.06));
    sun = new T.DirectionalLight(0xbcd6ff, 2);
    sun.position.set(4, 7, 2);
    scene.add(sun);
  }
  function surface() {
    // Subdivide the ribbon in road coordinates; UVs are physical distance, not screen coordinates.
    let points = [],
      coords = [],
      indices = [];
    for (let i = 0; i <= 1920; i++) {
      let s = i * 2 - 48;
      for (let x of [-6.58, 6.58]) {
        points.push(...position(s, x).toArray());
        coords.push(x, s);
      }
      let k = i * 2;
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    let geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geom.setAttribute("uv", new T.Float32BufferAttribute(coords, 2));
    geom.setIndex(indices);
    const grain = new Uint8Array(512 * 512 * 4);
    let seed = 318;
    for (let k = 0; k < grain.length; k++) {
      seed = (seed * 16807) % 2147483647;
      grain[k] = seed % 256;
    }
    let noiseTex = new T.DataTexture(grain, 512, 512);
    noiseTex.wrapS = noiseTex.wrapT = T.RepeatWrapping;
    noiseTex.minFilter = T.LinearMipmapLinearFilter;
    noiseTex.magFilter = T.LinearFilter;
    noiseTex.generateMipmaps = true;
    noiseTex.needsUpdate = true;
    asphalt = new T.ShaderMaterial({
      uniforms: {
        reflections: { value: null },
        dirt: { value: noiseTex },
        car: { value: new T.Vector2() },
        boost: { value: 0 },
        beat: { value: 0 },
      },
      vertexShader: `varying vec2 road;varying vec4 proj;void main(){road=uv;proj=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=proj;}`,
      fragmentShader: `
 uniform sampler2D reflections,dirt;uniform vec2 car;uniform float boost,beat;varying vec2 road;varying vec4 proj;
 float line(float x,float w){float a=clamp(fwidth(x)*.62,.004,.5);return 1.-smoothstep(w-a,w+a,abs(x));}
 void main(){float x=road.x,z=road.y;float s=z-car.y;float X=x-car.x;
 vec2 v=proj.xy/proj.w*.5+.5;v.y=1.-v.y;
 vec3 grit=texture2D(dirt,road*.094).rgb-.5;vec3 rip=texture2D(dirt,road*vec2(.023,.085)).rgb-.5;
 float wet=texture2D(dirt,road*.0016).r;float rough=.41+.76*(1.-wet);
 vec2 du=(grit.xy*.052+rip.yz*.034)*rough;vec2 st=v+du*vec2(.24,1.);
 vec3 refl=texture2D(reflections,st).rgb*.45;refl+=.21*texture2D(reflections,st+du*.49).rgb+.20*texture2D(reflections,st-du*.4).rgb+.14*texture2D(reflections,st+du*.86).rgb;
 float pool=exp(-.022*pow(abs(mod(z+10.,28.)-14.),2.));
 vec3 rgb=vec3(.016,.027,.052)*(.69+pool*.94+grit.z*.45)+refl*(.26+.48*wet)*clamp(.35+.041*s,.28,.92);
 float divider=line(abs(x)-1.85,.071)*(1.-smoothstep(1.92,2.1,abs(mod(z,10.)-5.)));
 float edge=line(abs(x)-5.78,.087);float amber=line(abs(x)-6.04,.046);
 rgb+=vec3(.45,.61,.8)*(divider+edge)*(.66+.32*grit.b)+vec3(1.,.29,.04)*amber;
 rgb+=vec3(.1,.15,.20)*smoothstep(1.,4.,s)*(1.-smoothstep(5.,30.,s))*exp(-.19*X*X);
 float back=exp(-2.2*abs(s+2.18)-1.15*abs(X));rgb+=vec3(1.,.012,.002)*back*(.08+.38*exp(-8.*abs(abs(X)-.77)));
 rgb*=1.-.88*exp(-pow(abs(X)*.92,4.)-pow(abs(s)*.456,8.));
 rgb+=vec3(.036,.44,1.)*boost*exp(-3.*abs(s+2.35)-6.*abs(abs(X)-.71));
 if(z>=3598.&&z<3600.)rgb=mix(rgb,vec3(.9),.85*mod(floor(z*2.)+floor(x*2.),2.));
 rgb=mix(rgb,vec3(.039,.083,.155),smoothstep(65.,286.,s));gl_FragColor=vec4(max(rgb,0.),1.);}`,
    });
    pavement = mesh(scene, geom, asphalt);
    pavement.frustumCulled = false;
  }
  const grey = lit("#33405b"),
    rail = lit("#758daa"),
    dark = lit("#161d30"),
    snow = lit("#edfcff"),
    amber = lit("#ff8b48"),
    ice = lit("#52c9ff"),
    indigo = lit("#6173eb");
  // Chunk-local batches are culled by camera position; long spans follow the curve.
  function buildTrack() {
    const chunk = 120,
      block = [];
    function segment(from, to, span, y, x, w, h, m) {
      for (let s = from; s < to; s += span) {
        let a = position(s, x, y),
          b = position(s + span, x, y);
        bar(a, b, w, h, m);
      }
    }
    let batches;
    const skyline = [];
    let seed = 231;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let j = 0; j < 4; j++) {
      const tex = canvasMap(256, 768, (c, w, h) => {
        c.fillStyle = ["#162338", "#172035", "#172539", "#0e1728"][j];
        c.fillRect(0, 0, w, h);
        for (let y = 8; y < h; y += 15) {
          let litRow = random();
          for (let x = 4; x < w; x += 12) {
            let light = random();
            c.fillStyle =
              light > 0.57 && litRow > 0.22
                ? ["#84bdea", "#ffa774", "#88f3ff", "#9bafff"][j]
                : "#233252";
            c.globalAlpha = 0.1 + 0.8 * random();
            c.fillRect(x, y, 8, 8);
          }
        }
        c.globalAlpha = 0.9;
        c.fillStyle = ["#68d0ff", "#ff6d40", "#4fd3ed", "#8193fd"][j];
        c.fillRect(1, 0, 3, 765);
        c.fillRect(0, 0, 256, 6);
      });
      skyline.push(lit("white", { map: tex }));
    }

    function bar(a, b, w, h, m) {
      let t = V().subVectors(a, b),
        q = new T.Quaternion().setFromUnitVectors(
          V(0, 0, 1),
          t.clone().normalize(),
        );
      inst(
        m,
        new T.Matrix4().compose(
          a.clone().lerp(b, 0.5),
          q,
          V(w, h, t.length() + 0.025),
        ),
      );
    }
    function inst(m, matrix) {
      if (!batches.has(m)) batches.set(m, []);
      batches.get(m).push(matrix);
    }
    function cub(s, x, y, w, h, d, m) {
      let q = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw(s));
      inst(m, new T.Matrix4().compose(position(s, x, y), q, V(w, h, d)));
    }
    const halo = lit("#a3dfff", {
      transparent: true,
      map: glow,
      opacity: 0.62,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const warmHalo = halo.clone();
    warmHalo.color.set("#ff924a");
    function light(s, x, y, w, h, m) {
      inst(
        m,
        new T.Matrix4().compose(
          position(s, x, y),
          new T.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw(s)),
          V(w, h, 1),
        ),
      );
    }
    const panelTexture = canvasMap(512, 160, (c, w, h) => {
      c.fillStyle = "#06334a";
      c.fillRect(0, 0, w, h);
      c.strokeStyle = "white";
      c.lineWidth = 5;
      c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = "white";
      c.font = "bold 62px Arial";
      c.fillText("BAY   01", 34, 73);
      c.font = "bold 26px Arial";
      c.fillText("L U M A    /    E X P R E S S", 36, 121);
      c.lineWidth = 10;
      c.beginPath();
      c.moveTo(414, 115);
      c.lineTo(414, 45);
      c.moveTo(382, 77);
      c.lineTo(414, 45);
      c.lineTo(446, 77);
      c.stroke();
    });
    const sign = lit("white", { map: panelTexture });
    let finishTex = canvasMap(768, 112, (c, w, h) => {
      c.fillStyle = "#e96325";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff";
      c.font = "italic 900 88px Arial";
      c.textAlign = "center";
      c.fillText("F I N I S H", w / 2, 87);
    });
    const finish = lit("white", { map: finishTex });
    for (let start = -120; start < 3800; start += chunk) {
      let root = new T.Group();
      scene.add(root);
      panels.push({ root, start });
      batches = new Map();
      if ((start >= 1200 && start < 2160) || (start >= 2640 && start < 3600)) {
        for (let side of [-1, 1]) {
          if (start >= 2640 && side === 1) continue;
          for (let k = 0; k < 5; k++) {
            let s = start + k * 24 + 6;
            let x = side * (27 + random() * 28);
            let height = 28 + random() * 55;
            cub(
              s,
              x,
              height * 0.5 - 21,
              12 + random() * 6,
              height,
              14 + random() * 4,
              skyline[Math.floor(random() * 4)],
            );
            cub(s, x, height - 20.4, 5, 1.4, 5, grey);
            cub(s, x, height - 18.3, 0.17, 3.5, 0.17, rail);
            cub(s, x, height - 16.5, 0.64, 0.64, 0.64, amber);
          }
        }
      }
      for (let side of [-1, 1]) {
        for (let [off, y, w, h, m] of [
          [6.54, 0.35, 0.24, 0.86, grey],
          [6.47, 0.877, 0.23, 0.083, rail],
          [6.49, 0.69, 0.09, 0.046, ice],
          [6.62, 1.18, 0.085, 0.085, rail],
        ])
          segment(start, start + chunk, 4, y, off * side, w, h, m);
        for (let s = start; s < start + chunk; s += 4) {
          cub(s, 6.62 * side, 1.025, 0.085, 0.33, 0.1, dark);
          cub(
            s,
            6.387 * side,
            0.58,
            0.06,
            0.106,
            0.208,
            side === 1 ? amber : snow,
          );
        }
      }
      for (let s = start; s < start + chunk; s += 2) {
        let inside = tunnel(s);
        if (inside) {
          let n = s >= 2160 ? 1 : 0;
          for (let side of [-1, 1]) {
            let wall = side * 6.74;
            for (let [x, y, w, h, m] of [
              [wall, 3, 0.35, 6.6, s % 10 ? grey : rail],
              [6.54 * side, 1.56, 0.084, 0.18, n ? ice : amber],
              [5.84 * side, 5.92, 0.31, 0.101, n ? ice : amber],
            ])
              bar(position(s, x, y), position(s + 2, x, y), w, h, m);
            if (s % 8 === 0) {
              cub(s, side * 3.71, 5.92, 1.95, 0.122, 0.39, snow);
              light(s - 0.15, side * 3.71, 5.865, 6, 2.7, halo);
              cub(
                s,
                side * 6.502,
                3.05,
                0.061,
                0.95,
                0.22,
                side < 0 ? amber : ice,
              );
            }
          }
          segment(s, s + 2, 2, 6.23, 0, 13.86, 0.52, dark);
          if (s % 10 === 0) cub(s, 0, 5.94, 13.4, 0.13, 0.22, grey);
        } else {
          if ((s - 4) % 28 === 0) {
            for (let side of [-1, 1]) {
              let d = side * 6.86;
              cub(s, d, 3.52, 0.126, 7.05, 0.127, grey);
              bar(
                position(s, d, 6.64),
                position(s, side * 5.02, 7.43),
                0.093,
                0.111,
                rail,
              );
              cub(s, side * 4.76, 7.43, 1.16, 0.125, 0.45, snow);
              light(s - 0.15, side * 4.76, 7.37, 5.9, 4.1, halo);
              light(s - 0.18, side * 4.76, 7.37, 8.6, 0.56, halo);
            }
          }
          if (s !== 0 && s !== 3600 && s % 400 === 0) {
            for (let side of [-1, 1])
              cub(s, side * 7.04, 3.74, 0.24, 7.48, 0.24, rail);
            cub(s, 0, 7.26, 14.35, 0.27, 0.31, rail);
            cub(s, 0, 7.2, 5.65, 1.76, 0.35, sign);
          }
          if (
            ((s > 0 && s < 765) || (s >= 2690 && s < 3500)) &&
            (s - 66) % 222 === 0
          ) {
            for (let side of [-1, 1]) {
              let a = side * 7.61;
              bar(
                position(s, a, -2),
                position(s, side * 6.4, 25),
                1.16,
                1.23,
                grey,
              );
              bar(
                position(s - 1, side * 7.12, 1),
                position(s - 1, side * 5.95, 24.7),
                0.117,
                0.125,
                ice,
              );
              cub(s, side * 6.4, 25.16, 0.32, 0.32, 0.4, amber);
              light(s - 0.8, side * 6.4, 25.21, 3, 3, warmHalo);
              for (let j = 1; j < 9; j++)
                for (let k of [-1, 1])
                  bar(
                    position(s + k * 0.86, side * 6.72, 25 - j * 0.91),
                    position(s + j * 6.65 * k, side * (7.6 + j * 0.15), 0.28),
                    0.073,
                    0.073,
                    j % 3 ? rail : ice,
                  );
            }
            cub(s, 0, 22.6, 13.7, 0.85, 1.35, grey);
            cub(s - 0.7, 0, 22.55, 13.28, 0.104, 0.07, ice);
            cub(s, 0, 11.5, 14, 0.62, 1.21, grey);
            cub(s - 0.65, 0, 11.53, 14, 0.094, 0.082, ice);
          }
          if (s === 3600) {
            cub(s, 0, 7.48, 14.8, 2, 0.6, finish);
            for (let side of [-1, 1])
              cub(s, side * 7, 3.47, 0.45, 7, 0.46, snow);
          }
        }
      }
      for (let [m, arr] of batches) {
        let o = new T.InstancedMesh(
          m.transparent ? flat : boxGeo,
          m,
          arr.length,
        );
        arr.forEach((mm, i) => o.setMatrixAt(i, mm));
        o.frustumCulled = false;
        root.add(o);
      }
    }
  }
  async function cars() {
    const load = async (tag) => {
      const name = "Vesper_" + tag;
      let d = assets[name]
        ? Uint8Array.from(atob(assets[name]), (c) => c.charCodeAt(0)).buffer
        : await (await fetch("models/" + name + ".glb")).arrayBuffer();
      return (await new T.GLTFLoader().parseAsync(d, "")).scene;
    };
    const far = await load("far");
    let plate = canvasMap(400, 140, (c, w, h) => {
      c.fillStyle = "#0a0c16";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#e8edf9";
      c.font = "bold italic 85px Arial";
      c.textAlign = "center";
      c.fillText("LUMA", 200, 98);
    });
    function paint(obj, color, hero) {
      obj.traverse((o) => {
        if (!o.isMesh) return;
        let m = o.material;
        if (m.name === "Paint") {
          m = o.material = m.clone();
          m.color.set(color);
          m.envMapIntensity = 1.5;
        }
        if (m.name === "Tail") {
          m = o.material = m.clone();
          m.emissiveIntensity = 2.3;
          brakeMaterials.add(m);
        }
        if (m.name === "Tint") m.envMapIntensity = 0.36;
      });
      for (let side of [-1, 1]) {
        let f = flare(
          obj,
          "#ff1d19",
          side * 0.71,
          0.736,
          2.218,
          hero ? 1.3 : 2.25,
          hero ? 0.49 : 0.89,
          0.8,
        );
        if (hero) {
          tailLights.push(f);
          boostLights.push(
            flare(obj, "#33cfff", side * 0.71, 0.347, 2.228, 1.17, 0.87, 0),
          );
        }
      }
    }
    vehicleRoots.forEach((original, i) => {
      let car = original.clone();
      car.remove(
        ...car.children.filter(
          (c) => c.name === "bayFlare" || c.name === "bayPlate",
        ),
      );
      car.visible = false;
      scene.add(car);
      roadCars.push(car);
      paint(car, fleet[i].paint, true);
      mesh(car, flat, lit("white", { map: plate }), 0, 0.422, 2.127).scale.set(
        0.47,
        0.164,
        1,
      );
    });
    for (let i = 0; i < 12; i++) {
      let veh = far.clone();
      paint(
        veh,
        ["#4170a1", "#cc702e", "#778c9b", "#994954", "#a3adbd"][i % 5],
        false,
      );
      veh.scale.y = [1.1, 1.22, 1][i % 3];
      trafficCars.push(veh);
      scene.add(veh);
    }
  }
  let surge = 0,
    camX = 0,
    lean = 0;
  function syncWorld(g, dt, mode) {
    let idle = mode === "ready",
      s = g.s,
      x = g.x;
    let t = 1 - Math.exp(-7 * dt);
    let motion = $("motion").checked;
    surge += ((g.boost ? 1 : 0) - surge) * t;
    lean += (g.vx * 0.01 - lean) * t;
    camX += (x - camX) * t;
    for (const c of panels)
      c.root.visible = c.start <= s + 307 && c.start + 120 >= s - 99;
    player.position.copy(position(s, x));
    player.rotation.set(0, yaw(s) - lean * 1.4, lean * 0.28, "YXZ");
    wheels.forEach((o) => (o.rotation.x = -s / 0.356));
    for (let m of brakeMaterials) m.emissive.set(mono ? 0xffd6af : 0xff1426);
    for (let o of tailLights) {
      o.material.color.set(mono ? 0xffe2c4 : 0xff1d19);
      o.material.opacity = g.brake ? 1.5 : 0.69;
    }
    for (let o of boostLights) o.material.opacity = surge * 1.55;
    let i = 0;
    for (const car of g.traffic) {
      if (car.s < s - 3 || car.s > s + 246 || i >= trafficCars.length) continue;
      let o = trafficCars[i++];
      o.visible = true;
      o.position.copy(position(car.s, car.x));
      o.rotation.y = yaw(car.s);
      let fade = car.hit && Math.abs(car.s - s) < 5;
      o.visible = !fade;
    }
    for (; i < trafficCars.length; i++) trafficCars[i].visible = false;
    const portrait = camera.aspect < 0.95;
    let back = idle ? 7.15 : 7.55;
    if (portrait) back += 1.8;
    let camPos = position(
      s - back,
      camX * 0.78 + x * 0.22 + (idle && !portrait ? 1.78 : 0),
      idle ? 1.83 : 2.29,
    );
    if (!idle && motion)
      camPos.y +=
        Math.sin(s * 2.3) * 0.006 + g.shake * Math.sin(clock * 125) * 0.26;
    camera.position.copy(camPos);
    const goal = position(s + 12, camX * 0.68, portrait ? 1.37 : 1.05);
    if (idle && !portrait) goal.x -= 0.42;
    camera.lookAt(goal);
    camera.rotateZ(motion ? -lean * 0.24 : 0);
    camera.fov = idle
      ? portrait
        ? 76
        : 52
      : (portrait ? 74 : 57) + g.v * 0.05 + (motion ? surge * 8 : 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.set(camera.position.x, 0, camera.position.z);
    asphalt.uniforms.car.value.set(x, s);
    asphalt.uniforms.boost.value = surge;
    asphalt.uniforms.beat.value = spectrum;
    const cover = clamp(
      Math.max(Math.min(s - 778, 1192 - s), Math.min(s - 2158, 2562 - s)) / 19,
      0,
      1,
    );
    sun.intensity =
      1.06 -
      0.48 * cover +
      0.34 * Math.cos(((s - 4) * Math.PI) / 14) +
      spectrum * 0.32;
  }

  async function init() {
    let image = new Image();
    image.src = "bay.jpg";
    await image.decode();
    scene.fog = new T.FogExp2(0x304c75, 0.0081);
    skyWorld(image);
    surface();
    buildTrack();
    await cars();
  }
  function select(i) {
    roadCars.forEach((o, j) => (o.visible = i === j));
    player = roadCars[i];
    repaint(player, paints[i]);
    wheels.length = 0;
    for (let n of ["Lrear", "Rrear", "Lfront", "Rfront"])
      wheels.push(player.getObjectByName(n));
    surge = camX = lean = 0;
  }
  function resizeRoad() {
    camera.aspect = innerWidth / innerHeight;
    const q = +$("quality").value;
    if (reflectTarget) reflectTarget.dispose();
    const sc = [0.28, 0.48, 0.72][q];
    reflectTarget = new T.WebGLRenderTarget(
      Math.max(1, Math.round(canvas.width * sc)),
      Math.max(1, Math.round(canvas.height * sc)),
    );
    if (asphalt) asphalt.uniforms.reflections.value = reflectTarget.texture;
    camera.updateProjectionMatrix();
  }

  function render(g, dt, bw, volume) {
    mono = bw;
    spectrum = volume;
    syncWorld(g, dt, "driving");

    mirrorCamera.copy(camera);
    mirrorCamera.position.y *= -1;
    mirrorCamera.rotation.x *= -1;
    mirrorCamera.rotation.z *= -1;
    pavement.visible = false;
    renderer.setRenderTarget(reflectTarget);
    renderer.render(scene, mirrorCamera);
    pavement.visible = true;

    composite(scene, camera, {
      bloom: +$("bloom").value + 13 + 17 * surge + spectrum * 11,
      saturation: mono ? -100 : 8,
      contrast: mono ? 24 : 10,
      vignette: mono ? 53 : 36,
      grain: mono ? 26 : +$("grain").value,
    });
  }
  return {
    init,
    select,
    render,
    resize: resizeRoad,
    get car() {
      return player;
    },
    get boost() {
      return surge;
    },
  };
})();

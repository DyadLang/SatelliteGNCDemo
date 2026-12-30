// The picture of the satellite, shared by the live view and the replays in the slides.
// It draws the state it is given and nothing else: no server, no physics, no random numbers.
//   data: land (coastlines), mounts and directions (thrusters, body axes), transparent (no black sky)
//     and fixed (parts of s that never change)
//   s: q, target (attitudes x, y, z, w), position, sun, jets (0 to 1),
//     tracker (1 if it sees the stars, 0 if not), and optionally broken, flicker
export function createScene(T, canvas, data) {
  // ---- scene: metres near the satellite, inertial axes with z to the north
  const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true, preserveDrawingBuffer: true});
  renderer.setClearColor(0x03060d, data.transparent ? 0 : 1); renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(); scene.visible = false;       // until the first state arrives
  const camera = new T.PerspectiveCamera(42, 1, 0.05, 5000);
  camera.up.set(0, 0, 1); camera.position.set(6.6, 1.6, 1.5); camera.lookAt(0, 0, 0);
  const sunlight = new T.DirectionalLight(0xffffff, 3.2);
  scene.add(sunlight, new T.AmbientLight(0xc4d4ff, 0.9));

  function paint(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const glow = (r, stops) => paint(256, 256, g => {
    const f = g.createRadialGradient(128, 128, r, 128, 128, 128); stops.forEach(([a, c]) => f.addColorStop(a, c));
    g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  });
  const sprite = (map, size) => { const s = new T.Sprite(new T.SpriteMaterial({map, transparent: true, depthWrite: false, blending: T.AdditiveBlending})); s.scale.setScalar(size); return s; };

  { // stars, the same every time
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, at = [], tint = [];
    for (let i = 0; i < 2600; i++) {
      const z = 2 * rnd() - 1, a = 2 * Math.PI * rnd(), r = Math.sqrt(1 - z * z), b = 0.25 + 0.75 * rnd() ** 3;
      at.push(2500 * r * Math.cos(a), 2500 * r * Math.sin(a), 2500 * z); tint.push(b, b, b * 1.05);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    scene.add(new T.Points(g, new T.PointsMaterial({size: 2.2, sizeAttenuation: false, vertexColors: true, toneMapped: false})));
  }
  const sunBall = sprite(glow(4, [[0, '#ffffff'], [0.12, '#fff3d0'], [0.3, 'rgba(255,200,110,.28)'], [1, 'rgba(255,170,60,0)']]), 420); scene.add(sunBall);

  // Earth at its true apparent size: 6378 km across a distance of 42164 km.
  const FAR = 200, EARTH = FAR * 6378 / 42164, OVER = -15 * Math.PI / 180;     // above 15 degrees west
  const earth = new T.Group(); scene.add(earth);
  {
    const map = paint(4096, 2048, g => {
      const sea = g.createLinearGradient(0, 0, 0, 2048); [[0, '#dfeaf2'], [.1, '#1d5f93'], [.5, '#0b4a86'], [.9, '#1d5f93'], [1, '#dfeaf2']].forEach(([a, c]) => sea.addColorStop(a, c));
      g.fillStyle = sea; g.fillRect(0, 0, 4096, 2048);
      const land = g.createLinearGradient(0, 0, 0, 2048);
      [[0, '#f4f8fb'], [.1, '#e8eef0'], [.17, '#6f7f5a'], [.3, '#5b7a45'], [.39, '#c2a56b'], [.46, '#8f9a55'], [.5, '#2f6b37'], [.57, '#5a7f3f'], [.65, '#b08d58'], [.75, '#5b7a45'], [.84, '#e8eef0'], [1, '#ffffff']].forEach(([a, c]) => land.addColorStop(a, c));
      g.fillStyle = land; g.beginPath();
      for (const r of data.land) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r[i] + 180) / 360 * 4096, (90 - r[i + 1]) / 180 * 2048); g.closePath(); }
      g.fill('evenodd');
    });
    const ball = new T.Mesh(new T.SphereGeometry(EARTH, 96, 64).rotateX(Math.PI / 2), new T.MeshStandardMaterial({map, roughness: 0.85}));
    earth.add(ball);
  }
  const air = sprite(glow(100, [[0, 'rgba(90,170,255,.55)'], [0.35, 'rgba(70,140,255,.16)'], [1, 'rgba(60,120,255,0)']]), EARTH * 2.56); scene.add(air);

  // ---- the satellite, in body axes: antenna along x, panels along y
  const craft = new T.Group(); scene.add(craft);
  const foil = new T.MeshStandardMaterial({color: 0xd9a441, metalness: 0.35, roughness: 0.38});
  const white = new T.MeshStandardMaterial({color: 0xe9edf2, roughness: 0.6, side: T.DoubleSide}), dark = new T.MeshStandardMaterial({color: 0x2a3038, roughness: 0.6});
  const cells = new T.MeshStandardMaterial({roughness: 0.35, metalness: 0.2, map: paint(512, 256, g => {
    g.fillStyle = '#c4ccd8'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#17367c' : '#1c408f'; g.fillRect(i * 42.6 + 2, j * 42.6 + 2, 38.6, 38.6); }
  })});
  const add = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); craft.add(o); return o; };
  const BODY = [0.632, 0.894, 1.095], PANEL = [0.03, 1.75, 0.85];
  add(new T.BoxGeometry(...BODY), foil);
  for (const s of [-1, 1]) {
    add(new T.CylinderGeometry(0.025, 0.025, 0.4), dark, 0, s * 0.62, 0);
    const g = new T.BoxGeometry(...PANEL); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
    add(g, cells, 0, s * 1.7, 0);
  }
  { const rim = []; for (let i = 0; i <= 14; i++) { const r = 0.42 * i / 14; rim.push(new T.Vector2(r, 0.62 * r * r / 0.42)); }
    const dish = add(new T.LatheGeometry(rim, 48), white, 0.36, 0, 0); dish.rotation.z = -Math.PI / 2;
    const mast = add(new T.CylinderGeometry(0.012, 0.03, 0.42), dark, 0.56, 0, 0); mast.rotation.z = -Math.PI / 2;
    }
  const tracker = add(new T.CylinderGeometry(0.09, 0.07, 0.2, 24), dark.clone(), -0.12, 0.2, 0.62); tracker.rotation.x = Math.PI / 2;

  // Where the antenna points now, and where it should.
  const line = (points, color, opacity) => new T.LineSegments(new T.BufferGeometry().setFromPoints(points), new T.LineBasicMaterial({color, transparent: true, opacity, depthWrite: false}));
  // In two pieces: a line that also passes behind the camera is not drawn at all on some computers.
  const pointer = [0.8, 3.5, 3.5, 150].map(x => new T.Vector3(x, 0, 0));
  craft.add(line(pointer, 0xffb84d, 0.75));
  const ghost = new T.Group(); scene.add(ghost);
  const ghostLines = [[BODY, 0], [PANEL, 1.7], [PANEL, -1.7]].map(([size, y]) => { const e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(...size)), new T.LineBasicMaterial({color: 0x5aa9ff, transparent: true})); e.position.y = y; ghost.add(e); return e; });
  const aim = line(pointer, 0x5aa9ff, 0.75); ghost.add(aim); ghostLines.push(aim);
  const goal = new T.Sprite(new T.SpriteMaterial({depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false, map: paint(128, 128, g => {
    g.strokeStyle = '#5aa9ff'; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.stroke();
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(64 + 28 * x, 64 + 28 * y); g.lineTo(64 + 58 * x, 64 + 58 * y); g.stroke(); }
  })})); goal.scale.setScalar(0.05); goal.position.set(150, 0, 0); ghost.add(goal);

  // ---- thrusters
  const plumes = [], nozzles = [];
  const fire = new T.MeshBasicMaterial({color: 0xffc36b, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false});
  data.mounts.forEach((m, j) => {
    const out = new T.Vector3(...data.directions[j]).negate(), at = new T.Vector3(...m), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), out);
    const nozzle = new T.Mesh(new T.CylinderGeometry(0.055, 0.025, 0.11, 20), new T.MeshStandardMaterial({color: 0x8c96a5, roughness: 0.4}));
    nozzle.position.copy(at); nozzle.quaternion.copy(turn);
    const plume = new T.Mesh(new T.ConeGeometry(0.11, 1, 20, 1, true).rotateX(Math.PI).translate(0, 0.5, 0), fire);
    plume.position.copy(at).addScaledVector(out, 0.05); plume.quaternion.copy(turn); plume.visible = false;
    craft.add(nozzle, plume); nozzles.push(nozzle); plumes.push(plume);
  });

  function resize(w, h, ratio) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  const calm = dark.color.clone(), alarm = dark.color.clone().set(0xff5a3c);   // the star tracker: sees stars, blind
  function draw(state) {
    const s = {...data.fixed, ...state};
    scene.visible = true;
    craft.quaternion.set(...s.q).normalize(); ghost.quaternion.set(...s.target);
    // The outline of the target attitude fades out over the last 3 degrees.
    const far = Math.min(1, craft.quaternion.angleTo(ghost.quaternion) * 60 / Math.PI); ghostLines.forEach(l => { l.material.opacity = 0.75 * far; l.visible = far > 0.02; });
    const r = new T.Vector3(...s.position), spin = Math.atan2(r.y, r.x); r.normalize();
    earth.position.copy(r).multiplyScalar(-FAR); earth.rotation.z = spin - OVER; air.position.copy(r).multiplyScalar(-FAR * 1.18); air.scale.setScalar(EARTH * 2.56 * 1.18);
    const sun = new T.Vector3(...s.sun).normalize(); sunBall.position.copy(sun).multiplyScalar(2000); sunlight.position.copy(sun).multiplyScalar(50);
    plumes.forEach((p, j) => {
      const a = s.broken?.[j] ? 0 : s.jets[j], k = 0.35 + 0.65 * Math.sqrt(a);
      p.visible = a > 0; if (a > 0) p.scale.set(k, (0.25 + 1.15 * a) * (s.flicker?.[j] ?? 1), k);
      nozzles[j].material.color.set(s.broken?.[j] ? 0xff3b3b : 0x8c96a5);
    });
    const blind = 1 - s.tracker; tracker.material.color.lerpColors(calm, alarm, blind); tracker.material.emissive.copy(alarm).multiplyScalar(0.7 * blind);
    renderer.render(scene, camera);
  }
  return {camera, resize, draw};
}

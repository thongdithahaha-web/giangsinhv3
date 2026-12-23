import * as THREE from 'three';

export interface PineGardenSceneryHandle {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

function createRadialGlowTexture(innerRgba: string, outerRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

function createGroundRadialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    grad.addColorStop(0, '#f6e6c8');
    grad.addColorStop(0.14, '#ece6ee');
    grad.addColorStop(0.42, '#c6d1ea');
    grad.addColorStop(0.76, '#6d7ca8');
    grad.addColorStop(1, '#1c2748');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  return new THREE.CanvasTexture(canvas);
}

function createCandyStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 8);
    ctx.fillStyle = '#c62828';
    ctx.fillRect(0, 0, 32, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 1);
  return tex;
}

function createRoundedBoxGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const minDim = Math.min(w, h, d);
  if (minDim < 0.03) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const bevel = Math.min(0.16, minDim * 0.34);
  const bw = w - 2 * bevel;
  const bd = d - 2 * bevel;
  const r = (Math.min(bw, bd) / 2) * 0.6;
  const x0 = -bw / 2;
  const z0 = -bd / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x0 + r, z0);
  shape.lineTo(x0 + bw - r, z0);
  shape.quadraticCurveTo(x0 + bw, z0, x0 + bw, z0 + r);
  shape.lineTo(x0 + bw, z0 + bd - r);
  shape.quadraticCurveTo(x0 + bw, z0 + bd, x0 + bw - r, z0 + bd);
  shape.lineTo(x0 + r, z0 + bd);
  shape.quadraticCurveTo(x0, z0 + bd, x0, z0 + bd - r);
  shape.lineTo(x0, z0 + r);
  shape.quadraticCurveTo(x0, z0, x0 + r, z0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -(h - 2 * bevel) / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

const gRad = (r: number, t: number) => r * Math.pow(1 - t, 0.82);
const lobeF = (ang: number, seed: number, lobes: number) => 0.5 + 0.5 * Math.sin(lobes * ang + seed * 1.7);
const smoothstep = (x: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function createPineGreenGeo(
  r: number,
  h: number,
  seed = 0,
  lobes = 7,
  amp = 0.1,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.3),
    new THREE.Vector2(r * 0.5, -0.28),
    new THREE.Vector2(r * 0.86, -0.2),
    new THREE.Vector2(r * 0.98, -0.07),
    new THREE.Vector2(r, 0.02),
  ];
  for (let i = 1; i <= 18; i++) {
    const t = i / 18;
    pts.push(new THREE.Vector2(Math.max(0.001, gRad(r, t)), h * t));
  }
  const geo = new THREE.LatheGeometry(pts, 64);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(0x0f4a22);
  const c1 = new THREE.Color(0x1f7a33);
  const c2 = new THREE.Color(0x3a9a46);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    const edge = smoothstep(rad, r * 0.4, r * 0.98);
    const lf = lobeF(ang, seed, lobes);
    const sc = 1 + amp * edge * (lf - 0.35);
    pos.setX(i, x * sc);
    pos.setZ(i, z * sc);
    pos.setY(i, y - edge * r * 0.1 * lf * lf);

    const yt = Math.max(0, Math.min(1, y / h));
    tmp.copy(c0).lerp(c1, smoothstep(y, -0.2, h * 0.35)).lerp(c2, 0.65 * smoothstep(yt, 0.45, 1));
    tmp.multiplyScalar(0.82 + 0.28 * lf * edge + 0.1 * Math.sin(ang * 23 + y * 5));
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

function createPineSnowGeo(
  r: number,
  h: number,
  seed: number,
  tStart: number,
  drop: number,
  rimAmp: number,
  lobes: number,
  tEnd = 1,
): THREE.BufferGeometry {
  const overhang = Math.min(0.2, 0.07 + rimAmp * 0.55);
  const r0 = gRad(r, tStart) + overhang;
  const y0 = tStart * h;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, y0 - 0.2),
    new THREE.Vector2(r0 * 0.5, y0 - 0.19),
    new THREE.Vector2(r0 * 0.85, y0 - 0.13),
    new THREE.Vector2(r0 * 0.97, y0 - 0.05),
    new THREE.Vector2(r0 + 0.03, y0 + 0.03),
  ];
  const steps = 20;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const t = tStart + (tEnd - tStart) * u;
    if (h * t < y0 + 0.1) continue;
    const ov = 0.03 + (overhang - 0.03) * Math.pow(1 - u, 0.9);
    pts.push(new THREE.Vector2(Math.max(0.001, gRad(r, Math.min(t, 0.999)) + ov), h * t));
  }
  if (tEnd >= 1) {
    pts.push(new THREE.Vector2(0.001, h + 0.03));
  } else {
    pts.push(new THREE.Vector2(Math.max(0.001, gRad(r, tEnd) * 0.97), h * tEnd));
  }

  const geo = new THREE.LatheGeometry(pts, 72);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const ang = Math.atan2(z, x);
    const rad = Math.hypot(x, z);
    const edge = Math.min(1, Math.max(0, (rad - r0 * 0.5) / (r0 * 0.5)));
    const lf = lobeF(ang, seed, lobes);
    const sc = 1 + edge * 0.06 * (lf - 0.35);
    pos.setX(i, x * sc);
    pos.setZ(i, z * sc);
    pos.setY(i, y - edge * (drop * 0.45 + r * 0.1) * lf * lf * (y < y0 + 0.2 ? 1 : 0.3));
  }
  geo.computeVertexNormals();
  return geo;
}

interface PenguinRig {
  g: THREE.Group;
  feet: THREE.Mesh[];
  fl: THREE.Mesh[];
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  sp: number;
  ph: number;
}

interface RouteSeg {
  t0: number;
  t1: number;
  a: [number, number];
  b: [number, number];
  walk: boolean;
  hide: boolean;
}

interface VisitorRig {
  g: THREE.Group;
  feet: THREE.Mesh[];
  fl: THREE.Mesh[];
  route: { seg: RouteSeg[]; T: number; iv: [number, number][] };
  offset: number;
  head: number;
}

export function buildPineGardenScenery(): PineGardenSceneryHandle {
  const root = new THREE.Group();

  const std = (color: number, emissive = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive });

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    parent: THREE.Object3D = root,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7ff,
    emissive: 0x181f38,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const darkMat = std(0x111111);
  const redMat = std(0xc62828);
  const orangeMat = std(0xff9a1a);
  const sphereGeo = (r: number, seg = 16) => new THREE.SphereGeometry(r, seg, seg);

  const glowTex = createRadialGlowTexture('rgba(255,210,120,1)', 'rgba(255,170,60,0)');
  const smokeTex = createRadialGlowTexture('rgba(230,235,255,0.55)', 'rgba(230,235,255,0)');
  const groundTex = createGroundRadialTexture();
  const stripeTex = createCandyStripeTexture();

  // 1. Radial warm-to-cool snow ground
  const ground = addMesh(
    new THREE.CircleGeometry(75, 64),
    new THREE.MeshBasicMaterial({ map: groundTex }),
    0,
    0,
    0,
  );
  ground.rotation.x = -Math.PI / 2;

  // 2. Snow-capped background pine forest
  const pineCache: Record<string, THREE.BufferGeometry> = {};
  const pineMats = [0xffffff, 0xdcffe4, 0xeaffd6].map(
    (c) => new THREE.MeshStandardMaterial({ vertexColors: true, color: c, roughness: 0.92 }),
  );
  const trunkMat = std(0x4a2512);
  const pineTrunkGeo = new THREE.CylinderGeometry(0.25, 0.3, 0.9, 10);

  const spawnPine = (x: number, z: number, sc: number, idx: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(sc * 0.85);
    g.rotation.y = (idx * 1.37) % (Math.PI * 2);
    root.add(g);

    const fMat = pineMats[idx % pineMats.length];
    addMesh(pineTrunkGeo, trunkMat, 0, 0.45, 0, g);

    for (let t = 0; t < 4; t++) {
      const r = 1.5 - t * 0.33;
      const yb = 0.7 + t * 0.8;
      const h = 1.35;
      const gk = `g${t}`;
      const sk = `s${t}`;
      const gGeo = (pineCache[gk] ??= createPineGreenGeo(r, h, t + 10, 7, 0.1));
      const sGeo = (pineCache[sk] ??=
        t === 3
          ? createPineSnowGeo(r, h, t + 10, 0.4, 0.13, 0.12, 7, 1)
          : createPineSnowGeo(r, h, t + 10, 0.38, 0.13, 0.12, 7));
      addMesh(gGeo, fMat, 0, yb, 0, g);
      addMesh(sGeo, snowMat, 0, yb, 0, g);
    }
  };

  const pineCoords: Array<[number, number, number]> = [
    [-8, -12, 1.5],
    [4, -13, 1.5],
    [16, -7, 1.3],
    [19.5, -5, 1.2],
    [14.5, -6, 1.1],
    [21.5, -1.5, 1.3],
    [-4, -16, 2],
    [1, -20, 2.4],
    [7, -17, 1.9],
    [-10, -18, 2.1],
    [-16, -14, 1.8],
    [11, -12, 1.7],
    [15, -15, 2.2],
    [20, -12, 1.9],
    [-1, -26, 2.6],
    [9, -24, 2.4],
    [-8, -25, 2.3],
  ];
  pineCoords.forEach(([x, z, s], idx) => spawnPine(x, z, s, idx));

  // 3. Nordic Wooden Cabin + Chimney Smoke + Swinging Door
  const cabin = new THREE.Group();
  cabin.position.set(12.5, 0, -4);
  cabin.rotation.y = -0.3;
  cabin.scale.setScalar(1.05);
  root.add(cabin);

  const woodMat = std(0x4a2512);
  addMesh(createRoundedBoxGeometry(4.6, 0.35, 4), std(0x6f6a74), 0, 0.17, 0, cabin);
  addMesh(createRoundedBoxGeometry(4.2, 2.6, 3.6), std(0x9a6a3a), 0, 1.3, 0, cabin);
  [0.7, 1.2, 1.7, 2.2].forEach((y) =>
    addMesh(createRoundedBoxGeometry(4.24, 0.07, 3.64), std(0x7d522b), 0, y, 0, cabin),
  );

  [-1, 1].forEach((side) => {
    const roof = addMesh(
      new THREE.BoxGeometry(3, 0.3, 4.2),
      std(0x8a3a2a),
      side * 1.15,
      3.2,
      0,
      cabin,
    );
    roof.rotation.z = -side * 0.62;
    const roofSnow = addMesh(
      new THREE.BoxGeometry(3.05, 0.22, 4.3),
      snowMat,
      side * 1.2,
      3.37,
      0,
      cabin,
    );
    roofSnow.rotation.z = -side * 0.62;
  });

  addMesh(createRoundedBoxGeometry(0.6, 1.5, 0.6), std(0x7a3a30), 1.1, 3.9, -0.8, cabin);
  addMesh(createRoundedBoxGeometry(0.75, 0.2, 0.75), snowMat, 1.1, 4.7, -0.8, cabin);

  {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-2.25, 2.45);
    gableShape.lineTo(2.25, 2.45);
    gableShape.lineTo(0, 3.95);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.14, bevelEnabled: false });
    gableGeo.translate(0, 0, -0.07);
    const gableMat = std(0x8a5a30);
    [-1, 1].forEach((s) => {
      const m = new THREE.Mesh(gableGeo, gableMat);
      m.position.z = s * 1.8;
      cabin.add(m);
    });
    addMesh(
      new THREE.CircleGeometry(0.3, 20),
      new THREE.MeshBasicMaterial({ color: 0xffc060 }),
      0,
      3.1,
      1.88,
      cabin,
    );
    addMesh(new THREE.TorusGeometry(0.3, 0.05, 8, 20), woodMat, 0, 3.1, 1.88, cabin);
  }

  addMesh(createRoundedBoxGeometry(1.05, 1.7, 0.1), woodMat, -0.8, 0.95, 1.79, cabin);
  addMesh(
    createRoundedBoxGeometry(0.8, 1.5, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xffb457 }),
    -0.8,
    0.85,
    1.835,
    cabin,
  );

  const cabinDoor = new THREE.Group();
  cabinDoor.position.set(-1.2, 0.85, 1.84);
  cabin.add(cabinDoor);
  addMesh(createRoundedBoxGeometry(0.8, 1.5, 0.12), redMat, 0.4, 0, 0, cabinDoor);
  addMesh(sphereGeo(0.05, 8), std(0xe6c35c), 0.66, 0, 0.09, cabinDoor);
  addMesh(new THREE.TorusGeometry(0.22, 0.07, 8, 20), std(0x1f6b2a), 0.4, 0.4, 0.09, cabinDoor);
  addMesh(sphereGeo(0.07, 8), redMat, 0.4, 0.18, 0.11, cabinDoor);

  addMesh(createRoundedBoxGeometry(1.5, 0.18, 0.9), std(0x8a8f9c), -0.8, 0.35, 2.3, cabin);
  addMesh(createRoundedBoxGeometry(1.5, 0.05, 0.9), snowMat, -0.8, 0.47, 2.3, cabin);

  addMesh(createRoundedBoxGeometry(1.2, 1.2, 0.1), woodMat, 1, 1.5, 1.79, cabin);
  addMesh(
    createRoundedBoxGeometry(0.9, 0.9, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffc060 }),
    1,
    1.5,
    1.84,
    cabin,
  );
  addMesh(createRoundedBoxGeometry(0.05, 0.9, 0.14), woodMat, 1, 1.5, 1.86, cabin);
  addMesh(createRoundedBoxGeometry(0.9, 0.05, 0.14), woodMat, 1, 1.5, 1.86, cabin);
  [0.28, 1.72].forEach((x) =>
    addMesh(createRoundedBoxGeometry(0.32, 1.1, 0.1), std(0x2a7a3a), x, 1.5, 1.82, cabin),
  );
  addMesh(createRoundedBoxGeometry(1.3, 0.1, 0.32), snowMat, 1, 0.88, 1.93, cabin);
  addMesh(createRoundedBoxGeometry(4.4, 0.25, 0.2), snowMat, 0, 0.4, 1.95, cabin);

  const eaveCols = [0xff5a5a, 0xffd27a, 0x7ad0ff, 0x8aff9a];
  const eaveBulbs: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 8; i++) {
      const b = addMesh(
        sphereGeo(0.075, 8),
        new THREE.MeshBasicMaterial({ color: eaveCols[(i + (side > 0 ? 1 : 0)) % 4] }),
        side * 2.42,
        2.3,
        -1.9 + i * 0.54,
        cabin,
      );
      b.userData.p = i * 0.9 + side;
      eaveBulbs.push(b);
    }
  });

  cabin.updateMatrixWorld(true);
  const chimneyPos = cabin.localToWorld(new THREE.Vector3(1.1, 4.9, -0.8));

  const doorGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0,
  });
  const doorGlow = new THREE.Sprite(doorGlowMat);
  doorGlow.position.copy(cabin.localToWorld(new THREE.Vector3(-0.8, 0.9, 2.1)));
  doorGlow.scale.set(3.2, 3.2, 1);
  root.add(doorGlow);

  const smokeSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: smokeTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    s.userData.t = i / 14;
    root.add(s);
    smokeSprites.push(s);
  }

  // 4. Fences, Gate Posts, Stepping Stones, Lamps, Candy Canes, Bench, Snow Mounds
  const fenceP = (x1: number, z1: number, x2: number, z2: number) => {
    const fMat = std(0x8a5a30);
    const fg = new THREE.Group();
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.round(len / 0.8));
    fg.position.set(x1, 0, z1);
    fg.rotation.y = -Math.atan2(dz, dx);
    root.add(fg);

    for (let i = 0; i <= steps; i++) {
      const px = (i * len) / steps;
      addMesh(createRoundedBoxGeometry(0.14, 1, 0.08), fMat, px, 0.5, 0, fg);
      addMesh(createRoundedBoxGeometry(0.2, 0.09, 0.13), snowMat, px, 1.04, 0, fg);
    }
    [0.35, 0.72].forEach((ry) =>
      addMesh(createRoundedBoxGeometry(len, 0.08, 0.06), fMat, len / 2, ry, -0.07, fg),
    );
    addMesh(createRoundedBoxGeometry(len, 0.05, 0.1), snowMat, len / 2, 0.78, -0.07, fg);
  };

  const post = (x: number, z: number) => {
    addMesh(createRoundedBoxGeometry(0.28, 1.5, 0.28), std(0x6b3f1f), x, 0.75, z);
    addMesh(createRoundedBoxGeometry(0.4, 0.1, 0.4), snowMat, x, 1.52, z);
  };

  fenceP(-19, -3, -9.5, -1.8);
  fenceP(6.0, 0.3, 8.5, 0.3);
  fenceP(10.8, 0.3, 19.5, 0.3);
  post(8.5, 0.3);
  post(10.8, 0.3);

  // Stepping stones leading to the cabin
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const x = 11.1 + (6.4 - 11.1) * t + Math.sin(t * 5) * 0.25;
    const z = -1.2 + (3.6 + 1.2) * t;
    const st = addMesh(
      new THREE.CylinderGeometry(0.55, 0.6, 0.07, 16),
      std(0xa9b6d6),
      x,
      0.04,
      z,
    );
    st.scale.set(1.25, 1, 0.9);
    st.rotation.y = t * 2;
  }

  const lamp = (x: number, z: number) => {
    addMesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 8), darkMat, x, 1.1, z);
    addMesh(sphereGeo(0.2, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a }), x, 2.3, z);
    const pt = new THREE.PointLight(0xffc070, 0.9, 8);
    pt.position.set(x, 2.3, z);
    root.add(pt);
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sp.position.set(x, 2.3, z);
    sp.scale.set(1.8, 1.8, 1);
    root.add(sp);
  };

  lamp(8, 0.9);
  lamp(11.3, 0.9);
  lamp(-11, -0.5);

  const cane = (x: number, z: number, sc: number, rotY = 0) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1.2, 0),
      new THREE.Vector3(0.1, 1.55, 0),
      new THREE.Vector3(0.35, 1.65, 0),
      new THREE.Vector3(0.58, 1.5, 0),
      new THREE.Vector3(0.62, 1.25, 0),
    ]);
    const mesh = addMesh(
      new THREE.TubeGeometry(curve, 30, 0.07, 8),
      new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.5 }),
      x,
      0,
      z,
    );
    mesh.scale.setScalar(sc);
    mesh.rotation.y = rotY;
  };
  cane(-7.4, 3.2, 0.85, 0.4);
  cane(7.1, 2.4, 0.78, -0.5);

  // Wooden snow-covered bench near the cabin
  {
    const bg = new THREE.Group();
    bg.position.set(16.6, 0, -1.6);
    bg.rotation.y = -0.3;
    root.add(bg);
    addMesh(createRoundedBoxGeometry(2, 0.15, 0.7), std(0x8a5a30), 0, 0.9, 0, bg);
    addMesh(createRoundedBoxGeometry(2, 0.12, 0.4), std(0x8a5a30), 0, 1.5, -0.3, bg);
    addMesh(createRoundedBoxGeometry(2.1, 0.2, 0.8), snowMat, 0, 1.05, 0, bg);
    [-0.8, 0.8].forEach((bx) =>
      addMesh(createRoundedBoxGeometry(0.12, 0.9, 0.5), std(0x6b3f1f), bx, 0.45, 0, bg),
    );
  }

  // Snow mounds
  const moundSpecs: Array<[number, number, number]> = [
    [9.8, -6.2, 0.9],
    [16.4, -3.2, 0.8],
    [18.6, -0.6, 0.7],
    [-18, -1.2, 0.8],
    [-12.5, -0.6, 0.7],
    [6.6, -0.7, 0.7],
    [-16.5, 4, 0.9],
  ];
  moundSpecs.forEach(([x, z, sc]) => {
    const m = addMesh(sphereGeo(1, 16), snowMat, x, 0, z);
    m.scale.set(sc * 1.7, sc * 0.38, sc * 1.1);
  });

  // 5. Waddling Penguins & Cabin Visitors
  const makePenguin = (scale: number, hatColor: number, scarfColor: number) => {
    const g = new THREE.Group();
    g.scale.setScalar(scale);
    root.add(g);

    const bodyGeo = new THREE.SphereGeometry(1, 28, 20);
    const pos = bodyGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cNavy = new THREE.Color(0x1b2233);
    const cCream = new THREE.Color(0xf6f2ea);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const u = (y + 1) / 2;
      const taper = 1.1 - 0.38 * Math.pow(u, 1.5);
      x *= taper * 0.6;
      z *= taper * 0.54;
      y *= 0.74;
      pos.setXYZ(i, x, y + 0.74, z);
      const bellyMask = smoothstep(z / 0.54, 0.02, 0.5) * (1 - smoothstep(u, 0.8, 0.95));
      tmp.copy(cNavy).lerp(cCream, bellyMask);
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    bodyGeo.computeVertexNormals();
    g.add(
      new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }),
      ),
    );

    const navyMat = std(0x1b2233);
    addMesh(sphereGeo(0.34, 20), navyMat, 0, 1.52, 0, g);
    [-1, 1].forEach((s) => {
      const eyeW = addMesh(sphereGeo(0.095, 10), snowMat, s * 0.14, 1.57, 0.28, g);
      eyeW.scale.set(1, 1.1, 0.55);
      addMesh(sphereGeo(0.05, 8), std(0x05070c), s * 0.14, 1.57, 0.33, g);
      addMesh(sphereGeo(0.018, 6), snowMat, s * 0.125, 1.6, 0.365, g);
      const blush = addMesh(sphereGeo(0.06, 8), std(0xff9fb0), s * 0.24, 1.45, 0.24, g);
      blush.scale.set(1, 0.7, 0.5);
    });

    const beak = addMesh(new THREE.ConeGeometry(0.085, 0.24, 12), orangeMat, 0, 1.46, 0.41, g);
    beak.rotation.x = Math.PI / 2;
    beak.scale.set(1.15, 1, 0.65);

    const scarfMat = std(scarfColor);
    const scarfRing = addMesh(new THREE.TorusGeometry(0.33, 0.075, 8, 22), scarfMat, 0, 1.2, 0, g);
    scarfRing.rotation.x = Math.PI / 2;
    const scarfTail = addMesh(
      createRoundedBoxGeometry(0.13, 0.42, 0.05),
      scarfMat,
      0.27,
      0.98,
      0.22,
      g,
    );
    scarfTail.rotation.z = -0.15;

    const hat = addMesh(new THREE.ConeGeometry(0.3, 0.62, 18), std(hatColor), 0, 2, -0.03, g);
    hat.rotation.x = -0.18;
    const hatRim = addMesh(new THREE.TorusGeometry(0.3, 0.07, 8, 22), snowMat, 0, 1.79, 0, g);
    hatRim.rotation.x = Math.PI / 2;
    addMesh(sphereGeo(0.09, 10), snowMat, 0, 2.3, -0.17, g);

    const feet = [-1, 1].map((s) => {
      const f = addMesh(sphereGeo(0.17, 10), orangeMat, s * 0.22, 0.06, 0.15, g);
      f.scale.set(1, 0.4, 1.6);
      return f;
    });
    const fl = [-1, 1].map((s) => {
      const w = addMesh(sphereGeo(0.16, 10), navyMat, s * 0.6, 0.88, 0, g);
      w.scale.set(0.35, 1.5, 0.8);
      w.userData.s = s;
      return w;
    });
    return { g, feet, fl };
  };

  const waddle = (
    p: { g: THREE.Group; feet: THREE.Mesh[]; fl: THREE.Mesh[] },
    elapsed: number,
    moving: boolean,
    ph: number,
  ) => {
    const t = elapsed * 13 + ph * 5;
    const s = moving ? Math.sin(t) : 0;
    p.g.rotation.z = s * 0.13;
    p.g.position.y = (Math.abs(s) * 0.07 * p.g.scale.x) / 0.7;
    p.feet[0].position.z = 0.15 + s * 0.22;
    p.feet[1].position.z = 0.15 - s * 0.22;
    p.feet[0].position.y = 0.06 + (moving ? Math.max(0, Math.cos(t)) * 0.09 : 0);
    p.feet[1].position.y = 0.06 + (moving ? Math.max(0, -Math.cos(t)) * 0.09 : 0);
    p.fl.forEach((w) => {
      w.rotation.z = w.userData.s * (0.35 + 0.25 * s * w.userData.s);
    });
  };

  const penguins: PenguinRig[] = [
    [0.72, 0xc62828, 0xffd27a, 8.6, 6.4, 2.8, 1.2, 0.22, 0],
    [0.45, 0xe0b040, 0xc62828, 8.6, 6.4, 2.8, 1.2, 0.22, -0.55],
    [0.66, 0x2a7a3a, 0xc62828, -5.5, 7.6, 3.0, 1.1, -0.2, 2],
    [0.7, 0xf08a24, 0x2a7a3a, -13, 6, 2.2, 1.2, 0.2, 1],
    [0.42, 0xd04aa0, 0xffd27a, -13, 6, 2.2, 1.2, 0.2, 0.45],
    [0.62, 0x7a4ac0, 0xffffff, -15.2, 3.8, 1.1, 1, -0.22, 3],
    [0.58, 0x20a0a0, 0xc62828, -10.5, 8.2, 2.4, 0.9, 0.26, 5],
  ].map(([sc, hc, scc, cx, cz, rx, rz, sp, ph]) => ({
    ...makePenguin(sc, hc, scc),
    cx,
    cz,
    rx,
    rz,
    sp,
    ph,
  }));

  // Cabin visitor penguins
  const cw = (x: number, z: number) => cabin.localToWorld(new THREE.Vector3(x, 0, z));
  const F0 = cw(-0.8, 3.4);
  const I0 = cw(-0.8, 1.15);

  const buildRoute = (
    waypoints: Array<{ p: [number, number]; wait?: number; hide?: boolean; m?: 'F' | 'I' }>,
    speed: number,
  ) => {
    const seg: RouteSeg[] = [];
    const marks: Record<string, number[]> = {};
    let T = 0;
    waypoints.forEach((wp, idx) => {
      if (idx > 0) {
        const prev = waypoints[idx - 1].p;
        const dist = Math.hypot(wp.p[0] - prev[0], wp.p[1] - prev[1]) / speed;
        seg.push({ t0: T, t1: T + dist, a: prev, b: wp.p, walk: true, hide: false });
        T += dist;
      }
      if (wp.m) {
        (marks[wp.m] ??= []).push(T);
      }
      if (wp.wait) {
        seg.push({
          t0: T,
          t1: T + wp.wait,
          a: wp.p,
          b: wp.p,
          walk: false,
          hide: Boolean(wp.hide),
        });
        T += wp.wait;
      }
    });
    const iv: [number, number][] = [
      [marks.F[0] - 1.6, marks.I[0] + 0.8],
      [marks.I[0] + 4.5 - 0.8, marks.F[1] + 1.6],
    ];
    return { seg, T, iv };
  };

  const visitors: VisitorRig[] = (
    [
      [0.62, 0x3a6ad0, 0xffffff, 0],
      [0.56, 0xe0b040, 0xc62828, 1 / 3],
      [0.5, 0xd04aa0, 0xffd27a, 2 / 3],
    ] as Array<[number, number, number, number]>
  ).map(([sc, hc, scc, phaseFrac]) => {
    const rig = makePenguin(sc, hc, scc);
    const p1: [number, number] = [7.2, 3.9];
    const p2: [number, number] = [8.4, 1.8];
    const p3: [number, number] = [9.7, 0.4];
    const fPt: [number, number] = [F0.x, F0.z];
    const iPt: [number, number] = [I0.x, I0.z];
    const route = buildRoute(
      [
        { p: p1, wait: 2 },
        { p: p2 },
        { p: p3 },
        { p: fPt, m: 'F' },
        { p: iPt, m: 'I', wait: 4.5, hide: true },
        { p: fPt, m: 'F' },
        { p: p3 },
        { p: p2 },
        { p: p1 },
        { p: [9.8, 6.4] },
        { p: [6.8, 6.9] },
        { p: p1 },
      ],
      1.4,
    );
    return {
      ...rig,
      route,
      offset: phaseFrac * route.T,
      head: 0,
    };
  });

  let doorOpen = 0;

  const update = (elapsed: number, delta: number) => {
    eaveBulbs.forEach((b) => {
      const s = 0.75 + 0.5 * Math.abs(Math.sin(elapsed * 2 + (b.userData.p as number)));
      b.scale.setScalar(s);
    });

    smokeSprites.forEach((s) => {
      s.userData.t = ((s.userData.t as number) + 0.0035 * (delta * 60)) % 1;
      const t = s.userData.t as number;
      s.position.set(
        chimneyPos.x + 0.3 + t * 1.8 + Math.sin(t * 8) * 0.2,
        chimneyPos.y - 0.5 + t * 5,
        chimneyPos.z,
      );
      s.scale.setScalar(0.6 + t * 2.2);
      s.material.opacity = (1 - t) * 0.6;
    });

    penguins.forEach((p) => {
      const ang = p.ph + elapsed * p.sp;
      const dir = p.sp > 0 ? 1 : -1;
      p.g.position.set(p.cx + p.rx * Math.cos(ang), 0, p.cz + p.rz * Math.sin(ang));
      p.g.rotation.y = Math.atan2(-p.rx * Math.sin(ang) * dir, p.rz * Math.cos(ang) * dir);
      waddle(p, elapsed, true, p.ph);
    });

    let targetDoorOpen = 0;
    visitors.forEach((v) => {
      const t = (elapsed + v.offset) % v.route.T;
      const seg =
        v.route.seg.find((s) => t >= s.t0 && t < s.t1) ??
        v.route.seg[v.route.seg.length - 1];
      const u = Math.min(1, (t - seg.t0) / (seg.t1 - seg.t0 || 1));
      v.g.position.set(
        seg.a[0] + (seg.b[0] - seg.a[0]) * u,
        0,
        seg.a[1] + (seg.b[1] - seg.a[1]) * u,
      );
      if (seg.walk) {
        const yaw = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
        let diff = yaw - v.head;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        v.head += diff * Math.min(1, delta * 8);
      }
      v.g.rotation.y = v.head;
      v.g.visible = !seg.hide;
      waddle(v, elapsed, seg.walk, v.offset);
      v.route.iv.forEach(([a, b]) => {
        if (t >= a && t < b) targetDoorOpen = 1;
      });
    });

    doorOpen += (targetDoorOpen - doorOpen) * Math.min(1, delta * 3.5);
    cabinDoor.rotation.y = -1.75 * doorOpen;
    doorGlowMat.opacity = doorOpen * 0.9;
  };

  const dispose = () => {
    glowTex.dispose();
    smokeTex.dispose();
    groundTex.dispose();
    stripeTex.dispose();
  };

  return { group: root, update, dispose };
}

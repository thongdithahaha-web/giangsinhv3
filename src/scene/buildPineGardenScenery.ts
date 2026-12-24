import * as THREE from 'three';
import { SANTA_DELIVERY_SPOTS } from '../utils/santaSkyFlight';

export interface PineGardenSceneryHandle {
  group: THREE.Group;
  update: (elapsed: number, delta: number) => void;
  setSpecialGiftGuide: (
    x: number,
    z: number,
    active: boolean,
    durationSec?: number,
    thoughtText?: string,
  ) => void;
  setMailboxPromptVisible: (visible: boolean) => void;
  isGuideActive: () => boolean;
  triggerPenguinDance: (durationSec?: number) => void;
  dispose: () => void;
}

export function createRadialGlowTexture(innerRgba: string, outerRgba: string): THREE.CanvasTexture {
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
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function createGroundRadialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    grad.addColorStop(0, '#f6e6c8');
    grad.addColorStop(0.12, '#ece6ee');
    grad.addColorStop(0.4, '#c6d1ea');
    grad.addColorStop(0.75, '#6d7ca8');
    grad.addColorStop(1, '#1c2748');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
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

export function createRoundedBoxGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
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

export function createPineGreenGeo(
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
  const geo = new THREE.LatheGeometry(pts, 112);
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

export function createPineSnowGeo(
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

  const geo = new THREE.LatheGeometry(pts, 128);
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

export function buildPineGardenScenery(clickables?: THREE.Object3D[]): PineGardenSceneryHandle {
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
  fenceP(4.6, 0.3, 8.5, 0.3);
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
    const pt = new THREE.PointLight(0xffc070, 0.9, 8, 1);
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

  // (candy canes removed to match exact noelx.html silhouette)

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
    [3.2, 6.0, 0.7],
    [-16.5, 4, 0.9],
  ];
  moundSpecs.forEach(([x, z, sc]) => {
    const m = addMesh(sphereGeo(1, 16), snowMat, x, 0, z);
    m.scale.set(sc * 1.7, sc * 0.38, sc * 1.1);
  });

  // Decorative yard gift boxes near cabin & left field (from noelx.html)
  const addDecoGift = (
    x: number,
    z: number,
    sc: number,
    boxCol: number,
    ribCol: number,
    kind: 'classic' | 'plain' | 'dots' | 'stripe' = 'plain',
    y = 0,
    h = 0.8,
    rotY = 0,
  ) => {
    const gg = new THREE.Group();
    gg.position.set(x, y, z);
    gg.scale.setScalar(sc);
    gg.rotation.y = rotY;
    root.add(gg);
    const acc = new THREE.Color(boxCol).lerp(new THREE.Color(0xffffff), 0.5).getHex();
    const bMat =
      kind === 'plain' || kind === 'classic'
        ? new THREE.MeshStandardMaterial({ color: boxCol, roughness: 0.45, metalness: 0.05 })
        : new THREE.MeshStandardMaterial({
            map: createGiftWrapTexture(kind, boxCol, acc),
            roughness: 0.5,
          });
    addMesh(createRoundedBoxGeometry(1, h * 0.82, 1), bMat, 0, h * 0.41, 0, gg);
    addMesh(
      createRoundedBoxGeometry(1.08, h * 0.18, 1.08),
      new THREE.MeshStandardMaterial({ color: boxCol, roughness: 0.4 }),
      0,
      h * 0.82,
      0,
      gg,
    );
    const rMat = new THREE.MeshStandardMaterial({
      color: ribCol,
      roughness: 0.35,
      metalness: 0.25,
      emissive: 0x1a1200,
    });
    addMesh(createRoundedBoxGeometry(0.17, h + 0.03, 1.1), rMat, 0, h * 0.5, 0, gg);
    addMesh(createRoundedBoxGeometry(1.1, h + 0.03, 0.17), rMat, 0, h * 0.5, 0, gg);
    return h * sc;
  };

  // Lush stacked gift pile around the tree base (matching noelx.html, clear of mailbox/snowman)
  {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const pal = [0xc62828, 0x1f7a3a, 0x2c5fc0, 0xe0b040, 0x7a3aa0, 0xe8e8f0, 0xd2691e, 0x20a0a0];
    const rbs = [0xe6c35c, 0xc62828, 0xffffff, 0xe6c35c, 0xe8e8f0];
    const kinds: Array<'classic' | 'plain' | 'dots' | 'stripe'> = ['classic', 'plain', 'dots', 'stripe'];
    const blocked: Array<[number, number, number]> = [
      [6.4, 1.9, 1.3],
      [5.2, 3.0, 1.3],
      ...SANTA_DELIVERY_SPOTS.map((spot): [number, number, number] => [spot.x, spot.z, 1.0]),
    ];
    const placed: Array<[number, number, number]> = [];
    const ok = (gx: number, gz: number, gr: number) =>
      blocked.every(([bx, bz, br]) => Math.hypot(gx - bx, gz - bz) > br + gr) &&
      placed.every(([px, pz, pr]) => Math.hypot(gx - px, gz - pz) > (pr + gr) * 0.85);

    let tries = 0;
    let count = 0;
    while (count < 26 && tries < 800) {
      tries++;
      const a = (rnd() * 2 - 1) * Math.PI * (rnd() < 0.8 ? 0.62 : 1);
      const R = 3.5 + rnd() * 3.1;
      const gx = Math.sin(a) * R;
      const gz = Math.cos(a) * R;
      const sz = 0.45 + rnd() * 0.5;
      if (!ok(gx, gz, sz * 0.75)) continue;
      placed.push([gx, gz, sz * 0.75]);
      count++;
      const h1 = 0.7 + rnd() * 0.35;
      const topY = addDecoGift(
        gx,
        gz,
        sz,
        pal[(rnd() * pal.length) | 0],
        rbs[(rnd() * rbs.length) | 0],
        kinds[(rnd() * kinds.length) | 0],
        0,
        h1,
        rnd() * 6.28,
      );
      if (sz > 0.7 && rnd() < 0.5) {
        addDecoGift(
          gx,
          gz,
          sz * 0.55,
          pal[(rnd() * pal.length) | 0],
          rbs[(rnd() * rbs.length) | 0],
          kinds[(rnd() * kinds.length) | 0],
          topY,
          0.7 + rnd() * 0.35,
          rnd() * 6.28,
        );
      }
    }
  }

  addDecoGift(13.6, -0.7, 0.6, 0x1f7a3a, 0xe6c35c, 'stripe', 0, 0.8, 0);
  addDecoGift(14.3, -0.5, 0.45, 0xe0b040, 0xc62828, 'plain', 0, 0.8, 0);
  addDecoGift(-14.5, 5.5, 0.7, 0xc62828, 0xffffff, 'dots', 0, 0.8, 0);

  // Soft warm golden glow texture + bright halo matching noelx.html
  const mailPos = new THREE.Vector3(6.4, 0, 1.9);
  const mailGroup = new THREE.Group();
  mailGroup.position.copy(mailPos);
  mailGroup.scale.setScalar(0.85);
  root.add(mailGroup);
  const mailWood = std(0x6b3f1f);
  const mailGold = std(0xe6c35c, 0x201400);
  addMesh(createRoundedBoxGeometry(0.24, 2, 0.24), mailWood, 0, 1, 0, mailGroup);
  addMesh(createRoundedBoxGeometry(0.8, 0.12, 0.5), mailWood, 0, 1.95, 0, mailGroup);
  addMesh(createRoundedBoxGeometry(1.3, 0.5, 0.85), redMat, 0, 2.2, 0, mailGroup);
  const mailArch = addMesh(
    new THREE.CylinderGeometry(0.42, 0.42, 1.3, 20),
    redMat,
    0,
    2.45,
    0,
    mailGroup,
  );
  mailArch.rotation.z = Math.PI / 2;
  const mailCap = addMesh(sphereGeo(0.5, 16), snowMat, 0, 2.9, 0, mailGroup);
  mailCap.scale.set(1.35, 0.28, 0.95);
  addMesh(createRoundedBoxGeometry(0.7, 0.34, 0.04), mailGold, 0, 2.28, 0.43, mailGroup);
  addMesh(createRoundedBoxGeometry(0.5, 0.07, 0.05), darkMat, 0, 2.55, 0.43, mailGroup);
  addMesh(sphereGeo(0.08, 8), redMat, 0, 2.26, 0.47, mailGroup);
  addMesh(createRoundedBoxGeometry(0.07, 0.6, 0.07), mailGold, 0.72, 2.45, 0, mailGroup);
  addMesh(createRoundedBoxGeometry(0.34, 0.2, 0.05), std(0xffd27a, 0x402800), 0.88, 2.7, 0, mailGroup);
  const mailBase = addMesh(sphereGeo(1, 14), snowMat, 0, 0, 0, mailGroup);
  mailBase.scale.set(0.9, 0.2, 0.9);

  const mailIconCanvas = document.createElement('canvas');
  mailIconCanvas.width = 128;
  mailIconCanvas.height = 128;
  const mIconCtx = mailIconCanvas.getContext('2d');
  if (mIconCtx) {
    mIconCtx.fillStyle = '#14203a';
    mIconCtx.beginPath();
    mIconCtx.arc(64, 60, 50, 0, Math.PI * 2);
    mIconCtx.fill();
    mIconCtx.lineWidth = 6;
    mIconCtx.strokeStyle = '#e6b84a';
    mIconCtx.stroke();
    mIconCtx.fillStyle = '#fff';
    mIconCtx.fillRect(34, 40, 60, 40);
    mIconCtx.strokeStyle = '#ccc';
    mIconCtx.lineWidth = 2;
    mIconCtx.beginPath();
    mIconCtx.moveTo(34, 40);
    mIconCtx.lineTo(64, 66);
    mIconCtx.lineTo(94, 40);
    mIconCtx.stroke();
    mIconCtx.fillStyle = '#e53950';
    mIconCtx.font = '28px sans-serif';
    mIconCtx.textAlign = 'center';
    mIconCtx.fillText('❤', 64, 70);
    mIconCtx.fillStyle = '#14203a';
    mIconCtx.beginPath();
    mIconCtx.moveTo(52, 108);
    mIconCtx.lineTo(76, 108);
    mIconCtx.lineTo(64, 124);
    mIconCtx.fill();
  }
  const mailIconTex = new THREE.CanvasTexture(mailIconCanvas);
  const mailIcon = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: mailIconTex, depthTest: false }),
  );
  mailIcon.scale.set(1.22, 1.22, 1);
  mailIcon.position.set(mailPos.x, 3.25, mailPos.z);
  root.add(mailIcon);

  // 3D bouncing golden pointing arrow hovering right above the mailbox icon
  const mailArrowGroup = new THREE.Group();
  mailArrowGroup.position.set(mailPos.x, 4.08, mailPos.z);
  const mailArrowGold = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    emissive: 0xc27c08,
    emissiveIntensity: 0.72,
    metalness: 0.45,
    roughness: 0.24,
  });
  const mailArrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.38, 12), mailArrowGold);
  mailArrowShaft.position.y = 0.36;
  mailArrowGroup.add(mailArrowShaft);
  const mailArrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 14), mailArrowGold);
  mailArrowHead.rotation.x = Math.PI;
  mailArrowHead.position.y = 0.04;
  mailArrowGroup.add(mailArrowHead);
  const mailArrowHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe484,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  mailArrowHalo.position.y = 0.2;
  mailArrowHalo.scale.set(1.35, 1.35, 1);
  mailArrowGroup.add(mailArrowHalo);
  root.add(mailArrowGroup);

  // Speech bubble "Mở thư nè!" above the golden arrow so every visitor immediately spots the mailbox
  const mailBubbleCanvas = document.createElement('canvas');
  mailBubbleCanvas.width = 320;
  mailBubbleCanvas.height = 160;
  const mbCtx = mailBubbleCanvas.getContext('2d');
  if (mbCtx) {
    const drawPill = (x: number, y: number, w: number, h: number, r: number) => {
      mbCtx.beginPath();
      mbCtx.moveTo(x + r, y);
      mbCtx.lineTo(x + w - r, y);
      mbCtx.quadraticCurveTo(x + w, y, x + w, y + r);
      mbCtx.lineTo(x + w, y + h - r);
      mbCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      mbCtx.lineTo(x + r, y + h);
      mbCtx.quadraticCurveTo(x, y + h, x, y + h - r);
      mbCtx.lineTo(x, y + r);
      mbCtx.quadraticCurveTo(x, y, x + r, y);
      mbCtx.closePath();
    };
    mbCtx.clearRect(0, 0, 320, 160);
    mbCtx.save();
    mbCtx.shadowColor = 'rgba(5, 12, 34, 0.55)';
    mbCtx.shadowBlur = 14;
    mbCtx.shadowOffsetY = 5;
    mbCtx.fillStyle = '#fffcf5';
    drawPill(18, 16, 284, 102, 48);
    mbCtx.fill();
    mbCtx.restore();

    mbCtx.lineWidth = 6;
    mbCtx.strokeStyle = '#f2c144';
    drawPill(18, 16, 284, 102, 48);
    mbCtx.stroke();

    // Pointer tail at bottom center
    mbCtx.fillStyle = '#fffcf5';
    mbCtx.beginPath();
    mbCtx.moveTo(142, 116);
    mbCtx.lineTo(178, 116);
    mbCtx.lineTo(160, 148);
    mbCtx.closePath();
    mbCtx.fill();
    mbCtx.strokeStyle = '#f2c144';
    mbCtx.lineWidth = 5;
    mbCtx.beginPath();
    mbCtx.moveTo(142, 118);
    mbCtx.lineTo(160, 148);
    mbCtx.lineTo(178, 118);
    mbCtx.stroke();

    // Small festive heart-mail icon + crisp bold label
    mbCtx.fillStyle = '#b91c2b';
    mbCtx.beginPath();
    mbCtx.arc(62, 67, 22, 0, Math.PI * 2);
    mbCtx.fill();
    mbCtx.fillStyle = '#fff8e6';
    mbCtx.font = '24px sans-serif';
    mbCtx.textAlign = 'center';
    mbCtx.textBaseline = 'middle';
    mbCtx.fillText('💌', 62, 68);

    mbCtx.fillStyle = '#9f1224';
    mbCtx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
    mbCtx.textAlign = 'left';
    mbCtx.fillText('Mở thư nè!', 96, 69);
  }
  const mailBubbleTex = new THREE.CanvasTexture(mailBubbleCanvas);
  const mailBubbleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: mailBubbleTex, transparent: true, depthTest: false }),
  );
  mailBubbleSprite.scale.set(2.65, 1.32, 1);
  mailBubbleSprite.position.set(mailPos.x, 5.22, mailPos.z);
  mailBubbleSprite.renderOrder = 19;
  root.add(mailBubbleSprite);

  let mailboxPromptVisible = true;
  const setMailboxPromptVisible = (visible: boolean) => {
    mailboxPromptVisible = visible;
    mailArrowGroup.visible = visible;
    mailArrowShaft.visible = visible;
    mailArrowHead.visible = visible;
    mailBubbleSprite.visible = visible;
  };

  if (clickables) {
    mailGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData = { kind: 'mailbox', hint: 'Mở lá thư Giáng sinh duy nhất 💌' };
        clickables.push(child);
      }
    });
    mailArrowGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData = { kind: 'mailbox', hint: 'Mở lá thư Giáng sinh duy nhất 💌' };
        clickables.push(child);
      }
    });
    mailIcon.userData = { kind: 'mailbox', hint: 'Mở lá thư Giáng sinh duy nhất 💌' };
    mailBubbleSprite.userData = { kind: 'mailbox', hint: 'Mở lá thư Giáng sinh duy nhất 💌' };
    clickables.push(mailIcon, mailBubbleSprite);
  }

  // 4c. All 5 Yard Snowmen with plaid scarves & styled hats (exact noelx.html positions)
  const scarfTextures: THREE.CanvasTexture[] = [];
  const makeScarfTex = (c1: number, c2: number, vertical: boolean) => {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const h1 = `#${new THREE.Color(c1).getHexString()}`;
      const h2 = `#${new THREE.Color(c2).getHexString()}`;
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? h2 : h1;
        if (vertical) ctx.fillRect(i * 16, 0, 16, 128);
        else ctx.fillRect(0, i * 16, 128, 16);
      }
      ctx.strokeStyle = 'rgba(0,0,0,.12)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        if (vertical) {
          ctx.moveTo(0, i * 8 + 4);
          ctx.lineTo(128, i * 8 + 4);
        } else {
          ctx.moveTo(i * 8 + 4, 0);
          ctx.lineTo(i * 8 + 4, 128);
        }
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    scarfTextures.push(tex);
    return tex;
  };

  const SNOW_STYLES = {
    ushanka: { scarf: [0x2c6fc0, 0xffffff] as const, hat: 0xb71c1c },
    wreath: { scarf: [0xc62828, 0xf4ecd0] as const, hat: 0x1f7a3a },
    cowboy: { scarf: [0xe0a030, 0x8b4a1f] as const, hat: 0x8b5a2b },
    beanie: { scarf: [0x20a0a0, 0xffffff] as const, hat: 0x20a0a0 },
  };

  const spawnYardSnowman = (
    x: number,
    z: number,
    sc: number,
    style: keyof typeof SNOW_STYLES,
    rotY: number,
  ) => {
    const st = SNOW_STYLES[style];
    const sg = new THREE.Group();
    sg.position.set(x, 0, z);
    sg.scale.setScalar(sc);
    sg.rotation.y = rotY;
    root.add(sg);

    addMesh(sphereGeo(1, 28), snowMat, 0, 1, 0, sg);
    addMesh(sphereGeo(0.76, 24), snowMat, 0, 2.28, 0, sg);
    addMesh(sphereGeo(0.6, 20), snowMat, 0, 3.3, 0, sg);
    addMesh(sphereGeo(1.1, 18), snowMat, 0, 0.03, 0, sg).scale.set(1, 0.1, 1);

    const headR = (hx: number, hy: number) =>
      Math.sqrt(Math.max(0.02, 0.36 - hx * hx - (hy - 3.3) * (hy - 3.3)));
    const midR = (hy: number) => Math.sqrt(Math.max(0.02, 0.5776 - (hy - 2.28) * (hy - 2.28)));
    const botR = (hy: number) => Math.sqrt(Math.max(0.02, 1 - (hy - 1) * (hy - 1)));

    const [sc1, sc2] = st.scarf;
    const scRingMat = new THREE.MeshStandardMaterial({
      map: makeScarfTex(sc1, sc2, true),
      roughness: 0.95,
    });
    const scTailMat = new THREE.MeshStandardMaterial({
      map: makeScarfTex(sc1, sc2, false),
      roughness: 0.95,
    });
    addMesh(new THREE.TorusGeometry(0.5, 0.16, 12, 24), scRingMat, 0, 2.86, 0, sg).rotation.x =
      Math.PI / 2;
    addMesh(sphereGeo(0.2, 10), scRingMat, 0.42, 2.8, 0.32, sg);
    const tail = addMesh(new THREE.BoxGeometry(0.26, 0.85, 0.08), scTailMat, 0.3, 2.3, 0.52, sg);
    tail.rotation.set(0, 0, 0.1);

    const nose = addMesh(
      new THREE.ConeGeometry(0.085, 0.4, 12),
      orangeMat,
      0,
      3.26,
      headR(0, 3.26) + 0.15,
      sg,
    );
    nose.rotation.x = Math.PI / 2 + 0.12;
    [-1, 1].forEach((s) => {
      addMesh(sphereGeo(0.085, 10), std(0x0a0a10), s * 0.21, 3.46, headR(0.21, 3.46) + 0.01, sg);
      addMesh(sphereGeo(0.028, 6), snowMat, s * 0.19, 3.5, headR(0.19, 3.5) + 0.08, sg);
      addMesh(sphereGeo(0.09, 8), std(0xffa0a8), s * 0.37, 3.2, headR(0.37, 3.2) - 0.02, sg).scale.set(
        1,
        0.7,
        0.4,
      );
    });
    for (let k = -2; k <= 2; k++) {
      const sy = 3.1 + 0.03 * k * k;
      addMesh(sphereGeo(0.042, 6), darkMat, k * 0.1, sy, headR(k * 0.1, sy) + 0.01, sg);
    }
    [
      [2.5, midR],
      [2.1, midR],
      [1.55, botR],
      [1.1, botR],
    ].forEach(([by, fn]) =>
      addMesh(sphereGeo(0.09, 8), darkMat, 0, by as number, (fn as (y: number) => number)(by as number) + 0.02, sg),
    );

    const twigMat = std(0x5a2d17);
    const gloveMat = std(sc1);
    [-1, 1].forEach((s) => {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.66, 2.3, 0.05),
        new THREE.Vector3(s * 1.78, 1.94, 0.1),
      ]);
      addMesh(new THREE.TubeGeometry(armCurve, 4, 0.05, 8), twigMat, 0, 0, 0, sg);
      addMesh(sphereGeo(0.14, 12), gloveMat, s * 1.82, 1.93, 0.1, sg);
    });

    const hatMat = std(st.hat);
    if (style === 'ushanka') {
      addMesh(sphereGeo(0.64, 20), hatMat, 0, 3.82, 0, sg).scale.set(1, 0.78, 1);
      addMesh(new THREE.TorusGeometry(0.58, 0.17, 10, 24), snowMat, 0, 3.68, 0, sg).rotation.x =
        Math.PI / 2;
      [-1, 1].forEach((s) =>
        addMesh(sphereGeo(0.2, 10), snowMat, s * 0.64, 3.32, 0, sg).scale.set(0.6, 1.35, 1),
      );
    } else if (style === 'wreath') {
      addMesh(new THREE.TorusGeometry(0.52, 0.13, 10, 24), hatMat, 0, 3.9, 0, sg).rotation.x =
        Math.PI / 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        addMesh(sphereGeo(0.06, 8), redMat, Math.sin(a) * 0.52, 4.03, Math.cos(a) * 0.52, sg);
      }
    } else if (style === 'cowboy') {
      addMesh(new THREE.CylinderGeometry(0.92, 0.92, 0.06, 24), hatMat, 0, 3.88, 0, sg).scale.set(
        1,
        1,
        0.78,
      );
      addMesh(new THREE.CylinderGeometry(0.4, 0.46, 0.52, 20), hatMat, 0, 4.17, 0, sg);
      addMesh(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 20), std(0x2a1a10), 0, 3.99, 0, sg);
    } else {
      addMesh(sphereGeo(0.64, 20), hatMat, 0, 3.72, 0, sg).scale.set(1, 0.8, 1);
      addMesh(new THREE.TorusGeometry(0.6, 0.15, 10, 24), scRingMat, 0, 3.7, 0, sg).rotation.x =
        Math.PI / 2;
      addMesh(sphereGeo(0.22, 12), snowMat, 0, 4.32, 0, sg);
    }
    if (clickables) {
      sg.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData = { kind: 'snowman', hint: 'Chạm vào người tuyết để nghe lời chúc' };
          clickables.push(child);
        }
      });
    }
  };

  spawnYardSnowman(-11.5, 2.2, 0.42, 'beanie', 0.5);
  spawnYardSnowman(5.2, 3.0, 0.5, 'ushanka', -0.2);
  spawnYardSnowman(6.9, -1.2, 0.38, 'cowboy', -0.3);
  spawnYardSnowman(18.2, -2.4, 0.4, 'beanie', -0.6);
  spawnYardSnowman(-13.3, 0.2, 0.45, 'wreath', 0.4);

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
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const u = (y + 1) / 2;
        const taper = 1.1 - 0.38 * Math.pow(u, 1.5);
        pos.setXYZ(i, x * taper * 0.6, y * 0.74 + 0.74, z * taper * 0.54);
        const bellyMask = smoothstep(z * taper, 0.02, 0.5) * (1 - smoothstep(u, 0.8, 0.95));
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
  let danceRemaining = 0;
  let danceBlend = 0;
  let guideRemaining = 0;
  let guideTargetX = 0;
  let guideTargetZ = 0;
  let guideBlend = 0;
  let currentThoughtText = '';

  // Thought-cloud bubble above guide penguin's head showing an open gift box + arrow cue
  const thoughtCanvas = document.createElement('canvas');
  thoughtCanvas.width = 256;
  thoughtCanvas.height = 220;
  const tCtx = thoughtCanvas.getContext('2d');
  const thoughtTex = new THREE.CanvasTexture(thoughtCanvas);

  const paintThoughtBubble = (label: string) => {
    const clean = label.trim().slice(0, 24) || 'Mở quà!';
    if (clean === currentThoughtText) return;
    currentThoughtText = clean;
    if (!tCtx) return;
    tCtx.clearRect(0, 0, 256, 220);

    const drawDot = (x: number, y: number, r: number) => {
      tCtx.fillStyle = '#fffdf8';
      tCtx.strokeStyle = '#9bb8e8';
      tCtx.lineWidth = 3;
      tCtx.beginPath();
      tCtx.arc(x, y, r, 0, Math.PI * 2);
      tCtx.fill();
      tCtx.stroke();
    };
    drawDot(104, 198, 7);
    drawDot(114, 174, 11);

    tCtx.save();
    tCtx.shadowColor = 'rgba(8, 18, 48, 0.45)';
    tCtx.shadowBlur = 12;
    tCtx.shadowOffsetY = 4;
    tCtx.fillStyle = '#fffdf8';
    tCtx.beginPath();
    tCtx.arc(82, 92, 42, Math.PI * 0.5, Math.PI * 1.5);
    tCtx.arc(118, 62, 44, Math.PI, Math.PI * 1.9);
    tCtx.arc(166, 66, 40, Math.PI * 1.25, Math.PI * 0.15);
    tCtx.arc(182, 98, 36, Math.PI * 1.55, Math.PI * 0.55);
    tCtx.closePath();
    tCtx.fill();
    tCtx.restore();

    tCtx.strokeStyle = '#9bb8e8';
    tCtx.lineWidth = 4;
    tCtx.beginPath();
    tCtx.arc(82, 92, 42, Math.PI * 0.5, Math.PI * 1.5);
    tCtx.arc(118, 62, 44, Math.PI, Math.PI * 1.9);
    tCtx.arc(166, 66, 40, Math.PI * 1.25, Math.PI * 0.15);
    tCtx.arc(182, 98, 36, Math.PI * 1.55, Math.PI * 0.55);
    tCtx.closePath();
    tCtx.stroke();

    const glowGrad = tCtx.createRadialGradient(128, 74, 4, 128, 74, 34);
    glowGrad.addColorStop(0, 'rgba(255, 224, 102, 0.95)');
    glowGrad.addColorStop(1, 'rgba(255, 210, 80, 0)');
    tCtx.fillStyle = glowGrad;
    tCtx.fillRect(88, 36, 80, 68);

    tCtx.fillStyle = '#2563eb';
    tCtx.fillRect(104, 80, 48, 36);
    tCtx.fillStyle = '#ffffff';
    tCtx.fillRect(123, 80, 10, 36);
    tCtx.save();
    tCtx.translate(104, 78);
    tCtx.rotate(-0.35);
    tCtx.fillStyle = '#1d4ed8';
    tCtx.fillRect(-2, -11, 52, 12);
    tCtx.fillStyle = '#fbbf24';
    tCtx.fillRect(20, -11, 10, 12);
    tCtx.restore();

    tCtx.fillStyle = '#f59e0b';
    tCtx.font = 'bold 22px sans-serif';
    tCtx.textAlign = 'center';
    tCtx.fillText('✨', 132, 66);
    tCtx.fillStyle = '#b91c1c';
    tCtx.font = 'bold 16px "Segoe UI", sans-serif';
    tCtx.fillText(clean, 130, 131);
    thoughtTex.needsUpdate = true;
  };
  paintThoughtBubble('Mở quà!');

  const thoughtMat = new THREE.SpriteMaterial({
    map: thoughtTex,
    transparent: true,
    opacity: 0,
    depthTest: false,
  });
  const thoughtSprite = new THREE.Sprite(thoughtMat);
  thoughtSprite.scale.set(2.5, 2.15, 1);
  thoughtSprite.position.set(0.15, 3.35, 0);
  thoughtSprite.renderOrder = 20;
  thoughtSprite.visible = false;
  penguins[0].g.add(thoughtSprite);

  const setSpecialGiftGuide = (
    x: number,
    z: number,
    active: boolean,
    durationSec = 7.0,
    thoughtText = 'Mở quà!',
  ) => {
    guideTargetX = x;
    guideTargetZ = z;
    paintThoughtBubble(thoughtText);
    guideRemaining = active ? Math.max(1, durationSec) : 0;
  };

  const isGuideActive = () => guideRemaining > 0;

  // Arranged celebration spots in front of the tree so all 10 penguins gather & dance together
  const allDancers = [
    ...penguins.map((p, idx) => ({ rig: p, idx })),
    ...visitors.map((v, idx) => ({ rig: v, idx: penguins.length + idx })),
  ];
  const danceSpots = allDancers.map((_, idx) => {
    const count = allDancers.length;
    const frac = count > 1 ? idx / (count - 1) - 0.5 : 0;
    const angle = frac * 1.45;
    const radius = 6.3 + (idx % 2) * 1.25;
    return {
      x: Math.sin(angle) * radius,
      z: 1.6 + Math.cos(angle) * radius,
      phase: idx * 0.72,
    };
  });

  const triggerPenguinDance = (durationSec = 24) => {
    guideRemaining = 0;
    thoughtSprite.visible = false;
    danceRemaining = Math.max(2, durationSec);
  };

  const update = (elapsed: number, delta: number) => {
    mailIcon.position.y = 3.25 + Math.sin(elapsed * 2) * 0.14;
    if (mailboxPromptVisible) {
      mailArrowGroup.position.y = 4.05 + Math.sin(elapsed * 4.5) * 0.16;
      mailArrowGroup.rotation.y = elapsed * 1.4;
      (mailArrowHalo.material as THREE.SpriteMaterial).opacity = 0.55 + 0.3 * Math.sin(elapsed * 4.5);
      mailBubbleSprite.position.y = 5.25 + Math.sin(elapsed * 2.4) * 0.12;
    }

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

    if (danceRemaining > 0) {
      danceRemaining = Math.max(0, danceRemaining - delta);
      danceBlend = Math.min(1, danceBlend + delta * 1.25);
    } else {
      danceBlend = Math.max(0, danceBlend - delta * 0.9);
    }

    if (guideRemaining > 0 && danceRemaining <= 0) {
      guideRemaining = Math.max(0, guideRemaining - delta);
      guideBlend = Math.min(1, guideBlend + delta * 0.85);
      const fadeIn = Math.min(1, guideBlend * 2.2);
      const fadeOut = guideRemaining < 0.75 ? Math.max(0, guideRemaining / 0.75) : 1;
      thoughtSprite.visible = true;
      thoughtMat.opacity = fadeIn * fadeOut;
      thoughtSprite.position.y = 3.35 + Math.sin(elapsed * 3.2) * 0.08;
    } else {
      guideBlend = Math.max(0, guideBlend - delta * 1.8);
      thoughtMat.opacity = 0;
      thoughtSprite.visible = false;
    }

    penguins.forEach((p, idx) => {
      const ang = p.ph + elapsed * p.sp;
      const dir = p.sp > 0 ? 1 : -1;
      const baseX = p.cx + p.rx * Math.cos(ang);
      const baseZ = p.cz + p.rz * Math.sin(ang);
      const baseYaw = Math.atan2(-p.rx * Math.sin(ang) * dir, p.rz * Math.cos(ang) * dir);

      if (danceBlend > 0.001) {
        const spot = danceSpots[idx];
        const hopT = elapsed * 7.5 + spot.phase;
        const hop = Math.abs(Math.sin(hopT)) * 0.52 * danceBlend;
        const swayX = Math.sin(elapsed * 3.4 + spot.phase) * 0.28 * danceBlend;
        p.g.position.set(
          baseX + (spot.x + swayX - baseX) * danceBlend,
          hop,
          baseZ + (spot.z - baseZ) * danceBlend,
        );
        const danceYaw = Math.sin(elapsed * 4.2 + spot.phase) * 0.45 + (idx % 3 === 0 ? Math.sin(elapsed * 2.1 + idx) * Math.PI : 0);
        const diff = Math.atan2(Math.sin(danceYaw - baseYaw), Math.cos(danceYaw - baseYaw));
        p.g.rotation.y = baseYaw + diff * danceBlend;
        waddle(p, elapsed * 1.35, true, p.ph);
        p.fl.forEach((w) => {
          const flap = Math.sin(elapsed * 14 + spot.phase) * 0.65 * danceBlend;
          w.rotation.z = w.userData.s * (0.55 + flap);
        });
      } else if (idx === 0 && guideBlend > 0.001) {
        // Guide penguin walks right beside the special gift box, faces it & gestures toward it
        const standX = guideTargetX + 1.15;
        const standZ = guideTargetZ + 0.55;
        const ease = guideBlend * guideBlend * (3 - 2 * guideBlend);
        const curX = baseX + (standX - baseX) * ease;
        const curZ = baseZ + (standZ - baseZ) * ease;
        const arrived = ease > 0.94;
        const hop = arrived ? Math.abs(Math.sin(elapsed * 5.2)) * 0.14 : 0;
        p.g.position.set(curX, hop, curZ);

        const targetYaw = arrived
          ? Math.atan2(guideTargetX - curX, guideTargetZ - curZ)
          : Math.atan2(standX - baseX, standZ - baseZ);
        const diff = Math.atan2(Math.sin(targetYaw - baseYaw), Math.cos(targetYaw - baseYaw));
        p.g.rotation.y = baseYaw + diff * ease;
        waddle(p, elapsed, !arrived, p.ph);
        if (arrived) {
          // Left/right wing gestures repeatedly toward the special gift box
          p.fl[0].rotation.z = -0.55 - Math.sin(elapsed * 6.5) * 0.42;
          p.fl[1].rotation.z = 1.05 + Math.sin(elapsed * 6.5) * 0.35;
        }
      } else {
        p.g.position.set(baseX, 0, baseZ);
        p.g.rotation.y = baseYaw;
        waddle(p, elapsed, true, p.ph);
      }
    });

    let targetDoorOpen = 0;
    visitors.forEach((v, vIdx) => {
      const t = (elapsed + v.offset) % v.route.T;
      const seg =
        v.route.seg.find((s) => t >= s.t0 && t < s.t1) ??
        v.route.seg[v.route.seg.length - 1];
      const u = Math.min(1, (t - seg.t0) / (seg.t1 - seg.t0 || 1));
      const baseX = seg.a[0] + (seg.b[0] - seg.a[0]) * u;
      const baseZ = seg.a[1] + (seg.b[1] - seg.a[1]) * u;
      if (seg.walk) {
        const yaw = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
        let diff = yaw - v.head;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        v.head += diff * Math.min(1, delta * 8);
      }

      if (danceBlend > 0.001) {
        const spot = danceSpots[penguins.length + vIdx];
        const hopT = elapsed * 7.5 + spot.phase;
        const hop = Math.abs(Math.sin(hopT)) * 0.52 * danceBlend;
        const swayX = Math.sin(elapsed * 3.4 + spot.phase) * 0.28 * danceBlend;
        v.g.visible = true;
        v.g.position.set(
          baseX + (spot.x + swayX - baseX) * danceBlend,
          hop,
          baseZ + (spot.z - baseZ) * danceBlend,
        );
        const danceYaw = Math.sin(elapsed * 4.2 + spot.phase) * 0.45;
        const diff = Math.atan2(Math.sin(danceYaw - v.head), Math.cos(danceYaw - v.head));
        v.g.rotation.y = v.head + diff * danceBlend;
        waddle(v, elapsed * 1.35, true, v.offset);
        v.fl.forEach((w) => {
          const flap = Math.sin(elapsed * 14 + spot.phase) * 0.65 * danceBlend;
          w.rotation.z = w.userData.s * (0.55 + flap);
        });
      } else {
        v.g.position.set(baseX, 0, baseZ);
        v.g.rotation.y = v.head;
        v.g.visible = !seg.hide;
        waddle(v, elapsed, seg.walk, v.offset);
      }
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
    mailIconTex.dispose();
    mailBubbleTex.dispose();
    thoughtTex.dispose();
    scarfTextures.forEach((t) => t.dispose());
  };

  return {
    group: root,
    update,
    setSpecialGiftGuide,
    setMailboxPromptVisible,
    isGuideActive,
    triggerPenguinDance,
    dispose,
  };
}

export function createGiftWrapTexture(
  kind: 'dots' | 'stripe',
  baseColor: number,
  accentColor: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = `#${new THREE.Color(baseColor).getHexString()}`;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = `#${new THREE.Color(accentColor).getHexString()}`;
    if (kind === 'dots') {
      for (let gx = 0; gx < 4; gx++) {
        for (let gy = 0; gy < 4; gy++) {
          ctx.beginPath();
          ctx.arc(16 + gx * 32 + (gy % 2) * 16, 16 + gy * 32, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      for (let gx = 0; gx < 8; gx += 2) {
        ctx.fillRect(gx * 16, 0, 8, 128);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export interface NoelxHeroTreeHandle {
  group: THREE.Group;
  treeRadiusAtY: (y: number) => number;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export function buildNoelxHeroTree(clickables: THREE.Object3D[]): NoelxHeroTreeHandle {
  const TREE_SCALE = 1.0;
  const outerGroup = new THREE.Group();
  const tree = new THREE.Group();
  tree.scale.setScalar(TREE_SCALE);
  outerGroup.add(tree);

  const std = (color: number, emissive = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive });

  const snowM = new THREE.MeshStandardMaterial({
    color: 0xf4f7ff,
    emissive: 0x181f38,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.15, 2.4, 20),
    std(0x4a2512),
  );
  trunk.position.set(0, 1.1, 0);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const LT = 0.3;
  const TIERS = Array.from({ length: 6 }, (_, i) => ({
    r: 5 - i * 0.76,
    yb: 1.9 + i * 1.5,
    h: 2.7,
  }));

  TIERS.forEach((tier, i) => {
    const gGeo = createPineGreenGeo(tier.r, tier.h, i, 9, 0.08);
    const gMesh = new THREE.Mesh(gGeo, gMat);
    gMesh.position.set(0, tier.yb, 0);
    gMesh.castShadow = true;
    gMesh.receiveShadow = true;
    tree.add(gMesh);

    const sGeo =
      i === 5
        ? createPineSnowGeo(tier.r, tier.h, i, 0.36, 0.3, 0.14, 9, 1)
        : createPineSnowGeo(tier.r, tier.h, i, LT, 0.34, 0.14, 9, 1);
    const sMesh = new THREE.Mesh(sGeo, snowM);
    sMesh.position.set(0, tier.yb, 0);
    sMesh.receiveShadow = true;
    tree.add(sMesh);
  });

  // Garlands, glowing bulbs & hanging baubles
  const bulbCols = [0xffdc9a, 0xff6b6b, 0xffd24a, 0x7ad0ff, 0x9aff9a];
  const baubleC = [0xd32f2f, 0xf0c030, 0x2c7fd0, 0xe6e8f0, 0x8a4ad0, 0x20a0a0];
  const baubleM = baubleC.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.18,
        metalness: 0.55,
        roughness: 0.22,
      }),
  );
  const wireM = std(0x0f3a18);
  const goldS = std(0xe6c35c, 0x402800);

  const surfR = (ti: number, y: number) => {
    const tr = TIERS[ti];
    const t = (y - tr.yb) / tr.h;
    let rad = gRad(tr.r, Math.max(0, Math.min(0.999, t))) * 1.03 + 0.1;
    const lipY = LT * tr.h + tr.yb;
    if (Math.abs(y - lipY) < 0.3) {
      rad = Math.max(rad, gRad(tr.r, LT) + 0.22);
    }
    return rad;
  };

  const bulbs: THREE.Mesh[] = [];
  const bulbPos: number[] = [];
  const bulbCol: number[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.075, 8, 8);

  TIERS.forEach((tr, ti) => {
    if (ti === 5) return;
    const count = 9;
    const a0 = ti * 0.37;
    const y0 = tr.yb + LT * tr.h + 0.08;
    const segs = 14;
    for (let k = 0; k < count; k++) {
      const aA = a0 + (k / count) * Math.PI * 2;
      const aB = a0 + ((k + 1) / count) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const ang = aA + (aB - aA) * u;
        const yy = y0 - 0.3 * Math.sin(Math.PI * u);
        const rr = surfR(ti, yy);
        pts.push(new THREE.Vector3(Math.cos(ang) * rr, yy, Math.sin(ang) * rr));
      }
      tree.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 5),
          wireM,
        ),
      );

      for (let b = 1; b < 8; b++) {
        const pt = pts[Math.round((b / 8) * segs)];
        const col = bulbCols[(k * 7 + b + ti) % 5];
        const m = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: col }));
        m.position.copy(pt);
        m.userData.p = Math.random() * 6;
        tree.add(m);
        bulbs.push(m);
        bulbPos.push(pt.x, pt.y, pt.z);
        bulbCol.push(...new THREE.Color(col).toArray());
      }

      const by = y0 - 0.55 - 0.1 * (k % 2);
      const br = surfR(ti, by) + 0.08;
      const bx = Math.cos(aA) * br;
      const bz = Math.sin(aA) * br;
      const bs = 0.2 + 0.05 * ((k + ti) % 3);

      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, y0 - by - bs, 4),
        goldS,
      );
      cord.position.set(bx, (y0 + by + bs) / 2, bz);
      tree.add(cord);

      const bauble = new THREE.Mesh(
        new THREE.SphereGeometry(bs, 16, 16),
        baubleM[(k * 2 + ti) % 6],
      );
      bauble.position.set(bx, by, bz);
      tree.add(bauble);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.09, 8), goldS);
      cap.position.set(bx, by + bs + 0.03, bz);
      tree.add(cap);
    }
  });

  const glowT = createRadialGlowTexture('rgba(255,210,120,1)', 'rgba(255,170,60,0)');
  const sparkT = createRadialGlowTexture('rgba(255,250,225,1)', 'rgba(255,230,150,0)');

  const bulbGlowGeo = new THREE.BufferGeometry();
  bulbGlowGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPos, 3));
  bulbGlowGeo.setAttribute('color', new THREE.Float32BufferAttribute(bulbCol, 3));
  tree.add(
    new THREE.Points(
      bulbGlowGeo,
      new THREE.PointsMaterial({
        map: glowT,
        size: 0.55,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );

  // Extruded 2-layer 3D Star Topper (clickable to switch lighting preset)
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 12.5, 0);
  tree.add(starGroup);

  const starShape = (outerR: number, innerR: number) => {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? innerR : outerR;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      if (i === 0) sh.moveTo(x, y);
      else sh.lineTo(x, y);
    }
    sh.closePath();
    return sh;
  };
  const makeStarGeo = (oR: number, iR: number, dep: number, bev: number) => {
    const g = new THREE.ExtrudeGeometry(starShape(oR, iR), {
      depth: dep,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev * 0.8,
      bevelSegments: 2,
    });
    g.translate(0, 0, -dep / 2);
    g.computeVertexNormals();
    return g;
  };

  const starOuter = new THREE.Mesh(
    makeStarGeo(0.95, 0.43, 0.22, 0.07),
    new THREE.MeshStandardMaterial({
      color: 0xffc933,
      emissive: 0xb86a08,
      metalness: 0.55,
      roughness: 0.3,
    }),
  );
  starOuter.userData = {
    kind: 'star',
    hint: 'Nhấn ngôi sao để đổi ánh sáng đêm Noel',
  };
  starGroup.add(starOuter);
  clickables.push(starOuter);

  const starInner = new THREE.Mesh(
    makeStarGeo(0.6, 0.27, 0.2, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0xfff2a8,
      emissive: 0xffcf55,
      metalness: 0.2,
      roughness: 0.4,
    }),
  );
  starInner.position.z = 0.1;
  starInner.userData = starOuter.userData;
  starGroup.add(starInner);
  clickables.push(starInner);

  const haloMat = new THREE.SpriteMaterial({
    map: glowT,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(5.2, 5.2, 1);
  starGroup.add(halo);

  const flareCanvas = document.createElement('canvas');
  flareCanvas.width = 256;
  flareCanvas.height = 256;
  const fCtx = flareCanvas.getContext('2d');
  if (fCtx) {
    fCtx.globalCompositeOperation = 'lighter';
    let fg = fCtx.createLinearGradient(0, 0, 256, 0);
    fg.addColorStop(0, 'rgba(255,230,150,0)');
    fg.addColorStop(0.5, 'rgba(255,245,200,0.9)');
    fg.addColorStop(1, 'rgba(255,230,150,0)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(0, 125, 256, 6);
    fg = fCtx.createLinearGradient(0, 0, 0, 256);
    fg.addColorStop(0, 'rgba(255,230,150,0)');
    fg.addColorStop(0.5, 'rgba(255,245,200,0.9)');
    fg.addColorStop(1, 'rgba(255,230,150,0)');
    fCtx.fillStyle = fg;
    fCtx.fillRect(125, 0, 6, 256);
    const rg = fCtx.createRadialGradient(128, 128, 0, 128, 128, 36);
    rg.addColorStop(0, 'rgba(255,250,220,0.9)');
    rg.addColorStop(1, 'rgba(255,220,120,0)');
    fCtx.fillStyle = rg;
    fCtx.fillRect(0, 0, 256, 256);
  }
  const flareT = new THREE.CanvasTexture(flareCanvas);
  const flareMat = new THREE.SpriteMaterial({
    map: flareT,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const flare = new THREE.Sprite(flareMat);
  flare.scale.set(4.6, 4.6, 1);
  flare.position.z = 0.3;
  starGroup.add(flare);

  const sparks: THREE.Sprite[] = [];
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sparkT,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      }),
    );
    sp.userData = {
      a: i * 0.7,
      v: 0.5 + Math.random() * 0.6,
      r: 1.3 + Math.random() * 1.1,
    };
    starGroup.add(sp);
    sparks.push(sp);
  }

  const treeRadiusAtY = (y: number) => {
    const localY = y / TREE_SCALE;
    let bestR = 0.4;
    for (const tr of TIERS) {
      if (localY >= tr.yb - 0.1 && localY <= tr.yb + tr.h) {
        const t = Math.max(0, Math.min(0.999, (localY - tr.yb) / tr.h));
        bestR = Math.max(bestR, gRad(tr.r, t));
      }
    }
    return bestR * TREE_SCALE;
  };

  const update = (elapsed: number) => {
    bulbs.forEach((b) => {
      const s = 0.75 + 0.5 * Math.abs(Math.sin(elapsed * 2 + (b.userData.p as number)));
      b.scale.setScalar(s);
    });
    starGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.6;
    haloMat.opacity = 0.7 + 0.3 * Math.sin(elapsed * 3);
    flareMat.rotation = Math.sin(elapsed * 0.7) * 0.08;
    flareMat.opacity = 0.7 + 0.3 * Math.sin(elapsed * 2.3);
    sparks.forEach((sp) => {
      const d = sp.userData as { a: number; v: number; r: number };
      const ang = d.a + elapsed * d.v;
      sp.position.set(Math.cos(ang) * d.r, Math.sin(ang * 1.7) * d.r * 0.75, 0.3);
      const sc = 0.18 + 0.3 * Math.pow(Math.abs(Math.sin(elapsed * 2.6 + ang * 4)), 3);
      sp.scale.set(sc, sc, 1);
    });
  };

  const dispose = () => {
    glowT.dispose();
    sparkT.dispose();
    flareT.dispose();
  };

  return { group: outerGroup, treeRadiusAtY, update, dispose };
}


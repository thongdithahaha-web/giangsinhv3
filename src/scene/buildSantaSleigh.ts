import * as THREE from 'three';
import { createRadialGlowTexture } from '../utils/proceduralArt';
import type { SantaSkyFrame } from '../utils/santaSkyFlight';

export interface SantaSleighRig {
  /** Root rig added to scene (positioned & rotated in world space) */
  group: THREE.Group;
  /** Trailing golden fairy stardust particle system added directly to scene in world space */
  trailPoints: THREE.Points;
  /** Updates articulated galloping reindeer, Santa wave, sleigh pose & golden stardust trail */
  update: (frame: SantaSkyFrame, deltaSec: number, elapsedSec: number) => void;
  dispose: () => void;
}

interface ReindeerRig {
  group: THREE.Group;
  baseY: number;
  frontLeftLeg: THREE.Group;
  frontRightLeg: THREE.Group;
  backLeftLeg: THREE.Group;
  backRightLeg: THREE.Group;
  noseGlow?: THREE.Sprite;
}

const _trailWorldPos = new THREE.Vector3();

/** Creates a capsule-shaped LatheGeometry compatible with Three.js r128 (before r139 CapsuleGeometry) */
function createCapsuleGeometry(
  radius: number,
  length: number,
  capSegments: number,
  radialSegments: number,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const halfLen = length / 2;
  for (let i = 0; i <= capSegments; i++) {
    const a = -Math.PI / 2 + (i / capSegments) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * radius), -halfLen + Math.sin(a) * radius));
  }
  for (let i = 0; i <= capSegments; i++) {
    const a = (i / capSegments) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * radius), halfLen + Math.sin(a) * radius));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a detailed storybook 3D Reindeer facing +X with branching antlers, harness collar & 4 articulated legs */
function buildReindeer(
  isRudolph: boolean,
  materials: {
    coat: THREE.MeshStandardMaterial;
    belly: THREE.MeshStandardMaterial;
    antler: THREE.MeshStandardMaterial;
    hoof: THREE.MeshStandardMaterial;
    collar: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    eye: THREE.MeshStandardMaterial;
    noseDark: THREE.MeshStandardMaterial;
    rudolphNose: THREE.MeshStandardMaterial;
  },
  redGlowTex: THREE.CanvasTexture,
): ReindeerRig {
  const group = new THREE.Group();

  // Sculpted torso (elongated warm chestnut body)
  const torso = new THREE.Mesh(createCapsuleGeometry(0.2, 0.58, 8, 12), materials.coat);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(1.0, 1.0, 0.86);
  group.add(torso);

  // Warm cream underbelly & chest ruff
  const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), materials.belly);
  chestRuff.scale.set(1.05, 0.95, 0.88);
  chestRuff.position.set(0.3, -0.02, 0);
  group.add(chestRuff);

  // Cute fluffy white tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), materials.belly);
  tail.position.set(-0.46, 0.08, 0);
  tail.rotation.z = 0.82;
  group.add(tail);

  // Crimson harness collar & gleaming golden sleigh-bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.036, 8, 16), materials.collar);
  collar.position.set(0.32, 0.07, 0);
  collar.rotation.y = Math.PI / 2;
  collar.rotation.x = 0.32;
  group.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), materials.gold);
  bell.position.set(0.44, -0.08, 0);
  group.add(bell);

  // Graceful arched neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.145, 0.42, 10), materials.coat);
  neck.position.set(0.4, 0.25, 0);
  neck.rotation.z = -0.34;
  group.add(neck);

  // Sculpted deer head + tapered muzzle
  const headGroup = new THREE.Group();
  headGroup.position.set(0.5, 0.46, 0);
  group.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), materials.coat);
  cranium.scale.set(1.18, 0.94, 0.88);
  headGroup.add(cranium);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.092, 0.24, 10), materials.belly);
  muzzle.rotation.z = -Math.PI / 2 - 0.14;
  muzzle.position.set(0.18, -0.04, 0);
  headGroup.add(muzzle);

  // Nose (Rudolph's iconic glowing ruby nose vs dark nose)
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(isRudolph ? 0.056 : 0.042, 10, 10),
    isRudolph ? materials.rudolphNose : materials.noseDark,
  );
  nose.position.set(0.3, -0.055, 0);
  headGroup.add(nose);

  let noseGlow: THREE.Sprite | undefined;
  if (isRudolph) {
    noseGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: redGlowTex,
        color: 0xff3b3b,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    noseGlow.position.set(0.33, -0.055, 0);
    noseGlow.scale.set(0.85, 0.85, 1);
    headGroup.add(noseGlow);
  }

  // Glossy eyes & alert ears
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), materials.eye);
    eye.position.set(0.09, 0.035, side * 0.095);
    headGroup.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 7), materials.coat);
    ear.position.set(-0.04, 0.11, side * 0.11);
    ear.rotation.x = side * 0.52;
    ear.rotation.z = 0.42;
    headGroup.add(ear);

    // Sweeping branching antlers (main beam + 2 prominent tines per side)
    const antlerGroup = new THREE.Group();
    antlerGroup.position.set(-0.01, 0.11, side * 0.065);
    antlerGroup.rotation.x = side * 0.34;
    antlerGroup.rotation.z = 0.24;

    const mainBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.44, 6), materials.antler);
    mainBeam.position.set(-0.04, 0.21, 0);
    mainBeam.rotation.z = 0.22;
    antlerGroup.add(mainBeam);

    const frontTine = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.016, 0.2, 6), materials.antler);
    frontTine.position.set(0.06, 0.2, 0.01);
    frontTine.rotation.z = -0.68;
    antlerGroup.add(frontTine);

    const upperTine = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.015, 0.22, 6), materials.antler);
    upperTine.position.set(0.04, 0.35, side * 0.03);
    upperTine.rotation.z = -0.46;
    antlerGroup.add(upperTine);

    const backTip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 0.18, 6), materials.antler);
    backTip.position.set(-0.14, 0.37, 0);
    backTip.rotation.z = 0.65;
    antlerGroup.add(backTip);

    headGroup.add(antlerGroup);
  }

  // Articulated slender legs with hooves
  const createLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.1, z);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.32, 7), materials.coat);
    upper.position.y = -0.15;
    pivot.add(upper);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.28, 7), materials.coat);
    lower.position.set(0.02, -0.4, 0);
    lower.rotation.z = 0.14;
    pivot.add(lower);

    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.07, 7), materials.hoof);
    hoof.position.set(0.04, -0.55, 0);
    pivot.add(hoof);

    group.add(pivot);
    return pivot;
  };

  const frontLeftLeg = createLeg(0.24, -0.11);
  const frontRightLeg = createLeg(0.24, 0.11);
  const backLeftLeg = createLeg(-0.26, -0.11);
  const backRightLeg = createLeg(-0.26, 0.11);

  return {
    group,
    baseY: 0,
    frontLeftLeg,
    frontRightLeg,
    backLeftLeg,
    backRightLeg,
    noseGlow,
  };
}

/** Builds ornate storybook crimson-and-gold Santa Sleigh, Santa Claus waving, glowing brass lantern & gift sack */
function buildSleighAndSanta(
  materials: {
    sleighRed: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    furWhite: THREE.MeshStandardMaterial;
    santaSuit: THREE.MeshStandardMaterial;
    skin: THREE.MeshStandardMaterial;
    beltBlack: THREE.MeshStandardMaterial;
    sackBrown: THREE.MeshStandardMaterial;
    lanternGlow: THREE.MeshStandardMaterial;
    eye: THREE.MeshStandardMaterial;
  },
  warmGlowTex: THREE.CanvasTexture,
): {
  group: THREE.Group;
  santaWaveArm: THREE.Group;
  hatPom: THREE.Mesh;
  lanternSprite: THREE.Sprite;
  trailOriginLocal: THREE.Vector3;
} {
  const group = new THREE.Group();

  // 1. Curved golden Victorian scrolled sleigh runners (left & right)
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.18, -0.34, 0),
    new THREE.Vector3(-0.35, -0.36, 0),
    new THREE.Vector3(0.55, -0.36, 0),
    new THREE.Vector3(1.12, -0.22, 0),
    new THREE.Vector3(1.36, 0.08, 0),
    new THREE.Vector3(1.18, 0.24, 0),
  ]);
  const runnerGeo = new THREE.TubeGeometry(runnerCurve, 28, 0.036, 7, false);

  for (const side of [-0.46, 0.46]) {
    const runner = new THREE.Mesh(runnerGeo, materials.gold);
    runner.position.z = side;
    group.add(runner);

    // Vertical golden struts linking runners to sleigh carriage
    for (const sx of [-0.62, 0.05, 0.65]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 6), materials.gold);
      strut.position.set(sx, -0.18, side);
      group.add(strut);
    }
  }

  // 2. Sculpted curved crimson wooden sleigh carriage (ExtrudeGeometry side panels + floor + curved prow)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-1.05, 0);
  sideShape.lineTo(0.88, 0);
  sideShape.quadraticCurveTo(1.16, 0.16, 1.04, 0.56);
  sideShape.quadraticCurveTo(0.88, 0.72, 0.62, 0.44);
  sideShape.quadraticCurveTo(0.2, 0.24, -0.24, 0.34);
  sideShape.quadraticCurveTo(-0.76, 0.52, -0.96, 0.84);
  sideShape.quadraticCurveTo(-1.16, 0.58, -1.05, 0);

  const sideGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });

  for (const side of [-0.47, 0.4]) {
    const sidePanel = new THREE.Mesh(sideGeo, materials.sleighRed);
    sidePanel.position.set(0, -0.04, side);
    group.add(sidePanel);
  }

  // Floor bed & curved crimson back/front walls
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.1, 0.92), materials.sleighRed);
  floor.position.set(-0.08, 0.02, 0);
  group.add(floor);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.92), materials.sleighRed);
  backrest.position.set(-0.96, 0.42, 0);
  backrest.rotation.z = 0.2;
  group.add(backrest);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.92), materials.sleighRed);
  dash.position.set(0.88, 0.28, 0);
  dash.rotation.z = -0.34;
  group.add(dash);

  // Gleaming golden trim bars along top rails & prow
  const trimBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.98, 8), materials.gold);
  trimBar.rotation.x = Math.PI / 2;
  trimBar.position.set(0.95, 0.55, 0);
  group.add(trimBar);

  const backTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.98, 8), materials.gold);
  backTrim.rotation.x = Math.PI / 2;
  backTrim.position.set(-1.02, 0.8, 0);
  group.add(backTrim);

  // 3. Warm glowing brass storybook lantern mounted at sleigh front prow
  const lanternBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), materials.lanternGlow);
  lanternBody.position.set(1.16, 0.48, 0);
  group.add(lanternBody);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.1, 8), materials.gold);
  lanternCap.position.set(1.16, 0.58, 0);
  group.add(lanternCap);

  const lanternSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffd26a,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  lanternSprite.position.set(1.16, 0.48, 0);
  lanternSprite.scale.set(1.45, 1.45, 1);
  group.add(lanternSprite);

  // 4. Overflowing gift sack & colorful wrapped presents in back of sleigh
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), materials.sackBrown);
  sack.scale.set(0.95, 1.15, 1.05);
  sack.position.set(-0.56, 0.5, 0);
  group.add(sack);

  const miniGiftColors = [0x1c6e3b, 0x2256c4, 0xf2c23a, 0xd62839];
  const miniGiftPositions: Array<[number, number, number]> = [
    [-0.48, 0.86, 0.16],
    [-0.68, 0.82, -0.18],
    [-0.36, 0.78, -0.22],
    [-0.72, 0.92, 0.04],
  ];
  miniGiftPositions.forEach(([gx, gy, gz], idx) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.22),
      new THREE.MeshStandardMaterial({
        color: miniGiftColors[idx % miniGiftColors.length],
        roughness: 0.42,
        metalness: 0.12,
      }),
    );
    box.position.set(gx, gy, gz);
    box.rotation.set(0.2 * idx, 0.5 * idx, -0.15 * idx);
    group.add(box);
  });

  // 5. Santa Claus seated proudly in the sleigh
  const santa = new THREE.Group();
  santa.position.set(0.22, 0.34, 0);
  group.add(santa);

  // Jolly round crimson coat torso
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), materials.santaSuit);
  belly.scale.set(1.06, 1.12, 1.0);
  belly.position.y = 0.2;
  santa.add(belly);

  // Black leather belt & golden square buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.335, 0.09, 14), materials.beltBlack);
  belt.position.y = 0.14;
  santa.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.13), materials.gold);
  buckle.position.set(0.31, 0.14, 0);
  santa.add(buckle);

  // Plush white fur collar & front trim
  const furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 8, 16), materials.furWhite);
  furCollar.rotation.x = Math.PI / 2;
  furCollar.position.y = 0.48;
  santa.add(furCollar);

  // Rosy head, full flowing white beard & mustache
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), materials.skin);
  head.position.set(0.02, 0.65, 0);
  santa.add(head);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.32, 12), materials.furWhite);
  beard.rotation.x = Math.PI;
  beard.rotation.z = -0.25;
  beard.position.set(0.13, 0.51, 0);
  santa.add(beard);

  const mustache = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), materials.furWhite);
  mustache.scale.set(0.7, 0.55, 1.65);
  mustache.position.set(0.18, 0.59, 0);
  santa.add(mustache);

  // Twinkling eyes & rosy button nose
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), materials.eye);
    eye.position.set(0.18, 0.68, side * 0.065);
    santa.add(eye);
  }
  const santaNose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), materials.santaSuit);
  santaNose.position.set(0.21, 0.63, 0);
  santa.add(santaNose);

  // Classic drooping Santa Hat with white fur cuff & bobbing pom-pom
  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.055, 8, 16), materials.furWhite);
  hatBand.rotation.x = Math.PI / 2;
  hatBand.rotation.y = 0.14;
  hatBand.position.set(0.0, 0.77, 0);
  santa.add(hatBand);

  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.44, 12), materials.santaSuit);
  hatCone.position.set(-0.08, 0.96, 0);
  hatCone.rotation.z = 0.48;
  santa.add(hatCone);

  const hatPom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), materials.furWhite);
  hatPom.position.set(-0.22, 1.12, 0);
  santa.add(hatPom);

  // Left arm holding the golden reins
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.38, 8), materials.santaSuit);
  leftArm.position.set(0.24, 0.34, -0.24);
  leftArm.rotation.z = -1.15;
  santa.add(leftArm);

  const leftGlove = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), materials.beltBlack);
  leftGlove.position.set(0.42, 0.28, -0.24);
  santa.add(leftGlove);

  // Right arm articulated for jovial waving to the viewer!
  const santaWaveArm = new THREE.Group();
  santaWaveArm.position.set(0.06, 0.44, 0.25);
  santa.add(santaWaveArm);

  const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.38, 8), materials.santaSuit);
  rightSleeve.position.set(0.04, 0.18, 0.08);
  rightSleeve.rotation.x = 0.34;
  rightSleeve.rotation.z = -0.24;
  santaWaveArm.add(rightSleeve);

  const rightCuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.025, 6, 12), materials.furWhite);
  rightCuff.position.set(0.08, 0.34, 0.14);
  rightCuff.rotation.x = Math.PI / 2 + 0.34;
  santaWaveArm.add(rightCuff);

  const rightGlove = new THREE.Mesh(new THREE.SphereGeometry(0.066, 8, 8), materials.beltBlack);
  rightGlove.position.set(0.1, 0.4, 0.16);
  santaWaveArm.add(rightGlove);

  return {
    group,
    santaWaveArm,
    hatPom,
    lanternSprite,
    trailOriginLocal: new THREE.Vector3(-1.22, -0.22, 0),
  };
}

/**
 * Builds the complete articulated 3D Santa Claus, Ornate Sleigh, 4 Galloping Reindeer (with glowing Rudolph)
 * and Golden Fairy-Dust Stardust Trail!
 */
export function buildSantaSleighRig(): SantaSleighRig {
  const root = new THREE.Group();
  root.visible = false;

  const warmGlowTex = createRadialGlowTexture('#ffe18a');
  const redGlowTex = createRadialGlowTexture('#ff4a4a');

  // Shared PBR materials with crisp storybook warm/cool readability against the dark blue moonlit sky
  const materials = {
    coat: new THREE.MeshStandardMaterial({
      color: 0x9b6238,
      emissive: 0x261408,
      emissiveIntensity: 0.35,
      roughness: 0.78,
      metalness: 0.04,
    }),
    belly: new THREE.MeshStandardMaterial({
      color: 0xdcc1a0,
      emissive: 0x241c14,
      emissiveIntensity: 0.25,
      roughness: 0.85,
      metalness: 0.02,
    }),
    antler: new THREE.MeshStandardMaterial({
      color: 0xe6d4bc,
      emissive: 0x2b2318,
      emissiveIntensity: 0.25,
      roughness: 0.72,
      metalness: 0.05,
    }),
    hoof: new THREE.MeshStandardMaterial({
      color: 0x1e1815,
      roughness: 0.45,
      metalness: 0.1,
    }),
    collar: new THREE.MeshStandardMaterial({
      color: 0xd62432,
      emissive: 0x3b080d,
      emissiveIntensity: 0.4,
      roughness: 0.62,
      metalness: 0.08,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xffd252,
      emissive: 0x704a06,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.85,
    }),
    eye: new THREE.MeshStandardMaterial({
      color: 0x11131a,
      roughness: 0.18,
      metalness: 0.2,
    }),
    noseDark: new THREE.MeshStandardMaterial({
      color: 0x2b1b14,
      roughness: 0.4,
    }),
    rudolphNose: new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xff1e1e,
      emissiveIntensity: 3.4,
      roughness: 0.15,
      fog: false,
    }),
    sleighRed: new THREE.MeshStandardMaterial({
      color: 0xc81d2c,
      emissive: 0x38060b,
      emissiveIntensity: 0.45,
      roughness: 0.34,
      metalness: 0.16,
    }),
    furWhite: new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0x2a3548,
      emissiveIntensity: 0.32,
      roughness: 0.88,
      metalness: 0.02,
    }),
    santaSuit: new THREE.MeshStandardMaterial({
      color: 0xdc2232,
      emissive: 0x3d060b,
      emissiveIntensity: 0.42,
      roughness: 0.72,
      metalness: 0.04,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xffd0b0,
      emissive: 0x2d1b12,
      emissiveIntensity: 0.28,
      roughness: 0.68,
    }),
    beltBlack: new THREE.MeshStandardMaterial({
      color: 0x181b22,
      roughness: 0.35,
      metalness: 0.2,
    }),
    sackBrown: new THREE.MeshStandardMaterial({
      color: 0x8a5b36,
      emissive: 0x1f1208,
      emissiveIntensity: 0.25,
      roughness: 0.9,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xfff2bf,
      emissive: 0xffc447,
      emissiveIntensity: 2.8,
      roughness: 0.15,
      fog: false,
    }),
    reinsGold: new THREE.MeshStandardMaterial({
      color: 0xffe082,
      emissive: 0x8f6210,
      emissiveIntensity: 0.7,
      roughness: 0.3,
      metalness: 0.75,
    }),
  };

  // Assemble Sleigh + Santa at rear of formation
  const sleigh = buildSleighAndSanta(materials, warmGlowTex);
  sleigh.group.position.set(-1.35, 0, 0);
  root.add(sleigh.group);

  // Assemble 4 Reindeer in dynamic staggered 2x2 flying harness formation ahead of the sleigh
  const reindeerSpecs: Array<{ x: number; y: number; z: number; isRudolph: boolean }> = [
    { x: 3.15, y: 0.38, z: 0.42, isRudolph: true }, // Lead Rudolph on viewer-facing side!
    { x: 2.85, y: 0.26, z: -0.44, isRudolph: false }, // Lead partner
    { x: 1.38, y: 0.16, z: 0.46, isRudolph: false }, // Rear viewer-facing deer
    { x: 1.15, y: 0.08, z: -0.46, isRudolph: false }, // Rear far deer
  ];

  const reindeerRigs: ReindeerRig[] = reindeerSpecs.map((spec) => {
    const deer = buildReindeer(spec.isRudolph, materials, redGlowTex);
    deer.baseY = spec.y;
    deer.group.position.set(spec.x, spec.y, spec.z);
    root.add(deer.group);
    return deer;
  });

  // Glowing golden reins connecting Santa's sleigh prow forward through both pairs of reindeer
  for (const side of [-1, 1]) {
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.56, side * 0.24),
      new THREE.Vector3(0.32, 0.2, side * 0.4),
      new THREE.Vector3(1.56, 0.24, side * 0.45),
      new THREE.Vector3(2.4, 0.28, side * 0.44),
      new THREE.Vector3(3.22, 0.42, side * 0.42),
    ]);
    const reinMesh = new THREE.Mesh(
      new THREE.TubeGeometry(reinCurve, 24, 0.015, 5, false),
      materials.reinsGold,
    );
    root.add(reinMesh);
  }

  // Soft warm magical aura halo softly framing the flying sleigh against the deep midnight sky
  const sleighAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: warmGlowTex,
      color: 0xffd778,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sleighAura.position.set(0.4, 0.25, 0);
  sleighAura.scale.set(7.5, 3.2, 1);
  root.add(sleighAura);

  // --- Magical Golden Stardust Trail (World-Space Particle Ring Buffer) ---
  const trailCount = 96;
  const trailPositions = new Float32Array(trailCount * 3);
  const trailAges = new Float32Array(trailCount);
  const trailDriftX = new Float32Array(trailCount);
  const trailDriftY = new Float32Array(trailCount);

  for (let i = 0; i < trailCount; i++) {
    trailPositions[i * 3] = 0;
    trailPositions[i * 3 + 1] = -999; // Hidden below horizon until emitted
    trailPositions[i * 3 + 2] = 0;
    trailAges[i] = 99;
    trailDriftX[i] = (((i * 37) % 19) - 9) * 0.028;
    trailDriftY[i] = -0.18 - ((i * 23) % 11) * 0.032;
  }

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  const trailColors = new Float32Array(trailCount * 3);
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailMat = new THREE.PointsMaterial({
    color: 0xffffff,
    vertexColors: true,
    size: 0.42,
    map: warmGlowTex,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const trailPoints = new THREE.Points(trailGeo, trailMat);
  trailPoints.frustumCulled = false;

  let trailCursor = 0;
  let emitAccum = 0;
  let wasActive = false;

  // Bold storybook scale so Santa Claus & his 4 reindeer stand out grandly across the starry sky
  const BASE_RIG_SCALE = 1.16;

  const update = (frame: SantaSkyFrame, deltaSec: number, elapsedSec: number) => {
    const posAttr = trailGeo.attributes.position as THREE.BufferAttribute;

    if (!frame.active || frame.scale <= 0.005) {
      root.visible = false;
      if (wasActive) {
        emitAccum = 0;
        for (let i = 0; i < trailCount; i++) {
          trailPositions[i * 3 + 1] = -999;
          trailAges[i] = 99;
        }
        posAttr.needsUpdate = true;
        wasActive = false;
      }
      trailPoints.visible = false;
      return;
    }

    root.visible = true;
    trailPoints.visible = true;
    root.position.set(frame.position.x, frame.position.y, frame.position.z);
    root.rotation.order = 'YXZ';
    root.rotation.y = frame.yaw;
    root.rotation.z = frame.pitch;
    root.rotation.x = frame.bankRoll;
    root.scale.setScalar(BASE_RIG_SCALE * frame.scale);

    // Update articulated galloping reindeer legs, body bounding pitch & Rudolph's glowing nose pulse
    for (let i = 0; i < reindeerRigs.length; i++) {
      const deer = reindeerRigs[i];
      const pose = frame.reindeerPoses[i];
      if (!pose) continue;
      deer.group.position.y = deer.baseY + pose.bobY;
      deer.group.rotation.z = pose.bodyPitch;
      deer.frontLeftLeg.rotation.z = pose.frontLeft;
      deer.frontRightLeg.rotation.z = pose.frontRight;
      deer.backLeftLeg.rotation.z = pose.backLeft;
      deer.backRightLeg.rotation.z = pose.backRight;
      if (deer.noseGlow) {
        const pulse = 0.82 + Math.sin(elapsedSec * 9.5) * 0.18;
        deer.noseGlow.scale.set(pulse, pulse, 1);
      }
    }

    // Santa jovial wave & hat pom-pom flutter
    sleigh.santaWaveArm.rotation.z = frame.santaWave;
    sleigh.hatPom.position.y = 1.12 + Math.sin(elapsedSec * 7.2) * 0.035;
    const lanternPulse = 1.38 + Math.sin(elapsedSec * 6.0) * 0.14;
    sleigh.lanternSprite.scale.set(lanternPulse, lanternPulse, 1);

    // Update world matrix before spawning stardust behind the golden runners
    root.updateMatrixWorld(true);
    _trailWorldPos.copy(sleigh.trailOriginLocal);
    sleigh.group.localToWorld(_trailWorldPos);

    // Pre-seed a graceful trailing ribbon immediately on first active frame (great for both live & scrubbed views!)
    if (!wasActive) {
      const backDirX = -Math.cos(frame.yaw);
      const backDirZ = Math.sin(frame.yaw);
      for (let i = 0; i < 42; i++) {
        const step = i * 0.19;
        const spreadY = Math.sin(i * 1.9) * 0.22 - step * 0.045;
        const spreadZ = Math.cos(i * 2.3) * 0.18;
        trailPositions[i * 3] = _trailWorldPos.x + backDirX * step;
        trailPositions[i * 3 + 1] = _trailWorldPos.y + spreadY;
        trailPositions[i * 3 + 2] = _trailWorldPos.z + backDirZ * step + spreadZ;
        trailAges[i] = (i / 42) * 2.4;
      }
      trailCursor = 42;
      wasActive = true;
    } else {
      emitAccum += deltaSec;
      while (emitAccum >= 0.035) {
        emitAccum -= 0.035;
        const idx = trailCursor % trailCount;
        trailCursor++;
        const jitterY = Math.sin(trailCursor * 2.7) * 0.16;
        const jitterZ = Math.cos(trailCursor * 3.1) * 0.24;
        trailPositions[idx * 3] = _trailWorldPos.x;
        trailPositions[idx * 3 + 1] = _trailWorldPos.y + jitterY;
        trailPositions[idx * 3 + 2] = _trailWorldPos.z + jitterZ;
        trailAges[idx] = 0;
      }

      for (let i = 0; i < trailCount; i++) {
        if (trailAges[i] > 3.1) {
          trailPositions[i * 3 + 1] = -999;
          continue;
        }
        trailAges[i] += deltaSec;
        trailPositions[i * 3] += trailDriftX[i] * deltaSec;
        trailPositions[i * 3 + 1] += trailDriftY[i] * deltaSec;
      }
    }
    // Mờ dần theo tuổi (0.25 s đầu tăng, sau đó giảm về 0 tại 3.1 s), tránh hạt bật/tắt đột ngột.
    const colAttr = trailGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < trailCount; i++) {
      const age = trailAges[i];
      const f = age >= 3.1 ? 0 : Math.min(1, age / 0.25) * (1 - age / 3.1);
      trailColors[i * 3] = 1.0 * f;
      trailColors[i * 3 + 1] = 0.894 * f;
      trailColors[i * 3 + 2] = 0.573 * f;
    }
    colAttr.needsUpdate = true;
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material.dispose();
      }
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
    trailGeo.dispose();
    trailMat.dispose();
    warmGlowTex.dispose();
    redGlowTex.dispose();
  };

  return { group: root, trailPoints, update, dispose };
}

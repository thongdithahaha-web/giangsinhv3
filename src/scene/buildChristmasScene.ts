import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  LIGHTING_PRESETS,
  type LightingPresetId,
  type MemoryPhoto,
  type SnowMode,
} from '../utils/giftState';
import {
  createContactShadowTexture,
  createPolaroidTexture,
  createRadialGlowTexture,
  createSnowBumpTexture,
} from '../utils/proceduralArt';
import {
  DEFAULT_SANTA_SKY_CONFIG,
  SANTA_DELIVERY_SPOTS,
  evaluateSantaSkyFrame,
} from '../utils/santaSkyFlight';
import { buildSantaSleighRig } from './buildSantaSleigh';
import {
  sceneSfx,
  shouldShowSantaSpeech,
  shouldTriggerSantaPassSfx,
} from '../utils/sceneSfx';

export interface ChristmasSceneCallbacks {
  onSelectMemory: (memoryId: string) => void;
  onSelectGift: (letterIndex: number, originX?: number, originY?: number) => void;
  onClickSnowman: () => void;
  onClickStar: () => void;
  onHoverHintChange: (hint: string | null) => void;
  onSnowmanScreenPos: (x: number, y: number, visible: boolean) => void;
  onSantaScreenPos: (x: number, y: number, visible: boolean) => void;
  onWebGLUnavailable?: (unavailable: boolean) => void;
}

export interface ChristmasSceneController {
  setLightingPreset: (preset: LightingPresetId) => void;
  setSnowMode: (mode: SnowMode) => void;
  setAutoRotate: (enabled: boolean) => void;
  setSantaEnabled: (enabled: boolean) => void;
  resetCamera: () => void;
  updateMemories: (memories: MemoryPhoto[]) => void;
  setBackdropInteractive?: (interactive: boolean) => void;
  triggerSnowmanWave: () => void;
  triggerStarBurst: () => void;
  dispose: () => void;
}

const _projVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

function createSafeWebGLRenderer(): {
  renderer: THREE.WebGLRenderer | null;
  isSoftwareGl: boolean;
} {
  try {
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: true,
      depth: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    };
    const context =
      (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);

    if (!context) {
      return { renderer: null, isSoftwareGl: true };
    }

    let isSoftwareGl = false;
    try {
      const ext = context.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : context.RENDERER;
      const gpu = String(context.getParameter(param) || '');
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      isSoftwareGl = false;
    }

    const renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    return { renderer, isSoftwareGl };
  } catch {
    return { renderer: null, isSoftwareGl: true };
  }
}

function readOptionalSantaProgress(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('santaProgress');
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

function readOptionalSantaPass(): number {
  if (typeof window === 'undefined') return 0;
  const raw = new URLSearchParams(window.location.search).get('santaPass');
  if (raw === null || raw.trim() === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist < 6.8) return 0;
  const blend = THREE.MathUtils.smoothstep(dist, 6.8, 18.5);
  const undulation =
    (Math.sin(x * 0.22) * Math.cos(z * 0.22) * 0.65 +
      Math.sin((x + z) * 0.14) * 0.45 +
      0.35) *
    blend;
  return Math.max(0, undulation);
}

function createFlutedConeGeometry(
  bottomRadius: number,
  topRadius: number,
  height: number,
  radialSegments: number,
  lobes: number,
  lobeDepth: number,
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(
    topRadius,
    bottomRadius,
    height,
    radialSegments,
    3,
    false,
  );
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius > 0.01) {
      const normalizedY = (y + height / 2) / height; // 0 at bottom, 1 at top
      const angle = Math.atan2(z, x);
      const flare = (1 - normalizedY) * (1 - normalizedY);
      const wave = Math.sin(angle * lobes) * lobeDepth * flare;
      const scale = (radius + wave) / radius;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
      // Slight downward bough droop at outer tips
      const droop = -Math.max(0, Math.sin(angle * lobes)) * 0.11 * flare;
      pos.setY(i, y + droop);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function createStarShape(outerRadius: number, innerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createSkyDomeTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.55, bottomHex);
  grad.addColorStop(1, '#1e3c6b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface AnimatedGiftBoxRig {
  group: THREE.Group;
  lidPivot: THREE.Group;
  innerGlowSprite: THREE.Sprite;
  sparkleSprite: THREE.Sprite;
  parachuteGroup?: THREE.Group;
  meshes: THREE.Mesh[];
  basePos: THREE.Vector3;
  baseRotY: number;
  height: number;
  letterIndex: number;
  isSantaSpecial: boolean;
  santaSpotIndex?: number;
  shakeTimer: number;
  lidProgress: number;
  opened: boolean;
  revealPending: boolean;
  lidPoppedThisTap?: boolean;
}

/** Builds a charming 3D red-and-white candy-striped Christmas parachute mounted cleanly above a gift box */
function buildGiftParachute(giftHeight: number): THREE.Group {
  const paraGroup = new THREE.Group();
  paraGroup.position.set(0, giftHeight, 0);

  const canopyY = 1.25;
  const canopyRadius = 0.82;
  const segments = 8;

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xd62839,
    emissive: 0x450810,
    emissiveIntensity: 0.35,
    roughness: 0.48,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfff8ec,
    emissive: 0x362d1c,
    emissiveIntensity: 0.28,
    roughness: 0.52,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    emissive: 0x6b4700,
    emissiveIntensity: 0.32,
    roughness: 0.25,
    metalness: 0.7,
  });
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0x4a3b18,
    emissiveIntensity: 0.3,
    roughness: 0.6,
  });

  // Alternating crimson & snow-white domed canopy panels
  const wedgeArc = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i++) {
    const goreGeo = new THREE.SphereGeometry(
      canopyRadius,
      6,
      10,
      i * wedgeArc,
      wedgeArc + 0.015,
      0,
      Math.PI * 0.52,
    );
    const gore = new THREE.Mesh(goreGeo, i % 2 === 0 ? redMat : creamMat);
    gore.position.y = canopyY;
    paraGroup.add(gore);
  }

  // Decorative gold finial cap & lower canopy trim ring
  const apex = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), goldMat);
  apex.position.y = canopyY + canopyRadius + 0.03;
  paraGroup.add(apex);

  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(canopyRadius * 0.99, 0.028, 6, 24), goldMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = canopyY - 0.02;
  paraGroup.add(rimRing);

  // 4 taut suspension cords connecting the gift box corners cleanly to the parachute rim
  const cordCorners: Array<[number, number, number, number]> = [
    [0.24, 0.24, canopyRadius * 0.68, canopyRadius * 0.68],
    [-0.24, 0.24, -canopyRadius * 0.68, canopyRadius * 0.68],
    [-0.24, -0.24, -canopyRadius * 0.68, -canopyRadius * 0.68],
    [0.24, -0.24, canopyRadius * 0.68, -canopyRadius * 0.68],
  ];
  const upVec = new THREE.Vector3(0, 1, 0);
  cordCorners.forEach(([bx, bz, tx, tz]) => {
    const start = new THREE.Vector3(bx, 0.02, bz);
    const end = new THREE.Vector3(tx, canopyY - 0.02, tz);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, len, 5), cordMat);
    cord.position.copy(start).addScaledVector(dir, 0.5);
    cord.quaternion.setFromUnitVectors(upVec, dir.normalize());
    paraGroup.add(cord);
  });

  paraGroup.visible = false;
  return paraGroup;
}

function buildGiftBox(
  width: number,
  height: number,
  depth: number,
  boxColor: number,
  ribbonColor: number,
  glowTex: THREE.CanvasTexture,
  letterIndex: number,
  isSantaSpecial = false,
): AnimatedGiftBoxRig {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];

  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: isSantaSpecial ? 0.34 : 0.48,
    metalness: isSantaSpecial ? 0.18 : 0.08,
    emissive: isSantaSpecial ? 0x3b070e : 0x000000,
    emissiveIntensity: isSantaSpecial ? 0.32 : 0,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: isSantaSpecial ? 0.16 : 0.24,
    metalness: isSantaSpecial ? 0.72 : 0.35,
    emissive: isSantaSpecial ? 0x6b4700 : 0x000000,
    emissiveIntensity: isSantaSpecial ? 0.28 : 0,
  });

  const bodyH = height * 0.84;
  // Main box body grounded at y = 0
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, depth), boxMat);
  body.position.y = bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  meshes.push(body);

  // Warm dark recessed interior liner so opening the lid reveals depth + light
  const liner = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.9, depth * 0.9),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, side: THREE.DoubleSide }),
  );
  liner.rotation.x = -Math.PI / 2;
  liner.position.y = bodyH + 0.004;
  group.add(liner);

  // Vertical ribbons wrapped around the lower body
  const ribW = Math.min(width, depth) * 0.16;
  const ribbonX = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.03, bodyH * 1.01, ribW),
    ribbonMat,
  );
  ribbonX.position.y = bodyH / 2;
  group.add(ribbonX);
  meshes.push(ribbonX);

  const ribbonZ = new THREE.Mesh(
    new THREE.BoxGeometry(ribW, bodyH * 1.01, depth * 1.03),
    ribbonMat,
  );
  ribbonZ.position.y = bodyH / 2;
  group.add(ribbonZ);
  meshes.push(ribbonZ);

  // Back-hinged Lid Pivot so the lid swings dramatically backward in 3D when clicked!
  const lidH = height * 0.2;
  const lidW = width * 1.07;
  const lidD = depth * 1.07;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, bodyH, -lidD * 0.5);
  group.add(lidPivot);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(lidW, lidH, lidD), boxMat);
  lid.position.set(0, lidH * 0.44, lidD * 0.5);
  lid.castShadow = true;
  lid.receiveShadow = true;
  lidPivot.add(lid);
  meshes.push(lid);

  const lidRibX = new THREE.Mesh(
    new THREE.BoxGeometry(lidW * 1.02, lidH * 1.05, ribW),
    ribbonMat,
  );
  lidRibX.position.set(0, lidH * 0.46, lidD * 0.5);
  lidPivot.add(lidRibX);
  meshes.push(lidRibX);

  const lidRibZ = new THREE.Mesh(
    new THREE.BoxGeometry(ribW, lidH * 1.05, lidD * 1.02),
    ribbonMat,
  );
  lidRibZ.position.set(0, lidH * 0.46, lidD * 0.5);
  lidPivot.add(lidRibZ);
  meshes.push(lidRibZ);

  // Twin satin bow loops mounted right onto the hinged lid
  const bowGeo = new THREE.TorusGeometry(ribW * 0.88, ribW * 0.24, 8, 16);
  const bowL = new THREE.Mesh(bowGeo, ribbonMat);
  bowL.position.set(-ribW * 0.6, lidH * 1.18, lidD * 0.5);
  bowL.rotation.set(0.25, 0.3, Math.PI / 5);
  lidPivot.add(bowL);
  meshes.push(bowL);

  const bowR = new THREE.Mesh(bowGeo, ribbonMat);
  bowR.position.set(ribW * 0.6, lidH * 1.18, lidD * 0.5);
  bowR.rotation.set(0.25, -0.3, -Math.PI / 5);
  lidPivot.add(bowR);
  meshes.push(bowR);

  // Warm golden fairy glow rising out of the box when opened (or softly pulsing on Santa's special gift!)
  const innerGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffdf78,
      transparent: true,
      opacity: isSantaSpecial ? 0.48 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  innerGlowSprite.position.set(0, bodyH + 0.16, 0);
  innerGlowSprite.scale.set(width * 1.45, width * 1.45, 1);
  group.add(innerGlowSprite);

  const sparkleSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfff8d6,
      transparent: true,
      opacity: isSantaSpecial ? 0.78 : 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sparkleSprite.position.set(0, height * 1.24, 0);
  sparkleSprite.scale.set(0.58, 0.58, 1);
  group.add(sparkleSprite);

  return {
    group,
    lidPivot,
    innerGlowSprite,
    sparkleSprite,
    meshes,
    basePos: new THREE.Vector3(),
    baseRotY: 0,
    height,
    letterIndex,
    isSantaSpecial,
    shakeTimer: 0,
    lidProgress: 0,
    opened: false,
    revealPending: false,
  };
}

function buildBackgroundPine(scale: number, shadeIndex: number): THREE.Group {
  const group = new THREE.Group();
  const greens = [0x154132, 0x1a4d39, 0x12382c, 0x1e5540];
  const foliageMat = new THREE.MeshStandardMaterial({
    color: greens[shadeIndex % greens.length],
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3b281c,
    roughness: 0.92,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.7, 7), trunkMat);
  trunk.position.y = 0.35;
  group.add(trunk);

  const tiers = [
    { r: 1.15, h: 1.85, y: 1.35 },
    { r: 0.9, h: 1.65, y: 2.4 },
    { r: 0.62, h: 1.45, y: 3.35 },
  ];
  tiers.forEach((t) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), foliageMat);
    cone.position.y = t.y;
    group.add(cone);
  });

  group.scale.setScalar(scale);
  return group;
}

function buildSnowman(snowBump: THREE.CanvasTexture): {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headAnchor: THREE.Object3D;
} {
  const group = new THREE.Group();

  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8fc,
    roughness: 0.82,
    metalness: 0.02,
    bumpMap: snowBump,
    bumpScale: 0.015,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x17191f,
    roughness: 0.25,
    metalness: 0.1,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x22252e,
    roughness: 0.65,
    metalness: 0.08,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0xd9363e,
    roughness: 0.88,
    metalness: 0.02,
  });
  const carrotMat = new THREE.MeshStandardMaterial({
    color: 0xf2741f,
    roughness: 0.55,
  });
  const twigMat = new THREE.MeshStandardMaterial({
    color: 0x523420,
    roughness: 0.92,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf498a2,
    roughness: 0.8,
  });

  // Base sphere grounded flush at y = 0
  const baseR = 0.72;
  const base = new THREE.Mesh(new THREE.SphereGeometry(baseR, 22, 18), snowMat);
  base.scale.set(1.06, 0.92, 1.06);
  base.position.y = baseR * 0.85;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Middle torso sphere
  const midR = 0.52;
  const mid = new THREE.Mesh(new THREE.SphereGeometry(midR, 20, 16), snowMat);
  mid.position.y = 1.48;
  mid.castShadow = true;
  mid.receiveShadow = true;
  group.add(mid);

  // Head sphere
  const headR = 0.38;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 16), snowMat);
  head.position.y = 2.18;
  head.castShadow = true;
  group.add(head);

  // 3 coal belly buttons
  [1.68, 1.48, 1.28].forEach((by, idx) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), coalMat);
    const zOff = idx === 1 ? midR * 0.98 : midR * 0.92;
    btn.position.set(0, by, zOff);
    group.add(btn);
  });

  // Coal eyes
  [-0.13, 0.13].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), coalMat);
    eye.position.set(ex, 2.26, 0.34);
    group.add(eye);
  });

  // Rosy cheeks
  [-0.21, 0.21].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), cheekMat);
    cheek.scale.set(1.2, 0.75, 0.5);
    cheek.position.set(cx, 2.15, 0.31);
    group.add(cheek);
  });

  // Carrot nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 12), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 2.17, 0.48);
  group.add(nose);

  // Dotted coal smile seated cleanly on front spherical surface
  for (let i = -2; i <= 2; i++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), coalMat);
    const yaw = i * 0.23;
    const pitch = -0.34 + Math.abs(i) * 0.055;
    const r = headR + 0.014;
    dot.position.set(
      Math.sin(yaw) * Math.cos(pitch) * r,
      2.18 + Math.sin(pitch) * r,
      Math.cos(yaw) * Math.cos(pitch) * r,
    );
    group.add(dot);
  }

  // Red knitted scarf + hanging tail draped cleanly over torso front
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.095, 12, 24), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 1.88;
  group.add(scarfRing);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.46, 0.075), scarfMat);
  scarfTail.position.set(0.22, 1.63, 0.48);
  scarfTail.rotation.z = 0.14;
  scarfTail.rotation.x = -0.22;
  group.add(scarfTail);

  const scarfStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.168, 0.06, 0.082),
    new THREE.MeshStandardMaterial({ color: 0xfaf0e6, roughness: 0.9 }),
  );
  scarfStripe.position.set(0.24, 1.47, 0.52);
  scarfStripe.rotation.z = 0.14;
  scarfStripe.rotation.x = -0.22;
  group.add(scarfStripe);

  // Black Top Hat with crimson ribbon
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 2.5, 0);
  hatGroup.rotation.z = -0.06;

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 20), hatMat);
  hatGroup.add(brim);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.325, 0.1, 20), scarfMat);
  band.position.y = 0.08;
  hatGroup.add(band);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.31, 0.46, 20), hatMat);
  crown.position.y = 0.31;
  crown.castShadow = true;
  hatGroup.add(crown);
  group.add(hatGroup);

  // Forked twig arms
  const createArm = (dir: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(dir * 0.46, 1.62, 0);

    const mainBranch = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.72, 7), twigMat);
    mainBranch.rotation.z = -dir * 1.15;
    mainBranch.position.set(dir * 0.32, 0.12, 0);
    armPivot.add(mainBranch);

    const fingerA = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.24, 6), twigMat);
    fingerA.rotation.z = -dir * 0.7;
    fingerA.position.set(dir * 0.64, 0.32, 0.03);
    armPivot.add(fingerA);

    const fingerB = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.2, 6), twigMat);
    fingerB.rotation.z = -dir * 1.6;
    fingerB.position.set(dir * 0.68, 0.21, -0.02);
    armPivot.add(fingerB);

    return armPivot;
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  group.add(leftArm, rightArm);

  // Invisible anchor above top hat for projecting the speech bubble
  const headAnchor = new THREE.Object3D();
  headAnchor.position.set(0, 3.25, 0);
  group.add(headAnchor);

  return { group, leftArm, rightArm, headAnchor };
}

export function mountChristmasScene(
  container: HTMLElement,
  initialMemories: MemoryPhoto[],
  initialPreset: LightingPresetId,
  initialSnowMode: SnowMode,
  callbacksRef: { current: ChristmasSceneCallbacks },
  initialSantaEnabled = true,
  backdropMode = false,
): ChristmasSceneController {
  const { renderer: maybeRenderer, isSoftwareGl } = createSafeWebGLRenderer();
  if (!maybeRenderer) {
    callbacksRef.current.onWebGLUnavailable?.(true);
    return {
      setLightingPreset: () => {},
      setSnowMode: () => {},
      setAutoRotate: () => {},
      setSantaEnabled: () => {},
      resetCamera: () => {},
      updateMemories: () => {},
      setBackdropInteractive: () => {},
      triggerSnowmanWave: () => {},
      triggerStarBurst: () => {},
      dispose: () => {},
    };
  }
  const renderer = maybeRenderer;
  callbacksRef.current.onWebGLUnavailable?.(false);

  let disposed = false;
  let frameId = 0;

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  const presetCfg = LIGHTING_PRESETS[initialPreset];
  scene.background = new THREE.Color(presetCfg.fogHex);
  scene.fog = new THREE.FogExp2(presetCfg.fogHex, 0.02);

  const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
  const centerCamPos = new THREE.Vector3(0.35, 4.45, 15.6);
  const centerLookAt = new THREE.Vector3(0.32, 2.58, 0);
  const backdropCamPos = new THREE.Vector3(4.15, 4.55, 16.4);
  const backdropLookAt = new THREE.Vector3(4.15, 2.85, 0);
  const defaultCamPos = backdropMode ? backdropCamPos.clone() : centerCamPos.clone();
  const defaultLookAt = backdropMode ? backdropLookAt.clone() : centerLookAt.clone();
  let backdropInteractive = false;
  camera.position.copy(defaultCamPos);

  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  // Mandatory Studio Environment Reflection via RoomEnvironment
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.72;
  pmremGenerator.dispose();

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(defaultLookAt);
  controls.enabled = !backdropMode;
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 6.2;
  controls.maxDistance = 21;
  controls.minPolarAngle = Math.PI * 0.18;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.autoRotate = !isSoftwareGl && !backdropMode;
  controls.autoRotateSpeed = 0.55;
  controls.update();

  let cameraTransitionActive = false;
  _targetCamPos.copy(defaultCamPos);
  _targetLookAt.copy(defaultLookAt);
  controls.addEventListener('start', () => {
    cameraTransitionActive = false;
  });

  // --- Sky Dome ---
  let skyTex = createSkyDomeTexture(presetCfg.skyTop, presetCfg.skyBottom);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(75, 24, 16), skyMat);
  scene.add(skyDome);

  // --- Full Moon in Top-Right Sky (matching Image 1) ---
  const moonGroup = new THREE.Group();
  moonGroup.position.set(11.5, 11.2, -18);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xf4f7ff, fog: false }),
  );
  moonGroup.add(moonMesh);

  const moonGlowTex = createRadialGlowTexture('#cfe4ff');
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonGlowTex,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  moonHalo.scale.set(9.5, 9.5, 1);
  moonGroup.add(moonHalo);
  scene.add(moonGroup);

  // --- Periodic Storybook 3D Santa Claus & 4 Galloping Reindeer Sleigh across Night Sky ---
  const santaRig = buildSantaSleighRig();
  const forcedSantaProgress = readOptionalSantaProgress();
  const forcedSantaPass = readOptionalSantaPass();
  scene.add(santaRig.group);
  scene.add(santaRig.trailPoints);

  // --- Twinkling Starfield ---
  const starCount = 420;
  const starPositions = new Float32Array(starCount * 3);
  let starSeed = 2512;
  const nextRand = () => {
    starSeed = (starSeed * 1664525 + 1013904223) % 4294967296;
    return starSeed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = nextRand() * Math.PI * 2;
    const phi = nextRand() * Math.PI * 0.44;
    const r = 48 + nextRand() * 16;
    starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPositions[i * 3 + 1] = Math.cos(phi) * r + 2.5;
    starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const softDotTex = createRadialGlowTexture('#ffffff');
  const starMat = new THREE.PointsMaterial({
    color: 0xf8fbff,
    size: 0.45,
    map: softDotTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const starsPoints = new THREE.Points(starGeom, starMat);
  scene.add(starsPoints);

  // --- Lighting Rig (Warm/Cool contrast + <= 1 shadow caster) ---
  const hemiLight = new THREE.HemisphereLight(
    presetCfg.hemiSky,
    presetCfg.hemiGround,
    presetCfg.hemiIntensity,
  );
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(presetCfg.keyColor, presetCfg.keyIntensity);
  keyLight.position.set(7.5, 12.5, 9.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -9;
  keyLight.shadow.camera.right = 9;
  keyLight.shadow.camera.top = 9;
  keyLight.shadow.camera.bottom = -9;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 34;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x88baff, 0.72);
  rimLight.position.set(-9, 7, -10);
  scene.add(rimLight);

  // Warm star-topper PointLight & mid-tree glow PointLight
  const starLight = new THREE.PointLight(0xffd670, presetCfg.starIntensity, 14, 1.5);
  starLight.position.set(0, 7.1, 0.4);
  scene.add(starLight);

  const treeWarmLight = new THREE.PointLight(0xffb85c, 1.35, 10, 1.6);
  treeWarmLight.position.set(0.3, 3.2, 2.8);
  scene.add(treeWarmLight);

  // --- Snowy Terrain ---
  const snowBumpTex = createSnowBumpTexture();
  const groundGeo = new THREE.CircleGeometry(52, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    gPos.setY(i, groundHeightAt(gx, gz));
  }
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xe6effa,
    roughness: 0.88,
    metalness: 0.02,
    bumpMap: snowBumpTex,
    bumpScale: 0.04,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);

  // Contact shadow discs for tree and snowman
  const contactTex = createContactShadowTexture();
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const treeShadowDisc = new THREE.Mesh(new THREE.CircleGeometry(3.25, 28), contactMat);
  treeShadowDisc.rotation.x = -Math.PI / 2;
  treeShadowDisc.position.y = 0.015;
  scene.add(treeShadowDisc);

  const snowmanShadowDisc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), contactMat);
  snowmanShadowDisc.rotation.x = -Math.PI / 2;
  snowmanShadowDisc.position.set(4.75, 0.015, 1.55);
  scene.add(snowmanShadowDisc);

  // --- Background Pine Forest Perimeter (matches Image 1 silhouette) ---
  const bgPineSpecs: Array<[number, number, number]> = [
    [-7.8, -5.2, 1.25],
    [-6.6, -7.2, 0.95],
    [-5.0, -9.8, 0.62],
    [-2.8, -8.5, 1.05],
    [4.4, -7.5, 0.58],
    [6.6, -6.5, 1.12],
    [8.2, -4.6, 1.32],
    [-11.5, -1.5, 1.1],
    [11.8, -1.8, 1.15],
    [-9.4, 5.5, 0.95],
    [9.8, 6.2, 0.92],
    [-4.2, -13.5, 1.3],
    [2.5, -14.2, 1.15],
    [11.2, -11.4, 1.28],
    [-12.2, -10.5, 1.38],
  ];
  bgPineSpecs.forEach(([px, pz, sc], idx) => {
    const pine = buildBackgroundPine(sc, idx);
    pine.position.set(px, groundHeightAt(px, pz) - 0.04, pz);
    pine.rotation.y = idx * 0.9;
    scene.add(pine);
  });

  // --- Interactive Raycast Targets ---
  const clickables: THREE.Object3D[] = [];

  // --- Hero 3D Christmas Tree ---
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // Trunk
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4e301d,
    roughness: 0.92,
    metalness: 0.02,
  });
  const trunkMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 1.3, 12), trunkMat);
  trunkMesh.position.y = 0.65;
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  treeGroup.add(trunkMesh);

  // 8 Sculpted Fluted Evergreen Tiers (deep lush pine contrast)
  const tierConfigs = [
    { y: 1.32, h: 1.55, rBot: 2.55, rTop: 1.48, lobes: 11, color: 0x0e4722 },
    { y: 2.15, h: 1.45, rBot: 2.25, rTop: 1.25, lobes: 10, color: 0x125228 },
    { y: 2.95, h: 1.35, rBot: 1.92, rTop: 1.05, lobes: 9, color: 0x155a2c },
    { y: 3.72, h: 1.25, rBot: 1.62, rTop: 0.85, lobes: 9, color: 0x196331 },
    { y: 4.44, h: 1.15, rBot: 1.32, rTop: 0.65, lobes: 8, color: 0x1d6c36 },
    { y: 5.1, h: 1.05, rBot: 1.02, rTop: 0.46, lobes: 7, color: 0x22753b },
    { y: 5.7, h: 0.92, rBot: 0.74, rTop: 0.28, lobes: 7, color: 0x277f41 },
    { y: 6.24, h: 0.85, rBot: 0.46, rTop: 0.04, lobes: 6, color: 0x2d8a48 },
  ];

  tierConfigs.forEach((tier, idx) => {
    const geo = createFlutedConeGeometry(tier.rBot, tier.rTop, tier.h, tier.lobes * 3, tier.lobes, 0.16);
    const mat = new THREE.MeshStandardMaterial({
      color: tier.color,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.35,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = tier.y;
    mesh.rotation.y = idx * 0.48;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    treeGroup.add(mesh);
  });

  // Helper: tree cone outer radius at height y
  const treeRadiusAtY = (y: number): number => {
    const t = THREE.MathUtils.clamp((y - 0.75) / 5.7, 0, 1);
    return THREE.MathUtils.lerp(2.58, 0.24, Math.pow(t, 0.94));
  };

  // --- Spiral Golden Tinsel Garland (TubeGeometry) ---
  const goldPoints: THREE.Vector3[] = [];
  const silverPoints: THREE.Vector3[] = [];
  const spiralSamples = 140;
  const spiralTurns = 5.8;
  for (let i = 0; i <= spiralSamples; i++) {
    const u = i / spiralSamples;
    const y = THREE.MathUtils.lerp(0.95, 6.25, u);
    const angle = u * Math.PI * 2 * spiralTurns;
    const wave = Math.sin(u * Math.PI * 14) * 0.06;
    const r = treeRadiusAtY(y) + 0.08 + wave;
    goldPoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));

    const sAngle = angle + Math.PI * 0.85;
    const sr = treeRadiusAtY(y) + 0.06;
    silverPoints.push(new THREE.Vector3(Math.cos(sAngle) * sr, y + 0.08, Math.sin(sAngle) * sr));
  }

  const goldCurve = new THREE.CatmullRomCurve3(goldPoints);
  const goldGarlandMat = new THREE.MeshStandardMaterial({
    color: 0xffcf5c,
    emissive: 0x4f3200,
    emissiveIntensity: 0.35,
    metalness: 0.92,
    roughness: 0.18,
  });
  const goldGarland = new THREE.Mesh(
    new THREE.TubeGeometry(goldCurve, 180, 0.045, 7, false),
    goldGarlandMat,
  );
  treeGroup.add(goldGarland);

  const silverCurve = new THREE.CatmullRomCurve3(silverPoints);
  const silverGarlandMat = new THREE.MeshStandardMaterial({
    color: 0xe6effc,
    metalness: 0.88,
    roughness: 0.22,
  });
  const silverGarland = new THREE.Mesh(
    new THREE.TubeGeometry(silverCurve, 150, 0.026, 6, false),
    silverGarlandMat,
  );
  treeGroup.add(silverGarland);

  // --- Twinkling Fairy Lights along the Spiral ---
  const bulbCount = 86;
  const bulbColors = [0xfff0b3, 0xffd166, 0xff5964, 0x6bffa8, 0x70c7ff, 0xfff8dc];
  const bulbGeo = new THREE.SphereGeometry(0.062, 10, 10);
  const glowTexWarm = createRadialGlowTexture('#ffe28a');
  const fairyBulbs: Array<{
    mat: THREE.MeshStandardMaterial;
    sprite: THREE.Sprite;
    phase: number;
    baseScale: number;
  }> = [];

  for (let i = 0; i < bulbCount; i++) {
    const u = (i + 0.5) / bulbCount;
    const y = THREE.MathUtils.lerp(1.02, 6.22, u);
    const angle = u * Math.PI * 2 * spiralTurns + 0.25;
    const r = treeRadiusAtY(y) + 0.14;
    const colHex = bulbColors[i % bulbColors.length];

    const mat = new THREE.MeshStandardMaterial({
      color: colHex,
      emissive: colHex,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    treeGroup.add(bulb);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexWarm,
        color: colHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sprite.position.copy(bulb.position);
    const baseScale = 0.44 + (i % 3) * 0.06;
    sprite.scale.set(baseScale, baseScale, 1);
    treeGroup.add(sprite);

    fairyBulbs.push({ mat, sprite, phase: i * 0.72, baseScale });
  }

  // --- Glossy Metallic Bauble Ornaments ---
  const ornamentPalette = [0xc91e2a, 0x1848b8, 0xe8a82e, 0xcad6e8, 0xb85824];
  const baubleGeo = new THREE.SphereGeometry(0.155, 16, 14);
  const capGeo = new THREE.CylinderGeometry(0.042, 0.052, 0.06, 8);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xf4cf6b,
    metalness: 0.92,
    roughness: 0.2,
  });
  const baubleMaterials = ornamentPalette.map(
    (col) =>
      new THREE.MeshPhysicalMaterial({
        color: col,
        metalness: 0.78,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
      }),
  );

  const ornamentCount = 44;
  for (let i = 0; i < ornamentCount; i++) {
    const u = (i + 0.35) / ornamentCount;
    const y = THREE.MathUtils.lerp(1.05, 5.95, u);
    const goldenAngle = i * 2.39996;
    const r = treeRadiusAtY(y) + 0.05;
    const ox = Math.cos(goldenAngle) * r;
    const oz = Math.sin(goldenAngle) * r;

    const ornamentGroup = new THREE.Group();
    ornamentGroup.position.set(ox, y, oz);

    const ball = new THREE.Mesh(baubleGeo, baubleMaterials[i % baubleMaterials.length]);
    ball.castShadow = true;
    ornamentGroup.add(ball);

    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.155;
    ornamentGroup.add(cap);

    const scaleVar = 0.85 + (i % 4) * 0.11;
    ornamentGroup.scale.setScalar(scaleVar);
    treeGroup.add(ornamentGroup);
  }

  // --- Glowing 3D Golden Star Topper (Clickable) ---
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 6.86, 0);

  const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.52, 0.22), {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  starGeo.center();

  const starMeshMat = new THREE.MeshStandardMaterial({
    color: 0xffd24c,
    emissive: 0xffae19,
    emissiveIntensity: 1.35,
    metalness: 0.6,
    roughness: 0.2,
  });
  const starMesh = new THREE.Mesh(starGeo, starMeshMat);
  starMesh.userData = {
    kind: 'star',
    hint: 'Nhấn ngôi sao để đổi ánh sáng đêm Noel',
  };
  starGroup.add(starMesh);
  clickables.push(starMesh);

  const starHaloTex = createRadialGlowTexture('#ffbe2e');
  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starHaloTex,
      color: 0xffcf4d,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  starHalo.scale.set(4.6, 4.6, 1);
  starGroup.add(starHalo);
  treeGroup.add(starGroup);

  // --- Hanging Interactive 3D Polaroid Photos on the Tree ---
  const polaroidSlots: Array<{ y: number; angle: number; tiltZ: number }> = [
    { y: 2.05, angle: 0.42, tiltZ: -0.1 },
    { y: 3.1, angle: -0.15, tiltZ: 0.08 },
    { y: 3.95, angle: 0.78, tiltZ: -0.12 },
    { y: 4.55, angle: -0.68, tiltZ: 0.11 },
    { y: 2.65, angle: -1.35, tiltZ: -0.08 },
    { y: 3.55, angle: 2.25, tiltZ: 0.09 },
  ];

  const polaroidMeshes: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    tex: THREE.CanvasTexture;
    slotIdx: number;
  }> = [];

  const polaroidGeo = new THREE.BoxGeometry(0.62, 0.75, 0.025);
  const clipGeo = new THREE.BoxGeometry(0.11, 0.14, 0.05);
  const clipMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.8,
    roughness: 0.25,
  });

  const buildPolaroids = (memories: MemoryPhoto[]) => {
    // Clear existing polaroids if updating
    polaroidMeshes.forEach((p) => {
      const idx = clickables.indexOf(p.mesh);
      if (idx >= 0) clickables.splice(idx, 1);
      if (p.mesh.parent) treeGroup.remove(p.mesh.parent);
      p.mat.dispose();
      p.tex.dispose();
    });
    polaroidMeshes.length = 0;

    polaroidSlots.forEach((slot, idx) => {
      const mem = memories[idx % memories.length];
      if (!mem) return;

      const r = treeRadiusAtY(slot.y) + 0.17;
      const px = Math.sin(slot.angle) * r;
      const pz = Math.cos(slot.angle) * r;

      const holder = new THREE.Group();
      holder.position.set(px, slot.y, pz);
      holder.lookAt(px * 2.2, slot.y + 0.18, pz * 2.2);
      holder.rotateZ(slot.tiltZ);

      const tex = createPolaroidTexture(mem.artKey, mem.title, mem.customImageUrl, maxAniso);
      const frontMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.02,
      });
      const backMat = new THREE.MeshStandardMaterial({
        color: 0xf4efe6,
        roughness: 0.85,
      });

      const card = new THREE.Mesh(polaroidGeo, [
        backMat,
        backMat,
        backMat,
        backMat,
        frontMat,
        backMat,
      ]);
      card.userData = {
        kind: 'memory',
        memoryId: mem.id,
        hint: `Xem kỷ niệm: ${mem.title}`,
      };
      holder.add(card);

      const clip = new THREE.Mesh(clipGeo, clipMat);
      clip.position.set(0, 0.39, 0.01);
      holder.add(clip);

      treeGroup.add(holder);
      clickables.push(card);
      polaroidMeshes.push({ mesh: card, mat: frontMat, tex, slotIdx: idx });
    });
  };

  buildPolaroids(initialMemories);

  // --- All 12 Festive 3D Gift Boxes (Start HIDDEN on scene entry -> Drop together under 3D Parachutes during Santa's first high-altitude orbit!) ---
  const giftRigs: AnimatedGiftBoxRig[] = [];

  const santaDeliveryRigs: AnimatedGiftBoxRig[] = SANTA_DELIVERY_SPOTS.map((spot, spotIdx) => {
    const isHeroShimmer = spotIdx % 4 === 0;
    const rig = buildGiftBox(
      spot.w,
      spot.h,
      spot.d,
      spot.boxColor,
      spot.ribbonColor,
      glowTexWarm,
      spot.letterIndex,
      isHeroShimmer,
    );
    rig.santaSpotIndex = spotIdx;
    rig.basePos.set(spot.x, spot.y, spot.z);
    rig.baseRotY = spot.rotY;
    rig.group.rotation.y = spot.rotY;
    rig.group.visible = false;

    const parachute = buildGiftParachute(rig.height);
    rig.group.add(parachute);
    rig.parachuteGroup = parachute;

    scene.add(rig.group);
    giftRigs.push(rig);
    return rig;
  });
  const santaSpotRegistered = SANTA_DELIVERY_SPOTS.map(() => false);

  // --- Cute Composite 3D Snowman on Right Side (clear of outer gift ring & Santa delivery spots) ---
  const snowman = buildSnowman(snowBumpTex);
  snowman.group.position.set(backdropMode ? 8.15 : 4.75, 0, backdropMode ? 1.7 : 1.55);
  snowman.group.rotation.y = backdropMode ? -0.58 : -0.42;
  snowman.group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.userData = {
        kind: 'snowman',
        hint: 'Chạm vào người tuyết để nghe lời chúc',
      };
      clickables.push(child);
    }
  });
  scene.add(snowman.group);

  // --- Falling 3D Snow Particles ---
  const snowCount = 620;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowOffsets = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (nextRand() - 0.5) * 32;
    snowPos[i * 3 + 1] = nextRand() * 16;
    snowPos[i * 3 + 2] = (nextRand() - 0.5) * 32;
    snowSpeeds[i] = 0.75 + nextRand() * 1.1;
    snowOffsets[i] = nextRand() * Math.PI * 2;
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.24,
    map: softDotTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  scene.add(snowPoints);

  // --- Dynamic Animation State ---
  let currentPreset: LightingPresetId = initialPreset;
  let currentSnowMode: SnowMode = initialSnowMode;
  let snowmanHopTimer = 0;
  let starBurstTimer = 0;

  // --- Pointer / Click Raycasting ---
  let pointerDownX = 0;
  let pointerDownY = 0;
  let lastHoverCheck = 0;
  let currentHint: string | null = null;

  const updatePointer = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    const dragDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dragDist > 7) return; // User was orbiting camera

    updatePointer(e);
    _raycaster.setFromCamera(_pointer, camera);
    const hits = _raycaster.intersectObjects(clickables, false);
    if (hits.length === 0) return;

    const data = hits[0].object.userData;
    if (data.kind === 'memory' && typeof data.memoryId === 'string') {
      callbacksRef.current.onSelectMemory(data.memoryId);
    } else if (data.kind === 'gift' && typeof data.letterIndex === 'number') {
      const rig = data.giftRig as AnimatedGiftBoxRig | undefined;
      if (rig) {
        if (rig.shakeTimer > 0) return;
        // Stage 1: lively 3D rattle (0.42s) -> lid pops wide open & glows (0.30s) -> curved fairy light beam!
        rig.shakeTimer = 0.72;
        rig.revealPending = true;
        rig.lidPoppedThisTap = false;
        sceneSfx.playGiftBoxShake();
      } else {
        sceneSfx.playGiftBoxOpen();
        callbacksRef.current.onSelectGift(data.letterIndex);
      }
    } else if (data.kind === 'snowman') {
      snowmanHopTimer = 1.0;
      callbacksRef.current.onClickSnowman();
    } else if (data.kind === 'star') {
      starBurstTimer = 1.0;
      callbacksRef.current.onClickStar();
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - lastHoverCheck < 65) return;
    lastHoverCheck = now;

    updatePointer(e);
    _raycaster.setFromCamera(_pointer, camera);
    const hits = _raycaster.intersectObjects(clickables, false);
    const nextHint = hits.length > 0 ? (hits[0].object.userData.hint as string) || null : null;
    renderer.domElement.style.cursor = nextHint ? 'pointer' : 'grab';
    if (nextHint !== currentHint) {
      currentHint = nextHint;
      callbacksRef.current.onHoverHintChange(nextHint);
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointermove', onPointerMove);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  // --- Resize Handling ---
  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  // Pre-warm shaders on GPU devices only
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // --- Software-WebGL-Safe Animation Loop ---
  let lastFrameMs = performance.now();
  let elapsed = 0;
  let santaEnabled = initialSantaEnabled;
  // In backdrop mode, start after Pass 0 delivery so all 12 gifts are already nestled around the tree
  let santaElapsed = backdropMode ? 24 : 0;
  let lastSantaSfxPass = backdropMode ? 999 : -1;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const updateSnowmanProjection = () => {
    snowman.headAnchor.getWorldPosition(_projVec);
    _projVec.project(camera);
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    const sx = ((_projVec.x + 1) / 2) * w;
    const sy = ((-_projVec.y + 1) / 2) * h;
    const visible = _projVec.z < 1 && sx > -120 && sx < w + 120 && sy > -60 && sy < h + 60;
    callbacksRef.current.onSnowmanScreenPos(sx, sy, visible);
  };

  function tick() {
    if (disposed) return;

    const nowMs = performance.now();
    const delta = Math.min((nowMs - lastFrameMs) / 1000, 0.12);
    lastFrameMs = nowMs;
    elapsed += delta;
    if (santaEnabled) {
      santaElapsed += delta;
    }

    // Smooth camera reset damping or subtle backdrop breathing sway
    if (cameraTransitionActive) {
      const k = 1 - Math.exp(-5.5 * delta);
      camera.position.lerp(_targetCamPos, k);
      controls.target.lerp(_targetLookAt, k);
      if (camera.position.distanceTo(_targetCamPos) < 0.04) {
        camera.position.copy(_targetCamPos);
        controls.target.copy(_targetLookAt);
        cameraTransitionActive = false;
      }
    } else if (backdropMode && !backdropInteractive && !isSoftwareGl) {
      camera.position.x = backdropCamPos.x + Math.sin(elapsed * 0.28) * 0.45;
      camera.position.y = backdropCamPos.y + Math.sin(elapsed * 0.42) * 0.14;
      controls.target.copy(backdropLookAt);
    }

    controls.update();

    // Star topper gentle spin & glow pulse
    const preset = LIGHTING_PRESETS[currentPreset];
    starGroup.rotation.y = elapsed * 0.55;
    if (starBurstTimer > 0) {
      starBurstTimer = Math.max(0, starBurstTimer - delta * 1.4);
    }
    const starBoost = 1 + Math.sin(starBurstTimer * Math.PI) * 0.85;
    const starPulse = (1 + Math.sin(elapsed * 2.4) * 0.1) * starBoost;
    starHalo.scale.set(4.6 * starPulse, 4.6 * starPulse, 1);
    starLight.intensity = preset.starIntensity * starPulse;

    // Twinkling fairy lights
    const fairySpeed = preset.fairySpeed;
    for (let i = 0; i < fairyBulbs.length; i++) {
      const b = fairyBulbs[i];
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 2.6 * fairySpeed + b.phase);
      b.mat.emissiveIntensity = 0.85 + wave * 2.1;
      const sc = b.baseScale * (0.72 + wave * 0.52);
      b.sprite.scale.set(sc, sc, 1);
    }

    // Snowman idle sway & click hop
    if (snowmanHopTimer > 0) {
      snowmanHopTimer = Math.max(0, snowmanHopTimer - delta * 1.7);
    }
    const hopY = Math.sin(snowmanHopTimer * Math.PI) * 0.42;
    snowman.group.position.y = hopY;
    snowman.group.rotation.z = Math.sin(elapsed * 1.4) * 0.03;
    const armWave = Math.sin(elapsed * 2.4 + snowmanHopTimer * 8) * 0.22;
    snowman.rightArm.rotation.z = armWave;
    snowman.leftArm.rotation.z = -armWave * 0.6;

    // Falling 3D snow
    if (currentSnowMode === 'off') {
      snowPoints.visible = false;
    } else {
      snowPoints.visible = true;
      const speedMult = currentSnowMode === 'blizzard' ? 2.4 : 1.0;
      const posAttr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let sy = posAttr.getY(i) - snowSpeeds[i] * speedMult * delta;
        let sx = posAttr.getX(i) + Math.sin(elapsed * 0.8 + snowOffsets[i]) * 0.35 * delta * speedMult;
        if (sy < 0.05) {
          sy = 15.5;
          sx = ((i * 73.13) % 32) - 16;
        }
        posAttr.setY(i, sy);
        posAttr.setX(i, sx);
      }
      posAttr.needsUpdate = true;
    }

    // Storybook Santa Claus & 4 Reindeer: waits 2s after scene reveal, then circles high & rains down all 12 parachuted gifts!
    const santaFrame = evaluateSantaSkyFrame(
      santaElapsed,
      DEFAULT_SANTA_SKY_CONFIG,
      forcedSantaProgress,
      forcedSantaPass,
    );
    santaRig.update(santaFrame, delta, elapsed);

    // Trigger Santa sleigh bells + reindeer wind + greeting voice once per sky pass
    if (
      !backdropMode &&
      forcedSantaProgress === null &&
      santaEnabled &&
      shouldTriggerSantaPassSfx(
        santaFrame.active,
        santaFrame.passIndex,
        santaFrame.progress,
        lastSantaSfxPass,
      )
    ) {
      lastSantaSfxPass = santaFrame.passIndex;
      sceneSfx.playSantaSleighPass();
    }

    // Update all 4 Santa deliverable gifts (direct swoop drop on Pass 0, slow swaying parachute drops on Pass 1+)
    for (let s = 0; s < santaDeliveryRigs.length; s++) {
      const rig = santaDeliveryRigs[s];
      const delivery = santaFrame.deliveries[s];
      if (!delivery) continue;

      rig.group.visible = delivery.visible;
      if (!delivery.visible) continue;

      rig.basePos.set(delivery.position.x, delivery.position.y, delivery.position.z);

      if (rig.parachuteGroup) {
        const showChute = delivery.parachuteScale > 0.01;
        rig.parachuteGroup.visible = showChute;
        if (showChute) {
          rig.parachuteGroup.scale.setScalar(delivery.parachuteScale);
        }
      }

      if (!delivery.delivered) {
        rig.group.position.copy(rig.basePos);
        if (delivery.dropStyle === 'parachute') {
          // Gentle slow pendulum breeze sway while floating under the candy-striped parachute!
          rig.group.rotation.set(
            Math.sin(elapsed * 2.1 + s) * 0.05,
            rig.baseRotY + Math.sin(elapsed * 1.4 + s) * 0.16,
            delivery.swayTiltZ,
          );
          rig.group.scale.setScalar(0.88 + delivery.dropProgress * 0.12);
        } else {
          // Pass 0 direct gentle drop beside the tree
          rig.group.rotation.set(
            Math.sin(elapsed * 4.5) * 0.08,
            rig.baseRotY + (1 - delivery.dropProgress) * Math.PI * 1.4,
            Math.cos(elapsed * 4.2) * 0.07,
          );
          rig.group.scale.setScalar(0.58 + delivery.dropProgress * 0.42);
        }
      } else if (!santaSpotRegistered[s]) {
        santaSpotRegistered[s] = true;
        rig.group.scale.setScalar(1);
        rig.meshes.forEach((mesh) => {
          mesh.userData = {
            kind: 'gift',
            giftRig: rig,
            letterIndex: rig.letterIndex,
            hint:
              delivery.dropStyle === 'parachute'
                ? 'Mở hộp quà thả dù ông già Noel vừa gửi xuống!'
                : 'Mở hộp quà đặc biệt ông già Noel vừa đặt xuống!',
          };
          clickables.push(mesh);
        });
      }
    }

    // Animate 3D gift boxes: playful shake/rattle -> hinged lid pop -> golden glow & fairy light beam launch
    const viewW = container.clientWidth || window.innerWidth;
    const viewH = container.clientHeight || window.innerHeight;
    for (let i = 0; i < giftRigs.length; i++) {
      const rig = giftRigs[i];
      if (!rig.group.visible) continue;
      if (rig.santaSpotIndex !== undefined) {
        const del = santaFrame.deliveries[rig.santaSpotIndex];
        if (!del || !del.delivered) continue;
      }

      if (rig.shakeTimer > 0) {
        rig.shakeTimer = Math.max(0, rig.shakeTimer - delta);
        const totalShake = 0.72;
        const u = 1 - rig.shakeTimer / totalShake; // 0 -> 1

        if (u < 0.60) {
          const rattleU = u / 0.60;
          const decay = 1 - rattleU * 0.35;
          const rattle = Math.sin(rattleU * Math.PI * 10) * 0.17 * decay;
          const hop = Math.sin(rattleU * Math.PI) * 0.26;
          const squash = Math.sin(rattleU * Math.PI * 2) * 0.10;
          rig.group.position.set(rig.basePos.x, rig.basePos.y + hop, rig.basePos.z);
          rig.group.rotation.set(rattle * 0.55, rig.baseRotY, rattle);
          rig.group.scale.set(1 + squash, 1 - squash * 0.85, 1 + squash);
        } else {
          // Post-pop joyful bounce settle while lid swings wide open & golden glow shines out!
          const settleU = (u - 0.60) / 0.40;
          const popBounce = Math.sin(settleU * Math.PI) * 0.12;
          const popScale = 1 + Math.sin(settleU * Math.PI) * 0.08;
          rig.group.position.set(rig.basePos.x, rig.basePos.y + popBounce, rig.basePos.z);
          rig.group.rotation.set(0, rig.baseRotY, 0);
          rig.group.scale.set(popScale, 1 + Math.sin(settleU * Math.PI) * 0.06, popScale);
        }

        // At 0.42s: POP the 3D lid wide open & emit open sound so viewer clearly sees the box open!
        if (!rig.lidPoppedThisTap && rig.shakeTimer <= 0.30) {
          rig.lidPoppedThisTap = true;
          rig.opened = true;
          sceneSfx.playGiftBoxOpen();
        }

        // At 0.70s (after 3D lid is visibly open & glowing): launch curved golden fairy light beam!
        if (rig.revealPending && rig.shakeTimer <= 0.02) {
          rig.revealPending = false;
          _projVec.set(rig.basePos.x, rig.basePos.y + rig.height * 0.95, rig.basePos.z);
          _projVec.project(camera);
          const sx = ((_projVec.x + 1) / 2) * viewW;
          const sy = ((-_projVec.y + 1) / 2) * viewH;
          callbacksRef.current.onSelectGift(rig.letterIndex, sx, sy);
        }
      } else {
        rig.group.position.copy(rig.basePos);
        rig.group.rotation.set(0, rig.baseRotY, 0);
        rig.group.scale.setScalar(1);
      }

      // Smoothly swing hinged 3D lid open when clicked
      const targetLid = rig.opened ? 1 : 0;
      rig.lidProgress += (targetLid - rig.lidProgress) * Math.min(1, delta * 9.5);
      rig.lidPivot.rotation.x = -rig.lidProgress * 1.72;

      // Golden inner glow & floating fairy sparkle above opened boxes (and Santa's special gift!)
      const innerMat = rig.innerGlowSprite.material as THREE.SpriteMaterial;
      const sparkleMat = rig.sparkleSprite.material as THREE.SpriteMaterial;
      if (rig.opened) {
        const pulse = 0.86 + Math.sin(elapsed * 4.2 + i) * 0.16;
        innerMat.opacity = Math.min(0.95, rig.lidProgress * 0.92);
        rig.innerGlowSprite.scale.setScalar(1.32 * pulse);
        sparkleMat.opacity = Math.min(0.92, rig.lidProgress * 0.88);
        rig.sparkleSprite.position.y = rig.height * 1.12 + Math.sin(elapsed * 3.1 + i) * 0.14;
        rig.sparkleSprite.scale.setScalar(0.55 + Math.sin(elapsed * 5.0 + i) * 0.12);
      } else if (rig.isSantaSpecial) {
        const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 3.6);
        innerMat.opacity = 0.32 + shimmer * 0.28;
        sparkleMat.opacity = 0.45 + shimmer * 0.45;
        rig.sparkleSprite.position.y = rig.height * 1.18 + Math.sin(elapsed * 2.8) * 0.1;
        rig.sparkleSprite.scale.setScalar(0.52 + shimmer * 0.16);
      }
    }

    renderer.render(scene, camera);
    updateSnowmanProjection();

    // Project Santa Claus's speech bubble anchor smoothly into viewport bounds while flying overhead
    const showSantaBubble =
      (santaEnabled || forcedSantaProgress !== null) &&
      shouldShowSantaSpeech(santaFrame.active, santaFrame.passIndex, santaFrame.progress);
    if (showSantaBubble) {
      _projVec.set(santaFrame.position.x, santaFrame.position.y + 1.35, santaFrame.position.z);
      _projVec.project(camera);
      const rawSx = ((_projVec.x + 1) / 2) * viewW;
      const rawSy = ((-_projVec.y + 1) / 2) * viewH;
      const inView = _projVec.z < 1 && rawSx > -180 && rawSx < viewW + 180 && rawSy > -120 && rawSy < viewH + 120;
      const clampedSx = Math.max(185, Math.min(viewW - 185, rawSx));
      const clampedSy = Math.max(84, Math.min(viewH - 120, rawSy));
      callbacksRef.current.onSantaScreenPos(clampedSx, clampedSy, inView);
    } else {
      callbacksRef.current.onSantaScreenPos(0, 0, false);
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  // First frame immediately
  tick();

  // --- External Controller API ---
  return {
    setLightingPreset(presetId: LightingPresetId) {
      currentPreset = presetId;
      const cfg = LIGHTING_PRESETS[presetId];
      scene.background = new THREE.Color(cfg.fogHex);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(cfg.fogHex);
      }
      keyLight.color.setHex(cfg.keyColor);
      keyLight.intensity = cfg.keyIntensity;
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
      starLight.intensity = cfg.starIntensity;

      const nextSky = createSkyDomeTexture(cfg.skyTop, cfg.skyBottom);
      skyMat.map = nextSky;
      skyMat.needsUpdate = true;
      skyTex.dispose();
      skyTex = nextSky;
    },
    setSnowMode(mode: SnowMode) {
      currentSnowMode = mode;
    },
    setAutoRotate(enabled: boolean) {
      controls.autoRotate = enabled;
    },
    setSantaEnabled(enabled: boolean) {
      santaEnabled = enabled;
    },
    resetCamera() {
      _targetCamPos.copy(defaultCamPos);
      _targetLookAt.copy(defaultLookAt);
      cameraTransitionActive = true;
    },
    updateMemories(memories: MemoryPhoto[]) {
      buildPolaroids(memories);
    },
    setBackdropInteractive(interactive: boolean) {
      if (!backdropMode) return;
      backdropInteractive = interactive;
      controls.enabled = interactive;
      controls.autoRotate = interactive && !isSoftwareGl;
      if (interactive) {
        snowman.group.position.set(4.75, 0, 1.55);
        snowman.group.rotation.y = -0.42;
        _targetCamPos.copy(centerCamPos);
        _targetLookAt.copy(centerLookAt);
      } else {
        snowman.group.position.set(8.15, 0, 1.7);
        snowman.group.rotation.y = -0.58;
        _targetCamPos.copy(backdropCamPos);
        _targetLookAt.copy(backdropLookAt);
      }
      cameraTransitionActive = true;
    },
    triggerSnowmanWave() {
      snowmanHopTimer = 1.0;
    },
    triggerStarBurst() {
      starBurstTimer = 1.0;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      scene.traverse((obj) => {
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
      santaRig.dispose();
      skyTex.dispose();
      moonGlowTex.dispose();
      softDotTex.dispose();
      snowBumpTex.dispose();
      contactTex.dispose();
      glowTexWarm.dispose();
      starHaloTex.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}

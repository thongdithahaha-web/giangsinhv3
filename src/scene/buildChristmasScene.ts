import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  buildNoelxHeroTree,
  buildPineGardenScenery,
  createGiftWrapTexture,
  createRadialGlowTexture as createPineRadialGlow,
  createRoundedBoxGeometry,
} from './buildPineGardenScenery';
import {
  sceneSfx,
  shouldShowSantaSpeech,
  shouldTriggerSantaPassSfx,
} from '../utils/sceneSfx';

export interface ChristmasSceneCallbacks {
  onSelectMemory: (memoryId: string) => void;
  onSelectGift: (letterIndex: number, originX?: number, originY?: number) => void;
  onSelectMailbox?: (originX?: number, originY?: number) => void;
  onOpenSpecialGift?: () => void;
  onSelectDecoyGift?: () => void;
  onClickScrollBanner?: () => void;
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
  replayCelebration?: () => void;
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

export function groundHeightAt(_x: number, _z: number): number {
  return 0;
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

/** Builds the unrolling 3D Christmas scroll banner dropped by Santa Claus */
function buildSantaScrollBanner(clickables: THREE.Object3D[]) {
  const BANNER_W = 6.2;
  const BANNER_H = 2.05;
  const group = new THREE.Group();
  group.visible = false;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 340;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, 340);
    bg.addColorStop(0, '#fffaf0');
    bg.addColorStop(0.5, '#fff3db');
    bg.addColorStop(1, '#ffe5b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 340);

    // Outer crimson & gold double border
    ctx.strokeStyle = '#b4232d';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 988, 304);
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 4;
    ctx.strokeRect(34, 34, 956, 272);

    // Top badge
    const bx = 280;
    const by = 52;
    const bw = 464;
    const bh = 46;
    const br = 23;
    ctx.fillStyle = '#b4232d';
    ctx.beginPath();
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bw - br, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
    ctx.lineTo(bx + bw, by + bh - br);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
    ctx.lineTo(bx + br, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
    ctx.lineTo(bx, by + br);
    ctx.quadraticCurveTo(bx, by, bx + br, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff5d6';
    ctx.font = 'bold 23px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦ THÔNG BÁO TỪ ÔNG GIÀ NOEL ✦', 512, 75);

    // Main message
    ctx.fillStyle = '#5a1e12';
    ctx.font = 'bold 42px "Segoe UI", sans-serif';
    ctx.fillText('Trong số những hộp quà này', 512, 165);
    ctx.fillStyle = '#b4232d';
    ctx.font = 'bold 46px "Segoe UI", sans-serif';
    ctx.fillText('có 1 phần quà đặc biệt ✨', 512, 232);
  }

  const scrollTex = new THREE.CanvasTexture(canvas);
  const scrollGeo = new THREE.PlaneGeometry(BANNER_W, BANNER_H);
  const scrollMat = new THREE.MeshBasicMaterial({
    map: scrollTex,
    side: THREE.DoubleSide,
  });
  const scrollMesh = new THREE.Mesh(scrollGeo, scrollMat);
  scrollMesh.userData = {
    kind: 'scroll-banner',
    hint: 'Tìm 1 phần quà đặc biệt quanh gốc cây thông nhé! ✨',
  };
  group.add(scrollMesh);
  clickables.push(scrollMesh);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3818, roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c542,
    emissive: 0x5c3e00,
    metalness: 0.55,
    roughness: 0.3,
  });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.65 });

  const makeRoller = () => {
    const roller = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, BANNER_W + 0.55, 14), woodMat);
    bar.rotation.z = Math.PI / 2;
    roller.add(bar);
    [-1, 1].forEach((side) => {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), goldMat);
      cap.position.x = side * (BANNER_W / 2 + 0.32);
      roller.add(cap);
    });
    return roller;
  };

  const topRoller = makeRoller();
  topRoller.position.y = BANNER_H / 2;
  group.add(topRoller);

  const bottomRoller = makeRoller();
  bottomRoller.position.y = -BANNER_H / 2;
  group.add(bottomRoller);

  // Red hanging ribbon cord at top center
  [-1, 1].forEach((side) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 6), cordMat);
    cord.position.set(side * 0.62, BANNER_H / 2 + 0.52, 0);
    cord.rotation.z = side * 0.58;
    group.add(cord);
  });

  let wiggleTimer = 0;

  return {
    group,
    triggerWiggle() {
      wiggleTimer = 0.8;
    },
    update(
      state: { visible: boolean; dropProgress: number; unrollProgress: number; position: { x: number; y: number; z: number } },
      camPos: THREE.Vector3,
      elapsed: number,
      delta: number,
    ) {
      group.visible = state.visible;
      if (!state.visible) return;

      if (wiggleTimer > 0) wiggleTimer = Math.max(0, wiggleTimer - delta);
      const bobY = state.dropProgress >= 0.99 ? Math.sin(elapsed * 1.8) * 0.14 : 0;
      group.position.set(state.position.x, state.position.y + bobY, state.position.z);

      const u = Math.max(0.05, state.unrollProgress);
      scrollMesh.scale.set(1, u, 1);
      scrollMesh.position.y = BANNER_H / 2 - (BANNER_H * u) / 2;
      bottomRoller.position.y = BANNER_H / 2 - BANNER_H * u;

      const yaw = Math.atan2(camPos.x - group.position.x, camPos.z - group.position.z);
      const wiggle = wiggleTimer > 0 ? Math.sin(wiggleTimer * Math.PI * 8) * 0.12 * wiggleTimer : 0;
      group.rotation.set(0, yaw, Math.sin(elapsed * 1.3) * 0.02 + wiggle);
    },
    dispose() {
      scrollTex.dispose();
    },
  };
}

/** 3D night-sky fireworks particle engine triggered when opening the special gift box */
function buildFireworksSystem(glowTex: THREE.CanvasTexture) {
  const MAX_PARTICLES = 960;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const life = new Float32Array(MAX_PARTICLES);
  const maxLife = new Float32Array(MAX_PARTICLES);
  const baseColors = Array.from({ length: MAX_PARTICLES }, () => new THREE.Color(0xffffff));
  for (let i = 0; i < MAX_PARTICLES; i++) positions[i * 3 + 1] = -200;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    map: glowTex,
    size: 0.62,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const PALETTE = [0xffd54f, 0xff5263, 0x5ce1ff, 0x7eff96, 0xd48cff, 0xff9ad5];
  let cursor = 0;
  let showRemaining = 0;
  let burstCooldown = 0;

  const spawnBurst = (cx: number, cy: number, cz: number) => {
    const colA = new THREE.Color(PALETTE[(Math.random() * PALETTE.length) | 0]);
    const colB = new THREE.Color(PALETTE[(Math.random() * PALETTE.length) | 0]);
    const count = 88;
    for (let k = 0; k < count; k++) {
      const i = cursor;
      cursor = (cursor + 1) % MAX_PARTICLES;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4.2 + Math.random() * 5.8;
      positions[i * 3] = cx;
      positions[i * 3 + 1] = cy;
      positions[i * 3 + 2] = cz;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed + 1.2;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      const dur = 1.35 + Math.random() * 0.65;
      life[i] = dur;
      maxLife[i] = dur;
      baseColors[i].copy(k % 3 === 0 ? colB : colA);
    }
    sceneSfx.playFireworkBurst(Math.max(-0.85, Math.min(0.85, cx / 12)));
  };

  return {
    points,
    startShow(durationSec = 22) {
      showRemaining = durationSec;
      burstCooldown = 0;
      spawnBurst(-5.5, 14.8, -2.5);
      spawnBurst(5.2, 15.6, -2.0);
    },
    update(delta: number) {
      if (showRemaining > 0) {
        showRemaining = Math.max(0, showRemaining - delta);
        burstCooldown -= delta;
        if (burstCooldown <= 0) {
          burstCooldown = 0.55 + Math.random() * 0.45;
          spawnBurst(
            (Math.random() - 0.5) * 18,
            12.2 + Math.random() * 6.2,
            -5.5 + Math.random() * 6.5,
          );
        }
      }

      let anyActive = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (life[i] <= 0) continue;
        anyActive = true;
        life[i] -= delta;
        if (life[i] <= 0) {
          positions[i * 3 + 1] = -200;
          colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
          continue;
        }
        const drag = Math.pow(0.28, delta);
        velocities[i * 3] *= drag;
        velocities[i * 3 + 1] = velocities[i * 3 + 1] * drag - 3.4 * delta;
        velocities[i * 3 + 2] *= drag;
        positions[i * 3] += velocities[i * 3] * delta;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * delta;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * delta;

        const norm = Math.max(0, life[i] / maxLife[i]);
        const flicker = norm * (0.75 + 0.25 * Math.sin(norm * 28 + i));
        colors[i * 3] = baseColors[i].r * flicker;
        colors[i * 3 + 1] = baseColors[i].g * flicker;
        colors[i * 3 + 2] = baseColors[i].b * flicker;
      }
      if (anyActive || showRemaining > 0) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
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

  const kinds = ['classic', 'plain', 'dots', 'stripe'] as const;
  const wrapKind = kinds[letterIndex % kinds.length];
  const accentColor = new THREE.Color(boxColor).lerp(new THREE.Color(0xffffff), 0.5).getHex();

  const boxMat =
    wrapKind === 'dots' || wrapKind === 'stripe'
      ? new THREE.MeshStandardMaterial({
          map: createGiftWrapTexture(wrapKind, boxColor, accentColor),
          roughness: 0.48,
          emissive: isSantaSpecial ? 0x2a080c : 0x000000,
          emissiveIntensity: isSantaSpecial ? 0.28 : 0,
        })
      : new THREE.MeshStandardMaterial({
          color: boxColor,
          roughness: 0.44,
          metalness: 0.06,
          emissive: isSantaSpecial ? 0x2a080c : 0x000000,
          emissiveIntensity: isSantaSpecial ? 0.28 : 0,
        });

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.34,
    metalness: 0.28,
    emissive: 0x1a1200,
  });

  const bodyH = height * 0.82;
  const bodyGeo = createRoundedBoxGeometry(width, bodyH, depth);
  const body = new THREE.Mesh(bodyGeo, boxMat);
  body.position.y = bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  meshes.push(body);

  // Warm interior liner
  const liner = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.88, depth * 0.88),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, side: THREE.DoubleSide }),
  );
  liner.rotation.x = -Math.PI / 2;
  liner.position.y = bodyH + 0.004;
  group.add(liner);

  // Crossed rounded ribbons around body
  const ribW = Math.min(width, depth) * 0.17;
  const ribbonX = new THREE.Mesh(
    createRoundedBoxGeometry(width * 1.08, bodyH * 1.02, ribW),
    ribbonMat,
  );
  ribbonX.position.y = bodyH / 2;
  group.add(ribbonX);
  meshes.push(ribbonX);

  const ribbonZ = new THREE.Mesh(
    createRoundedBoxGeometry(ribW, bodyH * 1.02, depth * 1.08),
    ribbonMat,
  );
  ribbonZ.position.y = bodyH / 2;
  group.add(ribbonZ);
  meshes.push(ribbonZ);

  // Front cream gift tag (from noelx.html)
  const tag = new THREE.Mesh(
    createRoundedBoxGeometry(width * 0.22, height * 0.16, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.75 }),
  );
  tag.position.set(width * 0.3, height * 0.5, depth * 0.545);
  tag.rotation.z = 0.15;
  group.add(tag);
  meshes.push(tag);

  // Back-hinged rounded lid
  const lidH = height * 0.18;
  const lidW = width * 1.08;
  const lidD = depth * 1.08;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, bodyH, -lidD * 0.5);
  group.add(lidPivot);

  const lidMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.4,
    metalness: 0.05,
  });
  const lid = new THREE.Mesh(createRoundedBoxGeometry(lidW, lidH, lidD), lidMat);
  lid.position.set(0, lidH * 0.45, lidD * 0.5);
  lid.castShadow = true;
  lid.receiveShadow = true;
  lidPivot.add(lid);
  meshes.push(lid);

  const lidRibX = new THREE.Mesh(
    createRoundedBoxGeometry(lidW * 1.02, lidH * 1.06, ribW),
    ribbonMat,
  );
  lidRibX.position.set(0, lidH * 0.46, lidD * 0.5);
  lidPivot.add(lidRibX);
  meshes.push(lidRibX);

  const lidRibZ = new THREE.Mesh(
    createRoundedBoxGeometry(ribW, lidH * 1.06, lidD * 1.02),
    ribbonMat,
  );
  lidRibZ.position.set(0, lidH * 0.46, lidD * 0.5);
  lidPivot.add(lidRibZ);
  meshes.push(lidRibZ);

  const bowGeo = new THREE.TorusGeometry(ribW * 0.85, ribW * 0.24, 8, 16);
  const bowL = new THREE.Mesh(bowGeo, ribbonMat);
  bowL.position.set(-ribW * 0.58, lidH * 1.15, lidD * 0.5);
  bowL.rotation.set(0.25, 0.3, Math.PI / 5);
  lidPivot.add(bowL);
  meshes.push(bowL);

  const bowR = new THREE.Mesh(bowGeo, ribbonMat);
  bowR.position.set(ribW * 0.58, lidH * 1.15, lidD * 0.5);
  bowR.rotation.set(0.25, -0.3, -Math.PI / 5);
  lidPivot.add(bowR);
  meshes.push(bowR);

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
  scene.background = new THREE.Color(0x050b1e);
  scene.fog = new THREE.Fog(0x050b1e, 40, 100);

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 300);
  const centerCamPos = new THREE.Vector3(0, 3.5, 32);
  const centerLookAt = new THREE.Vector3(0, 6.6, 0);
  const backdropCamPos = new THREE.Vector3(4.15, 4.55, 32);
  const backdropLookAt = new THREE.Vector3(4.15, 6.6, 0);
  const defaultCamPos = backdropMode ? backdropCamPos.clone() : centerCamPos.clone();
  const defaultLookAt = backdropMode ? backdropLookAt.clone() : centerLookAt.clone();
  let backdropInteractive = false;
  camera.position.copy(defaultCamPos);

  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = false;

  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  // Match noelx.html directly: no RoomEnvironment wash-out so greens, gold & cabin wood stay rich & saturated
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // OrbitControls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(defaultLookAt);
  controls.enabled = !backdropMode;
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 12;
  controls.maxDistance = 50;
  controls.minPolarAngle = Math.PI * 0.16;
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

  // --- Periodic Storybook 3D Santa Claus & 4 Galloping Reindeer Sleigh across Night Sky ---
  const santaRig = buildSantaSleighRig();
  const forcedSantaProgress = readOptionalSantaProgress();
  const forcedSantaPass = readOptionalSantaPass();
  scene.add(santaRig.group);
  scene.add(santaRig.trailPoints);

  // --- Night Starfield (from noelx.html, no sky dome / no moon) ---
  const starCount = 1000;
  const starPositions = new Float32Array(starCount * 3);
  let starSeed = 2512;
  const nextRand = () => {
    starSeed = (starSeed * 1664525 + 1013904223) % 4294967296;
    return starSeed / 4294967296;
  };
  for (let i = 0; i < starCount; i++) {
    const a = nextRand() * 6.283;
    const b = nextRand() * 1.35 + 0.1;
    const r = 140;
    starPositions[i * 3] = Math.cos(a) * Math.cos(b) * r;
    starPositions[i * 3 + 1] = Math.sin(b) * r;
    starPositions[i * 3 + 2] = Math.sin(a) * Math.cos(b) * r;
  }
  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const softDotTex = createRadialGlowTexture('#ffffff');
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.2,
    fog: false,
  });
  const starsPoints = new THREE.Points(starGeom, starMat);
  scene.add(starsPoints);

  // --- Lighting Rig (matched 1:1 to noelx.html r128 values) ---
  const hemiLight = new THREE.HemisphereLight(0x7088cc, 0x1a2040, 0.95);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xb8c8ff, 0.8);
  keyLight.position.set(-10, 20, 15);
  scene.add(keyLight);

  const warmLight = new THREE.PointLight(0xffc27a, 1.5, 24, 1);
  warmLight.position.set(0, 2.5, 4);
  scene.add(warmLight);
  let warmBase = 1.4; // cường độ nền của đèn ấm, do preset cập nhật

  const clickables: THREE.Object3D[] = [];

  // --- Pine Garden Scenery (from noelx.html — completely replaces old scenery) ---
  const snowBumpTex = createSnowBumpTexture();
  const pineGarden = buildPineGardenScenery(clickables);
  scene.add(pineGarden.group);

  // --- Hero 3D Christmas Tree (from noelx.html) ---
  const heroTree = buildNoelxHeroTree(clickables);
  const treeGroup = heroTree.group;
  scene.add(treeGroup);
  const treeRadiusAtY = heroTree.treeRadiusAtY;
  const glowTexWarm = createRadialGlowTexture('#ffe28a');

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

  // --- Santa Unrolling Scroll Banner & 3D Celebration Fireworks ---
  const scrollBannerRig = buildSantaScrollBanner(clickables);
  scene.add(scrollBannerRig.group);
  const fireworks = buildFireworksSystem(glowTexWarm);
  scene.add(fireworks.points);

  // --- 10 Interactive 3D Gift Boxes around the tree (1 special gift triggers penguins + fireworks + 25/12/2026) ---
  const specialSpotIndex = Math.floor(Math.random() * SANTA_DELIVERY_SPOTS.length);
  const giftRigs: AnimatedGiftBoxRig[] = SANTA_DELIVERY_SPOTS.map((spot, spotIdx) => {
    const isSpecial = spotIdx === specialSpotIndex;
    const rig = buildGiftBox(
      spot.w,
      spot.h,
      spot.d,
      spot.boxColor,
      spot.ribbonColor,
      glowTexWarm,
      spot.letterIndex,
      isSpecial,
    );
    rig.santaSpotIndex = spotIdx;
    rig.basePos.set(spot.x, spot.y, spot.z);
    rig.baseRotY = spot.rotY;
    rig.group.position.copy(rig.basePos);
    rig.group.rotation.y = spot.rotY;
    rig.group.visible = true;

    rig.meshes.forEach((mesh) => {
      mesh.userData = {
        kind: 'gift',
        giftRig: rig,
        letterIndex: rig.letterIndex,
        hint: 'Mở hộp quà Giáng sinh 🎁',
      };
      clickables.push(mesh);
    });

    scene.add(rig.group);
    return rig;
  });

  // --- Hide old black-top-hat Snowman so exact noelx.html ushanka snowman & mailbox shine ---
  const snowman = buildSnowman(snowBumpTex);
  snowman.group.visible = false;
  snowman.group.position.set(5.2, 0, 3.0);
  scene.add(snowman.group);

  // --- Falling 3D Snow Particles (1600 flakes across 70x30x70) ---
  const snowCount = 1600;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowOffsets = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (nextRand() - 0.5) * 70;
    snowPos[i * 3 + 1] = nextRand() * 30;
    snowPos[i * 3 + 2] = (nextRand() - 0.5) * 70;
    snowSpeeds[i] = (0.03 + (i % 5) * 0.006) * 60;
    snowOffsets[i] = i;
  }

  const snowDotTex = createPineRadialGlow('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.28,
    map: snowDotTex,
    transparent: true,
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
    } else if (data.kind === 'mailbox') {
      _projVec.set(6.4, 3.0, 1.9);
      _projVec.project(camera);
      const viewW = container.clientWidth || window.innerWidth;
      const viewH = container.clientHeight || window.innerHeight;
      const sx = ((_projVec.x + 1) / 2) * viewW;
      const sy = ((-_projVec.y + 1) / 2) * viewH;
      sceneSfx.playGiftBoxOpen();
      if (callbacksRef.current.onSelectMailbox) {
        callbacksRef.current.onSelectMailbox(sx, sy);
      } else {
        callbacksRef.current.onSelectGift(0, sx, sy);
      }
    } else if (data.kind === 'scroll-banner') {
      scrollBannerRig.triggerWiggle();
      callbacksRef.current.onClickScrollBanner?.();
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

    // Star topper & fairy lights animation
    if (starBurstTimer > 0) {
      starBurstTimer = Math.max(0, starBurstTimer - delta * 1.4);
    }
    const starBoost = 1 + Math.sin(starBurstTimer * Math.PI) * 0.55;
    warmLight.intensity = (warmBase + Math.sin(elapsed * 5) * 0.15) * starBoost;
    heroTree.update(elapsed);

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
        let sx = posAttr.getX(i) + Math.sin(elapsed + snowOffsets[i]) * 0.004 * 60 * delta * speedMult;
        if (sy < 0) {
          sy = 30;
        }
        posAttr.setY(i, sy);
        posAttr.setX(i, sx);
      }
      posAttr.needsUpdate = true;
    }

    pineGarden.update(elapsed, delta);

    // Storybook Santa Claus & 4 Reindeer: waits 2s after scene reveal, then circles high & rains down gifts!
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

    // Update Santa's unrolling scroll banner & 3D fireworks
    scrollBannerRig.update(santaFrame.scrollBanner, camera.position, elapsed, delta);
    fireworks.update(delta);

    // Animate 3D gift boxes: playful shake/rattle -> hinged lid pop -> special penguin dance & fireworks OR decoy hint
    const viewW = container.clientWidth || window.innerWidth;
    const viewH = container.clientHeight || window.innerHeight;
    for (let i = 0; i < giftRigs.length; i++) {
      const rig = giftRigs[i];
      if (!rig.group.visible) continue;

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
          const settleU = (u - 0.60) / 0.40;
          const popBounce = Math.sin(settleU * Math.PI) * 0.12;
          const popScale = 1 + Math.sin(settleU * Math.PI) * 0.08;
          rig.group.position.set(rig.basePos.x, rig.basePos.y + popBounce, rig.basePos.z);
          rig.group.rotation.set(0, rig.baseRotY, 0);
          rig.group.scale.set(popScale, 1 + Math.sin(settleU * Math.PI) * 0.06, popScale);
        }

        if (!rig.lidPoppedThisTap && rig.shakeTimer <= 0.30) {
          rig.lidPoppedThisTap = true;
          rig.opened = true;
          sceneSfx.playGiftBoxOpen();
        }

        if (rig.revealPending && rig.shakeTimer <= 0.02) {
          rig.revealPending = false;
          if (rig.isSantaSpecial) {
            pineGarden.triggerPenguinDance();
            fireworks.startShow();
            callbacksRef.current.onOpenSpecialGift?.();
          } else {
            callbacksRef.current.onSelectDecoyGift?.();
          }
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
      keyLight.color.setHex(cfg.keyColor);
      keyLight.intensity = cfg.keyIntensity;
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
      warmBase = 1.4 + (cfg.starIntensity - 1.5) * 0.25;
      (scene.fog as THREE.Fog).color.setHex(cfg.fogHex);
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
    replayCelebration() {
      pineGarden.triggerPenguinDance();
      fireworks.startShow();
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
      scrollBannerRig.dispose();
      fireworks.dispose();
      pineGarden.dispose();
      heroTree.dispose();
      softDotTex.dispose();
      snowDotTex.dispose();
      snowBumpTex.dispose();
      glowTexWarm.dispose();
      renderer.dispose();
    },
  };
}

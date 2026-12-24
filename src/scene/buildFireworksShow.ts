import * as THREE from 'three';
import { sceneSfx } from '../utils/sceneSfx';

export type FireworkShellKind =
  | 'chrysanthemum'
  | 'ring'
  | 'palm'
  | 'willow'
  | 'crossette'
  | 'crackle'
  | 'strobe';

interface ActiveRocket {
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fullLife: number;
  color: THREE.Color;
  shellKind: FireworkShellKind;
  spread: number;
  spinPhase: number;
  sparkTimer: number;
}

interface ActiveStar {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fullLife: number;
  drag: number;
  gravityScale: number;
  color: THREE.Color;
  secondColor: THREE.Color | null;
  transitionLife: number;
  strobe: boolean;
  strobeFreq: number;
  sparkFreq: number;
  sparkSpeed: number;
  sparkLife: number;
  sparkColor: THREE.Color;
  sparkTimer: number;
  deathEffect: 'none' | 'crossette' | 'crackle';
}

interface ActiveSpark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fullLife: number;
  color: THREE.Color;
}

interface BurstFlashItem {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  baseScale: number;
}

const PALETTE_HEX = [
  0xff0043, // Red
  0x14fc56, // Green
  0x1e7fff, // Blue
  0xe60aff, // Purple
  0xffbf36, // Gold
  0xffffff, // White
] as const;

const COLOR_GOLD = new THREE.Color(0xffbf36);
const COLOR_WHITE = new THREE.Color(0xffffff);

function pickPaletteColor(excludeHex?: number): THREE.Color {
  let chosen = PALETTE_HEX[(Math.random() * PALETTE_HEX.length) | 0];
  if (chosen === 0xffffff && Math.random() < 0.55) {
    chosen = PALETTE_HEX[(Math.random() * (PALETTE_HEX.length - 1)) | 0];
  }
  if (excludeHex !== undefined && chosen === excludeHex) {
    chosen = PALETTE_HEX[(PALETTE_HEX.indexOf(chosen as (typeof PALETTE_HEX)[number]) + 1) % PALETTE_HEX.length];
  }
  return new THREE.Color(chosen);
}

function makePistilColor(shellColor: THREE.Color): THREE.Color {
  const hex = shellColor.getHex();
  if (hex === 0xffffff || hex === 0xffbf36) {
    return pickPaletteColor(hex);
  }
  return Math.random() < 0.5 ? COLOR_GOLD.clone() : COLOR_WHITE.clone();
}

export interface FireworksShowController {
  group: THREE.Group;
  startShow: (durationSec?: number) => void;
  update: (delta: number) => void;
  dispose: () => void;
}

/**
 * 3D multi-shell Fireworks show inspired by Caleb Miller's Fireworks engine:
 * rising sparkling comet rockets, radial burst flashes, motion-streak trails,
 * Chrysanthemum (with pistil + color shift), Ring, Palm, Willow, Crossette, Crackle & Strobe shells.
 */
export function buildFireworksShow(glowTex: THREE.CanvasTexture): FireworksShowController {
  const group = new THREE.Group();

  const MAX_STARS = 1100;
  const MAX_SPARKS = 1400;
  const MAX_STREAK_VERTS = (MAX_STARS + MAX_SPARKS + 32) * 2;
  const MAX_HEAD_POINTS = MAX_STARS + 32;

  const stars: ActiveStar[] = Array.from({ length: MAX_STARS }, () => ({
    active: false,
    x: 0,
    y: -300,
    z: 0,
    prevX: 0,
    prevY: -300,
    prevZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    fullLife: 1,
    drag: 0.98,
    gravityScale: 1,
    color: new THREE.Color(0xffffff),
    secondColor: null,
    transitionLife: 0,
    strobe: false,
    strobeFreq: 0.05,
    sparkFreq: 0,
    sparkSpeed: 0,
    sparkLife: 0,
    sparkColor: new THREE.Color(0xffbf36),
    sparkTimer: 0,
    deathEffect: 'none',
  }));
  let starCursor = 0;

  const sparks: ActiveSpark[] = Array.from({ length: MAX_SPARKS }, () => ({
    active: false,
    x: 0,
    y: -300,
    z: 0,
    prevX: 0,
    prevY: -300,
    prevZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    fullLife: 1,
    color: new THREE.Color(0xffbf36),
  }));
  let sparkCursor = 0;

  const rockets: ActiveRocket[] = [];
  const burstFlashes: BurstFlashItem[] = [];

  // Streak trails (LineSegments) for comet tails, sweeping petals & falling sparks
  const streakPos = new Float32Array(MAX_STREAK_VERTS * 3);
  const streakCol = new Float32Array(MAX_STREAK_VERTS * 3);
  const streakGeo = new THREE.BufferGeometry();
  const streakPosAttr = new THREE.BufferAttribute(streakPos, 3);
  const streakColAttr = new THREE.BufferAttribute(streakCol, 3);
  streakGeo.setAttribute('position', streakPosAttr);
  streakGeo.setAttribute('color', streakColAttr);
  streakGeo.setDrawRange(0, 0);

  const streakMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakLines = new THREE.LineSegments(streakGeo, streakMat);
  streakLines.frustumCulled = false;
  group.add(streakLines);

  // Glowing star heads (Points) so burst tips glow richly against night sky
  const headPos = new Float32Array(MAX_HEAD_POINTS * 3);
  const headCol = new Float32Array(MAX_HEAD_POINTS * 3);
  const headGeo = new THREE.BufferGeometry();
  const headPosAttr = new THREE.BufferAttribute(headPos, 3);
  const headColAttr = new THREE.BufferAttribute(headCol, 3);
  headGeo.setAttribute('position', headPosAttr);
  headGeo.setAttribute('color', headColAttr);
  headGeo.setDrawRange(0, 0);

  const headMat = new THREE.PointsMaterial({
    map: glowTex,
    size: 0.68,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headPoints = new THREE.Points(headGeo, headMat);
  headPoints.frustumCulled = false;
  group.add(headPoints);

  let showRemaining = 0;
  let seqCooldown = 0;
  let seqIndex = 0;
  const scheduledTimeouts: number[] = [];

  const spawnFlash = (x: number, y: number, z: number, scale = 8.5) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe4a0,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale * 0.4);
    group.add(sprite);
    burstFlashes.push({
      sprite,
      life: 0.24,
      maxLife: 0.24,
      baseScale: scale,
    });
  };

  const addStar = (cfg: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    color: THREE.Color;
    drag?: number;
    gravityScale?: number;
    secondColor?: THREE.Color | null;
    transitionLife?: number;
    strobe?: boolean;
    strobeFreq?: number;
    sparkFreq?: number;
    sparkSpeed?: number;
    sparkLife?: number;
    sparkColor?: THREE.Color;
    deathEffect?: 'none' | 'crossette' | 'crackle';
  }) => {
    const s = stars[starCursor];
    starCursor = (starCursor + 1) % MAX_STARS;
    s.active = true;
    s.x = cfg.x;
    s.y = cfg.y;
    s.z = cfg.z;
    s.prevX = cfg.x;
    s.prevY = cfg.y;
    s.prevZ = cfg.z;
    s.vx = cfg.vx;
    s.vy = cfg.vy;
    s.vz = cfg.vz;
    s.life = cfg.life;
    s.fullLife = cfg.life;
    s.drag = cfg.drag ?? 0.22;
    s.gravityScale = cfg.gravityScale ?? 1;
    s.color.copy(cfg.color);
    s.secondColor = cfg.secondColor ? cfg.secondColor.clone() : null;
    s.transitionLife = cfg.transitionLife ?? 0;
    s.strobe = Boolean(cfg.strobe);
    s.strobeFreq = cfg.strobeFreq ?? 0.055;
    s.sparkFreq = cfg.sparkFreq ?? 0;
    s.sparkSpeed = cfg.sparkSpeed ?? 1.2;
    s.sparkLife = cfg.sparkLife ?? 0.45;
    s.sparkColor = cfg.sparkColor ? cfg.sparkColor.clone() : COLOR_GOLD.clone();
    s.sparkTimer = Math.random() * (s.sparkFreq || 0.05);
    s.deathEffect = cfg.deathEffect ?? 'none';
  };

  const addSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    color: THREE.Color,
  ) => {
    const sp = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
    sp.active = true;
    sp.x = x;
    sp.y = y;
    sp.z = z;
    sp.prevX = x;
    sp.prevY = y;
    sp.prevZ = z;
    sp.vx = vx;
    sp.vy = vy;
    sp.vz = vz;
    sp.life = life;
    sp.fullLife = life;
    sp.color.copy(color);
  };

  const burstRocket = (r: ActiveRocket) => {
    const { x, y, z, shellKind, spread } = r;
    const primary = r.color;
    const second = Math.random() < 0.35 ? pickPaletteColor(primary.getHex()) : null;
    const hasPistil = shellKind === 'chrysanthemum' || shellKind === 'ring' || shellKind === 'strobe'
      ? Math.random() < 0.48
      : false;
    const pistilCol = makePistilColor(primary);

    spawnFlash(x, y, z, spread * 1.15);
    sceneSfx.playFireworkBurst(Math.max(-0.85, Math.min(0.85, x / 13)), shellKind);

    if (shellKind === 'ring') {
      const count = 56;
      const tiltX = (Math.random() - 0.5) * 1.1;
      const tiltZ = (Math.random() - 0.5) * 0.9;
      const euler = new THREE.Euler(tiltX, Math.random() * Math.PI, tiltZ);
      const dir = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        dir.set(Math.cos(a), Math.sin(a), 0).applyEuler(euler);
        const spd = spread * (0.94 + Math.random() * 0.12);
        addStar({
          x,
          y,
          z,
          vx: dir.x * spd,
          vy: dir.y * spd + 1.0,
          vz: dir.z * spd,
          life: 1.2 + Math.random() * 0.3,
          color: primary,
          sparkFreq: hasPistil ? 0 : 0.08,
          sparkSpeed: 0.9,
          sparkLife: 0.35,
          sparkColor: COLOR_WHITE,
        });
      }
    } else {
      const count =
        shellKind === 'willow'
          ? 76
          : shellKind === 'palm'
            ? 44
            : shellKind === 'crossette'
              ? 48
              : 108;
      const isTwoTone = shellKind === 'chrysanthemum' && Math.random() < 0.28;
      const toneB = isTwoTone ? pickPaletteColor(primary.getHex()) : null;

      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const dx = Math.sin(phi) * Math.cos(theta);
        const dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta);

        const speedScale =
          shellKind === 'willow'
            ? 0.85 + Math.random() * 0.22
            : shellKind === 'palm'
              ? 0.88 + Math.random() * 0.25
              : 0.78 + Math.random() * 0.32;
        const spd = spread * speedScale;

        const useWillow = shellKind === 'willow';
        const usePalm = shellKind === 'palm';
        const starLife = useWillow
          ? 2.2 + Math.random() * 0.55
          : usePalm
            ? 1.55 + Math.random() * 0.35
            : shellKind === 'crossette'
              ? 0.75 + Math.random() * 0.25
              : shellKind === 'crackle'
                ? 0.85 + Math.random() * 0.25
                : 1.15 + Math.random() * 0.38;

        const starCol = toneB && dx < 0 ? toneB : useWillow ? COLOR_GOLD : primary;

        addStar({
          x,
          y,
          z,
          vx: dx * spd,
          vy: dy * spd + 1.1,
          vz: dz * spd,
          life: starLife,
          color: starCol,
          drag: useWillow ? 0.16 : 0.24,
          gravityScale: useWillow ? 0.85 : 1.0,
          secondColor: shellKind === 'strobe' ? COLOR_WHITE : second,
          transitionLife: second || shellKind === 'strobe' ? starLife * 0.48 : 0,
          strobe: shellKind === 'strobe',
          strobeFreq: 0.045 + Math.random() * 0.02,
          sparkFreq: useWillow
            ? 0.032
            : usePalm
              ? 0.026
              : shellKind === 'chrysanthemum' && Math.random() < 0.4
                ? 0.065
                : 0,
          sparkSpeed: usePalm ? 1.55 : useWillow ? 0.65 : 0.85,
          sparkLife: useWillow ? 0.95 : usePalm ? 0.72 : 0.32,
          sparkColor: useWillow || usePalm ? COLOR_GOLD : COLOR_WHITE,
          deathEffect:
            shellKind === 'crossette'
              ? 'crossette'
              : shellKind === 'crackle'
                ? 'crackle'
                : 'none',
        });
      }
    }

    if (hasPistil) {
      const pCount = 34;
      for (let i = 0; i < pCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = spread * 0.48 * (0.85 + Math.random() * 0.3);
        addStar({
          x,
          y,
          z,
          vx: Math.sin(phi) * Math.cos(theta) * spd,
          vy: Math.cos(phi) * spd + 0.9,
          vz: Math.sin(phi) * Math.sin(theta) * spd,
          life: 0.9 + Math.random() * 0.25,
          color: pistilCol,
          drag: 0.26,
        });
      }
    }
  };

  const SHELL_POOL: FireworkShellKind[] = [
    'chrysanthemum',
    'chrysanthemum',
    'ring',
    'palm',
    'willow',
    'crossette',
    'crackle',
    'strobe',
  ];

  const launchRocket = (
    targetX: number,
    targetY: number,
    targetZ: number,
    forcedKind?: FireworkShellKind,
    spread = 7.4,
  ) => {
    const startX = targetX * 0.75 + (Math.random() - 0.5) * 2.2;
    const startY = 0.8;
    const startZ = targetZ - 1.2;
    const flightTime = 0.65 + Math.random() * 0.25;
    const g = 7.2;
    const vx = (targetX - startX) / flightTime;
    const vz = (targetZ - startZ) / flightTime;
    const vy = (targetY - startY + 0.5 * g * flightTime * flightTime) / flightTime;

    const shellKind = forcedKind ?? SHELL_POOL[(Math.random() * SHELL_POOL.length) | 0];
    const color =
      shellKind === 'crackle'
        ? Math.random() < 0.7
          ? COLOR_GOLD.clone()
          : pickPaletteColor()
        : pickPaletteColor();

    rockets.push({
      x: startX,
      y: startY,
      z: startZ,
      prevX: startX,
      prevY: startY,
      prevZ: startZ,
      vx,
      vy,
      vz,
      life: flightTime,
      fullLife: flightTime,
      color,
      shellKind,
      spread,
      spinPhase: Math.random() * Math.PI * 2,
      sparkTimer: 0,
    });
    sceneSfx.playFireworkLaunch(Math.max(-0.85, Math.min(0.85, targetX / 13)));
  };

  const triggerChoreographedSalvo = () => {
    const pattern = seqIndex % 4;
    seqIndex++;
    if (pattern === 0) {
      // Twin high symmetrical bursts flanking the Christmas tree
      launchRocket(-6.8 + (Math.random() - 0.5) * 2.2, 15.6 + Math.random() * 2.5, -5.5, 'chrysanthemum', 8.2);
      const t = window.setTimeout(() => {
        if (showRemaining <= 0) return;
        launchRocket(6.8 + (Math.random() - 0.5) * 2.2, 16.0 + Math.random() * 2.4, -5.2, 'ring', 7.8);
      }, 180);
      scheduledTimeouts.push(t);
    } else if (pattern === 1) {
      // Triple crown volley (center tall + two low sides)
      launchRocket((Math.random() - 0.5) * 2.4, 18.2 + Math.random() * 1.8, -7.0, 'willow', 8.4);
      const t1 = window.setTimeout(() => {
        if (showRemaining <= 0) return;
        launchRocket(-8.2, 13.6 + Math.random() * 1.6, -4.5, 'crossette', 7.0);
      }, 260);
      const t2 = window.setTimeout(() => {
        if (showRemaining <= 0) return;
        launchRocket(8.2, 13.8 + Math.random() * 1.6, -4.5, 'crackle', 7.2);
      }, 360);
      scheduledTimeouts.push(t1, t2);
    } else if (pattern === 2) {
      // Sweeping 5-rocket pyramid barrage across the horizon
      const xs = [-9.5, -4.8, 0, 4.8, 9.5];
      xs.forEach((px, idx) => {
        const t = window.setTimeout(() => {
          if (showRemaining <= 0) return;
          const isCenter = idx === 2;
          launchRocket(
            px,
            isCenter ? 18.4 : 13.5 + (2 - Math.abs(idx - 2)) * 1.5,
            -6.2 - Math.abs(idx - 2) * 0.6,
            isCenter ? 'palm' : 'strobe',
            isCenter ? 8.5 : 6.8,
          );
        }, idx * 140);
        scheduledTimeouts.push(t);
      });
    } else {
      // Golden finale duo
      launchRocket(-4.5 + Math.random() * 2, 16.5, -5.8, 'crackle', 8.0);
      launchRocket(4.5 - Math.random() * 2, 16.8, -5.4, 'chrysanthemum', 8.2);
    }
  };

  return {
    group,
    startShow(durationSec = 22) {
      showRemaining = durationSec;
      seqCooldown = 0;
      seqIndex = 0;
      sceneSfx.playFireworkShowStart(durationSec);
      // Launch immediate opening rocket right above the tree star!
      launchRocket(0, 17.5, -6.5, 'chrysanthemum', 8.6);
      const t = window.setTimeout(() => {
        if (showRemaining > 0) {
          launchRocket(-6.4, 15.2, -5.0, 'ring', 7.6);
          launchRocket(6.4, 15.4, -5.0, 'palm', 7.8);
        }
      }, 280);
      scheduledTimeouts.push(t);
    },
    update(delta: number) {
      if (showRemaining > 0) {
        showRemaining = Math.max(0, showRemaining - delta);
        seqCooldown -= delta;
        if (seqCooldown <= 0) {
          seqCooldown = 1.45 + Math.random() * 0.65;
          triggerChoreographedSalvo();
        }
      }

      // 1. Update burst flashes
      for (let i = burstFlashes.length - 1; i >= 0; i--) {
        const bf = burstFlashes[i];
        bf.life -= delta;
        if (bf.life <= 0) {
          group.remove(bf.sprite);
          (bf.sprite.material as THREE.SpriteMaterial).dispose();
          burstFlashes.splice(i, 1);
          continue;
        }
        const u = 1 - bf.life / bf.maxLife;
        bf.sprite.scale.setScalar(bf.baseScale * (0.45 + u * 1.15));
        (bf.sprite.material as THREE.SpriteMaterial).opacity = (1 - u) * 0.92;
      }

      let streakVerts = 0;
      let headVerts = 0;

      // 2. Update ascending rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.prevX = r.x;
        r.prevY = r.y;
        r.prevZ = r.z;

        r.life -= delta;
        r.spinPhase += delta * 18;
        r.vy -= 7.2 * delta;
        r.x += r.vx * delta + Math.cos(r.spinPhase) * 0.35 * delta;
        r.y += r.vy * delta;
        r.z += r.vz * delta + Math.sin(r.spinPhase) * 0.35 * delta;

        r.sparkTimer -= delta;
        if (r.sparkTimer <= 0) {
          r.sparkTimer = 0.018;
          addSpark(
            r.x,
            r.y,
            r.z,
            (Math.random() - 0.5) * 1.4,
            -1.2 - Math.random() * 1.2,
            (Math.random() - 0.5) * 1.4,
            0.28 + Math.random() * 0.16,
            COLOR_GOLD,
          );
        }

        if (r.life <= 0) {
          rockets.splice(i, 1);
          burstRocket(r);
          continue;
        }

        if (streakVerts + 2 <= MAX_STREAK_VERTS) {
          const base = streakVerts * 3;
          streakPos[base] = r.prevX;
          streakPos[base + 1] = r.prevY;
          streakPos[base + 2] = r.prevZ;
          streakPos[base + 3] = r.x;
          streakPos[base + 4] = r.y;
          streakPos[base + 5] = r.z;
          streakCol[base] = 1.0;
          streakCol[base + 1] = 0.92;
          streakCol[base + 2] = 0.68;
          streakCol[base + 3] = 1.0;
          streakCol[base + 4] = 1.0;
          streakCol[base + 5] = 0.95;
          streakVerts += 2;
        }
        if (headVerts < MAX_HEAD_POINTS) {
          const hb = headVerts * 3;
          headPos[hb] = r.x;
          headPos[hb + 1] = r.y;
          headPos[hb + 2] = r.z;
          headCol[hb] = 1.0;
          headCol[hb + 1] = 0.95;
          headCol[hb + 2] = 0.78;
          headVerts++;
        }
      }

      // 3. Update burst stars
      for (let i = 0; i < MAX_STARS; i++) {
        const s = stars[i];
        if (!s.active) continue;

        s.life -= delta;
        if (s.life <= 0) {
          s.active = false;
          if (s.deathEffect === 'crossette') {
            sceneSfx.playFireworkCrackle(Math.max(-0.85, Math.min(0.85, s.x / 13)));
            const baseAngle = Math.random() * Math.PI * 0.5;
            for (let c = 0; c < 4; c++) {
              const ang = baseAngle + (c * Math.PI) / 2;
              const spd = 2.4 + Math.random() * 1.1;
              addStar({
                x: s.x,
                y: s.y,
                z: s.z,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.8 + 0.5,
                vz: (Math.random() - 0.5) * spd * 0.7,
                life: 0.55 + Math.random() * 0.2,
                color: s.color,
                drag: 0.28,
              });
            }
          } else if (s.deathEffect === 'crackle') {
            sceneSfx.playFireworkCrackle(Math.max(-0.85, Math.min(0.85, s.x / 13)));
            for (let k = 0; k < 12; k++) {
              const th = Math.random() * Math.PI * 2;
              const ph = Math.acos(2 * Math.random() - 1);
              const spd = 1.8 + Math.random() * 2.4;
              addSpark(
                s.x,
                s.y,
                s.z,
                Math.sin(ph) * Math.cos(th) * spd,
                Math.cos(ph) * spd,
                Math.sin(ph) * Math.sin(th) * spd,
                0.24 + Math.random() * 0.16,
                COLOR_GOLD,
              );
            }
          }
          continue;
        }

        s.prevX = s.x;
        s.prevY = s.y;
        s.prevZ = s.z;

        const drag = Math.pow(s.drag, delta);
        s.vx *= drag;
        s.vy = s.vy * drag - 4.2 * s.gravityScale * delta;
        s.vz *= drag;

        s.x += s.vx * delta;
        s.y += s.vy * delta;
        s.z += s.vz * delta;

        if (s.transitionLife > 0 && s.life <= s.transitionLife && s.secondColor) {
          s.color.copy(s.secondColor);
          s.secondColor = null;
        }

        const norm = Math.max(0, s.life / s.fullLife);
        if (s.sparkFreq > 0) {
          s.sparkTimer -= delta;
          if (s.sparkTimer <= 0) {
            s.sparkTimer = s.sparkFreq * (0.75 + (1 - norm) * 1.4);
            addSpark(
              s.x,
              s.y,
              s.z,
              (Math.random() - 0.5) * s.sparkSpeed,
              (Math.random() - 0.5) * s.sparkSpeed - 0.3,
              (Math.random() - 0.5) * s.sparkSpeed,
              s.sparkLife * (0.7 + Math.random() * 0.5),
              s.sparkColor,
            );
          }
        }

        const visible = !s.strobe || s.life > s.transitionLife || Math.floor(s.life / s.strobeFreq) % 3 === 0;
        if (!visible) continue;

        const fade = Math.pow(norm, 0.55);
        // Stretch streak backward slightly along velocity for crisp firework tail look
        const tailX = s.x - s.vx * Math.min(0.055, delta * 2.6);
        const tailY = s.y - s.vy * Math.min(0.055, delta * 2.6);
        const tailZ = s.z - s.vz * Math.min(0.055, delta * 2.6);

        if (streakVerts + 2 <= MAX_STREAK_VERTS) {
          const base = streakVerts * 3;
          streakPos[base] = tailX;
          streakPos[base + 1] = tailY;
          streakPos[base + 2] = tailZ;
          streakPos[base + 3] = s.x;
          streakPos[base + 4] = s.y;
          streakPos[base + 5] = s.z;
          streakCol[base] = s.color.r * fade * 0.55;
          streakCol[base + 1] = s.color.g * fade * 0.55;
          streakCol[base + 2] = s.color.b * fade * 0.55;
          streakCol[base + 3] = s.color.r * fade;
          streakCol[base + 4] = s.color.g * fade;
          streakCol[base + 5] = s.color.b * fade;
          streakVerts += 2;
        }
        if (headVerts < MAX_HEAD_POINTS) {
          const hb = headVerts * 3;
          headPos[hb] = s.x;
          headPos[hb + 1] = s.y;
          headPos[hb + 2] = s.z;
          headCol[hb] = s.color.r * fade;
          headCol[hb + 1] = s.color.g * fade;
          headCol[hb + 2] = s.color.b * fade;
          headVerts++;
        }
      }

      // 4. Update trailing glitter/crackle sparks
      for (let i = 0; i < MAX_SPARKS; i++) {
        const sp = sparks[i];
        if (!sp.active) continue;
        sp.life -= delta;
        if (sp.life <= 0) {
          sp.active = false;
          continue;
        }
        sp.prevX = sp.x;
        sp.prevY = sp.y;
        sp.prevZ = sp.z;

        const drag = Math.pow(0.14, delta);
        sp.vx *= drag;
        sp.vy = sp.vy * drag - 3.6 * delta;
        sp.vz *= drag;
        sp.x += sp.vx * delta;
        sp.y += sp.vy * delta;
        sp.z += sp.vz * delta;

        const fade = Math.max(0, sp.life / sp.fullLife);
        if (streakVerts + 2 <= MAX_STREAK_VERTS) {
          const base = streakVerts * 3;
          streakPos[base] = sp.prevX;
          streakPos[base + 1] = sp.prevY;
          streakPos[base + 2] = sp.prevZ;
          streakPos[base + 3] = sp.x;
          streakPos[base + 4] = sp.y;
          streakPos[base + 5] = sp.z;
          streakCol[base] = sp.color.r * fade * 0.4;
          streakCol[base + 1] = sp.color.g * fade * 0.4;
          streakCol[base + 2] = sp.color.b * fade * 0.4;
          streakCol[base + 3] = sp.color.r * fade;
          streakCol[base + 4] = sp.color.g * fade;
          streakCol[base + 5] = sp.color.b * fade;
          streakVerts += 2;
        }
      }

      streakGeo.setDrawRange(0, streakVerts);
      streakPosAttr.needsUpdate = true;
      streakColAttr.needsUpdate = true;

      headGeo.setDrawRange(0, headVerts);
      headPosAttr.needsUpdate = true;
      headColAttr.needsUpdate = true;
    },
    dispose() {
      scheduledTimeouts.forEach((id) => window.clearTimeout(id));
      scheduledTimeouts.length = 0;
      burstFlashes.forEach((bf) => {
        group.remove(bf.sprite);
        (bf.sprite.material as THREE.SpriteMaterial).dispose();
      });
      burstFlashes.length = 0;
      streakGeo.dispose();
      streakMat.dispose();
      headGeo.dispose();
      headMat.dispose();
    },
  };
}

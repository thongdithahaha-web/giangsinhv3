import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  computePortalBounds,
  evaluateFairyTimeline,
  FAIRY_INTRO_DURATION_MS,
  FAIRY_INTRO_DURATION_SEC,
  type FairyIntroPhase,
  type Point2D,
  type PortalBounds,
} from '../utils/fairyTaleTimeline';
import {
  ChristmasFairySvg,
  EnchantedArchCrownSvg,
  EnchantedGoldenKeySvg,
  StorybookDoorLeaf,
} from './FairyTaleArtwork';
import { collectIntroSfxCues, sceneSfx, type IntroSfxFiredState } from '../utils/sceneSfx';

interface IntroSplashProps {
  onComplete: () => void;
  audioPlaying: boolean;
  onToggleAudio: () => void;
  subtitle?: string;
  durationSec?: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  hue: 'white' | 'gold' | 'amber' | 'ice';
}

interface SnowParticle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
}

const HEADLINE_TEXT = 'MERRY CHRISTMAS';

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
  grad.addColorStop(0, '#fffce3');
  grad.addColorStop(0.45, '#fbd04d');
  grad.addColorStop(1, '#de9414');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.94)';
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function createGlowSprite(
  size: number,
  innerColor: string,
  midColor: string,
  outerColor: string,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (gctx) {
    const half = size / 2;
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.32, midColor);
    grad.addColorStop(1, outerColor);
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

/**
 * Pre-rendered soft feathered vertical volumetric light beam sprite:
 * Smooth Gaussian-like horizontal falloff (0 -> bright warm center -> 0)
 * AND soft longitudinal fade so god-rays look like dreamy golden sunlight, never flat triangles.
 */
function createSoftBeamSprite(width = 128, height = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const gctx = c.getContext('2d');
  if (!gctx) return c;

  // Horizontal feather gradient
  const hGrad = gctx.createLinearGradient(0, 0, width, 0);
  hGrad.addColorStop(0, 'rgba(255, 225, 130, 0)');
  hGrad.addColorStop(0.24, 'rgba(255, 214, 102, 0.16)');
  hGrad.addColorStop(0.5, 'rgba(255, 248, 214, 0.56)');
  hGrad.addColorStop(0.76, 'rgba(255, 214, 102, 0.16)');
  hGrad.addColorStop(1, 'rgba(255, 225, 130, 0)');
  gctx.fillStyle = hGrad;
  gctx.fillRect(0, 0, width, height);

  // Multiply with vertical fade (feathered to 0 at BOTH bottom origin y=height AND top tip y=0
  // so rotated shafts never leave a hard horizontal guillotine edge inside the glowing doorway)
  gctx.globalCompositeOperation = 'destination-in';
  const vGrad = gctx.createLinearGradient(0, height, 0, 0);
  vGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  vGrad.addColorStop(0.14, 'rgba(255, 255, 255, 0.62)');
  vGrad.addColorStop(0.3, 'rgba(255, 255, 255, 0.78)');
  vGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.34)');
  vGrad.addColorStop(0.82, 'rgba(255, 255, 255, 0.08)');
  vGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  gctx.fillStyle = vGrad;
  gctx.fillRect(0, 0, width, height);
  gctx.globalCompositeOperation = 'source-over';
  return c;
}

/**
 * Draws a continuous, liquid-smooth tapered golden comet ribbon with ZERO circular overlap beads.
 */
function drawSmoothCometRibbon(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[],
  maxHalfWidth: number,
  colorStart: string,
  colorMid: string,
  colorHead: string,
) {
  if (pts.length < 2) return;
  const upper: Point2D[] = [];
  const lower: Point2D[] = [];

  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    // Normal vector perpendicular to tangent
    const nx = -dy;
    const ny = dx;

    const ratio = i / (pts.length - 1);
    const halfW = Math.pow(ratio, 1.55) * maxHalfWidth;
    upper.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
    lower.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
  }

  const tail = pts[0];
  const head = pts[pts.length - 1];
  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  grad.addColorStop(0, colorStart);
  grad.addColorStop(0.55, colorMid);
  grad.addColorStop(1, colorHead);

  ctx.beginPath();
  ctx.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < upper.length; i++) {
    ctx.lineTo(upper[i].x, upper[i].y);
  }
  for (let i = lower.length - 1; i >= 0; i--) {
    ctx.lineTo(lower[i].x, lower[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
}

function readOptionalScrubSeconds(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('introTime');
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function IntroSplash({
  onComplete,
  audioPlaying,
  onToggleAudio,
  subtitle = '“Bước vào cánh cửa cổ tích mùa Giáng sinh”',
  durationSec = FAIRY_INTRO_DURATION_SEC,
}: IntroSplashProps) {
  const safeDurationSec = Math.max(2, Math.min(15, Number.isFinite(durationSec) ? durationSec : FAIRY_INTRO_DURATION_SEC));
  const timeScale = FAIRY_INTRO_DURATION_SEC / safeDurationSec;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const portalStageRef = useRef<HTMLDivElement | null>(null);
  const leftDoorRef = useRef<HTMLDivElement | null>(null);
  const rightDoorRef = useRef<HTMLDivElement | null>(null);
  const seamLightRef = useRef<HTMLDivElement | null>(null);
  const innerWorldRef = useRef<HTMLDivElement | null>(null);
  const fairyRef = useRef<HTMLDivElement | null>(null);
  const fairyWingRef = useRef<SVGGElement | null>(null);
  const fairyWandRef = useRef<SVGGElement | null>(null);
  const keyRef = useRef<HTMLDivElement | null>(null);
  const titleWrapRef = useRef<HTMLDivElement | null>(null);
  const lightWashRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<FairyIntroPhase>('title');
  const [titleRevealed, setTitleRevealed] = useState(false);
  const [portalBounds, setPortalBounds] = useState<PortalBounds>(() =>
    computePortalBounds(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900,
    ),
  );

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scrubSec = readOptionalScrubSeconds();
    const dpr = 1;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      setPortalBounds(computePortalBounds(width, height));
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    // Pre-rendered offscreen sprites (zero per-frame radial gradient allocation)
    const sparkSprites: Record<Spark['hue'], HTMLCanvasElement> = {
      white: createGlowSprite(24, 'rgba(255,253,242,1)', 'rgba(255,244,195,0.55)', 'rgba(255,220,110,0)'),
      gold: createGlowSprite(24, 'rgba(255,234,138,1)', 'rgba(255,204,70,0.55)', 'rgba(245,175,45,0)'),
      amber: createGlowSprite(24, 'rgba(255,198,86,1)', 'rgba(245,156,30,0.48)', 'rgba(245,140,20,0)'),
      ice: createGlowSprite(24, 'rgba(232,248,255,1)', 'rgba(155,216,255,0.5)', 'rgba(120,190,255,0)'),
    };
    const starHaloSprite = createGlowSprite(
      200,
      'rgba(255,252,226,0.96)',
      'rgba(255,212,86,0.46)',
      'rgba(245,175,45,0)',
    );
    const portalBloomSprite = createGlowSprite(
      256,
      'rgba(255,252,224,0.88)',
      'rgba(255,205,78,0.38)',
      'rgba(245,170,40,0)',
    );
    const softBeamSprite = createSoftBeamSprite(128, 512);

    const snow: SnowParticle[] = Array.from({ length: 78 }, (_, i) => ({
      x: (((i * 211.7) % 1000) / 1000) * width,
      y: (((i * 389.3) % 1000) / 1000) * height,
      r: 1.0 + (i % 5) * 0.55,
      vy: 0.32 + (i % 6) * 0.14,
      vx: ((i % 5) - 2) * 0.11,
      phase: i * 0.57,
      alpha: 0.25 + (i % 5) * 0.13,
    }));

    const sparks: Spark[] = [];
    const startMs = performance.now();
    let lastMs = startMs;
    let lastPhase: FairyIntroPhase = 'title';
    let titleSet = false;
    let unlockBurstFired = false;
    let treetopBurstFired = false;
    let completed = false;
    let rafId = 0;
    const sfxFired: IntroSfxFiredState = {
      fairyConjure: false,
      keyUnlock: false,
      doorOpen: false,
    };

    const finishIntroOnce = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current();
    };

    // Guaranteed timer safety net so even throttled tabs never stall on the intro
    const fallbackTimer =
      scrubSec === null
        ? window.setTimeout(finishIntroOnce, Math.round(safeDurationSec * 1000) + 180)
        : null;

    const spawnRadialBurst = (cx: number, cy: number, count: number, speedMax: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const speed = 42 + Math.random() * speedMax;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 14,
          r: 1.2 + Math.random() * 2.4,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.72,
          hue: i % 4 === 0 ? 'white' : i % 4 === 1 ? 'gold' : i % 4 === 2 ? 'amber' : 'ice',
        });
      }
    };

    const applyFrameToDomAndCanvas = (elapsedSec: number, dt: number, now: number) => {
      const frame = evaluateFairyTimeline(elapsedSec, width, height);

      if (!titleSet && frame.titleVisible) {
        titleSet = true;
        setTitleRevealed(true);
      }
      if (frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        setPhase(frame.phase);
      }

      // 0. Fire procedural Intro SFX cues once at exact animation milestones
      if (scrubSec === null) {
        const cues = collectIntroSfxCues(
          {
            keyMagicRingAlpha: frame.key.magicRingAlpha,
            keyUnlockFlash: frame.key.unlockFlash,
            doorOpenProgress: frame.door.openProgress,
          },
          sfxFired,
        );
        for (let i = 0; i < cues.length; i++) {
          const cue = cues[i];
          if (cue === 'fairy-conjure') sceneSfx.playFairyConjureKey();
          else if (cue === 'key-unlock') sceneSfx.playKeyUnlockClick();
          else if (cue === 'door-open') sceneSfx.playDoorOpen();
        }
      }

      // 1. Update 3D Storybook Portal, Doors, Blinding Seam & Light Wash via compositor transforms
      if (portalStageRef.current) {
        portalStageRef.current.style.transform = `scale(${frame.door.portalZoom.toFixed(4)})`;
      }
      if (leftDoorRef.current) {
        leftDoorRef.current.style.transform = `rotateY(${frame.door.leftAngleDeg.toFixed(2)}deg)`;
      }
      if (rightDoorRef.current) {
        rightDoorRef.current.style.transform = `rotateY(${frame.door.rightAngleDeg.toFixed(2)}deg)`;
      }
      if (innerWorldRef.current) {
        innerWorldRef.current.style.opacity = frame.door.interiorGlow.toFixed(3);
      }
      if (seamLightRef.current) {
        const seamScaleX = 0.55 + frame.door.seamGlow * 2.1 + frame.door.openProgress * 5.2;
        const seamAlpha = Math.max(0, frame.door.seamGlow * (1 - frame.door.openProgress * 0.55));
        seamLightRef.current.style.opacity = seamAlpha.toFixed(3);
        seamLightRef.current.style.transform = `translateX(-50%) scaleX(${seamScaleX.toFixed(3)})`;
      }
      if (titleWrapRef.current) {
        titleWrapRef.current.style.opacity = frame.titleOpacity.toFixed(3);
      }
      if (lightWashRef.current) {
        lightWashRef.current.style.opacity = frame.door.lightWashOpacity.toFixed(3);
      }

      // 2. Update Animated Christmas Fairy (slightly more prominent storybook scale)
      if (fairyRef.current) {
        const displayScale = frame.fairy.scale * 1.12;
        fairyRef.current.style.opacity = frame.fairy.opacity.toFixed(3);
        fairyRef.current.style.transform = `translate3d(${frame.fairy.x.toFixed(1)}px, ${frame.fairy.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${displayScale.toFixed(3)}) rotate(${frame.fairy.tiltDeg.toFixed(1)}deg)`;
      }
      if (fairyWingRef.current) {
        const wingScaleX = 0.6 + frame.fairy.wingFlap * 0.44;
        fairyWingRef.current.setAttribute('transform', `translate(-6, -12) scale(${wingScaleX.toFixed(3)}, 1)`);
      }
      if (fairyWandRef.current) {
        const wandDeg = (frame.fairy.wandSweepRad * 180) / Math.PI;
        fairyWandRef.current.setAttribute('transform', `translate(22, -6) rotate(${wandDeg.toFixed(1)})`);
      }

      // 3. Update Conjured Golden Key (spawning at wand -> flying -> inserting -> turning 90°)
      if (keyRef.current) {
        keyRef.current.style.opacity = frame.key.visible ? frame.key.opacity.toFixed(3) : '0';
        keyRef.current.style.transform = `translate3d(${frame.key.x.toFixed(1)}px, ${frame.key.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${frame.key.scale.toFixed(3)}) rotate(${frame.key.rotationDeg.toFixed(1)}deg)`;
      }

      // 4. Spawn continuous fairy dust & dramatic milestone bursts
      if (scrubSec === null) {
        if (frame.fairy.visible && sparks.length < 130 && Math.random() < 0.72) {
          sparks.push({
            x: frame.fairy.wandTipX + (Math.random() - 0.5) * 10,
            y: frame.fairy.wandTipY + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 34,
            vy: 8 + Math.random() * 26,
            r: 0.9 + Math.random() * 1.9,
            life: 0,
            maxLife: 0.5 + Math.random() * 0.65,
            hue: Math.random() > 0.35 ? 'gold' : 'white',
          });
        }

        if (!unlockBurstFired && frame.key.unlockFlash > 0.3) {
          unlockBurstFired = true;
          spawnRadialBurst(frame.bounds.keyholeX, frame.bounds.keyholeY, 42, 185);
        }

        if (frame.door.openProgress > 0.08 && frame.door.openProgress < 0.98 && sparks.length < 150) {
          for (let i = 0; i < 2; i++) {
            const spreadY = (Math.random() - 0.5) * frame.bounds.height * 0.85;
            sparks.push({
              x:
                frame.bounds.centerX +
                (Math.random() - 0.5) * frame.bounds.width * 0.45 * frame.door.openProgress,
              y: frame.bounds.centerY + spreadY,
              vx: (Math.random() - 0.5) * 95,
              vy: -14 - Math.random() * 38,
              r: 1.0 + Math.random() * 2.0,
              life: 0,
              maxLife: 0.6 + Math.random() * 0.7,
              hue: i % 2 === 0 ? 'gold' : 'white',
            });
          }
        }

        if (frame.star.visible && frame.phase !== 'enter' && sparks.length < 165) {
          for (let i = 0; i < 3; i++) {
            sparks.push({
              x: frame.star.x + (Math.random() - 0.5) * 12,
              y: frame.star.y + (Math.random() - 0.5) * 12,
              vx: (Math.random() - 0.5) * 52,
              vy: (Math.random() - 0.35) * 44,
              r: 1.0 + Math.random() * 2.1,
              life: 0,
              maxLife: 0.48 + Math.random() * 0.62,
              hue: i === 0 ? 'white' : i === 1 ? 'gold' : 'amber',
            });
          }
        }

        if (!treetopBurstFired && frame.star.treetopBurst > 0.5) {
          treetopBurstFired = true;
          spawnRadialBurst(frame.bounds.treetopX, frame.bounds.treetopY, 44, 195);
        }
      }

      // --- Canvas Drawing ---
      ctx.clearRect(0, 0, width, height);

      // A. Gentle winter snow across the fairy-tale sky
      ctx.fillStyle = '#eaf4ff';
      for (let i = 0; i < snow.length; i++) {
        const s = snow[i];
        if (scrubSec === null) {
          s.y += s.vy * (dt * 60);
          s.x += (s.vx + Math.sin(elapsedSec * 1.1 + s.phase) * 0.25) * (dt * 60);
          if (s.y > height + 8) {
            s.y = -8;
            s.x = (s.x + width) % width;
          }
          if (s.x < -8) s.x = width + 8;
          if (s.x > width + 8) s.x = -8;
        }
        ctx.globalAlpha = s.alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // B. Dreamy, Soft-Feathered Volumetric Golden Sunlight Shafts radiating from the opening portal!
      if (frame.door.lightBeamIntensity > 0.01) {
        const bx = frame.bounds.centerX;
        const by = frame.bounds.centerY + 12;
        const rayPower = frame.door.lightBeamIntensity;
        const beamConfigs = [
          { ang: -0.66, w: 145, len: 0.72, alpha: 0.22 },
          { ang: -0.38, w: 175, len: 0.84, alpha: 0.28 },
          { ang: -0.14, w: 205, len: 0.92, alpha: 0.34 },
          { ang: 0.0, w: 245, len: 0.98, alpha: 0.42 },
          { ang: 0.14, w: 205, len: 0.92, alpha: 0.34 },
          { ang: 0.38, w: 175, len: 0.84, alpha: 0.28 },
          { ang: 0.66, w: 145, len: 0.72, alpha: 0.22 },
        ];
        const baseLen = Math.max(width, height) * (0.44 + frame.door.openProgress * 0.44);

        for (let i = 0; i < beamConfigs.length; i++) {
          const b = beamConfigs[i];
          const spreadAng = b.ang * (0.42 + frame.door.openProgress * 0.92);
          const beamW = b.w * (0.55 + frame.door.openProgress * 0.78);
          const beamH = baseLen * b.len;
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(spreadAng);
          ctx.globalAlpha = Math.min(1, b.alpha * rayPower);
          ctx.drawImage(softBeamSprite, -beamW / 2, -beamH * 0.86, beamW, beamH);
          ctx.restore();
        }

        // Lush radial golden atmospheric bloom pouring out from inside the portal
        const bloomR = (160 + frame.door.openProgress * 280) * (0.9 + rayPower * 0.2);
        ctx.globalAlpha = Math.min(1, rayPower * 0.86);
        ctx.drawImage(portalBloomSprite, bx - bloomR, by - bloomR, bloomR * 2, bloomR * 2);
        ctx.globalAlpha = 1;
      }

      // C. Spinning Golden Fairy Magic Circle while conjuring the key at wand tip
      if (frame.key.magicRingAlpha > 0.02) {
        const rx = frame.key.x;
        const ry = frame.key.y;
        const r = frame.key.magicRingRadius;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(elapsedSec * 2.8);
        ctx.strokeStyle = `rgba(255, 236, 152, ${frame.key.magicRingAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const px = Math.cos(a) * r * 0.94;
          const py = Math.sin(a) * r * 0.94;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(255, 212, 92, ${(frame.key.magicRingAlpha * 0.7).toFixed(3)})`;
        ctx.stroke();
        ctx.restore();
      }

      // D. Expanding Golden Unlock Shockwave Ring at Keyhole when Key turns 90°!
      if (frame.key.unlockFlash > 0.02) {
        const kx = frame.bounds.keyholeX;
        const ky = frame.bounds.keyholeY;
        const ringExpand = 1 - frame.key.unlockFlash;
        const ringR = 16 + ringExpand * 145;
        ctx.strokeStyle = `rgba(255, 245, 195, ${(frame.key.unlockFlash * 0.95).toFixed(3)})`;
        ctx.lineWidth = 3.2 * frame.key.unlockFlash;
        ctx.beginPath();
        ctx.arc(kx, ky, ringR, 0, Math.PI * 2);
        ctx.stroke();

        const flashR = 72 + frame.key.unlockFlash * 98;
        ctx.globalAlpha = frame.key.unlockFlash;
        ctx.drawImage(starHaloSprite, kx - flashR, ky - flashR, flashR * 2, flashR * 2);
        ctx.globalAlpha = 1;
      }

      // E. Liquid-smooth Tapered Golden Comet Ribbon (zero circular overlap beads!)
      if (frame.star.visible && frame.star.ribbon.length >= 2) {
        drawSmoothCometRibbon(
          ctx,
          frame.star.ribbon,
          15,
          'rgba(255, 194, 62, 0)',
          'rgba(255, 210, 88, 0.36)',
          'rgba(255, 244, 190, 0.72)',
        );
        drawSmoothCometRibbon(
          ctx,
          frame.star.ribbon,
          5.2,
          'rgba(255, 246, 200, 0)',
          'rgba(255, 248, 215, 0.65)',
          'rgba(255, 255, 245, 0.96)',
        );
      }

      // F. Update & blit golden stardust particle sprites
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.vx *= Math.pow(0.32, dt);
        sp.vy = sp.vy * Math.pow(0.45, dt) + 20 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;

        const p = sp.life / sp.maxLife;
        const twinkle = 0.72 + 0.28 * Math.sin(now * 0.025 + i);
        const alpha = (1 - p) * (1 - p) * twinkle;
        const drawR = sp.r * 3.4;

        ctx.globalAlpha = alpha;
        ctx.drawImage(sparkSprites[sp.hue], sp.x - drawR, sp.y - drawR, drawR * 2, drawR * 2);
      }
      ctx.globalAlpha = 1;

      // G. Radiant Golden Christmas Star (halo + 4-point optical diffraction rays + 5-point golden star)
      if (frame.star.visible) {
        const sx = frame.star.x;
        const sy = frame.star.y;
        const breath = 1 + Math.sin(elapsedSec * 3.6) * 0.07;
        const haloR = (68 + frame.star.glowIntensity * 48 + frame.star.treetopBurst * 74) * breath;

        ctx.globalAlpha = Math.min(1, 0.8 + frame.star.treetopBurst * 0.2);
        ctx.drawImage(starHaloSprite, sx - haloR, sy - haloR, haloR * 2, haloR * 2);
        ctx.globalAlpha = 1;

        const rayLen = (36 + frame.star.glowIntensity * 38 + frame.star.treetopBurst * 78) * breath;
        const rayAlpha = Math.min(1, 0.42 + frame.star.glowIntensity * 0.32 + frame.star.treetopBurst * 0.4);
        const drawRay = (dx: number, dy: number, widthPx: number) => {
          const rg = ctx.createLinearGradient(
            sx - dx * rayLen,
            sy - dy * rayLen,
            sx + dx * rayLen,
            sy + dy * rayLen,
          );
          rg.addColorStop(0, 'rgba(255, 232, 150, 0)');
          rg.addColorStop(0.5, `rgba(255, 250, 214, ${rayAlpha.toFixed(3)})`);
          rg.addColorStop(1, 'rgba(255, 232, 150, 0)');
          ctx.strokeStyle = rg;
          ctx.lineWidth = widthPx;
          ctx.beginPath();
          ctx.moveTo(sx - dx * rayLen, sy - dy * rayLen);
          ctx.lineTo(sx + dx * rayLen, sy + dy * rayLen);
          ctx.stroke();
        };
        drawRay(1, 0, 2.4);
        drawRay(0, 1, 2.4);
        drawRay(0.707, 0.707, 1.3);
        drawRay(0.707, -0.707, 1.3);
      }

      ctx.restore();

      // Solid sculpted 5-point star drawn cleanly on top of additive glow
      if (frame.star.visible) {
        drawFivePointStar(
          ctx,
          frame.star.x,
          frame.star.y,
          24 * frame.star.scale,
          10.8 * frame.star.scale,
          frame.star.rotationRad,
        );
      }

      if (scrubSec === null && elapsedSec >= FAIRY_INTRO_DURATION_SEC) {
        finishIntroOnce();
      }
    };

    if (scrubSec !== null) {
      applyFrameToDomAndCanvas(scrubSec, 0.016, startMs);
      return () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('orientationchange', resize);
        window.visualViewport?.removeEventListener('resize', resize);
      };
    }

    const renderLoop = (now: number) => {
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;
      const elapsedSec = ((now - startMs) / 1000) * timeScale;
      applyFrameToDomAndCanvas(elapsedSec, dt, now);
      if (!completed) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [timeScale, safeDurationSec]);

  return (
    <main
      data-intro-phase={phase}
      className="relative flex h-full min-h-full w-full flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #173470 0%, #0a1b43 52%, #03091a 100%)',
      }}
    >
      {/* Distant Enchanted Winter Pine Silhouette Horizon */}
      <svg
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[1] h-[24vh] w-full opacity-75"
      >
        <path
          d="M0 240 L0 165 L52 108 L96 158 L152 84 L214 152 L264 114 L322 172 L404 128 L468 182 L560 156 L660 184 L780 184 L890 154 L968 182 L1042 126 L1120 174 L1184 112 L1248 158 L1312 88 L1374 154 L1440 104 L1440 240 Z"
          fill="#06122c"
        />
        <path
          d="M0 240 Q 360 198 720 212 Q 1080 226 1440 198 L1440 240 Z"
          fill="#102552"
          opacity="0.72"
        />
      </svg>

      {/* Top-left speaker toggle */}
      <button
        type="button"
        onClick={onToggleAudio}
        aria-label={audioPlaying ? 'Tắt nhạc Giáng sinh' : 'Bật nhạc Giáng sinh'}
        className="fixed top-5 left-5 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        {audioPlaying ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </button>

      {/* Enchanted Christmas Headline positioned cleanly between Treetop Star & Storybook Archway */}
      <div
        ref={titleWrapRef}
        className="pointer-events-none fixed inset-x-0 z-20 flex flex-col items-center px-12 text-center sm:px-4"
        style={{
          top: `${
            portalBounds.height < 280
              ? Math.max(18, portalBounds.topY - 76)
              : Math.max(106, portalBounds.topY - 140)
          }px`,
          opacity: 0,
        }}
      >
        <h1
          aria-label={HEADLINE_TEXT}
          className={`flex flex-wrap justify-center font-bold tracking-[0.07em] text-[#f9d15c] drop-shadow-[0_4px_24px_rgba(249,209,92,0.58)] ${
            portalBounds.height < 280
              ? 'text-2xl sm:text-3xl'
              : 'text-3xl sm:text-5xl md:text-[3.5rem]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {HEADLINE_TEXT.split('').map((ch, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="inline-block transition-[opacity,transform] duration-700 ease-out"
              style={{
                transitionDelay: titleRevealed ? `${idx * 65}ms` : '0ms',
                opacity: titleRevealed ? 1 : 0,
                transform: titleRevealed
                  ? 'translateY(0px) scale(1)'
                  : 'translateY(14px) scale(0.9)',
                minWidth: ch === ' ' ? '0.32em' : undefined,
              }}
            >
              {ch}
            </span>
          ))}
        </h1>
        <p
          className={`max-w-lg italic tracking-wide text-[#e5efff] drop-shadow-[0_2px_10px_rgba(4,10,28,0.8)] ${
            portalBounds.height < 280 ? 'mt-0.5 text-xs' : 'mt-1.5 text-sm sm:text-base'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {subtitle}
        </p>
      </div>

      {/* 3D Perspective Grand Storybook Fairy-Tale Portal */}
      <div
        ref={portalStageRef}
        className="pointer-events-none fixed z-10 will-change-transform"
        style={{
          left: `${portalBounds.centerX - portalBounds.width / 2}px`,
          top: `${portalBounds.topY}px`,
          width: `${portalBounds.width}px`,
          height: `${portalBounds.height}px`,
          perspective: '1300px',
          transformOrigin: '50% 56%',
        }}
      >
        {/* Glowing Fairy-Tale Christmas Realm revealed BEHIND the opening double doors */}
        <div
          ref={innerWorldRef}
          className="absolute inset-x-[3px] top-[6px] bottom-[2px] overflow-hidden rounded-t-[150px]"
          style={{
            opacity: 0,
            background:
              'radial-gradient(ellipse at 50% 48%, #ffffff 0%, #fff8dc 28%, #ffe28c 62%, #f4bc50 88%, #e6a235 100%)',
            boxShadow: 'inset 0 0 46px rgba(255, 250, 224, 0.95)',
          }}
        >
          {/* Seamless soft golden atmospheric core inside the open doorway */}
          <svg
            viewBox="0 0 220 360"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="innerPortalCore" cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor="rgba(255,255,252,0.98)" />
                <stop offset="42%" stopColor="rgba(255,244,198,0.62)" />
                <stop offset="76%" stopColor="rgba(255,214,116,0.18)" />
                <stop offset="100%" stopColor="rgba(255,200,88,0)" />
              </radialGradient>
              <radialGradient id="innerPortalWarmFloor" cx="50%" cy="88%" r="58%">
                <stop offset="0%" stopColor="rgba(255,248,214,0.42)" />
                <stop offset="65%" stopColor="rgba(255,222,128,0.12)" />
                <stop offset="100%" stopColor="rgba(255,205,96,0)" />
              </radialGradient>
            </defs>
            <ellipse cx="110" cy="166" rx="112" ry="138" fill="url(#innerPortalCore)" />
            <ellipse cx="110" cy="314" rx="110" ry="76" fill="url(#innerPortalWarmFloor)" />
          </svg>
        </div>

        {/* Carved Storybook Stone & Gold Archway sits behind outward-swinging doors */}
        <div className="pointer-events-none absolute inset-0 z-[11]">
          <EnchantedArchCrownSvg />
        </div>

        {/* Blinding Vertical Light Seam (Khe ánh sáng chói lói) down the center crack */}
        <div
          ref={seamLightRef}
          className="pointer-events-none absolute top-[12px] bottom-[6px] left-1/2 z-[15] w-[14px] rounded-full will-change-transform"
          style={{
            opacity: 0,
            transform: 'translateX(-50%) scaleX(0.55)',
            background:
              'linear-gradient(90deg, rgba(255,214,96,0) 0%, rgba(255,246,204,0.92) 32%, #ffffff 50%, rgba(255,246,204,0.92) 68%, rgba(255,214,96,0) 100%)',
            boxShadow:
              '0 0 28px 10px rgba(255, 240, 175, 0.9), 0 0 70px 22px rgba(255, 198, 72, 0.65)',
          }}
        />

        {/* 3D Swinging Left & Right Ornate Storybook Doors */}
        <div
          className="relative z-[14] flex h-full w-full"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div
            ref={leftDoorRef}
            className="h-full w-1/2 will-change-transform"
            style={{
              transformOrigin: 'left center',
              backfaceVisibility: 'visible',
            }}
          >
            <StorybookDoorLeaf side="left" />
          </div>

          <div
            ref={rightDoorRef}
            className="h-full w-1/2 will-change-transform"
            style={{
              transformOrigin: 'right center',
              backfaceVisibility: 'visible',
            }}
          >
            <StorybookDoorLeaf side="right" />
          </div>
        </div>
      </div>

      {/* Animated Christmas Fairy (Cô Tiên Nữ với cây đũa phép) */}
      <div
        ref={fairyRef}
        className="pointer-events-none fixed top-0 left-0 z-[26] will-change-transform"
        style={{ opacity: 0 }}
      >
        <ChristmasFairySvg wingGroupRef={fairyWingRef} wandGroupRef={fairyWandRef} />
      </div>

      {/* Conjured Enchanted Golden Key (Chìa khóa vàng cắm vào mở cửa) */}
      <div
        ref={keyRef}
        className="pointer-events-none fixed top-0 left-0 z-[27] will-change-transform"
        style={{ opacity: 0 }}
      >
        <EnchantedGoldenKeySvg />
      </div>

      {/* High-Speed 60FPS Magical VFX Canvas (Snow, Soft Feathered Sunlight Beams, Stardust, Radiant Star) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[28] h-full w-full"
      />

      {/* Deep Pitch-Black Eclipse Transition as viewer steps into the fairy-tale night */}
      <div
        ref={lightWashRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[35]"
        style={{
          opacity: 0,
          backgroundColor: '#000000',
        }}
      />
    </main>
  );
}

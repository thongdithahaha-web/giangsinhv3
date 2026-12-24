import { useEffect, useRef, useState } from 'react';
import {
  AWAKENING_DURATION_MS,
  AWAKENING_DURATION_SEC,
  createAwakeningWispSpecs,
  createBurstParticleSpecs,
  evaluateAwakeningFrame,
  type AwakeningPhase,
  type BurstParticlePalette,
  type OrbitTrailPoint,
} from '../utils/starlightAwakening';
import {
  collectAwakeningSfxCues,
  sceneSfx,
  type AwakeningSfxState,
} from '../utils/sceneSfx';

interface StarlightAwakeningOverlayProps {
  onComplete: () => void;
  scrubSeconds?: number | null;
  durationSec?: number;
}

const PALETTE_COLORS: Record<
  BurstParticlePalette,
  { fill: string; highlight: string; glow: string }
> = {
  gold: { fill: '#ffd764', highlight: '#fff6cf', glow: 'rgba(255, 215, 100, 0.85)' },
  white: { fill: '#ffffff', highlight: '#fff9e6', glow: 'rgba(255, 250, 232, 0.9)' },
  ruby: { fill: '#ff5268', highlight: '#ffc2cb', glow: 'rgba(255, 92, 118, 0.78)' },
  emerald: { fill: '#45e5a3', highlight: '#c9ffe8', glow: 'rgba(72, 230, 165, 0.78)' },
  ice: { fill: '#8ce2ff', highlight: '#e6f9ff', glow: 'rgba(140, 226, 255, 0.82)' },
};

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
    grad.addColorStop(0.24, midColor);
    grad.addColorStop(0.54, outerColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

/** Draws a single smooth, continuous tapered fairy-gold comet ribbon (zero overlapping circular beads) */
function drawSmoothOrbitRibbon(
  ctx: CanvasRenderingContext2D,
  trail: readonly OrbitTrailPoint[],
) {
  if (trail.length < 3) return;

  const leftSide: Array<{ x: number; y: number }> = [];
  const rightSide: Array<{ x: number; y: number }> = [];
  const maxHalfWidth = 10.5;

  for (let i = 0; i < trail.length; i++) {
    const curr = trail[i];
    const prev = trail[Math.max(0, i - 1)];
    const next = trail[Math.min(trail.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const halfW = maxHalfWidth * Math.pow(curr.weight, 1.55);

    leftSide.push({ x: curr.x + nx * halfW, y: curr.y + ny * halfW });
    rightSide.push({ x: curr.x - nx * halfW, y: curr.y - ny * halfW });
  }

  const tail = trail[0];
  const head = trail[trail.length - 1];
  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  grad.addColorStop(0, 'rgba(255, 200, 75, 0)');
  grad.addColorStop(0.45, 'rgba(255, 224, 120, 0.34)');
  grad.addColorStop(0.85, 'rgba(255, 244, 188, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 240, 0.94)');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(leftSide[0].x, leftSide[0].y);
  for (let i = 1; i < leftSide.length; i++) {
    ctx.lineTo(leftSide[i].x, leftSide[i].y);
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    ctx.lineTo(rightSide[i].x, rightSide[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Thin crisp white-gold filament running along the spine of the ribbon
  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);
  for (let i = 1; i < trail.length; i++) {
    ctx.lineTo(trail[i].x, trail[i].y);
  }
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  fill: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.28;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  scaleX: number,
  scaleY: number,
  rotation: number,
  alpha: number,
  hotBoost: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.scale(scaleX, scaleY);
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
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.38 + hotBoost * 0.25, '#ffec99');
  grad.addColorStop(1, hotBoost > 0.5 ? '#ffc845' : '#e89d1b');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 253, 236, 0.96)';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

export function StarlightAwakeningOverlay({
  onComplete,
  scrubSeconds = null,
  durationSec = AWAKENING_DURATION_SEC,
}: StarlightAwakeningOverlayProps) {
  const safeDurationSec = Math.max(3, Math.min(25, Number.isFinite(durationSec) ? durationSec : AWAKENING_DURATION_SEC));
  const timeScale = AWAKENING_DURATION_SEC / safeDurationSec;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<AwakeningPhase>('pitch-dark');
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = 1;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    const wispSprites = {
      white: createGlowSprite(32, 'rgba(255,255,248,1)', 'rgba(255,244,200,0.58)', 'rgba(255,220,120,0)'),
      gold: createGlowSprite(32, 'rgba(255,238,148,1)', 'rgba(255,204,72,0.55)', 'rgba(245,170,40,0)'),
      amber: createGlowSprite(32, 'rgba(255,208,96,1)', 'rgba(245,156,36,0.52)', 'rgba(240,130,20,0)'),
      ice: createGlowSprite(32, 'rgba(232,249,255,1)', 'rgba(155,218,255,0.52)', 'rgba(110,185,255,0)'),
    };
    const starHaloSprite = createGlowSprite(
      280,
      'rgba(255,254,238,0.92)',
      'rgba(255,218,96,0.34)',
      'rgba(245,175,45,0.06)',
    );

    const wispSpecs = createAwakeningWispSpecs(68);
    const burstSpecs = createBurstParticleSpecs(96);
    const startMs = performance.now();
    let lastPhase: AwakeningPhase = 'pitch-dark';
    let completed = false;
    let rafId = 0;
    const sfxState: AwakeningSfxState = {
      lastSparkleBucket: -1,
      autographTriggered: false,
      lastShakeBucket: -1,
      burstTriggered: false,
    };

    const finishOnce = () => {
      if (completed) return;
      completed = true;
      onCompleteRef.current();
    };

    const fallbackTimer =
      scrubSeconds === null
        ? window.setTimeout(finishOnce, Math.round(safeDurationSec * 1000) + 250)
        : null;

    const drawFrame = (elapsedSec: number) => {
      const frame = evaluateAwakeningFrame(elapsedSec, width, height, wispSpecs, burstSpecs);
      if (frame.phase !== lastPhase) {
        lastPhase = frame.phase;
        setPhase(frame.phase);
      }

      if (scrubSeconds === null) {
        const cues = collectAwakeningSfxCues(
          {
            phase: frame.phase,
            signatureProgress: frame.signatureProgress,
            shakeIntensity: frame.shakeIntensity,
            elapsedSec,
          },
          sfxState,
        );
        for (let i = 0; i < cues.length; i++) {
          const cue = cues[i];
          if (cue === 'signature-sparkle') sceneSfx.playSignatureSparkle(frame.signatureProgress);
          else if (cue === 'autograph-sweep') sceneSfx.playAutographSweep();
          else if (cue === 'star-shake') sceneSfx.playStarShakeTick();
          else if (cue === 'star-burst') sceneSfx.playStarBurst();
        }
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Pitch-black velvet darkness layer covering the 3D Christmas Tree beneath
      if (frame.darknessAlpha > 0.004) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(0, 0, 0, ${frame.darknessAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);

        // 2. Radial POP punch-through from burst center when the star explodes like a gift box!
        if (frame.revealRadius > 2) {
          ctx.globalCompositeOperation = 'destination-out';
          const eraseGrad = ctx.createRadialGradient(
            frame.centerX,
            frame.centerY,
            Math.max(0, frame.revealRadius * 0.34),
            frame.centerX,
            frame.centerY,
            frame.revealRadius,
          );
          eraseGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
          eraseGrad.addColorStop(0.74, 'rgba(0, 0, 0, 0.96)');
          eraseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = eraseGrad;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
      }

      // 3. Additive magical lighting: converging wisps, orbiting ribbon, shake rings & burst shockwave
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Crisp golden shockwave ring + celebratory burst flash on gift-box POP
      if (frame.revealRingAlpha > 0.01 && frame.revealRadius > 8) {
        const ringR = frame.revealRadius * 0.9;
        const rimGrad = ctx.createRadialGradient(
          frame.centerX,
          frame.centerY,
          Math.max(0, ringR - 75),
          frame.centerX,
          frame.centerY,
          ringR + 40,
        );
        rimGrad.addColorStop(0, 'rgba(255, 224, 125, 0)');
        rimGrad.addColorStop(0.6, `rgba(255, 228, 138, ${(frame.revealRingAlpha * 0.42).toFixed(3)})`);
        rimGrad.addColorStop(0.8, `rgba(255, 252, 228, ${(frame.revealRingAlpha * 0.65).toFixed(3)})`);
        rimGrad.addColorStop(1, 'rgba(255, 210, 95, 0)');
        ctx.fillStyle = rimGrad;
        ctx.fillRect(0, 0, width, height);

        // Crisp glowing ring stroke right on the pop wave-front
        ctx.strokeStyle = `rgba(255, 246, 202, ${(frame.revealRingAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(frame.centerX, frame.centerY, ringR * 0.92, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (frame.burstFlashAlpha > 0.01) {
        const flashR = Math.min(width, height) * 0.56;
        const flashGrad = ctx.createRadialGradient(
          frame.centerX,
          frame.centerY,
          0,
          frame.centerX,
          frame.centerY,
          flashR,
        );
        flashGrad.addColorStop(0, `rgba(255, 254, 242, ${frame.burstFlashAlpha.toFixed(3)})`);
        flashGrad.addColorStop(0.42, `rgba(255, 228, 128, ${(frame.burstFlashAlpha * 0.55).toFixed(3)})`);
        flashGrad.addColorStop(1, 'rgba(255, 200, 80, 0)');
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Converging fairy-tale light wisps streaming from every corner
      ctx.lineCap = 'round';
      for (let i = 0; i < frame.wisps.length; i++) {
        const w = frame.wisps[i];
        if (w.alpha <= 0.01) continue;

        const tailGrad = ctx.createLinearGradient(w.prevX, w.prevY, w.x, w.y);
        tailGrad.addColorStop(0, 'rgba(255, 222, 118, 0)');
        tailGrad.addColorStop(1, `rgba(255, 246, 205, ${(w.alpha * 0.72).toFixed(3)})`);
        ctx.strokeStyle = tailGrad;
        ctx.lineWidth = Math.max(1.2, w.radius * 1.55);
        ctx.beginPath();
        ctx.moveTo(w.prevX, w.prevY);
        ctx.lineTo(w.x, w.y);
        ctx.stroke();

        const drawR = w.radius * 5.2;
        ctx.globalAlpha = w.alpha;
        ctx.drawImage(wispSprites[w.hue], w.x - drawR, w.y - drawR, drawR * 2, drawR * 2);
      }
      ctx.globalAlpha = 1;

      // Glowing multi-stroke "Lê Kim Lâm" (top) + stylish slanted "Lam" autograph (bottom-right) -> dissolves into fairy dust!
      if (frame.signatureAlpha > 0.01 && frame.signatureProgress > 0.002) {
        const dissolve = frame.signatureDissolve;
        const liftY = -dissolve * 14;
        const layers: Array<{ widthMul: number; color: string }> = [
          {
            widthMul: 2.85 + dissolve * 1.3,
            color: `rgba(255, 194, 58, ${(frame.signatureAlpha * 0.24).toFixed(3)})`,
          },
          {
            widthMul: 1.36,
            color: `rgba(255, 226, 122, ${(frame.signatureAlpha * 0.72).toFixed(3)})`,
          },
          {
            widthMul: 0.56,
            color: `rgba(255, 252, 238, ${(frame.signatureAlpha * 0.96).toFixed(3)})`,
          },
        ];

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let sIdx = 0; sIdx < frame.signatureStrokes.length; sIdx++) {
          const stroke = frame.signatureStrokes[sIdx];
          if (frame.signatureProgress <= stroke.startU) continue;
          const localU =
            stroke.endU > stroke.startU
              ? Math.min(1, (frame.signatureProgress - stroke.startU) / (stroke.endU - stroke.startU))
              : 1;
          const pts = stroke.points;
          if (pts.length < 2) continue;

          const maxFloat = localU * (pts.length - 1);
          const lastIdx = Math.min(pts.length - 1, Math.floor(maxFloat));
          const frac = maxFloat - lastIdx;
          // Give the bottom-right "Lam" autograph slightly bolder expressive ink weight
          const roleWeight = stroke.role === 'autograph' ? 1.14 : 0.94;

          const endPt =
            lastIdx < pts.length - 1 && frac > 0.001
              ? {
                  x: pts[lastIdx].x + (pts[lastIdx + 1].x - pts[lastIdx].x) * frac,
                  y: pts[lastIdx].y + (pts[lastIdx + 1].y - pts[lastIdx].y) * frac,
                  pressure:
                    pts[lastIdx].pressure + (pts[lastIdx + 1].pressure - pts[lastIdx].pressure) * frac,
                }
              : null;

          if (lastIdx >= 1 || endPt) {
            for (const layer of layers) {
              ctx.strokeStyle = layer.color;
              const step = 2;
              for (let i = 0; i < lastIdx; i += step) {
                const segEnd = Math.min(lastIdx, i + step);
                const midP = (pts[i].pressure + pts[segEnd].pressure) * 0.5;
                ctx.lineWidth = Math.max(
                  0.8,
                  frame.signatureStrokeWidth * roleWeight * midP * layer.widthMul,
                );
                ctx.beginPath();
                ctx.moveTo(pts[i].x, pts[i].y + liftY);
                for (let j = i + 1; j <= segEnd; j++) {
                  ctx.lineTo(pts[j].x, pts[j].y + liftY);
                }
                ctx.stroke();
              }
              if (endPt) {
                ctx.lineWidth = Math.max(
                  0.8,
                  frame.signatureStrokeWidth * roleWeight * endPt.pressure * layer.widthMul,
                );
                ctx.beginPath();
                ctx.moveTo(pts[lastIdx].x, pts[lastIdx].y + liftY);
                ctx.lineTo(endPt.x, endPt.y + liftY);
                ctx.stroke();
              }
            }
          }

          // Twinkling fairy-dust motes shimmering along each stroke (and lifting upward as they dissolve)
          const dustStep = stroke.role === 'autograph' ? 8 : 11;
          for (let i = 2; i <= lastIdx; i += dustStep) {
            const p = pts[i];
            const seed = sIdx * 13.7 + i * 1.73;
            const boost = stroke.isFlourish ? 1.25 : 1;
            const driftX = Math.sin(seed + elapsedSec * 2.4) * (2.5 + dissolve * 24);
            const driftY = liftY - dissolve * (12 + ((i * 19 + sIdx * 7) % 34)) + Math.cos(seed * 2) * 2.5;
            const twinkle = 0.45 + 0.55 * Math.sin(elapsedSec * 7.8 + seed);
            const sparkAlpha =
              frame.signatureAlpha * twinkle * (dissolve > 0 ? 1.15 : 0.68) * boost;
            drawFourPointSparkle(
              ctx,
              p.x + driftX,
              p.y + driftY,
              (2.3 + ((i + sIdx) % 3) * 1.2) * (1 - dissolve * 0.35),
              elapsedSec * 1.6 + seed,
              (i + sIdx) % 2 === 0 ? '#fff7d6' : '#ffd25a',
              Math.min(1, sparkAlpha),
            );
          }
        }

        ctx.restore();
      }

      // Smooth tapered fairy comet ribbon & twinkling stardust along the star's flight path!
      if (frame.orbitTrail.length >= 3) {
        drawSmoothOrbitRibbon(ctx, frame.orbitTrail);
        for (let i = 2; i < frame.orbitTrail.length - 1; i += 3) {
          const pt = frame.orbitTrail[i];
          const offA = i * 2.3 + elapsedSec * 5;
          const offR = 7 + (i % 3) * 5;
          drawFourPointSparkle(
            ctx,
            pt.x + Math.cos(offA) * offR,
            pt.y + Math.sin(offA) * offR,
            3.5 + pt.weight * 4.5,
            elapsedSec * 2 + i,
            '#fff4c4',
            pt.weight * 0.78,
          );
        }
      }

      // Gift-box shaking anticipation: pulsing pressure rings + crackling motion sparks!
      if (frame.phase === 'shaking') {
        const s = frame.shakeIntensity;
        for (let ring = 0; ring < 2; ring++) {
          const wave = (elapsedSec * 2.6 + ring * 0.5) % 1;
          const r = 34 + wave * (85 + s * 65);
          const alpha = (1 - wave) * (0.28 + s * 0.45);
          ctx.strokeStyle = `rgba(255, 232, 140, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.2 - wave * 1.1;
          ctx.beginPath();
          ctx.arc(frame.starX, frame.starY, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Crisp curved rattle/vibration motion arcs on left & right sides ("lắc lắc rung")
        const arcPulse = 0.55 + Math.abs(Math.sin(elapsedSec * 24)) * 0.45;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          for (let tier = 0; tier < 2; tier++) {
            const arcR = 44 + tier * 15 + s * 16;
            const centerAng = side > 0 ? 0 : Math.PI;
            const span = 0.44 - tier * 0.08;
            ctx.strokeStyle = `rgba(255, 240, 172, ${((0.42 + s * 0.48) * arcPulse * (1 - tier * 0.35)).toFixed(3)})`;
            ctx.lineWidth = 2.6 - tier * 0.8;
            ctx.beginPath();
            ctx.arc(frame.starX, frame.starY, arcR, centerAng - span, centerAng + span);
            ctx.stroke();
          }
        }

        // Playful crackling comic/fairy rattle sparks popping off the vibrating star
        const sparkCount = 10;
        for (let k = 0; k < sparkCount; k++) {
          const angle = (k / sparkCount) * Math.PI * 2 + Math.sin(elapsedSec * 11 + k) * 0.25;
          const pulse = (elapsedSec * 4.2 + k * 0.37) % 1;
          const dist = 36 + pulse * (42 + s * 58);
          const sx = frame.starX + Math.cos(angle) * dist;
          const sy = frame.starY + Math.sin(angle) * dist;
          const sAlpha = (1 - pulse) * (0.45 + s * 0.55);
          drawFourPointSparkle(
            ctx,
            sx,
            sy,
            4 + (1 - pulse) * (5 + s * 4),
            angle,
            k % 2 === 0 ? '#fff6cc' : '#ffcf54',
            sAlpha,
          );
        }
      }

      // Star glowing aura halo
      const coreHaloAlpha = Math.min(1, frame.coreEnergy * 0.5 + frame.starGlow * 0.85);
      if (coreHaloAlpha > 0.01) {
        const breath = 1 + Math.sin(elapsedSec * 6.5) * 0.06;
        const haloR = (46 + frame.coreEnergy * 42 + frame.starGlow * 105) * breath;
        ctx.globalAlpha = coreHaloAlpha;
        ctx.drawImage(
          starHaloSprite,
          frame.starX - haloR,
          frame.starY - haloR,
          haloR * 2,
          haloR * 2,
        );
        ctx.globalAlpha = 1;
      }

      // 8-point optical starlight flares centered on the star
      if (frame.starGlow > 0.04) {
        const rayLen = 42 + frame.starGlow * Math.min(width, height) * 0.16;
        const drawFlare = (dx: number, dy: number, lineW: number, alphaMul: number) => {
          const rg = ctx.createLinearGradient(
            frame.starX - dx * rayLen,
            frame.starY - dy * rayLen,
            frame.starX + dx * rayLen,
            frame.starY + dy * rayLen,
          );
          rg.addColorStop(0, 'rgba(255, 232, 150, 0)');
          rg.addColorStop(0.5, `rgba(255, 252, 224, ${(Math.min(1, frame.starGlow) * alphaMul).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(255, 232, 150, 0)');
          ctx.strokeStyle = rg;
          ctx.lineWidth = lineW;
          ctx.beginPath();
          ctx.moveTo(frame.starX - dx * rayLen, frame.starY - dy * rayLen);
          ctx.lineTo(frame.starX + dx * rayLen, frame.starY + dy * rayLen);
          ctx.stroke();
        };
        drawFlare(1, 0, 2.8, 0.9);
        drawFlare(0, 1, 2.8, 0.9);
        drawFlare(0.707, 0.707, 1.6, 0.62);
        drawFlare(0.707, -0.707, 1.6, 0.62);
      }

      // Glowing burst orb trails inside additive pass
      for (let i = 0; i < frame.burstParticles.length; i++) {
        const p = frame.burstParticles[i];
        if (p.kind !== 'orb' || p.alpha <= 0.01) continue;
        const c = PALETTE_COLORS[p.palette];
        ctx.strokeStyle = c.glow;
        ctx.lineWidth = Math.max(1.4, p.size * 0.95);
        ctx.globalAlpha = p.alpha * 0.85;
        ctx.beginPath();
        ctx.moveTo(p.prevX, p.prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        const orbR = p.size * 4.5;
        ctx.drawImage(
          p.palette === 'white' ? wispSprites.white : wispSprites.gold,
          p.x - orbR,
          p.y - orbR,
          orbR * 2,
          orbR * 2,
        );
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // 4. Crisp festive gift-box confetti ribbons & sparkling burst stars (normal blend so ruby/emerald/gold pop vividly over the 3D scene!)
      for (let i = 0; i < frame.burstParticles.length; i++) {
        const p = frame.burstParticles[i];
        if (p.kind === 'orb' || p.alpha <= 0.01) continue;
        const c = PALETTE_COLORS[p.palette];

        if (p.kind === 'ribbon') {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.scale(1, p.tumbleScaleY);
          ctx.fillStyle = c.fill;
          ctx.fillRect(-p.size * 0.65, -p.size * 0.24, p.size * 1.3, p.size * 0.48);
          ctx.fillStyle = c.highlight;
          ctx.fillRect(-p.size * 0.65, -p.size * 0.24, p.size * 1.3, p.size * 0.14);
          ctx.restore();
        } else {
          drawFourPointSparkle(ctx, p.x, p.y, p.size, p.rotation, c.fill, p.alpha);
        }
      }

      // 5. Solid golden 5-point Star formed from the converging fairy lights (loops, shakes & bursts!)
      if (frame.starAlpha > 0.02) {
        drawFivePointStar(
          ctx,
          frame.starX,
          frame.starY,
          28,
          12.4,
          frame.starScaleX,
          frame.starScaleY,
          frame.starRotation,
          frame.starAlpha,
          frame.shakeIntensity,
        );
      }

      if (scrubSeconds === null && elapsedSec >= AWAKENING_DURATION_SEC) {
        finishOnce();
      }
    };

    if (scrubSeconds !== null) {
      drawFrame(scrubSeconds);
      return () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('orientationchange', resize);
        window.visualViewport?.removeEventListener('resize', resize);
      };
    }

    // Paint pitch-black frame 0 synchronously before first rAF to guarantee zero flash
    drawFrame(0);

    const loop = (now: number) => {
      const elapsedSec = ((now - startMs) / 1000) * timeScale;
      drawFrame(elapsedSec);
      if (!completed) {
        rafId = requestAnimationFrame(loop);
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [scrubSeconds, safeDurationSec, timeScale]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-awakening-phase={phase}
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      style={{
        backgroundColor: phase === 'bursting' ? 'transparent' : '#000000',
      }}
    />
  );
}

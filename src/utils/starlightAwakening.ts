import {
  buildLkimlamSignatureGeometry,
  sampleSignatureNibPosition,
  type Point2D,
  type SignatureStroke,
} from './signaturePath';

export type AwakeningPhase =
  | 'pitch-dark'
  | 'converging'
  | 'writing'
  | 'shaking'
  | 'bursting';

export const AWAKENING_DURATION_MS = 12100;
export const AWAKENING_DURATION_SEC = AWAKENING_DURATION_MS / 1000;

export interface AwakeningWispSpec {
  id: number;
  startNormX: number;
  startNormY: number;
  ctrlOffsetAngle: number;
  ctrlRadiusFactor: number;
  delaySec: number;
  travelSec: number;
  size: number;
  hue: 'white' | 'gold' | 'amber' | 'ice';
}

export interface AwakeningWispFrame {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  alpha: number;
  radius: number;
  hue: AwakeningWispSpec['hue'];
}

export interface OrbitTrailPoint {
  x: number;
  y: number;
  weight: number;
}

export type BurstParticleKind = 'star' | 'ribbon' | 'orb';
export type BurstParticlePalette = 'gold' | 'white' | 'ruby' | 'emerald' | 'ice';

export interface BurstParticleSpec {
  id: number;
  angle: number;
  speedFactor: number;
  drag: number;
  gravity: number;
  size: number;
  spinSpeed: number;
  initialSpin: number;
  kind: BurstParticleKind;
  palette: BurstParticlePalette;
  lifeSec: number;
}

export interface BurstParticleFrame {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  alpha: number;
  size: number;
  rotation: number;
  tumbleScaleY: number;
  kind: BurstParticleKind;
  palette: BurstParticlePalette;
}

export interface AwakeningFrame {
  elapsedSec: number;
  phase: AwakeningPhase;
  centerX: number;
  centerY: number;
  starX: number;
  starY: number;
  darknessAlpha: number;
  revealRadius: number;
  revealRingAlpha: number;
  starScaleX: number;
  starScaleY: number;
  starAlpha: number;
  starGlow: number;
  starRotation: number;
  coreEnergy: number;
  shakeIntensity: number;
  burstFlashAlpha: number;
  /** Multi-stroke "Lê Kim Lâm" (top) + dashing slanted "Lam" autograph (bottom-right) */
  signatureStrokes: SignatureStroke[];
  signatureProgress: number;
  signatureAlpha: number;
  signatureDissolve: number;
  signatureStrokeWidth: number;
  inFlourishSwoosh: boolean;
  orbitTrail: OrbitTrailPoint[];
  wisps: AwakeningWispFrame[];
  burstParticles: BurstParticleFrame[];
  completed: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInQuad(t: number): number {
  const c = clamp01(t);
  return c * c;
}

function easeInCubic(t: number): number {
  const c = clamp01(t);
  return c * c * c;
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function evalQuadBezier(p0: Point2D, ctrl: Point2D, p1: Point2D, tRaw: number): Point2D {
  const t = clamp01(tRaw);
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * ctrl.x + t * t * p1.x,
    y: inv * inv * p0.y + 2 * inv * t * ctrl.y + t * t * p1.y,
  };
}

/** Deterministic fairy-tale light wisps spawning from all around the edges & corners of the screen */
export function createAwakeningWispSpecs(count = 68): AwakeningWispSpec[] {
  const hues: Array<AwakeningWispSpec['hue']> = ['gold', 'white', 'amber', 'ice'];
  const specs: AwakeningWispSpec[] = [];

  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * Math.PI * 2 + ((i * 37) % 19) * 0.03;
    const dist = 0.62 + ((i * 53) % 37) / 100;
    const startNormX = 0.5 + Math.cos(baseAngle) * dist * 0.72;
    const startNormY = 0.48 + Math.sin(baseAngle) * dist * 0.68;

    const delaySec = 0.36 + ((i * 29) % 100) * 0.0072;
    const travelSec = 0.74 + ((i * 17) % 36) * 0.009;
    const ctrlOffsetAngle = (i % 2 === 0 ? 1 : -1) * (0.58 + ((i * 13) % 10) * 0.07);
    const ctrlRadiusFactor = 0.34 + ((i * 23) % 35) * 0.012;

    specs.push({
      id: i,
      startNormX,
      startNormY,
      ctrlOffsetAngle,
      ctrlRadiusFactor,
      delaySec,
      travelSec,
      size: 1.7 + (i % 5) * 0.65,
      hue: hues[i % hues.length],
    });
  }
  return specs;
}

/** Deterministic gift-box explosion particles: festive confetti ribbons, 4-point star sparks, and light orbs */
export function createBurstParticleSpecs(count = 96): BurstParticleSpec[] {
  const palettes: BurstParticlePalette[] = ['gold', 'white', 'ruby', 'gold', 'emerald', 'ice'];
  const specs: BurstParticleSpec[] = [];

  for (let i = 0; i < count; i++) {
    const goldenAngle = (i / count) * Math.PI * 2 + (((i * 41) % 23) - 11) * 0.025;
    const kind: BurstParticleKind =
      i % 3 === 0 ? 'ribbon' : i % 3 === 1 ? 'star' : 'orb';
    const palette: BurstParticlePalette =
      kind === 'orb'
        ? i % 2 === 0
          ? 'gold'
          : 'white'
        : palettes[i % palettes.length];

    specs.push({
      id: i,
      angle: goldenAngle,
      speedFactor: 0.38 + (((i * 59) % 67) / 67) * 0.88,
      drag: kind === 'ribbon' ? 2.55 : kind === 'star' ? 1.85 : 1.55,
      gravity: kind === 'ribbon' ? 165 : kind === 'star' ? 95 : 48,
      size:
        kind === 'ribbon'
          ? 7.5 + (i % 5) * 2.1
          : kind === 'star'
            ? 5.2 + (i % 4) * 2.0
            : 2.2 + (i % 4) * 0.9,
      spinSpeed: (i % 2 === 0 ? 1 : -1) * (4.5 + ((i * 19) % 7) * 1.4),
      initialSpin: ((i * 31) % 360) * (Math.PI / 180),
      kind,
      palette,
      lifeSec: 1.18 + ((i * 23) % 45) * 0.016,
    });
  }
  return specs;
}

const DEFAULT_BURST_SPECS: readonly BurstParticleSpec[] = createBurstParticleSpecs(96);

export function resolveAwakeningPhase(elapsedSec: number): AwakeningPhase {
  const t = Math.max(0, elapsedSec);
  if (t < 0.4) return 'pitch-dark';
  if (t < 2.15) return 'converging';
  if (t < 9.05) return 'writing';
  if (t < 10.15) return 'shaking';
  return 'bursting';
}

function sampleWispPos(
  spec: AwakeningWispSpec,
  uRaw: number,
  width: number,
  height: number,
  targetX: number,
  targetY: number,
): Point2D {
  const u = easeInOutCubic(uRaw) * 0.65 + easeInCubic(uRaw) * 0.35;
  const sx = spec.startNormX * width;
  const sy = spec.startNormY * height;

  const dx = sx - targetX;
  const dy = sy - targetY;
  const dist = Math.hypot(dx, dy) || 1;
  const startAngle = Math.atan2(dy, dx);

  const swirlAngle = startAngle + spec.ctrlOffsetAngle * (1 - u * 0.6);
  const ctrlDist = dist * (0.52 + spec.ctrlRadiusFactor * 0.35);
  const cx = targetX + Math.cos(swirlAngle) * ctrlDist;
  const cy = targetY + Math.sin(swirlAngle) * ctrlDist;

  const inv = 1 - u;
  return {
    x: inv * inv * sx + 2 * inv * u * cx + u * u * targetX,
    y: inv * inv * sy + 2 * inv * u * cy + u * u * targetY,
  };
}

function sampleBurstParticlePos(
  spec: BurstParticleSpec,
  bt: number,
  centerX: number,
  centerY: number,
  baseSpeed: number,
): Point2D {
  const safeBt = Math.max(0, bt);
  const speed = baseSpeed * spec.speedFactor;
  const radialDist = (speed * (1 - Math.exp(-spec.drag * safeBt))) / spec.drag;
  return {
    x: centerX + Math.cos(spec.angle) * radialDist,
    y:
      centerY +
      Math.sin(spec.angle) * radialDist +
      0.5 * spec.gravity * safeBt * safeBt,
  };
}

/**
 * Expressive two-beat pacing:
 * - 2.48s -> 4.78s (2.30s): smooth, slightly unhurried writing of "Lê Kim Lâm" across the top!
 * - 4.78s -> 6.50s (1.72s): deliberate, graceful slanted autograph "Lam" + sleek "soẹt soẹt" diagonal slash beneath!
 */
function resolveWritingProgress(t: number, autographStartU: number): number {
  if (t <= 2.48) return 0;
  if (t < 4.78) {
    const nameU = clamp01((t - 2.48) / 2.3);
    return nameU * autographStartU;
  }
  if (t < 6.5) {
    const autoU = clamp01((t - 4.78) / 1.72);
    // Graceful cursive "Lam" -> stylish "soẹt soẹt" flourish finish
    const shaped =
      autoU < 0.66
        ? easeInOutCubic(autoU / 0.66) * 0.66
        : 0.66 + easeOutCubic((autoU - 0.66) / 0.34) * 0.34;
    return autographStartU + shaped * (1 - autographStartU);
  }
  return 1;
}

/** Computes a graceful ellipse bounding "Lê Kim Lâm" + "Lam" so the star loops cleanly around both */
function computeSignatureOrbitRadii(
  strokes: readonly SignatureStroke[],
  centerX: number,
  centerY: number,
  width: number,
  height: number,
): { rx: number; ry: number } {
  let maxDx = 0;
  let maxDy = 0;
  for (let s = 0; s < strokes.length; s++) {
    const pts = strokes[s].points;
    for (let i = 0; i < pts.length; i++) {
      const dx = Math.abs(pts[i].x - centerX);
      const dy = Math.abs(pts[i].y - centerY);
      if (dx > maxDx) maxDx = dx;
      if (dy > maxDy) maxDy = dy;
    }
  }
  const rx = Math.min(width * 0.45, Math.max(138, maxDx + 44));
  const ry = Math.min(height * 0.30, Math.max(84, maxDy + 40));
  return { rx, ry };
}

/** Samples the star's continuous 2D position during Act 3 (swoop -> "Lê Kim Lâm" -> "Lam" -> 2 full loops around signature -> glide to center) */
function sampleWritingFlightPos(
  t: number,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  strokes: readonly SignatureStroke[],
  autographStartU: number,
): { x: number; y: number; inFlourish: boolean; inOrbitLoop: boolean } {
  const firstPt = strokes[0]?.points[0] ?? { x: centerX, y: centerY };
  const lastStroke = strokes[strokes.length - 1];
  const lastPt =
    lastStroke?.points[lastStroke.points.length - 1] ?? { x: centerX, y: centerY };

  if (t < 2.48) {
    // Graceful arc from center up-left to start of "Lê"
    const u = easeInOutCubic((t - 2.15) / 0.33);
    const ctrl: Point2D = {
      x: (centerX + firstPt.x) * 0.5 - 30,
      y: Math.min(centerY, firstPt.y) - 70,
    };
    const pt = evalQuadBezier({ x: centerX, y: centerY }, ctrl, firstPt, u);
    return { x: pt.x, y: pt.y, inFlourish: false, inOrbitLoop: false };
  }

  if (t < 6.5) {
    const prog = resolveWritingProgress(t, autographStartU);
    const nib = sampleSignatureNibPosition(strokes, prog);
    return { x: nib.x, y: nib.y, inFlourish: nib.inFlourish, inOrbitLoop: false };
  }

  // 2 full 360-degree elliptical loops (4pi radians) swirling around "Lê Kim Lâm" + "Lam" (6.50s -> 8.70s)
  const { rx, ry } = computeSignatureOrbitRadii(strokes, centerX, centerY, width, height);
  const dx0 = lastPt.x - centerX;
  const dy0 = lastPt.y - centerY;
  const startAngle = Math.atan2(dy0 / ry, dx0 / rx);
  const startRadialScale = Math.hypot(dx0 / rx, dy0 / ry) || 1;

  if (t < 8.7) {
    const u = clamp01((t - 6.5) / 2.2);
    // Smooth acceleration into 2 full luminous revolutions (4 * PI radians)
    const sweepU = u * 0.35 + easeInOutCubic(u) * 0.65;
    const angle = startAngle - sweepU * (Math.PI * 4);
    const blendToRing = easeOutCubic(clamp01(u / 0.16));
    const radialScale =
      startRadialScale * (1 - blendToRing) +
      (1 + Math.sin(u * Math.PI * 4) * 0.035) * blendToRing;

    return {
      x: centerX + Math.cos(angle) * rx * radialScale,
      y: centerY + Math.sin(angle) * ry * radialScale,
      inFlourish: false,
      inOrbitLoop: true,
    };
  }

  if (t < 9.05) {
    // Graceful spiral return from the end of Loop 2 back into exact center for the gift-box shake!
    const u = easeInOutCubic((t - 8.7) / 0.35);
    const endAngle = startAngle - Math.PI * 4;
    const loopEndPt: Point2D = {
      x: centerX + Math.cos(endAngle) * rx,
      y: centerY + Math.sin(endAngle) * ry,
    };
    const ctrl: Point2D = {
      x: (loopEndPt.x + centerX) * 0.5 + 32,
      y: centerY + 48,
    };
    const pt = evalQuadBezier(loopEndPt, ctrl, { x: centerX, y: centerY }, u);
    return { x: pt.x, y: pt.y, inFlourish: false, inOrbitLoop: false };
  }

  return { x: centerX, y: centerY, inFlourish: false, inOrbitLoop: false };
}

export function evaluateAwakeningFrame(
  elapsedSec: number,
  width: number,
  height: number,
  specs: readonly AwakeningWispSpec[],
  burstSpecs: readonly BurstParticleSpec[] = DEFAULT_BURST_SPECS,
): AwakeningFrame {
  const t = Math.max(0, elapsedSec);
  const safeW = Math.max(320, width);
  const safeH = Math.max(480, height);
  const phase = resolveAwakeningPhase(t);

  const centerX = safeW * 0.5;
  const centerY = safeH * 0.44;
  const sig = buildLkimlamSignatureGeometry(safeW, safeH, centerX, centerY);

  // 1. Converging fairy wisps (0.36s -> 2.15s)
  const wisps: AwakeningWispFrame[] = [];
  let arrivedCount = 0;

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    const localT = t - spec.delaySec;
    if (localT < 0) continue;

    const u = localT / spec.travelSec;
    if (u >= 1.04) {
      arrivedCount++;
      continue;
    }

    const clampedU = clamp01(u);
    const pos = sampleWispPos(spec, clampedU, safeW, safeH, centerX, centerY);
    const prevPos = sampleWispPos(spec, clamp01(clampedU - 0.06), safeW, safeH, centerX, centerY);

    const fadeIn = clamp01(clampedU / 0.14);
    const fadeOut = u > 0.92 ? clamp01(1 - (u - 0.92) / 0.12) : 1;

    wisps.push({
      x: pos.x,
      y: pos.y,
      prevX: prevPos.x,
      prevY: prevPos.y,
      alpha: fadeIn * fadeOut,
      radius: spec.size * (0.85 + Math.sin(clampedU * Math.PI) * 0.5),
      hue: spec.hue,
    });
  }

  const arrivalRatio = specs.length > 0 ? arrivedCount / specs.length : 1;
  const coreEnergy =
    t < 10.15
      ? clamp01(arrivalRatio * 0.85 + easeOutCubic((t - 1.35) / 0.72) * 0.35)
      : clamp01(1 - (t - 10.15) / 0.25);

  // 2. Multi-stroke "Lê Kim Lâm" + bottom-right "Lam" autograph glows throughout the 2-loop orbit, then dissolves
  let signatureProgress = 0;
  let signatureAlpha = 0;
  let signatureDissolve = 0;

  if (t >= 2.48 && t < 9.0) {
    signatureProgress = resolveWritingProgress(t, sig.autographStartU);
    if (t < 8.35) {
      signatureAlpha = 1;
      signatureDissolve = 0;
    } else {
      // Smoothly dissolve "Lê Kim Lâm" + "Lam" autograph into drifting gold stardust (8.35s -> 8.98s)
      signatureDissolve = clamp01((t - 8.35) / 0.63);
      signatureAlpha = clamp01(1 - easeInOutCubic(signatureDissolve));
    }
  }

  // 3. Star choreography across all 5 acts
  let starX = centerX;
  let starY = centerY;
  let starScaleX = 0.25;
  let starScaleY = 0.25;
  let starAlpha = 0;
  let starGlow = 0;
  let starRotation = 0;
  let shakeIntensity = 0;
  let inFlourishSwoosh = false;
  const orbitTrail: OrbitTrailPoint[] = [];

  if (t < 2.15) {
    const formT = easeOutCubic((t - 1.55) / 0.58);
    starAlpha = clamp01(formT);
    const scale = 0.24 + formT * 0.86;
    starScaleX = scale;
    starScaleY = scale;
    starGlow = clamp01(coreEnergy * 0.58 + formT * 0.45);
    starRotation = (1 - formT) * Math.PI * 0.85;
  } else if (t < 9.05) {
    const pos = sampleWritingFlightPos(
      t,
      centerX,
      centerY,
      safeW,
      safeH,
      sig.strokes,
      sig.autographStartU,
    );
    const prevPos = sampleWritingFlightPos(
      Math.max(2.15, t - 0.02),
      centerX,
      centerY,
      safeW,
      safeH,
      sig.strokes,
      sig.autographStartU,
    );
    starX = pos.x;
    starY = pos.y;
    inFlourishSwoosh = pos.inFlourish;

    const writingActive = t < 6.5;
    const orbitingActive = pos.inOrbitLoop;
    const pulse = 1 + Math.sin(t * 7.5) * 0.05;
    const scale =
      (inFlourishSwoosh ? 0.96 : orbitingActive ? 1.02 : writingActive ? 0.84 : 1.06) * pulse;
    starScaleX = scale;
    starScaleY = scale;
    starAlpha = 1;
    starGlow = inFlourishSwoosh ? 1.08 : orbitingActive ? 1.14 : writingActive ? 0.82 : 0.92;

    const vx = pos.x - prevPos.x;
    const vy = pos.y - prevPos.y;
    const speed = Math.hypot(vx, vy);
    starRotation =
      speed > 0.4 ? t * (orbitingActive ? 4.2 : 2.4) + Math.atan2(vy, vx) * 0.16 : Math.sin(t * 3.2) * 0.08;

    // Silky fairy comet ribbon trailing behind the star tip (extra lush & long during the 2 signature loops!)
    if (t < 9.0) {
      const trailFade = t > 8.78 ? clamp01(1 - (t - 8.78) / 0.22) : 1;
      const trailSegments = orbitingActive ? 30 : inFlourishSwoosh ? 20 : 14;
      const trailSpanSec = orbitingActive ? 0.34 : inFlourishSwoosh ? 0.14 : 0.13;
      for (let s = trailSegments; s >= 0; s--) {
        const sampleT = Math.max(2.15, t - (s / trailSegments) * trailSpanSec);
        const tp = sampleWritingFlightPos(
          sampleT,
          centerX,
          centerY,
          safeW,
          safeH,
          sig.strokes,
          sig.autographStartU,
        );
        orbitTrail.push({
          x: tp.x,
          y: tp.y,
          weight: (1 - s / trailSegments) * trailFade,
        });
      }
    }
  } else if (t < 10.15) {
    // Act 4: IDENTICAL gift-box wobble, rattle, vibration & anticipation squeeze ("lắc lắc rung như hộp quà")
    const shakeU = clamp01((t - 9.05) / 1.1);
    starAlpha = 1;

    if (shakeU < 0.84) {
      const rattleU = shakeU / 0.84;
      shakeIntensity = easeInQuad(rattleU);

      const wobbleAngle = Math.sin(shakeU * Math.PI * 15.5) * (0.18 + shakeIntensity * 0.42);
      const jitterX = Math.sin(shakeU * 96) * (2.5 + shakeIntensity * 13);
      const jitterY =
        Math.cos(shakeU * 114) * (2 + shakeIntensity * 9.5) -
        Math.abs(Math.sin(shakeU * Math.PI * 7.5)) * (5 + shakeIntensity * 11);

      starX = centerX + jitterX;
      starY = centerY + jitterY;
      starRotation = wobbleAngle;

      const baseSwell = 1.1 + shakeIntensity * 0.44;
      const squashWave = Math.sin(shakeU * Math.PI * 15.5) * (0.07 + shakeIntensity * 0.11);
      starScaleX = baseSwell * (1 + squashWave);
      starScaleY = baseSwell * (1 - squashWave * 0.92);
      starGlow = 0.92 + shakeIntensity * 0.58;
    } else {
      const squeezeU = (shakeU - 0.84) / 0.16;
      const squeezeEased = easeOutCubic(squeezeU);
      shakeIntensity = 1;
      starX = centerX + Math.sin(squeezeU * 52) * 3.5 * (1 - squeezeU);
      starY = centerY + squeezeEased * 4;
      starRotation = Math.sin(squeezeU * 38) * 0.12 * (1 - squeezeU);
      starScaleX = 1.54 - squeezeEased * 0.82;
      starScaleY = 1.54 - squeezeEased * 0.88;
      starGlow = 1.5 + squeezeEased * 0.5;
    }
  } else {
    // Act 5: IDENTICAL explosive POP! ("phát nổ bung ra 1 cái sẽ hiện ra")
    const bt = t - 10.15;
    const popFade = 1 - easeOutCubic(clamp01(bt / 0.19));
    starAlpha = popFade;
    const expand = 1.05 + easeOutCubic(clamp01(bt / 0.19)) * 1.45;
    starScaleX = expand;
    starScaleY = expand;
    starGlow = Math.exp(-bt * 5.2) * 1.65;
    starRotation = bt * 3.2;
  }

  // 4. Burst explosion flash, shockwave, radial reveal & festive gift-box particles (t >= 10.15s)
  const burstParticles: BurstParticleFrame[] = [];
  let revealRadius = 0;
  let revealRingAlpha = 0;
  let burstFlashAlpha = 0;
  let darknessAlpha = 1;

  if (t >= 10.15) {
    const bt = t - 10.15;
    const maxDiag = Math.hypot(safeW, safeH) * 0.82;

    revealRadius = easeOutCubic(clamp01(bt / 0.88)) * maxDiag;
    darknessAlpha = clamp01(1 - easeInOutCubic((bt - 0.44) / 0.68));
    revealRingAlpha = clamp01(Math.sin(clamp01(bt / 0.82) * Math.PI) * 0.96);
    burstFlashAlpha = bt < 0.42 ? Math.exp(-bt * 7.8) * 0.72 : 0;

    const baseSpeed = Math.min(safeW, safeH) * 1.38;
    for (let i = 0; i < burstSpecs.length; i++) {
      const spec = burstSpecs[i];
      if (bt > spec.lifeSec) continue;

      const lifeRatio = clamp01(bt / spec.lifeSec);
      const pos = sampleBurstParticlePos(spec, bt, centerX, centerY, baseSpeed);
      const prevPos = sampleBurstParticlePos(
        spec,
        Math.max(0, bt - 0.032),
        centerX,
        centerY,
        baseSpeed,
      );
      const fadeOut = lifeRatio > 0.58 ? clamp01(1 - (lifeRatio - 0.58) / 0.42) : 1;

      burstParticles.push({
        x: pos.x,
        y: pos.y,
        prevX: prevPos.x,
        prevY: prevPos.y,
        alpha: fadeOut,
        size: spec.size * (0.9 + Math.sin(lifeRatio * Math.PI) * 0.25),
        rotation: spec.initialSpin + spec.spinSpeed * bt,
        tumbleScaleY:
          0.35 + Math.abs(Math.cos(spec.initialSpin + spec.spinSpeed * bt * 1.35)) * 0.65,
        kind: spec.kind,
        palette: spec.palette,
      });
    }
  }

  return {
    elapsedSec: t,
    phase,
    centerX,
    centerY,
    starX,
    starY,
    darknessAlpha,
    revealRadius,
    revealRingAlpha,
    starScaleX,
    starScaleY,
    starAlpha,
    starGlow,
    starRotation,
    coreEnergy,
    shakeIntensity,
    burstFlashAlpha,
    signatureStrokes: sig.strokes,
    signatureProgress,
    signatureAlpha,
    signatureDissolve,
    signatureStrokeWidth: sig.strokeWidth,
    inFlourishSwoosh,
    orbitTrail,
    wisps,
    burstParticles,
    completed: t >= AWAKENING_DURATION_SEC,
  };
}

export type FairyIntroPhase =
  | 'title'
  | 'conjure'
  | 'unlock'
  | 'opening'
  | 'star-soar'
  | 'enter';

export const FAIRY_INTRO_DURATION_MS = 10500;
export const FAIRY_INTRO_DURATION_SEC = FAIRY_INTRO_DURATION_MS / 1000;
const BASE_DURATION_SEC = 7.4;
const FAIRY_TIME_SCALE = BASE_DURATION_SEC / FAIRY_INTRO_DURATION_SEC;

export interface Point2D {
  x: number;
  y: number;
}

export interface PortalBounds {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  topY: number;
  bottomY: number;
  keyholeX: number;
  keyholeY: number;
  treetopX: number;
  treetopY: number;
}

export interface FairyState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  tiltDeg: number;
  wingFlap: number;
  wandSweepRad: number;
  wandTipX: number;
  wandTipY: number;
  auraAlpha: number;
}

export interface KeyState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
  opacity: number;
  magicRingAlpha: number;
  magicRingRadius: number;
  insertProgress: number;
  turnProgress: number;
  unlockFlash: number;
}

export interface DoorState {
  openProgress: number;
  leftAngleDeg: number;
  rightAngleDeg: number;
  seamGlow: number;
  lightBeamIntensity: number;
  interiorGlow: number;
  portalZoom: number;
  lightWashOpacity: number;
}

export interface StarState {
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  rotationRad: number;
  glowIntensity: number;
  treetopBurst: number;
  inFrontOfDoor: boolean;
  ribbon: Point2D[];
}

export interface FairyTaleFrame {
  elapsedSec: number;
  phase: FairyIntroPhase;
  bounds: PortalBounds;
  titleVisible: boolean;
  titleOpacity: number;
  fairy: FairyState;
  key: KeyState;
  door: DoorState;
  star: StarState;
  completed: boolean;
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutQuint(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 5);
}

export function cubicBezier(
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number {
  const c = clamp01(t);
  const u = 1 - c;
  return u * u * u * p0 + 3 * u * u * c * p1 + 3 * u * c * c * p2 + c * c * c * p3;
}

export function computePortalBounds(width: number, height: number): PortalBounds {
  const safeW = Math.max(320, width);
  const safeH = Math.max(320, height);
  const isShortLandscape = safeW > safeH && safeH < 520;
  const doorHeight = isShortLandscape
    ? Math.min(265, Math.max(170, safeH * 0.5))
    : Math.min(405, Math.max(235, safeH * 0.445));
  const doorWidth = isShortLandscape
    ? Math.min(182, Math.max(118, doorHeight * 0.67))
    : Math.min(276, Math.max(168, doorHeight * 0.67));
  const centerX = safeW * 0.5;
  const centerY = isShortLandscape ? safeH * 0.66 : safeH * 0.635;
  const topY = centerY - doorHeight * 0.5;
  const bottomY = centerY + doorHeight * 0.5;

  return {
    centerX,
    centerY,
    width: doorWidth,
    height: doorHeight,
    topY,
    bottomY,
    keyholeX: centerX,
    keyholeY: topY + doorHeight * 0.56,
    treetopX: centerX,
    treetopY: isShortLandscape ? Math.max(28, safeH * 0.08) : Math.max(58, safeH * 0.115),
  };
}

export function resolveFairyIntroPhase(elapsedSec: number): FairyIntroPhase {
  const scaled = Math.max(0, elapsedSec) * FAIRY_TIME_SCALE;
  if (scaled < 1.55) return 'title';
  if (scaled < 2.55) return 'conjure';
  if (scaled < 3.65) return 'unlock';
  if (scaled < 4.95) return 'opening';
  if (scaled < 6.45) return 'star-soar';
  return 'enter';
}

function sampleStarPosition(elapsedSec: number, bounds: PortalBounds, width: number, height: number): Point2D {
  // Stage A (4.15s -> 5.05s): Radiant star swoops gracefully from starry right sky INTO the open glowing doorway
  if (elapsedSec <= 5.05) {
    const raw = clamp01((elapsedSec - 4.15) / 0.9);
    const t = easeInOutCubic(raw);
    return {
      x: cubicBezier(
        t,
        width * 0.88,
        width * 0.74,
        bounds.centerX + bounds.width * 0.42,
        bounds.centerX,
      ),
      y: cubicBezier(
        t,
        height * 0.28,
        height * 0.46,
        bounds.centerY + bounds.height * 0.14,
        bounds.keyholeY + 8,
      ),
    };
  }

  // Stage B (5.05s -> 6.40s): Passes right through the glowing open portal & soars gracefully UP to the treetop star crown!
  const raw = clamp01((elapsedSec - 5.05) / 1.35);
  const t = easeOutQuint(raw);
  return {
    x: cubicBezier(
      t,
      bounds.centerX,
      bounds.centerX - bounds.width * 0.52,
      bounds.centerX + bounds.width * 0.36,
      bounds.treetopX,
    ),
    y: cubicBezier(
      t,
      bounds.keyholeY + 8,
      bounds.topY + bounds.height * 0.12,
      bounds.treetopY + height * 0.16,
      bounds.treetopY,
    ),
  };
}

export function evaluateFairyTimeline(
  elapsedSec: number,
  width: number,
  height: number,
): FairyTaleFrame {
  const rawSec = Math.max(0, elapsedSec);
  const tSec = rawSec * FAIRY_TIME_SCALE;
  const bounds = computePortalBounds(width, height);
  const phase = resolveFairyIntroPhase(rawSec);

  // --- 1. Enchanted Christmas Headline ---
  const titleVisible = tSec >= 0.12;
  const titleFadeIn = easeOutCubic((tSec - 0.12) / 0.95);
  const titleFadeOut = 1 - easeInOutCubic((tSec - 5.95) / 0.9);
  const titleOpacity = clamp01(titleFadeIn * titleFadeOut);

  // --- 2. Christmas Fairy (Cô Tiên Nữ) with Magic Wand ---
  const hoverX = bounds.centerX - bounds.width * 0.68;
  const hoverY = bounds.keyholeY - 26;
  let fairyX = hoverX;
  let fairyY = hoverY;
  let fairyOpacity = 0;
  let fairyTilt = 0;
  let wandSweepRad = -0.35;
  let auraAlpha = 0.7;

  if (tSec < 1.55) {
    // Glides in from upper-left enchanted night sky along a luminous S-curve
    const arrive = easeOutQuint(tSec / 1.55);
    fairyX = cubicBezier(
      arrive,
      -width * 0.08,
      width * 0.16,
      bounds.centerX - bounds.width * 1.05,
      hoverX,
    );
    fairyY = cubicBezier(
      arrive,
      height * 0.22,
      height * 0.56,
      bounds.topY + 20,
      hoverY,
    );
    fairyOpacity = clamp01(tSec / 0.45);
    fairyTilt = lerp(14, 2, arrive);
    wandSweepRad = lerp(-0.65, -0.25, arrive);
  } else if (tSec < 2.55) {
    // Waves her star-tipped Magic Wand in a radiant spiral flourish to conjure the golden key
    const castT = (tSec - 1.55) / 1.0;
    const sway = Math.sin(castT * Math.PI * 2);
    fairyX = hoverX + sway * 7;
    fairyY = hoverY + Math.cos(castT * Math.PI * 2) * 8;
    fairyOpacity = 1;
    fairyTilt = -4 + sway * 5;
    wandSweepRad = -0.25 - Math.sin(castT * Math.PI) * 0.85 + Math.sin(castT * Math.PI * 3) * 0.18;
    auraAlpha = 0.85 + Math.sin(castT * Math.PI) * 0.45;
  } else if (tSec < 3.65) {
    // Guides the conjured key smoothly into the keyhole
    const guideT = (tSec - 2.55) / 1.1;
    fairyX = hoverX + Math.sin(guideT * Math.PI) * 14;
    fairyY = hoverY - Math.sin(guideT * Math.PI) * 6;
    fairyOpacity = 1;
    fairyTilt = 5;
    wandSweepRad = lerp(-0.32, 0.12, easeInOutCubic(guideT));
    auraAlpha = 0.9;
  } else {
    // Floats gracefully up-left in delight as the doors burst open with blinding golden light
    const retreatT = easeInOutCubic((tSec - 3.65) / 1.9);
    fairyX = lerp(hoverX, bounds.centerX - bounds.width * 1.12, retreatT);
    fairyY = lerp(hoverY, bounds.topY - 26, retreatT) + Math.sin(tSec * 3.4) * 5;
    fairyOpacity = clamp01(1 - (tSec - 5.1) / 1.05);
    fairyTilt = lerp(4, -10, retreatT);
    wandSweepRad = -0.45 + Math.sin(tSec * 3) * 0.08;
    auraAlpha = 0.65 * fairyOpacity;
  }

  const fairyScale = Math.min(1.08, Math.max(0.76, bounds.height / 370));
  const wingFlap = Math.sin(tSec * 19.5) * 0.5 + 0.5;
  const wandLen = 48 * fairyScale;
  const wandOriginX = fairyX + 22 * fairyScale;
  const wandOriginY = fairyY - 6 * fairyScale;
  const wandTipX = wandOriginX + Math.cos(wandSweepRad) * wandLen;
  const wandTipY = wandOriginY + Math.sin(wandSweepRad) * wandLen;

  // --- 3. Conjured Golden Key (Chìa khóa vàng cổ tích) ---
  const conjureStartX = wandTipX + 16;
  const conjureStartY = wandTipY - 4;
  let keyVisible = false;
  let keyX = conjureStartX;
  let keyY = conjureStartY;
  let keyScale = 0.2;
  let keyRotation = -28;
  let keyOpacity = 0;
  let magicRingAlpha = 0;
  let magicRingRadius = 18;
  let insertProgress = 0;
  let turnProgress = 0;
  let unlockFlash = 0;

  if (tSec >= 1.75 && tSec <= 3.85) {
    keyVisible = true;
    if (tSec < 2.55) {
      // Materializes at wand tip inside spinning golden magic circle
      const matT = easeOutCubic((tSec - 1.75) / 0.8);
      keyX = conjureStartX;
      keyY = conjureStartY + Math.sin(matT * Math.PI * 2) * 3;
      keyScale = lerp(0.18, 1.08, matT);
      keyRotation = lerp(-42, 0, matT);
      keyOpacity = clamp01(matT * 1.4);
      magicRingAlpha = Math.sin(clamp01((tSec - 1.75) / 0.8) * Math.PI) * 0.95;
      magicRingRadius = lerp(12, 54, matT);
    } else if (tSec < 3.12) {
      // Floats gracefully along an arc to line up with the door's golden keyhole
      const flyT = easeInOutCubic((tSec - 2.55) / 0.57);
      keyX = cubicBezier(
        flyT,
        conjureStartX,
        lerp(conjureStartX, bounds.keyholeX, 0.45),
        bounds.keyholeX - 24,
        bounds.keyholeX - 10,
      );
      keyY = cubicBezier(
        flyT,
        conjureStartY,
        Math.min(conjureStartY, bounds.keyholeY) - 24,
        bounds.keyholeY - 6,
        bounds.keyholeY,
      );
      keyScale = lerp(1.08, 0.96, flyT);
      keyRotation = lerp(0, 0, flyT);
      keyOpacity = 1;
    } else if (tSec < 3.38) {
      // Slides cleanly INTO the golden keyhole
      insertProgress = easeInOutCubic((tSec - 3.12) / 0.26);
      keyX = lerp(bounds.keyholeX - 10, bounds.keyholeX, insertProgress);
      keyY = bounds.keyholeY;
      keyScale = lerp(0.96, 0.78, insertProgress);
      keyRotation = 0;
      keyOpacity = 1;
    } else {
      // Turns 90° in the lock -> triggers blinding golden unlock ring & fades into light
      insertProgress = 1;
      turnProgress = easeOutCubic((tSec - 3.38) / 0.3);
      keyX = bounds.keyholeX;
      keyY = bounds.keyholeY;
      keyScale = lerp(0.78, 0.92, turnProgress);
      keyRotation = lerp(0, 90, turnProgress);
      keyOpacity = clamp01(1 - (tSec - 3.6) / 0.25);
    }
  }

  if (tSec >= 3.48 && tSec <= 4.35) {
    unlockFlash = Math.exp(-(tSec - 3.48) * 4.2);
  }

  // --- 4. Enchanted Double Doors + Blinding Light Seam (Khe ánh sáng chói lói) ---
  // Crack of blinding golden light ignites right as lock clicks open (3.55s)
  const seamIgnite = easeOutCubic((tSec - 3.52) / 0.48);
  const openProgress = easeInOutCubic((tSec - 3.72) / 1.5);
  const leftAngleDeg = -112 * openProgress;
  const rightAngleDeg = 112 * openProgress;

  // Blinding vertical seam peaks intensely during initial door crack, then blooms into full golden flood
  const seamGlow =
    tSec < 3.52
      ? 0
      : clamp01(seamIgnite * (1 - openProgress * 0.35) + openProgress * 0.75);
  const lightBeamIntensity =
    tSec < 3.58 ? 0 : clamp01(easeOutCubic((tSec - 3.58) / 0.9) * (0.65 + openProgress * 0.55));
  const interiorGlow = tSec < 3.52 ? 0 : clamp01(easeOutCubic((tSec - 3.52) / 1.1));

  // Stepping forward into the fairy-tale portal (6.38s -> 7.40s)
  const enterT = easeInOutCubic((tSec - 6.38) / 1.02);
  const portalZoom = lerp(1, 1.44, enterT);
  const lightWashOpacity = easeInOutCubic((tSec - 6.48) / 0.8);

  // --- 5. Radiant Golden Star: Flies INTO the open door -> Passes through -> Soars UP to Treetop Crown! ---
  const starVisible = tSec >= 4.15;
  let starX = width * 0.88;
  let starY = height * 0.28;
  let starScale = 0.4;
  let starRot = 0;
  let starGlow = 0;
  let treetopBurst = 0;
  let inFrontOfDoor = true;
  const ribbon: Point2D[] = [];

  if (starVisible) {
    const pos = sampleStarPosition(tSec, bounds, width, height);
    starX = pos.x;
    starY = pos.y;
    const hoverAfterCrown = tSec > 6.4 ? Math.sin((tSec - 6.4) * 3.6) * 3.5 : 0;
    starY += hoverAfterCrown;

    if (tSec < 5.05) {
      // Swooping into the glowing open portal
      const inT = clamp01((tSec - 4.15) / 0.9);
      starScale = lerp(0.45, 0.98, easeOutCubic(inT));
      starRot = (1 - inT) * Math.PI * 1.4;
      starGlow = lerp(0.45, 1.05, inT);
      inFrontOfDoor = true;
    } else if (tSec < 6.4) {
      // Passing through the doorway & soaring skyward to the treetop summit
      const soarT = clamp01((tSec - 5.05) / 1.35);
      starScale = lerp(0.98, 1.22, easeOutQuint(soarT));
      starRot = (1 - easeOutQuint(soarT)) * Math.PI * 1.8;
      starGlow = 0.95 + Math.sin(soarT * Math.PI) * 0.45;
      inFrontOfDoor = true;
    } else {
      // Crowned at the treetop peak!
      const sinceCrown = tSec - 6.4;
      treetopBurst = Math.exp(-sinceCrown * 3.1);
      starScale = 1.22 + treetopBurst * 0.24;
      starRot = Math.sin(sinceCrown * 2.2) * 0.05;
      starGlow = 1.0 + treetopBurst * 0.7;
      inFrontOfDoor = true;
    }

    // Smooth 26-point analytical curved comet ribbon trailing behind the moving star
    const sinceCrown = Math.max(0, tSec - 6.4);
    const tailFadeWindow = 0.55;
    if (sinceCrown < tailFadeWindow) {
      const trailDuration = 0.58 * (1 - sinceCrown / tailFadeWindow);
      const segs = 26;
      for (let i = 0; i <= segs; i++) {
        const sampleT = Math.max(4.15, tSec - trailDuration * (1 - i / segs));
        ribbon.push(sampleStarPosition(sampleT, bounds, width, height));
      }
    }
  }

  return {
    elapsedSec: rawSec,
    phase,
    bounds,
    titleVisible,
    titleOpacity,
    fairy: {
      visible: fairyOpacity > 0.01,
      x: fairyX,
      y: fairyY,
      scale: fairyScale,
      opacity: fairyOpacity,
      tiltDeg: fairyTilt,
      wingFlap,
      wandSweepRad,
      wandTipX,
      wandTipY,
      auraAlpha,
    },
    key: {
      visible: keyVisible && keyOpacity > 0.01,
      x: keyX,
      y: keyY,
      scale: keyScale,
      rotationDeg: keyRotation,
      opacity: keyOpacity,
      magicRingAlpha,
      magicRingRadius,
      insertProgress,
      turnProgress,
      unlockFlash,
    },
    door: {
      openProgress,
      leftAngleDeg,
      rightAngleDeg,
      seamGlow,
      lightBeamIntensity,
      interiorGlow,
      portalZoom,
      lightWashOpacity,
    },
    star: {
      visible: starVisible,
      x: starX,
      y: starY,
      scale: starScale,
      rotationRad: starRot,
      glowIntensity: starGlow,
      treetopBurst,
      inFrontOfDoor,
      ribbon,
    },
    completed: rawSec >= FAIRY_INTRO_DURATION_SEC,
  };
}

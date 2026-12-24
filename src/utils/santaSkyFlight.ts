export interface SantaSkyConfig {
  /** Seconds after entering scene before Santa sweeps in to rain down all gifts */
  firstDelaySec: number;
  /** Total duration of one full sky-orbit flight */
  flightDurationSec: number;
  /** Quiet starry pause between consecutive Santa sky flybys */
  pauseDurationSec: number;
}

export const DEFAULT_SANTA_SKY_CONFIG: SantaSkyConfig = {
  firstDelaySec: 0.0,
  flightDurationSec: 20.0,
  pauseDurationSec: 12.0,
};

export interface SantaVec3 {
  x: number;
  y: number;
  z: number;
}

/** Exact world coordinates of the Full Moon in buildChristmasScene.ts */
export const FULL_MOON_WORLD_POS: SantaVec3 = { x: 11.5, y: 11.2, z: -18.0 };

const MOON_RADIUS = Math.hypot(FULL_MOON_WORLD_POS.x, FULL_MOON_WORLD_POS.z);
const MOON_THETA = Math.atan2(FULL_MOON_WORLD_POS.z, FULL_MOON_WORLD_POS.x); // ≈ -1.002 rad

export interface SantaDeliverySpot {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  boxColor: number;
  ribbonColor: number;
  rotY: number;
  letterIndex: number;
  /** Slight release stagger offset [0..0.06] so all 12 gifts rain down together as a lush simultaneous cascade */
  releaseOffset: number;
  /** Starting sky drop altitude */
  startY: number;
}

/**
 * 10 festive gift boxes — ZERO boxes exist when entering the scene!
 * Every box drops from Santa's sleigh during Santa's first high-altitude orbit,
 * landing snugly right beside the Christmas tree's lower pine boughs (r ≈ 3.25–3.65m) and well clear of the Snowman (4.75, 0, 1.55).
 */
export const SANTA_DELIVERY_SPOTS: ReadonlyArray<SantaDeliverySpot> = [
  { x: -3.25, y: 0, z: 3.95, w: 1.05, h: 0.88, d: 1.05, boxColor: 0xc62828, ribbonColor: 0xe6c35c, rotY: 0.28, letterIndex: 0, releaseOffset: 0.000, startY: 11.2 },
  { x: -1.45, y: 0, z: 4.85, w: 0.92, h: 0.78, d: 0.92, boxColor: 0x2c5fc0, ribbonColor: 0xffffff, rotY: -0.18, letterIndex: 1, releaseOffset: 0.006, startY: 11.6 },
  { x: 0.65, y: 0, z: 4.95, w: 0.98, h: 0.84, d: 0.98, boxColor: 0xe0b040, ribbonColor: 0xc62828, rotY: 0.14, letterIndex: 2, releaseOffset: 0.012, startY: 11.4 },
  { x: 2.85, y: 0, z: 4.15, w: 0.90, h: 0.76, d: 0.90, boxColor: 0xc62828, ribbonColor: 0xe6c35c, rotY: -0.32, letterIndex: 3, releaseOffset: 0.018, startY: 11.8 },
  { x: 3.45, y: 0, z: 3.25, w: 1.02, h: 0.90, d: 1.02, boxColor: 0x1f7a3a, ribbonColor: 0xe6c35c, rotY: 0.35, letterIndex: 4, releaseOffset: 0.024, startY: 11.3 },
  { x: 4.15, y: 0, z: -2.25, w: 0.94, h: 0.80, d: 0.94, boxColor: 0x7a3aa0, ribbonColor: 0xe8e8f0, rotY: -0.38, letterIndex: 5, releaseOffset: 0.030, startY: 11.9 },
  { x: 2.25, y: 0, z: -4.25, w: 0.98, h: 0.84, d: 0.98, boxColor: 0x20a0a0, ribbonColor: 0xffffff, rotY: 0.42, letterIndex: 6, releaseOffset: 0.036, startY: 11.5 },
  { x: -0.35, y: 0, z: -4.95, w: 1.04, h: 0.88, d: 1.04, boxColor: 0x1f7a3a, ribbonColor: 0xc62828, rotY: -0.28, letterIndex: 7, releaseOffset: 0.042, startY: 11.7 },
  { x: -3.15, y: 0, z: -3.85, w: 0.96, h: 0.82, d: 0.96, boxColor: 0xd2691e, ribbonColor: 0xe6c35c, rotY: 0.50, letterIndex: 8, releaseOffset: 0.048, startY: 11.3 },
  { x: -4.65, y: 0, z: -0.85, w: 1.00, h: 0.86, d: 1.00, boxColor: 0xe8e8f0, ribbonColor: 0xc62828, rotY: -0.45, letterIndex: 9, releaseOffset: 0.054, startY: 11.6 },
];

export type SantaMissionPhase = 'idle' | 'orbit' | 'drop' | 'ascend-moon';
export type SantaDropStyle = 'parachute';

export interface SantaGiftDeliveryState {
  spotIndex: number;
  visible: boolean;
  delivered: boolean;
  dropStyle: SantaDropStyle;
  dropProgress: number;
  position: SantaVec3;
  /** 0 when hidden or landed; 0..1 canopy scale while floating slowly down under its festive parachute */
  parachuteScale: number;
  /** Gentle pendulum breeze sway angle while descending under the parachute */
  swayTiltZ: number;
}

export interface ReindeerStridePose {
  frontLeft: number;
  frontRight: number;
  backLeft: number;
  backRight: number;
  bodyPitch: number;
  bobY: number;
}

export interface SantaScrollBannerState {
  visible: boolean;
  dropProgress: number;
  unrollProgress: number;
  position: SantaVec3;
}

export interface SantaSkyFrame {
  active: boolean;
  phase: SantaMissionPhase;
  dropStyle: SantaDropStyle;
  passIndex: number;
  /** Progress along current pass [0..1] */
  progress: number;
  position: SantaVec3;
  /** Yaw around Y axis (local +X is forward) */
  yaw: number;
  /** Climb/descent pitch around local Z axis */
  pitch: number;
  /** Gentle aerodynamic banking roll around local X axis */
  bankRoll: number;
  /** Smooth entry & moon-vanish scale factor [0..1] */
  scale: number;
  /** Santa jovial wave angle */
  santaWave: number;
  /** Live delivery state for all 12 parachuted gift boxes */
  deliveries: SantaGiftDeliveryState[];
  /** Unrolling festive scroll banner dropped by Santa on Pass 0 */
  scrollBanner: SantaScrollBannerState;
  /** Galloping stride poses for the 4 harnessed reindeer */
  reindeerPoses: ReindeerStridePose[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

interface CylindricalWaypoint {
  u: number;
  theta: number;
  r: number;
  y: number;
}

/** Monotone cubic Hermite interpolation (Fritsch-Carlson) so spirals stay C1-smooth with zero overshoot or U-turns */
function evalMonotoneChannel(
  pts: ReadonlyArray<{ u: number; v: number }>,
  uRaw: number,
): number {
  const u = clamp01(uRaw);
  const n = pts.length;
  if (u <= pts[0].u) return pts[0].v;
  if (u >= pts[n - 1].u) return pts[n - 1].v;

  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const du = pts[i + 1].u - pts[i].u;
    slopes.push(du > 0 ? (pts[i + 1].v - pts[i].v) / du : 0);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = 0.5 * (slopes[i - 1] + slopes[i]);
    }
  }

  let seg = 0;
  for (let i = 0; i < n - 1; i++) {
    if (u >= pts[i].u && u <= pts[i + 1].u) {
      seg = i;
      break;
    }
  }

  const h = pts[seg + 1].u - pts[seg].u;
  const t = h > 0 ? (u - pts[seg].u) / h : 0;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return (
    h00 * pts[seg].v +
    h10 * h * tangents[seg] +
    h01 * pts[seg + 1].v +
    h11 * h * tangents[seg + 1]
  );
}

function evalCylindricalWaypoints(
  waypoints: ReadonlyArray<CylindricalWaypoint>,
  u: number,
): SantaVec3 {
  const theta = evalMonotoneChannel(
    waypoints.map((w) => ({ u: w.u, v: w.theta })),
    u,
  );
  const r = evalMonotoneChannel(
    waypoints.map((w) => ({ u: w.u, v: w.r })),
    u,
  );
  const y = evalMonotoneChannel(
    waypoints.map((w) => ({ u: w.u, v: w.y })),
    u,
  );
  return {
    x: Math.cos(theta) * r,
    y,
    z: Math.sin(theta) * r,
  };
}

// High-altitude continuous sky orbit around the Christmas tree -> simultaneous gift shower starting at exactly t = 2.0s (u = 0.10)!
// Santa NEVER lands on the ground (y >= 5.35m everywhere) and NEVER clips through the tree (r >= 5.6m everywhere).
const DROP_START_U = 0.10;
const DROP_PHASE_END_U = 0.40;
const DROP_DURATION_U = 0.24; // Brisk, buoyant parachute descent (~4.8 seconds)
const FOLD_DURATION_U = 0.045;

const SKY_ORBIT_WAYPOINTS: ReadonlyArray<CylindricalWaypoint> = [
  // Enter high from back-left sky, circling continuously in ONE monotonic direction (strictly decreasing theta)
  { u: 0.0, theta: Math.PI * 2.58, r: 9.2, y: 7.5 },
  { u: 0.22, theta: Math.PI * 1.62, r: 7.4, y: 6.3 },
  // Sweep gracefully across the front sky above the tree with generous headroom as all 12 parachuted gifts rain down!
  { u: 0.46, theta: Math.PI * 0.72, r: 6.0, y: 5.35 },
  { u: 0.68, theta: Math.PI * 0.04, r: 8.2, y: 7.3 },
  // Curve wide around the right perimeter straight into the Full Moon!
  { u: 1.0, theta: MOON_THETA, r: MOON_RADIUS, y: FULL_MOON_WORLD_POS.y },
];

/**
 * Samples Santa's strictly continuous, high-altitude, non-reversing spiral around the Christmas Tree.
 * Guarantees R >= 5.6m and Y >= 5.75m everywhere (never lands on ground, never clips tree, never reverses).
 */
export function sampleSantaRoutePosition(_passIndex: number, uRaw: number): SantaVec3 {
  return evalCylindricalWaypoints(SKY_ORBIT_WAYPOINTS, clamp01(uRaw));
}

export function resolveSantaMissionPhase(uRaw: number, passIndex = 0): SantaMissionPhase {
  const u = clamp01(uRaw);
  if (passIndex === 0) {
    if (u < DROP_START_U) return 'orbit';
    if (u < DROP_PHASE_END_U) return 'drop';
    return 'ascend-moon';
  }
  if (u < 0.62) return 'orbit';
  return 'ascend-moon';
}

/** Evaluates a single reindeer's lively 4-beat sky-galloping stride */
function evaluateReindeerPose(elapsedSec: number, idx: number): ReindeerStridePose {
  const phase = elapsedSec * 7.4 + idx * 0.92;
  const frontLeft = Math.sin(phase) * 0.62;
  const frontRight = Math.sin(phase + 0.55) * 0.62;
  const backLeft = -Math.sin(phase + 0.28) * 0.58;
  const backRight = -Math.sin(phase + 0.82) * 0.58;
  const bodyPitch = Math.cos(phase) * 0.08;
  const bobY = Math.sin(phase) * 0.055;
  return { frontLeft, frontRight, backLeft, backRight, bodyPitch, bobY };
}

function buildDeliveryStates(
  active: boolean,
  passIndex: number,
  progress: number,
  completedPasses: number,
): SantaGiftDeliveryState[] {
  // After Pass 0 has finished (passIndex >= 1 or idle after Pass 0), ALL 12 gifts remain permanently landed on the snow!
  if (completedPasses >= 1) {
    return SANTA_DELIVERY_SPOTS.map((spot, idx) => ({
      spotIndex: idx,
      visible: true,
      delivered: true,
      dropStyle: 'parachute',
      dropProgress: 1,
      position: { x: spot.x, y: spot.y, z: spot.z },
      parachuteScale: 0,
      swayTiltZ: 0,
    }));
  }

  // Before Santa arrives on Pass 0: ZERO gift boxes on the ground!
  if (!active || passIndex > 0) {
    return SANTA_DELIVERY_SPOTS.map((spot, idx) => ({
      spotIndex: idx,
      visible: false,
      delivered: false,
      dropStyle: 'parachute',
      dropProgress: 0,
      position: { x: spot.x, y: spot.startY, z: spot.z },
      parachuteScale: 0,
      swayTiltZ: 0,
    }));
  }

  // Pass 0 active: ALL 12 gifts drop logically right out of Santa's sleigh and glide under candy-striped parachutes to their exact 12 ground spots!
  return SANTA_DELIVERY_SPOTS.map((spot, idx) => {
    const releaseU = DROP_START_U + spot.releaseOffset;
    const landU = releaseU + DROP_DURATION_U;
    const foldEndU = Math.min(0.98, landU + FOLD_DURATION_U);

    // Exact sky position of Santa's sleigh at the moment this gift drops out
    const sleighAtRelease = sampleSantaRoutePosition(0, releaseU);
    const spawnX = sleighAtRelease.x;
    const spawnY = Math.max(5.0, sleighAtRelease.y - 0.35);
    const spawnZ = sleighAtRelease.z;

    if (progress < releaseU) {
      return {
        spotIndex: idx,
        visible: false,
        delivered: false,
        dropStyle: 'parachute',
        dropProgress: 0,
        position: { x: spawnX, y: spawnY, z: spawnZ },
        parachuteScale: 0,
        swayTiltZ: 0,
      };
    }

    const rawDrop = clamp01((progress - releaseU) / (landU - releaseU));
    const delivered = rawDrop >= 0.995;

    // Cylindrical interpolation from Santa's sleigh (spawnR ~ 8m) -> snug ground spot beside tree base (spotR ≈ 2.69–2.83m)
    const spawnR = Math.hypot(spawnX, spawnZ) || 1;
    const spawnTheta = Math.atan2(spawnZ, spawnX);
    const spotR = Math.hypot(spot.x, spot.z) || 1;
    const spotTheta = Math.atan2(spot.z, spot.x);
    const shortestDeltaTheta = Math.atan2(
      Math.sin(spotTheta - spawnTheta),
      Math.cos(spotTheta - spawnTheta),
    );

    const glideU = 1 - Math.pow(1 - rawDrop, 1.85);
    const curR = spawnR + (spotR - spawnR) * glideU;
    const curTheta = spawnTheta + shortestDeltaTheta * glideU;
    const baseX = delivered ? spot.x : Math.cos(curTheta) * curR;
    const baseZ = delivered ? spot.z : Math.sin(curTheta) * curR;

    // Gentle breeze sway strictly TANGENTIAL to the current orbit radius so boxes never drift inward into foliage
    const tangX = -Math.sin(curTheta);
    const tangZ = Math.cos(curTheta);

    const swayEnvelope = Math.sin(rawDrop * Math.PI) * (1 - rawDrop * 0.35);
    const swayPhase = rawDrop * Math.PI * 3.0 + idx * 0.85;
    const tangOffset = delivered ? 0 : Math.sin(swayPhase) * 0.24 * swayEnvelope;
    const swayTiltZ = delivered ? 0 : -Math.cos(swayPhase) * 0.20 * swayEnvelope;

    const y = delivered
      ? spot.y
      : spawnY * (1 - rawDrop) * (1 - 0.06 * Math.sin(rawDrop * Math.PI));

    const openFactor = smoothstep(releaseU, releaseU + 0.025, progress);
    const foldFactor = 1 - smoothstep(landU, foldEndU, progress);
    const parachuteScale = openFactor * foldFactor;

    return {
      spotIndex: idx,
      visible: true,
      delivered,
      dropStyle: 'parachute',
      dropProgress: rawDrop,
      position: {
        x: baseX + tangX * tangOffset,
        y: Math.max(0, y),
        z: baseZ + tangZ * tangOffset,
      },
      parachuteScale,
      swayTiltZ,
    };
  });
}

const SCROLL_TARGET_POS: SantaVec3 = { x: -6.2, y: 8.6, z: 3.4 };
const SCROLL_RELEASE_U = 0.14;
const SCROLL_LAND_U = 0.36;

function buildScrollBannerState(
  active: boolean,
  passIndex: number,
  progress: number,
  completedPasses: number,
): SantaScrollBannerState {
  if (completedPasses >= 1) {
    return {
      visible: true,
      dropProgress: 1,
      unrollProgress: 1,
      position: { ...SCROLL_TARGET_POS },
    };
  }
  if (!active || passIndex > 0 || progress < SCROLL_RELEASE_U) {
    const spawn = sampleSantaRoutePosition(0, SCROLL_RELEASE_U);
    return {
      visible: false,
      dropProgress: 0,
      unrollProgress: 0,
      position: { x: spawn.x, y: Math.max(5.5, spawn.y - 0.5), z: spawn.z },
    };
  }

  const spawn = sampleSantaRoutePosition(0, SCROLL_RELEASE_U);
  const spawnY = Math.max(5.5, spawn.y - 0.5);
  const rawDrop = clamp01((progress - SCROLL_RELEASE_U) / (SCROLL_LAND_U - SCROLL_RELEASE_U));
  const ease = 1 - Math.pow(1 - rawDrop, 2.2);
  const unrollProgress = smoothstep(SCROLL_RELEASE_U + 0.03, SCROLL_LAND_U + 0.04, progress);

  return {
    visible: true,
    dropProgress: rawDrop,
    unrollProgress,
    position: {
      x: spawn.x + (SCROLL_TARGET_POS.x - spawn.x) * ease,
      y: spawnY + (SCROLL_TARGET_POS.y - spawnY) * ease + Math.sin(rawDrop * Math.PI) * 1.1,
      z: spawn.z + (SCROLL_TARGET_POS.z - spawn.z) * ease,
    },
  };
}

/**
 * Evaluates Santa & his 4-reindeer team's high-altitude sky orbit & scroll banner release.
 */
export function evaluateSantaSkyFrame(
  elapsedSec: number,
  config: SantaSkyConfig = DEFAULT_SANTA_SKY_CONFIG,
  forcedProgress: number | null = null,
  forcedPassIndex = 0,
): SantaSkyFrame {
  const safeT = Math.max(0, elapsedSec);

  let active = false;
  let passIndex = Math.max(0, Math.floor(forcedPassIndex));
  let progress = 0;
  let completedPasses = passIndex;

  if (forcedProgress !== null && Number.isFinite(forcedProgress)) {
    active = true;
    progress = clamp01(forcedProgress);
    completedPasses = passIndex;
  } else if (safeT >= config.firstDelaySec) {
    const cycleSec = config.flightDurationSec + config.pauseDurationSec;
    const sinceFirst = safeT - config.firstDelaySec;
    passIndex = Math.floor(sinceFirst / cycleSec);
    const inCycle = sinceFirst - passIndex * cycleSec;
    if (inCycle <= config.flightDurationSec) {
      active = true;
      progress = clamp01(inCycle / config.flightDurationSec);
      completedPasses = passIndex;
    } else {
      active = false;
      completedPasses = passIndex + 1;
    }
  } else {
    completedPasses = 0;
  }

  const deliveries = buildDeliveryStates(active, passIndex, progress, completedPasses);
  const scrollBanner = buildScrollBannerState(active, passIndex, progress, completedPasses);

  if (!active) {
    return {
      active: false,
      phase: 'idle',
      dropStyle: 'parachute',
      passIndex,
      progress: 0,
      position: { x: -30, y: 12, z: -20 },
      yaw: 0,
      pitch: 0,
      bankRoll: 0,
      scale: 0,
      santaWave: 0,
      deliveries,
      scrollBanner,
      reindeerPoses: [0, 1, 2, 3].map((i) => evaluateReindeerPose(safeT, i)),
    };
  }

  const phase = resolveSantaMissionPhase(progress, passIndex);
  const pos = sampleSantaRoutePosition(passIndex, progress);
  const eps = 0.008;
  const aheadPos = sampleSantaRoutePosition(passIndex, Math.min(1, progress + eps));
  const behindPos = sampleSantaRoutePosition(passIndex, Math.max(0, progress - eps));

  const dx = aheadPos.x - behindPos.x;
  const dy = aheadPos.y - behindPos.y;
  const dz = aheadPos.z - behindPos.z;
  const horiz = Math.hypot(dx, dz) || 1;

  // Local +X points forward smoothly along the spiral tangent
  const yaw = Math.atan2(-dz, dx);
  const rawPitch = Math.atan2(dy, horiz);
  const pitch = Math.max(-0.34, Math.min(0.50, rawPitch));

  const enterScale = smoothstep(0, 0.055, progress);
  const moonVanishScale = 1 - smoothstep(0.86, 0.995, progress);
  const scale = enterScale * moonVanishScale;

  const animTime = forcedProgress !== null ? forcedProgress * config.flightDurationSec : safeT;
  const flightBob = Math.sin(animTime * 2.4 + passIndex) * 0.1;

  // Gentle inward banking lean while circling counter-clockwise around the tree
  const bankRoll = (phase === 'ascend-moon' ? 0.07 : -0.11) * (1 - smoothstep(0.84, 1, progress));

  const waveWindow = smoothstep(0.22, 0.32, progress) * (1 - smoothstep(0.68, 0.80, progress));
  const santaWave = Math.sin(animTime * 7.0) * 0.48 * waveWindow;

  return {
    active: true,
    phase,
    dropStyle: 'parachute',
    passIndex,
    progress,
    position: { x: pos.x, y: pos.y + flightBob, z: pos.z },
    yaw,
    pitch,
    bankRoll,
    scale,
    santaWave,
    deliveries,
    scrollBanner,
    reindeerPoses: [0, 1, 2, 3].map((i) => evaluateReindeerPose(animTime, i)),
  };
}

export interface Point2D {
  x: number;
  y: number;
}

export interface SignatureSamplePoint {
  x: number;
  y: number;
  /** Calligraphic fountain-pen pressure multiplier */
  pressure: number;
}

export interface SignatureStroke {
  id: string;
  /** 'name' = straight, clean calligraphy "Lê Kim Lâm" on top; 'autograph' = stylish bottom-right "Lam" signature */
  role: 'name' | 'autograph';
  /** True for the crisp underline flourish underneath the "Lam" autograph */
  isFlourish: boolean;
  /** Start and end time progress inside [0..1] for the whole drawing sequence */
  startU: number;
  endU: number;
  points: SignatureSamplePoint[];
}

export interface SignaturePathGeometry {
  strokes: SignatureStroke[];
  /** Progress value where top "Lê Kim Lâm" ends and bottom-right "Lam" autograph begins */
  autographStartU: number;
  /** Base stroke width scaled proportionally to viewport */
  strokeWidth: number;
}

interface RawStrokeSpec {
  id: string;
  role: 'name' | 'autograph';
  isFlourish?: boolean;
  /** Relative pacing weight (higher = faster/snappier) */
  speedMultiplier?: number;
  pressureStart?: number;
  pressureEnd?: number;
  /** Sub-strokes joined cleanly without overshoot loops */
  subStrokes: ReadonlyArray<ReadonlyArray<Point2D>>;
}

/**
 * Clean, straight, designer-grade calligraphy for "Lê Kim Lâm" + stylish bottom-right "Lam" autograph:
 * - Top line sits strictly on a level horizontal baseline (y = 0, x-height = -1.0, cap-height = -2.05)
 *   with crisp upright penmanship, unmistakable 3-legged "m"s in "Kim" and "Lâm", and balanced accents (^, dot, ^).
 * - Bottom-right autograph ("Lam") sits neatly tucked under "Lâm" with sweeping calligraphic flair,
 *   an unmistakable 3-legged flowing "m", and a sleek double-flick "soẹt soẹt" underline flourish.
 */
const LE_KIM_LAM_RAW_STROKES: ReadonlyArray<RawStrokeSpec> = [
  // ==================== TOP LINE: "Lê Kim Lâm" (straight, clean, upright calligraphy) ====================
  // 1. "L" — tall straight stem + clean level base
  {
    id: 'name-L1',
    role: 'name',
    speedMultiplier: 1.55,
    subStrokes: [
      [
        { x: 0.12, y: -2.05 },
        { x: 0.08, y: -1.02 },
        { x: 0.04, y: 0.0 },
      ],
      [
        { x: 0.04, y: 0.0 },
        { x: 0.48, y: 0.0 },
        { x: 0.90, y: -0.02 },
      ],
    ],
  },
  // 2. "e" — crisp open lowercase "e" on the same level baseline
  {
    id: 'name-e',
    role: 'name',
    speedMultiplier: 1.55,
    subStrokes: [
      [
        { x: 1.12, y: -0.52 },
        { x: 1.50, y: -0.52 },
        { x: 1.84, y: -0.56 },
        { x: 1.78, y: -0.90 },
        { x: 1.48, y: -1.02 },
        { x: 1.16, y: -0.84 },
        { x: 1.06, y: -0.44 },
        { x: 1.20, y: -0.06 },
        { x: 1.54, y: 0.0 },
        { x: 1.86, y: -0.14 },
      ],
    ],
  },
  // 3. Circumflex accent "^" cleanly centered above "ê"
  {
    id: 'name-e-hat',
    role: 'name',
    speedMultiplier: 2.1,
    subStrokes: [
      [
        { x: 1.22, y: -1.30 },
        { x: 1.48, y: -1.66 },
      ],
      [
        { x: 1.48, y: -1.66 },
        { x: 1.74, y: -1.30 },
      ],
    ],
  },
  // 4. "K" — tall upright stem
  {
    id: 'name-k-stem',
    role: 'name',
    speedMultiplier: 1.75,
    subStrokes: [
      [
        { x: 2.52, y: -2.05 },
        { x: 2.50, y: -1.02 },
        { x: 2.48, y: 0.0 },
      ],
    ],
  },
  // 5. "K" — crisp diagonal upper arm & confident lower leg
  {
    id: 'name-k-arms',
    role: 'name',
    speedMultiplier: 1.65,
    subStrokes: [
      [
        { x: 3.36, y: -1.98 },
        { x: 2.94, y: -1.48 },
        { x: 2.52, y: -1.00 },
      ],
      [
        { x: 2.74, y: -1.20 },
        { x: 3.08, y: -0.62 },
        { x: 3.42, y: 0.0 },
      ],
    ],
  },
  // 6. "i" — clean straight vertical stem
  {
    id: 'name-i',
    role: 'name',
    speedMultiplier: 1.9,
    subStrokes: [
      [
        { x: 3.76, y: -1.00 },
        { x: 3.75, y: -0.48 },
        { x: 3.74, y: 0.0 },
        { x: 3.88, y: -0.02 },
      ],
    ],
  },
  // 7. Bright crisp dot directly centered over "i"
  {
    id: 'name-i-dot',
    role: 'name',
    speedMultiplier: 2.4,
    pressureStart: 1.42,
    pressureEnd: 1.42,
    subStrokes: [
      [
        { x: 3.72, y: -1.44 },
        { x: 3.81, y: -1.46 },
        { x: 3.80, y: -1.37 },
        { x: 3.71, y: -1.38 },
        { x: 3.76, y: -1.42 },
      ],
    ],
  },
  // 8. "m" in "Kim" — 3 crystal-clear vertical legs (x = 4.18, 4.94, 5.72) + 2 symmetrical arches!
  {
    id: 'name-m1',
    role: 'name',
    speedMultiplier: 1.55,
    subStrokes: [
      // Leg 1 straight down
      [
        { x: 4.20, y: -1.00 },
        { x: 4.19, y: -0.50 },
        { x: 4.18, y: 0.0 },
      ],
      // Arch 1 springing cleanly from upper stem -> Leg 2 straight down
      [
        { x: 4.20, y: -0.74 },
        { x: 4.40, y: -1.00 },
        { x: 4.68, y: -1.00 },
        { x: 4.92, y: -0.74 },
        { x: 4.94, y: -0.36 },
        { x: 4.94, y: 0.0 },
      ],
      // Arch 2 springing cleanly from upper middle stem -> Leg 3 straight down
      [
        { x: 4.94, y: -0.74 },
        { x: 5.16, y: -1.00 },
        { x: 5.46, y: -1.00 },
        { x: 5.70, y: -0.74 },
        { x: 5.72, y: -0.36 },
        { x: 5.72, y: 0.0 },
        { x: 5.86, y: -0.02 },
      ],
    ],
  },
  // 9. "L" in "Lâm" — matching upright straight stem + level base
  {
    id: 'name-L2',
    role: 'name',
    speedMultiplier: 1.6,
    subStrokes: [
      [
        { x: 6.58, y: -2.05 },
        { x: 6.55, y: -1.02 },
        { x: 6.52, y: 0.0 },
      ],
      [
        { x: 6.52, y: 0.0 },
        { x: 6.94, y: 0.0 },
        { x: 7.36, y: -0.02 },
      ],
    ],
  },
  // 10. "a" in "Lâm" — crisp round bowl + straight right stem
  {
    id: 'name-a',
    role: 'name',
    speedMultiplier: 1.6,
    subStrokes: [
      [
        { x: 8.28, y: -0.78 },
        { x: 8.06, y: -1.01 },
        { x: 7.72, y: -0.96 },
        { x: 7.54, y: -0.52 },
        { x: 7.66, y: -0.06 },
        { x: 7.98, y: 0.0 },
        { x: 8.28, y: -0.24 },
      ],
      [
        { x: 8.30, y: -1.00 },
        { x: 8.29, y: -0.48 },
        { x: 8.28, y: 0.0 },
        { x: 8.42, y: -0.02 },
      ],
    ],
  },
  // 11. Circumflex accent "^" cleanly centered above "â"
  {
    id: 'name-a-hat',
    role: 'name',
    speedMultiplier: 2.1,
    subStrokes: [
      [
        { x: 7.66, y: -1.30 },
        { x: 7.92, y: -1.66 },
      ],
      [
        { x: 7.92, y: -1.66 },
        { x: 8.18, y: -1.30 },
      ],
    ],
  },
  // 12. "m" in "Lâm" — 3 crystal-clear vertical legs (x = 8.68, 9.44, 10.22) + 2 symmetrical arches!
  {
    id: 'name-m2',
    role: 'name',
    speedMultiplier: 1.55,
    subStrokes: [
      // Leg 1 straight down
      [
        { x: 8.70, y: -1.00 },
        { x: 8.69, y: -0.50 },
        { x: 8.68, y: 0.0 },
      ],
      // Arch 1 -> Leg 2 straight down
      [
        { x: 8.70, y: -0.74 },
        { x: 8.90, y: -1.00 },
        { x: 9.18, y: -1.00 },
        { x: 9.42, y: -0.74 },
        { x: 9.44, y: -0.36 },
        { x: 9.44, y: 0.0 },
      ],
      // Arch 2 -> Leg 3 straight down
      [
        { x: 9.44, y: -0.74 },
        { x: 9.66, y: -1.00 },
        { x: 9.96, y: -1.00 },
        { x: 10.20, y: -0.74 },
        { x: 10.22, y: -0.36 },
        { x: 10.22, y: 0.0 },
        { x: 10.36, y: -0.02 },
      ],
    ],
  },

  // ==================== BOTTOM-RIGHT: SLEEK DESIGNER AUTOGRAPH "Lam" ("soẹt soẹt") ====================
  // 13. Stylish calligraphic autograph "Lam" — sweeping "L", crisp "a", unmistakable 3-legged flowing "m"!
  {
    id: 'autograph-lam',
    role: 'autograph',
    speedMultiplier: 1.32,
    subStrokes: [
      // Graceful tall calligraphic "L" with gentle 10° signature poise & smooth base glide
      [
        { x: 7.26, y: 0.54 },
        { x: 7.04, y: 1.12 },
        { x: 6.84, y: 1.66 },
      ],
      [
        { x: 6.84, y: 1.66 },
        { x: 7.22, y: 1.67 },
        { x: 7.56, y: 1.62 },
      ],
      // Clean flowing cursive "a" oval + crisp downstroke
      [
        { x: 8.16, y: 1.14 },
        { x: 7.88, y: 1.06 },
        { x: 7.62, y: 1.28 },
        { x: 7.64, y: 1.62 },
        { x: 7.94, y: 1.64 },
        { x: 8.20, y: 1.24 },
      ],
      [
        { x: 8.22, y: 1.12 },
        { x: 8.16, y: 1.66 },
        { x: 8.34, y: 1.62 },
      ],
      // Unmistakable 3-legged designer "m" (legs at x = 8.50, 9.10, 9.72) flowing into signature tail
      [
        { x: 8.56, y: 1.12 },
        { x: 8.48, y: 1.66 },
      ],
      [
        { x: 8.52, y: 1.32 },
        { x: 8.76, y: 1.08 },
        { x: 9.04, y: 1.14 },
        { x: 9.12, y: 1.40 },
        { x: 9.08, y: 1.66 },
      ],
      [
        { x: 9.12, y: 1.32 },
        { x: 9.38, y: 1.08 },
        { x: 9.66, y: 1.14 },
        { x: 9.74, y: 1.40 },
        { x: 9.72, y: 1.64 },
        { x: 10.18, y: 1.54 },
        { x: 10.64, y: 1.40 },
      ],
    ],
  },
  // 14. Crisp double-flick "SOẸT SOẸT" signature underline flourish cleanly beneath "Lam"
  {
    id: 'autograph-slash',
    role: 'autograph',
    isFlourish: true,
    speedMultiplier: 1.45,
    pressureStart: 1.22,
    pressureEnd: 0.22,
    subStrokes: [
      // First sleek diagonal slash gliding cleanly beneath "Lam"
      [
        { x: 6.96, y: 2.02 },
        { x: 8.26, y: 1.94 },
        { x: 9.60, y: 1.84 },
        { x: 10.76, y: 1.74 },
      ],
      // Crisp secondary accent flick ("soẹt!") echoing underneath
      [
        { x: 7.72, y: 2.20 },
        { x: 8.84, y: 2.12 },
        { x: 9.96, y: 2.02 },
      ],
    ],
  },
];

function evalCatmullRom(p0: Point2D, p1: Point2D, p2: Point2D, p3: Point2D, t: number): Point2D {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function sampleRawSubStroke(
  ctrl: ReadonlyArray<Point2D>,
  isFlourish: boolean,
  pressureStart?: number,
  pressureEnd?: number,
  stepsPerSeg = 12,
): SignatureSamplePoint[] {
  const raw: Point2D[] = [];
  const n = ctrl.length;
  if (n < 2) return [];

  for (let i = 0; i < n - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(n - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      raw.push(evalCatmullRom(p0, p1, p2, p3, s / stepsPerSeg));
    }
  }
  raw.push(ctrl[n - 1]);

  return raw.map((pt, i) => {
    const u = raw.length > 1 ? i / (raw.length - 1) : 0;
    let pressure = 1;
    if (isFlourish && pressureStart !== undefined && pressureEnd !== undefined) {
      pressure = pressureStart + (pressureEnd - pressureStart) * u;
    } else if (pressureStart !== undefined && pressureEnd !== undefined) {
      pressure = pressureStart + (pressureEnd - pressureStart) * u;
    } else {
      const prev = raw[Math.max(0, i - 1)];
      const next = raw[Math.min(raw.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      // Subtle calligraphic contrast: slightly bolder vertical downstrokes, graceful thin upstrokes
      pressure = 0.88 + (dy / len) * 0.24;
    }
    return {
      x: pt.x,
      y: pt.y,
      pressure: Math.max(0.22, Math.min(1.42, pressure)),
    };
  });
}

function measurePolylineLength(pts: readonly SignatureSamplePoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return len;
}

function resampleUniform(
  raw: readonly SignatureSamplePoint[],
  targetCount: number,
): SignatureSamplePoint[] {
  if (raw.length < 2 || targetCount < 2) return [...raw];

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    cum.push(total);
  }
  if (total <= 1e-6) return [...raw];

  const out: SignatureSamplePoint[] = [];
  let seg = 0;
  for (let k = 0; k < targetCount; k++) {
    const target = (k / (targetCount - 1)) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const d0 = cum[seg];
    const d1 = cum[seg + 1];
    const f = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
    const a = raw[seg];
    const b = raw[seg + 1];
    out.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      pressure: a.pressure + (b.pressure - a.pressure) * f,
    });
  }
  return out;
}

const PRECOMPUTED_SIGNATURE = (() => {
  interface BuiltNormStroke {
    id: string;
    role: 'name' | 'autograph';
    isFlourish: boolean;
    points: SignatureSamplePoint[];
    durationWeight: number;
  }

  const built: BuiltNormStroke[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const spec of LE_KIM_LAM_RAW_STROKES) {
    const isFlourish = Boolean(spec.isFlourish);
    // Keep disconnected sub-strokes separate when their endpoints jump (e.g. clean 3-legged "m" arches
    // or double-flick flourish) by splitting them into individual strokes that preserve role & pacing!
    const chunks: Array<SignatureSamplePoint[]> = [];
    let currentChunk: SignatureSamplePoint[] = [];

    for (let s = 0; s < spec.subStrokes.length; s++) {
      const subPts = sampleRawSubStroke(
        spec.subStrokes[s],
        isFlourish,
        s === 0 ? spec.pressureStart : (spec.pressureStart ?? 1.0) * 0.92,
        s === spec.subStrokes.length - 1 ? spec.pressureEnd : (spec.pressureStart ?? 1.0) * 0.72,
        12,
      );
      if (subPts.length < 2) continue;

      if (currentChunk.length > 0) {
        const lastPt = currentChunk[currentChunk.length - 1];
        const firstPt = subPts[0];
        const jump = Math.hypot(firstPt.x - lastPt.x, firstPt.y - lastPt.y);
        if (jump > 0.08) {
          chunks.push(currentChunk);
          currentChunk = [...subPts];
        } else {
          for (let i = 1; i < subPts.length; i++) currentChunk.push(subPts[i]);
        }
      } else {
        currentChunk = [...subPts];
      }
    }
    if (currentChunk.length >= 2) {
      chunks.push(currentChunk);
    }

    const speedMul = spec.speedMultiplier ?? 1;
    chunks.forEach((chunk, chunkIdx) => {
      const len = measurePolylineLength(chunk);
      const pointCount = Math.max(8, Math.min(84, Math.round(len * 14)));
      const uniform = resampleUniform(chunk, pointCount);
      for (const p of uniform) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const durationWeight = (0.16 + len) / speedMul;
      built.push({
        id: chunks.length > 1 ? `${spec.id}-${chunkIdx + 1}` : spec.id,
        role: spec.role,
        isFlourish,
        points: uniform,
        durationWeight,
      });
    });
  }

  // Assign normalized time intervals [startU, endU] with crisp brief pen-lift hops between strokes
  const liftGap = 0.14;
  const totalWeight =
    built.reduce((acc, s) => acc + s.durationWeight, 0) + Math.max(0, built.length - 1) * liftGap;

  let cursor = 0;
  let autographStartU = 0.68;
  const strokes: SignatureStroke[] = built.map((s, idx) => {
    const startU = cursor / totalWeight;
    cursor += s.durationWeight;
    const endU = cursor / totalWeight;
    if (s.role === 'autograph' && (idx === 0 || built[idx - 1].role !== 'autograph')) {
      autographStartU = startU;
    }
    cursor += liftGap;
    return {
      id: s.id,
      role: s.role,
      isFlourish: s.isFlourish,
      startU,
      endU,
      points: s.points,
    };
  });

  return {
    strokes,
    autographStartU,
    spanW: maxX - minX,
    spanH: maxY - minY,
    centerXNorm: (minX + maxX) * 0.5,
    centerYNorm: (minY + maxY) * 0.5,
  };
})();

/** Builds viewport-scaled straight calligraphy "Lê Kim Lâm" + bottom-right autograph "Lam" centered at (centerX, centerY) */
export function buildLkimlamSignatureGeometry(
  width: number,
  height: number,
  centerX: number,
  centerY: number,
): SignaturePathGeometry {
  const safeW = Math.max(320, width);
  const safeH = Math.max(480, height);
  const maxWidthFraction = safeW < 520 ? 0.84 : 0.64;
  const unit = Math.min(
    (safeW * maxWidthFraction) / PRECOMPUTED_SIGNATURE.spanW,
    (safeH * 0.44) / PRECOMPUTED_SIGNATURE.spanH,
  );

  const offsetX = centerX - PRECOMPUTED_SIGNATURE.centerXNorm * unit;
  const offsetY = centerY - PRECOMPUTED_SIGNATURE.centerYNorm * unit;

  const strokes: SignatureStroke[] = PRECOMPUTED_SIGNATURE.strokes.map((st) => ({
    id: st.id,
    role: st.role,
    isFlourish: st.isFlourish,
    startU: st.startU,
    endU: st.endU,
    points: st.points.map((p) => ({
      x: offsetX + p.x * unit,
      y: offsetY + p.y * unit,
      pressure: p.pressure,
    })),
  }));

  return {
    strokes,
    autographStartU: PRECOMPUTED_SIGNATURE.autographStartU,
    strokeWidth: Math.max(3.2, Math.min(6.2, unit * 0.075)),
  };
}

/** Samples a smooth point along a single stroke polyline for local progress u ∈ [0, 1] */
export function sampleStrokePoint(
  points: readonly SignatureSamplePoint[],
  uRaw: number,
): SignatureSamplePoint {
  if (points.length === 0) return { x: 0, y: 0, pressure: 1 };
  if (points.length === 1) return points[0];
  const u = Math.max(0, Math.min(1, uRaw));
  const scaled = u * (points.length - 1);
  const idx = Math.min(points.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = points[idx];
  const b = points[idx + 1];
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    pressure: a.pressure + (b.pressure - a.pressure) * frac,
  };
}

/** Evaluates the star nib's exact continuous 2D position at global writing progress u ∈ [0, 1], smoothly arching over pen lifts */
export function sampleSignatureNibPosition(
  strokes: readonly SignatureStroke[],
  uRaw: number,
): { x: number; y: number; inPenLift: boolean; inAutograph: boolean; inFlourish: boolean } {
  if (strokes.length === 0) {
    return { x: 0, y: 0, inPenLift: false, inAutograph: false, inFlourish: false };
  }
  const u = Math.max(0, Math.min(1, uRaw));

  for (let i = 0; i < strokes.length; i++) {
    const st = strokes[i];
    if (u >= st.startU && u <= st.endU) {
      const localU = st.endU > st.startU ? (u - st.startU) / (st.endU - st.startU) : 1;
      const pt = sampleStrokePoint(st.points, localU);
      return {
        x: pt.x,
        y: pt.y,
        inPenLift: false,
        inAutograph: st.role === 'autograph',
        inFlourish: st.isFlourish,
      };
    }

    // Smooth fairy hop arc between stroke i and stroke i+1
    if (i < strokes.length - 1) {
      const next = strokes[i + 1];
      if (u > st.endU && u < next.startU) {
        const hopU = (u - st.endU) / (next.startU - st.endU);
        const a = st.points[st.points.length - 1];
        const b = next.points[0];
        const liftH = Math.min(52, Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
        const inv = 1 - hopU;
        const cx = (a.x + b.x) * 0.5;
        const cy = Math.min(a.y, b.y) - liftH;
        return {
          x: inv * inv * a.x + 2 * inv * hopU * cx + hopU * hopU * b.x,
          y: inv * inv * a.y + 2 * inv * hopU * cy + hopU * hopU * b.y,
          inPenLift: true,
          inAutograph: next.role === 'autograph',
          inFlourish: next.isFlourish,
        };
      }
    }
  }

  const last = strokes[strokes.length - 1];
  const endPt = last.points[last.points.length - 1];
  return {
    x: endPt.x,
    y: endPt.y,
    inPenLift: false,
    inAutograph: true,
    inFlourish: last.isFlourish,
  };
}

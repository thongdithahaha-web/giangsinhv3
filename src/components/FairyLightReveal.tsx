import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface FairyLightRevealProps {
  /** Exact viewport coordinates of the opened 3D gift box top */
  originX: number;
  originY: number;
  durationSec?: number;
  onComplete: () => void;
}

interface SparkleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
  delayMs: number;
  fill: string;
}

const FAIRY_REVEAL_DURATION_MS = 1550;
const TAP_SKIP_GUARD_MS = 900;

/**
 * Curved golden-white fairy light beam launching from an opened 3D gift box up to center screen,
 * trailing twinkling star sparkles before blooming into the 3D Folding Christmas Card.
 */
export function FairyLightReveal({ originX, originY, durationSec = 1.55, onComplete }: FairyLightRevealProps) {
  const safeDurationMs = Math.round(Math.max(0.5, Math.min(4, durationSec)) * 1000);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() =>
    typeof window !== 'undefined'
      ? { vw: window.innerWidth, vh: window.innerHeight }
      : { vw: 1440, vh: 900 },
  );
  const { vw, vh } = viewport;
  const mountedAtRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : 0);
  const completedRef = useRef(false);

  useEffect(() => {
    const sync = () => setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, []);

  const finishOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    mountedAtRef.current = typeof performance !== 'undefined' ? performance.now() : 0;
    completedRef.current = false;

    const timer = window.setTimeout(finishOnce, safeDurationMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        window.clearTimeout(timer);
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [finishOnce, safeDurationMs]);

  // Guard against synthetic mobile tap-through right after tapping the 3D gift box
  const handleManualSkip = useCallback(() => {
    const elapsed =
      typeof performance !== 'undefined' ? performance.now() - mountedAtRef.current : TAP_SKIP_GUARD_MS;
    if (elapsed < TAP_SKIP_GUARD_MS) return;
    finishOnce();
  }, [finishOnce]);

  const geometry = useMemo(() => {
    const isMobile = vw < 640;
    const safeOx = Math.max(28, Math.min(vw - 28, originX));
    const safeOy = Math.max(56, Math.min(vh - 36, originY));
    const targetX = vw * 0.5;
    const targetY = isMobile ? vh * 0.42 : vh * 0.46;

    const dx = targetX - safeOx;
    const dy = safeOy - targetY;
    const swingDir = dx >= 0 ? -1 : 1;
    const lateralSwing = isMobile ? Math.min(vw * 0.24, 82) : 64;
    const verticalLift = Math.max(isMobile ? vh * 0.24 : 135, dy * 0.56);

    // Graceful tall S-curve cubic Bézier sweeping visibly upward even on compact mobile screens
    const c1x = Math.max(24, Math.min(vw - 24, safeOx + dx * 0.14 + swingDir * lateralSwing));
    const c1y = Math.max(36, safeOy - verticalLift);
    const c2x = Math.max(24, Math.min(vw - 24, targetX - dx * 0.18 - swingDir * (lateralSwing * 0.75)));
    const c2y = Math.max(44, targetY + Math.max(isMobile ? 48 : 66, dy * 0.24));

    const pathD = `M ${safeOx.toFixed(1)} ${safeOy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${targetX.toFixed(1)} ${targetY.toFixed(1)}`;

    const sparkles: SparkleSpec[] = [];
    const palette = ['#ffffff', '#fef9c3', '#fde047', '#fed7aa'];
    const count = 30;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.3) / count;
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      const px = omt2 * omt * safeOx + 3 * omt2 * t * c1x + 3 * omt * t2 * c2x + t2 * t * targetX;
      const py = omt2 * omt * safeOy + 3 * omt2 * t * c1y + 3 * omt * t2 * c2y + t2 * t * targetY;
      const angle = i * 2.39996;
      const spread = (isMobile ? 12 : 14) + (i % 4) * (isMobile ? 10 : 12);
      sparkles.push({
        id: i,
        x: px + Math.cos(angle) * spread,
        y: py + Math.sin(angle) * spread,
        size: (isMobile ? 3.8 : 3.2) + (i % 3) * 2.5,
        delayMs: Math.round(t * 860),
        fill: palette[i % palette.length],
      });
    }

    return {
      isMobile,
      safeOx,
      safeOy,
      targetX,
      targetY,
      pathD,
      sparkles,
    };
  }, [originX, originY, vw, vh]);

  return (
    <div
      data-testid="fairy-light-reveal"
      onClick={handleManualSkip}
      role="presentation"
      className="fixed inset-0 z-40 cursor-pointer overflow-hidden select-none"
    >
      <div className="fairy-backdrop-fade absolute inset-0 bg-[#03060f]/68" />

      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="fairyBeamRibbonGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.34" />
            <stop offset="40%" stopColor="#fef08a" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
          </linearGradient>
          <radialGradient id="fairyGoldenOrbGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="30%" stopColor="#fef08a" stopOpacity="0.96" />
            <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <filter id="fairyBeamSoftGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="6.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Warm golden flash + twin shockwave rings right at the popped gift box mouth */}
        <g transform={`translate(${geometry.safeOx.toFixed(1)}, ${geometry.safeOy.toFixed(1)})`}>
          <circle r={geometry.isMobile ? '78' : '70'} fill="url(#fairyGoldenOrbGrad)" className="fairy-origin-flash" />
          <circle
            r={geometry.isMobile ? '42' : '38'}
            fill="none"
            stroke="#fef08a"
            strokeWidth="3"
            opacity="0.88"
            className="fairy-origin-flash"
          />
          <circle
            r={geometry.isMobile ? '22' : '20'}
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            opacity="0.95"
            className="fairy-origin-flash"
          />
        </g>

        {/* Outer soft amber aura ribbon */}
        <path
          d={geometry.pathD}
          fill="none"
          stroke="url(#fairyBeamRibbonGrad)"
          strokeWidth={geometry.isMobile ? '32' : '28'}
          strokeLinecap="round"
          opacity="0.42"
          filter="url(#fairyBeamSoftGlow)"
          pathLength={100}
          className="fairy-beam-stroke"
        />

        {/* Mid golden luminous beam */}
        <path
          d={geometry.pathD}
          fill="none"
          stroke="#fde047"
          strokeWidth={geometry.isMobile ? '12' : '10'}
          strokeLinecap="round"
          opacity="0.86"
          filter="url(#fairyBeamSoftGlow)"
          pathLength={100}
          className="fairy-beam-stroke"
        />

        {/* Crisp incandescent white-gold core */}
        <path
          d={geometry.pathD}
          fill="none"
          stroke="#fffef5"
          strokeWidth={geometry.isMobile ? '5.2' : '4.4'}
          strokeLinecap="round"
          pathLength={100}
          className="fairy-beam-stroke"
        />

        {/* Staggered 4-point fairy sparkles trailing along the curved arc */}
        {geometry.sparkles.map((sp) => (
          <g key={sp.id} transform={`translate(${sp.x.toFixed(1)}, ${sp.y.toFixed(1)})`}>
            <path
              className="fairy-sparkle-pop"
              style={{ animationDelay: `${sp.delayMs}ms` }}
              d={`M 0 ${(-sp.size * 1.65).toFixed(1)} L ${(sp.size * 0.4).toFixed(1)} ${(-sp.size * 0.4).toFixed(1)} L ${(sp.size * 1.65).toFixed(1)} 0 L ${(sp.size * 0.4).toFixed(1)} ${(sp.size * 0.4).toFixed(1)} L 0 ${(sp.size * 1.65).toFixed(1)} L ${(-sp.size * 0.4).toFixed(1)} ${(sp.size * 0.4).toFixed(1)} L ${(-sp.size * 1.65).toFixed(1)} 0 L ${(-sp.size * 0.4).toFixed(1)} ${(-sp.size * 0.4).toFixed(1)} Z`}
              fill={sp.fill}
            />
          </g>
        ))}

        {/* Radiant central starburst bloom where the 3D Folding Card materializes */}
        <g transform={`translate(${geometry.targetX.toFixed(1)}, ${geometry.targetY.toFixed(1)})`}>
          <g className="fairy-center-burst">
            <circle r={geometry.isMobile ? '150' : '168'} fill="url(#fairyGoldenOrbGrad)" />
            <circle
              r={geometry.isMobile ? '78' : '88'}
              fill="none"
              stroke="#fef08a"
              strokeWidth="2.8"
              opacity="0.72"
            />
            <path
              d="M 0 -116 L 11 -15 L 116 0 L 11 15 L 0 116 L -11 15 L -116 0 L -11 -15 Z"
              fill="#fffbeb"
              opacity="0.96"
            />
            <path
              d="M -64 -64 L -7 -7 L 64 -64 L 7 7 L 64 64 L 0 10 L -64 64 L -7 -7 Z"
              fill="#fde047"
              opacity="0.82"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}

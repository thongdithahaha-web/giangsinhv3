import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface SkyHandwritingCelebrationProps {
  line1?: string;
  line2?: string;
  durationSec?: number;
  onClose: () => void;
}

interface DustSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
  color: string,
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.28;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Pure floating sky handwriting animation (no card or frame):
 * writes "Merry Christmas" and "25 Tháng 12 Năm 2026" stroke-by-stroke across the night sky
 * with a glowing golden comet nib and trailing star sparkles.
 */
export function SkyHandwritingCelebration({
  line1 = 'Merry Christmas',
  line2 = '25 Tháng 12 Năm 2026',
  durationSec = 10.0,
  onClose,
}: SkyHandwritingCelebrationProps) {
  const safeDuration = Math.max(4, Math.min(30, Number.isFinite(durationSec) ? durationSec : 10.0));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    const startMs = performance.now();
    let lastMs = startMs;
    let frameId = 0;
    const sparks: DustSpark[] = [];
    const SPARK_PALETTE = ['#ffffff', '#fff2a6', '#ffd54f', '#ff9db5'];

    if (document.fonts) {
      void document.fonts.load('700 56px "Dancing Script"');
    }

    const emitSparks = (x: number, y: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 14 + Math.random() * 44;
        const life = 0.45 + Math.random() * 0.55;
        sparks.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + 12,
          life,
          maxLife: life,
          size: 2.6 + Math.random() * 4.2,
          color: SPARK_PALETTE[(Math.random() * SPARK_PALETTE.length) | 0],
        });
      }
      if (sparks.length > 140) {
        sparks.splice(0, sparks.length - 140);
      }
    };

    const drawWrittenLine = (
      text: string,
      font: string,
      centerX: number,
      baselineY: number,
      progress: number,
      fillStart: string,
      fillEnd: string,
      glowColor: string,
      swayWaveAmp: number,
      elapsed: number,
    ): { nibX: number; nibY: number } | null => {
      if (progress <= 0) return null;
      ctx.save();
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const metrics = ctx.measureText(text);
      const textW = metrics.width;
      const startX = centerX - textW / 2 - 14;
      const endX = centerX + textW / 2 + 14;
      const clamped = Math.max(0, Math.min(1, progress));
      const sweepX = startX + (endX - startX) * clamped;
      const bandH = Math.max(88, swayWaveAmp * 6.5);

      // Progressive feathered reveal mask up to the comet pen nib X position
      ctx.beginPath();
      ctx.rect(0, baselineY - bandH, Math.max(0, sweepX), bandH * 2);
      ctx.clip();

      const grad = ctx.createLinearGradient(startX, baselineY - 26, endX, baselineY + 26);
      grad.addColorStop(0, fillStart);
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(1, fillEnd);

      const pulse = clamped >= 1 ? 14 + Math.sin(elapsed * 2.6) * 4 : 18;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = pulse;
      ctx.fillStyle = grad;
      ctx.fillText(text, centerX, baselineY);

      // Crisp inner highlight stroke for legible handwritten edges over night sky
      ctx.shadowBlur = 0;
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = 'rgba(255, 250, 224, 0.52)';
      ctx.strokeText(text, centerX, baselineY);
      ctx.restore();

      if (clamped > 0.01 && clamped < 0.995) {
        const nibY = baselineY + Math.sin(clamped * Math.PI * 11) * swayWaveAmp;
        return { nibX: sweepX, nibY };
      }
      return null;
    };

    const render = (now: number) => {
      const elapsed = (now - startMs) / 1000;
      const delta = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      // Auto-dismiss after configured durationSec (smooth fade during final 1.2s)
      if (elapsed >= safeDuration) {
        onCloseRef.current();
        return;
      }
      const fadeStart = Math.max(1.5, safeDuration - 1.2);
      const overallAlpha =
        elapsed >= fadeStart
          ? Math.max(0, 1 - (elapsed - fadeStart) / (safeDuration - fadeStart))
          : 1;

      ctx.clearRect(0, 0, vw, vh);
      ctx.save();
      ctx.globalAlpha = overallAlpha;

      const isCompact = vh < 460 || vw < 640;
      const fitSize = (text: string, weight: number, rawSize: number) => {
        ctx.save();
        ctx.font = `${weight} ${Math.round(rawSize)}px "Dancing Script", "Playfair Display", cursive`;
        const w = ctx.measureText(text).width;
        ctx.restore();
        const maxW = Math.max(220, vw - 36);
        return w > maxW ? rawSize * (maxW / w) : rawSize;
      };
      const mainSize = fitSize(
        line1,
        700,
        isCompact ? Math.max(26, Math.min(44, vw * 0.072)) : Math.max(46, Math.min(74, vw * 0.055)),
      );
      const subSize = fitSize(
        line2,
        600,
        isCompact ? Math.max(17, Math.min(26, vw * 0.045)) : Math.max(26, Math.min(42, vw * 0.03)),
      );

      const line1Y = isCompact ? vh * 0.14 : vh * 0.135;
      const line2Y = line1Y + mainSize * 1.02;

      const normT = elapsed / (safeDuration / 10.0);
      const p1 = Math.max(0, Math.min(1, normT / 2.1));
      const p2 = Math.max(0, Math.min(1, (normT - 2.2) / 1.9));
      const pFlourish = Math.max(0, Math.min(1, (normT - 4.15) / 0.5));

      const nib1 = drawWrittenLine(
        line1,
        `700 ${Math.round(mainSize)}px "Dancing Script", "Playfair Display", cursive`,
        vw * 0.5,
        line1Y,
        p1,
        '#ffe07d',
        '#ffd15c',
        'rgba(255, 208, 86, 0.85)',
        isCompact ? 9 : 14,
        elapsed,
      );

      const nib2 = drawWrittenLine(
        line2,
        `600 ${Math.round(subSize)}px "Dancing Script", "Playfair Display", cursive`,
        vw * 0.5,
        line2Y,
        p2,
        '#fff4cf',
        '#ffd978',
        'rgba(255, 226, 130, 0.78)',
        isCompact ? 6 : 9,
        elapsed,
      );

      // Delicate handwritten golden flourish arc underneath line 2
      if (pFlourish > 0) {
        ctx.save();
        ctx.font = `600 ${Math.round(subSize)}px "Dancing Script", "Playfair Display", cursive`;
        const subW = ctx.measureText(line2).width;
        const fx0 = vw * 0.5 - subW * 0.48;
        const fx1 = vw * 0.5 + subW * 0.48;
        const fy = line2Y + subSize * 0.62;
        const curX = fx0 + (fx1 - fx0) * pFlourish;

        ctx.beginPath();
        ctx.moveTo(fx0, fy);
        const steps = 28;
        for (let s = 1; s <= steps; s++) {
          const u = (s / steps) * pFlourish;
          const x = fx0 + (fx1 - fx0) * u;
          const y = fy + Math.sin(u * Math.PI) * 7;
          ctx.lineTo(x, y);
        }
        const fGrad = ctx.createLinearGradient(fx0, fy, fx1, fy);
        fGrad.addColorStop(0, 'rgba(255, 215, 100, 0.15)');
        fGrad.addColorStop(0.5, 'rgba(255, 244, 196, 0.95)');
        fGrad.addColorStop(1, 'rgba(255, 215, 100, 0.2)');
        ctx.strokeStyle = fGrad;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 210, 90, 0.8)';
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();

        if (pFlourish < 0.99) {
          emitSparks(curX, fy + Math.sin(pFlourish * Math.PI) * 7, 2);
          drawFourPointStar(ctx, curX, fy + Math.sin(pFlourish * Math.PI) * 7, 9, 1, '#fffef0');
        }
      }

      const activeNib = nib1 ?? nib2;
      if (activeNib) {
        emitSparks(activeNib.nibX, activeNib.nibY, 3);
        const orb = ctx.createRadialGradient(
          activeNib.nibX,
          activeNib.nibY,
          0,
          activeNib.nibX,
          activeNib.nibY,
          24,
        );
        orb.addColorStop(0, 'rgba(255, 255, 240, 0.98)');
        orb.addColorStop(0.4, 'rgba(255, 224, 118, 0.72)');
        orb.addColorStop(1, 'rgba(255, 200, 70, 0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(activeNib.nibX, activeNib.nibY, 24, 0, Math.PI * 2);
        ctx.fill();
        drawFourPointStar(ctx, activeNib.nibX, activeNib.nibY, 11, 1, '#ffffff');
      }

      // Ambient gentle sparkles around completed handwriting
      if (pFlourish >= 1 && Math.random() < 0.18) {
        emitSparks(
          vw * 0.5 + (Math.random() - 0.5) * Math.min(vw * 0.65, 480),
          line1Y + Math.random() * (line2Y - line1Y + 18),
          1,
        );
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= delta;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * delta;
        sp.y += sp.vy * delta;
        sp.vy += 18 * delta;
        const alpha = (sp.life / sp.maxLife) * overallAlpha;
        drawFourPointStar(ctx, sp.x, sp.y, sp.size * (sp.life / sp.maxLife), alpha, sp.color);
      }

      ctx.restore();
      frameId = requestAnimationFrame(render);
    };

    frameId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [line1, line2, safeDuration]);

  return (
    <div
      data-testid="sky-handwriting-celebration"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="h-full w-full" />
      <button
        type="button"
        onClick={onClose}
        aria-label="Ẩn dòng chữ Giáng sinh"
        title="Ẩn dòng chữ"
        className="pointer-events-auto fixed top-[max(0.65rem,env(safe-area-inset-top))] right-[max(3.25rem,calc(env(safe-area-inset-right)+2.75rem))] flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#050b1e]/45 text-white/75 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white lg:top-3 lg:right-3"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

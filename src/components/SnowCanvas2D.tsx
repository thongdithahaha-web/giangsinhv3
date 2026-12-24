import { useEffect, useRef } from 'react';

interface SnowCanvas2DProps {
  theme: 'light' | 'dark';
  density?: number;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
}

export function SnowCanvas2D({ theme, density = 65 }: SnowCanvas2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const flakes: Flake[] = Array.from({ length: density }, (_, i) => ({
      x: ((i * 197.3) % 1000) / 1000 * width,
      y: ((i * 353.7) % 1000) / 1000 * height,
      r: theme === 'dark' ? 1.4 + (i % 5) * 0.75 : 2 + (i % 5) * 0.85,
      vy: 0.45 + (i % 7) * 0.16,
      vx: ((i % 5) - 2) * 0.14,
      phase: i * 0.63,
      alpha: theme === 'dark' ? 0.35 + (i % 5) * 0.13 : 0.45 + (i % 4) * 0.14,
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    let rafId = 0;
    let time = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      time += 0.016;

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += f.vx + Math.sin(time + f.phase) * 0.32;
        if (f.y > height + 10) {
          f.y = -10;
          f.x = (f.x + width) % width;
        }
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        if (theme === 'dark') {
          ctx.fillStyle = `rgba(235, 246, 255, ${f.alpha})`;
        } else {
          ctx.fillStyle = `rgba(116, 162, 212, ${f.alpha * 0.55})`;
        }
        ctx.fill();
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
    };
  }, [theme, density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}

import * as THREE from 'three';

const dataUrlCache = new Map<string, string>();

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  innerColor: string,
  outerColor: string,
) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowDots(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, count: number) {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 3.2;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPineSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  width: number,
  height: number,
  color: string,
) {
  ctx.fillStyle = color;
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const t1 = (i + 1) / tiers;
    const yBottom = baseY - t0 * height * 0.72;
    const yTop = baseY - t1 * height - height * 0.08;
    const halfW = (width * 0.5) * (1 - t0 * 0.65);
    ctx.beginPath();
    ctx.moveTo(cx, yTop);
    ctx.lineTo(cx - halfW, yBottom);
    ctx.lineTo(cx + halfW, yBottom);
    ctx.closePath();
    ctx.fill();
  }
}

function paintArtwork(ctx: CanvasRenderingContext2D, artKey: string, w: number, h: number) {
  ctx.save();
  if (artKey === 'lantern-street' || artKey === 'passcode-portrait') {
    // Warm winter evening lantern corridor inspired by festive Asian/winter night street
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#091124');
    sky.addColorStop(0.45, '#192340');
    sky.addColorStop(1, '#3b242c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Perspective stone corridor floor
    const floor = ctx.createLinearGradient(0, h * 0.52, 0, h);
    floor.addColorStop(0, '#362d38');
    floor.addColorStop(1, '#68595f');
    ctx.fillStyle = floor;
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.52);
    ctx.lineTo(w * 0.66, h * 0.52);
    ctx.lineTo(w * 1.1, h);
    ctx.lineTo(-w * 0.1, h);
    ctx.closePath();
    ctx.fill();

    // Left & right glowing shop eaves
    ctx.fillStyle = '#201824';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.14);
    ctx.lineTo(w * 0.38, h * 0.44);
    ctx.lineTo(w * 0.38, h * 0.62);
    ctx.lineTo(0, h * 0.85);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w, h * 0.14);
    ctx.lineTo(w * 0.62, h * 0.44);
    ctx.lineTo(w * 0.62, h * 0.62);
    ctx.lineTo(w, h * 0.85);
    ctx.closePath();
    ctx.fill();

    // Warm glowing shopfronts & red wooden columns
    for (let i = 0; i < 5; i++) {
      const t = i / 4.4;
      const lx = w * (0.04 + t * 0.3);
      const rx = w * (0.96 - t * 0.3);
      const yTop = h * (0.24 + t * 0.22);
      const colH = h * (0.48 - t * 0.26);
      const colW = Math.max(4, w * (0.022 - t * 0.012));

      // Warm window glow
      drawSoftGlow(ctx, lx + colW * 2, yTop + colH * 0.4, colH * 0.45, 'rgba(255, 208, 128, 0.5)', 'rgba(255, 160, 80, 0)');
      drawSoftGlow(ctx, rx - colW * 2, yTop + colH * 0.4, colH * 0.45, 'rgba(255, 208, 128, 0.5)', 'rgba(255, 160, 80, 0)');

      ctx.fillStyle = '#a82936';
      ctx.fillRect(lx, yTop, colW, colH);
      ctx.fillRect(rx - colW, yTop, colW, colH);

      // Hanging festive lanterns
      const ly = yTop + colH * 0.15;
      drawSoftGlow(ctx, lx + colW * 1.4, ly, 26 * (1 - t * 0.5), 'rgba(255, 224, 150, 0.9)', 'rgba(255, 160, 60, 0)');
      drawSoftGlow(ctx, rx - colW * 1.4, ly, 26 * (1 - t * 0.5), 'rgba(255, 224, 150, 0.9)', 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(lx + colW * 1.4, ly, 7 * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.arc(rx - colW * 1.4, ly, 7 * (1 - t * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }

    // String lights crisscrossing overhead
    ctx.strokeStyle = 'rgba(255, 228, 160, 0.5)';
    ctx.lineWidth = 2;
    for (let j = 0; j < 4; j++) {
      const t = j / 3.5;
      const y = h * (0.18 + t * 0.24);
      const x1 = w * (0.05 + t * 0.28);
      const x2 = w * (0.95 - t * 0.28);
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.quadraticCurveTo(w * 0.5, y + 24 * (1 - t * 0.4), x2, y);
      ctx.stroke();

      for (let k = 1; k <= 5; k++) {
        const u = k / 6;
        const bx = x1 + (x2 - x1) * u;
        const by = y + Math.sin(u * Math.PI) * 18 * (1 - t * 0.4);
        drawSoftGlow(ctx, bx, by, 14, 'rgba(255, 240, 185, 0.85)', 'rgba(255, 190, 90, 0)');
      }
    }

    // Cozy couple / smiling winter silhouette with warm scarf & snow-dusted coat in foreground
    const cx = w * 0.5;
    const baseY = h * 0.98;
    drawSoftGlow(ctx, cx, h * 0.62, w * 0.34, 'rgba(255, 220, 165, 0.22)', 'rgba(255, 200, 120, 0)');
    // Warm cream winter coat silhouette
    ctx.fillStyle = '#efe6da';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h * 0.14, w * 0.19, h * 0.23, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(cx + w * 0.21, baseY);
    ctx.lineTo(cx - w * 0.21, baseY);
    ctx.closePath();
    ctx.fill();

    // Inner dark sweater + crimson holiday scarf
    ctx.fillStyle = '#242230';
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.08, baseY - h * 0.33);
    ctx.lineTo(cx + w * 0.08, baseY - h * 0.33);
    ctx.lineTo(cx + w * 0.06, baseY);
    ctx.lineTo(cx - w * 0.06, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#c8343f';
    ctx.beginPath();
    ctx.roundRect(cx - w * 0.1, baseY - h * 0.36, w * 0.2, h * 0.055, 12);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx + w * 0.03, baseY - h * 0.33, w * 0.055, h * 0.15, 8);
    ctx.fill();

    // Hair & warm portrait face
    ctx.fillStyle = '#201924';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h * 0.44, w * 0.115, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - w * 0.11, baseY - h * 0.44, w * 0.22, h * 0.1);

    ctx.fillStyle = '#f8d8c2';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h * 0.43, w * 0.078, h * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft bangs
    ctx.fillStyle = '#201924';
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.46, w * 0.082, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();

    // Rosy cheeks & happy smile
    drawSoftGlow(ctx, cx - w * 0.042, baseY - h * 0.415, w * 0.025, 'rgba(235, 118, 125, 0.55)', 'rgba(235, 118, 125, 0)');
    drawSoftGlow(ctx, cx + w * 0.042, baseY - h * 0.415, w * 0.025, 'rgba(235, 118, 125, 0.55)', 'rgba(235, 118, 125, 0)');
    ctx.strokeStyle = '#332226';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    // Happy curved eyes
    ctx.beginPath();
    ctx.arc(cx - w * 0.03, baseY - h * 0.435, w * 0.014, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + w * 0.03, baseY - h * 0.435, w * 0.014, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    // Warm smile
    ctx.strokeStyle = '#b4484d';
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.41, w * 0.024, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();

    drawSnowDots(ctx, w, h, 2512, 42);
  } else if (artKey === 'cozy-fireplace') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a1512');
    bg.addColorStop(1, '#542318');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Hearth arch
    ctx.fillStyle = '#3c1e19';
    ctx.fillRect(w * 0.16, h * 0.18, w * 0.68, h * 0.66);
    ctx.fillStyle = '#170a08';
    ctx.beginPath();
    ctx.roundRect(w * 0.26, h * 0.34, w * 0.48, h * 0.48, [80, 80, 0, 0]);
    ctx.fill();

    // Warm fire glow
    drawSoftGlow(ctx, w * 0.5, h * 0.66, w * 0.44, 'rgba(255, 175, 65, 0.9)', 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = '#ff962e';
    ctx.beginPath();
    ctx.moveTo(w * 0.38, h * 0.78);
    ctx.quadraticCurveTo(w * 0.44, h * 0.46, w * 0.5, h * 0.42);
    ctx.quadraticCurveTo(w * 0.57, h * 0.52, w * 0.62, h * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffe58c';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.78);
    ctx.quadraticCurveTo(w * 0.5, h * 0.54, w * 0.56, h * 0.78);
    ctx.closePath();
    ctx.fill();

    // Mantle + stockings
    ctx.fillStyle = '#6e3b28';
    ctx.fillRect(w * 0.1, h * 0.16, w * 0.8, h * 0.06);
    const stockingColors = ['#c92a35', '#1d6b45', '#d99a26'];
    stockingColors.forEach((col, i) => {
      const sx = w * (0.28 + i * 0.22);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(sx - 12, h * 0.22, 24, 52, 8);
      ctx.fill();
      ctx.fillStyle = '#fff5e6';
      ctx.fillRect(sx - 14, h * 0.22, 28, 12);
    });

    // Two cocoa mugs on wooden table foreground
    ctx.fillStyle = '#3b2016';
    ctx.fillRect(0, h * 0.82, w, h * 0.18);
    [w * 0.36, w * 0.64].forEach((mx, i) => {
      ctx.fillStyle = i === 0 ? '#d83842' : '#f4eee1';
      ctx.beginPath();
      ctx.roundRect(mx - 22, h * 0.72, 44, 48, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 246, 232, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx - 4, h * 0.69);
      ctx.quadraticCurveTo(mx - 12, h * 0.62, mx, h * 0.57);
      ctx.stroke();
    });
  } else if (artKey === 'moonlit-skating') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#071738');
    sky.addColorStop(0.58, '#17386b');
    sky.addColorStop(1, '#a9cde8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Luminous moon
    drawSoftGlow(ctx, w * 0.76, h * 0.22, w * 0.24, 'rgba(255, 250, 224, 0.9)', 'rgba(180, 215, 255, 0)');
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.22, w * 0.085, 0, Math.PI * 2);
    ctx.fill();

    // Distant pines
    drawPineSilhouette(ctx, w * 0.14, h * 0.64, w * 0.2, h * 0.34, '#0c2340');
    drawPineSilhouette(ctx, w * 0.3, h * 0.63, w * 0.15, h * 0.26, '#102b4d');
    drawPineSilhouette(ctx, w * 0.85, h * 0.65, w * 0.22, h * 0.36, '#0c2340');

    // Ice rink oval
    const ice = ctx.createLinearGradient(0, h * 0.6, 0, h);
    ice.addColorStop(0, '#cde5f7');
    ice.addColorStop(1, '#eef7ff');
    ctx.fillStyle = ice;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // Moon reflection on ice
    drawSoftGlow(ctx, w * 0.74, h * 0.78, w * 0.22, 'rgba(255, 250, 220, 0.55)', 'rgba(255, 250, 220, 0)');

    // String lights above rink
    for (let i = 0; i < 8; i++) {
      const lx = w * (0.08 + i * 0.12);
      const ly = h * 0.42 + Math.sin((i / 7) * Math.PI) * 28;
      drawSoftGlow(ctx, lx, ly, 16, 'rgba(255, 224, 130, 0.95)', 'rgba(255, 190, 80, 0)');
    }

    // Two joyful skater silhouettes holding hands
    [w * 0.44, w * 0.56].forEach((sx, idx) => {
      ctx.fillStyle = idx === 0 ? '#1b2c4c' : '#9c2938';
      ctx.beginPath();
      ctx.ellipse(sx, h * 0.73, 14, 24, idx === 0 ? -0.1 : 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe5cf';
      ctx.beginPath();
      ctx.arc(sx, h * 0.64, 10, 0, Math.PI * 2);
      ctx.fill();
    });
    drawSnowDots(ctx, w, h, 3311, 55);
  } else if (artKey === 'christmas-market') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0c1836');
    sky.addColorStop(0.6, '#28264c');
    sky.addColorStop(1, '#5c3c31');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Wooden market stalls
    [0.18, 0.52, 0.84].forEach((pos, idx) => {
      const cx = w * pos;
      ctx.fillStyle = '#573322';
      ctx.fillRect(cx - w * 0.13, h * 0.46, w * 0.26, h * 0.36);
      // Warm interior glow
      drawSoftGlow(ctx, cx, h * 0.6, w * 0.16, 'rgba(255, 205, 110, 0.9)', 'rgba(255, 150, 50, 0)');
      // Snowy pitched roof
      ctx.fillStyle = idx === 1 ? '#b22934' : '#24583c';
      ctx.beginPath();
      ctx.moveTo(cx, h * 0.3);
      ctx.lineTo(cx - w * 0.16, h * 0.48);
      ctx.lineTo(cx + w * 0.16, h * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f2f7fc';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.15, h * 0.47);
      ctx.lineTo(cx, h * 0.31);
      ctx.lineTo(cx + w * 0.15, h * 0.47);
      ctx.stroke();
    });

    // Cobblestone snowy plaza
    ctx.fillStyle = '#dce8f2';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    // Big market Christmas tree in center back
    drawPineSilhouette(ctx, w * 0.5, h * 0.55, w * 0.22, h * 0.42, '#144d32');
    drawSoftGlow(ctx, w * 0.5, h * 0.14, 24, 'rgba(255, 232, 120, 1)', 'rgba(255, 200, 70, 0)');
    drawSnowDots(ctx, w, h, 4412, 48);
  } else if (artKey === 'pine-cabin') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#071c33');
    sky.addColorStop(0.65, '#1b4768');
    sky.addColorStop(1, '#d8ebf7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Aurora ribbon
    drawSoftGlow(ctx, w * 0.35, h * 0.22, w * 0.38, 'rgba(110, 230, 195, 0.26)', 'rgba(110, 230, 195, 0)');
    drawSoftGlow(ctx, w * 0.7, h * 0.28, w * 0.34, 'rgba(130, 185, 255, 0.24)', 'rgba(130, 185, 255, 0)');

    // Forest backdrop
    drawPineSilhouette(ctx, w * 0.15, h * 0.72, w * 0.24, h * 0.44, '#0c303a');
    drawPineSilhouette(ctx, w * 0.82, h * 0.74, w * 0.26, h * 0.48, '#0c303a');

    // Snow hill
    ctx.fillStyle = '#e7f2fa';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.92, w * 0.72, h * 0.28, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Cozy log cabin
    ctx.fillStyle = '#5c3726';
    ctx.fillRect(w * 0.34, h * 0.54, w * 0.32, h * 0.22);
    // Warm glowing windows
    drawSoftGlow(ctx, w * 0.43, h * 0.64, 34, 'rgba(255, 214, 115, 0.95)', 'rgba(255, 165, 55, 0)');
    drawSoftGlow(ctx, w * 0.57, h * 0.64, 34, 'rgba(255, 214, 115, 0.95)', 'rgba(255, 165, 55, 0)');
    ctx.fillStyle = '#ffe599';
    ctx.fillRect(w * 0.39, h * 0.6, w * 0.08, h * 0.08);
    ctx.fillRect(w * 0.53, h * 0.6, w * 0.08, h * 0.08);

    // Snow-laden roof
    ctx.fillStyle = '#f5faff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.38);
    ctx.lineTo(w * 0.28, h * 0.56);
    ctx.lineTo(w * 0.72, h * 0.56);
    ctx.closePath();
    ctx.fill();
    drawSnowDots(ctx, w, h, 5590, 50);
  } else {
    // starry-wish
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040d26');
    sky.addColorStop(0.65, '#122959');
    sky.addColorStop(1, '#263f73');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Giant glowing Christmas star
    drawSoftGlow(ctx, w * 0.5, h * 0.34, w * 0.36, 'rgba(255, 224, 120, 0.95)', 'rgba(255, 190, 70, 0)');
    ctx.fillStyle = '#fff3b8';
    ctx.beginPath();
    const spikes = 5;
    const outerR = w * 0.095;
    const innerR = w * 0.042;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = w * 0.5 + Math.cos(angle) * r;
      const y = h * 0.34 + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    // Snowy ridge & glowing gifts
    ctx.fillStyle = '#dbe9f6';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.95, w * 0.75, h * 0.25, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Three festive gifts
    const gifts = [
      { x: w * 0.34, y: h * 0.71, s: 44, col: '#c92a35', rib: '#ffd166' },
      { x: w * 0.5, y: h * 0.69, s: 52, col: '#1f539c', rib: '#f7f7f7' },
      { x: w * 0.66, y: h * 0.72, s: 42, col: '#1e7a48', rib: '#e63946' },
    ];
    gifts.forEach((g) => {
      ctx.fillStyle = g.col;
      ctx.fillRect(g.x - g.s / 2, g.y, g.s, g.s * 0.85);
      ctx.fillStyle = g.rib;
      ctx.fillRect(g.x - 4, g.y, 8, g.s * 0.85);
      ctx.fillRect(g.x - g.s / 2, g.y + g.s * 0.36, g.s, 7);
    });
    drawSnowDots(ctx, w, h, 8821, 68);
  }

  // Subtle warm film vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.24, w * 0.5, h * 0.5, w * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6, 10, 22, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function getMemoryArtworkDataUrl(artKey: string, width = 420, height = 520): string {
  const cacheKey = `${artKey}_${width}x${height}`;
  const cached = dataUrlCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  paintArtwork(ctx, artKey, width, height);
  const url = canvas.toDataURL('image/jpeg', 0.88);
  dataUrlCache.set(cacheKey, url);
  return url;
}

export function createPolaroidTexture(
  artKey: string,
  title: string,
  customImageUrl?: string,
  anisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 310;
  const ctx = canvas.getContext('2d')!;

  const drawFrame = (img?: HTMLImageElement) => {
    // Warm polaroid paper card
    ctx.fillStyle = '#faf8f4';
    ctx.fillRect(0, 0, 256, 310);

    // Subtle paper border shadow
    ctx.strokeStyle = '#e5dfd5';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 252, 306);

    // Inner photo area
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, 18, 220, 226);
    ctx.clip();
    if (img) {
      const scale = Math.max(220 / img.width, 226 / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, 18 + (220 - dw) / 2, 18 + (226 - dh) / 2, dw, dh);
    } else {
      ctx.translate(18, 18);
      paintArtwork(ctx, artKey, 220, 226);
    }
    ctx.restore();

    // Caption line on bottom margin
    ctx.fillStyle = '#334155';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    const shortTitle = title.length > 22 ? `${title.slice(0, 21)}…` : title;
    ctx.fillText(shortTitle, 128, 281);
  };

  drawFrame();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;

  if (customImageUrl) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      drawFrame(img);
      texture.needsUpdate = true;
    };
    img.src = customImageUrl;
  }

  return texture;
}

export function createRadialGlowTexture(colorHex: string): THREE.CanvasTexture {
  // Chỉ chấp nhận #rrggbb; nếu không, `${hex}55` sẽ thành màu không hợp lệ và addColorStop ném lỗi.
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#ffffff';
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, safeHex);
  grad.addColorStop(0.62, `${safeHex}55`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSnowBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  let s = 1225;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 18;
    const lum = Math.floor(105 + rand() * 55);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${lum},${lum},${lum},0.35)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 24, 52, 0.55)');
  grad.addColorStop(0.55, 'rgba(14, 34, 72, 0.22)');
  grad.addColorStop(1, 'rgba(14, 34, 72, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  return texture;
}

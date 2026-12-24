export interface RecordedExperienceVideo {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: string;
  durationSec: number;
}

export interface RecorderOverlayMeta {
  stage: 'passcode' | 'intro' | 'scene';
  introSubtitle?: string;
  letterTitle?: string;
  letterBody?: string;
  letterSender?: string;
}

const RECORDER_WIDTH = 1280;
const RECORDER_HEIGHT = 720;
const COMPOSITE_INTERVAL_MS = 33; // ~30 fps
const MAX_CHUNKS = 2400; // cap (~10 min at 250ms timeslice)

function pickSupportedMimeType(): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: '', extension: 'webm' };
  }
  const candidates: Array<{ mimeType: string; extension: string }> = [
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // Ignore probe error
    }
  }
  return { mimeType: '', extension: 'webm' };
}

function drawCoverCanvas(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  targetW: number,
  targetH: number,
) {
  const sw = source.width;
  const sh = source.height;
  if (sw <= 0 || sh <= 0) return;
  const scale = Math.max(targetW / sw, targetH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (targetW - dw) * 0.5;
  const dy = (targetH - dh) * 0.5;
  ctx.drawImage(source, dx, dy, dw, dh);
}

class ExperienceCanvasRecorder {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId = 0;
  private lastCompositeMs = 0;
  private startedAtMs = 0;
  private mimeType = 'video/webm';
  private extension = 'webm';
  private active = false;
  private lastObjectUrl: string | null = null;
  private overlayMeta: RecorderOverlayMeta = { stage: 'passcode' };

  setOverlayMeta(patch: Partial<RecorderOverlayMeta>) {
    this.overlayMeta = { ...this.overlayMeta, ...patch };
  }

  isSupported(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const probe = document.createElement('canvas') as HTMLCanvasElement & {
      captureStream?: (fps?: number) => MediaStream;
    };
    return typeof MediaRecorder !== 'undefined' && typeof probe.captureStream === 'function';
  }

  isRecording(): boolean {
    return this.active && this.recorder !== null && this.recorder.state === 'recording';
  }

  start(): boolean {
    if (!this.isSupported()) return false;
    if (this.isRecording()) return true;

    this.dispose();

    const canvas = document.createElement('canvas') as HTMLCanvasElement & {
      captureStream: (fps?: number) => MediaStream;
    };
    canvas.width = RECORDER_WIDTH;
    canvas.height = RECORDER_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const picked = pickSupportedMimeType();
    this.mimeType = picked.mimeType || 'video/webm';
    this.extension = picked.extension;

    let stream: MediaStream;
    try {
      stream = canvas.captureStream(30);
    } catch {
      return false;
    }

    let recorder: MediaRecorder;
    try {
      recorder = picked.mimeType
        ? new MediaRecorder(stream, { mimeType: picked.mimeType, videoBitsPerSecond: 2_800_000 })
        : new MediaRecorder(stream);
    } catch {
      return false;
    }

    this.canvas = canvas;
    this.ctx = ctx;
    this.chunks = [];
    this.recorder = recorder;
    this.startedAtMs = performance.now();
    this.lastCompositeMs = 0;
    this.active = true;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0 && this.chunks.length < MAX_CHUNKS) {
        this.chunks.push(ev.data);
      }
    };

    try {
      recorder.start(250);
    } catch {
      this.dispose();
      return false;
    }

    const loop = (now: number) => {
      if (!this.active) return;
      if (now - this.lastCompositeMs >= COMPOSITE_INTERVAL_MS) {
        this.lastCompositeMs = now;
        this.drawCompositeFrame();
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.drawCompositeFrame();
    this.rafId = requestAnimationFrame(loop);
    return true;
  }

  private drawCompositeFrame() {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = RECORDER_WIDTH;
    const h = RECORDER_HEIGHT;

    ctx.fillStyle = '#050b1e';
    ctx.fillRect(0, 0, w, h);

    const root = document.querySelector('[data-stage]') as HTMLElement | null;
    if (root) {
      const canvases = Array.from(root.querySelectorAll('canvas'));
      for (const c of canvases) {
        const rect = c.getBoundingClientRect();
        if (rect.width < 20 || rect.height < 20) continue;
        try {
          drawCoverCanvas(ctx, c, w, h);
        } catch {
          // Ignore tainted/unready canvas frame
        }
      }
    }

    // Draw stylized overlay snapshots for DOM-driven moments so nothing is blank
    if (this.overlayMeta.stage === 'intro') {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, 340);
      grad.addColorStop(0, 'rgba(255, 224, 130, 0.24)');
      grad.addColorStop(1, 'rgba(5, 11, 30, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      if (this.overlayMeta.introSubtitle) {
        ctx.fillStyle = 'rgba(255, 244, 214, 0.92)';
        ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(this.overlayMeta.introSubtitle, w * 0.5, h * 0.88);
      }
    }

    const fairyEl = document.querySelector('[data-testid="fairy-light-reveal"]');
    if (fairyEl) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.46, 10, w * 0.5, h * 0.46, 260);
      g.addColorStop(0, 'rgba(255, 250, 210, 0.72)');
      g.addColorStop(0.45, 'rgba(251, 191, 36, 0.28)');
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    const letterEl = document.querySelector('[data-testid="letter-modal-dialog"]');
    if (letterEl && this.overlayMeta.letterTitle) {
      ctx.fillStyle = 'rgba(3, 6, 15, 0.56)';
      ctx.fillRect(0, 0, w, h);

      const cardW = 540;
      const cardH = 380;
      const cx = (w - cardW) * 0.5;
      const cy = (h - cardH) * 0.5;
      ctx.fillStyle = '#faf6ee';
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx, cy, cardW, cardH, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#a61b2b';
      ctx.font = 'bold 26px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.overlayMeta.letterTitle.slice(0, 44), w * 0.5, cy + 58);

      ctx.fillStyle = '#362b25';
      ctx.font = '18px "Plus Jakarta Sans", sans-serif';
      const words = (this.overlayMeta.letterBody || '').split(/\s+/);
      const lines: string[] = [];
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (test.length > 46) {
          lines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
        if (lines.length >= 6) break;
      }
      if (cur && lines.length < 6) lines.push(cur);
      lines.forEach((line, idx) => {
        ctx.fillText(line, w * 0.5, cy + 115 + idx * 32);
      });

      if (this.overlayMeta.letterSender) {
        ctx.fillStyle = '#a61b2b';
        ctx.font = 'italic bold 20px Georgia, serif';
        ctx.fillText(`✦ ${this.overlayMeta.letterSender} ✦`, w * 0.5, cy + cardH - 36);
      }
    }
  }

  async stopAndBuildVideo(): Promise<RecordedExperienceVideo> {
    if (!this.recorder) {
      throw new Error('Chưa có dữ liệu ghi hình cho phiên xem này.');
    }
    const recorder = this.recorder;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    const durationSec = Math.max(1, Math.round((performance.now() - this.startedAtMs) / 1000));

    if (recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        const fallback = window.setTimeout(resolve, 1500);
        recorder.onstop = () => {
          window.clearTimeout(fallback);
          resolve();
        };
        try {
          recorder.stop();
        } catch {
          window.clearTimeout(fallback);
          resolve();
        }
      });
    }

    const finalMime = recorder.mimeType || this.mimeType || 'video/webm';
    const ext = finalMime.includes('mp4') ? 'mp4' : this.extension;
    const blob = new Blob(this.chunks, { type: finalMime });
    if (blob.size === 0) {
      throw new Error('Không thu được khung hình video nào. Hãy thử lại trên trình duyệt Chrome hoặc Edge.');
    }

    if (this.lastObjectUrl) {
      URL.revokeObjectURL(this.lastObjectUrl);
    }
    const url = URL.createObjectURL(blob);
    this.lastObjectUrl = url;
    this.recorder = null;
    this.chunks = [];

    return {
      blob,
      url,
      mimeType: finalMime,
      extension: ext,
      durationSec,
    };
  }

  dispose() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.recorder = null;
    this.chunks = [];
    this.canvas = null;
    this.ctx = null;
    if (this.lastObjectUrl) {
      URL.revokeObjectURL(this.lastObjectUrl);
      this.lastObjectUrl = null;
    }
  }
}

export const experienceRecorder = new ExperienceCanvasRecorder();

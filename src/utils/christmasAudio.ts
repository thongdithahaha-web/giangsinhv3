// Real-time synced Christmas audio engine:
// Plays ONLY admin-uploaded or linked tracks (kappa.lol cloud, Vercel Blob, HTTPS URL, local disk, and IndexedDB cache).
// Zero built-in default music — stays silent until admin activates a track.
// Synced via SSE on Node servers, smart polling on Vercel Serverless, and BroadcastChannel across local tabs.
import { getAudioBlobFromIdb, normalizeCloudAudioLink } from './audioCloudUpload';
import { createDefaultSfxConfig, sceneSfx, type CustomGiftSfxConfig } from './sceneSfx';
import { createDefaultSystemExperienceConfig, type SystemExperienceConfig } from './systemExperience';

/** Computes ducked background volume cleanly from base volume and active duck multipliers. */
export function computeEffectiveMusicVolume(
  baseVolume: number,
  duckReasons: ReadonlyMap<string, number>,
): number {
  const safeBase = Number.isFinite(baseVolume) ? Math.min(1, Math.max(0, baseVolume)) : 0.72;
  let minScale = 1;
  for (const scale of duckReasons.values()) {
    if (Number.isFinite(scale)) {
      minScale = Math.min(minScale, Math.min(1, Math.max(0, scale)));
    }
  }
  return Math.min(1, Math.max(0, Math.round(safeBase * minScale * 1000) / 1000));
}

export interface SyncedTrackItem {
  id: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  url?: string;
  source?: 'local' | 'blob' | 'cloudinary' | 'url';
  sha256?: string;
}

export interface SyncedMusicConfig {
  activeTrackId: string;
  volume: number;
  updatedAt: string;
  tracks: SyncedTrackItem[];
  sfx?: CustomGiftSfxConfig;
  experience?: SystemExperienceConfig;
}

type ConfigListener = (cfg: SyncedMusicConfig) => void;

class ChristmasMusicBox {
  private ctx: AudioContext | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private currentAudioSrc = '';
  private activeObjectUrl: string | null = null;
  private isPlaying = false;
  private eventSource: EventSource | null = null;
  private pollTimerId: number | null = null;
  private channel: BroadcastChannel | null = null;
  private syncStarted = false;
  private listeners = new Set<ConfigListener>();

  private config: SyncedMusicConfig = {
    activeTrackId: '',
    volume: 0.72,
    updatedAt: '',
    tracks: [],
    sfx: createDefaultSfxConfig(),
    experience: createDefaultSystemExperienceConfig(),
  };
  private giftOverrideTrack: { url: string; title: string; volume: number } | null = null;
  private giftSilenceBackground = false;
  private duckReasons = new Map<string, number>();
  private currentDuckScale = 1;
  private targetDuckScale = 1;
  private duckRafId: number | null = null;

  constructor() {
    sceneSfx.setMusicBridge({
      isBackgroundPlaying: () => this.isPlaying && this.hasActiveTrack(),
      setEventDuck: (active, scale) => {
        this.setDuckReason('sfx-event', active ? scale : null);
      },
    });
  }

  private getBaseVolume(): number {
    const raw = this.giftOverrideTrack ? this.giftOverrideTrack.volume : this.config.volume;
    return Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0.72;
  }

  private applyAudioVolume() {
    if (!this.audioEl) return;
    this.audioEl.volume = Math.min(1, Math.max(0, this.getBaseVolume() * this.currentDuckScale));
  }

  setDuckReason(reason: string, scale: number | null) {
    if (scale === null || !Number.isFinite(scale) || scale >= 0.999) {
      this.duckReasons.delete(reason);
    } else {
      this.duckReasons.set(reason, Math.min(1, Math.max(0, scale)));
    }

    let nextTarget = 1;
    for (const val of this.duckReasons.values()) {
      nextTarget = Math.min(nextTarget, val);
    }
    this.targetDuckScale = nextTarget;

    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
      this.currentDuckScale = nextTarget;
      this.applyAudioVolume();
      return;
    }

    if (this.duckRafId !== null) {
      window.cancelAnimationFrame(this.duckRafId);
      this.duckRafId = null;
    }

    const startScale = this.currentDuckScale;
    const endScale = nextTarget;
    if (Math.abs(endScale - startScale) < 0.005) {
      this.currentDuckScale = endScale;
      this.applyAudioVolume();
      return;
    }
    const durationMs = endScale < startScale ? 220 : 480;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.currentDuckScale = startScale + (endScale - startScale) * eased;
      this.applyAudioVolume();
      if (t < 1) {
        this.duckRafId = window.requestAnimationFrame(step);
      } else {
        this.duckRafId = null;
      }
    };
    this.duckRafId = window.requestAnimationFrame(step);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      el.volume = this.config.volume;
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private getActiveCustomTrack(): SyncedTrackItem | null {
    if (this.giftOverrideTrack && this.giftOverrideTrack.url) {
      return {
        id: 'gift-custom-track',
        title: this.giftOverrideTrack.title || 'Nhạc Giáng sinh tùy chỉnh',
        filename: 'gift-custom-track.mp3',
        mimeType: 'audio/mpeg',
        sizeBytes: 0,
        uploadedAt: '',
        url: this.giftOverrideTrack.url,
        source: 'url',
      };
    }
    if (this.giftSilenceBackground) return null;
    if (!this.config.activeTrackId) return null;
    return this.config.tracks.find((t) => t.id === this.config.activeTrackId) ?? null;
  }

  setGiftOverrideTrack(track: { url: string; title?: string; volume?: number } | 'silence' | null) {
    if (track === 'silence') {
      this.giftOverrideTrack = null;
      this.giftSilenceBackground = true;
    } else if (!track || !track.url.trim()) {
      this.giftOverrideTrack = null;
      this.giftSilenceBackground = false;
    } else {
      this.giftSilenceBackground = false;
      this.giftOverrideTrack = {
        url: track.url.trim(),
        title: track.title?.trim() || 'Nhạc Giáng sinh tùy chỉnh',
        volume:
          typeof track.volume === 'number' && Number.isFinite(track.volume)
            ? Math.min(1, Math.max(0, track.volume))
            : this.config.volume,
      };
    }
    if (this.isPlaying) {
      this.stopPlaybackOnly();
      this.beginPlaybackForCurrentConfig();
    }
  }

  private playBellTone(freq: number, durationSec: number, gainPeak = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scaledPeak = Math.max(0.001, gainPeak * Math.max(0.15, this.config.volume));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(scaledPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, now);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.05);
    osc2.stop(now + durationSec + 0.05);
  }

  playKeyTone(digitIndex: number) {
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0];
    const freq = scale[Math.abs(digitIndex) % scale.length];
    this.playBellTone(freq, 0.24, 0.06);
  }

  playUnlockChime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      window.setTimeout(() => this.playBellTone(f, 0.72, 0.075), idx * 90);
    });
  }

  private fetchLatestConfig() {
    void fetch('/api/music/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SyncedMusicConfig | null) => {
        if (data && typeof data.activeTrackId === 'string') {
          this.applySyncedConfig(data, false);
        }
      })
      .catch(() => {});
  }

  private ensurePollingFallback() {
    if (typeof window === 'undefined' || this.pollTimerId !== null) return;
    this.pollTimerId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.fetchLatestConfig();
      }
    }, 5000);
  }

  /** Connects to server SSE stream + BroadcastChannel + serverless polling fallback */
  initLiveSync() {
    if (typeof window === 'undefined' || this.syncStarted) return;
    this.syncStarted = true;

    this.fetchLatestConfig();

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel('christmas-music-sync');
        ch.onmessage = (ev: MessageEvent) => {
          const data = ev.data as SyncedMusicConfig | null;
          if (data && typeof data.activeTrackId === 'string') {
            this.applySyncedConfig(data, false);
          }
        };
        this.channel = ch;
      } catch {
        // Ignore BroadcastChannel unavailability
      }
    }

    if (typeof EventSource !== 'undefined') {
      try {
        const es = new EventSource('/api/music/events');
        es.addEventListener('music-updated', (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data) as SyncedMusicConfig;
            if (parsed && typeof parsed.activeTrackId === 'string') {
              this.applySyncedConfig(parsed, false);
            }
          } catch {
            // Ignore malformed event
          }
        });
        es.onerror = () => {
          // On Vercel Serverless, SSE closes cleanly after snapshot; fall back smoothly to polling
          es.close();
          this.eventSource = null;
          this.ensurePollingFallback();
        };
        this.eventSource = es;
      } catch {
        this.ensurePollingFallback();
      }
    } else {
      this.ensurePollingFallback();
    }
  }

  applySyncedConfig(next: SyncedMusicConfig, broadcastLocal = true) {
    const prevSfxJson = JSON.stringify(this.config.sfx ?? null);
    const nextSfxJson = JSON.stringify(next.sfx ?? null);
    const prevExpJson = JSON.stringify(this.config.experience ?? null);
    const nextExpJson = JSON.stringify(next.experience ?? null);
    const prevTracksJson = JSON.stringify(this.config.tracks);
    const nextTracksJson = JSON.stringify(next.tracks);
    if (
      next.activeTrackId === this.config.activeTrackId &&
      next.volume === this.config.volume &&
      prevTracksJson === nextTracksJson &&
      prevSfxJson === nextSfxJson &&
      prevExpJson === nextExpJson
    ) {
      return;
    }

    const prevTrackId = this.config.activeTrackId;
    this.config = next;

    if (broadcastLocal && this.channel) {
      try {
        this.channel.postMessage(next);
      } catch {
        // Ignore broadcast error
      }
    }

    this.applyAudioVolume();

    // If audio is currently enabled and active track changed, switch seamlessly right now
    if (this.isPlaying && prevTrackId !== next.activeTrackId) {
      this.stopPlaybackOnly();
      this.beginPlaybackForCurrentConfig();
    }

    this.listeners.forEach((cb) => cb(this.config));
  }

  subscribeConfig(listener: ConfigListener): () => void {
    this.listeners.add(listener);
    listener(this.config);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getConfig(): SyncedMusicConfig {
    return this.config;
  }

  hasActiveTrack(): boolean {
    return this.getActiveCustomTrack() !== null;
  }

  private stopPlaybackOnly() {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private beginPlaybackForCurrentConfig() {
    const customTrack = this.getActiveCustomTrack();
    if (!customTrack) {
      this.stopPlaybackOnly();
      return;
    }

    const el = this.ensureAudioEl();
    if (!el) return;
    const normalizedRemote =
      customTrack.url && (customTrack.url.startsWith('https://') || customTrack.url.startsWith('/api/'))
        ? customTrack.url.startsWith('https://')
          ? normalizeCloudAudioLink(customTrack.url) || customTrack.url
          : customTrack.url
        : `/api/music/files/${encodeURIComponent(customTrack.filename)}`;

    if (this.currentAudioSrc !== normalizedRemote) {
      this.currentAudioSrc = normalizedRemote;
      el.src = normalizedRemote;
      el.currentTime = 0;
    }
    this.applyAudioVolume();
    void el.play().catch(async () => {
      // Fallback: check IndexedDB cache on this device (matching lkimlam_audio_db pattern)
      const cachedBlob =
        (customTrack.url ? await getAudioBlobFromIdb(customTrack.url) : null) ||
        (await getAudioBlobFromIdb(customTrack.id));
      if (cachedBlob && this.isPlaying) {
        if (this.activeObjectUrl) URL.revokeObjectURL(this.activeObjectUrl);
        this.activeObjectUrl = URL.createObjectURL(cachedBlob);
        this.currentAudioSrc = this.activeObjectUrl;
        el.src = this.activeObjectUrl;
        el.currentTime = 0;
        void el.play().catch(() => {});
      }
    });
  }

  start() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.beginPlaybackForCurrentConfig();
  }

  stop() {
    this.isPlaying = false;
    this.stopPlaybackOnly();
  }

  toggle(): boolean {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  getPlaying(): boolean {
    return this.isPlaying;
  }
}

export const christmasMusicBox = new ChristmasMusicBox();

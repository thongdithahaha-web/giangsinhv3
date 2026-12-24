// Studio-grade procedural Web Audio SFX engine + pure deterministic cue evaluators for:
// 1. Fairy conjuring golden key & unlocking keyhole (IntroSplash)
// 2. Enchanted storybook double doors swinging open (IntroSplash)
// 3. Starlight signature writing ("Lê Kim Lâm" + "Lam"), 2-loop orbit & burst (StarlightAwakeningOverlay)
// 4. Santa Claus & 4 reindeer stereo sky flyby sleigh bells + jovial "Ho Ho Ho" + Vietnamese speech
// 5. Gift box shake/rattle, crisp lid POP & rising golden fairy light beam (ChristmasScene3D)
// Supports per-slot custom audio files or HTTPS URLs (managed in /admin) with seamless procedural fallback.

import { getAudioBlobFromIdb, normalizeCloudAudioLink } from './audioCloudUpload.ts';

export const SANTA_SPEECH_TEXT = 'Ho ho ho! Hãy nhận những hộp quà này nhé!';

export type CustomSfxSlot =
  | 'giftOpen'
  | 'fireworks'
  | 'santaSleigh'
  | 'santaVoice'
  | 'fairyKey'
  | 'doorOpen'
  | 'signature'
  | 'keypadUnlock';

export interface SfxMusicBridge {
  isBackgroundPlaying: () => boolean;
  setEventDuck: (active: boolean, duckScale: number) => void;
}

export const CUSTOM_SFX_SLOTS: ReadonlyArray<{
  id: CustomSfxSlot;
  label: string;
  description: string;
}> = [
  {
    id: 'giftOpen',
    label: 'Mở hộp quà',
    description: 'Tiếng lắc hộp, bật nắp POP & chùm ánh sáng tiên mở thiệp chúc mừng',
  },
  {
    id: 'fireworks',
    label: 'Pháo hoa & Nổ rực rỡ',
    description: 'Tiếng tên lửa phóng lên trời, tiếng nổ trầm vang & nổ lách tách của pháo hoa 3D',
  },
  {
    id: 'santaSleigh',
    label: 'Ông già Noel & tuần lộc đi ngang qua',
    description: 'Tiếng chuông xe trượt tuyết stereo trái → phải, nhịp vó tuần lộc & gió tuyết',
  },
  {
    id: 'santaVoice',
    label: 'Giọng nói Ông già Noel',
    description: 'Tiếng cười "Ho ho ho!" & câu nói tiếng Việt "Hãy nhận những hộp quà này nhé!"',
  },
  {
    id: 'fairyKey',
    label: 'Thần tiên biến ra chìa khóa',
    description: 'Bụi tiên lấp lánh, đàn hạc pha lê & tiếng tra chìa mở ổ khóa vàng',
  },
  {
    id: 'doorOpen',
    label: 'Tiếng mở cánh cửa cổ tích',
    description: 'Tiếng bật chốt, bản lề cửa gỗ mở chậm ấm áp & luồng sáng vàng ùa ra',
  },
  {
    id: 'signature',
    label: 'Tiếng viết chữ ký ánh sao',
    description: 'Nét bút ánh sao lướt chữ "Lê Kim Lâm", "Lam", 2 vòng sao & bung sáng 3D',
  },
  {
    id: 'keypadUnlock',
    label: 'Tiếng bấm phím & mở khóa mật mã',
    description: 'Tiếng chuông khi bấm phím số và âm thanh mở khóa màn hình mật mã',
  },
];

export interface CustomGiftSfxConfig {
  enabled: boolean;
  volume: number; // 0..1 master SFX volume
  santaVoiceEnabled: boolean;
  santaSpeechText?: string;
  customUrls: Partial<Record<CustomSfxSlot, string>>;
  slotVolumes?: Partial<Record<CustomSfxSlot, number>>; // 0..1 per-slot multiplier
  slotEnabled?: Partial<Record<CustomSfxSlot, boolean>>; // true by default per slot
}

export function createDefaultSfxConfig(): CustomGiftSfxConfig {
  return {
    enabled: true,
    volume: 0.88,
    santaVoiceEnabled: true,
    santaSpeechText: SANTA_SPEECH_TEXT,
    customUrls: {},
    slotVolumes: {},
    slotEnabled: {},
  };
}

export function normalizeSfxVolume(val: unknown, fallback = 0.88): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(1, Math.max(0, Math.round(val * 100) / 100));
}

/** Pure helper checking if a specific SFX slot is active given global and per-slot toggles */
export function isSfxSlotEnabled(cfg: CustomGiftSfxConfig, slot: CustomSfxSlot): boolean {
  if (!cfg.enabled) return false;
  if (slot === 'santaVoice' && !cfg.santaVoiceEnabled) return false;
  if (cfg.slotEnabled && cfg.slotEnabled[slot] === false) return false;
  return true;
}

/** Pure helper computing effective 0..1 volume for a specific SFX slot */
export function resolveSfxSlotVolume(cfg: CustomGiftSfxConfig, slot: CustomSfxSlot): number {
  if (!isSfxSlotEnabled(cfg, slot)) return 0;
  const master = normalizeSfxVolume(cfg.volume, 0.88);
  const slotMul =
    cfg.slotVolumes && typeof cfg.slotVolumes[slot] === 'number'
      ? normalizeSfxVolume(cfg.slotVolumes[slot], 1)
      : 1;
  return Math.min(1, Math.max(0, Math.round(master * slotMul * 1000) / 1000));
}

/** Builds the safe same-origin Vietnamese TTS URL for Santa's default spoken phrase */
export function buildSantaTtsUrl(rawText: string): string {
  const spoken = extractSpokenSantaLine(rawText).slice(0, 130);
  return `/api/tts/santa?text=${encodeURIComponent(spoken)}`;
}

/** Strips redundant leading "Ho ho ho!" when our warm vocal formant laugh plays right before TTS */
export function extractSpokenSantaLine(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return 'Hãy nhận những hộp quà này nhé!';
  const stripped = trimmed.replace(/^(ho[\s,!.]*){2,4}/i, '').trim();
  return stripped || trimmed;
}

/** Picks the clearest natural Vietnamese voice when multiple SpeechSynthesis voices exist */
export function pickBestVietnameseVoiceIndex(
  voices: ReadonlyArray<{ lang: string; name: string }>,
): number {
  let fallbackVi = -1;
  for (let i = 0; i < voices.length; i++) {
    const lang = (voices[i].lang || '').toLowerCase();
    const name = (voices[i].name || '').toLowerCase();
    if (!lang.startsWith('vi')) continue;
    if (fallbackVi === -1) fallbackVi = i;
    if (
      name.includes('namminh') ||
      name.includes('google') ||
      name.includes('hoaimy') ||
      name.includes('linh') ||
      name.includes('natural')
    ) {
      return i;
    }
  }
  return fallbackVi;
}

export interface IntroSfxFiredState {
  fairyConjure: boolean;
  keyUnlock: boolean;
  doorOpen: boolean;
}

export type IntroSfxCue = 'fairy-conjure' | 'key-unlock' | 'door-open';

export interface IntroFrameCueInput {
  keyMagicRingAlpha: number;
  keyUnlockFlash: number;
  doorOpenProgress: number;
}

/** Pure helper determining which one-shot IntroSplash SFX cues should fire on this frame */
export function collectIntroSfxCues(
  input: IntroFrameCueInput,
  fired: IntroSfxFiredState,
): IntroSfxCue[] {
  const cues: IntroSfxCue[] = [];
  if (!fired.fairyConjure && input.keyMagicRingAlpha > 0.08) {
    fired.fairyConjure = true;
    cues.push('fairy-conjure');
  }
  if (!fired.keyUnlock && input.keyUnlockFlash > 0.22) {
    fired.keyUnlock = true;
    cues.push('key-unlock');
  }
  if (!fired.doorOpen && input.doorOpenProgress > 0.03) {
    fired.doorOpen = true;
    cues.push('door-open');
  }
  return cues;
}

export interface AwakeningSfxState {
  lastSparkleBucket: number;
  autographTriggered: boolean;
  lastShakeBucket: number;
  burstTriggered: boolean;
}

export type AwakeningSfxCue =
  | 'signature-sparkle'
  | 'autograph-sweep'
  | 'star-shake'
  | 'star-burst';

export interface AwakeningFrameCueInput {
  phase: 'pitch-dark' | 'converging' | 'writing' | 'shaking' | 'bursting';
  signatureProgress: number;
  shakeIntensity: number;
  elapsedSec: number;
}

/** Pure helper determining which signature / shake / burst SFX cues should fire on this frame */
export function collectAwakeningSfxCues(
  input: AwakeningFrameCueInput,
  state: AwakeningSfxState,
): AwakeningSfxCue[] {
  const cues: AwakeningSfxCue[] = [];

  if (input.phase === 'writing' && input.signatureProgress > 0.01 && input.signatureProgress < 0.995) {
    const bucket = Math.floor(input.signatureProgress * 14);
    if (bucket > state.lastSparkleBucket) {
      state.lastSparkleBucket = bucket;
      cues.push('signature-sparkle');
    }
    if (!state.autographTriggered && input.signatureProgress >= 0.62) {
      state.autographTriggered = true;
      cues.push('autograph-sweep');
    }
  }

  if (input.phase === 'shaking' && input.shakeIntensity > 0.08) {
    const shakeBucket = Math.floor(input.elapsedSec * 6.5);
    if (shakeBucket > state.lastShakeBucket) {
      state.lastShakeBucket = shakeBucket;
      cues.push('star-shake');
    }
  }

  if (input.phase === 'bursting' && !state.burstTriggered) {
    state.burstTriggered = true;
    cues.push('star-burst');
  }

  return cues;
}

/** Pure helper deciding when Santa's festive speech bubble should appear above the sleigh */
export function shouldShowSantaSpeech(
  active: boolean,
  _passIndex: number,
  progress: number,
): boolean {
  return active && progress >= 0.08 && progress <= 0.64;
}

/** Pure helper ensuring Santa flyby sleigh-bells & speech trigger once per pass */
export function shouldTriggerSantaPassSfx(
  active: boolean,
  passIndex: number,
  progress: number,
  lastTriggeredPass: number,
): boolean {
  if (!active) return false;
  if (passIndex === lastTriggeredPass) return false;
  return progress >= 0.07 && progress <= 0.72;
}

function normalizeSfxPlayableUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/')) return trimmed;
  // Convert Google Drive share links cleanly to direct download stream
  const driveMatch = /^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (driveMatch) {
    return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
  }
  return normalizeCloudAudioLink(trimmed) || trimmed;
}

class SceneSfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlockBound = false;
  private customConfig: CustomGiftSfxConfig = createDefaultSfxConfig();
  private santaSpeechText: string = SANTA_SPEECH_TEXT;
  private activeHtmlAudio = new Set<HTMLAudioElement>();
  private activeObjectUrls = new Set<string>();
  private signatureCustomPlayed = false;
  private customFireworksActiveUntil = 0;
  private lastFireworkLaunchAt = 0;
  private lastFireworkCrackleAt = 0;
  private musicBridge: SfxMusicBridge | null = null;
  private eventDuckTimer: number | null = null;
  private eventDuckUntil = 0;
  private eventDuckScale = 1;

  constructor() {
    this.bindAutoUnlock();
  }

  setMusicBridge(bridge: SfxMusicBridge | null) {
    this.musicBridge = bridge;
  }

  private eventBoostMultiplier(): number {
    return this.musicBridge?.isBackgroundPlaying() ? 1.24 : 1;
  }

  private clearEventDuckIfIdle() {
    if (typeof window === 'undefined') return;
    if (this.activeHtmlAudio.size > 0) return;
    if (Date.now() < this.eventDuckUntil) return;
    this.eventDuckScale = 1;
    this.musicBridge?.setEventDuck(false, 1);
  }

  private pulseEventDuck(holdMs: number, duckScale = 0.22) {
    if (typeof window === 'undefined' || this.muted || !this.customConfig.enabled) return;
    const nowMs = Date.now();
    this.eventDuckUntil = Math.max(this.eventDuckUntil, nowMs + holdMs);
    this.eventDuckScale = Math.min(this.eventDuckScale, duckScale);
    this.musicBridge?.setEventDuck(true, this.eventDuckScale);

    if (this.eventDuckTimer !== null) {
      window.clearTimeout(this.eventDuckTimer);
    }
    const waitMs = Math.max(120, this.eventDuckUntil - nowMs + 40);
    this.eventDuckTimer = window.setTimeout(() => {
      this.eventDuckTimer = null;
      this.clearEventDuckIfIdle();
    }, waitMs);
  }

  private bindAutoUnlock() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const resume = () => {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      try {
        if ('speechSynthesis' in window) {
          window.speechSynthesis.getVoices();
        }
      } catch {
        // Ignore
      }
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('keydown', resume, { passive: true });
  }

  configure(next: Partial<CustomGiftSfxConfig> | null | undefined, santaText?: string) {
    const def = createDefaultSfxConfig();
    if (!next) {
      this.customConfig = def;
    } else {
      this.customConfig = {
        enabled: typeof next.enabled === 'boolean' ? next.enabled : def.enabled,
        volume: normalizeSfxVolume(next.volume, def.volume),
        santaVoiceEnabled:
          typeof next.santaVoiceEnabled === 'boolean'
            ? next.santaVoiceEnabled
            : def.santaVoiceEnabled,
        santaSpeechText:
          typeof next.santaSpeechText === 'string' && next.santaSpeechText.trim()
            ? next.santaSpeechText.trim().slice(0, 120)
            : def.santaSpeechText,
        customUrls: next.customUrls ? { ...next.customUrls } : {},
        slotVolumes: next.slotVolumes ? { ...next.slotVolumes } : {},
        slotEnabled: next.slotEnabled ? { ...next.slotEnabled } : {},
      };
    }
    if (typeof santaText === 'string' && santaText.trim()) {
      this.santaSpeechText = santaText.trim();
    } else if (this.customConfig.santaSpeechText) {
      this.santaSpeechText = this.customConfig.santaSpeechText;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.effectiveVolume(),
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  getConfig(): CustomGiftSfxConfig {
    return {
      ...this.customConfig,
      customUrls: { ...this.customConfig.customUrls },
      slotVolumes: { ...(this.customConfig.slotVolumes ?? {}) },
      slotEnabled: { ...(this.customConfig.slotEnabled ?? {}) },
    };
  }

  private effectiveVolume(): number {
    if (this.muted || !this.customConfig.enabled) return 0;
    return normalizeSfxVolume(this.customConfig.volume, 0.88);
  }

  private effectiveSlotVolume(slot: CustomSfxSlot): number {
    if (this.muted) return 0;
    return Math.min(1, resolveSfxSlotVolume(this.customConfig, slot) * this.eventBoostMultiplier());
  }

  private slotMultiplier(slot: CustomSfxSlot): number {
    if (this.muted || !isSfxSlotEnabled(this.customConfig, slot)) return 0;
    const raw = this.customConfig.slotVolumes?.[slot];
    const base = typeof raw === 'number' ? normalizeSfxVolume(raw, 1) : 1;
    return Math.min(1.28, base * this.eventBoostMultiplier());
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveVolume(), this.ctx.currentTime, 0.02);
    }
    if (muted) {
      this.stopActiveCustomAudio();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore speech cancellation errors
        }
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  }

  stopActiveCustomAudio() {
    for (const el of this.activeHtmlAudio) {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    this.activeHtmlAudio.clear();
    for (const objUrl of this.activeObjectUrls) {
      try {
        URL.revokeObjectURL(objUrl);
      } catch {
        // Ignore
      }
    }
    this.activeObjectUrls.clear();
    this.customFireworksActiveUntil = 0;
    this.eventDuckUntil = 0;
    if (typeof window !== 'undefined' && this.eventDuckTimer !== null) {
      window.clearTimeout(this.eventDuckTimer);
      this.eventDuckTimer = null;
    }
    this.eventDuckScale = 1;
    this.musicBridge?.setEventDuck(false, 1);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted || !this.customConfig.enabled) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.14, ctx.currentTime);

        const master = ctx.createGain();
        master.gain.setValueAtTime(this.effectiveVolume(), ctx.currentTime);
        master.connect(compressor);
        compressor.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = master;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.effectiveVolume(), this.ctx.currentTime, 0.02);
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private createPanner(ctx: AudioContext, panValue: number): AudioNode {
    const dest = this.getOutputNode(ctx);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, panValue)), ctx.currentTime);
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  /** Plays a custom uploaded/linked audio clip for the given SFX slot if configured; falls back to IndexedDB then procedural */
  private tryPlayCustomSlot(slot: CustomSfxSlot, onFallback?: () => void): boolean {
    if (typeof window === 'undefined' || this.muted || !isSfxSlotEnabled(this.customConfig, slot)) {
      return false;
    }
    const rawUrl = this.customConfig.customUrls[slot]?.trim();
    if (!rawUrl) return false;
    const playable = normalizeSfxPlayableUrl(rawUrl);
    if (!playable) return false;

    const targetVol = this.effectiveSlotVolume(slot);
    if (targetVol <= 0.001) return true;

    let fallbackFired = false;
    const runFallback = () => {
      if (fallbackFired) return;
      fallbackFired = true;
      void (async () => {
        const cachedBlob =
          (await getAudioBlobFromIdb(playable)) ||
          (await getAudioBlobFromIdb(rawUrl)) ||
          (await getAudioBlobFromIdb(`sfx:${slot}`));
        if (cachedBlob && !this.muted && isSfxSlotEnabled(this.customConfig, slot)) {
          try {
            const objUrl = URL.createObjectURL(cachedBlob);
            this.activeObjectUrls.add(objUrl);
            const fallbackEl = new Audio(objUrl);
            fallbackEl.volume = Math.min(1, Math.max(0.05, targetVol));
            this.activeHtmlAudio.add(fallbackEl);
            this.pulseEventDuck(8000, 0.2);
            const done = () => {
              this.activeHtmlAudio.delete(fallbackEl);
              this.activeObjectUrls.delete(objUrl);
              if (slot === 'fireworks') this.customFireworksActiveUntil = 0;
              this.clearEventDuckIfIdle();
              try {
                URL.revokeObjectURL(objUrl);
              } catch {
                // Ignore
              }
            };
            fallbackEl.addEventListener('ended', done, { once: true });
            fallbackEl.addEventListener(
              'error',
              () => {
                done();
                onFallback?.();
              },
              { once: true },
            );
            await fallbackEl.play();
            return;
          } catch {
            // Fall through to procedural
          }
        }
        onFallback?.();
      })();
    };

    try {
      const el = new Audio(playable);
      el.crossOrigin = 'anonymous';
      el.volume = Math.min(1, Math.max(0.05, targetVol));
      this.activeHtmlAudio.add(el);
      this.pulseEventDuck(8000, 0.2);
      const cleanup = () => {
        this.activeHtmlAudio.delete(el);
        if (slot === 'fireworks') this.customFireworksActiveUntil = 0;
        this.clearEventDuckIfIdle();
      };
      el.addEventListener('ended', cleanup, { once: true });
      el.addEventListener(
        'error',
        () => {
          cleanup();
          runFallback();
        },
        { once: true },
      );
      void el.play().catch(() => {
        cleanup();
        runFallback();
      });
      return true;
    } catch {
      return false;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private scheduleChime(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    durationSec: number,
    peakGain: number,
    type: OscillatorType = 'sine',
    harmonicMul = 2.0,
    harmonicGain = 0.24,
    pan = 0,
  ) {
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();
    const out = this.createPanner(ctx, pan);

    osc.type = type;
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    overtone.frequency.setValueAtTime(freq * harmonicMul, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    overtoneGain.gain.setValueAtTime(harmonicGain, startTime);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(out);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + durationSec + 0.05);
    overtone.stop(startTime + durationSec + 0.05);
  }

  private scheduleFilteredNoise(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    freqStart: number,
    freqEnd: number,
    q: number,
    peakGain: number,
    filterType: BiquadFilterType = 'bandpass',
    pan = 0,
  ) {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.1, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    const out = this.createPanner(ctx, pan);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.06);
  }

  /** Warm, jovial natural-sounding "Ho!" chuckle (soft triangle + resonant chest warmth, zero harsh buzz) */
  private scheduleSantaHo(ctx: AudioContext, startTime: number, pitchHz: number, gainPeak: number) {
    const voiceMul = this.slotMultiplier('santaVoice');
    if (voiceMul <= 0.001) return;
    const scaledGain = gainPeak * voiceMul;

    const fund = ctx.createOscillator();
    const warmHarm = ctx.createOscillator();
    fund.type = 'triangle';
    warmHarm.type = 'sine';
    fund.frequency.setValueAtTime(pitchHz * 1.07, startTime);
    fund.frequency.exponentialRampToValueAtTime(pitchHz * 0.87, startTime + 0.23);
    warmHarm.frequency.setValueAtTime(pitchHz * 2.02, startTime);
    warmHarm.frequency.exponentialRampToValueAtTime(pitchHz * 1.72, startTime + 0.23);

    // Gentle low-pass + round "O" vocal formants (F1 ~430Hz, F2 ~840Hz)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1150, startTime);
    lp.Q.setValueAtTime(0.8, startTime);

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(430, startTime);
    f1.Q.setValueAtTime(3.2, startTime);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(840, startTime);
    f2.Q.setValueAtTime(3.8, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(scaledGain, startTime + 0.036);
    env.gain.exponentialRampToValueAtTime(scaledGain * 0.52, startTime + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.25);

    const out = this.getOutputNode(ctx);
    fund.connect(lp);
    warmHarm.connect(lp);
    lp.connect(f1);
    lp.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(out);

    // Soft breathy "H-" onset
    this.scheduleFilteredNoise(ctx, startTime - 0.014, 0.05, 650, 1250, 1.5, scaledGain * 0.26, 'bandpass');

    fund.start(startTime);
    warmHarm.start(startTime);
    fund.stop(startTime + 0.27);
    warmHarm.stop(startTime + 0.27);
  }

  /** 1a. Fairy wand sparkles & harp conjuring the enchanted golden key */
  playFairyConjureKey() {
    if (!isSfxSlotEnabled(this.customConfig, 'fairyKey')) return;
    this.pulseEventDuck(1600, 0.22);
    if (this.tryPlayCustomSlot('fairyKey', () => this.playFairyConjureKeyProcedural())) {
      return;
    }
    this.playFairyConjureKeyProcedural();
  }

  private playFairyConjureKeyProcedural() {
    const mul = this.slotMultiplier('fairyKey');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2637.02];
    notes.forEach((f, idx) => {
      const pan = -0.5 + (idx / (notes.length - 1)) * 1.0;
      this.scheduleChime(ctx, now + idx * 0.062, f, 0.78, 0.052 * mul, 'sine', 2.0, 0.32, pan);
      this.scheduleChime(ctx, now + idx * 0.062 + 0.02, f * 1.5, 0.46, 0.018 * mul, 'triangle', 2.0, 0.15, -pan * 0.5);
    });
    this.scheduleFilteredNoise(ctx, now, 0.78, 2400, 7400, 2.5, 0.036 * mul, 'bandpass', 0);
  }

  /** 1b. Golden key clicking cleanly into keyhole & unlocking */
  playKeyUnlockClick() {
    if (!isSfxSlotEnabled(this.customConfig, 'fairyKey')) return;
    if (this.customConfig.customUrls.fairyKey?.trim()) {
      return;
    }
    const mul = this.slotMultiplier('fairyKey');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleFilteredNoise(ctx, now, 0.04, 2800, 1600, 5.2, 0.095 * mul, 'bandpass');
    this.scheduleFilteredNoise(ctx, now + 0.085, 0.05, 3600, 1900, 5.8, 0.115 * mul, 'bandpass');
    this.scheduleChime(ctx, now + 0.09, 2489.02, 0.16, 0.04 * mul, 'triangle', 1.47, 0.4);
    this.scheduleChime(ctx, now + 0.14, 1318.51, 0.65, 0.068 * mul, 'sine', 2.0, 0.28, -0.2);
    this.scheduleChime(ctx, now + 0.21, 1975.53, 0.92, 0.072 * mul, 'sine', 2.0, 0.26, 0.2);
  }

  /** 2. Grand enchanted storybook wooden double-door opening + golden portal bloom */
  playDoorOpen() {
    if (!isSfxSlotEnabled(this.customConfig, 'doorOpen')) return;
    this.pulseEventDuck(2200, 0.22);
    if (this.tryPlayCustomSlot('doorOpen', () => this.playDoorOpenProcedural())) {
      return;
    }
    this.playDoorOpenProcedural();
  }

  private playDoorOpenProcedural() {
    const mul = this.slotMultiplier('doorOpen');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Brass door latch unbolting
    this.scheduleFilteredNoise(ctx, now, 0.045, 2200, 950, 4.5, 0.09 * mul, 'bandpass');

    // Warm resonant oak double-door hinge swing
    const creakOsc = ctx.createOscillator();
    const creakMod = ctx.createOscillator();
    const creakModGain = ctx.createGain();
    const creakFilter = ctx.createBiquadFilter();
    const creakGain = ctx.createGain();

    creakOsc.type = 'sawtooth';
    creakOsc.frequency.setValueAtTime(112, now + 0.04);
    creakOsc.frequency.linearRampToValueAtTime(164, now + 0.45);
    creakOsc.frequency.linearRampToValueAtTime(138, now + 0.88);
    creakOsc.frequency.linearRampToValueAtTime(188, now + 1.28);

    creakMod.type = 'sine';
    creakMod.frequency.setValueAtTime(18, now + 0.04);
    creakModGain.gain.setValueAtTime(7, now + 0.04);
    creakMod.connect(creakModGain);
    creakModGain.connect(creakOsc.frequency);

    creakFilter.type = 'bandpass';
    creakFilter.frequency.setValueAtTime(480, now + 0.04);
    creakFilter.frequency.linearRampToValueAtTime(840, now + 0.95);
    creakFilter.Q.setValueAtTime(6.0, now + 0.04);

    creakGain.gain.setValueAtTime(0.0001, now + 0.04);
    creakGain.gain.linearRampToValueAtTime(0.042 * mul, now + 0.18);
    creakGain.gain.linearRampToValueAtTime(0.026 * mul, now + 0.78);
    creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.36);

    creakOsc.connect(creakFilter);
    creakFilter.connect(creakGain);
    creakGain.connect(this.getOutputNode(ctx));
    creakOsc.start(now + 0.04);
    creakMod.start(now + 0.04);
    creakOsc.stop(now + 1.4);
    creakMod.stop(now + 1.4);

    // Sweeping golden Christmas air rush + warm majestic C-major9 portal chord
    this.scheduleFilteredNoise(ctx, now + 0.1, 1.45, 280, 2200, 1.25, 0.062 * mul, 'bandpass');
    const portalChord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1174.66];
    portalChord.forEach((f, idx) => {
      const pan = -0.45 + (idx / (portalChord.length - 1)) * 0.9;
      this.scheduleChime(ctx, now + 0.16 + idx * 0.075, f, 1.45, 0.036 * mul, 'sine', 2.0, 0.18, pan);
    });
  }

  /** 3a. Delicate starlight pen shimmer while writing "Lê Kim Lâm" & "Lam" */
  playSignatureSparkle(progress = 0.5) {
    if (!isSfxSlotEnabled(this.customConfig, 'signature')) return;
    if (this.customConfig.customUrls.signature?.trim()) {
      if (!this.signatureCustomPlayed) {
        this.signatureCustomPlayed = true;
        this.tryPlayCustomSlot('signature', () => this.playSignatureSparkleProcedural(progress));
      }
      return;
    }
    this.playSignatureSparkleProcedural(progress);
  }

  private playSignatureSparkleProcedural(progress = 0.5) {
    const mul = this.slotMultiplier('signature');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pentatonic = [1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0, 2349.32, 2637.02];
    const idx = Math.min(pentatonic.length - 1, Math.floor(Math.max(0, progress) * pentatonic.length));
    const freq = pentatonic[idx];
    const pan = -0.4 + Math.max(0, Math.min(1, progress)) * 0.8;
    this.scheduleChime(ctx, now, freq, 0.34, 0.028 * mul, 'sine', 2.5, 0.2, pan);
    this.scheduleFilteredNoise(ctx, now, 0.12, 3400, 6800, 3.2, 0.015 * mul, 'bandpass', pan);
  }

  /** 3b. Sweeping flourish shimmer for the slanted "Lam" autograph & 2-loop star orbit */
  playAutographSweep() {
    if (!isSfxSlotEnabled(this.customConfig, 'signature')) return;
    if (this.customConfig.customUrls.signature?.trim()) {
      return;
    }
    const mul = this.slotMultiplier('signature');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sweepNotes = [1318.51, 1567.98, 1975.53, 2349.32, 2637.02];
    sweepNotes.forEach((f, idx) => {
      const pan = -0.45 + idx * 0.22;
      this.scheduleChime(ctx, now + idx * 0.07, f, 0.62, 0.038 * mul, 'sine', 2.0, 0.24, pan);
    });
    this.scheduleFilteredNoise(ctx, now, 0.55, 2200, 7200, 1.8, 0.028 * mul, 'bandpass');
  }

  /** 3c. Playful shaking anticipation pulse right before star bursts */
  playStarShakeTick() {
    if (!isSfxSlotEnabled(this.customConfig, 'signature')) return;
    const mul = this.slotMultiplier('signature');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleChime(ctx, now, 880, 0.12, 0.03 * mul, 'triangle', 1.5, 0.22);
    this.scheduleFilteredNoise(ctx, now, 0.06, 1800, 3800, 3.2, 0.018 * mul, 'bandpass');
  }

  /** 3d. Celebratory starlight pop & confetti chime illuminating the 3D scene */
  playStarBurst() {
    this.signatureCustomPlayed = false;
    if (!isSfxSlotEnabled(this.customConfig, 'signature')) return;
    this.pulseEventDuck(2000, 0.22);
    const mul = this.slotMultiplier('signature');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(240, now);
    pop.frequency.exponentialRampToValueAtTime(64, now + 0.19);
    popGain.gain.setValueAtTime(0.11 * mul, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    pop.connect(popGain);
    popGain.connect(this.getOutputNode(ctx));
    pop.start(now);
    pop.stop(now + 0.24);

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    notes.forEach((f, idx) => {
      const pan = -0.5 + (idx / (notes.length - 1)) * 1.0;
      this.scheduleChime(ctx, now + 0.02 + idx * 0.042, f, 1.05, 0.048 * mul, 'sine', 2.0, 0.26, pan);
    });
    this.scheduleFilteredNoise(ctx, now, 0.72, 1400, 6000, 1.4, 0.044 * mul, 'bandpass');
  }

  /** 4. Santa Claus & 4 Reindeer flying across the sky: stereo sleigh bells + Santa voice! */
  playSantaSleighPass(customSpeechOverride?: string) {
    if (customSpeechOverride && customSpeechOverride.trim()) {
      this.santaSpeechText = customSpeechOverride.trim();
    }
    this.pulseEventDuck(4600, 0.2);
    if (isSfxSlotEnabled(this.customConfig, 'santaSleigh')) {
      const usedCustomSleigh = this.tryPlayCustomSlot('santaSleigh', () =>
        this.playSantaSleighProcedural(),
      );
      if (!usedCustomSleigh) {
        this.playSantaSleighProcedural();
      }
    }
    this.playSantaVoice();
  }

  private playSantaSleighProcedural() {
    const mul = this.slotMultiplier('santaSleigh');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sweeping winter air rush panning left -> center -> right
    this.scheduleFilteredNoise(ctx, now, 1.5, 320, 1280, 1.35, 0.042 * mul, 'bandpass', -0.5);
    this.scheduleFilteredNoise(ctx, now + 1.1, 1.9, 440, 1580, 1.4, 0.046 * mul, 'bandpass', 0.45);

    // Realistic galloping sleigh jingle bells (12 crisp silver-bell clusters gliding stereo L -> R)
    const bellOffsets = [0.0, 0.2, 0.4, 0.68, 0.88, 1.08, 1.36, 1.58, 1.8, 2.08, 2.32, 2.56];
    bellOffsets.forEach((offset, idx) => {
      const t = now + offset;
      const pan = -0.78 + (idx / (bellOffsets.length - 1)) * 1.56;
      const accent = idx % 3 === 0 ? 1.0 : 0.72;
      this.scheduleFilteredNoise(ctx, t, 0.14, 4800, 8200, 4.2, 0.048 * accent * mul, 'bandpass', pan);
      this.scheduleChime(ctx, t, 2793.83, 0.2, 0.025 * accent * mul, 'sine', 1.52, 0.48, pan);
      this.scheduleChime(ctx, t + 0.015, 3520.0, 0.18, 0.021 * accent * mul, 'sine', 1.41, 0.44, pan);
      this.scheduleChime(ctx, t + 0.028, 4186.01, 0.14, 0.014 * accent * mul, 'sine', 1.33, 0.38, pan);
    });
  }

  playSantaVoice(customSpeechOverride?: string) {
    if (customSpeechOverride && customSpeechOverride.trim()) {
      this.santaSpeechText = customSpeechOverride.trim();
    }
    if (!isSfxSlotEnabled(this.customConfig, 'santaVoice')) return;
    this.pulseEventDuck(4200, 0.18);
    const usedCustomVoice = this.tryPlayCustomSlot('santaVoice', () =>
      this.playSantaVoiceProcedural(),
    );
    if (!usedCustomVoice) {
      this.playSantaVoiceProcedural();
    }
  }

  private speakSantaFallbackWebSpeech(spokenText: string) {
    if (
      this.muted ||
      !isSfxSlotEnabled(this.customConfig, 'santaVoice') ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      synth.cancel();

      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = 'vi-VN';
      utterance.rate = 0.94;
      utterance.pitch = 0.86;
      utterance.volume = Math.min(1, Math.max(0.2, this.effectiveSlotVolume('santaVoice')));

      const voices = synth.getVoices?.() ?? [];
      const bestIdx = pickBestVietnameseVoiceIndex(voices);
      if (bestIdx >= 0 && voices[bestIdx]) {
        utterance.voice = voices[bestIdx];
      }
      synth.speak(utterance);
    } catch {
      // Gracefully ignore when SpeechSynthesis is unavailable
    }
  }

  private playSantaVoiceProcedural() {
    if (this.muted || !isSfxSlotEnabled(this.customConfig, 'santaVoice')) return;
    const ctx = this.ensureContext();
    if (ctx) {
      const now = ctx.currentTime;
      // Warm festive "Ho! Ho! Ho!" chuckle leading cleanly into the natural Vietnamese voice
      this.scheduleSantaHo(ctx, now + 0.12, 136, 0.12);
      this.scheduleSantaHo(ctx, now + 0.39, 126, 0.13);
      this.scheduleSantaHo(ctx, now + 0.66, 116, 0.145);
    }

    if (typeof window === 'undefined') return;
    const spokenText = extractSpokenSantaLine(this.santaSpeechText);
    const ttsUrl = buildSantaTtsUrl(this.santaSpeechText);
    const targetVol = this.effectiveSlotVolume('santaVoice');

    // Use native Vietnamese neural-quality TTS stream first (consistent across Chrome/Safari/iOS/Android),
    // falling back seamlessly to browser SpeechSynthesis if offline.
    window.setTimeout(() => {
      if (this.muted || !isSfxSlotEnabled(this.customConfig, 'santaVoice')) return;
      try {
        const el = new Audio(ttsUrl);
        el.volume = Math.min(1, Math.max(0.15, targetVol));
        el.playbackRate = 0.96;
        this.activeHtmlAudio.add(el);
        let settled = false;
        const cleanup = () => {
          this.activeHtmlAudio.delete(el);
          this.clearEventDuckIfIdle();
        };
        const fallback = () => {
          if (settled) return;
          settled = true;
          cleanup();
          this.speakSantaFallbackWebSpeech(spokenText);
        };
        el.addEventListener(
          'ended',
          () => {
            settled = true;
            cleanup();
          },
          { once: true },
        );
        el.addEventListener('error', fallback, { once: true });
        void el.play().catch(fallback);
      } catch {
        this.speakSantaFallbackWebSpeech(spokenText);
      }
    }, 840);
  }

  /** 5a. Gift box playful rattle/shake when user clicks a gift box */
  playGiftBoxShake() {
    if (!isSfxSlotEnabled(this.customConfig, 'giftOpen')) return;
    if (this.customConfig.customUrls.giftOpen?.trim()) {
      return;
    }
    const mul = this.slotMultiplier('giftOpen');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const taps = [0, 0.085, 0.175, 0.265];
    taps.forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220 + idx * 30, t);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.062);
      g.gain.setValueAtTime(0.075 * mul, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.074);
      osc.connect(g);
      g.connect(this.getOutputNode(ctx));
      osc.start(t);
      osc.stop(t + 0.09);

      this.scheduleFilteredNoise(
        ctx,
        t,
        0.055,
        3400,
        6600,
        4.0,
        0.032 * mul,
        'bandpass',
        idx % 2 === 0 ? -0.2 : 0.2,
      );
    });
  }

  /** 5b. Gift box lid POP + rising golden fairy-light beam chime revealing the greeting card */
  playGiftBoxOpen() {
    if (!isSfxSlotEnabled(this.customConfig, 'giftOpen')) return;
    this.pulseEventDuck(2000, 0.22);
    if (this.tryPlayCustomSlot('giftOpen', () => this.playGiftBoxOpenProcedural())) {
      return;
    }
    this.playGiftBoxOpenProcedural();
  }

  private playGiftBoxOpenProcedural() {
    const mul = this.slotMultiplier('giftOpen');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(320, now);
    popOsc.frequency.exponentialRampToValueAtTime(78, now + 0.14);
    popGain.gain.setValueAtTime(0.14 * mul, now);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    popOsc.connect(popGain);
    popGain.connect(this.getOutputNode(ctx));
    popOsc.start(now);
    popOsc.stop(now + 0.19);

    this.scheduleFilteredNoise(ctx, now, 0.075, 2400, 6200, 2.2, 0.058 * mul, 'bandpass');
    this.scheduleFilteredNoise(ctx, now + 0.04, 0.72, 850, 5800, 1.7, 0.048 * mul, 'bandpass');

    const arpeggio = [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32, 3135.96];
    arpeggio.forEach((f, idx) => {
      const pan = -0.45 + (idx / (arpeggio.length - 1)) * 0.9;
      this.scheduleChime(ctx, now + 0.04 + idx * 0.058, f, 0.82, 0.052 * mul, 'sine', 2.0, 0.28, pan);
    });
  }

  /** 5c. Trigger custom fireworks show track if uploaded & duck background music for the show */
  playFireworkShowStart(durationSec = 22) {
    if (!isSfxSlotEnabled(this.customConfig, 'fireworks')) return;
    this.pulseEventDuck(Math.min(28_000, Math.max(3000, durationSec * 1000)), 0.2);
    if (this.customConfig.customUrls.fireworks?.trim()) {
      this.customFireworksActiveUntil = Date.now() + 25_000;
      if (this.tryPlayCustomSlot('fireworks', () => {
        this.customFireworksActiveUntil = 0;
      })) {
        return;
      }
      this.customFireworksActiveUntil = 0;
    }
  }

  /** 5d. Ascending firework rocket whistle & whoosh right as a shell launches skyward */
  playFireworkLaunch(pan = 0) {
    if (!isSfxSlotEnabled(this.customConfig, 'fireworks')) return;
    if (Date.now() < this.customFireworkActiveDeadline()) return;
    const nowMs = Date.now();
    if (nowMs - this.lastFireworkLaunchAt < 110) return;
    this.lastFireworkLaunchAt = nowMs;

    const mul = this.slotMultiplier('fireworks');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pulseEventDuck(1800, 0.2);

    const now = ctx.currentTime;
    const dur = 0.42 + Math.random() * 0.14;
    this.scheduleFilteredNoise(ctx, now, dur, 900, 2700, 2.2, 0.038 * mul, 'bandpass', pan);

    const whistle = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(520 + Math.random() * 140, now);
    whistle.frequency.exponentialRampToValueAtTime(1280 + Math.random() * 320, now + dur);
    whistleGain.gain.setValueAtTime(0.0001, now);
    whistleGain.gain.linearRampToValueAtTime(0.022 * mul, now + 0.06);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    whistle.connect(whistleGain);
    whistleGain.connect(this.createPanner(ctx, pan));
    whistle.start(now);
    whistle.stop(now + dur + 0.04);
  }

  private customFireworkActiveDeadline(): number {
    return this.customFireworksActiveUntil;
  }

  /** 5e. Rich multi-layered firework shell boom + stereo crackle/shimmer */
  playFireworkBurst(
    pan = 0,
    shellKind: 'chrysanthemum' | 'ring' | 'palm' | 'willow' | 'crossette' | 'crackle' | 'strobe' = 'chrysanthemum',
  ) {
    if (!isSfxSlotEnabled(this.customConfig, 'fireworks')) return;
    if (Date.now() < this.customFireworkActiveDeadline()) return;

    const mul = this.slotMultiplier('fireworks');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pulseEventDuck(2400, 0.2);
    const now = ctx.currentTime;
    const out = this.createPanner(ctx, pan);

    // 1. Deep sub-bass boom + punchy transient thump
    const subBoom = ctx.createOscillator();
    const subGain = ctx.createGain();
    subBoom.type = 'sine';
    subBoom.frequency.setValueAtTime(132 + Math.random() * 22, now);
    subBoom.frequency.exponentialRampToValueAtTime(34, now + 0.46);
    subGain.gain.setValueAtTime(0.24 * mul, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    subBoom.connect(subGain);
    subGain.connect(out);
    subBoom.start(now);
    subBoom.stop(now + 0.54);

    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(270, now);
    punch.frequency.exponentialRampToValueAtTime(56, now + 0.16);
    punchGain.gain.setValueAtTime(0.14 * mul, now);
    punchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    punch.connect(punchGain);
    punchGain.connect(out);
    punch.start(now);
    punch.stop(now + 0.22);

    // 2. Explosion air shockwave
    this.scheduleFilteredNoise(ctx, now, 0.48, 360, 2400, 1.15, 0.13 * mul, 'bandpass', pan);
    this.scheduleFilteredNoise(ctx, now + 0.04, 0.65, 1600, 4800, 1.6, 0.068 * mul, 'bandpass', pan);

    // 3. Shell-specific crackles or shimmering stars
    if (shellKind === 'crackle' || shellKind === 'strobe') {
      for (let i = 0; i < 6; i++) {
        const dt = 0.14 + i * 0.085 + Math.random() * 0.04;
        const pPan = Math.max(-0.9, Math.min(0.9, pan + (Math.random() - 0.5) * 0.55));
        this.scheduleFilteredNoise(ctx, now + dt, 0.055, 2400, 6200, 3.4, 0.082 * mul, 'bandpass', pPan);
      }
    } else if (shellKind === 'crossette') {
      [0.28, 0.39, 0.5].forEach((dt, idx) => {
        const pPan = Math.max(-0.9, Math.min(0.9, pan + (idx - 1) * 0.28));
        this.scheduleFilteredNoise(ctx, now + dt, 0.09, 1400, 3800, 2.2, 0.072 * mul, 'bandpass', pPan);
      });
    } else {
      const notes = [1046.5, 1318.51, 1567.98, 2093.0];
      notes.forEach((f, idx) => {
        this.scheduleChime(ctx, now + 0.05 + idx * 0.045, f, 0.55, 0.03 * mul, 'sine', 2.0, 0.16, pan);
      });
    }
  }

  /** 5f. Crisp secondary crackle / crossette pop when sub-stars split in mid-air */
  playFireworkCrackle(pan = 0) {
    if (!isSfxSlotEnabled(this.customConfig, 'fireworks')) return;
    if (Date.now() < this.customFireworkActiveDeadline()) return;
    const nowMs = Date.now();
    if (nowMs - this.lastFireworkCrackleAt < 85) return;
    this.lastFireworkCrackleAt = nowMs;

    const mul = this.slotMultiplier('fireworks');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.pulseEventDuck(1200, 0.22);
    this.scheduleFilteredNoise(
      ctx,
      ctx.currentTime,
      0.065,
      2200 + Math.random() * 900,
      5800,
      3.0,
      0.068 * mul,
      'bandpass',
      pan,
    );
  }

  /** 6a. Delicate bell tone when tapping a keypad digit on the passcode screen */
  playKeypadDigit(digitIndex: number) {
    if (!isSfxSlotEnabled(this.customConfig, 'keypadUnlock')) return;
    const mul = this.slotMultiplier('keypadUnlock');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0];
    const freq = scale[Math.abs(digitIndex) % scale.length];
    this.scheduleChime(ctx, ctx.currentTime, freq, 0.24, 0.06 * mul, 'sine', 2.0, 0.18, 0);
  }

  /** 6b. Festive unlock chime when entering the correct 4-digit passcode */
  playPasscodeUnlock() {
    if (!isSfxSlotEnabled(this.customConfig, 'keypadUnlock')) return;
    if (this.tryPlayCustomSlot('keypadUnlock', () => this.playPasscodeUnlockProcedural())) {
      return;
    }
    this.playPasscodeUnlockProcedural();
  }

  private playPasscodeUnlockProcedural() {
    const mul = this.slotMultiplier('keypadUnlock');
    if (mul <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const pan = -0.3 + (idx / (notes.length - 1)) * 0.6;
      this.scheduleChime(ctx, now + idx * 0.09, f, 0.72, 0.075 * mul, 'sine', 2.0, 0.2, pan);
    });
  }

  /** Instant preview helper used in /admin & /create so the owner can test each of the 7 SFX slots */
  previewSlot(slot: CustomSfxSlot, customSpeechText?: string) {
    this.unlock();
    this.stopActiveCustomAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    switch (slot) {
      case 'giftOpen':
        this.playGiftBoxOpen();
        break;
      case 'fireworks':
        if (isSfxSlotEnabled(this.customConfig, 'fireworks')) {
          if (!this.tryPlayCustomSlot('fireworks', () => this.playFireworkBurst(0, 'crackle'))) {
            this.playFireworkLaunch(-0.2);
            window.setTimeout(() => this.playFireworkBurst(-0.2, 'chrysanthemum'), 380);
            window.setTimeout(() => this.playFireworkLaunch(0.3), 620);
            window.setTimeout(() => this.playFireworkBurst(0.3, 'crackle'), 1020);
          }
        }
        break;
      case 'santaSleigh':
        if (isSfxSlotEnabled(this.customConfig, 'santaSleigh')) {
          if (!this.tryPlayCustomSlot('santaSleigh', () => this.playSantaSleighProcedural())) {
            this.playSantaSleighProcedural();
          }
        }
        break;
      case 'santaVoice':
        this.playSantaVoice(customSpeechText);
        break;
      case 'fairyKey':
        this.playFairyConjureKey();
        if (!this.customConfig.customUrls.fairyKey?.trim()) {
          window.setTimeout(() => this.playKeyUnlockClick(), 480);
        }
        break;
      case 'doorOpen':
        this.playDoorOpen();
        break;
      case 'signature':
        this.signatureCustomPlayed = false;
        if (isSfxSlotEnabled(this.customConfig, 'signature')) {
          if (!this.tryPlayCustomSlot('signature', () => this.playAutographSweep())) {
            this.playSignatureSparkleProcedural(0.25);
            window.setTimeout(() => this.playSignatureSparkleProcedural(0.55), 140);
            window.setTimeout(() => this.playAutographSweep(), 280);
          }
        }
        break;
      case 'keypadUnlock':
        this.playPasscodeUnlock();
        break;
    }
  }
}

export const sceneSfx = new SceneSfxEngine();

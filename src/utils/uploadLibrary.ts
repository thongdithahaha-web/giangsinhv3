// Persistent uploaded-asset library + /create draft persistence.
// 1. Uploaded background music tracks are saved permanently on the server (music-config.json / Vercel Blob)
//    AND mirrored locally in localStorage with SHA-256 hashes so re-selecting or reloading never re-uploads.
// 2. Uploaded SFX & image URLs are indexed by SHA-256 so picking the same file reuses the server URL in 0ms.
// 3. The active /create draft (text, music, SFX, persistent photo URLs) is saved across reloads.
//    Inline data: URLs are stripped before writing to localStorage so the ~5MB quota never overflows.

import type { SyncedTrackItem } from './christmasAudio.ts';
import type { CustomGiftConfig } from './giftLinkConfig.ts';
import type { CustomSfxSlot } from './sceneSfx.ts';

const AUDIO_LIBRARY_KEY = 'giangsinh_audio_library_v1';
const SFX_LIBRARY_KEY = 'giangsinh_sfx_library_v1';
const IMAGE_LIBRARY_KEY = 'giangsinh_image_library_v1';
const DRAFT_CONFIG_KEY = 'giangsinh_create_draft_v2';

const MAX_AUDIO_LIBRARY_ITEMS = 50;
const MAX_IMAGE_LIBRARY_ITEMS = 60;

export interface UploadedAudioItem {
  url: string;
  title: string;
  sha256?: string;
  sizeBytes?: number;
  addedAt: number;
}

export interface UploadedImageItem {
  url: string;
  name: string;
  sha256?: string;
  storageMode?: string;
  addedAt: number;
}

function readJson<T>(key: string): T | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function isPersistentAudioUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  return /^https:\/\//i.test(trimmed) || /^\/api\/music\/files\/[a-zA-Z0-9._-]+$/.test(trimmed);
}

export function isPersistentImageUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  return /^https:\/\//i.test(trimmed) || /^\/api\/gifts\/images\/[a-zA-Z0-9._-]+$/.test(trimmed);
}

/** Fast Web Crypto SHA-256 hex digest of a Blob/File; returns '' if Web Crypto is unavailable. */
export async function computeFileSha256(blob: Blob): Promise<string> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  } catch {
    return '';
  }
}

// --- Audio Library ---

export function loadAudioLibrary(): UploadedAudioItem[] {
  const list = readJson<UploadedAudioItem[]>(AUDIO_LIBRARY_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (it) =>
      it &&
      typeof it.url === 'string' &&
      typeof it.title === 'string' &&
      isPersistentAudioUrl(it.url),
  );
}

export function rememberUploadedAudio(item: {
  url: string;
  title: string;
  sha256?: string;
  sizeBytes?: number;
}): UploadedAudioItem[] {
  if (!isPersistentAudioUrl(item.url)) return loadAudioLibrary();
  const cleanHash =
    item.sha256 && /^[a-f0-9]{64}$/i.test(item.sha256) ? item.sha256.toLowerCase() : undefined;
  const entry: UploadedAudioItem = {
    url: item.url.trim(),
    title: (item.title || '').trim().slice(0, 100) || 'Nhạc đã tải lên',
    ...(cleanHash ? { sha256: cleanHash } : {}),
    ...(typeof item.sizeBytes === 'number' && item.sizeBytes > 0
      ? { sizeBytes: item.sizeBytes }
      : {}),
    addedAt: Date.now(),
  };
  const next = [
    entry,
    ...loadAudioLibrary().filter(
      (it) => it.url !== entry.url && (!cleanHash || it.sha256 !== cleanHash),
    ),
  ].slice(0, MAX_AUDIO_LIBRARY_ITEMS);
  writeJson(AUDIO_LIBRARY_KEY, next);
  return next;
}

export function forgetUploadedAudio(url: string): UploadedAudioItem[] {
  const next = loadAudioLibrary().filter((it) => it.url !== url);
  writeJson(AUDIO_LIBRARY_KEY, next);
  return next;
}

export function findCachedAudioByHash(
  sha256: string,
  serverTracks?: ReadonlyArray<SyncedTrackItem>,
): { url: string; title: string; track?: SyncedTrackItem } | null {
  if (!sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) return null;
  const normalized = sha256.toLowerCase();

  if (Array.isArray(serverTracks)) {
    const onServer = serverTracks.find(
      (t) => t.sha256 && t.sha256.toLowerCase() === normalized,
    );
    if (onServer) {
      const url = onServer.url || `/api/music/files/${encodeURIComponent(onServer.filename)}`;
      if (isPersistentAudioUrl(url)) {
        return { url, title: onServer.title, track: onServer };
      }
    }
  }

  const localHit = loadAudioLibrary().find((it) => it.sha256 === normalized);
  if (localHit) {
    return { url: localHit.url, title: localHit.title };
  }
  return null;
}

export function rememberUploadedSfx(item: { url: string; title: string; sha256?: string }): void {
  if (!isPersistentAudioUrl(item.url)) return;
  const cleanHash =
    item.sha256 && /^[a-f0-9]{64}$/i.test(item.sha256) ? item.sha256.toLowerCase() : undefined;
  const existing = readJson<UploadedAudioItem[]>(SFX_LIBRARY_KEY);
  const list = Array.isArray(existing)
    ? existing.filter((it) => it && isPersistentAudioUrl(it.url))
    : [];
  const entry: UploadedAudioItem = {
    url: item.url.trim(),
    title: (item.title || '').trim().slice(0, 100) || 'Hiệu ứng âm thanh',
    ...(cleanHash ? { sha256: cleanHash } : {}),
    addedAt: Date.now(),
  };
  const next = [
    entry,
    ...list.filter((it) => it.url !== entry.url && (!cleanHash || it.sha256 !== cleanHash)),
  ].slice(0, MAX_AUDIO_LIBRARY_ITEMS);
  writeJson(SFX_LIBRARY_KEY, next);
}

export function findCachedSfxByHash(sha256: string): string | null {
  if (!sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) return null;
  const normalized = sha256.toLowerCase();
  const list = readJson<UploadedAudioItem[]>(SFX_LIBRARY_KEY);
  if (!Array.isArray(list)) return null;
  const hit = list.find((it) => it && it.sha256 === normalized && isPersistentAudioUrl(it.url));
  return hit ? hit.url : null;
}

// --- Image Library (SHA-256 -> permanent URL cache + recent gallery) ---

export function loadImageLibrary(): UploadedImageItem[] {
  const list = readJson<UploadedImageItem[]>(IMAGE_LIBRARY_KEY);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (it) => it && typeof it.url === 'string' && isPersistentImageUrl(it.url),
  );
}

export function rememberUploadedImage(item: {
  url: string;
  name?: string;
  sha256?: string;
  storageMode?: string;
}): UploadedImageItem[] {
  if (!isPersistentImageUrl(item.url)) return loadImageLibrary();
  const cleanHash =
    item.sha256 && /^[a-f0-9]{64}$/i.test(item.sha256) ? item.sha256.toLowerCase() : undefined;
  const entry: UploadedImageItem = {
    url: item.url.trim(),
    name: (item.name || '').trim().slice(0, 80) || 'Ảnh kỷ niệm',
    ...(cleanHash ? { sha256: cleanHash } : {}),
    ...(item.storageMode ? { storageMode: item.storageMode } : {}),
    addedAt: Date.now(),
  };
  const next = [
    entry,
    ...loadImageLibrary().filter(
      (it) =>
        it.url !== entry.url &&
        !(cleanHash && it.sha256 === cleanHash && it.storageMode === entry.storageMode),
    ),
  ].slice(0, MAX_IMAGE_LIBRARY_ITEMS);
  writeJson(IMAGE_LIBRARY_KEY, next);
  return next;
}

export function findCachedImageByHash(sha256: string, storageMode: string): string | null {
  if (!sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) return null;
  const normalized = sha256.toLowerCase();
  const found = loadImageLibrary().find(
    (it) => it.sha256 === normalized && (!it.storageMode || it.storageMode === storageMode),
  );
  return found ? found.url : null;
}

// --- /create Draft Config Persistence ---

export function saveCreateDraftConfig(config: CustomGiftConfig): void {
  const safePortrait = isPersistentImageUrl(config.portraitImageUrl) ? config.portraitImageUrl : '';
  const safeMemories = config.memories.map((m) => ({
    ...m,
    customImageUrl:
      m.customImageUrl && isPersistentImageUrl(m.customImageUrl) ? m.customImageUrl : undefined,
  }));
  const safeMusicUrl = isPersistentAudioUrl(config.music.url) ? config.music.url : '';
  const safeCustomSfx: Partial<Record<CustomSfxSlot, string>> = {};
  if (config.sfx?.customUrls) {
    for (const [slot, url] of Object.entries(config.sfx.customUrls)) {
      if (typeof url === 'string' && isPersistentAudioUrl(url)) {
        safeCustomSfx[slot as CustomSfxSlot] = url;
      }
    }
  }
  const stripped: CustomGiftConfig = {
    ...config,
    portraitImageUrl: safePortrait,
    music: {
      ...config.music,
      url: safeMusicUrl,
      title: safeMusicUrl ? config.music.title : '',
    },
    sfx: {
      ...config.sfx,
      customUrls: safeCustomSfx,
    },
    memories: safeMemories,
  };
  writeJson(DRAFT_CONFIG_KEY, stripped);
}

export function loadCreateDraftConfig(baseDefault: CustomGiftConfig): {
  config: CustomGiftConfig;
  hasDraft: boolean;
} {
  const saved = readJson<Partial<CustomGiftConfig>>(DRAFT_CONFIG_KEY);
  if (!saved || typeof saved !== 'object') {
    return { config: baseDefault, hasDraft: false };
  }
  const merged: CustomGiftConfig = {
    ...baseDefault,
    passcode:
      typeof saved.passcode === 'string' && /^[0-9]{4}$/.test(saved.passcode)
        ? saved.passcode
        : baseDefault.passcode,
    introSubtitle:
      typeof saved.introSubtitle === 'string' ? saved.introSubtitle : baseDefault.introSubtitle,
    senderName:
      typeof saved.senderName === 'string' ? saved.senderName : baseDefault.senderName,
    recipientName:
      typeof saved.recipientName === 'string' ? saved.recipientName : baseDefault.recipientName,
    portraitImageUrl:
      typeof saved.portraitImageUrl === 'string' && isPersistentImageUrl(saved.portraitImageUrl)
        ? saved.portraitImageUrl
        : '',
    santaSpeechText:
      typeof saved.santaSpeechText === 'string'
        ? saved.santaSpeechText
        : baseDefault.santaSpeechText,
    snowmanGreetings: Array.isArray(saved.snowmanGreetings)
      ? saved.snowmanGreetings
      : baseDefault.snowmanGreetings,
    lightingPreset: saved.lightingPreset ?? baseDefault.lightingPreset,
    snowMode: saved.snowMode ?? baseDefault.snowMode,
    music:
      saved.music && typeof saved.music === 'object'
        ? {
            url:
              typeof saved.music.url === 'string' && isPersistentAudioUrl(saved.music.url)
                ? saved.music.url
                : '',
            title: typeof saved.music.title === 'string' ? saved.music.title : '',
            volume:
              typeof saved.music.volume === 'number' && Number.isFinite(saved.music.volume)
                ? Math.min(1, Math.max(0, saved.music.volume))
                : baseDefault.music.volume,
          }
        : baseDefault.music,
    sfx:
      saved.sfx && typeof saved.sfx === 'object'
        ? {
            ...(baseDefault.sfx ?? saved.sfx),
            ...saved.sfx,
          }
        : baseDefault.sfx,
    letters:
      Array.isArray(saved.letters) && saved.letters.length > 0
        ? saved.letters
        : baseDefault.letters,
    memories:
      Array.isArray(saved.memories) && saved.memories.length > 0
        ? saved.memories
        : baseDefault.memories,
  };
  return { config: merged, hasDraft: true };
}

export function clearCreateDraftConfig(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(DRAFT_CONFIG_KEY);
  } catch {
    // Ignore
  }
}

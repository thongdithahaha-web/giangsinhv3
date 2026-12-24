// Browser-side IndexedDB audio cache + audio upload helpers.
// Upload order: Vercel Blob client upload (when the store is connected) -> own server (local disk / VPS).
// The third-party kappa.lol host was removed: its domain no longer resolves (NXDOMAIN).

import type { SyncedTrackItem } from './christmasAudio.ts';
import { uploadFileToCloudinary } from './cloudinaryUpload.ts';
import {
  computeFileSha256,
  findCachedAudioByHash,
  findCachedSfxByHash,
  rememberUploadedAudio,
  rememberUploadedSfx,
} from './uploadLibrary.ts';

const DB_NAME = 'lkimlam_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'audios';

interface StoredAudioRecord {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
}

function openAudioDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAudioBlobToIdb(
  id: string,
  blob: Blob,
  filename?: string,
): Promise<boolean> {
  try {
    const db = await openAudioDB();
    if (!db) return false;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredAudioRecord = {
        id,
        blob,
        name: filename || 'audio.mp3',
        type: blob.type || 'audio/mpeg',
        size: blob.size,
        updatedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function getAudioBlobFromIdb(id: string): Promise<Blob | null> {
  try {
    const db = await openAudioDB();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const result = req.result as StoredAudioRecord | undefined;
        resolve(result?.blob ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function extractAudioExtension(filename?: string): string {
  const match = /\.(mp3|m4a|wav|ogg|aac|flac|webm|opus)$/i.exec((filename || '').trim());
  return match ? `.${match[1].toLowerCase()}` : '.mp3';
}

export function normalizeCloudAudioLink(rawLink: string, fallbackExt = ''): string | null {
  const trimmed = (rawLink || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  const httpsLink = trimmed.replace(/^http:\/\//i, 'https://');
  let finalLink = httpsLink;
  if (finalLink.includes('tmpfiles.org/') && !finalLink.includes('tmpfiles.org/dl/')) {
    finalLink = finalLink.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
  }
  if (fallbackExt && !finalLink.toLowerCase().endsWith(fallbackExt.toLowerCase())) {
    const normalizedExt = fallbackExt.startsWith('.') ? fallbackExt : `.${fallbackExt}`;
    if (!/\.(mp3|m4a|wav|ogg|aac|flac|webm|opus)(\?.*)?$/i.test(finalLink)) {
      finalLink += normalizedExt;
    }
  }
  return finalLink;
}

export type StorageMode = 'cloudinary' | 'vercel-blob' | 'local-disk' | 'vercel-tmp';

export interface UploadStorageInfo {
  storageMode: StorageMode | 'unknown';
}

/** Direct (non-Blob) server uploads: Vercel serverless body cap vs. own-server cap. */
export const SERVERLESS_DIRECT_AUDIO_BYTES = 4 * 1024 * 1024;
export const SERVER_DIRECT_AUDIO_BYTES = 16 * 1024 * 1024;
export const PUBLIC_BLOB_AUDIO_BYTES = 50 * 1024 * 1024;

const CANONICAL_MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.flac': 'audio/flac',
};

export function resolveAudioMime(file: Pick<File, 'name' | 'type'>): string {
  const ext = extractAudioExtension(file.name);
  const known = CANONICAL_MIME_BY_EXT[ext];
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('audio/')) return type;
  return known || 'audio/mpeg';
}

let storageInfoPromise: Promise<UploadStorageInfo> | null = null;

export function getUploadStorageInfo(force = false): Promise<UploadStorageInfo> {
  if (!storageInfoPromise || force) {
    storageInfoPromise = fetch('/api/admin/status', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { storageMode?: StorageMode } | null;
        return { storageMode: data?.storageMode ?? 'unknown' } as UploadStorageInfo;
      })
      .catch(() => ({ storageMode: 'unknown' }) as UploadStorageInfo);
  }
  return storageInfoPromise;
}

function readableUploadError(status: number, data: { error?: string } | null): string {
  if (data?.error) return data.error;
  if (status === 413) return 'File nhạc quá lớn so với giới hạn của máy chủ. Hãy chọn file nhỏ hơn hoặc dán link HTTPS.';
  if (status === 404) return 'Máy chủ chưa có API tải nhạc (404). Hãy kiểm tra lại bản triển khai.';
  if (status >= 500) return `Máy chủ lỗi khi tải nhạc (HTTP ${status}). Vui lòng thử lại.`;
  return `Không thể tải file nhạc lên (HTTP ${status}).`;
}

/** POST the raw file to the app's own server with live progress. Resolves to the playable URL. */
export function uploadAudioToServer(
  endpoint: string,
  file: File,
  extraHeaders: Record<string, string> = {},
  onProgress?: (percent: number) => void,
): Promise<{ url: string; data: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const mime = resolveAudioMime(file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Content-Type', mime);
    xhr.setRequestHeader('X-Audio-Mime', mime);
    xhr.setRequestHeader('X-Audio-Filename', encodeURIComponent(file.name));
    for (const [k, v] of Object.entries(extraHeaders)) xhr.setRequestHeader(k, v);
    xhr.timeout = 180_000;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0 && onProgress) {
        onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 95)));
      }
    };
    xhr.onload = () => {
      let data: (Record<string, unknown> & { url?: string; error?: string }) | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data && typeof data.url === 'string') {
        resolve({ url: data.url, data });
        return;
      }
      reject(new Error(readableUploadError(xhr.status, data)));
    };
    xhr.onerror = () => reject(new Error('Mất kết nối tới máy chủ khi tải nhạc. Vui lòng kiểm tra mạng và thử lại.'));
    xhr.ontimeout = () => reject(new Error('Tải nhạc quá thời gian chờ. Hãy thử file nhỏ hơn.'));
    xhr.onabort = () => reject(new Error('Đã hủy tải nhạc.'));
    xhr.send(file);
  });
}

export interface UploadGiftAudioOptions {
  title?: string;
  registerInLibrary?: boolean;
  serverTracks?: ReadonlyArray<SyncedTrackItem>;
}

export interface UploadGiftAudioResult {
  url: string;
  title: string;
  sha256?: string;
  reused: boolean;
  track?: SyncedTrackItem;
  tracks?: SyncedTrackItem[];
}

async function registerBlobTrackOnServer(input: {
  url: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
}): Promise<{ track?: SyncedTrackItem; tracks?: SyncedTrackItem[]; reused?: boolean }> {
  try {
    const res = await fetch('/api/gifts/register-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) return {};
    const data = (await res.json().catch(() => null)) as {
      track?: SyncedTrackItem;
      tracks?: SyncedTrackItem[];
      reused?: boolean;
    } | null;
    return data ?? {};
  } catch {
    return {};
  }
}

/**
 * Upload a music/SFX file for a public gift link, deduplicate by SHA-256 so previously uploaded
 * files reuse their server URL instantly in 0ms, and register background music permanently in
 * the server library (music-config.json / Vercel Blob) so it stays in the dropdown forever.
 */
export async function uploadGiftAudioWithLibrary(
  file: File,
  onProgress?: (percent: number) => void,
  options?: UploadGiftAudioOptions,
): Promise<UploadGiftAudioResult> {
  const registerInLibrary = options?.registerInLibrary !== false;
  const cleanTitle =
    (options?.title || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')).trim() ||
    'Nhạc Giáng sinh';

  const sha256 = await computeFileSha256(file);
  if (sha256) {
    if (registerInLibrary) {
      const cached = findCachedAudioByHash(sha256, options?.serverTracks);
      if (cached) {
        onProgress?.(100);
        rememberUploadedAudio({
          url: cached.url,
          title: cached.title || cleanTitle,
          sha256,
          sizeBytes: file.size,
        });
        return {
          url: cached.url,
          title: cached.title || cleanTitle,
          sha256,
          reused: true,
          track: cached.track,
        };
      }
    } else {
      const sfxCachedUrl = findCachedSfxByHash(sha256);
      if (sfxCachedUrl) {
        onProgress?.(100);
        return {
          url: sfxCachedUrl,
          title: cleanTitle,
          sha256,
          reused: true,
        };
      }
    }
  }

  const info = await getUploadStorageInfo();
  const mime = resolveAudioMime(file);

  if (info.storageMode === 'cloudinary') {
    if (file.size > PUBLIC_BLOB_AUDIO_BYTES) {
      throw new Error(
        `File nhạc tối đa ${Math.round(PUBLIC_BLOB_AUDIO_BYTES / (1024 * 1024))}MB. Hãy nén nhỏ hơn hoặc dán link HTTPS.`,
      );
    }
    const uploaded = await uploadFileToCloudinary({
      file,
      filename: file.name,
      scope: 'gift',
      kind: 'audio',
      onProgress,
    });
    if (registerInLibrary) {
      rememberUploadedAudio({
        url: uploaded.url,
        title: cleanTitle,
        sha256,
        sizeBytes: file.size,
      });
      const reg = await registerBlobTrackOnServer({
        url: uploaded.url,
        title: cleanTitle,
        originalFilename: file.name,
        mimeType: mime,
        sizeBytes: file.size,
        sha256,
      });
      return {
        url: reg.track?.url || uploaded.url,
        title: reg.track?.title || cleanTitle,
        sha256,
        reused: Boolean(reg.reused),
        track: reg.track,
        tracks: reg.tracks,
      };
    }
    rememberUploadedSfx({ url: uploaded.url, title: cleanTitle, sha256 });
    return { url: uploaded.url, title: cleanTitle, sha256, reused: false };
  }

  if (info.storageMode === 'vercel-blob') {
    if (file.size > PUBLIC_BLOB_AUDIO_BYTES) {
      throw new Error(
        `File nhạc tối đa ${Math.round(PUBLIC_BLOB_AUDIO_BYTES / (1024 * 1024))}MB. Hãy nén nhỏ hơn hoặc dán link HTTPS.`,
      );
    }
    let blobError: unknown = null;
    try {
      const { upload } = await import('@vercel/blob/client');
      const ext = extractAudioExtension(file.name);
      const blob = await upload(`christmas-gift/gift-audio/${Date.now()}${ext}`, file, {
        access: 'public',
        handleUploadUrl: '/api/gifts/blob-token',
        contentType: mime,
        onUploadProgress: (p) => onProgress?.(Math.min(95, Math.round(p.percentage))),
      });
      if (blob?.url) {
        if (registerInLibrary) {
          rememberUploadedAudio({
            url: blob.url,
            title: cleanTitle,
            sha256,
            sizeBytes: file.size,
          });
          const reg = await registerBlobTrackOnServer({
            url: blob.url,
            title: cleanTitle,
            originalFilename: file.name,
            mimeType: mime,
            sizeBytes: file.size,
            sha256,
          });
          return {
            url: reg.track?.url || blob.url,
            title: reg.track?.title || cleanTitle,
            sha256,
            reused: Boolean(reg.reused),
            track: reg.track,
            tracks: reg.tracks,
          };
        }
        rememberUploadedSfx({ url: blob.url, title: cleanTitle, sha256 });
        return { url: blob.url, title: cleanTitle, sha256, reused: false };
      }
    } catch (err) {
      blobError = err;
    }
    if (file.size > SERVERLESS_DIRECT_AUDIO_BYTES) {
      throw new Error(
        blobError instanceof Error && blobError.message
          ? `Không thể tải lên Vercel Blob: ${blobError.message}`
          : 'Không thể tải lên Vercel Blob.',
      );
    }
    // Small file: Blob token route failed, fall back to direct server upload below.
  }

  if (info.storageMode === 'vercel-tmp') {
    throw new Error(
      'Máy chủ Vercel chưa kết nối Cloudinary hoặc Vercel Blob nên không lưu được file nhạc. Hãy thêm CLOUDINARY_URL trên Vercel rồi Redeploy hoặc dán link nhạc HTTPS.',
    );
  }

  const directLimit =
    info.storageMode === 'vercel-blob' ? SERVERLESS_DIRECT_AUDIO_BYTES : SERVER_DIRECT_AUDIO_BYTES;
  if (file.size > directLimit) {
    throw new Error(
      `File nhạc tối đa ${Math.round(directLimit / (1024 * 1024))}MB. Hãy chọn file nhỏ hơn hoặc dán link HTTPS.`,
    );
  }

  const extraHeaders: Record<string, string> = {
    'X-Audio-Title': encodeURIComponent(cleanTitle),
    'X-Register-Library': registerInLibrary ? 'true' : 'false',
  };
  if (sha256) extraHeaders['X-Audio-Sha256'] = sha256;

  const { url, data } = await uploadAudioToServer(
    '/api/gifts/upload-audio',
    file,
    extraHeaders,
    onProgress,
  );
  if (registerInLibrary) {
    rememberUploadedAudio({ url, title: cleanTitle, sha256, sizeBytes: file.size });
  } else {
    rememberUploadedSfx({ url, title: cleanTitle, sha256 });
  }
  return {
    url,
    title: cleanTitle,
    sha256,
    reused: Boolean(data.reused),
    track: data.track as SyncedTrackItem | undefined,
    tracks: Array.isArray(data.tracks) ? (data.tracks as SyncedTrackItem[]) : undefined,
  };
}

export async function uploadGiftAudio(
  file: File,
  onProgress?: (percent: number) => void,
  options?: UploadGiftAudioOptions,
): Promise<string> {
  const res = await uploadGiftAudioWithLibrary(file, onProgress, options);
  return res.url;
}

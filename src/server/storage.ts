import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { del as blobDel, list as blobList, put as blobPut } from '@vercel/blob';
import {
  isSafeTrackFilename,
  MAX_AUDIO_BYTES,
  resolveSafeUploadPath,
  type StoredAdminCredential,
  type SystemMusicConfig,
  type SystemTrackItem,
} from '../utils/adminAuth.ts';
import {
  CUSTOM_SFX_SLOTS,
  createDefaultSfxConfig,
  normalizeSfxVolume,
  type CustomGiftSfxConfig,
  type CustomSfxSlot,
} from '../utils/sceneSfx.ts';
import {
  createDefaultSystemExperienceConfig,
  sanitizeSystemExperienceConfig,
} from '../utils/systemExperience.ts';
import { isSafeMediaUrl } from '../utils/giftLinkConfig.ts';
import {
  deleteCloudinaryResourceByUrl,
  hasCloudinaryStorage,
  readRawJsonFromCloudinary,
  uploadBufferToCloudinary,
  writeRawJsonToCloudinary,
} from './cloudinary.ts';

const ALLOWED_SFX_SLOTS: ReadonlySet<CustomSfxSlot> = new Set(CUSTOM_SFX_SLOTS.map((s) => s.id));

export type StorageMode = 'cloudinary' | 'vercel-blob' | 'local-disk' | 'vercel-tmp';

export interface ChunkSessionMeta {
  uploadId: string;
  ext: string;
  canonicalMime: string;
  cleanTitle: string;
  totalSize: number;
  totalChunks: number;
  receivedChunks: number[];
  autoActivate: boolean;
  createdAt: number;
}

const BLOB_CONFIG_PATH = 'christmas-gift/music-config.json';
const BLOB_AUTH_PATH = 'christmas-gift/admin-auth.json';

export function isVercelRuntime(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

export function hasBlobStorage(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim());
}

export function getStorageMode(): StorageMode {
  if (hasCloudinaryStorage()) return 'cloudinary';
  if (hasBlobStorage()) return 'vercel-blob';
  if (isVercelRuntime()) return 'vercel-tmp';
  return 'local-disk';
}

function hasPersistentCloudStorage(): boolean {
  return hasCloudinaryStorage() || hasBlobStorage();
}

function resolveWritableDataDir(): string {
  const preferred = isVercelRuntime()
    ? path.join(os.tmpdir(), 'christmas-gift-data')
    : path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(path.join(preferred, 'uploads'), { recursive: true });
    fs.mkdirSync(path.join(preferred, 'chunks'), { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'christmas-gift-data');
    fs.mkdirSync(path.join(fallback, 'uploads'), { recursive: true });
    fs.mkdirSync(path.join(fallback, 'chunks'), { recursive: true });
    return fallback;
  }
}

export const DATA_DIR = resolveWritableDataDir();
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const CHUNKS_DIR = path.join(DATA_DIR, 'chunks');
export const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
export const MUSIC_CONFIG_FILE = path.join(DATA_DIR, 'music-config.json');
const SESSION_SECRET_FILE = path.join(DATA_DIR, 'session-secret.key');

export function resolveSessionSecret(): Buffer | string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  // On serverless (Vercel), derive a deterministic secret from ADMIN_PASSWORD if configured
  // so signed tokens stay valid across cold starts and multiple function instances.
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    return crypto
      .createHash('sha256')
      .update(`christmas-gift-session-v1:${process.env.ADMIN_USERNAME?.trim() || 'lekimlam'}:${envPass}`)
      .digest();
  }
  // Local/ephemeral fallback: persist a random secret in DATA_DIR so restarts stay signed in
  try {
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const saved = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const fresh = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SESSION_SECRET_FILE, fresh, { encoding: 'utf8', mode: 0o600 });
    return fresh;
  } catch {
    return crypto.randomBytes(32);
  }
}

export function createDefaultMusicConfig(): SystemMusicConfig {
  return {
    activeTrackId: '',
    volume: 0.72,
    updatedAt: '2026-12-24T00:00:00.000Z',
    tracks: [],
    sfx: createDefaultSfxConfig(),
    experience: createDefaultSystemExperienceConfig(),
  };
}

export function sanitizeSystemSfxConfig(raw: unknown): CustomGiftSfxConfig {
  const def = createDefaultSfxConfig();
  if (typeof raw !== 'object' || raw === null) return def;
  const input = raw as Partial<CustomGiftSfxConfig>;
  const customUrls: Partial<Record<CustomSfxSlot, string>> = {};
  if (typeof input.customUrls === 'object' && input.customUrls !== null) {
    for (const [k, v] of Object.entries(input.customUrls)) {
      if (!ALLOWED_SFX_SLOTS.has(k as CustomSfxSlot)) continue;
      if (typeof v !== 'string') continue;
      const trimmed = v.trim().slice(0, 1200);
      if (trimmed && isSafeMediaUrl(trimmed, false)) {
        customUrls[k as CustomSfxSlot] = trimmed;
      }
    }
  }
  const slotVolumes: Partial<Record<CustomSfxSlot, number>> = {};
  if (typeof input.slotVolumes === 'object' && input.slotVolumes !== null) {
    for (const [k, v] of Object.entries(input.slotVolumes)) {
      if (!ALLOWED_SFX_SLOTS.has(k as CustomSfxSlot)) continue;
      if (typeof v === 'number' && Number.isFinite(v)) {
        slotVolumes[k as CustomSfxSlot] = normalizeSfxVolume(v, 1);
      }
    }
  }
  const slotEnabled: Partial<Record<CustomSfxSlot, boolean>> = {};
  if (typeof input.slotEnabled === 'object' && input.slotEnabled !== null) {
    for (const [k, v] of Object.entries(input.slotEnabled)) {
      if (!ALLOWED_SFX_SLOTS.has(k as CustomSfxSlot)) continue;
      if (typeof v === 'boolean') {
        slotEnabled[k as CustomSfxSlot] = v;
      }
    }
  }
  const santaSpeechText =
    typeof input.santaSpeechText === 'string' && input.santaSpeechText.trim()
      ? input.santaSpeechText.trim().slice(0, 110)
      : def.santaSpeechText;
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : def.enabled,
    volume: normalizeSfxVolume(input.volume, def.volume),
    santaVoiceEnabled:
      typeof input.santaVoiceEnabled === 'boolean'
        ? input.santaVoiceEnabled
        : def.santaVoiceEnabled,
    santaSpeechText,
    customUrls,
    slotVolumes,
    slotEnabled,
  };
}

function sanitizeMusicConfig(parsed: Partial<SystemMusicConfig>, checkLocalExists: boolean): SystemMusicConfig {
  const tracks = Array.isArray(parsed.tracks)
    ? parsed.tracks.filter((t): t is SystemTrackItem => {
        if (
          typeof t !== 'object' ||
          t === null ||
          typeof t.id !== 'string' ||
          typeof t.title !== 'string' ||
          typeof t.filename !== 'string' ||
          typeof t.mimeType !== 'string'
        ) {
          return false;
        }
        // External HTTPS or Vercel Blob URL tracks don't rely on local uploads dir
        if (typeof t.url === 'string' && t.url.startsWith('https://')) {
          return true;
        }
        const safePath = resolveSafeUploadPath(UPLOADS_DIR, t.filename);
        if (!safePath) return false;
        return checkLocalExists ? fs.existsSync(safePath) : true;
      })
    : [];

  const activeTrackId =
    typeof parsed.activeTrackId === 'string' &&
    (parsed.activeTrackId === '' || tracks.some((t) => t.id === parsed.activeTrackId))
      ? parsed.activeTrackId
      : '';

  const volume =
    typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
      ? Math.min(1, Math.max(0, parsed.volume))
      : 0.72;

  return {
    activeTrackId,
    volume,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    tracks,
    sfx: sanitizeSystemSfxConfig(parsed.sfx),
    experience: sanitizeSystemExperienceConfig(parsed.experience),
  };
}

async function readJsonFromBlob<T>(pathname: string): Promise<T | null> {
  if (!hasBlobStorage()) return null;
  try {
    const result = await blobList({ prefix: pathname, limit: 5 });
    const exact = result.blobs.find((b) => b.pathname === pathname) ?? result.blobs[0];
    if (!exact) return null;
    const res = await fetch(exact.url, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function writeJsonToBlob(pathname: string, data: unknown): Promise<void> {
  if (!hasBlobStorage()) return;
  await blobPut(pathname, JSON.stringify(data, null, 2), {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

export async function readStoredAdminCredential(): Promise<StoredAdminCredential | null> {
  if (hasCloudinaryStorage()) {
    const fromCloud = await readRawJsonFromCloudinary<Partial<StoredAdminCredential>>(BLOB_AUTH_PATH);
    if (
      fromCloud &&
      typeof fromCloud.username === 'string' &&
      typeof fromCloud.salt === 'string' &&
      typeof fromCloud.hash === 'string'
    ) {
      return {
        username: fromCloud.username,
        salt: fromCloud.salt,
        hash: fromCloud.hash,
        createdAt:
          typeof fromCloud.createdAt === 'string' ? fromCloud.createdAt : new Date().toISOString(),
      };
    }
  }

  if (hasBlobStorage()) {
    const fromBlob = await readJsonFromBlob<Partial<StoredAdminCredential>>(BLOB_AUTH_PATH);
    if (
      fromBlob &&
      typeof fromBlob.username === 'string' &&
      typeof fromBlob.salt === 'string' &&
      typeof fromBlob.hash === 'string'
    ) {
      return {
        username: fromBlob.username,
        salt: fromBlob.salt,
        hash: fromBlob.hash,
        createdAt:
          typeof fromBlob.createdAt === 'string' ? fromBlob.createdAt : new Date().toISOString(),
      };
    }
  }

  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function claimAdminCredentialAtomic(cred: StoredAdminCredential): Promise<boolean> {
  if (hasCloudinaryStorage()) {
    const existing = await readStoredAdminCredential();
    if (existing) return false;
    await writeRawJsonToCloudinary(BLOB_AUTH_PATH, cred);
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(cred, null, 2), 'utf8');
    } catch {
      // Ignore secondary cache write failure
    }
    return true;
  }

  if (hasBlobStorage()) {
    const existing = await readStoredAdminCredential();
    if (existing) return false;
    await writeJsonToBlob(BLOB_AUTH_PATH, cred);
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(cred, null, 2), 'utf8');
    } catch {
      // Ignore secondary cache write failure
    }
    return true;
  }

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(cred, null, 2), {
      encoding: 'utf8',
      flag: 'wx',
    });
    return true;
  } catch {
    return false;
  }
}

export async function readMusicConfig(): Promise<SystemMusicConfig> {
  if (hasCloudinaryStorage()) {
    const fromCloud = await readRawJsonFromCloudinary<Partial<SystemMusicConfig>>(BLOB_CONFIG_PATH);
    if (fromCloud) {
      return sanitizeMusicConfig(fromCloud, false);
    }
  }

  if (hasBlobStorage()) {
    const fromBlob = await readJsonFromBlob<Partial<SystemMusicConfig>>(BLOB_CONFIG_PATH);
    if (fromBlob) {
      return sanitizeMusicConfig(fromBlob, false);
    }
  }

  try {
    if (!fs.existsSync(MUSIC_CONFIG_FILE)) {
      return createDefaultMusicConfig();
    }
    const raw = fs.readFileSync(MUSIC_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SystemMusicConfig>;
    return sanitizeMusicConfig(parsed, true);
  } catch {
    return createDefaultMusicConfig();
  }
}

export async function saveMusicConfig(cfg: SystemMusicConfig): Promise<void> {
  if (hasCloudinaryStorage()) {
    await writeRawJsonToCloudinary(BLOB_CONFIG_PATH, cfg);
  } else if (hasBlobStorage()) {
    await writeJsonToBlob(BLOB_CONFIG_PATH, cfg);
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(MUSIC_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch {
    if (!hasPersistentCloudStorage()) {
      throw new Error('Không thể lưu cấu hình nhạc lên bộ nhớ máy chủ.');
    }
  }
}

export async function persistAudioTrackBuffer(input: {
  id: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ url?: string; source: 'local' | 'blob' | 'cloudinary' }> {
  if (hasCloudinaryStorage()) {
    const uploaded = await uploadBufferToCloudinary({
      buffer: input.buffer,
      filename: input.filename,
      mimeType: input.mimeType,
      folder: 'christmas-gift/tracks',
      resourceType: 'auto',
    });
    return { url: uploaded.secureUrl, source: 'cloudinary' };
  }

  if (hasBlobStorage()) {
    const uploaded = await blobPut(`christmas-gift/tracks/${input.filename}`, input.buffer, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: input.mimeType,
    });
    return { url: uploaded.url, source: 'blob' };
  }

  const safePath = resolveSafeUploadPath(UPLOADS_DIR, input.filename);
  if (!safePath) {
    throw new Error('Tên file lưu trữ không hợp lệ.');
  }
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(safePath, input.buffer);
  return { source: 'local' };
}

export function normalizeSha256(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(trimmed) ? trimmed : undefined;
}

const MAX_STORED_LIBRARY_TRACKS = 150;

export async function upsertTrackIntoMusicConfig(input: {
  id?: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url?: string;
  source: 'local' | 'blob' | 'cloudinary' | 'url';
  sha256?: string;
  autoActivate?: boolean;
}): Promise<{ track: SystemTrackItem; config: SystemMusicConfig; reused: boolean }> {
  const cfg = await readMusicConfig();
  const cleanHash = normalizeSha256(input.sha256);

  const existing = cfg.tracks.find((t) => {
    if (input.url && t.url && t.url === input.url) return true;
    if (cleanHash && t.sha256 && t.sha256 === cleanHash) return true;
    return false;
  });

  if (existing) {
    if (input.autoActivate && cfg.activeTrackId !== existing.id) {
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        activeTrackId: existing.id,
        updatedAt: new Date().toISOString(),
      };
      await saveMusicConfig(nextCfg);
      return { track: existing, config: nextCfg, reused: true };
    }
    return { track: existing, config: cfg, reused: true };
  }

  const id = input.id || `track-${crypto.randomUUID()}`;
  const newTrack: SystemTrackItem = {
    id,
    title: input.title,
    filename: input.filename,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    uploadedAt: new Date().toISOString(),
    url: input.url,
    source: input.source,
    ...(cleanHash ? { sha256: cleanHash } : {}),
  };

  const activeId = input.autoActivate ? newTrack.id : cfg.activeTrackId;
  const combined = [newTrack, ...cfg.tracks];
  const capped =
    combined.length <= MAX_STORED_LIBRARY_TRACKS
      ? combined
      : combined.filter((t, idx) => idx < MAX_STORED_LIBRARY_TRACKS || t.id === activeId);

  const nextCfg: SystemMusicConfig = {
    ...cfg,
    activeTrackId: activeId,
    updatedAt: new Date().toISOString(),
    tracks: capped,
  };

  await saveMusicConfig(nextCfg);
  return { track: newTrack, config: nextCfg, reused: false };
}

export async function removeStoredTrackFile(track: SystemTrackItem): Promise<void> {
  if (track.source === 'cloudinary' && track.url && hasCloudinaryStorage()) {
    await deleteCloudinaryResourceByUrl(track.url);
  }

  if (track.source === 'blob' && track.url && hasBlobStorage()) {
    try {
      await blobDel(track.url);
    } catch {
      // Ignore missing blob on delete
    }
  }

  if (isSafeTrackFilename(track.filename)) {
    const safePath = resolveSafeUploadPath(UPLOADS_DIR, track.filename);
    if (safePath && fs.existsSync(safePath)) {
      try {
        fs.unlinkSync(safePath);
      } catch {
        // Ignore unlink race
      }
    }
  }
}

// --- Chunked upload helpers (2MB chunks -> supports up to 50MB smoothly) ---
function isSafeUploadId(uploadId: string): boolean {
  return /^[a-f0-9-]{16,64}$/i.test(uploadId);
}

function getChunkDir(uploadId: string): string | null {
  if (!isSafeUploadId(uploadId)) return null;
  const base = path.resolve(CHUNKS_DIR);
  const resolved = path.resolve(base, uploadId);
  if (!resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

function cleanupStaleChunkSessions() {
  try {
    if (!fs.existsSync(CHUNKS_DIR)) return;
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const entry of fs.readdirSync(CHUNKS_DIR)) {
      const dir = path.join(CHUNKS_DIR, entry);
      const stat = fs.statSync(dir);
      if (stat.isDirectory() && stat.mtimeMs < cutoff) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  } catch {
    // Ignore cleanup errors
  }
}

export function initChunkUploadSession(input: {
  ext: string;
  canonicalMime: string;
  cleanTitle: string;
  totalSize: number;
  totalChunks: number;
  autoActivate: boolean;
}): ChunkSessionMeta {
  cleanupStaleChunkSessions();
  const uploadId = crypto.randomUUID();
  const dir = getChunkDir(uploadId);
  if (!dir) {
    throw new Error('Không thể khởi tạo phiên tải nhạc.');
  }
  fs.mkdirSync(dir, { recursive: true });
  const meta: ChunkSessionMeta = {
    uploadId,
    ext: input.ext,
    canonicalMime: input.canonicalMime,
    cleanTitle: input.cleanTitle,
    totalSize: input.totalSize,
    totalChunks: input.totalChunks,
    receivedChunks: [],
    autoActivate: input.autoActivate,
    createdAt: Date.now(),
  };
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta), 'utf8');
  return meta;
}

export function writeUploadChunk(
  uploadId: string,
  chunkIndex: number,
  data: Buffer,
): { ok: boolean; error?: string; meta?: ChunkSessionMeta } {
  const dir = getChunkDir(uploadId);
  if (!dir || !fs.existsSync(path.join(dir, 'meta.json'))) {
    return { ok: false, error: 'Phiên tải file nhạc không tồn tại hoặc đã hết hạn.' };
  }
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) as ChunkSessionMeta;
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= meta.totalChunks) {
    return { ok: false, error: 'Chỉ số mảnh dữ liệu không hợp lệ.' };
  }

  fs.writeFileSync(path.join(dir, `part-${String(chunkIndex).padStart(5, '0')}.bin`), data);
  if (!meta.receivedChunks.includes(chunkIndex)) {
    meta.receivedChunks.push(chunkIndex);
    meta.receivedChunks.sort((a, b) => a - b);
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta), 'utf8');
  }
  return { ok: true, meta };
}

export async function finalizeChunkUploadSession(uploadId: string): Promise<{
  ok: boolean;
  error?: string;
  track?: SystemTrackItem;
  autoActivate?: boolean;
}> {
  const dir = getChunkDir(uploadId);
  if (!dir || !fs.existsSync(path.join(dir, 'meta.json'))) {
    return { ok: false, error: 'Phiên tải file nhạc không tồn tại hoặc đã hết hạn.' };
  }

  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) as ChunkSessionMeta;
  const buffers: Buffer[] = [];
  let assembledSize = 0;

  try {
    for (let i = 0; i < meta.totalChunks; i++) {
      const partPath = path.join(dir, `part-${String(i).padStart(5, '0')}.bin`);
      if (!fs.existsSync(partPath)) {
        return { ok: false, error: `Thiếu mảnh dữ liệu ${i + 1}/${meta.totalChunks}. Vui lòng thử tải lại.` };
      }
      const partBuf = fs.readFileSync(partPath);
      assembledSize += partBuf.length;
      if (assembledSize > MAX_AUDIO_BYTES) {
        return { ok: false, error: 'Dung lượng file nhạc vượt quá giới hạn 50MB.' };
      }
      buffers.push(partBuf);
    }

    const fullBuffer = Buffer.concat(buffers, assembledSize);
    const id = `track-${crypto.randomUUID()}`;
    const filename = `${id}.${meta.ext}`;
    const saved = await persistAudioTrackBuffer({
      id,
      filename,
      mimeType: meta.canonicalMime,
      buffer: fullBuffer,
    });

    const track: SystemTrackItem = {
      id,
      title: meta.cleanTitle,
      filename,
      mimeType: meta.canonicalMime,
      sizeBytes: fullBuffer.length,
      uploadedAt: new Date().toISOString(),
      url: saved.url,
      source: saved.source,
    };

    return { ok: true, track, autoActivate: meta.autoActivate };
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }
}

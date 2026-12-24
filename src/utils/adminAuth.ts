import crypto from 'node:crypto';
import path from 'node:path';
import type { CustomGiftSfxConfig } from './sceneSfx.ts';
import type { SystemExperienceConfig } from './systemExperience.ts';

export interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
  createdAt: string;
}

export interface SystemTrackItem {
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

export interface SystemMusicConfig {
  activeTrackId: string; // '' (no music) or a SystemTrackItem.id
  volume: number; // 0 to 1
  updatedAt: string;
  tracks: SystemTrackItem[];
  sfx?: CustomGiftSfxConfig;
  experience?: SystemExperienceConfig;
}

export const ALLOWED_AUDIO_MIME_TO_EXT: Readonly<Record<string, string>> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/wave': 'wav',
  'audio/x-wav': 'wav',
  'audio/vnd.wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/mp4a-latm': 'm4a',
  'audio/aac': 'aac',
  'audio/x-aac': 'aac',
  'audio/aacp': 'aac',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
};

export const EXT_TO_CANONICAL_AUDIO_MIME: Readonly<Record<string, string>> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  webm: 'audio/webm',
  flac: 'audio/flac',
};

export const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB (uploaded in 2MB chunks)
export const UPLOAD_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB per request (safe under Vercel 4.5MB limit)

export function hashPasswordScrypt(
  password: string,
  saltHex?: string,
): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return {
    salt,
    hash: derived.toString('hex'),
  };
}

export function verifyPasswordScrypt(
  password: string,
  saltHex: string,
  expectedHashHex: string,
): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signSessionToken(
  username: string,
  secret: Buffer | string,
  ttlMs = 12 * 60 * 60 * 1000,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      exp: Date.now() + ttlMs,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: Buffer | string,
): { valid: boolean; username?: string } {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  if (!payload || !sig) return { valid: false };

  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return { valid: false };
    }
    if (Date.now() > parsed.exp) {
      return { valid: false };
    }
    return { valid: true, username: parsed.sub };
  } catch {
    return { valid: false };
  }
}

function extractExtensionFromName(originalFilename?: string): string {
  if (!originalFilename) return '';
  const cleaned = originalFilename.split('?')[0].split('#')[0].trim();
  const match = /\.([a-z0-9]{2,5})$/i.exec(cleaned);
  return match ? match[1].toLowerCase() : '';
}

export function validateAudioUploadMeta(input: {
  mimeType: string;
  sizeBytes: number;
  title?: string;
  originalFilename?: string;
}): {
  valid: boolean;
  ext?: string;
  canonicalMime?: string;
  cleanTitle?: string;
  error?: string;
} {
  const baseMime = (input.mimeType || '').split(';')[0].trim().toLowerCase();
  const fileExt = extractExtensionFromName(input.originalFilename);

  let ext: string | undefined = ALLOWED_AUDIO_MIME_TO_EXT[baseMime];

  // Windows & some browsers report .m4a as video/mp4, empty string, or application/octet-stream
  if (!ext) {
    const genericOrM4aContainer =
      baseMime === '' ||
      baseMime === 'application/octet-stream' ||
      baseMime === 'binary/octet-stream' ||
      (baseMime === 'video/mp4' && fileExt === 'm4a') ||
      (baseMime === 'video/webm' && fileExt === 'webm') ||
      (baseMime === 'application/ogg' && (fileExt === 'ogg' || fileExt === 'opus'));

    if (genericOrM4aContainer && fileExt && EXT_TO_CANONICAL_AUDIO_MIME[fileExt]) {
      ext = fileExt === 'opus' ? 'ogg' : fileExt;
    }
  }

  if (!ext) {
    return {
      valid: false,
      error:
        'Định dạng âm thanh không được hỗ trợ. Hãy chọn file MP3, M4A, WAV, OGG, AAC, FLAC hoặc WEBM.',
    };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { valid: false, error: 'File nhạc trống hoặc không hợp lệ.' };
  }
  if (input.sizeBytes > MAX_AUDIO_BYTES) {
    return { valid: false, error: 'Dung lượng file nhạc vượt quá giới hạn 50MB.' };
  }
  const canonicalMime = EXT_TO_CANONICAL_AUDIO_MIME[ext] || 'audio/mpeg';
  const rawTitle = (input.title || '').replace(/[\r\n\t]+/g, ' ').trim();
  const cleanTitle = rawTitle.slice(0, 100) || 'Nhạc Giáng sinh tùy chỉnh';
  return { valid: true, ext, canonicalMime, cleanTitle };
}

export function validateExternalAudioUrl(
  rawUrl: string,
  title?: string,
): { valid: boolean; cleanUrl?: string; cleanTitle?: string; mimeType?: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng nhập đường dẫn nhạc (https://...).' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Đường dẫn nhạc không đúng định dạng URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Chỉ hỗ trợ đường dẫn nhạc bảo mật bắt đầu bằng https://.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { valid: false, error: 'Không cho phép đường dẫn nội bộ.' };
  }

  const ext = extractExtensionFromName(parsed.pathname);
  const mimeType = (ext && EXT_TO_CANONICAL_AUDIO_MIME[ext]) || 'audio/mpeg';
  const rawTitle = (title || '').replace(/[\r\n\t]+/g, ' ').trim();
  const fallbackName = decodeURIComponent(parsed.pathname.split('/').pop() || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const cleanTitle = (rawTitle || fallbackName || 'Nhạc Giáng sinh trực tuyến').slice(0, 100);

  return {
    valid: true,
    cleanUrl: parsed.toString(),
    cleanTitle,
    mimeType,
  };
}

export function isSafeTrackFilename(filename: string): boolean {
  return /^(track|sfx)-[a-z0-9-]{8,64}\.(mp3|wav|ogg|m4a|aac|webm|flac)$/i.test(filename);
}

export function resolveSafeUploadPath(uploadsDir: string, filename: string): string | null {
  if (!isSafeTrackFilename(filename)) return null;
  const baseDir = path.resolve(uploadsDir);
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

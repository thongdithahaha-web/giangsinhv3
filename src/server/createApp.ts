import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import {
  ALLOWED_AUDIO_MIME_TO_EXT,
  constantTimeStringEqual,
  hashPasswordScrypt,
  MAX_AUDIO_BYTES,
  resolveSafeUploadPath,
  signSessionToken,
  UPLOAD_CHUNK_BYTES,
  validateAudioUploadMeta,
  validateExternalAudioUrl,
  verifyPasswordScrypt,
  verifySessionToken,
  type StoredAdminCredential,
  type SystemMusicConfig,
  type SystemTrackItem,
} from '../utils/adminAuth.ts';
import {
  claimAdminCredentialAtomic,
  finalizeChunkUploadSession,
  getStorageMode,
  hasBlobStorage,
  initChunkUploadSession,
  isVercelRuntime,
  normalizeSha256,
  persistAudioTrackBuffer,
  readMusicConfig,
  readStoredAdminCredential,
  removeStoredTrackFile,
  resolveSessionSecret,
  sanitizeSystemSfxConfig,
  saveMusicConfig,
  UPLOADS_DIR,
  upsertTrackIntoMusicConfig,
  writeUploadChunk,
} from './storage.ts';
import { sanitizeSystemExperienceConfig } from '../utils/systemExperience.ts';
import {
  createBrowserUploadSignature,
  hasCloudinaryStorage,
  isTrustedCloudinaryAssetUrl,
} from './cloudinary.ts';
import {
  ALLOWED_IMAGE_MIME_TO_EXT,
  isSafeMediaUrl,
  isValidGiftId,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_SERVERLESS_AUDIO_BYTES,
  validateAndSanitizeGiftConfig,
} from '../utils/giftLinkConfig.ts';
import { CUSTOM_SFX_SLOTS, type CustomSfxSlot } from '../utils/sceneSfx.ts';
import {
  persistGiftImageBuffer,
  readCustomGiftConfig,
  resolveSafeGiftImagePath,
  saveCustomGiftConfig,
} from './giftStore.ts';

const PUBLIC_GIFT_AUDIO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB cap for unauthenticated gift-link uploads

const ALLOWED_SFX_SLOT_SET: ReadonlySet<CustomSfxSlot> = new Set(CUSTOM_SFX_SLOTS.map((s) => s.id));

interface AuthenticatedRequest extends Request {
  adminUsername?: string;
}

const SESSION_SECRET = resolveSessionSecret();
const sseClients = new Set<Response>();

function getConfiguredEnvCredentials(): { username: string; password: string } | null {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (!envPass) return null;
  const envUser = process.env.ADMIN_USERNAME?.trim() || 'lekimlam';
  return { username: envUser, password: envPass };
}

function broadcastMusicConfig(cfg: SystemMusicConfig) {
  const payload = `event: music-updated\ndata: ${JSON.stringify(cfg)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

const NO_PERSISTENT_STORAGE_MESSAGE =
  'Máy chủ Vercel chưa kết nối kho lưu trữ lâu dài (Cloudinary hoặc Vercel Blob). ' +
  'Hãy thêm biến CLOUDINARY_URL (hoặc CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) trên Vercel rồi Redeploy, hoặc dán link HTTPS trực tiếp.';

/** On Vercel without Blob, /tmp is per-instance and ephemeral: refuse instead of returning a dead link. */
function rejectIfNoPersistentStorage(res: Response): boolean {
  if (getStorageMode() !== 'vercel-tmp') return false;
  res.status(503).json({ error: NO_PERSISTENT_STORAGE_MESSAGE, code: 'NO_PERSISTENT_STORAGE' });
  return true;
}

const BLOB_AUDIO_CONTENT_TYPES = [
  ...Object.keys(ALLOWED_AUDIO_MIME_TO_EXT),
  'video/mp4',
  'video/webm',
  'application/ogg',
  'application/octet-stream',
];

function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập quản trị.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const check = verifySessionToken(token, SESSION_SECRET);
  if (!check.valid || !check.username) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.' });
    return;
  }
  req.adminUsername = check.username;
  next();
}

function decodeHeaderValue(raw: string | undefined): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  // Vercel's Node helpers may already have consumed + parsed the request body (req.body lazy prop).
  // Flag it so body-parser does not try to re-read a drained stream ("stream is not readable").
  if (isVercelRuntime()) {
    app.use((req: Request & { _body?: boolean }, res, next) => {
      if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
        next();
        return;
      }
      try {
        const pre = (req as { body?: unknown }).body;
        if (pre !== undefined && pre !== null && !req._body) {
          req._body = true;
        }
      } catch {
        res.status(400).json({ error: 'Dữ liệu gửi lên không hợp lệ.' });
        return;
      }
      next();
    });
  }

  app.use(express.json({ limit: '4mb' }));

  // --- Admin Auth Status + Storage Capability ---
  app.get('/api/admin/status', async (_req, res, next) => {
    try {
      const storageMode = getStorageMode();
      const maxUploadBytes = MAX_AUDIO_BYTES;
      const chunkBytes = UPLOAD_CHUNK_BYTES;

      const envCreds = getConfiguredEnvCredentials();
      if (envCreds) {
        res.json({
          mode: 'env',
          usernameHint: envCreds.username,
          storageMode,
          maxUploadBytes,
          chunkBytes,
        });
        return;
      }

      const stored = await readStoredAdminCredential();
      if (stored) {
        res.json({
          mode: 'claimed',
          usernameHint: stored.username,
          storageMode,
          maxUploadBytes,
          chunkBytes,
        });
        return;
      }

      res.json({
        mode: 'setup-required',
        usernameHint: process.env.ADMIN_USERNAME?.trim() || 'lekimlam',
        storageMode,
        maxUploadBytes,
        chunkBytes,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- First-run atomic admin setup ---
  app.post('/api/admin/setup', async (req, res, next) => {
    try {
      if (getConfiguredEnvCredentials() || (await readStoredAdminCredential())) {
        res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' });
        return;
      }
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || username.length < 3 || username.length > 40) {
        res.status(400).json({ error: 'Tên đăng nhập phải từ 3 đến 40 ký tự.' });
        return;
      }
      if (!password || password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Mật khẩu quản trị phải từ 6 ký tự trở lên.' });
        return;
      }

      const { salt, hash } = hashPasswordScrypt(password);
      const cred: StoredAdminCredential = {
        username,
        salt,
        hash,
        createdAt: new Date().toISOString(),
      };
      const claimed = await claimAdminCredentialAtomic(cred);
      if (!claimed) {
        res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập.' });
        return;
      }

      const token = signSessionToken(username, SESSION_SECRET);
      res.status(201).json({ token, username });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Login ---
  app.post('/api/admin/login', async (req, res, next) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
        return;
      }

      const envCreds = getConfiguredEnvCredentials();
      if (envCreds) {
        const userMatch = constantTimeStringEqual(username, envCreds.username);
        const passMatch = constantTimeStringEqual(password, envCreds.password);
        if (!userMatch || !passMatch) {
          res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu quản trị.' });
          return;
        }
        const token = signSessionToken(envCreds.username, SESSION_SECRET);
        res.json({ token, username: envCreds.username });
        return;
      }

      const stored = await readStoredAdminCredential();
      if (!stored) {
        res.status(403).json({ error: 'Chưa thiết lập mật khẩu quản trị lần đầu.' });
        return;
      }

      const userMatch = constantTimeStringEqual(username, stored.username);
      const passMatch = verifyPasswordScrypt(password, stored.salt, stored.hash);
      if (!userMatch || !passMatch) {
        res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu quản trị.' });
        return;
      }

      const token = signSessionToken(stored.username, SESSION_SECRET);
      res.json({ token, username: stored.username });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/admin/me', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    res.json({ username: req.adminUsername });
  });

  // --- Public System Music Config (alias /api/music-config for backwards compatibility) ---
  app.get(['/api/music/config', '/api/music-config'], async (_req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.json(await readMusicConfig());
    } catch (err) {
      next(err);
    }
  });

  // --- Cached Native Vietnamese TTS for Santa Claus Speech (works identically on iOS/Android/Chrome/Vercel) ---
  const santaTtsCache = new Map<string, Buffer>();
  app.get('/api/tts/santa', async (req, res) => {
    try {
      const rawText = typeof req.query.text === 'string' ? req.query.text : '';
      const cleanText =
        rawText.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 130) ||
        'Hãy nhận những hộp quà này nhé!';

      const cached = santaTtsCache.get(cleanText);
      if (cached) {
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(cached);
        return;
      }

      const ttsEndpoint = `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=vi&client=gtx&q=${encodeURIComponent(cleanText)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const upstream = await fetch(ttsEndpoint, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'audio/mpeg,audio/*;q=0.9,*/*;q=0.5',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeout));

      if (!upstream.ok) {
        res.status(502).json({ error: 'TTS tạm thời không khả dụng.' });
        return;
      }
      const arrBuf = await upstream.arrayBuffer();
      const audioBuf = Buffer.from(arrBuf);
      if (audioBuf.length < 256 || audioBuf.length > 512 * 1024) {
        res.status(502).json({ error: 'Dữ liệu giọng nói không hợp lệ.' });
        return;
      }
      if (santaTtsCache.size >= 24) {
        const firstKey = santaTtsCache.keys().next().value;
        if (firstKey) santaTtsCache.delete(firstKey);
      }
      santaTtsCache.set(cleanText, audioBuf);

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(audioBuf);
    } catch {
      res.status(502).json({ error: 'Không thể tạo giọng nói Tiếng Việt lúc này.' });
    }
  });

  // --- Live Music SSE (persistent on Node servers; short snapshot + retry on Vercel to avoid 504 timeout) ---
  app.get('/api/music/events', async (req, res, next) => {
    try {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const current = await readMusicConfig();
      res.write(`retry: 4000\nevent: music-updated\ndata: ${JSON.stringify(current)}\n\n`);

      if (isVercelRuntime()) {
        // Serverless functions must not stay open indefinitely; close cleanly after pushing latest config
        res.end();
        return;
      }

      sseClients.add(res);
      const keepAlive = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(keepAlive);
          sseClients.delete(res);
        }
      }, 25000);

      req.on('close', () => {
        clearInterval(keepAlive);
        sseClients.delete(res);
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Safe Audio File Streaming with Range support (music tracks + custom SFX files) ---
  app.get('/api/music/files/:filename', async (req, res, next) => {
    try {
      const filename = req.params.filename;
      const cfg = await readMusicConfig();
      const track = cfg.tracks.find((t) => t.filename === filename);

      // If stored in Vercel Blob or external HTTPS CDN, redirect directly
      if (track?.url && track.url.startsWith('https://')) {
        res.redirect(302, track.url);
        return;
      }

      const safePath = resolveSafeUploadPath(UPLOADS_DIR, filename);
      if (!safePath || !fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Không tìm thấy file âm thanh trên máy chủ.' });
        return;
      }

      const ext = filename.split('.').pop()?.toLowerCase() || 'mp3';
      const fallbackMime =
        ext === 'wav'
          ? 'audio/wav'
          : ext === 'ogg'
            ? 'audio/ogg'
            : ext === 'm4a'
              ? 'audio/mp4'
              : ext === 'aac'
                ? 'audio/aac'
                : ext === 'webm'
                  ? 'audio/webm'
                  : ext === 'flac'
                    ? 'audio/flac'
                    : 'audio/mpeg';

      const stat = fs.statSync(safePath);
      const total = stat.size;
      res.setHeader('Content-Type', track?.mimeType || fallbackMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');

      const range = req.header('range');
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
          if (start <= end && start < total) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
            res.setHeader('Content-Length', String(end - start + 1));
            fs.createReadStream(safePath, { start, end }).pipe(res);
            return;
          }
        }
      }

      res.setHeader('Content-Length', String(total));
      fs.createReadStream(safePath).pipe(res);
    } catch (err) {
      next(err);
    }
  });

  // --- Signed Direct Browser -> Cloudinary CDN Upload (50MB audio & images, no 4.5MB Vercel body limit) ---
  app.post('/api/cloudinary/sign', (req: AuthenticatedRequest, res) => {
    if (!hasCloudinaryStorage()) {
      res.status(503).json({
        error: 'Cloudinary chưa được cấu hình trên máy chủ (thiếu CLOUDINARY_URL hoặc CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET).',
      });
      return;
    }

    const scope = req.body?.scope === 'admin' ? 'admin' : 'gift';
    if (scope === 'admin') {
      const authHeader = req.header('authorization') || '';
      if (!authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Vui lòng đăng nhập quản trị để tải lên.' });
        return;
      }
      const check = verifySessionToken(authHeader.slice(7).trim(), SESSION_SECRET);
      if (!check.valid || !check.username) {
        res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
        return;
      }
    }

    const kind = req.body?.kind === 'image' ? 'image' : 'audio';
    const slotRaw = typeof req.body?.slot === 'string' ? req.body.slot.trim() : '';
    const folder =
      kind === 'image'
        ? 'christmas-gift/images'
        : scope === 'admin'
          ? slotRaw && ALLOWED_SFX_SLOT_SET.has(slotRaw as CustomSfxSlot)
            ? 'christmas-gift/sfx'
            : 'christmas-gift/tracks'
          : 'christmas-gift/gift-audio';

    const signed = createBrowserUploadSignature({
      folder,
      resourceType: 'auto',
    });
    res.status(200).json(signed);
  });

  // --- Direct Browser -> Vercel Blob Client Upload (handles up to 50MB cleanly on Vercel!) ---
  app.post('/api/admin/music/blob-token', async (req, res, next) => {
    try {
      if (!hasBlobStorage()) {
        res.status(400).json({ error: 'Vercel Blob chưa được cấu hình.' });
        return;
      }
      const body = req.body as HandleUploadBody;
      const jsonResponse = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async () => {
          const authHeader = req.header('authorization') || '';
          if (!authHeader.startsWith('Bearer ')) {
            throw new Error('Vui lòng đăng nhập quản trị.');
          }
          const check = verifySessionToken(authHeader.slice(7).trim(), SESSION_SECRET);
          if (!check.valid) {
            throw new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
          }
          return {
            allowedContentTypes: BLOB_AUDIO_CONTENT_TYPES,
            maximumSizeInBytes: MAX_AUDIO_BYTES,
            addRandomSuffix: true,
          };
        },
        onUploadCompleted: async () => {
          // Track metadata is registered via /api/admin/music/register-blob right after client upload resolves
        },
      });
      res.status(200).json(jsonResponse);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể cấp quyền tải file lên Vercel Blob.';
      res.status(400).json({ error: msg });
      return;
    }
    void next;
  });

  // --- Public Browser -> Vercel Blob client upload for gift-link music (no 4MB serverless body limit) ---
  app.post('/api/gifts/blob-token', async (req, res) => {
    try {
      if (!hasBlobStorage()) {
        res.status(400).json({ error: 'Vercel Blob chưa được cấu hình.' });
        return;
      }
      const body = req.body as HandleUploadBody;
      const jsonResponse = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async (pathname) => {
          if (!/^christmas-gift\/gift-audio\/[a-zA-Z0-9._-]+$/.test(pathname)) {
            throw new Error('Đường dẫn tải lên không hợp lệ.');
          }
          return {
            allowedContentTypes: BLOB_AUDIO_CONTENT_TYPES,
            maximumSizeInBytes: PUBLIC_GIFT_AUDIO_MAX_BYTES,
            addRandomSuffix: true,
          };
        },
        onUploadCompleted: async () => {
          // The public link config stores the returned blob URL directly.
        },
      });
      res.status(200).json(jsonResponse);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể cấp quyền tải file lên Vercel Blob.';
      res.status(400).json({ error: msg });
    }
  });

  // Register a client-uploaded Vercel Blob audio track into the shared server library so /create can reuse it without re-uploading
  app.post('/api/gifts/register-audio', async (req, res, next) => {
    try {
      const blobUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const originalFilename = typeof req.body?.originalFilename === 'string' ? req.body.originalFilename : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
      const sizeBytes = typeof req.body?.sizeBytes === 'number' ? req.body.sizeBytes : 0;
      const title = typeof req.body?.title === 'string' ? req.body.title : '';
      const sha256 = normalizeSha256(req.body?.sha256);

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(blobUrl);
      } catch {
        res.status(400).json({ error: 'Đường dẫn file nhạc không hợp lệ.' });
        return;
      }
      const isCloudinaryUrl = isTrustedCloudinaryAssetUrl(parsedUrl.toString());
      const isBlobUrl =
        parsedUrl.protocol === 'https:' &&
        parsedUrl.hostname.toLowerCase().endsWith('.blob.vercel-storage.com') &&
        parsedUrl.pathname.startsWith('/christmas-gift/');

      if (!isCloudinaryUrl && !isBlobUrl) {
        res.status(400).json({ error: 'Chỉ cho phép lưu đường dẫn từ Cloudinary hoặc Vercel Blob của hệ thống.' });
        return;
      }

      const check = validateAudioUploadMeta({
        mimeType,
        sizeBytes: sizeBytes > 0 ? sizeBytes : 1024,
        title,
        originalFilename,
      });
      if (!check.valid || !check.ext || !check.canonicalMime || !check.cleanTitle) {
        res.status(400).json({ error: check.error || 'Thông tin file nhạc không hợp lệ.' });
        return;
      }

      const id = `track-${crypto.randomUUID()}`;
      const upserted = await upsertTrackIntoMusicConfig({
        id,
        title: check.cleanTitle,
        filename: `${id}.${check.ext}`,
        mimeType: check.canonicalMime,
        sizeBytes: Math.max(0, Math.round(sizeBytes)),
        url: parsedUrl.toString(),
        source: isCloudinaryUrl ? 'cloudinary' : 'blob',
        sha256,
        autoActivate: false,
      });
      if (!upserted.reused) {
        broadcastMusicConfig(upserted.config);
      }
      res.status(201).json({
        track: upserted.track,
        tracks: upserted.config.tracks,
        reused: upserted.reused,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/music/register-blob', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const blobUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const originalFilename = typeof req.body?.originalFilename === 'string' ? req.body.originalFilename : '';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
      const sizeBytes = typeof req.body?.sizeBytes === 'number' ? req.body.sizeBytes : 0;
      const title = typeof req.body?.title === 'string' ? req.body.title : '';
      const autoActivate = req.body?.autoActivate !== false;

      if (!blobUrl.startsWith('https://')) {
        res.status(400).json({ error: 'Đường dẫn Blob không hợp lệ.' });
        return;
      }

      const check = validateAudioUploadMeta({
        mimeType,
        sizeBytes,
        title,
        originalFilename,
      });
      if (!check.valid || !check.ext || !check.canonicalMime || !check.cleanTitle) {
        res.status(400).json({ error: check.error || 'File nhạc không hợp lệ.' });
        return;
      }

      const id = `track-${crypto.randomUUID()}`;
      const isCloudinaryUrl = isTrustedCloudinaryAssetUrl(blobUrl);
      const upserted = await upsertTrackIntoMusicConfig({
        id,
        title: check.cleanTitle,
        filename: `${id}.${check.ext}`,
        mimeType: check.canonicalMime,
        sizeBytes,
        url: blobUrl,
        source: isCloudinaryUrl ? 'cloudinary' : 'blob',
        sha256: normalizeSha256(req.body?.sha256),
        autoActivate,
      });

      broadcastMusicConfig(upserted.config);
      res.status(201).json({ track: upserted.track, config: upserted.config });
    } catch (err) {
      next(err);
    }
  });

  // --- Chunked Upload Step 1: Init (supports up to 50MB in 2MB chunks, bypasses Vercel 4.5MB limit!) ---
  app.post('/api/admin/music/upload-init', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    if (rejectIfNoPersistentStorage(res)) return;
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
    const originalFilename =
      typeof req.body?.originalFilename === 'string' ? req.body.originalFilename : '';
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const sizeBytes = Number(req.body?.sizeBytes);
    const totalChunks = Number(req.body?.totalChunks);
    const autoActivate = req.body?.autoActivate !== false;

    const check = validateAudioUploadMeta({
      mimeType,
      sizeBytes,
      title,
      originalFilename,
    });
    if (!check.valid || !check.ext || !check.canonicalMime || !check.cleanTitle) {
      res.status(400).json({ error: check.error || 'File nhạc không hợp lệ.' });
      return;
    }

    const maxChunks = Math.ceil(MAX_AUDIO_BYTES / UPLOAD_CHUNK_BYTES) + 2;
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > maxChunks) {
      res.status(400).json({ error: 'Số lượng mảnh tải lên không hợp lệ.' });
      return;
    }

    const session = initChunkUploadSession({
      ext: check.ext,
      canonicalMime: check.canonicalMime,
      cleanTitle: check.cleanTitle,
      totalSize: sizeBytes,
      totalChunks,
      autoActivate,
    });

    res.status(201).json({
      uploadId: session.uploadId,
      chunkBytes: UPLOAD_CHUNK_BYTES,
    });
  });

  // --- Chunked Upload Step 2: Receive one <= 2MB raw binary chunk ---
  app.post(
    '/api/admin/music/upload-chunk',
    requireAdminAuth,
    express.raw({ type: '*/*', limit: `${UPLOAD_CHUNK_BYTES + 256 * 1024}` }),
    (req: AuthenticatedRequest, res) => {
      const uploadId = (req.header('x-upload-id') || '').trim();
      const chunkIndex = Number(req.header('x-chunk-index'));
      const buffer = req.body;

      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        res.status(400).json({ error: 'Không nhận được dữ liệu mảnh nhạc.' });
        return;
      }

      const writeRes = writeUploadChunk(uploadId, chunkIndex, buffer);
      if (!writeRes.ok) {
        res.status(400).json({ error: writeRes.error || 'Không thể lưu mảnh dữ liệu.' });
        return;
      }

      res.json({ ok: true, chunkIndex });
    },
  );

  // --- Chunked Upload Step 3: Assemble chunks, persist & broadcast immediately ---
  app.post('/api/admin/music/upload-complete', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId.trim() : '';
      const result = await finalizeChunkUploadSession(uploadId);
      if (!result.ok || !result.track) {
        res.status(400).json({ error: result.error || 'Không thể hoàn tất tải file nhạc.' });
        return;
      }

      const cfg = await readMusicConfig();
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        activeTrackId: result.autoActivate ? result.track.id : cfg.activeTrackId,
        updatedAt: new Date().toISOString(),
        tracks: [result.track, ...cfg.tracks],
      };

      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.status(201).json({ track: result.track, config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Legacy Single-Shot Upload (kept for compatibility on small files <= 4MB) ---
  app.post(
    '/api/admin/music/upload',
    requireAdminAuth,
    express.raw({ type: '*/*', limit: `${MAX_AUDIO_BYTES + 1024}` }),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (rejectIfNoPersistentStorage(res)) return;
        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          res.status(400).json({ error: 'Không nhận được dữ liệu file nhạc.' });
          return;
        }

        const rawMime = req.header('x-audio-mime') || req.header('content-type') || '';
        const decodedTitle = decodeHeaderValue(req.header('x-track-title'));
        const originalFilename = decodeHeaderValue(req.header('x-file-name'));

        const check = validateAudioUploadMeta({
          mimeType: rawMime,
          sizeBytes: buffer.length,
          title: decodedTitle,
          originalFilename,
        });
        if (!check.valid || !check.ext || !check.canonicalMime || !check.cleanTitle) {
          res.status(400).json({ error: check.error || 'File nhạc không hợp lệ.' });
          return;
        }

        const id = `track-${crypto.randomUUID()}`;
        const filename = `${id}.${check.ext}`;
        const saved = await persistAudioTrackBuffer({
          id,
          filename,
          mimeType: check.canonicalMime,
          buffer,
        });

        const newTrack: SystemTrackItem = {
          id,
          title: check.cleanTitle,
          filename,
          mimeType: check.canonicalMime,
          sizeBytes: buffer.length,
          uploadedAt: new Date().toISOString(),
          url: saved.url,
          source: saved.source,
        };

        const cfg = await readMusicConfig();
        const autoActivate = req.header('x-auto-activate') !== 'false';
        const nextCfg: SystemMusicConfig = {
          ...cfg,
          activeTrackId: autoActivate ? newTrack.id : cfg.activeTrackId,
          updatedAt: new Date().toISOString(),
          tracks: [newTrack, ...cfg.tracks],
        };

        await saveMusicConfig(nextCfg);
        broadcastMusicConfig(nextCfg);
        res.status(201).json({ track: newTrack, config: nextCfg });
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Admin Add Direct HTTPS / Cloud Audio URL (zero size limit, works permanently everywhere!) ---
  app.post('/api/admin/music/url', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
      const rawTitle = typeof req.body?.title === 'string' ? req.body.title : '';
      const rawSize = typeof req.body?.sizeBytes === 'number' && Number.isFinite(req.body.sizeBytes)
        ? Math.max(0, Math.min(MAX_AUDIO_BYTES, Math.round(req.body.sizeBytes)))
        : 0;
      const autoActivate = req.body?.autoActivate !== false;

      const check = validateExternalAudioUrl(rawUrl, rawTitle);
      if (!check.valid || !check.cleanUrl || !check.cleanTitle || !check.mimeType) {
        res.status(400).json({ error: check.error || 'Đường dẫn nhạc không hợp lệ.' });
        return;
      }

      const id = `track-${crypto.randomUUID()}`;
      const newTrack: SystemTrackItem = {
        id,
        title: check.cleanTitle,
        filename: `${id}.mp3`,
        mimeType: check.mimeType,
        sizeBytes: rawSize,
        uploadedAt: new Date().toISOString(),
        url: check.cleanUrl,
        source: 'url',
      };

      const cfg = await readMusicConfig();
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        activeTrackId: autoActivate ? newTrack.id : cfg.activeTrackId,
        updatedAt: new Date().toISOString(),
        tracks: [newTrack, ...cfg.tracks],
      };

      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.status(201).json({ track: newTrack, config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Set Active Music / Volume (Immediate Sync) ---
  app.put('/api/admin/music/active', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const cfg = await readMusicConfig();
      const activeTrackId =
        typeof req.body?.activeTrackId === 'string' ? req.body.activeTrackId : cfg.activeTrackId;
      const requestedVolume =
        typeof req.body?.volume === 'number' && Number.isFinite(req.body.volume)
          ? Math.min(1, Math.max(0, req.body.volume))
          : cfg.volume;

      const trackExists =
        activeTrackId === '' || cfg.tracks.some((t) => t.id === activeTrackId);
      if (!trackExists) {
        res.status(404).json({ error: 'Bản nhạc được chọn không tồn tại.' });
        return;
      }

      const nextCfg: SystemMusicConfig = {
        ...cfg,
        activeTrackId,
        volume: requestedVolume,
        updatedAt: new Date().toISOString(),
      };
      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.json({ config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Delete Track (Immediate Sync) ---
  app.delete('/api/admin/music/tracks/:id', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const trackId = req.params.id;
      const cfg = await readMusicConfig();
      const target = cfg.tracks.find((t) => t.id === trackId);
      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy bản nhạc cần xóa.' });
        return;
      }

      await removeStoredTrackFile(target);

      const remaining = cfg.tracks.filter((t) => t.id !== trackId);
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        activeTrackId: cfg.activeTrackId === trackId ? '' : cfg.activeTrackId,
        updatedAt: new Date().toISOString(),
        tracks: remaining,
      };
      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.json({ config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Update Global 6 SFX Effects & Santa Voice (Immediate Live Sync) ---
  app.put('/api/admin/sfx', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const bodySfx = req.body?.sfx ?? req.body;
      if (typeof bodySfx !== 'object' || bodySfx === null) {
        res.status(400).json({ error: 'Dữ liệu cấu hình âm thanh hiệu ứng không hợp lệ.' });
        return;
      }
      if (typeof bodySfx.customUrls === 'object' && bodySfx.customUrls !== null) {
        for (const [key, val] of Object.entries(bodySfx.customUrls as Record<string, unknown>)) {
          if (!ALLOWED_SFX_SLOT_SET.has(key as CustomSfxSlot)) continue;
          if (typeof val === 'string' && val.trim() && !isSafeMediaUrl(val, false)) {
            res.status(400).json({
              error: `Đường dẫn âm thanh cho "${key}" không hợp lệ (chỉ chấp nhận link https:// hoặc file đã tải lên).`,
            });
            return;
          }
        }
      }

      const cfg = await readMusicConfig();
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        sfx: sanitizeSystemSfxConfig(bodySfx),
        updatedAt: new Date().toISOString(),
      };
      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.json({ config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Update Full System Experience Config (Timings, Passcode, Scene, Letter, 6 Memories) ---
  app.put('/api/admin/experience', requireAdminAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const bodyExp = req.body?.experience ?? req.body;
      if (typeof bodyExp !== 'object' || bodyExp === null) {
        res.status(400).json({ error: 'Dữ liệu cấu hình hệ thống không hợp lệ.' });
        return;
      }

      const cfg = await readMusicConfig();
      const nextCfg: SystemMusicConfig = {
        ...cfg,
        experience: sanitizeSystemExperienceConfig(bodyExp),
        updatedAt: new Date().toISOString(),
      };
      await saveMusicConfig(nextCfg);
      broadcastMusicConfig(nextCfg);
      res.json({ config: nextCfg });
    } catch (err) {
      next(err);
    }
  });

  // --- Admin Upload Custom Audio File for Any of the 6 SFX Slots ---
  app.post(
    '/api/admin/sfx/upload',
    requireAdminAuth,
    express.raw({
      type: '*/*',
      limit: isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES + 1024 : 16 * 1024 * 1024,
    }),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        if (rejectIfNoPersistentStorage(res)) return;
        const slotRaw = String(req.header('x-sfx-slot') || '').trim() as CustomSfxSlot;
        if (!ALLOWED_SFX_SLOT_SET.has(slotRaw)) {
          res.status(400).json({ error: 'Loại hiệu ứng âm thanh không hợp lệ.' });
          return;
        }
        const mimeRaw = String(req.header('x-audio-mime') || req.header('content-type') || '');
        const filenameRaw = decodeHeaderValue(req.header('x-audio-filename'));
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const maxDirectBytes = isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES : 16 * 1024 * 1024;
        if (buf.length > maxDirectBytes) {
          res.status(413).json({
            error: isVercelRuntime()
              ? 'File âm thanh tải trực tiếp trên Vercel tối đa 4MB. Vui lòng nén nhỏ hơn hoặc dán link HTTPS.'
              : 'File âm thanh tối đa 16MB.',
          });
          return;
        }
        const check = validateAudioUploadMeta({
          mimeType: mimeRaw,
          sizeBytes: buf.length,
          originalFilename: filenameRaw,
        });
        if (!check.valid || !check.ext || !check.canonicalMime) {
          res.status(400).json({ error: check.error || 'Định dạng file âm thanh không hợp lệ.' });
          return;
        }

        const id = `sfx-${crypto.randomUUID()}`;
        const filename = `${id}.${check.ext}`;
        const saved = await persistAudioTrackBuffer({
          id,
          filename,
          mimeType: check.canonicalMime,
          buffer: buf,
        });
        const url = saved.url || `/api/music/files/${encodeURIComponent(filename)}`;

        const cfg = await readMusicConfig();
        const currentSfx = sanitizeSystemSfxConfig(cfg.sfx);
        const nextCfg: SystemMusicConfig = {
          ...cfg,
          sfx: {
            ...currentSfx,
            customUrls: {
              ...currentSfx.customUrls,
              [slotRaw]: url,
            },
          },
          updatedAt: new Date().toISOString(),
        };
        await saveMusicConfig(nextCfg);
        broadcastMusicConfig(nextCfg);
        res.status(201).json({ slot: slotRaw, url, config: nextCfg });
      } catch (err) {
        next(err);
      }
    },
  );

  // =========================================================================
  // --- Public Custom 3D Gift Link Studio Routes (/create -> /g/:id) ---
  // =========================================================================

  // Create & save a customized 3D Christmas gift link
  app.post('/api/gifts', async (req, res, next) => {
    try {
      const checked = validateAndSanitizeGiftConfig(req.body);
      if (!checked.ok) {
        res.status(400).json({ error: checked.error });
        return;
      }
      const saved = await saveCustomGiftConfig(checked.config);
      res.status(201).json({
        ...saved,
        storage: hasCloudinaryStorage() ? 'cloudinary' : hasBlobStorage() ? 'vercel-blob' : 'local',
      });
    } catch (err) {
      next(err);
    }
  });

  // Fetch a saved custom gift configuration by short ID
  app.get('/api/gifts/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!isValidGiftId(id)) {
        res.status(400).json({ error: 'Mã link quà tặng không hợp lệ.' });
        return;
      }
      const found = await readCustomGiftConfig(id);
      if (!found) {
        res.status(404).json({ error: 'Không tìm thấy món quà Giáng sinh này.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ id, config: found });
    } catch (err) {
      next(err);
    }
  });

  // Upload a custom image (lock screen portrait or 3D hanging Polaroid)
  app.post(
    '/api/gifts/upload-image',
    express.raw({
      type: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'application/octet-stream'],
      limit: (isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES : MAX_IMAGE_UPLOAD_BYTES) + 1024,
    }),
    async (req, res, next) => {
      try {
        const mimeHeader = String(req.header('x-image-mime') || req.header('content-type') || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const ext = ALLOWED_IMAGE_MIME_TO_EXT[mimeHeader];
        if (!ext) {
          res.status(400).json({ error: 'Chỉ hỗ trợ tải ảnh JPG, PNG, WebP hoặc GIF.' });
          return;
        }
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: 'File ảnh rỗng.' });
          return;
        }
        const maxImageBytes = isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES : MAX_IMAGE_UPLOAD_BYTES;
        if (buf.length > maxImageBytes) {
          res.status(413).json({
            error: isVercelRuntime()
              ? 'Ảnh tải lên trên Vercel tối đa 4MB. Vui lòng chọn ảnh nhẹ hơn.'
              : 'Ảnh vượt quá giới hạn 5MB. Vui lòng chọn ảnh nhẹ hơn.',
          });
          return;
        }
        if (getStorageMode() === 'vercel-tmp' && buf.length > 280_000) {
          res.status(503).json({
            error:
              'Ảnh quá nặng để lưu khi chưa kết nối Vercel Blob (tối đa ~280KB, trình duyệt thường tự nén được). ' +
              'Hãy chọn ảnh nhẹ hơn hoặc kết nối Vercel Blob (Storage → Blob) rồi Redeploy.',
            code: 'NO_PERSISTENT_STORAGE',
          });
          return;
        }
        const saved = await persistGiftImageBuffer({
          ext,
          mimeType: mimeHeader === 'image/jpg' ? 'image/jpeg' : mimeHeader,
          buffer: buf,
        });
        res.status(201).json(saved);
      } catch (err) {
        next(err);
      }
    },
  );

  // Serve locally stored gift images with strict path confinement & safe headers
  app.get('/api/gifts/images/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    const safePath = resolveSafeGiftImagePath(filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Không tìm thấy ảnh.' });
      return;
    }
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(safePath).pipe(res);
  });

  // Public fallback audio upload for custom gift links (when direct cloud upload is unavailable)
  app.post(
    '/api/gifts/upload-audio',
    express.raw({
      type: '*/*',
      limit: isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES + 1024 : 16 * 1024 * 1024,
    }),
    async (req, res, next) => {
      try {
        if (rejectIfNoPersistentStorage(res)) return;
        const mimeRaw = String(req.header('x-audio-mime') || req.header('content-type') || '');
        const filenameRaw = decodeHeaderValue(req.header('x-audio-filename'));
        const titleRaw = decodeHeaderValue(req.header('x-audio-title'));
        const registerLibrary = req.header('x-register-library') !== 'false';
        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const maxDirectBytes = isVercelRuntime() ? MAX_SERVERLESS_AUDIO_BYTES : 16 * 1024 * 1024;
        if (buf.length > maxDirectBytes) {
          res.status(413).json({
            error: isVercelRuntime()
              ? 'File âm thanh tải trực tiếp trên Vercel tối đa 4MB. Vui lòng dùng file nhỏ hơn hoặc dán link HTTPS.'
              : 'File nhạc tải trực tiếp lên máy chủ tối đa 16MB.',
          });
          return;
        }
        const check = validateAudioUploadMeta({
          mimeType: mimeRaw,
          sizeBytes: buf.length,
          title: titleRaw || filenameRaw.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(),
          originalFilename: filenameRaw,
        });
        if (!check.valid || !check.ext || !check.canonicalMime || !check.cleanTitle) {
          res.status(400).json({ error: check.error || 'Định dạng file nhạc không hợp lệ.' });
          return;
        }

        const sha256 =
          normalizeSha256(req.header('x-audio-sha256')) ||
          crypto.createHash('sha256').update(buf).digest('hex');

        // Reuse already-stored track if identical bytes exist on the server
        const existingCfg = await readMusicConfig();
        const existingTrack = existingCfg.tracks.find((t) => t.sha256 === sha256);
        if (existingTrack) {
          const existingUrl =
            existingTrack.url || `/api/music/files/${encodeURIComponent(existingTrack.filename)}`;
          res.status(200).json({
            url: existingUrl,
            filename: existingTrack.filename,
            track: existingTrack,
            tracks: existingCfg.tracks,
            reused: true,
          });
          return;
        }

        const id = `track-${crypto.randomUUID()}`;
        const filename = `${id}.${check.ext}`;
        const saved = await persistAudioTrackBuffer({
          id,
          filename,
          mimeType: check.canonicalMime,
          buffer: buf,
        });
        const url = saved.url || `/api/music/files/${encodeURIComponent(filename)}`;

        if (registerLibrary) {
          const upserted = await upsertTrackIntoMusicConfig({
            id,
            title: check.cleanTitle,
            filename,
            mimeType: check.canonicalMime,
            sizeBytes: buf.length,
            url: saved.url,
            source: saved.source,
            sha256,
            autoActivate: false,
          });
          if (!upserted.reused) {
            broadcastMusicConfig(upserted.config);
          }
          res.status(201).json({
            url,
            filename,
            track: upserted.track,
            tracks: upserted.config.tracks,
            reused: upserted.reused,
          });
          return;
        }

        res.status(201).json({ url, filename, sha256 });
      } catch (err) {
        next(err);
      }
    },
  );

  // --- Always return clean JSON errors for /api/* (never HTML!) ---
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { status?: number; statusCode?: number; type?: string; message?: string };
    const status = e?.status || e?.statusCode || 500;
    if (e?.type === 'entity.too.large' || status === 413) {
      res.status(413).json({
        error: 'Dung lượng gói tin tải lên vượt quá giới hạn máy chủ. Vui lòng thử lại.',
      });
      return;
    }
    if (e?.type === 'entity.parse.failed' || status === 400) {
      res.status(400).json({ error: 'Dữ liệu gửi lên không hợp lệ.' });
      return;
    }
    console.error('API error:', err);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: e?.message || 'Lỗi máy chủ khi xử lý yêu cầu.',
    });
  });

  return app;
}

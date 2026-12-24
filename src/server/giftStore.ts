import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { list as blobList, put as blobPut } from '@vercel/blob';
import {
  isSafeGiftImageFilename,
  isValidGiftId,
  type CustomGiftConfig,
} from '../utils/giftLinkConfig.ts';
import { DATA_DIR, getStorageMode, hasBlobStorage } from './storage.ts';
import {
  hasCloudinaryStorage,
  readRawJsonFromCloudinary,
  uploadBufferToCloudinary,
  writeRawJsonToCloudinary,
} from './cloudinary.ts';

export const GIFTS_DIR = path.join(DATA_DIR, 'gifts');
export const GIFT_IMAGES_DIR = path.join(DATA_DIR, 'gift-images');

function ensureGiftDirs() {
  fs.mkdirSync(GIFTS_DIR, { recursive: true });
  fs.mkdirSync(GIFT_IMAGES_DIR, { recursive: true });
}

export function resolveSafeGiftJsonPath(giftId: string): string | null {
  if (!isValidGiftId(giftId)) return null;
  const base = path.resolve(GIFTS_DIR);
  const resolved = path.resolve(base, `${giftId}.json`);
  if (!resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

export function resolveSafeGiftImagePath(filename: string): string | null {
  if (!isSafeGiftImageFilename(filename)) return null;
  const base = path.resolve(GIFT_IMAGES_DIR);
  const resolved = path.resolve(base, filename);
  if (!resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

export function generateGiftId(): string {
  // Friendly short URL slug e.g. noel-7f3k9a2b
  const token = crypto.randomBytes(5).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 7);
  return `noel-${token.toLowerCase()}`;
}

export async function saveCustomGiftConfig(config: CustomGiftConfig): Promise<{
  id: string;
  config: CustomGiftConfig;
}> {
  const id = generateGiftId();
  const saved: CustomGiftConfig = {
    ...config,
    id,
    createdAt: new Date().toISOString(),
  };

  if (hasCloudinaryStorage()) {
    await writeRawJsonToCloudinary(`christmas-gift/links/${id}.json`, saved);
  } else if (hasBlobStorage()) {
    await blobPut(`christmas-gift/links/${id}.json`, JSON.stringify(saved), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  }

  try {
    ensureGiftDirs();
    const safePath = resolveSafeGiftJsonPath(id);
    if (safePath) {
      fs.writeFileSync(safePath, JSON.stringify(saved, null, 2), 'utf8');
    }
  } catch {
    if (!hasCloudinaryStorage() && !hasBlobStorage()) {
      throw new Error('Không thể lưu dữ liệu link quà tặng lên máy chủ.');
    }
  }

  return { id, config: saved };
}

export async function readCustomGiftConfig(giftId: string): Promise<CustomGiftConfig | null> {
  if (!isValidGiftId(giftId)) return null;

  // 1. Check local disk / tmp cache first for fast reads
  const safePath = resolveSafeGiftJsonPath(giftId);
  if (safePath && fs.existsSync(safePath)) {
    try {
      const raw = fs.readFileSync(safePath, 'utf8');
      return JSON.parse(raw) as CustomGiftConfig;
    } catch {
      // Fall through to Vercel Blob if configured
    }
  }

  // 2. Check Cloudinary if configured
  if (hasCloudinaryStorage()) {
    const fromCloud = await readRawJsonFromCloudinary<CustomGiftConfig>(
      `christmas-gift/links/${giftId}.json`,
      { immutable: true },
    );
    if (fromCloud) return fromCloud;
  }

  // 3. Check Vercel Blob if configured
  if (hasBlobStorage()) {
    try {
      const pathname = `christmas-gift/links/${giftId}.json`;
      const result = await blobList({ prefix: pathname, limit: 3 });
      const exact = result.blobs.find((b) => b.pathname === pathname) ?? result.blobs[0];
      if (!exact) return null;
      const res = await fetch(exact.url, { cache: 'no-store' });
      if (!res.ok) return null;
      return (await res.json()) as CustomGiftConfig;
    } catch {
      return null;
    }
  }

  return null;
}

export async function persistGiftImageBuffer(input: {
  ext: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ url: string; filename: string }> {
  const filename = `img-${crypto.randomUUID()}.${input.ext}`;

  if (hasCloudinaryStorage()) {
    const uploaded = await uploadBufferToCloudinary({
      buffer: input.buffer,
      filename,
      mimeType: input.mimeType,
      folder: 'christmas-gift/images',
      resourceType: 'image',
    });
    return { url: uploaded.secureUrl, filename };
  }

  if (hasBlobStorage()) {
    const uploaded = await blobPut(`christmas-gift/images/${filename}`, input.buffer, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: input.mimeType,
    });
    return { url: uploaded.url, filename };
  }

  // On Vercel without Blob storage, /tmp is ephemeral across serverless instances.
  // Embed compact compressed images safely as base64 data URLs so they never 404!
  if (getStorageMode() === 'vercel-tmp' && input.buffer.length <= 280_000) {
    const dataUrl = `data:${input.mimeType};base64,${input.buffer.toString('base64')}`;
    return { url: dataUrl, filename };
  }

  ensureGiftDirs();
  const safePath = resolveSafeGiftImagePath(filename);
  if (!safePath) {
    throw new Error('Tên file ảnh không hợp lệ.');
  }
  fs.writeFileSync(safePath, input.buffer);
  return {
    url: `/api/gifts/images/${encodeURIComponent(filename)}`,
    filename,
  };
}

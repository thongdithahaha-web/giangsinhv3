// Browser-side image preparation + upload for the /create studio.
// Vercel constraints handled here:
//  - serverless request body cap (~4.5MB)  -> always downscale/re-encode before sending
//  - no Blob store connected ('vercel-tmp') -> images are inlined as small data URLs by the server,
//    so each one must stay tiny (the whole gift JSON also has to fit in one 4.5MB request).
import { getUploadStorageInfo, type UploadStorageInfo } from './audioCloudUpload.ts';
import { uploadFileToCloudinary } from './cloudinaryUpload.ts';
import {
  computeFileSha256,
  findCachedImageByHash,
  rememberUploadedImage,
} from './uploadLibrary.ts';

/** Server inlines images as data URLs up to this raw size when no persistent storage exists. */
export const INLINE_IMAGE_MAX_BYTES = 200 * 1024;
/** Target size when the server can store files for real (Blob / local disk). */
export const STORED_IMAGE_TARGET_BYTES = 900 * 1024;
/** Hard cap for GIFs, which we cannot re-encode in the browser. */
export const GIF_MAX_BYTES = 3 * 1024 * 1024;
export const MAX_SOURCE_IMAGE_BYTES = 25 * 1024 * 1024;

const SIZE_STEPS: Array<{ maxDim: number; quality: number }> = [
  { maxDim: 1280, quality: 0.84 },
  { maxDim: 1024, quality: 0.78 },
  { maxDim: 900, quality: 0.7 },
  { maxDim: 760, quality: 0.62 },
  { maxDim: 640, quality: 0.55 },
  { maxDim: 520, quality: 0.5 },
  { maxDim: 420, quality: 0.45 },
];

function loadImage(file: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}

/** Re-encode as JPEG, shrinking step by step until it fits `targetBytes`. */
export async function compressImageToTarget(file: File, targetBytes: number): Promise<Blob> {
  const isJpegOrWebp = file.type === 'image/jpeg' || file.type === 'image/webp';
  if (isJpegOrWebp && file.size <= targetBytes) return file;

  const img = await loadImage(file);
  if (!img) {
    throw new Error(
      'Không đọc được ảnh này (có thể là HEIC/định dạng lạ). Hãy chọn ảnh JPG, PNG hoặc WebP.',
    );
  }

  let best: Blob | null = null;
  for (const step of SIZE_STEPS) {
    const scale = Math.min(1, step.maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    // JPEG has no alpha: paint white so transparent PNGs do not turn black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const out = await canvasToBlob(canvas, step.quality);
    if (!out || out.size === 0) continue;
    best = out;
    if (out.size <= targetBytes) return out;
  }
  if (best && best.size <= targetBytes) return best;
  throw new Error('Không thể nén ảnh đủ nhỏ để tải lên. Hãy chọn ảnh khác nhẹ hơn.');
}

function uploadTargetBytes(info: UploadStorageInfo): number {
  return info.storageMode === 'vercel-tmp' ? INLINE_IMAGE_MAX_BYTES : STORED_IMAGE_TARGET_BYTES;
}

export async function uploadGiftImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif)$/i.test(file.name)) {
    throw new Error('Chỉ hỗ trợ tải ảnh JPG, PNG, WebP hoặc GIF.');
  }
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    throw new Error('Ảnh quá lớn. Vui lòng chọn ảnh dưới 25MB.');
  }

  const info = await getUploadStorageInfo();
  const sha256 = await computeFileSha256(file);
  if (sha256) {
    const cachedUrl = findCachedImageByHash(sha256, info.storageMode);
    if (cachedUrl) return cachedUrl;
  }
  const target = uploadTargetBytes(info);

  let blob: Blob;
  let mime: string;
  if (file.type === 'image/gif') {
    const gifLimit = info.storageMode === 'vercel-tmp' ? INLINE_IMAGE_MAX_BYTES : GIF_MAX_BYTES;
    if (file.size > gifLimit) {
      throw new Error(
        `Ảnh GIF tối đa ${Math.round(gifLimit / 1024)}KB${
          info.storageMode === 'vercel-tmp' ? ' khi chưa kết nối Vercel Blob' : ''
        }. Hãy dùng ảnh JPG/PNG hoặc GIF nhẹ hơn.`,
      );
    }
    blob = file;
    mime = 'image/gif';
  } else {
    blob = await compressImageToTarget(file, target);
    mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  }

  if (info.storageMode === 'cloudinary') {
    try {
      const uploaded = await uploadFileToCloudinary({
        file: blob,
        filename: file.name,
        scope: 'gift',
        kind: 'image',
      });
      rememberUploadedImage({
        url: uploaded.url,
        name: file.name,
        sha256,
        storageMode: info.storageMode,
      });
      return uploaded.url;
    } catch {
      // Fall back to server endpoint /api/gifts/upload-image if direct client upload is blocked
    }
  }

  let res: Response;
  try {
    res = await fetch('/api/gifts/upload-image', {
      method: 'POST',
      headers: { 'Content-Type': mime, 'X-Image-Mime': mime },
      body: blob,
    });
  } catch {
    throw new Error('Mất kết nối tới máy chủ khi tải ảnh. Vui lòng thử lại.');
  }
  const data = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!res.ok || !data?.url) {
    if (data?.error) throw new Error(data.error);
    if (res.status === 413) throw new Error('Ảnh vượt quá giới hạn máy chủ. Hãy chọn ảnh nhỏ hơn.');
    throw new Error(`Không thể tải ảnh lên máy chủ (HTTP ${res.status}).`);
  }
  rememberUploadedImage({
    url: data.url,
    name: file.name,
    sha256,
    storageMode: info.storageMode,
  });
  return data.url;
}

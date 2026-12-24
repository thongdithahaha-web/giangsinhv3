import crypto from 'node:crypto';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface SignedCloudinaryUploadPayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: 'auto' | 'image' | 'video' | 'raw';
}

interface RawCacheEntry<T> {
  url: string;
  data: T;
  fetchedAt: number;
}

const rawJsonCache = new Map<string, RawCacheEntry<unknown>>();
const DEFAULT_RAW_CACHE_TTL_MS = 10_000;

export function parseCloudinaryConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): CloudinaryConfig | null {
  const rawUrl = env.CLOUDINARY_URL?.trim();
  if (rawUrl) {
    try {
      const normalized = rawUrl.replace(/^cloudinary:\/\//i, 'https://');
      const parsed = new URL(normalized);
      const cloudName = decodeURIComponent(parsed.hostname || '').trim();
      const apiKey = decodeURIComponent(parsed.username || '').trim();
      const apiSecret = decodeURIComponent(parsed.password || '').trim();
      if (cloudName && apiKey && apiSecret) {
        return { cloudName, apiKey, apiSecret };
      }
    } catch {
      // Fall through to discrete env vars
    }
  }

  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const apiKey = env.CLOUDINARY_API_KEY?.trim() || '';
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim() || '';
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  return parseCloudinaryConfigFromEnv(process.env);
}

export function hasCloudinaryStorage(): boolean {
  return getCloudinaryConfig() !== null;
}

/**
 * Computes Cloudinary's official SHA-1 upload signature:
 * sort non-empty params alphabetically as `key=value` joined with `&`, append apiSecret, SHA-1 hex.
 */
export function signCloudinaryUploadParams(
  params: Record<string, string | number | boolean | undefined>,
  apiSecret: string,
): string {
  const toSign = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${String(v)}`)
    .join('&');
  return crypto.createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

export function isTrustedCloudinaryAssetUrl(
  rawUrl: string,
  config: CloudinaryConfig | null = getCloudinaryConfig(),
): boolean {
  if (!config) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (host !== 'res.cloudinary.com') return false;
  const prefix = `/${config.cloudName.toLowerCase()}/`;
  return parsed.pathname.toLowerCase().startsWith(prefix);
}

export function extractCloudinaryAssetIdentity(
  rawUrl: string,
  config: CloudinaryConfig | null = getCloudinaryConfig(),
): { resourceType: 'image' | 'video' | 'raw'; publicId: string } | null {
  if (!isTrustedCloudinaryAssetUrl(rawUrl, config) || !config) return null;
  const parsed = new URL(rawUrl.trim());
  const prefix = `/${config.cloudName}/`;
  const rest = parsed.pathname.slice(prefix.length);
  const match = /^(image|video|raw)\/upload\/(?:v\d+\/)?(.+)$/.exec(rest);
  if (!match) return null;
  const resourceType = match[1] as 'image' | 'video' | 'raw';
  let publicId = decodeURIComponent(match[2]);
  if (resourceType !== 'raw') {
    publicId = publicId.replace(/\.[^./]+$/, '');
  }
  if (!publicId) return null;
  return { resourceType, publicId };
}

export function createBrowserUploadSignature(input: {
  folder: string;
  resourceType?: 'auto' | 'image' | 'video' | 'raw';
}): SignedCloudinaryUploadPayload {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error('Cloudinary chưa được cấu hình trên máy chủ.');
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = input.resourceType ?? 'auto';
  const signature = signCloudinaryUploadParams(
    {
      folder: input.folder,
      timestamp,
    },
    cfg.apiSecret,
  );
  return {
    cloudName: cfg.cloudName,
    apiKey: cfg.apiKey,
    timestamp,
    signature,
    folder: input.folder,
    resourceType,
  };
}

export async function uploadBufferToCloudinary(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder?: string;
  publicId?: string;
  resourceType?: 'auto' | 'image' | 'video' | 'raw';
  overwrite?: boolean;
  invalidate?: boolean;
}): Promise<{ secureUrl: string; publicId: string; bytes: number; resourceType: string }> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error('Cloudinary chưa được cấu hình trên máy chủ.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const resourceType = input.resourceType ?? 'auto';
  const signParams: Record<string, string | number | boolean | undefined> = {
    folder: input.folder,
    invalidate: input.invalidate ? 'true' : undefined,
    overwrite: input.overwrite ? 'true' : undefined,
    public_id: input.publicId,
    timestamp,
  };
  const signature = signCloudinaryUploadParams(signParams, cfg.apiSecret);

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.buffer)], {
    type: input.mimeType || 'application/octet-stream',
  });
  form.append('file', blob, input.filename);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);
  if (input.folder) form.append('folder', input.folder);
  if (input.publicId) form.append('public_id', input.publicId);
  if (input.overwrite) form.append('overwrite', 'true');
  if (input.invalidate) form.append('invalidate', 'true');

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form,
  });

  const data = (await res.json().catch(() => null)) as {
    secure_url?: string;
    public_id?: string;
    bytes?: number;
    resource_type?: string;
    error?: { message?: string };
  } | null;

  if (!res.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message
        ? `Cloudinary lỗi: ${data.error.message}`
        : `Không thể tải file lên Cloudinary (HTTP ${res.status}).`,
    );
  }

  return {
    secureUrl: data.secure_url,
    publicId: data.public_id || input.publicId || input.filename,
    bytes: typeof data.bytes === 'number' ? data.bytes : input.buffer.length,
    resourceType: data.resource_type || resourceType,
  };
}

export async function readRawJsonFromCloudinary<T>(
  publicId: string,
  options: { immutable?: boolean; cacheTtlMs?: number } = {},
): Promise<T | null> {
  const cfg = getCloudinaryConfig();
  if (!cfg) return null;

  const cacheKey = `${cfg.cloudName}:${publicId}`;
  const ttl = options.cacheTtlMs ?? DEFAULT_RAW_CACHE_TTL_MS;
  const cached = rawJsonCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < ttl) {
    return structuredClone(cached.data) as T;
  }

  // Immutable raw files (e.g. /g/:id gift JSON) can be fetched straight from CDN with 0 Admin API calls
  if (options.immutable) {
    try {
      const directUrl = `https://res.cloudinary.com/${cfg.cloudName}/raw/upload/${publicId}`;
      const directRes = await fetch(directUrl, { cache: 'no-store' });
      if (directRes.ok) {
        const parsed = (await directRes.json()) as T;
        rawJsonCache.set(cacheKey, { url: directUrl, data: parsed, fetchedAt: Date.now() });
        return structuredClone(parsed);
      }
    } catch {
      // Fall through to Admin lookup once if direct CDN isn't populated yet
    }
  }

  try {
    const auth = Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64');
    const lookupUrl = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/raw/upload?prefix=${encodeURIComponent(publicId)}&max_results=5`;
    const metaRes = await fetch(lookupUrl, {
      headers: { Authorization: `Basic ${auth}` },
      cache: 'no-store',
    });
    if (!metaRes.ok) return null;

    const meta = (await metaRes.json()) as {
      resources?: Array<{ public_id?: string; secure_url?: string }>;
    };
    const exact =
      meta.resources?.find((r) => r.public_id === publicId) ?? meta.resources?.[0];
    if (!exact?.secure_url) return null;

    const jsonRes = await fetch(exact.secure_url, { cache: 'no-store' });
    if (!jsonRes.ok) return null;
    const parsed = (await jsonRes.json()) as T;
    rawJsonCache.set(cacheKey, {
      url: exact.secure_url,
      data: parsed,
      fetchedAt: Date.now(),
    });
    return structuredClone(parsed);
  } catch {
    return null;
  }
}

export async function writeRawJsonToCloudinary(publicId: string, data: unknown): Promise<string> {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error('Cloudinary chưa được cấu hình trên máy chủ.');
  }
  const body = JSON.stringify(data, null, 2);
  const uploaded = await uploadBufferToCloudinary({
    buffer: Buffer.from(body, 'utf8'),
    filename: publicId.split('/').pop() || 'data.json',
    mimeType: 'application/json',
    publicId,
    resourceType: 'raw',
    overwrite: true,
    invalidate: true,
  });

  rawJsonCache.set(`${cfg.cloudName}:${publicId}`, {
    url: uploaded.secureUrl,
    data: structuredClone(data),
    fetchedAt: Date.now(),
  });
  return uploaded.secureUrl;
}

export async function deleteCloudinaryResourceByUrl(rawUrl: string): Promise<void> {
  const cfg = getCloudinaryConfig();
  if (!cfg) return;
  const asset = extractCloudinaryAssetIdentity(rawUrl, cfg);
  if (!asset) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryUploadParams(
    {
      invalidate: 'true',
      public_id: asset.publicId,
      timestamp,
    },
    cfg.apiSecret,
  );

  const form = new FormData();
  form.append('public_id', asset.publicId);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('signature', signature);
  form.append('invalidate', 'true');

  try {
    await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/${asset.resourceType}/destroy`,
      {
        method: 'POST',
        body: form,
      },
    );
  } catch {
    // Ignore non-fatal remote cleanup error
  }
}

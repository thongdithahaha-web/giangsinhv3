export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  bytes: number;
}

interface SignResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: 'auto' | 'image' | 'video' | 'raw';
  error?: string;
}

export async function uploadFileToCloudinary(input: {
  file: Blob;
  filename: string;
  scope: 'admin' | 'gift';
  kind: 'audio' | 'image';
  slot?: string;
  token?: string;
  onProgress?: (percent: number) => void;
}): Promise<CloudinaryUploadResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (input.scope === 'admin' && input.token) {
    headers.Authorization = `Bearer ${input.token}`;
  }

  const signRes = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      scope: input.scope,
      kind: input.kind,
      slot: input.slot,
    }),
  });

  const signData = (await signRes.json().catch(() => null)) as SignResponse | null;
  if (!signRes.ok || !signData?.signature || !signData.cloudName) {
    throw new Error(
      signData?.error || `Không thể lấy chữ ký tải lên Cloudinary (HTTP ${signRes.status}).`,
    );
  }

  const form = new FormData();
  form.append('file', input.file, input.filename);
  form.append('api_key', signData.apiKey);
  form.append('timestamp', String(signData.timestamp));
  form.append('signature', signData.signature);
  if (signData.folder) {
    form.append('folder', signData.folder);
  }

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(signData.cloudName)}/${signData.resourceType}/upload`,
      true,
    );
    xhr.timeout = 180_000;

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0 && input.onProgress) {
        input.onProgress(Math.min(95, Math.round((ev.loaded / ev.total) * 95)));
      }
    };

    xhr.onload = () => {
      let body: {
        secure_url?: string;
        public_id?: string;
        bytes?: number;
        error?: { message?: string };
      } | null = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.secure_url) {
        input.onProgress?.(100);
        resolve({
          url: body.secure_url,
          publicId: body.public_id || input.filename,
          bytes: typeof body.bytes === 'number' ? body.bytes : input.file.size,
        });
        return;
      }
      reject(
        new Error(
          body?.error?.message
            ? `Cloudinary lỗi: ${body.error.message}`
            : `Tải lên Cloudinary thất bại (HTTP ${xhr.status}).`,
        ),
      );
    };

    xhr.onerror = () =>
      reject(new Error('Mất kết nối mạng khi đang tải file lên Cloudinary. Vui lòng thử lại.'));
    xhr.ontimeout = () => reject(new Error('Tải file lên Cloudinary quá thời gian chờ.'));
    xhr.onabort = () => reject(new Error('Đã hủy tải file lên Cloudinary.'));
    xhr.send(form);
  });
}

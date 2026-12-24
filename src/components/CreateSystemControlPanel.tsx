import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { upload as uploadToVercelBlob } from '@vercel/blob/client';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Image as ImageIcon,
  Link2,
  LogOut,
  Mail,
  Music,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { resolveAudioMime, saveAudioBlobToIdb } from '../utils/audioCloudUpload';
import { uploadFileToCloudinary } from '../utils/cloudinaryUpload';
import { uploadGiftImageFile } from '../utils/imageUpload';
import { computeFileSha256 } from '../utils/uploadLibrary';
import { christmasMusicBox, type SyncedMusicConfig } from '../utils/christmasAudio';
import {
  DEFAULT_LETTER_DECOR,
  LIGHTING_PRESETS,
  type GreetingLetter,
  type LightingPresetId,
  type MemoryPhoto,
  type SnowMode,
} from '../utils/giftState';
import {
  CUSTOM_SFX_SLOTS,
  SANTA_SPEECH_TEXT,
  createDefaultSfxConfig,
  sceneSfx,
  type CustomGiftSfxConfig,
  type CustomSfxSlot,
} from '../utils/sceneSfx';
import {
  DEFAULT_SYSTEM_TIMINGS,
  SYSTEM_TIMING_FIELDS,
  createDefaultSystemExperienceConfig,
  sanitizeSystemExperienceConfig,
  type SystemExperienceConfig,
} from '../utils/systemExperience';

interface CreateSystemControlPanelProps {
  onPreviewScene?: (patch: {
    lightingPreset?: LightingPresetId;
    snowMode?: SnowMode;
    memories?: MemoryPhoto[];
  }) => void;
}

type AuthMode = 'loading' | 'setup-required' | 'env' | 'claimed';
type StorageMode = 'cloudinary' | 'vercel-blob' | 'local-disk' | 'vercel-tmp';
type UploadTab = 'file' | 'url';
type SystemStudioTab = 'timings' | 'scene' | 'content' | 'sfx' | 'music';

const DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const DEFAULT_CHUNK_BYTES = 2 * 1024 * 1024;

const SEAL_OPTIONS: Array<{ id: GreetingLetter['sealColor']; label: string; dot: string }> = [
  { id: 'crimson', label: 'Đỏ Noel', dot: '#b91c2b' },
  { id: 'gold', label: 'Vàng Kim', dot: '#d99a1e' },
  { id: 'emerald', label: 'Xanh Thông', dot: '#166e3c' },
  { id: 'navy', label: 'Xanh Đêm', dot: '#1e3a78' },
];

const SNOW_OPTIONS: Array<{ id: SnowMode; label: string }> = [
  { id: 'gentle', label: 'Tuyết nhẹ' },
  { id: 'blizzard', label: 'Tuyết dày' },
  { id: 'off', label: 'Tắt tuyết' },
];

const ART_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'lantern-street', label: 'Phố Đèn Lồng' },
  { id: 'cozy-fireplace', label: 'Lò Sưởi Ấm' },
  { id: 'snowy-bridge', label: 'Cầu Tuyết Rơi' },
  { id: 'christmas-market', label: 'Chợ Giáng Sinh' },
  { id: 'pine-cabin', label: 'Nhà Gỗ Rừng Thông' },
  { id: 'starry-wish', label: 'Ước Nguyện Dưới Sao' },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Trực tuyến (URL)';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function readApiJson<T>(res: Response): Promise<{ ok: boolean; data: T | null; error?: string }> {
  const raw = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (raw) {
    try {
      parsed = JSON.parse(raw) as T & { error?: string };
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    if (parsed?.error) {
      return { ok: false, data: parsed, error: parsed.error };
    }
    if (res.status === 413) {
      return {
        ok: false,
        data: null,
        error: 'Dung lượng gói tin tải lên vượt quá giới hạn máy chủ (413).',
      };
    }
    if (res.status === 401) {
      return {
        ok: false,
        data: null,
        error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng xuất và đăng nhập lại.',
      };
    }
    return {
      ok: false,
      data: null,
      error: `Máy chủ trả về lỗi (${res.status}). Vui lòng thử lại.`,
    };
  }
  return { ok: true, data: parsed };
}

export function CreateSystemControlPanel({ onPreviewScene }: CreateSystemControlPanelProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  const [storageMode, setStorageMode] = useState<StorageMode>('local-disk');
  const [maxUploadBytes, setMaxUploadBytes] = useState<number>(DEFAULT_MAX_UPLOAD_BYTES);
  const [chunkBytes, setChunkBytes] = useState<number>(DEFAULT_CHUNK_BYTES);

  const [username, setUsername] = useState('lekimlam');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<SystemStudioTab>('timings');
  const [config, setConfig] = useState<SyncedMusicConfig>(() => christmasMusicBox.getConfig());
  const [sfxDraft, setSfxDraft] = useState<CustomGiftSfxConfig>(
    () => christmasMusicBox.getConfig().sfx ?? createDefaultSfxConfig(),
  );
  const [sfxUrlInputs, setSfxUrlInputs] = useState<Partial<Record<CustomSfxSlot, string>>>(
    () => ({ ...(christmasMusicBox.getConfig().sfx?.customUrls ?? {}) }),
  );
  const [santaSpeechInput, setSantaSpeechInput] = useState<string>(
    () => christmasMusicBox.getConfig().sfx?.santaSpeechText || SANTA_SPEECH_TEXT,
  );
  const [sfxBusySlot, setSfxBusySlot] = useState<CustomSfxSlot | 'global' | null>(null);

  const [expDraft, setExpDraft] = useState<SystemExperienceConfig>(() =>
    christmasMusicBox.getConfig().experience
      ? sanitizeSystemExperienceConfig(christmasMusicBox.getConfig().experience)
      : createDefaultSystemExperienceConfig(),
  );
  const [expBusy, setExpBusy] = useState(false);
  const [imageUploadingKey, setImageUploadingKey] = useState<string | null>(null);

  const [uploadTab, setUploadTab] = useState<UploadTab>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [trackTitle, setTrackTitle] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [autoActivate, setAutoActivate] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadStageLabel, setUploadStageLabel] = useState<string>('Đang tải dữ liệu lên hệ thống...');
  const [copiedTrackId, setCopiedTrackId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(() => christmasMusicBox.getPlaying());

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    christmasMusicBox.initLiveSync();
    const unsub = christmasMusicBox.subscribeConfig((cfg) => {
      setConfig(cfg);
      if (cfg.sfx) {
        setSfxDraft(cfg.sfx);
        setSfxUrlInputs({ ...cfg.sfx.customUrls });
        setSantaSpeechInput(cfg.sfx.santaSpeechText || SANTA_SPEECH_TEXT);
        sceneSfx.configure(cfg.sfx, cfg.sfx.santaSpeechText || SANTA_SPEECH_TEXT);
      }
      if (cfg.experience) {
        setExpDraft(sanitizeSystemExperienceConfig(cfg.experience));
      }
    });

    void fetch('/api/admin/status', { cache: 'no-store' })
      .then((res) =>
        readApiJson<{
          mode?: AuthMode;
          usernameHint?: string;
          storageMode?: StorageMode;
          maxUploadBytes?: number;
          chunkBytes?: number;
        }>(res),
      )
      .then(({ data }) => {
        if (data?.usernameHint) setUsername(data.usernameHint);
        if (data?.storageMode) setStorageMode(data.storageMode);
        if (typeof data?.maxUploadBytes === 'number' && data.maxUploadBytes > 0) {
          setMaxUploadBytes(data.maxUploadBytes);
        }
        if (typeof data?.chunkBytes === 'number' && data.chunkBytes > 0) {
          setChunkBytes(data.chunkBytes);
        }
        setAuthMode(data?.mode ?? 'claimed');
      })
      .catch(() => {
        setAuthMode('claimed');
      });

    return unsub;
  }, []);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authMode === 'setup-required') {
      if (password.length < 6) {
        setAuthError('Mật khẩu quản trị phải từ 6 ký tự trở lên.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Xác nhận mật khẩu chưa khớp.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const endpoint = authMode === 'setup-required' ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const parsed = await readApiJson<{ token?: string; username?: string }>(res);
      if (!parsed.ok || !parsed.data?.token) {
        setAuthError(parsed.error || 'Đăng nhập không thành công.');
        return;
      }
      setToken(parsed.data.token);
      setSignedInUser(parsed.data.username || username.trim());
      setPassword('');
      setConfirmPassword('');
      setAuthMode('claimed');
    } catch {
      setAuthError('Không thể kết nối tới máy chủ quản trị.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setActionError(null);
    setStatusMessage(null);
    setUploadPercent(0);
    if (file) {
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTrackTitle(baseName || file.name);
      if (file.size > maxUploadBytes) {
        setActionError(
          `File "${file.name}" (${formatBytes(file.size)}) vượt quá giới hạn tối đa ${Math.round(maxUploadBytes / (1024 * 1024))}MB.`,
        );
      }
    }
  };

  const uploadViaCloudinary = async (file: File, cleanTitle: string): Promise<SyncedMusicConfig> => {
    if (!token) throw new Error('Vui lòng đăng nhập lại.');
    const sha256 = await computeFileSha256(file);
    const uploaded = await uploadFileToCloudinary({
      file,
      filename: file.name,
      scope: 'admin',
      kind: 'audio',
      token,
      onProgress: (pct) => setUploadPercent(Math.min(95, pct)),
    });

    const regRes = await fetch('/api/admin/music/register-blob', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: uploaded.url,
        originalFilename: file.name,
        mimeType: resolveAudioMime(file),
        sizeBytes: file.size,
        title: cleanTitle,
        sha256,
        autoActivate,
      }),
    });

    const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(regRes);
    if (!parsed.ok || !parsed.data?.config) {
      throw new Error(parsed.error || 'Không thể đăng ký bản nhạc sau khi tải lên Cloudinary.');
    }
    return parsed.data.config;
  };

  const uploadViaVercelBlob = async (file: File, cleanTitle: string): Promise<SyncedMusicConfig> => {
    if (!token) throw new Error('Vui lòng đăng nhập lại.');
    const sha256 = await computeFileSha256(file);
    const safeExt = file.name.split('.').pop()?.toLowerCase() || 'mp3';
    const blob = await uploadToVercelBlob(`christmas-gift/tracks/${Date.now()}.${safeExt}`, file, {
      access: 'public',
      contentType: resolveAudioMime(file),
      handleUploadUrl: '/api/admin/music/blob-token',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      onUploadProgress: (progress) => {
        setUploadPercent(Math.min(95, Math.round(progress.percentage)));
      },
    });

    const regRes = await fetch('/api/admin/music/register-blob', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: blob.url,
        originalFilename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        title: cleanTitle,
        sha256,
        autoActivate,
      }),
    });

    const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(regRes);
    if (!parsed.ok || !parsed.data?.config) {
      throw new Error(parsed.error || 'Không thể đăng ký bản nhạc sau khi tải lên Blob.');
    }
    return parsed.data.config;
  };

  const uploadViaChunks = async (file: File, cleanTitle: string): Promise<SyncedMusicConfig> => {
    if (!token) throw new Error('Vui lòng đăng nhập lại.');
    const stepSize = Math.max(512 * 1024, chunkBytes);
    const totalChunks = Math.max(1, Math.ceil(file.size / stepSize));

    const initRes = await fetch('/api/admin/music/upload-init', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        mimeType: file.type,
        originalFilename: file.name,
        title: cleanTitle,
        sizeBytes: file.size,
        totalChunks,
        autoActivate,
      }),
    });

    const initParsed = await readApiJson<{ uploadId?: string }>(initRes);
    if (!initParsed.ok || !initParsed.data?.uploadId) {
      throw new Error(initParsed.error || 'Không thể khởi tạo phiên tải file nhạc.');
    }

    const uploadId = initParsed.data.uploadId;

    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * stepSize;
      const end = Math.min(file.size, start + stepSize);
      const slice = file.slice(start, end);

      const chunkRes = await fetch('/api/admin/music/upload-chunk', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'X-Upload-Id': uploadId,
          'X-Chunk-Index': String(idx),
        },
        body: slice,
      });

      const chunkParsed = await readApiJson<{ ok?: boolean }>(chunkRes);
      if (!chunkParsed.ok) {
        throw new Error(
          chunkParsed.error || `Lỗi tải mảnh dữ liệu ${idx + 1}/${totalChunks}. Vui lòng thử lại.`,
        );
      }

      const pct = Math.min(94, Math.round(((idx + 1) / totalChunks) * 94));
      setUploadPercent(pct);
    }

    const completeRes = await fetch('/api/admin/music/upload-complete', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ uploadId }),
    });

    const completeParsed = await readApiJson<{ config?: SyncedMusicConfig }>(completeRes);
    if (!completeParsed.ok || !completeParsed.data?.config) {
      throw new Error(completeParsed.error || 'Không thể hoàn tất ghép file nhạc trên máy chủ.');
    }
    return completeParsed.data.config;
  };

  const handleUploadTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setActionError(null);
    setStatusMessage(null);

    if (uploadTab === 'url') {
      if (!audioUrl.trim()) {
        setActionError('Vui lòng dán đường dẫn nhạc trực tiếp (bắt đầu bằng https://...).');
        return;
      }
      setUploading(true);
      try {
        const res = await fetch('/api/admin/music/url', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url: audioUrl.trim(),
            title: trackTitle.trim(),
            autoActivate,
          }),
        });
        const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(res);
        if (!parsed.ok || !parsed.data?.config) {
          setActionError(parsed.error || 'Không thể lưu đường dẫn nhạc.');
          return;
        }
        christmasMusicBox.applySyncedConfig(parsed.data.config);
        setAudioUrl('');
        setTrackTitle('');
        setStatusMessage(
          autoActivate
            ? 'Đã thêm link nhạc và đồng bộ phát ngay cho toàn hệ thống.'
            : 'Đã thêm link nhạc vào thư viện hệ thống.',
        );
      } catch {
        setActionError('Không thể kết nối tới máy chủ khi lưu đường dẫn nhạc.');
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!selectedFile) {
      setActionError('Vui lòng chọn một file nhạc (.mp3, .m4a, .wav, .ogg...) trước khi tải lên.');
      return;
    }
    if (selectedFile.size > maxUploadBytes) {
      setActionError(
        `File vượt quá giới hạn tối đa ${Math.round(maxUploadBytes / (1024 * 1024))}MB.`,
      );
      return;
    }

    setUploading(true);
    setUploadPercent(4);
    setUploadStageLabel('Đang lưu bản sao đệm vào trình duyệt...');

    try {
      const cleanTitle = trackTitle.trim() || selectedFile.name;
      await saveAudioBlobToIdb(
        `local:${selectedFile.name}:${selectedFile.size}`,
        selectedFile,
        selectedFile.name,
      );

      let nextConfig: SyncedMusicConfig | null = null;
      let uploadedViaCloud = false;

      if (storageMode === 'cloudinary') {
        setUploadStageLabel('Đang tải trực tiếp lên Cloudinary CDN...');
        nextConfig = await uploadViaCloudinary(selectedFile, cleanTitle);
        uploadedViaCloud = true;
      } else if (storageMode === 'vercel-blob') {
        setUploadStageLabel('Đang tải trực tiếp lên Vercel Blob CDN...');
        nextConfig = await uploadViaVercelBlob(selectedFile, cleanTitle);
        uploadedViaCloud = true;
      } else {
        setUploadPercent(6);
        setUploadStageLabel('Đang tải theo từng mảnh nhỏ 2MB lên máy chủ...');
        nextConfig = await uploadViaChunks(selectedFile, cleanTitle);
      }

      const newestTrack = nextConfig.tracks[0];
      if (newestTrack) {
        await saveAudioBlobToIdb(newestTrack.id, selectedFile, selectedFile.name);
        if (newestTrack.url) {
          await saveAudioBlobToIdb(newestTrack.url, selectedFile, selectedFile.name);
        }
      }

      setUploadPercent(100);
      christmasMusicBox.applySyncedConfig(nextConfig);
      setSelectedFile(null);
      setTrackTitle('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setStatusMessage(
        autoActivate
          ? uploadedViaCloud
            ? 'Đã tải nhạc lên đám mây thành công và đồng bộ phát ngay cho toàn hệ thống.'
            : 'Đã tải file nhạc lên máy chủ thành công và đồng bộ phát ngay cho toàn hệ thống.'
          : 'Đã tải file nhạc vào thư viện hệ thống.',
      );
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Lỗi kết nối khi tải file nhạc. Vui lòng kiểm tra mạng và thử lại.';
      setActionError(message);
    } finally {
      setUploading(false);
    }
  };

  const handleActivateTrack = async (trackId: string, nextVolume?: number) => {
    if (!token) return;
    setActionError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/music/active', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          activeTrackId: trackId,
          volume: typeof nextVolume === 'number' ? nextVolume : config.volume,
        }),
      });
      const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(res);
      if (!parsed.ok || !parsed.data?.config) {
        setActionError(parsed.error || 'Không thể cập nhật nhạc hệ thống.');
        return;
      }
      christmasMusicBox.applySyncedConfig(parsed.data.config);
      setStatusMessage('Đã đồng bộ cấu hình nhạc ngay lập tức cho toàn bộ người xem.');
    } catch {
      setActionError('Lỗi kết nối khi đồng bộ nhạc.');
    }
  };

  const handleDeleteTrack = async (trackId: string) => {
    if (!token) return;
    setActionError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/admin/music/tracks/${encodeURIComponent(trackId)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(res);
      if (!parsed.ok || !parsed.data?.config) {
        setActionError(parsed.error || 'Không thể xóa bản nhạc.');
        return;
      }
      christmasMusicBox.applySyncedConfig(parsed.data.config);
      setStatusMessage('Đã xóa bản nhạc và đồng bộ lại hệ thống.');
    } catch {
      setActionError('Lỗi kết nối khi xóa bản nhạc.');
    }
  };

  const handleSaveSfxConfig = async (
    nextSfx: CustomGiftSfxConfig,
    busyKey: CustomSfxSlot | 'global' = 'global',
    successText = 'Đã lưu & đồng bộ cấu hình âm thanh hiệu ứng cho toàn hệ thống.',
  ) => {
    if (!token) return;
    setActionError(null);
    setStatusMessage(null);
    setSfxBusySlot(busyKey);
    try {
      const res = await fetch('/api/admin/sfx', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sfx: nextSfx }),
      });
      const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(res);
      if (!parsed.ok || !parsed.data?.config) {
        setActionError(parsed.error || 'Không thể lưu cấu hình âm thanh hiệu ứng.');
        return;
      }
      christmasMusicBox.applySyncedConfig(parsed.data.config);
      if (parsed.data.config.sfx) {
        setSfxDraft(parsed.data.config.sfx);
        setSfxUrlInputs({ ...parsed.data.config.sfx.customUrls });
        setSantaSpeechInput(parsed.data.config.sfx.santaSpeechText || SANTA_SPEECH_TEXT);
        sceneSfx.configure(
          parsed.data.config.sfx,
          parsed.data.config.sfx.santaSpeechText || SANTA_SPEECH_TEXT,
        );
      }
      setStatusMessage(successText);
    } catch {
      setActionError('Lỗi kết nối khi lưu cấu hình âm thanh hiệu ứng.');
    } finally {
      setSfxBusySlot(null);
    }
  };

  const handleUploadSfxFile = async (slot: CustomSfxSlot, file: File) => {
    if (!token) return;
    setActionError(null);
    setStatusMessage(null);
    setSfxBusySlot(slot);

    try {
      await saveAudioBlobToIdb(`sfx:${slot}`, file, file.name);

      let uploadedUrl = '';

      if (storageMode === 'cloudinary') {
        const uploaded = await uploadFileToCloudinary({
          file,
          filename: file.name,
          scope: 'admin',
          kind: 'audio',
          slot,
          token,
        });
        uploadedUrl = uploaded.url;
      } else if (storageMode === 'vercel-blob') {
        const safeExt = file.name.split('.').pop()?.toLowerCase() || 'mp3';
        const blob = await uploadToVercelBlob(
          `christmas-gift/sfx/${slot}-${Date.now()}.${safeExt}`,
          file,
          {
            access: 'public',
            contentType: resolveAudioMime(file),
            handleUploadUrl: '/api/admin/music/blob-token',
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        uploadedUrl = blob.url;
      }

      if (uploadedUrl) {
        await saveAudioBlobToIdb(uploadedUrl, file, file.name);
        const nextSfx: CustomGiftSfxConfig = {
          ...sfxDraft,
          customUrls: {
            ...sfxDraft.customUrls,
            [slot]: uploadedUrl,
          },
        };
        await handleSaveSfxConfig(
          nextSfx,
          slot,
          `Đã tải file âm thanh cho "${CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot}" và đồng bộ ngay.`,
        );
        return;
      }

      const res = await fetch('/api/admin/sfx/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': resolveAudioMime(file),
          'X-Sfx-Slot': slot,
          'X-Audio-Mime': resolveAudioMime(file),
          'X-Audio-Filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const parsed = await readApiJson<{ url?: string; config?: SyncedMusicConfig }>(res);
      if (!parsed.ok || !parsed.data?.config) {
        setActionError(parsed.error || 'Không thể tải file âm thanh hiệu ứng lên máy chủ.');
        return;
      }
      if (parsed.data.url) {
        await saveAudioBlobToIdb(parsed.data.url, file, file.name);
      }
      christmasMusicBox.applySyncedConfig(parsed.data.config);
      if (parsed.data.config.sfx) {
        setSfxDraft(parsed.data.config.sfx);
        setSfxUrlInputs({ ...parsed.data.config.sfx.customUrls });
        sceneSfx.configure(
          parsed.data.config.sfx,
          parsed.data.config.sfx.santaSpeechText || SANTA_SPEECH_TEXT,
        );
      }
      setStatusMessage(
        `Đã tải file âm thanh cho "${CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot}" và đồng bộ ngay.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể tải file âm thanh hiệu ứng. Vui lòng thử file nhỏ hơn hoặc dán link HTTPS.',
      );
    } finally {
      setSfxBusySlot(null);
    }
  };

  const handleSaveSfxUrl = async (slot: CustomSfxSlot) => {
    const raw = (sfxUrlInputs[slot] ?? '').trim();
    const nextUrls = { ...sfxDraft.customUrls };
    if (raw) {
      nextUrls[slot] = raw;
    } else {
      delete nextUrls[slot];
    }
    const label = CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot;
    await handleSaveSfxConfig(
      { ...sfxDraft, customUrls: nextUrls },
      slot,
      raw
        ? `Đã lưu đường dẫn âm thanh cho "${label}" và đồng bộ toàn hệ thống.`
        : `Đã đặt âm thanh "${label}" về mặc định.`,
    );
  };

  const handleToggleSlotEnabled = async (slot: CustomSfxSlot, enabled: boolean) => {
    const next: CustomGiftSfxConfig = {
      ...sfxDraft,
      slotEnabled: {
        ...(sfxDraft.slotEnabled ?? {}),
        [slot]: enabled,
      },
    };
    setSfxDraft(next);
    sceneSfx.configure(next, next.santaSpeechText);
    const label = CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot;
    await handleSaveSfxConfig(
      next,
      slot,
      enabled ? `Đã bật âm thanh "${label}".` : `Đã tắt âm thanh "${label}".`,
    );
  };

  const handleSaveSlotVolume = async (slot: CustomSfxSlot, vol: number) => {
    const next: CustomGiftSfxConfig = {
      ...sfxDraft,
      slotVolumes: {
        ...(sfxDraft.slotVolumes ?? {}),
        [slot]: vol,
      },
    };
    setSfxDraft(next);
    sceneSfx.configure(next, next.santaSpeechText);
    const label = CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot;
    await handleSaveSfxConfig(
      next,
      slot,
      `Đã lưu âm lượng ${Math.round(vol * 100)}% cho "${label}".`,
    );
  };

  const handleSaveSantaSpeech = async () => {
    const clean = santaSpeechInput.trim().slice(0, 110) || SANTA_SPEECH_TEXT;
    const next: CustomGiftSfxConfig = {
      ...sfxDraft,
      santaSpeechText: clean,
    };
    setSfxDraft(next);
    setSantaSpeechInput(clean);
    sceneSfx.configure(next, clean);
    await handleSaveSfxConfig(
      next,
      'santaVoice',
      'Đã cập nhật câu nói Ông già Noel và đồng bộ ngay ra không gian 3D.',
    );
  };

  const handleResetSfxSlot = async (slot: CustomSfxSlot) => {
    const nextUrls = { ...sfxDraft.customUrls };
    delete nextUrls[slot];
    const nextVols = { ...(sfxDraft.slotVolumes ?? {}) };
    delete nextVols[slot];
    const nextEnabled = { ...(sfxDraft.slotEnabled ?? {}) };
    delete nextEnabled[slot];
    setSfxUrlInputs((prev) => {
      const copy = { ...prev };
      delete copy[slot];
      return copy;
    });
    const label = CUSTOM_SFX_SLOTS.find((s) => s.id === slot)?.label ?? slot;
    await handleSaveSfxConfig(
      {
        ...sfxDraft,
        customUrls: nextUrls,
        slotVolumes: nextVols,
        slotEnabled: nextEnabled,
      },
      slot,
      `Đã khôi phục âm thanh mặc định chuẩn studio cho "${label}".`,
    );
  };

  const handleResetAllSfx = async () => {
    const fresh = createDefaultSfxConfig();
    setSfxDraft(fresh);
    setSfxUrlInputs({});
    setSantaSpeechInput(SANTA_SPEECH_TEXT);
    sceneSfx.configure(fresh, SANTA_SPEECH_TEXT);
    await handleSaveSfxConfig(
      fresh,
      'global',
      'Đã khôi phục toàn bộ 7 âm thanh hiệu ứng về cấu hình mặc định chuẩn studio.',
    );
  };

  const handleTogglePreview = () => {
    const playing = christmasMusicBox.toggle();
    setPreviewPlaying(playing);
  };

  const handleLogout = () => {
    sceneSfx.stopActiveCustomAudio();
    setToken(null);
    setSignedInUser(null);
    setStatusMessage(null);
    setActionError(null);
  };

  const handleSaveExperience = async (
    nextExp: SystemExperienceConfig,
    successText = 'Đã lưu cấu hình trải nghiệm & đồng bộ ngay tới toàn bộ người xem.',
  ) => {
    if (!token) return;
    setActionError(null);
    setStatusMessage(null);
    setExpBusy(true);
    const sanitized = sanitizeSystemExperienceConfig(nextExp);
    try {
      const res = await fetch('/api/admin/experience', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ experience: sanitized }),
      });
      const parsed = await readApiJson<{ config?: SyncedMusicConfig }>(res);
      if (!parsed.ok || !parsed.data?.config) {
        setActionError(parsed.error || 'Không thể lưu cấu hình hệ thống.');
        return;
      }
      christmasMusicBox.applySyncedConfig(parsed.data.config);
      if (parsed.data.config.experience) {
        const applied = sanitizeSystemExperienceConfig(parsed.data.config.experience);
        setExpDraft(applied);
        onPreviewScene?.({
          lightingPreset: applied.lightingPreset,
          snowMode: applied.snowMode,
          memories: applied.memories,
        });
      }
      setStatusMessage(successText);
    } catch {
      setActionError('Lỗi kết nối khi lưu cấu hình trải nghiệm.');
    } finally {
      setExpBusy(false);
    }
  };

  const handleResetTimings = async () => {
    const next: SystemExperienceConfig = {
      ...expDraft,
      timings: { ...DEFAULT_SYSTEM_TIMINGS },
    };
    setExpDraft(next);
    await handleSaveExperience(next, 'Đã khôi phục toàn bộ 11 mốc thời gian xuất hiện về mặc định.');
  };

  const handleResetAllExperience = async () => {
    const fresh = createDefaultSystemExperienceConfig();
    setExpDraft(fresh);
    await handleSaveExperience(fresh, 'Đã khôi phục toàn bộ cảnh 3D, thời gian, thư & ảnh về mặc định.');
  };

  const handleAdminImageFileUpload = async (
    targetKey: string,
    file: File | undefined,
    buildNextDraft: (url: string) => SystemExperienceConfig,
    successText: string,
  ) => {
    if (!file) return;
    setActionError(null);
    setStatusMessage(null);
    setImageUploadingKey(targetKey);
    try {
      const uploadedUrl = await uploadGiftImageFile(file);
      const next = buildNextDraft(uploadedUrl);
      setExpDraft(next);
      await handleSaveExperience(next, successText);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể tải ảnh lên máy chủ.');
    } finally {
      setImageUploadingKey(null);
    }
  };

  const activeTrack = config.tracks.find((t) => t.id === config.activeTrackId) ?? null;
  const activeTrackTitle = activeTrack?.title ?? 'Chưa chọn nhạc nền (hệ thống đang im lặng)';
  const maxMbLabel = Math.round(maxUploadBytes / (1024 * 1024));

  if (!token) {
    return (
      <section
        data-testid="create-system-auth"
        className="mx-auto max-w-md rounded-2xl border border-[#254075] bg-[#0b1b3d]/90 p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-3 flex items-center gap-2 text-[#f7cb4f]">
          <ShieldCheck className="h-5 w-5 shrink-0" />
          <h2
            className="text-lg font-bold text-[#fff8e6]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {authMode === 'setup-required'
              ? 'Thiết lập mật khẩu Quản trị Trang Chủ'
              : 'Đăng nhập Chỉnh Toàn Bộ Trang Chủ'}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#a8c0e6]">
          {authMode === 'setup-required'
            ? 'Tạo mật khẩu bảo mật lần đầu để mở khóa toàn quyền chỉnh Thời gian, Cảnh 3D, Thư, 6 Ảnh, SFX và Nhạc nền cho trang chủ.'
            : 'Xác thực quyền sở hữu để chỉnh trực tiếp trang chủ (/) và đồng bộ live cho mọi người xem.'}
        </p>

        <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
          <div>
            <label htmlFor="sys-user" className="mb-1 block text-xs font-semibold text-[#c5d7f5]">
              Tài khoản quản trị
            </label>
            <input
              id="sys-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full rounded-lg border border-[#29457a] bg-[#07132e] px-3 py-2 text-xs text-white placeholder:text-[#6a84b3] focus:border-[#f7cb4f] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="sys-pass" className="mb-1 block text-xs font-semibold text-[#c5d7f5]">
              Mật khẩu
            </label>
            <input
              id="sys-pass"
              type="password"
              autoComplete={authMode === 'setup-required' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Nhập mật khẩu quản trị"
              className="w-full rounded-lg border border-[#29457a] bg-[#07132e] px-3 py-2 text-xs text-white placeholder:text-[#6a84b3] focus:border-[#f7cb4f] focus:outline-none"
            />
          </div>

          {authMode === 'setup-required' && (
            <div>
              <label
                htmlFor="sys-pass-confirm"
                className="mb-1 block text-xs font-semibold text-[#c5d7f5]"
              >
                Xác nhận mật khẩu
              </label>
              <input
                id="sys-pass-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder="Nhập lại mật khẩu để xác nhận"
                className="w-full rounded-lg border border-[#29457a] bg-[#07132e] px-3 py-2 text-xs text-white placeholder:text-[#6a84b3] focus:border-[#f7cb4f] focus:outline-none"
              />
            </div>
          )}

          {authError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={authLoading || authMode === 'loading'}
            className="w-full rounded-lg bg-[#f2c144] px-4 py-2 text-xs font-bold text-[#0c1d3d] transition-colors hover:bg-[#ffd15c] disabled:opacity-60"
          >
            {authLoading
              ? 'Đang xác thực...'
              : authMode === 'setup-required'
                ? 'Lưu & Mở Khóa Quản Trị'
                : 'Đăng nhập & Chỉnh Hệ Thống'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <div data-testid="create-system-dashboard" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#294885] bg-[#09183a]/90 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <ShieldCheck className="h-4 w-4 text-[#f7cb4f]" />
          <span className="font-semibold text-[#eef4ff]">
            Đang quản trị hệ thống: <strong className="text-[#f7cb4f]">{signedInUser}</strong>
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              storageMode === 'cloudinary'
                ? 'border border-emerald-400/40 bg-emerald-950/60 text-emerald-300'
                : storageMode === 'vercel-tmp'
                  ? 'border border-amber-400/40 bg-amber-950/60 text-amber-200'
                  : 'border border-white/15 bg-white/5 text-[#9cb5de]'
            }`}
          >
            {storageMode === 'cloudinary'
              ? 'Cloudinary CDN 25GB'
              : storageMode === 'vercel-blob'
                ? 'Vercel Blob'
                : storageMode === 'local-disk'
                  ? 'Local Disk'
                  : 'Chưa gắn Cloud Storage'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/60"
        >
          <LogOut className="h-3 w-3" />
          Đăng xuất
        </button>
      </div>

      {/* 5 System Studio Tabs */}
      <nav
        aria-label="Danh mục quản trị hệ thống"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#294885] bg-[#09183a] p-1.5 sm:grid-cols-3 lg:grid-cols-5"
      >
        <button
          type="button"
          onClick={() => setActiveTab('timings')}
          aria-current={activeTab === 'timings' ? 'page' : undefined}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
            activeTab === 'timings'
              ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
              : 'text-[#cde0ff] hover:bg-[#122b5e]'
          }`}
        >
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>Thời Gian ({SYSTEM_TIMING_FIELDS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scene')}
          aria-current={activeTab === 'scene' ? 'page' : undefined}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
            activeTab === 'scene'
              ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
              : 'text-[#cde0ff] hover:bg-[#122b5e]'
          }`}
        >
          <Sliders className="h-3.5 w-3.5 shrink-0" />
          <span>Cảnh 3D &amp; Khóa</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('content')}
          aria-current={activeTab === 'content' ? 'page' : undefined}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
            activeTab === 'content'
              ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
              : 'text-[#cde0ff] hover:bg-[#122b5e]'
          }`}
        >
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span>Thư &amp; 6 Ảnh</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sfx')}
          aria-current={activeTab === 'sfx' ? 'page' : undefined}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
            activeTab === 'sfx'
              ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
              : 'text-[#cde0ff] hover:bg-[#122b5e]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>Âm Thanh ({CUSTOM_SFX_SLOTS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('music')}
          aria-current={activeTab === 'music' ? 'page' : undefined}
          className={`col-span-2 flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors sm:col-span-1 ${
            activeTab === 'music'
              ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
              : 'text-[#cde0ff] hover:bg-[#122b5e]'
          }`}
        >
          <Music className="h-3.5 w-3.5 shrink-0" />
          <span>Nhạc Nền ({config.tracks.length})</span>
        </button>
      </nav>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200"
        >
          {actionError}
        </div>
      )}

      {/* TAB 1: TIMINGS */}
      {activeTab === 'timings' && (
        <section
          data-testid="system-timings-section"
          className="space-y-4 rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#fff8e6]">
                Điều Chỉnh Thời Gian Xuất Hiện Toàn Dự Án ({SYSTEM_TIMING_FIELDS.length} mốc)
              </h3>
              <p className="mt-0.5 text-[11px] text-[#9cb5de]">
                Tùy chỉnh chính xác từng giây cho Intro, Awakening, Ông già Noel, chim cánh cụt chỉ quà, vũ điệu, pháo hoa và chữ trên trời.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={expBusy}
                onClick={() => void handleResetTimings()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a5ea3] bg-[#122a5c] px-3 py-1.5 text-xs font-semibold text-[#d7e6ff] hover:bg-[#19387a] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mặc định thời gian
              </button>
              <button
                type="button"
                disabled={expBusy}
                onClick={() =>
                  void handleSaveExperience(
                    expDraft,
                    'Đã lưu & đồng bộ toàn bộ mốc thời gian xuất hiện!',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f2c144] px-3.5 py-1.5 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {expBusy ? 'Đang lưu...' : 'Lưu & Đồng Bộ Thời Gian'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {SYSTEM_TIMING_FIELDS.map((field) => {
              const value = expDraft.timings[field.key];
              const defVal = DEFAULT_SYSTEM_TIMINGS[field.key];
              return (
                <div key={field.key} className="rounded-xl border border-[#24437e] bg-[#081533] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-[#f7e7be]">{field.label}</h4>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-[#8fa9d6]">{field.desc}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#f2c144]/40 bg-[#f2c144]/15 px-2 py-0.5 text-[11px] font-bold text-[#f7cb4f]">
                      {value}s
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2.5">
                    <input
                      type="range"
                      aria-label={field.label}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={value}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        setExpDraft((prev) => ({
                          ...prev,
                          timings: { ...prev.timings, [field.key]: nextVal },
                        }));
                      }}
                      className="h-2 flex-1 cursor-pointer accent-[#f2c144]"
                    />
                    <input
                      type="number"
                      aria-label={`${field.label} (giây)`}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={value}
                      onChange={(e) => {
                        const parsedNum = Number(e.target.value);
                        if (!Number.isFinite(parsedNum)) return;
                        setExpDraft((prev) => ({
                          ...prev,
                          timings: { ...prev.timings, [field.key]: parsedNum },
                        }));
                      }}
                      className="w-16 rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2 py-1 text-right text-xs font-bold text-white focus:border-[#f2c144] focus:outline-none"
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] text-[#6f8bbd]">
                    <span>
                      {field.min}s – {field.max}s
                    </span>
                    <span>Mặc định: {defVal}s</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: SCENE, LOCK & GIFTS */}
      {activeTab === 'scene' && (
        <section
          data-testid="system-scene-section"
          className="space-y-4 rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#fff8e6]">
                Cấu Hình Cảnh 3D, Màn Hình Khóa &amp; Hộp Quà Đặc Biệt
              </h3>
              <p className="mt-0.5 text-[11px] text-[#9cb5de]">
                Đổi mật mã, ảnh chân dung, cờ bỏ qua màn chào, hộp quà đặc biệt, chữ bầu trời và lời chào Người tuyết.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={expBusy}
                onClick={() => void handleResetAllExperience()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a5ea3] bg-[#122a5c] px-3 py-1.5 text-xs font-semibold text-[#d7e6ff] hover:bg-[#19387a] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mặc định toàn bộ
              </button>
              <button
                type="button"
                disabled={expBusy}
                onClick={() =>
                  void handleSaveExperience(
                    expDraft,
                    'Đã lưu cấu hình cảnh 3D, khóa & hộp quà đặc biệt!',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f2c144] px-3.5 py-1.5 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {expBusy ? 'Đang lưu...' : 'Lưu & Đồng Bộ Cảnh 3D'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-[#24437e] bg-[#081533] p-3.5">
              <h4 className="text-xs font-bold text-[#f7cb4f]">1. Màn Hình Khóa &amp; Luồng Vào Trang</h4>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                    Mật mã mở khóa (4 chữ số)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={expDraft.passcode}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setExpDraft((prev) => ({ ...prev, passcode: digits }));
                    }}
                    className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-3 py-1.5 text-xs font-bold tracking-[0.28em] text-white focus:border-[#f2c144] focus:outline-none"
                    placeholder="2512"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                    Hộp quà đặc biệt (0–9)
                  </label>
                  <select
                    value={expDraft.specialGiftIndex}
                    onChange={(e) =>
                      setExpDraft((prev) => ({
                        ...prev,
                        specialGiftIndex: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#f2c144] focus:outline-none"
                  >
                    {Array.from({ length: 10 }, (_, idx) => (
                      <option key={idx} value={idx}>
                        Hộp quà #{idx + 1} (Vị trí {idx})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Phụ đề màn Intro cánh cửa cổ tích
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={expDraft.introSubtitle}
                  onChange={(e) =>
                    setExpDraft((prev) => ({ ...prev, introSubtitle: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-3 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Ảnh chân dung khung khóa
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={expDraft.portraitImageUrl}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, portraitImageUrl: e.target.value }))
                    }
                    placeholder="Dán URL ảnh hoặc bấm Tải ảnh..."
                    className="min-w-0 flex-1 rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white placeholder-[#5c7ab3] focus:border-[#f2c144] focus:outline-none"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d428a] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2755b0]">
                    <Upload className="h-3.5 w-3.5" />
                    {imageUploadingKey === 'portrait' ? 'Đang tải...' : 'Tải ảnh'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={imageUploadingKey === 'portrait'}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleAdminImageFileUpload(
                          'portrait',
                          file,
                          (url) => ({ ...expDraft, portraitImageUrl: url }),
                          'Đã tải ảnh chân dung màn khóa & lưu đồng bộ!',
                        );
                      }}
                    />
                  </label>
                  {expDraft.portraitImageUrl && (
                    <button
                      type="button"
                      onClick={() => setExpDraft((prev) => ({ ...prev, portraitImageUrl: '' }))}
                      className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-2 py-1.5 text-xs text-rose-200 hover:bg-rose-900/60"
                    >
                      Xóa
                    </button>
                  )}
                </div>
                {expDraft.portraitImageUrl && (
                  <img
                    src={expDraft.portraitImageUrl}
                    alt="Xem trước ảnh chân dung"
                    className="mt-2 h-16 w-16 rounded-lg border border-white/15 object-cover"
                  />
                )}
              </div>

              <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                <p className="text-[11px] font-semibold text-[#b8cef5]">Bỏ qua các màn mở đầu:</p>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#dbe7ff]">
                  <input
                    type="checkbox"
                    checked={expDraft.skipDeviceGate}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, skipDeviceGate: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#f2c144]"
                  />
                  Bỏ qua bảng hỏi Điện thoại / Laptop
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#dbe7ff]">
                  <input
                    type="checkbox"
                    checked={expDraft.skipIntroSplash}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, skipIntroSplash: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#f2c144]"
                  />
                  Bỏ qua Intro cánh cửa cổ tích
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#dbe7ff]">
                  <input
                    type="checkbox"
                    checked={expDraft.skipAwakening}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, skipAwakening: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#f2c144]"
                  />
                  Bỏ qua hiệu ứng Awakening 12s
                </label>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#24437e] bg-[#081533] p-3.5">
              <h4 className="text-xs font-bold text-[#f7cb4f]">
                2. Ánh Sáng, Tuyết, Camera &amp; Chữ Chúc Mừng
              </h4>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Preset ánh sáng mặc định
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((pid) => {
                    const p = LIGHTING_PRESETS[pid];
                    const active = expDraft.lightingPreset === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          setExpDraft((prev) => ({ ...prev, lightingPreset: pid }));
                          onPreviewScene?.({ lightingPreset: pid });
                        }}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#f2c144] bg-[#f2c144]/20 text-[#ffe082]'
                            : 'border-[#294885] bg-[#0c1d45] text-[#bdd2f5] hover:bg-[#132b5e]'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Mật độ tuyết rơi mặc định
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {SNOW_OPTIONS.map((opt) => {
                    const active = expDraft.snowMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setExpDraft((prev) => ({ ...prev, snowMode: opt.id }));
                          onPreviewScene?.({ snowMode: opt.id });
                        }}
                        className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#f2c144] bg-[#f2c144]/20 text-[#ffe082]'
                            : 'border-[#294885] bg-[#0c1d45] text-[#bdd2f5] hover:bg-[#132b5e]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#24437e] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-[#dbe7ff]">
                  <input
                    type="checkbox"
                    checked={expDraft.autoRotate}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, autoRotate: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#f2c144]"
                  />
                  Tự xoay camera 3D
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#24437e] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-[#dbe7ff]">
                  <input
                    type="checkbox"
                    checked={expDraft.santaEnabled}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, santaEnabled: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 rounded accent-[#f2c144]"
                  />
                  Bật Ông già Noel bay
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                    Chữ bong bóng chim cánh cụt
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={expDraft.penguinThoughtText}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, penguinThoughtText: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                    Dòng 1 chữ viết bầu trời
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={expDraft.skyWritingLine1}
                    onChange={(e) =>
                      setExpDraft((prev) => ({ ...prev, skyWritingLine1: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Dòng 2 chữ viết bầu trời
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={expDraft.skyWritingLine2}
                  onChange={(e) =>
                    setExpDraft((prev) => ({ ...prev, skyWritingLine2: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#b8cef5]">
                  Thông báo khi bấm hộp quà phụ
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={expDraft.decoyToastText}
                  onChange={(e) =>
                    setExpDraft((prev) => ({ ...prev, decoyToastText: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#24437e] bg-[#081533] p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[#f7cb4f]">
                3. Lời Chào Ngẫu Nhiên Của Người Tuyết ({expDraft.snowmanGreetings.length}/8)
              </h4>
              {expDraft.snowmanGreetings.length < 8 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpDraft((prev) => ({
                      ...prev,
                      snowmanGreetings: [
                        ...prev.snowmanGreetings,
                        'Chúc bạn một mùa Giáng sinh an lành!',
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#3a5ea3] bg-[#122a5c] px-2.5 py-1 text-[11px] font-semibold text-[#d7e6ff] hover:bg-[#19387a]"
                >
                  <Plus className="h-3 w-3" />
                  Thêm câu
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {expDraft.snowmanGreetings.map((msg, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={120}
                    value={msg}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExpDraft((prev) => {
                        const copy = [...prev.snowmanGreetings];
                        copy[idx] = val;
                        return { ...prev, snowmanGreetings: copy };
                      });
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                  />
                  {expDraft.snowmanGreetings.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Xóa lời chào ${idx + 1}`}
                      onClick={() =>
                        setExpDraft((prev) => ({
                          ...prev,
                          snowmanGreetings: prev.snowmanGreetings.filter((_, i) => i !== idx),
                        }))
                      }
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: LETTER & 6 MEMORIES */}
      {activeTab === 'content' && (
        <section
          data-testid="system-content-section"
          className="space-y-4 rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#fff8e6]">
                Nội Dung Bức Thư Hòm Thư &amp; 6 Ảnh Kỷ Niệm Trên Cây
              </h3>
              <p className="mt-0.5 text-[11px] text-[#9cb5de]">
                Chỉnh sửa bức thư duy nhất khi bấm vào hòm thư đỏ và 6 khung Polaroid trên cây thông 3D trang chủ.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={expBusy}
                onClick={() => void handleResetAllExperience()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a5ea3] bg-[#122a5c] px-3 py-1.5 text-xs font-semibold text-[#d7e6ff] hover:bg-[#19387a] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mặc định toàn bộ
              </button>
              <button
                type="button"
                disabled={expBusy}
                onClick={() =>
                  void handleSaveExperience(
                    expDraft,
                    'Đã lưu nội dung bức thư & 6 ảnh kỷ niệm trên cây thông!',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f2c144] px-3.5 py-1.5 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {expBusy ? 'Đang lưu...' : 'Lưu & Đồng Bộ Nội Dung'}
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[#24437e] bg-[#081533] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[#f7cb4f]">
                1. Toàn Bộ Nội Dung Bức Thư Trong Hòm Thư Đỏ
              </h4>
              <span className="text-[10px] text-[#9cb5de]">
                Chỉnh mọi dòng chữ trên trang trái &amp; trang phải của thiệp
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Tiêu đề thư</span>
                <input
                  type="text"
                  maxLength={80}
                  value={expDraft.letter.title}
                  placeholder="Tiêu đề thư"
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, title: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Lời mở đầu người nhận</span>
                <input
                  type="text"
                  maxLength={40}
                  value={expDraft.letter.recipientPrefix ?? DEFAULT_LETTER_DECOR.recipientPrefix}
                  placeholder={DEFAULT_LETTER_DECOR.recipientPrefix}
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, recipientPrefix: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Tên người nhận</span>
                <input
                  type="text"
                  maxLength={60}
                  value={expDraft.letter.recipient}
                  placeholder="Người nhận"
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, recipient: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Người gửi (chữ ký)</span>
                <input
                  type="text"
                  maxLength={60}
                  value={expDraft.letter.sender}
                  placeholder="Người gửi"
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, sender: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">
                  Dòng trên tiêu đề (trang phải)
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={expDraft.letter.eyebrow ?? DEFAULT_LETTER_DECOR.eyebrow}
                  placeholder={DEFAULT_LETTER_DECOR.eyebrow}
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, eyebrow: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Chân trang trái</span>
                <input
                  type="text"
                  maxLength={80}
                  value={expDraft.letter.leftFooterText ?? DEFAULT_LETTER_DECOR.leftFooterText}
                  placeholder={DEFAULT_LETTER_DECOR.leftFooterText}
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, leftFooterText: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">Ngày tháng trên thiệp</span>
                <input
                  type="text"
                  maxLength={40}
                  value={expDraft.letter.date}
                  placeholder="25 Tháng 12"
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, date: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">
                  Mô tả nhỏ dưới lời chào (trang trái)
                </span>
                <input
                  type="text"
                  maxLength={160}
                  value={expDraft.letter.leftSubtitle ?? DEFAULT_LETTER_DECOR.leftSubtitle}
                  placeholder={DEFAULT_LETTER_DECOR.leftSubtitle}
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, leftSubtitle: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold text-[#c8daf8]">
                  Ghi chú trên chữ ký (Lá thư duy nhất...)
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={expDraft.letter.signOffNote ?? DEFAULT_LETTER_DECOR.signOffNote}
                  placeholder={DEFAULT_LETTER_DECOR.signOffNote}
                  onChange={(e) =>
                    setExpDraft((prev) => ({
                      ...prev,
                      letter: { ...prev.letter, signOffNote: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {SEAL_OPTIONS.map((seal) => {
                const active = expDraft.letter.sealColor === seal.id;
                return (
                  <button
                    key={seal.id}
                    type="button"
                    onClick={() =>
                      setExpDraft((prev) => ({
                        ...prev,
                        letter: { ...prev.letter, sealColor: seal.id },
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      active
                        ? 'border-[#f2c144] bg-[#f2c144]/20 text-[#ffe082]'
                        : 'border-[#294885] bg-[#0c1d45] text-[#bdd2f5] hover:bg-[#132b5e]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/30"
                      style={{ backgroundColor: seal.dot }}
                    />
                    {seal.label}
                  </button>
                );
              })}
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] font-semibold text-[#c8daf8]">Nội dung lời chúc</span>
              <textarea
                rows={4}
                maxLength={800}
                value={expDraft.letter.body}
                onChange={(e) =>
                  setExpDraft((prev) => ({
                    ...prev,
                    letter: { ...prev.letter, body: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-3 py-2 text-xs leading-relaxed text-white focus:border-[#f2c144] focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#f7cb4f]" />
              <h4 className="text-xs font-bold text-[#f7cb4f]">
                2. 6 Khung Ảnh Kỷ Niệm Treo Trên Cây Thông
              </h4>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {expDraft.memories.map((mem, idx) => {
                const uploadingThis = imageUploadingKey === `mem-${idx}`;
                return (
                  <div
                    key={mem.id}
                    className="space-y-2.5 rounded-xl border border-[#24437e] bg-[#081533] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-[#122b5e] px-2 py-0.5 text-[11px] font-bold text-[#f7cb4f]">
                        Khung #{idx + 1}
                      </span>
                      {mem.customImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextMems = expDraft.memories.map((m, i) =>
                              i === idx ? { ...m, customImageUrl: undefined } : m,
                            );
                            setExpDraft((prev) => ({ ...prev, memories: nextMems }));
                            onPreviewScene?.({ memories: nextMems });
                          }}
                          className="text-[11px] text-rose-300 hover:underline"
                        >
                          Dùng ảnh vẽ mặc định
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={mem.title}
                        placeholder="Tiêu đề kỷ niệm"
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpDraft((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m, i) =>
                              i === idx ? { ...m, title: val } : m,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={40}
                        value={mem.date}
                        placeholder="Ngày tháng"
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpDraft((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m, i) =>
                              i === idx ? { ...m, date: val } : m,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={60}
                        value={mem.location}
                        placeholder="Địa điểm"
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpDraft((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m, i) =>
                              i === idx ? { ...m, location: val } : m,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                      />
                      <select
                        value={mem.artKey}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpDraft((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m, i) =>
                              i === idx ? { ...m, artKey: val } : m,
                            ),
                          }));
                        }}
                        className="rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                      >
                        {ART_OPTIONS.map((art) => (
                          <option key={art.id} value={art.id}>
                            Tranh nền: {art.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      maxLength={200}
                      value={mem.caption}
                      placeholder="Chú thích kỷ niệm"
                      onChange={(e) => {
                        const val = e.target.value;
                        setExpDraft((prev) => ({
                          ...prev,
                          memories: prev.memories.map((m, i) =>
                            i === idx ? { ...m, caption: val } : m,
                          ),
                        }));
                      }}
                      className="w-full rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white focus:border-[#f2c144] focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="url"
                        value={mem.customImageUrl ?? ''}
                        placeholder="URL ảnh tùy chỉnh (hoặc tải ảnh lên)..."
                        onChange={(e) => {
                          const val = e.target.value;
                          setExpDraft((prev) => ({
                            ...prev,
                            memories: prev.memories.map((m, i) =>
                              i === idx ? { ...m, customImageUrl: val || undefined } : m,
                            ),
                          }));
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-[#2a4985] bg-[#0c1d45] px-2.5 py-1.5 text-xs text-white placeholder-[#5c7ab3] focus:border-[#f2c144] focus:outline-none"
                      />
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1d428a] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2755b0]">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingThis ? 'Đang tải...' : 'Tải ảnh'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={uploadingThis}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleAdminImageFileUpload(
                              `mem-${idx}`,
                              file,
                              (url) => ({
                                ...expDraft,
                                memories: expDraft.memories.map((m, i) =>
                                  i === idx ? { ...m, customImageUrl: url } : m,
                                ),
                              }),
                              `Đã tải ảnh cho Khung #${idx + 1} & đồng bộ lên cây thông!`,
                            );
                          }}
                        />
                      </label>
                    </div>

                    {mem.customImageUrl && (
                      <img
                        src={mem.customImageUrl}
                        alt={mem.title}
                        className="h-20 w-full rounded-lg border border-white/15 object-cover"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: ALL 7 SFX SLOTS */}
      {activeTab === 'sfx' && (
        <section
          data-testid="system-sfx-section"
          className="space-y-4 rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#fff8e6]">
                Toàn Bộ {CUSTOM_SFX_SLOTS.length} Âm Thanh Hiệu Ứng &amp; Giọng Ông Già Noel
              </h3>
              <p className="mt-0.5 text-[11px] text-[#9fb7e0]">
                Tải file âm thanh hoặc dán link HTTPS cho từng hiệu ứng, chỉnh âm lượng riêng và câu nói Ông già Noel trên trang chủ.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2a477d] bg-[#102552] px-2.5 py-1.5 text-xs font-semibold text-[#e3eeff]">
                <input
                  type="checkbox"
                  checked={sfxDraft.enabled}
                  onChange={(e) => {
                    const next = { ...sfxDraft, enabled: e.target.checked };
                    setSfxDraft(next);
                    sceneSfx.configure(next, santaSpeechInput);
                    void handleSaveSfxConfig(next, 'global');
                  }}
                  className="h-3.5 w-3.5 rounded accent-[#f7cb4f]"
                />
                Bật SFX
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2a477d] bg-[#102552] px-2.5 py-1.5 text-xs font-semibold text-[#e3eeff]">
                <input
                  type="checkbox"
                  checked={sfxDraft.santaVoiceEnabled}
                  onChange={(e) => {
                    const next = { ...sfxDraft, santaVoiceEnabled: e.target.checked };
                    setSfxDraft(next);
                    sceneSfx.configure(next, santaSpeechInput);
                    void handleSaveSfxConfig(next, 'global');
                  }}
                  className="h-3.5 w-3.5 rounded accent-[#f7cb4f]"
                />
                Giọng Ông già Noel
              </label>
              <button
                type="button"
                disabled={sfxBusySlot === 'global'}
                onClick={() => void handleResetAllSfx()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#345491] bg-[#132954] px-2.5 py-1.5 text-xs font-semibold text-[#fde69a] hover:bg-[#1c3970] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mặc định tất cả
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="sys-sfx-volume"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#c5d7f5]"
              >
                <Volume2 className="h-4 w-4 text-[#f7cb4f]" />
                Âm lượng tổng ({Math.round(sfxDraft.volume * 100)}%)
              </label>
              <input
                id="sys-sfx-volume"
                type="range"
                min={0}
                max={100}
                value={Math.round(sfxDraft.volume * 100)}
                onChange={(e) => {
                  const nextVol = Number(e.target.value) / 100;
                  const next = { ...sfxDraft, volume: nextVol };
                  setSfxDraft(next);
                  sceneSfx.configure(next, santaSpeechInput);
                }}
                onMouseUp={() => void handleSaveSfxConfig(sfxDraft, 'global')}
                onTouchEnd={() => void handleSaveSfxConfig(sfxDraft, 'global')}
                className="h-2 w-40 cursor-pointer accent-[#f7cb4f]"
              />
              <button
                type="button"
                disabled={sfxBusySlot === 'global'}
                onClick={() => void handleSaveSfxConfig(sfxDraft, 'global')}
                className="rounded-lg border border-[#2c4a82] bg-[#132954] px-2.5 py-1 text-xs font-semibold text-[#e6effc] hover:bg-[#1c3970] disabled:opacity-50"
              >
                Lưu âm lượng
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                sceneSfx.stopActiveCustomAudio();
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
              }}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/45 px-2.5 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
            >
              <Square className="h-3 w-3 fill-current" />
              Dừng nghe thử
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {CUSTOM_SFX_SLOTS.map((slot, idx) => {
              const savedUrl = sfxDraft.customUrls[slot.id] || '';
              const draftUrl = sfxUrlInputs[slot.id] ?? savedUrl;
              const slotVol =
                typeof sfxDraft.slotVolumes?.[slot.id] === 'number'
                  ? sfxDraft.slotVolumes[slot.id]!
                  : 1;
              const slotOn = sfxDraft.slotEnabled?.[slot.id] !== false;
              const hasCustomOverride =
                Boolean(savedUrl) || !slotOn || Math.round(slotVol * 100) !== 100;
              const isBusy = sfxBusySlot === slot.id;

              return (
                <div
                  key={slot.id}
                  data-sfx-slot={slot.id}
                  className={`rounded-xl border p-3.5 ${
                    slotOn
                      ? 'border-[#25447d] bg-[#081533]/92'
                      : 'border-[#1d315c] bg-[#061026]/80 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#16326b] text-[11px] font-bold text-[#fde69a]">
                          {idx + 1}
                        </span>
                        <h4 className="text-xs font-bold text-[#fff8e6]">{slot.label}</h4>
                        <span
                          className={`text-[11px] font-semibold ${
                            !slotOn
                              ? 'text-rose-300'
                              : savedUrl
                                ? 'text-emerald-300'
                                : 'text-[#8ea9d9]'
                          }`}
                        >
                          {!slotOn ? '• Đang tắt' : savedUrl ? '• Âm thanh riêng' : '• Mặc định'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#9cb4de]">{slot.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2a477d] bg-[#0f234d] px-2 py-1 text-xs font-semibold text-[#dce8ff]">
                        <input
                          type="checkbox"
                          checked={slotOn}
                          disabled={isBusy}
                          onChange={(e) => void handleToggleSlotEnabled(slot.id, e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-[#f7cb4f]"
                        />
                        Bật
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          sceneSfx.configure(sfxDraft, santaSpeechInput);
                          sceneSfx.previewSlot(slot.id, santaSpeechInput);
                        }}
                        className="flex items-center gap-1 rounded-lg bg-[#b9232f] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#d12b38]"
                      >
                        <Play className="h-3 w-3 fill-current" />
                        Nghe thử
                      </button>
                      {hasCustomOverride && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResetSfxSlot(slot.id)}
                          className="flex items-center gap-1 rounded-lg border border-[#32518c] bg-[#132954] px-2 py-1 text-xs font-semibold text-[#d6e5ff] hover:bg-[#1c3970] disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Mặc định
                        </button>
                      )}
                    </div>
                  </div>

                  {slot.id === 'santaVoice' && (
                    <div className="mt-2.5 flex flex-col gap-2 rounded-lg border border-[#2c4f8f] bg-[#0b1d45] p-2.5 sm:flex-row">
                      <input
                        type="text"
                        maxLength={110}
                        value={santaSpeechInput}
                        onChange={(e) => setSantaSpeechInput(e.target.value)}
                        placeholder={SANTA_SPEECH_TEXT}
                        className="min-w-0 flex-1 rounded-lg border border-[#2f5191] bg-[#061028] px-2.5 py-1.5 text-xs text-white focus:border-[#f7cb4f] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveSantaSpeech()}
                        className="shrink-0 rounded-lg bg-[#f2c144] px-3 py-1.5 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-50"
                      >
                        Lưu câu nói Ông già Noel
                      </button>
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-3">
                    <span className="text-[11px] font-semibold text-[#b8cdf2]">
                      Âm lượng: <strong className="text-[#fde69a]">{Math.round(slotVol * 100)}%</strong>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(slotVol * 100)}
                      onChange={(e) => {
                        const nextVol = Number(e.target.value) / 100;
                        const next: CustomGiftSfxConfig = {
                          ...sfxDraft,
                          slotVolumes: {
                            ...(sfxDraft.slotVolumes ?? {}),
                            [slot.id]: nextVol,
                          },
                        };
                        setSfxDraft(next);
                        sceneSfx.configure(next, santaSpeechInput);
                      }}
                      onMouseUp={(e) => {
                        const nextVol = Number((e.target as HTMLInputElement).value) / 100;
                        void handleSaveSlotVolume(slot.id, nextVol);
                      }}
                      onTouchEnd={(e) => {
                        const nextVol = Number((e.target as HTMLInputElement).value) / 100;
                        void handleSaveSlotVolume(slot.id, nextVol);
                      }}
                      className="h-1.5 w-32 cursor-pointer accent-[#f7cb4f]"
                    />
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto]">
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={draftUrl}
                        onChange={(e) =>
                          setSfxUrlInputs((prev) => ({
                            ...prev,
                            [slot.id]: e.target.value,
                          }))
                        }
                        placeholder="Dán link âm thanh trực tiếp (https://...mp3)"
                        className="min-w-0 flex-1 rounded-lg border border-[#29457a] bg-[#061028] px-2.5 py-1.5 text-xs text-white placeholder:text-[#6079a8] focus:border-[#f7cb4f] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveSfxUrl(slot.id)}
                        className="shrink-0 rounded-lg bg-[#f2c144] px-3 py-1.5 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-50"
                      >
                        Lưu link
                      </button>
                    </div>

                    <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#345491] bg-[#112654] px-3 py-1.5 text-xs font-semibold text-[#e3eeff] hover:bg-[#1a3775]">
                      <Upload className="h-3.5 w-3.5 text-[#f7cb4f]" />
                      <span>{isBusy ? 'Đang tải...' : 'Tải file'}</span>
                      <input
                        type="file"
                        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.webm,.flac"
                        disabled={isBusy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) {
                            void handleUploadSfxFile(slot.id, file);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {savedUrl && (
                    <div className="mt-2 rounded-lg border border-[#203b6e] bg-[#050e24] p-2">
                      <audio controls src={savedUrl} className="h-8 w-full" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 5: SYSTEM BACKGROUND MUSIC */}
      {activeTab === 'music' && (
        <div data-testid="system-music-section" className="space-y-4">
          <section className="rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#f7cb4f]">
                  <Radio className="h-3.5 w-3.5" />
                  Nhạc nền đang đồng bộ toàn hệ thống
                </p>
                <h3 className="mt-0.5 text-base font-bold text-white">{activeTrackTitle}</h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTrack && (
                  <button
                    type="button"
                    onClick={() => void handleActivateTrack('')}
                    className="rounded-lg border border-[#32518c] bg-[#132954] px-3 py-1.5 text-xs font-semibold text-[#d6e5ff] hover:bg-[#1c3970]"
                  >
                    Tắt nhạc nền
                  </button>
                )}
                <button
                  type="button"
                  disabled={!activeTrack}
                  onClick={handleTogglePreview}
                  className="flex items-center gap-1.5 rounded-lg bg-[#b9232f] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#d12b38] disabled:opacity-45"
                >
                  {previewPlaying && activeTrack ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Dừng nghe thử
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Nghe thử
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-3.5">
              <label
                htmlFor="sys-music-volume"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#c5d7f5]"
              >
                <Volume2 className="h-4 w-4 text-[#f7cb4f]" />
                Âm lượng ({Math.round(config.volume * 100)}%)
              </label>
              <input
                id="sys-music-volume"
                type="range"
                min={0}
                max={100}
                value={Math.round(config.volume * 100)}
                onChange={(e) => {
                  const nextVol = Number(e.target.value) / 100;
                  setConfig((prev) => ({ ...prev, volume: nextVol }));
                }}
                onMouseUp={(e) => {
                  const nextVol = Number((e.target as HTMLInputElement).value) / 100;
                  void handleActivateTrack(config.activeTrackId, nextVol);
                }}
                onTouchEnd={(e) => {
                  const nextVol = Number((e.target as HTMLInputElement).value) / 100;
                  void handleActivateTrack(config.activeTrackId, nextVol);
                }}
                className="h-2 w-40 cursor-pointer accent-[#f7cb4f]"
              />
              <button
                type="button"
                onClick={() => void handleActivateTrack(config.activeTrackId, config.volume)}
                className="rounded-lg border border-[#2c4a82] bg-[#132954] px-2.5 py-1 text-xs font-semibold text-[#e6effc] hover:bg-[#1c3970]"
              >
                Lưu âm lượng
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h3 className="text-sm font-bold text-[#fff8e6]">
                Thêm nhạc nền hệ thống (tối đa {maxMbLabel}MB)
              </h3>
              <div className="flex rounded-lg border border-[#29457a] bg-[#07132e] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setUploadTab('file');
                    setActionError(null);
                  }}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    uploadTab === 'file' ? 'bg-[#f2c144] text-[#0c1d3d]' : 'text-[#b7ccf0]'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  Tải file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadTab('url');
                    setActionError(null);
                  }}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                    uploadTab === 'url' ? 'bg-[#f2c144] text-[#0c1d3d]' : 'text-[#b7ccf0]'
                  }`}
                >
                  <Link2 className="h-3 w-3" />
                  Dán link
                </button>
              </div>
            </div>

            <form onSubmit={handleUploadTrack} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {uploadTab === 'file' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.webm"
                    onChange={handleFileChange}
                    className="block w-full cursor-pointer rounded-lg border border-[#29457a] bg-[#07132e] px-2.5 py-1.5 text-xs text-[#d6e4fc] file:mr-2.5 file:rounded file:border-0 file:bg-[#f2c144] file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-[#0c1d3d]"
                  />
                  {selectedFile && (
                    <p className="mt-1 text-[11px] text-[#9fb7e0]">
                      Dung lượng: <strong>{formatBytes(selectedFile.size)}</strong>
                    </p>
                  )}
                </div>
              ) : (
                <input
                  type="url"
                  value={audioUrl}
                  onChange={(e) => setAudioUrl(e.target.value)}
                  placeholder="https://example.com/christmas-song.mp3"
                  className="w-full rounded-lg border border-[#29457a] bg-[#07132e] px-3 py-2 text-xs text-white placeholder:text-[#6a84b3] focus:border-[#f7cb4f] focus:outline-none"
                />
              )}

              <input
                type="text"
                value={trackTitle}
                onChange={(e) => setTrackTitle(e.target.value)}
                placeholder="Tên hiển thị của bản nhạc"
                className="w-full rounded-lg border border-[#29457a] bg-[#07132e] px-3 py-2 text-xs text-white placeholder:text-[#6a84b3] focus:border-[#f7cb4f] focus:outline-none"
              />

              {uploading && uploadTab === 'file' && (
                <div className="md:col-span-2">
                  <div className="mb-1 flex justify-between text-[11px] text-[#c5d7f5]">
                    <span>{uploadStageLabel}</span>
                    <span className="font-semibold text-[#f7cb4f]">{uploadPercent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#07132e]">
                    <div
                      className="h-full bg-[#f2c144] transition-all duration-200"
                      style={{ width: `${uploadPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#d8e6fc]">
                  <input
                    type="checkbox"
                    checked={autoActivate}
                    onChange={(e) => setAutoActivate(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#f7cb4f]"
                  />
                  Phát &amp; đồng bộ ngay sau khi thêm
                </label>

                <button
                  type="submit"
                  disabled={uploading}
                  className="flex items-center gap-1.5 rounded-lg bg-[#f2c144] px-4 py-2 text-xs font-bold text-[#0c1d3d] hover:bg-[#ffd15c] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? `Đang lưu (${uploadPercent}%)...` : 'Lưu & Đồng Bộ Ngay'}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-[#243f75] bg-[#0b1b3d]/90 p-4">
            <h3 className="mb-3 text-sm font-bold text-[#fff8e6]">
              Thư viện nhạc hệ thống ({config.tracks.length})
            </h3>
            {config.tracks.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#2b4980] bg-[#081533]/70 px-4 py-5 text-center text-xs text-[#9cb4de]">
                Chưa có bản nhạc nào trong thư viện.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {config.tracks.map((track) => {
                  const isActive = config.activeTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="flex flex-wrap items-center justify-between gap-2.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">{track.title}</p>
                        <p className="text-[11px] text-[#9cb4de]">
                          {track.mimeType} · {formatBytes(track.sizeBytes)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {track.url && (
                          <button
                            type="button"
                            onClick={() => {
                              if (navigator.clipboard?.writeText) {
                                void navigator.clipboard.writeText(track.url!).catch(() => {});
                              }
                              setCopiedTrackId(track.id);
                              window.setTimeout(() => {
                                setCopiedTrackId((prev) => (prev === track.id ? null : prev));
                              }, 2000);
                            }}
                            className="flex h-7 items-center gap-1 rounded-lg border border-[#2a477d] bg-[#102552] px-2 text-[11px] font-medium text-[#d7e5ff] hover:bg-[#193670]"
                          >
                            {copiedTrackId === track.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                Đã chép
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Link
                              </>
                            )}
                          </button>
                        )}
                        {isActive ? (
                          <span className="px-2 text-[11px] font-semibold text-emerald-300">
                            Đang phát
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleActivateTrack(track.id)}
                            className="rounded-lg bg-[#f2c144] px-2.5 py-1 text-[11px] font-bold text-[#0c1d3d] hover:bg-[#ffd15c]"
                          >
                            Chọn phát
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrack(track.id)}
                          aria-label={`Xóa bản nhạc ${track.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

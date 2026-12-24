import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Image as ImageIcon,
  Loader2,
  Music,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Settings2,
  Sliders,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_LETTER_DECOR,
  LIGHTING_PRESETS,
  type GreetingLetter,
  type LightingPresetId,
  type MemoryPhoto,
  type SnowMode,
} from '../utils/giftState';
import {
  buildShareableGiftUrl,
  createDefaultGiftConfig,
  encodePortableGiftHash,
  isSafeMediaUrl,
  type CustomGiftConfig,
} from '../utils/giftLinkConfig';
import { SANTA_DELIVERY_SPOTS } from '../utils/santaSkyFlight';
import { getMemoryArtworkDataUrl } from '../utils/proceduralArt';
import { saveAudioBlobToIdb, uploadGiftAudioWithLibrary } from '../utils/audioCloudUpload';
import { uploadGiftImageFile } from '../utils/imageUpload';
import {
  clearCreateDraftConfig,
  loadAudioLibrary,
  loadCreateDraftConfig,
  loadImageLibrary,
  saveCreateDraftConfig,
  type UploadedAudioItem,
  type UploadedImageItem,
} from '../utils/uploadLibrary';
import {
  CUSTOM_SFX_SLOTS,
  createDefaultSfxConfig,
  isSfxSlotEnabled,
  sceneSfx,
  type CustomGiftSfxConfig,
  type CustomSfxSlot,
} from '../utils/sceneSfx';
import type { SyncedMusicConfig } from '../utils/christmasAudio';
import {
  mountChristmasScene,
  type ChristmasSceneCallbacks,
  type ChristmasSceneController,
} from '../scene/buildChristmasScene';
import { GiftQrModal } from './GiftQrModal';
import { CreateSystemControlPanel } from './CreateSystemControlPanel';
import { DEFAULT_SYSTEM_TIMINGS, SYSTEM_TIMING_FIELDS } from '../utils/systemTimings';
import type { CustomGiftExperienceOverrides } from '../utils/giftLinkConfig';

interface CreateLinkPageProps {
  onOpenGiftLink: (giftId: string, portableHash?: string, phoneMode?: boolean) => void;
  onBackToDefaultGift: () => void;
}

type AdvancedTab = 'special' | 'scene' | 'timings' | 'sfx';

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

const ART_KEYS = [
  'lantern-street',
  'cozy-fireplace',
  'snowy-bridge',
  'christmas-market',
  'pine-cabin',
  'starry-wish',
];

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}


export function CreateLinkPage({ onOpenGiftLink, onBackToDefaultGift }: CreateLinkPageProps) {
  const [config, setConfig] = useState<CustomGiftConfig>(
    () => loadCreateDraftConfig(createDefaultGiftConfig()).config,
  );
  const [studioMode, setStudioMode] = useState<'link' | 'system'>('link');
  const [showLetterDetails, setShowLetterDetails] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedTab, setAdvancedTab] = useState<AdvancedTab>('special');

  // Available tracks stored on server (/api/music/config) + browser-remembered uploads
  const [systemTracks, setSystemTracks] = useState<SyncedMusicConfig['tracks']>([]);
  const [localAudioLibrary, setLocalAudioLibrary] = useState<UploadedAudioItem[]>(() =>
    loadAudioLibrary(),
  );
  const [recentImages, setRecentImages] = useState<UploadedImageItem[]>(() => loadImageLibrary());
  const [musicSourceMode, setMusicSourceMode] = useState<'none' | 'system' | 'custom-url' | 'uploaded'>(
    () => (config.music.url ? 'system' : 'none'),
  );
  const [uploadedTrackName, setUploadedTrackName] = useState<string>('');

  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [audioUploadPercent, setAudioUploadPercent] = useState<number>(0);
  const [sfxUploadingSlot, setSfxUploadingSlot] = useState<CustomSfxSlot | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [generatedGiftId, setGeneratedGiftId] = useState<string | null>(null);
  const [generatedPortableHash, setGeneratedPortableHash] = useState<string | null>(null);
  const [linkNeedsRegen, setLinkNeedsRegen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const lastGeneratedConfigRef = useRef<CustomGiftConfig | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [panelHidden, setPanelHidden] = useState(false);
  const [systemPreviewOverride, setSystemPreviewOverride] = useState<{
    lightingPreset?: LightingPresetId;
    snowMode?: SnowMode;
    memories?: MemoryPhoto[];
  } | null>(null);

  const backdropMountRef = useRef<HTMLDivElement | null>(null);
  const sceneControllerRef = useRef<ChristmasSceneController | null>(null);
  const noopCallbacksRef = useRef<ChristmasSceneCallbacks>({
    onSelectMemory: () => {},
    onSelectGift: () => {},
    onClickSnowman: () => {},
    onClickStar: () => {},
    onHoverHintChange: () => {},
    onSnowmanScreenPos: () => {},
    onSantaScreenPos: () => {},
    onWebGLUnavailable: () => {},
  });

  const quickPhotosInputRef = useRef<HTMLInputElement | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const advancedRef = useRef<HTMLDivElement | null>(null);

  // Mount the app's existing 3D Christmas world directly behind /create
  useEffect(() => {
    const el = backdropMountRef.current;
    if (!el) return;
    const ctrl = mountChristmasScene(
      el,
      config.memories,
      config.lightingPreset,
      config.snowMode,
      noopCallbacksRef,
      true,
      true,
    );
    sceneControllerRef.current = ctrl;
    return () => {
      ctrl.dispose();
      sceneControllerRef.current = null;
    };
    // Mount once; live updates sync via effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const nextLight =
      studioMode === 'system' && systemPreviewOverride?.lightingPreset
        ? systemPreviewOverride.lightingPreset
        : config.lightingPreset;
    sceneControllerRef.current?.setLightingPreset(nextLight);
  }, [config.lightingPreset, studioMode, systemPreviewOverride?.lightingPreset]);

  useEffect(() => {
    const nextSnow =
      studioMode === 'system' && systemPreviewOverride?.snowMode
        ? systemPreviewOverride.snowMode
        : config.snowMode;
    sceneControllerRef.current?.setSnowMode(nextSnow);
  }, [config.snowMode, studioMode, systemPreviewOverride?.snowMode]);

  useEffect(() => {
    const nextMems =
      studioMode === 'system' && systemPreviewOverride?.memories
        ? systemPreviewOverride.memories
        : config.memories;
    sceneControllerRef.current?.updateMemories(nextMems);
  }, [config.memories, studioMode, systemPreviewOverride?.memories]);

  // Sync interactive 3D viewing mode when user presses L to hide the creator panel
  useEffect(() => {
    sceneControllerRef.current?.setBackdropInteractive?.(panelHidden);
  }, [panelHidden]);

  // Press L (outside text fields & modals) to hide/show the creator panel and enjoy the full 3D Christmas world
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || qrModalOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setPanelHidden((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrModalOpen]);

  // Persist active draft (music, SFX, persistent Blob/server photo URLs, wishes) across reloads
  useEffect(() => {
    saveCreateDraftConfig(config);
    if (lastGeneratedConfigRef.current && lastGeneratedConfigRef.current !== config) {
      setLinkNeedsRegen(true);
    }
  }, [config]);

  useEffect(() => {
    let active = true;
    fetch('/api/music/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tracks?: SyncedMusicConfig['tracks']; activeTrackId?: string } | null) => {
        if (!active || !data?.tracks) return;
        setSystemTracks(data.tracks);
      })
      .catch(() => {
        // Ignore optional track list errors
      });
    return () => {
      active = false;
    };
  }, []);

  const [sharePhoneMode, setSharePhoneMode] = useState(false);

  const shareableUrl =
    generatedGiftId && typeof window !== 'undefined'
      ? buildShareableGiftUrl(
          window.location.origin,
          generatedGiftId,
          generatedPortableHash ?? undefined,
          sharePhoneMode,
        )
      : '';

  const mainLetter = config.letters[0];
  const currentSfx: CustomGiftSfxConfig = config.sfx ?? createDefaultSfxConfig();
  const giftExperience: CustomGiftExperienceOverrides = config.experience ?? {
    skipDeviceGate: false,
    skipIntroSplash: false,
    skipAwakening: false,
    autoRotate: true,
    santaEnabled: true,
    specialGiftIndex: 1,
    penguinThoughtText: 'Mở quà!',
    skyWritingLine1: 'Merry Christmas',
    skyWritingLine2: '25 Tháng 12 Năm 2026',
    decoyToastText:
      'Hộp quà này chưa có điều bất ngờ ❄️ Xem chú chim cánh cụt đang chỉ vào hộp quà đặc biệt kìa!',
    timings: { ...DEFAULT_SYSTEM_TIMINGS },
  };

  const updateExperience = (patch: Partial<CustomGiftExperienceOverrides>) => {
    setConfig((prev) => ({
      ...prev,
      experience: {
        ...giftExperience,
        ...(prev.experience ?? {}),
        ...patch,
      },
    }));
  };

  const updateLetter = (idx: number, patch: Partial<GreetingLetter>) => {
    setConfig((prev) => ({
      ...prev,
      letters: prev.letters.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const updateMemory = (idx: number, patch: Partial<MemoryPhoto>) => {
    setConfig((prev) => ({
      ...prev,
      memories: prev.memories.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const addMemoryCard = () => {
    setConfig((prev) => {
      if (prev.memories.length >= 12) return prev;
      const nextNum = prev.memories.length + 1;
      return {
        ...prev,
        memories: [
          ...prev.memories,
          {
            id: `mem-${Date.now()}-${nextNum}`,
            title: `Kỷ Niệm Giáng Sinh #${nextNum}`,
            date: '25/12/2025',
            location: 'Mùa lễ hội an lành',
            caption: 'Một khoảnh khắc đáng nhớ treo trên cây thông Noel 3D.',
            artKey: ART_KEYS[(nextNum - 1) % ART_KEYS.length],
          },
        ],
      };
    });
  };

  const removeMemoryCard = (idx: number) => {
    setConfig((prev) => {
      if (prev.memories.length <= 1) return prev;
      return {
        ...prev,
        memories: prev.memories.filter((_, i) => i !== idx),
      };
    });
  };

  const handleQuickPhotosUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 12);
    e.target.value = '';
    if (files.length === 0) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(`Đang tải ${files.length} ảnh kỷ niệm lên cây thông...`);

    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setBusyMessage(`Đang tải ảnh ${i + 1}/${files.length}...`);
        const url = await uploadGiftImageFile(files[i]);
        uploadedUrls.push(url);
      }

      setConfig((prev) => {
        const nextMemories = [...prev.memories];
        let cursor = 0;

        // First fill existing slots that don't have a custom photo yet
        for (let i = 0; i < nextMemories.length && cursor < uploadedUrls.length; i++) {
          if (!nextMemories[i].customImageUrl) {
            nextMemories[i] = { ...nextMemories[i], customImageUrl: uploadedUrls[cursor++] };
          }
        }
        // Then append remaining photos up to 12
        while (cursor < uploadedUrls.length && nextMemories.length < 12) {
          const num = nextMemories.length + 1;
          nextMemories.push({
            id: `mem-${Date.now()}-${num}`,
            title: `Kỷ Niệm Giáng Sinh #${num}`,
            date: '25/12/2025',
            location: 'Mùa lễ hội an lành',
            caption: 'Khoảnh khắc đáng nhớ treo trên cây thông Noel 3D.',
            artKey: ART_KEYS[(num - 1) % ART_KEYS.length],
            customImageUrl: uploadedUrls[cursor++],
          });
        }
        // If all 12 slots already had custom images, replace starting from index 0
        for (let i = 0; cursor < uploadedUrls.length && i < nextMemories.length; i++) {
          nextMemories[i] = { ...nextMemories[i], customImageUrl: uploadedUrls[cursor++] };
        }

        return {
          ...prev,
          portraitImageUrl: prev.portraitImageUrl || uploadedUrls[0],
          memories: nextMemories,
        };
      });

      setRecentImages(loadImageLibrary());
      setSuccessMsg(`Đã tải lên ${uploadedUrls.length} ảnh kỷ niệm treo cây thông 3D!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tải ảnh thất bại.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePortraitUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage('Đang tải ảnh màn hình khóa...');
    try {
      const url = await uploadGiftImageFile(file);
      setRecentImages(loadImageLibrary());
      setConfig((prev) => ({ ...prev, portraitImageUrl: url }));
      setSuccessMsg('Đã cập nhật ảnh khung gỗ màn hình khóa!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tải ảnh thất bại.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleMemoryImageUpload = async (idx: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyMessage(`Đang tải ảnh kỷ niệm #${idx + 1}...`);
    try {
      const url = await uploadGiftImageFile(file);
      setRecentImages(loadImageLibrary());
      updateMemory(idx, { customImageUrl: url });
      setSuccessMsg(`Đã cập nhật ảnh treo cây thông #${idx + 1}!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tải ảnh thất bại.');
    } finally {
      setBusyMessage(null);
    }
  };

  const reuseSavedImageUrl = (url: string) => {
    setConfig((prev) => {
      const nextMemories = [...prev.memories];
      const emptyIdx = nextMemories.findIndex((m) => !m.customImageUrl);
      if (emptyIdx >= 0) {
        nextMemories[emptyIdx] = { ...nextMemories[emptyIdx], customImageUrl: url };
      } else if (nextMemories.length < 12) {
        const num = nextMemories.length + 1;
        nextMemories.push({
          id: `mem-${Date.now()}-${num}`,
          title: `Kỷ Niệm Giáng Sinh #${num}`,
          date: '25/12/2025',
          location: 'Mùa lễ hội an lành',
          caption: 'Khoảnh khắc đáng nhớ treo trên cây thông Noel 3D.',
          artKey: ART_KEYS[(num - 1) % ART_KEYS.length],
          customImageUrl: url,
        });
      } else {
        nextMemories[0] = { ...nextMemories[0], customImageUrl: url };
      }
      return {
        ...prev,
        portraitImageUrl: prev.portraitImageUrl || url,
        memories: nextMemories,
      };
    });
    setSuccessMsg('Đã gắn lại ảnh đã lưu trên server (không cần tải lại)!');
  };

  const handleResetDraft = () => {
    clearCreateDraftConfig();
    setConfig(createDefaultGiftConfig());
    setMusicSourceMode('none');
    setUploadedTrackName('');
    lastGeneratedConfigRef.current = null;
    setGeneratedGiftId(null);
    setGeneratedPortableHash(null);
    setLinkNeedsRegen(false);
    setErrorMsg(null);
    setSuccessMsg('Đã đặt lại nội dung mặc định. Nhạc và ảnh đã tải vẫn được giữ sẵn trên server!');
  };

  const handleMusicSelectChange = (value: string) => {
    if (value === 'none') {
      setMusicSourceMode('none');
      setUploadedTrackName('');
      setConfig((prev) => ({
        ...prev,
        music: { ...prev.music, url: '', title: '' },
      }));
      return;
    }
    if (value === 'custom-url') {
      setMusicSourceMode('custom-url');
      return;
    }
    if (value.startsWith('sys:')) {
      const id = value.slice(4);
      const found = systemTracks.find((t) => t.id === id);
      if (found) {
        const trackUrl =
          found.url || `/api/music/files/${encodeURIComponent(found.filename)}`;
        setMusicSourceMode('system');
        setUploadedTrackName('');
        setConfig((prev) => ({
          ...prev,
          music: {
            ...prev.music,
            url: trackUrl,
            title: found.title,
          },
        }));
      }
      return;
    }
    if (value.startsWith('loc:')) {
      const url = value.slice(4);
      const found = localAudioLibrary.find((it) => it.url === url);
      if (found) {
        setMusicSourceMode('uploaded');
        setUploadedTrackName(found.title);
        setConfig((prev) => ({
          ...prev,
          music: {
            ...prev.music,
            url: found.url,
            title: found.title,
          },
        }));
      }
    }
  };

  const handleAudioFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setAudioUploadPercent(8);
    setBusyMessage(`Đang tải nhạc "${file.name}"...`);

    const cleanTitle =
      file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Nhạc Giáng sinh';

    try {
      const uploaded = await uploadGiftAudioWithLibrary(
        file,
        (pct) => setAudioUploadPercent(pct),
        {
          title: cleanTitle,
          registerInLibrary: true,
          serverTracks: systemTracks,
        },
      );

      setAudioUploadPercent(100);
      void saveAudioBlobToIdb(uploaded.url, file, file.name);
      if (uploaded.tracks) {
        setSystemTracks(uploaded.tracks);
      } else if (uploaded.track) {
        setSystemTracks((prev) => [
          uploaded.track!,
          ...prev.filter((t) => t.id !== uploaded.track!.id && t.url !== uploaded.track!.url),
        ]);
      }
      setLocalAudioLibrary(loadAudioLibrary());
      setMusicSourceMode('system');
      setUploadedTrackName(file.name);
      setConfig((prev) => ({
        ...prev,
        music: {
          ...prev.music,
          url: uploaded.url,
          title: uploaded.title || cleanTitle,
        },
      }));
      setSuccessMsg(
        uploaded.reused
          ? `Đã dùng lại bài "${uploaded.title || cleanTitle}" có sẵn trên server (không cần tải lại)!`
          : `Đã tải và lưu vĩnh viễn "${uploaded.title || cleanTitle}" trên server — lần sau chỉ cần chọn trong danh sách!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải file nhạc lên.');
    } finally {
      setBusyMessage(null);
      window.setTimeout(() => setAudioUploadPercent(0), 600);
    }
  };

  const updateSfx = (updater: (prev: CustomGiftSfxConfig) => CustomGiftSfxConfig) => {
    setConfig((prev) => ({
      ...prev,
      sfx: updater(prev.sfx ?? createDefaultSfxConfig()),
    }));
  };

  const handleSfxSlotFileUpload = async (
    slot: CustomSfxSlot,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSfxUploadingSlot(slot);
    setAudioUploadPercent(10);
    const meta = CUSTOM_SFX_SLOTS.find((item) => item.id === slot);
    setBusyMessage(`Đang tải âm thanh "${meta?.label ?? slot}"...`);

    try {
      void saveAudioBlobToIdb(`sfx:${slot}`, file, file.name);
      const uploaded = await uploadGiftAudioWithLibrary(
        file,
        (pct) => setAudioUploadPercent(pct),
        { registerInLibrary: false },
      );

      setAudioUploadPercent(100);
      void saveAudioBlobToIdb(uploaded.url, file, file.name);
      updateSfx((prev) => ({
        ...prev,
        customUrls: {
          ...prev.customUrls,
          [slot]: uploaded.url,
        },
      }));
      setSuccessMsg(
        uploaded.reused
          ? `Đã dùng lại âm thanh "${meta?.label ?? slot}" đã lưu sẵn!`
          : `Đã cập nhật và lưu âm thanh "${meta?.label ?? slot}"!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải file âm thanh hiệu ứng.');
    } finally {
      setSfxUploadingSlot(null);
      setBusyMessage(null);
      window.setTimeout(() => setAudioUploadPercent(0), 600);
    }
  };

  const handlePreviewSfxSlot = (slot: CustomSfxSlot) => {
    sceneSfx.configure({
      ...currentSfx,
      santaSpeechText: config.santaSpeechText,
    });
    sceneSfx.previewSlot(slot, config.santaSpeechText);
  };

  const handleGenerateLink = async (openQrAfter = false) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^[0-9]{4}$/.test(config.passcode)) {
      setErrorMsg('Mật mã mở quà phải gồm đúng 4 chữ số (0–9).');
      return;
    }

    const trimmedMusicUrl = config.music.url.trim();
    if (trimmedMusicUrl && !isSafeMediaUrl(trimmedMusicUrl, false)) {
      setErrorMsg('Link nhạc nền phải bắt đầu bằng https://... hoặc là file đã tải lên máy chủ.');
      return;
    }

    for (const slot of CUSTOM_SFX_SLOTS) {
      const sfxUrl = (currentSfx.customUrls?.[slot.id] ?? '').trim();
      if (sfxUrl && !isSafeMediaUrl(sfxUrl, false)) {
        setErrorMsg(`Link âm thanh "${slot.label}" không hợp lệ (phải là https://... hoặc file đã tải).`);
        return;
      }
    }

    setGenerating(true);
    try {
      const payload: CustomGiftConfig = {
        ...config,
        music: {
          ...config.music,
          url: trimmedMusicUrl,
        },
        letters: config.letters.map((l) => ({
          ...l,
          sender: l.sender.trim() || config.senderName.trim() || 'Lê Kim Lâm',
          recipient: l.recipient.trim() || config.recipientName.trim() || 'Bạn thân mến',
        })),
      };

      const bodyJson = JSON.stringify(payload);
      // Vercel rejects request bodies above ~4.5MB; inline (data URL) photos count toward this.
      if (bodyJson.length > 4_000_000) {
        setErrorMsg(
          'Tổng dung lượng ảnh đang nhúng trong link quá lớn. Hãy bớt vài ảnh kỷ niệm hoặc kết nối Cloudinary để lưu ảnh riêng.',
        );
        return;
      }

      const res = await fetch('/api/gifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bodyJson,
      });
      const data = (await res.json().catch(() => null)) as {
        id?: string;
        storage?: 'cloudinary' | 'vercel-blob' | 'local';
        error?: string;
      } | null;
      if (!res.ok || !data?.id) {
        setErrorMsg(data?.error || 'Không thể tạo link quà tặng. Vui lòng kiểm tra lại dữ liệu.');
        return;
      }
      const portableHash =
        data.storage === 'cloudinary' || data.storage === 'vercel-blob'
          ? null
          : await encodePortableGiftHash(payload).catch(() => null);
      lastGeneratedConfigRef.current = config;
      setGeneratedGiftId(data.id);
      setGeneratedPortableHash(portableHash);
      setLinkNeedsRegen(false);
      setCopiedLink(false);
      setSuccessMsg('Tạo link quà Giáng sinh 3D thành công! Sao chép hoặc tạo mã QR gửi ngay nhé.');
      if (openQrAfter) {
        setQrModalOpen(true);
      }
    } catch {
      setErrorMsg('Không thể kết nối tới máy chủ để lưu link quà tặng.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenQrClick = () => {
    if (generatedGiftId && shareableUrl && !linkNeedsRegen) {
      setQrModalOpen(true);
      return;
    }
    void handleGenerateLink(true);
  };

  const handleCopyShareUrl = async () => {
    if (!shareableUrl) return;
    try {
      await navigator.clipboard.writeText(shareableUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setErrorMsg('Trình duyệt không cho phép sao chép tự động — hãy chọn và copy đường link bên trên.');
    }
  };

  const customMemories = config.memories.filter((m) => Boolean(m.customImageUrl));
  const activeImageUrls = new Set(
    [config.portraitImageUrl, ...config.memories.map((m) => m.customImageUrl || '')].filter(Boolean),
  );
  const reusableImages = recentImages.filter((img) => !activeImageUrls.has(img.url));
  const customSfxCount = Object.values(currentSfx.customUrls ?? {}).filter((u) =>
    Boolean(u?.trim()),
  ).length;

  const serverDropdownTracks = systemTracks.map((t) => ({
    key: `sys:${t.id}`,
    url: t.url || `/api/music/files/${encodeURIComponent(t.filename)}`,
    title: t.title,
  }));
  const serverTrackUrlSet = new Set(serverDropdownTracks.map((t) => t.url));
  const localOnlyDropdownTracks = localAudioLibrary
    .filter((it) => !serverTrackUrlSet.has(it.url))
    .map((it) => ({
      key: `loc:${it.url}`,
      url: it.url,
      title: it.title,
    }));

  const matchedDropdownKey = config.music.url
    ? (serverDropdownTracks.find((t) => t.url === config.music.url)?.key ??
      localOnlyDropdownTracks.find((t) => t.url === config.music.url)?.key ??
      null)
    : null;

  const selectedSystemTrackId =
    musicSourceMode === 'custom-url'
      ? 'custom-url'
      : !config.music.url
        ? 'none'
        : matchedDropdownKey ?? 'custom-url';

  return (
    <div
      data-panel-hidden={panelHidden ? 'true' : 'false'}
      className="relative min-h-screen w-full overflow-x-hidden text-[#f2f6ff]"
    >
      {/* Reuse the app's existing full 3D Christmas World directly behind /create */}
      <div
        ref={backdropMountRef}
        data-testid="create-existing-3d-world"
        aria-hidden={!panelHidden}
        className={`fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#081229] ${
          panelHidden ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
        }`}
      />

      {/* Top-left floating back button + Top-right L shortcut toggle */}
      {!panelHidden ? (
        <>
          <div className="relative z-20 flex items-center justify-between gap-2 px-3 pt-3 sm:pointer-events-none sm:fixed sm:inset-x-4 sm:top-4 sm:p-0">
            <button
              type="button"
              onClick={onBackToDefaultGift}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0a1630]/82 px-3.5 py-1.5 text-xs font-semibold text-[#eef4ff] shadow-[0_8px_24px_rgba(2,8,24,0.45)] transition-colors hover:border-[#ffb3cb]/55 hover:bg-[#142952]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Trang chủ lkimlamdev</span>
            </button>

            <button
              type="button"
              onClick={() => setPanelHidden(true)}
              data-testid="toggle-create-panel-btn"
              title="Nhấn phím L để ẩn bảng tạo và ngắm thế giới 3D"
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0a1630]/82 px-3 py-1.5 text-xs font-semibold text-[#eef4ff] shadow-[0_8px_24px_rgba(2,8,24,0.45)] transition-colors hover:border-[#ffb3cb]/55 hover:bg-[#142952]"
            >
              <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#ff9ebb]" />
              <span className="whitespace-nowrap">Ẩn bảng (L)</span>
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setPanelHidden(false)}
          data-testid="restore-create-panel-btn"
          title="Nhấn phím L để hiện lại bảng tạo link"
          className="fixed right-4 bottom-4 z-30 inline-flex items-center gap-1.5 rounded-full border border-[#ffb3cb]/45 bg-[#0a1630]/88 px-3.5 py-2 text-xs font-semibold text-[#ffe3ed] shadow-[0_10px_28px_rgba(2,8,24,0.55)] transition-colors hover:bg-[#142952]"
        >
          <Eye className="h-3.5 w-3.5 shrink-0 text-[#ff9ebb]" />
          <span className="whitespace-nowrap">Hiện bảng tạo (L)</span>
        </button>
      )}

      {/* Compact Centered Creator Card sized to fit comfortably within a single screen */}
      {!panelHidden && (
        <main className="relative z-10 mx-auto flex min-h-screen w-full flex-col items-center justify-center px-3 py-2.5 sm:py-3">
          <section
            aria-labelledby="create-card-heading"
            data-testid="create-glass-card"
            className={`create-glass-scroll w-full rounded-[22px] border border-[#ffb6cf]/30 bg-[#081228]/78 p-3 shadow-[0_24px_70px_rgba(2,8,24,0.62)] transition-all duration-300 sm:p-4 ${
              studioMode === 'system'
                ? 'max-h-[90vh] max-w-[960px] overflow-y-auto'
                : showAdvanced
                  ? 'max-h-[90vh] max-w-[660px] overflow-y-auto'
                  : 'max-h-[94vh] max-w-[392px] overflow-y-auto'
            }`}
          >
            {/* Unified Top Switcher inside /create: Create Gift Link OR Full System Control */}
            <div className="mb-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/12 bg-[#061024]/90 p-1">
              <button
                type="button"
                onClick={() => setStudioMode('link')}
                data-testid="mode-create-link-btn"
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  studioMode === 'link'
                    ? 'bg-[#ffb3cb] text-[#2b0f1e] shadow'
                    : 'text-[#cde0ff] hover:bg-white/5'
                }`}
              >
                <Gift className="h-3.5 w-3.5 shrink-0" />
                <span>Tạo Link Quà (/g)</span>
              </button>
              <button
                type="button"
                onClick={() => setStudioMode('system')}
                data-testid="mode-system-control-btn"
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                  studioMode === 'system'
                    ? 'bg-[#f2c144] text-[#0c1d3d] shadow'
                    : 'text-[#cde0ff] hover:bg-white/5'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5 shrink-0" />
                <span>Quản Trị Hệ Thống</span>
              </button>
            </div>

            {studioMode === 'system' ? (
              <div className="space-y-2.5">
                <h1 id="create-card-heading" className="sr-only">
                  Quản Trị Toàn Bộ Hệ Thống Trang Chủ
                </h1>
                <CreateSystemControlPanel
                  onPreviewScene={(patch) =>
                    setSystemPreviewOverride((prev) => ({ ...(prev ?? {}), ...patch }))
                  }
                />
                <p className="text-center text-[10px] text-[#aebfdc]">
                  Nhấn <kbd className="font-bold text-[#f7cb4f]">L</kbd> để ẩn bảng &amp; ngắm cảnh 3D
                </p>
              </div>
            ) : (
              <>
            {/* Compact Rose-Pink Heading + Reset Draft Button */}
            <div className="relative mb-2 flex items-center justify-center">
              <h1
                id="create-card-heading"
                className="text-lg font-extrabold tracking-wide text-[#ff9ebb] sm:text-xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Nhập nội dung
              </h1>
              <button
                type="button"
                onClick={handleResetDraft}
                title="Đặt lại chữ & ảnh về mẫu mặc định (nhạc đã tải lên server vẫn được giữ nguyên)"
                className="absolute right-0 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0d1c3a]/85 px-2 py-1 text-[10px] font-semibold text-[#c7d5f0] hover:border-[#ffb3cb]/50 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Làm mới</span>
              </button>
            </div>

          {/* Inline Status / Upload Progress Banner */}
          {(errorMsg || successMsg || busyMessage) && (
            <div
              role="status"
              className={`mb-2.5 rounded-xl border px-3 py-2 text-[11px] font-medium leading-snug sm:text-xs ${
                errorMsg
                  ? 'border-rose-400/50 bg-rose-950/75 text-rose-100'
                  : busyMessage
                    ? 'border-amber-300/45 bg-amber-950/65 text-amber-100'
                    : 'border-emerald-400/45 bg-emerald-950/70 text-emerald-100'
              }`}
            >
              <div className="flex items-center gap-2">
                {busyMessage && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />}
                <span>{errorMsg || busyMessage || successMsg}</span>
              </div>
              {audioUploadPercent > 0 && (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-[#ff9ebb] transition-all duration-200"
                    style={{ width: `${audioUploadPercent}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Core Quick-Create Compact Vertical Flow */}
          <div className="space-y-2">
            {/* Block 1: Tiêu đề + Mật mã / Người gửi / Người nhận */}
            <div className="space-y-2 rounded-xl border border-white/12 bg-[#0d1c3a]/70 p-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-[#f4f7ff]">Tiêu đề</span>
                <input
                  type="text"
                  maxLength={80}
                  value={mainLetter?.title ?? ''}
                  onChange={(e) => updateLetter(0, { title: e.target.value })}
                  placeholder="Giáng sinh an lành gửi đến bạn"
                  className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-2.5 py-1.5 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-3 gap-1.5">
                <label className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-[#c8d6f0]">Mật mã</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={config.passcode}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        passcode: e.target.value.replace(/[^0-9]/g, '').slice(0, 4),
                      }))
                    }
                    placeholder="2512"
                    className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-1.5 py-1 text-center text-xs font-bold tracking-[0.2em] text-[#ffe08a] focus:border-[#ff9ebb] focus:outline-none"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-[#c8d6f0]">Người gửi</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={mainLetter?.sender ?? config.senderName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfig((prev) => ({
                        ...prev,
                        senderName: val,
                        letters: prev.letters.map((item, i) =>
                          i === 0 || item.sender === prev.senderName ? { ...item, sender: val } : item,
                        ),
                      }));
                    }}
                    placeholder="Lê Kim Lâm"
                    className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="text-[10px] font-semibold text-[#c8d6f0]">Người nhận</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={mainLetter?.recipient ?? config.recipientName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfig((prev) => ({
                        ...prev,
                        recipientName: val,
                        letters: prev.letters.map((item, i) =>
                          i === 0 || item.recipient === prev.recipientName
                            ? { ...item, recipient: val }
                            : item,
                        ),
                      }));
                    }}
                    placeholder="Bạn thân mến"
                    className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Block 2: Lời chúc with live counter & full card typography customization */}
            <div className="space-y-1.5 rounded-xl border border-white/12 bg-[#0d1c3a]/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="quick-wish-textarea" className="text-[11px] font-bold text-[#f4f7ff]">
                  Lời chúc (Bức thư tại hòm thư đỏ)
                </label>
                <span className="text-[10px] font-medium text-[#ffb3cb]">1 lá thư duy nhất</span>
              </div>
              <textarea
                id="quick-wish-textarea"
                rows={2}
                maxLength={800}
                value={mainLetter?.body ?? ''}
                onChange={(e) => updateLetter(0, { body: e.target.value })}
                placeholder="Viết lời chúc của bạn..."
                className="w-full resize-none rounded-lg border border-white/15 bg-[#081226]/90 px-2.5 py-1.5 text-xs leading-relaxed text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
              />
              <div className="flex items-center justify-between text-[10px] text-[#a9bce0] tabular-nums">
                <span>{(mainLetter?.body ?? '').length} / 800</span>
                <button
                  type="button"
                  onClick={() => setShowLetterDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-semibold text-[#ff9ebb] hover:text-[#ffd0df]"
                >
                  <span>
                    {showLetterDetails ? 'Thu gọn chi tiết thiệp' : 'Chỉnh toàn bộ chữ trên thiệp'}
                  </span>
                  {showLetterDetails ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              </div>

              {showLetterDetails && mainLetter && (
                <div className="mt-1.5 space-y-2 rounded-lg border border-white/10 bg-[#081226]/80 p-2.5">
                  <p className="text-[10px] font-semibold text-[#ffd6e4]">
                    Chỉnh toàn bộ chữ trang trái &amp; trang phải của thiệp (có thể xóa trống dòng phụ nếu không muốn hiện):
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-semibold text-[#c8d6f0]">
                        Lời mở đầu người nhận (trang trái &amp; bìa)
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={mainLetter.recipientPrefix ?? DEFAULT_LETTER_DECOR.recipientPrefix}
                        onChange={(e) => updateLetter(0, { recipientPrefix: e.target.value })}
                        placeholder={DEFAULT_LETTER_DECOR.recipientPrefix}
                        className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-semibold text-[#c8d6f0]">
                        Dòng trên tiêu đề (trang phải)
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        value={mainLetter.eyebrow ?? DEFAULT_LETTER_DECOR.eyebrow}
                        onChange={(e) => updateLetter(0, { eyebrow: e.target.value })}
                        placeholder={DEFAULT_LETTER_DECOR.eyebrow}
                        className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="block space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#c8d6f0]">
                      Mô tả nhỏ dưới lời chào (trang trái)
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      value={mainLetter.leftSubtitle ?? DEFAULT_LETTER_DECOR.leftSubtitle}
                      onChange={(e) => updateLetter(0, { leftSubtitle: e.target.value })}
                      placeholder={DEFAULT_LETTER_DECOR.leftSubtitle}
                      className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-semibold text-[#c8d6f0]">
                        Chân trang trái
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={mainLetter.leftFooterText ?? DEFAULT_LETTER_DECOR.leftFooterText}
                        onChange={(e) => updateLetter(0, { leftFooterText: e.target.value })}
                        placeholder={DEFAULT_LETTER_DECOR.leftFooterText}
                        className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-semibold text-[#c8d6f0]">
                        Ngày tháng trên thiệp
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={mainLetter.date}
                        onChange={(e) => updateLetter(0, { date: e.target.value })}
                        placeholder="25 Tháng 12"
                        className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                      />
                    </label>
                  </div>

                  <label className="block space-y-0.5">
                    <span className="text-[10px] font-semibold text-[#c8d6f0]">
                      Ghi chú trên chữ ký (trang phải)
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={mainLetter.signOffNote ?? DEFAULT_LETTER_DECOR.signOffNote}
                      onChange={(e) => updateLetter(0, { signOffNote: e.target.value })}
                      placeholder={DEFAULT_LETTER_DECOR.signOffNote}
                      className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2 py-1 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Block 3: Ảnh kỷ niệm (Upload ảnh) */}
            <div className="space-y-1.5 rounded-xl border border-white/12 bg-[#0d1c3a]/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#f4f7ff]">
                  Ảnh kỷ niệm treo cây (6 khung)
                </span>
                <span className="text-[10px] text-[#c7d5f0] tabular-nums">
                  {customMemories.length} riêng · {config.memories.length} khung
                </span>
              </div>

              <input
                ref={quickPhotosInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleQuickPhotosUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => quickPhotosInputRef.current?.click()}
                disabled={Boolean(busyMessage)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#ffb3cb] px-3 py-1.5 text-xs font-bold text-[#2b0f1e] shadow-[0_4px_14px_rgba(255,158,187,0.26)] transition-colors hover:bg-[#ff9bb9] disabled:opacity-60"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Upload ảnh</span>
              </button>

              {/* Thumbnail Strip Preview of Uploaded Photos */}
              {customMemories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                  {config.memories.map((mem, idx) =>
                    mem.customImageUrl ? (
                      <div
                        key={mem.id}
                        className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md border border-[#ffb3cb]/50 bg-[#081226]"
                      >
                        <img
                          src={mem.customImageUrl}
                          alt={mem.title}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => updateMemory(idx, { customImageUrl: undefined })}
                          aria-label={`Bỏ ảnh riêng #${idx + 1}`}
                          className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-[10px] text-white hover:bg-rose-600"
                        >
                          ×
                        </button>
                      </div>
                    ) : null,
                  )}
                </div>
              )}
              {/* Quickly Reuse Previously Uploaded Server Photos without Re-uploading */}
              {reusableImages.length > 0 && (
                <div className="space-y-1 pt-1">
                  <p className="text-[10px] font-medium text-[#b9c8e8]">
                    Ảnh đã tải lên trước đó (bấm để dùng ngay, không cần tải lại):
                  </p>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {reusableImages.slice(0, 12).map((img) => (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() => reuseSavedImageUrl(img.url)}
                        title={`Dùng lại ảnh: ${img.name}`}
                        className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-white/20 bg-[#081226] hover:border-[#ffb3cb]"
                      >
                        <img src={img.url} alt={img.name} className="h-full w-full object-cover opacity-85 group-hover:opacity-100" />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                          +
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Block 4: Nhạc nền (Select dropdown + Compact Dashed Rose Upload Zone) */}
            <div className="space-y-2 rounded-xl border border-white/12 bg-[#0d1c3a]/70 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="quick-music-select"
                  className="flex items-center gap-1.5 text-[11px] font-bold text-[#f4f7ff]"
                >
                  <Music className="h-3.5 w-3.5 text-[#ff9ebb]" />
                  <span>Nhạc nền</span>
                </label>
                {config.music.url && (
                  <button
                    type="button"
                    onClick={() => {
                      setMusicSourceMode('none');
                      setUploadedTrackName('');
                      setConfig((prev) => ({
                        ...prev,
                        music: { url: '', title: '', volume: prev.music.volume },
                      }));
                    }}
                    className="text-[10px] font-semibold text-rose-300 hover:text-rose-200"
                  >
                    Xóa nhạc
                  </button>
                )}
              </div>

              <select
                id="quick-music-select"
                value={selectedSystemTrackId}
                onChange={(e) => handleMusicSelectChange(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#081226]/95 px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
              >
                <option value="none">Chỉ hiệu ứng âm thanh (không nhạc nền)</option>
                {serverDropdownTracks.length > 0 && (
                  <optgroup label={`Nhạc đã lưu trên Server (${serverDropdownTracks.length})`}>
                    {serverDropdownTracks.map((track) => (
                      <option key={track.key} value={track.key}>
                        🎵 {track.title}
                      </option>
                    ))}
                  </optgroup>
                )}
                {localOnlyDropdownTracks.length > 0 && (
                  <optgroup label="Nhạc đã tải gần đây">
                    {localOnlyDropdownTracks.map((track) => (
                      <option key={track.key} value={track.key}>
                        🎵 {track.title}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="custom-url">Dán link nhạc HTTPS trực tiếp...</option>
              </select>

              {selectedSystemTrackId === 'custom-url' && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <input
                    type="url"
                    value={config.music.url}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        music: { ...prev.music, url: e.target.value },
                      }))
                    }
                    placeholder="https://...mp3"
                    className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-2.5 py-1.5 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={100}
                    value={config.music.title}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        music: { ...prev.music, title: e.target.value },
                      }))
                    }
                    placeholder="Tên bài hát"
                    className="w-full rounded-lg border border-white/15 bg-[#081226]/90 px-2.5 py-1.5 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                  />
                </div>
              )}

              {/* Compact Dashed Rose Upload Box */}
              <div className="space-y-1.5 rounded-lg border border-dashed border-[#ff9ebb]/55 bg-[#0a1630]/80 p-2.5 text-center">
                <p className="text-[11px] font-medium text-[#e6eefc]">
                  Hoặc tải nhạc mới từ máy (tự lưu luôn lên server cho các lần sau):
                </p>

                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  disabled={Boolean(busyMessage)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#ffb3cb] px-3 py-1.5 text-xs font-bold text-[#2b0f1e] transition-colors hover:bg-[#ff9bb9] disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  <span>Chọn file nhạc (.mp3, .m4a, .wav)</span>
                </button>

                <p className="text-[10px] text-[#b9c8e8]">
                  {uploadedTrackName
                    ? `Đã chọn: ${config.music.title || uploadedTrackName}`
                    : config.music.url
                      ? `Đang dùng: ${config.music.title || 'Link nhạc trực tiếp'}`
                      : 'Chưa chọn file từ thiết bị (dùng cài đặt ở trên).'}
                </p>

                {config.music.url && (
                  <div className="space-y-1.5 pt-1 text-left">
                    <audio controls src={config.music.url} className="h-8 w-full" />
                    <label className="flex items-center gap-2 text-[10px] text-[#c7d5f0]">
                      <span className="shrink-0">
                        Âm lượng ({Math.round(config.music.volume * 100)}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(config.music.volume * 100)}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            music: { ...prev.music, volume: Number(e.target.value) / 100 },
                          }))
                        }
                        className="w-full accent-[#ff9ebb]"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Expandable Advanced Studio Drawer (12 Gifts + 3D Scene + All 7 SFX Slots) */}
            <div ref={advancedRef} className="rounded-xl border border-white/12 bg-[#0d1c3a]/70">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                data-testid="toggle-advanced-studio"
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-bold text-[#ffd6e4] transition-colors hover:bg-white/5"
              >
                <span className="flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 shrink-0 text-[#ff9ebb]" />
                  <span>
                    Tùy chỉnh nâng cao (Quà đặc biệt, 3D, Thời gian &amp; {CUSTOM_SFX_SLOTS.length} SFX
                    {customSfxCount > 0 ? ` · ${customSfxCount} riêng` : ''})
                  </span>
                </span>
                {showAdvanced ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#ff9ebb]" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#ff9ebb]" />
                )}
              </button>

              {showAdvanced && (
                <div
                  data-testid="create-advanced-panel"
                  className="space-y-4 border-t border-white/10 p-4"
                >
                  {/* 4 Clean Segmented Tabs inside Advanced Drawer */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#071126] p-1 sm:grid-cols-4">
                    {(
                      [
                        { id: 'special', label: 'Quà & Chữ Trời', icon: Gift },
                        { id: 'scene', label: 'Không Gian 3D', icon: Sliders },
                        { id: 'timings', label: 'Thời Gian (11)', icon: Clock },
                        { id: 'sfx', label: 'Âm Thanh SFX', icon: Volume2 },
                      ] as const
                    ).map((tab) => {
                      const Icon = tab.icon;
                      const active = advancedTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setAdvancedTab(tab.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] font-bold transition-colors ${
                            active
                              ? 'bg-[#ffb3cb] text-[#2b0f1e]'
                              : 'text-[#cad8f5] hover:bg-white/5'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="whitespace-nowrap">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* ADVANCED TAB 1: SPECIAL GIFT BOX (1/10), SKY WRITING, PENGUIN & MAILBOX SEAL */}
                  {advancedTab === 'special' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <span className="block text-xs font-semibold text-[#ffd6e4]">
                          Chọn 1 Hộp Quà Đặc Biệt trong 10 hộp quanh cây (9 hộp còn lại là quà phụ):
                        </span>
                        <div className="grid grid-cols-5 gap-2">
                          {Array.from({ length: 10 }, (_, idx) => {
                            const spot = SANTA_DELIVERY_SPOTS[idx];
                            const active = giftExperience.specialGiftIndex === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => updateExperience({ specialGiftIndex: idx })}
                                className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-colors ${
                                  active
                                    ? 'border-[#ff9ebb] bg-[#21335c]'
                                    : 'border-white/12 bg-[#081226] hover:bg-[#112245]'
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className="relative flex h-6 w-6 items-center justify-center rounded-md"
                                  style={{
                                    backgroundColor: spot ? hexToCss(spot.boxColor) : '#c92232',
                                  }}
                                >
                                  <span
                                    className="absolute inset-y-0 w-1"
                                    style={{
                                      backgroundColor: spot ? hexToCss(spot.ribbonColor) : '#f6c954',
                                    }}
                                  />
                                  <span
                                    className="absolute inset-x-0 h-1"
                                    style={{
                                      backgroundColor: spot ? hexToCss(spot.ribbonColor) : '#f6c954',
                                    }}
                                  />
                                </span>
                                <span className="text-[11px] font-bold text-[#eef4ff]">
                                  Hộp #{idx + 1}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Chữ bong bóng chim cánh cụt chỉ quà
                          </span>
                          <input
                            type="text"
                            maxLength={24}
                            value={giftExperience.penguinThoughtText}
                            onChange={(e) =>
                              updateExperience({ penguinThoughtText: e.target.value })
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Dòng 1 chữ viết bầu trời
                          </span>
                          <input
                            type="text"
                            maxLength={60}
                            value={giftExperience.skyWritingLine1}
                            onChange={(e) =>
                              updateExperience({ skyWritingLine1: e.target.value })
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Dòng 2 chữ viết bầu trời (ngày tháng)
                          </span>
                          <input
                            type="text"
                            maxLength={60}
                            value={giftExperience.skyWritingLine2}
                            onChange={(e) =>
                              updateExperience({ skyWritingLine2: e.target.value })
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Ngày tháng hiển thị trên lá thư
                          </span>
                          <input
                            type="text"
                            maxLength={30}
                            value={mainLetter?.date ?? ''}
                            onChange={(e) => updateLetter(0, { date: e.target.value })}
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[#c8d6f0]">
                          Thông báo khi bấm vào 9 hộp quà phụ
                        </span>
                        <input
                          type="text"
                          maxLength={180}
                          value={giftExperience.decoyToastText}
                          onChange={(e) => updateExperience({ decoyToastText: e.target.value })}
                          className="w-full rounded-lg border border-white/15 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                        />
                      </label>

                      {mainLetter && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Màu dấu sáp lá thư hòm thư đỏ
                          </span>
                          <div className="grid grid-cols-4 gap-1.5">
                            {SEAL_OPTIONS.map((seal) => (
                              <button
                                key={seal.id}
                                type="button"
                                onClick={() => updateLetter(0, { sealColor: seal.id })}
                                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                                  mainLetter.sealColor === seal.id
                                    ? 'border-[#ff9ebb] bg-[#21335c] text-white'
                                    : 'border-white/12 bg-[#081226] text-[#bdd0f5]'
                                }`}
                              >
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: seal.dot }}
                                />
                                <span className="truncate">{seal.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ADVANCED TAB 3: ALL 11 TIMINGS FOR CUSTOM LINK */}
                  {advancedTab === 'timings' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#ffd6e4]">
                          Thời gian xuất hiện hiệu ứng ({SYSTEM_TIMING_FIELDS.length} mốc)
                        </span>
                        <button
                          type="button"
                          onClick={() => updateExperience({ timings: { ...DEFAULT_SYSTEM_TIMINGS } })}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#12244a] px-2.5 py-1 text-[11px] font-semibold text-[#e6eeff] hover:bg-[#1a3263]"
                        >
                          <RotateCcw className="h-3 w-3" /> Mặc định thời gian
                        </button>
                      </div>
                      <div className="create-glass-scroll max-h-72 space-y-2.5 overflow-y-auto pr-1">
                        {SYSTEM_TIMING_FIELDS.map((field) => {
                          const val = giftExperience.timings[field.key];
                          return (
                            <div
                              key={field.key}
                              className="rounded-xl border border-white/10 bg-[#081226]/90 p-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-[#eef4ff]">
                                  {field.label}
                                </span>
                                <span className="text-[11px] font-bold text-[#ffb3cb] tabular-nums">
                                  {val}s
                                </span>
                              </div>
                              <div className="mt-1.5 flex items-center gap-2">
                                <input
                                  type="range"
                                  min={field.min}
                                  max={field.max}
                                  step={field.step}
                                  value={val}
                                  onChange={(e) =>
                                    updateExperience({
                                      timings: {
                                        ...giftExperience.timings,
                                        [field.key]: Number(e.target.value),
                                      },
                                    })
                                  }
                                  className="h-1.5 flex-1 cursor-pointer accent-[#ff9ebb]"
                                />
                                <input
                                  type="number"
                                  min={field.min}
                                  max={field.max}
                                  step={field.step}
                                  value={val}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num)) return;
                                    updateExperience({
                                      timings: {
                                        ...giftExperience.timings,
                                        [field.key]: num,
                                      },
                                    });
                                  }}
                                  className="w-16 rounded-md border border-white/15 bg-[#0d1c3a] px-2 py-1 text-right text-[11px] font-bold text-white focus:border-[#ff9ebb] focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ADVANCED TAB 2: 3D SCENE, SANTA, SNOWMAN, PORTRAIT & PHOTO DETAILS */}
                  {advancedTab === 'scene' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Câu nói Ông già Noel
                          </span>
                          <input
                            type="text"
                            maxLength={110}
                            value={config.santaSpeechText}
                            onChange={(e) =>
                              setConfig((prev) => ({ ...prev, santaSpeechText: e.target.value }))
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-3 py-2 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Dòng chữ dưới cánh cửa cổ tích
                          </span>
                          <input
                            type="text"
                            maxLength={120}
                            value={config.introSubtitle}
                            onChange={(e) =>
                              setConfig((prev) => ({ ...prev, introSubtitle: e.target.value }))
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#081226] px-3 py-2 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Ánh sáng đêm Noel mặc định
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((presetId) => (
                              <button
                                key={presetId}
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({ ...prev, lightingPreset: presetId }))
                                }
                                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                                  config.lightingPreset === presetId
                                    ? 'border-[#ff9ebb] bg-[#21335c] text-[#ffd6e4]'
                                    : 'border-white/12 bg-[#081226] text-[#bdd0f5]'
                                }`}
                              >
                                {LIGHTING_PRESETS[presetId].label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-[#c8d6f0]">
                            Chế độ tuyết rơi mặc định
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {SNOW_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({ ...prev, snowMode: opt.id }))
                                }
                                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                                  config.snowMode === opt.id
                                    ? 'border-[#ff9ebb] bg-[#21335c] text-[#ffd6e4]'
                                    : 'border-white/12 bg-[#081226] text-[#bdd0f5]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Flow & 3D Toggles inside Scene Tab */}
                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/12 bg-[#081226]/90 p-3 sm:grid-cols-2">
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#dbe7ff]">
                          <input
                            type="checkbox"
                            checked={giftExperience.autoRotate}
                            onChange={(e) => updateExperience({ autoRotate: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-[#ff9ebb]"
                          />
                          Tự xoay camera 3D
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#dbe7ff]">
                          <input
                            type="checkbox"
                            checked={giftExperience.santaEnabled}
                            onChange={(e) => updateExperience({ santaEnabled: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-[#ff9ebb]"
                          />
                          Hiện Ông già Noel bay
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#dbe7ff]">
                          <input
                            type="checkbox"
                            checked={giftExperience.skipDeviceGate}
                            onChange={(e) => updateExperience({ skipDeviceGate: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-[#ff9ebb]"
                          />
                          Bỏ qua bảng hỏi Điện thoại / Laptop
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#dbe7ff]">
                          <input
                            type="checkbox"
                            checked={giftExperience.skipIntroSplash}
                            onChange={(e) => updateExperience({ skipIntroSplash: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-[#ff9ebb]"
                          />
                          Bỏ qua Intro cánh cửa cổ tích
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#dbe7ff] sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={giftExperience.skipAwakening}
                            onChange={(e) => updateExperience({ skipAwakening: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-[#ff9ebb]"
                          />
                          Bỏ qua hiệu ứng Awakening 12s (sáng sẵn cây thông)
                        </label>
                      </div>

                      {/* Lock Screen Portrait */}
                      <div className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#081226]/90 p-3">
                        <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-[#ffb3cb]/50 bg-[#0d1c3a]">
                          <img
                            src={
                              config.portraitImageUrl ||
                              getMemoryArtworkDataUrl('passcode-portrait', 120, 160)
                            }
                            alt="Ảnh màn hình khóa"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-xs font-bold text-[#ffd6e4]">
                            Ảnh khung gỗ màn hình khóa mật mã
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <input
                              ref={portraitInputRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              onChange={handlePortraitUpload}
                              className="hidden"
                            />
                            <button
                              type="button"
                              onClick={() => portraitInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#ffb3cb] px-2.5 py-1 text-[11px] font-bold text-[#2b0f1e]"
                            >
                              <Upload className="h-3 w-3" /> Đổi ảnh khóa
                            </button>
                            {config.portraitImageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfig((prev) => ({ ...prev, portraitImageUrl: '' }))
                                }
                                className="rounded-lg border border-white/15 bg-[#12244a] px-2.5 py-1 text-[11px] text-[#d6e2fc]"
                              >
                                Mặc định
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Detailed Photo List */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#ffd6e4]">
                            Chi tiết ảnh treo cây thông ({config.memories.length}/12)
                          </span>
                          {config.memories.length < 12 && (
                            <button
                              type="button"
                              onClick={addMemoryCard}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#12244a] px-2.5 py-1 text-[11px] font-semibold text-[#e6eeff]"
                            >
                              <Plus className="h-3 w-3" /> Thêm khung ảnh
                            </button>
                          )}
                        </div>
                        <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                          {config.memories.map((mem, idx) => (
                            <div
                              key={mem.id}
                              className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#081226]/90 p-2.5"
                            >
                              <img
                                src={
                                  mem.customImageUrl ||
                                  getMemoryArtworkDataUrl(mem.artKey, 100, 100)
                                }
                                alt={mem.title}
                                className="h-12 w-12 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0 flex-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={mem.title}
                                  onChange={(e) => updateMemory(idx, { title: e.target.value })}
                                  placeholder="Tiêu đề kỷ niệm"
                                  className="rounded-lg border border-white/12 bg-[#0d1c3a] px-2 py-1 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  maxLength={240}
                                  value={mem.caption}
                                  onChange={(e) => updateMemory(idx, { caption: e.target.value })}
                                  placeholder="Chú thích ảnh"
                                  className="rounded-lg border border-white/12 bg-[#0d1c3a] px-2 py-1 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                                />
                              </div>
                              <label className="cursor-pointer rounded-lg bg-[#1d3363] px-2 py-1 text-[11px] font-semibold text-[#ffd6e4] hover:bg-[#284685]">
                                Đổi
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,image/gif"
                                  onChange={(e) => void handleMemoryImageUpload(idx, e)}
                                  className="hidden"
                                />
                              </label>
                              {config.memories.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeMemoryCard(idx)}
                                  aria-label={`Xóa ảnh #${idx + 1}`}
                                  className="text-rose-300 hover:text-rose-200"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Snowman Greetings */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#c8d6f0]">
                            Lời chào người tuyết ({config.snowmanGreetings.length}/8)
                          </span>
                          {config.snowmanGreetings.length < 8 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfig((prev) => ({
                                  ...prev,
                                  snowmanGreetings: [
                                    ...prev.snowmanGreetings,
                                    'Chúc bạn Giáng sinh an lành!',
                                  ],
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#12244a] px-2 py-1 text-[11px] text-[#e6eeff]"
                            >
                              <Plus className="h-3 w-3" /> Thêm câu
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {config.snowmanGreetings.map((line, idx) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                maxLength={110}
                                value={line}
                                onChange={(e) =>
                                  setConfig((prev) => ({
                                    ...prev,
                                    snowmanGreetings: prev.snowmanGreetings.map((g, i) =>
                                      i === idx ? e.target.value : g,
                                    ),
                                  }))
                                }
                                className="flex-1 rounded-lg border border-white/12 bg-[#081226] px-2.5 py-1.5 text-xs text-white focus:border-[#ff9ebb] focus:outline-none"
                              />
                              {config.snowmanGreetings.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfig((prev) => ({
                                      ...prev,
                                      snowmanGreetings: prev.snowmanGreetings.filter(
                                        (_, i) => i !== idx,
                                      ),
                                    }))
                                  }
                                  aria-label={`Xóa lời chào ${idx + 1}`}
                                  className="rounded-lg border border-white/12 bg-[#12244a] p-1.5 text-rose-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ADVANCED TAB 3: ALL 7 INTERACTIVE SFX SLOTS */}
                  {advancedTab === 'sfx' && (
                    <div data-testid="create-sfx-section" className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#ffd6e4]">
                          Toàn bộ {CUSTOM_SFX_SLOTS.length} hiệu ứng âm thanh 3D
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => sceneSfx.stopActiveCustomAudio()}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#12244a] px-2 py-1 text-[11px] font-semibold text-[#e6eeff]"
                          >
                            <Square className="h-3 w-3" /> Dừng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfig((prev) => ({ ...prev, sfx: createDefaultSfxConfig() }));
                              setSuccessMsg('Đã đặt lại 7 hiệu ứng âm thanh về mặc định.');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#12244a] px-2 py-1 text-[11px] font-semibold text-[#ffd6e4]"
                          >
                            <RotateCcw className="h-3 w-3" /> Mặc định
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-white/12 bg-[#081226]/90 p-3 sm:grid-cols-3 sm:items-center">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#e6efff]">
                          <input
                            type="checkbox"
                            checked={currentSfx.enabled}
                            onChange={(e) =>
                              updateSfx((prev) => ({ ...prev, enabled: e.target.checked }))
                            }
                            className="h-4 w-4 accent-[#ff9ebb]"
                          />
                          Bật hiệu ứng SFX
                        </label>
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#e6efff]">
                          <input
                            type="checkbox"
                            checked={currentSfx.santaVoiceEnabled}
                            onChange={(e) =>
                              updateSfx((prev) => ({
                                ...prev,
                                santaVoiceEnabled: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 accent-[#ff9ebb]"
                          />
                          Giọng Ông già Noel
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#c5d7f7]">
                            Âm lượng tổng ({Math.round(currentSfx.volume * 100)}%)
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round(currentSfx.volume * 100)}
                            onChange={(e) =>
                              updateSfx((prev) => ({
                                ...prev,
                                volume: Number(e.target.value) / 100,
                              }))
                            }
                            className="w-full accent-[#ff9ebb]"
                          />
                        </label>
                      </div>

                      <div className="space-y-2.5">
                        {CUSTOM_SFX_SLOTS.map((slot, idx) => {
                          const slotUrl = currentSfx.customUrls?.[slot.id] ?? '';
                          const slotEnabled = isSfxSlotEnabled(currentSfx, slot.id);
                          const slotVol =
                            typeof currentSfx.slotVolumes?.[slot.id] === 'number'
                              ? currentSfx.slotVolumes[slot.id]!
                              : 1;
                          const isUploadingThis = sfxUploadingSlot === slot.id;

                          return (
                            <div
                              key={slot.id}
                              data-testid={`create-sfx-card-${slot.id}`}
                              className="space-y-2 rounded-xl border border-white/12 bg-[#081226]/90 p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-[#ffb3cb]">
                                      {idx + 1}. {slot.label}
                                    </span>
                                    <span className="text-[10px] text-[#9eb4de]">
                                      · {slotUrl ? 'Tùy chỉnh' : 'Mặc định'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#9eb4de]">{slot.description}</p>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-[#0f2042] px-2 py-1 text-[11px] text-[#e6eeff]">
                                    <input
                                      type="checkbox"
                                      checked={slotEnabled}
                                      onChange={(e) =>
                                        updateSfx((prev) => ({
                                          ...prev,
                                          slotEnabled: {
                                            ...(prev.slotEnabled ?? {}),
                                            [slot.id]: e.target.checked,
                                          },
                                        }))
                                      }
                                      className="h-3.5 w-3.5 accent-[#ff9ebb]"
                                    />
                                    Bật
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewSfxSlot(slot.id)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#1d366b] px-2.5 py-1 text-[11px] font-bold text-[#ffd6e4] hover:bg-[#27498f]"
                                  >
                                    <Play className="h-3 w-3" /> Nghe thử
                                  </button>
                                  {slotUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSfx((prev) => {
                                          const nextUrls = { ...(prev.customUrls ?? {}) };
                                          delete nextUrls[slot.id];
                                          return { ...prev, customUrls: nextUrls };
                                        })
                                      }
                                      className="rounded-lg border border-white/15 bg-[#12244a] px-2 py-1 text-[11px] text-rose-300"
                                    >
                                      Mặc định
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_130px] sm:items-center">
                                <input
                                  type="url"
                                  value={slotUrl}
                                  onChange={(e) =>
                                    updateSfx((prev) => ({
                                      ...prev,
                                      customUrls: {
                                        ...(prev.customUrls ?? {}),
                                        [slot.id]: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="Dán link HTTPS (.mp3, .wav, .m4a) hoặc tải file"
                                  className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2.5 py-1.5 text-xs text-white placeholder:text-[#7e93bd] focus:border-[#ff9ebb] focus:outline-none"
                                />

                                <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#ffb3cb] px-2.5 py-1.5 text-xs font-bold text-[#2b0f1e] hover:bg-[#ff9bb9]">
                                  {isUploadingThis ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="h-3.5 w-3.5" />
                                  )}
                                  <span>{isUploadingThis ? 'Đang tải' : 'Tải file'}</span>
                                  <input
                                    type="file"
                                    accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                                    disabled={Boolean(busyMessage)}
                                    onChange={(e) => void handleSfxSlotFileUpload(slot.id, e)}
                                    className="hidden"
                                  />
                                </label>

                                <label className="flex items-center gap-1.5 text-[11px] text-[#c7d5f0] tabular-nums">
                                  <span className="w-9 text-right">{Math.round(slotVol * 100)}%</span>
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={Math.round(slotVol * 100)}
                                    onChange={(e) =>
                                      updateSfx((prev) => ({
                                        ...prev,
                                        slotVolumes: {
                                          ...(prev.slotVolumes ?? {}),
                                          [slot.id]: Number(e.target.value) / 100,
                                        },
                                      }))
                                    }
                                    className="w-full accent-[#ff9ebb]"
                                  />
                                </label>
                              </div>

                              {slotUrl && <audio controls src={slotUrl} className="h-8 w-full" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary CTA: Compact Full-width Pastel Rose "TẠO LINK" Button */}
            <button
              type="button"
              onClick={() => void handleGenerateLink(false)}
              disabled={generating || Boolean(busyMessage)}
              data-testid="create-submit-btn"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#ffb3cb] px-4 py-2.5 text-xs font-extrabold tracking-wider text-[#2b0f1e] shadow-[0_8px_22px_rgba(255,158,187,0.3)] transition-colors hover:bg-[#ff9ab9] disabled:opacity-60"
            >
              {generating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{generatedGiftId ? 'CẬP NHẬT LINK QUÀ' : 'TẠO LINK'}</span>
            </button>

            {/* Generated Link Box (Shown immediately upon creating) */}
            {generatedGiftId && shareableUrl && (
              <div
                data-testid="generated-link-box"
                className="space-y-2 rounded-xl border border-[#ffb3cb]/55 bg-[#08132b]/95 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-[#ffb3cb]">
                    Link quà Giáng sinh 3D đã sẵn sàng:
                  </p>
                  <button
                    type="button"
                    onClick={() => setSharePhoneMode((prev) => !prev)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      sharePhoneMode
                        ? 'border-[#ffb3cb] bg-[#ffb3cb]/20 text-[#ffe0ea]'
                        : 'border-white/20 bg-white/5 text-[#b9c8e8] hover:border-white/40'
                    }`}
                  >
                    {sharePhoneMode ? '📱 Chế độ điện thoại (/phone)' : '💻 Chế độ chuẩn (/g)'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={shareableUrl}
                  aria-label="Đường dẫn link quà tặng đã tạo"
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-lg border border-white/15 bg-[#0d1c3a] px-2.5 py-1.5 text-[11px] text-white focus:border-[#ff9ebb] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyShareUrl}
                    className="flex items-center justify-center gap-1 rounded-lg bg-[#ffb3cb] px-2.5 py-1.5 text-[11px] font-bold text-[#2b0f1e] hover:bg-[#ff9bb9]"
                  >
                    {copiedLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedLink ? 'Đã sao chép!' : 'Sao chép link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenGiftLink(
                        generatedGiftId,
                        generatedPortableHash ?? undefined,
                        sharePhoneMode,
                      )
                    }
                    className="flex items-center justify-center gap-1 rounded-lg border border-[#ffb3cb]/45 bg-[#152852] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1e376e]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Mở xem quà</span>
                  </button>
                </div>
                {linkNeedsRegen && (
                  <p className="text-[10px] font-medium text-amber-300">
                    Bạn vừa thay đổi nội dung — bấm &ldquo;CẬP NHẬT LINK QUÀ&rdquo; để tạo link mới nhất.
                  </p>
                )}
              </div>
            )}

            {/* Compact Bottom Utility Row */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAdvanced(true);
                    setAdvancedTab('special');
                    window.setTimeout(() => {
                      advancedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 60);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#ffb3cb] px-4 py-1.5 text-[11px] font-bold text-[#2b0f1e] shadow-[0_4px_14px_rgba(255,158,187,0.25)] transition-colors hover:bg-[#ff9ab9]"
                >
                  <Gift className="h-3 w-3" />
                  <span>Quà &amp; Chữ Trời</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenQrClick}
                  disabled={generating || Boolean(busyMessage)}
                  data-testid="create-qr-btn"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#ffb3cb] px-4 py-1.5 text-[11px] font-bold text-[#2b0f1e] shadow-[0_4px_14px_rgba(255,158,187,0.25)] transition-colors hover:bg-[#ff9ab9] disabled:opacity-60"
                >
                  <QrCode className="h-3 w-3" />
                  <span>Tạo QR</span>
                </button>
              </div>

              <p className="text-center text-[10px] text-[#aebfdc]">
                @2025 lkimlamdev · Nhấn <kbd className="font-bold text-[#ffd6e4]">L</kbd> để ẩn bảng
              </p>
            </div>
          </div>
              </>
            )}
        </section>
      </main>
      )}

      {/* Real Scannable QR Code Modal */}
      <GiftQrModal
        open={qrModalOpen}
        shareableUrl={shareableUrl}
        passcode={config.passcode}
        onClose={() => setQrModalOpen(false)}
        onOpenGift={() => {
          if (generatedGiftId) {
            setQrModalOpen(false);
            onOpenGiftLink(
              generatedGiftId,
              generatedPortableHash ?? undefined,
              sharePhoneMode,
            );
          }
        }}
      />
    </div>
  );
}

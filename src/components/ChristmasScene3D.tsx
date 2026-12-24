import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Images,
  Lock,
  Mail,
  RotateCcw,
  RotateCw,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  mountChristmasScene,
  type ChristmasSceneCallbacks,
  type ChristmasSceneController,
} from '../scene/buildChristmasScene';
import {
  LIGHTING_PRESETS,
  nextLightingPreset,
  nextSnowmanGreetingIndex,
  nextSnowMode,
  resolveSceneShortcut,
  SCENE_SHORTCUTS,
  SNOWMAN_GREETINGS,
  type LightingPresetId,
  type MemoryPhoto,
  type SnowMode,
} from '../utils/giftState';
import { SANTA_SPEECH_TEXT } from '../utils/sceneSfx';

interface ChristmasScene3DProps {
  memories: MemoryPhoto[];
  letterCount: number;
  audioPlaying: boolean;
  santaEnabled: boolean;
  hasOpenModal: boolean;
  initialLightingPreset?: LightingPresetId;
  initialSnowMode?: SnowMode;
  snowmanGreetings?: readonly string[];
  santaSpeechText?: string;
  phoneMode?: boolean;
  onToggleAudio: () => void;
  onOpenLetters: (letterIndex?: number, originX?: number, originY?: number) => void;
  onToggleLetters: () => void;
  onOpenAlbum: (memoryId?: string | null) => void;
  onToggleAlbum: () => void;
  onCloseModals: () => void;
  onReturnToLock: () => void;
}

const SNOW_LABELS: Record<SnowMode, string> = {
  gentle: 'Tuyết nhẹ',
  blizzard: 'Tuyết dày',
  off: 'Tắt tuyết',
};

export function ChristmasScene3D({
  memories,
  letterCount,
  audioPlaying,
  santaEnabled,
  hasOpenModal,
  initialLightingPreset = 'warm-eve',
  initialSnowMode = 'gentle',
  snowmanGreetings = SNOWMAN_GREETINGS,
  santaSpeechText = SANTA_SPEECH_TEXT,
  phoneMode = false,
  onToggleAudio,
  onOpenLetters,
  onToggleLetters,
  onOpenAlbum,
  onToggleAlbum,
  onCloseModals,
  onReturnToLock,
}: ChristmasScene3DProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ChristmasSceneController | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const santaBubbleRef = useRef<HTMLDivElement | null>(null);

  const [lightingPreset, setLightingPreset] = useState<LightingPresetId>(initialLightingPreset);
  const [snowMode, setSnowMode] = useState<SnowMode>(initialSnowMode);
  const [autoRotate, setAutoRotate] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [hoverHint, setHoverHint] = useState<string | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [specialBannerOpen, setSpecialBannerOpen] = useState(false);
  const [sceneToast, setSceneToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string) => {
    setSceneToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setSceneToast(null);
      toastTimerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const activeGreetings = snowmanGreetings.length > 0 ? snowmanGreetings : SNOWMAN_GREETINGS;

  const callbacksRef = useRef<ChristmasSceneCallbacks>({
    onSelectMemory: () => {},
    onSelectGift: () => {},
    onClickSnowman: () => {},
    onClickStar: () => {},
    onHoverHintChange: () => {},
    onSnowmanScreenPos: () => {},
    onSantaScreenPos: () => {},
  });

  // Always keep latest callbacks without remounting WebGL
  callbacksRef.current = {
    onSelectMemory: (memoryId: string) => onOpenAlbum(memoryId),
    onSelectGift: (letterIndex: number, originX?: number, originY?: number) =>
      onOpenLetters(letterIndex, originX, originY),
    onSelectMailbox: (originX?: number, originY?: number) =>
      onOpenLetters(0, originX, originY),
    onOpenSpecialGift: () => {
      setSceneToast(null);
      setSpecialBannerOpen(true);
    },
    onSelectDecoyGift: () =>
      showToast('Hộp quà này chỉ có bông tuyết nhỏ ❄️ Hãy tìm 1 phần quà đặc biệt quanh gốc cây nhé!'),
    onClickScrollBanner: () =>
      showToast('Trong số những hộp quà quanh cây có 1 phần quà đặc biệt ✨'),
    onClickSnowman: () => {
      setBubbleVisible(true);
      setGreetingIndex((prev) => nextSnowmanGreetingIndex(prev));
    },
    onClickStar: () => {
      setLightingPreset((prev) => nextLightingPreset(prev));
    },
    onHoverHintChange: (hint: string | null) => setHoverHint(hint),
    onSnowmanScreenPos: (x: number, y: number, visible: boolean) => {
      const el = bubbleRef.current;
      if (!el) return;
      if (!visible) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
    },
    onSantaScreenPos: (x: number, y: number, visible: boolean) => {
      const el = santaBubbleRef.current;
      if (!el) return;
      if (!visible) {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
    },
    onWebGLUnavailable: (unavailable: boolean) => setWebglUnavailable(unavailable),
  };

  // Mount Three.js scene ONCE
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const controller = mountChristmasScene(
      mountEl,
      memories,
      lightingPreset,
      snowMode,
      callbacksRef,
      santaEnabled,
    );
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
    // Intentionally empty: WebGLRenderer and scene mount once for stability
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push Santa enabled state imperatively so Santa's 2-second delay starts ONLY after starlight intro completes
  useEffect(() => {
    controllerRef.current?.setSantaEnabled(santaEnabled);
  }, [santaEnabled]);

  // Push lighting updates imperatively
  useEffect(() => {
    controllerRef.current?.setLightingPreset(lightingPreset);
  }, [lightingPreset]);

  // Push snow mode updates imperatively
  useEffect(() => {
    controllerRef.current?.setSnowMode(snowMode);
  }, [snowMode]);

  // Push auto-rotate toggle imperatively
  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  // Update hanging 3D Polaroids when user adds a new memory
  const memoriesInitRef = useRef(true);
  useEffect(() => {
    if (memoriesInitRef.current) {
      memoriesInitRef.current = false;
      return;
    }
    controllerRef.current?.updateMemories(memories);
  }, [memories]);

  // Keyboard shortcuts: L hides/shows ALL controls completely; T/A/D/S/R/C/M/G/K control scene features
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;

      const action = resolveSceneShortcut(e.key, hasOpenModal);
      if (!action) return;

      switch (action) {
        case 'toggle-controls':
          setControlsVisible((prev) => !prev);
          break;
        case 'toggle-letters':
          onToggleLetters();
          break;
        case 'toggle-album':
          onToggleAlbum();
          break;
        case 'cycle-lighting':
          controllerRef.current?.triggerStarBurst();
          setLightingPreset((prev) => nextLightingPreset(prev));
          break;
        case 'cycle-snow':
          setSnowMode((prev) => nextSnowMode(prev));
          break;
        case 'toggle-rotate':
          setAutoRotate((prev) => !prev);
          break;
        case 'reset-camera':
          controllerRef.current?.resetCamera();
          break;
        case 'toggle-audio':
          onToggleAudio();
          break;
        case 'cycle-snowman':
          setBubbleVisible(true);
          controllerRef.current?.triggerSnowmanWave();
          setGreetingIndex((prev) => nextSnowmanGreetingIndex(prev));
          break;
        case 'return-lock':
          onReturnToLock();
          break;
        case 'close-modal':
          onCloseModals();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasOpenModal, onCloseModals, onReturnToLock, onToggleAlbum, onToggleAudio, onToggleLetters]);

  const currentGreeting = activeGreetings[greetingIndex % activeGreetings.length];

  return (
    <div
      className={`relative w-full overflow-hidden bg-black select-none ${
        phoneMode ? 'h-full' : 'h-screen'
      }`}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        data-testid="christmas-canvas"
        className="absolute inset-0 h-full w-full"
      />

      {/* 3D WebGL required notice (strictly 3D only, never falls back to a flat 2D scene) */}
      {webglUnavailable && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#06122d]/92 px-4 text-center">
          <div className="max-w-md space-y-4 rounded-2xl border border-[#2d4f8f] bg-[#0a1c42] p-6 text-[#eef4ff] shadow-2xl">
            <h2
              className="text-xl font-bold text-[#f9d15c]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Trình duyệt đang tạm tắt đồ họa 3D (WebGL)
            </h2>
            <p className="text-sm leading-relaxed text-[#c4d6f5]">
              Cảnh cây thông Giáng sinh 3D cần bật Tăng tốc phần cứng (WebGL). Vui lòng tải lại trang hoặc mở trong trình duyệt hỗ trợ WebGL 3D.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#c42030] px-5 py-2.5 text-sm font-bold text-white shadow-md hover:bg-[#dc2638]"
            >
              <RotateCcw className="h-4 w-4" />
              Thử tải lại cảnh 3D
            </button>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Audio + Lock controls (completely hidden when user presses L; hidden by default in /phone) */}
      {controlsVisible && (
        <div
          className={`pointer-events-none fixed z-20 flex items-center gap-2 ${
            phoneMode
              ? 'top-[max(0.65rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))]'
              : 'top-4 left-4 gap-2.5'
          }`}
        >
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioPlaying ? 'Tắt nhạc Giáng sinh (M)' : 'Bật nhạc Giáng sinh (M)'}
            title="Nhạc Giáng sinh (Phím M)"
            className="pointer-events-auto flex h-10 items-center gap-1.5 rounded-full border border-[#2c4b85] bg-[#0a1c42]/92 px-3 text-xs font-semibold text-[#eef4ff] shadow-md transition-colors hover:bg-[#132c61] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7cb4f]"
          >
            {audioPlaying ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="text-[11px] font-medium text-[#9cb7e6]">{SCENE_SHORTCUTS['toggle-audio']}</span>
          </button>

          <button
            type="button"
            onClick={onReturnToLock}
            aria-label="Quay lại màn hình khóa quà (K)"
            title="Khóa quà (Phím K)"
            className="pointer-events-auto flex h-10 items-center gap-1.5 rounded-full border border-[#2c4b85] bg-[#0a1c42]/92 px-3.5 text-xs font-semibold whitespace-nowrap text-[#dce8ff] shadow-md transition-colors hover:bg-[#132c61] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7cb4f]"
          >
            <Lock className="h-3.5 w-3.5 text-[#f7cb4f]" />
            Khóa quà
            <span className="ml-0.5 text-[11px] font-medium text-[#9cb7e6]">{SCENE_SHORTCUTS['return-lock']}</span>
          </button>
        </div>
      )}

      {/* Subtle hover hint tooltip near top center */}
      {controlsVisible && hoverHint && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed top-5 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-[#3a5c99] bg-[#0a1c42]/94 px-4 py-1.5 text-xs font-medium text-[#fff5d6] shadow-lg"
        >
          {hoverHint}
        </div>
      )}

      {/* Non-blocking status toast for decoy gifts / scroll banner */}
      {sceneToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-1/2 z-20 max-w-[90vw] -translate-x-1/2 rounded-2xl border border-[#f7cb4f]/70 bg-[#0a1c42]/92 px-4 py-2 text-center text-xs font-semibold text-[#fff5d6] shadow-[0_10px_28px_rgba(3,10,28,0.58)] backdrop-blur-md sm:text-sm"
        >
          {sceneToast}
        </div>
      )}

      {/* Custom handcrafted "25 Tháng 12 Năm 2026 - Merry Christmas" celebration banner */}
      {specialBannerOpen && (
        <div
          role="region"
          aria-label="Lời chúc Giáng sinh đặc biệt 25 tháng 12 năm 2026"
          className={`pointer-events-none fixed left-1/2 z-20 w-[min(92vw,540px)] -translate-x-1/2 ${
            phoneMode ? 'top-2' : 'top-4 sm:top-6'
          }`}
        >
          <div className="pointer-events-auto relative overflow-hidden rounded-3xl border-2 border-[#f7cb4f]/85 bg-gradient-to-b from-[#7a1220]/90 via-[#4e0c18]/88 to-[#121e42]/90 px-5 py-3.5 text-center shadow-[0_18px_50px_rgba(0,0,0,0.65),0_0_40px_rgba(247,203,79,0.28)] backdrop-blur-md sm:px-7 sm:py-4">
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold tracking-[0.26em] text-[#ffd978] uppercase sm:text-xs">
              <span>✦</span>
              <span>25 Tháng 12 Năm 2026</span>
              <span>✦</span>
            </div>
            <h2
              className="mt-1 bg-gradient-to-r from-[#fff6cf] via-[#ffd35c] to-[#fff6cf] bg-clip-text text-2xl font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,211,92,0.4)] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Merry Christmas!
            </h2>
            <p className="mt-1 text-xs font-medium text-[#ffe9c8] sm:text-sm">
              Đêm Giáng sinh rực rỡ pháo hoa &amp; vũ điệu chim cánh cụt dành riêng cho bạn 🐧🎆
            </p>
            <div className="mt-2.5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => controllerRef.current?.replayCelebration?.()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#f7cb4f]/70 bg-[#b9232f] px-3.5 py-1 text-xs font-bold text-[#fff8e6] shadow-md transition-transform hover:scale-105 hover:bg-[#d12b38] active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#ffd978]" />
                Bắn lại pháo hoa
              </button>
              <button
                type="button"
                onClick={() => setSpecialBannerOpen(false)}
                className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-[#eef4ff] transition-colors hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
                Thu gọn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Santa Claus Flying Speech Bubble */}
      <div
        ref={santaBubbleRef}
        data-testid="santa-speech-bubble"
        aria-live="polite"
        className="pointer-events-none fixed top-0 left-0 z-20 transition-opacity duration-300 will-change-transform"
        style={{
          opacity: 0,
          transform: 'translate3d(30vw, 18vh, 0) translate(-50%, -100%)',
        }}
      >
        <div className="relative rounded-2xl border-2 border-[#f7cb4f] bg-gradient-to-b from-[#b91c2b] to-[#8a1220] px-5 py-2 text-[#fff8e6] shadow-[0_10px_28px_rgba(4,12,32,0.52)]">
          <p
            className="text-center text-sm font-bold italic leading-snug tracking-wide whitespace-nowrap text-[#fff7e2] sm:text-base"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {santaSpeechText}
          </p>
          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#f7cb4f] bg-[#8f1321]"
          />
        </div>
      </div>

      {/* Snowman Floating Speech Bubble matching Reference Image 1 */}
      {bubbleVisible && (
        <div
          ref={bubbleRef}
          className="fixed top-0 left-0 z-20 will-change-transform"
          style={{
            opacity: 0,
            transform: 'translate3d(70vw, 48vh, 0) translate(-50%, -100%)',
          }}
        >
          <div className="relative flex items-center gap-2 rounded-2xl border border-[#8cc2f5] bg-gradient-to-b from-[#d8eeff] to-[#b3dbfb] px-4 py-2.5 text-[#0e2a4d] shadow-[0_8px_24px_rgba(6,20,50,0.35)]">
            <button
              type="button"
              onClick={() => {
                controllerRef.current?.triggerSnowmanWave();
                setGreetingIndex((prev) => nextSnowmanGreetingIndex(prev));
              }}
              title="Đổi lời chào người tuyết (Phím G)"
              className="max-w-[230px] text-left text-sm font-semibold italic leading-snug text-[#0e2a4d] hover:text-[#081a33]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {currentGreeting}
            </button>

            <button
              type="button"
              onClick={() => setBubbleVisible(false)}
              aria-label="Đóng lời chào người tuyết"
              className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full border border-[#a5cef2] bg-white text-[#1e3a5f] shadow-sm transition-colors hover:bg-[#edf6ff]"
            >
              <X className="h-3 w-3" />
            </button>

            {/* Speech bubble triangle tail */}
            <span
              aria-hidden="true"
              className="absolute -bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-r border-b border-[#8cc2f5] bg-[#b5dcfb]"
            />
          </div>
        </div>
      )}

      {/* Unified Bottom Control Dock — completely hidden when pressing L */}
      {controlsVisible && (
        <div
          data-testid="scene-controls-dock"
          className={`pointer-events-none fixed left-1/2 z-20 flex w-max max-w-[96vw] -translate-x-1/2 flex-col items-center ${
            phoneMode ? 'bottom-[max(0.5rem,env(safe-area-inset-bottom))]' : 'bottom-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setControlsVisible(false)}
            aria-label="Ẩn hoàn toàn nút điều khiển (Phím L)"
            className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-xl rounded-b-md border border-[#2c4b85] bg-[#0a1c42]/94 px-3.5 py-1 text-xs font-semibold whitespace-nowrap text-[#d7e5ff] shadow-md transition-colors hover:bg-[#132c61] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7cb4f]"
          >
            <ChevronDown className="h-3.5 w-3.5 text-[#f7cb4f]" />
            {phoneMode ? 'Ẩn điều khiển' : `Ẩn hoàn toàn (${SCENE_SHORTCUTS['toggle-controls']})`}
          </button>

          <nav
            aria-label="Bảng điều khiển cây thông Noel 3D"
            className={`pointer-events-auto flex items-center gap-2 rounded-2xl border border-[#2c4b85] bg-[#09193c]/94 shadow-[0_14px_38px_rgba(2,8,24,0.55)] ${
              phoneMode
                ? 'max-w-[94vw] flex-nowrap justify-start overflow-x-auto px-2.5 py-1.5'
                : 'flex-wrap justify-center px-3 py-2.5 lg:flex-nowrap'
            }`}
          >
            {/* Primary Gift Actions: Letters & Memory Album */}
            <button
              type="button"
              onClick={() => onOpenLetters(0)}
              title="Mở thư chúc mừng (Phím T)"
              className="flex items-center gap-2 rounded-xl bg-[#b9232f] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white shadow-sm transition-colors hover:bg-[#d12b38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f7cb4f] sm:text-sm"
            >
              <Mail className="h-4 w-4 shrink-0" />
              Thư Hòm Thư ({letterCount})
              <span className="text-[11px] font-medium text-white/75">{SCENE_SHORTCUTS['toggle-letters']}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAlbum(null)}
              title="Mở album ảnh kỷ niệm (Phím A)"
              className="flex items-center gap-2 rounded-xl bg-[#f2c144] px-3.5 py-2 text-xs font-bold whitespace-nowrap text-[#0d1f42] shadow-sm transition-colors hover:bg-[#ffd15c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-sm"
            >
              <Images className="h-4 w-4 shrink-0" />
              Album Kỷ Niệm ({memories.length})
              <span className="text-[11px] font-semibold text-[#0d1f42]/70">{SCENE_SHORTCUTS['toggle-album']}</span>
            </button>

            <span aria-hidden="true" className="hidden h-6 w-px bg-[#264278] sm:inline-block" />

            {/* 3D Scene Atmosphere Controls */}
            <button
              type="button"
              onClick={() => {
                controllerRef.current?.triggerStarBurst();
                setLightingPreset((prev) => nextLightingPreset(prev));
              }}
              title="Đổi ánh sáng đêm Noel (Phím D)"
              className="flex items-center gap-1.5 rounded-xl border border-[#2a477d] bg-[#102552] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#e3eeff] transition-colors hover:bg-[#193670]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#f7cb4f]" />
              {LIGHTING_PRESETS[lightingPreset].label}
              <span className="text-[11px] text-[#8fadde]">{SCENE_SHORTCUTS['cycle-lighting']}</span>
            </button>

            <button
              type="button"
              onClick={() => setSnowMode((prev) => nextSnowMode(prev))}
              title="Đổi chế độ tuyết rơi (Phím S)"
              className="flex items-center gap-1.5 rounded-xl border border-[#2a477d] bg-[#102552] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#e3eeff] transition-colors hover:bg-[#193670]"
            >
              <Snowflake className="h-3.5 w-3.5 text-[#93d0ff]" />
              {SNOW_LABELS[snowMode]}
              <span className="text-[11px] text-[#8fadde]">{SCENE_SHORTCUTS['cycle-snow']}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              aria-pressed={autoRotate}
              title="Bật hoặc tắt xoay 360° (Phím R)"
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                autoRotate
                  ? 'border-[#4a74bd] bg-[#1a3a75] text-white'
                  : 'border-[#2a477d] bg-[#102552] text-[#a9c1e8] hover:bg-[#193670]'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              Xoay 360°
              <span className="text-[11px] text-[#a9c4ef]">{SCENE_SHORTCUTS['toggle-rotate']}</span>
            </button>

            <button
              type="button"
              onClick={() => controllerRef.current?.resetCamera()}
              aria-label="Đặt lại góc nhìn ban đầu (C)"
              title="Đặt lại góc nhìn (Phím C)"
              className="flex items-center gap-1.5 rounded-xl border border-[#2a477d] bg-[#102552] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#e3eeff] transition-colors hover:bg-[#193670]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Góc nhìn
              <span className="text-[11px] text-[#8fadde]">{SCENE_SHORTCUTS['reset-camera']}</span>
            </button>
          </nav>
        </div>
      )}
    </div>
  );
}

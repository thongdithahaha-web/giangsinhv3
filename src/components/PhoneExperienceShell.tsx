import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, RotateCw, Smartphone, Sparkles } from 'lucide-react';
import { sceneSfx } from '../utils/sceneSfx';

interface PhoneExperienceShellProps {
  children: ReactNode;
  skipLaunchGate?: boolean;
}

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'portrait' | 'natural') => Promise<void>;
};

function isDocumentFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

function readIsPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  const orientType = window.screen?.orientation?.type;
  if (orientType && orientType.startsWith('portrait')) {
    return window.innerWidth < 1024;
  }
  if (orientType && orientType.startsWith('landscape')) {
    return false;
  }
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(orientation: portrait)');
    if (mq.matches && window.innerWidth < 1024) return true;
  }
  return window.innerHeight > window.innerWidth && window.innerWidth < 1024;
}

export async function requestPhoneFullscreenLandscape(): Promise<{
  fullscreen: boolean;
  locked: boolean;
}> {
  let fullscreen = isDocumentFullscreen();
  let locked = false;

  try {
    const el = document.documentElement as FullscreenEl;
    if (!fullscreen) {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        fullscreen = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        fullscreen = true;
      } else if (typeof el.mozRequestFullScreen === 'function') {
        await el.mozRequestFullScreen();
        fullscreen = true;
      } else if (typeof el.msRequestFullscreen === 'function') {
        await el.msRequestFullscreen();
        fullscreen = true;
      }
    }
  } catch {
    fullscreen = isDocumentFullscreen();
  }

  try {
    const orient = window.screen?.orientation as LockableOrientation | undefined;
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape');
      locked = true;
    }
  } catch {
    // iOS Safari & desktop browsers may deny programmatic lock; CSS/overlay guides user smoothly
  }

  return { fullscreen, locked };
}

export async function exitPhoneFullscreen(): Promise<void> {
  try {
    const doc = document as FullscreenDoc;
    if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export function PhoneExperienceShell({ children, skipLaunchGate = false }: PhoneExperienceShellProps) {
  const [entered, setEntered] = useState(skipLaunchGate);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isDocumentFullscreen());
  const [isPortrait, setIsPortrait] = useState<boolean>(() => readIsPortrait());
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number } | null>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : null,
  );
  const [dismissPortraitOverlay, setDismissPortraitOverlay] = useState(false);
  const [hintNote, setHintNote] = useState<string | null>(null);

  useEffect(() => {
    const syncViewport = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
      const portrait = readIsPortrait();
      setIsPortrait(portrait);
      if (!portrait) {
        setDismissPortraitOverlay(false);
      }
      setIsFullscreen(isDocumentFullscreen());
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.screen?.orientation?.addEventListener?.('change', syncViewport);
    document.addEventListener('fullscreenchange', syncViewport);
    document.addEventListener('webkitfullscreenchange', syncViewport as EventListener);

    // Best-effort auto-request on mount (browsers may still require a tap gesture)
    void requestPhoneFullscreenLandscape().then(({ fullscreen }) => {
      if (fullscreen) {
        setIsFullscreen(true);
      }
    });

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.screen?.orientation?.removeEventListener?.('change', syncViewport);
      document.removeEventListener('fullscreenchange', syncViewport);
      document.removeEventListener('webkitfullscreenchange', syncViewport as EventListener);
    };
  }, []);

  const handleEnterFullscreenLandscape = useCallback(async () => {
    sceneSfx.setMuted(false);
    sceneSfx.unlock();
    const { fullscreen, locked } = await requestPhoneFullscreenLandscape();
    setIsFullscreen(fullscreen);
    if (!locked && readIsPortrait()) {
      setHintNote(
        'Trình duyệt không hỗ trợ tự khóa xoay ngang (ví dụ iOS). Hãy tắt Khóa hướng dọc và xoay ngang điện thoại nhé.',
      );
    } else {
      setHintNote(null);
    }
    setEntered(true);
  }, []);

  const handleSkipGate = useCallback(() => {
    sceneSfx.setMuted(false);
    sceneSfx.unlock();
    setEntered(true);
    setDismissPortraitOverlay(true);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (isDocumentFullscreen()) {
      await exitPhoneFullscreen();
      setIsFullscreen(false);
      return;
    }
    const { fullscreen } = await requestPhoneFullscreenLandscape();
    setIsFullscreen(fullscreen);
  }, []);

  const showRotateReminder = entered && isPortrait && !dismissPortraitOverlay;

  return (
    <div
      data-phone-mode="true"
      data-phone-orientation={isPortrait ? 'portrait' : 'landscape'}
      className="phone-mode-root fixed top-0 left-0 overflow-hidden bg-black select-none"
      style={
        viewportSize
          ? { width: `${viewportSize.width}px`, height: `${viewportSize.height}px` }
          : { width: '100vw', height: '100dvh' }
      }
    >
      {/* Main gift app rendered at full landscape clarity */}
      <div className="h-full w-full">{children}</div>

      {/* Subtle floating fullscreen toggle icon in /phone mode after entering */}
      {entered && !showRotateReminder && (
        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Bật toàn màn hình ngang'}
          title={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình ngang'}
          data-testid="phone-fullscreen-toggle"
          className="fixed top-[max(0.65rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-[65] flex h-8 w-8 items-center justify-center rounded-full border border-[#f7cb4f]/35 bg-[#081532]/60 text-[#ffe89e] shadow-md backdrop-blur-sm transition-colors hover:bg-[#102657] active:scale-95"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5 shrink-0" />
          )}
        </button>
      )}

      {/* First-visit Fullscreen & Landscape Entry Gate for /phone */}
      {!entered && (
        <div
          data-testid="phone-launch-gate"
          role="dialog"
          aria-modal="true"
          aria-labelledby="phone-gate-title"
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-y-auto px-5 py-6 text-center text-[#f4f8ff]"
          style={{
            background:
              'radial-gradient(circle at 50% 30%, #16326d 0%, #091738 56%, #030816 100%)',
          }}
        >
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-[26px] border border-[#f7cb4f]/35 bg-[#091839]/90 px-6 py-6 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
            {/* Animated Phone Rotate Icon */}
            <div className="relative flex h-20 w-24 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full opacity-55"
                style={{
                  background:
                    'radial-gradient(circle, rgba(247,203,79,0.45) 0%, rgba(247,203,79,0) 70%)',
                }}
              />
              <Smartphone
                aria-hidden="true"
                className="phone-rotate-icon h-14 w-14 text-[#fde68a] drop-shadow-[0_0_16px_rgba(247,203,79,0.55)]"
                strokeWidth={1.6}
              />
              <RotateCw
                aria-hidden="true"
                className="absolute top-1 right-1 h-5 w-5 text-[#93c5fd]"
              />
            </div>

            <div className="space-y-1.5">
              <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-[0.22em] text-[#fde047] uppercase">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Chế độ Điện Thoại
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </p>
              <h1
                id="phone-gate-title"
                className="text-2xl font-bold leading-tight text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Toàn màn hình &amp; Xoay ngang
              </h1>
              <p className="text-xs leading-relaxed text-[#c6d6f5]">
                Xoay ngang điện thoại để ngắm cây thông Giáng sinh 3D, ông già Noel, 12 hộp quà và thiệp chúc mừng to, rõ và đẹp như trên máy tính.
              </p>
            </div>

            {hintNote && (
              <p className="rounded-xl border border-amber-300/35 bg-amber-950/60 px-3 py-2 text-[11px] text-amber-100">
                {hintNote}
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleEnterFullscreenLandscape()}
              data-testid="phone-enter-btn"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#ffd966] to-[#e9a922] px-5 py-3.5 text-sm font-extrabold text-[#12203f] shadow-[0_10px_28px_rgba(245,185,45,0.4)] transition-transform hover:brightness-105 active:scale-[0.98]"
            >
              <Maximize2 className="h-4 w-4 shrink-0" />
              <span>Vào toàn màn hình ngang</span>
            </button>

            <button
              type="button"
              onClick={handleSkipGate}
              data-testid="phone-skip-btn"
              className="text-xs font-medium text-[#a9bfe8] underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              Tiếp tục xem bình thường
            </button>
          </div>
        </div>
      )}

      {/* Ongoing Rotate Reminder if user rotates phone back to portrait */}
      {showRotateReminder && (
        <div
          data-testid="phone-rotate-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Gợi ý xoay ngang màn hình"
          className="fixed inset-0 z-[75] flex flex-col items-center justify-center bg-[#040c21]/92 px-6 text-center text-[#f4f8ff]"
        >
          <div className="flex max-w-xs flex-col items-center gap-4 rounded-3xl border border-[#f7cb4f]/40 bg-[#0a1a3d] p-6 shadow-2xl">
            <Smartphone
              aria-hidden="true"
              className="phone-rotate-icon h-14 w-14 text-[#fde68a]"
              strokeWidth={1.6}
            />
            <div className="space-y-1.5">
              <h2
                className="text-xl font-bold text-[#fde68a]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Hãy xoay ngang điện thoại
              </h2>
              <p className="text-xs leading-relaxed text-[#c6d6f5]">
                Góc nhìn ngang giúp cảnh 3D và hiệu ứng mở quà hiển thị rộng rãi, sắc nét như trên máy tính.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => void requestPhoneFullscreenLandscape()}
                className="w-full rounded-xl bg-[#f4c443] px-4 py-2.5 text-xs font-bold text-[#102042] hover:bg-[#ffd259]"
              >
                Xoay ngang &amp; Toàn màn hình
              </button>
              <button
                type="button"
                onClick={() => setDismissPortraitOverlay(true)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-[#cbd9f5] hover:bg-white/10"
              >
                Vẫn xem dọc
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

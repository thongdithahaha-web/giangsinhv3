import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_LETTERS,
  resolveInitialStage,
  type AppStage,
  type MemoryPhoto,
} from './utils/giftState';
import {
  buildShareableGiftUrl,
  createDefaultGiftConfig,
  decodePortableGiftHash,
  resolveAppRoute,
  resolveIsPhoneMode,
  type AppRouteMode,
  type CustomGiftConfig,
} from './utils/giftLinkConfig';
import { christmasMusicBox, type SyncedMusicConfig } from './utils/christmasAudio';
import { sceneSfx } from './utils/sceneSfx';
import { PasscodeScreen } from './components/PasscodeScreen';
import { IntroSplash } from './components/IntroSplash';
import { ChristmasScene3D } from './components/ChristmasScene3D';
import { LetterModal } from './components/LetterModal';
import { AlbumModal } from './components/AlbumModal';
import { CreateLinkPage } from './components/CreateLinkPage';
import { StarlightAwakeningOverlay } from './components/StarlightAwakeningOverlay';
import { FairyLightReveal } from './components/FairyLightReveal';
import { SkyHandwritingCelebration } from './components/SkyHandwritingCelebration';
import { PhoneExperienceShell, requestPhoneFullscreenLandscape } from './components/PhoneExperienceShell';
import { DeviceChoiceGate } from './components/DeviceChoiceGate';
import {
  createDefaultSystemExperienceConfig,
  sanitizeSystemExperienceConfig,
  type SystemExperienceConfig,
} from './utils/systemExperience';

const DEVICE_CHOICE_STORAGE_KEY = 'christmas_device_mode_v1';

function readStoredDeviceChoice(): 'phone' | 'desktop' | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(DEVICE_CHOICE_STORAGE_KEY);
    return val === 'phone' || val === 'desktop' ? val : null;
  } catch {
    return null;
  }
}

function readCurrentRoute(): AppRouteMode {
  if (typeof window === 'undefined') return { kind: 'gift', giftId: null };
  return resolveAppRoute(window.location.pathname, window.location.search);
}

function readCurrentPhoneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return resolveIsPhoneMode(window.location.pathname, window.location.search);
}

function readOptionalAwakeningScrub(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('awakeningTime');
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function App() {
  const [route, setRoute] = useState<AppRouteMode>(() => readCurrentRoute());
  const [phoneMode, setPhoneMode] = useState<boolean>(() => {
    if (readCurrentPhoneMode()) return true;
    const stored = readStoredDeviceChoice();
    if (stored === 'phone') return true;
    if (stored === 'desktop') return false;
    return false;
  });
  const [devicePromptOpen, setDevicePromptOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const initialRoute = readCurrentRoute();
    if (initialRoute.kind !== 'gift') return false;
    if (readCurrentPhoneMode()) return false;
    if (readOptionalAwakeningScrub() !== null) return false;
    return readStoredDeviceChoice() === null;
  });
  const [skipPhoneLaunchGate, setSkipPhoneLaunchGate] = useState<boolean>(
    () => readCurrentPhoneMode() || readStoredDeviceChoice() === 'phone',
  );
  const [stage, setStage] = useState<AppStage>(() =>
    resolveInitialStage(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const [awakeningScrub] = useState<number | null>(() => readOptionalAwakeningScrub());
  const [awakeningActive, setAwakeningActive] = useState<boolean>(
    () => readOptionalAwakeningScrub() !== null,
  );
  const [audioPlaying, setAudioPlaying] = useState(false);

  const [customGift, setCustomGift] = useState<CustomGiftConfig | null>(null);
  const [giftLoading, setGiftLoading] = useState<boolean>(
    () => route.kind === 'gift' && route.giftId !== null,
  );
  const [giftNotFound, setGiftNotFound] = useState(false);

  const [visitorMemories, setVisitorMemories] = useState<MemoryPhoto[]>([]);
  const [letterModalIndex, setLetterModalIndex] = useState<number | null>(null);
  const [letterFromGiftReveal, setLetterFromGiftReveal] = useState(false);
  const [fairyReveal, setFairyReveal] = useState<{
    kind: 'mailbox' | 'special-gift';
    letterIndex: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [specialWritingKey, setSpecialWritingKey] = useState(0);
  const [specialWritingVisible, setSpecialWritingVisible] = useState(false);
  const [guideTrigger, setGuideTrigger] = useState(0);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [albumInitialMemoryId, setAlbumInitialMemoryId] = useState<string | null>(null);

  const [systemSfxConfig, setSystemSfxConfig] = useState<SyncedMusicConfig['sfx']>(undefined);
  const [systemExperience, setSystemExperience] = useState<SystemExperienceConfig>(() =>
    christmasMusicBox.getConfig().experience
      ? sanitizeSystemExperienceConfig(christmasMusicBox.getConfig().experience)
      : createDefaultSystemExperienceConfig(),
  );

  const effectiveExperience: SystemExperienceConfig = customGift
    ? sanitizeSystemExperienceConfig({
        ...createDefaultSystemExperienceConfig(),
        ...(customGift.experience ?? {}),
        passcode: customGift.passcode,
        portraitImageUrl: customGift.portraitImageUrl,
        introSubtitle: customGift.introSubtitle,
        lightingPreset: customGift.lightingPreset,
        snowMode: customGift.snowMode,
        snowmanGreetings: customGift.snowmanGreetings,
        letter: customGift.letters[0] ?? INITIAL_LETTERS[0],
        memories: customGift.memories,
      })
    : systemExperience;

  const activeConfig = customGift ?? createDefaultGiftConfig();
  const letters = customGift ? customGift.letters : [systemExperience.letter];
  const mailboxLetters = [letters[0] ?? INITIAL_LETTERS[0]];
  const memories = customGift ? customGift.memories : [...visitorMemories, ...systemExperience.memories];

  // Sync admin-configured 7 SFX slots, Santa speech & full experience config live
  useEffect(() => {
    const unsub = christmasMusicBox.subscribeConfig((cfg) => {
      setSystemSfxConfig((prev) =>
        JSON.stringify(prev ?? null) === JSON.stringify(cfg.sfx ?? null) ? prev : cfg.sfx,
      );
      if (cfg.experience) {
        const nextExp = sanitizeSystemExperienceConfig(cfg.experience);
        setSystemExperience((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextExp) ? prev : nextExp,
        );
      }
    });
    return unsub;
  }, []);

  const effectiveSantaSpeechText =
    customGift?.santaSpeechText ||
    systemSfxConfig?.santaSpeechText?.trim() ||
    activeConfig.santaSpeechText;

  useEffect(() => {
    const effectiveSfx = customGift?.sfx ?? systemSfxConfig;
    sceneSfx.configure(effectiveSfx, effectiveSantaSpeechText);
  }, [customGift, systemSfxConfig, effectiveSantaSpeechText]);

  // Auto-duck background music smoothly when reading letters, viewing album, or during intro/celebration events
  useEffect(() => {
    if (route.kind !== 'gift') {
      christmasMusicBox.setDuckReason('modal', null);
      christmasMusicBox.setDuckReason('event', null);
      return;
    }
    const hasModalOpen = letterModalIndex !== null || albumOpen;
    const hasEventActive =
      stage === 'intro' || awakeningActive || fairyReveal !== null || specialWritingVisible;
    christmasMusicBox.setDuckReason('modal', hasModalOpen ? 0.25 : null);
    christmasMusicBox.setDuckReason('event', hasEventActive ? 0.2 : null);
  }, [
    route.kind,
    stage,
    letterModalIndex,
    albumOpen,
    awakeningActive,
    fairyReveal,
    specialWritingVisible,
  ]);

  // Fetch custom gift configuration whenever viewing /g/:id or ?gift=:id (with portable hash fallback for stateless Vercel)
  useEffect(() => {
    if (route.kind !== 'gift' || !route.giftId) {
      setCustomGift(null);
      setGiftNotFound(false);
      setGiftLoading(false);
      christmasMusicBox.setGiftOverrideTrack(null);
      return;
    }

    let cancelled = false;
    setGiftLoading(true);
    setGiftNotFound(false);

    const applyLoadedGift = (cfg: CustomGiftConfig | null) => {
      if (cancelled) return;
      if (!cfg) {
        setCustomGift(null);
        setGiftNotFound(true);
        christmasMusicBox.setGiftOverrideTrack(null);
      } else {
        setCustomGift(cfg);
        setGiftNotFound(false);
        if (cfg.music?.url) {
          christmasMusicBox.setGiftOverrideTrack({
            url: cfg.music.url,
            title: cfg.music.title,
            volume: cfg.music.volume,
          });
        } else {
          christmasMusicBox.setGiftOverrideTrack('silence');
        }
      }
    };

    void fetch(`/api/gifts/${encodeURIComponent(route.giftId)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { config?: CustomGiftConfig };
        return data?.config ?? null;
      })
      .catch(() => null)
      .then(async (serverCfg) => {
        if (serverCfg) {
          applyLoadedGift(serverCfg);
          return;
        }
        // Fallback: decode portable compressed config from URL hash (#g=...) if serverless /tmp recycled
        const portable = await decodePortableGiftHash(window.location.hash);
        applyLoadedGift(portable ? { ...portable, id: route.giftId ?? portable.id } : null);
      })
      .finally(() => {
        if (!cancelled) setGiftLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  useEffect(() => {
    christmasMusicBox.initLiveSync();

    const onPopState = () => {
      setRoute(readCurrentRoute());
      setPhoneMode(readCurrentPhoneMode());
      setFairyReveal(null);
      setSpecialWritingVisible(false);
      setLetterModalIndex(null);
      setAlbumOpen(false);
      setAwakeningActive(false);
      setStage(resolveInitialStage(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      christmasMusicBox.stop();
    };
  }, []);

  const navigateTo = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setFairyReveal(null);
    setSpecialWritingVisible(false);
    setGuideTrigger(0);
    setLetterModalIndex(null);
    setLetterFromGiftReveal(false);
    setAlbumOpen(false);
    setAwakeningActive(false);
    setGiftNotFound(false);
    const noHash = path.split('#')[0] || '/';
    const pOnly = noHash.split('?')[0] || '/';
    const qOnly = noHash.includes('?') ? `?${noHash.split('?')[1]}` : '';
    const nextRoute = resolveAppRoute(pOnly, qOnly);
    const nextUrlPhone = resolveIsPhoneMode(pOnly, qOnly);
    const storedDevice = readStoredDeviceChoice();
    setRoute(nextRoute);
    setPhoneMode(nextUrlPhone || storedDevice === 'phone');
    if (nextUrlPhone || storedDevice === 'phone') {
      setSkipPhoneLaunchGate(true);
    }
    if (nextRoute.kind === 'create') {
      setDevicePromptOpen(false);
      setGiftLoading(false);
    } else if (nextRoute.kind === 'gift') {
      setStage('passcode');
      setDevicePromptOpen(!nextUrlPhone && storedDevice === null);
      if (nextRoute.giftId) {
        setGiftLoading(true);
      }
    }
  }, []);

  const handleBackToGift = useCallback(() => {
    navigateTo('/');
  }, [navigateTo]);

  const handleOpenCreateLink = useCallback(() => {
    christmasMusicBox.stop();
    setAudioPlaying(false);
    navigateTo('/create');
  }, [navigateTo]);

  const handleOpenGiftLink = useCallback(
    (giftId: string, portableHash?: string, targetPhoneMode = false) => {
      const targetPath = buildShareableGiftUrl('', giftId, portableHash, targetPhoneMode);
      navigateTo(targetPath);
    },
    [navigateTo],
  );

  const handleToggleAudio = useCallback(() => {
    const playing = christmasMusicBox.toggle();
    setAudioPlaying(playing);
    sceneSfx.setMuted(!playing);
    if (playing) {
      sceneSfx.unlock();
    }
  }, []);

  const handleUnlock = useCallback(() => {
    // Auto-start synced system music & unlock procedural SFX on user unlock gesture
    sceneSfx.setMuted(false);
    sceneSfx.unlock();
    if (!christmasMusicBox.getPlaying()) {
      christmasMusicBox.start();
      setAudioPlaying(true);
    }
    if (effectiveExperience.skipIntroSplash) {
      setAwakeningActive(!effectiveExperience.skipAwakening);
      setStage('scene');
      return;
    }
    setStage('intro');
  }, [effectiveExperience.skipAwakening, effectiveExperience.skipIntroSplash]);

  const handleIntroComplete = useCallback(() => {
    setAwakeningActive(!effectiveExperience.skipAwakening);
    setStage('scene');
  }, [effectiveExperience.skipAwakening]);

  const handleAwakeningComplete = useCallback(() => {
    setAwakeningActive(false);
  }, []);

  const handleAddMemory = useCallback(
    (memory: MemoryPhoto) => {
      if (customGift) {
        setCustomGift((prev) => (prev ? { ...prev, memories: [memory, ...prev.memories] } : prev));
        return;
      }
      setVisitorMemories((prev) => [memory, ...prev]);
    },
    [customGift],
  );

  const handleOpenLetters = useCallback((idx = 0, originX?: number, originY?: number) => {
    setAlbumOpen(false);
    if (
      typeof originX === 'number' &&
      typeof originY === 'number' &&
      Number.isFinite(originX) &&
      Number.isFinite(originY)
    ) {
      setLetterModalIndex(null);
      setFairyReveal({ kind: 'mailbox', letterIndex: idx, originX, originY });
    } else {
      setFairyReveal(null);
      setLetterFromGiftReveal(false);
      setLetterModalIndex(idx);
    }
  }, []);

  const handleOpenSpecialGift = useCallback((originX?: number, originY?: number) => {
    setAlbumOpen(false);
    setLetterModalIndex(null);
    const ox = typeof originX === 'number' && Number.isFinite(originX) ? originX : window.innerWidth * 0.45;
    const oy = typeof originY === 'number' && Number.isFinite(originY) ? originY : window.innerHeight * 0.68;
    setFairyReveal({ kind: 'special-gift', letterIndex: 0, originX: ox, originY: oy });
  }, []);

  const handleFairyRevealComplete = useCallback(() => {
    const current = fairyReveal;
    if (!current) return;
    setFairyReveal(null);
    if (current.kind === 'special-gift') {
      setSpecialWritingKey((k) => k + 1);
      setSpecialWritingVisible(true);
    } else {
      setLetterFromGiftReveal(true);
      setLetterModalIndex(current.letterIndex);
    }
  }, [fairyReveal]);

  const handleToggleLetters = useCallback(() => {
    setAlbumOpen(false);
    setFairyReveal(null);
    setLetterFromGiftReveal(false);
    setLetterModalIndex((prev) => (prev === null ? 0 : null));
  }, []);

  const handleOpenAlbum = useCallback((memoryId: string | null = null) => {
    setFairyReveal(null);
    setLetterModalIndex(null);
    setAlbumInitialMemoryId(memoryId);
    setAlbumOpen(true);
  }, []);

  const handleToggleAlbum = useCallback(() => {
    setFairyReveal(null);
    setLetterModalIndex(null);
    setAlbumInitialMemoryId(null);
    setAlbumOpen((prev) => !prev);
  }, []);

  const handleCloseModals = useCallback(() => {
    setFairyReveal(null);
    setLetterModalIndex(null);
    setAlbumOpen(false);
  }, []);

  const handleSelectPhoneDevice = useCallback(() => {
    try {
      window.sessionStorage.setItem(DEVICE_CHOICE_STORAGE_KEY, 'phone');
    } catch {
      // Ignore storage errors
    }
    sceneSfx.setMuted(false);
    sceneSfx.unlock();
    void requestPhoneFullscreenLandscape();
    setSkipPhoneLaunchGate(true);
    setPhoneMode(true);
    setDevicePromptOpen(false);
  }, []);

  const handleSelectDesktopDevice = useCallback(() => {
    try {
      window.sessionStorage.setItem(DEVICE_CHOICE_STORAGE_KEY, 'desktop');
    } catch {
      // Ignore storage errors
    }
    setSkipPhoneLaunchGate(false);
    setPhoneMode(false);
    setDevicePromptOpen(false);
  }, []);

  if (route.kind === 'create') {
    return (
      <CreateLinkPage
        onOpenGiftLink={handleOpenGiftLink}
        onBackToDefaultGift={handleBackToGift}
      />
    );
  }

  if (giftLoading) {
    return (
      <main
        className="flex min-h-screen w-full flex-col items-center justify-center gap-3 px-4 text-center text-[#eef4ff]"
        style={{
          background: 'radial-gradient(circle at 50% 35%, #122959 0%, #06122d 62%, #030817 100%)',
        }}
      >
        <p
          className="text-xl font-bold tracking-wide text-[#f9d15c]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Đang mở món quà Giáng sinh 3D...
        </p>
      </main>
    );
  }

  if (giftNotFound) {
    return (
      <main
        className="flex min-h-screen w-full flex-col items-center justify-center gap-5 px-4 text-center text-[#eef4ff]"
        style={{
          background: 'radial-gradient(circle at 50% 35%, #122959 0%, #06122d 62%, #030817 100%)',
        }}
      >
        <div className="max-w-md space-y-4 rounded-2xl border border-[#2b4a86] bg-[#0a1b40] p-7 shadow-2xl">
          <h1
            className="text-2xl font-bold text-[#f9d15c]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Không Tìm Thấy Món Quà Này
          </h1>
          <p className="text-sm text-[#c4d6f5]">
            Đường link quà tặng có thể đã sai mã hoặc chưa được lưu. Bạn có thể mở quà mặc định hoặc tự tạo một link quà Giáng sinh 3D mới ngay bây giờ!
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleBackToGift}
              className="rounded-xl border border-[#34589c] bg-[#132b5e] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1c3d82]"
            >
              Mở quà mặc định
            </button>
            <button
              type="button"
              onClick={handleOpenCreateLink}
              className="rounded-xl bg-[#c42030] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#da2839]"
            >
              Tạo link quà mới
            </button>
          </div>
        </div>
      </main>
    );
  }

  const giftContent = (
    <div
      data-stage={stage}
      data-gift-id={customGift?.id || 'default'}
      data-phone-mode={phoneMode ? 'true' : 'false'}
      className={
        phoneMode
          ? 'h-full w-full overflow-hidden bg-black'
          : stage === 'passcode'
            ? 'min-h-screen w-full overflow-y-auto'
            : 'h-screen w-full overflow-hidden bg-black'
      }
    >
      {stage === 'passcode' && (
        <PasscodeScreen
          key={customGift?.id || 'default-pass'}
          onUnlock={handleUnlock}
          audioPlaying={audioPlaying}
          onToggleAudio={handleToggleAudio}
          expectedPasscode={effectiveExperience.passcode}
          portraitImageUrl={effectiveExperience.portraitImageUrl}
          phoneMode={phoneMode}
        />
      )}

      {stage === 'intro' && (
        <IntroSplash
          onComplete={handleIntroComplete}
          audioPlaying={audioPlaying}
          onToggleAudio={handleToggleAudio}
          subtitle={effectiveExperience.introSubtitle}
          durationSec={effectiveExperience.timings.introDurationSec}
        />
      )}

      {stage === 'scene' && (
        <ChristmasScene3D
          key={customGift?.id || 'default-scene'}
          memories={memories}
          letterCount={mailboxLetters.length}
          audioPlaying={audioPlaying}
          santaEnabled={!awakeningActive && effectiveExperience.santaEnabled}
          sceneRevealed={!awakeningActive}
          hasOpenModal={letterModalIndex !== null || albumOpen || fairyReveal !== null}
          celebrationTrigger={specialWritingKey}
          guideTrigger={guideTrigger}
          initialLightingPreset={effectiveExperience.lightingPreset}
          initialSnowMode={effectiveExperience.snowMode}
          initialAutoRotate={effectiveExperience.autoRotate}
          snowmanGreetings={effectiveExperience.snowmanGreetings}
          santaSpeechText={effectiveSantaSpeechText}
          experience={effectiveExperience}
          phoneMode={phoneMode}
          onToggleAudio={handleToggleAudio}
          onOpenLetters={handleOpenLetters}
          onOpenSpecialGift={handleOpenSpecialGift}
          onToggleLetters={handleToggleLetters}
          onOpenAlbum={handleOpenAlbum}
          onToggleAlbum={handleToggleAlbum}
          onCloseModals={handleCloseModals}
          onReturnToLock={() => {
            setFairyReveal(null);
            setSpecialWritingVisible(false);
            setGuideTrigger(0);
            setLetterModalIndex(null);
            setAlbumOpen(false);
            setAwakeningActive(false);
            setStage('passcode');
          }}
        />
      )}

      {/* Pitch-black -> converging fairy lights from everywhere -> radiant Star illuminating the 3D tree */}
      {stage === 'scene' && awakeningActive && (
        <StarlightAwakeningOverlay
          onComplete={handleAwakeningComplete}
          scrubSeconds={awakeningScrub}
          durationSec={effectiveExperience.timings.awakeningDurationSec}
        />
      )}

      {/* Curved golden fairy light beam launching from an opened 3D gift box or mailbox up to center screen */}
      {stage === 'scene' && fairyReveal && (
        <FairyLightReveal
          originX={fairyReveal.originX}
          originY={fairyReveal.originY}
          durationSec={effectiveExperience.timings.fairyBeamDurationSec}
          onComplete={handleFairyRevealComplete}
        />
      )}

      {/* Floating handwritten sky celebration across the night sky */}
      {stage === 'scene' && specialWritingVisible && (
        <SkyHandwritingCelebration
          key={specialWritingKey}
          line1={effectiveExperience.skyWritingLine1}
          line2={effectiveExperience.skyWritingLine2}
          durationSec={effectiveExperience.timings.skyWritingDurationSec}
          onClose={() => setSpecialWritingVisible(false)}
        />
      )}

      {letterModalIndex !== null && (
        <LetterModal
          letters={mailboxLetters}
          initialIndex={0}
          fromGiftReveal={letterFromGiftReveal}
          onAcceptGuide={() => setGuideTrigger((n) => n + 1)}
          onClose={() => {
            setLetterModalIndex(null);
            setLetterFromGiftReveal(false);
          }}
        />
      )}

      {albumOpen && (
        <AlbumModal
          memories={memories}
          initialMemoryId={albumInitialMemoryId}
          onClose={() => setAlbumOpen(false)}
          onAddMemory={handleAddMemory}
        />
      )}
    </div>
  );

  if (devicePromptOpen && route.kind === 'gift' && !effectiveExperience.skipDeviceGate) {
    return (
      <DeviceChoiceGate
        onSelectPhone={handleSelectPhoneDevice}
        onSelectDesktop={handleSelectDesktopDevice}
      />
    );
  }

  if (phoneMode) {
    return <PhoneExperienceShell skipLaunchGate={skipPhoneLaunchGate}>{giftContent}</PhoneExperienceShell>;
  }
  return giftContent;
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, Mail, Sparkles, X } from 'lucide-react';
import { resolveLetterDisplay, type GreetingLetter } from '../utils/giftState';
import {
  getCharDelayMs,
  sliceTypewriterState,
  splitLetterBodyLines,
} from '../utils/typewriter';

interface LetterModalProps {
  letters: GreetingLetter[];
  initialIndex: number;
  fromGiftReveal?: boolean;
  onAcceptGuide?: () => void;
  onClose: () => void;
}

const SEAL_COLORS: Record<GreetingLetter['sealColor'], { bg: string; accent: string; label: string }> = {
  crimson: { bg: '#b4232d', accent: '#991b1b', label: 'Đỏ thẫm' },
  gold: { bg: '#c58a1c', accent: '#92400e', label: 'Vàng ánh kim' },
  emerald: { bg: '#1b6e44', accent: '#14532d', label: 'Xanh thông' },
  navy: { bg: '#1d417d', accent: '#1e3a8a', label: 'Xanh đêm' },
};

export function LetterModal({
  letters,
  initialIndex,
  fromGiftReveal = false,
  onAcceptGuide,
  onClose,
}: LetterModalProps) {
  const safeInitial = initialIndex >= 0 && initialIndex < letters.length ? initialIndex : 0;
  const activeIndex = safeInitial;
  const [isCardOpen, setIsCardOpen] = useState(false);
  const [visibleChars, setVisibleChars] = useState(0);
  const [bloomKey, setBloomKey] = useState(0);
  const [guideStep, setGuideStep] = useState<'reading' | 'prompt' | 'instruction'>('reading');
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 800 },
  );

  useEffect(() => {
    const sync = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, []);

  const availW = Math.max(280, viewport.w - 20);
  const reservedH = viewport.h < 500 ? 156 : 210;
  const availH = Math.max(180, viewport.h - reservedH);
  const openFootprintW = isCardOpen ? 664 : 332;
  const cardScale = Math.max(0.32, Math.min(1, availW / openFootprintW, availH / 468));
  const scaledBookWidth = Math.round(332 * cardScale);
  const scaledBookHeight = Math.round(468 * cardScale);
  const openShiftX = isCardOpen ? 166 * cardScale : 0;

  const openCoverTimerRef = useRef<number | null>(null);
  const typeTimerRef = useRef<number | null>(null);

  const activeLetter = letters[activeIndex] ?? letters[0];
  const letterDisplay = useMemo(
    () => (activeLetter ? resolveLetterDisplay(activeLetter, activeIndex, letters.length) : null),
    [activeLetter, activeIndex, letters.length],
  );
  const activeLetterKey = activeLetter
    ? [
        activeLetter.id,
        activeLetter.title,
        activeLetter.recipient,
        activeLetter.sender,
        activeLetter.date,
        activeLetter.sealColor,
        activeLetter.body,
        activeLetter.eyebrow ?? '',
        activeLetter.recipientPrefix ?? '',
        activeLetter.leftSubtitle ?? '',
        activeLetter.leftFooterText ?? '',
        activeLetter.signOffNote ?? '',
      ].join('|')
    : '';
  const activeSeal = SEAL_COLORS[activeLetter?.sealColor ?? 'crimson'] ?? SEAL_COLORS.crimson;

  const bodyLines = useMemo(
    () => splitLetterBodyLines(activeLetter?.body ?? ''),
    [activeLetter?.body],
  );
  const signatureLine = letterDisplay?.signatureLine ?? '';
  const flatChars = useMemo(
    () => [...bodyLines.flatMap((line) => Array.from(line)), ...Array.from(signatureLine)],
    [bodyLines, signatureLine],
  );

  const clearTimers = useCallback(() => {
    if (openCoverTimerRef.current !== null) {
      window.clearTimeout(openCoverTimerRef.current);
      openCoverTimerRef.current = null;
    }
    if (typeTimerRef.current !== null) {
      window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = null;
    }
  }, []);

  // Auto-open the 3D cover shortly after mounting or when letter content actually changes
  useEffect(() => {
    if (!activeLetterKey) return;
    clearTimers();
    setIsCardOpen(false);
    setVisibleChars(0);
    setGuideStep('reading');
    setBloomKey((k) => k + 1);

    openCoverTimerRef.current = window.setTimeout(() => {
      setIsCardOpen(true);
    }, fromGiftReveal ? 560 : 320);

    return clearTimers;
    // Keyed strictly on serialized letter content so live config polls never close an open card
  }, [activeLetterKey, clearTimers, flatChars.length, fromGiftReveal]);

  // Run natural Vietnamese punctuation-aware typewriter whenever the 3D card is open
  useEffect(() => {
    if (!isCardOpen) {
      if (typeTimerRef.current !== null) {
        window.clearTimeout(typeTimerRef.current);
        typeTimerRef.current = null;
      }
      return;
    }

    let current = 0;
    setVisibleChars(0);

    const step = () => {
      current += 1;
      setVisibleChars(current);
      if (current < flatChars.length) {
        const prevChar = flatChars[current - 1] ?? 'a';
        typeTimerRef.current = window.setTimeout(step, getCharDelayMs(prevChar));
      }
    };

    typeTimerRef.current = window.setTimeout(step, 340);
    return () => {
      if (typeTimerRef.current !== null) {
        window.clearTimeout(typeTimerRef.current);
        typeTimerRef.current = null;
      }
    };
  }, [flatChars, isCardOpen]);

  const revealFullText = useCallback(() => {
    if (typeTimerRef.current !== null) {
      window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = null;
    }
    setVisibleChars(flatChars.length);
  }, [flatChars.length]);

  const handleToggleCover = useCallback(() => {
    setIsCardOpen((prev) => {
      const next = !prev;
      if (!next) {
        if (typeTimerRef.current !== null) {
          window.clearTimeout(typeTimerRef.current);
          typeTimerRef.current = null;
        }
        setVisibleChars(0);
      }
      return next;
    });
  }, []);

  const typed = useMemo(
    () => sliceTypewriterState(bodyLines, signatureLine, visibleChars),
    [bodyLines, signatureLine, visibleChars],
  );

  useEffect(() => {
    if (typed.isComplete) {
      setGuideStep((prev) => (prev === 'reading' ? 'prompt' : prev));
    }
  }, [typed.isComplete]);

  const handleCloseWithGuideCheck = useCallback(() => {
    if (guideStep === 'instruction') {
      onAcceptGuide?.();
    }
    onClose();
  }, [guideStep, onAcceptGuide, onClose]);

  const handleFollowInstruction = useCallback(() => {
    setGuideStep('instruction');
  }, []);

  const handleConfirmGuideAndClose = useCallback(() => {
    onAcceptGuide?.();
    onClose();
  }, [onAcceptGuide, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thiệp chúc mừng Giáng sinh 3D"
      data-testid="letter-modal-dialog"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto bg-[#03060f]/86 p-2.5 sm:justify-center sm:p-5"
    >
      {/* Clean Top Bar — Offset right on mobile so X never overlaps the /phone fullscreen toggle */}
      <header className="relative z-30 mb-1.5 flex w-full max-w-[740px] shrink-0 items-center justify-between gap-2.5 pr-11 sm:mb-3 lg:pr-0">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#f5c85b]/35 bg-[#111d38] text-[#fde68a]">
            <Mail className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2
              className="text-sm font-bold text-[#fef3c7] sm:text-base"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Thiệp Giáng Sinh ({activeIndex + 1}/{letters.length})
            </h2>
            {activeLetter && letterDisplay?.headerSubline && (
              <p className="text-[11px] text-[#cbd5e1]">{letterDisplay.headerSubline}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleCloseWithGuideCheck}
          aria-label="Đóng hộp thư"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#324a78] bg-[#0f1930] text-[#e2e8f0] transition-colors hover:border-[#f5c85b]/60 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {activeLetter && (
        <>
          {/* 3D Folding Greeting Card Stage */}
          <div
            key={bloomKey}
            className="greeting-card-stage animate-fairy-letter-bloom relative flex w-full max-w-[740px] items-center justify-center py-2"
          >
            {/* Golden Fairy Aura dissipating behind the materialized card */}
            <div
              aria-hidden="true"
              className="animate-fairy-aura pointer-events-none absolute h-[430px] w-[430px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(254, 240, 138, 0.62) 0%, rgba(245, 158, 11, 0.24) 44%, rgba(245, 158, 11, 0) 74%)',
              }}
            />

            <div
              className="relative flex items-center justify-center transition-[width,height] duration-300"
              style={{
                width: `${isCardOpen ? Math.round(664 * cardScale) : scaledBookWidth}px`,
                height: `${scaledBookHeight}px`,
              }}
            >
              <div
                className={`greeting-card-book shrink-0 ${isCardOpen ? 'is-open' : ''}`}
                style={{
                  transform: `translateX(${openShiftX.toFixed(1)}px) scale(${cardScale.toFixed(4)})`,
                  transformOrigin: 'center center',
                }}
              >
              {/* ==================== RIGHT INSIDE PAGE (Ruled Parchment + Vietnamese Typewriter) ==================== */}
              <article
                onClick={revealFullText}
                title="Chạm vào trang thư để hiện nhanh toàn bộ chữ"
                className="absolute inset-0 flex cursor-pointer flex-col justify-between overflow-hidden rounded-[4px_14px_14px_4px] border border-[#d9c7ad] bg-[#faf6ee] px-6 py-6 text-[#2c2520] shadow-[0_26px_64px_rgba(0,0,0,0.65)]"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent 0px, transparent 30px, rgba(180, 142, 110, 0.17) 30px, rgba(180, 142, 110, 0.17) 31px)',
                }}
              >
                {/* Realistic book spine fold shadow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-6"
                  style={{
                    background: 'linear-gradient(to right, rgba(44, 30, 18, 0.18), transparent)',
                  }}
                />

                {/* Subtle gilt corner border */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2.5 rounded-[2px_10px_10px_2px] border border-[#c7a063]/30"
                />

                <div className="relative z-10 flex flex-1 flex-col overflow-y-auto pr-1">
                  <div className="mb-3.5 border-b border-[#e8c6c9] pb-2.5 text-center">
                    {letterDisplay?.eyebrow && (
                      <p className="text-[10px] font-bold tracking-[0.26em] text-[#9b6b3a] uppercase">
                        {letterDisplay.eyebrow}
                      </p>
                    )}
                    <h3
                      className="mt-1 text-lg font-bold text-[#a61b2b]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {activeLetter.title}
                    </h3>
                  </div>

                  <div
                    data-testid="letter-typewriter-body"
                    className="flex flex-1 flex-col justify-center gap-2.5 text-center text-[13.5px] leading-[1.68] font-medium text-[#362b25]"
                  >
                    {typed.lines.map((line, idx) => {
                      const isWritingHere = !typed.isComplete && typed.activeLineIndex === idx;
                      if (!line && !isWritingHere) return null;
                      return (
                        <p key={idx} className="min-h-[1.68em]">
                          {line}
                          {isWritingHere && <span className="typing-caret" aria-hidden="true" />}
                        </p>
                      );
                    })}
                  </div>
                </div>

                <div className="relative z-10 mt-3 border-t border-[#e8c6c9]/80 pt-2.5 text-right">
                  {(typed.isComplete ? Boolean(letterDisplay?.signOffNote) : true) && (
                    <p className="text-[11px] text-[#8a6d50]">
                      {typed.isComplete ? letterDisplay?.signOffNote : 'Đang viết lời chúc...'}
                    </p>
                  )}
                  <p
                    className="mt-0.5 min-h-[1.5em] text-[15px] font-semibold italic text-[#a61b2b]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {typed.signature}
                    {typed.isTypingSignature && <span className="typing-caret" aria-hidden="true" />}
                  </p>
                </div>
              </article>

              {/* ==================== LEFT-HINGED 3D FLIPPING COVER ==================== */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  if (!isCardOpen) {
                    setIsCardOpen(true);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleCover();
                  }
                }}
                aria-label={isCardOpen ? 'Trang bìa trái thiệp Giáng sinh' : 'Mở bìa thiệp Giáng sinh'}
                className={`greeting-card-cover ${isCardOpen ? '' : 'cursor-pointer'} ${isCardOpen ? 'is-open' : ''}`}
              >
                {/* FRONT FACE: Botanical Pine, Poinsettia & Gold-Foil Luxury Christmas Cover */}
                <div
                  className="greeting-card-face flex flex-col items-center justify-center overflow-hidden rounded-[4px_14px_14px_4px] border border-[#d4c4ae] p-6 text-center shadow-[12px_20px_46px_rgba(0,0,0,0.52)]"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 42%, #f8f3eb 0%, #ede4d6 68%, #e2d5c2 100%)',
                  }}
                >
                  <svg
                    viewBox="0 0 332 468"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <radialGradient id="cardPoinsettiaGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="100%" stopColor="#88131d" />
                      </radialGradient>
                      <linearGradient id="cardGoldFoil" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="48%" stopColor="#ca8a04" />
                        <stop offset="100%" stopColor="#fde047" />
                      </linearGradient>
                    </defs>

                    {/* Double gold-foil stationery frame */}
                    <rect
                      x="14"
                      y="14"
                      width="304"
                      height="440"
                      rx="8"
                      fill="none"
                      stroke="url(#cardGoldFoil)"
                      strokeWidth="1.5"
                      opacity="0.72"
                    />
                    <rect
                      x="21"
                      y="21"
                      width="290"
                      height="426"
                      rx="5"
                      fill="none"
                      stroke="rgba(166, 124, 68, 0.35)"
                      strokeWidth="1"
                    />

                    {/* Top wintry pine needles & berries */}
                    <g stroke="#5c7e74" strokeWidth="2.4" strokeLinecap="round" opacity="0.9">
                      <path d="M 14 0 L 48 58 M 28 20 L 14 44 M 34 32 L 62 28 M 40 46 L 28 66" />
                      <path d="M 98 0 L 122 50 M 108 18 L 88 32 M 112 30 L 140 24 M 118 40 L 102 58" />
                      <path d="M 184 0 L 172 56 M 178 20 L 154 30 M 176 32 L 202 40 M 174 44 L 156 58" />
                      <path d="M 260 0 L 234 54 M 248 20 L 222 20 M 242 32 L 266 44" />
                    </g>
                    <circle cx="72" cy="28" r="14" fill="#f3ece1" stroke="#c8b9a3" strokeWidth="1.5" />
                    <circle cx="67" cy="23" r="4" fill="#ffffff" opacity="0.78" />
                    <circle cx="124" cy="44" r="4.6" fill="#a61b2b" />
                    <circle cx="134" cy="50" r="3.6" fill="#dc2626" />

                    {/* Crimson Poinsettia floral corner */}
                    <g transform="translate(284, 48)">
                      <ellipse cx="-24" cy="6" rx="18" ry="8" fill="#1e4036" transform="rotate(-18)" />
                      <ellipse cx="6" cy="24" rx="16" ry="7" fill="#1e4036" transform="rotate(64)" />
                      <ellipse cx="-22" cy="-8" rx="22" ry="9" fill="url(#cardPoinsettiaGrad)" transform="rotate(16)" />
                      <ellipse cx="22" cy="-6" rx="22" ry="9" fill="url(#cardPoinsettiaGrad)" transform="rotate(-20)" />
                      <ellipse cx="-14" cy="16" rx="22" ry="9" fill="url(#cardPoinsettiaGrad)" transform="rotate(-48)" />
                      <ellipse cx="14" cy="16" rx="22" ry="9" fill="url(#cardPoinsettiaGrad)" transform="rotate(48)" />
                      <ellipse cx="0" cy="-20" rx="9" ry="20" fill="url(#cardPoinsettiaGrad)" />
                      <circle cx="0" cy="0" r="6" fill="#facc15" />
                    </g>

                    {/* Delicate etched snowflakes */}
                    <g stroke="#788591" strokeWidth="1.35" strokeLinecap="round" opacity="0.65">
                      <g transform="translate(64, 134)">
                        <path d="M 0 -18 L 0 18 M -15.6 -9 L 15.6 9 M -15.6 9 L 15.6 -9" />
                      </g>
                      <g transform="translate(268, 314) scale(0.92)">
                        <path d="M 0 -18 L 0 18 M -15.6 -9 L 15.6 9 M -15.6 9 L 15.6 -9" />
                      </g>
                    </g>

                    {/* Bottom pine boughs & gleaming gold foil star */}
                    <g stroke="#5c7e74" strokeWidth="2.4" strokeLinecap="round" opacity="0.9">
                      <path d="M 28 468 L 66 404 M 46 438 L 22 430 M 54 426 L 80 434" />
                      <path d="M 148 468 L 126 410 M 138 440 L 114 442 M 133 426 L 156 418" />
                      <path d="M 228 468 L 258 406 M 242 436 L 218 432 M 248 424 L 278 432" />
                    </g>
                    <polygon
                      points="122,406 127,418 140,418 130,426 134,438 122,430 110,438 114,426 104,418 117,418"
                      fill="url(#cardGoldFoil)"
                    />
                    <circle cx="206" cy="428" r="5" fill="#b91c1c" />
                    <circle cx="52" cy="442" r="4.5" fill="#991b1b" />
                  </svg>

                  {/* Embossed Cover Typography + Wax Seal */}
                  <div className="relative z-10 flex flex-col items-center">
                    <span
                      aria-hidden="true"
                      className="mb-4 flex h-11 w-11 items-center justify-center rounded-full text-base text-[#fff8e6] shadow-md"
                      style={{ backgroundColor: activeSeal.bg }}
                    >
                      ❄
                    </span>
                    <span className="text-xs font-bold tracking-[0.34em] text-[#5e544b]">
                      MERRY
                    </span>
                    <span
                      className="mt-1 text-5xl font-bold italic text-[#a61b2b]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Christmas
                    </span>
                    <span className="mt-2.5 text-xs font-medium text-[#6b5a4d]">
                      {letterDisplay?.recipientLine}
                    </span>
                    <span className="mt-7 inline-flex items-center gap-1.5 rounded-full border border-[#a61b2b]/25 bg-white/80 px-3.5 py-1 text-xs font-semibold text-[#88131d] shadow-xs">
                      <Sparkles className="h-3.5 w-3.5 text-[#ca8a04]" />
                      Chạm để mở thiệp
                    </span>
                  </div>
                </div>

                {/* BACK FACE (Inside Left Page when opened: Winter Bunny + Dedication + Quick Switcher) */}
                <div className="greeting-card-face greeting-card-face-back flex flex-col items-center justify-between overflow-hidden rounded-[14px_4px_4px_14px] border border-[#d9c7ad] bg-[#f6f0e6] px-6 py-7 text-center shadow-[-10px_20px_42px_rgba(0,0,0,0.42)]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3 rounded-lg border border-[#c7a063]/35"
                  />

                  <div className="relative z-10 mt-2 flex flex-col items-center">
                    <svg
                      viewBox="0 0 64 48"
                      className="animate-float-heart mb-1 h-8 w-10"
                      aria-hidden="true"
                    >
                      <polygon
                        points="32,4 37,18 52,18 40,27 44,42 32,33 20,42 24,27 12,18 27,18"
                        fill="#fde047"
                        stroke="#ca8a04"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>

                    {/* Charming Winter Bunny wearing a crimson scarf */}
                    <svg viewBox="0 0 120 100" className="h-24 w-28" aria-hidden="true">
                      <ellipse cx="62" cy="88" rx="34" ry="7" fill="rgba(180,142,110,0.22)" />
                      <ellipse
                        cx="47"
                        cy="24"
                        rx="7"
                        ry="18"
                        fill="#ffffff"
                        stroke="#1e293b"
                        strokeWidth="3"
                        transform="rotate(-14 47 24)"
                      />
                      <ellipse
                        cx="59"
                        cy="22"
                        rx="7"
                        ry="18"
                        fill="#ffffff"
                        stroke="#1e293b"
                        strokeWidth="3"
                        transform="rotate(-4 59 22)"
                      />
                      <ellipse
                        cx="59"
                        cy="24"
                        rx="3"
                        ry="11"
                        fill="#fbcfe8"
                        transform="rotate(-4 59 24)"
                      />
                      <path
                        d="M 32 76 C 24 62 30 42 46 38 C 56 30 78 30 86 44 C 94 56 88 76 74 82 C 62 86 40 86 32 76 Z"
                        fill="#ffffff"
                        stroke="#1e293b"
                        strokeWidth="3.2"
                        strokeLinejoin="round"
                      />
                      <circle cx="28" cy="68" r="8" fill="#ffffff" stroke="#1e293b" strokeWidth="3" />
                      <path
                        d="M 69 47 Q 74 43 79 47"
                        fill="none"
                        stroke="#1e293b"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                      <ellipse cx="70" cy="54" rx="6" ry="3.5" fill="#fbcfe8" />
                      <circle cx="85" cy="50" r="2.6" fill="#f472b6" />
                      <path
                        d="M 48 64 Q 65 72 82 64"
                        fill="none"
                        stroke="#dc2626"
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                      <path
                        d="M 55 68 L 51 82"
                        stroke="#dc2626"
                        strokeWidth="5.5"
                        strokeLinecap="round"
                      />
                    </svg>

                    <p
                      className="mt-3 text-xl font-bold italic text-[#a61b2b]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {letterDisplay?.recipientLine}
                    </p>
                    {letterDisplay?.leftSubtitle && (
                      <p className="mt-1.5 max-w-[215px] text-xs leading-relaxed text-[#6b5b4e]">
                        {letterDisplay.leftSubtitle}
                      </p>
                    )}
                  </div>

                  {/* Clean Keepsake Gift Number Stamp */}
                  <div className="relative z-10 w-full border-t border-[#e2d3bc] pt-3.5 text-center">
                    <span
                      aria-hidden="true"
                      className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-[#fff8e6] shadow-xs"
                      style={{ backgroundColor: activeSeal.bg }}
                    >
                      {activeIndex + 1}
                    </span>
                    {letterDisplay?.leftFooterLine && (
                      <p className="text-[11px] font-medium tracking-wide text-[#7a6450]">
                        {letterDisplay.leftFooterLine}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>

          {/* Interactive Reading-to-Guide Step + Cover Toggle Control */}
          <div className="relative z-30 mt-2 flex w-full max-w-[660px] shrink-0 flex-col items-center gap-2 sm:mt-4">
            {guideStep === 'prompt' && (
              <div
                data-testid="letter-guide-prompt"
                className="flex w-full flex-col items-center justify-between gap-2 rounded-2xl border border-[#f5c85b]/55 bg-[#0f1b38]/95 px-4 py-2.5 text-center shadow-[0_12px_32px_rgba(0,0,0,0.45)] sm:flex-row sm:text-left"
              >
                <p className="text-xs font-semibold text-[#fef3c7] sm:text-sm">
                  Bạn đã đọc xong thư! Có muốn làm theo chỉ dẫn của lkimlamdev không?
                </p>
                <button
                  type="button"
                  onClick={handleFollowInstruction}
                  data-testid="letter-follow-guide-btn"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#f5c85b] px-4 py-2 text-xs font-extrabold text-[#1f1305] shadow transition-colors hover:bg-[#fde07a]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Làm theo chỉ dẫn của lkimlamdev</span>
                </button>
              </div>
            )}

            {guideStep === 'instruction' && (
              <div
                data-testid="letter-guide-instruction"
                className="flex w-full flex-col items-center justify-between gap-2 rounded-2xl border-2 border-[#fde047] bg-gradient-to-r from-[#291908]/95 via-[#3d2509]/95 to-[#291908]/95 px-4 py-3 text-center shadow-[0_12px_34px_rgba(250,204,21,0.28)] sm:flex-row sm:text-left"
              >
                <div className="flex items-center gap-2 text-[#fef08a]">
                  <ArrowDown className="h-4 w-4 shrink-0 animate-bounce text-[#fde047]" />
                  <p className="text-xs font-bold sm:text-sm">
                    Hãy đóng thư và nhìn mũi tên đang chỉ xuống hộp quà!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmGuideAndClose}
                  data-testid="letter-confirm-close-guide-btn"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#fde047] px-4 py-2 text-xs font-extrabold text-[#1f1305] shadow transition-colors hover:bg-[#fef08a]"
                >
                  <span>Đóng thư &amp; xem mũi tên chỉ quà</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleToggleCover}
                className="h-9 rounded-xl border border-[#f5c85b]/45 bg-[#f59e0b]/22 px-3.5 text-xs font-semibold text-[#fde68a] transition-colors hover:bg-[#f59e0b]/35 sm:h-10 sm:px-4"
              >
                {isCardOpen ? 'Gấp bìa thiệp' : 'Mở thiệp'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

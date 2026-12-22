import { useCallback, useEffect, useMemo, useState } from 'react';
import { Delete, Snowflake, Volume2, VolumeX } from 'lucide-react';
import {
  applyPasscodeBackspace,
  applyPasscodeClear,
  applyPasscodeDigit,
  createInitialPasscodeState,
  SECRET_PASSCODE,
  type PasscodeState,
} from '../utils/giftState';
import { getMemoryArtworkDataUrl } from '../utils/proceduralArt';
import { sceneSfx } from '../utils/sceneSfx';
import { SnowCanvas2D } from './SnowCanvas2D';

interface PasscodeScreenProps {
  onUnlock: () => void;
  audioPlaying: boolean;
  onToggleAudio: () => void;
  expectedPasscode?: string;
  portraitImageUrl?: string;
  phoneMode?: boolean;
}

const KEYPAD_ROWS: Array<Array<{ label: string; value: string; kind: 'digit' | 'clear' | 'back' }>> = [
  [
    { label: '1', value: '1', kind: 'digit' },
    { label: '2', value: '2', kind: 'digit' },
    { label: '3', value: '3', kind: 'digit' },
  ],
  [
    { label: '4', value: '4', kind: 'digit' },
    { label: '5', value: '5', kind: 'digit' },
    { label: '6', value: '6', kind: 'digit' },
  ],
  [
    { label: '7', value: '7', kind: 'digit' },
    { label: '8', value: '8', kind: 'digit' },
    { label: '9', value: '9', kind: 'digit' },
  ],
  [
    { label: 'C', value: 'C', kind: 'clear' },
    { label: '0', value: '0', kind: 'digit' },
    { label: 'Xóa', value: 'BACK', kind: 'back' },
  ],
];

export function PasscodeScreen({
  onUnlock,
  audioPlaying,
  onToggleAudio,
  expectedPasscode = SECRET_PASSCODE,
  portraitImageUrl,
  phoneMode = false,
}: PasscodeScreenProps) {
  const [passState, setPassState] = useState<PasscodeState>(() => createInitialPasscodeState());
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth > window.innerHeight && window.innerHeight < 480
      : false,
  );
  const defaultPortraitSrc = useMemo(() => getMemoryArtworkDataUrl('passcode-portrait', 440, 580), []);

  useEffect(() => {
    if (!phoneMode) return;
    const sync = () => {
      setIsShortLandscape(window.innerWidth > window.innerHeight && window.innerHeight < 480);
    };
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
    };
  }, [phoneMode]);
  const portraitSrc = portraitImageUrl?.trim() ? portraitImageUrl.trim() : defaultPortraitSrc;

  const handleDigit = useCallback(
    (digit: string) => {
      sceneSfx.playKeypadDigit(Number(digit));
      setPassState((prev) => applyPasscodeDigit(prev, digit, expectedPasscode));
    },
    [expectedPasscode],
  );

  const handleClear = useCallback(() => {
    setPassState((prev) => applyPasscodeClear(prev));
  }, []);

  const handleBack = useCallback(() => {
    setPassState((prev) => applyPasscodeBackspace(prev));
  }, []);

  useEffect(() => {
    if (passState.status === 'unlocked') {
      sceneSfx.playPasscodeUnlock();
      const timer = window.setTimeout(() => {
        onUnlock();
      }, 320);
      return () => window.clearTimeout(timer);
    }
  }, [passState.status, onUnlock]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBack();
      } else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBack, handleClear, handleDigit]);

  const slots = Array.from({ length: SECRET_PASSCODE.length }, (_, i) => passState.code[i] ?? '');

  const compactLandscape = phoneMode && isShortLandscape;

  return (
    <main
      className={`relative flex w-full flex-col items-center ${
        compactLandscape
          ? 'h-full justify-start overflow-y-auto px-3 py-1.5'
          : phoneMode
            ? 'h-full justify-center overflow-y-auto px-3 py-2'
            : 'min-h-screen justify-center overflow-y-auto px-4 pt-16 pb-8 sm:py-8'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 24%, #f4faff 0%, #dfeefb 56%, #c8dff5 100%)',
      }}
    >
      <SnowCanvas2D theme="light" density={52} />

      {/* Top-left audio toggle matching reference Image 2 */}
      <button
        type="button"
        onClick={onToggleAudio}
        aria-label={audioPlaying ? 'Tắt nhạc Giáng sinh' : 'Bật nhạc Giáng sinh'}
        className={`fixed z-20 flex items-center justify-center rounded-full bg-white/90 text-[#0c2754] shadow-md transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c2754] ${
          phoneMode
            ? 'top-[max(0.65rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] h-9 w-9'
            : 'top-5 left-5 h-11 w-11'
        }`}
      >
        {audioPlaying ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </button>

      <div
        className={`relative z-10 flex w-full flex-col items-center ${
          compactLandscape
            ? 'my-auto max-w-[540px]'
            : phoneMode
              ? 'my-auto max-w-[600px]'
              : 'max-w-[740px]'
        }`}
      >
        {/* Heading matching Image 2 */}
        <header
          className={`flex items-center justify-center gap-2 text-center ${
            compactLandscape ? 'mb-1' : phoneMode ? 'mb-1.5' : 'mb-4 sm:mb-6 sm:gap-3'
          }`}
        >
          <Snowflake
            className={`shrink-0 text-[#0b2550] ${phoneMode ? 'h-4 w-4' : 'h-5 w-5 sm:h-7 sm:w-7'}`}
            aria-hidden="true"
          />
          <h1
            className={`font-bold tracking-[0.06em] text-[#0b2550] ${
              compactLandscape ? 'text-base' : phoneMode ? 'text-lg sm:text-xl' : 'text-2xl sm:text-5xl'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            MERRY CHRISTMAS
          </h1>
          <Snowflake
            className={`shrink-0 text-[#0b2550] ${phoneMode ? 'h-4 w-4' : 'h-5 w-5 sm:h-7 sm:w-7'}`}
            aria-hidden="true"
          />
        </header>

        {/* Main 2-column white frosted passcode card matching Image 2 */}
        <section
          aria-label="Mở khóa quà Giáng sinh"
          className={`grid w-full items-stretch bg-white/95 shadow-[0_24px_64px_rgba(14,42,84,0.14)] ${
            compactLandscape
              ? 'grid-cols-[175px_1fr] gap-3 rounded-[18px] p-2.5'
              : phoneMode
                ? 'grid-cols-1 gap-2.5 rounded-[20px] p-3 landscape:grid-cols-[0.88fr_1fr] landscape:gap-3 sm:grid-cols-[0.88fr_1fr] sm:gap-3'
                : 'grid-cols-1 gap-5 rounded-[28px] p-5 sm:grid-cols-[1.02fr_1fr] sm:gap-7 sm:p-8'
          }`}
        >
          {/* Left column: Framed festive portrait photo */}
          <div className="flex items-center justify-center overflow-hidden">
            <div
              className={`relative h-full w-full overflow-hidden rounded-[14px] border-[4px] border-[#5d2d0c] bg-[#1b141a] shadow-[inset_0_0_0_2px_#e4b55d,0_10px_28px_rgba(32,18,6,0.2)] ${
                compactLandscape
                  ? 'max-w-[175px]'
                  : phoneMode
                    ? 'max-w-[200px]'
                    : 'max-w-[310px] rounded-[18px] border-[5px]'
              }`}
            >
              {/* Decorative golden inner corner trims */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 left-1.5 z-10 h-3.5 w-3.5 rounded-tl-md border-t-2 border-l-2 border-[#f2ca6b]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 right-1.5 z-10 h-3.5 w-3.5 rounded-tr-md border-t-2 border-r-2 border-[#f2ca6b]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 left-1.5 z-10 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 border-[#f2ca6b]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-1.5 bottom-1.5 z-10 h-3.5 w-3.5 rounded-br-md border-r-2 border-b-2 border-[#f2ca6b]"
              />
              <img
                src={portraitSrc}
                alt="Khung ảnh kỷ niệm mùa Giáng sinh"
                referrerPolicy="no-referrer"
                className={
                  compactLandscape
                    ? 'h-[195px] w-full object-cover'
                    : phoneMode
                      ? 'h-[140px] w-full object-cover landscape:h-full landscape:max-h-[215px] sm:h-full sm:max-h-[215px]'
                      : 'h-[210px] w-full object-cover sm:h-full sm:min-h-[370px]'
                }
              />
            </div>
          </div>

          {/* Right column: Golden display bezel + circular keypad */}
          <div
            className={`flex flex-col items-center justify-center ${
              compactLandscape ? 'gap-1 py-0' : phoneMode ? 'gap-1.5 py-0' : 'justify-between gap-5 py-1'
            }`}
          >
            {/* Golden glowing display matching Image 2 */}
            <div
              className={`w-full rounded-[12px] border-[3px] border-[#9d630d] bg-gradient-to-b from-[#fffef9] to-[#edf5fd] shadow-[0_0_20px_rgba(240,185,58,0.65),inset_0_2px_8px_rgba(45,90,150,0.14)] ${
                compactLandscape
                  ? 'max-w-[185px] px-2.5 py-0.5'
                  : phoneMode
                    ? 'max-w-[210px] px-3 py-1'
                    : 'max-w-[270px] rounded-[14px] px-4 py-3'
              } ${passState.status === 'error' ? 'animate-keypad-shake border-red-600' : ''}`}
              role="status"
              aria-live="polite"
              aria-label={`Mật mã đã nhập: ${passState.code || 'trống'}`}
            >
              <div
                className={`grid grid-cols-4 items-center justify-items-center font-bold tracking-wider tabular-nums ${
                  compactLandscape ? 'text-lg' : phoneMode ? 'text-xl' : 'text-3xl sm:text-4xl'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {slots.map((char, idx) => (
                  <span
                    key={idx}
                    className={
                      char
                        ? passState.status === 'error'
                          ? 'text-red-600'
                          : 'text-[#3974b8]'
                        : 'text-[#b7cfe8]'
                    }
                  >
                    {char || '•'}
                  </span>
                ))}
              </div>
            </div>

            {/* Keypad grid matching Image 2 */}
            <div
              className={`grid w-full grid-cols-3 justify-items-center ${
                compactLandscape
                  ? 'max-w-[144px] gap-1'
                  : phoneMode
                    ? 'max-w-[176px] gap-1.5'
                    : 'max-w-[258px] gap-2.5 sm:gap-3.5'
              }`}
            >
              {KEYPAD_ROWS.flat().map((btn) => {
                const isClear = btn.kind === 'clear';
                const isBack = btn.kind === 'back';
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() => {
                      if (btn.kind === 'digit') handleDigit(btn.value);
                      else if (isClear) handleClear();
                      else handleBack();
                    }}
                    aria-label={
                      isClear
                        ? 'Xóa tất cả mật mã'
                        : isBack
                          ? 'Xóa một chữ số'
                          : `Số ${btn.label}`
                    }
                    className={`flex items-center justify-center rounded-full border border-[#e3edf7] bg-white font-semibold shadow-[0_4px_12px_rgba(32,74,135,0.1)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#6da8e8] hover:shadow-[0_0_0_4px_rgba(116,178,242,0.28)] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5aa8] ${
                      compactLandscape
                        ? 'h-8 w-8 text-xs'
                        : phoneMode
                          ? 'h-9 w-9 text-sm'
                          : 'h-12 w-12 text-lg sm:h-14 sm:w-14 sm:text-xl'
                    } ${isClear ? 'text-[#a31924]' : 'text-[#0d2247]'}`}
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {isBack ? <Delete className={phoneMode ? 'h-4 w-4 text-[#173568]' : 'h-5 w-5 text-[#173568]'} /> : btn.label}
                  </button>
                );
              })}
            </div>

            {/* Subtle status / hint text */}
            <p
              className={`min-h-[20px] text-center text-xs font-medium ${
                passState.status === 'error'
                  ? 'text-red-700'
                  : passState.status === 'unlocked'
                    ? 'text-emerald-700'
                    : 'text-slate-500'
              }`}
            >
              {passState.status === 'error'
                ? 'Mật mã chưa chính xác, vui lòng thử lại'
                : passState.status === 'unlocked'
                  ? 'Mở khóa thành công! Đang mở món quà...'
                  : 'Nhập mật mã bí mật để mở món quà Giáng sinh'}
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

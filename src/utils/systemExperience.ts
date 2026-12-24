import {
  INITIAL_LETTERS,
  INITIAL_MEMORIES,
  SECRET_PASSCODE,
  SNOWMAN_GREETINGS,
  type GreetingLetter,
  type LightingPresetId,
  type MemoryPhoto,
  type SnowMode,
} from './giftState.ts';
import {
  ALLOWED_LIGHTING_PRESETS,
  ALLOWED_SEAL_COLORS,
  ALLOWED_SNOW_MODES,
  isSafeMediaUrl,
} from './giftLinkConfig.ts';

export interface SystemTimingsConfig {
  introDurationSec: number;
  awakeningDurationSec: number;
  santaDelaySec: number;
  santaFlightSec: number;
  santaPauseSec: number;
  penguinGuideSec: number;
  penguinDanceSec: number;
  fireworksDurationSec: number;
  skyWritingDurationSec: number;
  fairyBeamDurationSec: number;
  decoyToastSec: number;
}

export interface SystemExperienceConfig {
  passcode: string;
  portraitImageUrl: string;
  introSubtitle: string;
  skipDeviceGate: boolean;
  skipIntroSplash: boolean;
  skipAwakening: boolean;
  lightingPreset: LightingPresetId;
  snowMode: SnowMode;
  autoRotate: boolean;
  santaEnabled: boolean;
  specialGiftIndex: number;
  penguinThoughtText: string;
  skyWritingLine1: string;
  skyWritingLine2: string;
  decoyToastText: string;
  snowmanGreetings: string[];
  letter: GreetingLetter;
  memories: MemoryPhoto[];
  timings: SystemTimingsConfig;
}

export const DEFAULT_SYSTEM_TIMINGS: SystemTimingsConfig = {
  introDurationSec: 6.3,
  awakeningDurationSec: 12.1,
  santaDelaySec: 0,
  santaFlightSec: 20,
  santaPauseSec: 12,
  penguinGuideSec: 7.0,
  penguinDanceSec: 24.0,
  fireworksDurationSec: 22.0,
  skyWritingDurationSec: 10.0,
  fairyBeamDurationSec: 1.55,
  decoyToastSec: 3.4,
};

export function createDefaultSystemExperienceConfig(): SystemExperienceConfig {
  return {
    passcode: SECRET_PASSCODE,
    portraitImageUrl: '',
    introSubtitle: '“Bước vào cánh cửa cổ tích mùa Giáng sinh”',
    skipDeviceGate: false,
    skipIntroSplash: false,
    skipAwakening: false,
    lightingPreset: 'warm-eve',
    snowMode: 'gentle',
    autoRotate: true,
    santaEnabled: true,
    specialGiftIndex: 1,
    penguinThoughtText: 'Mở quà!',
    skyWritingLine1: 'Merry Christmas',
    skyWritingLine2: '25 Tháng 12 Năm 2026',
    decoyToastText:
      'Hộp quà này chưa có điều bất ngờ ❄️ Xem chú chim cánh cụt đang chỉ vào hộp quà đặc biệt kìa!',
    snowmanGreetings: [...SNOWMAN_GREETINGS],
    letter: { ...INITIAL_LETTERS[0] },
    memories: INITIAL_MEMORIES.map((m) => ({ ...m })),
    timings: { ...DEFAULT_SYSTEM_TIMINGS },
  };
}

function clampNum(raw: unknown, fallback: number, min: number, max: number, decimals = 2): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const clamped = Math.min(max, Math.max(min, raw));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function clampText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function sanitizeSystemExperienceConfig(raw: unknown): SystemExperienceConfig {
  const def = createDefaultSystemExperienceConfig();
  if (typeof raw !== 'object' || raw === null) return def;
  const input = raw as Partial<SystemExperienceConfig>;

  const passcode =
    typeof input.passcode === 'string' && /^\d{4}$/.test(input.passcode.trim())
      ? input.passcode.trim()
      : def.passcode;

  const portraitImageUrl =
    typeof input.portraitImageUrl === 'string' && isSafeMediaUrl(input.portraitImageUrl, true)
      ? input.portraitImageUrl.trim().slice(0, 450_000)
      : '';

  const lightingPreset = ALLOWED_LIGHTING_PRESETS.has(input.lightingPreset as LightingPresetId)
    ? (input.lightingPreset as LightingPresetId)
    : def.lightingPreset;

  const snowMode = ALLOWED_SNOW_MODES.has(input.snowMode as SnowMode)
    ? (input.snowMode as SnowMode)
    : def.snowMode;

  const rawGreetings = Array.isArray(input.snowmanGreetings)
    ? input.snowmanGreetings
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 8)
    : [];

  const rawLetter = (typeof input.letter === 'object' && input.letter !== null
    ? input.letter
    : {}) as Partial<GreetingLetter>;

  const letter: GreetingLetter = {
    id: def.letter.id,
    title: clampText(rawLetter.title, def.letter.title, 80),
    recipient: clampText(rawLetter.recipient, def.letter.recipient, 60),
    sender: clampText(rawLetter.sender, def.letter.sender, 60),
    date: clampText(rawLetter.date, def.letter.date, 40),
    sealColor: ALLOWED_SEAL_COLORS.has(rawLetter.sealColor as GreetingLetter['sealColor'])
      ? (rawLetter.sealColor as GreetingLetter['sealColor'])
      : def.letter.sealColor,
    body: clampText(rawLetter.body, def.letter.body, 800),
  };

  const memories: MemoryPhoto[] = def.memories.map((baseMem, idx) => {
    const rawMem = Array.isArray(input.memories) ? input.memories[idx] : undefined;
    if (typeof rawMem !== 'object' || rawMem === null) return { ...baseMem };
    const m = rawMem as Partial<MemoryPhoto>;
    const customImageUrl =
      typeof m.customImageUrl === 'string' && isSafeMediaUrl(m.customImageUrl, true)
        ? m.customImageUrl.trim().slice(0, 450_000)
        : '';
    return {
      id: baseMem.id,
      title: clampText(m.title, baseMem.title, 80),
      date: clampText(m.date, baseMem.date, 40),
      location: clampText(m.location, baseMem.location, 60),
      caption: clampText(m.caption, baseMem.caption, 200),
      artKey: clampText(m.artKey, baseMem.artKey, 40),
      customImageUrl: customImageUrl || undefined,
    };
  });

  const tIn = (typeof input.timings === 'object' && input.timings !== null
    ? input.timings
    : {}) as Partial<SystemTimingsConfig>;

  const timings: SystemTimingsConfig = {
    introDurationSec: clampNum(tIn.introDurationSec, DEFAULT_SYSTEM_TIMINGS.introDurationSec, 2, 15, 1),
    awakeningDurationSec: clampNum(
      tIn.awakeningDurationSec,
      DEFAULT_SYSTEM_TIMINGS.awakeningDurationSec,
      3,
      25,
      1,
    ),
    santaDelaySec: clampNum(tIn.santaDelaySec, DEFAULT_SYSTEM_TIMINGS.santaDelaySec, 0, 30, 1),
    santaFlightSec: clampNum(tIn.santaFlightSec, DEFAULT_SYSTEM_TIMINGS.santaFlightSec, 8, 45, 1),
    santaPauseSec: clampNum(tIn.santaPauseSec, DEFAULT_SYSTEM_TIMINGS.santaPauseSec, 2, 60, 1),
    penguinGuideSec: clampNum(tIn.penguinGuideSec, DEFAULT_SYSTEM_TIMINGS.penguinGuideSec, 2, 30, 1),
    penguinDanceSec: clampNum(tIn.penguinDanceSec, DEFAULT_SYSTEM_TIMINGS.penguinDanceSec, 5, 60, 1),
    fireworksDurationSec: clampNum(
      tIn.fireworksDurationSec,
      DEFAULT_SYSTEM_TIMINGS.fireworksDurationSec,
      5,
      60,
      1,
    ),
    skyWritingDurationSec: clampNum(
      tIn.skyWritingDurationSec,
      DEFAULT_SYSTEM_TIMINGS.skyWritingDurationSec,
      4,
      30,
      1,
    ),
    fairyBeamDurationSec: clampNum(
      tIn.fairyBeamDurationSec,
      DEFAULT_SYSTEM_TIMINGS.fairyBeamDurationSec,
      0.5,
      4,
      2,
    ),
    decoyToastSec: clampNum(tIn.decoyToastSec, DEFAULT_SYSTEM_TIMINGS.decoyToastSec, 1, 10, 1),
  };

  return {
    passcode,
    portraitImageUrl,
    introSubtitle: clampText(input.introSubtitle, def.introSubtitle, 140),
    skipDeviceGate: typeof input.skipDeviceGate === 'boolean' ? input.skipDeviceGate : def.skipDeviceGate,
    skipIntroSplash: typeof input.skipIntroSplash === 'boolean' ? input.skipIntroSplash : def.skipIntroSplash,
    skipAwakening: typeof input.skipAwakening === 'boolean' ? input.skipAwakening : def.skipAwakening,
    lightingPreset,
    snowMode,
    autoRotate: typeof input.autoRotate === 'boolean' ? input.autoRotate : def.autoRotate,
    santaEnabled: typeof input.santaEnabled === 'boolean' ? input.santaEnabled : def.santaEnabled,
    specialGiftIndex: Math.floor(clampNum(input.specialGiftIndex, def.specialGiftIndex, 0, 9, 0)),
    penguinThoughtText: clampText(input.penguinThoughtText, def.penguinThoughtText, 24),
    skyWritingLine1: clampText(input.skyWritingLine1, def.skyWritingLine1, 60),
    skyWritingLine2: clampText(input.skyWritingLine2, def.skyWritingLine2, 60),
    decoyToastText: clampText(input.decoyToastText, def.decoyToastText, 180),
    snowmanGreetings: rawGreetings.length > 0 ? rawGreetings : def.snowmanGreetings,
    letter,
    memories,
    timings,
  };
}

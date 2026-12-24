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
import {
  DEFAULT_SYSTEM_TIMINGS,
  SYSTEM_TIMING_FIELDS,
  clampTimingNum,
  sanitizeSystemTimings,
  type SystemTimingFieldSpec,
  type SystemTimingsConfig,
} from './systemTimings.ts';

export {
  DEFAULT_SYSTEM_TIMINGS,
  SYSTEM_TIMING_FIELDS,
  sanitizeSystemTimings,
  type SystemTimingFieldSpec,
  type SystemTimingsConfig,
};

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

  const timings = sanitizeSystemTimings(input.timings);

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
    specialGiftIndex: Math.floor(clampTimingNum(input.specialGiftIndex, def.specialGiftIndex, 0, 9, 0)),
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

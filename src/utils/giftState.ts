export type AppStage = 'passcode' | 'intro' | 'scene';

export type LightingPresetId = 'warm-eve' | 'festive-sparkle' | 'arctic-moon';
export type SnowMode = 'gentle' | 'blizzard' | 'off';

export interface GreetingLetter {
  id: string;
  title: string;
  recipient: string;
  sender: string;
  date: string;
  sealColor: 'crimson' | 'gold' | 'emerald' | 'navy';
  body: string;
  eyebrow?: string;
  recipientPrefix?: string;
  leftSubtitle?: string;
  leftFooterText?: string;
  signOffNote?: string;
}

export const DEFAULT_LETTER_DECOR = {
  eyebrow: 'MERRY CHRISTMAS',
  recipientPrefix: 'Gửi đến',
  leftSubtitle: 'Món quà nhỏ chứa đựng lời chúc ấm áp dưới cây thông Noel 3D.',
  leftFooterText: 'Hộp quà số 1 / 1',
  signOffNote: 'Lá thư duy nhất từ hòm thư Giáng sinh 💌',
} as const;

const SEAL_COLOR_SET = new Set<GreetingLetter['sealColor']>(['crimson', 'gold', 'emerald', 'navy']);

function clampRequiredLetterText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function clampOptionalLetterText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, maxLen);
}

/**
 * Sanitizes a GreetingLetter object while preserving optional decorative texts
 * (and allowing the user to intentionally clear optional captions to empty strings).
 */
export function sanitizeGreetingLetter(
  raw: unknown,
  fallback: GreetingLetter,
  overrides?: { senderFallback?: string; recipientFallback?: string; idOverride?: string },
): GreetingLetter {
  const item = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<GreetingLetter>;
  const sealColor =
    typeof item.sealColor === 'string' && SEAL_COLOR_SET.has(item.sealColor as GreetingLetter['sealColor'])
      ? (item.sealColor as GreetingLetter['sealColor'])
      : fallback.sealColor;

  return {
    id: overrides?.idOverride ?? fallback.id,
    title: clampRequiredLetterText(item.title, fallback.title, 80),
    recipient: clampRequiredLetterText(
      item.recipient,
      overrides?.recipientFallback ?? fallback.recipient,
      60,
    ),
    sender: clampRequiredLetterText(
      item.sender,
      overrides?.senderFallback ?? fallback.sender,
      60,
    ),
    date: clampOptionalLetterText(item.date, fallback.date, 40),
    sealColor,
    body: clampRequiredLetterText(item.body, fallback.body, 800),
    eyebrow: clampOptionalLetterText(
      item.eyebrow,
      fallback.eyebrow ?? DEFAULT_LETTER_DECOR.eyebrow,
      60,
    ),
    recipientPrefix: clampOptionalLetterText(
      item.recipientPrefix,
      fallback.recipientPrefix ?? DEFAULT_LETTER_DECOR.recipientPrefix,
      40,
    ),
    leftSubtitle: clampOptionalLetterText(
      item.leftSubtitle,
      fallback.leftSubtitle ?? DEFAULT_LETTER_DECOR.leftSubtitle,
      160,
    ),
    leftFooterText: clampOptionalLetterText(
      item.leftFooterText,
      fallback.leftFooterText ?? DEFAULT_LETTER_DECOR.leftFooterText,
      80,
    ),
    signOffNote: clampOptionalLetterText(
      item.signOffNote,
      fallback.signOffNote ?? DEFAULT_LETTER_DECOR.signOffNote,
      120,
    ),
  };
}

/** Resolves all visible strings of a GreetingLetter for rendering inside LetterModal. */
export function resolveLetterDisplay(
  letter: GreetingLetter,
  index = 0,
  total = 1,
): {
  eyebrow: string;
  recipientLine: string;
  leftSubtitle: string;
  leftFooterLine: string;
  signOffNote: string;
  headerSubline: string;
  signatureLine: string;
} {
  const eyebrow = (letter.eyebrow ?? DEFAULT_LETTER_DECOR.eyebrow).trim();
  const recipientPrefix = (letter.recipientPrefix ?? DEFAULT_LETTER_DECOR.recipientPrefix).trim();
  const recipientLine = recipientPrefix ? `${recipientPrefix} ${letter.recipient}` : letter.recipient;
  const leftSubtitle = (letter.leftSubtitle ?? DEFAULT_LETTER_DECOR.leftSubtitle).trim();
  const defaultFooterPrefix =
    total === 1 ? DEFAULT_LETTER_DECOR.leftFooterText : `Hộp quà số ${index + 1} / ${total}`;
  const leftFooterPrefix = (letter.leftFooterText ?? defaultFooterPrefix).trim();
  const leftFooterLine = [leftFooterPrefix, letter.date.trim()].filter(Boolean).join(' · ');
  const signOffNote = (letter.signOffNote ?? DEFAULT_LETTER_DECOR.signOffNote).trim();
  const headerSubline = [letter.title.trim(), letter.date.trim()].filter(Boolean).join(' · ');
  const cleanSender = letter.sender.trim();
  const signatureLine = cleanSender
    ? cleanSender.includes('✦')
      ? cleanSender
      : `✦ ${cleanSender} ✦`
    : '';

  return {
    eyebrow,
    recipientLine,
    leftSubtitle,
    leftFooterLine,
    signOffNote,
    headerSubline,
    signatureLine,
  };
}

export interface MemoryPhoto {
  id: string;
  title: string;
  date: string;
  location: string;
  caption: string;
  artKey: string;
  customImageUrl?: string;
}

export interface PasscodeState {
  code: string;
  status: 'idle' | 'error' | 'unlocked';
  attempts: number;
}

export const SECRET_PASSCODE = '2512';
export const INTRO_DURATION_MS = 10500;

export const SNOWMAN_GREETINGS: readonly string[] = [
  'Xin chào, người bạn thân mến!',
  'Chúc bạn một Giáng sinh thật vui vẻ!',
  'Nhấn vào ảnh trên cây để xem kỷ niệm nhé',
  'Mở từng hộp quà quanh cây để đọc 12 lời chúc nha',
  'Chúc hội bạn một đêm Noel thật ấm áp và nhiều tiếng cười!',
];

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  skyTop: string;
  skyBottom: string;
  fogHex: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  starIntensity: number;
  fairySpeed: number;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  'warm-eve': {
    id: 'warm-eve',
    label: 'Đêm Ấm Áp',
    skyTop: '#050b1e',
    skyBottom: '#050b1e',
    fogHex: 0x050b1e,
    keyColor: 0xb8c8ff,
    keyIntensity: 0.8,
    hemiSky: 0x7088cc,
    hemiGround: 0x1a2040,
    hemiIntensity: 0.95,
    starIntensity: 1.5,
    fairySpeed: 1.0,
  },
  'festive-sparkle': {
    id: 'festive-sparkle',
    label: 'Lễ Hội Rực Rỡ',
    skyTop: '#0b1033',
    skyBottom: '#1f235e',
    fogHex: 0x161c4a,
    keyColor: 0xffd599,
    keyIntensity: 1.65,
    hemiSky: 0x99b8ff,
    hemiGround: 0x2b1f3b,
    hemiIntensity: 0.85,
    starIntensity: 3.4,
    fairySpeed: 2.2,
  },
  'arctic-moon': {
    id: 'arctic-moon',
    label: 'Đêm Tuyết Xanh',
    skyTop: '#031527',
    skyBottom: '#0e3759',
    fogHex: 0x0b2a47,
    keyColor: 0xd8ecff,
    keyIntensity: 1.35,
    hemiSky: 0x8fd3ff,
    hemiGround: 0x172b3d,
    hemiIntensity: 0.8,
    starIntensity: 2.2,
    fairySpeed: 0.65,
  },
};

export const INITIAL_LETTERS: GreetingLetter[] = [
  {
    id: 'letter-1',
    title: 'Giáng Sinh An Lành Nha!',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'crimson',
    body: 'Chúc bạn một mùa Giáng sinh thật ấm áp, vui vẻ và tràn ngập tiếng cười!',
    eyebrow: DEFAULT_LETTER_DECOR.eyebrow,
    recipientPrefix: DEFAULT_LETTER_DECOR.recipientPrefix,
    leftSubtitle: DEFAULT_LETTER_DECOR.leftSubtitle,
    leftFooterText: DEFAULT_LETTER_DECOR.leftFooterText,
    signOffNote: DEFAULT_LETTER_DECOR.signOffNote,
  },
  {
    id: 'letter-2',
    title: 'Điều Ước Đêm Noel',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'gold',
    body: 'Chúc mọi điều ước đêm Noel của bạn sớm thành hiện thực thật rực rỡ!',
  },
  {
    id: 'letter-3',
    title: 'Luôn Tươi Cười Nhé',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'emerald',
    body: 'Chúc bạn mùa đông này luôn khỏe mạnh, ấm áp và lúc nào cũng tươi cười nhé!',
  },
  {
    id: 'letter-4',
    title: 'Vận May Gõ Cửa',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'navy',
    body: 'Chúc bạn đi đâu cũng gặp may mắn, làm gì cũng suôn sẻ và hanh thông!',
  },
  {
    id: 'letter-5',
    title: 'Tình Bạn Bền Chặt',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'crimson',
    body: 'Cảm ơn bạn đã luôn đồng hành suốt năm qua, chúc tình bạn tụi mình mãi bền chặt!',
  },
  {
    id: 'letter-6',
    title: 'Đêm Noel Thật Chill',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'gold',
    body: 'Tạm gác hết deadline lại và tận hưởng một đêm Giáng sinh thật chill nha bạn!',
  },
  {
    id: 'letter-7',
    title: 'Năm Mới Bứt Phá',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'emerald',
    body: 'Chúc bạn năm mới học tập và công việc đều bứt phá, gặt hái thật nhiều thành tích!',
  },
  {
    id: 'letter-8',
    title: 'Mỗi Ngày Một Niềm Vui',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'navy',
    body: 'Chúc mỗi ngày sắp tới của bạn đều nhẹ nhàng, bình an và đầy ắp niềm vui bất ngờ!',
  },
  {
    id: 'letter-9',
    title: 'Nhớ Mặc Ấm Nha',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'crimson',
    body: 'Trời lạnh rồi, nhớ mặc thật ấm, ăn ngon ngủ kỹ và giữ gìn sức khỏe nhé bạn thân!',
  },
  {
    id: 'letter-10',
    title: 'Thêm Nhiều Kỷ Niệm',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'gold',
    body: 'Chúc hội mình năm tới có thêm thật nhiều chuyến đi vui và kỷ niệm khó quên!',
  },
  {
    id: 'letter-11',
    title: 'Tài Lộc Đầy Túi',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'emerald',
    body: 'Chúc bạn đón năm mới tinh thần phơi phới, túi tiền rủng rỉnh và vạn sự như ý!',
  },
  {
    id: 'letter-12',
    title: 'Merry Christmas!',
    recipient: 'Bạn thân mến',
    sender: 'Lê Kim Lâm',
    date: '25 Tháng 12',
    sealColor: 'navy',
    body: 'Merry Christmas, chúc người bạn tuyệt vời của mình có một mùa lễ hội thật đáng nhớ!',
  },
];

export const INITIAL_MEMORIES: MemoryPhoto[] = [
  {
    id: 'mem-1',
    title: 'Phố Đèn Lồng Đêm Đông',
    date: '18/12/2025',
    location: 'Con phố mùa lễ hội',
    caption: 'Buổi tối dạo bước dưới hàng đèn vàng ấm áp, tiếng cười vang giữa làn gió lạnh đầu đông.',
    artKey: 'lantern-street',
  },
  {
    id: 'mem-2',
    title: 'Bên Lò Sưởi Ấm Áp',
    date: '20/12/2025',
    location: 'Góc nhỏ bình yên',
    caption: 'Mùi quế thơm lừng, hai tách ca cao nóng bốc khói và ánh lửa tí tách bên cây thông nhỏ.',
    artKey: 'cozy-fireplace',
  },
  {
    id: 'mem-3',
    title: 'Đêm Trượt Băng Dưới Trăng',
    date: '22/12/2025',
    location: 'Quảng trường tuyết trắng',
    caption: 'Ánh trăng tròn chiếu xuống mặt băng lấp lánh, khoảnh khắc nắm tay nhau giữa mưa tuyết nhẹ.',
    artKey: 'moonlit-skating',
  },
  {
    id: 'mem-4',
    title: 'Chợ Giáng Sinh Rực Rỡ',
    date: '23/12/2025',
    location: 'Làng gỗ mùa đông',
    caption: 'Những gian hàng gỗ phủ tuyết, bánh gừng ngọt ngào và giai điệu chuông ngân rộn ràng.',
    artKey: 'christmas-market',
  },
  {
    id: 'mem-5',
    title: 'Ngôi Nhà Gỗ Giữa Rừng Thông',
    date: '24/12/2025',
    location: 'Đồi thông tuyết phủ',
    caption: 'Ánh đèn hắt ra từ ô cửa sổ nhỏ giữa rừng thông phủ đầy tuyết trắng thanh bình.',
    artKey: 'pine-cabin',
  },
  {
    id: 'mem-6',
    title: 'Khoảnh Khắc Đêm Giao Mùa',
    date: '25/12/2025',
    location: 'Dưới bầu trời đầy sao',
    caption: 'Cùng nhau ngước nhìn ngôi sao sáng nhất và trao nhau món quà chứa đầy yêu thương.',
    artKey: 'starry-wish',
  },
];

export function createInitialPasscodeState(): PasscodeState {
  return {
    code: '',
    status: 'idle',
    attempts: 0,
  };
}

export function applyPasscodeDigit(
  state: PasscodeState,
  digit: string,
  expectedPasscode: string = SECRET_PASSCODE,
): PasscodeState {
  if (state.status === 'unlocked') return state;
  if (!/^[0-9]$/.test(digit)) return state;
  const target = /^[0-9]{4}$/.test(expectedPasscode) ? expectedPasscode : SECRET_PASSCODE;
  const baseCode = state.status === 'error' ? '' : state.code;
  if (baseCode.length >= target.length) return state;

  const nextCode = baseCode + digit;
  if (nextCode.length < target.length) {
    return {
      code: nextCode,
      status: 'idle',
      attempts: state.attempts,
    };
  }

  if (nextCode === target) {
    return {
      code: nextCode,
      status: 'unlocked',
      attempts: state.attempts + 1,
    };
  }

  return {
    code: nextCode,
    status: 'error',
    attempts: state.attempts + 1,
  };
}

export function applyPasscodeBackspace(state: PasscodeState): PasscodeState {
  if (state.status === 'unlocked') return state;
  if (state.status === 'error') {
    return { code: '', status: 'idle', attempts: state.attempts };
  }
  return {
    code: state.code.slice(0, -1),
    status: 'idle',
    attempts: state.attempts,
  };
}

export function applyPasscodeClear(state: PasscodeState): PasscodeState {
  if (state.status === 'unlocked') return state;
  return {
    code: '',
    status: 'idle',
    attempts: state.attempts,
  };
}

export function resolveInitialStage(search: string): AppStage {
  const params = new URLSearchParams(search);
  if (params.get('autostart') === '1') {
    return 'scene';
  }
  if (params.get('stage') === 'intro') {
    return 'intro';
  }
  return 'passcode';
}

export function nextLightingPreset(current: LightingPresetId): LightingPresetId {
  const order: LightingPresetId[] = ['warm-eve', 'festive-sparkle', 'arctic-moon'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}

export function nextSnowMode(current: SnowMode): SnowMode {
  const order: SnowMode[] = ['gentle', 'blizzard', 'off'];
  const idx = order.indexOf(current);
  return order[(idx + 1) % order.length];
}

export function nextSnowmanGreetingIndex(currentIndex: number): number {
  return (currentIndex + 1) % SNOWMAN_GREETINGS.length;
}

export type SceneShortcutAction =
  | 'toggle-controls'
  | 'toggle-letters'
  | 'toggle-album'
  | 'cycle-lighting'
  | 'cycle-snow'
  | 'toggle-rotate'
  | 'reset-camera'
  | 'toggle-audio'
  | 'cycle-snowman'
  | 'return-lock'
  | 'close-modal';

export const SCENE_SHORTCUTS: Readonly<Record<Exclude<SceneShortcutAction, 'close-modal'>, string>> = {
  'toggle-controls': 'L',
  'toggle-letters': 'T',
  'toggle-album': 'A',
  'cycle-lighting': 'D',
  'cycle-snow': 'S',
  'toggle-rotate': 'R',
  'reset-camera': 'C',
  'toggle-audio': 'M',
  'cycle-snowman': 'G',
  'return-lock': 'K',
};

export function resolveSceneShortcut(
  key: string,
  hasOpenModal: boolean,
): SceneShortcutAction | null {
  if (key === 'Escape') {
    return hasOpenModal ? 'close-modal' : null;
  }

  const normalized = key.toLowerCase();
  if (hasOpenModal) {
    if (normalized === 't') return 'toggle-letters';
    if (normalized === 'a') return 'toggle-album';
    return null;
  }

  switch (normalized) {
    case 'l':
      return 'toggle-controls';
    case 't':
      return 'toggle-letters';
    case 'a':
      return 'toggle-album';
    case 'd':
      return 'cycle-lighting';
    case 's':
      return 'cycle-snow';
    case 'r':
      return 'toggle-rotate';
    case 'c':
      return 'reset-camera';
    case 'm':
      return 'toggle-audio';
    case 'g':
      return 'cycle-snowman';
    case 'k':
      return 'return-lock';
    default:
      return null;
  }
}

export function validateNewLetter(input: {
  title: string;
  recipient: string;
  sender: string;
  body: string;
}): { valid: boolean; error?: string } {
  if (!input.title.trim()) {
    return { valid: false, error: 'Vui lòng nhập tiêu đề bức thư.' };
  }
  if (!input.recipient.trim()) {
    return { valid: false, error: 'Vui lòng nhập tên người nhận.' };
  }
  if (!input.body.trim() || input.body.trim().length < 5) {
    return { valid: false, error: 'Vui lòng viết lời chúc ít nhất 5 ký tự.' };
  }
  return { valid: true };
}

export function validateNewMemory(input: {
  title: string;
  caption: string;
}): { valid: boolean; error?: string } {
  if (!input.title.trim()) {
    return { valid: false, error: 'Vui lòng đặt tên cho kỷ niệm.' };
  }
  if (!input.caption.trim()) {
    return { valid: false, error: 'Vui lòng thêm đôi dòng mô tả kỷ niệm.' };
  }
  return { valid: true };
}

export const STORAGE_KEYS = {
  letters: 'christmas_gift_3d_letters_v4',
  memories: 'christmas_gift_3d_memories_v1',
} as const;

export function parseStoredLetters(raw: string | null): GreetingLetter[] {
  if (!raw) return INITIAL_LETTERS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_LETTERS;
    const valid = parsed.filter(
      (item): item is GreetingLetter =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.body === 'string' &&
        ['crimson', 'gold', 'emerald', 'navy'].includes(item.sealColor),
    );
    return valid.length > 0 ? valid : INITIAL_LETTERS;
  } catch {
    return INITIAL_LETTERS;
  }
}

export function parseStoredMemories(raw: string | null): MemoryPhoto[] {
  if (!raw) return INITIAL_MEMORIES;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_MEMORIES;
    const valid = parsed.filter(
      (item): item is MemoryPhoto =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.artKey === 'string',
    );
    return valid.length > 0 ? valid : INITIAL_MEMORIES;
  } catch {
    return INITIAL_MEMORIES;
  }
}

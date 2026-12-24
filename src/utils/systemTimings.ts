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

export interface SystemTimingFieldSpec {
  key: keyof SystemTimingsConfig;
  label: string;
  desc: string;
  min: number;
  max: number;
  step: number;
}

export const SYSTEM_TIMING_FIELDS: SystemTimingFieldSpec[] = [
  {
    key: 'introDurationSec',
    label: 'Thời lượng Intro (Cánh cửa cổ tích)',
    desc: 'Tổng thời gian hiệu ứng cánh cửa mở ra trước khi vào cây thông 3D.',
    min: 2,
    max: 15,
    step: 0.1,
  },
  {
    key: 'awakeningDurationSec',
    label: 'Thời lượng Awakening (Sao rơi & bừng sáng)',
    desc: 'Thời gian ngôi sao băng chạy thắp sáng cây thông khi vừa vào cảnh 3D.',
    min: 3,
    max: 25,
    step: 0.1,
  },
  {
    key: 'santaDelaySec',
    label: 'Độ trễ trước khi Ông già Noel cất cánh',
    desc: 'Khoảng chờ từ lúc xong Awakening đến lúc tuần lộc bay lượt đầu tiên.',
    min: 0,
    max: 30,
    step: 0.5,
  },
  {
    key: 'santaFlightSec',
    label: 'Thời lượng mỗi lượt bay Ông già Noel',
    desc: 'Thời gian cỗ xe tuần lộc bay ngang bầu trời mỗi lượt.',
    min: 8,
    max: 45,
    step: 0.5,
  },
  {
    key: 'santaPauseSec',
    label: 'Thời gian nghỉ giữa 2 lượt bay Ông già Noel',
    desc: 'Khoảng nghỉ trên bầu trời trước khi cỗ xe tuần lộc quay lại.',
    min: 2,
    max: 60,
    step: 0.5,
  },
  {
    key: 'penguinGuideSec',
    label: 'Thời lượng chim cánh cụt chỉ mũi tên "Mở quà!"',
    desc: 'Bao lâu thì mũi tên vàng + bong bóng chữ phía trên chú chim cánh cụt chỉ hộp quà sẽ biến mất.',
    min: 2,
    max: 30,
    step: 0.5,
  },
  {
    key: 'penguinDanceSec',
    label: 'Thời lượng vũ điệu chim cánh cụt ăn mừng',
    desc: 'Thời gian đàn chim cánh cụt tụ họp nhảy múa quanh cây thông khi mở hộp quà đặc biệt.',
    min: 5,
    max: 60,
    step: 0.5,
  },
  {
    key: 'fireworksDurationSec',
    label: 'Thời lượng bắn pháo hoa 3D',
    desc: 'Thời gian pháo hoa nở rộ trên bầu trời đêm khi mở hộp quà đặc biệt.',
    min: 5,
    max: 60,
    step: 0.5,
  },
  {
    key: 'skyWritingDurationSec',
    label: 'Thời lượng hiện chữ viết tay trên bầu trời',
    desc: 'Thời gian dòng chữ Merry Christmas & ngày tháng hiển thị rồi tự tan dần.',
    min: 4,
    max: 30,
    step: 0.5,
  },
  {
    key: 'fairyBeamDurationSec',
    label: 'Thời lượng tia sáng tiên (hộp quà / hòm thư)',
    desc: 'Thời gian vệt sáng vàng bay từ hộp quà đặc biệt hoặc hòm thư lên giữa màn hình.',
    min: 0.5,
    max: 4,
    step: 0.05,
  },
  {
    key: 'decoyToastSec',
    label: 'Thời lượng hiện thông báo hộp quà phụ',
    desc: 'Thời gian hiển thị dòng nhắc nhẹ khi người xem bấm vào hộp quà thường.',
    min: 1,
    max: 10,
    step: 0.2,
  },
];

export function clampTimingNum(
  raw: unknown,
  fallback: number,
  min: number,
  max: number,
  decimals = 2,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const clamped = Math.min(max, Math.max(min, raw));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

export function sanitizeSystemTimings(raw: unknown): SystemTimingsConfig {
  const tIn = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<SystemTimingsConfig>;
  return {
    introDurationSec: clampTimingNum(tIn.introDurationSec, DEFAULT_SYSTEM_TIMINGS.introDurationSec, 2, 15, 1),
    awakeningDurationSec: clampTimingNum(
      tIn.awakeningDurationSec,
      DEFAULT_SYSTEM_TIMINGS.awakeningDurationSec,
      3,
      25,
      1,
    ),
    santaDelaySec: clampTimingNum(tIn.santaDelaySec, DEFAULT_SYSTEM_TIMINGS.santaDelaySec, 0, 30, 1),
    santaFlightSec: clampTimingNum(tIn.santaFlightSec, DEFAULT_SYSTEM_TIMINGS.santaFlightSec, 8, 45, 1),
    santaPauseSec: clampTimingNum(tIn.santaPauseSec, DEFAULT_SYSTEM_TIMINGS.santaPauseSec, 2, 60, 1),
    penguinGuideSec: clampTimingNum(tIn.penguinGuideSec, DEFAULT_SYSTEM_TIMINGS.penguinGuideSec, 2, 30, 1),
    penguinDanceSec: clampTimingNum(tIn.penguinDanceSec, DEFAULT_SYSTEM_TIMINGS.penguinDanceSec, 5, 60, 1),
    fireworksDurationSec: clampTimingNum(
      tIn.fireworksDurationSec,
      DEFAULT_SYSTEM_TIMINGS.fireworksDurationSec,
      5,
      60,
      1,
    ),
    skyWritingDurationSec: clampTimingNum(
      tIn.skyWritingDurationSec,
      DEFAULT_SYSTEM_TIMINGS.skyWritingDurationSec,
      4,
      30,
      1,
    ),
    fairyBeamDurationSec: clampTimingNum(
      tIn.fairyBeamDurationSec,
      DEFAULT_SYSTEM_TIMINGS.fairyBeamDurationSec,
      0.5,
      4,
      2,
    ),
    decoyToastSec: clampTimingNum(tIn.decoyToastSec, DEFAULT_SYSTEM_TIMINGS.decoyToastSec, 1, 10, 1),
  };
}

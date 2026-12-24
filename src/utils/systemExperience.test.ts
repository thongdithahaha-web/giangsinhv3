import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SYSTEM_TIMINGS,
  createDefaultSystemExperienceConfig,
  sanitizeSystemExperienceConfig,
} from './systemExperience.ts';
import { INITIAL_MEMORIES, SECRET_PASSCODE } from './giftState.ts';

test('createDefaultSystemExperienceConfig returns valid defaults matching baseline scene', () => {
  const def = createDefaultSystemExperienceConfig();
  assert.equal(def.passcode, SECRET_PASSCODE);
  assert.equal(def.specialGiftIndex, 1);
  assert.equal(def.memories.length, INITIAL_MEMORIES.length);
  assert.deepEqual(def.timings, DEFAULT_SYSTEM_TIMINGS);
  assert.equal(def.penguinThoughtText, 'Mở quà!');
  assert.equal(def.skyWritingLine1, 'Merry Christmas');
  assert.equal(def.skyWritingLine2, '25 Tháng 12 Năm 2026');
});

test('sanitizeSystemExperienceConfig falls back cleanly on null or invalid inputs', () => {
  const sanitized = sanitizeSystemExperienceConfig(null);
  assert.deepEqual(sanitized, createDefaultSystemExperienceConfig());

  const badPasscode = sanitizeSystemExperienceConfig({
    passcode: 'abc',
    portraitImageUrl: 'javascript:alert(1)',
    lightingPreset: 'invalid-preset',
    snowMode: 'invalid-snow',
    specialGiftIndex: 99,
    snowmanGreetings: ['   ', ''],
  });

  assert.equal(badPasscode.passcode, SECRET_PASSCODE);
  assert.equal(badPasscode.portraitImageUrl, '');
  assert.equal(badPasscode.lightingPreset, 'warm-eve');
  assert.equal(badPasscode.snowMode, 'gentle');
  assert.equal(badPasscode.specialGiftIndex, 9);
  assert.equal(badPasscode.snowmanGreetings.length, createDefaultSystemExperienceConfig().snowmanGreetings.length);
});

test('sanitizeSystemExperienceConfig clamps all 11 timing fields within safe bounds', () => {
  const clamped = sanitizeSystemExperienceConfig({
    timings: {
      introDurationSec: 0.1,
      awakeningDurationSec: 999,
      santaDelaySec: -5,
      santaFlightSec: 12.5,
      santaPauseSec: 200,
      penguinGuideSec: 1,
      penguinDanceSec: 30,
      fireworksDurationSec: 120,
      skyWritingDurationSec: 1,
      fairyBeamDurationSec: 9,
      decoyToastSec: 0,
    },
  });

  assert.equal(clamped.timings.introDurationSec, 2);
  assert.equal(clamped.timings.awakeningDurationSec, 25);
  assert.equal(clamped.timings.santaDelaySec, 0);
  assert.equal(clamped.timings.santaFlightSec, 12.5);
  assert.equal(clamped.timings.santaPauseSec, 60);
  assert.equal(clamped.timings.penguinGuideSec, 2);
  assert.equal(clamped.timings.penguinDanceSec, 30);
  assert.equal(clamped.timings.fireworksDurationSec, 60);
  assert.equal(clamped.timings.skyWritingDurationSec, 4);
  assert.equal(clamped.timings.fairyBeamDurationSec, 4);
  assert.equal(clamped.timings.decoyToastSec, 1);
});

test('sanitizeSystemExperienceConfig preserves valid custom letter, 6 memories, toggles, and safe URLs', () => {
  const custom = sanitizeSystemExperienceConfig({
    passcode: '1225',
    portraitImageUrl: 'https://example.com/portrait.jpg',
    introSubtitle: 'Lời chào đặc biệt',
    skipDeviceGate: true,
    skipIntroSplash: true,
    skipAwakening: true,
    lightingPreset: 'arctic-moon',
    snowMode: 'blizzard',
    autoRotate: false,
    santaEnabled: false,
    specialGiftIndex: 4,
    penguinThoughtText: 'Quà đây nè!',
    skyWritingLine1: 'Chúc Mừng Giáng Sinh',
    skyWritingLine2: '24/12/2026',
    decoyToastText: 'Thử hộp khác nhé!',
    snowmanGreetings: ['Chào cậu!', 'Giáng sinh vui vẻ!'],
    letter: {
      title: 'Thư Đêm Đông',
      recipientPrefix: 'Kính gửi',
      recipient: 'Bạn Hiền',
      sender: 'Astrix',
      date: '25/12/2026',
      eyebrow: 'WINTER WISH',
      leftSubtitle: 'Lời chúc chân thành nhất.',
      leftFooterText: 'Lá thư số 1',
      signOffNote: 'Gửi trọn yêu thương 🎄',
      sealColor: 'gold',
      body: 'Chúc bình an và hạnh phúc.',
    },
    memories: INITIAL_MEMORIES.map((m, idx) => ({
      ...m,
      title: `Kỷ niệm ${idx + 1}`,
      date: `0${idx + 1}/12`,
      location: `Đà Lạt ${idx + 1}`,
      caption: `Ghi chú ${idx + 1}`,
      artKey: 'starry-wish',
      customImageUrl: idx === 0 ? 'https://example.com/mem1.jpg' : 'javascript:bad()',
    })),
  });

  assert.equal(custom.passcode, '1225');
  assert.equal(custom.portraitImageUrl, 'https://example.com/portrait.jpg');
  assert.equal(custom.skipDeviceGate, true);
  assert.equal(custom.skipIntroSplash, true);
  assert.equal(custom.skipAwakening, true);
  assert.equal(custom.autoRotate, false);
  assert.equal(custom.santaEnabled, false);
  assert.equal(custom.specialGiftIndex, 4);
  assert.equal(custom.letter.sealColor, 'gold');
  assert.equal(custom.letter.sender, 'Astrix');
  assert.equal(custom.letter.recipientPrefix, 'Kính gửi');
  assert.equal(custom.letter.eyebrow, 'WINTER WISH');
  assert.equal(custom.letter.leftSubtitle, 'Lời chúc chân thành nhất.');
  assert.equal(custom.letter.leftFooterText, 'Lá thư số 1');
  assert.equal(custom.letter.signOffNote, 'Gửi trọn yêu thương 🎄');
  assert.equal(custom.memories[0].customImageUrl, 'https://example.com/mem1.jpg');
  assert.equal(custom.memories[0].date, '01/12');
  assert.equal(custom.memories[0].location, 'Đà Lạt 1');
  assert.equal(custom.memories[1].customImageUrl, undefined);
});

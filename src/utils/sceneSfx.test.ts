import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_SFX_SLOTS,
  SANTA_SPEECH_TEXT,
  buildSantaTtsUrl,
  collectAwakeningSfxCues,
  collectIntroSfxCues,
  createDefaultSfxConfig,
  extractSpokenSantaLine,
  isSfxSlotEnabled,
  normalizeSfxVolume,
  pickBestVietnameseVoiceIndex,
  resolveSfxSlotVolume,
  shouldShowSantaSpeech,
  shouldTriggerSantaPassSfx,
  type AwakeningSfxState,
  type IntroSfxFiredState,
} from './sceneSfx';
import { computeEffectiveMusicVolume } from './christmasAudio';

test('collectIntroSfxCues fires fairy-conjure, key-unlock, and door-open exactly once in sequence', () => {
  const fired: IntroSfxFiredState = {
    fairyConjure: false,
    keyUnlock: false,
    doorOpen: false,
  };

  assert.deepEqual(
    collectIntroSfxCues({ keyMagicRingAlpha: 0.02, keyUnlockFlash: 0, doorOpenProgress: 0 }, fired),
    [],
  );
  assert.deepEqual(
    collectIntroSfxCues({ keyMagicRingAlpha: 0.4, keyUnlockFlash: 0, doorOpenProgress: 0 }, fired),
    ['fairy-conjure'],
  );
  assert.deepEqual(
    collectIntroSfxCues({ keyMagicRingAlpha: 0.7, keyUnlockFlash: 0.5, doorOpenProgress: 0 }, fired),
    ['key-unlock'],
  );
  assert.deepEqual(
    collectIntroSfxCues({ keyMagicRingAlpha: 0, keyUnlockFlash: 0, doorOpenProgress: 0.15 }, fired),
    ['door-open'],
  );
  assert.deepEqual(
    collectIntroSfxCues({ keyMagicRingAlpha: 0.9, keyUnlockFlash: 0.9, doorOpenProgress: 0.9 }, fired),
    [],
  );
});

test('collectAwakeningSfxCues emits signature sparkles, autograph sweep, shake ticks, and burst once', () => {
  const state: AwakeningSfxState = {
    lastSparkleBucket: -1,
    autographTriggered: false,
    lastShakeBucket: -1,
    burstTriggered: false,
  };

  assert.deepEqual(
    collectAwakeningSfxCues(
      { phase: 'writing', signatureProgress: 0.12, shakeIntensity: 0, elapsedSec: 2.8 },
      state,
    ),
    ['signature-sparkle'],
  );

  assert.deepEqual(
    collectAwakeningSfxCues(
      { phase: 'writing', signatureProgress: 0.65, shakeIntensity: 0, elapsedSec: 5.0 },
      state,
    ),
    ['signature-sparkle', 'autograph-sweep'],
  );

  assert.deepEqual(
    collectAwakeningSfxCues(
      { phase: 'shaking', signatureProgress: 1, shakeIntensity: 0.5, elapsedSec: 9.2 },
      state,
    ),
    ['star-shake'],
  );

  assert.deepEqual(
    collectAwakeningSfxCues(
      { phase: 'bursting', signatureProgress: 1, shakeIntensity: 0, elapsedSec: 10.2 },
      state,
    ),
    ['star-burst'],
  );
  assert.deepEqual(
    collectAwakeningSfxCues(
      { phase: 'bursting', signatureProgress: 1, shakeIntensity: 0, elapsedSec: 10.5 },
      state,
    ),
    [],
  );
});

test('Santa speech bubble, sleigh-pass SFX, Vietnamese voice selection, and spoken line stripping', () => {
  assert.equal(CUSTOM_SFX_SLOTS.length, 8);
  assert.equal(
    CUSTOM_SFX_SLOTS.some((slot) => slot.id === 'keypadUnlock'),
    true,
  );
  assert.equal(
    CUSTOM_SFX_SLOTS.some((slot) => slot.id === 'fireworks'),
    true,
  );
  assert.equal(createDefaultSfxConfig().enabled, true);
  assert.equal(normalizeSfxVolume(1.5), 1);
  assert.equal(normalizeSfxVolume(-0.2), 0);

  assert.equal(SANTA_SPEECH_TEXT, 'Ho ho ho! Hãy nhận những hộp quà này nhé!');
  assert.equal(
    extractSpokenSantaLine('Ho ho ho! Hãy nhận những hộp quà này nhé!'),
    'Hãy nhận những hộp quà này nhé!',
  );

  assert.equal(
    pickBestVietnameseVoiceIndex([
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'vi-VN', name: 'Generic Vietnamese' },
      { lang: 'vi-VN', name: 'Microsoft NamMinh Online (Natural)' },
    ]),
    2,
  );

  assert.equal(shouldShowSantaSpeech(true, 0, 0.04), false);
  assert.equal(shouldShowSantaSpeech(true, 0, 0.25), true);
  assert.equal(shouldShowSantaSpeech(true, 0, 0.8), false);

  assert.equal(shouldTriggerSantaPassSfx(true, 0, 0.12, -1), true);
  assert.equal(shouldTriggerSantaPassSfx(true, 0, 0.25, 0), false);
  assert.equal(shouldTriggerSantaPassSfx(true, 1, 0.15, 0), true);
});

test('per-slot enable/volume helpers and Santa TTS URL builder behave safely', () => {
  const cfg = createDefaultSfxConfig();
  assert.equal(isSfxSlotEnabled(cfg, 'giftOpen'), true);
  assert.equal(resolveSfxSlotVolume(cfg, 'giftOpen'), 0.88);

  const customized = {
    ...cfg,
    slotEnabled: { giftOpen: false, santaVoice: true },
    slotVolumes: { giftOpen: 0.45, santaVoice: 0.5, santaSleigh: 2.5, doorOpen: -0.5 },
  };
  assert.equal(isSfxSlotEnabled(customized, 'giftOpen'), false);
  assert.equal(isSfxSlotEnabled(customized, 'doorOpen'), true);
  assert.equal(resolveSfxSlotVolume(customized, 'giftOpen'), 0);
  assert.equal(resolveSfxSlotVolume(customized, 'santaVoice'), 0.44);
  assert.equal(resolveSfxSlotVolume(customized, 'santaSleigh'), 0.88);
  assert.equal(resolveSfxSlotVolume(customized, 'doorOpen'), 0);

  const ttsUrl = buildSantaTtsUrl('Ho ho ho! Hãy nhận những hộp quà này nhé!');
  assert.equal(
    ttsUrl,
    `/api/tts/santa?text=${encodeURIComponent('Hãy nhận những hộp quà này nhé!')}`,
  );
  assert.equal(
    buildSantaTtsUrl('   '),
    `/api/tts/santa?text=${encodeURIComponent('Hãy nhận những hộp quà này nhé!')}`,
  );
});

test('computeEffectiveMusicVolume ducks background music to the lowest active event/modal scale', () => {
  const ducks = new Map<string, number>();
  assert.equal(computeEffectiveMusicVolume(0.8, ducks), 0.8);

  ducks.set('modal', 0.25);
  assert.equal(computeEffectiveMusicVolume(0.8, ducks), 0.2);

  ducks.set('sfx-event', 0.2);
  assert.equal(computeEffectiveMusicVolume(0.8, ducks), 0.16);

  ducks.delete('sfx-event');
  assert.equal(computeEffectiveMusicVolume(0.8, ducks), 0.2);

  ducks.delete('modal');
  assert.equal(computeEffectiveMusicVolume(0.8, ducks), 0.8);
});

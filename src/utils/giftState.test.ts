import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECRET_PASSCODE,
  createInitialPasscodeState,
  applyPasscodeDigit,
  applyPasscodeBackspace,
  applyPasscodeClear,
  resolveInitialStage,
  nextLightingPreset,
  nextSnowMode,
  nextSnowmanGreetingIndex,
  validateNewLetter,
  validateNewMemory,
  parseStoredLetters,
  parseStoredMemories,
  resolveSceneShortcut,
  resolveLetterDisplay,
  sanitizeGreetingLetter,
  DEFAULT_LETTER_DECOR,
  INITIAL_LETTERS,
  INITIAL_MEMORIES,
  SNOWMAN_GREETINGS,
} from './giftState';

test('entering 2512 unlocks passcode state', () => {
  let state = createInitialPasscodeState();
  for (const ch of SECRET_PASSCODE) {
    state = applyPasscodeDigit(state, ch);
  }
  assert.equal(state.code, '2512');
  assert.equal(state.status, 'unlocked');
  assert.equal(state.attempts, 1);
});

test('entering wrong 4-digit passcode sets error and next digit resets cleanly', () => {
  let state = createInitialPasscodeState();
  for (const ch of '1234') {
    state = applyPasscodeDigit(state, ch);
  }
  assert.equal(state.status, 'error');
  assert.equal(state.code, '1234');

  state = applyPasscodeDigit(state, '2');
  assert.equal(state.status, 'idle');
  assert.equal(state.code, '2');
});

test('backspace and clear update passcode digits properly', () => {
  let state = createInitialPasscodeState();
  state = applyPasscodeDigit(state, '2');
  state = applyPasscodeDigit(state, '5');
  state = applyPasscodeBackspace(state);
  assert.equal(state.code, '2');
  state = applyPasscodeClear(state);
  assert.equal(state.code, '');
  assert.equal(state.status, 'idle');
});

test('resolveInitialStage honors autostart=1 and defaults to passcode', () => {
  assert.equal(resolveInitialStage(''), 'passcode');
  assert.equal(resolveInitialStage('?autostart=1'), 'scene');
  assert.equal(resolveInitialStage('?stage=intro'), 'intro');
});

test('lighting, snow, and snowman greeting cycles wrap around', () => {
  assert.equal(nextLightingPreset('warm-eve'), 'festive-sparkle');
  assert.equal(nextLightingPreset('festive-sparkle'), 'arctic-moon');
  assert.equal(nextLightingPreset('arctic-moon'), 'warm-eve');

  assert.equal(nextSnowMode('gentle'), 'blizzard');
  assert.equal(nextSnowMode('blizzard'), 'off');
  assert.equal(nextSnowMode('off'), 'gentle');

  assert.equal(nextSnowmanGreetingIndex(SNOWMAN_GREETINGS.length - 1), 0);
});

test('letter and memory form validation rejects blank input and accepts complete input', () => {
  assert.equal(
    validateNewLetter({ title: '', recipient: 'Lan', sender: 'Minh', body: 'Chúc Giáng sinh vui vẻ!' }).valid,
    false,
  );
  assert.equal(
    validateNewLetter({ title: 'Noel', recipient: 'Lan', sender: 'Minh', body: 'Hi' }).valid,
    false,
  );
  assert.equal(
    validateNewLetter({ title: 'Thư Noel', recipient: 'Lan', sender: 'Minh', body: 'Chúc bạn Giáng sinh an lành!' }).valid,
    true,
  );

  assert.equal(validateNewMemory({ title: '', caption: 'Đẹp quá' }).valid, false);
  assert.equal(validateNewMemory({ title: 'Đêm tuyết', caption: 'Kỷ niệm đáng nhớ' }).valid, true);
});

test('storage parsers gracefully fall back on malformed JSON and preserve valid data', () => {
  assert.equal(parseStoredLetters('not-json').length, INITIAL_LETTERS.length);
  assert.equal(parseStoredMemories(null).length, INITIAL_MEMORIES.length);

  const customLetter = [{ ...INITIAL_LETTERS[0], id: 'custom-1', title: 'Custom' }];
  assert.equal(parseStoredLetters(JSON.stringify(customLetter))[0].title, 'Custom');
});

test('resolveSceneShortcut maps L and all scene hotkeys accurately and respects modal state', () => {
  assert.equal(resolveSceneShortcut('l', false), 'toggle-controls');
  assert.equal(resolveSceneShortcut('L', false), 'toggle-controls');
  assert.equal(resolveSceneShortcut('t', false), 'toggle-letters');
  assert.equal(resolveSceneShortcut('a', false), 'toggle-album');
  assert.equal(resolveSceneShortcut('d', false), 'cycle-lighting');
  assert.equal(resolveSceneShortcut('s', false), 'cycle-snow');
  assert.equal(resolveSceneShortcut('r', false), 'toggle-rotate');
  assert.equal(resolveSceneShortcut('c', false), 'reset-camera');
  assert.equal(resolveSceneShortcut('m', false), 'toggle-audio');
  assert.equal(resolveSceneShortcut('g', false), 'cycle-snowman');
  assert.equal(resolveSceneShortcut('k', false), 'return-lock');
  assert.equal(resolveSceneShortcut('Escape', false), null);
  assert.equal(resolveSceneShortcut('z', false), null);

  // When a modal is open, Escape closes it and non-modal hotkeys are suppressed
  assert.equal(resolveSceneShortcut('Escape', true), 'close-modal');
  assert.equal(resolveSceneShortcut('l', true), null);
  assert.equal(resolveSceneShortcut('d', true), null);
  assert.equal(resolveSceneShortcut('t', true), 'toggle-letters');
  assert.equal(resolveSceneShortcut('a', true), 'toggle-album');
});

test('sanitizeGreetingLetter and resolveLetterDisplay support full letter text customization and clearing optional captions', () => {
  const custom = sanitizeGreetingLetter(
    {
      title: 'Thư Đặc Biệt',
      recipientPrefix: 'Thân gửi',
      recipient: 'Minh Anh',
      sender: 'Hoàng Nam',
      date: '24/12/2026',
      eyebrow: 'NOEL 2026',
      leftSubtitle: 'Dành riêng cho em.',
      leftFooterText: 'Kỷ niệm #1',
      signOffNote: 'Luôn nhớ về nhau nhé!',
      sealColor: 'gold',
      body: 'Chúc em mùa Giáng sinh thật ấm áp.',
    },
    INITIAL_LETTERS[0],
  );
  const rendered = resolveLetterDisplay(custom, 0, 1);
  assert.equal(rendered.eyebrow, 'NOEL 2026');
  assert.equal(rendered.recipientLine, 'Thân gửi Minh Anh');
  assert.equal(rendered.leftSubtitle, 'Dành riêng cho em.');
  assert.equal(rendered.leftFooterLine, 'Kỷ niệm #1 · 24/12/2026');
  assert.equal(rendered.signOffNote, 'Luôn nhớ về nhau nhé!');
  assert.equal(rendered.signatureLine, '✦ Hoàng Nam ✦');

  const cleared = sanitizeGreetingLetter(
    {
      recipientPrefix: '',
      eyebrow: '',
      leftSubtitle: '',
      leftFooterText: '',
      date: '',
      signOffNote: '',
      sender: '✦ Ký tên: Nam ✦',
    },
    INITIAL_LETTERS[0],
  );
  const clearedDisplay = resolveLetterDisplay(cleared, 0, 1);
  assert.equal(clearedDisplay.eyebrow, '');
  assert.equal(clearedDisplay.recipientLine, INITIAL_LETTERS[0].recipient);
  assert.equal(clearedDisplay.leftSubtitle, '');
  assert.equal(clearedDisplay.leftFooterLine, '');
  assert.equal(clearedDisplay.signOffNote, '');
  assert.equal(clearedDisplay.signatureLine, '✦ Ký tên: Nam ✦');

  const defaults = resolveLetterDisplay(INITIAL_LETTERS[0], 0, 1);
  assert.equal(defaults.signOffNote, DEFAULT_LETTER_DECOR.signOffNote);
});

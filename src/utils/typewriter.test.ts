import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCharDelayMs,
  sliceTypewriterState,
  splitLetterBodyLines,
} from './typewriter';

test('getCharDelayMs pauses longer on sentence punctuation than clauses, letters, and spaces', () => {
  assert.ok(getCharDelayMs('.') > getCharDelayMs(','));
  assert.ok(getCharDelayMs('!') > getCharDelayMs(';'));
  assert.ok(getCharDelayMs(',') > getCharDelayMs('a'));
  assert.ok(getCharDelayMs('ế') > getCharDelayMs(' '));
});

test('splitLetterBodyLines trims empty lines while keeping Vietnamese paragraphs intact', () => {
  const lines = splitLetterBodyLines('  Chúc mừng Giáng Sinh!\n\n  An lành & ấm áp nhé.  ');
  assert.deepEqual(lines, ['Chúc mừng Giáng Sinh!', 'An lành & ấm áp nhé.']);
});

test('sliceTypewriterState progresses cleanly across Vietnamese lines and signature', () => {
  const lines = ['Giáng Sinh an lành,', 'Mãi vui nhé!'];
  const sig = '♥ Lê Kim Lâm ♥';

  const start = sliceTypewriterState(lines, sig, 0);
  assert.equal(start.isComplete, false);
  assert.equal(start.activeLineIndex, 0);
  assert.equal(start.signature, '');

  const midLine1 = sliceTypewriterState(lines, sig, 10);
  assert.equal(midLine1.lines[0], 'Giáng Sinh');
  assert.equal(midLine1.lines[1], '');
  assert.equal(midLine1.activeLineIndex, 0);
  assert.equal(midLine1.isTypingSignature, false);

  const midSig = sliceTypewriterState(lines, sig, lines[0].length + lines[1].length + 4);
  assert.equal(midSig.lines[0], lines[0]);
  assert.equal(midSig.lines[1], lines[1]);
  assert.equal(midSig.activeLineIndex, null);
  assert.equal(midSig.isTypingSignature, true);
  assert.equal(midSig.signature, '♥ Lê');

  const done = sliceTypewriterState(lines, sig, 999);
  assert.equal(done.isComplete, true);
  assert.equal(done.activeLineIndex, null);
  assert.equal(done.isTypingSignature, false);
  assert.equal(done.signature, sig);
});

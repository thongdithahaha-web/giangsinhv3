import assert from 'node:assert/strict';
import test from 'node:test';
import { extractAudioExtension, normalizeCloudAudioLink } from './audioCloudUpload.ts';

test('extractAudioExtension extracts lowercase audio extensions and defaults to .mp3', () => {
  assert.equal(extractAudioExtension('YTSave.to_YouTube_Merry-Christ_008_128k.M4A'), '.m4a');
  assert.equal(extractAudioExtension('jingle_bells.wav'), '.wav');
  assert.equal(extractAudioExtension('no_extension_file'), '.mp3');
});

test('normalizeCloudAudioLink normalizes kappa.lol and tmpfiles links safely', () => {
  assert.equal(
    normalizeCloudAudioLink('https://kappa.lol/abc123', '.m4a'),
    'https://kappa.lol/abc123.m4a',
  );
  assert.equal(
    normalizeCloudAudioLink('https://kappa.lol/abc123.m4a', '.m4a'),
    'https://kappa.lol/abc123.m4a',
  );
  assert.equal(
    normalizeCloudAudioLink('http://tmpfiles.org/12345/song.mp3', '.mp3'),
    'https://tmpfiles.org/dl/12345/song.mp3',
  );
  assert.equal(normalizeCloudAudioLink('javascript:alert(1)', '.mp3'), null);
});

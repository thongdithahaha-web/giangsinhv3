import assert from 'node:assert/strict';
import test from 'node:test';
import {
  constantTimeStringEqual,
  hashPasswordScrypt,
  MAX_AUDIO_BYTES,
  resolveSafeUploadPath,
  signSessionToken,
  validateAudioUploadMeta,
  validateExternalAudioUrl,
  verifyPasswordScrypt,
  verifySessionToken,
} from './adminAuth.ts';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const { salt, hash } = hashPasswordScrypt('TestSecret#2025');
  assert.equal(verifyPasswordScrypt('TestSecret#2025', salt, hash), true);
  assert.equal(verifyPasswordScrypt('WrongSecret', salt, hash), false);
});

test('constantTimeStringEqual matches exact values only', () => {
  assert.equal(constantTimeStringEqual('lekimlam', 'lekimlam'), true);
  assert.equal(constantTimeStringEqual('lekimlam', 'lekimla'), false);
  assert.equal(constantTimeStringEqual('lekimlam', 'LEKIMLAM'), false);
});

test('signed session tokens verify valid tokens and reject tampered or expired tokens', () => {
  const secret = 'unit-test-signing-secret-1234567890';
  const token = signSessionToken('lekimlam', secret, 60_000);
  const ok = verifySessionToken(token, secret);
  assert.equal(ok.valid, true);
  assert.equal(ok.username, 'lekimlam');

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySessionToken(tampered, secret).valid, false);
  assert.equal(verifySessionToken(token, 'different-secret').valid, false);

  const expired = signSessionToken('lekimlam', secret, -1000);
  assert.equal(verifySessionToken(expired, secret).valid, false);
});

test('audio upload validation accepts allowed MIME types, .m4a container quirks, and rejects unsafe or oversized files', () => {
  const mp3 = validateAudioUploadMeta({
    mimeType: 'audio/mpeg',
    sizeBytes: 2_500_000,
    title: '  Last Christmas  ',
  });
  assert.equal(mp3.valid, true);
  assert.equal(mp3.ext, 'mp3');
  assert.equal(mp3.canonicalMime, 'audio/mpeg');
  assert.equal(mp3.cleanTitle, 'Last Christmas');

  // Windows Chrome often reports .m4a as video/mp4 or empty string
  const m4aVideoMime = validateAudioUploadMeta({
    mimeType: 'video/mp4',
    sizeBytes: 18_500_000,
    title: 'Top 20 Nhac Giang Sinh',
    originalFilename: 'YTSave.to_YouTube_Merry-Christ_008_128k.m4a',
  });
  assert.equal(m4aVideoMime.valid, true);
  assert.equal(m4aVideoMime.ext, 'm4a');
  assert.equal(m4aVideoMime.canonicalMime, 'audio/mp4');

  const m4aEmptyMime = validateAudioUploadMeta({
    mimeType: '',
    sizeBytes: 9_000_000,
    originalFilename: 'christmas_mix.m4a',
  });
  assert.equal(m4aEmptyMime.valid, true);
  assert.equal(m4aEmptyMime.ext, 'm4a');

  const badType = validateAudioUploadMeta({
    mimeType: 'text/html',
    sizeBytes: 1024,
    originalFilename: 'evil.html',
  });
  assert.equal(badType.valid, false);

  const tooBig = validateAudioUploadMeta({
    mimeType: 'audio/wav',
    sizeBytes: MAX_AUDIO_BYTES + 1,
  });
  assert.equal(tooBig.valid, false);
});

test('external audio URL validation accepts HTTPS URLs and rejects unsafe schemes or local hosts', () => {
  const ok = validateExternalAudioUrl('https://cdn.example.com/audio/jingle-bells.m4a', 'Jingle Bells');
  assert.equal(ok.valid, true);
  assert.equal(ok.mimeType, 'audio/mp4');
  assert.equal(ok.cleanTitle, 'Jingle Bells');

  assert.equal(validateExternalAudioUrl('http://example.com/a.mp3').valid, false);
  assert.equal(validateExternalAudioUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalAudioUrl('https://localhost/secret.mp3').valid, false);
  assert.equal(validateExternalAudioUrl('https://192.168.1.5/music.mp3').valid, false);
});

test('upload filename confinement blocks path traversal', () => {
  const base = '/tmp/christmas-uploads';
  assert.equal(resolveSafeUploadPath(base, '../etc/passwd'), null);
  assert.equal(resolveSafeUploadPath(base, 'track-12345678.exe'), null);
  const valid = resolveSafeUploadPath(base, 'track-1234abcd-5678.m4a');
  assert.ok(valid && valid.startsWith(`${base}/`));
});

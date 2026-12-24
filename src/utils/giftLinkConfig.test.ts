import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareableGiftUrl,
  createDefaultGiftConfig,
  decodePortableGiftHash,
  encodePortableGiftHash,
  isSafeMediaUrl,
  resolveAppRoute,
  resolveIsPhoneMode,
  validateAndSanitizeGiftConfig,
} from './giftLinkConfig';

test('resolveAppRoute and resolveIsPhoneMode handle /, /create, /g/:id, /phone, and ?phone=1', () => {
  assert.deepEqual(resolveAppRoute('/', ''), { kind: 'gift', giftId: null });
  assert.deepEqual(resolveAppRoute('/create', ''), { kind: 'create' });
  assert.deepEqual(resolveAppRoute('/tao-link/', ''), { kind: 'create' });
  assert.deepEqual(resolveAppRoute('/admin', ''), { kind: 'gift', giftId: null });
  assert.deepEqual(resolveAppRoute('/g/noel2025ab', ''), { kind: 'gift', giftId: 'noel2025ab' });
  assert.deepEqual(resolveAppRoute('/', '?gift=xmas_99ab'), { kind: 'gift', giftId: 'xmas_99ab' });
  assert.deepEqual(resolveAppRoute('/phone', ''), { kind: 'gift', giftId: null });
  assert.deepEqual(resolveAppRoute('/phone/noel2025ab', ''), { kind: 'gift', giftId: 'noel2025ab' });
  assert.deepEqual(resolveAppRoute('/phone', '?gift=xmas_99ab'), { kind: 'gift', giftId: 'xmas_99ab' });
  // Invalid short or traversal gift id falls back to null
  assert.deepEqual(resolveAppRoute('/', '?gift=../etc'), { kind: 'gift', giftId: null });

  assert.equal(resolveIsPhoneMode('/phone', ''), true);
  assert.equal(resolveIsPhoneMode('/phone/noel2025ab', ''), true);
  assert.equal(resolveIsPhoneMode('/', '?phone=1'), true);
  assert.equal(resolveIsPhoneMode('/g/noel2025ab', '?phone=true'), true);
  assert.equal(resolveIsPhoneMode('/', ''), false);
  assert.equal(resolveIsPhoneMode('/g/noel2025ab', ''), false);
  assert.equal(resolveIsPhoneMode('/create', ''), false);
});

test('isSafeMediaUrl allows HTTPS and internal upload paths while blocking unsafe schemes and private hosts', () => {
  assert.equal(isSafeMediaUrl('https://kappa.lol/abc123.mp3', false), true);
  assert.equal(isSafeMediaUrl('/api/gifts/images/img-12345678.jpg', false), true);
  assert.equal(isSafeMediaUrl('javascript:alert(1)', true), false);
  assert.equal(isSafeMediaUrl('http://127.0.0.1/secret.mp3', false), false);
  assert.equal(isSafeMediaUrl('https://192.168.1.5/photo.png', true), false);
  assert.equal(isSafeMediaUrl('data:text/html;base64,PHNjcmlwdD4=', true), false);
  assert.equal(isSafeMediaUrl('data:image/png;base64,iVBORw0KGgo=', true), true);
  assert.equal(isSafeMediaUrl('data:image/png;base64,iVBORw0KGgo=', false), false);
});

test('validateAndSanitizeGiftConfig accepts customized 12-gift payloads with SFX and rejects invalid passcodes or unsafe URLs', () => {
  const defaults = createDefaultGiftConfig();
  defaults.passcode = '1402';
  defaults.senderName = 'Minh Anh';
  defaults.recipientName = 'Hoàng Nam';
  defaults.santaSpeechText = 'Ho ho ho! Mở quà liền tay nha!';
  defaults.music = {
    url: 'https://kappa.lol/song123.mp3',
    title: 'Last Christmas',
    volume: 0.85,
  };
  defaults.sfx.customUrls.giftOpen = 'https://kappa.lol/open-gift.mp3';
  defaults.letters[0].body = 'Chúc bạn Giáng sinh thật vui vẻ!';

  const res = validateAndSanitizeGiftConfig(defaults);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.config.passcode, '1402');
    assert.equal(res.config.letters.length, 12);
    assert.equal(res.config.letters[0].body, 'Chúc bạn Giáng sinh thật vui vẻ!');
    assert.equal(res.config.music.url, 'https://kappa.lol/song123.mp3');
    assert.equal(res.config.sfx.customUrls.giftOpen, 'https://kappa.lol/open-gift.mp3');
  }

  // Reject non-4-digit passcode
  const badPass = validateAndSanitizeGiftConfig({ ...defaults, passcode: 'abcd' });
  assert.equal(badPass.ok, false);

  // Reject javascript: image URL
  const badImg = validateAndSanitizeGiftConfig({
    ...defaults,
    portraitImageUrl: 'javascript:alert(1)',
  });
  assert.equal(badImg.ok, false);

  assert.equal(
    buildShareableGiftUrl('https://lkimlam.vercel.app/', 'noel88aa'),
    'https://lkimlam.vercel.app/g/noel88aa',
  );
  assert.equal(
    buildShareableGiftUrl('https://lkimlam.vercel.app/', 'noel88aa', 'g=z.abc'),
    'https://lkimlam.vercel.app/g/noel88aa#g=z.abc',
  );
  assert.equal(
    buildShareableGiftUrl('https://lkimlam.vercel.app/', 'noel88aa', undefined, true),
    'https://lkimlam.vercel.app/phone/noel88aa',
  );
  assert.equal(
    buildShareableGiftUrl('https://lkimlam.vercel.app/', 'noel88aa', 'g=z.abc', true),
    'https://lkimlam.vercel.app/phone/noel88aa#g=z.abc',
  );
});

test('encodePortableGiftHash and decodePortableGiftHash roundtrip cleanly for stateless Vercel sharing', async () => {
  const cfg = createDefaultGiftConfig();
  cfg.passcode = '2412';
  cfg.senderName = 'Lê Kim Lâm';
  cfg.santaSpeechText = 'Ho ho ho! Nhận quà Giáng sinh nào!';
  cfg.letters[0].recipientPrefix = 'Thân gửi';
  cfg.letters[0].eyebrow = 'WINTER 2026';
  cfg.letters[0].leftSubtitle = 'Chúc một đêm Noel ấm áp.';
  cfg.letters[0].leftFooterText = 'Quà tặng riêng';
  cfg.letters[0].signOffNote = 'Mãi bên nhau nhé 🎄';
  cfg.letters[2].body = 'Chúc bạn một mùa Noel rực rỡ niềm vui!';

  const hash = await encodePortableGiftHash(cfg);
  assert.ok(hash.startsWith('g='));

  const decoded = await decodePortableGiftHash(`#${hash}`);
  assert.ok(decoded !== null);
  assert.equal(decoded.passcode, '2412');
  assert.equal(decoded.senderName, 'Lê Kim Lâm');
  assert.equal(decoded.letters[0].recipientPrefix, 'Thân gửi');
  assert.equal(decoded.letters[0].eyebrow, 'WINTER 2026');
  assert.equal(decoded.letters[0].signOffNote, 'Mãi bên nhau nhé 🎄');
  assert.equal(decoded.letters[2].body, 'Chúc bạn một mùa Noel rực rỡ niềm vui!');
});

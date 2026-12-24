import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCloudinaryAssetIdentity,
  isTrustedCloudinaryAssetUrl,
  parseCloudinaryConfigFromEnv,
  signCloudinaryUploadParams,
} from './cloudinary.ts';

test('parseCloudinaryConfigFromEnv parses CLOUDINARY_URL and discrete env vars', () => {
  const fromUrl = parseCloudinaryConfigFromEnv({
    CLOUDINARY_URL: 'cloudinary://1234567890:mySecretKey@demo_cloud',
  });
  assert.deepEqual(fromUrl, {
    cloudName: 'demo_cloud',
    apiKey: '1234567890',
    apiSecret: 'mySecretKey',
  });

  const fromDiscrete = parseCloudinaryConfigFromEnv({
    CLOUDINARY_CLOUD_NAME: 'noel-cloud',
    CLOUDINARY_API_KEY: '998877',
    CLOUDINARY_API_SECRET: 'sec_abc',
  });
  assert.deepEqual(fromDiscrete, {
    cloudName: 'noel-cloud',
    apiKey: '998877',
    apiSecret: 'sec_abc',
  });

  assert.equal(parseCloudinaryConfigFromEnv({}), null);
});

test('signCloudinaryUploadParams generates deterministic SHA-1 signature', () => {
  const sig = signCloudinaryUploadParams(
    {
      timestamp: 1700000000,
      folder: 'christmas-gift/tracks',
      invalidate: undefined,
    },
    'my_secret',
  );
  // Sorted string: "folder=christmas-gift/tracks&timestamp=1700000000my_secret"
  assert.equal(sig.length, 40);
  assert.equal(
    sig,
    signCloudinaryUploadParams(
      { folder: 'christmas-gift/tracks', timestamp: 1700000000 },
      'my_secret',
    ),
  );
});

test('isTrustedCloudinaryAssetUrl and extractCloudinaryAssetIdentity validate configured cloud only', () => {
  const cfg = {
    cloudName: 'lkimlam-cloud',
    apiKey: '111',
    apiSecret: '222',
  };
  const audioUrl =
    'https://res.cloudinary.com/lkimlam-cloud/video/upload/v1735000000/christmas-gift/tracks/song.mp3';
  const rawUrl =
    'https://res.cloudinary.com/lkimlam-cloud/raw/upload/v1735000000/christmas-gift/music-config.json';
  const foreignUrl =
    'https://res.cloudinary.com/other-cloud/image/upload/christmas-gift/img.jpg';

  assert.equal(isTrustedCloudinaryAssetUrl(audioUrl, cfg), true);
  assert.equal(isTrustedCloudinaryAssetUrl(rawUrl, cfg), true);
  assert.equal(isTrustedCloudinaryAssetUrl(foreignUrl, cfg), false);
  assert.equal(isTrustedCloudinaryAssetUrl('http://res.cloudinary.com/lkimlam-cloud/a.jpg', cfg), false);

  assert.deepEqual(extractCloudinaryAssetIdentity(audioUrl, cfg), {
    resourceType: 'video',
    publicId: 'christmas-gift/tracks/song',
  });
  assert.deepEqual(extractCloudinaryAssetIdentity(rawUrl, cfg), {
    resourceType: 'raw',
    publicId: 'christmas-gift/music-config.json',
  });
});

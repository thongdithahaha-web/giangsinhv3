// Smoke test: boots the API app in-process and exercises every audio upload path.
// Run: node --experimental-strip-types scripts/smoke-upload.mjs   (or: npx tsx scripts/smoke-upload.mjs)
import { createApiApp } from '../src/server/createApp.ts';

const app = createApiApp();
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const fake = (n) => Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]), Buffer.alloc(n)]);
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
};

try {
  if (process.env.VERCEL === '1' && !process.env.BLOB_READ_WRITE_TOKEN) {
    // Simulated Vercel without Blob: uploads must fail loudly with guidance instead of returning dead links.
    const s = await (await fetch(`${base}/api/admin/status`)).json();
    check('status reports vercel-tmp', s.storageMode === 'vercel-tmp', JSON.stringify(s));
    const r0 = await fetch(`${base}/api/gifts/upload-audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/mpeg' },
      body: fake(1000),
    });
    const j0 = await r0.json();
    check('vercel-tmp upload -> 503 + message', r0.status === 503 && /Blob/.test(j0.error), `${r0.status} ${j0.error}`);
    const t = await fetch(`${base}/api/gifts/blob-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    check('gifts/blob-token without store -> 400 JSON', t.status === 400, String(t.status));
    const imgSmall = await fetch(`${base}/api/gifts/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: Buffer.alloc(150_000, 1),
    });
    const ji = await imgSmall.json();
    check('vercel-tmp small image -> inline data URL', imgSmall.status === 201 && ji.url?.startsWith('data:image/jpeg;base64,'), `${imgSmall.status}`);
    const imgBig = await fetch(`${base}/api/gifts/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: Buffer.alloc(320_000, 1),
    });
    const jb = await imgBig.json();
    check('vercel-tmp big image -> 503 + message', imgBig.status === 503 && /Blob/.test(jb.error), `${imgBig.status}`);
    server.close();
    process.exit(results.every(Boolean) ? 0 : 1);
  }

  // 1) Public gift audio upload (small)
  let r = await fetch(`${base}/api/gifts/upload-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/mpeg', 'X-Audio-Mime': 'audio/mpeg', 'X-Audio-Filename': 'a.mp3' },
    body: fake(100_000),
  });
  let j = await r.json();
  check('gifts/upload-audio 100KB', r.status === 201 && !!j.url, `${r.status} ${JSON.stringify(j)}`);
  if (j.url) {
    const g = await fetch(`${base}${j.url}`);
    check('  stream uploaded file', g.status === 200, String(g.status));
  }
  const firstAudioUrl = j.url;

  // 1a) Re-upload identical audio -> server deduplicates & reuses existing track
  r = await fetch(`${base}/api/gifts/upload-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/mpeg', 'X-Audio-Mime': 'audio/mpeg', 'X-Audio-Filename': 'a.mp3' },
    body: fake(100_000),
  });
  j = await r.json();
  check('gifts/upload-audio dedup reuse', r.status === 200 && j.reused === true && j.url === firstAudioUrl, `${r.status}`);

  // 1a-2) /api/music/config & /api/music-config list the uploaded track permanently
  const cfgRes1 = await (await fetch(`${base}/api/music/config`)).json();
  const cfgRes2 = await (await fetch(`${base}/api/music-config`)).json();
  check(
    'music/config lists saved track',
    Array.isArray(cfgRes1.tracks) && cfgRes1.tracks.length >= 1 && cfgRes2.tracks?.length === cfgRes1.tracks.length,
    `tracks=${cfgRes1.tracks?.length}`,
  );

  // 1a-3) /api/gifts/register-audio stores Vercel Blob URL in library & rejects non-Blob hosts
  const sampleSha = 'a'.repeat(64);
  r = await fetch(`${base}/api/gifts/register-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: 'https://demo123.public.blob.vercel-storage.com/christmas-gift/gift-audio/noel.mp3',
      title: 'Noel Song',
      originalFilename: 'noel.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 345678,
      sha256: sampleSha,
    }),
  });
  j = await r.json();
  check('gifts/register-audio blob url', r.status === 201 && j.track?.title === 'Noel Song', `${r.status}`);

  const badReg = await fetch(`${base}/api/gifts/register-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: 'https://evil.example.com/christmas-gift/noel.mp3',
      title: 'Bad',
      originalFilename: 'noel.mp3',
      mimeType: 'audio/mpeg',
      sizeBytes: 1000,
    }),
  });
  check('gifts/register-audio rejects foreign host', badReg.status === 400, `${badReg.status}`);

  // 1b) Empty mime header (Windows m4a case)
  r = await fetch(`${base}/api/gifts/upload-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Audio-Filename': 'b.m4a' },
    body: fake(5000),
  });
  j = await r.json();
  check('gifts/upload-audio octet-stream+m4a', r.status === 201, `${r.status} ${JSON.stringify(j)}`);

  // 2) Admin setup + chunked upload
  r = await fetch(`${base}/api/admin/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'tester', password: 'secret123' }),
  });
  j = await r.json();
  let token = j.token;
  if (!token) {
    r = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tester', password: 'secret123' }),
    });
    j = await r.json();
    token = j.token;
  }
  check('admin auth', !!token, JSON.stringify(j).slice(0, 120));
  const auth = { Authorization: `Bearer ${token}` };

  const file = fake(5 * 1024 * 1024 + 123);
  const chunk = 2 * 1024 * 1024;
  const total = Math.ceil(file.length / chunk);
  r = await fetch(`${base}/api/admin/music/upload-init`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mimeType: 'audio/mpeg', originalFilename: 'x.mp3', title: 'x', sizeBytes: file.length, totalChunks: total, autoActivate: true }),
  });
  j = await r.json();
  check('chunk init', r.status === 201 && !!j.uploadId, `${r.status} ${JSON.stringify(j)}`);
  for (let i = 0; i < total; i++) {
    r = await fetch(`${base}/api/admin/music/upload-chunk`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/octet-stream', 'X-Upload-Id': j.uploadId, 'X-Chunk-Index': String(i) },
      body: file.subarray(i * chunk, Math.min(file.length, (i + 1) * chunk)),
    });
    const cj = await r.json();
    check(`chunk ${i + 1}/${total}`, r.status === 200, JSON.stringify(cj));
  }
  r = await fetch(`${base}/api/admin/music/upload-complete`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadId: j.uploadId }),
  });
  const cj = await r.json();
  check('chunk complete', r.status === 201 && cj.track?.sizeBytes === file.length, `${r.status} ${JSON.stringify(cj).slice(0, 200)}`);

  // 3) Oversized single-shot (should be JSON error, not HTML)
  r = await fetch(`${base}/api/gifts/upload-audio`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/mpeg' },
    body: fake(20 * 1024 * 1024),
  });
  const ct = r.headers.get('content-type') || '';
  check('oversize -> JSON error', r.status === 413 && ct.includes('json'), `${r.status} ${ct}`);
} finally {
  server.close();
}
process.exit(results.every(Boolean) ? 0 : 1);

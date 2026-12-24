import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createApiApp } from './createApp.ts';
import { resolveSafeGiftJsonPath } from './giftStore.ts';
import { createDefaultGiftConfig } from '../utils/giftLinkConfig.ts';

async function withTestServer(fn: (baseUrl: string) => Promise<void>) {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('POST /api/gifts creates a gift link and GET /api/gifts/:id retrieves all custom fields intact', async () => {
  await withTestServer(async (baseUrl) => {
    const payload = createDefaultGiftConfig();
    payload.passcode = '1412';
    payload.senderName = 'Minh';
    payload.recipientName = 'Lan';
    payload.letters[0] = {
      ...payload.letters[0],
      title: 'Giáng Sinh Tuyệt Vời',
      recipientPrefix: 'Thân gửi',
      recipient: 'Lan',
      sender: 'Minh',
      date: '24/12/2026',
      eyebrow: 'NOEL 2026',
      leftSubtitle: 'Dành riêng cho Lan.',
      leftFooterText: 'Kỷ niệm #1',
      signOffNote: 'Gửi ngàn lời chúc tốt đẹp 💌',
      sealColor: 'gold',
      body: 'Chúc Lan một mùa Giáng sinh thật ấm áp và hạnh phúc!',
    };
    payload.experience = {
      ...payload.experience!,
      specialGiftIndex: 3,
      skipDeviceGate: true,
    };

    const postRes = await fetch(`${baseUrl}/api/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(postRes.status, 201);
    const created = (await postRes.json()) as { id?: string; config?: typeof payload };
    assert.ok(created.id && /^noel-[a-z0-9]+$/.test(created.id));

    const getRes = await fetch(`${baseUrl}/api/gifts/${encodeURIComponent(created.id)}`);
    assert.equal(getRes.status, 200);
    const fetched = (await getRes.json()) as { id: string; config: typeof payload };
    assert.equal(fetched.id, created.id);
    assert.equal(fetched.config.passcode, '1412');
    assert.equal(fetched.config.letters[0].recipientPrefix, 'Thân gửi');
    assert.equal(fetched.config.letters[0].recipient, 'Lan');
    assert.equal(fetched.config.letters[0].sender, 'Minh');
    assert.equal(fetched.config.letters[0].signOffNote, 'Gửi ngàn lời chúc tốt đẹp 💌');
    assert.equal(fetched.config.experience?.specialGiftIndex, 3);
    assert.equal(fetched.config.experience?.skipDeviceGate, true);

    const writtenPath = resolveSafeGiftJsonPath(created.id);
    if (writtenPath && fs.existsSync(writtenPath)) {
      fs.unlinkSync(writtenPath);
    }
  });
});

test('POST /api/gifts rejects invalid passcode and GET /api/gifts/:id returns 404 for missing ID', async () => {
  await withTestServer(async (baseUrl) => {
    const payload = createDefaultGiftConfig();
    payload.passcode = 'bad!';

    const badRes = await fetch(`${baseUrl}/api/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(badRes.status, 400);

    const missingRes = await fetch(`${baseUrl}/api/gifts/noel-notfound1`);
    assert.equal(missingRes.status, 404);
  });
});

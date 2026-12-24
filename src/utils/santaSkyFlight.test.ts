import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_LETTERS } from './giftState';
import {
  DEFAULT_SANTA_SKY_CONFIG,
  FULL_MOON_WORLD_POS,
  SANTA_DELIVERY_SPOTS,
  evaluateSantaSkyFrame,
  sampleSantaRoutePosition,
} from './santaSkyFlight';

test('All 10 gift boxes map uniquely to 10 distinct Christmas letters', () => {
  assert.equal(SANTA_DELIVERY_SPOTS.length, 10);
  assert.equal(INITIAL_LETTERS.length, 12);

  const uniqueIndices = new Set(SANTA_DELIVERY_SPOTS.map((s) => s.letterIndex));
  assert.equal(uniqueIndices.size, 10);
  for (let i = 0; i < 10; i++) {
    assert.equal(uniqueIndices.has(i), true, `Missing letterIndex ${i}`);
  }

  const uniqueTitles = new Set(INITIAL_LETTERS.map((l) => l.title));
  const uniqueBodies = new Set(INITIAL_LETTERS.map((l) => l.body));
  assert.equal(uniqueTitles.size, 12);
  assert.equal(uniqueBodies.size, 12);

  for (const letter of INITIAL_LETTERS) {
    assert.equal(letter.body.includes('\n'), false, `Letter ${letter.id} should be a single line`);
    const sentences = letter.body
      .split(/[.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    assert.equal(sentences.length, 1, `Letter ${letter.id} should be exactly 1 sentence`);
    assert.ok(letter.body.length <= 105, `Letter ${letter.id} should stay short`);
  }
});

test('Scene starts with ZERO visible gift boxes for the first 2 full seconds, then Santa begins dropping them', () => {
  assert.equal(SANTA_DELIVERY_SPOTS.length, 10);

  for (const t of [0, 0.8, 1.95]) {
    const frame = evaluateSantaSkyFrame(t, DEFAULT_SANTA_SKY_CONFIG);
    assert.equal(frame.deliveries.length, 10);
    assert.equal(
      frame.deliveries.every((d) => !d.visible && !d.delivered),
      true,
      `No gift boxes should have started dropping at t=${t}s`,
    );
  }

  // Right after 2.0s (e.g. t = 2.2s), Santa has started releasing gifts!
  const afterTwoSec = evaluateSantaSkyFrame(2.2, DEFAULT_SANTA_SKY_CONFIG);
  assert.equal(afterTwoSec.active, true);
  assert.equal(afterTwoSec.phase, 'drop');
  assert.ok(
    afterTwoSec.deliveries.some((d) => d.visible && !d.delivered),
    'Gifts should begin releasing right after 2 seconds',
  );
});

test('Santa stays high in the sky (never lands), NEVER clips through the tree, and NEVER reverses direction', () => {
  for (const pass of [0, 1]) {
    const samples = 200;
    let prevPos = sampleSantaRoutePosition(pass, 0);
    let prevDir: { x: number; y: number; z: number } | null = null;

    for (let i = 1; i <= samples; i++) {
      const u = i / samples;
      const pos = sampleSantaRoutePosition(pass, u);
      const horizDist = Math.hypot(pos.x, pos.z);

      // 1. NEVER lands on the ground — always cruises high in the sky
      assert.ok(
        pos.y >= 5.3,
        `Pass ${pass} at u=${u.toFixed(3)} dropped too low: y=${pos.y.toFixed(2)}`,
      );

      // 2. NEVER clips into the Christmas tree cone
      if (pos.y < 7.8) {
        assert.ok(
          horizDist >= 5.2,
          `Pass ${pass} at u=${u.toFixed(3)} came too close to tree: r=${horizDist.toFixed(2)}, y=${pos.y.toFixed(2)}`,
        );
      }

      // 3. NEVER suddenly reverses direction
      const dx = pos.x - prevPos.x;
      const dy = pos.y - prevPos.y;
      const dz = pos.z - prevPos.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dir = { x: dx / len, y: dy / len, z: dz / len };
      if (prevDir) {
        const dot = dir.x * prevDir.x + dir.y * prevDir.y + dir.z * prevDir.z;
        assert.ok(
          dot > 0.85,
          `Pass ${pass} at u=${u.toFixed(3)} had sharp turn/reversal (dot=${dot.toFixed(3)})`,
        );
      }

      prevDir = dir;
      prevPos = pos;
    }

    // Ends squarely at the Full Moon
    const moonDist = Math.hypot(
      prevPos.x - FULL_MOON_WORLD_POS.x,
      prevPos.y - FULL_MOON_WORLD_POS.y,
      prevPos.z - FULL_MOON_WORLD_POS.z,
    );
    assert.ok(moonDist < 0.25, `Pass ${pass} should finish at Full Moon, dist=${moonDist.toFixed(2)}`);
  }
});

test('All 10 gift boxes drop together on Pass 0, hug close to the tree base, and remain landed afterward', () => {
  // All 10 landing spots nestle snugly right beside the tree base (r ≈ 3.25–3.50m) & well clear of Snowman (4.75, 1.55)
  for (const spot of SANTA_DELIVERY_SPOTS) {
    const r = Math.hypot(spot.x, spot.z);
    assert.ok(r >= 4.5 && r <= 5.5, `Gift spot (${spot.x}, ${spot.z}) should sit close to tree base: r=${r.toFixed(2)}`);
    const snowmanDist = Math.hypot(spot.x - 5.2, spot.z - 3.0);
    assert.ok(snowmanDist >= 1.5, `Gift spot (${spot.x}, ${spot.z}) too close to Snowman: ${snowmanDist.toFixed(2)}`);
  }

  // Mid-drop (u = 0.25): ALL 12 gifts are simultaneously visible, dropping briskly under parachutes!
  const midDrop = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.25, 0);
  assert.equal(midDrop.active, true);
  assert.equal(midDrop.phase, 'drop');
  for (const del of midDrop.deliveries) {
    assert.equal(del.visible, true, `Gift #${del.spotIndex} should be visible mid-drop`);
    assert.equal(del.delivered, false, `Gift #${del.spotIndex} should still be falling at u=0.25`);
    assert.ok(del.parachuteScale > 0.8, `Gift #${del.spotIndex} parachute should be open`);
    assert.ok(del.position.y > 1.2 && del.position.y < 5.5, `Gift #${del.spotIndex} should be mid-air`);
    // Tangential sway guarantees falling gifts NEVER clip inside the pine cone core
    assert.ok(
      Math.hypot(del.position.x, del.position.z) >= 2.65,
      `Gift #${del.spotIndex} drifted inward into tree core`,
    );
  }

  // Right after faster drop finishes (u = 0.45): ALL 12 gifts have landed flush on y=0 snow at their exact target spots
  const endPass0 = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.45, 0);
  for (const del of endPass0.deliveries) {
    const spot = SANTA_DELIVERY_SPOTS[del.spotIndex];
    assert.equal(del.visible, true);
    assert.equal(del.delivered, true);
    assert.equal(del.position.x, spot.x);
    assert.equal(del.position.y, 0);
    assert.equal(del.position.z, spot.z);
    assert.equal(del.parachuteScale, 0);
  }

  // Subsequent sky flyby (Pass 1): all 12 gifts remain permanently landed on the snow
  const pass1Frame = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.35, 1);
  assert.equal(pass1Frame.active, true);
  assert.equal(
    pass1Frame.deliveries.every((d) => d.visible && d.delivered && d.position.y === 0 && d.parachuteScale === 0),
    true,
  );
});

test('Each gift drops logically right out of Santa sleigh position at release time', () => {
  for (let i = 0; i < SANTA_DELIVERY_SPOTS.length; i++) {
    const spot = SANTA_DELIVERY_SPOTS[i];
    const releaseU = 0.10 + spot.releaseOffset;
    const sleighPos = sampleSantaRoutePosition(0, releaseU);
    const frameAtRelease = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, releaseU, 0);
    const del = frameAtRelease.deliveries[i];

    assert.equal(del.visible, true, `Gift #${i} should become visible right at releaseU=${releaseU}`);
    const horizDistToSleigh = Math.hypot(del.position.x - sleighPos.x, del.position.z - sleighPos.z);
    assert.ok(
      horizDistToSleigh < 0.05,
      `Gift #${i} must spawn right at Santa sleigh XZ (dist=${horizDistToSleigh.toFixed(3)})`,
    );
    assert.ok(
      Math.abs(del.position.y - (sleighPos.y - 0.35)) < 0.05,
      `Gift #${i} must spawn right beneath Santa sleigh Y`,
    );
  }
});

test('Santa scroll banner unrolls smoothly after release and stays visible on subsequent passes', () => {
  const before = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.1, 0);
  assert.equal(before.scrollBanner.visible, false);

  const mid = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.28, 0);
  assert.equal(mid.scrollBanner.visible, true);
  assert.ok(mid.scrollBanner.dropProgress > 0 && mid.scrollBanner.dropProgress < 1);
  assert.ok(mid.scrollBanner.unrollProgress > 0 && mid.scrollBanner.unrollProgress < 1);

  const after = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.5, 0);
  assert.equal(after.scrollBanner.visible, true);
  assert.equal(after.scrollBanner.dropProgress, 1);
  assert.equal(after.scrollBanner.unrollProgress, 1);

  const pass1 = evaluateSantaSkyFrame(0, DEFAULT_SANTA_SKY_CONFIG, 0.1, 1);
  assert.equal(pass1.scrollBanner.visible, true);
  assert.equal(pass1.scrollBanner.unrollProgress, 1);
});

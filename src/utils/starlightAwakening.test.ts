import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AWAKENING_DURATION_SEC,
  createAwakeningWispSpecs,
  createBurstParticleSpecs,
  evaluateAwakeningFrame,
  resolveAwakeningPhase,
} from './starlightAwakening';
import { buildLkimlamSignatureGeometry } from './signaturePath';

test('buildLkimlamSignatureGeometry creates multi-stroke "Lê Kim Lâm" above and slanted "Lam" autograph below-right', () => {
  const desktop = buildLkimlamSignatureGeometry(1440, 900, 720, 396);
  const nameStrokes = desktop.strokes.filter((s) => s.role === 'name');
  const autoStrokes = desktop.strokes.filter((s) => s.role === 'autograph');
  assert.ok(nameStrokes.length >= 8);
  assert.ok(autoStrokes.length >= 2);
  assert.equal(autoStrokes[autoStrokes.length - 1].isFlourish, true);

  // Autograph sits below and to the right of the top name line
  const topY = nameStrokes[0].points[0].y;
  const autoY = autoStrokes[0].points[0].y;
  const autoX = autoStrokes[0].points[0].x;
  assert.ok(autoY > topY);
  assert.ok(autoX > 720);

  // Bounds fit cleanly on mobile (390x844)
  const mobile = buildLkimlamSignatureGeometry(390, 844, 195, 371);
  for (const st of mobile.strokes) {
    for (const p of st.points) {
      assert.ok(p.x > 8 && p.x < 382);
    }
  }
});

test('resolveAwakeningPhase progresses through pitch-dark -> converging -> writing -> shaking -> bursting', () => {
  assert.equal(resolveAwakeningPhase(0.2), 'pitch-dark');
  assert.equal(resolveAwakeningPhase(1.25), 'converging');
  assert.equal(resolveAwakeningPhase(5.6), 'writing');
  assert.equal(resolveAwakeningPhase(7.6), 'writing');
  assert.equal(resolveAwakeningPhase(9.5), 'shaking');
  assert.equal(resolveAwakeningPhase(10.6), 'bursting');
});

test('star smoothly writes Lê Kim Lâm, signs Lam, flies 2 full loops (4pi rad) around the signature, dissolves, then shakes & bursts', () => {
  const specs = createAwakeningWispSpecs(68);
  const burstSpecs = createBurstParticleSpecs(96);

  // Act 1: Pitch-black stillness
  const darkStart = evaluateAwakeningFrame(0.2, 1440, 900, specs, burstSpecs);
  assert.equal(darkStart.phase, 'pitch-dark');
  assert.equal(darkStart.signatureAlpha, 0);

  // Act 3a: Smoothly writing top "Lê Kim Lâm" (2.48s -> 4.78s)
  const writingName = evaluateAwakeningFrame(3.65, 1440, 900, specs, burstSpecs);
  assert.equal(writingName.phase, 'writing');
  assert.ok(writingName.signatureProgress > 0.25 && writingName.signatureProgress < 0.78);
  assert.equal(writingName.signatureAlpha, 1);

  // Act 3b: Graceful "soẹt soẹt" underline slash under "Lam" autograph (4.78s -> 6.50s)
  const slash = evaluateAwakeningFrame(6.28, 1440, 900, specs, burstSpecs);
  assert.equal(slash.phase, 'writing');
  assert.equal(slash.inFlourishSwoosh, true);

  // Act 3c: 2 full elliptical loops (4pi radians) around the glowing signature (6.50s -> 8.70s)
  let totalAngleSwept = 0;
  let prevAngle: number | null = null;
  const loopSamples = 88;
  for (let i = 0; i <= loopSamples; i++) {
    const t = 6.5 + (i / loopSamples) * 2.2;
    const f = evaluateAwakeningFrame(t, 1440, 900, specs, burstSpecs);
    assert.equal(f.phase, 'writing');
    assert.equal(f.signatureProgress, 1);
    const angle = Math.atan2(f.starY - f.centerY, f.starX - f.centerX);
    if (prevAngle !== null) {
      let delta = angle - prevAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      totalAngleSwept += Math.abs(delta);
    }
    prevAngle = angle;
  }
  assert.ok(
    Math.abs(totalAngleSwept - Math.PI * 4) < 0.35,
    `Expected ~2 full loops (4pi ≈ 12.57 rad), got ${totalAngleSwept.toFixed(2)} rad`,
  );

  // Mid-loop frame shows full glowing signature + long comet orbit trail
  const midLoop = evaluateAwakeningFrame(7.4, 1440, 900, specs, burstSpecs);
  assert.equal(midLoop.signatureAlpha, 1);
  assert.ok(midLoop.orbitTrail.length >= 25);

  // Act 4: Signature completely vanished; intact gift-box shake & anticipation squeeze (9.05s -> 10.15s)
  const shaking = evaluateAwakeningFrame(9.7, 1440, 900, specs, burstSpecs);
  assert.equal(shaking.phase, 'shaking');
  assert.equal(shaking.signatureAlpha, 0);
  assert.ok(shaking.shakeIntensity > 0.4);
  assert.equal(shaking.revealRadius, 0);

  const prePopSqueeze = evaluateAwakeningFrame(10.12, 1440, 900, specs, burstSpecs);
  assert.equal(prePopSqueeze.phase, 'shaking');
  assert.ok(prePopSqueeze.starScaleY < 0.9);

  // Act 5: Intact explosive gift-box burst pops open darkness with confetti & shockwave (10.15s+)
  const bursting = evaluateAwakeningFrame(10.5, 1440, 900, specs, burstSpecs);
  assert.equal(bursting.phase, 'bursting');
  assert.equal(bursting.signatureAlpha, 0);
  assert.ok(bursting.revealRadius > 450);
  assert.ok(bursting.burstParticles.length >= 80);

  // Finished cleanly
  const done = evaluateAwakeningFrame(AWAKENING_DURATION_SEC, 1440, 900, specs, burstSpecs);
  assert.equal(done.completed, true);
  assert.equal(done.darknessAlpha, 0);
  assert.equal(done.starAlpha, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFairyTimeline,
  FAIRY_INTRO_DURATION_SEC,
  resolveFairyIntroPhase,
} from './fairyTaleTimeline';

test('resolveFairyIntroPhase progresses cleanly through all 6 fairy-tale acts', () => {
  assert.equal(resolveFairyIntroPhase(0.6), 'title');
  assert.equal(resolveFairyIntroPhase(2.85), 'conjure');
  assert.equal(resolveFairyIntroPhase(4.5), 'unlock');
  assert.equal(resolveFairyIntroPhase(6.1), 'opening');
  assert.equal(resolveFairyIntroPhase(8.0), 'star-soar');
  assert.equal(resolveFairyIntroPhase(9.7), 'enter');
});

test('fairy flies in, waves wand to conjure golden key, and inserts & turns key in keyhole', () => {
  const start = evaluateFairyTimeline(0.3, 1440, 900);
  assert.equal(start.fairy.visible, true);
  assert.equal(start.key.visible, false);
  assert.equal(start.door.openProgress, 0);

  // During conjure, key materializes near wand tip with glowing magic circle
  const conjure = evaluateFairyTimeline(3.05, 1440, 900);
  assert.equal(conjure.phase, 'conjure');
  assert.equal(conjure.key.visible, true);
  assert.ok(conjure.key.magicRingAlpha > 0.2);

  // During unlock, key reaches keyhole, slides in, and turns 90 degrees
  const insert = evaluateFairyTimeline(4.68, 1440, 900);
  assert.equal(insert.phase, 'unlock');
  assert.ok(insert.key.insertProgress > 0.5);

  const turn = evaluateFairyTimeline(5.08, 1440, 900);
  assert.ok(turn.key.turnProgress > 0.5);
  assert.ok(turn.key.rotationDeg > 45);
  assert.ok(turn.key.unlockFlash > 0.3);
});

test('blinding golden seam ignites and double doors swing wide open in 3D perspective', () => {
  const crack = evaluateFairyTimeline(5.46, 1440, 900);
  assert.ok(crack.door.seamGlow > 0.45);
  assert.ok(crack.door.lightBeamIntensity > 0.15);

  const wideOpen = evaluateFairyTimeline(7.4, 1440, 900);
  assert.ok(wideOpen.door.openProgress > 0.95);
  assert.ok(wideOpen.door.leftAngleDeg < -100);
  assert.ok(wideOpen.door.rightAngleDeg > 100);
});

test('radiant star flies into open doorway then soars straight up to treetop summit', () => {
  const enteringDoor = evaluateFairyTimeline(7.16, 1440, 900);
  assert.equal(enteringDoor.star.visible, true);
  assert.ok(Math.abs(enteringDoor.star.x - enteringDoor.bounds.centerX) < 10);
  assert.ok(Math.abs(enteringDoor.star.y - (enteringDoor.bounds.keyholeY + 8)) < 12);
  assert.ok(enteringDoor.star.ribbon.length > 10);

  const atTreetop = evaluateFairyTimeline(9.15, 1440, 900);
  assert.ok(Math.abs(atTreetop.star.x - atTreetop.bounds.treetopX) < 6);
  assert.ok(Math.abs(atTreetop.star.y - atTreetop.bounds.treetopY) < 12);
  assert.ok(atTreetop.star.treetopBurst > 0.6);

  // Portal zooms in and transitions cleanly at end of timeline
  const ending = evaluateFairyTimeline(FAIRY_INTRO_DURATION_SEC, 1440, 900);
  assert.equal(ending.completed, true);
  assert.ok(ending.door.portalZoom > 1.35);
  assert.ok(ending.door.lightWashOpacity > 0.9);
});

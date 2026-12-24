import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  blinkDisplayOpacity, computeIdleLook, createLayeredRigState, LAYERED_RIGS, mouthDisplayOpacity, rigPartUrl,
  stepLayeredRigState, type LayeredRigId,
} from './live2dRigs.ts';

test('idle gaze starts immediately on touch and fades in after 3.2 quiet seconds on desktop', () => {
  const [time, phase] = [1.1, 0.7];
  const touch = computeIdleLook(time, phase, 0, true);
  assert.notDeepEqual(touch, { x: 0, y: 0 });
  for (const idleSeconds of [0, 1, 3.2]) {
    assert.deepEqual(computeIdleLook(time, phase, idleSeconds, false), { x: 0, y: 0 });
  }
  const quarter = computeIdleLook(time, phase, 3.6, false);
  const halfway = computeIdleLook(time, phase, 4, false);
  assert.ok(Math.abs(quarter.x / touch.x - 0.15625) < 1e-12);
  assert.ok(Math.abs(halfway.x / touch.x - 0.5) < 1e-12);
  assert.ok(Math.abs(halfway.y / touch.y - 0.5) < 1e-12);
  assert.deepEqual(computeIdleLook(time, phase, 4.8, false), touch);
  assert.deepEqual(computeIdleLook(time, phase, 12, false), touch);
});

test('idle gaze remains bounded across time, character phases and pointer modes', () => {
  for (const phase of [0, 0.63, 2.8, 5.6]) {
    for (let time = 0; time < 120; time += 0.035) {
      for (const coarse of [false, true]) {
        const { x, y } = computeIdleLook(time, phase, 4.1, coarse);
        assert.ok(Math.abs(x) <= 0.28 && Math.abs(y) <= 0.18);
      }
    }
  }
});

test('mouth and blink overlays have monotonic opacity with early saturation', () => {
  for (const [opacity, start, end] of [
    [mouthDisplayOpacity, 0.015, 0.22],
    [blinkDisplayOpacity, 0.16, 0.64],
  ] as const) {
    assert.equal(opacity(-0.1), 0);
    assert.equal(opacity(start), 0);
    assert.ok(Math.abs(opacity((start + end) / 2) - 0.5) < 1e-12);
    assert.equal(opacity(end), 1);
    assert.equal(opacity(1.1), 1);
    let previous = 0;
    for (let i = 0; i <= 1000; i++) {
      const current = opacity(i / 1000);
      assert.ok(current >= previous && current <= 1);
      previous = current;
    }
  }
});

const still = { dt: 1 / 120, speaking: false, breathVelocity: 0, lookVelocity: 0, impulse: 0, recoil: 0, aim: 0 };

test('both rigs match the local manifests and resolve only layer WebP URLs', () => {
  for (const id of Object.keys(LAYERED_RIGS) as LayeredRigId[]) {
    const rig = LAYERED_RIGS[id];
    const manifest = new URL('../../../assets/live2d/' + id + '/rig.json', import.meta.url);
    assert.deepEqual(rig, JSON.parse(readFileSync(manifest, 'utf8')));
    for (const part of rig.parts) {
      assert.equal(rigPartUrl(id, part),
        'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/live2d/' + id + '/' + part.file);
    }
  }
});

test('blink rises, holds, then opens, with bounded irregular spacing and occasional light doubles', () => {
  const initial = createLayeredRigState(7);
  let state = initial;
  const delays = new Set<number>();
  let doubleCount = 0;
  let checkedSingle = false;
  let checkedDouble = false;
  for (let i = 0; i < 120 * 120; i++) {
    const next = stepLayeredRigState(state, still);
    assert.ok(next.blinkAlpha >= 0 && next.blinkAlpha <= 1);
    if (next.blinkStartedAt !== state.blinkStartedAt) {
      const delay = next.nextBlinkAt - next.blinkStartedAt;
      assert.ok(delay >= 2.4 && delay <= 5.2);
      delays.add(delay);
      if (next.doubleBlink) doubleCount++;
    }
    const age = next.time - next.blinkStartedAt;
    if (age >= 0.075 && age <= 0.110) {
      assert.equal(next.blinkAlpha, 1);
      checkedSingle = true;
    }
    if (age >= 0.225 && age < 0.317) assert.equal(next.blinkAlpha, 0);
    if (next.doubleBlink && age >= 0.383 && age <= 0.406) {
      assert.ok(next.blinkAlpha > 0.72 && next.blinkAlpha <= 0.77);
      checkedDouble = true;
    }
    state = next;
  }
  assert.ok(initial.nextBlinkAt >= 2.4 && initial.nextBlinkAt <= 5.2);
  assert.equal(initial.blinkAlpha, 0);
  assert.ok(checkedSingle && checkedDouble && doubleCount < delays.size / 2 && delays.size > 20);
});

test('speech varies its openings, includes short pauses, then smoothly closes when typing stops', () => {
  let state = createLayeredRigState(32);
  const peaks = new Set<number>();
  let breaths = 0;
  let maxAlpha = 0;
  for (let i = 0; i < 600; i++) {
    const next = stepLayeredRigState(state, { ...still, speaking: true });
    assert.ok(next.mouthAlpha >= 0 && next.mouthAlpha <= 0.95);
    if (state.syllablePeak > 0 && next.syllablePeak === 0) breaths++;
    if (next.syllablePeak > 0) peaks.add(next.syllablePeak);
    maxAlpha = Math.max(next.mouthAlpha, maxAlpha);
    state = next;
  }
  assert.ok(peaks.size > 12 && breaths > 1 && maxAlpha > 0.75);
  for (let i = 0; i < 240 && state.mouthAlpha < 0.55; i++) {
    state = stepLayeredRigState(state, { ...still, speaking: true });
  }
  assert.ok(state.mouthAlpha >= 0.55);
  const closedAFrame = stepLayeredRigState(state, still);
  assert.ok(closedAFrame.mouthAlpha > 0 && closedAFrame.mouthAlpha < state.mouthAlpha);
  for (let i = 0; i < 25; i++) state = stepLayeredRigState(state, still);
  assert.equal(state.mouthAlpha, 0);
});

test('breath, pointer, attack, hit and aim drive the hair, pin and weapon independently', () => {
  const start = createLayeredRigState();
  for (const drive of [{ breathVelocity: 1.7 }, { lookVelocity: 2 }, { impulse: 0.3 }, { recoil: 0.25 }, { aim: 0.8 }]) {
    const first = stepLayeredRigState(start, { ...still, ...drive });
    assert.notEqual(first.hairSwing1, 0);
    assert.notEqual(first.hairSwing2, 0);
    assert.notEqual(first.hairSwing3, 0);
    assert.notEqual(first.pinBounce, 0);
    if (!('aim' in drive)) assert.notEqual(first.weaponFloat, 0);
    if ('impulse' in drive || 'aim' in drive) assert.ok(first.weaponThrust > 0);
    if ('recoil' in drive) assert.ok(first.weaponThrust < 0 && first.pinBounce < 0);
  }

  let state = start;
  const peaks = [0, 0, 0];
  const peakFrames = [0, 0, 0];
  for (let i = 0; i < 120 * 5; i++) {
    state = stepLayeredRigState(state, { ...still, impulse: i < 12 ? 0.35 : 0 });
    [state.hairSwing1, state.hairSwing2, state.hairSwing3].forEach((value, segment) => {
      if (value > peaks[segment]) {
        peaks[segment] = value;
        peakFrames[segment] = i;
      }
    });
  }
  assert.ok(peakFrames[0] < peakFrames[1] && peakFrames[1] < peakFrames[2]);
  assert.ok([state.hairSwing1, state.hairSwing2, state.hairSwing3, state.pinBounce,
    state.weaponFloat, state.weaponThrust].every(value => Math.abs(value) < 0.001));
  assert.equal(start.hairSwing1, 0);
});

test('step is deterministic and stable across 30 and 60 fps', () => {
  const state = Object.freeze(createLayeredRigState(567));
  const frame = { ...still, speaking: true, aim: 0.4, lookVelocity: 0.5, breathVelocity: 1.6, impulse: 0.18, recoil: 0.06 };
  const fast = stepLayeredRigState(stepLayeredRigState(state, { ...frame, dt: 1 / 60 }), { ...frame, dt: 1 / 60 });
  const balanced = stepLayeredRigState(state, { ...frame, dt: 1 / 30 });
  assert.deepEqual(balanced, fast);
  assert.deepEqual(stepLayeredRigState(state, { ...frame, dt: 3 }), stepLayeredRigState(state, { ...frame, dt: 0.05 }));
  assert.equal(stepLayeredRigState(state, { ...frame, dt: 0 }), state);
});

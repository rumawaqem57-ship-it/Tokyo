import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { extname } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

// Node's built-in TypeScript loader does not handle TSX. Scope this hook to
// the portrait import so the test can call the same pure functions as the renderer.
const portraitUrl = new URL('./Live2DSprite.tsx', import.meta.url).href;
const koiUrl = new URL('../', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(koiUrl) && specifier.startsWith('.') && !extname(specifier)) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url !== portraitUrl) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      fileName: 'Live2DSprite.tsx',
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: 'module', shortCircuit: true, source: outputText };
  },
});

const { createLive2DPhysics, erosionStress, stepLive2DPhysics } = await import('./Live2DSprite.tsx')
  .finally(() => hooks.deregister());

const still = { dt: 1 / 60, aiming: false, breathRate: 0, stress: 0, lookVelocity: 0 };

test('erosion starts at 50, reaches shoulder tension at 80, and caps at 100', () => {
  assert.deepEqual([-5, 0, 49, 50, 75, 80, 100, 105, NaN].map(erosionStress),
    [0, 0, 0, 0, 0.5, 0.6, 1, 1, 0]);
  for (const stress of [0, 0.5, 1]) {
    const state = stepLive2DPhysics(createLive2DPhysics(), { ...still, breathRate: 1.55, stress });
    assert.ok(Math.abs(state.breathPhase / still.dt - (1.55 + stress)) < 1e-12);
  }
});

test('aim eases in and out and slows breathing while held', () => {
  const initial = createLive2DPhysics();
  const frame = { ...still, breathRate: 1.55 };
  let state = stepLive2DPhysics(initial, { ...frame, aiming: true });
  assert.ok(state.aim > 0 && state.aim < 0.15);
  assert.ok(state.breathPhase < stepLive2DPhysics(initial, frame).breathPhase);
  for (let i = 0; i < 59; i++) state = stepLive2DPhysics(state, { ...frame, aiming: true });
  assert.ok(state.aim > 0.99 && state.aim < 1);
  const released = stepLive2DPhysics(state, frame);
  assert.ok(released.aim < state.aim && released.aim > 0);
  assert.equal(initial.aim, 0);
});

test('breath, pointer velocity, and attacks each drive both springs', () => {
  for (const drive of [{ breathRate: 1.55 }, { lookVelocity: 2 }, { attackKick: 4.2 }]) {
    const state = stepLive2DPhysics(createLive2DPhysics(), { ...still, ...drive });
    assert.ok(state.hairLag > 0);
    assert.ok(state.clothLag > 0);
  }
});

test('one hit kicks both springs, clothing peaks later, and both settle', () => {
  let state = stepLive2DPhysics(createLive2DPhysics(), { ...still, hitKick: 6.4 });
  assert.ok(state.recoil > 0 && state.hairLag < 0 && state.clothLag < 0);
  const peaks = { hair: state.hairLag, hairFrame: 0, cloth: state.clothLag, clothFrame: 0 };
  let recoiledBack = false;
  for (let i = 1; i <= 300; i++) {
    state = stepLive2DPhysics(state, still);
    recoiledBack ||= state.recoil < 0;
    if (state.hairLag < peaks.hair) {
      peaks.hair = state.hairLag;
      peaks.hairFrame = i;
    }
    if (state.clothLag < peaks.cloth) {
      peaks.cloth = state.clothLag;
      peaks.clothFrame = i;
    }
  }
  assert.ok(recoiledBack);
  assert.ok(peaks.clothFrame > peaks.hairFrame);
  assert.ok(Object.values(state).every(value => Math.abs(value) < 0.001));
});

test('the same elapsed time agrees at 30 and 60 fps, and long frames are capped', () => {
  const initial = createLive2DPhysics();
  const frame = { ...still, aiming: true, breathRate: 1.55, stress: 1 };
  const fast = stepLive2DPhysics(stepLive2DPhysics(initial, { ...frame, attackKick: 4.2, hitKick: 6.4 }), frame);
  const balanced = stepLive2DPhysics(initial, { ...frame, dt: 1 / 30, attackKick: 4.2, hitKick: 6.4 });
  assert.deepEqual(balanced, fast);
  assert.deepEqual(
    stepLive2DPhysics(initial, { ...frame, dt: 30 }),
    stepLive2DPhysics(initial, { ...frame, dt: 0.05 }),
  );
});

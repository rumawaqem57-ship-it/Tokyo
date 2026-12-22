import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  claimVeteran, completeTutorial, getTutorialSteps, KOI_TUTORIAL_CHAT_KEY, KOI_TUTORIAL_STORAGE_KEY,
  readTutorialState, shouldShowExperienceGate, writeTutorialState,
} from './tutorial.ts';

function mockWindow(t: TestContext, host: Record<string, unknown> = {}, storage = new Map<string, string>()) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem: (key: string) => storage.get(key), setItem: storage.set.bind(storage) }, ...host },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  return storage;
}

test('首次进入时显示选择门', t => {
  mockWindow(t);
  assert.equal(shouldShowExperienceGate(), true);
});

test('选老手后立即关闭选择门', t => {
  const storage = mockWindow(t);
  claimVeteran();
  assert.equal(shouldShowExperienceGate(), false);
  assert.equal(JSON.parse(storage.get(KOI_TUTORIAL_STORAGE_KEY)!).choice, 'veteran');
});

test('新手开始演练后中断，刷新仍显示选择门', t => {
  const storage = new Map<string, string>();
  mockWindow(t, {}, storage);
  getTutorialSteps('full');
  assert.equal(storage.has(KOI_TUTORIAL_STORAGE_KEY), false);
  writeTutorialState({ choice: 'newcomer', completed: false });
  assert.equal(shouldShowExperienceGate(), true);
});

test('完成或跳过教程后关闭选择门，只写指定聊天变量', t => {
  const original = { stat_data: { untouched: true } };
  const chat: Record<string, unknown> = { ...original };
  mockWindow(t, {
    getVariables: () => chat,
    insertOrAssignVariables: (value: Record<string, unknown>, scope: unknown) => {
      assert.deepEqual(scope, { type: 'chat' });
      assert.deepEqual(Object.keys(value), [KOI_TUTORIAL_CHAT_KEY]);
      Object.assign(chat, value);
    },
  });
  completeTutorial();
  assert.equal(shouldShowExperienceGate(), false);
  assert.equal(readTutorialState().choice, 'newcomer');
  assert.equal(readTutorialState().completed, true);
  assert.deepEqual(chat.stat_data, original.stat_data);
});

test('聊天记录优先，聊天读取异常时回退本地记录', t => {
  let fail = false;
  mockWindow(t, {
    getVariables: () => {
      if (fail) throw new Error('helper unavailable');
      return { [KOI_TUTORIAL_CHAT_KEY]: { choice: 'newcomer', completed: false } };
    },
  });
  claimVeteran();
  assert.equal(shouldShowExperienceGate(), true);
  fail = true;
  assert.equal(shouldShowExperienceGate(), false);
});

test('三种演练模式选出正确步骤，每一步都有标题、正文和定位目标', () => {
  const full = getTutorialSteps('full');
  assert.equal(full.length, 9);
  assert.equal(getTutorialSteps('register').length, 4);
  assert.equal(getTutorialSteps('combat').length, 4);
  assert.equal(new Set(full.map(step => step.id)).size, full.length);
  for (const step of full) {
    assert.ok(step.id && step.title && step.body && step.targetSelector.length);
    if (Array.isArray(step.targetSelector)) assert.ok(step.targetSelector.every(Boolean));
  }
});

test('残卷演练只启封花店卷，线索依次为零、一、三、三', () => {
  const steps = getTutorialSteps('register');
  for (const step of steps) {
    assert.deepEqual(Object.keys(step.registerPreview!.progress), ['flower']);
    assert.equal(step.registerPreview!.progress.flower?.solvedVariantId, undefined);
  }
  assert.deepEqual(steps.map(step => Object.keys(step.registerPreview!.progress.flower!.inspected).length), [0, 1, 3, 3]);
});

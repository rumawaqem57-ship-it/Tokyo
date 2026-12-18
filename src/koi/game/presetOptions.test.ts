import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { getHostWindows, getSillyTavernContext } from './api.ts';
import { detectPresetOptionsEnabled, isPresetOptionsEnabled } from './presetOptions.ts';

const CATGOD_ID = '046af93d-0c63-4561-b0b2-052cd265fecd';
const IZUMI_ID = 'e8d8ed8b-99f5-465e-91ba-895ff28322b5';
const DERIVATIVE_ID = '8a159db1-7f8c-4925-83ec-daab1a3ac887';

function mockWindow(t: TestContext, frame: object) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: frame });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  });
}

test('无宿主、无有效预设或无选项条目时默认隐藏', () => {
  assert.equal(isPresetOptionsEnabled(), false);
  for (const settings of [null, {}, { prompts: [null, 42] }, { prompts: [{ identifier: 'story', enabled: true }] }]) {
    assert.equal(detectPresetOptionsEnabled(settings), false);
  }
});

test('小猫之神已知 ID 按生效顺序表开启或关闭', () => {
  const entry = { identifier: CATGOD_ID, enabled: true };
  const settings = {
    prompts: [{ identifier: CATGOD_ID, enabled: true }],
    prompt_order: [{ character_id: 100001, order: [entry] }],
  };
  assert.equal(detectPresetOptionsEnabled(settings), true);
  entry.enabled = false;
  assert.equal(detectPresetOptionsEnabled(settings), false);
  settings.prompt_order[0].order = [];
  assert.equal(detectPresetOptionsEnabled(settings), false);
});

test('Izumi 1029 默认关闭，勾选已知 ID 后开启', () => {
  const entry = { identifier: IZUMI_ID, enabled: false };
  const settings = { prompts: [{ identifier: IZUMI_ID }], prompt_order: [{ character_id: '100000', order: [entry] }] };
  assert.equal(detectPresetOptionsEnabled(settings), false);
  entry.enabled = true;
  assert.equal(detectPresetOptionsEnabled(settings), true);
});

test('无生效顺序表时使用条目自身的布尔开关', () => {
  const settings = { prompts: [{ identifier: CATGOD_ID, enabled: true }, { identifier: IZUMI_ID, enabled: false }] };
  assert.equal(detectPresetOptionsEnabled(settings), true);
  settings.prompts[0].enabled = false;
  assert.equal(detectPresetOptionsEnabled(settings), false);
  assert.equal(detectPresetOptionsEnabled({ prompts: [{ identifier: CATGOD_ID, enabled: 'true' }] }), false);
});

test('排除 SPresetSettings、占位项、脚本配置和说明类条目', () => {
  const optionsPrompt = { identifier: DERIVATIVE_ID, name: '行动选项', content: '在 <options> 中列出 <option>。', enabled: true };
  for (const prompt of [
    { ...optionsPrompt, identifier: 'SPresetSettings' },
    { ...optionsPrompt, marker: true },
    { ...optionsPrompt, name: '选项栏使用说明' },
    ...['RegexBinding', 'FinalRequestProcessing', 'ChatSquash'].map(key => ({ ...optionsPrompt, content: `${key}: ${optionsPrompt.content}` })),
  ]) assert.equal(detectPresetOptionsEnabled({ prompts: [prompt] }), false, JSON.stringify(prompt));
});

test('改 UUID 的衍生预设通过标题或正文格式被识别', () => {
  for (const fields of [{ name: '🎲 剧情选项' }, { name: '接下来', content: '请在 <options> 中给出 3 个行动选项。' }]) {
    const prompt = { identifier: DERIVATIVE_ID, ...fields, enabled: true };
    assert.equal(detectPresetOptionsEnabled({ prompts: [prompt] }), true);
  }
});

test('剥掉 {{//...}} 注释后判断选项格式和禁令', () => {
  const prompt = { identifier: DERIVATIVE_ID, content: '{{// 把选项写进 <options> 和 <option>}}\n继续剧情。', enabled: true };
  assert.equal(detectPresetOptionsEnabled({ prompts: [prompt] }), false);
  prompt.content = '{{// 不要输出 <options>}}\n用 <options> 提供后续选项。';
  assert.equal(detectPresetOptionsEnabled({ prompts: [prompt] }), true);
});

test('角色专属顺序表优先，随后依次查 100001 和 100000', () => {
  const personal = { character_id: '7', order: [{ identifier: CATGOD_ID, enabled: false }] };
  const zero = { character_id: 0, order: [{ identifier: CATGOD_ID, enabled: false }] };
  const primary = { character_id: '100001', order: [{ identifier: CATGOD_ID, enabled: true }] };
  const fallback = { character_id: 100000, order: [{ identifier: CATGOD_ID, enabled: false }] };
  const settings = {
    prompts: [{ identifier: CATGOD_ID, enabled: true }],
    prompt_order: [fallback, primary, personal, zero],
  };
  assert.equal(detectPresetOptionsEnabled(settings, 7), false);
  assert.equal(detectPresetOptionsEnabled(settings, '7'), false);
  assert.equal(detectPresetOptionsEnabled(settings, 0), false);
  for (const id of ['', '  ', null, undefined, NaN, Infinity, 99]) {
    assert.equal(detectPresetOptionsEnabled(settings, id), true);
  }
  settings.prompt_order = [fallback, personal];
  assert.equal(detectPresetOptionsEnabled(settings, 99), false);
});

test('禁止输出 <options> 的条目不会开启选项', () => {
  const prompt = {
    identifier: DERIVATIVE_ID,
    name: '行动选项',
    content: '严禁输出 <options>，也不要写 <option> 或选项一。',
    enabled: true,
  };
  assert.equal(detectPresetOptionsEnabled({ prompts: [prompt] }), false);
});

test('同源窗口按距离查找，跳过跨域窗口并读取更上层的设置', t => {
  const context = { chatCompletionSettings: { prompts: [{ identifier: CATGOD_ID, enabled: true }] } };
  const top = { SillyTavern: { getContext: () => context }, get parent() { return this; } };
  const crossOrigin = {
    get document() { throw new Error('跨域'); },
    parent: top,
  };
  const frame = {
    document: {},
    parent: crossOrigin,
    SillyTavern: { getContext: () => { throw new Error('未就绪'); } },
  };
  mockWindow(t, frame);
  assert.deepEqual(getHostWindows(), [frame, top]);
  assert.equal(getSillyTavernContext(), context);
  assert.equal(isPresetOptionsEnabled(), true);
});

test('同源窗口查找最多检查八层', t => {
  type Frame = { document: object; parent: Frame };
  const top: Frame = { document: {}, get parent() { return this; } };
  const frames = [top];
  for (let i = 0; i < 8; i++) frames.unshift({ document: {}, parent: frames[0] });
  mockWindow(t, frames[0]);
  assert.deepEqual(getHostWindows(), frames.slice(0, 8));
});

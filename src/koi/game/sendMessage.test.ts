import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendMessage } from './sendMessage.ts';

interface MockMessage {
  message_id: number;
  role: 'user' | 'assistant' | 'system';
  message: string;
}

interface HostOptions {
  chatId?: string;
  messages?: MockMessage[];
  withCreate?: boolean;
  onCreate?: (msgs: { role: 'user'; message: string }[], store: MockMessage[]) => void | Promise<void>;
  onSlash?: (cmd: string, store: MockMessage[]) => unknown | Promise<unknown>;
  omitSlash?: boolean;
  omitRead?: boolean;
}

function installMockHost(t: { after: (fn: () => void) => void }, opts: HostOptions = {}) {
  const store: MockMessage[] = [...(opts.messages ?? [{ message_id: 0, role: 'assistant', message: '开场白' }])];
  let chatId = opts.chatId ?? 'chat-1';
  const calls = { create: 0, sendSlash: 0, triggerSlash: 0 };

  const host: Record<string, unknown> = {
    SillyTavern: {
      getContext: () => ({ chatId }),
    },
  };
  if (!opts.omitRead) {
    host.getLastMessageId = async () => (store.length ? store[store.length - 1].message_id : -1);
    host.getChatMessages = async (range: string) => {
      const id = Number(range.split('-')[0]);
      const found = store.find(m => m.message_id === id);
      return found ? [{ ...found }] : [];
    };
  }
  if (opts.withCreate !== false) {
    host.createChatMessages = async (msgs: { role: 'user'; message: string }[]) => {
      calls.create++;
      if (opts.onCreate) {
        await opts.onCreate(msgs, store);
        return;
      }
      for (const m of msgs) {
        const nextId = store.length ? store[store.length - 1].message_id + 1 : 0;
        store.push({ message_id: nextId, role: m.role, message: m.message });
      }
    };
  }
  if (!opts.omitSlash) {
    host.triggerSlash = async (cmd: string) => {
      if (cmd.startsWith('/send ')) calls.sendSlash++;
      if (cmd.startsWith('/trigger')) calls.triggerSlash++;
      if (opts.onSlash) return await opts.onSlash(cmd, store);
      if (cmd.startsWith('/send ')) {
        const nextId = store.length ? store[store.length - 1].message_id + 1 : 0;
        store.push({ message_id: nextId, role: 'user', message: cmd.slice('/send '.length) });
        return '';
      }
      if (cmd.startsWith('/trigger')) {
        const nextId = store.length ? store[store.length - 1].message_id + 1 : 0;
        store.push({ message_id: nextId, role: 'assistant', message: '已收到委托，整备出发。' });
        return '';
      }
      return '';
    };
  }

  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  return {
    store,
    calls,
    setChatId(next: string) {
      chatId = next;
    },
  };
}

test('缺少 triggerSlash 时返回未写入且给出明确报错', async t => {
  installMockHost(t, { omitSlash: true });
  const res = await sendMessage('接取白桔梗委托', 'commission');
  assert.deepEqual(res, { ok: false, written: false, error: '酒馆助手缺少 triggerSlash，无法触发生成' });
});

test('委托模式正常路径：写入用户楼层并核对到新 AI 回复后返回 ok', async t => {
  const { store, calls } = installMockHost(t);
  const res = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.deepEqual(res, { ok: true });
  assert.equal(calls.create, 1);
  assert.equal(calls.triggerSlash, 1);
  assert.equal(store.length, 3);
  assert.equal(store[1].role, 'user');
  assert.equal(store[2].role, 'assistant');
});

test('写入阶段失败时返回 written=false 并透出具体错误，不触发生成', async t => {
  const { store, calls } = installMockHost(t, {
    onCreate: () => {
      throw new Error('写入楼层超时');
    },
  });
  const res = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.deepEqual(res, { ok: false, written: false, error: '写入楼层超时' });
  assert.equal(calls.create, 1);
  assert.equal(calls.triggerSlash, 0);
  assert.equal(store.length, 1);
});

test('写入接口抛错但消息已实际入楼时对账为 written=true，避免重试重复插入', async t => {
  const { store, calls } = installMockHost(t, {
    onCreate: (msgs, s) => {
      s.push({ message_id: 1, role: 'user', message: msgs[0].message });
      throw new Error('写入后回调异常');
    },
  });
  const first = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.deepEqual(first, { ok: false, written: true, error: '写入后回调异常' });
  assert.equal(calls.create, 1);
  assert.equal(calls.triggerSlash, 0);
  assert.equal(store.length, 2);

  // 用 retry-generation 重试：不重复写入，只触发生成
  const second = await sendMessage('我接下白桔梗委托单', 'retry-generation');
  assert.deepEqual(second, { ok: true });
  assert.equal(calls.create, 1);
  assert.equal(calls.triggerSlash, 1);
  assert.equal(store.filter(m => m.role === 'user').length, 1);
});

test('已写入但 /trigger 抛错时返回 written=true，重试仅触发生成不重复插入用户消息', async t => {
  let failOnce = true;
  const { store, calls } = installMockHost(t, {
    onSlash: (cmd, s) => {
      if (cmd.startsWith('/trigger')) {
        if (failOnce) {
          failOnce = false;
          throw new Error('上游 API 502 网关错误');
        }
        s.push({ message_id: s.length, role: 'assistant', message: '重连后的回复' });
      }
    },
  });

  const first = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.deepEqual(first, { ok: false, written: true, error: '上游 API 502 网关错误' });
  assert.equal(calls.create, 1);
  assert.equal(calls.triggerSlash, 1);
  assert.equal(store.filter(m => m.role === 'user').length, 1);

  const retry = await sendMessage('我接下白桔梗委托单', 'retry-generation');
  assert.deepEqual(retry, { ok: true });
  assert.equal(calls.create, 1);
  assert.equal(calls.sendSlash, 0);
  assert.equal(calls.triggerSlash, 2);
  assert.equal(store.filter(m => m.role === 'user').length, 1);
  assert.equal(store.at(-1)?.role, 'assistant');
});

test('已写入但 /trigger 静默返回未生成新 AI 楼层时识别为 written=true 失败', async t => {
  const { store, calls } = installMockHost(t, {
    onSlash: () => '',
  });
  const res = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.written, true);
    assert.match(res.error, /未返回新的 AI 回复/);
  }
  assert.equal(calls.create, 1);
  assert.equal(store.length, 2);
});

test('末楼已有相同委托消息时，即使再次以 commission 模式发起也绝不重复插入', async t => {
  const prompt = '我从暮川事务所的委托栏上揭下【旧花店查探】委托单';
  const { store, calls } = installMockHost(t, {
    messages: [
      { message_id: 0, role: 'assistant', message: '开场白' },
      { message_id: 1, role: 'user', message: prompt },
    ],
  });
  const res = await sendMessage(prompt, 'commission');
  assert.deepEqual(res, { ok: true });
  assert.equal(calls.create, 0);
  assert.equal(calls.sendSlash, 0);
  assert.equal(calls.triggerSlash, 1);
  assert.equal(store.filter(m => m.role === 'user').length, 1);
});

test('retry-generation 时若末楼已被改动则拒绝重复发送并提示核对聊天', async t => {
  const { calls } = installMockHost(t, {
    messages: [
      { message_id: 0, role: 'assistant', message: '开场白' },
      { message_id: 1, role: 'user', message: '别的发言' },
    ],
  });
  const res = await sendMessage('我接下白桔梗委托单', 'retry-generation');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.written, false);
    assert.match(res.error, /最新消息已变化/);
  }
  assert.equal(calls.create, 0);
  assert.equal(calls.triggerSlash, 0);
});

test('无 createChatMessages 时回退 /send 并照常核对与防重插', async t => {
  const { store, calls } = installMockHost(t, { withCreate: false });
  const res = await sendMessage('我接下第四站台委托单', 'commission');
  assert.deepEqual(res, { ok: true });
  assert.equal(calls.create, 0);
  assert.equal(calls.sendSlash, 1);
  assert.equal(calls.triggerSlash, 1);
  assert.equal(store.length, 3);
});

test('写入后切换聊天作用域时中止触发并返回切换报错', async t => {
  let switchChat: ((id: string) => void) | null = null;
  const mock = installMockHost(t, {
    onCreate: (msgs, s) => {
      s.push({ message_id: 1, role: 'user', message: msgs[0].message });
      switchChat?.('chat-2');
    },
  });
  switchChat = mock.setChatId;
  const res = await sendMessage('我接下白桔梗委托单', 'commission');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.written, true);
    assert.match(res.error, /聊天已切换/);
  }
  assert.equal(mock.calls.triggerSlash, 0);
});

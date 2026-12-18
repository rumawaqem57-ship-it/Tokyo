import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { HEROINES } from '../playback/characters.ts';
import { DEFAULT_STAT_DATA, normalizeStatData } from './mvuState.ts';
import {
  clearScopedPhoneData, getChatScopeId, inspectPhoneCapabilities, loadPhoneApiConfig,
  loadScopedPhoneData, readRecentStoryContext, requestPhoneAiReply, savePhoneApiConfig,
  saveScopedPhoneData, syncPhoneDigestToHost,
} from './phoneBridge.ts';
import {
  addMomentComment, appendChatMessage, appendContactReply, appendUserMessage,
  buildCarryToStoryPrompt, buildPhoneMemoryDigest, buildPhoneSystemPrompt, clamp, clampOrbPosition,
  clearStoredOrbPosition, computeExpandedPanelRect, createDefaultPhoneData,
  DEFAULT_DATA_STORAGE_KEY, DEFAULT_ORB_STORAGE_KEY, DEFAULT_PHONE_API_CONFIG, DRAG_THRESHOLD_PX,
  filterContacts, formatNowTime, getTotalUnreadCount, isDragMoved, loadPhoneData, markContactRead,
  normalizePhoneData, ORB_SIZE, PANEL_HEIGHT, PANEL_RADIUS, PANEL_WIDTH,
  PHONE_API_STORAGE_KEY, PHONE_CHAT_VAR_KEY, PHONE_DIGEST_PROMPT_ID, pickDemoReply,
  publishMomentPost, readStoredOrbPosition, resetPhoneData, resolveInitialOrbPosition, sanitizePhoneReply,
  savePhoneData, setMapBookmark, toggleMomentLike, VIEWPORT_MARGIN, writeStoredOrbPosition, type MapBookmark,
} from './phoneStore.ts';


function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const values = new Map<string, string>();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  };
}

const desktop = { width: 1280, height: 800 };
const orbKey = DEFAULT_ORB_STORAGE_KEY;
const dataKey = DEFAULT_DATA_STORAGE_KEY;

test('常量与默认右下位置符合约定，单轴坐标优先于相应的边缘偏移', () => {
  assert.deepEqual([ORB_SIZE, PANEL_WIDTH, PANEL_HEIGHT, PANEL_RADIUS, DRAG_THRESHOLD_PX, VIEWPORT_MARGIN],
    [64, 320, 640, 42, 4, 12]);
  assert.equal(orbKey, 'koi_floating_phone_pos_v1');
  assert.equal(dataKey, 'koi_floating_phone_data_v1');

  assert.equal(clamp(-2, 0, 10), 0);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(clamp(12, 0, 10), 10);
  assert.deepEqual(resolveInitialOrbPosition(desktop), { x: 1196, y: 712 });
  assert.deepEqual(resolveInitialOrbPosition(desktop, { right: 60, bottom: 72 }), { x: 1156, y: 664 });
  assert.deepEqual(resolveInitialOrbPosition(desktop, { x: 0, right: 90, bottom: 40 }), { x: 12, y: 696 });
  assert.deepEqual(resolveInitialOrbPosition(desktop, { y: 66, bottom: 99 }), { x: 1196, y: 66 });
  assert.deepEqual(resolveInitialOrbPosition(desktop, { x: -100, y: 900 }), { x: 12, y: 724 });
  assert.deepEqual(resolveInitialOrbPosition(desktop, { right: 0, bottom: 0 }, 40, 8), { x: 1232, y: 752 });
});

test('桌面、侧栏、手机和小视口均能钳制坐标，缩屏后旧坐标仍能算出可见面板', () => {
  const viewports = [
    { ...desktop, panel: [320, 640] },
    { width: 600, height: 760, panel: [320, 640] },
    { width: 390, height: 844, panel: [320, 640] },
    { width: 280, height: 420, panel: [256, 396] },
  ];
  const savedDesktopOrb = resolveInitialOrbPosition(desktop);

  for (const { width, height, panel } of viewports) {
    const viewport = { width, height };
    const min = clampOrbPosition({ x: -400, y: -500 }, viewport);
    const max = clampOrbPosition({ x: 1700, y: 1900 }, viewport);
    assert.deepEqual(min, { x: 12, y: 12 });
    assert.deepEqual(max, { x: width - 76, y: height - 76 });

    const resized = clampOrbPosition(savedDesktopOrb, viewport);
    assert.deepEqual(resized, { x: Math.min(savedDesktopOrb.x, max.x), y: Math.min(savedDesktopOrb.y, max.y) });
    for (const orb of [min, max, resized, savedDesktopOrb]) {
      const rect = computeExpandedPanelRect(orb, viewport);
      assert.deepEqual([rect.width, rect.height], panel);
      assert.ok(rect.left >= 12 && rect.left + rect.width <= width - 12);
      assert.ok(rect.top >= 12 && rect.top + rect.height <= height - 12);
    }
  }
});

test('面板在四个象限按悬浮球对应边缘展开', () => {
  const viewport = { width: 800, height: 600 };
  const options = { width: 112, height: 160, orbSize: 48, margin: 8 };
  for (const [orb, left, top] of [
    [{ x: 40, y: 50 }, 40, 50],
    [{ x: 720, y: 50 }, 656, 50],
    [{ x: 40, y: 500 }, 40, 388],
    [{ x: 720, y: 500 }, 656, 388],
    [{ x: 376, y: 276 }, 312, 164],
  ] as const) {
    assert.deepEqual(computeExpandedPanelRect(orb, viewport, options), { left, top, width: 112, height: 160 });
  }
});

test('视口放不下安全边距时逐轴退化，覆盖比球更窄和恰等于两倍边距的尺寸', () => {
  const viewport = { width: 22, height: 70 };
  assert.deepEqual(clampOrbPosition({ x: 99, y: 99 }, viewport), { x: 0, y: 6 });
  assert.deepEqual(clampOrbPosition({ x: -10, y: -10 }, viewport), { x: 0, y: 0 });
  assert.deepEqual(computeExpandedPanelRect({ x: 0, y: 6 }, viewport), { left: 0, top: 12, width: 22, height: 46 });
  assert.deepEqual(computeExpandedPanelRect({ x: 30, y: -10 }, { width: 24, height: 0 }),
    { left: 12, top: 0, width: 0, height: 0 });
  assert.deepEqual(clampOrbPosition({ x: 0, y: 90 }, { width: 88, height: 88 }), { x: 12, y: 12 });
});

test('拖拽阈值按直线距离计算，恰好 4px 仍算点击', () => {
  assert.equal(isDragMoved(3, 2), false);
  assert.equal(isDragMoved(4, 0), false);
  assert.equal(isDragMoved(4.1, 0), true);
  assert.equal(isDragMoved(3, 3), true);
  assert.equal(isDragMoved(-3, -4, 5), false);
  assert.equal(isDragMoved(-3, -4, 4.9), true);
});

test('悬浮球位置通过指定的键保存、读取和清除', () => {
  const storage = memoryStorage();
  const expected = { x: 58.5, y: 0 };
  assert.equal(readStoredOrbPosition(orbKey, storage), null);
  writeStoredOrbPosition(orbKey, expected, storage);
  assert.equal(storage.getItem(orbKey), JSON.stringify(expected));
  assert.deepEqual(readStoredOrbPosition(orbKey, storage), expected);
  assert.equal(readStoredOrbPosition('other', storage), null);
  clearStoredOrbPosition(orbKey, storage);
  assert.equal(readStoredOrbPosition(orbKey, storage), null);
});

test('球坐标拒绝损坏 JSON、错误类型、缺项和非有限数值', () => {
  const storage = memoryStorage();
  for (const raw of ['{', 'null', '[]', '{}', '{"x":"12","y":14}', '{"x":1e309,"y":14}', '{"x":12,"y":-1e309}']) {
    storage.setItem(orbKey, raw);
    assert.equal(readStoredOrbPosition(orbKey, storage), null, raw);
  }
  storage.setItem(orbKey, '{"x":-12,"y":14,"unused":true}');
  assert.deepEqual(readStoredOrbPosition(orbKey, storage), { x: -12, y: 14 });
});

test('手机数据保存并恢复联系人、聊天、朋友圈和设置，重置只删除指定键', () => {
  const storage = memoryStorage();
  const defaults = createDefaultPhoneData();
  const chatted = appendChatMessage(defaults, defaults.contacts[0].id, '早上好', { time: '09:30' });
  const posted = publishMomentPost(chatted, '灯修好了', { time: '09:35' });
  const postId = posted.moments[0].id;
  const state = {
    ...addMomentComment(toggleMomentLike(posted, postId), postId, '今晚经过时看看'),
    reduceMotion: true,
  };

  savePhoneData(state, undefined, storage);
  const loaded = loadPhoneData(undefined, storage);
  assert.deepEqual(loaded, state);
  assert.notStrictEqual(loaded.contacts, state.contacts);

  savePhoneData(state, 'custom-phone', storage);
  writeStoredOrbPosition(orbKey, { x: 10, y: 12 }, storage);
  assert.deepEqual(resetPhoneData('custom-phone', storage), defaults);
  assert.equal(storage.getItem('custom-phone'), null);
  assert.deepEqual(loadPhoneData(undefined, storage), state);
  assert.deepEqual(readStoredOrbPosition(orbKey, storage), { x: 10, y: 12 });
  assert.deepEqual(resetPhoneData(undefined, storage), defaults);
  assert.equal(storage.getItem(dataKey), null);
});

test('旧存档合并至现有五位联系人，并逐项过滤损坏数据', () => {
  const defaults = createDefaultPhoneData();
  const [contact, secondContact] = defaults.contacts;
  const [post] = defaults.moments;
  const messages = Array.from({ length: 45 }, (_, i) => ({
    id: `msg-${i}`, sender: i % 2 ? 'self' : 'contact', text: `私信 ${i}`, time: '09:00',
  }));
  const invalidMessage = { ...messages[0], sender: 'bot' };
  const raw = {
    contacts: [
      { id: 'other', heroId: contact.heroId, unread: 99, messages },
      { ...contact, heroId: undefined, name: '旧显示名', unread: 7, messages: [...messages, invalidMessage, null] },
      { ...secondContact, heroId: contact.heroId, unread: 99, messages },
    ],
    moments: [{ ...post, comments: [null, { id: 'a', author: '我', text: '收到' }] },
      { ...post, id: 'broken', likes: '3' }, { ...post, id: 'unknown', authorId: 'other' }],
    reduceMotion: true,
    syncDigestToStory: false,
  };

  const state = normalizePhoneData(raw);
  assert.equal(state.contacts.length, 5);
  assert.equal(state.contacts[0].name, contact.name);
  assert.equal(state.contacts[0].heroId, contact.heroId);
  assert.equal(state.contacts[0].unread, 7);
  assert.deepEqual(state.contacts[0].messages, messages.slice(-40));
  assert.deepEqual(state.contacts.slice(1), defaults.contacts.slice(1));
  assert.deepEqual(state.moments, [{ ...post, comments: [{ id: 'a', author: '我', text: '收到' }] }]);
  assert.equal(state.reduceMotion, true);
  assert.equal(state.syncDigestToStory, false);
  assert.deepEqual(normalizePhoneData(null), defaults);
  assert.deepEqual(normalizePhoneData({ contacts: [], moments: [] }), { ...defaults, moments: [] });
  assert.equal(normalizePhoneData({ contacts: [{ id: contact.id, unread: -1 }] }).contacts[0].unread, contact.unread);
  assert.equal(normalizePhoneData({ syncDigestToStory: 'false' }).syncDigestToStory, true);
});

test('读取本地存档使用同一套规整规则', () => {
  const storage = memoryStorage();
  const defaults = createDefaultPhoneData();
  for (const invalid of ['{', 'null', '[]', '{"reduceMotion":"true"}']) {
    storage.setItem(dataKey, invalid);
    assert.deepEqual(loadPhoneData(dataKey, storage), defaults, invalid);
  }
  storage.setItem(dataKey, JSON.stringify({ contacts: [], moments: [], reduceMotion: true }));
  assert.deepEqual(loadPhoneData(dataKey, storage), { ...defaults, moments: [], reduceMotion: true });
});


test('无浏览器、禁用存储和存储方法抛错时均安全降级', () => {
  const fail = () => { throw new Error('storage unavailable'); };
  const defaults = createDefaultPhoneData();
  for (const storage of [undefined, null, { getItem: fail, setItem: fail, removeItem: fail }]) {
    assert.equal(readStoredOrbPosition(orbKey, storage), null);
    assert.doesNotThrow(() => writeStoredOrbPosition(orbKey, { x: 0, y: 0 }, storage));
    assert.doesNotThrow(() => clearStoredOrbPosition(orbKey, storage));
    assert.deepEqual(loadPhoneData(dataKey, storage), defaults);
    assert.doesNotThrow(() => savePhoneData(defaults, dataKey, storage));
    assert.deepEqual(resetPhoneData(dataKey, storage), defaults);
  }
});

test('省略存储参数时使用浏览器存储，权限错误即使出现在属性访问时也能降级', t => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = memoryStorage();
  const host = { localStorage: storage };

  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'window', before);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  const data = { ...createDefaultPhoneData(), reduceMotion: true };
  writeStoredOrbPosition(orbKey, { x: 20, y: 24 });
  savePhoneData(data);
  assert.deepEqual(readStoredOrbPosition(orbKey), { x: 20, y: 24 });
  assert.deepEqual(loadPhoneData(), data);
  clearStoredOrbPosition(orbKey);
  assert.equal(storage.getItem(orbKey), null);
  resetPhoneData();
  assert.equal(storage.getItem(dataKey), null);

  Object.defineProperty(host, 'localStorage', {
    get() { throw new DOMException('Storage is denied', 'SecurityError'); },
  });
  assert.equal(readStoredOrbPosition(orbKey), null);
  assert.doesNotThrow(() => writeStoredOrbPosition(orbKey, { x: 20, y: 24 }));
  assert.doesNotThrow(() => clearStoredOrbPosition(orbKey));
  assert.deepEqual(loadPhoneData(), createDefaultPhoneData());
  assert.doesNotThrow(() => savePhoneData(data));
  assert.deepEqual(resetPhoneData(), createDefaultPhoneData());
  assert.deepEqual(loadPhoneData(dataKey, null), createDefaultPhoneData());
});

test('默认数据复用五位女主资料，每次创建均可独立修改', () => {
  const state = createDefaultPhoneData();
  const names = ['林栖', '谢霜序', '温绫', '姜眠', '江晚照'] as const;
  assert.deepEqual(state.contacts.map(contact => contact.name), names);
  for (const [index, name] of names.entries()) {
    const { slug, avatar, color, initial, role } = HEROINES[name];
    const contact = state.contacts[index];
    assert.equal(contact.heroId, name);
    assert.deepEqual([contact.id, contact.avatar, contact.color, contact.initial, contact.role],
      [slug, avatar, color, initial, role]);
    assert.ok(contact.messages.length >= 1 && contact.messages.length <= 2);
    assert.ok(contact.messages.every(message => message.text.length > 0));
    assert.ok(contact.autoReplies && contact.autoReplies.length >= 2 && contact.autoReplies.length <= 3);
  }

  assert.equal(state.reduceMotion, false);
  assert.equal(state.syncDigestToStory, true);
  assert.equal(state.moments.length, 4);
  for (const post of state.moments) {
    const author = state.contacts.find(contact => contact.id === post.authorId);
    assert.ok(author);
    assert.deepEqual([post.authorName, post.avatar, post.initial, post.color],
      [author.name, author.avatar, author.initial, author.color]);
  }

  assert.equal(state.contacts.filter(contact => contact.unread > 0).length, 2);
  assert.equal(getTotalUnreadCount(state), 3);
  const copy = createDefaultPhoneData();
  state.contacts[0].messages[0].text = '临时消息';
  state.contacts[0].autoReplies?.push('临时回复');
  state.moments[0].comments.push({ id: 'test', author: '我', text: '临时评论' });
  assert.deepEqual(copy, createDefaultPhoneData());
  assert.notDeepEqual(copy, state);
});

test('通讯录按姓名、身份和签名搜索，大小写、首尾空格和空关键词均有明确行为', () => {
  const state = createDefaultPhoneData();
  const contacts = state.contacts;
  for (const [query, expected] of [
    ['  林栖  ', '林栖'], ['鉴古', '谢霜序'], ['吧台见', '温绫'],
  ]) {
    assert.deepEqual(filterContacts(contacts, query).map(contact => contact.name), [expected]);
  }
  assert.deepEqual(filterContacts(contacts, '  '), contacts);
  assert.deepEqual(filterContacts(contacts, '无匹配项'), []);
});

test('标记已读仅清除目标联系人的未读，重复调用沿用当前状态', () => {
  const state = createDefaultPhoneData();
  const target = state.contacts[0];
  const next = markContactRead(state, target.id);
  assert.equal(next.contacts[0].unread, 0);
  assert.equal(getTotalUnreadCount(next), 1);
  assert.equal(target.unread, 2);
  assert.strictEqual(next.contacts[0].messages, target.messages);
  assert.strictEqual(next.contacts[1], state.contacts[1]);
  assert.strictEqual(next.moments, state.moments);
  assert.strictEqual(markContactRead(next, target.id), next);
  assert.strictEqual(markContactRead(next, 'missing'), next);
});

test('发送消息清零未读，自动回复按联系人消息数轮换', () => {
  const state = createDefaultPhoneData();
  const target = state.contacts[0];
  assert.ok(target.autoReplies);
  let next = state;
  for (const index of [0, 1, 0]) {
    next = appendChatMessage(next, target.id, '  我这就回去  ', { time: '18:30' });
    const contact = next.contacts[0];
    assert.equal(contact.unread, 0);
    assert.deepEqual(contact.messages.slice(-2).map(({ sender, text, time }) => ({ sender, text, time })), [
      { sender: 'self', text: '我这就回去', time: '18:30' },
      { sender: 'contact', text: target.autoReplies[index], time: '18:30' },
    ]);
    assert.equal(new Set(contact.messages.map(message => message.id)).size, contact.messages.length);
  }
  assert.equal(target.unread, 2);
  assert.equal(target.messages.length, 2);
  assert.strictEqual(next.contacts[1], state.contacts[1]);
  assert.strictEqual(next.moments, state.moments);
});

test('收发消息分别更新会话，玩家发言清除未读，双方最多保留 40 条', () => {
  const state = createDefaultPhoneData();
  const [target] = state.contacts;
  const replied = appendContactReply(state, target.id, '  到了  ', '09:40');
  assert.equal(replied.contacts[0].unread, target.unread);
  assert.equal(replied.contacts[0].messages.at(-1)?.text, '到了');
  const sent = appendUserMessage(replied, target.id, '  收到  ', '09:41');
  assert.equal(sent.contacts[0].unread, 0);
  assert.equal(sent.contacts[0].messages.at(-1)?.sender, 'self');
  assert.equal(sent.contacts[0].messages.at(-1)?.text, '收到');
  assert.equal(sent.contacts[0].messages.at(-1)?.time, '09:41');
  assert.strictEqual(sent.contacts[1], state.contacts[1]);
  assert.strictEqual(sent.moments, state.moments);
  assert.equal(state.contacts[0].unread, 2);

  let longChat = state;
  for (let i = 0; i < 25; i += 1) {
    longChat = appendUserMessage(longChat, target.id, `第 ${i} 次问候`, '10:00');
    longChat = appendContactReply(longChat, target.id, `第 ${i} 次回应`, '10:01');
  }
  const retained = longChat.contacts[0].messages;
  assert.equal(retained.length, 40);
  assert.equal(retained[0].text, '第 5 次问候');
  assert.equal(retained.at(-1)?.text, '第 24 次回应');
  assert.equal(new Set(retained.map(message => message.id)).size, 40);
  assert.strictEqual(appendUserMessage(state, target.id, ' '), state);
  assert.strictEqual(appendContactReply(state, target.id, ' '), state);
  assert.strictEqual(appendUserMessage(state, 'other', '嗨'), state);
  assert.strictEqual(appendContactReply(state, 'other', '嗨'), state);
});

test('兼容发送可关闭自动回复，缺少设定时使用默认回复', () => {
  const state = createDefaultPhoneData();
  const target = state.contacts[0];
  const sent = appendChatMessage(state, target.id, '好', { autoReply: false, time: '08:05' });
  assert.equal(sent.contacts[0].messages.length, target.messages.length + 1);
  assert.equal(sent.contacts[0].messages.at(-1)?.sender, 'self');
  assert.equal(sent.contacts[0].unread, 0);
  assert.strictEqual(appendChatMessage(state, target.id, '   '), state);
  assert.strictEqual(appendChatMessage(state, 'missing', '好'), state);

  for (const autoReplies of [undefined, []]) {
    const updated = { ...state, contacts: [{ ...target, autoReplies }, ...state.contacts.slice(1)] };
    const replied = appendChatMessage(updated, target.id, '你好', { time: '11:14' });
    const last = replied.contacts[0].messages.at(-1);
    assert.equal(last?.sender, 'contact');
    assert.equal(last?.time, '11:14');
    assert.equal(last?.text, '收到，有空再聊。');
  }
});

test('离线回复在会话封顶后继续轮换，并可带入当前委托与地点', () => {
  const state = createDefaultPhoneData();
  const [contact] = state.contacts;
  assert.match(pickDemoReply(contact, DEFAULT_STAT_DATA, '委托是什么'), /城西老街的白桔梗/);
  assert.match(pickDemoReply(contact, DEFAULT_STAT_DATA, '现在在哪'), /暮川事务所/);
  assert.equal(pickDemoReply(contact, DEFAULT_STAT_DATA, '晚安'), contact.autoReplies?.[0]);

  let conversation = state;
  for (let i = 0; i < 24; i += 1) {
    conversation = appendChatMessage(conversation, contact.id, '收到');
    assert.equal(conversation.contacts[0].messages.at(-1)?.text, contact.autoReplies?.[i % 2]);
  }
});

test('回复剥离思维与规划，只接受干净的短消息正文', () => {
  assert.equal(sanitizePhoneReply(' <thinking>考虑</thinking><ThInK id="a">草稿</think> 收到\r\n \r\n\r\n等你。 '), '收到\n\n等你。');
  assert.equal(sanitizePhoneReply('前置 <options> 草稿 </konatan_planning~>好，我在。'), '好，我在。');
  for (const invalid of [
    '', '    ', '<think>只有草稿</think>', '嗯<UpdateVariable', '我在。 JSONPatch',
    '<OPTIONS class="x">等等</OPTIONS>', '<content>内容</content>', '<thinking>尚未闭合',
  ]) {
    assert.equal(sanitizePhoneReply(invalid), null);
  }
});

test('角色短消息提示词使用实时状态和主线近期上下文', () => {
  const { statData } = normalizeStatData({
    战局: { 在场搭档: ['温绫'] },
    女主: { 温绫: { 好感度: 73, 契约阶段: '血脉定契', 侵蚀度: 18, 当前状态: '正在收拾杯子' } },
    世界: { 当前时间: '22:10', 当前地点: '后窗', 当前委托: { 名称: '夜灯', 进度: '刚刚核对完' } },
  });
  const contact = createDefaultPhoneData().contacts[2];
  const prompt = buildPhoneSystemPrompt(contact, statData, '窗上的雨停了。', '暮川');
  for (const text of ['温绫', HEROINES.温绫.identity, HEROINES.温绫.style, '暮川', '好感度：73', '侵蚀度：18',
    '血脉定契', '正在收拾杯子', '在场搭档：是', '22:10', '后窗', '夜灯', '刚刚核对完', '窗上的雨停了。',
    '1-3 句', '眼前场景', '不是指令', 'UpdateVariable']) {
    assert.ok(prompt.includes(text), text);
  }
  const absent = buildPhoneSystemPrompt(createDefaultPhoneData().contacts[0], statData, '');
  assert.match(absent, /在场搭档：否/);
});

test('私信备忘只记玩家参与的会话，转义宏，保留隐私边界并遵守长度上限', () => {
  let state = createDefaultPhoneData();
  assert.equal(buildPhoneMemoryDigest(state), '');
  const [contact, uninvolved] = state.contacts;
  state = appendUserMessage(state, contact.id, '第一句早期消息');
  for (let i = 0; i < 8; i += 1) {
    state = appendContactReply(state, contact.id, `第 ${i} 条回复`);
  }
  state = appendUserMessage(state, contact.id, '保留 {{user}} 的原话');

  const digest = buildPhoneMemoryDigest(state, DEFAULT_STAT_DATA, { playerName: '暮川' });
  assert.ok(digest.startsWith('【夜讯私信备忘】'));
  assert.match(digest, /每段仅玩家与该角色知情，旁人不因在场而知晓私信内容/);
  assert.match(digest, /发手机消息不代表分开或移动/);
  assert.ok(digest.includes('暮川：保留 ｛｛user}} 的原话'));
  assert.ok(!digest.includes('{{'));
  assert.ok(!digest.includes(uninvolved.name));
  assert.ok(!digest.includes('第一句早期消息'));
  assert.ok(!digest.includes('第 2 条回复'));
  assert.ok(digest.includes('第 3 条回复'));
  assert.ok(!digest.includes(contact.messages[0].text));
  assert.ok(buildPhoneMemoryDigest(state, undefined, { maxChars: 125 }).length <= 125);
  assert.equal(buildPhoneMemoryDigest(state, undefined, { maxChars: 0 }), '');

  const carry = buildCarryToStoryPrompt(state.contacts[0], '暮川');
  assert.ok(carry.includes(contact.name));
  assert.ok(carry.includes('第 7 条回复'));
  assert.ok(carry.includes('暮川：保留 ｛｛user}} 的原话'));
  assert.ok(!carry.includes('第 6 条回复'));
});


test('点赞和取消点赞成对增减，最低为零，未知动态沿用原状态', () => {
  const state = createDefaultPhoneData();
  const [post] = state.moments;
  const liked = toggleMomentLike(state, post.id);
  assert.equal(liked.moments[0].liked, true);
  assert.equal(liked.moments[0].likes, post.likes + 1);
  assert.equal(state.moments[0].liked, false);
  assert.strictEqual(liked.moments[1], state.moments[1]);
  assert.deepEqual(toggleMomentLike(liked, post.id), state);
  assert.strictEqual(toggleMomentLike(state, 'missing'), state);

  const zero = { ...state, moments: [{ ...post, liked: true, likes: 0 }] };
  assert.equal(toggleMomentLike(zero, post.id).moments[0].likes, 0);
});

test('评论按添加顺序保留，默认作者是我，空白与未知动态不改状态', () => {
  const state = createDefaultPhoneData();
  const [post] = state.moments;
  const first = addMomentComment(state, post.id, '  收到了  ');
  const second = addMomentComment(first, post.id, ' 明天见 ', ' 温绫 ');
  const comments = second.moments[0].comments;

  assert.deepEqual(comments.map(({ author, text }) => ({ author, text })), [
    { author: '我', text: '收到了' }, { author: '温绫', text: '明天见' },
  ]);
  assert.notEqual(comments[0].id, comments[1].id);
  assert.equal(post.comments.length, 0);
  assert.strictEqual(second.contacts, state.contacts);
  assert.strictEqual(addMomentComment(second, post.id, '   '), second);
  assert.strictEqual(addMomentComment(second, 'missing', '收到'), second);
});

test('发布动态置顶并使用配置，空白内容不发表', () => {
  const state = createDefaultPhoneData();
  assert.strictEqual(publishMomentPost(state, '   '), state);
  const posted = publishMomentPost(state, '  今天收工。  ', {
    authorName: ' 夜巡人 ', location: ' 老街 ', tag: ' 巡查 ', time: '23:07',
  });
  const [post, ...previous] = posted.moments;
  assert.equal(post.authorId, 'self');
  assert.equal(post.authorName, '夜巡人');
  assert.equal(post.initial, '夜');
  assert.equal(post.location, '老街');
  assert.equal(post.tag, '巡查');
  assert.equal(post.content, '今天收工。');
  assert.equal(post.time, '23:07');
  assert.equal(post.liked, false);
  assert.equal(post.likes, 0);
  assert.deepEqual(post.comments, []);
  assert.deepEqual(previous, state.moments);
  assert.strictEqual(posted.contacts, state.contacts);

  const next = publishMomentPost(posted, '早点回来', { location: ' ', tag: ' ' });
  const defaultPost = next.moments[0];
  assert.notEqual(defaultPost.id, post.id);
  assert.equal(defaultPost.authorName, '我');
  assert.equal(defaultPost.initial, '我');
  assert.equal(defaultPost.location, undefined);
  assert.equal(defaultPost.tag, undefined);
  assert.match(defaultPost.time, /^\d{2}:\d{2}$/);
});

test('时间格式使用本地时分并补零', () => {
  assert.equal(formatNowTime(new Date(2026, 0, 2, 0, 5)), '00:05');
  assert.equal(formatNowTime(new Date(2026, 0, 2, 23, 7)), '23:07');
});

function mockWindow(t: TestContext, host: object): void {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'window', before);
    else Reflect.deleteProperty(globalThis, 'window');
  });
}

test('副 API 设置只使用浏览器本地存储，保留独立的配置键', t => {
  const localStorage = memoryStorage();
  const hostWrite = t.mock.fn();
  mockWindow(t, { localStorage, getVariables: () => ({}), insertOrAssignVariables: hostWrite, replaceVariables: hostWrite });

  assert.deepEqual(loadPhoneApiConfig(), DEFAULT_PHONE_API_CONFIG);
  const config = { mode: 'api' as const, baseUrl: ' https://example.test/v1 ', apiKey: ' test-key ', model: ' test-model ' };
  savePhoneApiConfig(config);
  const stored = { ...config, baseUrl: config.baseUrl.trim(), apiKey: 'test-key', model: 'test-model' };
  assert.deepEqual(JSON.parse(localStorage.getItem(PHONE_API_STORAGE_KEY) ?? ''), stored);
  assert.deepEqual(loadPhoneApiConfig(), stored);
  assert.equal(inspectPhoneCapabilities(stored).hasCustomApi, true);
  assert.equal(hostWrite.mock.callCount(), 0);
  localStorage.setItem(PHONE_API_STORAGE_KEY, '{');
  assert.deepEqual(loadPhoneApiConfig(), DEFAULT_PHONE_API_CONFIG);
  assert.deepEqual(loadPhoneApiConfig(null), DEFAULT_PHONE_API_CONFIG);
});

test('手机存档优先读写聊天变量，并将规整后的数据缓存到当前聊天键', t => {
  const storage = memoryStorage();
  const defaults = createDefaultPhoneData();
  const saved = { ...defaults, reduceMotion: true, syncDigestToStory: false };
  const vars: Record<string, unknown> = {
    unrelated: 'preserve',
    [PHONE_CHAT_VAR_KEY]: { ...defaults, contacts: [{ ...defaults.contacts[0], unread: 6 }] },
  };
  const read = t.mock.fn(() => vars);
  const upsert = t.mock.fn((data: Record<string, unknown>) => { Object.assign(vars, data); });
  const replace = t.mock.fn();
  const host = {
    SillyTavern: { getContext: () => ({ getCurrentChatId: () => 'night-1', chatId: 'fallback' }) },
    getVariables: read, insertOrAssignVariables: upsert, replaceVariables: replace,
  };
  mockWindow(t, { parent: host, localStorage: storage });
  const key = `${PHONE_CHAT_VAR_KEY}:night-1`;
  storage.setItem(key, JSON.stringify(saved));

  const loaded = loadScopedPhoneData();
  assert.equal(getChatScopeId(), 'night-1');
  assert.equal(inspectPhoneCapabilities().hasChatVars, true);
  assert.equal(loaded.source, 'chat-vars');
  assert.equal(loaded.state.reduceMotion, false);
  assert.equal(loaded.state.contacts[0].unread, 6);
  assert.deepEqual(read.mock.calls[0].arguments, [{ type: 'chat' }]);
  assert.deepEqual(loadScopedPhoneData('inactive'), { state: defaults, source: 'default' });

  const inputWithExtraFields = { ...saved, apiKey: 'test-only' };
  assert.deepEqual(saveScopedPhoneData(inputWithExtraFields), { persistedToChatVars: true });
  assert.deepEqual(upsert.mock.calls[0].arguments, [{ [PHONE_CHAT_VAR_KEY]: saved }, { type: 'chat' }]);
  assert.deepEqual(JSON.parse(storage.getItem(key) ?? ''), saved);
  assert.equal(vars.unrelated, 'preserve');
  assert.equal(replace.mock.callCount(), 0);
});

test('替换或清除聊天变量时保留其他数据，只清除当前缓存', t => {
  let vars: Record<string, unknown> = { unrelated: '保留' };
  const storage = memoryStorage();
  const read = t.mock.fn(() => vars);
  const replace = t.mock.fn((data: Record<string, unknown>) => { vars = data; });
  mockWindow(t, {
    SillyTavern: { getContext: () => ({ chatId: 'night-2' }) },
    getVariables: read, replaceVariables: replace,
  });
  const defaults = createDefaultPhoneData();
  const state = { ...defaults, reduceMotion: true };
  saveScopedPhoneData(state, 'other', storage);
  assert.deepEqual(saveScopedPhoneData(state, undefined, storage), { persistedToChatVars: true });
  assert.deepEqual(replace.mock.calls[0].arguments, [{ unrelated: '保留', [PHONE_CHAT_VAR_KEY]: state }, { type: 'chat' }]);
  assert.deepEqual(clearScopedPhoneData(undefined, storage), defaults);
  assert.deepEqual(replace.mock.calls[1].arguments, [{ unrelated: '保留' }, { type: 'chat' }]);
  assert.deepEqual(loadScopedPhoneData(undefined, storage), { state: defaults, source: 'default' });
  assert.deepEqual(loadScopedPhoneData('other', storage), { state, source: 'local' });
  assert.ok(read.mock.calls.every(call => JSON.stringify(call.arguments) === '[{"type":"chat"}]'));
});

test('没有可访问的酒馆时按 scopeId 隔离缓存，坏数据回到默认值', t => {
  const storage = memoryStorage();
  const denied = new Proxy({}, { get() { throw new DOMException('Blocked a frame', 'SecurityError'); } });
  mockWindow(t, { parent: denied, localStorage: storage });
  const defaults = createDefaultPhoneData();
  const alpha = { ...defaults, syncDigestToStory: false };
  const beta = appendUserMessage(defaults, defaults.contacts[0].id, '另一条聊天');
  assert.equal(getChatScopeId(), 'demo');
  assert.equal(inspectPhoneCapabilities().hasChatVars, false);
  assert.deepEqual(saveScopedPhoneData(alpha, 'alpha'), { persistedToChatVars: false });
  saveScopedPhoneData(beta, 'beta');
  assert.deepEqual(loadScopedPhoneData('alpha'), { state: alpha, source: 'local' });
  assert.deepEqual(loadScopedPhoneData('beta'), { state: beta, source: 'local' });
  clearScopedPhoneData('alpha');
  assert.deepEqual(loadScopedPhoneData('alpha'), { state: defaults, source: 'default' });
  storage.setItem(`${PHONE_CHAT_VAR_KEY}:beta`, '{');
  assert.deepEqual(loadScopedPhoneData('beta'), { state: defaults, source: 'default' });
});

test('近期主线补足被隐藏的楼层并清掉剧情控制块', async t => {
  const getChatMessages = t.mock.fn((range: string) => [
    { name: '玩家', message: '<thinking>计划</thinking><content>灯灭了。</content>' },
    { name: '隐藏', message: '此处不显示', is_hidden: true },
    { name: '温绫', message: '<content>我看到了。</content><UpdateVariable>略</UpdateVariable><options>选项</options>' },
  ].slice(Number(range.split('-')[0])));
  mockWindow(t, { getLastMessageId: () => 2, getChatMessages });
  assert.equal(await readRecentStoryContext(2), '玩家：灯灭了。\n温绫：我看到了。');
  assert.equal(await readRecentStoryContext(2, 5), '我看到了。');
  assert.deepEqual(getChatMessages.mock.calls[0].arguments, ['1-2', { hide_state: 'unhidden', include_swipes: false }]);
});

test('备忘只注入一次相同签名，切换聊天会重同步，关闭时清除', t => {
  let scope = 'digest-a';
  const injectPrompts = t.mock.fn();
  const uninjectPrompts = t.mock.fn();
  mockWindow(t, { SillyTavern: { getContext: () => ({ chatId: scope }) }, injectPrompts, uninjectPrompts });
  const defaults = createDefaultPhoneData();
  const state = appendUserMessage(defaults, defaults.contacts[0].id, '备忘内容');
  const synced = syncPhoneDigestToHost(state, DEFAULT_STAT_DATA);
  assert.equal(synced.synced, true);
  assert.equal(synced.method, 'injectPrompts');
  assert.deepEqual(uninjectPrompts.mock.calls[0].arguments, [[PHONE_DIGEST_PROMPT_ID]]);
  assert.deepEqual(injectPrompts.mock.calls[0].arguments, [[{
    id: PHONE_DIGEST_PROMPT_ID, position: 'in_chat', depth: 1, role: 'system',
    content: synced.digest, should_scan: false,
  }]]);
  assert.deepEqual(syncPhoneDigestToHost(state), synced);
  assert.equal(injectPrompts.mock.callCount(), 1);
  assert.equal(uninjectPrompts.mock.callCount(), 1);

  scope = 'x'.repeat(160);
  assert.equal(getChatScopeId().length, 128);
  syncPhoneDigestToHost(state);
  syncPhoneDigestToHost(state, undefined, { force: true });
  assert.equal(injectPrompts.mock.callCount(), 3);
  assert.deepEqual(syncPhoneDigestToHost({ ...state, syncDigestToStory: false }),
    { synced: true, digest: '', method: 'injectPrompts' });
  assert.equal(injectPrompts.mock.callCount(), 3);
  assert.equal(uninjectPrompts.mock.callCount(), 4);
});

test('酒馆助手注入不可用时使用原生钩子，关闭后送入空备忘', t => {
  const setExtensionPrompt = t.mock.fn();
  mockWindow(t, { SillyTavern: { getContext: () => ({ chatId: 'extension', setExtensionPrompt }) } });
  const defaults = createDefaultPhoneData();
  const state = appendUserMessage(defaults, defaults.contacts[0].id, '记住这句');
  assert.equal(inspectPhoneCapabilities().hasDigestInject, true);
  const synced = syncPhoneDigestToHost(state);
  assert.equal(synced.method, 'extensionPrompt');
  assert.deepEqual(setExtensionPrompt.mock.calls[0].arguments, [PHONE_DIGEST_PROMPT_ID, synced.digest, 1, 1, false, 0]);
  syncPhoneDigestToHost({ ...state, syncDigestToStory: false });
  assert.deepEqual(setExtensionPrompt.mock.calls[1].arguments, [PHONE_DIGEST_PROMPT_ID, '', 1, 1, false, 0]);
});

test('副 API 用最近 12 条对话请求，自动模式优先使用已配置的副 API', async t => {
  const contact = createDefaultPhoneData().contacts[0];
  const generateRaw = t.mock.fn();
  mockWindow(t, { SillyTavern: { getContext: () => ({ generateRaw }) } });
  contact.messages = Array.from({ length: 14 }, (_, i) => ({
    id: `msg-${i}`, sender: i % 2 === 0 ? 'contact' : 'self', text: `消息 ${i}`, time: '09:00',
  }));
  const fetchImpl = t.mock.fn<typeof fetch>(async () => Response.json({
    choices: [{ message: { content: '<think>先想想</think> 我等你。' } }],
  }));
  const apiConfig = { mode: 'api' as const, baseUrl: ' https://example.test/v1/// ', apiKey: 'test-key', model: 'short-model' };
  const params = { contact, statData: DEFAULT_STAT_DATA, apiConfig, fetchImpl, recentStoryOverride: '天色转暗。' };

  assert.deepEqual(await requestPhoneAiReply(params), { reply: '我等你。', channel: 'api' });
  const [url, init] = fetchImpl.mock.calls[0].arguments;
  assert.equal(url, 'https://example.test/v1/chat/completions');
  assert.equal(init?.method, 'POST');
  assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer test-key');
  assert.ok(init?.signal instanceof AbortSignal);
  const body = JSON.parse(String(init?.body));
  assert.equal(body.model, 'short-model');
  assert.equal(body.messages.length, 13);
  assert.equal(body.messages[0].role, 'system');
  assert.match(body.messages[0].content, /天色转暗/);
  assert.deepEqual(body.messages[1], { role: 'assistant', content: '消息 2' });
  assert.deepEqual(body.messages.at(-1), { role: 'user', content: '消息 13' });

  const auto = { ...apiConfig, mode: 'auto' as const, apiKey: '', baseUrl: 'https://example.test/v1/chat/completions/' };
  assert.deepEqual(await requestPhoneAiReply({ ...params, apiConfig: auto }), { reply: '我等你。', channel: 'api' });
  const [autoUrl, autoInit] = fetchImpl.mock.calls[1].arguments;
  assert.equal(autoUrl, url);
  assert.equal(new Headers(autoInit?.headers).has('authorization'), false);
  assert.equal(generateRaw.mock.callCount(), 0);

  await assert.rejects(requestPhoneAiReply({ ...params, apiConfig: { ...apiConfig, model: ' ' } }), /请先在设置中填写副 API 地址与模型名/);
  await assert.rejects(requestPhoneAiReply({
    ...params,
    fetchImpl: async () => Response.json({ choices: [{ message: { content: '<UpdateVariable>…' } }] }),
  }), /剧情控制标记/);
});

test('宿主模式优先原生生成，缺失时走酒馆助手提示词序列', async t => {
  const state = createDefaultPhoneData();
  const sent = appendUserMessage(state, state.contacts[0].id, '夜里还有灯吗');
  const [contact] = sent.contacts;
  const helper = t.mock.fn<(input: {
    ordered_prompts: { role: string; content: string }[]; should_silence: boolean;
  }) => { content: string }>(() => ({ content: '还有一盏。' }));
  const generateRaw = t.mock.fn<(input: { prompt: string; systemPrompt: string }) => Promise<string>>(
    async () => ' <thinking>草稿</thinking> 给你留着呢。 ',
  );
  const ctx = { generateRaw };
  mockWindow(t, { SillyTavern: { getContext: () => ctx }, TavernHelper: { generateRaw: helper } });
  const apiConfig = { ...DEFAULT_PHONE_API_CONFIG, mode: 'host' as const };
  const params = { contact, statData: DEFAULT_STAT_DATA, apiConfig, recentStoryOverride: '雨小了。' };

  assert.equal(inspectPhoneCapabilities().hasHostGenerate, true);
  assert.deepEqual(await requestPhoneAiReply(params), { reply: '给你留着呢。', channel: 'host' });
  const [nativeInput] = generateRaw.mock.calls[0].arguments;
  assert.match(nativeInput.prompt, /夜里还有灯吗/);
  assert.match(nativeInput.systemPrompt, /雨小了/);
  assert.equal(helper.mock.callCount(), 0);

  Reflect.deleteProperty(ctx, 'generateRaw');
  assert.deepEqual(await requestPhoneAiReply({ ...params, apiConfig: DEFAULT_PHONE_API_CONFIG }),
    { reply: '还有一盏。', channel: 'host' });
  const [helperInput] = helper.mock.calls[0].arguments;
  assert.equal(helperInput.should_silence, true);
  assert.deepEqual(helperInput.ordered_prompts.at(-1), { role: 'user', content: '夜里还有灯吗' });
});

test('跨域浏览器中自动模式回退本地预览，指定宿主时提示缺少接口', async t => {
  mockWindow(t, {
    get parent() { throw new DOMException('Blocked parent', 'SecurityError'); },
    get localStorage() { throw new DOMException('Blocked storage', 'SecurityError'); },
  });
  const defaults = createDefaultPhoneData();
  const state = appendUserMessage(defaults, defaults.contacts[0].id, '什么委托？');
  const params = { contact: state.contacts[0], statData: DEFAULT_STAT_DATA, apiConfig: DEFAULT_PHONE_API_CONFIG };
  assert.equal(await readRecentStoryContext(), '');
  assert.equal(syncPhoneDigestToHost(state).synced, false);
  const demo = await requestPhoneAiReply(params);
  assert.equal(demo.channel, 'demo');
  assert.match(demo.reply, /城西老街的白桔梗/);
  await assert.rejects(requestPhoneAiReply({ ...params, apiConfig: { ...DEFAULT_PHONE_API_CONFIG, mode: 'host' } }),
    /未检测到酒馆生成接口，请改用自动模式或配置独立副 API/);
});

test('地图书签能够存取、清除，旧存档和无效数据恢复为空', () => {
  const initial = createDefaultPhoneData();
  const bookmark: MapBookmark = {
    nodeId: 'rift-market', layer: 'rift', path: '界境裂痕/夜航黑市', label: '夜航黑市', setAt: '2026-12-18T00:00:00Z',
  };
  const storage = memoryStorage();
  const state = setMapBookmark(initial, bookmark);
  assert.equal(initial.mapBookmark, null);
  assert.equal(state.contacts, initial.contacts);
  savePhoneData(state, dataKey, storage);
  assert.deepEqual(loadPhoneData(dataKey, storage).mapBookmark, bookmark);
  saveScopedPhoneData(state, 'preview', storage);
  assert.deepEqual(loadScopedPhoneData('preview', storage).state.mapBookmark, bookmark);
  const cleared = setMapBookmark(state, null);
  savePhoneData(cleared, dataKey, storage);
  assert.equal(loadPhoneData(dataKey, storage).mapBookmark, null);
  const { contacts, moments, reduceMotion, syncDigestToStory } = initial;
  assert.equal(normalizePhoneData({ contacts, moments, reduceMotion, syncDigestToStory }).mapBookmark, null);
  for (const raw of [[], { ...bookmark, layer: 'underwater' }, { ...bookmark, path: ' ' }, { ...bookmark, setAt: 123 }]) {
    assert.equal(normalizePhoneData({ ...initial, mapBookmark: raw }).mapBookmark, null);
  }
});

test('地图意向单独进入备忘，转义宏并在聊天截断时保留目的地', () => {
  const initial = createDefaultPhoneData();
  assert.equal(buildPhoneMemoryDigest(initial), '');
  const bookmark: MapBookmark = {
    nodeId: 'dynamic-current', layer: 'surface', path: '临海旧码头/{{user}}仓库', label: '仓库', setAt: '2026-12-18T00:00:00Z',
  };
  const marked = setMapBookmark(initial, bookmark);
  const mapLine = '【地图意向】玩家在手机地图将「临海旧码头/｛｛user}}仓库」设为下一站目的地。';
  const onlyMap = buildPhoneMemoryDigest(marked);
  assert.match(onlyMap, /^【夜讯私信备忘】/);
  assert.equal(onlyMap.split('\n').length, 2);
  assert.ok(onlyMap.endsWith(mapLine));
  assert.equal(buildPhoneMemoryDigest(marked, undefined, { maxChars: 0 }), '');
  assert.equal(buildPhoneMemoryDigest(setMapBookmark(marked, null)), '');

  const withChat = appendUserMessage(marked, marked.contacts[0].id, '委托线索'.repeat(300), '17:30');
  const maxChars = onlyMap.length + 32;
  const digest = buildPhoneMemoryDigest(withChat, undefined, { maxChars });
  assert.ok(digest.includes('【林栖】'));
  assert.ok(digest.includes('委托线索'));
  assert.ok(digest.endsWith(mapLine));
  assert.ok(digest.length <= maxChars);
});

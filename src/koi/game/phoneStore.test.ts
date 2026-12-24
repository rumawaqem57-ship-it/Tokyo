import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { HEROINES } from '../playback/characters.ts';
import { DEFAULT_STAT_DATA, normalizeStatData } from './mvuState.ts';
import {
  clearScopedPhoneData, deleteContactFromWorldbook, getChatScopeId, inspectPhoneCapabilities, loadPhoneApiConfig,
  loadScopedPhoneData, readCharacterLoreContext, readContactWorldbookEntry, readRecentStoryContext, requestPhoneAiReply, savePhoneApiConfig,
  saveScopedPhoneData, syncAllContactsToWorldbook, syncContactToWorldbook, syncPhoneDigestToHost,
} from './phoneBridge.ts';
import {
  addMomentComment, appendChatMessage, appendContactReply, appendUserMessage,
  buildCarryToStoryPrompt, buildPhoneMemoryDigest, buildPhoneSystemPrompt, clamp, clampOrbPosition,
  clampPanelRect, clearStoredOrbPosition, computeCollapsedOrbPosition, computeExpandedPanelRect, createDefaultPhoneData,
  DEFAULT_DATA_STORAGE_KEY, DEFAULT_ORB_STORAGE_KEY, DEFAULT_PHONE_API_CONFIG, DEFAULT_PHONE_SYSTEM_PROMPT,
  DRAG_THRESHOLD_PX, extractPersonaTagBlock, filterContacts, formatContactChatLog,
  formatContactWorldbookEntry, formatNowTime, getContactWorldbookEntryName, getTotalUnreadCount,
  isDragMoved, loadPhoneData, markContactRead,
  normalizePhoneData, ORB_SIZE, PANEL_HEIGHT, PANEL_RADIUS, PANEL_WIDTH,
  PHONE_API_STORAGE_KEY, PHONE_CHAT_VAR_KEY, PHONE_CONTACT_ENTRY_PREFIX, PHONE_DIGEST_PROMPT_ID, pickDemoReply,
  publishMomentPost, readStoredOrbPosition, resetPhoneData, resolveInitialOrbPosition, resolvePhoneSystemPrompt,
  sanitizePhoneReply, savePhoneData, setContactWorldbookEnabled, setCustomPhonePrompt, setMapBookmark,
  toggleMomentLike, updateContactProfile, VIEWPORT_MARGIN, writeStoredOrbPosition, type ChatMessage, type MapBookmark,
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

test('拖动面板保留 12px 边距，收起时用钳制后矩形的右下角定位悬浮球', () => {
  const panel = { left: -100, top: 900, width: PANEL_WIDTH, height: PANEL_HEIGHT };
  const clamped = clampPanelRect(panel, desktop);
  assert.deepEqual(clamped, { left: 12, top: 148, width: 320, height: 640 });
  assert.deepEqual(computeCollapsedOrbPosition(clamped, desktop), { x: 268, y: 724 });
  assert.deepEqual(
    computeCollapsedOrbPosition({ left: 98, top: 60, width: 490, height: 478 }, { width: 500, height: 420 }, 48),
    { x: 440, y: 360 },
  );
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
    女主: { 温绫: { 好感度: 73, 恋情确认: false, 侵蚀度: 18, 当前状态: '正在收拾杯子' } },
    世界: { 当前时间: '22:10', 当前地点: '后窗', 当前委托: { 名称: '夜灯', 进度: '刚刚核对完' } },
  });
  const contact = createDefaultPhoneData().contacts[2];
  const prompt = buildPhoneSystemPrompt(contact, statData, '窗上的雨停了。', '暮川');
  for (const text of ['温绫', HEROINES.温绫.identity, HEROINES.温绫.style, '暮川', '好感度：73/300', '侵蚀度：18',
    '关系阶段：朋友', '恋情确认：否', '正在收拾杯子', '在场搭档：是', '22:10', '后窗', '夜灯', '刚刚核对完', '窗上的雨停了。',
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

test('角色设定从角色卡数组及父窗口世界书按姓名取用，跳过重复、无关和禁用条目', t => {
  const getCharData = t.mock.fn((_name: string) => ({
    extensions: { character_book: { entries: [
      { keys: ['霜序人设'], content: '专属档案' },
      { key: '旧街,霜序', content: '逢魔町旧街' },
      { comment: '霜序｜旧稿', enabled: false, content: '停用人设' },
      { keys: ['另一个人'], content: '无关' },
    ] } },
  }));
  mockWindow(t, {
    TavernHelper: { getCharData },
    parent: { world_info: { entries: {
      0: { key: ['霜序'], content: '专属档案' },
      1: { comment: '霜序的来历', content: '全局来历' },
      2: { key: ['霜序'], disable: true, content: '禁用来历' },
      3: { key: ['霜序'], disabled: true, content: '停用来历' },
    } } },
  });
  assert.equal(readCharacterLoreContext(' 霜序 '), '专属档案\n\n逢魔町旧街\n\n全局来历');
  assert.deepEqual(getCharData.mock.calls[0].arguments, ['current']);
  assert.equal(readCharacterLoreContext('其他人'), '');
});

test('角色设定兼容对象条目，排除夜讯生成的记忆与联系人条目，并按上限截断', t => {
  const name = '霜序';
  const longContent = '角色原设'.repeat(400);
  mockWindow(t, {
    parent: {
      TavernHelper: { getCharData: () => ({ data: { character_book: { entries: {
        1: { comment: name, content: '专属档案' },
      } } } }) },
      world_info: { entries: {
        [PHONE_CONTACT_ENTRY_PREFIX + 'a']: { key: name, content: '旧私信 A' },
        2: { key: name, name: PHONE_CONTACT_ENTRY_PREFIX + 'b', content: '旧私信 B' },
        3: { key: name, comment: PHONE_DIGEST_PROMPT_ID, content: '旧私信 C' },
        4: { key: name, content: '【夜讯私信备忘】旧私信 D' },
        5: { key: name, content: longContent },
      } },
    },
  });
  const expected = `专属档案\n\n${longContent}`;
  assert.equal(readCharacterLoreContext(name), expected.slice(0, 1200));
  assert.equal(readCharacterLoreContext(name, 10), expected.slice(0, 10));
  assert.equal(readCharacterLoreContext(name, 0), '');
  assert.equal(readCharacterLoreContext(''), '');
});

test('角色设定读取在无宿主和跨域父页中安全降级', t => {
  assert.equal(readCharacterLoreContext('霜序'), '');
  const helper = { getCharData: () => ({ extensions: { character_book: { entries: {
    1: { keys: ['霜序'], content: '本地角色档案' },
  } } } }) };
  const host = {
    TavernHelper: helper,
    parent: { get world_info() { throw new Error('跨域访问'); } },
  };
  mockWindow(t, host);
  assert.equal(readCharacterLoreContext('霜序'), '本地角色档案');
  helper.getCharData = () => { throw new Error('宿主异常'); };
  Object.defineProperty(host, 'parent', { value: { world_info: { entries: [{ key: '霜序', content: '父页档案' }] } } });
  assert.equal(readCharacterLoreContext('霜序'), '父页档案');
});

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
  mockWindow(t, {
    SillyTavern: { getContext: () => ({ generateRaw }) },
    parent: { world_info: { entries: [{ key: contact.name, content: '小区停电时她负责巡夜。' }] } },
  });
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
  assert.match(body.messages[0].content, /<\/人设>[\s\S]*\[角色设定考据\]\n小区停电时她负责巡夜。[\s\S]*【当前角色卡主线聊天历史（最近 10 条）】\n天色转暗/);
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

test('内置联系人可独立修改人设、备注与主线同步开关，未知联系人数据会被忽略', () => {
  const initial = createDefaultPhoneData();
  const [hero] = initial.contacts;
  assert.ok(initial.contacts.every(contact => contact.heroId && contact.persona && contact.worldbookEnabled));

  const edited = updateContactProfile(initial, hero.id, {
    role: '事务所接待', signature: '', persona: '傍晚在事务所。', worldbookEnabled: false,
  });
  assert.deepEqual(edited.contacts[0], {
    ...hero, role: '事务所接待', signature: '', persona: '傍晚在事务所。', worldbookEnabled: false,
  });
  const toggled = setContactWorldbookEnabled(edited, hero.id, true);
  assert.equal(toggled.contacts[0].worldbookEnabled, true);
  assert.deepEqual(normalizePhoneData(JSON.parse(JSON.stringify(edited))), edited);

  const normalized = normalizePhoneData({
    ...initial,
    contacts: [
      { id: 'custom-1', name: '已弃用自定义', isCustom: true },
      { id: hero.id, role: '  ', persona: '   ', signature: '', worldbookEnabled: 'false' },
    ],
  });
  assert.equal(normalized.contacts.length, 5);
  assert.deepEqual(normalized.contacts[0], { ...hero, signature: '' });
  assert.deepEqual(normalized.contacts.slice(1), initial.contacts.slice(1));
});

test('手机提示词保存时去空格，默认与空白值可以恢复为内置提示词', () => {
  const initial = createDefaultPhoneData();
  assert.equal(Object.hasOwn(initial, 'customPhonePrompt'), false);
  assert.equal(resolvePhoneSystemPrompt(), DEFAULT_PHONE_SYSTEM_PROMPT);
  assert.equal(resolvePhoneSystemPrompt(' \n '), DEFAULT_PHONE_SYSTEM_PROMPT);
  assert.equal(resolvePhoneSystemPrompt('  用一条消息回复。  '), '用一条消息回复。');
  const custom = setCustomPhonePrompt(initial, '  用一条消息回复。  ');
  assert.equal(custom.customPhonePrompt, '用一条消息回复。');
  assert.deepEqual(normalizePhoneData({ ...custom, customPhonePrompt: '  用一条消息回复。 ' }), custom);
  assert.deepEqual(normalizePhoneData({ ...custom, customPhonePrompt: '  ' }), initial);
  assert.deepEqual(normalizePhoneData({ ...custom, customPhonePrompt: 4 }), initial);
  assert.deepEqual(setCustomPhonePrompt(custom, `  ${DEFAULT_PHONE_SYSTEM_PROMPT}\n `), initial);
  assert.deepEqual(setCustomPhonePrompt(custom, '  '), initial);
});

test('联系人世界书按约定分块，保留人工编辑的人设并清理聊天空白与宏', () => {
  const messages: ChatMessage[] = [
    { id: 'one', sender: 'contact', text: '\n 门口\r\n  有人找 {{user}}。\t ', time: '17:36' },
    { id: 'two', sender: 'self', text: '我一会儿  回去。', time: '17:42' },
  ];
  const contact = { name: '小叶', role: '事务所', signature: '值班 {{time}}', persona: '讲话直接。', messages };
  const chat = '<聊天>\n[17:36] 小叶：门口 有人找 ｛｛user}}。\n[17:42] 暮川：我一会儿 回去。\n</聊天>';
  const persona = '<人设>\n姓名：小叶\n备注：事务所\n签名：值班 ｛｛time}}\n人设详情：\n讲话直接。\n</人设>';
  assert.equal(formatContactWorldbookEntry(contact, '  暮川 '), `${persona}\n\n${chat}`);

  const edited = '<人设>\r\n  手改设定 {{char}}  \r\n</人设>';
  assert.equal(extractPersonaTagBlock(`前言\n${edited}\n<人设>第二个</人设>`), edited);
  assert.equal(extractPersonaTagBlock('<人设>没有闭合'), null);
  assert.equal(formatContactWorldbookEntry(contact, '暮川', { preservePersonaBlock: edited }),
    `${edited.replace('{{', '｛｛')}\n\n${chat}`);
  assert.equal(formatContactWorldbookEntry(contact, '暮川', { preservePersonaBlock: '无标签' }), `${persona}\n\n${chat}`);
  assert.equal(formatContactChatLog([], '小叶'), '（暂无聊天记录）');
  const longLog = formatContactChatLog(Array.from({ length: 43 }, (_, index) => ({
    ...messages[1], id: `${index}`, text: `流水 ${index + 1}`,
  })), '小叶');
  const lines = longLog.split('\n');
  assert.equal(lines.length, 40);
  assert.equal(lines[0], '[17:42] 玩家：流水 4');
  assert.equal(lines.at(-1), '[17:42] 玩家：流水 43');
});

function mockStoryFloors(t: TestContext) {
  const floors = Array.from({ length: 14 }, (_, index) => ({ name: '旁白', message: `剧情楼层 ${index + 1}。` }));
  return {
    floors,
    getLastMessageId: () => floors.length - 1,
    getChatMessages: t.mock.fn((range: string) => {
      const [start, end] = range.split('-').map(Number);
      return floors.slice(start, end + 1);
    }),
  };
}

test('近期主线默认读取最后 10 条可见楼层，最多保留 3200 字符', async t => {
  const story = mockStoryFloors(t);
  mockWindow(t, story);
  assert.equal(await readRecentStoryContext(), story.floors.slice(4).map(floor => `旁白：${floor.message}`).join('\n'));
  assert.deepEqual(story.getChatMessages.mock.calls[0].arguments, ['4-13', { hide_state: 'unhidden', include_swipes: false }]);
  story.floors[13].message = '夜'.repeat(3300);
  assert.equal(await readRecentStoryContext(), '夜'.repeat(3200));
});

type TestWorldbookEntry = { name: string; enabled?: boolean; content?: string; [key: string]: unknown };
type TestWorldbookUpdater = (entries: TestWorldbookEntry[]) => TestWorldbookEntry[];
const testWorldbookName = '夜讯测试世界书';

function mockWorldbook(t: TestContext, initial: TestWorldbookEntry[] = []) {
  let entries = initial;
  return {
    entries: () => entries,
    apis: {
      getOrCreateChatWorldbook: t.mock.fn(async (_chat: string) => testWorldbookName),
      getWorldbook: t.mock.fn(async (_name: string) => entries),
      updateWorldbookWith: t.mock.fn(async (_name: string, update: TestWorldbookUpdater) => {
        entries = update(entries);
        return entries;
      }),
    },
  };
}

test('单个世界书联系人同步条目开关与插入规则，保留手改人设和原条目编号', async t => {
  const base = createDefaultPhoneData();
  const state = setContactWorldbookEnabled(base, base.contacts[0].id, false);
  const contact = state.contacts[0];
  const entryName = getContactWorldbookEntryName(contact);
  assert.equal(entryName, `${PHONE_CONTACT_ENTRY_PREFIX}linqi`);
  assert.equal(getContactWorldbookEntryName(contact.id), entryName);
  const worldbook = mockWorldbook(t);
  mockWindow(t, { TavernHelper: worldbook.apis });
  assert.equal(inspectPhoneCapabilities().hasWorldbook, true);
  assert.deepEqual(await syncContactToWorldbook(contact), { synced: true, entryName, worldbookName: testWorldbookName });
  assert.deepEqual(worldbook.apis.getOrCreateChatWorldbook.mock.calls[0].arguments, ['current']);
  assert.deepEqual(worldbook.apis.updateWorldbookWith.mock.calls[0].arguments[0], testWorldbookName);
  const [entry] = worldbook.entries();
  assert.equal(entry.enabled, false);
  assert.equal(entry.content, formatContactWorldbookEntry(contact));
  assert.equal((entry.strategy as { type: string }).type, 'constant');
  assert.deepEqual(entry.position, { type: 'at_depth', depth: 1, role: 'system', order: 210 });
  assert.equal(entry.probability, 100);
  assert.deepEqual(entry.recursion, { prevent_incoming: true, prevent_outgoing: true, delay_until: null });

  const edited = '<人设>\n手改版：只在夜班回消息。\n</人设>';
  entry.uid = 42;
  entry.content = `${edited}\n\n<聊天>\n旧消息\n</聊天>`;
  const enabled = { ...contact, worldbookEnabled: true, messages: [
    { id: 'new', sender: 'self' as const, text: '晚上见。', time: '19:10' },
  ] };
  await syncContactToWorldbook(enabled, { preserveExistingPersona: true, playerName: '暮川' });
  assert.equal(worldbook.entries().length, 1);
  assert.equal(worldbook.entries()[0].uid, 42);
  assert.equal(worldbook.entries()[0].enabled, true);
  assert.equal(worldbook.entries()[0].content, `${edited}\n\n<聊天>\n[19:10] 暮川：晚上见。\n</聊天>`);
});

test('全部联系人在一次世界书更新内写入，并清理过期的旧联系人条目', async t => {
  const state = createDefaultPhoneData();
  const staleName = getContactWorldbookEntryName('custom-legacy');
  const keptName = getContactWorldbookEntryName(state.contacts[0]);
  const unrelated = { name: '原有剧情资料', enabled: true, content: '保持原样。', uid: 7 };
  const worldbook = mockWorldbook(t, [unrelated, { name: staleName }, { name: keptName, uid: 15 }]);
  mockWindow(t, { ...worldbook.apis, getChatWorldbookName: () => testWorldbookName });
  assert.deepEqual(await syncAllContactsToWorldbook(state), {
    synced: true, count: 5, worldbookName: testWorldbookName,
  });
  assert.equal(worldbook.apis.updateWorldbookWith.mock.callCount(), 1);
  assert.strictEqual(worldbook.entries()[0], unrelated);
  assert.deepEqual(new Set(worldbook.entries().slice(1).map(entry => entry.name)),
    new Set(state.contacts.map(getContactWorldbookEntryName)));
  assert.ok(worldbook.entries().slice(1).every(entry => entry.enabled === true));
  assert.equal(worldbook.entries().find(entry => entry.name === keptName)?.uid, 15);
  assert.ok(!worldbook.entries().some(entry => entry.name === staleName));

  assert.deepEqual(await deleteContactFromWorldbook(state.contacts[0].id), { deleted: true, entryName: keptName });
  assert.deepEqual(await deleteContactFromWorldbook(state.contacts[0].id), { deleted: false, entryName: keptName });
  assert.ok(!worldbook.entries().some(entry => entry.name === keptName));
});

test('并行提交的世界书更新依次执行，写入失败后仍可继续同步', async t => {
  let active = 0;
  let maxActive = 0;
  let attempts = 0;
  let entries: TestWorldbookEntry[] = [];
  const getChatWorldbookName = t.mock.fn((_chat: string) => testWorldbookName);
  const updateWorldbookWith = async (_name: string, update: TestWorldbookUpdater) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    const attempt = ++attempts;
    const updated = update(entries);
    await new Promise<void>(resolve => setImmediate(resolve));
    active -= 1;
    if (attempt === 1) throw new Error('模拟写入失败');
    entries = updated;
  };
  mockWindow(t, { getOrCreateChatWorldbook: async () => null, getChatWorldbookName, updateWorldbookWith });
  const [first, second, third] = createDefaultPhoneData().contacts;
  const results = await Promise.all([first, second, third].map(contact => syncContactToWorldbook(contact)));
  assert.deepEqual(results.map(result => result.synced), [false, true, true]);
  assert.equal(maxActive, 1);
  assert.deepEqual(entries.map(entry => entry.name), [second, third].map(getContactWorldbookEntryName));
  assert.deepEqual(getChatWorldbookName.mock.calls.map(call => call.arguments), [['current'], ['current'], ['current']]);
});

test('世界书可用时主线备忘只保留地图意向，缺少世界书时回退到已开启的私聊', t => {
  const initial = createDefaultPhoneData();
  const [hero, hiddenHero] = initial.contacts;
  const disabled = setContactWorldbookEnabled(initial, hiddenHero.id, false);
  const sent = appendUserMessage(disabled, hero.id, '给主线的聊天');
  const state = appendUserMessage(sent, hiddenHero.id, '只留在手机里的聊天');
  assert.match(buildPhoneMemoryDigest(state), /给主线的聊天/);
  assert.doesNotMatch(buildPhoneMemoryDigest(state), /只留在手机里的聊天/);
  assert.equal(buildPhoneMemoryDigest(setContactWorldbookEnabled(state, hero.id, false)), '');

  const injectPrompts = t.mock.fn();
  const uninjectPrompts = t.mock.fn();
  const helper = { injectPrompts, uninjectPrompts };
  mockWindow(t, { TavernHelper: helper, SillyTavern: { getContext: () => ({ chatId: 'digest-worldbook' }) } });
  assert.equal(inspectPhoneCapabilities().hasWorldbook, false);
  assert.match(syncPhoneDigestToHost(state).digest, /给主线的聊天/);

  Object.assign(helper, mockWorldbook(t).apis);
  assert.equal(syncPhoneDigestToHost(state).digest, '');
  assert.equal(injectPrompts.mock.callCount(), 1);
  assert.deepEqual(uninjectPrompts.mock.calls[1].arguments, [[PHONE_DIGEST_PROMPT_ID]]);

  const bookmark: MapBookmark = { nodeId: 'night', layer: 'surface', path: '码头/{{user}}仓库', label: '仓库', setAt: '2026-12-18' };
  const digest = '【地图意向】玩家在手机地图将「码头/｛｛user}}仓库」设为下一站目的地。';
  assert.equal(syncPhoneDigestToHost(setMapBookmark(state, bookmark)).digest, digest);
  assert.deepEqual(injectPrompts.mock.calls[1].arguments, [[{
    id: PHONE_DIGEST_PROMPT_ID, position: 'in_chat', depth: 1, role: 'system', content: digest, should_scan: false,
  }]]);
  assert.equal(syncPhoneDigestToHost(state).digest, '');
  assert.equal(uninjectPrompts.mock.callCount(), 4);
});

test('读取无聊天标签的世界书正文时追加本地新消息，缺少条目时用本地人设', async t => {
  const base = createDefaultPhoneData();
  const target = base.contacts[1];
  const state = appendUserMessage(setContactWorldbookEnabled(base, target.id, false), target.id, '还在店里吗？', '20:15');
  const contact = state.contacts[1];
  const worldbook = mockWorldbook(t, [{
    name: getContactWorldbookEntryName(contact), enabled: false, content: ' 手写资料 {{user}}。 ',
  }]);
  const getChatWorldbookName = t.mock.fn((_chat: string) => testWorldbookName);
  mockWindow(t, { ...worldbook.apis, getChatWorldbookName });
  const expectedChat = formatContactChatLog(contact.messages, contact.name, '暮川');
  assert.deepEqual(await readContactWorldbookEntry(contact, '暮川'), {
    source: 'worldbook', content: `手写资料 ｛｛user}}。\n\n<聊天>\n${expectedChat}\n</聊天>`,
  });
  assert.equal(worldbook.apis.getOrCreateChatWorldbook.mock.callCount(), 0);
  assert.deepEqual(getChatWorldbookName.mock.calls[0].arguments, ['current']);
  await deleteContactFromWorldbook(contact.id);
  assert.deepEqual(await readContactWorldbookEntry(contact, '暮川'), {
    source: 'local', content: formatContactWorldbookEntry(contact, '暮川'),
  });
});

test('停用条目的联系人仍用手改世界书人设、手机提示词和最近 10 条主线剧情回复', async t => {
  const base = createDefaultPhoneData();
  const target = base.contacts[2];
  const state = appendUserMessage(
    updateContactProfile(base, target.id, { persona: '手机内的人设', worldbookEnabled: false }),
    target.id, '你还有一会儿才打烊吗？', '20:17',
  );
  const contact = state.contacts[2];
  assert.equal(contact.worldbookEnabled, false);
  const edited = '<人设>\n世界书手改人设：说话轻快，最晚十点打烊。\n</人设>';
  const worldbook = mockWorldbook(t, [{
    name: getContactWorldbookEntryName(contact), enabled: false, content: `${edited}\n\n<聊天>\n过期聊天\n</聊天>`,
  }]);
  const story = mockStoryFloors(t);
  const generateRaw = t.mock.fn((_input: { ordered_prompts: { role: string; content: string }[] }) => '快啦，收完就走。');
  mockWindow(t, { TavernHelper: {
    ...worldbook.apis, ...story, generateRaw,
    getCharData: () => ({ extensions: { character_book: { entries: [
      { keys: [contact.name], content: '活动范围在礼堂附近。' },
    ] } } }),
  } });
  const params = { contact, statData: DEFAULT_STAT_DATA, apiConfig: DEFAULT_PHONE_API_CONFIG, playerName: '暮川' };
  const customPhonePrompt = ' 用店长的口吻回一条短消息。 ';
  assert.deepEqual(await requestPhoneAiReply({ ...params, customPhonePrompt }), { reply: '快啦，收完就走。', channel: 'host' });
  const system = generateRaw.mock.calls[0].arguments[0].ordered_prompts[0];
  assert.equal(system.role, 'system');
  assert.ok(system.content.startsWith(customPhonePrompt.trim()));
  const expectedChat = formatContactChatLog(contact.messages, contact.name, '暮川');
  assert.ok(system.content.includes(`${edited}\n\n<聊天>\n${expectedChat}\n</聊天>`));
  assert.doesNotMatch(system.content, /手机内的人设|过期聊天/);
  assert.match(system.content, /<\/聊天>\n\n\[角色设定考据\]\n活动范围在礼堂附近。\n\n【当前角色卡主线聊天历史/);
  const [, recent] = system.content.split('【当前角色卡主线聊天历史（最近 10 条）】\n');
  assert.equal(recent, story.floors.slice(4).map(floor => `旁白：${floor.message}`).join('\n'));
  assert.equal(worldbook.apis.getWorldbook.mock.callCount(), 1);

  await requestPhoneAiReply({ ...params, contactEntryOverride: '<人设>临时人设</人设>\n<聊天>临时聊天</聊天>', recentStoryOverride: '' });
  const overridden = generateRaw.mock.calls[1].arguments[0].ordered_prompts[0].content;
  assert.ok(overridden.startsWith(DEFAULT_PHONE_SYSTEM_PROMPT));
  assert.match(overridden, /<人设>临时人设<\/人设>/);
  assert.match(overridden, /暂无近期剧情。$/);
  assert.equal(worldbook.apis.getWorldbook.mock.callCount(), 1);
  assert.equal(story.getChatMessages.mock.callCount(), 1);
});

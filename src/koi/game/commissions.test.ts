import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENEMIES, ENEMY_PROFILES, HEROES, UNLOCK_CATALOG } from '../battle/combat-engine.generated.mjs';
import { makeDemoBattle } from '../battle/skillDeck.ts';
import {
  analyzePartyTactics,
  buildAcceptCommissionPrompt,
  COMMISSIONS,
  countCommissionsByCategory,
  filterCommissions,
  formatCommissionFailure,
  getUniPhoneBridge,
  resolveBoardCommissions,
  resolveCommissionDispatchMode,
  runCommissionDispatch,
} from './commissions.ts';
import { DEFAULT_STAT_DATA, normalizeThreatClass, type StatData } from './mvuState.ts';

function withQuest(quest: Partial<StatData['世界']['当前委托']>): StatData {
  const world = DEFAULT_STAT_DATA.世界;
  return { ...DEFAULT_STAT_DATA, 世界: { ...world, 当前委托: { ...world.当前委托, ...quest } } };
}

test('六条常驻委托按编号排列，情报与战斗数据一致', () => {
  const standardCommissions = COMMISSIONS.filter(item => item.enemyId);
  assert.deepEqual(standardCommissions.map(item => item.id), ['flower', 'platform', 'mirror', 'street', 'high', 'hunter']);
  for (const [index, item] of standardCommissions.entries()) {
    assert.ok(item.enemyId);
    const enemy = ENEMIES[item.enemyId];
    assert.equal(item.code, 'NO.0' + (index + 1));
    assert.equal(item.tier, normalizeThreatClass(ENEMY_PROFILES[item.enemyId].tier));
    assert.equal(item.ruleLockNeeded, enemy.ruleLock);
    assert.deepEqual(item.weaknesses, enemy.weaknesses);
    assert.deepEqual(item.recommendedParty.map(id => HEROES[id].weakness).sort(), [...enemy.weaknesses].sort());
    assert.ok(Math.abs(item.tiltDeg) <= 1.3);
  }
  // 约会委托额外检查
  const dateCommissions = COMMISSIONS.filter(item => item.category === 'date');
  assert.equal(dateCommissions.length, 4);
  for (const item of dateCommissions) {
    assert.ok(item.code.startsWith('DATE.'));
    assert.equal(item.ruleLockNeeded, false);
    assert.deepEqual(item.weaknesses, []);
    assert.ok(item.summary.length > 0);
  }
});

test('统计结果覆盖全部分类，空列表全为零', () => {
  assert.deepEqual(countCommissionsByCategory(COMMISSIONS), { all: 10, anomaly: 3, patrol: 2, urgent: 1, date: 4 });
  assert.deepEqual(countCommissionsByCategory([]), { all: 0, anomaly: 0, patrol: 0, urgent: 0, date: 0 });
});

test('筛选按字段匹配关键词，并组合分类和已结案状态', () => {
  const options = { category: 'all', query: '', hideDone: false, completedIds: ['flower'] } as const;
  const ids = (overrides: Partial<Parameters<typeof filterCommissions>[1]>) =>
    filterCommissions(COMMISSIONS, { ...options, ...overrides }).map(item => item.id);

  assert.deepEqual(ids({ query: '  no.01  ' }), ['flower']);
  assert.deepEqual(ids({ query: '高纯古名墨核' }), ['platform', 'mirror', 'high']);
  assert.deepEqual(ids({ query: '极寒', category: 'patrol' }), ['street', 'high']);
  assert.deepEqual(ids({ query: '残存古名墨晶', hideDone: true }), ['platform']);
  assert.deepEqual(ids({ query: '高纯古名墨核', category: 'urgent' }), []);
  assert.deepEqual(ids({ query: '不存在的委托' }), []);
});

test('战术预演分开列出弱点覆盖情况并匹配真实双人协力', () => {
  const item = COMMISSIONS[0];
  const combo = UNLOCK_CATALOG.duoSynergies.find(({ name }) => name === '暖雪封境');
  assert.ok(combo);
  const full = analyzePartyTactics(item, combo.party);
  assert.deepEqual(full.coveredWeaknesses, item.weaknesses);
  assert.deepEqual(full.missingWeaknesses, []);
  assert.equal(full.allCovered, true);
  assert.deepEqual(full.synergies, [{ name: combo.name, party: combo.party, summary: '格挡+6 · 寒霜+1 · 赋福运；冻结时+3灵' }]);

  const [hero] = combo.party;
  const partial = analyzePartyTactics(item, [hero]);
  assert.deepEqual(partial.coveredWeaknesses, [HEROES[hero].weakness]);
  assert.deepEqual(partial.missingWeaknesses, item.weaknesses.filter(weakness => weakness !== HEROES[hero].weakness));
  assert.equal(partial.allCovered, false);
  assert.deepEqual(partial.synergies, []);
  assert.equal(analyzePartyTactics({ ...item, weaknesses: [] }, []).allCovered, true);
});

test('无小手机宿主时安全返回 null', () => {
  assert.equal(getUniPhoneBridge(), null);
});

test('小手机桥接跳过无效的本地入口，并安全应对跨域父页', t => {
  const parent = {};
  const host = { parent, __twUniPhoneExt: { openApp: 'invalid' } };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  assert.equal(getUniPhoneBridge(), null);

  const bridge = { openApp() {} };
  Object.defineProperty(parent, '__twUniPhoneExt', { configurable: true, value: bridge });
  assert.equal(getUniPhoneBridge(), bridge);

  Object.defineProperty(parent, '__twUniPhoneExt', {
    get() { throw new DOMException('Parent is cross-origin', 'SecurityError'); },
  });
  assert.equal(getUniPhoneBridge(), null);
});

test('按案名或关键字标记现行委托，空案名保持六条常驻单', () => {
  const aliases = {
    flower: ['旧花店查探', '白桔梗复查'], platform: ['23：45 的末班车', '站台异象'],
    mirror: ['镜中人'], street: ['食影追踪', '秽鬼调查'], high: ['神社查探', '狂化恶妖'],
    hunter: ['篡录会密件', '执剪猎手', '陆鸢夜袭', '灰烬密件'],
  };
  for (const item of COMMISSIONS) {
    if (!item.enemyId) continue; // 约会委托无敌人实体，跳过
    assert.ok(item.enemyId);
    for (const name of [item.title, ...aliases[item.enemyId]]) {
      const result = resolveBoardCommissions(withQuest({ 名称: name }));
      assert.equal(result.activeId, item.id);
      assert.equal(result.items.length, 10);
    }
  }
  for (const name of ['', '  ', ' 无 ']) {
    const result = resolveBoardCommissions(withQuest({ 名称: name }));
    assert.equal(result.activeId, null);
    assert.equal(result.items.length, 10);
  }
});

test('自定义案卷置顶并使用同步到的委托情报', () => {
  const statData = withQuest({ 名称: '断桥失踪案', 怪异阶级: '高位恶妖', 规则锁状态: '线索收集中',
    表层要求: '查找失踪住户', 核心规则与弱点: '需先寻找桥下铁盒，弱点极寒' });
  const { items, activeId } = resolveBoardCommissions(statData);
  const [live, ...standard] = items;
  assert.equal(activeId, 'live-custom');
  assert.equal(live.id, activeId);
  assert.equal(live.code, 'LIVE');
  assert.equal(live.isCustomLive, true);
  assert.equal(live.category, 'patrol');
  assert.equal(live.summary, '查找失踪住户');
  assert.equal(live.tabooTip, '需先寻找桥下铁盒，弱点极寒');
  assert.equal(live.locationPath, DEFAULT_STAT_DATA.世界.当前地点);
  assert.equal(live.phase, '昼');
  assert.equal(live.ruleLockNeeded, true);
  assert.deepEqual(live.weaknesses, ['极寒']);
  assert.deepEqual(standard, COMMISSIONS);
});

test('接单和续案分别生成行动提示，演练接受自选编队', () => {
  const item = COMMISSIONS[1];
  const party = ['林栖', '温绫', '姜眠'] as const;
  assert.equal(buildAcceptCommissionPrompt(item, party, false),
    '我从暮川事务所的委托栏上揭下【午夜 23:45 的第 4 站台】委托单，招呼林栖、温绫、姜眠一同整备出发，前往车站 · 末班车厢展开调查。');
  assert.equal(buildAcceptCommissionPrompt(item, party, true),
    '我核对完暮川事务所委托栏上【午夜 23:45 的第 4 站台】的当前案卷记录，带着林栖、温绫、姜眠继续推进调查。');
  const battle = makeDemoBattle(DEFAULT_STAT_DATA, undefined, 'platform', party);
  assert.equal(battle.enemyId, 'platform');
  assert.deepEqual(battle.party, party);
  assert.notEqual(battle.party, party);
  assert.deepEqual(makeDemoBattle(DEFAULT_STAT_DATA, undefined, 'platform', []).party,
    makeDemoBattle(DEFAULT_STAT_DATA, undefined, 'platform').party);
});

test('本地演示模式接单保留原有演练行为，不触碰真实酒馆发送', async () => {
  const item = COMMISSIONS[0];
  const party = ['林栖', '谢霜序'] as const;
  let accepted: { id: string; party: readonly string[] } | null = null;
  let sendCalled = 0;
  const toasts: string[] = [];
  const res = await runCommissionDispatch({
    available: false,
    isGenerating: false,
    item,
    party,
    active: false,
    acceptDemo: (picked, team) => { accepted = { id: picked.id, party: team }; },
    send: async () => { sendCalled++; return { ok: true }; },
    notify: msg => toasts.push(msg),
  });
  assert.deepEqual(res, { ok: true, demo: true });
  assert.deepEqual(accepted, { id: item.id, party });
  assert.equal(sendCalled, 0);
  assert.equal(toasts[0], `已受托「${item.title}」（本地演示）`);
});

test('真实酒馆接单区分未写入失败与已写入生成失败，且仅在同一提示词时走仅重试生成', async () => {
  const item = COMMISSIONS[0];
  const party = ['林栖', '谢霜序'] as const;
  const prompt = buildAcceptCommissionPrompt(item, party, false);
  const calls: Array<{ text: string; mode: string }> = [];
  const toasts: string[] = [];

  // 1) 未写入即失败
  const failUnwritten = await runCommissionDispatch({
    available: true,
    isGenerating: false,
    item,
    party,
    active: false,
    acceptDemo: () => { throw new Error('should not call demo'); },
    send: async (text, mode) => {
      calls.push({ text, mode });
      return { ok: false, written: false, error: '连接断开' };
    },
    notify: msg => toasts.push(msg),
  });
  assert.deepEqual(failUnwritten, { ok: false, written: false, error: '连接断开' });
  assert.equal(calls[0].mode, 'commission');
  assert.match(toasts[0], /尚未写入酒馆消息/);
  assert.equal(
    resolveCommissionDispatchMode({ commissionId: item.id, prompt, written: false, error: '连接断开' }, item.id, prompt),
    'commission',
  );

  // 2) 已写入但生成失败
  const failWritten = await runCommissionDispatch({
    available: true,
    isGenerating: false,
    item,
    party,
    active: false,
    acceptDemo: () => { throw new Error('should not call demo'); },
    send: async (text, mode) => {
      calls.push({ text, mode });
      return { ok: false, written: true, error: '模型返回 503' };
    },
    notify: msg => toasts.push(msg),
  });
  assert.deepEqual(failWritten, { ok: false, written: true, error: '模型返回 503' });
  assert.match(toasts[1], /已写入酒馆，但 AI 生成失败/);
  assert.equal(formatCommissionFailure({ written: true, error: '模型返回 503' }), '委托消息已写入酒馆，但 AI 生成失败：模型返回 503');

  const retryState = { commissionId: item.id, prompt, written: true, error: '模型返回 503' };
  // 保持原委托与编队：应走 retry-generation，避免重复插入用户消息
  assert.equal(resolveCommissionDispatchMode(retryState, item.id, prompt), 'retry-generation');
  // 修改编队后提示词改变：不再走旧的 retry-generation
  const changedPrompt = buildAcceptCommissionPrompt(item, ['林栖', '姜眠'], false);
  assert.equal(resolveCommissionDispatchMode(retryState, item.id, changedPrompt), 'commission');

  // 3) 按原编队重试生成
  const retryOk = await runCommissionDispatch({
    available: true,
    isGenerating: false,
    item,
    party,
    active: false,
    retryGeneration: true,
    acceptDemo: () => { throw new Error('should not call demo'); },
    send: async (text, mode) => {
      calls.push({ text, mode });
      return { ok: true };
    },
    notify: msg => toasts.push(msg),
  });
  assert.deepEqual(retryOk, { ok: true });
  assert.equal(calls[2].mode, 'retry-generation');
  assert.equal(calls[2].text, prompt);
});

test('真实酒馆生成中拦截委托派发并返回明确错误', async () => {
  const toasts: string[] = [];
  let sendCalled = 0;
  const res = await runCommissionDispatch({
    available: true,
    isGenerating: true,
    item: COMMISSIONS[2],
    party: ['温绫', '林栖'],
    active: false,
    acceptDemo: () => {},
    send: async () => { sendCalled++; return { ok: true }; },
    notify: msg => toasts.push(msg),
  });
  assert.deepEqual(res, { ok: false, written: false, error: '请等待当前楼层生成完成' });
  assert.equal(sendCalled, 0);
  assert.equal(toasts[0], '请等待当前楼层生成完成');
});

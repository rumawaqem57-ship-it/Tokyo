import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMISSIONS } from './commissions.ts';
import { DEFAULT_STAT_DATA, type StatData } from './mvuState.ts';
import {
  advanceLocalIntel,
  buildChantSuccessPrompt,
  buildUnlockResult,
  deriveCaseView,
  isRegisterCaseUnlocked,
  loadRegisterProgress,
  markCaseDiscovered,
  markCaseSolved,
  REGISTER_CASE_BY_ID,
  REGISTER_CASES,
  REGISTER_STORAGE_KEY,
  resolveActiveRegisterContext,
  resolveUnlockedRegisterCaseIds,
  saveRegisterProgress,
  type RegisterProgressStore,
} from './registerCases.ts';

const { flower, platform, mirror, high } = REGISTER_CASE_BY_ID;

function snapshot({
  location = '暮川事务所/一楼事务所',
  quest = {},
  battle = {},
}: {
  location?: string;
  quest?: Partial<StatData['世界']['当前委托']>;
  battle?: Partial<StatData['战局']>;
} = {}): StatData {
  return {
    ...DEFAULT_STAT_DATA,
    世界: {
      ...DEFAULT_STAT_DATA.世界,
      当前地点: location,
      当前委托: {
        ...DEFAULT_STAT_DATA.世界.当前委托,
        名称: '门牌遗失',
        核心规则与弱点: '',
        进度: '',
        ...quest,
      },
    },
    战局: { ...DEFAULT_STAT_DATA.战局, ...battle },
  };
}

test('四卷均有递进卷录，五个个体保留真名和原破锁路线', () => {
  assert.deepEqual(REGISTER_CASES.map(item => [item.id, item.code, item.enemyId]), [
    ['flower', '卷壹', 'flower'], ['platform', '卷贰', 'platform'], ['mirror', '卷叁', 'mirror'], ['high', '卷肆', 'high'],
  ]);
  for (const item of REGISTER_CASES) {
    assert.equal(REGISTER_CASE_BY_ID[item.id], item);
    assert.ok(item.title && item.locationHint && item.leadHint && item.midSummary && item.fullSummary);
    assert.ok(item.sceneMatch instanceof RegExp && item.questMatch instanceof RegExp && item.enemyMatch instanceof RegExp);
    assert.ok(item.mvuKeywords.length >= 2);
    assert.ok(item.mvuKeywords.flat().every(keyword => !item.leadHint.includes(keyword)));
    for (const variant of item.variants) {
      assert.ok(variant.label && variant.subtitle && variant.trueNameNote);
      assert.ok(!item.leadHint.includes(variant.trueName));
      assert.ok(!item.midSummary.includes(variant.trueName));
      assert.deepEqual(variant.branches.map(branch => branch.id), item.id === 'high' ? ['sever'] : ['absolve', 'sever']);
      assert.ok(variant.branches.every(branch => branch.label && branch.detail && branch.rewardHint));
    }
  }
  assert.deepEqual(REGISTER_CASES.flatMap(item => item.variants).map(variant => [variant.id, variant.trueName]), [
    ['flower', '待归草'], ['platform', '迷途津吏'], ['mirror', '照影借面伶'],
    ['high-ape', '断碑镇山兽'], ['high-miasma', '盲字瘴兽'],
  ]);
});

test('现行案按战斗 ID、战斗敌名、当前委托、地点、场景路径的顺序匹配', () => {
  const quest = { 名称: '午夜 23:45 的第 4 站台' };
  const location = '江晚照的公寓/公寓暗巷';
  const battle = { 战斗中: true, 敌方名称: '花境执念·白桔梗花灵' };
  assert.equal(resolveActiveRegisterContext(snapshot({ location, quest, battle }), { enemyId: 'mirror' }).caseId, 'mirror');
  assert.equal(resolveActiveRegisterContext(snapshot({ location, quest, battle })).caseId, 'flower');
  assert.equal(resolveActiveRegisterContext(snapshot({ location, quest, battle: { ...battle, 战斗中: false } })).caseId, 'platform');
  assert.equal(resolveActiveRegisterContext(snapshot({ location }), { scenePath: '车站/末班车厢' }).caseId, 'mirror');
  assert.equal(resolveActiveRegisterContext(snapshot(), { scenePath: '界境裂痕/第四站台' }).caseId, 'platform');
  assert.equal(resolveActiveRegisterContext(snapshot({ quest, battle }), { enemyId: 'street' }).caseId, 'platform');
  assert.deepEqual(resolveActiveRegisterContext(snapshot()), {
    caseId: 'flower', variantId: 'flower', isMatchedLive: false, needsLockAlert: false,
  });
});

test('卷肆依敌名、当前地点或场景路径区分鬼面猿与吞名瘴兽', () => {
  assert.deepEqual(resolveActiveRegisterContext(snapshot({ location: '界境裂痕/深层裂隙' })), {
    caseId: 'high', variantId: 'high-ape', isMatchedLive: true, needsLockAlert: true,
  });
  assert.equal(resolveActiveRegisterContext(snapshot({ location: '废弃疗养院/荒废大厅' })).variantId, 'high-miasma');
  assert.equal(resolveActiveRegisterContext(snapshot({ battle: { 战斗中: true, 敌方名称: '吞名瘴兽' } })).variantId, 'high-miasma');
  assert.equal(resolveActiveRegisterContext(snapshot({ battle: { 战斗中: true, 敌方名称: '鬼面猿' } })).variantId, 'high-ape');
  assert.equal(resolveActiveRegisterContext(snapshot(), { scenePath: '废弃疗养院/外围' }).variantId, 'high-miasma');
});

test('锁提醒遵守现行委托锁态，另一卷的完成状态不会压掉战斗锁提醒', () => {
  for (const [规则锁状态, expected] of [
    ['未勘破', true], ['线索收集中', true], ['已勘破', false], ['无需破锁', false],
  ] as const) {
    assert.equal(resolveActiveRegisterContext(snapshot({ quest: { 名称: '末班报站灵', 规则锁状态 } })).needsLockAlert, expected);
  }
  const stat = snapshot({
    quest: { 名称: '末班报站灵', 规则锁状态: '已勘破' },
    battle: { 战斗中: true, 敌方名称: '镜廊替身' },
  });
  assert.equal(resolveActiveRegisterContext(stat).needsLockAlert, true);
});

test('空卷为 0%，同一类线索最多推进到 50%，不同类线索共同触发 100%', () => {
  assert.deepEqual(deriveCaseView(flower, snapshot(), undefined, true), {
    progressPercent: 0, isRevealed: false, isUnlocked: false, liveNote: '',
  });
  const oneStage = snapshot({ quest: {
    核心规则与弱点: '母株白桔梗与生锈铁皮信盒同源',
    进度: '  又见白桔梗母株\n记入卷内  ',
  } });
  assert.deepEqual(deriveCaseView(flower, oneStage, undefined, true), {
    progressPercent: 50, isRevealed: false, isUnlocked: false, liveNote: '又见白桔梗母株 记入卷内',
  });
  const twoStages = snapshot({ quest: {
    核心规则与弱点: '见到母株白桔梗',
    进度: '发现最后一封未寄出的告别信',
  } });
  assert.deepEqual(deriveCaseView(flower, twoStages, undefined, true), {
    progressPercent: 100, isRevealed: true, isUnlocked: false, liveNote: '发现最后一封未寄出的告别信',
  });
  assert.deepEqual(deriveCaseView(flower, twoStages, undefined, false), {
    progressPercent: 0, isRevealed: false, isUnlocked: false, liveNote: '',
  });
});

test('酒馆收集状态和查明标记自动显字，满百仍需执刀破锁', () => {
  const collecting = snapshot({ quest: { 规则锁状态: '线索收集中' } });
  assert.equal(deriveCaseView(platform, collecting, undefined, true).progressPercent, 50);
  assert.equal(deriveCaseView(platform, collecting, undefined, false).progressPercent, 0);
  for (const marker of ['【查明100%】', '查明度 100%', '线索齐备', '真相已明', '三考齐备', '已查明全部']) {
    const stat = snapshot({ quest: { 规则锁状态: '线索收集中', 进度: marker } });
    assert.deepEqual(deriveCaseView(platform, stat, { intelPercent: 0 }, true), {
      progressPercent: 100, isRevealed: true, isUnlocked: false, liveNote: marker,
    });
    assert.equal(deriveCaseView(platform, stat, { intelPercent: 50 }, false).progressPercent, 50);
  }
  const rules = snapshot({ quest: { 核心规则与弱点: '【查明100%】' } });
  assert.equal(deriveCaseView(platform, rules, undefined, true).progressPercent, 100);
  assert.equal(deriveCaseView(platform, collecting, { intelPercent: 100 }, true).progressPercent, 100);
});

test('匹配的委托已勘破或本地已唱名时，整卷显字并显示已破锁', () => {
  const stat = snapshot({ quest: { 规则锁状态: '已勘破' } });
  const matched = deriveCaseView(flower, stat, undefined, true);
  assert.deepEqual(matched, { progressPercent: 100, isRevealed: true, isUnlocked: true, liveNote: '' });
  assert.deepEqual(deriveCaseView(mirror, stat, undefined, false), {
    progressPercent: 0, isRevealed: false, isUnlocked: false, liveNote: '',
  });
  const solvedLocally = markCaseSolved({}, 'mirror', 'mirror', 'sever').mirror;
  assert.deepEqual(deriveCaseView(mirror, snapshot(), solvedLocally, false), matched);
});

test('唱名成功协议逐字匹配世界书模板，清理玩家名并保留占位符', () => {
  const variant = flower.variants[0];
  const branch = variant.branches[0];
  const expected = '【唱名破锁成功】凛执削箓短刀唱破伪箓真名「待归草」，并选择解执超度线（将未寄旧信郑重投入旧绿邮筒并留一束不凋白桔梗）破除核心规则锁！（请将 /世界/当前委托/规则锁状态 设为 已勘破，解除敌方最后 1 层护盾与 1 点生命锁死）';
  assert.equal(buildChantSuccessPrompt(flower, variant, branch, '  凛  '), expected);
  assert.deepEqual(buildUnlockResult(flower, variant.id, branch.id, '  凛  '), { variant, branch, prompt: expected });
  assert.ok(buildChantSuccessPrompt(flower, variant, branch).startsWith('【唱名破锁成功】<user>'));
  assert.ok(buildChantSuccessPrompt(flower, variant, branch, ' {{user}} ').startsWith('【唱名破锁成功】<user>'));
});

test('五个个体的所有合法路线均生成破锁结果，无效的个体或路线被拒绝', () => {
  for (const item of REGISTER_CASES) {
    for (const variant of item.variants) {
      for (const branch of variant.branches) {
        const result = buildUnlockResult(item, variant.id, branch.id);
        assert.equal(result.variant, variant);
        assert.equal(result.branch, branch);
        assert.ok(result.prompt.includes(`「${variant.trueName}」`));
      }
    }
  }
  assert.throws(() => buildUnlockResult(high, 'high-ape', 'absolve'), RangeError);
  assert.throws(() => buildUnlockResult(flower, 'high-ape', 'sever'), RangeError);
});

test('本地演练逐步前进，满百和已勘破后保持原进度对象', () => {
  const initial: RegisterProgressStore = {};
  const middle = advanceLocalIntel(initial, 'flower');
  assert.deepEqual(initial, {});
  assert.deepEqual(middle.flower, { discovered: true, intelPercent: 50 });
  const full = advanceLocalIntel(middle, 'flower');
  assert.equal(middle.flower?.intelPercent, 50);
  assert.equal(full.flower?.intelPercent, 100);
  assert.equal(advanceLocalIntel(full, 'flower'), full);
  assert.equal(advanceLocalIntel({ flower: { inspected: { vessel: true } } }, 'flower').flower?.intelPercent, 100);

  const solvedAt = '2026-12-22T00:00:00.000Z';
  const solved = markCaseSolved(full, 'flower', 'flower', 'sever', solvedAt);
  assert.deepEqual(solved.flower, {
    discovered: true, intelPercent: 100, solvedVariantId: 'flower', solvedBranchId: 'sever', solvedAt,
  });
  assert.equal(markCaseSolved(solved, 'flower', 'flower', 'sever'), solved);
  assert.equal(markCaseSolved(solved, 'flower', 'high-ape', 'sever'), solved);
  assert.equal(advanceLocalIntel(solved, 'flower'), solved);
});

test('旧存档按有效勘验条数折算，已保存的查明度优先且忽略错名记录', () => {
  const entry = {
    flower: { inspected: {}, wrongNames: ['旧名'] },
    platform: { inspected: { vessel: true }, wrongNames: 42 },
    mirror: { inspected: { vessel: true, lore: true }, wrongNames: null },
    high: { inspected: { vessel: true, lore: true, taboo: true }, solvedVariantId: 'high-miasma', solvedBranchId: 'sever' },
  };
  const load = (value: unknown) => loadRegisterProgress(undefined, {
    getItem: () => JSON.stringify(value),
    setItem: () => {},
  });
  assert.deepEqual(load(entry), {
    flower: { intelPercent: 0 }, platform: { intelPercent: 50 }, mirror: { intelPercent: 50 },
    high: { intelPercent: 100, solvedVariantId: 'high-miasma', solvedBranchId: 'sever' },
  });
  assert.deepEqual(load({
    flower: { ...entry.flower, inspected: entry.high.inspected, intelPercent: 0 },
    platform: { ...entry.platform, intelPercent: 25 },
    mirror: { inspected: { vessel: 'true', taboo: true, unknown: true }, solvedVariantId: 'flower' },
    high: { wrongNames: ['旧名'] },
    unknown: {},
  }), {
    flower: { intelPercent: 0 }, platform: { intelPercent: 50 }, mirror: { intelPercent: 50 }, high: {},
  });
  assert.equal(deriveCaseView(mirror, snapshot(), entry.mirror, false).progressPercent, 50);
  assert.equal(deriveCaseView(high, snapshot(), { inspected: entry.high.inspected }, false).progressPercent, 100);
});

test('进度可按作用域往返，畸形数据与存储异常安全降级', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  const local = advanceLocalIntel({}, 'platform');
  const scoped = markCaseSolved({}, 'high', 'high-miasma', 'sever');
  saveRegisterProgress(local, undefined, storage);
  saveRegisterProgress(scoped, 'chat-42', storage);
  assert.ok(entries.has(REGISTER_STORAGE_KEY));
  assert.deepEqual(loadRegisterProgress(undefined, storage), local);
  assert.deepEqual(loadRegisterProgress('chat-42', storage), scoped);
  assert.deepEqual(loadRegisterProgress('chat-43', storage), {});
  entries.set(REGISTER_STORAGE_KEY, '{');
  assert.deepEqual(loadRegisterProgress(undefined, storage), {});
  entries.set(REGISTER_STORAGE_KEY, JSON.stringify({ platform: null, high: [] }));
  assert.deepEqual(loadRegisterProgress(undefined, storage), {});
  const blocked = {
    getItem() { throw new Error('read blocked'); },
    setItem() { throw new Error('write blocked'); },
  };
  assert.deepEqual(loadRegisterProgress('chat-42', blocked), {});
  assert.doesNotThrow(() => saveRegisterProgress(scoped, 'chat-42', blocked));
});

test('残卷卷册仅随现行委托/遭遇或历史启封记录解锁，未接取委托不会提前暴露', () => {
  const idleContext = resolveActiveRegisterContext(snapshot());
  assert.deepEqual(resolveUnlockedRegisterCaseIds(idleContext, {}), []);
  assert.equal(isRegisterCaseUnlocked('flower', idleContext, undefined), false);

  const flowerLive = resolveActiveRegisterContext(snapshot({ quest: { 名称: '城西老街的白桔梗' } }));
  assert.deepEqual(resolveUnlockedRegisterCaseIds(flowerLive, {}), ['flower']);

  const discovered = markCaseDiscovered({}, 'platform');
  assert.equal(markCaseDiscovered(discovered, 'platform'), discovered);
  assert.deepEqual(resolveUnlockedRegisterCaseIds(flowerLive, discovered), ['flower', 'platform']);

  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  saveRegisterProgress(discovered, 'chat-unlock', storage);
  const restored = loadRegisterProgress('chat-unlock', storage);
  assert.equal(restored.platform?.discovered, true);
  assert.deepEqual(resolveUnlockedRegisterCaseIds(idleContext, restored), ['platform']);
});

test('刚接单的 COMMISSIONS 表层摘要、禁忌与弱点均不会推进查明度', () => {
  for (const caseDef of REGISTER_CASES) {
    const item = COMMISSIONS.find(commission => commission.enemyId === caseDef.id);
    assert.ok(item, `缺少 ${caseDef.id} 的接单数据`);
    const rules = `${item.tabooTip} 弱点：${item.weaknesses.join('、')}`;
    for (const 核心规则与弱点 of [rules, `${item.summary}\n${rules}`]) {
      const stat = snapshot({
        quest: {
          名称: item.title,
          表层要求: item.summary,
          核心规则与弱点,
          进度: '已受托，待出发',
        },
      });
      const view = deriveCaseView(caseDef, stat, undefined, true);
      assert.equal(view.progressPercent, 0, `${caseDef.id} 接单初始状态不应自动显字`);
      assert.equal(view.isRevealed, false);
    }
  }
});

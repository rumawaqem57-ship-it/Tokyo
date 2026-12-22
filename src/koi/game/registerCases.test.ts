import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMMISSIONS } from './commissions.ts';
import { DEFAULT_STAT_DATA, type StatData } from './mvuState.ts';
import {
  buildChantSuccessPrompt,
  buildChantWrongPrompt,
  buildInspectPrompt,
  deriveCaseView,
  evaluateChantAttempt,
  isRegisterCaseUnlocked,
  loadRegisterProgress,
  markCaseDiscovered,
  markCaseSolved,
  markExamInspected,
  markWrongChant,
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

test('四卷按原表顺序收录器、典、讳，五个个体各有三名与一真名', () => {
  assert.deepEqual(REGISTER_CASES.map(item => [item.id, item.code, item.enemyId]), [
    ['flower', '卷壹', 'flower'], ['platform', '卷贰', 'platform'], ['mirror', '卷叁', 'mirror'], ['high', '卷肆', 'high'],
  ]);
  for (const item of REGISTER_CASES) {
    assert.equal(REGISTER_CASE_BY_ID[item.id], item);
    assert.ok(item.title && item.locationHint);
    assert.ok(item.sceneMatch instanceof RegExp && item.questMatch instanceof RegExp && item.enemyMatch instanceof RegExp);
    assert.deepEqual(item.exams.map(exam => [exam.key, exam.shortLabel]), [['vessel', '器'], ['lore', '典'], ['taboo', '讳']]);
    for (const exam of item.exams) {
      assert.ok(exam.label && exam.action && exam.fact && exam.summaryHint && exam.mvuKeywords.length);
      assert.ok(exam.mvuKeywords.every(keyword => !exam.summaryHint.includes(keyword)));
      assert.ok(!exam.summaryHint.includes(exam.fact));
    }
    for (const variant of item.variants) {
      assert.ok(variant.label && variant.subtitle && variant.backlashName && variant.backlashEffect);
      assert.equal(variant.candidates.length, 3);
      assert.equal(new Set(variant.candidates.map(candidate => candidate.name)).size, 3);
      assert.deepEqual(variant.candidates.filter(candidate => candidate.isTrue).map(candidate => candidate.name), [variant.trueName]);
      for (const candidate of variant.candidates) assert.deepEqual(Object.keys(candidate).sort(), ['isTrue', 'name']);
      assert.deepEqual(variant.branches.map(branch => branch.id), item.id === 'high' ? ['sever'] : ['absolve', 'sever']);
      assert.ok(variant.branches.every(branch => branch.label && branch.detail && branch.actionLabel && branch.rewardHint));
    }
  }
  const variants = REGISTER_CASES.flatMap(item => item.variants);
  assert.deepEqual(variants.map(variant => [variant.id, variant.trueName, variant.candidates.map(candidate => candidate.name)]), [
    ['flower', '待归草', ['泣露花妖', '待归草', '葬花怨妇']],
    ['platform', '迷途津吏', ['铁道缚地怨灵', '夜行鬼列车长', '迷途津吏']],
    ['mirror', '照影借面伶', ['窃面水银鬼', '照影借面伶', '鬼楼双生怨影']],
    ['high-ape', '断碑镇山兽', ['食人山魈', '断碑镇山兽', '血怨古猿']],
    ['high-miasma', '盲字瘴兽', ['疫病尸魔', '怨灵集合体', '盲字瘴兽']],
  ]);
  assert.deepEqual(variants.map(variant => [variant.backlashDamage, variant.backlashErosion]), [
    [25, 20], [30, 20], [20, 20], [30, 15], [30, 15],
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

test('卷面合并本地勘验与委托两个文本字段里的关键词', () => {
  assert.equal(deriveCaseView(flower, DEFAULT_STAT_DATA, undefined, true).inspectedCount, 0);
  const progress = markExamInspected(markWrongChant({}, 'flower', '葬花怨妇'), 'flower', 'vessel').flower;
  const stat = snapshot({ quest: { 核心规则与弱点: '旧店已改名', 进度: '发现最后一封未寄出的告别信' } });
  assert.deepEqual(deriveCaseView(flower, stat, progress, true), {
    inspected: { vessel: true, lore: true, taboo: true }, inspectedCount: 3, allInspected: true,
    isUnlocked: false, wrongNames: ['葬花怨妇'],
  });
  assert.equal(deriveCaseView(platform, stat, undefined, false).inspectedCount, 0);
});

test('只有匹配现行卷时，委托已勘破才整卷显字；本地唱名可单独解除锁', () => {
  const stat = snapshot({ quest: { 规则锁状态: '已勘破' } });
  const matched = deriveCaseView(flower, stat, undefined, true);
  assert.equal(matched.inspectedCount, 3);
  assert.equal(matched.allInspected, true);
  assert.equal(matched.isUnlocked, true);
  const unmatched = deriveCaseView(mirror, stat, undefined, false);
  assert.equal(unmatched.inspectedCount, 0);
  assert.equal(unmatched.isUnlocked, false);
  const solvedLocally = markCaseSolved({}, 'mirror', 'mirror', 'sever').mirror;
  const local = deriveCaseView(mirror, snapshot(), solvedLocally, false);
  assert.equal(local.isUnlocked, true);
  assert.equal(local.inspectedCount, 0);
});

test('三条注入协议逐字匹配完整模板，清理玩家名并保留占位符', () => {
  const variant = flower.variants[0];
  const branch = variant.branches[0];
  assert.equal(buildInspectPrompt(flower, 'vessel'),
    '【残卷勘验结果】勘查花房地砖裂痕与街尾旧绿邮筒底座：查明玻璃花房中央根系扎入地缝的「母株白桔梗」，与街尾旧绿邮筒石阶缝里卡着的「生锈铁皮信盒」同源相连。（请同步更新 /世界/当前委托 对应线索进度；凑齐三考后将 /世界/当前委托/规则锁状态 设为 已勘破）');
  assert.equal(buildChantSuccessPrompt(flower, variant, branch, '  凛  '),
    '【唱名破锁成功】凛执削箓短刀唱破伪箓真名「待归草」，并选择解执超度线（将未寄旧信郑重投入旧绿邮筒并留一束不凋白桔梗）破除核心规则锁！（请将 /世界/当前委托/规则锁状态 设为 已勘破，解除敌方最后 1 层护盾与 1 点生命锁死）');
  assert.equal(buildChantWrongPrompt(flower, variant, '泣露花妖', ' {{user}} '),
    '【妄呼错名反噬】<user>误信流言呼出假名「泣露花妖」，触怒错页伪箓，当场触发荆棘反噬（无视格挡直扣 25 体力，全队侵蚀 +20，花灵回满 3 盾）！');
  assert.ok(buildChantSuccessPrompt(flower, variant, branch).startsWith('【唱名破锁成功】<user>'));
  assert.ok(buildChantWrongPrompt(flower, variant, '葬花怨妇', ' 凛 ').startsWith('【妄呼错名反噬】凛'));
});

test('五个个体均可唱真名破锁，两个流言名均走对应反噬', () => {
  for (const item of REGISTER_CASES) {
    for (const variant of item.variants) {
      for (const branch of variant.branches) {
        const result = evaluateChantAttempt(item, variant.id, variant.trueName, branch.id);
        assert.ok(result.correct);
        assert.equal(result.variant, variant);
        assert.equal(result.branch, branch);
        assert.ok(result.prompt.includes(`「${variant.trueName}」`));
      }
      for (const { name, isTrue } of variant.candidates) {
        if (isTrue) continue;
        const result = evaluateChantAttempt(item, variant.id, name, 'sever');
        assert.ok(!result.correct);
        assert.equal(result.wrongName, name);
        assert.equal(result.backlash.name, variant.backlashName);
        assert.ok(result.prompt.includes(`「${name}」`));
        assert.ok(!result.prompt.includes(variant.trueName));
      }
    }
  }
  const wrongFlower = evaluateChantAttempt(flower, 'flower', '泣露花妖', 'sever');
  assert.ok(!wrongFlower.correct);
  assert.deepEqual(wrongFlower.backlash, {
    name: '荆棘反噬', effect: '无视格挡直扣 25 体力，全队侵蚀 +20，花灵回满 3 盾', damage: 25, erosion: 20, restoreShield: true,
  });
  const wrongMirror = evaluateChantAttempt(mirror, 'mirror', '窃面水银鬼', 'absolve');
  assert.ok(!wrongMirror.correct);
  assert.deepEqual(wrongMirror.backlash, {
    name: '碎镜反噬', effect: '无视格挡直扣 20 体力，江晚照在场另使其侵蚀 +20', damage: 20, erosion: 20, extraHero: '江晚照', extraErosion: 20,
  });
  assert.throws(() => evaluateChantAttempt(high, 'high-ape', '断碑镇山兽', 'absolve'), RangeError);
  assert.throws(() => evaluateChantAttempt(flower, 'high-ape', '断碑镇山兽', 'sever'), RangeError);
});

test('本地进度更新保留旧对象，重复记录同一操作不会重复写入', () => {
  const initial: RegisterProgressStore = {};
  const inspected = markExamInspected(initial, 'flower', 'vessel');
  assert.deepEqual(initial, {});
  assert.deepEqual(inspected.flower, { discovered: true, inspected: { vessel: true }, wrongNames: [] });
  assert.equal(markExamInspected(inspected, 'flower', 'vessel'), inspected);
  const refuted = markWrongChant(inspected, 'flower', '泣露花妖');
  assert.deepEqual(inspected.flower?.wrongNames, []);
  assert.equal(markWrongChant(refuted, 'flower', '泣露花妖'), refuted);
  const solvedAt = '2026-12-22T00:00:00.000Z';
  const solved = markCaseSolved(refuted, 'flower', 'flower', 'sever', solvedAt);
  assert.deepEqual(solved.flower, {
    discovered: true, inspected: { vessel: true }, wrongNames: ['泣露花妖'], solvedVariantId: 'flower', solvedBranchId: 'sever', solvedAt,
  });
  assert.equal(markCaseSolved(solved, 'flower', 'flower', 'sever'), solved);
  assert.equal(markCaseSolved(solved, 'flower', 'high-ape', 'sever'), solved);
});

test('进度可按作用域往返，空数据、畸形数据与存储异常安全降级', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  const local = markExamInspected({}, 'platform', 'lore');
  const scoped = markCaseSolved(markWrongChant({}, 'high', '疫病尸魔'), 'high', 'high-miasma', 'sever');
  saveRegisterProgress(local, undefined, storage);
  saveRegisterProgress(scoped, 'chat-42', storage);
  assert.ok(entries.has(REGISTER_STORAGE_KEY));
  assert.deepEqual(loadRegisterProgress(undefined, storage), local);
  assert.deepEqual(loadRegisterProgress('chat-42', storage), scoped);
  assert.deepEqual(loadRegisterProgress('chat-43', storage), {});

  entries.set(REGISTER_STORAGE_KEY, '{');
  assert.deepEqual(loadRegisterProgress(undefined, storage), {});
  entries.set(REGISTER_STORAGE_KEY, JSON.stringify({
    mirror: { inspected: { vessel: 'true', taboo: true }, wrongNames: [5, '窃面水银鬼'], solvedVariantId: 'flower' },
    platform: null,
    unknown: { inspected: {} },
  }));
  assert.deepEqual(loadRegisterProgress(undefined, storage), {
    mirror: { inspected: { taboo: true }, wrongNames: ['窃面水银鬼'] },
  });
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

test('委托表层摘要与禁忌提示不会在刚接单时提前触发三考显字', () => {
  for (const item of COMMISSIONS) {
    if (!item.enemyId || !Object.hasOwn(REGISTER_CASE_BY_ID, item.enemyId)) continue;
    const caseDef = REGISTER_CASE_BY_ID[item.enemyId as keyof typeof REGISTER_CASE_BY_ID];
    const stat = snapshot({
      quest: {
        名称: item.title,
        表层要求: item.summary,
        核心规则与弱点: `${item.tabooTip} 弱点：${item.weaknesses.join('、')}`,
        进度: '已受托，待出发',
      },
    });
    const view = deriveCaseView(caseDef, stat, undefined, true);
    assert.equal(view.inspectedCount, 0, `${caseDef.id} 接单初始状态不应自动显字`);
  }
});
